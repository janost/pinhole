// GLSL. Paper is lit by one hard sun with a soft-edged shadow, a coloured sky, light bounced off neighbouring sheets
// (gathered in screen space from the last frame), a few small lamps, and by light coming through it from behind.
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
`;

const PANEL = `
uniform sampler2D uPanels; uniform int uBase; uniform vec4 uSim;
void panel(int i, vec3 q, vec3 n, out vec3 P, out vec3 N, out float glow){
  i += uBase; ivec2 t = ivec2((i & 255) * 4, i >> 8);
  vec4 a = texelFetch(uPanels, t, 0), b = texelFetch(uPanels, t + ivec2(1,0), 0), c = texelFetch(uPanels, t + ivec2(2,0), 0), d = texelFetch(uPanels, t + ivec2(3,0), 0);
  vec3 O = vec3(a.w, b.w, c.w); float k = d.x; glow = d.y; q.z *= d.z;
  vec3 V = b.xyz, M = c.xyz; float y = q.y, h = 0.;
  if (abs(k) > 1e-5) { float s = sin(k * q.y), o = cos(k * q.y); y = s / k; h = (1. - o) / k; V = b.xyz * o + c.xyz * s; M = c.xyz * o - b.xyz * s; }
  P = (O + a.xyz * q.x + b.xyz * y + c.xyz * h + M * q.z) * uSim.w + uSim.xyz;
  // Sheared sides of boxes are not orthogonal, so the edge normals come from cross products.
  N = normalize(cross(V, M) * n.x + cross(M, a.xyz) * n.y + M * n.z);
}`;

const COMB = `
uniform vec3 uO, uD, uE, uF; uniform float uPsi, uLen, uLeaves, uCells, uProf[33]; uniform vec4 uSim;
layout(location=0) in vec2 aGrid;
float prof(float t){ float x = clamp(t, 0., 1.) * 32.; int i = min(int(x), 31); return mix(uProf[i], uProf[i + 1], x - float(i)); }
vec3 comb(out vec3 vC, out float phi){
  float t = aGrid.x, s = aGrid.y, k = float(gl_InstanceID);
  // Neighbours are glued along alternate lines, so each leaf swings towards one and then the other.
  float w = cos((t * uCells + mod(k, 2.)) * 3.14159265);
  w = sign(w) * pow(abs(w), .7);
  phi = -uPsi + 2. * uPsi * (k + .5 + .49 * w * smoothstep(.0, .25, s)) / uLeaves;
  float r = prof(t) * s; vC = vec3(t, s, w);
  return (uO + uD * ((t - .5) * uLen) + (uE * cos(phi) + uF * sin(phi)) * r) * uSim.w + uSim.xyz;
}`;

export const paperVS = HEAD + PANEL + `
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUV; layout(location=2) in vec4 aNor; layout(location=3) in uvec4 aId;
uniform mat4 uVP; invariant gl_Position;
out vec3 vP, vN; out vec2 vUV; out float vEdge, vGlow, vTint; flat out int vMat;
void main(){ panel(int(aId.x), aPos, aNor.xyz, vP, vN, vGlow); vUV = aUV; vEdge = aNor.w; vTint = float(aId.z) / 128. - 1.; vMat = int(aId.y); gl_Position = uVP * vec4(vP, 1.); }`;
export const combVS = HEAD + COMB + `
uniform mat4 uVP; invariant gl_Position; out vec3 vP, vC; out float vPhi;
void main(){ vP = comb(vC, vPhi); gl_Position = uVP * vec4(vP, 1.); }`;
export const depthFS = HEAD + `void main(){}`;
export const normalFS = HEAD + `in vec3 vP, vN; out vec4 o; void main(){ o = vec4(normalize(vN) * .5 + .5, 1.); }`;
export const combNormalFS = HEAD + `in vec3 vP, vC; in float vPhi; uniform vec3 uEye; out vec4 o; void main(){ vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(n, uEye - vP) < 0.) n = -n; o = vec4(n * .5 + .5, 1.); }`;
export const floorVS = HEAD + `layout(location=0) in vec2 aPos; uniform mat4 uVP; uniform vec4 uSim; out vec3 vP, vN; void main(){ vP = vec3(aPos.x, 0., aPos.y) * uSim.w + uSim.xyz; vN = vec3(0,1,0); gl_Position = uVP * vec4(vP, 1.); }`;

const LIGHT = `
uniform vec3 uEye, uSun, uSunC, uSky, uGnd, uBack; uniform float uTime, uNight, uUnit;
uniform mat4 uLVP; uniform sampler2DShadow uShadow; uniform sampler2D uShadowD; uniform float uSoft, uTexel;
uniform sampler2D uAO, uDepth, uFibre; uniform vec2 uRes, uNF;
uniform vec3 uMid0; uniform vec4 uLP[8]; uniform vec3 uLC[8]; uniform int uLN;
const float PI = 3.14159265;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float shadow(vec3 P){
  vec4 q = uLVP * vec4(P, 1.); vec3 s = q.xyz * .5 + .5;
  if (any(lessThan(s.xy, vec2(.002))) || any(greaterThan(s.xy, vec2(.998))) || s.z > 1.) return 1.;
  float a = ign(gl_FragCoord.xy) * 6.2831853, blk = 0., cnt = 0.;
  for (int i = 0; i < 8; i++) { float r = sqrt((float(i) + .5) / 8.) * uSoft * 14., t = a + float(i) * 2.399963; float d = texture(uShadowD, s.xy + vec2(cos(t), sin(t)) * r * uTexel).r; if (d < s.z - .0004) { blk += d; cnt++; } }
  if (cnt < .5) return 1.; if (cnt > 7.5) return 0.;
  float w = clamp((s.z - blk / cnt) * uSoft * 420., .9, 16.), l = 0.;
  for (int i = 0; i < 14; i++) { float r = sqrt((float(i) + .5) / 14.) * w, t = a + float(i) * 2.399963; l += texture(uShadow, vec3(s.xy + vec2(cos(t), sin(t)) * r * uTexel, s.z - .00025)); }
  return l / 14.;
}
float lin(float d){ return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
// Half-size occlusion (a) and bounce (rgb), picked from the neighbours that lie at this depth.
vec4 around(){
  vec2 uv = gl_FragCoord.xy / uRes, px = 2. / uRes; float z = lin(gl_FragCoord.z); vec4 s = vec4(0); float w = 0.;
  for (int i = 0; i < 4; i++) { vec2 o = uv + (vec2(i & 1, i >> 1) - .5) * px * .9; float d = abs(lin(texture(uDepth, o).r) - z), k = 1. / (.002 * z + d); s += texture(uAO, o) * k; w += k; }
  return s / w;
}
struct Stock { vec3 a; float trans, foil; };
vec3 studio(vec3 r){ // strip lights, for foil to reflect
  float a = r.x * 2.6 + r.y * 3.4 + r.z * 1.1, k = smoothstep(.55, 1., sin(a * 2.3 + .6)) + .55 * smoothstep(.2, 1., sin(a * 1.1 - 1.4));
  return vec3(2.1, 1.95, 1.7) * k + mix(uGnd, uSky, r.y * .5 + .5) * .6 + .26;
}
vec3 lit(vec3 P, vec3 N, Stock m){
  vec4 ar = around(); float nl = dot(N, uSun), s = shadow(P + N * .045 * uUnit * sign(nl) + uSun * .03 * uUnit);
  float ao = ar.a, tr = m.trans;
  vec3 V = normalize(uEye - P);
  vec3 dif = uSunC * s * (max(nl, 0.) * (1. - .45 * tr) + tr * .75 * max(-nl, 0.) * (.25 + .75 * m.a) + tr * .12);
  dif += mix(uGnd, uSky, N.y * .5 + .5) * ao * (.55 + .45 * ao);
  dif += ar.rgb;
  for (int i = 0; i < uLN; i++) { vec3 d = uLP[i].xyz - P; float r2 = dot(d, d) / (uLP[i].w * uLP[i].w), c = dot(N, d) * inversesqrt(dot(d, d)); dif += uLC[i] * (max(c, 0.) * (1. - .4 * tr) + tr * max(-c, 0.) * m.a + .1) * ao / (.2 + r2) * exp(-r2 * .35); }
  vec3 c = m.a * dif;
  if (m.foil > 0.) { vec3 H = normalize(uSun + V), R = reflect(-V, N); vec3 g = studio(normalize(R + (P - uMid0) / uUnit * .055)) * (.35 + .65 * ao) + uSunC * s * pow(max(dot(N, H), 0.), 60.) * 3.;
    for (int i = 0; i < uLN; i++) { vec3 d = uLP[i].xyz - P; float l = length(d); g += uLC[i] * pow(max(dot(R, d / l), 0.), 6.) * .35 * exp(-l * l / (uLP[i].w * uLP[i].w) * .2); }
    c = mix(c, m.a * g, m.foil); }
  else { float f = pow(1. - max(dot(N, V), 0.), 4.); c += (uSky * ao + uSunC * s * max(nl, 0.)) * f * .05; }
  return c;
}`;

export const paperFS = HEAD + LIGHT + `
in vec3 vP, vN; in vec2 vUV; in float vEdge, vGlow, vTint; flat in int vMat;
uniform sampler2D uStock; out vec4 o;
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float line(float x, float w){ float f = fwidth(x) + 1e-5; x = abs(fract(x) - .5); return mix(clamp((w * .5 - x) / f + .5, 0., 1.), w, smoothstep(.3, .9, f)); }
float disc(float d, float r){ float f = fwidth(d) + 1e-5; return clamp((r - d) / f + .5, 0., 1.); }
float print(int p, vec2 u, out float lamp){
  lamp = 0.; vec2 c, f;
  if (p == 1) return line(u.x, .5);
  if (p == 2) { u.x += .5 * floor(u.y); f = fract(u) - .5; return disc(length(f), .24); }
  if (p == 3) { float k = 0.; for (int i = 0; i < 3; i++) { vec2 q = u; q.y *= 2.; float row = floor(q.y) - float(i) + 1.; vec2 g = vec2(fract(q.x + .5 * mod(row, 2.)) - .5, q.y - row); float d = length(g * vec2(2., 1.)); if (d < 1.) { k = line(d * 2.5 + .25, .34); break; } } return k; }
  if (p == 4) return line(u.x + .06 * sin(u.y * 2.3), .3);
  if (p == 5) { float r = floor(u.y); return 1. - (1. - line(u.y + .5, .12)) * (1. - line(u.x * .5 + .5 * mod(r, 2.) + .5, .07)); }
  if (p == 6) { c = floor(u); f = abs(fract(u) - .5); vec2 w = fwidth(u) + 1e-5; float in_ = clamp((.3 - f.x) / w.x + .5, 0., 1.) * clamp((.33 - f.y) / w.y + .5, 0., 1.); float r = h1(c + floor(float(vMat) * 7.)); float on = step(.42, h1(c + 7. + floor(uTime * .07 + r * 9.))); lamp = in_ * on * (.5 + .8 * r); return in_; }
  if (p == 7) { float g = u.x * 2. + .7 * sin(u.y * .35 + sin(u.x * 1.3)) + .15 * sin(u.y * 2.); return line(g, .22) * .8; }
  if (p == 8) return line(u.y + abs(fract(u.x) - .5), .45);
  if (p == 9) return max(disc(abs(u.x), .035), line(u.y * 3. - abs(u.x) * 2.2, .2));
  if (p == 10) { float k = 0.; c = floor(u); for (int i = 0; i < 4; i++) { vec2 g = c + vec2(i & 1, i >> 1) - .5 + step(.5, fract(u)) - .5; vec2 q = u - g - vec2(h1(g), h1(g + 9.)) * .8; float a = h1(g + 3.) * 6.28; q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q; k = max(k, disc(max(abs(q.x) * 1.8, abs(q.y)), .12 + .12 * h1(g + 5.))); } return k; }
  if (p == 11) return max(line(u.x, .1), line(u.y, .1));
  if (p == 12) { c = floor(u); f = fract(u) - .5 - (vec2(h1(c), h1(c + 4.)) - .5) * .5; float a = atan(f.y, f.x) * 2.5, r = .06 + .14 * h1(c + 2.); return disc(length(f) * (1. + .5 * cos(a * 2.)), r); }
  if (p == 13) return line(length(u), .45);
  if (p == 14) { return .5 * line(u.x, .5) + .5 * line(u.y, .5); }
  if (p == 15) { u.y *= 1.6; float row = floor(u.y); f = vec2(fract(u.x + .5 * mod(row, 2.)) - .5, fract(u.y)); return disc(abs(length(f * vec2(1.7, 1.)) - .84), .07); }
  return 0.;
}
void main(){
  ivec2 t = ivec2((vMat & 63) * 4, vMat >> 6);
  vec4 a = texelFetch(uStock, t, 0), b = texelFetch(uStock, t + ivec2(1,0), 0), c = texelFetch(uStock, t + ivec2(2,0), 0), d = texelFetch(uStock, t + ivec2(3,0), 0);
  vec3 col = a.rgb, N = normalize(vN); float lamp = 0.;
  if (int(a.w) > 0) { float s = sin(c.w), k = cos(c.w), g = print(int(a.w), mat2(k, s, -s, k) * vUV / b.w, lamp); g *= 1. - vEdge; col = mix(col, b.rgb, g); }
  col *= 1. + .16 * vTint;
  // Fibres: a little relief, a little colour, and a pale core where the card was cut.
  vec4 fa = texture(uFibre, vUV * .16 + vTint * 3.), fb = texture(uFibre, vUV * .55 + .37);
  col *= 1. + (fa.b - .5) * .16 + (fb.b - .5) * .10;
  vec3 up = abs(N.y) > .9 ? vec3(1,0,0) : vec3(0,1,0), T = normalize(cross(up, N)), B = cross(N, T);
  vec2 g = (fa.rg - .5) * .5 + (fb.rg - .5) * .55;
  N = normalize(N + (T * g.x + B * g.y) * (d.x > 0. ? .35 : .55));
  col = mix(col, mix(col, vec3(1), .55) , vEdge * (1. - d.x));
  Stock m; m.a = clamp(col, 0., 1.); m.trans = d.z; m.foil = d.x;
  vec3 L = lit(vP, N, m);
  L += (d.y * a.rgb + lamp * b.rgb * d.w * mix(.15, 1., uNight)) * vGlow;
  o = vec4(L, 1.);
}`;

export const combFS = HEAD + LIGHT + `
in vec3 vP, vC; in float vPhi; uniform vec3 uA, uB; uniform float uTrans, uGlow, uSpin, uCells; uniform int uMode; uniform sampler2D uLand; out vec4 o;
void main(){
  vec3 N = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(N, uEye - vP) < 0.) N = -N;
  vec3 col = uA; float t = vC.x, lam = vPhi + uSpin;
  if (uMode == 1) { float land = texture(uLand, vec2(lam / 6.2831853 + .5, acos(clamp(2. * t - 1., -1., 1.)) / PI)).r; float lat = abs(2. * t - 1.); col = mix(uA, mix(uB, uB * vec3(1.7, 1.35, .55), smoothstep(.62, .2, lat) * smoothstep(.3, .7, .5 + .5 * sin(lam * 3. + t * 9.))), smoothstep(.42, .5, land)); col = mix(col, vec3(.93), smoothstep(.925, .935, lat + .015 * sin(lam * 5.))); }
  else if (uMode == 2) col = mix(uA, uB, step(.5, fract(lam / 6.2831853 * 8.)));
  else if (uMode == 3) { vec2 g = vec2(lam * 1.6, t * 7.); vec2 c = floor(g), f = fract(g) - .5; float r = fract(sin(dot(c, vec2(12.9, 78.2))) * 43758.5); col = mix(uA, uB, step(length(f), .16 + .2 * r) * step(.35, r)); }
  else if (uMode == 4) col = mix(uB, uA, smoothstep(0., .85, t));
  else if (uMode == 5) col = mix(uA, uB, step(.5, fract(t * 7.)));
  else if (uMode == 6) { vec2 g = vec2(lam * 2.2 + .5 * mod(floor(t * 6.), 2.), t * 6.); vec2 f = abs(fract(g) - .5); col = mix(uB, uA, smoothstep(.36, .4, max(f.x + f.y * .5, f.y))); }
  Stock m; m.a = col; m.trans = uTrans; m.foil = 0.;
  float deep = smoothstep(.45, 1., vC.y);
  vec3 L = lit(vP, N, m) * mix(.42, 1.08, deep);
  L += col * col * uSunC * .10 * deep + uGlow * mix(uB, col, .3) * mix(2.2, .75, deep);
  o = vec4(L, 1.);
}`;

export const floorFS = HEAD + LIGHT + `
in vec3 vP, vN; out vec4 o; uniform vec3 uMid, uBg; uniform float uPool;
void main(){
  Stock m; m.a = uBack; m.trans = 0.; m.foil = 0.;
  vec4 fa = texture(uFibre, vP.xz * .05 / uUnit); float r = length((vP - uMid).xz * vec2(1., 1.)) / uUnit;
  vec3 c = lit(vP, normalize(vN + vec3(fa.r - .5, 0., fa.g - .5) * .15), m);
  o = vec4(mix(c * mix(1., 1. / (1. + r * r * .0009), uPool), uBg, smoothstep(26., 90., r)), 1.);
}`;

export const quadVS = HEAD + `out vec2 uv; void main(){ uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(uv * 2. - 1., 0., 1.); }`;

// Occlusion and one bounce of coloured light, half size.
export const aoFS = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uDepth, uNormal, uPrev; uniform mat4 uIVP, uPVP; uniform vec2 uNF, uRes; uniform vec3 uEye; uniform float uRad, uProj, uBounce;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec3 pos(vec2 u, float d){ vec4 q = uIVP * vec4(vec3(u, d) * 2. - 1., 1.); return q.xyz / q.w; }
void main(){
  float d = texture(uDepth, uv).r; if (d >= 1.) { o = vec4(0, 0, 0, 1); return; }
  vec3 P = pos(uv, d), N = normalize(texture(uNormal, uv).xyz * 2. - 1.); float dist = length(uEye - P);
  P += N * .002 * dist;
  float rs = min(uRad * uProj / dist, .22), rot = ign(floor(gl_FragCoord.xy)) * 6.2831853, occ = 0.; vec3 gi = vec3(0);
  const int S = 18;
  for (int i = 0; i < S; i++) {
    float a = (float(i) + fract(rot * 3.7)) / float(S), t = rot + float(i) * 2.399963; vec2 q = uv + vec2(cos(t) * uRes.y / uRes.x, sin(t)) * rs * a * a;
    if (any(lessThan(q, vec2(0))) || any(greaterThan(q, vec2(1)))) continue;
    float dq = texture(uDepth, q).r; if (dq >= 1.) continue;
    vec3 Q = pos(q, dq), v = Q - P; float l2 = dot(v, v), l = sqrt(l2) + 1e-4, c = max(dot(N, v) / l - .06, 0.), f = 1. / (1. + l2 / (uRad * uRad * .16));
    occ += c * f;
    vec3 NQ = texture(uNormal, q).xyz * 2. - 1.; float e = max(dot(NQ, -v) / l, 0.) * .85 + .15;
    vec4 pq = uPVP * vec4(Q, 1.); vec2 pu = pq.xy / pq.w * .5 + .5;
    gi += min(textureLod(uPrev, pu, 1.).rgb, vec3(4.)) * c * e / (1. + l2 / (uRad * uRad * .3));
  }
  o = vec4(gi / float(S) * uBounce, pow(clamp(1. - occ / float(S) * 2.3, 0., 1.), 1.25));
}`;
export const blurFS = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uTex, uDepth; uniform vec2 uDir, uNF;
float lin(float d){ return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
void main(){ float z = lin(texture(uDepth, uv).r), w = 1.; vec4 s = texture(uTex, uv);
  for (int i = -4; i <= 4; i++) { if (i == 0) continue; vec2 q = uv + uDir * float(i); float k = exp(-abs(lin(texture(uDepth, q).r) - z) / (.006 * z)) * exp(-float(i * i) / 12.); s += texture(uTex, q) * k; w += k; }
  o = s / w; }`;
export const downFS = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uCut;
void main(){ vec3 c = vec3(0); for (int i = 0; i < 4; i++) c += min(texture(uTex, uv + (vec2(i & 1, i >> 1) - .5) * uPx).rgb, vec3(12.)); c *= .25; float l = max(c.r, max(c.g, c.b)); o = vec4(c * (uCut > 0. ? smoothstep(uCut, uCut * 2.2, l) : 1.), 1.); }`;
export const upFS = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uK;
void main(){ vec3 c = vec3(0); for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) c += texture(uTex, uv + vec2(x, y) * uPx).rgb * float((2 - abs(x)) * (2 - abs(y))); o = vec4(c / 16. * uK, 1.); }`;
export const postFS = HEAD + `
in vec2 uv; out vec4 o; uniform sampler2D uTex, uDepth, uBloom; uniform vec2 uNF, uRes; uniform float uFocus, uLens, uExp, uTime, uVig;
float lin(float d){ return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
float coc(float z){ return clamp(abs(1. / uFocus - 1. / z) * uFocus * uLens, 0., 1.); }
void main(){
  vec3 c = texture(uTex, uv).rgb; float z = lin(texture(uDepth, uv).r), R = uRes.y * .009, me = coc(z);
  // Shallow focus, as if the book were photographed from close by.
  float mx = me; for (int i = 0; i < 6; i++) { float t = float(i) * 1.0472; float q = lin(texture(uDepth, uv + vec2(cos(t), sin(t)) * R * .7 / uRes).r); if (q < z) mx = max(mx, coc(q)); }
  if (mx * R > .7) { float w = 1.; for (int i = 1; i < 40; i++) { float t = float(i) * 2.399963, r = sqrt(float(i) / 40.); vec2 q = uv + vec2(cos(t), sin(t)) * r * R * mx / uRes; float zq = lin(texture(uDepth, q).r), k = zq > z ? me : coc(zq); k = smoothstep(r * mx - .12, r * mx + .12, k); c += texture(uTex, q).rgb * k; w += k; } c /= w; }
  c += texture(uBloom, uv).rgb * .13;
  c *= uExp; vec2 v = uv - .5; c *= 1. - uVig * smoothstep(.12, .75, dot(v, v) * 1.6);
  // Soft shoulder, with very bright colour allowed to bleach a little.
  float m = max(c.r, max(c.g, c.b)); c = mix(c, vec3(m), smoothstep(1., 9., m) * .55);
  c = 1. - exp(-c * (1. + .35 * c)); c = clamp(c, 0., 1.);
  c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));
  c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .014;
  o = vec4(c, 1.);
}`;
