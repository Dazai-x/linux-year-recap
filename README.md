# Linux Year Recap

Turns your shell history into a shareable card that looks like fastfetch on a CRT monitor, as an image or an animated GIF. Works with bash, zsh, fish, PowerShell and cmd, on Linux, WSL, Windows and macOS.

## Your history stays with you

- Your history is parsed in the browser tab. It is never uploaded, logged or stored.
- The page ships with a security policy (`connect-src 'none'`) that makes the browser refuse every background request the page tries to make. The only way out is a link you click. You can also go offline before you load your file.
- Only command names and times are kept. Arguments, paths and script names are dropped during parsing. IPs, hostnames and anything that looks like a typed password are never shown.
- A scanner looks for passwords and tokens in the file and shows you how to remove them. It reports the kind and the line. The value itself never leaves the parser.
- No trackers, no cookies, no third-party scripts, no runtime dependencies.

`tests/privacy.test.js` and `tests/secrets.test.js` check these promises.

## What it does

- **Pages:** overview, clock, skills, trophies, neofetch, boot log, and versus a friend
- **Looks:** 34 system logos that merge, eight windows, four shapes, seven colour schemes, optional cracks, and a pentester edition that unlocks when the right tools show up
- **Exports:** PNG as a card, X post, story or wallpaper, and a GIF that types the command, for one page or a tour of all of them
- **Friends:** a link that holds your numbers after the `#`, which browsers never send to a server, and a README badge as a plain SVG file
- **A spider:** it walks along the top of the monitor, slips behind it and climbs back over, spins webs and swings from your mouse pointer. It stays off the screen.
- **It really is a window.** The × closes it, and the power button of the CRT switches it off and on. Click to call it, or pick it up. It has an off switch in the Window section

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

`npm test` runs the tests and `npm run build` writes the site to `dist/`.

## Deploy to Cloudflare

Live at [linux-year-recap.eidx.workers.dev](https://linux-year-recap.eidx.workers.dev/).

Connect the GitHub repository in the Cloudflare dashboard with build command `npm run build` and output directory `dist`. `public/_headers` sets the security headers.

Every card shows the address of the site it was made on. To print another one, set the environment variable `VITE_SITE` for the build, for example `VITE_SITE=example.com`. A local copy prints no address.

## How it works

| Path | What it does |
| --- | --- |
| `src/core/shell.js`, `powershell.js` | Find command names in shell code: quotes, pipes, sudo, heredocs, loops |
| `src/core/parse.js` | Reads every history format, and pasted `history` or `Get-History` output |
| `src/core/secrets.js` | Finds passwords and tokens, masks them, and writes the commands that remove them |
| `src/core/stats.js`, `time.js`, `typos.js`, `awards.js` | The numbers |
| `src/core/persona.js`, `roasts.js` | Titles and roasts |
| `src/core/merge.js` | Merges logos: split, slices, glitch, fill |
| `src/core/friend.js`, `badge.js` | Friend links and README badges |
| `src/card/pages.js` | What each page says |
| `src/card/scene.js` | Lays a page out as a list of things to draw |
| `src/card/frames.js`, `wear.js` | The monitors and windows, and their damage |
| `src/card/dusk.js`, `things.js` | The pixel-art room they stand in, and everything in it |
| `src/card/render.js`, `gif.js`, `export.js` | Draw it, for the preview, the PNG and the GIF |
| `src/room.js`, `src/ui/` | The page itself, with the introduction, the menu and the spider |
| `src/pixels.js` | The palette of all the pixel art |
| `scripts/build-cursors.mjs` | Draws the mouse pointers in `src/ui/cursors` |
| `scripts/build-logos.mjs` | Builds `src/data/logos.json` from fastfetch |

**How commands are counted.** Every program run counts once, so `cat x | grep y` is two commands. `sudo pacman` counts as `pacman` and adds one to the sudo count. A path outside the system folders counts as `./script`. "Command of the year" skips everyday commands such as `ls` and `cd`.

**Rarity** adds up your achievements. It does not compare you with other people.

**Several histories.** Load your WSL and PowerShell files one after another and they share a card. PowerShell saves no dates, so its commands join the year you picked unless you turn that off.

**Add a distro.** Add a line to `DISTROS` in `scripts/build-logos.mjs`, then run `npm run logos`.

**Add a roast, a title or an achievement.** They are plain lists in `src/core/roasts.js`, `persona.js` and `awards.js`.

## Credits

Logos come from [fastfetch](https://github.com/fastfetch-cli/fastfetch) (MIT). Fonts are JetBrains Mono, VT323, Jersey 10 and Archivo (OFL). The colour schemes are [Catppuccin](https://catppuccin.com), [Dracula](https://draculatheme.com), [Nord](https://www.nordtheme.com) and [Gruvbox](https://github.com/morhetz/gruvbox). Full licence texts are in `public/licenses.txt`.

Not affiliated with any distro or with Microsoft. Names and logos belong to their owners.

MIT licensed.
