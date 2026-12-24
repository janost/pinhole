"""Checks that a planet lies on a figure the right way round: seen from outside, with north up, east must be on the right."""
import sys; sys.path.insert(0, 'shop')
import numpy as np
vol = lambda V, F: np.einsum('ij,ij->i', np.cross(V[F[:, 0]], V[F[:, 1]]), V[F[:, 2]]).sum()
if __name__ == '__main__':
    for w in ('him', 'her'):
        b = np.load(f'work/{w}_ball.npz'); V, F, U = b['V'], b['F'].astype(np.int64), b['U'].copy(); C = V - V.mean(0); print(w, 'skin volume', vol(C, F), 'ball volume', vol(U, F), '->', 'right way round' if vol(C, F) * vol(U, F) > 0 else 'MIRRORED')
        if '--fix' in sys.argv:
            if vol(C, F) * vol(U, F) < 0: U[:, 0] *= -1
            if vol(C, F) < 0: F = F[:, ::-1]
            print('  now', vol(C, F) > 0, vol(U, F) > 0); np.savez(f'work/{w}_ball.npz', V=V, F=F, U=U)
    for w in ('him', 'her'):   # and on the finished meshes, with the sea floor of the map under every triangle
        m = np.load(f'work/{w}_mesh.npz'); d = np.load(f'work/{w}_dir.npy').astype(float); F = m['F'].astype(np.int64); V = m['V']; k = m['kind'] == 0; F = F[k[F].all(1)]
        n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); q = np.cross(d[F[:, 1]] - d[F[:, 0]], d[F[:, 2]] - d[F[:, 0]]); s = np.sign(np.einsum('ij,ij->i', q, d[F].mean(1))); a = np.linalg.norm(n, axis=1); print(w, 'mesh winding outward', vol(V - V.mean(0), F) > 0, '| share of the area with the map the right way round: %.3f' % ((s > 0) * a).sum().__truediv__(a.sum()))
