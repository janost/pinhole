"""Small modelling helpers on top of Blender's Python module (pip install bpy)."""
import math, random
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix, Euler

TEX = ''


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.use_denoising = True
    s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.cycles.max_bounces = 8
    s.cycles.sample_clamp_indirect = 6
    s.view_settings.view_transform = 'Raw'
    s.render.threads_mode = 'FIXED'
    s.render.threads = 12
    s.world = bpy.data.worlds.new('w')
    s.world.use_nodes = True
    world(0, (1, 1, 1))
    return s


def world(strength, col=(1, 1, 1)):
    w = bpy.context.scene.world
    n = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    o = w.node_tree.nodes.get('World Output') or w.node_tree.nodes.new('ShaderNodeOutputWorld')
    w.node_tree.links.new(n.outputs[0], o.inputs[0])
    n.inputs[0].default_value = (*col, 1)
    n.inputs[1].default_value = strength


def hexc(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c)


_mats = {}


def mat(name, col='#ffffff', rough=.6, metal=0, spec=.5, tex=None, scale=1, bump=None, bump_scale=1, bump_k=.2, emit=None, strength=1,
        trans=0, sss=0, sss_col=None, coat=0, sheen=0, proj='UV', alpha=1, ior=1.45, tint=None):
    """A Principled material. tex/bump are texture names; proj 'BOX' maps them by object coordinates."""
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    c = hexc(col) if isinstance(col, str) else col
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Specular IOR Level'].default_value = spec
    b.inputs['IOR'].default_value = ior
    b.inputs['Transmission Weight'].default_value = trans
    b.inputs['Alpha'].default_value = alpha
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Sheen Weight'].default_value = sheen
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = sss_col or (.02, .01, .006)
        b.inputs['Subsurface Scale'].default_value = 1
    if emit:
        b.inputs['Emission Color'].default_value = (*(hexc(emit) if isinstance(emit, str) else emit), 1)
        b.inputs['Emission Strength'].default_value = strength

    def image(t, s, cs='sRGB'):
        im = bpy.data.images.load(f'{TEX}/{t}.png', check_existing=True)
        im.colorspace_settings.name = cs
        n, mp, tc = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeMapping'), nt.nodes.new('ShaderNodeTexCoord')
        n.image = im
        if proj == 'BOX':
            n.projection, n.projection_blend = 'BOX', .2
        mp.inputs['Scale'].default_value = (s, s, s)
        nt.links.new(tc.outputs['Object' if proj == 'BOX' else 'UV'], mp.inputs[0])
        nt.links.new(mp.outputs[0], n.inputs[0])
        return n
    if tex:
        t = image(tex, scale)
        if tint:
            mx = nt.nodes.new('ShaderNodeMix')
            mx.data_type, mx.blend_type = 'RGBA', 'MULTIPLY'
            mx.inputs[0].default_value = 1
            mx.inputs[7].default_value = (*hexc(tint), 1)
            nt.links.new(t.outputs[0], mx.inputs[6])
            nt.links.new(mx.outputs[2], b.inputs['Base Color'])
        else:
            nt.links.new(t.outputs[0], b.inputs['Base Color'])
    if bump:
        t, bn = image(bump, bump_scale, 'Non-Color'), nt.nodes.new('ShaderNodeBump')
        bn.inputs['Strength'].default_value = bump_k
        bn.inputs['Distance'].default_value = .01
        nt.links.new(t.outputs[0], bn.inputs['Height'])
        nt.links.new(bn.outputs[0], b.inputs['Normal'])
    _mats[name] = m
    return m


def add(name, verts, faces, m=None, smooth=False, uv=None, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), parent=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    if uv is not None:
        l = me.uv_layers.new()
        for p in me.polygons:
            for li, vi in zip(p.loop_indices, p.vertices):
                l.data[li].uv = uv[vi]
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.update()
    o = bpy.data.objects.new(name, me)
    if m:
        me.materials.append(m)
    o.location, o.rotation_euler, o.scale = loc, rot, scale
    o.parent = parent
    bpy.context.collection.objects.link(o)
    return o


def box(name, size, loc=(0, 0, 0), m=None, bevel=.01, rot=(0, 0, 0), seg=3, parent=None, uvk=None):
    """A bevelled box, centred at loc. uvk maps the UVs in metres times uvk instead of 0..1."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=min(bevel, min(size) * .49), segments=seg, affect='EDGES', profile=.5)
    uv = bm.loops.layers.uv.new()
    for f in bm.faces:
        n = f.normal
        a = max(range(3), key=lambda i: abs(n[i]))
        ax = [(1, 2), (0, 2), (0, 1)][a]
        for l in f.loops:
            c = l.vert.co
            l[uv].uv = [(c[i] * uvk if uvk else c[i] / size[i] + .5) for i in ax]
        f.smooth = True
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.set_sharp_from_angle(angle=math.radians(40))
    if m:
        me.materials.append(m)
    o = bpy.data.objects.new(name, me)
    o.location, o.rotation_euler, o.parent = loc, rot, parent
    bpy.context.collection.objects.link(o)
    return o


def surf(name, f, nu, nv, m=None, wrap_u=False, wrap_v=False, **k):
    """A smooth parametric patch f(u, v) -> xyz with u, v in 0..1."""
    v, uv, q = [], [], []
    mu, mv = nu if wrap_u else nu + 1, nv if wrap_v else nv + 1
    for j in range(mv):
        for i in range(mu):
            v.append(f(i / nu, j / nv))
            uv.append((i / nu, j / nv))
    for j in range(nv):
        for i in range(nu):
            a, b, c, d = j * mu + i, j * mu + (i + 1) % mu, (j + 1) % mv * mu + (i + 1) % mu, (j + 1) % mv * mu + i
            q.append((a, b, c, d))
    k.setdefault('smooth', True)
    return add(name, v, q, m, uv=uv, **k)


def lathe(name, prof, m=None, n=64, **k):
    """Spins (radius, z) points around z, with straight segments between them."""
    p = np.array(prof, float)

    def f(u, v):
        t = v * (len(p) - 1)
        i = min(int(t), len(p) - 2)
        r, z = p[i] + (p[i + 1] - p[i]) * (t - i)
        return r * math.cos(u * math.tau), r * math.sin(u * math.tau), z
    return surf(name, f, n, len(p) - 1, m, wrap_u=True, **k)


def curve_pts(pts, n):
    """Catmull-Rom through pts, n samples."""
    p = np.array(pts, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    r = []
    for s in np.linspace(0, len(p) - 3 - 1e-6, n):
        i, t = int(s), s % 1
        a, b, c, d = p[i:i + 4]
        r.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(r)


def tube(name, pts, rad, m=None, n=48, k=12, flat=1, **kw):
    """A tube along pts. rad is a number or a function of 0..1."""
    c = curve_pts(pts, n + 1)
    v, uv, q = [], [], []
    up = Vector((0, 0, 1))
    for i, p in enumerate(c):
        t = Vector(c[min(i + 1, n)] - c[max(i - 1, 0)]).normalized()
        if i == 0:
            up = Vector((0, 0, 1)) if abs(t.z) < .9 else Vector((0, 1, 0))
        s = t.cross(up).normalized()
        up = s.cross(t).normalized()
        r = rad(i / n) if callable(rad) else rad
        for j in range(k):
            a = j / k * math.tau
            v.append(Vector(p) + s * math.cos(a) * r + up * math.sin(a) * r * flat)
            uv.append((j / k, i / n))
    for i in range(n):
        for j in range(k):
            q.append((i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j))
    q += [tuple(range(k))[::-1], tuple(n * k + j for j in range(k))]
    return add(name, v, q, m, smooth=True, uv=uv, **kw)


def ball(name, r, loc=(0, 0, 0), m=None, seg=32, warp=None, **k):
    """An ellipsoid. warp(Vector on the unit sphere) -> Vector moves its points before scaling."""
    rr = (r, r, r) if not hasattr(r, '__len__') else r

    def f(u, v):
        a, b = u * math.tau, v * math.pi
        p = Vector((math.sin(b) * math.cos(a), math.sin(b) * math.sin(a), -math.cos(b)))
        if warp:
            p = warp(p)
        return p.x * rr[0], p.y * rr[1], p.z * rr[2]
    return surf(name, f, seg, seg // 2, m, wrap_u=True, loc=loc, **k)


def instances(name, src, mats4, m=None):
    """Joins many copies of a small mesh (verts, faces) into one object. mats4 is a list of Matrix."""
    sv, sf = np.array(src[0], float), src[1]
    V, F = [], []
    for i, M in enumerate(mats4):
        a = np.array(M)
        V.append(sv @ a[:3, :3].T + a[:3, 3])
        F += [tuple(x + i * len(sv) for x in f) for f in sf]
    return add(name, np.vstack(V), F, m)


def light(kind, name, loc, energy, col=(1, 1, 1), size=.2, rot=(0, 0, 0), size_y=None):
    l = bpy.data.lights.new(name, kind)
    l.energy, l.color = energy, hexc(col) if isinstance(col, str) else col
    if kind == 'AREA':
        l.size = size
        if size_y:
            l.shape, l.size_y = 'RECTANGLE', size_y
    else:
        l.shadow_soft_size = size
    o = bpy.data.objects.new(name, l)
    o.location, o.rotation_euler = loc, rot
    bpy.context.collection.objects.link(o)
    return o


def render(path, w, h, spp, fmt='OPEN_EXR'):
    s = bpy.context.scene
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = w, h, 100
    s.cycles.samples = spp
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = .02
    if 'MULTI' in fmt:
        s.render.image_settings.media_type = 'MULTI_LAYER_IMAGE'
    s.render.image_settings.file_format = fmt
    s.render.image_settings.color_mode = 'RGBA'
    s.render.image_settings.color_depth = '16'
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
