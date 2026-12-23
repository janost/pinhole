// The ground: a crumpled sheet that repeats every 96 metres, and everything that moves under it. The same height is worked out here and in the shaders.
import { TAU, floor, round, sin, cos, exp, hypot, abs, clamp, mod } from './gl.js';
import { P } from './shaders.js';
const N = 512, S = N / P;

export async function sheet(G) {
  const file = await (await fetch('land.bin')).arrayBuffer(), [lo, hi] = new Float32Array(file, 0, 2), b = new Uint8Array(file, 8), H = new Float32Array(N * N), D = new Float32Array(N * N * 4), lit = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) H[i] = lo + (hi - lo) * (b[i * 4] * 256 + b[i * 4 + 1]) / 65535;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, at = (a, c) => H[((y + c) & 511) * N + ((x + a) & 511)]; D[i * 4] = H[i]; D[i * 4 + 1] = (at(1, 0) - at(-1, 0)) * S / 2; D[i * 4 + 2] = (at(0, 1) - at(0, -1)) * S / 2; D[i * 4 + 3] = b[i * 4 + 2] / 255; lit[i * 4] = b[i * 4 + 3]; }
  const L = {
    /** How bright it is at a place: 1 in the open sun. */
    light: (x, z) => { const i = (mod(floor(z * S), N) * N + mod(floor(x * S), N)) * 4; return lit[i] / 255 * D[i + 3]; },
    tex: { uLand: G.tex(N, N, 'RGBA16F<', { data: D, repeat: true, mips: true }), uLit: G.tex(N, N, 'RGBA8', { data: lit, repeat: true, mips: true }) },
    lump: [0, 0, 0, 7], rings: [], rip: new Float32Array(24), swell: 0, clock: 0,
    get uniforms() { return { ...L.tex, uLump: L.lump, uRip: L.rip, uSwell: [L.swell, L.clock, 0, 0] }; },
    /** Sends a ring out across the sheet, as when you flick it. */
    flick(x, z, amp = 1.6) { L.rings.push({ x, z, t: 0, amp }); if (L.rings.length > 6) L.rings.shift(); },
    step(dt) { L.clock += dt * 1.1; L.rip.fill(0); L.rings = L.rings.filter(r => (r.t += dt) < 3.4); L.rings.forEach((r, i) => L.rip.set([mod(r.x, P), mod(r.z, P), r.t * 13, r.amp * Math.min(1, r.t * 5) * exp(-r.t * .9) * clamp((3.4 - r.t) * 2)], i * 4)); L.lump[0] = mod(L.lump[0], P); L.lump[1] = mod(L.lump[1], P); },
    /** Height and slope at a place, left in L.h, L.gx and L.gz. */
    at(x, z) {
      let u = x * S - .5, v = z * S - .5; const i = floor(u), j = floor(v); u -= i; v -= j; const a = ((j & 511) * N + (i & 511)) * 4, c = ((j & 511) * N + (i + 1 & 511)) * 4, d = ((j + 1 & 511) * N + (i & 511)) * 4, e = ((j + 1 & 511) * N + (i + 1 & 511)) * 4, wa = (1 - u) * (1 - v), wc = u * (1 - v), wd = (1 - u) * v, we = u * v;
      let h = D[a] * wa + D[c] * wc + D[d] * wd + D[e] * we, gx = D[a + 1] * wa + D[c + 1] * wc + D[d + 1] * wd + D[e + 1] * we, gz = D[a + 2] * wa + D[c + 2] * wc + D[d + 2] * wd + D[e + 2] * we;
      const m = L.lump; if (abs(m[2]) > .01) { let dx = x - m[0], dz = z - m[1]; dx -= P * round(dx / P); dz -= P * round(dz / P); const k = 1 / (m[3] * m[3]), q = (dx * dx + dz * dz) * k; if (q < 9) { const g = m[2] * exp(-q); h += g; gx -= 2 * k * g * dx; gz -= 2 * k * g * dz; } }
      for (let r = 0; r < L.rings.length; r++) { const o = r * 4, w = L.rip[o + 3]; if (abs(w) < .003) continue; let dx = x - L.rip[o], dz = z - L.rip[o + 1]; dx -= P * round(dx / P); dz -= P * round(dz / P); const l = hypot(dx, dz) + 1e-3, s = (l - L.rip[o + 2]) / 2.8; if (abs(s) > 3) continue; const g = w * exp(-s * s), f = -2 * s / 2.8 * g / l; h += g; gx += dx * f; gz += dz * f; }
      if (L.swell > .001) { const k = TAU / P, a1 = k * x + 2 * k * z - L.clock, b1 = -3 * k * x + k * z - L.clock * 1.31; h += L.swell * (sin(a1) + .55 * sin(b1)); gx += L.swell * (cos(a1) * k - 1.65 * cos(b1) * k); gz += L.swell * (2 * cos(a1) * k + .55 * cos(b1) * k); }
      L.h = h; L.gx = gx; L.gz = gz; return h;
    },
    /** Where a ray from the eye meets the sheet, or null. */
    hit(o, d) { let t = 0, last = 0; for (let i = 0; i < 90 && t < 160; i++) { const y = o[1] + d[1] * t - L.at(o[0] + d[0] * t, o[2] + d[2] * t); if (y < .03) { let a = last, b = t; for (let k = 0; k < 8; k++) { const m = (a + b) / 2; o[1] + d[1] * m < L.at(o[0] + d[0] * m, o[2] + d[2] * m) ? b = m : a = m; } return [o[0] + d[0] * b, o[2] + d[2] * b]; } last = t; t += Math.max(.15, y * .45); } return null; },
  };
  return L;
}
