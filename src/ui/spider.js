// The resident spider. It wanders over the monitor and the wall, spins a web
// now and then, and has opinions about your mouse: it hurries away from sudden
// moves, and swings over on a thread when the pointer rests. You can pick it up.
//
// Legs are not animated by hand. Every foot stands still until its body has
// moved too far away, and then steps to where it should be.
import { PALETTE } from '../pixels.js';

const WALK = 24; // spider pixels a second
const RUN = 95;
const GRAVITY = 260;
const TAU = Math.PI * 2;

const BLACK = '#08080d';
const EDGE = '#66718c'; // a thin rim, so black still shows on a dark screen

const HEART = ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'];
const SHOCK = ['yy', 'yy', 'yy', 'yy', '..', 'yy'];
const LEGS = [-1, 1].flatMap((side) => [0.55, 1.15, 1.85, 2.5].map((angle, i) => ({ side, angle: side * angle, reach: [9.5, 8.5, 8.5, 10][i], odd: (i + (side > 0 ? 1 : 0)) % 2 })));

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export class Spider {
  /**
   * @param {HTMLCanvasElement} canvas covers the room, and lets clicks through
   * @param {MediaQueryList} still prefers-reduced-motion
   * @param {() => {x: number, y: number, w: number, h: number, floor: number}} card
   *   the monitor inside the canvas, and how far down the spider may walk, in screen pixels
   */
  constructor(canvas, still, card) {
    Object.assign(this, { canvas, still, card });
    this.on = true;
    this.running = false;
    this.pixel = 3; // one of its pixels is this many screen pixels
    this.at = { x: 40, y: 20 };
    this.speed = { x: 0, y: 0 };
    this.heading = 1;
    this.feet = LEGS.map(() => ({ x: 40, y: 20, from: null, to: null, step: 1 }));
    this.mouse = { x: -99, y: -99, still: 0, fast: 0, inside: false };
    this.state = 'walk';
    this.goal = null;
    this.timer = 0;
    this.rope = null; // { x, y, length } or { mouse: true, length }
    this.web = null; // { x, y, sx, sy, size, done, age }
    this.emote = null; // { rows, left }
    this.bored = 6; // seconds until it looks for company
    this.last = 0;

    addEventListener('pointermove', (e) => this.look(e), { passive: true });
    addEventListener('pointerdown', (e) => this.touch(e));
    addEventListener('pointerup', () => this.release());
    addEventListener('pointercancel', () => this.release());
    still.addEventListener('change', () => this.wake());
    this.tick = this.tick.bind(this);
    this.wake();
  }

  setOn(on) { this.on = on; this.wake(); }

  wake() {
    if (this.running || !this.on || this.still.matches) { if (!this.on || this.still.matches) this.clear(); return; }
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.tick);
  }
  clear() { this.canvas.width = this.canvas.width || 1; document.documentElement.classList.remove('near', 'holding'); }

  // --- What it notices ---

  place(e) {
    const box = this.canvas.getBoundingClientRect();
    return { x: (e.clientX - box.x) / this.pixel, y: (e.clientY - box.y) / this.pixel, inside: e.clientX < box.right && e.clientY < box.bottom };
  }
  look(e) {
    const p = this.place(e);
    const jump = far(p, this.mouse);
    Object.assign(this.mouse, p);
    this.mouse.still = 0;
    this.mouse.fast = Math.max(this.mouse.fast, jump);
    const near = Boolean(this.running && p.inside && far(p, this.at) < 12 && !e.target.closest?.('button, a, dialog'));
    document.documentElement.classList.toggle('near', near);
  }
  touch(e) {
    if (!this.running || e.target.closest?.('button, a, input, select, textarea, label, dialog, .panel')) return;
    this.look(e);
    if (far(this.mouse, this.at) > 13) {
      if (this.mouse.inside && this.state !== 'held') this.swing(); // a click calls it over
      return;
    }
    e.preventDefault();
    this.state = 'held';
    this.rope = { mouse: true, length: 9 };
    this.held = { at: performance.now(), x: this.mouse.x, y: this.mouse.y };
    document.documentElement.classList.add('holding');
  }
  release() {
    document.documentElement.classList.remove('holding');
    if (this.state !== 'held') return;
    const patted = performance.now() - this.held.at < 260 && far(this.held, this.mouse) < 4;
    if (patted) this.emote = { rows: HEART, left: 1.3 };
    this.state = 'fall';
    this.rope = null;
    this.timer = 0.12;
    if (patted) this.speed = { x: (Math.random() - 0.5) * 60, y: -70 };
  }

  // --- What it does ---

  bounds() {
    const c = this.card();
    const k = 1 / this.pixel;
    return { w: this.canvas.width, h: c.floor * k, x: c.x * k, y: c.y * k, cw: c.w * k, ch: c.h * k };
  }
  /** Somewhere new to be: mostly on the monitor, sometimes on the wall. */
  wander() {
    const b = this.bounds();
    const onScreen = Math.random() < 0.72;
    this.goal = onScreen
      ? { x: b.x + b.cw * (0.08 + Math.random() * 0.84), y: b.y + b.ch * (0.03 + Math.random() * 0.88) }
      : { x: 12 + Math.random() * (b.w - 24), y: 14 + Math.random() * Math.max(10, b.h - 24) };
    this.state = 'walk';
  }
  swing() {
    this.state = 'shoot';
    this.timer = 0.28;
    this.bored = 14 + Math.random() * 10;
  }
  next() {
    const b = this.bounds();
    const luck = Math.random();
    if (luck < 0.36) { this.state = 'pause'; this.timer = 1.2 + Math.random() * 2.6; this.trick = pick(['wave', 'look', 'rub']); }
    else if (luck < 0.5 && !this.web && b.y > 20) { this.state = 'toweb'; this.goal = { x: b.x + b.cw - 5, y: b.y - 3 }; }
    else if (luck < 0.66 && this.at.y < b.h * 0.45) { this.state = 'drop'; this.rope = { x: this.at.x, y: this.at.y, length: 2 }; this.reel = 30 + Math.random() * 45; this.down = true; this.speed = { x: 0, y: 0 }; }
    else this.wander();
  }

  crawl(dt, speed) {
    const want = Math.atan2(this.goal.y - this.at.y, this.goal.x - this.at.x);
    const turn = ((want - this.heading + Math.PI * 3) % TAU) - Math.PI;
    this.heading += clamp(turn, -5 * dt, 5 * dt);
    const pace = speed * (Math.abs(turn) > 1.2 ? 0.35 : 1);
    this.at.x += Math.cos(this.heading) * pace * dt;
    this.at.y += Math.sin(this.heading) * pace * dt;
    return far(this.at, this.goal) < 4;
  }

  /** Hangs from a point: gravity, a little drag, and a rope that can't stretch. */
  hang(dt, anchor, length) {
    this.speed.y += GRAVITY * dt;
    const drag = 0.55 ** dt;
    this.speed.x *= drag;
    this.speed.y *= drag;
    const x = this.at.x + this.speed.x * dt;
    const y = this.at.y + this.speed.y * dt;
    const d = Math.hypot(x - anchor.x, y - anchor.y) || 1;
    const k = d > length ? length / d : 1;
    const to = { x: anchor.x + (x - anchor.x) * k, y: anchor.y + (y - anchor.y) * k };
    const top = 420;
    this.speed = { x: clamp((to.x - this.at.x) / dt, -top, top), y: clamp((to.y - this.at.y) / dt, -top, top) };
    this.at = to;
    this.heading = Math.atan2(to.y - anchor.y, to.x - anchor.x);
  }

  live(dt) {
    const b = this.bounds();
    const { mouse } = this;
    mouse.still += dt;
    mouse.fast *= 0.02 ** dt;
    this.bored -= dt;
    if (this.emote && (this.emote.left -= dt) <= 0) this.emote = null;

    const walking = ['walk', 'pause', 'toweb', 'weave'].includes(this.state);
    if (walking && mouse.inside && mouse.fast > 7 && far(mouse, this.at) < 26) {
      const away = Math.atan2(this.at.y - mouse.y, this.at.x - mouse.x);
      this.goal = { x: clamp(this.at.x + Math.cos(away) * 80, 10, b.w - 10), y: clamp(this.at.y + Math.sin(away) * 80, 12, b.h - 8) };
      this.state = 'flee';
      this.timer = 1.1;
      this.emote = { rows: SHOCK, left: 0.7 };
    } else if (walking && this.bored < 0 && mouse.inside && mouse.still > 1.4 && mouse.still < 30 && mouse.y > 24 && far(mouse, this.at) > 24) {
      this.swing();
    }

    if (this.state === 'walk' || this.state === 'toweb') {
      if (!this.goal) this.wander();
      if (this.crawl(dt, WALK)) {
        if (this.state === 'toweb') {
          this.state = 'weave';
          this.web = { x: b.x + b.cw - 1, y: b.y, done: 0, age: 0 };
        } else this.next();
      }
    } else if (this.state === 'flee') {
      if (this.crawl(dt, RUN) || (this.timer -= dt) < 0) this.next();
    } else if (this.state === 'pause') {
      if ((this.timer -= dt) < 0) this.wander();
    } else if (this.state === 'weave') {
      this.web.done += dt / 7;
      const turn = this.web.done * 26;
      this.goal = { x: this.web.x + 5 + Math.cos(turn) * 9, y: this.web.y - 10 + Math.sin(turn) * 7 };
      this.crawl(dt, WALK * 0.9);
      if (this.web.done >= 1) this.wander();
    } else if (this.state === 'shoot') {
      this.heading = Math.atan2(mouse.y - this.at.y, mouse.x - this.at.x);
      if ((this.timer -= dt) < 0) {
        this.state = 'swing';
        this.timer = 9;
        this.rope = { mouse: true, length: far(mouse, this.at) };
        this.speed = { x: 0, y: 0 };
      }
    } else if (this.state === 'swing') {
      this.rope.length += (24 - this.rope.length) * (1 - 0.32 ** dt); // reels itself in
      this.hang(dt, mouse, this.rope.length);
      if ((this.timer -= dt) < 0 || !mouse.inside) { this.state = 'fall'; this.rope = null; this.timer = 0.35; }
    } else if (this.state === 'held') {
      this.hang(dt, mouse, this.rope.length);
    } else if (this.state === 'drop') {
      this.rope.length += (this.down ? 26 : -22) * dt;
      this.hang(dt, this.rope, Math.max(2, this.rope.length));
      if (this.down && this.rope.length > this.reel) { this.down = false; this.emote = Math.random() < 0.3 ? { rows: HEART, left: 1 } : null; }
      if (!this.down && this.rope.length < 3) { this.rope = null; this.wander(); }
    } else if (this.state === 'fall') { // a moment in the air, then it grabs on
      this.speed.y += GRAVITY * dt;
      this.at.x += this.speed.x * dt;
      this.at.y += this.speed.y * dt;
      if ((this.timer -= dt) < 0 || this.at.y > b.h - 6) { this.speed = { x: 0, y: 0 }; this.heading = Math.PI / 2; this.wander(); }
    }
    this.at.x = clamp(this.at.x, 8, b.w - 8);
    this.at.y = clamp(this.at.y, 6, Math.max(20, b.h - 4));
    if (this.web && (this.web.age += dt) > 60) this.web = null;
    this.walkFeet(dt);
  }

  walkFeet(dt) {
    const airborne = this.rope || this.state === 'fall';
    const moving = LEGS.map((leg, i) => {
      const curl = airborne ? 0.92 : 1;
      let a = this.heading + leg.angle;
      let reach = leg.reach * curl;
      if (this.state === 'pause' && this.trick === 'wave' && i % 4 === 0) { a -= leg.side * 0.35; reach += 2 + Math.sin(this.last / 90 + i) * 2.4; }
      if (this.state === 'pause' && this.trick === 'rub' && i % 4 === 0) { a = this.heading + leg.side * (0.12 + 0.12 * Math.sin(this.last / 60)); reach = 8; }
      return { x: this.at.x + Math.cos(a) * reach, y: this.at.y + Math.sin(a) * reach };
    });
    const busy = [0, 1].map((odd) => this.feet.some((f, i) => LEGS[i].odd === odd && f.step < 1));
    this.feet.forEach((foot, i) => {
      const rest = moving[i];
      const free = airborne || (this.state === 'pause' && i % 4 === 0 && this.trick !== 'look');
      if (free) { foot.x += (rest.x - foot.x) * Math.min(1, dt * 16); foot.y += (rest.y - foot.y) * Math.min(1, dt * 16); foot.step = 1; return; }
      if (foot.step < 1) {
        foot.step = Math.min(1, foot.step + dt * (this.state === 'flee' ? 22 : 9));
        foot.x = foot.from.x + (foot.to.x - foot.from.x) * foot.step;
        foot.y = foot.from.y + (foot.to.y - foot.from.y) * foot.step - Math.sin(foot.step * Math.PI) * 1.5;
      } else if (far(foot, rest) > 4 && (!busy[1 - LEGS[i].odd] || far(foot, rest) > 9)) {
        foot.from = { x: foot.x, y: foot.y };
        const ahead = { x: rest.x + (rest.x - foot.x) * 0.45, y: rest.y + (rest.y - foot.y) * 0.45 };
        foot.to = ahead;
        foot.step = 0;
      }
    });
  }

  // --- Drawing ---

  tick(now) {
    if (!this.on || this.still.matches) { this.running = false; this.clear(); return; }
    requestAnimationFrame(this.tick);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (document.hidden || dt <= 0) return;
    this.pixel = this.canvas.clientWidth < 560 ? 2 : 3; // smaller on a small monitor
    const w = Math.ceil(this.canvas.clientWidth / this.pixel);
    const h = Math.ceil(this.canvas.clientHeight / this.pixel);
    if (!w || !h) return;
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.live(dt);
    this.draw();
  }

  draw() {
    const g = this.canvas.getContext('2d');
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const dot = (x, y, c) => { g.fillStyle = PALETTE[c] ?? c; g.fillRect(Math.round(x), Math.round(y), 1, 1); };
    const line = (a, b, c, put = dot) => {
      const n = Math.max(1, Math.round(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))));
      for (let i = 0; i <= n; i++) put(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n, c);
    };
    const disc = (cx, cy, r, c, put = dot) => { for (let y = -Math.ceil(r); y <= r + 1; y++) for (let x = -Math.ceil(r); x <= r + 1; x++) if (Math.hypot(x, y) <= r) put(cx + x, cy + y, c); };
    const { at, heading, mouse } = this;

    if (this.web) {
      const { x, y, done, age } = this.web;
      const silk = age > 52 ? 'rgba(244,244,244,.25)' : 'rgba(244,244,244,.55)';
      const spokes = [-0.15, 0.32, 0.78, 1.25, 1.72].map((a) => ({ x: Math.cos(-a) * 27, y: Math.sin(-a) * 27 }));
      spokes.forEach((s, i) => { const k = clamp(done * 9 - i, 0, 1); if (k) line({ x, y }, { x: x + s.x * k, y: y + s.y * k }, silk); });
      for (let ring = 1; ring <= 5; ring++) {
        for (let i = 0; i < 4; i++) {
          if (done * 34 - 12 < ring * 4 + i - 4) continue;
          const [p, q] = [spokes[i], spokes[i + 1]].map((s) => ({ x: x + (s.x * ring) / 5.4, y: y + (s.y * ring) / 5.4 }));
          const sag = { x: (p.x + q.x) / 2 - (p.x + q.x - 2 * x) * 0.05, y: (p.y + q.y) / 2 - (p.y + q.y - 2 * y) * 0.05 };
          line(p, sag, silk);
          line(sag, q, silk);
        }
      }
    }
    const back = { x: at.x - Math.cos(heading) * 4, y: at.y - Math.sin(heading) * 4 };
    if (this.state === 'shoot') {
      const k = 1 - this.timer / 0.28;
      line(at, { x: at.x + (mouse.x - at.x) * k, y: at.y + (mouse.y - at.y) * k }, 'w');
    } else if (this.rope) line(this.rope.mouse ? mouse : this.rope, back, 'rgba(244,244,244,.85)');

    // Legs: from the body out to a knee, then down to the foot.
    const joint = (leg, foot) => {
      const hip = { x: at.x + Math.cos(heading + leg.angle) * 2.4, y: at.y + Math.sin(heading + leg.angle) * 2.4 };
      const mid = { x: (hip.x + foot.x) / 2, y: (hip.y + foot.y) / 2 };
      const out = Math.atan2(foot.y - at.y, foot.x - at.x) - leg.side * 0.9;
      return [hip, { x: mid.x + Math.cos(out) * 2.6, y: mid.y + Math.sin(out) * 2.6 - 1 }];
    };
    // The shape first, then a rim around all of it at once, so legs stay whole.
    const head = { x: at.x + Math.cos(heading) * 2.6, y: at.y + Math.sin(heading) * 2.6 };
    const shape = new Map();
    const mark = (x, y) => shape.set(`${Math.round(x)},${Math.round(y)}`, [Math.round(x), Math.round(y)]);
    LEGS.forEach((leg, i) => {
      const [hip, knee] = joint(leg, this.feet[i]);
      line(hip, knee, null, mark);
      line(knee, this.feet[i], null, mark);
    });
    disc(back.x, back.y, 4.3, null, mark);
    disc(head.x, head.y, 2.9, null, mark);
    for (const [x, y] of shape.values()) for (const [i, j] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) if (!shape.has(`${x + i},${y + j}`)) dot(x + i, y + j, EDGE);
    for (const [x, y] of shape.values()) dot(x, y, BLACK);
    disc(head.x, head.y, 3.4, EDGE); // where the head ends
    disc(head.x, head.y, 2.9, BLACK);
    for (const [i, j] of [[-2, -1], [-2, -2], [-1, -2]]) dot(back.x + i, back.y + j, 'd'); // a shine on its back
    // Eyes look at the pointer, and shut now and then.
    const gaze = mouse.inside ? Math.atan2(mouse.y - head.y, mouse.x - head.x) : heading;
    const shut = this.last % 4100 < 130;
    for (const side of [-1, 1]) {
      const ex = head.x + Math.cos(heading) * 1.2 - Math.sin(heading) * side * 1.7;
      const ey = head.y + Math.sin(heading) * 1.2 + Math.cos(heading) * side * 1.7;
      if (shut) { dot(ex, ey, 'd'); continue; }
      for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) dot(Math.round(ex) + i - 0.4, Math.round(ey) + j - 0.4, 'w');
      dot(Math.round(ex) - 0.4 + (Math.cos(gaze) > 0 ? 1 : 0), Math.round(ey) - 0.4 + (Math.sin(gaze) > 0 ? 1 : 0), 'k');
    }
    if (this.emote) {
      const { rows, left } = this.emote;
      const lift = Math.min(4, (1.3 - left) * 5);
      rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') dot(at.x + 6 + i, at.y - 15 - lift + j, c); }));
    }
  }
}
