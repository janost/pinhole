// Where the worm is. Its body lies along the spiral in the gap behind the front row, which on a real cochlea is called the tunnel of Corti.
import { TAU, PI, sin, cos, max, min, abs, floor, mix, clamp, ramp, ease, add, sub, cross, norm, dot, len, lerp } from './gl.js';
import { RINGS } from './worm.js';
const NECK = 70, BODY = .062, STEP = .1;

export class Worm {
  path = new Float32Array(RINGS * 12); on = true; loud = 0; coat = new Float32Array([.95, .12, .30, .10, .62, .66, .98, .62, .16]);
  head = { at: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], neck: [0, 0, -1], r: .1, look: [0, 0], sing: 0, lid: -.6, smile: .5, awake: 0 }; gaze = [0, 0]; blink = 3;
  /** A place on the spiral, `u` notes further in than the camera: where, how big things are there, and the floor below. */
  spot(S, u) {
    const sg = clamp(S.deep / .12, -1, 1), tower = ramp(0, 1, .5 - .5 * sg), v = u + S.phi, k = floor(v), f = ramp(.72, 1, v - k), s = 2 ** (-u / 12), z = S.deep * mix(2 ** (-(k - S.phi) / 12), 2 ** (-(k + 1 - S.phi) / 12), f), a = v * TAU / 12 + S.spin;
    const R = (mix(.655, .845, tower) + .012 * sin(u * 1.9 - S.beat * PI / 2)) * s, hump = max(0, sin(u * .8 - S.beat * PI / 2)) ** 3 * .03; return { p: [R * cos(a), R * sin(a), z + (BODY * .95 + hump) * s], s, z };
  }
  /** Lays the body out behind a head that sits `u` notes ahead, lifted by `lift` and turned to the camera. */
  crawl(S, o, dt) {
    const base = this.spot(S, o.u), next = this.spot(S, o.u + .3), dir = norm(sub(next.p, base.p)), cam = S.cam, s = base.s, H = this.head, t = S.beat * PI / 2;
    const R = BODY * s * o.size, sway = [.10 * sin(t * .5) * s, .06 * sin(t + .6) * s], at = add(add(add(base.p, [0, 0, 1], o.lift * s), cam.x, sway[0] + o.side * s), cam.y, sway[1] + o.rise * s);
    H.at = at; H.r = R; const y = norm(add(add(norm(sub(cam.eye, at)), cam.x, .16 * sin(t * .5 + 1) + o.turn), cam.y, .08 * sin(t))), up = add(cam.y, cam.x, .20 * sin(t * .5)), x = norm(cross(y, up)), z = cross(x, y); H.x = x; H.y = y; H.z = z;
    const end = add(add(at, z, -R * .55), y, -R * .35), out = norm(add(add([0, 0, 0], z, 1), y, .35)), L = len(sub(end, base.p)), p = this.path;
    let w = 0;
    for (let i = 0; i < RINGS; i++) {
      const j = i * 4; let q, r, fl;
      if (i < NECK) { const f = 1 - i / NECK, a = base.p, b = end, m = add(a, dir, L * .55), n = add(b, out, -L * .55), g = 1 - f; q = [0, 1, 2].map(c => g * g * g * a[c] + 3 * g * g * f * m[c] + 3 * g * f * f * n[c] + f * f * f * b[c]); r = mix(BODY * s, R * .74, ramp(.1, 1, f)); fl = base.z; w = i / NECK * L / s * 1.9; }
      else { const u = o.u - (i - NECK) * STEP, v = this.spot(S, u); q = v.p; r = BODY * v.s; fl = v.z; w += i > NECK ? STEP : 0; }
      p[j] = q[0]; p[j + 1] = q[1]; p[j + 2] = q[2]; p[j + 3] = r; const e = RINGS * 4 + j, h = RINGS * 8 + j; p[e] = i < NECK ? mix(0, cam.z[0], 1 - i / NECK) : 0; p[e + 1] = i < NECK ? mix(0, cam.z[1], 1 - i / NECK) : 0; p[e + 2] = 1; p[e + 3] = w; p[h] = fl;
    }
    this.face(S, o, dt);
  }
  /** Lays the body along a path over the ear: `way(d)` gives the place and the way up `d` from the start of it. */
  walk(S, o, dt) {
    const H = this.head, p = this.path, r = o.thick, cam = S.cam, A = o.way(o.at), B = o.way(o.at - r * 2), ahead = norm(sub(A.p, B.p)), look = norm(lerp(ahead, norm(sub(cam.eye, A.p)), o.peek)), R = r * 2.1, t = S.time * 2.2;
    H.r = R; H.at = add(add(A.p, A.n, r * (.6 + 2.1 * o.peek) + .10 * r * sin(t * 2)), ahead, r * .5); H.y = norm(add(look, A.n, .10)); const up = norm(lerp(A.n, cam.y, o.peek)); H.x = norm(cross(H.y, add(up, cam.x, .15 * sin(t) * o.peek))); H.z = cross(H.x, H.y); const nape = add(add(H.at, H.z, -R * .5), H.y, -R * .45); let w = 0;
    for (let i = 0; i < RINGS; i++) { const j = i * 4, d = o.at - i * o.long / RINGS, q = o.way(d), f = ramp(r * 7, 0, o.at - d), hump = max(0, sin(d * 21 + S.time * 5)) ** 2 * r * .55, c = lerp(add(q.p, q.n, r * .8 + hump), nape, f * f); w += o.long / RINGS / r * .16;
      p[j] = c[0]; p[j + 1] = c[1]; p[j + 2] = c[2]; p[j + 3] = r * (i > RINGS - 40 ? Math.sqrt(max(.0001, (RINGS - 1 - i) / 40)) : 1) * mix(1, 1.15, f); const e = RINGS * 4 + j; p[e] = q.n[0]; p[e + 1] = q.n[1]; p[e + 2] = q.n[2]; p[e + 3] = w; p[RINGS * 8 + j] = -9; }
    this.face(S, o, dt);
  }
  /** The face: eyes that follow the pointer, a mouth that sings. */
  face(S, o, dt) {
    const H = this.head, p = this.path, b = sub([p[16], p[17], p[18]], H.at), bl = len(b) || 1; H.neck = [dot(b, H.x) / bl, dot(b, H.y) / bl, dot(b, H.z) / bl];
    const g = o.gaze || [.25 * sin(S.time * .7), .1 * sin(S.time * .53)]; for (const i of [0, 1]) H.look[i] = this.gaze[i] = ease(this.gaze[i], clamp(g[i], -.75, .75), 9, dt);
    this.blink -= dt; if (this.blink < -.16) this.blink = 1.5 + 3.5 * abs(sin(S.time * 77)); H.lid = mix(o.lid, 1.15, this.blink < 0 ? sin(-this.blink / .16 * PI) : 0); H.sing = ease(H.sing, o.sing, 24, dt); H.smile = ease(H.smile, o.smile, 4, dt); H.awake = o.awake || 0; this.loud = o.loud;
  }
}
