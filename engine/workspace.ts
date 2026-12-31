// Workspaces and their steps, read from the folders. The CONTEXT.md of a step is its contract:
// it is the documentation for people, the prompt for the model and the settings for the engine.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

export type Input = { kind: 'working' | 'reference'; path: string; note: string };
export type Worker = { kind: 'script' | 'model' | 'agent' | 'person'; name: string };
/** A judge or "person if open" is asked only when a script leaves something open. A person is always asked. */
export type Check = { kind: 'script' | 'judge' | 'person'; name: string; always: boolean; note: string };
export type Step = {
  id: string; dir: string; title: string; by: Worker; without: string; inputs: Input[]; output: string; checks: Check[];
  back: { step: string; times: number } | null; contract: string;
};
export type Workspace = { name: string; dir: string; steps: Step[] };

export class ContractError extends Error {}

const slash = (p: string) => p.split(sep).join('/');
export const text = (file: string) => readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

/** The lines under one "## Heading". */
function part(md: string, name: string): string {
  const rows = md.split('\n'), from = rows.findIndex((r) => r.trim().toLowerCase() === `## ${name.toLowerCase()}`);
  if (from < 0) return '';
  const to = rows.findIndex((r, i) => i > from && /^##?\s/.test(r));
  return rows.slice(from + 1, to < 0 ? undefined : to).join('\n').trim();
}
const items = (md: string) => md.split('\n').map((r) => /^[-*]\s+(.*)$/.exec(r.trim())?.[1]).filter((x) => x !== undefined);

export function readStep(root: string, dir: string, id: string): Step {
  const file = join(dir, 'CONTEXT.md'), name = slash(relative(root, file));
  const fail = (what: string): never => { throw new ContractError(`${name}: ${what}`); };
  if (!existsSync(file)) fail('the file is missing');
  const md = text(file), title = /^#\s+(.+)$/m.exec(md)?.[1] ?? fail('it needs a title');
  const by = /^By:\s*(script|model|agent|person)(?:\s*:?\s*`([a-z-]+)`)?\s*$/m.exec(md) ?? fail('it needs a line such as "By: model" or "By: script `search`"');
  if (by[1] === 'script' && !by[2]) fail('"By: script" needs the name of the script');
  for (const p of ['Inputs', 'Process', 'Output', 'Check']) if (!part(md, p)) fail(`the part "## ${p}" is missing or empty`);
  const without = /^Without a model:\s*script\s*`([a-z-]+)`\s*$/m.exec(md)?.[1] ?? '';
  const inputs = items(part(md, 'Inputs')).map((row): Input => {
    const m = /^(working|reference):\s*`([^`]+)`\s*(.*)$/.exec(row) ?? fail(`this input is not readable: ${row}`);
    return { kind: m[1] as Input['kind'], path: m[2]!, note: m[3]! };
  });
  const outputs = items(part(md, 'Output')).map((row) => /^`\{case\}\/([^`/]+)`/.exec(row)?.[1] ?? fail(`an output is one file such as \`{case}/${id}.md\``));
  if (outputs.length !== 1) fail('a step has exactly one output file');
  let back: Step['back'] = null;
  const checks: Check[] = [];
  for (const row of items(part(md, 'Check'))) {
    const again = /^on fail:\s*`([^`]+)`,\s*(\d+)\s*times?/.exec(row);
    if (again) { back = { step: again[1]!, times: Number(again[2]) }; continue; }
    const m = /^(script|judge|person|person if open):\s*(?:`([a-z-]+)`)?\s*(.*)$/.exec(row) ?? fail(`this check is not readable: ${row}`);
    if (m[1] === 'script' && !m[2]) fail(`a script check needs a name: ${row}`);
    checks.push({ kind: m[1]!.split(' ')[0] as Check['kind'], name: m[2] ?? '', always: m[1] === 'person', note: m[3]! });
  }
  if (!checks.length) fail('a step without a check is not allowed');
  return { id, dir, title, by: { kind: by[1] as Worker['kind'], name: by[2] ?? '' }, without, inputs, output: outputs[0]!, checks, back, contract: md };
}

export function readWorkspace(root: string, name: string): Workspace {
  const dir = join(root, 'workspaces', name);
  if (!/^[a-z][a-z0-9-]*$/.test(name) || !existsSync(join(dir, 'CONTEXT.md'))) throw new ContractError(`there is no workspace "${name}". There are: ${workspaces(root).join(', ')}`);
  const ids = readdirSync(dir).filter((d) => /^\d{2}_/.test(d) && statSync(join(dir, d)).isDirectory()).sort();
  const steps = ids.map((id) => readStep(root, join(dir, id), id));
  if (!steps.length) throw new ContractError(`workspaces/${name} has no numbered step`);
  return { name, dir, steps };
}

export function workspaces(root: string): string[] {
  const dir = join(root, 'workspaces');
  return existsSync(dir) ? readdirSync(dir).filter((d) => existsSync(join(dir, d, 'CONTEXT.md'))).sort() : [];
}

/** All text files in a folder, by their name inside it. Links to other places are not followed. */
/** A file in another encoding would give wrong letters, and nobody would notice. */
function source(path: string, name: string): string {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(path)).replace(/\r\n/g, '\n'); }
  catch { throw new Error(`${name} is not saved as UTF-8, so its letters cannot be read. Save it as UTF-8`); }
}

export function filesIn(dir: string, base = dir): { name: string; text: string }[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((d) => {
    const path = join(dir, d.name);
    if (d.name.startsWith('.') || d.isSymbolicLink()) return [];
    if (d.isDirectory()) return filesIn(path, base);
    return /\.(?:md|txt)$/i.test(d.name) && !/^CONTEXT\.md$/.test(d.name) ? [{ name: slash(relative(base, path)), text: source(path, slash(relative(base, path))) }] : [];
  });
}

/** The real place of a path from a contract. It never leaves the project. */
export function place(root: string, caseDir: string, path: string): string {
  const full = path.startsWith('{case}/') ? resolve(caseDir, path.slice(7)) : resolve(root, path);
  const home = path.startsWith('{case}/') ? caseDir : root;
  if (full !== home && !full.startsWith(home + sep)) throw new ContractError(`the path ${path} leaves the project`);
  return full;
}

/** A rough size in tokens, on the safe side. */
export const size = (s: string) => Math.ceil(s.length / 3.5);
