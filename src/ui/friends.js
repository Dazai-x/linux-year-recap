// Comparing cards with a friend, and the README badge.
import { makeBadge } from '../core/badge.js';
import { pack, summarize, unpack } from '../core/friend.js';
import { $, copyText, fmt, make, options, saveFile } from './dom.js';

/**
 * @param app { state, update, isSystem, nameOf(id), current(): {stats, title, awards, period, accent} }
 */
export function initFriends(app) {
  const { state } = app;
  let code = '';
  let badge = { file: null, url: '' };

  const mine = () => {
    const { stats, title, period } = app.current();
    return summarize({ stats, user: state.user || 'user', period, title, systems: state.systems });
  };
  const describe = (c) => `${c.user}, ${fmt(c.total)} commands${typeof c.period === 'number' ? ` in ${c.period}` : ''}`;

  function setFriend(card) {
    state.friend = card;
    state.page = card ? 'versus' : state.page === 'versus' ? 'overview' : state.page;
    app.update({ replay: true });
  }

  /** Reads a link or a code. Returns false when it is neither. */
  function accept(text) {
    const card = unpack(text, app.isSystem);
    if (card) setFriend(card);
    return Boolean(card);
  }

  $('friendCode').addEventListener('input', (e) => {
    const text = e.target.value.trim();
    if (!text) { $('friendStatus').textContent = ''; return; }
    if (accept(text)) {
      e.target.value = '';
      $('friendStatus').textContent = '';
    } else {
      $('friendStatus').textContent = 'That is not a card link. Ask your friend to press "Copy my link" and send you what it copies.';
    }
  });
  $('unfriend').addEventListener('click', () => setFriend(null));
  $('copyLink').addEventListener('click', () => copyText($('copyLink'), `${location.origin === 'null' ? '' : location.origin + location.pathname}#vs=${code}`));

  const badges = {
    title: () => app.current().title,
    commands: () => `${fmt(app.current().stats.total)} commands`,
    best: () => app.current().stats.ofTheYear?.name ?? 'none',
    rank: () => app.current().awards.rank,
  };
  const label = () => {
    const { period } = app.current();
    return `linux recap${typeof period === 'number' ? ` ${period}` : ''}`;
  };
  options($('badgeKind'), [['title', 'Title'], ['commands', 'Commands'], ['best', 'Command of the year'], ['rank', 'Rarity']], 'title');
  $('badgeKind').addEventListener('change', draw);
  $('badgeSave').addEventListener('click', () => saveFile(badge.file));
  $('badgeCopy').addEventListener('click', () => copyText($('badgeCopy'), `[![${label()}: ${badges[$('badgeKind').value]()}](linux-recap.svg)](${/^https:/.test(location.href) && !/localhost/.test(location.host) ? location.origin : 'https://github.com/Dazai-x/linux-year-recap'})`));

  function draw() {
    const card = mine();
    code = pack(card);
    const rows = [
      ['Username', card.user], ['Period', card.period], ['Title', card.title], ['Systems', card.systems.map(app.nameOf).join(', ')],
      ['Commands', fmt(card.total)], ['Active days', card.days], ['Longest streak', card.streak], ['Sudo', fmt(card.sudo)], ['Different commands', card.distinct], ['Typos', card.typos],
      ['Command of the year', card.best ?? 'none'], ['Most used', card.top.map(([n, c]) => `${n} ${fmt(c)}`).join(', ')],
    ];
    $('linkData').replaceChildren(...rows.flatMap(([k, v]) => [make('dt', { textContent: k }), make('dd', { textContent: String(v) })]));
    const { friend } = state;
    $('friendNow').hidden = !friend;
    $('friendName').textContent = friend ? describe(friend) : '';

    const svg = makeBadge({ label: label(), value: badges[$('badgeKind').value](), color: app.current().accent });
    URL.revokeObjectURL(badge.url);
    const file = new File([svg], 'linux-recap.svg', { type: 'image/svg+xml' });
    badge = { file, url: URL.createObjectURL(file) };
    $('badge').src = badge.url;
  }

  return { draw, accept, mine };
}
