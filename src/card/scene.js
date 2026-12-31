// Lays out the card. The result is a plain list of things to draw, with the
// moment each one appears, so the live preview, the PNG and the text version
// all come from the same place. Nothing here touches the DOM.
import { FRAMES, geometry } from './frames.js';
import { commandFor, fmt, PAGES } from './pages.js';
import { makePalette } from './palette.js';
import { SHELLS } from '../core/share.js';
import { cleanWm } from '../core/wm.js';

// faces: what it is written with, normal and bold. Browsers fake bold badly, so a
//   font of one weight is written twice.
// adv: character width / font size. size: font size / row height. drop: from the
//   top of a row to where letters stand / row height.
export const FONTS = {
  vt323: { family: 'VT323', faces: ['vt323'], adv: 0.4, size: 1.18, drop: 0.79 },
  jetbrains: { family: 'JetBrains Mono', faces: ['regular', 'bold'], adv: 0.6, size: 0.8, drop: 0.76 },
  ibm3270: { family: 'IBM 3270', faces: ['ibm3270'], adv: 0.54, size: 0.889, drop: 0.709 },
  departure: { family: 'Departure Mono', faces: ['departure'], adv: 0.636, size: 0.755, drop: 0.739 },
  courier: { family: 'Courier Prime', faces: ['courier', 'courierBold'], adv: 0.6, size: 0.8, drop: 0.697 },
  // The visitor's own. ownFont() measures it, and adds `cols`: how many characters
  // wide a text is. Until then it sits on a grid, like the others.
  own: { family: 'Your own', faces: ['own', 'ownBold'], adv: 0.5, size: 0.833, drop: 0.765 },
};

export { SHELLS };

const PERIODS = {
  recent: { name: 'recent-history', flag: '--recent', sticker: 'RECENT', best: 'Top pick' },
  all: { name: 'all-time', flag: '--all', sticker: 'ALL TIME', best: 'Command of all time' },
};

/** Keeps the characters a username may have, so odd text can't get on the card. */
export const cleanUser = (s) => s.replace(/[^A-Za-z0-9._-]/g, '').slice(0, 20);

/** "Linux Year Recap", or Windows, or both. */
export function brandFor(logos) {
  const windows = logos.filter((l) => l.os === 'windows').length;
  return `${windows ? (windows === logos.length ? 'Windows' : 'Linux + Windows') : 'Linux'} Year Recap`;
}

/** "Arch + Kali", or "Ubuntu on WSL + Windows 11". */
export function systemNames(logos, wsl) {
  const names = (os) => logos.filter((l) => l.os === os).map((l) => l.name).join(' + ');
  if (!wsl || !names('linux')) return logos.map((l) => l.name).join(' + ');
  const parts = [`${names('linux')} on WSL`, names('windows')].filter(Boolean);
  return (logos[0].os === 'windows' ? parts.reverse() : parts).join(' + ');
}

function wrap(text, width, cols) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const line = lines.at(-1);
    if (line && cols(`${line} ${word}`) > width) lines.push(word);
    else lines[lines.length - 1] = line ? `${line} ${word}` : word;
  }
  return lines;
}

function promptFor(user, logo, shells, root) {
  if (logo.os !== 'windows') return `${user}@${logo.id}:~${root ? '#' : '$'} `;
  return `${shells.includes('powershell') ? 'PS ' : ''}C:\\Users\\${user}> `;
}

/**
 * @param {object} o
 * @param {string} o.page    a key of PAGES
 * @param o.stats     from computeStats()
 * @param o.awards    from judge(), for the trophies page
 * @param o.merged    from mergeLogos()
 * @param o.logos     the logos in it
 * @param {string} o.title
 * @param {string|null} o.roast
 * @param {{user: string, shells: string[], wm?: string, wsl?: boolean, period: number|'recent'|'all'}} o.who
 *   period: a year, 'recent' when the history has no timestamps, or 'all' years.
 * @param o.duel      {mine, friend, mySystems, friendSystems}, for the versus page
 * @param {string} o.link    the site's address, printed small in the corner
 * @param o.tools     from toolkit(). When given, this is the pentester edition
 * @param {string} o.colors  a key of COLORS
 * @param {string} o.frame   a key of FRAMES
 * @param {string} o.shape   a key of SHAPES
 * @param {boolean} o.fisheye a CRT only: glass that bulges, with the middle a little larger
 * @param {'none'|'aged'|'cracked'} o.wear a CRT only
 * @param {boolean} o.effects scanlines and glow
 * @param {number[]} [o.size] a custom size in place of the shape's own, for thumbnails
 */
export function buildScene({ page = 'overview', stats, awards, merged, logos, title, roast, who, duel, link = '', tools = null, colors = 'distro', frame = 'crt', shape = '4:3', fisheye = true, wear = 'none', effects = FRAMES[frame].effects, font = FRAMES[frame].font, size: design }) {
  const geo = geometry(frame, shape, design);
  const F = FONTS[font];
  const cols = F.cols ?? ((text) => text.length); // one character, one column
  const pal = makePalette(colors, logos, { pentest: Boolean(tools) });
  if (duel && pal.accents?.[1] && pal.accents[1] !== pal.accent) pal.second = pal.accents[1]; // the friend's own colour
  pal.tiers.forEach((c, i) => { pal[`tier${i}`] = c; });
  const user = cleanUser(who.user) || 'user';
  const period = PERIODS[who.period] ?? { name: String(who.period), flag: `--year ${who.period}`, sticker: String(who.period), best: 'Command of the year' };
  const [sx, sy, sw, sh] = geo.screen;
  const [x0, x1] = [sx + geo.pad[0], sx + sw - geo.pad[0]];
  const [y0, y1] = [sy + geo.pad[1], sy + sh - geo.pad[1]];
  const ops = [];
  const lines = []; // the text version

  // --- What to say ---
  const { head, list, beside: narrow = false } = PAGES[page][2]({
    stats, awards, title, user, period, tools, ...duel,
    systems: duel?.mySystems ?? systemNames(logos, who.wsl),
    shells: who.shells.map((s) => SHELLS[s]).join(' + '),
    wm: cleanWm(who.wm ?? '').trim(),
    windows: logos.some((l) => l.os === 'windows'),
    windowsShell: who.shells.every((s) => s === 'powershell' || s === 'cmd'),
    terminal: FRAMES[frame].name,
  });

  // --- Where to put it ---
  // Beside: logo left, everything else right. Stacked: the list gets the full width.
  const beside = narrow || shape === '16:9';
  const total = (rows) => rows.reduce((n, r) => n + r.h, 0);
  const width = x1 - x0;
  const roastLines = (rh) => { // leaves room for the cursor, which may stand in the margin
    const em = rh * F.size * F.adv;
    return roast ? wrap(roast, Math.floor((width - Math.max(0, em * 1.25 - geo.pad[0] / 2)) / (em * 1.06)) - 2, cols) : [''];
  };
  const PROMPT = 1.35;
  const body = total(head) + (beside ? 0 : 0.3) + total(list);
  const LINK = link ? 0.62 : 0;
  const need = (rh) => rh * (PROMPT + body + 0.3 + roastLines(rh).length * 1.12 + LINK);
  let rh = 62;
  while (rh > 6 && need(rh) > y1 - y0) rh -= 0.25;
  const size = rh * F.size;
  const adv = size * F.adv;
  const spare = (y1 - y0 - need(rh)) / 3;

  // --- Drawing helpers ---
  let clock = 650; // milliseconds; power-on comes first
  const text = (str, x, y, color, { bold = false, at = clock, dur = 0, scale = 1, stretch = 1 } = {}) => {
    const w = cols(str, bold) * adv * scale;
    ops.push({ kind: 'text', str, x, y: y + rh * F.drop * stretch, w, size: size * scale, adv: adv * scale, stretch: stretch / scale, color, bold, at, dur });
    return x + w;
  };
  /** A line of coloured runs, narrowed if it would not fit. One that is padded with spaces to fill a column names all that stand in it, so they line up in any font. */
  const runs = (parts, x, y, max, at) => {
    const rooms = parts.map(([str, , bold, column = [str]]) => Math.max(...column.map((s) => cols(s, bold))));
    const scale = Math.min(1, max / (rooms.reduce((n, w) => n + w, 0) * adv));
    parts.forEach(([str, color, bold, column], i) => {
      const word = column ? str.trim() : str;
      const before = str.indexOf(word) / (str.length - word.length || 1); // of its padding, the part on the left
      text(word, x + (rooms[i] - cols(word, bold)) * before * adv * scale, y, pal[color], { bold, at, scale, stretch: scale });
      x += rooms[i] * adv * scale;
    });
    lines.push(parts.map((p) => p[0]).join(''));
  };

  // --- The command that prints the card ---
  const prompt = promptFor(user, logos[0], who.shells, Boolean(tools));
  const cmd = commandFor(page, period, duel?.friend);
  const ps = Math.min(1, width / ((cols(prompt) + cols(cmd)) * adv));
  const cmdX = text(prompt, x0, y0, pal.dim, { scale: ps, stretch: ps });
  const typing = [clock + 150, clock + 700, clock + 850]; // starts, done, output begins
  text(cmd, cmdX, y0, pal.text, { at: typing[0], dur: typing[1] - typing[0], scale: ps, stretch: ps });
  const stops = Array.from({ length: cmd.length + 1 }, (_, i) => cols(cmd.slice(0, i)) * adv * ps); // where the cursor is after each letter
  ops.push({ kind: 'caret', x: cmdX, y: y0 + rh * 0.06, w: adv * ps * 0.9, h: rh * 0.94 * ps, stops, color: pal.text, at: clock, from: typing[0], dur: typing[1] - typing[0], until: typing[2] });
  lines.push(prompt + cmd, '');
  clock = typing[2];

  // --- Logo ---
  const top = y0 + rh * PROMPT + spare;
  const side = beside ? 0.36 : 0.42;
  const boxW = width * side;
  const boxH = rh * (beside ? body : total(head));
  const cw = Math.min(boxW / merged.w, boxH / merged.h / 2, 17);
  const lx = x0 + (boxW - cw * merged.w) / 2;
  const ly = top + (boxH - cw * 2 * merged.h) / 2;
  const first = Math.min(...merged.rows.flat().map((c) => c?.s ?? Infinity)); // "fill" never draws logo 0
  const step = Math.min(55, 1100 / (merged.h + head.length));
  merged.rows.forEach((row, y) => {
    const cells = row.flatMap((c, x) => (c ? [{ c: c.c, x: lx + x * cw, color: pal.ink(c.s, c.k, c.g, c.s - first) }] : []));
    if (cells.length) ops.push({ kind: 'cells', cells, y: ly + y * cw * 2, cw, ch: cw * 2, at: clock + y * step });
  });

  // --- Charts ---

  /** One bar an hour. The busiest one is lit, the rest stay quiet. */
  const hours = ({ hours: list, peak, h }, x, y, max, at) => {
    const most = Math.max(...list);
    const step = max / 24;
    const floor = y + rh * (h - 1.05);
    list.forEach((n, i) => {
      const tall = n ? Math.max(rh * 0.08, (n / most) * rh * (h - 1.25)) : rh * 0.03;
      ops.push({ kind: 'rise', x: x + i * step + step * 0.09, y: floor - tall, w: step * 0.82, h: tall, color: i === peak ? pal.bright : pal.accent, at: at + i * 14, dur: 380 });
      if (i % 6 === 0) text(`${String(i).padStart(2, '0')}h`, x + i * step, floor + rh * 0.06, pal.dim, { at, scale: 0.86, stretch: 0.86 });
    });
    lines.push(`  By hour: ${list.map((n, i) => `${i}h ${fmt(n)}`).filter((_, i) => list[i]).join(', ')}`);
  };

  /** Six skills as a web, with the scores written at the corners. The editor war sits beside it. */
  const radar = ({ radar: skills, war, h }, x, y, max, at) => {
    const wide = (s) => cols(`${s.name} `) + cols(String(s.score), true);
    const widest = (...at) => Math.max(...at.map((i) => wide(skills[i]))) + 0.5;
    const [left, right] = [widest(4, 5), widest(1, 2)];
    const wx = x + max * 0.62;
    const r = Math.min(rh * (h - 1.95) * 0.5, max * 0.19);
    // Labels stand left and right of the web, as large as the room allows.
    const small = Math.min(0.84, (wx - x - r * 1.74 - adv) / ((left + right) * adv));
    const [cx, cy] = [x + Math.max(left * adv * small + r * 0.87, (wx - x - r * 1.74 - (left + right) * adv * small) / 3 + left * adv * small + r * 0.87), y + rh * 1.02 + r];
    const corner = (i, k) => { const a = (i / 6) * Math.PI * 2 - Math.PI / 2; return [cx + Math.cos(a) * r * k, cy + Math.sin(a) * r * k]; };
    const ring = (k) => skills.map((_, i) => corner(i, typeof k === 'number' ? k : k(i)));
    for (const k of [1 / 3, 2 / 3, 1]) ops.push({ kind: 'poly', points: ring(k), stroke: pal.dim, width: 1.5, alpha: 0.55, at });
    skills.forEach((_, i) => ops.push({ kind: 'poly', points: [[cx, cy], corner(i, 1)], stroke: pal.dim, width: 1.5, alpha: 0.35, at }));
    const shape = ring((i) => Math.max(0.03, skills[i].score / 100));
    ops.push({ kind: 'poly', points: shape, fill: pal.accent, stroke: pal.accent, width: rh * 0.07, from: [cx, cy], at: at + 150, dur: 600 });
    shape.forEach(([px, py]) => ops.push({ kind: 'poly', points: Array.from({ length: 10 }, (_, i) => [px + Math.cos(i * 0.628) * rh * 0.12, py + Math.sin(i * 0.628) * rh * 0.12]), fill: pal.bright, solid: true, from: [cx, cy], at: at + 150, dur: 600 }));
    skills.forEach((s, i) => {
      const [px, py] = corner(i, 1);
      const w = wide(s) * adv * small;
      const tx = i % 3 === 0 ? px - w / 2 : px > cx ? px + adv * 0.5 : px - w - adv * 0.5;
      const ty = i === 0 ? py - rh * 0.98 : i === 3 ? py + rh * 0.06 : py - rh * 0.46;
      const end = text(`${s.name} `, tx, ty, pal.text, { at: at + 100, scale: small, stretch: small });
      text(String(s.score), end, ty, pal.bright, { bold: true, at: at + 100, scale: small, stretch: small });
    });
    lines.push(`  Skills: ${skills.map((s) => `${s.name} ${s.score}`).join(', ')}`);

    const room = x + max - wx;
    const line = (str, dy, color, bold) => { const scale = Math.min(1, room / (cols(str, bold) * adv)); text(str, wx, y + rh * dy, color, { bold, at: at + 200, scale, stretch: scale }); };
    line('Editor war', 0.6, pal.accent, true);
    const best = Math.max(1, war.sides[0].count);
    const nameW = adv * (Math.max(...war.sides.map((side) => cols(side.name))) + 1);
    const full = room - nameW - adv * (cols(fmt(best)) + 0.8);
    war.sides.forEach((side, i) => {
      const dy = 1.75 + i * 1.05;
      const w = side.count ? Math.max(adv * 0.35, full * (side.count / best)) : adv * 0.12;
      text(side.name, wx, y + rh * dy, side.count ? pal.text : pal.dim, { at: at + 200 });
      ops.push({ kind: 'bar', x: wx + nameW, y: y + rh * (dy + 0.2), w, h: rh * 0.6, cell: adv, color: side.count ? pal.accent : pal.dim, at: at + 250, dur: 350 });
      text(fmt(side.count), wx + nameW + w + adv * 0.6, y + rh * dy, side.count ? pal.text : pal.dim, { at: at + 250 });
    });
    line(war.verdict, 5.05, pal.bright);
    lines.push(`  Editor war: ${war.sides.map((s) => `${s.name} ${fmt(s.count)}`).join(', ')}. ${war.verdict}`);
  };

  /** Two bars growing apart from a shared name in the middle. */
  const duelRow = ({ name, a, b, show }, x, y, max, at) => {
    const mid = x + max / 2;
    const middle = adv * 6.5;
    const most = Math.max(a, b) || 1;
    const widest = Math.max(cols(show(a)), cols(show(b))) + 0.7;
    const ns = Math.min(1, (max / 2 - middle - adv * 1.5) / (adv * widest)); // huge numbers shrink before the bars vanish
    const room = max / 2 - middle - adv * widest * ns;
    const small = Math.min(1, (middle * 2 - adv) / (cols(name) * adv));
    text(name, mid - (cols(name) * adv * small) / 2, y, pal.text, { at, scale: small, stretch: small });
    [[a, -1, pal.accent], [b, 1, pal.second]].forEach(([value, side, color]) => {
      const w = Math.max(adv * 0.15, room * (value / most));
      ops.push({ kind: 'bar', x: side < 0 ? mid - middle - w : mid + middle, y: y + rh * 0.2, w, h: rh * 0.6, cell: adv, back: side < 0, color, at, dur: 350 });
      const label = show(value);
      text(label, side < 0 ? mid - middle - w - adv * (cols(label) + 0.6) * ns : mid + middle + w + adv * 0.6 * ns, y, value === most && a !== b ? pal.bright : pal.text, { at, scale: ns, stretch: ns });
    });
    lines.push(`  ${name.padEnd(14)}${show(a)} / ${show(b)}`);
  };

  // --- Rows ---
  const start = clock;
  let count = 0;
  const place = (rows, x, y) => {
    const max = x1 - x;
    for (const row of rows) {
      const at = start + count++ * step * 1.5;
      clock = Math.max(clock, at);
      if (row.runs) runs(row.runs, x, y, max, at);
      else if (row.rule) ops.push({ kind: 'rect', x, y: y + rh * 0.12, w: Math.min(max, (typeof row.rule === 'string' ? cols(row.rule, true) : row.rule) * adv), h: rh * 0.07, color: pal.dim, at });
      else if (row.big) {
        const scale = Math.min(1.9, max / (cols(row.big, true) * adv)); // double height, like a VT100
        const stretch = Math.min(1.95, scale * 1.5);
        text(row.big, x, y + (2.05 - stretch) * rh * 0.45, pal.bright, { bold: true, at, scale, stretch });
        lines.push(row.big);
      } else if (row.bar) {
        const { name, count: n, of } = row.bar;
        const short = (name) => (name.length > 15 ? `${name.slice(0, 13)}..` : name);
        const fit = Math.min(1, 15 / cols(short(name))); // no name takes more than 15 columns
        const nameW = (Math.max(...of.map((t) => Math.min(15, cols(short(t.name))))) + 1) * adv;
        const numW = (Math.max(...of.map((t) => cols(fmt(t.count)))) + 0.7) * adv;
        const w = Math.max(adv * 0.5, (max - nameW - numW) * (n / of[0].count));
        text(short(name), x, y, pal.text, { at, scale: fit, stretch: fit });
        ops.push({ kind: 'bar', x: x + nameW, y: y + rh * 0.2, w, h: rh * 0.6, cell: adv, color: pal.accent, at, dur: 350 });
        text(fmt(n), x + nameW + w + adv * 0.7, y, pal.text, { at });
        lines.push(`  ${name.padEnd(18)}${fmt(n)}`);
      } else if (row.blocks) {
        const [top, h] = row.tall ? [0, 0.82] : [0.36, 0.44];
        const wide = Math.min(adv * 3, max / 8);
        pal[row.blocks].forEach((color, i) => ops.push({ kind: 'rect', x: x + i * wide, y: y + rh * top, w: wide, h: rh * h, color, at }));
      } else if (row.hours) {
        hours(row, x, y, max, at);
      } else if (row.radar) {
        radar(row, x, y, max, at);
      } else if (row.versus) {
        const [a, b] = row.versus;
        const mid = x + max / 2;
        const small = Math.min(1, (max / 2 - adv * 7) / (Math.max(cols(a, true), cols(b, true)) * adv));
        text(a, mid - adv * (cols(a, true) * small + 7), y, pal.accent, { bold: true, at, scale: small, stretch: small });
        text(b, mid + adv * 7, y, pal.second, { bold: true, at, scale: small, stretch: small });
      } else if (row.duel) {
        duelRow(row.duel, x, y, max, at);
      }
      y += row.h * rh;
    }
    return y;
  };
  const ix = x0 + boxW + rh * 0.8;
  if (beside) place([...head, ...list], ix, top);
  else place(list, x0, place(head, ix, top) + rh * 0.3 + spare);
  clock += 350;

  // --- Roast, then the cursor ---
  const rs = 1.06;
  const words = roastLines(rh);
  let y = y1 - (words.length * 1.12 + LINK) * rh;
  const gap = (y - rh * 0.06 - sy) / sh; // the empty strip above the roast, where a worn tube may tear
  let cx;
  if (roast) {
    text('>', x0, y, pal.dim, { scale: rs, at: clock });
    for (const part of words) {
      const dur = part.length * 16;
      cx = text(part, x0 + 2 * adv * rs, y, pal.bright, { scale: rs, at: clock, dur });
      clock += dur;
      y += rh * 1.12;
    }
    lines.push('', `> ${roast}`);
  } else {
    cx = text(prompt, x0, y, pal.dim, { scale: ps, stretch: ps });
    y += rh * 1.12;
  }
  ops.push({ kind: 'rect', caret: true, x: Math.min(cx + adv * 0.3, x1 + geo.pad[0] / 2 - adv), y: y - rh * 1.02, w: adv * 0.95, h: rh * 0.94, color: pal.bright, at: clock });

  if (link) { // light and slanted, like a signature
    const small = Math.min(rh * 0.52, (width * 0.6) / (link.length * 0.6));
    const w = link.length * small * 0.6;
    ops.push({ kind: 'text', light: true, str: link, x: x1 - w, y: y1 - rh * 0.04, w, size: small, adv: small * 0.6, stretch: 1, color: pal.text, at: clock });
    lines.push('', link);
  }

  return { geo, ops, pal, page, pentest: Boolean(tools), font: F, frame, fisheye, wear: FRAMES[frame].crt ? wear : 'none', effects, brand: tools ? 'Pentester Edition' : brandFor(logos), sticker: period.sticker, gap, typing: [typing[0], typing[2]], duration: clock + 100, text: lines.join('\n') };
}
