// What stands in the room: a window, a shelf, a cat, a keyboard and the rest.
//
// Every thing is drawn with a colour from the palette and a brightness from 0 to
// 9, and then lit by how close it is to the screen. Where the things go depends on the space around the monitor,
// so a phone gets an almost bare desk and a wallpaper gets the whole room.

import { PALETTE } from '../pixels.js';

export const HUES = Object.keys(PALETTE);
const hueOf = Object.fromEntries(HUES.map((c, i) => [c, i]));

// In the drawings below, a digit is a brightness and the letter map gives its colour.
const CAT = {
  colors: { 1: ['o', 6], 2: ['o', 8], 3: ['D', 5], 4: ['w', 9], 5: ['k', 0], 6: ['m', 8] },
  rows: [
    '...................1....1....',
    '..................161..161...',
    '.......1131131....1111111....',
    '....11131131131131313131311..',
    '...1311131131131111551155111.',
    '..11311131131131131144644111.',
    '.1131113113113111311444444111',
    '.1111111111111111111114441111',
    '22222222222222222222222222222',
  ],
};
const PENGUIN = {
  colors: { 1: ['e', 3], 8: ['o', 9], 9: ['w', 9], 7: ['w', 9] },
  rows: ['...1111...', '..111111..', '..171171..', '..118811..', '.11999911.', '1199999911', '1199999911', '1199999911', '1199999911', '1119999111', '.11999911.', '.88811888.'],
};
const MUG = {
  colors: { 8: ['r', 9], 2: ['D', 3], 7: ['r', 9], 6: ['r', 7], 4: ['r', 6], 3: ['r', 4], 0: ['r', 3], 9: ['w', 9] },
  rows: ['.8888888888....', '88222222226....', '78888888866666.', '7644444443..06.', '7649949943..06.', '7649999943..06.', '7644999443..06.', '76444944436660.', '7644444443000..', '7644444443.....', '.66444433......'],
};
const FLOPPY = {
  colors: { 7: ['s', 8], 4: ['b', 7], 9: ['w', 9], 1: ['k', 1], 6: ['a', 8] },
  rows: ['777777777777777', '744444444444447', '744999999999447', '744911111199447', '744999999999447', '744444444444447', '744466666644447', '744461166644447', '777777777777777'],
};

/**
 * Puts the furniture in a room from lightRoom().
 * @param room gets its light changed, and `solid`, `hue` and `live` added
 * @param {{right?: number, front?: number, open?: boolean}} [o] right: where the room ends, front:
 *   where the free part of the desk ends, open: whether there is something to lie on
 */
export function furnish(room, { right = room.w, front = room.h - 5, open = true } = {}) {
  const { light, w, h, card, desk } = room;
  const solid = new Uint8Array(w * h); // these pixels are flat, without dither
  const hue = new Uint8Array(w * h); // and this is their colour, as an index in HUES
  const edge = card.x + card.w;
  const bottom = card.y + card.h;
  const live = { sky: null, clock: null, cat: null, steam: null };
  Object.assign(room, { solid, hue, live });

  const lit = (x, y) => {
    const far = Math.hypot(Math.max(0, card.x - x, x - edge), Math.max(0, card.y - y, y - bottom));
    return 0.46 + 0.74 * Math.exp(-far / (card.h * 0.32));
  };
  const put = (x, y, d, c = 'a') => {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= Math.min(w, right) || y >= h) return;
    const i = y * w + x;
    solid[i] = 1;
    hue[i] = hueOf[c];
    light[i] = (d / 9) * lit(x, y);
  };
  const box = (x, y, bw, bh, d, c) => { for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) put(x + i, y + j, d, c); };
  const sprite = ({ rows, colors }, x, y) => rows.forEach((row, j) => [...row].forEach((n, i) => { if (n !== '.') put(x + i, y + j, colors[n][1], colors[n][0]); }));
  const stroke = (x0, y0, x1, y1, d, c) => {
    const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) put(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, d, c);
  };
  const noise = (n) => Math.abs((Math.sin(n * 12.9898) * 43758.5453) % 1);

  const [leftRoom, rightRoom, above] = [card.x, right - edge, card.y];

  // --- On the wall ---
  function window(x, y, ww, wh) {
    box(x - 3, y - 3, ww + 6, wh + 6, 7, 'W');
    box(x - 2, y - 2, ww + 4, wh + 4, 4, 'W');
    box(x, y, ww, wh, 7, 'n');
    for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) if (Math.hypot(i, j) < 5.4) put(x + ww - 13 + i, y + 11 + j, Math.hypot(i + 2, j - 1) < 1.6 ? 7 : 9, 'y'); // the moon
    // A town at night, with a few people still up
    for (let b = 0, bx = x; bx < x + ww; b++) {
      const bw = 7 + Math.floor(noise(b + 3) * 8);
      const top = y + wh * (0.42 + noise(b + 9) * 0.3);
      for (let i = 0; i < bw && bx + i < x + ww; i++) for (let j = Math.round(top); j < y + wh; j++) put(bx + i, j, i === bw - 1 ? 2 : 4, b % 2 ? 'e' : 'p');
      for (let k = 0; k < 5; k++) if (noise(b * 7 + k) > 0.5) put(Math.min(x + ww - 1, bx + 2 + Math.floor(noise(b + k * 3) * (bw - 4))), top + 3 + Math.floor(noise(b * 5 + k) * (wh * 0.24)), 9, k % 3 ? 'y' : 'o');
      bx += bw;
    }
    for (let k = 0; k < 9; k++) put(x + noise(k + 40) * ww, y + noise(k + 60) * wh * 0.36, k % 3 ? 6 : 9, 'w');
    live.sky = { x, y, w: ww, h: Math.floor(wh * 0.4), bars: [x + Math.floor(ww / 2), y + Math.floor(wh * 0.45)] };
    box(x + Math.floor(ww / 2) - 1, y, 2, wh, 7, 'W');
    box(x, y + Math.floor(wh * 0.45), ww, 2, 7, 'W');
    box(x - 6, y + wh + 3, ww + 12, 3, 9, 'W');
  }

  function shelf(x, y, sw, second) {
    box(x, y, sw, 2, 9, 'W');
    box(x, y + 2, sw, 1, 5, 'D');
    for (const bx of [x + 5, x + sw - 7]) stroke(bx, y + 3, bx, y + 7, 6, 'D');
    let bx = x + 3;
    const end = x + sw - (second ? 4 : 18);
    for (let n = second ? 20 : 0; bx < end - 5; n++) {
      const bw = 3 + Math.floor(noise(n + 1) * 3);
      const bh = 12 + Math.floor(noise(n + 5) * 9);
      const shade = 5 + Math.floor(noise(n + 11) * 3);
      const color = 'rbgyspotmtlvo'[(n * 5) % 13];
      if (noise(n + 17) > 0.86) { bx += 5; continue; }
      box(bx, y - bh, bw, bh, shade, color);
      stroke(bx, y - bh, bx, y - 1, Math.min(9, shade + 2), color);
      if (bw > 3) { put(bx + 2, y - bh + 3, 9, 'w'); put(bx + 2, y - bh + 4, 9, 'w'); }
      bx += bw + (noise(n + 23) > 0.7 ? 1 : 0);
    }
    if (!second) sprite(PENGUIN, x + sw - 14, y - PENGUIN.rows.length);
    else { // a plant that outgrew its place
      const px = x + sw - 10;
      box(px, y - 6, 8, 6, 7, 'T');
      for (const [k, length] of [[0, 17], [3, 24], [6, 13], [8, 20]]) for (let j = 0; j < length; j++) put(px + k + Math.sin(j * 0.5 + k) * 1.4, y - 7 + j, j % 3 ? 6 : 8, 'g');
    }
  }

  const wide = leftRoom >= 84;
  if (wide) window(Math.round(leftRoom / 2) - 34, card.y + 2, 62, 78);
  else if (above >= 26) window(card.x + 10, Math.max(7, above - 58), Math.min(66, Math.round(card.w * 0.3)), 74);

  if (rightRoom >= 104) {
    const sw = Math.min(108, rightRoom - 26);
    const sx = edge + Math.round((rightRoom - sw) / 2);
    shelf(sx, card.y + 26, sw, false);
    if (card.h > 130) shelf(sx, card.y + 66, sw, true);
  } else if (above >= 40) {
    const sw = Math.min(110, Math.round(card.w * 0.42));
    shelf(edge - sw - 8, above - 15, sw, false);
  }
  if (above >= 24) {
    const r = Math.min(9, Math.floor(above / 3));
    const [x, y] = [Math.round(card.x + card.w * (wide ? 0.5 : 0.43)), Math.max(r + 3, above - 16 - r)];
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot(i, j); if (d <= r + 0.3) put(x + i, y + j, d > r - 1 ? 8 : 9, d > r - 1 ? 'r' : 'w'); }
    for (let n = 0; n < 4; n++) put(x + Math.round(Math.sin((n * Math.PI) / 2) * (r - 2)), y - Math.round(Math.cos((n * Math.PI) / 2) * (r - 2)), 5, 'd');
    live.clock = { x, y, r };
  }
  // It is warm up there. When the window is closed, the desk has to do.
  if (above >= 13) {
    const x = Math.round(card.x + card.w * 0.64);
    const y = (open ? above : desk + 2) - CAT.rows.length + 1;
    sprite(CAT, x, y);
    live.cat = { x, y };
  }

  // --- On the desk, beside the monitor ---
  const ground = Math.min(h - 6, bottom + 5);
  if (leftRoom >= 19) {
    const px = Math.max(3, card.x - Math.min(30, 16 + leftRoom * 0.2));
    for (let n = 0; n < 11; n++) {
      const lean = -1.15 + n * 0.23;
      const length = (20 + noise(n + 2) * 17) * (n > 8 ? 0.62 : 1); // no long arms behind the monitor
      for (let s = 0; s < length; s++) {
        const t = s / length;
        const x = px + 6 + Math.sin(lean) * s * (0.6 + t * 0.7);
        const y = ground - 11 - Math.cos(lean * 0.9) * s + t * t * 8;
        const d = 2 + Math.round(3 * (n / 10)) + (s % 4 === 0 ? 1 : 0);
        put(x, y, d + 1, 'g');
        if (t > 0.15 && t < 0.85) put(x + 1, y, d + 3, n % 3 ? 'g' : 'l');
      }
    }
    for (let j = 0; j < 12; j++) box(px + Math.floor(j / 5), ground - 11 + j, 13 - 2 * Math.floor(j / 5), 1, j < 2 ? 9 : 6, 'T');
    for (let j = 0; j < 12; j++) put(px + 12 - Math.floor(j / 5), ground - 11 + j, 9, 'T');
  }
  if (rightRoom >= 40) { // a lamp, switched off
    const x = edge + Math.min(rightRoom - 14, 34);
    box(x - 8, ground - 2, 17, 3, 6, 't');
    box(x - 8, ground - 2, 5, 1, 9, 't');
    stroke(x, ground - 3, x + 7, ground - 28, 5);
    stroke(x - 1, ground - 3, x + 6, ground - 28, 8);
    stroke(x + 7, ground - 28, x - 9, ground - 47, 5);
    stroke(x + 6, ground - 28, x - 10, ground - 47, 8);
    for (let j = 0; j < 9; j++) box(x - 14 - j, ground - 49 + j, 6 + j * 2, 1, j > 6 ? 9 : 7, 't');
  }
  if (rightRoom >= 24) {
    const [x, y] = [edge + 6, Math.min(h - 13, ground + 2)];
    sprite(MUG, x, y - 6);
    live.steam = { x: x + 3, y: y - 7 };
  }

  // --- On the desk, in front of it ---
  const space = front - bottom;
  if (space >= 30) {
    const cx = card.x + card.w / 2;
    const rows = 5;
    const kw = Math.min(150, card.w * 0.56);
    const top = bottom + Math.min(12, Math.round((space - 25) / 2));
    const mouse = [cx + kw / 2 + 15, top + 7];
    for (let j = 0; j < 25; j++) { // the case, wider towards the front
      const half = kw / 2 + 2 + j * 0.24;
      for (let x = Math.round(cx - half); x <= cx + half; x++) put(x, top + j, j === 0 ? 9 : j > 22 ? 4 : 6, 'B');
    }
    for (let r = 0; r < rows; r++) {
      const half = kw / 2 - 1 + r * 0.95;
      const y = top + 2 + r * 4;
      const keys = r === rows - 1 ? [0.1, 0.1, 0.1, 0.4, 0.1, 0.1, 0.1] : Array.from({ length: 14 }, (_, k) => (k === (r === 0 ? 13 : 0) && r ? 1.5 : 1));
      const sum = keys.reduce((a, b) => a + b, 0);
      let x = cx - half;
      keys.forEach((k, n) => {
        const width = (k / sum) * half * 2;
        const cap = r === 0 && n === 0 ? 'r' : r === 2 && n === 13 ? 'o' : r === 0 && n > 9 ? 's' : 'w';
        for (let i = 0; i < Math.max(1, Math.round(x + width) - Math.round(x) - 1); i++) { put(Math.round(x) + i, y, 9, cap); put(Math.round(x) + i, y + 1, 7, cap); put(Math.round(x) + i, y + 2, 4, cap); }
        x += width;
      });
    }
    for (let j = 0; j < 14; j++) {
      const half = 5 * Math.sqrt(1 - ((j - 6.5) / 7.4) ** 2);
      for (let i = -half; i <= half; i++) put(mouse[0] + i, mouse[1] + j, j < 2 ? 9 : i < -half + 1.5 ? 8 : 7, 'B');
    }
    stroke(mouse[0], mouse[1] + 1, mouse[0], mouse[1] + 5, 3, 'd');
    const fx = cx - kw / 2 - 30;
    if (fx > 2) {
      for (let n = 0; n < 4; n++) box(fx + (n % 2 ? 1 : 0), top + 13 - n * 2, 17, 2, n % 2 ? 7 : 8, 'rgyo'[n]);
      sprite(FLOPPY, fx + 1, top - 1);
    }
    const nx = mouse[0] + 14;
    if (nx + 20 < Math.min(right, w)) { // a note to self
      for (let j = 0; j < 17; j++) box(nx + Math.round((16 - j) * 0.14), top + 3 + j, 17, 1, 8, 'y');
      for (const [j, len] of [[4, 11], [7, 9], [10, 12], [13, 6]]) box(nx + 4, top + 3 + j, len, 1, 5, 'D');
    }
  }
  // Cut every thing out with a dark line, so it stands clear of the dither.
  const shapes = solid.slice();
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!shapes[i] && (shapes[i - 1] || shapes[i + 1] || shapes[i - w] || shapes[i + w])) { solid[i] = 1; hue[i] = 0; light[i] = 0; }
    }
  }
  return room;
}

/**
 * The parts that move: the stars, the clock's hands, the cat's breathing.
 * @param {(x: number, y: number, color: string, shade?: number) => void} set
 *   shade goes from 0 to 3, and 3 is the brightest
 */
export function animate({ live }, set, t, date) {
  if (live.sky) {
    const { x, y, w, h, bars } = live.sky;
    const star = (sx, sy, shade) => { if (Math.abs(x + sx - bars[0]) > 1 && y + sy !== bars[1]) set(x + sx, y + sy, 'w', shade); };
    for (let n = 0; n < 14; n++) {
      const [sx, sy] = [Math.floor((n * 23.7 + 5) % w), Math.floor((n * 11.3 + 2) % h)];
      if (sx > w - 20 && sy < 18) continue; // the moon is there
      star(sx, sy, Math.sin(t * 0.7 + n * 2.1) > 0.2 ? 3 : 2);
    }
    const flight = t % 47; // make a wish
    if (flight < 0.8) for (let k = 0; k < 6; k++) { const s = flight * 34 - k * 1.4; if (s > 0 && s < w - 8 && s * 0.45 + 3 < h) star(Math.floor(4 + s), Math.floor(3 + s * 0.45), k < 2 ? 3 : 2); }
  }
  if (live.clock) {
    const { x, y, r } = live.clock;
    const minutes = date.getHours() * 60 + date.getMinutes();
    const hand = (turn, length, color) => { for (let s = 0; s <= length; s++) set(x + Math.round(Math.sin(turn * 2 * Math.PI) * s), y - Math.round(Math.cos(turn * 2 * Math.PI) * s), color, 3); };
    hand(minutes / 720, r * 0.45, 'k');
    hand(minutes / 60, r * 0.72, 'k');
    set(x, y, 'r', 3);
  }
  if (live.cat) {
    const { x, y } = live.cat;
    if (Math.sin(t * 1.1) > 0.35) for (let i = 7; i < 14; i++) set(x + i, y + 1, 'o', 2); // breathing in
    if (t % 19 < 0.35) { set(x + 19, y - 1, 'o', 2); set(x + 24, y - 1, 'o', 2); } // an ear twitches
  }
  if (live.steam) {
    const { x, y } = live.steam;
    for (let s = 1; s < 18; s++) {
      for (const lane of [0, 1]) {
        if ((s * 7 + lane * 3 + Math.floor(t * 1.5) * 5) % 17 < s) continue;
        set(x + lane * 3 + Math.sin(s * 0.42 - t * 0.8 + lane * 2) * (0.6 + s * 0.09), y - s, 'w', s < 9 ? 2 : 1);
      }
    }
  }
}
