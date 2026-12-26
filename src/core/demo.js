// Makes a believable zsh history, so the demo runs through the real parser.
import { rng } from './rng.js';

const WEIGHTED = {
  'git status': 340, 'git commit -m "fix"': 260, 'git push': 190, 'git diff | less': 120, 'git log --oneline': 90,
  'ls -la': 1240, ls: 900, 'cd ..': 640, 'cd ~/projects && ls': 330, clear: 520,
  'nvim .zshrc': 480, 'nvim src/main.rs': 640, 'sudo nvim /etc/hosts': 60,
  'sudo pacman -Syu': 390, 'yay -S something-git': 210, 'sudo systemctl restart nginx': 260, 'journalctl -xe | tail': 130,
  'nmap -sV 192.168.1.0/24': 940, 'sudo nmap -sS 10.0.0.1': 470, 'ping 1.1.1.1': 380, 'sudo tcpdump -i wlan0': 240, 'ss -tulpn | grep 8080': 210, 'dig example.com': 170,
  'ssh homelab': 340, 'docker compose up -d': 280, 'docker ps': 190, 'cargo build --release': 230,
  'cat notes.md | grep todo': 160, 'python3 -m http.server': 120, 'man nmap': 60, 'fastfetch': 90, 'htop': 140, 'chmod +x run.sh; ./run.sh': 70, 'gti status': 23, sl: 14, 'claer': 9, 'pcaman -Syu': 3, 'nano notes.txt': 90, 'hashcat -m 0 hash.txt': 60, 'ffuf -w list.txt -u http://10.0.0.5/FUZZ': 40, 'grep -r todo': 80, 'tar xf x.tar': 30, 'curl example.com': 75, 'chattr +i file': 1, 'cowsay moo': 4, 'emacs': 2, 'df -h': 25, 'mkdir x': 55, 'rsync -a a b': 35, 'tmux': 48, exit: 210,
};

export function demoHistory(now = new Date()) {
  const random = rng(2026);
  const late = now.getMonth() >= 10;
  const from = new Date(late ? now.getFullYear() : now.getFullYear() - 1, 0, 2).getTime() / 1000;
  const to = late ? now.getTime() / 1000 : new Date(now.getFullYear() - 1, 11, 30).getTime() / 1000;
  const days = Math.floor((to - from) / 86400);
  const active = Array.from({ length: days }, (_, d) => d).filter(() => random() < 0.8);
  const lines = Object.entries(WEIGHTED).flatMap(([cmd, n]) => Array.from({ length: n }, () => cmd));
  return lines
    .map((cmd) => {
      const day = active[Math.floor(random() * active.length)];
      const hour = random() < 0.12 ? Math.floor(random() ** 1.5 * 5) : 9 + Math.floor(random() ** 0.6 * 15); // an evening person
      return [Math.floor(from + day * 86400 + hour * 3600 + random() * 3600), cmd];
    })
    .sort((a, b) => a[0] - b[0])
    .map(([t, cmd]) => `: ${t}:0;${cmd}`)
    .join('\n');
}
