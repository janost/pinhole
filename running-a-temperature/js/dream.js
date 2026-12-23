// The fever. This is the first half of InceptionV1, the image classifier from Google's 2015 DeepDream post, running forwards and then
// backwards in fragment shaders. Forwards, it looks at the quilt. Backwards, it works out which way every pixel should change to look a
// little more like whatever it already suspects is there. Each patch has its own suspicion: one of 444 channels in layer mixed4a.
// One full thought is 356 small draws; step() does a few of them per frame. Where the weights come from: see weights-LICENSE.txt.
import { FULL, HEAD } from './gl.js';

export const P = 96, GX = 6, GY = 4, W = P * GX, H = P * GY, N = GX * GY;

// name: [channels in, channels out, kernel], in the order of weights.bin. ab, bb and db are the 3x3 and 5x5 bottlenecks side by side.
const LAYERS = {
  c0: [3, 64, 7], c1: [64, 64, 1], c2: [64, 192, 3],
  a1: [192, 64, 1], ab: [192, 112, 1], a3: [96, 128, 3], a5: [16, 32, 5], ap: [192, 32, 1],
  b1: [256, 128, 1], bb: [256, 160, 1], b3: [128, 192, 3], b5: [32, 96, 5], bp: [256, 64, 1],
  db: [480, 112, 1], d1: [480, 192, 1], d3: [96, 204, 3], d5: [16, 48, 5],
};

function unpack(buffer) {
  const out = {}, outs = Object.values(LAYERS).reduce((s, [, n]) => s + n, 0), head = new Float32Array(buffer, 0, outs * 2), bytes = new Int8Array(buffer, outs * 8);
  let f = 0, b = 0;
  for (const [name, [i, o, k]] of Object.entries(LAYERS)) {
    const size = i * k * k, w = new Float32Array(o * size);
    for (let c = 0; c < o; c++) for (let j = 0; j < size; j++) w[c * size + j] = bytes[b++] * head[f + c];
    out[name] = { w, bias: head.slice(f + o, f + 2 * o), i, o, k }; f += 2 * o;
  }
  return out;
}

const outs = m => Array.from({ length: m }, (_, i) => i);
const DECL = m => `layout(location = 0) out vec4 o[${m}];\n`;

// A convolution over whole slices of four channels. `extra` takes more input slices from a second texture. `mask` keeps the gradient
// only where the forward pass was awake, `ratio` also divides by the contrast normalisation.
const CONV = ({ k, s, extra = 0, m, relu, mask, ratio }) => HEAD + DECL(m) + `
in vec2 uv; uniform sampler2DArray S; ${extra ? 'uniform sampler2DArray S2; uniform int L2;' : ''} ${mask || ratio ? 'uniform sampler2DArray M; uniform int LM;' : ''} ${ratio ? 'uniform sampler2DArray R;' : ''}
uniform vec2 px; uniform int L; uniform vec4 b[${m}];
layout(std140) uniform Wt { mat4 w[${k * k * (s + extra) * m}]; };
void main() {
  ${outs(m).map(i => `vec4 a${i} = b[${i}];`).join(' ')} int i = 0;
  ${[[s, 'S', 'L'], [extra, 'S2', 'L2']].filter(x => x[0]).map(([n, tex, l]) => `
  for (int s = 0; s < ${n}; s++) for (int y = 0; y < ${k}; y++) for (int x = 0; x < ${k}; x++) {
    vec4 v = textureLod(${tex}, vec3(uv + vec2(x - ${k >> 1}, y - ${k >> 1}) * px, ${l} + s), 0.);
    ${outs(m).map(j => `a${j} += w[i + ${j * k * k * (s + extra)}] * v;`).join(' ')} i++;
  }`).join('')}
  ${outs(m).map(i => mask ? `o[${i}] = a${i} * vec4(greaterThan(textureLod(M, vec3(uv, LM + ${i}), 0.), vec4(0)));`
    : ratio ? `{ vec4 p = textureLod(M, vec3(uv, LM + ${i}), 0.), l = textureLod(R, vec3(uv, LM + ${i}), 0.); o[${i}] = a${i} * l / max(p, vec4(1e-3)); }`
    : `o[${i}] = ${relu ? `max(a${i}, vec4(0))` : `a${i}`};`).join('\n  ')}
}`;

const FIRST = HEAD + DECL(4) + `
uniform sampler2D X; uniform vec2 jitter; uniform vec4 b[4]; layout(std140) uniform Wt { mat4 w[196]; };
void main() {
  vec4 a0 = b[0], a1 = b[1], a2 = b[2], a3 = b[3]; vec2 q = floor(gl_FragCoord.xy) * 2. + jitter - 1.5; int i = 0;
  for (int y = 0; y < 7; y++) for (int x = 0; x < 7; x++) {
    vec4 v = vec4(textureLod(X, (q + vec2(x, y)) / vec2(${W}, ${H}), 0.).rgb * 255. - 117., 0);
    a0 += w[i] * v; a1 += w[i + 49] * v; a2 += w[i + 98] * v; a3 += w[i + 147] * v; i++;
  }
  o[0] = max(a0, vec4(0)); o[1] = max(a1, vec4(0)); o[2] = max(a2, vec4(0)); o[3] = max(a3, vec4(0));
}`;
// Back through the first layer: four outputs, one for each corner of a 2x2 block of picture.
const LAST = HEAD + DECL(4) + `
in vec2 uv; uniform sampler2DArray S; layout(std140) uniform Wt { mat4 w[1024]; };
void main() {
  vec4 a0 = vec4(0), a1 = a0, a2 = a0, a3 = a0; int i = 0;
  for (int s = 0; s < 16; s++) for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec4 v = textureLod(S, vec3(uv - vec2(x - 1, y - 1) / vec2(${W / 2}, ${H / 2}), s), 0.);
    a0 += w[i] * v; a1 += w[i + 256] * v; a2 += w[i + 512] * v; a3 += w[i + 768] * v; i++;
  }
  o[0] = a0; o[1] = a1; o[2] = a2; o[3] = a3;
}`;
const POOL = same => HEAD + DECL(4) + `
uniform sampler2DArray S; uniform vec2 px; uniform int L;
void main() {
  vec4 a0 = vec4(-1e9), a1 = a0, a2 = a0, a3 = a0; vec2 q = ${same ? 'gl_FragCoord.xy - 1.' : 'floor(gl_FragCoord.xy) * 2. + .5'};
  for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) { vec2 c = (q + vec2(x, y)) * px;
    ${outs(4).map(i => `a${i} = max(a${i}, textureLod(S, vec3(c, L + ${i}), 0.));`).join(' ')} }
  ${outs(4).map(i => `o[${i}] = a${i};`).join(' ')}
}`;
// Max pooling backwards: a pixel gets the gradient of every window it won.
const UNPOOL = ratio => HEAD + DECL(4) + `
uniform sampler2DArray G, Y, S; ${ratio ? 'uniform sampler2DArray R;' : ''} uniform vec2 px; uniform int L; in vec2 uv;
void main() {
  ivec2 q = ivec2(gl_FragCoord.xy); vec2 i = vec2(q / 2) + .5; ${outs(4).map(i => `vec4 x${i} = textureLod(S, vec3(uv, L + ${i}), 0.), a${i} = vec4(0);`).join(' ')}
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    if (x * (q.x & 1) + y * (q.y & 1) > 0) continue; vec2 c = (i - vec2(x, y)) * px;
    ${outs(4).map(i => `a${i} += textureLod(G, vec3(c, L + ${i}), 0.) * vec4(equal(x${i}, textureLod(Y, vec3(c, L + ${i}), 0.)));`).join('\n    ')}
  }
  ${outs(4).map(i => `o[${i}] = a${i} * vec4(greaterThan(x${i}, vec4(0)))${ratio ? ` * x${i} / max(textureLod(R, vec3(uv, L + ${i}), 0.), vec4(1e-3))` : ''};`).join('\n  ')}
}`;
const NORM = n => HEAD + DECL(4) + `
uniform sampler2DArray S; uniform int L; in vec2 uv;
vec4 at(int l) { return l < 0 || l >= ${n} ? vec4(0) : textureLod(S, vec3(uv, l), 0.); }
void main() {
  vec4 v[6]; for (int i = 0; i < 6; i++) v[i] = at(L + i - 1); vec4 r[4];
  for (int i = 0; i < 4; i++) { vec4 p = v[i] * v[i], c = v[i + 1] * v[i + 1], n = v[i + 2] * v[i + 2]; float s = dot(c, vec4(1));
    r[i] = v[i + 1] / sqrt(1. + 1e-4 * (s + vec4(p.x + p.y + p.z + p.w + n.x, p.y + p.z + p.w + n.x + n.y, p.z + p.w + n.x + n.y + n.z, p.w + n.x + n.y + n.z + n.w))); }
  o[0] = r[0]; o[1] = r[1]; o[2] = r[2]; o[3] = r[3];
}`;
// Which patch a cell of the deepest layer belongs to, and what that patch is looking for: want = channel A, channel B, share of B, strength.
const WANT = `uniform vec4 want[${N}]; uniform vec2 jitter; uniform sampler2DArray M; uniform int L; in vec2 uv;
int patchAt(vec2 cell) { vec2 p = floor(mod(cell * 16. + jitter, vec2(${W}, ${H})) / ${P}.); return int(p.y) * ${GX} + int(p.x); }
`;
const SEED = HEAD + DECL(4) + WANT + `uniform sampler2D W3, W5;
void add(inout vec4 a[4], vec2 cell, int tap, float c, float k) {
  int n = int(c);
  if (k == 0.) return;
  if (L < 24) { if (n >= 192 && n < 396) for (int i = 0; i < 4; i++) a[i] += k * texelFetch(W3, ivec2(L + i, (n - 192) * 9 + tap), 0); }
  else if (n >= 396) for (int i = 0; i < 4; i++) a[i] += k * texelFetch(W5, ivec2(i, (n - 396) * 25 + tap), 0);
}
void main() {
  vec4 a[4]; for (int i = 0; i < 4; i++) a[i] = vec4(0);
  int r = L < 24 ? 1 : 2, k = 2 * r + 1;
  for (int y = 0; y < k; y++) for (int x = 0; x < k; x++) { vec2 cell = gl_FragCoord.xy - vec2(x - r, y - r); vec4 q = want[patchAt(cell)];
    add(a, cell, y * k + x, q.x, 16. * q.w * (1. - q.z)); add(a, cell, y * k + x, q.y, 16. * q.w * q.z); }
  ${outs(4).map(i => `o[${i}] = a[${i}] * vec4(greaterThan(textureLod(M, vec3(uv, L + ${i}), 0.), vec4(0)));`).join(' ')}
}`;
// Down to the 480 channels below: through the bottlenecks, plus the channels that look at them directly.
const DEEP = HEAD + DECL(4) + WANT + `uniform sampler2DArray S; uniform sampler2D W1; layout(std140) uniform Wt { mat4 w[112]; };
void main() {
  vec4 a[4]; for (int i = 0; i < 4; i++) a[i] = vec4(0);
  for (int s = 0; s < 28; s++) { vec4 v = textureLod(S, vec3(uv, s), 0.); a[0] += w[s] * v; a[1] += w[s + 28] * v; a[2] += w[s + 56] * v; a[3] += w[s + 84] * v; }
  vec4 q = want[patchAt(gl_FragCoord.xy)]; ivec2 n = ivec2(q.xy);
  for (int i = 0; i < 4; i++) { if (n.x < 192) a[i] += 16. * q.w * (1. - q.z) * texelFetch(W1, ivec2(L + i, n.x), 0); if (n.y < 192 && q.z > 0.) a[i] += 16. * q.w * q.z * texelFetch(W1, ivec2(L + i, n.y), 0); }
  o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; o[3] = a[3];
}`;
// Puts the 2x2 blocks back together and trades raw RGB for the way colours vary in photographs, which keeps the dream from turning to confetti.
const GATHER = HEAD + `uniform sampler2DArray S; uniform vec2 jitter; out vec4 o;
void main() {
  vec2 q = mod(floor(gl_FragCoord.xy) - jitter, vec2(${W}, ${H})), e = mod(q, 2.);
  o = vec4(mat3(.3566, .3243, .2938, .3243, .3533, .3346, .2938, .3346, .3838) * texelFetch(S, ivec3(ivec2(q) / 2, int(e.x + 2. * e.y)), 0).rgb, 1);
}`;
// The mip chain of the gradient, coarse levels louder.
const PYRAMID = `uniform sampler2D G; vec3 slope(vec2 uv) { return textureLod(G, uv, 0.).rgb * .35 + textureLod(G, uv, 1.).rgb * 1.15 + textureLod(G, uv, 2.).rgb * 4. + textureLod(G, uv, 3.).rgb * 9.5 + textureLod(G, uv, 4.).rgb * 18.; }
`;
const LEVEL = HEAD + PYRAMID + `out vec4 o; void main() { float s = 0.;
  for (int y = 0; y < 16; y++) for (int x = 0; x < 16; x++) { vec3 g = slope((floor(gl_FragCoord.xy) * ${P}. + vec2(x, y) * 6. + 3.) / vec2(${W}, ${H})); s += dot(g, g); }
  o = vec4(sqrt(s / 768.)); }`;
// how = step, pull back to the cotton, zoom per thought, turn per thought
const UPDATE = HEAD + PYRAMID + `uniform sampler2D X, B, V; uniform vec4 how[${N}]; in vec2 uv; out vec4 o;
void main() {
  vec2 p = floor(gl_FragCoord.xy / ${P}.), mid = (p + .5) * ${P}., l = gl_FragCoord.xy - mid; vec4 h = how[int(p.y) * ${GX} + int(p.x)];
  float c = cos(h.w), s = sin(h.w); vec2 from = mid + clamp(mat2(c, s, -s, c) * l * h.z, -47.5, 47.5);
  vec3 x = textureLod(X, from / vec2(${W}, ${H}), 0.).rgb, g = slope(uv) / (texelFetch(V, ivec2(p), 0).r + 1e-5);
  x += h.x * clamp(g, -6., 6.); x = mix(x, textureLod(B, uv, 0.).rgb, h.y); o = vec4(clamp(x, 0., 1.), 1);
}`;
const COPY = HEAD + `uniform sampler2D X; in vec2 uv; out vec4 o; void main() { o = textureLod(X, uv, 0.); }`;
// What the rest of the page sees: eased a little in time, with brightness in alpha to stand in for height.
const SHOW = HEAD + `uniform sampler2D X; uniform float k; in vec2 uv; out vec4 o; void main() { vec3 c = textureLod(X, uv, 0.).rgb; o = vec4(c, k); }`;

export function createDream(G, base) {
  const { gl } = G, T = {}, prog = {}, ubo = {};
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  if (gl.getParameter(gl.MAX_UNIFORM_BLOCK_SIZE) < 65536) return null;

  const F = { internal: gl.RGBA16F, filter: gl.NEAREST, wrap: gl.REPEAT };
  // 1/2, 1/4, 1/8 and 1/16 of the picture
  for (const [d, list] of Object.entries({ 2: { a0: 16, u0: 16, gi: 4 }, 4: { p0: 16, l0: 16, a1: 16, a2: 48, l2: 48, g0: 16, g1: 16, u2: 48 }, 8: { p2: 48, ab: 28, q2: 48, m3: 64, bb: 40, q3: 64, m4: 120, g2: 48, ga: 28, g3: 64, gb: 40, u4: 120 }, 16: { p4: 120, db: 28, gd: 28, g4: 120 } }))
    for (const [n, layers] of Object.entries(list)) T[n] = G.texture(W / d, H / d, { ...F, layers });
  const PIC = { internal: gl.RGBA16F, filter: gl.LINEAR, wrap: gl.REPEAT };
  let X = G.texture(W, H, PIC), Y = G.texture(W, H, PIC); T.gc = G.texture(W, H, { ...PIC, min: gl.LINEAR_MIPMAP_NEAREST, levels: 5 }); T.v = G.texture(GX, GY, F);
  const show = G.texture(W, H, { min: gl.LINEAR_MIPMAP_LINEAR, levels: 6 }), showF = G.frame(show);
  let XF = G.frame(X), YF = G.frame(Y); const gcF = G.frame(T.gc), vF = G.frame(T.v);

  const want = new Float32Array(N * 4), how = new Float32Array(N * 4), jitter = [0, 0], passes = [];
  const program = (key, fs) => prog[key] ||= G.program(FULL, fs, key);
  const add = (cost, target, p, values, block) => passes.push({ cost: cost * target.w * target.h / 1e6, run() {
    G.to(target); G.use(p, values()); if (block) { if (!p.bound) { gl.uniformBlockBinding(p.id, gl.getUniformBlockIndex(p.id, 'Wt'), 0); p.bound = true; } gl.bindBufferRange(gl.UNIFORM_BUFFER, 0, block.buffer, block.at, block.size); }
    G.fill();
  } });

  function plan(net) {
    // Uniform buffers of 4x4 weight blocks. get(o, i, y, x) is the weight from input channel i to output channel o.
    const blocks = (outSlices, per, taps, get) => {
      const n = taps.length * 64 * per, align = gl.getParameter(gl.UNIFORM_BUFFER_OFFSET_ALIGNMENT), stride = Math.ceil(n / align) * align, draws = outSlices / per, a = new Float32Array(stride / 4 * draws);
      for (let d = 0; d < draws; d++) for (let m = 0; m < per; m++) for (let t = 0; t < taps.length; t++) { const at = d * stride / 4 + (m * taps.length + t) * 16, [s, y, x] = taps[t], o = (d * per + m) * 4;
        for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) a[at + c * 4 + r] = get(o + r, s * 4 + c, y, x) || 0; }
      const buffer = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, buffer); gl.bufferData(gl.UNIFORM_BUFFER, a, gl.STATIC_DRAW); return d => ({ buffer, at: d * stride, size: n });
    };
    const taps = (s, k) => { const t = []; for (let i = 0; i < s; i++) for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) t.push([i, y, x]); return t; };
    const fits = (n, max = 4) => [4, 2, 1].find(m => m <= max && n * m <= 1024);
    const targets = (tex, first, slices, per) => outs(slices / per).map(i => G.frame(tex, { first: first + i * per, count: per }));
    const none = new Float32Array(16);

    // Forward: src slices [from, from + in) -> relu -> dst
    const conv = (name, src, from, dst, at) => { const { w, bias, i, o, k } = net[name], s = i / 4, slices = o / 4, per = fits(k * k * s), b = blocks(slices, per, taps(s, k), (O, I, y, x) => w[((O * i + I) * k + y) * k + x]);
      const p = program(`f${k}.${s}.${per}`, CONV({ k, s, m: per, relu: true }));
      targets(T[dst], at, slices, per).forEach((f, d) => add(k * k * s * (1 + per / 4), f, p, () => ({ S: T[src], px: [1 / f.w, 1 / f.h], L: from, b: bias.subarray(d * per * 4, (d + 1) * per * 4) }), b(d))); };
    // Backward: the same weights, transposed and turned round. parts = [[layer name, how many of its output channels]] read from src, then src2
    const back = (parts, src, from, src2, from2, dst, at, { mask, lm = 0, ratio } = {}) => {
      const k = net[parts[0]].k, i = net[parts[0]].i, sizes = parts.map(n => net[n].o), s = sizes[0] / 4, extra = parts[1] ? sizes[1] / 4 : 0, slices = i / 4, per = fits(k * k * (s + extra));
      const b = blocks(slices, per, taps(s + extra, k), (O, I, y, x) => { const second = I >= sizes[0], l = net[parts[+second]], c = second ? I - sizes[0] : I; return l.w[((c * i + O) * k + k - 1 - y) * k + k - 1 - x]; });
      const p = program(`b${k}.${s}.${extra}.${per}.${mask ? 1 : ratio ? 2 : 0}`, CONV({ k, s, extra, m: per, mask: !!mask, ratio: !!ratio }));
      targets(T[dst], at, slices, per).forEach((f, d) => add(k * k * (s + extra) * (1 + per / 4), f, p, () => ({ S: T[src], S2: T[src2], px: [1 / f.w, 1 / f.h], L: from, L2: from2, b: none.subarray(0, per * 4), M: T[mask || ratio?.[0]], R: T[ratio?.[1]], LM: lm + d * per }), b(d)));
    };
    const pool = (src, dst, same) => { const p = program('pool' + +!!same, POOL(same)), t = T[src]; targets(T[dst], 0, t.layers, 4).forEach((f, d) => add(36, f, p, () => ({ S: t, px: [1 / t.w, 1 / t.h], L: d * 4 }))); };
    const norm = (src, dst) => { const t = T[src], p = program('norm' + t.layers, NORM(t.layers)); targets(T[dst], 0, t.layers, 4).forEach((f, d) => add(8, f, p, () => ({ S: t, L: d * 4 }))); };
    const unpool = (g, y, x, dst, r) => { const p = program('unpool' + +!!r, UNPOOL(r)), t = T[x]; targets(T[dst], 0, t.layers, 4).forEach((f, d) => add(26, f, p, () => ({ G: T[g], Y: T[y], S: t, R: T[r], px: [2 / t.w, 2 / t.h], L: d * 4 }))); };

    { const { w, bias } = net.c0, b = blocks(16, 4, taps(1, 7), (O, I, y, x) => I < 3 ? w[((O * 3 + I) * 7 + y) * 7 + x] : 0), p = program('first', FIRST);
      targets(T.a0, 0, 16, 4).forEach((f, d) => add(98, f, p, () => ({ X, jitter, b: bias.subarray(d * 16, d * 16 + 16) }), b(d))); }
    pool('a0', 'p0'); norm('p0', 'l0'); conv('c1', 'l0', 0, 'a1', 0); conv('c2', 'a1', 0, 'a2', 0); norm('a2', 'l2'); pool('l2', 'p2');
    for (const [l, src, neck, q, dst, at] of [['a', 'p2', 'ab', 'q2', 'm3', [0, 16, 48, 56]], ['b', 'm3', 'bb', 'q3', 'm4', [0, 32, 80, 104]]]) {
      conv(l + '1', src, 0, dst, at[0]); conv(l + 'b', src, 0, neck, 0); conv(l + '3', neck, 0, dst, at[1]); conv(l + '5', neck, net[l + '3'].i / 4, dst, at[2]); pool(src, q, true); conv(l + 'p', q, 0, dst, at[3]);
    }
    pool('m4', 'p4'); conv('db', 'p4', 0, 'db', 0);

    // What each patch wants, as textures: one row per channel (and tap), one texel per four inputs.
    const table = ({ w, i, o, k }) => { const n = k * k, a = new Float32Array(i * o * n); for (let c = 0; c < o; c++) for (let j = 0; j < i; j++) for (let t = 0; t < n; t++) a[(c * n + t) * i + j] = w[(c * i + j) * n + t]; return G.texture(i / 4, o * n, { internal: gl.RGBA32F, filter: gl.NEAREST, data: a }); };
    const W1 = table(net.d1), W3 = table(net.d3), W5 = table(net.d5);
    { const p = program('seed', SEED); targets(T.gd, 0, 28, 4).forEach((f, d) => add(80, f, p, () => ({ want, jitter, M: T.db, L: d * 4, W3, W5 }))); }
    { const p = program('deep', DEEP), l = net.db, b = blocks(120, 4, taps(28, 1), (O, I) => l.w[I * 480 + O]); targets(T.g4, 0, 120, 4).forEach((f, d) => add(60, f, p, () => ({ want, jitter, S: T.gd, L: d * 4, W1 }), b(d))); }
    unpool('g4', 'p4', 'm4', 'u4');
    back(['b3'], 'u4', 32, null, 0, 'gb', 0, { mask: 'bb' }); back(['b5'], 'u4', 80, null, 0, 'gb', 32, { mask: 'bb', lm: 32 }); back(['b1', 'bb'], 'u4', 0, 'gb', 0, 'g3', 0, { mask: 'm3' });
    back(['a3'], 'g3', 16, null, 0, 'ga', 0, { mask: 'ab' }); back(['a5'], 'g3', 48, null, 0, 'ga', 24, { mask: 'ab', lm: 24 }); back(['a1', 'ab'], 'g3', 0, 'ga', 0, 'g2', 0);
    unpool('g2', 'p2', 'l2', 'u2', 'a2'); back(['c2'], 'u2', 0, null, 0, 'g1', 0, { mask: 'a1' }); back(['c1'], 'g1', 0, null, 0, 'g0', 0, { ratio: ['p0', 'l0'] }); unpool('g0', 'p0', 'a0', 'u0');
    { const { w } = net.c0, b = blocks(4, 4, taps(16, 4), () => 0), a = new Float32Array(1024 * 16); // [corner][slice, y, x]
      for (let e = 0; e < 4; e++) for (let s = 0; s < 16; s++) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const kx = 2 * (x - 1) + (e & 1) + 2, ky = 2 * (y - 1) + (e >> 1) + 2; if (kx < 0 || ky < 0 || kx > 6 || ky > 6) continue;
        for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) a[(e * 256 + (s * 4 + y) * 4 + x) * 16 + c * 4 + r] = w[(((s * 4 + c) * 3 + r) * 7 + ky) * 7 + kx]; }
      const block = b(0); gl.bindBuffer(gl.UNIFORM_BUFFER, block.buffer); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, a);
      add(512, G.frame(T.gi, { count: 4 }), program('last', LAST), () => ({ S: T.u0 }), block); }
    add(2, gcF, program('gather', GATHER), () => ({ S: T.gi, jitter }));
    { const last = passes.at(-1), run = last.run; last.run = () => { run(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.gc.id); gl.generateMipmap(gl.TEXTURE_2D); }; }
    add(1300, vF, program('level', LEVEL), () => ({ G: T.gc }));
    const update = program('update', UPDATE);
    passes.push({ cost: 2, run() { G.to(YF); G.use(update, { X, B: base, V: T.v, G: T.gc, how }); G.fill(); [X, Y, XF, YF] = [Y, X, YF, XF]; } });
  }

  const copy = program('copy', COPY), ease = program('show', SHOW); let at = 0, planned = false;
  const dream = {
    want, how, tex: show, thoughts: 0,
    load(buffer) { plan(unpack(buffer)); planned = true; },
    reset() { G.to(XF); G.use(copy, { X: base }); G.fill(); G.to(showF); G.fill(); gl.bindTexture(gl.TEXTURE_2D, show.id); gl.generateMipmap(gl.TEXTURE_2D); },
    get awake() { return planned && passes.length > 0 && Object.values(prog).every(p => p.done); },
    // Runs draws worth up to `budget` million fetch-and-multiplies. `before` is called at the start of every thought.
    step(budget, before) {
      gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      while (budget > 0) {
        if (!at) { jitter[0] = Math.floor(Math.random() * 16); jitter[1] = Math.floor(Math.random() * 16); before?.(); }
        const p = passes[at]; p.run(); budget -= p.cost; at = (at + 1) % passes.length; if (!at) dream.thoughts++;
      }
    },
    ease(k) {
      G.to(showF); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); G.use(ease, { X, k }); G.fill(); gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, show.id); gl.generateMipmap(gl.TEXTURE_2D);
    },
  };
  return dream;
}
