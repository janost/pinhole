import { BONES, PIGMENT } from './forms.js';

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define TAU 6.2831853
#define sat(x) clamp(x, 0., 1.)
`;
const PIGMENTS = `
const vec3 PIG[16] = vec3[16](${PIGMENT.map(c => `vec3(${c.map(x => x.toFixed(3))})`)});
const vec3 INK = vec3(.010,.006,.012);
`;
const HASH = `
uint pcg(uint v){ v = v * 747796405u + 2891336453u; v = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u; return (v >> 22u) ^ v; }
float rnd(inout uint s){ s = pcg(s); return float(s >> 8) / 16777216.; }
vec2 hash2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
`;
// uLight is where the angel burns. uAmb is the light that comes from everywhere.
const LIGHT = `
uniform vec3 uCam, uLight, uLightCol, uAmb, uGlint; uniform float uReach, uT; uniform sampler2D tNoise;
vec3 lamp(vec3 p, vec3 n, float through, out float back){ vec3 l = uLight - p; float d2 = dot(l, l); l /= sqrt(d2) + 1e-4; float c = dot(n, l); back = max(-c, 0.) * through; return uLightCol * (max(c, 0.) * .8 + back + .12) / (1. + d2 / (uReach * uReach)); }
// What gold leaf sees: a warm floor, a bright band and the fire.
vec3 leaf(vec3 p, vec3 n, vec3 v, vec2 uv){
  n = normalize(n + (texture(tNoise, uv).xyz - .5) * .55); vec3 r = reflect(-v, n), l = normalize(uLight - p);
  float band = smoothstep(-.35, .1, r.y) * (1. - .72 * smoothstep(.1, .75, r.y)), hot = pow(sat(dot(r, l)), 6.), spark = pow(sat(dot(r, uGlint)), 22.);
  return vec3(1., .60, .17) * (.10 + .75 * band * dot(uAmb, vec3(.6)) + hot * 1.1 * dot(uLightCol, vec3(.33))) + vec3(1.6, 1.25, .7) * spark * (.35 + dot(uAmb, vec3(.5)));
}
`;
const BONE = `
uniform vec4 uBA[${BONES * 2}], uBB[${BONES * 2}], uRootQ, uRootP; uniform float uMorph, uStir;
vec3 qrot(vec4 q, vec3 v){ vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
vec4 qmul(vec4 a, vec4 b){ return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
vec4 qmix(vec4 a, vec4 b, float t){ return normalize(mix(a, dot(a, b) < 0. ? -b : b, t)); }
// Where a part is: position and scale, and its turn. One for each of the two forms.
${['A', 'B'].map(n => `vec4 hang${n}(vec4 at, inout vec4 q, vec4 bn){
  int i = int(bn.x) * 2, j = int(bn.y) * 2; vec4 p0 = uB${n}[i + 1], q0 = uB${n}[i], p1 = uB${n}[j + 1], q1 = uB${n}[j];
  vec3 p = mix(qrot(q0, at.xyz * p0.w) + p0.xyz, qrot(q1, at.xyz * p1.w) + p1.xyz, bn.z);
  q = qmul(qmix(q0, q1, bn.z), q); return vec4(p, at.w * mix(p0.w, p1.w, bn.z));
}`).join('\n')}
// Between two forms every part takes its own road round, some of them very near your face.
float along(float seed){ float e = sat(uMorph * 1.7 - seed * .7); return e * e * (3. - 2. * e); }
vec4 astray(vec4 p, float e, float seed){
  float m = sin(e * 3.14159) * uStir, a = m * (1.2 + 2.4 * seed); mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a)); p.xy = r * p.xy * (1. + m * (.25 + .9 * fract(seed * 7.))); p.z += m * 46. * (fract(seed * 13.) - .25);
  return p;
}
`;

// How far a petal leans in: shut until uBloom, then breathing from the middle outwards.
const PETAL = `float lean(float phase, float hinge, float t, float bloom){ return (1. - bloom) * (1.25 - .3 * phase) + .10 * sin(t * 1.1 - phase * 11.) * hinge; }
`;

export const FEATHER_V = HEAD + PIGMENTS + BONE + PETAL + `
layout(location = 0) in vec2 aV; layout(location = 1) in vec4 a0; layout(location = 2) in vec4 a1; layout(location = 3) in vec4 a2; layout(location = 4) in vec4 a3; layout(location = 5) in vec4 a4;
layout(location = 6) in vec4 b0; layout(location = 7) in vec4 b1; layout(location = 8) in vec4 b2; layout(location = 9) in vec4 b3; layout(location = 10) in vec4 b4;
uniform mat4 uVP; uniform float uT, uBloom, uDilate, uGust, uAspect; uniform vec3 uPoke;
out vec3 vP, vN, vAlong; out vec2 vU; flat out vec3 vC0, vC1; flat out vec4 vK; // vK: kind, width, ao, seed
void main(){
  vec4 at = a0, q = a1, s = a3; float kind = a2.w, ao = a4.z, seed = a4.w; at = hangA(at, q, a2); vC0 = PIG[int(a4.x)]; vC1 = PIG[int(a4.y)];
  if (uMorph > 0.) {
    float e = along(b4.w); vec4 at2 = b0, q2 = b1; at2 = hangB(at2, q2, b2); at = astray(mix(at, at2, e), e, b4.w); q = qmix(q, q2, e); s = mix(s, b3, e); kind = e < .5 ? kind : b2.w; ao = mix(ao, b4.z, e);
    vC0 = mix(vC0, PIG[int(b4.x)], e); vC1 = mix(vC1, PIG[int(b4.y)], e);
  }
  float L = at.w * uRootP.w; vec3 root = qrot(uRootQ, at.xyz * uRootP.w) + uRootP.xyz; q = qmul(uRootQ, q);
  if (L < 1e-5) { gl_Position = vec4(2., 2., 2., 1.); return; }
  // a hand going past ruffles it
  vec4 c = uVP * vec4(root, 1.); vec2 to = (c.xy / c.w - uPoke.xy) * vec2(uAspect, 1.); float near = c.w > 0. ? exp(-dot(to, to) * 26.) * uPoke.z : 0.;
  float stand = 0.; if (s.z >= 2.) { s.z -= 2.; stand = uDilate * 1.45; } // the iris stands up to let the pupil open
  float phase = s.x, bend = s.y, u = aV.x, v = aV.y, wave = sin(uT * 1.3 + phase * 9. + seed), h = s.z * (.05 * wave + uGust * .22 * sin(uT * 5. + phase * 17. + seed * 6.) + near * .55) + stand;
  if (kind > 3.5) h = s.z * near * .25 + lean(phase, s.z, uT, uBloom);
  if (kind == 2.) { h = s.z * .16 * sin(uT * 2.6 + phase * 40.); L *= 1. + .22 * sin(uT * 3.7 + phase * 91.); }
  float k = bend + near * .4 * s.z, w = s.w, x = v * w * L; k = abs(k) < .01 ? .01 : k;
  float y = L * sin(k * u) / k, z = L * (1. - cos(k * u)) / k - v * v * w * L * .22;
  vec3 d = vec3(0., cos(k * u), sin(k * u)), n = vec3(v * .55, -d.z, d.y);
  if (kind == 2.) x += L * .13 * sin(u * 6. - uT * 5. + phase * 40.) * u;
  float ch = cos(h), sh = sin(h); vec3 p = vec3(x, y * ch - z * sh, y * sh + z * ch); n = vec3(n.x, n.y * ch - n.z * sh, n.y * sh + n.z * ch); d = vec3(0., d.y * ch - d.z * sh, d.y * sh + d.z * ch);
  vP = root + qrot(q, p); vN = qrot(q, n); vAlong = qrot(q, d); vU = vec2(u, v); vK = vec4(kind, w, ao, seed); gl_Position = uVP * vec4(vP, 1.);
}`;

export const FEATHER_F = HEAD + PIGMENTS + LIGHT + `
in vec3 vP, vN, vAlong; in vec2 vU; flat in vec3 vC0, vC1; flat in vec4 vK; out vec4 o; uniform float uFade;
void main(){
  float u = vU.x, v = abs(vU.y), kind = vK.x, w = vK.y, fuzz = 0., h; vec4 nz = texture(tNoise, vec2(u * .9 - v * .32, vK.w * 7.3 + vU.y * .05));
  if (kind < .5) { h = mix(.05, 1., smoothstep(.02, .3, u)) * sqrt(max(0., 1. - pow(max(0., (u - .74) / .26), 2.2))); h *= 1. - .22 * smoothstep(.62, .8, nz.x); }
  else if (kind < 1.5) h = mix(.45, 1., smoothstep(0., .5, u)) * sqrt(max(0., 1. - pow(max(0., (u - .55) / .45), 2.)));
  else if (kind < 2.5) h = sqrt(sin(3.14159 * pow(u, .62))) * (1. - .55 * u);
  else if (kind < 3.5) h = sqrt(max(0., 1. - pow(2. * u - 1., 2.)));
  else h = pow(max(0., sin(3.14159 * pow(u, .6))), .62) * (1. - .12 * smoothstep(.7, .95, u));
  float e = h - v, fw = fwidth(vU.y) + fwidth(h) * .5 + 1e-5, alpha = sat(e / fw + .5) * uFade; if (alpha < .02) discard;
  float far = smoothstep(.10, .45, fw);
  // three flat steps of colour, as a painter would lay them, with ink at the edge
  float s = u + v * .16 + (nz.y - .5) * .06, fu = fwidth(s) + 1e-5; vec3 mid = mix(vC0, vC1, .42) * 1.05, c = mix(vC0, mid, sat((s - .56) / fu + .5)); c = mix(c, vC1, sat((s - .78) / fu + .5));
  float ink = 0., glow = 0.;
  if (kind < 1.5) { if (far < 1.) {
    float b = (u * 1.0 - v * w * 1.5) * 46. / max(w * 5., 1.), fb = fwidth(b), line = abs(fract(b + nz.z * .7) - .5) * 2.; c *= mix(1., .70 + .42 * line, 1. - smoothstep(.25, .9, fb));
    float shaft = sat((.075 * (1.1 - u) - v) / fw + .5) * (1. - far); c = mix(c, vec3(.95, .72, .30), shaft * .85); ink = sat(1. - abs(v - .085 * (1.1 - u)) / max(.035, fw)) * (1. - far) * .7;
    if (kind < .5 && w > .1) { vec2 dd = vec2((fract(u * 13.) - .5) / 13. / w, vU.y) ; float in1 = step(.24, u) * step(u, .56); c = mix(c, PIG[9], in1 * (1. - far) * sat((.13 - length(dd)) / fw + .5)); }
  } } else if (kind < 2.5) { float core = 1. - v / max(h, .01); c = mix(vC0, vC1, smoothstep(.1, .75, core - u * .35)); c = mix(c, vec3(1., .93, .7), smoothstep(.62, .95, core - u * .55)); glow = 1.05 - .5 * u; }
  else if (kind < 3.5) { vec2 g = vec2(u * 2. - 1.05, vU.y * .95) - vec2(.12, -.1); float a = atan(g.y, g.x), r = length(g), sp = fract(r * 1.9 - a / TAU); float fs = fwidth(r) * 1.9 + .03; c = mix(vC1, vC0, smoothstep(.0, .9, u)); ink = (1. - smoothstep(.06, .06 + fs * 1.5, min(sp, 1. - sp))) * smoothstep(.95, .8, r) * .75 * (1. - far); c *= .8 + .35 * smoothstep(.9, .1, abs(sp - .5) * 2.); }
  else { float vein = abs(fract(vU.y * 4.5 * (1.2 - u * .5) + nz.x * .3) - .5) * 2.; c *= mix(1., .78 + .3 * vein, 1. - smoothstep(.1, .3, fw)); c = mix(c, PIG[9], .7 * sat((s - .93) / fu + .5)); }
  float edge = max(.075, fw * 1.1); if (kind < 1.9 || kind > 2.1) ink = max(ink, sat((edge - e) / fw + .5) * mix(.92, .35, far));
  else ink = max(ink, sat((edge * .8 - e) / fw + .5) * .55 * (1. - far));
  vec3 V = normalize(uCam - vP), N = normalize(vN); if (dot(N, V) < 0.) N = -N;
  float back; vec3 l = lamp(vP, N, 1.15, back); float gold = step(.8, vC0.r) * step(vC0.b, .1) * step(.4, vC0.g) * step(vC0.g, .5);
  vec3 lit = c * (uAmb * (.72 + .28 * N.y) * (.62 + .38 * dot(N, V)) + l) ; lit += c * c * back * uLightCol * .5 / (1. + dot(uLight - vP, uLight - vP) / (uReach * uReach));
  if (gold > .5) lit = mix(lit, leaf(vP, N, V, vU * .7 + vK.w), .75);
  float under = kind < 1.9 || kind > 2.1 ? mix(.36, 1.08, smoothstep(.0, .62, u + .10 * v)) : 1.; lit *= under;
  lit = lit * vK.z + c * glow * (1.1 + uLightCol * .5); lit = mix(lit, INK, ink);
  // colour comes off the edge of a feather as it does off a drake's neck
  float rim = pow(1. - abs(dot(N, V)), 3.); lit += rim * .22 * (.5 + .5 * cos(TAU * (vec3(0., .33, .67) + u * .7 + vK.w * .4 + dot(N, V)))) * (uAmb + uLightCol * .25) * step(kind, 1.5) * (1. - ink);
  o = vec4(lit, alpha);
}`;

export const EYE_V = HEAD + PIGMENTS + BONE + PETAL + `
layout(location = 0) in vec2 aV; layout(location = 1) in vec4 a0; layout(location = 2) in vec4 a1; layout(location = 3) in vec4 a2; layout(location = 4) in vec4 a3;
layout(location = 5) in vec4 b0; layout(location = 6) in vec4 b1; layout(location = 7) in vec4 b2; layout(location = 8) in vec4 b3;
uniform mat4 uVP; uniform vec3 uCam, uLook, uPoke, uLight; uniform float uT, uAspect, uWake, uBlink, uBloom, uSmile;
out vec3 vL, vP; flat out vec3 vEye, vGaze, vLid, vSun; flat out vec4 vK, vQ; // vK: kind, open, hue, seed
// An eye that sits on a petal goes where the petal goes: the same length, bend and hinge as the flower gives them.
void ride(inout vec4 at, inout vec4 q, float t){
  float L = (3.4 + 23. * pow(t, 1.15)) * at.w / (.5 + t * 2.1), k = mix(.9, -.5, t), u = .79, h = lean(t, 1. + t * .8, uT, uBloom); k = abs(k) < .01 ? .01 : k; float y = L * sin(k * u) / k, z = L * (1. - cos(k * u)) / k + .02 * L, c = cos(h), s = sin(h);
  at.xyz += qrot(q, vec3(0., y * c - z * s, y * s + z * c)); float a = (h + k * u) * .5; q = qmul(q, vec4(sin(a), 0., 0., cos(a)));
}
void main(){
  vec4 at = a0, q = a1, s = a3; float kind = a2.w, seed = s.x; at = hangA(at, q, a2); vLid = PIG[int(a3.w)]; if (kind == 2.) ride(at, q, s.x);
  if (uMorph > 0.) { float r = fract(seed * 5.7), e = along(r); vec4 at2 = b0, q2 = b1; at2 = hangB(at2, q2, b2); if (b2.w == 2.) ride(at2, q2, b3.x); at = astray(mix(at, at2, e), e, r); q = qmix(q, q2, e); vLid = mix(vLid, PIG[int(b3.w)], e); if (e > .5) { s = b3; kind = b2.w; seed = s.x; } }
  float S = at.w * uRootP.w; vec3 root = qrot(uRootQ, at.xyz * uRootP.w) + uRootP.xyz; q = qmul(uRootQ, q); if (S < 1e-5) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec4 c = uVP * vec4(root, 1.); vec2 to = (c.xy / c.w - uPoke.xy) * vec2(uAspect, 1.); float near = c.w > 0. && S < 4. ? exp(-dot(to, to) * 60.) * uPoke.z : 0.;
  // open < 0: shut until woken. Each blinks when it likes, and all of them blink when you do.
  float own = fract(uT * (.09 + .07 * fract(seed * 9.1)) + seed * 7.), blink = smoothstep(.0, .012, own) * (1. - smoothstep(.02, .045, own)), wave = uBlink - length(root - uRootP.xyz) * .006; blink = max(blink, smoothstep(0., .12, wave) * (1. - smoothstep(.2, .5, wave)));
  float open = s.y < 0. ? smoothstep(0., .25, uWake * 1.3 - fract(seed * 3.3 + .2)) * step(.001, uWake) : s.y; open *= (1. - blink) * (1. - near);
  // darting about, but mostly at you
  float beat = floor(uT * (.7 + .5 * fract(seed * 4.)) + seed * 20.); vec2 dart = fract(sin(vec2(beat * 12.9 + seed * 78., beat * 39.3 + seed * 11.)) * 43758.5) - .5; vec4 inv = vec4(-q.xyz, q.w);
  vec3 g = normalize(qrot(inv, uLook - root)); g.xy += dart * .16; g.z = max(g.z, .25); g = normalize(vec3(g.xy, g.z)); float lim = length(g.xy); if (lim > .55) g = normalize(vec3(g.xy / lim * .55, .835)); vGaze = g;
  vec3 l = vec3(aV * vec2(1.06, .92), .34 * (1. - dot(aV, aV) * .72)); vEye = qrot(inv, uCam - root) / S; vSun = normalize(qrot(inv, uLight - root + vec3(0., 4., 9.)));
  vL = l; vP = root + qrot(q, l * S); vK = vec4(kind, open, s.z, seed); vQ = q; gl_Position = uVP * vec4(vP, 1.);
}`;

export const EYE_F = HEAD + PIGMENTS + LIGHT + `
in vec3 vL, vP; flat in vec3 vEye, vGaze, vLid, vSun; flat in vec4 vK, vQ; out vec4 o; uniform float uPupil, uFade, uSmile;
vec3 qrot(vec4 q, vec3 v){ vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
vec3 hueOf(float h){ return h < .25 ? mix(vec3(.62, .25, .02), vec3(.95, .50, .05), h * 4.) : h < .5 ? vec3(.10, .34, .13) : h < .8 ? vec3(.03, .20, .55) : vec3(.36, .06, .30); }
void main(){
  vec2 p = vL.xy; float px = fwidth(p.x) + fwidth(p.y) + 1e-5, x2 = min(1., p.x * p.x / .74), arch = 1. - x2;
  float skin = .80 * sqrt(max(0., 1. - p.x * p.x / 1.02)) * (.72 + .28 * arch), alpha = sat((skin - abs(p.y)) / px * 1.6 + .5) * uFade; if (alpha < .02) discard;
  float open = vK.y, top = arch * mix(-.12, .56, open), low = -arch * mix(.14, .40, open); low = mix(low, arch * .16, uSmile * .8);
  float hole = min(top - p.y, p.y - low) * step(x2, .999), far = smoothstep(.06, .3, px);
  vec3 N = qrot(vQ, normalize(vec3(p * .7, 1.))), V = normalize(uCam - vP); float back; vec3 l = lamp(vP, N, .4, back);
  // the lid: gold or paint, a crease, and lashes drawn in ink
  bool leafy = vLid.r > .8 && vLid.b < .1; vec3 c = leafy ? leaf(vP, N, V, p * .4 + vK.w) * 1.1 : vLid * (uAmb + l);
  float crease = abs(p.y - (top + .13 * arch + .02)), a = atan(p.y + .2, p.x), lash = abs(fract(a * 5.2) - .5) * 2.; float ink = sat((.022 - crease) / px + .5) * .8 * step(0., p.y);
  ink = max(ink, sat((lash - .74) * 3.) * smoothstep(.02, .06, p.y - top) * smoothstep(top + .30, top + .2, p.y) * (1. - far)); ink = max(ink, sat((.05 - (skin - abs(p.y))) / px + .5) * .9 * (1. - .5 * far));
  c = mix(c, INK, ink * (1. - .6 * far));
  float show = sat(hole / px + .5);
  if (show > .0 && open > .02) {
    // the ball behind the opening
    vec3 rd = normalize(vL - vEye), ce = vec3(0., 0., -.42), oc = vL - ce; float R = .70, b = dot(oc, rd), disc = b * b - dot(oc, oc) + R * R; vec3 n = disc > 0. ? normalize(oc + rd * (-b - sqrt(disc))) : normalize(oc);
    float cg = dot(n, vGaze), r = sqrt(max(0., 2. - 2. * cg)), fr = fwidth(r) + 1e-4; vec3 gx = normalize(cross(vec3(0., 1., 0.), vGaze)), gy = cross(vGaze, gx); vec2 g = vec2(dot(n, gx), dot(n, gy)); float an = atan(g.y, g.x);
    float lim = .50, pupil = lim * uPupil * (.92 + .1 * sin(uT * 1.7 + vK.w * 30.)), slit = vK.x == 1. ? max(abs(g.x) * .78, abs(g.y) * 2.3) : r;
    vec3 white = mix(vec3(.86, .79, .66), vec3(.80, .34, .22), smoothstep(.45, 1.05, r) * .55); float vein = textureLod(tNoise, vec2(an * .31831, r * .35 + vK.w), 0.).y; white = mix(white, vec3(.62, .05, .03), smoothstep(.62, .68, vein) * smoothstep(.55, .95, r) * .55 * (1. - far));
    vec3 h = hueOf(vK.z); float fib = textureLod(tNoise, vec2(an * 1.27324, r * .55 + vK.w * 3.), 0.).x, ir = r / lim; vec3 iris = mix(h * 1.9 + vec3(.22, .13, .0), h, smoothstep(.35, .75, ir)); iris *= .55 + 1.0 * fib; iris = mix(iris, vec3(1., .72, .2) * 1.1, smoothstep(.12, 0., abs(ir - uPupil - .09 - fib * .09)) * .75); iris *= 1. - .85 * smoothstep(.82, 1., ir);
    c = mix(white, iris, sat((lim - r) / fr + .5)); c = mix(c, vec3(.004), sat((pupil - slit) / fr + .5));
    float shade = smoothstep(-.02, .30, top - p.y) * .75 + .25; vec3 nw = qrot(vQ, n); c *= (uAmb * 1.15 + lamp(vP, nw, .3, back) + .05) * shade * smoothstep(-.05, .1, p.y - low + .05);
    vec3 hv = normalize(vSun - rd); float sp = pow(sat(dot(n, hv)), 260.) * 5. + pow(sat(dot(n, normalize(vec3(-.35, .5, 1.) - rd))), 420.) * 3.; c += sp * (uLightCol * .6 + uAmb * .8 + .12);
    c = mix(c, INK, sat((.035 + .03 * step(0., p.y) - hole) / px + .5) * .95 * (1. - .4 * far)); 
    o = vec4(mix(vLid * .2, c, show), alpha); return;
  }
  // shut: one line
  c = mix(c, INK, sat((.03 - abs(p.y - (top + low) * .5)) / px + .5) * step(x2, .95)); o = vec4(c, alpha);
}`;

export const WHEEL_V = HEAD + `
layout(location = 0) in vec2 aV; uniform mat4 uVP; uniform vec4 uQ, uP; uniform vec3 uSize; // radius, depth, height
out vec3 vP, vN; out vec2 vU; out float vFace;
vec3 qrot(vec4 q, vec3 v){ vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
void main(){
  float a = aV.x * 6.2831853, b = aV.y * 6.2831853; vec2 s = vec2(cos(b), sin(b)), e = sign(s) * pow(abs(s), vec2(.42)); vec3 d = vec3(cos(a), sin(a), 0.);
  vec3 p = d * (uSize.x + e.x * uSize.z) + vec3(0., 0., e.y * uSize.y), n = d * s.x + vec3(0., 0., s.y); vec2 m = sign(s) * pow(abs(s), vec2(1.6)); n = normalize(d * m.x + vec3(0., 0., m.y));
  vP = qrot(uQ, p * uP.w) + uP.xyz; vN = qrot(uQ, n); vU = vec2(a * uSize.x, aV.y); vFace = e.x * .5 + .5; gl_Position = uVP * vec4(vP, 1.);
}`;
export const WHEEL_F = HEAD + PIGMENTS + LIGHT + `
in vec3 vP, vN; in vec2 vU; in float vFace; out vec4 o; uniform sampler2D tScript; uniform float uScript, uFade; uniform vec3 uSize;
void main(){
  vec3 N = normalize(vN), V = normalize(uCam - vP); float back; vec3 l = lamp(vP, N, 0., back); vec3 c = leaf(vP, N, V, vU * vec2(.11 / uSize.z, 1.)) + vec3(.9, .5, .12) * (l * .35 + uAmb * .12);
  float edge = abs(vFace - .5) * 2., w = fwidth(vFace) * 2. + 1e-4; float ink = sat((.05 - abs(edge - .80)) / w + .3) * .8;
  if (uScript > .5) { vec2 uv = vec2(-vU.x / (TAU * uSize.x), .5 - (vFace - .5) * 1.35); vec3 en = PIG[0]; float t = uv.y > 0. && uv.y < 1. ? texture(tScript, uv).r : 0.; vec3 blue = PIG[0] * (uAmb * 1.5 + l) + pow(sat(dot(reflect(-V, N), uGlint)), 30.) * .4; if (edge < .8) c = mix(blue, c * 1.25, t); }
  else { float n = floor(uSize.x * 5.), a = vU.x / (TAU * uSize.x) * n * 3.; vec2 g = vec2(fract(a) - .5, (vFace - .5) * uSize.z * 9.); float r = length(g), f = fwidth(vU.x) / uSize.x * n * .5 + 1e-3; ink = max(ink, sat((.07 - abs(r - .30)) / f + .4) * .7 * (1. - smoothstep(.15, .5, f))); }
  c = mix(c, INK, ink); o = vec4(c, uFade);
}`;

export const LUMP_V = HEAD + `
layout(location = 0) in vec3 aV; uniform mat4 uVP; uniform vec4 uQ, uP; uniform vec3 uSize; out vec3 vP, vN, vL;
vec3 qrot(vec4 q, vec3 v){ vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
void main(){ vL = aV; vP = qrot(uQ, aV * uSize * uP.w) + uP.xyz; vN = qrot(uQ, normalize(aV / uSize)); gl_Position = uVP * vec4(vP, 1.); }`;
export const LUMP_F = HEAD + PIGMENTS + LIGHT + `
in vec3 vP, vN, vL; out vec4 o; uniform float uColour, uKind, uFade;
void main(){
  vec3 N = normalize(vN), V = normalize(uCam - vP), c = PIG[int(uColour)]; float back; vec3 l = lamp(vP, N, 0., back);
  if (uKind > .5) { // the great eye: white, veined in lake
    float a = atan(vL.y, vL.x), r = acos(clamp(vL.z, -1., 1.)); vec2 uv = vec2(a * .95493, r * .32); float w = textureLod(tNoise, uv, 0.).x, v1 = abs(textureLod(tNoise, uv + w * .09, 0.).y - .5), v2 = abs(textureLod(tNoise, uv * 3. + w * .13, 0.).z - .5), f = smoothstep(.55, 1.15, r);
    c = mix(vec3(.90, .84, .72), vec3(.88, .50, .38), f * .55); c = mix(c, vec3(.55, .02, .03), (smoothstep(.022, .004, v1) + .6 * smoothstep(.02, .004, v2)) * smoothstep(.6, .9, r) * .8); c = mix(c, vec3(.002), smoothstep(.50, .42, r));
    float sp = pow(sat(dot(reflect(-V, N), normalize(vec3(-.25, .55, 1.)))), 180.); o = vec4(c * (uAmb * (.8 + .3 * N.y) + l) * vec3(1.5, 1.6, 1.7) + sp * 1.5, uFade); return;
  }
  float rim = pow(1. - sat(dot(N, V)), 3.); c *= .8 + .4 * texture(tNoise, vL.xy * .4 + vL.z * .3).x; c = c * (uAmb * (.7 + .3 * N.y) + l) + rim * uLightCol * .10 * sat(dot(N, normalize(uLight - vP)) + .5) * (.3 + c); o = vec4(c, uFade);
}`;

/* ── the field ── */

const FIELD = `
uniform vec4 uFlock[8]; // x, z, size, 1 if it is there
float land(vec2 p){ float d = max(0., -p.y); return -.0021 * d * d / (1. + d * .03) - .0012 * p.x * p.x / (1. + abs(p.x) * .03) + .10 * sin(p.x * .31 + 1.) * sin(p.y * .27) + .03 * sin(p.x * 1.1 + p.y * .9); }
float shade(vec3 p){ vec2 l = normalize(p.xz - uLight.xz); float s = 1.; for (int i = 0; i < 8; i++) { vec2 d = p.xz - uFlock[i].xy; float z = uFlock[i].z, a = dot(d, l) / z, c = (d.x * l.y - d.y * l.x) / z; s *= 1. - .82 * uFlock[i].w * exp(-c * c * 11.) * smoothstep(-.45, .05, a) * exp(-max(a, 0.) * .55); } return s; }
`;
export const LAND_V = HEAD + LIGHT + FIELD + `
layout(location = 0) in vec2 aV; uniform mat4 uVP; out vec3 vP, vN;
void main(){ float r = 1.2 * pow(60., aV.y) - 1.1, a = (aV.x - .5) * 3.4; vec2 p = vec2(sin(a), -cos(a)) * r; float h = land(p), e = .05 + r * .02; vP = vec3(p.x, h, p.y); vN = normalize(vec3(h - land(p + vec2(e, 0.)), e, h - land(p + vec2(0., e)))); gl_Position = uVP * vec4(vP, 1.); }`;
export const LAND_F = HEAD + PIGMENTS + LIGHT + FIELD + `
in vec3 vP, vN; out vec4 o;
void main(){ vec4 n = texture(tNoise, vP.xz * .13), m = texture(tNoise, vP.xz * .9); vec3 c = mix(vec3(.006, .030, .016), vec3(.03, .11, .035), n.x * m.y * 1.7); float back; vec3 l = uLight - vP; float d2 = dot(l, l); l /= sqrt(d2);
  float g = .25 + max(0., dot(normalize(vN + (m.xyz - .5) * .8), l)); o = vec4(c * (uAmb * .9 + uLightCol * g * shade(vP) * 1.6 / (1. + d2 / (uReach * uReach))), 1.); }`;
export const GRASS_V = HEAD + HASH + PIGMENTS + LIGHT + FIELD + `
layout(location = 0) in vec2 aV; uniform mat4 uVP; uniform float uGust, uWide; out vec3 vC; out float vH;
void main(){
  uint s = uint(gl_InstanceID) * 7u + 11u; float a = (rnd(s) - .5) * uWide, r = 1.7 * pow(32., pow(rnd(s), .8)); vec2 p = vec2(sin(a), -cos(a)) * r; float h = (.09 + .17 * rnd(s) * rnd(s)) * (1. + r * .012), turn = rnd(s) * TAU, tint = rnd(s), lean = (rnd(s) - .5) * .9;
  float clump = texture(tNoise, p * .07).y; h *= .55 + 1.1 * clump; float u = aV.x, sway = lean + .13 * sin(uT * 1.1 + p.x * .6 + p.y * .4) + uGust * .5 * sin(uT * 4. - r * .7 + tint * 2.); vec3 side = vec3(cos(turn), 0., sin(turn));
  vec3 q = vec3(p.x, land(p), p.y) + side * aV.y * (.0045 + r * .0011) * (1. - u * u) + vec3(side.z * u * u * h * sway, h * u * (1. - .25 * sway * sway * u), -side.x * u * u * h * sway);
  vec3 c = mix(vec3(.012, .07, .03), mix(vec3(.05, .24, .05), vec3(.23, .30, .04), tint * tint), u); vec3 l = uLight - q; float d2 = dot(l, l), sh = shade(vec3(p.x, 0., p.y));
  vC = c * (uAmb * (.35 + .6 * u) + uLightCol * (.25 + 1.7 * u * u) * sh / (1. + d2 / (uReach * uReach))); vH = u; gl_Position = uVP * vec4(q, 1.);
}`;
export const GRASS_F = HEAD + `in vec3 vC; in float vH; out vec4 o; void main(){ o = vec4(vC, 1.); }`;
// The thousand flowers of a tapestry's ground.
export const BLOOM_V = HEAD + HASH + PIGMENTS + LIGHT + FIELD + `
layout(location = 0) in vec2 aV; uniform mat4 uVP; uniform float uWide, uGust; uniform vec3 uRight, uUp; out vec2 vU; flat out vec3 vC, vM, vL; flat out float vN;
void main(){
  uint s = uint(gl_InstanceID) * 13u + 5u; float a = (rnd(s) - .5) * uWide, r = 2.1 * pow(13., rnd(s)); vec2 p = vec2(sin(a), -cos(a)) * r; float h = .10 + .16 * rnd(s), z = (.021 + .022 * rnd(s)) * (1. + r * .03), k = rnd(s), tilt = .55 + .4 * rnd(s), spin = rnd(s) * TAU;
  vec3 q = vec3(p.x, land(p) + h, p.y) + uRight * (.02 * sin(uT * 1.1 + p.x * .6 + p.y * .4) + uGust * .06 * sin(uT * 4. - r * .7)); vec2 v = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * aV; vU = aV; vN = floor(4. + rnd(s) * 5.);
  q += (uRight * v.x + uUp * v.y * tilt) * z; vC = PIG[k < .28 ? 9 : k < .46 ? 2 : k < .6 ? 5 : k < .74 ? 11 : k < .88 ? 1 : 8]; vM = k < .46 ? PIG[5] : PIG[9]; vec3 l = uLight - q; vL = uAmb * .9 + uLightCol * 1.25 * shade(vec3(p.x, 0., p.y)) / (1. + dot(l, l) / (uReach * uReach)); gl_Position = uVP * vec4(q, 1.);
}`;
export const BLOOM_F = HEAD + `in vec2 vU; flat in vec3 vC, vM, vL; flat in float vN; out vec4 o;
void main(){ float r = length(vU), a = atan(vU.y, vU.x), p = abs(cos(a * vN * .5)), h = .55 + .42 * sqrt(p), f = fwidth(r) + 1e-4, al = sat((h - r) / f + .5); if (al < .05) discard; vec3 c = vC * (.55 + .6 * r); c = mix(c, vec3(.01), sat((.12 - abs(h - r)) / f) * .5 * (1. - smoothstep(.1, .5, f))); c = mix(c, vM, sat((.27 - r) / f + .5)); o = vec4(c * vL, al); }`;

/* ── heaven ── */

export const SKY_V = HEAD + `void main(){ gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 1., 1.); }`;
export const SKY_F = HEAD + PIGMENTS + HASH + `
uniform vec2 uRes; uniform vec3 uRx, uRy, uRz, uCx, uCy, uCz, uGlint, uGround; uniform float uT, uFlow, uSpin, uOpen, uDay, uGlow; uniform vec4 uShape; uniform vec3 uSet[6]; uniform float uKind[6]; uniform sampler2D tNoise; out vec4 o;
// uShape: stretch across, stretch up, lobes, how deep they are cut
#define PER 3.3
float steep(float c, float cut, float n){ float g = cut * c / sqrt(max(.02, 1. - c * c)) * n * .31831 / PER; return min(5., sqrt(1. + g * g)); } // how much a scallop's slope squeezes a pixel
float lobe(float id, float phi, out float c){ float m = mod(id, 3.), n = uShape.z + m * 6., dir = mod(id, 2.) * 2. - 1.; float a = phi / TAU * n + dir * (uSpin * (1. + m * .4)) + id * .37; c = fract(a) * 2. - 1.; return id - uShape.w * (.55 + .45 * mod(id * 1.7, 1.)) * sqrt(max(0., 1. - c * c)); }
vec3 gild(vec2 uv, float shine){ vec3 n = textureLod(tNoise, uv, 0.).xyz; return vec3(1., .58, .15) * (.34 + .5 * n.x + shine) + vec3(.9, .7, .4) * pow(sat(.5 + .5 * sin((n.y * 7. + uGlint.x * 5. + uGlint.y * 4.))), 7.) * .45; }
vec3 band(float id, float d, float c, float phi, float rho, float f){
  int k = int(mod(id, 6.)); vec3 m = uSet[k], w = PIG[9]; float kind = uKind[k]; vec4 n = textureLod(tNoise, vec2(phi * .95493 + id * .3, rho * 1.6), 0.); m *= .72 + .56 * n.x; vec3 col;
  if (kind < .5) { col = mix(m, mix(m, w, .30), sat((.56 - d) / f + .5)); col = mix(col, mix(m, w, .58), sat((.33 - d) / f + .5)); col = mix(col, w * (.85 + .3 * n.y), sat((.13 - d) / f + .5)); }
  else if (kind < 1.5) { col = gild(vec2(phi * .95493 * 2., rho * 3.) + id, .12); float q = length(vec2(c * .62, (d - .34) * 2.)); col = mix(col, INK, sat((.05 - abs(q - .3)) / f * .6 + .4) * .75); col = mix(col, m, sat((.18 - q) / f + .5)); col = mix(col, m, sat((.13 - d) / f + .5)); }
  else if (kind < 2.5) { col = m; vec2 g = vec2((fract(c * 1.5 + .5) - .5) * .5, d - .3); col = mix(col, w, sat((.085 - length(g)) / f + .5)); col = mix(col, w * .9, sat((.035 - abs(d - .13)) / f + .5)); col = mix(col, gild(vec2(phi, rho), .1), sat((.03 - abs(d - .5)) / f + .5)); }
  else if (kind < 3.5) { float z = abs(fract(c * 2. + .13 * sin(d * 9. - uT * .6)) - .5) * 4. - 1.; col = mix(m, mix(m, PIG[5], .85), sat(z / (f * 5.) + .5)); col = mix(col, w, sat((.10 - d) / f + .5)); }
  else { col = m; vec2 g = vec2(c * .55, (d - .42) * 1.); float a = atan(g.y, g.x), r = length(g); col = mix(col, gild(g + id, .3), sat((.27 - r * (1. + .75 * (.5 - .5 * cos(a * 8.)))) / f + .5)); col = mix(col, mix(m, w, .5), sat((.12 - d) / f + .5)); }
  return mix(col, INK, sat((.035 + f * .5 - d) / f + .3) * .9);
}
vec3 night(vec3 d){
  float h = d.y; vec4 n = texture(tNoise, vec2(atan(d.x, -d.z) * .8, h * 2.4)); vec3 c = mix(vec3(.030, .085, .21), vec3(.006, .013, .085), smoothstep(-.02, .42, h)); c = mix(c, vec3(.24, .15, .16), smoothstep(.10, -.03, h) * .55); c *= .72 + .5 * n.x; c *= mix(1., .55, smoothstep(.4, .9, h));
  vec2 p = vec2(atan(d.x, -d.z), asin(clamp(h, -1., 1.))) * vec2(15., 16.); vec2 i = floor(p), r = hash2(i + 7.), q = p - i - .25 - r * .5; float z = mix(.05, .17, r.x * r.x * r.y + .15), a = atan(q.y, q.x), l = length(q), f = fwidth(p.y) + 1e-4;
  float star = sat((z - l * (1. + 1.2 * (.5 - .5 * cos(a * 8.)))) / f + .5) * step(.35, r.y); vec3 t = normalize(vec3(r - .5, 1.)); float glint = .35 + 2.6 * pow(sat(dot(t, uGlint)), 40.) + .25 * sin(uT * (.5 + r.x) + r.y * 40.); return mix(c, vec3(1., .66, .22) * glint, star * smoothstep(.02, .14, h));
}
// two ridges, and the town that this was meant for
vec3 hills(vec3 d, vec3 c){
  float a = atan(d.x, -d.z), f = fwidth(d.y) + 1e-4, r1 = .035 + .020 * sin(a * 5. + 1.) + .008 * sin(a * 17.) , r2 = -.004 + .012 * sin(a * 4. + 4.) + .003 * sin(a * 23.); vec3 lit = uGround; float tc = fract(a * 58. + .3 * sin(a * 31.)) * 2. - 1.; r2 += .0085 * sqrt(max(0., 1. - tc * tc)) * (.35 + .65 * smoothstep(-.2, .5, sin(a * 13. + 2.)));
  float g = (a - .66) * 46., tower = -1.; vec2 id = vec2(floor(g), 0.), rr = hash2(id + 3.); float in1 = step(abs(g), 5.), x = fract(g) - .5; if (in1 > .5) { float top = .030 + .026 * rr.x + .004 * step(.0, sin(g * 25.)); if (rr.y > .6) top += .018 * (1. - abs(x) * 2.); tower = top + r1 - .035; }
  c = mix(c, vec3(.018, .035, .075) + lit * vec3(.10, .12, .17), sat((max(r1, tower) - d.y) / f + .5)); if (in1 > .5 && d.y > r1 - .004) { vec2 w = vec2(fract(g * 3.) - .5, fract(d.y * 130.) - .5); vec2 hh = hash2(vec2(floor(g * 3.), floor(d.y * 130.))); c += vec3(1.3, .62, .16) * step(.62, hh.x) * sat((.24 - max(abs(w.x), abs(w.y) * .7)) * 6.) * step(d.y, tower - .008); }
  vec3 wood = mix(vec3(.006, .018, .022) + lit * vec3(.035, .07, .045), vec3(.030, .055, .085) + lit * vec3(.16, .15, .13), smoothstep(-.004, -.075, d.y - r2 * .5) * (.75 + .5 * texture(tNoise, vec2(a * 1.5, d.y * 9.)).x)); return mix(c, wood, sat((r2 - d.y) / f + .5));
}
void main(){
  vec2 s = gl_FragCoord.xy / uRes * 2. - 1.; vec3 d = normalize(uRz + uRx * s.x + uRy * s.y); vec3 c = vec3(0.); float z = dot(d, uCz), out1 = 1.;
  if (uOpen > .001 && z > .02) {
    vec2 q = vec2(dot(d, uCx), dot(d, uCy)) / z / uShape.xy; float rho = length(q) + 1e-5, phi = atan(q.y, q.x), x0 = log(rho / .08) * PER, x = x0 - uFlow, edge, cc; float f = (length(vec2(dFdx(q.x), dFdy(q.x))) + length(vec2(dFdx(q.y), dFdy(q.y)))) * .55 / rho * PER + 1e-4;
    // the torn edge of the night lies over all of it
    float n = 34., a = phi / TAU * n - uSpin * .5; cc = fract(a) * 2. - 1.; float fh = f * steep(cc, .42, n); float hem = log(uOpen / .08) * PER - .42 * sqrt(max(0., 1. - cc * cc)), od = x0 - hem;
    if (od < 0.) {
      float id = floor(x) + 1., e = lobe(id, phi, cc), up, uc; if (x < e) { up = e; id -= 1.; e = lobe(id, phi, cc); } else up = lobe(id + 1., phi, uc);
      vec3 h = band(id, x - e, cc, phi, rho, f * steep(cc, uShape.w, uShape.z + 6.)); h *= mix(.34, 1., smoothstep(0., .42, up - x)); h *= mix(.25, 1., smoothstep(0., .5, -od));
      // light falls outward from the middle, in rays
      float ray = textureLod(tNoise, vec2(phi * 1.27324 + uT * .004, .13), 0.).x * textureLod(tNoise, vec2(phi * .95493 - uT * .006, .63), 0.).y; h *= .30 + 1.05 / (1. + rho * rho * 2.6) + uGlow * smoothstep(.17, .5, ray) * .8 / (1. + rho * 1.6); h += vec3(1.3, .85, .35) * uGlow * .55 * exp(-rho * rho * 26.);
      c = h * uDay; out1 = 0.;
    } else { c = night(d); out1 = 0.; vec3 rim = mix(gild(q * 2., .25), PIG[9], sat((.035 - abs(od - .165)) / fh + .5)); c = mix(c * mix(1., .50 + 1.1 * exp(-od * 1.3), sat(uDay)), rim * uDay, sat((.26 - od) / fh + .5)); c = mix(c, INK, sat((.03 - abs(od - .26)) / fh + .5)); c = mix(c, INK, sat((.03 - od) / fh + .5)); }
  }
  if (out1 > .5) c = night(d);
  c = d.y < .10 ? hills(d, c) : c; o = vec4(min(c, 12.), 1.);
}`;

/* ── the multitude ── */

export const HOST_V = HEAD + HASH + `
layout(location = 0) in vec2 aV; uniform mat4 uVP; uniform vec3 uRight, uUp, uCx, uCy, uCz, uCam; uniform vec3 uPoke, uRipple; uniform float uT, uHost, uAspect; out vec2 vU; flat out vec4 vK; flat out float vLit;
// Rings within rings, as Dante was shown them: a white rose with everybody sitting in it. The first few thousand are only motes, far behind.
uniform float uMotes;
void main(){
  int id = gl_InstanceID - int(uMotes); uint s = uint(gl_InstanceID) * 5u + 3u; float a = rnd(s), b = rnd(s), c = rnd(s), e = rnd(s), rho, ang, size, t, row; 
  if (id < 0) { t = b; row = floor(e * 4.); rho = .16 * pow(14., t); ang = a * TAU + uT * (.03 + .05 * c) * (row > 1.5 ? 1. : -1.) + .25 * sin(uT * .2 + t * 20.); size = rho * mix(.012, .022, c); }
  else { float j = float(id / 120), m = float(id % 120), half1 = mod(m, 2.), dir = mod(j, 2.) * 2. - 1.; t = j / 13.; row = j; rho = .19 * pow(1.215, j + half1 * .5 + .10 * sin(m * .5236 + uT * .7 * dir)); ang = (m * .5) / 60. * TAU + dir * uT * mix(.10, .035, t); size = rho * .066; c = fract(m * .05 + j * .13); e = 0.; }
  float come = sat(uHost * 2.1 - t * 1.05 - e * .06); come = 1. - pow(1. - come, 3.); float far = mix(420., 130., t);
  vec2 o2 = vec2(cos(ang), sin(ang)), v = aV.x * vec2(o2.y, -o2.x) - aV.y * o2; vec2 q = o2 * rho * mix(1.9, 1., come) + v * size * come; vec3 p = uCam + (uCz + uCx * q.x + uCy * q.y) * far;
  // they lean out to look at a hand, and a touch goes through them like a ring in water
  vec4 m = uVP * vec4(uCam + (uCz + (uCx * o2.x + uCy * o2.y) * rho) * far, 1.); vec2 at = m.xy / max(m.w, .01), d1 = (at - uPoke.xy) * vec2(uAspect, 1.), d2 = (at - uRipple.xy) * vec2(uAspect, 1.); float ring = length(d2) - uRipple.z * 1.1; vLit = exp(-dot(d1, d1) * 16.) * uPoke.z * .7 + exp(-ring * ring * 60.) * exp(-uRipple.z * .8) * 1.4 * step(uRipple.z, 5.);
  p += (uCx * v.x + uCy * v.y) * size * come * far * vLit * .55;
  float fl = abs(fract(uT * .42 + c) * 2. - 1.) * 2.999; vK = vec4(floor(fl), mod(row, 4.), id < 0 ? 1.4 : t, c); vU = aV * .5 + .5; gl_Position = uVP * vec4(p, 1.); gl_Position.z = gl_Position.w * .9999; if (come <= 0.) gl_Position = vec4(2., 2., 2., 1.);
}`;
export const HOST_F = HEAD + `in vec2 vU; flat in vec4 vK; flat in float vLit; uniform sampler2D tAngels; uniform float uDay; out vec4 o;
void main(){ vec4 c = texture(tAngels, (vU * .97 + .015 + vK.xy) / vec2(4.)); if (c.a < .1) discard; vec3 l = c.rgb / c.a; l = l * l * (1.05 - .30 * vK.z + .2 * vK.w) * (mod(vK.y, 2.) < .5 ? 1.05 : .72) * (1. + vLit); o = vec4(l * uDay, c.a); }`;

/* ── afterwards ── */

export const POST_V = HEAD + `out vec2 vU; void main(){ vU = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vU * 2. - 1., 0., 1.); }`;
export const DOWN_F = HEAD + `in vec2 vU; out vec4 o; uniform sampler2D tIn; uniform vec2 uPx; uniform float uKnee;
void main(){ vec3 c = texture(tIn, vU).rgb * 4.; for (int i = 0; i < 4; i++) c += texture(tIn, vU + vec2(i & 1, i >> 1) * uPx * 2. - uPx).rgb * 1.; c /= 8.; if (uKnee > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uKnee, uKnee * 3.2, l); } o = vec4(min(c, 8.), 1.); }`;
export const UP_F = HEAD + `in vec2 vU; out vec4 o; uniform sampler2D tIn, tAdd; uniform vec2 uPx; uniform float uGain;
void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) c += texture(tIn, vU + (vec2(i & 1, i >> 1) * 2. - 1.) * uPx * .75).rgb; o = vec4(texture(tAdd, vU).rgb + c * .25 * uGain, 1.); }`;
export const RAYS_F = HEAD + `in vec2 vU; out vec4 o; uniform sampler2D tIn; uniform vec2 uSun; uniform float uStep;
void main(){ vec2 d = (uSun - vU) * uStep; vec3 c = vec3(0.); float w = 1., s = 0.; vec2 p = vU; for (int i = 0; i < 12; i++) { c += texture(tIn, p).rgb * w; s += w; w *= .93; p += d; } o = vec4(c / s, 1.); }`;

// Closed eyes show the shapes that the cortex makes by itself. Klüver sorted them into tunnels, spirals, lattices and cobwebs in 1926;
// each is plain stripes or hexagons in the brain, and the eye's map of the world (a logarithm) bends them into this.
const LIDS = `
uniform vec2 uGaze;
vec3 phosphene(vec2 p, float t, float deep){
  vec2 m = p - uGaze * .35 - .12 * vec2(sin(t * .23), cos(t * .31)); float r = length(m) + .012, lr = log(r), th = atan(m.y, m.x), k = floor(t / 7.), e = smoothstep(.55, 1., fract(t / 7.));
  float turnA = mod(k, 4.), turnB = mod(k + 1., 4.); vec4 wa = turnA < .5 ? vec4(1., 1., 1., 0.) : turnA < 1.5 ? vec4(1.5, .15, .15, .5) : turnA < 2.5 ? vec4(.2, 1., .2, 1.4) : vec4(.9, .9, .1, 1.), wb = turnB < .5 ? vec4(1., 1., 1., 0.) : turnB < 1.5 ? vec4(1.5, .15, .15, .5) : turnB < 2.5 ? vec4(.2, 1., .2, 1.4) : vec4(.9, .9, .1, 1.), w = mix(wa, wb, e);
  float flow = t * .9, f = w.x * cos(5. * lr * 1.73 + 5. * th - flow) + w.y * cos(5. * lr * 1.73 - 5. * th - flow * 1.2) + w.z * cos(10. * th + .3 * sin(t * .4)) + w.w * cos(10. * lr - flow * 1.7); f /= dot(w, vec4(1.));
  float g = cos(15. * lr * 1.73 + 15. * th - flow * 2.) + cos(15. * lr * 1.73 - 15. * th - flow * 2.4) + cos(30. * th); float v = f + g * .10 * deep, line = 1. - smoothstep(0., .16, abs(fract(v * 2.6 - t * .11) - .5));
  vec3 c = .5 + .5 * cos(TAU * (vec3(0., .36, .62) + v * .55 + lr * .16 - t * .035)); c *= c; c = mix(c * vec3(1., .5, .8), vec3(1., .72, .25), line * .7); c *= .16 + 1.1 * smoothstep(-.35, .75, f); float iris = smoothstep(.72, .80, f) * smoothstep(.2, 1., deep); c = mix(c, vec3(.0), iris); return c * smoothstep(.0, .12, r);
}`;
export const FINAL_F = HEAD + LIDS + `in vec2 vU; out vec4 o; uniform sampler2D tScene, tBloom, tRays, tText, tNoise; uniform vec2 uRes, uSun; uniform vec3 uWarm; uniform vec4 uSay; uniform float uT, uLid, uDeep, uRayGain, uBloomGain, uGrain, uDark, uGoldX;
vec3 film(vec3 x){ x *= 1.12; return x * (2.4 * x + .05) / (x * (2.2 * x + .60) + .14); }
void main(){
  vec2 q = vU * 2. - 1.; float asp = uRes.x / uRes.y; vec2 p = q * vec2(asp, 1.); vec3 c = vec3(0.);
  if (uLid < .999) { c = texture(tScene, vU).rgb; c += texture(tBloom, vU).rgb * uBloomGain; c += texture(tRays, vU).rgb * uRayGain; c *= 1. - .22 * dot(q, q) * .5; c = film(c); }
  if (uLid > .001) {
    float x = q.x, up = mix(1.45, -.10, uLid) - (1. - uLid) * .42 * x * x - .05 * x * x, lo = mix(-1.45, -.10, uLid) + (1. - uLid) * .42 * x * x - .05 * x * x, soft = .035 + .10 * (1. - uLid), n = texture(tNoise, vec2(x * 3.5, .4)).x; float lash = n * n * .16 * (1. - uLid * .8);
    float a = smoothstep(-soft, soft, q.y - up + lash), b = smoothstep(-soft, soft, lo - q.y + lash * .4), shut = sat(max(a, b)); vec2 s = p - (uSun * 2. - 1.) * vec2(asp, 1.); float lit = 1. / (1. + dot(s, s) * 1.6);
    vec3 skin = uWarm * vec3(.62, .085, .035) * (.25 + .95 * lit) * (.75 + .5 * texture(tNoise, p * .21).x); vec3 ph = phosphene(p, uT, uDeep); skin = skin * (1. - .55 * uDeep) + ph * (.25 + .75 * uDeep) * smoothstep(.55, 1., uLid) * .8; skin += (texture(tNoise, vU * uRes / 256. + fract(uT * vec2(7.1, 3.7))).z - .5) * .05; c = mix(c, max(skin, 0.), shut * smoothstep(0., .08, uLid));
  }
  vec4 t = texture(tText, vec2(vU.x, 1. - vU.y));
  // words: gold leaf for the great ones, plain white for the rest
  vec3 nn = texture(tNoise, p * .9).xyz; float shine = pow(.5 + .5 * sin(p.x * 2.1 + p.y * 1.3 + nn.y * 2.4 + uGoldX * 5. + uT * .35), 5.); vec3 gold = mix(vec3(.78, .42, .09), vec3(1., .80, .38), nn.x) * (.80 + .5 * nn.z) + shine * vec3(.42, .36, .22);
  c *= 1. - uSay.x * (asp < 1. ? .5 : .32); c = mix(c, vec3(.02, .008, .02), t.b * max(uSay.x, uSay.y) * .9); c = mix(c, gold * 1.1, t.r * uSay.x); c = mix(c, vec3(1., .95, .84), t.g * uSay.y);
  c *= uDark; c = pow(max(c, 0.), vec3(1. / 2.2)); c += (texture(tNoise, vU * uRes / 256. + fract(uT * vec2(3.3, 5.1))).x - .5) * uGrain; o = vec4(c, 1.);
}`;
