"""NASA's star map to a list of the brightest stars and a soft picture of the Milky Way behind them. y is the celestial north pole, x is right ascension 0."""
import sys, numpy as np; sys.path.insert(0, 'shop')
from PIL import Image; Image.MAX_IMAGE_PIXELS = None
from scipy.ndimage import gaussian_filter, maximum_filter, minimum_filter, uniform_filter, median_filter
OUT = sys.argv[1]; im = np.asarray(Image.open('src/starmap_8k.jpg').convert('RGB'), np.float32) / 255; H, W = im.shape[:2]; g = im.mean(-1); lin = im ** 2.2; dec = (.5 - (np.arange(H) + .5) / H) * np.pi; cs = np.cos(dec)
base = np.asarray(Image.fromarray(minimum_filter(g[::2, ::2], 9)).resize((W, H), Image.BILINEAR)); s = np.maximum(g - base, 0); f = uniform_filter(lin.mean(-1) - np.minimum(base, g) ** 2.2, 7, mode='wrap') * 49 * cs[:, None]
smooth = gaussian_filter(s, 1.); wide = int(9); pk = (smooth == maximum_filter(smooth, (9, 13), mode='wrap')) & (s > .12) & (np.abs(dec)[:, None] < np.radians(84)); y, x = np.nonzero(pk); fl = f[y, x]; o = np.argsort(-fl)
keep, taken = [], np.zeros((H // 8 + 1, W // 8 + 1), bool)
for i in o:
    a, b = y[i] // 8, x[i] // 8
    if taken[a, b]: continue
    taken[a, b] = True; keep.append(i)
    if len(keep) == 5200: break
y, x, fl = y[keep], x[keep], fl[keep]; ra = -(x + .5 - W / 2) / W * 2 * np.pi; de = dec[y]; d = np.stack([np.cos(de) * np.cos(ra), np.sin(de), -np.cos(de) * np.sin(ra)], 1)
col = np.stack([uniform_filter(lin[..., c], 5, mode='wrap')[y, x] for c in range(3)], 1); col /= col.max(1, keepdims=True); mag = np.log2(fl / fl[-1]); print('stars', len(y), 'span', mag.max(), 'brightest at ra h', (np.degrees(ra[:6]) % 360 / 15).round(1), 'dec', np.degrees(de[:6]).round(1))
rec = np.zeros(len(y), dtype=[('d', '<i2', 3), ('m', '<u2'), ('c', 'u1', 4)]); rec['d'] = np.round(d * 32767); rec['m'] = np.round(mag / mag.max() * 65535); rec['c'][:, :3] = np.round(col * 255); rec.tofile(OUT + '/data/stars.bin')
from maps import cube, sheet
h2 = np.asarray(Image.fromarray((im * 255).astype(np.uint8)).resize((4096, 2048), Image.BOX), np.float32) / 255; lat = np.cos((.5 - (np.arange(2048) + .5) / 2048) * np.pi)
b = np.stack([median_filter(np.minimum(h2[..., c], .3), 9, mode='wrap') for c in range(3)], -1); b = np.stack([gaussian_filter(b[..., c], 2.4, mode='wrap') for c in range(3)], -1); grey = b.mean(-1, keepdims=True); b = grey * np.stack([gaussian_filter(b[..., c] - grey[..., 0], 34, mode='wrap') / gaussian_filter(grey[..., 0], 34, mode='wrap') * 1.3 + 1 for c in range(3)], -1)
# cube() wants x at 90 east and z at 0 east, counted eastwards; the sky is counted the other way round
F = []
from maps import face; from scipy.ndimage import map_coordinates
for i in range(6):
    q = face(i, 1024); r = np.arctan2(-q[..., 2], q[..., 0]); X = (.5 - r / 2 / np.pi) % 1 * b.shape[1] - .5; Y = (.5 - np.arcsin(q[..., 1]) / np.pi) * b.shape[0] - .5; F.append(np.stack([map_coordinates(b[..., c], [Y, X], order=1, mode='grid-wrap') for c in range(3)], -1))
print('milky way', b.max(), np.percentile(b, 50)); a = sheet([np.sqrt(np.maximum(f - .012, 0) / .16) for f in F], 0, 1); Image.fromarray(a).save(OUT + '/maps/sky.webp', quality=93, method=6); print(a.max(), a.mean())
Image.fromarray(a).save('work/sky.png')
