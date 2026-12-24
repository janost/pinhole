"""A small software renderer to look at meshes with."""
import numpy as np
from numba import njit
from PIL import Image

@njit(cache=False)
def fill(P, T, A, W, H, zb, buf):
    for t in range(len(T)):
        a, b, c = T[t]; x0, y0, z0 = P[a]; x1, y1, z1 = P[b]; x2, y2, z2 = P[c]
        if z0 <= .05 or z1 <= .05 or z2 <= .05: continue
        ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(ar) < 1e-12: continue
        for y in range(max(0, int(np.floor(min(y0, y1, y2)))), min(H - 1, int(np.ceil(max(y0, y1, y2)))) + 1):
            for x in range(max(0, int(np.floor(min(x0, x1, x2)))), min(W - 1, int(np.ceil(max(x0, x1, x2)))) + 1):
                w0 = ((x1 - x) * (y2 - y) - (x2 - x) * (y1 - y)) / ar; w1 = ((x2 - x) * (y0 - y) - (x0 - x) * (y2 - y)) / ar; w2 = 1 - w0 - w1
                if w0 < -1e-6 or w1 < -1e-6 or w2 < -1e-6: continue
                iz = w0 / z0 + w1 / z1 + w2 / z2
                if iz > zb[y, x]:
                    zb[y, x] = iz
                    for k in range(A.shape[1]): buf[y, x, k] = (w0 / z0 * A[a, k] + w1 / z1 * A[b, k] + w2 / z2 * A[c, k]) / iz

def normals(v, t):
    n = np.zeros_like(v); f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)

def camera(eye, at, fov, W, H):
    f = at - eye; f /= np.linalg.norm(f); r = np.cross(f, [0, 1, 0]); r /= np.linalg.norm(r); u = np.cross(r, f); s = H / 2 / np.tan(np.radians(fov) / 2)
    def go(v): d = v - eye; z = d @ f; zz = np.where(z > .05, z, .01); return np.stack([W / 2 + s * (d @ r) / zz, H / 2 - s * (d @ u) / zz, z], 1)
    return go

def draw(meshes, eye, at, fov=30, W=700, H=900, light=(.5, .7, .6), shade=None, bg=(.1, .1, .12)):
    """meshes: list of (v, t, colour or per-vertex attribute array); shade(attr, normal, pos, which) gives rgb"""
    eye = np.array(eye, float); at = np.array(at, float); S = 2; W *= S; H *= S; cam = camera(eye, at, fov, W, H); zb = np.zeros((H, W)); buf = np.zeros((H, W, 10)); L = np.array(light, float); L /= np.linalg.norm(L)
    for v, t, c in meshes:
        c = np.asarray(c, float); col = np.broadcast_to(c, (len(v), 3)) if c.ndim == 1 else c
        fill(cam(v), t.astype(np.int64), np.concatenate([normals(v, t), col, v, np.ones((len(v), 1))], 1), W, H, zb, buf)
    n = buf[..., :3]; n = n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9); view = eye - buf[..., 6:9]; view /= np.maximum(np.linalg.norm(view, axis=-1, keepdims=True), 1e-9); n = np.where((n * view).sum(-1, keepdims=True) < 0, -n, n)
    d = np.clip(n @ L, 0, 1); rgb = buf[..., 3:6] if shade is None else shade(buf[..., 3:6], n, view, L)
    if shade is None: rgb = rgb * (.18 + .1 * n[..., 1:2] + .85 * d[..., None]) + .12 * (1 - np.clip((n * view).sum(-1, keepdims=True), 0, 1)) ** 3
    img = np.where(buf[..., 9:] > .5, rgb, np.array(bg)); img = np.clip(img, 0, 1) ** (1 / 2.2); im = Image.fromarray((img * 255).astype(np.uint8)); return im.resize((W // S, H // S), Image.LANCZOS)

def sheet(ims, path, cols=4):
    w, h = ims[0].size; rows = -(-len(ims) // cols); out = Image.new('RGB', (w * cols, h * rows))
    for i, im in enumerate(ims): out.paste(im, (w * (i % cols), h * (i // cols)))
    out.save(path)
