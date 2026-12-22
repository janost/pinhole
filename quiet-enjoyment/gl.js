'use strict';
// Thin WebGL2 layer: programs, targets, matrices, and the small mesh kit everything is modelled with.

const canvas = document.getElementById('c');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const GL_OK = !!gl && !!gl.getExtension('EXT_color_buffer_float') && !!gl.getExtension('OES_texture_float_linear');

// Every sampler name owns one texture unit, so passes only rebind what changes.
const UNITS = { s0: 0, s1: 1, sH: 2, sDisp: 3, sLamp: 4, sShadow: 5, sBg: 6, sRefl: 7, sPlate: 8, sDeed: 9, sA: 10, sB: 11, sC: 12 };

function prog(vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s) || '';
      const n = +((log.match(/0:(\d+)/) || [])[1] || 0);
      const ctx = src.split('\n').slice(Math.max(0, n - 3), n + 2).join('\n');
      throw new Error(log + '\n' + ctx);
    }
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const bi = gl.getUniformBlockIndex(p, 'Frame');
  if (bi !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, bi, 0);
  const u = {};
  gl.useProgram(p);
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const a = gl.getActiveUniform(p, i), loc = gl.getUniformLocation(p, a.name);
    if (!loc) continue;
    const name = a.name.replace('[0]', '');
    switch (a.type) {
      case gl.FLOAT: u[name] = v => gl.uniform1f(loc, v); break;
      case gl.FLOAT_VEC2: u[name] = v => gl.uniform2fv(loc, v); break;
      case gl.FLOAT_VEC3: u[name] = v => gl.uniform3fv(loc, v); break;
      case gl.FLOAT_VEC4: u[name] = v => gl.uniform4fv(loc, v); break;
      case gl.FLOAT_MAT4: u[name] = v => gl.uniformMatrix4fv(loc, false, v); break;
      default: gl.uniform1i(loc, UNITS[name]);
    }
  }
  return { p, use(vals) { gl.useProgram(p); for (const k in vals) if (u[k]) u[k](vals[k]); return this; } };
}

const FMT = () => ({
  rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT], rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT],
  r11: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT],
  depth: [gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE],
});
function tex(w, h, fmt, filter = gl.LINEAR, data = null) {
  const t = gl.createTexture(), [i, f, y] = FMT()[fmt];
  gl.activeTexture(gl.TEXTURE15);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, y, data);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
function target(w, h, texes, depth) {
  const f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  texes.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
  if (texes.length) gl.drawBuffers(texes.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  else { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); }
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  return { f, w, h, t: texes, d: depth };
}
function bindTo(t) { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height); }
function bindTex(name, t) { gl.activeTexture(gl.TEXTURE0 + UNITS[name]); gl.bindTexture(gl.TEXTURE_2D, t); }

// ---- matrices (column major) ----
const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
const M = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  persp(fy, asp, n, f) {
    const t = 1 / Math.tan(fy / 2);
    return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]);
  },
  ortho(r, t, n, f) { return new Float32Array([1 / r, 0, 0, 0, 0, 1 / t, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]); },
  look(e, c, up) {
    const z = V.norm(V.sub(e, c)), x = V.norm(V.cross(up, z)), y = V.cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]);
  },
  // Basis columns plus translation and uniform scale.
  frame(x, y, z, p, s = 1) { return new Float32Array([x[0] * s, x[1] * s, x[2] * s, 0, y[0] * s, y[1] * s, y[2] * s, 0, z[0] * s, z[1] * s, z[2] * s, 0, p[0], p[1], p[2], 1]); },
  mirrorY(h) { return new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 2 * h, 0, 1]); },
};

// ---- meshes: position, normal, tag ----
class Mesh {
  constructor() { this.v = []; this.i = []; }
  get n() { return this.v.length / 7; }
  vert(p, n, tag) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], tag); return this.n - 1; }
  // Grid surface from f(u,v) -> position. Normals come from finite differences.
  grid(nu, nv, f, tag, flip = 1) {
    const base = this.n, e = 1e-4;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = f(u, v);
      const du = V.sub(f(u + e, v), f(u - e, v)), dv = V.sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e)));
      const n = V.mul(V.norm(V.cross(du, dv)), flip);
      this.vert(p, n, typeof tag === 'function' ? tag(u, v) : tag);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      this.i.push(a, c, b, b, c, d);
    }
    return this;
  }
  // Profile [[r,y],...] revolved around Y, resampled so corners stay round.
  lathe(profile, seg, tag, wob) {
    const n = profile.length - 1;
    return this.grid(seg, n * 3, (u, v) => {
      const k = Math.min(n - 1e-6, Math.max(0, v * n)), a = Math.floor(k), t = k - a;
      const P = i => profile[Math.max(0, Math.min(n, i))];
      const cr = c => {
        const p0 = P(a - 1)[c], p1 = P(a)[c], p2 = P(a + 1)[c], p3 = P(a + 2)[c];
        return .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t);
      };
      const th = u * Math.PI * 2, y = cr(1);
      const r = Math.max(1e-5, cr(0) + (wob ? wob(th, y, cr(0)) : 0));
      return [Math.cos(th) * r, y, Math.sin(th) * r];
    }, typeof tag === 'function' ? (u, v) => tag(v) : tag, 1);
  }
  ball(c, r, tag, nu = 10, nv = 7, lo = 0, hi = 1) {
    return this.grid(nu, nv, (u, v) => {
      const a = u * Math.PI * 2, b = Math.PI * (lo + (hi - lo) * v), s = Math.sin(b) + 1e-4;
      return [c[0] + Math.cos(a) * s * r[0], c[1] + Math.cos(b) * r[1], c[2] + Math.sin(a) * s * r[2]];
    }, tag, 1);
  }
  // Tapered tube from a to b with radii ra, rb and rounded ends.
  tube(a, b, ra, rb, tag, seg = 7) {
    const y = V.norm(V.sub(b, a)), x = V.norm(V.cross(Math.abs(y[1]) > .9 ? [1, 0, 0] : [0, 1, 0], y)), z = V.cross(x, y);
    const L = Math.hypot(...V.sub(b, a));
    const P = [[.01, -ra * .7], [ra * .8, -ra * .45], [ra, 0], [rb, L], [rb * .8, L + rb * .45], [.01, L + rb * .7]];
    return this.grid(seg, 5, (u, v) => {
      const k = Math.min(4.99999, v * 5), i = Math.floor(k), t = k - i, r = P[i][0] + (P[i + 1][0] - P[i][0]) * t, h = P[i][1] + (P[i + 1][1] - P[i][1]) * t;
      const th = u * Math.PI * 2, cx = Math.cos(th) * r, cz = Math.sin(th) * r;
      return [a[0] + x[0] * cx + y[0] * h + z[0] * cz, a[1] + x[1] * cx + y[1] * h + z[1] * cz, a[2] + x[2] * cx + y[2] * h + z[2] * cz];
    }, tag, -1);
  }
  build(instAttrs) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vb);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.v), gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 1, 24]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 28, o); });
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(this.i), gl.STATIC_DRAW);
    if (instAttrs) instAttrs();
    gl.bindVertexArray(null);
    return { vao, count: this.i.length };
  }
}
// Instance buffer laid out as consecutive vec4s from location 3.
function instanced(buf, vec4s, offset = 0) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  for (let k = 0; k < vec4s; k++) {
    gl.enableVertexAttribArray(3 + k);
    gl.vertexAttribPointer(3 + k, 4, gl.FLOAT, false, vec4s * 16, offset + k * 16);
    gl.vertexAttribDivisor(3 + k, 1);
  }
}
function draw(m, inst) {
  gl.bindVertexArray(m.vao);
  if (inst === undefined) gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
  else if (inst > 0) gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0, inst);
}

// ---- numbers ----
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise2(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return lerp(lerp(hash2(i, j), hash2(i + 1, j), u), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), u), v) * 2 - 1;
}
