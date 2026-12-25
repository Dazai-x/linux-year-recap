import { HOUSEKEEPING, KNOWN } from './known.js';
import { SCRIPT_LABEL } from './shell.js';

const yearOf = (t) => new Date(t * 1000).getFullYear();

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
  for (const { t } of commands) if (t !== null) years.set(yearOf(t), (years.get(yearOf(t)) ?? 0) + 1);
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
  const days = new Set();
  let total = 0;
  let sudo = 0;
  let dated = 0;
  for (const { n, t, s } of commands) {
    if (year !== null && (t === null ? !undated : yearOf(t) !== year)) continue;
    total++;
    if (s) sudo++;
    if (n) counts.set(n, (counts.get(n) ?? 0) + 1);
    if (t !== null) {
      dated++;
      const d = new Date(t * 1000);
      days.add(d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate());
    }
  }
  const showable = [...counts]
    .map(([name, count]) => ({ name, count }))
    .filter(({ name, count }) => isShowable(name, count))
    .sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1));
  const visible = showable.filter((c) => !hidden.has(c.name));
  const chosen = visible.filter((c) => picked.has(c.name));
  return {
    total,
    sudo: hidden.has('sudo') ? null : sudo,
    top: (chosen.length ? chosen : visible).slice(0, 5),
    ofTheYear: visible.find((c) => c.name === best) ?? visible.find((c) => !HOUSEKEEPING.has(c.name)) ?? visible[0] ?? null,
    activeDays: dated ? days.size : null,
    perDay: dated ? Math.round(dated / days.size) : null,
    showable, // for the "hide commands" list, hidden ones included
    visible,
    count: (names) => names.reduce((n, name) => n + (hidden.has(name) ? 0 : counts.get(name) ?? 0), 0),
  };
}

const PACKAGE_MANAGERS = {
  pacman: 'arch', yay: 'arch', paru: 'arch', dnf: 'fedora', yum: 'fedora', apt: 'ubuntu', 'apt-get': 'ubuntu',
  nala: 'debian', emerge: 'gentoo', 'xbps-install': 'void', apk: 'alpine', zypper: 'opensuse', 'nixos-rebuild': 'nixos',
  winget: 'windows_11', choco: 'windows_11', scoop: 'windows_11',
};

/** Guesses the system from the package manager used most, or null. */
export function guessDistro(stats) {
  const best = Object.keys(PACKAGE_MANAGERS)
    .map((pm) => [pm, stats.count([pm])])
    .sort((a, b) => b[1] - a[1])[0];
  return best[1] ? PACKAGE_MANAGERS[best[0]] : null;
}
