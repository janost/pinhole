import sys; sys.path.insert(0, 'shop')
import numpy as np, pickle, subprocess, struct, time
from sculpt import reach_out, ss
from scipy.ndimage import gaussian_filter1d
D = np.load('work/dance.npz'); S = pickle.load(open('work/her.pkl', 'rb')); J = S['joints']; F = len(D['yaw'])
N, M = 128, 60; ang = np.arange(N) / N * 2 * np.pi; c = J['root'] * [1, 0, 1]; topy = J['spine04'][1] + .012; dirs = np.stack([np.sin(ang), 0 * ang, np.cos(ang)], 1); P = S['P']; low = P[(np.abs(P[:, 0] - c[0]) < .3) & (P[:, 1] < topy + .05) & (P[:, 1] > topy - .4)]
import igl; from scipy.ndimage import median_filter
ys = topy + .012 - np.linspace(0, .26, 14); R = np.zeros((14, N)); C0 = np.zeros((14, 3))
for i, y in enumerate(ys):
    q = low[np.abs(low[:, 1] - y) < .006]; C0[i] = [(q[:, 0].min() + q[:, 0].max()) / 2, 0, (q[:, 2].min() + q[:, 2].max()) / 2]
    q = low[np.abs(low[:, 1] - y) < .009] - C0[i]; a = np.arctan2(q[:, 0], q[:, 2]); r = np.hypot(q[:, 0], q[:, 2])
    for k in range(N): near = np.abs((a - ang[k] + np.pi) % (2 * np.pi) - np.pi) < .07; R[i, k] = np.median(r[near]) if near.any() else np.nan
print('missed', np.isnan(R).sum()); R[np.isnan(R)] = np.nanmedian(R); R = gaussian_filter1d(median_filter(R, (1, 9), mode='wrap'), 2.5, axis=1, mode='wrap'); C0 = gaussian_filter1d(C0, 1.2, axis=0, mode='nearest'); R = np.maximum.accumulate(gaussian_filter1d(R, .8, axis=0, mode='nearest'), 0) + .004
L = topy - .02; v = np.linspace(0, 1, M); down = v * (L * 1.045)     # length of the cloth
fit = np.stack([np.interp(down, topy + .012 - ys, R[:, j]) for j in range(N)], 1); mid = np.stack([np.interp(down, topy + .012 - ys, C0[:, i]) for i in range(3)], 1) - c; mean = fit.mean(1); hip = .15
flare = mean + np.maximum(down - hip, 0) ** 1.12 * .72; rad = fit * (1 - ss(hip * .6, hip * 2.2, down))[:, None] + ss(hip * .6, hip * 2.2, down)[:, None] * flare[:, None]
print('waist %.3f hem radius %.3f circumference %.2f' % (mean[0], rad[-1].mean(), rad[-1].mean() * 2 * np.pi))
# the pattern: a cone whose slant is the length of the cloth
drop = np.zeros(M); 
for i in range(1, M): dr = rad[i].mean() - rad[i - 1].mean(); dl = down[i] - down[i - 1]; drop[i] = drop[i - 1] + np.sqrt(max(dl * dl - dr * dr, (dl * .2) ** 2))
rest = np.stack([rad * np.sin(ang), np.repeat((topy + .012 - drop)[:, None], N, 1), rad * np.cos(ang)], -1) + mid[:, None]
rng = np.random.default_rng(3); rest_ = rest.copy()
hipsR, hipsT, bR, bT = D['her_hips_R'], D['her_hips_t'], D['her_belly_R'], D['her_belly_t']
pinrest = np.stack([fit[:3] * np.sin(ang), np.repeat((topy + .012 - down[:3])[:, None], N, 1), fit[:3] * np.cos(ang)], -1) + c + mid[:3, None]
tuck = np.array([-.012, .003, .004])[:, None, None] * np.stack([np.sin(ang), 0 * ang, np.cos(ang)], -1)[None]; pinrest = pinrest + tuck
from scipy.spatial import cKDTree; from sculpt import BONES
near = cKDTree(S['P']).query(pinrest.reshape(-1, 3), 8)[1]; Wp = S['W'][near].mean(1); kb = (Wp[:, BONES.index('belly')] + Wp[:, BONES.index('chest')]).reshape(3, N, 1); print('waist belongs to the belly', kb.min(), kb.max())
pin = (1 - kb) * (np.einsum('fij,abj->fabi', hipsR, pinrest) + hipsT[:, None, None]) + kb * (np.einsum('fij,abj->fabi', bR, pinrest) + bT[:, None, None])
def cap(a, ra, b, rb): return np.concatenate([a, np.full((F, 1), ra), b, np.full((F, 1), rb)], 1)
E, H = D['hers'], D['his']; C = [cap(E[:, 0, 0], .100, E[:, 1, 0], .100)]
for s in (0, 1): C += [cap(E[:, s, 0], .086, E[:, s, 1], .062), cap(E[:, s, 1], .066, E[:, s, 2], .05)]
for s in (0, 1): C += [cap(H[:, s, 0], .070, H[:, s, 1], .058), cap(H[:, s, 1], .058, H[:, s, 2], .056), cap(H[:, s, 2] + [0, -.03, 0], .05, H[:, s, 3] + [0, .02, 0], .045)]
caps = np.stack(C, 1); centre = np.einsum('fij,j->fi', hipsR, J['root']) + hipsT; axis = np.stack([centre[:, 0], centre[:, 2], 0 * centre[:, 0], centre[:, 1] - J['root'][1] + topy], 1)
SUB = 14; g = 6.4; loops = 3; LOOPF = F
with open('work/skirt.in', 'wb') as o: o.write(struct.pack('5i2f', N, M, F, loops, SUB, g, float(D['BAR'] / D['FPB']))); [o.write(np.ascontiguousarray(a, 'f4').tobytes()) for a in (rest, pin, caps, axis)]
subprocess.run(['gcc', '-O3', '-march=native', '-ffast-math', '-o', 'work/skirt', 'shop/skirt.c', '-lm'], check=True); t = time.time(); subprocess.run(['work/skirt', 'work/skirt.in', 'work/skirt.out'], check=True); print('sim', time.time() - t)
X = np.fromfile('work/skirt.out', 'f4').reshape(-1, M, N, 3); print(X.shape, 'finite', np.isfinite(X).all()); k = np.linspace(0, 1, 40)[:, None, None, None]; k = k * k * (3 - 2 * k); Y = X[:F].copy(); print('seam', np.abs(X[F:F + 40] - X[:40]).mean()); Y[:40] = X[F:F + 40] * (1 - k) + X[:40] * k
np.save('work/skirt.npy', Y); print('hem height, over all points and frames: 50/90/99%', np.percentile(Y[:, -1, :, 1], [50, 90, 99]).round(2)); print('hem y', Y[:, -1, :, 1].min(), Y[:, -1, :, 1].max(), 'hem radius', np.hypot(Y[:, -1, :, 0] - axis[:, None, 0], Y[:, -1, :, 2] - axis[:, None, 1]).mean(1)[::60].round(2))
