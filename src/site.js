// The address printed on every card, in posts and in badges.
//
// Set VITE_SITE when building to choose it yourself, for example
// VITE_SITE=example.com. Without it, the card uses the address the site is
// opened at, so there is nothing to change after deploying.
const chosen = import.meta.env?.VITE_SITE ?? '';
const here = location.protocol === 'https:' && !/^(localhost|127\.|\[)/.test(location.hostname) ? location.host : '';

export const SITE = chosen || here;
export const SITE_URL = SITE && `https://${SITE}`;
