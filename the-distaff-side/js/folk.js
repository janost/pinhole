// Bakes the animals on the graphics card, then draws the line of them: bodies, loose fibres, glass eyes, and stitched mouths and brows.
import { program, FULL, floats, refill, target, layout } from './gl.js';
import { TUBES, ROW, STAGES, STAGE_STEP, MARKS, rigTable, template, roots } from './rig.js';
import { LIGHT, FELT } from './light.js';

const W = 2048, FIG = 6, PAL = 12;
export const FIBRES = 8192;

const BAKE = `
in vec2 uv; layout(location=0) out vec4 oPos; layout(location=1) out vec4 oNor;
uniform sampler2D uRig, uVert; uniform int uRows; uniform vec4 uTube[${TUBES.length}]; uniform float uK[${TUBES.length}];
int stage;
void station(int i, out vec4 c, out vec2 r){ c = texelFetch(uRig, ivec2(i * 2, stage), 0); r = texelFetch(uRig, ivec2(i * 2 + 1, stage), 0).xy; }
void frame(vec3 t, float axis, out vec3 s, out vec3 f){ vec3 a = axis < .5 ? vec3(1, 0, 0) : vec3(0, 0, 1); s = normalize(a - t * dot(t, a) + 1e-5 * a.yzx); f = cross(s, t); }
vec3 along(vec3 a, vec3 b){ vec3 d = b - a; return dot(d, d) < 1e-8 ? vec3(0, 1, 0) : normalize(d); }
float tube(int id, vec3 p){
  int first = int(uTube[id].x), n = int(uTube[id].y); float best = 1e3; vec4 a, b; vec2 ra, rb; station(first, a, ra);
  for (int i = 1; i < n; i++) {
    station(first + i, b, rb); vec3 d = b.xyz - a.xyz, q = p - a.xyz, t = along(a.xyz, b.xyz), s, f; float h = clamp(dot(q, d) / max(dot(d, d), 1e-8), 0., 1.); q -= d * h; frame(t, uTube[id].w, s, f);
    vec3 r = max(vec3(mix(ra, rb, h), mix(a.w, b.w, h)), 1e-4), l = vec3(dot(q, s), dot(q, f), dot(q, t)); float k0 = length(l / r), k1 = length(l / (r * r)) + 1e-6;
    float e = k0 * (k0 - 1.) / k1; float m = max(.02 - abs(best - e), 0.) / .02; best = min(best, e) - m * m * .005; a = b; ra = rb;
  }
  return best;
}
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
// group: 0 and up, that layer alone; -1, all of them; -2 and down, all but one
float solid(vec3 p, float group){
  float d = 1e3;
  for (int i = 0; i < ${TUBES.length}; i++) { if (group >= 0. && uTube[i].z != group || group < -1.5 && uTube[i].z == -2. - group) continue; if (max(texelFetch(uRig, ivec2(int(uTube[i].x) * 2 + 1, stage), 0).x, texelFetch(uRig, ivec2(int(uTube[i].x) * 2 + 3, stage), 0).x) < .0032) continue; d = smin(d, tube(i, p), group < 0. ? .001 : uK[i]); }
  return d;
}
vec4 slope(vec3 p, float g){ const vec2 e = vec2(1, -1) * .0012; vec4 d = vec4(solid(p + e.xyy, g), solid(p + e.yyx, g), solid(p + e.yxy, g), solid(p + e.xxx, g)); return vec4((e.xyy * d.x + e.yyx * d.y + e.yxy * d.z + e.xxx * d.w) / (4. * e.x * e.x), dot(d, vec4(.25))); }
vec3 surface(vec4 v){
  int id = int(v.x), n = int(uTube[id].y), first = int(uTube[id].x);
  float s = 0., a = 1.5708, end = 1.; if (v.y < v.w) { a *= max(v.y, 0.) / v.w; end = -1.; } else if (v.y > 1. - v.w) { s = 1.; a *= max(1. - v.y, 0.) / v.w; } else s = (v.y - v.w) / max(1. - 2. * v.w, 1e-4);
  float f = s * float(n - 1); int i = min(int(f), n - 2); f -= float(i); vec4 c0, c1; vec2 r0, r1; station(first + i, c0, r0); station(first + i + 1, c1, r1);
  vec3 t = along(c0.xyz, c1.xyz); vec4 c; vec2 r;
  if (f < .5 && i > 0) { station(first + i - 1, c, r); t = normalize(mix(along(c.xyz, c1.xyz), t, f * 2.)); } else if (f > .5 && i < n - 2) { station(first + i + 2, c, r); t = normalize(mix(t, along(c0.xyz, c.xyz), f * 2. - 1.)); }
  vec3 S, F; frame(t, uTube[id].w, S, F); c = mix(c0, c1, f); r = mix(r0, r1, f);
  return c.xyz + (S * cos(v.z) * r.x + F * sin(v.z) * r.y) * sin(a) + t * end * c.w * cos(a);
}
void main(){
  ivec2 at = ivec2(gl_FragCoord.xy); stage = at.y / uRows; vec4 v = texelFetch(uVert, ivec2(at.x, at.y % uRows), 0); vec3 p, n; float g = 0.;
  if (v.x < -1.5) { oPos = oNor = vec4(0); return; }
  if (v.x < -.5) p = texelFetch(uRig, ivec2(${TUBES.total * 2} + int(v.y), stage), 0).xyz; else { p = surface(v); g = uTube[int(v.x)].z; }
  float far = 0.; int one = int(uTube[max(int(v.x), 0)].x) * 2 + 1;
  if (v.x > -.5 && max(texelFetch(uRig, ivec2(one, stage), 0).x, texelFetch(uRig, ivec2(one + 2, stage), 0).x) < .0032) { oPos = vec4(p, 1.); oNor = vec4(0, 1, 0, 1); return; } // this animal has none, so it stays folded up inside
  if (g < 1.5) {
    // Skin and hair are pushed out to one smooth surface.
    vec4 q = slope(p, g); far = q.w;
    if (q.w < 100.) for (int i = 0; i < 5; i++) { p -= q.xyz * clamp(q.w, -.04, .04) / max(dot(q.xyz, q.xyz), .25); q = slope(p, g); }
    n = normalize(q.xyz + 1e-6);
  } else { const float e = .03; float y = clamp(v.y, e, 1. - e); n = normalize(cross(surface(vec4(v.x, y, v.z + e, v.w)) - surface(vec4(v.x, y, v.z - e, v.w)), surface(vec4(v.x, y + e, v.zw)) - surface(vec4(v.x, y - e, v.zw))) + 1e-9); if (dot(n.xz, p.xz) < 0.) n = -n; far = solid(p, g); }
  float ao = 0., w = .55, seen = g < 1.5 ? -1. : -2. - g;
  if (v.x >= -.5) for (int i = 0; i < 4; i++) { float h = .012 * pow(2.1, float(i)); ao += w * clamp((h - solid(p + n * h, seen)) / h, 0., 1.); w *= .72; }
  oPos = vec4(p, clamp(1. - ao * .62, 0.12, 1.)); oNor = vec4(n, v.x < -.5 ? 0. : far > 100. || solid(p, -2. - g) < .003 ? 1. : 0.); // buried under another layer, or not there
}`;

// The pose: everything a body does while it stands there holding hands.
const POSE = `
uniform sampler2D uPos, uNor, uFig, uPal; uniform int uRows; uniform float uTime;
vec4 fig(int i, int k){ return texelFetch(uFig, ivec2(k, i), 0); }
vec4 pal(int i, int k){ return texelFetch(uPal, ivec2(k, i), 0); }
float buried(int v, float stage){ return texelFetch(uNor, ivec2(v % ${W}, v / ${W} + int(stage / ${STAGE_STEP}. + .5) * uRows), 0).w; }
void baked(int v, float stage, out vec4 p, out vec3 n){
  float s = stage / ${STAGE_STEP}.; int a = min(int(s), ${STAGES - 2}); float f = s - float(a); ivec2 c = ivec2(v % ${W}, v / ${W} + a * uRows), d = c + ivec2(0, uRows);
  p = mix(texelFetch(uPos, c, 0), texelFetch(uPos, d, 0), f); n = normalize(mix(texelFetch(uNor, c, 0).xyz, texelFetch(uNor, d, 0).xyz, f));
}
mat3 turn(vec3 a){ float cy = cos(a.x), sy = sin(a.x), cx = cos(a.y), sx = sin(a.y), cz = cos(a.z), sz = sin(a.z); return mat3(cy, 0, -sy, 0, 1, 0, sy, 0, cy) * mat3(1, 0, 0, 0, cx, sx, 0, -sx, cx) * mat3(cz, sz, 0, -sz, cz, 0, 0, 0, 1); }
// f0 root + yaw, f1 stage seed pivot hop, f2 left hand + blink, f3 right hand + glow, f4 head turn + breath, f5 lean x z, twist, squash
void pose(int who, int part, float v, float side, inout vec3 p, inout vec3 n){
  vec4 f0 = fig(who, 0), f1 = fig(who, 1), f4 = fig(who, 4), f5 = fig(who, 5); if (part == 0 || part == 5) { float under = part == 0 ? smoothstep(.665, .63, p.y / pal(who, 10).x) : smoothstep(.5, .4, v); p -= n * .016 * under * pal(who, 4).w; } // tucked in under the skirt
  float arm = part == 7 ? smoothstep(.04, .95, v) : part == 8 ? 1. : 0.;
  if (part < 4 || part == 9 || part == 10) {
    float w = part == 10 && p.y < f1.z ? .55 : smoothstep(f1.z - .05, f1.z + .035, p.y); mat3 m = turn(f4.xyz * w); vec3 c = vec3(0, f1.z, 0); p = m * (p - c) + c; n = m * n;
    if (part == 0) p += n * f4.w * smoothstep(.2, .7, p.y / f1.z) * .012;
  }
  if (part == 11) p.xz += .012 * vec2(sin(uTime * 1.1 + f1.y * 40. + p.y * 9.), cos(uTime * .9 + f1.y * 70. + p.y * 7.)) * smoothstep(.5, .1, p.y);
  if (part == 4) p.x += sin(uTime * 1.7 + f1.y * 50. - v * 4.) * v * v * .05;
  if (part == 9) p.y += .006 * max(0., sin(uTime * 2.3 + f1.y * 90.) - .9) * 10.;
  float y = max(p.y, 0.) / max(f1.z, .1); p.xz += f5.xy * y * y * (1. - arm); p.y *= 1. + f5.w * (1. - arm); p.xz *= 1. - f5.w * .5 * (1. - arm);
  p += (side > 0. ? fig(who, 2).xyz : fig(who, 3).xyz) * arm; p.y += f1.w * (1. - arm);
  float a = f0.w + f5.z * (1. - arm) * smoothstep(.1, 1., y); mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a)); p.xz = r * p.xz; n.xz = r * n.xz; p += f0.xyz;
}`;

// What each tuft is dyed. p and n are on the body, before the pose.
const DYE = `
vec3 dye(int who, int part, float v, vec3 p, vec3 n, float jitter, out float fuzz){
  vec4 main = pal(who, 0), belly = pal(who, 1), face = pal(who, 2), hair = pal(who, 3), a = pal(who, 4), b = pal(who, 5), trim = pal(who, 6), shoe = pal(who, 7), nose = pal(who, 8), hd = pal(who, 10), acc = pal(who, 11);
  vec3 c = main.rgb; float j = jitter - .5, wide = hd.z; fuzz = hd.w; vec3 h = (p - vec3(0, hd.x, hd.y)) / wide; float clothed = a.w;
  if (part == 10) { fuzz = .027; return hair.rgb * (.85 + .3 * sin(atan(h.x, -h.z) * 9. + h.y * 5. + j * 2.) * .5 + .1); }
  if (part == 3) { fuzz = .004; return nose.rgb; }
  if (part <= 2 || part == 4) {
    float front = smoothstep(.05, .85, n.z + j * .5) * (part == 4 ? .3 : 1.); c = mix(c, belly.rgb, front * belly.w * (part == 1 ? smoothstep(.2, -.6, h.y) : 1.));
    float at = main.w, ph = atan(p.x, p.z + .02);
    if (at > .5 && at < 1.5) c = mix(c, acc.rgb, smoothstep(.45, .75, sin(p.y * 62. + abs(p.x) * 30. + j * 1.6)) * smoothstep(.3, -.4, n.z));
    if (at > 1.5 && at < 2.5) { vec2 g = vec2(ph * 5., p.y * 34.); g.x += mod(floor(g.y), 2.) * .5; c = mix(c, acc.rgb, smoothstep(.36, .26, length(fract(g) - .5) + j * .14) * (1. - .85 * front)); }
    if (at > 2.5 && at < 3.5) c = mix(c, acc.rgb, smoothstep(.1, .6, sin(p.y * 75. + j * 1.4)) * .7);
    if (at > 3.5 && at < 4.5) { vec2 g = vec2(ph * 6., p.y * 44.); g.x += mod(floor(g.y), 2.) * .5; vec2 q = fract(g) - .5; c = mix(c, acc.rgb, smoothstep(.36, .54, length(vec2(q.x, max(.3 - q.y, 0.))) + j * .16) * mix(.7, .13, front)); }
    if (at > 4.5 && at < 5.5) { vec3 q = normalize(p - vec3(0, hd.x, hd.y)) * 2.6, f = fract(q) - .5; c = mix(c, acc.rgb, smoothstep(.3, .62, length(f) + j * .1) * .8); }
    if (at > 5.5) c = mix(c, acc.rgb, smoothstep(.62, .3, length(h - vec3(.1, .1, .8)) + j * .2) * .9);
  }
  if (part >= 1 && part <= 2 && face.w > 0.) {
    float m = length(vec3(h.x * .95, h.y * .95 + .16, h.z - 1.)) - face.w + j * .16; c = mix(face.rgb, c, smoothstep(-.06, .06, m)); if (m < 0.) fuzz *= .45;
    c = mix(c, vec3(.78, .2, .13), nose.w * smoothstep(.42, .1, length(vec2(abs(h.x) - .56, h.y + .3)) + j * .1) * smoothstep(.1, .4, h.z));
  }
  if (part == 9) c = mix(c, nose.rgb, smoothstep(.1, .5, n.z) * .7);
  if (part == 0 && clothed > .02) { float neck = p.y / hd.x; c = mix(c, b.rgb, clothed * smoothstep(.862, .85, neck + j * .02 - .05 * smoothstep(.3, .9, n.z))); fuzz = .02; }
  if (part == 7 && clothed > .02) { float e = smoothstep(b.w + .02, b.w - .02, v + j * .05); c = mix(c, mix(b.rgb, trim.rgb, smoothstep(b.w - .11, b.w - .08, v)), e * clothed); fuzz = mix(.009, .02, e); }
  if (part == 8 || part == 5) fuzz = min(fuzz, .011);
  if (part == 5) c = mix(c, shoe.rgb * .55, shoe.w * .8);
  if (part == 6) { c = mix(c, shoe.rgb, shoe.w); fuzz = .01; }
  if (part == 12) { c = trim.rgb; fuzz = .024; if (acc.w > 6.5) { c *= .8 + .4 * jitter; fuzz = .05; } }
  if (part == 11) {
    c = a.rgb; fuzz = .02; float ph = atan(p.x, p.z), y = p.y, kind = acc.w, m = 0.; float hem = smoothstep(.06, .045, abs(v - .84) + j * .03);
    if (kind > .5 && kind < 1.5) m = smoothstep(-.1, .1, sin(y * 95. + j * .8));
    if (kind > 1.5 && kind < 2.5) { vec2 g = vec2(ph * 3.2, y * 19.); g.x += mod(floor(g.y), 2.) * .5; m = smoothstep(.27, .2, length(fract(g) - .5) + j * .1); }
    if (kind > 2.5 && kind < 3.5) { float r = floor(y * 22.), z = abs(fract(ph * 2.8648 + mod(r, 3.) * .5) - .5) * 2.; float f = fract(y * 22.); m = mod(r, 3.) < .5 ? smoothstep(.14, .06, abs(f - .2 - z * .6) - .08) : mod(r, 3.) < 1.5 ? smoothstep(.3, .2, abs(f - .5) + abs(z - .5) * .9) : 0.; m = max(m, smoothstep(.12, .06, min(f, 1. - f)) * .8); }
    if (kind > 3.5 && kind < 4.5) m = (smoothstep(-.1, .1, sin(ph * 15. + j)) + smoothstep(-.1, .1, sin(y * 80. + j))) * .5;
    if (kind > 4.5 && kind < 5.5) { float z = abs(fract(ph * 1.9099) - .5) * .09; m = smoothstep(.012, .006, abs(y - .17 - z + j * .006)) + smoothstep(.012, .006, abs(y - .2 - z + j * .006)); }
    if (kind > 5.5 && kind < 6.5) { vec2 g = vec2(ph * 2.546, y * 15.); g.x += mod(floor(g.y), 2.) * .5; vec2 q = fract(g) - .5; float s = atan(q.x, q.y); m = smoothstep(.02, -.04, length(q) - .17 - .1 * cos(s * 5.) + j * .05); }
    if (kind > 6.5) { m = smoothstep(.4, .8, jitter) * .4; fuzz = .055; hem = 0.; }
    c = mix(c, trim.rgb, clamp(max(m, hem * step(kind, 6.5)), 0., 1.));
  }
  if (part == 14) c = mix(c, acc.rgb, .45 + .4 * sin(p.y * 90.)); else if (part == 8 && main.w > 3.5 && main.w < 4.5) c = mix(c, acc.rgb, .5 + .5 * sin(atan(p.y - .33, abs(p.x) - .1) * 40.));
  return c * (.86 + .28 * jitter);
}`;

const BODY_VS = `
layout(location=0) in vec3 aPart; layout(location=1) in float aWho; uniform mat4 uVP; ${POSE}
flat out int vWho, vPart; out vec3 vP, vN, vL, vLN; out vec2 vV;
void main(){ int who = int(aWho); vec4 b; vec3 n; baked(gl_VertexID, fig(who, 1).x, b, n); vec3 p = b.xyz; vWho = who; vPart = int(aPart.x); vL = p; vLN = n; vV = vec2(aPart.y, b.w); pose(who, vPart, aPart.y, aPart.z, p, n); vP = p; vN = n; gl_Position = uVP * vec4(p, 1.); }`;
const BODY_FS = `
flat in int vWho, vPart; in vec3 vP, vN, vL, vLN; in vec2 vV; out vec4 o; uniform sampler2D uPal; vec4 pal(int i, int k){ return texelFetch(uPal, ivec2(k, i), 0); }
${LIGHT} ${FELT} ${DYE} uniform sampler2D uFig, uRoving;
void main(){
  vec3 bend, n = normalize(vN); vec4 f = felt(vL + float(vWho % 7) * .13, vLN, 3.1, bend); float fuzz; vec3 c = dye(vWho, vPart, vV.x, vL, vLN, f.a, fuzz);
  n = normalize(n + bend * 1.15); if (vPart == 10) { vec4 hd = pal(vWho, 10); vec3 h = (vL - vec3(0, hd.x, hd.y - hd.z * .2)) / hd.z; vec4 r = texture(uRoving, vec2(h.y * .22 + .3 * abs(h.x), atan(h.x, h.z) * .32 + h.y * .06)); f.b = r.b * 1.15; n = normalize(n + (r.r - .5) * vec3(0, 1.4, 0)); c *= .8 + .5 * r.a; }
  float ao = vV.y * mix(.5, 1., smoothstep(0., .12, vL.y + .02)); c *= .52 + .8 * f.b;
  vec3 l = wool(c, n, vP, ao, shadowAt(vP, normalize(vN)), .55 + fuzz * 14.); l += c * texelFetch(uFig, ivec2(3, vWho), 0).w * vec3(.5, .17, .1);
  o = vec4(fold10(air(l, vP)), 1.);
}`;

// A loose fibre: a thin ribbon that leaves the felt and curls over. Lit at the root.
const FIBRE_VS = `
uniform mat4 uVP; uniform int uWho; uniform sampler2D uRoot; uniform vec2 uPixel; uniform float uBeat, uWild; ${POSE} ${LIGHT} ${DYE} out vec4 vC;
void main(){
  int id = gl_InstanceID, seg = gl_VertexID >> 1; float s = float(gl_VertexID & 1) * 2. - 1., t = float(seg) / 4., k = float(id); vec4 r = texelFetch(uRoot, ivec2(id % ${W}, id / ${W}), 0), b; vec3 n;
  int part = int(uPartOf[int(r.x)].x); float side = uPartOf[int(r.x)].y; baked(id, fig(uWho, 1).x, b, n); float len; vec3 c = dye(uWho, part, r.y, b.xyz, n, hash1(k * 1.37), len), p = b.xyz, up = n;
  float h1 = hash1(k + 3.1), h2 = hash1(k * 1.7 + 9.4), h3 = hash1(k * 2.3 + uBeat * 17.); len *= (.3 + .6 * h1 + 1.5 * pow(h2, 11.)) * uWild;
  pose(uWho, part, r.y, side, p, n); vec3 g = normalize(cross(n, vec3(h1 - .5, h2 - .5, .31 - h1 * h2))), q = cross(n, g); g = normalize(g + vec3(0, part == 10 ? -1.1 : -.35, 0) - n * dot(n, vec3(0, -.35, 0)));
  float w = 1.6 + h2 * 4.2, a = t * w; p += len * (g * sin(a) / w * 1.15 + n * ((1. - cos(a)) / w * .55 + t * .42) + q * sin(t * 5. + h1 * 6.3 + h3 * .5) * .12 * t) - n * .002;
  vec4 e = uVP * vec4(p, 1.); vec3 along = n * .6 + g * cos(a) - n * sin(a) * .2; vec4 d = uVP * vec4(p + along * .01, 1.); vec2 dir = normalize((d.xy / d.w - e.xy / e.w) / uPixel + 1e-6); float px = .0011 / e.w * uVP[1][1] / uPixel.y * mix(1.25, .35, t), wide = max(px, .62);
  e.xy += vec2(-dir.y, dir.x) * uPixel * s * wide * e.w; gl_Position = buried(id, fig(uWho, 1).x) > .5 ? vec4(2, 2, 2, 1) : e;
  float sh = shadowAt(p, n); vec3 v = normalize(uEye - p), l = wool(c * (.8 + .5 * t), normalize(n + along * .35), p, mix(b.w, 1., t * .6), sh, .9); float through = pow(max(0., dot(-v, uSun)), 5.);
  l += sqrt(c) * uSunCol * through * .55 * sh * t; l += c * fig(uWho, 3).w * vec3(.6, .2, .12);
  vC = vec4(fold10(air(l, p)), clamp(px / wide, .2, 1.) * mix(1., .55, t));
}`.replace('uniform mat4 uVP;', `uniform mat4 uVP; uniform vec2 uPartOf[${TUBES.length}];`);
const PASS_FS = 'in vec4 vC; out vec4 o; void main(){ o = vC; }';

// Glass beads for eyes, sewn on where the baker found the face.
const EYE_VS = `
layout(location=0) in vec3 aV; layout(location=1) in float aWho; uniform mat4 uVP; ${POSE} out vec3 vP, vN, vO; flat out int vWho; out float vBlink;
void main(){
  int who = int(aWho), side = gl_InstanceID & 1; vec4 b; vec3 n; baked(side, fig(who, 1).x, b, n); vec3 p = b.xyz, up = n; float r = pal(who, 9).w; pose(who, 1, 0., 0., p, n);
  vec3 x = normalize(cross(vec3(0, 1, 0), n)), y = cross(n, x); vec3 o = x * aV.x + y * aV.y + n * aV.z * .8; p += n * r * .12 + o * r; vO = aV; vN = normalize(o); vP = p; vWho = who; vBlink = fig(who, 2).w; if (r < .003) p = vec3(0); gl_Position = uVP * vec4(p, 1.);
}`;
const EYE_FS = `
in vec3 vP, vN, vO; flat in int vWho; in float vBlink; out vec4 o; ${LIGHT} uniform sampler2D uPal;
void main(){
  vec3 n = normalize(vN), v = normalize(uEye - vP), h = normalize(v + uSun), r = reflect(-v, n); vec4 iris = texelFetch(uPal, ivec2(9, vWho), 0), skin = texelFetch(uPal, ivec2(2, vWho), 0); float pupil = texelFetch(uPal, ivec2(6, vWho), 0).w;
  float d = length(vO.xy); vec3 c = mix(iris.rgb * (.35 + .5 * smoothstep(1., .5, d)), vec3(.004, .003, .003), smoothstep(pupil + .04, pupil - .04, d)); c *= 1. - .75 * smoothstep(.82, .98, d);
  vec3 l = c * (uSky + uSunCol * .5) + mix(uBounce, uSky * 1.4, smoothstep(-.2, .7, r.y)) * (.012 + .16 * pow(1. - max(dot(n, v), 0.), 4.));
  l += vec3(1.) * smoothstep(.93, .965, dot(r, normalize(v + vec3(0, .75, 0) + .35 * cross(v, vec3(0, 1, 0))))) * (.55 + .7 * dot(uSky, vec3(.33)) + .25 * dot(uSunCol, vec3(.33))) + uSunCol * pow(max(dot(n, h), 0.), 180.) * .8;
  if (vO.y > 1. - 2.05 * vBlink) l = wool(skin.rgb * (vO.y > 1.12 - 2.05 * vBlink ? .8 : .12), n, vP, .8, 1., .3);
  o = vec4(fold10(air(l, vP)), 1.);
}`;

// Mouths and brows: three stitched threads a face.
const STITCH_VS = `
layout(location=1) in float aWho; uniform mat4 uVP; uniform vec2 uPixel; ${POSE} ${LIGHT} out vec4 vC; out float vS;
vec3 mark(int who, int i, out vec3 n){ vec4 b; baked(i, fig(who, 1).x, b, n); return b.xyz; }
void main(){
  int who = int(aWho), strand = gl_VertexID / 26, k = gl_VertexID % 26, seg = k >> 1; float s = float(k & 1) * 2. - 1., t = float(seg) / 12.; int first = strand == 0 ? ${MARKS.mouth} : strand == 1 ? ${MARKS.browL} : ${MARKS.browR}, n0 = strand == 0 ? 7 : 4;
  float f = t * float(n0 - 1); int i = min(int(f), n0 - 2); f -= float(i); vec3 na, nb, a = mark(who, first + i, na), b = mark(who, first + i + 1, nb), n = normalize(mix(na, nb, f)), p = mix(a, b, f), d = b - a; float r = pal(who, 9).w > .001 ? mix(.0056, .0038, float(strand > 0)) : 0.; r *= smoothstep(-.02, .14, min(t, 1. - t));
  if (strand > 0) r *= pal(who, 3).w; p += n * .003; vec3 q = p + d; vec3 m = n; pose(who, 1, 0., 0., p, n); pose(who, 1, 0., 0., q, m);
  vec4 e = uVP * vec4(p, 1.), g = uVP * vec4(q, 1.); vec2 dir = normalize((g.xy / g.w - e.xy / e.w) / uPixel + 1e-6); e.xy += vec2(-dir.y, dir.x) * uPixel * s * r / e.w * uVP[1][1] / uPixel.y * .5 * e.w; e.z -= .002 * e.w; gl_Position = r <= 0. ? vec4(2, 2, 2, 1) : e;
  vec3 c = strand == 0 ? pal(who, 1).rgb * vec3(.25, .06, .06) + vec3(.12, .012, .012) : pal(who, 3).rgb * .6; vC = vec4(air(wool(c, n, p, 1., shadowAt(p, n), .3), p), 1.); vS = s;
}`;
const STITCH_FS = `in vec4 vC; in float vS; out vec4 o; ${LIGHT} void main(){ o = vec4(fold10(vC.rgb * (1.2 - .7 * vS * vS)), 1.); }`;

const SHADOW_VS = `layout(location=0) in vec3 aPart; layout(location=1) in float aWho; uniform mat4 uVP; ${POSE}
void main(){ int who = int(aWho); vec4 b; vec3 n; baked(gl_VertexID, fig(who, 1).x, b, n); vec3 p = b.xyz; pose(who, int(aPart.x), aPart.y, aPart.z, p, n); gl_Position = uVP * vec4(p, 1.); }`;
export const SHADOW_FS = 'void main(){}';

export function folk(gl, count) {
  const N = count, bakeP = program(gl, FULL, BAKE, 'bake'), body = program(gl, BODY_VS, BODY_FS, 'body'), fibre = program(gl, FIBRE_VS, PASS_FS, 'fibre'), eye = program(gl, EYE_VS, EYE_FS, 'eye'), stitch = program(gl, STITCH_VS, STITCH_FS, 'stitch'), shadow = program(gl, SHADOW_VS, SHADOW_FS, 'shadow');
  const rig = floats(gl, ROW, STAGES, rigTable()), empty = gl.createVertexArray();
  const tube = new Float32Array(TUBES.flatMap((t) => [t.first, t.count, t.group, t.axis])), k = new Float32Array(TUBES.map((t) => t.k)), partOf = new Float32Array(TUBES.flatMap((t) => [t.part, t.side]));

  const jobs = [];
  function bake(verts, n) {
    const rows = Math.ceil(n / W), padded = new Float32Array(W * rows * 4).fill(-2); padded.set(verts);
    const vert = floats(gl, W, rows, padded), out = target(gl, W, rows * STAGES, { filter: gl.NEAREST, count: 2 });
    // A strip of stages at a time, to keep any one draw short.
    const step = 13; for (let s = 0; s < STAGES; s += step) jobs.push(() => {
      out.bind(); gl.bindVertexArray(empty); gl.disable(gl.DEPTH_TEST); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, s * rows, W, step * rows);
      bakeP.use().set({ uRig: rig, uVert: vert, uRows: rows, uTube: tube, uK: k }); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
    });
    return { uPos: out.all[0], uNor: out.all[1], uRows: rows, vert };
  }

  const levels = [0, 1, 2].map((l) => {
    const m = template(l), part = new Float32Array(m.count * 3), list = gl.createBuffer();
    for (let i = 0; i < m.count; i++) { const t = TUBES[m.verts[i * 4]]; part[i * 3] = t.part; part[i * 3 + 1] = m.verts[i * 4 + 1]; part[i * 3 + 2] = t.side; }
    gl.bindBuffer(gl.ARRAY_BUFFER, list); gl.bufferData(gl.ARRAY_BUFFER, N * 4, gl.DYNAMIC_DRAW);
    return { list, n: 0, tris: m.index.length, tex: bake(m.verts, m.count), vao: layout(gl, [{ data: part, attrs: [[0, 3, gl.FLOAT, false, 0, 0]] }, { data: list, attrs: [[1, 1, gl.FLOAT, false, 0, 0, 1]] }], m.index) };
  });
  const root = roots(FIBRES), fuzz = bake(root.verts, FIBRES), face = bake(new Float32Array(Array.from({ length: MARKS.count }, (_, i) => [-1, i, 0, 0]).flat()), MARKS.count);

  const ball = []; const at = (i, j) => { const a = i / 10 * Math.PI, b = j / 16 * Math.PI * 2; return [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)]; };
  for (let i = 0; i < 7; i++) for (let j = 0; j < 16; j++) ball.push(...at(i, j), ...at(i + 1, j), ...at(i + 1, j + 1), ...at(i, j), ...at(i + 1, j + 1), ...at(i, j + 1));
  const faces = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, faces); gl.bufferData(gl.ARRAY_BUFFER, N * 8, gl.DYNAMIC_DRAW);
  const eyeVao = layout(gl, [{ data: new Float32Array(ball), attrs: [[0, 3, gl.FLOAT, false, 0, 0]] }, { data: faces, attrs: [[1, 1, gl.FLOAT, false, 0, 0, 1]] }]);
  const threads = []; for (let s = 0; s < 3; s++) for (let i = 0; i < 12; i++) { const a = s * 26 + i * 2; threads.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const stitchVao = layout(gl, [{ data: faces, attrs: [[1, 1, gl.FLOAT, false, 8, 0, 1]] }], new Uint16Array(threads));

  const now = new Float32Array(N * FIG * 4), dyes = new Float32Array(N * PAL * 4), uFig = floats(gl, FIG, N, now), uPal = floats(gl, PAL, N, dyes);
  let seen = 0; const list = new Float32Array(N), pairs = new Float32Array(N * 2);
  return {
    now, dyes, jobs,
    dyed() { refill(gl, uPal, 0, PAL, N, dyes); },
    // near to far: who is drawn at which level of detail
    choose(near, mid, far) {
      refill(gl, uFig, 0, FIG, N, now);
      [near, mid, far].forEach((who, l) => { list.set(who); levels[l].n = who.length; gl.bindBuffer(gl.ARRAY_BUFFER, levels[l].list); gl.bufferSubData(gl.ARRAY_BUFFER, 0, list, 0, who.length); });
      seen = 0; for (const w of [...near, ...mid]) { pairs[seen++] = w; pairs[seen++] = w; } seen /= 2; gl.bindBuffer(gl.ARRAY_BUFFER, faces); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pairs, 0, seen * 2);
    },
    shadow(uVP, uTime) { shadow.use().set({ uVP, uTime, uFig, uPal }); for (const l of levels) if (l.n) { shadow.set(l.tex); gl.bindVertexArray(l.vao); gl.drawElementsInstanced(gl.TRIANGLES, l.tris, gl.UNSIGNED_SHORT, 0, l.n); } },
    draw(env, tex) {
      body.use().set(env).set({ uFig, uPal, uFelt: tex.felt, uRoving: tex.roving });
      for (const l of levels) if (l.n) { body.set(l.tex); gl.bindVertexArray(l.vao); gl.drawElementsInstanced(gl.TRIANGLES, l.tris, gl.UNSIGNED_SHORT, 0, l.n); }
      if (!seen) return;
      eye.use().set(env).set({ uFig, uPal, ...face }); gl.bindVertexArray(eyeVao); gl.drawArraysInstanced(gl.TRIANGLES, 0, ball.length / 3, seen * 2);
      stitch.use().set(env).set({ uFig, uPal, ...face }); gl.bindVertexArray(stitchVao); gl.drawElementsInstanced(gl.TRIANGLES, threads.length, gl.UNSIGNED_SHORT, 0, seen);
    },
    // [who, how many fibres, how long]
    fuzz(env, wearers) {
      fibre.use().set(env).set({ uFig, uPal, uRoot: fuzz.vert, uPartOf: partOf, ...fuzz }); gl.bindVertexArray(empty);
      for (const [who, n, wild] of wearers) { fibre.set({ uWho: who, uWild: wild }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 10, n); }
    },
  };
}
export { FIG, PAL };
