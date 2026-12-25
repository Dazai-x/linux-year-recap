// Lays out the card. The result is a plain list of things to draw, with the
// moment each one appears, so the live preview, the PNG and the text version
// all come from the same place. Nothing here touches the DOM.
import { FRAMES, geometry } from './frames.js';
import { makePalette } from './palette.js';

const fmt = (n) => n.toLocaleString('en-US');

// adv: character width / font size. size: font size / row height.
export const FONTS = {
  vt323: { family: 'VT323', adv: 0.4, size: 1.18, drop: 0.79 },
  jetbrains: { family: 'JetBrains Mono', adv: 0.6, size: 0.8, drop: 0.76 },
};

export const SHELLS = { bash: 'bash', zsh: 'zsh', fish: 'fish', powershell: 'PowerShell', cmd: 'cmd' };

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

function wrap(text, width) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const line = lines.at(-1);
    if (line && line.length + 1 + word.length > width) lines.push(word);
    else lines[lines.length - 1] = line ? `${line} ${word}` : word;
  }
  return lines;
}

function promptFor(user, logo, shells) {
  if (logo.os !== 'windows') return `${user}@${logo.id}:~$ `;
  return `${shells.includes('powershell') ? 'PS ' : ''}C:\\Users\\${user}> `;
}

/**
 * @param {object} o
 * @param o.stats     from computeStats()
 * @param o.merged    from mergeLogos()
 * @param o.logos     the logos in it
 * @param {string} o.title
 * @param {string|null} o.roast
 * @param {{user: string, shells: string[], wsl?: boolean, period: number|'recent'|'all'}} o.who
 *   period: a year, 'recent' when the history has no timestamps, or 'all' years.
 * @param {string} o.frame   a key of FRAMES
 * @param {string} o.shape   a key of SHAPES
 * @param {boolean} o.fisheye a CRT only: glass that bulges, with the middle a little larger
 * @param {'none'|'aged'|'cracked'} o.wear a CRT only
 * @param {boolean} o.effects scanlines and glow
 * @param {number[]} [o.size] a custom size in place of the shape's own, for thumbnails
 */
export function buildScene({ stats, merged, logos, title, roast, who, phosphor = 'distro', frame = 'crt', shape = '4:3', fisheye = true, wear = 'none', effects = FRAMES[frame].effects, font = FRAMES[frame].font, size: design }) {
  const geo = geometry(frame, shape, design);
  const F = FONTS[font];
  const pal = makePalette(phosphor, logos);
  const user = cleanUser(who.user) || 'user';
  const period = PERIODS[who.period] ?? { name: String(who.period), flag: `--year ${who.period}`, sticker: String(who.period), best: 'Command of the year' };
  const [sx, sy, sw, sh] = geo.screen;
  const [x0, x1] = [sx + geo.pad[0], sx + sw - geo.pad[0]];
  const [y0, y1] = [sy + geo.pad[1], sy + sh - geo.pad[1]];
  const ops = [];
  const lines = []; // the text version

  // --- What to say. h is the height in rows. ---
  const kv = (key, ...value) => ({ h: 1, runs: [[`${key}: `, 'accent', true], ...value] });
  const head = [
    { h: 1, runs: [[user, 'accent', true], ['@', 'text'], [period.name, 'accent', true]] },
    { h: 0.5, rule: user.length + 1 + period.name.length },
    { h: 2.1, big: title },
    kv(logos.some((l) => l.os === 'windows') ? 'System' : 'Distro', [systemNames(logos, who.wsl), 'text']),
    kv('Shell', [who.shells.map((s) => SHELLS[s]).join(' + '), 'text']),
    kv('Commands', [fmt(stats.total), 'text']),
  ];
  if (stats.activeDays) head.push(kv('Uptime', [`${fmt(stats.activeDays)} active day${stats.activeDays === 1 ? '' : 's'}`, 'text']));
  if (stats.sudo !== null) head.push(kv(who.shells.every((s) => s === 'powershell' || s === 'cmd') ? 'As admin' : 'Sudo', [`${fmt(stats.sudo)} time${stats.sudo === 1 ? '' : 's'}`, 'text']));
  const list = [];
  if (stats.ofTheYear) list.push({ ...kv(period.best, [stats.ofTheYear.name, 'bright', true], [` x${fmt(stats.ofTheYear.count)}`, 'dim']), h: 1.12 });
  for (const top of stats.top) list.push({ h: 1, top });
  list.push({ h: 0.95, blocks: true });

  // --- Where to put it ---
  // Beside: logo left, everything else right. Stacked: the list gets the full width.
  const beside = shape === '16:9';
  const total = (rows) => rows.reduce((n, r) => n + r.h, 0);
  const width = x1 - x0;
  const roastLines = (rh) => (roast ? wrap(roast, Math.floor(width / (rh * F.size * F.adv * 1.06)) - 2) : ['']);
  const PROMPT = 1.35;
  const body = total(head) + (beside ? 0 : 0.3) + total(list);
  const need = (rh) => rh * (PROMPT + body + 0.3 + roastLines(rh).length * 1.12);
  let rh = 62;
  while (rh > 6 && need(rh) > y1 - y0) rh -= 0.25;
  const size = rh * F.size;
  const adv = size * F.adv;
  const spare = (y1 - y0 - need(rh)) / 3;

  // --- Drawing helpers ---
  let clock = 650; // milliseconds; power-on comes first
  const text = (str, x, y, color, { bold = false, at = clock, dur = 0, scale = 1, stretch = 1 } = {}) => {
    ops.push({ kind: 'text', str, x, y: y + rh * F.drop * stretch, size: size * scale, adv: adv * scale, stretch: stretch / scale, color, bold, at, dur });
    return x + str.length * adv * scale;
  };
  /** A line of coloured runs, narrowed if it would not fit. */
  const runs = (parts, x, y, max, at) => {
    const length = parts.reduce((n, [str]) => n + str.length, 0);
    const scale = Math.min(1, max / (length * adv));
    for (const [str, color, bold] of parts) x = text(str, x, y, pal[color], { bold, at, scale, stretch: scale });
    lines.push(parts.map((p) => p[0]).join(''));
  };

  // --- The command that prints the card ---
  const prompt = promptFor(user, logos[0], who.shells);
  const cmd = `recap ${period.flag}`;
  const ps = Math.min(1, width / ((prompt.length + cmd.length) * adv));
  const cmdX = text(prompt, x0, y0, pal.dim, { scale: ps, stretch: ps });
  const typing = [clock + 150, clock + 700, clock + 850]; // starts, done, output begins
  text(cmd, cmdX, y0, pal.text, { at: typing[0], dur: typing[1] - typing[0], scale: ps, stretch: ps });
  ops.push({ kind: 'caret', x: cmdX, y: y0 + rh * 0.06, w: adv * ps * 0.9, h: rh * 0.94 * ps, step: adv * ps, chars: cmd.length, color: pal.text, at: clock, from: typing[0], dur: typing[1] - typing[0], until: typing[2] });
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

  // --- Rows ---
  const start = clock;
  let count = 0;
  const place = (rows, x, y) => {
    const max = x1 - x;
    for (const row of rows) {
      const at = start + count++ * step * 1.5;
      clock = Math.max(clock, at);
      if (row.runs) runs(row.runs, x, y, max, at);
      else if (row.rule) ops.push({ kind: 'rect', x, y: y + rh * 0.12, w: Math.min(max, row.rule * adv), h: rh * 0.07, color: pal.dim, at });
      else if (row.big) {
        const scale = Math.min(1.9, max / (row.big.length * adv)); // double height, like a VT100
        const stretch = Math.min(1.95, scale * 1.5);
        text(row.big, x, y + (2.05 - stretch) * rh * 0.45, pal.bright, { bold: true, at, scale, stretch });
        lines.push(row.big);
      } else if (row.top) {
        const { name, count: n } = row.top;
        const names = stats.top.map((t) => Math.min(15, t.name.length));
        const nameW = (Math.max(...names) + 1) * adv;
        const numW = (Math.max(...stats.top.map((t) => fmt(t.count).length)) + 0.7) * adv;
        const w = Math.max(adv * 0.5, (max - nameW - numW) * (n / stats.top[0].count));
        text(name.length > 15 ? `${name.slice(0, 13)}..` : name, x, y, pal.text, { at });
        ops.push({ kind: 'bar', x: x + nameW, y: y + rh * 0.2, w, h: rh * 0.6, cell: adv, color: pal.accent, at, dur: 350 });
        text(fmt(n), x + nameW + w + adv * 0.7, y, pal.text, { at });
        lines.push(`  ${name.padEnd(18)}${fmt(n)}`);
      } else if (row.blocks) {
        pal.blocks.forEach((color, i) => ops.push({ kind: 'rect', x: x + i * adv * 3, y: y + rh * 0.36, w: adv * 3, h: rh * 0.44, color, at }));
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
  let y = y1 - words.length * 1.12 * rh;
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
  ops.push({ kind: 'rect', caret: true, x: Math.min(cx + adv * 0.3, x1 + geo.pad[0] / 2 - adv), y: y - rh * 1.02, w: adv * 0.95, h: rh * 0.94, color: pal.text, at: clock });

  return { geo, ops, pal, font: F, frame, fisheye, wear: FRAMES[frame].crt ? wear : 'none', effects, brand: brandFor(logos), sticker: period.sticker, gap, typing: [typing[0], typing[2]], duration: clock + 100, text: lines.join('\n') };
}
