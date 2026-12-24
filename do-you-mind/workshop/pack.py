# Turns the Janelia Male CNS release (CC BY) into the files the piece loads: the shapes, the cell table and the groups
# the visitor's world plugs into. Needs the downloads made by fetch.py and the tables from prep.py in the work dir; none of the raw data is kept.
# Usage: pack.py <work dir> <output dir>. The order is fetch.py, prep.py, pack.py, body.py, wire.py, then build.sh for the simulator.
import ctypes, glob, gzip, json, os, sys
import numpy as np, pandas as pd
work, out = sys.argv[1], sys.argv[2]
lib = ctypes.CDLL(work + '/libreduce.so'); F = lambda x: x.ctypes.data_as(ctypes.c_void_p)
SCALE = 4     # position units per micrometre in the packed file
# How much of each kind of cell to draw: thinning tolerance (nm), shortest branch worth drawing (nm), most branches, share of cells drawn.
DETAIL = {'ol_intrinsic': (7000, 34000, 3, 1), 'ol_sensory': (6000, 20000, 2, 1), 'cb_intrinsic': (4200, 26000, 7, 1),
          'vnc_intrinsic': (4200, 26000, 7, 1), 'visual_projection': (4200, 26000, 6, 1), 'cb_sensory': (4000, 18000, 4, 1),
          'vnc_sensory': (4000, 18000, 4, 1), 'sensory_ascending': (3000, 18000, 7, 1), 'ascending_neuron': (2600, 15000, 18, 1),
          'descending_neuron': (2600, 15000, 18, 1), 'visual_centrifugal': (3000, 18000, 9, 1), '*': (2200, 13000, 20, 1)}

a = pd.read_pickle(work + '/cells.pkl').reset_index(drop=True)
a['n'] = np.arange(len(a)); byBody = pd.Series(a.n.values, index=a.bodyId)
side = a.somaSide.fillna(a.rootSide).fillna('')

ONLY = sys.argv[3] if len(sys.argv) > 3 else ''   # 'world' redoes just the senses and muscles, without the shapes

# --- shapes: pick the branches worth drawing, thin them, delta-code them ------------------------
parts = [np.load(f) for f in sorted(glob.glob(work + '/skel-*.npz'), key=lambda s: int(s.split('-')[-1][:-4]))]
body = np.concatenate([z['body'] for z in parts]); branches = np.concatenate([z['branches'] for z in parts])
counts = np.concatenate([z['counts'] for z in parts]); lengths = np.concatenate([z['lengths'] for z in parts]); points = np.concatenate([z['points'] for z in parts])
cellof = np.repeat(byBody.reindex(body).values.astype('i4'), branches)
bstart = np.r_[0, np.cumsum(counts.astype('i8'))[:-1]]
bcell = np.repeat(np.arange(len(body)), branches)
border = np.lexsort((-lengths, bcell))                 # each cell's branches, longest first
heads = np.flatnonzero(np.r_[True, bcell[border][1:] != bcell[border][:-1]])
rank = np.arange(len(border)) - np.repeat(heads, np.diff(np.r_[heads, len(border)]))
look = lambda k: np.array([DETAIL.get(s, DETAIL['*'])[k] for s in a.superclass.fillna('*')])
tol, twig, most, share = look(0).astype('f4'), look(1).astype('f4'), look(2), look(3)
rng = np.random.default_rng(11); drawn = rng.random(len(a)) < share          # some of the repeated eye cells are left out
keep = (lengths[border] >= twig[cellof[border]]) & (rank < most[cellof[border]]) | (rank == 0)
sel = border[keep & drawn[cellof[border]]]
sel = sel[np.lexsort((sel, cellof[sel]))]              # branches grouped by cell, in cell order
print(f'{drawn.sum()} of {len(a)} cells drawn, {len(sel)} branches, {counts[sel].sum() / 1e6:.2f} M points before thinning')

if ONLY != 'world':
 mask = np.zeros(points.shape[0], 'u1'); stack = np.empty(int(counts.max()) + 4, 'i4')
 for b in sel:
     c = int(counts[b]); p = np.ascontiguousarray(points[bstart[b]:bstart[b] + c])
     lib.thin(c, F(p), ctypes.c_float(tol[cellof[b]]), F(mask[bstart[b]:bstart[b] + c]), F(stack))
 kept = np.add.reduceat(mask, bstart)[sel].astype('i8')
 take = np.concatenate([np.arange(bstart[b], bstart[b] + counts[b])[mask[bstart[b]:bstart[b] + counts[b]] > 0] for b in sel])
 pts = points[take]; n = len(pts)
 print(f'{n / 1e6:.2f} M points, {n / drawn.sum():.1f} per drawn cell')

 lo = points[:, :3].min(0); hi = points[:, :3].max(0)
 q = np.round((pts[:, :3] - lo) / 1000 * SCALE).astype('i4')
 first = np.zeros(n, bool); first[np.r_[0, np.cumsum(kept)[:-1]]] = True
 d = q.copy(); d[1:] -= q[:-1]; d[first] = q[first]
 blob = b''
 for ax in range(3):
     v = d[:, ax]; big = np.abs(v) >= 127
     blob += np.where(big, -128, v).astype('i1').tobytes() + np.ascontiguousarray(v[big].astype('i2')).tobytes()
 esc = [int((np.abs(d[:, ax]) >= 127).sum()) for ax in range(3)]
 open(out + '/shape.bin', 'wb').write(gzip.compress(blob, 9))
 # per branch: how many points and how far its first point is from the cell body; per cell: how many branches
 bstartd = np.clip(np.round(pts[first, 3] / 1000 * 2), 0, 65535).astype('u2')
 table = np.minimum(kept, 65535).astype('u2').tobytes() + bstartd.tobytes() + np.bincount(cellof[sel], minlength=len(a)).astype('u2').tobytes()
 open(out + '/branch.bin', 'wb').write(gzip.compress(table, 9))

 # --- cell table ---------------------------------------------------------------------------------
 sign = a.nt.map({'acetylcholine': 2, 'glutamate': 0, 'gaba': 0, 'histamine': 0}).fillna(1).astype('u1')
 types = pd.Index(a.type.fillna('').unique()); ti = pd.Series(np.arange(len(types)), index=types).reindex(a.type.fillna('')).values
 classes = pd.Index(a.superclass.fillna('').unique()); ci = pd.Series(np.arange(len(classes)), index=classes).reindex(a.superclass.fillna('')).values
 hue = (rng.random(len(types))[ti] * 255).astype('u1')
 cells = np.empty((len(a), 8), 'u1')
 cells[:, 0] = hue; cells[:, 1] = sign; cells[:, 2] = ci; cells[:, 3] = side.map({'L': 1, 'R': 2}).fillna(0).astype('u1')
 cells[:, 4] = ti & 255; cells[:, 5] = (ti >> 8) & 255; cells[:, 6] = (ti >> 16) & 255; cells[:, 7] = 2
 open(out + '/cells.bin', 'wb').write(gzip.compress(cells.tobytes(), 9))

# --- the eye: every column's own line of sight, taken from the shape of its L1 cell --------------
# L1 runs straight out through the lamina towards the lens, so the way it points is the way that column looks.
# Each column is a tube through the optic lobe: its lamina end sits under its own lens, its medulla end deeper in. The line from
# the deep end to the shallow end is the way that column looks at the world. Taking whole cells, not single points, keeps it steady.
mid = {}
for b_ in range(len(counts)):
    c = int(counts[b_]); p_ = points[bstart[b_]:bstart[b_] + c, :3]
    m = mid.get(cellof[b_]); w = c
    mid[cellof[b_]] = (p_.sum(0), w) if m is None else (m[0] + p_.sum(0), m[1] + w)
centre = {k: v[0] / v[1] / 1000.0 for k, v in mid.items()}
shallow = a.n[a.type.isin(['L1', 'L2', 'L5'])].values; deep = a.n[a.type.isin(['Mi1', 'Tm1', 'Tm2'])].values
hex1 = a.assignedOlHex1.values; hex2 = a.assignedOlHex2.values
col = {}
for n_ in np.flatnonzero(np.isfinite(hex1)):
    if n_ not in centre: continue
    key = (int(hex1[n_]), int(hex2[n_]), 1 if side[n_] == 'L' else 2)
    e = col.setdefault(key, [[], []])
    if n_ in shallow: e[0].append(centre[n_])
    elif n_ in deep: e[1].append(centre[n_])
cols, axes, lamina = [], [], []
for key, (up, down) in col.items():
    if not up or not down: continue
    u = np.mean(up, 0); d_ = np.mean(down, 0); v = u - d_; L = np.linalg.norm(v)
    if L < 5: continue
    cols.append(list(key)); axes.append(v / L); lamina.append(u)
cols = np.array(cols); axes = np.array(axes); lamina = np.array(lamina)
# A single cell's measurement wobbles by a degree or two. Columns next to each other in the eye's lattice look in nearly the same
# direction, so averaging over the neighbours takes the wobble out and leaves the fan of the real eye.
spot = {(int(h1), int(h2), int(sd)): n_ for n_, (h1, h2, sd) in enumerate(cols)}
for _ in range(3):
    fresh = axes.copy()
    for (h1, h2, sd), n_ in spot.items():
        near_ = [spot[(h1 + dx, h2 + dy, sd)] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, -1), (-1, 1)) if (h1 + dx, h2 + dy, sd) in spot]
        if near_: fresh[n_] = (axes[n_] + axes[near_].sum(0) * .9) / (1 + .9 * len(near_))
    axes = fresh / (np.linalg.norm(fresh, axis=1, keepdims=True) + 1e-9)
def spacing(ax):
    g = [np.degrees(np.arccos(np.clip(ax[n_] @ ax[spot[(h1 + 1, h2, sd)]], -1, 1))) for (h1, h2, sd), n_ in spot.items() if (h1 + 1, h2, sd) in spot]
    return float(np.median(g))
# Taking a cell's direction from where its two ends sit flattens the fan: the lamina is a smaller sheet than the medulla, so the
# measured angles come out too close together. The fly's own ommatidia are about 5 degrees apart, so the fan is opened back out to
# that. Which column looks where is untouched; only the angle between neighbours is corrected.
OMMATIDIUM = 5.0
grow = OMMATIDIUM / spacing(axes)
for s_ in (1, 2):
    k = cols[:, 2] == s_; m = axes[k].mean(0); m /= np.linalg.norm(m)
    v = axes[k]; along = v @ m; side_ = v - np.outer(along, m); L = np.linalg.norm(side_, axis=1, keepdims=True)
    ang = np.arccos(np.clip(along, -1, 1))[:, None] * grow
    axes[k] = np.cos(ang) * m + np.sin(ang) * side_ / np.maximum(L, 1e-9)
print(' fan opened by', round(grow, 2), 'to', round(spacing(axes), 2), 'degrees between columns')
for s_, nm in ((1, 'left'), (2, 'right')):
    k = cols[:, 2] == s_; m = axes[k].mean(0); m /= np.linalg.norm(m)
    d_ = np.degrees(np.arccos(np.clip(axes[k] @ m, -1, 1)))
    print(' eye', nm, len(axes[k]), 'columns, looks', np.round(m, 3), 'half angle p95', round(float(np.percentile(d_, 95)), 1), 'max', round(float(d_.max()), 1))
# every cell that belongs to a column, so a point of light can be put into the right place in the eye
colkey = {(int(h1), int(h2), int(sd)): n for n, (h1, h2, sd) in enumerate(cols)}
members = [[] for _ in cols]
for m_ in np.flatnonzero(np.isfinite(hex1)):
    k = colkey.get((int(hex1[m_]), int(hex2[m_]), 1 if side[m_] == 'L' else 2))
    if k is not None and a.type.values[m_] in ('L1', 'L2', 'L3', 'L5', 'Mi1', 'C3'): members[k].append(int(m_))
# photoreceptors have no column of their own: each one joins the column whose lamina end is nearest
rcell = a.n[a.superclass == 'ol_sensory'].values
tip = {}
for b in np.flatnonzero(np.isin(cellof, rcell)):
    c = int(counts[b]); p = points[bstart[b]:bstart[b] + c]
    if cellof[b] not in tip or lengths[b] > tip[cellof[b]][1]: tip[cellof[b]] = (p[0, :3], lengths[b])
for s in (1, 2):
    ok = np.flatnonzero(cols[:, 2] == s); rids = [c for c in tip if (1 if side[c] == 'L' else 2) == s]
    if not len(ok) or not rids: continue
    p = np.array([tip[c][0] for c in rids])
    near = ok[np.argmin(((p[:, None, :] - lamina[None, ok, :]) ** 2).sum(2), axis=1)]
    for c, k in zip(rids, near): members[k].append(int(c))
groups = {}
pick = lambda pat, s=None: [int(x) for x in a.n[(a.type.fillna('').str.fullmatch(pat)) & (side == s if s else True)].values]
# muscles, by the nerve each motor neuron leaves through and the muscle group it is known to drive
motor = a.superclass.isin(['vnc_motor', 'cb_motor'])
bysub = lambda sub, s: [int(x) for x in a.n[motor & a.subclass.isin(sub) & (side == s)].values]
byname = lambda pat, s: [int(x) for x in a.n[motor & a.type.fillna('').str.fullmatch(pat) & (side == s)].values]
for s, tag in [('L', ' left'), ('R', ' right')]:
    groups['song' + tag] = byname('hg[1-4] MN|b[1-3] MN|ps[12] MN|i[12] MN|tp[12] MN|iii[13] MN|tpn MN|MNwm3[56]', s)
    groups['power' + tag] = byname('DLMn.*|DVMn.*|TTMn|hDVM MN|STTMm', s)
    groups['neck' + tag] = bysub(['nm'], s); groups['proboscis' + tag] = bysub(['pm'], s)
    groups['abdomen' + tag] = bysub(['ad'], s); groups['haltere' + tag] = bysub(['hm'], s)
    groups['T1' + tag] = bysub(['fl'], s); groups['T2' + tag] = bysub(['ml'], s); groups['T3' + tag] = bysub(['hl'], s)
groups['bristle head'] = pick('BM_.*'); groups['wind'] = pick('JO-(C|E|F).*'); groups['sound'] = pick('JO-(A|B).*')
groups['sugar'] = pick('LB3.*|TPMN.*|SNta.*'); groups['smell'] = [int(x) for x in a.n[a['class'] == 'olfactory'].values]
groups['leg bristle'] = [int(x) for x in a.n[(a.superclass == 'vnc_sensory') & (a.subclass.isin(['leg bristle', 'leg', 'mechanosensory bristle']))].values]
groups['wing bristle'] = [int(x) for x in a.n[(a.superclass == 'vnc_sensory') & (a.subclass.isin(['wing bristle', 'wing', 'notum', 'haltere']))].values]
groups['small object'] = pick('LC10[a-e].*|LC1[12].*'); groups['loom'] = pick('LC4|LPLC[12]|LC6|LC16')
groups['courtship'] = pick('pC1.*|pIP10|P1_.*|pMP2'); groups['walk'] = pick('DNa0[12]|DNb0[12]|MDN|DNp09|BPN|DNg1[0-9]')
groups['escape'] = pick('DNp01|DNp0[2-9]|DNp1[0-1]|GF'); groups['clock'] = pick('.*LN[vd].*|DN1.*|DN3.*')
# the fly's own directions, from the two eyes: forward is where both look, and the line between them is its left
sky = np.random.default_rng(3).normal(size=(4000, 3)); sky /= np.linalg.norm(sky, axis=1, keepdims=True)
print(' he can see about', round(float((( sky @ axes.T) > np.cos(np.radians(6))).any(1).mean()) * 100), 'per cent of all directions')
eyeL = lamina[cols[:, 2] == 1].mean(0); eyeR = lamina[cols[:, 2] == 2].mean(0)
gazeL = axes[cols[:, 2] == 1].mean(0); gazeR = axes[cols[:, 2] == 2].mean(0)
unit = lambda v: (v / np.linalg.norm(v)).round(4).tolist()
fwd = unit(gazeL / np.linalg.norm(gazeL) + gazeR / np.linalg.norm(gazeR)); left = unit(gazeL / np.linalg.norm(gazeL) - gazeR / np.linalg.norm(gazeR))
head = ((eyeL + eyeR) / 2).round(2).tolist()
brain = np.array([centre[n] for n in a.n[a.superclass.fillna('').str.startswith(('cb', 'ol'))].values if n in centre]).mean(0)
cord = np.array([centre[n] for n in a.n[a.superclass.fillna('').str.startswith('vnc')].values if n in centre]).mean(0)
frame = dict(forward=fwd, left=left, up=unit(np.cross(fwd, left)), head=head, brain=brain.round(2).tolist(), cord=cord.round(2).tolist(),
             eyeL=eyeL.round(2).tolist(), eyeR=eyeR.round(2).tolist(), gazeL=unit(gazeL), gazeR=unit(gazeR))
print(' frame', json.dumps(frame))
json.dump({'frame': frame, 'columns': [[*c, *np.round(v, 4).tolist(), *m] for c, v, m in zip(cols.tolist(), axes, members)], 'groups': groups},
          open(work + '/world.json', 'w'), separators=(',', ':'))
open(out + '/world.json.gz', 'wb').write(gzip.compress(open(work + '/world.json', 'rb').read(), 9))

if ONLY == 'world': sys.exit(0)
meta = dict(cells=len(a), points=int(n), branches=int(len(sel)), scale=SCALE, escapes=esc,
            drawn=int(drawn.sum()), origin=[round(float(x) / 1000, 3) for x in lo], size=[round(float(x) / 1000, 3) for x in (hi - lo)],
            types=list(types), classes=list(classes))
open(out + '/meta.json.gz', 'wb').write(gzip.compress(json.dumps(meta, separators=(',', ':')).encode(), 9))
np.save(work + '/packed-q.npy', q); np.save(work + '/packed-kept.npy', kept); np.save(work + '/packed-cell.npy', np.repeat(cellof[sel].astype('i8'), kept).astype('u4'))
np.save(work + '/packed-dist.npy', pts[:, 3]); json.dump(meta, open(work + '/meta.json', 'w'))
for f in ['shape.bin', 'branch.bin', 'cells.bin', 'world.json.gz', 'meta.json.gz']: print(f, round(os.path.getsize(out + '/' + f) / 1e6, 2), 'MB')
