// Finds the passages that belong to a question. Plain word search (BM25), so the same question
// always finds the same passages, and nobody has to run a second database.

import { letters, sentences, shown, stem, terms } from './text.ts';
import type { Block } from './text.ts';
import { company, followedBy, LIMIT, page, pageOf, partOf, read } from './proof.ts';
import type { Page, Source, Unit } from './proof.ts';

/** A piece of a source: passages in a row under the same heading. `whole` says that nothing else is under that heading,
 *  and `then` is a short line right after it that could be a remark about it. */
export type Piece = { source: string; line: number; head: string; page: Page; whole: boolean; then: string; score: number };

const LONG = 1000, MOST = 3000;
/** A part of a page as long as this is told whole, so that nothing can be missing from it. */
const SMALL = 900;
const words = (p: Page) => p.flatMap((u) => terms(u.text));

/** Cuts a source into pieces. What cannot be understood alone is not cut from what it needs. */
export function pieces(source: Source): Piece[] {
  const out: Piece[] = [], all = pageOf(source);
  let long = 0;
  all.forEach((u, at) => {
    if (u.rows[0]!.kind === 'title') { long = MOST; return; } // a heading only says where the next lines stand
    const last = out.at(-1), tied = at > 0 && (company(all, at).before || company(all, at - 1).after);
    const { from, to } = partOf(all, at);
    if (last && at > from && long + u.text.length < (tied ? MOST : LONG)) { last.page.push(u); last.whole = last.whole && at <= to; long += u.text.length; }
    else { if (last && at > from) last.whole = false; out.push({ source: source.name, line: u.rows[0]!.line, head: u.head, page: [u], whole: at === from, then: '', score: 0 }); long = u.text.length; }
    out.at(-1)!.then = followedBy(all, at);
  });
  return out;
}

/** The small words of a question in other languages. Without them, "der" and "ist" would look like something that was asked. */
const FILLING = `der die das den dem des ein eine einen einem einer eines und oder aber ist sind war waren wird werden wurde ich du er sie es wir ihr mich mir dich dir sich mein meine meinen meinem meiner dein deine ihre ihren unser unsere man kann konnen kannst darf durfen muss mussen soll sollen will wollen mochte hat habe haben gibt was wer wie wo wann warum wieso welche welcher welches welchen wieviel viel zu zum zur im in am an auf aus bei mit nach von vor fur uber unter bis durch gegen ohne um als auch noch nur nicht kein keine ja nein so dann denn hier da dort bitte
le la les un une des du de et ou mais est sont etait je tu il elle on nous vous ils elles me te se mon ma mes ton ta tes son sa ses notre votre leur ce cet cette ces que qui quoi quel quelle quels quelles comment combien quand pourquoi puis peut peux peuvent dois doit faut ai as a avez avons ont avoir etre y en dans sur sous avec sans pour par au aux chez plus pas ne oui non si est-ce
el la los las un una unos unas y o pero es son esta estan soy yo tu ella ellos nosotros usted me te se mi mis su sus nuestro este estos que quien cual cuales como cuanto cuanta cuantos cuando donde por para con sin de del al en a hay puedo puede pueden debo debe tengo tiene ser estar no si mas muy
il lo la i gli le un uno una e o ma sono io tu lui lei noi voi loro mi ti si mio mia suo sua questo questa che chi quale quali come quanto quanta quando dove perche posso puo possono devo deve ho ha hanno essere di del della dei da dal in nel nella a al alla con su per tra non piu
o a os as um uma e ou mas sao eu tu ele ela nos me te se meu minha seu sua este esta isso que quem qual quais como quanto quando onde por porque para com sem de do da dos das em no na ao posso pode podem devo deve tenho tem ha ser nao sim mais
de het een en of maar is zijn was ik jij je hij zij we wij jullie mij me mijn jouw uw ons onze dit dat deze die wat wie hoe waar wanneer waarom welke hoeveel kan kunnen mag mogen moet moeten wil heb heeft hebben er in op aan uit bij met naar van voor over tot door zonder om als ook nog niet geen ja nee`.split('\n').map((l) => new Set(l.split(' ').map(stem)));
// Chinese and Japanese, as numbers of their signs
FILLING.push(new Set('7684 4e86 5417 5462 662f 5728 6709 548c 6211 4f60 60a8 4ed6 5979 5b83 4eec 6211-4eec 4f60-4eec 4ed6-4eec 53ef-4ee5 80fd 4f1a 8981 8bf7 8bf7-95ee 4ec0-4e48 600e-4e48 600e-6837 5982-4f55 591a-5c11 51e0 54ea 54ea-91cc 54ea-513f 8c01 4e3a-4ec0-4e48 8fd9 90a3 4e2a 5427 554a 5c31 90fd 4e5f 8fd8 5f88 5230 5bf9 7ed9 628a 88ab 8ba9 306f 304c 3092 306b 3067 3068 3082 306e 3078 304b-3089 307e-3067 3067-3059 307e-3059 304b 3059-308b 3057-305f 3067-304d-307e-3059 3044-304f-3089 3069-3053 3044-3064 4f55'.split(' ').map((w) => String.fromCharCode(...w.split('-').map((c) => parseInt(c, 16))))));

/** What a question asks for. Its language is the one with the most of these small words. */
function asks(question: string): string[] {
  const all = terms(question), most = Math.max(...FILLING.map((l) => all.filter((t) => l.has(t)).length)), own = FILLING.find((l) => all.filter((t) => l.has(t)).length === most)!;
  const rest = most > 1 || own === FILLING.at(-1) ? all.filter((t) => !own.has(t)) : all;
  return rest.length ? rest : all;
}

/** "install" and "installation", "Hund" and "Hunde". For the search only, never for the proof. */
function related(a: string, b: string): boolean {
  const [s, l] = a.length <= b.length ? [a, b] : [b, a];
  let n = 0;
  while (n < s.length && s[n] === l[n]) n++;
  return n >= 4 && /^\p{L}+$/u.test(l) && ((n === s.length && (n > 4 ? l.length - n <= 6 : /^(?:[elns]|e[mnrs]|al|ly)$/.test(l.slice(n)))) || (n > 5 && n >= l.length * 0.7));
}

const count = (list: string[]) => { const m = new Map<string, number>(); for (const t of list) m.set(t, (m.get(t) ?? 0) + 1); return m; };

function rank<T>(asked: string[], list: { item: T; words: string[] }[]): { item: T; score: number; found: number }[] {
  const docs = list.map((d) => ({ ...d, tf: count(d.words) })), want = [...new Set(asked)], all = [...new Set(docs.flatMap((d) => [...d.tf.keys()]))];
  // a related word counts less than the word itself
  const family = new Map(want.map((t) => [t, all.filter((w) => w !== t && related(t, w))])), often = (d: { tf: Map<string, number> }, t: string) => (d.tf.get(t) ?? 0) + family.get(t)!.reduce((n, w) => n + 0.6 * (d.tf.get(w) ?? 0), 0);
  const mean = docs.reduce((n, d) => n + d.words.length, 0) / (docs.length || 1) || 1;
  const weight = new Map(want.map((t) => { const df = docs.filter((d) => often(d, t)).length; return [t, Math.log(1 + (docs.length - df + 0.5) / (df + 0.5))]; }));
  return docs.map((d) => {
    let score = 0, found = 0;
    for (const t of want) { const f = often(d, t); if (f) { found++; score += weight.get(t)! * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * d.words.length / mean)); } }
    // a passage that speaks about the whole question comes before one that shares a single rare word with it
    return { item: d.item, score: score * found / (want.length || 1), found };
  }).sort((a, b) => b.score - a.score);
}

/** The best pieces, or none when the sources hardly speak about the question. */
export function search(question: string, sources: Source[], limit = 6): Piece[] {
  const asked = asks(question), need = Math.max(1, Math.ceil(new Set(asked).size * 0.3));
  const list = sources.flatMap(pieces).map((p) => ({ item: p, words: [...terms(p.head), ...terms(p.head), ...words(p.page)] }));
  const best = rank(asked, list).filter((r) => r.score > 0);
  if (!best.length || Math.max(...best.map((r) => r.found)) < need) return [];
  return best.filter((r) => r.score >= best[0]!.score * 0.25).slice(0, limit).map((r) => ({ ...r.item, score: Number(r.score.toFixed(3)) }));
}

// ---------- the evidence as a file, for people, models and scripts

const POINT = new RegExp(`^(?:[-*${String.fromCharCode(0x2022)}]|\\d{1,3}[.)])(?= )`);
/** How a row looks in the evidence. Its first sign says what it is on the page. */
export const line = (r: Pick<Block, 'kind' | 'sign' | 'deep' | 'text'>): string => {
  if (r.kind === 'row') return `| ${r.text} |`;
  if (r.kind === 'quote') return `> ${r.text}`;
  if (r.kind === 'code') return `code: ${r.text}`;
  return shown(r.sign || !(POINT.test(r.text) || /^(?:[+>|] |(?:code|text): )/.test(r.text)) ? r : { ...r, text: `text: ${r.text}` });
};
function unline(row: string): Pick<Block, 'kind' | 'sign' | 'deep' | 'text'> {
  const deep = Math.floor(/^ */.exec(row)![0].length / 4), said = letters(row), sign = POINT.exec(said)?.[0] ?? '', m = /^(?:(?<bar>\|) |(?<quote>>) |(?<word>code|text): )(?<rest>.*)$/.exec(said)?.groups;
  if (sign) return { kind: 'item', sign, deep, text: said.slice(sign.length + 1) };
  return { kind: m?.bar ? 'row' : m?.quote ? 'quote' : m?.word === 'code' ? 'code' : deep ? 'item' : 'text', sign, deep, text: m?.bar ? m.rest!.replace(/ \|$/, '') : m?.rest ?? said };
}

export function writeEvidence(found: Piece[]): string {
  const names = [...new Set(found.map((p) => p.source))];
  const place = (p: Piece) => `Line ${p.line}${p.head ? `, under "${p.head}"` : ''}${p.whole ? '' : ', from a longer section'}${p.then ? `, followed by "${p.then}"` : ''}:\n\n${p.page.map((u) => u.rows.map((r) => `> ${line(r)}`).join('\n')).join('\n>\n')}`;
  return names.map((n) => `## \`${n}\`\n\n${found.filter((p) => p.source === n).sort((a, b) => a.line - b.line).map(place).join('\n\n')}`).join('\n\n');
}

export function readEvidence(md: string): Piece[] {
  const out: Piece[] = [];
  let source = '', rows: Block[] = [], unit = 0;
  const shut = () => { if (out.length && rows.length) out.at(-1)!.page = page(rows); rows = []; };
  for (const row of md.split('\n')) {
    const file = /^## `(.+)`$/.exec(row)?.[1], place = /^Line (\d+)(?:, under "(.*?)")?(, from a longer section)?(?:, followed by "(.*)")?:$/.exec(row);
    if (file) { shut(); source = file; }
    else if (place) { shut(); out.push({ source, line: Number(place[1]), head: place[2] ?? '', page: [], whole: !place[3], then: place[4] ?? '', score: 0 }); unit++; }
    else if (/^>\s*$/.test(row)) unit++;
    else if (out.length && row.startsWith('> ')) rows.push({ ...unline(row.slice(2)), line: out.at(-1)!.line, head: out.at(-1)!.head, unit, odd: '', links: [] });
  }
  shut();
  return out;
}

// ---------- what the evidence says about the question

type Place = { piece: number; at: number; page: Page; unit: Unit; source: string };

/** The passages that speak about the question, the best first. */
function fitting(question: string, found: Piece[]): Place[] {
  const all = found.flatMap((p, piece) => p.page.map((unit, at): Place => ({ piece, at, page: p.page, unit, source: p.source })));
  const fit = rank(asks(question), all.map((item) => ({ item, words: [...terms(item.unit.text), ...terms(item.unit.head)] })));
  return fit.filter((r) => r.score > 0 && r.score >= fit[0]!.score * 0.6).map((r) => r.item);
}

/** Limits and exceptions that belong to the question and that no statement tells. Every sentence of a reply can be true,
 *  and the reply still be wrong because of what it keeps quiet. A quote alone tells nothing, only a statement does. */
export function leftOut(question: string, found: Piece[], said: { text: string; quoted: string }[]): { text: string; source: string }[] {
  const told = (s: string) => said.some((o) => { if (o.text.includes(s)) return true; const want = new Set(terms(s)), have = new Set(terms(o.text)); return o.quoted.includes(s) && LIMIT.test(o.text) && [...want].filter((t) => have.has(t)).length >= want.size * 0.6; });
  return fitting(question, found).flatMap((p) => p.unit.rows.flatMap((r) => sentences(r.text)).filter((s) => LIMIT.test(s) && !told(s)).map((text) => ({ text, source: p.source })));
}

/** Does a source seem to answer what a draft calls open? Then somebody has to look. */
export function answers(gap: string, sources: Source[]): { text: string; source: string } | null {
  const want = new Set(terms(gap)), all = sources.flatMap((s) => pageOf(s).flatMap((u) => u.rows).filter((b) => b.kind !== 'title').flatMap((b) => sentences(b.text).map((text) => ({ text, source: s.name }))));
  const best = rank([...want], all.map((item) => ({ item, words: terms(item.text) })))[0];
  return best && best.found >= Math.min(2, want.size) && best.found >= want.size * 0.7 ? best.item : null;
}

/** A line that begins with "#" or has a "[3]" in it would mean something else in a draft, so its passage is not used. */
function carries(u: Unit): boolean {
  const d = read(u.rows.map((r) => `${shown(r)} [1]`).join('\n'));
  return !d.why.length && d.statements.length === u.rows.length && d.statements.every((s, i) => !s.topic && s.text === (/^\d/.test(u.rows[i]!.sign) ? shown({ ...u.rows[i]!, deep: 0 }) : u.rows[i]!.text));
}

/** Answers without any model: the passages about the question, complete, with everything that belongs to them. */
export function quoteDraft(question: string, found: Piece[]): string {
  const fit = fitting(question, found), order = [...new Set(fit.map((p) => p.source))], chosen = new Map<Unit, Place>();
  const add = (p: Place | undefined, most = 10) => { if (p && chosen.size < most && !chosen.has(p.unit) && carries(p.unit)) chosen.set(p.unit, p); };
  // what was asked for comes first, so that no limit can cut it off
  const best = fit.filter((p, i) => i < 3 || LIMIT.test(p.unit.text));
  best.forEach((p) => add(p));
  best.forEach((p, i) => { const { whole, page: all } = found[p.piece]!; if (whole && all.reduce((n, u) => n + u.text.length, 0) <= SMALL) all.forEach((unit, at) => add({ ...p, at, unit }, i < 3 ? Infinity : 10)); });
  // a map also visits what is added while it is walked through
  for (const p of chosen.values()) {
    const c = company(p.page, p.at), near = (at: number) => ({ ...p, at, unit: p.page[at]! });
    if (c.before) add(near(p.at - 1));
    if (c.after) add(near(p.at + 1));
    for (const n of c.notes) add(near(n));
  }
  const told = [...chosen.values()].sort((a, b) => order.indexOf(a.source) - order.indexOf(b.source) || a.unit.rows[0]!.line - b.unit.rows[0]!.line || a.piece - b.piece || a.at - b.at);
  if (!told.length) return `## Not covered\n\n- ${/^.{0,180}(?=\s|$)/.exec(question.split('\n').at(-1)!)?.[0] || 'this question'}\n`;
  const body = told.map((p, i) => p.unit.rows.map((r) => `${shown(r)} [${i + 1}]`).join('\n'));
  const quote = (u: Unit) => (u.rows.find((r) => r.text.length >= 8) ?? u.rows[0]!).text;
  return `${body.join('\n')}\n\n## Quotes\n\n${told.map((p, i) => `[${i + 1}] ${p.source}: "${quote(p.unit)}"`).join('\n')}\n`;
}
