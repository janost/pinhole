"""Turns the public-domain MIDI of the aria (Mutopia 1794) into js/tune.js: the first twenty bars, which lead back into themselves.
python3 -I notes.py Sheep.mid ../js/tune.js"""
import struct, sys

data = open(sys.argv[1], 'rb').read()
assert data[:4] == b'MThd'
_, tracks, division = struct.unpack('>HHH', data[8:14])
at, voices = 14, []

def number(p):
    v = 0
    while True:
        b = data[p]; p += 1; v = v << 7 | b & 127
        if b < 128: return v, p

for _ in range(tracks):
    size = struct.unpack('>I', data[at + 4:at + 8])[0]; p, end = at + 8, at + 8 + size; at = end
    now, status, down, notes, name = 0, 0, {}, [], ''
    while p < end:
        d, p = number(p); now += d; b = data[p]
        if b == 0xFF:
            kind = data[p + 1]; n, p = number(p + 2)
            if kind == 3: name = data[p:p + n].decode('latin1')
            p += n; continue
        if b in (0xF0, 0xF7): n, p = number(p + 1); p += n; continue
        if b >= 128: status = b; p += 1
        kind = status >> 4
        if kind in (0xC, 0xD): p += 1; continue
        key, level = data[p], data[p + 1]; p += 2
        if kind == 9 and level: down[key] = now
        elif kind in (8, 9) and key in down: s = down.pop(key); notes.append((s / division, key, (now - s) / division))
    if notes: voices.append((name, sorted(notes)))

LONG = 80  # beats
out = []
for name, notes in voices:
    keep = [(round(s, 3), k, round(min(d, LONG - s), 3)) for s, k, d in notes if s < LONG - .01]
    print(name, len(notes), 'kept', len(keep), 'range', min(k for _, k, _ in keep), max(k for _, k, _ in keep), keep[:9], file=sys.stderr)
    out.append(keep)
assert len(out) == 4
with open(sys.argv[2], 'w') as f:
    f.write('// "Schafe können sicher weiden" (Sheep may safely graze), J. S. Bach, BWV 208, the first twenty bars. Made by workshop/notes.py.\n// Each voice is start, key, length, start, key, length, ... in beats and MIDI keys.\n')
    f.write('export const BEATS = 80;\nexport const VOICES = {\n')
    for label, keep in zip(['one', 'two', 'song', 'bass'], out): f.write(f"  {label}: [{','.join(f'{s:g},{k},{d:g}' for s, k, d in keep)}],\n")
    f.write('};\n')
