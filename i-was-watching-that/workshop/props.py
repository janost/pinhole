"""Things from the room that are also dreamt about: the cat, slippers, baubles and so on. Used by room.py and tiles.py."""
import math, random
import numpy as np
import bpy
from mathutils import Vector, Matrix
from kit import *

R = random.Random(36)


def fur(name, P, N, flow, col, length=.03, width=.0009, seed=0, lift=.35, parent=None):
    """Hair as thin three-sided ribbons bent over the skin. P, N, flow, col are arrays, one row per strand."""
    r = np.random.default_rng(seed)
    n = len(P)
    N = N / np.linalg.norm(N, axis=1, keepdims=True)
    d = flow - (flow * N).sum(1, keepdims=True) * N
    d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-6
    d += r.normal(0, .28, (n, 3))
    s = np.cross(N, d)
    s /= np.linalg.norm(s, axis=1, keepdims=True) + 1e-6
    L = (length * (.65 + .7 * r.random(n)))[:, None]
    p0, p1, p2 = P - N * .002, P + (N * (lift + .25) + d * .55) * L * .6, P + (N * lift + d) * L
    V = np.stack([p0 - s * width, p0 + s * width, p1 - s * width * .8, p1 + s * width * .8, p2], 1).reshape(-1, 3)
    i = np.arange(n)[:, None] * 5
    me = bpy.data.meshes.new(name)
    F = np.concatenate([i + [0, 1, 3], i + [0, 3, 2], i + [2, 3, 4]], 1).reshape(-1, 3)
    me.vertices.add(len(V))
    me.vertices.foreach_set('co', V.ravel())
    me.loops.add(F.size)
    me.loops.foreach_set('vertex_index', F.ravel().astype(np.int32))
    me.polygons.add(len(F))
    me.polygons.foreach_set('loop_start', np.arange(0, F.size, 3, dtype=np.int32))
    a = me.color_attributes.new('hair', 'FLOAT_COLOR', 'POINT')
    c = np.ones((len(V), 4))
    jit = (.8 + .4 * r.random(n))[:, None]
    c[:, :3] = np.repeat(np.clip(col * jit, 0, 1), 5, 0)
    a.data.foreach_set('color', c.ravel())
    me.update(calc_edges=True)
    m = mat('fur' + name, rough=.55, spec=.35, sheen=.3)
    t = m.node_tree.nodes.new('ShaderNodeVertexColor')
    t.layer_name = 'hair'
    m.node_tree.links.new(t.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    o.parent = parent
    bpy.context.collection.objects.link(o)
    return o


def blobs(parts, n, seed=0):
    """Points and normals on the outside of a union of ellipsoids. parts: (centre, radii, colour function, flow)."""
    r = np.random.default_rng(seed)
    area = np.array([(p[1][0] * p[1][1] * p[1][2]) ** (2 / 3) for p in parts])
    out = []
    for k, (c, q, colour, flow) in enumerate(parts):
        m = int(n * area[k] / area.sum())
        d = r.normal(size=(m, 3))
        d /= np.linalg.norm(d, axis=1, keepdims=True)
        c, q = np.array(c), np.array(q)
        P, N = c + d * q, d / q
        keep = np.ones(m, bool)
        for j, (c2, q2, *_) in enumerate(parts):
            if j != k:
                keep &= (((P - np.array(c2)) / np.array(q2)) ** 2).sum(1) > .93
        P, N = P[keep], N[keep]
        out.append((P, N, flow(P) if callable(flow) else np.tile(flow, (len(P), 1)).astype(float), colour(P)))
    return [np.concatenate(x) for x in zip(*out)]


GINGER, CREAM, RUST = np.array(hexc('#d9812f')), np.array(hexc('#f7e3c0')), np.array(hexc('#9a4412'))


def tabby(scale=1, phase=0, axis=0):
    def f(P):
        s = np.sin(P[:, axis] / scale * 95 + 1.6 * np.sin(P[:, 1 - axis] / scale * 40 + phase) + phase)
        k = np.clip(s * 1.6 - .5, 0, 1)[:, None]
        return GINGER * (1 - k) + RUST * k
    return f


def cat_curled(n=260000, loc=(0, 0, 0), rot=0, size=1.):
    """A cat asleep in a circle, seen from above. About 40 cm across, nose tucked under its tail."""
    e = bpy.data.objects.new('cat', None)
    bpy.context.collection.objects.link(e)
    e.location, e.rotation_euler, e.scale = loc, (0, 0, rot), (size,) * 3
    skin = mat('catskin', '#c0702c', .9)
    parts = []
    ring = lambda a, r: np.array([math.cos(a) * r, math.sin(a) * r, 0])

    def swirl(P):
        return np.stack([P[:, 1], -P[:, 0], np.zeros(len(P))], 1)

    def bands(P):
        a = np.arctan2(P[:, 1], P[:, 0])
        q = np.hypot(P[:, 0], P[:, 1])
        k = np.clip(np.sin(a * 13 + 3 * np.sin(q * 38)) * 1.8 - .7, 0, 1)[:, None]
        c = GINGER * (1 - k) + RUST * k
        w = np.clip((.062 - q) * 40, 0, 1)[:, None]
        return c * (1 - w) + CREAM * w
    # spine: rump round to shoulders, a horseshoe
    for i in range(15):
        t = i / 14
        a = -2.35 + t * 4.3
        r = .108 + .012 * math.sin(t * 3.1)
        w = .062 + .03 * math.sin((t * .82 + .12) * math.pi)
        parts.append((ring(a, r) + [0, 0, w * .85], (w, w, w * 1.02), bands, swirl))
    parts.append(((0.0, 0, .035), (.085, .085, .05), bands, swirl))
    # head on the paws, chin inwards
    h = ring(2.75, .098) + np.array([0, 0, .088])
    face = lambda P: np.where((np.hypot(P[:, 0] - h[0] - .035, P[:, 1] - h[1] + .035) < .03)[:, None], CREAM, tabby(1, 1, 1)(P))
    away = lambda P: P - (h + np.array([.055, -.045, .0]))
    parts.append((h, (.062, .058, .05), face, away))
    parts.append((h + [.037, -.034, -.008], (.03, .03, .024), lambda P: np.tile(CREAM, (len(P), 1)), away))
    # tail wraps the front
    for i in range(26):
        t = i / 25
        a = -2.45 + t * -1.75
        r = .165 - .05 * t + .012 * math.sin(t * 3)
        k = lambda P, t=t: np.tile(CREAM if t > .86 else (RUST if int(t * 13) % 2 else GINGER), (len(P), 1))
        parts.append((ring(a, r) + [0, 0, .036 + .02 * t], (.027, .027, .027), k, swirl))
    # paws
    for i, (x, y) in enumerate(((-.03, -.03), (-.045, -.062))):
        parts.append(((x, y, .062), (.03, .02, .018), lambda P: np.tile(CREAM, (len(P), 1)), (1., .2, 0)))
    for i, (c, q, *_) in enumerate(parts):
        ball(f'catb{i}', tuple(np.array(q) * .97), tuple(c), skin, 20, parent=e)
    P, N, F, C = blobs(parts, n, 4)
    fur('cat', P, N, F, C, .024, .00055, 5, parent=e)
    ear, inner = mat('catear', '#b9621f', .9), mat('catinner', '#e6a08c', .8, sss=.3)
    for s in (-1, 1):
        base = h + np.array([-.018, .016, .045]) + np.array([.034, .037, 0]) * s
        tip = base + np.array([-.05, .044, .034]) + np.array([.016, .016, 0]) * s
        side = np.array([.7, .72, 0]) * .028
        add('ear', [base - side, base + side, base + np.array([-.012, .012, .0]), tip], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], ear, parent=e)
        add('earin', [base - side * .7 + [.002, -.002, .002], base + side * .7 + [.002, -.002, .002], tip * .85 + base * .15 + [.002, -.002, 0]], [(0, 1, 2)], inner, parent=e)
        q = h + np.array([.022, -.019, .055]) + np.array([.021, .021, 0]) * s
        d = np.array([.014, .014, 0]) * s
        tube('eye', [q - d * .8 + [-.004, .004, .002], q + [.003, -.003, 0], q + d * .8 + [-.004, .004, .0]], .0024, mat('lash', '#2a1206', .5), 10, 6, parent=e)
    ball('nose', (.0085, .0085, .006), tuple(h + [.056, -.052, .026]), mat('catnose', '#e0806e', .4), 12, parent=e)
    r = random.Random(3)
    for i in range(12):
        q = h + np.array([.052, -.048, .004])
        s = 1 if i % 2 else -1
        d = np.array([.5, .52, 0]) * s + np.array([.35, -.35, .5]) * (r.random() - .1)
        tube('whisk', [q + d * .02, q + d * .055 + [0, 0, .006], q + d * .1 + [0, 0, -.004]], .0004, mat('whisker', '#fff8ea', .4), 8, 4, parent=e)
    return e


def cat_loaf(n=120000, loc=(0, 0, 0), size=1.):
    """The same cat sitting on something warm, facing -y, with its tail hanging over the edge."""
    e = bpy.data.objects.new('loaf', None)
    bpy.context.collection.objects.link(e)
    e.location, e.scale = loc, (size,) * 3
    skin = mat('catskin', '#c0702c', .9)
    H = np.array([-.13, -.075, .142])
    back = lambda P: np.stack([np.ones(len(P)), np.zeros(len(P)), -.6 * np.ones(len(P))], 1)
    face = lambda P: np.stack([P[:, 0] - H[0], .2 * np.ones(len(P)), P[:, 2] - H[2] + .02], 1)
    cream = lambda P: np.tile(CREAM, (len(P), 1))

    def mask(P):
        x, z = P[:, 0] - H[0], P[:, 2] - H[2]
        w = np.clip((.034 - np.hypot(x * 1.15, z + .032)) * 90, 0, 1)[:, None]
        k = np.clip(np.sin(np.abs(x) * 330 + z * 120) * 1.5 - .5, 0, 1)[:, None] * (z > .005)[:, None]
        return (GINGER * (1 - k) + RUST * k) * (1 - w) + CREAM * w
    parts = [((.03, .0, .085), (.2, .105, .095), tabby(1, 0, 0), back), ((.12, .0, .09), (.12, .115, .1), tabby(1, 2, 0), back),
             ((-.08, -.045, .08), (.085, .08, .085), tabby(1, 1, 0), back), ((-.11, -.095, .055), (.055, .045, .055), cream, (0, 0, -1)),
             (tuple(H), (.064, .054, .052), mask, face), (tuple(H + [0, -.04, -.02]), (.031, .024, .02), cream, face),
             ((-.155, -.12, .017), (.026, .04, .018), cream, (0, -1, 0)), ((-.085, -.12, .017), (.026, .04, .018), cream, (0, -1, 0))]
    q = curve_pts([(.2, .0, .05), (.27, -.08, .03), (.285, -.152, -.01), (.28, -.158, -.1), (.255, -.158, -.19), (.275, -.158, -.25), (.31, -.16, -.275)], 30)
    for i, c in enumerate(q):
        col = CREAM if i > 26 else (RUST if i // 3 % 2 else GINGER)
        parts.append((tuple(c), (.021, .021, .021), lambda P, col=col: np.tile(col, (len(P), 1)), q[min(i + 1, 29)] - q[max(i - 1, 0)]))
    for i, (c, r, *_) in enumerate(parts):
        ball(f'loafb{i}', tuple(np.array(r) * .97), tuple(c), skin, 20, parent=e)
    P, N, F, C = blobs(parts, n, 4)
    fur('loaf', P, N, F, C, .02, .0007, 5, parent=e)
    ear, inner = mat('catear', '#b9621f', .9), mat('catinner', '#e6a08c', .8, sss=.3)
    for s in (-1, 1):
        b = H + np.array([s * .038, .0, .034])
        tip = b + np.array([s * .016, .004, .058])
        w = np.array([.024, 0, -s * .012])
        add('ear', [b - w, b + w, b + np.array([0, .018, 0]), tip], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], ear, parent=e)
        add('earin', [b - w * .7 - [0, .003, 0], b + w * .7 - [0, .003, 0], tip * .88 + b * .12 - [0, .003, 0]], [(0, 1, 2)], inner, parent=e)
        m = H + np.array([s * .025, -.0565, .008])
        tube('eye', [m + [-.013, .006, .004], m + [0, -.002, -.002], m + [.013, .006, .004]], .0019, mat('lash', '#2a1206', .5), 10, 6, parent=e)
        for j in range(4):
            a = H + np.array([s * .016, -.062, -.018])
            tube('whisk', [a, a + [s * .04, -.012, .012 - j * .008], a + [s * .085, -.01, .008 - j * .014]], .0005, mat('whisker', '#fff8ea', .4), 8, 4, parent=e)
    ball('nose', (.0075, .006, .0055), tuple(H + [0, -.064, -.009]), mat('catnose', '#e0806e', .4), 12, parent=e)


def slipper(m_up, m_in, m_sole, side=1, parent=None):
    """One slipper, toe towards +y, sole on z = 0, 29 cm long. side mirrors it."""
    L = .29

    def half(y):  # half width along the sole, y 0 (heel) .. 1 (toe)
        return .049 * (max(0, 1 - ((y - .74) / .2605) ** 2) ** .5 if y > .74 else (.72 + .28 * math.sin((y - .25) / .98 * math.pi) if y > .1 else .69 * max(0, 1 - ((.1 - y) / .101) ** 2) ** .5))
    bend = lambda y: side * .012 * math.sin(y * math.pi * 1.1 - .5)

    def sole(u, v):
        a = u * math.tau
        y = .5 - .5 * math.cos(a)
        w = half(y) * (1 if a < math.pi else -1) * 1.06
        z = [0, 0, .016, .018][min(3, int(v * 3 + .5))]
        k = [0, 1, 1, 0][min(3, int(v * 3 + .5))]
        return bend(y) + w * k, (y - .5) * L * (1.03 * k), z
    surf('sole', sole, 72, 3, m_sole, wrap_u=True, parent=parent)

    top = lambda y: .018 + (.058 + .022 * math.sin(min(1, (y - .3) / .7 * 1.05) * math.pi)) * max(0., 1 - max(0, (y - .72) / .29) ** 2.4) ** .5

    def upper(u, v):  # over the foot from the opening to the toe
        y = .43 + .57 * (1 - (1 - u) ** 2.2)
        a = (v - .5) * math.pi
        sq = lambda t: math.copysign(abs(t) ** .8, t)
        return bend(y) + half(y) * 1.03 * sq(math.sin(a)), (y - .5) * L, .014 + (top(y) - .014) * abs(math.cos(a)) ** .62 + .012 * (1 - u) ** 6

    def back(u, v):  # the low wall round the heel
        t = (u - .5) * 2
        y = .5 * abs(t) ** 1.7 + .004
        w = half(max(y, .004)) * 1.04 * (1 if t > 0 else -1)
        return bend(y) + w * (1 + .1 * math.sin(v * math.pi)), (y - .5) * L, .014 + v * (.046 + .022 * abs(t) ** 3)
    surf('upper', upper, 40, 30, m_up, parent=parent)
    surf('back', back, 60, 8, m_up, parent=parent)

    surf('insole', lambda u, v: (bend(.01 + v * .8) + half(.01 + v * .8) * .95 * (u * 2 - 1), (.01 + v * .8 - .5) * L, .026), 12, 40, m_in, parent=parent)
    # a fleecy cuff round the opening
    c = []
    for i in range(41):
        t = (i / 40 - .5) * 2
        y = .5 * abs(t) ** 1.7 + .004
        c.append((bend(y) + half(max(y, .004)) * 1.06 * (1 if t > 0 else -1), (y - .5) * L, .062 + .024 * abs(t) ** 3))
    for i in range(1, 12):
        a = i / 12
        y = .5 - .06 * math.sin(a * math.pi)
        c.append((bend(y) + half(y) * 1.06 * math.cos(a * math.pi), (y - .5) * L, .086 + .012 * math.sin(a * math.pi)))
    c.append(c[0])
    P, N, F = [], [], []
    r = np.random.default_rng(8)
    q = curve_pts(c, 400)
    for i in range(16000):
        j = r.integers(1, 398)
        t = q[j + 1] - q[j - 1]
        t /= np.linalg.norm(t) + 1e-9
        d = r.normal(size=3)
        d -= t * d.dot(t)
        d /= np.linalg.norm(d) + 1e-9
        P.append(q[j] + d * .0085)
        N.append(d)
        F.append(r.normal(size=3))
    fur('cuff%d' % side, np.array(P), np.array(N), np.array(F), np.tile(np.array(hexc('#f0dcb8')), (len(P), 1)), .009, .0005, 3, .8, parent=parent)
    tube('cuffcore', c, .0085, mat('cuffcore', '#d9c096', .95), 160, 8, parent=parent)


def crown(m, r=.112, h=.085, n=9, parent=None, seed=1):
    """A paper hat out of a cracker."""
    q = np.random.default_rng(seed)
    wob = q.random(16)

    def f(u, v):
        a = u * math.tau
        k = abs((u * n) % 1 * 2 - 1)
        z = v * h * (.45 + .55 * (1 - k)) + .004 * math.sin(a * 3 + 1)
        w = 1 + .025 * math.sin(a * 5 + wob[0] * 6) + .012 * math.sin(a * 17 + v * 4) + .05 * v
        return r * .92 * w * math.cos(a), r * 1.08 * w * math.sin(a), z
    return surf('crown', f, n * 16, 8, m, wrap_u=True, smooth=False, parent=parent)
