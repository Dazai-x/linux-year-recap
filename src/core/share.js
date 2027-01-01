import { shareId } from './systems.js';

// What a person can choose to add to the public statistics, and nothing else.
// The page and the server use these same rules, so what the page shows is what
// the server accepts.

export const DISTROS = {
  arch: 'Arch', omarchy: 'Omarchy', ubuntu: 'Ubuntu', xubuntu: 'Xubuntu', debian: 'Debian', fedora: 'Fedora', kali: 'Kali',
  linuxmint: 'Mint', manjaro: 'Manjaro', endeavouros: 'EndeavourOS', cachyos: 'CachyOS', nixos: 'NixOS',
  gentoo: 'Gentoo', pop: 'Pop!_OS', opensuse: 'openSUSE', void: 'Void', alpine: 'Alpine', parrot: 'Parrot',
  zorin: 'Zorin', garuda: 'Garuda', nobara: 'Nobara', steamos: 'SteamOS', pikaos: 'PikaOS', vanilla: 'Vanilla OS',
  ultramarine: 'Ultramarine', secureblue: 'secureblue', asahi: 'Asahi', artix: 'Artix', mx: 'MX', rocky: 'Rocky',
  elementary: 'elementary', linux: 'Linux', windows_11: 'Windows 11', windows_8: 'Windows 10', windows: 'Windows 7',
  windows_95: 'Windows 95', macos: 'macOS',
};
export const SHELLS = { bash: 'bash', zsh: 'zsh', fish: 'fish', powershell: 'PowerShell', cmd: 'cmd' };

/** The only commands that are ever counted. All of them are common, and none says much about a person. */
export const COMMANDS = (
  'git docker podman kubectl ssh scp rsync curl wget vim nvim nano emacs code tmux python python3 pip node npm cargo go make gcc ls ' +
  'cd cat grep rg find fzf sed awk rm mkdir sudo man systemctl journalctl htop btop ps kill pacman yay apt dnf flatpak nix brew nmap'
).split(' ');
export const EDITORS = ['vim', 'nvim', 'nano', 'emacs', 'code'];

export const LEAST = 100; // a recap with fewer commands is not much of a year
export const MOST = 200000; // and one with more is probably a script
export const MAX_BYTES = 4096;
const GROUPS = 3; // systems and shells a card can have

/** Two digits are enough for statistics, and too few to recognise anyone by: 12714 becomes 13000. */
export function round2(n) {
  if (n < 100) return n;
  const step = 10 ** (String(Math.floor(n)).length - 2);
  return Math.round(n / step) * step;
}

/** The year people are looking back on. In January and February that is still the last one. */
export const season = (now) => (now.getUTCMonth() < 2 ? now.getUTCFullYear() - 1 : now.getUTCFullYear());

/**
 * Everything that would be sent for a card.
 * @param {{stats: object, systems: string[], shells: string[]}} card stats from computeStats()
 */
export function collect({ stats, systems, shells }) {
  const total = Math.min(MOST, round2(stats.total));
  const count = (name) => (name === 'sudo' ? stats.sudo ?? 0 : stats.count([name])); // hidden commands count as 0
  const commands = {};
  for (const name of COMMANDS) {
    const n = Math.min(total, round2(count(name)));
    if (n) commands[name] = n;
  }
  // In the order of the lists above, so not even your own order is shared.
  return { distros: Object.keys(DISTROS).filter((id) => systems.some((s) => shareId(s) === id)), shells: Object.keys(SHELLS).filter((id) => shells.includes(id)), total, commands };
}

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount = (n, least, most) => Number.isInteger(n) && n >= least && n <= most && round2(n) === n;
const isChoice = (list, known) => Array.isArray(list) && list.length > 0 && list.length <= GROUPS && new Set(list).size === list.length
  && list.every((id) => typeof id === 'string' && Object.hasOwn(known, id));

/** Is this exactly what collect() makes? One field, name or number out of place and the answer is no. */
export function isShareable(data) {
  if (!isObject(data) || Object.keys(data).sort().join() !== 'commands,distros,shells,total') return false;
  const { distros, shells, total, commands } = data;
  if (!isChoice(distros, DISTROS) || !isChoice(shells, SHELLS) || !isCount(total, LEAST, MOST) || !isObject(commands)) return false;
  const list = Object.entries(commands);
  if (!list.every(([name, n]) => COMMANDS.includes(name) && isCount(n, 1, total))) return false;
  // `sudo apt` is one command that counts for both names. The others can't add up to more than there are.
  const sum = list.reduce((all, [name, n]) => all + (name === 'sudo' ? 0 : n), 0);
  return sum <= total * 1.12; // rounding can add a little
}

/** The part of the link after #, which browsers never send to a server. */
export const toHash = (data) => `#${encodeURIComponent(JSON.stringify(data))}`;
export function fromHash(hash) {
  try {
    const data = JSON.parse(decodeURIComponent(hash.slice(1)));
    return isShareable(data) ? data : null;
  } catch {
    return null;
  }
}
