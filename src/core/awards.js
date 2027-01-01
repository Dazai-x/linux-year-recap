// Achievements, the rarity badge, the skill radar and the editor war. All of
// them read only visible commands, so hiding a command hides every trace of it.
import { GROUPS } from './known.js';
import { countSystems } from './systems.js';

const fmt = (n) => n.toLocaleString('en-US');
const TIERS = { common: 1, uncommon: 2, rare: 4, epic: 8, legendary: 16 };
const LANGUAGES = [GROUPS.python, GROUPS.rust, GROUPS.node, ['go', 'gofmt'], ['java', 'javac', 'mvn', 'gradle', 'kotlin'], ['ruby', 'gem', 'bundle', 'rails', 'irb'], ['gcc', 'g++', 'clang', 'clang++', 'cc'], ['php', 'composer'], ['ghc', 'cabal', 'stack'], ['zig'], ['swift', 'swiftc', 'xcodebuild'], ['dotnet', 'nuget', 'msbuild'], ['lua', 'luajit'], ['perl'], ['R', 'Rscript'], ['elixir', 'mix', 'iex'], ['julia']];

// [name, tier, how it is earned, test]. x: { s: stats, t: time stats or null, n: count of names, linux, windows, mac, ids }
const LIST = [
  ['Hello, Shell', 'common', 'Run 100 commands', (x) => x.s.total >= 100],
  ['Five Figures', 'uncommon', 'Run 10,000 commands', (x) => x.s.total >= 10000],
  ['Keyboard Wrecker', 'epic', 'Run 50,000 commands', (x) => x.s.total >= 50000],
  ['Wide Vocabulary', 'uncommon', 'Use 60 different commands', (x) => x.s.distinct >= 60],
  ['Walking Man Page', 'epic', 'Use 200 different commands', (x) => x.s.distinct >= 200],
  ['Root of All Evil', 'uncommon', 'Use sudo 1,000 times', (x) => x.s.sudo >= 1000],
  ['Least Privilege', 'rare', 'Run 1,000 commands and no sudo', (x) => x.s.sudo === 0 && x.s.total >= 1000],
  ['One Week Straight', 'common', 'Use the shell 7 days in a row', (x) => x.t?.streak >= 7],
  ['No Days Off', 'rare', 'Use the shell 30 days in a row', (x) => x.t?.streak >= 30],
  ['Please Go Outside', 'legendary', 'Use the shell 100 days in a row', (x) => x.t?.streak >= 100],
  ['Night Shift', 'uncommon', 'Do 10% of it between midnight and five', (x) => x.t?.night >= 0.1],
  ['Early Bird', 'rare', 'Do 10% of it between five and eight', (x) => x.t?.dawn >= 0.1],
  ['Saw 4 AM', 'uncommon', 'Be there at four in the morning', (x) => x.t?.latest.minute >= 240 && x.t.latest.minute < 360],
  ['Weekend Warrior', 'uncommon', 'Do a third of it on weekends', (x) => x.t?.weekend >= 0.33],
  ['Escape Artist', 'uncommon', 'Open vim 500 times', (x) => x.n(GROUPS.vim) >= 500],
  ['Editor Diplomat', 'rare', 'Use vim, nano and Emacs', (x) => x.n(GROUPS.vim) && x.n(GROUPS.nano) && x.n(GROUPS.emacs)],
  ['Actually Read It', 'rare', 'Open 50 man pages', (x) => x.n(['man']) >= 50],
  ['Polyglot', 'rare', 'Use three language toolchains', (x) => LANGUAGES.filter((l) => x.n(l)).length >= 3],
  ['Box Shipper', 'uncommon', 'Run 500 container commands', (x) => x.n(GROUPS.containers) >= 500],
  ['In Scope', 'rare', 'Use three pentest tools', (x) => [...GROUPS.pentest, 'nmap', 'masscan'].filter((c) => x.n([c])).length >= 3],
  ['Toolsmith', 'uncommon', 'Run your own scripts 100 times', (x) => x.n(['./script']) >= 100],
  ['Butterfingers', 'common', 'Make three different typos', (x) => x.s.typos.length >= 3],
  ['Train Spotter', 'common', 'Type sl', (x) => x.s.typos.some((t) => t.name === 'sl')],
  ['By The Way', 'common', 'Use Arch', (x) => x.ids.includes('arch')],
  ['Think Differently', 'common', 'Use a Mac', (x) => x.mac > 0],
  ['Regular at the Bar', 'uncommon', 'Run brew 200 times', (x) => x.n(['brew']) >= 200],
  ['Wide Awake', 'common', 'Run caffeinate', (x) => x.n(['caffeinate']) > 0],
  ['Dual Citizen', 'uncommon', 'Have two kinds of system on one card', (x) => [x.linux, x.windows, x.mac].filter(Boolean).length >= 2],
  ['Full House', 'rare', 'Put Linux, Windows and macOS on one card', (x) => x.linux && x.windows && x.mac],
  ['Distro Hopper', 'uncommon', 'Put three distros on one card', (x) => x.linux >= 3],
  ['Show-Off', 'common', 'Run fastfetch or neofetch 20 times', (x) => x.n(['fastfetch', 'neofetch', 'screenfetch', 'pfetch', 'hyfetch']) >= 20],
];

const RANKS = [['Common', 0], ['Uncommon', 7], ['Rare', 14], ['Epic', 24], ['Legendary', 40]];

/**
 * @param stats from computeStats()
 * @param logos the systems on the card
 * @returns {{list: {name: string, tier: string, how: string, earned: boolean}[], earned: object[], points: number, rank: string, level: number}}
 *   `rank` is the rarity badge. It adds up the achievements; it does not compare people.
 */
export function judge(stats, logos) {
  const x = { s: stats, t: stats.time, n: stats.count, ...countSystems(logos), ids: logos.map((l) => l.id) };
  const list = LIST.map(([name, tier, how, test]) => ({ name, tier, how, earned: Boolean(test(x)) }));
  const earned = list.filter((a) => a.earned).sort((a, b) => TIERS[b.tier] - TIERS[a.tier]);
  const points = earned.reduce((n, a) => n + TIERS[a.tier], 0);
  const level = RANKS.findLastIndex(([, need]) => points >= need);
  return { list, earned, points, rank: RANKS[level][0], level };
}

// [name, commands, the share of commands that already counts as strong]
const SKILLS = [
  ['Code', [...GROUPS.git, ...GROUPS.build, ...LANGUAGES.flat()], 0.16],
  ['Network', [...GROUPS.network, ...GROUPS.remote, 'curl', 'wget', 'Invoke-WebRequest', 'Invoke-RestMethod'], 0.12],
  ['Security', [...GROUPS.pentest, 'nmap', 'masscan', 'tcpdump', 'tshark', 'wireshark', 'openssl', 'gpg', 'ufw', 'iptables', 'nft'], 0.08],
  ['System', [...GROUPS.systemd, ...GROUPS.processes, ...GROUPS.packages, ...GROUPS.registry, ...GROUPS.macSettings, ...GROUPS.nix, 'mount', 'lsblk', 'dmesg', 'chmod', 'chown', 'crontab'], 0.14],
  ['Cloud', [...GROUPS.containers, 'terraform', 'tofu', 'ansible', 'ansible-playbook', 'vagrant', 'aws', 'gcloud', 'az', 'wsl'], 0.08],
  ['Text', [...GROUPS.vim, ...GROUPS.emacs, ...GROUPS.nano, ...GROUPS.manual, 'grep', 'rg', 'sed', 'awk', 'jq', 'yq', 'sort', 'uniq', 'cut', 'tr', 'wc', 'xargs', 'less', 'head', 'tail', 'diff', 'find', 'fzf', 'Select-String', 'findstr'], 0.16],
];

/** Six scores from 0 to 100. Half of `strong` gives about 40, and it gets harder from there. */
export function skillRadar(stats) {
  return SKILLS.map(([name, commands, strong]) => {
    const share = stats.count([...new Set(commands)]) / (stats.total || 1);
    return { name, score: Math.round(100 * (1 - Math.exp(-share / strong))) };
  });
}

/** vim against nano against Emacs, busiest first. */
export function editorWar(stats) {
  const sides = [['vim', GROUPS.vim], ['nano', ['nano', 'pico']], ['emacs', GROUPS.emacs]].map(([name, list]) => ({ name, count: stats.count(list) }));
  const total = sides.reduce((n, s) => n + s.count, 0);
  sides.sort((a, b) => b.count - a.count);
  const verdict = !total ? 'No shots fired.' : sides[1].count === 0 ? `${sides[0].name} wins unopposed.` : sides[1].count > sides[0].count * 0.6 ? 'Too close to call.' : `${sides[0].name} wins.`;
  return { sides: sides.map((s) => ({ ...s, share: total ? s.count / total : 0 })), total, verdict };
}

const RECON = [...GROUPS.pentest, 'nmap', 'masscan', 'tcpdump', 'tshark', 'wireshark', 'nc', 'ncat', 'socat', 'nikto', 'openvpn', 'whois', 'dig'];
/** The tools behind the pentester edition, or null when it stays locked. */
export function toolkit(stats) {
  if (!stats.count([...GROUPS.pentest.filter((c) => c !== 'gdb'), 'nmap', 'masscan'])) return null;
  return stats.visible.filter((c) => RECON.includes(c.name)).slice(0, 5);
}

/** Boot messages for the boot log page: [status, text]. */
export function bootLog(stats, { title, systems }) {
  const { top, typos, time, sudo } = stats;
  const war = editorWar(stats);
  const out = [['ok', `Mounted ${systems}.`]];
  for (const c of top.slice(0, 2)) out.push(['ok', `Started ${c.name}.service, ${fmt(c.count)} runs.`]);
  if (war.total) out.push(['bad', war.sides[0].name === 'nano' ? 'Failed to feel superior: nano.service.' : `Failed to stop ${war.sides[0].name}.service: no way out.`]);
  if (typos.length) out.push(['bad', `Failed to start ${typos[0].name}.service: did you mean ${typos[0].meant}?`]);
  if (sudo) out.push(['warn', `sudo asked for trust ${fmt(sudo)} times.`]);
  if (time?.streak > 1) out.push(['ok', `Reached target ${time.streak}-day streak.`]);
  out.push(['ok', `Reached target ${title}.`]);
  return out.slice(-8);
}
