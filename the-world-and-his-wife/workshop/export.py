"""Packs both figures, the dance and the skirt into one file for the page: pair.bin, with pair.json saying what is where."""
import sys; sys.path.insert(0, 'shop')
import numpy as np, json
from look import normals
OUT = sys.argv[1]; D = np.load('work/dance.npz'); names = [str(n) for n in D['names']]; blob, spec = [], {}
def put(name, a, **k):
    a = np.ascontiguousarray(a); pad = -sum(map(len, blob)) % 8; blob.append(b'\0' * pad); spec[name] = dict(at=sum(map(len, blob)), n=int(a.size), type=a.dtype.name, **k); blob.append(a.tobytes())
i16 = lambda a: np.clip(np.round(a * 32767), -32767, 32767).astype('i2')
def pack(n): q = np.clip(np.round(n * 511), -511, 511).astype(np.int64) & 1023; return (q[:, 0] | q[:, 1] << 10 | q[:, 2] << 20).astype('u4')
for who in ('him', 'her', 'air'):
    m = np.load(f'work/{who}_mesh.npz'); V, F = m['V'].astype(float), m['F'].astype(np.int64); d = np.load(f'work/{who}_dir.npy').astype(float); N = normals(V, F); w = np.round(m['w'] * 255).astype(int); w[:, 0] += 255 - w.sum(1)
    # triangles in an order that is kind to the vertex cache, roughly: by height in strips
    c = V[F].mean(1); o = np.lexsort((np.arctan2(c[:, 0], c[:, 2] + (.2 if who == 'him' else -.2)), np.round(c[:, 1] / .03))); F = F[o]; seen = -np.ones(len(V), int); u, first = np.unique(F.ravel(), return_index=True); order = u[np.argsort(first)]; seen[order] = np.arange(len(order)); F = seen[F]; far = np.load(f'work/{who}_far.npy'); ok = (seen[far] >= 0).all(1); far = seen[far[ok]]
    rec = np.zeros(len(order), dtype=[('p', '<i2', 4), ('n', '<u4'), ('d', '<i2', 4), ('i', 'u1', 4), ('w', 'u1', 4)]); rec['p'][:, :3] = i16((V[order] - [0, 1, 0]) / 1.2); rec['p'][:, 3] = m['kind'][order]; rec['n'] = pack(N[order]); rec['d'][:, :3] = i16(d[order]); rec['i'] = m['idx'][order]; rec['w'] = w[order]
    put(who, np.frombuffer(rec.tobytes(), 'u1'), verts=len(order), stride=rec.dtype.itemsize); put(who + 'Tri', F.astype('u2').ravel()); put(who + 'Far', far.astype('u2').ravel()) if who != 'air' else None; spec[who]['bones'] = [names.index(f"{'him' if who == 'air' else who}.{n}") for n in m['names']]; print(who, len(order), len(F), len(far))
f = len(D['yaw']); q = D['Q']; put('turn', i16(q)); put('move', i16(D['T'] / 4.)); spec['bones'] = names; spec['frames'] = f; spec['perBar'] = int(D['FPB'])
put('track', np.stack([D['pos'][:, 0], D['pos'][:, 2], np.unwrap(D['yaw']), D['rise'], D['still']], 1).astype('f4')); put('feet', np.stack([D['his'][:, 0, 3], D['his'][:, 1, 3]], 1).astype('f4'))
X = np.load('work/skirt.npy').astype('f4'); M, N = X.shape[1:3]; y = D['yaw']; X[..., 0] -= D['pos'][:, None, None, 0]; X[..., 2] -= D['pos'][:, None, None, 2]; c, s = np.cos(-y)[:, None, None], np.sin(-y)[:, None, None]; X = np.stack([X[..., 0] * c + X[..., 2] * s, X[..., 1], -X[..., 0] * s + X[..., 2] * c], -1)
# half the points each way are enough: the page draws a smooth sheet through them
full = X; r = np.linspace(0, M - 1, 30); r0 = np.minimum(r.astype(int), M - 2); w = (r - r0)[None, :, None, None].astype('f4'); X = (X[:, r0] * (1 - w) + X[:, r0 + 1] * w)[:, :, ::2]; M, N = X.shape[1:3]; print('sheet', M, N); X = X.reshape(f, -1)
mean = X.mean(0); Y = X - mean; w, U = np.linalg.eigh(Y.astype('f8') @ Y.T.astype('f8')); k = 160; U = U[:, ::-1][:, :k]; B = U.T @ Y; C = U; g = np.abs(B).max(1); B8 = np.round(B / g[:, None] * 127).astype('i1'); C = C * g; e = C @ (B8 / 127.) - Y; print('skirt off by', np.sqrt((e.reshape(f, -1, 3) ** 2).sum(-1)).mean() * 1000, 'mm mean', np.percentile(np.sqrt((e.reshape(f, -1, 3) ** 2).sum(-1)), 99) * 1000, 'mm 99%')
put('skirtMean', mean.astype('f4')); put('skirtBasis', B8, k=k); put('skirtMix', C.astype('f4')); sd = np.load('work/skirt_dir.npy').reshape(60, 128, 3); r = np.linspace(0, 59, 2 * M - 1); r0 = np.minimum(r.astype(int), 58); w = (r - r0)[:, None, None]; sd = sd[r0] * (1 - w) + sd[r0 + 1] * w; sd /= np.linalg.norm(sd, axis=-1, keepdims=True); put('skirtDir', i16(np.concatenate([sd, sd[..., :1] * 0], -1))); spec['skirt'] = [M, N]
b = b''.join(blob); open(f'{OUT}/pair.bin', 'wb').write(b); json.dump(spec, open(f'{OUT}/pair.json', 'w'), separators=(',', ':')); print('pair.bin', len(b))
