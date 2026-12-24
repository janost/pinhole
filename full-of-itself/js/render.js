// Draws the windows. Every window is a piece of coloured paper with a title bar. The large ones are drawn from the front to the back, so that the graphics
// chip never paints anything that ends up covered. Shadows and soft edges are blended in underneath what is already there.

import { set } from './palette.js';

export const BAR = .105, ROUND = .05, BUTTON = { r: .027, x: [.075, .155, .235] };   // in units of half a desktop's height
export const LARGE = 14;                                                             // px: smaller windows are plain squares
const BIG = 10, SMALL = 8;                                                           // floats per window

const COMMON = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec2 uRes; uniform float uWide, uMix, uThr, uTime; uniform sampler2D uPal, uAtlas;
const float BAR = ${BAR}, ROUND = ${ROUND};
// New colours start in the large windows and run down into the small ones.
float dyed(float px) { return smoothstep(0., 1., uMix * 2.6 - 1.6 * clamp(log(uRes.y * 2. / px) / 6., 0., 1.)); }
vec3 paper(float c, float px) { return mix(texture(uPal, vec2(c, .125)).rgb, texture(uPal, vec2(c, .625)).rgb, dyed(px)); }
vec3 ink(float c, float px) { return mix(texture(uPal, vec2(c, .375)).rgb, texture(uPal, vec2(c, .875)).rgb, dyed(px)); }
vec4 clip(vec2 px, float z) { return vec4(px.x / uRes.x * 2. - 1., 1. - px.y / uRes.y * 2., z * 2. - 1., 1.); }
float grain(vec2 p) { return (fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))) - .5) / 160.; } // hides the steps in slow gradients
float box(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
`;

const CARD_V = COMMON + `
layout(location = 0) in vec4 m0; layout(location = 1) in vec4 m1; layout(location = 2) in vec2 m2; layout(location = 3) in vec4 at;
uniform float uHole, uFrame; uniform vec4 uLit[8]; // depth, slot, how bright
out vec2 vP; flat out float vLit; flat out vec2 vK; flat out vec4 vBox; flat out vec4 vHole; flat out vec2 vOff; flat out vec3 vC, vBase, vPen; flat out float vR;
void main() {
  // vP is in px along the window's own axes, measured from the middle of its desktop
  vec2 k = max(vec2(length(m0.xy), length(m0.zw)), 1e-6); mat2 M = mat2(m0.xy / k.x, m0.zw / k.y); float s = min(k.x, k.y);
  vK = k; vR = ROUND * s; vC = vec3(m1.z, m2); vBase = paper(m1.z, s * 2.); vPen = ink(m1.z, s * 2.);
  vBox = vec4(0., -BAR * .5 * k.y, uWide * k.x, (1. + BAR * .5) * k.y);
  float deep = log2(uRes.y / (2. * sqrt(k.x * k.y))); vLit = 0.; for (int n = 0; n < 8; n++) { float d = deep - uLit[n].x; if (uLit[n].y == m2.y) vLit += uLit[n].z * exp(-d * d * 5.); }
  float open = m2.y < 0. ? 0. : uHole, thick = .022 * s; vHole = vec4((uWide * k.x - thick) * open, (k.y - thick) * open, vR * .5, open);
  float drop = .035 * s; vOff = inverse(M) * vec2(drop * .35, drop);
  int loop = int(at.x); vec2 q = at.yz; vec2 mid = vBox.xy, h = vBox.zw; float cut = 0.;
  if (loop == 0) h += drop * 2.6 + 1.5; else if (loop == 1 || loop == 2) { h -= 1.; cut = vR; }
  else { mid = vec2(0); h = vHole.xy; cut = 0.; if (open <= 0.) h = vec2(0); else if (loop < 5) h += 1.; else h = max(h - drop * 2.6 - 1.5, 0.); }
  // two points for each corner, either side of the cut
  vP = mid + q * h - (at.w < .5 ? vec2(q.x * cut, 0.) : vec2(0., q.y * cut));
  bool solid = loop == 2 || loop == 3;
  gl_Position = clip(m1.xy + M * vP, solid ? m1.w : 1.);
}`;

const CARD_F = COMMON + `
in vec2 vP; flat in float vLit; flat in vec2 vK; flat in vec4 vBox; flat in vec4 vHole; flat in vec2 vOff; flat in vec3 vC, vBase, vPen; flat in float vR;
uniform float uHole, uFrame; uniform vec4 uHover; // slot, part, how much, press
out vec4 o;
float disc(vec2 p, vec2 at, float r, float px) { return clamp((r - length(p - at)) * px + .5, 0., 1.); }
void main() {
  float px = min(vK.x, vK.y), outer = box(vP - vBox.xy, vBox.zw, vR), hole = vHole.w > 0. ? box(vP, vHole.xy, vHole.z) : 1e5, fade = vC.y > 1.5 ? mix(1., uFrame, uHole) : 1.;
  float blur = .06 * px + .5, sh = 0.; vec3 dark = vBase * .12 * vec3(.8, .6, 1.2);
  if (outer > -1. || hole < 1.) { // the shadow, outside and in the hole
    sh = hole < 1. ? clamp((box(vP - vOff, vHole.xy, vHole.z) + blur) / (2. * blur), 0., 1.) * vHole.w : clamp(1. - (box(vP - vOff - vBox.xy, vBox.zw, vR) + blur) / (2. * blur), 0., 1.);
    sh = max(sh * sh * (3. - 2. * sh) * .5, .22 * exp(-max(hole < 0. ? -hole : outer, 0.) / (.012 * px + .6)));
    if (outer > .5 || hole < -.5) { o = vec4(dark * sh, sh) * fade; return; }
  }
  vec2 p = vP / vK; vec3 base = vBase, pen = vPen;
  bool mine = vC.z == uHover.x; float hov = mine ? uHover.z : 0.;
  vec3 col = base * (1.03 - .05 * p.y);
  float bar = clamp((-1. - p.y) * vK.y + .5, 0., 1.);
  col *= 1. - .22 * exp(-max(p.y + 1., 0.) * 26.) * (1. - bar);                       // the bar lies on the paper
  vec3 strip = mix(base, pen, .2 + .12 * hov * float(uHover.y == 1.)); col = mix(col, strip * (1.04 - .3 * (p.y + 1. + BAR) ), bar);
  if (px > 40. && bar > 0.) {
    float y = -1. - BAR * .5, near = smoothstep(40., 90., px);
    for (int j = 0; j < 3; j++) {
      vec2 q = p - vec2(-uWide + (j == 0 ? ${BUTTON.x[0]} : j == 1 ? ${BUTTON.x[1]} : ${BUTTON.x[2]}), y); float R = ${BUTTON.r}, on = hov * float(uHover.y == float(j + 2));
      float d = disc(q, vec2(0), R * (1. + .16 * on), px); vec2 u = j == 0 ? vec2(q.x + q.y, q.x - q.y) * .7071 : q; float t = .0042, l = R * .5, m;
      if (j == 1) m = abs(length(u) - R * .4) - t; else m = min(max(abs(u.x) - l, abs(u.y) - t), max(abs(u.y) - l, abs(u.x) - t));
      col = mix(col, mix(strip, pen, .82 + .18 * on), d * near); col = mix(col, strip, clamp(.5 - m * px, 0., 1.) * near * d);
    }
    vec2 uv = (p - vec2(0., y)) / vec2(BAR * 8., BAR) + .5; // the title, eight times as wide as it is high
    if (uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.) col = mix(col, pen, texture(uAtlas, vec2(uv.x, uv.y * .5)).a * near);
  }
  col += .10 * exp(-max(-outer - .5, 0.) * .9) * smoothstep(10., 60., px) * step(p.y, -.96);    // light catches the top edge
  col += (.10 + .22 * pen) * vLit * (1. - .55 * length(p) / uWide);
  if (mine && px > 14. && vP.y > 0.) { vec2 q = abs(vP - vBox.xy) - vBox.zw + vR * 1.1; float d = length(q) - vR * (.42 + .4 * hov * float(uHover.y == 5.)); col = mix(col, pen, clamp(.5 - d, 0., 1.) * hov); }
  float inside = clamp(.5 - outer, 0., 1.) * clamp(.5 + hole, 0., 1.);
  col += grain(gl_FragCoord.xy); o = vec4(col * inside + dark * sh * (1. - inside), inside + sh * (1. - inside)) * fade;
}`;

const MINI_V = COMMON + `
layout(location = 0) in vec4 m0; layout(location = 1) in vec4 m1; layout(location = 3) in vec4 at;
uniform float uBack, uSpan; uniform vec4 uLeaf, uLeafMore; // the ends of the stroke that stands for the drawing; its half width, and how much of it there is
out vec2 vP; flat out vec2 vH; flat out vec3 vC; flat out float vLeaf;
void main() {
  vec2 k = max(vec2(length(m0.xy), length(m0.zw)), 1e-6); mat2 M = mat2(m0.xy / k.x, m0.zw / k.y); float s = 2. * sqrt(k.x * k.y);
  vC = vec3(uLeafMore.y > .5 ? uBack + (m1.z - uBack) * uSpan : m1.z, smoothstep(uThr, uThr * 1.8, s) * uLeafMore.z, k.y); vLeaf = uLeafMore.y; vec2 px;
  if (vLeaf > .5) {
    vec2 a = mat2(m0) * uLeaf.xy, b = mat2(m0) * uLeaf.zw, u = b - a; float l = max(length(u), 1e-4); u /= l; vH = vec2(l * .5, max(uLeafMore.x * s * .5, .55));
    vP = at.yz * (vH + vec2(vH.y, 0.) + .7); px = (a + b) * .5 + u * vP.x + vec2(-u.y, u.x) * vP.y; vH = vec2(vH.x + vH.y, vH.y);
  } else { vH = vec2(uWide, 1. + BAR * .5) * k; vP = at.yz * (vH + .7); px = M * (vP - vec2(0., BAR * .5 * k.y)); }
  gl_Position = clip(m1.xy + px, m1.w);
}`;
const MINI_F = COMMON + `
in vec2 vP; flat in vec2 vH; flat in vec3 vC; flat in float vLeaf; out vec4 o;
void main() {
  vec3 col; float a = vC.y;
  float px = vC.z * 2.; if (vLeaf > .5) { col = ink(vC.x, px); a *= clamp(.5 - box(vP, vH, vH.y), 0., 1.); }
  else { vec2 e = clamp(vH + .5 - abs(vP), 0., 1.); a *= e.x * e.y; vec3 p = paper(vC.x, px); col = mix(p, mix(p, ink(vC.x, px), .2), step(vP.y, -vH.y + BAR * vC.z)) * (1. - .2 * (1. - clamp(vH.y - abs(vP.y), 0., 1.))); }
  o = vec4(col * a, a);
}`;

const INK_V = COMMON + `
layout(location = 0) in vec4 m0; layout(location = 1) in vec4 m1; layout(location = 2) in vec2 m2;
layout(location = 4) in vec4 seg; layout(location = 5) in vec4 how; layout(location = 6) in vec2 side; // ends; half widths, born, dies; corner
uniform float uLag, uLead, uBack, uSpan;
out vec3 vP; flat out vec3 vC; flat out vec3 vL;
void main() {
  float now = uTime - max(0., m2.x + uLead) * uLag; vec2 k = vec2(length(m0.xy), length(m0.zw)); float s = sqrt(k.x * k.y);
  float grow = clamp((now - how.z) * 30., 0., 1.); vec2 a = mat2(m0) * seg.xy, b = mat2(m0) * mix(seg.xy, seg.zw, grow), u = b - a; float l = length(u); u = l > 1e-4 ? u / l : vec2(1, 0);
  vec2 w = max(how.xy * s, .5); float W = max(w.x, w.y) + .7;
  bool gone = now < how.z || now > how.w; vec2 q = vec2(side.x < 0. ? -W : l + W, side.y * W);
  vP = vec3(q, l); vL = vec3(l, w); vC = ink(uBack + (m1.z - uBack) * uSpan, s * 2.);
  gl_Position = gone ? vec4(2, 2, 2, 1) : clip(m1.xy + a + u * q.x + vec2(-u.y, u.x) * q.y, m1.w - 1e-6);
}`;
const INK_F = COMMON + `
in vec3 vP; flat in vec3 vC; flat in vec3 vL; out vec4 o;
void main() { float x = clamp(vP.x, 0., vL.x), d = length(vP.xy - vec2(x, 0.)) - mix(vL.y, vL.z, x / max(vL.x, 1e-3)), a = clamp(.5 - d, 0., 1.); o = vec4(vC.xyz * a, a); }`;

const HAND_V = COMMON + `
layout(location = 0) in vec4 m0; layout(location = 1) in vec4 m1; layout(location = 2) in vec2 m2; layout(location = 3) in vec4 at;
uniform vec3 uHand[96]; uniform float uHandSize; uniform vec2 uAway; // where the real pointer is
out vec2 vUV; out float vA;
void main() {
  vec3 h = uHand[int(min(m2.x, 95.))]; vec2 p = h.xy + ((at.yz * .5 + .5) - .055) * uHandSize; vUV = vec2(at.y * .0625 + .0625, at.z * .25 + .75);
  vA = h.z * smoothstep(${LARGE}., ${LARGE * 2}., length(m0.zw) * 2.); vec2 tip = mat2(m0) * h.xy + m1.xy; vA *= smoothstep(4., 12., distance(tip, uAway)); gl_Position = clip(mat2(m0) * p + m1.xy, m1.w);
}`;
const HAND_F = COMMON + `
in vec2 vUV; in float vA; out vec4 o; void main() { o = texture(uAtlas, vUV) * vA; }`;

const FILL_V = COMMON + `void main() { vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(p, 1., 1.); }`;
const FILL_F = COMMON + `uniform float uBack; out vec4 o; void main() { o = vec4(paper(uBack, 1e5) * (1.03 - .05 * (gl_FragCoord.y / uRes.y * -2. + 1.)) + grain(gl_FragCoord.xy), 1.); }`;

export class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: true, powerPreference: 'high-performance' }); if (!gl) throw Error('no webgl2');
    this.canvas = canvas;
    const names = { card: [CARD_V, CARD_F], mini: [MINI_V, MINI_F], ink: [INK_V, INK_F], hand: [HAND_V, HAND_F], fill: [FILL_V, FILL_F] };
    this.p = Object.fromEntries(Object.entries(names).map(([k, src]) => {
      const program = gl.createProgram(); src.forEach((s, n) => { const sh = gl.createShader(n ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(program, sh); }); gl.linkProgram(program);
      return [k, { program, u: null }];
    }));
    const buffer = (type, data, use) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, data, use); return b; };
    // six loops of eight points: outer edge of the shadow, inside of the edge (twice), rim of the hole (twice), inner edge of the shadow in the hole
    const loops = []; for (let l = 0; l < 6; l++) for (const [x, y, s] of [[-1, -1, 1], [-1, -1, 0], [1, -1, 0], [1, -1, 1], [1, 1, 1], [1, 1, 0], [-1, 1, 0], [-1, 1, 1]]) loops.push(l, x, y, s);
    const tri = []; for (const [p, q] of [[0, 1], [2, 3], [4, 5]]) for (let n = 0; n < 8; n++) { const m = (n + 1) % 8; tri.push(p * 8 + n, p * 8 + m, q * 8 + n, p * 8 + m, q * 8 + m, q * 8 + n); }
    this.loops = buffer(gl.ARRAY_BUFFER, new Float32Array(loops), gl.STATIC_DRAW);
    this.square = buffer(gl.ARRAY_BUFFER, new Float32Array([0, -1, -1, 0, 0, 1, -1, 0, 0, -1, 1, 0, 0, 1, 1, 0]), gl.STATIC_DRAW);
    this.tri = new Uint16Array(tri); this.lists = new Map();
    this.vao = { card: this.windows(BIG, () => { gl.bindBuffer(gl.ARRAY_BUFFER, this.loops); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0); buffer(gl.ELEMENT_ARRAY_BUFFER, this.tri, gl.STATIC_DRAW); }), none: gl.createVertexArray() };
    const sq = () => { gl.bindBuffer(gl.ARRAY_BUFFER, this.square); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 0, 0); };
    this.vao.mini = this.windows(SMALL, sq); this.vao.hand = this.windows(BIG, sq);
    this.inks = [0, 1, 2].map(() => { const mesh = gl.createBuffer(); return { mesh, count: 0, vao: this.windows(BIG, () => { gl.bindBuffer(gl.ARRAY_BUFFER, mesh); for (const [n, size, off] of [[4, 4, 0], [5, 4, 16], [6, 2, 32]]) { gl.enableVertexAttribArray(n); gl.vertexAttribPointer(n, size, gl.FLOAT, false, 40, off); } }) }; });
    this.corners = buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(Array.from({ length: 9000 * 6 }, (_, n) => Math.floor(n / 6) * 4 + [0, 1, 2, 2, 1, 3][n % 6])), gl.STATIC_DRAW);
    for (const i of this.inks) { gl.bindVertexArray(i.vao.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.corners); }
    gl.bindVertexArray(null);
    this.pal = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.pal); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 256, 4);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }

  /** A vertex array that takes one window per instance from a stream of its own. */
  windows(floats, more) {
    const gl = this.gl, vao = gl.createVertexArray(), stream = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, stream);
    for (const [n, size, off] of floats === BIG ? [[0, 4, 0], [1, 4, 16], [2, 2, 32]] : [[0, 4, 0], [1, 4, 16]]) { gl.enableVertexAttribArray(n); gl.vertexAttribPointer(n, size, gl.FLOAT, false, floats * 4, off); gl.vertexAttribDivisor(n, 1); }
    more(); return { vao, stream, floats };
  }

  /** Whether the programs are ready, without waiting for them. */
  ready() {
    const gl = this.gl, ext = gl.getExtension('KHR_parallel_shader_compile'), all = Object.values(this.p);
    if (ext && !all.every(p => gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR))) return false;
    for (const [name, p] of Object.entries(this.p)) if (!p.u) {
      if (!gl.getProgramParameter(p.program, gl.LINK_STATUS)) throw Error(name + ': ' + gl.getAttachedShaders(p.program).map(s => gl.getShaderInfoLog(s)).join('') + gl.getProgramInfoLog(p.program));
      p.u = {}; for (let n = 0; n < gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS); n++) { const i = gl.getActiveUniform(p.program, n), k = i.name.replace('[0]', ''); p.u[k] = gl.getUniformLocation(p.program, i.name); }
      gl.useProgram(p.program); gl.uniform1i(p.u.uPal, 0); gl.uniform1i(p.u.uAtlas, 1);
    }
    return true;
  }

  colours(slot, name) { const gl = this.gl; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.pal); set(name).forEach((row, n) => gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, slot * 2 + n, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(row.buffer))); }

  atlas(image) {
    const gl = this.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.activeTexture(gl.TEXTURE0);
  }

  /** The drawing on the desktop, as one mesh for each of three sizes. */
  drawing(level, data) { const gl = this.gl, i = this.inks[level]; i.count = data.length / 10; gl.bindBuffer(gl.ARRAY_BUFFER, i.mesh); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); }

  use(name, f) {
    const gl = this.gl, p = this.p[name], u = p.u; gl.useProgram(p.program); gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height);
    if (u.uWide) gl.uniform1f(u.uWide, f.wide); if (u.uMix) gl.uniform1f(u.uMix, f.mix); if (u.uTime) gl.uniform1f(u.uTime, f.time); if (u.uThr) gl.uniform1f(u.uThr, f.thr); if (u.uBack) gl.uniform1f(u.uBack, f.back); if (u.uSpan) gl.uniform1f(u.uSpan, f.span); return u;
  }
  fill(list, data) { const gl = this.gl; gl.bindVertexArray(list.vao); gl.bindBuffer(gl.ARRAY_BUFFER, list.stream); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW); return data.length / list.floats; }

  frame(f) {
    const gl = this.gl; gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.disable(gl.CULL_FACE);
    // front to back: what is already there stays on top
    gl.blendFunc(gl.ONE_MINUS_DST_ALPHA, gl.ONE); let u, n;
    if (f.big.length) { u = this.use('card', f); gl.uniform1f(u.uHole, f.hole); gl.uniform1f(u.uFrame, f.frame); gl.uniform4fv(u.uHover, f.hover); gl.uniform4fv(u.uLit, f.lit); n = this.fill(this.vao.card, f.big); gl.drawElementsInstanced(gl.TRIANGLES, this.tri.length, gl.UNSIGNED_SHORT, 0, n); }
    this.use('fill', f); gl.bindVertexArray(this.vao.none); gl.drawArrays(gl.TRIANGLES, 0, 3);
    // the rest goes on top, wherever nothing nearer is in the way
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    this.inks.forEach((i, k) => { if (!i.count || !f.inked[k].length) return; const u = this.use('ink', f); gl.uniform1f(u.uLag, f.lag); gl.uniform1f(u.uLead, f.lead); const n = this.fill(i.vao, f.inked[k]); gl.drawElementsInstanced(gl.TRIANGLES, i.count / 4 * 6, gl.UNSIGNED_SHORT, 0, n); });
    if (f.small.length) { u = this.use('mini', f); gl.uniform4fv(u.uLeaf, f.leaf); n = this.fill(this.vao.mini, f.small); for (const [leaf, much] of [[0, 1 - f.leafy], [1, f.leafy]]) if (much > .01) { gl.uniform4f(u.uLeafMore, f.leafWidth, leaf, much, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); } }
    if (f.hands.length) { u = this.use('hand', f); gl.uniform3fv(u.uHand, f.hand); gl.uniform1f(u.uHandSize, f.handSize); gl.uniform2fv(u.uAway, f.away); n = this.fill(this.vao.hand, f.hands); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); }
    gl.bindVertexArray(null);
  }
}
