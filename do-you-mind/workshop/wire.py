# Packs the wiring and lays the eye out over the world. Needs graph.npz and cells.pkl from prep.py, and world.json from pack.py.
# Usage: wire.py <work dir> <output dir>
import gzip, json, sys
import numpy as np, pandas as pd
work, out = sys.argv[1], sys.argv[2]
CUT = 5                # a connection is kept when at least this many synapses were found between the two cells
LEVELS = np.array([5, 6, 7, 8, 9, 11, 13, 16, 20, 25, 32, 42, 56, 80, 120, 200])   # synapse counts are rounded to the nearest of these

a = pd.read_pickle(work + '/cells.pkl').reset_index(drop=True); n = len(a)
z = np.load(work + '/graph.npz'); i, j, w = z['i'], z['j'], z['w']
total = np.bincount(j, weights=w, minlength=n)          # every synapse a cell receives, the dropped ones too
k = w >= CUT; print(f'{k.sum()} connections of {CUT} or more synapses, {w[k].sum() / w.sum() * 100:.1f}% of all synapses, {k.mean() * 100:.0f}% of all connections')
i, j, w = i[k], j[k], w[k]

# Cells of one kind sit together in this order, so the numbers of a cell's partners come out close to each other and pack smaller.
code = lambda s: pd.factorize(s.fillna('').astype(str), sort=True)[0]
side = a.somaSide.fillna(a.rootSide)
order = np.lexsort((a.assignedOlHex2.fillna(-1), a.assignedOlHex1.fillna(-1), code(side), code(a.type), code(a.superclass)))
place = np.empty(n, 'i8'); place[order] = np.arange(n)
I, J = place[i], place[j]; o = np.lexsort((J, I)); I, J, W = I[o], J[o], w[o]
gap = np.diff(J, prepend=0); first = np.r_[True, I[1:] != I[:-1]]; gap[first] = J[first]
level = np.abs(np.log(np.minimum(W, 255))[:, None] - np.log(LEVELS)[None]).argmin(1).astype('u1')
plane = lambda v, s: ((v >> s) & 255).astype('u1').tobytes()
blob = np.array([len(I)], 'u4').tobytes() + LEVELS.astype('u1').tobytes() + np.bincount(I, minlength=n).astype('u2').tobytes() \
    + np.round(np.log2(np.maximum(total, 1)) * 12).astype('u1').tobytes() \
    + b''.join(plane(order, s) for s in (0, 8, 16)) + b''.join(plane(gap, s) for s in (0, 8, 16)) + level.tobytes()
assert np.bincount(I, minlength=n).max() < 65536
open(out + '/wire.bin', 'wb').write(gzip.compress(blob, 9))
print('wire.bin', round(len(gzip.compress(blob, 9)) / 1e6, 2), 'MB')

# The columns of an eye are measured: which cells belong to each, and which columns are neighbours. Where each one looks is not. The
# line through its cells gives a fan of directions in the right order but far too narrow, so here that fan is spread until each eye
# takes in everything on its own side and a little across the middle. After this there is no direction he cannot see.
world = json.load(open(work + '/world.json')); up, fwd, left = [np.array(json.load(gzip.open(out + '/body.json.gz'))[k]) for k in ('up', 'forward', 'left')]
WIDE, SIDE = np.radians(102), np.radians(72)            # how far each eye sees around its own middle, and how far out to the side that is
cols = world['columns']; ax = np.array([c[3:6] for c in cols]); s_ = np.array([c[2] for c in cols]); new = ax.copy()
for s in (1, 2):
    k = np.flatnonzero(s_ == s); v = ax[k]; m = v.mean(0); m /= np.linalg.norm(m); m2 = np.cos(SIDE) * fwd + np.sin(SIDE) * left * (1 if s == 1 else -1)
    def frame(c): e = up - c * (up @ c); e /= np.linalg.norm(e); return e, np.cross(c, e)
    e, f = frame(m); r = np.arccos(np.clip(v @ m, -1, 1)); b = np.arctan2(v @ f, v @ e)
    bins = np.linspace(-np.pi, np.pi, 37); edge = np.array([np.percentile(r[np.abs(np.angle(np.exp(1j * (b - q)))) < .25], 98) for q in bins]); edge = np.interp(b, bins, edge)
    r = np.minimum(r / edge, 1) * WIDE; e, f = frame(m2); new[k] = np.cos(r)[:, None] * m2 + np.sin(r)[:, None] * (np.cos(b)[:, None] * e + np.sin(b)[:, None] * f)
for c, v in zip(cols, new): c[3:6] = [round(float(x), 4) for x in v]
g = np.random.default_rng(1).normal(size=(20000, 3)); g /= np.linalg.norm(g, axis=1, keepdims=True); near = (g @ new.T > np.cos(np.radians(14))).sum(1)
print(f'columns within 14 degrees of any direction: least {near.min()}, middle {int(np.median(near))}; directions with none: {(near == 0).mean() * 100:.1f}%')
open(out + '/world.json.gz', 'wb').write(gzip.compress(json.dumps(world, separators=(',', ':')).encode(), 9))
