// Who is staying. A guest is worked out from their key alone, so the same person is always found again.
import { PART } from './puppet.js';
export const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); return (h ^ h >>> 16) >>> 0; };
export const rng = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const hex = s => s.split(' ').map(h => parseInt(h, 16));
const SKIN = hex('f3cfae e9b98f d9a070 c4875a a86b42 8a5232 6b3d26 4e2b1c f6d8c0 e2ab84'), HAIR = hex('1c1412 2b1a12 4a2c18 7a4a24 a8622c c98a3c e2b968 b8431c 8c8884 c9c5bd efece4 3a2a4a');
const CLOTH = hex('efe3c8 dfe6ea f0c9c4 c43d34 2f5f86 d9a02f 3f7a5a 7a4a8c e07a4a 8fb8c4 e8a0a8 27375e b7c98a 8c2f3c f4ecd8 5c8f94'), DEEP = hex('b03028 27466e c98a2a 2f6448 6b2f58 1f2d3c d9d0b8 a84a28 3a7f86 7c1f3a e6c25a 45343c');
export const SPECIAL = ['knight', 'diver', 'sheet', 'bear', 'crown', 'horns', 'moon'];
// left hand: raise, elbow, spread
const HOLD = { none: [.08, .18, .13], teddy: [.45, 1.25, .1], suitcase: [.0, .06, .22], brolly: [.72, 1.45, .12], pillow: [.35, 1.1, .3], fishbowl: [.55, 1.12, -.05], cat: [.5, 1.2, -.12], bottle: [.4, 1.1, .1], book: [.35, 1.1, .1], plant: [.5, 1.12, .0], moon: [.5, 1.2, .1] };
const made = new Map();
export function guest(key) {
  let g = made.get(key); if (g) return g; if (made.size > 6000) made.clear();
  const seed = hash(key), r = rng(seed), pick = a => a[r() * a.length | 0], on = [PART.gown, PART.head, PART.footL, PART.footR, PART.armL, PART.armR, PART.handL, PART.handR];
  g = { key, seed, u: r(), special: null, H: .84 + r() * .30, G: .86 + Math.pow(r(), 1.6) * .62, head: .93 + r() * .16, tilt: (r() - .5) * .16, brisk: .9 + r() * .22, late: r(), snore: r() };
  const skin = pick(SKIN); let hair = pick(HAIR); const old = r() < .3; if (old) hair = pick(HAIR.slice(8, 11)); let A = pick(CLOTH), B = pick(DEEP); while (Math.abs((A >> 16) - (B >> 16)) + Math.abs((A >> 8 & 255) - (B >> 8 & 255)) < 90) B = pick(DEEP);
  let held = r() < .62 ? pick(['teddy', 'pillow', 'bottle', 'book', 'cat', 'fishbowl', 'plant', 'teddy', 'pillow', 'book']) : 'none'; const kid = r() < .13; if (kid) { g.H = .58 + r() * .1; g.G = .9; g.head = 1.12; if (r() < .7) held = 'teddy'; }
  const she = r() < .5; g.she = she; g.kid = kid; g.old = old && !kid; let special = null;
  if (key.startsWith('g:') && r() < .085) special = pick(SPECIAL); g.special = special;
  let sk = skin;
  if (special === 'sheet') { on.length = 0; on.push(PART.sheet, PART.footL, PART.footR); held = 'none'; g.H = 1; g.G = 1; g.head = 1; }
  else if (special === 'bear') { on.push(PART.bear); sk = pick([0x6b4324, 0x4a2c1a, 0x8a6a48, 0xd8d0c0]); g.H = 1.1; g.G = 1.42; g.head = 1.12; hair = sk; held = r() < .5 ? 'teddy' : 'none'; }
  else if (special === 'knight') on.push(PART.knight); else if (special === 'diver') { on.push(PART.diver); g.G = Math.max(g.G, 1.1); }
  else {
    const h = she ? pick(['bun', 'curlers', 'long', 'plaits', 'curlers', 'fringe', 'wild', 'bun']) : pick(['short', 'tufts', 'short', 'wild', 'fringe', 'tufts', 'none']); const cap = !special && r() < (she ? .16 : .48);
    if (cap) { on.push(PART.nightcap); if (h === 'long' || h === 'plaits') on.push(PART[h]); else on.push(PART.tufts); } else if (h !== 'none') on.push(PART[h]);
    if (!she && !kid) { const b = r(); if (b < .2) on.push(PART.beard, PART.tache); else if (b < .42) on.push(PART.tache); else if (b < .52) on.push(PART.sage, PART.tache); }
    if (special === 'crown') on.push(PART.crown); if (special === 'horns') { on.push(PART.horns); if (!she) on.push(PART.sage); } if (special === 'moon') held = 'moon';
    if (r() < .2) on.push(PART.specs); else if (!special && r() < .09) on.push(PART.mask);
  }
  if (special !== 'sheet' && !kid && r() < .4) on.push(PART.robe); if (special !== 'sheet' && r() < .1) on.push(PART.scarf);
  if (held !== 'none') on.push(PART[held]); g.held = held; g.hold = HOLD[held]; g.parts = on; g.col = [sk, hair, A, B];
  // coming in from the street, everybody still has their hat and coat on
  g.coat = [PART.gown, PART.head, PART.footL, PART.footR, PART.armL, PART.armR, PART.handL, PART.handR, PART.coat, pick([PART.bowler, PART.bowler, PART.tophat, PART.scarf, PART.party]), PART.tufts, ...on.filter(p => [PART.beard, PART.tache, PART.sage, PART.specs, PART.long, PART.plaits, PART.fringe].includes(p))];
  g.coatCol = [sk, hair, pick(hex('7c2320 23405c 2f5a48 b87420 4a2f5a 8a5a34')), pick(hex('1d1a20 3a2418 5c1f22 26323c'))]; g.masks = bits(on); made.set(key, g); return g;
}
export const bits = parts => { const m = [0, 0, 0]; for (const p of new Set(parts)) m[p >> 4] += 1 << (p & 15); return m; };
export const HOLDS = HOLD;
// You, as it happens.
export function you() { const g = guest('a:0'); if (g.you) return g; g.you = true; g.u = .378; g.H = .98; g.G = 1; g.head = 1.02; g.held = 'teddy'; g.hold = HOLD.teddy; g.parts = [0, 1, 2, 3, 4, 5, 6, 7, PART.nightcap, PART.tufts, PART.teddy]; g.masks = bits(g.parts); g.col = [0xe9b98f, 0x7a4a24, 0xf4ecd8, 0xc8302a]; g.coat = [0, 1, 2, 3, 4, 5, 6, 7, PART.coat, PART.bowler, PART.tufts, PART.scarf]; g.coatCol = [0xe9b98f, 0x7a4a24, 0xc8302a, 0x2a1c1a]; g.special = null; g.kid = false; return g; }

// Write one guest into an instance buffer. o: x y z in the world, s scale; the rest is pose.
export function put(inst, g, o) {
  const i = inst.push(), d = inst.data, m = o.masks || g.masks, c = o.col || g.col, h = o.hold || g.hold; let [m0, m1, m2] = m; const f = p => { if (p < 16) m0 += 1 << p; else if (p < 32) m1 += 1 << p - 16; else m2 += 1 << p - 32; };
  const asleep = Math.abs(o.lie || 0) > .5; if (asleep && g.held !== 'none' && !o.masks) { const p = PART[g.held]; if (p < 16) m0 -= 1 << p; else if (p < 32) m1 -= 1 << p - 16; else m2 -= 1 << p - 32; }
  const face = g.special !== 'sheet'; if (face) f(o.eyes > .5 ? PART.open : PART.shut); if (o.candle > .01 && face) f(PART.candle);
  d[i] = o.x; d[i + 1] = o.y; d[i + 2] = o.z; d[i + 3] = o.s; d[i + 4] = o.yaw; d[i + 5] = o.lie || 0; d[i + 6] = o.sink || 0; d[i + 7] = o.phase || 0;
  d[i + 8] = o.walk || 0; d[i + 9] = asleep ? 0 : h[0] + (o.armL || 0); d[i + 10] = o.armR ?? (o.candle > .01 ? .5 : .05); d[i + 11] = o.nod || 0; d[i + 12] = o.eyes || 0; d[i + 13] = o.breath || 0; d[i + 14] = o.turn || 0; d[i + 15] = g.H;
  d[i + 16] = g.G; d[i + 17] = g.head; d[i + 18] = g.u; d[i + 19] = o.gain || 0; d[i + 20] = m0; d[i + 21] = m1; d[i + 22] = m2; d[i + 23] = o.plain ? 1 : 0; d[i + 24] = c[0]; d[i + 25] = c[1]; d[i + 26] = c[2]; d[i + 27] = c[3];
  const L = o.lamp; d[i + 28] = L ? L[0] : 0; d[i + 29] = L ? L[1] : 3; d[i + 30] = L ? L[2] : 0; d[i + 31] = L ? L[3] : 0; d[i + 32] = asleep ? .1 : h[1]; d[i + 33] = asleep ? .05 : h[2]; d[i + 34] = face ? o.candle || 0 : 0; d[i + 35] = g.tilt + (o.tilt || 0);
}
