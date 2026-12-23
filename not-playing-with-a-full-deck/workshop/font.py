# font.py GravitasOne.ttf ../fonts/pasteboard.woff
# Cuts Gravitas One (Sorkin Type, SIL Open Font License) down to the characters used here. The licence reserves the name, so the copy gets another.
import sys
from fontTools.ttLib import TTFont
from fontTools.subset import Subsetter, Options
src, out = sys.argv[1:3]
f = TTFont(src); o = Options(); o.layout_features = ['kern', 'liga']; o.hinting = False
s = Subsetter(o); s.populate(text=''.join(map(chr, range(32, 127))) + '‘’“”…–½é'); s.subset(f)
for n in list(f['name'].names):
    if n.nameID in (1, 3, 4, 6, 16): f['name'].setName('Pasteboard', n.nameID, n.platformID, n.platEncID, n.langID)
f.flavor = 'woff'; f.save(out)
