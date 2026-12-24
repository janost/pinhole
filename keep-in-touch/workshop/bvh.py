"""Reads a BVH file: joint names, parents, offsets, and for every frame the root position and the world rotation of every joint."""
import numpy as np

def euler(axis, deg):
    a = np.radians(deg); c, s, o, l = np.cos(a), np.sin(a), np.zeros_like(a), np.ones_like(a)
    m = {'X': [l, o, o, o, c, -s, o, s, c], 'Y': [c, o, s, o, l, o, -s, o, c], 'Z': [c, -s, o, s, c, o, o, o, l]}[axis]
    return np.stack(m, -1).reshape(a.shape + (3, 3))

def load(path):
    names, parent, offset, chan, stack = [], [], [], [], []; lines = iter(open(path)); end = False
    for line in lines:
        p = line.split()
        if not p: continue
        if p[0] in ('ROOT', 'JOINT'): parent.append(stack[-1] if stack else -1); names.append(p[1]); offset.append([0, 0, 0]); chan.append([]); cur = len(names) - 1
        elif p[0] == 'End': end = True
        elif p[0] == '{': stack.append(-2 if end else cur)
        elif p[0] == '}': stack.pop(); end = False
        elif p[0] == 'OFFSET' and not end: offset[cur] = [float(x) for x in p[1:]]
        elif p[0] == 'CHANNELS': chan[cur] = p[2:]
        elif p[0] == 'Frame' : break
    data = np.array([[float(x) for x in l.split()] for l in lines if l.strip()])
    R, P, root, k = [], [], None, 0; offset = np.array(offset)
    for j in range(len(names)):
        r = np.broadcast_to(np.eye(3), (len(data), 3, 3)); t = np.broadcast_to(offset[j], (len(data), 3)).copy()
        for c in chan[j]:
            if c.endswith('position'): t[:, 'XYZ'.index(c[0])] = data[:, k]
            else: r = r @ euler(c[0], data[:, k])
            k += 1
        q = parent[j]
        if q < 0: R.append(r); P.append(t)
        else: R.append(R[q] @ r); P.append(P[q] + np.einsum('fab,fb->fa', R[q], t))
    return names, parent, np.stack(R, 1), np.stack(P, 1)
