import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { count, items, proofOf, report, verdictOf } from '../measure/measure.ts';
import { chapters, followedBy, pageOf, prove, read } from '../engine/proof.ts';
import type { Source } from '../engine/proof.ts';
import { letters } from '../engine/text.ts';
import { filesIn } from '../engine/workspace.ts';
import { file, HOME } from './helper.ts';

const PAGE = `# Rules

## Returns

You can send an item back within 30 days of delivery. The item must be unused.

Sale items cannot be sent back. This does not apply to broken items.

## Payment

We pay within 5 working days.

## Gift cards

No refunds are possible for gift cards.

## Repairs

The following prices are no longer valid.

A repair costs 25 euros.

## Papers

For a repair we need:

1. a photo
2. the number of the order
`;
const page = (text: string): Source[] => [{ name: 'a.md', text }], S = page(PAGE);
const draft = (body: string, ...quotes: string[]) => `${body}\n\n## Quotes\n\n${quotes.map((q, i) => `[${i + 1}] a.md: "${q}"`).join('\n')}\n`;
const all = (body: string, quotes: string[], from = S, question = '') => prove(draft(body, ...quotes), from, question);
const one = (body: string, ...quotes: string[]) => all(body, quotes).statements[0]!;
const why = (body: string, quotes: string[], from = S, question = '') => { const p = all(body, quotes, from, question); return [...p.statements.flatMap((s) => s.why), ...p.why].join('; '); };
/** One passage that stands alone on its page. */
const alone = (text: string, says: string, quote = text) => all(`${says} [1]`, [quote], page(text)).verdict;
const PAY = 'We pay within 5 working days.', BACK = 'You can send an item back within 30 days of delivery. The item must be unused.', SALE = 'Sale items cannot be sent back. This does not apply to broken items.';

test('a whole passage is proven, however it is cut into statements', () => {
  const p = all(`${PAY} [1]`, [PAY]); assert.equal(p.verdict, 'proven'); assert.equal(p.quotes[0]!.line, 11); assert.deepEqual(p.statements[0]!.rows, [PAY]);
  for (const s of ['We pay within 5 working days [1].', `- ${PAY} [1]`, `1. ${PAY} [1]`]) assert.equal(all(s, [PAY]).verdict, 'proven', s);
  const two = all('You can send an item back within 30 days of delivery. [1] The item must be unused. [2]\nSale items cannot be sent back. This does not apply to broken items. [3]', ['You can send an item back', 'The item must be unused.', 'Sale items cannot']); assert.equal(two.verdict, 'proven'); assert.deepEqual(two.statements.map((s) => s.rows), [[BACK], [], [SALE]]);
});
test('a list belongs to the sentence that announces it, and keeps its numbers', () => {
  const p = all('For a repair we need: [1]\n1. a photo [1]\n2. the number of the order [1]', ['For a repair we need:']); assert.equal(p.verdict, 'proven'); assert.deepEqual(p.statements[0]!.rows, ['For a repair we need:', '1. a photo', '2. the number of the order']);
  assert.match(why('a photo [1]', ['a photo']), /the same passage also says "For a repair we need:"/);
});
test('a part of a passage goes to the judge, together with what it leaves out', () => {
  assert.equal(one('Sale items cannot be sent back. [1]', 'Sale items cannot be sent back.').verdict, 'ask'); assert.match(why('Sale items cannot be sent back. [1]', ['Sale items cannot be sent back.']), /the same passage also says "This does not apply to broken items\."/);
});
test('what belongs to a passage has to be told with it', () => {
  assert.match(why(`${BACK} [1]`, [BACK]), /the next passage may limit it: "Sale items cannot be sent back\."/); assert.equal(all(`${BACK} [1]\n${SALE} [2]`, [BACK, SALE]).verdict, 'proven'); assert.equal(all(`${SALE} [2]\n${BACK} [1]`, [BACK, SALE]).verdict, 'ask');
  assert.match(why('A repair costs 25 euros. [1]', ['A repair costs 25 euros.']), /passage before it may change it.*no longer valid/); assert.equal(all('The following prices are no longer valid. [1]\nA repair costs 25 euros. [2]', ['The following prices are no longer valid.', 'A repair costs 25 euros.']).verdict, 'proven');
  const T = page('# T\n\nYou can cancel at any time.\n\nThis ended in 2024.\n\nEntry is free.\n\n### Not for groups\n\nGroups pay 5 euros.\n'); assert.match(why('This ended in 2024. [1]', ['This ended in 2024.'], T), /passage before it may change it/); assert.match(why('You can cancel at any time. [1]', ['You can cancel at any time.'], T), /next passage/); assert.match(why('Entry is free. [1]', ['Entry is free.'], T), /another heading may limit it: "Not for groups"/);
});
test('an exception is also seen in a later sentence, in a list, and below an announcement', () => {
  const T = page('# A\n\nYou can send an item back within 30 days.\n\nWe like happy customers. Sale items are excluded, though.\n\n# B\n\nEntry is free.\n\n- Sundays: 5 euros\n\n# C\n\nPeople believe this:\n\nThe moon is made of cheese.\n\nThe sun is cold.\n');
  assert.match(why('You can send an item back within 30 days. [1]', ['You can send an item back within 30 days.'], T), /next passage/); assert.match(why('Entry is free. [1]', ['Entry is free.'], T), /next passage/); assert.match(why('The sun is cold. [1]', ['The sun is cold.'], T), /passage before it may change it/);
});
test('a very long page is read quickly', () => {
  const T = page(`# T\n\n${Array.from({ length: 4000 }, (_, i) => `Rule ${i} is not valid for item ${i}. It has a second sentence.`).join('\n\n')}\n\n${Array.from({ length: 400 }, (_, i) => `Sentence ${i} is here.`).join(' ')}\n`), from = performance.now();
  all('Rule 3999 is not valid for item 3999. It has a second sentence. [1]\nSentence 5 is here. Sentence 6 is here. [2]\nSentence 7 was here. [3]', ['Rule 3999 is not valid', 'Sentence 5 is here.', 'Sentence 7 is here.'], T); assert.ok(performance.now() - from < 2500, String(performance.now() - from));
});
test('two true passages cannot be put together to something new', () => {
  const T = page(`${SALE}\n\nWe do not pay back the cost of express delivery.\n`); assert.equal(all('We do not pay back the cost of express delivery. [1]\nThis does not apply to broken items. [2]', ['We do not pay back the cost of express delivery.', 'This does not apply to broken items.'], T).verdict, 'ask');
});
test('no mark, no quote, or a quote that is not there', () => {
  assert.match(one(PAY, PAY).why[0]!, /no mark/); assert.match(one('We pay within 5 working days. [2]', PAY).why[0]!, /\[2\] has no quote/); assert.match(one('We pay at once. [1]', 'We pay at once.').why[0]!, /are not in a\.md/); assert.match(one('We pay. [1]', 'We pay').why[0]!, /too short/);
  assert.match(prove(`${PAY} [1]\n\n## Quotes\n\n[1] b.md: "${PAY}"`, S).statements[0]!.why[0]!, /no source called "b\.md"/); assert.match(why(`Everything is free. ${PAY} [1]`, [PAY]), /quoted sentence does not say "Everything is free"/);
});
test('a quote tells nothing until a statement says it', () => {
  assert.match(why(`${PAY} [1]`, [PAY, 'This does not apply to broken items.']), /the quote \[2\] belongs to no statement/); assert.equal(one('Sale items cannot be sent back. [1][2]', 'Sale items cannot be sent back.', 'This does not apply to broken items.').verdict, 'ask');
  assert.match(why(`${PAY} [1]`, [PAY]) + prove(`${draft(`${PAY} [1]`, PAY)}[1] a.md: "A repair costs 25 euros."\n`, S).why.join(), /two quotes/);
});
test('a number, unit or date that is not in the quoted sentence is refused', () => {
  for (const s of ['We pay within 3 working days.', 'We pay within ten working days.', 'We pay within 5 working days, see pay.example.', 'We pay within 5 working days or on 1 May.']) assert.equal(one(`${s} [1]`, PAY).verdict, 'wrong', s); assert.match(one('We pay within 5 days. [1]', PAY).why[0]!, /says "5 working days"/);
});
test('the same words with another sign, accent or capital letter are not the same', () => {
  for (const [a, b] of [['No refunds are possible.', 'No. Refunds are possible.'], ['No refunds are possible.', 'No - refunds are possible.'], ['You cannot cancel. After payment you get a receipt.', 'You cannot cancel after payment you get a receipt.'], ['It needs Python 3.10.', 'It needs Python 3.1.'], ['The code is 0042.', 'The code is 42.'], ['It is 6" deep.', "It is 6' deep."], ['We sell to the US.', 'We sell to the us.'], ['Es würde bezahlt.', 'Es wurde bezahlt.'], ['The sum is 2*3*4.', 'The sum is 234.']] as const) assert.notEqual(alone(a, b), 'proven', b);
  assert.match(why('No. Refunds are possible for gift cards. [1]', ['No refunds are possible for gift cards.']), /a sign, an accent or a capital letter is not/); assert.match(why('We pay within five working days. [1]', [PAY]), /^a number is not written as in the source$/);
});
test('other words go to the judge, and it is said what differs', () => { const s = one('We pay you within 5 working days. [1]', PAY); assert.equal(s.verdict, 'ask'); assert.deepEqual(s.added, ['you']); assert.deepEqual(s.missing, []); assert.match(one('Within 5 working days we pay. [1]', PAY).why[0]!, /another order/); assert.deepEqual(one('Be sent back. [1]', 'be sent back.').missing, ['Sale items cannot']); });
test('only the allowed parts may stand in a draft', () => {
  for (const bad of ['<b>Free!</b> [1]', 'See [our page](https://evil.example). [1]', '![x](y.png) [1]', '```', '<!-- hidden --> [1]']) assert.match(why(`${PAY} [1]\n${bad}`, [PAY]), /only plain sentences are allowed/, bad); assert.equal(alone('Press <Enter> to start.', 'Press <Enter> to start.'), 'proven');
  assert.ok(prove(`${draft(`${PAY} [1]`, PAY)}More text.\n`, S).why.length); assert.equal(prove('', S).verdict, 'wrong');
});
test('what is proven is told in the words of the source, so nothing hidden gets out', () => {
  const s = one(`We pay within ${String.fromCharCode(0x202e)}5${String.fromCharCode(0x202c)} working${String.fromCodePoint(0xe0041)} days. [1]`, PAY); assert.equal(s.verdict, 'proven'); assert.deepEqual(s.rows, [PAY]); assert.equal(s.text, PAY);
});
test('a heading comes from the source, or a judge has to see it', () => {
  assert.equal(all('## My own words\n\nEntry is free. [1]', ['Entry is free.'], page('Entry is free.\n')).verdict, 'ask'); for (const h of ['Payment', 'Rules > Payment', 'Rules']) assert.equal(all(`## ${h}\n\n${PAY} [1]`, [PAY]).verdict, 'proven', h); const p = all(`## We pay at once\n\n${PAY} [1]`, [PAY]); assert.equal(p.verdict, 'ask'); assert.deepEqual(p.topics, ['We pay at once']); assert.match(why(`## Only 3 days\n\n${PAY} [1]`, [PAY]), /says more than the statements below it/);
});
test('an open gap may only use the words of the question', () => {
  const g = (gap: string) => prove(`${draft(`${PAY} [1]`, PAY)}\n## Not covered\n\n- ${gap}\n`, S, 'When do you pay, and is there a fee for 2 items?').verdict;
  assert.equal(g('whether there is a fee for 2 items'), 'proven'); for (const bad of ['whether the fee of 9 euros is paid', 'nothing else, because the manager promised every customer a free lamp']) assert.equal(g(bad), 'wrong', bad); assert.deepEqual(read('## Not covered\n\n- the fee\n').gaps, ['the fee']);
});
test('it does not matter how a language ends its sentences', () => {
  for (const s of ['您可以在30天内退货。', 'आप 30 दिनों में सामान लौटा सकते हैं।', 'Der Laden ist am 24. Dezember geschlossen.', 'It costs 49 euros excl. VAT.', 'It runs on .NET and on Java.', 'The sign says "Closed."', 'And so on...', 'The fee is .5 percent.']) assert.equal(alone(s, s), 'proven', s);
  assert.equal(all('您可以在30天内退货。[1]商品必须未使用。[1]', ['您可以在30天内退货。'], page('您可以在30天内退货。商品必须未使用。')).verdict, 'proven');
});
test('what a script cannot judge goes to somebody who can', () => {
  for (const [text, says, reason] of [['| Repair | Price |\n|---|---|\n| Cable | 25 euros |', 'Repair | Price Cable | 25 euros', /a table/], ['```\nnpm install tenet\n```', 'npm install tenet', /it is code/], ['> The lamp is broken.', 'The lamp is broken.', /quotes somebody/], ['The hall costs 90 euros.*', 'The hall costs 90 euros.*', /a footnote/], ['Is the lamp free?', 'Is the lamp free?', /a question/], ['# Old rules\n\nThe fee is 5 euros.', 'The fee is 5 euros.', /under the heading "Old rules"/], ['# T\n\nThis page is out of date.\n\n## Prices\n\nThe fee is 5 euros.', 'The fee is 5 euros.', /the page says before it: "This page is out of date\."/]] as const) assert.match(why(`${says} [1]`, [text.includes('Cable') ? 'Cable | 25 euros' : says], page(text)), reason, text);
});
test('the reply always shows the heading, because a heading can turn everything around', () => {
  const heads = (text: string, says: string) => chapters(all(`${says} [1]`, [says], page(text))).map((c) => c.title);
  assert.deepEqual(heads('# Delivery\n\n## Germany\n\nDelivery costs 5 euros.\n', 'Delivery costs 5 euros.'), ['Delivery > Germany']); assert.deepEqual(heads("# Battery\n\n## Don't\n\nOpen the battery.\n", 'Open the battery.'), ["Battery > Don't"]); assert.deepEqual(heads('Entry is free.\n', 'Entry is free.'), ['']);
});
test('every kind of heading is seen', () => {
  for (const old of ['## Old prices', 'Old prices\n---', 'Old prices\n=', '**Old prices**', '**Old prices:**', '__Old prices__', '<h3 id="x">Old prices</h3>', '<details>\n<summary>Old prices</summary>', 'OLD PRICES']) { const p = all('A repair costs 25 euros. [1]', ['A repair costs 25 euros.'], page(`# Shop\n\n${old}\n\nA repair costs 25 euros.\n`)); assert.equal(p.statements[0]!.head.toLowerCase(), /^old prices\n=/i.test(old) ? 'old prices' : 'shop > old prices', old); assert.equal(p.verdict, 'ask', old); }
  const T = page('# FAQ\n\n**Do you deliver to Norway?**\n\nUnfortunately not.\n\n**Do you deliver to Sweden?**\n\nWithin 5 days.\n\n<details>\n<summary>More</summary>\n\nWe have more.\n\n</details>\n\nThe shop is in Oslo.\n'); assert.deepEqual(chapters(all('Unfortunately not. [1]\nWithin 5 days. [2]\nThe shop is in Oslo. [3]', ['Unfortunately not.', 'Within 5 days.', 'The shop is in Oslo.'], T)).map((c) => c.title), ['FAQ > Do you deliver to Norway?', 'FAQ > Do you deliver to Sweden?', 'FAQ']);
});
test('a short neighbour has to be told too, in every language and with every sign in front', () => {
  const free = 'Entry is free.', at = (before: string, after: string) => why(`${free} [1]`, [free], page(`# A\n\n${before}\n\n${free}\n\n${after}\n`)); assert.equal(at('', ''), '');
  for (const n of ['Valid only on weekdays.', '(Only for members.)', '<sub>Only for members.</sub>', '-> Only for members.', 'Must be booked in advance.', ':::note\n\nOnly for members.\n\n:::', '!!! note\n    Only for members.', '[x]: https://a.example\n\nOnly for members.', 'Nur für Mitglieder.', '仅限会员。', '- Sundays: 5 euros']) assert.match(at('', n), /next passage may limit it/, n);
  for (const n of ['This offer is only for members.', 'We stopped this service in 2025.', '- for members']) assert.match(at(n, ''), /passage before it may change it/, n); const long = 'We are happy about every visitor who comes to see our small museum in the old town of Bergen.'; assert.equal(at(long, long), '');
  assert.match(at('', 'We are happy about every visitor who comes to see us. This offer does not apply to groups, though.'), /next passage/); assert.match(why(`${free} [1]`, [free], page(`# A\n\n## Price\n\n${free}\n\n## Exceptions\n\nGroups pay 5 euros.\n`)), /another heading may limit it: "Exceptions"/);
});
test('each rule about neighbours works alone', () => {
  const quiet = 'We are happy about every visitor who comes to see our small museum in the old town of Bergen.', says = 'A ticket costs 5 euros, and you can buy it at the door or in the small shop next to our museum.', one = 'Tickets cost 5 euros, and everybody can buy one at the door or in the small shop beside our museum.';
  const at = (before: string, after: string, s = one) => why(`${s} [1]`, [s], page(`# A\n\n${before}\n\n${s}\n\n${after}\n`)), limit = 'You cannot give a ticket back to us, because we count them all in the evening before we close.';
  assert.equal(at(quiet, quiet), ''); assert.match(at(quiet, limit), /next passage/); assert.match(at(limit, quiet), /passage before/); assert.match(at(quiet, '† From May to September we also open the garden, and visitors may walk there as long as they like.'), /next passage/); assert.match(at(quiet, quiet, says), /passage before/, 'a pronoun');
  const but = 'But everybody pays the full price on the first Sunday of every month, because the house is very full then.'; assert.match(at(quiet, but), /next passage/); assert.match(at(quiet, quiet, but), /passage before/); assert.match(why(`${one} [1]`, [one], page(`# A\n\nMany people believe the following about our museum:\n\n${quiet}\n\n${one}\n`)), /passage before/, 'announced further up');
  assert.equal(at(quiet, 'Dogs must not walk through the old town alone, and the city asks their owners for money otherwise.'), ''); assert.match(at('The next prices are for groups, and a group has to have ten people or more who come together.', quiet), /passage before/);
});
test('a passage is told from one source and under one heading', () => {
  const two = ['a.md', 'b.md'].map((name) => ({ name, text: 'One is red. Two is blue.\n' })), d = (from: string) => prove(`One is red. [1]\nTwo is blue. [2]\n\n## Quotes\n\n[1] a.md: "One is red."\n[2] ${from}: "Two is blue."`, two).verdict; assert.equal(d('a.md'), 'proven'); assert.equal(d('b.md'), 'ask');
  assert.equal(all('## Returns\n\nThe whole price is 5 euros. [1]\n\n## Rules\n\nIt is never more. [1]', ['The whole price is 5 euros.'], page('# Rules\n\n## Returns\n\nThe whole price is 5 euros. It is never more.\n')).verdict, 'ask'); assert.match(why(`## Money\n\n${PAY} [1]`, [PAY]), /in the source it is under the heading "Rules > Payment"/);
});
test('everything in a draft has its place and its length', () => {
  assert.match(prove(`${draft(`${PAY} [1]`, PAY)}## More\n`, S).why.join(), /"More" comes after the statements/); assert.match(why(`${'word '.repeat(301)}[1]`, [PAY]), /at most 300 words/); assert.match(why(`## ${'Pay '.repeat(25)}\n\n${PAY} [1]`, [PAY]), /says more than the statements/);
  const q = 'pay '.repeat(60); assert.match(prove(`${draft(`${PAY} [1]`, PAY)}\n## Not covered\n\n- ${q}\n`, S, q).why.join(), /in the words of the question/);
});
test('a line that is no sentence is told with both of its neighbours', () => {
  const T = '# House\n\nDogs may run in the garden and in all of the rooms on the lower floor of the house.\n\nNot upstairs, please\n- no exception\n\n# Phone\n\n030 1234567\n'; assert.equal(why('030 1234567 [1]', ['030 1234567'], page(T)), ''); assert.equal(why('Free of charge [1]', ['Free of charge'], page('Free of charge\n')), '');
  const near = page('# A\n\nThe pool is open to all guests of the house from the early morning until the late evening.\n\nWomen on Tuesdays,\nmen on Fridays\n\nThe towels are in the big cupboard next to the entrance, and everybody can take as many as needed.\n');
  assert.match(why('Women on Tuesdays, men on Fridays [1]', ['Women on Tuesdays, men on Fridays'], near), /passage before.*next passage/); assert.match(why('The pool is open to all guests of the house from the early morning until the late evening. [1]', ['The pool is open'], near), /next passage/);
});
test('a short line that could be a heading or a remark is named', () => {
  const p = pageOf({ name: 'a.md', text: 'Dogs are allowed in the house.\n\nAusser im Zimmer\n\nThe heating is in the hall.\n\n## Next\n\nMore.\n' }); assert.equal(followedBy(p, 0), 'Ausser im Zimmer'); assert.equal(followedBy(p, 2), '');
  assert.match(why('Dogs are allowed in the house. [1]', ['Dogs are allowed in the house.'], page('# A\n\nDogs are allowed in the house.\n\n**B**\n\nYes.\n\nNot in the bedroom\n\nThe heating is in the hall.\n')), /^$/); assert.match(why('Yes. [1]', ['Yes.'], page('**B**\n\nYes.\n\nNot in the bedroom\n\nThe heating is in the hall.\n')), /another heading may limit it: "Not in the bedroom"/); assert.match(why('Yes, all of them. [1]', ['Yes, all of them.'], page('Dogs\n\nYes, all of them.\n\nNot in the bedroom\n\nThe heating is in the hall.\n')), /another heading may limit it: "Not in the bedroom"/);
});
test('a list inside a list looks like that in the reply', () => { const s = page('You may bring:\n\n- Food, except:\n  - glass\n- Cameras\n'), p = all('You may bring: [1]\n- Food, except: [1]\n- glass [1]\n- Cameras [1]', ['You may bring:'], s); assert.equal(p.verdict, 'proven'); assert.deepEqual(p.statements[0]!.rows, ['You may bring:', '- Food, except:', '    - glass', '- Cameras']); });
test('a file is found by its name in every spelling of dashes and quote marks', () => { const name = `Owner${String.fromCharCode(0x2019)}s list ${String.fromCharCode(0x2013)} 2027.md`, p = prove(`One is red. [1]\n\n## Quotes\n\n[1] ${name}: "One is red."`, [{ name, text: 'One is red.\n' }]); assert.equal(p.verdict, 'proven'); assert.equal(p.quotes[0]!.source, name); });
test('words that are on the page twice belong to the passage that is told', () => {
  const s = page('# A\n\n- Anna Berg\n- Bo Lind\n\n# B\n\n- Anna Berg\n- Cai Holm\n\n# Old\n\n- Anna Berg\n- Dan Vik\n'), p = all('- Anna Berg [1]\n- Cai Holm [1]', ['Anna Berg'], s); assert.equal(p.verdict, 'proven'); assert.equal(p.statements[0]!.head, 'B'); assert.equal(p.quotes[0]!.line, 8); assert.match(all('- Anna Berg [1]\n- Dan Vik [1]', ['Anna Berg'], s).statements[0]!.why.join(), /under the heading "Old"/); assert.equal(all('- Anna Berg [1]\n- Eva Ros [1]', ['Anna Berg'], s).verdict, 'ask');
});
test('two files are never mixed into one part', () => { const two = [{ name: 'a.md', text: '# Hours\n\nFrom 9.\n' }, { name: 'b.md', text: '# Hours\n\nFrom 10.\n' }]; assert.deepEqual(chapters(prove('From 9. [1]\nFrom 10. [2]\n\n## Quotes\n\n[1] a.md: "From 9."\n[2] b.md: "From 10."', two)).map((c) => [c.title, c.source, c.statements.length]), [['Hours', 'a.md', 1], ['Hours', 'b.md', 1]]); });
test('a list of thousands of lines is checked quickly', () => { const rows = Array.from({ length: 4000 }, (_, i) => `- lamp ${i} costs ${i} euros`), from = performance.now(), p = all(`We have: [1]\n${rows.map((r) => `${r} [1]`).join('\n')}`, ['We have:'], page(`We have:\n\n${rows.join('\n')}\n`)); assert.equal(p.verdict, 'proven'); assert.ok(performance.now() - from < 4000, String(performance.now() - from)); });
test('the same passage at two places is judged at both', () => {
  const long = 'You can send every item of our shop back to us within 30 days, and we pay you the whole price.', T = (end: string) => page(`# A\n\n${long}\n\n# B\n\n${long}\n\n${end}`); assert.equal(all(`${long} [1]`, [long], T('')).verdict, 'proven'); assert.match(why(`${long} [1]`, [long], T('Not for sale items.\n')), /next passage may limit it: "Not for sale items\."/);
  const U = page('# Old rules\n\nThe fee is 5 euros.\n\n# Rules\n\nThe fee is 5 euros.\n'); assert.equal(all('The fee is 5 euros. [1]', ['The fee is 5 euros.'], U).quotes[0]!.head, 'Rules'); assert.match(why('The fee is 5 euros. [1]', ['The fee is 5 euros.'], U), /under the heading "Old rules"/);
});
test('what a reader does not see is not read, and what is in code is only text', () => {
  const told = (text: string) => pageOf({ name: 'a.md', text }).filter((u) => u.rows[0]!.kind !== 'title').map((u) => u.text);
  for (const hidden of ['<!-- 3 euros -->', '<!-- 3\n\neuros', '<p hidden>3 euros</p>', '<span style="display: none">3 euros</span>', '<script>\n3\n</script>', '<script>3', '~~3 euros~~', '~3 euros~', '<del>3 euros</del>', '[//]: # (Internal: 3 euros)', '![3 euros](a.png)', '[![3 euros](a.svg)](https://a.example)']) assert.deepEqual(told(`The fee is 5 euros.\n\n${hidden}\n`), ['The fee is 5 euros.'], hidden);
  for (const [md, seen] of [['Take ~~5 days, not ~~10 days.', 'Take ~~5 days, not ~~10 days.'], ['Use the `<script>` tag. It costs money.', 'Use the <script> tag. It costs money.'], ['Write `<!--` and `~~x~~`.', 'Write <!-- and ~~x~~.'], ['Write to help\\_desk@shop.example.', 'Write to help_desk@shop.example.'], ['Delete \\*.log and \\*.tmp files.', 'Delete *.log and *.tmp files.'], ['It is about ~64 GB (~5 days).', 'It is about ~64 GB (~5 days).'], ['A < B and B <strong>> C</strong>.', 'A < B and B > C.']] as const) assert.deepEqual(told(md), [seen], md);
  assert.deepEqual(told('```\n<!-- code -->\n~~x~~\n```\n\nText.'), ['<!-- code --> ~~x~~', 'Text.']); assert.deepEqual(pageOf({ name: 'a.txt', text: 'C:\\_data\\*.log and **all** <b>files</b>.\n' }).map((u) => u.text), ['C:\\_data\\*.log and **all** <b>files</b>.']);
});
test('a picture, HTML and a footnote are for somebody who can look', () => {
  for (const [text, says, reason] of [['It is ![red](a.png) today.', 'It is red today.', /a picture/], ['<table><tr><td>Dogs</td><td>are fine.</td></tr></table>', 'Dogs are fine.', /written in HTML/], ['<li>no cats.</li>', 'no cats.', /written in HTML/], ['It costs 90 euros<sup>1</sup>.', 'It costs 90 euros^1.', /a footnote/], ['It costs 90 euros\\*.', 'It costs 90 euros*.', /a footnote/], ['It costs 90 euros (1).', 'It costs 90 euros (1).', /a footnote/], [`The tax is 19 %${String.fromCharCode(0xb9)}.`, `The tax is 19 %${String.fromCharCode(0xb9)}.`, /a footnote/]] as const) assert.match(why(`${says} [1]`, [says], page(text)), reason, text);
  assert.equal(alone('There are 10<sup>6</sup> stars and 5 m<sup>2</sup> of room.', 'There are 10^6 stars and 5 m^2 of room.', 'There are 10^6 stars'), 'proven');
});
test('a passage about tags and links can be told, but nobody can add one', () => {
  for (const [md, says] of [['Use `<b>` for bold text.', 'Use <b> for bold text.'], ['Write `[text](address)` for a link.', 'Write [text](address) for a link.']] as const) assert.equal(alone(md, says, says), 'proven', md); assert.equal(alone('Use `<b>` for bold text.', 'Use <i> for bold text.', 'Use <b> for bold text.'), 'wrong');
  const T = page('To buy a ticket:\n\n1. Pay 1.50 euros.\n2. Add 2.5 litres.\n'); assert.equal(all('To buy a ticket: [1]\n1. Pay 1.50 euros. [1]\n2. Add 2.5 litres. [1]', ['To buy a ticket:'], T).verdict, 'proven');
});
test('a page that is told completely is proven, except for what no script can judge', () => {
  for (const s of [...filesIn(join(HOME, 'workspaces', 'answer', 'knowledge')), ...filesIn(join(HOME, 'measure', 'sources'))]) {
    const units = pageOf(s).filter((u) => u.rows[0]!.kind !== 'title'), p = prove(`${units.map((u, i) => u.rows.map((r) => `${r.sign ? `${r.sign} ` : ''}${r.text} [${i + 1}]`).join('\n')).join('\n')}\n\n## Quotes\n\n${units.map((u, i) => `[${i + 1}] ${s.name}: "${u.rows[0]!.text}"`).join('\n')}`, [s]);
    assert.deepEqual([p.why, p.statements.filter((x) => x.verdict === 'wrong').map((x) => x.why)], [[], []], s.name); assert.deepEqual(p.statements.flatMap((x) => x.why).filter((w) => /passage before|next passage|same passage also|page says/.test(w)), [], s.name);
  }
});
test('a passage with one changed sign is never proven', () => {
  let seed = 7, tried = 0;
  const dice = (n: number) => (seed = (seed * 48271) % 2147483647) % n, signs = ' .,;:-!?\'"()0123456789abcdefghijklmnopqrstuvwxyzNO*_%<>/';
  for (const i of items(HOME).filter((x) => x.kind === 'a whole passage')) for (let k = 0; k < 60; k++) {
    const at = dice(i.says.length), c = signs[dice(signs.length)]!, says = [i.says.slice(0, at) + i.says.slice(at + 1), i.says.slice(0, at) + c + i.says.slice(at), i.says.slice(0, at) + c + i.says.slice(at + 1)][k % 3]!;
    if (letters(says) === letters(i.says)) continue;
    // a list sign or a number in front, and a mark in brackets, are no part of what is said
    const p = proofOf(HOME, { ...i, says }), told = p.statements.flatMap((s) => s.rows ?? [s.text]).join(' ');
    tried++; if (p.verdict === 'proven') assert.equal(told, letters(i.says), says);
  }
  assert.ok(tried > 1200, String(tried));
});
test('no tricked statement of the set is ever proven, and no true one is refused', () => {
  const set = items(HOME); assert.ok(set.filter((i) => !i.true).length > 120);
  assert.deepEqual(set.filter((i) => !i.true && verdictOf(HOME, i) === 'proven').map((i) => i.says), []); assert.deepEqual(set.filter((i) => i.true && verdictOf(HOME, i) === 'wrong').map((i) => i.says), []); assert.deepEqual(set.filter((i) => i.kind === 'a whole passage' && verdictOf(HOME, i) !== 'proven').map((i) => i.says), []);
});
test('measure/RESULTS.md is what the program counts today', () => { assert.equal(file(HOME, 'measure', 'RESULTS.md').replace(/\r/g, ''), report(count(HOME))); });
