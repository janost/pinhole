// For checking the wood. The page loads this only if its address ends in #eye:
//   #eye=0  paints the surfaces and how they move, instead of the grain      #eye=1  paints only the movement      #eye=2  leaves the picture alone
// Add "held" to stop the clock and step it by hand from the console: wood.step(1 / 60).
const SHOW = `uniform sampler2D uNow; uniform vec2 uRes; uniform int uMode; out vec4 o;
vec3 hue(float h) { return clamp(abs(fract(h + vec3(0, 2, 1) / 3.) * 6. - 3.) - 1., 0., 1.); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); vec4 m = texelFetch(uNow, p, 0), r = texelFetch(uNow, p + ivec2(1, 0), 0), u = texelFetch(uNow, p + ivec2(0, 1), 0); float f = uRes.y * 1.05, v = length(m.xy);
  vec3 n = normalize(vec3((m.w - r.w) * f / m.w, (m.w - u.w) * f / m.w, 1)), way = v > .001 ? hue(atan(m.y, m.x) / 6.2832 + .5) : vec3(1); float l = .25 + .75 * max(0., dot(n, normalize(vec3(-.4, .6, .7))));
  o = vec4(uMode == 0 ? l * mix(1., .45, clamp(m.w / 22., 0., 1.)) * (v > .001 ? .66 + .44 * way : vec3(1)) : v > .001 ? mix(vec3(.08), way, min(1., .35 + v * .4)) : vec3(.05), 1);
}`;
export function open(w) {
  const { G, grain } = w, gl = G.gl, P = G.program('eye', 'void main() { gl_Position = vec4(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1, 0, 1); }', SHOW), mode = parseInt(location.hash.split('=')[1]) || 0;
  w.show = m => { if (!G.ready()) return; G.bind(null); gl.disable(gl.DEPTH_TEST); G.use(P, { uNow: grain.now, uRes: [w.W, w.H], uMode: m }); G.sweep(); };
  /** Is every frame fair? Correlates each grain with its 58 nearest neighbours over n frames, `gap` steps apart. A fair coin gives a variance of 1. */
  w.fair = (n = 60, gap = 6) => {
    const { W, H } = w, px = new Uint8Array(W * H * 4), a = new Int8Array(W * H); let sum = 0, tests = 0, worst = 0, tone = 0;
    for (let k = 0; k < n; k++) {
      for (let j = 0; j < gap; j++) w.step(1 / 25); grain.paint([0, 0, 0], [1, 1, 1]); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); let s = 0; for (let i = 0; i < a.length; i++) s += a[i] = px[i * 4] > 127 ? 1 : -1; tone += s / Math.sqrt(a.length);
      for (let dy = 0; dy < 5; dy++) for (let dx = -6; dx <= 6; dx++) if (dy || dx > 0) { let c = 0, m = 0; for (let y = 0; y < H - dy; y++) for (let x = Math.max(0, -dx); x < W - Math.max(0, dx); x++, m++) c += a[y * W + x] * a[(y + dy) * W + x + dx]; const z = c / Math.sqrt(m); sum += z * z; tests++; worst = Math.max(worst, Math.abs(z)); }
    }
    return { frames: n, tests, variance: sum / tests, worst, toneBias: tone / Math.sqrt(n) };
  };
  if (mode < 2) w.paint = () => w.show(mode); globalThis.wood = w; w.held = /held/.test(location.hash);
}
