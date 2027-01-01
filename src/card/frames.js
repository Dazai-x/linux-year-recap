// The things a card can be shown in: three CRT monitors and nine terminal windows.
// Every frame says where its screen goes and draws everything around it.
import { mix } from './palette.js';
import { pen, writeLine } from './type.js';
import { drawCaseWear } from './wear.js';

export const SHAPES = {
  '4:3': [1600, 1200],
  '16:9': [1600, 900],
  '1:1': [1200, 1200],
  '4:5': [1080, 1350],
};

// edge: from the image to the frame. inset: from the frame to its screen (left, top, right, bottom).
const LIP = 46; // how wide the sloping bezel around the glass is
const CRT = { crt: true, edge: 18, inset: [100, 92, 100, 160], pad: [46, 36], effects: true, font: 'vt323', alpha: 1, radius: 0 };
const WINDOW = { crt: false, edge: 40, pad: [44, 34], effects: false, font: 'jetbrains' };

export const FRAMES = {
  crt: { ...CRT, name: 'CRT', plastic: ['#ece5d3', '#d9d0ba', '#b9af97'], slope: ['#857b66', '#a59b84', '#d8cfb9'], aged: ['#e6d5a3', '#cdb77f', '#9c8552'], agedSlope: ['#6f5f3a', '#8f7c4e', '#bba66c'], line: '70,58,35', label: '#5a503b', knob: ['#f3ecdc', '#a89e86'] },
  noir: { ...CRT, name: 'Black CRT', plastic: ['#3c3e44', '#26282d', '#16171b'], slope: ['#0b0c0e', '#17181c', '#383b42'], aged: ['#4a463f', '#302d29', '#1c1a18'], agedSlope: ['#0b0a09', '#191714', '#3b372f'], line: '0,0,0', label: '#a7abb5', knob: ['#5a5d66', '#212329'] },
  imac: { ...CRT, name: 'iMac G3', stripes: true, plastic: ['#a9e9ea', '#3fb9c4', '#1a8292'], slope: ['#87989b', '#b4c3c6', '#e9f1f1'], aged: ['#b5d9c8', '#5aa69c', '#2d6f6c'], agedSlope: ['#6d7a70', '#97a394', '#cbd0b9'], line: '6,58,68', label: '#0a4450', knob: ['#f1fcfc', '#9acfd4'] },
  win11: { ...WINDOW, name: 'Windows 11', inset: [2, 70, 2, 2], radius: 16, bg: '#0c0c0f', alpha: 0.84 },
  winxp: { ...WINDOW, name: 'Windows XP', inset: [8, 58, 8, 8], radius: 0, bg: '#000000', alpha: 1 },
  win95: { ...WINDOW, name: 'Windows 95', inset: [12, 64, 12, 12], radius: 0, bg: '#000000', alpha: 1, font: 'vt323' },
  gnome: { ...WINDOW, name: 'GNOME', inset: [2, 72, 2, 2], radius: 24, bg: '#1d1d20', alpha: 0.97 },
  plasma: { ...WINDOW, name: 'KDE Plasma', inset: [2, 58, 2, 2], radius: 10, bg: '#1b1e22', alpha: 0.9 },
  macos: { ...WINDOW, name: 'macOS', lights: true, inset: [2, 60, 2, 2], radius: 24, bg: '#17171a', alpha: 0.9 },
  aqua: { ...WINDOW, name: 'OS X Aqua', lights: true, inset: [2, 52, 2, 2], radius: 0, bg: '#000000', alpha: 0.88 },
  mac9: { ...WINDOW, name: 'Mac OS 9', lights: true, inset: [13, 58, 13, 13], radius: 0, bg: '#000000', alpha: 1, font: 'vt323' },
  hypr: { ...WINDOW, name: 'Hyprland', edge: 30, inset: [5, 91, 5, 5], radius: 20, bg: '#0d0e16', alpha: 0.72 },
};

/** @param {number[]} [size] a custom size. Smaller ones make the frame look bigger, for thumbnails. */
export function geometry(frame, shape, size = SHAPES[shape]) {
  const [w, h] = size;
  const f = FRAMES[frame];
  const outer = [f.edge, f.edge - 2, w - 2 * f.edge, h - 2 * f.edge];
  const [l, t, r, b] = f.inset;
  return { w, h, outer, screen: [outer[0] + l, outer[1] + t, outer[2] - l - r, outer[3] - t - b], pad: f.pad };
}

/**
 * The button that switches a CRT off, or closes a window: its middle and its size.
 * Windows 11 has a second one, on the tab.
 */
export function offSwitches(frame, { outer: [x, y, w, h], screen: [sx, sy, sw, sh] }) {
  if (FRAMES[frame].crt) return [{ x: sx + sw + LIP - 24, y: (sy + sh + LIP + y + h) / 2, size: 50 }];
  return {
    win11: [{ x: x + w - 44, y: y + 42, size: 50 }, { x: x + tabWidth(w) - 15, y: y + 43, size: 36 }],
    winxp: [{ x: x + w - 35, y: y + 29, size: 40 }],
    win95: [{ x: x + w - 34, y: y + 31, size: 38 }],
    gnome: [{ x: x + w - 42, y: y + 36, size: 44 }],
    plasma: [{ x: x + w - 32, y: y + 29, size: 32 }],
    macos: [{ x: x + 38, y: y + 31, size: 30 }],
    aqua: [{ x: x + 34, y: y + 26, size: 30 }],
    mac9: [{ x: x + 33, y: y + 31, size: 32 }],
    hypr: [{ x: x + w - 34, y: y + 27, size: 38 }],
  }[frame];
}
const tabWidth = (w) => Math.min(520, w * 0.42);

const box = (g, x, y, w, h, r) => {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
};
const vertical = (g, y0, y1, ...colors) => {
  const fill = g.createLinearGradient(0, y0, 0, y1);
  colors.forEach((c, i) => fill.addColorStop(i / (colors.length - 1), c));
  return fill;
};
function shadow(g, blur, y, color = 'rgba(0,0,0,.55)') {
  const k = g.getTransform().a; // shadows ignore the transform
  g.shadowColor = color;
  g.shadowBlur = blur * k;
  g.shadowOffsetY = y * k;
}
function strokes(g, color, width, ...lines) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  for (const [x, y, ...rest] of lines) {
    g.moveTo(x, y);
    for (let i = 0; i < rest.length; i += 2) g.lineTo(rest[i], rest[i + 1]);
  }
  g.stroke();
}
function label(g, str, x, y, { size = 24, weight = 600, color = '#fff', align, face = weight < 700 ? 'label' : 'heavy', max } = {}) {
  g.fillStyle = color;
  writeLine(g, face, size, str, x, y + size * 0.06, { weight: face === 'vt323' ? 400 : weight, align, max });
}

// --- CRT -------------------------------------------------------------------

function crt(g, scene, f, { outer: [x, y, w, h], screen: [sx, sy, sw, sh] }, glass, lit) {
  const { pal, wear } = scene;
  const worn = wear !== 'none';
  const plastic = worn ? f.aged : f.plastic;
  const slope = worn ? f.agedSlope : f.slope;
  const line = (a) => `rgba(${f.line},${a})`;

  g.save();
  shadow(g, 15, 4);
  g.fillStyle = vertical(g, y, y + h, ...plastic);
  box(g, x, y, w, h, 40);
  g.fill();
  g.restore();
  if (f.stripes) { // fine ribs under see-through plastic
    g.save();
    box(g, x, y, w, h, 40);
    g.clip();
    g.fillStyle = 'rgba(255,255,255,.13)';
    for (let i = x; i < x + w; i += 9) g.fillRect(i, y, 3, h);
    g.restore();
  }
  g.lineWidth = 3;
  g.strokeStyle = vertical(g, y, y + h, 'rgba(255,255,255,.8)', 'rgba(255,255,255,.1)', line(0.5));
  box(g, x + 1.5, y + 1.5, w - 3, h - 3, 39);
  g.stroke();
  if (worn) {
    g.save();
    box(g, x, y, w, h, 40);
    g.clip();
    drawCaseWear(g, [x, y, w, h], [sx, sy, sw, sh], { dark: f === FRAMES.noir, lip: LIP, cracked: wear === 'cracked' });
    g.restore();
  }

  // Bezel: a raised rim, then four faces sloping down to the glass. The bottom one catches the light.
  const [l, t, R, b] = [sx - LIP, sy - LIP, sx + sw + LIP, sy + sh + LIP];
  g.fillStyle = vertical(g, t - 12, b + 12, 'rgba(255,255,255,.34)', 'rgba(255,255,255,.04)', line(0.3));
  box(g, l - 12, t - 12, R - l + 24, b - t + 24, 38);
  g.fill();
  g.save();
  box(g, l, t, R - l, b - t, 28);
  g.clip();
  const d = LIP + 44; // the faces run on under the curved glass
  const face = (color, from, to, ...p) => {
    const fill = g.createLinearGradient(...from, ...to);
    fill.addColorStop(0, color);
    fill.addColorStop(1, mix(color, '#000000', 0.45));
    g.fillStyle = fill;
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.fill();
  };
  face(slope[0], [0, t], [0, t + d], l, t, R, t, R - d, t + d, l + d, t + d);
  face(slope[1], [l, 0], [l + d, 0], l, t, l + d, t + d, l + d, b - d, l, b);
  face(slope[1], [R, 0], [R - d, 0], R, t, R - d, t + d, R - d, b - d, R, b);
  face(slope[2], [0, b], [0, b - d], l, b, l + d, b - d, R - d, b - d, R, b);
  const [mx, my] = [(l + R) / 2, (t + b) / 2];
  if (lit) { // light from the tube on the inside of the bezel
    const spill = g.createRadialGradient(mx, my, sh * 0.42, mx, my, Math.max(sw, sh) * 0.6);
    spill.addColorStop(0, `${pal.accent}60`);
    spill.addColorStop(1, `${pal.accent}14`);
    g.fillStyle = spill;
    g.fillRect(l, t, R - l, b - t);
  }
  g.restore();
  g.lineWidth = 2;
  g.strokeStyle = line(0.55);
  box(g, l, t, R - l, b - t, 28);
  g.stroke();
  glass(g, 9);
  g.fillStyle = '#0a0a09';
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,.12)';
  g.stroke();

  // Chin: name plate, vents, sticker, light, power button.
  const chin = (b + y + h) / 2;
  if (w > 500) {
    label(g, scene.brand, l + 4, chin + 1.6, { size: 29, weight: 800, color: 'rgba(255,255,255,.4)' });
    label(g, scene.brand, l + 4, chin, { size: 29, weight: 800, color: f.label });
  }
  if (scene.pentest) {
    tape(g, mx, chin);
  } else if (w > 900) {
    for (let i = 0; i < 9; i++) {
      g.fillStyle = line(0.6);
      box(g, mx - 90 + i * 20, chin - 11, 7, 22, 3.5);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,.35)';
      box(g, mx - 83 + i * 20, chin - 10, 1.5, 21, 1);
      g.fill();
    }
  }
  const bx = R - 24;
  g.fillStyle = line(0.5);
  g.beginPath();
  g.arc(bx, chin + 1, 25, 0, 7);
  g.fill();
  g.fillStyle = vertical(g, chin - 21, chin + 21, ...f.knob);
  g.beginPath();
  g.arc(bx, chin, 21, 0, 7);
  g.fill();
  g.strokeStyle = f.label;
  g.lineWidth = 3;
  g.beginPath(); // the power sign
  g.arc(bx, chin + 1, 9, -Math.PI / 2 + 0.75, Math.PI * 1.5 - 0.75);
  g.moveTo(bx, chin - 11);
  g.lineTo(bx, chin - 1);
  g.stroke();

  g.save();
  g.translate(R - 196, chin - 3);
  g.rotate(-0.07);
  const tw = pen(g, 'vt323', 52).width(scene.sticker) + 30;
  shadow(g, 5, 2, 'rgba(30,20,5,.5)');
  g.fillStyle = '#fff';
  box(g, -tw / 2, -26, tw, 52, 6);
  g.fill();
  g.shadowColor = 'transparent';
  g.fillStyle = worn ? '#c9473a' : '#e8372c';
  box(g, -tw / 2 + 4, -22, tw - 8, 44, 3);
  g.fill();
  label(g, scene.sticker, 1, 1, { size: 52, weight: 400, align: 'center', face: 'vt323' });
  if (worn) { // a corner is peeling off
    g.fillStyle = 'rgba(60,40,10,.35)';
    g.beginPath();
    for (const [px, py] of [[tw / 2 - 26, -26], [tw / 2 - 20, -8], [tw / 2, -4], [tw / 2, -26]]) g.lineTo(px, py);
    g.fill();
    g.fillStyle = '#e9dfc6';
    g.beginPath();
    for (const [px, py] of [[tw / 2 - 25, -26], [tw / 2 - 23, -9], [tw / 2 + 1, -6]]) g.lineTo(px, py);
    g.fill();
  }
  g.restore();
}

/** Hazard tape, for the pentester edition. */
function tape(g, x, y) {
  g.save();
  g.translate(x, y);
  g.rotate(-0.018);
  shadow(g, 5, 2, 'rgba(20,14,0,.5)');
  g.fillStyle = '#f7c81e';
  g.fillRect(-215, -25, 430, 50);
  g.shadowColor = 'transparent';
  g.beginPath();
  g.rect(-215, -25, 430, 50);
  g.clip();
  for (const from of [-245, 167]) {
    for (let i = 0; i < 2; i++) {
      g.fillStyle = '#15130c';
      g.beginPath();
      for (const [dx, dy] of [[0, 25], [16, 25], [46, -25], [30, -25]]) g.lineTo(from + i * 32 + dx, dy);
      g.fill();
    }
  }
  label(g, 'AUTHORISED TARGETS ONLY', 0, 0, { size: 21, weight: 800, align: 'center', color: '#15130c', max: 300 });
  g.restore();
}

/** The power light. Drawn apart from the case, because it switches on. */
export function drawLight(g, { screen: [sx, sy, sw, sh], outer }, on) {
  const x = sx + sw + LIP - 78;
  const y = (sy + sh + LIP + outer[1] + outer[3]) / 2;
  g.save();
  if (on) shadow(g, 16, 0, '#4dff8a');
  g.fillStyle = on ? '#58ff92' : '#3b4a3c';
  box(g, x - 9, y - 5, 18, 10, 5);
  g.fill();
  if (on) g.fill();
  g.restore();
  g.fillStyle = 'rgba(255,255,255,.7)';
  box(g, x - 5, y - 3, 8, 2.5, 1.2);
  g.fill();
}

// --- Terminal windows ------------------------------------------------------

/** Three window buttons as thin strokes: minimise, maximise, close. */
function buttons(g, x, y, gap, size, color, width) {
  const s = size / 2;
  strokes(g, color, width, [x - s, y, x + s, y]);
  strokes(g, color, width, [x + gap - s, y - s, x + gap + s, y - s, x + gap + s, y + s, x + gap - s, y + s, x + gap - s, y - s - width / 2]);
  strokes(g, color, width, [x + 2 * gap - s, y - s, x + 2 * gap + s, y + s], [x + 2 * gap + s, y - s, x + 2 * gap - s, y + s]);
}
function promptIcon(g, x, y, s, back, front) {
  g.fillStyle = back;
  box(g, x, y - s / 2, s, s, s * 0.16);
  g.fill();
  strokes(g, front, s * 0.1, [x + s * 0.22, y - s * 0.2, x + s * 0.44, y, x + s * 0.22, y + s * 0.2], [x + s * 0.52, y + s * 0.22, x + s * 0.8, y + s * 0.22]);
}
function pane(g, [x, y, w, h], r, fill, line) {
  g.save();
  shadow(g, 26, 7, 'rgba(0,0,0,.55)');
  g.fillStyle = fill;
  box(g, x, y, w, h, r);
  g.fill();
  g.restore();
  if (line) {
    g.strokeStyle = line;
    g.lineWidth = 2;
    box(g, x + 1, y + 1, w - 2, h - 2, r);
    g.stroke();
  }
}
/** A window whose body is see-through: cut the screen out, so only the picture tints it. */
function cut(g, [x, y, w, h], r) {
  g.save();
  g.globalCompositeOperation = 'destination-out';
  box(g, x, y, w, h, [0, 0, r, r]);
  g.fill();
  g.restore();
}

const DRAW = {
  win11(g, scene, f, { outer, screen }) {
    const [x, y, w] = outer;
    pane(g, outer, f.radius, 'rgba(32,33,40,.96)', 'rgba(255,255,255,.2)');
    const tab = tabWidth(w);
    g.fillStyle = f.bg;
    g.beginPath(); // the tab flares into the window below it
    g.moveTo(x + 6, y + 70);
    g.quadraticCurveTo(x + 18, y + 70, x + 18, y + 56);
    g.lineTo(x + 18, y + 28);
    g.quadraticCurveTo(x + 18, y + 14, x + 32, y + 14);
    g.lineTo(x + tab, y + 14);
    g.quadraticCurveTo(x + tab + 14, y + 14, x + tab + 14, y + 28);
    g.lineTo(x + tab + 14, y + 56);
    g.quadraticCurveTo(x + tab + 14, y + 70, x + tab + 28, y + 70);
    g.fill();
    promptIcon(g, x + 38, y + 43, 28, scene.pal.accent, '#0b0d14');
    label(g, scene.brand, x + 80, y + 42, { size: 25, weight: 500, max: tab - 130 });
    strokes(g, 'rgba(255,255,255,.75)', 2, [x + tab - 22, y + 36, x + tab - 8, y + 50], [x + tab - 8, y + 36, x + tab - 22, y + 50]);
    strokes(g, 'rgba(255,255,255,.8)', 2, [x + tab + 58, y + 43, x + tab + 78, y + 43], [x + tab + 68, y + 33, x + tab + 68, y + 53], [x + tab + 110, y + 39, x + tab + 118, y + 47, x + tab + 126, y + 39]);
    buttons(g, x + w - 196, y + 42, 76, 18, '#fff', 2);
    cut(g, screen, f.radius);
  },
  winxp(g, scene, f, { outer: [x, y, w, h], screen }) {
    g.save();
    shadow(g, 26, 7, 'rgba(0,0,0,.55)');
    g.fillStyle = '#0a4fd6';
    box(g, x, y, w, h, [16, 16, 0, 0]);
    g.fill();
    g.restore();
    g.fillStyle = vertical(g, y, y + 58, '#3d95ff', '#0a5be8', '#0453de', '#0b62f4', '#0546c4');
    box(g, x, y, w, 58, [16, 16, 0, 0]);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,.35)';
    box(g, x + 10, y + 3, w - 20, 5, 3);
    g.fill();
    g.fillStyle = '#c9c9c9';
    g.fillRect(x + 18, y + 15, 32, 28);
    g.fillStyle = '#000';
    g.fillRect(x + 21, y + 21, 26, 19);
    label(g, 'C:\\', x + 22, y + 31, { size: 15, weight: 700 });
    label(g, scene.brand, x + 64, y + 32, { size: 27, weight: 700, color: 'rgba(0,20,90,.8)' });
    label(g, scene.brand, x + 62, y + 30, { size: 27, weight: 700 });
    [['#3f86ff', '#1c50c8'], ['#3f86ff', '#1c50c8'], ['#f08a64', '#c8361a']].forEach(([a, b], i) => {
      const bx = x + w - 146 + i * 46;
      g.fillStyle = vertical(g, y + 10, y + 50, a, b);
      box(g, bx, y + 10, 38, 38, 7);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,.85)';
      g.lineWidth = 2;
      g.stroke();
      if (i === 0) strokes(g, '#fff', 5, [bx + 9, y + 38, bx + 22, y + 38]);
      if (i === 1) { strokes(g, '#fff', 2.5, [bx + 9, y + 20, bx + 29, y + 20, bx + 29, y + 38, bx + 9, y + 38, bx + 9, y + 18]); strokes(g, '#fff', 5, [bx + 9, y + 21, bx + 29, y + 21]); }
      if (i === 2) strokes(g, '#fff', 4.5, [bx + 10, y + 20, bx + 28, y + 38], [bx + 28, y + 20, bx + 10, y + 38]);
    });
    cut(g, screen, 0);
  },
  win95(g, scene, f, { outer: [x, y, w, h], screen: [sx, sy, sw, sh] }) {
    const bevel = (bx, by, bw, bh, up, d = 3) => {
      strokes(g, up ? '#fff' : '#808080', d, [bx, by + bh, bx, by, bx + bw, by]);
      strokes(g, up ? '#1a1a1a' : '#fff', d, [bx + bw, by, bx + bw, by + bh, bx, by + bh]);
    };
    g.fillStyle = '#c3c3c3';
    g.fillRect(x, y, w, h);
    bevel(x + 1.5, y + 1.5, w - 3, h - 3, true);
    const bar = g.createLinearGradient(x, 0, x + w, 0);
    bar.addColorStop(0, '#000080');
    bar.addColorStop(1, '#1084d0');
    g.fillStyle = bar;
    g.fillRect(x + 8, y + 8, w - 16, 46);
    promptIcon(g, x + 18, y + 31, 30, '#000', '#fff');
    label(g, scene.brand, x + 60, y + 31, { size: 27, weight: 700 });
    for (let i = 0; i < 3; i++) {
      const bx = x + w - 136 + i * 40 + (i === 2 ? 4 : 0);
      g.fillStyle = '#c3c3c3';
      g.fillRect(bx, y + 14, 36, 34);
      bevel(bx + 1, y + 15, 34, 32, true, 2.5);
      if (i === 0) strokes(g, '#000', 5, [bx + 9, y + 39, bx + 22, y + 39]);
      if (i === 1) { strokes(g, '#000', 2.5, [bx + 9, y + 22, bx + 27, y + 22, bx + 27, y + 40, bx + 9, y + 40, bx + 9, y + 20]); strokes(g, '#000', 4, [bx + 9, y + 22, bx + 27, y + 22]); }
      if (i === 2) strokes(g, '#000', 4, [bx + 10, y + 22, bx + 26, y + 40], [bx + 26, y + 22, bx + 10, y + 40]);
    }
    bevel(sx - 2.5, sy - 2.5, sw + 5, sh + 5, false);
    cut(g, [sx, sy, sw, sh], 0);
  },
  gnome(g, scene, f, { outer, screen }) {
    const [x, y, w] = outer;
    pane(g, outer, f.radius, '#2e2e33', 'rgba(255,255,255,.14)');
    const round = (cx) => { g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(cx, y + 36, 21, 0, 7); g.fill(); };
    round(x + w - 42);
    strokes(g, '#fff', 3, [x + w - 50, y + 28, x + w - 34, y + 44], [x + w - 34, y + 28, x + w - 50, y + 44]);
    strokes(g, 'rgba(255,255,255,.9)', 3, [x + 28, y + 36, x + 48, y + 36], [x + 38, y + 26, x + 38, y + 46]);
    strokes(g, 'rgba(255,255,255,.9)', 3, [x + w - 112, y + 28, x + w - 90, y + 28], [x + w - 112, y + 36, x + w - 90, y + 36], [x + w - 112, y + 44, x + w - 90, y + 44]);
    label(g, scene.brand, x + w / 2, y + 36, { size: 27, weight: 700, align: 'center' });
    cut(g, screen, f.radius);
  },
  plasma(g, scene, f, { outer, screen }) {
    const [x, y, w] = outer;
    pane(g, outer, f.radius, '#2a2e33', 'rgba(255,255,255,.16)');
    promptIcon(g, x + 18, y + 29, 30, '#11151a', scene.pal.accent);
    label(g, scene.brand, x + w / 2, y + 29, { size: 25, weight: 500, align: 'center', color: '#eff0f1' });
    const by = y + 29;
    strokes(g, '#eff0f1', 2.5, [x + w - 124, by - 5, x + w - 115, by + 4, x + w - 106, by - 5], [x + w - 84, by + 4, x + w - 75, by - 5, x + w - 66, by + 4]);
    g.fillStyle = '#eff0f1';
    g.beginPath();
    g.arc(x + w - 32, by, 14, 0, 7);
    g.fill();
    strokes(g, '#2a2e33', 2.5, [x + w - 38, by - 6, x + w - 26, by + 6], [x + w - 26, by - 6, x + w - 38, by + 6]);
    g.fillStyle = scene.pal.accent;
    g.fillRect(x + 2, y + 55, w - 4, 3);
    cut(g, screen, f.radius);
  },
  macos(g, scene, f, { outer, screen }) {
    const [x, y, w] = outer;
    pane(g, outer, f.radius, '#2c2c31', 'rgba(255,255,255,.22)');
    ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(x + 38 + i * 33, y + 31, 11.5, 0, 7);
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,.22)';
      g.lineWidth = 1.5;
      g.stroke();
    });
    const half = pen(g, 'heavy', 25).width(scene.brand) / 2;
    const fx = x + w / 2 - half - 22;
    g.fillStyle = '#3f9be8'; // the folder in front of the title
    box(g, fx, y + 20, 13, 8, 2.5);
    g.fill();
    g.fillStyle = vertical(g, y + 23, y + 42, '#7cc8ff', '#4aa9f5');
    box(g, fx, y + 23, 27, 19, 3);
    g.fill();
    label(g, scene.brand, x + w / 2 + 17, y + 31, { size: 25, weight: 700, align: 'center', color: '#dcdce1' });
    cut(g, screen, f.radius);
  },
  aqua(g, scene, f, { outer: [x, y, w, h], screen }) {
    const bar = 52;
    g.save();
    shadow(g, 30, 10, 'rgba(0,0,0,.6)');
    g.fillStyle = '#8c8c8c';
    box(g, x, y, w, h, [16, 16, 0, 0]);
    g.fill();
    g.restore();
    g.save();
    box(g, x + 1, y + 1, w - 2, bar - 1, [15, 15, 0, 0]);
    g.clip();
    g.fillStyle = vertical(g, y, y + bar, '#ffffff', '#ececec', '#d3d3d3');
    g.fillRect(x, y, w, bar);
    g.fillStyle = 'rgba(110,120,135,.13)'; // pinstripes
    for (let i = 4; i < bar; i += 6) g.fillRect(x, y + i, w, 2.5);
    g.fillStyle = '#8f8f8f';
    g.fillRect(x, y + bar - 2, w, 2);
    g.restore();
    [['#ff8d80', '#d8281c'], ['#ffdf80', '#e39a10'], ['#a8ee7c', '#3ba31c']].forEach(([light, deep], i) => { // drops of gel
      const [cx, cy] = [x + 34 + i * 34, y + 26];
      const gel = g.createRadialGradient(cx, cy + 7, 1, cx, cy, 13);
      gel.addColorStop(0, light);
      gel.addColorStop(1, deep);
      g.fillStyle = gel;
      g.beginPath();
      g.arc(cx, cy, 12, 0, 7);
      g.fill();
      g.strokeStyle = 'rgba(40,20,10,.5)';
      g.lineWidth = 1.5;
      g.stroke();
      g.fillStyle = vertical(g, cy - 11, cy, 'rgba(255,255,255,.95)', 'rgba(255,255,255,.1)');
      g.beginPath();
      g.ellipse(cx, cy - 5.5, 7.5, 4.8, 0, 0, 7);
      g.fill();
    });
    label(g, scene.brand, x + w / 2, y + 27.5, { size: 26, weight: 700, align: 'center', color: 'rgba(255,255,255,.9)' });
    label(g, scene.brand, x + w / 2, y + 26, { size: 26, weight: 700, align: 'center', color: '#26282c' });
    cut(g, screen, 0);
  },
  mac9(g, scene, f, { outer: [x, y, w, h], screen: [sx, sy, sw, sh] }) {
    const edge = (bx, by, bw, bh, a, b, d = 2.5) => {
      strokes(g, a, d, [bx, by + bh, bx, by, bx + bw, by]);
      strokes(g, b, d, [bx + bw, by, bx + bw, by + bh, bx, by + bh]);
    };
    g.fillStyle = '#111111';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#cdcdcd';
    g.fillRect(x + 2, y + 2, w - 4, h - 4);
    edge(x + 3.5, y + 3.5, w - 7, h - 7, '#ffffff', '#8a8a8a');
    const half = pen(g, 'heavy', 27).width(scene.brand) / 2 + 18;
    for (let i = 0; i < 6; i++) { // the ribbed bar you drag it by, with a gap for the title
      for (const [from, to] of [[x + 62, x + w / 2 - half], [x + w / 2 + half, x + w - 98]]) {
        g.fillStyle = '#ffffff';
        g.fillRect(from, y + 18 + i * 4.6, to - from, 2.3);
        g.fillStyle = '#7b7b7b';
        g.fillRect(from + 2, y + 20.3 + i * 4.6, to - from, 2.3);
      }
    }
    for (const [i, bx] of [x + 20, x + w - 82, x + w - 46].entries()) { // close, zoom, roll up
      g.fillStyle = '#111111';
      g.fillRect(bx, y + 18, 27, 27);
      g.fillStyle = vertical(g, y + 20, y + 43, '#a9a9a9', '#f1f1f1');
      g.fillRect(bx + 2, y + 20, 23, 23);
      edge(bx + 3, y + 21, 21, 21, '#ffffff', '#7d7d7d', 2);
      if (i === 1) strokes(g, '#111111', 2, [bx + 15, y + 21, bx + 15, y + 34, bx + 3, y + 34]);
      if (i === 2) strokes(g, '#111111', 2, [bx + 4, y + 29, bx + 23, y + 29], [bx + 4, y + 34, bx + 23, y + 34]);
    }
    label(g, scene.brand, x + w / 2, y + 32, { size: 27, weight: 700, align: 'center', color: '#111111' });
    edge(sx - 3.5, sy - 3.5, sw + 7, sh + 7, '#8a8a8a', '#ffffff');
    g.fillStyle = '#111111';
    g.fillRect(sx - 2, sy - 2, sw + 4, sh + 4);
    cut(g, [sx, sy, sw, sh], 0);
  },
  hypr(g, scene, f, { outer: [x, y, w, h], screen }) {
    const { glows } = scene.pal;
    const bar = 54;
    g.fillStyle = 'rgba(13,14,22,.78)';
    box(g, x, y, w, bar, 16);
    g.fill();
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i ? 'rgba(255,255,255,.35)' : glows[0];
      box(g, x + 24 + (i ? 28 + i * 26 : 0), y + bar / 2 - 7, i ? 14 : 40, 14, 7);
      g.fill();
    }
    label(g, scene.brand, x + w / 2, y + bar / 2, { size: 24, weight: 600, align: 'center' });
    strokes(g, 'rgba(255,255,255,.8)', 2.5, [x + w - 41, y + 20, x + w - 27, y + 34], [x + w - 27, y + 20, x + w - 41, y + 34]);
    label(g, scene.sticker, x + w - 64, y + bar / 2, { size: 24, weight: 700, align: 'right', color: glows[1] });
    const top = y + 86;
    const rim = g.createLinearGradient(x, top, x + w, y + h);
    glows.forEach((c, i) => rim.addColorStop(i / 2, c));
    pane(g, [x, top, w, h - 86], f.radius + 4, rim);
    g.save();
    g.globalCompositeOperation = 'destination-out';
    box(g, ...screen, f.radius);
    g.fill();
    g.restore();
  },
};

export function drawFrame(g, scene, geo, glass, lit = true) {
  const f = FRAMES[scene.frame];
  g.lineCap = 'round';
  g.lineJoin = f === FRAMES.win95 || f === FRAMES.mac9 ? 'miter' : 'round';
  if (f.crt) crt(g, scene, f, geo, glass, lit);
  else DRAW[scene.frame](g, scene, f, geo);
}
