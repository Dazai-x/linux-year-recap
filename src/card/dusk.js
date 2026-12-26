// The room the monitor stands in: a dark wall and a desk, lit by nothing but
// the screen. It is drawn like an old print, with a handful of flat tones and an
// ordered dither between them, so there is not one gradient in it.
//
// The page shows it live, and exported cards stand in the same room.
import { animate, furnish } from './things.js';

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const NIGHT = [11, 12, 15];
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21].map((v) => (v + 0.5) / 64);
const TONES = [0, 0.13, 0.3, 0.56]; // how much of the light each flat tone holds

/**
 * Works out how much light falls on every pixel. Only the layout matters here,
 * so this runs once and drawing a frame stays cheap.
 * @param {number} w @param {number} h size of the picture, in its own pixels
 * @param {{x: number, y: number, w: number, h: number}} card where the monitor is
 * @param {{right?: number, front?: number}} [space] where the free parts of the room end
 */
export function lightRoom(w, h, card, space) {
  const light = new Float32Array(w * h);
  const [cx, hw] = [card.x + card.w / 2, card.w / 2];
  const bottom = card.y + card.h;
  const desk = Math.round(Math.min(h - 6, bottom - card.h * 0.075)); // the monitor stands on it, so the edge is behind
  const reach = Math.max(24, card.h * 0.27);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const side = Math.max(0, Math.abs(x - cx) - hw);
      if (y < desk) {
        const above = Math.max(0, card.y - y);
        light[i] = 0.78 * Math.exp(-Math.hypot(side, above * 1.15) / reach);
        continue;
      }
      if (y === desk) { light[i] = 1.25 * Math.exp(-side / (reach * 2.2)); continue; } // the back edge catches the light
      const depth = (y - bottom) / Math.max(8, h - bottom);
      if (depth < 0) { light[i] = 0.4 * Math.exp(-side / reach); continue; } // beside the monitor's foot
      const spread = hw * (0.8 + depth * 0.5);
      const pool = Math.exp(-(((x - cx) / spread) ** 2) * 1.5) * Math.exp(-(((depth - 0.3) / 0.5) ** 2));
      const wood = 0.9 + 0.12 * Math.sin(y * 2.1 + Math.sin(x * 0.021 + y) * 1.6);
      const shade = Math.min(1, depth * 7 + side / reach); // right under the monitor it is dark
      light[i] = 1.08 * pool * wood * shade + (side ? 0.4 * Math.exp(-side / reach - depth * 4) : 0);
    }
  }
  return furnish({ light, desk, w, h, card }, space);
}

/**
 * @param {ImageData} image filled in place
 * @param room from lightRoom()
 * @param {number[]} color the light, as RGB
 * @param {{glow?: number, t?: number, date?: Date}} [o] glow: how bright the screen
 *   is, 0 to 1. t: seconds, for everything that moves. date: what the clock shows.
 */
export function drawRoom(image, room, color, { glow = 1, t = 0, date = new Date() } = {}) {
  const { light, solid, w, h, card } = room;
  // Whole pixels at a time: a colour is one 32-bit number, in the order the machine stores it.
  const out = new Uint32Array(image.data.buffer);
  const tones = TONES.map((k) => new Uint32Array(new Uint8Array([...NIGHT.map((v, i) => Math.round(v + (color[i] - v) * k)), 255]).buffer)[0]);
  const set = (x, y, tone) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    out[Math.floor(y) * w + Math.floor(x)] = tones[tone];
  };
  for (let y = 0, i = 0; y < h; y++) {
    const row = (y & 7) << 3;
    for (let x = 0; x < w; x++, i++) {
      const tone = (light[i] * glow * 3 + (solid[i] ? 0.5 : BAYER[row | (x & 7)])) | 0;
      out[i] = tones[tone > 3 ? 3 : tone];
    }
  }
  if (glow < 0.15) return;
  // Dust, drifting up through the light.
  for (let n = 0; n < 16; n++) {
    const span = h * 0.9;
    const y = span - ((t * (0.9 + (n % 5) * 0.28) + n * 61) % span);
    const x = card.x - 14 + ((n * 97.3) % (card.w + 28)) + Math.sin(t * 0.13 + n * 2) * 7;
    if (light[Math.floor(y) * w + Math.floor(x)] > 0.12) set(x, y, 3);
  }
  animate(room, set, t, date);
}
