"""Writes the outlines of the words on the title bar to js/title.js. Usage: title.py FiraSans-SemiBold.ttf"""
import sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

font = TTFont(sys.argv[1]); glyphs, names, scale = font.getGlyphSet(), font.getBestCmap(), 100 / font["head"].unitsPerEm
pen, x = SVGPathPen(glyphs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip(".")), 0
for letter in "Full of itself":
    glyph = glyphs[names[ord(letter)]]; glyph.draw(TransformPen(pen, (scale, 0, 0, -scale, x, 0))); x += glyph.width * scale + 1.2
Path(__file__).parent.parent.joinpath("js/title.js").write_text(
    f"// \u201cFull of itself\u201d in Fira Sans SemiBold, as outlines, 100 units to the em. Made by workshop/title.py.\nexport const WIDTH = {x:.0f};\nexport const TITLE = '{pen.getCommands()}';\n")
