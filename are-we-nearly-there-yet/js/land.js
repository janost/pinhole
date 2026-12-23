// Draws the country from the surveyed sheets: one ray per pixel, walked down to the snow.
import { SLOPE, COAST } from './survey.js';
import { HOME } from './home.js';

export const SHEETS = `
uniform sampler2DArray hT, sT, pT; uniform vec4 lv[14]; uniform float lay[14]; uniform int count; uniform float finest, texelView, pix;
// Which sheet to read at p so that a texel is about a pixel, and how far to lean on the next one up.
int sheetAt(vec2 p, float lod, out float lean) {
  lod = clamp(max(lod, finest), 0., 14.); int k = int(lod); lean = fract(lod);
  for (; k < count - 1; k++) { vec2 q = (p + lv[k].xy) * lv[k].z; float e = max(abs(q.x), abs(q.y)); if (e < .97) { lean = max(lean, smoothstep(.8, .97, e)); return k; } lean = 0.; }
  lean = 0.; return count - 1;
}
vec3 uvAt(vec2 p, int k) { return vec3((p + lv[k].xy) * lv[k].z * .5 + .5, lay[k]); }
float lodAt(float t) { return log2(max(t * pix / texelView, 1e-6)) - .6; }
`;

export const SKY = `
uniform vec3 sunDir, moonDir; uniform float night, sunset;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 skyCol(vec3 d) {
  float y = max(d.y, 0.), w = dot(normalize(vec2(d.x, d.z) + 1e-5), normalize(sunDir.xz)) * .5 + .5;
  vec3 zen = mix(vec3(.02, .04, .14), vec3(.006, .010, .035), night);
  vec3 mid = mix(vec3(.09, .10, .25), vec3(.016, .026, .075), night);
  vec3 low = mix(mix(vec3(.20, .16, .30), vec3(.95, .36, .17), w * w * w), mix(vec3(.105, .052, .050), vec3(.15, .055, .06), w * w * w), night);
  vec3 c = mix(low, mid, smoothstep(0., .22, y)); c = mix(c, zen, smoothstep(.08, .75, y));
  return c;
}
`;

const LAND_SRC = home => SHEETS + SKY + `
uniform vec3 eye; uniform mat3 look; uniform vec2 res; uniform vec4 garden; uniform vec2 over; uniform float time, lampW, unit;    // unit: how big one view unit is on the map of c
out vec4 o;
${home ? HOME : ''}
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float puff(vec2 q) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * vn(q); q = mat2(1.6, 1.2, -1.2, 1.6) * q + 7.3; a *= .5; } return s; }
float height(vec2 p, int k) { return textureLod(hT, uvAt(p, k), 0.).r / lv[k].z; }
void main() {
  vec2 px = (gl_FragCoord.xy - .5 * res) * pix;
  vec3 rd = normalize(look * vec3(px, -1));
  float hz = length(rd.xz), top = ${(SLOPE * 1.25).toFixed(3)};
  float t = 0., gap = 0.; bool hit = false; int k; float lean;
  float fall = top * hz - rd.y;
  if (fall > .002) {
    t = max(0., (eye.y - 60.) / max(-rd.y, 1e-4)) * step(rd.y, 0.);
    for (int i = 0; i < 90; i++) {
      vec3 p = eye + rd * t;
      k = sheetAt(p.xz, lodAt(t), lean);
      gap = p.y - height(p.xz, k);
      if (gap < t * pix * .6) { hit = true; break; }
      t += gap / fall * 1.15;
      if (t > 900.) break;
    }
  }
  vec3 sky = skyCol(rd), c = sky;
  if (!hit) {
    // Stars, and the Moon.
    vec3 a = abs(rd), g = a.x > a.y && a.x > a.z ? vec3(rd.yz / rd.x, 1) : a.y > a.z ? vec3(rd.xz / rd.y, 2) : vec3(rd.xy / rd.z, 3); vec2 q = g.xy * 95., id = floor(q); float k = h21(id + g.z * 57.), m = h21(id * 1.7 + 9.);
    vec2 off = fract(q) - .5 - .6 * (vec2(fract(k * 91.), fract(k * 47.)) - .5); float size = max(pix * 95. * .8, .035);
    c += mix(vec3(1., .82, .66), vec3(.70, .82, 1.), m) * step(.86, k) * exp(-dot(off, off) / (size * size)) * (.15 + 2.4 * pow(m, 7.)) * night * smoothstep(-.02, .22, rd.y) * (.8 + .2 * sin(time * (2. + 5. * m) + k * 90.));
    float mu = acos(clamp(dot(rd, moonDir), -1., 1.)); vec3 mx = normalize(cross(moonDir, vec3(0, 1, 0))), my = cross(mx, moonDir); vec2 mp = vec2(dot(rd, mx), dot(rd, my)) / .034;
    float face = .82 + .18 * sin(mp.x * 5. + 2. * sin(mp.y * 4.)) * sin(mp.y * 6. + 1.); c = mix(c, vec3(1.25, 1.22, 1.12) * face * 1.7, smoothstep(.034, .034 - 2. * pix, mu) * night); c += vec3(.30, .36, .55) * night * (.20 * exp(-mu * 9.) + .5 * exp(-mu * 42.));
  }
  if (hit) {
    vec3 p = eye + rd * t; float lod = lodAt(t); k = sheetAt(p.xz, lod, lean);
    int j = min(k + 1, count - 1);
    vec4 S = mix(texture(sT, uvAt(p.xz, k)), texture(sT, uvAt(p.xz, j)), lean), P = mix(texture(pT, uvAt(p.xz, k)), texture(pT, uvAt(p.xz, j)), lean);
    float road = mix(textureLod(hT, uvAt(p.xz, k), 0.).g / lv[k].z, textureLod(hT, uvAt(p.xz, j), 0.).g / lv[j].z, lean);
    vec2 nn = S.xy * 2. - 1.; vec3 n = vec3(nn.x, sqrt(max(1. - dot(nn, nn), .02)), nn.y);
    vec3 snow = vec3(.86, .89, .95) * (.62 + .5 * P.r);
    vec3 alb = mix(snow, vec3(.045, .06, .07), P.g * .92);
    float sunT = sunDir.y / length(sunDir.xz), moonT = moonDir.y / length(moonDir.xz);
    float lit = smoothstep(-.09, .05, sunT - S.z * 2.) * max(dot(n, sunDir), 0.);
    float mlit = smoothstep(-.06, .06, moonT - S.w * 2.) * max(dot(n, moonDir), 0.);
    float west = max(dot(n, normalize(vec3(sunDir.x, .12, sunDir.z))), 0.);
    vec3 amb = mix(vec3(.030, .055, .150), vec3(.0070, .0138, .043), night) * (.55 + .45 * n.y) + mix(vec3(.16, .065, .07), vec3(.022, .010, .016), night) * west * .5;
    vec3 light = amb * P.a * 1.25 + mix(vec3(1.35, .47, .27), vec3(0), sunset) * lit + vec3(.115, .165, .31) * mlit * night;
    // Street lamps: a line of them down every road, and their light on the snow either side.
    // Indoors is ice, with the snow blown about on it. Except at hers, where it is the garden.
    float lawn = smoothstep(1.7, 1.5, length(p.xz - garden.xy) * garden.z), ice = step(road, 0.) * (1. - lawn);
    float bare = smoothstep(.62, .38, P.r) * smoothstep(0., .5, -road / max(t * .12, 1e-6)) * ice;
    if (road < 0.) alb = vec3(.84, .88, .95) * mix(.86 + .2 * P.r, 1., lawn);
    if (bare > 0.) alb = mix(alb, vec3(.014, .040, .062), bare);
    float w = t * pix, r = abs(road) / w;
    vec3 amber = vec3(1., .45, .085);
    light += amber * (.050 / (1. + r * r * .03) + .046 / (1. + r * r * .0012)) * lampW;
    c = alb * light;
    if (bare > 0.) {
      vec3 m = normalize(vec3((P.r - .5) * .06, 1, (P.g - .5) * .06)), rf = reflect(rd, m); rf.y = abs(rf.y) + .02; float fr = .04 + .96 * pow(1. - max(dot(-rd, m), 0.), 5.);
      c += bare * (skyCol(rf) * fr * 1.3 + amber * lampW * .10 / (1. + r * r * .0012));
    }
    c += amber * lampW * .085 * smoothstep(1.3, .2, r);
    c += vec3(1., .56, .18) * P.b * P.b * 11. * lampW;
    float sea = smoothstep(.985, 1.015, road * unit / ${COAST});
    if (sea > 0.) {
      vec2 q = p.xz * unit; float wv = sin(q.x * 90. + q.y * 40. + time * .7 + 3. * sin(q.y * 31. - time * .3)) * sin(q.y * 120. - q.x * 57. + time * .5);
      vec3 m = normalize(vec3(.05 * wv, 1, .05 * wv * .7)); float fr = .03 + .97 * pow(1. - max(dot(-rd, m), 0.), 5.);
      vec3 rf = reflect(rd, m); rf.y = abs(rf.y);
      vec3 water = vec3(.004, .010, .028) * (1. - .6 * night) + skyCol(rf) * fr * .8 + vec3(1.1, .4, .2) * (1. - sunset) * pow(max(dot(rf, sunDir), 0.), 60.) + vec3(.5, .6, .8) * night * pow(max(dot(rf, moonDir), 0.), 90.);
      float foam = smoothstep(1.05, 1.0, road * unit / ${COAST}) * .12;
      c = mix(c, water + foam * vec3(.5, .55, .8), sea);
    }
    float f = 1. - exp(-t * .011);
    c = mix(c, skyCol(normalize(vec3(rd.x, max(rd.y, .02) , rd.z))) * .8, f);
  } else t = 1e4;
  // Cloud, a long way below at the start, which we come down through on the way in.
  float deck = .34 / unit;
  if (unit > .03 && eye.y > deck && rd.y < -.02) {
    float tc = (eye.y - deck) / -rd.y; vec2 q = (eye.xz + rd.xz * tc) * unit + over; float far = smoothstep(1.05, 2.5, length((q + vec2(.68, 0)) * vec2(.82, 1.08)));
    vec2 e = q * 1.7 + vec2(time * .006, time * .003); e += .5 * puff(e * .7 + 3.); float n = puff(e), n2 = puff(e - normalize(sunDir.xz) * -.16);
    float a = smoothstep(.62 - .36 * far, .90 - .32 * far, n) * (.30 + .66 * far) * smoothstep(0., 1.6, tc);
    vec3 cl = mix(vec3(.030, .042, .105), vec3(.62, .27, .22), clamp(.42 + (n - n2) * 3.4, 0., 1.) * (1. - sunset)) * (.8 + .4 * n);
    c = mix(c, cl, a);
  }
${home ? `
  // Her house, in metres, if it is nearer than the hills are.
  float m = garden.z / M, cs = cos(garden.w), sn = sin(garden.w); mat2 T = mat2(cs, sn, -sn, cs);      // view units to metres, turned to face the path
  #define TURN(v) vec3(dot(v.xz, vec2(cs, sn)), v.y, dot(v.xz, vec2(-sn, cs)))
  vec3 ro = eye - vec3(garden.x, 0, garden.y), re = TURN(ro) * m, rh = TURN(rd), box = vec3(26, 13.5, 30);
  vec3 iv = 1. / (rh + vec3(1e-7)), ta = (-box - re) * iv, tb = (box - re) * iv, lo = min(ta, tb), hi = max(ta, tb); float n0 = max(max(lo.x, max(lo.y, lo.z)), 0.), n1 = min(hi.x, min(hi.y, hi.z));
  if (n0 < n1 && m > .6) {
    float s = n0, id = 0.; vec2 q; float eps = pix; bool got = false;
    for (int i = 0; i < 110; i++) { q = yard(re + rh * s); if (q.x < s * eps * .7 + .002) { got = true; break; } s += q.x * .9; if (s > n1) break; }
    if (got) { vec3 p = re + rh * s, n = yardNormal(p, max(s * eps * .8, .004)); vec3 md = TURN(moonDir), sd = TURN(sunDir);
      float edge = smoothstep(25., 13., length(p.xz * vec2(1., .92))); if (q.y != 1. || p.y > .9) edge = 1.;
      vec3 y = yardShade(p, rh, s, q.y, n, sd, md); c = mix(c, y, edge); t = min(t, s / m); }
    // Smoke from the chimney, leaning a little.
    float ts = 0.; vec3 sm = vec3(0);
    for (int i = 0; i < 12; i++) { float y = (float(i) + fract(time * .35)) / 12.; vec3 a = vec3(3.3 + y * y * 5. + .35 * sin(y * 9. - time * .7), 9.3 + y * 7.5, -.2 - y * 1.6); float r = .22 + y * 1.25, b = dot(a - re, rh); vec3 pv = a - re - rh * b; float d2 = dot(pv, pv);
      if (b > 0. && b < (got ? s : 1e5)) { float k = exp(-d2 / (r * r) * 1.6) * smoothstep(0., .08, y) * (1. - y); c = mix(c, vec3(.10, .115, .17) + vec3(.10, .05, .02) * (1. - y), k * .42 * smoke); } }
  }` : ''}
  o = vec4(min(c, 60.), t);
}`;
export const LAND = LAND_SRC(false), LAND_HOME = LAND_SRC(true);

export const DOWN = `
uniform sampler2D src; uniform vec2 px; uniform float first; out vec4 o;
void main() { vec2 u = gl_FragCoord.xy * px * 2.; vec3 s = vec3(0); float ws = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 c = texture(src, u + vec2(x, y) * px * 1.4).rgb; float w = float((2 - abs(x)) * (2 - abs(y)));
    if (first > .5) { c = min(c, 24.); w /= 1. + max(c.r, max(c.g, c.b)) * .5; } s += c * w; ws += w; }
  o = vec4(s / ws, 1); }`;
export const UP = `
uniform sampler2D src, base; uniform vec2 px; uniform float mixIn; out vec4 o;
void main() { vec2 u = gl_FragCoord.xy * px; vec2 r = 1. / vec2(textureSize(src, 0)); vec3 s = vec3(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += texture(src, u + vec2(x, y) * r).rgb * float((2 - abs(x)) * (2 - abs(y))) / 16.;
  o = vec4(mix(texture(base, u).rgb, s, mixIn), 1); }`;
export const FINISH = `
uniform sampler2D src, glow; uniform vec2 res; uniform float time, bloom, rush; out vec4 o;
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 film(vec3 x) { x *= 1.12; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() { vec2 u = gl_FragCoord.xy / res;
  vec3 c = texture(src, u).rgb;
  if (rush > .002) { vec2 d = (u - .5) * rush; float j = h(gl_FragCoord.xy); vec3 s = vec3(0); for (int i = 0; i < 12; i++) s += min(texture(src, u - d * (float(i) + j) / 12.).rgb, 12.); c = s / 12.; }
  c = mix(c, texture(glow, u).rgb, bloom);
  vec2 v = u - .5; c *= 1. - dot(v, v) * .55;
  c = pow(film(c), vec3(1. / 2.2));
  o = vec4(c + (h(gl_FragCoord.xy + fract(time) * 61.) - .5) / 255. * 1.6, 1); }`;
