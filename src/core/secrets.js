// Finds passwords and tokens that ended up in a history file.
//
// This runs while the file is being parsed. What comes out names the kind of
// secret and the lines it is on, with the value already replaced by dots. The
// value itself never leaves findSecrets().
import { extractWindowsCommands } from './powershell.js';
import { extractCommands } from './shell.js';

const DOTS = '••••••••'; // always eight, so the length stays private too

// Tokens with a shape of their own. [name, pattern, how much of the start is public]
const TOKENS = [
  ['Private key', /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----/, 0],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{40,})/, 4],
  ['GitLab token', /\bglpat-[\w-]{18,}/, 6],
  ['AWS access key', /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, 4],
  ['Anthropic API key', /\bsk-ant-[\w-]{20,}/, 7],
  ['OpenAI API key', /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9][\w-]{24,}/, 3],
  ['Stripe key', /\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}/, 8],
  ['Google API key', /\bAIza[\w-]{35}/, 4],
  ['Slack token', /\bxox[abeoprs]-[\w-]{10,}/, 5],
  ['Slack webhook', /hooks\.slack\.com\/services\/[\w/]{20,}/, 0],
  ['Discord webhook', /discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]{20,}/, 0],
  ['npm token', /\bnpm_[A-Za-z0-9]{30,}/, 4],
  ['PyPI token', /\bpypi-[\w-]{40,}/, 5],
  ['Hugging Face token', /\bhf_[A-Za-z0-9]{28,}/, 3],
  ['DigitalOcean token', /\bdo[opr]_v1_[a-f0-9]{40,}/, 7],
  ['SendGrid key', /\bSG\.[\w-]{16,}\.[\w-]{30,}/, 3],
  ['Tailscale key', /\btskey-[a-z]+-[\w-]{10,}/, 6],
  ['Telegram bot token', /\b\d{8,10}:AA[\w-]{32,}/, 0],
  ['JSON web token', /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/, 3],
];

// Values that give themselves away by what is written around them. The first
// group is shown, the second is the secret.
const Q = `(?:"((?:[^"\\\\]|\\\\.)+)"|'([^']+)'|([^\\s"'\`;|&)]+))`; // quoted or bare
const AROUND = [
  ['Password in a web address', new RegExp(`([a-z][a-z0-9+.-]*://)[^\\s/:@'"]*:([^\\s/@'"]{3,})@`, 'i')],
  ['Authorization header', /(Authorization:\s*(?:Bearer|Basic|Token)\s+)([^\s"']{8,})/i],
  ['Password for sshpass', new RegExp(`\\b(sshpass\\s+-p\\s*)${Q}`)],
  ['Database password', new RegExp(`\\b(?:mysql|mariadb|mysqldump|mysqladmin)\\b[^|;&]*?\\s(-p)${Q}`)],
  ['Password for curl', new RegExp(`\\bcurl(?:\\.exe)?\\b[^|;&]*?\\s(?:-u|--user)[ =]?["']?([^\\s:"']+:)([^\\s"']+)`)],
  ['Password piped into sudo', new RegExp(`\\b(echo\\s+)${Q}\\s*\\|\\s*sudo\\s+(?:-\\w+\\s+)*-\\w*S`)],
  ['Password typed for a login', new RegExp(`\\b(?:docker|podman|az|helm|npm|vault)\\b[^|;&]*\\blogin\\b[^|;&]*?\\s(-p\\s+)${Q}`)],
  ['Windows account password', /\b(net\s+user\s+[^\s/]+\s+)([^\s/*][^\s]*)(?=.*\/add|\s*$)/i],
  ['Password in PowerShell', new RegExp(`(ConvertTo-SecureString\\s+(?:-String\\s+)?)${Q}`, 'i')],
  ['Password in an option', new RegExp(`(--?(?:password|passwd|pass|pwd|secret|client-secret|token|auth-token|access-token|api-?key)[ =:]\\s*)${Q}`, 'i')],
  ['Secret in a variable', new RegExp(`((?:\\$env:)?\\b(?:\\w+_)?(?:PASSWORD|PASSWD|PASSPHRASE|SECRET|TOKEN|APIKEY|API_KEY|ACCESS_KEY|SECRET_KEY|PRIVATE_KEY|AUTH_KEY)(?:_\\w+)?\\s*=\\s*)${Q}`, 'i')],
];

/** Things people write in place of a secret: $VAR, <token>, xxxx, a file path. */
const HARMLESS = /^(?:[$%<{(`]|\*+$|x{3,}$|\.{2,}|[~.]{0,2}\/|-|true$|false$|null$|none$|yes$|no$|your[-_ ]?|my[-_]?(?:pass|secret|token)|(?:pass(?:word|wd)?|secret|token|changeme|example|test|prompt|stdin|env|file)$)/i;

/** One word, typed as a command, that looks like a password: "Hunter2!x". */
function typedPassword(line) {
  const word = line.trim();
  if (!/^\S{8,40}$/.test(word) || /[/\\=(){}[\]<>|]|\.\w{1,5}$|^[-.~$]/.test(word)) return false;
  return /[a-z]/.test(word) && /[A-Z]/.test(word) && /\d/.test(word) && !/^[A-Z][a-z]+-[A-Z]/.test(word);
}

function inspect(line) {
  const found = [];
  let rest = line;
  for (const [kind, pattern, open] of TOKENS) {
    const m = pattern.exec(rest);
    if (!m) continue;
    found.push({ kind, sure: true, value: m[0], masked: open ? m[0].slice(0, open) + DOTS : DOTS });
    rest = rest.replace(m[0], ' '); // so the rules below don't report it twice
  }
  for (const [kind, pattern] of AROUND) {
    const m = pattern.exec(rest);
    if (!m) continue;
    const value = m[2] ?? m[3] ?? m[4];
    if (!value || value.length < 3 || HARMLESS.test(value)) continue;
    found.push({ kind, sure: true, value, masked: m[1].replace(/\s+/g, ' ') + DOTS });
    rest = rest.replace(value, ' ');
  }
  if (!found.length && typedPassword(line)) found.push({ kind: 'Maybe a password, typed as a command', sure: false, value: line.trim(), masked: DOTS });
  return found;
}

/** Which lines of the file belong to the command on line i. */
function span(lines, i, format) {
  let [from, to] = [i, i];
  if (format === 'fish') {
    while (from > 0 && !lines[from].startsWith('- cmd:')) from--;
    while (to + 1 < lines.length && /^ /.test(lines[to + 1])) to++;
    return [from, to];
  }
  const joiner = format === 'powershell' || format === 'cmd' ? '`' : '\\';
  while (from > 0 && lines[from - 1].endsWith(joiner)) from--;
  while (lines[to].endsWith(joiner) && to + 1 < lines.length) to++;
  if (format === 'bash' && /^#\d+$/.test(lines[from - 1] ?? '')) from--; // its timestamp
  return [from, to];
}

/**
 * @param {string} text the whole file, with \n line endings
 * @param {string} format from detectFormat()
 * @returns {{kind: string, sure: boolean, masked: string, command: string|null, lines: number[][]}[]}
 *   One entry per different secret. `lines` holds [first, last] pairs, counted from 1.
 */
export function findSecrets(text, format) {
  const lines = text.split('\n');
  const seen = new Map(); // by value, which is why it must not be returned
  const windows = format === 'powershell' || format === 'cmd';
  lines.forEach((raw, i) => {
    if (raw.length < 8 || raw.length > 20000) return;
    const line = raw.replace(/^: \d+:\d+;|^- cmd: |^\s*\d+\*?\s{1,2}/, '');
    if (format === 'fish' && line === raw) return;
    for (const { kind, sure, value, masked } of inspect(line)) {
      const range = span(lines, i, format).map((n) => n + 1);
      const known = seen.get(value);
      if (known) {
        if (known.lines.at(-1)[1] < range[0]) known.lines.push(range);
        continue;
      }
      const command = (windows ? extractWindowsCommands : extractCommands)(line).commands.find((c) => c.name)?.name ?? null;
      seen.set(value, { kind, sure, masked, command: sure ? command : null, lines: [range] });
    }
  });
  return [...seen.values()].sort((a, b) => b.sure - a.sure || a.lines[0][0] - b.lines[0][0]);
}

const FILES = { bash: '~/.bash_history', zsh: '~/.zsh_history' };

/**
 * How to get rid of what findSecrets() found, for one shell.
 * @param {string} shell
 * @param {number[][]} ranges line ranges, from the findings
 * @param {boolean} exact true when the lines come from the real file, not from pasted text
 * @returns {{text: string, code?: string}[]}
 */
export function removalSteps(shell, ranges, exact) {
  const steps = [{ text: 'Change the password or revoke the token first. Deleting the line does not help if someone already has a copy.' }];
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  if (shell === 'fish') {
    steps.push({ text: 'Then run this with a unique part of the command that is not the secret itself. fish lists the matches and asks which to delete.', code: 'history delete --contains "part of the command"' });
  } else if (shell === 'cmd') {
    steps.push({ text: 'Command Prompt forgets its history when you close the window, so closing it is enough.' });
  } else if (!exact) {
    steps.push({ text: 'You pasted this text, so I can’t tell which lines of the file it came from. Load the file itself to get a command that removes them.' });
  } else if (shell === 'powershell') {
    const all = sorted.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
    steps.push({ text: 'Then close other PowerShell windows and run this. It keeps every line except the ones with secrets.', code: `$f = (Get-PSReadLineOption).HistorySavePath\n$bad = ${all.join(',')}; $n = 0\n(Get-Content $f -Encoding utf8) | Where-Object { ++$n -notin $bad } | Set-Content $f -Encoding utf8` });
  } else {
    const file = FILES[shell];
    const script = sorted.map(([a, b]) => (a === b ? `${a}d` : `${a},${b}d`)).join(';');
    steps.push(
      { text: 'Then close your other terminals, because each one can write its old history back. In the last one, run:', code: `LC_ALL=C sed -i.bak '${script}' ${file}` },
      { text: 'Make this terminal forget too, then delete the backup, which still holds the secrets.', code: `${shell === 'zsh' ? `fc -p ${file}` : 'history -c && history -r'}\nrm ${file}.bak` },
    );
  }
  if (exact && shell !== 'fish' && shell !== 'cmd') steps.push({ text: 'The line numbers fit the file you just loaded. If you have used the terminal since, load it again first.' });
  const tip = { bash: 'Next time, start the command with a space. bash skips it if ~/.bashrc has HISTCONTROL=ignoreboth.', zsh: 'Next time, start the command with a space. zsh skips it if ~/.zshrc has setopt HIST_IGNORE_SPACE.', fish: 'Next time, start the command with a space and fish will not save it.' }[shell];
  if (tip) steps.push({ text: tip });
  return steps;
}
