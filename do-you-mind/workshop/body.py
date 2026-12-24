# Builds the outside of the fly from the open MuJoCo body model (TuragaLab/flybody, Apache 2.0, a female): walks the model's tree of
# parts, thins every mesh, keeps the joints, and works out where the whole animal has to sit so the measured nervous system is inside it.
# Usage: body.py <model dir with fruitfly.xml and the .obj files> <output dir> <world.json from pack.py>
import gzip, json, re, sys, xml.etree.ElementTree as ET
import numpy as np, fast_simplification
model, out, worldfile = sys.argv[1:4]
MATERIAL = {None: 0, 'lower': 1, 'black': 2, 'bristle-brown': 2, 'red': 3, 'ocelli': 3, 'brown': 4, 'membrane': 5}
SHARE = {0: .34, 1: .5, 2: .55, 3: .55, 4: 1., 5: 1.}   # how much of each mesh to keep

def quat(q):                                            # MuJoCo keeps quaternions as w x y z
    w, x, y, z = np.array(q, 'f8') / np.linalg.norm(q)
    return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                     [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
nums = lambda e, k, d: [float(v) for v in e.get(k, d).split()]
root = ET.parse(model + '/fruitfly.xml').getroot()
files = {m.get('name') or m.get('file').split('.')[0]: m.get('file') for m in root.iter('mesh') if m.get('file')}

def mesh(name):                                         # corners that touch are joined, so the surface can be thinned and smoothed
    f = files.get(name, name + '.obj'); assert re.fullmatch(r'[A-Za-z0-9_.-]+', f)
    v, t = [], []
    for line in open(model + '/' + f):
        if line.startswith('v '): v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('f '): c = [int(p.split('/')[0]) - 1 for p in line.split()[1:]]; t += [[c[0], c[q], c[q + 1]] for q in range(1, len(c) - 1)]
    v = np.array(v) * .1; u, inv = np.unique(np.round(v, 6), axis=0, return_inverse=True); t = inv.reshape(-1)[np.array(t)]
    return u, t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]

axes, bodies, V, N, B, M, T, landmarks, count = {}, [], [], [], [], [], [], {}, 0
def defaults(d, axis):                                  # a joint's axis comes from its class when it does not say
    j = d.find('joint'); axis = nums(j, 'axis', '0 0 1') if j is not None and j.get('axis') else axis; axes[d.get('class')] = axis
    for c in d.findall('default'): defaults(c, axis)
defaults(root.find('default'), [0, 0, 1])
def walk(node, parent, R, P, cls):
    global count
    me = len(bodies); cls = node.get('childclass', cls); r, p = quat(nums(node, 'quat', '1 0 0 0')), np.array(nums(node, 'pos', '0 0 0'))
    joints = [[j.get('name'), nums(j, 'axis', '0 0 0') if j.get('axis') else axes[j.get('class', cls)]] for j in node.findall('joint')]
    bodies.append({'name': node.get('name'), 'parent': parent, 'pos': p.round(6).tolist(), 'quat': (np.array(nums(node, 'quat', '1 0 0 0'))).tolist(), 'joints': joints})
    R, P = R @ r, R @ p + P
    for g in node.findall('geom'):
        if g.get('mesh') is None or g.get('class', '').startswith(('collision', 'adhesion', 'wing')): continue
        v, t = mesh(g.get('mesh')); mat = MATERIAL[g.get('material')]
        if SHARE[mat] < 1 and len(t) > 300: v, t = fast_simplification.simplify(v.astype('f4'), t.astype('i4'), target_reduction=1 - SHARE[mat]); v = v.astype('f8')
        v = v @ quat(nums(g, 'quat', '1 0 0 0')).T + nums(g, 'pos', '0 0 0')
        n = np.zeros_like(v); c = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        for q in range(3): np.add.at(n, t[:, q], c)
        n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-20
        V.append(v); N.append(n); B.append(np.full(len(v), me)); M.append(np.full(len(v), mat)); T.append(t + count); count += len(v); landmarks[g.get('name')] = v @ R.T + P
    for c in node.findall('body'): walk(c, me, R, P, cls)
walk(root.find('worldbody').find('body'), -1, np.eye(3), np.zeros(3), 'body')
V, N, B, M, T = map(np.concatenate, (V, N, B, M, T))
print(f'{len(bodies)} parts, {len(V)} points, {len(T)} triangles; by material', {m: int((M[T[:, 0]] == m).sum()) for m in range(6)})

# Three landmarks line the model up with the measured animal: its two eyes and the middle of its nerve cord. The best turn, size and
# place that carries one set onto the other is worked out in one go (Kabsch, with scale).
fr = json.load(open(worldfile))['frame']; eye = landmarks['head_red']; tail = landmarks['abdomen_8'].mean(0) if 'abdomen_8' in landmarks else landmarks['abdomen'].mean(0)
L, R_ = eye[eye[:, 1] > 0].mean(0), eye[eye[:, 1] < 0].mean(0); chest = np.concatenate([v for k, v in landmarks.items() if k.startswith('thorax')]).mean(0)
src, dst = np.stack([L, R_, chest]), np.array([fr['eyeL'], fr['eyeR'], fr['cord']]); sc, dc = src.mean(0), dst.mean(0)
U, S, Vt = np.linalg.svd((src - sc).T @ (dst - dc)); d = np.sign(np.linalg.det(Vt.T @ U.T)); R = Vt.T @ np.diag([1, 1, d]) @ U.T; k = (S * [1, 1, d]).sum() / ((src - sc) ** 2).sum()
print(f'{k:.0f} um to a model unit; landmarks off by', np.linalg.norm((src - sc) @ R.T * k + dc - dst, axis=1).round(1), 'um')
# A brain in a dish has not got the shape it had in the head: placed by the landmarks alone, a tenth of it pokes out through the face.
# A slightly bigger body, set a little up and forward, holds all of it.
ROOM, NUDGE = 1.065, 30
rl = (R_ - L) / np.linalg.norm(R_ - L); fwd = (L + R_) / 2 - tail; fwd -= rl * (fwd @ rl); fwd /= np.linalg.norm(fwd); up = np.cross(fwd, -rl)
put = lambda v: (R @ v).round(5).tolist()
k *= ROOM; dc = dc + R @ (up + fwd) * NUDGE

# corners in the order the triangles use them, so the list of triangles packs small
order = np.argsort(np.unique(T.reshape(-1), return_index=True)[1]); used = np.unique(T.reshape(-1))[order]; new = np.full(len(V), -1); new[used] = np.arange(len(used))
T = new[T].reshape(-1); V, N, B, M = V[used], N[used], B[used], M[used]
size = float(np.abs(V).max()); q = np.round((V / size * .5 + .5) * 65535).astype('u2'); o = N[:, :2] / np.abs(N).sum(1, keepdims=True)
o = np.where(N[:, 2:] < 0, (1 - np.abs(o[:, ::-1])) * np.where(o < 0, -1, 1), o); o = np.round(o * 127).astype('i1')
top = np.maximum.accumulate(np.r_[-1, T])[:-1] + 1; back = (top - T).astype('u4')
planes = [q[:, a] >> s & 255 for a in range(3) for s in (0, 8)] + [o[:, 0].view('u1'), o[:, 1].view('u1'), B, M] + [back & 255, back >> 8 & 255, back >> 16]
blob = b''.join(p.astype('u1').tobytes() for p in planes); open(out + '/body.bin', 'wb').write(gzip.compress(blob, 9))
info = {'points': len(V), 'corners': len(T), 'size': size, 'bodies': bodies, 'turn': R.round(6).tolist(), 'scale': float(k), 'from': sc.round(6).tolist(), 'to': dc.round(3).tolist(),
        'up': put(up), 'forward': put(fwd), 'left': put(-rl), 'source': 'TuragaLab/flybody fruit fly body model, Apache 2.0'}
open(out + '/body.json.gz', 'wb').write(gzip.compress(json.dumps(info, separators=(',', ':')).encode(), 9))
print('body.bin', round(len(gzip.compress(blob, 9)) / 1e6, 2), 'MB; up', info['up'], 'forward', info['forward'])
