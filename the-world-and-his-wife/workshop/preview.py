import sys; sys.path.insert(0, 'shop')
import numpy as np; from look import *
D = np.load('work/dance.npz'); names = [str(n) for n in D['names']]; sk = np.load('work/skirt.npy', mmap_mode='r'); M = {w: dict(np.load(f'work/{w}_mesh.npz')) for w in ('him', 'her')}
def qmat(q): x, y, z, w = np.moveaxis(q, -1, 0); return np.stack([np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], -1), np.stack([2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], -1), np.stack([2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], -1)], -2)
def figure(who, f):
    m = M[who]; o = [names.index(who + '.' + n) for n in m['names']]; R = qmat(D['Q'][f][o]); T = D['T'][f][o]; v = 0
    for k in range(4): i = m['idx'][:, k]; v = v + m['w'][:, k:k + 1] * (np.einsum('nij,nj->ni', R[i], m['V']) + T[i])
    return v, m['F']
r, c = sk.shape[1:3]; q = []
for i in range(r - 1):
    for j in range(c): a, b, e, g = i * c + j, i * c + (j + 1) % c, (i + 1) * c + (j + 1) % c, (i + 1) * c + j; q += [[a, g, b], [b, g, e]]
SK = np.array(q)
def scene(f): return [(*figure('him', f), (.35, .5, .85)), (*figure('her', f), (.85, .82, .8)), (np.array(sk[f]).reshape(-1, 3), SK, (.8, .78, .78))]
if __name__ == '__main__':
    fs = [int(a) for a in sys.argv[2].split(',')]; az = float(sys.argv[3]) if len(sys.argv) > 3 else .6; rel = len(sys.argv) > 4; ims = []
    for f in fs: c0 = D['pos'][f]; a = az + (D['yaw'][f] if rel else 0); ims.append(draw(scene(f), (c0[0] + 5.2 * np.sin(a), 1.15, c0[2] + 5.2 * np.cos(a)), (c0[0], .95, c0[2]), 24, 420, 560, light=(np.sin(a + .8), .5, np.cos(a + .8))))
    sheet(ims, sys.argv[1], 6)
