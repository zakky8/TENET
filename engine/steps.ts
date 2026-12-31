// The scripts and checks that the contracts name. A script writes the output of a step, a check reads it.
// A check answers with what is wrong (fail) and with what somebody has to decide (open).

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fingerprint, readPlan, readRules, rule, show } from './gate.ts';
import type { Call, Rule, Tool } from './gate.ts';
import { chapters, find, followedBy, pageOf, partOf, prove, read } from './proof.ts';
import type { Chapter, Proof, Source } from './proof.ts';
import { hash, note, readRecord } from './record.ts';
import type { Case } from './run.ts';
import { answers, leftOut, line, quoteDraft, readEvidence, search, writeEvidence } from './search.ts';
import { about, COLON } from './text.ts';
import { ContractError, filesIn, place, text } from './workspace.ts';
import type { Step } from './workspace.ts';

export type Ctx = { c: Case; step: Step; tools: Tool[] };
export type Found = { fail: string[]; open: string[] };

/** The work cannot go on without a person. */
export class Stop extends Error { why: string[]; constructor(why: string[]) { super(why.join('; ')); this.why = why; } }

/** Reads an input. A script sees only what its contract lists. */
function input(ctx: Ctx, part: string): string {
  const i = ctx.step.inputs.find((x) => x.path.includes(part));
  if (!i) throw new ContractError(`${ctx.step.id}: the contract lists no input with "${part}"`);
  const file = place(ctx.c.root, ctx.c.dir, i.path);
  if (!existsSync(file)) throw new Stop([`the file ${i.path.replace('{case}/', '')} is missing`]);
  return text(file);
}
const output = (ctx: Ctx) => text(join(ctx.c.dir, ctx.step.output));
const question = (ctx: Ctx) => input(ctx, 'question').replace(/^# .*\n+/, '').trim();
const sources = (ctx: Ctx): Source[] => ctx.step.inputs.filter((i) => i.path.endsWith('/')).flatMap((i) => filesIn(place(ctx.c.root, ctx.c.dir, i.path)));
const rules = (ctx: Ctx): Rule[] => readRules(input(ctx, 'tools.md'));
const quoted = (s: string) => s.split('\n').map((r) => `> ${r}`).join('\n>\n');
/** What a tool said, line by line. The sign in front keeps it apart from what the engine says about it. */
const cite = (s: string) => s.trim().split('\n').map((r) => `> ${r}`.trimEnd()).join('\n');

/** The title of a source, from the lines between "---" at its top, or its file name. Two files can have the same title. */
function nameOf(s: Source, all: Source[]): string {
  const get = (o: Source) => about(o.text, 'title') || o.name, title = get(s);
  return all.some((o) => o !== s && get(o) === title) ? `${title} (${s.name})` : title;
}

const proofOf = (ctx: Ctx): Proof => prove(input(ctx, 'draft'), sources(ctx), question(ctx));
/** What a draft keeps quiet, what it calls open although a source seems to answer it, and headings it made up. */
function doubts(ctx: Ctx, p: Proof): { kind: 'left out' | 'open point' | 'heading'; text: string; source: string; about: string }[] {
  const open = p.gaps.flatMap((gap) => { const a = answers(gap, sources(ctx)); return a ? [{ kind: 'open point' as const, ...a, about: gap }] : []; });
  const said = p.statements.map((s) => ({ text: s.text, quoted: s.marks.map((m) => p.quotes.find((q) => q.mark === m)?.sentence ?? '').join(' ') }));
  const quiet = ctx.step.inputs.some((i) => i.path.includes('evidence')) ? leftOut(question(ctx), readEvidence(input(ctx, 'evidence')), said) : [];
  return [...open, ...quiet.filter((f) => !open.some((o) => o.text === f.text)).map((f) => ({ kind: 'left out' as const, ...f, about: '' })), ...p.topics.map((about) => ({ kind: 'heading' as const, text: '', source: '', about }))];
}
const numbered = (p: Proof, v: string) => p.statements.flatMap((s, i) => (s.verdict === v ? [`${i + 1}: "${s.text}" ${s.why.join('; ')}`] : []));

/** Why a tool failed, in words that may be in a reply. The folders of this computer are nobody's business. */
export function trouble(e: unknown, root: string): string {
  const { code, path, message } = e as NodeJS.ErrnoException;
  if (code && path) return code === 'ENOENT' ? `there is no file ${basename(path)}` : `the file ${basename(path)} cannot be used (${code})`;
  return String(message ?? e).split('\n')[0]!.replaceAll(root, '').replace(/[.\s]+$/, '').slice(0, 300) || 'the tool gave no reason';
}

/** One statement with its quotes, what the script noticed, and the passage it comes from. This is what a judge gets to see. */
export function statementText(p: Proof, i: number, number: number, all: Source[]): string {
  const s = p.statements[i]!, uses = s.marks.map((m) => p.quotes.find((q) => q.mark === m)).filter((q) => q !== undefined);
  const from = uses.map((q) => (q.wrong ? `- [${q.mark}] ${q.source}: "${q.text}" (${q.wrong})` : `- [${q.mark}] ${q.source}, line ${q.line}: "${q.text}"`));
  const around = s.verdict !== 'ask' ? [] : uses.filter((q, k) => uses.findIndex((o) => o.source === q.source && o.at === q.at) === k)
    .map((q) => { const page = pageOf(all.find((x) => x.name === q.source)!), then = followedBy(page, q.at); return `The passage of [${q.mark}]${q.head ? `, under "${q.head}"` : ''}${then ? `, followed by "${then}"` : ''}:\n\n${page[q.at]!.rows.map((r) => `> ${line(r)}`).join('\n')}`; });
  return [`## ${number}. ${s.verdict}`, s.text, from.join('\n') || '- no quote', ...(s.why.length ? [`The script noticed: ${s.why.join('; ')}`] : []), ...around].join('\n\n');
}

function calls(ctx: Ctx, part: string): Call[] {
  const p = readPlan(input(ctx, part));
  if (p.why.length) throw new Stop(p.why);
  return p.calls;
}

export const scripts: Record<string, (ctx: Ctx) => string | Promise<string>> = {
  /** Cleans what came in at the door: no control characters and no invisible signs. */
  take(ctx) {
    const said = input(ctx, 'asked').normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, (ch) => (ch === '\n' || ch.codePointAt(0) === 0x200c || ch.codePointAt(0) === 0x200d ? ch : ch === '\t' ? ' ' : ''));
    return `# ${ctx.step.title}\n\n${said.replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()}\n`;
  },

  search(ctx) {
    const all = sources(ctx), found = search(question(ctx), all);
    if (!all.length) throw new Stop(['there are no sources yet. Put text files into the folder that the contract names']);
    if (!found.length) throw new Stop(['the search found no passage with the words of this question']);
    return `# Evidence\n\nSearched ${all.length} files.\n\n${writeEvidence(found)}\n`;
  },

  quote: (ctx) => quoteDraft(question(ctx), readEvidence(input(ctx, 'evidence'))),

  prove(ctx) {
    const p = proofOf(ctx), all = sources(ctx);
    const rows = p.statements.map((_, i) => statementText(p, i, i + 1, all));
    const quiet = doubts(ctx, p).map((m, i) => `## ${p.statements.length + i + 1}. ${m.kind}\n\n${m.kind === 'heading' ? `The draft puts this heading above ${p.statements.filter((s) => s.topic === m.about).length} statements, and no source has it: ${m.about}` : `${m.about ? `The draft says that no source answers this: ${m.about}\n\nBut ${m.source} says:` : `The draft does not tell this, from ${m.source}:`}\n\n> ${m.text}`}`);
    return `# Proof: ${p.verdict}\n\n${[...rows, ...quiet, ...(p.why.length ? [`## The draft itself\n\n${p.why.map((w) => `- ${w}`).join('\n')}`] : [])].join('\n\n')}\n`;
  },

  reply(ctx) {
    const p = proofOf(ctx), all = sources(ctx), used = new Map<string, number>(), cited = new Set(p.statements.flatMap((s) => s.marks.map((m) => { const q = p.quotes.find((x) => x.mark === m); return q ? `${q.source} ${q.at}` : ''; })));
    const from = (m: number, own: boolean, whole: boolean) => {
      const q = p.quotes.find((x) => x.mark === m), s = q && all.find((x) => x.name === q.source);
      if (!q || !s) return '';
      // nobody can see in a reply that its section says more, so the reply says it
      const page = pageOf(s), { from: a, to: z } = partOf(page, q.at), more = page.slice(a, z + 1).some((_, k) => !cited.has(`${q.source} ${a + k}`)), then = followedBy(page, q.at);
      const title = about(s.text, 'title'), under = q.head === title ? '' : title && q.head.startsWith(`${title} > `) ? q.head.slice(title.length + 3) : q.head;
      const links = page[q.at]!.rows.filter((r) => whole || r.line === q.line).flatMap((r) => r.links);
      return `${nameOf(s, all)}, ${about(s.text, 'link') || `line ${q.line}`}${own && under ? `, under "${under}"` : ''}${more ? ', part of a longer section' : ''}${then ? `, followed by "${then}"` : ''}${links.map((l) => `\n    ${l}`).join('')}`;
    };
    const mark = (f: string) => { if (!used.has(f)) used.set(f, used.size + 1); return `[${used.get(f)}]`; };
    const marks = (s: { marks: number[]; rows?: string[] }, own: boolean) => [...new Set(s.marks.map((m) => mark(from(m, own, Boolean(s.rows)))))].join(' ');
    // a list that a sentence announces has its mark there, and every other line has its own
    const told = (rows: string[], sign: string) => rows.map((r, i) => (i && COLON.test(rows[0]!) ? r : `${r} ${sign}`));
    // the same heading in two files, or no heading at all, would not say which place it is about
    const parts = chapters(p), many = new Set(parts.map((c) => c.source)).size > 1, file = (c: Chapter) => nameOf(all.find((s) => s.name === c.source)!, all);
    const heading = (c: Chapter) => (!many || c.own || !c.source ? c.title : !c.title ? file(c) : parts.some((o) => o.title === c.title && o.source !== c.source) ? `${c.title} (${file(c)})` : c.title);
    // a passage that is proven comes from the source itself, and not from the draft
    const body = parts.map((c) => `${heading(c) ? `## ${heading(c)}\n\n` : ''}${c.statements.flatMap((s) => (s.rows ? told(s.rows, marks(s, c.own)) : [`${s.text} ${marks(s, c.own)}`])).join('\n')}`).join('\n\n');
    const gaps = p.gaps.length ? `\n\nMy sources do not answer this:\n${p.gaps.map((g) => `- ${g}`).join('\n')}` : '';
    return `# Reply\n\n${body}${gaps}\n\nSources:\n${[...used].map(([f, n]) => `[${n}] ${f}`).join('\n')}\n`;
  },

  /** Lists the sources of a report. */
  gather(ctx) {
    const all = sources(ctx);
    if (all.length < 2) throw new Stop(['a report needs at least two sources. Put them as text files into the folder "sources" of this case']);
    return `# Sources\n\n${all.map((s) => `- \`${s.name}\`: ${s.text.split(/\s+/).length} words`).join('\n')}\n`;
  },

  /** Runs what only reads, and only when the table allows it without a question. */
  async look(ctx) {
    const list = calls(ctx, 'look'), table = rules(ctx), out: string[] = [];
    for (const [i, c] of list.entries()) {
      const tool = ctx.tools.find((t) => t.name === c.tool), may = rule(c, table, ctx.tools);
      if (!tool?.reads || may.rule !== 'allow') throw new Stop([`${c.tool} may not run at this step`]);
      let said = '';
      try { said = await tool.run(c.args, { files: join(ctx.c.ws.dir, 'files') }); } catch (e) { said = `This did not work: ${trouble(e, ctx.c.root)}.`; }
      out.push(`## ${i + 1}. ${show(c)}\n\n${cite(said)}`);
    }
    return `# Facts\n\n${out.join('\n\n') || 'Nothing was looked up.'}\n`;
  },

  /** Puts every planned call next to its rule. */
  gate(ctx) {
    const p = readPlan(input(ctx, 'plan')), table = rules(ctx);
    const rows = p.calls.map((c, i) => { const r = rule(c, table, ctx.tools); return `${i + 1}. ${show(c)}\n   ${r.rule === 'allow' ? 'allowed' : r.rule === 'ask' ? `needs a yes, it ${ctx.tools.find((t) => t.name === c.tool)!.about}` : `not allowed: ${r.why}`}, fingerprint ${fingerprint(c)}`; });
    const say = (part: string) => input(ctx, part).replace(/^# .*\n+/, '').trim(), reason = say('plan').split('\n').filter((r) => r.trim() && !/^\s*\d{1,2}[.)]/.test(r)).join('\n');
    return `# Decision\n\n${[...rows, ...p.why.map((w) => `- not readable: ${w}`)].join('\n\n') || 'There is nothing to do.'}\n\nOne yes counts for the whole plan. A no with a reason makes a new one.\n\n## What was asked for\n\n${quoted(say('request'))}\n\n## What the plan says about it\n\n${quoted(reason || 'nothing')}\n\n## What was looked up\n\n${quoted(say('facts'))}\n`;
  },

  /** Does exactly the calls that were decided, one after the other, and stops at the first one that does not work. */
  async do(ctx) {
    const list = calls(ctx, 'plan'), decided = [...input(ctx, 'decision').matchAll(/^ {3}(?:allowed|needs a yes, .*), fingerprint ([0-9a-f]{12})$/gm)].map((m) => m[1]), table = rules(ctx);
    if (list.length !== decided.length || list.some((c, i) => fingerprint(c) !== decided[i])) throw new Stop(['the plan is not the plan that was decided']);
    const before = readRecord(ctx.c.dir).filter((e) => e.what === 'tool' && e.step === ctx.step.id);
    if (before.length) throw new Stop(['calls of this plan ran before, or began to. Look at what really happened before anything runs again']);
    const out: string[] = [];
    let broken = false;
    for (const [i, c] of list.entries()) {
      const tool = ctx.tools.find((t) => t.name === c.tool);
      if (broken) { out.push(`## ${i + 1}. ${show(c)}\n\nNot started.`); continue; }
      if (!tool || rule(c, table, ctx.tools).rule === 'never') throw new Stop([`${c.tool} is not allowed any more`]);
      const id = `${i + 1} ${c.tool} ${fingerprint(c)}`;
      note(ctx.c.dir, 'tool', { step: ctx.step.id, note: `start ${id}` });
      let said = '', ok = true;
      try { said = await tool.run(c.args, { files: join(ctx.c.ws.dir, 'files') }); } catch (e) { ok = false; broken = true; said = `This did not work: ${trouble(e, ctx.c.root)}.`; }
      note(ctx.c.dir, 'tool', { step: ctx.step.id, note: `${ok ? 'done' : 'error'} ${id}` });
      out.push(`## ${i + 1}. ${show(c)}\n\n${ok ? 'Done.' : 'Not done.'}\n\n${cite(said)}`);
    }
    return `# Done\n\n${out.join('\n\n') || 'There was nothing to do.'}\n`;
  },

  /** Says what happened, in the words of the tools. No model writes here. */
  tell(ctx) {
    // only lines without a sign in front come from the engine, so no text that a tool read can say "Done."
    const parts = (md: string) => md.split(/^## .*$/m).slice(1).map((s) => { const rows = s.trim().split('\n'); return { state: rows[0]!.startsWith('>') ? '' : rows[0]!, said: rows.filter((r) => r.startsWith('>')).map((r) => r.slice(2)).join('\n').trim() }; });
    const short = (s: string) => (s.includes('\n') ? `${s.split('\n')[0]!.replace(/:$/, '')} (read in full)` : s), done = parts(input(ctx, 'done')), facts = parts(input(ctx, 'facts'));
    if (!done.length && !facts.length) throw new Stop(['nothing in this request can be done with the tools we have']);
    const list = (title: string, rows: { state: string; said: string }[]) => (rows.length ? [`${title}\n${rows.map((r) => `- ${short(r.said || r.state)}`).join('\n')}`] : []);
    return `# Reply\n\n${[...list('Done:', done.filter((d) => d.state === 'Done.')), ...list('Not done:', done.filter((d) => d.state !== 'Done.')), ...list('What I looked up:', facts)].join('\n\n')}\n`;
  },

  /** What changed in the project, from git. */
  summary(ctx) {
    const git = spawnSync('git', ['status', '--short'], { cwd: ctx.c.root, encoding: 'utf8' }), rows = (git.stdout ?? '').split('\n').filter(Boolean).map((r) => `- ${r.trim()}`);
    return `# Summary\n\n${input(ctx, 'task').replace(/^# .*\n+/, '').trim()}\n\nChanged files:\n\n${git.status === 0 ? rows.join('\n') || '- none' : 'This project does not use git, so I cannot list them.'}\n\nThe review: ${input(ctx, 'review').split('\n')[0]}\n`;
  },
};

const nothing: Found = { fail: [], open: [] }, fail = (...why: string[]): Found => ({ fail: why, open: [] });

export const checks: Record<string, (ctx: Ctx) => Found | Promise<Found>> = {
  question(ctx) {
    const q = output(ctx).replace(/^# .*\n+/, '').trim();
    return !/[\p{L}\p{N}]/u.test(q) ? fail('there is no question') : q.length > 2000 ? fail(`the question has ${q.length} characters, the most is 2000`) : nothing;
  },
  /** Every passage is in its file, word for word. */
  evidence(ctx) {
    const all = sources(ctx), found = readEvidence(output(ctx));
    const wrong = found.flatMap((p) => { const from = all.find((s) => s.name === p.source), have = new Set(from ? pageOf(from).flatMap((u) => u.rows).map((b) => b.text) : []); return p.page.flatMap((u) => u.rows).filter((r) => !have.has(r.text)).map((r) => `this is not in ${p.source}: ${r.text.slice(0, 80)}`); });
    return found.length ? { fail: wrong, open: [] } : fail('the evidence is empty');
  },
  /** The draft has the right parts. Whether it is true is decided later. */
  form(ctx) {
    const d = read(output(ctx)), have = new Set(d.quotes.map((q) => q.mark));
    if (!d.statements.length && d.gaps.length) throw new Stop([`the sources do not answer this: ${d.gaps.join('; ')}`]);
    return { fail: [...d.why, ...(d.statements.length ? [] : ['the draft is empty']), ...d.statements.flatMap((s) => (s.marks.length ? s.marks.filter((m) => !have.has(m)).map((m) => `[${m}] has no quote`) : [`this statement has no mark: "${s.text.slice(0, 80)}"`]))], open: [] };
  },
  /** Every quote is in its source. What the statements make of it is not decided here. */
  quotes(ctx) {
    const all = sources(ctx);
    return { fail: read(output(ctx)).quotes.map((q) => find(q, all)).filter((q) => q.wrong).map((q) => `[${q.mark}]: ${q.wrong}`), open: [] };
  },
  proven(ctx) {
    const p = proofOf(ctx);
    return { fail: [...numbered(p, 'wrong'), ...p.why], open: [...numbered(p, 'ask'), ...doubts(ctx, p).map((m, i) => `${p.statements.length + i + 1}: ${m.kind === 'heading' ? `the heading "${m.about}" comes from no source` : m.about ? `the draft calls "${m.about}" open, but ${m.source} says "${m.text}"` : `the draft leaves out "${m.text}"`}`)] };
  },
  /** The reply has the proven statements and nothing else. */
  same(ctx) {
    return proofOf(ctx).statements.length && output(ctx) === scripts.reply!(ctx) ? nothing : fail('the reply is not what was proven');
  },
  sources: (ctx) => (sources(ctx).every((s) => s.text.trim()) ? nothing : fail('one of the sources is empty')),
  reads(ctx) {
    const p = readPlan(output(ctx)), table = readRules(input(ctx, 'tools.md'));
    return { fail: [...p.why, ...p.calls.flatMap((c) => { const r = rule(c, table, ctx.tools); return r.rule !== 'allow' ? [r.why || `${c.tool} needs a yes, so it belongs in the plan`] : ctx.tools.find((t) => t.name === c.tool)!.reads ? [] : [`${c.tool} changes something, so it belongs in the plan`]; })], open: [] };
  },
  plan: (ctx) => ({ fail: readPlan(output(ctx)).why, open: [] }),
  rules(ctx) {
    const p = readPlan(input(ctx, 'plan')), table = rules(ctx), all = p.calls.map((c) => ({ c, r: rule(c, table, ctx.tools) }));
    return { fail: [...p.why, ...all.filter((x) => x.r.rule === 'never').map((x) => x.r.why)], open: all.flatMap((x, i) => (x.r.rule === 'ask' ? [`${i + 1}: ${show(x.c)}`] : [])) };
  },
  /** The file is what the script wrote. The engine makes it again when somebody changed it. */
  untouched(ctx) {
    const made = readRecord(ctx.c.dir).findLast((e) => e.what === 'made' && e.step === ctx.step.id);
    return made?.out === hash(output(ctx)) ? nothing : fail('this file has to come from the script, not from a hand');
  },
  written: (ctx) => (output(ctx).replace(/^# .*\n+/, '').trim() ? nothing : fail('the file is empty')),
  tests(ctx) {
    const r = spawnSync('npm test', { cwd: ctx.c.root, encoding: 'utf8', shell: true, timeout: 600_000 });
    return r.status === 0 ? nothing : fail(`npm test failed:\n${(r.stdout + r.stderr).trim().split('\n').slice(-25).join('\n')}`);
  },
  verdict(ctx) {
    const first = output(ctx).split('\n')[0]!.trim();
    return /^pass$/i.test(first) ? nothing : fail(/^fail:\s*\S/i.test(first) ? first.replace(/^fail:\s*/i, '') : 'the first line must be "pass" or "fail: why"');
  },
};
