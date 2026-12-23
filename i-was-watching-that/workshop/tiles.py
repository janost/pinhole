"""The things that line the dream, each seen from straight above in white light: colour, normals and height.

Usage: python tiles.py NAME OUT_DIR SIZE SAMPLES TEX_DIR
Writes NAME.exr; pack.py turns the lot into the page's images.
"""
import sys, math, random
sys.path.insert(0, __file__.rsplit('/', 1)[0] if '/' in __file__ else '.')
import kit
from kit import *
from props import *

name, out, size, spp, kit.TEX = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
s = reset()
V3 = Vector


def text(body, size, loc, m, depth=.004, rot=(0, 0, 0)):
    c = bpy.data.curves.new('t', 'FONT')
    c.body, c.size, c.extrude, c.bevel_depth, c.align_x, c.align_y = body, size, depth, depth * .4, 'CENTER', 'CENTER'
    o = bpy.data.objects.new('t', c)
    o.location, o.rotation_euler = loc, rot
    c.materials.append(m)
    bpy.context.collection.objects.link(o)
    return o


def spiral(c, r, turns, a0, sgn=1, n=40):
    return [(c[0] + r * (1 - t) ** 1.1 * math.cos(a0 + sgn * t * turns * math.tau), c[1] + r * (1 - t) ** 1.1 * math.sin(a0 + sgn * t * turns * math.tau), c[2]) for t in [i / n for i in range(n + 1)]]


def custard():
    b = mat('biscuit', '#e8b45c', .75, bump='grain', bump_scale=3, bump_k=.25)
    hi = mat('biscuithi', '#f3c878', .7, bump='grain', bump_scale=5, bump_k=.2)
    box('low', (.8, .6, .07), (0, 0, .04), b, .03)
    box('cream', (.77, .57, .08), (0, 0, .1), mat('cream', '#fff0b8', .5, sss=.2), .03)
    box('up', (.8, .6, .07), (0, 0, .165), b, .03)
    z = .203
    def fr(k, r):
        w, h = .4 - k, .3 - k
        p = [(math.copysign(min(1, abs(math.cos(a)) ** .22), math.cos(a)) * w, math.copysign(min(1, abs(math.sin(a)) ** .22), math.sin(a)) * h, z) for a in [i / 72 * math.tau for i in range(73)]]
        tube('frame', p, r, hi, 200, 8)
    fr(.03, .011)
    for i in range(40):  # beading round the edge
        t = i / 40 * (4 * (.355 + .255))
        W, H = .355 * 2, .255 * 2
        t = t % (2 * (W + H))
        p = (t - W / 2, -H / 2) if t < W else (W / 2, t - W - H / 2) if t < W + H else (W / 2 - (t - W - H), H / 2) if t < 2 * W + H else (-W / 2, H / 2 - (t - 2 * W - H))
        ball('bead', .0115, (*p, z), hi, 12)
    for k, r in ((1, .012), (.8, .007)):
        tube('loz', [(.225 * k, 0, z), (.11 * k, .075 * k, z), (0, .135 * k, z), (-.11 * k, .075 * k, z), (-.225 * k, 0, z), (-.11 * k, -.075 * k, z), (0, -.135 * k, z), (.11 * k, -.075 * k, z), (.225 * k, 0, z)], r, hi, 120, 8)
    text('CUSTARD', .05, (0, .024, z - .004), hi, .006)
    text('CREAM', .05, (0, -.024, z - .004), hi, .006)
    for sx in (-1, 1):
        for sy in (-1, 1):
            tube('fern', spiral((sx * .245, sy * .15, z), .082, 1.4, math.pi / 2 - sx * sy * .2 if sy > 0 else -math.pi / 2, -sx * sy), lambda t: .013 - .006 * t, hi, 120, 8)
            tube('fern', spiral((sx * .115, sy * .178, z), .05, 1.2, math.pi if sx > 0 else 0, sx * sy), lambda t: .01 - .004 * t, hi, 90, 8)
            for j in range(6):
                a = .15 + j * .3
                c = V3((sx * .245, sy * .15, z)) + V3((sx * math.cos(a), sy * math.sin(a), 0)) * .096
                o = ball('leaf', (.022, .009, .009), c, hi, 12)
                o.rotation_euler = (0, 0, math.atan2(sy * math.sin(a), sx * math.cos(a)))
        for j in (-1, 0, 1):
            ball('dot', .014 if j == 0 else .009, (sx * .33, j * .035, z), hi, 14)


def jam():
    b = mat('short', '#e9bd74', .75, bump='grain', bump_scale=3, bump_k=.3)
    lathe('disc', [(.001, .0), (.4, 0), (.42, .03), (.42, .09), (.4, .12), (.37, .125), (.36, .115), (.001, .115)], b, 96)
    heart = [(16 * math.sin(a) ** 3, 13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)) for a in [i / 80 * math.tau for i in range(81)]]
    q = [(x * .0105, y * .0105 + .02) for x, y in heart]
    tube('rim', [(x * 1.06, y * 1.06, .118) for x, y in q], .017, b, 200, 10)
    surf('jam', lambda u, v: (q[min(80, int(u * 80 + .5))][0] * v, (q[min(80, int(u * 80 + .5))][1] - .02) * v + .02, .112 + .028 * (1 - v ** 4)), 80, 12, mat('jamm', '#c00a18', .04, coat=1))
    for i in range(36):
        a = i / 36 * math.tau
        tube('ray', [(math.cos(a) * .27, math.sin(a) * .27, .114), (math.cos(a + .06) * .31, math.sin(a + .06) * .31, .122), (math.cos(a) * .35, math.sin(a) * .35, .118)], .009, b, 12, 8)
    for i in range(18):
        a = i / 18 * math.tau
        ball('dimple', .012, (math.cos(a) * .395, math.sin(a) * .395, .117), b, 12)


def sprout():
    R0 = .4
    core = mat('sproutcore', '#7fae3a', .5, sss=.2)
    ball('core', R0 * .9, (0, 0, .0), core, 48)
    def leaf_mat(i):
        m = mat('leaf%d' % i, ['#8fc043', '#7db53c', '#6aa634', '#5b972f', '#4c882b', '#a6cf55'][i % 6], .32, spec=.6, coat=.25, sss=.15, sss_col=(.01, .02, .004))
        return m
    vein = mat('vein', '#dcefa0', .4, coat=.2)
    for i in range(13):
        t = i / 12
        a0 = i * 2.39996
        tilt = .25 + 1.35 * t ** .8  # how far down the side the leaf's middle sits
        rad = R0 * (.93 + .075 * t)
        axis = V3((math.cos(a0) * math.sin(tilt), math.sin(a0) * math.sin(tilt), math.cos(tilt)))
        upv = (V3((0, 0, 1)) - axis * axis.z).normalized()
        sv = axis.cross(upv)
        ext = .95 if i < 2 else 1.05
        def pt(x, y, lift=0, i=i, rad=rad, axis=axis, upv=upv, sv=sv, ext=ext):  # x across, y towards the crown
            q = math.hypot(x, y)
            ruff = (.018 * math.sin(math.atan2(y, x) * 11 + i) + .03) * max(0, q - .72) ** 1.5 * 3.5
            d = q * ext
            dirv = (sv * x + upv * y) / (q + 1e-9)
            p = axis * math.cos(d) + dirv * math.sin(d)
            cup = -.012 * math.exp(-(x / .05) ** 2)
            return p * (rad + ruff + lift + cup)
        def f(u, v, pt=pt):
            a, r = u * math.tau, v
            k = 1 + .05 * math.sin(3 * a + i) + .02 * math.sin(9 * a)
            return pt(math.cos(a) * r * k * .92, math.sin(a) * r * k)
        surf('leaf', f, 72, 22, leaf_mat(i), wrap_u=True)
        tube('mid', [pt(0, y, .003) for y in [-.9, -.5, -.1, .3, .6, .86]], lambda t: .0115 * (1 - t) + .003, vein, 40, 8)
        for j in range(6):
            y0 = -.7 + j * .24
            for sg in (-1, 1):
                tube('side', [pt(0, y0, .002), pt(sg * .2, y0 + .2, .0015), pt(sg * (.45 - .02 * j), y0 + .33, .001), pt(sg * (.66 - .06 * j), y0 + .42, .0)], lambda t: .0055 * (1 - t) + .0015, vein, 24, 6)


def teacup():
    ch = mat('china', '#f8f5ec', .08, coat=1)
    gold, blue, rose = mat('gilt', '#d8a030', .15, metal=1), mat('cobalt', '#1c3f9e', .1, coat=1), mat('rose', '#e0567c', .15, coat=1)
    lathe('saucer', [(.001, .02), (.2, .02), (.24, .035), (.36, .06), (.44, .085), (.45, .09), (.445, .082), (.36, .05), (.2, .0), (.001, 0)], ch, 128)
    tube('r', [(math.cos(a) * .44, math.sin(a) * .44, .087) for a in [i / 60 * math.tau for i in range(61)]], .007, gold, 240, 8)
    lathe('band', [(.375, .0675), (.415, .0805), (.4155, .08), (.3755, .066)], blue, 128)
    for i in range(12):
        a = i / 12 * math.tau
        for j in range(5):
            b = j / 5 * math.tau
            ball('petal', (.012, .012, .004), (math.cos(a) * .33 + math.cos(b) * .013, math.sin(a) * .33 + math.sin(b) * .013, .058), rose, 10)
        ball('eye', (.007, .007, .006), (math.cos(a) * .33, math.sin(a) * .33, .061), gold, 10)
        o = ball('lf', (.02, .008, .003), (math.cos(a + .13) * .33, math.sin(a + .13) * .33, .056), mat('lfm', '#2f7d45', .2, coat=1), 10)
        o.rotation_euler = (0, 0, a + 1.7)
    lathe('cup', [(.12, .02), (.15, .03), (.2, .1), (.24, .2), (.262, .28), (.266, .284), (.258, .284), (.23, .2), (.19, .1), (.1, .05), (.001, .05)], ch, 128)
    tube('r2', [(math.cos(a) * .2625, math.sin(a) * .2625, .285) for a in [i / 60 * math.tau for i in range(61)]], .006, gold, 240, 8)
    lathe('tea', [(.247, .235), (.24, .236), (.001, .236)], mat('team', '#b0561a', .03, coat=1), 96)
    tube('handle', [(.25, .0, .25), (.33, .0, .265), (.39, .0, .22), (.37, .0, .14), (.24, .0, .1)], .019, ch, 60, 16, .8)
    sil = mat('silver', '#e4e4e8', .15, metal=1)
    ball('bowl', (.055, .036, .012), (-.18, -.3, .075), sil, 24).rotation_euler = (0, 0, .5)
    tube('spoon', [(-.14, -.28, .078), (.0, -.27, .085), (.18, -.32, .1), (.3, -.36, .11)], lambda t: .0065 + .008 * t ** 3, sil, 50, 8, .5)


def clock():
    br, f = mat('br', '#d9a238', .16, metal=1), mat('dial', '#fff8e4', .5)
    ink = mat('ink', '#141210', .5)
    lathe('case', [(.001, 0), (.36, 0), (.385, .03), (.385, .17), (.37, .2), (.35, .205), (.335, .19), (.33, .15), (.001, .15)], br, 128)
    lathe('dial', [(.331, .152), (.001, .152)], f, 96)
    for i in range(60):
        a, l = i / 60 * math.tau, .03 if i % 5 == 0 else .014
        box('tick', (.007 if i % 5 == 0 else .0035, l, .004), (math.sin(a) * (.32 - l / 2), math.cos(a) * (.32 - l / 2), .154), ink, 0, (0, 0, -a))
    for i in range(1, 13):
        a = i / 12 * math.tau
        text(str(i), .074, (math.sin(a) * .245, math.cos(a) * .245, .153), ink, .002)
    for x in (-1, 1):
        ball('bell', (.12, .085, .1), (x * .2, .385, .09), br, 40).rotation_euler = (0, 0, -x * .48)
        tube('foot', [(x * .24, -.3, .08), (x * .31, -.41, .08)], lambda t: .03 - .012 * t, br, 12, 14)
        ball('nub', .018, (x * .245, .47, .1), br, 16)
    tube('arch', [(-.09, .36, .14), (-.07, .45, .16), (0, .475, .165), (.07, .45, .16), (.09, .36, .14)], .012, br, 40, 10)


def denture(upper):
    gum = mat('gum', '#f0587c', .12, coat=1, sss=.35, sss_col=(.05, .015, .015))
    tooth = mat('tooth', '#fffaf0', .1, coat=1, sss=.15, sss_col=(.02, .018, .012))
    sg = 1 if upper else -1
    arch = lambda x: .3 - 1.35 * x * x - 2.5 * x ** 4  # front teeth nearest
    W = [.105, .085, .083, .075, .07] if upper else [.07, .072, .08, .078, .075]
    H = [.21, .185, .2, .165, .15] if upper else [.165, .165, .18, .155, .145]
    xs, x = [], 0
    for i, w in enumerate(W):
        xs.append(x + w / 2 * (1 - .05 * i))
        x += w * (1 - .13 * i / 2)
    base = .035 * sg
    for sx in (-1, 1):
        for i, (x0, w, h) in enumerate(zip(xs, W, H)):
            t = -2.7 * x0 - 10 * x0 ** 3
            def warp(p):
                k = .32
                return V3([math.copysign(abs(v) ** k, v) if j != 2 else v for j, v in enumerate(p)])
            edge = -sg * (.004 + .01 * (i == 1))
            c = V3((sx * x0, base - sg * h / 2 + edge * 0 - sg * .012, arch(x0) - .045))
            def shape(p, w=w, h=h, i=i):
                a = math.copysign(abs(p.x) ** .55, p.x)
                b = math.copysign(abs(p.y) ** .5, p.y)
                nar = 1 - .16 * max(0, b * sg)  # narrower at the gum
                pt = (.12 * (1 - abs(a)) if i == 2 else 0) * (1 if b * sg < 0 else 0)
                return V3((a * nar, b - pt * sg, p.z))
            o = ball('tooth', (w * .515, h * .56, .05), c, tooth, 40, shape)
            o.rotation_euler = (0, -sx * math.atan(t) * .9, 0)
    def g(u, v):
        x = (u - .5) * .84
        a = abs(x)
        k = 0  # scallop over each tooth
        for x0, w, h in zip(xs, W, H):
            if abs(a - x0) < w * .55:
                k = math.sqrt(max(0, 1 - ((a - x0) / (w * .55)) ** 2))
        lo = base + sg * (.03 * k - .055)
        th = math.pi * v
        end = max(0., 1 - (a / .42) ** 5) ** .5
        hgt = (.19 - .1 * a) * end
        y = lo + sg * hgt * (1 - math.cos(th)) / 2 + sg * .05 * (1 - end)
        z = arch(x) - .035 + .062 * math.sin(th) ** .55 - .035 * v + .006 * math.cos(a * 60) * math.sin(th)
        return x, y, z
    surf('gum', g, 150, 24, gum)
    if upper:
        ball('palate', (.3, .1, .16), (0, .06, -.02), gum, 32)
    else:
        ball('floor', (.3, .1, .16), (0, -.07, -.02), gum, 32)


def pie():
    p = mat('pastry', '#dca04e', .65, bump='grain', bump_scale=3, bump_k=.4)
    dk = mat('pastryd', '#b8722c', .7, bump='grain', bump_scale=4, bump_k=.4)
    def edge(u, v):
        a, t = u * math.tau, v
        w = 1 + .035 * math.cos(a * 22) * math.sin(t * math.pi)
        r = [.33, .4, .43, .41, .37][min(4, int(t * 4 + .5))] * w
        z = [.0, .06, .14, .165, .12][min(4, int(t * 4 + .5))]
        return r * math.cos(a), r * math.sin(a), z
    surf('edge', edge, 264, 4, dk, wrap_u=True)
    surf('lid', lambda u, v: (v * .385 * math.cos(u * math.tau), v * .385 * math.sin(u * math.tau), .125 + .035 * (1 - v ** 2) + .003 * math.sin(v * 30)), 96, 20, p, wrap_u=True)
    for i in range(22):
        a = (i + .5) / 22 * math.tau
        tube('crimp', [(math.cos(a) * .37, math.sin(a) * .37, .15), (math.cos(a) * .425, math.sin(a) * .425, .155)], .011, p, 8, 8)
    st = []
    for k in range(10):
        a, q = math.pi * k / 5 + math.pi / 2, .27 if k % 2 == 0 else .125
        st.append((q * math.cos(a), q * math.sin(a)))
    n = len(st)
    o = add('star', [(x, y, .13) for x, y in st] + [(x, y, .185) for x, y in st] + [(0, 0, .205)], [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)] + [(n + k, n + (k + 1) % n, 2 * n) for k in range(n)], p)
    b = o.modifiers.new('b', 'BEVEL'); b.width, b.segments = .018, 4
    R = random.Random(5)
    snow = mat('icing', '#ffffff', .9)
    for i in range(900):
        a, r = R.random() * math.tau, .38 * R.random() ** .5
        x, y = r * math.cos(a), r * math.sin(a)
        ball('dust', R.uniform(.0015, .0045), (x, y, .162 + .035 * (1 - (r / .385) ** 2) + (.03 if r < .15 else 0)), snow, 6)


def doily():
    y = mat('yarn', '#ffffff', .85, sheen=.3)
    ring = lambda r, amp=0, n=0, th=.0085, ph=0, z=.02, pw=1: tube('ring', [((r + amp * math.cos(n * a + ph)) * math.cos(a + .0), (r + amp * math.cos(n * a + ph)) * math.sin(a), z + .006 * math.sin(n * a * .5)) for a in [i / 720 * math.tau for i in range(721)]], th, y, 1440, 6)
    for r in (.035, .1, .185, .285, .37):
        ring(r, th=.009)
    ring(.0675, .03, 12, .007)
    ring(.0675, .03, 12, .007, math.pi, .027)
    ring(.142, .04, 18, .0075)
    ring(.142, .04, 18, .0075, math.pi, .027)
    ring(.235, .048, 12, .008)
    ring(.235, .048, 12, .008, math.pi, .027)
    ring(.328, .04, 36, .007)
    ring(.328, .04, 36, .007, math.pi, .027)
    for i in range(24):
        a = i / 24 * math.tau
        c = [(.372, 0), (.41, .038), (.448, .024), (.46, 0), (.448, -.024), (.41, -.038), (.372, 0)]
        tube('shell', [(math.cos(a) * u - math.sin(a) * v, math.sin(a) * u + math.cos(a) * v, .022) for u, v in c], .008, y, 48, 6)
        for w in (-.02, 0, .02):
            tube('fan', [(math.cos(a) * .37, math.sin(a) * .37, .02), (math.cos(a) * .44 - math.sin(a) * w, math.sin(a) * .44 + math.cos(a) * w, .02)], .005, y, 8, 6)
        ball('picot', .011, (math.cos(a) * .47, math.sin(a) * .47, .022), y, 10)
    for i in range(12):
        a = i / 12 * math.tau
        o = ball('petal', (.034, .013, .009), (math.cos(a) * .235, math.sin(a) * .235, .02), y, 14)
        o.rotation_euler = (0, 0, a)


def sweet():
    foil = mat('foil', '#ff1030', .16, metal=.75, coat=1, bump='grain', bump_scale=1.2, bump_k=.5)
    q = np.random.default_rng(3).normal(size=(14, 3))
    def cr(p):
        return sum(abs(math.sin(4.2 * (p[0] * w[0] + p[1] * w[1] + p[2] * w[2]) + i)) for i, w in enumerate(q)) / len(q)
    def body(p):
        a, b, c = [math.copysign(abs(t) ** .7, t) for t in p]
        k = 1 + .14 * (cr((a * 1.5, b * 1.5, c * 1.5)) - .6)
        return V3((a * k, b * k, c * k))
    ball('toffee', (.215, .17, .13), (0, 0, .13), foil, 128, body)
    for sg in (-1, 1):
        def fan(u, v, sg=sg):
            t = v
            w = .03 + .2 * t ** 1.15
            a = (u - .5) * 2
            pl = abs((u * 9) % 1 * 2 - 1)
            x = .19 + .29 * t + .035 * math.sin(u * 23) * t + (.03 * (1 - a * a)) * t
            z = .13 + (pl - .5) * (.03 + .06 * t) + .03 * math.sin(a * 3 + sg) * t + .04 * (1 - t) * (1 - a * a)
            yy = a * w + .012 * math.sin(v * 9 + u * 5)
            return sg * x, yy, z
        surf('fan', fan, 144, 24, foil)
        ball('pinch', (.035, .04, .04), (sg * .205, 0, .13), foil, 40, body)


def cat():
    cat_curled(300000, (.0, .0, 0), .4, 2.1)


def shoe():
    e = bpy.data.objects.new('e', None)
    bpy.context.collection.objects.link(e)
    e.scale = (3.05,) * 3
    slipper(mat('slip', rough=.95, tex='slipper', scale=1.6, sheen=.3), mat('insole', '#b08f5c', 1), mat('solem', '#1c1410', .8), 1, e)


{'custard': custard, 'jam': jam, 'sprout': sprout, 'teacup': teacup, 'clock': clock, 'upper': lambda: denture(1), 'lower': lambda: denture(0),
 'pie': pie, 'doily': doily, 'sweet': sweet, 'cat': cat, 'shoe': shoe}[name]()
world(.85)
light('AREA', 'key', (-1.2, 1.4, 2.2), 26, '#fff6ea', 1.6, (math.radians(-32), math.radians(-28), 0))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
bpy.context.collection.objects.link(cam)
s.camera = cam
cam.data.type, cam.data.ortho_scale, cam.location = 'ORTHO', {'sweet': 1.1, 'shoe': 1.07}.get(name, 1), (0, 0, 2)
s.render.film_transparent = True
s.view_layers[0].use_pass_z = s.view_layers[0].use_pass_normal = True
render(f'{out}/{name}.exr', size, size, spp, 'OPEN_EXR_MULTILAYER')
