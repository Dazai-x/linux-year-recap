# Linux Year Recap

Turns your shell history into a shareable card that looks like fastfetch on a CRT monitor, as an image or an animated GIF. Works with bash, zsh, fish, PowerShell and cmd, on Linux, WSL, Windows and macOS.

## Your history stays with you

- Your history is parsed in the browser tab. It is never uploaded, logged or stored.
- The page that reads it ships with a security policy (`connect-src 'none'`) that makes the browser refuse every upload, socket and form, and every request to another site. The page can only load its own files. The only way out is a link you click. You can also go offline before you load your file.
- Only command names and times are kept. Arguments, paths and script names are dropped during parsing. IPs, hostnames and anything that looks like a typed password are never shown.
- A scanner looks for passwords and tokens in the file and shows you how to remove them. It reports the kind and the line. The value itself never leaves the parser.
- No trackers, no cookies, no third-party scripts, no runtime dependencies.

`tests/privacy.test.js` and `tests/secrets.test.js` check these promises.

### Sharing numbers, if you want to

The statistics page at `/stats/` shows what everyone's terminals look like together. You can compare your year with it without sending anything, and add your numbers if you like.

- Nothing is sent until you tick a box and press Send. The page shows the exact text first.
- That text holds your distros, your shells, a rounded total, and rounded counts for a [fixed list of 50 commands](src/core/share.js). No name, arguments, paths or dates.
- The server adds the numbers to totals and keeps no copy, so nothing in the database is about one person. That also means a recap can't be taken back.
- The public page starts at 10 recaps, hides groups smaller than 5, and changes only after 5 more recaps. Nobody can compare two versions to find one person's numbers.
- Cloudflare hosts the site and sees visitors' addresses, like every host. To stop floods, the server remembers the address of a sender for an hour, in memory only. Addresses are never written to a database, and the Worker's logs are off.
- The statistics page can talk to its own site only, and never sees your history.

## What it does

- **Pages:** overview, clock, skills, trophies, neofetch, boot log, and versus a friend
- **Looks:** 36 system logos that merge, eight windows, four shapes, seven colour schemes, optional cracks, and a pentester edition that unlocks when the right tools show up
- **Desktop or window manager:** guessed from commands such as `hyprctl` or `plasmashell`, picked from a list with pictures, or typed by hand. It stays on the card and is not part of the shared statistics
- **Exports:** PNG as a card, X post, story or wallpaper, and a GIF that types the command, for one page or a tour of all of them
- **Friends:** a link that holds your numbers after the `#`, which browsers never send to a server, and a README badge as a plain SVG file
- **State of the Terminal:** a public page with everyone's distros, shells, commands and the editor war
- **A spider:** it walks along the top of the monitor, slips behind it and climbs back over, spins webs and swings from your mouse pointer. It stays off the screen.
- **It really is a window.** The × closes it, and the power button of the CRT switches it off and on. Click to call it, or pick it up. It has an off switch in the Window section

## Run it

Needs Node 22.13 or newer.

```bash
npm install
npm run dev
```

`npm test` runs the tests and `npm run build` writes the site to `dist/`.

`npm run dev` has no server for the statistics, so `/stats/` says they are not available. `npx wrangler dev` runs everything, with a database on your own computer.

## Deploy to Cloudflare

Live at [linux-year-recap.eidx.workers.dev](https://linux-year-recap.eidx.workers.dev/).

Create a Worker from the GitHub repository in the Cloudflare dashboard, with build command `npm run build` and deploy command `npx wrangler deploy`. `wrangler.jsonc` holds the rest, and `public/_headers` sets the security headers.

The first deploy creates the database for the statistics. The build token needs the permission **Account → D1 → Edit** for that, which Cloudflare's default token doesn't have. If the database is missing, `/stats/` says so and everything else works.

It is made for the free plan. A day takes at most 1,700 recaps, which stays below the free limit for database writes. One address can send 10 an hour. The numbers are in `worker/stats.js` and `worker/door.js`.

Every card shows the address of the site it was made on. To print another one, set the environment variable `VITE_SITE` for the build, for example `VITE_SITE=example.com`. A local copy prints no address.

## How it works

| Path | What it does |
| --- | --- |
| `src/core/shell.js`, `powershell.js` | Find command names in shell code: quotes, pipes, sudo, heredocs, loops |
| `src/core/parse.js` | Reads every history format, and pasted `history` or `Get-History` output |
| `src/core/secrets.js` | Finds passwords and tokens, masks them, and writes the commands that remove them |
| `src/core/stats.js`, `time.js`, `typos.js`, `awards.js` | The numbers |
| `src/core/persona.js`, `roasts.js` | Titles and roasts |
| `src/core/wm.js`, `src/ui/wm-icons.js` | Desktops and window managers, the guess, and their pictures |
| `src/core/merge.js` | Merges logos: split, slices, glitch, fill |
| `src/core/share.js` | What may be shared: the lists, the rounding and the checks, for the page and the server |
| `src/stats.js`, `stats/index.html` | The statistics page |
| `worker/` | The server behind it: two addresses, totals only |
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

**Rarity** adds up your achievements. It does not compare you with other people. The statistics page does that.

**Several histories.** Load your WSL and PowerShell files one after another and they share a card. PowerShell saves no dates, so its commands join the year you picked unless you turn that off.

**Add a distro.** Add a line to `DISTROS` in `scripts/build-logos.mjs`, then run `npm run logos`. Add it to `DISTROS` in `src/core/share.js` too, so it can be counted in the statistics.

**Add a roast, a title or an achievement.** They are plain lists in `src/core/roasts.js`, `persona.js` and `awards.js`.

## Credits

Logos come from [fastfetch](https://github.com/fastfetch-cli/fastfetch) (MIT). Fonts are JetBrains Mono, VT323, Jersey 10 and Archivo (OFL). The colour schemes are [Catppuccin](https://catppuccin.com), [Dracula](https://draculatheme.com), [Nord](https://www.nordtheme.com) and [Gruvbox](https://github.com/morhetz/gruvbox). Full licence texts are in `public/licenses.txt`.

Not affiliated with any distro or with Microsoft. Names and logos belong to their owners.

MIT licensed.
