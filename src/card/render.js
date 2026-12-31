// Draws a scene on a canvas: a CRT monitor or a terminal window. The live
// preview, the PNG and the GIF run the same code. Text is only ever drawn with
// fillText, so nothing from a history file can become markup.
import { drawFrame, drawLight, FRAMES } from './frames.js';
import { mix } from './palette.js';
import { drawRoom, lightRoom, rgb } from './dusk.js';
import { pen } from './type.js';
import { drawCracks, drawDirt, shatter, shiftShards } from './wear.js';

export const LIVE = { glow: 0.8, scanline: 0.2, pitch: 3, dark: 0.5, strip: 3 };
// Softer, wider scanlines and less glow: these survive JPEG and downscaling.
export const EXPORT = { glow: 0.62, scanline: 0.12, pitch: 5, dark: 0.36, strip: 2 };
// bend: how far the edges of the glass bow. zoom: how much larger the middle is.
const GLASS = { flat: { bend: 0.007, zoom: 0, radius: 14 }, fisheye: { bend: 0.056, zoom: 0.11, radius: 46 } };
const CLEAN = { glow: 0.16, scanline: 0, dark: 0 }; // effects switched off

function layer(cache, name, w, h) {
  const c = (cache[name] ??= document.createElement('canvas'));
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  } else {
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
  }
  return c;
}

/**
 * Shrinks a picture by halves. Some browsers look at only four pixels for each
 * one they draw, so in one big step they miss most of a line of text, and its
 * glow comes out in patches.
 */
function shrink(cache, name, pic, w, h) {
  for (let i = 1; pic.width > w * 2 + 1; i++) {
    const half = layer(cache, `${name}-${i}`, Math.ceil(pic.width / 2), Math.ceil(pic.height / 2));
    half.getContext('2d').drawImage(pic, 0, 0, half.width, half.height);
    pic = half;
  }
  const small = layer(cache, name, w, h);
  small.getContext('2d').drawImage(pic, 0, 0, w, h);
  return small;
}

// Block characters are drawn as shapes, like a terminal does. Fonts leave gaps.
const QUADRANTS = { '▘': 1, '▝': 2, '▀': 3, '▖': 4, '▌': 5, '▞': 6, '▛': 7, '▗': 8, '▚': 9, '▐': 10, '▜': 11, '▄': 12, '▙': 13, '▟': 14, '█': 15 };
const SHADES = { '░': 0.3, '▒': 0.55, '▓': 0.8 };

function drawCell(g, c, x, y, w, h) {
  const dots = c.charCodeAt(0) - 0x2800; // braille: eight dots in two columns
  if (dots > 0 && dots < 256) {
    for (let d = 0; d < 8; d++) {
      if (!(dots & (1 << d))) continue;
      const col = d < 6 ? Math.floor(d / 3) : d - 6;
      const row = d < 6 ? d % 3 : 3;
      g.fillRect(x + (col * w) / 2, y + (row * h) / 4, w / 2 + 0.2, h / 4 + 0.2);
    }
    return true;
  }
  const bits = QUADRANTS[c] ?? (SHADES[c] ? 15 : 0);
  if (!bits) return false;
  const e = 0.35; // overlap, so neighbours join without hairlines
  const alpha = g.globalAlpha; // to put back as it was: Firefox rounds it, so dividing again would end up above 1, which it ignores
  g.globalAlpha = alpha * (SHADES[c] ?? 1);
  if (bits === 15) g.fillRect(x, y, w + e, h + e);
  else for (let q = 0; q < 4; q++) if (bits & (1 << q)) g.fillRect(x + (q % 2) * (w / 2), y + (q >> 1) * (h / 2), w / 2 + e, h / 2 + e);
  g.globalAlpha = alpha;
  return true;
}

function drawOps(g, scene, t, caret) {
  for (const op of scene.ops) {
    if (t < op.at || t >= op.until || (op.caret && !caret)) continue;
    const done = op.dur ? Math.min(1, (t - op.at) / op.dur) : 1;
    g.fillStyle = op.color ?? '#fff';
    if (op.kind === 'text') {
      const [plain, bold = plain] = op.light ? ['light'] : scene.font.faces;
      const { put, width } = pen(g, op.bold ? bold : plain, op.size);
      const str = op.str.slice(0, Math.ceil(op.str.length * done));
      g.save();
      g.translate(op.x, op.y);
      g.scale(1, op.stretch);
      if (scene.font.cols && !op.light) { // letters of any width, so whole words, as wide as planned
        g.scale(op.w / width(op.str), 1);
        put(str, 0, 0);
      } else {
        // One character per cell: a real terminal grid, and no ligatures. A little
        // room around it, so only letters that don't belong here get squeezed.
        const room = op.adv * 1.15;
        for (let i = 0; i < str.length; i++) {
          if (str[i] === ' ') continue;
          put(str[i], i * op.adv, 0, room);
          if (op.bold && bold === plain) put(str[i], i * op.adv + 0.6, 0, room);
        }
      }
      g.restore();
    } else if (op.kind === 'cells') {
      const { put } = pen(g, 'bold', op.cw / 0.6);
      for (const { c, x, color } of op.cells) {
        g.fillStyle = color;
        if (!drawCell(g, c, x, op.y, op.cw, op.ch)) put(c, x, op.y + op.ch * 0.76, op.cw * 1.15);
      }
    } else if (op.kind === 'caret') {
      const chars = op.stops.length - 1;
      const typed = Math.max(0, Math.min(chars, Math.ceil((chars * (t - op.from)) / op.dur)));
      if (caret || typed) g.fillRect(op.x + op.stops[typed], op.y, op.w, op.h);
    } else if (op.kind === 'rect') {
      g.fillRect(op.x, op.y, op.w, op.h);
    } else if (op.kind === 'bar') {
      const w = op.w * (1 - (1 - done) ** 3);
      for (let x = 0; x < w; x += op.cell) {
        const cell = Math.min(op.cell * 0.84, w - x);
        g.fillRect(op.back ? op.x + op.w - x - cell : op.x + x, op.y, cell, op.h);
      }
    } else if (op.kind === 'rise') {
      const h = op.h * (1 - (1 - done) ** 3);
      g.fillRect(op.x, op.y + op.h - h, op.w, h);
    } else if (op.kind === 'poly') {
      const grow = op.from ? 1 - (1 - done) ** 3 : 1;
      const [fx, fy] = op.from ?? [0, 0];
      g.beginPath();
      for (const [x, y] of op.points) g.lineTo(fx + (x - fx) * grow, fy + (y - fy) * grow);
      g.closePath();
      if (op.fill) {
        g.globalAlpha = op.solid ? 1 : 0.28;
        g.fillStyle = op.fill;
        g.fill();
      }
      if (op.stroke) {
        g.globalAlpha = op.alpha ?? 1;
        g.strokeStyle = op.stroke;
        g.lineWidth = op.width;
        g.stroke();
      }
      g.globalAlpha = 1;
    }
  }
}

/** The curved outline of the glass: a rounded rectangle pushed through the same bend as the picture. */
function glassPath(g, [x, y, w, h], bend, r, grow = 0) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const points = [];
  const corner = (px, py, from) => {
    for (let i = 0; i <= 8; i++) {
      const a = from + (i / 8) * (Math.PI / 2);
      points.push([px + Math.cos(a) * r, py + Math.sin(a) * r]);
    }
  };
  const edge = (ax, ay, bx, by) => { for (let i = 1; i < 24; i++) points.push([ax + ((bx - ax) * i) / 24, ay + ((by - ay) * i) / 24]); };
  corner(x + w - r, y + h - r, 0);
  edge(x + w - r, y + h, x + r, y + h);
  corner(x + r, y + h - r, Math.PI / 2);
  edge(x, y + h - r, x, y + r);
  corner(x + r, y + r, Math.PI);
  edge(x + r, y, x + w - r, y);
  corner(x + w - r, y + r, Math.PI * 1.5);
  edge(x + w, y + r, x + w, y + h - r);
  g.beginPath();
  for (const [px, py] of points) {
    const nx = (px - cx) / (w / 2);
    const ny = (py - cy) / (h / 2);
    g.lineTo(cx + (px - cx) * (1 - bend * ny * ny) + nx * grow, cy + (py - cy) * (1 - bend * nx * nx) + ny * grow);
  }
  g.closePath();
}

/**
 * Paints the room behind an exported card.
 * @param {number[]} card where the card goes: x, y, width, height
 * @param {number} pixel how many picture pixels one room pixel covers
 */
export function drawBackdrop(g, w, h, card, color, pixel) {
  const small = document.createElement('canvas');
  small.width = Math.ceil(w / pixel);
  small.height = Math.ceil(h / pixel);
  const [x, y, cw, ch] = card.map((v) => Math.round(v / pixel));
  const room = lightRoom(small.width, small.height, { x, y, w: cw, h: ch });
  const sg = small.getContext('2d');
  const image = sg.createImageData(small.width, small.height);
  drawRoom(image, room, rgb(color), { t: 40 });
  sg.putImageData(image, 0, 0);
  g.imageSmoothingEnabled = false;
  g.drawImage(small, 0, 0, small.width * pixel, small.height * pixel);
  g.imageSmoothingEnabled = true;
}

export class CardRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.cache = {};
    this.frameKey = '';
  }

  /**
   * @param scene from buildScene()
   * @param {{t?: number, width: number, crt?: object, backdrop?: boolean, flicker?: number, jitter?: number, caret?: boolean, lit?: boolean}} o
   *   t: milliseconds since power-on. Leave out for the finished card.
   *   width: output width in pixels.
   *   jitter: 0 to 1, how badly a cracked tube is losing its picture right now.
   *   caret: false while the cursor blinks off.
   *   lit: false when the tube is off and lights nothing.
   */
  draw(scene, { t = Infinity, width, crt = LIVE, backdrop = false, flicker = 1, jitter = 0, caret = true, lit = true }) {
    const { geo, pal } = scene;
    const frame = FRAMES[scene.frame];
    const fx = scene.effects ? crt : { ...crt, ...CLEAN };
    const lens = frame.crt ? GLASS[scene.fisheye ? 'fisheye' : 'flat'] : null;
    const k = width / geo.w;
    const W = Math.round(width);
    const H = Math.round(geo.h * k);
    const { canvas, cache } = this;
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    const glass = (g, grow = 0) => {
      if (frame.crt) return glassPath(g, geo.screen, lens.bend, lens.radius, grow);
      const r = frame.radius;
      g.beginPath();
      g.roundRect(...geo.screen, scene.frame === 'hypr' ? r : [0, 0, r, r]);
    };

    // The frame never moves, so it is drawn once and reused.
    const key = JSON.stringify([W, H, scene.frame, scene.fisheye, scene.wear, scene.sticker, scene.brand, pal.glows, pal.accent, scene.pentest, backdrop, lit]);
    if (key !== this.frameKey || !cache.frame) {
      const c = layer(cache, 'frame', W, H).getContext('2d');
      c.setTransform(k, 0, 0, k, 0, 0);
      drawFrame(c, scene, geo, glass, lit);
      this.frameKey = key;
    }
    const g = canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    if (backdrop) {
      const look = `${W}x${H}${pal.accent}${geo.outer}`;
      if (look !== this.backdropKey) {
        this.backdropKey = look;
        drawBackdrop(layer(cache, 'backdrop', W, H).getContext('2d'), W, H, geo.outer.map((v) => v * k), pal.accent, Math.max(2, Math.round(k * 3)));
      }
      g.drawImage(cache.backdrop, 0, 0);
    }
    g.drawImage(cache.frame, 0, 0);

    const [sx, sy, sw, sh] = geo.screen;
    const pw = Math.round(sw * k);
    const ph = Math.round(sh * k);
    const power = Math.min(1, t / 420);

    // 1. Text on a clear layer.
    const text = layer(cache, 'text', pw, ph);
    const tg = text.getContext('2d');
    tg.setTransform(k, 0, 0, k, -sx * k, -sy * k);
    drawOps(tg, scene, t, caret);

    // 2. The picture: dark glass, bloom, then the text itself.
    const pic = layer(cache, 'picture', pw, ph);
    const pg = pic.getContext('2d');
    if (frame.crt) {
      const base = pg.createRadialGradient(pw / 2, ph / 2, 0, pw / 2, ph / 2, Math.max(pw, ph) * 0.62);
      base.addColorStop(0, mix(pal.screen, pal.accent, 0.07));
      base.addColorStop(1, pal.screen);
      pg.fillStyle = base;
    } else {
      pg.fillStyle = pal.bg ?? frame.bg;
      pg.globalAlpha = frame.alpha;
    }
    pg.fillRect(0, 0, pw, ph);
    pg.globalCompositeOperation = 'lighter';
    pg.imageSmoothingQuality = 'high';
    let small = text;
    [[4, 0.36], [9, 0.5], [22, 0.6]].forEach(([div, alpha]) => {
      // Shrinking and stretching is a cheap blur that works in every browser.
      small = shrink(cache, `bloom${div}`, small, Math.max(1, Math.round(pw / div)), Math.max(1, Math.round(ph / div)));
      pg.globalAlpha = Math.min(1, alpha * fx.glow * flicker);
      pg.drawImage(small, 0, 0, pw, ph);
    });
    pg.globalCompositeOperation = 'source-over';
    pg.globalAlpha = flicker;
    pg.drawImage(text, 0, 0);
    pg.globalAlpha = 1;

    g.save();
    g.setTransform(k, 0, 0, k, 0, 0);
    glass(g);
    g.clip();
    if (frame.crt) {
      g.fillStyle = '#040504';
      g.fillRect(sx, sy, sw, sh);
    }
    g.setTransform(1, 0, 0, 1, Math.round(sx * k), Math.round(sy * k));
    if (power < 1 && frame.crt) {
      // Switching on: a bright line opens into a picture.
      const open = Math.max(0.006, power ** 3);
      const wide = Math.min(1, power * 3);
      g.fillStyle = mix(pal.accent, '#ffffff', 0.7);
      g.globalAlpha = 1 - power * 0.8;
      g.fillRect((pw * (1 - wide)) / 2, (ph * (1 - open)) / 2, pw * wide, ph * open);
      g.globalAlpha = 1;
    } else if (lens) {
      this.bendOnto(g, pic, pw, ph, lens, fx.strip, scene.wear === 'none' ? null : { k, jitter, gap: scene.wear === 'cracked' ? scene.gap : -1 });
    } else {
      g.drawImage(pic, 0, 0);
    }

    // 4. Scanlines, dark corners and a reflection on the glass.
    if (scene.effects) {
      const pitch = Math.max(2, Math.round(fx.pitch * Math.max(k, 0.7)));
      g.fillStyle = `rgba(0,0,0,${fx.scanline})`;
      for (let y = 0; y < ph; y += pitch) g.fillRect(0, y, pw, pitch / 2);
      g.save();
      g.scale(1, ph / pw);
      const shade = g.createRadialGradient(pw / 2, pw / 2, pw * 0.38, pw / 2, pw / 2, pw * 0.74);
      shade.addColorStop(0, 'rgba(0,0,0,0)');
      shade.addColorStop(1, `rgba(0,0,0,${fx.dark})`);
      g.fillStyle = shade;
      g.fillRect(0, 0, pw, pw);
      g.restore();
    }
    if (scene.wear !== 'none') this.breakGlass(g, scene, pw, ph, k, power === 1);
    if (frame.crt) {
      const shine = g.createLinearGradient(0, 0, pw * 0.5, ph * 0.9);
      shine.addColorStop(0, 'rgba(255,255,255,.08)');
      shine.addColorStop(0.35, 'rgba(255,255,255,.02)');
      shine.addColorStop(0.36, 'rgba(255,255,255,0)');
      g.fillStyle = shine;
      g.fillRect(0, 0, pw, ph);
    }
    g.restore();

    g.setTransform(k, 0, 0, k, 0, 0);
    if (frame.crt) drawLight(g, geo, t > 60);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Dirt on an old tube. On a cracked one, shards push the picture out of place too. */
  breakGlass(g, scene, pw, ph, k, lit) {
    const { cache } = this;
    const [sx, sy, sw, sh] = scene.geo.screen;
    const cracked = scene.wear === 'cracked';
    const key = `${sw}x${sh}@${k}${cracked}`;
    if (this.damageKey !== key) {
      this.damageKey = key;
      this.broken = shatter(sw, sh);
      const d = layer(cache, 'damage', pw, ph).getContext('2d');
      d.setTransform(k, 0, 0, k, 0, 0);
      drawDirt(d, sw, sh);
      if (cracked) drawCracks(d, this.broken);
    }
    if (lit && cracked) {
      const copy = layer(cache, 'copy', pw, ph);
      copy.getContext('2d').drawImage(this.canvas, Math.round(sx * k), Math.round(sy * k), pw, ph, 0, 0, pw, ph);
      shiftShards(g, copy, this.broken, k);
    }
    g.drawImage(cache.damage, 0, 0);
  }

  /**
   * 3. The fish-eye: rows, then columns, are squeezed more towards the edges,
   * while the middle is spread out. Two passes of thin strips are fast enough
   * to animate, and need no WebGL.
   */
  bendOnto(g, pic, pw, ph, { bend, zoom }, strip, tired) {
    const bent = layer(this.cache, 'bent', pw, ph);
    const bg = bent.getContext('2d');
    bg.imageSmoothingQuality = g.imageSmoothingQuality = 'low'; // strips are drawn almost one to one
    const source = (n) => n * (1 - zoom * (1 - n * n)); // which part of the picture lands at n, from -1 to 1
    for (let y = 0; y < ph; y += strip) {
      const n = (y + strip / 2 - ph / 2) / (ph / 2);
      const w = pw * (1 - bend * n * n);
      const top = ((source((2 * y) / ph - 1) + 1) * ph) / 2;
      const end = ((source(Math.min(1, (2 * (y + strip)) / ph - 1)) + 1) * ph) / 2;
      let slip = 0;
      if (tired) { // a tired tube can't hold its lines straight
        const v = y / ph;
        slip = tired.k * (0.9 * Math.sin(v * 23) + 0.6 * Math.sin(v * 61) + 7 * Math.exp(-(((v - tired.gap) / 0.006) ** 2)) + tired.jitter * 26 * Math.sin(v * 9 + tired.jitter * 7) * Math.exp(-(((v - tired.jitter) / 0.16) ** 2)));
      }
      bg.drawImage(pic, 0, top, pw, Math.max(0.5, end - top), (pw - w) / 2 + slip, y, w, strip);
    }
    for (let x = 0; x < pw; x += strip) {
      const n = (x + strip / 2 - pw / 2) / (pw / 2);
      const h = ph * (1 - bend * n * n);
      const left = ((source((2 * x) / pw - 1) + 1) * pw) / 2;
      const end = ((source(Math.min(1, (2 * (x + strip)) / pw - 1)) + 1) * pw) / 2;
      g.drawImage(bent, left, 0, Math.max(0.5, end - left), ph, x, (ph - h) / 2, strip, h);
    }
  }
}

/** A small flat picture of a merged logo, for buttons. */
export function drawIcon(canvas, merged, ink, height) {
  const cell = height / merged.h;
  canvas.height = Math.round(height);
  canvas.width = Math.ceil((merged.w * cell) / 2);
  const g = canvas.getContext('2d');
  merged.rows.forEach((row, y) => row.forEach((c, x) => {
    if (!c) return;
    g.globalAlpha = " .'`,-:;\"_".includes(c.c) ? 0.42 : 1; // light characters look lighter
    g.fillStyle = ink(c);
    if (!drawCell(g, c.c, (x * cell) / 2, y * cell, cell / 2, cell)) g.fillRect((x * cell) / 2, y * cell, cell / 2 + 0.6, cell + 0.6);
  }));
}
