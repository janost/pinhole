#!/usr/bin/env python3
"""Sets the whole of Moby-Dick on one sheet.

usage: typeset.py <pg2701.txt> <folder with the variable fonts> <scratch folder> <piece folder>
fonts: Playfair.ttf, Playfair-Italic.ttf, Literata.ttf, FrankRuhlLibre.ttf
needs: fonttools, uharfbuzz, pyphen, freetype-py, numpy, scipy, pillow

Writes book.bin.gz (every glyph of the book in reading order, broken into lines, plus metrics and what each line says about the weather)
and type.png (distance fields of every glyph: red is the light cut, green the black one).
"""
import sys, re, json, gzip, struct, math, os
import numpy as np, uharfbuzz as hb, pyphen, freetype
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from scipy import ndimage as ndi
from PIL import Image
SRC, FONTS, TMP, OUT = sys.argv[1:5]

MEASURE, GUTTER, LEAD = 30, 2.6, 1.24                 # ems
SPACE, STRETCH, SHRINK, INDENT = .235, .13, .06, 1.3
PX, PAD = 88, .1                                      # atlas pixels per em, and the reach of the distance field in ems

# ---- the words ----
t = open(SRC, encoding='utf-8-sig').read().replace('\r', '')
t = t[t.index('  ETYMOLOGY.\n'):t.index('*** END OF')].strip('\n')
t = t.replace('ϰ', 'κ').replace('\u200f', '').replace('\u200e', '').replace('חו', 'וח')   # set by eye, so in the order it is seen
VERSE = ['Arched over', 'While all God', 'And lift me', 'With endless', 'Which none', 'Oh, I was plunging', 'When I could', 'He bowed', 'No more the whale', 'As on a radiant', 'Awful, yet', 'The face of my',
         'That terrible', 'I give the', 'His all', 'Farewell and adieu to you, ladies', 'Our captain’s', 'A spy-glass', 'A viewing', 'That blew', 'Oh, your tubs', 'And by your', 'And we’ll', 'Hand, boys, over', 'So, be cheery', 'While the bold',
         'And a joker', 'A’ flourishin', 'Such a funny', 'That’s his flip', 'When he stirs', 'But he only', 'A tastin']
paras = []
for p in re.split(r'\n\s*\n', t):
    lines = p.split('\n')
    if re.fullmatch(r'\s*(\* ?)+', p): paras.append(('centre', p.strip())); continue
    if any(re.search(r'\S   +\S', l) for l in lines):
        paras += [('table', re.sub(r'  +', ' ', l.strip())) for l in lines]; continue
    s = re.sub(r'\s+', ' ', p).strip()
    if m := re.match(r'(CHAPTER \d+\.) (.*)', s): paras.append(('head', '\x02' + m[1].lower() + '\x02 ' + m[2])); continue
    if s in ('ETYMOLOGY.', 'Epilogue', 'EXTRACTS. (Supplied by a Sub-Sub-Librarian).'): paras.append(('head', s)); continue
    body = lines[0].startswith('  ') and any(v in s for v in VERSE) and paras and any(k == 'head' and 'chapter' in x for k, x in paras)
    if body:
        for v in VERSE: s = s.replace(' ' + v, '\n' + v)
        paras += [('verse', l) for l in s.split('\n')]; paras.append(('gap', '')); continue
    if re.fullmatch(r'[(\[]_[^_]*_?\.?_?[)\]]', s) and len(s) < 90: paras.append(('centre', s)); continue
    paras.append(('para', s))
# the first word of a chapter goes in small capitals
for i in range(1, len(paras)):
    if paras[i - 1][0] == 'head' and paras[i][0] == 'para' and 'chapter' in paras[i - 1][1]:
        paras[i] = ('para', re.sub(r'^([“‘(]*)(\w)([\w’]*)', lambda m: m[1] + m[2] + ('\x02' + m[3] + '\x02' if m[3] else ''), paras[i][1]))
eddy = next(i for i, (k, x) in enumerate(paras) if x.startswith('For an instant, the tranced boat’s crew'))   # from where the ship goes down, the book goes round the plughole
drain, paras = ' '.join(x for _, x in paras[eddy:]), paras[:eddy]
words = len(re.findall(r'[\w’-]+', ' '.join(x for _, x in paras) + drain)); print('words', words, 'paragraphs', len(paras))

# ---- the type ----
cuts = {}
for st, name in ((0, 'Playfair'), (1, 'Playfair-Italic')):
    for w in (300, 400, 900):
        f = f'{TMP}/{name}-{w}.ttf'
        if not os.path.exists(f): instantiateVariableFont(TTFont(f'{FONTS}/{name}.ttf'), dict(opsz=9, wdth=100, wght=w)).save(f)
        cuts[st, w] = f
for w in (300, 900):
    f = f'{TMP}/frank-{w}.ttf'; cuts[2, w] = f
    if not os.path.exists(f): instantiateVariableFont(TTFont(f'{FONTS}/FrankRuhlLibre.ttf'), dict(wght=w)).save(f)
    f = f'{TMP}/greek-{w}.ttf'; cuts[3, w] = f
    if not os.path.exists(f): instantiateVariableFont(TTFont(f'{FONTS}/Literata.ttf'), dict(opsz=9, wght=min(900, max(300, w)))).save(f)
cuts[2, 400], cuts[3, 400] = cuts[2, 300], cuts[3, 300]
faces = {k: (hb.Font(hb.Face(hb.Blob.from_file_path(p))), TTFont(p)) for k, p in cuts.items() if k[1] == 400}
glyphs, index, kern, shaped = [], {}, {}, {}
def shape(text, st, sc):
    """Glyph ids and the natural width of a run in one style."""
    key = text, st, sc
    if key in shaped: return shaped[key]
    ids, width = [], 0
    for run in re.findall(r'[\u0590-\u05ff]+|[\u0370-\u03ff]+|[^\u0370-\u05ff]+', text):
        s = 2 if '\u0590' <= run[0] <= '\u05ff' else 3 if '\u0370' <= run[0] <= '\u03ff' else st
        font, tt = faces[s, 400]; em = tt['head'].unitsPerEm; b = hb.Buffer(); b.add_str(run); b.guess_segment_properties(); b.direction = 'ltr'
        hb.shape(font, b, dict(kern=True, liga=s < 2, onum=True, smcp=sc, calt=False, clig=False, dlig=False)); order = tt.getGlyphOrder(); n = len(b.glyph_infos)
        for i, (g, p) in enumerate(zip(b.glyph_infos, b.glyph_positions)):
            name = order[g.codepoint]; end = b.glyph_infos[i + 1].cluster if i + 1 < n else len(run); chars = run[g.cluster:end]; k = s, name
            if k not in index: index[k] = 8 + len(glyphs); glyphs.append(dict(s=chars, st=s, name=name, adv=tt['hmtx'][name][0] / em))
            gid = index[k]; adv = p.x_advance / em; ids.append(gid); width += adv; d = adv - glyphs[gid - 8]['adv']
            if i + 1 < n and abs(d) > 1e-4: kern[s, name, order[b.glyph_infos[i + 1].codepoint]] = d
    shaped[key] = ids, width; return shaped[key]

dic = pyphen.Pyphen(lang='en_US', left=2, right=3)
HYPHEN = shape('-', 0, False)[0][0]
def atoms(s):
    """Splits a paragraph where a line may end: [runs, whether a space follows]."""
    out, st, sc = [], 0, False
    for word in s.split(' '):
        parts = [p for p in re.split(r'(?<=—)(?=[^—”’)])|(?<=\w-)(?=\w)', word) if p]
        for i, part in enumerate(parts):
            runs = []
            for bit in re.split(r'([_\x02])', part):
                if bit == '_': st ^= 1
                elif bit == '\x02': sc = not sc
                elif bit: runs.append((bit, st, sc))
            out.append([runs, i == len(parts) - 1])
    return out
def sett(runs):
    ids, w = [], 0
    for r in runs: a, b = shape(*r); ids += a; w += b
    return ids, w
def breaks(runs):
    """Ways to hyphenate an atom: [(glyphs before, width, glyphs after, width)]."""
    if len(runs) != 1 or runs[0][2]: return []
    text, st, sc = runs[0]; m = re.fullmatch(r'(\W*)([a-z]{6,})(\W*)', text)
    if not m: return []
    out = []
    for p in dic.positions(m[2]):
        a, aw = shape(m[1] + m[2][:p] + '-', st, sc); b, bw = shape(m[2][p:] + m[3], st, sc); out.append((a, aw, b, bw))
    return out

def paragraph(s, indent, measure=MEASURE):
    """Total-fit line breaking. Returns [(glyph ids with 0 for a space, whether the last one is a hyphen the setter put in)]."""
    A = atoms(s); n = len(A); S = [sett(r) for r, _ in A]; W = [0.]; G = [0]
    for (ids, w), (_, sp) in zip(S, A): W.append(W[-1] + w); G.append(G[-1] + sp)
    # a node is a place where a line starts: (atom, glyphs left over from a split atom, their width)
    best = {(0, -1): (0., None)}; H = {}; order = [(0, -1)]
    def head(k):
        i, j = k
        if j < 0: return i, 0., None
        return i + 1, H[i][j][3], H[i][j][2]
    q = 0; done = None
    while q < len(order):
        k = order[q]; q += 1; cost = best[k][0]; i0, w0, left = head(k); first = k == (0, -1); room = measure - (indent if first else 0)
        i = i0
        while True:
            # the line holds atoms i0..i-1, then breaks after atom i-1, or inside atom i
            lead = 1 if left is not None and i > i0 else 0
            lead = lead if left is None or A[i0 - 1][1] else 0
            nat = w0 + W[i] - W[i0]; gaps = (G[i - 1] - G[i0] if i > i0 else 0) + lead
            if i > i0 or left is not None:
                if i == n:
                    width = nat + gaps * SPACE
                    if width - gaps * SHRINK <= room and (done is None or cost + 1 < done[0]): done = (cost + (1 if width < room * .97 or gaps else 1), k)
                else:
                    slack = room - nat - gaps * SPACE; r = slack / max(gaps * (STRETCH if slack > 0 else SHRINK), 1e-3)
                    if r >= -1.001:
                        c = cost + (1 + 100 * min(abs(r), 9) ** 3) ** 2; nk = (i, -1)
                        if nk not in best: order.append(nk)
                        if nk not in best or c < best[nk][0]: best[nk] = (c, k)
            if i == n: break
            space = (1 if A[i - 1][1] else 0) if i > i0 or left is not None else 0; full = nat + (gaps + space) * SPACE
            if i not in H: H[i] = breaks(A[i][0])
            for j, (_, aw, _, _) in enumerate(H[i]):
                g = gaps + space; slack = room - nat - aw - g * SPACE; r = slack / max(g * (STRETCH if slack > 0 else SHRINK), 1e-3)
                if r < -1.001 or r > 2.2: continue
                c = cost + (1 + 100 * abs(r) ** 3 + 70) ** 2; nk = (i, j)
                if nk not in best: order.append(nk)
                if nk not in best or c < best[nk][0]: best[nk] = (c, k)
            if full - (gaps + space) * SHRINK > room: break
            i += 1
        if q < len(order): order[q:] = sorted(order[q:])
    if done is None: raise SystemExit('no way to set: ' + s[:80])
    path = [(n, -1)]; k = done[1]
    while k is not None: path.append(k); k = best[k][1]
    path.reverse(); lines = []
    for a, b in zip(path, path[1:]):
        i0, _, left = head(a); ids = list(left) if left is not None else []
        if left is not None and i0 <= b[0] and A[i0 - 1][1] and (b[0] > i0 or b[1] >= 0): ids.append(0)
        for i in range(i0, b[0]):
            ids += S[i][0]
            if A[i][1] and (i + 1 < b[0] or b[1] >= 0): ids.append(0)
        if b[1] >= 0: ids += H[b[0]][b[1]][0]
        lines.append((ids, b[1] >= 0))
    return lines

NL, RAGGED, CENTRE, IND, HYPH, RED = 1, 2, 3, 4, 5, 6
lines, heads, texts = [], [], []        # bytes of each line; the line each chapter starts on; the plain words of each line, for the weather
def put(b, s=''): lines.append(bytes(b)); texts.append(s)
prev = None
for kind, s in paras:
    if kind == 'head':
        if lines: put([RAGGED])
        heads.append(len(lines))
        L = paragraph(s, 0, MEASURE - 3)
        for ids, _ in L: put([RED] + ids + [CENTRE])
        put([RAGGED])
    elif kind == 'gap': put([RAGGED])
    elif kind in ('centre',):
        for ids, _ in paragraph(s, 0): put(ids + [CENTRE])
    elif kind in ('table', 'verse'):
        if kind == 'verse' and prev == 'para': put([RAGGED])
        for ids, _ in paragraph(s, INDENT * 2, MEASURE): put([IND, IND] + ids + [RAGGED])
    else:
        flush = prev in ('head', None); L = paragraph(s, 0 if flush else INDENT)
        for i, (ids, hy) in enumerate(L): put(([IND] if i == 0 and not flush else []) + ids + [HYPH if hy else RAGGED if i == len(L) - 1 else NL], s if i == 0 else '')
    prev = kind
drainIds = [g for r, sp in atoms(drain) for g in sett(r)[0] + ([0] if sp else [])]
print('lines', len(lines), 'glyphs', len(glyphs), 'drain', len(drainIds))

sails = next(i for i, h in enumerate([x for k, x in paras if k == 'head']) if 'chapter 23.' in h); shore = heads[sails]

# ---- the distance fields ----
def field(st, name, w, dx):
    tt = TTFont(cuts[st, w]); em = tt['head'].unitsPerEm; face = freetype.Face(cuts[st, w]); K = 6; size = PX * K; face.set_char_size(int(size * 64), 0, 72, 72)
    face.load_glyph(tt.getGlyphID(name), freetype.FT_LOAD_NO_HINTING | freetype.FT_LOAD_NO_BITMAP | freetype.FT_LOAD_RENDER); b = face.glyph.bitmap
    a = np.array(b.buffer, np.uint8).reshape(b.rows, b.pitch)[:, :b.width] if b.rows else np.zeros((0, 0), np.uint8)
    return a, face.glyph.bitmap_left / size + dx, face.glyph.bitmap_top / size, size
tts = {k: TTFont(p) for k, p in cuts.items()}
boxes = []
for g in glyphs:
    two = []
    for w in (300, 900):
        tt = tts[g['st'], w]; adv = tt['hmtx'][g['name']][0] / tt['head'].unitsPerEm; two.append(field(g['st'], g['name'], w, (g['adv'] - adv) / 2))
    x0 = min(f[1] for f in two if f[0].size); x1 = max(f[1] + f[0].shape[1] / f[3] for f in two); y1 = max(f[2] for f in two); y0 = min(f[2] - f[0].shape[0] / f[3] for f in two)
    X0, Y1 = math.floor((x0 - PAD) * PX) / PX, math.ceil((y1 + PAD) * PX) / PX; W, H = math.ceil((x1 + PAD - X0) * PX), math.ceil((Y1 - y0 + PAD) * PX); out = []
    for a, l, tp, size in two:
        K = size // PX; big = np.zeros((H * K, W * K), np.float32); ox, oy = round((l - X0) * size), round((Y1 - tp) * size); big[oy:oy + a.shape[0], ox:ox + a.shape[1]] = a / 255.
        ins = big > .5; d = ndi.distance_transform_edt(ins) - ndi.distance_transform_edt(~ins); d = d.reshape(H, K, W, K).mean((1, 3)) / size; out.append(np.clip(.5 + d / (2 * PAD), 0, 1))
    ink = [f[0].sum() / 255 / f[3] ** 2 for f in two]
    g.update(box=(X0, Y1, W, H), sdf=np.stack(out), x=(x0, x1), ink=ink)
AW, x, y, rowh = 1024, 0, 0, 0
for g in sorted(glyphs, key=lambda g: -g['box'][3]):
    _, _, W, H = g['box']
    if x + W > AW: x = 0; y += rowh; rowh = 0
    g['at'] = (x, y); x += W; rowh = max(rowh, H)
AH = y + rowh; atlas = np.zeros((AH, AW, 3), np.uint8)
for g in glyphs: (x, y), (_, _, W, H) = g['at'], g['box']; atlas[y:y + H, x:x + W, :2] = np.round(g['sdf'].transpose(1, 2, 0) * 255)
Image.fromarray(atlas).save(f'{OUT}/type.png', optimize=True); print('atlas', AW, AH, os.path.getsize(f'{OUT}/type.png'))

# ---- the weather, taken from the words printed on each spot ----
LEX = dict(
    storm='storm storms stormy gale gales typhoon squall squalls tempest tempestuous hurricane wind winds howling howled blast blasts thunder thunders thunderbolt waves wave billows billow surges surge surf foam foaming seething boiling maelstrom vortex breakers heaving heaved tossed tossing rolled rolling pitching raging rage raged furious fury wild wildly tornado lightning lightnings burst crash dashed plunged capsized whirling whirled swamped',
    calm='calm calms serene serenely still stillness peace peaceful quiet quietly tranquil gentle gently mild mildness smooth soft softly dreamy sleep sleeping slumber slumbering repose silent silently sat table bed book learned scholar chapter name named species',
    night='night nights midnight dark darkness black blackness gloom gloomy shadow shadows moon moonlight stars star starlight lantern lanterns lamp lamps candle candles dusk evening eclipse blind grave tomb coffin dead death',
    day='day days daylight sun suns sunlight sunrise noon morning morn dawn bright brightness light clear blue sunny summer white whiteness gold golden breakfast')
kinds = list(LEX); score = {w: kinds.index(k) for k, v in LEX.items() for w in v.split()}; weather = np.zeros((len(lines), 5), np.uint8)   # for each line: words of each kind, and all words
for i, s in enumerate(texts):
    ws = re.findall(r'[a-z]+', s.lower().replace('\x02', '')); span = 1
    while i + span < len(texts) and not texts[i + span] and len(lines[i + span]) > 1 and lines[i + span][0] not in (IND, RED): span += 1
    for j, w in enumerate(ws):
        l = i + int(j / len(ws) * span); weather[l, 4] += 1
        if w in score: weather[l, score[w]] += 1

kerns = [[index[s, a], index[s, b], round(d * 1240)] for (s, a, b), d in kern.items()]
head = dict(measure=MEASURE, gutter=GUTTER, lead=LEAD, indent=INDENT, space=SPACE, shore=shore, px=PX, pad=PAD, total=words, atlas=[AW, AH], lines=len(lines), drain=len(drainIds),
            glyphs=[[g['s'], round(g['adv'], 4), *g['at'], g['box'][2], g['box'][3], round(g['box'][0], 4), round(g['box'][1], 4), round(g['x'][0], 4), round(g['x'][1], 4), *(round(float(v), 4) for v in g['ink']), 2 if g['name'].endswith(('.smcp', '.sc', '.c2sc')) else g['st']] for g in glyphs], kern=kerns)
h = json.dumps(head, ensure_ascii=False, separators=(',', ':')).encode(); body = b''.join(lines); print('letters', sum(b >= 8 for b in body) + sum(b >= 8 for b in drainIds), 'kerns', len(kerns))
raw = struct.pack('<II', len(h), len(body)) + h + body + bytes(drainIds) + weather.tobytes()
with open(f'{OUT}/book.bin.gz', 'wb') as f: f.write(gzip.compress(raw, 9, mtime=0))
print('book', os.path.getsize(f'{OUT}/book.bin.gz'))
