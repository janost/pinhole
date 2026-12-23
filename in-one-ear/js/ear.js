// The ear, seen from the outside: a hill the height of a hill, at sunrise. The mesh and the light baked into it come from workshop/ear.mjs.
import { max, min, hypot, floor, clamp } from './gl.js';
import { LIGHT, OUT } from './shaders.js';
export const SUN = [-.688, .466, .555];
const SKY = `
uniform vec3 uTop, uLow, uDisc;
vec3 heaven(vec3 d) {   // looking past the head: the glow of the sunrise on one side, stars on the other
  float s = dot(d, normalize(vec3(-.80, .30, -.52))) * .5 + .5; vec3 c = mix(uTop, uLow, pow(s, 2.5)) + uDisc * (.55 * pow(s, 9.) + .5 * pow(s, 60.));
  vec3 q = d * 90., i = floor(q), f = fract(q) - .5; float h = hash(i.xy + i.z * 17.3); c += step(.965, h) * smoothstep(.22, .0, length(f)) * (1. - s) * (.6 + 1.6 * hash(i.yz + 3.1)) * (.7 + .3 * sin(uTime * 2. + h * 900.)); return c; }`;
const VS = `uniform mat4 uVP; layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aL; out vec3 vP, vN, vL; void main() { vP = aP; vN = aN; vL = aL; gl_Position = uVP * vec4(aP, 1.); }`;
const FS = LIGHT + SKY + OUT + `
in vec3 vP, vN, vL; uniform float uDawn, uHole; uniform vec3 uGuest; uniform float uGuestR;
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
void main() {
  vec3 n = normalize(vN), v = normalize(uEye - vP); float ao = vL.x, sun = vL.y, thin = vL.z; ao = pow(ao, 1.25);
  float g = noise(vP.xy * 70.) * .5 + noise(vP.xy * 160.) * .5; n = normalize(n + vec3(g - .5, noise(vP.yx * 90.) - .5, 0.) * .10);
  vec3 S = normalize(vec3(-.688, .466, .555)), skin = mix(vec3(.96, .50, .42), vec3(1., .62, .52), g) ; float nl = dot(n, S), w = clamp((nl + .3) / 1.3, 0., 1.);
  vec2 q = vP.xy - uGuest.xy; float shade = 1. - .55 * exp(-dot(q, q) / (uGuestR * uGuestR) * .9) * step(vP.z, uGuest.z);
  vec3 c = skin * uKey * w * w * sun * uDawn * shade; c += skin * mix(uGround, uSky, n.z * .5 + .5) * ao * (.35 + .65 * uDawn) * shade; c += vec3(1.1, .16, .06) * thin * thin * (.35 + .65 * sat(dot(-v, S) * .5 + .5)) * 1.1 * uDawn;
  float rim = pow(1. - sat(dot(n, v)), 3.); c += rim * ao * (uSky * 1.2 + uFill * .8) * .8; vec3 h = normalize(S + v); c += uKey * pow(sat(dot(n, h)), 28.) * .10 * sun * uDawn;
  c = mix(c, vec3(.03, .0, .02), smoothstep(.25, .02, ao)); o = vec4(c, 1.);
}`;
const BACK_VS = `uniform vec3 uX, uY, uZ; uniform vec2 uWide; out vec3 vD; out vec2 vS; void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1.; vS = p; vD = uX * p.x * uWide.x + uY * p.y * uWide.y - uZ; gl_Position = vec4(p, .99999, 1.); }`;
const BACK_FS = LIGHT + SKY + OUT + `
in vec3 vD; in vec2 vS; uniform int uMode; uniform vec2 uCentre, uWide; uniform float uRays; uniform vec3 uRayA, uRayB;
void main() {
  if (uMode == 0) { o = vec4(heaven(normalize(vD)), 1.); return; }
  // behind the tower: a painted sunburst that turns behind the point of the spire
  vec2 q = (vS - uCentre) * uWide; float r = length(q), a = atan(q.x, q.y) / 6.2831853; float n = 14., x = a * n + uTime * .10, f = fwidth(x) * .8 + 1e-3; float s = smoothstep(-f, f, abs(fract(x) - .5) - .25);
  vec3 A = uRayA, B = uRayB; vec3 c = mix(A, B, s) * (1.25 - .35 * smoothstep(0., 2.2, r)); c += uGlow * .30 * exp(-r * 3.2); c *= uRays * (.35 + uHouse); o = vec4(c, 1.);
}`;
export const EAR_SOURCES = { ear: [VS, FS], back: [BACK_VS, BACK_FS] };

export class Ear {
  constructor(G) { this.G = G; this.ready = false; }
  async load(url) {
    const r = await fetch(url); if (!r.ok) throw new Error('the ear did not arrive'); const b = new DataView(await r.arrayBuffer()), n = b.getUint32(0, true), m = b.getUint32(4, true), v = new Float32Array(n * 9), f = new Uint32Array(m * 3); let at = 8;
    for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++, at += 2) v[i * 9 + c] = b.getInt16(at, true) / 32767 * 2; for (let c = 3; c < 6; c++, at++) v[i * 9 + c] = b.getInt8(at) / 127; for (let c = 6; c < 9; c++, at++) v[i * 9 + c] = b.getUint8(at) / 255; } for (let i = 0; i < m * 3; i++, at += 2) f[i] = b.getUint16(at, true);
    this.mesh = this.G.mesh(v, [3, 3, 3], f); this.relief(v, f); this.ready = true;
  }
  /** A map of how high the skin is, so the worm can walk on it. */
  relief(v, f) {
    const N = 220, map = this.map = new Float32Array(N * N).fill(-1); this.N = N; const X = i => (v[i * 9] + 1.1) / 2.2 * N, Y = i => (v[i * 9 + 1] + 1.1) / 2.2 * N;
    for (let k = 0; k < f.length; k += 3) { const [a, b, c] = [f[k], f[k + 1], f[k + 2]], ax = X(a), ay = Y(a), bx = X(b), by = Y(b), cx = X(c), cy = Y(c), d = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(d) < 1e-9) continue;
      for (let y = max(0, floor(min(ay, by, cy))); y <= min(N - 1, max(ay, by, cy)); y++) for (let x = max(0, floor(min(ax, bx, cx))); x <= min(N - 1, max(ax, bx, cx)); x++) { const u = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / d, w = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / d, t = 1 - u - w; if (u < -.01 || w < -.01 || t < -.01) continue; const z = u * v[a * 9 + 2] + w * v[b * 9 + 2] + t * v[c * 9 + 2], i = y * N + x; if (z > map[i]) map[i] = z; } }
  }
  height(x, y) { const N = this.N, a = clamp((x + 1.1) / 2.2 * N, 0, N - 1.01), b = clamp((y + 1.1) / 2.2 * N, 0, N - 1.01), i = floor(a), j = floor(b), u = a - i, w = b - j, m = this.map, k = j * N + i; return (m[k] * (1 - u) + m[k + 1] * u) * (1 - w) + (m[k + N] * (1 - u) + m[k + N + 1] * u) * w; }
}
