// What stands in the room: a window, a shelf, a cat, a keyboard and the rest.
//
// Every thing is drawn with brightness from 0 to 9, and then lit by how close it
// is to the screen. Where the things go depends on the space around the monitor,
// so a phone gets an almost bare desk and a wallpaper gets the whole room.

const CAT = [
  '...................1....1....',
  '..................121..121...',
  '.......1111111....1111111....',
  '....11111111111111111111111..',
  '...1111111111111111133113311.',
  '..11111111111111111111144111.',
  '.1111111111111111111111111111',
  '.1111111111111111111111111111',
  '11111111111111111111111111111',
];
const PENGUIN = [
  '...1111...',
  '..111111..',
  '..191191..',
  '..118811..',
  '.11999911.',
  '1199999911',
  '1199999911',
  '1199999911',
  '1199999911',
  '1119999111',
  '.11999911.',
  '.88811888.',
];
const MUG = [
  '.8888888888....',
  '88222222226....',
  '78888888866666.',
  '7644444443..06.',
  '7644444443..06.',
  '7644444443..06.',
  '7644444443..06.',
  '76444444436660.',
  '7644444443000..',
  '7644444443.....',
  '.66444433......',
];
const FLOPPY = [
  '777777777777777',
  '744444444444447',
  '744999999999447',
  '744911111199447',
  '744999999999447',
  '744444444444447',
  '744466666644447',
  '744461166644447',
  '777777777777777',
];

/**
 * Puts the furniture in a room from lightRoom().
 * @param room gets its light changed, and `solid` and `live` added
 * @param {{right?: number, front?: number}} [o] right: where the room ends, front:
 *   where the free part of the desk ends
 */
export function furnish(room, { right = room.w, front = room.h - 5 } = {}) {
  const { light, w, h, card, desk } = room;
  const solid = new Uint8Array(w * h); // these pixels are flat, without dither
  const edge = card.x + card.w;
  const bottom = card.y + card.h;
  const live = { snow: null, clock: null, cat: null, steam: null };
  Object.assign(room, { solid, live });

  const lit = (x, y) => {
    const far = Math.hypot(Math.max(0, card.x - x, x - edge), Math.max(0, card.y - y, y - bottom));
    return 0.46 + 0.74 * Math.exp(-far / (card.h * 0.32));
  };
  const put = (x, y, d) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= Math.min(w, right) || y >= h) return;
    const i = y * w + x;
    solid[i] = 1;
    light[i] = (d / 9) * lit(x, y);
  };
  const box = (x, y, bw, bh, d) => { for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) put(x + i, y + j, d); };
  const sprite = (rows, x, y) => rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') put(x + i, y + j, Number(c)); }));
  const stroke = (x0, y0, x1, y1, d) => {
    const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) put(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, d);
  };
  const noise = (n) => Math.abs((Math.sin(n * 12.9898) * 43758.5453) % 1);

  const [leftRoom, rightRoom, above] = [card.x, right - edge, card.y];

  // --- On the wall ---
  function window(x, y, ww, wh) {
    box(x - 3, y - 3, ww + 6, wh + 6, 5);
    box(x - 2, y - 2, ww + 4, wh + 4, 2);
    box(x, y, ww, wh, 0);
    // A town at night, with a few people still up
    for (let b = 0, bx = x; bx < x + ww; b++) {
      const bw = 7 + Math.floor(noise(b + 3) * 8);
      const top = y + wh * (0.42 + noise(b + 9) * 0.3);
      for (let i = 0; i < bw && bx + i < x + ww; i++) for (let j = Math.round(top); j < y + wh; j++) put(bx + i, j, i === bw - 1 ? 0 : 2.4);
      for (let k = 0; k < 5; k++) if (noise(b * 7 + k) > 0.5) put(Math.min(x + ww - 1, bx + 2 + Math.floor(noise(b + k * 3) * (bw - 4))), top + 3 + Math.floor(noise(b * 5 + k) * (wh * 0.24)), 9);
      bx += bw;
    }
    for (let k = 0; k < 9; k++) put(x + noise(k + 40) * ww, y + noise(k + 60) * wh * 0.36, k % 3 ? 4 : 8);
    live.snow = { x, y, w: ww, h: wh, bars: [x + Math.floor(ww / 2), y + Math.floor(wh * 0.45)] };
    box(x + Math.floor(ww / 2) - 1, y, 2, wh, 5);
    box(x, y + Math.floor(wh * 0.45), ww, 2, 5);
    box(x - 6, y + wh + 3, ww + 12, 3, 8);
  }

  function shelf(x, y, sw, second) {
    box(x, y, sw, 2, 8);
    box(x, y + 2, sw, 1, 1);
    for (const bx of [x + 5, x + sw - 7]) stroke(bx, y + 3, bx, y + 7, 4);
    let bx = x + 3;
    const end = x + sw - (second ? 4 : 18);
    for (let n = second ? 20 : 0; bx < end - 5; n++) {
      const bw = 3 + Math.floor(noise(n + 1) * 3);
      const bh = 12 + Math.floor(noise(n + 5) * 9);
      const shade = 2 + Math.floor(noise(n + 11) * 5);
      if (noise(n + 17) > 0.86) { bx += 5; continue; }
      box(bx, y - bh, bw, bh, shade);
      stroke(bx, y - bh, bx, y - 1, Math.min(9, shade + 2));
      if (bw > 3) { put(bx + 2, y - bh + 3, 9); put(bx + 2, y - bh + 4, 9); }
      bx += bw + (noise(n + 23) > 0.7 ? 1 : 0);
    }
    if (!second) sprite(PENGUIN, x + sw - 14, y - PENGUIN.length);
    else { // a plant that outgrew its place
      const px = x + sw - 10;
      box(px, y - 6, 8, 6, 5);
      for (const [k, length] of [[0, 17], [3, 24], [6, 13], [8, 20]]) for (let j = 0; j < length; j++) put(px + k + Math.sin(j * 0.5 + k) * 1.4, y - 7 + j, j % 3 ? 5 : 7);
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
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot(i, j); if (d <= r + 0.3) put(x + i, y + j, d > r - 1 ? 8 : 3); }
    for (let n = 0; n < 4; n++) put(x + Math.round(Math.sin((n * Math.PI) / 2) * (r - 2)), y - Math.round(Math.cos((n * Math.PI) / 2) * (r - 2)), 8);
    live.clock = { x, y, r };
  }
  // It is warm up there.
  if (above >= 13) {
    const x = Math.round(card.x + card.w * 0.64);
    sprite(CAT, x, above - CAT.length + 1);
    live.cat = { x, y: above - CAT.length + 1 };
  }

  // --- On the desk, beside the monitor ---
  const ground = Math.min(h - 6, bottom + 5);
  if (leftRoom >= 19) {
    const px = Math.max(3, card.x - Math.min(30, 16 + leftRoom * 0.2));
    for (let n = 0; n < 11; n++) {
      const lean = -1.15 + n * 0.23;
      const length = 20 + noise(n + 2) * 17;
      for (let s = 0; s < length; s++) {
        const t = s / length;
        const x = px + 6 + Math.sin(lean) * s * (0.6 + t * 0.7);
        const y = ground - 11 - Math.cos(lean * 0.9) * s + t * t * 8;
        const d = 2 + Math.round(3 * (n / 10)) + (s % 4 === 0 ? 1 : 0);
        put(x, y, d);
        if (t > 0.15 && t < 0.85) put(x + 1, y, d + 2);
      }
    }
    for (let j = 0; j < 12; j++) box(px + Math.floor(j / 5), ground - 11 + j, 13 - 2 * Math.floor(j / 5), 1, j < 2 ? 7 : 4);
    for (let j = 0; j < 12; j++) put(px + 12 - Math.floor(j / 5), ground - 11 + j, 8);
  }
  if (rightRoom >= 40) { // a lamp, switched off
    const x = edge + Math.min(rightRoom - 14, 34);
    box(x - 8, ground - 2, 17, 3, 4);
    box(x - 8, ground - 2, 5, 1, 8);
    stroke(x, ground - 3, x + 7, ground - 28, 5);
    stroke(x - 1, ground - 3, x + 6, ground - 28, 7);
    stroke(x + 7, ground - 28, x - 9, ground - 47, 5);
    stroke(x + 6, ground - 28, x - 10, ground - 47, 7);
    for (let j = 0; j < 9; j++) box(x - 14 - j, ground - 49 + j, 6 + j * 2, 1, j > 6 ? 8 : 4);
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
      for (let x = Math.round(cx - half); x <= cx + half; x++) put(x, top + j, j === 0 ? 8 : j > 22 ? 2 : 4);
    }
    for (let r = 0; r < rows; r++) {
      const half = kw / 2 - 1 + r * 0.95;
      const y = top + 2 + r * 4;
      const keys = r === rows - 1 ? [0.1, 0.1, 0.1, 0.4, 0.1, 0.1, 0.1] : Array.from({ length: 14 }, (_, k) => (k === (r === 0 ? 13 : 0) && r ? 1.5 : 1));
      const sum = keys.reduce((a, b) => a + b, 0);
      let x = cx - half;
      keys.forEach((k, n) => {
        const width = (k / sum) * half * 2;
        const lit2 = (r * 7 + n * 5) % 23 === 0 ? 9 : 7;
        for (let i = 0; i < Math.max(1, Math.round(x + width) - Math.round(x) - 1); i++) { put(Math.round(x) + i, y, lit2); put(Math.round(x) + i, y + 1, 5); put(Math.round(x) + i, y + 2, 3); }
        x += width;
      });
    }
    for (let j = 0; j < 14; j++) {
      const half = 5 * Math.sqrt(1 - ((j - 6.5) / 7.4) ** 2);
      for (let i = -half; i <= half; i++) put(mouse[0] + i, mouse[1] + j, j < 2 ? 8 : i < -half + 1.5 ? 7 : 5);
    }
    stroke(mouse[0], mouse[1] + 1, mouse[0], mouse[1] + 5, 2);
    const fx = cx - kw / 2 - 30;
    if (fx > 2) {
      for (let n = 0; n < 4; n++) box(fx + (n % 2 ? 1 : 0), top + 13 - n * 2, 17, 2, n % 2 ? 3 : 5);
      sprite(FLOPPY, fx + 1, top - 1);
    }
    const nx = mouse[0] + 14;
    if (nx + 20 < Math.min(right, w)) { // a note to self
      for (let j = 0; j < 17; j++) box(nx + Math.round((16 - j) * 0.14), top + 3 + j, 17, 1, 7);
      for (const [j, len] of [[4, 11], [7, 9], [10, 12], [13, 6]]) box(nx + 4, top + 3 + j, len, 1, 2);
    }
  }
  // Cut every thing out with a dark line, so it stands clear of the dither.
  const shapes = solid.slice();
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!shapes[i] && (shapes[i - 1] || shapes[i + 1] || shapes[i - w] || shapes[i + w])) { solid[i] = 1; light[i] = 0; }
    }
  }
  return room;
}

/** The parts that move: snow, the clock's hands, the cat's breathing. */
export function animate({ live }, set, t, date) {
  if (live.snow) {
    const { x, y, w, h, bars } = live.snow;
    for (let n = 0; n < 26; n++) {
      const fall = 2.2 + (n % 4) * 0.8;
      const sy = Math.floor((t * fall + n * 37) % h);
      const sx = Math.floor((n * 23.7 + Math.sin(t * 0.3 + n) * 2.5 + w) % w);
      const [px, py] = [x + sx, y + sy];
      if (Math.abs(px - bars[0]) > 1 && (py < bars[1] || py > bars[1] + 1)) set(px, py, n % 3 ? 2 : 3);
    }
  }
  if (live.clock) {
    const { x, y, r } = live.clock;
    const minutes = date.getHours() * 60 + date.getMinutes();
    const hand = (turn, length, tone) => { for (let s = 0; s <= length; s++) set(x + Math.round(Math.sin(turn * 2 * Math.PI) * s), y - Math.round(Math.cos(turn * 2 * Math.PI) * s), tone); };
    hand(minutes / 720, r * 0.45, 3);
    hand(minutes / 60, r * 0.72, 3);
  }
  if (live.cat) {
    const { x, y } = live.cat;
    if (Math.sin(t * 1.1) > 0.35) for (let i = 7; i < 14; i++) set(x + i, y + 1, 0); // breathing in
    if (t % 19 < 0.35) { set(x + 19, y - 1, 0); set(x + 20, y - 1, 0); } // an ear twitches
  }
  if (live.steam) {
    const { x, y } = live.steam;
    for (let s = 1; s < 18; s++) {
      for (const lane of [0, 1]) {
        if ((s * 7 + lane * 3 + Math.floor(t * 1.5) * 5) % 17 < s) continue;
        set(x + lane * 3 + Math.sin(s * 0.42 - t * 0.8 + lane * 2) * (0.6 + s * 0.09), y - s, s < 9 ? 2 : 1);
      }
    }
  }
}
