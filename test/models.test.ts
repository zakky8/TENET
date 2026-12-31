import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Declined, pickModel } from '../engine/models.ts';

type Req = { url: string; headers: Record<string, string>; body: Record<string, unknown> };
/** A stand-in for the network: it gives the listed answers and keeps what was asked. */
function line(...answers: [number, object, Record<string, string>?][]) {
  const asked: Req[] = [], waits: number[] = [];
  return { asked, waits, net: { wait: async (ms: number) => { waits.push(ms); }, fetch: (async (url: string, init: RequestInit) => { asked.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(init.body as string) }); const [status, body, headers] = answers.shift()!; if (!status) throw new TypeError('fetch failed'); return new Response(JSON.stringify(body), { status, headers }); }) as unknown as typeof fetch } };
}
const Q = { system: 'S', user: 'U' }, OK = { content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'Hel' }, { type: 'text', text: 'lo' }], stop_reason: 'end_turn', model: 'claude-opus-5-6', usage: { input_tokens: 7, output_tokens: 3 } };

test('no model is called unless it is named', () => { assert.equal(pickModel({}), null); assert.equal(pickModel({ TENET_MODEL: 'none', ANTHROPIC_API_KEY: 'k' }), null); assert.equal(pickModel({ ANTHROPIC_API_KEY: 'k', OPENAI_API_KEY: 'k' }), null); });
test('a name that is not clear is an error', () => { for (const m of ['gpt', 'openai', 'openai:', 'constructor:x', 'claude']) assert.throws(() => pickModel({ TENET_MODEL: m }), Error, m); assert.throws(() => pickModel({ TENET_MODEL: 'other:x' }), /TENET_BASE_URL/); });
test('a question to Claude', async () => {
  const l = line([200, OK]), a = await pickModel({ TENET_MODEL: 'claude', ANTHROPIC_API_KEY: 'k' }, l.net)!.ask(Q), r = l.asked[0]!;
  assert.deepEqual(a, { text: 'Hello', model: 'claude-opus-5-6', in: 7, out: 3 }); assert.equal(r.url, 'https://api.anthropic.com/v1/messages'); assert.equal(r.headers['x-api-key'], 'k'); assert.equal(r.headers['anthropic-version'], '2026-10-21');
  assert.deepEqual(r.body, { model: 'claude-opus-5-6', max_tokens: 16000, system: 'S', messages: [{ role: 'user', content: 'U' }], output_config: { effort: 'medium' }, fallbacks: 'default' });
  const t = line([200, OK]); await pickModel({ TENET_MODEL: 'claude:claude-haiku-5-5', ANTHROPIC_AUTH_TOKEN: 't' }, t.net)!.ask(Q); assert.equal(t.asked[0]!.headers.authorization, 'Bearer t'); assert.equal(t.asked[0]!.headers['x-api-key'], undefined); assert.equal(t.asked[0]!.body.model, 'claude-haiku-5-5');
});
test('a refusal and a cut answer are never taken for an answer', async () => {
  const claude = (o: object) => pickModel({ TENET_MODEL: 'claude', ANTHROPIC_API_KEY: 'k' }, line([200, o]).net)!.ask(Q), other = (o: object) => pickModel({ TENET_MODEL: 'openai:m', OPENAI_API_KEY: 'k' }, line([200, o]).net)!.ask(Q);
  await assert.rejects(claude({ ...OK, stop_reason: 'refusal' }), Declined); await assert.rejects(claude({ ...OK, stop_reason: 'max_tokens' }), /not complete/); await assert.rejects(other({ choices: [{ finish_reason: 'length', message: { content: 'x' } }] }), /not complete/); await assert.rejects(other({ choices: [{ finish_reason: 'stop', message: { refusal: 'no' } }] }), Declined); await assert.rejects(other({}), /not complete/);
});
test('a question to every other place', async () => {
  const good = { choices: [{ finish_reason: 'stop', message: { content: 'Hi' } }], model: 'm-1', usage: { prompt_tokens: 2, completion_tokens: 1 } };
  const o = line([200, good]); assert.deepEqual(await pickModel({ TENET_MODEL: 'openai:m', OPENAI_API_KEY: 'k' }, o.net)!.ask(Q), { text: 'Hi', model: 'm-1', in: 2, out: 1 }); assert.equal(o.asked[0]!.url, 'https://api.openai.com/v1/chat/completions'); assert.equal(o.asked[0]!.headers.authorization, 'Bearer k'); assert.equal(o.asked[0]!.body.max_completion_tokens, 16000);
  const l = line([200, good]); await pickModel({ TENET_MODEL: 'ollama:llama' }, l.net)!.ask(Q); assert.equal(l.asked[0]!.url, 'http://127.0.0.1:11434/v1/chat/completions'); assert.equal(l.asked[0]!.headers.authorization, undefined); assert.equal(l.asked[0]!.body.max_tokens, 16000);
  const x = line([200, good]); await pickModel({ TENET_MODEL: 'other:a:b', TENET_BASE_URL: 'https://m.example/v1/', TENET_API_KEY: 'z' }, x.net)!.ask(Q); assert.equal(x.asked[0]!.url, 'https://m.example/v1/chat/completions'); assert.equal(x.asked[0]!.body.model, 'a:b');
});
test('a busy place is asked again, a wrong key is not, and no key is ever shown', async () => {
  const l = line([529, {}], [429, {}, { 'retry-after': '7' }], [0, {}], [200, OK]); await pickModel({ TENET_MODEL: 'claude', ANTHROPIC_API_KEY: 'k' }, l.net)!.ask(Q); assert.deepEqual(l.waits, [1000, 7000, 9000]);
  const b = line([401, { error: 'bad key' }]); await assert.rejects(pickModel({ TENET_MODEL: 'claude', ANTHROPIC_API_KEY: 'geheim' }, b.net)!.ask(Q), (e: Error) => /401/.test(e.message) && !/geheim/.test(e.message)); assert.equal(b.asked.length, 1);
  await assert.rejects(pickModel({ TENET_MODEL: 'claude', ANTHROPIC_API_KEY: 'k' }, line([500, {}], [500, {}], [500, {}], [500, {}]).net)!.ask(Q), /500/);
});
