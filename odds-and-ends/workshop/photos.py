# Where the things come from. In four steps, each of which can be stopped and picked up again:
#   photos.py catalogue <dir>   the open access catalogue of the Cleveland Museum of Art, about 42,000 records
#   photos.py choose <dir>      2,700 or so of them that are things and not pictures, spread over all kinds
#   photos.py fetch <dir>       their photographs, four at a time
#   photos.py cut <dir> <model> cuts them out of their backdrop. The model is silueta.onnx, a small U-2-Net
# After that things.py packs them. best.txt, first.txt and skip.txt are lists I made by hand, looking at all of them.
import sys, os, io, json, re, random, time, urllib.request
from collections import Counter
step, D = sys.argv[1:3]; os.makedirs(D, exist_ok=True); API = 'https://openaccess-api.clevelandart.org/api/artworks/'
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0'}), timeout=60).read()

if step == 'catalogue':
    fields = 'id,accession_number,title,creation_date,creation_date_earliest,creation_date_latest,culture,technique,type,department,images,share_license_status'; out = []
    for skip in range(0, 60000, 1000):
        page = json.loads(get(f'{API}?cc0=1&has_image=1&limit=1000&skip={skip}&fields={fields}'))['data']; out += page; time.sleep(.3)
        if not page: break
    json.dump(out, open(D + '/all.json', 'w')); print(len(out))

if step == 'choose':
    want = {'Ceramic': 380, 'Sculpture': 285, 'Metalwork': 285, 'Jewelry': 245, 'Arms and Armor': 177, 'Furniture and woodwork': 75, 'Coins': 89, 'Funerary Equipment': 116, 'Silver': 116, 'Miscellaneous': 102, 'Glass': 136, 'Jade': 102, 'Lacquer': 62, 'Enamel': 55, 'Ivory': 62,
            'Spindle Whorl': 28, 'Vessels': 48, 'Basketry': 34, 'Wood': 34, 'Tools and Equipment': 34, 'Stone': 34, 'Musical Instrument': 41, 'Mask': 34, 'Lamp': 21, 'Amulets': 28, 'Glyptic': 14, 'Cosmetic Objects': 17, 'Leather': 7, 'Scarabs': 11, 'Netsuke': 7, 'Seals': 9, 'Timepiece': 11, 'Container': 7, 'Portrait Miniature': 17, 'Garment': 28}
    random.seed(4); kinds = {}; out = []
    for x in json.load(open(D + '/all.json')):
        w = (x.get('images') or {}).get('web') or {}
        if x['type'] in want and w.get('url') and x['share_license_status'] == 'CC0' and x.get('creation_date') and .42 < float(w['width'] or 0) / float(w['height'] or 1) < 2.4: kinds.setdefault(x['type'], []).append(x)
    for kind, n in want.items():
        same = Counter(); k = 0; l = kinds.get(kind, []); random.shuffle(l)
        for x in l: # not too many with the same name, or it would be mostly saucers
            name = re.sub(r'\W+', ' ', x['title'].lower())[:28]
            if same[name] < (14 if kind in ('Coins', 'Spindle Whorl') else 5) and k < n: same[name] += 1; k += 1; out.append(x)
    json.dump(out, open(D + '/chosen.json', 'w')); print(len(out))

if step == 'fetch':
    from concurrent.futures import ThreadPoolExecutor
    from PIL import Image
    os.makedirs(D + '/photos', exist_ok=True)
    def one(x):
        p = f"{D}/photos/{x['id']}.jpg"
        if not os.path.exists(p): im = Image.open(io.BytesIO(get(x['images']['web']['url']))).convert('RGB'); im.thumbnail((640, 640), Image.LANCZOS); im.save(p, quality=92)
    with ThreadPoolExecutor(4) as pool: list(pool.map(one, json.load(open(D + '/chosen.json'))))

if step == 'cut':
    import numpy as np, cv2, onnxruntime
    os.makedirs(D + '/cut', exist_ok=True); net = onnxruntime.InferenceSession(sys.argv[3], providers=['CPUExecutionProvider']); name = net.get_inputs()[0].name
    for f in sorted(os.listdir(D + '/photos')):
        out = f'{D}/cut/{f[:-4]}.png'
        if os.path.exists(out): continue
        im = cv2.imread(f'{D}/photos/{f}'); h, w = im.shape[:2]; x = cv2.resize(im, (320, 320), interpolation=cv2.INTER_AREA)[:, :, ::-1].astype(np.float32); x = (x / max(1, x.max()) - [.485, .456, .406]) / [.229, .224, .225]
        m = net.run(None, {name: x.astype(np.float32).transpose(2, 0, 1)[None]})[0][0, 0]; m = (m - m.min()) / (m.max() - m.min() + 1e-6)
        # The mask is only 320 px wide. A guided filter pulls its edge to the edge of the thing itself.
        g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255; m = cv2.resize(m.astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC); blur = lambda a: cv2.blur(a, (7, 7))
        mg, mm = blur(g), blur(m); a = (blur(g * m) - mg * mm) / (blur(g * g) - mg * mg + 2e-4); b = mm - a * mg; m = np.clip((np.clip(blur(a) * g + blur(b), 0, 1) - .35) / .4, 0, 1)
        cv2.imwrite(out, np.dstack([im, (m * 255).astype(np.uint8)]))
