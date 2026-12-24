#!/bin/bash
# Makes img/ from the originals. Needs Python with OpenCV, NumPy and SciPy, and ImageMagick.
# Put the originals in src/ first, about 1000 to 2000 pixels wide:
#   monarch.jpg   Smithsonian Open Access, USNM EO400005-DSP, second picture
#   the others    Wikimedia Commons: 431 American Flamingo, David - Napoleon crossing the Alps - Malmaison2, Moon nearside LRO,
#                 NNC-US-1860-1C-Indian Head Cent (wreath & shield), Phoenix-Fabelwesen, Salmo salar, Semper Augustus Tulip 17th century
mkdir -p cut && python3 cut.py monarch moon cent tulip salmon flamingo phoenix napoleon || exit 1
pack() { magick "cut/$1.png" "${@:2}" -quality 86 -define webp:method=6 -define webp:alpha-quality=90 "../img/$1.webp"; }
for n in monarch flamingo napoleon moon tulip salmon; do pack $n; done
# coins and engraving are too busy for six flat inks
for n in heads tails; do pack $n -channel RGB -blur 0x2.2 -sigmoidal-contrast 5x38% +channel; done
pack phoenix -channel RGB -blur 0x1.3 +channel
