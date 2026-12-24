// The cat as it would look if it were here: a small picture, ray marched every frame. Nobody ever sees this picture. The strings are asked to look like it.
import { program, quad } from './gl.js';

export const COATS = {
  ginger:   { base: [.86, .34, .075], dark: [.33, .075, .012], light: [1, .80, .56], nose: [.86, .33, .30], iris: [.42, .86, .16], iris2: [.98, .86, .20], tabby: 1, points: 0, sky: [.012, .10, .17], glow: [.03, .42, .50] },
  silver:   { base: [.44, .47, .54], dark: [.035, .035, .05], light: [.95, .95, 1], nose: [.80, .34, .30], iris: [.10, .74, .52], iris2: [.62, .95, .42], tabby: 1, points: 0, sky: [.16, .012, .045], glow: [.80, .10, .14] },
  black:    { base: [.020, .018, .030], dark: [.006, .006, .010], light: [.030, .028, .042], nose: [.34, .12, .15], iris: [.98, .58, .04], iris2: [1, .92, .18], tabby: .2, points: 0, sky: [.30, .10, .012], glow: [1, .52, .06] },
  siamese:  { base: [.88, .74, .56], dark: [.10, .045, .03], light: [1, .93, .82], nose: [.16, .08, .07], iris: [.07, .34, 1], iris2: [.42, .78, 1], tabby: 0, points: 1, sky: [.09, .02, .17], glow: [.52, .16, .72] },
  white:    { base: [.66, .67, .74], dark: [.44, .45, .56], light: [.94, .94, .96], nose: [1, .46, .46], iris: [.12, .50, 1], iris2: [.98, .66, .08], tabby: .12, points: 0, odd: 1, sky: [.015, .12, .055], glow: [.08, .56, .20] },
  tortie:   { base: [.60, .20, .035], dark: [.022, .014, .014], light: [.96, .86, .74], nose: [.62, .25, .24], iris: [.78, .70, .06], iris2: [1, .92, .40], tabby: .25, points: 0, patch: 1, sky: [.02, .05, .20], glow: [.14, .28, .90] },
};

export const pose = () => ({
  head: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, look: [0, 0, 6], lids: [1, 1], happy: 0, pupil: .35, ears: [0, 0, 0, 0], mouth: 0,
  paws: [[-.62, -3.55, .75], [.62, -3.55, .75]], up: [0, 0], tail: [0, .5, 1], breath: 0, puff: 0, trip: 0, light: 1, lamp: [0, .35, 1.55], shift: [0, 0, 0],
});

const F = `
uniform vec4 uView; uniform vec3 uLamp; uniform vec2 uSize; uniform vec3 uCam;
uniform vec3 uHead, uShift; uniform mat3 uRot; uniform vec3 uLook[2]; uniform vec2 uLids; uniform float uHappy, uPupil, uMouth, uBreath, uPuff, uTrip, uTime, uLight;
uniform vec4 uEars; uniform vec3 uPaw[2]; uniform vec2 uUp; uniform vec3 uTail; uniform vec4 uWhisker[12];
uniform vec3 cBase, cDark, cLight, cNose, cIris, cIris2, cSky, cGlow; uniform float cTabby, cPoints, cPatch, cOdd;
out vec4 o;
float ell(vec3 p, vec3 r) { float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.) / b; }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float cone(vec3 p, float r1, float r2, float h) {
  vec2 q = vec2(length(p.xz), p.y); float b = (r1 - r2) / h, a = sqrt(1. - b * b), k = dot(q, vec2(-b, a));
  if (k < 0.) return length(q) - r1; if (k > a * h) return length(q - vec2(0, h)) - r2; return dot(q, vec2(a, b)) - r1;
}
vec2 limb(vec3 p, vec3 a, vec3 b, float r1, float r2) { vec3 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0., 1.); return vec2(length(p - a - d * t) - mix(r1, r2, t), t); }
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }

const vec3 EYE = vec3(.405, .05, .56); const float EYER = .325;
vec3 elbow[2], shoulder[2], toes[2], pads[2], side[2];

// One ear, on the right hand side. e.x lays it flat, e.y turns it.
vec3 earSpace(vec3 p, vec2 e) { p -= vec3(.55, .56, -.10); p.xy = rot(-.30 - e.x * .95) * p.xy; p.yz = rot(-.10 + e.x * .55) * p.yz; p.xz = rot(-.34 - e.y) * p.xz; return p; }
float ear(vec3 p, vec2 e) {
  p = earSpace(p, e); float a = cone(p * vec3(1, 1, 1.45), .43, .03, .92) / 1.45;
  float b = cone((p - vec3(0, .05, .20)) * vec3(1.12, 1, 1.15), .36, .02, .84) / 1.15; return smax(a, -b, .06);
}
float face(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz); vec2 e = p.x > 0. ? uEars.yw : uEars.xz;
  float d = ell(p - vec3(0, .08, -.12), vec3(1., .86, .93));
  d = smin(d, ell(q - vec3(.44, -.30, .22), vec3(.56, .46, .54) * (1. + .1 * uPuff)), .22);
  d = smin(d, ell(q - vec3(.34, .36, .52), vec3(.30, .17, .24)), .22);
  d = smin(d, limb(p, vec3(0, .20, .70), vec3(0, -.15, .98), .20, .125).x, .18);
  d = smin(d, ell(q - vec3(.40, .02, .60), vec3(.33, .31, .30)), .08);
  d = smin(d, ell(q - vec3(.18, -.36, .85), vec3(.25, .185, .21)), .10);
  vec3 c = p - vec3(0, -.36, .40); c.yz = rot(uMouth * .62) * c.yz; float chin = ell(c - vec3(0, -.215, .36), vec3(.26, .165, .24));
  float gap = ell(p - vec3(0, -.52 - .12 * uMouth, .92), vec3(.23, .02 + .30 * uMouth, .40)); d = smax(d, -gap, .05); d = smin(d, chin, .07);
  d = smin(d, ell(p - vec3(0, -.175, 1.06), vec3(.165, .11, .09)), .045);
  return smin(d, ear(q, e), .10);
}
float paw(vec3 p, int i) {
  vec3 q = p - uPaw[i]; q = vec3(dot(q, side[i]), dot(q, toes[i]), dot(q, pads[i]));
  float d = ell(q - vec3(0, -.02, -.02), vec3(.285, .30, .20)); float s = abs(q.x);
  d = smin(d, ell(q - vec3(sign(q.x) * .075, .235, .015), vec3(.088, .125, .125)), .05); d = smin(d, ell(vec3(s, q.yz) - vec3(.205, .165, .01), vec3(.082, .12, .115)), .05); return d;
}
float leg(vec3 p, int i) {
  float d = limb(p, shoulder[i], elbow[i], .44, .30).x; d = smin(d, limb(p, elbow[i], uPaw[i] - toes[i] * .2 - pads[i] * .04, .28, .205).x, .16); return smin(d, paw(p, i), .10);
}
float tailPath(float y) { return sin(y * 1.5 + uTail.x) * .34 * (y + 3.4) * .5; }
float tail(vec3 p) {
  float top = uTail.y, y = clamp(p.y, -4.5, top); vec2 c = vec2(uTail.z * (2.05 + tailPath(y)), -1.7 + .2 * sin(y + uTail.x * .7));
  return (length(vec3(p.xz - c, p.y - y)) - (.24 + .30 * uPuff) * (.62 + .38 * smoothstep(top + .1, top - 1., y))) * .72;
}
float body(vec3 p) {
  float b = 1. + .022 * sin(uBreath); vec3 n = uHead * .6;
  float d = ell(p - vec3(0, -2.55, -1.05), vec3(1.42, 1.95, 1.25) * b); d = smin(d, ell(p - vec3(0, -1.75, -.42), vec3(.98, 1.05, .86) * b), .4);
  return smin(d, limb(p, vec3(0, -1.5, -.6), n + vec3(0, -.5, -.35), .80, .72).x, .35);
}
float map(vec3 p) {
  float d = body(p); d = smin(d, leg(p, 0), .22); d = smin(d, leg(p, 1), .22);
  d = smin(d, face(uRot * (p - uHead)), .14); return min(d, tail(p));
}
vec3 normal(vec3 p) { vec2 e = vec2(.012, -.012); return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx)); }

// The opening between the lids, in the flat of one eye: x outward, y up. More than nothing inside.
float opening(vec2 u, float lid) {
  u.x -= .07; u.y -= .09 * u.x; float w = 1. - pow(abs(u.x) / .77, 2.4), line = -.10 + .52 * uHappy * (w - .55);
  float hi = mix(line, .76 * pow(max(w, 0.), .46), lid), lo = mix(line, -.66 * pow(max(w, 0.), .56), min(lid, 1.)); return min(min(hi - u.y, u.y - lo), .84 - abs(u.x));
}
vec3 iris(vec3 n, vec3 g, int s) {
  vec3 r = normalize(cross(vec3(0, 1, 0), g)), u = cross(g, r); vec2 q = vec2(dot(n, r), dot(n, u)); float a = length(q), t = atan(q.y, q.x);
  vec3 c1 = cIris, c2 = cIris2; if (cOdd > .5) { if (s == 0) { c1 = cIris * .8; c2 = vec3(.40, .75, 1); } else { c1 = cIris2 * .8; c2 = vec3(1, .85, .2); } }
  vec3 c = mix(c2, c1, smoothstep(.22, .72, a)); c *= .82 + .36 * noise(vec3(cos(t) * 5., sin(t) * 5., a * 2.)); c *= .85 + .55 * smoothstep(.5, -.6, q.y);
  c = mix(c, vec3(.01), smoothstep(.72, .86, a)); float w = mix(.045, .60, uPupil), k = w * (1. - pow(abs(q.y) / mix(.70, .64, uPupil), 2.)); 
  c = mix(c, vec3(.002), smoothstep(-.03, .035, k - abs(q.x))); return c;
}
float ridge(float x) { return smoothstep(.15, .75, cos(x)); }
vec3 headFur(vec3 h) {
  float ax = abs(h.x), n = noise(h * vec3(9, 5, 9)), wob = (noise(h * 4.) - .5) * .12; vec3 c = cBase;
  float light = smoothstep(.62, .34, length((h - vec3(0, -.52, .86)) * vec3(.78, 1.0, .8))); light = max(light, .75 * smoothstep(.17, .05, abs(length((vec2(ax, h.y) - vec2(.42, .06)) * vec2(1., 1.1)) - .37)) * step(0., h.z));
  float m = ridge((ax + wob * .5) * 25.) * smoothstep(.30, .46, h.y); m = max(m, ridge((h.y + ax * .55 + wob) * 17. + .6) * smoothstep(.62, .78, ax) * smoothstep(.55, .3, h.y));
  m = max(m, .8 * smoothstep(.07, .03, abs(h.y + .02 - (ax - .62) * -.20 + wob * .4)) * smoothstep(.58, .68, ax));
  c = mix(c, cLight, light * (1. - cPoints)); c = mix(c, cDark, m * cTabby * .88 * (1. - light * .7));
  float mask = smoothstep(.95, .45, length((h - vec3(0, -.12, .95)) * vec3(1., .85, .9))); c = mix(c, cDark, cPoints * mask);
  float pt = smoothstep(.02, .10, noise(h * 1.9 + 7.) - .47 + .3 * sign(h.x) * smoothstep(.0, .06, ax) * .4); c = mix(c, mix(cDark, c, .06), cPatch * pt * (1. - .5 * light));
  return c * (.80 + .4 * n);
}
vec3 bands(vec3 c, float t, float k) { return mix(c, cDark, ridge(t) * k * max(cTabby, cPatch * .8) * .85); }

vec3 trip(vec3 c, float a) { float l = dot(c, vec3(.35, .5, .15)); vec3 r = .5 + .5 * cos(a + vec3(0, 2.1, 4.2)); return mix(c, l * (.12 + 1.5 * r * sqrt(r)) + c * .10, uTrip); }

void main() {
  vec2 uv = (gl_FragCoord.xy / uSize * 2. - 1.) * uView.xy + uView.zw; vec3 ro = uCam, rd = normalize(vec3(uv, 0) - ro);
  for (int i = 0; i < 2; i++) {
    float s = i == 0 ? -1. : 1., up = uUp[i]; shoulder[i] = vec3(s * .78, -2.05, -.35); vec3 a = shoulder[i], b = uPaw[i] - vec3(0, .2, .05);
    float d = length(b - a), L = max(1.02, d * .505); vec3 mid = (a + b) * .5, dir = (b - a) / max(d, 1e-3), out1 = normalize(vec3(s * .75, -.55, -.35)); out1 = normalize(out1 - dir * dot(out1, dir)); elbow[i] = mid + out1 * sqrt(max(L * L - d * d * .25, 0.)) * .8;
    toes[i] = normalize(mix(vec3(0, -.12, 1), vec3(-s * .10, 1, .16), up)); vec3 w = normalize(mix(vec3(0, -1, -.1), vec3(s * .06, -.12, 1), up)); side[i] = normalize(cross(toes[i], w)); pads[i] = cross(side[i], toes[i]);
  }
  ro -= uShift; // Behind the cat: a big soft lamp.
  vec2 bg = uv - uLamp.xy; float lamp = length(bg); vec3 back = cSky + cGlow * (.95 * smoothstep(uLamp.z + .06, uLamp.z - .06, lamp) * (.62 + .38 * smoothstep(-uLamp.z, uLamp.z, bg.y)) + .10 / (1. + lamp * lamp * .25)); back = trip(back, 1.5 + length(uv - vec2(0, -.9)) * 2.2 - uTime * 2.);
  float keep = .25, t = length(ro) - 5., d = 0., best = 1e3; bool hit = false; float tn = t;
  for (int i = ZERO; i < 60; i++) { vec3 p = ro + rd * t; d = map(p); if (d < best) { best = d; tn = t; } if (d < .004) { hit = true; break; } t += d * .92; if (t > 17.) break; }
  vec3 col = back; float cover = hit ? 1. : smoothstep(.05, .0, best); if (cover > 0.) {
    vec3 p = ro + rd * (hit ? t : tn), n = normal(p), h = uRot * (p - uHead); vec3 q = vec3(abs(h.x), h.yz);
    float dh = face(h), db = body(p), d0 = leg(p, 0), d1 = leg(p, 1), dt = tail(p); vec3 c; float gloss = .0, eyeMask = 0.; vec3 emit = vec3(0);
    vec3 key = normalize(vec3(-.55, .72, .70)), v = -rd;
    if (dt < min(min(dh, db), min(d0, d1))) { c = bands(cBase, p.y * 9., 1.); c = mix(c, cDark, max(cPoints, smoothstep(.5, .1, uTail.y - p.y) * .9 * cTabby)); if (cPatch > .5) c = mix(c, cDark, .7); c *= .8 + .4 * noise(p * 8.); }
    else if (dh < min(db, min(d0, d1))) {
      c = headFur(h); int s = h.x > 0. ? 1 : 0; vec2 er = s == 1 ? uEars.yw : uEars.xz;
      vec3 e = earSpace(q, er); if (ear(q, er) < .05 && e.y > -.05) { float in1 = smoothstep(.12, .02, cone((e - vec3(0, .05, .20)) * vec3(1.12, 1, 1.15), .36, .02, .84) - .02) * step(0., dot(n * vec3(sign(h.x), 1, 1), vec3(0, 0, 1)) + .4); c = mix(mix(c, cDark, max(cPoints, .25 * cTabby)), mix(cNose * .9, cLight, .18 + .4 * noise(e * vec3(16, 4, 16))), in1 * .85); if (cBase.x < .1) c = mix(c, vec3(.10, .05, .08), in1); }
      // Nose, mouth
      float nose = smoothstep(.030, .0, ell(q - vec3(0, -.175, 1.07), vec3(.170, .105, .09))) * smoothstep(-.29, -.24, h.y - q.x * .5); c = mix(c, cDark * .3, .85 * smoothstep(.10, .03, ell(q - vec3(0, -.185, 1.07), vec3(.170, .105, .09))) * smoothstep(-.10, -.18, h.y)); c = mix(c, cNose, nose); gloss = nose * .5;
      c = mix(c, cDark * .35, step(.9, h.z) * smoothstep(.030, .012, length(q.xy - vec2(.065, -.2))));
      float lip = min(max(abs(h.x) - .02, abs(h.y + .32) - .08), abs(h.y + .40 + .10 * sin(min(q.x, .36) * 8.8)) - .022 + step(.36, q.x)); c = mix(c, cDark * .25 + vec3(.02, .005, .005), .85 * smoothstep(.035, .008, lip) * smoothstep(.55, .75, h.z));
      if (uMouth > .02) { float in2 = smoothstep(.05, -.01, ell(h - vec3(0, -.52 - .12 * uMouth, .92), vec3(.20, .30 * uMouth + .01, .42)) ); vec3 tongue = mix(vec3(.20, .02, .03), vec3(.95, .30, .32), smoothstep(-.45, -.66, h.y)); c = mix(c, tongue, in2 * smoothstep(.02, .2, uMouth)); }
      // Eyes
      vec3 ec = vec3(EYE.x * (s == 1 ? 1. : -1.), EYE.yz), en = normalize(h - ec); if (length(h - ec) < .46 && h.z > .5) {
        float sg = s == 1 ? 1. : -1.; vec3 f = normalize(vec3(.30 * sg, .02, 1)), r = normalize(cross(vec3(0, 1, 0), f)), u = cross(f, r); vec2 q2 = vec2(dot(en, r) * sg, dot(en, u)); float lid = uLids[s], m = opening(q2, lid);
        float shut = 1. - clamp(lid * 2., 0., 1.); c = mix(c, cDark * .12, smoothstep(-.115 - .09 * shut, -.04 - .07 * shut, m) * .95); if (cBase.x < .1) c = mix(c, cIris * .8, shut * smoothstep(-.12, -.05, m)); eyeMask = smoothstep(-.015, .03, m) * step(.03, lid);
        if (eyeMask > 0.) { vec3 ey = iris(en, uLook[s], s); ey *= .55 + .45 * smoothstep(.0, .26, m); float under = smoothstep(.55, .05, q2.y - .1); ey *= mix(.35, 1., under);
          vec3 rf = reflect(rd, normalize((en) * uRot)); float cat = smoothstep(.955, .975, dot(rf, normalize(vec3(-.42, .62, .66)))) + .35 * smoothstep(.975, .985, dot(rf, normalize(vec3(.55, -.10, .8)))); emit = eyeMask * (ey * 1.25 + vec3(1.7, 1.75, 1.8) * cat); } }
    } else if (min(d0, d1) < db) {
      int i = d0 < d1 ? 0 : 1; vec3 a = uPaw[i], k = p - a, l = vec3(dot(k, side[i]), dot(k, toes[i]), dot(k, pads[i])); float far = length(k); c = bands(cBase, far * 11. + 1., smoothstep(.45, .7, far)); c = mix(c, cDark, cPoints * smoothstep(1.4, .3, far)); if (cPatch > .5) c = mix(c, cDark, step(.5, noise(p * 2. + 3.)) * .9);
      c = mix(c, cLight, smoothstep(.55, .38, far) * (1. - cPoints) * .85); float lx = abs(l.x); // socks, then the pads
      float pad = smoothstep(.03, -.02, ell(l - vec3(0, -.03, .17), vec3(.155, .13, .10))); pad = max(pad, smoothstep(.02, -.015, ell(vec3(lx, l.yz) - vec3(.072, .235, .125), vec3(.056, .078, .06)))); pad = max(pad, smoothstep(.02, -.015, ell(vec3(lx, l.yz) - vec3(.195, .160, .11), vec3(.052, .070, .06))));
      c = mix(c, cNose * vec3(1.05, .8, .85), pad); c *= .9 + .2 * noise(p * 12.);
      c *= 1. - .75 * (1. - pad) * smoothstep(.03, .0, abs(lx - .148) ) * smoothstep(.12, .2, l.y) - .7 * smoothstep(.022, .0, lx) * smoothstep(.17, .24, l.y) * (1. - pad);
    } else { float y = p.y + .25 * noise(p * 3.); c = bands(cBase, (length(vec3(p.x * .62, y + .4, p.z * .4))) * 7.5, smoothstep(.25, .8, abs(p.x) + .1)); float bib = smoothstep(.75, .35, abs(p.x) + .18 * noise(p * 6.) + .12 * (p.y + 2.)) * step(-.6, p.z); c = mix(c, cLight, bib * (1. - cPoints) * step(.05, cBase.x)); if (cPatch > .5) c = mix(c, cDark, step(.48, noise(p * 1.4)) * .9 * (1. - bib)); c *= (.82 + .36 * noise(p * vec3(9, 4, 9))) * mix(.42, 1., smoothstep(-1.9, -.9, p.y)); }
    float ao = clamp(.35 + .65 * (map(p + n * .22) / .22) , 0., 1.) * clamp(.4 + .6 * map(p + n * .55) / .55, 0., 1.);
    float sh = 1.; { float s = .08; for (int i = ZERO; i < 9; i++) { float m = map(p + n * .03 + key * s); sh = min(sh, .5 + .5 * m / (.16 * s)); if (sh < 0.) break; s += clamp(m, .07, .35); } sh = clamp(sh, 0., 1.); sh = mix(.38, 1., sh * sh * (3. - 2. * sh)); }
    float dif = clamp(dot(n, key) * .85 + .15, 0., 1.), rim = pow(1. - max(dot(n, v), 0.), 3.); vec3 lit = vec3(1.55, 1.42, 1.22) * dif * sh + (vec3(.16, .18, .24) + cGlow * .22) * (.5 + .5 * n.y) * ao + cGlow * .30 * clamp(dot(n, normalize(vec3(.9, .05, .1))), 0., 1.);
    vec3 s = c * lit * mix(ao, 1., .3) + rim * (cGlow * .9 + .12) * (.35 + .65 * smoothstep(-.4, .6, n.y + abs(n.x) * .6)) * ao * (cBase.x < .1 ? .55 : .8); s += gloss * pow(max(dot(reflect(rd, n), key), 0.), 18.);
    s = trip(s, length(h.xy - vec2(0, -.9)) * 2.6 - uTime * 2.); s = mix(s, emit, eyeMask); col = mix(back, s * uLight, cover); keep = mix(keep, dh < min(db, min(min(d0, d1), dt)) ? .62 + .38 * smoothstep(.62, .40, min(length((q - EYE) * vec3(1, 1.1, .5)), length((q - vec3(0, -.33, .9)) * vec3(1.1, 1.3, .5)))) : min(d0, d1) < db ? .55 : .35, cover);
  }
  for (int i = 0; i < 12; i++) { vec2 a = uWhisker[i].xy, b = uWhisker[i].zw, e = b - a, w = uv - a; float k = clamp(dot(w, e) / max(dot(e, e), 1e-4), 0., 1.), px = 2. * uView.y / uSize.y; col += (cBase.x < .1 ? .30 : .42) * uLight * smoothstep(px * 1.1, 0., length(w - e * k)) * (1. - .6 * k) * smoothstep(.12, .4, k); }
  o = vec4(max(col, 0.), keep);
}`;

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Rows are the head's own right, up and forward, so this turns the world into the head's space.
export function turn({ yaw, pitch, roll }) {
  const f = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], r0 = unit(cross([0, 1, 0], f)), u0 = cross(f, r0), c = Math.cos(roll), s = Math.sin(roll);
  return [r0.map((x, i) => x * c + u0[i] * s), u0.map((x, i) => x * c - r0[i] * s), f];
}
export const toHead = (R, v) => R.map(r => dot(r, v)), toWorld = (R, v) => [0, 1, 2].map(i => R[0][i] * v[0] + R[1][i] * v[1] + R[2][i] * v[2]);
export const EYES = [[-.405, .05, .56], [.405, .05, .56]];
export const CAMERA = [0, -.1, 9];

export function createCat(gl) {
  const p = program(gl, quad, F), u = p.u;
  const project = (v) => { const k = CAMERA[2] / (CAMERA[2] - v[2]); return [CAMERA[0] + (v[0] - CAMERA[0]) * k, CAMERA[1] + (v[1] - CAMERA[1]) * k]; };
  const whiskers = new Float32Array(48);
  return {
    ready: p.ready, project,
    // view is half the width and half the height of the picture, and its middle, in cat units
    draw(s, coat, view, w, h, time) {
      p.use(); const R = turn(s), c = COATS[coat];
      gl.uniform4f(u.uView, ...view); gl.uniform3f(u.uLamp, ...s.lamp); gl.uniform2f(u.uSize, w, h); gl.uniform3f(u.uCam, ...CAMERA); gl.uniform3f(u.uHead, ...s.head); gl.uniform3f(u.uShift, ...s.shift);
      gl.uniformMatrix3fv(u.uRot, false, [R[0][0], R[1][0], R[2][0], R[0][1], R[1][1], R[2][1], R[0][2], R[1][2], R[2][2]]);
      gl.uniform3fv(u.uLook, EYES.flatMap((e, i) => { const v = unit(toHead(R, s.look.map((x, k) => x - s.head[k] - s.shift[k])).map((x, k) => x - e[k] * (k ? 1 : .3))), f = unit([(i ? 1 : -1) * .10, 0, 1]); let g = v; const a = Math.acos(Math.min(1, dot(v, f))), m = .52; if (a > m) { const k = Math.sin(m) / Math.sin(a), j = Math.cos(m) - Math.cos(a) * k; g = unit(f.map((x, q) => x * j + v[q] * k)); } return g; }));
      gl.uniform2f(u.uLids, ...s.lids); gl.uniform1f(u.uHappy, s.happy); gl.uniform1f(u.uPupil, s.pupil); gl.uniform1f(u.uMouth, s.mouth); gl.uniform1f(u.uBreath, s.breath); gl.uniform1f(u.uPuff, s.puff); gl.uniform1f(u.uTrip, s.trip); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uLight, s.light);
      gl.uniform4f(u.uEars, ...s.ears); gl.uniform3fv(u.uPaw, s.paws.flat()); gl.uniform2f(u.uUp, ...s.up); gl.uniform3f(u.uTail, ...s.tail);
      for (let i = 0; i < 12; i++) { const sd = i < 6 ? -1 : 1, k = i % 6, a = toWorld(R, [sd * (.24 + .03 * (k % 3)), -.30 - .05 * (k % 3), .96]).map((x, q) => x + s.head[q] + s.shift[q]), b = toWorld(R, [sd * (1.55 + .12 * (k % 3)), -.12 - .16 * k + .30 * s.happy, .62 + .1 * (k % 2)]).map((x, q) => x + s.head[q] + s.shift[q]); whiskers.set([...project(a), ...project(b)], i * 4); }
      gl.uniform4fv(u.uWhisker, whiskers);
      for (const [k, v] of [['cBase', c.base], ['cDark', c.dark], ['cLight', c.light], ['cNose', c.nose], ['cIris', c.iris], ['cIris2', c.iris2], ['cSky', c.sky], ['cGlow', c.glow]]) gl.uniform3f(u[k], ...v);
      gl.uniform1f(u.cTabby, c.tabby); gl.uniform1f(u.cPoints, c.points); gl.uniform1f(u.cPatch, c.patch || 0); gl.uniform1f(u.cOdd, c.odd || 0);
      gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
