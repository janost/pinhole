// The country the line walks through: the path, the lie of the land, its colours, and the light at each point.
import { sin, cos, max, min, abs, floor, TAU, mix, clamp, smooth, bump, noise, fbm, track, colour as c, V } from './maths.js';
import { animal, LAST } from './rig.js';

export const N = LAST + 1;

// ---- where everybody stands ----
export const place = [];
{
  let x = 0, z = 0;
  for (let i = 0; i < N; i++) {
    const turn = 0.56 * sin(i * TAU / 92 + 0.9) + 0.24 * sin(i * TAU / 37 + 2);
    if (i) { const a = animal(i), b = animal(i - 1), gap = a.reach * a.S + b.reach * b.S; x -= cos(turn) * gap; z -= sin(turn) * gap; }
    place.push({ x, z, turn });
  }
}
const LEFT = place[N - 1].x - 45, RIGHT = 34;
// Index along the line for a place in the world, and back. Past either end the line carries on straight.
export function indexAt(x) {
  if (x >= 0) return -x; if (x <= place[N - 1].x) return N - 1 + (place[N - 1].x - x) * 2;
  let a = 0, b = N - 1; while (b - a > 1) { const m = a + b >> 1; if (place[m].x > x) a = m; else b = m; }
  return a + (place[a].x - x) / (place[a].x - place[b].x);
}
export function onPath(i) {
  if (i <= 0) return [-i, place[0].z]; if (i >= N - 1) return [place[N - 1].x - (i - N + 1) * 0.5, place[N - 1].z];
  const a = floor(i), f = i - a, p = place[a], q = place[a + 1]; return [mix(p.x, q.x, f), mix(p.z, q.z, f)];
}

// ---- the lie of the land ----
const base = track([[-40, 1.9], [0, 1.6], [20, 2.0], [48, 1.8], [66, 2.6], [82, 2.2], [100, 1.7], [130, 1.9], [170, 2.2], [200, 1.7], [225, 2.1], [240, 1.7], [252, 0.95], [258, 0.42], [264, 0.0], [270, -0.75], [278, -1.7], [290, -2.6], [306, -3.6], [320, -5.4], [346, -7.4], [400, -8.4]], (t) => t);
const hills = track([[-40, 3.2], [0, 3.4], [30, 4.4], [52, 5], [70, 9], [86, 5], [100, 2.4], [130, 3.4], [170, 4], [200, 4], [226, 3], [236, 6], [246, 3], [256, 1.2], [266, 0.7], [290, 1.6], [320, 3.6], [346, 4], [400, 4]]);
export function height(x, z, i = indexAt(x)) {
  const off = z - onPath(i)[1], far = abs(off), wild = hills(i), back = off < 0;
  let h = base(i) + 0.26 * noise(x * 0.16, z * 0.16, 3) * smooth(0.3, 5, far) + 0.3 * noise(x * 0.055, 1.7, 5) * min(1, wild / 3);
  h += wild * (0.42 + 0.9 * fbm(x * 0.03 + 7, z * 0.03, 11, 3)) * smooth(back ? 5 : 9, back ? 46 : 60, far) * (back ? 1 : 0.35);
  if (!back) h -= 0.07 * min(off, 7);
  // Ripples of sand, in the desert and on the shore.
  h += 0.05 * sin(off * 2.1 + 2.5 * noise(x * 0.2, z * 0.2, 9)) * smooth(0.8, 3, far) * (bump(222, 230, 238, 244, i) + 0.4 * bump(250, 256, 285, 300, i));
  return i < 254 ? max(h, 0.25) : h;
}

// ---- how it is dyed: [at, base, second colour, field or patch colour, length of the pile] ----
const LAND = [[-40, '#4a7a3e', '#6b934a', '#a3954c', 1], [14, '#4a7a3e', '#6b934a', '#a3954c', 1], [30, '#5f853e', '#88984a', '#b8893a', 0.95], [46, '#8c8a40', '#a89850', '#7a6a34', 0.9], [59, '#b9b19a', '#dfe0dc', '#8a8a78', 0.4], [66, '#cdd6e2', '#e2e2e2', '#a9bbd4', 0.24], [80, '#cbd2da', '#dedcd4', '#a4aa9c', 0.3], [87, '#b89a54', '#c9ae66', '#8f8040', 0.9],
  [97, '#b08a4a', '#c6a464', '#96683a', 1.15], [122, '#b08f3c', '#c9a850', '#7d7a34', 1.1], [136, '#5a6f2c', '#76853a', '#3f5426', 0.95], [166, '#3f5a2a', '#587536', '#2c4426', 0.85], [180, '#3a4c40', '#4d6150', '#2c3a38', 0.7], [186, '#4a4440', '#5e5650', '#38302e', 0.35], [190, '#46423e', '#5c5450', '#7a3a24', 0.3], [195, '#2f5140', '#416a4c', '#223c38', 0.9], [214, '#3f6a3c', '#5d8748', '#2b4a34', 0.95],
  [226, '#b0603a', '#c97a48', '#8a4430', 0.3], [238, '#b45a34', '#cd7a4a', '#7a3a2a', 0.26], [245, '#6f7038', '#8a8a48', '#4a5230', 0.9], [252, '#8a8450', '#c2ad78', '#5f6a40', 0.5], [259, '#dcc094', '#ead3ab', '#c9a276', 0.22], [272, '#d3bf98', '#dccdaa', '#a99f7c', 0.24], [288, '#9aa890', '#b4b89c', '#6a8478', 0.35], [304, '#7a7f8c', '#96909c', '#5a5a74', 0.4], [320, '#4a4a60', '#5c5670', '#35344c', 0.4], [336, '#4a3f4a', '#6a5650', '#33283a', 0.55], [400, '#4a3f4a', '#6a5650', '#33283a', 0.55]];
const land = track(LAND.map(([at, a, b, d, l]) => [at, { a: c(a), b: c(b), d: c(d), l }]), (t) => t);
function ground(x, off, z, i) {
  const k = land(i + 3 * noise(x * 0.3, z * 0.3, 21)), n = fbm(x * 0.21, z * 0.21, 31, 4), m = fbm(x * 0.05, z * 0.05, 41, 3); let col = V.mix(k.a, k.b, smooth(-0.35, 0.35, n)), l = k.l;
  // Farmland: a quilt of fields with hedges, from the house back to the first farmers.
  const farm = bump(-60, -50, 40, 54, i) * smooth(7, 11, abs(off));
  if (farm > 0) {
    const u = x * 0.11 + 0.8 * noise(x * 0.04, z * 0.04, 51), v = z * 0.13 + 0.8 * noise(x * 0.04, z * 0.04, 52), a = floor(u), b = floor(v), r = hashy(a, b), edge = min(u - a, a + 1 - u, v - b, b + 1 - v), row = sin((r > 0.5 ? x : z) * 5) * 0.5 + 0.5;
    const crop = r < 0.22 ? c('#d9b44a') : r < 0.36 ? c('#8a5c3a') : r < 0.55 ? c('#5f7f30') : r < 0.7 ? c('#a9b04c') : r < 0.8 ? c('#c98a5a') : k.a;
    col = V.mix(col, V.mix(crop, V.mul(crop, 0.72), row * (r < 0.36 ? 0.9 : 0.4)), farm * 0.92); col = V.mix(col, c('#2f4a22'), farm * smooth(0.075, 0.03, edge)); l = mix(l, 0.8, farm);
  } else col = V.mix(col, k.d, smooth(0.02, 0.42, m) * 0.75 * smooth(1, 5, abs(off)));
  // Bare rock and snow on the high ground, embers in the ash.
  const h = height(x, z, i); col = V.mix(col, c('#f4f4f6'), smooth(6.5, 9, h) * bump(44, 60, 82, 94, i));
  if (i > 183 && i < 194) col = V.mix(col, c('#ff5a14'), bump(184, 187, 191, 194, i) * smooth(0.36, 0.5, noise(x * 1.3, z * 1.3, 61)) * 0.8);
  col = V.mix(col, V.mix(k.b, c('#b89a6a'), 0.35), 0.4 * smooth(0.55, 0.1, abs(off)) * (i < 262 ? 1 : 0)); // trodden, where they stand
  if (i > 100 && i < 118 && abs(off) < 14) col = V.mix(col, c('#a59a8c'), 0.75 * bump(104, 107, 112, 116, i) * smooth(14, 8, abs(off)));
  return [...col, l * smooth(-0.05, 0.4, abs(off) + 0.25)];
}
const hashy = (a, b) => { const s = sin(a * 127.1 + b * 311.7) * 43758.5453; return s - floor(s); };

// ---- sampled for the graphics card: columns along x, rows spreading out from the path ----
const K = 3, asinh = Math.asinh, OUT = 130, IN = 95, V0 = asinh(OUT / K), V1 = asinh(IN / K);
export const COLS = 640, ROWS = 104, DW = 1536, DH = 192, frame = { left: LEFT, right: RIGHT, k: K, v0: V0, v1: V1 };
const rowOff = (v) => K * Math.sinh(v * (V0 + V1) - V0), colX = (u) => mix(LEFT, RIGHT, u);
// GLSL that turns a world position into map coordinates
export const MAP = `uniform sampler2D uLand, uPile, uWay; const vec2 SPAN = vec2(${LEFT.toFixed(4)}, ${RIGHT.toFixed(4)});
float way(float x){ return texture(uWay, vec2((x - SPAN.x) / (SPAN.y - SPAN.x) * ${((COLS - 1) / COLS).toFixed(6)} + ${(0.5 / COLS).toFixed(6)}, .5)).x; }
vec2 onMap(float x, float off){ return vec2((x - SPAN.x) / (SPAN.y - SPAN.x), (asinh(off / ${K}.) + ${V0.toFixed(5)}) / ${(V0 + V1).toFixed(5)}); }
float landAt(vec2 m){ vec2 g = clamp(m, 0., 1.) * vec2(${COLS - 1}, ${ROWS - 1}); ivec2 i = min(ivec2(g), ivec2(${COLS - 2}, ${ROWS - 2})); vec2 f = g - vec2(i); return mix(mix(texelFetch(uLand, i, 0).x, texelFetch(uLand, i + ivec2(1, 0), 0).x, f.x), mix(texelFetch(uLand, i + ivec2(0, 1), 0).x, texelFetch(uLand, i + ivec2(1, 1), 0).x, f.x), f.y); }
vec4 pileAt(float x, float off){ vec4 p = texture(uPile, onMap(x, off)); return vec4(p.rgb * p.rgb, p.a * 1.25); }`;

export function* survey() {
  const relief = new Float32Array(COLS * ROWS * 4), pile = new Uint8Array(DW * DH * 4), way = new Float32Array(COLS * 4);
  for (let u = 0; u < COLS; u++) {
    const x = colX(u / (COLS - 1)), i = indexAt(x), z0 = onPath(i)[1]; way[u * 4] = z0;
    for (let v = 0; v < ROWS; v++) { const z = z0 + rowOff(v / (ROWS - 1)), h = height(x, z, i), e = 0.12, o = (v * COLS + u) * 4; relief[o] = h; relief[o + 1] = (height(x + e, z) - height(x - e, z)) / (2 * e); relief[o + 2] = (height(x, z + e, i) - height(x, z - e, i)) / (2 * e); }
    if (u % 24 === 23) yield;
  }
  for (let u = 0; u < DW; u++) {
    const x = colX((u + 0.5) / DW), i = indexAt(x), z0 = onPath(i)[1];
    for (let v = 0; v < DH; v++) { const off = rowOff((v + 0.5) / DH), g = ground(x, off, z0 + off, i), o = (v * DW + u) * 4; for (let k = 0; k < 3; k++) pile[o + k] = 255 * Math.sqrt(clamp(g[k])); pile[o + 3] = 255 * clamp(g[3] / 1.25); }
    if (u % 24 === 23) yield;
  }
  return { relief, pile, way };
}

// ---- the light: everything the sky and the air do, by place in the line ----
const L = (o) => ({ top: c(o.top), mid: c(o.mid), low: c(o.low), cloud: c(o.cloud), clouds: o.clouds, sun: V.norm(o.sun), sunCol: V.mul(c(o.sunCol), o.power * 0.78), sky: V.mul(c(o.sky), o.fill * 0.8), bounce: V.mul(c(o.bounce), o.fill * 0.62), fog: c(o.fog), haze: o.haze * 0.72, glow: V.mul(c(o.sunCol), o.glow * 0.7), stars: o.stars || 0, disc: o.disc, deep: c(o.deep || '#1f6f86'), murk: o.murk || 0.05, lamp: o.lamp || 0 });
const morning = { top: '#3f86bd', mid: '#9cc7d8', low: '#f7dfae', cloud: '#fff4e2', clouds: 0.62, sun: [-0.42, 0.4, -0.62], sunCol: '#ffd59a', power: 3.9, sky: '#bcd4ee', fill: 0.92, bounce: '#cdb67a', fog: '#e6dcc0', haze: 0.0125, glow: 0.35, disc: 0.055 };
const Lk = (o) => L({ ...morning, ...o });
const LIGHTS = [
  [0, Lk({})], [16, Lk({ top: '#4a8fc4', clouds: 0.7 })],
  [34, Lk({ top: '#5a7fae', mid: '#d9b9a0', low: '#ffc56e', cloud: '#ffe3bf', clouds: 0.66, sun: [-0.5, 0.3, -0.6], sunCol: '#ffbe70', fog: '#eccf9f' })],
  [48, Lk({ top: '#4b4f86', mid: '#d07a6c', low: '#ffae54', cloud: '#ff9a72', clouds: 0.74, sun: [-0.62, 0.2, -0.55], sunCol: '#ff9a4c', power: 4.4, sky: '#a89ac8', bounce: '#c98a5c', fog: '#e8a274', haze: 0.015 })],
  [67, Lk({ top: '#56749e', mid: '#a9bccf', low: '#f3d9cf', cloud: '#e8edf3', clouds: 0.8, sun: [-0.5, 0.26, -0.62], sunCol: '#ffd9bd', power: 2.9, sky: '#a9c2ea', fill: 1, bounce: '#b4c4dc', fog: '#d5dce6', haze: 0.022, glow: 0.2, disc: 0.045 })],
  [87, Lk({ top: '#5a93b4', mid: '#c9d2b8', low: '#fbe0a4', clouds: 0.45, sunCol: '#ffd488' })],
  [100, Lk({ top: '#4d86a4', mid: '#e8c07a', low: '#ffb84c', cloud: '#ffe0a4', clouds: 0.4, sun: [-0.6, 0.22, -0.55], sunCol: '#ffb866', power: 3.7, sky: '#b6b6c0', bounce: '#d69a4a', fog: '#e2b684', haze: 0.014, glow: 0.42, disc: 0.1 })],
  [124, Lk({ top: '#4d86a4', mid: '#dcc88a', low: '#ffce74', cloud: '#fff0cc', clouds: 0.55, sun: [-0.45, 0.36, -0.6], sunCol: '#ffcd7c', power: 4.4, fog: '#dccf94', haze: 0.017 })],
  [142, Lk({ top: '#2f5f4a', mid: '#7fa05c', low: '#d9dc8a', cloud: '#c9d89a', clouds: 0.5, sun: [-0.3, 0.6, -0.6], sunCol: '#ffeaa0', power: 3.6, sky: '#8fb88a', fill: 0.8, bounce: '#8a8a40', fog: '#9fae62', haze: 0.034, glow: 0.5 })],
  [166, Lk({ top: '#244e48', mid: '#5f8a5c', low: '#cbb868', cloud: '#a8c08a', clouds: 0.5, sun: [-0.4, 0.42, -0.6], sunCol: '#ffd884', power: 3.6, sky: '#7fa898', fill: 0.75, bounce: '#6f7a3c', fog: '#7c9258', haze: 0.036, glow: 0.5 })],
  [180, Lk({ top: '#2b2a55', mid: '#7a5a7c', low: '#d98a6a', cloud: '#a06a80', clouds: 0.7, sun: [-0.55, 0.24, -0.5], sunCol: '#ff9a78', power: 2.4, sky: '#7a7ab4', fill: 0.7, bounce: '#6a5a5c', fog: '#7c6478', haze: 0.034, glow: 0.4 })],
  [187, Lk({ top: '#1c1716', mid: '#4a2e26', low: '#c24a1c', cloud: '#3a2c28', clouds: 1, sun: [-0.12, 0.42, -0.75], sunCol: '#ff6a2c', power: 1.7, sky: '#9a7868', fill: 0.9, bounce: '#8a4a30', fog: '#5a2f22', haze: 0.042, glow: 0.5, disc: 0 })],
  [191.5, Lk({ top: '#131228', mid: '#3a2a44', low: '#d9603a', cloud: '#5a3a4a', clouds: 0.6, sun: [-0.12, 0.42, -0.75], sunCol: '#ff8a4a', power: 2.6, sky: '#9a7868', fill: 0.9, bounce: '#8a4a30', fog: '#6a3424', haze: 0.036, glow: 0.35, disc: 0 })],
  [195, Lk({ top: '#0b1a33', mid: '#24506a', low: '#6fa8a0', cloud: '#4a7488', clouds: 0.5, sun: [-0.56, 0.32, -0.55], sunCol: '#b4dcff', power: 3.6, sky: '#5a90c0', fill: 0.92, bounce: '#2f5a50', fog: '#357888', haze: 0.03, glow: 0.35, stars: 1, disc: 0.1 })],
  [210, Lk({ top: '#0e2040', mid: '#2c5a74', low: '#8ab4a0', cloud: '#5a8090', clouds: 0.5, sun: [-0.56, 0.3, -0.55], sunCol: '#b4dcff', power: 3.6, sky: '#6098c0', fill: 0.92, bounce: '#2f5a50', fog: '#4a8890', haze: 0.03, glow: 0.35, stars: 1, disc: 0.1 })],
  [220, Lk({ top: '#4a6a94', mid: '#d99a8a', low: '#ffc98a', cloud: '#ffc0a4', clouds: 0.6, sun: [-0.56, 0.2, -0.55], sunCol: '#ffb488', power: 3.6, fog: '#d8a088', haze: 0.024 })],
  [231, Lk({ top: '#6a3a34', mid: '#c4643c', low: '#ffb060', cloud: '#e08a5c', clouds: 0.7, sun: [-0.5, 0.36, -0.6], sunCol: '#ffa65c', power: 4.4, sky: '#c08a80', fill: 0.85, bounce: '#c0603a', fog: '#d07a48', haze: 0.026, glow: 0.4, disc: 0.07 })],
  [241, Lk({ top: '#6a5a3a', mid: '#b89a58', low: '#f0cf86', cloud: '#d8c088', clouds: 0.7, sunCol: '#ffd68a', power: 3.4, sky: '#b4b48c', fill: 0.8, bounce: '#8a7a3c', fog: '#c2a868', haze: 0.04, glow: 0.4 })],
  [250, Lk({ top: '#5a88a4', mid: '#d6c4a8', low: '#ffd8a0', cloud: '#fff0da', clouds: 0.6, sun: [-0.5, 0.28, -0.6], sunCol: '#ffcf96', power: 3.8, fog: '#ead2ac', haze: 0.02 })],
  [260, Lk({ top: '#5a8fb4', mid: '#f0b8a4', low: '#ffdca8', cloud: '#ffe0cc', clouds: 0.6, sun: [-0.56, 0.24, -0.55], sunCol: '#ffc48c', power: 4.0, fog: '#f2cfae', haze: 0.015, deep: '#2f8f94', murk: 0.075 })],
  [272, Lk({ top: '#3f86a4', mid: '#a4d8d0', low: '#eaf4d8', cloud: '#f4fff4', clouds: 0.6, sun: [-0.4, 0.66, -0.5], sunCol: '#fff0c4', power: 4.6, sky: '#8fd0d8', fill: 1, bounce: '#a8b48c', fog: '#8fd0c8', haze: 0.015, deep: '#1f8a94', murk: 0.075 })],
  [290, Lk({ top: '#1f5a80', mid: '#4aa4b0', low: '#a0d8d0', clouds: 0.5, sun: [-0.4, 0.7, -0.5], sunCol: '#d4f4e0', power: 4.0, sky: '#5aaac4', fill: 0.95, bounce: '#5a8a84', fog: '#3f94a4', haze: 0.02, deep: '#125a78', murk: 0.088 })],
  [306, Lk({ top: '#1a2a60', mid: '#3a5a9a', low: '#7aa0d0', clouds: 0.4, sun: [-0.4, 0.75, -0.45], sunCol: '#b8c8ff', power: 3.2, sky: '#5a74c0', fill: 0.85, bounce: '#5a5484', fog: '#2c4a80', haze: 0.02, deep: '#1a2c62', murk: 0.1, lamp: 0.1 })],
  [322, Lk({ top: '#0c0e2c', mid: '#1a2250', low: '#2c3a74', clouds: 0.2, sun: [-0.4, 0.8, -0.4], sunCol: '#8a94e0', power: 1.6, sky: '#46509a', fill: 0.85, bounce: '#30284c', fog: '#121634', haze: 0.02, deep: '#0b0f2a', murk: 0.12, lamp: 0.4 })],
  [336, Lk({ top: '#07060f', mid: '#0e0c1e', low: '#181430', clouds: 0, sun: [-0.4, 0.8, -0.4], sunCol: '#8a8ad0', power: 0.8, sky: '#3a3870', fill: 0.7, bounce: '#3a2420', fog: '#0a0814', haze: 0.02, deep: '#0a0716', murk: 0.13, lamp: 1 })],
  [346, Lk({ top: '#07060f', mid: '#0e0c1e', low: '#181430', clouds: 0, sun: [-0.4, 0.8, -0.4], sunCol: '#8a8ad0', power: 0.6, sky: '#3a3870', fill: 0.6, bounce: '#3a2420', fog: '#0a0814', haze: 0.02, deep: '#0a0716', murk: 0.12, lamp: 1 })],
];
export const lightAt = track(LIGHTS);
