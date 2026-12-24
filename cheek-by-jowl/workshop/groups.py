"""Who is who, for 3 to 12 creatures round a point.

A finite quotient of the group made by a (one step round a P point, order p) and r (half turn, order 2) with a^-1 r of order 3.
Its elements are numbered v * p + k so that a is k + 1. The page then follows a creature through the pattern with one table:
flip[x] = x r. ink[x] is one of 5 colours, different for creatures that touch.

    python3 -I groups.py > ../groups.json
"""
import json, random, sys
random.seed(3)


def closure(gens):
    e = tuple(range(len(gens[0]))); seen = {e: 0}; L = [e]
    for g in L:
        for h in gens:
            x = tuple(h[i] for i in g)          # first g, then h
            if x not in seen: seen[x] = len(L); L.append(x)
        if len(L) > 4000: return None, None
    return L, seen


def order(g):
    e = tuple(range(len(g))); x = g; n = 1
    while x != e: x = tuple(g[i] for i in x); n += 1
    return n


def mul(g, h): return tuple(h[i] for i in g)
def inv(g):
    r = [0] * len(g)
    for i, x in enumerate(g): r[x] = i
    return tuple(r)


def projective(q, square):
    """Moebius maps x -> (ax+b)/(cx+d) over F_q (q prime) as permutations of q + 1 points."""
    sq = {x * x % q for x in range(1, q)}; out = []
    for _ in range(4000):
        a, b, c, d = (random.randrange(q) for _ in range(4)); D = (a * d - b * c) % q
        if D == 0 or (square and D not in sq): continue
        f = []
        for x in range(q + 1):
            n, m = (a, c) if x == q else ((a * x + b) % q, (c * x + d) % q)
            f.append(q if m == 0 else n * pow(m, -1, q) % q)
        out.append(tuple(f))
    return out


def symmetric(n): return [tuple(random.sample(range(n), n)) for _ in range(30000)]


def find(p, pool, low, high):
    twos = [g for g in {*pool} if order(g) == 2][:300]; rest = [g for g in {*pool} if order(g) == p][:300]
    for a in rest:
        for r in twos:
            if order(mul(inv(a), r)) == 3:
                L, ix = closure([a, r])
                if L and low <= len(L) <= high: return a, r, L, ix


def flat(m):
    """p = 6: the plane pattern with shifts counted modulo m."""
    # points of the triangular lattice, w6 = -1/w3: (x, y) -> multiply by w (w^2 = w - 1)
    pts = [(x, y, s) for x in range(m) for y in range(m) for s in range(6)]; W = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)]
    ix = {q: i for i, q in enumerate(pts)}
    # element (shift, turn s); a on the right: s + 1; r on the right: half turn about 1/2 of a lattice step: shift += w^s, turn + 3
    fl = [ix[((x + W[s][0]) % m, (y + W[s][1]) % m, (s + 3) % 6)] for x, y, s in pts]
    return 6, fl


def tables(p):
    if p == 6: return flat(6)
    pool, lo, hi = {3: (symmetric(4), 12, 12), 4: (symmetric(4), 24, 24), 5: (symmetric(5), 60, 60), 7: (projective(7, 1), 168, 168), 8: (projective(7, 0), 336, 336),
        9: (projective(17, 1), 400, 3500), 10: (projective(11, 0), 200, 3500), 11: (projective(11, 1), 660, 660), 12: (projective(11, 0), 1320, 1320)}[p]
    a, r, L, ix = find(p, pool, lo, hi); num = {}; order_ = []
    for g in L:
        if g in num: continue
        for k in range(p): num[g] = len(order_); order_.append(g); g = mul(g, a)
    return p, [num[mul(g, r)] for g in order_]


def inks(p, fl, K=5):
    n = len(fl); rot = lambda x, k: x // p * p + (x % p + k) % p
    N = [{rot(x, 1), rot(x, -1), fl[x], fl[rot(x, -1)], rot(fl[x], 1)} - {x} for x in range(n)]
    for tries in range(200):
        c = [-1] * n; count = [0] * K; todo = set(range(n)); ok = True
        while todo:
            x = max(todo, key=lambda x: (len({c[y] for y in N[x]} - {-1}), random.random())); todo.discard(x)
            free = [k for k in range(K) if all(c[y] != k for y in N[x])]
            if not free: ok = False; break
            k = min(free, key=lambda k: (count[k] + random.random() * 2)); c[x] = k; count[k] += 1
        if ok: return c, count
    raise SystemExit(f'no colouring for {p}')


out = {}
for p in range(3, 13):
    p, fl = tables(p); n = len(fl)
    assert all(fl[fl[x]] == x for x in range(n))
    rot = lambda x, k: x // p * p + (x % p + k) % p
    for x in range(n):                               # (a^-1 r)^3 = 1
        y = x
        for _ in range(3): y = fl[rot(y, -1)]
        assert y == x
    c, count = inks(p, fl); out[p] = dict(flip=fl, ink=c); print(p, n, count, file=sys.stderr)
json.dump(out, sys.stdout, separators=(',', ':'))
