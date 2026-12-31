// The web door: one small page, and one address that answers. It opens to this computer only.
// To open it to others, set TENET_WEB_TOKEN and give a --host.

import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import { join } from 'node:path';
import { pickModel } from '../engine/models.ts';
import type { Model } from '../engine/models.ts';
import { advance, deliver, noAnswer, startCase } from '../engine/run.ts';
import { withBefore } from '../engine/text.ts';
import { text } from '../engine/workspace.ts';

type Options = { port: number; host?: string; token?: string; model?: Model | null };

const HERE = new Set(['127.0.0.1', '::1', 'localhost']), LONGEST = 8_000, A_MINUTE = 20, AT_ONCE = 4;
const digest = (s: string) => createHash('sha256').update(s).digest();

export async function open(root: string, options: Options, out: (line: string) => void = console.log): Promise<Server> {
  const host = options.host ?? '127.0.0.1', token = options.token ?? process.env.TENET_WEB_TOKEN ?? '', here = HERE.has(host);
  if (!here && token.length < 16) throw new Error('to open the web door to others, set TENET_WEB_TOKEN to a secret with at least 16 characters');
  const model = options.model === undefined ? pickModel() : options.model, page = text(join(import.meta.dirname, 'web.html'));
  // the page may run its own script and nothing else
  const own = (tag: string) => `'sha256-${createHash('sha256').update(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(page)![1]!).digest('base64')}'`;
  const policy = `default-src 'none'; script-src ${own('script')}; style-src ${own('style')}; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
  const asked = new Map<string, number[]>();
  let busy = 0;

  const end = (res: ServerResponse, status: number, body: object) => void res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(body));

  async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const who = req.socket.remoteAddress ?? '', now = Date.now(), last = (asked.get(who) ?? []).filter((t) => now - t < 60_000);
    if (token && !timingSafeEqual(digest(req.headers.authorization ?? ''), digest(`Bearer ${token}`))) return end(res, 401, { error: 'This door needs its token.' });
    if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) return end(res, 415, { error: 'Send JSON.' });
    if (last.length >= A_MINUTE) return end(res, 429, { error: 'Too many questions in one minute.' });
    if (busy >= AT_ONCE) return end(res, 503, { error: 'Several questions are being answered right now. Try again in a moment.' });
    asked.set(who, [...last, now]);
    if (asked.size > 5000) asked.clear();
    // the place is taken before the question is read, so nobody can wait with many half-sent questions
    busy++;
    try { await take(req, res); } finally { busy--; }
  }

  async function take(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const parts: Buffer[] = [];
    let size = 0;
    for await (const part of req as AsyncIterable<Buffer>) { size += part.length; if (size > LONGEST) return end(res, 413, { error: 'That is too long.' }); parts.push(part); }
    let question = '', before = '';
    try { const j = JSON.parse(Buffer.concat(parts).toString('utf8')) as { question?: unknown; before?: unknown }; question = typeof j.question === 'string' ? j.question.trim() : ''; before = typeof j.before === 'string' ? j.before.trim() : ''; } catch { return end(res, 400, { error: 'This is not readable.' }); }
    if (!question || question.length > 2000) return end(res, 400, { error: 'A question has between 1 and 2000 characters.' });
    res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8' });
    const send = (line: object) => void res.write(JSON.stringify(line) + '\n');
    try {
      const c = startCase(root, 'answer', withBefore(before, question), 'web');
      send({ steps: c.ws.steps.map((s) => s.id) });
      const s = await advance(c, { model, say: (step, what) => { if (what !== 'made') send({ step: step.id, what }); } });
      send(s.state === 'finished' ? { reply: deliver(c, 'web'), case: c.id.slice(-5) } : { none: noAnswer(root, c.id), case: c.id.slice(-5) });
    } catch (e) { out(`web: ${(e as Error).message}`); send({ error: 'Something went wrong on our side. Nothing was answered.' }); }
    finally { res.end(); }
  }

  const server = createServer((req, res) => {
    for (const [k, v] of Object.entries({ 'content-security-policy': policy, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' })) res.setHeader(k, v);
    const name = (req.headers.host ?? '').replace(/:\d+$/, '').replace(/^\[|\]$/g, ''), path = (req.url ?? '/').split('?')[0];
    // a foreign website whose name leads to this computer must not be able to ask in your name
    if (here && !HERE.has(name)) return end(res, 403, { error: 'This door is only for this computer.' });
    if (req.method === 'GET' && path === '/') return void res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
    if (req.method === 'POST' && path === '/ask') return void answer(req, res).catch(() => res.destroy());
    end(res, 404, { error: 'There is nothing here.' });
  });
  server.requestTimeout = 15_000; server.headersTimeout = 10_000;
  await new Promise<void>((yes, no) => { server.once('error', no); server.listen(options.port, host, yes); });
  const at = server.address();
  out(`The web door is open: http://${host === '127.0.0.1' ? 'localhost' : host}:${typeof at === 'object' && at ? at.port : options.port} (${model ? `with ${model.name}` : 'exact quotes, no model'}). Close it with Ctrl+C.`);
  return server;
}
