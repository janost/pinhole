"""Turns the ball so that the right places end up in the right places, and gives every vertex its spot on the planet. Writes work/<who>_dir.npy and the skirt's."""
import sys; sys.path.insert(0, 'shop')
import numpy as np, pickle
from globe import carry
unit = lambda a: a / np.linalg.norm(a)
def lonlat(lon, lat): a, b = np.radians(lon), np.radians(lat); return np.array([np.cos(b) * np.sin(a), np.sin(b), np.cos(b) * np.cos(a)])
def turn(U, V, north, spot, lon, lat_tilt=0.):
    """north: a point on the figure that gets the pole; spot: a point that gets longitude lon"""
    near = lambda p, r=.06: unit(U[((V - p) ** 2).sum(1).argsort()[:60]].mean(0)); n, s = near(np.array(north)), near(np.array(spot)); z = unit(s - n * (s @ n)); x = np.cross(n, z); A = np.stack([x, n, z])            # figure ball -> frame with the spot at longitude 0
    a = np.radians(lon); L = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]]); return L @ A
def go():
    H, S = (np.load(f'work/{w}_ball.npz') for w in ('him', 'her')); h, e = (pickle.load(open(f'work/{w}.pkl', 'rb'))['joints'] for w in ('him', 'her')); out = {}
    back = H['V'][(np.abs(H['V'][:, 0] - h['spine01'][0]) < .03) & (np.abs(H['V'][:, 1] - h['spine02'][1]) < .03)]; back = back[back[:, 2].argmin()]; crown = H['V'][H['V'][:, 1].argmax()]
    RH = turn(H['U'], H['V'], crown + [0, -.02, .075], back, LON_BACK)
    chest = S['V'][(np.abs(S['V'][:, 0] - e['spine01'][0]) < .03) & (np.abs(S['V'][:, 1] - e['spine02'][1]) < .03)]; chest = chest[chest[:, 2].argmin()]; crown = S['V'][S['V'][:, 1].argmax()]
    RS = turn(S['U'], S['V'], crown, chest, 0.)
    mh, ms = (np.load(f'work/{w}_mesh.npz')['V'].astype(float) for w in ('him', 'her')); out['him'] = carry(mh, H['V'], H['F'], H['U']) @ RH.T; out['her'] = carry(ms, S['V'], S['F'], S['U']) @ RS.T
    N, M = 128, 60; top = e['spine04'][1] + .012; c = e['root'] * [1, 0, 1]; q = np.linspace(0, 1, M); rad = .125 + .055 * np.clip(q / .15, 0, 1) + .34 * np.clip((q - .1) / .9, 0, 1); a = np.arange(N) / N * 2 * np.pi; sk = np.stack([rad[:, None] * np.sin(a), np.repeat((top - (top - .02) * q)[:, None], N, 1), rad[:, None] * np.cos(a)], -1).reshape(-1, 3) + c
    out['skirt'] = carry(sk, S['V'], S['F'], S['U']) @ RS.T
    for k, v in out.items(): np.save(f'work/{k}_dir.npy', v.astype('f4'))
    return out, dict(him=RH, her=RS)
LON_BACK = 18.
if __name__ == '__main__':
    from preview import *; from PIL import Image; Image.MAX_IMAGE_PIXELS = None; from scipy.ndimage import map_coordinates
    out, _ = go(); E = np.asarray(Image.open('src/day.jpg').reduce(5), np.float32) / 255; import tifffile; Mo = np.asarray(Image.open(tifffile and 'work/moon2k.jpg'), np.float32) / 255
    def look(img, d): H, W = img.shape[:2]; x = (np.arctan2(d[:, 0], d[:, 2]) / 2 / np.pi + .5) * W; y = (.5 - np.arcsin(np.clip(d[:, 1], -1, 1)) / np.pi) * H; return np.stack([map_coordinates(img[..., c], [y, x], order=1, mode='nearest') for c in range(3)], 1)
    ims = []
    for f, az in ((0, 3.5), (0, .5), (60, 3.3), (120, 1.6), (400, .9), (700, 5.), (850, 3.4), (300, 3.8)):
        figs = scene(f); D3 = [out['him'], out['her'], out['skirt']]; L = np.array([np.sin(az + .9), .5, np.cos(az + .9)]); L /= np.linalg.norm(L)
        def shade(a, n, v, L, who=None):
            m = a[..., 3 - 3:3]; r = np.linalg.norm(m, axis=-1); d = m / np.maximum(r[..., None], 1e-6); moon = r > 1.5; c = np.zeros_like(m); k = r > .3
            c[k & ~moon] = look(E, d[k & ~moon]) ** 2.2 * 1.6; c[k & moon] = look(Mo, d[k & moon]) ** 2.2 * .9; nl = np.clip((n * L).sum(-1), 0, 1)[..., None]; rim = (1 - np.clip((n * v).sum(-1), 0, 1))[..., None] ** 3; return c * (.04 + 1.6 * nl) + np.where(moon[..., None], 0, rim * nl ** .5 * np.array([.15, .4, 1.]))
        ms = [(figs[0][0], figs[0][1], D3[0]), (figs[1][0], figs[1][1], D3[1] * 2), (figs[2][0], figs[2][1], D3[2] * 2)]; c0 = D['pos'][f]; ims.append(draw(ms, (c0[0] + 5.2 * np.sin(az), 1.15, c0[2] + 5.2 * np.cos(az)), (c0[0], .95, c0[2]), 24, 640, 860, light=L, shade=shade, bg=(0, 0, .01)))
    sheet(ims, 'work/place.png', 4)
