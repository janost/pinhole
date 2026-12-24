"""A smooth, thin copy of him for his air to sit on, so that it does not show every lock of hair. Writes work/air_mesh.npz"""
import sys; sys.path.insert(0, 'shop')
import numpy as np, fast_simplification as fs
from scipy.spatial import cKDTree
from sculpt import smooth
from look import normals
b = np.load('work/him_ball.npz'); m = np.load('work/him_mesh.npz'); V, F, U = b['V'], b['F'].astype(np.int64), b['U']; S = smooth(V, F, np.full(len(V), 6e-5)); S = S + normals(S, F) * .0015
# tails are thin and swing: leave them without air of their own
P, T = fs.simplify(S.astype('f4'), F.astype('i4'), target_count=15000, agg=3); T = T.astype(np.int64); near = cKDTree(m['V']).query(P)[1]; n = [str(x) for x in m['names']]; A = np.zeros((len(P), len(n))); 
for q in range(4): np.add.at(A, (np.arange(len(P)), m['idx'][near, q]), m['w'][near, q])
from scipy.sparse import coo_matrix
e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); G = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(P),) * 2).tocsr(); G = G + G.T; G.data[:] = 1; deg = np.asarray(G.sum(1)).ravel()
for _ in range(4): A = .5 * A + .5 * (G @ A) / deg[:, None]
idx = np.argsort(-A, 1)[:, :4]; w = np.take_along_axis(A, idx, 1); w /= w.sum(1, keepdims=True); d = np.load('work/him_dir.npy')[near]
np.savez('work/air_mesh.npz', V=P, F=T, idx=idx, w=w, names=m['names'], kind=np.zeros(len(P))); np.save('work/air_dir.npy', d); np.save('work/air_far.npy', T[:10]); print(P.shape, T.shape)
