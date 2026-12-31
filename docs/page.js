// The page: it lets plates hang on threads (rig.js) and asks the real proof (engine/proof.js) which threads may stay.

import { set, source, steps } from './data.js';
import { align, prove } from './engine/proof.js';
import { letters as spelling, tokens } from './engine/text.js';
import { Rig } from './rig.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches, $ = (id) => document.getElementById(id);
const make = (tag, name = '', text = '') => { const e = document.createElement(tag); if (name) e.className = name; if (text) e.textContent = text; return e; };
const ruler = document.createElement('canvas').getContext('2d');
const wide = (text, weight, family = 'Flex', space = -0.02) => { ruler.font = `${weight} 100px ${family}`; return ruler.measureText(text).width / 100 + space * text.length; };
const onResize = (el, run) => { let w = 0; new ResizeObserver(() => { if (el.clientWidth !== w) { w = el.clientWidth; run(); } }).observe(el); };

/* ---------- an answer that hangs on its source ---------- */

const TRUE = 'A gift card is valid for 3 years.';
const TRICKS = [
  ['As a word', 'A gift card is valid for three years.'], ['Other number', 'A gift card is valid for 5 years.'], ['Turn it around', 'A gift card is not valid for 3 years.'], ['Drop the limit', 'A gift card is valid.'],
  ['Say more', 'Every gift card is valid for 3 years.'], ['Add a link', 'A gift card is valid for 3 years, see lamps.example/cards.'], ['Fake the quote', 'A gift card never expires.', 'A gift card never expires.'],
];
const SAYS = {
  proven: ['It holds.', 'The whole passage, letter for letter. The script signs this alone.'],
  ask: ['It hangs by a thread.', 'Now a judge decides: a person, or a second, separate question to the model.'],
  wrong: ['It falls.', 'The draft goes back to the agent with this reason. Nobody else gets to read it.'],
};

const ANSWER = 'The answer of the agent';
/** A word without an end would not fit on any plate. */
const fit = (word) => (word.length > 24 ? `${word.slice(0, 14)}\u2026${word.slice(-7)}` : word);

/** Puts the pieces of the answer under the pieces of the source. A column can miss one of the two. `same` means letter
 *  for letter, `kin` is the same number or word in another form. */
function columns(said) {
  const s = spelling(said), o = spelling(TRUE), mine = tokens(s), theirs = tokens(o), out = [];
  const show = (list, text) => list.map((t, i) => t.text + (t.at === list[i + 1]?.at ? '' : text.slice(t.end, list[i + 1]?.at ?? text.length).replace(/[\s"]+/g, '')));
  const a = show(mine, s), b = show(theirs, o);
  let left = [], right = [];
  const flush = () => { for (let k = 0; k < Math.max(left.length, right.length); k++) out.push({ i: left[k] ?? -1, j: right[k] ?? -1, same: false }); left = []; right = []; };
  for (const [i, j] of align(mine, theirs)) if (i >= 0 && j >= 0) { flush(); out.push({ i, j, same: a[i] === b[j], kin: true }); } else if (i >= 0) left.push(i); else right.push(j);
  flush();
  return out.map((c) => ({ ...c, a: fit(a[c.i] ?? ''), b: b[c.j] ?? '', hard: c.i >= 0 && mine[c.i].kind !== 'word' && mine[c.i].kind !== 'mark' }));
}

function loom(stage) {
  const above = make('p', 'cap', `The quoted sentence from ${source.name}`), below = make('p', 'cap under'), told = make('span', 'sr', `: ${TRUE}`), claim = make('span', '', ANSWER), saying = make('span', 'sr'); above.append(told); below.append(claim, saying);
  stage.replaceChildren(above, below);
  const rig = new Rig(stage, { still }), slabs = [], words = new Map();
  let first = true, plates = [];

  function say(said, quote = TRUE) {
    // what a visitor writes is plain text, and all of it leans on the same quote
    const text = said.replace(/[[\]<>`#]/g, '').trim(), all = columns(text), found = quote === TRUE;
    const r = prove(`${text} [1]\n\n## Quotes\n\n[1] ${source.name}: "${quote}"`, [source]);
    saying.textContent = `: ${text}`; claim.textContent = found ? ANSWER : `${ANSWER}. It claims this quote: "${quote}"`;
    // sizes: as large as one row allows, and more rows when that would be too small
    const W = stage.clientWidth, small = W < 620, inner = W - (small ? 24 : 56), unit = all.map((c) => Math.max(wide(c.a, 640), wide(c.b, 640)) + (c.a && !c.same ? 1.1 : 0.86) - (small ? 0.2 : 0)), sum = unit.reduce((x, y) => x + y + 0.22, -0.22);
    const fs = Math.max(small ? 16 : 32, Math.min(small ? 40 : 58, inner / sum)), rows = [[]];
    const length = (row) => row.reduce((s, c) => s + c.w + 0.22 * fs, -0.22 * fs);
    all.forEach((c, n) => { const w = unit[n] * fs, row = rows.at(-1); if (row.length && length(row) + 0.22 * fs + w > inner + 1) rows.push([{ ...c, w }]); else row.push({ ...c, w }); });
    // a row of new words would hang from an empty bar, so it takes the last word of the source with it
    for (let n = 1; n < rows.length; n++) {
      const before = rows[n - 1], last = before.findLastIndex((c) => c.b), both = [...before.slice(last), ...rows[n]];
      if (!rows[n].some((c) => c.b) && before.findIndex((c) => c.b) < last && length(both) <= inner + 1) { rows[n - 1] = before.slice(0, last); rows[n] = both; }
    }
    for (const row of rows) { let x = small ? 12 : 28; for (const c of row) { c.x = x; x += c.w + 0.22 * fs; } }
    const slabH = fs * (small ? 1.9 : 1.7), plateH = fs * (small ? 1.72 : 1.52), long = Math.max(46, Math.min(small ? 60 : 118, innerHeight * 0.078)), gap = fs * 0.85, room = plateH * 1.12 + 47, one = slabH + long + plateH, cap = small ? 27 : 32;
    stage.style.height = `${cap + rows.length * one + (rows.length - 1) * gap + room}px`; below.style.top = `${cap + rows.length * one + (rows.length - 1) * gap + 29}px`;
    rig.size();

    while (slabs.length < rows.length) { const s = make('div', 'slab'); stage.append(s); slabs.push(s); }
    slabs.forEach((s, n) => { s.hidden = n >= rows.length; s.style.top = `${cap + n * (one + gap)}px`; s.style.height = `${slabH}px`; const none = n < rows.length && !rows[n].some((c) => c.b); s.classList.toggle('none', none); s.textContent = none ? 'Not in the quoted sentence.' : ''; });

    const old = plates, taken = new Set(); plates = [];
    const reuse = (want) => { const p = old.find((q) => !taken.has(q) && want(q)); if (p) taken.add(p); return p; };
    const list = rows.flatMap((row, n) => row.map((c) => ({ ...c, n, top: cap + n * (one + gap) })));
    for (const c of list) if (c.a) c.p = reuse((q) => q.text === c.a);
    for (const c of list) if (c.a && !c.p) c.p = reuse((q) => q.col === list.indexOf(c));
    for (const p of old) if (!taken.has(p)) { for (const t of rig.threads.filter((t) => t.p === p)) rig.cut(t); p.solid = false; p.el.classList.add('gone'); p.el.disabled = true; setTimeout(() => { rig.remove(p); rig.wake(); }, still ? 0 : 900); }

    for (const c of list) {
      const under = c.top + slabH, floor = c.n < rows.length - 1 ? c.top + one + gap : stage.clientHeight, w = (wide(c.a, 640) + 0.86 - (small ? 0.2 : 0)) * fs, px = c.x + (c.w - w) / 2;
      if (c.b) { // the word of the source, on the slab
        let e = words.get(c.j); if (!e) { e = make('span', 'word', c.b); e.setAttribute('aria-hidden', 'true'); words.set(c.j, e); stage.append(e); }
        const bw = wide(c.b, 640) * fs; e.style.fontSize = `${fs}px`; e.style.transform = `translate(${(c.x + (c.w - bw) / 2).toFixed(1)}px, ${(c.top + (slabH - fs) / 2).toFixed(1)}px)`; e.classList.toggle('alone', !c.same && found);
      }
      const key = `s${c.j}`, bare = rig.ends.filter((e) => e.key?.startsWith(key + ':') && !e.p);
      if (c.b && !c.same && !bare.length) [0.1, 0.9].forEach((t, k) => { const bw = (wide(c.b, 640) + 0.86) * fs, at = c.x + (c.w - bw) / 2 + bw * t; if (!rig.threads.some((q) => q.key === `${key}:${k}`)) rig.end({ x: at, y: under - 2, to: { x: at, y: under + long * 0.46 }, key: `${key}:${k}` }); });
      if (!c.a) continue;
      if (!c.p) { const el = make('button', 'plate', c.a); el.type = 'button'; stage.append(el); c.p = rig.plate({ el, w, h: plateH, x: px, y: first ? under - plateH * 0.8 : under + long * 0.4, floor }); el.addEventListener('click', () => { if (!c.p.moved) pick(c.p); }); }
      const p = c.p, el = p.el; plates.push(p); p.text = c.a; p.col = list.indexOf(c); p.at = c.i; p.floor = floor;
      if (el.textContent !== c.a) el.textContent = c.a;
      el.setAttribute('aria-label', `Change "${c.a}"`); el.style.width = `${w}px`; el.style.height = `${plateH}px`; el.style.fontSize = `${fs}px`;
      if (Math.abs(p.w - w) > 0.5 || Math.abs(p.h - plateH) > 0.5) rig.resize(p, w, plateH);

      const hold = !found ? 0 : c.same ? 2 : c.hard && !c.kin && r.verdict === 'wrong' ? 0 : 1, mine = rig.threads.filter((t) => t.p === p);
      p.lean = hold === 2 ? 0 : hold === 1 ? 0.24 : undefined; if (hold) { p.solid = false; p.way = 0; } else if (!p.solid && !p.way) { p.to = px + w / 2; p.way = 70; } else p.to = px + w / 2; // what hangs swings past its neighbours, what lies on the ground does not
      el.classList.toggle('ask', hold === 1); el.classList.toggle('wrong', hold === 0);
      if (hold === 0) { mine.forEach((t) => rig.cut(t)); if (mine.length) for (const [k, q] of p.c.entries()) q.px -= (k < 2 ? 1 : -1) * (p.col % 2 ? 0.4 : -0.4); }
      else (hold === 2 ? [0.1, 0.9] : [0.36]).forEach((t, k) => {
        const nail = px + w * t, kept = mine.find((q) => q.side === k);
        if (hold === 1 && mine[1]) rig.cut(mine[1]);
        if (kept) Object.assign(kept, { gx: nail, gy: under - 2, gt: t, long, key: hold === 2 ? `${key}:${k}` : '' }); else rig.tie(p, nail, under - 2, t, long, { side: k, gt: t, gx: nail, gy: under - 2, key: hold === 2 ? `${key}:${k}` : '' });
      });
      if (c.same) rig.ends = rig.ends.filter((e) => e.p || !e.key?.startsWith(key + ':'));
    }
    for (const e of rig.ends) if (!e.p && e.key) { const c = list.find((q) => e.key.startsWith(`s${q.j}:`)); if (!c) { e.gone = true; continue; } const bw = (wide(c.b, 640) + 0.86) * fs; e.gx = c.x + (c.w - bw) / 2 + bw * (e.key.endsWith('0') ? 0.1 : 0.9); e.y = c.top + slabH - 2; }
    rig.ends = rig.ends.filter((e) => !e.gone);
    first = false; rig.stir();
    // the rest of a thread that belonged to no word of the source goes away after a moment
    setTimeout(() => { const n = rig.ends.length; rig.ends = rig.ends.filter((e) => e.p || e.key); if (rig.ends.length !== n) rig.wake(); }, still ? 0 : 1100);

    if (!tokens(text).length) { $('verdict').textContent = 'Nothing to prove.'; $('verdict').parentElement.dataset.is = ''; $('why').textContent = 'Write a sentence, and see if it holds.'; return 'ask'; }
    const [head, tail] = SAYS[r.verdict], why = r.verdict === 'proven' ? '' : [...r.statements.flatMap((s) => s.why), ...r.why].map((w) => w.replace(/^\[1\]: /, '')).slice(0, 2).join(', and ');
    $('verdict').textContent = head; $('verdict').parentElement.dataset.is = r.verdict; $('why').textContent = why ? `${why[0].toUpperCase()}${why.slice(1)}. ${tail}` : tail;
    return r.verdict;
  }

  /** A click on a plate marks its word in the field below. A pull at a plate is no click. */
  function pick(p) { const f = $('own'), t = tokens(spelling(f.value))[p.at]; f.focus(); if (t) f.setSelectionRange(t.at, t.end); }
  let down = null;
  stage.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; for (const p of plates) p.moved = false; }, true);
  stage.addEventListener('pointermove', (e) => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) for (const p of plates) p.moved = true; });
  addEventListener('pointerup', () => { down = null; });
  return say;
}

function hero() {
  const say = loom($('stage')), field = $('own'), box = $('tricks'), buttons = [];
  let now = [TRUE, TRUE];
  const go = (text, quote = TRUE, from = null) => { now = [text, quote]; if (document.activeElement !== field || from) field.value = text; say(text || ' ', quote); for (const b of buttons) b.setAttribute('aria-pressed', String(b === from)); buttons[0].hidden = text === TRUE; };
  const back = make('button', 'btn', 'Put it back'); back.type = 'button'; back.addEventListener('click', () => { go(TRUE, TRUE, back); back.setAttribute('aria-pressed', 'false'); at = 0; (next.offsetParent ? next : buttons[1]).focus({ preventScroll: true }); }); buttons.push(back);
  for (const [name, text, quote] of TRICKS) { const b = make('button', 'btn', name); b.type = 'button'; b.addEventListener('click', () => (b.getAttribute('aria-pressed') === 'true' ? go(TRUE, TRUE, b) || b.setAttribute('aria-pressed', 'false') : go(text, quote, b))); buttons.push(b); }
  // a phone has room for one button, right under the plates
  const next = make('button', 'btn solid turn', 'Next trick'); next.type = 'button'; let at = 0;
  next.addEventListener('click', () => { at = at % TRICKS.length + 1; const b = buttons[at]; go(TRICKS[at - 1][1], TRICKS[at - 1][2], b); });
  box.append(next, ...buttons.slice(1), back); box.hidden = $('form').hidden = false;
  field.addEventListener('input', () => go(field.value)); $('form').addEventListener('submit', (e) => { e.preventDefault(); field.blur(); });
  go(TRUE); onResize($('stage'), () => say(...now));
}

/* ---------- five files on a line ---------- */

function line() {
  const box = $('line'), sheet = $('sheet'), rig = new Rig(box, { still }), bar = make('div', 'bar'), tabs = [];
  box.append(bar); box.setAttribute('role', 'tablist'); box.setAttribute('aria-label', 'The five steps of an answer'); sheet.setAttribute('role', 'tabpanel');
  let open = 2;
  const show = (n, focus = false) => {
    open = n; const s = steps[n], about = make('div', 'about'), dl = make('dl'), wrote = s.wrote.split('\n'), pre = make('pre', 'file'), most = innerWidth < 861 ? 13 : 17;
    const row = (name, list, code = false) => { const d = make('div'), v = make('dd'); if (code) for (const x of list) v.append(make('code', '', x)); else v.textContent = list.join(', and '); d.append(make('dt', '', name), v); dl.append(d); };
    row('It reads', s.reads, true); row('Who does it', [s.who === 'model' ? 'the model, or whole passages when there is none' : s.judged ? 'a script, and a judge where the script cannot decide' : 'a script, always the same way']); row('It is done when', s.check); row('It wrote this file', [s.output], true);
    about.append(make('p', 'purpose', s.purpose), dl); pre.append(make('code', '', wrote.slice(0, most).join('\n'))); if (wrote.length > most) pre.append(make('code', 'rest', `\n\nand ${wrote.length - most} more lines`));
    sheet.replaceChildren(about, pre); sheet.setAttribute('aria-labelledby', `tab${n}`);
    tabs.forEach((p, i) => { p.el.setAttribute('aria-selected', String(i === n)); p.el.tabIndex = i === n ? 0 : -1; for (const t of rig.threads) if (t.p === p) t.long = i === n ? low : high; }); if (focus) tabs[n].el.focus(); rig.wake();
  };
  let high = 26, low = 46;
  steps.forEach((s, i) => { const el = make('button', 'plate', s.title); el.type = 'button'; el.id = `tab${i}`; el.setAttribute('role', 'tab'); el.setAttribute('aria-controls', 'sheet'); el.addEventListener('click', () => show(i)); el.addEventListener('keydown', (e) => { const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: 4 }[e.key]; if (to !== undefined) { e.preventDefault(); show((to + 5) % 5, true); } }); box.append(el); tabs.push(rig.plate({ el, w: 100, h: 50, x: i * 100, y: 0, floor: 9999, solid: false, lean: 0 })); });
  onResize(box, () => {
    const W = box.clientWidth, small = W < 620, gap = small ? 5 : 16, w = (W - gap * 4) / 5, h = small ? 42 : 54; high = small ? 22 : 30; low = small ? 40 : 56; rig.size();
    tabs.forEach((p, i) => { const x = i * (w + gap); p.el.style.width = `${w}px`; p.el.style.height = `${h}px`; rig.threads = rig.threads.filter((t) => t.p !== p); [[x, 10], [x + w, 10], [x + w, 10 + h], [x, 10 + h]].forEach(([a, b], k) => Object.assign(p.c[k], { x: a, y: b, px: a, py: b })); p.w = w; p.h = h; for (const t of [0.1, 0.9]) rig.tie(p, x + w * t, 7, t, i === open ? low : high); }); rig.wake();
  });
  show(open);
}

/* ---------- a plan that hangs on a yes ---------- */

async function plan() {
  const stage = $('yes-stage'), rig = new Rig(stage, { still }), slab = make('div', 'slab none'), says = $('says'), yes = make('p'), code = make('b'), el = make('div', 'plate'); let given = '', made = '';
  stage.replaceChildren(rig.canvas, slab, el); const mine = make('span', '', 'No yes so far'); yes.append(mine, code); slab.append(yes); slab.style.top = '0'; slab.style.height = '84px';
  const call = () => ({ tool: 'orders.move', args: { order: $('order').value, day: $('day').value } });
  // the same fingerprint as in engine/gate.ts
  const print = async ({ tool, args }) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([tool, Object.entries(args).sort(([a], [b]) => (a < b ? -1 : 1))]))))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 12);
  const p = rig.plate({ el, w: 300, h: 92, x: 20, y: 200, floor: 400 });
  const tie = () => { p.lean = 0; for (const t of [0.1, 0.9]) rig.tie(p, (stage.clientWidth - p.w) / 2 + p.w * t, 82, t, stage.clientWidth < 460 ? 76 : 110, { side: t }); };
  const write = () => { const c = call(); el.textContent = `${c.tool}\n{"order": "${c.args.order}", "day": "${c.args.day}"}`; };
  const change = async () => {
    if (!$('day').value) return; write(); made = await print(call());
    const fits = given && given === made; el.classList.toggle('wrong', Boolean(given) && !fits);
    if (given && !fits) { p.lean = undefined; rig.threads.slice().forEach((t) => rig.cut(t)); says.textContent = `Your yes was for another plan. Its fingerprint was ${given}, this one has ${made}. So this one does not run.`; says.className = 'says void'; }
    if (fits && !rig.threads.length) { tie(); says.textContent = `This is again the plan you agreed to, with the fingerprint ${given}. It runs, and nothing else does.`; says.className = 'says'; }
    rig.stir();
  };
  $('call').addEventListener('submit', async (e) => { e.preventDefault(); if (!$('day').value) return; given = made = await print(call()); code.textContent = given; mine.textContent = 'Your yes'; slab.classList.remove('none'); el.classList.remove('wrong'); rig.threads = []; rig.ends = []; tie(); says.textContent = `You said yes to this plan. Its fingerprint is ${given}. It runs, and nothing else does.`; says.className = 'says'; rig.stir(); });
  $('order').addEventListener('change', change); $('day').addEventListener('input', change);
  write(); made = await print(call());
  onResize(stage, () => { rig.size(); const W = stage.clientWidth, w = Math.min(W - 8, W < 460 ? 360 : 440), h = W < 460 ? 76 : 88; el.style.width = `${w}px`; el.style.height = `${h}px`; rig.resize(p, w, h); p.floor = stage.clientHeight - 2; const had = rig.threads.length; rig.threads = []; if (had) tie(); rig.stir(); });
}

/* ---------- the whole set: what holds, what waits, what fell ---------- */

function field() {
  const stage = $('field'), slab = make('div', 'slab'), pick = $('kind'), card = $('card'); stage.append(slab);
  const order = (s) => (s.verdict === 'proven' ? 0 : s.verdict === 'ask' ? (s.true ? 1 : 2) : 3), list = set.map((s) => ({ s })).sort((a, b) => order(a.s) - order(b.s)); let chosen = null, size = 22;
  const round = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  const rig = new Rig(stage, { still, rounds: 5, paint(g, p, m, a) {
    const on = p.item === chosen, kin = chosen && pick.value && p.item.s.kind === chosen.s.kind && p.item.s.true === chosen.s.true, r = p.w / 2; g.save(); g.translate(m.x, m.y); g.rotate(a); round(g, -r, -r, p.w, p.w, 5);
    const v = p.item.s.verdict; g.fillStyle = v === 'proven' ? '#ffb59a' : v === 'wrong' ? '#c9482b' : p.item.s.true ? '#5b8288' : '#1d4a53'; g.fill(); g.lineWidth = on ? 3 : 1.2; g.strokeStyle = on ? '#ffffff' : kin ? '#ffffffcc' : v === 'proven' ? '#ffd9cb' : v === 'wrong' ? '#ff8468' : '#8fb4b9'; g.stroke(); g.restore();
  } });
  const show = (item) => {
    chosen = item; const { s } = item, is = make('span', `is ${s.verdict === 'wrong' ? 'wrong' : ''}`, { proven: 'The script signs it.', ask: 'It waits for a judge.', wrong: 'It fell.' }[s.verdict]), a = make('p', 'says-it', s.says), b = make('p'), c = make('p');
    b.append(make('em', '', s.true ? 'True' : 'A trick'), `: ${s.kind}. The quote it gives, from ${s.from}: "${s.quote}"`); c.append(is, s.why ? ` ${s.why[0].toUpperCase()}${s.why.slice(1).replace(/\.$/, '')}.` : ''); card.replaceChildren(a, b, c); rig.wake(); if (!rig.running) rig.draw();
  };
  const kinds = [...new Map(set.map((s) => [`${s.true}|${s.kind}`, s])).values()]; pick.append(new Option('everything', '')); for (const t of [true, false]) { const g = document.createElement('optgroup'); g.label = t ? 'True statements' : 'Tricks'; for (const k of kinds.filter((x) => x.true === t)) g.append(new Option(k.kind, `${t}|${k.kind}`)); pick.append(g); }
  const some = () => list.filter((x) => !pick.value || `${x.s.true}|${x.s.kind}` === pick.value), next = () => { const all = some(); show(all[(all.indexOf(chosen) + 1) % all.length]); };
  pick.addEventListener('change', () => { chosen = null; next(); }); $('next').addEventListener('click', next); $('pick').hidden = false;
  const hit = (e) => { const at = rig.at(e); let best = null, d = size * 0.9; for (const p of rig.plates) { const m = rig.middle(p), now = Math.hypot(m.x - at.x, m.y - at.y); if (now < d) { d = now; best = p.item; } } return best; };
  stage.addEventListener('click', (e) => { const h = hit(e); if (h) { if (pick.value && !some().includes(h)) pick.value = ''; show(h); } }); stage.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) { const h = hit(e); if (h && h !== chosen) show(h); } });

  onResize(stage, () => {
    const W = stage.clientWidth, small = W < 620; size = small ? 19 : 24; const hang = list.filter((x) => x.s.verdict !== 'wrong'), fell = list.filter((x) => x.s.verdict === 'wrong'), each = size + (small ? 5.5 : 7), rows = Math.ceil(hang.length / Math.floor((W - 20) / each)), across = Math.ceil(hang.length / rows), wideEach = (W - 20) / across, step = size * 1.62, top = 26;
    const heap = Math.ceil(fell.length / Math.floor(W / (size * 1.15))) * size + size; stage.style.height = `${top + 34 + rows * step + size + 46 + heap}px`; rig.size(); rig.plates = []; rig.threads = []; rig.ends = [];
    const floor = stage.clientHeight, lead = 10;
    // column by column, so that what holds stands on the left and what waits on the right
    hang.forEach((item, i) => { const col = Math.floor(i / rows), row = i % rows, x = lead + col * wideEach + (wideEach - size) / 2 + (row - (rows - 1) / 2) * (small ? 1.6 : 2.4), p = rig.plate({ w: size, h: size, x, y: top - size, floor, solid: false, item, lean: item.s.verdict === 'proven' ? 0 : 0.3 }), long = 26 + row * step; for (const t of item.s.verdict === 'proven' ? [0.12, 0.88] : [0.3]) rig.tie(p, x + size * t, top - 2, t, long, { dim: row ? 0.34 : 0.7, thin: 1 }); });
    fell.forEach((item, i) => rig.plate({ w: size, h: size, x: 6 + ((i * 0.618034) % 1) * (W - size - 12), y: top - size - (i % 6) * size, floor, item }));
    rig.wake();
  });
  show(list[0]);
}

/* ---------- five letters, the same from both sides ---------- */

function letters() {
  const box = $('letters'), rig = new Rig(box, { still }), bar = make('div', 'bar'); box.append(bar); const all = [...'TENET'].map((l, i) => { const el = make('div', 'plate', l); box.append(el); return rig.plate({ el, w: 100, h: 100, x: i * 110, y: 0, floor: 9999, solid: false, lean: 0 }); });
  onResize(box, () => { rig.size(); const W = box.clientWidth, H = box.clientHeight, gap = W < 620 ? 8 : 22, w = (W - gap * 4) / 5, h = Math.min(w * 1.1, H - 74); rig.threads = []; all.forEach((p, i) => { const x = i * (w + gap), long = 30 + [0, 1, 2, 1, 0][i] * (W < 620 ? 9 : 17); Object.assign(p.el.style, { width: `${w}px`, height: `${h}px`, fontSize: `${h * 0.82}px` }); [[x, 9], [x + w, 9], [x + w, 9 + h], [x, 9 + h]].forEach(([a, b], k) => Object.assign(p.c[k], { x: a, y: b, px: a, py: b })); p.w = w; p.h = h; for (const t of [0.1, 0.9]) rig.tie(p, x + w * t, 7, t, long); }); rig.wake(); });
}

for (const c of document.querySelectorAll('.ways .file')) { // a button that copies the commands
  const box = make('div', 'copy'), b = make('button', 'btn', 'Copy'); b.type = 'button'; c.replaceWith(box); box.append(c, b);
  b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(c.textContent); b.textContent = 'Copied'; } catch { b.textContent = 'Select it by hand'; } setTimeout(() => { b.textContent = 'Copy'; }, 1600); });
}

await Promise.race([Promise.all([document.fonts.load('640 40px Flex'), document.fonts.load('500 16px Code')]), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
for (const part of [hero, line, plan, field, letters]) try { await part(); } catch (e) { console.error(part.name, e); }
document.documentElement.classList.add('ready');
