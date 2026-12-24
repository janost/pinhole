"""Which animals fit together?

A tile that covers the plane by turning about a 6-fold point P, a 3-fold point Q and a 2-fold point R has an outline made of
three free curves, each used twice: D-P-D' (turned 60 degrees about P), D'-Q-D'' (120 about Q), D''-R-D (180 about R).
With complex numbers for points, every such outline is a linear function of its free points, so the outline nearest to a
given silhouette is one projection (the idea is Koizumi and Sugihara's). fit() tries every way to lay the three curves along
the silhouette and keeps the best.

    python3 -I fit.py list.json thumbs/ out.json       ranks silhouettes; list.json is [{id, name, gen}], thumbs/ has <id>.png
"""
import sys, json, numpy as np
from functools import lru_cache

W = [np.exp(-1j * np.pi / 3), np.exp(-2j * np.pi / 3), -1]


def trace(a):
    """Longest outline of a 2D alpha array (0..1), by marching squares, counter-clockwise with y up, as complex numbers."""
    a = np.pad(a, 1); h, w = a.shape; seg = {}
    c = a > .5
    idx = c[:-1, :-1] * 1 + c[:-1, 1:] * 2 + c[1:, 1:] * 4 + c[1:, :-1] * 8
    # edges of a cell: 0 top, 1 right, 2 bottom, 3 left; the inside is kept on one side
    T = {1: [(3, 0)], 2: [(0, 1)], 3: [(3, 1)], 4: [(1, 2)], 5: [(3, 2), (1, 0)], 6: [(0, 2)], 7: [(3, 2)], 8: [(2, 3)], 9: [(2, 0)],
         10: [(0, 3), (2, 1)], 11: [(2, 1)], 12: [(1, 3)], 13: [(1, 0)], 14: [(0, 3)]}
    key = lambda y, x, e: (y, x, 0) if e == 0 else (y, x + 1, 1) if e == 1 else (y + 1, x, 0) if e == 2 else (y, x, 1)
    for y, x in zip(*np.nonzero((idx > 0) & (idx < 15))):
        for s, e in T[int(idx[y, x])]: seg[key(y, x, s)] = key(y, x, e)
    def at(k):
        y, x, v = k
        if v == 0: p, q = a[y, x], a[y, x + 1]; t = (.5 - p) / (q - p); return complex(x + t, -y)
        p, q = a[y, x], a[y + 1, x]; t = (.5 - p) / (q - p); return complex(x, -(y + t))
    best = None
    while seg:
        k0, k = seg.popitem(); line = [k0]
        while k != k0 and k in seg: line.append(k); k = seg.pop(k)
        if best is None or len(line) > len(best): best = line
    z = np.array([at(k) for k in best])
    return z if area(z) > 0 else z[::-1]


def area(z): return .5 * np.sum(z.real * np.roll(z.imag, -1) - z.imag * np.roll(z.real, -1))


def even(z, n):
    """n points at equal steps along a closed outline."""
    c = np.append(z, z[0]); s = np.concatenate([[0], np.cumsum(np.abs(np.diff(c)))]); t = np.linspace(0, s[-1], n, endpoint=False)
    return np.interp(t, s, c.real) + 1j * np.interp(t, s, c.imag)


def smooth(z, k):
    for _ in range(k): z = .5 * z + .25 * (np.roll(z, 1) + np.roll(z, -1))
    return z


@lru_cache(None)
def basis(n1, n2, n3):
    """Columns: the outline for each free point D, P, Q and the inner points of the three curves."""
    N = 2 * (n1 + n2 + n3); m = N // 2; U = np.zeros((N, m), complex); E = np.eye(m, dtype=complex)
    D, P, Q = E[0], E[1], E[2]; f = iter(E[3:])
    U[0] = D; U[n1] = P
    for k in range(1, n1): U[k] = next(f)
    for k in range(n1): U[2 * n1 - k] = P + W[0] * (U[k] - P)
    a = 2 * n1; U[a + n2] = Q
    for k in range(1, n2): U[a + k] = next(f)
    for k in range(n2): U[a + 2 * n2 - k] = Q + W[1] * (U[a + k] - Q)
    b = a + 2 * n2; R = (U[b] + D) / 2; U[b + n3] = R
    for k in range(1, n3): U[b + k] = next(f); U[N - k] = 2 * R - U[b + k]
    return U


@lru_cache(None)
def frame(*n): return np.linalg.qr(basis(*n))[0]


def fit(z, N=64, keep=1):
    """Best fits of the outline z: list of (error, (n1, n2, n3), shift, mirrored, outline)."""
    h = N // 2; out = []
    for mirror in (0, 1):
        g = even(np.conj(z)[::-1] if mirror else z, N); g = g - g.mean(); g /= np.linalg.norm(g)
        S = np.array([np.roll(g, -s) for s in range(N)]).T
        for n1 in range(2, h - 3):
            for n2 in range(2, h - n1 - 1):
                n = (n1, n2, h - n1 - n2); F = frame(*n); C = F.conj().T @ S; e = 1 - np.sum(np.abs(C) ** 2, 0); s = int(np.argmin(e))
                out.append((float(e[s]), n, s, mirror))
    out.sort(); r = []
    for e, n, s, mirror in out[:keep]:
        g = even(np.conj(z)[::-1] if mirror else z, N); g = g - g.mean(); g /= np.linalg.norm(g); g = np.roll(g, -s); F = frame(*n)
        r.append((e, n, s, mirror, F @ (F.conj().T @ g)))
    return r


def crossings(z):
    """Number of times a closed outline crosses itself."""
    a = z; b = np.roll(z, -1); n = len(z); c = lambda u, v: u.real * v.imag - u.imag * v.real
    A, B, C, D = a[:, None], b[:, None], a[None], b[None]
    x = (c(B - A, C - A) * c(B - A, D - A) < 0) & (c(D - C, A - C) * c(D - C, B - C) < 0)
    i, j = np.indices((n, n)); d = np.abs(i - j); x &= (d > 1) & (d < n - 1); return int(x.sum()) // 2


if __name__ == '__main__':
    from PIL import Image
    from multiprocessing import get_context
    L = json.load(open(sys.argv[1]))
    def job(o):
        try:
            a = np.asarray(Image.open(f"{sys.argv[2]}/{o['id']}.png").convert('RGBA'))[..., 3] / 255.
            z = trace(a)
            if area(z) < .5 * a.sum(): return None
            z = smooth(even(z, 256), 3); e, n, s, m, t = fit(z)[0]
            return dict(id=o['id'], name=o['name'], gen=o['gen'], e=e, n=n, s=s, m=m, x=crossings(t), a=float(area(z) / np.abs(np.diff(z)).sum() ** 2))
        except Exception as x: return None
    for n1 in range(2, 29):
        for n2 in range(2, 31 - n1): frame(n1, n2, 32 - n1 - n2)
    with get_context("fork").Pool(6) as p: r = [x for x in p.imap_unordered(job, L, 16) if x]
    json.dump(sorted(r, key=lambda x: x['e']), open(sys.argv[3], 'w')); print(len(r), 'fitted')
