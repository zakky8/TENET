// Makes the parts of the website that come from the project itself, so that the page never shows anything the project
// does not do: the proof as a browser file, the measured set with its verdicts, and the files of a real case.
// Run: npm run site

import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { items, proofOf } from '../measure/measure.ts';
import { advance, startCase } from '../engine/run.ts';
import { readWorkspace, text } from '../engine/workspace.ts';

const root = join(import.meta.dirname, '..');

/** The same file without its types. Node takes them out, so nothing else changes. */
const plain = (file: string) => `// Made from engine/${file} by docs/build.ts. Do not change it here.\n${stripTypeScriptTypes(text(join(root, 'engine', file))).replace(/^import\s+from.*$/gm, '').replace(/\.ts'/g, ".js'").replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n')}`;

const set = () => items(root).map((i) => {
  // a sentence with a link in it is refused before it becomes a statement
  const p = proofOf(root, i), s = p.statements[0], why = s?.why ?? p.why.slice(0, 1);
  return { kind: i.kind, true: i.true, says: i.says, quote: i.quote, from: i.source, verdict: s?.verdict ?? p.verdict, why: why.map((w) => w.replace(/^\[1\]: /, '')).join(', and ') };
});

async function walk() {
  const temp = mkdtempSync(join(tmpdir(), 'tenet-site-'));
  try {
    for (const f of ['_shared', 'workspaces']) cpSync(join(root, f), join(temp, f), { recursive: true, filter: (p) => !/[\\/]cases[\\/]2/.test(p) });
    const c = startCase(temp, 'answer', 'How long can I send an item back?', 'website');
    await advance(c);
    return readWorkspace(root, 'answer').steps.map((s) => ({
      id: s.id, title: s.title, purpose: s.contract.split('\n').slice(1).find((r) => r.trim())!, who: s.by.kind === 'model' ? 'model' : 'script', judged: s.checks.some((k) => k.kind === 'judge'), reads: s.inputs.map((i) => i.path.replace('{case}/', '')), check: s.checks.map((k) => k.note), wrote: text(join(c.dir, s.output)).trim(), output: s.output,
    }));
  } finally { rmSync(temp, { recursive: true, force: true }); }
}

export async function site(): Promise<Record<string, string>> {
  const gift = text(join(root, 'workspaces', 'answer', 'knowledge', 'gift-cards.md'));
  return {
    'engine/text.js': plain('text.ts'),
    'engine/proof.js': plain('proof.ts'),
    'data.js': `// Made by docs/build.ts from the project. Do not change it here.\nexport const source = ${JSON.stringify({ name: 'gift-cards.md', text: gift })};\nexport const steps = ${JSON.stringify(await walk(), null, 1)};\nexport const set = [\n${set().map((s) => JSON.stringify(s)).join(',\n')}\n];\n`,
  };
}

if (process.argv[1] && import.meta.filename === process.argv[1]) for (const [name, body] of Object.entries(await site())) { writeFileSync(join(import.meta.dirname, name), body); console.log(`docs/${name}  ${Math.ceil(body.length / 1024)} KB`); }
