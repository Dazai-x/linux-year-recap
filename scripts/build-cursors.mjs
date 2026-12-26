// Draws the pixel-art mouse pointers in src/ui/cursors. Run it after changing one:
//   node scripts/build-cursors.mjs
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { PALETTE } from '../src/pixels.js';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../src/ui/cursors');
const CURSORS = {
  arrow: [
    'kk..............', 'kwk.............', 'kwwk............', 'kwwwk...........', 'kwwwwk..........', 'kwwwwwk.........', 'kwwwwwwk........', 'kwwwwwwwk.......',
    'kwwwwwwwwk......', 'kwwwwwkkkk......', 'kwwkwwk.........', 'kwk.kwwk........', 'kk..kook........', '.....kook.......', '.....kkk........',
  ],
  hand: [
    '.....kk.........', '....kwwk........', '....kwwk........', '....kwwk........', '....kwwkkk......', '....kwwkwwkkk...', '....kwwkwwkwwkk.', '.kkkkwwkwwkwwkwk',
    '.kwwkwwwwwwwwkwk', '.kwwwwwwwwwwwwwk', '..kwwwwwwwwwwwwk', '...kwwwwwwwwwwwk', '...kwwwwwwwwwwk.', '....kwwwwwwwwwk.', '....koooooooook.', '....kkkkkkkkkkk.',
  ],
  text: [
    '....kkkkkkk.....', '....kwwkwwk.....', '....kkkwkkk.....', '......kwk.......', '......kwk.......', '......kwk.......', '......kwk.......', '......kwk.......',
    '......kwk.......', '......kwk.......', '......kwk.......', '......kwk.......', '......kwk.......', '....kkkwkkk.....', '....kwwkwwk.....', '....kkkkkkk.....',
  ],
  grab: [
    '................', '......kkkk......', '...kkkwwkwkk....', '..kwwkwwkwwkkk..', '..kwwkwwkwwkwwk.', '...kwwkwkwwkwwk.', '...kwwkwkwwkwwk.', '.kkkwwwwwwwwwwk.',
    'kwwkwwwwwwwwwwk.', 'kwwwwwwwwwwwwwk.', '.kwwwwwwwwwwwwk.', '..kwwwwwwwwwwk..', '...kwwwwwwwwwk..', '....kwwwwwwwk...', '....kooooooook..', '....kkkkkkkkkk..',
  ],
  grabbing: [
    '................', '................', '................', '................', '....kkkkkkk.....', '...kwwkwkwwkkk..', '...kwwkwkwwkwwk.', '...kwwwwwwwwwwk.',
    '..kkwwwwwwwwwwk.', '.kwwwwwwwwwwwwk.', '.kwwwwwwwwwwwwk.', '..kwwwwwwwwwwk..', '...kwwwwwwwwwk..', '....kwwwwwwwk...', '....kooooooook..', '....kkkkkkkkkk..',
  ],
  resize: [
    '................', '................', '................', '....kk....kk....', '...kwk....kwk...', '..kwwk....kwwk..', '.kwwwkkkkkkwwwk.', 'kwwwwwwwwwwwwwwk',
    '.kwwwkkkkkkwwwk.', '..kwwk....kwwk..', '...kwk....kwk...', '....kk....kk....', '................', '................', '................', '................',
  ],
};

function png(rows, scale) {
  const size = 16 * scale;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const c = rows[Math.floor(y / scale)]?.[Math.floor(x / scale)] ?? '.';
      if (c === '.') continue;
      const hex = PALETTE[c];
      raw.set([1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).concat(255), y * (size * 4 + 1) + 1 + x * 4);
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0);
  head.writeUInt32BE(size, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

await mkdir(OUT, { recursive: true });
for (const [name, rows] of Object.entries(CURSORS)) {
  await writeFile(join(OUT, `${name}.png`), png(rows, 2));
  await writeFile(join(OUT, `${name}@2x.png`), png(rows, 4));
}
