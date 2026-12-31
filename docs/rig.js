// Plates that hang on threads. A plate is four points that keep their distance, a thread is a longest distance between
// a nail and a place on the upper edge of a plate. Cut the thread and gravity does the rest.
// The steps have a fixed length, so it moves the same way on a slow and on a fast screen. When all is at rest, nothing runs.

const STEP = 1 / 120, GRAVITY = 2600 * STEP * STEP, ROUNDS = 8, DRAG = 0.994;
const point = (x, y) => ({ x, y, px: x, py: y });
const push = (p, x, y) => { p.x += x; p.y += y; };

export class Rig {
  /** @param {HTMLElement} stage @param {{ thread?: string, still?: boolean, paint?: Function }} options `still` shows only the end of every movement. */
  constructor(stage, { thread = '#ffb59a', still = false, paint = null, rounds = ROUNDS } = {}) {
    Object.assign(this, { stage, thread, still, paint, rounds, plates: [], threads: [], ends: [], held: null, quiet: 0, seen: false, running: false, last: 0, rest: 0 });
    this.canvas = stage.ownerDocument.createElement('canvas');
    this.canvas.className = 'threads';
    this.canvas.setAttribute('aria-hidden', 'true');
    stage.prepend(this.canvas);
    this.pen = this.canvas.getContext('2d');
    this.size();
    new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; if (this.seen) this.wake(); }, { rootMargin: '80px' }).observe(stage);
    let old = null;
    stage.addEventListener('pointermove', (e) => {
      const at = this.at(e);
      if (this.held) { this.held.to = at; this.wake(); } else if (old && e.pointerType === 'mouse') this.pluck(old, at);
      old = at;
    });
    stage.addEventListener('pointerleave', () => { old = null; });
    for (const end of ['pointerup', 'pointercancel']) stage.addEventListener(end, () => { this.held = null; });
  }

  at(e) { const r = this.stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

  size() {
    const w = this.stage.clientWidth, h = this.stage.clientHeight, d = Math.min(2, devicePixelRatio || 1);
    if (this.w === w && this.h === h && this.d === d) return;
    Object.assign(this, { w, h, d });
    this.canvas.width = Math.round(w * d); this.canvas.height = Math.round(h * d);
    this.canvas.style.width = `${w}px`; this.canvas.style.height = `${h}px`;
    this.wake();
  }

  /** A plate with its upper left corner at x, y. `el` moves with it, or it is painted on the canvas. */
  plate({ el = null, w, h, x, y, floor, solid = true, ...more }) {
    const p = { el, w, h, floor, solid, c: [point(x, y), point(x + w, y), point(x + w, y + h), point(x, y + h)], ...more };
    this.plates.push(p);
    if (el) el.addEventListener('pointerdown', (e) => { if (e.button) return; const at = this.at(e); this.held = { p, to: at, from: at, grip: this.grip(p, at) }; this.stir(); });
    return p;
  }
  /** Where inside the plate the finger is, so that it does not jump. */
  grip(p, at) { const m = this.middle(p); return { x: at.x - m.x, y: at.y - m.y }; }
  middle(p) { let x = 0, y = 0; for (const c of p.c) { x += c.x / 4; y += c.y / 4; } return { x, y }; }
  angle(p) { return Math.atan2(p.c[1].y - p.c[0].y, p.c[1].x - p.c[0].x); }
  /** Gives a plate its size, around its middle, with its angle and with the speed it has. */
  resize(p, w, h) {
    const m = this.middle(p), a = this.angle(p), s = Math.sin(a), k = Math.cos(a), vx = p.c.reduce((n, c) => n + c.x - c.px, 0) / 4, vy = p.c.reduce((n, c) => n + c.y - c.py, 0) / 4;
    [[-w, -h], [w, -h], [w, h], [-w, h]].forEach(([x, y], n) => { const c = p.c[n]; c.x = m.x + (x * k - y * s) / 2; c.y = m.y + (x * s + y * k) / 2; c.px = c.x - vx; c.py = c.y - vy; });
    p.w = w; p.h = h;
  }
  remove(p) { this.plates = this.plates.filter((q) => q !== p); this.threads = this.threads.filter((t) => t.p !== p); this.ends = this.ends.filter((e) => e.p !== p); if (this.held?.p === p) this.held = null; p.el?.remove(); }

  /** Ties a plate to a nail. `t` is the place on its upper edge, from 0 to 1. A thread that starts too long pulls itself in. */
  tie(p, x, y, t, long, more = {}) {
    const k = this.knot(p, t), now = Math.hypot(k.x - x, k.y - y), one = { p, x, y, t, long, len: Math.max(long, now), hum: 0, ...more };
    this.threads.push(one);
    this.ends = this.ends.filter((e) => !(e.p === p && Math.abs(e.t - t) < 0.2));
    return one;
  }
  knot(p, t) { const [a, b] = p.c; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }; }

  /** Cuts a thread. What is left of it hangs from the nail and from the plate. */
  cut(one) {
    if (!this.threads.includes(one)) return;
    this.threads = this.threads.filter((t) => t !== one);
    const k = this.knot(one.p, one.t), part = 0.42 + Math.random() * 0.16;
    this.end({ x: one.x, y: one.y, to: { x: one.x + (k.x - one.x) * part, y: one.y + (k.y - one.y) * part }, key: one.key });
    this.end({ p: one.p, t: one.t, ...k, to: { x: k.x + (one.x - k.x) * (1 - part) * 0.8, y: k.y + (one.y - k.y) * (1 - part) * 0.8 } });
    this.wake();
  }
  /** A loose end: from a nail, or from a plate `p`. */
  end({ x, y, to, p = null, t = 0, key = '' }) { const n = 6, seg = Math.hypot(to.x - x, to.y - y) / n; this.ends.push({ x, y, p, t, key, seg, c: Array.from({ length: n }, (_, i) => point(x + (to.x - x) * (i + 1) / n + (i % 2 ? 1.5 : -1.5), y + (to.y - y) * (i + 1) / n)) }); }

  pluck(a, b) {
    for (const t of this.threads) {
      const k = this.knot(t.p, t.t), d = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
      if (d(a, b, t) * d(a, b, k) < 0 && d(t, k, a) * d(t, k, b) < 0) { t.hum = Math.max(-9, Math.min(9, (b.x - a.x) * 0.5)) || 4; t.t0 = performance.now(); this.wake(); }
    }
  }

  step() {
    for (const p of this.plates) p.tied = false; for (const t of this.threads) t.p.tied = true;
    // a thread that gets shorter pulls, but it does not shoot a plate through the page
    const fall = (c, drag) => { const vx = (c.x - c.px) * drag, vy = Math.max(-6, (c.y - c.py) * drag); c.px = c.x; c.py = c.y; c.x += vx; c.y += vy + GRAVITY; };
    for (const p of this.plates) {
      if (p.asleep) continue;
      const [a, b, , d] = p.c;
      // the distances alone would also fit to a plate that is turned inside out
      if ((b.x - a.x) * (d.y - a.y) < (b.y - a.y) * (d.x - a.x)) this.resize(p, p.w, p.h);
      for (const c of p.c) fall(c, this.still ? 0.93 : p.lean === undefined ? DRAG : 0.972);
      if (p.lean !== undefined) this.right(p, p.lean, 0.045);
      // what lies on the ground lies flat, also when it leans on an edge
      else if (!p.tied && p.c.some((c) => c.y > p.floor - 1)) { const a = this.angle(p); this.right(p, Math.abs(a) < 2.2 ? 0 : Math.PI, 0.03); }
      if (p.way) this.go(p);
    }
    for (const e of this.ends) for (const c of e.c) fall(c, 0.984);
    // a thread pulls itself in, its nail and its knot can move along
    for (const t of this.threads) { t.len += (t.long - t.len) * 0.05; if (t.gx !== undefined) t.x += (t.gx - t.x) * 0.04; if (t.gy !== undefined) t.y += (t.gy - t.y) * 0.08; if (t.gt !== undefined) t.t += (t.gt - t.t) * 0.05; }
    for (const e of this.ends) if (e.gx !== undefined) e.x += (e.gx - e.x) * 0.04;
    for (let r = 0; r < this.rounds; r++) {
      for (const t of this.threads) {
        const k = this.knot(t.p, t.t), dx = t.x - k.x, dy = t.y - k.y, d = Math.hypot(dx, dy);
        if (d <= t.len || !d) continue;
        const f = (d - t.len) / d / ((1 - t.t) ** 2 + t.t ** 2), [a, b] = t.p.c;
        push(a, dx * f * (1 - t.t), dy * f * (1 - t.t)); push(b, dx * f * t.t, dy * f * t.t);
      }
      if (this.held) { const { p, to, grip } = this.held, m = this.middle(p), x = (to.x - grip.x - m.x) * 0.12, y = (to.y - grip.y - m.y) * 0.12; for (const c of p.c) push(c, x, y); }
      for (const p of this.plates) {
        if (p.asleep) continue;
        const [a, b, c, d] = p.c, diagonal = Math.hypot(p.w, p.h);
        for (const [i, j, long] of [[a, b, p.w], [b, c, p.h], [c, d, p.w], [d, a, p.h], [a, c, diagonal], [b, d, diagonal]]) { const x = j.x - i.x, y = j.y - i.y, now = Math.hypot(x, y) || 1, f = (now - long) / now / 2; push(i, x * f, y * f); push(j, -x * f, -y * f); }
        for (const q of p.c) { if (q.y > p.floor) { q.y = p.floor; q.px += (q.x - q.px) * 0.35; } if (q.x < 0) q.x = 0; else if (q.x > this.w) q.x = this.w; }
      }
      if (r % 3 === 0) this.meet();
    }
    for (const e of this.ends) for (let r = 0; r < 5; r++) {
      let from = e.p ? this.knot(e.p, e.t) : e, first = true;
      for (const c of e.c) { const x = c.x - from.x, y = c.y - from.y, now = Math.hypot(x, y) || 1, f = (now - e.seg) / now; if (first) push(c, -x * f, -y * f); else { push(c, -x * f / 2, -y * f / 2); push(from, x * f / 2, y * f / 2); } from = c; first = false; }
      if (e.p) for (const c of e.c) if (c.y > e.p.floor) { c.y = e.p.floor; c.px = c.x; }
    }
  }

  /** What lies still falls asleep and costs nothing any more. A heap would otherwise tremble for ever. */
  doze() {
    for (const p of this.plates) {
      if (p.asleep || p.lean !== undefined || this.held) continue;
      const m = this.middle(p), way = Math.hypot(m.x - (p.mx ?? 0), m.y - (p.my ?? 0)); p.mx = m.x; p.my = m.y;
      p.slow = way < 0.22 ? (p.slow ?? 0) + 1 : 0;
      if (p.slow > 50) { p.asleep = true; for (const c of p.c) { c.px = c.x; c.py = c.y; } }
    }
  }
  /** Wakes everything that lies there, because something changed. */
  stir() { for (const p of this.plates) { p.asleep = false; p.slow = 0; } this.wake(); }

  /** A plate that is let go first goes to its own place, `to`, and only then it can touch others. A heap would grow into the text above. */
  go(p) {
    const x = (p.to - this.middle(p).x) * 0.09; p.way--;
    for (const c of p.c) { c.x += x; c.px += x; }
    if (!p.way) p.solid = true;
  }

  /** Turns a plate to an angle. What hangs goes back to its own one, otherwise it could stay upside down on two crossed threads. */
  right(p, to, speed) {
    let a = this.angle(p) - to; if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI;
    if (Math.abs(a) < 0.002) return;
    const m = this.middle(p), s = Math.sin(-a * speed), k = Math.cos(a * speed), turn = (x, y) => [m.x + (x - m.x) * k - (y - m.y) * s, m.y + (x - m.x) * s + (y - m.y) * k];
    for (const c of p.c) { [c.x, c.y] = turn(c.x, c.y); [c.px, c.py] = turn(c.px, c.py); }
  }

  /** Plates do not go through each other. */
  meet() {
    const box = this.plates.filter((p) => p.solid).map((p) => { const m = this.middle(p), a = Math.abs(this.angle(p)), s = Math.abs(Math.sin(a)), k = Math.abs(Math.cos(a)); return { p, ...m, w: (p.w * k + p.h * s) / 2, h: (p.w * s + p.h * k) / 2 }; });
    // moves a plate and hardly throws it: its last place moves along
    const move = (o, x, y) => { for (const c of o.p.c) { push(c, x, y); c.px += x * 0.85; c.py += y * 0.85; } o.x += x; o.y += y; };
    for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) {
      const a = box[i], b = box[j]; if (a.p.floor !== b.p.floor || (a.p.asleep && b.p.asleep)) continue;
      const x = b.x - a.x, y = b.y - a.y, ox = a.w + b.w - Math.abs(x), oy = a.h + b.h - Math.abs(y);
      if (ox <= 0 || oy <= 0) continue;
      const [sx, sy] = ox < oy ? [Math.sign(x || 1) * ox, 0] : [0, Math.sign(y || 1) * oy], part = a.p.asleep ? 0 : b.p.asleep ? 1 : 0.5;
      if (part) move(a, -sx * part, -sy * part);
      if (part < 1) move(b, sx * (1 - part), sy * (1 - part));
    }
  }

  draw(now = 0) {
    const g = this.pen, line = (w, a) => { g.lineWidth = w; g.globalAlpha = a; g.stroke(); };
    g.setTransform(this.d, 0, 0, this.d, 0, 0); g.clearRect(0, 0, this.w, this.h); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const t of this.threads) {
      const k = this.knot(t.p, t.t), slack = Math.max(0, t.len - Math.hypot(k.x - t.x, k.y - t.y)), age = (now - (t.t0 ?? 0)) / 1000, hum = t.hum ? t.hum * Math.exp(-age * 4) * Math.sin(age * 70) : 0;
      if (Math.abs(t.hum * Math.exp(-age * 4)) < 0.2) t.hum = 0;
      g.strokeStyle = g.fillStyle = t.ink ?? this.thread; g.beginPath(); g.moveTo(t.x, t.y); g.quadraticCurveTo((t.x + k.x) / 2 + hum * 2, (t.y + k.y) / 2 + Math.sqrt(slack) * 3, k.x, k.y);
      line(t.thin ?? 1.6, t.dim ?? 1);
    }
    for (const e of this.ends) {
      let from = e.p ? this.knot(e.p, e.t) : e;
      g.strokeStyle = e.ink ?? this.thread; g.beginPath(); g.moveTo(from.x, from.y);
      for (let i = 0; i < e.c.length; i++) { const c = e.c[i], n = e.c[i + 1]; if (n) g.quadraticCurveTo(c.x, c.y, (c.x + n.x) / 2, (c.y + n.y) / 2); else g.lineTo(c.x, c.y); }
      line(1.6, 0.9);
    }
    g.globalAlpha = 1;
    for (const p of this.plates) {
      const m = this.middle(p), a = this.angle(p);
      if (p.el) p.el.style.transform = `translate(${(m.x - p.w / 2).toFixed(2)}px, ${(m.y - p.h / 2).toFixed(2)}px)${Math.abs(a) < 0.003 ? '' : ` rotate(${a.toFixed(4)}rad)`}`;
      else this.paint?.(g, p, m, a);
    }
  }

  /** True when nothing moves that anybody could see: every point is where it was at the last look. */
  calm() {
    let most = this.held ? 9 : 0;
    const look = (c) => { most = Math.max(most, Math.abs(c.x - (c.sx ?? 1e6)), Math.abs(c.y - (c.sy ?? 1e6))); c.sx = c.x; c.sy = c.y; };
    for (const p of this.plates) if (!p.asleep) p.c.forEach(look);
    for (const e of this.ends) e.c.forEach(look);
    for (const t of this.threads) if (t.hum || Math.abs(t.len - t.long) > 0.5 || (t.gx !== undefined && Math.abs(t.gx - t.x) > 0.3)) most = 9;
    return most < 0.03;
  }

  wake() {
    this.quiet = 0;
    // whoever asked for less motion sees the end of it at once
    if (this.still) { if (!this.w) return; for (let i = 0, quiet = 0; i < 1400 && quiet < 40; i++) { this.step(); this.doze(); quiet = this.calm() ? quiet + 1 : 0; } for (const t of this.threads) t.hum = 0; return this.draw(); }
    if (this.running || !this.seen) return;
    this.running = true; this.last = 0;
    const frame = (now) => {
      if (!this.seen) { this.running = false; return; }
      this.rest += Math.min(0.05, this.last ? (now - this.last) / 1000 : STEP); this.last = now;
      for (; this.rest >= STEP; this.rest -= STEP) { this.step(); this.doze(); }
      this.draw(now);
      this.quiet = this.calm() ? this.quiet + 1 : 0;
      if (this.quiet > 30) { this.running = false; return; }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
}
