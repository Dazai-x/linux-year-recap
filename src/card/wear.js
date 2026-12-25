// Thirty years of bad luck: cracked glass, dust, stains and scuffed plastic.
//
// The damage is generated once from a fixed seed, so every card breaks the same
// way. The impact sits low on the right, where a card has no text, and cracks
// that run across the writing are kept thin.
import { rng } from '../core/rng.js';

const RADII = [0.028, 0.07, 0.135, 0.22, 0.34, 0.5, 0.72, 1, 1.4];

/** Works out cracks and shards for a screen of w by h. */
export function shatter(w, h, seed = 11) {
  const random = rng(seed);
  const near = (n) => (random() - 0.5) * 2 * n;
  const unit = Math.min(w, h);
  const [cx, cy] = [w * 0.885, h * 0.785];
  const count = 14;
  const rays = Array.from({ length: count }, (_, i) => {
    let angle = ((i + near(0.3)) / count) * Math.PI * 2;
    const overText = Math.cos(angle) < -0.25; // heading left, across the writing
    const reach = overText ? (random() < 0.4 ? 5 : 4) : RADII.length;
    const points = RADII.map((r, j) => {
      angle += near(j < 2 ? 0.05 : 0.075);
      const length = r * unit * (1 + near(0.12));
      return [cx + Math.cos(angle) * length, cy + Math.sin(angle) * length];
    });
    return { points, reach, overText };
  });

  const shards = [];
  const rings = [];
  rays.forEach((a, i) => {
    const b = rays[(i + 1) % count];
    shards.push({ poly: [[cx, cy], a.points[0], b.points[0]], dx: near(5), dy: near(5), tint: 0.16 + random() * 0.3 });
    for (let j = 0; j < 4; j++) {
      const push = (4 - j) * 1.5;
      const calm = a.overText && j > 1 ? 0.3 : 1; // leave the picture almost still where there is text
      shards.push({ poly: [a.points[j], b.points[j], b.points[j + 1], a.points[j + 1]], dx: near(push) * calm, dy: near(push) * calm, tint: (random() - 0.62) * (0.44 - j * 0.09) * calm });
      if (random() < [1, 0.85, 0.5, 0.18][j] && !(a.overText && j > 2)) {
        const [p, q] = [a.points[j], b.points[j]];
        rings.push({ points: [p, [(p[0] + q[0]) / 2 + near(unit * 0.008 * (j + 1)), (p[1] + q[1]) / 2 + near(unit * 0.008 * (j + 1))], q], j });
      }
    }
  });

  const branches = [];
  for (const ray of rays) {
    for (let j = 2; j < ray.reach - 1; j++) {
      if (random() > (ray.overText ? 0.2 : 0.5)) continue;
      const [x, y] = ray.points[j];
      let angle = Math.atan2(y - cy, x - cx) + (random() < 0.5 ? -1 : 1) * (0.4 + random() * 0.5);
      const points = [[x, y]];
      for (let n = 0; n < 4; n++) {
        const [px, py] = points.at(-1);
        const step = unit * (0.02 + random() * 0.035);
        angle += near(0.35);
        points.push([px + Math.cos(angle) * step, py + Math.sin(angle) * step]);
      }
      branches.push({ points, thin: ray.overText });
    }
  }
  // A separate break across the top right corner.
  const corner = [[w * 0.86, -4], [w * 0.9, h * 0.035], [w * 0.915, h * 0.075], [w * 0.955, h * 0.1], [w * 0.965, h * 0.15], [w + 4, h * 0.19]];
  shards.push({ poly: [...corner, [w + 4, -4]], dx: 3, dy: -4, tint: 0.05 });
  return { center: [cx, cy], unit, rays, shards, rings, branches, corner };
}

const trace = (g, points) => {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
};

/** Redraws the picture shard by shard, each a little out of place. `picture` is a copy of the screen. */
export function shiftShards(g, picture, { shards }, k) {
  for (const { poly, dx, dy } of shards) {
    g.save();
    g.scale(k, k);
    trace(g, poly);
    g.closePath();
    g.clip();
    g.scale(1 / k, 1 / k);
    g.drawImage(picture, dx * k, dy * k);
    g.restore();
  }
}

/** Dust, smears and stains on an old tube. Drawn once and reused. */
export function drawDirt(g, w, h) {
  const unit = Math.min(w, h);
  const random = rng(23);
  const s = unit / 1000;

  // An old tube: magnet stains in the corners, and grime where the cloth never reached.
  g.globalCompositeOperation = 'screen';
  [[0, 0, '#8a2f86', 0.3], [w, h * 0.45, '#2c7a4a', 0.17], [w * 0.1, h, '#7a5a1c', 0.24]].forEach(([x, y, color, a]) => {
    const stain = g.createRadialGradient(x, y, 0, x, y, unit * 0.52);
    stain.addColorStop(0, color);
    stain.addColorStop(1, `${color}00`);
    g.globalAlpha = a;
    g.fillStyle = stain;
    g.fillRect(0, 0, w, h);
  });
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;
  const edge = 70 * s;
  [[0, 0, 0, edge], [0, h, 0, h - edge * 1.7], [0, 0, edge, 0], [w, 0, w - edge, 0]].forEach(([x0, y0, x1, y1]) => {
    const grime = g.createLinearGradient(x0, y0, x1, y1);
    grime.addColorStop(0, 'rgba(96,80,48,.34)');
    grime.addColorStop(1, 'rgba(96,80,48,0)');
    g.fillStyle = grime;
    g.fillRect(0, 0, w, h);
  });
  // Greasy wipes
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const [x, y] = [random() * w, random() * h];
    g.strokeStyle = `rgba(210,225,235,${0.012 + random() * 0.016})`;
    g.lineWidth = (30 + random() * 60) * s;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + 160 * s, y - (60 + random() * 90) * s, x + (260 + random() * 200) * s, y + (random() - 0.5) * 120 * s);
    g.stroke();
  }
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(235,228,210,${0.05 + random() ** 3 * 0.4})`;
    const y = h * (random() < 0.4 ? 1 - random() ** 3 * 0.3 : random());
    g.fillRect(random() * w, y, (0.8 + random() * 1.8) * s * 1.3, (0.8 + random() * 1.4) * s * 1.3);
  }
  for (let i = 0; i < 7; i++) { // fine scratches
    const [x, y, a] = [random() * w, random() * h, random() * Math.PI];
    g.strokeStyle = `rgba(255,255,255,${0.05 + random() * 0.07})`;
    g.lineWidth = 1.2 * s;
    trace(g, [[x, y], [x + Math.cos(a) * 130 * s, y + Math.sin(a) * 130 * s]]);
    g.stroke();
  }

}

/** The cracks themselves, from shatter(). Drawn once and reused. */
export function drawCracks(g, { center: [cx, cy], unit, rays, shards, rings, branches, corner }) {
  const random = rng(29);
  const s = unit / 1000;

  // Shards catch the light differently.
  for (const { poly, tint } of shards) {
    trace(g, poly);
    g.closePath();
    g.fillStyle = tint > 0 ? `rgba(215,232,245,${tint})` : `rgba(0,0,0,${-tint * 1.5})`;
    g.fill();
  }

  // A crack is a dark gap, a bright edge, and a faint haze of light around it.
  const crack = (points, width, alpha) => {
    g.lineJoin = 'miter';
    g.lineCap = 'butt';
    trace(g, points);
    g.strokeStyle = `rgba(200,225,240,${alpha * 0.13})`;
    g.lineWidth = width * 5 * s;
    g.stroke();
    g.save();
    g.translate(1.6 * s, 1.8 * s);
    g.strokeStyle = `rgba(0,0,0,${Math.min(1, alpha * 1.1)})`;
    g.lineWidth = width * 1.5 * s;
    g.stroke();
    g.restore();
    trace(g, points);
    g.strokeStyle = `rgba(236,247,255,${alpha})`;
    g.lineWidth = width * s;
    g.stroke();
  };
  for (const { points, thin } of branches) crack(points, thin ? 1 : 1.6, thin ? 0.3 : 0.55);
  for (const { points, j } of rings) crack(points, 2.6 - j * 0.45, 0.8 - j * 0.15);
  for (const { points, reach, overText } of rays) {
    const line = [[cx, cy], ...points.slice(0, reach)];
    for (let i = 1; i < line.length; i++) {
      const far = i / RADII.length;
      const quiet = overText && i > 3 ? 0.5 : 1;
      crack([line[i - 1], line[i]], (3.6 - far * 2.6) * (quiet < 1 ? 0.7 : 1), (0.95 - far * 0.5) * quiet);
    }
  }
  crack(corner, 2.4, 0.75);

  // The impact: crushed glass around a small hole.
  for (let i = 0; i < 46; i++) {
    const [a, r] = [random() * Math.PI * 2, random() ** 1.6 * unit * 0.05];
    const [x, y, z] = [cx + Math.cos(a) * r, cy + Math.sin(a) * r, (3 + random() * 9) * s];
    g.fillStyle = random() < 0.7 ? `rgba(240,250,255,${0.25 + random() * 0.6})` : 'rgba(0,0,0,.6)';
    trace(g, [[x, y], [x + z * random(), y - z], [x + z, y + z * random()]]);
    g.fill();
  }
  g.fillStyle = '#020303';
  g.beginPath();
  for (let i = 0; i < 9; i++) g.lineTo(cx + Math.cos((i / 9) * 6.28) * (7 + random() * 7) * s, cy + Math.sin((i / 9) * 6.28) * (7 + random() * 7) * s);
  g.fill();
}

/** Scuffs and stains on the plastic, and what the blow did to it. The caller clips to the case. */
export function drawCaseWear(g, [x, y, w, h], [sx, sy, sw, sh], { dark, lip, cracked }) {
  const random = rng(5);
  const stain = dark ? '120,104,78' : '92,58,14';
  for (let i = 0; i < 26; i++) {
    const along = random();
    const side = random();
    const [px, py] = side < 0.45 ? [x + along * w, y + h - random() * 120] : side < 0.7 ? [x + along * w, y + random() * 60] : [side < 0.85 ? x + random() * 40 : x + w - random() * 40, y + along * h];
    const r = 30 + random() * 90;
    const blot = g.createRadialGradient(px, py, 0, px, py, r);
    blot.addColorStop(0, `rgba(${stain},${0.08 + random() * 0.16})`);
    blot.addColorStop(1, `rgba(${stain},0)`);
    g.fillStyle = blot;
    g.fillRect(px - r, py - r, r * 2, r * 2);
  }
  // Dirt settles where the bezel meets the case.
  g.strokeStyle = `rgba(${dark ? '0,0,0' : '60,38,10'},.28)`;
  g.lineWidth = 9;
  g.beginPath();
  g.roundRect(sx - lip - 4, sy - lip - 4, sw + lip * 2 + 8, sh + lip * 2 + 8, 16);
  g.stroke();
  for (let i = 0; i < 70; i++) {
    const [px, py] = [x + random() * w, random() < 0.6 ? y + h - random() * 118 : y + random() * 60];
    const a = random() * 0.9 - 0.45 + (random() < 0.25 ? 1.4 : 0);
    const length = 8 + random() ** 2 * 80;
    const light = random() < 0.6;
    g.strokeStyle = light ? `rgba(255,250,232,${dark ? 0.1 + random() * 0.18 : 0.25 + random() * 0.45})` : `rgba(40,26,8,${0.14 + random() * 0.26})`;
    g.lineWidth = 0.8 + random() * 1.6;
    trace(g, [[px, py], [px + Math.cos(a) * length, py + Math.sin(a) * length]]);
    g.stroke();
  }
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(40,26,8,${random() * 0.35})`;
    g.fillRect(x + random() * w, y + random() * h, 1 + random() * 2, 1 + random() * 2);
  }
  if (!cracked) return;
  // The blow split the plastic too.
  const split = [[sx + sw * 0.885 + 6, sy + sh + lip]];
  while (split.at(-1)[1] < y + h + 4) split.push([split.at(-1)[0] + (random() - 0.42) * 26, split.at(-1)[1] + 9 + random() * 11]);
  const line = (dx, color, width) => {
    trace(g, split.map(([px, py]) => [px + dx, py]));
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  };
  line(2.2, 'rgba(255,248,225,.6)', 2);
  line(0, 'rgba(20,12,2,.9)', 3);
  // And somebody dropped it once.
  const chip = [[x - 2, y + 58], [x + 9, y + 52], [x + 16, y + 34], [x + 31, y + 27], [x + 38, y + 10], [x + 55, y - 2], [x - 2, y - 2]];
  trace(g, chip);
  g.closePath();
  g.fillStyle = dark ? '#08090b' : '#5b4a2a';
  g.fill();
  trace(g, chip.slice(0, 6));
  g.strokeStyle = 'rgba(255,246,220,.7)';
  g.lineWidth = 2.5;
  g.stroke();
}
