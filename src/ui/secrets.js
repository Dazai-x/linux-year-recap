// The warning about passwords and tokens in a loaded history. One line until
// you open it.
import { SHELLS } from '../card/scene.js';
import { removalSteps } from '../core/secrets.js';
import { $, copyText, fmt, make } from './dom.js';
import { icon } from './icons.js';

const place = ([[from, to], ...more]) => `${from === to ? 'line' : 'lines'} ${fmt(from)}${from === to ? '' : `-${fmt(to)}`}${more.length ? ` +${fmt(more.length)}` : ''}`;

function commandBox(code) {
  const copy = make('button', { type: 'button', textContent: 'Copy' });
  copy.addEventListener('click', () => copyText(copy, code));
  return make('div', { className: 'run' }, make('code', { textContent: code }), copy);
}

/** @param sources loaded histories, each with the `secrets` from parseHistory() */
export function drawSecrets(sources) {
  const hits = sources.filter((s) => s.secrets.length);
  const box = $('secrets');
  box.hidden = !hits.length;
  box.open = false;
  if (!hits.length) { box.replaceChildren(); return; }
  const count = hits.reduce((n, s) => n + s.secrets.length, 0);
  box.replaceChildren(
    make('summary', {}, icon('warning'), make('span', { textContent: `${fmt(count)} likely secret${count === 1 ? '' : 's'} found` })),
    make('div', { className: 'inside' },
      make('p', { className: 'hint', textContent: 'They are not on your card. They are still in the file on your computer.' }),
      ...hits.flatMap((source) => {
        const list = make('ul', { className: 'found' }, ...source.secrets.slice(0, 5).map((f) => make('li', { title: f.masked }, make('b', { textContent: f.kind }), make('span', { textContent: place(f.lines) }))));
        if (source.secrets.length > 5) list.append(make('li', {}, make('span', { textContent: `and ${fmt(source.secrets.length - 5)} more` })));
        const [first, ...steps] = removalSteps(source.shell, source.secrets.flatMap((f) => f.lines), source.exact);
        const act = steps.find((s) => s.code) ?? steps[0];
        const rest = steps.filter((s) => s !== act);
        return [
          list,
          make('p', { textContent: `Change these at the service they belong to first. Then remove them from your ${SHELLS[source.shell]} history:` }),
          act.code ? commandBox(act.code) : make('p', { className: 'hint', textContent: act.text }),
          make('details', {}, make('summary', { textContent: 'More steps' }), ...[first, ...(act.code ? [{ text: act.text }] : []), ...rest].flatMap(({ text, code }) => [make('p', { className: 'hint', textContent: text }), ...(code ? [commandBox(code)] : [])])),
        ];
      })),
  );
}
