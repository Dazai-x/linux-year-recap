// Roasts, picked by what stands out. A command scores by how much more you use
// it than most people do, so running nmap a lot beats running ls a lot. Only
// visible stats are read, so a hidden command can't leak through a joke.
import { editorWar } from './awards.js';
import { countSystems } from './systems.js';
import { clockText } from './time.js';

const fmt = (n) => n.toLocaleString('en-US');
const pct = (n) => `${Math.round(n * 100)}%`;

// Roughly how much of an ordinary history each command takes. Anything not here counts as 0.4%.
const TYPICAL = { ls: 0.11, cd: 0.13, git: 0.13, vim: 0.05, nvim: 0.05, nano: 0.02, clear: 0.05, cat: 0.04, sudo: 0.08, exit: 0.02, grep: 0.02, rm: 0.02, docker: 0.03, npm: 0.03, python: 0.02, python3: 0.02, ssh: 0.02, curl: 0.015, make: 0.015, apt: 0.02, pacman: 0.02, './script': 0.02, code: 0.015, echo: 0.015, dir: 0.05, cls: 0.04, brew: 0.015, open: 0.015 };

// command -> lines, best first. {n} is the count.
const LINES = {
  ls: ["You ran ls {n} times. The files didn't move.", 'ls, {n} times. Still hoping for a different answer.'],
  cd: ['You ran cd {n} times. Still lost.', 'cd, {n} times. You are the reason breadcrumbs exist.'],
  clear: ['You cleared the screen {n} times. The mistakes are still there.', 'clear, {n} times. That is not how you fix bugs.'],
  sudo: ["You typed sudo {n} times. The computer knows who's boss. It isn't you.", 'sudo, {n} times. "Please" would have been cheaper.'],
  vim: ['You opened vim {n} times. We can only confirm some of the exits.', 'vim, {n} times. Your mouse has filed for divorce.'],
  nvim: ['You opened nvim {n} times. Most of them to edit the nvim config.', 'nvim, {n} times. The plugins are fine. Go to work.'],
  nano: ['You opened nano {n} times. The shortcuts were on the screen the whole time.'],
  emacs: ['You opened Emacs {n} times. You were supposed to never close it.'],
  git: ['{n} git commands. Commit messages: "fix", "fix 2", "actually fix".', 'git, {n} times. Somewhere, a branch called test2-final is still open.'],
  exit: ['You typed exit {n} times and came back every single time.'],
  man: ['You read {n} man pages, then searched the web anyway.'],
  cat: ['You ran cat {n} times. The useless use of cat award is yours.'],
  rm: ['You ran rm {n} times. Nobody has asked about the backups yet.', 'rm, {n} times. Some people journal. You delete.'],
  mv: ['You ran mv {n} times. Rearranging the deck chairs, one file at a time.'],
  grep: ['You ran grep {n} times. You are still looking for something.'],
  rg: ['You ran rg {n} times. Losing things faster than ever.'],
  find: ['You ran find {n} times and forgot the syntax {n} times.'],
  sed: ['You ran sed {n} times. None of those lines can be read by a human.'],
  awk: ['You ran awk {n} times. You only ever print the first column.'],
  jq: ['You ran jq {n} times. Every filter started with a dot and a prayer.'],
  tar: ['You ran tar {n} times and looked up the flags {n} times.'],
  chmod: ['You ran chmod {n} times. We both know one of them was 777.'],
  chown: ['You ran chown {n} times. Ownership issues.'],
  docker: ['You ran docker {n} times. It worked on your machine.', 'docker, {n} times. Your disk is 90% old images.'],
  podman: ['You ran podman {n} times. Like docker, but you get to mention it.'],
  kubectl: ['You ran kubectl {n} times to host one small website.', 'kubectl, {n} times. The pod is still in CrashLoopBackOff.'],
  terraform: ['You ran terraform {n} times. The plan changed. It always does.'],
  ssh: ['You used ssh {n} times. Your own computer feels neglected.'],
  ping: ['You ran ping {n} times. The internet was fine. It was DNS.', 'ping, {n} times. It is not a personality test.'],
  dig: ['You ran dig {n} times. It was DNS. It is always DNS.'],
  nmap: ['You ran nmap {n} times. On your own network. Obviously.', 'nmap, {n} times. Your router has started flinching.'],
  tcpdump: ['You ran tcpdump {n} times. Reading other packets is a love language.'],
  ffuf: ['You ran ffuf {n} times. The admin page was at /admin.'],
  gobuster: ['You ran gobuster {n} times. The admin page was at /admin.'],
  hashcat: ['You ran hashcat {n} times. The password was "password1".'],
  john: ['You ran john {n} times. He is tired. Let him rest.'],
  sqlmap: ['You ran sqlmap {n} times. Little Bobby Tables says hi.'],
  msfconsole: ['You opened msfconsole {n} times, mostly for the ASCII art.'],
  pacman: ['You ran pacman {n} times. By the way, we already knew.', 'pacman, {n} times. Rolling release, rolling dice.'],
  yay: ['You ran yay {n} times and read zero PKGBUILDs.'],
  paru: ['You ran paru {n} times and skipped the PKGBUILD every time.'],
  apt: ['You ran apt {n} times. The restart is still pending.'],
  dnf: ['You ran dnf {n} times. The metadata is still downloading.'],
  emerge: ['You ran emerge {n} times. One of them has finished.'],
  brew: ['You ran brew {n} times. It updated itself first. It always does.', 'brew, {n} times. You came for one package and left with Python.'],
  port: ['You ran port {n} times. Somebody still remembers MacPorts.'],
  mas: ['You ran mas {n} times to avoid opening the App Store. Understandable.'],
  open: ['You ran open {n} times. The Dock was right there.', 'open, {n} times. Mostly "open .", because you got lost.'],
  pbcopy: ['You ran pbcopy {n} times. Selecting text was always an option.'],
  pbpaste: ['You ran pbpaste {n} times. Ctrl+V, but with principles.'],
  defaults: ['You ran defaults {n} times. Apple hid those settings for a reason.'],
  caffeinate: ['You ran caffeinate {n} times. Your Mac has not slept since.'],
  launchctl: ['You ran launchctl {n} times. You miss systemd. Nobody says that.'],
  softwareupdate: ['You ran softwareupdate {n} times. "About a minute remaining."'],
  diskutil: ['You ran diskutil {n} times. System Data still takes up half the disk.'],
  mdfind: ['You ran mdfind {n} times. Spotlight found everything except the file.'],
  osascript: ['You ran osascript {n} times. tell application "You" to stop.'],
  say: ['You ran say {n} times. In a quiet office, we assume.'],
  xcodebuild: ['You ran xcodebuild {n} times. The fix was deleting DerivedData.'],
  'xcode-select': ['You ran xcode-select {n} times. macOS updated itself again, then.'],
  swift: ['You ran swift {n} times. The compiler could not type-check this roast in time.'],
  pod: ['You ran pod {n} times. One more "pod install" will surely fix it.'],
  codesign: ['You ran codesign {n} times. Apple is still not sure about you.'],
  yabai: ['You ran yabai {n} times and turned half of the Mac\'s security off for it.'],
  nix: ['You ran nix {n} times to avoid installing one package.'],
  'nixos-rebuild': ['You rebuilt your whole system {n} times to change a font.'],
  flatpak: ['You ran flatpak {n} times. That calculator is 900 MB now.'],
  npm: ['You ran npm {n} times. node_modules now has its own gravity.'],
  pnpm: ['You ran pnpm {n} times. Same gravity, fewer planets.'],
  python: ['You ran python {n} times. Half of those were a calculator.'],
  python3: ['You ran python3 {n} times. Half of those were a calculator.'],
  pip: ['You ran pip {n} times outside a virtualenv. We can tell.'],
  cargo: ['You ran cargo {n} times. Great heating for the winter.'],
  go: ['You ran go {n} times. if err != nil, {n} times.'],
  make: ['You ran make {n} times. Nothing to be done for "life".'],
  gcc: ['You ran gcc {n} times. Segmentation fault (core dumped).'],
  gdb: ['You opened gdb {n} times. The bug was one line above.'],
  systemctl: ['You ran systemctl {n} times. Have you tried asking nicely?'],
  journalctl: ['You read the journal {n} times. Dear diary, nginx again.'],
  htop: ['You opened htop {n} times. The process using the most CPU was htop.'],
  btop: ['You opened btop {n} times. Very pretty. The browser still ate the RAM.'],
  kill: ['You ran kill {n} times. The zombies send their regards.'],
  curl: ['You ran curl {n} times and piped at least one into bash.'],
  wget: ['You ran wget {n} times. file.zip.1, file.zip.2, file.zip.3.'],
  fastfetch: ['You ran fastfetch {n} times. The specs did not improve.'],
  neofetch: ['You ran neofetch {n} times. It is archived. Let it go.'],
  cmatrix: ['You ran cmatrix {n} times. Nobody walking past was impressed.'],
  tmux: ['You ran tmux {n} times. Some of those sessions are older than your job.'],
  history: ['You ran history {n} times. Those who forget commands repeat them.'],
  echo: ['You ran echo {n} times. Nobody answered.'],
  source: ['You sourced your config {n} times. It is never finished.'],
  code: ['You ran code {n} times. There is an editor in the terminal, you know.'],
  claude: ['You called claude {n} times. This is why ls feels lonely.'],
  ollama: ['You ran ollama {n} times. Your GPU has started a union.'],
  wsl: ['You ran wsl {n} times. Windows is now a very heavy bootloader.'],
  winget: ['You ran winget {n} times. It only took Windows 35 years.'],
  choco: ['You ran choco {n} times, always as administrator, always sorry.'],
  scoop: ['You ran scoop {n} times just to avoid an installer window.'],
  dir: ['You ran dir {n} times. Your fingers wanted ls.'],
  cls: ['You ran cls {n} times. The errors remember.'],
  ipconfig: ['You ran ipconfig {n} times. The answer was 192.168-something.'],
  'Get-ChildItem': ['You typed Get-ChildItem {n} times. It has a two-letter alias.'],
  'Set-Location': ['You typed Set-Location {n} times. cd was right there.'],
  'Select-Object': ['You ran Select-Object {n} times to see one property.'],
  notepad: ['You opened notepad {n} times. A bold choice of editor.'],
  explorer: ['You opened explorer {n} times from a terminal. So close.'],
  sfc: ['You ran sfc {n} times. It has never fixed anything.'],
  './script': ['You ran your own scripts {n} times. None of them have comments.'],
};

// What your systems say about you.
const SYSTEMS = {
  linux: "Plain Linux. Even your history won't say which one.",
  arch: 'You use Arch. We know. Everyone at the table knows.',
  omarchy: "Omarchy: someone else's dotfiles, your whole personality.",
  gentoo: 'This card took less time than your last emerge.',
  nixos: 'You use NixOS. This card is reproducible. Your weekend is not.',
  debian: 'Debian stable. This card will reach you in two years.',
  ubuntu: 'Ubuntu. There is probably a snap for this feeling.',
  fedora: "Fedora. Tomorrow's bugs, today.",
  kali: 'Kali as a daily driver. The coffee shop Wi-Fi is nervous.',
  linuxmint: 'Linux Mint. You have a life outside the terminal. Suspicious.',
  manjaro: 'Manjaro. Arch, but the updates arrive with an apology.',
  void: 'Void Linux. No systemd, and you have mentioned it twice already.',
  steamos: 'SteamOS. That is a games console with a terminal in it.',
  windows_95: 'Windows 95. It is now safe to turn off your computer.',
  windows_11: 'Windows 11 and a terminal. Copilot would like a word.',
  macos: 'A Mac. The most expensive way to run zsh.',
  macos_27: 'Golden Gate. It took a whole new macOS to fix the last one.',
  macos_26: 'Tahoe. Everything is made of glass, and you opened a terminal.',
  macos_15: 'Sequoia. "Terminal" would like to access this joke. Allow?',
  macos_14: 'Sonoma. You clicked the wallpaper and every window ran away.',
  macos_13: 'Ventura. You are still looking for that one setting.',
  macos_12: 'Monterey. "Remind me tomorrow", every day since 2022.',
  macos_11: 'Big Sur. Your Mac is so old that it has earned its rest.',
  macos_x: 'OS X. All the big cats have retired, except yours.',
  macos_9: 'Mac OS 9 has no terminal. We have questions about this history.',
};

const TOO_FEW = ({ total }) => total < 50 && [7, `Only ${fmt(total)} commands. What did you do, and who told you to delete it?`];

/** Habits rather than single commands. Each returns [score, line] or nothing. */
const HABITS = [
  ({ typos }) => typos[0]?.name === 'sl' && [2.6 + typos[0].count / 20, `You typed sl ${fmt(typos[0].count)} times. The train would like a word.`],
  ({ typos }) => typos[0] && typos[0].name !== 'sl' && [2.2 + typos[0].count / 25, `You typed ${typos[0].name} ${fmt(typos[0].count)} times. ${typos[0].meant} knows you meant well.`],
  ({ typos }) => { const n = typos.reduce((s, t) => s + t.count, 0); return n >= 10 && [2 + n / 60, `${fmt(n)} typos this year. Your keyboard is filing a complaint.`]; },
  ({ time }) => time && time.latest.minute >= 150 && time.latest.minute < 360 && [2.7, `Your latest command ran at ${clockText(time.latest.minute)}. Nothing good was ever deployed at ${clockText(time.latest.minute)}.`],
  ({ time }) => time?.night >= 0.12 && [1.5 + time.night * 9, `${pct(time.night)} of your year happened after midnight. The servers sleep more than you do.`],
  ({ time }) => time?.weekend >= 0.34 && [1.4 + time.weekend * 3, `${pct(time.weekend)} of this was on weekends. Your calendar is worried about you.`],
  ({ time }) => time?.streak >= 21 && [1.8 + time.streak / 25, `${time.streak} days in a row. The terminal has seen more of you than the sun has.`],
  ({ time }) => time && (time.peak >= 22 || time.peak < 5) && [2.1, `Your busiest hour is ${clockText(time.peak * 60)}. Most people are busy sleeping.`],
  ({ time }) => time && time.peak >= 9 && time.peak < 17 && [1.1, `Your busiest hour is ${clockText(time.peak * 60)}. Somebody is paying for this.`],
  ({ sudo, total }) => sudo / total >= 0.15 && [1.5 + (sudo / total) * 7, `${pct(sudo / total)} of everything you typed was sudo. Permission issues, or trust issues?`],
  ({ sudo, total }) => sudo === 0 && total >= 800 && [2.4, 'Not one sudo all year. Very careful, or already root?'],
  (s) => { const [a, b] = editorWar(s).sides; return b.count >= 10 && [2.3 + b.count / (a.count + b.count), `${a.name} ${fmt(a.count)} times, ${b.name} ${fmt(b.count)} times. Pick a side. Both sides hate you.`]; },
  (s) => { const part = s.count(['ls', 'cd', 'pwd', 'll', 'la', 'dir']) / s.total; return part >= 0.35 && [Math.min(3.2, part * 5), `${pct(part)} of your commands were just looking around. That is not work, that is a walk.`]; },
  (s) => s.total >= 1500 && !s.hides('man') && !s.count(['man', 'tldr', 'help', 'info']) && [2.2, `${fmt(s.total)} commands and not one man page. Bold.`],
  ({ distinct, total }) => total >= 800 && distinct < 15 && [2.5, `${distinct} different commands all year. Your system ships with a few more.`],
  ({ distinct }) => distinct >= 200 && [2.4, `${fmt(distinct)} different commands. Was that you, or the cat?`],
  ({ rarest }) => rarest?.count === 1 && [1.9, `You ran ${rarest.name} exactly once. We should talk about what happened that day.`],
  TOO_FEW,
  ({ total }) => total >= 40000 && [3, `${fmt(total)} commands. The keyboard has asked for a transfer.`],
  (s, ids, os) => os.linux >= 3 && [2.6, 'Three distros on one card. Not one of them is configured.'],
  (s, ids, os) => os.linux > 0 && os.windows > 0 && !os.mac && [2, 'Linux and Windows on one card. At least one of them is jealous.'],
  (s, ids, os) => os.linux > 0 && os.mac > 0 && !os.windows && [2, 'Linux and a Mac. One for your principles, one for the battery.'],
  (s, ids, os) => os.windows > 0 && os.mac > 0 && !os.linux && [2, 'Windows and macOS on one card. You own every charger ever made.'],
  (s, ids, os) => os.linux > 0 && os.windows > 0 && os.mac > 0 && [2.7, 'Linux, Windows and macOS. You press the wrong copy shortcut on all three.'],
];

// Linux can have these too, and there they mean something else.
const ONLY_ON_MAC = new Set(['open', 'say', 'port', 'defaults']);

/**
 * Every roast that applies, the most fitting first. Always has at least one.
 * @param stats from computeStats()
 * @param logos the systems on the card
 */
export function roasts(stats, logos = []) {
  const found = [];
  const { total } = stats;
  const judge = (name, count) => {
    if (count < 10 || !Object.hasOwn(LINES, name)) return;
    const unusual = count / total / (TYPICAL[name] ?? 0.004);
    const score = Math.min(6, Math.log2(unusual) + 1) + Math.min(0.5, count / 4000);
    LINES[name].forEach((line, i) => found.push([score - i * 1.6, line.replaceAll('{n}', fmt(count))]));
  };
  if (total) {
    if (stats.sudo) judge('sudo', stats.sudo);
    const os = countSystems(logos);
    for (const { name, count } of stats.visible) if (name !== 'sudo' && (os.mac || !ONLY_ON_MAC.has(name))) judge(name, count);
    for (const habit of HABITS) {
      if (total < 50 && habit !== TOO_FEW) continue; // a handful of commands says nothing about anyone
      const hit = habit(stats, logos, os);
      if (hit) found.push(hit);
    }
    logos.forEach((l, i) => { if (Object.hasOwn(SYSTEMS, l.id)) found.push([1.3 - i * 0.2, SYSTEMS[l.id]]); });
  }
  if (!found.length) return [total ? `${fmt(total)} commands. The keyboard deserves an apology.` : 'Nothing here. The cleanest shell we have ever seen.'];
  return found.sort((a, b) => b[0] - a[0]).map(([, line]) => line);
}
