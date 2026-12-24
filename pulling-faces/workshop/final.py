# Step 3, after choosing by eye (picks.json). final.py, in the same folder: fetches the 40 cm round every chosen head once more, as sharp as the page needs it (20 px to the cm), into final/<id>.jpg and faces-final.jsonl
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.argv = ['x']; exec(open(HERE + '/faces.py').read().split("if __name__")[0]); mpfit = fit
src = open(HERE + '/bake.py').read(); exec(src[src.index("V = np.array"):src.index("def picture")].replace('{WORK}', '.')); SIDE = 40; BIG = 800
import glob; O = {}
for f in glob.glob('faces-*.jsonl'):
    if 'final' in f: continue
    for l in open(f): o = json.loads(l); O[o['id']] = o
os.makedirs('final', exist_ok=True); done = {json.loads(l)['id'] for l in open('faces-final.jsonl')} if os.path.exists('faces-final.jsonl') else set()
def one(p):
    o = O[p['id']]; L = np.array(o['lm']); s, R, t = fit(L[:468] * [1, -1, -1]); t = t + s * R @ PIVOT; x0, y0, x1, y1 = o['box']; z = o['w'] / (x1 - x0)  # crop pixels to a pixel of the painting
    cx, cy, half = t[0] / z + x0, -t[1] / z + y0, s / z * SIDE / 2 * 1.03; cy += s / z; W, H = o['full']; a, b, c, d = max(0, int(cx - half)), max(0, int(cy - half)), min(W, int(cx + half)), min(H, int(cy + half))
    im = None; q = min(1, BIG * 1.03 / (2 * half))
    if s < BIG / SIDE * .97 and s / z > s * 1.05:
        if o['src'] in ('nga', 'aic'): im = img(f"{o['iiif']}/{a},{b},{c - a},{d - b}/{max(1, int((c - a) * q))},/0/default.jpg", o['src'])
        else:
            for w in ((W, 1920) if o['src'] == 'com' else (0,)):
                big = img(commons(o['file'], w) if o['src'] == 'com' else o['big'], o['src'])
                if big is not None: break
            if big is not None: k = big.shape[1] / W; im = big[int(b * k):int(d * k), int(a * k):int(c * k)]
    if im is None or min(im.shape[:2]) < 50:
        big = cv2.imread(f"crops/{o['id']}.jpg"); A, B, C_, D_ = [int(v) for v in ((a - x0) * z, (b - y0) * z, (c - x0) * z, (d - y0) * z)]; A, B = max(0, A), max(0, B); im = big[B:max(B + 1, D_), A:max(A + 1, C_)]; a, b = A / z + x0, B / z + y0; k = z
    else: k = im.shape[1] / (c - a)
    if k * 2 * half > BIG * 1.06: r = BIG * 1.03 / (k * 2 * half); im = cv2.resize(im, None, fx=r, fy=r, interpolation=cv2.INTER_AREA); k *= r
    cv2.imwrite(f"final/{o['id']}.jpg", im, [cv2.IMWRITE_JPEG_QUALITY, 95]); M = L / z * k; M[:, 0] += (x0 - a) * k; M[:, 1] += (y0 - b) * k
    return dict({x: o[x] for x in ('id', 'src', 'title', 'by', 'year') if x in o}, w=im.shape[1], h=im.shape[0], lm=np.round(M, 2).tolist())
picks = [p for p in json.load(open('picks.json')) if p['id'] not in done]
def safe(p):
    try: return one(p)
    except Exception as e: print(p['id'], repr(e)[:150], flush=True)
n = 0
with ThreadPoolExecutor(8) as ex, open('faces-final.jsonl', 'a') as F:
    for r in ex.map(safe, picks):
        n += 1
        if r: F.write(json.dumps(r, ensure_ascii=False) + '\n')
        if n % 100 == 0: print(n, flush=True)
print('done', n)
