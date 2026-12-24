import { QUAD, BAKE, SCENE, LAYERS, POINTS, STROKES } from './shaders.js';

const SIZE = 256;

/** Everything that talks to the graphics card. */
export class Painter {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: false });
    if (!gl || !gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) throw Error('no webgl2');
    this.par = gl.getExtension('KHR_parallel_shader_compile');
    this.bake = this.program(BAKE); this.scene = this.program(SCENE);
    gl.bindVertexArray(gl.createVertexArray());
    this.width = POINTS + 2 * STROKES + 2; this.rows = new Float32Array(this.width * LAYERS * 4);
    this.body = this.tex(gl.TEXTURE_2D, () => gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, this.width, LAYERS));
    this.bend = this.tex(gl.TEXTURE_2D, () => gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 1024, 2));
    this.who = this.tex(gl.TEXTURE_2D, () => gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32I, 1024, 8));
    this.bodies = this.tex(gl.TEXTURE_2D_ARRAY, () => gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA16F, SIZE, SIZE, LAYERS), gl.LINEAR);
    this.fb = gl.createFramebuffer();
  }
  tex(kind, make, filter = this.gl.NEAREST) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(kind, t); make();
    for (const [a, b] of [['MIN_FILTER', filter], ['MAG_FILTER', filter], ['WRAP_S', gl.CLAMP_TO_EDGE], ['WRAP_T', gl.CLAMP_TO_EDGE]]) gl.texParameteri(kind, gl['TEXTURE_' + a], b);
    return t;
  }
  program(fs) {
    const gl = this.gl, p = gl.createProgram(), S = [[gl.VERTEX_SHADER, QUAD], [gl.FRAGMENT_SHADER, fs]].map(([k, src]) => { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; });
    gl.linkProgram(p); return { p, S, u: null };
  }
  /** True once both programs are compiled; does not wait for them. */
  ready() {
    const gl = this.gl;
    for (const q of [this.bake, this.scene]) {
      if (q.u) continue;
      if (this.par && !gl.getProgramParameter(q.p, this.par.COMPLETION_STATUS_KHR)) return false;
      if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(q.p) + q.S.map(s => gl.getShaderInfoLog(s)).join('\n'));
      q.u = {}; for (let i = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS); i--;) { const n = gl.getActiveUniform(q.p, i).name; q.u[n.replace('[0]', '')] = gl.getUniformLocation(q.p, n); }
    }
    return true;
  }
  setPeople({ flip, ink }) {
    const d = new Int32Array(1024 * 8); d.set(flip); d.set(ink, 1024 * 4); const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.who); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, 8, gl.RED_INTEGER, gl.INT, d);
  }
  setBend(table) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.bend); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, 2, gl.RGBA, gl.FLOAT, table); }
  /** Draws the creatures of layers 0..n-1 from this.rows, each in its own box. fresh(i) tells whether layer i has
   *  to be drawn again. ring is the place of layer 0 in the stack, so that layers can be dropped without moving the rest. */
  draw(n, strokes, boxes, fresh, ring, u, w, h) {
    const gl = this.gl; gl.disable(gl.BLEND);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.body); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.width, n, gl.RGBA, gl.FLOAT, this.rows);
    gl.useProgram(this.bake.p); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, SIZE, SIZE);
    gl.uniform1i(this.bake.u.body, 1); gl.uniform1f(this.bake.u.size, SIZE);
    for (let i = 0; i < n; i++) if (fresh(i)) { gl.uniform4fv(this.bake.u.box, boxes[i]); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.bodies, 0, (i + ring) % LAYERS); gl.uniform1i(this.bake.u.row, i); gl.uniform1i(this.bake.u.strokes, strokes[i]); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.useProgram(this.scene.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.bodies); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.bend); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.who);
    const U = this.scene.u, f = (n, k, ...v) => U[n] !== undefined && gl['uniform' + k](U[n], ...v);
    f('bodies', '1i', 0); f('body', '1i', 1); f('bend', '1i', 2); f('who', '1i', 3); f('ring', '1i', ring); f('boxes', '4fv', boxes.flat());
    for (const v of u) f(...v);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE0);
  }
}
