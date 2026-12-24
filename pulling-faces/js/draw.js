// Draws heads. Every head is the same mesh; the vertex shader puts two portraits on it at once, turns both to the same direction, adds the expression and the
// rubber, and the fragment shader melts one painting into the other. Pictures come in two sizes: all the small ones at once, and big ones as they arrive.
import { POINTS, SIDE, DOWN, EYES, SHAPES } from './mesh.js';

export const FIELDS = 9, MAX = 480, SLOTS = 8; // vec4s per head, heads on the screen, heads with rubber
const VERTEX = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
layout(location=0) in vec4 aPoint; // number in the mesh, part, and for the mouth u, v
layout(location=1) in vec2 aTurn; // how much it turns with the head, and which side of the face it is on
layout(location=2) in vec4 aX0; layout(location=3) in vec4 aX1; layout(location=4) in vec4 aX2; layout(location=5) in vec4 aY0; layout(location=6) in vec4 aY1; layout(location=7) in vec4 aY2; layout(location=8) in vec4 aZ0; layout(location=9) in vec4 aZ1; layout(location=10) in vec4 aZ2; // what the parts of an expression do to it
uniform sampler2D uHeads, uNow, uRubber; uniform vec2 uSize; uniform int uFirst;
out vec2 vA, vB, vMouth, vAt; out vec3 vPos; flat out int vPart, vPicA, vPicB; flat out vec4 vIrisA, vIrisB, vShift, vWindow, vLook; flat out vec4 vTeeth, vAxes; flat out vec3 vSkin; out vec2 vQ; flat out float vOpen, vT; out float vFold;
vec4 now(int n) { return texelFetch(uNow, ivec2(n, uFirst + gl_InstanceID), 0); }
vec3 at(int h, int id) { return texelFetch(uHeads, ivec2(id, h * 2), 0).xyz; }
vec4 painted(int h) { return texelFetch(uHeads, ivec2(${POINTS}, h * 2), 0); } // how the head was turned when it was painted
vec4 after(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
vec3 spin(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec2 uv(vec2 p) { return vec2(.5 + p.x / ${SIDE}., .5 - (p.y + ${DOWN}.) / ${SIDE}.); }
void iris(int h, int e, vec2 want, out vec4 where, out vec2 shift) {
  vec2 c0 = at(h, e == 1 ? ${EYES[0].corners[0]} : ${EYES[1].corners[1]}).xy, c1 = at(h, e == 1 ? ${EYES[0].corners[1]} : ${EYES[1].corners[0]}).xy; int i = e == 1 ? 468 : 473;
  vec2 c = at(h, i).xy, x = (c1 - c0) / 2.; float w = length(x), r = (distance(at(h, i + 1).xy, at(h, i + 3).xy) + distance(at(h, i + 2).xy, at(h, i + 4).xy)) / 4.; x /= max(w, .01);
  float is = dot(c - (c0 + c1) / 2., x) / w; vec2 s = x * (want.x - is) * w + vec2(-x.y, x.x) * want.y * w; float l = length(s); s *= min(1., r * 1.05 / max(l, 1e-4));
  where = vec4(uv(c), r / ${SIDE}., w / ${SIDE}.); shift = vec2(s.x, -s.y) / ${SIDE}.;
}
void main() {
  vec4 n0 = now(0), n1 = now(1), R = now(2), g = now(4), w0 = now(5), w1 = now(6), w2 = now(7); int A = int(n0.x) % 2048, B = int(n0.x) / 2048, slot = int(n0.z), id = int(aPoint.x); float T = n0.y, shut = aTurn.y < 0. ? w0.x : w0.y;
  vec4 dA = after(R, painted(A) * vec4(-1, -1, -1, 1)), dB = dA;
  float edge = id >= ${POINTS - 36} ? mix(.18, 1., now(8).w) : 1.; // the outermost ring only has to fill the window, not the whole screen
  vec3 a = at(A, id) * edge, b = a, pa = a, pb; vA = vB = uv(a.xy); pa += texelFetch(uHeads, ivec2(id, A * 2 + 1), 0).xyz * shut; pa += (spin(dA, pa) - pa) * aTurn.x; pb = pa;
  if (T > 0.) { dB = after(R, painted(B) * vec4(-1, -1, -1, 1)); b = at(B, id) * edge; vB = uv(b.xy); pb = b + texelFetch(uHeads, ivec2(id, B * 2 + 1), 0).xyz * shut; pb += (spin(dB, pb) - pb) * aTurn.x; }
  vec3 q = mix(pa, pb, T) + spin(R, vec3(dot(aX0, w0) + dot(aX1, w1) + dot(aX2, w2), dot(aY0, w0) + dot(aY1, w1) + dot(aY2, w2), dot(aZ0, w0) + dot(aZ1, w1) + dot(aZ2, w2)));
  vFold = 0.; if (slot >= 0) { vec4 r = texelFetch(uRubber, ivec2(id, slot), 0); q += r.xyz; vFold = r.w; }
  vPart = int(aPoint.y); vPicA = A; vPicB = B; vT = T; vWindow = now(3); vLook = now(8); vMouth = aPoint.zw; vOpen = n1.w; vPos = mix(a, b, .5); vQ = q.xy; vIrisA = vIrisB = vShift = vTeeth = vAxes = vec4(0); vSkin = vec3(1);
  if (vPart == 1 || vPart == 2) { vec2 want = vPart == 1 ? g.xy : g.zw; iris(A, vPart, want, vIrisA, vShift.xy); iris(B, vPart, want, vIrisB, vShift.zw); }
  if (vPart == 3) { // teeth stay with the skull and the jaw, not with the lips
    vTeeth = vec4(mix(spin(dA, (at(A, 13) + at(A, 14)) / 2.), spin(dB, (at(B, 13) + at(B, 14)) / 2.), T).xy, n0.w, 0); vAxes = vec4(spin(R, vec3(1, 0, 0)).xy, spin(R, vec3(0, 1, 0)).xy); vSkin = mix(texelFetch(uHeads, ivec2(${POINTS + 1}, A * 2), 0).xyz, texelFetch(uHeads, ivec2(${POINTS + 1}, B * 2), 0).xyz, T);
  }
  vec2 s = n1.xy + vec2(q.x, -q.y) * n1.z; vAt = s; gl_Position = vec4(s / uSize * 2. - 1., clamp(-q.z / 60., -.99, .99), 1); gl_Position.y = -gl_Position.y;
}`;
const FRAGMENT = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
in vec2 vA, vB, vMouth, vAt; in vec3 vPos; flat in int vPart, vPicA, vPicB; flat in vec4 vIrisA, vIrisB, vShift, vWindow, vLook; flat in vec4 vTeeth, vAxes; flat in vec3 vSkin; in vec2 vQ; flat in float vOpen, vT; in float vFold;
uniform sampler2DArray uSmall; uniform sampler2D uBigA, uBigB, uNoise; uniform bool uBig; uniform float uScale; out vec4 color;
vec3 paint(sampler2D big, vec2 p, int n, float have, vec2 dx, vec2 dy) {
  vec2 q = 1. - abs(1. - mod(p, 2.)), o = abs(p - .5); float out_ = smoothstep(.45, .74, max(o.x, o.y)); // past the edge it goes on as its own reflection, out of focus
  if (!uBig || have <= 0.) return textureGrad(uSmall, vec3(q, n), dx + out_ * .13, dy + out_ * .13).rgb;
  vec3 c = textureGrad(big, q, dx + out_ * .13, dy + out_ * .13).rgb; return have < 1. ? mix(textureGrad(uSmall, vec3(q, n), dx, dy).rgb, c, have) : c;
}
vec2 look(vec2 p, vec4 iris, vec2 shift) { float d = distance(p, iris.xy + shift) / iris.z; return p - shift * (1. - smoothstep(1.08, 2.7, d)); }
float tooth(float s, float low, out float shade) { // one row of teeth: how far this point is above the edge of the row
  float a = abs(s), c = .43, w = .43; if (a > .86) { c = 1.19; w = .33; } if (a > 1.52) { c = 1.90; w = .38; } if (a > 2.28) { c = 2.62; w = .34; } float d = abs(a - c) / w; shade = mix(1., .5, smoothstep(.8, 1., d)) * (1. - .16 * a); return low + .13 * d * d * d * d + (c > 1. && c < 1.5 ? .07 : 0.);
}
vec3 mouth(vec3 c) {
  vec2 p = vQ - vTeeth.xy; float det = vAxes.x * vAxes.w - vAxes.y * vAxes.z; p = vec2(p.x * vAxes.w - p.y * vAxes.z, vAxes.x * p.y - vAxes.y * p.x) / (abs(det) < .2 ? .2 : det); // cm on the front of the teeth
  float gap = vOpen * sqrt(max(0., 1. - vMouth.x * vMouth.x * .9)), up = vMouth.y * gap, down = gap - up, x = clamp(p.x / 2.9, -.98, .98), s = asin(x) * 2.9, jaw = min(0., vTeeth.z), shade;
  float light = dot(vSkin, vec3(.3, .59, .11)); vec3 ivory = mix(vec3(.94, .88, .74) * light * 1.5, vSkin * 1.32, .5), deep = vec3(.085, .028, .02) + .06 * vSkin;
  vec3 col = deep * (.6 + .5 * smoothstep(0., -1.6, p.y));
  float hump = length(vec2(p.x / 1.75, (p.y - jaw + .15) / max(.25, -jaw * .5))); vec3 flesh = vec3(.62, .25, .2) * (.35 + .9 * light) * (1.05 - .55 * hump) * mix(.75, 1., smoothstep(0., .12, abs(p.x))); col = mix(col, flesh, smoothstep(1., .8, hump) * smoothstep(.35, 1.1, -jaw));
  float e = tooth(s * 1.18, 0., shade); float lowTeeth = smoothstep(.03, -.03, p.y - (jaw + .14 - e)); col = mix(col, ivory * shade * .55, lowTeeth * smoothstep(2.4, 1.6, abs(p.x)) * smoothstep(.2, .6, -jaw));
  e = tooth(s, -.27 + .035 * p.x * p.x, shade); float teeth = smoothstep(-.03, .03, p.y - e), gum = smoothstep(.62, .78, p.y + .1 * sin(s * 7.5)); vec3 t = ivory * shade * (.72 + .32 * smoothstep(.5, -.2, p.y)); t = mix(t, vec3(.6, .3, .26) * (.3 + light), gum); col = mix(col, t, teeth * smoothstep(2.75, 2.2, abs(p.x)));
  col *= .45 + .55 * smoothstep(0., .3, up); col *= .75 + .25 * smoothstep(0., .22, down); col *= .9 + .2 * texture(uNoise, vA * 6.).g;
  return mix(c, col, smoothstep(.0, .09, min(up, down)) * smoothstep(.02, .2, gap));
}
void main() {
  if (vAt.x < vWindow.x || vAt.y < vWindow.y || vAt.x > vWindow.z || vAt.y > vWindow.w) discard;
  vec2 a = vA, b = vB, ax = dFdx(vA), ay = dFdy(vA), bx = dFdx(vB), by = dFdy(vB);
  if (vPart == 1 || vPart == 2) { a = look(a, vIrisA, vShift.xy); b = look(b, vIrisB, vShift.zw); }
  // One painting goes over the other in brush strokes, the middle of the face first.
  float t = vT, m = t;
  if (t > 0. && t < 1.) { float n = mix(texture(uNoise, vPos.xy / 34.).r, min(1., length(vPos.xy) / 26.), .42); m = smoothstep(n - .07, n + .07, t * 1.14 - .07); }
  vec3 c = m >= 1. ? paint(uBigB, b, vPicB, vLook.z, bx, by) : m <= 0. ? paint(uBigA, a, vPicA, vLook.y, ax, ay) : mix(paint(uBigA, a, vPicA, vLook.y, ax, ay), paint(uBigB, b, vPicB, vLook.z, bx, by), m);
  if (vPart == 3 && vOpen > .02) c = mouth(c);
  c *= 1. + clamp(vFold, -.5, .45) * (vPart == 3 ? .3 : 1.); // light and shade on skin that is pulled out of shape
  vec2 e = vAt - (vWindow.xy + vWindow.zw) * .5; float far = length(e / uScale / vec2(1.25, 1)); c *= mix(1., .22, smoothstep(14., 42., far) * vLook.w);
  color = vec4(c * vLook.x, 1);
}`;

export function start(canvas, mesh) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'low-power', preserveDrawingBuffer: false }); if (!gl) return null;
  const program = (vs, fs) => { const p = gl.createProgram(); for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); p[type] = s; } gl.linkProgram(p); return p; };
  const p = program(VERTEX, FRAGMENT), parallel = gl.getExtension('KHR_parallel_shader_compile'), at = {}; let ok = false;
  const ready = () => {
    if (ok) return true; if (parallel && !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) + gl.getShaderInfoLog(p[gl.VERTEX_SHADER]) + gl.getShaderInfoLog(p[gl.FRAGMENT_SHADER]));
    gl.useProgram(p); for (const n of ['uScale', 'uSize', 'uFirst', 'uBig']) at[n] = gl.getUniformLocation(p, n);
    ['uHeads', '', '', 'uNow', 'uRubber', 'uSmall', 'uBigA', 'uBigB', 'uNoise'].forEach((n, i) => n && gl.uniform1i(gl.getUniformLocation(p, n), i)); return ok = true;
  };
  const table = (unit, w, h, format, type, internal, data) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data); return t; };
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  const now = new Float32Array(FIELDS * 4 * MAX), nowT = table(3, FIELDS, MAX, gl.RGBA, gl.FLOAT, gl.RGBA32F, now), rubber = new Float32Array(POINTS * 4 * SLOTS), rubberT = table(4, POINTS, SLOTS, gl.RGBA, gl.FLOAT, gl.RGBA32F, rubber);
  { // Brush strokes, laid over each other. The grey of a stroke says when it is its turn, so one painting covers the other stroke by stroke. Green is plain noise.
    const N = 512, c = new OffscreenCanvas(N, N), g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#808080'; g.fillRect(0, 0, N, N); g.lineCap = 'round';
    for (let n = 0; n < 1500; n++) {
      const x = Math.random() * N, y = Math.random() * N, a = 1.15 + .9 * Math.sin(x / N * 2 * Math.PI) * Math.cos(y / N * 2 * Math.PI) + (Math.random() - .5) * .9, l = 26 + Math.random() * 40, w = 7 + Math.random() * 9, v = Math.random() * 255 | 0, bend = (Math.random() - .5) * 18, ends = Array.from({ length: 9 }, () => Math.random() * 9);
      g.strokeStyle = `rgb(${v} ${v} ${v})`; g.lineWidth = w / 3.4;
      for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { if (x + ox < -60 || x + ox > N + 60 || y + oy < -60 || y + oy > N + 60) continue; g.setTransform(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), x + ox, y + oy); for (let k = 0; k < 9; k++) { const o = (k / 8 - .5) * w; g.beginPath(); g.moveTo(-l / 2 + ends[k], o); g.quadraticCurveTo(0, o + bend, l / 2 - ends[8 - k], o); g.stroke(); } }
    }
    const d = g.getImageData(0, 0, N, N).data; for (let i = 0; i < N * N; i++) d[i * 4 + 1] = Math.random() * 255;
    table(8, N, N, gl.RGBA, gl.UNSIGNED_BYTE, gl.RGBA8, new Uint8Array(d.buffer)); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.REPEAT);
  }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); { const n = mesh.point.length, d = new Float32Array(n * 4); for (let i = 0; i < n; i++) d.set([mesh.point[i], mesh.part[i], mesh.u[i * 2], mesh.u[i * 2 + 1]], i * 4); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    const K = 38, m = new Float32Array(n * K); for (let i = 0; i < n; i++) { const id = mesh.point[i]; m[i * K] = mesh.turn[id]; m[i * K + 1] = id < 468 ? mesh.V[id * 3] : 0; for (let c = 0; c < 3; c++) for (let k = 0; k < SHAPES.length; k++) m[i * K + 2 + c * 12 + k] = mesh.moves[(k * POINTS + id) * 4 + c]; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, m, gl.STATIC_DRAW); for (let k = 0; k < 10; k++) { gl.enableVertexAttribArray(k + 1); gl.vertexAttribPointer(k + 1, k ? 4 : 2, gl.FLOAT, false, K * 4, k ? (2 + (k - 1) * 4) * 4 : 0); } gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); const all = new Uint16Array(mesh.index.length + mesh.few.length); all.set(mesh.index); all.set(mesh.few, mesh.index.length); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, all, gl.STATIC_DRAW); }
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clearColor(.035, .03, .028, 1);
  const smooth = (target, mips) => { gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
  const small = gl.createTexture(), blank = gl.createTexture(); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, blank); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); smooth(gl.TEXTURE_2D);

  return {
    gl, now, rubber, ready,
    heads(data, n) { table(0, POINTS + 2, n * 2, gl.RGBA, gl.FLOAT, gl.RGBA32F, data); },
    room(size, n) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D_ARRAY, small); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(size)) + 1, gl.RGBA8, size, size, n); smooth(gl.TEXTURE_2D_ARRAY, true); },
    sheet(image, first, count, size) { // one sheet of small pictures, 16 to a row, as a list of jobs that are each short enough for one frame. Every size of it is drawn here, which is quicker than asking for mipmaps of the lot.
      const jobs = []; for (let level = 0; size >> level; level++) {
        const s = size >> level, rows = level ? 16 : 4; for (let q = 0; q < count; q += rows * 16) jobs.push(() => {
          const c = new OffscreenCanvas(s, s * 16 * rows), g = c.getContext('2d', { willReadFrequently: true }), k = Math.min(rows * 16, count - q); g.imageSmoothingQuality = 'high';
          for (let i = 0; i < k; i++) g.drawImage(image, (i % 16) * size, ((q + i) >> 4) * size, size, size, 0, i * s, s, s);
          gl.activeTexture(gl.TEXTURE5); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, level, 0, 0, first + q, s, s, k, gl.RGBA, gl.UNSIGNED_BYTE, g.getImageData(0, 0, s, s * k).data);
        }); } return jobs;
    },
    picture(image, old) { const t = old || gl.createTexture(), s = image.width; gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, t); if (!old) { gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(s)) + 1, gl.RGBA8, s, s); smooth(gl.TEXTURE_2D, true); } gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D); return t; },
    frame(big, count, slots, scale) { // big: [[texture A, texture B], ...] for the first heads; the rest have small pictures only
      gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.useProgram(p); gl.bindVertexArray(vao);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, nowT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, FIELDS, count, gl.RGBA, gl.FLOAT, now);
      if (slots) { gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, rubberT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, POINTS, slots, gl.RGBA, gl.FLOAT, rubber); }
      gl.uniform1f(at.uScale, scale); gl.uniform2f(at.uSize, canvas.width, canvas.height); gl.uniform1i(at.uBig, 1); const n = mesh.index.length;
      big.forEach(([a, b], i) => { gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, a || blank); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, b || blank); gl.uniform1i(at.uFirst, i); gl.drawElementsInstanced(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, 0, 1); });
      if (count > big.length) { gl.uniform1i(at.uBig, 0); gl.uniform1i(at.uFirst, big.length); gl.drawElementsInstanced(gl.TRIANGLES, mesh.few.length, gl.UNSIGNED_SHORT, n * 2, count - big.length); }
    },
  };
}
