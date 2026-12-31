import assert from 'node:assert/strict';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { open } from '../doors/web.ts';
import { pieces, telegram } from '../doors/telegram.ts';
import { cases, openCase } from '../engine/run.ts';
import { fake, file, GOOD, project } from './helper.ts';

const closing: (() => void)[] = [];
after(() => { for (const c of closing) c(); });

async function web(options: object = {}) {
  const root = project(), server = await open(root, { port: 0, model: null, token: '', ...options }, () => {}); closing.push(() => server.close());
  const port = (server.address() as AddressInfo).port;
  const call = (method: string, path: string, body = '', headers: Record<string, string> = {}) => new Promise<{ status: number; body: string; headers: Record<string, unknown> }>((yes, no) => {
    const r = request({ host: '127.0.0.1', port, method, path, headers: { 'content-type': 'application/json', ...headers } }, (res) => { let b = ''; res.on('data', (d) => { b += d; }).on('end', () => yes({ status: res.statusCode!, body: b, headers: res.headers })); }); r.on('error', no); r.end(body);
  });
  return { root, port, call, ask: (question: unknown, headers = {}, more = {}) => call('POST', '/ask', JSON.stringify({ question, ...more }), headers) };
}

test('the web door answers, and shows each step on the way', async () => {
  const { ask, call, root } = await web(), res = await ask('What does express delivery cost?'), lines = res.body.trim().split('\n').map((l) => JSON.parse(l) as Record<string, string>);
  assert.equal(res.status, 200); assert.deepEqual(lines.slice(1, -1).map((l) => l.step), ['01_question', '02_evidence', '03_draft', '04_proof', '05_reply']); assert.match(lines.at(-1)!.reply!, /14\.90 euros/); assert.equal(cases(root).length, 1);
  assert.match(JSON.parse((await ask('What is the capital of France?')).body.trim().split('\n').at(-1)!).none, /no proven answer/);
  const page = await call('GET', '/'); assert.equal(page.status, 200); assert.match(String(page.headers['content-security-policy']), /default-src 'none'; script-src 'sha256-/); assert.equal((await call('GET', '/../../package.json')).status, 404); assert.equal((await call('GET', '/ask')).status, 404);
});
test('a letter that is cut between two packets arrives whole', async () => {
  const { root, port } = await web(), body = Buffer.from(JSON.stringify({ question: 'Kann ich etwas zurückschicken?' })), at = body.indexOf(0xc3) + 1;
  await new Promise<void>((yes, no) => { const r = request({ host: '127.0.0.1', port, method: 'POST', path: '/ask', headers: { 'content-type': 'application/json' } }, (res) => res.resume().on('end', yes)); r.on('error', no); r.write(body.subarray(0, at)); setTimeout(() => r.end(body.subarray(at)), 60); });
  assert.equal(file(openCase(root, cases(root)[0]!.id).dir, 'asked.txt').trim(), 'Kann ich etwas zurückschicken?');
});
test('four questions at once are the most, also when they come slowly', async () => {
  const { ask, port } = await web(), slow = Array.from({ length: 4 }, () => { const r = request({ host: '127.0.0.1', port, method: 'POST', path: '/ask', headers: { 'content-type': 'application/json' } }); r.on('error', () => {}); r.write('{"question":'); return r; });
  await new Promise((r) => setTimeout(r, 150)); assert.equal((await ask('What does a repair cost?')).status, 503); for (const r of slow) r.destroy(); await new Promise((r) => setTimeout(r, 150)); assert.equal((await ask('What does a repair cost?')).status, 200);
});
test('nobody can keep the web door open for ever', async () => { const s = await open(project(), { port: 0, model: null, token: '' }, () => {}); closing.push(() => s.close()); assert.ok(s.requestTimeout <= 15_000 && s.headersTimeout <= 10_000); });
test('a follow-up carries its question along', async () => { const { ask, root } = await web(); await ask('and express?', {}, { before: 'What does delivery cost?' }); assert.equal(file(openCase(root, cases(root)[0]!.id).dir, 'asked.txt'), 'What does delivery cost?\nand express?'); });
test('the web door lets nobody else in', async () => {
  const { ask, call } = await web(); assert.equal((await ask('Hi there', { host: 'evil.example' })).status, 403); assert.equal((await call('POST', '/ask', 'question=x', { 'content-type': 'text/plain' })).status, 415);
  for (const bad of ['', '   ', 5, null, 'x'.repeat(2001)]) assert.equal((await ask(bad)).status, 400, String(bad).slice(0, 5)); assert.equal((await call('POST', '/ask', '{')).status, 400); assert.equal((await call('POST', '/ask', JSON.stringify({ question: 'x'.repeat(9000) }))).status, 413);
  await assert.rejects(open(project(), { port: 0, host: '0.0.0.0', model: null, token: '' }, () => {}), /TENET_WEB_TOKEN/); await assert.rejects(open(project(), { port: 0, host: '0.0.0.0', model: null, token: 'short' }, () => {}), /16 characters/);
});
test('with a token, only who has it can ask', async () => { const token = 'a-long-secret-for-the-test', { ask } = await web({ token }); assert.equal((await ask('What does a repair cost?')).status, 401); assert.equal((await ask('What does a repair cost?', { authorization: 'Bearer wrong' })).status, 401); assert.equal((await ask('What does a repair cost?', { authorization: `Bearer ${token}` })).status, 200); });
test('too many questions in a minute are refused', async () => { const { ask } = await web(); let last = 200; for (let i = 0; i < 21; i++) last = (await ask('')).status; assert.equal(last, 429); });

type Sent = { method: string; body: { chat_id?: number; text?: string; reply_markup?: { inline_keyboard: { callback_data: string }[][] } } };
function chat(model: ReturnType<typeof fake> | null, owner = 7) {
  const root = project(), sent: Sent[] = [], on = telegram(root, async (method, body) => { sent.push({ method, body }); }, { owner, model });
  const said = () => sent.filter((s) => s.method === 'sendMessage').map((s) => s.body), write = (text: string, from = 5, type = 'private') => on({ update_id: 1, message: { chat: { id: from, type }, from: { id: from }, text } }), press = (data: string, from = 7) => on({ update_id: 2, callback_query: { id: 'q', from: { id: from }, data } });
  return { root, sent, said, write, press, day: () => (JSON.parse(file(root, 'workspaces', 'act', 'files', 'orders.json')) as Record<string, { day: string }>)['1042']!.day };
}
const LOOK = '1. `orders.read` {"order": "1042"}', PLAN = '1. `orders.move` {"order": "1042", "day": "2027-01-08"}';

test('Telegram: a question is answered, and what cannot be proven goes to the owner', async () => {
  const a = chat(null); await a.write('/start'); assert.match(a.said()[0]!.text!, /only what I can prove/); await a.write('What does express delivery cost?'); assert.match(a.said()[1]!.text!, /14\.90 euros/);
  await a.write('What is the capital of France?'); assert.match(a.said()[2]!.text!, /no proven answer/); assert.equal(a.said()[3]!.chat_id, 7); assert.match(a.said()[3]!.text!, /needs you[\s\S]*capital of France/);
  const before = a.sent.length; await a.write('What does express delivery cost?', 5, 'group'); await a.write(''); assert.equal(a.sent.length, before);
});
test('Telegram: who asked does not notice when the owner cannot be reached', async () => {
  const root = project(), got: string[] = [], logged: string[] = [], on = telegram(root, async (method, body) => { const b = body as { chat_id: number; text: string }; if (method === 'sendMessage') { if (b.chat_id === 7) throw new Error('chat not found'); got.push(b.text); } }, { owner: 7, model: fake(`${GOOD}\n## Not covered\n\n- whether a Sunday is fine\n`), out: (l) => logged.push(l) });
  const write = (text: string) => on({ update_id: 1, message: { chat: { id: 5, type: 'private' }, from: { id: 5 }, text } }); await write('How long can I send an item back, and is a Sunday fine?'); assert.equal(got.length, 1); assert.match(got[0]!, /30 days/); await write('What is the capital of France?'); assert.equal(got.length, 2); assert.match(got[1]!, /no proven answer/); assert.equal(logged.filter((l) => /owner cannot be reached/.test(l)).length, 2);
});
test('Telegram: thanks are no question, and other bots get no answer', async () => {
  const a = chat(null); for (const t of ['Thanks!', 'thank you very much', 'ok', 'Hello!']) await a.write(t); assert.equal(a.said().filter((s) => /You are welcome/.test(s.text!)).length, 4); assert.equal(cases(a.root).length, 0);
  const on = telegram(a.root, async (method, body) => { a.sent.push({ method, body }); }, { owner: 7, model: null }), before = a.sent.length; await on({ update_id: 3, message: { chat: { id: 9, type: 'private' }, from: { id: 9, is_bot: true }, text: 'What does a repair cost?' } }); assert.equal(a.sent.length, before);
});
test('Telegram: the owner hears of a point that stayed open', async () => {
  const a = chat(fake(`${GOOD}\n## Not covered\n\n- whether a Sunday is fine\n`)); await a.write('How long can I send an item back, and is a Sunday fine?'); assert.match(a.said()[0]!.text!, /30 days/); assert.equal(a.said()[1]!.chat_id, 7); assert.match(a.said()[1]!.text!, /stayed open:\n- whether a Sunday is fine/);
});
test('Telegram: only the owner can let it act, and only with the button under this plan', async () => {
  const a = chat(fake(LOOK, PLAN)); await a.write('/do Move order 1042 to 8 January 2027'); assert.match(a.said()[0]!.text!, /Only the owner/);
  await a.write('/do Move order 1042 to 8 January 2027', 7); const shown = a.said().at(-1)!, [yes] = shown.reply_markup!.inline_keyboard[0]!; assert.match(shown.text!, /orders\.move/); assert.ok(Buffer.byteLength(yes!.callback_data) <= 64);
  await a.press(yes!.callback_data, 5); assert.equal(a.day(), '2027-01-12'); await a.press('yes:zzzzz', 7); assert.equal(a.day(), '2027-01-12');
  await a.press(yes!.callback_data); assert.equal(a.day(), '2027-01-08'); assert.match(a.said().at(-1)!.text!, /Order 1042 now arrives on 2027-01-08/); await a.press(yes!.callback_data); assert.match(a.said().at(-1)!.text!, /decided before/);
});
test('Telegram: the button is worth nothing after the plan has changed', async () => {
  const a = chat(fake(LOOK, PLAN)); await a.write('/do Move order 1042', 7); const [yes] = a.said().at(-1)!.reply_markup!.inline_keyboard[0]!, c = openCase(a.root, cases(a.root)[0]!.id); writeFileSync(join(c.dir, '05_decision.md'), file(c.dir, '05_decision.md').replace('2027-01-08', '2027-06-01'));
  await a.press(yes!.callback_data); assert.match(a.said().at(-1)!.text!, /plan has changed/); assert.equal(a.day(), '2027-01-12');
});
test('Telegram: too much at once, too long, and a fault inside', async () => {
  const a = chat(null); for (let i = 0; i < 9; i++) await a.write('What does a repair cost?'); assert.equal(a.said().filter((s) => /25 euros/.test(s.text!)).length, 6); assert.equal(a.said().filter((s) => /One moment/.test(s.text!)).length, 1);
  await a.write('x'.repeat(2001), 6); assert.match(a.said().at(-1)!.text!, /too long/); const b = chat(fake()); await b.write('What does a repair cost?'); assert.match(b.said().at(-1)!.text!, /Something went wrong/); await b.write('/do x', 7);
  const c = chat(fake(GOOD)); await c.write('How long can I send an item back?'); assert.match(c.said()[0]!.text!, /30 days/); const d = chat(null); await d.write('/do Move it', 7); assert.match(d.said()[0]!.text!, /need a model/);
});
test('a long message is cut at the end of a line', () => { const p = pieces(Array.from({ length: 300 }, (_, i) => `line ${i} with some words`).join('\n')); assert.ok(p.length > 1 && p.every((x) => x.length <= 4096 && !x.startsWith('\n'))); assert.equal(p.join('\n').split('\n').length, 300); assert.deepEqual(pieces(''), []); });
