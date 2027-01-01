# Privacy

## Your history

- Your history is parsed in the browser tab. It is never uploaded, logged or stored.
- The page that reads it ships with a security policy (`connect-src 'none'`) that makes the browser refuse every upload, socket and form, and every request to another site. The page can only load its own files. The only way out is a link you click. You can also go offline before you load your file.
- Only command names and times are kept. Arguments, paths and script names are dropped during parsing. IPs, hostnames and anything that looks like a typed password are never shown.
- A scanner looks for passwords and tokens in the file and shows you how to remove them. It reports the kind and the line. The value itself never leaves the parser.
- No trackers, no cookies, no third-party scripts, no runtime dependencies.

`tests/privacy.test.js` and `tests/secrets.test.js` check these promises.

## Sharing numbers, if you want to

The statistics page at `/stats/` shows what everyone's terminals look like together. You can compare your year with it without sending anything, and add your numbers if you like.

- Nothing is sent until you tick a box and press Send. The page shows the exact text first.
- That text holds your distros (every macOS version counts as just "macOS"), your shells, a rounded total, and rounded counts for a [fixed list of 51 commands](../src/core/share.js). No name, arguments, paths or dates.
- The server adds the numbers to totals and keeps no copy, so nothing in the database is about one person. That also means a recap can't be taken back.
- The public page starts at 10 recaps, hides groups smaller than 5, and changes only after 5 more recaps. Nobody can compare two versions to find one person's numbers.
- Cloudflare hosts the site and sees visitors' addresses, like every host. To stop floods, the server remembers the address of a sender for an hour, in memory only. Addresses are never written to a database, and the Worker's logs are off.
- The statistics page can talk to its own site only, and never sees your history.
