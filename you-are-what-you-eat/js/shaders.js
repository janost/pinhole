// Everything that runs on the GPU.
const MATH = `
#define PI 3.14159265
#define TAU 6.2831853
float sat(float x) { return clamp(x, 0., 1.); }
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h13(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h12(i), h12(i + vec2(1, 0)), f.x), mix(h12(i + vec2(0, 1)), h12(i + 1.), f.x), f.y); }
vec3 turnHue(vec3 c, float a) { const vec3 k = vec3(.57735); float s = sin(a), q = cos(a); return max(c * q + cross(k, c) * s + k * dot(k, c) * (1. - q), 0.); }
vec3 qrot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;

/* Every object is one instance: where, which way up, how big, and how it is tinted. The dark core behind him bends in here instead. */
const PLACE = `
in vec3 aPos; in uvec2 aMat; in vec4 aNor; in vec3 aCol;
uniform sampler2D tInst; uniform int uBase; uniform float uUnit, uCore, uJaw; uniform vec4 uHead, uBaseQ, uBaseP;
vec4 inst(int k) { int i = (uBase + gl_InstanceID) * 3 + k; return texelFetch(tInst, ivec2(i % 1536, i / 1536), 0); }
vec3 place(out vec3 n, out vec4 tint) {
  vec3 p = aPos * uUnit;
  if (uCore > .5) {
    p *= 3.2; n = aNor.xyz; tint = vec4(0);
    float a = uJaw * max(aNor.w, 0.), s = sin(a), c = cos(a); vec3 j = p - vec3(0, -.10, -.02); p = vec3(j.x, j.y * c - j.z * s, j.y * s + j.z * c) + vec3(0, -.10, -.02);
    float w = smoothstep(-1.62, -1.05, p.y); vec3 o = vec3(0, -1.25, -.15); p = mix(p, qrot(uHead, p - o) + o, w);
    return uBaseP.xyz + uBaseP.w * qrot(uBaseQ, p);
  }
  vec4 a = inst(0), q = inst(1); tint = inst(2); n = qrot(q, aNor.xyz); return a.xyz + a.w * qrot(q, p);
}`;
export const ATTRIBS = ['aPos', 'aMat', 'aNor', 'aCol'];
export const SHADOW_VS = PLACE.replace('vec4 inst(', 'vec3 qrot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }\nvec4 inst(') + `uniform mat4 uVP; void main() { vec3 n; vec4 t; gl_Position = uVP * vec4(place(n, t), 1); }`;
export const SHADOW_FS = 'void main() {}';

export const THING_VS = MATH + PLACE + `
uniform mat4 uVP;
out vec3 vP, vN, vR, vC, vRN; out float vAO; flat out int vM; flat out vec4 vT;
void main() {
  vP = place(vN, vT); vR = aPos * uUnit; vRN = aNor.xyz; vC = pow(aCol, vec3(2.2)); vM = int(aMat.x); vAO = float(aMat.y) / 255.; gl_Position = uVP * vec4(vP, 1);
}`;

const LIGHT = `
uniform vec3 uCam, uKey, uKeyCol, uSky, uGround, uRimA, uRimB, uFogCol; uniform mat4 uShadowM; uniform sampler2DShadow tShadow; uniform vec4 uFog; uniform float uShade, uTime, uFever;
float shadow(vec3 p, vec3 n) {
  if (uShade < .5) return 1.;
  vec4 s = uShadowM * vec4(p + n * .018 * uFog.z, 1); vec3 q = s.xyz / s.w * .5 + .5; if (any(greaterThan(abs(q - .5), vec3(.499)))) return 1.;
  float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * TAU, r = 0.; vec2 d = vec2(cos(a), sin(a)) * 1.7 / 1536.;
  q.z -= .0012; r += texture(tShadow, q); r += texture(tShadow, q + vec3(d, 0)); r += texture(tShadow, q - vec3(d, 0)); r += texture(tShadow, q + vec3(d.y, -d.x, 0) * 1.7); r += texture(tShadow, q - vec3(d.y, -d.x, 0) * 1.7); return r * .2;
}
// A tall window with a cross in it, for shiny things to hold.
vec3 room(vec3 r, float rough) {
  vec3 u = normalize(cross(vec3(0, 1, 0), uKey)), v = cross(uKey, u); float f = dot(r, uKey); vec2 w = vec2(dot(r, u), dot(r, v)) / max(f, .05); float e = .03 + rough * .9;
  float pane = smoothstep(.30 + e, .30 - e, abs(w.x)) * smoothstep(.46 + e, .46 - e, abs(w.y)) * step(0., f); pane *= 1. - .75 * smoothstep(.02 + e, .0, min(abs(w.x), abs(w.y - .06)) - .015) * smoothstep(.3, .0, rough);
  vec3 c = mix(uGround, uSky, smoothstep(-.5, .8, r.y)) * .8 + uKeyCol * pane * 4.2 / (1. + rough * 9.);
  c += uRimA * pow(sat(dot(r, normalize(vec3(-.9, .15, -.3)))), 6.) + uRimB * pow(sat(dot(r, normalize(vec3(.95, .05, -.2)))), 6.); return c;
}
vec3 fog(vec3 c, vec3 p) { return mix(uFogCol, c, exp(-uFog.x * max(0., distance(p, uCam) - uFog.y))); }
`;

export const THING_FS = MATH + LIGHT + `
in vec3 vP, vN, vR, vC, vRN; in float vAO; flat in int vM; flat in vec4 vT; out vec4 o;
uniform vec3 uCoreCol; uniform vec4 uClock; uniform float uCoreOn, uGlow; uniform vec2 uDial; uniform float uPlate;
float petal(vec2 p, float n) { float a = atan(p.x, p.y), r = length(p); return r - .5 - .28 * abs(cos(a * n * .5)); }
float china(vec3 r, vec3 n) { // a willowy blue: sprigs on the body, a lattice round the rim
  vec2 p; float rim;
  if (uPlate > .5) { float q = length(r.xy); if (q < .56) p = r.xy * 2.6 + 3.; else { rim = smoothstep(.03, .0, abs(q - .60)) + smoothstep(.03, .0, abs(q - .93)); float a = atan(r.x, r.y) * 24. / TAU; float w = abs(fract(a + q * 5.) - .5), v = abs(fract(a - q * 5.) - .5); return max(rim, smoothstep(.16, .06, min(w, v)) * step(.63, q) * step(q, .90)); } }
  else { p = vec2(atan(r.x, r.z) * 1.35, r.y * 1.9); rim = smoothstep(.05, .02, abs(r.y - .47)); }
  vec2 g = p * 1.7; vec2 c = floor(g); vec2 f = g - c - .5; float h = h12(c + 7.); f += (vec2(h, fract(h * 57.)) - .5) * .35;
  float s = .30 + .35 * h, a = smoothstep(.06, -.02, petal(f / s, 5. + floor(h * 3.)) * s); a *= 1. - smoothstep(.10, .06, length(f) ) + .0; float vine = smoothstep(.05, .02, abs(f.y - .22 * sin(g.x * 3.1 + h) * .6)) * .8;
  vec2 g2 = p * 4.; float l = smoothstep(.02, -.05, length((fract(g2) - .5) * vec2(1, 2.2)) - .22) * step(.55, h12(floor(g2)));
  return clamp(max(max(a, rim), max(vine * .8, l * .75)), 0., 1.);
}
void main() {
  if (uCoreOn > .5) { o = vec4(fog(uCoreCol * .25, vP), 1); return; }
  vec3 n = normalize(vN), v = normalize(uCam - vP), c = vC; float rough = .7, spec = .04, sheen = 0., sss = 0., metal = 0., glow = 0., iri = 0., ao = vAO;
  if (dot(n, v) < 0.) n = -n;
  int m = vM; float seed = vT.z;
  if (m == 1) { rough = .15; spec = .05; sss = .25; c *= .9 + .2 * vn(vR.xy * 22. + vR.z * 9.); }
  else if (m == 2) { rough = .85; sheen = .55; sss = .35; }
  else if (m == 3) { rough = .16; iri = .55; sss = .3; vec2 s = vec2(vR.x + vR.y, vR.x - vR.y) * 9.; n = normalize(n + (qrot(vec4(0, 0, 0, 1), vec3(sin(s.x * PI) * .08, sin(s.y * PI) * .08, 0)))); }
  else if (m == 4) { rough = .6; sheen = .45; c *= .72 + .5 * vn(vec2(vR.x * 34. + vR.z * 20., vR.y * 6.)); }
  else if (m == 5) { rough = .07; spec = .06; sss = .1; }
  else if (m == 6) { rough = .20; metal = 1.; c *= .75 + .5 * vn(vR.xy * 7.); }
  else if (m == 7) { glow = 1.; rough = .1; }
  else if (m == 8) { rough = .10; spec = .055; sss = .9; }
  else if (m == 9) { rough = .55; sss = .8; c *= .85 + .3 * vn(vR.xy * 14.); }
  else if (m == 10) { rough = .06; c = mix(c, vec3(.010, .045, .30), china(vR, vRN) * .93); }
  else if (m == 11) { rough = .1; vec2 d = vR.xy - uDial; float q = length(d) / .74, a = atan(d.x, d.y); float t = abs(fract(a * 12. / TAU + .5) - .5) / 12. * TAU * q; float ink = smoothstep(.035, .02, t) * step(.66, q) * step(q, .90); float u = abs(fract(a * 60. / TAU + .5) - .5) / 60. * TAU * q; ink = max(ink, smoothstep(.014, .006, u) * step(.90, q) * step(q, .96));
    for (int i = 0; i < 2; i++) { float w = i == 0 ? uClock.x : uClock.y + seed * 9.; vec2 e = vec2(sin(w), cos(w)); float L = i == 0 ? .80 : .54, al = dot(d, e) / .74; ink = max(ink, smoothstep(.035, .015, abs(dot(d, vec2(e.y, -e.x))) - .02 * (1. - al)) * step(-.12, al) * step(al, L)); } c = mix(c, vec3(.02, .015, .03), ink); }
  else if (m == 12) { rough = .04; vec3 d = normalize(vR); float q = acos(clamp(d.z, -1., 1.)), a = atan(d.x, d.y); vec3 ic = turnHue(vec3(.05, .28, .62), seed * 2.6 - .9);
    vec3 e = vec3(.92, .86, .80); e = mix(e, vec3(.62, .05, .04), smoothstep(.62, 1.7, q) * (.25 + .9 * smoothstep(.55, .85, vn(vec2(a * 9., q * 4. + sin(a * 5.) * .6 + seed * 40.))))); float f = vn(vec2(a * 22., q * 5.)) * .8 + .5; e = mix(e, ic * f * (1. + 1.4 * smoothstep(.34, .22, q)), smoothstep(.56, .53, q)); e *= 1. - .7 * smoothstep(.05, .0, abs(q - .545)); e = mix(e, vec3(.003), smoothstep(.255, .235, q + .02 * sin(uTime * 1.3 + seed * 9.))); c = e; }
  else if (m == 13) { rough = .15; sss = .3; float a = atan(vR.x, vR.z) * 14. / TAU, y = vR.y * 7.; a += .5 * mod(floor(y), 2.); vec2 f = vec2(fract(a) - .5, fract(y) - .5) * vec2(.9, 1); float s = length(f * vec2(1.5, 1)); c = mix(c, vec3(.85, .55, .12), smoothstep(.20, .14, s)); ao *= .6 + .4 * smoothstep(.16, .34, s); }
  c = turnHue(c, (vT.w > 0. ? 0. : vT.x) + uFever * .9 * sin(vP.y * 1.3 - uTime * .8 + vP.x * .7)) * vT.y;
  if (vT.w > 0.) { vec3 d = vec3(floor(vT.w / 65536.), mod(floor(vT.w / 256.), 256.), mod(vT.w, 256.)) / 255.; d *= d; float l = sqrt(dot(c, vec3(.3, .55, .15))); c = mix(c, d * (.62 + 1.1 * l), vT.x); ao = mix(ao, 1., vT.x * .6); }
  vec3 r = reflect(-v, n); float nv = sat(dot(n, v)), nl = dot(n, uKey), fres = pow(1. - nv, 5.);
  if (iri > 0.) c = mix(c, c * (.6 + .8 * (.5 + .5 * cos(TAU * (nv * 1.4 + vec3(0, .33, .67) + vR.y * .4)))), iri);
  float sh = shadow(vP, n), wrap = sss * .45, dif = sat((nl + wrap) / (1. + wrap)); vec3 bleed = mix(vec3(1), vec3(1.25, .82, .66), sss * (1. - sat(nl)));
  vec3 amb = mix(uGround, uSky, n.y * .5 + .5);
  vec3 L = uKeyCol * dif * mix(sh, 1., sss * .12) * bleed + amb * ao;
  float ra = sat(dot(n, normalize(vec3(-.9, .15, -.45)))), rb = sat(dot(n, normalize(vec3(.95, .05, -.35)))); L += (uRimA * ra * ra + uRimB * rb * rb) * ao;
  L += uKeyCol * sss * .16 * pow(sat(dot(-v, uKey) * .5 + .5), 2.) * (1. - nv) * sh;
  vec3 col = c * L * (1. - metal) * mix(.55, 1., ao);
  col += sheen * pow(1. - nv, 2.5) * (c + .12) * (L * .7);
  vec3 F = mix(vec3(spec), c, metal); F += (max(vec3(1. - rough), F) - F) * fres * (metal > .5 ? 1. : .55);
  col += F * room(r, rough) * (1. - metal * .1) * mix(mix(.35, 1., sh), 1., .25) * mix(.4, 1., ao);
  if (glow > 0.) { float core = .10 + .85 * pow(nv, 2.6); float flick = 1. + .25 * sin(uTime * 3. + seed * 50.) * sin(uTime * 1.7 + seed * 31.); vec3 e = c * (uGlow * flick) * core; e += (c * .8 + vec3(1., .85, .6)) * uGlow * flick * 1.5 * pow(nv, 7.); col = col * .35 + e; }
  o = vec4(fog(col, vP), 1);
}`;

/* The ledge he leans on, with whatever is carved into the front of it. */
export const LEDGE_VS = `in vec3 aPos; uniform mat4 uVP; uniform vec4 uBox; out vec3 vP; void main() { vP = aPos; gl_Position = uVP * vec4(aPos, 1); }`;
export const LEDGE_FS = MATH + LIGHT + `
in vec3 vP; out vec4 o; uniform vec4 uBox; uniform sampler2D tText; uniform vec4 uTextBox; uniform float uCarve; uniform vec3 uStoneA, uStoneB;
float marble(vec3 p) { float s = 0., a = .5; vec2 q = p.xy * 1.1 + p.z * vec2(.7, .4); for (int i = 0; i < 5; i++) { s += a * abs(vn(q + 9.) * 2. - 1.); q = mat2(1.6, 1.2, -1.2, 1.6) * q + s * .7; a *= .5; } return s; }
void main() {
  // uBox: top, front, radius of the edge
  vec3 p = vP; float a = sat((p.z - uBox.y + uBox.z) / uBox.z), b = sat((uBox.x - p.y) / uBox.z); vec3 n = p.y > uBox.x - 1e-3 ? vec3(0, 1, 0) : normalize(vec3(0, 1. - b, b) + 1e-4); vec3 v = normalize(uCam - p);
  float m = marble(p); vec3 c = mix(uStoneA, uStoneB, smoothstep(.10, .55, m)); c = mix(c, uStoneA * .35, smoothstep(.10, .02, m) * .8);
  vec2 q = (p.xy - uTextBox.xy) / uTextBox.zw * .5 + .5; float ink = 0., edge = 0.;
  if (n.z > .9 && all(greaterThan(q, vec2(0))) && all(lessThan(q, vec2(1)))) { ink = texture(tText, q).r; vec2 e = vec2(.0022, .012); edge = texture(tText, q + vec2(e.x, -e.y)).r - texture(tText, q - vec2(e.x, -e.y)).r; }
  float ch = smoothstep(1. - uCarve, 1.12 - uCarve, 1. - q.x * .9); ink *= ch; edge *= ch;
  vec3 gold = vec3(.95, .62, .20); c = mix(c, gold * .55, ink); n = normalize(n + vec3(edge, -edge, 0) * .9);
  float nv = sat(dot(n, v)), sh = shadow(p, n); vec3 L = uKeyCol * sat(dot(n, uKey)) * sh + mix(uGround, uSky, n.y * .5 + .5) * .8;
  float back = smoothstep(.55, 1.25, p.z); if (n.y > .5) L *= mix(.25, 1., back);
  vec3 col = c * L + room(reflect(-v, n), mix(.18, .28, ink)) * mix(vec3(.03 + .5 * pow(1. - nv, 5.)), gold * .8, ink) * mix(.4, 1., sh); o = vec4(fog(col, p), 1);
}`;

/* Marbled paper, floated and combed. It starts as an old master's brown dark and the colour comes up as he eats. */
export const SKY_FS = MATH + `
in vec2 uv; out vec4 o; uniform vec3 uC[5]; uniform vec2 uAspect; uniform float uTime, uWake, uComb;
void main() {
  vec2 p = (uv - vec2(.5, .56)) * uAspect * 2.1; vec2 q = p; float t = uTime * .05;
  float r = length(q), a = atan(q.x, q.y);
  q += .22 * vec2(sin(q.y * 1.7 + t * 5.), cos(q.x * 1.9 - t * 4.));
  for (float i = 1.; i < 5.; i++) q += .34 / i * vec2(sin(q.y * i * 1.55 + t * (3. + i) + i * 1.7), cos(q.x * i * 1.45 - t * (4. - i) + i * 2.3));
  q.y += uComb * .11 * (abs(fract(q.x * 2.3) - .5) * 4. - 1.);                    // the comb goes through
  q += .035 * vec2(sin(q.y * 13. + t * 9.), sin(q.x * 11. - t * 7.));
  float v = (length(q * vec2(1, .8)) - t * 1.6) * 3.3 + .9 * sin(a * 3. + t * 3. + r), k = floor(v), f = v - k; int i0 = int(mod(k, 5.));
  float w = fwidth(v) * 1.2 + .015; vec3 c = mix(uC[i0], uC[(i0 + 1) % 5], smoothstep(.5 - .5 * w, .5 + .5 * w, f) );
  float f2 = abs(fract(v * 2. + .5) - .5); c = mix(c, uC[(i0 + 3) % 5], smoothstep(.09 + w, .09, abs(f - .5)) * .85); c = mix(uC[0] * .5, c, smoothstep(.02, .02 + w * 1.5, abs(f - .5)) * .7 + .3);
  c *= .86 + .28 * vn(q * 26.);                                                    // size and paper
  vec3 dark = vec3(.034, .014, .009) * (1.4 + 3.2 * exp(-2.2 * dot(p - vec2(-.55, .35), p - vec2(-.55, .35))) + .5 * vn(p * 3.));
  float halo = exp(-1.1 * dot(p * vec2(.8, 1), p * vec2(.8, 1)));
  c *= mix(.52, .20, halo) * 1.25; o = vec4(mix(dark, c, uWake * smoothstep(-.4, .9, uWake * 1.6 - .35 * r + .25 * sin(a * 5. + r * 3.))), 1);
}`;
export const FAR_FS = `in vec2 uv; out vec4 o; uniform sampler2D tMap; uniform float uGain; void main() { o = vec4(texture(tMap, uv).rgb * uGain, 1); }`;

/* Dark in the corners where things meet, from depth alone, at half size. */
export const AO_FS = MATH + `
in vec2 uv; out vec4 o; uniform sampler2D tDepth; uniform vec4 uProj; uniform float uRadius;  // uProj: near, far, tan half height, aspect
float lin(float d) { return uProj.x * uProj.y / (uProj.y - d * (uProj.y - uProj.x)); }
void main() {
  float d = texture(tDepth, uv).r; if (d >= .99999) { o = vec4(1); return; }
  float z = lin(d), a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * TAU, s = 0.; vec2 px = uRadius / (z * uProj.z * 2.) * vec2(1. / uProj.w, 1);
  float dx = lin(texture(tDepth, uv + vec2(.0015, 0)).r) - z, dy = lin(texture(tDepth, uv + vec2(0, .0015 * uProj.w)).r) - z; if (abs(dx) > uRadius * .2) dx = 0.; if (abs(dy) > uRadius * .2) dy = 0.; vec2 g = vec2(dx, dy) / vec2(.0015, .0015 * uProj.w);
  for (int i = 0; i < 9; i++) { float r = sqrt((float(i) + .5) / 9.); vec2 q = vec2(cos(a), sin(a)) * r * px; a += 2.39996; float e = z + dot(g, q) - lin(texture(tDepth, uv + q).r); s += sat(e / uRadius * 3. - .06) * smoothstep(1.6, .5, e / uRadius); }
  o = vec4(1. - s / 9. * 1.15);
}`;
export const DOWN_FS = `in vec2 uv; out vec4 o; uniform sampler2D tMap; uniform vec2 uPx; uniform float uCut;
vec3 s(vec2 d) { vec3 c = texture(tMap, uv + d * uPx).rgb; if (uCut > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uCut, uCut * 2.2, l); c = min(c, 12.); } return c; }
void main() { o = vec4((s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1))) * .25, 1); }`;
export const UP_FS = `in vec2 uv; out vec4 o; uniform sampler2D tMap, tAdd; uniform vec2 uPx; void main() { vec3 c = vec3(0); for (int i = 0; i < 8; i++) { float a = float(i) * .785398; c += texture(tMap, uv + vec2(cos(a), sin(a)) * uPx * 1.4).rgb; } o = vec4(c / 8. + texture(tAdd, uv).rgb, 1); }`;

/* The picture: light, a little fever, and to begin with a few hundred years of varnish. */
export const FINAL_FS = MATH + `
in vec2 uv; layout(location = 0) out vec4 o; uniform sampler2D tScene, tBloom, tAO, tTrail; uniform vec2 uSize, uFocus; uniform float uTime, uFever, uOld, uTrail, uFade, uExposure, uBloomAmt; uniform vec3 uFadeCol;
vec3 tone(vec3 c) { // holds on to colour where the light is strong
  c *= uExposure; float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); const float s = .66; if (p < s) return c;
  float q = 1. - s, n = 1. - q * q / (p + q - s); c *= n / p; return mix(c, vec3(n), 1. - 1. / (.12 * (p - n) + 1.)); }
vec2 cell(vec2 p) { vec2 i = floor(p), f = p - i; float a = 9., b = 9.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), q = g + vec2(h12(i + g), h12(i + g + 71.)) - f; float d = dot(q, q); if (d < a) { b = a; a = d; } else b = min(b, d); } return vec2(sqrt(a), sqrt(b)); }
void main() {
  vec2 asp = vec2(uSize.x / uSize.y, 1), p = (uv - uFocus) * asp; float r = length(p);
  vec2 w = uv + uFever * .0065 * vec2(sin(p.y * 9. + uTime * 1.1 + r * 6.), cos(p.x * 8. - uTime * .9 + r * 5.)) / asp * smoothstep(.05, .7, r);
  float ca = .0012 + uFever * .0035 * r; vec2 dir = p / asp * ca * 2.;
  vec3 c = texture(tScene, w).rgb; c.r = texture(tScene, w + dir).r; c.b = texture(tScene, w - dir).b;
  vec2 h = 1.2 / uSize; vec3 nb = texture(tScene, w + vec2(h.x, 0)).rgb + texture(tScene, w - vec2(h.x, 0)).rgb + texture(tScene, w + vec2(0, h.y)).rgb + texture(tScene, w - vec2(0, h.y)).rgb; c = max(c + (c - nb * .25) * .35, 0.);
  float ao = texture(tAO, w).r * .4 + (texture(tAO, w + h * 2.).r + texture(tAO, w - h * 2.).r + texture(tAO, w + vec2(h.x, -h.y) * 2.).r + texture(tAO, w - vec2(h.x, -h.y) * 2.).r) * .15; c *= mix(vec3(.16, .07, .10), vec3(1), ao);
  c += texture(tBloom, w).rgb * uBloomAmt; c *= 1. - .42 * smoothstep(.55, 1.25, length((uv - .5) * vec2(1.25, 1.1)) * 1.35);
  c = tone(c); c = pow(c, vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .32); c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 1.05);
  if (uTrail > 0.) { vec2 z = uFocus + (uv - uFocus) * (1. - .012 * uTrail) + .0012 * vec2(sin(uTime + p.y * 5.), cos(uTime * .8 + p.x * 5.)); vec3 t = turnHue(texture(tTrail, z).rgb, .10 * uTrail) * .985; c = mix(c, max(c, t), min(.93, uTrail) * smoothstep(-.42, -.24, uv.y - uFocus.y + step(uTrail, .0))); }
  if (uOld > 0.) { // cracked varnish and canvas
    vec2 q = uv * asp * 26.; q += 1.3 * vec2(vn(q * .5), vn(q * .5 + 40.)); vec2 e = cell(q), e2 = cell(q * 2.7 + 9.); float crack = smoothstep(.055, .0, e.y - e.x) * .75 + smoothstep(.05, .0, e2.y - e2.x) * .35 * vn(q * .3); float weave = .5 + .25 * sin(uv.x * uSize.x * 1.25) + .25 * sin(uv.y * uSize.y * 1.25);
    vec3 old = c * vec3(1.02, .93, .74) * (1. - .55 * crack) * (.95 + .07 * weave) + vec3(.022, .015, .004); c = mix(c, old, uOld * smoothstep(-.2, .6, uOld * 1.9 - r * .7 + .0)); }
  c = mix(c, uFadeCol, uFade); o = vec4(c + (h12(gl_FragCoord.xy + fract(uTime) * 61.) - .5) / 255., 1);
}`;
export const COPY_FS = `in vec2 uv; out vec4 o; uniform sampler2D tMap; void main() { o = texture(tMap, uv); }`;
