// Where the reader's eye is. A view is a place on the sheet, a scale (pixels per em, as a power of two) and a lean back from straight above.
import { min, max, sin, cos, tan, log, hypot, exp, clamp, mix, ramp, ease } from './gl.js';
const FOV = .5;

export class View {
  constructor(sheet, foot) { this.sheet = sheet; this.foot = foot; this.at = { x: 0, y: 0, z: 4, tilt: 0 }; this.to = { ...this.at }; this.w = 1; this.h = 1; }
  size(w, h) {
    this.w = w; this.h = h; this.most = Math.log2(min(560, h * .7)); this.least = -3;
    // The whole sheet, with its title and the notes at its foot, as large as it goes.
    const s = this.sheet, top = -60, foot = this.foot, side = 14; let lo = -4, hi = 3; const lean = this.far = .6;
    for (let i = 0; i < 24; i++) { const z = (lo + hi) / 2; let a = top, b = foot; for (let j = 0; j < 22; j++) { const y = (a + b) / 2, v = { x: s.wide / 2, y, z, tilt: lean }; this.under(w / 2, 0, v)[1] - top > foot - this.under(w / 2, h, v)[1] ? b = y : a = y; } const y = (a + b) / 2, v = { x: s.wide / 2, y, z, tilt: lean }, u = this.under(0, h, v), t = this.under(0, 0, v); if (t[1] <= top && u[1] >= foot && this.under(0, h * .93, v)[0] <= -side) { lo = z; this.middle = y; } else hi = z; }
    this.least = lo;
  }
  /** Straight down to read, leaning back over the swell, and a little less from high up. */
  lean(z) { return mix(mix(this.far, .98, ramp(this.least, this.least + 1.8, z)), .3, ramp(Math.log2(17), Math.log2(60), z)); }
  /** Pixels per em when a column fills the screen, up to a comfortable size. */
  get reading() { return Math.log2(clamp(this.w / 34, 9, 24)); }
  hold(t) { const s = this.sheet; t.z = clamp(t.z, this.least, this.most); const fx = this.w / 2 ** t.z * .35, fy = this.h / 2 ** t.z * .35, k = ramp(this.least, this.least + 1, t.z); t.x = clamp(t.x, mix(s.wide / 2, min(s.wide / 2, fx - 20), k), mix(s.wide / 2, max(s.wide / 2, s.wide - fx + 20), k)); t.y = clamp(t.y, mix(this.middle, min(s.high / 2, fy - 40), k), mix(this.middle, max(s.high / 2, s.high - fy + 60), k)); }
  /** Follows where the reader has asked to go. While he zooms, the place under his pointer stays under it. */
  step(dt) {
    const { at, to } = this, P = this.pin; this.hold(to); to.tilt = this.lean(to.z);
    if (P) { at.z = ease(at.z, to.z, 9, dt); at.tilt = ease(at.tilt, to.tilt, 7, dt); const q = this.under(P.px, P.py); at.x += P.x - q[0]; at.y += P.y - q[1]; const keep = { ...at }; this.hold(keep); at.x = ease(at.x, keep.x, 14, dt); at.y = ease(at.y, keep.y, 14, dt); to.x = at.x; to.y = at.y; if (Math.abs(at.z - to.z) < .002 && Math.abs(at.tilt - to.tilt) < .002) this.pin = null; }
    else { at.x = ease(at.x, to.x, 9, dt); at.y = ease(at.y, to.y, 9, dt); at.z = ease(at.z, to.z, 6, dt); at.tilt = ease(at.tilt, to.tilt, 6, dt); }
  }
  zoom(by, px, py) { const [x, y] = this.pin && Math.hypot(this.pin.px - px, this.pin.py - py) < 3 ? [this.pin.x, this.pin.y] : this.under(px, py); this.to.z = clamp(this.to.z + by, this.least, this.most); this.pin = { px, py, x, y }; }
  /** Part of the way from one view to another. Far apart, it goes up for a look round on the way. */
  between(a, b, u) {
    const e = u * u * u * (u * (u * 6 - 15) + 10), far = Math.hypot(a.x - b.x, a.y - b.y), high = Math.log2(this.w * .8 / max(far, 1)), up = max(0, min(a.z, b.z) - max(high, this.least)), z = mix(a.z, b.z, e) - up * 4 * e * (1 - e);
    // move most where the scale is smallest, or the ground would rush by
    const s0 = 2 ** a.z, s1 = 2 ** b.z, k = Math.abs(a.z - b.z) < .05 || up > .5 ? e : (2 ** (-mix(a.z, b.z, e)) - 1 / s0) / (1 / s1 - 1 / s0); return { x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), z, tilt: up > .5 ? mix(mix(a.tilt, b.tilt, e), this.lean(z), 4 * e * (1 - e)) : mix(a.tilt, b.tilt, e) };
  }
  /** The matrices for the shaders. */
  camera() {
    const { x, y, z, tilt } = this.at, t = tan(FOV / 2), d = this.h / 2 / t / 2 ** z, s = sin(tilt), c = cos(tilt), eye = [x, y + d * s, d * c], f = [0, -s, -c], u = [0, -c, s], asp = this.w / this.h, near = max(.02, d * .02), far = d * 30, A = (far + near) / (far - near), B = -2 * far * near / (far - near), ed = v => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2];
    const v = new Float32Array(16), rows = [[1 / (t * asp), 0, 0, -eye[0] / (t * asp)], [...u.map(q => q / t), -ed(u) / t], [...f.map(q => q * A), -ed(f) * A + B], [...f, -ed(f)]]; rows.forEach((r, i) => r.forEach((q, j) => v[j * 4 + i] = q));
    return { eye, d, view: v, rays: new Float32Array([t * asp, 0, 0, 0, ...u.map(q => q * t), 0, ...f, 0]) };
  }
  /** The place on the sheet under a pixel. */
  under(px, py, of = this.at) {
    const t = tan(FOV / 2), d = this.h / 2 / t / 2 ** of.z, s = sin(of.tilt), c = cos(of.tilt), a = (px / this.w * 2 - 1) * t * this.w / this.h, b = (1 - py / this.h * 2) * t, rz = b * s - c, k = d * c / max(-rz, .02); return [of.x + a * k, of.y + d * s + (-b * c - s) * k];
  }
}
/** Seen from the light: a square of the sheet around a place, for the shadows. */
export function lamp(light, x, y, r) {
  const [a, b, c] = light, l = hypot(a, b), u = [-b / l, a / l, 0], v = [-c * a / l, -c * b / l, l], m = new Float32Array(16), o = [x, y, 0], dot = p => p[0] * o[0] + p[1] * o[1] + p[2] * o[2];
  [[...u.map(q => q / r), -dot(u) / r], [...v.map(q => q / r), -dot(v) / r], [...light.map(q => -q / (r * 1.6)), dot(light) / (r * 1.6)], [0, 0, 0, 1]].forEach((q, i) => q.forEach((w, j) => m[j * 4 + i] = w)); return m;
}
