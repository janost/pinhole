"""Time zone names to the towns they are named after, from the tz database (public domain). Writes data/towns.json"""
import re, json, sys
Z = '/usr/share/zoneinfo/'; out = {}
def deg(s): return (1 if s[0] == '+' else -1) * (int(s[1:-2]) + int(s[-2:]) / 60 if len(s) in (5, 6) else int(s[1:-4]) + int(s[-4:-2]) / 60 + int(s[-2:]) / 3600)
for line in open(Z + 'zone.tab'):
    if line[0] == '#': continue
    c = line.rstrip('\n').split('\t'); a, b = re.match(r'([+-]\d+)([+-]\d+)', c[1]).groups(); out[c[2]] = [round(deg(a), 1), round(deg(b), 1)]
link = {}
for line in open(Z + 'tzdata.zi'):
    if line.startswith('L '): _, t, a = line.split(); link[a] = t
same = {a: t for a, t in link.items() if a not in out and t in out and '/' in a and not a.startswith('Etc')}
json.dump(dict(at=out, same=same), open(sys.argv[1] + '/data/towns.json', 'w'), separators=(',', ':')); print(len(out), len(same), out['Europe/Stockholm'], same.get('Asia/Calcutta'))
