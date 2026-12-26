# Plan

## Phase 1: core (built, waiting for review)

- [x] Upload, drop or paste a history, plus demo mode
- [x] bash, zsh and fish parsers, with tests
- [x] Year picker, or "recent history" with no time stats
- [x] Username, shell, 1 to 3 distros
- [x] Totals, top 5, sudo count, command of the year
- [x] Titles, roasts, hide any command
- [x] 18 logos from fastfetch, four merge styles, share sliders
- [x] CRT card, power-on animation, reduced motion
- [x] PNG download, phone share sheet, X post
- [x] Works offline

Added after the first review:

- [x] Windows and WSL: PowerShell and cmd parsers, four Windows logos, several histories on one card
- [x] Eight windows: CRT, black CRT, Windows 11, XP and 95, GNOME, KDE Plasma, Hyprland
- [x] Four shapes, 4:3 by default, with bigger text
- [x] CRT with thick bezels and a fish-eye screen. "Old" and "Cracked" are options
- [x] Animated GIF export: the command is typed and the card prints
- [x] Commands menu: pick what the card lists, pick the command of the year, or hide commands
- [x] 12 newer or requested distros, such as Omarchy, Nobara and SteamOS
- [x] New layout: the card stays in the middle and only the options scroll

Decisions that differ from the spec or add to it:

- **Browser-enforced privacy.** A security policy blocks all connections. Phase 3 needs one exception, for the stats endpoint only.
- **Shapes and window styles** were planned for Phase 2 and are here already.
- **"Fill" and sliders.** The first logo is always the shape, so sliders appear only with three distros, to divide the other two.
- **Pasted `history` output** is read too, because that is what people paste.
- **The distro is guessed** from the package manager until the user picks one.

## Phase 2: extras (built, waiting for review)

- [x] Secret scanner that masks what it finds and writes the removal commands
- [x] Typo hall of fame and rarest command
- [x] Busiest hour, longest streak, latest night
- [x] 27 achievements, rarity badge, skill radar, vim vs nano vs Emacs
- [x] Pentester edition, unlocked by nmap, ffuf, hashcat and friends
- [x] Catppuccin, Dracula, Nord and Gruvbox
- [x] neofetch and boot log pages, next to the windows from Phase 1
- [x] X post, story and wallpaper sizes, and a GIF tour of every page
- [x] Compare with a friend, README badge
- [x] About 70 titles, your own title, and about 120 roasts ranked by what stands out
- [x] New design: a colourful pixel-art room lit by the monitor, with a cat on top, and a menu made of small retro windows

Added after the second review:

- [x] An introduction with a folder tree for Linux, WSL, Windows and macOS, what happens to the file, and comparing with friends
- [x] The site's address on every card, small, light and slanted
- [x] A black spider that walks, spins webs, runs from sudden moves and swings from the pointer
- [x] Pixel-art mouse pointers and icons
- [x] The secrets warning is one line until it is opened
- [x] The cursor on the screen blinks, on the page and in the GIF

Decisions worth knowing:

- **Pages.** One card can't hold every number and stay readable, so each topic is a page.
- **Rarity is not a comparison.** Without shared statistics there is nothing honest to compare with, so it adds up achievements. Phase 3 could change that.
- **Friend links hold everything after the `#`.** Browsers never send that part to a server. A link is still public to whoever sees it, so the page lists exactly what is in it.

## Phase 3: opt-in anonymous stats

Unticked checkbox with the exact data shown, Cloudflare Worker with validation and rate limiting, D1, public "State of the Terminal" page.
