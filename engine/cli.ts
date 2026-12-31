// The command line. Every command is a few lines: the work is done by the engine and the folders.

import { existsSync, readFileSync, rmSync } from 'node:fs';
import { basename, join } from 'node:path';
import { tools } from '../tools/index.ts';
import { lint } from './lint.ts';
import { pickModel } from './models.ts';
import { addWorkspace, newProject } from './new.ts';
import { brokenLine, note, readRecord } from './record.ts';
import { advance, cases, decide, deliver, noAnswer, openCase, openStep, reply, replyByPerson, startCase } from './run.ts';
import type { Case, State } from './run.ts';
import { readWorkspace, text, workspaces } from './workspace.ts';
import type { Step } from './workspace.ts';

const HELP = `TENET: one agent, numbered folders, and no answer without proof.

Ask and act
  tenet ask "question"                       answer from workspaces/answer/knowledge
  tenet ask --in <workspace> "question"      answer from another workspace that is made like it
  tenet do "request"                         plan it, wait for a yes, then do it
  tenet research "question" a.md b.md ...    one report from several sources
  tenet start <workspace> "text"             begin a case and let a coding agent do it

Go on with a case (the last five letters of its name are enough)
  tenet status                               every case and where it stands
  tenet show <case>                          its reply, its proof and its record
  tenet next <case>                          the next step, written by hand or by a coding agent
  tenet run <case>                           the next steps, written by the model in TENET_MODEL
  tenet yes <case> --by <name>               agree to what lies on the table
  tenet no <case> --by <name> [--why "..."]  refuse it. With a reason the step is done again
  tenet reply <case> "text" --by <name>      answer it yourself
  tenet close <case>                         end it without a reply
  tenet forget <case> --yes                  delete its folder

Build
  tenet new <folder> [--with answer,act] [--examples]   the next project, made from this one
  tenet add <workspace> --like answer        one more workspace, with the same steps and the same proof
  tenet add <workspace> <step> <step> ...    one more workspace with plain steps
  tenet check                                are all folders, links and rules in order?
  tenet measure [--judge]                    what the proof catches, counted
  tenet web [--port 8787]                    a small page on this computer
  tenet telegram                             a Telegram bot

Without TENET_MODEL, TENET answers with whole passages of your files and calls nobody. See .env.example.`;

/** Commands that a small project does not have. */
const NEEDS: Record<string, string> = { research: 'workspaces/research', web: 'doors', telegram: 'doors', measure: 'measure' };

/** The step without which a command makes no sense. */
const STEP: Record<string, string> = { ask: 'search', do: 'gate' };

type Out = (line: string) => void;

export async function main(argv: string[], root = join(import.meta.dirname, '..'), out: Out = console.log): Promise<number> {
  const words: string[] = [], flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!, next = argv[i + 1];
    if (a.startsWith('--')) flags[a.slice(2)] = next !== undefined && !next.startsWith('--') && !['yes', 'examples', 'judge'].includes(a.slice(2)) ? argv[++i]! : 'yes'; else words.push(a);
  }
  const [command = 'help', ...rest] = words, env = join(root, '.env');
  if (existsSync(env)) process.loadEnvFile(env);
  try { return await run(command, rest, flags, root, out); }
  catch (e) { out(`Not done: ${(e as Error).message}`); return 1; }
}

async function run(command: string, words: string[], flags: Record<string, string>, root: string, out: Out): Promise<number> {
  const need = (value: string | undefined, what: string): string => { if (!value?.trim()) throw new Error(`${what} is missing. See: tenet help`); return value; };
  const open = () => openCase(root, need(words[0], 'the case'));
  const say = (s: Step, what: string) => { if (what !== 'made') out(`  ${what === 'done' ? 'ok  ' : what === 'failed' ? 'back' : 'stop'}  ${s.id}`); };
  const go = async (c: Case, byHand = false) => tell(c, await advance(c, { model: byHand ? null : pickModel(), byHand, say }), root, out);

  if (NEEDS[command] && !existsSync(join(root, NEEDS[command]!))) throw new Error(`this project has no folder ${NEEDS[command]}, so it cannot "${command}"`);
  switch (command) {
    case 'help': case '-h': {
      // a project shows only what it can do
      const has = (script: string) => workspaces(root).some((w) => { try { return readWorkspace(root, w).steps.some((s) => s.by.name === script); } catch { return true; } });
      out(HELP.split('\n').filter((row) => { const c = /^ {2}tenet (\w+)/.exec(row)?.[1] ?? '', folder = NEEDS[c], script = STEP[c]; return (!folder || existsSync(join(root, folder))) && (!script || has(script)); }).join('\n')); return 0;
    }
    case 'ask': return go(startCase(root, flags.in ?? 'answer', need(words.join(' '), 'the question'), 'command line'));
    case 'do': return go(startCase(root, flags.in ?? 'act', need(words.join(' '), 'the request'), 'command line'), !pickModel());
    case 'research': {
      for (const f of words.slice(1)) if (!existsSync(f)) throw new Error(`I cannot find the file ${f}`);
      const files = words.slice(1).map((f) => ({ name: basename(f), text: readFileSync(f, 'utf8') }));
      return go(startCase(root, 'research', need(words[0], 'the question'), 'command line', files), !pickModel());
    }
    case 'start': return go(startCase(root, need(words[0], 'the workspace'), need(words.slice(1).join(' '), 'the text'), 'command line'), true);
    case 'next': return go(open(), true);
    case 'run': { const c = open(), model = pickModel(); if (!model && c.ws.steps.some((s) => s.by.kind === 'model' && !s.without)) throw new Error('TENET_MODEL names no model. Use "tenet next", or set it as .env.example shows'); return go(c); }
    case 'yes': case 'no': {
      const c = open(), by = need(flags.by, 'the name after --by');
      decide(c, command === 'yes', by, flags.why ? [flags.why] : []);
      return go(c, !pickModel());
    }
    case 'reply': { const c = open(); replyByPerson(c, need(words.slice(1).join(' '), 'the reply'), need(flags.by, 'the name after --by')); out('The reply is saved. The record says who wrote it.'); return 0; }
    case 'close': note(open().dir, 'closed'); out('Closed.'); return 0;
    case 'forget': {
      const c = open();
      if (!flags.yes) { out(`This deletes ${c.dir} for good. Say so with --yes.`); return 1; }
      rmSync(c.dir, { recursive: true }); out('Deleted.'); return 0;
    }
    case 'status': {
      const all = cases(root);
      // one damaged case must not hide the others
      for (const x of all) try { const c = openCase(root, x.id); out(`${c.id}  ${c.ws.name.padEnd(9)} ${stand(c).padEnd(24)} ${text(join(c.dir, 'asked.txt')).trim().split('\n')[0]!.slice(0, 60)}`); } catch (e) { out(`${x.id}  ${(e as Error).message}`); }
      if (!all.length) out('There is no case yet. Try: node tenet ask "How long can I send a lamp back?"');
      return 0;
    }
    case 'show': {
      const c = open(), last = c.ws.steps.at(-1)!, files = c.ws.steps.map((s) => join(c.dir, s.output)).filter((f) => existsSync(f)), proof = files.find((f) => /proof|decision/.test(f)), line = brokenLine(c.dir);
      out(`${c.id}, ${c.ws.name}, ${stand(c)}\n\n${existsSync(join(c.dir, last.output)) ? reply(c) : existsSync(join(c.dir, 'handover.md')) ? text(join(c.dir, 'handover.md')).trim() : 'There is no reply yet.'}`);
      if (proof) out(`\n${text(proof).trim()}`);
      out('\n# Record\n');
      for (const e of readRecord(c.dir)) out(`${e.at.slice(0, 19).replace('T', ' ')}  ${e.what.padEnd(8)} ${e.step ?? ''} ${e.by ?? ''} ${e.note ?? ''}${e.what === 'decision' ? (e.yes ? ' yes' : ' no') : ''}`.trimEnd());
      out(line ? `\nThe record was changed at line ${line}.` : '\nThe record is whole.');
      return line ? 1 : 0;
    }
    case 'check': {
      const { problems, rows } = lint(root, tools);
      for (const r of rows) out(`  ${r.step.padEnd(28)} ${r.who.padEnd(9)} reads about ${r.reads} tokens`);
      for (const p of problems) out(`Problem: ${p}`);
      out(problems.length ? `${problems.length} problems.` : 'Everything is in order.');
      return problems.length ? 1 : 0;
    }
    case 'new': {
      const made = newProject(root, need(words[0], 'the folder'), { with: flags.with?.split(',').map((w) => w.trim()).filter(Boolean), examples: Boolean(flags.examples) });
      out(`${made} is ready.\n\n  cd "${made}"\n  node tenet check\n  node tenet help\n\n${workspaces(made).includes('answer') ? 'Put your sources into workspaces/answer/knowledge, and your own rules into _shared.' : 'Your own rules go into _shared, and your tools into tools.'}`);
      return 0;
    }
    case 'add': {
      const name = need(words[0], 'the name'), made = addWorkspace(root, name, words.slice(1), flags.like);
      out(`${made.join('\n')}\n\n${flags.like ? `${existsSync(join(root, 'workspaces', name, 'knowledge')) ? `Put your sources into workspaces/${name}/knowledge. Then ask: node tenet ask --in ${name} "..."` : flags.like === 'act' ? `Put the files that your tools work on into workspaces/${name}/files. Then try: node tenet do --in ${name} "..."` : `Read through its contracts, then start: node tenet start ${name} "..."`}` : 'Fill in what stands in brackets, then run: node tenet check\nThese steps prove nothing by themselves. For a workspace with a proof, use --like answer.'}`);
      return 0;
    }
    case 'measure': return (await import('../measure/measure.ts')).measure(root, out, flags.judge ? pickModel() : null);
    case 'web': await (await import('../doors/web.ts')).open(root, { port: Number(flags.port ?? 8787), host: flags.host }, out); return 0;
    case 'telegram': await (await import('../doors/telegram.ts')).open(root, process.env, out); return 0;
    default: throw new Error(`"${command}" is not a command. See: tenet help`);
  }
}

function stand(c: Case): string {
  const last = readRecord(c.dir).at(-1)?.what, step = openStep(c);
  return last === 'answered' || last === 'closed' ? last : last === 'stop' ? 'needs a person' : step ? `waits at ${step.id}` : 'finished';
}

/** Says where a case stands and what comes next. */
function tell(c: Case, s: State, root: string, out: Out): number {
  const short = c.id.slice(-5), step = c.ws.steps.find((x) => x.id === s.step);
  if (s.state === 'finished') { out(`\n${deliver(c, 'command line')}\n\nCase ${short}. See its proof with: node tenet show ${short}`); return 0; }
  if (s.state === 'answered' || s.state === 'closed') { out(`This case is ${s.state}. Read it with: node tenet show ${short}`); return 0; }
  if (s.state === 'handover') { out(`\n${noAnswer(root, c.id)}\n\nFor you, at ${s.step}:\n${s.why.map((w) => `- ${w}`).join('\n')}\n\nWhat you can do is described in ${join(c.dir, 'handover.md')}`); return 2; }
  if (s.who === 'person') { out(`\nA person has to decide ${step!.id} now. Agents: show this to the person you work for, and wait.\n\nRead ${join(c.dir, step!.output)}\n${s.why.map((w) => `- ${w}`).join('\n')}\n\n  node tenet yes ${short} --by <who decided>\n  node tenet no ${short} --by <who decided> --why "what is wrong"`); return 0; }
  const again = join(c.dir, 'last-try.md');
  out(`\nNow it is your turn: ${step!.title}.\n\nRead\n- ${join(step!.dir, 'CONTEXT.md')}\n${step!.inputs.map((i) => `- ${i.path.startsWith('{case}/') ? join(c.dir, i.path.slice(7)) : join(root, i.path)}`).join('\n')}${existsSync(again) ? `\n- ${again}` : ''}\n\nWrite\n- ${join(c.dir, step!.output)}\n\nThen: node tenet next ${short}`);
  if (s.why.length) out(`\nThe last try came back:\n${s.why.map((w) => `- ${w}`).join('\n')}`);
  return 0;
}
