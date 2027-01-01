// The figure in the Window chapter: a line drawing of whatever the card is
// shown in, with letters that match the settings under it.
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attributes, ...children) => {
  const node = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  node.append(...children);
  return node;
};
const line = (d, thin) => el('path', { d, class: thin ? 'thin' : 'line' });

/**
 * @param {SVGElement} svg
 * @param {{ratio: number, shape: string, crt: boolean, lights: boolean, fisheye: boolean, condition: string, effects: boolean}} o
 */
export function drawDiagram(svg, { ratio, shape, crt, lights, fisheye, condition, effects }) {
  const h = Math.min(168, 214 / ratio);
  const w = h * ratio;
  const [x, y] = [220 - w / 2, 22 + (168 - h) / 2];
  const parts = [];
  const mark = (letter, tx, ty, px, py) => parts.push(
    line(`M${tx} ${ty}L${px} ${py}`, true), el('circle', { cx: px, cy: py, r: 2.2, class: 'dot' }),
    el('circle', { cx: tx, cy: ty, r: 11, class: 'mark' }), el('text', { x: tx, y: ty + 4.6, class: 'letter' }, letter),
  );
  let [sx, sy, sw, sh] = [x + w * 0.1, y + h * 0.1, w * 0.8, h * 0.66];

  if (crt) {
    parts.push(el('rect', { x, y, width: w, height: h, rx: 7, class: 'line' }));
    parts.push(el('rect', { x: x + w * 0.055, y: y + h * 0.05, width: w * 0.89, height: h * 0.76, rx: 5, class: 'thin' }));
    const b = fisheye ? h * 0.035 : 0;
    parts.push(line(`M${sx + 4} ${sy + b}Q${sx + sw / 2} ${sy - b} ${sx + sw - 4} ${sy + b}Q${sx + sw + b * 1.4} ${sy + sh / 2} ${sx + sw - 4} ${sy + sh - b}Q${sx + sw / 2} ${sy + sh + b} ${sx + 4} ${sy + sh - b}Q${sx - b * 1.4} ${sy + sh / 2} ${sx + 4} ${sy + b}Z`));
    for (const [a, c] of [[0, 0], [1, 0], [0, 1], [1, 1]]) parts.push(line(`M${x + w * (0.055 + a * 0.89)} ${y + h * (0.05 + c * 0.76)}L${sx + a * sw + (a ? -4 : 4)} ${sy + c * sh + (c ? -b : b)}`, true));
    for (let i = 0; i < 6; i++) parts.push(line(`M${x + w * 0.44 + i * 5} ${y + h * 0.87}v${h * 0.06}`, true));
    parts.push(el('circle', { cx: x + w * 0.9, cy: y + h * 0.9, r: h * 0.035, class: 'line' }));
    if (condition !== 'none') parts.push(line(`M${x + 9} ${y + h - 9}l13 -4M${x + w * 0.2} ${y + h - 6}l17 -7M${x + w * 0.62} ${y + h - 8}l9 -5M${x + w - 6} ${y + 16}l-4 15`, true));
    if (condition === 'cracked') {
      const [cx, cy] = [sx + sw * 0.86, sy + sh * 0.76];
      parts.push(line([[-0.24, -0.72], [0.06, -0.7], [0.12, -0.3], [0.13, 0.12], [-0.1, 0.2], [-0.3, 0.05], [-0.22, -0.2]].map(([dx, dy]) => `M${cx} ${cy}l${dx * sw * 0.45} ${dy * sh * 0.5}l${dx * sw * 0.45} ${dy * sh * 0.4}`).join('')));
    }
  } else {
    [sx, sy, sw, sh] = [x, y + 20, w, h - 20];
    parts.push(el('rect', { x, y, width: w, height: h, rx: 4, class: 'line' }), line(`M${x} ${y + 20}h${w}`));
    if (lights) for (const i of [0, 1, 2]) parts.push(el('circle', { cx: x + 14 + i * 13, cy: y + 10, r: 4, class: 'line' }));
    else parts.push(line(`M${x + w - 44} ${y + 10}h8M${x + w - 28} ${y + 6}h8v8h-8zM${x + w - 12} ${y + 6}l8 8m0 -8l-8 8`));
  }
  // The text on the screen
  const [tx, ty] = [sx + sw * 0.09, sy + sh * 0.2];
  parts.push(line(`M${tx} ${ty}h${sw * 0.34}`, true), line(`M${tx + sw * 0.4} ${ty + sh * 0.16}h${sw * 0.38}`), line(`M${tx + sw * 0.4} ${ty + sh * 0.3}h${sw * 0.24}M${tx + sw * 0.4} ${ty + sh * 0.4}h${sw * 0.3}`, true));
  parts.push(line(`M${tx + sw * 0.15} ${ty + sh * 0.12}l${sw * 0.13} ${sh * 0.3}h${-sw * 0.26}z`, true));
  for (const [i, n] of [0.7, 0.42, 0.3].entries()) parts.push(el('rect', { x: tx, y: ty + sh * (0.5 + i * 0.1), width: sw * n, height: Math.max(2, sh * 0.05), class: i ? 'fill' : 'fill spot' }));
  if (effects) for (let i = 1; i < 14; i++) parts.push(el('path', { d: `M${sx + sw * 0.03} ${sy + (sh * i) / 14}h${sw * 0.94}`, class: 'scan' }));

  // Its size, the way drawings give it
  const below = y + h + 17;
  parts.push(line(`M${x} ${y + h + 7}v16M${x + w} ${y + h + 7}v16M${x} ${below}h${w}M${x} ${below}l6 -3v6zM${x + w} ${below}l-6 -3v6z`, true));
  parts.push(el('rect', { x: 220 - 17, y: below - 9, width: 34, height: 18, class: 'gap' }), el('text', { x: 220, y: below + 5, class: 'size' }, shape));

  const [L, R] = [Math.max(20, x - 48), Math.min(420, x + w + 48)];
  if (crt) {
    mark('A', L, y + h * 0.82, x + w * 0.05, y + h * 0.92);
    mark('B', L, y + h * 0.42, sx + 2, sy + sh * 0.5);
  }
  mark('C', R, below, x + w, below);
  mark('D', R, y + h * 0.62, tx + sw * 0.7, ty + sh * 0.525);
  mark('E', R, y + h * 0.3, tx + sw * 0.78, ty + sh * 0.16);
  mark('F', L, y + h * 0.05, sx + sw * 0.05, sy + sh * 0.14);
  svg.replaceChildren(...parts);
}
