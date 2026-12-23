// WebGL2 plumbing, a little maths and the shared noise. No engine.
export let gl;

export function start(canvas) {
  gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  if (!gl.getExtension('EXT_color_buffer_float')) gl.getExtension('EXT_color_buffer_half_float');
  gl.getExtension('OES_texture_float_linear');
  return gl;
}

export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define PI 3.14159265
float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
`;

function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src); gl.compileShader(s);
  return s;
}

// Uniforms are set by name: p.set({ uTime: 1, uSun: [x, y, z] }).
export function program(vs, fs) {
  const p = gl.createProgram(), v = compile(gl.VERTEX_SHADER, HEAD + vs), f = compile(gl.FRAGMENT_SHADER, HEAD + fs);
  gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error([gl.getShaderInfoLog(v), gl.getShaderInfoLog(f), gl.getProgramInfoLog(p)].filter(Boolean).join('\n') + '\n' + fs.slice(0, 160));
  }
  const info = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS), unit = 0; i < n; i++) {
    const a = gl.getActiveUniform(p, i), name = a.name.replace('[0]', '');
    info[name] = { at: gl.getUniformLocation(p, a.name), type: a.type, array: a.size > 1 || a.name.includes('['), unit: a.type === gl.SAMPLER_2D ? unit++ : 0 };
  }
  const set = o => {
    for (const k in o) {
      const u = info[k], x = o[k];
      if (!u) continue;
      switch (u.type) {
        case gl.FLOAT: u.array ? gl.uniform1fv(u.at, x) : gl.uniform1f(u.at, x); break;
        case gl.FLOAT_VEC2: gl.uniform2fv(u.at, x); break;
        case gl.FLOAT_VEC3: gl.uniform3fv(u.at, x); break;
        case gl.FLOAT_VEC4: gl.uniform4fv(u.at, x); break;
        case gl.FLOAT_MAT3: gl.uniformMatrix3fv(u.at, false, x); break;
        case gl.FLOAT_MAT4: gl.uniformMatrix4fv(u.at, false, x); break;
        case gl.SAMPLER_2D: gl.activeTexture(gl.TEXTURE0 + u.unit); gl.bindTexture(gl.TEXTURE_2D, x.tex || x); gl.uniform1i(u.at, u.unit); break;
        default: gl.uniform1i(u.at, x);
      }
    }
    return api;
  };
  const api = { use(o) { gl.useProgram(p); return o ? set(o) : api; }, set, at: n => gl.getAttribLocation(p, n) };
  return api;
}

export function buffer(data, usage = gl.STATIC_DRAW, target = gl.ARRAY_BUFFER) {
  const b = gl.createBuffer();
  gl.bindBuffer(target, b); gl.bufferData(target, data, usage);
  return b;
}

// parts: [buffer, stride in floats, [[location, size, offset in floats, divisor], ...]]
export function vao(parts, index) {
  const a = gl.createVertexArray();
  gl.bindVertexArray(a);
  for (const [b, stride, attrs] of parts) {
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    for (const [loc, size, off, div = 0] of attrs) {
      if (loc < 0) continue;
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(loc, div);
    }
  }
  if (index) gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index);
  gl.bindVertexArray(null);
  return a;
}

// A colour target, optionally multisampled with depth. Call .resolve() before reading a multisampled one.
export function target(w, h, { format = gl.RGBA16F, depth = false, samples = 0, mips = false, filter = gl.LINEAR } = {}) {
  const t = { w, h, tex: gl.createTexture(), fbo: gl.createFramebuffer() };
  const levels = mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
  gl.bindTexture(gl.TEXTURE_2D, t.tex);
  gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  const rb = [];
  const store = (fmt, at) => {
    const r = gl.createRenderbuffer(); rb.push(r);
    gl.bindRenderbuffer(gl.RENDERBUFFER, r);
    samples ? gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h) : gl.renderbufferStorage(gl.RENDERBUFFER, fmt, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r);
  };
  t.draw = t.fbo;
  if (samples) { t.draw = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.draw); store(format, gl.COLOR_ATTACHMENT0); }
  if (depth) store(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT);
  t.bind = (vw = w, vh = h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.draw); gl.viewport(0, 0, vw, vh); return t; };
  t.resolve = (vw = w, vh = h) => {
    if (samples) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.draw); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.fbo);
      gl.blitFramebuffer(0, 0, vw, vh, 0, 0, vw, vh, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    if (mips) { gl.bindTexture(gl.TEXTURE_2D, t.tex); gl.generateMipmap(gl.TEXTURE_2D); }
    return t;
  };
  t.free = () => { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo); if (samples) gl.deleteFramebuffer(t.draw); rb.forEach(r => gl.deleteRenderbuffer(r)); };
  return t;
}

export function picture(canvas) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const af = gl.getExtension('EXT_texture_filter_anisotropic');
  if (af) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  return t;
}

// A program that covers the target. v is 0..1. far puts it behind everything that has been drawn with depth.
let tri;
export function screen(fs, far = false) {
  const p = program('out vec2 v; void main(){ v=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(v*2.-1.,' + (far ? 1 : 0) + ',1); }', 'in vec2 v; out vec4 o;\n' + fs);
  return u => { tri ??= gl.createVertexArray(); p.use(u); gl.bindVertexArray(tri); gl.drawArrays(gl.TRIANGLES, 0, 3); };
}

export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };

export function random(seed) {
  let s = seed >>> 0;
  return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// Column-major 4x4s.
export function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), d = near - far;
  return [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / d, -1, 0, 0, 2 * far * near / d, 0];
}
export function look(eye, yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const f = [sy * cp, sp, -cy * cp], r = [cy, 0, sy], u = [-sy * sp, cp, cy * sp];
  const d = v => -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]);
  return [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, d(r), d(u), -d(f), 1];
}
