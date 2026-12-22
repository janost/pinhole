'use strict';
// Shaders. A world is one uniform block; two of them are alive whenever a hole in a pie is on screen.

const WORLD_FIELDS = ['uVP:16', 'uSh0:16', 'uSh1:16', 'uSh2:16', 'uSh3:16', 'uCam', 'uSun', 'uSunCol', 'uSky', 'uGnd', 'uFog', 'uFogP', 'uTab', 'uTab2', 'uTerA', 'uTerB', 'uTerP', 'uCloth', 'uWood', 'uCrust', 'uVel', 'uRes', 'uLCol', 'uMisc', 'uCS', 'uLC:40'];
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp sampler2DShadow;
layout(std140) uniform W {
  mat4 uVP, uSh0, uSh1, uSh2, uSh3; // camera-relative: view, lattice light (wide, near), two candelabra
  vec4 uCam;    // position, time
  vec4 uSun;    // the candle in the world above: position, flicker
  vec4 uSunCol; // rgb, near shadow map on
  vec4 uSky, uGnd; // ambient from above and below. uGnd.w: how ulcerated the crust is
  vec4 uFog;    // rgb, density
  vec4 uFogP;   // scale height, shaft gain, phase g, portal mix
  vec4 uTab;    // path position, base height, gait phase, heave
  vec4 uTab2;   // roll, cloth swing, groan, wave amplitude
  vec4 uTerA, uTerB; // ground colours, pattern scale, pattern amount
  vec4 uTerP;   // liquid level, roughness, sparkle, pits
  vec4 uCloth, uWood, uCrust, uVel; // .w: stain, mould, seed, waterline when drawing a reflection
  vec4 uRes;
  vec4 uLCol;
  vec4 uMisc;   // near, far, aspect*tan, tan
  vec4 uCS;     // which candelabra cast shadows: index, strength, index, strength
  vec4 uLC[10]; // candlelight on the table
};
uniform sampler3D tN;
const float PI = 3.14159265;
const float DR = 2200., DD = 840., DB = 720., PITCH = 628.5714, HALF = 194.857;
float sat(float x) { return clamp(x, 0., 1.); }
float hBig(vec2 p) { return 22. * sin(p.x * .0031 + p.y * .0017 + 1.) + 18. * sin(p.y * .0039 - p.x * .0012 + 2.); }
float terrain(vec2 p) {
  float r = length(p), m = smoothstep(130., 520., abs(r - 700.));
  float u = p.x * .012 + p.y * .007 + 1.4 * sin(p.y * .0053 + .7), v = p.y * .013 - p.x * .005 + 1.2 * sin(p.x * .0061 + 2.);
  float a = .5 + .5 * sin(u), b = .5 + .5 * sin(v);
  float h = hBig(p) * (1. + 2.2 * m) + (7. * a * a * a + 5. * b * b * b * b) * (1. + 5. * m);
  float w = max(0., r - 1700.) / 450.; return h + w * w * 90.;
}
float holes(vec2 q, float soft) {
  float r = length(q); q = vec2(q.x * .93937 + q.y * .34290, -q.x * .34290 + q.y * .93937);
  vec2 f = abs(fract(q / PITCH + .5) - .5) * PITCH, m = smoothstep(vec2(HALF - soft), vec2(HALF + soft), f);
  return m.x * m.y;
}
float ulcer(vec2 q) { return uGnd.w <= 0. ? -1. : textureLod(tN, vec3(q * .00042 + uCrust.w, uCrust.w * .37), 0.).g - 1. + uGnd.w; }
float toDome(vec3 P, vec3 L) { // distance to the crust, from inside
  float k = DB / (DR * DR), a = k * dot(L.xz, L.xz) + 1e-9, b = L.y + 2. * k * dot(P.xz, L.xz), c = P.y - DD - DB + k * dot(P.xz, P.xz);
  return (-b + sqrt(max(0., b * b - 4. * a * c))) / (2. * a);
}
float cookie(vec3 P, vec3 L, float soft) {
  vec2 q = P.xz + L.xz * toDome(P, L); float r = length(q);
  float h = holes(q, soft); if (uGnd.w > 0.) h = max(h, smoothstep(0., .02 + soft * .0006, ulcer(q)));
  return h * (1. - smoothstep(DR * .9, DR * .95, r));
}
`;

// the path the table walks, and the frame of a point along its spine. world.js has the same functions
const PATH = `
vec3 pth(float s) { float a = s / 700., r = 700. + 45. * sin(3. * a) + 20. * sin(5. * a + 1.3); return vec3(cos(a) * r, 0., sin(a) * r); }
struct Fr { vec3 o, x, y, z; };
float heave(float x) { return uTab.w + uTab2.w * (sin(x * .034 - uTab.z * 12.56637) + .5 * sin(x * .011 + uTab.z * 6.28318)); }
Fr frame(float x) {
  vec3 a = pth(uTab.x + x), b = pth(uTab.x + x + 2.);
  a.y = uTab.y + hBig(a.xz) + heave(x); b.y = uTab.y + hBig(b.xz) + heave(x + 2.);
  Fr f; f.o = a; f.x = normalize(b - a);
  float ro = uTab2.x + .014 * uTab2.w * sin(uTab.z * 6.28318 - x * .02);
  vec3 sd = normalize(vec3(-f.x.z, 0., f.x.x)), up = cross(sd, f.x);
  f.y = up * cos(ro) + sd * sin(ro); f.z = sd * cos(ro) - up * sin(ro); return f;
}`;

let VERT = `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC;
layout(location=3) in vec4 i0; layout(location=4) in vec4 i1; layout(location=5) in vec4 i2; layout(location=6) in vec4 i3; layout(location=7) in vec4 i4;
#ifndef SHADOW
out vec3 vR, vN, vO; out vec4 vC, vT; flat out vec4 vF; out float vP;
#ifdef INST
flat out mat3 vM;
#endif
#endif
${PATH}
#ifdef TABLE
uniform vec3 uShift; uniform float uJaw;
float fold(float x, float h) { float k = h / 21.; return k * (1.5 * sin(x * .55 + 1.3 * sin(x * .13)) + .9 * sin(x * 1.13 + h * .09 + 2.) + .5 * sin(x * .21) + 3.2)
  + pow(k, 1.5) * (uTab2.y + 1.5 * sin(uCam.w * 1.3 + x * .05) + 1.1 * sin(uCam.w * 2.6 - x * .11)); }
#endif
#ifdef TAPE
float tw(float k, float d) { return 5. * k * sin(d * .05 - uCam.w * 2.1) + 3. * k * sin(d * .11 - uCam.w * 3.3 + 1.); }
#endif
void main() {
  float mat = floor(aC.w * 255. + .5), p = aP.w; vec3 q = aP.xyz, n = aN.xyz, rel; vec4 inst = vec4(1.); float ao = aN.w;
#ifdef TABLE
  if (uJaw > 0.) { float c = cos(uJaw), s = -sin(uJaw); vec2 v = q.xy - vec2(120., -11.); q.xy = vec2(120., -11.) + vec2(v.x * c - v.y * s, v.x * s + v.y * c); n.xy = vec2(n.x * c - n.y * s, n.x * s + n.y * c); }
  q += uShift;
  if (mat == 4.) { // cloth
    float h = p, s = sign(q.z);
    if (h > 0.) { float f = fold(q.x, h), fx = (fold(q.x + .2, h) - f) * 5., fh = (fold(q.x, h + .3) - f) / .3; q.z += s * f; n = normalize(vec3(-fx, fh, s)); ao = mix(1., .55 + .45 * sat(f / 5.), .8); }
    else n = vec3(0., 1., 0.);
  }
  Fr f = frame(q.x); vec3 w = f.o + f.y * q.y + f.z * q.z; rel = w - uCam.xyz; n = f.x * n.x + f.y * n.y + f.z * n.z;
#elif defined(LEG)
  float s = q.y, i = 1. - s; vec3 A = i0.xyz, B = i1.xyz, C = i2.xyz, D = i3.xyz;
  vec3 c = A * i * i * i + B * 3. * i * i * s + C * 3. * i * s * s + D * s * s * s, d = (B - A) * i * i + (C - B) * 2. * i * s + (D - C) * s * s;
  vec3 T = normalize(d), N = normalize(i4.xyz - T * dot(i4.xyz, T)), Bn = cross(T, N); float L = length(d) * 3.;
  #define KN(s) exp(-pow((s - .13) / .085, 2.))
  #define RD(s) (mix(5.4, 1.75, smoothstep(0., .8, s)) + KN(s) * 2.7 + smoothstep(.88, 1., s) * 1.3)
  float a = atan(q.z, q.x), k = KN(s) + .5 * smoothstep(.3, .18, s), r = RD(s);
  float carve = k * (.42 * sin(a * 6.) * cos((s - .13) * 34.) + .2 * sin(a * 12. + s * 60.)) + .1 * (1. - k) * sin(a * 8.) * smoothstep(.9, .7, s); carve *= .35;
  r += carve; p = clamp(k * .9 * smoothstep(-.1, .45, carve) + .1, 0., 1.);
  r *= i0.w * smoothstep(-.002, .03, s); float dr = (RD(s + .01) - RD(s - .01)) * 50. * i0.w / L;
  rel = c + (N * q.x * 1.12 + Bn * q.z) * r; n = normalize(N * q.x + Bn * q.z - T * dr); q = vec3(q.x * r, s * 90., q.z * r); ao = 1. - .5 * smoothstep(.12, 0., s) - .3 * smoothstep(.1, -.4, carve) * k; inst = vec4(i1.w, i0.w, 1., 0.);
#elif defined(GROUND)
  vec2 g = q.xz * 3000. + i0.xy; float r = length(g); if (r > 2250.) g *= 2250. / r;
  float h = terrain(g), e = 3.; n = normalize(vec3(h - terrain(g + vec2(e, 0.)), e, h - terrain(g + vec2(0., e)))); p = h; h = max(h, uTerP.x);
  q = vec3(g.x, h, g.y); rel = q - uCam.xyz;
#elif defined(TAPE)
  float d = q.y * 420., x = -148. - d, k = smoothstep(0., 60., d); vec3 a = pth(uTab.x + x), b = pth(uTab.x + x + 1.), T = normalize(b - a), Sd = vec3(-T.z, 0., T.x);
  float Y0 = uTab.y + hBig(a.xz) + heave(-148.) + 6., yy = mix(Y0, terrain(a.xz) + 7., smoothstep(0., 1., d / 330.)), wv = tw(k, d), dw = tw(k, d + 1.) - wv, roll = .5 * k * sin(d * .03 - uCam.w * 1.4);
  vec3 w = a + Sd * (q.x * 3.6 * cos(roll) + 12. * k * sin(d * .017 - uCam.w * .8)); w.y = max(yy + wv, terrain(a.xz) + 1.) + q.x * 3.6 * sin(roll);
  rel = w - uCam.xyz; n = normalize(vec3(0., 1., 0.) + T * dw - Sd * sin(roll)); q = vec3(q.x, d, 0.);
#else
  inst = i4;
  if (mat == 9.) { q.xz *= 1. - i3.w * .5; q.y *= 1. + i3.w; q.xz += i3.xy * (q.y * .45 + q.y * q.y * .05); } // jelly
  else if (mat == 6.) { float u = uCam.w * 7. + aC.x * 40.; q.xz += (i3.xy * 1.2 + vec2(sin(u), cos(u * .83)) * .14) * p * p * 2.2; q.y += p * (.25 * sin(u * 1.7) + .2); }
  else if (mat == 4. && p != 0.) { // wings
    float an = i3.z > 0. ? .25 + i3.z * sin(i3.w + uCam.w * 9. - abs(p) * 1.1) : 1.15, sg = sign(p), z = abs(q.z) - .75, y = q.y - 1.35, c = cos(an), s = sin(an);
    q.y = 1.35 + y * c + z * s; q.z = sg * (.75 + z * c - y * s); n = vec3(n.x, n.y * c, -sg * s); }
  rel = vec3(dot(i0, vec4(q, 1.)), dot(i1, vec4(q, 1.)), dot(i2, vec4(q, 1.)));
  n = normalize(vec3(dot(i0.xyz, n), dot(i1.xyz, n), dot(i2.xyz, n)));
#endif
#ifdef SHADOW
  gl_Position = SHADOW * vec4(rel, 1.);
#else
  vR = rel; vN = n; vO = q; vC = vec4(aC.rgb, ao); vT = inst; vP = p; vF = vec4(mat, i3.xyz);
  gl_Position = uVP * vec4(rel, 1.);
#ifdef INST
  float s1 = 1. / length(i0.xyz); vM = transpose(mat3(i0.xyz, i1.xyz, i2.xyz)) * s1;
#endif
#endif
}`;

let LIGHT = `
uniform sampler2DShadow tS0, tS1, tS2, tS3;
struct Mt { vec3 a; float ro, me; vec3 e; float sss, sh, ao, f0; };
float shadow(vec3 rel, vec3 N) {
  if (uSunCol.w > 0.) {
    vec3 p = (uSh1 * vec4(rel + N * .12, 1.)).xyz * .5 + .5;
    if (all(lessThan(abs(p - .5), vec3(.48)))) { float s = 0.; for (int i = 0; i < 4; i++) s += texture(tS1, vec3(p.xy + vec2(i & 1, i >> 1) * .0011 - .00055, p.z - .0004)); return s * .25; }
  }
  vec3 p = (uSh0 * vec4(rel + N * 1.2, 1.)).xyz * .5 + .5;
  if (any(greaterThan(abs(p - .5), vec3(.5)))) return 1.;
  float s = 0.; for (int i = 0; i < 4; i++) s += texture(tS0, vec3(p.xy + vec2(i & 1, i >> 1) * .0012 - .0006, p.z - .0008)); return s * .25;
}
float candleShadow(int i, vec3 q) {
  bool a = float(i) == uCS.x; if (!a && float(i) != uCS.z) return 1.;
  vec4 c = (a ? uSh2 : uSh3) * vec4(q, 1.); if (c.w < .5) return 1.; vec3 p = c.xyz / c.w * .5 + .5; if (any(greaterThan(abs(p.xy - .5), vec2(.49)))) return 1.;
  float s = 0., z = p.z - .0009; for (int k = 0; k < 4; k++) { vec2 o = vec2(k & 1, k >> 1) * .0062 - .0031; s += a ? texture(tS2, vec3(p.xy + o, z)) : texture(tS3, vec3(p.xy + o, z)); }
  return 1. - (1. - s * .25) * (a ? uCS.y : uCS.w);
}
vec3 env(vec3 P, vec3 R, float ro, float onTable) {
  vec3 low = mix(uGnd.rgb * 1.6, uCloth.rgb * (uSky.rgb + uLCol.rgb * .10), onTable), hi;
  float t = toDome(P, normalize(vec3(R.x, max(R.y, .02), R.z))); vec2 q = P.xz + R.xz * t;
  float h = holes(q, 40. + ro * 900.) * (1. - smoothstep(1950., 2150., length(q)));
  vec3 cr = uCrust.rgb * (uGnd.rgb * 1.4 + uSky.rgb) * .5 + h * uSunCol.rgb * 1.1;
  hi = mix(uFog.rgb, cr, exp(-t * uFog.w * .25));
  return mix(low, hi, smoothstep(-.12 - ro * .5, .12 + ro * .5, R.y));
}
float ggx(float nh, float ro) { float a = ro * ro; a *= a; float d = nh * nh * (a - 1.) + 1.; return a / (PI * d * d); }
vec3 light(Mt m, vec3 N, vec3 rel, float onTable) {
  vec3 P = rel + uCam.xyz, Vw = -normalize(rel), R = reflect(-Vw, N); float nv = sat(dot(N, Vw)) + 1e-3;
  vec3 F0 = mix(vec3(m.f0), m.a, m.me), dif = m.a * (1. - m.me), c = m.e, L = uSun.xyz - P; L = normalize(L); float ro = max(m.ro, .06), w = m.sss * .6;
  float ck = cookie(P, L, 24.), nl = dot(N, L);
  if (ck > .002 && (nl > -w || m.sss > .5)) {
    ck *= shadow(rel, N); vec3 H = normalize(L + Vw); float nh = sat(dot(N, H)), k = ro * ro * .5 + .05, vis = .25 / mix(nv, 1., k);
    vec3 F = F0 + (1. - F0) * pow(1. - sat(dot(H, Vw)), 5.);
    vec3 d = dif * sat((nl + w) / ((1. + w) * (1. + w))); d += dif * m.a * m.sss * .35 * pow(sat(dot(-Vw, L) * .5 + .5), 3.);
    c += uSunCol.rgb * uSun.w * ck * (d + F * min(ggx(nh, ro) * vis, 12.) * sat(nl) + m.sh * dif * pow(1. - nv, 3.) * 1.5);
  }
  for (int i = 0; i < 10; i++) { // candles
    vec3 d = uLC[i].xyz - rel; float d2 = dot(d, d); if (d2 > 14400. || uLC[i].w <= 0.) continue;
    vec3 l = d * inversesqrt(d2); float at = uLC[i].w * 170. / (30. + d2) * sat(1. - d2 / 14400.) * candleShadow(i, rel + N * .25), n = dot(N, l);
    vec3 H = normalize(l + Vw); vec3 F = F0 + (1. - F0) * pow(1. - sat(dot(H, Vw)), 5.);
    c += uLCol.rgb * at * m.ao * (dif * sat((n + .15 + w) / (1.32 + w)) + F * min(ggx(sat(dot(N, H)), max(ro, .1)) * .3, 9.) * smoothstep(0., .2, n) + dif * m.a * m.sss * .3 * sat(-n) + m.sh * dif * pow(1. - nv, 3.));
  }
  float up = N.y * .5 + .5; vec3 am = mix(mix(uGnd.rgb, uCloth.rgb * (uSky.rgb * .4 + uLCol.rgb * .05), onTable * .8), uSky.rgb * (1. - .55 * onTable), up);
  c += dif * am * m.ao + m.sh * dif * am * pow(1. - nv, 2.) * 2.;
  vec3 Fe = F0 + (max(vec3(1. - ro), F0) - F0) * pow(1. - nv, 5.); c += env(P, R, ro, onTable) * Fe * mix(m.ao, 1., .25) * (1. - ro * .5);
  return c;
}`;

let FRAG = `
in vec3 vR, vN, vO; in vec4 vC, vT; flat in vec4 vF; in float vP; out vec4 o;
uniform sampler2D tOther, tTape, tRefl; uniform float uUseR;
${LIGHT}
vec4 nz(vec3 p) { return texture(tN, p); }
vec4 nb(vec3 p) { return texture(tN, p, 1.4); } // softer, for heights
vec3 bump(vec3 N, vec3 p, float h, float k) { // Mikkelsen
  vec3 dx = dFdx(p), dy = dFdy(p), r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(abs(det) * N - clamp(k, -8., 8.) * g + 1e-9);
}
#ifdef INST
flat in mat3 vM;
vec3 rough(vec3 N, vec3 q, float amp) { // gradient of the noise in object space, so it holds still and has no pixel steps
  const float e = .012; float h = nb(q).g; vec3 g = vM * (vec3(nb(q + vec3(e, 0., 0.)).g, nb(q + vec3(0., e, 0.)).g, nb(q + vec3(0., 0., e)).g) - h) / e; return normalize(N - amp * (g - dot(g, N) * N)); }
#else
vec3 rough(vec3 N, vec3 q, float amp) { return N; }
#endif
float band(float x, float c, float w) { float e = fwidth(x) + 1e-4; return smoothstep(w + e, w - e, abs(x - c)); }
float line(float d, float w) { float e = fwidth(d) + 1e-4; return smoothstep(w + e, w - e, d); }
float volute(vec2 u) { // running scroll for carving and for delft: 0..1 height
  float c = floor(u.x), f = mod(c, 2.) * 2. - 1.; vec2 q = vec2(fract(u.x) - .5, u.y * f); float r = length(q), a = atan(q.y, q.x);
  float sp = abs(fract((a / 6.28318 + r * 2.6)) - .5) * 2.; float v = smoothstep(.25, .8, sp) * smoothstep(.55, .3, r);
  float st = smoothstep(.12, .03, abs(u.y + f * .42 * cos((u.x) * PI) * -1.) ); return max(v, st * .8);
}
float delft(vec3 p, float kind) {
  float a = atan(p.z, p.x), r = length(p.xz), v = 0.;
  if (kind < .5) {
    v = max(band(r, 3.95, .06), max(band(r, 2.95, .035), band(r, 2.84, .02)));
    if (r > 3.) v = max(v, .85 * smoothstep(.3, .6, volute(vec2(a / 6.28318 * 24., (r - 3.45) * 1.15))));
  } else if (kind < 1.5) {
    v = max(band(r, 2.55, .05), band(r, 1.75, .03)); float pet = r - .85 * (.6 + .4 * abs(cos(a * 4.))); v = max(v, max(line(abs(pet), .05), .5 * line(pet + .35, .1) * step(.2, fract(a * 8.)))); v = max(v, line(r, .16));
  } else {
    v = max(max(band(p.y, 4.75, .09), band(p.y, 1.75, .06)), band(p.y, 5.35, .05)); float yy = p.y > 5.2 ? (p.y - 6.1) : (p.y - 3.3);
    v = max(v, .9 * smoothstep(.3, .6, volute(vec2(a / 6.28318 * 12., yy * .55)))); if (p.y > 7.1) v = .6 + .4 * sin(p.y * 9.);
  }
  return v * step(kind, 5.);
}
void main() {
  vec3 N = normalize(vN), P = vR + uCam.xyz, Vw = -normalize(vR), O = vO, C = vC.rgb; float dist = length(vR), p = vP, onTable = 0.; if (P.y < uVel.w) discard; int id = int(vF.x + .5);
#if !defined(LEG) && !defined(GROUND) && !defined(TAPE)
  onTable = vT.a; C *= vT.rgb;
#endif
#ifdef TABLE
  onTable = 1. - step(O.y, -2.);
#endif
  Mt m = Mt(C, .5, 0., vec3(0.), 0., 0., vC.a, .04);
  if (id == 21) { // through the crust
#ifndef TABLE
    vec2 q = O.xz * 200.; vec3 L = normalize(uSun.xyz - P); float g = pow(sat(dot(-Vw, L)), 30.);
    vec4 n = nz(vec3(O.xz * .05, uCam.w * .01)); vec3 far = uSunCol.rgb * (.55 + 2.4 * g + .5 * (n.g - .5));
    o = vec4(mix(far, texture(tOther, gl_FragCoord.xy * uRes.zw).rgb, uFogP.w), 1.); return;
#endif
  }
  if (dot(N, Vw) < 0. && (id == 4 || id == 16 || id == 22 || id == 13)) N = -N;
  if (id == 0) { // wood
    vec4 g = nz(vec3(O.x * .012, O.y * .23, O.z * .23) + .3), g2 = nz(O * vec3(.03, 1.1, 1.1));
#ifdef INST
    g = nz(vec3(O.x * .11, O.y * .02, O.z * .11) + .3); g2 = nz(O * vec3(.6, .05, .6));
#endif
#ifdef LEG
    g = nz(vec3(O.y * .012, O.x * .2, O.z * .2) + vT.x);
#endif
    float gr = g.g * .7 + g2.r * .3; m.a = vec3(.355, .158, .064) * uWood.rgb * mix(.45, 1.55, smoothstep(.25, .75, gr)); m.ro = .3 + .25 * g2.g; m.f0 = .05;
    float gild = smoothstep(.5, .72, p + (g2.g - .5) * .2);
#ifdef LEG
    { float s = O.y / 90., a = atan(O.z, O.x), u = abs(fract(a / 6.28318 * 5.) - .5) * 2., wd = 1.05 - smoothstep(.12, .4, s) * 1.15; // acanthus over the knee
      float lf = smoothstep(.0, .12, wd - u) * smoothstep(.02, .06, s), vn = .5 + .5 * cos(u * 16. - s * 150.), rg = band(s, .425, .006) + band(s, .9, .008) + band(s, .885, .004);
      gild = clamp(lf * (.35 + .65 * vn) + rg, 0., 1.); N = bump(N, vR, lf * (.8 + .5 * vn) + rg, .22 * vT.y); m.ao *= mix(1., .55 + .45 * vn, lf); }
#endif
#ifdef TABLE
    if (O.y < -4.6 && O.y > -11.4) { // frieze
      vec2 u = abs(O.z) > 24. || abs(O.x) < 148. ? vec2(O.x / 7.2, (O.y + 8.) / 7.) : vec2(O.z / 7.2 + .5, (O.y + 8.) / 7.);
      float v = volute(u); N = bump(N, vR, v, dist > 600. ? 0. : .45); m.ao *= .45 + .55 * smoothstep(0., .35, v); gild = smoothstep(.35, .8, v + (g2.g - .5) * .6) * .9;
    }
#endif
    m.a = mix(m.a, vec3(.83, .56, .2), gild); m.me = gild; m.ro = mix(m.ro, .32, gild);
    float mould = smoothstep(.62 - uWood.w * .25, .7 - uWood.w * .2, nz(O * .05 + .5).g) * uWood.w; m.a = mix(m.a, vec3(.3, .42, .3), mould); m.ro = mix(m.ro, .95, mould); m.me *= 1. - mould;
  } else if (id == 1) { m.a = mix(m.a, vec3(.03, .1, .42), delft(O, p) * .92); m.ro = .12; m.f0 = .05; m.ao *= .85 + .15 * sat(O.y); }
  else if (id == 2 || id == 3) { vec4 n = nz(O * .35); m.me = 1.; m.ro = (id == 2 ? .16 : .24) + .22 * smoothstep(.45, .8, n.g); m.a *= 1. - .45 * smoothstep(.35, .75, n.g) * (1.3 - vC.a); }
  else if (id == 4) { // linen
    float th = .5 + .5 * sin(O.x * 26.) * sin(O.z * 26.);
#ifdef TABLE
    vec2 u = vec2(O.x, p > 0. ? 30. + p : O.z); m.a = uCloth.rgb;
    float dm = smoothstep(.35, .65, volute(vec2(u.x / 13., (fract(u.y / 13.) - .5) * 1.1))); m.ro = mix(.85, .5, dm); m.a *= mix(1., .86, dm); m.sss = .5;
    if (p > 0.) {
      float hem = p; // lace
      if (hem > 15.) { vec2 c = vec2(O.x / 2.1, (hem - 15.) / 2.1); float sc = 21. - .9 * abs(sin(O.x * PI / 4.2)); if (hem > sc) discard; vec2 f = fract(c) - .5; float a = atan(f.y, f.x), r = length(f); float hole = step(r, .36 + .07 * cos(a * 6.)) * step(.13 + .05 * cos(a * 6. + 3.), r); if (dist < 420.) { if (hole > .5 && hem < sc - .5) discard; } else m.a *= .8; m.a *= 1.08; }
      if (abs(hem - 13.6) < .5) m.a *= mix(vec3(1.), uVel.rgb * 1.4, .75);
    }
    vec4 st = nz(vec3(O.x * .012, u.y * .012, uCrust.w)); float s = smoothstep(.66 - uCloth.w * .2, .69 - uCloth.w * .2, st.g + (st.b - .5) * .15); float rim = s * (1. - smoothstep(.69 - uCloth.w * .2, .74 - uCloth.w * .2, st.g + (st.b - .5) * .15));
    m.a = mix(m.a, m.a * vec3(.5, .1, .12), (s * .45 + rim * .5) * step(.01, uCloth.w)); if (uCloth.w > .6 && st.r + st.b * .4 > 1.32 - uCloth.w * .25) discard;
    if (p <= 0.) { // pressed creases and a little life
      vec2 cr = abs(vec2(fract(O.x / 27. + .5) - .5, fract(O.z / 18.7 + .5) - .5)) * vec2(27., 18.7); float hh = nb(vec3(O.xz * .035, .6)).g * 3.2 + nb(vec3(O.xz * .11, .2)).g * .5 + .22 * (exp(-cr.x * cr.x * 5.) + exp(-cr.y * cr.y * 5.)); N = bump(N, vR, hh, .55); }
    if (p <= 0.) m.ao *= smoothstep(-.4, .8, 27. - abs(O.z)) * .3 + .7;
#else
    m.sss = .6; m.ro = .8;
#endif
    if (dist < 60.) m.a *= .93 + .09 * th;
  } else if (id == 5) { m.sss = 1.; m.ro = .35; float g = p * p * p * p; m.e = m.a * vec3(1., .5, .16) * uLCol.rgb * g * .55 * uLCol.w; }
  else if (id == 6) { float h = p, e = pow(sat(dot(N, Vw)), .7); vec3 f = mix(vec3(1., .26, .04), vec3(1., .68, .26), smoothstep(1., .3, h)); f = mix(f, vec3(.15, .25, 1.) * .5, smoothstep(.16, .0, h)); o = vec4(f * mix(1.7, 7., e) * smoothstep(-.05, .3, h), 1.); return; }
  else if (id == 7) {
    vec4 n = nz(O * .11), n2 = nz(O * .6);
    if (p > .5 && p < 1.5) { float f = nz(vec3(O.x, O.y * .5 + sin(O.z) * .1, O.z * .5)).g; m.a = mix(m.a, vec3(.95, .7, .6), smoothstep(.55, .7, f) * .7) * (.8 + .4 * n.g); m.ro = .35; m.sss = .5; }
    else { m.a = mix(m.a, m.a * vec3(.32, .2, .12), smoothstep(.42, .72, n.g + (1. - vC.a) * .25)); m.a = mix(m.a, vec3(.85, .46, .12), smoothstep(.55, .3, n.g) * .5); m.ro = .2 + .2 * n2.g; m.f0 = .06; N = rough(N, O * .6, .07 * smoothstep(120., 20., dist)); m.sss = .2; }
  } else if (id == 8) { // pastry and bread
    vec4 n = nz(O * .1), n2 = nz(O * .45), n3 = nz(O * 2.3); float pie = step(1.5, vF.w), inside = smoothstep(.1, -.35, vN.y) * pie;
    if (pie > .5) { m.a *= uCrust.rgb; if (uGnd.w > 0. || vF.y > 0.) { float u = vF.y > 0. ? textureLod(tN, vec3(O.xz * .084 + vF.z, vF.z * .37), 0.).g - 1. + vF.y : ulcer(O.xz * 200.); if (u > 0. && length(O.xz) < 9.9) discard; m.a *= mix(vec3(.12, .07, .05), vec3(1.), smoothstep(-.004, -.05, u)); } }
    float bake = smoothstep(.35, .72, n.g * .65 + n2.g * .35 + (vN.y > .75 ? .06 : 0.)); m.a = mix(m.a * vec3(1.22, 1.24, 1.15), m.a * vec3(.55, .33, .2), bake * (1. - p * step(p, 1.) * step(pie, .5) * .8)) * mix(1., .78, pie * (1. - inside));
    m.a = mix(m.a, vec3(.78, .56, .33) * (.45 + 1. * n2.g) * (.75 + .5 * n3.b), inside * .75); m.ro = mix(.48, .9, max(inside, p < 1.5 && pie < .5 ? p : 0.)); float fine = smoothstep(260., 30., dist);
    float sky = step(2.5, vF.w); N = rough(N, O * .37, .16 * max(fine, pie) * (1. - .6 * sky)); N = rough(N, O * 1.3, mix(.05 * fine, .012, sky)); m.f0 = .05; m.sss = .15;
    float su = step(.93, nz(O * 5.).a) * step(.5, pie) * (1. - inside); m.a = mix(m.a, vec3(.9, .8, .6), su * .5 * fine); m.ro = mix(m.ro, .1, su);
  } else if (id == 9) { // jelly
    vec3 T = refract(-Vw, N, .75); vec3 g = env(P, T, .25, onTable), L = normalize(uSun.xyz - P); float th = pow(1. - sat(dot(N, Vw)), 1.5), wall = mix(1., .35, th);
    vec3 dens = pow(max(C, .015), vec3(1. + 2.2 * wall)); float bk = .5 + .5 * nz(O * .3 + g * .02).g;
    m.a = dens * .2; m.ro = .07; m.sss = 1.; m.f0 = .045; m.e = dens * g * .9 * bk + C * uSunCol.rgb * cookie(P, L, 40.) * (.05 + .3 * pow(sat(dot(-Vw, L)), 4.)) * mix(1., .5, wall);
    for (int i = 0; i < 10; i++) { vec3 d = uLC[i].xyz - vR; float d2 = dot(d, d); m.e += dens * uLCol.rgb * uLC[i].w * 11. / (30. + d2) * (.35 + 1.1 * pow(sat(dot(normalize(d), -Vw)), 3.)) * step(d2, 6400.); }
    if (p > .5) { float a = atan(O.z, O.x); m.a = C * .7; m.ro = .3; }
  } else if (id == 10) { // fruit
    vec4 n = nz(O * .22 + p), n2 = nz(O * 1.6); m.a *= .75 + .5 * n.g; m.a = mix(m.a, m.a * vec3(1.3, 1.2, .5), smoothstep(.5, .75, n.r) * .5); m.sss = .55; m.ro = .3 + .2 * n2.g;
    if (p > 1.5) { m.e = m.a * uLCol.rgb * .02; m.a = mix(m.a, vec3(.42, .4, .55), smoothstep(.45, .75, n.g + N.y * .15) * .35); m.sss = 1.; m.ro = .25; } else N = bump(N, vR, nb(O * 1.6).b, .05 * smoothstep(70., 15., dist)); }
  else if (id == 12) { float f = pow(1. - sat(dot(N, Vw)), 2.); m.ro = .05; m.a = C * .4; m.sss = .4; m.e = C * C * .8 * env(P, refract(-Vw, N, .75), .3, onTable) + C * uLCol.rgb * .02 * (.4 + 2. * f); }
  else if (id == 13) { m.sss = .7; m.ro = .55; m.a *= .95 + .1 * nz(O * .8).g; }
  else if (id == 14) {
    if (p < .5) { vec4 n = nz(O * .5), n2 = nz(O * 2.); m.a *= .6 + .9 * n.g; m.a = mix(m.a, vec3(.9, .45, .25), smoothstep(.72, .85, n2.g) * .6); m.ro = .2 + .15 * n2.g; N = bump(N, vR, nb(O * 2.).g, .06 * smoothstep(70., 15., dist)); m.f0 = .06; m.sss = .3; }
    else if (p < 1.5) { vec2 u = vec2(O.x * 2.4, (O.y + O.z * .3) * 3.2); u.x += .5 * mod(floor(u.y), 2.); vec2 f = fract(u) - vec2(1., .5); float s = length(f * vec2(1., 1.1)); m.a *= .6 + .55 * smoothstep(1., .5, s); m.a += .1 * vec3(sin(s * 6. + O.x), sin(s * 6. + 2.), sin(s * 6. + 4.)) * .4; m.ro = .17; m.f0 = .14; N = bump(N, vR, -s, .1 * smoothstep(80., 20., dist)); }
    else { m.ro = p < 2.5 ? .16 : .2; m.f0 = .06; } }
  else if (id == 15) { m.a *= uVel.rgb; vec4 n = nz(O * .16); m.a *= .75 + .5 * n.g; m.sh = 1.; m.ro = .9; m.f0 = .02; if (p > .5) m.a *= .7 + .5 * sin(atan(O.z, O.x) * 14.); }
  else if (id == 16) { m.sss = 1.; m.ro = .42; }
  else if (id == 17) { vec4 n = nz(O * .2); m.a *= .85 + .3 * n.g; m.sss = .5; m.ro = p > .5 ? .5 : .42; float mo = smoothstep(.75 - uWood.w * .25, .85 - uWood.w * .25, n.g + (1. - vC.a) * .3); m.a = mix(m.a, vec3(.12, .3, .32), mo * uWood.w); }
  else if (id == 18) { vec4 n = nz(O * .3); m.a *= .7 + .5 * n.g; m.ro = p > .5 ? .25 : .5; m.sss = .3; if (p > .5) m.a = mix(m.a, vec3(.35, .24, .1), smoothstep(.55, .7, nz(O * vec3(.1, .5, .1)).g) * .6); }
  else if (id == 19) { float dr = smoothstep(.0, .5, O.y - 4.2 + 1.6 * nz(vec3(O.xz * .09, .2)).g - .95); m.a = mix(m.a, vec3(.03, .1, .4), band(O.y, 3.35, .1) + band(O.y, 3.05, .035)); m.a = mix(m.a, vec3(.25, .09, .03), dr * .8); m.ro = mix(.14, .4, dr); if (vF.w > 2.5) { m.ro = .8; m.f0 = .012; } }
  else if (id == 22) {
#ifdef TAPE
    vec2 u = vec2(O.x * .5 + .5, O.y / 7.2 / 4.); float k = texture(tTape, vec2(u.x, fract(u.y))).r; m.a = mix(m.a, vec3(.06, .06, .16), (1. - k) * smoothstep(900., 200., dist));
#endif
    m.sss = .9; m.ro = .8; }
  else if (id == 23) { m.ro = .7; }
#ifdef GROUND
  else if (id == 20) {
    float wet = uTerP.x, H = p; vec3 q = vec3(P.x, H, P.z); vec4 n = nz(q * .0045), n2 = nz(q * .03), n3 = nz(q * .19); float fd = exp(-dist * .0022);
    vec2 g = P.xz / uTerB.w + (n.rg - .5) * .25; vec2 e = fwidth(g) * .7 + .004; vec2 f = abs(fract(g) - .5); vec2 st = smoothstep(.25 - e, .25 + e, f); st = mix(st, vec2(.5), smoothstep(.2, .8, e));
    float pt = (st.x + st.y) * .5 * uTerA.w; m.a = mix(uTerA.rgb, uTerB.rgb, pt); m.a *= .72 + .5 * n.g; m.a *= .9 + .22 * n2.g;
    if (dist < 160.) { vec2 w = P.xz * 2.2; m.a *= 1. + .12 * sin(w.x * 3.) * sin(w.y * 3.) * smoothstep(160., 40., dist); }
    float hh = n2.g * 9. + n.g * 40. + n3.g * 1.2 * fd; N = bump(N, vR, hh, .55); m.ro = uTerP.y; m.sss = .25;
    if (uTerP.w > 0.) { // the ground is holed
      vec4 c = nz(vec3(P.xz * .0016, .4)); float pit = smoothstep(.36 * uTerP.w, .30 * uTerP.w, c.b), rim = smoothstep(.44 * uTerP.w, .36 * uTerP.w, c.b) - pit; N = bump(N, vR, -pit * 60. + rim * 6., 1.); m.a = mix(m.a, m.a * vec3(.12, .1, .1), pit); m.a = mix(m.a, m.a * vec3(.7, .55, .5), rim); m.ao *= 1. - .6 * pit; }
    float sp = step(.985, nz(q * .9).a) * smoothstep(400., 40., dist) * uTerP.z; m.ro = mix(m.ro, .12, sp); m.f0 = mix(.04, .5, sp);
    float w = smoothstep(wet + 1.2, wet - .8, H); // broth
    if (w > 0.) { vec4 r1 = nz(vec3(P.xz * .021, uCam.w * .05)), r2 = nz(vec3(P.zx * .007, uCam.w * .03 + .5)); vec3 WN = normalize(vec3((r1.r - .5) * .1 + (r2.g - .5) * .1, 1., (r1.g - .5) * .1 + (r2.r - .5) * .1)); WN = normalize(mix(vec3(0., 1., 0.), WN, .35 + .65 * fd));
      N = normalize(mix(N, WN, w)); m.a = mix(m.a * mix(1., .45, w), uTerB.rgb * .5, w * sat((wet - H) * .12)); m.ro = mix(m.ro, .045, w); m.f0 = mix(m.f0, .055, w);
      float f1 = nz(vec3(P.xz * .0072, .3 + uCam.w * .0012)).b, f2 = nz(vec3(P.zx * .021, .7 + uCam.w * .002)).b, fz = max(.0015 * dist * .02, .01); // eyes of fat
      float fat = max(smoothstep(.27 + fz, .27 - fz, f1), .8 * smoothstep(.2 + fz, .2 - fz, f2)) * w * sat((wet - H) * .5), ring = max(smoothstep(.05, .0, abs(f1 - .26)), .7 * smoothstep(.05, .0, abs(f2 - .19))) * w;
      m.a = mix(m.a, uTerB.rgb * vec3(1.5, 1.7, 1.2), fat * .5); m.f0 = mix(m.f0, .11, fat); N = normalize(N + vec3(ring * .06, 0., ring * .05));
      o = vec4(max(light(m, N, vR, 0.), 0.), 1.);
      if (uVel.w < -1e5 && uUseR > 0.) { // what is wading in it
        float F = m.f0 + (1. - m.f0) * pow(1. - sat(dot(N, Vw)), 5.); vec3 r = textureLod(tRefl, gl_FragCoord.xy * uRes.zw + N.xz * vec2(1.4, -1.4) * mix(.25, .06, sat(dist * .001)), 0.).rgb; vec3 R = reflect(-Vw, N); Mt k = m; k.f0 = 0.;
        vec3 ev = env(P, R, .06, 0.) * (m.f0 + (1. - m.f0) * pow(1. - sat(dot(N, Vw)), 5.)) * .97; o.rgb = max(o.rgb - ev, 0.) + r * F; }
      if (w > .999) { if (any(isnan(o.rgb))) o.rgb = vec3(0.); return; } }
  }
#endif
  if (onTable > .5 && id != 4) m.ao *= .6 + .4 * smoothstep(0., 2.2, vT.a > 1.5 ? 9. : O.y);
  o = vec4(max(light(m, N, vR, min(onTable, 1.)), 0.), 1.);
  if (uVel.w > -1e5) o.rgb = mix(o.rgb, uFog.rgb + uSunCol.rgb * .05, 1. - exp(-dist * uFog.w * .8));
  if (any(isnan(o.rgb))) o.rgb = vec3(0.);
}`;

let FRAG_GLASS = `
in vec3 vR, vN, vO; in vec4 vC, vT; flat in vec4 vF; in float vP; out vec4 o;
${LIGHT}
void main() {
  vec3 N = normalize(vN), Vw = -normalize(vR), P = vR + uCam.xyz; if (dot(N, Vw) < 0.) N = -N; float nv = sat(dot(N, Vw)), f = .05 + .95 * pow(1. - nv, 3.);
  vec3 c = env(P, reflect(-Vw, N), .3, 1.) * f, L = normalize(uSun.xyz - P); float ck = cookie(P, L, 24.) * shadow(vR, N);
  c += uSunCol.rgb * ck * min(ggx(sat(dot(N, normalize(L + Vw))), .12), 14.) * .06;
  for (int i = 0; i < 10; i++) { vec3 d = uLC[i].xyz - vR; float d2 = dot(d, d); if (d2 > 6400. || uLC[i].w <= 0.) continue; vec3 l = d * inversesqrt(d2); float at = uLC[i].w * 110. / (34. + d2);
    c += uLCol.rgb * at * (min(ggx(sat(dot(N, normalize(l + Vw))), .13), 14.) * .12 + .05 * pow(1. - nv, 3.)); }
  o = vec4(c, sat(f * .8 + .05));
}`;

const QUAD = `#version 300 es
out vec2 uv; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;

const LIN = `float lin(float d) { float n = uMisc.x, f = uMisc.y; return 2. * n * f / (f + n - (d * 2. - 1.) * (f - n)); }
vec3 ray(vec2 uv, mat3 B) { vec2 s = uv * 2. - 1.; return B * vec3(s.x * uMisc.z, s.y * uMisc.w, -1.); }`;

// half resolution: light shafts, haze and candle glow in rgb, transmittance in a; ambient occlusion in the second target
let FRAG_VOL = `
in vec2 uv; layout(location=0) out vec4 o; layout(location=1) out vec4 oa; uniform sampler2D tD; uniform sampler2DShadow tS0; uniform mat3 uB; uniform float uFrame, uSteps;
${LIN}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy) * 2; float d = texelFetch(tD, px, 0).r, z = lin(d); vec3 rd = ray(uv, uB); float rl = length(rd); vec3 D = rd / rl;
  float T = z * rl, t0 = .0; float ig = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  if (uCam.y > 1561.) { t0 = (uCam.y - 1560.) / max(-D.y, 1e-3); }
  float tm = min(T, t0 + 3200.), S = uSteps; vec3 c = vec3(0.); float tr = 1.;
  if (tm > t0) {
    float pt = t0, g = uFogP.z;
    for (float i = 0.; i < S; i++) {
      float u = (i + ig) / S, t = t0 + (tm - t0) * u * (.35 + .65 * u), dt = t - pt; pt = t; vec3 P = uCam.xyz + D * t; if (P.y > 1560.) continue;
      vec3 L = normalize(uSun.xyz - P); float mu = dot(D, L), ph = (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5);
      float n = textureLod(tN, P * vec3(.0011, .0019, .0011) + vec3(uCam.w * .0035, 0., 0.), 0.).g, de = uFog.w * (.35 + exp(-max(P.y - 20., 0.) / uFogP.x) * 1.8) * smoothstep(.2, .75, n) * 1.6;
      float ck = cookie(P, L, 26.); if (ck > .01) { vec3 s = (uSh0 * vec4(D * t, 1.)).xyz * .5 + .5; if (all(lessThan(abs(s - .5), vec3(.499)))) ck *= textureLod(tS0, vec3(s.xy, s.z - .001), 0.); }
      float e = exp(-de * dt); vec3 li = uFog.rgb + uSunCol.rgb * uSun.w * ck * uFogP.y * (.3 + .7 * min(ph, 2.6)) * smoothstep(-60., 420., t + P.y * .6); c += tr * (1. - e) * li; tr *= e;
    }
  }
  for (int i = 0; i < 10; i++) if (uLC[i].w > 0.) { // candle haze, integrated analytically
    vec3 q = -uLC[i].xyz; float b = dot(D, q), cc = dot(q, q), s = 1. / sqrt(max(cc - b * b, 1.2)); float l = s * (atan((T + b) * s) - atan(b * s)); c += uLCol.rgb * uLC[i].w * l * uFog.w * 9.; }
  o = vec4(c, tr);
  // occlusion
  vec3 Q = rd * z; ivec2 sz = textureSize(tD, 0); vec2 is = 1. / vec2(sz);
  vec2 u0 = (vec2(px) + .5) * is; float zx = lin(texelFetch(tD, px + ivec2(2, 0), 0).r), zy = lin(texelFetch(tD, px + ivec2(0, 2), 0).r), zx2 = lin(texelFetch(tD, max(px - ivec2(2, 0), ivec2(0)), 0).r), zy2 = lin(texelFetch(tD, max(px - ivec2(0, 2), ivec2(0)), 0).r);
  vec3 X = abs(zx - z) < abs(zx2 - z) ? ray(u0 + vec2(2., 0.) * is, uB) * zx - Q : Q - ray(u0 - vec2(2., 0.) * is, uB) * zx2, Y = abs(zy - z) < abs(zy2 - z) ? ray(u0 + vec2(0., 2.) * is, uB) * zy - Q : Q - ray(u0 - vec2(0., 2.) * is, uB) * zy2;
  vec3 N = normalize(cross(X, Y)); float R = clamp(z * .045, .9, 16.), occ = 0.;
  for (float i = 0.; i < 7.; i++) { float a = (i + ig) * 2.39996, r = sqrt((i + .5) / 7.); vec2 s = u0 + vec2(cos(a), sin(a) * uMisc.z / uMisc.w) * r * R / z / uMisc.z * .5; float zz = lin(textureLod(tD, s, 0.).r); vec3 v = ray(s, uB) * zz - Q; float l = dot(v, v); occ += max(0., dot(v, N) * inversesqrt(l + 1e-4) - .12) * sat(1.6 - l / (R * R)); }
  oa = vec4(sat(1. - occ / 7. * 1.9), 0., 0., 1.);
}`;

let FRAG_BLUR = `
in vec2 uv; layout(location=0) out vec4 o; layout(location=1) out vec4 oa; uniform sampler2D tA, tO, tD; ${LIN}
void main() { ivec2 p = ivec2(gl_FragCoord.xy), mx = textureSize(tA, 0) - 1; float z = lin(texelFetch(tD, p * 2, 0).r), w = 0.; vec4 c = vec4(0.); float a = 0.;
  for (int j = -2; j <= 1; j++) for (int i = -2; i <= 1; i++) { ivec2 q = clamp(p + ivec2(i, j), ivec2(0), mx); float zz = lin(texelFetch(tD, q * 2, 0).r), k = exp(-abs(zz - z) / (z * .04)) + 1e-4; c += texelFetch(tA, q, 0) * k; a += texelFetch(tO, q, 0).r * k; w += k; }
  o = c / w; oa = vec4(a / w); }`;

let FRAG_COMB = `
in vec2 uv; out vec4 o; uniform sampler2D tC, tD, tA, tO; ${LIN}
void main() { ivec2 p = ivec2(gl_FragCoord.xy); float d = texelFetch(tD, p, 0).r, z = lin(d); vec3 c = texelFetch(tC, p, 0).rgb; ivec2 h = (p - 1) / 2, mx = textureSize(tA, 0) - 1; vec2 f = fract((vec2(p) - .5) * .5); vec4 v = vec4(0.); float a = 0., w = 0.;
  for (int i = 0; i < 4; i++) { ivec2 q = clamp(h + ivec2(i & 1, i >> 1), ivec2(0), mx); float zz = lin(texelFetch(tD, q * 2, 0).r); vec2 b = mix(1. - f, f, vec2(i & 1, i >> 1)); float k = (b.x * b.y + .02) * (exp(-abs(zz - z) / (z * .03)) + 1e-3); v += texelFetch(tA, q, 0) * k; a += texelFetch(tO, q, 0).r * k; w += k; }
  v /= w; a /= w; o = vec4(c * mix(1., a, exp(-z * .0012) * .95) * v.a + v.rgb, 1.); }`;

let FRAG_DOF0 = `
in vec2 uv; out vec4 o; uniform sampler2D tC, tD; uniform vec4 uDof; ${LIN}
void main() { ivec2 p = ivec2(gl_FragCoord.xy) * 2; float z = lin(texelFetch(tD, p, 0).r); vec3 c = texture(tC, uv).rgb; o = vec4(min(c, vec3(40.)), clamp((1. / uDof.x - 1. / z) * uDof.y, -uDof.z, uDof.z)); }`;
let FRAG_DOF1 = `
in vec2 uv; out vec4 o; uniform sampler2D tA; uniform vec4 uDof;
void main() { vec2 is = 1. / vec2(textureSize(tA, 0)); vec4 c0 = texture(tA, uv); vec3 c = c0.rgb; float w = 1., mxr = uDof.z, cov = abs(c0.a), ig = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.283;
  for (float i = 1.; i < 20.; i++) { float r = sqrt(i / 20.) * mxr, a = i * 2.39996 + ig; vec4 s = textureLod(tA, uv + vec2(cos(a), sin(a)) * r * is, 0.); float co = s.a > c0.a ? min(abs(s.a), abs(c0.a) * 1.6 + .5) : abs(s.a); if (s.a < 0.) co = abs(s.a); float k = smoothstep(r - 1.2, r + .6, co); k *= 1. / (1. + co * co * .12); c += s.rgb * k * 4.; w += k * 4.; cov = max(cov, s.a < 0. ? smoothstep(r - 1., r + 1., -s.a) * -s.a : 0.); }
  o = vec4(c / w, cov); }`;

let FRAG_DOF2 = `
in vec2 uv; out vec4 o; uniform sampler2D tA;
void main() { vec2 t = 1. / vec2(textureSize(tA, 0)); o = texture(tA, uv) * 4.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; o += texture(tA, uv + d * t * .75) * 2. + texture(tA, uv + (i < 2 ? vec2(d.x, 0.) : vec2(0., d.x)) * t * 1.6); } o /= 16.; }`;

let FRAG_DOWN = `
in vec2 uv; out vec4 o; uniform sampler2D tA; uniform float uFirst;
void main() { vec2 t = 1. / vec2(textureSize(tA, 0)); vec3 c = vec3(0.); float w = 0.; for (int i = 0; i < 4; i++) { vec3 s = texture(tA, uv + (vec2(i & 1, i >> 1) * 2. - 1.) * t).rgb; float k = uFirst > 0. ? 1. / (1. + max(s.r, max(s.g, s.b)) * .25) : 1.; c += s * k; w += k; } c /= w; if (uFirst > 0.) c = max(c - .55, 0.) * smoothstep(.4, 2.2, max(c.r, max(c.g, c.b))); o = vec4(c, 1.); }`;
let FRAG_UP = `
in vec2 uv; out vec4 o; uniform sampler2D tA; uniform float uK;
void main() { vec2 t = 1. / vec2(textureSize(tA, 0)); vec3 c = texture(tA, uv).rgb * 4.; for (int i = 0; i < 4; i++) { c += texture(tA, uv + (vec2(i & 1, i >> 1) * 2. - 1.) * t).rgb * 2.; c += texture(tA, uv + (i < 2 ? vec2(float(i) * 2. - 1., 0.) : vec2(0., float(i) * 2. - 5.)) * t).rgb; } o = vec4(c / 16. * uK, 1.); }`;

let FRAG_FINAL = `
in vec2 uv; out vec4 o; uniform sampler2D tC, tA, tO; uniform vec4 uGrade, uLift, uOut; uniform float uDofOn;
vec3 smp(vec2 u) { vec3 c = texture(tC, u).rgb; if (uDofOn > 0.) { vec4 d = texture(tO, u); c = mix(c, d.rgb, smoothstep(.45, 1.4, d.a)); } return c; }
vec3 tone(vec3 x) { x *= .62; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() { vec2 is = 1. / vec2(textureSize(tC, 0)), q = uv - .5; float r2 = dot(q, q);
  vec3 c = smp(uv); vec3 b = (smp(uv + vec2(is.x, 0.)) + smp(uv - vec2(is.x, 0.)) + smp(uv + vec2(0., is.y)) + smp(uv - vec2(0., is.y))) * .25; vec3 sh = c - b; c += clamp(sh, -.35 * c, .35 * c) * .6;
  c += texture(tA, uv).rgb * uGrade.w; c *= uGrade.rgb; c *= 1. - r2 * 1.05; c = tone(c * uLift.w);
  float l = dot(c, vec3(.3, .55, .15)); c = mix(vec3(l), c, 1.12); c = c + uLift.rgb * (1. - l) * (1. - l); c = pow(max(c, 0.), vec3(1. / 2.2));
  float g = fract(sin(dot(floor(gl_FragCoord.xy) + uOut.x * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5; c += g * .028 * (1. - l * .6); c *= uOut.y; o = vec4(c, 1.); }`;

// soft puffs (flour, steam) go into the haze buffer; motes are points in the shafts
let VERT_PUFF = `layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform mat3 uB; out vec2 q; out vec4 c; out vec3 vR;
void main() { q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vR = aP.xyz + uB * vec3(q * aP.w, 0.); gl_Position = uVP * vec4(vR, 1.); c = aC; }`;
let FRAG_PUFF = `in vec2 q; in vec4 c; in vec3 vR; layout(location=0) out vec4 o; layout(location=1) out vec4 oa; uniform sampler2D tD, tA; uniform sampler2DShadow tS0; ${LIN}
void main() { float r = dot(q, q); if (r > 1.) discard; vec3 P = vR + uCam.xyz; float dd = lin(texelFetch(tD, ivec2(gl_FragCoord.xy) * 2, 0).r); float n = texture(tN, vec3(q * .35 + c.a * 7., c.w * 3. + uCam.w * .02)).g; float zz = dot(vR, vec3(uVP[0][3], uVP[1][3], uVP[2][3]));
  float a = c.a * smoothstep(1., .1, r + (n - .5) * 1.3) * sat((dd - zz) / (zz * .04 + 2.)) * smoothstep(0., 1., zz * .1); vec3 L = normalize(uSun.xyz - P); float ck = cookie(P, L, 40.); vec3 s = (uSh0 * vec4(vR, 1.)).xyz * .5 + .5; ck *= textureLod(tS0, vec3(s.xy, s.z - .001), 0.);
  float mu = dot(normalize(vR), L); vec3 li = uFog.rgb * 1.1 + uSky.rgb * .6 + uSunCol.rgb * ck * (.28 + .5 * pow(sat(mu * .5 + .5), 3.)); for (int i = 0; i < 10; i++) { vec3 d = uLC[i].xyz - vR; li += uLCol.rgb * uLC[i].w * 12. / (60. + dot(d, d)); }
  float T = exp(-zz * uFog.w * .9), nearer = sat((1. - exp(-zz * uFog.w * 1.2)) / (1.001 - exp(-dd * uFog.w * 1.2))); // keep the haze that lies in front of the puff
  o = vec4(li * c.rgb * a * T + texelFetch(tA, ivec2(gl_FragCoord.xy), 0).rgb * nearer * a, a); oa = vec4(0.); }`;
let VERT_MOTE = `uniform vec4 uBox; uniform float uPx; out float a;
void main() { uint i = uint(gl_VertexID); uvec3 h = uvec3(i * 1597334677u, i * 3812015801u, i * 2798796413u); h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; vec3 r = vec3(h) / 4294967295.;
  vec3 dr = vec3(sin(uCam.w * .2 + r.z * 40.) * .02 + uCam.w * .006, uCam.w * -.004 * (.5 + r.x) + .01 * sin(uCam.w * .5 + r.x * 60.), cos(uCam.w * .17 + r.y * 40.) * .02);
  vec3 rel = (fract(r + dr - uCam.xyz / uBox.x) - .5) * uBox.x, P = rel + uCam.xyz; vec3 L = normalize(uSun.xyz - P); float ck = P.y < 1540. ? cookie(P, L, 20.) : 0.; vec4 c = uVP * vec4(rel, 1.); float d = length(rel) / uBox.x;
  a = uBox.z * ck * smoothstep(.5, .3, d) * smoothstep(.0, .06, d) * (.4 + r.y); gl_Position = a > .01 ? c : vec4(2., 2., 2., 1.); gl_PointSize = clamp(uPx * uBox.y / c.w, 1., uPx * .0014); }`;
let FRAG_MOTE = `in float a; out vec4 o; void main() { vec2 q = gl_PointCoord - .5; o = vec4(uSunCol.rgb * uSun.w * a * smoothstep(.5, .1, length(q)) * 1.3, 0.); }`;

// builds the tiling 3D noise one slice at a time: r perlin, g fbm, b worley, a white
let FRAG_NOISE = `#version 300 es
precision highp float; precision highp int; in vec2 uv; out vec4 o; uniform float uZ;
uvec3 h3(ivec3 p, int per) { p = ((p % per) + per) % per; uvec3 v = uvec3(p) * uvec3(1664525u, 22695477u, 1103515245u) + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 hf(ivec3 p, int per) { return vec3(h3(p, per)) / 4294967295.; }
float perlin(vec3 p, int per) { ivec3 i = ivec3(floor(p)); vec3 f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.); float r = 0.; for (int k = 0; k < 8; k++) { ivec3 c = ivec3(k & 1, (k >> 1) & 1, k >> 2); vec3 g = normalize(hf(i + c, per) * 2. - 1. + 1e-4), w = mix(1. - u, u, vec3(c)); r += w.x * w.y * w.z * dot(g, f - vec3(c)); } return r; }
void main() { vec3 p = vec3(uv, uZ); float n1 = perlin(p * 4., 4), f = 0., a = .5; for (int i = 0; i < 5; i++) { int q = 4 << i; f += a * perlin(p * float(q), q); a *= .5; }
  float w = 9.; vec3 q = p * 8.; ivec3 i = ivec3(floor(q)); for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec3 c = i + ivec3(x, y, z); w = min(w, length(vec3(c) + hf(c, 8) - q)); }
  o = vec4(n1 * .75 + .5, sat1(f * 1.15 + .5), w, hf(ivec3(p * 64.), 64).x); }`.replace('uniform float uZ;', 'uniform float uZ; float sat1(float x) { return clamp(x, 0., 1.); }');
