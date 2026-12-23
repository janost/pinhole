"""Turns the path-traced EXRs into the page's images.

Usage: python pack.py EXR_DIR TILE_DIR TEX_DIR IMG_DIR [room|tiles|pano ...]
Light in the room is stored as a cube root and paint as a square root, so that eight bits go further. The shaders undo both.
"""
import sys, io
import numpy as np
import OpenEXR
from PIL import Image

exr, tiles, tex, out = sys.argv[1:5]
what = sys.argv[5:] or ['room', 'tiles', 'pano', 'tex']
TOP = 6.0
ORDER = ['sweet', 'teacup', 'clock', 'cat', 'custard', 'sprout', 'shoe', 'upper', 'lower', 'jam', 'doily', 'pie']


def combined(p):
    c = OpenEXR.File(p).channels()
    return c['RGBA'].pixels[..., :3].astype(np.float32)


def save(name, a, q, **k):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    im.save(f'{out}/{name}.webp', quality=q, method=6, **k)


def fit(a, w):
    im = [Image.fromarray(a[..., i]).resize((w, round(w * a.shape[0] / a.shape[1])), Image.LANCZOS) for i in range(3)]
    return np.stack([np.asarray(i) for i in im], -1).clip(0)


if 'room' in what:
    for l in ('telly', 'dusk', 'lamp', 'tree', 'fire'):
        save('room-' + l, np.cbrt(np.clip(combined(f'{exr}/L_{l}.exr') / TOP, 0, 1)), 88)
    save('near', np.cbrt(np.clip(combined(f'{exr}/near.exr') / TOP, 0, 1)), 86)

if 'pano' in what:
    s = np.linspace(0, 1, 4096)
    for src, name in (('panoL', 'him'), ('himL', 'face')):
        x = np.clip(combined(f'{exr}/{src}.exr'), 0, TOP)
        save(name, np.interp(x, s ** 2 * (1 + 5 * s ** 3), s), 86)

if 'tiles' in what:
    n = 512
    A, F = np.zeros((3 * n, 4 * n, 4)), np.zeros((9 * n, 4 * n))
    for i, name in enumerate(ORDER):
        f = OpenEXR.File(f'{tiles}/{name}.exr', separate_channels=True)
        ch = {k.split('.', 1)[1]: v.pixels.astype(np.float32) for p in f.parts for k, v in p.channels.items()}
        a = np.clip(ch['Combined.A'], 0, 1)
        rgb = np.stack([ch['Combined.' + k] for k in 'RGB'], -1) / np.maximum(a, 1e-3)[..., None]
        y, x = i // 4 * n, i % 4 * n
        solid = a > .5
        h = np.where(solid, np.clip(2 - ch['Depth.Z'], 0, .5) / .5, 0)
        nx, ny = (np.where(solid, ch['Normal.' + k] * .5 + .5, .5) for k in 'XY')
        A[y:y + n, x:x + n, :3], A[y:y + n, x:x + n, 3] = np.sqrt(np.clip(rgb / 1.1, 0, 1)), a
        for j, q in enumerate((nx, ny, h)):
            F[y + j * 3 * n:y + n + j * 3 * n, x:x + n] = q
    save('things', A, 86, alpha_quality=80)
    save('forms', F, 86)

if 'tex' in what:
    for name, w in (('carpet', 1024), ('wallpaper', 512), ('grain', 512)):
        Image.open(f'{tex}/{name}.png').convert('RGB' if name != 'grain' else 'L').resize((w, w), Image.LANCZOS).save(f'{out}/{name}.webp', quality=80, method=6)
