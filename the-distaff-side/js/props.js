// Everything that is not a mother: where it stands, how it moves, and how it is drawn. Also the lint in the air.
import { program, layout } from './gl.js';
import { LIGHT, FELT } from './light.js';
import { SHADOW_FS } from './folk.js';
import { onPath, indexAt, height } from './world.js';
import { colour as c, sin, cos, atan2, floor, min, abs, TAU, hash, mix, clamp, track, smooth } from './maths.js';

// kinds of movement in the shader
const STILL = 0, SWAY = 1, SPIN = 2, WING = 3, SWIM = 5, PULSE = 6, BREATHE = 7;

function places() {
  const out = []; let n = 0;
  // at: index along the line; off: distance from it, minus is behind it as the camera sees it
  const put = (name, i, off, scale = 1, yaw = 0, more = {}) => { const [x, z0] = onPath(i), z = z0 + off; const o = { name, i, x, z, y: height(x, z, i) + (more.dy || 0), yaw, scale, kind: STILL, amp: 0, seed: hash(n++ * 7 + 3), ...more }; out.push(o); return o; };
  const strew = (name, a, b, count, near, far, s0, s1, more = {}) => { for (let k = 0; k < count; k++) { const r = (j) => hash(n * 17 + j + 400); put(name, mix(a, b, (k + r(0)) / count), -mix(near, far, r(1) ** 1.4), mix(s0, s1, r(2)), r(3) * TAU, more); } };
  const beast = { kind: BREATHE, amp: 1 };

  put('house', 4.5, -9.5, 1, 0.5); put('house2', 1.6, -11.2, 1, 0.42); put('house3', 8.2, -9.2, 1, 0.62); put('washing', 9.5, -4.2, 1, 0.75, { kind: SWAY, amp: 0.02 });
  put('blossom', 11.5, -5.6, 1); put('tree', 14, -8, 1.2); put('blossom', -2, -9, 1.1);
  for (const [i, off, yaw, s] of [[6, -3.1, 1.2, 0], [12.6, -4.2, 2.6, 0], [17, -3.2, 0.6, 1], [18.4, -4.6, -0.8, 0], [21, -6, 2, 0], [27, -4.4, 1.2, 0], [31, -7, 0.3, 0], [38, -4, 2.2, 0], [44, -4.8, 0.7, 0]]) put(s ? 'shorn' : 'sheep', i, off, 1, yaw, beast);
  strew('tree', 14, 52, 13, 6, 34, 1, 1.7, { kind: SWAY, amp: 0.012 }); strew('poplar', 12, 46, 9, 9, 40, 1.1, 1.8, { kind: SWAY, amp: 0.012 }); strew('autumn', 26, 54, 9, 6, 30, 1, 1.6, { kind: SWAY, amp: 0.012 }); strew('bush', 4, 50, 16, 2.4, 14, 0.7, 1.4);
  strew('daisy', -3, 54, 80, 0.7, 6, 1.5, 2.3, { kind: SWAY, amp: 0.05 }); strew('poppy', -2, 52, 40, 0.8, 7, 1.3, 2, { kind: SWAY, amp: 0.05 }); strew('daisy', -3, 54, 54, -0.5, -4, 1.1, 1.7, { kind: SWAY, amp: 0.05 }); strew('poppy', -2, 52, 26, -0.6, -4, 1, 1.5, { kind: SWAY, amp: 0.05 });
  put('church', 28, -15, 1, 0.55); { const m = put('mill', 36, -12, 1, 0.75); put('sails', 36, -12, 1, 0.75, { x: m.x + sin(0.75) * 1.25, z: m.z + cos(0.75) * 1.25, y: m.y + 3.8, kind: SPIN, amp: 0.5 }); }
  // The near side is only seen from the air, so nothing there comes close to the path.
  for (const [name, a, b, count, more] of [['tree', -12, 52, 16], ['autumn', 4, 54, 9], ['poplar', -10, 44, 8], ['bush', -8, 50, 14], ['sheep', -4, 44, 13, beast], ['pine', 62, 86, 16], ['mammoth', 64, 82, 3, beast], ['acacia', 90, 132, 14], ['giraffe', 94, 116, 3, beast], ['canopy', 136, 182, 0], ['trunk', 136, 182, 14], ['treefern', 194, 227, 14], ['mesa', 228, 246, 4], ['scaletree', 240, 251, 6]]) strew(name, a, b, count, name === 'mesa' ? -30 : -11, -52, 1, name === 'sheep' ? 1.2 : 1.6, more);
  put('house3', -9, 17, 1, -2.4); put('house', 16, 21, 1, -2.7); put('hut', 53, 14, 1.1, -2.6); put('hut', 49, 19, 1, -2.2);
  put('house2', 22, -13, 1, 0.3); put('house', 32.5, -21, 1, 0.9);
  put('stones', 46, -10.5, 1, 0.4); for (const [i, off] of [[53, -5.4], [55.5, -8.6], [52.6, -13.5]]) put('hut', i, off, 1.1, 0.7);
  for (const [i, off, yaw] of [[56.6, -2.9, 0.9], [58.2, -4.6, 2.2], [60, -3.4, 0.3], [61.5, -6, 1.6]]) put('sheep', i, off, 1, yaw, beast);
  strew('pine', 61, 88, 22, 7, 40, 1, 2); for (const [i, off, yaw, s] of [[73.4, -3.9, 0.9, 0.55], [75, -6.2, 0.7, 1.05], [80, -8.6, 1.1, 1.2], [86, -15, 0.9, 1.25]]) put('mammoth', i, off, s, yaw, beast); strew('rock', 62, 86, 7, 2.6, 9, 0.8, 1.6);
  strew('acacia', 89, 134, 17, 5.5, 42, 1, 1.7, { kind: SWAY, amp: 0.006 }); for (const [i, off, yaw, s] of [[101, -8.5, 1.2, 1], [106, -12, 0.5, 1.15], [103, -7, 1.6, 0.62]]) put('giraffe', i, off, s, yaw, beast); strew('mound', 90, 126, 5, 6, 16, 0.7, 1.2); put('volcano', 134, -21, 0.62); strew('bush', 90, 134, 9, 3, 14, 0.7, 1.1); strew('rock', 100, 120, 5, 3, 10, 0.8, 1.5);
  strew('trunk', 134, 186, 34, 2.4, 22, 0.75, 1.25); strew('canopy', 134, 182, 26, 4, 20, 1.1, 1.8, { dy: 6.4 }); strew('fern', 134, 186, 26, 1.5, 7, 0.7, 1.3, { kind: SWAY, amp: 0.02 }); strew('toadstool', 136, 184, 16, 1.1, 3.4, 0.7, 1.6); strew('bush', 134, 180, 10, 2.2, 8, 0.8, 1.3);
  strew('stump', 183, 193, 12, 1.3, 10, 0.7, 1.5); strew('rock', 183, 194, 4, 2, 7, 0.6, 1);
  strew('treefern', 194, 227, 15, 3.4, 22, 0.8, 1.5, { kind: SWAY, amp: 0.008 }); strew('fern', 193, 228, 34, 1, 7, 0.55, 1.1, { kind: SWAY, amp: 0.02 }); strew('toadstool', 194, 222, 10, 0.8, 2.4, 0.5, 1); strew('toadstool', 138, 224, 14, -0.45, -1.1, 0.3, 0.55);
  put('rex', 219, -7.6, 0.6, 1.15, { ...beast, move: (o, t) => { const s = sin(t * 0.9); o.y = o.y0 + 0.12 * abs(s); o.roll = 0.03 * s; o.yaw = 1.15 + 0.06 * sin(t * 0.45); } }); put('sauropod', 236, -19, 1, 1.3, beast); put('sauropod', 243, -27, 1.25, 1.0, beast); put('nest', 225.6, 0.62, 0.8, 0.4);
  strew('mesa', 229, 246, 7, 15, 48, 0.35, 0.85); strew('dicynodont', 229, 240, 5, 1.9, 7, 0.7, 1.1, beast); strew('stump', 226, 240, 5, 2, 10, 0.8, 1.4); strew('rock', 228, 240, 5, 2, 9, 0.6, 1.2);
  strew('horsetail', 240, 258, 17, 1.8, 13, 0.7, 1.35, { kind: SWAY, amp: 0.01 }); strew('scaletree', 241, 252, 5, 7, 17, 0.5, 0.85); strew('fern', 239, 256, 16, 1.1, 5, 0.6, 1, { kind: SWAY, amp: 0.02 });
  for (const [i, off, h, s, p] of [[251.5, -1.25, 0.72, 0.8, 0], [256, -2.5, 1.15, 0.8, 2]]) { const fly = (o, t) => { o.x = o.x0 + 0.55 * sin(t * 0.7 + p) + 0.1 * sin(t * 5 + p); o.y = o.y0 + 0.16 * sin(t * 1.3 + p); o.z = o.z0 + 0.4 * cos(t * 0.5 + p); o.yaw = 1.1 + 0.6 * sin(t * 0.7 + p); }; put('dragonfly', i, off, s, 1, { dy: h, move: fly }); for (const m of [1, -1]) for (const f of [0, 1]) put('wing', i, off, s * (f ? 0.92 : 1), 1, { dy: h + 0.06 * s, move: (o, t) => { fly(o, t); o.x += sin(o.yaw) * (0.16 - f * 0.14) * s; o.z += cos(o.yaw) * (0.16 - f * 0.14) * s; }, kind: WING, amp: m * (1 + f * 0.2) }); }
  strew('shell', 253, 268, 12, 0.7, 4, 0.7, 1.5); strew('shell', 254, 284, 12, -0.45, -1.3, 0.5, 0.9); strew('trilobite', 284, 302, 9, -0.35, -1, 0.35, 0.55); strew('rock', 252, 266, 6, 1.8, 14, 0.8, 1.8); strew('rock', 270, 302, 12, 1.4, 10, 0.4, 0.9);
  strew('kelp', 276, 298, 24, 1.6, 14, 0.75, 1.3, { kind: SWAY, amp: 0.05 }); strew('crinoid', 279, 304, 24, 0.95, 7, 0.6, 1.15, { kind: SWAY, amp: 0.06 }); strew('coral', 272, 306, 26, 0.9, 9, 0.5, 1.25); strew('ammonite', 268, 300, 9, 0.7, 3, 0.7, 1.4); strew('ammonite', 266, 296, 9, -0.4, -1.2, 0.5, 0.9);
  for (let k = 0; k < 9; k++) put('jelly', 283 + k * 3.2, -2.4 - hash(k + 50) * 7, 0.6 + hash(k + 60) * 0.8, 0, { dy: 1.5 + hash(k + 70) * 1.8, kind: PULSE, amp: 1, move: (o, t) => { o.y = min(-0.9, o.y0 + 0.25 * sin(t * 0.4 + k * 2)); } });
  put('dunk', 293, -7.5, 0.72, -1, { dy: 0, kind: SWIM, amp: 0.3, move: (o, t) => { const a = t * 0.12 + 1; o.x = o.x0 + 5 * sin(a); o.z = o.z0 - 3 + 3.4 * cos(a); o.y = min(-1.05, height(o.x, o.z) + 1.1 + 0.15 * sin(a * 3)); o.yaw = atan2(5 * cos(a), -3.4 * sin(a)); } });
  strew('trilobite', 286, 314, 22, 0.55, 4.5, 0.4, 1); for (const [i, off, h, p] of [[298, -3, 1.2, 0], [305, -4.6, 1.6, 3]]) put('anomalo', i, off, 0.7, 1, { dy: h, kind: SWIM, amp: 0.16, move: (o, t) => { const a = t * 0.22 + p; o.x = o.x0 + 2.2 * sin(a); o.z = o.z0 + 1.1 * sin(a * 2); o.y = o.y0 + 0.2 * sin(a * 1.7); o.yaw = atan2(2.2 * cos(a), 2.2 * cos(a * 2)); } });
  strew('charnia', 302, 324, 32, 0.8, 7, 0.5, 1.3, { kind: SWAY, amp: 0.05 }); strew('rock', 304, 345, 12, 1.1, 7, 0.3, 0.8);
  strew('vent', 321, 342, 13, 1.6, 9, 0.6, 1.25);
  const end = put('distaff', 348.7, -0.12, 0.5, 0.3); put('fleece', 348.7, -0.12, 0.52, 0.3, { dy: 0.98, kind: SWAY, amp: 0.012 }); out.origin = [end.x, end.y + 0.98, end.z];
  // Nothing grows through a building.
  const walls = out.filter((o) => /^(house|church|mill|hut|stones|washing)/.test(o.name)), soft = /^(tree|autumn|poplar|blossom|bush|pine|sheep|shorn)$/; for (let k = out.length - 1; k >= 0; k--) { const o = out[k]; if (soft.test(o.name) && walls.some((b) => Math.hypot(o.x - b.x, o.z - b.z) < (b.name === 'stones' ? 4.2 : b.name === 'church' ? 4 : 2.6) + (o.name === 'bush' ? 0 : 0.6))) out.splice(k, 1); }
  for (const o of out) { o.x0 = o.x; o.y0 = o.y; o.z0 = o.z; o.roll = 0; o.i = indexAt(o.x); }
  return out;
}

const MOVE = `
layout(location=4) in vec4 aPlace; layout(location=5) in vec4 aHow; uniform float uTime;
void settle(inout vec3 p, inout vec3 n){
  float t = uTime, k = aHow.y, a = aHow.z, s = aHow.w * 40.; int kind = int(k);
  if (kind == ${SWAY}) { float y = max(p.y, 0.), w = a * y * sqrt(y + .3); p.x += w * sin(t * 1.1 + s + y * .7); p.z += w * .6 * sin(t * .8 + s * 2. + y * .9); }
  if (kind == ${SPIN}) { float r = t * a, c = cos(r), q = sin(r); p.xy = mat2(c, q, -q, c) * p.xy; n.xy = mat2(c, q, -q, c) * n.xy; }
  if (kind == ${WING}) { p.x *= sign(a); n.x *= sign(a); float r = sin(t * 34. + abs(a) * 4.) * .5 * sign(a), c = cos(r), q = sin(r); p.xy = mat2(c, q, -q, c) * p.xy; n.xy = mat2(c, q, -q, c) * n.xy; }
  if (kind == ${SWIM}) { float w = a * (.15 + .16 * abs(p.z - 1.)) ; p.x += w * sin(t * 2.2 - p.z * 1.1 + s); p.y += .04 * sin(t * 3. + p.z * 4. + abs(p.x) * 6.) * smoothstep(.3, .7, abs(p.x)); }
  if (kind == ${PULSE}) { float q = sin(t * 1.6 + s); float e = p.y > -.2 ? 1. + .09 * q : 1. + .09 * q * exp(p.y + .2); p.xz *= e; p.y *= 1. - .1 * q * step(-.2, p.y); p.x += .05 * p.y * sin(t * 1.1 + p.y * 3. + s); }
  if (kind == ${BREATHE}) { p += n * .012 * sin(t * 1.3 + s) * smoothstep(.2, .5, p.y); }
  float c = cos(aPlace.w), q = sin(aPlace.w); mat2 r = mat2(c, -q, q, c); p.xz = r * p.xz; n.xz = r * n.xz; p = p * aHow.x + aPlace.xyz;
  if (kind == ${SWAY} && aPlace.y < -.2 && p.y > -.12) { float over = p.y + .12; p.x += over * .8; p.z += over * .3 * sin(s); p.y = -.12 + .04 * sin(over * 3. + t); } // weed lies along the surface
}`;
const VS = `layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC; uniform mat4 uVP; ${MOVE} out vec3 vP, vN, vL, vLN; out vec4 vC; out vec2 vS;
void main(){ vec3 p = aP, n = normalize(aN.xyz); vL = p * aHow.x; vLN = n; settle(p, n); vP = p; vN = n; vC = vec4(aC.rgb * aC.rgb * (.9 + .2 * fract(aHow.w * 7.)), aC.a); vS = vec2(aN.w, aHow.w); gl_Position = uVP * vec4(p, 1.); }`;
const FS = `in vec3 vP, vN, vL, vLN; in vec4 vC; in vec2 vS; out vec4 o; ${LIGHT} ${FELT} uniform float uSelf;
void main(){ vec3 bend, n = normalize(vN); vec4 f = felt(vL + vS.y * 3., vLN, 1.35, bend); n = normalize(n + bend * 1.1); vec3 c = vC.rgb * (.5 + .85 * f.b) * (.86 + .28 * f.a); vec3 l = wool(c, n, vP, vS.x, shadowAt(vP, normalize(vN)), .6);
  l += vC.rgb * (step(.97, vC.a) * 1.7 + 0.) + vC.rgb * vec3(2.1, 1.25, .55) * uSelf * (.3 + .9 * f.b) * (.75 + .25 * vN.y); o = vec4(fold10(air(l, vP)), 1.); }`;
const SHADOW_VS = `layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; uniform mat4 uVP; ${MOVE} void main(){ vec3 p = aP, n = normalize(aN.xyz); settle(p, n); gl_Position = uVP * vec4(p, 1.); }`;
const HAIR_VS = `layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC; uniform mat4 uVP; uniform vec2 uPixel; uniform float uSelf, uThick, uBeat; ${MOVE.replace('layout(location=4) in vec4 aPlace; layout(location=5) in vec4 aHow;', 'uniform vec4 aPlace, aHow;')} ${LIGHT} out vec4 vC;
void main(){
  int seg = gl_VertexID >> 1; float s = float(gl_VertexID & 1) * 2. - 1., t = float(seg) / 4., k = float(gl_InstanceID), h1 = hash1(k + 1.7), h2 = hash1(k * 1.3 + 5.1), h3 = hash1(k * 2.1 + uBeat * 13.); vec3 p = aP, n = normalize(aN.xyz); settle(p, n);
  float len = aC.a * .5 * aHow.x * (.4 + .75 * h1); bool lit = aC.a > .97; vec3 down = vec3(0, -1, 0), g = normalize(cross(n, vec3(h1 - .5, h2 - .5, .37 - h1 * h2)) + down * smoothstep(.12, .4, aC.a) * 1.6 + 1e-4); g = normalize(g - n * dot(g, n)); vec3 q = cross(n, g); float w = 1.2 + h2 * 3., a = t * w;
  p += len * (g * sin(a) / w * 1.3 + n * ((1. - cos(a)) / w * .5 + t * .4) + q * sin(t * 6. + h1 * 6.3 + h3 * .4) * .13 * t); vec4 e = uVP * vec4(p, 1.); vec3 along = n * .6 + g * cos(a); vec4 d = uVP * vec4(p + along * .01, 1.); vec2 dir = normalize((d.xy / d.w - e.xy / e.w) / uPixel + 1e-6); float px = uThick * aHow.x / e.w * uVP[1][1] / uPixel.y * mix(1.25, .35, t), wide = max(px, .6);
  e.xy += vec2(-dir.y, dir.x) * uPixel * s * wide * e.w; gl_Position = lit || e.w < .1 ? vec4(2, 2, 2, 1) : e; vec3 c = aC.rgb * aC.rgb * (.55 + .7 * h2) * (.7 + .5 * t); float sh = shadowAt(p, n); vec3 l = wool(c, normalize(n + along * .35), p, mix(aN.w, 1., t * .6), sh, .9); l += sqrt(c) * uSunCol * pow(max(0., dot(normalize(p - uEye), uSun)), 5.) * .4 * sh * t + c * vec3(2.6, 1.5, .62) * uSelf * (.35 + .8 * t); vC = vec4(fold10(air(l, p)), clamp(px / wide, .25, 1.) * mix(1., .6, t));
}`;
const HAIR_FS = 'in vec4 vC; out vec4 o; void main(){ o = vC; }';

// ---- lint: down, snow, ash, embers, glow-worms, bubbles ----
const MOTE_VS = `uniform mat4 uVP; uniform vec2 uPixel; uniform vec4 uBox, uWind, uMote; uniform vec3 uMoteCol; uniform float uTime; ${LIGHT} out vec2 vQ; out vec4 vC; flat out float vR;
void main(){ float k = float(gl_InstanceID); vec3 h = vec3(hash1(k + .3), hash1(k * 1.7 + 2.1), hash1(k * 2.3 + 4.7)); vec3 p = h * uBox.w * vec3(2, 1.1, 2) + uWind.xyz * uTime * (.6 + .8 * h.z) + .16 * uBox.w * .2 * vec3(sin(uTime * .7 + k), sin(uTime * .5 + k * 2.), cos(uTime * .6 + k * 3.)); vec3 b = uBox.w * vec3(2, 1.1, 2); p = mod(p - uBox.xyz + b * .5, b) - b * .5 + uBox.xyz;
  float dist = length(p - uEye), r = uMote.x * (.4 + 1.2 * h.y * h.y) * uBox.w; vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vec4 e = uVP * vec4(p, 1.); float fade = smoothstep(uBox.w, uBox.w * .6, dist) * smoothstep(uBox.w * .06, uBox.w * .16, dist) * smoothstep(1., .98, k / uMote.y / 700.); float a = k + uTime * (h.x - .5); vQ = mat2(cos(a), sin(a), -sin(a), cos(a)) * q; vR = h.x;
  float tw = mix(1., pow(.5 + .5 * sin(uTime * (1. + h.y * 2.) + k * 9.), 3.) * 1.4, uMote.w); vec3 c = mix(wool(uMoteCol, vec3(0, 1, 0), p, 1., 1., 1.) + uMoteCol * uSunCol * .5 * pow(max(0., dot(normalize(p - uEye), uSun)), 6.), uMoteCol * 5., uMote.z) * tw; vC = vec4(fold10(air(c, p)), fade * tw); e.xy += q * r * uVP[1][1] * vec2(uPixel.x / uPixel.y, 1.); gl_Position = fade <= 0. ? vec4(2, 2, 2, 1) : e; }`;
const MOTE_FS = `in vec2 vQ; in vec4 vC; flat in float vR; out vec4 o; uniform vec4 uMote; void main(){ float r = length(vQ), a = atan(vQ.y, vQ.x); float fluff = smoothstep(1., .1, r * (1.1 + .16 * sin(a * 5. + vR * 20.) + .12 * sin(a * 11. + r * 6.))); float m = mix(fluff * .8, pow(max(0., 1. - r), 2.5), uMote.z); if (m * vC.a < .02) discard; o = vec4(vC.rgb, m * vC.a); }`;
// [at, { colour, size, share, glow, twinkle, wind }]
const mote = track([[0, '#fff6e0', 0.0024, 0.22, 0, 0, [0.12, 0.02, 0.05]], [44, '#ffe2b0', 0.0024, 0.25, 0.1, 0, [0.12, 0.02, 0.05]], [60, '#ffffff', 0.0036, 0.6, 0, 0, [0.25, -0.32, 0.1]], [68, '#ffffff', 0.004, 1, 0, 0, [0.35, -0.42, 0.12]], [82, '#ffffff', 0.003, 0.4, 0, 0, [0.3, -0.2, 0.1]], [90, '#ffd890', 0.002, 0.45, 0.1, 0, [0.2, 0.02, 0.05]], [126, '#ffe0a0', 0.002, 0.4, 0.1, 0, [0.1, 0.02, 0.05]], [146, '#f0ffb0', 0.002, 0.45, 0.25, 0.3, [0.03, 0.02, 0.02]], [172, '#ffe87a', 0.0026, 0.3, 0.9, 1, [0.03, 0.02, 0.02]], [184, '#ff9a4a', 0.0026, 0.6, 0.6, 0.6, [0.1, 0.15, 0.03]],
  [188, '#ff7a2c', 0.0026, 1, 0.75, 0.6, [0.2, 0.3, 0.05]], [192, '#c8b0a0', 0.0032, 0.9, 0.1, 0.1, [0.15, -0.2, 0.05]], [198, '#baffb0', 0.0032, 0.32, 1, 1, [0.03, 0.02, 0.02]], [214, '#c8ffb8', 0.003, 0.3, 1, 1, [0.03, 0.02, 0.02]], [224, '#ffd8b0', 0.002, 0.3, 0.1, 0, [0.1, 0.02, 0.05]], [232, '#ffb070', 0.002, 0.6, 0.1, 0, [0.4, 0.02, 0.1]], [245, '#fff0b0', 0.0018, 0.4, 0.2, 0.3, [0.05, 0.02, 0.02]], [258, '#ffffff', 0.002, 0.15, 0, 0, [0.15, 0.02, 0.05]], [272, '#e8ffff', 0.0018, 0.5, 0.04, 0, [0.02, 0.1, 0.01]], [300, '#c8d8ff', 0.0018, 0.6, 0.12, 0.3, [0.02, 0.03, 0.01]], [320, '#8ab4ff', 0.003, 0.5, 0.9, 1, [0.02, 0.02, 0.01]], [336, '#ffcf8a', 0.0028, 0.6, 0.9, 0.8, [-0.06, 0.03, 0.01]], [346, '#ffd898', 0.003, 0.8, 0.9, 0.7, [-0.1, 0.04, 0.02]]].map(([at, col, size, share, glow, tw, wind]) => [at, { col: c(col), size, share, glow, tw, wind }]), (t) => t);

export function props(gl) {
  const body = program(gl, VS, FS, 'thing'), hair = program(gl, HAIR_VS, HAIR_FS, 'thing fibre'), shadow = program(gl, SHADOW_VS, SHADOW_FS, 'thing shadow'), motes = program(gl, MOTE_VS, MOTE_FS, 'mote'), empty = gl.createVertexArray();
  const all = places(), kinds = {}; for (const o of all) (kinds[o.name] ||= { places: [], mesh: null, seen: 0, near: [] }).places.push(o);
  const attrs = [[0, 3, gl.FLOAT, false, 20, 0], [1, 4, gl.BYTE, true, 20, 12], [2, 4, gl.UNSIGNED_BYTE, true, 20, 16]], buf = new Float32Array(200 * 8);
  return {
    origin: all.origin, wanted: Object.keys(kinds).length, got: 0,
    add(m) {
      const k = kinds[m.name]; if (!k) return; const list = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, list); gl.bufferData(gl.ARRAY_BUFFER, k.places.length * 32, gl.DYNAMIC_DRAW);
      k.mesh = { n: m.index.length, list, size: m.size, fibres: m.fibres, vao: layout(gl, [{ data: m.mesh, attrs }, { data: list, attrs: [[4, 4, gl.FLOAT, false, 32, 0, 1], [5, 4, gl.FLOAT, false, 32, 16, 1]] }], m.index), hair: layout(gl, [{ data: m.hair, attrs: attrs.map((a) => [...a, 1]) }]) }; this.got++;
    },
    choose(t, u, ahead, behind, view, fwd) {
      for (const name in kinds) {
        const k = kinds[name]; k.seen = 0; k.near.length = 0; if (!k.mesh) continue; k.born ??= t; const age = min(1, (t - k.born) / 0.7), up = age >= 1 ? 1 : 1 - (1 - age) ** 3 * cos(age * 7); // springs up when it arrives
        for (const o of k.places) {
          if (o.i < u - behind - 7 || o.i > u + ahead + 12) continue; if (o.move) o.move(o, t);
          const dx = o.x - view.eye[0], dy = o.y - view.eye[1], dz = o.z - view.eye[2], along = dx * fwd[0] + dy * fwd[1] + dz * fwd[2], big = k.mesh.size * o.scale; if (along < -big * 0.6) continue;
          buf.set([o.x, o.y, o.z, o.yaw, (o.now = o.scale * up), o.kind, o.amp, o.seed], k.seen++ * 8); const d = Math.hypot(dx, dy, dz) / big; if (d < 5.5) k.near.push([o, d]);
        }
        if (k.seen) { gl.bindBuffer(gl.ARRAY_BUFFER, k.mesh.list); gl.bufferSubData(gl.ARRAY_BUFFER, 0, buf, 0, k.seen * 8); }
      }
    },
    each(p, set) { for (const name in kinds) { const k = kinds[name]; if (!k.mesh || !k.seen) continue; if (set) p.set({ uSelf: name === 'fleece' ? 0.85 : 0 }); gl.bindVertexArray(k.mesh.vao); gl.drawElementsInstanced(gl.TRIANGLES, k.mesh.n, gl.UNSIGNED_INT, 0, k.seen); } },
    shadow(uVP, uTime) { this.each(shadow.use().set({ uVP, uTime })); },
    draw(env, tex) { this.each(body.use().set(env).set({ uFelt: tex.felt }), true); },
    fuzz(env, detail) {
      hair.use().set(env); let budget = 60000 * mix(0.3, 1, detail);
      for (const name in kinds) for (const [o, d] of kinds[name].near) { const m = kinds[name].mesh, n = floor(min(budget, m.fibres * clamp(1.5 / d, 0.1, 1) * mix(0.4, 1, detail))); if (n < 50) continue; budget -= n; hair.set({ uSelf: name === 'fleece' ? 0.85 : 0, uThick: 0.0035 * Math.sqrt(m.size / 2.5) * mix(1, 1.6, smooth(1, 5, d)), aPlace: [o.x, o.y, o.z, o.yaw], aHow: [o.now, o.kind, o.amp, o.seed] }); gl.bindVertexArray(m.hair); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 10, n); }
    },
    lint(env, u, eye, fwd, size, t) {
      const m = mote(u), box = 7 * size, n = floor(700 * m.share); motes.use().set(env).set({ uBox: [eye[0] + fwd[0] * box * 0.55, eye[1] + fwd[1] * box * 0.4 + 0.1 * size, eye[2] + fwd[2] * box * 0.55, box], uWind: [...m.wind.map((v) => v * size), 0], uMote: [m.size, m.share, m.glow, m.tw], uMoteCol: m.col, uTime: t }); gl.bindVertexArray(empty); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.depthMask(true); gl.disable(gl.BLEND);
    },
  };
}
