# Cuts the two fonts down to the letters the page can need and packs them as woff2. The licences reserve the names, so the cut-down files get other ones.
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
for src,dst,name,chars in ((sys.argv[1],sys.argv[3]+'/plump.woff2','Plump','U+20-7E,U+A1-17F,U+2013-2026,U+20AC'),(sys.argv[2],sys.argv[3]+'/pencil.woff2','Pencil','U+20-7E,U+A1-17F,U+2013-2026,U+D7')):
    f=TTFont(src); o=subset.Options(); o.layout_features=['kern','liga']; o.flavor='woff2'; s=subset.Subsetter(o); s.populate(unicodes=subset.parse_unicodes(chars)); s.subset(f)
    for r in f['name'].names:
        if r.nameID in (1,3,4,6,16): r.string=name
    f.flavor='woff2'; f.save(dst); print(dst,len(f.getGlyphOrder()))
