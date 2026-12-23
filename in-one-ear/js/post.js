// From the light in the house to the light on the screen.
const VS = `out vec2 uv; void main() { uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(uv * 2. - 1., 0., 1.); }`, O = `in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uTex;`;
const DOWN = `${O} uniform vec2 uPx; uniform float uFirst;
vec3 t(vec2 d) { vec3 c = min(texture(uTex, uv + d * uPx).rgb, 40.); return uFirst > .5 ? c / (1. + max(c.r, max(c.g, c.b)) * .25) : c; }
void main() { o = vec4(t(vec2(0.)) * .25 + (t(vec2(1., 1.)) + t(vec2(-1., 1.)) + t(vec2(1., -1.)) + t(vec2(-1., -1.))) * .125 + (t(vec2(2., 0.)) + t(vec2(-2., 0.)) + t(vec2(0., 2.)) + t(vec2(0., -2.))) * .0625, 1.); }`;
const UP = `${O} uniform vec2 uPx; void main() { vec3 c = texture(uTex, uv).rgb * .25; for (int i = 0; i < 8; i++) { float a = float(i) * .7854; c += texture(uTex, uv + vec2(cos(a), sin(a)) * uPx * 1.6).rgb * .09375; } o = vec4(c, 1.); }`;
// The picture remembers itself: what was here a moment ago, drawn a little further down the spiral.
const TRAIL = `${O} uniform sampler2D uOld; uniform vec2 uCentre; uniform float uZoom, uTurn, uKeep, uAspect, uShift;
void main() { vec2 q = (uv - uCentre) * vec2(uAspect, 1.); float c = cos(uTurn), s = sin(uTurn); q = mat2(c, s, -s, c) * q * uZoom; vec3 a = texture(uTex, uv).rgb, b = texture(uOld, q / vec2(uAspect, 1.) + uCentre).rgb; b = mix(b, b.gbr, uShift); o = vec4(max(a, b * uKeep), 1.); }`;
const FINAL = `${O} uniform sampler2D uBloom, uOld; uniform vec2 uCentre, uPx; uniform float uBloomK, uExposure, uAspect, uFold, uTime, uFade, uTrail, uIris, uTurn, uFlip;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 film(vec3 x) { x *= .8; vec3 a = x * (x + .0245786) - .000090537, b = x * (.983729 * x + .4329510) + .238081; return clamp(a / b, 0., 1.); }
void main() {
  vec2 uv = vec2(mix(uv.x, 1. - uv.x, uFlip), uv.y);
  vec2 q = (uv - uCentre) * vec2(uAspect, 1.), w = uv;
  if (uFold > .001) {              // the overhead shot: the picture folded into mirrored wedges about the point it falls into
    float r = length(q), a = atan(q.y, q.x) + uTurn, seg = 6.2831853 / 12.; float f = abs(mod(a, seg * 2.) - seg) + 1.2; vec2 k = r * vec2(cos(f), sin(f)); w = mix(uv, uCentre + k / vec2(uAspect, 1.), uFold); w = abs(w); w = 1. - abs(1. - w); }
  vec2 e = (uv - .5) * vec2(min(uAspect, 1.), min(1. / uAspect, 1.)) * 2., d = (w - .5) * .0035 * dot(e, e); vec3 c = vec3(texture(uTex, w + d).r, texture(uTex, w).g, texture(uTex, w - d).b);
  vec3 near = texture(uTex, w + vec2(uPx.x, 0.)).rgb + texture(uTex, w - vec2(uPx.x, 0.)).rgb + texture(uTex, w + vec2(0., uPx.y)).rgb + texture(uTex, w - vec2(0., uPx.y)).rgb; c = max(c + (c - near * .25) * .22, 0.);
  if (uTrail > .01) c = mix(c, max(c, texture(uOld, w).rgb), uTrail * .7); c = mix(c, texture(uBloom, w).rgb * 1.3, uBloomK);
  c *= 1. - .42 * smoothstep(.35, 1.5, dot(e, e)); c *= uExposure * uFade;
  float iris = smoothstep(uIris + .02, uIris - .02, length(q)); c = film(c) * iris; c = pow(c, vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .25);
  c += (hash(gl_FragCoord.xy + fract(uTime) * 91.7) - .5) * .022; o = vec4(c, 1.);
}`;
export const POST_SOURCES = { down: [VS, DOWN], up: [VS, UP], trail: [VS, TRAIL], final: [VS, FINAL] };

export class Post {
  constructor(G, P) { this.G = G; this.P = P; this.size = ''; }
  resize(w, h) {
    if (this.size === w + 'x' + h) return; this.size = w + 'x' + h; const G = this.G; for (const t of [this.deep, this.flat, ...(this.down || []), ...(this.up || []), ...(this.old || [])]) G.drop(t);
    this.deep = G.deep(w, h); this.flat = G.target(w, h); this.down = []; this.up = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.down.push(G.target(a, b)); if (i < 5) this.up.push(G.target(a, b)); }
    this.old = [0, 1].map(() => G.target(Math.max(2, w >> 1), Math.max(2, h >> 1))); this.w = w; this.h = h;
  }
  /** Takes the solid picture out of the multisampled target and puts it on the canvas. */
  finish(o) {
    const G = this.G, gl = G.gl, { down, up, trail, final } = this.P; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.deep.fb); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.flat.fb); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_STENCIL_ATTACHMENT]); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    let src = this.flat; this.down.forEach((t, i) => { G.pass(down, t, { uTex: src, uPx: [1 / src.w, 1 / src.h], uFirst: +!i }); src = t; });
    for (let i = this.up.length - 1; i >= 0; i--) { G.pass(up, this.up[i], { uTex: src, uPx: [1 / src.w, 1 / src.h] }); gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, .55); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); G.pass(down, this.up[i], { uTex: this.down[i], uPx: [0, 0], uFirst: 0 }); gl.disable(gl.BLEND); src = this.up[i]; }
    this.old.reverse(); if (o.trail > .01) G.pass(trail, this.old[0], { uTex: this.down[0], uOld: this.old[1], uCentre: o.centre, uZoom: o.zoom, uTurn: o.turn, uKeep: .5 + .42 * Math.min(1, o.trail), uAspect: this.w / this.h, uShift: o.shift });
    G.pass(final, null, { uTex: this.flat, uBloom: this.up[0], uOld: this.old[0], uCentre: o.centre, uPx: [1 / this.w, 1 / this.h], uBloomK: o.bloom, uExposure: o.exposure, uAspect: this.w / this.h, uFold: o.fold, uTime: o.time, uFade: o.fade, uTrail: o.trail, uIris: o.iris, uTurn: o.foldTurn, uFlip: o.flip });
  }
}
