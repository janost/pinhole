// Small WebGL2 helpers.

export function context(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl || !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  gl.getExtension('OES_texture_float_linear');
  return gl;
}

// Compiles a program. Uniforms are set by name: prog.set({ uTime: 1, uTint: [1, 0, 0] }).
export function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2DArray;\n' + src);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  let info = null;
  // Reading the link status blocks, so it waits until the program is first used.
  const uniforms = () => {
    if (info) return info;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const logs = gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join('\n');
      throw new Error(logs || gl.getProgramInfoLog(p));
    }
    info = {};
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
      const u = gl.getActiveUniform(p, i);
      info[u.name.replace('[0]', '')] = { loc: gl.getUniformLocation(p, u.name), type: u.type };
    }
    return info;
  };
  return {
    p,
    use() { uniforms(); gl.useProgram(p); return this; },
    set(values) {
      const u = uniforms();
      for (const k in values) {
        const e = u[k];
        if (!e) continue;
        const v = values[k];
        switch (e.type) {
          case gl.FLOAT: v.length === undefined ? gl.uniform1f(e.loc, v) : gl.uniform1fv(e.loc, v); break;
          case gl.FLOAT_VEC2: gl.uniform2fv(e.loc, v); break;
          case gl.FLOAT_VEC3: gl.uniform3fv(e.loc, v); break;
          case gl.FLOAT_VEC4: gl.uniform4fv(e.loc, v); break;
          default: v.length === undefined ? gl.uniform1i(e.loc, v) : gl.uniform1iv(e.loc, v);
        }
      }
      return this;
    },
  };
}

export const FULL = `
out vec2 uv;
void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; uv = p * .5 + .5; gl_Position = vec4(p, 0, 1); }`;

// A full-screen triangle. Attribute 0 has to be off in the bound vertex array, so it has an empty one of its own.
export function screen(gl) {
  const vao = gl.createVertexArray();
  return () => { gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3); };
}

export function target(gl, w, h, { format = gl.RGBA16F, filter = gl.LINEAR } = {}) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return {
    tex, w, h,
    bind() { gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); return this; },
    free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fb); },
  };
}

export function bindTextures(gl, list) {
  list.forEach(([type, tex], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(type, tex); });
}

export const NOISE = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.; a *= .5; } return s; }
`;
