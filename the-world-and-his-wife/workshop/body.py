"""The two bodies: the MakeHuman base mesh (CC0), shaped by its own targets, then put into a waltz hold.
Units are metres, y is up, a person faces +z and has their left hand at +x. Every bone starts out unrotated in world axes."""
import json, re, numpy as np
from pathlib import Path
DATA = Path('src/mh/makehuman/data')

def load_base():
    v, faces, group = [], [], None
    for line in open(DATA / '3dobjs/base.obj'):
        if line.startswith('v '): v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('g '): group = line.split()[1]
        elif line.startswith('f ') and group == 'body':
            q = [int(t.split('/')[0]) - 1 for t in line.split()[1:]]; faces.append(q)
    tri = [];
    for q in faces:
        tri.append(q[:3])
        if len(q) == 4: tri.append([q[0], q[2], q[3]])
    return np.array(v), np.array(tri)

def target(name):
    out = []
    for line in open(DATA / 'targets' / (name + '.target')):
        if line.strip() and not line.startswith('#'):
            p = line.split(); out.append([float(x) for x in p[:4]])
    a = np.array(out).reshape(-1, 4); return a[:, 0].astype(int), a[:, 1:]

def shaped(mix):
    v, tri = load_base()
    for name, w in mix.items():
        i, d = target(name); v[i] += w * d
    return v * .1, tri

def rig(v):
    d = json.load(open(DATA / 'rigs/default.mhskel')); w = json.load(open(DATA / 'rigs/default_weights.mhw'))['weights']
    J = {k: v[i].mean(0) for k, i in d['joints'].items()}
    bones = {k: dict(parent=b['parent'], head=J[b['head']], tail=J[b['tail']]) for k, b in d['bones'].items()}
    return bones, w

def order(bones):
    out = []
    def go(k):
        out.append(k)
        for c, b in bones.items():
            if b['parent'] == k: go(c)
    go(next(k for k, b in bones.items() if b['parent'] is None)); return out

def rot(axis, deg):
    a = np.asarray(axis, float); a /= np.linalg.norm(a); t = np.radians(deg); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K

def between(a, b):
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); c = np.cross(a, b); s = np.linalg.norm(c)
    return np.eye(3) if s < 1e-9 else rot(c, np.degrees(np.arctan2(s, a @ b)))

class Pose:
    """World rotation and position for every bone. turn() turns a bone and everything on it, in world axes."""
    def __init__(self, bones):
        self.b = bones; self.o = order(bones); self.R = {k: np.eye(3) for k in self.o}; self.kids = {k: [c for c in self.o if bones[c]['parent'] == k] for k in self.o}; self.p = {k: bones[k]['head'].copy() for k in self.o}
    def tail(self, k): return self.p[k] + self.R[k] @ (self.b[k]['tail'] - self.b[k]['head'])
    def turn(self, k, R, about=None):
        c = self.p[k].copy() if about is None else about
        def go(j): self.R[j] = R @ self.R[j]; self.p[j] = c + R @ (self.p[j] - c); [go(i) for i in self.kids[j]]
        go(k)
    def move(self, d):
        for k in self.o: self.p[k] = self.p[k] + d
    def reach(self, upper, lower, hand, goal, pole):
        """Two-bone reach from the head of `upper` to `goal` at the head of `hand`, elbow towards `pole` (a direction)."""
        s = self.p[upper]; e = self.p[lower]; h = self.p[hand]; l1 = np.linalg.norm(e - s); l2 = np.linalg.norm(h - e); d = goal - s; D = min(np.linalg.norm(d), (l1 + l2) * .9995); u = d / np.linalg.norm(d)
        x = (l1 * l1 - l2 * l2 + D * D) / (2 * D); y = np.sqrt(max(l1 * l1 - x * x, 0)); n = pole - u * (pole @ u); n /= np.linalg.norm(n)
        self.turn(upper, between(e - s, u * x + n * y)); e = self.p[lower]; h = self.p[hand]; self.turn(lower, between(h - e, s + u * D - e)); return np.linalg.norm(self.p[hand] - goal)

def skin(v, bones, weights, pose):
    out = np.zeros_like(v); tot = np.zeros(len(v))
    for k, lst in weights.items():
        a = np.array(lst); i = a[:, 0].astype(int); w = a[:, 1]
        out[i] += w[:, None] * ((v[i] - bones[k]['head']) @ pose.R[k].T + pose.p[k]); tot[i] += w
    ok = tot > 0; out[ok] /= tot[ok, None]; out[~ok] = v[~ok]; return out

def mix_people(sex, muscle, weight, extra):
    m = {f'macrodetails/{e}-{sex}-young': 1 / 3 for e in ('african', 'asian', 'caucasian')}
    m[f'macrodetails/universal-{sex}-young-{muscle}muscle-{weight}weight'] = 1
    m[f'macrodetails/proportions/{sex}-young-{muscle}muscle-{weight}weight-idealproportions'] = 1
    m.update(extra); return m
