"""Packs five people into people.bin. Everything comes from the MakeHuman base mesh, its skeleton and its shape targets, which are CC0.
Usage: people.py <folder with base.obj, default.mhskel, default_weights.mhw> <folder with the .target files, '/' written as '~'> <out.bin>
Units are decimetres, y is up and the people face +z. Layout of the file: uint32 length of the JSON, the JSON, then the arrays it lists."""
import json, sys, numpy as np

SRC, TGT, OUT = sys.argv[1] + '/', sys.argv[2] + '/', sys.argv[3]
V, groups, g = [], {}, None
for line in open(SRC + 'base.obj'):
    p = line.split()
    if not p: continue
    if p[0] == 'v': V.append([float(x) for x in p[1:4]])
    elif p[0] == 'g': g = p[1]
    elif p[0] == 'f': groups.setdefault(g, []).append([int(x.split('/')[0]) - 1 for x in p[1:5]])
V = np.array(V)

def target(name):
    d = np.zeros_like(V)
    for line in open(TGT + name.replace('/', '~') + '.target'):
        p = line.split()
        if len(p) == 4 and p[0][0] != '#': d[int(p[0])] = [float(x) for x in p[1:]]
    return d

def person(sex, age, origin, muscle='averagemuscle-averageweight'):
    v = V + target(f'macrodetails/universal-{sex}-{age}-{muscle}')
    for o, a in origin.items(): v = v + a * target(f'macrodetails/{o}-{sex}-{age}')
    return v
PEOPLE = {
    'woman': person('female', 'young', dict(african=.6, asian=.4)),
    'man': person('male', 'young', dict(african=.5, caucasian=.5), 'maxmuscle-averageweight'),
    'child': person('female', 'child', dict(asian=.7, caucasian=.3)),
    'grandfather': person('male', 'old', dict(caucasian=.7, asian=.3)),
    'grandmother': person('female', 'old', dict(asian=.4, african=.3, caucasian=.3)),
}

# ---- bones: the face, the toes and the breasts follow the bone they sit on
SK = json.load(open(SRC + 'default.mhskel')); W = json.load(open(SRC + 'default_weights.mhw'))['weights']
side = lambda s: ['clavicle', 'shoulder01', 'upperarm01', 'upperarm02', 'lowerarm01', 'lowerarm02', 'wrist'] + ['metacarpal%d' % k for k in range(1, 5)] \
    + ['finger%d-%d' % (f, k) for f in range(1, 6) for k in range(1, 4)] + ['upperleg01', 'upperleg02', 'lowerleg01', 'lowerleg02', 'foot']
BONES = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head'] + [b + s for s in ('.L', '.R') for b in side(s)]
def home(b):
    while b not in BONES: b = SK['bones'][b]['parent']
    return b
PARENT = [-1] + [BONES.index(home(SK['bones'][b]['parent'])) for b in BONES[1:]]
assert all(p < i for i, p in enumerate(PARENT))
w = np.zeros((len(V), len(BONES)))
for b, l in W.items():
    i = BONES.index(home(b))
    for k, a in l: w[k, i] += a

faces = groups['body'] + groups['helper-l-eye'] + groups['helper-r-eye']
for s in 'lr':
    for f in groups[f'helper-{s}-eye']:
        for k in f: w[k] = 0; w[k, BONES.index('head')] = 1
used = np.unique(faces); back = np.full(len(V), -1); back[used] = np.arange(len(used)); faces = back[np.array(faces)]; w = w[used]
order = np.argsort(-w, 1)[:, :4]; top = np.take_along_axis(w, order, 1); top /= top.sum(1, keepdims=True)
q = np.floor(top * 255 + .5).astype(int); q[:, 0] += 255 - q.sum(1)

# ---- faces in the order: left forearm and hand, right forearm and hand, head and neck, everything else
part = np.full(len(BONES), 3)
for i, b in enumerate(BONES):
    if b.startswith(('lowerarm02', 'wrist', 'metacarpal', 'finger')): part[i] = 0 if b.endswith('.L') else 1
    if b.startswith(('neck02', 'neck03', 'head')): part[i] = 2
fp = np.array([np.bincount(part[order[f, 0]], minlength=4).argmax() for f in faces]); o = np.argsort(fp, kind='stable'); faces = faces[o]
counts = np.bincount(fp, minlength=4)

joint = lambda v, b, e: v[SK['joints'][SK['bones'][b][e]]].mean(0)
UNITS = {'blinkL': 'eye-left-closure', 'blinkR': 'eye-right-closure', 'open': 'mouth-open', 'smile': 'mouth-corner-puller', 'purse': 'mouth-pursing', 'browUp': ('eyebrows-left-up', 'eyebrows-right-up'),
         'browIn': ('eyebrows-left-inner-up', 'eyebrows-right-inner-up'), 'browDown': ('eyebrows-left-down', 'eyebrows-right-down')}
units = {k: sum(target('expression/units/caucasian/' + n) for n in ([u] if isinstance(u, str) else u))[used] for k, u in UNITS.items()}

arrays, blobs, at = {}, [], 0
def put(name, a):
    global at
    b = a.tobytes(); b += b'\0' * (-len(b) % 4); arrays[name] = [at, a.size, a.dtype.name]; blobs.append(b); at += len(b)
S = 2700
for n, v in PEOPLE.items():
    assert np.abs(v[used]).max() * S < 32767, np.abs(v[used]).max()
    put('v_' + n, np.round(v[used] * S).astype(np.int16))
    put('j_' + n, np.array([joint(v, b, 'head') for b in BONES] + [joint(v, 'finger%d-3.%s' % (f, s), 'tail') for s in 'LR' for f in range(1, 6)] + [joint(v, 'head', 'tail'), joint(v, 'foot.L', 'tail'), joint(v, 'foot.R', 'tail')], np.float32))
for n, d in units.items():
    k = np.nonzero(np.abs(d).max(1) > 1e-4)[0]; put('ui_' + n, k.astype(np.uint16)); put('ud_' + n, np.round(d[k] * S * 4).astype(np.int16))
put('faces', faces.astype(np.uint16)); put('bone', order.astype(np.uint8)); put('weight', q.astype(np.uint8))
head = json.dumps(dict(scale=S, verts=len(used), parts=counts.tolist(), bones=BONES, parent=PARENT, people=list(PEOPLE), units=list(UNITS), arrays=arrays), separators=(',', ':')).encode(); head += b' ' * (-len(head) % 4)
open(OUT, 'wb').write(np.uint32(len(head)).tobytes() + head + b''.join(blobs))
print(len(used), 'verts', len(faces), 'quads', counts, 'bytes', 4 + len(head) + at)
for n, v in PEOPLE.items(): print(n, v[used].min(0).round(2), v[used].max(0).round(2))
