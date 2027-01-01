// Personality titles. They read only the visible stats, so a hidden command
// can't leak through one.
import { GROUPS } from './known.js';

const fmt = (n) => n.toLocaleString('en-US');
const pct = (n) => `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}%`;

// [titles, best first; the commands; the share that earns them; what the share is of]
const HABITS = [
  [['Vim Hostage', 'Modal Citizen', ':wq Survivor'], GROUPS.vim, 0.08, 'opened vim'],
  [['Emacs Resident', 'Parenthesis Whisperer'], GROUPS.emacs, 0.05, 'opened Emacs'],
  [['Nano Loyalist', 'Ctrl+X Traditionalist'], GROUPS.nano, 0.05, 'opened nano'],
  [['Packet Whisperer', 'Port Authority', 'Human Traceroute', 'It Was DNS'], GROUPS.network, 0.08, 'poked at the network'],
  [['Definitely Authorised', 'Shell Collector', 'Scope Creep'], GROUPS.pentest, 0.05, 'were pentest tools'],
  [['Hash Sommelier'], ['hashcat', 'john', 'hydra'], 0.02, 'tasted hashes'],
  [['Package Hoarder', 'Dependency Dragon'], GROUPS.packages, 0.12, 'managed packages'],
  [['AUR Daredevil'], ['yay', 'paru', 'makepkg'], 0.04, 'built things from the AUR'],
  [['Container Smuggler', 'Works On My Image'], GROUPS.containers, 0.1, 'moved containers'],
  [['YAML Prisoner', 'Pod Psychologist'], ['kubectl', 'helm', 'k9s', 'oc'], 0.05, 'talked to a cluster'],
  [['Merge Conflict Survivor', 'Commit Message Poet', 'Force Push Diplomat'], GROUPS.git, 0.22, 'were git'],
  [['Systemd Negotiator', 'Unit File Novelist'], GROUPS.systemd, 0.06, 'argued with systemd'],
  [['Reads the Manual', 'Man Page Monk'], GROUPS.manual, 0.04, 'opened documentation'],
  [['Directory Tourist', 'Lost In ~', 'Tab Key Philosopher'], GROUPS.navigation, 0.45, 'were just looking around'],
  [['Clean Slate Enthusiast', 'Evidence Remover'], GROUPS.screen, 0.1, 'cleared the screen'],
  [['Snake Charmer', 'Virtualenv Necromancer'], GROUPS.python, 0.12, 'were Python'],
  [['Borrow Checker Victim', 'Rewrites It In Rust'], GROUPS.rust, 0.08, 'were Rust'],
  [['Node Modules Landlord', 'Left-Pad Veteran'], GROUPS.node, 0.12, 'were Node'],
  [['Declarative Monk', 'Flake Astronomer'], GROUPS.nix, 0.06, 'were Nix'],
  [['SSH Commuter', 'Jump Host Nomad'], GROUPS.remote, 0.12, 'went to another machine'],
  [['Process Executioner', 'PID Reaper'], GROUPS.processes, 0.07, 'watched or killed processes'],
  [['Makefile Archaeologist', 'Segfault Connoisseur'], GROUPS.build, 0.1, 'compiled something'],
  [['Robot Middle Manager', 'Prompt Shepherd'], GROUPS.robots, 0.08, 'delegated to an AI'],
  [['Screenshot Ricer', 'Dotfile Curator'], GROUPS.bling, 0.03, 'were for the screenshot'],
  [['Regex Exorcist', 'Pipe Dreamer'], ['grep', 'rg', 'sed', 'awk', 'jq', 'yq', 'cut', 'sort', 'uniq', 'xargs', 'tr', 'findstr', 'Select-String'], 0.1, 'wrestled with text'],
  [['Bash Alchemist', 'Automation Romantic'], ['./script'], 0.06, 'were your own scripts'],
  [['Pane Collector', 'Session Hoarder'], ['tmux', 'zellij', 'screen', 'byobu'], 0.04, 'split the terminal again'],
  [['Curl Gambler'], ['curl', 'wget'], 0.08, 'fetched things from the internet'],
  [['Deletion Enthusiast'], ['rm', 'rmdir', 'shred', 'del', 'Remove-Item'], 0.06, 'deleted something'],
  [['WSL Double Agent'], GROUPS.wsl, 0.02, 'crossed into WSL'],
  [['Homebrew Sommelier', 'Cask Strength'], GROUPS.brew, 0.05, 'were poured from Homebrew'],
  [['Xcode Hostage', 'Derived Data Hoarder'], GROUPS.xcode, 0.05, 'fed Xcode'],
  [['Finder Refugee', 'Pasteboard Courier'], GROUPS.mac, 0.05, 'moved things between the terminal and the Mac'],
  [['Defaults Write Addict', 'Plist Whisperer'], GROUPS.macSettings, 0.03, 'changed settings macOS would rather hide'],
  [['Registry Surgeon', 'Blue Screen Historian'], GROUPS.registry, 0.05, 'operated on Windows itself'],
];
const OTHERS = ['Suspiciously Clean History', 'Professional Distro Hopper', 'WSL Double Agent', 'Dual Boot Diplomat', 'Hackintosh Suspect', 'Dongle Diplomat', 'Triple Boot Tyrant', 'Verb-Noun Enthusiast', 'Sudo Addict', 'Root Of All Evil', 'Nocturnal Daemon', '3 AM Sysadmin', 'Cron Before Coffee', 'Weekend Kernel Hacker', 'Uptime Purist', 'Typo Artisan', 'gti Racing Driver', 'Human Man Page', 'Certified Terminal Dweller'];

/** Every title there is, for people who want to browse. */
export const TITLES = [...new Set([...HABITS.flatMap(([titles]) => titles), ...OTHERS])].sort();

export const TITLE_LENGTH = 28;
/**
 * Cleans a title someone typed, or one from a friend's link. The card's fonts
 * have the Latin letters, so other scripts and invisible characters go.
 */
export const cleanTitle = (s) => String(s).replace(/[^ -~\u00a1-\u00ff]/g, '').replace(/\s+/g, ' ').trimStart().slice(0, TITLE_LENGTH);

/** Every title this history earns, best match first. Always has at least one. */
export function earnedTitles(stats, { linux = 1, windows = 0, mac = 0, wsl = false } = {}) {
  const { total, time, typos } = stats;
  const found = [];
  const add = (score, why, ...titles) => { if (score >= 1) titles.forEach((title) => found.push({ title, why, score })); };
  if (total) add(total < 50 ? 9 : 0, `Only ${fmt(total)} commands. What happened to the rest?`, 'Suspiciously Clean History');
  add(linux >= 3 ? 1.7 : 0, `${linux} distros on one card.`, 'Professional Distro Hopper');
  if (linux && windows && mac) add(1.75, 'Linux, Windows and macOS on one card.', 'Triple Boot Tyrant');
  else if (linux && mac) add(1.6, 'Linux and macOS on one card. Apple would like to see the hardware.', 'Hackintosh Suspect');
  else if (windows && mac) add(1.6, 'Windows and macOS on one card, joined by an adapter.', 'Dongle Diplomat');
  if (linux && windows) {
    if (wsl) add(1.65, 'Linux inside, Windows outside.', 'WSL Double Agent');
    else add(1.6, 'Linux and Windows on one card, at peace.', 'Dual Boot Diplomat');
  }
  const share = (n) => n / (total || 1);
  const verbs = share(stats.visible.reduce((n, c) => n + (/^[A-Z][a-z]+-[A-Z]/.test(c.name) ? c.count : 0), 0));
  add(verbs / 0.2, `${pct(verbs)} of your commands were full PowerShell cmdlets.`, 'Verb-Noun Enthusiast');
  const sudo = share(stats.sudo ?? 0);
  add(sudo / 0.12, `${pct(sudo)} of your commands ran as root.`, 'Sudo Addict', 'Root Of All Evil');
  for (const [titles, commands, bar, did] of HABITS) {
    if (commands === GROUPS.mac && !mac) continue; // open and say can be someone's own words on Linux
    const part = share(stats.count(commands));
    add(part / bar, `${pct(part)} of your commands ${did}.`, ...titles);
  }
  if (time && total >= 50) {
    add(time.night / 0.15, `${pct(time.night)} of it happened after midnight.`, 'Nocturnal Daemon', '3 AM Sysadmin');
    add(time.dawn / 0.12, `${pct(time.dawn)} of it happened before eight in the morning.`, 'Cron Before Coffee');
    add(time.weekend / 0.42, `${pct(time.weekend)} of it happened on weekends.`, 'Weekend Kernel Hacker');
    add(time.streak / 45, `${time.streak} days in a row.`, 'Uptime Purist');
  }
  const slips = typos.reduce((n, t) => n + t.count, 0);
  add(share(slips) / 0.004, `You made ${fmt(slips)} typos, and those are only the ones we caught.`, ...(typos[0]?.name === 'gti' ? ['gti Racing Driver'] : []), 'Typo Artisan');
  add(stats.distinct / 180, `You used ${fmt(stats.distinct)} different commands.`, 'Human Man Page');
  found.sort((a, b) => b.score - a.score); // stable, so a habit's titles stay together
  const unique = found.filter((f, i) => found.findIndex((g) => g.title === f.title) === i);
  return [...unique, { title: 'Certified Terminal Dweller', why: 'A bit of everything, all of it in a terminal.', score: 0 }];
}
