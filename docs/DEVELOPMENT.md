# Development

## Run it

Needs Node 22.13 or newer.

```bash
npm install
npm run dev
```

`npm test` runs the tests and `npm run build` writes the site to `dist/`.

`npm run dev` has no server for the statistics, so `/stats/` says they are not available. `npx wrangler dev` runs everything, with a database on your own computer.

## Deploy to Cloudflare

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
| `src/card/type.js` | Writes on the card, and draws the letters as shapes when a browser won't use the site's fonts |
| `src/card/render.js`, `gif.js`, `export.js` | Draw it, for the preview, the PNG and the GIF |
| `src/room.js`, `src/ui/` | The page itself, with the introduction, the menu and the spider |
| `src/pixels.js` | The palette of all the pixel art |
| `scripts/build-cursors.mjs` | Draws the mouse pointers in `src/ui/cursors` |
| `scripts/build-letters.py` | Makes those shapes, `src/data/letters.json`, from the fonts. Run it after changing a font |
| `src/core/systems.js` | Tells Linux, Windows and macOS apart |
| `scripts/build-logos.mjs` | Builds `src/data/logos.json` from fastfetch |

**How commands are counted.** Every program run counts once, so `cat x | grep y` is two commands. `sudo pacman` counts as `pacman` and adds one to the sudo count. A path outside the system folders counts as `./script`. "Command of the year" skips everyday commands such as `ls` and `cd`.

**Rarity** adds up your achievements. It does not compare you with other people. The statistics page does that.

**Several histories.** Load your WSL and PowerShell files one after another and they share a card. PowerShell saves no dates, so its commands join the year you picked unless you turn that off.

**Add a distro.** Add a line to `DISTROS` in `scripts/build-logos.mjs`, then run `npm run logos`. Add it to `DISTROS` in `src/core/share.js` too, so it can be counted in the statistics.

**Add a roast, a title or an achievement.** They are plain lists in `src/core/roasts.js`, `persona.js` and `awards.js`.
