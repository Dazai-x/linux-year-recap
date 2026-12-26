// Small helpers for building the page. Text always goes in as text, never as HTML.

export const $ = (id) => document.getElementById(id);
export const fmt = (n) => n.toLocaleString('en-US');
export const still = matchMedia('(prefers-reduced-motion: reduce)');

export function make(tag, props = {}, ...children) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
}

/** Radio buttons in a fieldset. `content(value)` adds a picture above the label. */
export function choices(id, list, pick, content = () => []) {
  for (const [value, label] of list) {
    const input = make('input', { type: 'radio', name: id, value });
    input.addEventListener('change', () => pick(value));
    $(id).append(make('label', {}, input, ...content(value), make('span', { textContent: label })));
  }
}
export const radio = (id, value) => $(id).querySelector(`[value="${value}"]`);
export const check = (id, value) => { radio(id, value).checked = true; };

export function options(select, list, value) {
  select.replaceChildren(...list.map(([v, label]) => make('option', { value: v, textContent: label })));
  select.value = value;
}

/** Copies text and says so on the button for a moment. */
export async function copyText(button, text) {
  const before = button.textContent;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Copying was blocked';
  }
  setTimeout(() => { button.textContent = before; }, 1600);
}

/** Offers a file through a link that is clicked once. */
export function saveFile(file) {
  const url = URL.createObjectURL(file);
  const link = make('a', { href: url, download: file.name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
