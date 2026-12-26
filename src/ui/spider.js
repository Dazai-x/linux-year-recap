// The resident spider. It lives on the upper frame of the monitor. From there it
// slips behind the monitor, peeks over the edge and climbs back, or takes a walk
// on the wall. It spins a web now and then, and has opinions about your mouse: it
// hides from sudden moves, and swings over on a thread when the pointer rests.
// You can pick it up. It stays off the screen, so the card is never covered.
//
// Its canvas lies either in front of the monitor or behind it. It only changes
// sides while the spider stands clear of the monitor, so nothing ever jumps.
//
// Legs are not animated by hand. Every foot stands still until its body has
// moved too far away, and then steps to where it should be.
import { PALETTE } from '../pixels.js';

const WALK = 24; // spider pixels a second
const RUN = 95; // at this speed it stops up to 6 pixels early
const CLEAR = 17; // this far from the monitor, no leg touches it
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
   * @param {() => {x: number, y: number, w: number, h: number, brow: number, floor: number}} card
   *   the monitor inside the canvas, how thick its upper frame is, and how far down the spider
   *   may walk, in screen pixels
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
    this.fresh = true; // it hasn't made its entrance yet
    this.goal = null; // { x, y, speed?, behind?, wait?, trick?, call? }
    this.plan = []; // the goals after this one
    this.behind = false; // is it on the far side of the monitor?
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
    const near = Boolean(this.running && p.inside && !this.hidden() && far(p, this.at) < 12 && !e.target.closest?.('button, a, dialog'));
    document.documentElement.classList.toggle('near', near);
  }
  touch(e) {
    if (!this.running || e.target.closest?.('button, a, input, select, textarea, label, dialog, .panel')) return;
    this.look(e);
    if (this.hidden() || far(this.mouse, this.at) > 13) {
      if (this.mouse.inside && this.state !== 'held' && !this.onScreen(this.mouse)) this.swing(); // a click calls it over
      return;
    }
    e.preventDefault();
    this.behind = false;
    this.plan = [];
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
    return { w: this.canvas.width, h: c.floor * k, x: c.x * k, y: c.y * k, cw: c.w * k, ch: c.h * k, brow: c.brow * k };
  }
  /** How far a point is outside the monitor. Less than zero is over it. */
  gap(p, b = this.bounds()) { return Math.max(b.x - p.x, p.x - b.x - b.cw, b.y - p.y, p.y - b.y - b.ch); }
  isClear(b) { return this.gap(this.at, b) >= CLEAR - 2; }
  hidden() { return this.behind && this.gap(this.at) < 0; }

  /** A point beyond one side of the monitor: `along` goes from 0 to 1, `out` is the distance. */
  beside(side, along, out, b = this.bounds()) {
    const flat = side === 'top' || side === 'bottom';
    const far1 = side === 'right' || side === 'bottom';
    const x = flat ? b.x + b.cw * along : far1 ? b.x + b.cw + out : b.x - out;
    const y = flat ? (far1 ? b.y + b.ch + out : b.y - out) : b.y + b.ch * along;
    return { x, y };
  }
  /** The sides it can walk around. Under the monitor there is not always room. */
  sides(b) { return ['top', 'left', 'right', ...(b.h - b.y - b.ch > CLEAR + 4 ? ['bottom'] : [])]; }
  /** The nearest way off the monitor. */
  exit(b) {
    const out = { left: this.at.x - b.x, right: b.x + b.cw - this.at.x, top: this.at.y - b.y, bottom: b.y + b.ch - this.at.y };
    const side = this.sides(b).reduce((x, y) => (out[y] < out[x] ? y : x));
    const along = side === 'top' || side === 'bottom' ? (this.at.x - b.x) / b.cw : (this.at.y - b.y) / b.ch;
    return { side, along: clamp(along, 0.06, 0.94), distance: out[side] };
  }
  /** Is a point over the part of the monitor that shows the card? */
  onScreen(p, b = this.bounds()) { return p.x > b.x && p.x < b.x + b.cw && p.y > b.y + b.brow && p.y < b.y + b.ch; }
  /** Its path along the upper frame. On a thin frame it walks on top instead, so no leg hangs over the card. */
  ledge(b) { return b.y + clamp(b.brow - 9, -8, 5); }
  onLedge(b, along = 0.04 + Math.random() * 0.92) { return { x: b.x + b.cw * along, y: this.ledge(b), behind: false }; }
  /** A free spot on the wall or the desk, or nothing on a small screen. */
  onWall(b) {
    const strips = [
      [12, b.w - 12, 12, b.y - CLEAR], [12, b.w - 12, b.y + b.ch + CLEAR, b.h - 6],
      [12, b.x - CLEAR, 12, b.h - 8], [b.x + b.cw + CLEAR, b.w - 12, 12, b.h - 8],
    ].filter(([x0, x1, y0, y1]) => x1 - x0 > 4 && y1 - y0 > 4);
    if (!strips.length) return null;
    const [x0, x1, y0, y1] = pick(strips);
    return { x: x0 + Math.random() * (x1 - x0), y: y0 + Math.random() * (y1 - y0), behind: true };
  }

  follow(plan) {
    this.plan = plan;
    this.step();
  }
  step() {
    this.goal = this.plan.shift();
    if (!this.goal) { this.next(); return; }
    if (this.goal.behind !== undefined && (this.isClear() || this.hidden())) this.behind = this.hidden() ? true : this.goal.behind;
    this.state = this.goal.speed ? 'flee' : 'walk';
    this.timer = 16; // nothing is this far away, so by then it is lost
  }

  /** From behind the monitor: look over the top, come out, and climb onto the upper frame. */
  climbOver(b, along = 0.08 + Math.random() * 0.84) {
    const plan = [
      { ...this.beside('top', along, -9, b), behind: true },
      { ...this.beside('top', along, 1, b), behind: true, wait: 1.3 + Math.random() * 1.4, trick: 'look' },
      { ...this.beside('top', along, CLEAR + 1, b), behind: true },
      this.onLedge(b, along),
    ];
    if (Math.random() > 0.35) return plan;
    // Sometimes it looks around the side first.
    const side = along < 0.5 ? 'left' : 'right';
    const height = 0.12 + Math.random() * 0.3;
    return [-9, 1, -12].map((out) => ({ ...this.beside(side, height, out, b), behind: true, ...(out > 0 && { wait: 1.4, trick: 'look' }) })).concat(plan);
  }
  /** The first thing anyone sees of it is a pair of eyes over the monitor. */
  enter(b) {
    this.fresh = false;
    this.at = this.beside('top', 0.3, -12, b);
    this.behind = true;
    this.heading = -Math.PI / 2;
    for (const foot of this.feet) Object.assign(foot, { ...this.at, step: 1 });
    this.follow(this.climbOver(b, 0.3).slice(-3));
  }
  /** The window closed or opened around it. One that opens, opens in front of it. */
  moved() {
    if (this.fresh || this.state === 'held') return;
    Object.assign(this, { web: null, rope: null, behind: true, speed: { x: 0, y: 0 }, emote: { rows: SHOCK, left: 0.9 } });
    this.follow(this.climbOver(this.bounds()));
  }
  /** Over the top and out of sight, as fast as eight legs go. */
  hide(b) {
    const along = clamp((this.at.x - b.x) / b.cw, 0.06, 0.94);
    this.follow([
      ...(this.behind ? [] : [{ ...this.beside('top', along, CLEAR + 5, b), speed: RUN }]),
      { ...this.beside('top', along, -14, b), behind: true, speed: RUN, wait: 1.6 + Math.random() * 1.5, trick: 'look' },
      ...this.climbOver(b, along).slice(-3),
    ]);
  }

  /** Somewhere new to be: along the frame, around the back, or on the wall. */
  wander() {
    const b = this.bounds();
    const luck = Math.random();
    if (this.hidden()) { this.follow(this.climbOver(b)); return; }
    if (this.isClear(b)) {
      const wall = luck < 0.25 && this.onWall(b);
      this.follow(wall ? [wall] : this.climbOver(b));
      return;
    }
    if (!this.behind && this.at.y > this.ledge(b) + 6) { this.pullUp(b); return; }
    if (luck < 0.7) { this.follow([this.onLedge(b)]); return; }
    const along = clamp((this.at.x - b.x) / b.cw, 0.04, 0.96);
    const wall = luck > 0.9 && this.onWall(b);
    const way = (along < 0.5 ? 1 : -1) * (0.15 + Math.random() * 0.35); // comes back up not too far from here
    this.follow([this.beside('top', along, CLEAR + 1, b), ...(wall ? [wall] : this.climbOver(b, along + way))]);
  }
  /** Dropped in front of the card, it shoots a thread to the upper frame and leaves. */
  pullUp(b) {
    this.plan = [];
    this.state = 'drop';
    this.down = false;
    this.rope = { x: clamp(this.at.x, b.x + 8, b.x + b.cw - 8), y: this.ledge(b), length: 0, fast: true };
    this.rope.length = far(this.rope, this.at);
    this.speed = { x: 0, y: 0 };
  }
  /** Comes to the pointer: on foot along the frame, or on a thread through the room. */
  swing() {
    const b = this.bounds();
    const { mouse } = this;
    this.bored = 14 + Math.random() * 10;
    if (mouse.x > b.x && mouse.x < b.x + b.cw && this.gap(mouse, b) < 0) { // the pointer is on the frame
      const along = clamp((mouse.x - b.x) / b.cw, 0.04, 0.96);
      if (this.hidden() || this.isClear(b)) this.follow(this.climbOver(b, along).slice(-4).map((g) => ({ ...g, speed: RUN, wait: 0 })));
      else this.follow([{ ...this.onLedge(b, along), speed: RUN, wait: 1.6, trick: 'wave' }]);
      return;
    }
    if (!this.isClear(b)) { // it needs room to jump
      const { side, along } = this.behind ? this.exit(b) : { side: 'top', along: clamp((this.at.x - b.x) / b.cw, 0.04, 0.96) };
      this.follow([{ ...this.beside(side, along, CLEAR + 5, b), speed: RUN, call: true }]);
      return;
    }
    this.behind = true; // it swings past behind the monitor, not in front of the card
    this.plan = [];
    this.state = 'shoot';
    this.timer = 0.28;
  }
  next() {
    const b = this.bounds();
    if (this.hidden()) { this.wander(); return; }
    if (this.isClear(b)) this.behind = false;
    const luck = Math.random();
    const inView = this.at.x > 8 && this.at.x < b.w - 8 && this.at.y > 6;
    if (luck < 0.3 && inView) { this.state = 'pause'; this.timer = 1.2 + Math.random() * 2.6; this.trick = pick(['wave', 'look', 'rub']); }
    else if (luck < 0.4 && inView && !this.web && !this.behind && b.y > 20 && this.at.y < b.y + b.brow) { this.state = 'toweb'; this.goal = { x: b.x + b.cw - 5, y: Math.min(b.y - 3, this.ledge(b)) }; }
    else if (luck < 0.52 && inView && !this.behind && this.dropRoom(b) > 14) { this.state = 'drop'; this.rope = { x: this.at.x, y: this.at.y, length: 2 }; this.reel = Math.min(this.dropRoom(b), 30 + Math.random() * 45); this.down = true; this.speed = { x: 0, y: 0 }; }
    else this.wander();
  }

  /** How far it can hang down from here without getting in front of the monitor. */
  dropRoom(b) {
    const { x, y } = this.at;
    if (!this.isClear(b)) return 0;
    return (x < b.x - 9 || x > b.x + b.cw + 9 || y > b.y + b.ch ? b.h - 12 : b.y - 12) - y;
  }

  crawl(dt, speed) {
    const want = Math.atan2(this.goal.y - this.at.y, this.goal.x - this.at.x);
    const turn = ((want - this.heading + Math.PI * 3) % TAU) - Math.PI;
    const agile = speed > WALK ? 14 : 5;
    this.heading += clamp(turn, -agile * dt, agile * dt);
    const pace = speed * (Math.abs(turn) > 1.2 ? 0.35 : 1);
    this.at.x += Math.cos(this.heading) * pace * dt;
    this.at.y += Math.sin(this.heading) * pace * dt;
    return far(this.at, this.goal) < (speed > WALK ? 6 : 2.5);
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
    if (this.fresh && b.cw > 30) this.enter(b);
    mouse.still += dt;
    mouse.fast *= 0.02 ** dt;
    this.bored -= dt;
    if (this.emote && (this.emote.left -= dt) <= 0) this.emote = null;
    const from = this.at.y;

    const walking = ['walk', 'pause', 'toweb', 'weave'].includes(this.state);
    if (walking && !this.hidden() && mouse.inside && mouse.fast > 7 && far(mouse, this.at) < 26) {
      const away = this.at.x < mouse.x ? -1 : 1;
      const edge = this.at.x + away * 70;
      if (this.isClear(b)) {
        // On the wall it may run behind the monitor, and then it stays there for a bit.
        const angle = Math.atan2(this.at.y - mouse.y, this.at.x - mouse.x);
        this.behind = true;
        this.follow([{ x: clamp(this.at.x + Math.cos(angle) * 80, 10, b.w - 10), y: clamp(this.at.y + Math.sin(angle) * 80, 12, b.h - 8), speed: RUN, wait: 0.6, trick: 'look' }]);
      } else if (this.behind || Math.random() < 0.7 || edge < b.x + 8 || edge > b.x + b.cw - 8) this.hide(b);
      else this.follow([{ x: edge, y: this.ledge(b), speed: RUN, wait: 0.6, trick: 'look' }]);
      this.emote = { rows: SHOCK, left: 0.7 };
    } else if (walking && this.bored < 0 && mouse.inside && mouse.still > 1.4 && mouse.still < 30 && mouse.y > 8 && !this.onScreen(mouse, b) && far(mouse, this.at) > 24) {
      this.swing();
    }

    if (this.state === 'toweb') {
      if (this.crawl(dt, WALK)) {
        this.state = 'weave';
        this.web = { x: b.x + b.cw - 1, y: b.y, done: 0, age: 0 };
      }
    } else if (this.state === 'walk' || this.state === 'flee') {
      // Nobody sees it back there, so it doesn't dawdle.
      if (!this.goal) this.wander();
      else if (this.crawl(dt, this.goal.speed ?? (this.hidden() ? WALK * 1.9 : WALK)) || (this.timer -= dt) < 0) {
        const { wait, trick, call } = this.goal;
        if (call) this.swing();
        else if (wait) { this.state = 'pause'; this.timer = wait; this.trick = trick; }
        else this.step();
      }
    } else if (this.state === 'pause') {
      if ((this.timer -= dt) < 0) { if (this.plan.length) this.step(); else this.wander(); }
    } else if (this.state === 'weave') {
      this.web.done += dt / 7;
      const turn = this.web.done * 26;
      this.goal = { x: this.web.x + 5 + Math.cos(turn) * 9, y: Math.min(this.web.y - 10 + Math.sin(turn) * 7, this.ledge(b)) };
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
      // It reels itself in, and further when it would hang behind the monitor.
      const above = mouse.x > b.x - 9 && mouse.x < b.x + b.cw + 9 && mouse.y < b.y;
      const length = above ? clamp(b.y - 9 - mouse.y, 8, 24) : 24;
      this.rope.length += (length - this.rope.length) * (1 - 0.2 ** dt);
      this.hang(dt, mouse, this.rope.length);
      if ((this.timer -= dt) < 0 || !mouse.inside || this.gap(mouse, b) < 0) { this.state = 'fall'; this.rope = null; this.timer = 0.35; }
    } else if (this.state === 'held') {
      this.hang(dt, mouse, this.rope.length);
    } else if (this.state === 'drop') {
      this.rope.length += (this.down ? 26 : this.rope.fast ? -110 : -22) * dt;
      this.hang(dt, this.rope, Math.max(2, this.rope.length));
      if (this.down && this.rope.length > this.reel) { this.down = false; this.emote = Math.random() < 0.3 ? { rows: HEART, left: 1 } : null; }
      if (!this.down && this.rope.length < 3) { this.rope = null; this.speed = { x: 0, y: 0 }; this.wander(); }
    } else if (this.state === 'fall') { // a moment in the air, then it grabs on
      this.speed.y += GRAVITY * dt;
      this.at.x += this.speed.x * dt;
      this.at.y += this.speed.y * dt;
      if ((this.timer -= dt) < 0 || this.at.y > b.h - 6) { this.speed = { x: 0, y: 0 }; this.heading = Math.PI / 2; this.wander(); }
    }
    // On the frame it doesn't take a turn too wide and step onto the card.
    const low = this.ledge(b) + 1;
    if (['walk', 'flee', 'toweb', 'weave'].includes(this.state) && !this.behind && from <= low + 4 && this.at.x > b.x - 6 && this.at.x < b.x + b.cw + 6) this.at.y = Math.min(this.at.y, Math.max(low, from));
    // On foot it may leave the picture for a moment to get around the monitor.
    const over = ['walk', 'flee', 'pause'].includes(this.state) ? CLEAR + 9 : 0;
    this.at.x = clamp(this.at.x, 8 - over, b.w - 8 + over);
    this.at.y = clamp(this.at.y, 6 - over, Math.max(20, b.h - 4));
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
    this.canvas.classList.toggle('behind', this.behind);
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
      const spokes = [0.04, 0.41, 0.78, 1.16, 1.53].map((a) => ({ x: Math.cos(-a) * 27, y: Math.sin(-a) * 27 }));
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
