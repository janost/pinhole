# python3 workshop/earth.py <folder with the two Natural Earth files>: land mask and cities for the last tray.
# Natural Earth is in the public domain: ne_50m_land.geojson, ne_10m_populated_places_simple.geojson
import json, os, sys
from PIL import Image, ImageDraw
src, out = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models')
W, H, S = 1440, 720, 3
im = Image.new('L', (W * S, H * S), 0); d = ImageDraw.Draw(im)
px = lambda ring: [((x + 180) / 360 * W * S, (90 - y) / 180 * H * S) for x, y, *_ in ring]
for f in json.load(open(os.path.join(src, 'ne_50m_land.geojson')))['features']:
    g = f['geometry']
    for poly in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']):
        d.polygon(px(poly[0]), fill=255)
        for hole in poly[1:]: d.polygon(px(hole), fill=0)
im.resize((W, H), Image.LANCZOS).quantize(24).save(os.path.join(out, 'land.png'), optimize=True)
c = [(p['pop_max'], *f['geometry']['coordinates'][:2]) for f in json.load(open(os.path.join(src, 'ne_10m_populated_places_simple.geojson')))['features'] for p in [f['properties']] if p['pop_max'] and p['pop_max'] > 90000]
c.sort(reverse=True); c = c[:2600]
json.dump([[round(x, 1), round(y, 1), round((p / 1e6) ** .4, 2)] for p, x, y in c], open(os.path.join(out, 'cities.json'), 'w'), separators=(',', ':')); print(len(c), c[0], c[-1])
