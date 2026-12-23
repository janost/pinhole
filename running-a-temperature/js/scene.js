// Draws the bedroom and the country it turns into.
import { FULL, HEAD } from './gl.js';
import { LAND } from './land.js';
import { patient, bedhead, soldier, ship, house, tree } from './mesh.js';

const PATCH = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// Which print is at p, which way up, and how many of it fit in a unit: one patch in five is cut into four.
void patchAt(vec2 p, out vec2 f, out float id, out float turn, out float n) {
  vec2 i = floor(p); n = hash(i + 3.) < .2 ? 2. : 1.; p *= n; if (n > 1.) i = floor(p) + 512.;
  f = fract(p); id = mod(7. * i.x + 11. * i.y + floor(hash(floor(i / 3.) + .5) * 23.), 23.); float h = hash(i + 7.); turn = h < .42 ? 2. : h < .84 ? 6. : floor(fract(h * 57.) * 8.); // mostly the right way up
}
vec2 orient(vec2 f, float r) { if (r >= 4.) f.x = 1. - f.x; r = mod(r, 4.); return r < 1. ? f : r < 2. ? vec2(f.y, 1. - f.x) : r < 3. ? 1. - f : vec2(1. - f.y, f.x); }
vec2 atlas(vec2 f, float id) { return (vec2(mod(id, 6.), floor(id / 6.)) + .012 + clamp(f, 0., 1.) * .976) / vec2(6, 4); }
float puff(vec2 f) { vec2 e = f * (1. - f) * 4.; return pow(e.x * e.y, .3); }
`;
const LIGHT = `
uniform vec3 uEye, uSun, uSunCol, uSky, uLow, uFog, uGlow, uGlowCol, uRim; uniform vec2 uHaze; uniform mat4 uShadow; uniform sampler2DShadow uShade; uniform float uNear;
float shadow(vec3 p, vec3 n) {
  vec4 s = uShadow * vec4(p + n * .05, 1); if (s.w <= 0.) return 1.; s.xyz = s.xyz / s.w * .5 + .5; if (any(greaterThan(abs(s.xy - .5), vec2(.495)))) return 1.; s.z -= .0009;
  const float e = 1. / 1024.; float a = textureLod(uShade, s.xyz, 0.) + textureLod(uShade, s.xyz + vec3(1.3, .5, 0) * e, 0.) + textureLod(uShade, s.xyz + vec3(-.5, 1.3, 0) * e, 0.) + textureLod(uShade, s.xyz + vec3(-1.3, -.5, 0) * e, 0.) + textureLod(uShade, s.xyz + vec3(.5, -1.3, 0) * e, 0.);
  vec2 b = smoothstep(.5, .42, abs(s.xy - .5)); return mix(1., a * .2, b.x * b.y);
}
// gloss 0 is cotton, 1 is a wet eye
vec3 lit(vec3 p, vec3 n, vec3 c, float gloss, float fuzz, float ao) {
  vec3 v = normalize(uEye - p), l = uSun - p; float d2 = dot(l, l); l /= sqrt(d2); vec3 sun = uSunCol * mix(1., 1. / (.35 + d2 * .022), uNear) * shadow(p, n);
  float nl = dot(n, l), nv = max(dot(n, v), 0.), rough = mix(.75, .16, gloss), a = rough * rough; vec3 h = normalize(l + v); float nh = max(dot(n, h), 0.), q = nh * nh * (a * a - 1.) + 1.;
  vec3 o = c * sun * max((nl + .18) / 1.18, 0.) + sun * max(nl, 0.) * min(a * a / (q * q) * .05, 2.5) * (.1 + gloss * .8);
  vec3 g = uGlow - p; float g2 = dot(g, g); g /= sqrt(g2); vec3 glow = uGlowCol * mix(1., 1. / (.6 + g2 * .09), uNear); h = normalize(g + v); q = pow(max(dot(n, h), 0.), 90.) * gloss;
  o += glow * (c * max((dot(n, g) + .25) / 1.25, 0.) + q * 1.4);
  o += c * mix(uLow, uSky, n.y * .5 + .5) * ao; o += c * uRim * max(dot(n, normalize(vec3(-.75, .45, -.2))), 0.) * ao;
  float edge = pow(1. - nv, 4.); o += (sun * .22 + uSky * .5 + glow * .25) * edge * (fuzz * (c + .08) + gloss * .12) * ao; return o;
}
vec3 air(vec3 c, vec3 p, float thin) { vec3 d = p - uEye; float l = length(d); d /= l; float k = 1. - exp(-pow(l * uHaze.x, 2.)); return mix(c, uFog + uGlowCol * uHaze.y * pow(max(dot(d, normalize(uGlow - uEye)), 0.), 24.), k * thin); }
`;
const GRID_VS = shade => HEAD + LAND + PATCH + `
layout(location = 0) in vec2 grid; uniform mat4 uVP; uniform vec4 uGrid; uniform vec2 uQuilt; uniform sampler2D uDream; uniform float uFever;
out vec2 q, land; out vec3 wp, eu, ev, en; out float relief;
void main() {
  float d = uGrid.x + (uGrid.y - uGrid.x) * (exp(uGrid.z * grid.y) - 1.) / (exp(uGrid.z) - 1.), wide = mix(mix(8.4, d * uGrid.w + 9., uS.x), 30., uS.z);
  vec2 p = vec2(sign(grid.x) * pow(abs(grid.x), mix(1., 1.35, uS.x)) * wide, uV.x + d); land = p; q = vec2(p.x, d) / uQuilt.x + vec2(0, uQuilt.y); float e = .06 + d * .004;
  vec3 a = place(p, ground(p)); vec2 pu = p + vec2(e, 0), pv = p + vec2(0, e); eu = normalize(place(pu, ground(pu)) - a); ev = normalize(place(pv, ground(pv)) - a); en = normalize(cross(eu, ev));
  vec2 f; float id, r, n; patchAt(q, f, id, r, n); float fade = smoothstep(34., 12., d) * uQuilt.x, sheet = step(uV.y - 1.7 * uV.z, p.y);
  float lum = dot(textureLod(uDream, atlas(orient(f, r), id), 3. + d * .05 / uQuilt.x).rgb, vec3(.3, .55, .15)), edge = puff(f);
  relief = edge; wp = a + en * ((edge * .13 + uFever * (lum - .4) * .13 * min(edge * 1.4, 1.)) / n * (1. - sheet) + sheet * .1) * fade; ${shade ? 'wp -= en * .02;' : ''}
  gl_Position = uVP * vec4(wp, 1);
}`;
const QUILT_FS = HEAD + LAND + PATCH + LIGHT + `
in vec2 q, land; in vec3 wp, eu, ev, en; in float relief; uniform sampler2D uDream, uCotton, uWeave; uniform float uFever, uStay; out vec4 o;
vec3 sq(vec3 c) { return c * c * (c * .3 + .7); }
void main() {
  vec2 f, dx = dFdx(q), dy = dFdy(q); float id, r, n; patchAt(q, f, id, r, n); vec2 gx = (orient(dx * n + .5, r) - .5) * .976 / vec2(6, 4), gy = (orient(dy * n + .5, r) - .5) * .976 / vec2(6, 4);
  vec2 uv = atlas(orient(f, r), id); float foot = max(length(dx), length(dy)), near = smoothstep(.05, .012, foot);
  // where a hand has just been, the cotton is only cotton
  float cool = 0.; for (int i = 0; i < 6; i++) { vec2 d = land - uHand[i].xy; cool = max(cool, uHand[i].z * exp(-dot(d, d) / (uHand[i].w * uHand[i].w * 1.6))); }
  float fever = max(uFever, uStay * step(id, .5)) * (1. - smoothstep(.08, .5, cool)); vec3 cot = textureGrad(uCotton, uv, gx, gy).rgb, dr = textureGrad(uDream, uv, gx, gy).rgb, c = sq(mix(cot, dr, fever));
  // relief from brightness, seams and stitches
  const vec3 L = vec3(.3, .55, .15); float e = max(.008, foot * .7) , h0 = dot(dr, L), hu = dot(textureGrad(uDream, atlas(orient(f + vec2(e * n, 0), r), id), gx, gy).rgb, L), hv = dot(textureGrad(uDream, atlas(orient(f + vec2(0, e * n), r), id), gx, gy).rgb, L);
  vec2 slope = vec2(hu - h0, hv - h0) / e * .034 * fever / n * smoothstep(.12, .01, foot);
  vec2 s = f * 2. - 1.; slope -= sign(s) * pow(abs(s), vec2(9)) * .55 * smoothstep(.2, .04, foot);
  vec2 edge = min(f, 1. - f) / n; float seam = min(edge.x, edge.y), w = foot * .8 + .002, line = 1. - smoothstep(.004, .012 + w, seam);
  vec2 along = edge.x < edge.y ? vec2(q.y, edge.x) : vec2(q.x, edge.y); float stitch = smoothstep(.007 + w, .003, abs(along.y - .055)) * smoothstep(.16, .22, abs(fract(along.x * 13.) - .5)) * near; float gloss = 0.;
  c = mix(c, vec3(.86, .8, .68), stitch * .85); c *= 1. - line * .55 * smoothstep(.3, .05, foot);
  vec3 weave = textureGrad(uWeave, q * 2.5, dx * 2.5, dy * 2.5).rgb - .5; slope += weave.rg * .34 * near; c *= 1. + weave.b * .3;
  gloss = fever * smoothstep(.02, .5, abs(h0 - dot(cot, L)) + (1. - h0) * .3) * .7 * (1. - stitch);
  float turned = smoothstep(-.02, .02, land.y - (uV.y - 1.7 * uV.z)); if (turned > 0.) { c = mix(c, vec3(.83, .79, .72) * (1. + weave.b * .12), turned); slope = mix(slope, weave.rg * .2 + vec2(.1 * sin(q.x * 3. + q.y), .08 * sin(q.x * 1.3)), turned); gloss *= 1. - turned; }
  vec3 nn = normalize(en - eu * slope.x - ev * slope.y); float ao = mix(.45, 1., smoothstep(0., .5, relief)) * mix(1., .8, uS.z);
  o = vec4(air(lit(wp, nn, c, gloss, 1. - gloss, ao), wp, 1.), 1);
}`;
const THING_VS = group => HEAD + LAND + `
layout(location = 0) in vec3 pos; layout(location = 1) in vec3 nor; layout(location = 2) in vec2 tuv; layout(location = 3) in vec4 col; layout(location = 4) in float swing; layout(location = 5) in vec4 at; layout(location = 6) in vec4 how;
uniform mat4 uVP; uniform vec4 uGroup; out vec3 wp, n; out vec2 uv; out vec4 c; flat out vec2 kind; out float up;
void main() {
  vec3 p = pos, m = nor; uv = tuv; c = col; kind = how.xy; up = pos.y;
  ${group ? `wp = p * uGroup.w + uGroup.xyz; n = m;` : `
  float a = swing * sin(how.y) * .62, ca = cos(a), sa = sin(a); vec3 pivot = vec3(0, abs(swing) > .9 ? .4 : .66, 0); if (swing != 0.) { p -= pivot; p.yz = mat2(ca, sa, -sa, ca) * p.yz; p += pivot; m.yz = mat2(ca, sa, -sa, ca) * m.yz; }
  float tilt = how.z; p.xy = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * p.xy; m.xy = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * m.xy;
  float cy = cos(at.z), sy = sin(at.z); p.xz = mat2(cy, -sy, sy, cy) * p.xz; m.xz = mat2(cy, -sy, sy, cy) * m.xz; p *= at.w;
  wp = place(at.xy + vec2(p.x, -p.z), ground(at.xy) + p.y + how.w); float f = lean(at.xy), cf = cos(f), sf = sin(f); n = vec3(cf * m.x - sf * m.y, sf * m.x + cf * m.y, m.z);`}
  gl_Position = uVP * vec4(wp, 1);
}`;
const THING_FS = far => HEAD + PATCH + LIGHT + `
in vec3 wp, n; in vec2 uv; in vec4 c; flat in vec2 kind; in float up; uniform sampler2D uDream, uCotton; uniform float uFever, uLamp, uMercury, uScreen; out vec4 o;
vec3 sq(vec3 c) { return c * c * (c * .3 + .7); }
void main() {
  vec3 a = c.rgb, m = normalize(n), e = vec3(0); if (!gl_FrontFacing) m = -m; float gloss = 0., fuzz = .5; int k = int(c.a + .5);
  if (k == 1) { vec2 s = vec2(uv.x, 1. - uv.y); vec3 f = textureLod(uDream, atlas(s, 23.), 0.).rgb, g = textureLod(uCotton, atlas(s, 23.), 0.).rgb; f = mix(g, f, uFever); f = sq(f); vec2 d = uv - .5; float scan = .82 + .18 * sin(uv.y * 96. * 6.2832);
    e = (f * 2.6 + vec3(.01, .03, .03)) * scan * (1. - dot(d, d) * .9) * uScreen; a = vec3(.02); gloss = .3; }
  else if (k == 2) { vec3 d = textureLod(uDream, atlas(fract(uv * vec2(2, 1)), kind.x), 1.).rgb; a = mix(a, sq(d) * mix(vec3(1), a * 2.2, .25), uFever * .92); gloss = uFever * .35; }
  else if (k == 3) gloss = .62; else if (k == 4) { e = a * uLamp * (.75 + .5 * uv.y); a *= .5; } else if (k == 5) { float on = step(uv.y, uMercury); a = mix(vec3(.75, .8, .78), a, on); e = on * vec3(1.2, .05, .02); gloss = .5; }
  else if (k == 6) fuzz = 1.; else if (k == 7) { vec2 w = abs(uv - .5); e = a * 1.9 * step(.05, min(w.x, w.y)) * (.75 + .5 * uv.y); }
  o = vec4(air(lit(wp, m, a, gloss, fuzz, 1.) + e, wp, float(${far})), 1);
}`;
const SHADOW_FS = HEAD + 'void main() {}';
// The wall behind the bed, its paper, the window, and the sky that the paper was about.
const SKY_FS = HEAD + PATCH + `
in vec2 uv; out vec4 o; uniform mat4 uInv; uniform vec3 uEye, uSun, uSunCol, uGlow, uGlowCol, uFog, uSky, uRim; uniform vec2 uHaze; uniform vec4 uWall; uniform float uLand, uTime, uDawn, uLamp, uCurl;
float star(vec2 p, float r) { float a = atan(p.x, p.y), k = 6.2832 / 5.; a = mod(a + k * .5, k) - k * .5; p = length(p) * vec2(sin(abs(a)), cos(a)); vec2 A = vec2(0, r), B = vec2(sin(k * .5), cos(k * .5)) * r * .42, d = B - A; return dot(p - A, normalize(vec2(-d.y, d.x))) * -1.; }
vec3 night(vec2 p) { // through the window: y from 0 to 1
  vec3 c = mix(vec3(.05, .09, .2), vec3(.015, .03, .1), p.y); vec2 g = fract(p * 14.) - .5; float h = hash(floor(p * 14.)); c += step(.8, h) * smoothstep(.09, .0, length(g - (vec2(fract(h * 91.), fract(h * 37.)) - .5) * .6)) * vec3(.7, .8, 1);
  float m = length(p - vec2(.36, .68)); c += vec3(.95, .95, .85) * smoothstep(.115, .108, m) * (1. - .16 * smoothstep(.1, .0, length(p - vec2(.4, .7)))) + vec3(.2, .28, .42) * exp(-m * 5.);
  vec3 day = mix(vec3(1.5, .72, .38), vec3(.42, .62, .95), smoothstep(-.1, .9, p.y)) * .8 + vec3(1.1, .6, .25) * exp(-length(p - vec2(.5, .1)) * 3.); return mix(c, day, uDawn);
}
void main() {
  vec4 a = uInv * vec4(uv * 2. - 1., -1, 1), b = uInv * vec4(uv * 2. - 1., 1, 1); vec3 d = normalize(b.xyz / b.w - a.xyz / a.w), c = vec3(0);
  float toGlow = max(dot(d, normalize(uGlow - uEye)), 0.), toSun = max(dot(d, normalize(uSun - uEye)), 0.);
  if (uLand < 1.) {
    float t = (uWall.z - uEye.z) / min(d.z, -1e-3); vec3 p = uEye + d * t; vec2 w = (p.xy - uWall.xy) / uWall.w, g = w / vec2(1.9, 1.7); float col = floor(g.x); g.y += mod(col, 2.) * .5; vec2 i = floor(g), f = (fract(g) - .5) * vec2(1.9, 1.7); float h = hash(i + 40.);
    f = mat2(cos(h * 2. - 1.), sin(h * 2. - 1.), -sin(h * 2. - 1.), cos(h * 2. - 1.)) * f; float px = fwidth(w.y) + .002, gold = mod(i.x + i.y * 2., 3.) < 1. ? smoothstep(px, -px, max(length(f) - .3, .27 - length(f - vec2(.12, .06)))) : smoothstep(px, -px, -star(f, .24)); gold = max(gold, smoothstep(px, -px, length(fract(g + .5) - .5) * 1.8 - .035));
    c = mix(vec3(.022, .05, .085), vec3(.62, .4, .13), gold * .8); c *= .93 + .07 * sin(w.x * 60.) * smoothstep(.02, .005, px);
    vec3 l = uSun - p; float d2 = dot(l, l) / (uWall.w * uWall.w); vec3 pool = uSunCol * (3.2 / (2.2 + d2 * .22)) * mix(1., .18, uDawn); vec3 q = uGlow - p; pool += uGlowCol * .25 / (1. + dot(q, q) * .08);
    c *= pool * .55 + uSky * 1.1 + uDawn * vec3(.75, .7, .66);
    vec2 z = (w - vec2(-9.6, 1.6)) / vec2(4.4, 6.4); // window
    if (z.x > -.35 && z.x < 1.35 && z.y > -.14 && z.y < 1.2) { vec2 m = abs(fract(z * vec2(2, 3)) - .5); vec2 ed = min(z, 1. - z) * vec2(4.4, 6.4); float in_ = min(ed.x, ed.y);
      if (in_ > 0.) { c = night(z); float bar = max(smoothstep(.465, .475, m.x), smoothstep(.47, .48, m.y)); bar = max(bar, smoothstep(.24, .2, in_)); c = mix(c, vec3(.7, .66, .6) * (uSky * 1.6 + pool * .12 + uDawn * .5), bar); } else if (in_ > -.22) c = vec3(.72, .68, .62) * (uSky * 1.8 + pool * .2 + uDawn * .6);
      float side = abs(z.x - .5) * 2., hang = side - (.86 + .10 * sin(z.y * 4.)) ; if (hang > 0. && side < 1.68 && z.y < 1.12) { float fold = .5 + .5 * sin(z.x * 62. + sin(z.y * 5.) * 1.4); c = mix(vec3(.24, .035, .05), vec3(.62, .13, .12), fold) * (uSky * 1.2 + pool * .4 + uDawn * vec3(.9, .7, .5) * (.4 + fold)); } }
  }
  if (uLand > 0.) {
    float y = max(d.y, 0.); vec3 s = uFog + uGlowCol * uHaze.y * pow(toGlow, 24.); s = mix(s, uSky, smoothstep(0., .5, y)); s += uSunCol * (.06 * pow(toSun, 6.) + .4 * pow(toSun, 80.));
    s += .06 * vec3(.2, 1., .75) * pow(max(sin(d.x * 7. + sin(d.y * 9. + uTime * .2) * 1.6 + uTime * .11), 0.), 3.) * smoothstep(.05, .3, y) * smoothstep(.9, .3, y);
    vec2 g = d.xy / (.35 + abs(d.z)) * 9.; vec2 i = floor(g); for (int k = 0; k < 2; k++) { float h = hash(i + 9. * float(k)); vec2 f = fract(g) - .5 - (vec2(fract(h * 71.), fract(h * 33.)) - .5) * .5; float tw = .6 + .4 * sin(uTime * (1. + h * 2.) + h * 40.), r = .05 + .11 * fract(h * 17.); f = mat2(cos(uTime * .1 + h * 9.), sin(uTime * .1 + h * 9.), -sin(uTime * .1 + h * 9.), cos(uTime * .1 + h * 9.)) * f; float moon = max(length(f) - r * 1.5, r * 1.36 - length(f - r * vec2(.62, .3))), shape = h > .8 ? moon : -star(f, r);
      s += step(.6, h) * smoothstep(.012, -.012, shape) * tw * vec3(1., .56, .13) * smoothstep(.02, .25, y); g *= 1.9; i = floor(g); }
    c = mix(c, s, uLand);
  }
  o = vec4(mix(c, uFog + uGlowCol * uHaze.y * pow(toGlow, 24.), uCurl), 1);
}`;
const DOWN = HEAD + `uniform sampler2D X; uniform vec2 px; uniform float first; in vec2 uv; out vec4 o;
void main() { vec3 s = vec3(0); for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec3 c = textureLod(X, uv + (vec2(x, y) * 2. - 1.) * px, 0.).rgb; if (first > 0.) { c = min(c, vec3(12)); c *= smoothstep(.9, 2.6, max(c.r, max(c.g, c.b))); } s += c; } o = vec4(s * .25, 1); }`;
const UP = HEAD + `uniform sampler2D X; uniform vec2 px; in vec2 uv; out vec4 o; void main() { vec3 s = vec3(0); for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) s += textureLod(X, uv + vec2(x, y) * px, 0.).rgb * float((2 - abs(x)) * (2 - abs(y))); o = vec4(s / 16., 1); }`;
const TRAIL = HEAD + `uniform sampler2D X, Y; uniform vec4 k; in vec2 uv; out vec4 o; void main() { vec2 d = uv - .5; float c = cos(k.z), s = sin(k.z); vec3 old = textureLod(Y, .5 + mat2(c, s, -s, c) * d * k.y, 0.).rgb, now = textureLod(X, uv, 0.).rgb; o = vec4(mix(now, max(now * .4, old), k.x), 1); }`;
const FINAL = HEAD + `uniform sampler2D X, B; uniform vec4 k; uniform float white, vivid; in vec2 uv; out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main() {
  vec2 d = uv - .5; float r = dot(d, d); vec2 s = d * r * k.x; vec3 c = vec3(textureLod(X, uv + s, 0.).r, textureLod(X, uv, 0.).g, textureLod(X, uv - s, 0.).b) + textureLod(B, uv, 0.).rgb * .13;
  c *= 1. - r * .85; c = max(mix(vec3(dot(c, vec3(.3, .59, .11))), c, vivid), 0.) * k.y; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); c += (hash(gl_FragCoord.xy + k.z) - .5) * .022; o = vec4(mix(c * k.w, vec3(.95, .97, .93), white), 1);
}`;

const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
export const persp = (fov, aspect, n, f) => { const t = 1 / Math.tan(fov / 2); return new Float32Array([t / aspect, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]); };
export function look(e, at, roll = 0) {
  const sub = (a, b) => a.map((c, i) => c - b[i]), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nor = a => { const l = Math.hypot(...a) || 1; return a.map(c => c / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const z = nor(sub(e, at)), x = nor(cross([Math.sin(roll), Math.cos(roll), 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
}
function invert(m) { // general 4x4
  const inv = new Float32Array(16), a = Array.from({ length: 4 }, (_, r) => [m[r], m[4 + r], m[8 + r], m[12 + r], ...[0, 1, 2, 3].map(c => +(c === r))]);
  for (let c = 0; c < 4; c++) { let p = c; for (let r = c + 1; r < 4; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r; [a[c], a[p]] = [a[p], a[c]]; const d = a[c][c]; a[c] = a[c].map(v => v / d); for (let r = 0; r < 4; r++) if (r !== c) { const k = a[r][c]; a[r] = a[r].map((v, i) => v - k * a[c][i]); } }
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) inv[c * 4 + r] = a[r][4 + c]; return inv;
}

export function createScene(G, cotton, dreamTex) {
  const { gl } = G, prog = { quilt: G.program(GRID_VS(false), QUILT_FS, 'quilt'), quiltShade: G.program(GRID_VS(true), SHADOW_FS, 'quilt shadow'), thing: G.program(THING_VS(false), THING_FS(1), 'thing'), group: G.program(THING_VS(true), THING_FS(.42), 'group'), thingShade: G.program(THING_VS(false), SHADOW_FS, 'thing shadow'), groupShade: G.program(THING_VS(true), SHADOW_FS, 'group shadow'),
    sky: G.program(FULL.replace('0, 1);', '1, 1);'), SKY_FS, 'sky'), down: G.program(FULL, DOWN, 'down'), up: G.program(FULL, UP, 'up'), trail: G.program(FULL, TRAIL, 'trail'), final: G.program(FULL, FINAL, 'final') };
  const hdr = gl.getExtension('EXT_color_buffer_float') ? gl.R11F_G11F_B10F : gl.RGBA8;

  // the quilt: one grid, dense near the eye
  const NX = 260, NY = 250, grid = gl.createVertexArray(); { gl.bindVertexArray(grid); const v = new Float32Array((NX + 1) * (NY + 1) * 2), i = new Uint32Array(NX * NY * 6); let a = 0, b = 0;
    for (let y = 0; y <= NY; y++) for (let x = 0; x <= NX; x++) { v[a++] = x / NX * 2 - 1; v[a++] = y / NY; } for (let y = 0; y < NY; y++) for (let x = 0; x < NX; x++) { const k = y * (NX + 1) + x; i[b++] = k; i[b++] = k + 1; i[b++] = k + NX + 2; i[b++] = k; i[b++] = k + NX + 2; i[b++] = k + NX + 1; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW); gl.bindVertexArray(null); }
  const things = { soldier: soldier().upload(gl), ship: ship().upload(gl), house: house().upload(gl), tree: tree().upload(gl) }, group = [patient().upload(gl), bedhead().upload(gl)];

  // woven cotton: slope in rg, thickness of thread in b
  const weave = (() => { const n = 256, h = new Float32Array(n * n), d = new Uint8Array(n * n * 4), T = Math.PI * 2; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, warp = Array.from({ length: 32 }, () => .8 + rnd() * .4), weft = Array.from({ length: 32 }, () => .8 + rnd() * .4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = x >> 3, j = y >> 3, over = i + j & 1, a = Math.sin((x & 7) / 8 * Math.PI) * warp[i], b = Math.sin((y & 7) / 8 * Math.PI) * weft[j], q = Math.sin(((over ? y : x) / 8 % 1) * Math.PI); h[y * n + x] = (over ? a * (.6 + .4 * q) : b * (.6 + .4 * q)) + rnd() * .16 + .25 * Math.sin(x / n * T * 2 + Math.sin(y / n * T) * 2) * Math.sin(y / n * T * 3); }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const at = (a, b) => h[(b & 255) * n + (a & 255)], k = (y * n + x) * 4; d[k] = 127.5 + 90 * (at(x + 1, y) - at(x - 1, y)); d[k + 1] = 127.5 + 90 * (at(x, y + 1) - at(x, y - 1)); d[k + 2] = 60 + 135 * at(x, y); d[k + 3] = 255; }
    const t = G.texture(n, n, { data: d, wrap: gl.REPEAT, min: gl.LINEAR_MIPMAP_LINEAR, levels: 9 }); gl.generateMipmap(gl.TEXTURE_2D); return t; })();
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic'); for (const [t, lod, a] of [[cotton, 5, 8], [dreamTex, 4, 4], [weave, 9, 4]]) { gl.bindTexture(gl.TEXTURE_2D, t.id); gl.texParameterf(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, lod); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, a); }
  const SM = 1024, shade = G.texture(SM, SM, { internal: gl.DEPTH_COMPONENT24, filter: gl.LINEAR }); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); const shadeF = G.frame([], { depth: shade });

  let S = null; // everything that depends on the size of the window
  function resize(w, h) {
    if (S && S.w === w && S.h === h) return; if (S) { S.free.forEach(t => t.free()); [S.colour, S.depth].forEach(r => gl.deleteRenderbuffer(r)); gl.deleteFramebuffer(S.ms); }
    const free = [], tex = (a, b) => { const t = G.texture(Math.max(1, a), Math.max(1, b), { internal: hdr }), f = G.frame(t); free.push(t, f); return { t, f }; };
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), ms = gl.createFramebuffer(), colour = gl.createRenderbuffer(), depth = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, ms);
    gl.bindRenderbuffer(gl.RENDERBUFFER, colour); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, hdr, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, colour);
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
    S = { w, h, ms, colour, depth, free, main: tex(w, h), hist: [tex(w, h), tex(w, h)], turn: 0, bloom: [] }; for (let i = 0, a = w >> 1, b = h >> 1; i < 6 && b > 4; i++, a >>= 1, b >>= 1) S.bloom.push(tex(a, b));
  }

  function draw(s) {
    const land = { uBed: s.bed, uS: [s.land, s.sea, s.curl, s.breath], uV: [s.v, s.end, s.big, s.time], uHand: s.hands }, quiltU = [s.patch, s.q], gridU = [s.near, s.end - s.v + .9 * s.big, 1.5 + 2.2 * s.land, s.spread];
    const proj = persp(s.fov, S.w / S.h, .12, 420), VP = mul(proj, look(s.eye, s.aim, s.roll));
    const sunDist = Math.hypot(...s.sun.map((c, i) => c - s.focus[i])), sunVP = mul(persp(2 * Math.atan(s.reach / sunDist), 1, Math.max(.8, sunDist - s.reach * 1.6), sunDist + s.reach * 1.8), look(s.sun, s.focus)), groupU = [...s.group, s.big];
    const pictures = { uDream: dreamTex, uCotton: cotton, uFever: s.fever };
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);

    G.to(shadeF); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 3);
    G.use(prog.quiltShade, { ...land, ...pictures, uGrid: gridU, uQuilt: quiltU, uVP: sunVP }); gl.bindVertexArray(grid); gl.drawElements(gl.TRIANGLES, NX * NY * 6, gl.UNSIGNED_INT, 0);
    if (s.land < .5) { G.use(prog.groupShade, { uGroup: groupU, uVP: sunVP }); gl.bindVertexArray(group[0].vao); gl.vertexAttrib4f(5, 0, 0, 0, 1); gl.drawElementsInstanced(gl.TRIANGLES, group[0].n, gl.UNSIGNED_INT, 0, 1); }
    G.use(prog.thingShade, { ...land, uVP: sunVP }); for (const t of Object.values(things)) if (t.count) { gl.bindVertexArray(t.vao); gl.drawElementsInstanced(gl.TRIANGLES, t.n, gl.UNSIGNED_INT, 0, t.count); } gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.bindFramebuffer(gl.FRAMEBUFFER, S.ms); gl.viewport(0, 0, S.w, S.h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const light = { uEye: s.eye, uSun: s.sun, uSunCol: s.sunCol, uSky: s.sky, uLow: s.low, uFog: s.fog, uGlow: s.glow, uGlowCol: s.glowCol, uRim: s.rim, uHaze: s.haze, uShadow: sunVP, uShade: shade, uNear: 1 - s.land };
    const stuff = { ...light, ...pictures, uVP: VP, uLamp: s.lamp, uMercury: s.mercury, uScreen: s.screen };
    G.use(prog.thing, { ...stuff, ...land }); for (const t of Object.values(things)) if (t.count) { gl.bindVertexArray(t.vao); gl.drawElementsInstanced(gl.TRIANGLES, t.n, gl.UNSIGNED_INT, 0, t.count); }
    G.use(prog.quilt, { ...light, ...land, ...pictures, uWeave: weave, uStay: s.stay, uGrid: gridU, uQuilt: quiltU, uVP: VP }); gl.bindVertexArray(grid); gl.drawElements(gl.TRIANGLES, NX * NY * 6, gl.UNSIGNED_INT, 0);
    G.use(prog.group, { ...stuff, uGroup: groupU }); for (const m of group) { gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, 1); }
    gl.bindVertexArray(null); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
    G.use(prog.sky, { ...light, uInv: invert(VP), uWall: s.wall, uLand: s.open, uTime: s.time, uDawn: s.dawn, uLamp: s.lamp, uCurl: s.curl }); G.fill(); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.disable(gl.DEPTH_TEST);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, S.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, S.main.f.id); gl.blitFramebuffer(0, 0, S.w, S.h, 0, 0, S.w, S.h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    let pic = S.main; if (s.trail > .01) { const now = S.hist[S.turn], old = S.hist[S.turn ^= 1]; G.to(now.f); G.use(prog.trail, { X: S.main.t, Y: old.t, k: [S.warm ? s.trail : 0, .985, .004, 0] }); G.fill(); pic = now; S.warm = true; } else S.warm = false;
    let from = pic; S.bloom.forEach((b, i) => { G.to(b.f); G.use(prog.down, { X: from.t, px: [1 / from.t.w, 1 / from.t.h], first: +!i }); G.fill(); from = b; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = S.bloom.length - 1; i > 0; i--) { const b = S.bloom[i]; G.to(S.bloom[i - 1].f); G.use(prog.up, { X: b.t, px: [1 / b.t.w, 1 / b.t.h] }); G.fill(); } gl.disable(gl.BLEND);
    G.to(null); G.use(prog.final, { X: pic.t, B: S.bloom[0].t, k: [s.fringe, s.exposure, s.time * 61 % 97, s.fade], white: s.white, vivid: s.vivid }); G.fill();
  }
  function crowd(name, data, count) { const t = things[name]; t.count = count; if (count) { gl.bindBuffer(gl.ARRAY_BUFFER, t.inst); gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * 8), gl.DYNAMIC_DRAW); } }
  return { draw, resize, crowd, get done() { return Object.values(prog).every(p => p.done); } };
}
