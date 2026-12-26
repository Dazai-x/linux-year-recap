// A small GIF encoder: colours, ordered dithering, LZW, and frames that store
// only what changed. Written here so the animation is made in the browser, with
// no library and nothing uploaded. No DOM in this file.

const CLEAR = 255; // palette slot that means "leave this pixel alone"
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];

/**
 * Picks up to 255 colours by median cut.
 * @param {Uint8ClampedArray[]} images RGBA pixels to sample
 * @returns {Uint8Array} 256 RGB triples
 */
export function buildPalette(images) {
  const counts = new Map();
  for (const data of images) {
    for (let i = 0; i < data.length; i += 4) {
      const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
      const bin = counts.get(key);
      if (bin) { bin.n++; bin.r += data[i]; bin.g += data[i + 1]; bin.b += data[i + 2]; }
      else counts.set(key, { n: 1, r: data[i], g: data[i + 1], b: data[i + 2] });
    }
  }
  // The square root keeps small bright things, like text, from losing to the big dark background.
  const colors = [...counts.values()].map(({ n, r, g, b }) => ({ c: [r / n, g / n, b / n], n: Math.sqrt(n) }));
  const measure = (list) => {
    const range = [0, 1, 2].map((k) => {
      let [lo, hi] = [255, 0];
      for (const { c } of list) { if (c[k] < lo) lo = c[k]; if (c[k] > hi) hi = c[k]; }
      return hi - lo;
    });
    const axis = range.indexOf(Math.max(...range));
    return { list, axis, score: list.length > 1 ? range[axis] * list.reduce((s, x) => s + x.n, 0) ** 0.6 : 0 };
  };
  const boxes = [measure(colors)];
  while (boxes.length < CLEAR) {
    const at = boxes.reduce((best, box, i) => (box.score > boxes[best].score ? i : best), 0);
    const { list, axis, score } = boxes[at];
    if (!score) break;
    list.sort((x, y) => x.c[axis] - y.c[axis]);
    const half = list.reduce((s, x) => s + x.n, 0) / 2;
    let [cut, sum] = [0, 0];
    while (cut < list.length - 1 && sum < half) sum += list[cut++].n;
    cut = Math.max(1, cut);
    boxes.splice(at, 1, measure(list.slice(0, cut)), measure(list.slice(cut)));
  }
  const palette = new Uint8Array(768);
  boxes.forEach(({ list }, i) => {
    const weight = list.reduce((s, x) => s + x.n, 0) || 1;
    for (let k = 0; k < 3; k++) palette[i * 3 + k] = Math.round(list.reduce((s, x) => s + x.c[k] * x.n, 0) / weight);
  });
  return palette;
}

export class GifEncoder {
  /** @param {Uint8Array} palette from buildPalette() */
  constructor(width, height, palette) {
    this.w = width;
    this.h = height;
    this.palette = palette;
    this.bytes = new Uint8Array(1 << 18);
    this.size = 0;
    this.nearest = new Int16Array(1 << 18).fill(-1); // 6 bits a channel, filled in as needed
    this.shown = null; // palette numbers on screen
    this.held = new Uint8ClampedArray(width * height * 3); // the true colour each pixel was last set to
    this.pending = null;
    this.next = new Uint16Array(4096 * 256);
    this.text('GIF89a');
    this.word(width);
    this.word(height);
    this.push(0xf7, 0, 0, ...palette);
    this.push(0x21, 0xff, 11);
    this.text('NETSCAPE2.0');
    this.push(3, 1, 0, 0, 0); // loop for ever
  }

  push(...values) {
    if (this.size + values.length > this.bytes.length) {
      const bigger = new Uint8Array(this.bytes.length * 2);
      bigger.set(this.bytes);
      this.bytes = bigger;
    }
    for (const v of values) this.bytes[this.size++] = v;
  }
  word(v) { this.push(v & 255, v >> 8); }
  text(s) { this.push(...[...s].map((c) => c.charCodeAt(0))); }

  match(r, g, b) {
    const key = ((r >> 2) << 12) | ((g >> 2) << 6) | (b >> 2);
    let best = this.nearest[key];
    if (best >= 0) return best;
    let least = Infinity;
    const p = this.palette;
    for (let i = 0; i < CLEAR; i++) {
      const [dr, dg, db] = [p[i * 3] - r, p[i * 3 + 1] - g, p[i * 3 + 2] - b];
      const d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
      if (d < least) { least = d; best = i; }
    }
    return (this.nearest[key] = best);
  }

  /**
   * @param {Uint8ClampedArray} data RGBA pixels of the whole picture
   * @param {number} delay milliseconds this frame stays
   */
  add(data, delay) {
    const { w, h, held } = this;
    const first = !this.shown;
    const shown = (this.shown ??= new Uint8Array(w * h).fill(CLEAR));
    const diff = new Uint8Array(w * h).fill(CLEAR);
    let [x0, y0, x1, y1] = [w, h, -1, -1];
    const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
        // Ignore changes too small to see. The glow makes thousands of them.
        if (!first && Math.abs(r - held[i * 3]) + Math.abs(g - held[i * 3 + 1]) + Math.abs(b - held[i * 3 + 2]) < 14) continue;
        held[i * 3] = r;
        held[i * 3 + 1] = g;
        held[i * 3 + 2] = b;
        const d = (BAYER[((y & 7) << 3) | (x & 7)] - 31.5) * 0.16;
        const index = this.match(clamp(r + d) | 0, clamp(g + d) | 0, clamp(b + d) | 0);
        if (index === shown[i]) continue;
        shown[i] = diff[i] = index;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) { // nothing new: the last frame just stays longer
      if (this.pending) this.pending.delay += delay;
      return;
    }
    this.flush();
    this.pending = { diff, x0, y0, fw: x1 - x0 + 1, fh: y1 - y0 + 1, delay };
  }

  flush() {
    const f = this.pending;
    if (!f) return;
    this.pending = null;
    this.push(0x21, 0xf9, 4, 0x05); // keep the picture, slot 255 is see-through
    this.word(Math.round(f.delay / 10));
    this.push(CLEAR, 0, 0x2c);
    [f.x0, f.y0, f.fw, f.fh].forEach((v) => this.word(v));
    this.push(0, 8);
    this.compress(f);
  }

  /** Variable-length LZW, packed into blocks of up to 255 bytes. */
  compress({ diff, x0, y0, fw, fh }) {
    const { next, w } = this;
    const used = [];
    let [bits, width, code] = [0, 9, 258];
    let held = 0;
    let block = [];
    const put = (value) => {
      held |= value << bits;
      bits += width;
      while (bits >= 8) {
        block.push(held & 255);
        held >>>= 8;
        bits -= 8;
        if (block.length === 255) { this.push(255, ...block); block = []; }
      }
    };
    put(256);
    let prefix = -1;
    for (let y = y0; y < y0 + fh; y++) {
      for (let i = y * w + x0; i < y * w + x0 + fw; i++) {
        const pixel = diff[i];
        if (prefix < 0) { prefix = pixel; continue; }
        const key = (prefix << 8) | pixel;
        if (next[key]) { prefix = next[key]; continue; }
        put(prefix);
        if (code < 4096) {
          next[key] = code;
          used.push(key);
          if (code === 1 << width && width < 12) width++;
          code++;
        } else {
          put(256);
          for (const k of used) next[k] = 0;
          used.length = 0;
          [width, code] = [9, 258];
        }
        prefix = pixel;
      }
    }
    put(prefix);
    put(257);
    if (bits) block.push(held & 255);
    if (block.length) this.push(block.length, ...block);
    this.push(0);
    for (const k of used) next[k] = 0;
  }

  /** @returns {Uint8Array} the finished file */
  finish() {
    this.flush();
    this.push(0x3b);
    return this.bytes.slice(0, this.size);
  }
}

export const BLINK = 560; // milliseconds the cursor stays on, and then off
export const caretAt = (t, typeAt) => t >= typeAt || t < typeAt - 640 || t >= typeAt - 320; // one blink before typing

/**
 * The film: which moment of a scene each frame shows, and for how long. The
 * prompt waits, the command is typed, the card prints, then the cursor blinks.
 * @param {{typing: number[], duration: number}} scene
 * @param {number} blinks how long the finished card stays, in half-seconds or so
 * @returns {{t: number, delay: number, caret: boolean}[]}
 */
export function filmstrip({ typing: [typeAt, printAt], duration }, blinks = 9) {
  const frames = [
    { t: typeAt - 1, delay: 420, caret: true },
    { t: typeAt - 1, delay: 320, caret: false },
    { t: typeAt - 1, delay: 320, caret: true },
  ];
  for (let t = typeAt; t < duration; t += t < printAt ? 46 : 74) frames.push({ t, delay: 80, caret: true });
  for (let i = 0; i < blinks; i++) frames.push({ t: Infinity, delay: BLINK, caret: i % 2 === 0 });
  return frames;
}
