"""A finer fit of the chosen animals, in which heads (and trunks, ears, tails) count for more. fit.py finds who fits; this makes them good.

    python3 -I refine.py silhouettes/ fits.json        silhouettes/<name>.png, one for each name in HEADS

Tiles come out in the frame the page uses: the 6-fold point P at 0, the 2-fold point R at 1, the 3-fold point Q at 1 - i/sqrt(3).
"""
import importlib.util, json, os, sys, numpy as np
from multiprocessing import get_context

sys.dont_write_bytecode = True
_s = importlib.util.spec_from_file_location('fit', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fit.py')); fit = importlib.util.module_from_spec(_s); _s.loader.exec_module(fit)

M = 2048                     # points along a silhouette
# What matters, as circles: x and y from the bottom left corner of the silhouette, in heights; radius; weight.
HEADS = dict(cat=[(0, .97, .12, 5), (.33, .97, .12, 5), (.7, .1, .2, 2)], goose=[(1.02, .81, .15, 4)], elephant=[(.39, .75, .3, 3), (.13, .3, .3, 4)], fish=[(1.53, .5, .3, 3), (.05, .5, .2, 3)], hen=[(.07, .93, .16, 4)],
    horse=[(.09, .86, .22, 4), (.1, .2, .2, 2)], turtle=[(.42, .92, .13, 6)], hummingbird=[(.2, .95, .2, 3)], camel=[(1.12, .87, .22, 4)], snail=[], kangaroo=[(.1, .78, .22, 4)], owl=[(.06, .25, .15, 4)], octopus=[], human=[(x, .92, .12, 5) for x in np.arange(0, 2, .08)])


def load(path):
    from PIL import Image
    im = Image.open(path).convert('RGBA'); k = 1100 / max(im.size); im = im.resize((max(8, int(im.width * k)), max(8, int(im.height * k))), Image.LANCZOS)
    return fit.smooth(fit.even(fit.trace(np.asarray(im)[..., 3] / 255.), M), 6)


def weight(z, box, heads):
    """box: the silhouette the circles refer to."""
    lo = complex(box.real.min(), box.imag.min()); q = (z - lo) / np.ptp(box.imag); w = np.ones(len(z))
    for x, y, r, a in heads: w = np.maximum(w, 1 + (a - 1) * (np.abs(q - complex(x, y)) < r))
    return w


def solve(F, g, w): return F @ np.linalg.lstsq(F * w[:, None], g * w, rcond=None)[0]


def coarse(z, heads, N=64, keep=6):
    """Every way to lay the three curves along the silhouette, weighted. Best few as (error, n, shift, mirrored)."""
    out = []
    for m in (0, 1):
        g = fit.even(np.conj(z)[::-1] if m else z, N); w = weight(np.conj(g) if m else g, z, heads); g = g - g.mean(); g /= np.linalg.norm(g)
        S = np.array([np.roll(g, -s) for s in range(N)]); V = np.array([np.roll(w, -s) for s in range(N)])
        for n1 in range(2, 29):
            for n2 in range(2, 31 - n1):
                n = (n1, n2, 32 - n1 - n2); F = fit.frame(*n); A = np.einsum('ki,sk,kj->sij', F.conj(), V ** 2, F); b = np.einsum('ki,sk,sk->si', F.conj(), V ** 2, S)
                r = S - np.linalg.solve(A, b[..., None])[..., 0] @ F.T; e = np.sum(np.abs(r * V) ** 2, 1) / np.sum(np.abs(S * V) ** 2, 1); out += [(float(e[s]), n, int(s), m) for s in np.argsort(e)[:2]]
    return sorted(out)[:keep]


def refine(z, n, s, mirror, heads, K=3):
    """K times as many points, and the points may slide along the silhouette while the tile stays a tile."""
    d = fit.even(np.conj(z)[::-1] if mirror else z, M); W = weight(np.conj(d) if mirror else d, z, heads); d = d - d.mean(); d /= np.abs(d).max(); N = 64 * K; ax = np.arange(M + 1) / M; c = np.append(d, d[0]); off = np.arange(-60, 61) / M
    G = lambda s: np.interp(s % 1, ax, c.real) + 1j * np.interp(s % 1, ax, c.imag)
    def slide(n, s, times):
        F = fit.frame(*n)
        for k in range(times):
            g = G(s); w = np.interp(s % 1, ax, np.append(W, W[0])); t = solve(F, g, w)
            if k == times - 1: return float(np.sum((np.abs(t - g) * w) ** 2) / np.sum((np.abs(g - g.mean()) * w) ** 2)), t, s
            s = s + .6 * off[np.argmin(np.abs(G(s[:, None] + off[None]) - t[:, None]) + .02 * np.abs(off)[None], 1)]
            s = s + .15 * (.5 * (np.append(s[1:], s[0] + 1) + np.append(s[-1] - 1, s[:-1])) - s)
            for i in range(1, N): s[i] = max(s[i], s[i - 1] + .15 / N)
            if s[-1] > s[0] + 1 - .15 / N: s = s[0] + (s - s[0]) * (1 - .15 / N) / (s[-1] - s[0])
    tries = []
    for a in (-2, 0, 2):
        for b in (-2, 0, 2):
            m = (n[0] * K + a, n[1] * K + b, n[2] * K - a - b)
            if min(m) > 1: e, t, q = slide(m, (np.arange(N) + s * K) / N, 12); tries.append((e + .004 * fit.crossings(t), m, q))
    _, m, q = min(tries, key=lambda t: t[0]); e, t, _ = slide(m, q, 60)
    P, R = t[m[0]], t[2 * m[0] + 2 * m[1] + m[2]]; a = 1 / (R - P); return e + .004 * fit.crossings(t), m, (t - P) * a, (d - P) * a, np.conj(a) / abs(a), mirror


def job(a):
    name, path = a; z = load(path); return name, min((refine(z, n, s, m, HEADS[name]) for _, n, s, m in coarse(z, HEADS[name])), key=lambda r: r[0])


if __name__ == '__main__':
    old = json.load(open(sys.argv[2])) if os.path.exists(sys.argv[2]) else {}; pts = lambda z: [[round(float(x.real), 5), round(float(x.imag), 5)] for x in z]
    with get_context('fork').Pool(6) as p: made = p.map(job, [(n, f'{sys.argv[1]}/{n}.png') for n in HEADS], 1)
    out = {n: dict(source=old.get(n, {}).get('source'), n=m, mirrored=mirror, turn=pts([turn])[0], tile=pts(t), silhouette=pts(g[::8])) for n, (e, m, t, g, turn, mirror) in made}
    json.dump(out, open(sys.argv[2], 'w'), separators=(',', ':')); print({n: round(m[0], 5) for n, m in made})
