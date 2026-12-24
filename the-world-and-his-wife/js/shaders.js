// Everything the graphics card does. Colours are light until film() turns them into what the screen shows.
const FILM = `
uniform float uOpen;
vec3 film(vec3 c) { c *= uOpen; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); return pow(clamp(c, 0., 1.), vec3(.4545)); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`;

// ---- the two figures ----
const SKIN = `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aD; layout(location=3) in uvec4 aI; layout(location=4) in vec4 aW;
uniform vec4 uB[72]; uniform float uFlip;
void bones(out vec3 P, out vec3 N) {
  vec4 a = vec4(0), b = a, c = a, p = vec4(aP.xyz * 1.2 + vec3(0, 1, 0), 1); vec3 n = aN.xyz;
  for (int k = 0; k < 4; k++) { int i = int(aI[k]) * 3; float w = aW[k]; a += w * uB[i]; b += w * uB[i + 1]; c += w * uB[i + 2]; }
  P = vec3(dot(a, p), dot(b, p), dot(c, p)); N = normalize(vec3(dot(a.xyz, n), dot(b.xyz, n), dot(c.xyz, n)));
}`;
const CLOTH = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aD; uniform float uFlip;
void bones(out vec3 P, out vec3 N) { P = aP; N = aN; }`;
const vertex = from => (from ? CLOTH : SKIN) + `
uniform mat4 uView; out vec3 vP, vN, vD; out float vKind;
void main() { bones(vP, vN); vD = aD.xyz; vKind = ${from ? '0.' : 'aP.w * 32767.'}; gl_Position = uView * vec4(vP.x, vP.y * uFlip, vP.z, 1); }`;
export const bodyVS = vertex(0), clothVS = vertex(1);
const depthOnly = from => (from ? CLOTH : SKIN) + `uniform mat4 uView; uniform float uGrow; out float vW; void main() { vec3 P, N; bones(P, N); P += N * uGrow; gl_Position = uView * vec4(P.x, P.y * uFlip, P.z, 1); vW = gl_Position.w; }`;
export const bodyDepthVS = depthOnly(0), clothDepthVS = depthOnly(1);
export const depthFS = `void main() {}`;
// What covers the Sun: anything nearer than it is
export const coverFS = `in float vW; uniform float uFar; out vec4 o; void main() { if (vW > uFar) discard; o = vec4(0, 0, 0, 1); }`;

const LIGHT = FILM + `
uniform vec3 uEye, uSun; uniform float uTime, uFlip; uniform mat4 uShade; uniform sampler2DShadow uDark;
in vec3 vP, vN, vD; in float vKind; out vec4 o;
// How much of the Sun gets past him (who 0) or her (who 1)
float past(vec3 P, vec3 N, float who) {
  vec4 q = uShade * vec4(P + N * .006, 1); vec3 s = q.xyz / q.w * .5 + .5; if (min(s.x, s.y) < .004 || max(s.x, s.y) > .996) return 1.; s.x = s.x * .5 + who * .5; s.z -= .0006; float r = 0.; vec2 e = vec2(.5, 1.) / 1024.;
  float a = 6.283 * fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))), c = cos(a), d = sin(a); mat2 m = mat2(c, d, -d, c) * 1.6;
  r += texture(uDark, vec3(s.xy + m * vec2(.9, .1) * e, s.z)); r += texture(uDark, vec3(s.xy + m * vec2(-.5, .7) * e, s.z)); r += texture(uDark, vec3(s.xy + m * vec2(-.3, -.8) * e, s.z)); r += texture(uDark, vec3(s.xy + m * vec2(.1, .1) * e, s.z)); return r * .25;
}
// Bends a normal by a slope that is painted on the planet. g is uphill on the planet, k is metres of figure per planet radius.
struct Skin { vec3 r1, r2, dx, dy; float det, k, even; };
Skin skin(vec3 N, vec3 d) { Skin s; vec3 px = dFdx(vP), py = dFdy(vP); s.dx = dFdx(d); s.dy = dFdy(d); s.r1 = cross(py, N); s.r2 = cross(N, px); s.det = dot(px, s.r1); s.k = sqrt(abs(s.det) / (length(cross(s.dx, s.dy)) + 1e-14)); vec3 t = normalize(px), b = cross(N, t), p = dot(t, s.r1) * s.dx + dot(t, s.r2) * s.dy, q = dot(b, s.r1) * s.dx + dot(b, s.r2) * s.dy; s.even = smoothstep(.30, .95, 2. * length(cross(p, q)) / (dot(p, p) + dot(q, q) + 1e-20)); return s; } // even: 1 where the map is not stretched
vec3 onPlanet(Skin s, vec3 v) { vec3 q = (dot(v, s.r1) * s.dx + dot(v, s.r2) * s.dy) / (abs(s.det) < 1e-14 ? 1e-14 : s.det); float l = length(q); return l > .08 ? q * .08 / l : q; }
vec3 bend(Skin s, vec3 N, vec3 g, float much) { vec3 q = sign(s.det) * (dot(g, s.dx) * s.r1 + dot(g, s.dy) * s.r2) * s.k * much; return normalize(abs(s.det) * N - q); }
vec3 slope(vec3 d, vec2 enc, float gain) { vec2 g = enc * 2. - 1.; g = g * abs(g) / gain; vec3 e = normalize(cross(vec3(0, 1, 0), d)); return e * g.x + cross(d, e) * g.y; }`;
const SUNLIGHT = '2.0';

// He is the Earth: ground, sea, weather with its own shadow, air, and the lights that come on where the Sun is not.
export const earthFS = LIGHT + `
uniform samplerCube uLand, uMore; uniform vec3 uHer; uniform float uMoonlit;
vec3 weather(vec3 d) { float a = uTime * .011; d += .022 * sin(d.yzx * 6. + vec3(0, 2, 4) + uTime * .05) + .010 * sin(d.zxy * 15. - uTime * .07); float c = cos(a), s = sin(a); return vec3(c * d.x + s * d.z, d.y, c * d.z - s * d.x); }
void main() {
  vec3 V = normalize(uEye - vP), N = normalize(vN), d = normalize(vD), L = normalize(uSun - vP); 
  Skin s = skin(N, d); float nv = clamp(dot(N, V), 0., 1.), ng = dot(N, L);
  vec4 land = texture(uLand, d), more = texture(uMore, d); float water = land.a; more.r = max(more.r - .07, 0.) * 1.075;
  vec3 up = onPlanet(s, -(V - N * dot(V, N)) / max(nv, .3) * .0035), toSun = onPlanet(s, (L - N * ng) / max(ng, .35) * .008);
  float c = texture(uMore, weather(d + up)).g, cs = texture(uMore, weather(d + toSun)).g; c = smoothstep(.14, 1.05, c); cs = smoothstep(.14, 1.05, cs);
  float sunny = past(vP, N, 0.) * past(vP, N, 1.);
  vec3 N2 = bend(s, N, slope(d, more.ba, 60.), 14. * (1. - water) * mix(.3, 1., s.even)); float nl = max(dot(N2, L), 0.) * smoothstep(-.02, .10, ng);
  vec3 warm = mix(vec3(1., .36, .10), vec3(1., .97, .92), smoothstep(-.02, .34, ng)), sun = warm * ${SUNLIGHT} * sunny;
  vec3 g = pow(land.rgb, vec3(2.2)); g = mix(g * 1.25, g * vec3(.75, 1.05, 1.25) + vec3(.001, .010, .030), water); g = mix(vec3(dot(g, vec3(.3, .6, .1))), g, 1.18);
  float ice = water * smoothstep(.978, .997, d.y + .012 * sin(d.x * 40. + 3. * sin(d.z * 31.))); g = mix(g, vec3(.42, .50, .58), ice);
  vec3 col = g * sun * nl * (1. - .62 * cs);
  vec3 H = normalize(L + V); float nh = max(dot(N, H), 0.), glint = pow(nh, 38.) * .34 + pow(nh, 420.) * 2.2; col += sun * glint * water * (1. - ice) * (1. - c) * smoothstep(0., .15, ng) * (.25 + .75 * pow(1. - max(dot(V, H), 0.), 3.));
  c *= mix(.30, 1., s.even); float white = clamp(ng * .88 + .12, 0., 1.) * smoothstep(-.16, .10, ng); col = mix(col, vec3(.58, .605, .64) * sun * white * (.86 + .5 * clamp(c - cs, -.6, .5)), c * .92);
  // air
  float rim = pow(1. - nv, 2.4), lit = smoothstep(-.30, .40, ng) * mix(.25, 1., sunny), toward = pow(max(dot(-V, L), 0.), 5.);
  vec3 air = mix(vec3(1., .30, .08), vec3(.20, .50, 1.), smoothstep(-.18, .20, ng)); col = col * (1. - .45 * rim * lit) + air * lit * (.035 + .95 * rim * (1. + 2.5 * toward)) * 1.25;
  // night
  float night = 1. - smoothstep(-.10, .10, ng) * sunny, town = more.r * more.r; col += night * (1. - .8 * c) * (vec3(1., .62, .26) * more.r * 2.1 + vec3(1., .86, .60) * pow(more.r, 4.) * 5.);
  col += (g * (1. - c) + c * .5) * (vec3(.55, .62, .75) * uMoonlit * .055 * pow(clamp(dot(N, normalize(uHer - vP)) * .6 + .4, 0., 1.), 2.) + vec3(.006, .009, .016));
  // now and then a storm
  vec2 cell = floor(vec2(atan(d.x, d.z) * 5., d.y * 7.)); float tick = floor(uTime * 1.3 + hash(cell) * 9.); if (hash(cell + tick * .37) > .985) { float f = fract(uTime * 1.3 + hash(cell) * 9.); col += night * c * vec3(.75, .8, 1.) * exp(-f * 9.) * .9 * smoothstep(.35, 0., length(fract(vec2(atan(d.x, d.z) * 5., d.y * 7.)) - .5)); }
  // northern lights, and southern: a ring round each magnetic pole
  float m = abs(dot(d, normalize(vec3(-.154, .987, .048)))), ring = exp(-pow((acos(min(m, 1.)) - .36 - .03 * sin(atan(d.x, d.z) * 3. + uTime * .2)) / .045, 2.)), a = atan(d.x, d.z), ray = .55 + .45 * sin(a * 23. + 4. * sin(a * 5. + uTime * .4) + uTime * .7); col += night * ring * ray * (vec3(.10, .95, .45) + vec3(.35, .05, .5) * ray * ray) * .15 * mix(.55, 1., s.even);
  if (vKind > .5) { float q = pow(nh, 90.); col += sun * q * .5 * smoothstep(0., .1, ng); }
  o = vec4(film(col), 1);
}`;

// She is the Moon: no air, so the shadows are black, except his, which is red with every sunrise and sunset there is.
export const moonFS = LIGHT + `
uniform samplerCube uMoon, uRough; uniform vec3 uHim; uniform float uEarthlit, uRelief; uniform vec4 uHits[24];
void main() {
  vec3 V = normalize(uEye - vP), N = normalize(vN), d = normalize(vD), L = normalize(uSun - vP); float inside = 0.; if (!gl_FrontFacing) { N = -N; inside = 1.; }
  Skin s = skin(N, d); vec3 a = texture(uMoon, d).rgb * .92, g = slope(d, texture(uRough, d).rg, 2.2);
  vec3 tint = a / dot(a, vec3(.333)); float lum = dot(a, vec3(.333)); lum = pow(lum, 3.8) * .57; vec3 alb = lum * mix(vec3(1.), tint, 1.5);
  for (int i = 0; i < 24; i++) { vec4 h = uHits[i]; if (h.w <= 0.) continue; float r = acos(clamp(dot(d, h.xyz), -1., 1.)) / h.w; if (r > 5.) continue; vec3 away = normalize(d - h.xyz * dot(d, h.xyz) + 1e-6);
    g += away * (r < 1. ? 2.6 * r * r * r : -2.2 * exp(-(r - 1.) * 5.)) * .55; vec3 e = normalize(cross(vec3(.31, .8, .5), h.xyz)); float an = atan(dot(away, e), dot(away, cross(h.xyz, e))), ray = pow(.5 + .5 * sin(an * 7. + sin(an * 13.) * 2.), 3.); alb += .42 * exp(-r * .75) * (r < 1. ? .06 : .30 + ray); }
  vec3 N2 = bend(s, N, g, uRelief * mix(.25, 1., s.even)); float ng = dot(N, L), nl = max(dot(N2, L), 0.) * smoothstep(-.02, .06, ng), nv = max(dot(N2, V), 0.); float face = mix(nl, 1.6 * nl / (nl + nv + .12), .55);
  float self = past(vP, N, 1.), his = past(vP, N, 0.); vec3 sun = ${SUNLIGHT} * self * (vec3(1., .985, .95) * his + vec3(.30, .055, .012) * (1. - his));
  vec3 col = alb * sun * face * (1. - .75 * inside);
  vec3 H = normalize(L + V); if (vKind > .5) { float nh = max(dot(N, H), 0.); alb = max(alb, vec3(.5)); col = alb * sun * (nl * .8 + pow(nh, 60.) * 1.6); }
  vec3 E = normalize(uHim - vP); col += alb * (vec3(.28, .50, 1.) * (.022 + uEarthlit * .46) * pow(clamp(dot(N2, E) * .7 + .3, 0., 1.), 2.) + vec3(.011, .014, .024) * pow(N2.y * .5 + .5, 2.) + vec3(.030, .036, .050) * pow(1. - nv, 3.)) * (1. - .6 * inside);
  o = vec4(film(col), 1);
}`;

// His air, a hand's breadth outside him
export const airVS = SKIN + `uniform mat4 uView; uniform float uGrow; out vec3 vP, vN, vD; void main() { bones(vP, vN); vP += vN * uGrow; vD = aD.xyz; gl_Position = uView * vec4(vP.x, vP.y * uFlip, vP.z, 1); }`;
export const airFS = FILM + `uniform vec3 uEye, uSun; uniform float uTime; in vec3 vP, vN, vD; out vec4 o;
void main() {
  vec3 V = normalize(uEye - vP), N = normalize(vN), L = normalize(uSun - vP), d = normalize(vD); float nv = dot(N, V), ng = dot(N, L); if (nv <= 0.) discard;
  float thick = pow(smoothstep(0., .6, nv), 1.5) * (1. - smoothstep(.34, .66, nv)) * 1.1, lit = smoothstep(-.42, .45, ng), toward = pow(max(dot(-V, L), 0.), 5.);
  vec3 air = mix(vec3(1., .27, .06), vec3(.16, .46, 1.), smoothstep(-.22, .16, ng)); vec3 col = air * thick * lit * (.42 + 2.2 * toward);
  float a = atan(d.x, d.z), m = abs(dot(d, normalize(vec3(-.154, .987, .048)))), ring = exp(-pow((acos(min(m, 1.)) - .36 - .03 * sin(a * 3. + uTime * .2)) / .06, 2.)), ray = .35 + .65 * pow(.5 + .5 * sin(a * 31. + 4. * sin(a * 6. + uTime * .5) + uTime * .9), 2.); col += ring * ray * smoothstep(.15, -.2, ng) * thick * vec3(.12, 1., .50) * .45;
  o = vec4(film(col), 0);
}`;

// ---- the sky and the water ----
export const screenVS = `out vec2 vUv; void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); vUv = p * .5 + .5; gl_Position = vec4(p, 1, 1); }`;
export const skyFS = FILM + `
uniform mat4 uRay; uniform vec3 uEye, uOrb; uniform mat4 uTurn; uniform samplerCube uMilky; uniform sampler2D uMirror; uniform float uTime, uFlip, uBare; uniform vec4 uRings[14]; uniform vec2 uSize; in vec2 vUv; out vec4 o;
vec3 heaven(vec3 r) { vec3 q = mat3(uTurn) * r, m = texture(uMilky, q).rgb; m = m * m; m = pow(m, vec3(1.35)) * .030 * clamp(uOpen * uOpen - .75, 0., 2.2) * vec3(.86, .95, 1.15); float low = exp(-abs(r.y) * 7.), at = max(dot(r, normalize(uOrb - uEye)), 0.); return m * (1. - .7 * low) + vec3(.0016, .0024, .0052) + low * (vec3(.004, .008, .020) + vec3(.020, .020, .034) * pow(at, 6.) * uBare); }
void main() {
  vec4 q = uRay * vec4(vUv * 2. - 1., 1, 1); vec3 r = normalize(q.xyz / q.w - uEye); if (uFlip < 0.) { o = vec4(film(heaven(vec3(r.x, abs(r.y), r.z))), 1); return; }
  if (r.y >= -.0004) { o = vec4(film(heaven(r)), 1); return; }
  float t = -uEye.y / r.y; vec3 P = uEye + r * t; vec2 g = vec2(0); float px = t * .0012 / max(-r.y, .05);
  // every step they take sends a ring over the water
  for (int i = 0; i < 14; i++) { vec4 k = uRings[i]; float age = uTime - k.z; if (k.w <= 0. || age < 0. || age > 11.) continue; vec2 v = P.xz - k.xy; float R = length(v) + 1e-4, front = .42 * age + .05, e = (R - front) / (.07 + .055 * age); if (abs(e) > 3.) continue; float w = mix(46., 17., smoothstep(0., 5., age)); g += v / R * cos((R - front) * w) * exp(-e * e) * k.w * .13 * exp(-age * .36) * smoothstep(.12, .03, px); }
  g += (vec2(cos(P.x * 3.1 + P.z * 1.7 + uTime * .5), cos(P.z * 3.7 - P.x * 1.3 + uTime * .43)) * .0035 + vec2(cos(P.x * 11. - P.z * 7. + uTime * .9), cos(P.z * 13. + P.x * 6. - uTime * .8)) * .0025) * smoothstep(.09, .01, px);
  vec3 n = normalize(vec3(-g.x, 1, -g.y)); float look = -r.y, fres = mix(.16, .78, pow(1. - look, 3.)); vec2 uv = gl_FragCoord.xy / uSize; uv += vec2(n.x * .55, n.z * .55 - 0.) * mix(.35, 1., look) * vec2(uSize.y / uSize.x, 1.);
  uv.y = min(uv.y, .999); vec3 c = texture(uMirror, clamp(uv, .002, .998)).rgb;
  vec3 h = reflect(r, n), to = normalize(uOrb - P); float s = max(dot(h, to), 0.); vec3 gl = vec3(1., .93, .80) * (pow(s, 1500.) * 5. + pow(s, 160.) * .10) * uBare;
  float far = exp(-max(t - 9., 0.) * .05); o = vec4(mix(film(heaven(vec3(r.x, -r.y, r.z)) * .9), c * sqrt(fres), far), 1); o.rgb = 1. - (1. - o.rgb) * (1. - film(gl));
}`;
export const starVS = `layout(location=0) in vec3 aD; layout(location=1) in float aM; layout(location=2) in vec4 aC; uniform mat4 uView, uTurn; uniform vec3 uEye; uniform float uFlip, uDot, uBright, uTime; out vec3 vC;
void main() { vec3 d = transpose(mat3(uTurn)) * aD; if (d.y < .004) { gl_Position = vec4(2, 2, 2, 1); return; } gl_Position = uView * vec4(d.x, d.y * uFlip, d.z, 0); gl_Position.z = gl_Position.w * .99999; float m = aM * 6.9; float b = pow(2., m - 5.2) * uBright * smoothstep(0., .10, d.y) * (1. + .25 * sin(uTime * 3. + aD.x * 900.) * exp(-d.y * 4.)); float s = clamp(1.1 + .42 * m, 1.3, 4.2); gl_PointSize = s * uDot; vC = mix(vec3(1), aC.rgb, .7) * b * 2.4 / (s * .55); }`;
export const starFS = FILM + `in vec3 vC; out vec4 o; void main() { vec2 p = gl_PointCoord * 2. - 1.; o = vec4(film(vC * exp(-dot(p, p) * 3.2)), 0); }`;

// ---- the Sun ----
export const orbVS = `uniform mat4 uView; uniform vec3 uOrb, uX, uY; uniform float uFlip, uR, uBack; out vec2 vQ; void main() { vQ = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vec3 P = uOrb + (uX * vQ.x + uY * vQ.y) * uR; gl_Position = uView * vec4(P.x, P.y * uFlip, P.z, 1); if (uBack > 0.) gl_Position.z = gl_Position.w * -.999; }`;
const FIBRE = `float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(fract(sin(i * 127.1) * 43758.5), fract(sin((i + 1.) * 127.1) * 43758.5), f); }
float around(float a, float k, float t) { float x = (a / 6.28318 + .5) * k, w = smoothstep(.85, 1., x / k); return mix(n1(x + t), n1(x - k + t), w); }`;
// The corona is always there. You can only see it when somebody stands in front of the Sun.
export const coronaFS = FILM + FIBRE + `uniform float uTime, uShow; in vec2 vQ; out vec4 o;
void main() { float r = length(vQ) * 22., a = atan(vQ.y, vQ.x); if (r > 22.) discard; float R = max(r, 1.), belt = abs(cos(a - .35)), poles = pow(1. - belt, 3.);
  float w = a + .05 * sin(r * .5) * sin(a * 2.), big = pow(around(w, 7., 3.), 1.4) * (.45 + .9 * belt), fine = around(w, 38., 9.), hair = around(w, 170., 5.);
  float reach = 3.2 + 11. * big, s = exp(-(R - 1.) / reach * 1.55) / (1. + (R - 1.) * .22); s *= .50 + .55 * fine * fine + .30 * hair * fine + poles * .7 * hair; s *= smoothstep(22., 10., r); float ring = exp(-pow((r - 1.02) * 9., 2.)) * (.6 + .8 * around(a, 30., 2.));
  o = vec4(film((vec3(.86, .92, 1.) * s * 1.5 + vec3(1., .28, .30) * ring * .5 + vec3(1., .9, .8) * exp(-(R - 1.) * 2.2) * .9) * uShow), 0); }`;
export const orbFS = FILM + `in vec2 vQ; out vec4 o; void main() { float r = length(vQ); if (r > 1.) discard; o = vec4(1., .985, .95, 1); }`;
export const glareFS = FILM + FIBRE + `uniform float uBare, uTime; uniform vec2 uLean; in vec2 vQ; out vec4 o;
void main() { float r = length(vQ), a = atan(vQ.y, vQ.x); if (r > 1.) discard; float x = r * 34.; float halo = 1.3 / (1. + x * x * .45) + .014 / (1. + x * .5); float six = pow(abs(cos(a * 2. + .35)), 900.) / (1. + x * x * .10) + .35 * pow(abs(cos(a * 2. + 1.13)), 1400.) / (1. + x * x * .3), hair = pow(around(a, 110., 1.), 5.) / (1. + x * x * .5);
  float ring = exp(-pow((r - .46) * 26., 2.)) * .010; vec3 c = mix(vec3(1., .92, .78), vec3(.42, .60, 1.), smoothstep(.03, .5, r)) * (halo + six * .40 + hair * .22) + ring * .7 * mix(vec3(1., .5, .3), vec3(.4, .6, 1.), smoothstep(.43, .49, r)); o = vec4(film(c * uBare * smoothstep(1., .55, r) / uOpen), 0); }`;
// A shooting star: a streak from one point to another
export const streakVS = `uniform mat4 uView; uniform vec3 uA, uZ, uEye; uniform float uFlip, uWide; out vec2 vQ; void main() { vQ = vec2(gl_VertexID & 1, (gl_VertexID >> 1) * 2 - 1); vec3 P = mix(uA, uZ, vQ.x), s = normalize(cross(uZ - uA, P - uEye)); P += s * vQ.y * uWide * mix(.15, 1., vQ.x); gl_Position = uView * vec4(P.x, P.y * uFlip, P.z, 1); }`;
export const streakFS = FILM + `uniform vec3 uTint; in vec2 vQ; out vec4 o; void main() { float k = exp(-vQ.y * vQ.y * 5.) * pow(vQ.x, 2.5); o = vec4(film(uTint * k * 6. / uOpen), 0); }`;

// What is under the pointer: which of them, where on the planet, and how far away
export const pickFS = `uniform float uWho; in vec3 vP, vN, vD; in float vKind; layout(location=0) out vec4 a; layout(location=1) out vec4 b; void main() { a = vec4(normalize(vD) * .5 + .5, uWho * 100. / 255.); float w = 1. / gl_FragCoord.w / 20.; vec3 e = fract(w * vec3(1., 255., 65025.)); e -= e.yzz * vec3(1. / 255., 1. / 255., 0.); b = vec4(e, 1); }`;

// The town: a small light, and its name once somebody comes close
export const townVS = `uniform mat4 uView; uniform vec3 uAt; uniform vec2 uPx; uniform float uFlip; out vec2 vQ; void main() { vQ = vec2(gl_VertexID & 1, gl_VertexID >> 1); vec4 p = uView * vec4(uAt.x, uAt.y * uFlip, uAt.z, 1); p.xy += (vQ - vec2(.0625, .5)) * uPx * 2. * p.w; gl_Position = p; }`;
export const townFS = `uniform sampler2D uName; uniform float uSay, uBeat, uAll; in vec2 vQ; out vec4 o; void main() { vec2 q = (vQ - vec2(.0625, .5)) * vec2(8., 1.) * 2.; float r = length(q), a = texture(uName, vec2(vQ.x, 1. - vQ.y)).a * uSay; vec3 c = vec3(1., .93, .78) * a; c += vec3(1., .80, .42) * (exp(-r * r * 60.) * 1.4 + exp(-pow((r - .2 - .7 * uBeat) * 9., 2.)) * .55 * (1. - uBeat)); float shade = texture(uName, vec2(vQ.x, 1. - vQ.y)).r * uSay * .55; o = vec4(min(c, 1.), max(max(c.r, a), shade)) * uAll; }`;

// ---- the picture ----
export const thinFS = `uniform sampler2D uTex; uniform vec2 uStep; uniform float uCut; in vec2 vUv; out vec4 o; void main() { vec3 c = vec3(0); for (int i = 0; i < 4; i++) c += texture(uTex, vUv + uStep * (vec2(i & 1, i >> 1) * 2. - 1.)).rgb; c *= .25; o = vec4(max(c - uCut, 0.) / (1. - uCut), 1); }`;
export const blurFS = `uniform sampler2D uTex; uniform vec2 uStep; in vec2 vUv; out vec4 o; void main() { vec3 c = texture(uTex, vUv).rgb * .227; c += (texture(uTex, vUv + uStep * 1.385).rgb + texture(uTex, vUv - uStep * 1.385).rgb) * .316; c += (texture(uTex, vUv + uStep * 3.231).rgb + texture(uTex, vUv - uStep * 3.231).rgb) * .0703; o = vec4(c, 1); }`;
export const lastFS = FILM + `uniform sampler2D uTex, uSoft, uSofter; uniform float uTime, uFade; in vec2 vUv; out vec4 o;
void main() { vec3 c = texture(uTex, vUv).rgb, b = texture(uSoft, vUv).rgb * .30 + texture(uSofter, vUv).rgb * vec3(.24, .29, .40); c = 1. - (1. - c) * (1. - clamp(b, 0., 1.)); vec2 q = vUv - .5; c *= 1. - dot(q, q) * .55; c += (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .018; o = vec4(c * uFade * uOpen, 1); }`;
// Six square faces out of a flat sheet, up to four sheets into the four channels
export const packFS = `uniform sampler2D uA, uB, uC, uD; uniform int uFace, uN, uKind; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy) + ivec2(uFace % 3, uFace / 3) * uN; if (uKind == 0) o = vec4(texelFetch(uA, p, 0).rgb, texelFetch(uB, p, 0).r); else if (uKind == 1) o = vec4(texelFetch(uA, p, 0).r, texelFetch(uB, p, 0).r, texelFetch(uC, p, 0).r, texelFetch(uD, p, 0).r); else if (uKind == 2) o = vec4(texelFetch(uA, p, 0).r, texelFetch(uB, p, 0).r, 0, 1); else { ivec2 q = ivec2(gl_FragCoord.xy); o = vec4(texelFetch(uA, q, 0).rgb, texelFetch(uB, q / 2 + ivec2(uFace % 3, uFace / 3) * uN / 2, 0).r); } }`;
