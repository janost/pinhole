"""Clothes and hair. Nothing is sewn: the body is smoothed under the cloth, pushed out along its normals, and the step where a push ends is the edge of a garment.
Painting happens on the body as it stands (rest), the result is put into the hold (posed)."""
import sys; sys.path.insert(0, 'shop')
from hold import *
from look import normals
import scipy.sparse as sp, scipy.sparse.linalg as spl
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def smax(a, b, k): h = np.clip(.5 + .5 * (a - b) / k, 0, 1); return b * (1 - h) + a * h + k * h * (1 - h)
def smin(a, b, k): return -smax(-a, -b, k)

GROUPS = {'hips': r'root|pelvis|spine05', 'belly': r'spine04|spine03', 'chest': r'spine02|spine01|breast', 'neck': r'neck', 'clav': r'clavicle|shoulder01', 'uarm': r'upperarm', 'farm': r'lowerarm', 'hand': r'wrist|metacarpal|finger', 'thigh': r'upperleg', 'shin': r'lowerleg', 'foot': r'foot|toe', 'head': r'.*'}
BONES = ['hips', 'belly', 'chest', 'neck', 'head'] + [k + s for k in ('clav', 'uarm', 'farm', 'hand', 'thigh', 'shin', 'foot') for s in 'LR']
def group(k):
    s = k[-1] if k[-2:] in ('.L', '.R') else ''
    for g, r in GROUPS.items():
        if re.match(r, k): return g + s if g in ('clav', 'uarm', 'farm', 'hand', 'thigh', 'shin', 'foot') else g

def smooth(v, t, amount):
    """Implicit smoothing: amount is a length squared per vertex, 0 keeps a vertex where it is."""
    L = igl.cotmatrix(v, t); M = igl.massmatrix(v, t, igl.MASSMATRIX_TYPE_VORONOI); m = np.maximum(M.diagonal(), 1e-9)
    A = sp.identity(len(v), format='csc') - sp.diags(amount / m) @ L; return spl.splu(A.tocsc()).solve(v)

def garments(who):
    v, t, b, w, p = make(who); dress(who, p)
    W = np.zeros((len(v), len(BONES)))
    for k, lst in w.items():
        a = np.array(lst); np.add.at(W, (a[:, 0].astype(int), BONES.index(group(k))), a[:, 1])
    used = np.unique(t); m = -np.ones(len(v), int); m[used] = np.arange(len(used)); full = sp.lil_matrix((len(v), 1))
    # keep the full bone weights too, for posing the finished shape
    keys = list(w); F = np.zeros((len(v), len(keys)))
    for i, k in enumerate(keys): a = np.array(w[k]); F[a[:, 0].astype(int), i] = a[:, 1]
    V = v[used]; T = m[t]; F = F[used]; W = W[used]
    for _ in range(2):
        S, T2 = igl.loop_subdivision_matrix(len(V), T) if hasattr(igl, 'loop_subdivision_matrix') else (None, None)
        if S is None: S, T2 = subdivide(len(V), T, V)
        V = S @ V; F = S @ F; W = S @ W; T = T2
    F = np.maximum(F, 0); F /= F.sum(1, keepdims=True); W = np.maximum(W, 0); W /= W.sum(1, keepdims=True)
    return V, T, F, keys, W, b, p

def subdivide(n, T, V):
    """One step of Loop subdivision as a matrix."""
    E = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); opp = np.concatenate([T[:, 2], T[:, 0], T[:, 1]]); e, inv, cnt = np.unique(E, axis=0, return_inverse=True, return_counts=True); ne = len(e); inv = inv.ravel()
    rows, cols, val = [], [], []; bd = cnt == 1
    a = np.where(bd, .5, .375); rows += [np.arange(ne) + n] * 2; cols += [e[:, 0], e[:, 1]]; val += [a, a]
    keep = ~bd[inv]; rows.append(inv[keep] + n); cols.append(opp[keep]); val.append(np.full(keep.sum(), .125))
    deg = np.bincount(e.ravel(), minlength=n); be = e[bd]; onb = np.zeros(n, bool); onb[be.ravel()] = True
    beta = np.where(deg == 3, 3 / 16, 3 / (8 * np.maximum(deg, 1))); i = np.arange(n); rows.append(i); cols.append(i); val.append(np.where(onb, .75, 1 - deg * beta))
    for x, y in ((0, 1), (1, 0)):
        k = ~onb[e[:, x]]; rows.append(e[k, x]); cols.append(e[k, y]); val.append(beta[e[k, x]])
        k = bd; rows.append(e[k, x]); cols.append(e[k, y]); val.append(np.full(k.sum(), .125))
    S = sp.csr_matrix((np.concatenate(val), (np.concatenate(rows), np.concatenate(cols))), (n + ne, n)); m = len(T); ab, bc, ca = inv[:m] + n, inv[m:2 * m] + n, inv[2 * m:] + n
    T2 = np.concatenate([np.stack(x, 1) for x in ((T[:, 0], ab, ca), (T[:, 1], bc, ab), (T[:, 2], ca, bc), (ab, bc, ca))]); return S, T2

def tube(V, w, a, b, radius, soft=.01):
    """Pushes a limb out to at least radius(t) from its axis a-b."""
    d = b - a; L = np.linalg.norm(d); d /= L; q = V - a; t = q @ d; r = q - t[:, None] * d; n = np.linalg.norm(r, axis=1); R = radius(np.clip(t / L, -.2, 1.2)); return V + (r / np.maximum(n, 1e-6)[:, None]) * ((smax(n, R, soft) - n) * w)[:, None]

def lathe(points, n=24):
    """A closed surface of revolution round z from (radius, z) points."""
    P = np.array(points); a = np.arange(n) * 2 * np.pi / n; v = np.stack([P[:, None, 0] * np.cos(a), P[:, None, 0] * np.sin(a), np.repeat(P[:, None, 1], n, 1)], -1).reshape(-1, 3); m = len(P); f = []
    for i in range(m - 1):
        for j in range(n): k = (j + 1) % n; f += [[i * n + j, i * n + k, (i + 1) * n + k], [i * n + j, (i + 1) * n + k, (i + 1) * n + j]]
    return v, np.array(f)
def ball(c, r, n=10, squash=(1, 1, 1)):
    a = np.linspace(0, np.pi, n); v, f = lathe(np.stack([np.sin(a) + 1e-5, -np.cos(a)], 1), 2 * n); return v * r * np.array(squash) + c, f

def shoe():
    n, m = 40, 36; q = np.linspace(0, 1, n); z = -.072 + .300 * q; end = np.sqrt(np.clip(1 - np.clip((.13 - q) / .13, 0, 1) ** 2, 0, 1)) * np.sqrt(np.clip(1 - np.clip((q - .78) / .22, 0, 1) ** 2.4, 0, 1))
    w = np.interp(q, [0, .12, .4, .68, .82, 1], [.033, .035, .036, .049, .043, .030]) * end + 1e-4; hgt = np.interp(q, [0, .1, .28, .42, .6, .8, 1], [.070, .088, .100, .078, .052, .040, .030]) * (.35 + .65 * end); cx = np.interp(q, [0, .5, 1], [0, .004, -.006])
    sole = np.interp(q, [0, .30, .32, .5, .62, .85, 1], [0, 0, .014, .012, .0, .002, .012]); a = np.arange(m) / m * 2 * np.pi; v = []
    for i in range(n):
        c, s_ = np.cos(a), np.sin(a); px = np.sign(c) * np.abs(c) ** .82 * w[i] * np.where(s_ < 0, 1., 1 - .35 * np.clip(s_, 0, 1) ** 2); py = np.where(s_ > 0, .022 + (hgt[i] - .022) * np.abs(s_) ** .9, .022 * (1 - np.abs(s_) ** .35)) ; welt = np.where((s_ < -.0) & (s_ > -.6), .0035, 0); v.append(np.stack([px * (1 + welt / np.maximum(w[i], .01)) + cx[i], sole[i] + py, np.full(m, z[i])], 1))
    v = np.concatenate(v); f = [];
    for i in range(n - 1):
        for j in range(m): k = (j + 1) % m; f += [[i * m + j, i * m + k, (i + 1) * m + k], [i * m + j, (i + 1) * m + k, (i + 1) * m + j]]
    return v, np.array(f)

def reach_out(P, o, d, tall=.006):
    """How far the surface is from o in the level direction d."""
    q = P - o; a = q @ d; side = np.abs(np.cross(q, d) @ np.array([0, 1, 0])); k = (np.abs(q[:, 1]) < tall) & (a > 0) & (side < .006) & (a < .3); return np.median(np.sort(a[k])[-6:]) if k.any() else .07

def tail_panel(P, sx, top, end, zc):
    n, m = 14, 30; phi0 = np.radians(1.5 if sx > 0 else -5); v = np.linspace(0, 1, m); out = []
    ang = np.linspace(0, np.radians(100), 40); R = np.zeros((m, 40)); ys = top + (end - top) * v; c = np.array([0, 0, zc])
    for i, y in enumerate(ys):
        for j, a in enumerate(ang): R[i, j] = reach_out(P, np.array([0, y, zc]), np.array([sx * np.sin(a), 0, -np.cos(a)]), .012) if y > top - .24 else 0
    R[:3] = np.maximum(R[:3], 0); R = np.maximum.accumulate(R, 0)
    from scipy.ndimage import gaussian_filter; top_ = gaussian_filter(R, (0, 3), mode='nearest') + .001; R = gaussian_filter(R, (2.2, 3), mode='nearest') + .012; k = ss(.02, .22, v)[:, None]; R = top_ * (1 - k) + R * k + (.011 * k if sx < 0 else 0)
    wide = np.radians(np.interp(v, [0, .12, .3, .6, .9, 1], [92, 80, 62, 48, 38, 30])); quad = []
    for th in (0, 1):
        for i in range(m):
            a = phi0 + (wide[i] - phi0) * np.linspace(0, 1, n); r = np.interp(a, ang, R[i]) + (.009 - .003 * v[i]) * (1 - th) * np.minimum(1, np.minimum(np.linspace(0, 1, n), 1 - np.linspace(0, 1, n)) * 8 + .25); r = r + .010 * v[i] * np.cos(a * 5)
            quad.append(np.stack([sx * np.sin(a) * r, np.full(n, ys[i] - .012 * np.sin(np.linspace(0, 1, n) * np.pi) * (i == m - 1)), zc - np.cos(a) * r], 1))
    V = np.concatenate(quad); f = []; k = n * m
    for i in range(m - 1):
        for j in range(n - 1): a, b, c_, d = i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j; f += [[a, c_, b], [a, d, c_]]; f += [[a + k, b + k, c_ + k], [a + k, c_ + k, d + k]]
    for i in range(m - 1):
        for j, w in ((0, 1), (n - 1, -1)): a, d = i * n + j, (i + 1) * n + j; f += [[a, a + k, d], [d, a + k, d + k]][::1] if w > 0 else [[a, d, a + k], [d, d + k, a + k]]
    for i, w in ((0, -1), (m - 1, 1)):
        for j in range(n - 1): a, b = i * n + j, i * n + j + 1; f += [[a, a + k, b], [b, a + k, b + k]] if w > 0 else [[a, b, a + k], [b, b + k, a + k]]
    f = np.array(f); f = f if sx < 0 else f[:, ::-1]; return V, f

def him():
    V, T, F, keys, W, b, p = garments('him'); J = lambda k: b[k]['head']; g = lambda *k: W[:, [BONES.index(i) for i in k]].sum(1)
    x, y, z = V.T; ax = np.abs(x); waist = J('spine04')[1] + .02; neck = J('neck01')[1]; ank = J('foot.L')[1]; hip = J('upperleg01.L')[1]; parts = []
    head = g('head'); legs = g('thighL', 'thighR', 'shinL', 'shinR'); feet = g('footL', 'footR'); hands = g('handL', 'handR'); arms = g('uarmL', 'uarmR', 'farmL', 'farmR'); torso = g('hips', 'belly', 'chest', 'clavL', 'clavR')
    N = normals(V, T); a1 = {s: J('wrist.' + s) - J('lowerarm01.' + s) for s in 'LR'}
    along = np.zeros(len(V)); side = np.where(x > 0, 0, 1)   # 1 at the wrist, 0 at the elbow
    for i, s in enumerate('LR'): u = a1[s] / np.linalg.norm(a1[s]); q = (V - J('wrist.' + s)) @ u; along = np.where(side == i, q, along)
    armish = arms + hands; sleeve = armish * (1 - ss(-.022, -.018, along)); cuff = armish * ss(-.022, -.018, along) * (1 - ss(-.001, .002, along)); body = np.clip(torso + arms - 0, 0, 1)
    collar_top = neck + .040 + .022 * ss(.03, -.06, z - J('neck01')[2]); onneck = (g('neck', 'chest', 'clavL', 'clavR', 'head') > .5) & (ax < .11)
    cloth = np.clip(torso + legs + g('neck') * (y < neck + .03), 0, 1)
    # what the cloth hides is smoothed away
    am = .0025 * np.clip(torso + legs * ss(hip - .22, hip - .04, y), 0, 1) * (1 - ss(neck - .03, neck + .05, y)) + .0004 * sleeve + .0002 * legs; am *= (1 - head)
    U = smooth(V, T, np.maximum(am, 1e-9))
    # trousers
    for s, sx in (('L', 1), ('R', -1)):
        a, k, f = J('upperleg01.' + s), J('lowerleg01.' + s), J('foot.' + s); lw = (g('thigh' + s, 'shin' + s) + g('foot' + s) * ss(ank - .005, ank + .02, y)); f2 = f + [0, -.0, .012]
        U = tube(U, np.clip(lw, 0, 1) * ss(hip + .02, hip - .1, y), a + [0, 0, .0], f2, lambda q: .094 - .020 * ss(0, .5, q) - .003 * ss(.6, 1, q))
        crease = np.exp(-((U[:, 0] - (a[0] + (f[0] - a[0]) * np.clip((a[1] - y) / (a[1] - f[1]), 0, 1))) / .012) ** 2) * lw * (z > a[2]) * ss(hip - .1, hip - .25, y); U[:, 2] += .006 * crease
        U = tube(U, g('uarm' + s) * sleeve, J('upperarm01.' + s), J('lowerarm01.' + s), lambda q: .050 - .003 * np.clip(q, 0, 1), .012)
        U = tube(U, g('farm' + s, 'hand' + s) * sleeve, J('lowerarm01.' + s), J('wrist.' + s), lambda q: .047 - .010 * np.clip(q, 0, 1), .012)
    N = normals(U, T)
    # thickness: coat, waistcoat, shirt, collar
    front = ss(0, .02, N[:, 2]) * ss(-.02, .02, z - J('spine02')[2]); top = neck - .005
    edge = np.interp(y, [waist - .12, waist - .02, waist + .03, waist + .16, top - .05, top + .03], [.17, .092, .078, .078, .060, .035])  # half the opening of the coat
    noface = (1 - ss(neck + .015, neck + .03, y)) * (1 - head); opening = front * noface * ss(.004, -.004, ax - edge); coat_low = np.where(front > .5, waist - .06 - .1 * ss(.06, .2, ax), waist - .13)   # the coat ends in front and runs on into the tails behind
    oncoat = np.clip(torso + sleeve + legs + g('neck'), 0, 1) * ss(coat_low - .004, coat_low + .004, y) * (1 - ss(-.004, .004, y - (neck + .014 + .022 * ss(.02, -.05, z - J('neck01')[2])))) * (1 - opening) * (1 - np.clip(hands * ss(-.022, -.018, along) + cuff, 0, 1)) * (1 - head)
    lapel = oncoat * front * ss(waist + .05, waist + .07, y) * ss(.006, 0, ax - edge - np.interp(y, [waist + .04, neck - .12, neck - .115, neck - .06, neck], [.0, .062, .045, .042, .03]))
    vest = opening * ss(waist - .055 + .05 * ss(.05, .0, ax), waist - .05 + .05 * ss(.05, .0, ax), y) * (1 - ss(-.003, .003, (y - (waist + .13)) - ax * 1.9)); shirt = opening + cuff
    collar = onneck * ss(top - .01, top, y) * (1 - ss(-.003, .003, y - collar_top)) * (1 - ss(.0, .3, head))
    h = .0165 * oncoat + .0035 * lapel + .0055 * opening + .004 * vest + .004 * cuff + .0055 * collar * (1 - oncoat) + .006 * np.clip(legs + torso, 0, 1) * (1 - oncoat) * (y < waist - .02)
    pads = np.exp(-((ax - .2) / .06) ** 2) * ss(neck - .12, neck - .04, y) * (torso + arms); h += .004 * pads
    # hair: parted on his left, combed over
    hc = J('head') + [0, .085, .012]; q = (V - hc); az = np.arctan2(q[:, 0], q[:, 2]); el = np.arctan2(q[:, 1], np.hypot(q[:, 0], q[:, 2])); line = np.interp(np.abs(az), [0, .5, .8, 1.15, 1.35, 1.62, 1.9, 2.3, 3.15], [.72, .70, .52, .35, -.18, -.12, -.36, -.62, -.72])
    ears = np.exp(-(((np.abs(az) - 1.62) / .2) ** 2 + ((el + .3) / .2) ** 2)); hair = head * ss(line - .03, line + .05, el); up = ss(.2, 1.1, el); part = np.exp(-((q[:, 0] - .034) / .006) ** 2) * ss(.6, .75, el) * ss(-.045, -.02, q[:, 2])
    comb = np.sin(q[:, 2] * 210 + q[:, 0] * 60 + 6 * np.sin(q[:, 0] * 28)) * ss(.25, .6, el) + .7 * np.sin(az * 34 + el * 9) * (1 - ss(.25, .6, el)); h += hair * (.0075 + .010 * up * ss(.05, -.05, q[:, 0]) + .006 * up * ss(-.02, .07, q[:, 2]) - .007 * part + .0013 * comb)
    P = U + N * h[:, None]
    # shoes
    for sd, sx in (('L', 1), ('R', -1)):
        f = J('foot.' + sd); u = J('toe2-1.' + sd) - f; yaw = np.degrees(np.arctan2(u[0], u[2])); sv, sf = shoe(); parts.append((sv * [sx, 1, 1] @ rot([0, 1, 0], yaw).T + [f[0], 0, f[2] - .012], sf[:, ::sx], 'foot' + sd))
    T = T[~((y < .052) & (feet > .5))[T].all(1)]
    # tails, buttons, bow tie
    for sx in (1, -1):
        for i in range(3):
            y0 = waist + .015 + .05 * i; e = np.interp(y0, [waist - .02, waist + .16], [.105, .10]) + .010 * i; r = P[(np.abs(P[:, 1] - y0) < .004) & (np.abs(P[:, 0] - sx * e) < .004)]; parts.append((*ball([sx * e, y0, r[:, 2].max()], .0095, 8, (1, 1, .55)), 'belly' if i < 1 else 'chest'))
    yb = neck - .016; zb = J('neck01')[2] + reach_out(P, np.array([0, yb, J('neck01')[2]]), np.array([0, 0, 1.])) + .004; parts.append((*ball([0, yb, zb + .004], .0105, 10, (.95, 1.1, .8)), 'chest'))
    for sx in (1, -1):
        wv, wf = lathe([(1e-4, .002), (.007, .003), (.010, .012), (.0165, .030), (.0205, .044), (.0195, .050), (.012, .0535), (1e-4, .054)], 20); wv = np.stack([wv[:, 2] * sx, wv[:, 0] * (1 + .12 * np.sin(wv[:, 2] * 90)), wv[:, 1] * .42 * sx], 1); parts.append((wv @ rot([0, 1, 0], sx * 16).T + [0, yb, zb + .002], wf, 'chest'))
    # cloth goes with the bone it hangs from, also where it reaches past the joint
    for s in 'LR':
        for on, frm, to, gf, gt in ((np.clip(ss(ank - .01, ank + .005, y), 0, 1), ('foot', 'toe'), 'lowerleg02.', 'foot', 'shin'), (ss(-.012, -.020, along), ('wrist', 'metacarpal', 'finger'), 'lowerarm02.', 'hand', 'farm')):
            for i, k in enumerate(keys):
                if k.endswith('.' + s) and k.startswith(frm): F[:, keys.index(to + s)] += F[:, i] * on; F[:, i] *= 1 - on
            i = BONES.index(gf + s); W[:, BONES.index(gt + s)] += W[:, i] * on; W[:, i] *= 1 - on
    return dict(V=P, T=T, F=F, keys=keys, W=W, b=b, p=p, body=V, parts=parts, J=J, waist=waist, neck=neck)

def her():
    V, T, F, keys, W, b, p = garments('her'); J = lambda k: b[k]['head']; g = lambda *k: W[:, [BONES.index(i) for i in k]].sum(1)
    x, y, z = V.T; ax = np.abs(x); neck = J('neck01')[1]; waist = J('spine04')[1] + .01; chest = J('upperarm01.L')[1]; head = g('head'); torso = g('hips', 'belly', 'chest'); arms = g('uarmL', 'uarmR', 'farmL', 'farmR'); hands = g('handL', 'handR'); parts = []
    # gown: low at the back, a shallow heart in front
    fz = ss(-.03, .03, z - J('spine02')[2]); top = fz * (chest - .035 + .018 * np.exp(-((ax - .075) / .05) ** 2) - .012 * np.exp(-(ax / .03) ** 2)) + (1 - fz) * (chest - .19 + .13 * ss(-.01, .15, ax))
    gown = np.clip(torso + g('clavL', 'clavR') + arms * (ax < J('upperarm01.L')[0] + .01), 0, 1) * (1 - ss(-.004, .004, y - top)); am = .0005 * np.clip(torso + g('thighL', 'thighR'), 0, 1) * ss(.02, -.05, y - top) + 1e-9
    U = smooth(V, T, am); N = normals(U, T); h = .0055 * gown + .0018 * gown * ss(-.016, -.010, y - top)
    # gloves to above the elbow
    for s in 'LR':
        a, c = J('upperarm01.' + s), J('lowerarm01.' + s); u = (c - a) / np.linalg.norm(c - a); q = (V - c) @ u; on = (x > 0) == (s == 'L'); glove = on * np.clip(g('uarm' + s, 'farm' + s, 'hand' + s), 0, 1) * ss(-.103, -.099, q); h += .0028 * glove + .002 * glove * ss(-.085, -.089, q)
    # finger waves, and a knot at the nape
    hc = J('head') + [0, .08, .012]; q = V - hc; az = np.arctan2(q[:, 0], q[:, 2]); el = np.arctan2(q[:, 1], np.hypot(q[:, 0], q[:, 2])); line = np.interp(np.abs(az), [0, .45, .8, 1.1, 1.35, 1.7, 2.1, 2.5, 3.15], [.70, .64, .42, .05, -.32, -.42, -.55, -.70, -.74]); hair = head * ss(line - .03, line + .05, el); hair = np.maximum(hair, (g('neck') + head) * ss(line - .03, line + .05, el) * (el < 0) * (np.abs(az) > 1.7))
    d = np.arccos(np.clip((q / np.linalg.norm(q, axis=1, keepdims=True)) @ unit([.42, .72, .5]), -1, 1)); lift = ss(.2, 1., el); wave = np.sin(d * 17 + 1.6 * np.sin(az * 2.2 + .6) + .5); wave = np.sign(wave) * np.abs(wave) ** .8; part = np.exp(-((q[:, 0] - .036) / .005) ** 2) * ss(.62, .8, el) * ss(-.03, 0, q[:, 2])
    h += hair * (.0115 + .003 * lift + .0032 * wave - .010 * part)
    P = U + N * h[:, None]
    kn = J('head') + [0, .035, -.105]; bv, bf = ball([0, 0, 0], 1., 56); r0 = np.hypot(bv[:, 0], bv[:, 1]); th = np.arctan2(bv[:, 1], bv[:, 0]); sw = np.sin(th * 2 + 9.5 * r0); sw = np.sign(sw) * np.abs(sw) ** .7; bv = bv * (1 + .09 * sw * ss(.05, .3, r0))[:, None] * [.056, .052, .040]; bv = bv[:, [0, 1, 2]] @ rot([1, 0, 0], -18).T; bv[:, 2] = -np.abs(bv[:, 2]) * 0 + bv[:, 2]; parts.append((bv + kn, bf, 'head'))
    # pearls
    nb = J('neck01') + [0, .012, .012]
    for i in range(44):
        a = i / 44 * 2 * np.pi; d0 = np.array([np.sin(a), 0, np.cos(a)]); o = nb + [0, -.030 * (np.cos(a) * .5 + .5) ** 1.5 + .020 * (1 - np.cos(a)) / 2, 0]
        parts.append((*ball(o + d0 * (reach_out(P, o, d0) + .003), .0056, 7), 'neck' if np.cos(a) < .3 else 'chest'))
    for sx in (1, -1): e = np.array([sx * .0755, J('head')[1] + .022, J('head')[2] - .006]); parts.append((*ball(P[np.argmin(((P - e) ** 2).sum(1))] + [sx * .002, -.012, 0], .0065, 8), 'head'))
    return dict(V=P, T=T, F=F, keys=keys, W=W, b=b, p=p, body=V, parts=parts, J=J, waist=waist, neck=neck, gown=gown)

def pose_up(d):
    """rest shape to the hold, with all the bones"""
    P = np.zeros_like(d['V'])
    for i, k in enumerate(d['keys']): P += d['F'][:, i:i + 1] * ((d['V'] - d['b'][k]['head']) @ d['p'].R[k].T + d['p'].p[k])
    q = []
    for v, f, k0 in d['parts']: k = {'head': 'head', 'neck': 'neck01', 'chest': 'spine01', 'footL': 'foot.L', 'footR': 'foot.R', 'tailL': 'spine05', 'tailR': 'spine05', 'belly': 'spine04'}[k0]; q.append(((v - d['b'][k]['head']) @ d['p'].R[k].T + d['p'].p[k], f, k0))
    if 'gown' not in d:
        c = d['p'].p['spine05']; top = d['p'].p['spine04'][1] - .075
        for sd, sx in (('L', 1), ('R', -1)): tv, tf = tail_panel(P - [c[0], 0, c[2]], sx, top, .46, 0.); q.append((tv + [c[0], 0, c[2]], tf, 'tail' + sd))
    return P, q
if __name__ == '__main__':
    from look import *
    import pickle
    M = []; who = sys.argv[1:] or ['him', 'her']
    for n, col in (('him', (.45, .6, .85)), ('her', (.82, .8, .78))):
        if n not in who: continue
        d = globals()[n](); P, q = pose_up(d); print(n, P.shape, d['T'].shape); M.append((P, d['T'], col)); M += [(a, f, col) for a, f, _ in q]; pickle.dump(dict(P=P, T=d['T'], W=d['W'], parts=q, joints={k: d['p'].p[k] for k in d['p'].o}, R={k: d['p'].R[k] for k in d['p'].o}, waist=d['waist']), open(f'work/{n}.pkl', 'wb'))
    c = np.array([0, 1, 0]); ims = [draw(M, (5.6 * np.sin(q), 1.2, 5.6 * np.cos(q)), (.05, .98, 0), 24, 420, 560, light=(np.sin(q + .7), .6, np.cos(q + .7))) for q in np.arange(4) * np.pi / 2 + (.5 if 'him' in who else .9)]
    z0, y1, x1 = (-.18, 1.80, 0) if 'him' in who else (.21, 1.68, -.07)
    ims += [draw(M, (x1 + 1.0 * np.sin(q), y1, z0 + 1.0 * np.cos(q)), (x1, y1 - .02, z0), 24, 420, 560, light=(np.sin(q + .8), .6, np.cos(q + .8))) for q in np.array([0, 1.57, 3.14, 4.71]) + (.4 if 'him' in who else 3.5)]
    ims += [draw(M, (x1 + 2.2 * np.sin(q), 1.35, z0 + 2.2 * np.cos(q)), (x1, 1.3, z0), 24, 420, 560, light=(np.sin(q + .8), .6, np.cos(q + .8))) for q in np.array([0, 1.57, 3.14, 4.71]) + (.4 if 'him' in who else 3.5)]
    sheet(ims, 'work/sculpt_%s.png' % '_'.join(who))
