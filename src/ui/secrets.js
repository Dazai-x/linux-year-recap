// The warning about passwords and tokens in a loaded history.
import { SHELLS } from '../card/scene.js';
import { removalSteps } from '../core/secrets.js';
import { $, copyText, fmt, make } from './dom.js';

function place(lines) {
  const [from, to] = lines[0];
  const first = from === to ? `line ${fmt(from)}` : `lines ${fmt(from)} to ${fmt(to)}`;
  return lines.length > 1 ? `${first} and ${fmt(lines.length - 1)} more place${lines.length > 2 ? 's' : ''}` : first;
}

/** @param sources loaded histories, each with the `secrets` from parseHistory() */
export function drawSecrets(sources) {
  const hits = sources.filter((s) => s.secrets.length);
  const box = $('secrets');
  box.hidden = !hits.length;
  if (!hits.length) { box.replaceChildren(); return; }
  const count = hits.reduce((n, s) => n + s.secrets.length, 0);
  const sure = hits.reduce((n, s) => n + s.secrets.filter((f) => f.sure).length, 0);
  box.replaceChildren(
    make('h3', { textContent: `${fmt(count)} ${sure ? 'likely' : 'possible'} secret${count === 1 ? '' : 's'} in your history` }),
    make('p', { className: 'hint', textContent: 'None of this is on your card, and the values are already gone from this page. They are still in the file on your computer, where any program you run can read them.' }),
    ...hits.flatMap((source) => {
      const list = make('ul', { className: 'found' }, ...source.secrets.slice(0, 12).map((f) => make('li', {},
        make('b', { textContent: f.kind }),
        make('code', { textContent: f.masked }),
        make('span', { textContent: `${SHELLS[source.shell]}, ${place(f.lines)}${f.command ? `, in ${f.command}` : ''}` }))));
      if (source.secrets.length > 12) list.append(make('li', { textContent: `And ${fmt(source.secrets.length - 12)} more. The command below removes them all.` }));
      const steps = removalSteps(source.shell, source.secrets.flatMap((f) => f.lines), source.exact).map(({ text, code }) => {
        const step = make('li', {}, make('p', { textContent: text }));
        if (code) {
          const copy = make('button', { type: 'button', textContent: 'Copy' });
          copy.addEventListener('click', () => copyText(copy, code));
          step.append(make('pre', { textContent: code }), copy);
        }
        return step;
      });
      return [list, make('details', {}, make('summary', { textContent: `How to remove them from ${SHELLS[source.shell]}` }), make('ol', {}, ...steps))];
    }),
  );
}
