// Shaders for the house, the company and the worm.
// Everything in the house is a copy of one stair turned by 30 degrees and shrunk by the twelfth root of two, so each number that says
// how big or how far is a share of the stair's own size `s`. Up is +z. The point the spiral closes on is the origin.
const WORLD = `
uniform mat4 uVP; uniform vec3 uEye; uniform float uDeep, uTwist, uSwell, uTime, uBeat;   // uDeep: height of a stair for its size. Above 0 the house is a pit, below 0 a tower.
const float TAU = 6.2831853;
/** Bends the whole house: a twist that depends on the octave, and a swell that runs down the spiral. Both look the same at every size. */
vec3 bend(vec3 p) {
  float r = length(p.xy) + 1e-5, l = log2(r), a = uTwist * sin(l * 2.1 + uTime * .5) ; float c = cos(a), s = sin(a);
  p.xy = mat2(c, s, -s, c) * p.xy; p.z += uSwell * r * sin(l * TAU - uBeat * 1.5708); return p;
}`;

const LIGHT = `
uniform vec3 uEye, uKeyP, uKey, uFillP, uFill, uFoot, uSky, uGround, uGlow; uniform float uDeep, uTime, uBeat, uHouse, uSolo, uSheen, uUV; uniform int uStyle;
uniform float uFar; uniform int uPlain;
float sat(float x) { return clamp(x, 0., 1.); }
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 hue(float h) { vec3 c = .5 + .5 * cos(6.2831853 * (h + vec3(0., .33, .67))); return c * c * 1.15; }
struct Stuff { vec3 col; float rough, metal, sheen; vec3 own; };
/** What gold and sequins mirror: a dark house, rows of bulbs, and the two lamps. */
vec3 house(vec3 r) { float a = atan(r.y, r.x), z = r.z; float rows = pow(sat(.5 + .5 * sin(z * 19.)), 6.) * (.55 + .45 * sin(a * 24.)); return uSky * (.35 + .65 * sat(z)) + uFoot * (.25 + 2.2 * rows) * smoothstep(-.9, .4, z) + uKey * .5 * pow(sat(dot(r, normalize(vec3(.4, .3, .85)))), 12.); }
float ggx(float nh, float a) { a *= a; float d = nh * nh * (a - 1.) + 1.; return a / (d * d + 1e-4) * .32; }
vec3 lamp(vec3 L, vec3 c, vec3 n, vec3 v, Stuff m, vec3 F0) {
  float nl = dot(n, L), w = sat((nl + .25) / 1.25); vec3 h = normalize(L + v); float a = max(m.rough, .06);
  return c * (m.col * (1. - m.metal) * w * w + (F0 + (1. - F0) * pow(1. - sat(dot(v, h)), 5.)) * ggx(sat(dot(n, h)), a * a) * sat(nl) * 1.6);
}
/** Light on a surface at p. \`on\` is how loudly its note is sounding; \`ao\` darkens the corners. */
vec3 shine(vec3 p, vec3 n, Stuff m, float on, float ao) {
  float up = n.z * .5 + .5, level = uHouse + uSolo * on; vec2 q = normalize(p.xy + 1e-6); vec3 F = normalize(vec3(-q * sign(uDeep), -.25));   // the footlights stand on the open edge of the stair and shine back at the dancers
  if (uPlain == 1) {               // small or mirrored dancers: no highlights
    vec3 w = vec3(dot(n, normalize(uKeyP - p)), dot(n, normalize(uFillP - p)), dot(n, F)); w = clamp((w + .25) / 1.25, 0., 1.); w *= w; return m.col * (uKey * level * w.x + uFill * level * w.y + uFoot * (.55 + 1.1 * on) * w.z * ao + mix(uGround, uSky, up) * ao) + m.own; }
  vec3 v = normalize(uEye - p), F0 = mix(vec3(.04), m.col, m.metal);
  vec3 c = lamp(normalize(uKeyP - p), uKey * level, n, v, m, F0) + lamp(normalize(uFillP - p), uFill * level, n, v, m, F0);
  c += lamp(F, uFoot * (.55 + 1.1 * on), n, v, m, F0) * ao;
  c += m.col * (1. - m.metal) * mix(uGround, uSky, up) * ao; c += F0 * house(reflect(-v, n)) * (1. - m.rough * .8) * ao * mix(.35, 1.4, m.metal);
  float rim = pow(1. - sat(dot(n, v)), 3.); c += m.sheen * rim * (m.col * .7 + .15) * (uSky * 2. + uKey * .5 * level) * uSheen; return c + m.own;
}
/** Far down the spiral everything drowns in the light at the end of it. */
vec3 haze(vec3 c, vec3 p) { return mix(uGlow, c, max(1. - uFar, smoothstep(.004, .16, length(p)))); }`;

const OUT = `layout(location=0) out vec4 o;`;

// ---- the set ----------------------------------------------------------------------------------------------------------
const SET_VS = WORLD + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 iA;   // size, angle, note, how loud
uniform vec3 uPal[24]; uniform float uFold; uniform int uFlip;
out vec3 vP, vN; out vec2 vQ; flat out vec3 vMain, vAcc; flat out vec2 vE; flat out int vKind;
vec3 place(vec2 q, float kind) {   // q.x across, q.y along
  float s = iA.x, pit = step(0., uDeep), a = iA.y + q.y * TAU / 12.; vec3 p;
  if (kind < .5) return vec3(mix(.5, 1., q.x) * s * vec2(cos(a), sin(a)), uDeep * s);
  if (kind < 1.5) {                // the curtain hangs from the edge of the stair one turn above
    float h = pit > .5 ? q.x : 1. - q.x, f = q.y * 7., amp = uFold * s * (1. - .55 * h), w = sin(f * TAU + .8 * sin(f * 2.3 + iA.z)) + .35 * sin(f * TAU * 2. + iA.z * 1.7);
    float swag = smoothstep(.80, .84, h) * (.028 + .02 * abs(sin(q.y * TAU * 1.5))); float r = s * (1. - sign(uDeep) * .012) - sign(uDeep) * (amp * w * smoothstep(1., .9, h) * .5 + amp * .6 + swag * s * step(h, .985));
    return vec3(r * vec2(cos(a), sin(a)), uDeep * s * (1. + q.x)); }
  if (kind < 2.5) { a = iA.y + TAU / 12.; return vec3(mix(.5, 1., q.y) * s * vec2(cos(a), sin(a)), uDeep * s * mix(1., .9438743, q.x)); }
  float t = q.x * TAU * .5 - .3, r = mix(1., .5, pit) * s; vec2 e = vec2(cos(t), sin(t)) * .011 * s; r += (pit > .5 ? 1. : -1.) * (-e.y - .002 * s); return vec3(r * vec2(cos(a), sin(a)), uDeep * s + e.x * .9);
}
void main() {
  vec3 p = place(aP.xy, aP.z); float h = .004; vec2 d = vec2(aP.x > .5 ? -h : h, aP.y > .5 ? -h : h);
  vec3 u = (place(aP.xy + vec2(d.x, 0.), aP.z) - p) / d.x, w = (place(aP.xy + vec2(0., d.y), aP.z) - p) / d.y; vN = cross(u, w) / (iA.x * iA.x);
  if (aP.z < .5) vN = vec3(0., 0., 1.);
  p = bend(p); vP = p; vQ = aP.xy; vKind = int(aP.z + .5); int k = int(iA.z + .5); vMain = uPal[k]; vAcc = uPal[k + 12]; vE = vec2(iA.w, iA.z); gl_Position = uVP * vec4(p, 1.);
}`;

const SET_FS = LIGHT + OUT + `
in vec3 vP, vN; in vec2 vQ; flat in vec3 vMain, vAcc; flat in vec2 vE; flat in int vKind; uniform float uGloss;
float line(float x, float w) { float f = fwidth(x); return smoothstep(w + f, w - f, abs(x)); }
float bands(float x) { float f = fwidth(x) * .8; float t = abs(fract(x) - .5) - .25; return smoothstep(-f, f, t); }
vec3 floors(out float mirror) {
  float a = vQ.y, r = vQ.x, on = vE.x, k = vE.y; vec2 q = vec2(a - .5, r); mirror = uGloss;
  float edge = min(min(a, 1. - a) * .52 * (.5 + .5 * r), min(r, 1. - r) * .5);          // distance to the sides of the stair, in stairs
  // a fan of rays out of the middle of the open side, with rings that run away from it when the note sounds
  vec2 c = vec2((a - .5) * .52 * (1. + r), (sign(uDeep) > 0. ? r : 1. - r) + .06); float R = length(c), A = atan(c.x, c.y);
  float ray = bands(A * 3.5 + k * .5), ring = bands(R * 5. - uBeat * .5);
  vec3 col = vec3(.012), glow = vMain * on * 1.4 * (.35 + .65 * ring) * (.55 + .45 * ray) * smoothstep(1.25, .1, R);
  float inlay = max(line(edge - .022, .0035), max(line(fract(A * 3.5 + k * .5 + .25) - .5, .012) * step(.12, R) * step(.022, edge), line(R - .12, .004) * step(.022, edge)));
  if (uStyle == 1) { col = mix(vec3(.92, .80, .74), mix(vec3(.92, .80, .74), vMain, .45), ray); glow *= .55; }
  if (uStyle == 2) { col = vec3(.004); float g = max(line(fract(a * 4.) - .5, .03), line(fract(r * 4. + uBeat * .25) - .5, .03)); glow += vAcc * g * .5; inlay *= .2; }
  if (uStyle == 3) { float w = bands((R + .18 * sin(A * 4. + uBeat * .785)) * 4. - uBeat * .25), z = abs(w - bands(A * 1.5 + .25)); col = vec3(z * .85 + .01); mirror *= .5; glow *= 0.; col = mix(col, vMain * z, sat(on * 1.5)); inlay = 0.; }
  if (uStyle == 4) { float f = R * 2. + .4 * sin(A * 3. + uTime) + .3 * sin(a * 9. + uTime * 1.3); vec3 w = hue(f + uBeat * .125 + k * .0833); col = w * .22 * step(.5, fract(f * 2.)); glow = w * vMain * on * 2.; }
  if (uStyle == 5) { col = mix(vec3(.9, .55, .2), vec3(1., .85, .6), ray) * .5; glow *= .6; }
  vec3 v = normalize(uEye - vP), n = vec3(0., 0., 1.); float fr = pow(1. - sat(v.z), 4.); mirror = mix(mirror, min(1., mirror + .4), fr);
  Stuff m = Stuff(mix(col, vec3(.95, .66, .28), inlay), mix(.35, .3, inlay), inlay, 0., glow * uUV);
  float well = smoothstep(0., .16, sign(uDeep) > 0. ? 1. - r : r); mirror *= mix(.4, 1., well); return shine(vP, n, m, on * .8, .35 + .65 * well);
}
void main() {
  vec3 n = normalize(vN), v = normalize(uEye - vP); if (dot(n, v) < 0.) n = -n; vec3 c; float a = 1.;
  if (vKind == 0) { float k; c = floors(k); a = k; }
  else if (vKind == 1) {           // velvet, darker in the folds, with a gold hem and fringe
    float h = uDeep > 0. ? vQ.x : 1. - vQ.x, f = vQ.y * 7., fold = .5 + .5 * (sin(f * 6.2832 + .8 * sin(f * 2.3 + vE.y)) + .35 * sin(f * 12.566 + vE.y * 1.7)) / 1.35; float swag = smoothstep(.80, .815, h);
    float hem = smoothstep(.785, .80, h - .02 * abs(sin(vQ.y * 9.425))) * (1. - smoothstep(.835, .84, h)) + smoothstep(.05, .04, abs(h - .03));
    vec3 col = vMain * mix(.42, .62, swag); if (uStyle == 1) col = mix(vMain, vec3(1., .86, .80), .40); if (uStyle == 2) col = vMain * .05;
    if (uStyle == 3) col = vec3(bands(vQ.y * 7. + .1)) * .85 + .01; if (uStyle == 4) col = hue(vQ.y * .5 + h * .5 - uBeat * .125 + vE.y * .0833) * .8; if (uStyle == 5) col = vec3(.8, .42, .12);
    float ao = mix(uStyle == 1 ? .42 : .18, 1., fold) * mix(uStyle == 1 ? .5 : .25, 1., smoothstep(0., .35, h)) * mix(1., .55, smoothstep(.62, .8, h) * (1. - swag));
    Stuff m = Stuff(mix(col, vec3(1., .68, .28), hem), mix(.85, .32, hem), hem, 1.6 * (1. - hem), vec3(0.)); if (uStyle == 2) m.own = vMain * pow(fold, 6.) * .5 * (.3 + vE.x);
    c = shine(vP, n, m, vE.x * .9, ao); }
  else if (vKind == 2) { float g = bands(vQ.y * 12.); c = shine(vP, n, Stuff(mix(vMain * .5, vec3(1., .7, .3), g), .35, g, 0., vMain * vE.x), vE.x, .7); }
  else c = shine(vP, n, Stuff(uStyle == 3 ? vec3(.9) : vec3(1., .7, .3), .22, uStyle == 3 ? 0. : 1., 0., vec3(0.)), vE.x, 1.);
  if (vKind == 0) { float f = smoothstep(.004, .16, length(vP)); c = mix(uGlow, c, f); a *= f; } else c = haze(c, vP);
  o = vec4(c, a);
}`;

// ---- the bulbs along the edge ---------------------------------------------------------------------------------------------
const BULB_VS = WORLD + `
layout(location=0) in vec2 aP; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB;   // place and size; colour and brightness
uniform vec3 uRight, uUp; out vec2 vQ; flat out vec4 vC; out vec3 vP;
void main() { vec3 p = bend(iA.xyz); p += (uRight * aP.x + uUp * aP.y) * iA.w * 1.15; vQ = aP * 1.15; vC = iB; vP = p; gl_Position = uVP * vec4(p, 1.); }`;
const BULB_FS = `${OUT} in vec2 vQ; flat in vec4 vC; in vec3 vP; uniform vec3 uGlow;
void main() { float r = dot(vQ, vQ); if (r > 1.) discard; float z = sqrt(1. - r); vec3 c = vC.rgb * (.25 + vC.w * (1.2 + 5. * z * z)) + pow(max(0., dot(vec3(vQ, z), vec3(-.4, .6, .69))), 40.) * .8; o = vec4(mix(uGlow, c, smoothstep(.004, .16, length(vP))), 1.); }`;

// ---- the company ------------------------------------------------------------------------------------------------------
const DANCER_VS = WORLD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aK;
layout(location=3) in vec4 iA; layout(location=4) in vec4 iB; layout(location=5) in vec4 iC; layout(location=6) in vec4 iD;   // A: feet, size.  B: which way they face, lean, jump, stretch.  C: legs and arms.  D: flare, tilt, mouth, how loud
uniform vec3 uPal[24], uLamp; uniform int uNote, uPass;   // uPass 0 as they are, 1 their reflection, 2 their shadow
out vec3 vP, vN; out vec2 vU; out vec3 vL; flat out vec3 vMain, vAcc; flat out vec4 vD; flat out ivec2 vK;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void main() {
  vec3 p = aP, n = aN; int part = int(aK.x + .5); vL = p;
  if (part == 2 || part == 3) {                      // leg: knee, then hip. 1 is a full kick
    float k = part == 2 ? iC.x : iC.y, x = part == 2 ? -.052 : .052, hip = k * 2.05, knee = -sin(clamp(k, 0., 1.) * 3.14159) * 1.25; vec3 q = p - vec3(x, 0., .47);
    if (q.z < -.2) { mat2 m = rot(knee * smoothstep(-.2, -.24, q.z)); q.z += .22; q.yz = m * q.yz; q.z -= .22; n.yz = rot(knee) * n.yz; }
    mat2 m = rot(hip); q.yz = m * q.yz; n.yz = m * n.yz; m = rot(k * .12 * sign(x)); q.xz = m * q.xz; p = q + vec3(x, 0., .47);
  } else if (part == 5 || part == 6) {               // arm: up and down from the shoulder, -1 to 1
    float d = part == 5 ? -1. : 1., k = part == 5 ? iC.z : iC.w; vec3 q = p - vec3(d * .068, 0., .765); float t = abs(q.x) / .3; mat2 m = rot(d * k * 1.35), e = rot(d * k * .45 * smoothstep(.4, .7, t));
    q.xz = m * (e * q.xz); n.xz = m * (e * n.xz); p = q + vec3(d * .068, 0., .765);
  } else if (part == 7) {                            // skirt: spinning lifts it, and so does a leg
    float r = length(p.xy); p.z += (r - .06) * (.35 * iD.x + .4 * max(iC.x, iC.y) * smoothstep(-.1, .3, p.y)) ; p.xy *= 1. + .12 * iD.x;
  } else if (part == 1 || part == 4) {
    if (part == 4) { float h = max(0., p.z - .95) + .4 * length(p.xy); p.y -= h * h * (1.2 * iD.w + .25 * sin(uBeat * 3.1416 + iA.x * 3.)); p.xy *= 1. + .25 * iD.w * h; }
    vec3 q = p - vec3(0., 0., .84); mat2 m = rot(iD.y * .5); q.xz = m * q.xz; n.xz = m * n.xz; p = q + vec3(0., 0., .84);
  }
  float up = max(0., p.z - .42); p.y += up * iB.y; p.xy /= sqrt(iB.w); p.z = p.z * iB.w + iB.z;
  mat2 m = rot(iB.x); p.xy = m * p.xy; n.xy = m * n.xy;
  p = p * iA.w + iA.xyz;
  if (uPass == 1) { p.z = 2. * iA.z - p.z; n.z = -n.z; }
  if (uPass == 2) { vec3 l = uLamp - p; float h = p.z - iA.z; p.xy -= l.xy / max(l.z, .25) * h; p.z = iA.z + .002 * iA.w; }
  vN = n; p = bend(p); vP = p; vU = aK.zw; vMain = uPal[uNote]; vAcc = uPal[uNote + 12]; vD = iD; vK = ivec2(int(aK.y + .5), uNote); gl_Position = uVP * vec4(p, 1.);
}`;
const DANCER_FS = LIGHT + OUT + `
in vec3 vP, vN, vL; in vec2 vU; flat in vec3 vMain, vAcc; flat in vec4 vD; flat in ivec2 vK; uniform int uPrint, uPass;
float cut(float x) { float f = max(fwidth(x), 1e-4) * .7; return smoothstep(-f, f, x); }
float stripes(float x) { return cut(abs(fract(x) - .5) - .25); }
void main() {
  if (uPass == 2) { o = vec4(vec3(.32), 1.); return; }
  vec3 n = normalize(vN), v = normalize(uEye - vP); if (dot(n, v) < 0.) n = -n; int k = vK.x; float on = vD.w; vec2 u = vU; Stuff m = Stuff(vMain, .5, 0., .8, vec3(0.)); float ao = .45 + .55 * smoothstep(0., .8, vL.z);
  if (k <= 1) {
    float s = 0.; if (uPrint == 0) s = stripes(u.x * 9.); if (uPrint == 1) s = stripes(u.x * 4. + u.y * 5.); if (uPrint == 2) s = cut(.3 - length(fract(vec2(u.x * 14., u.y * 7.)) - .5)); if (uPrint == 3) s = stripes(u.y * 4.); if (uPrint == 4) s = abs(stripes(u.x * 6.) - stripes(u.y * 4.)); if (uPrint == 5) s = stripes(u.x * 7. + .6 * abs(fract(u.y * 3.) - .5));
    m.col = k == 0 ? mix(vMain, vAcc, s) : mix(vAcc, vAcc * .55 + vMain * .3, s * .5); m.rough = .42;
    if (uStyle == 3) m.col = mix(vec3(.93), vec3(.015), (vL.z > .62 ? 0. : s) == float(vK.y & 1) ? 0. : 1.);
    if (uStyle == 4) m.col = hue((k == 0 ? 0. : .33) + s * .14 + uBeat * .125 + float(vK.y) * .25);
  } else if (k == 2) { m.col = vec3(.93, .80, .72); m.sheen = .4; }
  else if (k == 3) m = Stuff(vec3(1., .70, .30), .25, 1., 0., vec3(0.));
  else if (k == 4) m = Stuff(vec3(.02), .16, 0., 0., vec3(0.));
  else if (k == 5) {               // plume: a quill, barbs, and a pale tip
    float barb = .5 + .5 * sin(u.x * 5. * (1. + u.y) + u.y * 60.), quill = smoothstep(.16, .04, abs(u.x)); m.col = mix(mix(vMain, vAcc, smoothstep(.35, .95, u.y)), vec3(1.), quill * .35 + .25 * smoothstep(.8, 1., u.y)); m.col *= .72 + .28 * barb; m.sheen = 1.6; m.rough = .7; ao = .3 + .7 * u.y;
    if (uStyle == 3) m.col = vec3((vK.y & 1) == 0 ? .95 : .02); if (uStyle == 4) m.col = hue(.5 + u.y * .3 + uBeat * .125 + float(vK.y) * .25);
    m.own = m.col * (.10 + on * .55) * u.y; }
  else if (k == 6) { float s = stripes(u.y * 7.); m.col = uStyle == 3 ? vec3(s * .9 + .02) : mix(vec3(.94, .86, .80), vMain * .8, s); m.rough = .35; }
  else {                          // the mask: brows, eyes, cheeks and a mouth that sings
    float a = vL.x / .066, z = (vL.z - .915) / .066, f = step(0., vL.y); m.col = vec3(.95, .89, .84); m.rough = .4; m.sheen = .2;
    float ex = abs(a) - .42, shut = 1. - vD.z * .6, eye = length(vec2(ex, (z - .12) * 1.5)); float lash = cut(.24 - eye) * f, brow = cut(.05 - abs(z - .56 + ex * ex * 1.6)) * cut(.32 - abs(ex)) * f, cheek = smoothstep(.34, .1, length(vec2(abs(a) - .58, z + .28))) * f;
    float open = .07 + .22 * vD.z, mouth = length(vec2(a * (1.1 - .3 * vD.z), (z + .5) * .12 / open * 1.2)), lip = cut(.21 - mouth) * f, hole = cut(.12 - mouth) * f * step(.02, vD.z);
    m.col = mix(m.col, vec3(.95, .25, .28), cheek * .7); m.col = mix(m.col, vec3(.75, .0, .05), lip); m.col = mix(m.col, vec3(.05, .0, .01), hole); m.col = mix(m.col, vec3(.01), max(lash * cut(eye - .10 * step(.3, shut)), brow)); m.col = mix(m.col, vMain * .8, cut(.36 - eye) * (1. - cut(.24 - eye)) * f * step(.12, z)); }
  if (uUV > 1.5 && k != 4 && k != 3) { m.own += m.col * m.col * .9 * (.35 + on); m.col *= .25; }
  vec3 c = shine(vP, n, m, on, ao); if (uPass == 1) c *= smoothstep(1.5, .0, vL.z) * .9; o = vec4(haze(c, vP), 1.);
}`;

export const SOURCES = { set: [SET_VS, SET_FS], bulb: [BULB_VS, BULB_FS], dancer: [DANCER_VS, DANCER_FS] };
export { WORLD, LIGHT, OUT };
