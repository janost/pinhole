import { BIRD } from './pattern.js';

// Shared: lattice folding, palette lookup, and the engraver's line.
export const COMMON = `
const vec2 CELL = vec2(2., 2.4);
const float PI = 3.14159265;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// Shortest vector from any lattice point to v.
vec2 nearest(vec2 v) {
  vec2 a = v - round(v / CELL) * CELL, b = v - .5 * CELL; b -= round(b / CELL) * CELL;
  return dot(a, a) < dot(b, b) ? a : b;
}
`;

export const ENGRAVE = `
uniform sampler2D uPal, uGrain;
uniform int uWay;
uniform float uPrintAt[16];      // when each block starts printing
uniform vec4 uPrint;           // now, origin x, origin y, seconds per unit of distance
vec3 ink(int set, int tone) { return texelFetch(uPal, ivec2(tone, set + uWay * 16), 0).rgb; }
// Coverage of a line of relative width k, repeating once per unit of h. Fades to flat tone before it can alias.
float line(float h, float k) {
  float f = fwidth(h) * 1.2, tri = abs(fract(h) - .5) * 2.;
  k = clamp(k, 0., 1.);
  float c = clamp((k * (1. + 2. * f) - f - tri) / (2. * f + 1e-5) + .5, 0., 1.);
  return mix(c, k, smoothstep(.3, .7, f));
}
float stepaa(float e, float x) { float f = fwidth(x) + 1e-6; return clamp((x - e) / f + .5, 0., 1.); }
// Two-block shading: dark lines swell out of the shadow side, light lines out of the lit side.
vec3 engrave(int set, float h, float dark) {
  vec3 c = ink(set, 1);
  c = mix(c, ink(set, 2), line(h + .5, (.52 - dark) * 2.));
  return mix(c, ink(set, 0), line(h, (dark - .48) * 2.));
}
// Seconds since this block came down on the motif at m.
float since(int set, vec2 m) { return uPrint.x - uPrintAt[set] - distance(m, uPrint.yz) * uPrint.w; }
vec2 grain(vec2 p) { return texture(uGrain, mat2(.8, .6, -.6, .8) * p).rg; }
// Bare paper until the block comes down, then wet ink, then dry.
vec3 printed(vec3 c, vec2 p, float age, float lit) {
  vec2 g = grain(p);
  vec3 pp = ink(14, 1) * (.955 + .075 * g.r) * clamp(1. + lit * .4, .74, 1.1);
  c = mix(c, pp, g.g * .2) * mix(.72, 1., smoothstep(.05, .5, age));
  return mix(pp, c, clamp(age / .05, 0., 1.));
}
`;

// Bird-shaped holes. uVac holds, per motif, which birds have gone (rg) and which strawberries (ba).
const VAC = `
uniform sampler2D uVac;
vec4 vac(vec2 m) { return texelFetch(uVac, ivec2(mod(round(m / vec2(1., 1.2)) + 64., 64.)), 0); }
`;
export const HOLE = VAC + `
uniform sampler2D uMask;
uniform int uHoles;
const vec2 SLOT = vec2(${BIRD.x}, ${BIRD.y});
const float BOX = .46;
// x: inside a hole, y: on its cut edge.
vec2 hole(vec2 p) {
  vec2 o = vec2(0);
  if (uHoles == 0) return o;
  for (int i = 0; i < 2; i++) {
    float k = i == 0 ? 1. : -1.;
    vec2 c = vec2(k, 1.) * SLOT, v = nearest(p - c);
    if (max(abs(v.x), abs(v.y)) > BOX) continue;
    vec4 g = vac(p - v - c);
    float open = i == 0 ? g.r : g.g;
    if (open < .5) continue;
    vec2 uv = vec2(v.x * k, v.y) / BOX * .5 + .5;
    float m = textureLod(uMask, uv, 0.).r, near = textureLod(uMask, uv, 3.2).r;
    o = max(o, vec2(m, clamp((near - .1) / (fwidth(near) + .02) + .5, 0., 1.)));
  }
  return o;
}
`;

export const ribbonVS = COMMON + VAC + `
layout(location = 0) in vec2 aST;
uniform sampler2D uRib;
uniform int uFirst, uCount;
uniform vec4 uMotif[128];      // x, y, mirror, spare
uniform mat4 uVP;
uniform float uTime, uAlive, uBloom;
uniform vec4 uPtr;             // pointer folded into one motif: x, y, strength
uniform vec4 uRing;            // press ring, same frame: x, y, radius, strength
uniform vec4 uWave;            // world x, y, radius, on
uniform vec3 uEye;             // for foliage to lean away from
uniform float uPart;
uniform float uWallZ;
uniform float uPrintAt[16];
uniform vec4 uPrint;
out vec2 vST;
out vec2 vRest;
out vec3 vN;
out float vW, vA, vZ;
flat out vec4 vInk;            // ink, style, seed, tone
flat out vec3 vTeeth;          // depth, count, seconds since printed
flat out float vKey;

vec4 R(int r, int k) { return texelFetch(uRib, ivec2(k, r), 0); }
vec2 P0, P1, P2, P3; vec4 Z; vec4 F; float cup, seed;
float sq(float x) { return x * x; }
float prof(float s) {
  if (F.z < 0.) return mix(1., F.y, s) * sqrt(clamp(min(s, 1. - s) * 60., 0., 1.));
  return pow(max(sin(PI * pow(clamp(s, 0., 1.), F.y)), 0.), F.z);
}
vec2 spine(float s) { float m = 1. - s; return m*m*m*P0 + 3.*m*m*s*P1 + 3.*m*s*s*P2 + s*s*s*P3; }
vec2 dspine(float s) { float m = 1. - s; return 3.*m*m*(P1-P0) + 6.*m*s*(P2-P1) + 3.*s*s*(P3-P2); }
vec3 at(float s, float t, float a) {
  vec2 d = dspine(s); d /= max(length(d), 1e-5);
  float w = F.x * prof(s) * (1. + F.w * t);
  float m = 1. - s;
  float z = m*m*m*Z.x + 3.*m*m*s*Z.y + 3.*m*s*s*Z.z + s*s*s*Z.w;
  z += cup * w * t * t * .8 + .012 * sin(uTime * 1.3 + seed * 40. + s * 3. + t) * s;
  return vec3(spine(s) + vec2(-d.y, d.x) * w * t, z * a);
}

void main() {
  int r = uFirst + gl_InstanceID % uCount;
  vec4 M = uMotif[gl_InstanceID / uCount];
  vec4 a0 = R(r, 0), a1 = R(r, 1), i4 = R(r, 4), i5 = R(r, 5);
  P0 = a0.xy; P1 = a0.zw; P2 = a1.xy; P3 = a1.zw; Z = R(r, 2); F = R(r, 3);
  cup = i4.z > 3.5 && i4.z < 4.5 ? -.9 : i5.x; seed = i4.w;
  float s = aST.x, t = aST.y;
  float axis = step(3., i5.w);
  vec2 l = spine(s), side = vec2(M.z, 1.);
  vec2 world = l * side + M.xy;

  // Every pointer image under the group acts on every leaf.
  vec2 q1 = nearest(l - uPtr.xy), q2 = nearest(l - uPtr.xy * vec2(-1, 1));
  vec2 q = dot(q1, q1) < dot(q2, q2) ? q1 : q2;
  float near = exp(-dot(q, q) * 14.) * uPtr.z;
  vec2 g1 = nearest(l - uRing.xy), g2 = nearest(l - uRing.xy * vec2(-1, 1));
  float gd = min(length(g1), length(g2));
  float ring = exp(-sq((gd - uRing.z) * 9.)) * uRing.w;
  float wave = uWave.w * smoothstep(0., .9, uWave.z - distance(world, uWave.xy));
  float crest = uWave.w * exp(-sq((uWave.z - distance(world, uWave.xy) - .3) * 2.2));
  float alive = uAlive + near * .6 + ring * .8 + wave + crest * .8;

  if (i4.x > 219.5 && i4.z > 1.5 && i4.z < 2.5) {
    // The great flower: petals fan wider as it opens.
    vec2 d = P3 - P0; float a = -atan(d.x, d.y) * (.34 * (uBloom + ring + near * .4) + .2 * clamp(wave, 0., 1.)), c = cos(a), sn = sin(a);
    mat2 m = mat2(c, sn, -sn, c);
    P1 = P0 + m * (P1 - P0); P2 = P0 + m * (P2 - P0); P3 = P0 + m * (P3 - P0) * (1. + .1 * (ring + uBloom));
  }
  vec3 p = at(s, t, alive);
  float e = .012;
  float es = s > .5 ? -e : e, et = t > 0. ? -.2 : .2;
  vec3 ds = (at(s + es, t, alive) - p) * sign(es), dt = (at(s, t + et, alive) - p) * sign(et);
  vec3 n = cross(ds, dt);
  n = n.z < 0. ? -n : n;
  p.xy += q / (length(q) + .08) * near * .035 * smoothstep(0., 60., i4.x);
  p.xy += vec2(sin(uTime * .9 + seed * 20. + p.y * 3.), cos(uTime * .8 + seed * 31. + p.x * 3.)) * .008 * s * alive;
  p.z += i4.x * mix(.00012, .0005, clamp(alive, 0., 1.)) + near * .03;

  vec3 w = vec3(p.xy * side + M.xy, p.z + uWallZ);
  if (uPart > 0.) {
    // Lean out of the way of the camera.
    vec2 off = w.xy - uEye.xy; float d = length(off) + 1e-4, dz = uEye.z - w.z;
    float push = uPart * .42 * exp(-d * d * 7.) * exp(-sq(max(dz, 0.) * 1.1));
    w.xy += off / d * push;
    w.z += push * .4;
  }
  if (i4.z > 3.5 && i4.z < 4.5 || i5.w < 0.) {
    // Strawberries that have been had.
    float bits = floor((M.z > 0. ? vac(M.xy).b : vac(M.xy).a) * 255. + .5), b = i5.w < 0. ? -i5.w - 1. : i5.x;
    if (mod(floor(bits / exp2(b)), 2.) > .5) p.z = 1e9;
  }
  gl_Position = p.z > 1e8 || axis > .5 && M.z < 0. ? vec4(2, 2, 2, 1) : uVP * vec4(w, 1);
  vST = aST; vRest = world + (p.xy - l) * side; vN = normalize(vec3(n.x * M.z, n.y, n.z + 1e-6));
  vW = F.x * prof(s); vA = alive; vZ = p.z;
  vInk = vec4(i4.yzw, i5.w < 0. ? 0. : i5.w - 4. * axis - 1.);
  float lag = distance(M.xy, uPrint.yz) * uPrint.w;
  vTeeth = vec3(i5.yz, uPrint.x - uPrintAt[int(i4.y + .5)] - lag);
  vKey = clamp((uPrint.x - uPrintAt[15] - lag) / .05, 0., 1.);
}`;

export const ribbonFS = COMMON + ENGRAVE + HOLE + `
in vec2 vST; in vec2 vRest; in vec3 vN; in float vW, vA, vZ;
flat in vec4 vInk; flat in vec3 vTeeth; flat in float vKey;
uniform vec3 uLight;
uniform float uHeight;         // > 0: write height to alpha instead of coverage
layout(location = 0) out vec4 o;

void main() {
  int set = int(vInk.x + .5), style = int(vInk.y + .5);
  float s = vST.x, t = vST.y, seed = vInk.z, tone = vInk.w;
  // Toothed margin.
  float m = 1.;
  if (vTeeth.x > 0.) {
    float f = fract(s * vTeeth.y);
    float env = smoothstep(.12, .3, s) * (1. - smoothstep(.9, 1., s));
    m = 1. - vTeeth.x * pow(f, style == 6 ? 1.5 : 3.) * env;
  }
  float tt = t / m, at = abs(tt), edge = (1. - at) * vW * m;
  float cov = clamp((1. - at) / (fwidth(tt) + 1e-6) + .5, 0., 1.);
  if (cov < .35) discard;
  vec2 cut = hole(vRest);
  if (cut.x > .5) discard;

  vec3 n = normalize(vN);
  float lit = dot(n, normalize(uLight)) - normalize(uLight).z;
  float relief = clamp(vA, 0., 1.2);
  float d, px = fwidth(vRest.x) + fwidth(vRest.y);
  vec3 c;
  float rimw = max(.0028, px * .5);
  float rim = 1. - smoothstep(rimw, rimw + px * .7, edge);
  if (style == 0) {
    d = .86 - 1.05 * smoothstep(.0, .75, s) + tone * 1.4 + tt * sign(tone) * .28 + .22 * (1. - at);
    d -= lit * relief * 1.3;
    c = engrave(set, tt * 4.5 + .25 * sin(s * 7. + seed * 6.), d);
    float vein = 1. - smoothstep(0., px * .8, at * vW - .0035 * (1. - s));
    c = mix(c, ink(set, 3), vein * .85 * smoothstep(.02, .1, s) * (1. - smoothstep(.75, .95, s)));
    c = mix(c, ink(set, 3), rim * smoothstep(.1, .35, s) * .9);
  } else if (style == 7) {
    d = .98 - .2 * s - lit * relief;
    c = engrave(set, s * 40., d);
  } else if (style == 1) {
    d = .5 + tt * .6 - lit * relief;
    c = engrave(set, tt * 2. + s * 3., d);
    c = mix(c, ink(set, 3), (1. - smoothstep(.0, .25, abs(tt + .35))) * .7);
    c = mix(c, ink(set, 0), rim * .8);
  } else if (style == 2) {
    d = .95 - .8 * smoothstep(.0, 1., s) + .25 * (1. - at) * (1. - s) + at * at * .1 - lit * relief * 1.3;
    c = engrave(set, tt * 5.5 * (1. + .2 * seed), d);
    c = mix(c, ink(set, 3), rim * smoothstep(.3, .6, s));
  } else if (style == 3) {
    d = .5 + (tt > 0. ? .3 : -.3) - lit * relief;
    c = mix(ink(set, 1), tt > 0. ? ink(set, 0) : ink(set, 2), .55);
    float vein = 1. - smoothstep(0., px, at * vW - .0012);
    c = mix(c, ink(set, 3), vein * .7);
  } else if (style == 4) {
    d = .35 + .5 * at + .25 * tt - .3 * (1. - s) - lit * relief;
    c = engrave(set, tt * 6., d);
    vec2 g = vec2(tt * 3.2 * sqrt(max(1. - .3 * at, 0.)), s * 7.); g.x += .5 * mod(floor(g.y), 2.);
    vec2 f = (fract(g) - .5) * vec2(1., .75);
    c = mix(c, ink(set, 3), 1. - smoothstep(.12, .2, length(f)));
  } else if (style == 5) {
    vec2 u = vec2(tt * sqrt(max(0., 1. - sq2(s * 2. - 1.))), s * 2. - 1.);
    d = .3 + .5 * length(u) - lit * relief;
    c = ink(set, 1);
    vec2 g = u * 3.5; g.x += .5 * mod(floor(g.y), 2.);
    c = mix(c, ink(set, 3), 1. - smoothstep(.2, .32, length(fract(g) - .5)));
    c = mix(c, ink(set, 0), smoothstep(.78, .9, length(u)));
  } else {
    float v = s * 9. - at * 2.6;
    d = .7 - .5 * s + (tt > 0. ? .18 : -.1) - lit * relief * 1.2;
    c = engrave(set, v, d);
    float vein = max(line(v + .5, .13), 1. - smoothstep(0., px, at * vW - .002));
    c = mix(c, ink(set, 3), vein * .8);
    c = mix(c, ink(set, 3), rim * .7);
  }
  c *= 1. + .24 * clamp(vA - .3, 0., 1.);
  c = printed(c, vRest, vTeeth.z, lit * relief);
  // A dark key line where a leaf ends.
  c = mix(c, mix(c, ink(15, 0), .75), vKey * (1. - smoothstep(px * .4, px * 1.1, edge)) * step(.5, float(style != 3)));
  c = mix(c, ink(14, 2), cut.y);
  o = vec4(c, uHeight > 0. ? clamp(vZ / uHeight, 0., 1.) : 1.);
}`.replace('void main() {', 'float sq2(float x) { return x * x; }\nvoid main() {');

export const groundVS = `
layout(location = 0) in vec2 aP;
uniform mat4 uVP;
uniform vec4 uRect;
uniform float uWallZ;
out vec2 vP;
void main() { vP = mix(uRect.xy, uRect.zw, aP); gl_Position = uVP * vec4(vP, uWallZ, 1); }`;

// The ground block: a flat ink with a scatter of pin dots.
export const groundFS = COMMON + ENGRAVE + HOLE + `
in vec2 vP;
out vec4 o;
void main() {
  vec2 q = nearest(vP); q.x = abs(q.x);
  vec2 g = q * 34.; g.x += .5 * mod(floor(g.y), 2.);
  vec2 id = floor(g), f = fract(g) - .5;
  f -= (vec2(hash(id), hash(id + 7.)) - .5) * .4;
  float r = .1 + .1 * hash(id + 3.), px = fwidth(g.y);
  vec3 c = mix(ink(0, 0), ink(0, 1), .4 + .6 * noise(q * 5.));
  c = mix(c, ink(0, 3), (1. - smoothstep(r - px, r + px, length(f))) * .8);
  vec2 cut = hole(vP);
  if (cut.x > .5) discard;
  c = printed(c, q, since(0, vP - nearest(vP)), 0.);
  c = mix(c, ink(14, 2), cut.y);
  o = vec4(c, uHeightOn > 0. ? 0. : 1.);
}`.replace('void main() {', 'uniform float uHeightOn;\nvoid main() {');

// The next wall along, drawn from one baked repeat. Alpha is height above the paper.
export const bakedFS = COMMON + HOLE + `
in vec2 vP;
uniform sampler2D uTile;
uniform mat4 uVP;
uniform float uWallZ, uHeight;
uniform vec3 uEye;
out vec4 o;
void main() {
  vec2 cut = hole(vP);
  if (cut.x > .5) discard;
  // Where the ray from the eye meets the relief, near enough.
  vec2 ray = (vP - uEye.xy) / (uEye.z - uWallZ), p = vP;
  for (int i = 0; i < 2; i++) p = vP - ray * textureLod(uTile, p / CELL, 3.).a * uHeight;
  vec4 c = textureGrad(uTile, p / CELL, dFdx(vP) / CELL, dFdy(vP) / CELL);
  o = vec4(mix(c.rgb, vec3(.965, .93, .85), cut.y), 1);
  vec4 q = uVP * vec4(p, uWallZ + c.a * uHeight, 1);
  gl_FragDepth = q.z / q.w * .5 + .5;
}`;

export const screenVS = `
layout(location = 0) in vec2 aP;
out vec2 vUV;
void main() { vUV = aP; gl_Position = vec4(aP * 2. - 1., 0, 1); }`;

// Shadows and creases from the depth buffer, then lamp, distance and paper grain.
export const finishFS = `
in vec2 vUV;
uniform sampler2D uCol, uDep;
uniform vec4 uLens;     // near, far, tan(fov/2), aspect
uniform vec3 uSlant;    // world offset toward the light per unit of height, and shadow strength
uniform vec4 uLamp;     // uv x, y, strength, vignette
uniform vec4 uFog;      // colour, density
uniform vec2 uFogAt;    // start distance, ceiling
uniform float uTime;
out vec4 o;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float dist(vec2 uv) { float d = textureLod(uDep, uv, 0.).r * 2. - 1.; return 2. * uLens.x * uLens.y / (uLens.y + uLens.x - d * (uLens.y - uLens.x)); }
void main() {
  vec3 c = texture(uCol, vUV).rgb;
  float D = dist(vUV);
  if (D < uLens.y * .9) {
    vec2 scale = 1. / (2. * D * uLens.z * vec2(uLens.w, 1.));
    float j = ign(gl_FragCoord.xy), sh = 0., ao = 0.;
    for (int i = 0; i < 12; i++) {
      float h = (float(i) + j) / 12.; h = .012 + h * h * .62;
      float up = D - dist(vUV + uSlant.xy * h * scale);
      sh = max(sh, smoothstep(h, h + .02 + h * .15, up) * (1. - smoothstep(.75, 1.1, up)) * (1. - h));
    }
    for (int i = 0; i < 8; i++) {
      float a = (float(i) + j) * .7853982 , r = .02 + .05 * fract(float(i) * .618 + j);
      float up = D - dist(vUV + vec2(cos(a), sin(a)) * r * scale);
      ao += smoothstep(.004, .06, up) * (1. - smoothstep(.2, .5, up));
    }
    c *= mix(vec3(1), vec3(.34, .35, .50), sh * uSlant.z);
    c *= 1. - ao / 8. * .62 * min(1., uSlant.z * 1.3);
    float f = (1. - exp(-max(0., D - uFogAt.x) * uFog.a)) * uFogAt.y;
    c = mix(c, uFog.rgb, f);
  }
  vec2 q = (vUV - uLamp.xy) * vec2(uLens.w, 1.);
  float pool = exp(-dot(q, q) * 1.6);
  c *= mix(vec3(1), mix(vec3(.70, .72, .84), vec3(1.2, 1.12, 1.), pool), uLamp.z);
  vec2 v = vUV - .5;
  c *= 1. - uLamp.w * smoothstep(.25, .85, length(v * vec2(1.05, 1.)));
  c += (ign(gl_FragCoord.xy + 7.3) - .5) / 90.;
  o = vec4(c, 1);
}`;
