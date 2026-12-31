import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { main } from '../engine/cli.ts';
import { lint } from '../engine/lint.ts';
import { addWorkspace, newProject } from '../engine/new.ts';
import { tools } from '../tools/index.ts';
import { file, HOME, project, temp } from './helper.ts';

const run = async (root: string, ...args: string[]) => { const out: string[] = []; const code = await main(args, root, (l) => out.push(l)); return { code, out: out.join('\n') }; };

test('all folders, contracts, links and rules of this project are in order', () => { assert.deepEqual(lint(HOME, tools).problems, []); });
test('nothing has to be installed', () => { const p = JSON.parse(file(HOME, 'package.json')) as Record<string, unknown>; for (const k of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) assert.equal(p[k], undefined); assert.ok(!existsSync(join(HOME, 'package-lock.json'))); });
test('the self-check finds what is broken', () => {
  const root = project(), change = (f: string, from: string | RegExp, to: string) => { const p = join(root, f), old = file(p); assert.ok(old.search(from) >= 0, f); writeFileSync(p, old.replace(from, to)); const found = lint(root, tools).problems; writeFileSync(p, old); return found.join('\n'); };
  assert.equal(lint(root, tools).problems.join(), '');
  assert.match(change('workspaces/answer/03_draft/CONTEXT.md', '02_evidence.md', '02_proof.md'), /which no earlier step makes/); assert.match(change('workspaces/answer/03_draft/CONTEXT.md', '_shared/voice.md', '_shared/tone.md'), /does not exist/);
  assert.match(change('workspaces/answer/04_proof/CONTEXT.md', 'script: `proven`', 'script: `trust`'), /no check "trust"/); assert.match(change('workspaces/answer/04_proof/CONTEXT.md', /## Check[\s\S]*/, ''), /"## Check" is missing/);
  assert.match(change('_shared/tools.md', '| `orders.delete` | deletes an order | never | |\n', ''), /orders\.delete has no row/); assert.match(change('tools/CONTEXT.md', '"day": "date"', '"day": "text"'), /does not have this line/);
  assert.match(change('AGENTS.md', 'engine/CONTEXT.md', 'engine/README.md'), /points to engine\/README\.md/); assert.match(change('CLAUDE.md', '@AGENTS.md', 'Be nice.'), /CLAUDE\.md must hold only/); assert.match(change('AGENTS.md', /$/, '\n'.repeat(5) + 'x\n'.repeat(60)), /more than 60 lines/);
  assert.match(change('workspaces/answer/03_draft/CONTEXT.md', 'reference: `_shared/voice.md`', 'reference: `../../secret.md`'), /leaves the project/);
});
const look = (root: string) => { const r = spawnSync(process.execPath, ['tenet.js', 'check'], { cwd: root, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); };

test('a new project works at once and depends on nothing', async () => {
  const to = join(temp(), 'my-helper'); newProject(HOME, to, { with: ['answer', 'build'] }); look(to);
  assert.deepEqual(readdirSync(join(to, 'workspaces')).sort(), ['answer', 'build']); assert.doesNotMatch(file(to, 'AGENTS.md'), /workspaces\/act|workspaces\/research/); assert.match(file(to, 'AGENTS.md'), /^# my-helper/); assert.ok(!existsSync(join(to, 'workspaces', 'answer', 'knowledge', 'returns.md')));
  assert.match((await run(to, 'ask', 'What does a room cost?')).out, /no sources yet/); writeFileSync(join(to, 'workspaces', 'answer', 'knowledge', 'rooms.md'), 'A room costs 80 euros per night.\n');
  const asked = spawnSync(process.execPath, ['tenet.js', 'ask', 'What does a room cost?'], { cwd: to, encoding: 'utf8', env: { ...process.env, TENET_MODEL: '' } }); assert.equal(asked.status, 0, asked.stdout); assert.match(asked.stdout, /A room costs 80 euros per night\. \[1\]/);
  assert.throws(() => newProject(HOME, to), /not empty/); assert.throws(() => newProject(HOME, join(temp(), 'x'), { with: ['nope'] }), /no workspace "nope"/);
});
test('every choice of workspaces gives a project that is in order, also from a project of a project', () => {
  for (const examples of [false, true]) for (const w of [['answer'], ['act'], ['research'], ['build'], ['research', 'build'], ['act', 'answer'], []]) { const to = join(temp(), 'p'); newProject(HOME, to, { with: w, examples }); assert.deepEqual(lint(to, examples ? tools : []).problems, [], `${w} ${examples}`); const next = join(temp(), 'q'); newProject(to, next, { examples }); assert.deepEqual(lint(next, examples ? tools : []).problems, [], `again ${w} ${examples}`); assert.ok(existsSync(join(next, 'engine', 'LICENSE'))); }
});
test('tenet new says where the sources go, or the tools', async () => {
  const one = join(temp(), 'one'), two = join(temp(), 'two'), made = await run(HOME, 'new', one, '--with', 'answer'); assert.equal(made.code, 0); assert.match(made.out, /sources into workspaces\/answer\/knowledge/);
  const other = await run(one, 'new', two); assert.equal(other.code, 0); assert.ok(existsSync(join(two, 'engine', 'LICENSE'))); const three = await run(HOME, 'new', join(temp(), 'three'), '--with', 'act'); assert.equal(three.code, 0); assert.match(three.out, /tools into tools/); assert.doesNotMatch(three.out, /knowledge/);
});
test('without the examples, nothing speaks of the lamp shop', () => {
  const to = join(temp(), 'p'); newProject(HOME, to); const all = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(join(d, e.name)) : e.name.endsWith('.md') ? [join(d, e.name)] : []));
  for (const f of all(to)) assert.doesNotMatch(readFileSync(f, 'utf8'), /\blamps?\b|`orders\.|order 1042/i, f); assert.match(file(to, 'tools', 'CONTEXT.md'), /There is no tool yet/);
});
test('a project gets only what fits to its workspaces', async () => {
  const to = join(temp(), 'doer'); newProject(HOME, to, { with: ['act'], examples: true }); assert.ok(!existsSync(join(to, 'doors'))); assert.match(file(to, 'AGENTS.md'), /People use `do` instead of `start`/); assert.doesNotMatch(file(to, 'AGENTS.md'), /doors|04_review/); assert.doesNotMatch(file(to, '.env.example'), /TELEGRAM|TENET_WEB/);
  const help = (await run(to, 'help')).out; assert.match(help, /tenet do/); assert.doesNotMatch(help, /tenet (?:web|measure|research|ask)/); assert.match((await run(to, 'ask', 'x')).out, /no workspace "answer"/); assert.match((await run(to, 'measure')).out, /no folder measure/);
});
test('a workspace made like another one has its proof and its own sources', async () => {
  process.env.TENET_MODEL = ''; const root = project(); assert.match((await run(root, 'add', 'support', '--like', 'answer')).out, /tenet ask --in support/); assert.deepEqual(lint(root, tools).problems, []); assert.match(file(root, 'AGENTS.md'), /`workspaces\/support\/CONTEXT\.md`/);
  writeFileSync(join(root, 'workspaces', 'support', 'knowledge', 'login.md'), 'You can reset your password on the login page.\n'); assert.match((await run(root, 'ask', '--in', 'support', 'How do I reset my password?')).out, /reset your password on the login page\. \[1\]/); assert.match((await run(root, 'ask', '--in', 'support', 'What does express delivery cost?')).out, /found no passage/);
});
test('plain steps have gaps to fill in, and the self-check asks for it', async () => {
  const root = project(), said = (await run(root, 'add', 'newsletter', 'topic', 'draft', 'edit')).out; assert.match(said, /prove nothing by themselves/); assert.match(file(root, 'workspaces', 'newsletter', '02_draft', 'CONTEXT.md'), /\{case\}\/01_topic\.md/);
  assert.equal(lint(root, tools).problems.filter((p) => /gap from the template/.test(p)).length, 4); assert.equal(lint(root, tools).problems.length, 4);
  for (const f of ['CONTEXT.md', '01_topic/CONTEXT.md', '02_draft/CONTEXT.md', '03_edit/CONTEXT.md']) { const p = join(root, 'workspaces', 'newsletter', f); writeFileSync(p, file(p).replace(/\((?:[A-Z][^()]*\.|what happens here)\)/g, 'Filled in.')); } assert.deepEqual(lint(root, tools).problems, []);
  assert.throws(() => addWorkspace(root, 'newsletter', ['a']), /already there/); assert.throws(() => addWorkspace(root, '../x', ['a']), /small letters/); assert.throws(() => addWorkspace(root, 'x', []), /name the steps/); assert.throws(() => addWorkspace(root, 'x', [], 'nope'), /no workspace "nope"/);
});
test('one damaged case does not hide the others', async () => {
  process.env.TENET_MODEL = ''; const root = project(); await run(root, 'ask', 'What does a repair cost?'); await run(root, 'ask', 'How long is a gift card valid?'); const dir = join(root, 'workspaces', 'answer', 'cases'), first = readdirSync(dir).filter((d) => /^2/.test(d))[0]!; writeFileSync(join(dir, first, 'record.jsonl'), 'x\ny\n');
  const said = (await run(root, 'status')).out; assert.match(said, new RegExp(`${first}  the record of ${first} is damaged in line 1`)); assert.equal(said.trim().split('\n').length, 2); assert.match(said, /answered|finished/);
});
test('the command line', async () => {
  process.env.TENET_MODEL = '';
  const root = project(); assert.match((await run(root, 'help')).out, /tenet ask/); assert.equal((await run(root, 'dance')).code, 1); assert.match((await run(root, 'research', 'What is new?', 'gone.md')).out, /cannot find the file gone\.md/); assert.match((await run(root, 'ask')).out, /question is missing/);
  const asked = await run(root, 'ask', 'What does express delivery cost?'); assert.equal(asked.code, 0); assert.match(asked.out, /14\.90 euros/); const id = /Case (\w+)/.exec(asked.out)![1]!;
  assert.match((await run(root, 'status')).out, new RegExp(`${id}  answer    answered`)); assert.match((await run(root, 'show', id)).out, /# Proof: proven[\s\S]*The record is whole\./);
  assert.equal((await run(root, 'forget', id)).code, 1); assert.ok(existsSync(join(root, 'workspaces', 'answer', 'cases'))); assert.match((await run(root, 'forget', id, '--yes')).out, /Deleted/); assert.match((await run(root, 'status')).out, /no case yet/);
  const began = await run(root, 'do', 'Move order 1042 to 8 January 2027'); assert.equal(began.code, 0); assert.match(began.out, /Now it is your turn: Look\.[\s\S]*02_look[\s\S]*tenet next/);
  assert.match((await run(root, 'yes', /next (\w+)/.exec(began.out)![1]!)).out, /name after --by is missing/);
});
test('a task of the build workspace goes from the plan to the last look', async () => {
  const root = project(); rmSync(join(root, 'test'), { recursive: true, force: true }); writeFileSync(join(root, 'package.json'), '{"type":"module","scripts":{"test":"node -e \\"process.exit(require(\'fs\').existsSync(\'broken\')?1:0)\\""}}');
  const began = await run(root, 'start', 'build', 'Say hello in French'), id = /next (\w+)/.exec(began.out)![1]!, dir = join(root, 'workspaces', 'build', 'cases', readdirSync(join(root, 'workspaces', 'build', 'cases')).find((d) => d.endsWith(id))!), put = (f: string, s: string) => writeFileSync(join(dir, f), s);
  put('02_plan.md', '# Plan\n\nOne line changes.\n'); assert.match((await run(root, 'next', id)).out, /A person has to decide 02_plan now\. Agents: show this/); assert.match((await run(root, 'yes', id, '--by', 'Anna')).out, /Change\./);
  put('03_change.md', 'Done.\n'); mkdirSync(join(root, 'broken')); assert.match((await run(root, 'next', id)).out, /npm test failed/); rmSync(join(root, 'broken'), { recursive: true }); put('03_change.md', 'Done again.\n'); assert.match((await run(root, 'next', id)).out, /Review\./);
  put('04_review.md', 'fail: the accent is missing\n'); assert.match((await run(root, 'next', id)).out, /Change\.[\s\S]*last-try\.md/); put('03_change.md', 'With the accent.\n'); await run(root, 'next', id); put('04_review.md', 'pass\n'); assert.match((await run(root, 'next', id)).out, /A person has to decide 05_summary/);
  assert.equal((await run(root, 'yes', id, '--by', 'Anna')).code, 0);
});
test('no text of the project has a long dash, a real key or a line for an agent', () => {
  const all = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (/^(?:\.git|node_modules|cases)$/.test(e.name) ? [] : all(join(d, e.name))) : /\.(?:md|ts|js|html|json|txt|yml|css|svg)$/.test(e.name) ? [join(d, e.name)] : []));
  const dash = String.fromCharCode(0x2014), said = new RegExp(['co-authored' + '-by', 'generated' + ' with', 'sk-' + 'ant-[a-z0-9]'].join('|'), 'i');
  for (const f of all(HOME)) { if (f.endsWith('CODE_OF_CONDUCT.md')) continue; const s = readFileSync(f, 'utf8'); assert.ok(!s.includes(dash), `${f} has a long dash`); assert.ok(!said.test(s), f); }
});
