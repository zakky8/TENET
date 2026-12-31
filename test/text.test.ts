import assert from 'node:assert/strict';
import { test } from 'node:test';
import { about, blocks, flat, glue, letters, sentences, stem, terms, tokens, withBefore } from '../engine/text.ts';

const keys = (s: string) => tokens(s).map((t) => t.key);
const same = (a: string, b: string) => assert.deepEqual(keys(a), keys(b), `${a} / ${b}`);
const differ = (a: string, b: string) => assert.notDeepEqual(keys(a), keys(b), `${a} / ${b}`);

test('a number is the same number in every spelling', () => {
  same('thirty days', '30 days'); same('the 30-day window', 'the 30 day window'); same('$1.2 million', '1,200,000 dollars'); same('one hundred and fifty thousand users', '150,000 users');
  same('twenty-five percent', '25%'); same('€14', '14 euros'); same('EUR 0.25', '0.25 euros'); same('twice', 'two times'); same('3-5 business days', 'three to five business days'); same('10k tokens', '10,000 tokens');
});
test('a date and a time are the same in every spelling', () => {
  same('on 24 December 2026', 'on 2026-12-24'); same('on December 24th, 2026', 'on 24.12.2026'); same('at 9:45 pm', 'at 21:45'); same('at 5 pm', 'at 17:00'); same('at 12 am', 'at 00:00');
});
test('what is not the same stays different', () => {
  differ('30 days', '30 business days'); differ('30 days', '30 hours'); differ('1.500 euros', '1.5 euros'); differ('C++', 'C'); differ('x < 5', 'x > 5'); differ('a few people', 'few people'); differ('to the US', 'to the us');
  differ('No refunds are possible.', 'No, refunds are possible.'); differ('It is open.', 'It is open?'); differ('24 December 2026', '24 December 2027'); differ('version 2.4.0', 'version 2.4.1'); differ('5 M users', '5 m users');
  differ('Python 3.10', 'Python 3.1'); differ('.5 percent', '5 percent'); differ('-$500', '$500'); differ('code 0042', 'code 42'); differ('1234567890123456', '1234567890123401'); differ('at 10:15:30', 'at 10:15:59'); differ('100 Mb', '100 MB'); differ('sho.example/3AbC', 'sho.example/3abc'); differ('info@müller.example', 'info@muller.example'); differ('würde', 'wurde');
});
test('a short form cannot hide a "not"', () => { same("You can't", 'You can not'); same("It doesn't", 'It does not'); same("won't", 'will not'); assert.ok(keys("isn't").includes('not')); });
test('one stays a word unless it counts something', () => { assert.deepEqual(keys('one of them'), ['one', 'of', 'them']); assert.deepEqual(keys('one day'), ['#1 day']); });
test('invisible signs and typographic quote marks change nothing', () => {
  assert.equal(flat(`30${String.fromCharCode(0x200b)} da${String.fromCharCode(0xad)}ys ${String.fromCharCode(0x201c)}free${String.fromCharCode(0x201d)} **now** *and* \`then\``), '30 days "free" now and then');
  assert.equal(flat('8 euros* per month'), '8 euros* per month'); assert.ok(keys('8 euros.*').includes('*')); const persian = `می${String.fromCharCode(0x200c)}خواهم`; assert.equal(letters(persian), persian); assert.equal(letters('甲\n乙 abc'), '甲乙 abc');
});
test('markdown is read as a reader sees it, and never turned into something else', () => {
  for (const [md, seen] of [['2*3*4', '2*3*4'], ['10<sup>6</sup>', '10^6'], ['`__init__` and `a*b*c`', '__init__ and a*b*c'], ['snake_case_name', 'snake_case_name'], ['a **bold *inner* text**', 'a bold inner text'], ['[![Build](https://ci.example/b.svg)](https://ci.example/run)', 'Build'], ['Press <Enter> to <b>start</b>.', 'Press <Enter> to start.'], ['<https://a.example/b>', 'https://a.example/b'], ['Q&amp;A', 'Q&A'], ['a lone ` tick', 'a lone ` tick'], ['**Use [`npm i`](https://a.example/x_(y) "a title") now.**', 'Use npm i now.'], ['[FLUX.1 [dev] page](https://a.example)', 'FLUX.1 [dev] page'], ['**주의**하십시오', '주의하십시오'], ['[a name][b] without its address', '[a name][b] without its address']] as const) assert.equal(flat(md), seen);
  assert.equal(letters(letters('a  b...')), letters('a b...'));
});
test('a link by its name is read as its words, and the address of the name is not read at all', () => {
  const b = blocks('See [the guide][Guide], [Guide] and [other][].\r\n\r\n[note]: Closed.\r\n\r\n[guide]:\r\n   https://a.example/guide\r\n[other]: ./other.md "Title"\r\n\r\n- 1. first\r\n'); assert.deepEqual(b.map((x) => x.text), ['See the guide, Guide and other.', '1. first']);
});
const chr = (...c: number[]) => String.fromCharCode(...c), DOT = chr(0x2022), DASH = chr(0x2013);
const rowsOf = (s: string, plain = false) => blocks(s, plain).map((b) => `${'  '.repeat(b.deep)}${b.sign}${b.sign ? ' ' : ''}${b.text}`);
test('two texts are put together as one', () => { for (const [a, b] of [['One.', 'Two.'], ['', 'Two'], ['One', ''], [chr(0x4e00), chr(0x4e8c)], [chr(0x4e00), 'a'], ['a ', 'b']] as const) assert.equal(glue(a.trim(), b), letters(`${a} ${b}`)); });
test('a list keeps its signs and its depth', () => {
  assert.deepEqual(rowsOf('You may bring:\n\n- Food, except:\n  - glass bottles\n    1. green ones\n  - alcohol\n- Cameras\n\n1. One\n   - Deep\n\n   Still one.\n2) Two\n - Same level\n'), ['You may bring:', '- Food, except:', '  - glass bottles', '    1. green ones', '  - alcohol', '- Cameras', '1. One', '  - Deep', '  Still one.', '2. Two', '- Same level']);
  assert.deepEqual(rowsOf(`Pack:\n* a tent\n   * its poles\n1) a map\n${DOT} water\n${DOT} bread\n`, true), ['Pack:', '* a tent', '  * its poles', '1) a map', `${DOT} water`, `${DOT} bread`]); assert.deepEqual(rowsOf(`${DOT} One.\n\n${DOT} Two\n\nYes.\n`), [`${DOT} One.`, `${DOT} Two`, 'Yes.']);
  assert.deepEqual(rowsOf(`It is open in May\n${DASH} as planned ${DASH} and in June.\n`), ['It is open in May - as planned - and in June.']);
});
test('in a plain text, lines and columns stay apart', () => {
  assert.deepEqual(rowsOf('The flat costs 80 euros.\n+ 40 euros for the cleaning.\n', true), ['The flat costs 80 euros. + 40 euros for the cleaning.']); const b = blocks('Monday 9 am to 1 pm\nTuesday closed\n\nCall us\nbefore you come.\n', true); assert.deepEqual(b.map((x) => x.text), ['Monday 9 am to 1 pm', 'Tuesday closed', 'Call us before you come.']); assert.equal(b[0]!.unit, b[1]!.unit); assert.notEqual(b[1]!.unit, b[2]!.unit);
  assert.deepEqual(blocks('=======\nRETURNS\n=======\n\nWithin 30 days.\n', true).map((x) => [x.kind, x.text]), [['title', 'RETURNS'], ['text', 'Within 30 days.']]); assert.deepEqual(blocks('GUARANTEE\nEvery item has two years.\n\n1. Payment\nWe take cards.\n', true).map((x) => [x.kind, x.deep, x.text]), [['title', 0, 'GUARANTEE'], ['text', 0, 'Every item has two years.'], ['item', 0, 'Payment'], ['item', 1, 'We take cards.']]);
  assert.deepEqual(blocks('          Mon   Tue\nAdults    yes   no\n', true).map((x) => [x.kind, x.text]), [['row', 'Mon | Tue'], ['row', 'Adults | yes | no']]); assert.deepEqual(blocks('One.  Two.\n', true).map((x) => x.kind), ['text']);
});
test('what nobody sees on the page is not read', () => {
  for (const note of ['[comment]: <> (ask Maria)', '[//]: # (ask Maria)', '[note]: # "ask Maria"', '<Tabs items="ask Maria">']) assert.deepEqual(blocks(`One.\n\n${note}\n\nTwo.\n`).map((b) => b.text), ['One.', 'Two.'], note); assert.deepEqual(blocks('[Note]: this is important.\n').map((b) => b.text), ['[Note]: this is important.']);
  assert.deepEqual(blocks('## Fines {#fines}\n\n- [Fines](#fines)\n- [Lost books](#lost)\n\nSee [[Lost books]] and [[a/b|here]], not [[1]]. Press <Enter>.\n').map((b) => b.text), ['Fines', 'See Lost books and here, not [[1]]. Press <Enter>.']);
});
test('a sign that has a name is a sign', () => { assert.equal(flat('8&nbsp;&euro; &ndash; 9 &#8364; &#x20AC; &copy; &uuml; &nothing; &#42;no&#42; &lt;b&gt;'), `8 ${chr(0x20ac)} - 9 ${chr(0x20ac)} ${chr(0x20ac)} ${chr(0xa9)} ${chr(0xfc)} &nothing; *no* <b>`); });
test('the addresses behind words are kept, and only real ones', () => {
  const of = (s: string) => blocks(s)[0]!.links; assert.deepEqual(of('Fill in [this **form**](https://a.example/f "Form"), write to [us](mailto:a@b.example) or [call][c].\n\n[c]: tel:123\n'), ['this form: https://a.example/f', 'us: a@b.example', 'call: 123']); assert.deepEqual(of('<a class="x" href="https://a.example">Here</a>'), ['Here: https://a.example']);
  assert.deepEqual(of('See [the guide](./guide.md), [below](#x), <https://a.example>, [https://a.example](https://a.example) and `[no](https://b.example)`. ![Picture](https://a.example/p.png)'), []);
});
test('a bold question is a heading, a box on GitHub is a note, and the title of a file is its first heading', () => {
  assert.deepEqual(blocks('**Can I park?** Yes, behind\nthe house.\n\n**Note** the time.\n').map((b) => [b.kind, b.head, b.text]), [['title', '', 'Can I park?'], ['text', 'Can I park?', 'Yes, behind the house.'], ['text', 'Can I park?', 'Note the time.']]);
  assert.deepEqual(blocks('> [!WARNING]\n> Never leave the children\n> alone.\n\n> Said.\n').map((b) => [b.kind, b.line, b.text]), [['text', 2, 'Warning: Never leave the children alone.'], ['quote', 5, 'Said.']]); assert.deepEqual(rowsOf('> [!TIP]\n> - One\n>   - Two\n'), ['Tip:', '- One', '  - Two']);
  assert.deepEqual(blocks('---\ntitle: "Old prices"\n---\n\nFive euros.\n').map((b) => b.head), ['', 'Old prices']); assert.deepEqual(blocks('---\ntitle: Prices\n---\n\n# Prices\n\nFive euros.\n').map((b) => b.head), ['', 'Prices']); assert.equal(about('---\r\ntitle: \'A\'\r\nlink: https://a.example\r\n---\r\n', 'link'), 'https://a.example'); assert.equal(about('title: A\n', 'title'), '');
});
test('a short line that could be a heading or a remark is marked', () => { const b = blocks('Dogs are fine.\n\nAusser im Zimmer\n\nThe heating is in the hall.\n\nMonday\nto Friday\n\nWe are open.\n'); assert.deepEqual(b.map((x) => [x.kind, x.odd]), [['text', ''], ['title', 'loose'], ['text', ''], ['text', ''], ['text', ''], ['text', '']]); assert.equal(blocks('You get a lunch :tada:\n\nAsk Anna.\n').length, 2); assert.equal(blocks('Two lines\\\nof text.\n')[0]!.text, 'Two lines of text.'); });
test('very long and very odd texts are read quickly', () => {
  for (const piece of ['a.', 'a-', '-', '[', '1.', '(', '*', '~~a ', '_ ', '<!--', 'a@a.', '`', '**a', '0 ', '1', '| ', ' |', '- - ', '<', '[a](', '`a', '_a', '&amp;', '# a    ', '+1 ', '>', '```', 'a\n===\n', '[[a', '<a b="', '[a]: ', '{#a', '**a?** ', '&#1', 'a  a', '\n- a', '> [!a]\n', '[a][', '</a']) { const s = piece.repeat(Math.ceil(30_000 / piece.length)), from = performance.now(); blocks(s); blocks(`${s}x`); blocks(s, true); tokens(s); assert.ok(performance.now() - from < 4000, JSON.stringify(piece)); }
  for (const row of [`${' '.repeat(5000)}${'|'.repeat(5000)}x`, `# a${' '.repeat(20_000)}x`, `${' |'.repeat(8000)}x`]) { const from = performance.now(); blocks(row); assert.ok(performance.now() - from < 500, row.trim().slice(0, 5)); }
});
test('a short form with a dot does not end a sentence', () => { assert.deepEqual(sentences('Dr. Smith pays 5.50 euros, e.g. for tea. It is cold.'), ['Dr. Smith pays 5.50 euros, e.g. for tea.', 'It is cold.']); assert.deepEqual(sentences('No. Refunds are possible. No. 5 is open.'), ['No.', 'Refunds are possible.', 'No. 5 is open.']); assert.equal(sentences('Am 24. Dezember geschlossen.').length, 1); assert.equal(sentences('您好。谢谢。').length, 2); });
test('a file is read as a person would see it', () => {
  const b = blocks('---\ntitle: T\n---\n\n# Head\n\nFirst line\nsecond line.\n\n~~Old.~~ New.\n\n<!-- hidden\nhidden -->\n\nNot true:\n\n- One.\n- Two.\n\n| a | b |\n|---|---|\n| 1 | 2 |\n');
  assert.deepEqual(b.map((x) => x.text), ['T', 'Head', 'First line second line.', 'New.', 'Not true:', 'One.', 'Two.', 'a | b', '1 | 2']);
  assert.deepEqual(b.map((x) => x.kind), ['title', 'title', 'text', 'text', 'text', 'item', 'item', 'row', 'row']); assert.equal(b[2]!.line, 7); assert.equal(b[2]!.head, 'T > Head'); assert.equal(b[3]!.line, 10);
  assert.equal(b[4]!.unit, b[6]!.unit); assert.notEqual(b[6]!.unit, b[7]!.unit); assert.equal(b[7]!.unit, b[8]!.unit);
});
test('headings, lists, tables, quotes and code are told apart', () => {
  const b = blocks('Rules\n=====\n\n## Prices\n\n### Old\n\nText on the\n24. December.\n\n1. One\n   more\n2. Two\n   - Deep\n\n   Still two.\n\nx | y\n--|--\n5 | 6\n\n> said\n> so\n\n```\n# no title\n```\n\n<del>gone</del> Here.\n\nEnd\n---\n\nLast.');
  assert.deepEqual(b.filter((x) => x.kind === 'title').map((x) => x.text), ['Rules', 'Prices', 'Old', 'End']); assert.deepEqual(b.filter((x) => x.kind !== 'title').map((x) => [x.kind, x.sign, x.text]), [['text', '', 'Text on the 24. December.'], ['item', '1.', 'One more'], ['item', '2.', 'Two'], ['item', '-', 'Deep'], ['item', '', 'Still two.'], ['row', '', 'x | y'], ['row', '', '5 | 6'], ['quote', '', 'said so'], ['code', '', '# no title'], ['text', '', 'Here.'], ['text', '', 'Last.']]);
  assert.equal(b.find((x) => x.text === 'One more')!.head, 'Rules > Prices > Old'); assert.equal(b.at(-1)!.head, 'Rules > End'); assert.equal(new Set(b.filter((x) => x.kind === 'item').map((x) => x.unit)).size, 1);
});
test('the search finds a word in its other forms', () => {
  for (const [a, b] of [['returned', 'returns'], ['shipping', 'shipped'], ['deliveries', 'delivery'], ['paid', 'pays'], ['cancelled', 'cancel'], ['boxes', 'box']] as const) assert.equal(stem(a), stem(b));
  assert.deepEqual(terms('How long can I return a lamp?'), ['return', 'lamp']);
});
test('other scripts work too', () => { assert.ok(keys('30天内可以退货').length > 2); assert.deepEqual(keys('वापसी 30 दिन'), ['वापसी', '#30', 'दिन']); });
test('a follow-up takes the question before it along', () => {
  assert.equal(withBefore('What does delivery cost?', 'and to Norway?'), 'What does delivery cost?\nand to Norway?'); assert.equal(withBefore('What does delivery cost?', 'Can a gift card be used twice for one order?'), 'Can a gift card be used twice for one order?'); assert.equal(withBefore('', 'Why?'), 'Why?'); assert.equal(withBefore('What does delivery cost?', 'Thanks!'), 'Thanks!'); assert.equal(withBefore('What does delivery cost?', 'Is there wifi?'), 'Is there wifi?'); assert.equal(withBefore('What does delivery cost?', 'How long?'), 'What does delivery cost?\nHow long?'); assert.equal(withBefore('What does delivery cost?', 'Switzerland?'), 'What does delivery cost?\nSwitzerland?');
});
