"""Spreads a whole planet over a figure, every place once. A closed skin round the figure is blown up into a ball (conformalized mean curvature flow),
then the ball is evened out until arms and legs have their fair share of the map without being stretched more than they must be.
Writes work/<who>_globe.npz: for every render vertex a direction on the planet."""
import sys; sys.path.insert(0, 'shop')
import numpy as np, igl, scipy.sparse as sp, scipy.sparse.linalg as spl
from numba import njit
from scipy.optimize import minimize
from scipy.spatial import cKDTree
from scipy.sparse.csgraph import connected_components

def biggest(v, f):
    g = sp.coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), (len(v),) * 2); lab = connected_components(g, False)[1]; k = np.argmax(np.bincount(lab)); f = f[lab[f[:, 0]] == k]; u = np.unique(f); m = -np.ones(len(v), int); m[u] = np.arange(len(u)); return v[u], m[f]
def genus(v, f): e = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0); return (2 - (len(v) - len(e) + len(f))) / 2
def shell(V, F, step=.0115):
    from skimage.measure import marching_cubes
    lo = V.min(0) - .06; hi = V.max(0) + .06; n = np.ceil((hi - lo) / step).astype(int); ax = [lo[i] + step * np.arange(n[i]) for i in range(3)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    d = igl.signed_distance(G, V, F, igl.SIGNED_DISTANCE_TYPE_FAST_WINDING_NUMBER)[0].reshape(n)
    for off in np.arange(.006 if step < .015 else .014, .040, .002):
        v, f = marching_cubes(d, off, spacing=(step,) * 3)[:2]; v, f = biggest(v + lo, f.astype(np.int64)); c = v - v.mean(0); f = f if np.einsum('ij,ij->i', np.cross(c[f[:, 0]], c[f[:, 1]]), c[f[:, 2]]).sum() > 0 else f[:, ::-1];   # triangles face outwards, or the map ends up mirrored
        g = genus(v, f)
        if g == 0: break
    print('skin at', round(off, 3), 'genus', g, v.shape); return v.astype(float), f
def flow(V, F, steps=60):
    L = igl.cotmatrix(V, F); X = V - V.mean(0); X /= np.sqrt(igl.doublearea(X, F).sum() / 2 / (4 * np.pi))
    for i in range(steps):
        M = igl.massmatrix(X, F, igl.MASSMATRIX_TYPE_BARYCENTRIC); dt = .001 * min(400, 1.35 ** i); X = spl.splu((M - dt * L).tocsc()).solve(M @ X); a = igl.doublearea(X, F) / 2; c = (X[F].mean(1) * a[:, None]).sum(0) / a.sum(); X = (X - c) / np.sqrt(a.sum() / (4 * np.pi))
    r = np.linalg.norm(X, axis=1); print('roundness', r.min(), r.max()); return X / r[:, None]

@njit(cache=False, fastmath=True)
def energy(U, F, D, A, bend, G, shape):
    G[:] = 0; E = 0.; flips = 0
    for t in range(len(F)):
        a, b, c = F[t]; e0 = U[b] - U[a]; e1 = U[c] - U[a]; d00, d01, d10, d11 = D[t]
        f0 = e0 * d00 + e1 * d10; f1 = e0 * d01 + e1 * d11
        n0 = f0[1] * f1[2] - f0[2] * f1[1]; n1 = f0[2] * f1[0] - f0[0] * f1[2]; n2 = f0[0] * f1[1] - f0[1] * f1[0]
        det = n0 * U[a, 0] + n1 * U[a, 1] + n2 * U[a, 2]
        if det <= 1e-9: flips += 1; det = 1e-9
        tr = f0[0]**2 + f0[1]**2 + f0[2]**2 + f1[0]**2 + f1[1]**2 + f1[2]**2; k = 1 / (det * det); w = A[t]
        # stretch + squash, and a separate price for area alone
        ar = (det + 1 / det) * bend; E += w * (tr * (1 + k) + ar + shape * tr / det)       # shape: the price of turning a circle into an ellipse
        ct = 2 * w * (1 + k + shape / det); cd = w * (-2 * tr * k / det + bend * (1 - k) - shape * tr * k)
        g0x = ct * f0[0] + cd * (f1[1] * U[a, 2] - f1[2] * U[a, 1]); g0y = ct * f0[1] + cd * (f1[2] * U[a, 0] - f1[0] * U[a, 2]); g0z = ct * f0[2] + cd * (f1[0] * U[a, 1] - f1[1] * U[a, 0])
        g1x = ct * f1[0] + cd * (U[a, 1] * f0[2] - U[a, 2] * f0[1]); g1y = ct * f1[1] + cd * (U[a, 2] * f0[0] - U[a, 0] * f0[2]); g1z = ct * f1[2] + cd * (U[a, 0] * f0[1] - U[a, 1] * f0[0])
        b0 = d00 * g0x + d01 * g1x; b1 = d00 * g0y + d01 * g1y; b2 = d00 * g0z + d01 * g1z; c0 = d10 * g0x + d11 * g1x; c1 = d10 * g0y + d11 * g1y; c2 = d10 * g0z + d11 * g1z
        G[b, 0] += b0; G[b, 1] += b1; G[b, 2] += b2; G[c, 0] += c0; G[c, 1] += c1; G[c, 2] += c2; G[a, 0] -= b0 + c0; G[a, 1] -= b1 + c1; G[a, 2] -= b2 + c2
    return E, flips

def even_out(V, F, U, weight, bend=3., shape=0., rounds=20, its=200):
    a = V[F[:, 1]] - V[F[:, 0]]; b = V[F[:, 2]] - V[F[:, 0]]; area = igl.doublearea(V, F) / 2; s = np.sqrt(4 * np.pi / area.sum()); a = a * s; b = b * s; area = area * s * s
    la = np.linalg.norm(a, axis=1); x = (a * b).sum(1) / la; y = 2 * area / la; D = np.stack([1 / la, -x / (la * y), 0 * la, 1 / y], 1)   # inverse of [[la, x], [0, y]]
    w = area * weight / (area * weight).sum(); G = np.zeros_like(U); L = -igl.cotmatrix(V, F); pre = spl.splu((L + 1e-3 * igl.massmatrix(V, F, igl.MASSMATRIX_TYPE_BARYCENTRIC) * s * s).tocsc()); hist = []
    def val(U): e, fl = energy(U, F, D, w, bend, G, shape); g = G - U * (G * U).sum(1, keepdims=True); return e, fl, g
    e, fl, g = val(U); print('start', e, 'flips', fl); S, Yk = [], []; m = 12
    for it in range(rounds * its):
        q = g.copy(); al = []
        for s_, y_ in zip(S[::-1], Yk[::-1]): rho = 1 / (s_ * y_).sum(); a_ = rho * (s_ * q).sum(); al.append((a_, rho)); q -= a_ * y_
        r = pre.solve(q) 
        if S: r *= (S[-1] * Yk[-1]).sum() / (Yk[-1] * pre.solve(Yk[-1])).sum()
        for (s_, y_), (a_, rho) in zip(zip(S, Yk), al[::-1]): r += s_ * (a_ - rho * (y_ * r).sum())
        d = -r; d -= U * (d * U).sum(1, keepdims=True); sl = (d * g).sum()
        if sl >= 0: S, Yk = [], []; d = -pre.solve(g); d -= U * (d * U).sum(1, keepdims=True); sl = (d * g).sum()
        t = min(1., .05 / (np.abs(d).max() + 1e-12)) if not S else min(1., .2 / (np.abs(d).max() + 1e-12)); ok = False
        for _ in range(25):
            X = U + t * d; X /= np.linalg.norm(X, axis=1, keepdims=True); e2, f2, g2 = val(X)
            if f2 <= fl and e2 < e + 1e-4 * t * sl: ok = True; break
            t *= .5
        if not ok:
            if not S: break
            S, Yk = [], []; continue
        s_, y_ = X - U, g2 - g; 
        if (s_ * y_).sum() > 1e-12: S.append(s_); Yk.append(y_); S, Yk = S[-m:], Yk[-m:]
        done = e - e2 < 1e-7 * e; U, e, fl, g = X, e2, f2, g2
        if it % 100 == 0: print(it, round(e, 4), 'flips', fl)
        if done and it > 50: break
    print('end', it, e, 'flips', fl); return U

def untangle(F, U, rounds=3000):
    """Fingers are so small on the ball that some triangles there turn over. Pulls such corners between their neighbours until none is left."""
    n = len(U); e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); G = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); G = G + G.T; G.data[:] = 1; deg = np.asarray(G.sum(1)).ravel(); U = U.copy()
    for i in range(rounds):
        bad = np.einsum('ij,ij->i', np.cross(U[F[:, 1]] - U[F[:, 0]], U[F[:, 2]] - U[F[:, 0]]), U[F[:, 0]]) <= 1e-15
        if not bad.any(): break
        k = np.zeros(n); k[F[bad].ravel()] = 1
        for _ in range(3): k = np.minimum(1, k + G @ k)
        k = k > 0; A = (G[k] @ U) / deg[k, None]; U[k] = A / np.linalg.norm(A, axis=1, keepdims=True)
    print('untangled after', i, 'left', bad.sum()); return U

def report(V, F, U):
    s = igl.doublearea(V, F); t = igl.doublearea(U, F); r = (t / t.sum()) / (s / s.sum()); q = np.sort(r); print('share of map per skin, 1 is fair: 5%% %.2f  median %.2f  95%% %.2f' % (q[len(q) // 20], q[len(q) // 2], q[-len(q) // 20])); a, b = V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]; c, d = U[F[:, 1]] - U[F[:, 0]], U[F[:, 2]] - U[F[:, 0]]; la = np.linalg.norm(a, axis=1); x = (a * b).sum(1) / la; y = s / la; f0 = c / la[:, None]; f1 = (d - f0 * x[:, None]) / y[:, None]; tr = (f0 ** 2).sum(1) + (f1 ** 2).sum(1); e = tr / (2 * t / s); e = np.sort(e + np.sqrt(np.maximum(e * e - 1, 0))); print('circles become ellipses: median %.2f to 1, 90%% under %.2f' % (e[len(e) // 2], e[len(e) * 9 // 10]))
def carry(P, V, F, U):
    d2, i, C = igl.point_mesh_squared_distance(P, V, F) if hasattr(igl, 'point_mesh_squared_distance') else (None, None, None)
    if i is None: t = cKDTree(V); d, k = t.query(P, 6); w = 1 / (d + 1e-4) ** 2; u = (U[k] * w[..., None]).sum(1)
    else:
        a, b, c = V[F[i, 0]], V[F[i, 1]], V[F[i, 2]]; v0, v1, v2 = b - a, c - a, C - a; d00, d01, d11, d20, d21 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1), (v2 * v0).sum(1), (v2 * v1).sum(1); den = d00 * d11 - d01 * d01 + 1e-20; v = np.clip((d11 * d20 - d01 * d21) / den, 0, 1); w = np.clip((d00 * d21 - d01 * d20) / den, 0, 1); u = U[F[i, 0]] * (1 - v - w)[:, None] + U[F[i, 1]] * v[:, None] + U[F[i, 2]] * w[:, None]
    return u / np.linalg.norm(u, axis=1, keepdims=True)
if __name__ == '__main__':
    for who in sys.argv[1:] or ['him', 'her']:
        m = np.load(f'work/{who}_mesh.npz'); V, F = m['V'].astype(float), m['F'].astype(np.int64)
        if who == 'her':
            import pickle; from sculpt import lathe
            J = pickle.load(open('work/her.pkl', 'rb'))['joints']; top = J['spine04'][1] + .012; c = J['root'] * [1, 0, 1]; q = np.linspace(0, 1, 40); rad = .125 + .055 * np.clip(q / .15, 0, 1) + .34 * np.clip((q - .1) / .9, 0, 1) ** 1.0
            pts = [(1e-4, top + .0)] + [(r, top - (top - .02) * a) for r, a in zip(rad, q)] + [(1e-4, .02)]; sv, sf = lathe(pts, 72); sv = np.stack([sv[:, 0], sv[:, 2], sv[:, 1]], 1) + c; a = sv[sf]; vol = (np.cross(a[:, 0], a[:, 1]) * a[:, 2]).sum(); sf = sf if vol > 0 else sf[:, ::-1]; V = np.concatenate([V, sv]); F = np.concatenate([F, sf + len(V) - len(sv)])
        pv, pf = shell(V, F, .0115 if who == 'him' else .019); U = flow(pv, pf)
        # orient like the skin
        if np.einsum('ij,ij->i', np.cross(U[pf[:, 1]] - U[pf[:, 0]], U[pf[:, 2]] - U[pf[:, 0]]), U[pf[:, 0]]).sum() < 0: U[:, 0] *= -1; print('mirrored')
        report(pv, pf, U); U = even_out(pv, pf, untangle(pf, U), np.ones(len(pf))); report(pv, pf, U); U = even_out(pv, pf, U, np.ones(len(pf)), *((1., 5.) if who == 'him' else (.5, 24.))); report(pv, pf, U)
        if who == 'him': U = even_out(pv, pf, U, np.ones(len(pf)), 3., 3.); report(pv, pf, U)
        np.savez(f'work/{who}_ball.npz', V=pv, F=pf, U=U)
