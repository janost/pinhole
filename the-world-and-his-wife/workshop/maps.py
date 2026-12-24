"""NASA's flat maps to cube maps. A direction on a planet is (x, y, z) with y at the north pole, z at 0 east 0 north and x at 90 east.
Every map becomes a 3 x 2 sheet of faces: +x -x +y / -y +z -z."""
import numpy as np, sys
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
Image.MAX_IMAGE_PIXELS = None
SRC = 'src/'; OUT = sys.argv[1]
def face(i, n):
    a = (np.arange(n) + .5) / n * 2 - 1; s, t = np.meshgrid(a, a); o = np.ones_like(s)
    v = [(o, -t, -s), (-o, -t, s), (s, o, t), (s, -o, -t), (s, -t, o), (-s, -t, -o)][i]; v = np.stack(v, -1); return v / np.linalg.norm(v, axis=-1, keepdims=True)
def cube(img, n, order=1):
    """img: H x W (x C) float, longitude -180..180, north on top"""
    H, W = img.shape[:2]; out = []
    if img.ndim == 2: img = img[..., None]
    pad = np.concatenate([img[:, -2:], img, img[:, :2]], 1)
    for i in range(6):
        d = face(i, n); lon = np.arctan2(d[..., 0], d[..., 2]); lat = np.arcsin(np.clip(d[..., 1], -1, 1)); x = (lon / (2 * np.pi) + .5) * W - .5 + 2; y = np.clip((.5 - lat / np.pi) * H - .5, 0, H - 1)
        out.append(np.stack([map_coordinates(pad[..., c], [y, x], order=order, mode='nearest') for c in range(img.shape[2])], -1))
    return out
def sheet(F, lo=0., hi=1.):
    s = np.concatenate([np.concatenate(F[:3], 1), np.concatenate(F[3:], 1)], 0); s = np.clip((s - lo) / (hi - lo), 0, 1); return (s * 255 + .5).astype(np.uint8)
def save(F, name, q=84, **k):
    a = sheet(F, **k); im = Image.fromarray(a[..., 0] if a.shape[2] == 1 else a); im.save(f'{OUT}/{name}.webp', quality=q, method=6)
def wide(path, w, mode='RGB'): im = Image.open(path); im = im.convert(mode) if im.mode != mode and mode else im; return np.asarray(im.resize((w, w // 2), Image.BOX if im.width % w == 0 else Image.LANCZOS), np.float32) / 255
def slopes(h, n, gain):
    """east and north slope of a height map (planet radii), as a cube each"""
    H, W = h.shape; lat = (.5 - (np.arange(H) + .5) / H) * np.pi; c = np.maximum(np.cos(lat), .02)[:, None]; e = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * 2 * np.pi / W) / c; no = np.zeros_like(h); no[1:-1] = -(h[2:] - h[:-2]) / (2 * np.pi / H)
    sq = lambda a: np.sign(a) * np.sqrt(np.minimum(np.abs(a) * gain, 1)) * .5 + .5; return cube(sq(e), n), cube(sq(no), n)
def small(F, n): return [np.stack([np.asarray(Image.fromarray(f[..., c].astype(np.float32)).resize((n, n), Image.BOX)) for c in range(f.shape[2])], -1) for f in F]
if __name__ == '__main__':
    n = 1024; jobs = sys.argv[2:]
    if 'earth' in jobs:
        d = wide(SRC + 'day.jpg', 8192); F = cube(d, 2048); save(small(F, n), 'earth', 84); save(small(F, 256), 'earth-s', 80)
        [Image.fromarray((np.clip(f, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/earth-{i}.webp', quality=82, method=6) for i, f in enumerate(F)]
        t = wide(SRC + 'topo.jpg', 4320, 'L'); big = np.asarray(Image.open(SRC + 'topo.jpg').convert('L')); 
        water = np.asarray(Image.fromarray(((big < 1) * 255).astype(np.uint8)).resize((4096, 2048), Image.BOX), np.float32) / 255; dd = np.asarray(Image.fromarray((d * 255).astype(np.uint8)).resize((4096, 2048), Image.BOX), np.float32) / 255
        blue = np.clip((dd[..., 2] - np.maximum(dd[..., 0], dd[..., 1]) * 1.05) * 14 + .1, 0, 1); lum = dd.mean(-1); water = water * np.clip((.62 - lum) * 8, 0, 1); lakes = np.clip((blue > .6) * (lum < .16), 0, 1); water = np.maximum(water, gaussian_filter(lakes.astype(np.float32), .6)); W = cube(water, n); save(W, 'water', 76); save(small(W, 256), 'water-s', 76)
        h = gaussian_filter(np.asarray(Image.fromarray(big).resize((4320, 2160), Image.BOX), np.float32), .7) / 255 * 6400 / 6371000 * 1.; e, no = slopes(h, n, 60.); save(e, 'earth-e', 60); save(no, 'earth-n', 60)
    if 'night' in jobs: im = Image.open(SRC + 'night.jpg').convert('L'); a = np.asarray(im.resize((8192, 4096), Image.LANCZOS), np.float32) / 255; print('night', np.percentile(a, [1, 50, 90, 99, 99.9])); a = np.clip((a - .045) / .9, 0, 1); F = small(cube(a, 2048), n); save(F, 'lights', 84); save(small(F, 256), 'lights-s', 84)
    if 'clouds' in jobs:
        # the 2002 Blue Marble cloud map as far south as it goes in my copy, and the southern hemisphere of 10 January 2021 from VIIRS below that
        import tifffile
        a = tifffile.imread(SRC + 'clouds.tif')[..., 0].astype(np.float32) / 255; b = np.concatenate([np.asarray(Image.open(SRC + f'south{k}.jpg').convert('RGB'), np.float32) for k in (0, 1)], 1) / 255
        lo = b.min(-1); hi = b.max(-1); glint = gaussian_filter(lo, 60); c = .92 * np.clip((lo - .30) / .62, 0, 1) ** 1.35 * np.clip(1 - (hi - lo) * 2.2, 0, 1); lat = -90 * (np.arange(2048) + .5) / 2048; c *= (np.clip((lat + 71) / 5, 0, 1))[:, None]
        full = np.zeros((4096, 8192), np.float32); full[2048:] = c; lat = 90 - 180 * (np.arange(4096) + .5) / 4096; k = np.clip((lat + 13) / 11, 0, 1); k = (k * k * (3 - 2 * k))[:, None]; print('clouds', [np.percentile(x, [10, 50, 90, 99]).round(2).tolist() for x in (a[:2300], c)])
        a = a * k + full * (1 - k); F = small(cube(a, 2048), n); save(F, 'clouds', 80); save(small(F, 256), 'clouds-s', 80)
    if 'moon' in jobs:
        import tifffile
        a = tifffile.imread(SRC + 'moon8k.tif').astype(np.float32) / 65535; print('moon', [np.percentile(a[..., c], [1, 50, 99]).round(3).tolist() for c in range(3)]); F = cube(a, 2048); del a; k = 1 / .92
        save(small(F, n), 'moon', 84, hi=.92); save(small(F, 256), 'moon-s', 80, hi=.92); [Image.fromarray((np.clip(f * k, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/moon-{i}.webp', quality=80, method=6) for i, f in enumerate(F)]
        h = tifffile.imread(SRC + 'ldem16.tif').astype(np.float32); print('ldem', h.min(), h.max()); h = (h - 20000) * .5 / 1737400; e, no = slopes(gaussian_filter(h, .6), n, 2.2); save(e, 'moon-e', 52); save(no, 'moon-n', 52)
    print('done', jobs)
