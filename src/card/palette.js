// Colours for the card. Everything on screen is lit by the phosphor, so there
// are two modes: "distro" uses the logo's own colours, and green and amber
// turn every colour into a brightness of one hue.

const ANSI = {
  black: '#4b525c', red: '#ff5a54', green: '#4be37f', yellow: '#ffd257', blue: '#5c9dff', magenta: '#e27bff', cyan: '#3fdcff', white: '#e9eef2',
  lightBlack: '#8a94a3', lightRed: '#ff8f87', lightGreen: '#8dffb0', lightYellow: '#ffe597', lightBlue: '#9cc6ff', lightMagenta: '#f0b0ff', lightCyan: '#a0f0ff', lightWhite: '#ffffff',
};
ANSI.default = ANSI.white;
const NAMES = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'];
const LEVEL = { black: 0.42, lightBlack: 0.6, blue: 0.74, red: 0.78, magenta: 0.8, green: 0.86, cyan: 0.88, yellow: 0.92 };

export const PHOSPHORS = { distro: null, green: '#3dff7c', amber: '#ffb02e' };

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const mix = (a, b, t) => {
  const [x, y] = [rgb(a), rgb(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
const resolve = (c) => ANSI[c] ?? c;

export function accentOf(logo) {
  const color = resolve(logo.accent);
  return color === ANSI.white ? resolve(logo.colors.find((c) => resolve(c) !== ANSI.white) ?? 'white') : color;
}

/**
 * @param {'distro'|'green'|'amber'} phosphor
 * @param logos the logos on the card, in order
 */
export function makePalette(phosphor, logos) {
  const base = PHOSPHORS[phosphor];
  if (base) {
    // 0 is off, 0.8 is the phosphor's own colour, 1 is almost white.
    const lit = (l) => (l <= 0.8 ? mix('#03100a', base, l / 0.8) : mix(base, '#ffffff', (l - 0.8) * 2.4));
    return {
      text: lit(0.8), bright: lit(1), dim: lit(0.5), accent: lit(0.93),
      screen: mix('#040605', base, 0.05),
      glows: [base, mix(base, phosphor === 'green' ? '#00b3a4' : '#ff5a1f', 0.6), mix(base, '#ffffff', 0.3)],
      blocks: Array.from({ length: 8 }, (_, i) => lit(0.2 + i * 0.11)),
      // The first logo is brightest, so merged logos can still be told apart.
      ink(s, k, seam, rank = s) {
        const levels = logos[s].colors.map((c) => LEVEL[c] ?? 0.95);
        return lit(seam ? 1 : (levels[k] / Math.max(...levels)) * [0.95, 0.56, 0.36][rank]);
      },
    };
  }
  const accents = [];
  const tint = logos.map((logo) => {
    // Two blue logos would melt into one, so later twins get paler.
    const twins = accents.filter((a) => a === accentOf(logo)).length;
    accents.push(accentOf(logo));
    return twins * 0.5;
  });
  return {
    text: mix(ANSI.white, accents[0], 0.12), bright: '#ffffff', dim: mix('#6b7480', accents[0], 0.25), accent: accents[0],
    screen: mix('#05070b', accents[0], 0.045),
    glows: [accents[0], accents[1] ?? mix(accents[0], '#a05bff', 0.55), accents[2] ?? mix(accents.at(-1), '#ff4fa0', 0.5)],
    blocks: NAMES.map((n) => ANSI[n]),
    ink: (s, k, seam) => (seam ? mix(accents[s], '#ffffff', 0.6) : mix(resolve(logos[s].colors[k]), '#ffffff', tint[s])),
  };
}
