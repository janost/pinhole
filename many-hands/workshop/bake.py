"""Turns motion-capture clips (CMU, BVH conversion by B. Hahne) into ../motion.bin and ../motion.js.

usage: python3 bake.py <folder with the .bvh files>

Every day of the piece is a set of people. Each person is a stream of joint positions at 30 frames a second, in metres
on the face of the stone: x to the right, y up from the ground, z towards whoever is standing in the shade.
"""
import sys, json, os
import numpy as np
SRC = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); FPS = 30; UNIT = 25.0   # a grown-up is about 25 units tall
KEEP = ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'LeftToeBase_end', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase', 'RightToeBase_end',
        'Spine', 'Spine1', 'Neck1', 'Head', 'Head_end', 'LeftArm', 'LeftForeArm', 'LeftHand', 'LeftHandIndex1_end', 'RightArm', 'RightForeArm', 'RightHand', 'RightHandIndex1_end']
SHAPES = {  # head, neck, torso, shoulders, arms, legs, feet
    'baby': (1.75, .5, .98, .92, .72, .60, .85), 'child': (1.42, .8, .92, .86, .86, .84, .95), 'teen': (1.08, 1.1, .97, .9, 1.02, 1.04, 1.1),
    'adult': (1.1, 1, 1, .95, 1, 1, 1), 'old': (1.14, .8, .95, .93, 1, .95, 1)}

def load(name):
    h, m = open(f'{SRC}/{name}.bvh').read().split('MOTION'); tok = h.split(); names, par, off, chan, stack, cur, i = [], [], [], [], [], -1, 0
    while i < len(tok):
        w = tok[i]
        if w in ('ROOT', 'JOINT', 'End'):
            names.append(names[cur] + '_end' if w == 'End' else tok[i + 1]); par.append(stack[-1] if stack else -1); chan.append([]); off.append(None); cur = len(names) - 1; i += 2
        elif w == '{': stack.append(cur); i += 1
        elif w == '}': stack.pop(); cur = stack[-1] if stack else -1; i += 1
        elif w == 'OFFSET': off[cur] = [float(x) for x in tok[i + 1:i + 4]]; i += 4
        elif w == 'CHANNELS': n = int(tok[i + 1]); chan[cur] = tok[i + 2:i + 2 + n]; i += 2 + n
        else: i += 1
    D = np.array([[float(x) for x in l.split()] for l in m.strip().split('\n')[3:]])   # the first frame is a T pose somebody added
    return names, par, np.array(off), chan, D

def rot(ax, a):
    a = np.radians(a); c, s, o, z = np.cos(a), np.sin(a), np.ones_like(a), np.zeros_like(a)
    return np.moveaxis(np.array({'X': [[o, z, z], [z, c, -s], [z, s, c]], 'Y': [[c, z, s], [z, o, z], [-s, z, c]], 'Z': [[c, -s, z], [s, c, z], [z, z, o]]}[ax]), -1, 0)

def solve(names, par, off, chan, D, shape):
    head, neck, torso, shoulder, arm, leg, foot = shape; F = len(D); P = np.zeros((F, len(names), 3)); R = []; k = 0
    def scale(n):
        if n.startswith(('Head',)): return head
        if n.startswith('Neck'): return neck
        if 'Toe' in n: return foot
        if n.endswith('UpLeg'): return torso
        if 'Leg' in n or n.endswith('Foot'): return leg
        if n in ('LeftArm', 'RightArm'): return shoulder
        if 'Arm' in n or 'Hand' in n or 'Thumb' in n or 'Finger' in n: return arm
        return torso
    for j, n in enumerate(names):
        T = np.tile(off[j] * scale(n), (F, 1)); r = np.tile(np.eye(3), (F, 1, 1))
        for c in chan[j]:
            v = D[:, k]; k += 1
            if c.endswith('position'): T[:, 'XYZ'.index(c[0])] = v
            else: r = r @ rot(c[0], v)
        if par[j] < 0: P[:, j] = T; R.append(r)
        else: P[:, j] = P[:, par[j]] + np.einsum('fij,fj->fi', R[par[j]], T); R.append(R[par[j]] @ r)
    return P

CACHE = {}
def clip(name, f0=0, f1=None, speed=1.0, shape='adult'):
    """Joints of one clip at 30 fps. The lowest point keeps the height it had, so shorter legs still touch the ground."""
    key = (name, shape)
    if key not in CACHE:
        s = load(name); A = solve(*s, SHAPES['adult'] if shape == 'adult' else (1,) * 7); P = solve(*s, SHAPES[shape]); leg = SHAPES[shape][5]
        lo, hi = A[:, :, 1].min(1), P[:, :, 1].min(1); floor = np.percentile(lo, 4)
        P[:, :, 1] += ((lo - floor) * leg - hi)[:, None]
        P[:, :, [0, 2]] += (P[:, :1, [0, 2]] * leg - P[:, :1, [0, 2]])
        CACHE[key] = P[:, [s[0].index(n) for n in KEEP]] / UNIT
    P = CACHE[key]; f1 = len(P) - 1 if f1 is None else f1; n = int((f1 - f0) / 120 / speed * FPS); t = np.linspace(f0, f1, n); i = np.minimum(t.astype(int), len(P) - 2); w = (t - i)[:, None, None]
    return P[i] * (1 - w) + P[i + 1] * w

def smooth(x, s):
    k = np.exp(-.5 * (np.arange(-int(3 * s), int(3 * s) + 1) / s) ** 2); k /= k.sum(); m = len(k) // 2
    return np.apply_along_axis(lambda v: np.convolve(np.concatenate([2 * v[0] - v[m:0:-1], v, 2 * v[-1] - v[-2:-m - 2:-1]]), k, 'valid'), 0, x) if len(x) > m + 1 else x
def turn(P, yaw):
    a = np.radians(np.broadcast_to(yaw, len(P)))[:, None]; c, s = np.cos(a), np.sin(a); Q = P.copy(); Q[..., 0] = P[..., 0] * c + P[..., 2] * s; Q[..., 2] = -P[..., 0] * s + P[..., 2] * c; return Q
def heading(P, s=12):
    d = np.cross(P[:, 1] - P[:, 6], [0, 1, 0]); d = smooth(np.stack([d[:, 0], d[:, 2]], 1) / np.linalg.norm(d[:, [0, 2]], axis=1)[:, None], s); return np.degrees(np.unwrap(np.arctan2(d[:, 0], d[:, 1])))
def face(P, to, s=12):   # always seen from the same side, whichever way they wander. 0 is towards us, 90 to the right
    c = P[:, :1, [0, 2]].copy(); Q = P.copy(); Q[:, :, [0, 2]] -= c; h = heading(P, s); return turn(Q, np.asarray(to) - h)
def tread(P, s=20, keep=0.):  # walk on the spot
    Q = P.copy(); r = smooth(P[:, 0, [0, 2]], s); Q[:, :, [0, 2]] -= (r * (1 - keep))[:, None]; return Q
def tilt(P, deg): a = np.radians(deg); Q = P.copy(); Q[..., 1] = P[..., 1] * np.cos(a) - P[..., 2] * np.sin(a); Q[..., 2] = P[..., 2] * np.cos(a) + P[..., 1] * np.sin(a); return Q
def join(*parts, n=10):      # cross-fades one clip into the next
    out = parts[0]
    for q in parts[1:]:
        w = np.linspace(0, 1, n + 2)[1:-1, None, None]; w = w * w * (3 - 2 * w); out = np.concatenate([out[:-n], out[-n:] * (1 - w) + q[:n] * w, q[n:]])
    return out
def ramp(n, a, b): t = np.linspace(0, 1, n); return a + (b - a) * t
def put(P, size, x=0., y=0.): Q = P * np.asarray(size).reshape(-1, 1, 1); Q[..., 0] += np.asarray(x).reshape(-1, 1); Q[..., 1] += np.asarray(y).reshape(-1, 1); return Q

def ease(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

days = []
def day(name, people, props=(), **more):
    n = max(len(p['P']) for p in people); days.append(dict(name=name, n=n, people=people, props=list(props), **more))
who = lambda P, kind, **k: dict(P=P, kind=kind, **k)

# 21 June. Crawls, stands up, walks.
P = clip('133_01', 500, 1374, .74, 'baby'); P = tread(turn(P, 0), 26); P = turn(P, ramp(len(P), 14, 24)); n = len(P); day('crawl', [who(put(P, 11.5, ramp(n, -1.6, .8), 1.0), 'baby', size=11.5)])

# July. Ring a ring o' roses.
P = clip('113_14', 0, 830, .92, 'child'); root = smooth(P[:, 0, [0, 2]], 4); go = int(545 / 120 / .92 * FPS); c = np.array([3.0, 27.0]) / UNIT * SHAPES['child'][5]
way = np.unwrap(np.arctan2(root[:, 0] - c[0], root[:, 1] - c[1])); way = way[0] + (way - way[0]) * 1.0; way[go:] = way[go]; way = smooth(way[:, None], 5)[:, 0]; Q = P.copy(); Q[:, :, [0, 2]] += (np.stack([np.sin(way), np.cos(way)], 1) * .47 - root * (1 - .25 * ease(np.arange(len(P)), go, go + 30))[:, None] - (root[go] * .25 * ease(np.arange(len(P)), go, go + 30)[:, None]))[:, None]
ring = []
for k in range(4):
    lag = [0, 3, 1, 4][k]; q = np.concatenate([np.repeat(Q[:1], lag, 0), Q[:len(Q) - lag]]); ring.append(who(put(tilt(turn(q, 90 * k + 20), 17), 7.4, 0, 3.4), 'child', size=7.4, skirt=int(k % 2 == 0), hair=['tail', '', 'tail2', ''][k], lead=int(k == 0)))
day('ring', ring)

# August. Cartwheels, then running for the sake of it.
P = clip('87_05', 0, 500, .92, 'teen'); a = tread(turn(P, 0), 9); L = clip('49_05', 10, 152, .8, 'teen'); L = tread(turn(L, 90), 40); L[:, :, 0] -= L[:, :1, 0].mean(); b = join(L, L, L, n=5)
P = join(a, b, n=8); n = len(P); day('leap', [who(put(P, 9.6, np.concatenate([ramp(len(a), -1.4, .4), ramp(n - len(a), .4, .4)]), 1.2), 'teen', size=9.6, hair='tail', lead=1)])

# The equinox. A dance, whole.
A, B = clip('60_01', 0, 2241, 1.0), clip('61_01', 0, 2241, 1.0); n = len(A); yaw = -20 + 30 * np.sin(np.linspace(0, 5, n)); c = smooth((A[:, 0] + B[:, 0])[:, [0, 2]] / 2, 14)
for q in (A, B): q[:, :, [0, 2]] -= c[:, None]
A, B = [tilt(turn(q, yaw), 7) for q in (A, B)]; gap = smooth((A[:, 0, 0] - B[:, 0, 0])[:, None], 3)[:, 0]; over = np.sign(gap) * np.maximum(0, np.abs(gap) - .80) / 2; over = smooth(over[:, None], 5); A[:, :, 0] -= over; B[:, :, 0] += over   # never further apart than the stone is wide
day('dance', [who(put(A, 9.0, 0, 1.8), 'man', size=9.0), who(put(B, 9.0, 0, 1.8), 'woman', size=9.0, skirt=2, hair='tail', lead=1)])

# October. A wedding.
row = []
for k, (s, f, x, y, z, kind, sk, lag) in enumerate([('18_15', 0, -3.0, .9, 0, 'man', 0, 0), ('19_15', 0, 2.9, .9, 0, 'woman', 2, 2), ('20_01', 60, 0, 1.3, 0, 'old', 1, 3), ('21_01', 60, -4.2, 7.9, 0, 'child', 0, 4), ('18_15', 0, 0.1, 8.1, 0, 'man', 0, 1), ('21_01', 60, 4.1, 7.9, 0, 'woman', 1, 0)]):
    q = clip(s, f, f + 1180, 1.12, {'man': 'adult', 'woman': 'adult'}.get(kind, kind)); q = face(q, [14, -14, 0, 12, 0, -12][k], 60); q = np.concatenate([np.repeat(q[:1], lag, 0), q[:len(q) - lag]])
    row.append(who(put(q, 6.2 if y < 5 else 5.2, x, y), kind, size=6.2 if y < 5 else 5.2, skirt=sk, hair='bun' if kind == 'old' else 'tail' if sk else '', lead=int(k == 1), veil=int(k == 1)))
day('wedding', row)

# Late October. Pushing a swing.
P = clip('79_30', 150, 760, .56); P = tread(turn(P, 90), 60); n = len(P); hand = smooth((P[:, 18, 0] + P[:, 22, 0])[:, None] / 2, 3)[:, 0]
low = [i for i in range(4, n - 4) if hand[i] == hand[i - 4:i + 5].min() and hand[i] < hand.mean()]; low = [i for k, i in enumerate(low) if k == 0 or i - low[k - 1] > 12]
print('swing: pushes start at', low, 'of', n); per = np.median(np.diff(low)); ph = np.interp(np.arange(n), low, np.arange(len(low)), left=np.nan, right=np.nan)
ph = np.where(np.arange(n) < low[0], (np.arange(n) - low[0]) / per, np.where(np.arange(n) > low[-1], len(low) - 1 + (np.arange(n) - low[-1]) / per, ph)); ph = smooth(ph[:, None], 3)[:, 0]
grow = np.minimum(1, .72 + .28 * np.arange(n) / n); ang = -np.cos(2 * np.pi * (ph - .06)) * np.radians(20) * grow + np.radians(3)
out = clip('23_01', 0, 8, 1, 'child')[0]; tuck = clip('22_02', 0, 8, 1, 'child')[0]
def seat(q): q = q[None].copy(); q = face(q, 90, 1)[0]; return q - q[0]
out, tuck = seat(out), seat(tuck); px, py, LEN, S = .5, 18.2, 12.9, 5.9; kid = np.zeros((n, len(KEEP), 3)); rope = np.zeros((2, n, 2, 3))
for i in range(n):
    w = .5 + .5 * np.sin(2 * np.pi * (ph[i] - .06)); q = (tuck * (1 - w) + out * w) * S; c, s = np.cos(ang[i]), np.sin(ang[i]); R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
    for sd, (sh, el, ha, fi) in enumerate([(16, 17, 18, 19), (20, 21, 22, 23)]):
        z = (.12 if sd == 0 else -.12) * S * 1.3; g = np.array([.0, q[sh, 1] * .98, z]); m = (q[sh] + g) / 2; q[el] = m + np.array([-.02, -.09, .05 * np.sign(z)]) * S; q[ha] = g; q[fi] = g + [0, .05 * S, 0]
        k = .16 * np.sign(z); rope[sd, i, 0] = [px + k, py - k, z]; rope[sd, i, 1] = R @ np.array([k, -LEN - .3, z]) + [px, py, 0]
    kid[i] = q @ R.T + [px + LEN * s, py - LEN * c, 0]
push = put(P, 8.6, 0, .9); push[..., 0] += (px + LEN * np.sin(ang.min()) - 1.15) - (hand.min() * 8.6)
bar = np.zeros((n, 2, 3)); bar[:, 0] = [px - 1.6, py, 0]; bar[:, 1] = [px + 1.6, py, 0]; st = np.stack([rope[0, :, 1], rope[1, :, 1]], 1)
day('swing', [who(push, 'woman', size=8.6, skirt=2, hair='tail', lead=1), who(kid, 'child', size=S)], [dict(P=rope[0], r=.05), dict(P=rope[1], r=.05), dict(P=st, r=.12)])

# November. The child goes. Turns round once.
W = clip('137_20', 250, 1120, 1.0, 'teen'); W = face(W, 172, 10); V = face(clip('141_16', 20, 290, 1.0, 'teen'), 8, 30); T = join(W, V, n=16); n = len(T); d = np.concatenate([ramp(len(W), 0, 1) ** 1.1, np.ones(n - len(W))]); s = 1 / (1 + 2.3 * d)
T = put(T, 9.6 * s, .4 + 2.6 * d, .8 + 10.8 * (1 - s)); M = face(clip('113_27', 60, 210, .8), 150, 40); M = np.concatenate([M[:55], M[55:20:-1], M[20:]]); M = np.concatenate([np.repeat(M[:1], 0, 0), M]); M = np.concatenate([np.repeat(M[:1], max(0, n - len(M)), 0), M])[:n]
day('goodbye', [who(put(M, 9.8, -3.3, .8), 'woman', size=9.8, skirt=2, hair='bun', lead=1), who(T, 'teen', size=(9.6 * s).round(3).tolist())])

# Late November. Bad news.
A1, B1 = clip('22_03', 0, 800, .9, 'old'), clip('23_03', 0, 800, .9, 'old'); A2, B2 = clip('22_02', 120, 445, .8, 'old'), clip('23_02', 120, 445, .8, 'old')
o = A1[-1, 0] - A2[0, 0]; o[1] = 0; A, B = join(A1, A2 + o, n=14), join(B1, B2 + o, n=14); n = len(A); c = smooth(((A[:, 0] * .55 + B[:, 0] * .45))[:, [0, 2]], 30)
for q in (A, B): q[:, :, [0, 2]] -= c[:, None]
YAW = -34; A, B = [tilt(turn(q, YAW), 5) for q in (A, B)]; k = min(len(A1), n); s0 = A[0, 0] * 9.6; seatp = np.zeros((n, 4, 3))
hipx = smooth((A[:, 0, 0] - 0)[:, None], 2)[:, 0]; base = c[0] - c; R = turn(np.stack([base[:, 0], 0 * base[:, 0], base[:, 1]], 1)[:, None], YAW)[:, 0]; sx = (A[0, 0, 0] + R[:, 0]) * 9.6; sy = A[0, 0, 1] * 9.6 + 1.2 - .75
stool = [np.stack([np.stack([sx - 1.0, 0 * sx + sy, 0 * sx], 1), np.stack([sx + 1.0, 0 * sx + sy, 0 * sx], 1)], 1)] + [np.stack([np.stack([sx + a, 0 * sx + sy, 0 * sx], 1), np.stack([sx + a * 1.25, 0 * sx + 1.2, 0 * sx], 1)], 1) for a in (-.85, .85)]
day('comfort', [who(put(A, 9.6, 0, 1.2), 'man', size=9.6), who(put(B, 9.6, 0, 1.2), 'woman', size=9.6, skirt=2, hair='bun', lead=1)], [dict(P=q, r=.13) for q in stool])

# December. Two old people walk. One of them stops being there.
A = face(clip('137_33', 230, 1000, .78, 'old'), 78, 14); B = face(clip('137_33', 1500, 2270, .78, 'old'), 78, 14); n = min(len(A), len(B)); A, B = A[:n], B[:n]; A, B = put(A, 9.6, ramp(n, 1.2, 2.6), 1.6), put(B, 9.1, ramp(n, -3.0, -.4), 1.0)
h = B[:, 22]; g = h.copy(); pace = smooth(B[:, 9, :1], 4)[:, 0]; g[:, 0] = h[:, 0] + .55 + .45 * (pace - smooth(pace[:, None], 20)[:, 0]); g[:, 1] = 1.0; top = h + [0, .25, 0]
day('winter', [who(A, 'man', size=9.6, fade=[.42, .72]), who(B, 'woman', size=9.1, skirt=2, hair='bun', lead=1)], [dict(P=np.stack([top, g], 1), r=.07)])

# 21 December. Lies down. The rest of that day is hands, and those are made in the browser.
P = clip('113_08', 30, 860, .86, 'old'); P = turn(P, 90); c = P[-1, :, 0].mean(); P[:, :, 0] -= c; P[:, :, 2] -= P[-1, 0, 2]; n = len(P); day('lie', [who(put(P, 9.4, 0, 1.0), 'woman', size=9.4, skirt=2, hair='bun', lead=1)])

blob, meta = [], []
at = 0
def pack(P):
    global at
    q = np.clip(np.round(P * 500), -32767, 32767).astype('<i2').reshape(-1); blob.append(q); a = at; at += len(q); return a
for d in days:
    m = dict(name=d['name'], n=d['n'], people=[], props=[])
    for p in d['people']: m['people'].append({**{k: v for k, v in p.items() if k != 'P'}, 'n': len(p['P']), 'at': pack(p['P'])})
    for p in d['props']: m['props'].append(dict(r=p['r'], n=len(p['P']), at=pack(p['P'])))
    lo = min(p['P'][..., :2].min((0, 1)).tolist() for p in d['people']); xs = np.concatenate([p['P'][..., 0].ravel() for p in d['people']]); ys = np.concatenate([p['P'][..., 1].ravel() for p in d['people']])
    print(f"{d['name']:9s} {d['n'] / FPS:5.1f} s  x {xs.min():6.2f} {xs.max():6.2f}  y {ys.min():6.2f} {ys.max():6.2f}"); meta.append(m)
np.concatenate(blob).tofile(f'{HERE}/../motion.bin'); open(f'{HERE}/../js/motion.js', 'w').write('// Written by workshop/bake.py\nconst MOTION = ' + json.dumps(dict(fps=FPS, joints=KEEP, days=meta), separators=(',', ':')) + ';\n')
print(sum(d['n'] for d in days) / FPS, 'seconds', at * 2 // 1024, 'KB')
