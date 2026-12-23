// Worker: works out the raw sounds (48 kHz) while the first stones are still on their way up.
const R = 48000, rnd = (a = 1, b = 0) => b + Math.random() * (a - b), TAU = Math.PI * 2;
// the room: a long tail that loses its top first, and the quick flutter a dome gives back
const ir = [0, 1].map(ch => { const d = new Float32Array(R * 4.6); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / R, k = .05 + .75 * Math.exp(-t * 1.9); l += k * ((Math.random() * 2 - 1) - l); d[i] = l * Math.exp(-t * 1.35) * Math.min(1, t * 60); } for (let e = 1; e < 9; e++) d[Math.round((e * .031 + ch * .0023) * R)] += .7 * .72 ** e; return d; });
// sixteen little knocks of stone on stone
const ticks = Array.from({ length: 16 }, () => { const f = rnd(4300, 1700), d = new Float32Array(R * .09), m = [1, 2.31, 3.87, 5.6].map((q, i) => [f * q * rnd(1.05, .95), rnd(1, .4) / (1 + i), rnd(150, 60) * (1 + i * .7), rnd(6)]).filter(q => q[0] < 18000); for (let i = 0; i < d.length; i++) { const t = i / R; let v = (Math.random() * 2 - 1) * Math.exp(-t * 1500) * .8; for (const [w, a, k, p] of m) v += a * Math.exp(-t * k) * Math.sin(TAU * w * t + p); d[i] = v * .4; } return d; });
// what a few thousand of them sound like together
const L = R * 3, many = [new Float32Array(L), new Float32Array(L)];
for (let k = 0; k < 5200; k++) { const s = ticks[k % 16], o = Math.random() * L | 0, g = rnd() ** 3 * .5, p = rnd(), step = rnd(1.5, .7), n = Math.floor(s.length / step); for (let i = 0; i < n; i++) { const v = s[i * step | 0] * g, j = (o + i) % L; many[0][j] += v * (1 - p); many[1][j] += v * p; } }
const hiss = new Float32Array(R * 2).map(() => Math.random() * 2 - 1);
// a struck bar of glass, at 440
const tone = new Float32Array(R * 4).map((_, i) => { const t = i / R, w = TAU * 440 * t; return Math.min(1, t * 400) * (.7 * Math.exp(-t * 1.5) * Math.sin(w) + .22 * Math.exp(-t * 3.2) * Math.sin(w * 2.756) + .1 * Math.exp(-t * 7) * Math.sin(w * 5.404) + .16 * Math.exp(-t * 1.1) * Math.sin(w * 1.003)); });
postMessage({ ir, many, hiss: [hiss], tone: [tone], ticks });
