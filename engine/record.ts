// The record of a case: one line for everything that happened, in record.jsonl.
// Each line holds the fingerprint of the line before it, so a changed or missing line is seen.

import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { text } from './workspace.ts';

export type What = 'start' | 'made' | 'done' | 'failed' | 'stop' | 'decision' | 'tool' | 'answered' | 'closed';
export type Entry = { n: number; at: string; what: What; step?: string; in?: string; out?: string; yes?: boolean; by?: string; why?: string[]; note?: string; prev: string };

export const hash = (s: string) => createHash('sha256').update(s).digest('hex');

/** The lines of a record. When the program was stopped while it wrote, the last line can be half: it does not count. */
function lines(dir: string): { rows: string[]; half: boolean; open: boolean } {
  const file = join(dir, 'record.jsonl'), all = existsSync(file) ? text(file) : '', rows = all.split('\n').filter(Boolean), last = rows.at(-1);
  const open = Boolean(last) && !all.endsWith('\n');
  let half = false;
  if (open) try { JSON.parse(last!); } catch { half = true; rows.pop(); }
  return { rows, half, open };
}

export function readRecord(dir: string): Entry[] {
  return lines(dir).rows.map((row, i) => { try { return JSON.parse(row) as Entry; } catch { throw new Error(`the record of ${basename(dir)} is damaged in line ${i + 1}`); } });
}

export function note(dir: string, what: What, more: Omit<Partial<Entry>, 'n' | 'at' | 'what' | 'prev'> = {}): Entry {
  const file = join(dir, 'record.jsonl'), { rows, half, open } = lines(dir);
  if (open) writeFileSync(file, rows.map((r) => r + '\n').join(''));
  if (half) more = { ...more, note: [more.note, 'the line before this one was not written to its end'].filter(Boolean).join('; ') };
  const entry: Entry = { n: rows.length + 1, at: new Date().toISOString(), what, ...more, prev: rows.length ? hash(rows.at(-1)!) : '' };
  appendFileSync(file, JSON.stringify(entry) + '\n');
  return entry;
}

/** The first line that does not fit to the line before it, or 0 when the record is whole. */
export function brokenLine(dir: string): number {
  const { rows } = lines(dir);
  for (let i = 0; i < rows.length; i++) {
    try { const e = JSON.parse(rows[i]!) as Entry; if (e.n !== i + 1 || e.prev !== (i ? hash(rows[i - 1]!) : '')) return i + 1; } catch { return i + 1; }
  }
  return 0;
}
