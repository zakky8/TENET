import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { site } from '../docs/build.ts';
import { main } from '../engine/cli.ts';
import { count } from '../measure/measure.ts';
import { file, HOME, project } from './helper.ts';

const page = file(HOME, 'docs', 'index.html'), read = file(HOME, 'README.md').replace(/\r/g, ''), rows = count(HOME);
const sum = (yes: boolean, k: 'all' | 'proven' | 'ask' | 'wrong') => rows.filter((r) => r.true === yes).reduce((n, r) => n + r[k], 0);

test('the website shows what the project does today', async () => {
  const plain = (s: string) => s.replace(/\s+/g, ''); // another version of Node can leave other gaps where it took the types out
  for (const [name, body] of Object.entries(await site())) assert.ok(plain(file(HOME, 'docs', name)) === plain(body), `docs/${name} is old. Run: npm run site`);
});
test('the browser gets the same verdicts as the engine', async () => {
  const { prove } = await import('../docs/engine/proof.js' as string) as typeof import('../engine/proof.ts'), { set } = await import('../docs/data.js' as string) as { set: { says: string; quote: string; from: string; verdict: string; kind: string }[] };
  for (const s of set) { const p = prove(`${s.kind === 'no mark' ? s.says : s.says.replace(/([.!?]?)$/, ' [1]$1')}\n\n## Quotes\n\n[1] ${s.from}: "${s.quote}"`, [{ name: s.from, text: file(HOME, 'measure', 'sources', s.from) }]); assert.equal(p.statements[0]?.verdict ?? p.verdict, s.verdict, s.says); }
});
test('every number on the page and in the README is counted', () => {
  const seen = page.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ');
  for (const words of [`${sum(false, 'all')} tricks. The script signs none.`, `${sum(true, 'all')} true statements and ${sum(false, 'all')} tricked ones`, `${sum(true, 'proven')} hold`, `${sum(true, 'ask') + sum(false, 'ask')} hang`, `${sum(true, 'ask')} true ones and ${sum(false, 'ask')} tricks`, `${sum(false, 'wrong')} fell`]) assert.ok(seen.includes(words), words);
  assert.equal(sum(false, 'proven'), 0); assert.equal(sum(true, 'wrong'), 0);
  for (const [name, yes] of [['True', true], ['Tricked', false]] as const) assert.ok(read.includes(`| ${name} statements | ${sum(yes, 'all')} | ${sum(yes, 'proven')} | ${sum(yes, 'ask')} | ${sum(yes, 'wrong')} |`), name);
});
test('the trial of the judge is told in the same way everywhere', () => {
  const judge = file(join(HOME, 'measure', 'JUDGE.md')), [, right, all] = /\*\*Result:\*\* (\d+) of (\d+) decisions/.exec(judge)!, [, tricks, , through] = /\| Tricked statements \| (\d+) \| (\d+) \| (\d+) \|/.exec(judge)!;
  assert.equal(Number(all), sum(true, 'ask') + sum(false, 'ask')); assert.equal(Number(tricks), sum(false, 'ask')); assert.equal(judge.match(/^- ".*?" /gm)!.length, Number(through)); for (const text of [read, page]) assert.match(text, new RegExp(`decided ${right} of the ${all} open \\w+ correctly and let ${through} tricks through`));
});
test('the example in the README is what the program says', async () => {
  process.env.TENET_MODEL = ''; const out: string[] = []; await main(['ask', 'How long can I send a lamp back?'], project(), (l) => out.push(l));
  const said = out.join('\n').replace(/\n\nCase [\s\S]*$/, '').trim(); assert.ok(read.includes(said), said);
});
test('the page loads nothing from elsewhere, and every link on it leads somewhere', () => {
  for (const m of page.matchAll(/(?:src|href)="([^"]+)"/g)) { const to = m[1]!; if (to.startsWith('#')) assert.ok(page.includes(`id="${to.slice(1)}"`), to); else if (!/^https:/.test(to)) assert.ok(existsSync(join(HOME, 'docs', to)), to); }
  assert.doesNotMatch(page, /<(?:script|link|img)[^>]+(?:src|href)="https?:(?!\/\/zakky8\.github\.io\/TENET\/")/); assert.doesNotMatch(page, /<style|<script(?! type="application\/ld\+json"| type="module" src=)| style="| on[a-z]+="/); assert.ok(existsSync(join(HOME, 'docs', 'og.png'))); JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(page)![1]!);
});
