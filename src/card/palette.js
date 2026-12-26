// Colours for the card. "distro" uses the logo's own colours, green and amber
// turn everything into a brightness of one phosphor, and the themes swap in the
// sixteen terminal colours of a well-known colour scheme.

const ANSI = {
  black: '#4b525c', red: '#ff5a54', green: '#4be37f', yellow: '#ffd257', blue: '#5c9dff', magenta: '#e27bff', cyan: '#3fdcff', white: '#e9eef2',
  lightBlack: '#8a94a3', lightRed: '#ff8f87', lightGreen: '#8dffb0', lightYellow: '#ffe597', lightBlue: '#9cc6ff', lightMagenta: '#f0b0ff', lightCyan: '#a0f0ff', lightWhite: '#ffffff',
};
ANSI.default = ANSI.white;
const NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];
const LEVEL = { black: 0.42, lightBlack: 0.6, blue: 0.74, red: 0.78, magenta: 0.8, green: 0.86, cyan: 0.88, yellow: 0.92 };

const PHOSPHORS = { green: '#3dff7c', amber: '#ffb02e' };

const theme = (name, bg, text, dim, colors, light) => {
  const [black, red, green, yellow, blue, magenta, cyan, white] = colors;
  const [lightBlack, lightRed, lightGreen, lightYellow, lightBlue, lightMagenta, lightCyan, lightWhite] = light;
  return { name, bg, text, dim, ansi: { black, red, green, yellow, blue, magenta, cyan, white, lightBlack, lightRed, lightGreen, lightYellow, lightBlue, lightMagenta, lightCyan, lightWhite, default: text } };
};
const THEMES = {
  catppuccin: theme('Catppuccin', '#1e1e2e', '#cdd6f4', '#7f849c', ['#585b70', '#f38ba8', '#a6e3a1', '#f9e2af', '#89b4fa', '#cba6f7', '#94e2d5', '#bac2de'], ['#7f849c', '#eba0ac', '#a6e3a1', '#fab387', '#b4befe', '#f5c2e7', '#89dceb', '#cdd6f4']),
  dracula: theme('Dracula', '#282a36', '#f8f8f2', '#7c89b8', ['#44475a', '#ff5555', '#50fa7b', '#f1fa8c', '#bd93f9', '#ff79c6', '#8be9fd', '#f8f8f2'], ['#6272a4', '#ff6e6e', '#69ff94', '#ffffa5', '#d6acff', '#ff92df', '#a4ffff', '#ffffff']),
  nord: theme('Nord', '#2e3440', '#e5e9f0', '#7b88a1', ['#4c566a', '#bf616a', '#a3be8c', '#ebcb8b', '#81a1c1', '#b48ead', '#88c0d0', '#e5e9f0'], ['#616e88', '#d08770', '#a3be8c', '#ebcb8b', '#81a1c1', '#b48ead', '#8fbcbb', '#eceff4']),
  gruvbox: theme('Gruvbox', '#282828', '#ebdbb2', '#928374', ['#504945', '#fb4934', '#b8bb26', '#fabd2f', '#83a598', '#d3869b', '#8ec07c', '#ebdbb2'], ['#928374', '#fb4934', '#b8bb26', '#fabd2f', '#83a598', '#d3869b', '#8ec07c', '#fbf1c7']),
};
/** Every colour choice, with its name. */
export const COLORS = { distro: 'System', green: 'Green', amber: 'Amber', ...Object.fromEntries(Object.entries(THEMES).map(([id, t]) => [id, t.name])) };
const DANGER = '#ff4356';

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const mix = (a, b, t) => {
  const [x, y] = [rgb(a), rgb(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
const luminance = (hex) => rgb(hex).map((v) => (v / 255 <= 0.04 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** The same colour as printing ink: darkened until it can be read on this paper. */
export function inkFor(hex, paper) {
  let ink = hex;
  for (let k = 0; k < 1 && contrast(ink, paper) < 4.6; k += 0.04) ink = mix(hex, '#0a0a10', k);
  return ink;
}

const pick = (ansi) => (c) => ansi[c] ?? c;

export function accentOf(logo, ansi = ANSI) {
  const resolve = pick(ansi);
  const color = resolve(logo.accent);
  return color === resolve('white') || color === resolve('default') ? resolve(logo.colors.find((c) => !['white', 'default'].includes(c)) ?? 'white') : color;
}

/**
 * @param {string} mode a key of COLORS
 * @param logos the logos on the card, in order
 * @param {{pentest?: boolean}} [options] the pentester edition turns the accents red
 */
export function makePalette(mode, logos, { pentest = false } = {}) {
  const phosphor = PHOSPHORS[mode];
  if (phosphor) {
    // 0 is off, 0.8 is the phosphor's own colour, 1 is almost white.
    const lit = (l) => (l <= 0.8 ? mix('#03100a', phosphor, l / 0.8) : mix(phosphor, '#ffffff', (l - 0.8) * 2.4));
    const steps = Array.from({ length: 8 }, (_, i) => lit(0.2 + i * 0.11));
    return {
      text: lit(0.8), bright: lit(1), dim: lit(0.5), accent: lit(0.93), second: lit(0.62),
      good: lit(0.93), warn: lit(0.8), bad: lit(1),
      screen: mix('#040605', phosphor, 0.05), bg: null,
      glows: [phosphor, mix(phosphor, mode === 'green' ? '#00b3a4' : '#ff5a1f', 0.6), mix(phosphor, '#ffffff', 0.3)],
      blocks: steps, brights: steps.map((c) => mix(c, '#ffffff', 0.25)), tiers: [0.5, 0.65, 0.8, 0.93, 1].map(lit),
      // The first logo is brightest, so merged logos can still be told apart.
      ink(s, k, seam, rank = s) {
        const levels = logos[s].colors.map((c) => LEVEL[c] ?? 0.95);
        return lit(seam ? 1 : (levels[k] / Math.max(...levels)) * [0.95, 0.56, 0.36][rank]);
      },
    };
  }
  const scheme = THEMES[mode];
  const ansi = scheme?.ansi ?? ANSI;
  const resolve = pick(ansi);
  const accents = [];
  const tint = logos.map((logo) => {
    // Two blue logos would melt into one, so later twins get paler.
    const own = accentOf(logo, ansi);
    const twins = accents.filter((a) => a === own).length;
    accents.push(own);
    return twins * 0.5;
  });
  const lead = pentest ? (scheme ? ansi.red : DANGER) : accents[0];
  const glows = pentest ? [lead, mix(lead, '#2a0a3a', 0.55), ansi.yellow]
    : [accents[0], accents[1] ?? mix(accents[0], scheme ? ansi.magenta : '#a05bff', 0.55), accents[2] ?? mix(accents.at(-1), '#ff4fa0', 0.5)];
  return {
    text: scheme?.text ?? mix(ANSI.white, lead, 0.12), bright: scheme ? ansi.lightWhite : '#ffffff', dim: scheme?.dim ?? mix('#6b7480', lead, 0.25),
    accent: lead, second: lead === ansi.yellow ? ansi.magenta : ansi.yellow,
    good: ansi.green, warn: ansi.yellow, bad: ansi.red,
    screen: scheme ? mix(scheme.bg, '#000000', 0.3) : mix('#05070b', lead, 0.045), bg: scheme?.bg ?? null,
    glows, accents,
    blocks: NAMES.map((n) => ansi[n]), brights: NAMES.map((n) => ansi[`light${n[0].toUpperCase()}${n.slice(1)}`]),
    tiers: [ansi.lightBlack, ansi.green, ansi.blue, ansi.magenta, ansi.yellow],
    ink: (s, k, seam) => (seam ? mix(accents[s], '#ffffff', 0.6) : mix(resolve(logos[s].colors[k]), '#ffffff', tint[s])),
  };
}
