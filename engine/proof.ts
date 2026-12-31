// The proof. It reads a draft and says for every statement: proven, ask, or wrong.
//   proven  a whole passage of a source, letter for letter, and nothing around it that looks like a limit and is not told
//   ask     whatever else the quotes may support: a judge or a person has to decide
//   wrong   something hard is missing: the mark, the quote, a number, a date, a link
// Only letters decide what is proven. The word lists below can only turn "proven" into "ask", never the other way.
// Nothing here touches files or Node modules, because the website runs this same file in the browser.

import { blocks, COLON, END, glue, letters, sentences, shown, TAG, terms, tokens } from './text.ts';
import type { Block, Token } from './text.ts';

export type Source = { name: string; text: string };
export type Verdict = 'proven' | 'ask' | 'wrong';
/** `at` is the passage of the quote on its page. The same words can stand in several passages, and `spots` has all of them. */
type Spot = { at: number; line: number; head: string; sentence: string };
export type Quote = Spot & { mark: number; source: string; text: string; spots: Spot[]; wrong: string };
/** `rows` is what the reply shows instead of the text: the passage as it is in the source. The first statement of a
 *  passage carries it, the others of the same passage have an empty list. `from` is the file of its first quote. */
export type Statement = { text: string; topic: string; from: string; marks: number[]; verdict: Verdict; why: string[]; added: string[]; missing: string[]; head: string; rows?: string[] };
export type Proof = { verdict: Verdict; statements: Statement[]; quotes: Quote[]; topics: string[]; gaps: string[]; why: string[] };

/** A passage: a paragraph, or a whole list, table or quote with the sentence that announces it. */
export type Unit = { rows: Block[]; head: string; text: string; first: string; last: string };
export type Page = Unit[];
/** What is known about every passage before anybody asks: where its part of the page begins and ends, and more. */
type Around = { from: number; to: number; announced: boolean; limited: string };

const LONGEST = 300, MARKS = /(?:\s*\[\d{1,3}\])+/g;

// ---------- what ties a passage to its neighbours

/** A passage that begins like this goes back to the one before it. */
const TIED = /^(?:this|that|these|those|it|its|they|their|he|she|his|her|such|here|there(?! (?:is|are|was|were|will)\b)|then|so|but|however|except|unless|otherwise|instead|although|though|also|too|and|or|nor|yet|still|only|not|no(?=[,.!:-])|yes|both|neither|either|none|(?:all|any|every|the|most|some) other|all of|each of|any of|some of|most of|one of|others|the (?:same|above|former|latter|rest|first|second|last)|in (?:this|that|these|those|such|both|all other)|for (?:this|that|these|those|it|them)|after (?:this|that)|before (?:this|that)|if (?:so|not|this|that|it|they)|as (?:above|before)|again|therefore|thus|hence|because of (?:this|that)|until|since|exclud(?:es|ing)|exceptions?|note|important|attention|warning|caution|please note|n\.?b\.?)(?![\p{L}\p{N}])/iu;
/** Such a word somewhere in the first sentence can stand for something in the passage before. */
const PRONOUN = /\b(?:this|these|those|it|its|itself|they|them|their|theirs|such|others?|he|him|his|she|her|hers|former|latter)\b/i;
/** The last sentence of a passage that speaks about what comes next. */
const ANNOUNCES = /:$|\b(?:following|below|as follows|next (?:paragraph|section|part|lines?|list|table|rules?|prices?|sentences?)|(?:here|this|these) (?:is|are) (?:the|our|my|some|all|what))\b/i;
/** Words that set a limit. */
export const LIMIT = /\b(?:not|no|never|none|cannot|only|except|unless|until|must|ha(?:s|ve) to)\b|n't\b/i;
const EXCEPT = /\b(?:except\w*|exclu\w+|exempt\w*|unless|other than|apart from|instead|differs?|different|restrict\w*|do(?:es)? not apply|not (?:valid|included|covered)|surcharge)\b/i;
const FOOT = /^(?:\*{1,3}|[†‡§¹²³⁴-⁹]|\^\d|\[\^|\(\d{1,2}\))/u, FOOTNOTE = /[\p{L}\p{N}.,)!?"'%€$£]\*{1,3}(?=$|[\s.,;:!?)])|(?<=\p{L}{3}|[.,)!?%€$£])(?:[¹²³⁴-⁹]|\^\d{1,2}(?!\d))|[†‡]|\[\^[^\]\s]{1,30}\]|(?<=[\p{L}\d]) ?\(\d{1,2}\)(?=[.,;:!?]|$)/u;
/** Headings of texts that do not count, or not any more. */
const OLD = /\b(?:old|former|previous|outdated|archived?|drafts?|examples?|myths?|misconceptions?|wrong|false|deprecated|obsolete|expired|no longer|until|last (?:year|month|season)|planned|proposed?)\b/i;
/** What a page says about itself when nobody should rely on it. */
const STALE = /\b(?:outdated|out of date|no longer (?:valid|current|in force|maintained|correct|true|offered|appl(?:y|ies))|not (?:valid|current|in force) any ?more|archived|deprecated|superseded|obsolete|withdrawn|(?:is|are) (?:only |just )?(?:a draft|an example|examples|made up|fictional|invented)|not (?:yet )?(?:final|approved|in force))\b/i;
/** A neighbour as short as this is nearly always a remark about its passage, in every language: "Nur für Mitglieder." */
const REMARK = 70;

const isTitle = (u: Unit | undefined) => u?.rows[0]!.kind === 'title', isLoose = (u: Unit | undefined) => u?.rows[0]!.odd === 'loose', short = (s: string) => (s.length > 160 ? `${s.slice(0, 157)}...` : s);
/** "(Only for members.)" and "-> Only for members." begin with a word too. */
const bare = (s: string) => s.replace(/^[^\p{L}\p{N}*†‡§^[(]+|^\((?!\d{1,2}\))/u, '');
const share = (a: string, b: string) => { const have = new Set(terms(a)); return terms(b).some((t) => have.has(t)); };

/** The passages of a page, in their order. A heading is one of its own. */
export function page(all: Block[]): Page {
  const out: Page = [];
  let unit = NaN;
  for (const b of all) { if (b.unit === unit) out.at(-1)!.rows.push(b); else out.push({ rows: [b], head: b.head, text: '', first: '', last: '' }); unit = b.unit; }
  for (const u of out) { u.text = letters(u.rows.map((r) => r.text).join(' ')); u.first = sentences(u.rows[0]!.text)[0] ?? ''; u.last = sentences(u.rows.at(-1)!.text).at(-1) ?? ''; }
  return out;
}
const pages = new WeakMap<Source, Page>();
/** A source as a page. The name says if it is a plain text, in which "*" is only a star. */
export const pageOf = (s: Source): Page => { let p = pages.get(s); if (!p) pages.set(s, p = page(blocks(s.text, /\.txt$/i.test(s.name)))); return p; };

const known = new WeakMap<Page, { around: Around[]; stale: number[] }>();
function look(p: Page): { around: Around[]; stale: number[] } {
  let k = known.get(p);
  if (k) return k;
  const around: Around[] = [], parent = (head: string) => head.split(' > ').slice(0, -1).join(' > ');
  for (let from = 0; from < p.length; ) {
    let to = from;
    if (!isTitle(p[from])) while (to + 1 < p.length && !isTitle(p[to + 1])) to++;
    // an exception often has a heading of its own, below this part or beside it
    let limited = '';
    for (let i = to + 1; !isTitle(p[from]) && i < p.length && i < to + 400; i++) {
      if (!isTitle(p[i])) continue;
      const beside = p[i]!.head === parent(p[from]!.head), below = p[i]!.head === p[from]!.head || p[i]!.head.startsWith(`${p[from]!.head} > `);
      if (!beside && !below) break;
      if (EXCEPT.test(p[i]!.text) || (i === to + 1 && (below || isLoose(p[i])) && LIMIT.test(p[i]!.text))) { limited = p[i]!.text; break; }
    }
    let announced = false; // "People believe this:" can speak about all paragraphs below it, and not only about the next one
    for (let i = from; i <= to; i++) { around.push({ from, to, announced, limited }); announced ||= p[i]!.rows.some((r, n, rows) => COLON.test(r.text) && rows[n + 1]?.kind === 'text'); }
    from = to + 1;
  }
  known.set(p, k = { around, stale: p.flatMap((u, i) => (!isTitle(u) && STALE.test(u.text) ? [i] : [])) });
  return k;
}

/** Where the part of the page begins and ends that a passage belongs to. */
export const partOf = (p: Page, at: number): { from: number; to: number } => look(p).around[at]!;
/** The short line right after a passage that could be the next heading, but also a remark such as "Not in the bedroom".
 *  No script can tell them apart in every language, so whoever reads the passage also reads this line. */
export const followedBy = (p: Page, at: number): string => (partOf(p, at).to === at && isLoose(p[at + 1]) ? p[at + 1]!.text : '');

/** What has to be told together with a passage, so that it means the same as on its page. `before` and `after` are the
 *  neighbours it needs, `notes` are places where the page takes itself back, and `doubts` is what no script can settle. */
export function company(p: Page, at: number): { before: boolean; after: boolean; notes: number[]; doubts: string[] } {
  const u = p[at]!, { around, stale } = look(p), { announced, limited } = around[at]!, prev = p[at - 1], next = p[at + 1], kinds = new Set(u.rows.map((r) => r.kind)), doubts: string[] = [];
  const back = prev && !isTitle(prev), on = next && !isTitle(next), first = bare(u.first);
  if (kinds.has('row')) doubts.push('it is a table in the source'); if (kinds.has('code')) doubts.push('it is code in the source'); if (kinds.has('quote')) doubts.push('the source quotes somebody there');
  if (u.rows.some((r) => r.odd === 'picture')) doubts.push('it has a picture, which the reply cannot show'); if (u.rows.some((r) => r.odd === 'html')) doubts.push('it is written in HTML, so a script cannot know how it looks');
  if (isTitle(u)) doubts.push('it is only a heading in the source');
  else if (/\?["')\]]*$/.test(u.text)) doubts.push('it is a question in the source');
  else if (COLON.test(u.text)) doubts.push('it announces something that is not told');
  if (FOOTNOTE.test(u.text)) doubts.push('it has a footnote');
  if (OLD.test(u.head)) doubts.push(`it is under the heading "${u.head}"`);
  if (limited) doubts.push(`another heading may limit it: "${limited}"`);
  // a neighbour is needed when it is short, when it is no paragraph, or when it sets a limit to the same thing. A line that
  // is no sentence, such as "Not in the bedroom", can belong to either side, so it is told with both
  const part = u.rows[0]!.kind === 'text' && !END.test(u.text);
  const near = (n: Unit) => n.text.length <= REMARK || n.rows[0]!.kind !== 'text', same = (n: Unit, s: string) => LIMIT.test(s) && share(u.text, s);
  return {
    before: Boolean(back && (part || near(prev) || u.rows[0]!.kind !== 'text' || TIED.test(first) || PRONOUN.test(u.first) || ANNOUNCES.test(prev.last) || announced || same(prev, prev.last))),
    after: Boolean(on && (part || near(next) || EXCEPT.test(next.text) || FOOT.test(next.first) || TIED.test(bare(next.first)) || same(next, next.first))),
    notes: stale.filter((i) => i < at && (p[i]!.head === u.head || !p[i]!.head || u.head.startsWith(`${p[i]!.head} > `))),
    doubts,
  };
}

// ---------- reading a draft

type Said = { text: string; topic: string; marks: number[]; odd: boolean };
type Cited = { mark: number; source: string; text: string };

const BULLET = new RegExp(`^[-*${String.fromCharCode(0x2022)}]\\s+`);

/** Splits a draft into its statements, its quotes and the things it says it cannot answer. A statement ends where a mark
 *  stands at the end of a sentence, so nothing depends on how a language ends its sentences. */
export function read(draft: string): { statements: Said[]; quotes: Cited[]; gaps: string[]; why: string[] } {
  const statements: Said[] = [], quotes: Cited[] = [], gaps: string[] = [], why: string[] = [];
  let part = 'body', topic = '';
  for (const row of draft.split(/\r?\n/)) {
    const line = row.trim(), title = /^#{1,6}\s+(\S.*)$/.exec(line)?.[1]?.trim();
    if (!line) continue;
    if (title !== undefined) {
      if (/^quotes$/i.test(title)) part = 'quotes'; else if (/^not covered$/i.test(title)) part = 'gaps';
      else if (part !== 'body') why.push(`the heading "${title}" comes after the statements`);
      else topic = !statements.length && /^(?:draft|answer|report|notes)$/i.test(title) ? '' : letters(title);
      continue;
    }
    if (part === 'gaps') { gaps.push(letters(line.replace(/^[-*]\s+/, ''))); continue; }
    if (part === 'quotes') {
      const q = /^(?:[-*]\s+)?\[(\d{1,3})\]\s+(.{1,300}?):\s*"(.+)"$/.exec(letters(line));
      if (q) quotes.push({ mark: Number(q[1]), source: q[2]!.trim().replace(/^`|`$/g, ''), text: q[3]!.trim() }); else why.push(`this line under "Quotes" is not a quote: ${line.slice(0, 80)}`);
      continue;
    }
    // a link or a picture could show other words than it has, and a tag could hide some
    if (/^(?:`{3}|~{3})/.test(line)) { why.push(`only plain sentences are allowed: ${line.slice(0, 80)}`); continue; }
    const odd = /\]\(|<!--/.test(line) || TAG.test(line), body = line.replace(BULLET, '');
    let text = '', marks: number[] = [], from = 0;
    const shut = () => { if (letters(text)) statements.push({ topic, text: letters(text), marks: [...new Set(marks)], odd }); text = ''; marks = []; };
    for (const m of body.matchAll(MARKS)) {
      const behind = /^[.!?\p{Po}]*["')\]]*/u.exec(body.slice(m.index + m[0].length))![0], stop = END.test(behind) ? behind : '';
      text += body.slice(from, m.index) + stop; marks.push(...[...m[0].matchAll(/\d+/g)].map((n) => Number(n[0])));
      from = m.index + m[0].length + stop.length;
      if (END.test(letters(text)) || !body.slice(from).trim()) shut();
    }
    text += body.slice(from); shut();
  }
  return { statements, quotes, gaps: gaps.filter(Boolean), why };
}

/** Finds a quote in its source, letter for letter, and reads the whole sentence around it, so that nothing can be cut away. */
export function find(quote: Cited, sources: Source[], topic = ''): Quote {
  const out: Quote = { ...quote, line: 0, head: '', sentence: '', at: -1, spots: [], wrong: '' };
  // a draft has one spelling for dashes and quote marks, also in the names of files
  const source = sources.find((s) => s.name === quote.source) ?? sources.find((s) => letters(s.name) === letters(quote.source)), want = letters(quote.text);
  if (!source) return { ...out, wrong: `there is no source called "${quote.source}"` };
  out.source = source.name;
  const places = pageOf(source).flatMap((u, at) => u.rows.filter((b) => b.text.includes(want)).map((b) => ({ u, at, b })));
  if (!places.length) return { ...out, wrong: `these words are not in ${quote.source}` };
  if (want.length < 8 && !places.some((x) => x.b.text === want)) return { ...out, wrong: 'the quote is too short to prove anything' };
  const first = places.find((x) => topic && x.u.head.split(' > ').concat(x.u.head).includes(topic)) ?? places.find((x) => !OLD.test(x.u.head)) ?? places[0]!;
  const spots = [first, ...places.filter((x) => x !== first)].map(({ at, b }): Spot => {
    const start = b.text.indexOf(want), list = sentences(b.text), hit: number[] = [];
    let from = 0;
    list.forEach((s, i) => { const a = b.text.indexOf(s, from), z = a + s.length; from = z; if (a < start + want.length && z > start) hit.push(i); });
    return { at, line: b.line, head: b.head, sentence: hit.map((i) => list[i]).join(' ') || b.text };
  });
  return { ...out, ...spots[0]!, spots };
}

// ---------- comparing

/** Puts two texts next to each other, piece by piece: [place in a, place in b], with -1 where one of them has nothing. */
export function align(a: Token[], b: Token[]): [number, number][] {
  const n = a.length, m = b.length, len = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0)), out: [number, number][] = [];
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) len[i]![j] = a[i]!.key === b[j]!.key ? len[i + 1]![j + 1]! + 1 : Math.max(len[i + 1]![j]!, len[i]![j + 1]!);
  let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i]!.key === b[j]!.key) out.push([i++, j++]);
    else if (j >= m || (i < n && len[i + 1]![j]! >= len[i]![j + 1]!)) out.push([i++, -1]);
    else out.push([-1, j++]);
  }
  return out;
}

/** What is only in one of the two texts, in reading order. Pieces that belong together are shown as they are written. */
function difference(mine: string, source: string): { added: string[]; missing: string[] } {
  const a = tokens(mine), b = tokens(source), out = { added: [] as string[], missing: [] as string[] };
  let row: number[] = [], side: 'added' | 'missing' = 'added';
  const shut = () => {
    if (!row.length) return;
    const [l, text] = side === 'added' ? [a, mine] : [b, source], from = row[0]!, to = row.at(-1)!;
    // "cannot" is two pieces. When only one of them is new, there is no place in the text to cut it out
    const half = (from > 0 && l[from - 1]!.at === l[from]!.at) || (to + 1 < l.length && l[to + 1]!.at === l[to]!.at);
    out[side].push(half ? row.map((k) => l[k]!.text).join(' ') : text.slice(l[from]!.at, l[to]!.end));
    row = [];
  };
  for (const [i, j] of align(a, b)) {
    if (i >= 0 && j >= 0) { shut(); continue; }
    const now = j < 0 ? 'added' : 'missing';
    if (now !== side) shut();
    side = now; row.push(j < 0 ? i : j);
  }
  shut();
  return out;
}

/** Numbers, dates, times, links and addresses have no second wording. Each one must be in the quoted sentence. */
function hard(statement: Token[], proof: Token[], where = 'the quoted sentence'): string[] {
  const why: string[] = [];
  for (const t of statement) {
    if (t.kind === 'word' || t.kind === 'mark') continue;
    if (proof.some((p) => p.key === t.key)) continue;
    if (t.kind === 'date' && proof.some((p) => p.kind === 'date' && p.dates!.some((d) => t.dates!.some((e) => d === e || (e.startsWith('-') && d.endsWith(e)))))) continue;
    if (t.kind === 'number' && t.value !== undefined) {
      const near = proof.filter((p) => p.kind === 'number' && p.value === t.value);
      if (near.some((p) => !p.unit || !t.unit || p.unit === t.unit)) continue;
      if (near.length) { why.push(`"${t.text}": ${where} says "${near[0]!.text}"`); continue; }
    }
    why.push(`"${t.text}" is not in ${where}`);
  }
  return why;
}

/** The text with one form for every number, to see that nothing but the way of writing a number differs. */
function loose(text: string): string {
  let out = '', from = 0;
  for (const t of tokens(text)) if (t.kind !== 'word' && t.kind !== 'mark') { out += `${text.slice(from, t.at)}{${t.key}}`; from = t.end; }
  return out + text.slice(from);
}

/** Is the text one or more of these sentences, one after the other? */
function isRow(parts: string[], text: string): boolean {
  return parts.some((_, from) => { let some = ''; for (let i = from; i < parts.length; i++) { some = letters(`${some} ${parts[i]!}`); if (some === text) return true; if (!text.startsWith(some)) return false; } return false; });
}

const list = (l: string[]) => l.map((x) => `"${x}"`).join(' and ');
const heads = (head: string) => [head, ...head.split(' > '), ...head.split(' > ').map((_, i, a) => a.slice(i).join(' > '))];

/** Checks a whole draft against its sources. */
export function prove(draft: string, sources: Source[], question = ''): Proof {
  const { statements, quotes, gaps, why } = read(draft), asked = terms(question);
  const found = quotes.map((q) => find(q, sources, statements.find((s) => s.marks.includes(q.mark))?.topic));
  for (const m of new Set(quotes.map((q) => q.mark))) {
    if (quotes.filter((q) => q.mark === m).length > 1) why.push(`the mark [${m}] stands for two quotes`);
    if (!statements.some((s) => s.marks.includes(m))) why.push(`the quote [${m}] belongs to no statement`);
  }
  const uses = statements.map((s) => s.marks.map((m) => found.find((q) => q.mark === m)).filter((q) => q !== undefined && !q.wrong) as Quote[]);
  const pageFor = (q: Quote) => pageOf(sources.find((s) => s.name === q.source)!);
  // a number in front of a statement is the number of a list, unless the source has it too
  statements.forEach((s, i) => { const n = /^(\d{1,3}[.)])\s+(?=\S)/.exec(s.text); if (n && uses[i]!.length && !uses[i]!.some((q) => pageFor(q)[q.at]!.rows.some((r) => r.text.startsWith(`${n[1]!} `)))) s.text = s.text.slice(n[0].length); });

  // a passage is told when one or more statements in a row give it back completely, letter for letter
  type Run = { from: number; to: number; page: Page; at: number };
  const runs: Run[] = [], single = (i: number) => (statements[i]?.marks.length === 1 && uses[i]!.length === 1 ? uses[i]![0]! : undefined);
  for (let i = 0; i < statements.length; ) {
    const q = single(i), all = q && pageFor(q);
    let to = -1;
    // the quoted words can be on the page more than once, and the statements say which place they mean
    for (const spot of q?.spots ?? []) {
      const whole = all![spot.at]!.text;
      let text = '';
      for (let j = i; j < statements.length && text.length < whole.length; j++) {
        const o = single(j);
        if (!o || o.source !== q!.source || !o.spots.some((x) => x.at === spot.at) || statements[j]!.topic !== statements[i]!.topic) break;
        text = glue(text, statements[j]!.text);
        if (text === whole) { to = j; break; }
      }
      if (to >= 0) { for (let j = i; j <= to; j++) { const o = single(j)!; Object.assign(o, o.spots.find((x) => x.at === spot.at)); } runs.push({ from: i, to, page: all!, at: spot.at }); break; }
    }
    i = to < 0 ? i + 1 : to + 1;
  }
  const runOf = new Map(runs.flatMap((r) => Array.from({ length: r.to - r.from + 1 }, (_, k) => [r.from + k, r] as const))), whyOf = new Map<Run, string[]>();
  const topics = [...new Set(statements.filter((s, i) => s.topic && !(uses[i]!.length && uses[i]!.every((q) => heads(q.head).includes(s.topic)))).map((s) => s.topic))];

  /** What stands around a quoted passage and is not told. */
  const around = (s: Said, q: Quote, run?: Run, twin = false): string[] => {
    const p = pageFor(q), c = company(p, q.at), out: string[] = [], told = (at: number) => runs.some((r) => r.page === p && r.at === at) || statements.some((o) => o.text.includes(p[at]!.first));
    // the statement right next to it tells the neighbour, whole or in other words. If it is in other words, a judge looks at it anyway
    const beside = (i: number, at: number) => (uses[i] ?? []).some((x) => x.source === q.source && x.at === at);
    // the same words can be on the page twice, and only one of the two places may have the exception
    if (run && !twin) p.forEach((u, at) => { if (at !== q.at && u.text === p[q.at]!.text) out.push(...around(s, { ...q, at }, { ...run, at }, true)); });
    if (c.before && !(run ? beside(run.from - 1, q.at - 1) : told(q.at - 1))) out.push(`the passage before it may change it: "${short(p[q.at - 1]!.last)}"`);
    if (c.after && !(run ? beside(run.to + 1, q.at + 1) : told(q.at + 1))) out.push(`the next passage may limit it: "${short(p[q.at + 1]!.first)}"`);
    for (const n of c.notes) if (!told(n)) out.push(`the page says before it: "${short(p[n]!.text)}"`);
    if (topics.includes(s.topic) && q.head) out.push(`in the source it is under the heading "${q.head}"`);
    return [...new Set([...out, ...c.doubts])];
  };

  const checked = statements.map((s, i): Statement => {
    const run = runOf.get(i), use = uses[i]!, wrong: string[] = [], base = { ...s, from: use[0]?.source ?? '', head: use[0]?.head ?? '', added: [] as string[], missing: [] as string[] };
    if (run) {
      if (!whyOf.has(run)) whyOf.set(run, around(statements[run.from]!, uses[run.from]![0]!, run));
      const why = whyOf.get(run)!, first = i === run.from;
      // the other statements of a passage wait for the same decision as its first one
      return { ...base, verdict: why.length ? 'ask' : 'proven', why: first || !why.length ? why : [`it belongs to the same passage as ${run.from + 1}`], rows: first ? run.page[run.at]!.rows.map(shown) : [] };
    }
    const mine = tokens(s.text);
    if (!s.marks.length) wrong.push('it has no mark, so nothing shows where it comes from');
    for (const m of s.marks) { const q = found.find((x) => x.mark === m); if (!q) wrong.push(`[${m}] has no quote`); else if (q.wrong) wrong.push(`[${m}]: ${q.wrong}`); }
    const each = use.map((q) => tokens(q.sentence)), all = each.flat();
    if (s.odd) wrong.push(`only plain sentences are allowed: ${s.text.slice(0, 80)}`);
    if (mine.length > LONGEST) wrong.push(`one statement has at most ${LONGEST} words`); else if (use.length) wrong.push(...hard(mine, all));
    if (wrong.length || !use.length) return { ...base, verdict: 'wrong', why: wrong };
    const ask: string[] = [], u = pageFor(use[0]!)[use[0]!.at]!, parts = u.rows.flatMap((r) => sentences(r.text));
    const others = statements.filter((o) => o !== s).map((o) => o.text).join(' '), form = loose(s.text), forms = parts.map(loose);
    const literal = isRow(parts, s.text), number = !literal && isRow(forms, form);
    let diff = { added: [] as string[], missing: [] as string[] };
    if (use.length === 1 && (literal || number)) {
      const rest = parts.filter((x, k) => !form.includes(forms[k]!) && !others.includes(x));
      if (number) ask.push('a number is not written as in the source');
      if (rest.length) ask.push(`the same passage also says ${list(rest.slice(0, 3).map(short))}`); else if (literal) ask.push('its passage is not told in one piece');
    } else {
      diff = use.map((q) => difference(s.text, q.sentence)).concat(use.length > 1 ? difference(s.text, letters(use.map((q) => q.sentence).join(' '))) : []).sort((a, b) => a.added.length + a.missing.length - b.added.length - b.missing.length)[0]!;
      const bag = (t: Token[]) => t.map((x) => x.key).sort().join(' ');
      if (diff.added.length && each.some((e) => bag(e) === bag(mine))) ask.push('the same words are in another order');
      else {
        if (diff.added.length) ask.push(`the quoted sentence does not say ${list(diff.added)}`);
        if (diff.missing.length) ask.push(`the statement leaves out ${list(diff.missing)}`);
      }
      if (!ask.length) ask.push(use.length > 1 ? 'it puts sentences from several places together' : 'the words are the same, but a sign, an accent or a capital letter is not');
      const rest = use.flatMap((q) => pageFor(q)[q.at]!.rows.flatMap((r) => sentences(r.text))).filter((x) => (LIMIT.test(x) || EXCEPT.test(x) || TIED.test(x)) && !use.some((q) => q.sentence.includes(x)) && !others.includes(x));
      if (rest.length) ask.push(`the same passage also says ${list([...new Set(rest)].slice(0, 3).map(short))}`);
    }
    return { ...base, verdict: 'ask', why: [...new Set([...ask, ...use.flatMap((q) => around(s, q))])], ...diff };
  });

  for (const topic of topics) {
    const below = statements.filter((s) => s.topic === topic).map((s) => s.text).join(' '), bad = hard(tokens(topic), tokens(`${below} ${question}`), 'the statements below it');
    if (topic.length > 80 || bad.length) why.push(`the heading "${topic.slice(0, 80)}" says more than the statements below it`);
  }
  for (const g of gaps) { const extra = terms(g).filter((t) => !asked.includes(t)); if (extra.length || g.length > 200) why.push(`"${g.slice(0, 80)}" under "Not covered" has to name the open part in the words of the question`); }
  if (!statements.length && !gaps.length) why.push('the draft is empty');
  const verdict: Verdict = why.length || checked.some((s) => s.verdict === 'wrong') ? 'wrong' : topics.length || checked.some((s) => s.verdict === 'ask') || !checked.length ? 'ask' : 'proven';
  return { verdict, statements: checked, quotes: found, topics, gaps, why };
}

export type Chapter = { title: string; own: boolean; source: string; statements: Statement[] };
/** The parts of a reply, each under the headings of its source: a price "for Germany" may not look like a price for
 *  everybody, and what is below "Don't" is no advice. Two files are never mixed into one part. */
export function chapters(p: Proof): Chapter[] {
  const out: Chapter[] = [];
  for (const s of p.statements) {
    const own = p.topics.includes(s.topic), title = own ? s.topic : s.head, source = own ? '' : s.from, last = out.at(-1);
    if (last && last.title === title && last.own === own && last.source === source) last.statements.push(s); else out.push({ title, own, source, statements: [s] });
  }
  return out;
}
