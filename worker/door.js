// Lets ten requests an hour through from one address. There is one door for the
// whole site, so the count is exact.
//
// Addresses are only ever in this object's memory. They are not written to
// storage, a log or the database, and they are gone after an hour. The object can
// restart, for example when the site is updated. The count then starts again.
export const AN_HOUR = 10;
const HOUR = 36e5;
const MINUTE = 6e4;

export class Door {
  #seen = new Map(); // address -> when it was let through in the last hour

  async fetch(request) {
    const who = await request.text();
    const now = Date.now();
    if (!this.#seen.size) setTimeout(() => this.#forget(), MINUTE);
    const times = (this.#seen.get(who) ?? []).filter((t) => now - t < HOUR);
    const open = times.length < AN_HOUR;
    if (open) times.push(now);
    this.#seen.set(who, times);
    return new Response(null, { status: open ? 204 : 429 });
  }

  /**
   * Runs every minute while there is something to forget. Cloudflare clears an
   * idle object's memory after ten seconds, but not while a timer is waiting. So
   * this also stops people from starting over by waiting a moment.
   */
  #forget() {
    const now = Date.now();
    for (const [who, times] of this.#seen) if (now - times.at(-1) >= HOUR) this.#seen.delete(who);
    if (this.#seen.size) setTimeout(() => this.#forget(), MINUTE);
  }
}
