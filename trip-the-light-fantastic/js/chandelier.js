// A chandelier, which is a jellyfish: the tent of beads is the bell, the ring is its rim, the bag underneath is the mouth and the swags are tentacles that have been tied up.
// Nothing in it is simulated bead by bead. The last four seconds of where each one has been are kept in a texture, and a bead halfway down a tentacle goes where the ring was a moment ago.
import { PI, TAU, sin, cos, hash, hypot, floor } from './gl.js';
import { NOISE, TURN, ENV } from './glsl.js';
export const COLS = 256, RATE = 60, ARMS = 12;

export const BODY = `
uniform sampler2D uPast, uTrait; uniform float uHead, uClock; uniform mat4 uVP; uniform int uWho[64];
#define ARMS ${ARMS}.
${TURN}
struct Pose { vec3 p; float sq; vec4 q; float live, flare, lit, loose; };
vec4 trait(int who, int k) { return texelFetch(uTrait, ivec2(k, who), 0); }
Pose pose(int who, float lag) {
  float c = uHead - min(lag, 3.9) * ${RATE}., f = floor(c), t = c - f; int y = who * 3, a = int(f) & ${COLS - 1}, b = (a + 1) & ${COLS - 1}; Pose P;
  vec4 u = mix(texelFetch(uPast, ivec2(a, y), 0), texelFetch(uPast, ivec2(b, y), 0), t), q0 = texelFetch(uPast, ivec2(a, y + 1), 0), q1 = texelFetch(uPast, ivec2(b, y + 1), 0), w = mix(texelFetch(uPast, ivec2(a, y + 2), 0), texelFetch(uPast, ivec2(b, y + 2), 0), t);
  P.p = u.xyz; P.sq = u.w; P.q = normalize(mix(q0, dot(q0, q1) < 0. ? -q1 : q1, t)); P.live = w.x; P.flare = w.y; P.lit = w.z; P.loose = w.w; return P;
}
// Shapes in the chandelier's own frame, as distance from the stem and height over the ring.
vec2 tent(float u, Pose P) {
  float a = u * 1.68; vec2 rest = vec2(.15 + .85 * pow(u, 1.35), 1.5 * pow(1. - u, 1.65)), live = vec2(.15 * (1. - u) + sin(a) * (1.08 - .36 * P.sq * u * u), 1.34 * cos(a) + .14 + .2 * P.sq * (1. - u * 1.4));
  vec2 k = mix(rest, live, P.live); k += P.flare * vec2(.45, .16) * u * u; return k;
}
vec3 arm(float v, float th, Pose P) { float r = .08 + 1.2 * pow(v, .9), y = -.34 - .2 * sin(v * 3.6) + .5 * v * v * v, k = v * v; r *= 1. - .3 * P.sq * v * P.live; y += P.live * (.3 * P.sq - .12) * k + P.flare * .3 * k; r += P.flare * .25 * k; return vec3(cos(th) * r, y, sin(th) * r); }
vec3 bag(float s, float th, Pose P) {
  vec2 rest = vec2(.985 * pow(max(cos(s * 1.5), 0.), .8), -.02 - .92 * pow(sin(s * 1.5708), 1.15)); float w = sin(th * 4. + s * 9. - uClock * 1.3), long_ = 1.35 + .75 * fract(sin(th * 37.) * 43.7); vec2 live = vec2(mix(.66, .13, pow(s, .5)) + s * .13 * w + .5 * P.flare * s * s, -.1 - s * long_ * (1. - .35 * min(P.flare, 1.)) - .12 * P.sq);
  vec2 k = mix(rest, live, P.loose); return vec3(cos(th) * k.x, k.y, sin(th) * k.x);
}
/** Which way a hanging thing hangs: down, or outwards when the whole affair is spinning. */
vec3 hang(float th, Pose P, float k) { float f = min(P.flare * k, 1.35); vec3 up = vec3(0, 1, 0); up = unturn(P.q, up); return normalize(-mix(up, vec3(0, 1, 0), P.live * .75) * cos(f) + vec3(cos(th), 0, sin(th)) * sin(f)); }
/** World position of a bead. part, angle, way along, seed. */
vec3 place(int who, int part, float th, float s, float seed, float size, out vec3 down, out Pose P) {
  float k = trait(who, 0).x; vec3 l; P = pose(who, part == 0 ? s * .07 : part == 1 ? s * .4 : part == 3 ? s * .85 : .06); down = vec3(0, -1, 0);
  if (part == 0) { vec2 t = tent(s, P); l = vec3(cos(th) * t.x, t.y, sin(th) * t.x); }
  else if (part == 1) l = bag(s, th, P);
  else if (part == 2) { vec2 t = tent(1., P); down = hang(th, P, 1.3); l = vec3(cos(th) * t.x, t.y - .03, sin(th) * t.x) + down * s; }
  else if (part == 3) { if (trait(who, 0).y > 8.5) P.loose = 1.; vec2 t = tent(1., P); float reach = 1.5 + 1.6 * fract(seed * 7.31), g = th + (s - .5) * 6.2831853 / ARMS, c = 2. * s - 1.; vec3 e = vec3(cos(g) * 1.24, .22 - .42 * (1. - c * c), sin(g) * 1.24), h = hang(th, P, 1.5); l = vec3(cos(th) * t.x, t.y, sin(th) * t.x) + h * s * reach * (1. - .1 * P.sq); l += vec3(cos(th * 3. + uClock * 1.7 - s * 6.), 0, sin(th * 2. - uClock * 1.4 - s * 5.)) * .07 * s; l = mix(e, l, P.loose); down = h; }
  else if (part == 4) { l = arm(1., th, P) + vec3(cos(seed * 40.), 0, sin(seed * 40.)) * .115 + vec3(0, .04, 0); down = hang(th, P, 1.); l += down * s; }
  else if (part == 5) { float a = s * 2.2; vec2 t = tent(0., P); l = vec3(cos(th) * (.16 + .34 * sin(a)), t.y + .1 + .42 * sin(a * .8 + .25) - s * s * .5, sin(th) * (.16 + .34 * sin(a))); }
  else { vec2 t = tent(0., P); l = s < 0. ? mix(vec3(0, -1.05, 0), vec3(0, -.62 - .1 * P.sq, 0), P.loose) : vec3(0, s * t.y / 1.5, 0); }
  down = turn(P.q, down); return P.p + turn(P.q, l) * k;
}
`;

/** Every bead in one chandelier, at three levels of detail: [part, angle, way along, size], [seed, stretch, tint, 0]. */
function beads(level) {
  const round = [], drops = []; let n = 0; const put = (list, part, th, s, size, stretch = 1, tint = 0) => list.push([part, th, s, size, hash(++n + level * 9999), stretch, tint, 0]);
  const T = [48, 26, 16][level], TB = [30, 15, 7][level], big = [1, 1.75, 2.6][level];
  for (let i = 0; i < T; i++) for (let k = 0; k < TB; k++) { const s = (k + .5) / TB; put(round, 0, i / T * TAU, s, (.014 + .021 * s) * big, .85, s); }
  const B = [40, 20, 12][level], BB = [20, 10, 5][level]; for (let i = 0; i < B; i++) for (let k = 0; k < BB; k++) { const s = (k + .5) / BB; put(round, 1, (i + .5) / B * TAU, s, (.034 - .014 * s) * big, .9, 1 - s); }
  const S = [36, 18, 12][level], SB = [34, 16, 8][level]; for (let i = 0; i < S; i++) { const seed = hash(i + 77); for (let k = 0; k < SB; k++) { n++; round.push([3, i / S * TAU + TAU / 24, (k + .5) / SB, (k === SB - 1 ? .05 : .02 + .012 * (k % 4 === 0)) * big, seed, 1, k / SB, 0]); } }
  const D = [60, 30, 14][level]; for (let i = 0; i < D; i++) put(drops, 2, i / D * TAU, .1 + .05 * (i % 2), (i % 2 ? .1 : .07) * (level ? 1.4 : 1), 2.4, .5);
  for (let i = 0; i < ARMS; i++) for (let k = 0; k < [6, 3, 1][level]; k++) { const th = i / ARMS * TAU; n++; drops.push([4, th, .09, .062 * (level ? 1.5 : 1), (k + .5) / [6, 3, 1][level] * TAU / 40, 2.6, .7, 0]); }
  if (level < 2) for (let i = 0; i < 12; i++) { for (let k = 0; k < 7; k++) put(round, 5, i / 12 * TAU, k / 6, .017 * big, 1, .2); put(drops, 5, i / 12 * TAU, 1.06, .055, 2.3, .4); }
  put(round, 6, 0, -1, .17, 1, .5); if (!level) for (const [y, r] of [[.35, .1], [.75, .075], [1.12, .06]]) put(round, 6, 0, y, r, .8, 0);
  return [round, drops];
}
/** A cut bead: two rings of six and two points. */
function cut(n = 6) { const v = [], ix = []; v.push(0, .86, 0, 0, -.86, 0); for (const [y, t] of [[.32, 0], [-.32, .5]]) for (let i = 0; i < n; i++) { const a = (i + t) / n * TAU; v.push(cos(a), y, sin(a)); } for (let i = 0; i < n; i++) { const a = 2 + i, b = 2 + (i + 1) % n, c = a + n, d = b + n; ix.push(0, a, b, 1, c, d, a, c, b, b, c, d); } return [v, ix]; }
/** A pendant that hangs from the origin, one unit long. */
function pendant() { const v = [], ix = [], P = [[0, .0], [.1, .17], [.45, .2], [.72, .34], [.9, .24], [1, 0]], n = 8; for (const [y, r] of P) for (let i = 0; i < n; i++) { const a = i / n * TAU; v.push(cos(a) * r, -y, sin(a) * r * .62); } for (let k = 0; k < P.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n; ix.push(a, a + n, b, b, a + n, b + n); } return [v, ix]; }
const octa = () => [[1, 0, 0, 0, 1, 0, 0, 0, 1, -1, 0, 0, 0, -1, 0, 0, 0, -1], [0, 1, 2, 2, 1, 3, 3, 1, 5, 5, 1, 0, 2, 4, 0, 3, 4, 2, 5, 4, 3, 0, 4, 5]];

const BEAD_VS = `layout(location=0) in vec3 at; uniform sampler2D uBeads; uniform ivec2 uRange; uniform int uPendant; uniform vec3 uEye; out vec3 vP, vL; out vec4 vTint; flat out vec3 vI; out float vSeed;
${BODY}
mat3 frame(vec3 y, float a) { vec3 h = abs(y.y) > .95 ? vec3(1, 0, 0) : vec3(0, 1, 0), x = normalize(cross(h, y)), z = cross(x, y); return mat3(x * cos(a) + z * sin(a), y, z * cos(a) - x * sin(a)); }
void main() {
  int who = uWho[gl_InstanceID / uRange.y], b = uRange.x + gl_InstanceID % uRange.y; vec4 t = texelFetch(uBeads, ivec2(b % 512 * 2, b / 512), 0), u = texelFetch(uBeads, ivec2(b % 512 * 2 + 1, b / 512), 0); vec3 down; Pose P; vec3 p = place(who, int(t.x), t.y, t.z, u.x, t.w, down, P);
  vec4 T0 = trait(who, 0), A = trait(who, 1), B = trait(who, 2); float size = t.w * T0.x, idle = sin(uClock * (1.3 + u.x * 2.) + u.x * 40.);
  mat3 M = uPendant == 1 ? frame(-down, u.x * 6.28 + idle * .35 + P.flare * 3. * sin(uClock * 5. + u.x * 30.)) : frame(normalize(vec3(sin(u.x * 91.), 1.6, cos(u.x * 57.))), u.x * 6.28 + idle * .5);
  vec3 l = at; if (uPendant == 0) l.y *= u.y; else l *= vec3(1, 1, 1) * u.y * .62; vL = at; vec3 w = M * l; if (uPendant == 0) w = turn(P.q, w); float d = distance(p, uEye); size *= smoothstep(size * 5., size * 22., d); vP = p + w * size; vI = vec3(P.lit, T0.y, A.w); vSeed = u.x; vTint = vec4(mix(A.rgb, B.rgb, u.z), u.z); gl_Position = uVP * vec4(vP, 1);
}`;
const BEAD_FS = `in vec3 vP, vL; in vec4 vTint; flat in vec3 vI; in float vSeed; out vec4 o; uniform vec3 uEye, uFog; uniform float uFire, uBeat, uFar;
${NOISE}${ENV}
vec3 see(vec3 d) { vec3 m = textureLod(uEnv, d, 0.).rgb; return m; }
void main() {
  vec3 V = normalize(uEye - vP), N = cross(dFdx(vP), dFdy(vP)), l = cross(dFdx(vL), dFdy(vL)); N = dot(N, N) > 1e-20 ? normalize(N) : V; l = dot(l, l) > 1e-20 ? normalize(l) : vec3(0, 1, 0); if (dot(N, V) < 0.) N = -N; vec3 f = floor(l * 5. + .5); if (dot(l, vL) < 0.) f = -f; vec3 h = h33(f + floor(vSeed * 977.)), X = normalize(h - .5 + (vL - f * .1) * .22);
  float nv = max(dot(N, V), 0.), F = .05 + .95 * pow(1. - nv, 5.); vec3 hot = uHot * vI.x * (vI.y > 8.5 ? 2.4 : 1.), c = vec3(0);
  for (int k = 0; k < 3; k++) { float ior = 1.55 + float(k - 1) * .035 * uFire; vec3 T = refract(-V, N, 1. / ior); T = reflect(T, normalize(X - T * .35)); T = refract(T, normalize(-T + h.zxy - .5), ior * .8 + .1); vec3 m = see(T); c[k] = m.r * hot[k] * 1.5 + m.g * uGold[k] + m.b * uSky[k] + uDark[k]; }
  vec3 tint = mix(vec3(1), vTint.rgb * 1.15, vI.z * .92); c *= tint; vec3 m = see(reflect(-V, N)); c += (m.r * hot * 1.6 + m.g * uGold + m.b * uSky) * (F + .06);
  c += tint * tint * hot * (.010 + .028 * vI.z * (.4 + h.x)) * (1. + 2. * uBeat * step(.6, h.y)); o = vec4(mix(uFog, min(c, 40.), exp(-distance(vP, uEye) * uFar * .7)), 1);
}`;

/** The metalwork as lathe profiles and a tube. Vertices: [part, angle, a, b], [normal out, normal up, material]. */
function metal() {
  const body = { v: [], ix: [] }, arms = { v: [], ix: [] };
  const lathe = (m, part, P, n, mat) => { const k0 = m.v.length / 7; P.forEach(([r, y, ma], i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; for (let j = 0; j <= n; j++) m.v.push(part, j / n * TAU, r, y, (b[1] - a[1]) / l * (part === 4 || y > -9 ? 1 : 1), -(b[0] - a[0]) / l, ma ?? mat); }); for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < n; j++) { const a = k0 + i * (n + 1) + j, b = a + n + 1; m.ix.push(a, b, a + 1, a + 1, b, b + 1); } };
  lathe(body, 0, [[.0, -.62], [.05, -.6], [.075, -.52], [.05, -.44], [.12, -.38], [.15, -.33], [.12, -.27], [.05, -.22], [.035, -.05], [.07, 0], [.03, .06], [.028, .5], [.06, .56], [.028, .62], [.026, 1.3], [.05, 1.36], [.08, 1.42], [.05, 1.5], [.03, 1.6], [.045, 1.66], [.02, 1.74], [.02, 1.8]], 10, 0);
  lathe(body, 1, [[.13, 1.44], [.17, 1.46], [.15, 1.5], [.16, 1.56], [.21, 1.64], [.225, 1.66], [.2, 1.65], [.14, 1.55]], 24, 0);
  lathe(body, 2, [[-.02, .05], [.015, .06], [.03, .045], [.018, .03], [.02, -.03], [.034, -.045], [.015, -.06], [-.02, -.05], [-.02, .05]], 60, 0);
  const n = 14, s = 6; for (let i = 0; i <= n; i++) for (let j = 0; j <= s; j++) arms.v.push(3, j / s * TAU, i / n, .022 - .008 * i / n, 0, 0, 0); for (let i = 0; i < n; i++) for (let j = 0; j < s; j++) { const a = i * (s + 1) + j, b = a + s + 1; arms.ix.push(a, b, a + 1, a + 1, b, b + 1); }
  lathe(arms, 4, [[.0, -.03], [.03, -.02], [.045, .01], [.12, .045, 1], [.135, .07, 1], [.05, .045, 1], [.035, .07], [.042, .1], [.03, .12], [.0245, .121, 2], [.023, .25, 2], [.022, .4, 2], [.0, .405, 2]], 8, 0); return { body, arms };
}
const METAL_VS = `layout(location=0) in vec4 at; layout(location=1) in vec3 n; uniform int uEach; out vec3 vP, vN; out vec4 vM; flat out vec4 vTint;
${BODY}
void main() {
  int who = uWho[gl_InstanceID / uEach], part = int(at.x); float th = float(gl_InstanceID % uEach) / ARMS * 6.2831853, k = trait(who, 0).x, a = at.y; Pose P = pose(who, part == 2 ? .07 : part > 2 ? .06 : 0.); vec3 l, N = vec3(cos(a) * n.x, n.y, sin(a) * n.x); vec2 top = tent(0., P); float h = 1.;
  if (part == 0) { l = vec3(cos(a) * at.z, at.w > 0. ? at.w * top.y / 1.5 : at.w, sin(a) * at.z); }
  else if (part == 1) { float w = at.w > 1.57 ? .05 * abs(cos(a * 6.)) : 0.; l = vec3(cos(a) * (at.z + w * .5), at.w + w * 1.6 + top.y - 1.5, sin(a) * (at.z + w * .5)); }
  else if (part == 2) { vec2 t = tent(1., P); l = vec3(cos(a) * (t.x + at.z), t.y + at.w * (1. + .25 * abs(cos(a * 12.))), sin(a) * (t.x + at.z)); }
  else if (part == 3) { vec3 c = arm(at.z, th, P), d = normalize(arm(at.z + .02, th, P) - c), s = vec3(-sin(th), 0, cos(th)), u = cross(s, d); N = s * cos(a) + u * sin(a); l = c + N * at.w; h = at.z; }
  else { vec3 c = arm(1., th, P); float lean = P.flare * .35 + P.live * (.18 - .5 * P.sq); vec3 u = normalize(vec3(cos(th) * lean, 1, sin(th) * lean)); l = c + vec3(cos(a) * at.z, 0, sin(a) * at.z) + u * at.w; h = at.w / .4; }
  vP = P.p + turn(P.q, l) * k; vN = turn(P.q, N); vM = vec4(n.z, h, P.lit, part); vTint = trait(who, 1); gl_Position = uVP * vec4(vP, 1);
}`;
const METAL_FS = `in vec3 vP, vN; in vec4 vM; flat in vec4 vTint; out vec4 o; uniform vec3 uEye, uFog; uniform float uFar;
${ENV}
void main() {
  vec3 N = normalize(vN), V = normalize(uEye - vP); if (dot(N, V) < 0.) N = -N; float nv = max(dot(N, V), 0.); vec3 R = reflect(-V, N), hot = uHot * vM.z, g = vec3(1., .69, .3), m = textureLod(uEnv, R, 2.5).rgb, c;
  c = g * (m.r * hot * 2.2 + m.g * uGold * 1.3 + m.b * uSky + uDark + hot * .02 * (.6 + .4 * N.y)) * (.75 + .5 * pow(1. - nv, 3.));
  if (vM.x > 1.5) { float t = vM.y; c = vec3(1., .86, .66) * (uSky * .2 + uGold * .1) + hot * vec3(1., .55, .22) * (.012 + .3 * exp(-(1. - t) * 5.)); } else if (vM.x > .5) c = (m.r * hot * 1.5 + m.g * uGold + m.b * uSky) * (.4 + .6 * pow(1. - nv, 2.)) + hot * .02;
  o = vec4(mix(uFog, c, exp(-distance(vP, uEye) * uFar * .7)), 1); }`;

/** The skin of the bell, which is only there while it is alive. Each kind of lamp has its own. */
const VEIL_VS = `layout(location=0) in vec2 at; out vec3 vP, vN; out vec2 vU; out vec4 vA, vB; flat out vec4 vK; out float vLive;
${BODY}
void main() {
  int who = uWho[gl_InstanceID]; float u = at.y, th = at.x; Pose P = pose(who, u * .07); float k = trait(who, 0).x, rib = 1. + .018 * cos(th * 16.) * u; vec2 a = tent(u, P), b = tent(u + .02, P); a.x = a.x * rib + .012; vec2 d = normalize(b - a);
  vec3 l = vec3(cos(th) * a.x, a.y, sin(th) * a.x), n = vec3(cos(th) * -d.y, d.x, sin(th) * -d.y); vP = P.p + turn(P.q, l) * k; vN = turn(P.q, n); vU = vec2(th, u); vK = trait(who, 0); vA = trait(who, 1); vB = trait(who, 2); vLive = P.live; vA.w = P.lit; gl_Position = uVP * vec4(vP, 1);
}`;
const VEIL_FS = `in vec3 vP, vN; in vec2 vU; in vec4 vA, vB; flat in vec4 vK; in float vLive; out vec4 o; uniform vec3 uEye; uniform float uClock, uFar;
${NOISE}${ENV}
vec3 hue(float h) { return clamp(abs(fract(h + vec3(0., .667, .333)) * 6. - 3.) - 1., 0., 1.); }
/** What each kind wears: light coming through the cloth, and how much of it stops. t runs round the bell from 0 to 1, u from the crown to the rim. */
vec4 cloth(int kind, float t, float u, float seed, vec3 A, vec3 B) {
  float c = uClock, w = max(sin(u * 1.68), .1); vec3 L = vec3(1., .82, .6); vec4 o = vec4(0);
  if (kind == 1) { // leaded glass: scales that grow towards the rim, then a hem of roses
    float n = 18., y = pow(u, 1.25) * 7.5 + .12 * sin(c * .5 + t * 25.13), r = floor(y), f = fract(y), x = t * n + .5 * mod(r, 2.); vec2 q = vec2(fract(x) - .5, f); vec2 id = vec2(mod(floor(x), n), r); float e = length(vec2(q.x, (q.y - .1) * .62)) - .5; if (e > 0.) { id = vec2(mod(floor(x + sign(q.x) * .5) , n) + .5, r + 1.); }
    float lead = smoothstep(.0, .045, abs(e)) * smoothstep(.0, .05, abs(q.x) + step(e, 0.)), h = h21(id + seed * 50.), g = fbm(vec2(t * 60. + h * 9., u * 26.)); vec3 k = mix(A, B, smoothstep(.2, .9, h * .55 + u * .6 + .15 * sin(c * .4 + id.x))); k = mix(k, k.gbr, step(.86, h) * .8);
    if (u > .8) { float x2 = t * 14., i2 = floor(x2); vec2 v = vec2((fract(x2) - .5) * w * .95, (u - .895) * 2.1); float a = atan(v.y, v.x), rr = length(v), pet = .15 + .035 * abs(sin(a * 2.5 + i2)); lead = smoothstep(0., .014, abs(rr - pet)) * smoothstep(0., .012, abs(rr - .055)); k = rr < .055 ? vec3(1., .8, .15) : rr < pet ? mix(B.gbr, vec3(1., .25, .45), .5) * (.7 + .5 * abs(cos(a * 2.5 + i2))) : A * vec3(.3, .7, .35) + vec3(0, .08, .02); }
    o = vec4(k * k * L * (.45 + .9 * g) * lead * 1.5, .5 + .45 * lead); if (lead < .5) o.a = .97; }
  else if (kind == 2) { // Venetian canes, twisted
    float x = t * 14. + u * 3.2 + c * .05, f = fract(x), cane = smoothstep(.5, .1, abs(f - .5)), thread = smoothstep(.10, .03, abs(abs(f - .5) - .32 - .03 * sin(u * 60. + x))); vec3 k = mix(A, B, step(.5, fract(floor(x) * .5))); o = vec4(k * L * (.18 + .9 * cane * cane) + vec3(1., .95, .9) * thread * .8, .55 + .35 * max(cane, thread)); }
  else if (kind == 3) { // peacock
    float y = pow(u, 1.15) * 5.5 - c * .06, r = floor(y), n = 14., x = t * n + .5 * mod(r, 2.); vec2 q = vec2(fract(x) - .5, fract(y) - .45); q.x *= 1.15; float d = length(q * vec2(1., .85) + vec2(0, .04)); d += .015 * sin(atan(q.y, q.x) * 9. + c); vec3 k = d < .12 ? vec3(.03, .02, .22) : d < .21 ? vec3(.02, .75, .8) : d < .31 ? mix(vec3(.75, .36, .06), B, .35) : d < .37 ? vec3(.75, .8, .1) : mix(vec3(.0, .32, .18), A, .4) * (.6 + .5 * sin(q.x * 60. + q.y * 40.)); o = vec4(k * L * 1.15, .9); }
  else if (kind == 4) { // moon jelly
    float a = t * 6.2832, x = abs(fract(t * 4.) - .5) * 1.571 * w * 1.0; vec2 q = vec2(x, (u - .33) * 1.7); float loop_ = abs(length(q * vec2(1., 1.1)) - .27 - .02 * sin(a * 20. + c)); float gon = smoothstep(.085, .02, loop_) * step(-.17, q.y), can = pow(.5 + .5 * cos(t * 32. * 6.2832 + sin(u * 14. + floor(t * 32.)) * .8), 12.) * smoothstep(.45, .8, u); o = vec4(A * (.10 + .2 * u * u) + mix(B, vec3(1., .3, .7), .3) * gon * 1.5 + A * can * .6, .2 + .55 * gon + .1 * can); }
  else if (kind == 5) { // a shade of pleated silk, printed with roses
    float pl = .5 + .5 * cos(t * 6.2832 * 44.), y = u * 5., r = floor(y); vec2 q = vec2(fract(t * 16. + .5 * mod(r, 2.)) - .5, fract(y) - .5); float a = atan(q.y, q.x), d = length(q), ro = smoothstep(.30, .27, d + .03 * sin(a * 5. + d * 22. - c)); float ring = .6 + .4 * sin(d * 42. - a * 2. - c); vec3 k = mix(A * (.7 + .3 * pl), B * ring, ro); k = mix(k, vec3(1., .7, .25), max(smoothstep(.93, .95, u), smoothstep(.12, .1, u))); o = vec4(k * L * (.5 + .5 * pl), .94); }
  else if (kind == 6) { // op art
    float x = t * 16. + .8 * sin(u * 7. - c * .9), y = u * u * 9. - c * .35, k = sin(x * 6.2832) * sin(y * 3.1416), e = smoothstep(-.12, .12, k); vec3 fr = vec3(smoothstep(-.24, .0, k), e, smoothstep(.0, .24, k)); o = vec4(mix(vec3(.012), vec3(1.05), fr) * mix(vec3(1), A, .25), .97); }
  else if (kind == 7) { // bent neon
    float g = 0.; vec3 k = vec3(0); for (int i = 0; i < 4; i++) { float f = float(i), y = u - .2 - f * .2 - .05 * sin(t * 6.2832 * (4. + f * 2.) + c * (1. - f * .5) + f), l = exp(-abs(y) * 70.) * 1.8 + exp(-abs(y) * 11.) * .16; k += mix(A, B, fract(f * .5 + .25 * sin(c * .3))) * l; } float v = exp(-abs(fract(t * 12.) - .5) * w * 60.) * .6; o = vec4(k * 1.6 + B * v, .5); }
  return o;
}
void main() {
  vec3 N = normalize(vN), V = normalize(uEye - vP); if (dot(N, V) < 0.) N = -N; float nv = clamp(dot(N, V), 0., 1.), rim = pow(1. - nv, 2.2), u = vU.y, t = vU.x / 6.2831853; vec3 m = textureLod(uEnv, reflect(-V, N), 1.).rgb, hot = uHot * vA.w; float film = 2.2 / max(.25, nv) + u * 3. + sin(vU.x * 3. + uClock * .6) * .5;
  vec3 irid = .5 + .5 * cos(6.2832 * (film * vec3(1., 1.22, 1.5) * .5 + vec3(0, .33, .67))), sheen = (m.r * hot * .5 + m.g * uGold * .5 + m.b * uSky) * (.1 + rim), c = irid * (rim * .5 + .035) * (hot * .07 + uSky * .8) + sheen; float a = .05 + rim * .3; c += smoothstep(.06, .0, abs(fract(t * 16.) - .5) * .4) * hot * .012 + hot * .05 * smoothstep(.9, 1., u);
  int kind = int(vK.y + .5); float dye = vB.w; if (kind > 0 && dye > .001) { vec4 k = cloth(kind, t, u, vK.z, vA.rgb, vB.rgb); float in_ = (.35 + .75 * smoothstep(.15, .95, u)) * vA.w; k.rgb = k.rgb * in_ * 1.1 + sheen * .8 + irid * rim * .12 * vA.w; c = mix(c, k.rgb, dye); a = mix(a, k.a, dye); }
  o = vec4(c, a) * vLive * smoothstep(0., .06, u) * vK.w * exp(-distance(vP, uEye) * uFar * .6);
}`;

const FLAME_VS = `uniform int uEach; uniform vec3 uEye; out vec2 vQ; out float vLit; flat out vec3 vCol;
${NOISE}${BODY}
void main() {
  int who = uWho[gl_InstanceID / uEach], i = gl_InstanceID % uEach; vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float th = float(i) / ARMS * 6.2831853, k = trait(who, 0).x; Pose P = pose(who, .06), O = pose(who, .14); float lean = P.flare * .35 + P.live * (.18 - .5 * P.sq);
  vec3 u = normalize(vec3(cos(th) * lean, 1, sin(th) * lean)), p = P.p + turn(P.q, arm(1., th, P) + u * .41) * k, back = clamp((O.p - P.p) * 3., -.8, .8), up = normalize(vec3(0, 1, 0) + back), V = normalize(uEye - p), s = normalize(cross(up, V)); float f = .9 + .14 * sin(uClock * 11. + float(i * 7 + who * 3)) + .1 * sin(uClock * 17.3 + float(i));
  vec4 T = trait(who, 0); vLit = clamp(P.lit * ARMS - float((i * 5) % 12), 0., 1.); vQ = q; vLit *= T.y > 8.5 ? 2.5 : 1.; vCol = mix(vec3(1., .5, .16), mix(trait(who, 1).rgb, vec3(1), .25), trait(who, 1).w * .6); p += (s * q.x * .075 + up * (q.y * .15 + .1) * f) * k + V * .02; gl_Position = uVP * vec4(p, 1); }`;
const FLAME_FS = `in vec2 vQ; in float vLit; flat in vec3 vCol; out vec4 o; uniform float uFlame;
void main() { vec2 q = vQ; float y = q.y * .5 + .5, w = .5 * sqrt(max(y, 0.)) * (1. - y) * 1.9 + .001, d = abs(q.x) / w, a = smoothstep(1., .25, d) * smoothstep(0., .1, y) * smoothstep(1., .7, y), halo = exp(-dot(q * vec2(1.3, 1.), q * vec2(1.3, 1.)) * 3.2) * .12; vec3 c = mix(vCol, vec3(1., .9, .66), a) * (a * 26. + halo * 5.); c += vec3(.1, .2, 1.) * smoothstep(.25, .0, y) * a * 4.; o = vec4(c * vLit * uFlame, 0); }`;

export class Chandeliers {
  constructor(G, many) {
    this.G = G; const gl = G.gl, list = [], ranges = []; for (let l = 0; l < 3; l++) { const [r, d] = beads(l); ranges.push([[list.length, r.length], [list.length + r.length, d.length]]); list.push(...r, ...d); } this.ranges = ranges;
    const rows = Math.ceil(list.length / 512), data = new Float32Array(1024 * rows * 4); list.forEach((b, i) => data.set(b, i * 8)); this.table = G.tex(1024, rows, 'RGBA32F', { near: true }, data);
    const mesh = ([v, ix]) => G.mesh(v, [3], ix), M = metal(); this.shapes = [mesh(cut()), mesh(pendant()), mesh(octa())]; this.body = G.mesh(M.body.v, [4, 3], M.body.ix); this.arms = G.mesh(M.arms.v, [4, 3], M.arms.ix);
    this.P = { bead: G.program('bead', BEAD_VS, BEAD_FS), metal: G.program('metal', METAL_VS, METAL_FS), veil: G.program('veil', VEIL_VS, VEIL_FS), flame: G.program('flame', FLAME_VS, FLAME_FS) };
    const v = [], ix = []; for (let j = 0; j <= 18; j++) for (let i = 0; i <= 64; i++) { v.push(i / 64 * TAU, j / 18); if (j && i) { const a = (j - 1) * 65 + i - 1; ix.push(a, a + 65, a + 1, a + 1, a + 65, a + 66); } } this.skin = G.mesh(v, [2], ix);
    this.many = many; this.past = G.tex(COLS, many * 3, 'RGBA32F', { near: true }); this.trait = G.tex(4, many, 'RGBA32F', { near: true }); this.column = new Float32Array(many * 12); this.traits = new Float32Array(many * 16); this.tick = 0;
  }
  /** Writes where everybody is now into the next column. A list of ids that jumped gets its whole past overwritten. */
  record(all, jumped = []) {
    const gl = this.G.gl, C = this.column; all.forEach((c, i) => { C.set([...c.p, c.squeeze, ...c.q, c.live, c.flare, c.lit, c.loose], i * 12); }); this.tick++; gl.bindTexture(gl.TEXTURE_2D, this.past.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, this.tick % COLS, 0, 1, this.many * 3, gl.RGBA, gl.FLOAT, C);
    for (const i of jumped) { const row = new Float32Array(COLS * 12); for (let k = 0; k < COLS; k++) for (let r = 0; r < 3; r++) row.set(C.subarray(i * 12 + r * 4, i * 12 + r * 4 + 4), (r * COLS + k) * 4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, i * 3, COLS, 3, gl.RGBA, gl.FLOAT, row); }
  }
  dress(all) { const gl = this.G.gl; all.forEach((c, i) => this.traits.set([c.scale, c.kind, c.seed, c.fade, ...c.a, c.dye, ...c.b, c.dye, ...c.hook, c.tied], i * 16)); gl.bindTexture(gl.TEXTURE_2D, this.trait.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 4, this.many, gl.RGBA, gl.FLOAT, this.traits); }
  /** The uniforms every program here needs. `between` is how far the picture is from the last tick to the next, 0 to 1. */
  now(between) { return { uPast: this.past, uTrait: this.trait, uHead: (this.tick - 1) % COLS + COLS + between }; }
  /** Draws the solid parts of a list of chandeliers at one level of detail. */
  solid(who, level, ...bags) {
    if (!who.length) return; const { G, P } = this, n = who.length, [round, drops] = this.ranges[level], W = { uWho: who };
    G.use(P.bead, ...bags, W, { uBeads: this.table, uPendant: 0 }); G.gl.uniform2iv(P.bead.u.uRange.l, round); G.draw(this.shapes[level ? 2 : 0], n * round[1]); G.gl.uniform2iv(P.bead.u.uRange.l, drops); G.set(P.bead, { uPendant: 1 }); G.draw(this.shapes[1], n * drops[1]);
    G.use(P.metal, ...bags, W, { uEach: 1 }); G.draw(this.body, n); G.set(P.metal, { uEach: ARMS }); if (level < 2) G.draw(this.arms, n * ARMS);
  }
  /** The skins, far ones first. Expects premultiplied blending. */
  veils(who, ...bags) { const { G, P } = this, gl = G.gl; if (!who.length) return; G.use(P.veil, ...bags); gl.enable(gl.CULL_FACE); for (const i of who) { G.set(P.veil, { uWho: [i] }); for (const side of [gl.BACK, gl.FRONT]) { gl.cullFace(side); G.draw(this.skin); } } gl.disable(gl.CULL_FACE); }
  flames(who, ...bags) { if (!who.length) return; const { G, P } = this, gl = G.gl; G.use(P.flame, ...bags, { uWho: who, uEach: ARMS }); gl.bindVertexArray(G.empty); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, who.length * ARMS); }
}
