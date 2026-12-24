"""Reads AIST++ motion files (motions.zip, https://google.github.io/aistplusplus_dataset/, CC BY 4.0).
The files are pickles, so they go through an unpickler that can build numpy arrays and nothing else."""
import io, pickle, re, zipfile
import numpy as np

ALLOWED = {('numpy.core.multiarray', '_reconstruct'), ('numpy._core.multiarray', '_reconstruct'), ('numpy', 'ndarray'), ('numpy', 'dtype'),
           ('numpy.core.multiarray', 'scalar'), ('numpy._core.multiarray', 'scalar'), ('_codecs', 'encode')}

class ArraysOnly(pickle.Unpickler):
    def find_class(self, module, name):
        if (module, name) not in ALLOWED: raise pickle.UnpicklingError(f'refused {module}.{name}')
        return super().find_class(module.replace('numpy.core', 'numpy._core'), name)

BPM = [80, 90, 100, 110, 120, 130]
HOUSE = [110, 115, 120, 125, 130, 135]

def names(path):
    z = zipfile.ZipFile(path)
    return [n for n in z.namelist() if re.fullmatch(r'motions/g\w+\.pkl', n)]

def bpm(name):
    m = re.search(r'_m(\w\w)(\d)_', name)
    return (HOUSE if m[1] == 'HO' else BPM)[int(m[2])]

def load(path, name):
    """Joint rotations (frames, 24, 3) as rotation vectors and the root path in metres, at 60 frames a second."""
    d = ArraysOnly(io.BytesIO(zipfile.ZipFile(path).read(name))).load()
    return np.asarray(d['smpl_poses'], float).reshape(-1, 24, 3), np.asarray(d['smpl_trans'], float) / float(np.ravel(d['smpl_scaling'])[0])

# A plain adult skeleton in metres, y up, facing +z: parent joint and offset from it. Joint order is the one the rotations use.
PARENT = [-1, 0, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9, 12, 13, 14, 16, 17, 18, 19, 20, 21]
OFFSET = np.array([(0, 0, 0), (.07, -.08, 0), (-.07, -.08, 0), (0, .11, -.02), (.03, -.39, 0), (-.03, -.39, 0), (0, .135, .01), (0, -.41, -.03), (0, -.41, -.03),
                   (0, .055, .01), (.02, -.06, .13), (-.02, -.06, .13), (0, .21, -.03), (.075, .115, -.02), (-.075, .115, -.02), (0, .09, .04), (.11, .04, -.01),
                   (-.11, .04, -.01), (.26, 0, -.02), (-.26, 0, -.02), (.25, 0, 0), (-.25, 0, 0), (.09, 0, 0), (-.09, 0, 0)])

def matrices(rotvec):
    a = np.linalg.norm(rotvec, axis=-1, keepdims=True); k = rotvec / np.maximum(a, 1e-9); a = a[..., None]
    x, y, z = np.moveaxis(k, -1, 0); o = np.zeros_like(x)
    K = np.stack([np.stack([o, -z, y], -1), np.stack([z, o, -x], -1), np.stack([-y, x, o], -1)], -2)
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * (K @ K)

def joints(rot, root):
    """World positions (frames, 24, 3)."""
    R = matrices(rot); W = [R[:, 0]]; P = [root]
    for j in range(1, 24):
        p = PARENT[j]; P.append(P[p] + np.einsum('fab,b->fa', W[p], OFFSET[j])); W.append(W[p] @ R[:, j])
    return np.stack(P, 1)
