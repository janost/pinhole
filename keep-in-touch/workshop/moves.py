"""Packs the movements into moves.bin: real people, recorded in the motion capture lab at Carnegie Mellon University (mocap.cs.cmu.edu, free for all uses),
from the BVH conversion by Bruce Hahne. Usage: moves.py <folder with the .bvh files> <out.bin>
Every frame holds the place of the hips (int16, 1/300 dm) and the world turn of 18 bones (int16 quaternions), measured from the rest pose of the MakeHuman skeleton."""
import json, sys, numpy as np, bvh

FPS, UNIT = 30, .5644   # decimetres in one unit of the recordings
# name: file, from second, to second
CLIPS = {'jete': ('05_17', 2.9, 8.3), 'leap': ('05_05', 2.7, 6.8), 'whirl': ('05_06', .4, 6.6), 'wheels': ('49_08', .1, 4.7),
         'soar': ('05_20', 3.7, 7.7), 'attitude': ('05_08', .0, 4.2), 'glide': ('05_09', 4.4, 9.4), 'spin': ('05_13', 3.4, 8.8), 'reach': ('05_10', .2, 5.6), 'turn': ('55_01', .2, 9.5)}
SIDE = ['Shoulder', 'Arm', 'ForeArm', 'Hand', 'UpLeg', 'Leg', 'Foot']
KEYS = ['Hips', 'Spine1', 'Neck1', 'Head'] + ['Left' + s for s in SIDE] + ['Right' + s for s in SIDE]
# directions of the limbs in the MakeHuman rest pose (left side; mirror x for the right), from default.mhskel on the average body
REST = {'Arm': (.657, -.754, -.009), 'ForeArm': (.501, -.482, .719), 'Hand': (.429, -.474, .769), 'UpLeg': (.102, -.991, .083), 'Leg': (.112, -.993, -.028), 'Foot': (.03, -.447, .894)}

def align(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b; K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)
def quat(R):
    t = np.trace(R, axis1=-2, axis2=-1); q = np.zeros(R.shape[:-2] + (4,)); w = np.sqrt(np.maximum(0, 1 + t)) / 2; q[..., 3] = w
    x = np.sqrt(np.maximum(0, 1 + R[..., 0, 0] - R[..., 1, 1] - R[..., 2, 2])) / 2; y = np.sqrt(np.maximum(0, 1 - R[..., 0, 0] + R[..., 1, 1] - R[..., 2, 2])) / 2; z = np.sqrt(np.maximum(0, 1 - R[..., 0, 0] - R[..., 1, 1] + R[..., 2, 2])) / 2
    big = np.argmax(np.stack([x, y, z, w], -1), -1); m = np.stack([w, x, y, z], -1)
    a, b, c, d, e, f = R[..., 2, 1] - R[..., 1, 2], R[..., 0, 2] - R[..., 2, 0], R[..., 1, 0] - R[..., 0, 1], R[..., 1, 0] + R[..., 0, 1], R[..., 0, 2] + R[..., 2, 0], R[..., 2, 1] + R[..., 1, 2]
    for k, v in enumerate([(x * 4, d / (4 * np.maximum(x, 1e-9)), e / (4 * np.maximum(x, 1e-9)), a / (4 * np.maximum(x, 1e-9))), (d / (4 * np.maximum(y, 1e-9)), y * 4, f / (4 * np.maximum(y, 1e-9)), b / (4 * np.maximum(y, 1e-9))),
                           (e / (4 * np.maximum(z, 1e-9)), f / (4 * np.maximum(z, 1e-9)), z * 4, c / (4 * np.maximum(z, 1e-9))), (a / (4 * np.maximum(w, 1e-9)), b / (4 * np.maximum(w, 1e-9)), c / (4 * np.maximum(w, 1e-9)), w * 4)]):
        v = list(v); v[k] = v[k] / 4; s = big == k; q[s] = np.stack(v, -1)[s]
    return q / np.linalg.norm(q, axis=-1, keepdims=True)

out, head, at = [], {}, 0
for name, (file, t0, t1) in CLIPS.items():
    names, par, R, P = bvh.load(f'{sys.argv[1]}/{file}.bvh'); T, TR = P[0], R[0]; P, R = P[1:], R[1:]; ix = [names.index(k) for k in KEYS]
    fix = []
    for k, j in zip(KEYS, ix):
        s = k.replace('Left', '').replace('Right', ''); A = np.eye(3)
        if s in REST:
            r = np.array(REST[s]) * (1 if k.startswith('Left') else -1, 1, 1); kids = [c for c in range(len(names)) if par[c] == j and np.linalg.norm(T[c] - T[j]) > .5]
            d = T[kids[0]] - T[j] if kids else T[j] - T[par[j]]; A = align(r, d)
        fix.append(TR[j].T @ A)
    step = 120 // FPS; lo, hi = int(t0 * 120), min(int(t1 * 120), len(P) - 1)
    fr = np.arange(lo, hi, step); G = np.stack([R[fr][:, j] @ A for j, A in zip(ix, fix)], 1); root = P[fr, 0].copy()
    h = root[-1] - root[0]
    a = np.arctan2(h[2], h[0]); Y = bvh.euler('Y', np.degrees(a)); G = Y @ G; root = root @ Y.T   # they travel towards +x
    k = np.linspace(0, 1, len(fr))[:, None]; mid = root.mean(0)
    root = root - mid; root[:, 2] -= np.polyval(np.polyfit(k[:, 0], root[:, 2], 3), k[:, 0]); root[:, 0] -= (root[0, 0] + root[-1, 0]) / 2   # along the wall, not away from it
    q = quat(G)
    for f in range(1, len(q)): s = (q[f] * q[f - 1]).sum(-1) < 0; q[f, s] *= -1
    b = np.concatenate([np.round(root * UNIT * 300).astype(np.int16), np.round(q * 32767).astype(np.int16).reshape(len(q), -1)], 1)
    head[name] = dict(at=at, frames=len(q)); out.append(b.tobytes()); at += b.nbytes
    print(name, file, 'frames', len(q), 'from', round(lo / 120, 2), 'root', (root * UNIT).min(0).round(1), (root * UNIT).max(0).round(1))
j = json.dumps(dict(fps=FPS, keys=len(KEYS), clips=head), separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
open(sys.argv[2], 'wb').write(np.uint32(len(j)).tobytes() + j + b''.join(out)); print('bytes', 4 + len(j) + at)
