// The strings. Where each one runs is fixed; the only thing that is worked out, several times in every frame, is how brightly each one is lit, so that
// all of them together add up to the picture they are given. That is a least squares problem with no negative light in it, and the solver takes small
// steps: add up the strings, look what is missing, and give every string more or less light by what is missing along it.
import { program, quad, target } from './gl.js';

const TW = 128, LIVE = 2600, SEG = 40; // width of the table of lights; most strings that can be off their line at once; pieces per bent string
const LEAST = .02; // light below this is left out: it would only be haze
export const POWER = 1.45; // the curve between how much string there is and how bright it looks

const LOW_V = `layout(location=0) in vec4 ab; uniform sampler2D uW, uV; uniform vec2 uSize; uniform float uPush; out vec3 vC;
void main() { ivec2 t = ivec2(gl_InstanceID % ${TW}, gl_InstanceID / ${TW}); vec3 w = texelFetch(uW, t, 0).rgb; w = max(w + uPush * (w - texelFetch(uV, t, 0).rgb), 0.); vec2 d = abs(ab.zw - ab.xy) * uSize; vC = w * length(d) / max(d.x, d.y);
  gl_Position = max(w.r, max(w.g, w.b)) < 1e-5 ? vec4(9, 9, 9, 1) : vec4(((gl_VertexID == 0 ? ab.xy : ab.zw) * 2. - 1.) * vec2(1, -1), 0, 1); }`;
const LOW_F = `in vec3 vC; out vec4 o; void main() { o = vec4(vC, 1); }`;
const REST_F = `uniform sampler2D uT, uL; uniform float uCrisp; in vec2 vUv; out vec4 o; void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 t = texelFetch(uT, p, 0); t.rgb += uCrisp * (t.rgb - textureLod(uT, vUv, 3.).rgb); vec3 b = pow(-log(1. - clamp(t.rgb, 0., .965)), vec3(${(1 / POWER).toFixed(5)})); o = vec4((b - texelFetch(uL, p, 0).rgb) * t.a, 1); }`;
const STEP_F = `uniform sampler2D uW, uV, uE, uR; uniform highp sampler2D uAlive; uniform float uRate, uMax, uPush; uniform int uN; out vec4 o;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); if (p.y * ${TW} + p.x >= uN) { o = vec4(0); return; } vec4 ab = texelFetch(uE, p, 0); ab.yw = 1. - ab.yw; vec3 s = vec3(0);
  for (int i = 0; i < 112; i++) s += textureLod(uR, mix(ab.xy, ab.zw, (float(i) + .5) / 112.), 0.).rgb;
  float a = texelFetch(uAlive, p, 0).r; vec3 w = texelFetch(uW, p, 0).rgb; w = max(w + uPush * (w - texelFetch(uV, p, 0).rgb), 0.) + uRate * s / 112.; o = vec4(clamp(w, vec3(0), vec3(uMax * a)), a); }`;

// A straight string is one thin box. A bent one is a strip: d.xy is how far it is pulled at the point e.x along it, and e.y is how far the wave has run since it was let go.
const PIECE = `uniform vec2 uPx; uniform float uWide, uScale, uLeast, uUnit; out vec3 vC; out float vX; out float vS;
void put(vec2 a, vec2 along, float x, vec3 w) { vec2 n = normalize(vec2(-along.y, along.x)); vX = x * uWide; vC = w * uScale; vec2 p = a + n * x * uWide; gl_Position = max(w.r, max(w.g, w.b)) < uLeast ? vec4(9, 9, 9, 1) : vec4((p / uPx * 2. - 1.) * vec2(1, -1), 0, 1); }`;
const DRAW_V = `layout(location=0) in vec4 ab; uniform sampler2D uW; uniform highp sampler2D uAlive; ${PIECE}
void main() { ivec2 t = ivec2(gl_InstanceID % ${TW}, gl_InstanceID / ${TW}); vec3 w = texelFetch(uW, t, 0).rgb; vec2 f = texelFetch(uAlive, t, 0).rg; if (f.g > .5) w = vec3(0);
  vec2 a = ab.xy * uPx, b = ab.zw * uPx, d = b - a; float s = float(gl_VertexID >> 1); b = a + d * (f.r); vS = s * length(d); put(mix(a, b, s), d, float(gl_VertexID & 1) * 2. - 1., w); }`;
const LIVE_V = `layout(location=0) in vec4 ab; layout(location=1) in vec4 d; layout(location=2) in vec4 e; uniform sampler2D uW; ${PIECE}
float tri(float s, float c) { s = mod(s, 2.); float g = 1.; if (s > 1.) { s = 2. - s; g = -1.; } return g * (s < c ? s / c : (1. - s) / (1. - c)); }
vec2 at(float s) { vec2 a = ab.xy * uPx, b = ab.zw * uPx; float y = e.y < 0. ? tri(s, e.x) : .5 * (tri(s + e.y, e.x) + tri(s - e.y + 2. * ceil(e.y), e.x)); return mix(a, b, s) + d.xy * uUnit * y; }
void main() { int id = int(d.w); vec3 w = texelFetch(uW, ivec2(id % ${TW}, id / ${TW}), 0).rgb; float s = float(gl_VertexID >> 1) / ${SEG}.; if (e.y < 0.) { float k = floor(e.x * ${SEG}. + .5) / ${SEG}.; s = s < k ? s * e.x / k : e.x + (s - k) * (1. - e.x) / (1. - k); }
  vec2 p = at(s), q = at(s + .004) - at(s - .004); vS = s * length((ab.zw - ab.xy) * uPx); put(p, q, float(gl_VertexID & 1) * 2. - 1., w * d.z); }`;
const DRAW_F = `uniform float uWide; in vec3 vC; in float vX, vS; out vec4 o; void main() { float c = max(0., 1. - abs(vX) / uWide); o = vec4(vC * c * (.86 + .14 * sin(vS * .9 + vX * 1.6)), 1); }`;

const LOOSE_V = `layout(location=0) in vec3 p; layout(location=1) in vec3 c; uniform vec2 uPx; out vec3 vC; out float vX; void main() { vC = c; vX = p.z; gl_Position = vec4((p.xy / uPx * 2. - 1.) * vec2(1, -1), 0, 1); }`;
const LOOSE_F = `in vec3 vC; in float vX; out vec4 o; void main() { o = vec4(vC * max(0., 1. - abs(vX)), 1); }`;

const SHOW_F = `uniform sampler2D uI; uniform vec2 uPx; uniform float uGlow, uTime; uniform vec3 uGrade; in vec2 vUv; out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
vec3 look(vec3 x) { x = 1. - exp(-pow(max(x, 0.), vec3(${POWER}))); float l = dot(x, vec3(.3, .55, .15)); x = max(mix(vec3(l), x, uGrade.x), 0.); return pow(x, vec3(uGrade.y)) * uGrade.z; }
void main() { vec3 i = textureLod(uI, vUv, 0.).rgb, b = textureLod(uI, vUv, 3.2).rgb, c = textureLod(uI, vUv, 5.).rgb; vec3 want = look(b * .75 + c * .25), k = want / max(b * .75 + c * .25, 1e-3);
  vec3 s = i * k * 1.12 + look(c) * uGlow; s = 1. - exp(-s * 1.25); s = pow(s, vec3(1. / 2.2)); s = mix(s, s * s * (3. - 2. * s), .35); o = vec4(s + (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) / 200., 1); }`;

export function createStrings(gl, count) {
  const th = Math.ceil(count / TW), P = { low: program(gl, LOW_V, LOW_F), rest: program(gl, quad, REST_F), step: program(gl, quad, STEP_F), draw: program(gl, DRAW_V, DRAW_F), live: program(gl, LIVE_V, DRAW_F), show: program(gl, quad, SHOW_F), loose: program(gl, LOOSE_V, LOOSE_F) };
  const F16 = [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT]; let W = [0, 1, 2].map(() => target(gl, TW, th, ...F16, gl.NEAREST)), low, rest, big, n = 0, dens = 1, w = 0, h = 0, width = 1, height = 1;
  const ends = new Float32Array(TW * th * 4), alive = new Uint8Array(TW * th * 2).fill(0), length = new Float32Array(TW * th);
  const buffer = gl.createBuffer(), liveBuffer = gl.createBuffer(), liveData = new Float32Array(LIVE * 12);
  const table = (internal, format, type, data) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, internal, TW, th, 0, format, type, data); return t; };
  const endsTex = table(gl.RGBA32F, gl.RGBA, gl.FLOAT, ends), aliveTex = table(gl.RG8, gl.RG, gl.UNSIGNED_BYTE, alive);
  const plain = gl.createVertexArray(), bent = gl.createVertexArray(), none = gl.createVertexArray(), slack = gl.createVertexArray(), slackBuffer = gl.createBuffer(), slackData = new Float32Array(150 * 13 * 36), back = gl.createBuffer();
  let asked = null; const answer = new Float32Array(TW * th * 4);
  gl.bindVertexArray(plain); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferData(gl.ARRAY_BUFFER, ends.byteLength, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 1);
  gl.bindVertexArray(bent); gl.bindBuffer(gl.ARRAY_BUFFER, liveBuffer); gl.bufferData(gl.ARRAY_BUFFER, liveData.byteLength, gl.DYNAMIC_DRAW); for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
  gl.bindVertexArray(slack); gl.bindBuffer(gl.ARRAY_BUFFER, slackBuffer); gl.bufferData(gl.ARRAY_BUFFER, slackData.byteLength, gl.DYNAMIC_DRAW); for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); } gl.bindVertexArray(null);
  gl.bindBuffer(gl.PIXEL_PACK_BUFFER, back); gl.bufferData(gl.PIXEL_PACK_BUFFER, answer.byteLength, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  const bind = (p, name, unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(p.u[name], unit); };
  const into = t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fbo : null); gl.viewport(0, 0, t ? t.w : gl.canvas.width, t ? t.h : gl.canvas.height); };
  const mips = (t, max) => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.tex); if (!t.mipped) { t.mipped = true; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, max); } gl.generateMipmap(gl.TEXTURE_2D); };
  const self = {
    count, most: count, ends, alive, length, live: LIVE, liveData, grade: [1.35, 1.25, 1.25], crisp: .9,
    ready: () => Object.values(P).map(p => p.ready()).every(Boolean),
    // New window: pins every few pixels round the edge, and strings in all directions and all places equally often.
    layout(cw, ch) {
      width = cw; height = ch; const pins = Math.round((cw + ch) * 2 / 8), step = (cw + ch) * 2 / pins, snap = (x, y) => { const e = 1e-3; if (y < e || y > ch - e) return [Math.min(cw, Math.round(x / step) * step), y]; return [x, Math.min(ch, Math.round(y / step) * step)]; };
      const most = Math.hypot(cw, ch) / 2, least = Math.min(cw, ch) * .28; n = 0; let total = 0;
      ends.fill(0); for (let k = 1; n < self.most && k < count * 9; k++) {
        const a = (k * .7548776662466927 % 1) * Math.PI, s = ((k * .5698402909980532 % 1) * 2 - 1) * most, dx = Math.cos(a), dy = Math.sin(a), nx = -dy * s + cw / 2, ny = dx * s + ch / 2; let t0 = -1e9, t1 = 1e9;
        if (Math.abs(dx) > 1e-9) { const u = -nx / dx, v = (cw - nx) / dx; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } if (Math.abs(dy) > 1e-9) { const u = -ny / dy, v = (ch - ny) / dy; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
        if (t1 - t0 < least) continue; const p = snap(nx + dx * t0, ny + dy * t0), q = snap(nx + dx * t1, ny + dy * t1), len = Math.hypot(p[0] - q[0], p[1] - q[1]); if (len < least || Math.abs(p[0] - q[0]) < 1 && (p[0] < 1 || p[0] > cw - 1) || Math.abs(p[1] - q[1]) < 1 && (p[1] < 1 || p[1] > ch - 1)) continue;
        ends.set([p[0] / cw, p[1] / ch, q[0] / cw, q[1] / ch], n * 4); length[n] = len; total += len; n++;
      }
      self.n = n; dens = total; gl.bindBuffer(gl.ARRAY_BUFFER, buffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ends); gl.bindTexture(gl.TEXTURE_2D, endsTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TW, th, gl.RGBA, gl.FLOAT, ends);
    },
    // How large the small picture is, and the big one.
    resize(sw, sh, bw, bh) {
      if (sw !== w || sh !== h) { w = sw; h = sh; for (const t of [low, rest]) t?.free(); low = target(gl, w, h, ...F16, gl.NEAREST); rest = target(gl, w, h, ...F16); }
      if (!big || big.w !== bw || big.h !== bh) { big?.free(); big = target(gl, bw, bh, gl.R11F_G11F_B10F, gl.RGB, gl.UNSIGNED_INT_10F_11F_11F_REV); }
    },
    markAlive() { gl.bindTexture(gl.TEXTURE_2D, aliveTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TW, th, gl.RG, gl.UNSIGNED_BYTE, alive); },
    solve(picture, times, max, rate = .85, push = .9) {
      const scale = w / width, D = dens * scale / (w * h);
      mips(picture, 4); for (let k = 0; k < times; k++) {
        into(low); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); P.low.use(); bind(P.low, 'uW', 0, W[0].tex); bind(P.low, 'uV', 1, W[1].tex); gl.uniform2f(P.low.u.uSize, w, h); gl.uniform1f(P.low.u.uPush, push); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(plain); gl.drawArraysInstanced(gl.LINES, 0, 2, n); gl.disable(gl.BLEND); gl.bindVertexArray(none);
        into(rest); P.rest.use(); bind(P.rest, 'uT', 0, picture.tex); bind(P.rest, 'uL', 1, low.tex); gl.uniform1f(P.rest.u.uCrisp, self.crisp); gl.drawArrays(gl.TRIANGLES, 0, 3);
        into(W[2]); P.step.use(); bind(P.step, 'uW', 0, W[0].tex); bind(P.step, 'uV', 4, W[1].tex); bind(P.step, 'uE', 1, endsTex); bind(P.step, 'uR', 2, rest.tex); bind(P.step, 'uAlive', 3, aliveTex); gl.uniform1f(P.step.u.uRate, rate / D); gl.uniform1f(P.step.u.uPush, push); gl.uniform1f(P.step.u.uMax, max); gl.uniform1i(P.step.u.uN, n); gl.drawArrays(gl.TRIANGLES, 0, 3); W.unshift(W.pop());
      }
    },
    // bends: how many of the strings in liveData are off their line
    draw(bends, time, loose, glow = .1) {
      into(big); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); const wide = Math.max(1, big.w / width * .8), scale = big.w / w / wide;
      for (const p of [P.draw, P.live]) { p.use(); bind(p, 'uW', 0, W[0].tex); if (p === P.draw) bind(p, 'uAlive', 1, aliveTex); gl.uniform2f(p.u.uPx, big.w, big.h); gl.uniform1f(p.u.uWide, wide); gl.uniform1f(p.u.uScale, scale); gl.uniform1f(p.u.uUnit, big.w / width); gl.uniform1f(p.u.uLeast, LEAST);
        if (p === P.draw) { gl.bindVertexArray(plain); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); } else if (bends) { gl.bindVertexArray(bent); gl.bindBuffer(gl.ARRAY_BUFFER, liveBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, liveData, 0, bends * 12); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, SEG * 2 + 2, bends); } }
      if (loose.length) {
        let at = 0; const u = big.w / width; for (const { p, colour } of loose) for (let i = 0; i < p.length / 4 - 1; i++) { const a = i * 4, x0 = p[a] * u, y0 = p[a + 1] * u, x1 = p[a + 4] * u, y1 = p[a + 5] * u, l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = (y0 - y1) / l * wide * 1.3, ny = (x1 - x0) / l * wide * 1.3; for (const [e, s] of [[0, -1], [0, 1], [1, -1], [1, -1], [0, 1], [1, 1]]) { slackData[at++] = (e ? x1 : x0) + nx * s; slackData[at++] = (e ? y1 : y0) + ny * s; slackData[at++] = s; for (const c of colour) slackData[at++] = c * scale * 1.5; } }
        P.loose.use(); gl.uniform2f(P.loose.u.uPx, big.w, big.h); gl.bindVertexArray(slack); gl.bindBuffer(gl.ARRAY_BUFFER, slackBuffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, slackData, 0, at); gl.drawArrays(gl.TRIANGLES, 0, at / 6);
      }
      gl.disable(gl.BLEND); gl.bindVertexArray(none); mips(big, 6);
      into(null); P.show.use(); bind(P.show, 'uI', 0, big.tex); gl.uniform2f(P.show.u.uPx, big.w, big.h); gl.uniform1f(P.show.u.uGlow, glow); gl.uniform3f(P.show.u.uGrade, ...self.grade); gl.uniform1f(P.show.u.uTime, time); gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    // How brightly every string is lit, a few frames late, so that nothing has to wait for it. Fills both lists when there is news.
    sense(lit, colour) {
      if (asked) { const r = gl.clientWaitSync(asked, 0, 0); if (r === gl.TIMEOUT_EXPIRED) return; gl.deleteSync(asked); asked = null; if (r === gl.WAIT_FAILED) return; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, back); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, answer); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); for (let i = 0, a = 0; i < n; i++, a += 4) { colour[i * 3] = answer[a]; colour[i * 3 + 1] = answer[a + 1]; colour[i * 3 + 2] = answer[a + 2]; lit[i] = Math.max(answer[a], answer[a + 1], answer[a + 2]); } return; }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, W[0].fbo); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, back); gl.readPixels(0, 0, TW, th, gl.RGBA, gl.FLOAT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); asked = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    },
  };
  return self;
}
