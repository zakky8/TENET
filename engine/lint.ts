// "tenet check": are all folders, contracts, links and rules in order? A project that passes can be walked by anybody.

import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { readRules } from './gate.ts';
import type { Tool } from './gate.ts';
import { brokenLine } from './record.ts';
import { cases } from './run.ts';
import { checks, scripts } from './steps.ts';
import { place, readWorkspace, size, text, workspaces } from './workspace.ts';

/** A step reads little, or it is two steps. This counts its contract and its fixed texts. */
export const SMALL = 8_000;
const LINES = 60;
/** The gaps in _templates stand in brackets, alone in their line or row. */
const OPEN = /^(?:\d\. )?\([A-Z][^()]*\.\)$|\| \(what happens here\) \|/m;

export type Row = { step: string; who: string; reads: number };

export function lint(root: string, tools: Tool[]): { problems: string[]; rows: Row[] } {
  const problems: string[] = [], rows: Row[] = [];
  const bad = (what: string) => void problems.push(what), attempt = (run: () => void) => { try { run(); } catch (e) { bad((e as Error).message); } };

  const entry = join(root, 'AGENTS.md');
  if (!existsSync(entry)) bad('AGENTS.md is missing');
  else if (text(entry).trim().split('\n').length > LINES) bad(`AGENTS.md has more than ${LINES} lines. It only shows the way, the rest belongs in the folders`);
  for (const [file, line] of [['CLAUDE.md', '@AGENTS.md'], ['GEMINI.md', '@./AGENTS.md']] as const) if (!existsSync(join(root, file)) || text(join(root, file)).trim() !== line) bad(`${file} must hold only the line ${line}`);

  if (!workspaces(root).length) bad('there is no workspace');
  for (const name of workspaces(root)) if (existsSync(entry) && !text(entry).includes(`workspaces/${name}/CONTEXT.md`)) bad(`AGENTS.md does not show the way to workspaces/${name}/CONTEXT.md`);
  for (const name of workspaces(root)) attempt(() => {
    const ws = readWorkspace(root, name), about = text(join(ws.dir, 'CONTEXT.md')), made = ['asked.txt', 'sources/', 'last-try.md'];
    if (OPEN.test(about)) bad(`workspaces/${name}/CONTEXT.md still has a gap from the template. Fill in what is in brackets`);
    ws.steps.forEach((s, i) => {
      const at = `workspaces/${name}/${s.id}`;
      if (Number(s.id.slice(0, 2)) !== i + 1) bad(`${at}: the numbers of the steps have a gap here`);
      if (!about.includes(`\`${s.id}\``)) bad(`workspaces/${name}/CONTEXT.md does not name the step ${s.id}`);
      if (OPEN.test(s.contract)) bad(`${at}/CONTEXT.md still has a gap from the template. Fill in what is in brackets`);
      if (s.by.kind === 'script' && !scripts[s.by.name]) bad(`${at}: there is no script "${s.by.name}"`);
      if (s.without && !scripts[s.without]) bad(`${at}: there is no script "${s.without}"`);
      for (const c of s.checks) if (c.kind === 'script' && !checks[c.name]) bad(`${at}: there is no check "${c.name}"`); else if (c.name === 'untouched' && s.by.kind !== 'script') bad(`${at}: only the file of a script can be "untouched"`);
      let reads = size(s.contract);
      for (const x of s.inputs) attempt(() => {
        const file = place(root, join(ws.dir, 'cases', 'x'), x.path);
        if (x.path.startsWith('{case}/')) { if (!made.includes(x.path.slice(7))) bad(`${at} reads ${x.path}, which no earlier step makes`); return; }
        if (!existsSync(file)) return bad(`${at} reads ${x.path}, which does not exist`);
        if (x.kind === 'working') bad(`${at}: ${x.path} is the same in every case, so it is a reference`);
        if (!x.path.endsWith('/')) reads += size(text(file));
      });
      if (reads > SMALL) bad(`${at} reads about ${reads} tokens before the case itself. The most is ${SMALL}`);
      if (!s.output.startsWith(s.id)) bad(`${at}: its output is called ${s.output}. It must begin with ${s.id}`);
      if (s.back && !ws.steps.slice(0, i + 1).some((b) => b.id === s.back!.step)) bad(`${at}: "on fail" leads to ${s.back.step}, which is not an earlier step`);
      made.push(s.output);
      rows.push({ step: `${name}/${s.id}`, who: s.by.name || s.by.kind, reads });
    });
  });

  attempt(() => {
    const file = join(root, '_shared', 'tools.md'), help = join(root, 'tools', 'CONTEXT.md');
    if (!existsSync(file)) return;
    const table = readRules(text(file)), values = existsSync(help) ? text(help) : '';
    for (const r of table) {
      const t = tools.find((x) => x.name === r.tool);
      if (!t) { bad(`_shared/tools.md names ${r.tool}, but tools/ has no such tool`); continue; }
      for (const l of r.limits) if (!Object.hasOwn(t.args, l.arg)) bad(`_shared/tools.md limits "${l.arg}" of ${r.tool}, which it does not have`);
    }
    for (const t of tools) {
      if (!table.some((r) => r.tool === t.name)) bad(`${t.name} has no row in _shared/tools.md, so nobody can use it`);
      const line = `- \`${t.name}\` ${JSON.stringify(t.args).replace(/,/g, ', ').replace(/:/g, ': ')}`;
      if (!values.includes(line)) bad(`tools/CONTEXT.md does not have this line: ${line}`);
    }
  });

  for (const file of pages(root)) {
    const md = text(file).replace(/^```[\s\S]*?^```/gm, ''), name = relative(root, file).split(sep).join('/');
    const links = [...md.matchAll(/(?<!`)\[[^\]\n]*\]\(([^)\s]+)\)/g)].map((m) => m[1]!).filter((l) => !/^(?:[a-z]+:|#)/i.test(l)).map((l) => resolve(dirname(file), decodeURI(l.split('#')[0]!)));
    const named = [...md.matchAll(/`((?:_shared|_templates|workspaces|engine|tools|doors|measure|test|docs)\/[^`\s{}<>*]*)`/g)].map((m) => resolve(root, m[1]!));
    for (const l of new Set([...links, ...named])) if (!existsSync(l)) bad(`${name} points to ${relative(root, l).split(sep).join('/')}, which does not exist`);
  }

  for (const c of cases(root)) { const line = brokenLine(join(root, 'workspaces', c.ws, 'cases', c.id)); if (line) bad(`the record of ${c.id} was changed at line ${line}`); }
  return { problems: [...new Set(problems)], rows };
}

/** The texts of the project, without the files of the cases. */
function pages(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const path = join(dir, d.name);
    if (d.isDirectory()) return /^(?:node_modules|cases|knowledge|_templates|\..*)$/.test(d.name) ? [] : pages(path);
    return d.name.endsWith('.md') ? [path] : [];
  });
}
