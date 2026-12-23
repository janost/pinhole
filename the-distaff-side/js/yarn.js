// The red thread: one plied yarn drawn through any list of points.
import { program, floats, refill } from './gl.js';
import { LIGHT } from './light.js';

const MAX = 2048, CUT = 10;
const VS = `
uniform sampler2D uPts; uniform mat4 uVP; uniform vec2 uPixel; uniform float uClose; ${LIGHT} out vec3 vP, vSide, vUp, vTo; out vec2 vC; out float vGlow, vSh; flat out float vR;
vec4 P(int i){ return texelFetch(uPts, ivec2(clamp(i, 0, ${MAX - 1}), 0), 0); }
vec3 spline(vec3 a, vec3 b, vec3 c, vec3 d, float t){ return b + .5 * t * (c - a + t * (2. * a - 5. * b + 4. * c - d + t * (3. * (b - c) + d - a))); }
void main(){
  int k = gl_InstanceID, seg = gl_VertexID >> 1; float side = float(gl_VertexID & 1) * 2. - 1., t = float(seg) / ${CUT}.; vec4 a = P(k - 1), b = P(k), c = P(k + 1), d = P(k + 2); vec4 e0 = texelFetch(uPts, ivec2(k, 1), 0), e1 = texelFetch(uPts, ivec2(k + 1, 1), 0);
  if (e0.y < 0. || min((uVP * vec4(b.xyz, 1.)).w, (uVP * vec4(c.xyz, 1.)).w) < uClose) { gl_Position = vec4(2, 2, 2, 1); return; } if (k == 0 || texelFetch(uPts, ivec2(max(k - 1, 0), 1), 0).y < 0.) a.xyz = b.xyz * 2. - c.xyz; if (e1.y < 0.) d.xyz = c.xyz * 2. - b.xyz;
  vec3 p = spline(a.xyz, b.xyz, c.xyz, d.xyz, t), q = spline(a.xyz, b.xyz, c.xyz, d.xyz, t + .02), dir = normalize(q - p + 1e-7), to = normalize(uEye - p); vec3 s = normalize(cross(dir, to)); float r = mix(e0.x, e1.x, t), px = r * uVP[1][1] / (uVP * vec4(p, 1.)).w / uPixel.y;
  r *= max(1., .8 / max(px, 1e-3)); vR = px; vP = p; vSide = s; vUp = to; vTo = dir; vC = vec2(mix(b.w, c.w, t), side * 2.); vGlow = mix(e0.z, e1.z, t); vSh = shadowAt(p + to * r * 2., to); gl_Position = uVP * vec4(p + s * side * r * 2. + to * r, 1.);
}`;
const FS = `
in vec3 vP, vSide, vUp, vTo; in vec2 vC; in float vGlow, vSh; flat in float vR; out vec4 o; ${LIGHT} uniform vec3 uYarn; uniform float uBeat;
void main(){
  float y = vC.y, a = abs(y), far = smoothstep(3., 1.2, vR), twist = vC.x * 5.5 + asin(clamp(y, -1., 1.)) * .55, ply = fract(twist) - .5, strand = fract(twist * 7. + y * .8);
  float hair = step(.93, hash2(floor(vec2(vC.x * 220. + y * 17. * (hash1(floor(vC.x * 24.)) - .3), 3.)) + uBeat * .01)) * smoothstep(2., 1., a); if (a > 1.02 && (hair < .3 || far > .5)) discard;
  float z = sqrt(max(0., 1. - y * y)); vec3 n = normalize(vSide * (y + (ply * -1.1) * (1. - far)) + vUp * z + vTo * ply * .8 * (1. - far)); float groove = mix(smoothstep(.5, .3, abs(ply)), .8, far);
  vec3 c = uYarn * (.3 + .85 * groove) * (.7 + .55 * strand), l = wool(c, n, vP, .5 + .5 * groove, vSh, .8); l += vec3(1.7, .34, .12) * vGlow * (.5 + groove); o = vec4(fold10(air(l, vP)), a > 1.02 ? .55 : 1.);
}`;

export function yarn(gl) {
  const p = program(gl, VS, FS, 'yarn'), pts = new Float32Array(MAX * 8), tex = floats(gl, MAX, 2, pts), empty = gl.createVertexArray(); let n = 0;
  return {
    clear() { n = 0; },
    // s runs along the yarn, in lengths of the twist
    add(x, y, z, s, r, glow = 0) { if (n >= MAX - 1) return; pts.set([x, y, z, s], n * 4); pts.set([r, 1, glow, 0], (MAX + n) * 4); n++; },
    cut() { if (n) pts[(MAX + n - 1) * 4 + 1] = -1; },
    draw(env, uBeat, uYarn = [0.46, 0.012, 0.018]) { if (n < 2) return; refill(gl, tex, 0, MAX, 2, pts); p.use().set(env).set({ uPts: tex, uYarn, uBeat }); gl.bindVertexArray(empty); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (CUT + 1) * 2, n - 1); },
  };
}
