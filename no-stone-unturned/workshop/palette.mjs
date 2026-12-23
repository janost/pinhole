// Every colour of stone in the yard. kind: 0 glass, 1 gold leaf under glass, 2 silver leaf, 3 marble, 4 mother-of-pearl.
const P = {
  k0: ['#0c0b12'], n0: ['#0a1136'], n1: ['#101f66'], n2: ['#1a34a0'], n3: ['#2a58d0'], n4: ['#4f8fe8'], n5: ['#a3cbf4'],
  t0: ['#06303a'], t1: ['#0a5564'], t2: ['#0f8b90'], t3: ['#3cc0b2'], t4: ['#a4e6d2'],
  g0: ['#0a2a15'], g1: ['#145226'], g2: ['#288538'], g3: ['#68b23a'], g4: ['#bcdc5c'],
  r0: ['#3c0512'], r1: ['#820d1e'], r2: ['#c0282a'], r3: ['#e65a34'], o1: ['#f2882a'], y1: ['#f8c43e'], y2: ['#fde790'],
  p0: ['#2a0c40'], p1: ['#571a6c'], p2: ['#903a94'], p3: ['#cc7fb8'], p4: ['#f0c2d6'],
  b0: ['#28140b'], b1: ['#573013'], b2: ['#8e5725'], b3: ['#c28c4c'], b4: ['#e6c190'],
  f0: ['#7c3f2c'], f1: ['#b96f4a'], f2: ['#dd9f74'], f3: ['#f1c69e'], f4: ['#fce8d0'], ol: ['#76763f'],
  c1: ['#e07f68'], c2: ['#efaa8e'],
  s0: ['#2a2d38'], s1: ['#575e6e'], s2: ['#8e95a2'], s3: ['#c5cad0'],
  w0: ['#f5f0e6', 3], w1: ['#ddd3c0', 3], w2: ['#b3a68f', 3],
  au: ['#ffc65a', 1], a2: ['#ffd98c', 1], a3: ['#f0963c', 1], a4: ['#d8b04a', 1], ag: ['#dfe6ee', 2], pl: ['#f6efe8', 4],
};
export const names = Object.keys(P);
export const index = Object.fromEntries(names.map((n, i) => [n, i]));
export const rgb = names.map(n => [1, 3, 5].map(i => parseInt(P[n][0].slice(i, i + 2), 16)));
export const kind = names.map(n => P[n][1] || 0);
