"""Packs the brighter stars into ../js/stars.js. usage: python3 stars.py stars.6.json (from github.com/ofrohn/d3-celestial, BSD 3-clause; positions are Hipparcos)"""
import json, struct, base64, sys, os
F = json.load(open(sys.argv[1]))['features']; o = b''; n = 0
for f in sorted(F, key=lambda f: float(f['properties']['mag'])):
    ra, de = f['geometry']['coordinates']; m = float(f['properties']['mag'])
    if de < -31.5 or m > 5.3: continue
    try: bv = float(f['properties']['bv'])
    except ValueError: bv = .6
    o += struct.pack('<HhBB', int((ra % 360) / 360 * 65535), int(de / 90 * 32767), int((m + 2) * 34), max(0, min(255, int((bv + .4) * 100)))); n += 1
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../js/stars.js'), 'w').write(f"// Written by workshop/stars.py: {n} stars as right ascension, declination, magnitude and colour\nconst STARS = '{base64.b64encode(o).decode()}';\n"); print(n, len(o))
