// The live room behind the page. The light follows the monitor: it is dark
// while the tube is off, and the wall brightens as text appears on the screen.
import { drawRoom, lightRoom, rgb } from './card/dusk.js';

const PIXEL = 3; // one room pixel is this many screen pixels
const FRAME_MS = 80; // slow and a little stepped, like the thing it imitates

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (dt, ms) => 1 - Math.exp(-dt / ms);

export class Room {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {MediaQueryList} still prefers-reduced-motion
   * @param {() => {x: number, y: number, width: number, height: number, right: number, front: number, open?: boolean}} card
   *   where the monitor is, where the room ends on the right, and where the free part of the desk ends.
   *   `open: false` means that the window is closed, so nothing can lie on top of it
   */
  constructor(canvas, still, card) {
    this.canvas = canvas;
    this.still = still;
    this.card = card;
    this.on = true;
    this.color = this.target = [63, 220, 255];
    this.glow = 0;
    this.wanted = 1;
    this.lean = this.leanTo = 0;
    this.last = 0;
    this.key = '';
    this.tick = this.tick.bind(this);
    addEventListener('pointermove', (e) => { this.leanTo = e.clientX / innerWidth - 0.5; }, { passive: true });
    addEventListener('resize', () => this.redraw());
    still.addEventListener('change', () => requestAnimationFrame(this.tick));
    requestAnimationFrame(this.tick);
  }

  /** With reduced motion there is no loop, so changes are drawn on the spot. */
  redraw() {
    if (!this.still.matches) return;
    this.color = this.target;
    this.glow = this.wanted;
    this.lean = 0;
    this.draw(0);
  }

  /** Lights off leaves the room black. */
  setLight(on) { this.on = on; this.redraw(); }
  /** @param {string} hex the light eases over to this colour */
  setColor(hex) { this.target = rgb(hex); this.redraw(); }
  /** @param {number} level how bright the screen is, from 0 to 1 */
  setGlow(level) { this.wanted = level; }

  tick(now) {
    if (this.still.matches) return;
    requestAnimationFrame(this.tick);
    if (now - this.last < FRAME_MS) return;
    const dt = Math.min(200, now - this.last);
    this.last = now;
    this.color = this.color.map((v, i) => lerp(v, this.target[i], ease(dt, 700)));
    this.glow = lerp(this.glow, this.wanted, ease(dt, 260));
    this.lean = lerp(this.lean, this.leanTo, ease(dt, 900));
    this.draw(now / 1000);
  }

  draw(t) {
    const { canvas } = this;
    const w = Math.ceil(innerWidth / PIXEL);
    const h = Math.ceil(innerHeight / PIXEL);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const g = canvas.getContext('2d');
    if (!this.on) { g.fillStyle = '#0b0c0f'; g.fillRect(0, 0, w, h); return; }
    const box = this.card();
    // The light leans a few pixels towards the pointer. Whole steps, so the grain holds still.
    const shift = Math.round(this.lean * 14);
    const card = { x: Math.round(box.x / PIXEL) + shift, y: Math.round(box.y / PIXEL), w: Math.round(box.width / PIXEL), h: Math.round(box.height / PIXEL) };
    const space = { right: Math.round((box.right ?? innerWidth) / PIXEL), front: Math.round((box.front ?? innerHeight) / PIXEL), open: box.open ?? true };
    const key = [w, h, ...Object.values(card), ...Object.values(space)].join();
    if (key !== this.key) {
      this.key = key;
      this.room = lightRoom(w, h, card, space);
      this.image = g.createImageData(w, h);
    }
    drawRoom(this.image, this.room, this.color, { glow: this.glow, t });
    g.putImageData(this.image, 0, 0);
  }
}
