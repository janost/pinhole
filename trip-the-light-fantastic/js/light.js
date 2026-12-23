// Everything made of light alone: the trails the candles leave, the spots the crystals throw, moonbeams, the glass in the mirrors, the sky, and the lamps too far away to have beads.
import { TAU, sin, cos } from './gl.js';
import { ARCH } from './ornament.js';
import { NOISE, TURN, ENV } from './glsl.js';
import { BODY, ARMS } from './chandelier.js';
import { HALF, CEILING, HOOK } from './room.js';
const SEGS = 60;
const HUE = `vec3 hue(float h) { return clamp(abs(fract(h + vec3(0., .667, .333)) * 6. - 3.) - 1., 0., 1.); }
vec3 spectrum(float x) { vec3 c = vec3(1. - smoothstep(.0, .42, abs(x - .82)), 1. - smoothstep(.0, .34, abs(x - .5)), 1. - smoothstep(.0, .3, abs(x - .16))); c.r += .35 * (1. - smoothstep(0., .12, abs(x - .03))); return c; }
`;

const TRAIL_VS = `uniform vec3 uEye; uniform float uLong, uDye, uWidth; out vec3 vC; out float vX;
${NOISE}${HUE}${BODY}
vec3 tip(int who, float th, float lag, out Pose P) { P = pose(who, lag); float lean = P.flare * .35 + P.live * (.18 - .5 * P.sq); return P.p + turn(P.q, arm(1., th, P) + normalize(vec3(cos(th) * lean, 1, sin(th) * lean)) * .46) * trait(who, 0).x; }
void main() {
  int who = uWho[gl_InstanceID / ${ARMS}], k = gl_InstanceID % ${ARMS}; float th = float(k) / ARMS * 6.2831853, s = float(gl_VertexID >> 1) / ${SEGS}., side = float(gl_VertexID & 1) * 2. - 1., lag = .05 + s * uLong; Pose P, Q; vec3 a = tip(who, th, lag, P), b = tip(who, th, lag + .02, Q), d = a - b; float sp = length(d) / .02;
  vec3 V = normalize(uEye - a), n = normalize(cross(d + vec3(1e-5, 2e-5, 0), V)); vec4 A = trait(who, 1); float w = uWidth * (1. - s) * smoothstep(0., .04, s); gl_Position = uVP * vec4(a + n * side * w, 1); vX = side;
  vec3 warm = mix(vec3(1., .55, .2), A.rgb, A.w * .8), c = mix(warm, hue(s * 1.1 + float(k) / ARMS * .25 - uClock * .12 + A.x) * 1.2 + .06, uDye); vC = c * P.lit * P.live * (1. - s) * (1. - s) * smoothstep(.5, 3.5, sp) * trait(who, 0).w; }`;
const TRAIL_FS = `in vec3 vC; in float vX; out vec4 o; uniform float uTrail; void main() { float k = 1. - vX * vX; o = vec4(vC * k * k * uTrail, 0); }`;

/** Each crystal bends one thin ray into a rainbow and lays it on whatever wall it meets. */
const SPOT_VS = `uniform vec3 uCellAt; uniform float uSpots, uPlink, uStill; uniform int uEach; out vec2 vQ; out vec4 vC;
${NOISE}${BODY}
void main() {
  int who = uWho[gl_InstanceID / uEach]; float n = float(gl_InstanceID % uEach) + .5; vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; Pose P = pose(who, 0.); vec3 h = h33(vec3(n, n * 1.7, 3.)), g = h33(vec3(n * 2.3, 5., n));
  float y = mix(-.95, .8, h.x), a = h.y * 6.2831853, r = sqrt(1. - y * y); vec3 d = turn(P.q, vec3(cos(a) * r, y, sin(a) * r)); vec4 T = trait(who, 3); vec3 c = vec3(floor(P.p.x / 12. + .5) * 12., 0, floor(P.p.z / 12. + .5) * 12.), o = P.p - c, box = vec3(${HALF}. - .2, 0, ${HALF}. - .2);
  vec3 t3 = vec3((sign(d.x) * box.x - o.x) / d.x, d.y > 0. ? (${CEILING} - .15 - o.y) / d.y : (.02 - o.y) / d.y, (sign(d.z) * box.z - o.z) / d.z); float t = min(t3.x, min(t3.y, t3.z)); vec3 w = o + d * t, N = t == t3.y ? vec3(0, -sign(d.y), 0) : t == t3.x ? vec3(-sign(d.x), 0, 0) : vec3(0, 0, -sign(d.z)); float along = t == t3.x ? w.z : w.x;
  float open = 0.; if (t != t3.y) { vec2 m = vec2(abs(mod(along + 2., 4.) - 2.), w.y); open = m.y < ${ARCH.spring} ? step(m.x, ${ARCH.half}) : step(length(m - vec2(0, ${ARCH.spring})), ${ARCH.half}); if (w.y > 8.) open = 1.; }
  float tw = pow(.5 + .5 * sin(g.x * 40. + uClock * (.6 + 1.5 * g.y) + P.sq * 3.), 3.); vec3 e = normalize(cross(N, abs(N.y) > .5 ? vec3(sin(g.z * 6.3), 0, cos(g.z * 6.3)) : vec3(.3, 1, .3))), f = cross(N, e); vec3 D = normalize(d - N * dot(d, N) + 1e-4), E = cross(N, D); float long_ = (.05 + .028 * t) * (.7 + g.y), wide = .028 * (.6 + h.z) + .004 * t;
  vec3 p = c + w + N * .03 + D * q.x * long_ + E * q.y * wide; float gone = step(.5, open) + step(uSpots, n); gl_Position = gone > .5 ? vec4(2, 2, 2, 1) : uVP * vec4(p, 1); vQ = q; vC = vec4(vec3(1), max(P.lit, uStill) * (tw + uPlink * 1.5 * step(.55, g.z)) * 14. / (1. + t * t * .12) * trait(who, 0).w * max(P.live, uStill)); }`;
const SPOT_FS = `in vec2 vQ; in vec4 vC; out vec4 o; uniform float uSpot; ${HUE} void main() { float k = smoothstep(1., .55, abs(vQ.y)) * smoothstep(1., .8, abs(vQ.x)); o = vec4(spectrum(vQ.x * .5 + .5) * k * vC.w * uSpot, 0); }`;

/** Rooms further off than anybody can walk still have somebody dancing in them. */
const FAR_VS = `uniform vec3 uEye, uMiddle; uniform mat4 uVP; uniform float uClock, uBar, uBob, uWake, uFar, uDyed; uniform vec3 uWave; out vec2 vQ; out vec4 vC; flat out vec4 vK;
${NOISE}
void main() {
  int n = 27, i = gl_InstanceID; vec2 c = vec2(i % n, i / n) - 13.; float ring = max(abs(c.x), abs(c.y)); vec2 cell = c + floor(uMiddle.xz / 12. + .5); vec2 h = h22(cell + 40.), q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float b = uBar + h.x, f = fract(b), sq = f < .2 ? smoothstep(0., .2, f) : 1. - smoothstep(.2, .85, f), a = uBar * .7 + h.x * 6.28;
  vec3 p = vec3(cell.x * 12., 5.2, cell.y * 12.) + uWake * vec3(sin(a) * 2.4, (h.y - .6) * 3. + sin(uBar * .5 + h.y * 9.) * uBob + sq * .3, cos(a) * 2.4); vec3 z = normalize(uEye - p), x = normalize(cross(vec3(0, 1, 0), z)), y = vec3(0, 1, 0); float k = 1.35; vec3 w = p + (x * q.x * 2.1 + y * (q.y * 2.9 - 1.)) * k;
  float d = distance(p, uEye), wave = uDyed * smoothstep(0., 6., uWave.z - distance(p.xz, uWave.xy)); vQ = vec2(q.x * 2.1, q.y * 2.9 - 1.); vK = vec4(sq, wave, h.x, uWake); vC = vec4(h, exp(-d * uFar) * step(3.5, ring), 1); gl_Position = ring < 3.5 ? vec4(2, 2, 2, 1) : uVP * vec4(w, 1); }`;
const FAR_FS = `in vec2 vQ; in vec4 vC; flat in vec4 vK; out vec4 o; uniform float uClock, uFlare; ${NOISE}${HUE}
void main() {
  vec2 q = vQ; float s = vK.x, live = vK.w, R = 1.08 - .26 * s * live; vec3 col = mix(vec3(1., .66, .34), hue(vK.z + .15 * sin(uClock * .2)) * .85 + .25, vK.y), c = vec3(0); float x = q.x / R, top = 1.42 * mix(pow(max(0., 1. - abs(x)), 1.5), sqrt(max(0., 1. - x * x)), live);
  float g = h21(floor(q * 22.) + floor(uClock * 3. + vK.z * 9.) * .0), bead = (.35 + 1.4 * step(.8, g)) * smoothstep(.0, .06, top - q.y) * smoothstep(-.12, .0, q.y) * step(abs(x), 1.); c += col * bead * (.32 + .5 * abs(x)); c += col * exp(-abs(q.y) * 30.) * step(abs(x), 1.) * .9;
  float low = mix(-1., -2.9, live), st = smoothstep(.55, .95, abs(sin(q.x * 11. + sin(q.y * 2. + uClock) * .5 * live))), hang = smoothstep(0., .1, -q.y) * smoothstep(low, low * .25, q.y) * step(abs(x), mix(sqrt(max(0., 1. - q.y * q.y / (low * low))), 1., live)); c += col * hang * st * (.25 + step(.75, g) * 1.2) * .6;
  for (int i = 0; i < 7; i++) { float a = (float(i) - 3.) / 3.2; vec2 d = q - vec2(sin(a * 1.4) * 1.3 * (1. - .22 * s * live), .62 + .18 * s * live - .05 * cos(a * 2.)); c += mix(vec3(1., .7, .4), col, .4) * (exp(-dot(d * vec2(2., 1.), d * vec2(2., 1.)) * 160.) * 9. + exp(-dot(d, d) * 14.) * .3); }
  o = vec4(c * vC.z * uFlare, 0); }`;

const BEAM_VS = `uniform mat4 uVP; uniform vec3 uEye, uCellAt, uRay; out vec2 vQ; out float vS;
void main() { int i = gl_InstanceID, side = i / 3; vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); float b = float(i % 3 - 1) * 4.; vec3 c = uCellAt + (side == 0 ? vec3(sign(-uRay.x) * 4.9, 9.4, b) : vec3(b, 9.4, sign(-uRay.z) * 4.9)), n = normalize(cross(uRay, uEye - c)); vec3 p = c + uRay * q.y * 9.4 / -uRay.y + n * (q.x * 2. - 1.) * (.5 + .22 * q.y); vQ = q; vS = float(i); gl_Position = uVP * vec4(p, 1); }`;
const BEAM_FS = `in vec2 vQ; in float vS; out vec4 o; uniform vec3 uBeam; uniform float uClock; ${NOISE} void main() { float x = vQ.x * 2. - 1., k = (1. - x * x); k *= k * smoothstep(0., .06, vQ.y) * smoothstep(1., .55, vQ.y) * (.55 + .9 * vnoise(vec2(x * 3. + vS * 7. + uClock * .05, vQ.y * 2. - uClock * .09))); o = vec4(uBeam * k, 0); }`;

const PANE_VS = `uniform mat4 uVP; uniform vec3 uCellAt; out vec3 vP; out vec2 vX; flat out vec3 vN;
void main() { int side = gl_InstanceID / 3; vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1); float a = float(side) * 1.5707963; vec3 F = vec3(cos(a), 0, sin(a)), R = vec3(-F.z, 0, F.x); vX = vec2((q.x * 2. - 1.) * ${ARCH.half}, q.y * ${ARCH.half + ARCH.spring}); vP = uCellAt + F * (${HALF}. - .03) + R * (vX.x + float(gl_InstanceID % 3 - 1) * 4.) + vec3(0, vX.y, 0); vN = -F; gl_Position = uVP * vec4(vP, 1); }`;
const PANE_FS = `in vec3 vP; in vec2 vX; flat in vec3 vN; out vec4 o; uniform vec3 uEye; uniform vec4 uHit; uniform float uGlass; ${ENV}${HUE}
void main() {
  float e = vX.y < ${ARCH.spring} ? ${ARCH.half} - abs(vX.x) : ${ARCH.half} - length(vX - vec2(0, ${ARCH.spring})); if (e < 0.) discard; vec3 V = normalize(uEye - vP), N = vN; vec3 d = vP - uHit.xyz; float r = length(d), w = r - uHit.w * 2.6, ring = uHit.w > 0. ? cos(w * 9.) * exp(-w * w * 1.2) * exp(-uHit.w * .7) : 0.; N = normalize(N + d / max(r, .1) * ring * .5);
  float F = .05 + .95 * pow(1. - max(dot(N, V), 0.), 5.), bevel = exp(-pow((e - .07) * 70., 2.)) + .4 * exp(-pow((e - .1) * 90., 2.)); vec3 c = around(reflect(-V, N), 3.) * (F * .025 + .001) + (uGold * .5 + uSky * .25) * bevel; c += (hue(w * .3 + .1) * .7 + .4) * max(ring, 0.) * 1.6 * uHot * .05; o = vec4(c, .02 + .3 * exp(-e * 16.)) * uGlass; }`;

/** The painting on the ceiling, once it is a sky. */
const SKY_VS = `out vec2 uv; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; uv = p * 2. - 1.; gl_Position = vec4(uv, .99999, 1); }`;
const SKY_FS = `in vec2 uv; out vec4 o; uniform sampler2D uSkyward; uniform vec3 uX, uY, uZ, uFog, uHeaven; uniform vec2 uLens; uniform float uClock, uTrip, uFlipped;
${NOISE}${HUE}
void main() { vec3 d = normalize(uX * uv.x * uLens.x + uY * uv.y * uLens.y - uZ); d.y = abs(d.y); vec2 p = d.xz / (d.y + .32); float t = uClock * .012; p += .05 * vec2(sin(p.y * 3. + uClock * .23), cos(p.x * 2.6 - uClock * .19)); vec3 a = texture(uSkyward, abs(fract(p * .21 + vec2(t, .25)) * 2. - 1.)).rgb, b = texture(uSkyward, abs(fract(p * .13 + vec2(.4, -t * .7)) * 2. - 1.)).rgb; a *= a; b *= b;
  vec3 c = max(a, b * .8); c = c * c * uHeaven * 1.5; c = mix(c, c.brg * 1.1, uTrip * (.35 + .35 * sin(p.x * 1.3 + p.y + uClock * .15))); vec2 g = floor(p * 46.); float st = step(.985, h21(g)) * smoothstep(.45, .0, length(fract(p * 46.) - .5)); c += st * .7 * (1. - smoothstep(.0, .5, a.g)); o = vec4(mix(c, uFog, exp(-d.y * 5.)), 1); }`;

const CORD_VS = `layout(location=0) in vec2 at; out vec3 vN, vP; out vec2 vU; flat out float vS;
${BODY}
void main() { int who = uWho[gl_InstanceID]; vec4 H = trait(who, 3); Pose P = pose(who, 0.); vec3 a = H.xyz, b = P.p + turn(P.q, vec3(0, tent(0., P).y + .28, 0)) * trait(who, 0).x, e = a - vec3(.18 * sin(uClock * 2.1), 1.1, .14 * cos(uClock * 1.7)); b = mix(e, b, H.w); float t = at.y, puff = .055 + .03 * pow(abs(sin(t * 3.14159 * 9.)), .6) + .16 * smoothstep(.05, 0., t); vec3 c = mix(a, b, t), n = vec3(cos(at.x), 0, sin(at.x)); vP = c + n * puff; vN = n; vU = at; gl_Position = uVP * vec4(vP, 1); }`;
const CORD_FS = `in vec3 vN, vP; in vec2 vU; out vec4 o; uniform vec3 uEye; ${ENV} void main() { vec3 N = normalize(vN), V = normalize(uEye - vP); float r = pow(1. - max(dot(N, V), 0.), 2.), f = .6 + .4 * sin(vU.x * 9. + vU.y * 60.); o = vec4(vec3(.30, .012, .03) * (.25 + r) * f * (uGold * 2.2 + uSky * .3 + uHot * .02), 1); }`;

const DUST_VS = `uniform mat4 uVP; uniform vec3 uEye, uMiddle; uniform float uClock, uPx; out float vA; ${NOISE}
void main() { float n = float(gl_VertexID); vec3 h = h33(vec3(n, 2., n * .7)), p = fract(h + vec3(.004, -.003, .005) * uClock * (1. + h.yzx) - uMiddle / 12. * 0.) * vec3(12., 9., 12.); p = uMiddle + mod(p - uMiddle, vec3(12., 9., 12.)) - vec3(6., 0, 6.); p.y = mod(p.y, 9.); p += .15 * sin(uClock * .5 + h * 20.); gl_Position = uVP * vec4(p, 1); vA = .3 + .7 * h.z; gl_PointSize = clamp(uPx * .012 / gl_Position.w, 1., 5.); }`;
const DUST_FS = `in float vA; out vec4 o; uniform vec3 uMote; void main() { vec2 q = gl_PointCoord * 2. - 1.; o = vec4(uMote * vA * max(0., 1. - dot(q, q)), 0); }`;

/** The crystal ball at the bottom of the last chandelier, with the ballroom in it. */
const BALL_VS = `layout(location=0) in vec2 at; uniform mat4 uVP; uniform vec4 uBall; out vec3 vP, vN; void main() { float a = at.x, b = at.y * 3.14159265; vN = vec3(cos(a) * sin(b), cos(b), sin(a) * sin(b)); vP = uBall.xyz + vN * uBall.w; gl_Position = uVP * vec4(vP, 1); }`;
const BALL_FS = `in vec3 vP, vN; out vec4 o; uniform samplerCube uInside; uniform vec3 uEye; uniform vec4 uBall; uniform float uBend, uClear; ${ENV}
void main() { vec3 V = normalize(uEye - vP), N = normalize(vN), c = vec3(0); float nv = max(dot(N, V), 0.), F = (.04 + .96 * pow(1. - nv, 5.)) * uClear; for (int k = 0; k < 3; k++) { float ior = 1. + uBend * (1. + float(k - 1) * .02); vec3 T = refract(-V, N, 1. / ior); float t = -2. * dot(T, N); vec3 N2 = normalize(N + T * t), W = refract(T, -N2, ior); if (dot(W, W) < .1) W = reflect(T, -N2); c[k] = textureLod(uInside, W, 0.)[k]; } o = vec4(c * (1. - F) + around(reflect(-V, N), 0.) * F, 1); }`;

export class Light {
  constructor(G) {
    this.G = G; const p = (n, v, f) => G.program(n, v, f); this.P = { trail: p('trail', TRAIL_VS, TRAIL_FS), spot: p('spot', SPOT_VS, SPOT_FS), far: p('far', FAR_VS, FAR_FS), beam: p('beam', BEAM_VS, BEAM_FS), pane: p('pane', PANE_VS, PANE_FS), sky: p('sky', SKY_VS, SKY_FS), cord: p('cord', CORD_VS, CORD_FS), dust: p('dust', DUST_VS, DUST_FS), ball: p('ball', BALL_VS, BALL_FS) };
    const v = [], ix = [], n = 10, m = 90; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { v.push(i / n * TAU, j / m); if (i && j) { const a = (j - 1) * (n + 1) + i - 1; ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } } this.tube = G.mesh(v, [2], ix);
    const w = [], jx = []; for (let j = 0; j <= 48; j++) for (let i = 0; i <= 96; i++) { w.push(i / 96 * TAU, j / 48); if (i && j) { const a = (j - 1) * 97 + i - 1; jx.push(a, a + 97, a + 1, a + 1, a + 97, a + 98); } } this.sphere = G.mesh(w, [2], jx);
  }
  strip(P, verts, copies, ...bags) { const { G } = this, gl = G.gl; G.use(P, ...bags); gl.bindVertexArray(G.empty); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, verts, copies); }
  trails(who, ...bags) { if (who.length) this.strip(this.P.trail, (SEGS + 1) * 2, who.length * ARMS, ...bags, { uWho: who }); }
  spots(who, each, ...bags) { if (who.length) this.strip(this.P.spot, 4, who.length * each, ...bags, { uWho: who, uEach: each }); }
  far(...bags) { this.strip(this.P.far, 4, 27 * 27, ...bags); }
  beams(...bags) { this.strip(this.P.beam, 4, 6, ...bags); }
  panes(...bags) { this.strip(this.P.pane, 4, 12, ...bags); }
  sky(cam, ...bags) { this.G.use(this.P.sky, { uX: cam.x, uY: cam.y, uZ: cam.z, uLens: [cam.w, cam.h] }, ...bags); this.G.gl.bindVertexArray(this.G.empty); this.G.gl.drawArrays(this.G.gl.TRIANGLES, 0, 3); }
  cords(who, ...bags) { if (who.length) { this.G.use(this.P.cord, ...bags, { uWho: who }); this.G.draw(this.tube, who.length); } }
  dust(n, ...bags) { const gl = this.G.gl; this.G.use(this.P.dust, ...bags); gl.bindVertexArray(this.G.empty); gl.drawArrays(gl.POINTS, 0, n); }
  ball(...bags) { this.G.use(this.P.ball, ...bags); this.G.draw(this.sphere); }
}
