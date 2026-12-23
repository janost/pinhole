"""The living room, path-traced from the armchair.

Usage: python room.py MODE LAYER OUT.exr WIDTH SAMPLES TEX_DIR
MODE   eye   what he sees
       near  the same, 2.4 times closer, for flying into the telly
       pano  the whole room and him in it, as an equirectangular view from in front of the telly
       him   the middle of that view as an ordinary 64 degree picture, for when it gets close
LAYER  dusk lamp tree telly fire: one light at a time, so the page can mix them. 'all' lights everything.
"""
import sys, math, random, json
sys.path.insert(0, __file__.rsplit('/', 1)[0] if '/' in __file__ else '.')
import kit
from kit import *
from props import *
from bpy_extras.object_utils import world_to_camera_view

mode, layer, out, width, spp, kit.TEX = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5]), sys.argv[6]
ZOOM = 2.4 if mode == 'near' else 1
if mode == 'near':
    mode = 'eye'
s = reset()
R = random.Random(1983)
on = lambda *n: layer == 'all' or layer in n
WALL, LEFT, RIGHT = 3.3, -2.3, 2.35

# shell
wall = mat('wall', rough=.85, tex='wallpaper', scale=1)
add('back', [(LEFT, WALL, 0), (RIGHT, WALL, 0), (RIGHT, WALL, 2.45), (LEFT, WALL, 2.45)], [(0, 1, 2, 3)], wall, uv=[(0, 0), (11.6, 0), (11.6, 6.1), (0, 6.1)])
for x in (LEFT, RIGHT):
    add('side', [(x, -1.6, 0), (x, WALL, 0), (x, WALL, 2.45), (x, -1.6, 2.45)], [(0, 1, 2, 3)], wall, uv=[(0, 0), (12.2, 0), (12.2, 6.1), (0, 6.1)])
add('behind', [(LEFT, -1.6, 0), (RIGHT, -1.6, 0), (RIGHT, -1.6, 2.45), (LEFT, -1.6, 2.45)], [(0, 1, 2, 3)], wall, uv=[(0, 0), (11.6, 0), (11.6, 6.1), (0, 6.1)])
add('floor', [(LEFT, -1.6, 0), (RIGHT, -1.6, 0), (RIGHT, WALL, 0), (LEFT, WALL, 0)], [(0, 1, 2, 3)], mat('carpet', rough=1, tex='carpet', bump='fine', bump_scale=3, bump_k=.6, sheen=.2), uv=[(0, 0), (2.3, 0), (2.3, 2.45), (0, 2.45)])
add('ceiling', [(LEFT, -1.6, 2.45), (LEFT, WALL, 2.45), (RIGHT, WALL, 2.45), (RIGHT, -1.6, 2.45)], [(0, 1, 2, 3)], mat('ceiling', '#efe6d4', .9))
white = mat('gloss', '#efe8d8', .35)
box('skirt', (4.7, .03, .14), (0, WALL - .015, .07), white)
box('rail', (4.7, .035, .05), (0, WALL - .017, 2.32), white)

# window, with dusk outside and nets
wx, wz, ww, wh = -1.42, 1.5, 1.25, 1.1
sky = bpy.data.materials.new('sky')
sky.use_nodes = True
nt = sky.node_tree
nt.nodes.clear()
em, o, tc, sp, rp = [nt.nodes.new('ShaderNode' + n) for n in ('Emission', 'OutputMaterial', 'TexCoord', 'SeparateXYZ', 'ValToRGB')]
rp.color_ramp.elements[0].color, rp.color_ramp.elements[1].color = (*hexc('#ff9a5c'), 1), (*hexc('#1c3a8c'), 1)
e = rp.color_ramp.elements.new(.3)
e.color = (*hexc('#c878a8'), 1)
e = rp.color_ramp.elements.new(.55)
e.color = (*hexc('#4a66c0'), 1)
nt.links.new(tc.outputs['UV'], sp.inputs[0]); nt.links.new(sp.outputs[1], rp.inputs[0]); nt.links.new(rp.outputs[0], em.inputs[0]); nt.links.new(em.outputs[0], o.inputs[0])
em.inputs[1].default_value = 7 if on('dusk') else 0
add('sky', [(wx - ww / 2, WALL - .012, wz - wh / 2), (wx + ww / 2, WALL - .012, wz - wh / 2), (wx + ww / 2, WALL - .012, wz + wh / 2), (wx - ww / 2, WALL - .012, wz + wh / 2)], [(0, 1, 2, 3)], sky, uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
dark = mat('outside', '#0a0d18', 1)
for i in range(7):  # roofs over the road
    x = wx - ww / 2 + i * ww / 6
    add('roof', [(x - .13, WALL - .013, wz - wh / 2), (x + .13, WALL - .013, wz - wh / 2), (x + .13, WALL - .013, wz - .3 + .05 * (i % 2)), (x, WALL - .013, wz - .2 + .05 * (i % 2)), (x - .13, WALL - .013, wz - .3 + .05 * (i % 2))], [(0, 1, 2, 3, 4)], dark)
    if i % 3 != 1:
        box('lit', (.05, .002, .06), (x + .02, WALL - .015, wz - .4), mat('lit', '#ffb84a', emit='#ffb84a', strength=9 if on('dusk') else 0), 0)
for a, b, c, d in ((ww + .12, .06, 0, wh / 2 + .03), (ww + .12, .06, 0, -wh / 2 - .03)):
    box('frame', (a, .07, b), (wx + c, WALL - .03, wz + d), white)
for x in (-ww / 2 - .03, 0, ww / 2 + .03):
    box('frame', (.06 if x else .035, .07, wh + .1), (wx + x, WALL - .03, wz), white)
box('frame', (ww, .06, .03), (wx, WALL - .03, wz + .18), white)
box('sill', (ww + .24, .16, .035), (wx, WALL - .08, wz - wh / 2 - .07), white)
curt = mat('curtain', '#8d2f22', .9, bump='fine', bump_scale=4, sheen=.3)
for sx in (-1, 1):
    surf('curtain', lambda u, v, sx=sx: (wx + sx * (ww / 2 + .16 - .02 * math.sin(v * 3)) + sx * (u - .5) * (.36 - .1 * math.exp(-((v - .38) / .14) ** 2)), WALL - .12 + .035 * math.sin(u * 40 + v * 2) - .012 * math.sin(u * 17), .55 + v * 1.65), 90, 12, curt)
box('pelmet', (ww + .75, .16, .2), (wx, WALL - .1, 2.2), curt, .02)

# fireplace: 1950s beige tiles and a gas fire
fx = 1.42
tile = mat('tile', '#c9a87c', .25, coat=.5)
for i in range(8):
    for j in range(7):
        x, z = fx - .56 + (i + .5) * .14, (j + .5) * .14
        if not (1 < i < 6 and j < 5):
            box('tile', (.136, .1, .136), (x, WALL - .05, z), tile, .008, seg=2)
box('mantel', (1.3, .26, .055), (fx, WALL - .13, 1.01), mat('wood', '#5a2f16', .35, bump='grain', bump_scale=1, coat=.3), .012)
box('hearth', (1.25, .42, .05), (fx, WALL - .22, .025), tile, .012)
box('fireback', (.6, .02, .72), (fx, WALL - .012, .35), mat('soot', '#120d0a', .9))
box('gasfire', (.5, .12, .5), (fx, WALL - .1, .3), mat('fire', '#7b6a4c', .4, metal=.8), .03)
box('gasmouth', (.42, .06, .3), (fx, WALL - .15, .33), mat('soot'), .02)
glow = mat('glow', '#ff7a30', .9, emit='#ff5a14', strength=26 if on('fire') else 0)
for i in range(4):
    lathe('mantle', [(.001, 0), (.034, .0), (.036, .1), (.03, .22), (.001, .235)], glow, 16, loc=(fx - .15 + i * .1, WALL - .17, .21))
for i in range(9):
    tube('guard', [(fx - .2, WALL - .2, .21 + i * .033), (fx, WALL - .225, .21 + i * .033), (fx + .2, WALL - .2, .21 + i * .033)], .0025, mat('chrome', '#d8d8d8', .2, metal=1), 10, 6)
if on('fire'):
    light('AREA', 'firelight', (fx, WALL - .28, .34), 14, '#ff6a1c', .4, (math.radians(-90), 0, 0), .26)

# on the mantelpiece: carriage clock, cards, brass candlesticks, holly
brass = mat('brass', '#c9942e', .22, metal=1)
box('clock', (.12, .09, .015), (fx, WALL - .13, 1.045), brass, .004)
box('clock', (.12, .09, .015), (fx, WALL - .13, 1.215), brass, .004)
for sx in (-1, 1):
    for sy in (-1, 1):
        box('clockpost', (.012, .012, .17), (fx + sx * .05, WALL - .13 + sy * .037, 1.13), brass, .003)
face = mat('face', '#f7f1e0', .4)
add('clockface', [(fx - .046, WALL - .168, 1.055), (fx + .046, WALL - .168, 1.055), (fx + .046, WALL - .168, 1.205), (fx - .046, WALL - .168, 1.205)], [(0, 1, 2, 3)], face)
black = mat('black', '#0a0a0a', .4)
for a, l in ((0, .03), (math.radians(90), .02)):
    box('hand', (.003, .001, l), (fx + math.sin(a) * l / 2, WALL - .17, 1.14 + math.cos(a) * l / 2), black, 0, (0, a, 0))
for i in range(12):
    a = i * math.pi / 6
    box('mark', (.0025, .001, .008), (fx + math.sin(a) * .038, WALL - .1695, 1.14 + math.cos(a) * .038), black, 0, (0, a, 0))
for x in (-.5, .5):
    lathe('stick', [(.001, 0), (.045, 0), (.045, .01), (.012, .025), (.016, .06), (.01, .09), (.014, .13), (.022, .145), (.012, .146)], brass, 32, loc=(fx + x, WALL - .13, 1.038))
    lathe('candle', [(.0105, 0), (.0105, .16), (.001, .162)], mat('wax', '#e02a35', .5, sss=.3), 20, loc=(fx + x, WALL - .13, 1.18))
cards = ['#e8364a', '#f4ecd8', '#2a6a4a', '#2a4fae', '#f0c040', '#f4ecd8', '#b02a5a']
for i, x in enumerate((-.4, -.27, -.16, .13, .25, .37, .44)):
    c, h = mat('card' + str(i), cards[i], .6), .13 + .05 * ((i * 7) % 3) / 2
    for t in (-.35, .35):
        box('card', (.1, .002, h), (fx + x, WALL - .12 + t * .05, 1.038 + h / 2), c, 0, (0, 0, t))

# three plaster ducks
def duck(x, z, k):
    e = bpy.data.objects.new('duck', None)
    bpy.context.collection.objects.link(e)
    e.location, e.rotation_euler, e.scale = (x, WALL - .02, z), (0, math.radians(-24), 0), (k,) * 3
    body, head, wing = mat('duckb', '#5e3d28', .25, coat=.6), mat('duckh', '#0f5a3c', .2, coat=.8), mat('duckw', '#39527a', .25, coat=.6)
    ball('duck', (.13, .035, .05), (0, 0, 0), body, 32, lambda p: Vector((p.x, p.y, p.z * (1 - .45 * max(0, -p.x)))), parent=e)
    tube('neck', [(.09, 0, .01), (.15, 0, .035), (.2, 0, .04)], lambda t: .026 - .008 * t, head, 20, 14, parent=e)
    ball('head', (.034, .026, .027), (.215, 0, .042), head, 24, parent=e)
    ball('ring', (.012, .023, .022), (.125, 0, .024), white, 20, parent=e)
    ball('bill', (.03, .013, .008), (.257, -.002, .036), mat('bill', '#e0a02a', .3), 16, parent=e)
    ball('eye', .005, (.223, -.024, .05), black, 10, parent=e)
    for j in range(3):
        ball('wing', (.1 - .015 * j, .012, .03), (-.03 - .035 * j, -.03 + .004 * j, .05 + .035 * j), wing if j else mat('ducks', '#e8dfc8', .3), 24, parent=e).rotation_euler = (0, .65 + .12 * j, 0)
    ball('tail', (.05, .014, .02), (-.14, 0, .012), white, 16, parent=e)
for x, z, k in ((-.33, 1.63, .74), (.08, 1.74, .86), (.53, 1.85, 1.0)):
    duck(x, z, k)

# television, 26 inch, on its stand
veneer = mat('veneer', '#6b3a1c', .4, bump='grain', bump_scale=1, coat=.35)
TX, TY, TZ, SW, SH = .1, 2.36, .93, .56, .42
stand = mat('stand', '#3d2010', .4, coat=.2)
for z, h in ((.02, .04), (.3, .025), (.6, .03)):
    box('stand', (.95, .46, h), (TX, TY + .24, z), stand)
for x in (-.46, .46):
    box('stand', (.03, .46, .6), (TX + x, TY + .24, .3), stand)
box('video', (.46, .34, .1), (TX - .12, TY + .2, .365), mat('video', '#26262a', .35, metal=.4), .006)
add('digits', [(TX - .02, TY + .029, .355), (TX + .07, TY + .029, .355), (TX + .07, TY + .029, .375), (TX - .02, TY + .029, .375)], [(0, 1, 2, 3)], mat('digits', '#103020', emit='#30ffb0', strength=.8))
for i in range(9):
    box('tape', (.025, .19, .105), (TX + .2 + i * .027, TY + .13, .365), mat('tape%d' % (i % 4), ['#1a1a1c', '#8a1f24', '#d8c9a0', '#1f3a5c'][i % 4], .5), .002)
box('tvback', (.7, .4, .5), (TX, TY + .3, TZ), black, .06)
for z in (-.28, .28):
    box('tvcase', (.86, .3, .05), (TX, TY + .13, TZ + z), veneer, .012)
for x in (-.415, .415):
    box('tvcase', (.035, .3, .6), (TX + x, TY + .13, TZ), veneer, .012)
bez = mat('bezel', '#17130f', .35)
sx = 0.0  # the screen is centred on his nose
def frame(u, v):  # a rounded surround that dips to the glass
    a = u * math.tau
    c, q = math.cos(a), math.sin(a)
    p = 5
    n = (abs(c) ** p + abs(q) ** p) ** (-1 / p)
    k = [1.16, 1.1, 1.02, .985][min(3, int(v * 3 + .5))]
    return sx + c * n * SW / 2 * k, TY + [-.006, -.026, -.02, -.002][min(3, int(v * 3 + .5))], TZ + q * n * SH / 2 * k
surf('bezel', frame, 120, 3, bez, wrap_u=True)
add('panelback', [(TX - .4, TY + .0, TZ - .26), (TX + .4, TY + .0, TZ - .26), (TX + .4, TY + .0, TZ + .26), (TX - .4, TY + .0, TZ + .26)], [(0, 1, 2, 3)], mat('panel', '#231a12', .5))
def glass(u, v):
    x, z = (u - .5) * 2, (v - .5) * 2
    return sx + x * SW / 2, TY - .004 - .02 * (1 - (x * x + z * z) / 2), TZ + z * SH / 2
telly = on('telly')
surf('screen', glass, 32, 24, mat('screen', '#050607', .06, spec=.6, emit='#dfeaff', strength=6 if telly else 0))
px = TX + .335
for i in range(16):
    box('grille', (.1, .006, .006), (px, TY - .003, TZ - .21 + i * .014), black, .001)
for i, z in enumerate((.19, .1)):
    lathe('knob', [(.033, 0), (.033, .012), (.026, .03), (.001, .032)], mat('knob', '#b9ad98', .3, metal=.7), 32, loc=(px, TY - .002, TZ + z), rot=(math.radians(90), 0, 0))
    box('knobline', (.004, .003, .024), (px + .006, TY - .035, TZ + z + .008), black, 0, (0, .6 + i, 0))

# the cat lives on top of it, for the warmth
top = TZ + .305
cat_loaf(150000 if mode == 'eye' else 60000, (TX - .06, TY + .15, top - .004), 1.05)
if on('lamp'):
    light('AREA', 'catlight', (TX + .7, TY - .5, top + .55), 2.2, '#ffc27a', .3, (math.radians(50), 0, math.radians(50)))
tinsel = []
for i in range(5000):
    t = R.random()
    x = TX - .43 + t * .86
    c = Vector((x, TY - .016, top + .004 - .045 * abs(math.sin(t * math.pi * 4))))
    q = Euler((R.random() * 6.28, R.random() * 6.28, R.random() * 6.28)).to_matrix().to_4x4()
    tinsel.append(Matrix.Translation(c) @ q)
instances('tinsel', ([(-.0009, 0, 0), (.0009, 0, 0), (.0006, 0, .024), (-.0006, 0, .024)], [(0, 1, 2, 3)]), tinsel, mat('tinsel', '#e8b84a', .18, metal=1))

# tree
tx, ty = -1.36, 2.62
pot = lathe('pot', [(.001, 0), (.13, 0), (.16, .24), (.17, .25), (.15, .26), (.001, .25)], mat('pot', '#a81d22', .3), 48, loc=(tx, ty, 0))
tube('trunk', [(tx, ty, .2), (tx, ty, 1.1), (tx, ty, 1.95)], lambda t: .024 * (1 - t) + .003, mat('bark', '#4a2f1c', .9))
needles, tips = [], []
H0, H1 = .36, 1.96
n_br = 420
for i in range(n_br):
    t = (i + .5) / n_br
    z = H0 + (H1 - H0) * t ** .92
    L = (.6 * (1 - t) ** .85 + .05) * R.uniform(.85, 1.08)
    a = i * 2.39996 + R.uniform(-.2, .2)
    d = Vector((math.cos(a), math.sin(a), 0))
    droop = R.uniform(.12, .3)
    pt = lambda u: Vector((tx, ty, z)) + d * L * u + Vector((0, 0, -droop * L * u * u + .12 * L * u))
    tips.append((pt(1.0), d, t))
    n = int(60 + 330 * L)
    for k in range(n):
        u = .12 + .88 * R.random() ** .8
        spread = .16 * L * math.sin(min(1, u * 1.2) * 2.6)
        side = R.uniform(-1, 1)
        c = pt(u) + Vector((-d.y, d.x, 0)) * side * spread + Vector((0, 0, R.uniform(-.012, .012)))
        out_ = (d + Vector((-d.y, d.x, 0)) * side * .9 + Vector((R.uniform(-.5, .5), R.uniform(-.5, .5), R.uniform(-.2, .9)))).normalized()
        needles.append(Matrix.Translation(c) @ out_.to_track_quat('Z', 'Y').to_matrix().to_4x4())
instances('needles', ([(-.003, 0, 0), (.003, 0, 0), (0, .003, 0), (0, 0, .046)], [(0, 1, 3), (1, 2, 3), (2, 0, 3)]), needles, mat('needle', '#1f5a2c', .5, spec=.4))
COL = ['#ff2a2a', '#ffb020', '#28e060', '#3070ff', '#ff48c8', '#ffd860']
bulbs = []
for i in range(110):
    t = (i + .5) / 110
    z = H0 + .05 + (H1 - H0 - .12) * t ** 1.05
    r = .6 * (1 - ((z - H0) / (H1 - H0)) ** (1 / .92)) ** .85 + .035
    a = i * .62 + R.uniform(-.1, .1)
    p = Vector((tx + math.cos(a) * r * .97, ty + math.sin(a) * r * .97, z - .07 * r + .02))
    c = COL[i % 6]
    ball('bulb', (.0075, .0075, .013), p, mat('bulb' + c, c, .3, emit=c, strength=120 if on('tree') else 0), 10)
    bulbs.append((p, c))
for i, (p, d, t) in enumerate(tips):
    if i % 6 == 2 and t < .93:
        c = ['#d01f30', '#e0a020', '#2456c0', '#d9d9de', '#b52a80'][i // 6 % 5]
        r = R.uniform(.026, .036)
        q = p + d * .012 - Vector((0, 0, r + .015))
        ball('bauble', r, q, mat('bauble' + c, c, .06, metal=1), 32)
        lathe('cap', [(.007, 0), (.007, .009), (.001, .01)], brass, 12, loc=q + Vector((0, 0, r - .002)))
star = []
for k in range(10):
    a, q = math.pi * k / 5 + math.pi / 2, .085 if k % 2 == 0 else .036
    star.append((q * math.cos(a), 0, q * math.sin(a)))
add('star', star + [(0, -.02, 0), (0, .02, 0)], [f for k in range(10) for f in ((k, (k + 1) % 10, 10), ((k + 1) % 10, k, 11))], mat('starm', '#ffd050', .15, metal=1, emit='#ffc040', strength=2 if on('tree') else 0), loc=(tx, ty, 2.0))

# presents and the wreckage of presents
for i, (x, y, w, d, h, a, m) in enumerate(((-1.62, 2.1, .36, .26, .16, .3, 'wrap_a'), (-1.2, 2.02, .24, .24, .24, -.3, 'wrap_b'), (-.86, 2.36, .3, .2, .12, .5, 'wrap_c'), (-1.55, 2.08, .18, .16, .12, -.2, 'wrap_b'))):
    z = h / 2 + (.16 if i == 3 else 0)
    box('present', (w, d, h), (x, y, z), mat(m, rough=.3, tex=m, scale=1.5, coat=.4), .006, (0, 0, a), uvk=2)
    rib = mat('ribbon%d' % (i % 2), ['#e8c040', '#d01f30'][i % 2], .25, coat=.5)
    box('rib', (w + .004, .025, h + .004), (x, y, z), rib, .001, (0, 0, a))
    box('rib', (.025, d + .004, h + .004), (x, y, z), rib, .001, (0, 0, a))
    for k in range(6):
        b = k * math.pi / 3 + a
        c = Vector((x, y, z + h / 2))
        e = Vector((math.cos(b), math.sin(b), 0))
        tube('bow', [c, c + e * .035 + Vector((0, 0, .035)), c + e * .07 + Vector((0, 0, .02)), c + e * .045 + Vector((0, 0, .004)), c], .006, rib, 24, 6, .25)
for i in range(7):  # screwed-up paper
    r, q = R.uniform(.05, .1), np.random.default_rng(i + 40)
    k = q.normal(size=(9, 3))
    ball('crumple', r, (R.uniform(-.8, .9), R.uniform(1.45, 2.05), r * .7), mat('wrap_' + 'abc'[i % 3]), 40, lambda p, k=k: p * (1 + .16 * sum(abs(math.sin(5 * p.dot(Vector(w)))) - .6 for w in k[:4])))

# paper chains
chain = []
links = [mat('link' + c, c, .6, trans=0) for c in ('#e03a3e', '#f2c230', '#2f9e58', '#3a68d0', '#e878b0')]
def swag(a, b, dip, n):
    for i in range(n):
        t = (i + .5) / n
        p = Vector(a).lerp(Vector(b), t) - Vector((0, 0, dip * 4 * t * (1 - t)))
        tan = (Vector(b) - Vector(a)) - Vector((0, 0, dip * 4 * (1 - 2 * t)))
        q = tan.to_track_quat('X', 'Z').to_matrix().to_4x4() @ Matrix.Rotation(math.pi / 2 * (i % 2) + R.uniform(-.2, .2), 4, 'X')
        o = surf('link', lambda u, v: (math.cos(u * math.tau) * .045, math.sin(u * math.tau) * .036, (v - .5) * .024), 24, 1, links[i % 5], wrap_u=True)
        o.matrix_world = Matrix.Translation(p) @ q
swag((-1.0, WALL - .3, 2.12), (.42, WALL - .3, 2.12), .2, 26)
swag((.42, WALL - .3, 2.12), (RIGHT, WALL - .3, 2.12), .24, 34)

# standard lamp with a fringe
lx, ly = 1.62, 2.55
tube('pole', [(lx, ly, .03), (lx, ly, .8), (lx, ly, 1.45)], lambda t: .014 + .006 * math.sin(t * 40) ** 8, brass, 160, 16)
lathe('base', [(.001, .05), (.05, .045), (.14, .015), (.15, 0), (.001, 0)], brass, 48, loc=(lx, ly, 0))
shade = mat('shade', '#f0b060', .8, trans=0)
nt = shade.node_tree
tr, mx = nt.nodes.new('ShaderNodeBsdfTranslucent'), nt.nodes.new('ShaderNodeMixShader')
tr.inputs[0].default_value = (*hexc('#ffb45a'), 1)
mx.inputs[0].default_value = .6
nt.links.new(nt.nodes['Principled BSDF'].outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], nt.nodes['Material Output'].inputs[0])
def shd(u, v):
    a = u * math.tau
    r = .235 - .13 * v ** .75 + .008 * abs(math.sin(a * 6))
    return lx + r * math.cos(a), ly + r * math.sin(a), 1.4 + v * .3
surf('shade', shd, 96, 14, shade, wrap_u=True)
fr = []
for i in range(420):
    a = i / 420 * math.tau
    r = .235 + .008 * abs(math.sin(a * 6))
    fr.append(Matrix.Translation((lx + r * math.cos(a), ly + r * math.sin(a), 1.4)) @ Matrix.Rotation(a, 4, 'Z'))
instances('fringe', ([(0, -.0011, 0), (0, .0011, 0), (0, .0011, -.06), (0, -.0011, -.06)], [(0, 1, 2, 3)]), fr, mat('fringe', '#c98a34', .7))
if on('lamp'):
    ball('lampbulb', .03, (lx, ly, 1.52), mat('lampbulb', '#ffffff', emit='#ffb566', strength=260), 16)

# pouffe, feet, blanket
lathe('pouffe', [(.001, 0), (.25, 0), (.28, .06), (.285, .2), (.27, .33), (.22, .375), (.001, .385)], mat('pouffe', '#6a2b1e', .35, coat=.2, bump='grain', bump_scale=2), 64, loc=(0, 1.2, 0))
up, inn, sol = mat('slip', rough=.95, tex='slipper', scale=1.6, sheen=.3), mat('insole', '#a88a5c', 1), mat('solem', '#1c1410', .8)
for side in (-1, 1):
    e = bpy.data.objects.new('foot', None)
    bpy.context.collection.objects.link(e)
    e.location = (side * .155, 1.33, .565)
    e.rotation_euler = (math.radians(63), 0, 0)
    e.rotation_euler.rotate(Euler((0, side * math.radians(17), 0)))
    slipper(up, inn, sol, side, e)
    sock = mat('sock', '#5d6b3e', .95, bump='knit', bump_scale=2, bump_k=.6)
    tube('sock', [(side * .15, 1.3, .57), (side * .135, 1.2, .47), (side * .115, .95, .52), (side * .1, .7, .6)], lambda t: .044 + .012 * t, sock, 40, 24)
rug = mat('blanket', rough=1, tex='tartan', scale=2.6, bump='knit', bump_scale=9, bump_k=.35, sheen=.5)
def blanket(u, v):
    x, y = (u - .5) * .95, .02 + v * 1.06
    legs = math.exp(-((x - .1 - .03 * v) / .13) ** 2) + math.exp(-((x + .1 + .03 * v) / .13) ** 2)
    knee = .42 + .265 * math.exp(-((y - .62) / .27) ** 2) + .05 * (1 - v)
    z = knee * (.7 + .3 * min(1, legs)) - 1.3 * max(0, abs(x) - .26) ** 1.4 * 1.2
    z += .012 * math.sin(x * 34 + y * 9) + .009 * math.sin(y * 31 - x * 13) + .006 * math.sin(x * 71 + 2)
    return x, y + .02 * math.sin(x * 19), max(.05, z + .075)
surf('blanket', blanket, 140, 120, rug)

# side table: tea, a mince pie, the remote control, his glasses
tb = (.78, 1.12, .52)
lathe('table', [(.001, .0), (.19, 0), (.2, .008), (.2, .02), (.19, .026), (.001, .026)], stand, 64, loc=(tb[0], tb[1], tb[2] - .026))
tube('leg', [(tb[0], tb[1], 0), (tb[0], tb[1], .25), (tb[0], tb[1], tb[2] - .02)], .018, stand)
mug = mat('mug', '#e9e2cf', .15, coat=.8)
lathe('mug', [(.001, 0), (.036, 0), (.04, .004), (.041, .09), (.0385, .092), (.036, .088), (.035, .012), (.001, .012)], mug, 48, loc=(tb[0] - .06, tb[1] + .05, tb[2]))
lathe('tea', [(.036, .072), (.001, .072)], mat('tea', '#8a4a1e', .05), 32, loc=(tb[0] - .06, tb[1] + .05, tb[2]))
tube('handle', [(tb[0] - .1, tb[1] + .05, tb[2] + .075), (tb[0] - .13, tb[1] + .05, tb[2] + .068), (tb[0] - .13, tb[1] + .05, tb[2] + .03), (tb[0] - .1, tb[1] + .05, tb[2] + .02)], .0055, mug, 24, 10)
lathe('plate', [(.001, .004), (.05, .004), (.075, .014), (.075, .017), (.05, .008), (.001, .008)], mug, 48, loc=(tb[0] + .07, tb[1] - .03, tb[2]))
lathe('pie', [(.001, .0), (.028, 0), (.037, .02), (.038, .022), (.033, .024), (.001, .026)], mat('pastry', '#d9a052', .7, bump='grain', bump_scale=6), 32, loc=(tb[0] + .07, tb[1] - .03, tb[2] + .008))
box('remote', (.045, .16, .018), (tb[0] - .08, tb[1] - .1, tb[2] + .01), mat('remote', '#1d1d20', .4), .004, (0, 0, .5))


def man():
    """Him. Asleep, in his hat."""
    vel = mat('velvet', '#1f5a4a', .8, sheen=.9, bump='fine', bump_scale=3, bump_k=.15)
    ch = lambda n, sz, at, b=.07, rot=(0, 0, 0): box(n, sz, at, vel, b, rot, 6)
    ch('seat', (.62, .72, .24), (0, .06, .3))
    ch('back', (.74, .2, .92), (0, -.4, .82), .09, (-.16, 0, 0))
    for x in (-1, 1):
        ch('arm', (.15, .78, .3), (x * .39, .03, .5), .07)
        ch('wing', (.11, .3, .48), (x * .36, -.24, 1.0), .05, (-.1, 0, x * .12))
    lace = mat('lace', '#f4efe2', .9)
    surf('lace', lambda u, v: ((u - .5) * .4, -.345 - .13 * v ** 2 - .05 * v + .03 * math.sin(v * 3), 1.12 + .185 * math.sin(min(1, v * 1.1) * 1.57) - (.02 * abs(math.sin(u * 28)) if v == 0 else 0)), 60, 12, lace)
    card = mat('cardigan', '#b5762a', 1, bump='knit', bump_scale=1.6, bump_k=1, sheen=.4)
    shirt, skin = mat('shirt', '#e9eef4', .8), mat('skin', '#e8a888', .5, sss=.25, sss_col=(.012, .005, .003))
    ball('belly', (.225, .19, .25), (0, -.02, .7), card, 48)
    ball('chest', (.215, .15, .2), (0, -.14, .87), card, 48)
    surf('shirtfront', lambda u, v: ((u - .5) * (.17 * v + .005), .085 - .1 * v - .1 * v * v + .022 * math.cos((u - .5) * 2), .72 + v * .27), 12, 16, shirt)
    tube('tie', [(0, .1, .73), (0, .07, .82), (0, -.0, .92), (0, -.05, .975)], lambda t: .026 - .013 * t, mat('tie', '#8a1f2c', .5), 24, 10, .3)
    for z in (.6, .66):
        ball('button', (.011, .006, .011), (.0, .172 - (z - .6) * .1, z), mat('button', '#3a2010', .3), 12)
    for x in (-1, 1):
        ball('shoulder', (.085, .085, .08), (x * .175, -.14, .925), card, 24)
        tube('sleeve', [(x * .18, -.15, .96), (x * .3, -.1, .8), (x * .3, .08, .66), (x * .14, .2, .66), (x * .07, .215, .675)], lambda t: .066 - .022 * t, card, 40, 20)
        ball('hand', (.052, .036, .03), (x * .035, .215, .69 + (.02 if x > 0 else 0)), skin, 24)
        for f in range(4):
            y = .245 - f * .02
            tube('finger', [(x * .02, y, .705 + (.02 if x > 0 else 0)), (-x * .03, y + .006, .705 + (.02 if x > 0 else 0)), (-x * .062, y + .004, .688 + (.02 if x > 0 else 0))], .0105, skin, 10, 8)
        ball('collar', (.055, .035, .02), (x * .045, -.055, .985), shirt, 20).rotation_euler = (.5, x * .5, 0)
    h = bpy.data.objects.new('headroot', None)
    bpy.context.collection.objects.link(h)
    h.location, h.rotation_euler = (.012, -.13, 1.11), (.34, .12, -.05)  # tipped back
    def skull(p):
        jaw = max(0, -p.z)
        return Vector((p.x * (1 - .22 * jaw), p.y * (1 + .05 * jaw), p.z))
    ball('head', (.083, .1, .115), (0, 0, 0), skin, 64, skull, parent=h)
    tube('neck', [(0, -.02, -.07), (0, -.05, -.16)], .058, skin, 8, 20, parent=h)
    ball('jowl', (.066, .06, .045), (0, .035, -.082), skin, 32, parent=h)
    for x in (-1, 1):
        ball('cheek', (.032, .026, .028), (x * .043, .074, -.025), mat('cheek', '#e88a70', .5, sss=.3, sss_col=(.012, .005, .003)), 24, parent=h)
        ball('ear', (.014, .026, .034), (x * .086, -.005, -.005), skin, 24, parent=h).rotation_euler = (0, 0, x * .5)
        ball('lid', (.021, .016, .015), (x * .032, .083, .02), skin, 24, parent=h)
        tube('shut', [(x * .015, .096, .016), (x * .032, .1015, .0125), (x * .05, .092, .016)], .0016, mat('crease', '#7a3f30', .6), 12, 6, parent=h)
    ball('nose', (.018, .025, .02), (0, .108, -.012), mat('cheek'), 24, parent=h)
    tube('bridge', [(0, .092, .03), (0, .106, .005), (0, .115, -.012)], lambda t: .009 + .006 * t, skin, 12, 12, parent=h)
    ball('mouth', (.022, .014, .021), (0, .09, -.068), mat('mouth', '#3a0c10', .6), 24, parent=h)
    r = np.random.default_rng(12)
    grey = np.array(hexc('#f2efe8'))
    P, N, F = [], [], []
    for i in range(2600):  # moustache
        x = r.normal(0, .02)
        P.append((x, .107 - abs(x) * .32, -.036 - abs(x) * .15 + r.normal(0, .003)))
        N.append((0, 1, .1)); F.append((np.sign(x) * 1.0, .1, -.9))
    for i in range(1500):  # eyebrows
        x = r.choice([-1, 1]) * (.033 + r.normal(0, .008))
        P.append((x, .094 - abs(x) * .2, .043 + r.normal(0, .0025)))
        N.append((0, 1, .4)); F.append((np.sign(x), .2, .3))
    for i in range(7000):  # what is left at the sides
        a, z = r.choice([-1, 1]) * r.uniform(1.75, 3.14), r.uniform(-.055, .045)
        k = math.sqrt(max(0, 1 - (z / .115) ** 2))
        P.append((.084 * math.sin(a) * k, .101 * math.cos(a) * k, z)); N.append((math.sin(a), math.cos(a), 0)); F.append((0, -.5, -1))
    fur('hairs', np.array(P), np.array(N), np.array(F, float), np.tile(grey, (len(P), 1)), .02, .0006, 2, parent=h)
    paper = mat('crownpaper', '#ff4f8a', .75)
    nt = paper.node_tree
    if not nt.nodes.get('Mix Shader'):
        tr, mx = nt.nodes.new('ShaderNodeBsdfTranslucent'), nt.nodes.new('ShaderNodeMixShader')
        tr.inputs[0].default_value = (*hexc('#ff6a9c'), 1)
        nt.links.new(nt.nodes['Principled BSDF'].outputs[0], mx.inputs[1]); nt.links.new(tr.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], nt.nodes['Material Output'].inputs[0])
    c = crown(paper, .098, .095, 8, parent=h)
    c.location, c.rotation_euler = (0, -.004, .04), (.1, -.16, 0)
    gold = mat('spec', '#c9a050', .2, metal=1)  # glasses pushed up on the forehead
    for x in (-1, 1):
        o = tube('rim', [(math.cos(k / 16 * math.tau) * .024, 0, math.sin(k / 16 * math.tau) * .019) for k in range(17)], .0016, gold, 48, 6, parent=h)
        o.location, o.rotation_euler = (x * .031, .104, .052), (.5, 0, -x * .25)


cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
bpy.context.collection.objects.link(cam)
s.camera = cam
if on('telly') and mode == 'eye':
    light('AREA', 'tellyglow', (0, TY - .03, TZ), 9, '#cfe0ff', .5, (math.radians(-90), 0, 0), .38)
if mode == 'eye':
    cam.location, cam.rotation_euler = (0, -.1, 1.02), (math.radians(90 - 2.6), 0, 0)
    cam.data.sensor_width, cam.data.lens = 36, 18 / math.tan(math.radians(33)) * ZOOM
    cam.data.clip_start = .3
    w, h = width, round(width * 9 / 16)
    s.render.resolution_x, s.render.resolution_y = w, h
    bpy.context.view_layer.update()
    pr = lambda p: [round(v, 5) for v in world_to_camera_view(s, cam, Vector(p))]
    info = {'screen': [pr((sx + a * SW / 2, TY + .012, TZ + b * SH / 2))[:2] for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))],
            'bulbs': [pr(p)[:2] + [c, round((p - cam.location).length, 3)] for p, c in bulbs], 'lamp': pr((lx, ly, 1.52))[:2]}
    if ZOOM == 1:
        json.dump(info, open(out.rsplit('/', 1)[0] + '/room.json', 'w'))
    s.view_layers[0].use_pass_z = True
else:
    man()
    if on('telly'):  # so the snooker shows in reflections
        m = bpy.data.materials['screen']
        b, t = m.node_tree.nodes['Principled BSDF'], m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(f'{kit.TEX}/table.png')
        m.node_tree.links.new(t.outputs[0], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = 3
        light('AREA', 'tellyglow', (0, TY - .03, TZ), 26, '#cfe0ff', .5, (math.radians(-90), 0, 0), .38)
    if mode == 'pano':
        cam.data.type = 'PANO'
        cam.data.panorama_type = 'EQUIRECTANGULAR'
    else:
        cam.data.sensor_width, cam.data.lens = 36, 18 / math.tan(math.radians(32))
    cam.location, cam.rotation_euler = (.06, .84, 1.16), (math.radians(90), 0, math.radians(180))
    w, h = width, width // 2 if mode == 'pano' else width
render(out, w, h, spp)
