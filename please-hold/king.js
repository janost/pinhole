// King Canute, his chair, his cloak, his crown, and what becomes of the crown.
// He is modelled in code: smooth blobs turned into a mesh once, at load. The cloak is a sheet of cloth and is worked out every frame.
import { V, clamp, smooth, lerp, damp, random } from './gl.js';
import { FRAME, SKY } from './sea.js';

// ───────── modelling ─────────
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z), TAU = Math.PI * 2;
const ball = (x, y, z, r) => (px, py, pz) => len3(px - x, py - y, pz - z) - r;
const egg = (x, y, z, a, b, c) => (px, py, pz) => { const k = len3((px - x) / a, (py - y) / b, (pz - z) / c), g = len3((px - x) / (a * a), (py - y) / (b * b), (pz - z) / (c * c)); return g ? k * (k - 1) / g : -Math.min(a, b, c); };
const limb = (a, b, r1, r2) => { const d = V.sub(b, a), l2 = V.dot(d, d); return (x, y, z) => { const t = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / l2); return len3(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - lerp(r1, r2, t); }; };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
// parts: [distance function, material, how softly it joins what came before]
function blend(parts) {
  return (x, y, z, out) => {
    let d = 1e9, m = 0, near = 1e9;
    for (const [f, mat, k] of parts) { const e = f(x, y, z); if (e < near) { near = e; m = mat; } d = k ? smin(d, e, k) : Math.min(d, e); }
    if (out) out.m = m;
    return d;
  };
}
function skin(field, lo, hi, cell, wrinkle = null) {       // naive surface nets
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell) + 1), [nx, ny, nz] = n, g = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  const f = wrinkle ? (x, y, z, o) => field(x, y, z, o) + wrinkle(x, y, z) : field;
  const Q = 4, far = cell * Q * 1.12;                       // a block nowhere near the surface needs asking only once
  for (let c = 0; c < nz; c += Q) for (let b = 0; b < ny; b += Q) for (let a = 0; a < nx; a += Q) {
    const d = f(lo[0] + (a + Q / 2) * cell, lo[1] + (b + Q / 2) * cell, lo[2] + (c + Q / 2) * cell), skip = Math.abs(d) > far;
    for (let k = c; k < Math.min(nz, c + Q); k++) for (let j = b; j < Math.min(ny, b + Q); j++) for (let i = a; i < Math.min(nx, a + Q); i++) g[at(i, j, k)] = skip ? d : f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  }
  const id = new Int32Array(nx * ny * nz).fill(-1), v = [], idx = [], out = { m: 0 }, s = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let x = 0, y = 0, z = 0, c = 0;
    const o = at(i, j, k), sy = nx, sz = nx * ny; let n = 0;
    s[0] = g[o]; s[1] = g[o + 1]; s[2] = g[o + sy]; s[3] = g[o + sy + 1]; s[4] = g[o + sz]; s[5] = g[o + sz + 1]; s[6] = g[o + sz + sy]; s[7] = g[o + sz + sy + 1];
    for (let q = 0; q < 8; q++) if (s[q] > 0) n++;
    if (n === 0 || n === 8) continue;
    for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) { if (a & b) continue; const p = s[a], q = s[a | b]; if (p > 0 === q > 0) continue; const t = p / (p - q); x += (a & 1) + (b === 1 ? t : 0); y += (a >> 1 & 1) + (b === 2 ? t : 0); z += (a >> 2) + (b === 4 ? t : 0); c++; }
    const X = lo[0] + (i + x / c) * cell, Y = lo[1] + (j + y / c) * cell, Z = lo[2] + (k + z / c) * cell, e = cell * .6;
    f(X, Y, Z, out);
    const N = V.norm([f(X + e, Y, Z) - f(X - e, Y, Z), f(X, Y + e, Z) - f(X, Y - e, Z), f(X, Y, Z + e) - f(X, Y, Z - e)]);
    id[at(i, j, k)] = v.length / 7; v.push(X, Y, Z, ...N, out.m);
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = g[at(i, j, k)] > 0, q = (p, r, s, t, flip) => { if (p < 0 || r < 0 || s < 0 || t < 0) return; flip ? idx.push(p, s, r, r, s, t) : idx.push(p, r, s, r, t, s); };
    if (a !== g[at(i + 1, j, k)] > 0) q(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j - 1, k)], id[at(i, j, k)], a);
    if (a !== g[at(i, j + 1, k)] > 0) q(id[at(i - 1, j, k - 1)], id[at(i - 1, j, k)], id[at(i, j, k - 1)], id[at(i, j, k)], a);
    if (a !== g[at(i, j, k + 1)] > 0) q(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i - 1, j, k)], id[at(i, j, k)], a);
  }
  return { v, idx };
}
function hard() {                                           // things with edges: boards, posts, rings
  const v = [], idx = [];
  const quad = (a, b, c, d, m) => { const n = V.norm(V.cross(V.sub(b, a), V.sub(d, a))), k = v.length / 7; for (const p of [a, b, c, d]) v.push(...p, ...n, m); idx.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  return {
    v, idx, quad,
    box(c, h, m, tilt = 0, bevel = .008) {                   // half sizes h, leaning back about x
      const ct = Math.cos(tilt), st = Math.sin(tilt), P = (x, y, z) => [c[0] + x, c[1] + y * ct - z * st, c[2] + y * st + z * ct];
      for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
        const b = (a + 1) % 3, e = (a + 2) % 3, mk = (p, q) => { const r = [0, 0, 0]; r[a] = s * h[a]; r[b] = p * (h[b] - bevel); r[e] = q * (h[e] - bevel); return P(...r); };
        const q = [mk(-1, -1), mk(1, -1), mk(1, 1), mk(-1, 1)]; quad(...(s > 0 ? q : q.reverse()), m);
        const mb = (p, q) => { const r = [0, 0, 0]; r[a] = s * (h[a] - bevel); r[b] = p * h[b]; r[e] = q * (h[e] - bevel); return P(...r); };
        for (const t of [1, -1]) { const w = [mk(t, -1), mk(t, 1), mb(t, 1), mb(t, -1)]; quad(...(s * t > 0 ? w.reverse() : w), m); }
      }
    },
    turn(cx, y0, cz, prof, m, seg = 14) {                    // a turned post: prof = [[height, radius], ...]
      const k = v.length / 7;
      prof.forEach(([y, r], i) => { const [ya, ra] = prof[Math.max(0, i - 1)], [yb, rb] = prof[Math.min(prof.length - 1, i + 1)]; const l = Math.hypot(yb - ya, rb - ra) || 1; for (let j = 0; j <= seg; j++) { const a = j / seg * TAU; v.push(cx + Math.cos(a) * r, y0 + y, cz + Math.sin(a) * r, Math.cos(a) * (yb - ya) / l, -(rb - ra) / l, Math.sin(a) * (yb - ya) / l, m); } });
      for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < seg; j++) { const a = k + i * (seg + 1) + j, b = a + seg + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    },
  };
}
// materials: 0 wood, 1 tunic, 2 skin, 3 hair, 4 gold, 5 fur, 6 leather, 7 eyes, 8 starfish, 9 crab, 10 jewel
const chair = () => {
  const B = hard(), post = [[0, .030], [.02, .036], [.10, .036], [.12, .044], [.14, .036], [.40, .032], [.42, .042], [.44, .032]];
  for (const x of [-.36, .36]) {
    B.turn(x, 0, -.30, [...post, [.70, .030], [.72, .046], [.76, .046], [.78, .02], [.785, 0]], 0);
    B.turn(x, 0, .26, [...post, [.72, .032], [.74, .044], [.76, .032], [1.02, .030], [1.04, .046], [1.07, .052], [1.10, .046], [1.12, .024], [1.15, .040], [1.19, .044], [1.23, .022], [1.24, 0]], 0);
    B.box([x, .70, -.02], [.034, .018, .32], 0); B.box([x, .20, -.02], [.014, .02, .27], 0); B.box([x, .46, -.02], [.016, .03, .27], 0);
    for (let k = 0; k < 4; k++) B.turn(x, .49, -.20 + k * .12, [[0, .012], [.05, .02], [.10, .011], [.15, .02], [.20, .012]], 0, 8);
  }
  B.box([0, .47, -.02], [.36, .022, .30], 0); B.box([0, .20, -.30], [.35, .02, .014], 0); B.box([0, .20, .26], [.35, .02, .014], 0); B.box([0, .43, -.31], [.35, .03, .012], 0);
  for (let k = 0; k < 5; k++) B.box([-.264 + k * .132, .72, .265], [.062, .22, .011], 0);
  B.box([0, .95, .265], [.35, .035, .02], 0); B.box([0, .985, .265], [.30, .02, .017], 0); B.box([0, .53, .265], [.35, .025, .016], 0);
  B.box([0, .055, -.52], [.24, .022, .13], 0); for (const x of [-.2, .2]) B.box([x, .02, -.52], [.02, .02, .11], 0);
  return B;
};
const torso = () => {
  const f = blend([[egg(0, .60, -.03, .235, .16, .22), 1, 0], [egg(0, .82, .03, .200, .26, .155), 1, .12], [egg(0, 1.01, .04, .215, .13, .125), 1, .10], [limb([-.19, 1.055, .03], [.19, 1.055, .03], .072, .072), 1, .07], [limb([0, 1.08, .02], [0, 1.20, .0], .062, .056), 2, .03],
    [limb([-.12, .60, -.12], [-.15, .57, -.46], .115, .090), 1, .08], [limb([.12, .60, -.12], [.15, .57, -.46], .115, .090), 1, .08], [limb([-.15, .56, -.47], [-.14, .20, -.50], .092, .085), 1, .06], [limb([.15, .56, -.47], [.14, .20, -.50], .092, .085), 1, .06],
    [limb([-.14, .20, -.50], [-.14, .13, -.50], .055, .045), 6, 0], [limb([.14, .20, -.50], [.14, .13, -.50], .055, .045), 6, 0], [limb([-.14, .115, -.50], [-.155, .10, -.63], .045, .036), 6, .03], [limb([.14, .115, -.50], [.155, .10, -.63], .045, .036), 6, .03],
    [limb([-.20, 1.05, .02], [-.29, .82, -.02], .068, .062), 1, .05], [limb([-.29, .82, -.02], [-.33, .765, -.24], .064, .070), 1, .03], [limb([-.33, .765, -.24], [-.335, .755, -.30], .036, .034), 2, 0], [egg(-.335, .748, -.345, .038, .024, .055), 2, .02]]);
  return skin(f, [-.46, .02, -.72], [.40, 1.26, .30], .017, (x, y, z) => .0045 * Math.sin(x * 46 + Math.sin(y * 11) * 2.4) * smooth(.50, .22, Math.abs(y - .33)) * (z < -.30 ? 1 : 0) + .003 * Math.sin(y * 60 + x * 14 + z * 22));
};
const collar = () => skin(blend([[limb([-.17, 1.115, .055], [0, 1.135, .105], .052, .056), 5, 0], [limb([.17, 1.115, .055], [0, 1.135, .105], .052, .056), 5, .04], [limb([-.17, 1.115, .055], [-.13, 1.08, -.09], .052, .048), 5, .05], [limb([.17, 1.115, .055], [.13, 1.08, -.09], .052, .048), 5, .05], [limb([-.13, 1.08, -.09], [-.05, .90, -.15], .048, .036), 5, .05], [limb([.13, 1.08, -.09], [.05, .90, -.15], .048, .036), 5, .05]]), [-.27, .82, -.24], [.27, 1.24, .20], .011, (x, y, z) => .0035 * Math.sin(x * 210 + y * 90) * Math.sin(y * 190 - z * 80) * Math.sin(z * 170 + x * 60));
const head = () => skin(blend([[egg(0, .115, 0, .076, .102, .092), 2, 0], [egg(0, .06, -.035, .058, .062, .062), 2, .03], [limb([0, .125, -.088], [0, .088, -.112], .010, .015), 2, .012], [limb([-.045, .137, -.074], [.045, .137, -.074], .014, .014), 3, .012],
  [ball(-.030, .118, -.078, .0125), 7, 0], [ball(.030, .118, -.078, .0125), 7, 0],
  [egg(0, .145, .018, .092, .094, .098), 3, .010], [limb([-.076, .13, .012], [-.092, -.03, .030], .034, .024), 3, .03], [limb([.076, .13, .012], [.092, -.03, .030], .034, .024), 3, .03], [limb([-.045, .11, .066], [-.055, -.055, .070], .042, .026), 3, .04], [limb([.045, .11, .066], [.055, -.055, .070], .042, .026), 3, .04], [limb([0, .10, .075], [0, -.07, .078], .044, .026), 3, .04],
  [egg(0, .028, -.066, .054, .052, .042), 3, .02], [limb([-.012, .0, -.072], [-.016, -.105, -.082], .036, .010), 3, .03], [limb([.014, .0, -.072], [.018, -.095, -.082], .036, .010), 3, .03], [limb([-.042, .064, -.082], [0, .072, -.098], .010, .013), 3, .008], [limb([.042, .064, -.082], [0, .072, -.098], .010, .013), 3, .008]]),
  [-.14, -.13, -.15], [.14, .26, .14], .0062, (x, y, z) => y < .19 && (z > .0 || y < .07) ? .0030 * Math.sin(Math.atan2(x, z) * 34 + Math.sin(y * 45) * 1.3) : 0);
const crown = () => {
  const B = hard(), n = 48;
  const ring = (y0, y1, r0, r1) => { for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, p = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r]; B.quad(p(a, r0, y0), p(a, r1, y1), p(b, r1, y1), p(b, r0, y0), 4); B.quad(p(b, r0 - .005, y0), p(b, r1 - .005, y1), p(a, r1 - .005, y1), p(a, r0 - .005, y0), 4); } };
  ring(0, .034, .098, .100); ring(-.003, .004, .102, .102); ring(.030, .037, .1035, .104);
  for (let k = 0; k < 8; k++) {
    const a = k / 8 * TAU + .2, tall = k % 2 ? .040 : .066, w = k % 2 ? .012 : .020, p = (s, y, o = 0) => { const t = a + s / .10, r = .100 + y * .16 + o; return [Math.cos(t) * r, .034 + y, Math.sin(t) * r]; };
    for (const o of [.001, -.004]) { const q = [p(-w * .6, 0, o), p(-w * .45, tall * .45, o), p(w * .45, tall * .45, o), p(w * .6, 0, o)], r = [p(-w * .45, tall * .45, o), p(-w, tall * .72, o), p(0, tall, o), p(w * .45, tall * .45, o)], s = [p(w * .45, tall * .45, o), p(0, tall, o), p(w, tall * .72, o), p(w * .45, tall * .45, o)]; for (const z of [q, r, s]) B.quad(...(o > 0 ? z : z.reverse()), 4); }
    const c = p(0, tall + .002); B.turn(c[0], c[1] - .006, c[2], [[0, .001], [.003, .006], [.007, .0075], [.011, .006], [.014, 0]], 4, 8);
    const j = [Math.cos(a) * .104, .017, Math.sin(a) * .104]; B.turn(j[0], j[1] - .008, j[2], [[0, 0], [.003, .006], [.008, .008], [.013, .006], [.016, 0]], k % 2 ? 10 : 4, 8);
  }
  return B;
};
const starfish = () => skin(blend([[egg(0, 0, 0, .042, .022, .042), 8, 0], ...[0, 1, 2, 3, 4].map(k => { const a = k / 5 * TAU + .3, r = .118; return [limb([Math.cos(a) * .02, .002, Math.sin(a) * .02], [Math.cos(a) * r, -.030 - .012 * (k % 2), Math.sin(a) * r], .024, .010), 8, .025]; })]), [-.14, -.07, -.14], [.14, .05, .14], .0065, (x, y, z) => -.0022 * Math.max(0, Math.sin(x * 190) * Math.sin(z * 190)));
// The raised arm hangs off the shoulder and points along -z; hand flat, palm out.
const arm = () => skin(blend([[limb([0, 0, .02], [0, -.01, -.29], .074, .066), 1, 0], [limb([0, -.01, -.27], [0, -.03, -.47], .066, .086), 1, .03], [limb([0, 0, -.44], [0, 0, -.555], .032, .027), 2, 0]]), [-.12, -.16, -.62], [.12, .12, .12], .0115, (x, y, z) => .004 * Math.sin(z * 62 + y * 22));
const hand = () => { // origin at the wrist, fingers up +y, palm towards -z
  const p = [[egg(0, .042, 0, .040, .046, .017), 2, 0], [limb([0, -.03, 0], [0, .02, 0], .026, .028), 2, .02]];
  [[-.029, .078, .062, .0088], [-.010, .086, .074, .0092], [.010, .084, .070, .0092], [.028, .076, .054, .0082]].forEach(([x, y, l, r]) => p.push([limb([x, y - .012, 0], [x * 1.12, y + l, -.004], r + .0012, r), 2, .008]));
  p.push([limb([-.030, .020, -.004], [-.066, .068, -.014], .0125, .0092), 2, .014]);
  return skin(blend(p), [-.095, -.07, -.04], [.055, .18, .035], .0048);
};
const crabLegs = () => { const B = hard(); for (let k = 0; k < 8; k++) { const s = k < 4 ? 1 : -1, i = k % 4; const seg = (a, b, r) => { const d = V.norm(V.sub(b, a)), u = V.norm(V.cross(d, [0, 0, 1])), w = V.cross(d, u); for (let j = 0; j < 5; j++) { const p = j / 5 * TAU, q = (j + 1) / 5 * TAU, o = (t, c, e) => V.add(c, V.add(V.mul(u, Math.cos(t) * e), V.mul(w, Math.sin(t) * e))); B.quad(o(p, a, r), o(p, b, r * .6), o(q, b, r * .6), o(q, a, r), 9); } }; const z = (i - 1.5) * .034; seg([s * .07, .02, z], [s * .135, .055, z * 1.5], .008); seg([s * .135, .055, z * 1.5], [s * .172, -.022, z * 1.9], .0065); } for (const s of [1, -1]) B.turn(s * .05, .012, -.115, [[0, 0], [.01, .016], [.028, .02], [.045, .012], [.055, 0]], 9, 8); return B; };

// ───────── light on him ─────────
const manVS = FRAME + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in float aM; layout(location=3) in vec2 aUV;
uniform mat4 uModel; uniform int uMode; uniform float uLegs; out vec3 vP,vN,vL; out float vM; out vec2 vUV;
void main(){
  vec3 q=aP;if(uLegs>0.&&abs(aP.x)>.071){float ph=uT*26.+floor(aP.z*31.)*2.1+step(0.,aP.x)*1.7,k=smoothstep(.07,.17,abs(aP.x));q.y+=max(sin(ph),0.)*.028*k*uLegs;q.x+=cos(ph)*.018*k*uLegs;}
  vec3 p=(uModel*vec4(q,1.)).xyz;vN=mat3(uModel)*aN;vL=aP;vM=aM;vUV=aUV;vP=p;
  if(uMode==1)p.y=2.*sandY(p.z)-p.y;
  gl_Position=uVP*vec4(p,1.);
}`;
const manFS = FRAME + SKY + `
in vec3 vP,vN,vL; in float vM; in vec2 vUV; out vec4 o; uniform int uMode; uniform float uSoak,uUnder; uniform vec3 uGlow;
void main(){
  if(uMode==1&&vP.y<sandY(vP.z))discard;
  vec3 n=normalize(vN),v=normalize(uCam-vP),al=vec3(.2);float gl=0.,rough=30.,sss=0.;int m=int(vM+.5);bool front=gl_FrontFacing!=(uMode==1);
  if(m==11){if(!front)n=-n;}else if(dot(n,v)<-.2)n=-n;
  float g=texture(uNoise,vL.xy*3.+vL.z*2.).r,f=texture(uNoise,vL.xy*23.+vL.zx*17.).r;
  if(m==0){float gr=texture(uNoise,vec2(vL.x*9.+vL.z*7.,vL.y*.9)).r;al=mix(vec3(.13,.075,.040),vec3(.30,.185,.10),gr);gl=.12;
    // the back of the chair is carved: two beasts, knotted
    if(vL.z>.27&&vL.y>.55&&vL.y<.92){vec2 q=vL.xy*vec2(1.,1.)-vec2(0.,.735);float a=sin(q.x*30.+3.*sin(q.y*26.)),b=sin(q.y*34.+3.*sin(q.x*24.+1.6));float k=smoothstep(.30,.05,abs(a*b));al*=.45+.75*k;}}
  else if(m==1){al=vec3(.030,.055,.105)*(.75+.6*f);float hem=smoothstep(.255,.250,vL.y)*step(.16,vL.y)*step(vL.z,-.3);al=mix(al,vec3(.55,.36,.10)*(.6+.6*step(.5,fract(vL.x*40.+floor(vL.y*50.)*.5))),hem);}
  else if(m==2){al=vec3(.52,.32,.23)*(.85+.3*f);sss=.35;gl=.06;}
  else if(m==3){float th=atan(vL.x,vL.z+.01),st=texture(uNoise,vec2(th*1.9+vL.y*.6,vL.y*.55)).r,s2=texture(uNoise,vec2(th*6.1,vL.y*1.3)).r;al=mix(vec3(.12,.080,.045),vec3(.50,.40,.27),smoothstep(.25,.75,st*.6+s2*.4));gl=.18;n=normalize(n+vec3(cos(th),0.,-sin(th))*((s2-.5)*1.6+(st-.5)*1.4));}
  else if(m==4){al=vec3(.78,.50,.16);gl=1.;rough=60.;}
  else if(m==5){float sp=smoothstep(.30,.22,texture(uNoise,vL.xy*.55+vL.z*.35).g);al=mix(vec3(.72,.68,.60),vec3(.05),sp)*(.65+.5*f);sss=.25;}
  else if(m==6){al=vec3(.10,.055,.030);gl=.2;}
  else if(m==7){al=vec3(.02);gl=.6;rough=90.;}
  else if(m==8){al=mix(vec3(.80,.24,.05),vec3(.95,.50,.18),smoothstep(.45,.65,f));gl=.15;sss=.3;}
  else if(m==9){al=vec3(.50,.13,.05)*(.6+.7*f);gl=.4;}
  else if(m==10){al=vec3(.45,.01,.03);gl=1.2;rough=120.;}
  else{ // cloak: madder wool, gold thread, ermine at the edge
    vec2 u=vUV;float ed=min(min(u.x,1.-u.x)*1.7,(1.-u.y)*1.75),weave=.88+.24*texture(uNoise,u*vec2(11.,15.)).r;
    vec2 g2=u*vec2(8.,12.);g2.x+=.5*mod(floor(g2.y),2.);vec2 q=(fract(g2)-.5)*vec2(1.,1.);float r=length(q),an=atan(q.y,q.x),ro=smoothstep(.026,.010,abs(r-.36))*.8+smoothstep(.040,.022,length(vec2(r-.29,(fract(an*2.546)-.5)*.38*r)))+smoothstep(.030,.012,abs(r-.185-.045*cos(an*4.)))+smoothstep(.06,.035,r);
    al=vec3(.36,.012,.018)*weave;
    if(front){al=mix(al,vec3(.60,.36,.10),clamp(ro,0.,1.)*.60*step(.09,ed));gl=.05+.35*clamp(ro,0.,1.)*step(.09,ed);}
    else al=vec3(.22,.014,.020)*weave;
    al=mix(al,vec3(.62,.40,.12),smoothstep(.066,.070,ed)*smoothstep(.086,.082,ed));
    if(ed<.062)al=mix(vec3(.72,.68,.60),vec3(.05),smoothstep(.32,.22,texture(uNoise,u*vec2(.55,.62)+.13).g))*(.75+.4*f);
    sss=.55;
  }
  al*=mix(1.,.55,uSoak*(m==4||m==10||m==8?0.:1.));gl=gl+uSoak*.22;
  float sunUp=(1.-smoothstep(-.02,.05,uSea.x/max(uSea.y+vP.z,1.)-uSun.y))*(1.-uUnder),d=dot(n,uSun);
  vec3 sunC=mix(vec3(2.1,1.35,.72),vec3(1.7,.62,.32),uLight.y)*sunUp;
  vec3 back=mix(vec3(.30,.31,.36),vec3(.26,.20,.30),uLight.y),up=mix(vec3(.24,.31,.42),vec3(.18,.18,.32),uLight.y);
  vec3 amb=back*1.5*(.16+.84*pow(max(dot(n,normalize(vec3(-.55,.45,.70))),0.),1.2))+up*(.42+.58*n.y)+uGlow*max(.12-n.z,0.)*1.1+vec3(.10,.08,.06)*max(-n.y,0.);
  if(uUnder>.5)amb=bodyLight(uSea.x-vP.y)*(1.2+.9*n.y+2.2*texture(uCaustic,vP.xz*.35).r*max(n.y,0.))+vec3(.50,.40,.34)*(.30+.70*max(dot(n,normalize(v+vec3(0.,.5,-.4))),0.));
  float ao=mix(.55,1.,smoothstep(-.1,.5,vP.y));ao*=mix(1.,.6,smoothstep(.30,.0,abs(vP.x))*smoothstep(1.,.5,vP.y)*step(vP.z,.24)*(m==11?0.:1.));
  vec3 c=al*(amb*ao+sunC*(max(d,0.)+sss*max(-d,0.)*.55*(m==11?1.3:1.)));
  vec3 h=normalize(uSun+v);float fr=pow(1.-max(dot(n,v),0.),4.);
  c+=gl*(sunC*pow(max(dot(n,h),0.),rough)*(m==4?1.4:.8)*(m==4?al*1.6:vec3(1.)));
  c+=sunC*fr*max(dot(uSun,-v),0.)*(.10+.5*sss+.06*gl)*(m==4?al*1.4:vec3(1.));c=min(c,vec3(5.));                 // edge light, all round him, because the sun is in front
  c+=uGlow*fr*.35;
  if(m==4){vec3 r=reflect(-v,n);c+=al*mix(min(sky(r,0.),vec3(1.7))*(r.z<0.?mix(1.,.0,min(1.,uSea.x*.1)):.8)+uGlow*step(r.z,0.)*1.4,vec3(.03),step(r.y,-.05))*.9;}
  if(uUnder>.5){float p=length(vP-uCam),k=1./(uSea.x*.55+13.)*uLight.z;vec3 F=exp(-vec3(2.6,1.,.92)*k*p);c=(c*F+bodyLight(uSea.x-vP.y)*.35*(1.-F))*uLight.w;}
  if(uMode==1){o=vec4(c,1.);return;}
  o=vec4(c,length(vP-uCam));
}`;

const NX = 29, NY = 27;
export function king(K) {
  const { gl } = K, prog = K.program('man', manVS, manFS);
  const mk = parts => { const v = [], idx = []; for (const p of parts) { const k = v.length / 7; for (const q of p.v) v.push(q); for (const i of p.idx) idx.push(i + k); } return K.mesh(new Float32Array(v), 7, [[0, 3, 0], [1, 3, 3], [2, 1, 6]], new Uint32Array(idx)); };
  const still = mk([chair(), torso(), collar()]), parts = { head: mk([head()]), crown: mk([crown()]), star: mk([starfish()]), arm: mk([arm()]), hand: mk([hand()]), crab: mk([crabLegs()]) };

  // cloak: a grid of points that remember where they were, and threads between them
  const n = NX * NY, P = new Float32Array(n * 3), Q = new Float32Array(n * 3), out = new Float32Array(n * 9), ci = [], thread = [], pins = new Float32Array(NX * 3);
  for (let i = 0; i < NX; i++) { const s = i / (NX - 1) * 2 - 1, a = s * 1.25, r = 1 + .13 * Math.cos(i * Math.PI / 2); pins.set([Math.sin(a) * .235 * r, 1.135 - .03 * Math.abs(s) ** 3, .02 + Math.cos(a) * .115 * r], i * 3); }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i, [x, y, z] = pins.subarray(i * 3, i * 3 + 3), s = j / (NY - 1), w = 1 + s * 1.5; P.set([x * w, Math.max(.04, y - s * 1.45), z + .12 * Math.min(1, s * 5) + s * .25], k * 3);
    if (i < NX - 1 && j < NY - 1) ci.push(k, k + NX, k + 1, k + 1, k + NX, k + NX + 1);
  }
  Q.set(P);
  const rest = (a, b) => { const [ia, ja, ib, jb] = [a % NX, Math.floor(a / NX), b % NX, Math.floor(b / NX)], s = (ja + jb) / 2 / (NY - 1), wx = .80 / (NX - 1) * (1 + s * 1.25), wy = 1.62 / (NY - 1); return Math.hypot((ia - ib) * wx, (ja - jb) * wy); };
  const link = (a, b, k) => thread.push([a * 3, b * 3, rest(a, b), k]);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const k = j * NX + i; if (i < NX - 1) link(k, k + 1, .5); if (j < NY - 1) link(k, k + NX, .5); if (i < NX - 1 && j < NY - 1) { link(k, k + NX + 1, .25); link(k + 1, k + NX, .25); } if (i < NX - 2) link(k, k + 2, .09); if (j < NY - 2) link(k, k + 2 * NX, .09); }
  const L = thread.length, la = new Uint16Array(thread.map(t => t[0])), lb = new Uint16Array(thread.map(t => t[1])), lr = new Float32Array(thread.map(t => t[2])), lk = new Float32Array(thread.map(t => t[3]));
  const cloth = K.mesh(new Float32Array(n * 9), 9, [[0, 3, 0], [1, 3, 3], [2, 1, 6], [3, 2, 7]], new Uint16Array(ci), null);
  let owed = 0, wt = 0;
  function pull() {
    for (let t = 0; t < L; t++) {
      const i = la[t], j = lb[t], dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], dz = P[j + 2] - P[i + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, r = lr[t], s = lk[t];
      if (s < .1 && d > r * .9) continue;                    // the long threads only stop it folding up
      const q = (d - r) / d * s;
      P[i] += dx * q; P[i + 1] += dy * q; P[i + 2] += dz * q; P[j] -= dx * q; P[j + 1] -= dy * q; P[j + 2] -= dz * q;
    }
    P.set(pins);
    for (let k = NX * 3; k < n * 3; k += 3) {                // keep it off the chair, off him, and off the sand
      const x = P[k], y = P[k + 1], z = P[k + 2], ax = Math.abs(x);
      if (ax < .41 && y < 1.03 && z < .295 && z > -.1) { const over = 1.03 - y, back = .295 - z, side = .41 - ax; if (over < back && over < side) P[k + 1] = 1.03; else if (back < side + .1) P[k + 2] = .295; else P[k] = x < 0 ? -.41 : .41; }
      const bx = x / .23, by = (y - .95) / .26, bz = (z - .04) / .17, d2 = bx * bx + by * by + bz * bz;
      if (d2 < 1) { const d = Math.sqrt(d2) || 1; P[k] = x / d; P[k + 1] = .95 + (y - .95) / d; P[k + 2] = .04 + (z - .04) / d; }
      if (P[k + 1] < .012) { P[k + 1] = .012; Q[k] += (P[k] - Q[k]) * .7; Q[k + 2] += (P[k + 2] - Q[k + 2]) * .7; }
    }
  }
  function sew(S, dt) {
    owed = Math.min(owed + dt, .04); const h = 1 / 75, h2 = h * h, under = S.under ? 1 : 0, soak = S.soak || 0, wind = (S.wind ?? 1) * (1 - soak * .72), F = S.flood || [0, 0, 0];
    while (owed >= h) {
      owed -= h; wt += h;
      const gust = .55 + .45 * Math.sin(wt * .7) + .35 * Math.sin(wt * 1.9 + 1), drag = under ? .966 : .982 + soak * .006, f = wt * 2.6;
      for (let j = 1; j < NY; j++) for (let i = 0; i < NX; i++) {
        const k = (j * NX + i) * 3, x = P[k], y = P[k + 1], z = P[k + 2]; let ax, ay, az;
        if (under) { const s = i / (NX - 1) * 2 - 1, l = j / NY, w = wt * 1.5 - l * 5; ax = s * 2.6 + Math.sin(w * .8 + s * 2) * 1.4 + F[0]; ay = Math.sin(w + s * 1.3) * 3.2 * l + F[1]; az = Math.cos(w * .9 + s * 2.2) * 1.6 * l + F[2]; }
        else {
          const wx = Math.sin(f + y * 3.1 + z * 2) * 1.2 + Math.sin(f * 2.3 + x * 7 - y * 5) * .9, wy = Math.sin(f * 1.4 + x * 5 + z * 4) * 1.1 + .7, wz = Math.sin(f * 1.7 - y * 4 + x * 3) * .9;
          ax = (wx - 1.7) * 2.1 * gust * wind; ay = -9.8 + wy * 2.6 * gust * wind; az = (4.6 * gust + wz * 2) * wind * 1.25;
        }
        const vx = (x - Q[k]) * drag, vy = (y - Q[k + 1]) * drag, vz = (z - Q[k + 2]) * drag;
        Q[k] = x; Q[k + 1] = y; Q[k + 2] = z; P[k] = x + vx + ax * h2; P[k + 1] = y + vy + ay * h2; P[k + 2] = z + vz + az * h2;
      }
      for (let it = 0; it < 6; it++) pull();
    }
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const k = j * NX + i, l = (i ? k - 1 : k) * 3, r = (i < NX - 1 ? k + 1 : k) * 3, u = (j ? k - NX : k) * 3, d = (j < NY - 1 ? k + NX : k) * 3;
      const ax = P[r] - P[l], ay = P[r + 1] - P[l + 1], az = P[r + 2] - P[l + 2], bx = P[d] - P[u], by = P[d + 1] - P[u + 1], bz = P[d + 2] - P[u + 2];
      const x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax, q = Math.sqrt(x * x + y * y + z * z) || 1, o = k * 9;
      out[o] = P[k * 3]; out[o + 1] = P[k * 3 + 1]; out[o + 2] = P[k * 3 + 2]; out[o + 3] = x / q; out[o + 4] = y / q; out[o + 5] = z / q; out[o + 6] = 11; out[o + 7] = i / (NX - 1); out[o + 8] = j / (NY - 1);
    }
    cloth.update(out);
  }

  // rotation from a direction (where -z goes) and a roll, at a place
  const place = (p, dir, roll = 0, s = 1) => { const f = V.norm(V.mul(dir, -1)); let r = V.norm(V.cross(Math.abs(f[1]) > .98 ? [0, 0, 1] : [0, 1, 0], f)), u = V.cross(f, r); const c = Math.cos(roll), d = Math.sin(roll), r2 = V.add(V.mul(r, c), V.mul(u, d)); u = V.add(V.mul(u, c), V.mul(r, -d)); return new Float32Array([...V.mul(r2, s), 0, ...V.mul(u, s), 0, ...V.mul(f, s), 0, ...p, 1]); };
  const I = place([0, 0, 0], [0, 0, -1]);
  function draw(U, S, mode) {
    gl.disable(gl.CULL_FACE);
    const all = { ...U, uMode: mode, uSoak: S.soak || 0, uGlow: S.glow || [0, 0, 0], uLegs: 0 }, part = (m, model, extra) => { K.set(prog, all, { uModel: model }, extra); m.draw(); };
    part(still, I); part(cloth, I);
    const lift = S.lift || 0, shake = (S.shake || 0) * .012, t = S.t, sh = [.205, 1.055, .015];
    const down = [.16, -.52, -.62], upd = [.52 + Math.sin(t * 31) * shake, .50 + Math.sin(t * 27 + 1) * shake + Math.sin(t * 1.3) * .012, -.70], d = V.norm(V.add(V.mix(down, upd, lift), [Math.sin(lift * 3.14) * .25, 0, 0]));
    part(parts.arm, place(sh, d));
    const w = V.add(sh, V.mul(d, .565)), hu = V.norm(V.mix(d, [.10, .97, -.12], lift)), hf = V.norm(V.sub([0, 0, -1], V.mul(hu, V.dot([0, 0, -1], hu)))), hf2 = lift < .5 ? V.norm(V.sub([0, -1, 0], V.mul(hu, V.dot([0, -1, 0], hu)))) : hf, z = V.mul(V.norm(V.mix(hf2, hf, lift)), -1), x = V.norm(V.cross(hu, z));
    part(parts.hand, new Float32Array([...V.mul(x, 1.12), 0, ...V.mul(hu, 1.12), 0, ...V.mul(z, 1.12), 0, ...w, 1]));
    const hd = V.norm([Math.sin(S.turn || 0) * Math.cos(S.nod || 0), Math.sin(S.nod || 0), -Math.cos(S.turn || 0) * Math.cos(S.nod || 0)]), H = place([0, 1.185, .0], hd);
    part(parts.head, H);
    const on = (y, z, s = 1, tilt = 0) => { const m = new Float32Array(H), c = Math.cos(tilt), q = Math.sin(tilt); for (let i = 0; i < 3; i++) { m[12 + i] += H[4 + i] * y + H[8 + i] * z; m[i] = (H[i] * c + H[4 + i] * q) * s; m[4 + i] = (H[4 + i] * c - H[i] * q) * s; m[8 + i] = H[8 + i] * s; } return m; };
    if (S.crown === 'on') part(parts.crown, on(.182, .012, .98, .05));
    else {
      if (S.star) part(parts.star, on(.232, .02, 1.05, -.12));
      if (S.crown) { const c = S.crown; part(parts.crown, place(c.p, c.dir, c.roll || 0)); if (c.legs) part(parts.crab, place(V.add(c.p, [0, -.018, 0]), c.dir), { uLegs: c.legs > .5 ? 1 : 0 }); }
    }
  }
  return { sew, draw, prog };
}
