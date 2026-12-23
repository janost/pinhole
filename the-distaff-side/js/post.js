// From the raw frame to the picture: a macro lens's shallow focus, a little glow, and the print.
import { program, FULL, target, texture } from './gl.js';
import { cos, sin, sqrt, max } from './maths.js';

const UNFOLD = 'vec3 unfold(vec3 c){ c *= c; return c / (1.004 - c); }';
const taps = Array.from({ length: 22 }, (_, i) => { const r = sqrt((i + 0.5) / 22), a = i * 2.399963; return `vec2(${(cos(a) * r).toFixed(4)},${(sin(a) * r).toFixed(4)})`; }).join(',');
const HALF = `in vec2 uv; out vec4 o; uniform sampler2D uT, uD; uniform vec4 uLens; uniform vec2 uClip; uniform vec2 uTexel; ${UNFOLD}
float z(vec2 p){ float d = texture(uD, p).x * 2. - 1.; return 2. * uClip.x * uClip.y / (uClip.y + uClip.x - d * (uClip.y - uClip.x)); }
float coc(float d){ return clamp((d - uLens.x) / d * uLens.y, -uLens.z, uLens.z); }
void main(){ vec3 c = vec3(0); float w = 0.; for (int i = 0; i < 4; i++) { vec2 p = uv + (vec2(i & 1, i >> 1) - .5) * uTexel; vec3 s = min(unfold(texture(uT, p).rgb), 24.); float k = 1. / (1. + dot(s, vec3(.3))); c += s * k; w += k; } o = vec4(c / w, coc(z(uv))); }`;
const BLUR = `in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uTexel; uniform vec4 uLens; const vec2 T[22] = vec2[22](${taps});
void main(){ vec4 here = texture(uT, uv); vec3 c = here.rgb; float w = 1., big = abs(here.a); for (int i = 0; i < 22; i++) { vec2 d = T[i] * uLens.z; vec4 s = texture(uT, uv + d * uTexel); float r = length(d), reach = s.a < here.a ? abs(s.a) : min(abs(s.a), abs(here.a) * 1.6 + 1.); float k = smoothstep(r - 1.2, r + .6, reach); c += s.rgb * k; w += k; if (s.a < -1.) big = max(big, -s.a * k); } o = vec4(c / w, big); }`;
const DOWN = `in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uTexel; uniform float uFirst; void main(){ vec3 c = vec3(0); for (int i = 0; i < 4; i++) c += min(texture(uT, uv + (vec2(i & 1, i >> 1) * 2. - 1.) * uTexel).rgb, 12.); c *= .25; if (uFirst > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.7, 2.2, l); } o = vec4(c, 1.); }`;
const UP = `in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uTexel; void main(){ vec3 c = texture(uT, uv).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 s = vec2(i & 1, i >> 1) * 2. - 1.; c += texture(uT, uv + s * uTexel).rgb + 2. * texture(uT, uv + (i < 2 ? vec2(s.x, 0) : vec2(0, s.x)) * uTexel).rgb; } o = vec4(c / 16., 1.); }`;
const PRINT = `in vec2 uv; out vec4 o; uniform sampler2D uT, uB, uG; uniform vec4 uLook; uniform vec3 uTint; uniform vec2 uSize; uniform float uTime, uFade; ${UNFOLD}
vec3 film(vec3 c){ c *= 1.02; vec3 a = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); float l = dot(c, vec3(.2126, .7152, .0722)), m = l * (2.51 * l + .03) / (l * (2.43 * l + .59) + .14); return clamp(mix(a, c / max(l, 1e-4) * m, .35), 0., 1.); }
float grain(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec3 c = unfold(texture(uT, uv).rgb); vec4 b = texture(uB, uv); c = mix(c, b.rgb, smoothstep(.55, 1.7, b.a)); c += texture(uG, uv).rgb * uLook.x;
  vec2 v = (uv - .5) * vec2(min(uSize.x / uSize.y, 1.4), 1.); c *= mix(1., smoothstep(1.05, .25, length(v)), uLook.y); c *= uTint * uLook.z; c = pow(film(c), vec3(1. / 2.2));
  c = mix(c, c * c * (3. - 2. * c), .16); float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.06) + (grain(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .013; o = vec4(mix(c, vec3(.043, .03, .035), uFade), 1.);
}`;

export function post(gl) {
  const P = { half: program(gl, FULL, HALF, 'half'), blur: program(gl, FULL, BLUR, 'blur'), down: program(gl, FULL, DOWN, 'down'), up: program(gl, FULL, UP, 'up'), print: program(gl, FULL, PRINT, 'print') }, empty = gl.createVertexArray();
  let size = '', raw, buffers = [], scene, depth, half, blur, glow = [];
  const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  function resize(w, h, msaa) {
    const key = [w, h, msaa].join(); if (key === size) return; size = key;
    buffers.forEach((b) => gl.deleteRenderbuffer(b)); if (raw) gl.deleteFramebuffer(raw); [scene, half, blur, ...glow].forEach((t) => t && t.free()); if (depth) gl.deleteTexture(depth);
    scene = target(gl, w, h, { internal: gl.RGB10_A2, format: gl.RGBA, type: gl.UNSIGNED_INT_2_10_10_10_REV });
    depth = texture(gl, w, h, { internal: gl.DEPTH_COMPONENT24, format: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, filter: gl.NEAREST, wrap: gl.CLAMP_TO_EDGE });
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    raw = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, raw);
    buffers = [[gl.RGB10_A2, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([format, at]) => { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, msaa, format, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b); return b; });
    const hw = max(2, w >> 1), hh = max(2, h >> 1); half = target(gl, hw, hh); blur = target(gl, hw, hh); glow = []; for (let i = 1; i < 6; i++) glow.push(target(gl, max(2, hw >> i), max(2, hh >> i)));
  }
  return {
    resize,
    begin() { gl.bindFramebuffer(gl.FRAMEBUFFER, raw); gl.viewport(0, 0, scene.w, scene.h); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT); },
    // lens: distance in focus, strength, largest circle in half-size pixels
    finish(out, { lens, clip, look, tint, time, fade }) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, raw); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.fbo); gl.blitFramebuffer(0, 0, scene.w, scene.h, 0, 0, scene.w, scene.h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
      gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(empty); const uLens = [...lens, 0], texel = (t) => [1 / t.w, 1 / t.h];
      half.bind(); P.half.use().set({ uT: scene.tex, uD: depth, uLens, uClip: clip, uTexel: texel(half) }); tri();
      blur.bind(); P.blur.use().set({ uT: half.tex, uLens, uTexel: texel(half) }); tri();
      let from = half; P.down.use(); glow.forEach((g, i) => { g.bind(); P.down.set({ uT: from.tex, uTexel: [0.5 / g.w, 0.5 / g.h], uFirst: i ? 0 : 1 }); tri(); from = g; });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); P.up.use(); for (let i = glow.length - 1; i > 0; i--) { glow[i - 1].bind(); P.up.set({ uT: glow[i].tex, uTexel: texel(glow[i]) }); tri(); } gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, out[0], out[1]); P.print.use().set({ uT: scene.tex, uB: blur.tex, uG: glow[0].tex, uLook: [...look, 0], uTint: tint, uSize: out, uTime: time, uFade: fade }); tri();
    },
  };
}
