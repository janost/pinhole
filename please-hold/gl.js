// Small WebGL2 helpers. Every texture is bound by name, so a pass is one call: draw(program, target, uniforms, geometry).

export function kit(gl) {
  const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n';
  const quadVS = 'void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}';

  function program(name, vs, fs) {
    const p = gl.createProgram(), parts = [[gl.VERTEX_SHADER, vs || quadVS], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, HEAD + src); gl.compileShader(s); gl.attachShader(p, s);
      return s;
    });
    gl.linkProgram(p);
    let u = null;
    const ready = () => {
      if (u) return u;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + parts.map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
      u = {};
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
        const a = gl.getActiveUniform(p, i);
        u[a.name.replace('[0]', '')] = { loc: gl.getUniformLocation(p, a.name), type: a.type };
      }
      return u;
    };
    return { p, ready, name };
  }

  function set(prog, ...sets) {
    const u = prog.ready();
    let unit = 0;
    gl.useProgram(prog.p);
    for (const k in u) {
      const { loc, type } = u[k];
      let v;
      for (const s of sets) if (s && s[k] !== undefined) v = s[k];
      if (v === undefined) continue;
      switch (type) {
        case gl.FLOAT: v.length === undefined ? gl.uniform1f(loc, v) : gl.uniform1fv(loc, v); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(loc, v); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(loc, v); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(loc, v); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(loc, false, v); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(loc, false, v); break;
        case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex || v); gl.uniform1i(loc, unit++); break;
        default: gl.uniform1i(loc, v);
      }
    }
  }

  const FORMATS = { rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT] };
  function texture(w, h, format, { data = null, repeat = false, mips = false, nearest = false } = {}) {
    const tex = gl.createTexture(), [i, f, t] = FORMATS[format], wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE, min = nearest ? gl.NEAREST : gl.LINEAR;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, min); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : min);
    return tex;
  }

  function target(w, h, format, opt = {}) {
    const tex = texture(w, h, format, opt), fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    let rb = null;
    if (opt.depth) {
      rb = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT32F, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    return { tex, fbo, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); if (rb) gl.deleteRenderbuffer(rb); } };
  }

  const into = t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null); gl.viewport(0, 0, t ? t.w : gl.drawingBufferWidth, t ? t.h : gl.drawingBufferHeight); };
  const empty = gl.createVertexArray();
  function full(prog, t, ...sets) { into(t); set(prog, ...sets); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  // attrs: [[location, size, offset in floats, divisor?], ...] for one interleaved float buffer. Returns a drawable.
  function mesh(vertex, stride, attrs, index, instance) {
    const vao = gl.createVertexArray(), bufs = {};
    gl.bindVertexArray(vao);
    const feed = (key, data, stride, attrs, div) => {
      bufs[key] = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, bufs[key]); gl.bufferData(gl.ARRAY_BUFFER, data, key === 'vertex' ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW);
      for (const [loc, size, off] of attrs) { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(loc, div); }
    };
    feed('vertex', vertex, stride, attrs, 0);
    if (instance) feed('instance', instance.data, instance.stride, instance.attrs, 1);
    if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); }
    gl.bindVertexArray(null);
    const n = index ? index.length : vertex.length / stride, type = index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    return {
      n,
      update(data, key = 'vertex') { gl.bindBuffer(gl.ARRAY_BUFFER, bufs[key]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data); },
      draw(count = 0, mode = gl.TRIANGLES) {
        gl.bindVertexArray(vao);
        if (index) count ? gl.drawElementsInstanced(mode, n, type, 0, count) : gl.drawElements(mode, n, type, 0);
        else count ? gl.drawArraysInstanced(mode, 0, n, count) : gl.drawArrays(mode, 0, n);
      },
    };
  }
  return { gl, program, set, texture, target, into, full, mesh, empty };
}

// Column-major 4x4 matrices and small vectors.
export const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: a => Math.hypot(a[0], a[1], a[2]), norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, t) => a.map((x, i) => x + (b[i] - x) * t),
};
export const M = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; },
};
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, rate, dt) => b + (a - b) * Math.exp(-rate * dt);

// Smooth curve through [x, y] knots without overshoot (monotone cubic).
export function curve(knots) {
  const n = knots.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((knots[i + 1][1] - knots[i][1]) / (knots[i + 1][0] - knots[i][0]));
  for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
  return x => {
    if (x <= knots[0][0]) return knots[0][1];
    if (x >= knots[n - 1][0]) return knots[n - 1][1];
    let i = 0; while (x > knots[i + 1][0]) i++;
    const h = knots[i + 1][0] - knots[i][0], t = (x - knots[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return knots[i][1] * (2 * t3 - 3 * t2 + 1) + m[i] * h * (t3 - 2 * t2 + t) + knots[i + 1][1] * (3 * t2 - 2 * t3) + m[i + 1] * h * (t3 - t2);
  };
}
export function random(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
