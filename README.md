<h1 align="center">Linux Year Recap</h1>

<p align="center">Your year in the terminal, on one card.</p>

<p align="center">
  <a href="https://linux-year-recap.eidx.workers.dev/"><b>Make your card</b></a> ·
  <a href="https://linux-year-recap.eidx.workers.dev/stats/">State of the Terminal</a> ·
  <a href="docs/PRIVACY.md">Privacy</a>
</p>

<p align="center">
  <img src="docs/images/recap.gif" width="720" alt="An old monitor types recap --year 2026, then prints a merged Arch and Kali logo, the title Packet Whisperer, 12,714 commands and the five most used ones.">
</p>

Load your shell history and get a card that looks like fastfetch on an old monitor. It works with bash, zsh, fish, PowerShell and cmd, on Linux, WSL, Windows and macOS.

## How to use it

1. [Open the site](https://linux-year-recap.eidx.workers.dev/). It shows you where your history file is.
2. Choose the file, or paste your history.
3. Pick your window, system and desktop, then save the card as a picture or a GIF.

**Your history never leaves your browser.** The page isn't allowed to upload anything, and it works offline too. It keeps only command names and times, and throws arguments and paths away. [Read more](docs/PRIVACY.md)

## Photos

| Hyprland, with your day by the hour | Windows XP, with the neofetch page |
| --- | --- |
| ![A green Omarchy card in a Hyprland window, with a chart of commands per hour](docs/images/hyprland.webp) | ![A Windows 11 and Arch card in a Windows XP window, laid out like neofetch](docs/images/windows-xp.webp) |
| **Black CRT, with your skills** | **KDE Plasma, with your trophies** |
| ![A red Debian and Fedora card on a black monitor, with a skill chart and the editor war](docs/images/black-crt.webp) | ![A blue Kali card in a KDE window, with achievements, typos and the rarest command](docs/images/kde-plasma.webp) |
| **macOS, with your top five** | **iMac G3, with your trophies** |
| ![A blue macOS Tahoe card in a Mac window with red, yellow and green buttons](docs/images/macos.webp) | ![A rainbow apple on the see-through blue monitor of an iMac G3, with achievements](docs/images/imac.webp) |

![The site: the card on a monitor in a pixel-art room at night, next to a menu with windows to choose from](docs/images/site.webp)

The cards show made-up demo data.

## What you can do

- Merge up to three of 46 system logos into one
- Choose from twelve windows and monitors, seven colour schemes and four shapes
- Get a title, achievements and a roast, or switch the roast off
- Compare your year with a friend's
- See what everyone's terminals look like, and add your numbers only if you want to
- Meet the spider that lives on the monitor

## Run it yourself

You need Node 22.13 or newer.

```bash
npm install
npm run dev
```

[Development](docs/DEVELOPMENT.md) explains the code, how to deploy it, and how to add a distro or a roast.

## Credits

Logos come from [fastfetch](https://github.com/fastfetch-cli/fastfetch) (MIT). Fonts are JetBrains Mono, VT323, Jersey 10 and Archivo (OFL). The colour schemes are [Catppuccin](https://catppuccin.com), [Dracula](https://draculatheme.com), [Nord](https://www.nordtheme.com) and [Gruvbox](https://github.com/morhetz/gruvbox). Full licence texts are in [licenses.txt](public/licenses.txt).

Not affiliated with any distro, Apple or Microsoft. Names and logos belong to their owners.

[MIT licence](LICENSE)
