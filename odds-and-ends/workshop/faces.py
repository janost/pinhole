# Puts each portrait on a wide canvas, so it fits any window: the head is always 300 px high, 66 px from the top and in the middle, and what the
# painter didn't paint is continued from the edges. Usage: faces.py <folder with the pictures> <folder for the canvases>
import sys, numpy as np, cv2
from PIL import Image
src, dst = sys.argv[1:3]; HEAD, TOP, W, H = 300, 66, 1080, 630
# file: part of the picture to use (left, top, right, bottom), middle of the head, top of the hair, chin, gamma
FACES = {
  'cma_145924': ((0, 0, 1, 1), .45, .09, .80, .84), 'cma_150053': ((.01, .01, .99, .99), .50, .03, .63, .95), 'met_DT1502_cropped2': ((.03, .02, .96, .955), .45, .07, .69, .9),
  'met_DP-25887-001': ((.17, .10, .83, .85), .50, .115, .55, .9), 'met_DP-14286-001': ((.02, .02, .98, .98), .43, .17, .43, .62), 'met_DP130228': ((.03, .02, .96, .98), .60, .08, .57, 1),
  'met_DP353256': ((.02, .03, .96, .95), .50, .17, .59, .8), 'met_DP-16323-001': ((.03, .03, .97, .97), .47, .14, .52, .6),
  'cma_374816': ((.01, .005, .99, .75), .47, .06, .27, .95), 'met_DT202005': ((.13, .09, .875, .86), .47, .075, .65, .8), 'cma_128394': ((.01, .01, .99, .99), .41, .08, .45, .85),
}
NAMES = { 'cma_145924': 'linen', 'cma_150053': 'gerome', 'met_DT1502_cropped2': 'vincent', 'met_DP-25887-001': 'eutyches', 'met_DP-14286-001': 'pareja', 'met_DP130228': 'oniji', 'met_DP353256': 'vermeer', 'met_DP-16323-001': 'rembrandt',
  'cma_374816': 'official', 'met_DT202005': 'bearded', 'cma_128394': 'modigliani' }
MEND = { 'met_DT1502_cropped2': (.16, .52), 'met_DP-25887-001': (0, .45), 'met_DT202005': (0, .55) }
for name, (box, cx, top, chin, gamma) in FACES.items():
    im = cv2.imread(f'{src}/{name}.jpg').astype(np.float32); h, w = im.shape[:2]; k = HEAD / ((chin - top) * h)
    x0, y0, x1, y1 = int(box[0] * w), int(box[1] * h), int(box[2] * w), int(box[3] * h); part = cv2.resize(im[y0:y1, x0:x1], None, fx=k, fy=k, interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
    if name == 'met_DP130228': part = cv2.erode(part, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))) # a line has to be as wide as a teapot to show
    ph, pw = part.shape[:2]; ox = int(W / 2 - (cx * w - x0) * k); oy = int(TOP - (top * h - y0) * k)
    sx, sy = max(0, -ox), max(0, -oy); part = part[sy:sy + H - max(0, oy), sx:sx + W - max(0, ox)]; ox, oy = max(0, ox), max(0, oy); ph, pw = part.shape[:2]
    if name in MEND: # where a hat or a shoulder touches the edge, continue what is above and below it instead
        a, b = (int(v * ph) for v in MEND[name]); t = np.linspace(0, 1, b - a)[:, None]
        for side in (slice(0, 6), slice(-6, None)): below = part[b:b + 20, side].mean((0, 1)); above = part[max(0, a - 20):a, side].mean((0, 1)) if a else below; part[a:b, side] = (above * (1 - t) + below * t)[:, None]
    pad = cv2.copyMakeBorder(part, oy, H - oy - ph, ox, W - ox - pw, cv2.BORDER_REPLICATE); out = pad.copy()
    far = np.zeros((H, W), np.uint8) + 1; far[oy:oy + ph, ox:ox + pw] = 0; far = cv2.distanceTransform(far, cv2.DIST_L2, 5)
    # softer the further out, with a little of the mottling a painted wall has
    for s in (3, 9, 24, 60): b = cv2.GaussianBlur(pad, (0, 0), s); t = np.clip((far - s * .7) / (s * 1.2), 0, 1)[..., None]; out = out * (1 - t) + b * t
    rng = np.random.default_rng(5); n = sum(cv2.resize(rng.normal(0, 1, (H // d + 1, W // d + 1)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC) * a for d, a in ((12, 3), (40, 5), (110, 5)))
    out += (n * np.clip(far / 30, 0, 1))[..., None]
    out = np.clip(out / 255, 0, 1) ** gamma * 255; Image.fromarray(out[..., ::-1].astype(np.uint8)).save(f'{dst}/{NAMES[name]}.webp', quality=82, method=6)
