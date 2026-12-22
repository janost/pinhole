// WebGL2. One forward HDR pass with MSAA, a sun shadow map, a second shadow map thrown forward by the lamp
// inside the building, light shafts, bloom.
(function () {
  'use strict';
  const { sin, cos, PI, max, min, sqrt, floor, exp, tan } = Math, TAU = PI * 2;

  // ---- matrices (column major) -----------------------------------------------------------------------------
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
  const persp = (f, a, n, z) => { const t = 1 / tan(f / 2); return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (z + n) / (n - z), -1, 0, 0, 2 * z * n / (n - z), 0]); };
  const ortho = (r, t, n, z) => new Float32Array([1 / r, 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, -2 / (z - n), 0, 0, 0, -(z + n) / (z - n), 1]);
  const view = (e, X, Y, Z) => new Float32Array([X[0], Y[0], Z[0], 0, X[1], Y[1], Z[1], 0, X[2], Y[2], Z[2], 0, -(X[0] * e[0] + X[1] * e[1] + X[2] * e[2]), -(Y[0] * e[0] + Y[1] * e[1] + Y[2] * e[2]), -(Z[0] * e[0] + Z[1] * e[1] + Z[2] * e[2]), 1]);
  const norm = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  // ---- terrain ---------------------------------------------------------------------------------------------
  const ss = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  const lump = (x, z) => sin(x * .11 + 1.3) * cos(z * .13 - .4) * .8 + sin(x * .23 - z * .19) * .35 + sin(x * .047 + z * .061 + 2) * 1.2;
  function ground(x, z) { const r = Math.hypot(x, z); return ss(15, 46, r) * lump(x, z) * .55 + ss(50, 190, r) * (17 + 5 * sin(x * .021) * cos(z * .017)); }

  // ---- shaders ---------------------------------------------------------------------------------------------
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
layout(std140) uniform Scene { mat4 uVP, uSVP, uLVP; vec4 uEye, uSun, uSunC, uZen, uHor, uAmb, uLamp, uLampC, uMisc, uCam; };
// uEye.w: how much floor there is | uSun.w: 1 in the true form
// uMisc: time, fog density, stars, snow on roofs | uCam: size of rest shingle, fly size, fear, inside
`;
  const LIGHT = `
uniform sampler2DShadow uSunMap, uLampMap; uniform sampler2D uNoise;
vec3 skyCol(vec3 d) {
  float h = max(d.y, 0.), s = max(dot(d, uSun.xyz), 0.);
  vec3 c = mix(uHor.rgb, uZen.rgb, 1. - exp(-h * 2.6));
  return c + uSunC.rgb * (pow(s, 7.) * .10 + pow(s, 60.) * .16) * uSunC.a;
}
float airGlow(vec3 ro, vec3 rd, float s) { // single scattering from the lamp along the ray, closed form
  vec3 q = ro - uLamp.xyz; float b = dot(rd, q), c = 1. / sqrt(max(dot(q, q) - b * b, .12));
  return c * (atan((s + b) * c) - atan(b * c));
}
vec3 fog(vec3 col, vec3 p) {
  vec3 v = p - uEye.xyz; float d = length(v); vec3 rd = v / d;
  float f = 1. - exp(-pow(d * uMisc.y, 1.35)); vec3 fd = normalize(vec3(rd.x, max(rd.y, .0) * .6 + .02, rd.z));
  col = mix(col, skyCol(fd), f); return uLampC.a > .001 ? col + uLampC.rgb * uLampC.a * airGlow(uEye.xyz, rd, d) : col;
}
float sunLit(vec3 p, float bias) {
  vec4 q = uSVP * vec4(p, 1.); vec3 s = q.xyz * .5 + .5; if (max(abs(q.x), abs(q.y)) > .98) return 1.;
  float a = 0.; s.z -= bias; const float r = 1.1 / 2048.;
  a += texture(uSunMap, s + vec3(-r, -.4 * r, 0)); a += texture(uSunMap, s + vec3(.4 * r, -r, 0)); a += texture(uSunMap, s + vec3(r, .4 * r, 0)); a += texture(uSunMap, s + vec3(-.4 * r, r, 0));
  return a * .25;
}
float lampLit(vec3 p) { if (uLampC.r < .36) return 0.;
  vec4 q = uLVP * vec4(p, 1.); if (q.w < .1) return 0.; vec3 s = q.xyz / q.w; vec2 e = smoothstep(vec2(1.), vec2(.8), abs(s.xy)); s = s * .5 + .5; s.z -= .0009;
  float a = 0.; const float r = 1.4 / 1024.;
  a += texture(uLampMap, s + vec3(-r, -.4 * r, 0)); a += texture(uLampMap, s + vec3(.4 * r, -r, 0)); a += texture(uLampMap, s + vec3(r, .4 * r, 0)); a += texture(uLampMap, s + vec3(-.4 * r, r, 0));
  return a * .25 * e.x * e.y;
}
float lampAtt(float d) { return 1. / (1. + .13 * d + (.013 + .042 * uCam.w) * d * d); }
`;
  // Shingle placement, shared by the colour pass and both shadow passes.
  const SHINGLE = `
layout(location=0) in vec3 aV; layout(location=1) in vec3 aN;
layout(location=2) in vec4 aPF; layout(location=3) in vec4 aVL; layout(location=4) in vec4 aQ; layout(location=5) in vec4 aU0; layout(location=6) in vec4 aU1;
mat3 rot(vec4 q) { vec3 a = q.xyz * 2.; float xx = q.x * a.x, yy = q.y * a.y, zz = q.z * a.z, xy = q.x * a.y, xz = q.x * a.z, yz = q.y * a.z, wx = q.w * a.x, wy = q.w * a.y, wz = q.w * a.z;
  return mat3(1. - yy - zz, xy + wz, xz - wy, xy - wz, 1. - xx - zz, yz + wx, xz + wy, yz - wx, 1. - xx - yy); }
void place(out vec3 wp, out vec3 wn, out float f) {
  f = aPF.w; float seed = aU1.z, T = uMisc.x;
  vec3 l = aV, n = aN; float a = aVL.w * 1.25 * (uSun.w > .5 && aU1.w > .5 ? -1. : 1.), c = cos(a), s = sin(a), r = l.y - 1.15; // hinged on its nail
  l.y = 1.15 + r * c + l.z * s * -1.; l.z = l.z * c - r * s; n.yz = vec2(n.y * c - n.z * s, n.z * c + n.y * s);
  mat3 M = rot(aQ);
  if (f > 0.) {
    float sp = length(aVL.xyz); vec3 fw = aVL.xyz / max(sp, .01); vec3 Y = -fw;
    vec3 up = abs(fw.y) > .95 ? vec3(1, 0, 0) : vec3(0, 1, 0); vec3 Z = normalize(up - Y * dot(up, Y)), X = cross(Y, Z);
    // rolls travel through the flock the way they do through starlings; the painted face comes round with them
    float w = sin(dot(aPF.xyz, vec3(.21, .13, -.17)) - T * 2.3 + seed * .9), w2 = sin(dot(aPF.xyz, vec3(-.09, .19, .12)) - T * 1.7 + 2.);
    float ro = 3.14159 * (1. - smoothstep(-.05, .55, w) - .8 * smoothstep(.45, .95, w2)) + (seed - .5) * 1.5 + sin(T * (3. + seed * 2.) + seed * 40.) * .35;
    float cr = cos(ro), sr = sin(ro); vec3 Z2 = Z * cr + X * sr, X2 = X * cr - Z * sr;
    float fl = sin(T * (17. + seed * 9.) + seed * 63.) * .55 * smoothstep(1., 6., sp), cf = cos(fl), sf = sin(fl);
    mat3 G = mat3(X2, Y * cf + Z2 * sf, Z2 * cf - Y * sf);
    vec3 yy = normalize(mix(M[1], G[1], f)), zz = mix(M[2], G[2], f); zz = normalize(zz - yy * dot(zz, yy)); M = mat3(cross(yy, zz), yy, zz);
  }
  wp = aPF.xyz + M * l * mix(uCam.x, uCam.y * (1. + .75 * smoothstep(18., 80., distance(aPF.xyz, uEye.xyz))), f); // far birds are drawn a little big, or the flock thins out
  wn = M * n;
}`;

  const SH = {
    shingle: [HEAD + SHINGLE + `
out vec3 vP, vN; out vec2 vL; out vec2 vUV; flat out vec3 vS;
void main() { vec3 p, n; float f; place(p, n, f); vP = p; vN = n; vL = aV.xy; vUV = aU0.xy + aU0.zw * aV.x + aU1.xy * aV.y; vS = vec3(aU1.z, f, aV.z < -.05 && aN.z < 0. ? 1. : 0.); gl_Position = uVP * vec4(p, 1.); }`,
      HEAD + LIGHT + `
in vec3 vP, vN; in vec2 vL; in vec2 vUV; flat in vec3 vS; out vec4 o; uniform sampler2D uPaint;
void main() {
  vec3 n = normalize(vN), V = normalize(uEye.xyz - vP); float seed = vS.x, f = vS.y;
  vec3 g = texture(uNoise, vec2(vL.x * .16 + seed * 7.3, vL.y * .022 + seed * 3.1)).rgb, g2 = texture(uNoise, vec2(vL.x * .5 + seed, vL.y * .06 + seed * 5.)).rgb;
  vec3 alb; float inner = vS.z, wood = g.r * .65 + g2.r * .5;
  float rim = smoothstep(.5, .40, abs(vL.x));
  if (inner > .5) {
    alb = texture(uPaint, vUV).rgb; alb *= (.80 + .34 * wood) * mix(.45, 1., rim) * (.93 + .14 * seed);
    alb = mix(alb, vec3(.24, .13, .07), smoothstep(.74, .86, g2.g) * .35);
  } else {
    alb = mix(vec3(.115, .098, .085), vec3(.33, .315, .30), seed * .75 + .25 * g.g); alb = mix(alb, vec3(.27, .17, .10), step(.93, fract(seed * 17.)) * .7);
    alb *= (.45 + .95 * wood) * mix(.35, 1., rim) * mix(1., .55, smoothstep(-.5, -.75, vL.y));
  }
  float ao = mix(inner > .5 ? mix(.62, 1., smoothstep(-.7, .5, vL.y)) : smoothstep(.62, -.25, vL.y) * .8 + .2, 1., f);
  // snow lies on the exposed half
  float up = smoothstep(.28, .62, n.y), cov = up * uMisc.w * (1. - f) * (1. - inner), sn = 0.;
  if (cov > 0.) { float h = texture(uNoise, vP.xz * .06 + vP.y * .03).g * .7 + g2.g * .5; sn = smoothstep(1.02 - cov * .95, 1.12 - cov * .95, h) * smoothstep(-.78, -.55, vL.y); alb = mix(alb, vec3(.82, .87, .93), sn); }
  float nl = dot(n, uSun.xyz), sh = nl > 0. ? sunLit(vP + n * .05, .0006) : 0.;
  vec3 L = uSunC.rgb * max(nl, 0.) * sh;
  L += uAmb.rgb * mix(uAmb.a, 1., n.y * .5 + .5) * ao; // snow below throws nearly as much light as the sky
  vec3 tl = uLamp.xyz - vP; float d = length(tl); tl /= d;
  L += uLampC.rgb * max(dot(n, tl) * .85 + .15, 0.) * lampAtt(d) * mix(ao, 1., .35) * (inner > .5 || f > .3 ? 1. : 0.);
  vec3 c = alb * L; vec3 H = normalize(V + tl); if (inner > .5) c += uLampC.rgb * pow(max(dot(n, H), 0.), 28.) * .05 * lampAtt(d);
  o = vec4(fog(c, vP), 1.);
}`],
    shingleZ: [HEAD + SHINGLE + `uniform mat4 uM; void main() { vec3 p, n; float f; place(p, n, f); gl_Position = uM * vec4(p, 1.); }`, `#version 300 es
precision mediump float; void main() {}`],
    ground: [HEAD + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; out vec3 vP, vN; void main() { vP = aP; vN = aN; gl_Position = uVP * vec4(aP, 1.); }`,
      HEAD + LIGHT + `
in vec3 vP, vN; out vec4 o;
void main() {
  vec3 V = uEye.xyz - vP; float d = length(V); V /= d;
  vec4 a = texture(uNoise, vP.xz * .013), b = texture(uNoise, vP.xz * .071 + .3), c = texture(uNoise, vP.xz * .37);
  const float e = .004; vec2 q = vP.xz * .013, q2 = vP.xz * .071 + .3; // drift relief
  vec2 gr = vec2(texture(uNoise, q + vec2(e, 0)).g - a.g, texture(uNoise, q + vec2(0, e)).g - a.g) * 2.4 + vec2(texture(uNoise, q2 + vec2(e, 0)).g - b.g, texture(uNoise, q2 + vec2(0, e)).g - b.g) * .9 * exp(-d * .02);
  vec3 n = normalize(vN + vec3(-gr.x, 0., -gr.y));
  vec3 alb = vec3(.86, .90, .95) * (.93 + .1 * b.g);
  float nl = max(dot(n, uSun.xyz), 0.), sh = sunLit(vP + vec3(0, .03, 0), .0005);
  vec3 L = uSunC.rgb * (nl * .95 + .05) * sh * 1.15 + uAmb.rgb * (.86 + .3 * n.y * a.g);
  vec3 tl = uLamp.xyz - vP; float ld = length(tl); tl /= ld; vec3 lamp = uLampC.rgb * max(dot(n, tl) + .12, 0.) * lampAtt(ld) * lampLit(vP + vec3(0, .05, 0)) * 2.2; L += lamp;
  vec3 col = alb * L;
  float gl = texture(uNoise, vP.xz * 1.9 + floor(V.xz * 14.) * .137).b; col += smoothstep(.965, 1., gl) * (uSunC.rgb * sh * 1.6 + lamp * 2.) * exp(-d * .06);
  o = vec4(fog(col, vP), 1.);
}`],
    tree: [HEAD + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aU; layout(location=3) in vec4 aI; layout(location=4) in vec4 aJ; out vec3 vP, vN; out vec3 vU; flat out float vT; uniform mat4 uM; uniform float uZ;
void main() { float c = cos(aJ.x), s = sin(aJ.x); vec3 p = aP; float sw = sin(uMisc.x * 1.1 + aI.x * .3 + p.y * .2) * .012 * p.y * (1. + aJ.z * 3.); p.x += sw * length(p.xz) * .25; p.y += sin(uMisc.x * 2.3 + aP.x * 2. + aI.z) * .03 * length(aP.xz);
  p *= aI.w; p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) + aI.xyz; vN = vec3(aN.x * c + aN.z * s, aN.y, -aN.x * s + aN.z * c); vP = p; vU = aU; vT = aJ.y; gl_Position = (uZ > .5 ? uM : uVP) * vec4(p, 1.); }`,
      HEAD + LIGHT + `
in vec3 vP, vN; in vec3 vU; flat in float vT; out vec4 o; uniform sampler2D uFrond; uniform float uZ;
void main() {
  vec4 t = vU.z > .5 ? vec4(.17, .12, .09, 1.) : texture(uFrond, vU.xy, uZ > .5 ? -2.5 : 0.); float a = t.a;
  if (uZ > .5) { if (a < .4) discard; o = vec4(1); return; }
  if (vU.z < .5) { float lod = max(0., log2(max(length(dFdx(vU.xy)), length(dFdy(vU.xy))) * 512.)); a *= 1. + lod * .22; a = clamp((a - .42) / max(fwidth(a), .02) + .5, 0., 1.); if (a < .02) discard; }
  vec3 n = normalize(vN); float top = gl_FrontFacing ? 1. : 0.; if (dot(n, uEye.xyz - vP) < 0. && vU.z > .5) n = -n;
  float ns = texture(uNoise, vP.xz * .11 + vP.y * .07).g * .6 + texture(uNoise, vU.xy * vec2(1.7, .8) + vT * 9.).g * .55, hub = smoothstep(.95, .15, vU.x);
  vec3 alb = t.rgb * mix(.75, 1.25, vT); float fine = texture(uNoise, vU.xy * vec2(3.1, 1.9) + vT * 5.).g; float sn = vU.z > .5 ? 0. : smoothstep(.62, .84, ns * .62 + fine * .26 + top * .30 * n.y + 1.1 * t.g) * smoothstep(.1, .5, n.y);
  alb = mix(alb, vec3(.80, .86, .93) * (.72 + .45 * fine), sn * .92);
  float nl = dot(n, uSun.xyz), wrap = max(nl * .6 + .4, 0.) * .8;
  vec3 L = uSunC.rgb * wrap * (.35 + .65 * hub * top + .3 * pow(max(dot(normalize(vP - uEye.xyz), uSun.xyz), 0.), 4.)) + uAmb.rgb * (.45 + .55 * n.y * top) * mix(.5, 1., vU.x);
  vec3 tl = uLamp.xyz - vP; float ld = length(tl); tl /= ld; L += uLampC.rgb * (.45 + .55 * abs(dot(n, tl))) * lampAtt(ld) * lampLit(vP) * 1.6;
  o = vec4(fog(alb * L, vP), a);
}`],
    stone: [HEAD + `layout(location=0) in vec3 aP; layout(location=1) in vec4 aI; layout(location=2) in vec4 aJ; out vec3 vP, vN; uniform mat4 uM; uniform float uZ;
float h(vec3 p) { return sin(p.x * 5.1 + aJ.w) * sin(p.y * 4.3 + aJ.w * 2.) * sin(p.z * 4.7 + aJ.w * 3.); }
void main() { vec3 n = normalize(aP); vec3 q = sign(aP) * pow(abs(n) + 1e-5, vec3(.5)) * .5; q += n * .07 * h(n); vec3 m = normalize(sign(n) * pow(abs(n), vec3(1.7)) + .25 * vec3(sin(n.y * 9. + aJ.w), 0., cos(n.x * 8. + aJ.w)));
  q *= aJ.xyz; m = normalize(m / aJ.xyz); float c = cos(aI.w), s = sin(aI.w); vP = vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c) + aI.xyz; vN = vec3(m.x * c + m.z * s, m.y, -m.x * s + m.z * c); gl_Position = (uZ > .5 ? uM : uVP) * vec4(vP, 1.); }`,
      HEAD + LIGHT + `in vec3 vP, vN; out vec4 o; uniform float uZ; void main() { if (uZ > .5) { o = vec4(1); return; } vec3 n = normalize(vN); vec4 t = texture(uNoise, vP.xz * .3 + vP.y * .21), t2 = texture(uNoise, vP.xy * .9 + vP.z * .4);
  vec3 alb = mix(vec3(.16, .155, .15), vec3(.36, .34, .32), t.g) * (.6 + .7 * t2.g); alb = mix(alb, vec3(.84, .88, .94), smoothstep(.35, .6, n.y + t.g * .4 - .2) * (1. - uEye.w * smoothstep(7.15, 6.9, max(abs(vP.x), abs(vP.z)))));
  vec3 L = uSunC.rgb * max(dot(n, uSun.xyz), 0.) * sunLit(vP + n * .06, .0006) + uAmb.rgb * mix(uAmb.a, 1., n.y * .5 + .5) * .9; vec3 tl = uLamp.xyz - vP; float d = length(tl); L += uLampC.rgb * max(dot(n, tl / d), 0.) * lampAtt(d);
  o = vec4(fog(alb * L, vP), 1.); }`],
    floor: [HEAD + `layout(location=0) in vec2 aP; out vec3 vP; void main() { vP = vec3(aP.x, .15, aP.y); gl_Position = uVP * vec4(vP, 1.); }`,
      HEAD + LIGHT + `in vec3 vP; out vec4 o; uniform sampler2D uPaint; uniform float uShow, uSpan;
void main() { float pl = floor(vP.x / .42), e = abs(fract(vP.x / .42) - .5); vec2 h = vec2(pl * .37, 0.); vec4 g = texture(uNoise, vec2(vP.x * .8, vP.z * .05) + h), g2 = texture(uNoise, vP.xz * .1);
  if (g2.g * .6 + g.b * .15 > uShow * 1.1) discard;
  vec3 alb = mix(vec3(.085, .05, .03), vec3(.21, .125, .07), g.r * .8 + fract(pl * .618) * .3) * mix(.25, 1., smoothstep(.5, .485, e)) * mix(.3, 1., smoothstep(0., .02, abs(fract(vP.z / 3.1 + fract(pl * .618)) - .5)));
  vec3 V = normalize(vP - uEye.xyz), R = reflect(V, normalize(vec3((g.r - .5) * .05, 1., (g.g - .5) * .05))); vec3 tl = uLamp.xyz - vP; float d = length(tl); tl /= d;
  vec3 c = alb * (uLampC.rgb * max(tl.y, 0.) * lampAtt(d) * 1.5 + uAmb.rgb * .3);
  float th = acos(clamp(R.y, -1., 1.)) * 57.2958 / uSpan * .5; vec2 uv = .5 + th * vec2(R.x, -R.z) / max(length(R.xz), 1e-4); float fr = .05 + .55 * pow(1. - max(R.y, 0.), 4.);
  c += textureLod(uPaint, uv, 4.5).rgb * uLampC.rgb * .16 * fr * (.4 + g.r) + uLampC.rgb * pow(max(dot(R, tl), 0.), 90.) * .5 * lampAtt(d);
  o = vec4(fog(c, vP), 1.); }`],
    sky: [`#version 300 es
layout(location=0) in vec2 aP; out vec2 vQ; void main() { vQ = aP; gl_Position = vec4(aP, 1., 1.); }`,
      HEAD + LIGHT + `in vec2 vQ; out vec4 o; uniform mat4 uInv;
float h3(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() { vec4 q = uInv * vec4(vQ, 1., 1.); vec3 d = normalize(q.xyz / q.w - uEye.xyz); vec3 c = skyCol(d);
  float s = dot(d, uSun.xyz); c += uSunC.rgb * uSunC.a * (smoothstep(.99955, .9997, s) * 5. + pow(max(s, 0.), 900.) * 1.2);
  vec2 cu = d.xz / (d.y + .25); float cl = texture(uNoise, cu * .11 + uMisc.x * .0007).g * .6 + texture(uNoise, cu * .31 - uMisc.x * .0011).g * .4; c = mix(c, c * 1.1 + uHor.rgb * .06, smoothstep(.45, .75, cl) * smoothstep(.0, .3, d.y) * .8 * (1. - uMisc.z * .95));
  if (uMisc.z > 0. && d.y > 0.) {
    vec3 A = normalize(vec3(.62, .30, .72)), B = normalize(cross(A, vec3(0, 1, 0))), C = cross(A, B); float b = dot(d, A); vec2 p = vec2(dot(d, B), dot(d, C));
    float f = texture(uNoise, p * .19 + .37).g * .5 + texture(uNoise, p * .47 + .1).a * .3 + texture(uNoise, p * 1.3).g * .2, band = exp(-b * b * 11.) * (.25 + 1.5 * f * f), lane = exp(-pow(b * 7. + (f - .5) * 3.2, 2.));
    vec3 a = mix(vec3(.050, .062, .105), vec3(.13, .105, .095), exp(-b * b * 40.) * f) * band * (1. - .72 * lane);
    for (int i = 0; i < 3; i++) { float k = i == 0 ? 60. : i == 1 ? 120. : 210.; vec3 g = d * k, id = floor(g), q = fract(g) - .5; float h = h3(id); if (h > (i == 0 ? .980 : .958) - band * .04) { float r = length(q - (vec3(h3(id + 7.), h3(id + 13.), h3(id + 29.)) - .5) * .5); a += smoothstep(i == 0 ? .10 : .15, 0., r) * mix(vec3(1., .80, .58), vec3(.66, .82, 1.), h3(id + 3.)) * (i == 0 ? 6. : i == 1 ? 2.2 : .9) * (.7 + .3 * sin(uMisc.x * (2. + h3(id) * 5.) + h * 900.)); } }
    c += a * uMisc.z * smoothstep(.0, .22, d.y); }
  c += uLampC.rgb * uLampC.a * airGlow(uEye.xyz, d, 220.); o = vec4(c, 1.); }`],
    flame: [HEAD + `layout(location=0) in vec2 aP; out vec2 vQ; uniform float uFS; void main() { vQ = aP; vec3 f = normalize(uLamp.xyz - uEye.xyz), x = normalize(cross(f, abs(f.y) > .97 ? vec3(0, 0, 1) : vec3(0, 1, 0))), y = cross(x, f); vec3 p = uLamp.xyz + (x * aP.x + y * aP.y) * uFS; gl_Position = uVP * vec4(p, 1.); }`,
      HEAD + `in vec2 vQ; out vec4 o; uniform float uFI; void main() { vec2 q = vQ; float t = uMisc.x; q.x += (sin(t * 9. + q.y * 4.) * .06 + sin(t * 14.7 + q.y * 7.) * .035) * smoothstep(-.5, .8, q.y); float y = q.y * .9 + .25; float w = .17 * sqrt(max(0., 1. - y)) * smoothstep(-.42, .1, y) * 1.6; float b = smoothstep(w + .05, w * .3, abs(q.x)) * step(-.42, y) * step(y, 1.);
  float core = smoothstep(w * .7, 0., abs(q.x)) * smoothstep(.75, .0, y); vec3 c = mix(vec3(3.2, 1.05, .22), vec3(5., 3.4, 1.7), core) * b; c += vec3(1., .5, .18) * exp(-dot(vQ, vQ) * 9.) * .55; o = vec4(c * uFI, 0.); }`],
    flake: [HEAD + `layout(location=0) in vec2 aP; layout(location=1) in vec4 aI; out vec2 vQ; out float vA; out vec3 vP; uniform float uFall; uniform vec3 uX, uY;
void main() { float T = uMisc.x; vec3 box = vec3(36., 22., 36.); vec3 p = aI.xyz * box; p.y -= T * (.9 + aI.w * .8); p.x += T * .45 + sin(T * .8 + aI.w * 40.) * .5; p.z += cos(T * .6 + aI.w * 70.) * .5;
  p = mod(p - uEye.xyz + box * .5, box) - box * .5 + uEye.xyz; vec3 v = p - uEye.xyz; float d = length(v); vQ = aP; vP = p; float r = max(.012 + aI.w * .014, d * .0011); vA = smoothstep(18., 9., d) * smoothstep(.4, 1.4, d) * step(aI.w * .97, uFall) * smoothstep(.0, .4, p.y);
  if (uCam.w > .01 && max(abs(p.x), abs(p.z)) < 7. && p.y < 16.) vA *= 1. - uCam.w;
  gl_Position = uVP * vec4(p + (uX * aP.x + uY * aP.y) * r, 1.); }`,
      HEAD + LIGHT + `in vec2 vQ; in float vA; in vec3 vP; out vec4 o; void main() { float a = smoothstep(1., .2, length(vQ)) * vA; if (a < .01) discard; vec3 tl = uLamp.xyz - vP; float d = length(tl); vec3 c = uAmb.rgb * 1.15 + uSunC.rgb * .3 + uLampC.rgb * lampAtt(d) * .9 * lampLit(vP); o = vec4(c * a, a * .9); }`],
    puff: [HEAD + `layout(location=0) in vec2 aP; layout(location=1) in vec4 aI; layout(location=2) in vec4 aJ; out vec2 vQ; out float vA; out vec3 vP; uniform vec3 uX, uY;
void main() { float t = uMisc.x - aI.w, k = t / aJ.w; vQ = aP; vA = 0.; if (k <= 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; } float dr = (1. - exp(-t * 2.4)) / 2.4; vec3 p = aI.xyz + aJ.xyz * dr; p.y -= .35 * t * t * .5 + .25 * t; p.y = max(p.y, .1); vA = (1. - k) * (1. - k) * smoothstep(0., .06, k); float r = .10 + t * .55; vP = p; gl_Position = uVP * vec4(p + (uX * aP.x + uY * aP.y) * r, 1.); }`,
      HEAD + LIGHT + `in vec2 vQ; in float vA; in vec3 vP; out vec4 o; void main() { float r = length(vQ); float a = smoothstep(1., 0., r) * vA * (.35 + texture(uNoise, vQ * .06 + vP.xz * .02).g) * .36; if (a < .003) discard; vec3 tl = uLamp.xyz - vP; float d = length(tl); vec3 c = uAmb.rgb * 1.05 + uSunC.rgb * .5 + uLampC.rgb * lampAtt(d) * .7; o = vec4(fog(c, vP) * a, a); }`],
    bright: [0, `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uThr; void main() { vec2 u = vQ * .5 + .5; vec3 c = vec3(0); for (int i = 0; i < 4; i++) { vec3 s = min(texture(uT, u + (vec2(i & 1, i >> 1) - .5) * uPx * 2.).rgb, vec3(12.)); c += s / (1. + max(s.r, max(s.g, s.b)) * .25); } c *= .25; float l = max(c.r, max(c.g, c.b)); o = vec4(c * smoothstep(uThr, uThr * 2.2, l), 1.); }`],
    down: [0, `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; void main() { vec2 u = vQ * .5 + .5; vec3 c = texture(uT, u).rgb * .25; for (int i = 0; i < 4; i++) c += texture(uT, u + (vec2(i & 1, i >> 1) * 2. - 1.) * uPx * 1.1).rgb * .1875; o = vec4(c, 1.); }`],
    up: [0, `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uK; void main() { vec2 u = vQ * .5 + .5; vec3 c = texture(uT, u).rgb * .28; for (int i = 0; i < 8; i++) { float a = float(i) * .7854; c += texture(uT, u + vec2(cos(a), sin(a)) * uPx * 1.6).rgb * .09; } o = vec4(c * uK, 1.); }`],
    rays: [0, `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uT; uniform vec2 uC; uniform float uL, uJ; void main() { vec2 u = vQ * .5 + .5, d = (uC - u) * uL / 14.; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * uJ; vec3 c = vec3(0); float w = 1., s = 0.; u += d * j; for (int i = 0; i < 14; i++) { c += texture(uT, u).rgb * w; s += w; w *= .93; u += d; } o = vec4(c / s, 1.); }`],
    final: [0, `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uT, uB, uR; uniform vec4 uG; uniform float uH; uniform vec3 uRC;
vec3 film(vec3 x) { x *= .82; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() { vec2 u = vQ * .5 + .5, q = vQ; float r2 = dot(q, q), ca = .0005 * r2 * (1. + uH * 1.5);
  vec3 c = vec3(texture(uT, u + q * ca).r, texture(uT, u).g, texture(uT, u - q * ca).b); c += texture(uB, u).rgb * uG.y + texture(uR, u).rgb * uRC;
  c *= uG.x; float v = 1. - r2 * (.13 + uH * .2); c *= v; c = film(c); c = pow(c, vec3(1. / 2.2));
  c = mix(c, c * c * (3. - 2. * c), .38); float l = dot(c, vec3(.3, .6, .1)); c = mix(vec3(l), c, uG.w); c = mix(c, c * vec3(1.02, 1., .97) + vec3(.004, .002, .010) * (1. - l), 1.);
  float n = fract(sin(dot(gl_FragCoord.xy + uG.z, vec2(12.9898, 78.233))) * 43758.5453) - .5; c += n * .028 * (1. - l * .6); o = vec4(c, 1.); }`]
  };

  // ---- textures drawn by hand ------------------------------------------------------------------------------
  function noiseTex(rnd) { // r: wood grain, g: fbm, b: white, a: fbm 2 (tileable)
    const N = 256, d = new Uint8Array(N * N * 4);
    const lattice = n => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return (x, y) => { const X = floor(x), Y = floor(y); let u = x - X, v = y - Y; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const g = (i, j) => a[((i % n) + n) % n + (((j % n) + n) % n) * n]; return (g(X, Y) * (1 - u) + g(X + 1, Y) * u) * (1 - v) + (g(X, Y + 1) * (1 - u) + g(X + 1, Y + 1) * u) * v; }; };
    const A = [4, 8, 16, 32, 64].map(lattice), B = [4, 8, 16, 32, 64].map(lattice), W = [lattice(64), lattice(128), lattice(32)], W2 = lattice(8);
    const fb = (L, x, y) => { let s = 0, a = .5, k = 0; [4, 8, 16, 32, 64].forEach((n, i) => { s += a * L[i](x * n, y * n); k += a; a *= .55; }); return s / k; };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / N, y = j / N, o = (j * N + i) * 4; const wob = W2(x * 8, y * 8) * .02;
      const gr = W[0]((x + wob) * 64, y * 8 % 64) * .4 + W[1]((x + wob) * 128, y * 8) * .4 + W[2](x * 32, y * 4) * .3;
      d[o] = min(255, gr * 235); d[o + 1] = min(255, max(0, (fb(A, x, y) - .5) * 1.9 + .5) * 255); d[o + 2] = rnd() * 255; d[o + 3] = min(255, fb(B, x, y) * 255); }
    return { N, d };
  }
  function frondTex(rnd) { // a spruce bough from above: stem along x, tip at the right
    const W = 512, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'); c.lineCap = 'round';
    const need = (x, y, a, l, w) => { const g = 20 + rnd() * 46; c.strokeStyle = `rgb(${g * .62 | 0},${g * 1.15 + 14 | 0},${g * .78 + 6 | 0})`; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(x + cos(a) * l, y + sin(a) * l); c.stroke(); };
    const twig = (x, y, a, l, dep) => {
      const n = l / 2.3; let px = x, py = y, aa = a;
      c.strokeStyle = '#3a2a1c'; c.lineWidth = 1.2 + dep; c.beginPath(); c.moveTo(x, y);
      const pts = []; for (let i = 0; i <= n; i++) { pts.push([px, py, aa]); aa += (rnd() - .5) * .05 + (dep ? 0 : 0); px += cos(aa) * 2.3; py += sin(aa) * 2.3; c.lineTo(px, py); } c.stroke();
      pts.forEach((p, i) => { const k = i / n, L = (dep ? 9 : 7.5) * (1 - k * .35); for (const s of [-1, 1]) { need(p[0], p[1], p[2] + s * (.75 + rnd() * .5), L, 1.5); need(p[0], p[1], p[2] + s * (.35 + rnd() * .4), L, 1.3); } });
      return pts;
    };
    const main = twig(6, H / 2, 0, W - 40, 2);
    main.forEach((p, i) => { if (i % 7 !== 3) return; const k = i / main.length, L = (H * .47) * Math.pow(1 - k, .62) * (.8 + rnd() * .3) * min(1, .35 + k * 4); for (const s of [-1, 1]) twig(p[0], p[1], s * (.82 + rnd() * .2 - k * .15), L, 0).forEach((q, j, a) => { if (j % 9 === 5 && j < a.length * .75) twig(q[0], q[1], q[2] + (rnd() < .5 ? 1 : -1) * .7, 24 * (1 - j / a.length) + 6, 0); }); });
    // bleed the greens under the transparent texels so mips do not go black
    const im = c.getImageData(0, 0, W, H), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = 26; d[i + 1] = 48; d[i + 2] = 36; } return { W, H, d };
  }

  // Triangle soup in, indexed mesh out.
  function weld(v, stride) {
    const map = new Map(), out = [], ix = [];
    for (let i = 0; i < v.length; i += stride) { let k = ''; for (let j = 0; j < stride; j++) k += (v[i + j] * 4096 | 0) + ','; let id = map.get(k); if (id === undefined) { id = out.length / stride; map.set(k, id); for (let j = 0; j < stride; j++) out.push(v[i + j]); } ix.push(id); }
    return { v: new Float32Array(out), ix: new Uint32Array(ix) };
  }

  // ---- geometry --------------------------------------------------------------------------------------------
  function shingleGeo() { // tapered board with a pointed tip; z = 0 weathered side, z = -.1 painted side
    const o = [[-.45, 1.15], [.45, 1.15], [.485, -.42], [0, -.78], [-.485, -.42]], v = [], th = -.085;
    const tri = (a, b, c, n) => { for (const p of [a, b, c]) v.push(...p, ...n); };
    for (let i = 1; i < 4; i++) { tri([...o[0], 0], [...o[i + 1], 0], [...o[i], 0], [0, 0, 1]); tri([...o[0], th], [...o[i], th], [...o[i + 1], th], [0, 0, -1]); }
    for (let i = 2; i < 4; i++) { const a = o[i], b = o[i + 1], q = norm([a[1] - b[1], b[0] - a[0], 0]); tri([...a, 0], [...b, 0], [...b, th], q); tri([...a, 0], [...b, th], [...a, th], q); }
    return new Float32Array(v);
  }
  const shingleLite = new Float32Array([-.47, 1.15, 0, 0, 0, 1, .47, 1.15, 0, 0, 0, 1, .4, -.55, 0, 0, 0, 1, -.47, 1.15, 0, 0, 0, 1, .4, -.55, 0, 0, 0, 1, -.4, -.55, 0, 0, 0, 1]);

  function treeGeo(rnd, tiers, per, segs, fat) { // unit = metres for a 20 m tree
    const v = [], H = 20, push = (p, n, u) => v.push(p[0], p[1], p[2], n[0], n[1], n[2], u[0], u[1], u[2]);
    for (let i = 0; i < 6; i++) { const a = i * TAU / 6, b = (i + 1) * TAU / 6, r0 = .26, r1 = .02, q = (A, r, y) => [cos(A) * r, y, sin(A) * r]; const n0 = [cos(a), 0, sin(a)], n1 = [cos(b), 0, sin(b)]; const A0 = q(a, r0, -.6), B0 = q(b, r0, -.6), A1 = q(a, r1, H * .98), B1 = q(b, r1, H * .98); push(A0, n0, [0, 0, 1]); push(B0, n1, [0, 0, 1]); push(B1, n1, [0, 0, 1]); push(A0, n0, [0, 0, 1]); push(B1, n1, [0, 0, 1]); push(A1, n0, [0, 0, 1]); }
    for (let t = 0; t < tiers; t++) {
      const k = Math.pow(t / tiers, .92), y = H * (.055 + k * .93), R = (4.3 * Math.pow(1 - k, .86) + .35) * (.86 + rnd() * .25), m = max(4, Math.round(per * (1 - k * .45))), o = rnd() * TAU;
      for (let j = 0; j < m; j++) {
        const a = o + j * TAU / m + (rnd() - .5) * .6, L = R * (.62 + rnd() * .5), w = L * (.27 + .1 * k) * fat, dr = .30 - k * .72 + rnd() * .26, X = [cos(a), sin(a)], tilt = (rnd() - .5) * .9, y0 = y + (rnd() - .5) * .5, hang = w * (1.15 - .6 * k) * (.7 + rnd() * .5);
        const P = (s, q) => { const d = L * s, yy = y0 - dr * d - .12 * L * s * s + .17 * L * Math.pow(s, 4); const e = q * w; return [X[0] * d - X[1] * e, yy + e * tilt * .4 - Math.abs(q) * w * .34, X[1] * d + X[0] * e]; };
        const nn = s => { const sl = dr + .2 * s - .68 * s * s * s; return norm([X[0] * sl, 1, X[1] * sl]); }, quad = (A, B, C, D) => { for (const q of [A, C, B, A, D, C]) push(...q); };
        for (let s = 0; s < segs; s++) {
          const s0 = s / segs, s1 = (s + 1) / segs, n0 = nn(s0), n1 = nn(s1), u = (s, q) => [.01 + s * .98, .5 + q * .49, 0];
          for (const h of [-1, 1]) { const A = [P(s0, 0), n0, u(s0, 0)], B = [P(s1, 0), n1, u(s1, 0)], C = [P(s1, h), n1, u(s1, h)], D = [P(s0, h), n0, u(s0, h)]; h > 0 ? quad(A, B, C, D) : quad(B, A, D, C); }
          // twigs hang from the bough like washing
          const dn = (s, f) => { const p = P(s, 0); return [p[0] + X[0] * f * .1, p[1] + .04 - hang * f, p[2] + X[1] * f * .1]; }, nh = norm([-X[1] * (j & 1 ? 1 : -1) + X[0] * .4, .22, X[0] * (j & 1 ? 1 : -1) + X[1] * .4]);
          quad([dn(s0, 0), nh, u(s0, 0)], [dn(s1, 0), nh, u(s1, 0)], [dn(s1, 1), nh, u(s1, 1)], [dn(s0, 1), nh, u(s0, 1)]);
        }
      }
    }
    return new Float32Array(v);
  }
  function groundGeo() {
    const rings = 84, seg = 128, v = [], R = i => i === 0 ? 0 : 1.2 * i * Math.pow(1.034, i) * (i > 60 ? 1 + (i - 60) * .012 : 1), P = (i, j) => { const a = j * TAU / seg, r = R(i); return [sin(a) * r, 0, cos(a) * r]; };
    const N = p => { const e = .4; return norm([ground(p[0] - e, p[2]) - ground(p[0] + e, p[2]), 2 * e, ground(p[0], p[2] - e) - ground(p[0], p[2] + e)]); };
    const g = []; for (let i = 0; i <= rings; i++) for (let j = 0; j <= seg; j++) { const p = P(i, j); p[1] = ground(p[0], p[2]); g.push([...p, ...N(p)]); }
    const idx = (i, j) => g[i * (seg + 1) + j]; for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) { const a = idx(i, j), b = idx(i + 1, j), c = idx(i + 1, j + 1), d = idx(i, j + 1); v.push(...a, ...b, ...c); if (i) v.push(...a, ...c, ...d); }
    return new Float32Array(v);
  }
  function sphereGeo() { const v = [], q = (i, j) => { const a = i * TAU / 16, b = j * PI / 9; return [sin(b) * cos(a), cos(b), sin(b) * sin(a)]; }; for (let i = 0; i < 16; i++) for (let j = 0; j < 9; j++) v.push(...q(i, j), ...q(i + 1, j), ...q(i + 1, j + 1), ...q(i, j), ...q(i + 1, j + 1), ...q(i, j + 1)); return new Float32Array(v); }

  // ---- renderer --------------------------------------------------------------------------------------------
  function Renderer(canvas, n, paint, truth, rnd) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) return null;
    const hdr = gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear'); const an = gl.getExtension('EXT_texture_filter_anisotropic');
    const FMT = hdr ? gl.R11F_G11F_B10F : gl.RGBA8;
    const QUADVS = `#version 300 es
layout(location=0) in vec2 aP; out vec2 vQ; void main() { vQ = aP; gl_Position = vec4(aP, 0., 1.); }`;
    const pr = {};
    for (const k in SH) {
      const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, SH[k][0] || QUADVS], [gl.FRAGMENT_SHADER, SH[k][1]]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); p['s' + t] = h; }
      gl.linkProgram(p); pr[k] = { p, u: {} };
    }
    for (const k in pr) {
      const { p, u } = pr[k]; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(k + ': ' + gl.getProgramInfoLog(p) + ' V ' + gl.getShaderInfoLog(p['s' + gl.VERTEX_SHADER]) + ' F ' + gl.getShaderInfoLog(p['s' + gl.FRAGMENT_SHADER]));
      const c = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < c; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
      const b = gl.getUniformBlockIndex(p, 'Scene'); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, 0);
      gl.useProgram(p); const S = { uSunMap: 1, uLampMap: 2, uNoise: 3, uPaint: 4, uFrond: 5, uT: 0, uB: 6, uR: 7 }; for (const s in S) if (u[s]) gl.uniform1i(u[s], S[s]);
    }
    const buf = (d, t, use) => { const b = gl.createBuffer(); gl.bindBuffer(t || gl.ARRAY_BUFFER, b); gl.bufferData(t || gl.ARRAY_BUFFER, d, use || gl.STATIC_DRAW); return b; };
    const mesh = (m, stride, at, rest) => { const v = vao([[buf(m.v), stride, at], ...rest]); gl.bindVertexArray(v); buf(m.ix, gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null); return { v, n: m.ix.length }; };
    const inst_ = (m, k) => { gl.bindVertexArray(m.v); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, k); };
    const vao = specs => { const v = gl.createVertexArray(); gl.bindVertexArray(v); for (const [b, stride, at] of specs) { gl.bindBuffer(gl.ARRAY_BUFFER, b); for (const [loc, size, off, div] of at) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4); if (div) gl.vertexAttribDivisor(loc, 1); } } gl.bindVertexArray(null); return v; };
    const ubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); const U = new Float32Array(48 + 40); gl.bufferData(gl.UNIFORM_BUFFER, U.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, ubo);

    const tex = (unit, fn, min_, mag, wrap) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); fn(); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min_); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag || gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap || gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap || gl.CLAMP_TO_EDGE); return t; };
    const nz = noiseTex(rnd), fr = frondTex(rnd);
    tex(3, () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, nz.N, nz.N, 0, gl.RGBA, gl.UNSIGNED_BYTE, nz.d); gl.generateMipmap(gl.TEXTURE_2D); }, gl.LINEAR_MIPMAP_LINEAR, 0, gl.REPEAT);
    const aniso = k => an && gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, min(k, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    tex(4, () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, paint); gl.generateMipmap(gl.TEXTURE_2D); aniso(4); }, gl.LINEAR_MIPMAP_LINEAR);
    tex(5, () => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, fr.W, fr.H, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(fr.d.buffer)); gl.generateMipmap(gl.TEXTURE_2D); aniso(2); }, gl.LINEAR_MIPMAP_LINEAR);
    const zmap = (unit, size) => { const t = tex(unit, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null), gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return { f, t, size }; };
    const treeMap = zmap(0, 2048), sunMap = zmap(1, 2048), lampMap = zmap(2, 1024);

    // shingles: which piece of the painting each one carries is fixed by its place in the true form
    const stat = new Float32Array(n * 8), EYE = [0, 1.9, 0], K = 57.29578 / window.Painting.SPAN * .5;
    const proj = (x, y, z) => { x -= EYE[0]; y -= EYE[1]; z -= EYE[2]; const h = Math.hypot(x, z) + 1e-6, th = Math.atan2(h, y) * K; return [.5 + th * x / h, .5 - th * z / h]; };
    for (let i = 0; i < n; i++) {
      const [x, y, z, w] = truth.rot.subarray(i * 4, i * 4 + 4), s = truth.size, p = truth.pos.subarray(i * 3, i * 3 + 3);
      const at = (a, b, c) => { a *= s; b *= s; c *= s; const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return proj(p[0] + a + w * tx + y * tz - z * ty, p[1] + b + w * ty + z * tx - x * tz, p[2] + c + w * tz + x * ty - y * tx); };
      const z0 = -.085, l = at(-.4, .3, z0), r = at(.4, .3, z0), t = at(0, .9, z0), b = at(0, -.3, z0), m = at(0, .3, z0), dx = [(r[0] - l[0]) / .8, (r[1] - l[1]) / .8], dy = [(t[0] - b[0]) / 1.2, (t[1] - b[1]) / 1.2];
      stat.set([m[0] - dy[0] * .3, m[1] - dy[1] * .3, dx[0], dx[1], dy[0], dy[1], rnd(), truth.flip[i]], i * 8);
    }
    const bDyn = buf(n * 32, 0, gl.DYNAMIC_DRAW), bRot = buf(n * 16, 0, gl.DYNAMIC_DRAW), bStat = buf(stat), inst = [[bDyn, 8, [[2, 4, 0, 1], [3, 4, 4, 1]]], [bRot, 4, [[4, 4, 0, 1]]], [bStat, 8, [[5, 4, 0, 1], [6, 4, 4, 1]]]];
    const at6 = [[0, 3, 0], [1, 3, 3]], mSh = mesh(weld(shingleGeo(), 6), 6, at6, inst), mShL = mesh(weld(shingleLite, 6), 6, at6, inst);
    const gg = groundGeo(), vG = vao([[buf(gg), 6, [[0, 3, 0], [1, 3, 3]]]]);

    // forest: dense from the clearing's edge, a corridor kept open behind the visitor
    const near = [], far = []; let tries = 0;
    const cells = {}; while (near.length + far.length < 620 && tries++ < 20000) {
      const a = rnd() * TAU, r = 27 + Math.pow(rnd(), .85) * 118, x = sin(a) * r, z = cos(a) * r;
      if (z > 0 && Math.abs(x) < 10 + z * .16) continue; if (z > 18 && r < 60 && Math.abs(x) < 19) continue; if (z > 50 - r * .12) continue; // nobody ever looks back there
      const g = r < 45 ? 3.6 : r < 80 ? 4.2 : 5, key = (i, j) => i + ',' + j, ci = floor(x / g), cj = floor(z / g); let ok = true;
      for (let i = -1; i <= 1 && ok; i++) for (let j = -1; j <= 1; j++) for (const q of cells[key(ci + i, cj + j)] || []) if (Math.hypot(q[0] - x, q[1] - z) < g) { ok = false; break; }
      if (!ok) continue; (cells[key(ci, cj)] = cells[key(ci, cj)] || []).push([x, z]);
      const s = (.62 + rnd() * .62) * (r < 34 ? .8 : 1), row = [x, ground(x, z) - .15, z, s, rnd() * TAU, rnd(), 0, 0]; (Math.hypot(x, z - 36) < 33 || (z < 0 && r < 36 && Math.abs(x) < 26) ? near : far).push(row);
    }
    // nearest first, so the depth test saves shading; the first `edge` far ones stand close enough to shade the clearing
    const D2 = q => Math.hypot(q[0], q[2] - 36), R2 = q => Math.hypot(q[0], q[2]); near.sort((a, b) => D2(a) - D2(b)); far.sort((a, b) => R2(a) - R2(b)); const edge = far.filter(q => R2(q) < 62).length;
    const tn = weld(treeGeo(rnd, 27, 8, 3, 1), 9), tf = weld(treeGeo(rnd, 19, 6, 2, 1.3), 9), it = [[3, 4, 0, 1], [4, 4, 4, 1]], at = [[0, 3, 0], [1, 3, 3], [2, 3, 6]];
    const mTn = mesh(tn, 9, at, [[buf(new Float32Array(near.flat())), 8, it]]), mTf = mesh(tf, 9, at, [[buf(new Float32Array(far.flat())), 8, it]]);

    // the footing: it was here before any of this
    const st = []; const run = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0); for (let d = 0; d < L;) { const w = .7 + rnd() * .75; st.push(x0 + (x1 - x0) * (d + w / 2) / L + (rnd() - .5) * .12, .06 + rnd() * .1, z0 + (z1 - z0) * (d + w / 2) / L + (rnd() - .5) * .12, a + (rnd() - .5) * .16, w * 1.02, .42 + rnd() * .22, .5 + rnd() * .22, rnd() * 9); d += w; } };
    run(-7, 7, -1.5, 7); run(1.5, 7, 7, 7); run(7, 7, 7, -7); run(7, -7, -7, -7); run(-7, -7, -7, 7); for (const s of [-1, 1]) { run(s * 7, 9.1, s * 10.2, 9.1); run(s * 10.2, 9.1, s * 10.2, 4.9); run(s * 10.2, 4.9, s * 7, 4.9); }
    st.push(0, .02, 7.2, 0, 2.6, .26, .9, 3);
    const mSt = mesh(weld(sphereGeo(), 3), 3, [[0, 3, 0]], [[buf(new Float32Array(st)), 8, [[1, 4, 0, 1], [2, 4, 4, 1]]]]), nSt = st.length / 8;
    const quad = buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), vQ = vao([[quad, 2, [[0, 2, 0]]]]), vFl = vao([[buf(new Float32Array([-6.95, -6.95, 6.95, -6.95, -6.95, 6.95, 6.95, 6.95])), 2, [[0, 2, 0]]]]);
    const NF = 5200, fk = new Float32Array(NF * 4); for (let i = 0; i < fk.length; i++) fk[i] = rnd(); const vFk = vao([[quad, 2, [[0, 2, 0]]], [buf(fk), 4, [[1, 4, 0, 1]]]]);
    const NP = 3000, pf = new Float32Array(NP * 8).fill(-1e6), bPf = buf(pf, 0, gl.DYNAMIC_DRAW), vPf = vao([[quad, 2, [[0, 2, 0]]], [bPf, 8, [[1, 4, 0, 1], [2, 4, 4, 1]]]]); let pi = 0, pd = false, turn = 0, dark = false, sunAt = null; const mats = [];

    // targets
    let W = 0, Hh = 0, ms, res, chain = [], ray = [];
    const rt = (w, h) => { const t = tex(0, () => gl.texStorage2D(gl.TEXTURE_2D, 1, FMT, w, h), gl.LINEAR), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
    const kill = r => { gl.deleteTexture(r.t); gl.deleteFramebuffer(r.f); };
    const samples = min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, FMT, gl.SAMPLES)[0] || 0);
    function size(w, h) {
      if (w === W && h === Hh) return; W = canvas.width = w; Hh = canvas.height = h;
      if (ms) { gl.deleteRenderbuffer(ms.c); gl.deleteRenderbuffer(ms.d); gl.deleteFramebuffer(ms.f); kill(res); chain.forEach(kill); ray.forEach(kill); }
      const c = gl.createRenderbuffer(), d = gl.createRenderbuffer(), f = gl.createFramebuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, FMT, w, h); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); ms = { c, d, f }; res = rt(w, h);
      chain = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = max(2, a >> 1); b = max(2, b >> 1); chain.push(rt(a, b)); } ray = [rt(max(2, w >> 2), max(2, h >> 2)), rt(max(2, w >> 2), max(2, h >> 2))];
    }
    const invert = m => { const o = new Float32Array(16), a = m; const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6], b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14]; const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
      o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d; o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d; o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d; o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d; return o; };
    const use = k => { gl.useProgram(pr[k].p); return pr[k].u; };
    const blit = (k, src, dst, set) => { const u = use(k); gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : W, dst ? dst.h : Hh); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); if (u.uPx) gl.uniform2f(u.uPx, 1 / src.w, 1 / src.h); if (set) set(u); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };

    const R = {
      gl, size, stones: nSt,
      setRest(rot) { gl.bindBuffer(gl.ARRAY_BUFFER, bRot); gl.bufferSubData(gl.ARRAY_BUFFER, 0, rot); },
      puff(x, y, z, vx, vy, vz, t, life) { pf.set([x, y, z, t, vx, vy, vz, life], pi * 8); pi = (pi + 1) % NP; pd = true; },
      ground,
      // camera frame from yaw and pitch, then leaned by tilt = [right, up]; Zc points backwards
      axes(s) {
        const cy = cos(s.yaw), sy = sin(s.yaw), cp = cos(s.pitch), sp = sin(s.pitch), Z = [sy * cp, -sp, cy * cp], X = [cy, 0, -sy], Y = cross(Z, X);
        const Zc = norm(Z.map((z, i) => z - X[i] * s.tilt[0] - Y[i] * s.tilt[1])), Yc = norm(cross(Zc, norm(X.map((x, i) => x + Z[i] * s.tilt[0])))); return { Xc: cross(Yc, Zc), Yc, Zc };
      },
      // s: everything the frame needs; see main.js
      draw(s, dyn) {
        gl.bindBuffer(gl.ARRAY_BUFFER, bDyn); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dyn); if (pd) { gl.bindBuffer(gl.ARRAY_BUFFER, bPf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pf); pd = false; }
        const { Xc, Yc, Zc } = R.axes(s);
        const V = view(s.eye, Xc, Yc, Zc), VP = mul(persp(s.fov, W / Hh, .06, 420), V);
        const sz = s.sun, sx = norm(cross([0, 1, 0], sz)), syy = cross(sz, sx), se = sz.map((x, i) => x * 90 + [0, 6, 4][i]), SVP = mul(ortho(46, 34, 10, 190), view(se, sx, syy, sz));
        const lz = norm([0, .13, -1]), lx = norm(cross([0, 1, 0], lz)), ly = cross(lz, lx), LVP = mul(persp(2.35, 1, .5, 70), view(s.lamp, lx, ly, lz));
        U.set(VP, 0); U.set(SVP, 16); U.set(LVP, 32); U.set([...s.eye, s.floor, ...s.sun, s.isTrue ? 1 : 0, ...s.sunC, s.halo, ...s.zen, 0, ...s.hor, 0, ...s.amb, s.bounce, ...s.lamp, 0, ...s.lampC, s.air, s.time, s.fog, s.stars, s.roof, s.size, s.flySize, s.fear, s.inside], 48);
        gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, U);
        gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);

        const into = (m, clear) => { gl.bindFramebuffer(gl.FRAMEBUFFER, m.f); gl.viewport(0, 0, m.size, m.size); if (clear) gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); };
        const solid = M => { let u = use('shingleZ'); gl.uniformMatrix4fv(u.uM, false, M); inst_(mShL, n); u = use('stone'); gl.uniform1f(u.uZ, 1); gl.uniformMatrix4fv(u.uM, false, M); inst_(mSt, nSt); gl.uniform1f(u.uZ, 0); };
        const trees = M => { const u = use('tree'); gl.uniform1f(u.uZ, 1); gl.uniformMatrix4fv(u.uM, false, M); inst_(mTn, near.length); inst_(mTf, edge); gl.uniform1f(u.uZ, 0); };
        // the maps are bound for sampling on units 1 and 2; unbind while they are being written
        const un = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
        un(1, null); un(2, null);
        // The two maps take turns, so each refreshes every other frame. The forest stands still, so its shadow is
        // kept in a map of its own and copied in; it is only redrawn once the sun has moved enough to see.
        turn ^= 1; if (s.inside < .98) {
          if (turn) {
            if (!sunAt || Math.hypot(sunAt[0] - s.sun[0], sunAt[1] - s.sun[1], sunAt[2] - s.sun[2]) > .004) { sunAt = s.sun; mats[0] = SVP; into(treeMap, true); trees(SVP); }
            gl.bindFramebuffer(gl.READ_FRAMEBUFFER, treeMap.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sunMap.f); gl.blitFramebuffer(0, 0, sunMap.size, sunMap.size, 0, 0, sunMap.size, sunMap.size, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
            into(sunMap, false); solid(mats[0]);
          } else if (s.lampC[0] > .36) { into(lampMap, true); solid(LVP); mats[1] = LVP; dark = false; }
          else if (!dark) { dark = true; gl.clearDepth(0); into(lampMap, true); gl.clearDepth(1); }
          gl.disable(gl.POLYGON_OFFSET_FILL);
        }
        U.set(mats[0] || SVP, 16); U.set(mats[1] || LVP, 32); gl.bindBuffer(gl.UNIFORM_BUFFER, ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, U);
        un(1, sunMap.t); un(2, lampMap.t);

        gl.bindFramebuffer(gl.FRAMEBUFFER, ms.f); gl.viewport(0, 0, W, Hh); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.CULL_FACE); use('shingle'); inst_(mSh, n); gl.disable(gl.CULL_FACE);
        let u; if (s.floor > 0) { u = use('floor'); gl.uniform1f(u.uShow, s.floor); gl.uniform1f(u.uSpan, window.Painting.SPAN); gl.bindVertexArray(vFl); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
        use('stone'); inst_(mSt, nSt);
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); use('tree'); inst_(mTn, near.length); inst_(mTf, far.length); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        use('ground'); gl.bindVertexArray(vG); gl.drawArrays(gl.TRIANGLES, 0, gg.length / 6);
        u = use('sky'); gl.uniformMatrix4fv(u.uInv, false, invert(VP)); gl.bindVertexArray(vQ); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        u = use('puff'); gl.uniform3fv(u.uX, Xc); gl.uniform3fv(u.uY, Yc); gl.bindVertexArray(vPf); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, NP);
        if (s.fall > 0) { u = use('flake'); gl.uniform1f(u.uFall, s.fall); gl.uniform3fv(u.uX, Xc); gl.uniform3fv(u.uY, Yc); gl.bindVertexArray(vFk); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, NF); }
        gl.blendFunc(gl.ONE, gl.ONE); u = use('flame'); gl.uniform1f(u.uFS, s.flame); gl.uniform1f(u.uFI, s.flameI); gl.bindVertexArray(vQ); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);

        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, res.f); gl.blitFramebuffer(0, 0, W, Hh, 0, 0, W, Hh, gl.COLOR_BUFFER_BIT, gl.NEAREST);
        gl.bindVertexArray(vQ); blit('bright', res, chain[0], u => gl.uniform1f(u.uThr, s.thr)); for (let i = 1; i < 6; i++) blit('down', chain[i - 1], chain[i]);
        // shafts towards the lamp (night) or the sun (day)
        const toScreen = p => { const w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15]; return [(VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12]) / w * .5 + .5, (VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13]) / w * .5 + .5, w]; };
        const src = s.rayLamp ? toScreen(s.lamp) : toScreen(s.sun.map((x, i) => s.eye[i] + x * 300)), rk = src[2] > 0 ? s.rays * exp(-Math.pow(max(0, max(Math.abs(src[0] - .5), Math.abs(src[1] - .5)) - .5), 2) * 6) : 0;
        if (rk > .001) { const st_ = u => { gl.uniform2f(u.uC, src[0], src[1]); }; blit('rays', chain[1], ray[0], u => { st_(u); gl.uniform1f(u.uL, .16); gl.uniform1f(u.uJ, 1); }); blit('rays', ray[0], ray[1], u => { st_(u); gl.uniform1f(u.uL, .72); gl.uniform1f(u.uJ, 1); }); }
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = 5; i > 0; i--) blit('up', chain[i], chain[i - 1], u => gl.uniform1f(u.uK, .82)); gl.disable(gl.BLEND);
        gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, chain[0].t); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, ray[1].t);
        blit('final', res, null, u => { gl.uniform4f(u.uG, s.exposure, s.bloom, (s.time * 61) % 97, s.sat); gl.uniform1f(u.uH, s.pulse); gl.uniform3f(u.uRC, ...s.rayC.map(x => x * rk)); });
        gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, null);
      }
    };
    return R;
  }
  window.Renderer = Renderer; window.Renderer.ground = ground;
})();
