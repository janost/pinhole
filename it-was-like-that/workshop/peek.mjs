// node peek.mjs out.png yaw pitch [leg]: sphere-traces the carving so it can be judged without a browser.
import { skull, jaw, leg, M, EYE } from './sdf.mjs'; import { execFileSync } from 'child_process';
const [out, yaw = 0, pitch = 0, what = 'head'] = process.argv.slice(2), W = 640, H = 520, px = Buffer.alloc(W * H * 3);
const f = what === 'leg' ? leg : (x, y, z) => { const a = skull(x, y, z), b = jaw(x, y, z); return a[0] < b[0] ? a : b; };
const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), rot = ([x, y, z]) => { const y1 = y * cp - z * sp, z1 = y * sp + z * cp; return [x * cy + z1 * sy, y1, -x * sy + z1 * cy]; };
const C = what === 'leg' ? [-.15, -.42, 0] : [.05, .05, 0], S = what === 'leg' ? 1.35 : 2.1, L = rot([-.4, .7, .6]), l = Math.hypot(...L);
for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
  const o = rot([(i - W / 2) / W * S, (H / 2 - j) / W * S, 2]).map((v, k) => v + C[k]), d = rot([0, 0, -1]); let t = 0, r, hit = false;
  for (let k = 0; k < 90 && t < 4; k++) { r = f(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t); if (r[0] < .0015) { hit = true; break; } t += r[0] * .8; }
  let c = [22, 24, 32];
  if (hit) { const p = o.map((v, k) => v + d[k] * t), e = .004, g = [0, 1, 2].map(k => { const a = [...p], b = [...p]; a[k] += e; b[k] -= e; return f(...a)[0] - f(...b)[0]; }), n = Math.hypot(...g), N = g.map(v => v / n);
    const cav = h => Math.max(0, Math.min(1, (h - f(p[0] + N[0] * h, p[1] + N[1] * h, p[2] + N[2] * h)[0]) / h)), ink = Math.min(1, cav(.02) * 1.3 + cav(.05) * .7 + cav(.1) * .35), dif = Math.max(0, (N[0] * L[0] + N[1] * L[1] + N[2] * L[2]) / l) * .75 + .3, rim = 1 - Math.abs(N[0] * d[0] + N[1] * d[1] + N[2] * d[2]);
    let k = Math.min(1.4, ink + (r[1] === M.EYE ? 0 : .5 * rim ** 4) + (r[1] === M.HORN || r[1] === M.HAIR ? .25 : 0) + (r[1] === M.TONGUE ? .3 : 0)); c = [3.2, 1.9, .5].map(s => 255 * Math.min(1, Math.exp(-k * s) * dif)); }
  c.forEach((v, k) => px[(j * W + i) * 3 + k] = v);
}
execFileSync('magick', ['ppm:-', out], { input: Buffer.concat([Buffer.from(`P6 ${W} ${H} 255\n`), px]) });
