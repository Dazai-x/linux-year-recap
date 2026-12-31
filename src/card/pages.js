// What the card prints. Each page is a head, which sits beside the logo, and a
// list, which gets the full width under it. Rows are plain data; scene.js knows
// how to place them. h is a row's height. A run is [text, colour, bold, column]:
// column lists the texts it lines up with in other rows.
import { isDesktop } from '../core/wm.js';
import { bootLog, editorWar, skillRadar } from '../core/awards.js';
import { GROUPS } from '../core/known.js';
import { clockText, dayText } from '../core/time.js';

export const fmt = (n) => n.toLocaleString('en-US');
const plural = (n, one) => `${fmt(n)} ${one}${n === 1 ? '' : 's'}`;
const kv = (key, ...value) => ({ h: 1, runs: [[`${key}: `, 'accent', true], ...value] });
// Not bold like the other names: bold closes the gaps in a pixel W and M.
const wm = (name) => (isDesktop(name) ? kv('DE', [name, 'text']) : { h: 1, runs: [['WM: ', 'accent'], [name, 'text']] });
const BLOCKS = { h: 0.95, blocks: 'blocks' };

function names({ user, period, title }) {
  return [
    { h: 1, runs: [[user, 'accent', true], ['@', 'text'], [period.name, 'accent', true]] },
    { h: 0.5, rule: `${user}@${period.name}` },
    { h: 2.1, big: title },
  ];
}

function head(x) {
  const { stats, windows } = x;
  const rows = [
    ...names(x),
    kv(windows ? 'System' : 'Distro', [x.systems, 'text']),
    kv('Shell', [x.shells, 'text']),
    ...(x.wm ? [wm(x.wm)] : []),
    kv('Commands', [fmt(stats.total), 'text']),
  ];
  if (stats.time) rows.push(kv('Uptime', [plural(stats.time.activeDays, 'active day'), 'text']));
  if (stats.sudo !== null) rows.push(kv(x.windowsShell ? 'As admin' : 'Sudo', [plural(stats.sudo, 'time'), 'text']));
  return rows;
}

function overview(x) {
  const { stats, tools } = x;
  const top = tools ?? stats.top;
  const best = tools?.[0] ?? stats.ofTheYear;
  const list = [];
  if (best) list.push({ ...kv(tools ? 'Weapon of choice' : x.period.best, [best.name, 'bright', true], [` x${fmt(best.count)}`, 'dim']), h: 1.12 });
  for (const c of top) list.push({ h: 1, bar: { name: c.name, count: c.count, of: top } });
  return { head: head(x), list: [...list, BLOCKS] };
}

function clock(x) {
  const { time } = x.stats;
  if (!time) return { head: head(x), list: [{ h: 1, runs: [['This history has no timestamps, so there is no clock.', 'text']] }, BLOCKS] };
  const { latest } = time;
  return {
    head: head(x),
    list: [
      { h: 3.2, hours: time.hours, peak: time.peak },
      kv('Busiest hour', [`${clockText(time.peak * 60)}`, 'bright', true], [` ${plural(time.hours[time.peak], 'command')}`, 'dim']),
      kv('Longest streak', [plural(time.streak, 'day'), 'bright', true]),
      kv('Latest night', [clockText(latest.minute), 'bright', true], [` on ${dayText(latest.day)}${latest.name ? `, running ${latest.name}` : ''}`, 'dim']),
      BLOCKS,
    ],
  };
}

function skills(x) {
  return { head: head(x), list: [{ h: 6.9, radar: skillRadar(x.stats), war: editorWar(x.stats) }] };
}

function trophies(x) {
  const { stats, awards } = x;
  const list = [{ h: 1.15, runs: [['Rarity: ', 'accent', true], [awards.rank, `tier${awards.level}`, true], [`  ${awards.earned.length} of ${awards.list.length} achievements`, 'dim']] }];
  const best = awards.earned.slice(0, 4);
  const pad = Math.max(0, ...best.map((a) => a.name.length)) + 2;
  for (const a of best) list.push({ h: 1, runs: [['+ ', `tier${['common', 'uncommon', 'rare', 'epic', 'legendary'].indexOf(a.tier)}`, true], [a.name.padEnd(pad), 'bright', false, best.map((b) => `${b.name}  `)], [a.how, 'dim']] });
  if (!best.length) list.push({ h: 1, runs: [['No achievements yet. The year is young.', 'text']] });
  if (stats.typos.length) list.push(kv('Typos', ...stats.typos.slice(0, 3).flatMap((t, i) => [[`${i ? '  ' : ''}${t.name}`, 'bright', true], [` x${fmt(t.count)}`, 'dim']])));
  if (stats.rarest) list.push(kv('Rarest command', [stats.rarest.name, 'bright', true], [` x${fmt(stats.rarest.count)}`, 'dim']));
  return { head: head(x), list };
}

/** The fields of the real thing, filled with this year's numbers. */
function neofetch(x) {
  const { stats, user, period, title } = x;
  const packages = ['pacman', 'yay', 'paru', 'apt', 'apt-get', 'dnf', 'zypper', 'emerge', 'flatpak', 'snap', 'brew', 'nix', 'winget', 'choco', 'scoop']
    .map((name) => [name, stats.count([name])]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]).slice(0, 2);
  const editor = stats.visible.find((c) => [...GROUPS.vim, ...GROUPS.nano, ...GROUPS.emacs, 'hx', 'code', 'notepad'].includes(c.name));
  const speed = (c) => `${c.name} @ ${(c.count / 1000).toFixed(2)}GHz`;
  const rows = [
    ...names({ user, period, title }).slice(0, 2),
    kv('OS', [x.systems, 'text']),
    kv('Host', [title, 'text']),
    kv('Kernel', [`${fmt(stats.total)}-commands`, 'text']),
  ];
  if (stats.time) rows.push(kv('Uptime', [plural(stats.time.activeDays, 'day'), 'text']));
  if (packages.length) rows.push(kv('Packages', [packages.map(([name, n]) => `${fmt(n)} (${name})`).join(', '), 'text']));
  rows.push(kv('Shell', [x.shells, 'text']));
  if (x.wm) rows.push(wm(x.wm));
  if (editor) rows.push(kv('Editor', [editor.name, 'text']));
  rows.push(kv('Terminal', [x.terminal, 'text']));
  if (stats.top[0]) rows.push(kv('CPU', [speed(stats.top[0]), 'text']));
  if (stats.top[1]) rows.push(kv('GPU', [speed(stats.top[1]), 'text']));
  if (stats.sudo) rows.push(kv('Memory', [`${fmt(stats.sudo)}MiB / ${fmt(stats.total)}MiB`, 'text']));
  return { head: rows, list: [{ h: 0.5 }, { h: 0.8, blocks: 'blocks', tall: true }, { h: 0.8, blocks: 'brights', tall: true }], beside: true };
}

function boot(x) {
  const { stats, title, systems } = x;
  const badge = { ok: ['  OK  ', 'good'], bad: ['FAILED', 'bad'], warn: [' WARN ', 'warn'] };
  return {
    head: [...names(x), kv('Kernel', [`${fmt(stats.total)} commands`, 'text']), kv('Console', [x.shells, 'text'])],
    list: bootLog(stats, { title, systems }).map(([status, text]) => ({ h: 1, runs: [['[', 'dim'], [...badge[status], true, ['FAILED', 'WARN']], ['] ', 'dim'], [text, 'text']] })),
  };
}

function versus(x) {
  const { mine, friend } = x;
  const row = (name, key, show = fmt) => ({ h: 1.05, duel: { name, a: mine[key], b: friend[key], show } });
  const share = (c) => (c.sudo / c.total) * 100;
  const rows = [
    row('Commands', 'total'), row('Active days', 'days'), row('Streak', 'streak'), row('Vocabulary', 'distinct'),
    { h: 1.05, duel: { name: 'Sudo', a: share(mine), b: share(friend), show: (v) => `${v.toFixed(v < 10 ? 1 : 0)}%` } },
    row('Typos', 'typos'),
  ].filter(({ duel }) => duel.a || duel.b);
  const period = (c) => (c.period === 'recent' ? 'recent' : c.period === 'all' ? 'all time' : String(c.period));
  return {
    head: [
      { h: 1, runs: [[mine.user, 'accent', true], [` ${period(mine)}`, 'dim'], ['  vs  ', 'text'], [friend.user, 'second', true], [` ${period(friend)}`, 'dim']] },
      { h: 0.5, rule: 24 },
      { h: 1.1, runs: [[mine.title, 'accent', true]] },
      { h: 1, runs: [[x.systems, 'text']] },
      { h: 1.3, runs: [[mine.best ? `best: ${mine.best}` : ' ', 'dim']] },
      { h: 1.1, runs: [[friend.title, 'second', true]] },
      { h: 1, runs: [[x.friendSystems, 'text']] },
      { h: 1.2, runs: [[friend.best ? `best: ${friend.best}` : ' ', 'dim']] },
    ],
    list: [{ h: 1.15, versus: [mine.user, friend.user] }, ...rows],
  };
}

/** id: [name, what is typed to print it, the page] */
export const PAGES = {
  overview: ['Overview', '', overview],
  clock: ['Clock', ' --clock', clock],
  skills: ['Skills', ' --skills', skills],
  trophies: ['Trophies', ' --trophies', trophies],
  neofetch: ['neofetch', null, neofetch],
  boot: ['Boot log', null, boot],
  versus: ['Versus', ' --vs ', versus],
};

export function commandFor(page, period, friend) {
  if (page === 'neofetch') return 'neofetch';
  if (page === 'boot') return 'reboot';
  if (page === 'versus') return `recap --vs ${friend.user}`;
  return `recap ${period.flag}${PAGES[page][1]}`;
}
