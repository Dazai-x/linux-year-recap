// Comparing two cards without a server. A card's numbers are packed into a
// short code that fits in the part of a link after #, which browsers never
// send anywhere. The other person's page unpacks it.
//
// A code comes from a stranger, so everything in it is checked and rebuilt
// piece by piece. Nothing from it is trusted to be text, a number or in range.
import { cleanTitle } from './persona.js';
import { commandName } from './shell.js';
import { windowsCommandName } from './powershell.js';

const VERSION = 1;

/** Exactly what a code holds. Show this to the person before they share it. */
export function summarize({ stats, user, period, title, systems }) {
  return {
    user, period, title, systems,
    total: stats.total,
    days: stats.time?.activeDays ?? 0,
    streak: stats.time?.streak ?? 0,
    sudo: stats.sudo ?? 0,
    distinct: stats.distinct,
    typos: stats.typos.reduce((n, t) => n + t.count, 0),
    best: stats.ofTheYear?.name ?? null,
    top: stats.top.map((c) => [c.name, c.count]),
  };
}

export function pack(card) {
  const list = [VERSION, card.user, card.period, card.title, card.systems.join('.'), card.total, card.days, card.streak, card.sudo, card.distinct, card.typos, card.best, card.top.flat()];
  const bytes = new TextEncoder().encode(JSON.stringify(list));
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

/**
 * @param {string} text a code, or a whole link with one in it
 * @param {(id: string) => boolean} isSystem
 * @returns the same shape as summarize(), or null when it is not a valid code
 */
export function unpack(text, isSystem) {
  try {
    const code = /(?:#vs[=-])?([\w-]{20,2000})\s*$/.exec(text.trim())?.[1];
    if (!code) return null;
    const bytes = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
    const list = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!Array.isArray(list) || list[0] !== VERSION || list.length !== 13) return null;
    const [, user, period, title, systems, total, days, streak, sudo, distinct, typos, best, top] = list;
    const number = (v, max) => (Number.isInteger(v) && v >= 0 ? Math.min(v, max) : 0);
    const name = (v) => (typeof v === 'string' && v.length < 40 && (commandName(v) === v || windowsCommandName(v) === v) ? v : null);
    const ids = String(systems).split('.').filter(isSystem).slice(0, 3);
    const count = number(total, 1e8);
    if (!count || !ids.length) return null;
    const pairs = Array.isArray(top) ? Array.from({ length: Math.min(5, top.length >> 1) }, (_, i) => [name(top[i * 2]), number(top[i * 2 + 1], count)]) : [];
    return {
      user: String(user).replace(/[^A-Za-z0-9._-]/g, '').slice(0, 20) || 'friend',
      period: period === 'recent' || period === 'all' ? period : Math.min(2100, Math.max(1990, number(period, 2100))),
      title: (typeof title === 'string' && cleanTitle(title)) || 'Certified Terminal Dweller',
      systems: ids,
      total: count,
      days: number(days, 40000), streak: number(streak, 40000), sudo: number(sudo, count), distinct: number(distinct, 100000), typos: number(typos, count),
      best: name(best),
      top: pairs.filter(([n]) => n),
    };
  } catch {
    return null;
  }
}
