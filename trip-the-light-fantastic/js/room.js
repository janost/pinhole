// One room, twelve metres square, with three mirrors in every wall. A room with mirrors in every wall is an endless grid of rooms, and that is how it is built.
import { PI, sin, cos, floor, hypot, FULL } from './gl.js';
import { ARCH } from './ornament.js';
import { NOISE, LIT, SWAY, TURN } from './glsl.js';
export const HALF = 6, CEILING = 10.3, HOOK = 10.05;

/** The wall of one bay with an arch cut out of it, and the sweep of cornice and cove that runs along one side of the room. */
function plaster() {
  const v = [], ix = [], put = (u, y, d, n, tx, ty, sweep) => { v.push(u, y, d, ...n, tx, ty, sweep); return v.length / 9 - 1; }, quad = (a, b, c, d) => ix.push(a, b, c, c, b, d), { half: A, spring: S } = ARCH, D = .16, TOP = 7.7;
  for (const m of [1, -1]) {
    const edge = []; for (let i = 0; i <= 6; i++) edge.push([A, S * i / 6, 2, S * i / 6]);
    for (let i = 1; i <= 18; i++) { const a = PI / 2 * i / 18, k = Math.min(2 / Math.max(cos(a), 1e-3), (TOP - S) / Math.max(sin(a), 1e-3)); edge.push([A * cos(a), S + A * sin(a), cos(a) * k, S + sin(a) * k]); }
    // face
    let last = null; for (const [x, y, X, Y] of edge) { const row = [0, .3, .65, 1].map(t => put(m * (x + (X - x) * t), y + (Y - y) * t, D, [0, 0, 1], m * (x + (X - x) * t), y + (Y - y) * t, 0)); if (last) for (let i = 0; i < 3; i++) quad(last[i], row[i], last[i + 1], row[i + 1]); last = row; }
    // the corner between straight and fan: the rectangle's own corner
    const c = edge.find((e, i) => i > 6 && e[2] < 2 - 1e-6), k = edge.indexOf(c), p = edge[k - 1]; ix.push(put(m * p[2], p[3], D, [0, 0, 1], m * p[2], p[3], 0), put(m * 2, TOP, D, [0, 0, 1], m * 2, TOP, 0), put(m * c[2], c[3], D, [0, 0, 1], m * c[2], c[3], 0));
    // the frame stands off the wall, then turns into the opening
    const prof = [[.3, D], [.26, D + .07], [.05, D + .09], [0, D + .05], [0, 0]]; last = null;
    for (let i = 0; i < edge.length; i++) { const [x, y] = edge[i], a = i <= 6 ? 0 : PI / 2 * (i - 6) / 18, nx = cos(a), ny = sin(a); const row = []; prof.forEach(([o, d], j) => { const s = [[.7, .7], [.3, .95], [-.3, .95], [-.9, .4], [-1, 0]][j]; row.push(put(m * (x + nx * o), y + ny * o, d, [m * nx * s[0], ny * s[0], s[1]], m * (x + nx * o), y + ny * o, j > 2 ? 2 : 0)); }); if (last) for (let j = 0; j < 4; j++) quad(last[j], row[j], last[j + 1], row[j + 1]); last = row; }
    // the pilaster
    const P = [[1.72, D], [1.74, D + .1], [2, D + .1]].map(([x, d]) => [x, d]); last = null; for (let i = 0; i <= 8; i++) { const y = i / 8 * 6.62; const row = P.map(([x, d], j) => put(m * x, y, d, j ? [0, 0, 1] : [-m, 0, .3], m * x, y, 0)); if (last) for (let j = 0; j < 2; j++) quad(last[j], row[j], last[j + 1], row[j + 1]); last = row; }
    const cap = P.map(([x, d]) => put(m * x, 6.62, d, [0, 1, .2], m * x, 6.5, 0)), back = P.map(([x]) => put(m * x, 6.66, D, [0, 1, .2], m * x, 6.5, 0)); for (let j = 0; j < 2; j++) quad(cap[j], back[j], cap[j + 1], back[j + 1]);
  }
  const bay = ix.length, line = [[D, 7.7], [.22, 7.76], [.22, 8.1], [.4, 8.18], [.5, 8.42], [.7, 8.5], [.74, 8.74], [.62, 8.92]], prof = []; let sum = 0; const lens = line.map((p, i) => sum += i ? hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0);
  line.forEach((p, i) => prof.push([...p, 7.7 + lens[i] / sum * 1.25])); for (let i = 0; i <= 12; i++) { const a = PI / 2 * i / 12; prof.push([2.42 - 1.8 * cos(a), 8.92 + 1.38 * sin(a), 8.95 + i / 12 * 2.55]); }
  let last = null; prof.forEach(([d, y, tv], i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], dd = b[0] - a[0], dy = b[1] - a[1], l = hypot(dd, dy), row = []; for (let k = 0; k <= 24; k++) row.push(put(k / 12 - 1, y, d, [0, -dd / l, dy / l], 0, tv, 1)); if (last) for (let k = 0; k < 24; k++) quad(last[k], row[k], last[k + 1], row[k + 1]); last = row; });
  return { v, ix, bay };
}

const WALL_VS = `
layout(location=0) in vec3 at; layout(location=1) in vec3 n; layout(location=2) in vec2 tx; layout(location=3) in float sweep;
uniform mat4 uVP; uniform vec2 uCell; uniform float uBays; out vec3 vP, vN, vT; out vec2 vX; out float vIn;
${SWAY}
void main() {
  int side = gl_InstanceID / int(uBays); float bay = uBays > 1. ? float(gl_InstanceID % 3 - 1) * 4. : 0., a = float(side) * 1.5707963; vec2 f = vec2(cos(a), sin(a)), r = vec2(-f.y, f.x); vec3 F = vec3(f.x, 0, f.y), R = vec3(r.x, 0, r.y);
  float inset = ${HALF}. - at.z, u = sweep == 1. ? at.x * inset : at.x + bay; vP = vec3(uCell.x, 0, uCell.y) + F * inset + R * u + vec3(0, at.y, 0); vP = sway(vP);
  vN = R * n.x + vec3(0, n.y, 0) - F * n.z; vT = R; vX = vec2(sweep == 1. ? u : tx.x, tx.y); vIn = sweep == 2. ? 1. : 0.; gl_Position = uVP * vec4(vP, 1);
}`;
const WALL_FS = `
in vec3 vP, vN, vT; in vec2 vX; in float vIn; out vec4 o; uniform sampler2D uGilt; uniform vec3 uEye, uWall, uFog; uniform float uGone, uFar; uniform vec4 uWave;
${NOISE}${LIT}
void main() {
  vec4 g = texture(uGilt, vX / vec2(2, 12)); vec2 t = (g.xy * 2. - 1.) * 1.05; if (mod(vX.x, 4.) > 2.) t.x = -t.x; float gold = max(g.z, vIn);
  vec3 N0 = normalize(vN), T = normalize(vT - N0 * dot(N0, vT)), B = cross(N0, T); if (B.y < 0.) B = -B; vec3 N = normalize(N0 * sqrt(max(0., 1. - dot(t, t))) + T * t.x + B * t.y), V = uEye - vP; float far = length(V); V /= far;
  float edge = 1.; vec3 burn = vec3(0); if (uGone > 0.) { float k = fbm(vX * 1.7 + 3.) * .8 + vX.y * .035 - uGone * 1.45 + .1; if (k < 0.) discard; edge = smoothstep(0., .1, k); burn = vec3(1.5, .55, .12) * pow(1. - smoothstep(0., .045, k), 2.) * 2.2; }
  // damask on the plain wall, a round window in the cove
  vec2 d = vec2(vX.x * 2., vX.y * 1.25); float leaf = abs(sin(d.x * 3.14159)) - .55 - .35 * cos(d.y * 6.2832); d += .5; float w = smoothstep(-.05, .05, leaf) * .5 + smoothstep(-.03, .03, sin(vX.x * 12.566) * sin(vX.y * 7.854 + sin(vX.x * 12.566) * .7) - .35) * .5;
  vec3 paint = uWall * (.8 + .5 * w); float ao = g.w * (vX.y < 7.7 ? smoothstep(-.4, 1.2, vX.y) : 1.); vec2 m = vec2(abs(mod(vX.x + 2., 4.) - 2.), vX.y - 10.05); float pane = length(m / vec2(.76, .54));
  if (vX.y > 8.95) paint = mix(paint, vec3(.62, .55, .42), .82);
  vec3 c = lit(vP, N, V, mix(paint, vec3(1., .70, .29), gold), gold, mix(.62 - w * .16, .34 + .3 * smoothstep(5., 30., far), gold), ao);
  if (pane < 1. && vX.y > 9. && vX.y < 11.) { float bar = min(abs(m.x), abs(m.y)); c = mix(uSky * (1.3 + m.y * 1.2) * 1.4, c * .2, smoothstep(.03, .015, bar)); c += uSky * .5 * smoothstep(1., .6, pane); }
  c = c * uDim * edge + burn; c = mix(uFog, c, exp(-far * uFar)); o = vec4(c, 1);
}`;
const TOP_VS = `
uniform mat4 uVP; uniform vec2 uCell; out vec3 vP; out vec2 vX;
${SWAY}
void main() { vec2 k = vec2(gl_VertexID % 6 == 1 || gl_VertexID % 6 == 2 || gl_VertexID % 6 == 4 ? 1 : 0, gl_VertexID % 6 == 2 || gl_VertexID % 6 >= 4 ? 1 : 0); vec2 c = vec2(gl_InstanceID % 6, gl_InstanceID / 6); vX = ((c + k) / 3. - 1.) * 3.6; vP = sway(vec3(uCell.x + vX.x, ${CEILING}, uCell.y + vX.y)); gl_Position = uVP * vec4(vP, 1); }`;
const TOP_FS = `
in vec3 vP; in vec2 vX; out vec4 o; uniform sampler2D uSkyward; uniform vec3 uEye, uFog; uniform float uGone, uFar;
${NOISE}${LIT}
float leafy(vec2 p) { float r = length(p), a = atan(p.y, p.x), k = 0.; for (int i = 0; i < 3; i++) { float n = 8. + float(i) * 4., R = .95 - float(i) * .27, w = abs(fract(a / 6.2832 * n + .5 * float(i)) - .5) * 2.; float e = R * (.72 + .28 * sqrt(max(0., 1. - w * w))); k = max(k, (.4 + .25 * float(i)) * smoothstep(0., .05, e - r) * (.65 + .35 * sin(clamp(r / e, 0., 1.) * 3.1416)) - .12 * exp(-w * w * 60.)); } return k; }
void main() {
  vec3 V = uEye - vP; float far = length(V); V /= far; float b = max(abs(vX.x), abs(vX.y)), rim = 3.6 - b; vec2 p = vX; float wild = uTrip;
  vec2 q = p / 7.2 + .5; q += wild * .035 * vec2(sin(p.y * 2.1 + uTime * .7) + sin(p.x * 1.3 - uTime * .5), cos(p.x * 1.9 - uTime * .6) + sin(p.y * 1.1 + uTime * .4)); vec3 c = texture(uSkyward, q).rgb; c = c * c;
  float e = .012, h = leafy(p); vec2 g = vec2(leafy(p + vec2(e, 0)) - h, leafy(p + vec2(0, e)) - h) / e * .12; float gold = smoothstep(.02, .06, h); vec3 N = vec3(0, -1, 0);
  if (rim < .22) { gold = 1.; float s = sin(rim / .22 * 3.1416), k = cos(rim / .22 * 3.1416); vec2 out2 = abs(vX.x) > abs(vX.y) ? vec2(sign(vX.x), 0) : vec2(0, sign(vX.y)); g = -out2 * k * .8; } else if (gold < .5) { g *= 0.; }
  N = normalize(vec3(g.x, -1, g.y)); c = lit(vP, N, V, mix(c * .95, vec3(1., .7, .29), gold), gold, mix(.75, .34, gold), .55 + .45 * smoothstep(0., .5, rim)) + (1. - gold) * c * (uSky * .16 + vec3(.012));
  if (uGone > 0.) { float k = fbm(p * .6) + b * .1 - uGone * 1.4; if (k < 0.) discard; c += vec3(1.5, .55, .12) * pow(1. - smoothstep(0., .04, k), 2.) * 1.8; }
  o = vec4(mix(uFog, c * uDim, exp(-far * uFar)), 1);
}`;
const FLOOR_VS = `
uniform mat4 uVP; uniform vec3 uField; uniform float uSea, uClock; out vec3 vP; out vec4 vS;
void main() { int n = 48, i = gl_InstanceID; vec2 k = vec2(gl_VertexID % 6 == 1 || gl_VertexID % 6 == 2 || gl_VertexID % 6 == 4 ? 1 : 0, gl_VertexID % 6 == 2 || gl_VertexID % 6 >= 4 ? 1 : 0); vec2 c = (vec2(i % n, i / n) + k) / float(n) * 2. - 1.; c = c * abs(c); vP = vec3(uField.x + c.x * uField.z, 0, uField.y + c.y * uField.z); gl_Position = uVP * vec4(vP, 1); vS = gl_Position; }`;
const FLOOR_FS = `
in vec3 vP; in vec4 vS; out vec4 o; uniform sampler2D uWood, uUnder; uniform vec3 uEye, uFog, uDeep; uniform float uFar, uSea, uShine; uniform vec4 uRing[6];
${NOISE}${LIT}
void main() {
  vec3 V = uEye - vP, spark = vec3(0); float far = length(V); V /= far; vec2 p = vP.xz, g = vec2(0);
  // ripples: rings from every place where something came down, then a swell
  for (int i = 0; i < 6; i++) { vec2 d = p - uRing[i].xy; float r = length(d) + 1e-3, a = uRing[i].z, k = r - a * mix(3.2, 6.5, uSea), much = uRing[i].w * exp(-a * .55); g += d / r * cos(k * 5.) * exp(-k * k * .7) * much * .2; spark += (.5 + .5 * cos(float(i) * 2.1 + a * 1.4 + r * .12 + vec3(0, 2.1, 4.2))) * (exp(-k * k * 1.6) + .35 * exp(-max(-k, 0.) * .5) * step(k, 0.)) * much; }
  float sea = uSea; if (sea > 0.) { float t = uTime; for (int i = 0; i < 5; i++) { float f = float(i), an = f * 2.4 + .6, q = .55 * pow(1.55, f); vec2 d = vec2(cos(an), sin(an)); g += d * cos(dot(p, d) * q + t * sqrt(q) * 1.4 + f) * .055 * sea; } }
  float fade = exp(-far * .03); g *= mix(.4, 1., fade);
  vec2 wp = p + g * .8 * (sea + .3); vec4 w = texture(uWood, wp / 3.); vec3 N = normalize(vec3(-g.x, 1, -g.y) + vec3(w.a - .5, 0, w.a - .5) * .02); vec2 s = vS.xy / vS.w * .5 + .5, off = g * vec2(.35, .7) / (1. + far * .12);
  float gloss = mix(.72 + .28 * w.a, 1., sea), nv = max(dot(N, V), 0.), F = mix(.13 + .87 * pow(1. - nv, 4.), .06 + .94 * pow(1. - nv, 4.), sea); vec3 r = vec3(0); float b = .0035 * (1. - sea) * (1. + far * .1);
  r += textureLod(uUnder, s + off, 0.).rgb * .4 + textureLod(uUnder, s + off + vec2(0, b), 0.).rgb * .2 + textureLod(uUnder, s + off - vec2(0, b), 0.).rgb * .2 + textureLod(uUnder, s + off + vec2(0, b * 2.6), 0.).rgb * .1 + textureLod(uUnder, s + off - vec2(b, b * 2.6), 0.).rgb * .1;
  vec3 wood = w.rgb * w.rgb, c = lit(vP, N, V, wood, 0., .3, 1.) * (1. - F); c = mix(c, uDeep * (.6 + .8 * nv) + lit(vP, N, V, uDeep, 0., .15, 1.) * .5, sea * smoothstep(0., .5, sea + fbm(p * .4) - .5));
  c = c * uDim + r * F * gloss * uShine * mix(vec3(1), wood * 2.4 + .35, (1. - sea) * .55); c += spark * uSea * (.25 + .75 * vnoise(p * 2.3 + g * 9.)) * .55; o = vec4(mix(uFog, c, exp(-far * uFar)), 1);
}`;

// ---- painted once, when the page opens ----
const FRESCO = `uniform vec4 uTile; in vec2 uv; out vec4 o;
${NOISE}
vec3 scene(vec2 p) {
  float r = length(p); vec2 q = p * 1.7 + vec2(fbm(p * 1.9 + 4.), fbm(p * 1.9 + 11.)) * .9; float a = atan(p.y, p.x), c = fbm(q * 1.25 + 2.) , c2 = fbm(q * 1.25 + 2. - p / max(r, .2) * .16), k = smoothstep(.62 - r * .3, .9 - r * .3, c + .12);
  vec3 sky = mix(vec3(1., .86, .56), mix(vec3(.42, .62, .84), vec3(.13, .3, .62), smoothstep(.45, 1.1, r)), smoothstep(.05, .55, r + .15 * (c - .5))), hi = mix(vec3(1., .95, .82), vec3(1., .72, .62), smoothstep(.3, 1.1, r)), lo = mix(vec3(.82, .55, .55), vec3(.36, .27, .45), smoothstep(.3, 1.2, r));
  vec3 cl = mix(lo, hi, smoothstep(-.09, .12, c2 - c + .02)); vec3 col = mix(sky, cl, k); col += vec3(1., .8, .5) * .35 * exp(-r * r * 5.) ; return col;
}
void main() { vec2 p = mix(uTile.xy, uTile.zw, uv) * 2. - 1.; vec3 c = scene(p);
  for (int l = 0; l < 3; l++) { float n = 26. * pow(1.9, float(l)); vec2 g = p * n, id = floor(g); for (int i = 0; i < 9; i++) { vec2 k = id + vec2(i % 3 - 1, i / 3 - 1), h = h22(k + float(l) * 37.), m = (k + .5 + (h - .5) * .9) / n; float a = atan(m.y, m.x) + 1.57 + (vnoise(m * 5.) - .5) * 3.; vec2 d = (p - m) * n; d = vec2(dot(d, vec2(cos(a), sin(a))) * .62, dot(d, vec2(-sin(a), cos(a))) * 1.5); float e = 1. - dot(d, d) * 1.1 - (vnoise(d * vec2(2., 14.) + h * 50.) - .5) * .7; if (e > 0. && h.x > .25) c = mix(c, scene(m) * (.9 + .2 * h.y), smoothstep(0., .35, e) * .8); } }
  o = vec4(sqrt(clamp(c, 0., 1.)), 1); }`;
const PARQUET = `in vec2 uv; out vec4 o;
${NOISE}
vec4 plank(vec2 p, float along, float id) { vec2 q = along > .5 ? p : p.yx; float grain = fbm(vec2(q.x * 3. + id * 17., q.y * 60.)), ring = sin((q.y * 22. + fbm(q * vec2(2., 9.) + id * 9.) * 7.) * 3.); vec3 c = mix(vec3(.30, .145, .06), vec3(.52, .29, .13), h11(id * 3.7)); c *= .78 + .3 * grain + .06 * ring; return vec4(c, .45 + .4 * h11(id * 9.1) + .15 * grain); }
void main() {
  // Versailles: a border, a diagonal basket weave inside it
  vec2 p = uv, a = abs(p - .5); vec4 c; float gap, m = max(a.x, a.y);
  if (m > .43) { bool h = a.y > a.x; c = plank(p * 2., h ? 1. : 0., h ? 1. + step(.5, p.y) : 3. + step(.5, p.x)); c.rgb *= .62; gap = min(min(.5 - m, m - .43), abs(a.x - a.y) * .7); }
  else { vec2 q = mat2(.7071, -.7071, .7071, .7071) * (p - .5) * 6.5, i = floor(q), f = fract(q); float k = mod(i.x + i.y, 2.), n = 3.; vec2 r = k > .5 ? f : f.yx; float b = floor(r.y * n); c = plank(k > .5 ? q * .5 : q * .5, k, h21(i + b * 7.) * 40.); gap = min(min(fract(r.y * n), 1. - fract(r.y * n)) / n, min(r.x, 1. - r.x)) / 6.5; if (gap * 6.5 < .055 && min(r.x, 1. - r.x) < .055) c.rgb *= .8; gap = min(gap, m < .43 ? .43 - m : 1.); }
  c.rgb *= smoothstep(.0002, .0022, gap) * .75 + .25; o = vec4(sqrt(c.rgb), c.a); }`;
const FACE = `uniform int uFace; vec3 way(vec2 u) { u = u * 2. - 1.; return normalize(uFace == 0 ? vec3(1, -u.y, -u.x) : uFace == 1 ? vec3(-1, -u.y, u.x) : uFace == 2 ? vec3(u.x, 1, u.y) : uFace == 3 ? vec3(u.x, -1, -u.y) : uFace == 4 ? vec3(u.x, -u.y, 1) : vec3(-u.x, -u.y, -1)); }`;
/** What a crystal sees: flames in red, gilt in green, windows in blue. */
const STUDIO = `in vec2 uv; out vec4 o; ${FACE}${NOISE}
void main() { vec3 d = way(uv); float az = atan(d.z, d.x) / 6.2831853, el = asin(clamp(d.y, -1., 1.)) / 1.5707963, c = 0.;
  for (int i = 0; i < 6; i++) { float f = float(i), n = 9. + f * 4., e = -.62 + f * .26, x = az * n + f * .37, id = floor(x); vec2 q = vec2((fract(x) - .5 + (h11(id + f * 9.) - .5) * .5) / n * 4. * cos(e * 1.57), el - e - (h11(id * 3. + f) - .5) * .1); float b = h11(id * 7. + f * 3.); c += step(.3, b) * exp(-dot(q, q) * (900. + 2600. * b)) * (.5 + b); }
  float arch = smoothstep(.12, .02, abs(abs(fract(az * 12.) - .5) - .3)) * smoothstep(.55, .3, abs(el)), band = smoothstep(.03, .0, abs(el - .5)) + smoothstep(.02, .0, abs(el - .62)) + .5 * smoothstep(.02, .0, abs(el + .3)), g = max(arch * .55, band) * (.5 + .8 * vnoise(vec2(az * 90., el * 30.))) + .16 * smoothstep(-.2, -1., el) + .1 * vnoise(d.xz * 4. + d.y);
  vec2 w = vec2((fract(az * 12.) - .5) * 1.4, (el - .47) * 6.); float s = smoothstep(.36, .3, length(w)) + .25 * smoothstep(.7, 1., el); o = vec4(min(c, 1.), min(g, 1.), min(s, 1.), 1); }`;
/** The net of light a bag of cut glass throws at the walls: folded sheets, a little different for each colour. */
const NET = `in vec2 uv; out vec4 o; ${FACE}${NOISE}
float sheet(vec3 d, float k) { d *= 1. + k * .035; vec3 p = d * 3.4; float s = 0.; for (int i = 0; i < 4; i++) { p += sin(p.yzx * 1.9 + float(i) * 1.7) * .55; p = p.zxy * 1.22; } vec3 q = abs(sin(p * 1.6)); float m = min(q.x, min(q.y, q.z)); s = pow(1. - m, 11.) * 2.4; vec3 r = d * 11.; r += sin(r.yzx * 1.3) * .8; vec3 e = abs(sin(r)); s += pow(1. - min(e.x, min(e.y, e.z)), 16.) * 1.1; return s; }
void main() { vec3 d = way(uv); vec3 c = vec3(sheet(d, -1.), sheet(d, 0.), sheet(d, 1.)); o = vec4(min((.34 + c * .62) * .5, 1.), 1); }`;

export class Room {
  constructor(G) {
    this.G = G; const { v, ix, bay } = plaster(); this.panel = G.mesh(v, [3, 3, 2, 1], ix.slice(0, bay)); this.cove = G.mesh(v, [3, 3, 2, 1], ix.slice(bay));
    this.P = { wall: G.program('wall', WALL_VS, WALL_FS), top: G.program('top', TOP_VS, TOP_FS), floor: G.program('floor', FLOOR_VS, FLOOR_FS), fresco: G.program('fresco', FULL, FRESCO), parquet: G.program('parquet', FULL, PARQUET), studio: G.program('studio', FULL, STUDIO), net: G.program('net', FULL, NET) };
    this.fresco = G.target(1024, 1024, 'RGBA8', { mips: true }); this.wood = G.target(1024, 1024, 'RGBA8', { mips: true, wrap: 'REPEAT', sharp: 8 }); this.env = G.cube(128); this.net = G.cube(256);
  }
  /** The painting, in small pieces so that no single one holds up the screen. Returns a list of jobs. */
  jobs() {
    const { G, P } = this, gl = G.gl, list = [], N = 8;
    for (let i = 0; i < N * N; i++) list.push(() => { const x = i % N, y = floor(i / N), s = 1024 / N; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fresco.fb); gl.viewport(x * s, y * s, s, s); G.use(P.fresco, { uTile: [x / N, y / N, (x + 1) / N, (y + 1) / N] }); gl.bindVertexArray(G.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); });
    list.push(() => G.mips(this.fresco), () => G.pass(P.parquet, this.wood, {}), () => G.mips(this.wood)); for (let i = 0; i < 6; i++) list.push(() => { G.pass(P.studio, this.env.faces[i], { uFace: i }); G.pass(P.net, this.net.faces[i], { uFace: i }); });
    list.push(() => { G.mips(this.env, 'TEXTURE_CUBE_MAP'); G.mips(this.net, 'TEXTURE_CUBE_MAP'); }); return list;
  }
  walls(...bags) { const { G, P } = this; G.use(P.wall, ...bags, { uBays: 3 }); G.draw(this.panel, 12); G.set(P.wall, { uBays: 1 }); G.draw(this.cove, 4); }
  top(...bags) { const { G, P } = this, gl = G.gl; G.use(P.top, ...bags); gl.bindVertexArray(G.empty); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 36); }
  floor(...bags) { const { G, P } = this, gl = G.gl; G.use(P.floor, ...bags); gl.bindVertexArray(G.empty); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 48 * 48); }
}
