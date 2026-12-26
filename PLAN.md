# Plan

## Phase 1: core (done)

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

- **Browser-enforced privacy.** A security policy blocks every upload, socket and form, and every request to another site. Phase 3 keeps it that way, see below.
- **Shapes and window styles** were planned for Phase 2 and are here already.
- **"Fill" and sliders.** The first logo is always the shape, so sliders appear only with three distros, to divide the other two.
- **Pasted `history` output** is read too, because that is what people paste.
- **The distro is guessed** from the package manager until the user picks one. `apt` says too little, because dozens of distros use it. Then the card shows plain Tux and asks.

## Phase 2: extras (done)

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

## Phase 3: opt-in anonymous stats (done)

A second page at `/stats/`, the "State of the Terminal": what everyone's terminals look like together. People can compare their own year with it, and add theirs if they want to.

### What is sent, and only after two clicks

```json
{ "distros": ["arch", "kali"], "shells": ["zsh"], "total": 13000, "commands": { "git": 1000, "ssh": 420 } }
```

- Distros and shells are ids from the site's own lists. The total and the counts are rounded to two digits.
- Commands come from a fixed list of 50. Anything else is left out, and so is every command you hid on your card.
- No name, arguments, paths, dates or years. The server decides which year's page it belongs to.

The 50: `git docker podman kubectl ssh scp rsync curl wget vim nvim nano emacs code tmux python python3 pip node npm cargo go make gcc ls cd cat grep rg find fzf sed awk rm mkdir sudo man systemctl journalctl htop btop ps kill pacman yay apt dnf flatpak nix nmap`

### How it works

1. **The page that reads your history still can't send anything.** `connect-src 'none'` stays as it is. A button opens `/stats/` with the numbers above after the `#`, which browsers never send. This replaces the exception that Phase 1 expected.
2. **`/stats/` shows the exact text that would be sent**, an unticked checkbox and a Send button that wakes up when it is ticked. This page may talk to its own site only, and never sees the history. Comparing works without sending.
3. **A small Cloudflare Worker** answers `POST /api/share` and `GET /api/stats`. All other files are served as they are now. It refuses anything with an unknown field, name or number, anything over 4 KB, and requests from other sites.
4. **Only totals are stored.** D1 holds one row per year and name: how many people, how many uses. A recap is added to them and then gone, so no row in the database is about one person.
5. **Rate limit:** 10 an hour per address, and 1,700 a day for everyone, which stays inside the free plan. One Durable Object counts addresses, in memory only. They are never written down, and the Worker's logs are off. The first version used Cloudflare's rate limit binding. That one is approximate, and a script that opened a new connection each time got past it.

### The public page

- Number of recaps and commands, distros, shells, most used commands, and vim against nano against Emacs
- Ranked by people, not by uses, so one invented recap counts as one person at most
- Nothing is shown for a group smaller than 5 people, and the page waits for the first 10 recaps
- The page is renewed after every 5 recaps, never after one. With live totals, anyone could look before and after a recap and subtract
- Same retro look, works on phones, and says so when there is no connection

### Steps

- [x] Shared rules for both sides (`src/core/share.js`): the list, the rounding, the checks
- [x] The Worker, tested against a real SQLite database
- [x] The `/stats/` page, and the button on the main page
- [x] Security headers, offline copy and privacy tests for two pages, README
- [x] Everything together in a local copy of Cloudflare
- [x] Review, then merge

### Before it goes live

- The key that Cloudflare uses to build the site needs one more permission, "D1 Edit", to create the database. Its default key can't. Nothing else has to be set up by hand.
- Other branches get a test copy at a public but unlisted address. Test copies have no database.
- If the database is missing or full, `/stats/` says so and the rest of the site is unaffected.

### Known limits

- With only totals stored, a fake recap can't be found and removed later. The limits above keep the damage small, and a whole year can be reset.
- Without accounts or cookies, the same person can send twice.
- Someone with many addresses gets ten an hour from each. The daily maximum is the limit for that.
- The count starts again when the object restarts, for example after an update of the site.
