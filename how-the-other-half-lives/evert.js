// The eversion: a smooth map from the unit sphere into space for every moment k = [form, push, twist, unpush].
// It is Thurston's corrugation idea. Each of eight pole-to-pole strips follows a guide curve and wears a
// figure-eight ruffle. The ruffles grow (form), the poles pass through each other (push), each pole turns
// half way round (twist), the belt goes through its own middle (unpush), and the ruffles shrink again.
// I searched for the constants numerically: at no moment is any bit of ground squashed below a quarter of its
// width, or stretched much past four times it, so there is never a crease.
const C = { p1: .12, rc: .913, zb: .536, size: .178, sp: .1, pole: .08, fa: 1.136, fb: .013, hh: 1.1, ww: .913, hc: .402 };
const HP = Math.PI / 2, N = 8;
const f = x => Number.isInteger(x) ? x + '.' : String(x);

export const EVERT = /* glsl */`
uniform vec4 uK;
const float HP = ${HP};
float ss(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
// The northern half: s runs 0..1 from the pole to the equator, ph is the longitude.
vec3 evertN(float s, float ph) {
  float a0 = HP * s, a = HP * (s + ${f(C.p1)} * (s - s * s)), b = HP * s * s, m = s * s * (3. - 2. * s);
  float da = HP * (1. + ${f(C.p1)} * (1. - 2. * s)), db = 2. * HP * s, dm = 6. * s * (1. - s);
  float th = 2. * HP * uK.z, c = cos(th), n = sin(th);
  vec3 S = vec3(sin(a0), 0, cos(a0)), dS = HP * vec3(cos(a0), 0, -sin(a0));
  vec3 A = vec3(${f(C.rc)} * sin(a) * c, ${f(C.rc)} * sin(a) * n, -cos(a));
  vec3 dA = da * vec3(${f(C.rc)} * cos(a) * c, ${f(C.rc)} * cos(a) * n, sin(a));
  vec3 B = vec3(sin(b), -${f(C.zb)} * cos(b) * n, ${f(C.zb)} * cos(b) * c);
  vec3 dB = db * vec3(cos(b), ${f(C.zb)} * sin(b) * n, -${f(C.zb)} * sin(b) * c);
  vec3 M = mix(A, B, m), dM = mix(dA, dB, m) + (B - A) * dm;
  vec3 p = uK.w > 0. ? mix(M, -S, uK.w) : mix(S, M, uK.y);
  vec3 du = normalize(uK.w > 0. ? mix(dM, -dS, uK.w) : mix(dS, dM, uK.y));
  vec3 h = normalize(cross(du, mix(vec3(-n, c, 0), vec3(0, c, n), m))), w = cross(h, du);
  float x = max(0., s - ${f(C.pole)}) / ${f(1 - C.pole)};
  float ff = uK.x * ss(s * ${f(C.fa)} - ${f(C.fb)}), sz = ff * ${f(C.size)} * (1. - (1. - x) * (1. - x)) * pow(max(x, 1e-6), ${f(C.sp)});
  float v = fract(ph * ${f(N)} / (4. * HP)), e = 1. - cos(8. * HP * v);
  if (v > .25 && v < .75) e = 4. - e;
  float hg = (mix(2. - 2. * cos(4. * HP * v), .6 * e, ff * (2. - ff)) - ${f(C.hc * 1.2)}) * ${f(C.hh)};
  p += sz * (w * sin(8. * HP * v) * ${f(C.ww)} + h * hg);
  float cp = cos(ph), sp = sin(ph);
  return vec3(p.x * cp - p.y * sp, p.x * sp + p.y * cp, p.z);
}
vec3 evert(vec3 q) {
  float r = length(q.xy), f = q.z < 0. ? -1. : 1.;
  vec3 p = evertN(atan(r, abs(q.z)) / HP, r < 1e-7 ? 0. : atan(f * q.y, q.x));
  return vec3(p.x, f * p.y, f * p.z);
}
// Where a point of the old sphere is now, with the direction that used to be outwards and how far the ground is stretched.
vec3 ground(vec3 q, out vec3 nor, out float stretch) {
  vec3 t = normalize(abs(q.z) < .9 ? cross(vec3(0, 0, 1), q) : cross(vec3(0, 1, 0), q)), u = cross(q, t);
  const float E = 3e-3;
  vec3 p = evert(q);
  vec3 dt = evert(normalize(q + E * t)) - evert(normalize(q - E * t)), du = evert(normalize(q + E * u)) - evert(normalize(q - E * u));
  vec3 c = cross(dt, du);
  float l = length(c);
  nor = c / l; stretch = l / (4. * E * E);
  return p;
}`;

const ss = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };

// The same map in JavaScript, for the cameras.
export function evert(q, k) {
  const r = Math.hypot(q[0], q[1]), fl = q[2] < 0 ? -1 : 1, s = Math.atan2(r, Math.abs(q[2])) / HP, ph = r < 1e-7 ? 0 : Math.atan2(fl * q[1], q[0]);
  const a0 = HP * s, a = HP * (s + C.p1 * (s - s * s)), b = HP * s * s, m = ss(s), dm = 6 * s * (1 - s), da = HP * (1 + C.p1 * (1 - 2 * s)), db = 2 * HP * s;
  const th = Math.PI * k[2], c = Math.cos(th), n = Math.sin(th), { sin, cos } = Math;
  const S = [sin(a0), 0, cos(a0)], dS = [HP * cos(a0), 0, -HP * sin(a0)];
  const A = [C.rc * sin(a) * c, C.rc * sin(a) * n, -cos(a)], dA = [C.rc * cos(a) * c, C.rc * cos(a) * n, sin(a)].map(x => x * da);
  const B = [sin(b), -C.zb * cos(b) * n, C.zb * cos(b) * c], dB = [cos(b), C.zb * sin(b) * n, -C.zb * sin(b) * c].map(x => x * db);
  const M = A.map((x, i) => mix(x, B[i], m)), dM = dA.map((x, i) => mix(x, dB[i], m) + (B[i] - A[i]) * dm);
  const p = M.map((x, i) => k[3] > 0 ? mix(x, -S[i], k[3]) : mix(S[i], x, k[1]));
  const du = norm(dM.map((x, i) => k[3] > 0 ? mix(x, -dS[i], k[3]) : mix(dS[i], x, k[1])));
  const h = norm(cross(du, [mix(-n, 0, m), c, mix(0, n, m)])), w = cross(h, du);
  const x = Math.max(0, s - C.pole) / (1 - C.pole), ff = k[0] * ss(s * C.fa - C.fb), sz = ff * C.size * (1 - (1 - x) * (1 - x)) * Math.max(x, 1e-6) ** C.sp;
  const v = ((ph * N / (4 * HP)) % 1 + 1) % 1;
  let e = 1 - cos(8 * HP * v);
  if (v > .25 && v < .75) e = 4 - e;
  const hg = (mix(2 - 2 * cos(4 * HP * v), .6 * e, ff * (2 - ff)) - C.hc * 1.2) * C.hh;
  const o = p.map((y, i) => y + sz * (w[i] * sin(8 * HP * v) * C.ww + h[i] * hg)), cp = cos(ph), sp = sin(ph);
  return [o[0] * cp - o[1] * sp, fl * (o[0] * sp + o[1] * cp), fl * o[2]];
}
