'use strict';
// All GLSL. World units: the pudding has radius 1 and its custard sits at y = 0. A tenant is 0.036 tall.

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
const float EXT = 1.04;
layout(std140) uniform Frame {
  mat4 uShadowM;
  vec4 cam;     // xyz, time
  vec4 key;     // direction to the window, intensity
  vec4 keyCol;  // rgb, world size of a shadow texel
  vec4 tor;     // flame contact point, flame power 0..1
  vec4 tip;     // nozzle mouth, heat glow
  vec4 misc;    // dusk, world size of a pixel at distance 1, width, height
  vec4 misc2;   // mirror height, crack flash, sparkle, caramel share
};
uniform sampler2D s0, s1, sH, sDisp, sLamp;
uniform vec3 uEye;
vec2 uvOf(vec2 p) { return p / (2. * EXT) + .5; }
float h11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float vn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;

// Height of whatever a tenant would be standing on: sugar, glass, tilted shard, or the porcelain rim.
const GROUND = `
float rimY(float r) { float t = clamp((r - 1.045) / .047, -1., 1.); t *= t; return .07 + .045 * sqrt(max(0., 1. - t * t * t)); }
float ground(vec2 p) {
  vec2 u = uvOf(p); float r = length(p);
  float inner = textureLod(sH, u, 0.).z + textureLod(sDisp, u, 0.).x;
  return mix(inner, rimY(max(r, 1.0)), smoothstep(.972, 1.002, r));
}
`;

const LIGHT = `
uniform sampler2DShadow sShadow;
float ign() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); }
float shadow(vec3 w, vec3 n) {
  vec3 p = (uShadowM * vec4(w + n * keyCol.w * 1.6 + key.xyz * keyCol.w, 1.)).xyz * .5 + .5;
  if (p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1. || p.z > 1.) return 1.;
  float a = ign() * 6.2832, s = 0.; vec2 px = 1. / vec2(textureSize(sShadow, 0));
  for (int i = 0; i < 6; i++) { float r = sqrt((float(i) + .5) / 6.) * 2.2; a += 2.39996; s += texture(sShadow, vec3(p.xy + vec2(cos(a), sin(a)) * r * px, p.z)); }
  return s / 6.;
}
// The kitchen: one tall paned window, a small warm lamp far off, a cold doorway. Blurred analytically by roughness.
vec3 env(vec3 d, float ro) {
  float dk = misc.x;
  vec3 zen = mix(vec3(.075, .11, .20), vec3(.010, .017, .050), dk);
  vec3 hor = mix(vec3(.50, .30, .19), vec3(.060, .050, .120), dk);
  vec3 gnd = mix(vec3(.11, .065, .05), vec3(.012, .010, .020), dk);
  vec3 c = d.y > 0. ? mix(hor, zen, pow(d.y, .55)) : mix(hor, gnd, pow(-d.y, .4));
  float s = .012 + ro * .55;
  vec3 K = key.xyz, R = normalize(cross(K, vec3(0, 1, 0))), U = cross(R, K);
  float kd = dot(d, K);
  if (kd > .15) {
    vec2 q = vec2(dot(d, R), dot(d, U)) / kd;
    vec2 hw = vec2(.30, .44);
    vec2 e = 1. - smoothstep(hw - s, hw + s, abs(q));
    vec2 m = abs(vec2(q.x, q.y - .1));
    float bars = smoothstep(.012, .022 + s * .8, m.x) * smoothstep(.012, .022 + s * .8, m.y);
    bars = mix(bars, .9, clamp(ro * 2.2, 0., 1.));
    c += keyCol.rgb * mix(vec3(1.25, .74, .42), vec3(.88, 1., 1.16), smoothstep(-.42, .30, q.y)) * e.x * e.y * bars * 1.15;
    c += keyCol.rgb * .10 * exp(-dot(q, q) * 1.6);
  }
  // A skylight, mostly there to be seen in the caramel.
  vec3 S3 = vec3(.09, .79, -.606), R3 = vec3(.989, 0., .147), U3 = vec3(-.116, .610, .784); float sd = dot(d, S3);
  if (sd > .3) { vec2 q = vec2(dot(d, R3), dot(d, U3)) / sd, e = 1. - smoothstep(vec2(.34, .17) - s, vec2(.34, .17) + s, abs(q)); float b = smoothstep(.008, .016 + s * .8, abs(abs(q.x) - .115)); c += mix(vec3(2.5, 2.6, 2.9), vec3(.10, .15, .36), dk) * e.x * e.y * mix(b, .9, clamp(ro * 2.2, 0., 1.)); }
  float a = dot(d, normalize(vec3(.86, .30, -.42)));
  c += vec3(1., .55, .22) * (smoothstep(.9955 - ro * .12, .9985, a) * 9. / (1. + ro * 40.) + .16 * pow(max(a, 0.), 14.));
  vec3 D2 = normalize(vec3(.35, .28, .9));
  vec2 q2 = vec2(dot(d, normalize(cross(D2, vec3(0, 1, 0)))), d.y - .32);
  c += mix(vec3(.22, .34, .5), vec3(.05, .09, .2), dk) * (1. - smoothstep(.16 - s, .16 + s, abs(q2.x))) * (1. - smoothstep(.42 - s, .42 + s, abs(q2.y))) * step(0., dot(d, D2));
  return c;
}
vec3 ambient(vec3 n) {
  float dk = misc.x;
  vec3 up = mix(vec3(.34, .41, .60), vec3(.058, .052, .112), dk), dn = mix(vec3(.30, .20, .14), vec3(.036, .022, .030), dk);
  return mix(dn, up, n.y * .5 + .5) + keyCol.rgb * .07 * max(0., dot(n, key.xyz) * .5 + .5);
}
float flick() { return .85 + .3 * vn(vec2(cam.w * 23., 3.)); }
vec3 torchAt(vec3 w, vec3 n) {
  vec3 d = tor.xyz + vec3(0, .045, 0) - w; float q = dot(d, d);
  float nl = clamp(dot(n, d) / sqrt(q + 1e-5) * .65 + .35, 0., 1.);
  return (vec3(.30, .52, 1.) * 2.2 + vec3(1., .50, .16) * 3.6 * flick()) * tor.w * nl / (1. + q * 30.);
}
vec3 lampsAt(vec3 w) { return texture(sLamp, uvOf(w.xz)).rgb * exp(-max(0., abs(w.y - .04) - .05) * 22.); }
// Glow of the flame as seen along a mirror ray.
vec3 flameAlong(vec3 o, vec3 d, float ro) {
  vec3 a = tor.xyz, ab = tip.xyz - a, ao = o - a;
  float bb = dot(ab, ab), bd = dot(ab, d), s = clamp((dot(ab, ao) - bd * dot(d, ao)) / max(1e-5, bb - bd * bd), 0., 1.);
  vec3 q = a + ab * s; float t = max(0., dot(q - o, d)); float dist = length(o + d * t - q);
  float w = .012 + .03 * (1. - s) + ro * .05;
  return (mix(vec3(1., .55, .22) * 3., vec3(.4, .7, 1.) * 5., s)) * tor.w * exp(-dist * dist / (w * w));
}
vec3 sigmaOf(float B) { return vec3(.4, 2.2, 8.) + vec3(15., 41., 118.) * B + vec3(60., 85., 90.) * max(0., B - 1.05); }
float schlick(float c, float f0) { return f0 + (1. - f0) * pow(1. - clamp(c, 0., 1.), 5.); }
// Ordinary matte or glossy things.
vec3 shade(vec3 alb, vec3 w, vec3 n, float ro, float f0, float ao) {
  vec3 v = normalize(uEye - w);
  float nl = max(0., dot(n, key.xyz)), sh = nl > 0. ? shadow(w, n) : 0.;
  vec3 d = keyCol.rgb * nl * sh + ambient(n) * ao + torchAt(w, n) + lampsAt(w);
  return alb * d + env(reflect(-v, n), ro) * schlick(dot(n, v), f0) * mix(ao, 1., .3) * (1. - ro * .6);
}
`;

const FSQ = `#version 300 es
out vec2 uv; void main() { uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., 0, 1); }`;
const PLAIN = '#version 300 es\nprecision highp float; precision highp sampler2D; in vec2 uv; out vec4 o;\n';
const NODRAW = 'gl_Position = vec4(2., 2., 2., 1.)';

const SH = {};

// ---------------- pudding physics ----------------
// s0 = solid sugar, liquid caramel, temperature, browning * liquid.  s1 = crackedness, soot, dent.
SH.sim = [FSQ, HEAD + `
in vec2 uv; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
uniform vec4 uHeat;  // x, z, power, dt
uniform vec4 uDent;  // x, z, depth, radius
float press(vec2 p) { vec2 d = p - uHeat.xy; return uHeat.z * .010 * exp(-dot(d, d) / .0034); }
float level(vec4 a, vec4 b, vec2 p) { return a.x * .55 + a.y - b.z + press(p); }
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy); vec2 p = (uv - .5) * 2. * EXT; float dt = uHeat.w;
  vec4 a = texelFetch(s0, i, 0), b = texelFetch(s1, i, 0);
  float r = length(p), px = 2. * EXT / float(textureSize(s0, 0).x);
  if (r > 1.012) { o0 = vec4(0); o1 = vec4(0); return; }
  float h = level(a, b, p), Ba = a.w / max(a.y, 1e-5);
  float dL = 0., dQ = 0., lapT = 0.;
  for (int k = 0; k < 4; k++) {
    ivec2 o = k == 0 ? ivec2(1, 0) : k == 1 ? ivec2(-1, 0) : k == 2 ? ivec2(0, 1) : ivec2(0, -1);
    vec2 q = p + vec2(o) * px; if (length(q) > 1.012) continue;
    vec4 c = texelFetch(s0, i + o, 0), e = texelFetch(s1, i + o, 0);
    float dh = level(c, e, q) - h; bool inward = dh > 0.;
    float Lu = inward ? c.y : a.y, Tm = .5 * (a.z + c.z);
    float mob = .235 * clamp(Lu * Lu / 1.4e-4, 0., 1.) * smoothstep(.55, 1.15, Tm);
    float f = clamp(dh * mob, -a.y * .24, c.y * .24);
    dL += f; dQ += f * (inward ? c.w / max(c.y, 1e-5) : Ba);
    lapT += c.z - a.z;
  }
  a.y += dL; a.w += dQ;
  vec2 d = p - uHeat.xy; float q2 = dot(d, d);
  float foot = exp(-q2 / .0190) * (.65 + .7 * vn(p * 34. + vec2(cam.w * 7., -cam.w * 5.)));
  a.z += lapT * .055 + dt * uHeat.z * 4.4 * foot * max(0., 2.15 - a.z);
  a.z -= a.z * dt * (.30 + .10 * a.z);
  float melt = min(a.x, dt * .085 * max(0., a.z - .95));
  a.x -= melt; a.y += melt * .62; a.w += melt * .62 * .20; a.z -= melt * 5.;
  float br = a.w / max(a.y, 1e-5); a.w += a.y * dt * .95 * max(0., a.z - 1.12) * (br < 1. ? 1.15 - .6 * br : .3); // quick to amber, slow to burn
  b.x *= 1. - clamp(dt * 9. * smoothstep(.62, .95, a.z) * step(.0008, a.y), 0., 1.);
  b.y = max(b.y - dt * .02, smoothstep(1.25, 1.8, a.w / max(a.y, 1e-5)) * step(.002, a.y));
  vec2 dd = p - uDent.xy; b.z = max(b.z * (1. - dt * .12), uDent.z * exp(-dot(dd, dd) / (uDent.w * uDent.w)));
  o0 = max(a, 0.); o1 = b;
}`];

SH.seed = [FSQ, HEAD + `
in vec2 uv; layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; uniform float uSeed;
void main() {
  vec2 p = (uv - .5) * 2. * EXT; float r = length(p); vec2 q = p + uSeed;
  // Dune ridges: warped crests with a slip face, over a thin even sprinkling.
  vec2 w = q + .16 * vec2(vn(q * 3.1), vn(q * 3.1 + 7.));
  float ph = w.x * 1.7 + w.y * 4.1 + 1.2 * vn(q * 2.);
  float c = fract(ph * .62), crest = c < .74 ? smoothstep(0., .74, c) : 1. - smoothstep(.74, 1., c);
  float big = smoothstep(.25, .85, vn(q * 1.7 + 11.));
  float S = .016 + .010 * vn(q * 5.) + .050 * crest * crest * big + .0035 * sin(ph * 46. + 5. * vn(q * 8.)) * (.3 + crest * big);
  S *= (1. - smoothstep(.955, 1.01, r)) * .75 + .25; S = max(S, .010) * step(r, 1.012);
  o0 = vec4(S, 0., .08, 0.); o1 = vec4(0);
}`];

// Surface slopes and the two heights everything else reads: z = walkable top, w = liquid level.
SH.height = [FSQ, HEAD + `
in vec2 uv; out vec4 o;
float lv(ivec2 i) { i = clamp(i, ivec2(0), textureSize(s0, 0) - 1); vec4 a = texelFetch(s0, i, 0); return a.x * .40 + a.y - texelFetch(s1, i, 0).z; }
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy); float px = 2. * EXT / float(textureSize(s0, 0).x);
  float a = lv(i + ivec2(1, 1)), b = lv(i + ivec2(-1, 1)), c = lv(i + ivec2(1, -1)), d = lv(i + ivec2(-1, -1));
  vec2 g = vec2(2. * (lv(i + ivec2(1, 0)) - lv(i - ivec2(1, 0))) + a + c - b - d, 2. * (lv(i + ivec2(0, 1)) - lv(i - ivec2(0, 1))) + a + b - c - d) / (8. * px);
  vec4 s = texelFetch(s0, i, 0); float dent = texelFetch(s1, i, 0).z;
  o = vec4(g, max(s.x * .95 + s.y * .8, s.x * .4 + s.y) - dent, lv(i));
}`];

SH.probe = [FSQ, HEAD + `in vec2 uv; out vec4 o; void main() { vec4 a = texture(s0, uv); o = vec4(a.xyz, texture(s1, uv).x); }`];

// ---------------- crust shards ----------------
// Per shard: tilt x, tilt z, lift, opening | centre x, centre z.
const PLATE = `
uniform sampler2D sPlate;
layout(location = 0) in vec4 aP;   // rest x, z, inset x, z
layout(location = 1) in vec3 aQ;   // distance to shard edge, kind (0 top, 1 wall top, 2 wall foot), shard id
vec4 pl0, pl1;
void plate() { int id = int(aQ.z + .5); ivec2 c = ivec2((id % 128) * 2, id / 128); pl0 = texelFetch(sPlate, c, 0); pl1 = texelFetch(sPlate, c + ivec2(1, 0), 0); }
`;
SH.crust = [HEAD + PLATE + `
uniform mat4 uVP;
out vec3 vW; out vec3 vN; out vec2 vR; out float vE; flat out float vKind; out vec3 vT; out vec2 vIn;
void main() {
  plate(); vec2 u = uvOf(aP.xy);
  float C = textureLod(s1, u, 0.).x, open = pl0.w * C;
  vec4 H = textureLod(sH, u, 0.); float L = textureLod(s0, u, 0.).y;
  float y = (pl0.z + dot(pl0.xy, aP.xy - pl1.xy)) * C + (aQ.y > 1.5 ? -L : 0.);
  vec2 xz = aP.xy + aP.zw * open * .0042 - pl0.xy * (y + L) * C * .3;
  vW = vec3(xz.x, H.w + y, xz.y); vR = aP.xy; vE = aQ.x; vKind = aQ.y; vT = vec3(pl0.xy * C, open); vIn = aP.zw;
  vN = normalize(vec3(-aP.z, 1e-4, -aP.w));
  gl_Position = uVP * vec4(vW, 1.);
}`, HEAD + LIGHT + `
in vec3 vW; in vec3 vN; in vec2 vR; in float vE; flat in float vKind; in vec3 vT; in vec2 vIn; out vec4 o;
uniform mat4 uVP; uniform sampler2D sBg, sRefl;
vec3 bgAt(vec3 w) { vec4 c = uVP * vec4(w, 1.); vec2 q = clamp(c.xy / c.w * .5 + .5, .002, .998); return textureLod(sBg, q, 0.).rgb; }
void main() {
  vec2 u = uvOf(vR); vec4 st = texture(s0, u); float L = st.y; if (L < .0007 || length(vR) > 1.004) discard;
  float B = st.w / max(L, 1e-4), hot = smoothstep(.95, 1.6, st.z), cold = 1. - smoothstep(.3, .7, st.z);
  vec3 v = normalize(uEye - vW), n; vec4 H = texture(sH, u);
  vec3 sg = sigmaOf(B);
  if (vKind < .5) {
    vec2 g = -H.xy - vT.xy, q = vR * 60.; float t = cam.w;
    g += .30 * hot * vec2(vn(q + vec2(t * 2.1, 0.)) - vn(q + vec2(1.7, t * 2.3)), vn(q.yx + vec2(0., t * 1.9)) - vn(q.yx + vec2(t * 2., 4.1)));
    vec2 k = vR * 7.; g += cold * .040 * vec2(vn(k) - vn(k + vec2(.9, 0.)), vn(k + 5.) - vn(k + vec2(5., 5.9)));
    g += -vIn * (1. - smoothstep(0., .0032, vE)) * clamp(vT.z * 2.5, 0., 1.) * 1.1;
    n = normalize(vec3(g.x, 1., g.y));
  } else { if (vT.z < .02) discard; n = normalize(vN + vec3(vn(vR * 160.) - .5, (vn(vR * 210. + vW.y * 300.) - .5) * 1.2, vn(vR.yx * 170.) - .5) * .5); }
  float nv = clamp(dot(n, v), .02, 1.), F = vKind < .5 ? schlick(nv, .042) : min(.22, schlick(nv, .042)), ro = .012 + hot * .03;
  vec3 r = reflect(-v, n), rd = refract(-v, n, 1. / 1.47), mir = env(r, ro);
  if (vKind < .5) {
    // The mirror pass assumes one flat pane; slide the lookup by how far this shard sits off it.
    vec4 q = uVP * vec4(vW - vec3(0., 2. * (vW.y - misc2.x), 0.), 1.);
    vec4 pr = textureLod(sRefl, clamp(q.xy / q.w * .5 + .5 + vec2(n.x, -n.z) * .055, .002, .998), 1.1);
    mir = mix(mir, pr.rgb / max(pr.a, 1e-3), clamp(pr.a, 0., 1.));
  }
  mir += flameAlong(vW, r, ro);
  vec3 c, up = vec3(0, 1, 0), under = lampsAt(vW), tl = torchAt(vW, up);
  float sh = shadow(vW, up);
  if (vKind < .5) {
    float path = L / max(.22, -rd.y);
    c = bgAt(vW + rd * path) * exp(-sg * path);
    // Light scattered back out of the body of the caramel.
    c += exp(-sg * L * .9) * (1. - exp(-L * 70.)) * (keyCol.rgb * .045 * sh + ambient(up) * .06 + under * .20 + tl * .05);
    c += (1. - smoothstep(0., .0045, vE)) * vT.z * exp(-sg * .008) * (keyCol.rgb * .28 * sh + ambient(n) * .35 + under * .5 + tl * .3);
    // Bubbles that set inside the glass.
    vec2 bc = vR * 150., id = floor(bc), bd = fract(bc) - .25 - h22(id) * .5 + rd.xz * .5;
    float rr = length(bd) / (.05 + .16 * h21(id + 9.)), bb = step(.82, h21(id + 3.)) * smoothstep(.006, .012, L);
    c += bb * (1. - smoothstep(.8, 1., rr)) * (.10 + .9 * smoothstep(.45, .95, rr)) * exp(-sg * L * .6) * (keyCol.rgb * .10 * sh + ambient(n) * .15 + under * .4);
    // A hairline: total internal reflection along a crack that has not opened.
    float C = texture(s1, u).x, line = (1. - smoothstep(0., max(.0009, misc.y * length(uEye - vW) * .8), vE)) * smoothstep(.02, .2, C);
    c = mix(c, c * .35 + exp(-sg * .004) * (keyCol.rgb * .35 * sh + ambient(n) * .7 + under + tl), line * .7);
    c += vec3(1., .8, .5) * misc2.y * (1. - smoothstep(0., .010, vE)) * smoothstep(.02, .3, C) * 3.;
  } else {
    vec3 T = exp(-sg * (.020 + .022 * vn(vR * 90.)));
    c = T * (env(normalize(-v + vec3(0, .35, 0) - n * .5), .25) * .9 + keyCol.rgb * .30 * sh + ambient(n) * .5 + under * 1.2 + tl);
    c += T * keyCol.rgb * pow(max(0., dot(-v, key.xyz) * .5 + .5), 3.) * .6 * sh;
  }
  c = mix(c, mir, F);
  // Molten sugar near the flame gives a little of its own light.
  c += vec3(1., .34, .05) * .34 * smoothstep(1.35, 2.05, st.z) * exp(-sg * .003) * (.6 + .6 * vn(vR * 50. + cam.w * 3.));
  c = mix(c, vec3(.012, .010, .010) + mir * F * .5, texture(s1, u).y * .55);
  o = vec4(mix(bgAt(vW), c, smoothstep(.0007, .0030, L)), 1.);
}`];

// Shard motion flattened to a map so crystals, tenants and railings can ride on it.
SH.disp = [HEAD + PLATE + `
out vec4 vD;
void main() {
  plate(); vec2 u = uvOf(aP.xy); float C = textureLod(s1, u, 0.).x * step(.0012, textureLod(s0, u, 0.).y);
  vD = vec4((pl0.z + dot(pl0.xy, aP.xy - pl1.xy)) * C, pl0.xy * C, pl0.w * C);
  if (aQ.y > .5) ${NODRAW}; else gl_Position = vec4(aP.xy / EXT, 0., 1.);
}`, `#version 300 es
precision highp float; in vec4 vD; out vec4 o; void main() { o = vD; }`];
// MAX-stamped into s1 at the moment a shard lets go.
SH.stamp = [HEAD + PLATE + `void main() { if (aQ.y > .5) ${NODRAW}; else gl_Position = vec4(aP.xy / EXT, 0., 1.); }`,
  `#version 300 es
precision highp float; uniform float uC; out vec4 o; void main() { o = vec4(uC, 0, 0, 0); }`];

// ---------------- sugar crystals ----------------
const ROT = `vec3 rot(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }\n`;
SH.sugar = [HEAD + ROT + `
layout(location = 0) in vec3 aV; layout(location = 1) in vec3 aN;
layout(location = 3) in vec4 iA; // x, z, size, layer
layout(location = 4) in vec4 iQ;
layout(location = 5) in vec4 iB; // starting depth, seed, stretch, stretch
uniform mat4 uVP;
out vec3 vL; flat out vec3 vF; out vec3 vW; flat out vec4 vQ; flat out vec4 vS; out float vUp;
void main() {
  vec2 u = uvOf(iA.xy); vec4 st = textureLod(s0, u, 0.), dp = textureLod(sDisp, u, 0.);
  float f = clamp(st.x / iB.x, 0., 1.5), k = smoothstep(iB.y * .55, iB.y * .55 + .30, f), s = iA.z * k * mix(.8, 1., min(1., f));
  float y = mix(st.x * .42, st.x * .95 - iA.z * .30, iA.w) - textureLod(s1, u, 0.).z + dp.x;
  vL = aV; vF = aN; vQ = iQ; vW = vec3(iA.x, y, iA.y) + rot(iQ, aV * vec3(1., iB.z, iB.w) * s * .5);
  vS = vec4(iB.y, st.z, st.y, k); vUp = clamp((vW.y - y) / (iA.z * .6) * .5 + .5, 0., 1.) * mix(.55, 1., iA.w);
  if (k < .02) ${NODRAW}; else gl_Position = uVP * vec4(vW, 1.);
}`, HEAD + LIGHT + ROT + `
in vec3 vL; flat in vec3 vF; in vec3 vW; flat in vec4 vQ; flat in vec4 vS; in float vUp; out vec4 o;
void main() {
  vec3 q = sign(vL) * pow(abs(vL), vec3(9.)), n = rot(vQ, normalize(q + vF * .15));
  vec3 v = normalize(uEye - vW); float nv = max(.02, dot(n, v));
  float wet = smoothstep(.0006, .004, vS.z), warm = smoothstep(.6, 1.3, vS.y);
  float nl = dot(n, key.xyz), sh = shadow(vW, n), ao = mix(.34, 1., vUp);
  // Sugar passes a lot of light on: wrap the key light, and let the window glow through from behind.
  vec3 d = keyCol.rgb * sh * (max(0., nl) * .72 + .20) * mix(.55, 1., vUp) + ambient(n) * ao + torchAt(vW, n) * mix(.5, 1., vUp) + lampsAt(vW) * mix(.6, 1., vUp);
  vec3 alb = mix(vec3(.93, .92, .90), vec3(.86, .66, .34), max(wet * .75, warm * .5));
  vec3 rf = refract(-v, n, 1. / 1.55); rf = normalize(rf - .7 * rot(vQ, vF.yzx) * (h11(vS.x * 37.) - .3));
  vec3 thru = env(normalize(rf + vec3(0, .25, 0)), .10) * mix(vec3(1.), vec3(1., .72, .34), wet);
  vec3 c = alb * d * .92 + thru * .30 * ao * mix(.5, 1., sh);
  vec3 r = reflect(-v, n); c += env(r, .02) * schlick(nv, .05) * mix(.35, 1., vUp) * mix(.45, 1., sh);
  // A few faces line up with the window exactly.
  vec3 hf = normalize(v + key.xyz + (vec3(h11(vS.x * 91.), h11(vS.x * 57.), h11(vS.x * 23.)) - .5) * .5);
  c += keyCol.rgb * pow(max(0., dot(rot(vQ, vF), hf)), 420.) * sh * 6. * vUp * misc2.z;
  c += flameAlong(vW, r, .15) * .15;
  o = vec4(c, 1.);
}`];

// ---------------- opaque scene ----------------
SH.custard = [HEAD + `
layout(location = 0) in vec3 aV; uniform mat4 uVP; out vec3 vW;
void main() { vec2 p = aV.xz; vW = vec3(p.x, -textureLod(s1, uvOf(p), 0.).z - .0004, p.y); gl_Position = uVP * vec4(vW, 1.); }`, HEAD + LIGHT + `
in vec3 vW; out vec4 o;
void main() {
  vec2 p = vW.xz, u = uvOf(p); float e = .006;
  vec2 g = vec2(texture(s1, u + vec2(e, 0)).z - texture(s1, u - vec2(e, 0)).z, texture(s1, u + vec2(0, e)).z - texture(s1, u - vec2(0, e)).z) / (4. * EXT * e);
  g += .10 * vec2(vn(p * 40.) - vn(p * 40. + vec2(.7, 0)), vn(p * 40. + 9.) - vn(p * 40. + vec2(9., 9.7)));
  vec3 n = normalize(vec3(g.x, 1., g.y)), v = normalize(uEye - vW);
  vec4 st = texture(s0, u); float L = st.y, B = st.w / max(L, 1e-4);
  vec3 T = exp(-sigmaOf(B) * L * 1.15), alb = vec3(.95, .81, .53) * (.94 + .12 * vn(p * 13.));
  // Vanilla.
  for (int k = 0; k < 2; k++) { vec2 q = p * (k == 0 ? 74. : 128.) + float(k) * 17., id = floor(q), j = h22(id) * .6 + .2; float s = h21(id + 5.);
    alb = mix(alb, vec3(.07, .035, .02), step(.80, s) * (1. - smoothstep(.07, .17, length((fract(q) - j) * vec2(1., 1. + s))))); }
  float sh = shadow(vW, n), gap = texture(sDisp, u).w;
  float ao = mix(1., .55, clamp(gap * 1.2, 0., 1.)) * (1. - smoothstep(.955, 1.03, length(p)));
  vec3 d = keyCol.rgb * (max(0., dot(n, key.xyz)) * .75 + .12) * mix(.25, 1., sh) + ambient(n) * ao + torchAt(vW, n) + lampsAt(vW);
  o = vec4(alb * d * mix(vec3(1.), T, .9) + env(reflect(-v, n), .35) * schlick(dot(n, v), .03) * .5 * step(L, .0008), 1.);
}`];

SH.solid = [HEAD + `
layout(location = 0) in vec3 aV; layout(location = 1) in vec3 aN; layout(location = 2) in float aT;
uniform mat4 uVP, uM; out vec3 vW, vN; out float vT; out vec3 vO;
void main() { vec4 w = uM * vec4(aV, 1.); vW = w.xyz; vO = aV; vN = mat3(uM) * aN; vT = aT; gl_Position = uVP * w; }`, HEAD + LIGHT + `
in vec3 vW, vN, vO; in float vT; out vec4 o; uniform float uKind, uClip;
void main() {
  if (vW.y < uClip) discard;
  vec3 n = normalize(vN), v = normalize(uEye - vW), c, r;
  if (uKind < .5) { // porcelain
    float inside = step(length(vW.xz), 1.03);
    float ao = vW.y > 0. ? mix(1., smoothstep(-.02, .09, vW.y) * .6 + .4, inside) : mix(.45, 1., smoothstep(-.8, -.45, vW.y));
    c = shade(vec3(.84, .825, .80), vW, n, .03, .045, ao) + inside * vec3(.9, .55, .22) * .05 * (1. - misc.x) + vec3(.95, .6, .4) * keyCol.rgb * .03;
  } else if (uKind < 1.5) { // spoon
    if (dot(n, v) < 0.) n = -n;
    r = reflect(-v, n);
    c = env(r, .03 + vn(vO.xz * vec2(90., 700.)) * .03) * vec3(.95, .93, .90) * (.6 + .4 * schlick(dot(n, v), .5)) + flameAlong(vW, r, .3) + torchAt(vW, n) * .1;
    if (r.y < 0.) { vec2 hit = vW.xz + r.xz * max(0., vW.y) / max(.05, -r.y); if (dot(hit, hit) < 1. && vW.y > 0.) c = mix(c, vec3(.75, .5, .24) * (keyCol.rgb * .4 + ambient(vec3(0, 1, 0))), .7); }
    c += lampsAt(vW) * .3;
  } else if (uKind < 2.5) { // torch
    r = reflect(-v, n);
    vec3 tint = vT < .5 ? vec3(.05, .045, .045) : vT < 1.5 ? mix(vec3(.93, .72, .42), mix(vec3(.55, .42, .85), vec3(.95, .62, .28), smoothstep(.05, .13, vO.y)), (1. - smoothstep(0., .16, vO.y)) * .9) : vec3(.92, .73, .45);
    c = vT < 2.5 ? env(r, .10) * tint * 1.15 + tint * ambient(n) * .15 : shade(vec3(.055, .11, .33), vW, n, .06, .05, 1.);
    c += vec3(1., .30, .06) * (1. - smoothstep(0., .035, vO.y)) * tip.w * 1.6 + torchAt(vW, n) * (vT < 2.5 ? tint * .35 : vec3(.05, .1, .3));
  } else c = shade(vec3(.42, .025, .03), vW, n, .10, .05, .9); // sealing wax
  o = vec4(c, 1.);
}`];

SH.table = [HEAD + `
layout(location = 0) in vec3 aV; uniform mat4 uVP; out vec3 vW;
void main() { vW = aV; gl_Position = uVP * vec4(aV, 1.); }`, HEAD + LIGHT + `
in vec3 vW; out vec4 o; uniform sampler2D sDeed; uniform vec4 uPage; // half width, half depth, z offset, turn
void main() {
  vec2 p = vW.xz; float ca = cos(uPage.w), sa = sin(uPage.w); vec2 q = mat2(ca, -sa, sa, ca) * (p - vec2(0., uPage.z));
  vec2 ed = uPage.xy - abs(q) + (vec2(vn(q.yx * 9.), vn(q * 9. + 4.)) - .5) * .012; float pg = min(ed.x, ed.y), aa = fwidth(pg);
  vec2 tu = vec2(q.x / uPage.x, q.y / uPage.y) * .5 + .5; vec3 ink = texture(sDeed, tu).rgb;
  float r = length(p), occ = 1. - .82 * exp(-max(0., r - 1.03) * 4.2) - .1 * exp(-max(0., r - 1.03) * 1.1);
  vec3 n = vec3(0, 1, 0), v = normalize(uEye - vW);
  float grain = vn(p * vec2(1.3, 26.)) * .6 + vn(p * vec2(4., 90.)) * .4;
  vec3 wood = mix(vec3(.020, .034, .043), vec3(.045, .066, .076), grain);
  vec2 d = p - tor.xz;
  vec3 L = keyCol.rgb * max(0., key.y) * shadow(vW, n) + ambient(n) * occ + vec3(.5, .55, .8) * tor.w * .10 / (1. + dot(d, d));
  vec3 rn = normalize(vec3((grain - .5) * .05, 1., 0.));
  vec3 c = wood * L + env(reflect(-v, rn), .22) * schlick(dot(v, rn), .035) * .7 * occ;
  c *= 1. - .55 * smoothstep(-.09, 0., pg) * step(pg, 0.);
  if (pg > -aa) {
    float fib = vn(q * vec2(60., 24.)) * .5 + vn(q * 170.) * .5, fold = min(abs(q.y - uPage.y * .36), abs(q.y + uPage.y * .30));
    vec3 pap = ink * .74 * (.93 + .10 * fib) * (.90 + .10 * smoothstep(0., .05, fold)) * mix(vec3(.80, .68, .50), vec3(1.), smoothstep(-.02, .32, pg + .06 * vn(q * 3.)));
    c = mix(c, pap * L * .92, smoothstep(-aa, aa, pg));
  }
  o = vec4(c * mix(1., .35, smoothstep(3., 9., r)), 1.);
}`];

SH.sky = [FSQ.replace('0, 1);', '.99999, 1);'), HEAD + LIGHT + `
in vec2 uv; out vec4 o; uniform vec3 uRx, uRy, uRz;
void main() { o = vec4(env(normalize(uRz + uRx * (uv.x * 2. - 1.) + uRy * (uv.y * 2. - 1.)), .16), 1.); }`];

// ---------------- tenants ----------------
SH.folk = [HEAD + GROUND + `
layout(location = 0) in vec3 aV; layout(location = 1) in vec3 aN; layout(location = 2) in float aT;
layout(location = 3) in vec4 iA; // x, z, yaw, hop
layout(location = 4) in vec4 iB; // stride phase, gait, arms up, hammer
layout(location = 5) in vec4 iC; // seed, caramelised, carrying, size
uniform mat4 uVP; out vec3 vW, vN; flat out vec2 vT; flat out vec4 vI; out vec3 vO;
mat2 R(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void main() {
  vec3 p = aV, n = aN; float ph = iB.x, g = iB.y, up = iB.z, hm = iB.w, sd = h11(iC.x * 77.7);
  if (aT > 6.5 && iC.z < .5) { ${NODRAW}; return; }
  if (iC.y > .5) { ph = sd * 6.; g = .5; up = step(.35, sd); hm = 0.; }
  if (aT > 2.5 && aT < 4.5) { float s = aT < 3.5 ? 1. : -1.; mat2 m = R(sin(ph) * .75 * g * s); p.y -= .42; p.yz = m * p.yz; n.yz = m * n.yz; p.y += .42 + max(0., -cos(ph) * s) * .05 * g; }
  else if (aT > 4.5 && aT < 6.5) {
    float s = aT < 5.5 ? 1. : -1., a = mix(-sin(ph) * .7 * g * s, 2.75 + .35 * sin(ph * 1.7 + s), up);
    if (s < 0.) a = mix(a, 1.5 + abs(sin(ph * .5)), hm); if (iC.z > .5) a = 2.35;
    mat2 m = R(-a); p.y -= .74; p.yz = m * p.yz; n.yz = m * n.yz; p.y += .74;
  }
  p.y += abs(sin(ph)) * .035 * g; p.z += hm * p.y * .12;
  if (iC.y > .5) p += n * .028;
  mat2 y = R(iA.z); p.xz = y * p.xz; n.xz = y * n.xz;
  vW = vec3(iA.x, ground(iA.xy) + iA.w, iA.y) + p * .036 * iC.w; vN = n; vT = vec2(aT, sd); vI = iC; vO = aV;
  gl_Position = uVP * vec4(vW, 1.);
}`, HEAD + LIGHT + `
in vec3 vW, vN; flat in vec2 vT; flat in vec4 vI; in vec3 vO; out vec4 o; uniform float uClip;
void main() {
  if (vW.y < uClip) discard;
  float t = vT.x, s = vT.y; vec3 n = normalize(vN);
  vec3 coat = s < .34 ? vec3(.045, .13, .46) : s < .52 ? vec3(.78, .13, .07) : s < .68 ? vec3(.80, .50, .06) : s < .84 ? vec3(.03, .30, .30) : vec3(.72, .70, .66);
  vec3 skin = mix(vec3(.78, .50, .36), vec3(.22, .11, .07), h11(s * 31.));
  vec3 a = t < .5 ? coat : t < 1.5 ? skin : t < 2.5 ? (h11(s * 13.) < .6 ? vec3(.92, .66, .05) : vec3(.88)) : t < 4.5 ? mix(vec3(.05, .06, .10), coat * .5, step(.6, h11(s * 5.))) : t < 6.5 ? (vO.y < .47 ? skin : coat) : vec3(.86, .87, .85);
  if (t < .5 && abs(vO.y - .56) < .035) a = vec3(.85, .85, .78);
  if (t > 2.5 && t < 4.5 && vO.y < .07) a = vec3(.03);
  if (vI.y > .5) {
    vec3 v = normalize(uEye - vW); float nv = max(0., dot(n, v)); vec3 T = exp(-sigmaOf(.45) * (.011 + .022 * nv));
    o = vec4(T * (ambient(n) * .8 + keyCol.rgb * (.35 * shadow(vW, n) + .5 * pow(1. - nv, 2.)) + lampsAt(vW) + torchAt(vW, n)) + env(reflect(-v, n), .02) * schlick(nv, .05), 1.);
  } else o = vec4(shade(a, vW, n, t > 1.5 && t < 2.5 ? .15 : .5, .035, .45 + .55 * smoothstep(0., .5, vO.y)), 1.);
}`];

// ---------------- railings ----------------
SH.rail = [HEAD + GROUND + `
layout(location = 0) in vec3 aV; layout(location = 1) in vec3 aN; layout(location = 2) in float aT; // tag 1 post, 2 knob, 3 top rail, 4 mid rail
layout(location = 3) in vec4 iA; // this post x, z, next post x, z
layout(location = 4) in vec4 iB; // post growth, rail growth, lamp, lift
uniform mat4 uVP; out vec3 vW, vN; flat out float vT;
const float HP = .0235;
vec3 foot(vec2 p, out vec3 up) { vec2 t = length(p) < 1. ? textureLod(sDisp, uvOf(p), 0.).yz : vec2(0); up = normalize(vec3(-t.x, 1., -t.y)); return vec3(p.x, ground(p) + iB.w, p.y); }
void main() {
  vec3 u0, u1, a = foot(iA.xy, u0); vT = aT;
  float fat = max(1., misc.y * length(uEye - a) * .62 / .00095); // never thinner than a pixel or so
  if (aT < 2.5) {
    if (iB.w > .001 || iB.x < .01) { ${NODRAW}; return; }
    vec3 x = normalize(cross(u0, vec3(0, 0, 1))), z = cross(x, u0);
    vW = a + x * aV.x * fat + u0 * (aV.y * iB.x - .002) + z * aV.z * fat; vN = x * aN.x + u0 * aN.y + z * aN.z;
  } else {
    if (iB.y < .01) { ${NODRAW}; return; }
    vec3 b = foot(iA.zw, u1); float h = aT > 3.5 ? .52 : .98;
    if (iB.w > .001) h = 0.; // carried on shoulders
    vec3 A = a + u0 * HP * h * iB.x, B = mix(A, b + u1 * HP * h, iB.y);
    vec3 d = normalize(B - A), x = normalize(cross(vec3(0, 1, 0), d)), y = cross(d, x);
    vW = mix(A, B, aV.y) + (x * aV.x + y * aV.z) * fat * (aT > 3.5 ? .7 : 1.); vN = x * aN.x + y * aN.z;
  }
  gl_Position = uVP * vec4(vW, 1.);
}`, HEAD + LIGHT + `
in vec3 vW, vN; flat in float vT; out vec4 o; uniform float uClip;
void main() { if (vW.y < uClip) discard; o = vec4(shade(vT > 1.5 && vT < 2.5 ? vec3(.04, .10, .34) : vec3(.86, .87, .86), vW, normalize(vN), .08, .06, 1.), 1.); }`];

SH.lamp = [HEAD + GROUND + `
layout(location = 0) in vec2 aC; layout(location = 3) in vec4 iA; layout(location = 4) in vec4 iB;
uniform mat4 uVP; uniform vec3 uRx, uRy; uniform float uMode, uClip; uniform vec4 uLens; uniform sampler2D sB; out vec2 vC; out float vA; flat out float vK;
float lin(float z) { z = z * 2. - 1.; return 2. * uLens.x * uLens.y / (uLens.y + uLens.x - z * (uLens.y - uLens.x)); }
void main() {
  vC = aC; vK = 0.; vA = iB.z * iB.x; if (vA < .01) { ${NODRAW}; return; }
  if (uMode > .5) { gl_Position = vec4((iA.xy + aC * .15) / EXT, 0., 1.); return; } // splat into the light map
  vec2 t = length(iA.xy) < 1. ? textureLod(sDisp, uvOf(iA.xy), 0.).yz : vec2(0);
  vec3 c = vec3(iA.x, ground(iA.xy), iA.y) + normalize(vec3(-t.x, 1., -t.y)) * .0275;
  if (c.y < uClip) { ${NODRAW}; return; }
  float dist = length(uEye - c), core = max(.0021, misc.y * dist * .75), R = core * 6. + .004;
  vK = core / R; vA *= min(1., pow(.0021 / core, .7) * 1.6);
  c += normalize(uEye - c) * .004;
  vec4 h = uVP * vec4(c, 1.); float coc = abs(uLens.w * (h.w - uLens.z) / h.w) * 2.; // in pixels
  if (uMode < 0.) { // lens disc, drawn after the blur
    if (coc < 1.6 || h.w < uLens.x) { ${NODRAW}; return; }
    float cr = core / (misc.y * dist), rd = min(coc, 27.) + cr, seen = 0.;
    for (int i = 0; i < 5; i++) { vec2 q = h.xy / h.w * .5 + .5 + (i == 0 ? vec2(0) : vec2(i < 3 ? 1. : -1., i % 2 == 0 ? 1. : -1.)) * cr * 1.6 / misc.zw; seen += step(h.w, lin(textureLod(sB, q, 0.).r) + .004); }
    vA *= seen * .2 * smoothstep(1.6, 3.5, coc) * min(1.6, 5. * pow(cr / rd, 1.25)); vK = 2.; gl_Position = h; gl_Position.xy += aC * (rd + 1.) * 2. / misc.zw * h.w; return;
  }
  vA *= mix(1., .25, smoothstep(1.6, 3.5, coc));
  gl_Position = uVP * vec4(c + (normalize(uRx) * aC.x + normalize(uRy) * aC.y) * R, 1.);
}`, HEAD + `
in vec2 vC; in float vA; flat in float vK; out vec4 o; uniform float uMode;
void main() {
  float d = length(vC), pw = mix(.05, 1., misc.x), f = max(0., 1. - d);
  if (uMode > .5) { o = vec4(vec3(1., .56, .20) * f * f / (.04 + d * d * 2.2) * vA * pw * .20, 0.); return; }
  if (uMode < 0.) { o = vec4(vec3(1., .60, .25) * (1. - smoothstep(.88, 1., d)) * (.62 + .38 * d * d) * vA * pw, 0.); return; }
  float core = 1. - smoothstep(vK * .8, vK * 1.15, d);
  o = vec4((vec3(1., .80, .48) * core * 7. + vec3(1., .50, .16) * f * f * f * .34) * vA * pw, core * vA);
}`];

// Depth-only versions for the window's shadow map.
const VOID = `#version 300 es
precision highp float; void main() {}`;
SH.shFolk = [SH.folk[0], VOID]; SH.shRail = [SH.rail[0], VOID]; SH.shSugar = [SH.sugar[0], VOID]; SH.shSolid = [SH.solid[0], VOID];

// ---------------- boiling, sparks, smoke, chips ----------------
SH.bubble = [HEAD + `
layout(location = 0) in vec3 aV; layout(location = 3) in vec4 iA; uniform mat4 uVP; out vec3 vW, vN; out float vB; out float vK;
void main() {
  float t = cam.w * (.55 + iA.w * 1.1) + iA.w * 9., f = fract(t);
  vec2 j = h22(vec2(floor(t), iA.w * 991.)), p = iA.xy + (j - .5) * .04;
  if (iA.w > .4) p = tor.xz + mod(fract(iA.xy * 7.3) * .44 + j * .03 - tor.xz, .44) - .22;
  vec2 u = uvOf(p); vec4 st = textureLod(s0, u, 0.);
  float a = smoothstep(1.02, 1.5, st.z) * smoothstep(.003, .009, st.y);
  float r = (.0022 + .0085 * iA.z * iA.z * iA.z) * a * smoothstep(0., .55, f) * (1. + .25 * smoothstep(.8, 1., f)) * step(f, .985);
  vW = vec3(p.x, textureLod(sH, u, 0.).w - r * .25, p.y) + aV * r; vN = aV; vB = st.w / max(st.y, 1e-4); vK = smoothstep(.8, .985, f);
  if (r < .0003) ${NODRAW}; else gl_Position = uVP * vec4(vW, 1.);
}`, HEAD + LIGHT + `
in vec3 vW, vN; in float vB, vK; out vec4 o;
void main() {
  vec3 n = normalize(vN), v = normalize(uEye - vW); float nv = abs(dot(n, v)), F = schlick(nv, .05), rim = pow(1. - nv, 2.2);
  vec3 r = reflect(-v, n), T = exp(-sigmaOf(vB) * .004 / max(.18, nv));
  vec3 c = env(r, .03) * F * 1.3 + flameAlong(vW, r, .05) * (.15 + F) + T * rim * (ambient(n) + keyCol.rgb * .35 + torchAt(vW, n) * .6);
  o = vec4(c, clamp(rim * .75 + F, 0., 1.) * mix(1., .3, vK));
}`];

SH.dust = [HEAD + `
layout(location = 0) in vec2 aC; layout(location = 3) in vec4 iA; layout(location = 4) in vec4 iB; // xyz size | rgb alpha (negative = glowing)
uniform mat4 uVP; uniform vec3 uRx, uRy; out vec2 vC; out vec4 vP; out vec3 vW;
void main() { vC = aC; vP = iB; vW = iA.xyz + (normalize(uRx) * aC.x + normalize(uRy) * aC.y) * iA.w; gl_Position = uVP * vec4(vW, 1.); }`, HEAD + `
in vec2 vC; in vec4 vP; in vec3 vW; out vec4 o;
void main() {
  float d = length(vC);
  if (vP.a < 0.) { o = vec4(vP.rgb * (1. - smoothstep(.2, 1., d)) * -vP.a, 0.); return; }
  float n = vn(vC * 1.7 + vW.xz * 9. + cam.w * .3) * .6 + vn(vC * 4. - cam.w * .5) * .4, a = (1. - smoothstep(.1, 1., d + (n - .5) * .7)) * vP.a;
  o = vec4(vP.rgb * a * mix(1., .3, misc.x), a);
}`];

SH.chip = [HEAD + ROT + `
layout(location = 0) in vec3 aV; layout(location = 1) in vec3 aN; layout(location = 3) in vec4 iA; layout(location = 4) in vec4 iQ; layout(location = 5) in vec4 iB;
uniform mat4 uVP; out vec3 vW, vN; flat out vec4 vB;
void main() {
  vec3 l = aV * vec3(1., iB.z, iB.w); if (iB.x > .01) l.xz *= .35 + .65 * (aV.x * .5 + .5);
  vW = iA.xyz + rot(iQ, l * iA.w * .5); vN = rot(iQ, aN); vB = iB; if (iA.w <= 0.) ${NODRAW}; else gl_Position = uVP * vec4(vW, 1.);
}`, HEAD + LIGHT + `
in vec3 vW, vN; flat in vec4 vB; out vec4 o;
void main() {
  vec3 n = normalize(vN), v = normalize(uEye - vW);
  if (vB.x < .01) { o = vec4(shade(vec3(.93, .92, .9), vW, n, .05, .05, 1.), 1.); return; }
  vec3 T = exp(-sigmaOf(vB.x) * (.006 + .010 * vB.y));
  vec3 c = T * (env(normalize(-v - n * .4), .2) + ambient(n) * .5 + keyCol.rgb * .35 + torchAt(vW, n) + lampsAt(vW));
  o = vec4(mix(c, env(reflect(-v, n), .02), schlick(dot(n, v), .05)), 1.);
}`];

// ---------------- the flame ----------------
SH.flame = [HEAD + `
layout(location = 0) in vec2 aC; uniform mat4 uVP; uniform vec3 uRx, uRy; out vec3 vW;
void main() { vW = mix(tor.xyz, tip.xyz, .45) + (normalize(uRx) * aC.x + normalize(uRy) * aC.y) * .50; gl_Position = uVP * vec4(vW, 1.); }`, HEAD + `
in vec3 vW; out vec4 o; uniform float uPilot;
void main() {
  vec3 rd = normalize(vW - uEye), oc = uEye - mix(tor.xyz, tip.xyz, .45); float b = dot(oc, rd), h = b * b - dot(oc, oc) + .46 * .46; if (h < 0.) discard;
  h = sqrt(h); float t0 = max(0., -b - h), t1 = -b + h;
  if (rd.y < 0.) t1 = min(t1, (tor.y - .004 - uEye.y) / rd.y);
  if (t1 <= t0) discard;
  float st = (t1 - t0) / 26., t = t0 + st * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + cam.w * 7.);
  vec3 ax = tor.xyz - tip.xyz, e = vec3(0); float len = length(ax), T = cam.w, pw = tor.w, pl = max(uPilot, pw); ax /= len;
  for (int i = 0; i < 26; i++, t += st) {
    vec3 p = uEye + rd * t, q = (p - tip.xyz) / 1.4; float s = dot(q, ax), rad = length(q - ax * s), sn = s * 1.4 / len; // the flame was drawn for a torch 1.4 times smaller
    if (s > -.01) {
      float k = s / mix(.055, .17, pw), rc = .021 * (1. - k) * (1. + .06 * sin(T * 90. + s * 300.));
      if (k < 1.) { float x = rad / max(rc, .0005), y = abs(x - .82) * 3.2; e += pl * (vec3(.30, .62, 1.) * exp(-y * y) * 95. * (1. - k * .3) + vec3(.10, .30, 1.) * (1. - smoothstep(0., 1., x)) * 30.); }
      float wob = vn3(vec3(p.xz * 26., s * 18. - T * 11.)), ro = .020 + .052 * sn * pw + .012 * wob;
      e += mix(vec3(.10, .22, 1.), vec3(.45, .30, .95), clamp(sn, 0., 1.)) * (1. - smoothstep(ro * .15, ro, rad)) * (1. - smoothstep(.55, 1.12, sn)) * pw * (.4 + 1.1 * wob) * 13.;
    }
    float y = (p.y - tor.y) / 1.4; vec2 dv = (p.xz - tor.xz) / 1.4; float rr = length(dv);
    if (pw > .01 && rr < .30) {
      float a = atan(dv.y, dv.x), nn = vn3(vec3(a * 3.5, rr * 24. - T * 9., y * 40.)) * .6 + vn3(vec3(a * 9., rr * 50. - T * 15., y * 60. - T * 3.)) * .4;
      float d = exp(-max(0., y) / (.012 + .055 * nn * nn * smoothstep(0., .10, rr))) * (1. - smoothstep(.02, .21, rr + .10 * (1. - nn))) * smoothstep(.18, .75, nn) * pw;
      e += mix(vec3(.13, .30, 1.) * 14., vec3(1., .33, .05) * 44., smoothstep(.03, .13, rr + .06 * nn)) * d;
    }
  }
  o = vec4(e * st, 0.);
}`];

// ---------------- lens ----------------
// Half resolution colour with a signed blur radius in alpha. Radius is in half-res pixels, negative in front of focus.
SH.coc = [FSQ, PLAIN + `uniform sampler2D sA, sB; uniform vec4 uLens; // near, far, focus, aperture
void main() {
  float z = texture(sB, uv).r * 2. - 1., d = 2. * uLens.x * uLens.y / (uLens.y + uLens.x - z * (uLens.y - uLens.x));
  o = vec4(min(texture(sA, uv).rgb, 24.), clamp(uLens.w * (d - uLens.z) / d, -13., 13.));
}`];
SH.bokeh = [FSQ, PLAIN + `uniform sampler2D sA;
void main() {
  vec2 px = 1. / vec2(textureSize(sA, 0)); vec4 c0 = texture(sA, uv); float cs = abs(c0.a), n = 1., r = 1.1, wide = cs; vec3 c = c0.rgb;
  float a = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  for (int i = 0; i < 40; i++) {
    vec4 s = textureLod(sA, uv + vec2(cos(a), sin(a)) * px * r, 0.); float z = abs(s.a);
    if (s.a > c0.a) z = min(z, cs * 2.);
    float m = smoothstep(r - .6, r + .6, z); c += mix(c / n, s.rgb, m); n += 1.; wide = max(wide, m * z * step(s.a, c0.a));
    r += 2.05 / r; a += 2.39996; if (r > 13.) break;
  }
  o = vec4(c / n, wide);
}`];
// Nine-tap tent that hides the sample pattern inside large blur discs and leaves sharp areas alone.
SH.fill = [FSQ, PLAIN + `uniform sampler2D sA;
void main() {
  vec2 p = 1. / vec2(textureSize(sA, 0)); vec4 c = texture(sA, uv); float k = clamp(c.a * .55, 0., 1.4); vec4 s = c * 4.;
  for (int i = 0; i < 4; i++) { vec2 d = vec2(i == 0 ? 1. : i == 1 ? -1. : 0., i == 2 ? 1. : i == 3 ? -1. : 0.); s += texture(sA, uv + d * p * k) * 2. + texture(sA, uv + vec2(d.x - d.y, d.x + d.y) * p * k); }
  o = vec4(s.rgb / 16., c.a);
}`];
SH.down = [FSQ, PLAIN + `uniform sampler2D sA; uniform float uFirst;
void main() { vec2 p = .75 / vec2(textureSize(sA, 0)); vec3 c = vec3(0);
  for (int i = 0; i < 4; i++) { vec3 s = texture(sA, uv + p * vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.)).rgb; if (uFirst > .5) { float l = max(s.r, max(s.g, s.b)); s *= max(0., l - 2.1) / (l + .6) / (1. + l * .04); } c += s; }
  o = vec4(c * .25, 1.); }`];
SH.up = [FSQ, PLAIN + `uniform sampler2D sA; uniform float uK;
void main() { vec2 p = 1. / vec2(textureSize(sA, 0)); vec3 c = texture(sA, uv).rgb * 4.;
  c += (texture(sA, uv + vec2(p.x, 0)).rgb + texture(sA, uv - vec2(p.x, 0)).rgb + texture(sA, uv + vec2(0, p.y)).rgb + texture(sA, uv - vec2(0, p.y)).rgb) * 2.;
  c += texture(sA, uv + p).rgb + texture(sA, uv - p).rgb + texture(sA, uv + vec2(p.x, -p.y)).rgb + texture(sA, uv + vec2(-p.x, p.y)).rgb;
  o = vec4(c / 16. * uK, 1.); }`];
SH.final = [FSQ, PLAIN + `uniform sampler2D sA, sB, sC; uniform vec4 uG; uniform vec2 uShake; // time, exposure, fade, unused
vec3 aces(vec3 v) {
  v = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * v;
  v = (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .432951) + .238081);
  return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * v, 0., 1.);
}
void main() {
  vec2 q = uv + uShake, ce = q - .5; vec4 b = texture(sB, q);
  vec3 c = mix(texture(sA, q).rgb, b.rgb, smoothstep(.5, 1.9, b.a)) + texture(sC, q).rgb * .55;
  c = pow(aces(c * uG.y * (1. - dot(ce, ce) * .85)), vec3(1. / 2.2));
  c = mix(c, c * c * (3. - 2. * c), .16);
  c += (fract(sin(dot(gl_FragCoord.xy + fract(uG.x) * 91., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .022 * (1. - c * .6);
  o = vec4(c * uG.z, 1.);
}`];
