# Step 2. faces.py <list.jsonl> [limit]: looks for a good face in every painting, fetches that part at full size and fits the face mesh to it.
# Needs yunet.onnx (opencv_zoo) and face_landmarker.task (MediaPipe) in the working folder. Writes crops/<id>.jpg and one line per face to faces.jsonl. Can be stopped and run again.
import json, sys, os, time, threading, io, re
import numpy as np, cv2, requests
from concurrent.futures import ThreadPoolExecutor
import mediapipe as mp
from mediapipe.tasks import python as mpt
from mediapipe.tasks.python import vision
cv2.setNumThreads(1); os.makedirs('crops', exist_ok=True)
S = requests.Session(); S.headers.update({'User-Agent': 'portraits/1.0', 'AIC-User-Agent': 'portraits'})
S.mount('https://', requests.adapters.HTTPAdapter(pool_maxsize=16))
lock = threading.Lock(); wait = {'com': threading.Semaphore(1), 'aic': threading.Semaphore(3)}
def img(u, src):
    for n in range(4):
        try:
            with wait.get(src, threading.Semaphore(8)):
                r = S.get(u, timeout=60)
                if src == 'com': time.sleep(.7)
            if r.status_code == 200: return cv2.imdecode(np.frombuffer(r.content, np.uint8), cv2.IMREAD_COLOR)
            if r.status_code in (404, 400, 403): return None
            
            if float(r.headers.get('retry-after', 1)) > 60: return None
            time.sleep(4 * (n + 1))
        except Exception: time.sleep(2)
def commons(f, w): return 'https://commons.wikimedia.org/w/index.php?title=Special:FilePath/' + requests.utils.quote(f) + '&width=%d' % w
fd = cv2.FaceDetectorYN.create('yunet.onnx', '', (320, 320), 0.72, 0.3, 50)
lm = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path='face_landmarker.task'), output_face_blendshapes=True, output_facial_transformation_matrixes=True, num_faces=1, min_face_detection_confidence=.3, min_face_presence_confidence=.3))
def detect(im):
    h, w = im.shape[:2]; fd.setInputSize((w, h)); _, f = fd.detect(im); return [] if f is None else f
def fit(im):
    r = lm.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(im, cv2.COLOR_BGR2RGB)))
    if not r.face_landmarks: return None
    return [[p.x, p.y, p.z] for p in r.face_landmarks[0]], np.array(r.facial_transformation_matrixes[0]).tolist(), [b.score for b in r.face_blendshapes[0]]
def work(o):
    src = o['src']
    if src in ('nga', 'aic'): small = img(o['iiif'] + ('/full/843,/0/default.jpg' if src == 'aic' else '/full/!900,900/0/default.jpg'), src)
    elif src == 'com': small = img(commons(o['file'], 960), src)
    else: small = img(o['small'], src)
    if small is None: return dict(id=o['id'], bad='no image')
    h, w = small.shape[:2]; k0 = 900 / max(h, w)
    if k0 < 1: small = cv2.resize(small, None, fx=k0, fy=k0, interpolation=cv2.INTER_AREA); h, w = small.shape[:2]
    with lock: f = detect(small)
    f = [x for x in f if x[3] > .045 * max(h, w)]
    if not f: return dict(id=o['id'], bad='no face')
    f.sort(key=lambda x: -x[3] * x[14]); res = []
    if src in ('com', 'met', 'cma'):
        fh = f[0][3] / h
        if src == 'com': big = next((b for b in (img(commons(o['file'], q), src) for q in ((3840, 1920, 1280) if fh * 1920 * (h / max(w, 1) if h < w else 1) < 330 else (1920, 1280))) if b is not None), None)
        else: big = img(o['big'], src)
        if big is None: return dict(id=o['id'], bad='no big')
        W, H = big.shape[1], big.shape[0]
    else: W, H, big = o['W'], o['H'], None
    for n, x in enumerate(f[:3]):
        s = W / w; fh = x[3] * s
        if fh < 170: continue
        cx, cy = (x[0] + x[2] / 2) * s, (x[1] + x[3] * .47) * s; side = fh * 3.3; x0, y0 = max(0, int(cx - side / 2)), max(0, int(cy - side * .5)); x1, y1 = min(W, int(cx + side / 2)), min(H, int(cy + side * .5))
        if big is not None: c = big[y0:y1, x0:x1]
        else:
            q = min(1, 1000 / max(x1 - x0, y1 - y0)); tw = int((x1 - x0) * q); 
            if src == 'aic': tw = min(tw, 843)
            c = img(f"{o['iiif']}/{x0},{y0},{x1 - x0},{y1 - y0}/{tw},/0/default.jpg", src)
        if c is None or min(c.shape[:2]) < 100: continue
        q = 1000 / max(c.shape[:2])
        if q < 1: c = cv2.resize(c, None, fx=q, fy=q, interpolation=cv2.INTER_AREA)
        with lock: r = fit(c)
        if not r: continue
        id = o['id'] + ('' if n == 0 else 'abc'[n]); cv2.imwrite(f'crops/{id}.jpg', c, [cv2.IMWRITE_JPEG_QUALITY, 88])
        ch, cw = c.shape[:2]; res.append(dict(o, id=id, of=o['id'], score=float(x[14]), px=float(fh), w=cw, h=ch, box=[x0, y0, x1, y1], full=[W, H], lm=[[round(a * cw, 2), round(b * ch, 2), round(z * cw, 2)] for a, b, z in r[0]], mat=r[1], bs=[round(b, 3) for b in r[2]]))
    return res or dict(id=o['id'], bad='small')
if __name__ == '__main__':
    todo = [json.loads(l) for l in open(sys.argv[1])]; lim = int(sys.argv[2]) if len(sys.argv) > 2 else 10**9
    done = set()
    B = os.path.basename(sys.argv[1]).split('.')[0]
    for fn in (f'faces-{B}.jsonl', f'none-{B}.jsonl'):
        if os.path.exists(fn): done |= {(o.get('of') or o['id']) for o in map(json.loads, open(fn))}
    todo = [o for o in todo[:lim] if o['id'] not in done]; t = time.time(); n = good = 0
    with ThreadPoolExecutor(10) as ex, open(f'faces-{B}.jsonl', 'a') as F, open(f'none-{B}.jsonl', 'a') as N:
        def safe(o):
            try: return work(o)
            except Exception as e: return dict(id=o['id'], bad=repr(e)[:100])
        for r in ex.map(safe, todo):
            n += 1
            if isinstance(r, dict): N.write(json.dumps(r) + '\n')
            else:
                good += len(r)
                for x in r: F.write(json.dumps(x, ensure_ascii=False) + '\n')
            if n % 100 == 0: F.flush(); N.flush(); print(n, 'of', len(todo), good, round(time.time() - t), 's', flush=True)
    print('done', n, good)
