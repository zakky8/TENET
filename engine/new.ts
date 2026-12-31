// "tenet new" makes the next project out of this one, "tenet add" gives a project one more workspace.
// A new project owns everything it needs: it has its own copy of the engine and depends on nothing.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { text, workspaces } from './workspace.ts';

const WHOLE = ['engine', 'doors', '_shared', '_templates', 'tenet.js', 'tsconfig.json', '.gitignore', '.gitattributes', '.env.example', 'CLAUDE.md', 'GEMINI.md'];
/** What a workspace holds besides its contracts: its cases stay behind, and so do the files of the example. */
const LOADS = ['cases', 'knowledge', 'files'];

export function newProject(from: string, to: string, options: { with?: string[]; examples?: boolean } = {}): string {
  const target = resolve(to), name = basename(target), all = workspaces(from), want = options.with?.length ? options.with : all;
  for (const w of want) if (!all.includes(w)) throw new Error(`there is no workspace "${w}". There are: ${all.join(', ')}`);
  if (!/^[\w.-]+$/.test(name)) throw new Error('the name of the folder may have letters, digits, dots, dashes and underscores');
  if (existsSync(target) && readdirSync(target).length) throw new Error(`${target} is not empty`);
  // the licence of the engine is in the engine as soon as the project is no longer TENET itself
  const licence = [join(from, 'engine', 'LICENSE'), join(from, 'LICENSE')].find((f) => existsSync(f));
  for (const f of ['AGENTS.md', 'package.json', 'tools/CONTEXT.md', ...WHOLE.filter((f) => !['doors', '.env.example'].includes(f))]) if (!existsSync(join(from, f))) throw new Error(`this project has no ${f}, so nothing can be made from it`);
  if (!licence) throw new Error('the licence of the engine is missing');

  const doors = want.includes('answer') && existsSync(join(from, 'doors')); // the web page and the bot answer questions, so they need that workspace
  const put = (file: string, body: string) => { mkdirSync(join(target, file, '..'), { recursive: true }); writeFileSync(join(target, file), body); };
  const change = (file: string, edit: (s: string) => string) => put(file, edit(text(join(target, file))));
  mkdirSync(target, { recursive: true });
  for (const f of WHOLE) if ((f !== 'doors' || doors) && existsSync(join(from, f))) cpSync(join(from, f), join(target, f), { recursive: true });
  cpSync(licence, join(target, 'engine', 'LICENSE'));
  cpSync(join(from, 'tools'), join(target, 'tools'), { recursive: true, filter: (p) => Boolean(options.examples) || !/\.ts$/.test(p) });
  for (const w of want) copyWorkspace(from, w, target, w, options.examples);

  if (!options.examples) {
    change('_shared/tools.md', (s) => s.replace(/^\|\s*`.*\n/gm, ''));
    change('tools/CONTEXT.md', (s) => s.replace(/(?:^- `[a-z]+\.[a-z]+` \{.*\n)+/m, '(There is no tool yet.)\n'));
    put('tools/index.ts', "// All tools of this project. A tool works only when it is in this list and in the table of _shared/tools.md.\n\nimport type { Tool } from '../engine/gate.ts';\n\nexport const tools: Tool[] = [];\n");
  }
  if (!doors && existsSync(join(target, '.env.example'))) change('.env.example', (s) => s.replace(/\n# The web door:[\s\S]*$/, ''));

  const short = Object.entries({ answer: 'ask', act: 'do', research: 'research' }).filter(([w]) => want.includes(w)).map(([, c]) => `\`${c}\``);
  put('AGENTS.md', text(join(from, 'AGENTS.md')).split('\n').filter((row) => { const w = /`workspaces\/([a-z0-9-]+)\//.exec(row)?.[1]; return (!w || want.includes(w) || !row.startsWith('|')) && (doors || !row.includes('`doors/')) && (want.includes('research') || !row.includes('`node tenet research')); }).join('\n')
    .replace(/^# .*$/m, `# ${name}`).replace(/^People use .*\n\n/m, (row) => (short.length ? row.replace(/`[^i]*(?= instead of `start`)/, short.join(short.length > 2 ? ', ' : ' and ')) : ''))
    .replace(/^.*`build\/04_review`.*\n/m, (row) => (want.includes('build') ? row : '')));
  const pack = JSON.parse(readFileSync(join(from, 'package.json'), 'utf8')) as Record<string, unknown>;
  put('package.json', JSON.stringify({ name: name.toLowerCase(), version: '0.1.0', private: true, type: 'module', bin: pack.bin, engines: pack.engines, scripts: { test: 'node --test "test/*.test.ts"', check: 'node tenet.js check' } }, null, 2) + '\n');
  put('test/project.test.ts', "import assert from 'node:assert/strict';\nimport { join } from 'node:path';\nimport { test } from 'node:test';\nimport { lint } from '../engine/lint.ts';\nimport { tools } from '../tools/index.ts';\n\ntest('all folders, contracts, links and rules are in order', () => {\n  assert.deepEqual(lint(join(import.meta.dirname, '..'), tools).problems, []);\n});\n");
  put('README.md', `# ${name}\n\nBuilt on [TENET](https://github.com/zakky8/TENET): one agent, numbered folders, and no answer without proof.\n\n- \`node tenet help\` shows every command.\n- \`AGENTS.md\` shows the way through the folders, for people and for coding agents.\n- \`npm test\` checks that everything fits together.\n- \`git init\` is worth it before the first change, so that you can see what changed.\n\nThe folder \`engine\` is a copy of TENET's engine, under the licence in \`engine/LICENSE\`.\n`);
  return target;
}

function copyWorkspace(from: string, w: string, to: string, name: string, examples = false): void {
  const source = join(from, 'workspaces', w), target = join(to, 'workspaces', name), loads = LOADS.filter((d) => existsSync(join(source, d)));
  cpSync(source, target, { recursive: true, filter: (p) => { const [first, more] = p.slice(source.length + 1).split(/[\\/]/); return !(first && LOADS.includes(first) && more) || (examples && first !== 'cases'); } });
  for (const d of loads) if (d === 'cases' || !examples) writeFileSync(join(target, d, '.gitkeep'), '');
  if (examples) return;
  // the example speaks of a lamp shop. What starts from here does not
  const file = join(target, 'CONTEXT.md');
  writeFileSync(file, text(file).replace(/^- Start: `node tenet (\w+) .*$/m, (_, c: string) => (c === 'research' ? '- Start: `node tenet research "your question" first.md second.md`' : c === 'start' ? `- Start: \`node tenet start ${name} "your task"\`` : `- Start: \`node tenet ${c}${name === w ? '' : ` --in ${name}`} "${c === 'do' ? 'what shall be done' : 'your question'}"\``))
    .replace(/^- .*invented lamp shop.*$/m, loads.includes('knowledge') ? '- The sources are the text files in `knowledge/`. It is empty: put yours in.' : '- Your own tools go into `tools/`, and the files they work on into `files/`.'));
}

/** Adds a workspace. `like` copies the steps of another one, with its proof and all its checks.
 *  Without it, the steps are plain: each reads what the one before it wrote, and nothing is proven. */
export function addWorkspace(root: string, name: string, steps: string[], like = ''): string[] {
  const word = /^[a-z][a-z0-9-]{0,30}$/, big = (s: string) => s[0]!.toUpperCase() + s.slice(1).replace(/-/g, ' '), dir = join(root, 'workspaces', name);
  if (!word.test(name) || steps.some((s) => !word.test(s))) throw new Error('names have small letters, digits and dashes, for example: tenet add newsletter topic draft edit');
  if (!steps.length === !like) throw new Error('name the steps, or a workspace to copy. For example: tenet add newsletter topic draft edit, or: tenet add support --like answer');
  if (like && !workspaces(root).includes(like)) throw new Error(`there is no workspace "${like}". There are: ${workspaces(root).join(', ')}`);
  if (existsSync(dir)) throw new Error(`workspaces/${name} is already there`);
  let made: string[];
  if (like) {
    copyWorkspace(root, like, root, name);
    made = ['CONTEXT.md', ...readdirSync(dir).filter((d) => /^\d{2}_/.test(d)).map((d) => `${d}/CONTEXT.md`)];
    for (const f of made) writeFileSync(join(dir, f), text(join(dir, f)).replaceAll(`workspaces/${like}/`, `workspaces/${name}/`).replace(/^# .*$/m, (h) => (f === 'CONTEXT.md' ? `# ${big(name)}` : h)));
  } else {
    const ids = steps.map((s, i) => `${String(i + 1).padStart(2, '0')}_${s}`), form = (f: string) => text(join(root, '_templates', f));
    mkdirSync(join(dir, 'cases'), { recursive: true });
    writeFileSync(join(dir, 'cases', '.gitkeep'), '');
    writeFileSync(join(dir, 'CONTEXT.md'), form('workspace.md').replaceAll('{Name}', big(name)).replaceAll('{name}', name).replace('{rows}', ids.map((id) => `| \`${id}\` | (what happens here) | model |`).join('\n')));
    ids.forEach((id, i) => {
      mkdirSync(join(dir, id));
      writeFileSync(join(dir, id, 'CONTEXT.md'), form('step.md').replaceAll('{Name}', big(steps[i]!)).replaceAll('{id}', id).replaceAll('{before}', i ? `${ids[i - 1]}.md` : 'asked.txt'));
    });
    made = ['CONTEXT.md', ...ids.map((id) => `${id}/CONTEXT.md`)];
  }
  // whoever knows only the map has to find it too
  const map = join(root, 'AGENTS.md'), rows = text(map).split('\n'), last = rows.findLastIndex((r) => r.startsWith('|') && r.includes('`workspaces/'));
  rows.splice(last < 0 ? rows.length : last + 1, 0, `| work on \`${name}\` | \`workspaces/${name}/CONTEXT.md\` |`);
  writeFileSync(map, rows.join('\n'));
  return made.map((f) => `workspaces/${name}/${f}`);
}
