# score.py <folder with soprano.ly alto.ly tenor.ly bass.ly> > score.json
# The choir parts of Handel's Hallelujah (HWV 56) from the public domain edition of the Mutopia Project, piece 459, as plain numbers:
# per part a list of [start in 16ths, length in 16ths, MIDI note, syllable], where an empty syllable goes on with the one before.
import json, re, sys
STEP = dict(c=0, d=2, e=4, f=5, g=7, a=9, b=11); NAMES = 'cdefgab'
FIX = {'Herr der Herrn, der Wel -- ten Gott,': 'King of Kings, and Lord of Lords.'}  # two stray lines of the German text
out = {}
for part, block, base in (('soprano', 'Sop', None), ('alto', 'Alto', None), ('tenor', 'Tenor', None), ('bass', 'Bass', None)):
    src = open(f'{sys.argv[1]}/{part}.ly').read(); src = re.sub(r'%\{.*?%\}', '', src, flags=re.S); src = re.sub(r'%.*', '', src)
    m = re.search(block + r"Notes = \\relative (c'*) \{(.*?)\n\}", src, re.S); octave = 48 + 12 * m[1].count("'"); body = m[2]
    text = re.sub(r'\s+', ' ', re.search(block + r'Lyrics = \\lyricmode \{(.*?)\}', src, re.S)[1])
    for a, b in FIX.items(): text = text.replace(a, b)
    words = [w for w in re.sub(r'__|--', ' ', text).split()]; words = [re.sub(r'[^A-Za-z]', '', w).lower() for w in words]
    body = re.sub(r'\\(autoBeamOff|bar "[^"]*"|clef "?\w+"?|key \w+ \\\w+|time \d+/\d+|fermata)', ' ', body).replace('-', ' ')
    t, last, length, prev, notes, slur, beam, tie = 0, 0, 4, octave, [], False, False, False; n = 0; prevstep = 0; prevoct = octave // 12
    for tok in re.findall(r"R1(?:\*\d+)?|[a-g](?:is|es)?[',]*\d*\.*|r\s?\d*\.*|[\[\]()~|]", re.sub(r'R1\s*\*\s*', 'R1*', body)):
        if tok[0] == 'R': t += 16 * int((tok.split('*') + ['1'])[1]); continue
        if tok in '[]()~|':
            if tok == '(': slur = True
            elif tok == ')': slur = False
            elif tok == '[': beam = True
            elif tok == ']': beam = False
            elif tok == '~': tie = True
            continue
        d = re.search(r'(\d+)(\.*)$', tok.replace(' ', ''));
        if d: length = 16 / int(d[1]) * (2 - .5 ** len(d[2]))
        if tok[0] == 'r': t += length; continue
        name = tok[0]; alt = 1 if 'is' in tok else -1 if 'es' in tok else 0; step = NAMES.index(name); diff = step - prevstep
        o = prevoct + (1 if diff < -3 else -1 if diff > 3 else 0) + tok.count("'") - tok.count(','); prevstep, prevoct = step, o; pitch = o * 12 + STEP[name] + alt
        goes_on = tie or slur or beam; tied = tie and notes and notes[-1][2] == pitch; tie = False
        if tied: notes[-1][1] += length
        else:
            syl = '' if goes_on else (words[n] if n < len(words) else '?'); n += 0 if goes_on else 1; notes.append([t, length, pitch, syl])
        t += length
    print(part, 'bars', t / 16, 'notes', len(notes), 'syllables', n, 'of', len(words), 'range', min(x[2] for x in notes), max(x[2] for x in notes), file=sys.stderr)
    out[part] = [[int(a) if a == int(a) else a, int(b) if b == int(b) else b, c, d] for a, b, c, d in notes]
json.dump(out, sys.stdout, separators=(',', ':'))
