# Step 1. Makes one list of candidate paintings from the open APIs of four museums (all CC0): lists.jsonl. The famous ones from elsewhere came from a Wikidata
# query for portraits by number of articles, with their public domain files on Wikimedia Commons, in the same form with src 'com'.
# nga_objects.csv and nga_images.csv are from github.com/NationalGalleryOfArt/opendata.
import csv, json, re, sys, time, requests
from concurrent.futures import ThreadPoolExecutor
S = requests.Session(); S.headers['User-Agent'] = 'portraits/1.0'; S.headers['AIC-User-Agent'] = 'portraits'
out = {}
def get(u, tries=4, **k):
    for n in range(tries):
        try:
            r = S.get(u, timeout=40, **k)
            if r.status_code == 200: return r.json()
            if r.status_code in (404, 400): return None
        except Exception as e: err = e
        time.sleep(1.5 * (n + 1))
def add(id, **k): out[id] = dict(id=id, **k)

def cma():
    for skip in range(0, 4100, 1000):
        d = get('https://openaccess-api.clevelandart.org/api/artworks/', params=dict(type='Painting', cc0=1, has_image=1, limit=1000, skip=skip, fields='id,title,creation_date,creation_date_latest,creators,culture,images,url,share_license_status'))
        for o in (d or {}).get('data', []):
            im = o['images'] or {}
            if not im.get('web') or o['share_license_status'] != 'CC0': continue
            big = im.get('print') or im['web']
            add(f"cma{o['id']}", src='cma', title=o['title'], by=(o['creators'][0]['description'] if o['creators'] else ''), culture=', '.join(o['culture'] or []), date=o['creation_date'], year=o['creation_date_latest'], small=im['web']['url'], big=big['url'], W=int(big['width'] or 0), H=int(big['height'] or 0), page=o['url'])
def aic():
    for y0, y1, page in [(a, b, p) for a, b in ((-1000, 1400), (1400, 1550), (1550, 1650), (1650, 1750), (1750, 1820), (1820, 1860), (1860, 1880), (1880, 1900), (1900, 1940)) for p in range(1, 11)]:
        d = get('https://api.artic.edu/api/v1/artworks/search?query[bool][must][0][term][is_public_domain]=true&query[bool][must][1][term][artwork_type_id]=1&query[bool][must][2][range][date_end][gte]=%d&query[bool][must][2][range][date_end][lt]=%d&limit=100&page=%d&fields=id,title,image_id,date_display,date_end,artist_title,artist_display,place_of_origin,thumbnail' % (y0, y1, page))
        if not d or not d.get('data'): continue
        for o in d['data']:
            if not o.get('image_id') or not o.get('thumbnail'): continue
            add(f"aic{o['id']}", src='aic', title=o['title'], by=o['artist_title'] or '', culture=o['place_of_origin'], date=o['date_display'], year=o['date_end'], iiif='https://www.artic.edu/iiif/2/' + o['image_id'], W=o['thumbnail']['width'], H=o['thumbnail']['height'], page=f"https://www.artic.edu/artworks/{o['id']}")
def nga():
    csv.field_size_limit(10**8); im = {}
    for r in csv.DictReader(open('nga_images.csv')):
        if r['openaccess'] == '1' and r['viewtype'] == 'primary': im[r['depictstmsobjectid']] = r
    for r in csv.DictReader(open('nga_objects.csv')):
        i = im.get(r['objectid'])
        if not i or r['classification'] != 'Painting' or r['isvirtual'] == '1': continue
        add('nga' + r['objectid'], src='nga', title=r['title'], by=r['attribution'], date=r['displaydate'], year=int(r['endyear'] or 0), iiif=i['iiifurl'], W=int(i['width']), H=int(i['height']), page=f"https://www.nga.gov/artworks/{r['objectid']}")
def met():  # met-ids.txt: object numbers of public domain paintings with a sitter in the title, one to a line, out of the museum's open access CSV
    for i in open('met-ids.txt').read().split():
        o = get(f'https://collectionapi.metmuseum.org/public/collection/v1/objects/{i}')
        if o and o.get('isPublicDomain') and o.get('primaryImage'): add(f'met{i}', src='met', title=o['title'], by=o['artistDisplayName'], culture=o['culture'], date=o['objectDate'], year=o['objectEndDate'], small=o['primaryImageSmall'], big=o['primaryImage'], page=o['objectURL'])
for f in (cma, aic, nga, met):
    n = len(out)
    try: f()
    except Exception as e: print(f.__name__, 'failed', repr(e))
    print(f.__name__, len(out) - n, flush=True)
    with open('lists.jsonl', 'w') as fh:
        for o in out.values(): fh.write(json.dumps(o, ensure_ascii=False) + '\n')
