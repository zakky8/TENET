import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prove } from '../engine/proof.ts';
import { answers, leftOut, pieces, quoteDraft, readEvidence, search, writeEvidence } from '../engine/search.ts';

const page = (text: string, name = 'a.md') => [{ name, text }];
const told = (text: string, q: string) => { const s = page(text), p = prove(quoteDraft(q, readEvidence(writeEvidence(search(q, s)))), s, q); return { verdict: p.verdict, rows: p.statements.flatMap((x) => x.rows ?? [x.text]), why: [...p.statements.flatMap((x) => x.why), ...p.why] }; };
const filler = (n: number) => Array.from({ length: n }, (_, i) => `Room number ${i + 10} has a window to the north and a very old wooden door that came here from another house.`).join('\n\n');

test('a short part of a page is told whole', () => { assert.deepEqual(told('# Lamp\n\nThe lamp costs 49 euros and comes with a cable that is long enough for every room of the house.\n\nWe build it in our own workshop in the old harbour, where you can also see how we do it.\n', 'What does the lamp cost?').rows.length, 2); });
test('of a long part only what belongs to the question is told, with its neighbours', () => {
  const t = told(`# House\n\n${filler(9)}\n\nThe garden is open to all guests from May to September, and children can play there with the ball.\n\nNo dogs, please.\n\n${filler(9)}\n`, 'When is the garden open?'); assert.equal(t.verdict, 'proven'); assert.deepEqual(t.rows, ['The garden is open to all guests from May to September, and children can play there with the ball.', 'No dogs, please.']);
});
test('what goes back to the passage before is told with it, and a long part is never called whole', () => {
  const T = `# House\n\n${filler(9)}\n\nThe garden is open to all guests from May to September, and children can play there with the ball.\n\nHowever, a swimming pool is not part of this house, and the next one is a few kilometres away in the town.\n\n${filler(9)}\n`, t = told(T, 'Is there a swimming pool?'); assert.equal(t.verdict, 'proven'); assert.equal(t.rows.length, 2); assert.match(t.rows[0]!, /^The garden/);
  assert.ok(pieces(page(T)[0]!).length > 1); assert.ok(pieces(page(T)[0]!).every((p) => !p.whole)); assert.deepEqual(pieces(page('# A\n\nOne is red.\n\n# B\n\nTwo is blue.\n')[0]!).map((p) => p.whole), [true, true]);
});
test('never more than ten passages, and nothing with a sign that looks like a mark', () => {
  assert.ok(told(`# Garden\n\n${Array.from({ length: 60 }, (_, i) => `No garden for ${i}.`).join('\n\n')}\n`, 'garden').rows.length <= 10); assert.equal(told(`# Garden\n\n${Array.from({ length: 30 }, (_, i) => `No garden for ${i}.`).join('\n\n')}\n`, 'garden').rows.length, 30, 'a short part is told whole'); const t = told('# Garden\n\nThe garden is open, as [3] says.\n', 'Is the garden open?'); assert.equal(t.verdict, 'ask'); assert.deepEqual(t.rows, []);
});
test('what was asked for is told, however many short passages stand around it', () => {
  const faq = (n: number) => `# FAQ\n\n${Array.from({ length: n }, (_, i) => `Rule ${i} is about boats.`).join('\n\n')}\n\nThe parking is at the station.\n`; for (const n of [12, 60]) assert.ok(told(faq(n), 'Where is the parking?').rows.includes('The parking is at the station.'), String(n));
});
test('a passage that a draft cannot carry is not used, and every list can be carried', () => {
  assert.deepEqual(told('# Lamp\n\nThe lamp is number #1.\n\nThe lamp \\# is green.\n', 'lamp').verdict, 'proven'); const t = told('Lamps:\n\n\\# lamp and\nmore.\n\nThe lamp is green.\n', 'What is green about the lamp?'); assert.equal(t.verdict, 'ask'); assert.ok(!t.rows.some((r) => r.startsWith('#')));
  assert.deepEqual(told('Write `<b>` or `[text](address)` for a lamp.\n', 'lamp').rows, ['Write <b> or [text](address) for a lamp.']);
  assert.deepEqual(told('# Steps\n\n1. Open the lamp.\n2. Put the bulb in.\n   - the old one goes out first\n', 'How do I open the lamp?'), { verdict: 'proven', rows: ['1. Open the lamp.', '2. Put the bulb in.', '    - the old one goes out first'], why: [] });
});
test('a word also finds its relatives, and small words of other languages count for nothing', () => {
  const finds = (q: string, text: string) => search(q, page(`${text}\n`)).length > 0; for (const [q, text] of [['How do I install it?', 'The installation takes a minute.'], ['Can I cancel?', 'A cancellation is free.'], ['When can I arrive?', 'Arrival is from 3 pm.'], ['How do I register?', 'The registration is at the desk.'], ['Do you deliver?', 'Delivery is free.'], ['Darf ich meinen Hund mitbringen?', 'Hunde bleiben draussen.'], ['Puis-je annuler ma commande ?', 'Une commande coute 5 euros.']] as const) assert.ok(finds(q, text), q);
  for (const [q, text] of [['Wo ist der Bahnhof?', 'Der Laden ist der beste, und er ist offen.'], ['What does a costume need?', 'The entry costs 5 euros.'], ['Quelle est la capitale de la France ?', 'La porte de la maison est la premiere.']] as const) assert.ok(!finds(q, text), q);
  const han = (...c: number[]) => String.fromCharCode(...c), pet = han(0x5ba0, 0x7269); assert.ok(finds(`${han(0x53ef, 0x4ee5, 0x5e26)}${pet}${han(0x5417)}?`, `${han(0x8bf7, 0x52ff, 0x643a, 0x5e26)}${pet}${han(0x5165, 0x9986, 0x3002)}`));
});
test('a short line behind a passage goes along with it', () => { const found = search('Are dogs allowed?', page('Dogs are allowed in the house.\n\nAusser im Zimmer\n\nThe heating is in the hall.\n')); assert.equal(found[0]!.then, 'Ausser im Zimmer'); assert.match(writeEvidence(found), /^Line 1, followed by "Ausser im Zimmer":$/m); assert.equal(readEvidence(writeEvidence(found))[0]!.then, 'Ausser im Zimmer'); });
test('the evidence keeps every kind of passage apart', () => {
  const s = page('# A\n\nWe need:\n\n1. a lamp\n   - its cable\n\n     text: a lamp\n2. a cable\n\n| lamp | 5 |\n|---|---|\n\n> a lamp, he said\n\n```\nlamp --on\n```\n\n24. December is a day for a lamp.\n\ncode: lamp.\n'), found = search('lamp', s), again = readEvidence(writeEvidence(found));
  assert.deepEqual(again.flatMap((p) => p.page.flatMap((u) => u.rows.map((r) => [r.kind, r.sign, r.deep, r.text]))), found.flatMap((p) => p.page.flatMap((u) => u.rows.map((r) => [r.kind, r.sign, r.deep, r.text])))); assert.deepEqual(again.map((p) => [p.line, p.head, p.whole, p.page.length]), found.map((p) => [p.line, p.head, p.whole, p.page.length]));
});
test('a limit that no statement tells is found, also when it is only quoted', () => {
  const s = page('# Returns\n\nItems can be sent back.\n\nSale items cannot be sent back.\n'), found = search('Can I send items back?', s), left = (said: { text: string; quoted: string }[]) => leftOut('Can I send items back?', found, said).map((x) => x.text);
  assert.deepEqual(left([{ text: 'Items can be sent back.', quoted: 'Items can be sent back. Sale items cannot be sent back.' }]), ['Sale items cannot be sent back.']); assert.deepEqual(left([{ text: 'Sale items cannot be sent back.', quoted: '' }]), []); assert.deepEqual(left([{ text: 'You cannot send sale items back.', quoted: 'Sale items cannot be sent back.' }]), []);
});
test('an open point that a source answers is seen, also when it is one word', () => { const s = page('# Fees\n\nThe fee is 5 euros.\n\n# Hall\n\nThe hall is open.\n'); assert.equal(answers('what the fee is', s)?.text, 'The fee is 5 euros.'); assert.equal(answers('whether dogs are fine', s), null); });
test('a big source is searched quickly', () => { const s = page(Array.from({ length: 6000 }, (_, i) => `Rule ${i} is not valid for item ${i}. It costs ${i} euros and has a colour of its own.`).join('\n\n')), from = performance.now(); assert.ok(search('What does item 77 cost?', s).length); assert.ok(performance.now() - from < 6000, String(performance.now() - from)); });
