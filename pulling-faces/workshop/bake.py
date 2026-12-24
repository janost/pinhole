# Step 4. bake.py <work dir> <out dir> <picks.json>: turns the chosen faces into what the page loads.
# work dir has faces-final.jsonl (metadata, 478 face mesh points per face), final/<id>.jpg and canon.obj, MediaPipe's standard face. picks.json is a list of {id, voice, ...} in any order.
# With ids after that it only makes the big pictures of those.
#   out/heads.json   who they are and which way they were painted looking
#   out/heads.bin    int16: per head the 478 points as x, y, z in 1/1000 cm of a standard head, with its pivot at the origin (y up, z to the viewer)
#   out/small-N.avif sheets of 16 x 16 small pictures, out/<id>.avif the big ones. Both show the same 40 x 40 cm round the head.
import glob, json, os, sys
import numpy as np, cv2
from PIL import Image
WORK, OUT, PICKS = sys.argv[1:4]; ONLY = set(sys.argv[4:]); SMALL, BIG, SIDE, DOWN = 160, 800, 40.0, 1.0
os.makedirs(OUT, exist_ok=True); cv2.setNumThreads(2)
V = np.array([[float(x) for x in l.split()[1:4]] for l in open(f'{WORK}/canon.obj') if l.startswith('v ')])
PIVOT = np.array([0, -1.0, -3.0]); W = np.ones(468)
for i in range(468):  # the bones count, the lips and the jaw don't
    if V[i, 1] < -3: W[i] = .12
    if V[i, 1] > -3 and abs(V[i, 0]) < 5.5 and V[i, 1] < 5: W[i] = 1.6

def fit(P):
    """Scale, turn and place of the standard head that lies closest to these points."""
    w = W / W.sum(); a = (V * w[:, None]).sum(0); b = (P * w[:, None]).sum(0); H = ((V - a) * w[:, None]).T @ (P - b)
    U, S, Vt = np.linalg.svd(H); D = np.diag([1, 1, np.sign(np.linalg.det(Vt.T @ U.T))]); R = Vt.T @ D @ U.T
    s = np.trace(R @ H) / (w * ((V - a) ** 2).sum(1)).sum(); return s, R, b - s * R @ a

def paint_only(im):
    """1 where there is paint, 0 on the plain white, grey or black that a photographer has put a loose panel on: flat, and joined to the edge of the photograph."""
    h, w = im.shape[:2]; f = max(1, max(h, w) // 400); g = cv2.GaussianBlur(cv2.resize(im, (w // f, h // f), interpolation=cv2.INTER_AREA), (0, 0), 1.2); gray = cv2.cvtColor(g, cv2.COLOR_BGR2GRAY).astype(np.float32); sat = np.ptp(g.astype(np.float32), axis=2)
    busy = cv2.blur(cv2.absdiff(gray, cv2.blur(gray, (9, 9))), (5, 5)); flat = ((busy < 3) & (sat < 22) & ((gray > 168) | (gray < 9))).astype(np.uint8); m = cv2.copyMakeBorder(flat, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=1); _, lab = cv2.connectedComponents(m, connectivity=4); out = (lab == lab[0, 0])[1:-1, 1:-1]
    if out.mean() < .04: return np.ones((h, w), np.float32)
    out = cv2.dilate(out.astype(np.uint8), np.ones((17, 17), np.uint8)); return cv2.resize((1 - out).astype(np.float32), (w, h), interpolation=cv2.INTER_LINEAR)

def picture(im, x0, y0, k, n, plain):
    """The square that starts at x0, y0 (k picture pixels to one of ours). Outside the painting its edge goes on, more and more blurred."""
    M = np.float32([[1 / k, 0, -x0 / k], [0, 1 / k, -y0 / k]]); h, w = im.shape[:2]
    if k > 1.05: im = cv2.GaussianBlur(im, (0, 0), .42 * k)
    out = cv2.warpAffine(im, M, (n, n), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    X, Y = np.meshgrid((np.arange(n) + .5) * k + x0, (np.arange(n) + .5) * k + y0); off = np.maximum(np.maximum(-X, X - w), np.maximum(-Y, Y - h)) / k / n
    inside = ((X > 0) & (X < w) & (Y > 0) & (Y < h)).astype(np.float32)
    if plain: inside *= cv2.warpAffine(paint_only(im), M, (n, n), flags=cv2.INTER_LINEAR)
    if inside.min() > .5: return out.clip(0, 255)
    if plain: off = cv2.distanceTransform((inside < .5).astype(np.uint8), cv2.DIST_L2, 5) / n
    soft = cv2.GaussianBlur(cv2.erode(inside, np.ones((3, 3), np.uint8)), (0, 0), 1.5)[..., None]; inside = (inside > .98).astype(np.float32)[..., None]; fill = out.copy()
    for s, a in ((.012, 0), (.03, .012), (.07, .05), (.14, .12)):  # what is there, spread outwards
        q = cv2.resize(np.dstack([out * inside, inside]), (n // 4, n // 4), interpolation=cv2.INTER_AREA); q = cv2.GaussianBlur(q, (0, 0), s * n / 4, borderType=cv2.BORDER_CONSTANT); q = cv2.resize(q, (n, n), interpolation=cv2.INTER_LINEAR)
        b = q[..., :3] / np.maximum(q[..., 3:], 1e-5); m = np.clip((off - a) / (.01 + a * .7), 0, 1)[..., None] * (q[..., 3:] > 1e-4); fill = fill * (1 - m) + b * m
    return (fill + (out - fill) * soft).clip(0, 255)

def main():
    faces = {}
    for f in glob.glob(f'{WORK}/faces-final.jsonl'):
        for l in open(f): o = json.loads(l); faces[o['id']] = o
    picks = [p for p in json.load(open(PICKS)) if p['id'] in faces]; heads, points, sheet = [], [], None
    for n, p in enumerate(picks):
        if ONLY and p['id'] not in ONLY: continue
        o = dict(faces[p['id']], **p); im = cv2.imread(f"{WORK}/final/{o['id']}.jpg"); L = np.array(o['lm']); P = L * [1, -1, -1]
        s, R, t = fit(P[:468]); t = t + s * R @ PIVOT; N = (P - t) / s; points.append(np.round(N * 1000).clip(-32767, 32767).astype('<i2'))
        k = s * SIDE / BIG; x0, y0 = t[0] - s * SIDE / 2, -t[1] - s * (SIDE / 2 - DOWN); big = picture(im, x0, y0, k, BIG, (o.get('year') or 1700) < 1450 or o['id'] in PLAIN)
        nose = R @ [0, 0, 1]; up = R @ [0, 1, 0]
        def colour(ids, q=50): c = N[ids]; u = ((c[:, 0] / SIDE + .5) * BIG).astype(int).clip(0, BIG - 1); v = ((.5 - (c[:, 1] + DOWN) / SIDE) * BIG).astype(int).clip(0, BIG - 1); a = big[v, u]; return a[np.argsort(a.sum(1))[int(len(a) * q / 100)]][::-1]
        skin = colour(np.r_[50, 280, 101, 330, 36, 266, 9, 151, 195, 5, 205, 425]); lum = skin @ [.3, .59, .11] / 255
        g = np.clip(np.log(np.clip(lum, .36, .7)) / np.log(max(lum, .02)), .62, 1.25); big = 255 * (big / 255) ** g; skin = 255 * (skin / 255) ** g
        Image.fromarray(big[..., ::-1].round().astype(np.uint8)).save(f"{OUT}/{o['id']}.avif", quality=52, speed=5)
        if ONLY: continue
        if n % 256 == 0: sheet = np.zeros((SMALL * 16, SMALL * 16, 3), np.uint8)
        q = n % 256; y, x = q // 16 * SMALL, q % 16 * SMALL; sheet[y:y + SMALL, x:x + SMALL] = cv2.resize(big, (SMALL, SMALL), interpolation=cv2.INTER_AREA).round().astype(np.uint8)
        if q == 255 or n == len(picks) - 1: Image.fromarray(sheet[..., ::-1]).save(f'{OUT}/small-{n // 256}.avif', quality=58, speed=3)
        lips = -big_dark(big, N) ; heads.append(dict(id=o['id'], title=o['title'], by=o['by'], when=o.get('when') or str(o.get('date') or o.get('year') or ''), year=o.get('year'), at=o.get('at') or '', page=o.get('page', ''), voice=o.get('voice', 'm'), turn=[round(float(x), 4) for x in R.flatten()], skin=[int(c) for c in skin], dark=[int(c) for c in lips]))
    if ONLY: return
    np.array(points).tofile(f'{OUT}/heads.bin'); json.dump(heads, open(f'{OUT}/heads.json', 'w'), ensure_ascii=False, separators=(',', ':')); print(len(heads))

PLAIN = set()
def big_dark(big, N):
    a = big[BIG // 5:BIG * 4 // 5, BIG // 5:BIG * 4 // 5].reshape(-1, 3)[::37]; i = np.argsort(a.sum(1))[len(a) // 25]; return -a[i][::-1]
main()
