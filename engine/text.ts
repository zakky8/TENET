// Letters, passages, sentences, numbers and addresses in a text.
// Nothing here touches files or Node modules, because the website runs this same file in the browser.

/** `head` is the way of headings down to this place. Blocks with the same `unit` are one passage: a list belongs to the
 *  sentence that announces it. `kind` says what the text is on the page, `sign` is the number or dash of a list item,
 *  `deep` says how many list items it stands inside, `links` are the addresses behind its words, and `odd` says why a
 *  script cannot be sure how it looks. A "loose" title is a short line that is perhaps a heading and perhaps a remark. */
export type Block = { line: number; text: string; head: string; kind: 'text' | 'title' | 'item' | 'row' | 'quote' | 'code'; unit: number; sign: string; deep: number; links: string[]; odd: '' | 'picture' | 'html' | 'loose' };
export type Kind = 'word' | 'mark' | 'number' | 'date' | 'time' | 'link' | 'mail' | 'phone';
export type Token = { key: string; text: string; kind: Kind; value?: number; exact?: string; unit?: string; dates?: string[]; at: number; end: number };

const chars = (...codes: number[]) => codes.map((c) => String.fromCharCode(c)).join('');
const DOUBLE = new RegExp(`[${chars(0x201c, 0x201d, 0x201e, 0x201f, 0xab, 0xbb)}]`, 'g');
const SINGLE = new RegExp(`[${chars(0x2018, 0x2019, 0x201a, 0x201b)}]`, 'g');
const MINUS = new RegExp(chars(0x2212), 'g'), DOTS = chars(0x2026), BOM = new RegExp(chars(0xfeff), 'g');
// two of the invisible signs belong to the spelling of Persian and Hindi words, so they stay
const HIDDEN = new RegExp(`(?![${chars(0x200c, 0x200d)}\\s])[\\p{Cf}\\p{Cc}]`, 'gu');
const WIDE = `[\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}${chars(0x3001)}-${chars(0x303f)}${chars(0xff00)}-${chars(0xffef)}]`;
const WIDE_SPACE = new RegExp(`(?<=${WIDE}) (?=${WIDE})`, 'gu');
const ACCENT = new RegExp(`[${chars(0x300)}-${chars(0x36f)}]`, 'g');
/** The end of a sentence, in the scripts that have a sign for it. */
export const END = new RegExp(`[.!?${chars(0x3002, 0xff01, 0xff1f, 0xff0e, 0x964, 0x965, 0x61f, 0x6d4, 0x589)}${DOTS}]["')\\]]*$`);

/** One spelling for quote marks, dashes and spaces, without invisible signs. Two texts are the same only when this is
 *  the same, sign by sign. */
export function letters(text: string): string {
  return text.normalize('NFC').replace(BOM, '').replace(HIDDEN, '')
    .replace(DOUBLE, '"').replace(SINGLE, "'").replace(/\p{Pd}/gu, '-').replace(MINUS, '-').replace(/\.{3}/g, DOTS)
    .replace(/\s+/g, ' ').replace(WIDE_SPACE, '').trim();
}

const ONE_WIDE = new RegExp(`^${WIDE}$`, 'u');
/** Puts two texts together that already have this spelling. */
export const glue = (a: string, b: string) => (a && b ? `${a}${ONE_WIDE.test([...a.slice(-2)].at(-1)!) && ONE_WIDE.test(String.fromCodePoint(b.codePointAt(0)!)) ? '' : ' '}${b}` : a || b);

/** A line of a passage as a reply shows it, with its sign, and further in when it stands inside another point. */
export const shown = (b: Pick<Block, 'deep' | 'sign' | 'text'>) => `${'    '.repeat(b.deep)}${b.sign ? `${b.sign} ` : ''}${b.text}`;

// ---------- markdown, as a reader sees it

// Signs that are put aside for a while. They lie in a range that no text uses.
const PRIVATE = new RegExp(`[${chars(0xe000)}-${chars(0xe1ff)}]`, 'g');
const KEEP = chars(0xe000), KEPT = new RegExp(`${KEEP}(\\d+)${KEEP}`, 'g'), LESS = chars(0xe001), WAVE = chars(0xe002);
const ESCAPED = new RegExp(`[${chars(0xe100)}-${chars(0xe17f)}]`, 'g');
const aside = (code: string) => code.replaceAll('<', LESS).replaceAll('~', WAVE), back = (text: string) => text.replaceAll(LESS, '<').replaceAll(WAVE, '~').replace(ESCAPED, (c) => String.fromCharCode(c.charCodeAt(0) - 0xe100));

/** Gives every piece between backticks to `change`, and leaves the rest as it is. */
function inCode(text: string, change: (code: string, ticks: string) => string): string {
  const ticks = [...text.matchAll(/(?<!\\)`+/g)], alone = new Set<number>();
  let out = '', from = 0;
  for (let i = 0; i < ticks.length; i++) {
    const long = ticks[i]![0].length;
    let close = alone.has(long) ? ticks.length : i + 1;
    while (close < ticks.length && ticks[close]![0].length !== long) close++;
    if (close >= ticks.length) { alone.add(long); continue; }
    out += text.slice(from, ticks[i]!.index) + change(text.slice(ticks[i]!.index + long, ticks[close]!.index), ticks[i]![0]);
    from = ticks[close]!.index + long; i = close;
  }
  return out + text.slice(from);
}

const WALL = /^\s*(?:>\s?)*(`{3,}|~{3,})/, blank = (c: string) => c.replace(/[^\n]/g, '');

/** Signs inside code mean nothing, so they are put aside before anything is taken away. */
function codeAside(source: string): string {
  const out: string[] = [];
  let fence = '', open: string[] = [];
  const shut = () => { if (open.length) out.push(inCode(open.join('\n'), (code, ticks) => ticks + aside(code) + ticks)); open = []; };
  for (const row of source.split('\n')) {
    const wall = WALL.exec(row)?.[1] ?? '';
    if (fence) { const end = wall && wall[0] === fence[0] && wall.length >= fence.length && !row.slice(row.indexOf(wall) + wall.length).trim(); out.push(end ? row : aside(row)); if (end) fence = ''; }
    else if (wall) { shut(); fence = wall; out.push(row); }
    else if (!row.trim()) { shut(); out.push(row); }
    else open.push(row);
  }
  shut();
  return out.join('\n');
}

/** Takes away what a reader of the page would not see, or would see struck out: comments, scripts, hidden parts. */
function visible(source: string): string {
  const text = codeAside(source.replace(PRIVATE, '')), low = text.toLowerCase(), gone = new Set<string>();
  let out = '', at = 0;
  const hide = (from: number, to: number) => { out += text.slice(at, from) + blank(text.slice(from, to)); at = to; };
  for (const m of text.matchAll(/<(!--|[a-z][a-z0-9]*)/gi)) {
    const i = m.index, name = m[1]!.toLowerCase(), first = !text.slice(text.lastIndexOf('\n', i - 1) + 1, i).trim();
    if (i < at || gone.has(name)) continue;
    if (name === '!--') { const end = text.indexOf('-->', i + 4); if (end >= 0) hide(i, end + 3); else if (first) hide(i, text.length); else gone.add(name); continue; }
    const shut = text.indexOf('>', i), tag = shut < 0 ? '' : text.slice(i, Math.min(shut + 1, i + 2000)), secret = /\shidden(?=[\s=>/])|display\s*:\s*none|visibility\s*:\s*hidden/i.test(tag), struck = /^(?:del|s|strike)$/.test(name);
    if (!tag || !(secret || struck || name === 'script' || name === 'style')) continue;
    const close = low.indexOf(`</${name}`, shut), end = close < 0 ? -1 : text.indexOf('>', close);
    if (end < 0) { if (first && !struck) hide(i, text.length); else gone.add(name); continue; }
    if (!struck || !/\n[ \t]*\r?\n/.test(text.slice(i, end))) hide(i, end + 1);
  }
  return (out + text.slice(at)).replace(/(?<![~\\\p{L}\p{N}])(?:~~(?=[^\s~])(?:(?!\n[ \t]*\r?\n)[\s\S]){0,4000}?(?<=[^\s~\\])~~|~(?=[^\s~])[^~\n]{0,400}(?<=[^\s~\\])~)(?![~\p{L}\p{N}])/gu, blank);
}

const TAGS = 'a|abbr|b|big|blockquote|br|center|cite|code|dd|details|dfn|div|dl|dt|em|figcaption|figure|font|h[1-6]|hr|i|img|ins|kbd|li|mark|ol|p|picture|pre|q|samp|small|source|span|strong|summary|table|tbody|td|th|thead|time|tr|tt|u|ul|var|video|wbr';
/** A real HTML tag. "Press <Enter>" is none. */
export const TAG = new RegExp(`</?(?:${TAGS}|sup|sub|s|del|strike|script|style|iframe|form|input|button|object|embed|svg|link|meta)(?:\\s[^<>]{0,1000})?/?>`, 'i');
const PICTURE = /!\[(?:[^\[\]]|\[[^\[\]]{0,100}\]){0,300}\](?:\([^()]{0,2500}(?:\([^()]{0,200}\)[^()]{0,200})?\)|\[[^\[\]]{0,200}\])?|<(?:img|picture|svg|video|source)\b[^<>]{0,2000}>|<\/(?:picture|svg|video)>/gi;
const FRAMES = /<\/?(?:table|t[rdh]|thead|tbody|ul|ol|li|dl|dt|dd|blockquote|pre|div|figure|section|article|aside|iframe|form|select|button|input|textarea|object|embed)\b/i;
const SIGNS = new Map('amp:26 lt:3c gt:3e quot:22 apos:27 nbsp:20 ensp:20 emsp:20 thinsp:20 shy:ad euro:20ac pound:a3 yen:a5 cent:a2 copy:a9 reg:ae trade:2122 deg:b0 plusmn:b1 times:d7 divide:f7 frac12:bd middot:b7 bull:2022 hellip:2026 ndash:2013 mdash:2014 minus:2212 lsquo:2018 rsquo:2019 sbquo:201a ldquo:201c rdquo:201d bdquo:201e laquo:ab raquo:bb sect:a7 para:b6 larr:2190 rarr:2192 iexcl:a1 iquest:bf auml:e4 ouml:f6 uuml:fc Auml:c4 Ouml:d6 Uuml:dc szlig:df eacute:e9 egrave:e8 ecirc:ea agrave:e0 acirc:e2 ccedil:e7 ntilde:f1'.split(' ').map((s) => s.split(':') as [string, string]));
/** "&euro;" and "&#8364;" are signs. A sign that is written like this is never the beginning of emphasis or of a link. */
function sign(all: string, name: string): string {
  const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : name[0] === '#' ? Number(name.slice(1)) : parseInt(SIGNS.get(name) ?? '0', 16);
  if (code < 32 || code > 0x10ffff || (code >= 0xd800 && code < 0xf900)) return all;
  return code < 128 && !/[\w ]/.test(String.fromCharCode(code)) ? String.fromCharCode(0xe100 + code) : String.fromCodePoint(code);
}

/** The names of links that are explained elsewhere on the page, with their addresses: [text][name] and "[name]: https://..."
 *  Nobody sees such a line on the page, so it is also used for hidden notes: "[comment]: <> (to do)". */
type Names = Map<string, string>;
const nameOf = (s: string) => letters(s).toLowerCase();
const NAMED = /^\s{0,3}\[([^\[\]^][^\[\]]{0,200})\]:\s*(?:<([^<>]{0,2000})>|([^\s<]\S{0,2000}))(?:\s+(?:"[^"]{0,300}"|'[^']{0,300}'|\([^()]{0,300}\)))?\s*$/;

// A letter or a digit right next to a star makes it a sign of its own, as in "2*3*4". Languages without spaces between
// their words are the exception: there, bold text stands in the middle of other letters.
const OPEN_WORD = '\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Hangul}\\p{Script=Thai}';
const STARS = new RegExp(`(?<=^|[^\\p{L}\\p{N}*]|[${OPEN_WORD}])(\\*{1,3})(?=[^\\s*])([^*]{0,2000}?[^\\s*])\\1(?=$|[^\\p{L}\\p{N}*]|[${OPEN_WORD}])`, 'gu');

function unmarked(text: string, names: Names): string {
  // "\*" is a star, and never the beginning of emphasis
  let s = text.replace(/\\([!-/:-@[-`{-~])/g, (_, c: string) => String.fromCharCode(0xe100 + c.charCodeAt(0)))
    .replace(/<(https?:\/\/[^\s<>]{1,2000}|[^\s<>@]{1,64}@[^\s<>@]{1,255})>/gi, '$1')
    .replace(/<sup\b[^<>]{0,200}>(?=\d)|(?<=\S)<sup\b[^<>]{0,200}>/gi, '^').replace(/(?<=[\p{L}\p{N}])<sub\b[^<>]{0,200}>/giu, '_').replace(/<\/?su[pb]\b[^<>]{0,200}>/gi, '')
    .replace(new RegExp(`</?(?:${TAGS})(?:\\s[^<>]{0,1000})?/?>`, 'gi'), (tag) => (/^<\/?(?:br|p|div|li|td|th|tr|h\d|hr|dd|dt)\b/i.test(tag) ? ' ' : ''))
    // a tag that no browser knows, such as <Tabs items="...">, is not shown either. "Press <Enter>" has no such form
    .replace(/<\/[a-z][\w.-]{0,40}>|<[a-z][\w.-]{0,40}(?:\s+[\w:@.-]{1,40}\s*=\s*(?:"[^"<>]{0,300}"|'[^'<>]{0,300}'|\{[^{}<>]{0,300}\}|[^\s"'<>=]{1,300})){1,20}\s*\/?>/gi, '')
    .replace(/&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z][a-z0-9]{1,8});/gi, sign)
    .replace(/\[\[([^\[\]|]{1,200})(?:\|([^\[\]|]{1,200}))?\]\](?!\()/g, (all, to: string, words?: string) => (/\p{L}/u.test(words ?? to) ? words ?? to : all));
  // a picture inside a link, or bold inside italics, needs a second look
  for (let k = 0; k < 3; k++) s = s.replace(/!?\[((?:[^\[\]]|\[[^\[\]]{0,100}\]){0,300})\]\(<?[^()\s]{0,2000}(?:\([^()\s]{0,200}\)[^()\s]{0,200})?>?(?:\s+(?:"[^"]{0,500}"|'[^']{0,500}'))?\s?\)/g, '$1')
    .replace(/!?\[([^\[\]]{1,300})\](?:\s?\[([^\[\]]{0,200})\])?/g, (all, shown: string, name?: string) => (names.size && names.has(nameOf(name || shown)) ? shown : all))
    .replace(STARS, '$2')
    .replace(/(?<![\p{L}\p{N}_])(_{1,3})(?=[^\s_])([^_]{0,2000}?[^\s_])\1(?![\p{L}\p{N}_])/gu, '$2');
  return s;
}

/** What a reader sees of a line of markdown. What is between backticks stays as it is. */
export function flat(markdown: string, names: Names = new Map()): string {
  const code: string[] = [], text = inCode(markdown.replaceAll(KEEP, ''), (c) => `${KEEP}${code.push(c.trim()) - 1}${KEEP}`);
  return letters(back(unmarked(text, names).replace(KEPT, (_, n: string) => code[Number(n)]!)));
}

/** The addresses behind the words of a line, as "words: address". Words can be read, but nobody can click on them in a reply. */
function linksOf(markdown: string, names: Names): string[] {
  const text = inCode(markdown.replaceAll(KEEP, ''), () => ''), out = new Set<string>();
  const add = (words: string, to = '') => { const where = letters(to.replace(/^(?:mailto|tel):/i, '')), says = flat(words, names); if (/^(?:https?:\/\/|mailto:|tel:)/i.test(to) && says && !says.includes(where)) out.add(`${says}: ${where}`); };
  for (const m of text.matchAll(/(?<!!)\[((?:[^\[\]]|\[[^\[\]]{0,100}\]){1,300})\](?:\(<?([^()\s<>]{1,2000}(?:\([^()\s]{0,200}\)[^()\s]{0,200})?)>?(?:\s+(?:"[^"]{0,500}"|'[^']{0,500}'))?\s?\)|\s?\[([^\[\]]{0,200})\])?/g)) add(m[1]!, m[2] ?? names.get(nameOf(m[3] || m[1]!)));
  for (const m of text.matchAll(/<a\b[^<>]{0,1000}?\bhref\s*=\s*["']?([^"'\s<>]{1,2000})["']?[^<>]{0,1000}>([\s\S]{0,300}?)<\/a>/gi)) add(m[2]!, m[1]);
  return [...out];
}

/** A line from between the "---" at the top of a file, such as its title. */
export const about = (source: string, key: string) => letters((new RegExp(`^${key}:[ \\t]*(\\S.*)$`, 'm').exec(/^---[ \t]*\r?\n([\s\S]*?)\n---[ \t]*(?:\r?\n|$)/.exec(source)?.[1] ?? '')?.[1] ?? '').trim().replace(/^(["'])(.*)\1$/, '$2'));

/** The end of a line that announces what comes next. The sign of an emoji such as ":tada:" is none. */
export const COLON = new RegExp(`(?<!(?:^|\\s):[\\w+-]{1,40})[:${chars(0xff1a)}]$`);
const DOT = chars(0x2022), DASHES = chars(0x2013, 0x2014), POINT = new RegExp(`^(?:([-*+${DASHES}${DOT}${chars(0x2023, 0x25aa, 0x25e6, 0x2043, 0xb7)}])|(\\d{1,3})([.)]))(\\s+)(\\S.*)$`);
/** The column where a line begins. */
const column = (space: string) => { let n = 0; for (const c of space) n += c === '\t' ? 4 - (n % 4) : 1; return n; };
const separator = (row: string) => /^[\s:|-]+$/.test(row) && row.includes('|') && row.includes('-');
/** A line that is all bold, or that is short and no sentence, is a heading for what comes below it. So is the title of a
 *  part that opens on a click. They rank below all real headings. */
const FOLD = 7, BOLD = 8, LOOSE = 9;

/** Reads a page: its headings, paragraphs, lists, tables, quotes and code, each with its first line. A plain text has no
 *  markdown in it, so its signs stay as they are. */
export function blocks(source: string, plain = false): Block[] {
  // `cut` stands apart from the block before it, `stay` belongs to it, and `long` is more than one line in the file
  type Raw = Omit<Block, 'head' | 'unit'> & { level: number; cut: boolean; stay: boolean; long: boolean };
  // the address of a named link can be on the next line
  const rows = (plain ? source : visible(source).replace(/^( {0,3}\[[^\[\]\n]{1,200}\]:)[ \t]*\r?\n[ \t]*(?=\S)/gm, (_, name: string) => `\n${name} `)).split(/\r?\n/);
  // "> [!WARNING]" opens a box on GitHub. It looks like a quote and is a note of the author
  if (!plain) rows.forEach((r, i) => {
    const box = /^\s{0,3}>\s?\[!([a-z]+)\]\s*$/i.exec(r)?.[1], out = (row = '') => row.replace(/^\s{0,3}>\s?/, '');
    if (!box) return;
    const name = `${box[0]!.toUpperCase()}${box.slice(1).toLowerCase()}:`, list = POINT.test(out(rows[i + 1]).trimStart());
    rows[i] = list ? name : '';
    for (let k = i + 1; /^\s{0,3}>/.test(rows[k] ?? ''); k++) rows[k] = `${k === i + 1 && !list ? `${name} ` : ''}${out(rows[k])}`;
  });
  const names: Names = new Map(), raw: Raw[] = [], clean = (text: string) => (plain ? letters(text) : flat(text, names));
  let open: { line: number; rows: string[]; kind: Block['kind']; sign: string; deep: number } | null = null, cut = true, fence = '', table = false, from = 0;
  let inside: number[] = []; // the columns where the open list items begin their text
  const push = (line: number, text: string, kind: Block['kind'], more: Partial<Raw> = {}) => { raw.push({ line, text, kind, sign: '', deep: 0, links: [], odd: '', level: 0, cut, stay: false, long: false, ...more }); cut = kind === 'title'; };
  const title = (line: number, level: number, text: string) => { open = null; inside = []; if (text) push(line, text, 'title', { level }); };
  const shut = () => {
    const o = open; open = null;
    if (!o) return;
    const all = o.rows.join(' '), text = o.kind === 'code' ? letters(back(all)) : clean(all);
    if (!text) return;
    // short lines that are no sentences stand below each other for a reason: opening hours, an address
    const each = o.kind === 'text' && o.rows.length > 1 && o.rows.every((r, n) => r.length <= 60 && !END.test(r) && !/[,;-]$/.test(r) && (!n || !/^\p{Ll}/u.test(r) || o.rows.every((x) => x.length <= 30))) ? o.rows.map(clean) : [];
    if (each.length && each.every(Boolean) && each.reduce(glue) === text && !FRAMES.test(all) && !new RegExp(PICTURE.source, 'i').test(all)) return each.forEach((r, n) => push(o.line + n, r, 'text', { stay: n > 0, long: true, links: plain ? [] : linksOf(o.rows[n]!, names) }));
    // in a plain text, a short first line with a new sentence below it is the heading of a paragraph or of a list item
    if (plain && o.rows.length > 1 && o.rows[0]!.length <= 40 && !END.test(o.rows[0]!) && !/[,;:-]$/.test(o.rows[0]!) && /^[\p{Lu}\p{Lo}\p{N}"'(]/u.test(o.rows[1]!)) {
      push(o.line, letters(o.rows[0]!), o.kind, { sign: o.sign, deep: o.deep });
      return push(o.line + 1, letters(o.rows.slice(1).join(' ')), o.kind, o.kind === 'item' ? { stay: true, deep: o.deep + 1 } : { long: true });
    }
    const long = o.rows.length > 1;
    if (plain || o.kind === 'code') return push(o.line, text, o.kind, { sign: o.sign, deep: o.deep, long });
    if (!all.replace(PICTURE, KEEP).replace(new RegExp(`\\[\\s*${KEEP}\\s*\\]\\([^()]*\\)|${KEEP}|\\s`, 'g'), '')) return; // only pictures, and no words
    const odd = FRAMES.test(all) ? 'html' : new RegExp(PICTURE.source, 'i').test(all) ? 'picture' : '';
    const bold = o.kind === 'text' && o.rows.length === 1 && /^(\*\*|__)(?=\S)((?:(?!\1).)+)\1:?$/.test(o.rows[0]!) && !/[.!]$/.test(text);
    if (bold) return title(o.line, BOLD, text.replace(COLON, ''));
    // "**Where can I park?** Behind the house." is a heading and its answer
    const asks = o.kind === 'text' ? /^(\*\*|__)(?=\S)((?:(?!\1).)+\?)\1\s+(\S.*)$/.exec(all) : null;
    if (asks) title(o.line, BOLD, clean(asks[2]!));
    push(o.line, asks ? clean(asks[3]!) : text, o.kind, { sign: o.sign, deep: o.deep, odd, long, links: linksOf(all, names) });
  };
  const start = (line: number, text: string, kind: Block['kind'], sign = '', deep = 0) => { shut(); open = { line, rows: [text], kind, sign, deep }; };
  if (!plain) for (const r of rows) { const n = r.includes(']:') ? NAMED.exec(r) : null; if (n && !names.has(nameOf(n[1]!))) names.set(nameOf(n[1]!), n[2] ?? n[3] ?? ''); }
  if (rows[0]?.trim() === '---') from = rows.findIndex((r, i) => i > 0 && r.trim() === '---') + 1;
  for (let i = from; i < rows.length; i++) {
    const row = fence || plain ? rows[i]!.trimEnd() : rows[i]!.trimEnd().replace(/(?<!\\)\\$/, ''), bare = row.trimStart(), now = open as { line: number; rows: string[]; kind: Block['kind'] } | null, wall = plain ? '' : /^(`{3,}|~{3,})/.exec(bare)?.[1] ?? '';
    if (fence) { if (wall && wall[0] === fence[0] && wall.length >= fence.length && bare === wall) { fence = ''; shut(); } else now!.rows.push(bare); continue; }
    if (wall) { start(i + 1, '', 'code'); fence = wall; table = false; continue; }
    // ":::note" opens a box on many websites, and the box itself is no text
    if (!bare || (!plain && /^:{3,}/.test(bare))) { shut(); table = false; continue; }
    const at = column(row.slice(0, row.length - bare.length)), named = /^(#{1,6})\s+(\S.*)$/.exec(bare);
    if (named && at < 4) { shut(); title(i + 1, named[1]!.length, clean(named[2]!.replace(/\s#+$/, '').replace(/(?<=\S)\s*\{#[\w.:-]+\}$/, ''))); continue; }
    if (plain && !now && /^([=*#_~])\1{2,}$/.test(bare)) { cut = true; continue; } // the upper line of a box around a heading
    if (now?.kind === 'text' && /^(?:=+|-+)$/.test(bare) && (bare.length > 1 || !plain)) { title(now.line, bare[0] === '=' ? 1 : 2, clean(now.rows.join(' '))); continue; }
    if (!plain) {
      const html = /^<h([1-6])\b[^<>]*>(.*?)<\/h\1\s*>$/i.exec(bare), fold = /<summary\b[^<>]*>(.*?)<\/summary\s*>/i.exec(bare);
      if (html || fold) { shut(); title(i + 1, html ? Number(html[1]) : FOLD, clean(html ? html[2]! : fold![1]!)); continue; }
      if (/^<\/?details\b[^<>]*>$/i.test(bare)) { shut(); if (bare[1] === '/') push(i + 1, '', 'title', { level: FOLD }); continue; }
    }
    if (/^(?:(?:-\s*){3,}|(?:\*\s*){3,}|(?:_\s*){3,})$/.test(bare)) { shut(); cut = true; continue; }
    if (separator(bare)) { shut(); continue; }
    if ((bare.startsWith('|') && bare.length > 1) || (table && bare.includes('|')) || (bare.includes('|') && separator(rows[i + 1]?.trim() ?? ''))) {
      start(i + 1, bare.replace(/^\|/, '').replace(/\|$/, '').trim(), 'row'); shut(); table = true; continue;
    }
    table = false;
    if (names.size && !now && NAMED.test(row)) continue; // nobody sees this line on the page
    // whatever begins further out than the text of a list item has left that item
    if (!now || POINT.test(bare)) while (inside.length && at < inside.at(-1)!) inside.pop();
    if (bare.startsWith('>')) { const text = bare.replace(/^>\s?/, ''); if (!text.trim()) shut(); else if (now?.kind === 'quote') now.rows.push(text); else start(i + 1, text, 'quote'); continue; }
    const item = POINT.exec(bare), dash = item?.[1] ?? '';
    // "24. December" or a dash at the beginning of a line can stand in the middle of a sentence. In a plain text, "+" is a plus
    if (item && !(now?.kind === 'text' && (dash ? DASHES.includes(dash) || dash === chars(0xb7) : Number(item[2]) !== 1)) && !(plain && dash === '+')) {
      const text = item[5]!.replace(/^(?:[-*+]\s+){1,3}(?=\S)/, ''), deep = inside.length, sign = !dash ? `${item[2]}${plain ? item[3] : '.'}` : DASHES.includes(dash) ? '-' : !'-*+'.includes(dash) ? DOT : plain ? dash : '-';
      inside.push(plain ? at + 1 : at + (dash || `${item[2]}.`).length + (item[4]!.length > 4 ? 1 : item[4]!.length));
      if (!plain && /^\[(?:[^\[\]]|\[[^\[\]]*\])*\]\(#[^()\s]*\)$/.test(text)) shut(); else start(i + 1, text, 'item', sign, deep); // a list of links to places on this page is no text
      continue;
    }
    if (now) { now.rows.push(bare); continue; }
    // two or more spaces between words are the columns of a table
    if (plain && /[^\s.!?:;,](?: {2,}|\t+)\S/.test(bare)) { start(i + 1, bare.split(/ {2,}|\t+/).join(' | '), 'row'); shut(); continue; }
    if (!cut && raw.at(-1)?.kind === 'item' && inside.length) start(i + 1, bare, 'item', '', inside.length); else start(i + 1, bare, 'text');
  }
  shut();

  // now that the next block is known: a short line that is no sentence names what follows. It could also be a remark
  raw.forEach((b, i) => {
    const next = raw[i + 1];
    if (b.kind === 'text' && !b.odd && !b.long && b.text.length <= 80 && /^["'(]?[\p{L}\p{N}]/u.test(b.text) && !END.test(b.text) && !COLON.test(b.text) && next && next.kind !== 'title' && !next.cut && !next.stay && (next.kind !== 'text' || next.long || END.test(next.text) || COLON.test(next.text))) Object.assign(b, { kind: 'title', level: LOOSE, odd: 'loose' }), next.cut = true;
  });
  const top = about(source, 'title'), first = raw.find((b) => b.kind === 'title');
  if (from && top && top !== first?.text) raw.unshift({ line: 1, text: top, kind: 'title', sign: '', deep: 0, links: [], odd: '', level: 0.5, cut: true, stay: false, long: false });
  const out: Block[] = [], heads: { level: number; text: string }[] = [];
  let unit = 0, last: Block | undefined;
  for (const { level, cut: apart, stay, long: _, ...b } of raw) {
    if (level) while (heads.length && heads.at(-1)!.level >= level) heads.pop();
    if (level && !b.text) { last = undefined; continue; } // the end of a part that opens on a click
    const joins = stay || (!level && !apart && last && last.kind !== 'title' && (COLON.test(last.text) || (last.kind === b.kind && b.kind !== 'text' && b.kind !== 'code')));
    out.push(last = { ...b, head: heads.map((h) => h.text).join(' > '), unit: joins ? unit : ++unit });
    if (level) heads.push({ level, text: b.text });
  }
  return out;
}

const SHORT = /(?:^|[\s("'])(?:e\.g|i\.e|etc|vs|approx|ca|cf|dr|mr|mrs|ms|prof|st|inc|ltd|co|jr|sr|fig|sec|min|max|incl|excl|art|vol|ed|a\.m|p\.m|u\.s|u\.k|bzw|usw|ggf|zzgl|inkl|exkl|str|\p{L})\.\s*$/iu;

/** Sentences of one block. A short form such as "e.g." or a number such as "24." does not end a sentence. */
export function sentences(text: string): string[] {
  const cut = [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)].map((s) => s.segment);
  const out: string[] = [];
  for (const part of cut) if (out.length && (SHORT.test(out.at(-1)!) || /(?:^|\s)\d{1,2}\.\s*$/.test(out.at(-1)!) || (/(?:^|\s)no\.\s*$/i.test(out.at(-1)!) && /^\d/.test(part)))) out[out.length - 1] += part; else out.push(part);
  return out.map((s) => s.trim()).filter(Boolean);
}

const UNITS: Record<string, string> = {
  '%': '% percent pct', usd: '$ us$ usd dollar dollars', eur: '€ eur euro euros', gbp: '£ gbp pound pounds', inr: '₹ inr rs rupee rupees', jpy: '¥ jpy yen',
  second: 'second seconds sec secs', minute: 'minute minutes min mins', hour: 'hour hours hr hrs h', day: 'day days', week: 'week weeks', month: 'month months', year: 'year years yr yrs',
  g: 'g gram grams', kg: 'kg kilo kilos kilogram kilograms', mm: 'mm', cm: 'cm', m: 'm metre metres meter meters', km: 'km kilometre kilometres kilometer kilometers',
  kb: 'kb', mb: 'mb', gb: 'gb', tb: 'tb', token: 'token tokens', time: 'times',
};
const UNIT = new Map(Object.entries(UNITS).flatMap(([to, from]) => from.split(' ').map((f) => [f, to] as const)));
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const SCALE: Record<string, number> = { hundred: 100, k: 1e3, thousand: 1e3, m: 1e6, mn: 1e6, million: 1e6, b: 1e9, bn: 1e9, billion: 1e9, trillion: 1e12 };
const KINDS = 'business|working|calendar|full';

const escape = (s: string) => s.replace(/[$.*+?^{}()|[\]\\]/g, '\\$&');
const unitWords = [...UNIT.keys()].sort((a, b) => b.length - a.length).map(escape).join('|');
const month = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b\\.?';
const edge = '(?![\\p{L}\\p{N}])', value = "\\d{1,3}(?:[,']\\d{3})+(?:\\.\\d+)?|\\d+(?:[.,]\\d+)?|(?<![\\d.])\\.\\d+";
const SCAN = new RegExp([
  '(?<mail>[\\p{L}\\p{N}._%+-]{1,64}@[\\p{L}\\p{N}-]{1,63}(?:\\.[\\p{L}\\p{N}-]{1,63}){1,8})',
  '(?<link>(?:https?:\\/\\/|www\\.)[^\\s<>"\')\\]]+|(?:[a-z0-9-]{1,63}\\.){1,8}[a-z]{2,24}(?:\\/[^\\s<>"\')\\]]*)?(?![\\p{L}\\p{N}])|(?<![\\p{L}\\p{N}])@[\\p{L}\\p{N}_.]{2,})',
  '(?<iso>\\d{4}-\\d{2}-\\d{2})' + edge,
  '(?<dmy>\\d{1,2}[./]\\d{1,2}[./](?:\\d{4}|\\d{2}))' + edge,
  `(?<day>\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${month}(?:,?\\s+\\d{4})?|${month}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})?)` + edge,
  '(?<time>\\d{1,2}:\\d{2}(?::\\d{2})?(?:\\s*[ap]\\.?m\\b\\.?)?|\\d{1,2}\\s*[ap]\\.?m\\b\\.?)' + edge,
  '(?<version>(?<!\\d)\\d{1,9}(?:\\.\\d{1,9}){2,9})' + edge,
  '(?<phone>(?:\\+|\\b0)\\d[\\d\\s().-]{5,24}\\d)' + edge,
  `(?<money>(?:(?<![\\p{L}\\p{N}])-)?(?:us\\$|[$€£₹¥]|\\b(?:usd|eur|gbp|inr|rs\\.?))\\s?(?:${value})(?:\\s?(?:thousand|million|billion|trillion|bn|mn|k|m|b))?)` + edge,
  '(?<order>\\d+(?:st|nd|rd|th))' + edge,
  `(?<count>(?<![\\p{L}\\p{N}])-?(?:${value})(?:\\s?(?:thousand|million|billion|trillion|bn|mn|k)(?![\\p{L}\\p{N}]))?(?:[\\s-]?(?:(?:${KINDS})\\s)?(?:${unitWords}))?)` + edge,
  "(?<word>[\\p{L}\\p{M}\\p{N}]+(?:'[\\p{L}\\p{M}]+)?)",
  '(?<mark>[,;:?!()/&#*\\\\|_%§†‡…]|\\.{3}|\\p{S}|(?<=[\\p{L}\\p{N}])-(?![\\p{L}\\p{N}\\s]))',
].join('|'), 'giu');

const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const IS = new Set(['it', 'that', 'what', 'there', 'here', 'he', 'she', 'who', 'where', 'how']);
const TAIL: Record<string, string> = { re: 'are', ll: 'will', ve: 'have', d: 'would', m: 'am' };
const lower = (s: string) => s.toLowerCase().normalize('NFC');
/** Without accents, for the search only: in German "wurde" and "würde" are two words. */
const plain = (s: string) => lower(s).normalize('NFD').replace(ACCENT, '').normalize('NFC');

/** "can't" is "can not" and "it's" is "it is", so that no short form hides a "not". "US" stays apart from "us". */
function spelled(word: string): string[] {
  if (/^\p{Lu}{2,}$/u.test(word)) return [word];
  const w = lower(word);
  if (w === 'cannot' || w === "can't") return ['can', 'not'];
  if (w === "won't") return ['will', 'not'];
  if (w === "shan't") return ['shall', 'not'];
  if (w.endsWith("n't")) return [w.slice(0, -3), 'not'];
  const [base, tail] = w.split("'") as [string, string?];
  if (!tail) return [base];
  if (tail === 's') return IS.has(base) ? [base, 'is'] : [base];
  return TAIL[tail] ? [base, TAIL[tail]!] : [w];
}

/** `exact` is the number as it is written, without the signs between thousands: "3.10" is not "3.1", and "0042" is not "42". */
function number(text: string): { value?: number; exact: string; unit: string } {
  const minus = /^-(?=\D)/.test(text), t = plain(minus ? text.slice(1) : text), before = /^(us\$|[$€£₹¥]|usd|eur|gbp|inr|rs)\.?/.exec(t)?.[1] ?? '';
  const [, digits = '0', rest = ''] = new RegExp(`(-?(?:${value}))(.*)$`).exec(t.slice(before.length))!;
  const grouped = /^-?\d{1,3}(?:[,']\d{3})+(?:\.\d+)?$/.test(digits);
  let exact = `${minus ? '-' : ''}${grouped ? digits.replace(/[,']/g, '') : digits.replace(',', '.')}`, n = Number(exact);
  const words = rest.split(/[\s-]+/).filter(Boolean);
  if (words[0] && SCALE[words[0]] && (before || words[0] !== 'm' || /\d ?M$/.test(text))) { n = Number((n * SCALE[words.shift()!]!).toPrecision(15)); exact = String(n); }
  const kind = words.length > 1 ? words[0] + ' ' : '', unit = before ? UNIT.get(before)! : words.length ? kind + UNIT.get(words.at(-1)!) : '';
  // "1.500" is one thousand five hundred in one country and one and a half in another, so it equals only itself
  const unsure = /^-?[1-9]\d{0,2}\.\d{3}$/.test(digits) || digits.replace(/\D/g, '').length > 15;
  return { value: unsure ? undefined : n, exact, unit: /[KMGT]b$/.test(text) ? `${unit}it` : unit };
}

function dates(text: string, form: string): string[] {
  const t = plain(text), n = t.match(/\d+/g)!.map(Number), two = (x: number) => String(x).padStart(2, '0');
  const make = (y: number | undefined, m: number, d: number) => (m >= 1 && m <= 12 && d >= 1 && d <= 31 ? [`${y === undefined ? '' : y < 100 ? 2000 + y : y}-${two(m)}-${two(d)}`] : []);
  if (form === 'iso') return make(n[0], n[1]!, n[2]!);
  if (form === 'dmy') return [...new Set([...make(n[2], n[1]!, n[0]!), ...make(n[2], n[0]!, n[1]!)])];
  const m = MONTHS.findIndex((x) => x.startsWith(/[a-z]{3,}/.exec(t.replace(/\d+(?:st|nd|rd|th)/g, ''))![0].slice(0, 3))) + 1;
  return make(n[1], m, n[0]!);
}

function clock(text: string): string {
  const [, h, m = '00', s = '00', half] = /^(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?\s*([ap])?/.exec(plain(text))!;
  const hour = half ? (Number(h) % 12) + (half === 'p' ? 12 : 0) : Number(h);
  return `${String(hour).padStart(2, '0')}:${m}${s === '00' ? '' : `:${s}`}`;
}

const numberKey = (n: number | string, unit: string) => `#${n}${unit ? ' ' + unit : ''}`;

/** The text as a row of pieces, to say what differs and to see that no number is new. "thirty days" is "30 days" here.
 *  Whether two texts are the same is never decided with this, only with their letters. */
export function tokens(text: string): Token[] {
  const s = letters(text), raw: Token[] = [];
  for (const m of s.matchAll(SCAN)) {
    const [form, part] = Object.entries(m.groups!).find(([, v]) => v !== undefined) as [string, string], at = m.index, end = at + part.length;
    const add = (kind: Kind, key: string, more: Partial<Token> = {}) => raw.push({ kind, key, text: part, at, end, ...more });
    if (form === 'word') {
      const words = NO_SPACES.test(part) ? [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(part)].map((x) => x.segment) : spelled(part);
      for (const w of words) raw.push({ kind: 'word', key: w, text: words.length > 1 ? w : part, at, end });
    } else if (form === 'mark') add('mark', part);
    else if (form === 'mail') add('mail', lower(part));
    else if (form === 'link') { const clean = part.replace(/[.,;:!?]+$/, ''), bare = clean.replace(/^https?:\/\//i, '').replace(/^www\./i, ''), path = bare.search(/[/?#]/); raw.push({ kind: 'link', key: (path < 0 ? lower(bare) : lower(bare.slice(0, path)) + bare.slice(path)).replace(/\/$/, ''), text: clean, at, end }); }
    else if (form === 'phone') { const d = part.replace(/[^\d+]/g, ''); if (d.replace('+', '').length >= 7) add('phone', d); else add('number', '#' + d); }
    else if (form === 'iso' || form === 'dmy' || form === 'day') { const d = dates(part, form); if (d.length) add('date', '@' + d.join('|'), { dates: d }); else add('number', '#' + plain(part)); }
    else if (form === 'time') add('time', clock(part));
    else if (form === 'version' || form === 'order') add('number', '#' + plain(part));
    else { const { value, exact, unit } = number(part); add('number', numberKey(exact, unit), { value, exact, unit }); }
  }
  return ranges(words(raw), s);
}

/** Turns "twenty-five percent" into one number. A single "one" stays a word unless a unit follows it. */
function words(list: Token[]): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < list.length; ) {
    if (list[i]!.key === 'twice') { out.push({ ...list[i++]!, kind: 'number', key: numberKey(2, 'time'), value: 2, exact: '2', unit: 'time' }); continue; }
    let j = i, total = 0, now = 0, leaf = 0;
    for (; j < list.length && list[j]!.kind === 'word'; j++) {
      const w = list[j]!.key, one = ONES.indexOf(w), ten = TENS.indexOf(w), next = list[j + 1]?.key ?? '';
      if (one >= 0 && (now % 100 === 0 || (now % 10 === 0 && one < 10 && now % 100 >= 20))) { now += one; leaf++; }
      else if (ten >= 0 && now % 100 === 0) { now += (ten + 2) * 10; leaf++; }
      else if (leaf && w === 'hundred') now = (now || 1) * 100;
      else if (leaf && SCALE[w] && w.length > 2) { total += now * SCALE[w]!; now = 0; }
      else if (!(leaf && w === 'and' && now >= 100 && (ONES.includes(next) || TENS.includes(next)))) break;
    }
    const kind = new RegExp(`^(?:${KINDS})$`).test(list[j]?.key ?? '') && UNIT.has(list[j + 1]?.key ?? '') ? list[j]!.key + ' ' : '';
    const unit = list[j + (kind ? 1 : 0)], has = unit?.kind === 'word' && UNIT.has(unit.key) && unit.key.length > 1;
    if (leaf && (has || j - i > 1 || list[i]!.key !== 'one')) {
      const n = total + now, u = has ? kind + UNIT.get(unit.key)! : '', to = has ? j + (kind ? 2 : 1) : j;
      out.push({ kind: 'number', key: numberKey(n, u), text: list.slice(i, to).map((t) => t.text).join(' '), value: n, exact: String(n), unit: u, at: list[i]!.at, end: list[to - 1]!.end });
      i = to;
    } else out.push(list[i++]!);
  }
  return out;
}

/** In "3-5 days" and "3 to 5 days" both numbers are days. */
function ranges(list: Token[], s: string): Token[] {
  const out: Token[] = [];
  list.forEach((t, i) => {
    const word = list[i + 1]?.kind === 'word' && /^(?:to|and|or)$/.test(list[i + 1]!.key), next = list[i + (word ? 2 : 1)];
    const dash = !word && next && /^\s*-\s*$/.test(s.slice(t.end, next.at));
    if (t.kind === 'number' && t.unit === '' && next?.kind === 'number' && next.unit && (word || dash)) out.push({ ...t, unit: next.unit, key: numberKey(t.exact!, next.unit) });
    else out.push(t);
    if (t.kind === 'number' && dash && next.kind === 'number') out.push({ kind: 'word', key: 'to', text: '-', at: t.end, end: next.at });
  });
  return out;
}

const SMALL = new Set('a an the of to in on at for with by and or is are was were be been it its this that these those you your we our they their he she i my me us them there here as from than so do does did have has had will would can could should may might must not if what when where which who how why much many long about any some please whether'.split(' '));
const ODD: Record<string, string> = { paid: 'pay', sent: 'send', bought: 'buy', kept: 'keep', took: 'take', taken: 'take', gave: 'give', given: 'give', got: 'get', went: 'go', gone: 'go', made: 'make', sold: 'sell', lost: 'lose', broke: 'break', broken: 'break', fell: 'fall', fallen: 'fall', wrote: 'write', written: 'write', chose: 'choose', chosen: 'choose', began: 'begin', begun: 'begin', found: 'find', held: 'hold', left: 'leave', spoke: 'speak', spoken: 'speak', said: 'say', told: 'tell', came: 'come', brought: 'bring', stole: 'steal', stolen: 'steal', children: 'child', people: 'person' };

/** The word without its ending, only for searching: "returned" finds "returns". */
export function stem(word: string): string {
  if (ODD[word]) return ODD[word]!;
  if (word.length < 4 || !/^[a-z]+$/.test(word)) return word;
  let w = word.replace(/ies$/, 'y').replace(/(ss|x|ch|sh)es$/, '$1').replace(/([^su])s$/, '$1');
  const cut = /^(.*[aeiouy].*?)(?:ing|ed|ment|able|er)$/.exec(w);
  if (cut && cut[1]!.length >= 3) w = cut[1]!.replace(/([^aeioulsz])\1$/, '$1');
  return w.length > 4 ? w.replace(/(?:e|y)$/, '').replace(/ll$/, 'l') : w.replace(/e$/, '');
}

/** The words that carry meaning, for the search. */
export function terms(text: string): string[] {
  return tokens(text).filter((t) => t.kind !== 'mark' && !SMALL.has(t.key)).map((t) => (t.kind === 'word' ? stem(plain(t.key)) : t.kind === 'number' && t.value !== undefined ? '#' + t.value : t.key));
}

/** A short follow-up such as "and for Switzerland?" only makes sense with the question before it. "Is there wifi?" is whole. */
export function withBefore(before: string, now: string): string {
  const n = now.trim().split(/\s+/).length, whole = n === 3 && /^(?:is|are|was|were|do|does|did|can|could|may|must|shall|should|will|would|has|have|who|what|when|where|which|how)\b/i.test(now);
  const short = (n <= 3 && !whole && /\?\s*$/.test(now)) || /^(?:and|or|but|also|for|to|in|what about|how about)\b/i.test(now);
  return before && short ? `${before.split('\n').at(-1)}\n${now}` : now;
}
