// The map. Each sheet is a square of country, half the width of the one before, surveyed once and kept.
// Sheet n is 2^-n of the first, so a drive from orbit to a front door takes about eighty of them.
import { gl, program, use, texture, target, into, quad, ready } from './gl.js';
import { BITS, num } from './fixed.js';

export const SLOPE = .62;       // height = SLOPE x distance to the road, at every scale, which is why the mountains never run out
const BAIL = 1e4;
export const COAST = .46;       // how far the island goes on beyond the last road, in the units of c

const FRACTAL = `
uniform sampler2D orbitT; uniform int period, first, most; uniform vec2 centre, lead, home; uniform vec4 local; uniform float R, texel, sheet; uniform vec2 grid[6];
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
const float COAST = ${COAST}, LB = ${Math.log(BAIL).toFixed(6)}, TAU = 6.2831853;
vec2 cm(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 orb(int i) { return texelFetch(orbitT, ivec2(i & 1023, i >> 10), 0).xy; }
// The two big rooms, which would take for ever to walk across: distance in from the wall, or 0 outside.
float body(vec2 c) {
  vec2 s = vec2(1. - 4. * c.x, -4. * c.y); float a = length(s);                // w = 1 - sqrt(1 - 4c) is the unit disc inside the cardioid
  vec2 r = vec2(sqrt(max(.5 * (a + s.x), 0.)), 0); r.y = r.x > 1e-9 ? .5 * s.y / r.x : sqrt(a);
  vec2 w = vec2(1, 0) - r; float in1 = (1. - dot(w, w)) * .25 * length(r);
  return max(max(in1, .25 - length(c + vec2(1, 0))), 0.);
}
float hash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float hash(vec2 p) { return hash(vec3(p, 7.)); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// Drifts of snow. The octaves are fixed to the ground, not to the sheet, so a drift is still there when you get to it.
float drift(vec2 q) {
  float s = 0., w = 0., f = 1.;
  for (int k = 0; k < 6; k++) { vec2 p = grid[k] + q * f; vec2 i = floor(p), r = fract(p); r = r * r * (3. - 2. * r); float e = float((int(sheet) + k) & 7);
    #define N(a, b) hash(vec3(mod(i + vec2(a, b), 4096.), e))
    float a = k == 0 ? .3 : k == 5 ? .28 : k == 4 ? .55 : .8; s += a * (mix(mix(N(0, 0), N(1, 0), r.x), mix(N(0, 1), N(1, 1), r.x), r.y) - .5); w += a; f *= 2.; }
  return s / w * 3. + .5;
}
// Gullies run downhill, and downhill is along the external rays. w is a texel's width in angle.
float gully(float a, float v, float w) {
  float s = 0.; a += .35 * sin(TAU * v + a) ;
  s += (abs(sin(a * 1. + 1.)) - .5) * .9;
  s += (abs(sin(a * 2.5 + 1.3 * sin(a * 2.) + 2.)) - .5) * .42 * smoothstep(1.2, .3, w * 2.5);
  s += (abs(sin(a * 6. + 1.1 * sin(a * 3. + TAU * v))) - .5) * .19 * smoothstep(1.2, .3, w * 6.);
  s += (abs(sin(a * 13.5 + sin(a * 5. - TAU * v))) - .5) * .085 * smoothstep(1.2, .3, w * 13.5);
  return s;
}
void main() {
  vec2 q = gl_FragCoord.xy * texel - 1., dn = centre + q, dc = dn * R;   // dn is in sheet units from the house
  vec2 C = cm(dc / local.z, vec2(local.x, -local.y));
  vec2 dl = cm(lead, dn), D = lead, z = vec2(0), zp = vec2(0), Z; int m = first, n = first, bits = 0; float r2 = 0., E = first > 0 ? length(lead) / R : 1.;
  float room = body(home + dc) / R; if (local.z < R * 9e3) room = max(room, body(C * 1.003) * local.z / R);
  bool in_ = room > 0.;
  if (!in_) {
    Z = orb(m); z = Z + dl;
    for (; n < most; n++) {
      zp = z;
      D = 2. * cm(z, D) + vec2(R, 0);
      dl = cm(Z + z, dl) + dc;
      m++; if (m == period) m = 0;
      Z = orb(m); z = Z + dl; r2 = dot(z, z);
      bits = (bits << 1) | int(z.y > 0.);
      if (r2 > ${(BAIL * BAIL).toExponential()}) break;
      E *= 2. * sqrt(r2); if (E < 1e-5) { in_ = true; break; }   // squeezed towards a cycle: it is never getting out
      if (r2 < dot(dl, dl)) { dl = z; m = 0; Z = vec2(0); }
    }
  }
  if (in_ || n >= most) { o0 = vec4(0, -room, 0, 1); o1 = vec4(clamp(drift(q), 0., 1.), 0, 0, 0); return; }
  float a = sqrt(r2), L = log(a), d = clamp(a * L / length(D), texel * .002, 1e6), v = clamp(log2(L / LB), 0., .9999);
  float A = atan(z.y, z.x), B = atan(zp.y, zp.x), wA = texel * L / d, wB = wA * .5;   // wA: radians per texel
  float g = mix(gully(A, v, wA), gully(B, v, wB), smoothstep(0., 1., v));
  // Beyond the last road the land comes down again to the sea.
  float shore = d * R / COAST * (1. + .07 * g + .16 * sin(q.x * R * 7. + 2.6 * sin(q.y * R * 5. + 1.)) * sin(q.y * R * 6. + 2. * sin(q.x * R * 4.)) + .05 * sin(q.x * R * 23. + 2. * sin(q.y * R * 19.))); float h = ${SLOPE} * d * (1. + .15 * g) * (1. - smoothstep(.35, 1., shore));

  // Fields. Potential and angle make a grid that halves as it nears the road, as fields do. Big ones are split again until they look like fields.
  float px = d / texel;                                // distance to the road, in texels
  float code = float((bits >> 1) & 63), nn = float(n & 511);
  float want = max(log2(px * .16 / 15.), 0.), j = floor(want), part = smoothstep(.25, .9, want - j), tone = 0., hedge = 0., wood = 0., lamp = 0., grain = noise(gl_FragCoord.xy * .55 + sheet * 17.) * .6 + noise(gl_FragCoord.xy * 1.3 + sheet * 31.) * .4;
  for (float e = 0.; e < 2.; e++) {
    float rows = 3. * exp2(j + e), cols = 2. * exp2(j + e), u = (A / TAU + .5) * cols, row = floor(v * rows), col = floor(u);
    float k = hash(vec3(code * 7. + col, row + 13. * e, nn)), w = e < .5 ? 1. - part : part;
    vec2 f = vec2(fract(u), fract(v * rows)), size = vec2(TAU / cols * d / L, d * .6931 / rows) / texel, m = min(f, 1. - f) * size;
    float show = smoothstep(4., 12., min(size.x, size.y));
    tone += (k - .5) * show * w;
    hedge = max(hedge, max(smoothstep(1.5, .5, m.x), smoothstep(1.5, .5, m.y)) * show * step(.3, fract(k * 13.)) * (e < .5 ? 1. : part));
    float k2 = hash(vec3(code * 3. + floor(col * exp2(-e)), floor(row * exp2(-e)), nn));   // a wood keeps its place when its field is split
    wood += smoothstep(.70, .74, k2) * w;
    // One farm in some of the fields, with somebody in.
    float k3 = fract(k * 191.7); vec2 off = (f - .25 - .5 * vec2(fract(k * 31.), fract(k * 77.))) * size;
    lamp += step(.93, k3) * exp(-dot(off, off) / 1.2) * smoothstep(7., 14., min(size.x, size.y)) * w;
  }
  wood *= smoothstep(.3, .56, grain) * smoothstep(6., 40., px);
  // Down on the road the lamps are single points of light, so a town full of roads looks like a town and not like a blaze.
  vec2 cell = floor(gl_FragCoord.xy / 4.); float kl = hash(vec3(cell, sheet)); vec2 lp = gl_FragCoord.xy - (cell + .5) * 4. - 1.4 * (vec2(fract(kl * 71.), fract(kl * 37.)) - .5);
  float bulb = fract(kl * 13.7); lamp = max(lamp, step(.52, kl) * (.30 + .75 * bulb * bulb * bulb) * smoothstep(3.6, .8, px) * exp(-dot(lp, lp) * .95));
  o0 = vec4(h, shore > .5 ? shore * COAST / R : d, v, 0);
  if (shore > 1.) { hedge = wood = lamp = 0.; }
  o1 = vec4(clamp(.5 + tone * .5, 0., 1.), max(hedge * .85, wood), lamp, grain);
}`;

// Reads the fresh sheet and the coarser ones already filed, and works out what each point can see of the sky.
export const SUN_AZ = 2.45, MOON_AZ = -.62;
const SHADE = `
uniform sampler2D s0, s1; uniform sampler2DArray far; uniform float texel; uniform vec4 up[14]; uniform float layer[14]; uniform int ups;
layout(location = 0) out vec4 oH; layout(location = 1) out vec4 oN; layout(location = 2) out vec4 oP;
float H(vec2 q, float t) {
  int k = int(clamp(log2(t * 6.), 0., 13.));
  for (; k < ups; k++) { vec2 p = q * up[k].z + up[k].xy; if (max(abs(p.x), abs(p.y)) < .985) return textureLod(far, vec3(p * .5 + .5, layer[k]), 0.).r * up[k].w; }
  return 0.;
}
float horizon(vec2 q, float h0, vec2 u, float t, float grow, int n, float from) {
  float m = from;
  for (int i = 0; i < n; i++) { m = max(m, (H(q + u * t, t) - h0) / t); t *= grow; }
  return m;
}
void main() {
  ivec2 i = ivec2(gl_FragCoord.xy), N = textureSize(s0, 0) - 1;
  vec4 a = texelFetch(s0, i, 0), b = texelFetch(s1, i, 0);
  #define T(x, y) texelFetch(s0, clamp(i + ivec2(x, y), ivec2(0), N), 0).r
  vec2 g = vec2(T(1, 0) - T(-1, 0), T(0, 1) - T(0, -1)) / 2. / texel * .7 + vec2(T(2, 1) + T(2, -1) - T(-2, 1) - T(-2, -1), T(1, 2) + T(-1, 2) - T(1, -2) - T(-1, -2)) / 8. / texel * .3;
  vec2 q = gl_FragCoord.xy * texel - 1.;
  float h0 = a.r + texel * .4;
  vec2 us = vec2(cos(${SUN_AZ}), sin(${SUN_AZ})), um = vec2(cos(${MOON_AZ}), sin(${MOON_AZ}));
  // The first few texels come off this sheet, the rest off the coarser ones.
  float s = -9., m = -9.;
  for (int k = 1; k < 9; k++) { float r = float(k * k + 3 * k) * .5; ivec2 e = ivec2(round(us * r)), f = ivec2(round(um * r));
    s = max(s, (T(e.x, e.y) - h0) / (r * texel)); m = max(m, (T(f.x, f.y) - h0) / (r * texel)); }
  s = horizon(q, h0, us, .09, 1.32, 20, s); m = horizon(q, h0, um, .09, 1.32, 20, m);
  float ao = 0.;
  for (int k = 0; k < 6; k++) { float an = float(k) * 1.0472 + .3; ao += max(horizon(q, h0, vec2(cos(an), sin(an)), .02, 2.3, 7, 0.), 0.); }
  ao = 1. / (1. + ao / 6. * 1.5);
  vec3 n = normalize(vec3(-g.x, 1, -g.y));
  // In the smaller rooms the distance to the wall is found by feeling for it, a little way each way.
  float road = a.g;
  if (a.a > .5 && road == 0.) { road = 30.;
    for (int k = 0; k < 8; k++) { float an = float(k) * .7854 + .2; vec2 u = vec2(cos(an), sin(an));
      for (int e = 0; e < 5; e++) { float r = float((2 << e) - 1); vec4 f = texelFetch(s0, clamp(i + ivec2(round(u * r)), ivec2(0), N), 0); if (f.a < .5) { road = min(road, max(r - f.g / texel, .5)); break; } } }
    road *= -texel; }
  oH = vec4(a.r, road, 0, 0);
  oN = vec4(n.xz * .5 + .5, clamp(s * .5, 0., 1.), clamp(m * .5, 0., 1.));
  oP = vec4(b.r, b.g, b.b, ao);
}`;

/** Runs the same iteration as FRACTAL, in doubles, at an offset from the house. Returns [steps taken, distance to the road]. */
export function measure(house, dx, dy, most, from = null) {
  const o = house.orbit, p = house.period;
  let m = 0, x = 0, y = 0, Dx = 0, Dy = 0, n = 0, E = 1;
  if (from) { m = n = from.first; x = from.ax * dx - from.ay * dy; y = from.ax * dy + from.ay * dx; Dx = from.ax; Dy = from.ay; E = m ? Math.hypot(Dx, Dy) : 1; }
  for (; n < most; n++) {
    const Zx = o[2 * m], Zy = o[2 * m + 1], zx = Zx + x, zy = Zy + y;
    const ex = 2 * (zx * Dx - zy * Dy) + 1; Dy = 2 * (zx * Dy + zy * Dx); Dx = ex;
    const wx = Zx + zx, wy = Zy + zy, nx = wx * x - wy * y + dx; y = wx * y + wy * x + dy; x = nx;
    if (++m === p) m = 0;
    const qx = o[2 * m] + x, qy = o[2 * m + 1] + y, r = qx * qx + qy * qy;
    if (r > 1e8) { const a = Math.sqrt(r); return [n + 1, a * Math.log(a) / Math.hypot(Dx, Dy)]; }
    if ((E *= 2 * Math.sqrt(r)) < 1e-5) return [n, -1];
    if (r < x * x + y * y) { x = qx; y = qy; m = 0; }
  }
  return [most, 0];
}

/** How many of the first steps are the same for the whole sheet, and what they multiply an offset by. */
function headStart(house, reach) {
  const o = house.orbit; let ax = 0, ay = 0, n = 0;
  while (n < house.period - 1) {
    const zx = 2 * o[2 * n], zy = 2 * o[2 * n + 1], bx = zx * ax - zy * ay + 1, by = zx * ay + zy * ax;
    if (Math.hypot(bx, by) * reach > 1e-4 * Math.hypot(o[2 * n + 2], o[2 * n + 3])) break;
    ax = bx; ay = by; n++;
  }
  return { first: n, ax, ay };
}

const MOST = 8000;                // steps after which a point is taken to be indoors
export const FILED = 112;               // how many small copies of old sheets are kept, for the mountains they put on the skyline

export class Survey {
  /** N: sheet size in texels. keep: how many sheets are held at full size. */
  constructor(N, keep = 13) {
    this.N = N; this.keep = keep; this.sheets = new Map(); this.job = null; this.filed = new Map();
    this.H = texture(N, N, 'rg16f', { layers: keep });
    this.S = texture(N, N, 'rgba8', { layers: keep });
    this.P = texture(N, N, 'rgba8', { layers: keep });
    this.far = texture(256, 256, 'rg16f', { layers: FILED }); this.farS = texture(256, 256, 'rgba8', { layers: FILED }); this.farP = texture(256, 256, 'rgba8', { layers: FILED });
    this.t0 = texture(N, N, 'rgba32f', { filter: 'NEAREST' });
    this.t1 = texture(N, N, 'rgba8', { filter: 'NEAREST' });
    this.raw = target(this.t0, this.t1);
    // One pass cannot read some layers of an array while it writes another, so sheets are finished on loose paper and copied in.
    this.loose = [texture(N, N, 'rg16f'), texture(N, N, 'rgba8'), texture(N, N, 'rgba8')];
    this.desk = target(...this.loose); this.one = this.loose.map(t => target(t));
    this.farOut = Array.from({ length: FILED }, (_, i) => target([this.far, i], [this.farS, i], [this.farP, i]));
    this.fractal = program(FRACTAL); this.shade = program(SHADE);
    this.reduce = program(`uniform sampler2D a, b, c; layout(location = 0) out vec4 x; layout(location = 1) out vec4 y; layout(location = 2) out vec4 z;
      void main() { vec2 u = gl_FragCoord.xy / 256.; x = textureLod(a, u, 0.); y = z = vec4(0); for (int i = 0; i < 4; i++) { vec2 e = u + (vec2(i & 1, i >> 1) - .5) / 512.; y += textureLod(b, e, 0.) / 4.; z += textureLod(c, e, 0.) / 4.; } }`);
    this.budget = 1.5e8;        // iterations one draw may cost if every point in it is the worst one
  }
  /** False while the graphics card is still busy with the last slice. Nothing more is asked of it until it is done. */
  get idle() {
    if (!this.fence) return true;
    const done = gl.clientWaitSync(this.fence, 0, 0) !== gl.TIMEOUT_EXPIRED;
    if (done) { gl.deleteSync(this.fence); this.fence = null; }
    return done;
  }
  get compiled() { return ready(this.fractal) && ready(this.shade); }

  setHouse(house) {
    this.house = house;
    if (house.tex) return;
    const w = 1024, h = Math.ceil(house.period / w), data = new Float32Array(w * h * 2);
    data.set(house.orbit.subarray(0, 2 * house.period));
    house.tex = texture(w, h, 'rg32f', { filter: 'NEAREST', data });
    house.cx = num(house.x); house.cy = num(house.y);
  }

  /** Forgets every sheet finer than n, after a turning. */
  tearOff(n) {
    for (const m of [this.sheets, this.filed]) for (const k of m.keys()) if (k > n) m.delete(k);
    if (this.job && this.job.n > n) this.job = null;
  }

  /** Starts on sheet n, R wide, round a centre. */
  begin(n, centre, R, house = this.house) {
    this.setHouse(house);
    const dx = num(centre.x - house.x), dy = num(centre.y - house.y), head = headStart(house, Math.hypot(dx, dy) + R * 1.42);
    const counts = [], seen = [], G = 14;
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) {
      const [c, d] = measure(house, dx + R * ((i + Math.random()) / G * 2 - 1), dy + R * ((j + Math.random()) / G * 2 - 1), MOST, head);
      counts.push(c); if (d > 0) seen.push(c);
    }
    seen.sort((a, b) => a - b); const top = seen[seen.length - 1] || 500;
    const most = Math.min(MOST, Math.round(Math.max(top, seen[Math.floor(seen.length * .9)] * 1.6 || 0) * 1.25 + 200));
    const mean = Math.max(60, counts.reduce((s, c) => s + Math.min(c, most), 0) / counts.length - head.first);
    // Where this sheet's corner of the drift pattern starts, for each octave: whole cells, wrapped, and a fraction.
    const grid = []; for (let k = n; k < n + 6; k++) for (const x of [centre.x, centre.y]) { const cut = BigInt(BITS + 2 - k); grid.push(Number((x >> cut) & 4095n) + Number((x & ((1n << cut) - 1n)) >> (cut - 20n)) / 2 ** 20); }
    this.job = { n, centre, R, grid, head, most, mean, dx, dy, at: 0, shaded: 0, house, frames: 0 };
  }

  /** Does one slice of the current sheet. Returns the sheet once it is filed. */
  work(share = 1) {
    const j = this.job; if (!j || !this.idle) return null;
    const { N } = this, { house, R, head } = j; j.frames++;
    const strip = (t, at, rows, prog, u) => { into(t); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, at, N, rows); use(prog, u); quad(); gl.disable(gl.SCISSOR_TEST); this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); };
    if (j.at < N) {
      const rows = Math.max(1, Math.min(N - j.at, Math.floor(this.budget * share / ((j.most - head.first) * N))));
      strip(this.raw, j.at, rows, this.fractal, { orbitT: house.tex, period: house.period, first: head.first, most: j.most, centre: [j.dx / R, j.dy / R], lead: [head.ax * R, head.ay * R], home: [house.cx, house.cy],
        local: [Math.cos(house.turn), Math.sin(house.turn), house.size, 0], R, texel: 2 / N, sheet: j.n % 64, grid: j.grid });
      j.at += rows;
      return null;
    }
    if (j.shaded < N) {
      if (!j.up) {
        j.up = []; j.layer = [];
        for (let k = j.n - 1; k > j.n - 14 && this.filed.has(k); k--) {
          const s = this.filed.get(k);
          j.up.push(num(j.centre.x - s.centre.x) / s.R, num(j.centre.y - s.centre.y) / s.R, R / s.R, s.R / R); j.layer.push(k % FILED);
        }
        j.ups = j.layer.length; while (j.layer.length < 14) { j.up.push(0, 0, 0, 0); j.layer.push(0); }
      }
      const rows = Math.min(N - j.shaded, Math.max(16, Math.round(128 * share)));
      strip(this.desk, j.shaded, rows, this.shade, { s0: this.t0, s1: this.t1, far: this.far, texel: 2 / N, up: j.up, layer: j.layer, ups: j.ups });
      j.shaded += rows;
      return null;
    }
    const sheet = { n: j.n, centre: j.centre, R, layer: ((j.n % this.keep) + this.keep) % this.keep, most: j.most, mean: j.mean, frames: j.frames, born: performance.now() };
    [this.H, this.S, this.P].forEach((t, i) => {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.one[i].fbo);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(t.target, t.tex);
      gl.copyTexSubImage3D(t.target, 0, 0, 0, sheet.layer, 0, 0, N, N);
    });
    into(this.farOut[j.n % FILED]); use(this.reduce, { a: this.loose[0], b: this.loose[1], c: this.loose[2] }); quad();
    for (const [k, s] of this.sheets) if (s.layer === sheet.layer) this.sheets.delete(k);
    this.sheets.set(j.n, sheet); this.filed.set(j.n, { centre: j.centre, R, layer: j.n % FILED, born: -1e4 });
    this.job = null;
    return sheet;
  }
}
