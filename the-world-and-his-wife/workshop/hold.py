"""The waltz hold: he faces +z, she faces -z, his left hand and her right hand meet at +x."""
import sys; sys.path.insert(0, 'shop')
from body import *
import igl
unit = lambda a: np.asarray(a, float) / np.linalg.norm(a)
GAP = .2          # half the distance between their spines
SHIFT = .07       # she stands this far to his right

HIM = mix_people('male', 'average', 'average', {'expression/units/caucasian/eye-left-closure': 1, 'expression/units/caucasian/eye-right-closure': 1, 'expression/units/caucasian/mouth-corner-puller': .45, 'expression/units/caucasian/eyebrows-left-inner-up': .15, 'expression/units/caucasian/eyebrows-right-inner-up': .15,
    'head/head-oval': .3, 'chin/chin-prominent-incr': .25, 'nose/nose-scale-vert-incr': .25})
HER = mix_people('female', 'average', 'average', {'expression/units/caucasian/eye-left-closure': 1, 'expression/units/caucasian/eye-right-closure': 1, 'expression/units/caucasian/mouth-corner-puller': .5, 'expression/units/caucasian/eyebrows-left-up': .2, 'expression/units/caucasian/eyebrows-right-up': .2,
    'head/head-oval': .4, 'neck/neck-scale-vert-incr': .5, 'neck/neck-scale-horiz-decr': .3, 'breast/breast-point-decr': 1})

def frame(p, s):
    """fingers direction, palm normal (out of the palm) of a hand, in the world"""
    w = p.p['wrist.' + s]; f = unit(p.p['finger3-1.' + s] - w); a = p.p['finger2-1.' + s] - p.p['finger5-1.' + s]
    n = np.cross(a, f) if s == 'R' else np.cross(f, a); n = unit(n); return f, unit(n)

def hand(p, s, fingers, palm, share=.6):
    """Turns a hand so that the fingers point one way and the palm faces another. Part of the twist goes to the forearm."""
    f1 = unit(fingers); n1 = np.asarray(palm, float); n1 = unit(n1 - f1 * (n1 @ f1)); f0, n0 = frame(p, s)
    A = np.stack([f0, n0, np.cross(f0, n0)], 1); B = np.stack([f1, n1, np.cross(f1, n1)], 1); R = B @ A.T
    ax = unit(p.p['wrist.' + s] - p.p['lowerarm01.' + s]); # twist of R about the forearm
    q = unit([1, 0, 0] if abs(ax[0]) < .8 else [0, 1, 0]); q = unit(q - ax * (q @ ax)); r = R @ q; r = r - ax * (r @ ax); tw = np.degrees(np.arctan2(np.cross(q, r) @ ax, q @ r))
    p.turn('lowerarm01.' + s, rot(ax, tw * share * .4)); p.turn('lowerarm02.' + s, rot(ax, tw * share * .6))
    f0, n0 = frame(p, s); A = np.stack([f0, n0, np.cross(f0, n0)], 1); p.turn('wrist.' + s, B @ A.T); return tw

def curl(p, s, amounts, thumb=(0, 0, 0), spread=.35):
    """amounts: for fingers 2 to 5 the bend of each of the three joints, in degrees"""
    f, n = frame(p, s); f = unit(p.p['finger3-1.' + s] * .5 + p.p['finger4-1.' + s] * .5 - p.p['wrist.' + s]); f = unit(f - n * (f @ n))
    for i, a in zip((2, 3, 4, 5), amounts):
        k = f'finger{i}-1.{s}'; d = unit(p.tail(k) - p.p[k]); d = unit(d - n * (d @ n)); g = unit(d * spread + f * (1 - spread)); p.turn(k, between(d, g))
        for j in (1, 2, 3):
            f, n = frame(p, s); k = f'finger{i}-{j}.{s}'; d = unit(p.tail(k) - p.p[k]); ax = np.cross(d, n); p.turn(k, rot(ax, a[j - 1]))
    f, n = frame(p, s); k = f'finger1-1.{s}'; d = unit(p.tail(k) - p.p[k])
    p.turn(k, rot(f, thumb[0] * (1 if s == 'L' else -1))); p.turn(k, rot(n, thumb[1] * (1 if s == 'L' else -1)))
    for j in (2, 3): f, n = frame(p, s); k = f'finger1-{j}.{s}'; d = unit(p.tail(k) - p.p[k]); p.turn(k, rot(np.cross(d, unit(n * .3 - np.cross(n, f) * (1 if s == 'L' else -1))), thumb[2]))

def straighten(p):
    for s, x in (('L', 1), ('R', -1)):
        a = p.p['upperleg01.' + s]; k = p.p['lowerleg01.' + s]; p.turn('upperleg01.' + s, between(k - a, [x * .012, -1, 0])); k = p.p['lowerleg01.' + s]; f = p.p['foot.' + s]; p.turn('lowerleg01.' + s, between(f - k, [-x * .01, -1, -.03]))
        p.turn('foot.' + s, np.linalg.inv(p.R['foot.' + s])); p.turn('foot.' + s, rot([0, 1, 0], x * 4)); 

def make(who):
    v, t = shaped(HIM if who == 'him' else HER); used = np.unique(t); H = np.ptp(v[used][:, 1]); v = v * ((1.85 if who == 'him' else 1.70) / H)
    # longer legs
    b, w = rig(v); hip = b['upperleg01.L']['head'][1]; k = 1.07 if who == 'him' else 1.05; v[:, 1] = np.where(v[:, 1] < hip, hip + (v[:, 1] - hip) * k, v[:, 1]); v[:, 1] -= v[used][:, 1].min(); b, w = rig(v)
    p = Pose(b); straighten(p)
    if who == 'him':
        p.turn('spine05', rot([1, 0, 0], -1.5)); p.turn('spine03', rot([1, 0, 0], -3)); p.turn('neck01', rot([1, 0, 0], 8)); p.turn('neck03', rot([0, 1, 0], -9)); p.turn('head', rot([1, 0, 0], 10)); p.turn('head', rot([0, 0, 1], -7)); p.turn('head', rot([0, 1, 0], -8))
        p.move([0, 0, -GAP])
    else:
        p.turn('spine03', rot([1, 0, 0], -4)); p.turn('spine02', rot([1, 0, 0], -3)); p.turn('neck01', rot([1, 0, 0], 2)); p.turn('neck03', rot([0, 1, 0], -12)); p.turn('head', rot([1, 0, 0], -6)); p.turn('head', rot([0, 0, 1], -8)); p.turn('head', rot([0, 1, 0], -10))
        p.turn('root', rot([0, 1, 0], 180), about=np.zeros(3)); p.move([-SHIFT, .035, GAP])
    return v, t, b, w, p

def dress(who, p):
    C = np.array([.565, 1.46, .0])
    if who == 'him':
        p.turn('clavicle.L', rot([0, 0, 1], 5)); p.turn('clavicle.R', rot([0, 0, 1], -5)); p.turn('clavicle.R', rot([0, 1, 0], -10))
        e1 = p.reach('upperarm01.L', 'lowerarm01.L', 'wrist.L', C + [-.03, -.075, -.045], unit([.5, -1, -.5])); hand(p, 'L', [.45, .85, .1], [-.25, .1, 1])
        curl(p, 'L', [(22, 40, 25), (26, 44, 25), (30, 46, 26), (34, 46, 26)], (0, 0, 10))
        e2 = p.reach('upperarm01.R', 'lowerarm01.R', 'wrist.R', np.array([-.31, 1.235, GAP - .005]), unit([-1, -.05, -.25])); hand(p, 'R', [.66, .22, .72], [.72, 0, -.66])
        curl(p, 'R', [(10, 14, 8), (12, 15, 8), (14, 16, 8), (15, 17, 9)], (0, 0, 5), .5)
    else:
        p.turn('clavicle.R', rot([0, 0, 1], 5)); p.turn('clavicle.L', rot([0, 0, 1], -8))
        e1 = p.reach('upperarm01.R', 'lowerarm01.R', 'wrist.R', C + [-.035, -.035, .05], unit([.3, -1, .5])); hand(p, 'R', [.62, .75, -.15], [.1, -.15, -1])
        curl(p, 'R', [(40, 42, 20), (42, 44, 22), (44, 46, 22), (48, 46, 22)], (0, 0, 10))
        e2 = p.reach('upperarm01.L', 'lowerarm01.L', 'wrist.L', np.array([-.33, 1.525, -GAP + .13]), unit([-1, -.5, .2])); hand(p, 'L', [.05, .05, -1], [.45, -.9, 0])
        curl(p, 'L', [(8, 14, 8), (10, 16, 10), (12, 18, 10), (13, 18, 10)], (0, 0, 8), .4)
    return e1, e2

def posed(who, fine=True):
    v, t, b, w, p = make(who); err = dress(who, p); print(who, 'reach errors', err); q = skin(v, b, w, p)
    used = np.unique(t); m = -np.ones(len(v), int); m[used] = np.arange(len(used)); q = q[used]; tt = m[t]
    return q, tt, used, p, w, b
if __name__ == '__main__':
    from look import *
    a = posed('him'); c = posed('her'); M = [(a[0], a[1], (.35, .5, .8)), (c[0], c[1], (.8, .78, .75))]
    np.set_printoptions(precision=3, suppress=True)
    for n, x in (('him', a), ('her', c)): print(n, {k: x[3].p[k].round(3).tolist() for k in ('head', 'neck01', 'upperarm01.L', 'upperarm01.R', 'wrist.L', 'wrist.R', 'lowerarm01.L', 'lowerarm01.R', 'upperleg01.L')}, x[0].max(0), x[0].min(0))
    ims = [draw(M, (5.6 * np.sin(q), 1.2, 5.6 * np.cos(q)), (.05, .98, 0), 24, 420, 560, light=(np.sin(q + .7), .6, np.cos(q + .7))) for q in (0, np.pi * .4, np.pi, np.pi * 1.4)]
    for at, r in (((.58, 1.5, 0), .8), ((-.2, 1.35, .15), 1.), ((-.3, 1.5, -.2), .9)): ims += [draw(M, tuple(np.array(at) + r * unit(d)), at, 24, 420, 560, light=(np.array(d) + [.5, .8, .3])) for d in ((0, .1, 1), (1 if at[0] > 0 else -1, .2, .3), (0, .1, -1), (0.1, 1, .1))]
    sheet(ims, 'work/hold.png')
