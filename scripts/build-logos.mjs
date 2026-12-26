// Builds src/data/logos.json from fastfetch's ASCII logos.
//
//   npm run logos                          download from the pinned commit
//   npm run logos -- --from ../fastfetch   use a local checkout instead
//
// The output is committed, so building the site never needs the network.
// To add a distro, add a line to DISTROS and run this again.
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = 'fastfetch-cli/fastfetch';
const COMMIT = 'e81b6d421ef12ac20755ac45c59abff698555458';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// id is the .txt file name in src/logo/ascii/<first letter>/
const DISTROS = [
  ['arch', 'Arch'],
  ['omarchy', 'Omarchy'],
  ['ubuntu', 'Ubuntu'],
  // Its own blue is too dark for a dark screen.
  ['xubuntu', 'Xubuntu', { accent: 'blue', colors: ['blue', 'default'] }],
  ['debian', 'Debian'],
  ['fedora', 'Fedora'],
  ['kali', 'Kali'],
  ['linuxmint', 'Mint'],
  ['manjaro', 'Manjaro'],
  ['endeavouros', 'EndeavourOS'],
  ['cachyos', 'CachyOS'],
  ['nixos', 'NixOS'],
  ['gentoo', 'Gentoo'],
  ['pop', 'Pop!_OS'],
  ['opensuse', 'openSUSE'],
  ['void', 'Void'],
  ['alpine', 'Alpine'],
  ['parrot', 'Parrot'],
  ['zorin', 'Zorin'],
  ['garuda', 'Garuda'],
  ['nobara', 'Nobara'],
  ['steamos', 'SteamOS'],
  ['pikaos', 'PikaOS'],
  ['vanilla', 'Vanilla OS'],
  ['ultramarine', 'Ultramarine'],
  ['secureblue', 'secureblue'],
  ['asahi', 'Asahi'],
  ['artix', 'Artix'],
  ['mx', 'MX'],
  ['rocky', 'Rocky'],
  ['elementary', 'elementary'],
  // Plain Tux, for a distro that isn't here or that nobody told us yet.
  ['linux', 'Linux', { accent: 'yellow' }],
  // fastfetch gives every Windows logo yellow keys. Use the logo's own colour.
  ['windows_11', 'Windows 11', { os: 'windows', accent: 'blue' }],
  ['windows_8', 'Windows 10', { os: 'windows', accent: 'cyan' }],
  ['windows', 'Windows 7', { os: 'windows', accent: 'green' }],
  ['windows_95', 'Windows 95', { os: 'windows', accent: 'cyan' }],
];

// fastfetch's FF_COLOR_FG_* macros, from src/common/color.h
const ANSI = {
  BLACK: 'black', RED: 'red', GREEN: 'green', YELLOW: 'yellow',
  BLUE: 'blue', MAGENTA: 'magenta', CYAN: 'cyan', WHITE: 'white', DEFAULT: 'default',
  LIGHT_BLACK: 'lightBlack', LIGHT_RED: 'lightRed', LIGHT_GREEN: 'lightGreen',
  LIGHT_YELLOW: 'lightYellow', LIGHT_BLUE: 'lightBlue', LIGHT_MAGENTA: 'lightMagenta',
  LIGHT_CYAN: 'lightCyan', LIGHT_WHITE: 'lightWhite',
};

const hex = (r, g, b) => '#' + [r, g, b].map((n) => Number(n).toString(16).padStart(2, '0')).join('');

function xterm256(n) {
  if (n < 16) return Object.values(ANSI).filter((v) => v !== 'default')[n];
  if (n >= 232) return hex(8 + (n - 232) * 10, 8 + (n - 232) * 10, 8 + (n - 232) * 10);
  const step = (v) => (v ? 55 + v * 40 : 0);
  n -= 16;
  return hex(step(Math.floor(n / 36)), step(Math.floor(n / 6) % 6), step(n % 6));
}

/** Reads one C colour expression, e.g. `FF_COLOR_FG_RED` or `FF_COLOR_FG_RGB "1;2;3"`. */
export function parseColor(expr) {
  const m = /FF_COLOR_FG_([A-Z0-9_]+)\s*(?:"([^"]*)")?/.exec(expr);
  if (!m) return 'default';
  if (m[1] === '256') return xterm256(Number(m[2]));
  if (m[1] === 'RGB') return hex(...m[2].split(';'));
  if (!ANSI[m[1]]) throw new Error(`Unknown colour macro: ${expr}`);
  return ANSI[m[1]];
}

/** Finds the colours for one logo in a fastfetch .inc file. */
export function parseColors(inc, id) {
  const symbol = `FASTFETCH_DATATEXT_LOGO_${id.toUpperCase()}`;
  const at = inc.search(new RegExp(`\\.lines = ${symbol},`));
  if (at < 0) throw new Error(`${symbol} not found`);
  const body = inc.slice(at, inc.indexOf('#endif', at));
  const list = /\.colors = \{([^}]*)\}/.exec(body);
  const colors = list[1].split(',').map((s) => s.trim()).filter(Boolean).map(parseColor);
  const keys = /\.colorKeys = ([^,\n]+)/.exec(body);
  return { colors, accent: keys ? parseColor(keys[1]) : colors[0] };
}

/**
 * Turns fastfetch art into two parallel grids: characters, and the colour
 * number of each character. Follows logoLineCacheBuild() in src/logo/logo.c:
 *   $1..$9  switch colour, and the colour carries over to the next line
 *   $$      a literal dollar (Debian's logo is full of them)
 *   $x      a literal dollar followed by x
 * Colour codes are removed here, before anything measures a line.
 */
export function parseArt(text) {
  const art = [];
  const ink = [];
  let color = 0;
  for (const line of text.replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n')) {
    let a = '';
    let k = '';
    const chars = Array.from(line.replace(/\t/g, '    ').replaceAll('\u2800', ' '));
    for (let i = 0; i < chars.length; i++) {
      if (chars[i] === '$') {
        const next = chars[i + 1];
        if (next >= '1' && next <= '9') {
          color = Number(next) - 1;
          i++;
          continue;
        }
        if (next === '$') i++;
      }
      a += chars[i];
      k += color;
    }
    const end = a.trimEnd().length;
    art.push(a.slice(0, end));
    ink.push(k.slice(0, end));
  }
  // Drop shared left margin and empty rows, so centring works on the drawing.
  while (art.length && !art[0]) { art.shift(); ink.shift(); }
  const margin = Math.min(...art.filter(Boolean).map((l) => l.length - l.trimStart().length));
  return { art: art.map((l) => l.slice(margin)), ink: ink.map((l) => l.slice(margin)) };
}

async function main() {
  const from = process.argv.includes('--from') ? process.argv[process.argv.indexOf('--from') + 1] : null;
  const cache = new Map();
  const load = (path) => {
    if (!cache.has(path)) {
      cache.set(path, from
        ? readFile(join(from, path), 'utf8')
        : fetch(`https://raw.githubusercontent.com/${REPO}/${COMMIT}/${path}`).then((r) => {
            if (!r.ok) throw new Error(`${r.status} for ${path}`);
            return r.text();
          }));
    }
    return cache.get(path);
  };

  const logos = [];
  for (const [id, name, extra] of DISTROS) {
    const dir = `src/logo/ascii/${id[0]}`;
    const { art, ink } = parseArt(await load(`${dir}/${id}.txt`));
    const { colors, accent } = parseColors(await load(`${dir}.inc`), id);
    const w = Math.max(...art.map((l) => l.length));
    const used = Math.max(...ink.join('').split('').map(Number));
    if (used >= colors.length) throw new Error(`${id} uses colour ${used + 1} but defines ${colors.length}`);
    logos.push({ id, name, os: 'linux', w, h: art.length, accent, colors, ...extra, art, ink });
    console.log(`${name.padEnd(12)} ${w}x${art.length}  ${colors.join(' ')}`);
  }

  const out = { source: `https://github.com/${REPO}/tree/${COMMIT}/src/logo/ascii`, license: 'MIT', logos };
  await writeFile(join(ROOT, 'src/data/logos.json'), JSON.stringify(out, null, 1) + '\n');
  await writeFile(join(ROOT, 'src/data/LICENSE-fastfetch.txt'), await load('LICENSE'));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
