// Personality titles and roasts. Both read only the visible stats, so a hidden
// command can't leak through a joke about it.
import { GROUPS } from './known.js';

const fmt = (n) => n.toLocaleString('en-US');
const pct = (n) => `${(n * 100).toFixed(n < 0.1 ? 1 : 0)}%`;

// [title, group, the share of commands that earns it, what the share is of]
const BY_GROUP = [
  ['Vim Hostage', 'vim', 0.08, 'opened vim'],
  ['Emacs Resident', 'emacs', 0.05, 'opened Emacs'],
  ['Nano Loyalist', 'nano', 0.05, 'opened nano'],
  ['Packet Whisperer', 'network', 0.08, 'poked at the network'],
  ['Definitely Authorised', 'pentest', 0.05, 'were pentest tools'],
  ['Package Hoarder', 'packages', 0.12, 'managed packages'],
  ['Container Smuggler', 'containers', 0.1, 'moved containers'],
  ['Merge Conflict Survivor', 'git', 0.22, 'were git'],
  ['Systemd Negotiator', 'systemd', 0.06, 'argued with systemd'],
  ['Reads the Manual', 'manual', 0.04, 'opened documentation'],
  ['Directory Tourist', 'navigation', 0.45, 'were just looking around'],
  ['Clean Slate Enthusiast', 'screen', 0.1, 'cleared the screen'],
  ['Snake Charmer', 'python', 0.12, 'were Python'],
  ['Borrow Checker Victim', 'rust', 0.08, 'were Rust'],
  ['Node Modules Landlord', 'node', 0.12, 'were Node'],
  ['Declarative Monk', 'nix', 0.06, 'were Nix'],
  ['SSH Commuter', 'remote', 0.12, 'went to another machine'],
  ['Process Executioner', 'processes', 0.07, 'watched or killed processes'],
  ['Makefile Archaeologist', 'build', 0.1, 'compiled something'],
  ['Robot Middle Manager', 'robots', 0.08, 'delegated to an AI'],
  ['Screenshot Ricer', 'bling', 0.03, 'were for the screenshot'],
  ['WSL Double Agent', 'wsl', 0.02, 'crossed into WSL'],
  ['Registry Surgeon', 'registry', 0.05, 'operated on Windows itself'],
];

/** Every title this history earns, best match first. Always has at least one. */
export function earnedTitles(stats, { linux = 1, windows = 0, wsl = false } = {}) {
  const { total } = stats;
  const found = [];
  if (total && total < 50) {
    found.push({ title: 'Suspiciously Clean History', why: `Only ${fmt(total)} commands. What happened to the rest?`, score: 9 });
  }
  if (linux >= 3) {
    found.push({ title: 'Professional Distro Hopper', why: `${linux} distros on one card.`, score: 1.7 });
  }
  if (linux && windows) {
    found.push(wsl
      ? { title: 'WSL Double Agent', why: 'Linux inside, Windows outside.', score: 1.65 }
      : { title: 'Dual Boot Diplomat', why: 'Linux and Windows on one card, at peace.', score: 1.6 });
  }
  const verbs = stats.visible.reduce((n, c) => n + (/^[A-Z][a-z]+-[A-Z]/.test(c.name) ? c.count : 0), 0) / (total || 1);
  if (verbs >= 0.2) found.push({ title: 'Verb-Noun Enthusiast', why: `${pct(verbs)} of your commands were full PowerShell cmdlets.`, score: verbs / 0.2 });
  const sudo = (stats.sudo ?? 0) / (total || 1);
  if (sudo >= 0.12) found.push({ title: 'Sudo Addict', why: `${pct(sudo)} of your commands ran as root.`, score: sudo / 0.12 });
  for (const [title, group, bar, did] of BY_GROUP) {
    const share = stats.count(GROUPS[group]) / (total || 1);
    if (share >= bar) found.push({ title, why: `${pct(share)} of your commands ${did}.`, score: share / bar });
  }
  found.sort((a, b) => b.score - a.score);
  found.splice(0, found.length, ...found.filter((f, i) => found.findIndex((g) => g.title === f.title) === i));
  found.push({ title: 'Certified Terminal Dweller', why: 'A bit of everything, all of it in a terminal.', score: 0 });
  return found;
}

// command -> line. {n} is the count.
const ROASTS = {
  ls: "You ran ls {n} times. The files didn't move.",
  cd: 'You ran cd {n} times. Still lost.',
  clear: 'You cleared the screen {n} times. The mistakes are still there.',
  sudo: "You typed sudo {n} times. The computer knows who's boss. It isn't you.",
  vim: 'You opened vim {n} times. We can only confirm some of the exits.',
  nvim: 'You opened nvim {n} times. Most of them to edit the nvim config.',
  nano: 'You opened nano {n} times. The shortcuts were on the screen the whole time.',
  emacs: 'You opened Emacs {n} times. You were supposed to never close it.',
  git: '{n} git commands. Commit messages: "fix", "fix 2", "actually fix".',
  exit: 'You typed exit {n} times and came back every single time.',
  man: 'You read {n} man pages, then searched the web anyway.',
  cat: 'You ran cat {n} times. The useless use of cat award is yours.',
  rm: 'You ran rm {n} times. Nobody has asked about the backups yet.',
  grep: 'You ran grep {n} times. You are still looking for something.',
  chmod: 'You ran chmod {n} times. We both know one of them was 777.',
  docker: 'You ran docker {n} times. It worked on your machine.',
  kubectl: 'You ran kubectl {n} times to host one small website.',
  ssh: 'You used ssh {n} times. Your own computer feels neglected.',
  ping: 'You ran ping {n} times. The internet was fine. It was DNS.',
  pacman: 'You ran pacman {n} times. By the way, we already knew.',
  yay: 'You ran yay {n} times and read zero PKGBUILDs.',
  paru: 'You ran paru {n} times and skipped the PKGBUILD every time.',
  apt: 'You ran apt {n} times. The restart is still pending.',
  dnf: 'You ran dnf {n} times. The metadata is still downloading.',
  emerge: 'You ran emerge {n} times. One of them has finished.',
  nix: 'You ran nix {n} times to avoid installing one package.',
  npm: 'You ran npm {n} times. node_modules now has its own gravity.',
  python: 'You ran python {n} times. Half of those were a calculator.',
  python3: 'You ran python3 {n} times. Half of those were a calculator.',
  pip: 'You ran pip {n} times outside a virtualenv. We can tell.',
  cargo: 'You ran cargo {n} times. Great heating for the winter.',
  make: 'You ran make {n} times. Nothing to be done for "life".',
  systemctl: 'You ran systemctl {n} times. Have you tried asking nicely?',
  htop: 'You opened htop {n} times. The process using the most CPU was htop.',
  btop: 'You opened btop {n} times. Very pretty. The browser still ate the RAM.',
  curl: 'You ran curl {n} times and piped at least one into bash.',
  nmap: "You ran nmap {n} times. On your own network. Obviously.",
  hashcat: 'You ran hashcat {n} times. The password was "password1".',
  fastfetch: 'You ran fastfetch {n} times. The specs did not improve.',
  neofetch: 'You ran neofetch {n} times. It is archived. Let it go.',
  tmux: 'You ran tmux {n} times. There are sessions in there older than your job.',
  history: 'You ran history {n} times. Those who forget commands repeat them.',
  echo: 'You ran echo {n} times. Nobody answered.',
  kill: 'You ran kill {n} times. The zombies send their regards.',
  claude: 'You called claude {n} times. This is why ls feels lonely.',
  wsl: 'You ran wsl {n} times. Windows is now a very heavy bootloader.',
  winget: 'You ran winget {n} times. It only took Windows 35 years.',
  choco: 'You ran choco {n} times, always as administrator, always sorry.',
  scoop: 'You ran scoop {n} times just to avoid an installer window.',
  dir: 'You ran dir {n} times. Your fingers wanted ls.',
  cls: 'You ran cls {n} times. The errors remember.',
  ipconfig: 'You ran ipconfig {n} times. The answer was 192.168-something.',
  'Get-ChildItem': 'You typed Get-ChildItem {n} times. It has a two-letter alias.',
  'Set-Location': 'You typed Set-Location {n} times. cd was right there.',
  'Select-Object': 'You ran Select-Object {n} times to see one property.',
  notepad: 'You opened notepad {n} times. A bold choice of editor.',
  explorer: 'You opened explorer {n} times from a terminal. So close.',
  code: 'You ran code {n} times. There is an editor in the terminal, you know.',
  sfc: 'You ran sfc {n} times. It has never fixed anything.',
  './script': 'You ran your own scripts {n} times. None of them have comments.',
};

/** Every roast that applies, strongest first. Always has at least one. */
export function roasts(stats) {
  const out = [];
  const add = (name, n, weight = 1) => out.push({ text: ROASTS[name].replace('{n}', fmt(n)), score: n * weight });
  if (stats.sudo >= 10) add('sudo', stats.sudo, 1.5);
  for (const { name, count } of stats.visible) {
    if (name !== 'sudo' && count >= 10 && Object.hasOwn(ROASTS, name)) add(name, count);
  }
  out.sort((a, b) => b.score - a.score);
  const [top] = stats.visible;
  if (top && top.count / stats.total > 0.15) {
    out.push({ text: `${top.name} was ${pct(top.count / stats.total)} of everything you did. There are aliases for this.` });
  }
  if (!out.length) out.push({ text: `${fmt(stats.total)} commands. The keyboard deserves an apology.` });
  return out.map((r) => r.text);
}
