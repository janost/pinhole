#!/bin/sh
# Rubik, cut down to the letters used here. Usage: font.sh Rubik[wght].ttf
python3 -m fontTools.subset "$1" --text="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:;!?'’‘“”–-°/×()&" --flavor=woff --layout-features='kern,liga,tnum' --output-file="$(dirname "$0")/../fonts/rubik.woff"
