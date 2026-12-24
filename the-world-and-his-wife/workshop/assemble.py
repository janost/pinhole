"""Puts each figure together as one light mesh with four bone weights per vertex. Writes work/<who>_mesh.npz"""
import sys; sys.path.insert(0, 'shop')
import numpy as np, pickle, fast_simplification as fs
from scipy.spatial import cKDTree
from sculpt import BONES, ss
from look import normals
names = [str(n) for n in np.load('work/dance.npz')['names']]
def build(who, budget):
    d = pickle.load(open(f'work/{who}.pkl', 'rb')); P, T, W = d['P'], d['T'], d['W']; mine = [n.split('.')[1] for n in names if n.startswith(who + '.')]; J = d['joints']
    A = np.zeros((len(P), len(mine))); 
    for i, b in enumerate(BONES):
        if b in mine: A[:, mine.index(b)] += W[:, i]
        else: A[:, mine.index('hips')] += W[:, i]
    if who == 'her':                                        # nothing of her is made below where the skirt has started
        cut = J['spine04'][1] + .012 - .045; low = (P[:, 1] < cut) & (np.abs(P[:, 0] - J['root'][0]) < .24); T = T[~low[T].all(1)]
    used = np.unique(T); m = -np.ones(len(P), int); m[used] = np.arange(len(used)); P, A, T = P[used], A[used], m[T]
    # insides (mouth, eye sockets) go: keep the largest pieces only
    import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components
    g = sp.coo_matrix((np.ones(len(T) * 2), (np.r_[T[:, 0], T[:, 1]], np.r_[T[:, 1], T[:, 2]])), (len(P),) * 2); nc, lab = connected_components(g, False); size = np.bincount(lab); print(who, 'pieces', sorted(size)[::-1][:8])
    out, tris = fs.simplify(P.astype('f4'), T.astype('i4'), target_count=budget, agg=3); near = cKDTree(P).query(out)[1]; V, F, B, K = [out], [tris], [A[near]], [np.zeros(len(out))]; n = len(out)
    for v, f, k in d['parts']:
        a = np.zeros((len(v), len(mine)))
        if k.startswith('tail'):
            t = np.clip((v[:, 1].max() - v[:, 1]) / np.ptp(v[:, 1]), 0, 1); w1, w2 = ss(.04, .22, t), ss(.42, .66, t); a[:, mine.index('hips')] = 1 - w1; a[:, mine.index(k + '1')] = w1 * (1 - w2); a[:, mine.index(k + '2')] = w1 * w2
        else: a[:, mine.index(k)] = 1
        if len(f) > 800 and not k.startswith('tail'): v0 = v; v, f = fs.simplify(v.astype('f4'), f.astype('i4'), target_count=max(700, len(f) // 4)); a = np.repeat(a[:1], len(v), 0)
        V.append(v); F.append(f + n); B.append(a); K.append(np.full(len(v), 0 if k.startswith('tail') else 2 if k.startswith('foot') else 1)); n += len(v)
    V, F, B = np.concatenate(V), np.concatenate(F), np.concatenate(B); idx = np.argsort(-B, 1)[:, :4]; w = np.take_along_axis(B, idx, 1); w /= w.sum(1, keepdims=True); print(who, V.shape, F.shape, mine)
    np.savez(f'work/{who}_mesh.npz', V=V, F=F, idx=idx, w=w, names=np.array(mine), kind=np.concatenate(K))
    L, LF = fs.simplify(V.astype('f4'), F.astype('i4'), target_count=budget // 4, agg=5); m = cKDTree(V).query(L)[1]; LF = m[LF]; LF = LF[(LF[:, 0] != LF[:, 1]) & (LF[:, 1] != LF[:, 2]) & (LF[:, 2] != LF[:, 0])]; np.save(f'work/{who}_far.npy', LF); print('far', LF.shape)
if __name__ == '__main__': build('him', 52000); build('her', 44000)
