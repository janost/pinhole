// A thin layer over WebGL2: programs with cached uniforms, float textures and render targets.
export function start(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  // phones that can only draw into half floats get those instead
  gl.full = !!gl.getExtension('EXT_color_buffer_float');
  if (!gl.full && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  gl.empty = gl.createVertexArray();
  return gl;
}

const HEAD = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n';

/** Compiles a program. Programs link in parallel; the first use waits for the link and reads the uniforms. */
export function program(gl, vs, fs) {
  const p = gl.createProgram();
  const shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, HEAD + src); gl.compileShader(s); gl.attachShader(p, s);
    return s;
  });
  gl.linkProgram(p);
  let u;
  const ready = () => {
    if (u) return;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(shaders.map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
    u = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) {
      const { name, type } = gl.getActiveUniform(p, i);
      u[name.replace('[0]', '')] = { at: gl.getUniformLocation(p, name), type };
    }
  };
  const set = {
    [gl.FLOAT]: (l, v) => v.length ? gl.uniform1fv(l, v) : gl.uniform1f(l, v),
    [gl.FLOAT_VEC2]: (l, v) => gl.uniform2fv(l, v), [gl.FLOAT_VEC3]: (l, v) => gl.uniform3fv(l, v), [gl.FLOAT_VEC4]: (l, v) => gl.uniform4fv(l, v),
    [gl.FLOAT_MAT4]: (l, v) => gl.uniformMatrix4fv(l, false, v), [gl.INT]: (l, v) => gl.uniform1i(l, v),
  };
  return {
    /** Changes one uniform of the program that is current. */
    set(name, v) { const e = u[name]; if (e) set[e.type](e.at, v); },
    /** Makes the program current and sets its uniforms. Unknown names are ignored; textures are bound to units in order. */
    use(...groups) {
      ready(); gl.useProgram(p);
      let unit = 0;
      for (const values of groups) for (const name in values) {
        const e = u[name], v = values[name];
        if (!e || v === undefined) continue;
        if (e.type === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, v.tex || v); gl.uniform1i(e.at, unit++); }
        else set[e.type](e.at, v);
      }
    },
  };
}

/** A texture in one of the few formats used here. 'half' is for smooth tables, given as floats and kept as half floats. */
export function texture(gl, w, h, format = 'rgba16f', { filter = gl.LINEAR, wrap = gl.CLAMP_TO_EDGE, data = null } = {}) {
  const [internal, layout, type] = {
    rgba32f: [gl.RGBA32F, gl.RGBA, gl.FLOAT], rgba16f: [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], rg16f: [gl.RG16F, gl.RG, gl.HALF_FLOAT],
    r11: [gl.R11F_G11F_B10F, gl.RGB, gl.HALF_FLOAT], rgba8: [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE], half: [gl.RGBA16F, gl.RGBA, gl.FLOAT],
  }[!gl.full && /^r(11|g16f)$/.test(format) ? 'rgba16f' : format];
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, layout, type, data);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return { tex, w, h, layout, type, write(y, rows, array) { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, rows, layout, type, array); }, free() { gl.deleteTexture(tex); } };
}

/** A framebuffer over one or more textures. */
export function target(gl, ...textures) {
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  textures.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t.tex, 0));
  gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  const { w, h } = textures[0];
  return { fbo, w, h, tex: textures[0].tex, textures, bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h); }, free() { gl.deleteFramebuffer(fbo); textures.forEach(t => t.free()); } };
}

/** Two targets that take turns being read and written. */
export function pair(gl, make) {
  let a = make(), b = make();
  return { get read() { return a; }, get write() { return b; }, swap() { [a, b] = [b, a]; } };
}

export const QUAD = 'out vec2 uv;void main(){uv=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(uv*2.-1.,0,1);}';
export function quad(gl) { gl.bindVertexArray(gl.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }

/** A mesh from {pos, nor, col, idx} arrays; col is rgb plus a material number. */
export function mesh(gl, { pos, nor, col, idx }) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  [[pos, 3], [nor, 3], [col, 4]].forEach(([a, n], i) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(a), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 0, 0);
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { draw(n = 1) { gl.bindVertexArray(vao); if (n) gl.drawElementsInstanced(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0, n); } };
}
