// The gate in front of the tools. A model never holds a tool: it writes a plan into a file,
// the gate compares every line of it with the table in _shared/tools.md, and only then something runs.

import { hash } from './record.ts';

export type Args = Record<string, string | number>;
export type Call = { tool: string; args: Args };
export type Tool = { name: string; about: string; reads: boolean; args: Record<string, 'text' | 'number' | 'date'>; run(args: Args, home: { files: string }): Promise<string> };
export type Limit = { arg: string; kind: 'at most' | 'at least' | 'one of'; value: number | string[] };
export type Rule = { tool: string; about: string; rule: 'allow' | 'ask' | 'never'; limits: Limit[] };

/** Reads the table. A row it does not understand is an error, never an open door. */
export function readRules(md: string): Rule[] {
  const rows = md.split('\n').filter((r) => /^\|\s*`/.test(r.trim())), rules: Rule[] = [];
  for (const row of rows) {
    const [tool = '', about = '', rule = '', limit = ''] = row.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    const name = /^`([a-z]+\.[a-z]+)`$/.exec(tool)?.[1];
    if (!name) throw new Error(`_shared/tools.md: this is not a tool name: ${tool}`);
    if (rule !== 'allow' && rule !== 'ask' && rule !== 'never') throw new Error(`_shared/tools.md: the rule of ${name} is "${rule}". It must be allow, ask or never`);
    if (rules.some((r) => r.tool === name)) throw new Error(`_shared/tools.md: ${name} is there twice`);
    const limits = limit.split(';').map((l) => l.trim()).filter(Boolean).map((l): Limit => {
      const m = /^`([a-z]+)`\s+(at most|at least|one of)\s+(.+)$/.exec(l);
      if (!m) throw new Error(`_shared/tools.md: this limit of ${name} is not readable: ${l}`);
      if (m[2] === 'one of') {
        const values = m[3]!.split(',').map((v) => v.trim()).map((v) => /^`([^`]+)`$/.exec(v)?.[1] ?? v);
        // a comma instead of a semicolon would hide the next limit inside this one
        if (values.some((v) => !v || v.includes('`'))) throw new Error(`_shared/tools.md: this limit of ${name} is not readable. Two limits stand apart with ";": ${l}`);
        return { arg: m[1]!, kind: 'one of', value: values };
      }
      const n = Number(m[3]);
      if (!Number.isFinite(n)) throw new Error(`_shared/tools.md: this limit of ${name} needs a number: ${l}`);
      return { arg: m[1]!, kind: m[2] as 'at most' | 'at least', value: n };
    });
    rules.push({ tool: name, about, rule, limits });
  }
  return rules;
}

/** The lines of a plan, such as: 1. `orders.move` {"order": "1042", "day": "2027-01-08"} */
export function readPlan(md: string): { calls: Call[]; why: string[] } {
  const calls: Call[] = [], why: string[] = [];
  for (const row of md.split('\n')) {
    const m = /^\s*\d{1,2}[.)]\s+(.*)$/.exec(row);
    if (!m) continue;
    const call = /^`([a-z]+\.[a-z]+)`\s*(\{.*\})\s*$/.exec(m[1]!.trim());
    if (!call) { why.push(`this line is not a tool call: ${m[1]!.slice(0, 80)}`); continue; }
    try {
      const args = JSON.parse(call[2]!) as unknown;
      if (args === null || typeof args !== 'object' || Array.isArray(args)) throw new Error('no object');
      calls.push({ tool: call[1]!, args: args as Args });
    } catch { why.push(`the values of ${call[1]} are not readable`); }
  }
  if (calls.length > 20) why.push('a plan has at most 20 calls');
  return { calls, why };
}

const realDay = (v: string) => { const t = /^\d{4}-\d{2}-\d{2}$/.test(v) ? Date.parse(v + 'T00:00:00Z') : NaN; return !Number.isNaN(t) && new Date(t).toISOString().startsWith(v); };

/** Says what happens with one call. Everything that is not in the table is "never". */
export function rule(call: Call, rules: Rule[], tools: Tool[]): { rule: Rule['rule']; why: string } {
  const row = rules.find((r) => r.tool === call.tool), tool = tools.find((t) => t.name === call.tool);
  const no = (why: string) => ({ rule: 'never' as const, why });
  if (!row || !tool) return no(`${call.tool} is not in the table of tools`);
  if (row.rule === 'never') return no(`${call.tool} is never allowed`);
  const names = Object.keys(tool.args), given = Object.keys(call.args);
  for (const g of given) if (!Object.hasOwn(tool.args, g)) return no(`${call.tool} has no value called "${g}"`);
  for (const n of names) {
    const v = Object.hasOwn(call.args, n) ? call.args[n] : undefined, kind = tool.args[n];
    if (v === undefined) return no(`${call.tool} needs a value for "${n}"`);
    if (kind === 'number' ? typeof v !== 'number' || !Number.isFinite(v) : typeof v !== 'string' || !v.trim() || v.length > 500) return no(`"${n}" of ${call.tool} is not a ${kind}`);
    // who decides has to see what will run: some signs turn the order of digits around, and others cannot be seen at all
    if (typeof v === 'string' && /(?![\n\t\u200c\u200d])[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(v)) return no(`"${n}" of ${call.tool} has signs that nobody can see`);
    if (kind === 'date' && !realDay(v as string)) return no(`"${n}" of ${call.tool} is not a date such as 2027-01-08`);
  }
  for (const l of row.limits) {
    if (!Object.hasOwn(tool.args, l.arg)) return no(`the table limits "${l.arg}", which ${call.tool} does not have`);
    const v = call.args[l.arg]!;
    if (l.kind === 'one of' ? !(l.value as string[]).includes(String(v)) : typeof v !== 'number' || (l.kind === 'at most' ? v > (l.value as number) : v < (l.value as number))) return no(`"${l.arg}" of ${call.tool} must be ${l.kind} ${Array.isArray(l.value) ? l.value.join(', ') : l.value}`);
  }
  return { rule: row.rule, why: '' };
}

/** The same call always has the same fingerprint, whatever the order of its values. */
export const fingerprint = (c: Call) => hash(JSON.stringify([c.tool, Object.entries(c.args).sort(([a], [b]) => (a < b ? -1 : 1))])).slice(0, 12);
export const show = (c: Call) => `\`${c.tool}\` ${JSON.stringify(c.args).replace(/[\p{Cf}\p{Zl}\p{Zp}]/gu, (s) => `\\u${s.charCodeAt(0).toString(16).padStart(4, '0')}`)}`;
