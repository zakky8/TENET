import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { fingerprint, readPlan, readRules, rule, show } from '../engine/gate.ts';
import { allowed, collect, isInside, pageText, readPage } from '../engine/net.ts';
import type { Loaded } from '../engine/net.ts';
import { tools } from '../tools/index.ts';
import { file, HOME, project } from './helper.ts';

const table = readRules(file(HOME, '_shared', 'tools.md')), say = (tool: string, args: object) => rule({ tool, args: args as Record<string, string> }, table, tools);

test('the table decides, and what is not in it is never allowed', () => {
  assert.equal(say('orders.read', { order: '1042' }).rule, 'allow'); assert.equal(say('orders.move', { order: '1042', day: '2027-01-08' }).rule, 'ask'); assert.equal(say('orders.delete', { order: '1042' }).rule, 'never'); assert.equal(say('orders.steal', {}).rule, 'never');
});
test('values are checked before anything else happens', () => {
  for (const args of [{}, { order: 1042 }, { order: '' }, { order: '1042', extra: 'x' }, { order: 'x'.repeat(501) }, JSON.parse('{"order":"1042","__proto__":"x"}')]) assert.equal(say('orders.read', args).rule, 'never', JSON.stringify(args));
  for (const day of ['8 January', '2027-02-30', '2027-13-45', 20270108]) assert.equal(say('orders.move', { order: '1042', day }).rule, 'never', String(day));
  for (const amount of [51, '20', NaN, Infinity]) assert.equal(say('orders.refund', { order: '1042', amount }).rule, 'never', String(amount)); assert.equal(say('orders.refund', { order: '1042', amount: 50 }).rule, 'ask');
  assert.equal(say('page.read', { host: 'evil.example', path: '/' }).rule, 'never');
});
test('a row that nobody understands is an error, not an open door', () => {
  const row = (r: string) => () => readRules(`| Tool | a | b | c |\n|---|---|---|---|\n${r}`);
  for (const r of ['| `a.b` | x | allowed | |', '| `a.b` | x | allow | `n` below 5 |', '| `a.b` | x | allow | `n` at most many |', '| `ab` | x | allow | |', '| `a.b` | x | allow | |\n| `a.b` | x | never | |', '| `a.b` | x | allow | `host` one of a.example, `path` one of /public |', '| `a.b` | x | allow | `n` at most 5, `m` at most 3 |', '| `a.b` | x | allow | `host` one of a.example,, b.example |']) assert.throws(row(r), /tools\.md/, r);
});
test('every kind of limit holds on both sides', () => {
  const tool = { name: 'a.b', about: '', reads: true, args: { n: 'number' as const, host: 'text' as const }, run: async () => '' }, may = (limit: string, args: object) => rule({ tool: 'a.b', args: args as Record<string, string> }, readRules(`| \`a.b\` | x | allow | ${limit} |`), [tool]).rule, h = { host: 'a.example' };
  assert.equal(may('`n` at least 5', { n: 4.9, ...h }), 'never'); assert.equal(may('`n` at least 5', { n: 5, ...h }), 'allow'); assert.equal(may('`n` at most 5', { n: 5.1, ...h }), 'never'); assert.equal(may('`n` at most 5', { n: 5, ...h }), 'allow'); assert.equal(may('`n` at least 1; `n` at most 5', { n: 0, ...h }), 'never');
  assert.equal(may('`host` one of `a.example`, b.example', { n: 1, host: 'b.example' }), 'allow'); assert.equal(may('`host` one of a.example, b.example', { n: 1, host: 'c.example' }), 'never'); assert.equal(may('`gone` at most 5', { n: 1, ...h }), 'never');
});
test('who decides sees every sign that will run', () => {
  const turned = `${String.fromCharCode(0x202e)}2401${String.fromCharCode(0x202c)}`; assert.match(say('orders.read', { order: turned }).why, /signs that nobody can see/); for (const c of [0x200b, 0x2028, 0x0007]) assert.equal(say('orders.read', { order: `10${String.fromCharCode(c)}42` }).rule, 'never', String(c)); assert.equal(show({ tool: 'orders.read', args: { order: turned } }), '`orders.read` {"order":"\\u202e2401\\u202c"}');
});
test('a plan is read strictly', () => {
  assert.deepEqual(readPlan('Because.\n\n1. `a.b` {"x": "y"}').calls, [{ tool: 'a.b', args: { x: 'y' } }]);
  for (const p of ['1. delete everything', '1. `a.b` {x: y}', '1. `a.b` [1]', Array.from({ length: 21 }, (_, i) => `${i + 1}. \`a.b\` {}`).join('\n')]) assert.ok(readPlan(p).why.length, p.slice(0, 30));
  assert.deepEqual(readPlan('Nothing to do.'), { calls: [], why: [] });
});
test('a fingerprint belongs to one call only', () => {
  const f = (args: object) => fingerprint({ tool: 'a.b', args: args as Record<string, string> });
  assert.equal(f({ x: '1', y: '2' }), f({ y: '2', x: '1' })); assert.notEqual(f({ x: '1' }), f({ x: 1 })); assert.notEqual(f({ x: '1' }), f({ x: '2' })); assert.notEqual(fingerprint({ tool: 'a.b', args: {} }), fingerprint({ tool: 'a.c', args: {} }));
});

test('no address inside a private network is opened', async () => {
  for (const a of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', '::', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1', '::ffff:7f00:1', '64:ff9b::a00:1', '2002:7f00:1::', 'nonsense']) assert.ok(isInside(a), a);
  for (const a of ['93.184.215.14', '2606:4700::1111']) assert.ok(!isInside(a), a);
  await assert.rejects(readPage('https://localhost/', ['localhost']), /localhost leads into a private network/);
});
test('only https and only named hosts', () => {
  const go = (u: string) => () => allowed(new URL(u), ['shop.example']);
  assert.doesNotThrow(go('https://shop.example/a?b')); assert.doesNotThrow(go('https://SHOP.example:443/'));
  for (const u of ['http://shop.example/', 'https://shop.example:8443/', 'https://user:pw@shop.example/', 'https://shop.example.evil.test/', 'https://127.0.0.1/', 'https://[::1]/', 'https://2130706433/', 'file:///etc/passwd']) assert.throws(go(u), Error, u);
});
test('every address on the way is checked, and so is what comes back', async () => {
  const web = (pages: Record<string, Partial<Loaded>>) => async (url: URL): Promise<Loaded> => ({ status: 200, to: '', type: 'text/html; charset=utf-8', body: '<p>Hi</p>', ...pages[url.href] }), hosts = ['shop.example', 'www.shop.example'];
  assert.deepEqual(await readPage('https://shop.example/a', hosts, web({ 'https://shop.example/a': { status: 301, to: 'https://www.shop.example/b' }, 'https://www.shop.example/b': { status: 302, to: '/c' } })), { address: 'https://www.shop.example/c', text: 'Hi' });
  for (const [to, why] of [['https://evil.example/', /evil\.example is not on the list/], ['http://shop.example/', /only https/], ['https://169.254.169.254/latest', /not on the list/], ['https://shop.example:8443/', /another port/], ['https://shop.example/', /without an end/]] as const) await assert.rejects(readPage('https://shop.example/', hosts, web({ 'https://shop.example/': { status: 302, to } })), why, to);
  for (const [page, why] of [[{ type: 'application/pdf' }, /not a readable page/], [{ type: '' }, /without a type/], [{ status: 404 }, /answered 404/]] as const) await assert.rejects(readPage('https://shop.example/', hosts, web({ 'https://shop.example/': page })), why);
});
test('a page can only have its size', async () => {
  async function* parts(n: number) { for (let i = 0; i < n; i++) yield Buffer.from('x'.repeat(1000)); } assert.equal((await collect(parts(5), 5000)).length, 5000); await assert.rejects(collect(parts(6), 5000), /larger than/); await assert.rejects(collect(parts(1001)), /larger than 1 MB/); async function* cut() { const b = Buffer.from('für'); yield b.subarray(0, 2); yield b.subarray(2); } assert.equal(await collect(cut()), 'für');
});
test('odd pages are read, and quickly', () => {
  assert.equal(pageText('<p>1 < 2 and 3 > 2</p><del>old</del><p>new<script>x'), '1 < 2 and 3 > 2\n\nnew'); assert.equal(pageText('<ul><li>a<li>b</ul>c<!-- never closed'), 'a\n\nb\n\nc'); assert.equal(pageText('end <b'), 'end <b');
  for (const piece of ['<', '<!--', '<script>', '<p', '</', '< ', '&', '&amp;', '<a>']) { const from = performance.now(); pageText(piece.repeat(200_000)); assert.ok(performance.now() - from < 1500, piece); }
});
test('a page becomes plain text', () => { assert.equal(pageText('<html><head><title>x</title></head><body><script>bad()</script><h1>Hi &amp; hello</h1><p>One<br>two&#33;</p><!-- no --></body></html>'), 'Hi & hello\n\nOne\n\ntwo!'); });
test('every example tool says what really happened', async () => {
  const files = join(project(), 'workspaces', 'act', 'files'), read = tools.find((t) => t.name === 'orders.read')!;
  assert.match(await read.run({ order: '1042' }, { files }), /brass desk lamp/); await assert.rejects(read.run({ order: '9' }, { files }), /no order 9/); await assert.rejects(read.run({ order: '__proto__' }, { files }), /no order/);
});
