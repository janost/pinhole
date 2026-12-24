#!/bin/bash
# make.sh <empty directory>: makes everything in ../data from the two scans and the star catalogue. Needs python with numpy, scipy and Pillow.
set -e; HERE=$(cd "$(dirname "$0")" && pwd); cd "$1"; mkdir -p src
M=https://upload.wikimedia.org/wikipedia/commons
[ -s src/north.jpg ] || curl -fsSLo src/north.jpg "$M/c/c1/Hemelkaart_van_het_noordelijk_halfrond_Imagines_coeli_septentrionales_%28titel_op_object%29_Sterrenkaarten_%28serietitel%29%2C_RP-P-OB-1493.jpg"
[ -s src/south.jpg ] || curl -fsSLo src/south.jpg "$M/a/a5/Hemelkaart_van_het_zuidelijk_halfrond_Imagines_coeli_meridionales_%28titel_op_object%29_Sterrenkaarten_%28serietitel%29%2C_RP-P-OB-1494.jpg"
[ -s athyg.csv.gz ] || curl -fsSLo athyg.csv.gz https://codeberg.org/astronexus/hyg/media/branch/main/data/athyg_v3/hyglike_from_athyg_v32.csv.gz
for step in ink ring glyph clean digits reg tint atlas; do echo "== $step"; python3 -I "$HERE/$step.py"; done; python3 -I "$HERE/export.py" "$HERE/../data"
