"""Draws the printed surfaces in the room: wallpaper, carpet, tartan, knitwear, wrapping paper, the snooker on the telly.

Usage: python textures.py OUT_DIR
"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

out = sys.argv[1]
os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(147)


def save(name, a):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/{name}.png')


def rgb(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def grid(w, h=None):
    h = h or w
    y, x = np.mgrid[0:h, 0:w]
    return (x + .5) / w, (y + .5) / h


def noise(n, beta, seed=0):
    """Tiling noise with a power-law spectrum, scaled to 0..1."""
    r = np.random.default_rng(seed)
    fx, fy = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n))
    f = np.hypot(fx, fy)
    f[0, 0] = 1
    s = np.fft.ifft2(np.fft.fft2(r.standard_normal((n, n))) / f ** beta).real
    lo, hi = np.percentile(s, [1, 99])
    return np.clip((s - lo) / (hi - lo), 0, 1)


def wallpaper(n=1024):
    """1970s geometry: offset columns of nested, rounded lozenges, two by one per tile."""
    x, y = grid(n)
    cols = [rgb(c) for c in ('#5a3216', '#c8641e', '#e8a23c', '#f0dcae', '#8c4a1c', '#d98028')]
    best = np.full((n, n), 9.)
    for ox, oy in ((.0, .0), (1, 0), (0, 1), (1, 1), (.5, .5)):
        dx, dy = np.abs(x - ox) * 2, np.abs(y - oy) * 2
        d = (dx ** 2.6 * 1.0 + (dy * .98) ** 2.6) ** (1 / 2.6)
        best = np.minimum(best, d)
    img = np.zeros((n, n, 3)) + cols[0]
    for r, c in ((.66, 1), (.55, 3), (.50, 2), (.36, 0), (.31, 5), (.2, 3), (.1, 1)):
        k = np.clip((r - best) * n / 2.5, 0, 1)[..., None]
        img = img * (1 - k) + cols[c] * k
    img *= (.93 + .07 * noise(n, .6, 3))[..., None]
    save('wallpaper', img)


def carpet(n=1536):
    """A swirly pub carpet: fat commas and scrolls in red, orange, brown and gold on a tuft grid."""
    x, y = grid(n)
    f = np.zeros((n, n))
    for i in range(26):
        cx, cy, s = rng.random(), rng.random(), rng.choice([-1, 1])
        r0 = .07 + .11 * rng.random()
        dx, dy = (x - cx + .5) % 1 - .5, (y - cy + .5) % 1 - .5
        r, a = np.hypot(dx, dy), np.arctan2(dy, dx)
        f += np.exp(-(r / r0) ** 2) * np.sin(a * s * 2 + r / r0 * 3.2 + i) * 1.1
    f += (noise(n, 2.0, 5) - .5) * 1.5
    cols = [rgb(c) for c in ('#3a1210', '#7d1c14', '#c4481a', '#e39a35', '#7d1c14', '#2b1711', '#54301a')]
    v = (f * 1.2) % 1 * len(cols)
    img = np.array(cols)[v.astype(int) % len(cols)]
    tuft = .72 + .28 * noise(n, .25, 9)
    save('carpet', img * tuft[..., None])


def tartan(name, base, bands, n=512, weave=128):
    x, y = grid(n)

    def sett(t):
        c = np.zeros(t.shape + (3,)) + rgb(base)
        for lo, hi, col in bands:
            for a, b in ((lo, hi), (1 - hi, 1 - lo)):
                c[(t >= a) & (t < b)] = rgb(col)
        return c
    twill = ((x * weave + y * weave).astype(int) % 4 < 2)[..., None]
    img = np.where(twill, sett(x), sett(y))
    save(name, img * (.8 + .2 * noise(n, .4, 2))[..., None])


def knit(n=512, rep=16):
    """Stocking stitch: columns of nested V shapes. Grey height map."""
    x, y = grid(n)
    u, v = x * rep, y * rep * 1.3
    u = u % 1
    side = np.abs(u - .5) * 2
    v2 = (v + side * .55) % 1
    leg = np.exp(-((side - .5) / .33) ** 4)
    h = leg * (1 - np.abs(v2 * 2 - 1) ** 3)
    save('knit', np.repeat(h[..., None], 3, 2))


def paper(name, ground, draw, n=768):
    im = Image.new('RGB', (n, n), ground)
    draw(ImageDraw.Draw(im), n)
    im.filter(ImageFilter.GaussianBlur(.6)).save(f'{out}/{name}.png')


def stars(d, n):
    for i in range(6):
        for j in range(6):
            cx, cy = (i + .5 * (j % 2) + .25) * n / 6, (j + .5) * n / 6
            r = n / 6 * (.32 if (i + j) % 2 else .2)
            p = []
            for k in range(10):
                a, q = np.pi * k / 5 - np.pi / 2, r if k % 2 == 0 else r * .42
                p.append((cx + q * np.cos(a), cy + q * np.sin(a)))
            d.polygon(p, fill='#ffd75a')


def stripes(d, n):
    for i in range(-12, 24):
        a = i * n / 12
        d.polygon([(a, 0), (a + n / 24, 0), (a + n + n / 24, n), (a + n, n)], fill='#fff4e0' if i % 2 else '#e8364a')


def holly(d, n):
    for i in range(5):
        for j in range(5):
            cx, cy = (i + .5 * (j % 2) + .25) * n / 5, (j + .5) * n / 5
            for s in (-1, 1):
                d.ellipse([cx + s * n * .045 - n * .045, cy - n * .022, cx + s * n * .045 + n * .045, cy + n * .022], fill='#1d6b3a')
            for a in (0, 2.1, 4.2):
                r = n * .013
                d.ellipse([cx + r * 1.2 * np.cos(a) - r, cy + r * 1.2 * np.sin(a) - r, cx + r * 1.2 * np.cos(a) + r, cy + r * 1.2 * np.sin(a) + r], fill='#d3202f')


def table(w=960, h=720):
    """The snooker, as the set shows it from overhead. Only used where the telly is reflected in something."""
    im = Image.new('RGB', (w, h), '#0d2016')
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([60, 130, 900, 590], 18, fill='#4a2412')
    d.rectangle([85, 155, 875, 565], fill='#128a3e')
    for x in (85, 480, 875):
        for y in (155, 565):
            d.ellipse([x - 15, y - 15, x + 15, y + 15], fill='#050505')
    ball = lambda x, y, c: (d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=c), d.ellipse([x - 4, y - 5, x, y - 1], fill='#ffffff'))
    for i in range(5):
        for j in range(i + 1):
            ball(660 + i * 17, 360 + (j - i / 2) * 20, '#c4101c')
    for x, y, c in ((800, 360, '#101010'), (640, 360, '#f08aa0'), (480, 360, '#1d50c8'), (245, 360, '#7a4020'), (245, 300, '#0a6030'), (245, 420, '#f2d020'), (300, 330, '#fff8e8')):
        ball(x, y, c)
    im.save(f'{out}/table.png')


wallpaper()
carpet()
tartan('tartan', '#a81d22', [(.06, .2, '#17442c'), (.12, .14, '#f2d9a0'), (.3, .34, '#16264f'), (.42, .5, '#17442c')])
tartan('slipper', '#8a5a34', [(.1, .22, '#3a2114'), (.15, .17, '#e8c37a'), (.36, .5, '#4c2c18'), (.42, .44, '#c03a24')])
knit()
paper('wrap_a', '#2a4fae', stars)
paper('wrap_b', '#fff4e0', stripes)
paper('wrap_c', '#e9d9a6', holly)
table()
save('grain', np.repeat(noise(1024, 1.0, 21)[..., None], 3, 2))
save('fine', np.repeat(noise(1024, .35, 22)[..., None], 3, 2))
