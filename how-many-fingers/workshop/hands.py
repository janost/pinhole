"""Builds every hand in the piece from one: the left hand of the MakeHuman base mesh, which is CC0.
Usage: hands.py <folder with base.obj, default.mhskel, default_weights.mhw> <output folder> [preview folder]
Units are decimetres. x points to the thumb, y to the fingertips, z out of the back of the hand. The wrist is the origin."""
import json, sys, numpy as np, numba as nb
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
import fast_simplification as fs
import meshlib as L
L.D = sys.argv[1] + '/'; OUT = sys.argv[2] + '/'; PRE = sys.argv[3] + '/' if len(sys.argv) > 3 else None
norm = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True)
CELL = .0075

# ---- the source hand -------------------------------------------------------------------------------------------------
V, G = L.load(); SK = json.load(open(L.D + 'default.mhskel')); WT = json.load(open(L.D + 'default_weights.mhw'))['weights']
J = {k: V[v].mean(0) for k, v in SK['joints'].items()}; jt = lambda b, e='head': J[f'{b}.L____{e}']
w = jt('wrist'); y = norm(jt('finger3-1') - w); x = jt('finger2-1') - jt('finger5-1'); x = norm(x - x @ y * y); B = np.stack([x, y, np.cross(x, y)])
BONES = ['lowerarm01', 'lowerarm02', 'wrist'] + ['metacarpal%d' % k for k in range(1, 5)] + ['finger%d-%d' % (f, s) for f in range(1, 6) for s in range(1, 4)]
w0 = np.zeros((len(V), len(BONES)))
for i, b in enumerate(BONES):
    for k, a in WT[b + '.L']: w0[k, i] = a
F = [f for f in G['body'] if min(w0[f].sum(1)) > .3]; v, f, u = L.compact(V, F); w0 = w0[u]; v = (v - w) @ B.T
JO = {b: ((jt(b) - w) @ B.T, (jt(b, 'tail') - w) @ B.T) for b in BONES}

def straighten(p):
    """The arm leaves the wrist at an angle. This puts it on the y axis."""
    t = np.minimum(p[..., 1], 0); q = p.copy(); k = t / -2.192; e = np.clip(-t / .25, 0, 1); e = e * e * (3 - 2 * e)
    q[..., 0] -= .115 * k * e; q[..., 2] += .553 * k * e; return q
v = straighten(v)
pts, faces, wt = v, f, w0
for _ in range(2):   # weights ride along as extra coordinates
    n = len(pts); parts = [L.catmull(np.pad(c, ((0, 0), (0, 3 - c.shape[1]))), faces) for c in [pts] + [wt[:, i:i + 3] for i in range(0, wt.shape[1], 3)]]
    pts, faces = parts[0]; wt = np.concatenate([p[0] for p in parts[1:]], 1)[:, :len(BONES)]
SRC, SRCF, SRCW = pts, L.tri(faces), wt / wt.sum(1, keepdims=True); SRCN = L.normals(SRC, SRCF); TREE = cKDTree(SRC)
print('source', SRC.shape, SRCF.shape, SRC.min(0), SRC.max(0))

# ---- distance grids --------------------------------------------------------------------------------------------------
@nb.njit(fastmath=True)
def closest(apx, apy, apz, abx, aby, abz, acx, acy, acz):
    """Barycentric weights of b and c at the point of triangle a, a+ab, a+ac that is closest to a+ap."""
    d1 = abx * apx + aby * apy + abz * apz; d2 = acx * apx + acy * apy + acz * apz
    if d1 <= 0 and d2 <= 0: return 0., 0.
    bb = abx * abx + aby * aby + abz * abz; bc = abx * acx + aby * acy + abz * acz; cc = acx * acx + acy * acy + acz * acz; d3 = d1 - bb; d4 = d2 - bc
    if d3 >= 0 and d4 <= d3: return 1., 0.
    vc = d1 * d4 - d3 * d2
    if vc <= 0 and d1 >= 0 and d3 <= 0: return d1 / (d1 - d3), 0.
    d5 = d1 - bc; d6 = d2 - cc
    if d6 >= 0 and d5 <= d6: return 0., 1.
    vb = d5 * d2 - d1 * d6
    if vb <= 0 and d2 >= 0 and d6 <= 0: return 0., d2 / (d2 - d6)
    va = d3 * d6 - d5 * d4
    if va <= 0 and d4 - d3 >= 0 and d5 - d6 >= 0: t = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return 1 - t, t
    k = 1 / (va + vb + vc); return vb * k, vc * k
@nb.njit(fastmath=True)
def splat(P, N, T, lo, h, n, band):
    d = np.full((n[0], n[1], n[2]), np.float32(9.)); s = np.zeros((n[0], n[1], n[2]), np.float32)
    for t in range(len(T)):
        A, Bb, C = T[t]; ax, ay, az = P[A, 0], P[A, 1], P[A, 2]; bx, by, bz = P[Bb, 0] - ax, P[Bb, 1] - ay, P[Bb, 2] - az; cx, cy, cz = P[C, 0] - ax, P[C, 1] - ay, P[C, 2] - az
        r = [0] * 6
        for k in range(3):
            l = min(P[A, k], P[Bb, k], P[C, k]) - band; g = max(P[A, k], P[Bb, k], P[C, k]) + band; r[k] = max(0, int((l - lo[k]) / h) + 1); r[k + 3] = min(n[k] - 1, int((g - lo[k]) / h))
        for i in range(r[0], r[3] + 1):
            for j in range(r[1], r[4] + 1):
                for k in range(r[2], r[5] + 1):
                    px, py, pz = lo[0] + i * h - ax, lo[1] + j * h - ay, lo[2] + k * h - az; u, v = closest(px, py, pz, bx, by, bz, cx, cy, cz)
                    qx = px - u * bx - v * cx; qy = py - u * by - v * cy; qz = pz - u * bz - v * cz; e = np.sqrt(qx * qx + qy * qy + qz * qz)
                    if e < d[i, j, k]:
                        z = 1 - u - v; d[i, j, k] = e
                        s[i, j, k] = 1. if qx * (z * N[A, 0] + u * N[Bb, 0] + v * N[C, 0]) + qy * (z * N[A, 1] + u * N[Bb, 1] + v * N[C, 1]) + qz * (z * N[A, 2] + u * N[Bb, 2] + v * N[C, 2]) >= 0 else -1.
    return d, s
def cap(P, T):
    """Closes the open end of the arm."""
    E = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); S = {(a, b) for a, b in E}; o = [(a, b) for a, b in S if (b, a) not in S]
    c = P[[a for a, _ in o]].mean(0); return np.concatenate([P, [c]]), np.concatenate([T, [[b, a, len(P)] for a, b in o]])
def grid(P, T, band=.03, pad=.12):
    P, T = cap(P, T); N = L.normals(P, T); lo = P.min(0) - pad; n = np.ceil((P.max(0) + pad - lo) / CELL).astype(int)
    d, s = splat(P, N, T.astype(np.int64), lo, CELL, n, band); known = d < band
    lab, _ = ndi.label(~known); out = lab == lab[0, 0, 0]; sg = np.where(known, s, np.where(out, 1, -1)); far = np.where(sg > 0, ndi.distance_transform_edt(sg > 0), -ndi.distance_transform_edt(sg < 0)) * CELL
    return lo, np.where(known, d * sg, far).astype(np.float32)
hand = grid(SRC, SRCF)
def sample(g, p):
    lo, d = g; q = (p - lo) / CELL; sh = p.shape[:-1]; e = np.maximum(0, np.maximum(-q, q - (np.array(d.shape) - 1))) * CELL
    return ndi.map_coordinates(d, q.reshape(-1, 3).T, order=1, mode='nearest').reshape(sh) + np.linalg.norm(e, axis=-1)
smin = lambda a, b, k: np.minimum(a, b) - np.maximum(k - np.abs(a - b), 0) ** 2 / (4 * k)
smax = lambda a, b, k: -smin(-a, -b, k)

# ---- parts -----------------------------------------------------------------------------------------------------------
APEX = np.array([-.05, .1]); fing = lambda k: [JO[f'finger{k}-1'][0], JO[f'finger{k}-2'][0], JO[f'finger{k}-3'][0], JO[f'finger{k}-3'][1]]
CH = {k: np.array(fing(k)) for k in range(1, 6)}
def tipfix(k):   # the skeleton stops short of the skin
    c = CH[k]; d = norm(c[3] - c[2]); m = SRCW[:, BONES.index(f'finger{k}-3')] > .5; c[3] = c[2] + d * ((SRC[m] - c[2]) @ d).max()
for k in CH: tipfix(k)
ang = lambda p: np.arctan2(p[..., 0] - APEX[0], p[..., 1] - APEX[1])
PH = {k: float(ang(CH[k][0])) for k in CH}
def dorsal(k):
    """Which way the back of finger k faces: the nail's own normal, squared up to the finger."""
    c = CH[k]; d = norm(c[3] - c[2]); m = SRCW[:, BONES.index(f'finger{k}-3')] > .9; p = SRC[m] - c[2]; r = p - np.outer(p @ d, d); t = p @ d / np.linalg.norm(c[3] - c[2]); mid = (t > .45) & (t < .9)
    q = r[mid] - r[mid].mean(0); e, U = np.linalg.eigh(q.T @ q); a = U[:, np.argsort(e)[1]]   # the thin way through the tip
    return a if a[0 if k == 1 else 2] > 0 else -a
DOR = {k: dorsal(k) for k in CH}
print('angles', {k: round(np.degrees(a), 1) for k, a in PH.items()}, 'dorsal', {k: np.round(a, 2) for k, a in DOR.items()})

def segd(p, a, b): ab = b - a; t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(p - a - t[..., None] * ab, axis=-1)
def finger(p, k):
    """One finger by itself, carried on past its knuckle as a stump that goes inside the palm."""
    c = CH[k]; d = norm(c[1] - c[0]); t = (p - c[0]) @ d; cut = .125; b = np.maximum(cut - t, 0); q = p + b[..., None] * d + (b * (.05 + .4 * b))[..., None] * DOR[k]; e = sample(hand, q) + b * (.1 + .6 * b)
    mine = np.min([segd(q, c[i], c[i + 1]) for i in range(3)], 0); oth = np.min([segd(q, CH[j][i], CH[j][i + 1]) for j in CH if j != k for i in range(3)], 0)
    e = np.maximum(e, (mine - oth) * .5); return smax(e, -(t + .2), .05)
def palm(p, r1=.055):
    r = np.hypot(p[..., 0] - APEX[0], p[..., 1] - APEX[1]); a = ang(p); K = np.array([5, 4, 3, 2]); ra = np.array([np.hypot(*(CH[k][0][:2] - APEX)) for k in K]); rk = np.interp(a, [PH[k] for k in K], ra) + r1
    th = np.clip((a - np.radians(27)) / .2, 0, 1) + (p[..., 1] < .2); return smax(sample(hand, p), (r - rk) - th * 9, .03)

# ---- a hand with any number of fingers ---------------------------------------------------------------------------------
A0, A1 = -np.radians(33), np.radians(27)
def rotz(a): c, s = np.cos(a), np.sin(a); return np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])   # turns y towards x by a
class Fan:
    """`src` lists which finger to use, little side first. The palm opens like a fan to make room and the thumb moves over."""
    def __init__(s, src, step, spread=0, length=None):
        m = len(src); W = m * step; s.src = src; s.lo, s.hi = -W / 2 - .05 + (A0 + A1) / 2 * 0, W / 2 - .05; s.phi = s.lo + step * (np.arange(m) + .5)
        s.k = W / (A1 - A0); s.len = length or [1] * m; s.M = []
        for i, k in enumerate(src):
            R = rotz(s.phi[i] - PH[k]); a3 = np.array([*APEX, 0]); mcp = R @ (CH[k][0] - a3) + a3
            d = R @ norm(CH[k][3] - CH[k][0]); yaw = np.arctan2(d[0], d[1]); want = s.phi[i] * (1 if spread else .72) + spread * 0; R2 = rotz(want - yaw) @ R; s.M.append((R2, mcp, CH[k][0], s.len[i]))
        t = s.hi - A1; s.TR = rotz(t); s.thumb = lambda p: (p - np.array([*APEX, 0])) @ s.TR.T + np.array([*APEX, 0])
    def inv(s, i, p): R, m, o, l = s.M[i]; return (p - m) @ R / l + o
    def fwd(s, i, p): R, m, o, l = s.M[i]; return (p - o) * l @ R.T + m
    def unwarp(s, p):
        a = ang(p); r = np.hypot(p[..., 0] - APEX[0], p[..., 1] - APEX[1]); lo, hi = s.lo, s.hi; b = np.where(a < lo, a - lo + A0, np.where(a > hi, a - hi + A1, A0 + (a - lo) / (hi - lo) * (A1 - A0)))
        e = np.clip((p[..., 1] - .0) / .45, 0, 1); e = e * e * (3 - 2 * e); b = a + (b - a) * e; q = p.copy(); q[..., 0] = APEX[0] + r * np.sin(b); q[..., 1] = APEX[1] + r * np.cos(b); return np.where(p[..., 1:2] < .02, p, q)
    def soft(s, p):
        a = ang(p); r = np.hypot(p[..., 0] - APEX[0], p[..., 1] - APEX[1]); rk = np.interp(a, s.phi, [np.hypot(*(m[1][:2] - APEX)) for m in s.M]); return np.clip((.09 - (r - rk)) / .05, 0, 1) * np.clip((r - rk + .35) / .1, 0, 1) * np.clip((s.hi - a) / .1, 0, 1) * (p[..., 1] > .2)
    def sdf(s, p):
        d = palm(s.unwarp(p))
        for i, k in enumerate(s.src):
            q = s.inv(i, p); near = np.linalg.norm(q - CH[k].mean(0), axis=-1) < .75; e = np.full(d.shape, 9., np.float32); e[near] = finger(q[near], k) * s.len[i]; d = smin(d, e, .05)
        return d
def nets(sdf, lo, hi, cell, soft=None):
    n = np.ceil((np.array(hi) - lo) / cell).astype(int); g = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * cell for i in range(3)], indexing='ij'), -1); d = np.concatenate([sdf(c) for c in np.array_split(g, 12)]).astype(np.float32)
    gr = np.sqrt(sum(a * a for a in np.gradient(d, cell))); d = d / np.clip(ndi.gaussian_filter(gr, 1.5), .4, 3)
    if soft: m = np.concatenate([soft(c) for c in np.array_split(g, 12)]); d = d + (ndi.gaussian_filter(d, 2.2) - d) * m   # irons out the joins
    P, Q = surface(d); T = np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]]); return P * cell + lo, T, (np.array(lo, float), d, cell)
@nb.njit
def surface(d):
    nx, ny, nz = d.shape; idx = np.full(d.shape, -1, np.int64); P = []; Q = []
    for i in range(nx - 1):
        for j in range(ny - 1):
            for k in range(nz - 1):
                c = 0; s0 = 0.; s1 = 0.; s2 = 0.
                for q in range(8):
                    a = d[i + (q & 1), j + (q >> 1 & 1), k + (q >> 2)]
                    for b in (1, 2, 4):
                        if q & b: continue
                        r = q | b; e = d[i + (r & 1), j + (r >> 1 & 1), k + (r >> 2)]
                        if (a < 0) != (e < 0): t = a / (a - e); s0 += (q & 1) + (t if b == 1 else 0); s1 += (q >> 1 & 1) + (t if b == 2 else 0); s2 += (q >> 2) + (t if b == 4 else 0); c += 1
                if c: idx[i, j, k] = len(P); P.append((i + s0 / c, j + s1 / c, k + s2 / c))
    for i in range(1, nx - 1):
        for j in range(1, ny - 1):
            for k in range(1, nz - 1):
                a = d[i, j, k] < 0
                if a != (d[i + 1, j, k] < 0): q = (idx[i, j - 1, k - 1], idx[i, j, k - 1], idx[i, j, k], idx[i, j - 1, k]); Q.append(q if a else q[::-1])
                if a != (d[i, j + 1, k] < 0): q = (idx[i - 1, j, k - 1], idx[i - 1, j, k], idx[i, j, k], idx[i, j, k - 1]); Q.append(q if a else q[::-1])
                if a != (d[i, j, k + 1] < 0): q = (idx[i - 1, j - 1, k], idx[i, j - 1, k], idx[i, j, k], idx[i - 1, j, k]); Q.append(q if a else q[::-1])
    return np.array(P), np.array(Q)

class Burst:
    """Fingers all the way round a flat palm. `gap` leaves room at the bottom for an arm."""
    def __init__(s, n, R, gap=0, k=3, thick=.13):
        s.src = [k] * n; s.R = R; s.arm = gap > 0; s.c = np.array([0, R + .22 if s.arm else 0, 0]); s.th = thick; a = (np.arange(n) + .5) / n * (2 * np.pi - gap) + gap / 2 + np.pi; s.M = []; s.phi = a
        for i in range(n):
            d = norm(CH[k][3] - CH[k][0]); l = 1.0 - (.12 * (i % 2) if not s.arm else .0); s.M.append((rotz(a[i]) @ rotz(-np.arctan2(d[0], d[1])), s.c + [np.sin(a[i]) * (R - .07), np.cos(a[i]) * (R - .07), 0], CH[k][0], l))
    inv, fwd = Fan.inv, Fan.fwd
    def soft(s, p): q = p - s.c; return np.clip((s.R + .13 - np.hypot(q[..., 0], q[..., 1])) / .06, 0, 1) * (p[..., 1] > .1 if s.arm else 1)
    def sdf(s, p):
        q = p - s.c; r = np.hypot(q[..., 0], q[..., 1]); f = r / s.R; n = len(s.src); t = np.arctan2(q[..., 0], q[..., 1]); m = np.cos((t - s.phi[0]) * (n if not s.arm else 2 * np.pi / (s.phi[1] - s.phi[0]))) * (1 - np.clip(np.abs(np.angle(np.exp(1j * (t - np.pi)))) < s.phi[0] - np.pi, 0, 1))
        rim = np.clip((f - .3) / .5, 0, 1); rim = rim * rim * (3 - 2 * rim); z = q[..., 2]; back = z > 0; z = z - np.where(back, .022 * m * rim * np.exp(-((f - .75) / .3) ** 2), -.03 * (.55 + .45 * m) * np.exp(-((f - .78) / .2) ** 2) + .05 * np.exp(-(f / .5) ** 2) * s.R / .5)
        w = s.th * (1.25 - .3 * f * f); R = s.R * (.93 + .05 * m); d = np.sqrt(np.maximum(r - R + w, 0) ** 2 + z * z) - w
        if s.arm: d = smin(d, smax(sample(hand, p), p[..., 1] - .32, .2), .16)
        for i, k in enumerate(s.src):
            q = s.inv(i, p); near = np.linalg.norm(q - CH[k].mean(0), axis=-1) < .75; e = np.full(d.shape, 9., np.float32); e[near] = finger(q[near], k) * s.M[i][3]; d = smin(d, e, .09)
        return d

KID = .32
waist = lambda p: sample(hand, p) + np.maximum(-.12 - p[..., 1], 0) ** 1.5 * .3   # a wrist that narrows to the width of a fingertip
class Tree:
    """The ordinary hand, with a smaller wrist coming out of the end of every finger. Another copy fits on each wrist, for ever."""
    def __init__(s, stubs=True):
        s.kids = []; s.stubs = stubs
        for k in (1, 5, 4, 3, 2): c = CH[k]; d = norm(c[3] - c[2]); z = norm(DOR[k] - DOR[k] @ d * d); s.kids.append((c[3] + d * .05, np.stack([np.cross(d, z), d, z])))
    def sdf(s, p):
        d = smax(waist(p), -p[..., 1] - .6, .12)
        for o, R in s.kids if s.stubs else ():
            q = (p - o) @ R.T / KID; near = np.abs(q).max(-1) < 1.6; e = np.full(d.shape, 9., np.float32); q = q[near]; t = q[:, 1] + .6; e[near] = smax(np.maximum(waist(q) + .10 * np.maximum(t, 0), -t - .5), t - .3, .05) * KID; d = smin(d, e, .06)
        return d

# ---- rigs ------------------------------------------------------------------------------------------------------------
# Bones: 0 far half of the arm, 1 near half, 2 palm, then four for each digit: metacarpal and three phalanges. A thumb has no metacarpal of its own, so that one stays with the palm.
def digit(k, f=lambda p: p, turn=np.eye(3)):
    c = np.array([f(q) for q in CH[k]]); mc = f(JO['metacarpal%d' % max(1, k - 1)][0]) if k > 1 else c[0]; return dict(joints=np.vstack([[mc], c]), dorsal=norm(turn @ DOR[k]), thumb=k == 1)
def frame(D):
    """Finger coordinates: which phalanx and how far along it, and the offsets to the side and to the back."""
    c = D['joints'][1:]; return c, D['dorsal']
def coords(P, D):
    c, dr = frame(D); best = np.full(len(P), 9.); u = np.zeros(len(P)); a = np.zeros(len(P)); b = np.zeros(len(P))
    for i in range(3):
        ab = c[i + 1] - c[i]; l = ab @ ab; t = (P - c[i]) @ ab / l; tc = np.clip(t, -.5 if i == 0 else 0, 1); q = P - c[i] - tc[:, None] * ab; e = np.linalg.norm(q, axis=1); m = e < best; d = norm(ab); dd = norm(dr - dr @ d * d); lat = np.cross(d, dd)
        best = np.where(m, e, best); u = np.where(m, i + tc, u); a = np.where(m, q @ lat, a); b = np.where(m, q @ dd, b)
    return a, b, u, best
def srcweights(P):
    d, i = TREE.query(P, k=3); w = 1 / (d + 1e-4); return (SRCW[i] * (w / w.sum(1, keepdims=True))[..., None]).sum(1)
IX = {b: i for i, b in enumerate(BONES)}
def rig_source(P):
    s = srcweights(P); W = np.zeros((len(P), 3 + 4 * 5)); W[:, 0] = s[:, 0]; W[:, 1] = s[:, 1]; W[:, 2] = s[:, 2]
    for k in range(1, 6):
        o = 3 + 4 * (k - 1)
        if k > 1: W[:, o] = s[:, IX[f'metacarpal{k - 1}']]
        for j in range(3): W[:, o + 1 + j] = s[:, IX[f'finger{k}-{j + 1}']]
    return W
def rig_variant(P, H, digits):
    """The same weights, looked up where each part came from."""
    fan = isinstance(H, Fan); m = len(H.src); off = 1 if fan else 0; dp = palm(H.unwarp(P)) if fan else np.full(len(P), 0.); D = np.stack([finger(H.inv(i, P), k) * H.M[i][3] for i, k in enumerate(H.src)]); best = D.argmin(0); df = D.min(0)
    if not fan: r = np.linalg.norm((P - H.c)[:, :2], axis=1); dp = np.where(r < H.R + .02, 0, .2)
    mix = np.clip(.5 + (dp - df) / .08, 0, 1); W = np.zeros((len(P), 3 + 4 * (m + off))); s = srcweights(H.unwarp(P) if fan else P); arm = np.clip(-P[:, 1] / .12, 0, 1) if fan or H.arm else np.zeros(len(P))
    keep = (1 - mix)[:, None]
    W[:, :3] += s[:, :3] * keep if fan else np.stack([s[:, 0] * arm, s[:, 1] * arm, 1 - (s[:, 0] + s[:, 1]) * arm], 1) * keep
    if fan:
        for j in range(3): W[:, 4 + j] += s[:, IX[f'finger1-{j + 1}']] * keep[:, 0]
        rest = sum(s[:, IX[f'metacarpal{k}']] for k in range(1, 5)) + sum(s[:, IX[f'finger{k}-{j}']] for k in range(2, 6) for j in range(1, 4)); a = ang(P); i = np.interp(a, H.phi, np.arange(m)); i0 = np.floor(i).astype(int); i1 = np.minimum(i0 + 1, m - 1); q = i - i0; n = np.arange(len(P))
        np.add.at(W, (n, 3 + 4 * (i0 + 1)), rest * (1 - q) * keep[:, 0]); np.add.at(W, (n, 3 + 4 * (i1 + 1)), rest * q * keep[:, 0])
    for i, k in enumerate(H.src):
        t = best == i; q = srcweights(H.inv(i, P[t])); o = 3 + 4 * (i + off); f = np.stack([q[:, IX[f'finger{k}-{j}']] for j in range(1, 4)], 1); g = np.clip(1 - f.sum(1), 0, 1); W[t, o:o + 1] += (g * mix[t])[:, None] if fan else 0; W[t, 2] += 0 if fan else g * mix[t]; W[t, o + 1:o + 4] += f * mix[t][:, None]
    return W / W.sum(1, keepdims=True)

# ---- light that each point can see, and how thick the hand is under it -----------------------------------------------------
@nb.njit(fastmath=True, parallel=True)
def shade(P, N, lo, d, h, dirs):
    n0, n1, n2 = d.shape; ao = np.zeros(len(P)); th = np.zeros(len(P))
    def at(x, y, z):
        x = min(max((x - lo[0]) / h, 0.), n0 - 1.001); y = min(max((y - lo[1]) / h, 0.), n1 - 1.001); z = min(max((z - lo[2]) / h, 0.), n2 - 1.001); i = int(x); j = int(y); k = int(z); x -= i; y -= j; z -= k
        return ((d[i, j, k] * (1 - x) + d[i + 1, j, k] * x) * (1 - y) + (d[i, j + 1, k] * (1 - x) + d[i + 1, j + 1, k] * x) * y) * (1 - z) + ((d[i, j, k + 1] * (1 - x) + d[i + 1, j, k + 1] * x) * (1 - y) + (d[i, j + 1, k + 1] * (1 - x) + d[i + 1, j + 1, k + 1] * x) * y) * z
    for v in nb.prange(len(P)):
        a = 0.; tw = 0.
        for q in range(len(dirs)):
            dx, dy, dz = dirs[q]; c = dx * N[v, 0] + dy * N[v, 1] + dz * N[v, 2]
            if c < .05: continue
            t = .025; hit = 9.
            for _ in range(40):
                e = at(P[v, 0] + N[v, 0] * .012 + dx * t, P[v, 1] + N[v, 1] * .012 + dy * t, P[v, 2] + N[v, 2] * .012 + dz * t)
                if e < .002: hit = t; break
                t += max(e, .012)
                if t > 1.1: break
            tw += c; a += c * (1 - np.exp(-hit * 3.2) if hit < 9 else 1.)
        ao[v] = a / max(tw, 1e-6); t = .03
        while t < .6 and at(P[v, 0] - N[v, 0] * t, P[v, 1] - N[v, 1] * t, P[v, 2] - N[v, 2] * t) < 0: t += .008
        th[v] = t
    return ao, th
g = (1 + 5 ** .5) / 2; i = np.arange(96) + .5; ph = np.arccos(1 - 2 * i / 96); tt = 2 * np.pi * i / g; DIRS = np.stack([np.cos(tt) * np.sin(ph), np.sin(tt) * np.sin(ph), np.cos(ph)], 1)

# ---- output ------------------------------------------------------------------------------------------------------------
BLOB = []; META = {}; size = 0; SC = 2.7
def put(a):
    global size; b = a.tobytes(); b += b'\0' * (-len(b) % 4); o = size; BLOB.append(b); size += len(b); return o
def emit(name, P, T, W, digits, g, lods, extra=None):
    N = L.normals(P, T); ao, th = shade(P, N, g[0], g[1].astype(np.float32), g[2], DIRS); C = [coords(P, D) for D in digits]; ph = np.stack([W[:, 4 + 4 * i:7 + 4 * i].sum(1) for i in range(len(digits))], 1); own = np.stack([c[3] for c in C], 1).argmin(1); on = ph.max(1) > .25
    A, Bc, U = [np.stack([c[j] for c in C], 1)[np.arange(len(P)), own] for j in range(3)]; tree = cKDTree(P); out = []
    o = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, o, 1); w4 /= w4.sum(1, keepdims=True)
    for n in lods:
        if n < len(T): p, t = fs.simplify(P.astype(np.float32), T.astype(np.int32), target_count=n, agg=4 if n > 3000 else 6); _, i = tree.query(p); p = p.astype(float)
        else: p, t, i = P, T, np.arange(len(P))
        nn = N[i] if n > 1500 else norm(N[i] * .6 + L.normals(p, t) * .4); q = np.round(w4[i] * 255).astype(int); q[:, 0] += 255 - q.sum(1)
        vb = np.zeros(len(p), dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('c', 'i1', 4), ('b', 'u1', 4), ('w', 'u1', 4)]); vb['p'][:, :3] = np.round(p / SC * 32767); vb['p'][:, 3] = np.clip(th[i] / .6, 0, 1) * 32767; vb['n'][:, :3] = np.round(nn * 127); vb['n'][:, 3] = np.round(ao[i] * 127)
        vb['c'][:, 0] = np.clip(np.round(A[i] / .2 * 127), -127, 127); vb['c'][:, 1] = np.clip(np.round(Bc[i] / .2 * 127), -127, 127); vb['c'][:, 2] = np.round(np.clip(U[i], -.5, 3) / 3 * 127); vb['c'][:, 3] = own[i] + 1; vb['b'] = o[i]; vb['w'] = q
        # order the triangles for the vertex cache by walking the mesh along y
        k = np.argsort(p[t].mean(1)[:, 1]); t = t[k]; u, first = np.unique(t.ravel(), return_index=True); r = np.empty(len(p), int); r[u[np.argsort(first)]] = np.arange(len(u)); vv = vb[u[np.argsort(first)]]; out.append([put(vv), len(vv), put(r[t].astype('<u2').ravel()), t.size])
        print(name, n, len(vv), len(t))
    META[name] = dict(lods=out, digits=[dict(j=np.round(D['joints'], 4).tolist(), d=np.round(D['dorsal'], 4).tolist(), thumb=bool(D['thumb'])) for D in digits], **(extra or {}))
    if PRE:
        pic = []
        for R in [np.eye(3), np.diag([-1., 1, -1])]: pic.append(L.view(P, T, N, R, np.array([0, .65, 0]), 230, 520, 700, col=np.repeat(ao[:, None], 3, 1))); pic.append(L.view(P, T, N, R, np.array([0, .65, 0]), 230, 520, 700, col=np.stack([W[:, 0:2].sum(1), W[:, 2], (own * .618) % 1 * on], 1) * .8 + .2))
        L.Image.fromarray(np.concatenate(pic, 1)).save(PRE + name + '.png')

def make(name, H, lo, hi, cell, lods, extra=None):
    P, T, g = nets(H.sdf, np.array(lo, float), hi, cell, H.soft); digits = ([] if not isinstance(H, Fan) else [digit(1, lambda p: H.thumb(p), H.TR)]) + [digit(k, lambda p, i=i: H.fwd(i, p), H.M[i][0]) for i, k in enumerate(H.src)]
    for D in digits:
        if not D['thumb']: D['joints'][0] = [*(APEX if isinstance(H, Fan) else H.c[:2]), D['joints'][1][2]]
    emit(name, P, T, rig_variant(P, H, digits), digits, g, lods, extra)

if __name__ == '__main__':
    d5 = [digit(k) for k in (1, 5, 4, 3, 2)]; W5 = rig_source(SRC); o = np.r_[0:3, 3:7, 19:23, 15:19, 11:15, 7:11]   # thumb first, then from the little finger across, like the others
    emit('five', SRC, SRCF, W5[:, o], d5, (hand[0], hand[1], CELL), [26000, 9000, 2600, 800, 260, 90])
    for name, tr in ('tree', Tree()), ('bud', Tree(False)): P, T, g = nets(tr.sdf, np.array([-1.05, -.7, -.95]), [1.15, 2.1, .4], .0085); emit(name, P, T, rig_source(P)[:, o], d5, g, [16000, 5000, 1500, 500, 170, 60], dict(kid=KID, kids=[dict(o=np.round(a, 4).tolist(), r=np.round(R, 4).tolist()) for a, R in tr.kids]))
    st = np.radians(13.6)
    make('six', Fan([5, 4, 3, 3, 2], st), [-1, -1.5, -.75], [1.15, 1.95, .35], .0095, [22000, 6000, 1500])
    make('seven', Fan([5, 4, 4, 3, 3, 2], st), [-1.1, -1.5, -.75], [1.25, 1.95, .35], .0095, [22000, 6000, 1500])
    make('fan', Burst(13, .52, gap=np.radians(95)), [-1.5, -1.5, -.45], [1.5, 2.2, .3], .0105, [24000, 7000, 2000, 700])
    make('daisy', Burst(12, .38), [-1.3, -1.3, -.45], [1.3, 1.3, .3], .0105, [12000, 3600, 1000, 340, 130])
    make('sun', Burst(24, .82, thick=.16), [-1.75, -1.75, -.45], [1.75, 1.75, .3], .0125, [18000, 6000])
    import gzip; blob = b''.join(BLOB); open(OUT + 'hands.bin', 'wb').write(gzip.compress(blob, 9)); json.dump(dict(scale=SC, stride=24, meshes=META), open(OUT + 'hands.json', 'w'), separators=(',', ':')); print('bytes', len(blob), len(gzip.compress(blob, 9)))
