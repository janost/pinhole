// WebGL2 plumbing: maths, programs, meshes, render targets, the post chain.
(() => {
  const M = (window.M = {});
  const { sin, cos, tan, hypot, sqrt, min, max, abs, PI } = Math;

  // --- maths ---------------------------------------------------------------
  M.clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  M.mix = (a, b, t) => a + (b - a) * t;
  M.mix3 = (a, b, t) => [M.mix(a[0], b[0], t), M.mix(a[1], b[1], t), M.mix(a[2], b[2], t)];
  M.smooth = (a, b, x) => { const t = M.clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  M.smoother = (a, b, x) => { const t = M.clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
  M.damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
  M.rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const v3 = (M.v3 = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    norm: (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
    len: (a) => hypot(a[0], a[1], a[2]),
  });
  const m4 = (M.m4 = {
    id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
    mul(...ms) {
      return ms.reduce((a, b) => {
        const o = new Float32Array(16);
        for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3];
        return o;
      });
    },
    tr: (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]),
    sc: (x, y = x, z = x) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]),
    rx: (a) => new Float32Array([1, 0, 0, 0, 0, cos(a), sin(a), 0, 0, -sin(a), cos(a), 0, 0, 0, 0, 1]),
    ry: (a) => new Float32Array([cos(a), 0, -sin(a), 0, 0, 1, 0, 0, sin(a), 0, cos(a), 0, 0, 0, 0, 1]),
    rz: (a) => new Float32Array([cos(a), sin(a), 0, 0, -sin(a), cos(a), 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
    about: (p, m) => m4.mul(m4.tr(...p), m, m4.tr(-p[0], -p[1], -p[2])),
    persp(fov, asp, n, f) { const t = 1 / tan(fov / 2); return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]); },
    ortho: (w, h, n, f) => new Float32Array([1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1]),
    view(eye, at, up = [0, 1, 0]) {
      const z = v3.norm(v3.sub(eye, at)), x = v3.norm(v3.cross(up, z)), y = v3.cross(z, x);
      return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -v3.dot(x, eye), -v3.dot(y, eye), -v3.dot(z, eye), 1]);
    },
    pt: (m, p) => [0, 1, 2].map((i) => m[i] * p[0] + m[i + 4] * p[1] + m[i + 8] * p[2] + m[i + 12]),
    dir: (m, p) => [0, 1, 2].map((i) => m[i] * p[0] + m[i + 4] * p[1] + m[i + 8] * p[2]),
    inv(a) {
      const o = new Float32Array(16), [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = a;
      const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
      const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
      const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
      o.set([(a11 * b11 - a12 * b10 + a13 * b09) * d, (a02 * b10 - a01 * b11 - a03 * b09) * d, (a31 * b05 - a32 * b04 + a33 * b03) * d, (a22 * b04 - a21 * b05 - a23 * b03) * d,
        (a12 * b08 - a10 * b11 - a13 * b07) * d, (a00 * b11 - a02 * b08 + a03 * b07) * d, (a32 * b02 - a30 * b05 - a33 * b01) * d, (a20 * b05 - a22 * b02 + a23 * b01) * d,
        (a10 * b10 - a11 * b08 + a13 * b06) * d, (a01 * b08 - a00 * b10 - a03 * b06) * d, (a30 * b04 - a31 * b02 + a33 * b00) * d, (a21 * b02 - a20 * b04 - a23 * b00) * d,
        (a11 * b07 - a10 * b09 - a12 * b06) * d, (a00 * b09 - a01 * b07 + a02 * b06) * d, (a31 * b01 - a30 * b03 - a32 * b00) * d, (a20 * b03 - a21 * b01 + a22 * b00) * d]);
      return o;
    },
  });

  // --- context -------------------------------------------------------------
  const canvas = (M.canvas = document.getElementById('c'));
  const gl = (M.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }));
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) { M.unsupported = true; return; }
  gl.getExtension('OES_texture_float_linear');
  const par = gl.getExtension('KHR_parallel_shader_compile');
  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');

  M.common = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D; precision highp sampler2DShadow;
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
uniform float uTime; uniform vec3 uCam; uniform mat4 uVP; uniform sampler3D uNoise;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h31(float p){vec3 q=fract(vec3(p)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
vec4 n4(vec3 p){vec3 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return textureLod(uNoise,(i+f+.5)*(1./32.),0.)*2.-1.;}
float n1(vec3 p){return n4(p).r;}
float fbm(vec3 p){float a=0.,w=.5;for(int i=0;i<4;i++){a+=w*n1(p);p=p*2.03+7.1;w*=.5;}return a;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 hue(float t){return .5+.5*cos(6.2831*(t+vec3(0.,.33,.67)));}
`;
  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const programs = [];
  M.program = (name, vs, fs, tf) => {
    const p = gl.createProgram(), a = compile(gl.VERTEX_SHADER, M.common + vs), b = compile(gl.FRAGMENT_SHADER, M.common + fs);
    gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p);
    const P = { name, p, a, b, loc: null };
    P.ready = () => !par || gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR);
    P.finish = () => {
      if (P.loc) return;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + '\n' + (gl.getShaderInfoLog(a) || '') + (gl.getShaderInfoLog(b) || '') + gl.getProgramInfoLog(p));
      P.loc = {};
      const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      let unit = 0;
      gl.useProgram(p);
      for (let i = 0; i < n; i++) {
        const u = gl.getActiveUniform(p, i), key = u.name.replace(/\[0\]$/, ''), l = gl.getUniformLocation(p, u.name);
        const samp = [gl.SAMPLER_2D, gl.SAMPLER_3D, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY].includes(u.type);
        P.loc[key] = { l, type: u.type, unit: samp ? unit++ : -1 };
        if (samp) gl.uniform1i(l, P.loc[key].unit);
      }
    };
    programs.push(P);
    return P;
  };
  M.programs = programs;
  const setU = (u, v) => {
    switch (u.type) {
      case gl.FLOAT: return v.length ? gl.uniform1fv(u.l, v) : gl.uniform1f(u.l, v);
      case gl.FLOAT_VEC2: return gl.uniform2fv(u.l, v);
      case gl.FLOAT_VEC3: return gl.uniform3fv(u.l, v);
      case gl.FLOAT_VEC4: return gl.uniform4fv(u.l, v);
      case gl.INT: case gl.BOOL: return gl.uniform1i(u.l, v);
      case gl.FLOAT_MAT4: return gl.uniformMatrix4fv(u.l, false, v);
      default:
        gl.activeTexture(gl.TEXTURE0 + u.unit);
        gl.bindTexture(v.target, v.tex);
    }
  };
  M.globals = {};
  M.use = (P, vals = {}) => {
    P.finish();
    gl.useProgram(P.p);
    for (const k in P.loc) { const v = k in vals ? vals[k] : M.globals[k]; if (v !== undefined) setU(P.loc[k], v); }
  };

  // --- buffers -------------------------------------------------------------
  // attrs: { location: [data, size, {type, norm, divisor, stride, offset}] }
  M.buffer = (data, target = gl.ARRAY_BUFFER, usage = gl.STATIC_DRAW) => { const b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(target, b); gl.bufferData(target, data, usage); return b; };
  M.mesh = ({ attrs, index, mode = gl.TRIANGLES, count }) => {
    const vao = gl.createVertexArray(), bufs = new Map();
    const ib = index ? (index.glbuf ||= M.buffer(index, gl.ELEMENT_ARRAY_BUFFER)) : null;
    for (const k in attrs) { const d = attrs[k][0]; if (!(d instanceof WebGLBuffer) && !bufs.has(d)) bufs.set(d, (d.glbuf ||= M.buffer(d))); }
    gl.bindVertexArray(vao);
    for (const k in attrs) {
      const [d, size, o = {}] = attrs[k];
      gl.bindBuffer(gl.ARRAY_BUFFER, d instanceof WebGLBuffer ? d : bufs.get(d));
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, size, o.type || gl.FLOAT, !!o.norm, o.stride || 0, o.offset || 0);
      if (o.divisor) gl.vertexAttribDivisor(k, o.divisor);
    }
    if (ib) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bindVertexArray(null);
    const it = index ? (index.BYTES_PER_ELEMENT === 4 ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT) : 0;
    const n = count ?? index.length;
    return {
      vao, count: n, buf: (d) => bufs.get(d),
      drawN(verts, instances) { gl.bindVertexArray(vao); gl.drawArraysInstanced(mode, 0, verts, instances); },
      draw(instances) {
        gl.bindVertexArray(vao);
        if (instances === undefined) index ? gl.drawElements(mode, n, it, 0) : gl.drawArrays(mode, 0, n);
        else if (instances > 0) index ? gl.drawElementsInstanced(mode, n, it, 0, instances) : gl.drawArraysInstanced(mode, 0, n, instances);
      },
    };
  };
  // indexed geometry builder for hand-made props
  M.geo = () => {
    const P = [], N = [], C = [], I = [];
    const g = {
      P, N, C, I,
      v(p, n, c = [1, 1, 1, 1]) { P.push(...p); N.push(...n); C.push(...c); return P.length / 3 - 1; },
      quad(a, b, c, d, col, n) { n = n || v3.norm(v3.cross(v3.sub(b, a), v3.sub(d, a))); const i = g.v(a, n, col); g.v(b, n, col); g.v(c, n, col); g.v(d, n, col); I.push(i, i + 1, i + 2, i, i + 2, i + 3); },
      box(c, s, col, m) {
        const T = (p) => (m ? m4.pt(m, p) : p);
        const [x, y, z] = c, [a, b, d] = s;
        const q = (sx, sy, sz) => T([x + sx * a, y + sy * b, z + sz * d]);
        g.quad(q(-1, -1, 1), q(1, -1, 1), q(1, 1, 1), q(-1, 1, 1), col); g.quad(q(1, -1, -1), q(-1, -1, -1), q(-1, 1, -1), q(1, 1, -1), col);
        g.quad(q(1, -1, 1), q(1, -1, -1), q(1, 1, -1), q(1, 1, 1), col); g.quad(q(-1, -1, -1), q(-1, -1, 1), q(-1, 1, 1), q(-1, 1, -1), col);
        g.quad(q(-1, 1, 1), q(1, 1, 1), q(1, 1, -1), q(-1, 1, -1), col); g.quad(q(-1, -1, -1), q(1, -1, -1), q(1, -1, 1), q(-1, -1, 1), col);
      },
      // swept tube through points with radii
      tube(pts, r, sides = 6, col = [1, 1, 1, 1], cap = false) {
        let ref = [0.31, 0.12, 0.94], base = P.length / 3;
        pts.forEach((p, i) => {
          const t = v3.norm(v3.sub(pts[min(i + 1, pts.length - 1)], pts[max(i - 1, 0)]));
          let u = v3.norm(v3.cross(ref, t)); const w = v3.cross(t, u); ref = w;
          const rr = typeof r === 'function' ? r(i / (pts.length - 1)) : r;
          for (let k = 0; k < sides; k++) { const a = (k / sides) * 2 * PI, n = v3.add(v3.mul(u, cos(a)), v3.mul(w, sin(a))); g.v(v3.add(p, v3.mul(n, rr)), n, typeof col === 'function' ? col(i / (pts.length - 1)) : col); }
        });
        for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < sides; k++) { const a = base + i * sides + k, b = base + i * sides + ((k + 1) % sides); I.push(a, b, b + sides, a, b + sides, a + sides); }
        if (cap) for (const e of [0, pts.length - 1]) for (let k = 1; k < sides - 1; k++) { const b = base + e * sides; e ? I.push(b, b + k, b + k + 1) : I.push(b, b + k + 1, b + k); }
      },
      sphere(c, r, nu = 12, nv = 8, col = [1, 1, 1, 1], sc = [1, 1, 1]) {
        const base = P.length / 3;
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const t = (j / nv) * PI, a = (i / nu) * 2 * PI, n = [sin(t) * cos(a), cos(t), sin(t) * sin(a)]; g.v([c[0] + n[0] * r * sc[0], c[1] + n[1] * r * sc[1], c[2] + n[2] * r * sc[2]], v3.norm([n[0] / sc[0], n[1] / sc[1], n[2] / sc[2]]), col); }
        for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + nu + 1; I.push(a, a + 1, b, a + 1, b + 1, b); }
      },
      attrs() { return { 0: [new Float32Array(P), 3], 1: [new Float32Array(N), 3], 2: [new Float32Array(C), 4] }; },
      index() { return P.length / 3 > 65535 ? new Uint32Array(I) : new Uint16Array(I); },
      mesh(extra = {}) { return M.mesh({ attrs: { ...g.attrs(), ...extra }, index: g.index() }); },
    };
    return g;
  };

  // --- textures ------------------------------------------------------------
  M.tex = (w, h, ifmt, fmt, type, data = null, { filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, mip = false } = {}) => {
    const tex = gl.createTexture(), target = gl.TEXTURE_2D;
    gl.bindTexture(target, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(target, 0, ifmt, w, h, 0, fmt, type, data);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filter);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap);
    return { tex, target, w, h };
  };
  M.canvasTex = (cv, { mip = true, wrap = gl.CLAMP_TO_EDGE, single = false, pre = false } = {}) => {
    const t = { tex: gl.createTexture(), target: gl.TEXTURE_2D, w: cv.width, h: cv.height };
    t.update = () => {
      gl.bindTexture(t.target, t.tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pre);
      gl.texImage2D(t.target, 0, single ? gl.R8 : gl.RGBA8, single ? gl.RED : gl.RGBA, gl.UNSIGNED_BYTE, cv);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      if (mip) gl.generateMipmap(t.target);
    };
    t.update();
    gl.texParameteri(t.target, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(t.target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(t.target, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(t.target, gl.TEXTURE_WRAP_T, wrap);
    if (aniso && mip) gl.texParameterf(t.target, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    return t;
  };
  M.fbo = (tex, depthTex) => {
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    if (tex) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.tex, 0);
    if (depthTex) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex.tex, 0);
    return f;
  };
  // tileable 3D noise, four channels
  {
    const n = 32, r = M.rng(77), d = new Uint8Array(n * n * n * 4);
    for (let i = 0; i < d.length; i++) d[i] = r() * 256;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, tex);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT);
    M.globals.uNoise = { tex, target: gl.TEXTURE_3D };
  }

  // --- post ----------------------------------------------------------------
  const quadVS = `out vec2 v;void main(){v=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(v*2.-1.,1.,1.);}`;
  M.quadVS = quadVS;
  const emptyVAO = gl.createVertexArray();
  M.tri = () => { gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const pDown = M.program('down', quadVS, `in vec2 v;out vec4 o;uniform sampler2D uT;uniform vec2 uPx;uniform float uFirst;
vec3 s(vec2 d){vec3 c=min(texture(uT,v+d*uPx).rgb,vec3(60.));return uFirst>.5?c/(1.+max(c.r,max(c.g,c.b))*.25):c;}
void main(){vec3 c=s(vec2(0))*.125;c+=(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125;
c+=(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)))*.0625;c+=(s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2)))*.03125;
o=vec4(c,1);}`);
  const pUp = M.program('up', quadVS, `in vec2 v;out vec4 o;uniform sampler2D uT;uniform vec2 uPx;uniform float uAmt;
void main(){vec3 c=texture(uT,v).rgb*.25;c+=(texture(uT,v+uPx*vec2(1,0)).rgb+texture(uT,v-uPx*vec2(1,0)).rgb+texture(uT,v+uPx*vec2(0,1)).rgb+texture(uT,v-uPx*vec2(0,1)).rgb)*.125;
c+=(texture(uT,v+uPx).rgb+texture(uT,v-uPx).rgb+texture(uT,v+uPx*vec2(1,-1)).rgb+texture(uT,v-uPx*vec2(1,-1)).rgb)*.0625;o=vec4(c*uAmt,1);}`);
  const pFinal = M.program('final', quadVS, `in vec2 v;out vec4 o;uniform sampler2D uT,uB;uniform vec2 uRes;uniform float uExp,uBloom,uFade,uVig,uSat;uniform vec3 uFadeCol,uLift,uGain;
vec3 tone(vec3 x){x*=uExp;float m=max(x.r,max(x.g,x.b)),l=dot(x,vec3(.25,.6,.15));
 vec3 a=x*(1.+x*.045)/(1.+x*.78);float k=(1.+m*.045)/(1.+m*.78);vec3 b=x*k;
 return mix(a,b,.62);}
void main(){vec2 q=v-.5;float r2=dot(q,q);
 vec3 c;c.r=texture(uT,v+q*r2*.004).r;c.g=texture(uT,v).g;c.b=texture(uT,v-q*r2*.004).b;
 c+=texture(uB,v).rgb*uBloom;
 c*=mix(1.,smoothstep(.95,.1,r2*1.5),uVig);
 c=tone(max(c,0.));
 c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,uSat);
 c=c*uGain+uLift*(1.-c);
 c=mix(uFadeCol,c,uFade);
 c=pow(sat(c),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.35);
 float g=h21(gl_FragCoord.xy+fract(uTime)*191.)+h21(gl_FragCoord.xy*1.3+fract(uTime*1.7)*77.)-1.;
 c+=g*(.008+.010*(1.-dot(c,vec3(.33))));
 o=vec4(c,1);}`);

  const T = (M.target = { w: 0, h: 0 });
  const LEVELS = 6;
  M.resize = (w, h) => {
    if (T.w === w && T.h === h) return;
    if (T.w) { [T.ms, T.res].forEach((f) => gl.deleteFramebuffer(f)); [T.cb, T.db].forEach((r) => gl.deleteRenderbuffer(r)); gl.deleteTexture(T.col.tex); T.mips.forEach((m) => { gl.deleteTexture(m.t.tex); gl.deleteFramebuffer(m.f); }); }
    T.w = w; T.h = h;
    const samples = min(M.samples ?? 4, gl.getParameter(gl.MAX_SAMPLES));
    T.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms);
    T.cb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.cb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.R11F_G11F_B10F, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, T.cb);
    T.db = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.db); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.db);
    T.col = M.tex(w, h, gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT); T.res = M.fbo(T.col);
    T.mips = [];
    for (let i = 0, a = w, b = h; i < LEVELS; i++) { a = max(2, a >> 1); b = max(2, b >> 1); const t = M.tex(a, b, gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT); T.mips.push({ t, f: M.fbo(t), a, b }); }
  };
  M.begin = (clear) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.ms); gl.viewport(0, 0, T.w, T.h);
    gl.depthMask(true); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
    gl.clearColor(...clear, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  };
  M.additive = (on) => { if (on) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.disable(gl.CULL_FACE); } else { gl.disable(gl.BLEND); gl.depthMask(true); gl.enable(gl.CULL_FACE); } };
  M.look = { exp: 1, bloom: 0.034, vig: 0.75, sat: 1.05, lift: [0, 0, 0], gain: [1, 1, 1], fade: 1, fadeCol: [0, 0, 0] };
  M.end = (look = {}) => {
    const L = { ...M.look, ...look };
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T.res);
    gl.blitFramebuffer(0, 0, T.w, T.h, 0, 0, T.w, T.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(false);
    let src = T.col, sw = T.w, sh = T.h;
    T.mips.forEach((m, i) => { gl.bindFramebuffer(gl.FRAMEBUFFER, m.f); gl.viewport(0, 0, m.a, m.b); M.use(pDown, { uT: src, uPx: [1 / sw, 1 / sh], uFirst: i ? 0 : 1 }); M.tri(); src = m.t; sw = m.a; sh = m.b; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = LEVELS - 1; i > 0; i--) { const m = T.mips[i], d = T.mips[i - 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, d.f); gl.viewport(0, 0, d.a, d.b); M.use(pUp, { uT: m.t, uPx: [1 / m.a, 1 / m.b], uAmt: 1 }); M.tri(); }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    M.use(pFinal, { uT: T.col, uB: T.mips[0].t, uRes: [T.w, T.h], uExp: L.exp, uBloom: L.bloom, uFade: L.fade, uVig: L.vig, uSat: L.sat, uFadeCol: L.fadeCol, uLift: L.lift, uGain: L.gain });
    M.tri();
  };
})();
