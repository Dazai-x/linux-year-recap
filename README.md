# Linux Year Recap

Turns your shell history into a shareable card that looks like fastfetch on a CRT monitor, as an image or an animated GIF. Works with bash, zsh, fish, PowerShell and cmd, on Linux, WSL, Windows and macOS.

## Your history stays with you

- Your history is parsed in the browser tab. It is never uploaded, logged or stored.
- The page ships with a security policy (`connect-src 'none'`) that makes the browser refuse every background request the page tries to make. The only way out is a link you click. You can also go offline before you load your file.
- Only command names and times are kept. Arguments, paths and script names are dropped during parsing. IPs, hostnames and anything that looks like a typed password are never shown.
- No trackers, no cookies, no third-party scripts, no runtime dependencies.

`tests/privacy.test.js` checks these promises against the source.

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

`npm test` runs the tests and `npm run build` writes the site to `dist/`.

## Deploy to Cloudflare Pages

Connect the GitHub repository in the Cloudflare dashboard with build command `npm run build` and output directory `dist`. `public/_headers` sets the security headers.

## How it works

| Path | What it does |
| --- | --- |
| `src/core/shell.js` | Finds command names in shell code: quotes, pipes, sudo, heredocs, loops |
| `src/core/powershell.js` | The same for PowerShell and cmd |
| `src/core/parse.js` | Reads every history format, and pasted `history` or `Get-History` output |
| `src/core/stats.js`, `persona.js` | Totals, titles and roasts |
| `src/core/merge.js` | Merges logos: split, slices, glitch, fill |
| `src/card/scene.js` | Lays out the card as a list of things to draw |
| `src/card/frames.js` | The CRTs and terminal windows around it |
| `src/card/wear.js` | Optional cracks, dust and scuffs |
| `src/card/gif.js` | A small GIF encoder, so animations are made in the browser |
| `src/card/render.js` | Draws it all, for both the preview and the PNG |
| `src/room.js` | The four page backgrounds |
| `scripts/build-logos.mjs` | Builds `src/data/logos.json` from fastfetch |

**How commands are counted.** Every program run counts once, so `cat x | grep y` is two commands. `sudo pacman` counts as `pacman` and adds one to the sudo count. A path outside the system folders counts as `./script`. "Command of the year" skips everyday commands such as `ls` and `cd`.

**Several histories.** Load your WSL and PowerShell files one after another and they share a card. PowerShell saves no dates, so its commands join the year you picked unless you untick them.

**Add a distro.** Add a line to `DISTROS` in `scripts/build-logos.mjs`, then run `npm run logos`.

**Add a roast or a title.** They are plain lists in `src/core/persona.js`.

## Credits

Logos come from [fastfetch](https://github.com/fastfetch-cli/fastfetch) (MIT). Fonts are JetBrains Mono, VT323 and Archivo (OFL). Full texts are in `public/licenses.txt`.

Not affiliated with any distro or with Microsoft. Names and logos belong to their owners.

MIT licensed.
