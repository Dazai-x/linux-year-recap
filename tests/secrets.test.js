import assert from 'node:assert/strict';
import test from 'node:test';
import { parseHistory } from '../src/core/parse.js';
import { findSecrets, removalSteps } from '../src/core/secrets.js';

// Built from pieces, so secret scanners don't flag this file. None of these are real.
const fill = (n, set = 'aB3dE5gH7jK9mN1pQ2sT4vW6xY8z') => Array.from({ length: n }, (_, i) => set[(i * 7) % set.length]).join('');
const TOKENS = {
  'GitHub token': 'gh' + 'p_' + fill(36), 'GitLab token': 'glp' + 'at-' + fill(20), 'AWS access key': 'AK' + 'IA' + 'ABCDEFGHIJ234567',
  'Anthropic API key': 'sk-' + 'ant-' + fill(40), 'OpenAI API key': 'sk-' + 'proj-' + fill(40), 'Stripe key': 'sk_' + 'live_' + fill(24),
  'Google API key': 'AI' + 'za' + fill(35), 'Slack token': 'xo' + 'xb-' + fill(24), 'npm token': 'np' + 'm_' + fill(36), 'Hugging Face token': 'h' + 'f_' + fill(34),
  'JSON web token': 'ey' + 'J' + fill(20) + '.ey' + 'J' + fill(30) + '.' + fill(30),
};
const SECRET = 'S3cr3tValue99';
const CONTEXT = {
  [`mysql -u root -p${SECRET} shop`]: 'Database password',
  [`mysqldump -p'${SECRET}' db > x`]: 'Database password',
  [`curl -u admin:${SECRET} https://x.io`]: 'Password for curl',
  [`git clone https://me:${SECRET}@github.com/a/b`]: 'Password in a web address',
  [`psql postgres://app:${SECRET}@db/prod`]: 'Password in a web address',
  [`curl -H "Authorization: Bearer ${SECRET}" x`]: 'Authorization header',
  [`sshpass -p ${SECRET} ssh root@host`]: 'Password for sshpass',
  [`echo ${SECRET} | sudo -S apt update`]: 'Password piped into sudo',
  [`docker login -u me -p ${SECRET}`]: 'Password typed for a login',
  [`tool --password=${SECRET}`]: 'Password in an option',
  [`tool --api-key "${SECRET}" run`]: 'Password in an option',
  [`export DB_PASSWORD='${SECRET}'`]: 'Secret in a variable',
  [`API_TOKEN=${SECRET} ./run.sh`]: 'Secret in a variable',
  [`set -x GITHUB_TOKEN=${SECRET}`]: 'Secret in a variable',
  [`$env:API_KEY = "${SECRET}"`]: 'Secret in a variable',
  [`ConvertTo-SecureString "${SECRET}" -AsPlainText -Force`]: 'Password in PowerShell',
  [`net user bob ${SECRET} /add`]: 'Windows account password',
  'Hunter2!xyz': 'Maybe a password, typed as a command',
};

test('finds tokens by their shape', () => {
  for (const [kind, token] of Object.entries(TOKENS)) {
    const [found, ...rest] = findSecrets(`ls\ntool ${token}\npwd`, 'plain');
    assert.equal(found?.kind, kind, token.slice(0, 6));
    assert.deepEqual([found.lines, rest.length, found.sure], [[[2, 2]], 0, true], kind);
  }
});

test('finds secrets by what is written around them', () => {
  for (const [line, kind] of Object.entries(CONTEXT)) {
    const found = findSecrets(line, 'plain');
    assert.deepEqual(found.map((f) => f.kind), [kind], line);
  }
});

test('the value itself never comes out, not even its length', () => {
  const lines = [...Object.keys(CONTEXT), ...Object.values(TOKENS).map((t) => `use ${t}`)];
  const history = parseHistory(lines.join('\n'));
  const out = JSON.stringify(history);
  assert.ok(!out.includes(SECRET) && !out.includes('Hunter2'));
  for (const token of Object.values(TOKENS)) for (let i = 8; i + 6 < token.length; i += 5) assert.ok(!out.includes(token.slice(i, i + 6)), token.slice(0, 6));
  const lengths = new Set(history.secrets.map((s) => (s.masked.match(/•+/g) ?? []).join().length));
  assert.equal(lengths.size, 1);
});

test('stays quiet about ordinary commands', () => {
  const fine = [
    'git commit -m "add password field"', 'mysql -u root -p', 'mysql -p shop', 'ssh -p 2222 host', 'mkdir -p a/b', 'cp -p a b', 'docker run -p 8080:80 nginx',
    'export TOKEN=$(cat token.txt)', 'export API_KEY=$KEY', 'curl -H "Authorization: Bearer $TOKEN" x', 'tool --password', 'tool --token-file ~/.token', 'SSH_KEY=~/.ssh/id_ed25519 git pull',
    'export PATH=$PATH:/opt/bin', 'curl -u admin https://x.io', 'git clone https://github.com/a/b', 'git clone git@github.com:a/b.git', 'cat password.txt', 'grep -r PASSWORD= .', 'pass show mail',
    'Get-ChildItem', 'NetworkManager', 'VBoxManage', './Install2Everything', 'README.md', 'vim MyClass3.java', 'export PASSWORD=<your password>', 'API_KEY=xxxx ./run', 'net user bob', 'net user', 'kubectl get secret my-secret',
    'echo hello | sudo tee x', 'sk-learn', 'AUTHOR=me git log', 'export TOKENIZERS_PARALLELISM=false', 'http://localhost:3000/a@b',
  ];
  for (const line of fine) assert.deepEqual(findSecrets(line, 'plain').map((f) => `${f.kind}: ${line}`), []);
});

test('the same secret is reported once, with every place it appears', () => {
  const t = TOKENS['GitHub token'];
  const [found, ...rest] = findSecrets(`a ${t}\nls\nb ${t}\nb ${t}`, 'plain');
  assert.deepEqual(found.lines, [[1, 1], [3, 3], [4, 4]]);
  assert.equal(rest.length, 0);
});

test('line ranges cover the whole entry in every format', () => {
  const s = `export DB_PASSWORD=${SECRET}`;
  assert.deepEqual(findSecrets(`#1767225600\nls\n#1767225700\n${s}\n#1767225800\npwd`, 'bash')[0].lines, [[3, 4]]);
  assert.deepEqual(findSecrets(`: 1:0;ls\n: 2:0;for x in 1; do\\\n${s}\\\ndone\n: 3:0;pwd`, 'zsh')[0].lines, [[2, 4]]);
  assert.deepEqual(findSecrets(`- cmd: ls\n  when: 1\n- cmd: ${s}\n  when: 2\n  paths:\n    - x\n- cmd: pwd`, 'fish')[0].lines, [[3, 6]]);
  assert.deepEqual(findSecrets(`ls\n$env:TOKEN="${SECRET}"\`\n  ls\npwd`, 'powershell')[0].lines, [[2, 3]]);
});

test('removal steps delete exactly those lines, and rotate the secret first', () => {
  const ranges = [[40, 42], [7, 7]];
  for (const shell of ['bash', 'zsh', 'fish', 'powershell', 'cmd']) assert.match(removalSteps(shell, ranges, true)[0].text, /Change the password/);
  const code = (shell, exact = true) => removalSteps(shell, ranges, exact).map((s) => s.code ?? '').join('\n');
  assert.match(code('bash'), /sed -i\.bak '7d;40,42d' ~\/\.bash_history/);
  assert.match(code('zsh'), /sed -i\.bak '7d;40,42d' ~\/\.zsh_history/);
  assert.match(code('powershell'), /\$bad = 7,40,41,42;/);
  assert.match(code('fish'), /history delete --contains/);
  assert.doesNotMatch(code('bash', false), /sed/); // pasted text has no reliable line numbers
});

test('a large file is scanned quickly', () => {
  const lines = Array.from({ length: 200000 }, (_, i) => `docker run -e A=${i} -p 80:80 --name web${i} registry/app:latest sh -c "echo hello world ${i}"`);
  const start = performance.now();
  assert.equal(findSecrets(lines.join('\n'), 'plain').length, 0);
  assert.ok(performance.now() - start < 5000, `${performance.now() - start}ms`);
});

test('hostile lines do not hang the scanner', () => {
  const start = performance.now();
  for (const s of ['curl '.repeat(4000), 'mysql ' + '-'.repeat(19000), 'a://' + ':'.repeat(19000), '--password '.repeat(1500), 'docker login ' + '-p'.repeat(9000), 'net user ' + 'a '.repeat(9000), 'eyJ' + 'a'.repeat(19000), '"'.repeat(19000)]) findSecrets(s, 'plain');
  assert.ok(performance.now() - start < 2000, `${performance.now() - start}ms`);
});
