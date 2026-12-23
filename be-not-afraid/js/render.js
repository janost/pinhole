// Everything that touches the graphics card.
import { TAU, PI, sin, cos, min, max, floor, exp, random, qmul, qrot, apply, scale, STILL } from './util.js';
import { start, programs, texture, target, manySamples, buffer, layout } from './gl.js';
import * as SH from './shaders.js';
import { BONES } from './forms.js';

const SIZES = [.5, .6, .7, .82, 1]; // of the canvas, for the scene

export function renderer(canvas) {
  const gl = start(canvas); if (!gl) return null;
  const making = programs(gl, {
    feather: [SH.FEATHER_V, SH.FEATHER_F], eye: [SH.EYE_V, SH.EYE_F], wheel: [SH.WHEEL_V, SH.WHEEL_F], lump: [SH.LUMP_V, SH.LUMP_F], land: [SH.LAND_V, SH.LAND_F], grass: [SH.GRASS_V, SH.GRASS_F], bloom: [SH.BLOOM_V, SH.BLOOM_F],
    sky: [SH.SKY_V, SH.SKY_F], host: [SH.HOST_V, SH.HOST_F], down: [SH.POST_V, SH.DOWN_F], up: [SH.POST_V, SH.UP_F], rays: [SH.POST_V, SH.RAYS_F], final: [SH.POST_V, SH.FINAL_F],
  });
  const HDR = gl.floats ? [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], RGBA8 = [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
  const samples = min(4, ...gl.getInternalformatParameter(gl.RENDERBUFFER, HDR[0], gl.SAMPLES).slice(0, 1));

  /* ── meshes ── */
  const grid = (w, h, f) => { const v = [], ix = []; for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) v.push(...f(i / w, j / h)); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + w + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); } return { v: buffer(gl, new Float32Array(v)), ix: buffer(gl, new Uint16Array(ix), gl.ELEMENT_ARRAY_BUFFER), n: ix.length, k: f(0, 0).length }; };
  const strip = grid(2, 6, (x, y) => [y, x * 2 - 1]), patch = grid(4, 4, (x, y) => [x * 2 - 1, y * 2 - 1]), torus = grid(144, 16, (x, y) => [x, y]), ball = grid(48, 28, (x, y) => [sin(y * PI) * sin(x * TAU), cos(y * PI), sin(y * PI) * cos(x * TAU)]), field = grid(80, 46, (x, y) => [x, y]);
  const plain = m => layout(gl, [[0, m.v, m.k, m.k, 0]], m.ix), vTorus = plain(torus), vBall = plain(ball), vField = plain(field), vPatch = plain(patch);
  const blade = buffer(gl, new Float32Array([0, -1, 0, 1, .4, -1, .4, 1, .75, -1, .75, 1, 1, 0])), vBlade = layout(gl, [[0, blade, 2, 2, 0]]), empty = gl.createVertexArray();
  // each form keeps its parts on the card; a pair of forms makes one layout
  const pairs = new Map(), own = form => form.buffers ||= { f: buffer(gl, form.parts.f), e: buffer(gl, form.parts.e) };
  const pair = (a, b) => { let m = pairs.get(a); if (!m) pairs.set(a, m = new Map()); let p = m.get(b); if (!p) { const x = own(a), y = own(b); m.set(b, p = {
    f: layout(gl, [[0, strip.v, 2, 2, 0], ...[0, 1, 2, 3, 4].flatMap(i => [[1 + i, x.f, 4, 20, i * 4, 1], [6 + i, y.f, 4, 20, i * 4, 1]])], strip.ix),
    e: layout(gl, [[0, patch.v, 2, 2, 0], ...[0, 1, 2, 3].flatMap(i => [[1 + i, x.e, 4, 16, i * 4, 1], [5 + i, y.e, 4, 16, i * 4, 1]])], patch.ix) }); } return p; };

  /* ── textures ── */
  // four channels of soft noise that tiles
  const noise = (() => { const N = 256, d = new Uint8Array(N * N * 4), rnd = random(5); for (let ch = 0; ch < 4; ch++) { const v = new Float32Array(N * N); let amp = 1, sum = 0; for (let c = [5, 7, 6, 9][ch]; c < N; c *= 2) { const g = Float32Array.from({ length: c * c }, rnd); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = x / N * c, fy = y / N * c, i = floor(fx), j = floor(fy), a = fx - i, b = fy - j, u = a * a * (3 - 2 * a), w = b * b * (3 - 2 * b), i1 = (i + 1) % c, j1 = (j + 1) % c; v[y * N + x] += amp * ((g[j * c + i] * (1 - u) + g[j * c + i1] * u) * (1 - w) + (g[j1 * c + i] * (1 - u) + g[j1 * c + i1] * u) * w); } sum += amp; amp *= .56; } let lo = 9, hi = 0; for (const x of v) { lo = min(lo, x); hi = max(hi, x); } for (let i = 0; i < N * N; i++) d[i * 4 + ch] = 255 * (v[i] - lo) / (hi - lo); } return texture(gl, N, N, RGBA8, { wrap: gl.REPEAT, data: d, mips: true }); })();
  const fromCanvas = (tex, c, mips) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mips === 2 ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (mips) gl.generateMipmap(gl.TEXTURE_2D); return tex; };
  const words = texture(gl, 1, 1, RGBA8, { data: new Uint8Array(4) }), script = texture(gl, 1, 1, RGBA8, { data: new Uint8Array(4) }), angels = fromCanvas(gl.createTexture(), smallAngels(), 1);

  /* ── screens ── */
  let P = null, W = 0, H = 0, w = 0, h = 0, many, scene, chain = [], ray = [], size = 1, last = null;
  const resize = (cw, ch) => {
    W = canvas.width = cw; H = canvas.height = ch; remake();
  };
  const remake = () => {
    [many, scene, ...chain, ...ray].forEach(t => t?.free()); w = max(2, W * SIZES[size] | 0); h = max(2, H * SIZES[size] | 0);
    many = manySamples(gl, w, h, HDR[0], samples); scene = target(gl, w, h, HDR); chain = []; for (let i = 0, a = w >> 1, b = h >> 1; i < 6 && b > 4; i++, a >>= 1, b >>= 1) chain.push(target(gl, max(1, a), max(1, b), HDR), target(gl, max(1, a), max(1, b), HDR));
    ray = [0, 1].map(() => target(gl, max(1, w >> 2), max(1, h >> 2), HDR));
  };
  // time on the card, read back a few frames late
  const clock = gl.getExtension('EXT_disjoint_timer_query_webgl2'), asked = []; let took = 0, counted = 0, calm = 0;
  const watch = () => { while (asked.length && gl.getQueryParameter(asked[0], gl.QUERY_RESULT_AVAILABLE)) { const q = asked.shift(), ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); if (!gl.getParameter(clock.GPU_DISJOINT_EXT) && ms < 500) { took += (ms - took) * (counted++ ? .08 : 1); } } };
  // Keeps the scene as sharp as this machine can draw it in about ten milliseconds. A quiet sky says nothing about a full one, so it only sharpens when busy.
  const settle = (frame, busy) => { if (++calm < 45) return; const slow = clock && counted > 20 ? took > 12.5 : frame > 24, quick = busy && clock && counted > 20 && took * (SIZES[size + 1] / SIZES[size]) ** 2 < 9.5; if (slow && size > 0) size--; else if (quick && size < SIZES.length - 1) size++; else return; calm = 0; took = counted = 0; remake(); };

  const fill = (bones, out) => { for (let i = 0; i < BONES; i++) { const b = bones[i]; out.set(b ? [...b.q, ...b.p, b.s] : [0, 0, 0, 1, 0, 0, 0, 1], i * 8); } return out; }, bA = new Float32Array(BONES * 8), bB = new Float32Array(BONES * 8);
  const full = () => { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }, into = t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null); gl.viewport(0, 0, t ? t.w : W, t ? t.h : H); };
  const mesh = (vao, m) => { gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); }, copies = (vao, m, n) => { gl.bindVertexArray(vao); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, n); };

  return {
    gl, ready: making.ready, finish() { P = making.finish(); }, resize, settle, get size() { return SIZES[size]; }, set size(s) { size = max(0, SIZES.indexOf(s)); calm = -1e9; }, get ms() { return took; },
    write: c => fromCanvas(words, c), engrave: c => fromCanvas(script, c, 2),
    warm: pair,
    draw(s) {
      if (gl.isContextLost()) return;
      let q; if (clock) { watch(); if (asked.length < 4) { q = gl.createQuery(); gl.beginQuery(clock.TIME_ELAPSED_EXT, q); } }
      gl.disable(gl.BLEND);
      if (s.post.uLid < .999) { this.scene(s); this.glow(s); }
      into(null); gl.disable(gl.DEPTH_TEST);
      P.final.use(s.common, s.post, { tScene: scene.tex, tBloom: chain[1].tex, tRays: ray[1].tex, tText: words, tNoise: noise, uRes: [W, H] }); full();
      if (q) { gl.endQuery(clock.TIME_ELAPSED_EXT); asked.push(q); }
    },
    scene(s) {
      into(many); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      const c = { ...s.common, tNoise: noise };
      // the flock is a second angel, as far as the shaders know
      const f = s.flock; fill(f.bones, bA); const still = { uBA: bA, uRootQ: STILL, uRootP: [0, 0, 0, 1], uMorph: 0, uStir: 0, uFade: 1, uSmile: 0 };
      for (const l of f.lumps) P.lump.use(c, { uFade: 1, uKind: 0 }, lumpAt(f.bones, l)), mesh(vBall, ball);
      P.feather.use(c, still); copies(pair(f, f).f, strip, f.parts.nf); P.eye.use(c, still, { uWake: s.common.uFlockWake, uBlink: -1, uPupil: .62 }); copies(pair(f, f).e, patch, f.parts.ne);
      if (s.angel.visible) {
        const a = s.angel, p = pair(a.from, a.to); fill(a.bonesA, bA); if (a.morph > 0) fill(a.bonesB, bB);
        const hung = { ...s.close, uBA: bA, uBB: bB, uRootQ: a.root.q, uRootP: [...a.root.p, a.root.s], uMorph: a.morph, uStir: a.stir, uFade: 1 };
        for (const l of a.lumps) P.lump.use(c, { uFade: 1, uKind: 0, ...s.close }, l), mesh(vBall, ball);
        for (const r of a.wheels) P.wheel.use(c, { uFade: 1, ...s.close, tScript: script }, r), mesh(vTorus, torus);
        P.eye.use(c, hung, s.eyes), copies(p.e, patch, a.morph > 0 ? max(a.from.parts.ne, a.to.parts.ne) : a.from.parts.ne);
        P.feather.use(c, hung), copies(p.f, strip, a.morph > 0 ? max(a.from.parts.nf, a.to.parts.nf) : a.from.parts.nf);
      }
      gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); P.land.use(c); mesh(vField, field); P.grass.use(c); gl.bindVertexArray(vBlade); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 7, s.grass * min(1, .3 + SIZES[size]) | 0);
      gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); P.bloom.use(c); copies(vPatch, patch, s.flowers); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      P.sky.use(c, s.sky, { uRes: [w, h] }); full();
      if (s.host.uHost > 0) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); P.host.use(c, s.sky, s.host, { tAngels: angels }); copies(vPatch, patch, s.host.count); gl.depthMask(true); gl.disable(gl.BLEND); }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, many.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.fbo); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    },
    glow(s) {
      gl.disable(gl.DEPTH_TEST); const n = chain.length / 2; let from = scene;
      for (let i = 0; i < n; i++) { const t = chain[i * 2]; into(t); P.down.use({ tIn: from.tex, uPx: [1 / from.w, 1 / from.h], uKnee: i ? 0 : s.post.uKnee }); full(); from = t; }
      for (let i = n - 2; i >= 0; i--) { const t = chain[i * 2 + 1]; into(t); P.up.use({ tIn: from.tex, tAdd: chain[i * 2].tex, uPx: [1 / from.w, 1 / from.h], uGain: .95 }); full(); from = t; }
      if (s.post.uRayGain > 0) { into(ray[0]); P.rays.use(s.post, { tIn: chain[2].tex, uStep: 1 / 12 * .8 }); full(); into(ray[1]); P.rays.use(s.post, { tIn: ray[0].tex, uStep: 1 / 144 * .9 }); full(); }
    },
  };
}
export const lumpAt = (bones, l, root) => { let b = bones[l.bone]; if (root) b = { q: qmul(root.q, b.q), p: apply(root, b.p), s: root.s * b.s }; return { uQ: l.turn ? qmul(b.q, l.turn) : b.q, uP: [...apply(b, l.at || [0, 0, 0]), b.s], uSize: l.size, uColour: l.colour, uKind: l.kind || 0 }; };

// Sixteen little six-winged angels to fill the sky with: four beats of the wing by four sets of colours.
function smallAngels() {
  const S = 160, c = document.createElement('canvas'); c.width = c.height = S * 4; const g = c.getContext('2d');
  const sets = [['#2b49c8', '#7fb8ec', '#e9402a'], ['#d8301c', '#f6c445', '#2b49c8'], ['#1f8f5a', '#f4e3a0', '#d8301c'], ['#7a3aa8', '#f2a3b4', '#f0b32c']];
  for (let col = 0; col < 4; col++) for (let beat = 0; beat < 4; beat++) {
    g.save(); g.translate((beat + .5) * S, (col + .5) * S); g.beginPath(); g.rect(-S / 2, -S / 2, S, S); g.clip(); g.lineJoin = 'round';
    const wingAt = (angle, len, wide, a, b) => { for (const side of [-1, 1]) { g.save(); g.scale(side, 1); g.rotate(angle); for (let i = 5; i >= 0; i--) { g.save(); g.rotate((i - 2.5) * .15 * wide); g.beginPath(); g.ellipse(len * .52, 0, len * .5, S * .035, 0, 0, TAU); g.fillStyle = i % 2 ? a : b; g.fill(); g.strokeStyle = '#170c14'; g.lineWidth = 2; g.stroke(); g.restore(); } g.beginPath(); g.ellipse(len * .24, 0, len * .22, S * .06, 0, 0, TAU); g.fillStyle = '#f3e6c2'; g.fill(); g.stroke(); g.restore(); } };
    const [a, b, d] = sets[col], lift = [-.35, -.12, .14, .34][beat];
    wingAt(1.05, S * .44, .8, d, b); wingAt(-1.1 + lift * .3, S * .47, .8, d, b); wingAt(-.1 + lift, S * .49, 1.3, a, b);
    g.fillStyle = '#f4c23c'; g.strokeStyle = '#170c14'; g.lineWidth = 3; g.beginPath(); g.arc(0, -S * .02, S * .135, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#fbf0d6'; g.beginPath(); g.ellipse(0, -S * .02, S * .095, S * .062, 0, 0, TAU); g.fill(); g.stroke(); g.fillStyle = '#170c14'; g.beginPath(); g.arc(0, -S * .02, S * .042, 0, TAU); g.fill();
    g.restore();
  }
  return c;
}
