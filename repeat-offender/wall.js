import { program, texture, target, ortho } from './gl.js';
import { build, pack, W, H } from './pattern.js';
import { palette, WAYS, SETS } from './inks.js';
import { ribbonVS, ribbonFS, groundVS, groundFS, bakedFS } from './shaders.js';

export const lattice = (i, j) => [(i - j) * W, (i + j) * H];

const packed = pack(build());
const [RX0, RY0, RX1, RY1] = packed.reach;

// Halves of every motif that can reach into a rectangle: [x, y, mirror, 0] each. pad allows for foliage standing off the wall.
export function motifsIn(x0, y0, x1, y1, pad = .15) {
  const out = [];
  x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
  for (let n = Math.floor((y0 - RY1) / H); n <= Math.ceil((y1 - RY0) / H); n++) {
    if (n * H + RY0 > y1 || n * H + RY1 < y0) continue;
    for (let m = Math.floor((x0 - RX1) / W); m <= Math.ceil((x1 + RX1) / W); m++) {
      if ((m + n) & 1) continue;
      if (m * W + RX0 < x1 && m * W + RX1 > x0) out.push([m * W, n * H, 1, 0]);
      if (m * W - RX1 < x1 && m * W - RX0 > x0) out.push([m * W, n * H, -1, 0]);
    }
  }
  return out;
}

export function createWall(gl) {
  const rib = program(gl, ribbonVS, ribbonFS), ground = program(gl, groundVS, groundFS), baked = program(gl, groundVS, bakedFS);
  const ribTex = texture(gl, 6, packed.count, gl.RGBA32F, gl.RGBA, gl.FLOAT, packed.data, { min: gl.NEAREST, mag: gl.NEAREST });
  const palTex = texture(gl, 4, WAYS.length * SETS, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, palette(), { min: gl.NEAREST, mag: gl.NEAREST });

  // One grid per ribbon size: segments along, segments across.
  const grid = ([a, b]) => {
    const v = [], ix = [];
    for (let i = 0; i <= a; i++) for (let j = 0; j <= b; j++) v.push(i / a, j / b * 2 - 1);
    for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) {
      const k = i * (b + 1) + j;
      ix.push(k, k + 1, k + b + 1, k + 1, k + b + 2, k + b + 1);
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, n: ix.length };
  };
  // Twigs, leaves, long spines, strawberries.
  const fine = [[5, 1], [10, 2], [24, 2], [10, 2]].map(grid), coarse = [[3, 1], [6, 2], [14, 2], [6, 2]].map(grid);
  const quad = gl.createVertexArray();
  gl.bindVertexArray(quad);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  // Paper fibre in red, ink that did not take in green. Tiles.
  const grain = (() => {
    const N = 512, px = new Uint8Array(N * N * 4);
    const field = (fx, fy, seed) => {
      const g = new Float32Array(fx * fy).map(() => (seed = seed * 16807 % 2147483647) / 2147483647), sm = t => t * t * (3 - 2 * t);
      return (x, y) => {
        const u = x / N * fx, v = y / N * fy, i = Math.floor(u), j = Math.floor(v), a = sm(u - i), b = sm(v - j), q = (m, n) => g[(n % fy) * fx + m % fx];
        return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
      };
    };
    const a = field(38, 61, 11), b = field(14, 120, 23), c = field(150, 150, 37), d = field(47, 47, 51), e = field(230, 90, 77);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const k = (y * N + x) * 4, s = Math.min(1, Math.max(0, (c(x, y) * .6 + d(x, y) * .5 - .8) / .17));
      px[k] = 255 * (a(x, y) * .4 + b(x, y) * .3 + e(x, y) * .3); px[k + 1] = 255 * s * s * (3 - 2 * s);
    }
    const t = texture(gl, N, N, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, px, { min: gl.LINEAR_MIPMAP_LINEAR, wrap: gl.REPEAT });
    gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  })();
  const none = texture(gl, 64, 64, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(64 * 64 * 4), { min: gl.NEAREST, mag: gl.NEAREST });
  let mask = null;
  const holes = (u, s) => {
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, mask);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, s.vac || none);
    gl.uniform1i(u.uMask, 2);
    gl.uniform1i(u.uVac, 3);
    gl.uniform1i(u.uHoles, s.holes ? 1 : 0);
  };
  const shared = (u, s) => {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ribTex);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, palTex);
    if (u.uRib) gl.uniform1i(u.uRib, 0);
    gl.uniform1i(u.uPal, 1);
    gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, grain);
    gl.uniform1i(u.uGrain, 5);
    gl.uniform1i(u.uWay, s.way || 0);
    gl.uniform1fv(u.uPrintAt, s.printAt);
    gl.uniform4fv(u.uPrint, s.print);
    holes(u, s);
    gl.uniformMatrix4fv(u.uVP, false, s.vp);
    gl.uniform1f(u.uWallZ, s.wallZ || 0);
  };

  const tris = packed.groups.reduce((a, n, i) => a + n * fine[i].n / 3, 0);

  return {
    palTex, tris, count: packed.count,
    // Draws the foliage as geometry for the given motif halves. only: which ribbon sizes.
    leaves(s, motifs, only = [3, 1, 2, 0]) {
      const { p, u } = rib, grids = s.coarse ? coarse : fine;
      gl.useProgram(p);
      shared(u, s);
      gl.uniform1f(u.uTime, s.time);
      gl.uniform1f(u.uAlive, s.alive);
      gl.uniform1f(u.uBloom, s.bloom || 0);
      gl.uniform4fv(u.uPtr, s.ptr);
      gl.uniform4fv(u.uRing, s.ring);
      gl.uniform4fv(u.uWave, s.wave);
      gl.uniform3fv(u.uEye, s.eye);
      gl.uniform1f(u.uPart, s.part);
      gl.uniform3fv(u.uLight, s.light);
      gl.uniform1f(u.uHeight, s.height || 0);
      for (let k = 0; k < motifs.length; k += 128) {
        const part = motifs.slice(k, k + 128);
        gl.uniform4fv(u.uMotif, part.flat());
        for (const g of only) {
          const n = packed.groups[g];
          gl.uniform1i(u.uFirst, packed.groups.slice(0, g).reduce((a, b) => a + b, 0));
          gl.uniform1i(u.uCount, n);
          gl.bindVertexArray(grids[g].vao);
          gl.drawElementsInstanced(gl.TRIANGLES, grids[g].n, gl.UNSIGNED_SHORT, 0, n * part.length);
        }
      }
      gl.bindVertexArray(null);
    },
    ground(s, rect) {
      const { p, u } = ground;
      gl.useProgram(p);
      shared(u, s);
      gl.uniform4fv(u.uRect, rect);
      gl.uniform1f(u.uHeightOn, s.height || 0);
      gl.bindVertexArray(quad);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
    },
    quad,
    setMask(t) { mask = t; },
    // One repeat, unlit by shadow, with its height in alpha. T is a mipmapped target.
    bake(T, s) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms);
      gl.viewport(0, 0, T.w, T.h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const q = { ...s, vp: ortho(0, 2 * W, 0, 2 * H, -2, 2), wallZ: 0, height: .5, vac: none, holes: 0, part: 0, wave: [0, 0, 0, 0] };
      this.ground(q, [0, 0, 2 * W, 2 * H]);
      this.leaves(q, motifsIn(0, 0, 2 * W, 2 * H), s.berries ? [3, 1, 2, 0] : [1, 2, 0]);
      T.resolve();
      gl.bindTexture(gl.TEXTURE_2D, T.color);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
    baked(T, s, rect) {
      const { p, u } = baked;
      gl.useProgram(p);
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, T.color);
      gl.uniform1i(u.uTile, 4);
      holes(u, s);
      gl.uniformMatrix4fv(u.uVP, false, s.vp);
      gl.uniform1f(u.uWallZ, s.wallZ);
      gl.uniform3fv(u.uEye, s.eye);
      gl.uniform1f(u.uHeight, .5);
      gl.uniform4fv(u.uRect, rect);
      gl.bindVertexArray(quad);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
    },
  };
}
