// The little windows: a picture in the title bar, and a button that rolls them up.
import { make } from './dom.js';
import { icon } from './icons.js';

export function dressWindow(section, picture, changed = () => {}) {
  const title = section.querySelector('h2');
  const fold = make('button', { type: 'button', className: 'fold', ariaExpanded: 'true', ariaLabel: `Roll up ${title.textContent}` });
  fold.addEventListener('click', () => {
    fold.ariaExpanded = String(!section.classList.toggle('folded'));
    changed();
  });
  title.replaceChildren(icon(picture), make('span', { textContent: title.textContent }));
  title.after(fold);
}
