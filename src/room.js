// The room behind the page. Four calm backgrounds, all in the colours of the
// systems on the card, all slow enough to forget about:
//
//   silk   wide folds of light that drift like fabric (the default)
//   light  the card's own glow on a dark wall, breathing
//   lines  thin contour lines, like a map or a quiet oscilloscope
//   logo   silk, with the ASCII logo woven in very faintly
//
// The light is worked out on a tiny grid and stretched over the window. That is
// what makes it soft, and it keeps a full-screen animation cheap.
const CELL = 12; // one grid point covers 12 screen pixels
const COLS = 56;
const ROWS = 24;
const NIGHT = [7, 8, 13];
const PACE = 0.5; // the speed of everything. A fold of silk takes about two minutes to pass

export const BACKDROPS = { silk: 'Silk', light: 'Glow', lines: 'Lines', logo: 'Logo' };

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const css = ([r, g, b], a) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
const lerp = (a, b, t) => a + (b - a) * t;
const blend = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
/** The same share of the distance per second, whatever the frame rate. */
const ease = (dt, ms) => 1 - Math.exp(-dt / ms);
/** A fixed random number for a place, from 0 to 1. */
const grain = (i) => Math.abs((Math.sin(i * 12.9898) * 43758.5453) % 1);

/** Centres a merged logo in the fixed background grid, as plain characters. */
function toCells({ w, h, rows }) {
  const left = Math.floor((COLS - w) / 2);
  const top = Math.floor((ROWS - h) / 2);
  return Array.from({ length: COLS * ROWS }, (_, i) => rows[Math.floor(i / COLS) - top]?.[(i % COLS) - left]?.c ?? '');
}

export class Room {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {MediaQueryList} still prefers-reduced-motion
   * @param {() => DOMRect} card where the card is, for "light"
   */
  constructor(canvas, still, card) {
    this.canvas = canvas;
    this.still = still;
    this.card = card;
    this.field = document.createElement('canvas');
    this.art = document.createElement('canvas');
    this.mode = 'silk';
    this.colors = this.target = [[63, 220, 255], [92, 157, 255], [160, 91, 255]];
    this.changedAt = 0;
    this.scenes = [];
    this.at = 0;
    this.from = this.to = Array(COLS * ROWS).fill('');
    this.morphAt = 0;
    this.pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
    this.last = this.seen = 0;
    this.pace = 16; // how long the browser takes per frame, smoothed
    this.tick = this.tick.bind(this);
    addEventListener('pointermove', (e) => {
      this.pointer.tx = e.clientX / innerWidth;
      this.pointer.ty = e.clientY / innerHeight;
    }, { passive: true });
    addEventListener('resize', () => this.redraw());
    still.addEventListener('change', () => requestAnimationFrame(this.tick));
    requestAnimationFrame(this.tick);
  }

  /** With reduced motion there is no loop, so changes are drawn on the spot. */
  redraw() {
    if (!this.still.matches) return;
    this.colors = this.target;
    this.from = this.to;
    this.draw(0);
  }

  setMode(mode) {
    this.mode = mode;
    this.last = 0;
    this.redraw();
  }

  /** @param {string[]} hexes three colours. The light eases over to them one after another. */
  setColors(hexes) {
    this.target = hexes.map(rgb);
    this.changedAt = performance.now();
    this.redraw();
  }

  /** @param merged a list of merged logos to wander between */
  setArt(merged) {
    const now = performance.now();
    this.from = this.to;
    this.scenes = merged.map(toCells);
    this.at = 0;
    this.to = this.scenes[0];
    this.morphAt = now;
    this.redraw();
  }

  tick(now) {
    if (this.still.matches) return;
    requestAnimationFrame(this.tick);
    this.pace = lerp(this.pace, Math.min(200, now - this.seen), 0.05);
    this.seen = now;
    // Slow movement needs few frames, and a struggling computer gets fewer still.
    if (now - this.last < (this.pace > 40 ? 90 : 40)) return;
    const dt = Math.min(120, now - this.last);
    this.last = now;
    if (now - this.morphAt > 26000 && this.scenes.length) {
      this.from = this.to;
      this.at = (this.at + 1) % this.scenes.length;
      this.to = this.scenes[this.at];
      this.morphAt = now;
    }
    this.colors = this.colors.map((c, i) => (now - this.changedAt > i * 600 ? blend(c, this.target[i], ease(dt, 1300)) : c));
    this.pointer.x = lerp(this.pointer.x, this.pointer.tx, ease(dt, 1500));
    this.pointer.y = lerp(this.pointer.y, this.pointer.ty, ease(dt, 1500));
    this.draw(now);
  }

  draw(now) {
    const { canvas, mode } = this;
    const scale = mode === 'lines' ? 1 : 3; // thin lines need every pixel, soft light doesn't
    const w = Math.ceil(innerWidth / scale);
    const h = Math.ceil(innerHeight / scale);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const t = (now / 1000) * PACE;
    this.light(t);
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(this.field, 0, 0, w, h);
    if (mode === 'lines') this.lines(g, w, h, t);
    if (mode === 'logo') {
      this.weave(now);
      g.drawImage(this.art, 0, 0, w, h);
    }
  }

  /** Works out the light at every grid point. */
  light(t) {
    const { field, colors: [a, b, c], pointer: p, mode } = this;
    const w = Math.ceil(innerWidth / CELL);
    const h = Math.ceil(innerHeight / CELL);
    if (field.width !== w || field.height !== h) { field.width = w; field.height = h; }
    const g = field.getContext('2d');
    const image = g.createImageData(w, h);
    const out = image.data;
    const aspect = w / h;
    const strength = { silk: 1, light: 0.16, lines: 0.3, logo: 0.75 }[mode];
    const box = mode === 'light' ? this.card() : null;
    const lamp = box && { x: (box.x + box.width / 2) / innerHeight, y: (box.y + box.height / 2) / innerHeight, w: box.width / 2 / innerHeight, h: box.height / 2 / innerHeight };
    const breath = 1 + 0.07 * Math.sin(t * 0.42);
    const lean = [(p.x - 0.5) * 0.5, (p.y - 0.5) * 0.4];

    for (let y = 0, i = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++, i += 4) {
        const u = (x / h);
        // Two bent axes. Slow waves of different lengths never line up twice.
        const m = u * 1.25 + lean[0] + 0.42 * Math.sin(v * 2.3 + t * 0.061) + 0.17 * Math.sin(v * 4.6 - t * 0.043 + u * 1.4);
        const n = v * 1.7 + lean[1] + 0.38 * Math.sin(u * 1.8 - t * 0.052) + 0.15 * Math.sin(u * 3.9 + t * 0.037);
        const fold = (wave) => { const s = 0.5 + 0.5 * Math.sin(wave); return s * s * s * s; };
        const fa = fold(m * 2.2 + n * 1.5 + t * 0.047) * 0.44 * strength;
        const fb = fold(m * 1.6 - n * 2.4 - t * 0.039 + 2.1) * 0.42 * strength;
        const fc = fold(n * 3.1 - m * 1.2 + t * 0.033 + 4.4) * 0.4 * strength;
        const near = Math.exp(-(((u / aspect - p.x) * aspect) ** 2 + (v - p.y) ** 2) * 9) * 0.1; // a little warmth under the pointer
        let [ka, kb, kc] = [fa + near, fb, fc];
        if (lamp) {
          const dx = Math.max(0, Math.abs(u - lamp.x) - lamp.w * 0.9);
          const dy = Math.max(0, Math.abs(v - lamp.y) - lamp.h * 0.9);
          const glow = Math.exp(-Math.hypot(dx, dy) * 4.6) * 0.62 * breath;
          const side = 0.5 + 0.5 * Math.sin(Math.atan2(v - lamp.y, u - lamp.x) + t * 0.05);
          ka += glow * (1 - side * 0.75);
          kb += glow * side * 0.6;
          kc += glow * Math.max(0, v - lamp.y) * 0.9;
        }
        const speck = grain(i) - 0.5; // hides the steps between dark shades
        out[i] = NIGHT[0] + a[0] * ka + b[0] * kb + c[0] * kc + speck;
        out[i + 1] = NIGHT[1] + a[1] * ka + b[1] * kb + c[1] * kc + speck;
        out[i + 2] = NIGHT[2] + a[2] * ka + b[2] * kb + c[2] * kc + speck;
        out[i + 3] = 255;
      }
    }
    g.putImageData(image, 0, 0);
  }

  lines(g, w, h, t) {
    const { colors: [a, b, c], pointer: p } = this;
    const count = Math.round(h / 26);
    const stroke = g.createLinearGradient(0, 0, w, 0);
    stroke.addColorStop(0, css(a, 0.5));
    stroke.addColorStop(0.5, css(b, 0.42));
    stroke.addColorStop(1, css(c, 0.5));
    g.strokeStyle = stroke;
    g.lineWidth = 1;
    for (let i = -2; i < count + 3; i++) {
      const v = i / count;
      g.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(i * 0.7 + t * 0.12));
      g.beginPath();
      for (let x = -10; x <= w + 10; x += 10) {
        const u = x / h;
        const swell = 0.045 * Math.sin(u * 2.1 + v * 3 + t * 0.09) + 0.03 * Math.sin(u * 4.3 - v * 5 - t * 0.07) + 0.016 * Math.sin(u * 8.1 + v * 2 + t * 0.11);
        const lift = 0.05 * Math.exp(-(((x / w - p.x) * (w / h)) ** 2 + (v - p.y) ** 2) * 14) * (v < p.y ? -1 : 1);
        g.lineTo(x, (v + swell + lift) * h);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  /** The logo, faint and out of focus. Characters change one by one over ten seconds. */
  weave(now) {
    const { art, colors: [a, b, c] } = this;
    const w = Math.ceil(innerWidth / 9);
    const h = Math.ceil(innerHeight / 9);
    if (art.width !== w || art.height !== h) { art.width = w; art.height = h; }
    const g = art.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    const t = now / 1000;
    const ch = Math.max((h * 1.2) / ROWS, (w * 0.62) / (COLS / 2));
    const cw = ch / 2;
    g.translate(w * (0.5 - (this.pointer.x - 0.5) * 0.04), h * (0.5 - (this.pointer.y - 0.5) * 0.04));
    g.font = `700 ${cw / 0.6}px "JetBrains Mono", monospace`;
    const progress = this.still.matches ? 2 : (now - this.morphAt) / 10000;
    for (let i = 0; i < this.to.length; i++) {
      const turn = grain(i) * 0.9;
      const fade = Math.min(1, Math.abs(progress - turn) / 0.1); // out, then in again as the next one
      const char = progress > turn ? this.to[i] : this.from[i];
      if (!char || char === ' ') continue;
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      const wave = 0.5 + 0.5 * Math.sin(col * 0.16 + row * 0.3 - t * 0.35);
      const color = col < COLS / 2 ? blend(a, b, (col * 2) / COLS) : blend(b, c, (col * 2) / COLS - 1);
      g.fillStyle = css(blend(color, [255, 255, 255], 0.3), fade * (0.1 + 0.16 * wave));
      g.fillText(char, (col - COLS / 2) * cw, (row - ROWS / 2 + 0.8) * ch);
    }
  }
}
