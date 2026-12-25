import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeHistory, detectFormat, parseHistory } from '../src/core/parse.js';
import { extractWindowsCommands } from '../src/core/powershell.js';

const names = (src) => extractWindowsCommands(src).commands.map((c) => (c.sudo ? '#' : '') + c.name);
const parsed = (text, filename) => parseHistory(text, { filename, now: 1798000000 });

const CASES = {
  cmdlet: ['Get-ChildItem -Recurse C:\\secret', ['Get-ChildItem']],
  'case does not matter': ['get-childitem; GIT status; Git push', ['Get-ChildItem', 'git', 'git']],
  pipeline: ['Get-Process | Where-Object { $_.CPU -gt 100 } | Sort-Object CPU', ['Get-Process', 'Where-Object', 'Sort-Object']],
  'alias symbols': ['ls | % { echo $_ } | ? { $_ }', ['ls', 'echo', 'ForEach-Object', 'Where-Object']],
  'and, or': ['npm test && git push || echo no', ['npm', 'git', 'echo']],
  'assignment from a command': ['$x = Get-Date; $y=git status', ['Get-Date', 'git']],
  'plain values are not commands': ['$env:TOKEN = "hunter2"; "hello"; 5 + 3; $x.Length; [int]$n = 5', []],
  'value into a pipe': ['"text" | Out-File x.txt', ['Out-File']],
  'call operator with a path': ['& "C:\\Users\\me\\acme\\run.exe" --prod', ['./script']],
  'program files': ['& "C:\\Program Files\\Git\\bin\\git.exe" log', ['git']],
  'system path': ['C:\\Windows\\System32\\ping.exe 10.0.0.1', ['ping']],
  'script in this folder': ['.\\deploy-acme.ps1 -Force; ./x.ps1; . .\\profile.ps1', ['./script', './script', './script']],
  exe: ['notepad.exe secret.txt', ['notepad']],
  'cd forms': ['cd..; cd\\; D:; cd C:\\work', ['cd', 'cd', 'cd', 'cd']],
  sudo: ['sudo winget upgrade --all; gsudo -u x choco install y', ['#winget', '#choco']],
  'run as admin': ['Start-Process pwsh -Verb RunAs', ['#Start-Process']],
  'if statement': ['if (Test-Path x) { Remove-Item x } else { New-Item x }', ['Test-Path', 'Remove-Item', 'New-Item']],
  'foreach loop': ['foreach ($f in Get-ChildItem) { Copy-Item $f b }', ['Copy-Item']],
  function: ['function Get-Acme { param($x) git status }', ['git']],
  subexpression: ['echo "now: $(Get-Date)"', ['Get-Date', 'echo']],
  'quotes and separators': [`echo 'a; b | c' "d && e"`, ['echo']],
  comments: ['ls # rm x\n<# Remove-Item y #> dir', ['ls', 'dir']],
  redirect: ['ipconfig > out.txt 2>&1; dir', ['ipconfig', 'dir']],
  continuation: ['docker run `\n --rm alpine', ['docker']],
  'here-string': ['$t = @"\nrm -rf /\n"@\nls', ['ls']],
  'cmd syntax': ['cd /d D:\\x & dir /s & @echo off', ['cd', 'dir', 'echo']],
  'IP and host as command': ['10.0.0.5; server.acme.local', ['null']],
  hashtable: ['$h = @{ a = 1; b = 2 }; Invoke-RestMethod @h', ['Invoke-RestMethod']],
};
for (const [title, [src, want]] of Object.entries(CASES)) test(`powershell: ${title}`, () => assert.deepEqual(names(src), want));

test('powershell: PSReadLine history file', () => {
  const h = parsed(readFileSync(new URL('fixtures/ConsoleHost_history.txt', import.meta.url), 'utf8'), 'ConsoleHost_history.txt');
  assert.equal(h.shell, 'powershell');
  assert.deepEqual(h.commands.map((c) => c.n), ['Get-ChildItem', 'winget', 'wsl', 'git', 'ForEach-Object', 'cls', './script']);
  assert.ok(h.commands.every((c) => c.t === null));
  assert.equal(h.entries, 6);
});

test('powershell: recognised without a file name', () => {
  assert.equal(detectFormat('ls\ncd x\nGet-ChildItem'), 'powershell');
  assert.equal(detectFormat('git status\n$env:PATH'), 'powershell');
  assert.equal(detectFormat('dir\ncls\ncd ..\nipconfig /all'), 'cmd');
  assert.equal(detectFormat('ls\ncd /tmp\nsudo apt update\nexplorer.exe .'), 'plain'); // bash inside WSL
});

test('powershell: Get-History output, with and without durations', () => {
  assert.deepEqual(parsed('\n  Id CommandLine\n  -- -----------\n   1 ls\n   2 git status').commands.map((c) => c.n), ['ls', 'git']);
  assert.deepEqual(parsed('  Id     Duration CommandLine\n  --     -------- -----------\n   1        0.014 winget list').commands.map((c) => c.n), ['winget']);
});

test('cmd: text copied from the window keeps commands and drops output', () => {
  const h = parsed('C:\\Users\\me>dir\n Volume in drive C has no label.\n\nC:\\Users\\me>ipconfig /all\nWindows IP Configuration');
  assert.equal(h.shell, 'cmd');
  assert.deepEqual(h.commands.map((c) => c.n), ['dir', 'ipconfig']);
});

test('WSL: Windows programs called from bash lose their .exe', () => {
  assert.deepEqual(parsed('explorer.exe .\nclip.exe < x\ngit status').commands.map((c) => c.n), ['explorer', 'clip', 'git']);
});

test('UTF-16 files from Windows PowerShell are decoded', () => {
  const text = 'Get-Date\r\ngit status\r\n';
  const bytes = new Uint8Array([0xff, 0xfe, ...[...text].flatMap((c) => [c.charCodeAt(0), 0])]);
  assert.deepEqual(parsed(decodeHistory(bytes.buffer)).commands.map((c) => c.n), ['Get-Date', 'git']);
});

test('powershell: hostile input is survivable and secrets are dropped', () => {
  for (const s of ['$('.repeat(20000), '{'.repeat(20000), '"$('.repeat(9999), "@'\n", '@"', '&', '`', '>', '[', '<#', '%', '$', '${', '=', '@{', '2>&1']) assert.doesNotThrow(() => extractWindowsCommands(s), s.slice(0, 9));
  const kept = JSON.stringify(parsed('Connect-Thing -Password hunter2 -Server 10.1.2.3\n$env:KEY="ghp_abc"\ncurl.exe https://acme.example.com\n& C:\\Users\\dana\\acme.exe', 'ConsoleHost_history.txt'));
  for (const s of ['hunter2', '10.1.2.3', 'ghp_', 'example.com', 'dana', 'acme']) assert.ok(!kept.includes(s), s);
});
