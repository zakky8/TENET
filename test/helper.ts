// A copy of the project in a temporary folder, and a model that says what the test wants.

import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after } from 'node:test';
import type { Ask, Model } from '../engine/models.ts';

export const HOME = join(import.meta.dirname, '..');
const made: string[] = [];
after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });

export function temp(): string { const d = mkdtempSync(join(tmpdir(), 'tenet-')); made.push(d); return d; }

export function project(): string {
  const to = temp();
  for (const f of ['_shared', '_templates', 'workspaces', 'tools', 'engine', 'doors', 'measure', 'AGENTS.md', 'CLAUDE.md', 'GEMINI.md', 'CONTRIBUTING.md', 'LICENSE', 'package.json', 'tenet.js', 'tsconfig.json', '.gitignore', '.gitattributes', '.env.example']) if (existsSync(join(HOME, f))) cpSync(join(HOME, f), join(to, f), { recursive: true, filter: (p) => !/[\\/]cases[\\/]2/.test(p) });
  // the example can be used by hand, so the tests bring their own orders
  writeFileSync(join(to, 'workspaces', 'act', 'files', 'orders.json'), JSON.stringify({ 1042: { item: 'brass desk lamp', price: 49, day: '2027-01-12', state: 'open' }, 1043: { item: 'glass ceiling lamp', price: 129, day: '2027-01-06', state: 'sent' }, 1044: { item: 'clip lamp', price: 19, day: '2027-01-15', state: 'packed' } }));
  return to;
}

/** Answers with the given texts, one after the other. A function gets the question first. */
export function fake(...answers: (string | ((a: Ask) => string))[]): Model & { asked: Ask[] } {
  const asked: Ask[] = [];
  return { name: 'fake', asked, async ask(a) { asked.push(a); const next = answers.shift(); if (next === undefined) throw new Error('the test has no answer left'); return { text: typeof next === 'string' ? next : next(a), model: 'fake', in: 10, out: 5 }; } };
}

export const file = (...path: string[]) => readFileSync(join(...path), 'utf8');

export const GOOD = `You can send an item back within 30 days of delivery. [1]
The item must be unused and in its original box. [2]
Sale items cannot be sent back. [3]
This does not apply to items that arrive broken. [4]

## Quotes

[1] returns.md: "You can send an item back within 30 days of delivery."
[2] returns.md: "The item must be unused and in its original box."
[3] returns.md: "Sale items cannot be sent back."
[4] returns.md: "This does not apply to items that arrive broken."
`;
