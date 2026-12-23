// Every dream is one flat lattice of things, wrapped round one or two vanishing points by a complex logarithm.
// That map keeps angles, so a round thing stays round however far down the spiral it goes, and going deeper is only sliding.

const HEAD = `#version 300 es
precision highp float; precision highp sampler2DArray;
out vec4 o;
const float PI = 3.14159265, TAU = 6.2831853, S3 = .8660254;
uniform vec2 uRes; uniform float uT;
float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float hash1(float p) { p = fract(p * .1031); p *= p + 33.33; return fract(p * p * 2.); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
vec2 toP(vec2 f) { return (2. * f - uRes) / min(uRes.x, uRes.y); }
`;

// The wrap. uPole is the vanishing point, uFar the reciprocal of a second one (0 puts it at infinity), uVec the lattice vector that
// goes once round, uSlide how far everything has slid (x inwards, y round).
const WRAP = `
uniform vec2 uPole, uFar, uVec, uSlide; uniform float uPx; uniform sampler2D uTouch;
uniform float uBreath, uFront, uBack, uFold;
vec2 cmul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 cdiv(vec2 a, vec2 b) { return vec2(a.x * b.x + a.y * b.y, a.y * b.x - a.x * b.y) / dot(b, b); }
vec2 clog(vec2 a) { return vec2(.5 * log(dot(a, a) + 1e-12), atan(a.y, a.x)); }
vec2 cxp(vec2 a) { return exp(a.x) * vec2(cos(a.y), sin(a.y)); }
vec2 vc() { return vec2(uVec.x + .5 * uVec.y, S3 * uVec.y); }
struct Place { vec2 w, dw, L, er; float px, len; };
vec3 touch(vec2 f) { return texture(uTouch, f / uRes).xyz; }
Place place(vec2 f) {
  Place a; vec2 p = toP(f);
  vec2 e = 1.5 / vec2(textureSize(uTouch, 0)), c = f / uRes;
  p += .10 * vec2(texture(uTouch, c + vec2(e.x, 0)).x - texture(uTouch, c - vec2(e.x, 0)).x, texture(uTouch, c + vec2(0, e.y)).x - texture(uTouch, c - vec2(0, e.y)).x);
  p += uBreath * (.030 * sin(p.yx * 2.3 + vec2(.61, .83) * uT) + .014 * sin(p.yx * 5.1 - vec2(1.1, .7) * uT));
  if (uFold > 0.) { float s = TAU / uFold, t = atan(p.y, p.x) + uT * .11; p = length(p) * vec2(cos(abs(mod(t, s) - s * .5)), sin(abs(mod(t, s) - s * .5))); } // mirrors
  vec2 k = cdiv(vc(), vec2(0, TAU)), n = p - uPole, d = vec2(1, 0) - cmul(uFar, p);
  a.L = clog(cdiv(n, d));
  a.dw = cmul(k, cdiv(vec2(1, 0), n) + cdiv(uFar, d));
  a.len = length(vc()); a.er = vec2(vc().y, -vc().x) / a.len;
  a.w = cmul(k, a.L + uSlide); a.px = length(a.dw) * uPx;
  return a;
}
vec2 hexAt(vec2 w) { float j = w.y / S3, i = w.x - .5 * j; vec3 c = vec3(i, j, -i - j), r = floor(c + .5), d = abs(r - c);
  if (d.x > d.y && d.x > d.z) r.x = -r.y - r.z; else if (d.y > d.z) r.y = -r.x - r.z; return r.xy; }
vec2 pos(vec2 id) { return vec2(id.x + .5 * id.y, S3 * id.y); }
vec2 canon(vec2 id) { vec2 v = vc(); return id - uVec * floor(dot(pos(id), v) / dot(v, v) + 1e-4); }
// log distance from the vanishing point to the middle of a cell: the clock that all waves run on
float depthOf(vec2 id, Place a) { return dot(pos(id), a.er) * TAU / a.len - uSlide.x; }
// how far a cell has popped into being. New dreams open from the middle, old ones close behind them.
float grown(float d, vec2 id) { float j = .5 * hash(id + 7.); return clamp((uFront - d - j) * 2.2, 0., 1.) * clamp((d - uBack + j) * 2.2, 0., 1.); }
float pop(float x) { return x >= 1. ? 1. : 1. - exp(-6. * x) * cos(9. * x) * (1. - x); }
`;

const ROOMLIGHT = `
uniform sampler2D uPano; uniform float uPanoGain; uniform vec3 uKey, uSky, uRim; uniform float uCanopy;
vec3 room(vec3 d, float lod) { vec2 uv = vec2(.5 - atan(d.x, d.z) / TAU, .5 + asin(clamp(d.y, -1., 1.)) / PI);
  vec3 c = textureLod(uPano, uv, lod).rgb; return c * c * (1. + 5. * c * c * c) * uPanoGain; }
// the lamps over a snooker table: three long panels
float canopy(vec3 d, float soft) { if (d.y < .05) return 0.; vec2 q = d.xz / d.y - vec2(0, .62); q.x += .0; float x = abs(q.x), k = 0.;
  vec2 a = smoothstep(vec2(.36 + soft, .17 + soft), vec2(.36 - soft, .17 - soft), vec2(abs(abs(q.x) - .0), abs(q.y)));
  k = a.x * a.y; vec2 b = smoothstep(vec2(.36 + soft, .17 + soft), vec2(.36 - soft, .17 - soft), vec2(abs(x - .85), abs(q.y))); return k + b.x * b.y; }
`;

export const TOUCH = HEAD + `
uniform sampler2D uPrev; uniform vec4 uStroke; uniform float uPress, uDt; uniform vec2 uAspect;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), m = textureSize(uPrev, 0) - 1;
  vec4 s = texelFetch(uPrev, c, 0);
  #define at(x, y) texelFetch(uPrev, clamp(c + ivec2(x, y), ivec2(0), m), 0)
  vec4 n = (at(1, 0) + at(-1, 0) + at(0, 1) + at(0, -1)) * .2 + (at(1, 1) + at(-1, 1) + at(1, -1) + at(-1, -1)) * .05;
  float v = s.y + (n.x - s.x) * .42; v *= .985; float h = (s.x + v) * .994;
  float e = mix(s.z, n.z, .30) * .982;
  vec2 p = (gl_FragCoord.xy / uRes) * uAspect, a = uStroke.xy * uAspect, b = uStroke.zw * uAspect - a;
  float t = clamp(dot(p - a, b) / (dot(b, b) + 1e-9), 0., 1.), d = length(p - a - b * t);
  float g = exp(-d * d * 90.) * uPress; v -= g * .10; e = min(1.6, e + g * .085);
  o = vec4(h, v, e, 1);
}`;

// Behind the eyelids: what the lights leave on you. Discs that start as a mess and fall into line.
export const DISCS = HEAD + WRAP + `
uniform float uMess, uFill, uLid, uGain, uOrder; uniform vec3 uPal[8]; uniform vec3 uGlow;
void main() {
  Place a = place(gl_FragCoord.xy); vec2 p = toP(gl_FragCoord.xy); vec3 tc = touch(gl_FragCoord.xy);
  // skin with the light coming through it, and the blood in it
  float n = noise(p * 1.3 + uT * .05) * .6 + noise(p * 3.1 - uT * .04) * .3 + noise(p * 7.) * .1;
  vec2 q = p * 1.7 + 1.2 * vec2(noise(p * 1.6 + 3.), noise(p * 1.6 + 9.)); float vein = 0., f = 1.;
  for (int i = 0; i < 3; i++) { float r = abs(noise(q * f + float(i) * 17.) - .5) * 2.; vein += smoothstep(.10, .0, r) / f; f *= 2.1; }
  vec3 col = vec3(.15, .012, .008) * uLid * (.35 + 1.1 * n) * (1. - .30 * vein) * exp(-.16 * dot(p, p)) + uGlow * uLid * exp(-1.3 * dot(p, p));
  vec2 id0 = hexAt(a.w); float fade = smoothstep(.5, .08, a.px);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = id0 + vec2(i, j), c = canon(id); float h = hash(c + 1.), h2 = hash(c + 71.), d = depthOf(id, a);
    float on = smoothstep(0., .12, uFill - h) * grown(d, c); if (on <= 0.) continue;
    vec2 at = pos(id) + uMess * .5 * vec2(sin(uT * .5 + h * 40.), cos(uT * .43 + h2 * 40.));
    float R = mix(.30 + .28 * h2, .49, uOrder), r = length(a.w - at) / R, e = max(a.px / R * 1.5, .035);
    float disc = smoothstep(1. + e, 1. - e, r); if (disc <= 0.) continue;
    float arm = mod(c.x, 6.); int k = int(mix(h2 * 6., arm, step(.5, uOrder)));
    vec3 tint = uPal[k];
    float ring = .30 + .75 * smoothstep(.55, .97, r) + .18 * sin(r * 26. - uT * 2. + h * 6.) * (1. - uOrder);
    float tw = .72 + .28 * sin(uT * 1.7 + h * 30.) + 1.3 * exp(-pow((d - mod(uT, 4.) * 2.2 + 4.) * 1.6, 2.)) * uOrder;
    col += tint * disc * ring * tw * on * uGain * fade * (1. + 1.5 * tc.z);
  }
  col += uGain * uOrder * vec3(1., .75, .5) * .30 * exp(-9. * length(cmul(vec2(1, 0), toP(gl_FragCoord.xy) - uPole)));
  o = vec4(col, 1);
}`;

// Snooker balls, or glass ones. Every ball reflects its neighbours and the room it is really in.
export const BALLS = HEAD + WRAP + ROOMLIGHT + `
uniform vec3 uPal[8]; uniform sampler2D uFloor; uniform float uPulse, uSlope, uGlass, uLift, uFlood; uniform int uLook, uWas; uniform vec3 uCloth, uCentre; uniform vec2 uFloorN;
uniform sampler2DArray uSkin; uniform float uLace;
int look(vec2 c, int l) {
  float h = hash(c + 3.), ring = c.x * uVec.y - c.y * uVec.x, arm = mod(c.x + 600., 6.), arm2 = mod(c.y + 600., 6.);
  if (l == 0) return h < .07 ? 6 : 0;                                         // reds, and the odd black
  if (l == 1) return arm < 1. ? 6 : 0;                                        // black arms
  if (l == 2) return arm < 1. ? 1 : arm < 2. ? 2 : arm < 3. ? 3 : arm < 4. ? 4 : arm < 5. ? 5 : 6; // the colours, in order
  if (l == 3) return mod(arm + arm2, 3.) < 1. ? 7 : 0;                        // red and white honeycomb
  if (l == 4) return int(mod(arm2 + 2. * arm, 6.));                           // two spirals crossing
  if (l == 5) return h < .5 ? 0 : 1 + int(h * 14.) % 7;                       // the pack, scattered
  return 4;
}
vec3 tintOf(vec2 id, Place a, out float up, out float big) {
  vec2 c = canon(id); float d = depthOf(id, a), g = grown(d, c), w = d - uPulse;
  up = uLift * (.55 * exp(-w * w * 7.) + .10 * sin(d * 5. - uT * 1.57 + hash(c) * 1.5)); big = pop(g);
  vec3 t = uPal[look(c, w > 0. ? uWas : uLook)];
  return t * (1. + 1.2 * exp(-w * w * 9.));
}
void main() {
  Place a = place(gl_FragCoord.xy); vec3 tc = touch(gl_FragCoord.xy);
  vec2 id0 = hexAt(a.w); if (uFront < 8. && grown(depthOf(id0, a), canon(id0)) <= 0.) discard; vec3 N = vec3(-uSlope * a.er, 1.) / sqrt(1. + uSlope * uSlope);
  vec2 cs = normalize(a.dw); mat2 M = mat2(cs.x, -cs.y, cs.y, cs.x);             // lattice directions to screen directions
  vec3 cen[7], tint[7]; float rad[7]; vec2 ids[7]; int hit = -1; float top = -9.; float edge = 0.;
  for (int k = 0; k < 7; k++) {
    float t = float(k - 1) * TAU / 6.; vec2 id = k == 0 ? id0 : id0 + floor(vec2(cos(t) - sin(t) / 1.7320508, sin(t) / S3) + .5); ids[k] = id;
    float up, big; tint[k] = tintOf(id, a, up, big); up += tc.z * .55 * uLift * (.6 + .8 * hash(canon(id) + 5.)) ; rad[k] = .497 * big;
    vec2 c = pos(id); cen[k] = vec3(c, uSlope * dot(c - a.w, a.er)) + N * (up - .5 + rad[k]);
    vec2 q = a.w - cen[k].xy; float s = rad[k] * rad[k] - dot(q, q);
    if (s > 0.) { float z = cen[k].z + sqrt(s); if (z > top) { top = z; hit = k; edge = (rad[k] - length(q)) / max(a.px, 1e-4); } }
  }
  // cloth
  float zf = -.5 * sqrt(1. + uSlope * uSlope); vec3 P = vec3(a.w, zf); float ao = 1., sh = 1.;
  vec3 key = normalize(vec3(-.35, .75, .62)); key.xy = key.xy * M; key = normalize(key + N * .35);
  for (int k = 0; k < 7; k++) { vec3 v = cen[k] - P; float l = length(v), r = rad[k]; ao *= 1. - .85 * clamp(dot(N, v / l) + .12, 0., 1.) * r * r / (l * l);
    float b = dot(v, key), d = sqrt(max(0., l * l - b * b)); if (b > 0.) sh = min(sh, smoothstep(-.22, .22, (d - r) / b * 1.2)); }
  float v1 = dot(a.w, vc()) / a.len; vec2 fuv = vec2(v1 / a.len * uFloorN.x, dot(a.w, a.er) / a.len * uFloorN.x);
  vec3 pat = textureGrad(uFloor, fuv, vec2(a.px / a.len * uFloorN.x, 0), vec2(0, a.px / a.len * uFloorN.x)).rgb; pat *= pat;
  if (uLace > 0.) { vec2 u = a.w - pos(id0); vec4 l = textureLod(uSkin, vec3(u + .5, 10.), log2(a.px * 512. + 1e-3)); pat = mix(pat, l.rgb * 1.3, l.a * uLace); }
  vec3 cloth = uCloth * mix(vec3(1), pat * 2.2, uFloorN.y);
  vec3 floorc = cloth * (uSky * ao * .8 + uKey * sh * ao * .55) + cloth * uRim * .25 * ao;
  vec3 col = floorc;
  if (hit >= 0) {
    vec3 c = cen[hit]; float R = rad[hit]; P = vec3(a.w, top); vec3 n = (P - c) / R; vec3 T = tint[hit];
    float ndv = clamp(n.z, 0., 1.), fr = pow(1. - ndv, 5.); vec3 m = normalize(vec3(n.xy * mix(1., .66, uGlass), n.z)), r = vec3(2. * m.z * m.xy, 2. * m.z * m.z - 1.);
    ao = 1.; sh = 1.; vec3 bounce = vec3(0), seen = vec3(0); float best = 1e3, got = 0.; vec3 far2 = vec3(0);
    float h = dot(P, N) - dot(vec3(a.w, zf), N); ao = .35 + .65 * smoothstep(-.1, .9, h + .3 * dot(n, N));
    for (int k = 0; k < 7; k++) { if (k == hit) continue; vec3 v = cen[k] - P; float l = length(v), q = rad[k]; if (q < .02) continue;
      float oc = clamp(dot(n, v / l), 0., 1.) * q * q / (l * l); ao *= 1. - .75 * oc; bounce += tint[k] * oc;
      float b = dot(v, key), d = sqrt(max(0., l * l - b * b)); if (b > 0.) sh = min(sh, smoothstep(-.12, .16, (d - q) / b));
      b = dot(v, r); float s = b * b - l * l + q * q; if (b > 0. && s > 0.) { float t = b - sqrt(s); if (t < best) { best = t; vec3 m = (P + r * t - cen[k]) / q; got = smoothstep(0., .02, s); far2 = reflect(r, m);
        seen = tint[k] * (uSky * .5 + uKey * .5 * max(0., dot(m, key)) + .06) + vec3(.7) * pow(max(0., dot(m, normalize(key + vec3(0, 0, 1)))), 60.); } } }
    vec3 sr = vec3(M * r.xy, r.z), sn = vec3(M * n.xy, n.z); float lod = clamp(log2(a.px / R * 260.), 0., 8.);
    vec3 e = room(sr, lod); float down = smoothstep(.05, -.25, dot(r, N)); e = mix(e, floorc * 1.2 + e * .15, down * .8); if (uGlass > 0. && got > 0.) seen = room(vec3(M * far2.xy, far2.z), lod + 1.5) * vec3(.32, .5, 1.1) * 1.3 + vec3(.0, .008, .05); e = mix(e, seen, got);
    float cn = canopy(normalize(sr + vec3(0, .10, 0)), .03 + a.px * 3.) * uCanopy * (1. - got);
    float ndl = max(0., dot(n, key));
    vec3 solid = T * (uSky * ao * ao * (.5 + .5 * dot(n, N)) + uKey * ndl * sh + bounce * .55) + uRim * fr * .7 * ao + e * (.13 + .87 * fr) * 1.4 + cn * vec3(1., .95, .85) * 2.6;
    vec3 glass = e * mix(vec3(.42, .60, 1.15), vec3(1.), fr) * mix(2.2, 1.6, got) * (.45 + .55 * ao) + T * (.03 + .10 * pow(1. - ndv, 2.)) * uSky + cn * 2.6 + uRim * fr * .8;
    float cap = smoothstep(.955, .962, dot(sn, vec3(0, .955, .296))); vec3 gold = vec3(1., .66, .22) * (.25 + .9 * e + .5 * max(0., sn.y) + .4 * sin(atan(sn.x, sn.z - .3) * 24.) * .5);
    glass = mix(glass, gold, cap);
    col = mix(floorc, mix(solid, glass, uGlass), smoothstep(-.3, 1.3, edge));
  }
  float far = smoothstep(.10, .42, a.px); vec3 avg = mix(uPal[uLook == 6 ? 4 : 0], uCentre, .5) * .5; col = mix(col, avg, far);
  float r0 = exp(a.L.x); col += uCentre * (exp(-r0 * 9.) * 1.1 + .009 / (r0 + .06));
  col *= 1. + uFlood; o = vec4(col, 1);
}`;

// Things off the sideboard, as reliefs: colour in uSkin, slope and height in uForm. Two parts to a cell for slippers and for teeth.
export const THINGS = HEAD + WRAP + ROOMLIGHT + `
uniform sampler2DArray uSkin, uForm; uniform sampler2D uFloor; uniform vec4 uSet; uniform int uPart; uniform vec4 uCell; uniform float uTilt, uTurn, uGloss, uMix, uPulse, uSing, uGrow; uniform vec3 uCloth, uCentre, uTintA, uTintB; uniform vec2 uFloorN;
const float HI = .5;
struct Cell { vec2 c, id; float layer, ang, size, on, lift; };
Cell cellAt(vec2 w, Place a) {
  Cell k; vec2 id = hexAt(w); k.c = pos(id); k.id = canon(id); float h = hash(k.id + 13.), d = depthOf(id, a), g = grown(d, k.id), q = d - uPulse;
  float pick = uMix < .5 ? mod(k.id.x + 600., 3.) : uMix < 1.5 ? mod(k.id.x - k.id.y + 600., 3.) : floor(h * 4.); // which of the set
  k.layer = pick < 1. ? uSet.x : pick < 2. ? uSet.y : pick < 3. ? uSet.z : uSet.w;
  if (uMix > 2.5) k.layer = floor(h * 9.99) < 1. ? 0. : floor(h * 9.99) < 7. ? floor(h * 9.99) : floor(h * 9.99) + 2.;
  k.ang = atan(-a.er.x, a.er.y) + PI * uCell.w + uTurn * (mod(k.id.x + k.id.y * 2. + 600., 3.) - 1.) + uCell.z * sin(uT * .9 + h * TAU);
  float br = k.layer == 3. ? .035 * sin(uT * 1.571 + h * .8) : 0.;
  k.lift = exp(-q * q * 6.);
  k.size = uCell.x * (1. + br + .12 * k.lift) * max(pop(g), .001) * uGrow; k.on = g; return k;
}
// part 0 or 1 of a cell: where w falls in its picture, or outside it
vec2 inside(Cell k, vec2 w, int part, out float layer, out float lift, out mat2 R) {
  R = rot(-k.ang); vec2 q = R * (w - k.c) / k.size; layer = k.layer; lift = 0.;
  if (uPart == 1) { float s = part == 0 ? 1. : -1., st = uT * 3.1416 * .5 + dot(k.id, vec2(.35, .2)), y = sin(st) * s, l = max(0., cos(st) * s); q.x -= .23 * s; q.y -= .12 * y; lift = .16 * l; q.x *= s; q *= 1.02; }
  if (uPart == 2) { float o = uSing * (.62 + .38 * sin(uT * 2.2 + hash(k.id) * 6.)); q.y -= (part == 0 ? .12 + .15 * o : -.11 - .19 * o); layer = part == 0 ? 7. : 8.; }
  return q;
}
float heightAt(vec2 w, Place a, float lod, inout Cell k, out int part) {
  vec2 id = hexAt(w); if (any(notEqual(pos(id), k.c))) k = cellAt(w, a);
  part = 0; float best = 0.;
  for (int i = 0; i < 2; i++) { if (i == 1 && uPart == 0) break; float ly, li; mat2 R; vec2 q = inside(k, w, i, ly, li, R); if (max(abs(q.x), abs(q.y)) > .5) continue;
    vec4 f = textureLod(uForm, vec3(q + .5, ly), lod); float h = f.a > .4 ? (f.z * HI + li) * k.size : 0.; if (h > best) { best = h; part = i; } }
  return best;
}
vec3 swirl(vec2 q, float h) { float r = length(q), a = atan(q.y, q.x), l = log(r + .02); vec2 e = vec2(cos(a), sin(a)) * 1.6; float m = noise(e * 1.3 + l * 1.4 + h * 40.) - .5;
  float s = sin(2. * a + 5.5 * l + uT * 2.4 + m * 4.5) + .5 * sin(4. * a + 9. * l + uT * 3.1 + m * 7.); return mix(vec3(.34, .10, .018), vec3(1., .80, .50), smoothstep(.15, 1.25, s) * smoothstep(.245, .17, r)); }
float hand(vec2 q, float a, float l, float w) { q = rot(a) * q; return smoothstep(w + .006, w - .002, abs(q.x) * (1. + .0 * q.y)) * step(-.04, q.y) * step(q.y, l); }
void main() {
  Place a = place(gl_FragCoord.xy); vec3 tc = touch(gl_FragCoord.xy); float lod = clamp(log2(a.px * 512. / uCell.x), 0., 8.);
  vec2 cs = normalize(a.dw); mat2 M = mat2(cs.x, -cs.y, cs.y, cs.x); vec2 lean = a.er * (uTilt + tc.z * .5);
  Cell k = cellAt(a.w, a); if (uFront < 8. && k.on <= 0.) discard; int part = 0; float top = HI * uCell.x * 1.02, h = top, dh = top / 13., was = 0.; vec2 w = a.w; float f = 0.;
  if (lod < 5.5) {
    h -= dh * .5 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
    for (int i = 0; i < 14; i++) { w = a.w + lean * h; f = heightAt(w, a, lod, k, part); if (f >= h || h <= 0.) break; h -= dh; }
    float lo = max(h, 0.), hi = h + dh; for (int i = 0; i < 4; i++) { float m = .5 * (lo + hi); w = a.w + lean * m; f = heightAt(w, a, lod, k, part); if (f >= m) lo = m; else hi = m; }
    h = max(lo, 0.); w = a.w + lean * h; f = heightAt(w, a, lod, k, part); if (uPart == 2 && f > 0.) h = f;
  } else { h = 0.; f = heightAt(w, a, lod, k, part); }
  float ly, li; mat2 R; vec2 q = inside(k, w, part, ly, li, R);
  vec4 skin = max(abs(q.x), abs(q.y)) < .5 ? textureLod(uSkin, vec3(q + .5, ly), lod) : vec4(0); vec4 form = textureLod(uForm, vec3(clamp(q + .5, 0., 1.), ly), lod);
  if (uPart == 1 && part == 1) form.x = 1. - form.x;
  vec3 key = normalize(vec3(-.45, .70, .62)); vec3 kl = vec3(key.xy * M, key.z);
  // shadow, walking towards the light
  float sh = 1.; if (lod < 5.) { Cell k2 = k; int pp; for (int i = 1; i <= 6; i++) { float t = float(i) * .065 * uCell.x; float g = heightAt(w + kl.xy * t, a, lod + .7, k2, pp); sh = min(sh, 1. - clamp((g - h - kl.z * t * .8) * 9., 0., 1.)); } }
  float v1 = dot(w, vc()) / a.len; vec2 fuv = vec2(v1, dot(w, a.er)) / a.len * uFloorN.x; float g = a.px / a.len * uFloorN.x;
  vec3 pat = textureGrad(uFloor, fuv, vec2(g, 0), vec2(0, g)).rgb; pat *= pat; vec3 cloth = uCloth * mix(vec3(1), pat * 2., uFloorN.y);
  float dc = length(w - k.c) / k.size; float ao = mix(1., smoothstep(.30, .62, dc), .55 * k.on);
  vec3 floorc = cloth * (uSky * ao + uKey * .8 * sh * ao);
  if (uPart == 2) { vec2 m = rot(-k.ang) * (w - k.c) / k.size; float hole = smoothstep(.40, .32, length(m * vec2(1., 1.5))); vec3 throat = mix(vec3(.10, .0, .02), vec3(.75, .10, .16), smoothstep(-.05, -.16, m.y) * smoothstep(.26, .1, abs(m.x))); floorc = mix(floorc, throat * (.4 + .6 * uSing), hole * k.on); }
  vec3 n = vec3(form.xy * 2. - 1., 0.); n.z = sqrt(max(.02, 1. - dot(n.xy, n.xy))); vec2 nw = n.xy * R; vec3 sn = normalize(vec3(M * nw, n.z));
  vec3 base = skin.rgb / max(skin.a, .01); base *= base; float gloss = uGloss;
  float hh = hash(k.id + 29.);
  if (ly == 0.) { vec3 t = .55 + .45 * cos(TAU * (hh + vec3(0, .33, .67))); base = t * t * base.r * 1.5 + min(base.g, base.b); gloss *= 1.8; }
  if (ly == 1. && length(q) < .238) { base = swirl(q, hh); gloss *= 1.2; sn = normalize(vec3(.05 * sin(q * 40. + uT * 3.), 1.)); }
  if (ly == 2. && length(q - vec2(0, .0)) < .325) { float t = uT * (1.5 + 2.5 * hh) * (hh < .5 ? -1. : 1.) + hh * 20.; float d = max(hand(q, -t, .27, .007), hand(q, -t / 12., .18, .011)); base = mix(base, vec3(.02), d); base = mix(base, vec3(.8, .05, .05), hand(q, t * 4., .29, .0035)); gloss *= .4; }
  if (ly == 3. || ly == 6.) gloss *= .12; if (ly == 4. || ly == 9.) gloss *= .22;
  base *= mix(uTintA, uTintB, step(.5, hh));
  float ndl = max(0., dot(sn, key)); vec3 r = reflect(vec3(0, 0, -1), sn); float fr = .05 + .95 * pow(1. - max(sn.z, 0.), 4.);
  vec3 e = room(r, 2.5 + lod) * 1.8 + canopy(r, .12) * uCanopy * 2.2;
  float low = mix(.45, 1., smoothstep(0., .18, h));
  vec3 thing = base * (uSky * .85 * low + uKey * (ndl * 1.1 + .05) * sh) + e * fr * gloss * mix(vec3(1), base * 2., .5) + uRim * pow(1. - max(sn.z, 0.), 3.) * .6 * low;
  thing *= 1. + .55 * k.lift;
  vec3 col = mix(floorc, thing, smoothstep(.25, .75, skin.a) * step(.001, f + step(5.5, lod)));
  float far = smoothstep(.10, .45, a.px); col = mix(col, uCentre * .45, far); float r0 = exp(a.L.x); col += uCentre * (exp(-r0 * 9.) * 1.0 + .007 / (r0 + .06));
  o = vec4(col, 1);
}`;

// One layer of the room: five photographs of it, each with a single light on.
export const ROOM = HEAD + `
uniform sampler2D uTelly, uDusk, uLamp, uTree, uFire, uShow; uniform float uMix[5]; uniform vec4 uScreen; uniform vec3 uShowAvg; uniform float uLine;
vec3 lit(sampler2D s, vec2 uv, float top) { vec3 c = texture(s, uv).rgb; return c * c * c * top; }
float tube(vec2 q) { q = abs(q); return pow(pow(q.x, 5.) + pow(q.y, 5.), .2); }
void main() {
  vec2 uv = gl_FragCoord.xy / uRes; vec2 q = (uv - uScreen.xy) / uScreen.zw;           // -1..1 on the glass
  float d = tube(q), glass = smoothstep(1.005, .975, d), rim = smoothstep(1.055, 1.025, d);
  vec3 col = lit(uDusk, uv, 6.) * uMix[1] + lit(uLamp, uv, 6.) * uMix[2] + lit(uTree, uv, 6.) * uMix[3] + lit(uFire, uv, 6.) * uMix[4];
  col += lit(uTelly, uv, 6.) * uShowAvg * uMix[0] * (1. - rim);
  vec2 b = q * (1. + .035 * dot(q.yx, q.yx)); vec3 pic = texture(uShow, vec2(b.x, b.y) * .5 + .5).rgb; pic *= pic;
  float scan = .82 + .18 * sin(uv.y * uRes.y * 2.1); pic *= scan * (1.15 - .35 * dot(q, q)) * uLine;
  col = mix(col, col * .7 + pic * uMix[0] * 1.7, glass);
  o = vec4(col, 1);
}`;

// His view of it, through his own eyelids and without his glasses.
export const EYE = HEAD + `
uniform sampler2D uRoom; uniform vec2 uCover, uNod; uniform float uBlur, uDouble, uOpen, uHat, uZoom, uAsk; uniform vec2 uFocus;
vec3 look(vec2 uv, float b) { vec3 c = vec3(0); float lod = clamp(log2(b * 260. + 1.), 0., 6.), top = mix(9., .9, smoothstep(.001, .008, b));
  if (b < .0004) return textureLod(uRoom, uv, 0.).rgb;
  for (int i = 0; i < 22; i++) { float r = sqrt((float(i) + .5) / 22.), t = float(i) * 2.39996; vec3 s = textureLod(uRoom, uv + b * r * vec2(cos(t), sin(t) * 1.7778), lod).rgb; c += s * min(1., top / (max(s.r, max(s.g, s.b)) + 1e-4)); } return c / 22.; }
void main() {
  vec2 p = toP(gl_FragCoord.xy), s = gl_FragCoord.xy / uRes - .5; float ar = max(uRes.x / uRes.y, 1.);
  // the gap between the lids
  float tall = max(1., uRes.y / uRes.x); p.y /= tall; float x = p.x / max(1., uRes.x / uRes.y), arc = 1. - .55 * x * x; float up = mix(-.42, 1.75, uOpen) * arc + .10 * (1. - arc), dn = mix(-.42, -1.75, uOpen) * arc;
  float soft = .10 + .10 * uOpen; float seen = smoothstep(up + soft * .3, up - soft, p.y) * smoothstep(dn - soft * .3, dn + soft, p.y);
  if (seen <= 0.) discard;
  vec2 uv = .5 + s * uCover / uZoom + uNod + (uFocus - .5) * (1. - 1. / uZoom);
  vec3 c = look(uv + vec2(uDouble, 0), uBlur); if (uDouble > .0005) c = mix(c, look(uv - vec2(uDouble, uDouble * .2), uBlur * 1.1), .5);
  // lashes, out of focus because they are the closest thing there is
  float l = 0.; for (int i = 0; i < 2; i++) { float f = float(i), y = (up - p.y) / (.34 + .1 * f), u = p.x * (6.5 + 2. * f) + f * 3.7 + .55 * y * y * sign(p.x) + .3 * sin(p.x * 9. + f), k = floor(u), h = hash1(k + 31. * f + 200.);
    float w = abs(fract(u) - .5 - .25 * (h - .5)); l = max(l, smoothstep(.34, .10, w + .12 * y) * smoothstep(1.05, .45, y / (.65 + .5 * h)) * (.75 - .2 * f)); }
  c *= 1. - .82 * l * smoothstep(1.0, .7, uOpen);
  // the paper hat
  float z = p.y - (1.10 - uHat) - .05 * p.x - .02 * sin(p.x * 3.), t = p.x * 2.1 + .3, saw = abs(fract(t) - .5) * 2.; float hat = smoothstep(-.05, .05, z + .13 * saw - .06);
  float crease = .82 + .18 * noise(vec2(p.x * 7., p.y * 3.)) + .1 * smoothstep(.1, .0, abs(fract(t * 2.) - .5)); vec3 back = textureLod(uRoom, uv, 6.).rgb;
  c = mix(c, vec3(.95, .11, .30) * crease * (.10 + 1.1 * dot(back, vec3(.4, .4, .2))) + back * vec3(.45, .05, .12), hat * .93);
  c *= 1. - .35 * dot(s, s) * 2.;
  o = vec4(c, seen);
}`;

// Lights seen without glasses: one disc per bulb.
export const BULB_V = `#version 300 es
precision highp float; layout(location = 0) in vec4 a; layout(location = 1) in vec3 c; uniform vec2 uRes, uCover, uNod, uFocus; uniform float uSize, uZoom, uT, uBright; out vec3 tint; out vec2 where_;
void main() { vec2 s = (a.xy - uNod - .5 - (uFocus - .5) * (1. - 1. / uZoom)) * uZoom / uCover; gl_Position = vec4(s * 2., 0, 1); where_ = s;
  float tw = .55 + .45 * sin(uT * (1.2 + a.z) + a.z * 40.); tint = c * tw * uBright; gl_PointSize = clamp(uSize * min(uRes.x, uRes.y) * (.9 + .2 * a.z), 1.5, 220.); }`;
export const BULB_F = `#version 300 es
precision highp float; in vec3 tint; in vec2 where_; out vec4 o; uniform float uOpen, uSize; uniform vec2 uRes;
void main() { vec2 q = gl_PointCoord * 2. - 1.; float r = length(q), a = smoothstep(1., .90, r); vec2 p = where_ * 2. * uRes / min(uRes.x, uRes.y); p.y /= max(1., uRes.y / uRes.x);
  float x = p.x / max(1., uRes.x / uRes.y), arc = 1. - .55 * x * x, up = mix(-.42, 1.75, uOpen) * arc + .10 * (1. - arc), dn = mix(-.42, -1.75, uOpen) * arc; a *= smoothstep(up, up - .2, p.y) * smoothstep(dn, dn + .2, p.y);
  o = vec4(tint * a * (.5 + .7 * smoothstep(.5, .95, r)), 0); }`;

// The room inside the telly inside the room, wound into a spiral so that it has no outside (after Escher's Print Gallery).
export const DROSTE = HEAD + `
uniform sampler2D uRoom, uNear; uniform vec2 uCentreAt, uHalf, uSpin; uniform float uRatio, uNearZoom, uPx, uLight, uTwist, uFront; uniform sampler2D uTouch; uniform vec3 uTintNow;
vec3 shot(vec2 z, float px) { // z is in half-widths of the glass
  vec2 uv = uCentreAt + z * uHalf, n = .5 + (uv - .5) * uNearZoom; float l = log2(max(px * uHalf.x * float(textureSize(uRoom, 0).x), 1e-3));
  vec3 a = textureLod(uRoom, uv, max(0., l)).rgb; float k = smoothstep(.5, .44, max(abs(n.x - .5), abs(n.y - .5)));
  if (k > 0.) { vec3 b = textureLod(uNear, n, max(0., l + log2(uNearZoom * float(textureSize(uNear, 0).x) / float(textureSize(uRoom, 0).x)))).rgb; a = mix(a, b * b * b * 6., k); } vec2 q = abs(z); float d = pow(pow(q.x, 5.) + pow(q.y, 5.), .2); return mix(a, min(a, vec3(.5, .6, .8)), smoothstep(1.09, 1.05, d)); }
float glass(vec2 z) { z = abs(z); return smoothstep(1.005, .965, pow(pow(z.x, 5.) + pow(z.y, 5.), .2)); }
void main() {
  vec2 p = toP(gl_FragCoord.xy); if (.5 * log(dot(p, p)) > uFront) discard; vec2 e = 1.5 / vec2(textureSize(uTouch, 0)), c = gl_FragCoord.xy / uRes;
  p += .10 * vec2(texture(uTouch, c + vec2(e.x, 0)).x - texture(uTouch, c - vec2(e.x, 0)).x, texture(uTouch, c + vec2(0, e.y)).x - texture(uTouch, c - vec2(0, e.y)).x);
  vec2 L = vec2(.5 * log(dot(p, p) + 1e-9), atan(p.y, p.x)); float S = log(uRatio), k = uTwist * S / TAU;
  vec2 W = vec2(L.x + k * L.y, L.y - k * L.x) + uSpin; float px = uPx * length(vec2(1, k)) / length(p);
  vec2 z = exp(mod(W.x, S)) * vec2(cos(W.y), sin(W.y)); 
  float asp = 1.3333; z *= vec2(1, asp); float r = length(z / vec2(1, asp));
  float m = max(abs(z.x), abs(z.y)); float n = floor(log(m) / S); z /= exp(n * S); r /= exp(n * S);
  vec3 col = shot(z, px * r); float out_ = 1. - glass(z / uRatio); if (out_ > 0.) col = mix(col, shot(z / uRatio, px * r / uRatio), out_);
  float dep = exp(-1.5 * length(p)); col = col * uLight * mix(vec3(1), uTintNow, .5) + vec3(1., .7, .45) * dep * dep * .25;
  o = vec4(col, 1);
}`;

// The black, on its own, coming this way.
export const BLACK = HEAD + ROOMLIGHT + `
uniform float uEye, uNear, uDark, uClose, uLens, uPx, uFront; uniform float uSeen; uniform sampler2D uGrain, uHim;
vec3 him(vec3 d) { vec3 c = room(d, 0.); if (d.z < .1) return c; vec2 q = vec2(-d.x, d.y) / d.z / .62487; float k = smoothstep(1., .93, max(abs(q.x), abs(q.y))); if (k > 0.) { vec3 h = textureLod(uHim, q * .5 + .5, 0.).rgb; c = mix(c, h * h * (1. + 5. * h * h * h) * uPanoGain, k); } return c; }
void main() {
  vec2 p = toP(gl_FragCoord.xy); if (.5 * log(dot(p, p)) > uFront) discard; vec3 ro = vec3(0, uEye, 3.4), at = vec3(0, uEye - .07, 0), f = normalize(at - ro), r = normalize(cross(f, vec3(0, 1, 0))), u = cross(r, f);
  vec3 rd = normalize(f * uLens + r * p.x + u * p.y); vec3 c = vec3(0, 1, uNear); float R = 1.;
  vec3 oc = ro - c; float b = dot(oc, rd), q = dot(oc, oc) - R * R, s = b * b - q; vec3 col = vec3(0); float t = -1.;
  // cloth under one pool of light
  vec3 cloth = vec3(0); if (rd.y < 0.) { float g = -ro.y / rd.y; vec3 P = ro + rd * g; float d = length(P.xz - vec2(0, -.4)); float pool = exp(-d * d * .055) * smoothstep(30., 4., g);
    vec3 v = c - P; float l = length(v), occ = 1. - .92 * clamp(v.y / l, 0., 1.) * R * R / (l * l) * 1.0; vec3 kd = normalize(vec3(-.12, 1., .1)); float bb = dot(v, kd), dd = sqrt(max(0., l * l - bb * bb)); float sh = smoothstep(-.10, .28, (dd - R) / max(bb, .1));
    float nap = texture(uGrain, P.xz * .35).r * .5 + texture(uGrain, P.xz * 1.9).r * .5; cloth = vec3(.012, .19, .075) * pool * occ * (.15 + .85 * sh) * (.72 + .56 * nap) * 2.4; }
  col = cloth * uDark;
  if (s > 0.) { t = -b - sqrt(s); vec3 P = ro + rd * t, n = normalize(P - c), nb = normalize(c - ro), m = normalize(n + nb * dot(n, -nb) * -.0 - (n + nb * dot(n, -nb)) * uClose), rr = reflect(rd, m); float fr = .055 + .945 * pow(1. - max(0., -dot(n, rd)), 5.);
    vec3 e = him(rr); // he is in there
    if (rr.y < 0.) { float g = -P.y / rr.y; vec3 Q = P + rr * g; float pool = exp(-dot(Q.xz, Q.xz) * .05); e = mix(e, vec3(.012, .19, .075) * 2. * pool * uDark, smoothstep(0., -.35, rr.y) * uDark * .85); }
    float cn = canopy(rr, .02) * uCanopy; float a = smoothstep(0., 1., sqrt(s) / (uPx * 2.5));
    vec3 ball = e * (fr * .8 + uSeen) + vec3(cn) * 2.2 * vec3(1., .95, .86) + vec3(.004); col = mix(col, ball, a); }
  o = vec4(col, 1);
}`;

export const DOWN = HEAD + `
uniform sampler2D uTex; uniform vec2 uStep; uniform float uKnee;
void main() { vec2 uv = gl_FragCoord.xy / uRes; vec3 c = texture(uTex, uv).rgb * 4.; c += texture(uTex, uv + uStep).rgb + texture(uTex, uv - uStep).rgb + texture(uTex, uv + uStep * vec2(1, -1)).rgb + texture(uTex, uv - uStep * vec2(1, -1)).rgb; c /= 8.;
  if (uKnee > 0.) { c = min(c, vec3(12.)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uKnee * .5, uKnee * 1.7, l); } o = vec4(c, 1); }`;
export const UP = HEAD + `
uniform sampler2D uTex, uAdd; uniform vec2 uStep; uniform float uK;
void main() { vec2 uv = gl_FragCoord.xy / uRes; vec3 c = vec3(0); for (int i = 0; i < 8; i++) { float t = float(i) * .7853982; c += texture(uTex, uv + uStep * vec2(cos(t), sin(t)) * (i % 2 == 0 ? 2. : 1.4)).rgb; } o = vec4(c / 8. * uK + texture(uAdd, uv).rgb, 1); }`;

export const POST = HEAD + `
uniform sampler2D uScene, uBloom, uTouch; uniform float uGlow, uExp, uFade, uRub, uFringe, uSat, uWhite, uPunch, uFlash; uniform vec2 uPole;
vec3 curve(vec3 x) { x *= uExp; float l = max(x.r, max(x.g, x.b)) + 1e-5, m = l * (1. + l * .18) / (1. + l); vec3 c = x / l * m; return mix(c, vec3(m), smoothstep(1.2, 7., l) * .55); }
void main() {
  vec2 uv = gl_FragCoord.xy / uRes, p = toP(gl_FragCoord.xy); vec2 s = (uv - .5) * uFringe * dot(p, p);
  vec3 c = vec3(texture(uScene, uv + s).r, texture(uScene, uv).g, texture(uScene, uv - s).b);
  // Pressing on a closed eye makes the retina fire: a shimmering net, brightest under the thumb.
  float e = texture(uTouch, uv).z * uRub; if (e > .004) { vec2 q = p - uPole * .5; vec2 L = vec2(log(length(q) + .05), atan(q.y, q.x)); vec2 g = vec2(L.x * 22. - uT * 5., L.y * 16.); float a = sin(g.x + sin(L.y * 8. + uT) * 1.2), b = sin(g.y + uT * 1.7); float net = smoothstep(-.1, .7, a * b) ; float zig = smoothstep(.2, .9, sin(g.x * .5 + abs(fract(g.y * .5) - .5) * 6.));
    vec3 k = mix(vec3(.55, 1., .25), vec3(.75, .25, 1.), .5 + .5 * sin(L.x * 3. - uT * 1.3 + L.y * 2.)); float m = clamp(e * 1.4 - .05, 0., 1.4); c += k * (net * .60 + zig * .40 + .06 + .25 * net * zig) * m * (.75 + .5 * hash(gl_FragCoord.xy + fract(uT) * 91.)); }
  if (uFlash > 0.) { for (int i = 0; i < 2; i++) { vec2 g = p * (5. + 3. * float(i)) + float(i) * 7.3, id = floor(g), f = fract(g) - .5; float h = hash(id + 11.), beat = uT * (.7 + .5 * h) + h * 9., n = floor(beat), k = fract(beat); vec2 at = f - .5 * (vec2(hash(id + n), hash(id - n)) - .5);
    float on = step(.62, hash(id + n * 3.1)) * exp(-k * 9.) * uFlash, r = length(at) + .004; c += vec3(1., .95, .85) * on * (.010 / r + .0022 / (abs(at.x) + .006) * smoothstep(.42, .0, abs(at.y)) + .0022 / (abs(at.y) + .006) * smoothstep(.42, .0, abs(at.x))) * smoothstep(.40, .10, r) * 1.6; } }
  c += texture(uBloom, uv).rgb * uGlow; c = mix(vec3(dot(c, vec3(.3, .55, .15))), c, uSat); c = curve(max(c, 0.)) ;
  c = pow(c, vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), uPunch); float w = uWhite * exp(-.8 * dot(p, p)); c += vec3(w, w * w * .92, w * w * w * .75) * (1. - c); c *= uFade * (1. - .10 * dot(uv - .5, uv - .5) * 2.);
  o = vec4(c + (hash(gl_FragCoord.xy + fract(uT * 7.) * 113.) - .5) * .028, 1);
}`;
