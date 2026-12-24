# Sorts the cut-out photographs, throws away the ones that didn't cut cleanly, and packs the rest.
# Usage: things.py <chosen.json> <folder with cut-outs> <output folder> [how many]
# Makes things.webp (every thing at 64 px, 64 to a row), big/<n>.webp (224 px), things.bin (16 patches of colour each, for finding a place) and things.json.
import sys, os, json, re, csv, numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd
cand, cuts, out = sys.argv[1:4]; WANT = int(sys.argv[4]) if len(sys.argv) > 4 else 1408
meta = {str(x['id']): x for x in json.load(open(cand))}; os.makedirs(out + '/big', exist_ok=True)
here = os.path.dirname(os.path.abspath(__file__)); words = lambda f: set(re.sub(r'#.*', '', open(f'{here}/{f}').read()).split()) if os.path.exists(f'{here}/{f}') else set()
BEST = [w for w in re.sub(r'#.*', '', open(here + '/best.txt').read()).split()] if os.path.exists(here + '/best.txt') else []
SKIP, FIRST = words('skip.txt'), words('first.txt') | set(BEST) # by hand: what was cut badly, and what may fall while the view is still close by

def year(v): return f'{-v} BC' if v < 0 else f'AD {v}' if v < 1000 else str(v)
def when(x):
    a, b = x.get('creation_date_earliest'), x.get('creation_date_latest'); s = re.sub(r'\s*\b(CE|AD)\b', '', (x.get('creation_date') or '').replace('BCE', 'BC')).strip(); s = re.split(r'[;(]', s)[0].strip()
    return s if len(s) < 34 else (year(a) if a == b else f'{year(a)}–{year(b)}') if a is not None and b is not None else s[:34]
def where(x):
    c = (x.get('culture') or [''])[0]; p = [v.strip() for v in re.split(r'[,(;]', c)]; c = p[2] if p[0] == 'Africa' and len(p) > 2 else p[0]; return c if c.lower() not in ('', 'unknown') else ''
def kind(x): # what it is made of, for the noise it makes
    t = ((x.get('technique') or '') + ' ' + x['type']).lower()
    for k, words in enumerate((('gold', 'silver', 'coin'), ('bronze', 'brass', 'copper', 'iron', 'steel', 'metal', 'pewter', 'tin'), ('glass', 'crystal'), ('porcelain', 'faience', 'earthenware', 'stoneware', 'ceramic', 'terracotta', 'pottery', 'clay'), ('jade', 'marble', 'stone', 'steatite', 'granite', 'schist', 'agate', 'nephrite', 'alabaster', 'basalt'), ('wood', 'ivory', 'bone', 'lacquer', 'bamboo', 'oak', 'walnut', 'horn'), ('silk', 'cotton', 'leather', 'wool', 'linen', 'basket', 'fiber', 'textile', 'paper'))):
        if any(w in t for w in words): return k
    return 4

items = []; why = {}
def no(r): why[r] = why.get(r, 0) + 1
for f in sorted(os.listdir(cuts)):
    i = f[:-4]
    if i not in meta: continue
    im = cv2.imread(f'{cuts}/{f}', cv2.IMREAD_UNCHANGED)
    if im is None: continue
    al = im[..., 3].astype(np.float32) / 255; h, w = al.shape; solid = al > .5; total = solid.sum()
    if total < h * w * .015: no('tiny'); continue
    if ((al > .12) & (al < .88)).sum() > total * .16 + 300: no('blurry'); continue
    lab, n = nd.label(nd.binary_closing(solid, iterations=3)); sizes = nd.sum(solid, lab, range(1, n + 1)); parts = [k + 1 for k in np.argsort(-sizes) if sizes[k] > max(sizes) * .3][:3]
    for p, k in enumerate(parts):
        key = f'{i}.{p}'
        if key in SKIP or i in SKIP: no('by hand'); continue
        m = nd.binary_dilation(lab == k, iterations=4); a = al * m; ys, xs = np.where(a > .3); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; bw, bh = x1 - x0, y1 - y0
        rim = (a[0] > .5).sum() + (a[-1] > .5).sum() + (a[:, 0] > .5).sum() + (a[:, -1] > .5).sum()
        if rim > (bw + bh) * .1: no('cropped'); continue
        if max(bw, bh) < 70: no('small'); continue
        if not .36 < bw / bh < 2.8: no('long'); continue
        area = (a[y0:y1, x0:x1]).sum(); full = area / (bw * bh)
        if full < .34: no('thin'); continue
        c = im[y0:y1, x0:x1, 2::-1].astype(np.float32) / 255; A = a[y0:y1, x0:x1, None]
        # pull the colour of the object out over its soft edge, so none of the studio backdrop comes along
        core = (A[..., 0] > .95).astype(np.float32)[..., None]; num, den = cv2.GaussianBlur(c * core, (0, 0), 3), cv2.GaussianBlur(core, (0, 0), 3)[..., None] if core.ndim == 2 else cv2.GaussianBlur(core[..., 0], (0, 0), 3)[..., None]
        c = np.where((A < .95) & (den > 1e-3), num / np.maximum(den, 1e-3), c); rgba = np.dstack([c * A, A]); s = max(bw, bh)
        sq = np.zeros((s, s, 4), np.float32); sq[(s - bh) // 2:(s - bh) // 2 + bh, (s - bw) // 2:(s - bw) // 2 + bw] = rgba
        mean = sq[..., :3].sum((0, 1)) / A.sum(); L = cv2.cvtColor(np.float32(mean)[None, None], cv2.COLOR_RGB2LAB)[0, 0]
        detail = (cv2.cvtColor(np.float32(c), cv2.COLOR_RGB2LAB)[..., 0] * A[..., 0]); items.append(dict(id=key, sq=cv2.resize(sq, (224, 224), interpolation=cv2.INTER_AREA if s > 224 else cv2.INTER_CUBIC), lab=L, full=area / (s * s), x=meta[i], size=s, spread=float(np.std(detail[A[..., 0] > .9]))))
print(len(items), 'clean', why)

# Keep the ones whose colour is rare first: walk through and always take the thing that is furthest from what has been taken.
labs = np.array([t['lab'] for t in items]) * [1, 1.5, 1.5]; bonus = np.array([min(t['size'], 300) / 300 * 3 + min(t['spread'], 20) / 8 + t['full'] * 2 for t in items]); near = np.full(len(items), 30.); order = []
rng = np.random.default_rng(3); jitter = rng.random(len(items)) * 3 + np.array([200. * (t['id'] in FIRST) for t in items])
for _ in range(min(WANT, len(items))):
    k = int(np.argmax(np.where(near < 0, -99, np.minimum(near, 26) + bonus + jitter))); order.append(k); d = np.sqrt(((labs - labs[k]) ** 2).sum(1)); near = np.where(near < 0, near, np.minimum(near, d)); near[k] = -1
items = [items[k] for k in order]; items.sort(key=lambda t: t['id'])

rows = -(-len(items) // 64); atlas = np.zeros((rows * 64, 4096, 4), np.float32); patches = np.zeros((len(items), 64), np.uint8); info = []; listed = [['number', 'accession number', 'id', 'title', 'place', 'date']]
def save(a, p, q): al = a[..., 3:]; Image.fromarray((np.clip(np.dstack([np.where(al > .004, a[..., :3] / np.maximum(al, .004), 0), al]), 0, 1) * 255 + .5).astype(np.uint8)).save(p, quality=q, method=6, alpha_quality=92)
for n, t in enumerate(items):
    s = t['sq']; x, y = n % 64 * 64, n // 64 * 64; atlas[y + 4:y + 60, x + 4:x + 60] = cv2.resize(s, (56, 56), interpolation=cv2.INTER_AREA); cell = np.zeros((64, 64, 4), np.float32); cell[4:60, 4:60] = atlas[y + 4:y + 60, x + 4:x + 60]
    patches[n] = np.clip(cv2.resize(cell, (4, 4), interpolation=cv2.INTER_AREA), 0, 1).reshape(-1) * 255; save(s, f'{out}/big/{n}.webp', 80); x = t['x']
    # title, place, date, first year, kind of material, how much of its square it fills, and whether it may fall early (1), first (2) or first of all (3)
    title = re.sub(r'\s+', ' ', x['title']).strip(); title = title if len(title) < 64 else title[:60].rsplit(' ', 1)[0] + '…'; info.append([title, where(x), when(x), x.get('creation_date_earliest') or 0, kind(x), round(float(t['full']), 3), 3 if t['id'] == (BEST + [''])[0] else 2 if t['id'] in BEST else int(t['id'] in FIRST)]); listed.append([n, x['accession_number'], t['id'], title, where(x), when(x)])
save(atlas, out + '/things.webp', 84); open(out + '/things.bin', 'wb').write(patches.tobytes()); json.dump(info, open(out + '/things.json', 'w'), ensure_ascii=False, separators=(',', ':'))
csv.writer(open(out + '/things.csv', 'w', newline='')).writerows(listed)
print(len(items), 'packed', rows, 'rows', sum(os.path.getsize(f'{out}/big/{n}.webp') for n in range(len(items))) >> 10, 'KB big', os.path.getsize(out + '/things.webp') >> 10, 'KB atlas')
