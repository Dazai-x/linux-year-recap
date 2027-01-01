import { GROUPS, HOUSEKEEPING, KNOWN } from './known.js';
import { SCRIPT_LABEL } from './shell.js';
import { Clock, moment } from './time.js';
import { findTypos, rarest } from './typos.js';

/**
 * Can this name appear on screen? Well-known commands always can. Anything
 * else must have been used at least three times and must not look like a
 * password or token typed at the prompt by accident.
 */
export function isShowable(name, count) {
  if (KNOWN.has(name) || name === SCRIPT_LABEL) return true;
  if (count < 3 || name.length > 24) return false;
  const mixed = /[A-Z]/.test(name) + /[a-z]/.test(name) + /\d/.test(name);
  if (mixed === 3 || (mixed === 2 && name.length > 11 && /\d/.test(name))) return false;
  return !/^[0-9a-f]{8,}$/i.test(name);
}

/** Years that have commands, newest first: [{ year, count }]. */
export function listYears(commands) {
  const years = new Map();
  for (const c of commands) {
    const when = moment(c);
    if (when) years.set(when.year, (years.get(when.year) ?? 0) + 1);
  }
  return [...years].map(([year, count]) => ({ year, count })).sort((a, b) => b.year - a.year);
}

/** In January and February people still want last year's recap. */
export function defaultYear(years, now = new Date()) {
  if (!years.length) return null;
  const wanted = now.getMonth() < 2 ? now.getFullYear() - 1 : now.getFullYear();
  return years.find((y) => y.year === wanted)?.year ?? years[0].year;
}

/**
 * @param commands from parseHistory()
 * @param {{year?: number|null, undated?: boolean, hidden?: Set<string>, picked?: Set<string>, best?: string|null}} options
 *   undated: with a year, also count commands that have no date (PowerShell saves none).
 *   picked: show these in the list instead of the five most used.
 *   best: the command of the year, instead of working it out.
 *   Hidden names count towards the total and appear nowhere else.
 */
export function computeStats(commands, { year = null, undated = false, hidden = new Set(), picked = new Set(), best = null } = {}) {
  const counts = new Map();
  const clock = new Clock();
  let total = 0;
  let sudo = 0;
  for (const c of commands) {
    const when = moment(c);
    if (year !== null && (when ? when.year !== year : !undated)) continue;
    total++;
    if (c.s) sudo++;
    if (c.n) counts.set(c.n, (counts.get(c.n) ?? 0) + 1);
    if (when) clock.add(when, c.n);
  }
  const allTypos = findTypos(counts);
  const slips = new Set(allTypos.map((t) => t.name));
  const showable = [...counts]
    .map(([name, count]) => ({ name, count }))
    .filter(({ name, count }) => isShowable(name, count) || slips.has(name)) // a typo is one letter from a known command
    .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1));
  const visible = showable.filter((c) => !hidden.has(c.name));
  const names = new Set(visible.map((c) => c.name));
  const chosen = visible.filter((c) => picked.has(c.name));
  const typos = allTypos.filter((t) => names.has(t.name) && !hidden.has(t.meant));
  const time = clock.summary((name) => names.has(name));
  return {
    total,
    sudo: hidden.has('sudo') ? null : sudo,
    top: (chosen.length ? chosen : visible).slice(0, 5),
    ofTheYear: visible.find((c) => c.name === best) ?? visible.find((c) => !HOUSEKEEPING.has(c.name) && !slips.has(c.name)) ?? visible[0] ?? null,
    time, // null without timestamps
    typos,
    rarest: rarest(visible, allTypos),
    distinct: counts.size,
    showable, // for the commands menu, hidden ones included
    visible,
    hides: (name) => hidden.has(name),
    count: (list) => list.reduce((n, name) => n + (hidden.has(name) ? 0 : counts.get(name) ?? 0), 0),
  };
}

// apt is missing on purpose: Debian, Ubuntu, Mint, Kali and many more use it, so
// it says nothing about which one you run.
const PACKAGE_MANAGERS = {
  pacman: 'arch', yay: 'arch', paru: 'arch', dnf: 'fedora', yum: 'fedora',
  emerge: 'gentoo', 'xbps-install': 'void', apk: 'alpine', zypper: 'opensuse', 'nixos-rebuild': 'nixos',
  winget: 'windows_11', choco: 'windows_11', scoop: 'windows_11',
};

// Commands that only a Mac has. Left out: open, say and others that Linux can have too.
const MAC_ONLY = [...GROUPS.macSettings, 'pbcopy', 'pbpaste', 'sw_vers', 'mdfind', 'mdls', 'osascript', 'caffeinate', 'xcodebuild', 'xcrun', 'xcode-select', 'codesign', 'screencapture', 'qlmanage', 'system_profiler', 'mas', 'yabai', 'skhd', 'aerospace'];

/** Did this history come from some Linux, even if it doesn't say which? */
export const looksLinux = (stats) => stats.count([...GROUPS.packages.filter((c) => !/^(brew|winget|choco|scoop|Install-.*)$/.test(c)), ...GROUPS.systemd, 'nixos-rebuild', 'lsblk', 'xdg-open']) > 0;

/** Guesses the system from commands that only one of them has, or null. */
export function guessDistro(stats) {
  const mac = stats.count(MAC_ONLY);
  // Homebrew runs on Linux too, so on its own it only counts when nothing else says Linux.
  if (mac ? !looksLinux(stats) || mac > stats.count(Object.keys(PACKAGE_MANAGERS)) : stats.count(['brew']) && !looksLinux(stats)) return 'macos';
  const best = Object.keys(PACKAGE_MANAGERS)
    .map((pm) => [pm, stats.count([pm])])
    .sort((a, b) => b[1] - a[1])[0];
  return best[1] ? PACKAGE_MANAGERS[best[0]] : null;
}
