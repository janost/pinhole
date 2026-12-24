"""The choreography: sixteen slow bars that end where they began. Everything is a rigid motion per bone, from the hold to the moment.
Writes work/dance.npz: for every frame and bone a quaternion and a translation, plus the pair's own track and the legs for the skirt to bump into."""
import sys; sys.path.insert(0, 'shop')
import numpy as np, pickle
from scipy.ndimage import gaussian_filter1d
from hold import GAP, SHIFT
BARS, FPB = 16, 60                      # frames per bar
BAR = 2.5                               # seconds, only for the cloth and the springs
N = BARS * FPB; beat = FPB / 3; f = np.arange(N); bar = f / FPB
wrap = lambda a, s: gaussian_filter1d(a, s, mode='wrap')

# how fast the pair turns in each bar (turns per bar, clockwise seen from above is minus) and how far they travel
turn = np.array([.5, .5, .5, .5, .5, .5, .0, -.5, -.5, -.5, -.5, -.5, .0, .0, 1., .5]); go = np.array([1, 1, 1, 1, 1, 1, .9, 1, 1, 1, 1, 1, .45, .12, .5, .8])
swing = 1 + .38 * np.cos(2 * np.pi * (bar - .22)) # the bar surges on one and hangs on three
w = wrap(np.repeat(turn, FPB) * swing, beat * .55); w *= turn.sum() / (w.sum() / FPB); yaw = -2 * np.pi * np.cumsum(w) / FPB; yaw -= yaw[0]
s = wrap(np.repeat(go, FPB) * swing, beat * .55); s = np.cumsum(s); s = s / s[-1] * 2 * 2 * np.pi; R = .62; pos = np.stack([R * np.cos(s), np.zeros(N), R * np.sin(s)], 1)
turns = yaw[-1] / (2 * np.pi); print('turns', turns, 'laps', s[-1] / 2 / np.pi, 'fastest turn deg/s', np.degrees(np.abs(np.gradient(yaw)).max()) * FPB / BAR)
still = wrap(np.repeat(np.array([0] * 12 + [.55, 1, .0, 0]), FPB), beat * .8)   # the hesitation

ph = bar % 1; rise = np.interp(ph, [0, .12, .33, .62, .86, 1], [0, -.012, .012, .046, .034, 0]); rise = wrap(rise, 4) * (1 - .6 * still) - .018 * still
def Ry(a): c, s = np.cos(a), np.sin(a); z = np.zeros_like(a); o = np.ones_like(a); return np.stack([np.stack([c, z, s], -1), np.stack([z, o, z], -1), np.stack([-s, z, c], -1)], -2)
def Rx(a): c, s = np.cos(a), np.sin(a); z = np.zeros_like(a); o = np.ones_like(a); return np.stack([np.stack([o, z, z], -1), np.stack([z, c, -s], -1), np.stack([z, s, c], -1)], -2)
def Rz(a): c, s = np.cos(a), np.sin(a); z = np.zeros_like(a); o = np.ones_like(a); return np.stack([np.stack([c, -s, z], -1), np.stack([s, c, z], -1), np.stack([z, z, o], -1)], -2)
mv = lambda M, v: np.einsum('...ij,...j->...i', M, v)
def between(a, b):
    a = a / np.linalg.norm(a, axis=-1, keepdims=True); b = b / np.linalg.norm(b, axis=-1, keepdims=True); q = np.concatenate([np.cross(a, b), 1 + (a * b).sum(-1, keepdims=True)], -1); return qmat(q / np.linalg.norm(q, axis=-1, keepdims=True))
def qmat(q): x, y, z, w = np.moveaxis(q, -1, 0); return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1), np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)
def matq(M):
    from scipy.spatial.transform import Rotation; q = Rotation.from_matrix(M).as_quat(); 
    for i in range(1, len(q)):
        if q[i] @ q[i - 1] < 0: q[i] = -q[i]
    return q
class Move:
    """x -> R x + t for every frame"""
    def __init__(s, R=None, t=None): s.R = np.broadcast_to(np.eye(3), (N, 3, 3)) if R is None else R; s.t = np.zeros((N, 3)) if t is None else t
    def __matmul__(a, b): return Move(a.R @ b.R, mv(a.R, b.t) + a.t)
    def at(s, p): return mv(s.R, np.broadcast_to(p, (N, 3))) + s.t
def about(R, p): p = np.broadcast_to(p, (N, 3)); return Move(R, p - mv(R, p))
def half(a, b, k=.5):
    from scipy.spatial.transform import Rotation as Q, Slerp
    r = np.empty((N, 3, 3)); q0, q1 = matq(a.R), matq(b.R); q1 = np.where((q0 * q1).sum(1, keepdims=True) < 0, -q1, q1); q = q0 * (1 - k) + q1 * k; q /= np.linalg.norm(q, axis=1, keepdims=True); return qmat(q)

H = pickle.load(open('work/him.pkl', 'rb')); S = pickle.load(open('work/her.pkl', 'rb')); h, e = H['joints'], S['joints']
out = {}
pair = Move(Ry(yaw), pos + np.stack([0 * rise, rise, 0 * rise], 1))
osc = lambda per, p, a: a * np.sin(2 * np.pi * (bar / per - p))
# both of them lean as one, about a point between them, into the turn
roll = np.radians(wrap(np.repeat(turn, FPB) * 5.0, beat)) + np.radians(osc(2, .15, 1.6)); pitch = np.radians(osc(4, .1, 1.2)); dip = np.radians(still * 7)
lean = about(Rz(-roll + dip * .8) @ Rx(pitch - dip * 1.0), [0, 1.02, 0])
hips = Move(Ry(np.radians(osc(1, .1, 2.2))) @ Rz(np.radians(osc(1, .35, 1.3)))); top = pair @ lean
for who, J in (('him', h), ('her', e)):
    m = 1 if who == 'him' else -1; hp = J['root']; hipm = pair @ about(half(Move(), lean, .3), [0, 1.02, 0]) @ about(hips.R, hp); out[who, 'hips'] = hipm; out[who, 'chest'] = top
    mid = J['spine03']; r = half(hipm, top); out[who, 'belly'] = Move(r, (hipm.at(mid) + top.at(mid)) / 2 - mv(r, np.broadcast_to(mid, (N, 3))))
    nod = np.radians(osc(2, .3 if m > 0 else .42, 2.6) + still * (9 if m > 0 else -5)); tilt = np.radians(osc(2, .55 if m > 0 else .1, 3.0) + (4 if m > 0 else -3) * still); look = np.radians(osc(4, .2 if m > 0 else .6, 5.0) - 5 * still)
    neck = top @ about(Rx(nod * m * .4) @ Rz(tilt * .4) @ Ry(look * .4), J['neck01']); out[who, 'neck'] = neck; out[who, 'head'] = neck @ about(Rx(nod * m * .6) @ Rz(tilt * .6) @ Ry(look * .6), J['head'])
# the clasped hands float a little; both arms follow
float_ = np.stack([osc(4, .3, .012) + still * .0, osc(2, .2, .022) + osc(4, .7, .012) + .035 * still, osc(4, .05, .015)], 1); clasp = (h['wrist.L'] + e['wrist.R']) / 2; handR = Rz(np.radians(osc(2, .3, 5))) @ Ry(np.radians(osc(4, .4, 4)))
def arm(J, sd, hand_move):
    """two bones to wherever the hand has gone; the bend stays in the plane it was in"""
    a, b, c = J['upperarm01.' + sd], J['lowerarm01.' + sd], J['wrist.' + sd]; g = hand_move.at(c); l1, l2 = np.linalg.norm(b - a), np.linalg.norm(c - b); d = g - a; D = np.minimum(np.linalg.norm(d, axis=1), (l1 + l2) * .9995); u = d / np.linalg.norm(d, axis=1, keepdims=True)
    x = (l1 * l1 - l2 * l2 + D * D) / (2 * D); y = np.sqrt(np.maximum(l1 * l1 - x * x, 0)); u0 = (c - a) / np.linalg.norm(c - a); n0 = b - a - u0 * ((b - a) @ u0); n0 /= np.linalg.norm(n0); n = mv(between(np.broadcast_to(u0, (N, 3)), u), np.broadcast_to(n0, (N, 3))); el = a + u * x[:, None] + n * y[:, None]
    R1 = between(np.broadcast_to(b - a, (N, 3)), el - a); R2 = between(np.broadcast_to(c - b, (N, 3)), a + u * D[:, None] - el); return about(R1, a), Move(R2, el - mv(R2, np.broadcast_to(b, (N, 3))))
hm = Move(np.broadcast_to(np.eye(3), (N, 3, 3)), float_) @ about(handR, clasp)
for who, J, sd in (('him', h, 'L'), ('her', e, 'R')): u, l = arm(J, sd, hm); out[who, 'uarm' + sd] = top @ u; out[who, 'farm' + sd] = top @ l; out[who, 'hand' + sd] = top @ hm; out[who, 'clav' + sd] = top
for who, sd in (('him', 'R'), ('her', 'L')):
    for k in ('uarm', 'farm', 'hand', 'clav'): out[who, k + sd] = top

# feet: every beat one of them stands still while the body passes over it
def feet(J, who, first):
    ball = {sd: (J['toe2-1.' + sd] * [1, 0, 1] + [0, .012, 0]) for sd in 'LR'}; hp = J['root'] * [1, 0, 1]; legs = {}
    for sd in 'LR':
        off = ball[sd] - hp; off = off * np.array([.80, 1, 1]) ; plants = []
        for k in range(BARS * 3):
            if (k % 2 == 0) == (sd == first): tm = (k + .55) * beat; plants.append((k, tm))
        P = np.zeros((N, 3)); Y = np.zeros(N); L = np.zeros(N); T = np.zeros(N); base = pair.at(hp); lap = yaw[-1] + (yaw[1] - yaw[0]) - 0
        full = 2 * np.pi * np.round((yaw[-1] + yaw[-1] - yaw[-2]) / 2 / np.pi); ty = lambda t: np.interp(t % N, np.arange(N + 1), np.append(yaw, full)) + full * np.floor(t / N); tp = lambda t: np.array([np.interp(t % N, np.arange(N + 1), np.append(base[:, i], base[0, i])) for i in (0, 2)])
        spot = lambda t: (lambda a, c: np.array([c[0] + np.cos(a) * off[0] + np.sin(a) * off[2], 0, c[1] - np.sin(a) * off[0] + np.cos(a) * off[2]]))(ty(t), tp(t))
        for i, (k, tm) in enumerate(plants):
            k2, t2 = plants[(i + 1) % len(plants)]; k2 += 48 * (i + 1 == len(plants)); t2 += N * (i + 1 == len(plants)); a, b = spot(tm), spot(t2); land, lift, land2 = (k - .08) * beat, (k + 1.12) * beat, (k2 - .08) * beat
            for q in range(int(np.ceil(land)), int(np.ceil(land2))):
                j = q % N; x = np.clip((q - lift) / (land2 - lift), 0, 1); x = x * x * (3 - 2 * x); P[j] = a * (1 - x) + b * x; L[j] = .035 * np.sin(np.pi * x) ** 1.5; T[j] = np.sin(np.pi * np.clip(x * 1.0, 0, 1)) * 18 + 16 * np.clip((q - (lift - .35 * beat)) / (.35 * beat), 0, 1) * (1 - x)
        yy = wrap(np.concatenate([yaw - full, yaw, yaw + full]), 7)[N:2 * N]; P = np.stack([wrap(P[:, i], 1.2) for i in range(3)], 1); legs[sd] = (P, yy, wrap(L, 2), wrap(T, 3))
    return ball, legs
def leg(J, who, first, hipm, tall):
    ball, legs = feet(J, who, first); m = 0 if who == 'him' else np.pi; res = {}
    for sd in 'LR':
        P, yy, L, T = legs[sd]; heel = np.clip((rise + .02) / .066, 0, 1) * 20 * (1 - still); toe = np.radians(np.maximum(T, heel) + (22 if who == 'her' else 0)); fwd = 1 if who == 'him' else -1
        R = Ry(yy) @ Rx(toe * fwd); b = ball[sd]; F = Move(R, P + np.stack([0 * L, .012 + L, 0 * L], 1) - mv(R, np.broadcast_to(b, (N, 3))))
        A = hipm.at(J['upperleg01.' + sd]); C = F.at(J['foot.' + sd]); a, k, c = J['upperleg01.' + sd], J['lowerleg01.' + sd], J['foot.' + sd]; l1, l2 = np.linalg.norm(k - a), np.linalg.norm(c - k); d = C - A; D = np.linalg.norm(d, axis=1); over = np.maximum(D - (l1 + l2) * .9992, 0); C = C - d / D[:, None] * over[:, None]; D = D - over; u = d / np.linalg.norm(d, axis=1, keepdims=True)
        x = (l1 * l1 - l2 * l2 + D * D) / (2 * D); y = np.sqrt(np.maximum(l1 * l1 - x * x, 0)); f3 = mv(Ry(yy), np.broadcast_to(np.array([.05 * (1 if sd == 'L' else -1) * fwd, 0, fwd * 1.]), (N, 3))); n = f3 - u * (f3 * u).sum(1, keepdims=True); n /= np.linalg.norm(n, axis=1, keepdims=True); K = A + u * x[:, None] + n * y[:, None]
        R1 = between(mv(Ry(yy), np.broadcast_to(k - a, (N, 3))), K - A) @ Ry(yy); R2 = between(mv(Ry(yy), np.broadcast_to(c - k, (N, 3))), C - K) @ Ry(yy)
        res['thigh' + sd] = Move(R1, A - mv(R1, np.broadcast_to(a, (N, 3)))); res['shin' + sd] = Move(R2, K - mv(R2, np.broadcast_to(k, (N, 3)))); F = Move(F.R, F.t - d / np.linalg.norm(d, axis=1, keepdims=True) * over[:, None]); res['foot' + sd] = F; res['pts' + sd] = np.stack([A, K, C, F.at(b)], 1); print(who, sd, 'reach short by at most %.3f' % over.max(), 'knee bend max %.0f' % np.degrees(np.pi - np.arccos(np.clip((l1 * l1 + l2 * l2 - D * D) / (2 * l1 * l2), -1, 1))).max())
    return res
P1 = leg(h, 'him', 'R', out['him', 'hips'], 1); P2 = leg(e, 'her', 'L', out['her', 'hips'], 1)
for sd in 'LR':
    for k in ('thigh', 'shin', 'foot'): out['him', k + sd] = P1[k + sd]
# tails: two hinged springs each, and the backs of the legs push them out
for sd, sx in (('L', 1), ('R', -1)):
    top_ = np.array([sx * .09, H['joints']['spine04'][1] - .16, h['root'][2] - .13]); hipm = out['him', 'hips']; world = hipm.at(top_); dt = BAR / FPB; acc = np.stack([np.gradient(np.gradient(np.concatenate([world[:, i]] * 3), dt), dt)[N:2 * N] for i in range(3)], 1); acc = np.stack([wrap(acc[:, i], 3) for i in range(3)], 1); loc = mv(np.swapaxes(hipm.R, 1, 2), acc); spin = np.gradient(np.concatenate([yaw, yaw + yaw[-1]]), dt)[:N]
    th = P1['thigh' + sd]; back = mv(np.swapaxes(hipm.R, 1, 2), P1['pts' + sd][:, 1] - P1['pts' + sd][:, 0]); push = np.arctan2(-back[:, 2], -back[:, 1]); kb = np.degrees(0)
    x = np.zeros(4); trace = np.zeros((N, 4))
    for it in range(3):
        for i in range(N):
            for _ in range(4):
                d = dt / 4; g = 4.5; force = np.array([(-loc[i, 2] * -1 + .22 * spin[i] ** 2 * .16) * .8 , loc[i, 0] * .5 + sx * .012 * spin[i] ** 2]); a = x[2:] * 0 - 9. * x[:2] - 2.1 * x[2:] + force * 1.4; x[2:] += a * d; x[:2] += x[2:] * d
                lo = max(push[i] * 1.02 - .01, -.03)
                if x[0] < lo: x[0] = lo; x[2] = max(x[2], 0)
            trace[i] = x
    a0 = np.clip(wrap(trace[:, 0], 2), -.05, .9); a1 = np.clip(wrap(trace[:, 1], 2), -.35, .35); a2 = wrap(np.roll(a0, 9), 3)
    A = hipm @ about(Rx(a0) @ Rz(a1), top_); mid = top_ + [0, -.27, -.01]; out['him', 'tail' + sd + '1'] = A; out['him', 'tail' + sd + '2'] = A @ about(Rx(np.clip(a2 - a0, -.4, .4) - .12 * a0), mid); print('tail', sd, np.degrees(a0.max()), np.degrees(a0.min()), np.degrees(np.abs(a1).max()))
names = sorted({k for k in out}, key=lambda k: (k[0] != 'him', list(out).index(k))); Q = np.stack([matq(out[k].R) for k in names], 1); T = np.stack([out[k].t for k in names], 1)
np.savez('work/dance.npz', names=np.array(['.'.join(k) for k in names]), Q=Q, T=T, yaw=yaw, pos=pos, rise=rise, his=np.stack([P1['ptsL'], P1['ptsR']], 1), hers=np.stack([P2['ptsL'], P2['ptsR']], 1), her_hips_R=out['her', 'hips'].R, her_hips_t=out['her', 'hips'].t, her_belly_R=out['her', 'belly'].R, her_belly_t=out['her', 'belly'].t, still=still, BAR=BAR, FPB=FPB)
plants = [(sd, k) for k in range(48) for sd in 'LR']; print('bones', len(names), names[:4])
