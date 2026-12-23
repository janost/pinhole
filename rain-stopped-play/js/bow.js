// The rainbow, from first principles: throw parallel light at a sphere of water, once for every colour, and count
// where it comes out after one bounce and after two. Returns linear RGB against the angle from your shadow's head.
import { gl } from './gl.js';

export const BOW_FROM = 28, BOW_TO = 64; // degrees
const N = 512;

const lobe = (x, m, a, b) => Math.exp(-.5 * ((x - m) / (x < m ? a : b)) ** 2);
const xyz = l => [1.056 * lobe(l, 599.8, 37.9, 31) + .362 * lobe(l, 442, 16, 26.7) - .065 * lobe(l, 501.1, 20.4, 26.2), .821 * lobe(l, 568.8, 46.9, 40.5) + .286 * lobe(l, 530.9, 16.3, 31.1), 1.217 * lobe(l, 437, 11.8, 36) + .681 * lobe(l, 459, 26, 13.8)];

export function bowTexture() {
  const acc = new Float64Array(N * 3), white = [0, 0, 0];
  for (let l = 395; l <= 695; l += 5) {
    const n = 1.3199 + 6878 / l ** 2 - 1.132e9 / l ** 4 + 1.11e14 / l ** 6, c = xyz(l);
    for (let k = 0; k < 3; k++) white[k] += c[k];
    const bins = new Float64Array(N);
    for (let i = 0; i < 6000; i++) {
      const b = Math.sqrt((i + .5) / 6000), ti = Math.asin(b), tt = Math.asin(b / n);
      const rs = (Math.sin(ti - tt) / Math.sin(ti + tt)) ** 2, rp = (Math.tan(ti - tt) / Math.tan(ti + tt)) ** 2;
      for (const [th, w] of [[4 * tt - 2 * ti, r => (1 - r) ** 2 * r], [Math.PI + 2 * ti - 6 * tt, r => (1 - r) ** 2 * r * r]]) {
        const f = (th * 180 / Math.PI - BOW_FROM) / (BOW_TO - BOW_FROM) * N;
        if (f >= 0 && f < N) bins[f | 0] += (w(rs) + w(rp)) / 2 / Math.sin(th);
      }
    }
    // the sun is half a degree wide and the drops are not all the same size
    const s = .30 / (BOW_TO - BOW_FROM) * N, R = Math.ceil(s * 3);
    for (let i = 0; i < N; i++) {
      let a = 0, w = 0;
      for (let j = -R; j <= R; j++) { const g = Math.exp(-.5 * (j / s) ** 2); if (i + j >= 0 && i + j < N) { a += bins[i + j] * g; w += g; } }
      for (let k = 0; k < 3; k++) acc[i * 3 + k] += a / w * c[k];
    }
  }
  const out = new Float32Array(N * 4); let top = 0;
  for (let i = 0; i < N; i++) {
    const [X, Y, Z] = [0, 1, 2].map(k => acc[i * 3 + k] / white[k] * [.9505, 1, 1.089][k]);
    let c = [3.2406 * X - 1.5372 * Y - .4986 * Z, -.9689 * X + 1.8758 * Y + .0415 * Z, .0557 * X - .204 * Y + 1.057 * Z];
    const g = Math.min(...c); if (g < 0) c = c.map(v => v - g); // pull what a screen cannot show back into range
    c.forEach((v, k) => { out[i * 4 + k] = v; top = Math.max(top, v); });
  }
  for (let i = 0; i < out.length; i++) out[i] /= top;
  // keep the spectrum, lose the white glare it sits on
  for (let i = 0; i < N; i++) { const m = Math.min(out[i * 4], out[i * 4 + 1], out[i * 4 + 2]); for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.max(0, out[i * 4 + k] - m * .72) * 1.3; }
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, N, 1, 0, gl.RGBA, gl.FLOAT, out);
  for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
  return { tex: t, data: out };
}
export const BOW_GLSL = `
uniform sampler2D tBow;
vec3 bowAt(vec3 d){ float a=acos(clamp(dot(d,-SUN_A),-1.,1.))*180./PI; float u=(a-${BOW_FROM.toFixed(1)})/${(BOW_TO - BOW_FROM).toFixed(1)}; return textureLod(tBow,vec2(u,.5),0.).rgb*smoothstep(0.,.05,u)*smoothstep(1.,.95,u); }
`;
