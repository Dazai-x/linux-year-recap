// A README badge: one small SVG file, made here, with no badge service behind
// it. It uses system fonts, because an SVG in a README can't load its own.

const escape = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Rough widths for 11px Verdana, the font these badges have always used.
const WIDTH = { i: 3, l: 3, j: 4, t: 4.4, f: 4, r: 4.8, ' ': 3.9, '.': 4, ',': 4, "'": 3, m: 10.7, w: 9, M: 9.3, W: 10.9, _: 7 };
const measure = (s) => [...s].reduce((n, c) => n + (WIDTH[c] ?? (/[A-Z0-9]/.test(c) ? 7.3 : 6.7)), 0);

/** Black or white, whichever reads better on this colour. */
export function inkOn(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.25 ? '#101218' : '#ffffff';
}

/** @returns {string} the SVG source */
export function makeBadge({ label, value, color }) {
  const accent = /^#[0-9a-f]{6}$/i.test(color) ? color : '#3fdcff';
  const [a, b] = [Math.round(measure(label) + 34), Math.round(measure(value) + 18)];
  const w = a + b;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="24" viewBox="0 0 ${w} 24" role="img" aria-label="${escape(`${label}: ${value}`)}">
<title>${escape(`${label}: ${value}`)}</title>
<rect width="${w}" height="24" rx="4" fill="#15171f"/>
<path d="M${a} 0h${b - 4}a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4h-${b - 4}z" fill="${accent}"/>
<path d="M9 8l4 4-4 4M15 16h5" fill="none" stroke="${accent}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
<g font-family="Verdana,DejaVu Sans,Geneva,sans-serif" font-size="11">
<text x="26" y="16" fill="#fff">${escape(label)}</text>
<text x="${a + 9}" y="16" fill="${inkOn(accent)}" font-weight="bold" textLength="${b - 18}" lengthAdjust="spacingAndGlyphs">${escape(value)}</text>
</g>
</svg>
`;
}
