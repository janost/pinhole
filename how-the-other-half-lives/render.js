// Draws the two countries, the sun between them, the air, and what a camera would make of it.
import { gl, caps, program, texture, framebuffer, target, into, drop, buffer, vao, screen, SCREEN, mul, perspective, view, FACES } from './gl.js';
import { EVERT, evert } from './evert.js';
import { paint, splat, HASH, PAVING } from './land.js';
import { shapes, settle, HOLE, random } from './town.js';

const CRUST = .011, SUN_R = .044;

/* ───────────── light ───────────── */
const LIGHT = /* glsl */`
uniform samplerCubeShadow uShade;
uniform vec3 uSun, uSunCol; uniform float uPower;
const vec3 STARS = vec3(.0105, .0165, .040);
uniform float uTick;
float grain(vec2 p) { return fract(uTick + 52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float shadeAt(vec3 L, float bias) {
  vec3 a = abs(L); float z = max(max(a.x, max(a.y, a.z)) - bias, .011), n = .01, f = 4.;
  return texture(uShade, vec4(L, .5 + .5 * ((f + n) / (f - n) - 2. * f * n / ((f - n) * z))));
}
// Sunlight arriving at p, with the penumbra of a sun that has some size.
float sunlit(vec3 p, float turn, float bias) {
  vec3 L = p - uSun, x = normalize(cross(L, abs(L.x) < abs(L.y) ? vec3(1, 0, 0) : vec3(0, 1, 0))), y = normalize(cross(L, x));
  float d = length(L), r = .006 + .007 * d, s = 0.;
  for (int i = 0; i < 8; i++) { float a = turn * 6.2832 + float(i) * 2.39996, k = r * sqrt((float(i) + .5) / 8.); s += shadeAt(L + k * (cos(a) * x + sin(a) * y), bias); }
  return s * .125;
}
// How open this place is to the sun, give or take ten degrees: what the lit ground round about will throw back.
float around(vec3 p, int taps) {
  vec3 L = p - uSun, x = normalize(cross(L, abs(L.x) < abs(L.y) ? vec3(1, 0, 0) : vec3(0, 1, 0))), y = normalize(cross(L, x));
  float d = length(L), s = 0.;
  for (int i = 0; i < taps; i++) { float a = float(i) * 2.39996, r = .13 + .10 * float(i) / float(taps); s += shadeAt(normalize(L / d + r * (cos(a) * x + sin(a) * y)) * d, .003); }
  return max(0., s / float(taps) - .25) * 1.333;
}
float reach(float d) { return uPower / (.12 + d * d); }
// col is the true colour. By starlight it is as good as grey.
vec3 light(int taps, vec3 col, vec3 n, vec3 p, vec3 flat_, vec3 up, float ease, float seep, float turn, float lamp, float shade, float through, float thin) {
  vec3 L = uSun - p; float d = length(L); L /= d;
  float grey = dot(col, vec3(.25, .6, .15)), nl = dot(n, L), sun = reach(d);
  float s = nl > -.35 ? sunlit(p + flat_ * .003, turn, nl > 0. ? ease : seep) : 0., open = around(p + flat_ * .006, taps), day = smoothstep(-.02, .14, dot(up, L)), wide = open * day; // no bounce from ground that is itself in the dark
  vec3 c = mix(vec3(grey), col, .12) * STARS * shade;
  c += col * uSunCol * sun * (max(nl, 0.) * s + wide * mix(.40, .22, nl * .5 + .5) * shade);
  c += col * uSunCol * vec3(1., .5, .2) * sun * max(-nl, 0.) * s * through;
  c += col * uSunCol * sun * open * (1. - day) * thin;
  c += mix(vec3(grey), col, .14) * vec3(1., .50, .16) * lamp;
  return c;
}`;

/* ───────────── where everything has got to ───────────── */
// Runs once per thing per frame; the results feed the shadows and the picture.
const MOVE = EVERT + LIGHT + /* glsl */`
uniform float uDt;
const float CRUST = ${CRUST};
float used(float was, float lit) { return clamp(was + (lit > was ? uDt / 1.6 : -uDt / 5.) * max(.12, abs(lit - was)), 0., 1.); }
float litNow(vec3 p, vec3 n) { vec3 L = uSun - p; float d = length(L); return shadeAt(-L, .005) * smoothstep(-.35, .1, dot(n, L / d)) * smoothstep(.02, .3, uPower / (.12 + d * d)); }`;

const GROUND_MOVE = MOVE + /* glsl */`
layout(location = 0) in vec3 aQ;
layout(location = 1) in vec2 aUsed;
out vec4 oPos, oNor; out vec2 oUsed;
void main() {
  vec3 n; float s;
  oPos = vec4(ground(aQ, n, s), s); oPos.w = s; oNor = vec4(n, 0);
  oUsed = vec2(used(aUsed.x, litNow(oPos.xyz + n * CRUST, n)), used(aUsed.y, litNow(oPos.xyz - n * CRUST, -n)));
}`;

const THING_MOVE = MOVE + /* glsl */`
layout(location = 0) in vec4 aQ;     // direction, lift
layout(location = 1) in vec4 aSize;
layout(location = 3) in vec4 aTurn;  // heading, -, side
layout(location = 4) in float aUsed;
uniform float uTime; uniform bool uWalk;
out vec4 oPos, oNor, oTan;
void main() {
  vec3 q = aQ.xyz; float yaw = aTurn.x, lift = aQ.w;
  vec3 e = dot(q.xy, q.xy) < 1e-12 ? vec3(0, 1, 0) : normalize(vec3(-q.y, q.x, 0)), n = cross(q, e);
  if (uWalk) {
    float pole = sign(aQ.w), ph = aQ.y, al;
    if (abs(aQ.w) < 1.5) { float t = abs(fract(aQ.x + uTime * aQ.z * .5) * 2. - 1.); al = mix(.12, .44, t); yaw = fract(aQ.x + uTime * aQ.z * .5) < .5 ? 1.5708 : -1.5708; }
    else { al = aQ.x; ph += uTime * aQ.z / al; yaw = aQ.z > 0. ? 0. : 3.1416; }
    q = vec3(sin(al) * cos(ph), sin(al) * sin(ph), pole * cos(al));
    e = vec3(-sin(ph), cos(ph), 0); n = cross(q, e) * -pole;
    lift = .0007 + .0006 * abs(sin(uTime * 7. + aSize.w * 40.)) * step(.001, abs(aQ.z));
  }
  vec3 d = cos(yaw) * e + sin(yaw) * n, no; float s;
  vec3 p = ground(q, no, s), t = evert(normalize(q + 3e-3 * d)) - evert(normalize(q - 3e-3 * d));
  no *= aTurn.z > .5 ? -1. : 1.;
  oNor = vec4(no, 0); oTan = vec4(normalize(t - no * dot(t, no)), s);
  p += no * (CRUST + lift);
  oPos = vec4(p, used(aUsed, litNow(p + no * .012, no)));
}`;

/* ───────────── shadows ───────────── */
const SHADE_GROUND = /* glsl */`
layout(location = 1) in vec4 aPos; layout(location = 2) in vec4 aNor;
uniform mat4 uProj; void main() { gl_Position = uProj * vec4(aPos.xyz, 1); }`;

const THING = /* glsl */`
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in float aPart;
layout(location = 3) in vec4 iPos; layout(location = 4) in vec4 iNor; layout(location = 5) in vec4 iTan;
layout(location = 6) in vec4 iSize; layout(location = 7) in vec4 iCol;
uniform float uTime, uHole; uniform int uShape;
vec3 local(out vec3 n) {
  vec3 p = aP; n = aN;
  if (uShape == 1) { p *= vec3(uHole, uHole, uHole); return p; }        // the well fits its hole
  if (uShape == 2) return p * iSize.x;                                   // derrick
  if (uShape == 3) {                                                     // rope and bucket
    float t = fract(uTime * .045 + iCol.w * .27), dip = smoothstep(.0, .4, t) - smoothstep(.55, .95, t), len = .25 + 1.35 * dip;
    float y = aP.y < 1. ? -aP.y * len : -len - (1. - (aP.y - 1.) / .24) * .17 + .0;
    return vec3(.66 + p.x + .03 * sin(uTime * .9 + iCol.w * 2.) * dip, .97 + (aP.y < 1. ? y : -len - (1.24 - aP.y) * .6), p.z) * iSize.x;
  }
  if (uShape == 4) {                                                     // flowers open for the sun
    float o = smoothstep(iSize.w * .5, iSize.w * .5 + .4, iPos.w);
    if (aPart > 7.5) { float r = length(aP.xz); p.xz *= mix(.22, 1., o); p.y = mix(.68 + r * .9, aP.y - .22 * r * o, o); }
    p.y *= mix(.6, 1., o);
    return p * iSize.xyz * mix(.55, 1., o);
  }
  p.xz *= iSize.xz;
  p.y = aP.y <= 1. && !(uShape == 0 && (aPart == 1. || aPart == 2. || aPart == 4.)) ? aP.y * iSize.y : iSize.y + (aP.y - 1.) * iSize.z * (iCol.w > .5 ? .22 : .82);
  n = normalize(n / vec3(iSize.x, aP.y > .99 ? iSize.z * .82 : iSize.y, iSize.z));
  return p;
}`;
const SHADE_THING = THING + /* glsl */`
uniform mat4 uProj;
void main() { vec3 n, p = local(n), z = cross(iTan.xyz, iNor.xyz); gl_Position = uProj * vec4(iPos.xyz + iTan.xyz * p.x + iNor.xyz * p.y + z * p.z, 1); }`;

/* ───────────── ground ───────────── */
const GROUND_VS = /* glsl */`
layout(location = 0) in vec3 aQ; layout(location = 1) in vec4 aPos; layout(location = 2) in vec4 aNor; layout(location = 3) in vec2 aUsed;
uniform mat4 uProj; uniform float uSide; uniform samplerCube uRelief;
out vec3 q, vP, vN; out float vStretch, vUsed;
invariant gl_Position;
void main() {
  q = aQ; vStretch = aPos.w; vN = uSide < .5 ? aNor.xyz : -aNor.xyz; vUsed = uSide < .5 ? aUsed.x : aUsed.y;
  float al = length(aQ.xy);
  vP = aPos.xyz + vN * (${CRUST} + textureLod(uRelief, aQ, 0.).r * smoothstep(.13, .2, al));
  gl_Position = uProj * vec4(vP, 1);
}`;
const GROUND_FS = LIGHT + HASH + PAVING + /* glsl */`
in vec3 q, vP, vN; in float vStretch, vUsed;
uniform samplerCube uRelief, uAlbedo, uPools; uniform vec3 uEye; uniform float uSide, uTime;
out vec4 o;
void main() {
  vec3 p = normalize(q), V = uEye - vP; float dist = length(V); V /= dist;
  vec4 A = texture(uAlbedo, p); vec3 pool = texture(uPools, p).rgb, c = A.rgb;
  float al = length(p.xy), near = smoothstep(.9, .12, dist), wat = A.a;
  if (al < .1365 && dist < 1.) c = mix(paving(p, al, uSide), c, smoothstep(.5, 1., dist));
  // hills, and close by the stones and tussocks
  float h = texture(uRelief, p).r * smoothstep(.13, .2, al);
  float tuft = near > 0. ? noise(p * 700.) * .6 + noise(p * 1900.) * .4 : .5;
  c *= mix(1., .72 + .56 * tuft, near * (1. - wat));
  h += .0006 * near * tuft * (1. - wat) * smoothstep(.13, .15, al);
  if (wat > .01) h += .0006 * wat * noise(p * 160. + vec3(0, uTime * .5, uTime * .3));
  vec3 dx = dFdx(vP), dy = dFdy(vP), n = normalize(vN), r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1), hx = dFdx(h), hy = dFdy(h);
  if (abs(det) > 1e-12) { vec3 g = (hx * r1 + hy * r2) / det; n = normalize(n - g * min(1., 1.4 / max(.001, length(g)))); }
  float turn = grain(gl_FragCoord.xy), dark = 1. - vUsed;
  float lamp = pool.r * smoothstep(.25, .8, dark) * .42;
  // where the ground is stretched the sun shows through it, as through a lampshade
  float thin = smoothstep(1.15, 2.2, vStretch);
  vec3 col = light(11, c, n, vP, normalize(vN), normalize(vN), .004, .05, turn, lamp, 1. - .62 * pool.g, .02 + .4 * thin, .34 * thin);
  if (wat > .01) {
    vec3 L = normalize(uSun - vP), H = normalize(L + V);
    float fr = .03 + .97 * pow(1. - max(dot(n, V), 0.), 5.);
    col += wat * uSunCol * reach(length(uSun - vP)) * pow(max(dot(n, H), 0.), 240.) * (.5 + 14. * fr) * shadeAt(vP - uSun, .004);
    // the sky, upside down
    vec3 rd = reflect(-V, normalize(vN + (n - normalize(vN)) * .25)), cell = floor(rd * 46.), h3 = hash3(cell);
    float star = step(.80, h3.x) * smoothstep(.34, .0, length(fract(rd * 46.) - .3 - .4 * h3.yzx)) * h3.y;
    col += wat * (1. - vUsed) * (fr * STARS * 3. + STARS * star * 9. * (.4 + fr));
  }
  col += STARS * 1.1 * pow(1. - abs(dot(normalize(vN), V)), 3.);
  o = vec4(col, 1. / dist);
}`;

/* ───────────── things ───────────── */
const THING_VS = THING + /* glsl */`
uniform mat4 uProj; uniform vec3 uEye;
// centroid, or slivers seen edge on would be lit as if they were somewhere else
centroid out vec3 vP, vN, vL; flat out vec3 vLN, vCol, vUp, vSize; flat out float vPart, vUsed, vSeed;
void main() {
  vec3 n, p = local(n), z = cross(iTan.xyz, iNor.xyz);
  vP = iPos.xyz + iTan.xyz * p.x + iNor.xyz * p.y + z * p.z;
  vN = iTan.xyz * n.x + iNor.xyz * n.y + z * n.z;
  vL = p; vLN = aN; vPart = aPart; vUsed = iPos.w; vSeed = iSize.w; vSize = iSize.xyz;
  vCol = iCol.rgb; vUp = iNor.xyz;
  gl_Position = uProj * vec4(vP, 1);
}`;
const THING_FS = LIGHT + HASH + /* glsl */`
centroid in vec3 vP, vN, vL; flat in vec3 vLN, vCol, vUp, vSize; flat in float vPart, vUsed, vSeed;
uniform vec3 uEye; uniform float uSide, uTime; uniform int uShape;
out vec4 o;
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  int part = int(vPart + .5);
  vec3 V = uEye - vP, n = vN / max(length(vN), 1e-5), c = vCol, glow = vec3(0); float dist = length(V); V /= dist;
  if (dot(n, V) < 0. && part != 1) n = -n;
  float dark = 1. - vUsed, through = .0, shade = 1., s2 = fract(vSeed * 17.31), s3 = fract(vSeed * 91.7);
  float on = smoothstep(.15 + .55 * s2, .25 + .6 * s2, dark);
  vec3 fire = mix(vec3(1., .50, .16), vec3(1., .66, .30), s3);
  if (part == 0) {
    shade = mix(.72, 1., smoothstep(0., .012, vL.y));
    if (uShape == 0 || uShape == 5) {
      // windows
      bool end = abs(vLN.x) > .5; float along = end ? vL.z : vL.x, wide = end ? vSize.z : vSize.x;
      float cols = max(1., floor(wide / .0078)), rows = max(1., floor(vSize.y / .0105));
      vec2 g = vec2((along / wide + .5) * cols, vL.y / vSize.y * rows), id = floor(g), f = fract(g);
      if (vL.y > vSize.y) { id = vec2(7, 9); f = vec2(along / wide + .5, (vL.y - vSize.y) / vSize.z * 1.6); }
      float h = hash3(vec3(id, floor(vSeed * 900.) + (vLN.x + vLN.z * 2.) * 10. + 50.)).x;
      vec2 a = abs(f - vec2(.5, .52)); float px = fwidth(g.x) + 1e-4;
      bool door = id.y == 0. && id.x == floor(cols * .5) && !end;
      vec2 half_ = door ? vec2(.24, .40) : vec2(.20, .25); if (door) a = abs(f - vec2(.5, .38));
      float w = smoothstep(half_.x + px * .5, half_.x - px * .5, a.x) * smoothstep(half_.y + px * .5, half_.y - px * .5, a.y);
      float bars = door ? 1. : smoothstep(.0, .035 + px, min(abs(f.x - .5), abs(f.y - .54) * .8));
      if (id.y < rows && w > 0.) {
        vec3 frame = uSide < .5 ? vCol.brg : lin(vec3(.18, .42, .62)) * (.7 + .6 * s2);
        bool lit = h < .62 && !door;
        c = mix(c, door ? frame * .8 : uSide < .5 ? vec3(.03, .03, .05) : mix(frame, vec3(.05, .07, .10), step(.35, h)), w);
        glow += lit ? fire * w * mix(.25, 1., bars) * .85 * on : vec3(0);
      }
      float sill = smoothstep(half_.x + .12, half_.x + .10, a.x) * smoothstep(half_.y + .12, half_.y + .10, a.y) * (1. - w);
      if (!door && id.y < rows) c = mix(c, c * .5 + .4, sill * .6);
    }
  } else if (part == 1) {
    c = uSide < .5 ? mix(vCol.gbr, vec3(dot(vCol, vec3(.33))), .1) : uShape == 5 ? lin(vec3(.16, .40, .66)) : lin(vec3(.86, .52, .36)) * (.8 + .4 * s2);
    float rows = vL.y / max(vSize.z, .012) * 14.; vec2 t = vec2((abs(vLN.x) > .5 ? vL.z : vL.x) / .0021 + .5 * floor(rows), rows);
    c *= .78 + .34 * smoothstep(0., .5, fract(t.y)) - .12 * step(.88, fract(t.x));
  } else if (part == 2) c = uShape == 1 ? vCol * (.7 + .5 * hash3(vec3(floor(atan(vL.z, vL.x) * 4.77 + 60.), floor(vL.y * 130.), 3)).x) : uShape == 0 ? vec3(.35, .27, .24) : vec3(.93, .90, .84);
  else if (part == 3) { shade = mix(.5, 1.05, smoothstep(0., .7, vL.y / max(vSize.y, .001))); c *= .75 + .5 * s2; through = .55; }
  else if (part == 4) c = uShape == 2 || uShape == 3 ? vCol : vec3(.20, .12, .08);
  else if (part == 5) { c = vec3(.5, .4, .25); glow = fire * on * 2.6; }
  else if (part == 6) c = vec3(.06, .08, .10);
  else if (part == 7) through = .4;
  else if (part == 8) { through = .7; c *= mix(.75, 1.15, s2); }
  else if (part == 9) {
    // outside they carry light, inside they carry dark
    float lit = uSide < .5 ? smoothstep(.3, .7, dark) : 0.;
    c = uSide < .5 ? vec3(.45, .25, .12) : mix(vec3(.004, .005, .02), vec3(.45, .30, .18), smoothstep(.4, .8, dark));
    glow = vec3(1., .72, .36) * lit * (uShape == 3 ? 3. : 2.6);
  } else if (part == 10) c = lin(vec3(.93, .70, .55)) * mix(.45, 1., s3);
  vec3 col = light(5, c, n, vP, n, vUp, .001, -.003, grain(gl_FragCoord.xy), .16 * on * exp(-vL.y * 70.), shade, through, 0.) + glow;
  o = vec4(col, 1. / dist);
}`;

/* ───────────── lights far away ───────────── */
const SPARK_VS = /* glsl */`
layout(location = 3) in vec4 iPos; layout(location = 4) in vec4 iNor; layout(location = 6) in vec4 iSize; layout(location = 7) in vec4 iCol;
uniform mat4 uProj; uniform vec3 uEye; uniform float uPx, uHigh, uWorld, uGain, uDark;
out vec3 vCol;
void main() {
  vec3 p = iPos.xyz + iNor.xyz * (iSize.y * uHigh); float d = distance(p, uEye), s2 = fract(iSize.w * 17.31), s3 = fract(iSize.w * 91.7);
  p += (uEye - p) / d * .006;
  float on = uDark > 0. ? iPos.w : smoothstep(.15 + .55 * s2, .25 + .6 * s2, 1. - iPos.w), px = uWorld * uPx / d;
  float size = clamp(px, 2.2, 90.);
  vCol = (uDark > 0. ? vec3(uGain) : mix(vec3(1., .46, .13), vec3(1., .70, .34), s3) * uGain) * on * min(1., (px * px) / (size * size)) * mix(1., .16, smoothstep(12., 60., px)) * smoothstep(-.1, .25, dot(normalize(uEye - p), iNor.xyz) + .15);
  gl_Position = uProj * vec4(p, 1); gl_PointSize = size;
  if (on < .01) gl_Position = vec4(9, 9, 9, 1);
}`;
const SPARK_FS = `in vec3 vCol; out vec4 o; void main() { float r = length(gl_PointCoord * 2. - 1.), k = max(0., 1. - r); o = vec4(vCol * (k * k * k + .8 * smoothstep(.35, .0, r)), 0); }`;

const STAR_VS = /* glsl */`
layout(location = 0) in vec4 aStar; uniform mat4 uProj; uniform float uPx, uTime; uniform vec3 uEye; out vec3 vCol;
void main() {
  gl_Position = (uProj * vec4(uEye + aStar.xyz, 1)).xyww; gl_Position.z *= .99999;
  float m = aStar.w, t = fract(m * 913.7); gl_PointSize = (1.6 + 2.6 * m * m * m) * uPx;
  vCol = mix(vec3(.65, .78, 1.), vec3(1., .80, .60), t * t) * (.05 + .9 * pow(m, 5.)) * (.85 + .15 * sin(uTime * (1. + 3. * t) + t * 90.));
}`;
const STAR_FS = `in vec3 vCol; out vec4 o; void main() { float r = length(gl_PointCoord * 2. - 1.); o = vec4(vCol * exp(-r * r * 4.) * smoothstep(1., .7, r), 0); }`;

const SKY_FS = HASH + /* glsl */`
in vec2 uv; uniform mat4 uInv; out vec4 o;
void main() {
  vec4 a = uInv * vec4(uv * 2. - 1., 1, 1); vec3 d = normalize(a.xyz);
  float b = dot(d, normalize(vec3(.5, -.62, .6))), n = fbm(d * 4. + 9.), m = fbm(d * 11. + 30.);
  float way = exp(-b * b * 14.) * smoothstep(.3, .75, n) * (1. - .75 * smoothstep(.45, .7, m) * exp(-b * b * 90.));
  o = vec4(vec3(.0012, .0018, .0042) + way * vec3(.006, .0075, .015) + way * way * vec3(.009, .005, .005), 0);
}`;

const BACKDROP_FS = `in vec2 uv; uniform mat4 uInv; uniform samplerCube uSky; out vec4 o; void main() { o = vec4(texture(uSky, (uInv * vec4(uv * 2. - 1., 1, 1)).xyz).rgb, 0); }`;

const SUN_VS = /* glsl */`
layout(location = 0) in vec3 aP; uniform mat4 uProj; uniform vec3 uSun; out vec3 n, vP;
void main() { n = aP; vP = uSun + aP * ${SUN_R}; gl_Position = uProj * vec4(vP, 1); }`;
const SUN_FS = HASH + /* glsl */`
in vec3 n, vP; uniform vec3 uEye, uSunCol; uniform float uTime, uPower; out vec4 o;
void main() {
  vec3 V = uEye - vP; float d = length(V), m = max(dot(normalize(n), V / d), 0.), g = fbm(normalize(n) * 9. + vec3(0, 0, uTime * .12));
  o = vec4(uSunCol * mix(vec3(1., .55, .22), vec3(1.), m) * (.4 + .6 * m) * (.75 + .7 * g) * 34. * uPower, 1. / d);
}`;

/* ───────────── birds, who had not been told ───────────── */
const BIRD_VS = LIGHT + HASH + /* glsl */`
uniform mat4 uProj; uniform vec3 uFlock, uEye; uniform float uTime; out vec3 vCol, vP;
void main() {
  // uFlock: height of the square, seconds since they were startled, size
  int b = gl_VertexID / 9, c = gl_VertexID % 9; vec3 h = hash3(vec3(b, 3, 9)), k = hash3(vec3(b, 5, 2));
  float t = max(0., uFlock.y - h.x * 3.), up = 1. - exp(-t * .16), way = h.y < .8 ? 1. : -1., sp = (.55 + .5 * k.x) * way;
  float r = mix(.085, .10 + .13 * h.z, up), a = h.y * 40. + uTime * sp * .7, y = .02 + up * (.10 + .42 * k.y) + .012 * sin(uTime * (1. + k.z) + h.x * 30.);
  vec3 o = vec3(r * cos(a), r * sin(a), uFlock.x + y), f = normalize(vec3(-sin(a) * way, cos(a) * way, .35 * (1. - up))), l = normalize(cross(vec3(0, 0, 1), f)), u = cross(f, l);
  float beat = sin(uTime * (17. + 6. * k.z) + h.x * 50.) * mix(1., .55, up), s = .0066 * uFlock.z * (.8 + .5 * k.x) * step(.001, t);
  vec3 q = c < 3 ? vec3[](vec3(.5, 0, 0), vec3(-.35, .1, 0), vec3(-.1, 1., 0))[c] : c < 6 ? vec3[](vec3(.5, 0, 0), vec3(-.1, -1., 0), vec3(-.35, -.1, 0))[c - 3] : vec3[](vec3(.7, 0, .05), vec3(-.75, .16, 0), vec3(-.75, -.16, 0))[c - 6];
  q.z += abs(q.y) * beat * .8; s *= smoothstep(.05, .16, distance(o, uEye));
  vP = o + (f * q.x + l * q.y + u * q.z) * s; float d2 = dot(vP - uSun, vP - uSun);
  vCol = mix(vec3(1.), vec3(1., .82, .7), k.z) * uSunCol * uPower / (.12 + d2) * (c < 6 ? .34 + .16 * beat : .26) * (.05 + .95 * shadeAt(vP - uSun, .004));
  gl_Position = uFlock.z < .01 ? vec4(9, 9, 9, 1) : uProj * vec4(vP, 1);
}`;
const BIRD_FS = `in vec3 vCol, vP; uniform vec3 uEye; out vec4 o; void main() { o = vec4(vCol, 1. / distance(vP, uEye)); }`;
// Dust in the two beams.
const MOTE_VS = HASH + /* glsl */`
uniform mat4 uProj; uniform vec3 uEye, uMotes; uniform float uTime, uPx, uHole; out vec3 vCol;
void main() {
  vec3 h = hash3(vec3(gl_VertexID, 1, 7)), k = hash3(vec3(gl_VertexID, 8, 4)); float top = gl_VertexID % 2 == 0 ? 1. : -1., y = fract(h.x + uTime * (.010 + .012 * k.x));
  float a = h.y * 6.2832 + uTime * .1 * (k.y - .5), r = uHole * .95 * sqrt(h.z) * (1. + y * .5);
  vec3 p = vec3(r * cos(a) + .006 * sin(uTime * .7 + k.z * 40.), r * sin(a) + .006 * cos(uTime * .6 + k.x * 40.), top * (uMotes.x + y * .55));
  float d = distance(p, uEye), px = .0042 * uPx / d, s = clamp(px, 1.5, 12.);
  vCol = vec3(1., .72, .36) * uMotes.y * smoothstep(0., .08, y) * (1. - y) * (.5 + .5 * sin(uTime * 2. * k.y + k.z * 60.)) * min(1., px * px / (s * s));
  gl_PointSize = s; gl_Position = uMotes.y < .01 ? vec4(9, 9, 9, 1) : uProj * vec4(p, 1);
}`;

/* ───────────── air ───────────── */
const AIR_FS = LIGHT + /* glsl */`
in vec2 uv; uniform sampler2D uScene; uniform mat4 uInv; uniform vec3 uEye; uniform float uAir, uBlue;
out vec4 o;
void main() {
  vec4 a = uInv * vec4(uv * 2. - 1., 1, 1); vec3 d = normalize(a.xyz);
  float inv = textureLod(uScene, uv, 0.).a, far = inv > 0. ? 1. / inv : 99.;
  // the air fills a ball a little larger than the world
  float R = 1.75, b = dot(uEye, d), disc = b * b - dot(uEye, uEye) + R * R;
  o = vec4(0);
  if (disc < 0.) return;
  float t0 = max(0., -b - sqrt(disc)), t1 = min(far, -b + sqrt(disc));
  if (t1 <= t0) return;
  // steps are packed towards the sun
  vec3 toSun = uSun - uEye; float mid = dot(toSun, d), D = sqrt(max(dot(toSun, toSun) - mid * mid, 1e-5)) + .03;
  float A = atan((t0 - mid) / D), B = atan((t1 - mid) / D), g = grain(gl_FragCoord.xy);
  vec3 sum = vec3(0); const int N = 26;
  for (int i = 0; i < N; i++) {
    float th = mix(A, B, (float(i) + g) / float(N)), t = mid + D * tan(th);
    vec3 p = uEye + d * t, L = p - uSun; float r2 = dot(L, L), w = (D * D + (t - mid) * (t - mid)) / D * (B - A) / float(N);
    float out_ = length(p), rho = smoothstep(R, 1.05, out_) * exp(-max(0., out_ - 1.) * 2.4), lit = shadeAt(L, .0), mu = dot(d, L) / sqrt(r2 + 1e-6);
    float mie = .28 / pow(1.3 + 1.1 * mu, 1.5);
    sum += w * rho * lit * uPower / (.02 + r2) * (uSunCol * vec3(1., .65, .31) * mie + vec3(.20, .36, .62) * uBlue);
  }
  o = vec4(sum * uAir, 1);
}`;
const AIRBLUR_FS = /* glsl */`
in vec2 uv; uniform sampler2D uTex, uScene; uniform vec2 uStep; out vec4 o;
void main() {
  float z = textureLod(uScene, uv, 0.).a; vec4 s = vec4(0); float k = 0.;
  for (int i = -3; i <= 3; i++) { vec2 u = uv + float(i) * uStep; float w = exp(-float(i * i) * .16) * exp(-abs(textureLod(uScene, u, 0.).a - z) / (.06 * z + .02)); s += w * textureLod(uTex, u, 0.); k += w; }
  o = s / k;
}`;

/* ───────────── the camera ───────────── */
const JOIN_FS = /* glsl */`
in vec2 uv; uniform sampler2D uScene, uAirTex; uniform float uHaze; out vec4 o;
void main() { vec4 s = texture(uScene, uv); float d = s.a > 0. ? 1. / s.a : 6.; vec3 a = texture(uAirTex, uv).rgb; o = vec4(min(s.rgb, 200.) * exp(-min(d, 4.) * uHaze * vec3(.7, .9, 1.2)) + a, s.a); }`;
const BLUR_FS = /* glsl */`
in vec2 uv; uniform sampler2D uTex; uniform vec2 uPix; uniform float uFocus, uBlur, uAspect, uTall; out vec4 o;
float coc(float z) { return z <= 0. ? 0. : clamp(abs(z - uFocus) / max(uFocus, .02) * uBlur, 0., 1.); }
void main() {
  vec4 c = textureLod(uTex, uv, 0.); float mine = coc(c.a), R = .011, lod = clamp(log2(R * uTall * mine * .42), 0., 4.); vec3 s = c.rgb; float k = 1.; o = c;
  if (mine * R * uTall < .7) { o.a = mine; return; }
  for (int i = 0; i < 26; i++) {
    float r = sqrt((float(i) + .5) / 26.), a = float(i) * 2.39996; vec2 u = uv + r * R * vec2(cos(a) / uAspect, sin(a));
    vec4 q = textureLod(uTex, u, lod); float cq = coc(q.a); if (q.a < c.a) cq = min(cq, mine);
    float w = smoothstep(r - .12, r + .05, cq); s += min(q.rgb, 40.) * w; k += w;
  }
  o = vec4(s / k, mine);
}`;
const DOWN_FS = /* glsl */`
in vec2 uv; uniform sampler2D uTex; uniform vec2 uPix; uniform float uFirst; out vec4 o;
vec3 t(float x, float y) { vec3 c = textureLod(uTex, uv + vec2(x, y) * uPix, 0.).rgb; return uFirst > .5 ? c / (1. + .04 * dot(c, vec3(.3, .6, .1))) : c; }
void main() {
  vec3 c = t(0., 0.) * .125 + (t(-1., -1.) + t(1., -1.) + t(-1., 1.) + t(1., 1.)) * .125 + (t(-2., -2.) + t(2., -2.) + t(-2., 2.) + t(2., 2.)) * .03125 + (t(-2., 0.) + t(2., 0.) + t(0., 2.) + t(0., -2.)) * .0625;
  o = vec4(c, 1);
}`;
const UP_FS = /* glsl */`
in vec2 uv; uniform sampler2D uTex; uniform vec2 uPix; uniform float uGain; out vec4 o;
void main() { vec3 c = vec3(0); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) c += textureLod(uTex, uv + vec2(x, y) * uPix, 0.).rgb * float((2 - abs(x)) * (2 - abs(y))) / 16.; o = vec4(c * uGain, 1); }`;
const METER_FS = /* glsl */`
in vec2 uv; uniform sampler2D uTex; out vec4 o;
void main() { float s = 0., k = 0.; for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec3 c = textureLod(uTex, uv + (vec2(x, y) - 1.5) / 128., 0.).rgb; float l = dot(c, vec3(.2, .7, .1)), w = smoothstep(.0012, .006, l); s += w * log(min(l, 6.) + 1e-4); k += w; } vec2 m = uv - .5; float c = exp(-dot(m, m) * 5.); o = vec4(s * c, k * c, 0, 1); }`;
const ADAPT_FS = /* glsl */`
uniform sampler2D uTex, uOld; uniform float uDt, uKey; uniform vec2 uRange; out vec4 o;
void main() {
  vec4 m = textureLod(uTex, vec2(.5), 9.); float want = m.g > .02 ? clamp(uKey / exp(m.r / m.g), uRange.x, uRange.y) : uRange.y, old = texelFetch(uOld, ivec2(0), 0).r;
  float k = old <= 0. ? 1. : 1. - exp(-uDt * (want < old ? 1.5 : .8)); o = vec4(old <= 0. ? want : exp(mix(log(old), log(want), k)), 0, 0, 1);
}`;
const PRINT_FS = /* glsl */`
in vec2 uv; uniform sampler2D uTex, uBloom, uEv; uniform float uTime; out vec4 o;
vec3 film(vec3 x) {
  // ACES, fitted
  x = mat3(.59719, .076, .0284, .35458, .90834, .13383, .04823, .01566, .83777) * x;
  x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081);
  return clamp(mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602) * x, 0., 1.);
}
void main() {
  vec2 m = uv - .5; vec4 s = texture(uTex, uv); float ev = texelFetch(uEv, ivec2(0), 0).r;
  vec3 c = mix(s.rgb, texture(uBloom, uv).rgb, .085) + texture(uBloom, uv).rgb * .035;
  c *= ev * (1. - .5 * dot(m, m) * 1.4);
  c = film(c * 1.35);
  float g = dot(c, vec3(.3, .6, .1)); c = mix(vec3(g), c, 1.12);
  c = pow(max(c, 0.), vec3(1. / 2.2));
  float n = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5;
  o = vec4((c + n * .022 * (1. - .6 * g)), 1);
}`;

const SHAPE = { well: 1, derrick: 2, bucket: 3, flower: 4, chapel: 5, house: 0, sundial: 2 };

export class World {
  constructor(opts) { Object.assign(this, { amount: 1, faces: 1024, shade: 1024, cols: 512, rows: 160 }, opts); }

  // Built in steps so the page can breathe between them.
  *build() {
    const P = (vs, fs, name, out) => program(vs, fs, { name, out });
    this.p = {
      groundMove: P(GROUND_MOVE, null, 'ground move', ['oPos', 'oNor', 'oUsed']), thingMove: P(THING_MOVE, null, 'thing move', ['oPos', 'oNor', 'oTan']),
      shadeGround: P(SHADE_GROUND, null, 'shade ground'), shadeThing: P(SHADE_THING, null, 'shade thing'),
      ground: P(GROUND_VS, GROUND_FS, 'ground'), thing: P(THING_VS, THING_FS, 'thing'), spark: P(SPARK_VS, SPARK_FS, 'spark'), star: P(STAR_VS, STAR_FS, 'star'), bird: P(BIRD_VS, BIRD_FS, 'bird'), mote: P(MOTE_VS, STAR_FS, 'mote'),
      sky: P(SCREEN, SKY_FS, 'sky'), backdrop: P(SCREEN, BACKDROP_FS, 'backdrop'), depth: P(GROUND_VS, null, 'depth'), sun: P(SUN_VS, SUN_FS, 'sun'), air: P(SCREEN, AIR_FS, 'air'), airBlur: P(SCREEN, AIRBLUR_FS, 'air blur'), join: P(SCREEN, JOIN_FS, 'join'),
      blur: P(SCREEN, BLUR_FS, 'blur'), down: P(SCREEN, DOWN_FS, 'down'), up: P(SCREEN, UP_FS, 'up'), meter: P(SCREEN, METER_FS, 'meter'), adapt: P(SCREEN, ADAPT_FS, 'adapt'), print: P(SCREEN, PRINT_FS, 'print'),
    };
    yield;
    this.lands = paint(this.faces);
    yield;
    const { out, spots, folk } = settle(this.lands, this.amount);
    yield;
    this.pools = spots.map(s => splat(this.faces, new Float32Array(s), view, buffer, vao));
    yield;
    this.makeGround();
    this.things = [];
    for (const [name, sides] of Object.entries(out)) sides.forEach((list, side) => { if (list.length) this.things.push(this.makeThing(name, side, list)); });
    folk.forEach((list, side) => this.things.push(this.makeThing('person', side, list, true)));
    yield;
    this.makeSky();
    this.shadeTex = texture(this.shade, this.shade, gl.DEPTH_COMPONENT32F, { cube: true });
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    this.shadeFbo = FACES.map((_, i) => { const f = framebuffer(this.shadeTex, gl.DEPTH_ATTACHMENT, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return f; });
    this.meter = target(32, 32, gl.RGBA16F, { mips: true });
    this.ev = [target(1, 1), target(1, 1)];
    for (const e of this.ev) { into(e); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    this.feedback = gl.createTransformFeedback();
    this.flip = 0; this.frame = 0;
  }

  // A grid of rings from the lip of one well to the lip of the other.
  makeGround() {
    const { cols, rows } = this, n = rows * 2, q = [], idx = [], coarse = [];
    for (let j = 0; j <= n; j++) {
      const t = j / n * 2 - 1, a = Math.abs(t), al = HOLE + (Math.PI / 2 - HOLE) * (1 - a) ** 1.12, th = t < 0 ? al : Math.PI - al;
      for (let i = 0; i <= cols; i++) { const ph = i / cols * Math.PI * 2; q.push(Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)); }
    }
    const w = cols + 1;
    const grid = (out, s) => { for (let j = 0; j < n; j += s) for (let i = 0; i < cols; i += s) { const a = j * w + i, b = a + s, c = a + w * s, d = c + s; out.push(a, c, b, b, c, d); } };
    grid(idx, 1); grid(coarse, 2);
    this.nGround = q.length / 3;
    const Q = buffer(new Float32Array(q)), used = new Float32Array(this.nGround * 10);
    for (let i = 0; i < this.nGround; i++) used[i * 10 + 9] = 1;
    const dyn = [0, 1].map(() => buffer(used, gl.DYNAMIC_COPY));
    const ib = buffer(new Uint32Array(idx), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER), ic = buffer(new Uint32Array(coarse), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER);
    this.g = {
      at: 0, dyn, move: dyn.map(b => vao([[0, 3, Q], [1, 2, b, 10, 8]])), n: idx.length, nc: coarse.length,
      draw: dyn.map(b => vao([[0, 3, Q], [1, 4, b, 10, 0], [2, 4, b, 10, 4], [3, 2, b, 10, 8]], ib)), shade: dyn.map(b => vao([[1, 4, b, 10, 0], [2, 4, b, 10, 4]], ic)),
    };
  }

  makeThing(name, side, list, walk = false) {
    // nearest to a pole first, so the shadows of the squares can be drawn without the rest
    const hash = i => list[i * 16 + 7], N = list.length / 16, order = Array.from({ length: N }, (_, i) => i), r = i => walk ? 0 : Math.hypot(list[i * 16], list[i * 16 + 1]);
    const rank = i => r(i) < .46 ? r(i) : 1 + hash(i);
    order.sort((a, b) => rank(a) - rank(b));
    const S = new Float32Array(N * 16), D = new Float32Array(N * 12);
    order.forEach((o, i) => { for (let k = 0; k < 16; k++) S[i * 16 + k] = list[o * 16 + k]; D[i * 12 + 3] = side; });
    const inner = walk ? N : order.filter(i => r(i) < .46).length;
    const m = this.mesh ??= {}, mesh = m[name] ??= buffer(shapes[name]), s = buffer(S), dyn = [0, 1].map(() => buffer(D, gl.DYNAMIC_COPY));
    return {
      name, side, walk, n: N, inner, at: 0, verts: shapes[name].length / 7, dyn, shape: SHAPE[name] ?? 9,
      move: dyn.map(b => vao([[0, 4, s, 16, 0], [1, 4, s, 16, 4], [3, 4, s, 16, 12], [4, 1, b, 12, 3]])),
      draw: dyn.map(b => vao([[0, 3, mesh, 7, 0], [1, 3, mesh, 7, 3], [2, 1, mesh, 7, 6], [3, 4, b, 12, 0, 1], [4, 4, b, 12, 4, 1], [5, 4, b, 12, 8, 1], [6, 4, s, 16, 4, 1], [7, 4, s, 16, 8, 1]])),
      spark: dyn.map(b => vao([[3, 4, b, 12, 0], [4, 4, b, 12, 4], [6, 4, s, 16, 4], [7, 4, s, 16, 8]])),
    };
  }

  makeSky() {
    const rnd = random(7), s = [];
    for (let i = 0; i < 9000; i++) {
      let z = rnd() * 2 - 1, p = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z), d = [r * Math.cos(p), r * Math.sin(p), z];
      const b = (d[0] * .5 - d[1] * .62 + d[2] * .6) / 1;
      if (i > 3500 && Math.abs(b) > .28 * rnd()) { i -= .8; continue; }
      s.push(...d.map(x => x * 10), rnd());
    }
    this.skyTex = texture(512, 512, gl.RGBA16F, { cube: true });
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, 512, 512);
    FACES.forEach(([d, u], i) => {
      const x = view([0, 0, 0], d, u).x;
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, this.skyTex.t, 0);
      this.p.sky.use({ uInv: new Float32Array([...x, 0, ...u, 0, 0, 0, 0, 0, ...d, 1]) }); screen();
    });
    gl.deleteFramebuffer(f);
    this.nStars = s.length / 4; this.stars = vao([[0, 4, buffer(new Float32Array(s))]]);
    const v = [], n = 24, m = 14, P = (i, j) => { const a = i / n * Math.PI * 2, b = j / m * Math.PI; return [Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b)]; };
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) v.push(...P(i, j), ...P(i, j + 1), ...P(i + 1, j + 1), ...P(i, j), ...P(i + 1, j + 1), ...P(i + 1, j));
    this.nSun = v.length / 3; this.sunMesh = vao([[0, 3, buffer(new Float32Array(v))]]);
  }

  resize(w, h) {
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h;
    for (const t of [this.scene, this.joined, this.airA, this.airB, this.soft, ...(this.bloom ?? [])]) drop(t);
    if (this.ms) { gl.deleteFramebuffer(this.ms.f); gl.deleteRenderbuffer(this.ms.c); gl.deleteRenderbuffer(this.ms.d); }
    const f = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(), n = caps.samples;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA16F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
    gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT32F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    this.ms = { f, c, d, w, h };
    this.scene = target(w, h, gl.RGBA16F, { filter: gl.LINEAR }); this.joined = target(w, h, gl.RGBA16F, { mips: true }); this.soft = target(w, h);
    this.airA = target(w / 3, h / 3); this.airB = target(w / 3, h / 3);
    this.bloom = []; for (let i = 0, a = w / 2, b = h / 2; i < 7 && Math.min(a, b) > 4; i++, a /= 2, b /= 2) this.bloom.push(target(a, b));
  }

  // s: { k, sun, sunCol, power, eye, dir, up, fov, time, dt, focus, blur, air, blue, haze, range, key, flock, motes, sunLow, near }
  draw(s) {
    const { p, g } = this, was = this.flip, now = 1 - was, still = s.k[0] === 0;
    this.flip = now; this.frame++;
    const uHole = Math.hypot(...evert([Math.sin(HOLE), 0, Math.cos(HOLE)], s.k).slice(0, 2));
    const light = { uShade: this.shadeTex, uSun: s.sun, uSunCol: s.sunCol, uPower: s.power, uTick: this.frame * .618034 % 1 };

    // move everything
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.feedback);
    const move = (v, to, n) => { gl.bindVertexArray(v); gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, to); gl.beginTransformFeedback(gl.POINTS); gl.drawArrays(gl.POINTS, 0, n); gl.endTransformFeedback(); };
    // Once the ground has been still for a while, and eyes have got used to it, only the walkers need moving.
    const key = [...s.k, ...s.sun].map(x => x.toFixed(5)).join();
    if (key !== this.lastKey) { this.lastKey = key; this.moved = s.time; }
    const rest = s.time - this.moved > 12 && !s.snap;
    if (!rest) { p.groundMove.use({ ...light, uK: s.k, uDt: s.dt }); move(g.move[g.at], g.dyn[1 - g.at], this.nGround); g.at = 1 - g.at; }
    p.thingMove.use({ ...light, uK: s.k, uDt: s.dt, uTime: s.time });
    for (const t of this.things) if (t.walk || !rest) { p.thingMove.set({ uWalk: t.walk }); move(t.move[t.at], t.dyn[1 - t.at], t.n); t.at = 1 - t.at; }
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, null);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    gl.disable(gl.RASTERIZER_DISCARD);

    // what the sun can see. While it is still it only needs looking at once in a while.
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    if (key !== this.lastShade) { this.lastShade = key; this.stale = 2; }
    if (this.stale-- > 0 || this.frame < 4) {
      const proj = perspective(Math.PI / 2, 1, .01, 4), low = s.sunLow;
      FACES.forEach(([d, u], i) => {
        if (i % 2 === this.frame % 2 && this.frame > 4 && !s.snap) return; // three faces a frame is plenty
        const uProj = mul(proj, view(s.sun, d, u).m);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadeFbo[i]); gl.viewport(0, 0, this.shade, this.shade); gl.clear(gl.DEPTH_BUFFER_BIT);
        p.shadeGround.use({ uProj }); gl.bindVertexArray(g.shade[g.at]); gl.drawElements(gl.TRIANGLES, g.nc, gl.UNSIGNED_INT, 0);
        if (low) { p.shadeThing.use({ uProj, uTime: s.time, uHole }); for (const t of this.things) if (t.name !== 'flower' && t.inner) { p.shadeThing.set({ uShape: t.shape }); gl.bindVertexArray(t.draw[t.at]); gl.drawArraysInstanced(gl.TRIANGLES, 0, t.verts, t.inner); } }
      });
    }

    // the picture
    const V = view(s.eye, s.dir, s.up), proj = perspective(s.fov, this.w / this.h, s.near ?? .004, 60), uProj = mul(proj, V.m);
    const ty = Math.tan(s.fov / 2), tx = ty * this.w / this.h, uInv = new Float32Array([...V.x.map(a => a * tx), 0, ...V.y.map(a => a * ty), 0, 0, 0, 0, 0, ...V.z.map(a => -a), 1]);
    const px = this.h / (2 * ty), eye = { uProj, uEye: s.eye, uTime: s.time };
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.f); gl.viewport(0, 0, this.w, this.h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // when the ground is closed you can only see the half you are in
    const outside = Math.hypot(...s.eye) > 1, shown = side => !still || (Math.abs(s.k[3]) < .5 ? (side === 0) === outside : (side === 1) === outside);
    gl.disable(gl.DEPTH_TEST); p.backdrop.use({ uInv, uSky: this.skyTex }); screen(); gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    // while the ground is folded it hides a lot of itself, so depth goes first and only what shows is painted
    for (const pass of still ? [p.ground] : [p.depth, p.ground]) for (const side of [0, 1]) if (shown(side)) {
      if (pass === p.depth) gl.colorMask(false, false, false, false); else gl.colorMask(true, true, true, true);
      pass.use(pass === p.depth ? { uProj } : { ...light, ...eye });
      gl.cullFace(side ? gl.FRONT : gl.BACK); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(side, side);
      pass.set({ uSide: side, uRelief: this.lands[side].relief, uAlbedo: this.lands[side].albedo, uPools: this.pools[side] });
      gl.bindVertexArray(g.draw[g.at]); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.CULL_FACE);
    p.thing.use({ ...light, ...eye, uHole });
    const sparse = Math.hypot(...s.eye) > 2 ? .25 : .4; // of the flowers far from any square
    for (const t of this.things) if (shown(t.side)) { p.thing.set({ uSide: t.side, uShape: t.shape }); gl.bindVertexArray(t.draw[t.at]); gl.drawArraysInstanced(gl.TRIANGLES, 0, t.verts, t.name === 'flower' ? t.inner + ((t.n - t.inner) * sparse | 0) : t.n); }
    p.sun.use({ ...light, ...eye }); gl.bindVertexArray(this.sunMesh); gl.drawArrays(gl.TRIANGLES, 0, this.nSun);
    if (s.flock[2] > .01) { p.bird.use({ ...light, ...eye, uFlock: s.flock }); gl.drawArrays(gl.TRIANGLES, 0, 9 * 260); }
    // stars, lamps, and buckets of dark
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE); gl.depthMask(false);
    p.star.use({ ...eye, uPx: this.h / 900 }); gl.bindVertexArray(this.stars); gl.drawArrays(gl.POINTS, 0, this.nStars);
    if (s.motes > .01) { p.mote.use({ ...eye, uPx: px, uHole, uMotes: [1 - s.k[1] * 2 > 0 ? 1 - s.k[1] * 2 : 2 * s.k[1] - 1, s.motes, 0] }); gl.drawArrays(gl.POINTS, 0, 700); }
    p.spark.use({ ...eye, uPx: px });
    for (const [name, uHigh, uWorld, uGain] of [['lamp', .86, .034, .50], ['house', .55, .040, .26], ['tower', .95, .06, .8], ['chapel', .5, .05, .4], ['person', .45, .013, 1.1], ['boat', .8, .03, .5]])
      for (const t of this.things) if (t.name === name && shown(t.side) && !(name === 'person' && t.side)) { p.spark.set({ uHigh, uWorld, uGain, uDark: 0 }); gl.bindVertexArray(t.spark[t.at]); gl.drawArrays(gl.POINTS, 0, t.n); }
    gl.blendFuncSeparate(gl.ZERO, gl.ONE_MINUS_SRC_COLOR, gl.ZERO, gl.ONE);
    for (const t of this.things) if (t.name === 'person' && t.side && shown(1)) { p.spark.set({ uHigh: .3, uWorld: .017, uGain: .62, uDark: 1 }); gl.bindVertexArray(t.spark[t.at]); gl.drawArrays(gl.POINTS, 0, t.n); }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.scene.f);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);

    // air
    const A = this.airA, B = this.airB;
    into(A); p.air.use({ ...light, uScene: this.scene, uInv, uEye: s.eye, uAir: s.air, uBlue: s.blue }); screen();
    into(B); p.airBlur.use({ uTex: A, uScene: this.scene, uStep: [1 / A.w, 0] }); screen();
    into(A); p.airBlur.set({ uTex: B, uStep: [0, 1 / A.h] }); screen();
    into(this.joined); p.join.use({ uScene: this.scene, uAirTex: A, uHaze: s.haze }); screen();

    // lens
    let pic = this.joined;
    if (s.blur > .001) { gl.bindTexture(gl.TEXTURE_2D, pic.t); gl.generateMipmap(gl.TEXTURE_2D); into(this.soft); p.blur.use({ uTex: pic, uFocus: 1 / s.focus, uBlur: s.blur, uAspect: this.w / this.h, uTall: this.h }); screen(); pic = this.soft; }
    this.bloom.forEach((t, i) => { const src = i ? this.bloom[i - 1] : pic; into(t); p.down.use({ uTex: src, uPix: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); screen(); });
    into(this.meter); p.meter.use({ uTex: this.bloom[Math.min(2, this.bloom.length - 1)] }); screen(); gl.bindTexture(gl.TEXTURE_2D, this.meter.t); gl.generateMipmap(gl.TEXTURE_2D);
    into(this.ev[now]); p.adapt.use({ uTex: this.meter, uOld: this.ev[was], uDt: s.snap ? 99 : s.dt, uRange: s.range, uKey: s.key }); screen();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.bloom.length - 1; i > 0; i--) { into(this.bloom[i - 1]); const t = this.bloom[i]; p.up.use({ uTex: t, uPix: [1 / t.w, 1 / t.h], uGain: .82 }); screen(); }
    gl.disable(gl.BLEND);
    into(null, this.w, this.h); p.print.use({ uTex: pic, uBloom: this.bloom[0], uEv: this.ev[now], uTime: s.time }); screen();
  }
}
