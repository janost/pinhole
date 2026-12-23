// The worm. Its body is a tube round a row of points that the show lays out afresh every frame. Its head is a distance field, marched
// inside the small square of the picture that holds it, so it can sing.
import { WORLD, LIGHT, OUT } from './shaders.js';
export const RINGS = 420, ROUND = 26;

const BODY_VS = WORLD + `
layout(location=0) in vec2 aP; uniform sampler2D uPath; uniform vec3 uLamp; uniform int uPass; out vec3 vP, vN; out vec3 vQ;   // uPath rows: place and thickness; the body's own up and how far along; floor height
vec4 get(int i, int row) { return texelFetch(uPath, ivec2(clamp(i, 0, ${RINGS - 1}), row), 0); }
void main() {
  int i = int(aP.x); vec4 A = get(i, 0), U = get(i, 1); float fl = get(i, 2).x, a = aP.y * TAU; vec3 T = normalize(get(i + 1, 0).xyz - get(i - 1, 0).xyz + 1e-6), X = normalize(cross(T, U.xyz)), Y = cross(X, T);
  float seg = U.w * 3., ridge = abs(sin(seg * 3.14159)), r = A.w * (.86 + .16 * sqrt(ridge)); vec3 n = X * cos(a) + Y * sin(a);
  vec3 p = A.xyz + n * r; float tilt = cos(seg * 3.14159) * sign(sin(seg * 3.14159)) * .35 * (1. - ridge); vN = normalize(n - T * tilt); vQ = vec3(aP.y, U.w, 0.);
  if (uPass == 1) { p.z = 2. * fl - p.z; vN.z = -vN.z; }
  if (uPass == 2) { vec3 l = uLamp - p; p.xy -= l.xy / max(l.z, .25) * (p.z - fl); p.z = fl + .0004; }
  p = bend(p); vP = p; gl_Position = uVP * vec4(p, 1.);
}`;
/** The sequins, shared by the body and the head: q counts them round and along. */
const SKIN = `
uniform vec3 uCoat[3];
Stuff sequins(vec2 q, vec3 base, vec3 v, inout vec3 n, vec3 T, float size) {
  q.x += .5 * mod(floor(q.y), 2.); vec2 id = floor(q), f = fract(q) - vec2(.5, .62); float far = clamp(size * 1.4, 0., 1.), d = length(f), h = hash(id), g = hash(id + 7.3);
  vec3 B = normalize(cross(n, T)); vec3 m = normalize(n + (1. - far) * ((h - .5) * .5 * B + (g - .5) * .5 * T + (f.x * B + f.y * T) * .35)); float edge = mix(smoothstep(.62, .50, d), .8, far);
  float t = dot(m, v); vec3 film = mix(base, hue(t * 1.1 + h * .12 + uTime * .02), uStyle == 3 ? .02 : .22); n = m; vec3 col = film * mix(.35, 1., edge); return Stuff(col, .24 + .2 * far, .75, .8, vec3(0.)); }
vec3 coat(float a, float w) { float s = fract(w / 2.), z = abs(fract(a * 6.) - .5); vec3 c = mix(uCoat[0], uCoat[1], smoothstep(-.02, .02, z - .5 * abs(s * 2. - 1.) )); float ring = smoothstep(.06, .03, abs(fract(w * 3. + .5) - .5)); return mix(c, uCoat[2], ring); }`;
const BODY_FS = LIGHT + SKIN + OUT + `
in vec3 vP, vN, vQ; uniform int uPass; uniform float uLoud;
void main() {
  if (uPass == 2) { o = vec4(vec3(.3), 1.); return; }
  vec3 n = normalize(vN), v = normalize(uEye - vP), T = normalize(dFdx(vP) * dFdy(vQ.y) - dFdy(vP) * dFdx(vQ.y) + 1e-9); T = normalize(T - n * dot(T, n)); vec2 q = vec2(vQ.x * 44., vQ.y * 3. * 7.);
  float under = smoothstep(-.75, -.2, n.z); Stuff m = sequins(q, coat(vQ.x, vQ.y), v, n, T, max(fwidth(q.x), fwidth(q.y))); if (uUV > 1.5) { m.own = m.col * .5; m.col *= .4; }
  vec3 c = shine(vP, n, m, uLoud * .5, .25 + .75 * under); o = vec4(haze(c, vP), 1.);
}`;

/** The feather boa: rows of plumes standing on the neck. A vertex is [row, angle, along the plume, across it]. */
const BOA_VS = WORLD + `
layout(location=0) in vec4 aP; uniform sampler2D uPath; uniform float uLoud; out vec3 vP, vN; out vec3 vQ;
vec4 get(int i, int row) { return texelFetch(uPath, ivec2(i, row), 0); }
void main() {
  int i = 24 + int(aP.x) * 4; vec4 A = get(i, 0); vec3 T = normalize(get(i + 2, 0).xyz - get(i - 2, 0).xyz + 1e-6), X = normalize(cross(T, get(i, 1).xyz)), Y = cross(X, T); float r = A.w, a = aP.y * TAU, t = aP.z, h = fract(sin(aP.x * 91.7 + aP.y * 437.) * 43758.5);
  vec3 n = X * cos(a) + Y * sin(a), B = cross(T, n); float way = aP.x < 3. ? -1. : 1., q = t * (1.1 + .5 * h) + .16 * sin(uBeat * 3.1416 + a * 3. + aP.x) + .3 * uLoud, L = r * (1.0 + .5 * h);
  vec3 p = A.xyz + n * r * .82 + (n * sin(q) + T * way * (1. - cos(q)) * 1.3) * L * min(1., t * 1.3) + B * aP.w * r * .20 * (.25 + sin(3.1416 * min(1., t * .85 + .08))); vN = normalize(n * cos(q * .6) + T * way * .5 + B * aP.w * .5); vQ = vec3(t, aP.w, aP.x + h); vP = bend(p); gl_Position = uVP * vec4(vP, 1.);
}`;
const BOA_FS = LIGHT + OUT + `
in vec3 vP, vN, vQ; uniform vec3 uCoat[3]; uniform float uLoud;
void main() { vec3 n = normalize(vN); if (dot(n, uEye - vP) < 0.) n = -n; float barb = .7 + .3 * sin(vQ.y * 9. + vQ.x * 40.); vec3 c = mix(uCoat[2], uStyle == 3 ? uCoat[0] : vec3(1., .93, .86), smoothstep(.15, .95, vQ.x) * .85) * barb; Stuff m = Stuff(c, .8, 0., 1.5, c * (uUV > 1.5 ? .5 : .06)); o = vec4(haze(shine(vP, n, m, uLoud * .5, .30 + .70 * vQ.x), vP), 1.); }`;

const HEAD_VS = `uniform mat4 uVP; uniform vec3 uRight, uUp, uAt, uBack; uniform float uR; layout(location=0) in vec2 aP; out vec3 vP; void main() { vP = uAt + uBack * uR * 1.2 + (uRight * aP.x + uUp * aP.y) * uR * 2.15; gl_Position = uVP * vec4(vP, 1.); }`;
const HEAD_FS = LIGHT + SKIN + OUT + `
uniform mat4 uVP; uniform vec3 uAt, uAx, uAy, uAz, uNeck; uniform vec2 uLook; uniform float uR, uSing, uLid, uSmile, uLoud, uAwake; in vec3 vP;
float ball(vec3 p, vec3 r) { float k = length(p / r); return k * (k - 1.) / length(p / (r * r)); }
float join(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float rod(vec3 p, vec3 b, float r0, float r1) { float h = clamp(dot(p, b) / dot(b, b), 0., 1.); return length(p - b * h) - mix(r0, r1, h); }
/** Distance, and what is there: 0 coat, 1 lips, 2 inside of the mouth, 3 tongue, 4 eye, 5 lid, 6 crown, 7 teeth. The head looks along +y. */
vec2 field(vec3 p) {
  vec3 q = vec3(abs(p.x), p.yz); float d = ball(p, vec3(.98, .94, .90)); d = join(d, ball(q - vec3(.50, .46, -.30), vec3(.46, .44, .38)), .3); d = join(d, rod(p, uNeck * 1.8, .72, .80), .4);
  float gape = .05 + .40 * uSing, wide = .50 - .16 * uSing + .10 * uSmile; vec3 m = p - vec3(0., .90, -.36 - .10 * uSing); m.z -= uSmile * .55 * m.x * m.x; float hole = ball(m, vec3(wide, .62, gape)); vec2 r = vec2(d, 0.);
  float lip = length(vec2(length(vec2(m.x / wide, m.z / gape)) - 1., 0.) * min(wide, gape + .1)); float skin = d; d = max(d, -hole); r.x = d; if (hole < .03 && skin < -.02) r.y = 2.;
  float lips = length(vec2(hole * .95, skin + .015)) - (.075 + .02 * uSing); if (lips < r.x) r = vec2(join(lips, r.x, .05), 1.);
  float tong = ball(p - vec3(0., .52 + .10 * uSing, -.50 - .30 * uSing), vec3(.30, .36, .14)); if (tong < r.x) r = vec2(tong, 3.);
  float teeth = max(ball(m - vec3(0., -.26, gape * .92), vec3(wide * .72, .16, .10 + .03 * uSing)), -.5); if (teeth < r.x) r = vec2(teeth, 7.);
  vec3 e = q - vec3(.41, .50, .50); float eye = length(e) - .37; if (eye < r.x) r = vec2(eye, 4.);
  float c = cos(uLid), s = sin(uLid); vec3 l = e; l.yz = vec2(c * e.y - s * e.z, s * e.y + c * e.z); float lid = max(abs(length(e) - .405) - .028, -l.z - .26 * e.x); lid = join(lid, length(vec2(length(l.xy) - .42, l.z + .26 * e.x)) - .03, .04); if (lid < r.x) r = vec2(lid, 5.);
  vec3 k = p - vec3(.10, -.10, .86); k.xz = mat2(.985, -.17, .17, .985) * k.xz; float a = atan(k.y, k.x), R = length(k.xy), pt = abs(fract(a * 5. / 6.2832) - .5) * 2.; float band = max(abs(R - .33 - k.z * .22) - .026, abs(k.z - .10) - (.10 + .16 * (1. - pt))); band = min(band, length(vec3((pt - .0) * .2, R - .40, k.z - .37)) - .05); band = min(band, length(vec2(R - .34, k.z)) - .05); if (band * .7 < r.x) r = vec2(band * .7, 6.);
  return r;
}
void main() {
  mat3 W = mat3(uAx, uAy, uAz); vec3 ro = (uEye - uAt) * W / uR, rd = normalize(vP - uEye) * W, dir = normalize(vP - uEye); float b = dot(ro, rd), cc = dot(ro, ro) - 4.4, D = b * b - cc; if (D < 0.) discard;
  float t = max(-b - sqrt(D), 0.), end = -b + sqrt(D), px = fwidth(length(vP - uEye)) ; vec2 h = vec2(0.); bool hit = false;
  for (int i = 0; i < 56; i++) { h = field(ro + rd * t); if (h.x < .0025) { hit = true; break; } t += h.x * .88; if (t > end) break; } if (!hit) discard;
  vec3 p = ro + rd * t; vec2 e = vec2(.004, -.004); vec3 n = normalize(e.xyy * field(p + e.xyy).x + e.yyx * field(p + e.yyx).x + e.yxy * field(p + e.yxy).x + e.xxx * field(p + e.xxx).x);
  float ao = clamp(.35 + .65 * field(p + n * .22).x / .22, .15, 1.); int k = int(h.y + .5); vec3 w = uAt + W * p * uR, v = -dir; Stuff m; vec3 N = n; float ax = abs(p.x);
  if (k == 0) { float up = acos(clamp(p.z / length(p), -1., 1.)), az = atan(p.x, p.y); vec2 q = vec2(az * 18. * max(.35, sin(up)), up * 14.); vec3 T = normalize(cross(n, vec3(n.y, -n.x, .01))); vec3 col = mix(uCoat[0], uCoat[1], smoothstep(-.35, -.75, p.z)); col = mix(col, uCoat[2], smoothstep(.30, .12, length(p - vec3(sign(p.x) * .74, .66, -.22))) * .8); m = sequins(q, col, v * W, n, T, max(fwidth(q.x), fwidth(q.y)) < 3. ? .25 : 1.); if (uUV > 1.5) { m.own = m.col * .4; } }
  else if (k == 1) m = Stuff(vec3(.72, .0, .04), .18, 0., .5, vec3(0.)); else if (k == 2) m = Stuff(vec3(.10, .0, .015), .5, 0., 0., vec3(0.)); else if (k == 3) m = Stuff(vec3(.85, .16, .20), .28, 0., .5, vec3(0.)); else if (k == 7) m = Stuff(vec3(.96, .93, .85), .15, 0., 0., vec3(0.));
  else if (k == 6) m = Stuff(vec3(1., .72, .28), .2, 1., 0., vec3(0.));
  else if (k == 5) { float up = p.z - .5; m = Stuff(mix(vec3(.10, .55, .75), vec3(.55, .25, .85), smoothstep(.2, .45, up)), .3, .35, 1., vec3(0.)); vec3 E = vec3(ax, p.yz) - vec3(.41, .5, .5); if (length(E) > .425) m.col = mix(m.col, vec3(.01), step(.43, length(E))); }
  else { vec3 E = normalize(vec3(p.x - sign(p.x) * .41, p.y - .5, p.z - .5)), L = normalize(vec3(uLook.x, 1., uLook.y)); float r = acos(clamp(dot(E, L), -1., 1.)); vec3 iris = mix(vec3(.95, .55, .05), vec3(.15, .45, .05), smoothstep(.2, .46, r)) * (.7 + .3 * sin(atan(E.x - L.x, E.z - L.z) * 34.)); float f = fwidth(r) + .004;
    m = Stuff(mix(vec3(.96, .95, .90), iris, smoothstep(.47 + f, .47 - f, r)), .08, 0., 0., vec3(0.)); m.col = mix(m.col, vec3(.004), smoothstep(.25 + f, .25 - f, r)); m.col = mix(m.col, vec3(.02), smoothstep(f, 0., abs(r - .47)) * .7); m.own = vec3(1.) * step(.985, dot(E, normalize(L + vec3(-.24, .1, .28)))) + m.col * (uAwake + (uUV > 1.5 ? .25 : 0.)); ao = max(ao, .6); }
  vec3 c = shine(w, W * n, m, uLoud * .6, ao); o = vec4(haze(c, w), 1.); vec4 z = uVP * vec4(w, 1.); gl_FragDepth = z.z / z.w * .5 + .5;
}`;
export const WORM_SOURCES = { body: [BODY_VS, BODY_FS], boa: [BOA_VS, BOA_FS], head: [HEAD_VS, HEAD_FS] };
