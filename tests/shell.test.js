import assert from 'node:assert/strict';
import test from 'node:test';
import { extractCommands } from '../src/core/shell.js';

const names = (src, opts) => extractCommands(src, opts).commands.map((c) => (c.sudo ? '#' : '') + c.name);

// '#' marks a command that ran through sudo. 'null' is counted but never shown.
const CASES = {
  'plain command': ['git status', ['git']],
  pipes: ['cat a | grep b | wc -l', ['cat', 'grep', 'wc']],
  'pipe with stderr': ['make |& tee log', ['make', 'tee']],
  'and, or, semicolon, background': ['a && b || c; d & e', ['a', 'b', 'c', 'd', 'e']],
  'no spaces around operators': ['ls;pwd&&whoami|cat', ['ls', 'pwd', 'whoami', 'cat']],
  'operators inside quotes': [`echo "a && b; c | d" 'x | y' z\\;w`, ['echo']],
  'environment variables': ['FOO=1 BAR="a b" node app.js', ['node']],
  'only an assignment': ['TOKEN=abc123', []],
  'array assignment': ['a=(one two three); ls', ['ls']],
  sudo: ['sudo pacman -Syu', ['#pacman']],
  'sudo with a user': ['sudo -u postgres psql', ['#psql']],
  'sudo with joined options': ['sudo -nu postgres psql', ['#psql']],
  'sudo with a long option': ['sudo --user=me --group staff ls', ['#ls']],
  'sudo with env vars': ['sudo -E FOO=1 make install', ['#make']],
  'sudo in a chain': ['sudo apt update && sudo apt upgrade -y', ['#apt', '#apt']],
  'sudo only covers its own command': ['sudo cat x | grep y', ['#cat', 'grep']],
  'sudo shell': ['sudo -i', ['#sudo']],
  'sudo edit': ['sudo -e /etc/hosts', ['#sudo']],
  doas: ['doas vi /etc/rc.conf', ['#vi']],
  wrappers: ['time nice -n 10 env A=1 cargo build', ['cargo']],
  timeout: ['timeout -k 5 30s curl x', ['curl']],
  'env on its own': ['env | sort', ['env', 'sort']],
  'command -v is a question': ['command -v git', ['command']],
  'full path to a system binary': ['/usr/bin/python3 x.py', ['python3']],
  'private script path': ['./deploy-acme.sh --prod; ~/bin/secret-tool; /home/me/x.py', ['./script', './script', './script']],
  'script on PATH': ['backup-acme.sh', ['./script']],
  'auto cd': ['..; ~; src/', ['cd', 'cd', 'cd']],
  'dot is source': ['. ~/.bashrc', ['source']],
  'escaped alias': ['\\ls', ['ls']],
  'variable as command': ['$EDITOR notes', ['null']],
  'IP address as command': ['192.168.1.10', ['null']],
  'hostname as command': ['db.internal.example.com', ['null']],
  'email or login as command': ['me@example.com', ['null']],
  'password with symbols as command': ['Hunter2!x', ['null']],
  comment: ['# rm -rf /', []],
  'trailing comment': ['ls # rm -rf /', ['ls']],
  redirects: ['cmd > out.txt 2>&1 < in.txt; other &> log', ['cmd', 'other']],
  'redirect first': ['> file ls', ['ls']],
  'command substitution': ['kill $(pidof firefox)', ['pidof', 'kill']],
  'substitution in double quotes': ['echo "today: $(date +%F)"', ['date', 'echo']],
  'no substitution in single quotes': [`echo '$(date)'`, ['echo']],
  backticks: ['echo `uname -r | cut -d- -f1`', ['uname', 'cut', 'echo']],
  arithmetic: ['echo $((1 + 2)); ((i++)); ls', ['echo', 'ls']],
  'process substitution': ['diff <(sort a) <(sort b)', ['sort', 'sort', 'diff']],
  subshell: ['(cd /tmp && ls)', ['cd', 'ls']],
  group: ['{ ls; pwd; }', ['ls', 'pwd']],
  'for loop': ['for f in *.txt; do wc -l "$f"; done', ['wc']],
  'C style for loop': ['for ((i=0; i<3; i++)); do ls; done', ['ls']],
  'while loop': ['while true; do date; sleep 1; done', ['true', 'date', 'sleep']],
  'if statement': ['if grep -q x y; then echo yes; else echo no; fi', ['grep', 'echo', 'echo']],
  'test brackets': ['[[ -f a && b == c || -d d ]] && ls; [ -f a ] && pwd', ['ls', 'pwd']],
  'case statement': ['case $x in a|b) ls;; *) pwd;; esac; date', ['ls', 'pwd', 'date']],
  'function definition': ['greet() { echo hi; }; function bye { date; }', ['echo', 'date']],
  'line continuation': ['docker run \\\n  --rm \\\n  alpine ls', ['docker']],
  'several lines': ['ls\npwd', ['ls', 'pwd']],
  heredoc: ['cat <<EOF > f\nrm -rf /\nsudo reboot\nEOF\nls', ['cat', 'ls']],
  'quoted and indented heredoc': ["cat <<-'END'\n\tnope\n\tEND\nls", ['cat', 'ls']],
  'here string': ['wc -w <<< "one two"', ['wc']],
  'zsh glob': ['ls *(.om[1]) && pwd', ['ls', 'pwd']],
  blank: ['   ', []],
};

for (const [title, [src, want]] of Object.entries(CASES)) {
  test(`shell: ${title}`, () => assert.deepEqual(names(src), want));
}

test('shell: fish syntax', () => {
  const fish = (s) => names(s, { fish: true });
  assert.deepEqual(fish('make; and make install; or echo failed'), ['make', 'make', 'echo']);
  assert.deepEqual(fish('for f in *.png; convert $f x; end'), ['convert']);
  assert.deepEqual(fish('kill (pgrep firefox)'), ['pgrep', 'kill']);
  assert.deepEqual(fish('if test -f x; cat x; else; ls; end'), ['cat', 'ls']);
  assert.deepEqual(fish("echo 'it\\'s; fine'"), ['echo']);
  assert.deepEqual(fish('function hi --description "x"; echo hi; end'), ['echo']);
  assert.deepEqual(fish('not grep x y; begin; ls; end'), ['grep', 'ls']);
});

test('shell: reports unfinished input', () => {
  for (const s of ['echo "a', "echo 'a", 'cat <<EOF', 'echo $(ls', 'ls \\', 'echo `ls', 'case x in']) {
    assert.equal(extractCommands(s).incomplete, true, s);
  }
  for (const s of ['echo a', 'cat <<EOF\nx\nEOF', 'echo $(ls)']) assert.equal(extractCommands(s).incomplete, false, s);
});

test('shell: survives hostile input', () => {
  const nasty = ['$('.repeat(50000), '('.repeat(50000), '`'.repeat(9999), '"$('.repeat(20000), '${'.repeat(9999), '<<'.repeat(9999), '\\', ')', '}', ';;', '&>', '<(', "$'", '\u0000\uD800', '__proto__ x', 'constructor', 'sudo', 'sudo -u', 'timeout', 'case', 'function'];
  for (const s of nasty) assert.doesNotThrow(() => extractCommands(s), s.slice(0, 20));
  for (const s of nasty) assert.doesNotThrow(() => extractCommands(s, { fish: true }), s.slice(0, 20));
});
