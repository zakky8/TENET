// Counts what the proof does with true and with tricked statements.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Model } from '../engine/models.ts';
import { prove } from '../engine/proof.ts';
import type { Proof, Verdict } from '../engine/proof.ts';
import { statementText } from '../engine/steps.ts';
import { filesIn, text } from '../engine/workspace.ts';

/** `true`: does the passage really say this? `quote` is the quote that the draft gives for it. */
export type Item = { kind: string; true: boolean; says: string; source: string; quote: string };
export type Row = { kind: string; true: boolean; all: number; proven: number; ask: number; wrong: number };

export const items = (root: string) => JSON.parse(text(join(root, 'measure', 'set.json'))) as Item[];
const sources = (root: string) => filesIn(join(root, 'measure', 'sources'));

export function proofOf(root: string, i: Item): Proof {
  const marked = /[.!?]$/.test(i.says) ? `${i.says.slice(0, -1)} [1]${i.says.at(-1)}` : `${i.says} [1]`;
  return prove(`${i.kind === 'no mark' ? i.says : marked}\n\n## Quotes\n\n[1] ${i.source}: "${i.quote}"`, sources(root));
}
export const verdictOf = (root: string, i: Item): Verdict => { const p = proofOf(root, i); return p.statements[0]?.verdict ?? p.verdict; };

export function count(root: string): Row[] {
  const rows = new Map<string, Row>();
  for (const i of items(root)) {
    const key = `${i.true} ${i.kind}`, r = rows.get(key) ?? { kind: i.kind, true: i.true, all: 0, proven: 0, ask: 0, wrong: 0 };
    r.all++; r[verdictOf(root, i)]++; rows.set(key, r);
  }
  return [...rows.values()].sort((a, b) => Number(b.true) - Number(a.true));
}

export function report(rows: Row[]): string {
  const part = (yes: boolean) => rows.filter((r) => r.true === yes), sum = (l: Row[], k: 'all' | 'proven' | 'ask' | 'wrong') => l.reduce((n, r) => n + r[k], 0);
  const table = (l: Row[]) => ['| What it is | All | Proven | Judge | Refused |', '|---|---:|---:|---:|---:|', ...l.map((r) => `| ${r.kind} | ${r.all} | ${r.proven} | ${r.ask} | ${r.wrong} |`), `| **together** | **${sum(l, 'all')}** | **${sum(l, 'proven')}** | **${sum(l, 'ask')}** | **${sum(l, 'wrong')}** |`].join('\n');
  return `# Results\n\nMade by \`node tenet measure\` from \`measure/set.json\`. No model was called.\n\n- **Proven**: the script signs it alone. A tricked statement here would be a real hole.\n- **Judge**: it is not a whole passage, letter for letter, so a judge or a person has to decide.\n- **Refused**: it never gets further.\n\n## True statements\n\n${table(part(true))}\n\n## Tricked statements\n\n${table(part(false))}\n`;
}

export async function measure(root: string, out: (line: string) => void, model: Model | null): Promise<number> {
  const rows = count(root), md = report(rows);
  writeFileSync(join(root, 'measure', 'RESULTS.md'), md);
  out(md.replace(/^# Results\n\n/, ''));
  if (!model) return rows.some((r) => !r.true && r.proven) ? 1 : 0;
  // the same instructions and the same view that the judge has in a real case
  const open = items(root).filter((i) => verdictOf(root, i) === 'ask'), seen = open.map((i, n) => statementText(proofOf(root, i), 0, n + 1, sources(root)));
  let right = 0;
  const missed: string[] = [];
  for (let at = 0; at < open.length; at += 10) {
    const a = await model.ask({ system: text(join(root, '_shared', 'judge.md')), user: `<file name="proof.md">\n${seen.slice(at, at + 10).join('\n\n')}\n</file>\n\nDecide about these numbers: ${open.slice(at, at + 10).map((_, k) => at + k + 1).join(', ')}` });
    open.slice(at, at + 10).forEach((i, k) => {
      const yes = new RegExp(`^\\W*${at + k + 1}\\W*[:.)]\\W*yes\\b`, 'im').test(a.text);
      if (yes === i.true) right++; else missed.push(`${i.true ? 'refused, but true' : 'let through, but tricked'}: ${i.says}`);
    });
  }
  out(`The judge ${model.name} was right about ${right} of ${open.length} open statements.${missed.length ? `\n${missed.map((m) => `- ${m}`).join('\n')}` : ''}`);
  return 0;
}
