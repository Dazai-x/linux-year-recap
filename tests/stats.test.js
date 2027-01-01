import assert from 'node:assert/strict';
import test from 'node:test';
import { demoHistory } from '../src/core/demo.js';
import { parseHistory } from '../src/core/parse.js';
import { cleanTitle, earnedTitles, TITLES } from '../src/core/persona.js';
import { roasts } from '../src/core/roasts.js';
import { KNOWN } from '../src/core/known.js';
import { computeStats, defaultYear, guessDistro, isShowable, listYears, looksLinux } from '../src/core/stats.js';
import { cleanWm, guessWm, WMS } from '../src/core/wm.js';
import { PALETTE } from '../src/pixels.js';
import { WM_ICONS } from '../src/ui/wm-icons.js';

const at = (y, m = 5, d = 1) => new Date(y, m, d, 12).getTime() / 1000;
const make = (counts, t = null) => Object.entries(counts).flatMap(([n, c]) => Array.from({ length: c }, () => ({ n, t, s: false })));

test('counts totals, top five, sudo and command of the year', () => {
  const list = [...make({ ls: 50, cd: 40, git: 30, vim: 20, cat: 10, grep: 5 }), { n: null, t: null, s: true }];
  const s = computeStats(list);
  assert.equal(s.total, 156);
  assert.equal(s.sudo, 1);
  assert.deepEqual(s.top.map((c) => c.name), ['ls', 'cd', 'git', 'vim', 'cat']);
  assert.equal(s.ofTheYear.name, 'git'); // ls and cd are too ordinary to win
  assert.equal(s.time, null); // no timestamps, no time stats
});

test('a year keeps only its own commands', () => {
  const list = [...make({ ls: 3 }, at(2025)), ...make({ git: 4 }, at(2026)), ...make({ vim: 9 })];
  assert.deepEqual(listYears(list), [{ year: 2026, count: 4 }, { year: 2025, count: 3 }]);
  const s = computeStats(list, { year: 2026 });
  assert.equal(s.total, 4);
  assert.equal(s.time.activeDays, 1);
});

test('undated commands can join a year, but never the time stats', () => {
  const list = [...make({ ls: 3 }, at(2026)), ...make({ winget: 4 })];
  assert.equal(computeStats(list, { year: 2026 }).total, 3);
  const s = computeStats(list, { year: 2026, undated: true });
  assert.deepEqual([s.total, s.time.activeDays, s.time.perDay], [7, 1, 3]);
});

test('the default year is last year in January', () => {
  const years = [{ year: 2027, count: 5 }, { year: 2026, count: 900 }];
  assert.equal(defaultYear(years, new Date(2027, 0, 3)), 2026);
  assert.equal(defaultYear(years, new Date(2027, 11, 3)), 2027);
  assert.equal(defaultYear([{ year: 2024, count: 1 }], new Date(2027, 11, 3)), 2024);
  assert.equal(defaultYear([]), null);
});

test('hidden commands leave no trace except in the total', () => {
  const list = make({ nmap: 500, hashcat: 200, ls: 100, git: 60 }).map((c, i) => ({ ...c, s: i < 300 }));
  const s = computeStats(list, { hidden: new Set(['nmap', 'hashcat', 'sudo']) });
  assert.equal(s.total, 860);
  assert.equal(s.sudo, null);
  const shown = JSON.stringify([s.top, s.ofTheYear, s.visible, earnedTitles(s), roasts(s)]);
  for (const word of ['nmap', 'hashcat', 'sudo', 'Sudo', 'Packet', 'Authorised', 'root']) assert.ok(!shown.includes(word), word);
});

test('commands can be picked by hand', () => {
  const list = make({ ls: 90, git: 50, vim: 40, cat: 30, grep: 20, ssh: 10, man: 5 });
  const names = (o) => { const s = computeStats(list, o); return [s.top.map((c) => c.name).join(), s.ofTheYear.name]; };
  assert.deepEqual(names({}), ['ls,git,vim,cat,grep', 'git']);
  assert.deepEqual(names({ picked: new Set(['man', 'ssh']), best: 'ssh' }), ['ssh,man', 'ssh']);
  assert.deepEqual(names({ picked: new Set(['man', 'ssh']), hidden: new Set(['ssh']), best: 'ssh' }), ['man', 'git']); // hiding wins
  assert.deepEqual(names({ picked: new Set(['nothing']), best: 'nothing' }), ['ls,git,vim,cat,grep', 'git']);
});

test('things that look like typed passwords are never shown', () => {
  assert.equal(isShowable('git', 1), true);
  assert.equal(isShowable('acmectl', 2), false);
  assert.equal(isShowable('acmectl', 3), true);
  for (const s of ['Tr0ub4dor', 'correcthorse42B', 'deadbeef01', 'a1b2c3d4e5f6a7b8', 'mysecretpassword2026x', 'abcdefghijklmnopqrstuvwxyz']) assert.equal(isShowable(s, s.startsWith('my') ? 1 : 99), false, s);
});

test('titles match the habits', () => {
  const title = (counts, systems) => earnedTitles(computeStats(make(counts)), systems)[0].title;
  assert.equal(title({ nmap: 40, ls: 60 }), 'Packet Whisperer');
  assert.equal(title({ vim: 40, ls: 60 }), 'Vim Hostage');
  assert.equal(title({ foo: 60, bar: 40 }, { linux: 3 }), 'Professional Distro Hopper');
  assert.equal(title({ foo: 60, bar: 40 }), 'Certified Terminal Dweller');
  assert.equal(title({ ls: 4 }), 'Suspiciously Clean History');
  assert.equal(title({ foo: 60, bar: 40 }, { linux: 1, windows: 1 }), 'Dual Boot Diplomat');
  assert.equal(title({ foo: 60, bar: 40 }, { linux: 1, windows: 1, wsl: true }), 'WSL Double Agent');
  assert.equal(title({ 'Get-ChildItem': 60, 'Select-String': 40 }, { linux: 0, windows: 1 }), 'Verb-Noun Enthusiast');
  assert.equal(title({ foo: 60, bar: 40 }, { linux: 1, mac: 1 }), 'Hackintosh Suspect');
  assert.equal(title({ foo: 60, bar: 40 }, { linux: 0, windows: 1, mac: 1 }), 'Dongle Diplomat');
  assert.equal(title({ foo: 60, bar: 40 }, { linux: 1, windows: 1, mac: 1 }), 'Triple Boot Tyrant');
  assert.equal(title({ brew: 40, ls: 60 }), 'Homebrew Sommelier');
  assert.equal(title({ xcodebuild: 40, ls: 60 }, { linux: 0, mac: 1 }), 'Xcode Hostage');
  assert.equal(title({ defaults: 40, ls: 60 }, { linux: 0, mac: 1 }), 'Defaults Write Addict');
  assert.equal(title({ open: 40, ls: 60 }, { linux: 0, mac: 1 }), 'Finder Refugee');
  assert.equal(title({ open: 40, foo: 60 }), 'Certified Terminal Dweller', 'on Linux, open is somebody\'s alias');
  const root = make({ foo: 100 }).map((c, i) => ({ ...c, s: i < 60 }));
  assert.equal(earnedTitles(computeStats(root))[0].title, 'Sudo Addict');
});

test('a habit offers several titles, and all of them exist and fit', () => {
  const vim = earnedTitles(computeStats(make({ vim: 40, foo: 60 }))).map((t) => t.title);
  assert.deepEqual(vim.slice(0, 3), ['Vim Hostage', 'Modal Citizen', ':wq Survivor']);
  for (const t of vim) assert.ok(TITLES.includes(t), t);
  assert.ok(TITLES.length > 60);
  for (const t of TITLES) assert.equal(cleanTitle(t), t); // short enough, and in the card's fonts
});

test('titles people type are cleaned', () => {
  assert.equal(cleanTitle('  The   Café Hacker'), 'The Café Hacker');
  assert.equal(cleanTitle('a\u202Eb\u200Bc\n\u0000d 😀'), 'abcd ');
  assert.equal(cleanTitle('x'.repeat(99)).length, 28);
});

test('roasts use real numbers and there is always one', () => {
  assert.equal(roasts(computeStats(make({ ls: 2140 })))[0], "You ran ls 2,140 times. The files didn't move.");
  assert.equal(roasts(computeStats(make({ foo: 60 }))).length > 0, true);
  assert.equal(roasts(computeStats([])).length, 1);
});

test('the first roast is about what stands out, not what is most common', () => {
  const everyday = { ls: 300, cd: 320, git: 300, cat: 90, foo: 1000 };
  assert.match(roasts(computeStats(make({ ...everyday, hashcat: 60 })))[0], /hashcat/);
  assert.match(roasts(computeStats(make({ ...everyday, sl: 70 })))[0], /train/);
  const nights = make(everyday).map((c, i) => ({ ...c, t: new Date(2026, 3, 1 + (i % 28), i % 2 ? 2 : 1, 5).getTime() / 1000 }));
  assert.match(roasts(computeStats(nights))[0], /after midnight/);
  assert.match(roasts(computeStats(make({ ls: 12, cd: 9 }, at(2026, 2)).map((c) => ({ ...c, t: new Date(2026, 1, 3, 2).getTime() / 1000 }))))[0], /Only 21 commands/); // even though all of it was at night
});

test('every roast fits the card and has no gaps in it', () => {
  const logos = ['arch', 'omarchy', 'gentoo', 'nixos', 'debian', 'ubuntu', 'fedora', 'kali', 'linuxmint', 'manjaro', 'void', 'steamos', 'windows_95', 'windows_11', 'macos', 'macos_27', 'macos_26', 'macos_15', 'macos_14', 'macos_13', 'macos_12', 'macos_11', 'macos_x', 'macos_9'].map((id) => ({ id, os: id.startsWith('win') ? 'windows' : id.startsWith('mac') ? 'mac' : 'linux' }));
  const all = make(Object.fromEntries([...KNOWN].map((name) => [name, 40]))).map((c, i) => ({ ...c, s: i % 5 === 0, t: new Date(2026, 0, 1 + (i % 90), i % 5, 40).getTime() / 1000 }));
  const lines = roasts(computeStats([...all, ...make({ gti: 9, dokcer: 4 })]), logos);
  assert.ok(lines.length > 130, `${lines.length} roasts`);
  assert.equal(lines.filter((l) => /^(A Mac|Golden|Tahoe|Sequoia|Sonoma|Ventura|Monterey|Big Sur|OS X|Mac OS 9)/.test(l)).length, 10);
  for (const line of lines) {
    assert.ok(line.length <= 100, line);
    assert.doesNotMatch(line, /undefined|NaN|null|\{n\}/, line);
  }
  assert.equal(new Set(lines).size, lines.length);
});

test('the distro guess follows the package manager', () => {
  assert.equal(guessDistro(computeStats(make({ pacman: 10, apt: 4 }))), 'arch');
  assert.equal(guessDistro(computeStats(make({ ls: 10 }))), null);
  // Dozens of distros use apt, so it must not turn into Ubuntu.
  assert.equal(guessDistro(computeStats(make({ apt: 90, 'apt-get': 40, nala: 5 }))), null);
});

test('a Mac is told from Linux by its own commands', () => {
  const guess = (counts) => guessDistro(computeStats(make(counts)));
  assert.equal(guess({ git: 90, pbcopy: 1 }), 'macos');
  assert.equal(guess({ git: 90, brew: 5 }), 'macos');
  assert.equal(guess({ brew: 50, apt: 5 }), null, 'Homebrew runs on Linux too');
  assert.equal(guess({ brew: 50, pacman: 5 }), 'arch');
  assert.equal(guess({ pacman: 50, defaults: 2 }), 'arch', 'one borrowed command does not make a Mac');
  assert.equal(guess({ open: 50, say: 5 }), null);
  assert.ok(looksLinux(computeStats(make({ systemctl: 1 }))));
  assert.ok(!looksLinux(computeStats(make({ ls: 9, brew: 9, winget: 2 }))));
});

test('Mac words are only roasted on a Mac', () => {
  const typed = computeStats(make({ open: 60, ls: 40 }));
  assert.match(roasts(typed, [{ id: 'macos', os: 'mac' }])[0], /The Dock/);
  assert.doesNotMatch(roasts(typed, [{ id: 'arch', os: 'linux' }]).join(), /The Dock/);
});

test('the demo goes through the real parser', () => {
  for (const now of [new Date(2026, 11, 25), new Date(2027, 1, 2)]) {
    const h = parseHistory(demoHistory(now), { now: now.getTime() / 1000 });
    const years = listYears(h.commands);
    assert.deepEqual([h.shell, years.length, years[0].year], ['zsh', 1, 2026]);
    const s = computeStats(h.commands, { year: 2026 });
    assert.ok(s.total > 10000 && s.time.activeDays > 200);
    assert.equal(s.ofTheYear.name, 'nmap');
    assert.equal(earnedTitles(s, { linux: 2 })[0].title, 'Packet Whisperer');
  }
});

test('the window manager is guessed from its own commands, then from the system', () => {
  const guess = (counts, systems = ['arch'], hidden = []) => guessWm(computeStats(make(counts), { hidden: new Set(hidden) }), systems);
  assert.equal(guess({ git: 90, hyprctl: 3 }), 'Hyprland');
  assert.equal(guess({ swaymsg: 9, 'i3-msg': 2 }), 'Sway', 'the one used most');
  assert.equal(guess({ git: 90, gsettings: 5 }), null, 'no guess is better than a wrong one');
  assert.equal(guess({ git: 90 }, ['arch', 'xubuntu']), 'Xfce');
  assert.equal(guess({ git: 90 }, ['macos_26']), 'Aqua');
  assert.equal(guess({ git: 90 }, ['macos_9']), null, 'older than Aqua');
  assert.equal(guess({ skhd: 4 }, ['macos']), 'yabai');
  assert.equal(guess({ bspc: 4 }, ['omarchy']), 'bspwm', 'what was typed beats what is usual');
  assert.equal(guess({ git: 9, hyprctl: 3 }, ['arch'], ['hyprctl']), null, 'a hidden command gives nothing away');
  const names = Object.values(WMS).flat();
  assert.equal(new Set(names).size, names.length);
  for (const name of names) assert.equal(cleanWm(name), name);
});

test('every guess is in the list', () => {
  const known = new Set(Object.values(WMS).flat());
  const all = { count: () => 0 };
  for (const id of ['omarchy', 'xubuntu', 'elementary', 'macos']) assert.ok(known.has(guessWm(all, [id])), id);
  for (const word of ['hyprctl', 'swaymsg', 'niri', 'i3-msg', 'bspc', 'dwm', 'awesome-client', 'qtile', 'xmonad', 'herbstclient', 'riverctl', 'leftwm', 'plasmashell', 'gnome-shell', 'xfwm4', 'cinnamon', 'marco', 'openbox', 'fluxbox', 'icewm', 'labwc', 'wayfire', 'glazewm', 'komorebic', 'aerospace', 'yabai']) {
    assert.ok(known.has(guessWm({ count: (list) => Number(list.includes(word)) })), word);
  }
});

test('every window manager has its own picture', () => {
  assert.deepEqual(Object.keys(WM_ICONS).sort(), ['auto', 'custom', '', ...Object.values(WMS).flat()].sort());
  assert.equal(new Set(Object.values(WM_ICONS).map((rows) => rows.join())).size, Object.keys(WM_ICONS).length);
  for (const [name, rows] of Object.entries(WM_ICONS)) {
    assert.ok(rows.length <= 17 && rows.every((r) => r.length === rows[0].length && r.length <= 17), `${name} is uneven or too big`);
    assert.ok([...rows.join('')].every((c) => c === '.' || PALETTE[c]), `${name} uses an unknown colour`);
  }
});
