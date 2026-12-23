// The few WebGL2 helpers everything here shares.
export const FULL = `#version 300 es
out vec2 uv; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(uv * 2. - 1., 0, 1); }`;
export const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray; precision highp sampler2D; precision highp sampler2DShadow;
`;

export function makeGL(gl) {
  const parallel = gl.getExtension('KHR_parallel_shader_compile'), pending = [];

  // Compiles without waiting. The uniform setters appear once `ready()` has seen the link finish.
  function program(vs, fs, name = '') {
    const id = gl.createProgram(), shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(id, s); return s;
    });
    gl.linkProgram(id);
    const p = { id, name, shaders, u: {}, at: {}, units: {} }; pending.push(p); return p;
  }
  function finish(p) {
    if (!gl.getProgramParameter(p.id, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(p.name + ': ' + (p.shaders.map(s => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(p.id)));
    gl.useProgram(p.id); let unit = 0;
    for (let i = 0; i < gl.getProgramParameter(p.id, gl.ACTIVE_UNIFORMS); i++) {
      const a = gl.getActiveUniform(p.id, i), name = a.name.replace('[0]', ''), at = gl.getUniformLocation(p.id, a.name); if (!at) continue; p.at[name] = at;
      const set = { [gl.FLOAT]: 'uniform1fv', [gl.FLOAT_VEC2]: 'uniform2fv', [gl.FLOAT_VEC3]: 'uniform3fv', [gl.FLOAT_VEC4]: 'uniform4fv', [gl.INT]: 'uniform1iv', [gl.INT_VEC2]: 'uniform2iv' }[a.type];
      if (set) p.u[name] = v => gl[set](at, typeof v === 'number' ? [v] : v);
      else if (a.type === gl.FLOAT_MAT4) p.u[name] = v => gl.uniformMatrix4fv(at, false, v);
      else if (a.type === gl.FLOAT_MAT3) p.u[name] = v => gl.uniformMatrix3fv(at, false, v);
      else { const n = unit++; gl.uniform1i(at, n); p.units[name] = n; }
    }
    p.done = true;
  }
  // True when every program compiled so far can be used without stalling the page.
  function ready() {
    for (let i = pending.length; i--;) if (!parallel || gl.getProgramParameter(pending[i].id, parallel.COMPLETION_STATUS_KHR)) { finish(pending[i]); pending.splice(i, 1); if (!parallel) break; }
    return !pending.length;
  }
  // use(program, { uniform: value, sampler: texture })
  function use(p, values = {}) {
    gl.useProgram(p.id);
    for (const k in values) {
      const v = values[k];
      if (k in p.units) { gl.activeTexture(gl.TEXTURE0 + p.units[k]); gl.bindTexture(v.target, v.id); } else p.u[k]?.(v);
    }
    return p;
  }
  function texture(w, h, { layers = 0, internal = gl.RGBA8, filter = gl.LINEAR, min = filter, wrap = gl.CLAMP_TO_EDGE, levels = 1, data } = {}) {
    const target = layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, id = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(target, id);
    if (layers) gl.texStorage3D(target, levels, internal, w, h, layers); else gl.texStorage2D(target, levels, internal, w, h);
    if (data) gl.texSubImage2D(target, 0, 0, 0, w, h, gl.RGBA, data instanceof Float32Array ? gl.FLOAT : gl.UNSIGNED_BYTE, data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(target, k, v);
    return { id, target, w, h, layers, free: () => gl.deleteTexture(id) };
  }
  // A framebuffer over textures, or over `count` layers of one array texture starting at `first`.
  function frame(texs, { first = 0, count = 1, depth, level = 0 } = {}) {
    const id = gl.createFramebuffer(), list = [].concat(texs); gl.bindFramebuffer(gl.FRAMEBUFFER, id); const bufs = [];
    if (list[0]?.layers) for (let i = 0; i < count; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, list[0].id, 0, first + i); bufs.push(gl.COLOR_ATTACHMENT0 + i); }
    else list.forEach((t, i) => { gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.id, level); bufs.push(gl.COLOR_ATTACHMENT0 + i); });
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.id, 0);
    gl.drawBuffers(bufs.length ? bufs : [gl.NONE]);
    const t = list[0] || depth; return { id, w: t.w >> level, h: t.h >> level, free: () => gl.deleteFramebuffer(id) };
  }
  const to = f => { gl.bindFramebuffer(gl.FRAMEBUFFER, f ? f.id : null); gl.viewport(0, 0, f ? f.w : gl.drawingBufferWidth, f ? f.h : gl.drawingBufferHeight); };
  const fill = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  return { gl, program, ready, use, texture, frame, to, fill };
}
