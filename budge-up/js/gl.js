// WebGL2 plumbing.
export const canvas = document.getElementById('c');
export const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
export const hdr = gl && gl.getExtension('EXT_color_buffer_float') || gl && gl.getExtension('EXT_color_buffer_half_float');
export function program(vs, fs, defs = '') {
  const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DArray;\n' + defs + s); gl.compileShader(o); gl.attachShader(p, o); return o; });
  gl.linkProgram(p);
  return { p, sh, u: null, done() {
    if (this.u) return this; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error((gl.getShaderInfoLog(sh[0]) || '') + (gl.getShaderInfoLog(sh[1]) || '') + gl.getProgramInfoLog(p));
    this.u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name.replace('[0]', ''); this.u[n] = gl.getUniformLocation(p, n); } return this;
  }, use() { this.done(); gl.useProgram(p); return this.u; } };
}
export function texture(o) { // {target, fmt, w, h, d, data, filter, wrap, mips, src, type, ext}
  const t = gl.createTexture(), T = o.target || gl.TEXTURE_2D; gl.bindTexture(T, t);
  gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, o.min || gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, o.mag || gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_WRAP_S, o.wrap || gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, o.wrap || gl.CLAMP_TO_EDGE); return t;
}
export function target(w, h, fmt, levels = 1, min = gl.LINEAR) {
  const tex = texture({ min }); gl.texStorage2D(gl.TEXTURE_2D, levels, fmt, w, h); const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fb, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fb); } };
}
// Geometry with several sets of instances. attrs: [[location, size, type, normalised, offset, integer?], …]
export function mesh(verts, stride, attrs, index) {
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
  const ib = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); return { vb, ib, stride, attrs, n: index.length, type: index instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, vaos: new Map() };
}
// A growing buffer of instances, refilled every frame. fields: [[location, size], …], all floats.
export class Instances {
  constructor(fields, cap = 64) { this.fields = fields; this.size = fields.reduce((a, f) => a + f[1], 0); this.data = new Float32Array(cap * this.size); this.n = 0; this.buf = gl.createBuffer(); this.cap = 0; }
  clear() { this.n = 0; }
  push() { // returns the offset to write at
    if ((this.n + 1) * this.size > this.data.length) { const d = new Float32Array(this.data.length * 2); d.set(this.data); this.data = d; } return this.n++ * this.size;
  }
  send() { gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); if (this.data.length > this.cap) { gl.bufferData(gl.ARRAY_BUFFER, this.data, gl.DYNAMIC_DRAW); this.cap = this.data.length; } else if (this.n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.n * this.size); }
}
export function draw(m, inst, mode = gl.TRIANGLES) {
  if (!inst.n) return; let v = m.vaos.get(inst);
  if (!v) {
    v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, m.vb);
    for (const [l, s, t, norm, o, int] of m.attrs) { gl.enableVertexAttribArray(l); int ? gl.vertexAttribIPointer(l, s, t, m.stride, o) : gl.vertexAttribPointer(l, s, t, norm, m.stride, o); }
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf); let o = 0; for (const [l, s] of inst.fields) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, inst.size * 4, o * 4); gl.vertexAttribDivisor(l, 1); o += s; }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); m.vaos.set(inst, v);
  }
  gl.bindVertexArray(v); gl.drawElementsInstanced(mode, m.n, m.type, 0, inst.n);
}
const empty = gl && gl.createVertexArray();
export const full = () => { gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3); };
export const VS_FULL = 'out vec2 q;void main(){q=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(q*2.-1.,.99999,1.);}';
export const bind = (unit, tex, T = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(T, tex); };
