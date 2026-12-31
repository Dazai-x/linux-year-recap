"""Turns the card's fonts into plain shapes, for browsers that won't use a site's fonts.

Writes src/data/letters.json and letters-more.json (the shapes) and src/data/probe.js
(a few sizes, to tell whether the browser really uses a font). Run it after changing a font:
  pip install fonttools brotli && python scripts/build-letters.py
"""
import json
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

SRC = Path(__file__).resolve().parent.parent / 'src'
ASCII = range(33, 127)
LATIN = [*ASCII, *range(161, 256), *map(ord, '–—‘’“”•…')]
FACES = {  # name in src/card/type.js: file, weight, letters
    'vt323': ('vt323', None, LATIN),
    'regular': ('jetbrains-mono-Regular', None, LATIN),
    'bold': ('jetbrains-mono-Bold', None, LATIN),
    'light': ('jetbrains-mono-LightItalic', None, ASCII),
    'label': ('archivo', 600, ASCII),
    'heavy': ('archivo', 800, ASCII),
}
MORE = {  # fonts to choose, in a file of their own: most visitors never need it
    'ibm3270': ('ibm3270', None, LATIN),
    'departure': ('departure-mono', None, LATIN),
    'courier': ('courier-prime-Regular', None, LATIN),
    'courierBold': ('courier-prime-Bold', None, LATIN),
}
PROBE = 'Qgi@&3W'

letters, probe = {}, {}
for face, (file, weight, wanted) in {**FACES, **MORE}.items():
    font = TTFont(SRC / 'fonts' / f'{file}.woff2')
    if weight:
        font = instantiateVariableFont(font, {'wght': weight, 'wdth': 100})
    names, glyphs, em = font.getBestCmap(), font.getGlyphSet(), 1000 / font['head'].unitsPerEm

    def width(c):
        return round(glyphs[names[ord(c)]].width * em)

    probe[face] = []
    for c in PROBE:
        pen = BoundsPen(glyphs)
        glyphs[names[ord(c)]].draw(pen)
        probe[face].append([width(c), *(round(v * em) for v in pen.bounds)])
    shapes = {}
    for code in wanted:
        if code in names:
            pen = SVGPathPen(glyphs, ntos=lambda v: str(round(v)))
            glyphs[names[code]].draw(TransformPen(pen, (em, 0, 0, -em, 0, 0)))  # canvas counts down, fonts count up
            shapes[chr(code)] = [width(chr(code)), pen.getCommands()]
    letters[face] = {'space': width(' '), 'shapes': shapes}

for name, faces in {'letters': FACES, 'letters-more': MORE}.items():
    shapes = {face: letters[face] for face in faces if face in letters}
    (SRC / 'data' / f'{name}.json').write_text(json.dumps(shapes, ensure_ascii=False, separators=(',', ':')) + '\n')
(SRC / 'data' / 'probe.js').write_text(
    '// Made by scripts/build-letters.py. Width, left, bottom, right and top of each letter, in 1/1000 of the font size.\n'
    f'export const LETTERS = {json.dumps(PROBE)};\nexport const SIZES = {{\n'
    + ''.join(f'  {k}: {json.dumps(v)},\n' for k, v in probe.items()) + '};\n')
