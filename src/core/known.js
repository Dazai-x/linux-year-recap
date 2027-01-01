// Command names that are public knowledge, grouped by what they say about you.
// The groups drive the personality titles. The union of them is the list of
// names that are always safe to show, however rarely they were used.

const list = (s) => s.trim().split(/\s+/);

export const GROUPS = {
  vim: list('vim nvim vi view vimdiff gvim nvi neovide'),
  emacs: list('emacs emacsclient doom'),
  nano: list('nano pico micro'),
  network: list('nmap tcpdump tshark wireshark termshark nc ncat netcat socat ping ping6 mtr traceroute tracepath dig nslookup host whois ss netstat ip ifconfig iw iwconfig nmcli arp arping masscan iperf iperf3 iptables nft ufw ethtool wg openvpn ipconfig tracert pathping nbtstat netsh Test-NetConnection Test-Connection Resolve-DnsName Get-NetIPAddress Get-NetAdapter'),
  pentest: list('hashcat john hydra medusa msfconsole msfvenom sqlmap gobuster ffuf feroxbuster wfuzz dirb dirsearch nikto nuclei subfinder amass httpx enum4linux crackmapexec netexec nxc responder evil-winrm bloodhound aircrack-ng airodump-ng aireplay-ng binwalk radare2 r2 gdb ghidra searchsploit burpsuite proxychains proxychains4 rlwrap ligolo-ng chisel volatility'),
  packages: list('pacman yay paru makepkg apt apt-get aptitude dpkg dnf yum rpm rpm-ostree zypper emerge xbps-install xbps-remove xbps-query apk eopkg flatpak snap brew pkcon nala topgrade winget choco scoop Install-Module Install-Package'),
  containers: list('docker docker-compose podman podman-compose kubectl k9s helm minikube kind k3s oc lazydocker distrobox toolbox buildah skopeo'),
  git: list('git gh glab lazygit tig jj'),
  systemd: list('systemctl journalctl loginctl timedatectl hostnamectl resolvectl systemd-analyze service'),
  manual: list('man tldr info whatis apropos cheat help'),
  navigation: list('cd ls ll la l pwd tree z zoxide exa eza lsd ranger lf nnn yazi mc dirs pushd popd dir gci sl Get-ChildItem Set-Location Get-Location'),
  screen: list('clear reset cls Clear-Host'),
  python: list('python python2 python3 pip pip3 pipx uv uvx poetry pytest ipython jupyter conda mamba virtualenv ruff mypy black'),
  rust: list('cargo rustc rustup bacon'),
  node: list('node npm npx yarn pnpm bun bunx deno tsc vite'),
  nix: list('nix nix-shell nix-env nix-build nix-collect-garbage nixos-rebuild home-manager nh'),
  remote: list('ssh scp sftp mosh rsync ssh-copy-id ssh-keygen ssh-add autossh sshfs rclone'),
  processes: list('kill killall pkill pgrep ps top htop btop btm atop glances fuser lsof tasklist taskkill Get-Process Stop-Process'),
  build: list('make cmake gcc g++ cc clang clang++ ninja meson ld nasm autoconf configure just'),
  robots: list('claude codex gemini aider ollama opencode llm copilot goose'),
  wsl: list('wsl wslpath wslview wslconfig'),
  registry: list('reg regedit regsvr32 sfc DISM chkdsk gpupdate gpresult schtasks Get-ItemProperty Set-ItemProperty New-ItemProperty Get-Service Start-Service Stop-Service Restart-Service Get-WinEvent Get-ComputerInfo'),
  brew: list('brew mas port'),
  xcode: list('xcodebuild xcrun xcode-select swift swiftc pod fastlane simctl codesign agvtool notarytool xed'),
  mac: list('open pbcopy pbpaste mdfind mdls mdutil qlmanage screencapture say afplay sips textutil plutil ditto osascript caffeinate sw_vers system_profiler'),
  macSettings: list('defaults launchctl pmset scutil networksetup tmutil diskutil hdiutil softwareupdate spctl csrutil dscl dscacheutil nvram PlistBuddy'),
  bling: list('neofetch fastfetch screenfetch pfetch cmatrix cowsay figlet lolcat sl fortune toilet asciiquarium cava hyfetch'),
};

const OTHERS = list(`
  sudo doas run0 pkexec su sudoedit visudo passwd chsh useradd usermod userdel groupadd gpasswd id whoami who w last groups
  cat bat less more head tail tac nl grep egrep fgrep rg ag ack sed awk gawk cut sort uniq tr wc tee xargs find fd locate updatedb fzf
  cp mv rm mkdir rmdir touch ln chmod chown chgrp chattr lsattr stat file du df ncdu dust duf mount umount lsblk blkid fdisk gdisk cfdisk parted mkfs.ext4 mkfs.btrfs fsck dd sync btrfs zfs zpool cryptsetup lvs vgs pvs swapon swapoff findmnt trash shred
  echo printf read export unset set source alias unalias type which whereis command builtin exec exit logout history fc jobs fg bg disown wait trap ulimit umask eval env printenv time watch timeout sleep date cal uptime uname hostname dmesg lspci lsusb lscpu lsmod modprobe rmmod insmod sysctl free vmstat iostat sensors nvidia-smi powertop tlp acpi inxi hwinfo dmidecode efibootmgr grub-mkconfig update-grub mkinitcpio dracut crontab at nohup screen tmux tmuxinator zellij byobu
  tar gzip gunzip zip unzip 7z xz zstd bzip2 unrar curl wget aria2c http httpie jq yq base64 md5sum sha256sum sha1sum openssl gpg pass age xxd hexdump od strings strace ltrace ldd objdump nm readelf valgrind perf
  shutdown reboot poweroff halt suspend startx xrandr hyprctl i3-msg swaymsg gsettings dconf xdg-open open code codium subl zed hx helix kak ed joe kate gedit
  yabai skhd aerospace lipo otool dtrace fs_usage
  bash zsh fish sh dash nu pwsh ksh go gofmt java javac mvn gradle kotlin scala ruby gem bundle rails irb perl php composer lua luajit ghc cabal stack elixir mix iex erl julia R Rscript octave zig nim swift dotnet terraform tofu ansible ansible-playbook vagrant packer aws gcloud az fly wrangler vercel netlify heroku psql mysql mariadb sqlite3 redis-cli mongosh
  ffmpeg ffprobe mpv vlc yt-dlp youtube-dl spotify ncspot cmus feh imv magick convert identify exiftool pandoc latex pdflatex xelatex typst wine steam gamescope mangohud lutris adb fastboot qemu-system-x86_64 virsh virt-manager
  diff patch cmp comm seq shuf yes true false basename dirname realpath readlink tput stty stow chezmoi yadm zellij delta difft hyperfine tokei cloc entr direnv asdf mise nvm pyenv rbenv sdk thefuck gti claer
  explorer clip cmd powershell notepad notepad++ calc mspaint start copy xcopy robocopy move del erase ren rd md type findstr where ver vol systeminfo tasklist assoc attrib cacls icacls diskpart format bcdedit net nltest rundll32 msiexec msbuild devenv nuget vcpkg certutil bitsadmin curl gsudo oh-my-posh starship Set-ExecutionPolicy
  Get-Content Set-Content Add-Content Out-File Out-Null Out-GridView Select-String Select-Object Where-Object ForEach-Object Sort-Object Group-Object Measure-Object Format-Table Format-List Write-Host Write-Output Read-Host
  New-Item Remove-Item Copy-Item Move-Item Rename-Item Get-Item Test-Path Resolve-Path Join-Path Split-Path Invoke-Item Start-Process Wait-Process Start-Job Get-Job Receive-Job Start-Sleep Invoke-WebRequest Invoke-RestMethod Invoke-Expression Invoke-Command Enter-PSSession New-PSSession
  Get-Command Get-Help Get-Member Get-Alias Set-Alias Get-History Clear-History Get-Module Import-Module Update-Module Get-Variable Set-Variable Get-Date Get-Random Get-Clipboard Set-Clipboard Get-Credential ConvertTo-Json ConvertFrom-Json ConvertTo-Csv Import-Csv Export-Csv Compress-Archive Expand-Archive Get-FileHash Get-Acl Set-Acl Get-Volume Get-Disk Get-PSDrive Get-CimInstance Get-WmiObject Stop-Computer Restart-Computer Get-PSReadLineOption Set-PSReadLineOption New-Object Add-Type
`);

export const KNOWN = new Set([...Object.values(GROUPS).flat(), ...OTHERS]);

/** Everyday commands that say nothing about a person, so they can't be command of the year. */
export const HOUSEKEEPING = new Set(list(
  'ls ll la l cd pwd clear reset exit logout cat echo history sudo doas ./script source which type export alias man mkdir touch cp mv rm less more head tail grep eza exa z set dir cls copy move del type start ' +
  'Get-ChildItem Set-Location Get-Location Clear-Host Get-Content Write-Host Write-Output Select-Object Where-Object ForEach-Object Format-Table Out-Null',
));

const CANONICAL = new Map([...KNOWN].map((name) => [name.toLowerCase(), name]));

/** Windows ignores case, so `GIT`, `Git` and `git` are one command there. */
export const canonical = (name) => CANONICAL.get(name.toLowerCase()) ?? (/^[a-z]+-[a-z]/i.test(name) ? name : name.toLowerCase());
