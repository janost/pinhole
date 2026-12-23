// The soprano: nine hoops, a face bent out of brass wire, and whatever film they can hold between them.
import { gl, program, mesh, QUAD, V, TAU, clamp, mix, smooth, ease } from './gl.js';
import { Film, catenary, HOOPS } from './film.js';

// Hoops from neckline to hem: height, set-back, half-width, half-depth, bust, fold.
const REST = [
  [1.345, -.012, .178, .098, 0, 0], [1.228, .012, .158, .118, .2, 0], [1.09, .002, .122, .1, .03, 0], [.985, 0, .104, .086, 0, 0],
  [.875, -.03, .225, .215, 0, .012], [.7, -.075, .41, .415, 0, .022], [.48, -.125, .595, .62, 0, .03], [.24, -.185, .76, .82, 0, .036], [.012, -.25, .92, 1.0, 0, .042],
];
const WAIST = 3, radius = h => Math.sqrt(h[2] * h[3]);

// Isothermal coordinate of the resting film: equal steps in angle and in length/radius are square, so eddies stay round.
const profile = (() => {
  const pts = [];
  for (let i = 0; i < HOOPS - 1; i++) {
    const [a, b] = [REST[i], REST[i + 1]], d = a[0] - b[0], [A, z] = catenary(radius(a), radius(b), d);
    for (let k = i ? 1 : 0; k <= 24; k++) pts.push({ r: A * Math.cosh((k / 24 * d - z) / A), y: a[0] - k / 24 * d, hoop: k === 24 ? i + 1 : k ? -1 : 0, v: 0 });
  }
  for (let i = 1; i < pts.length; i++) pts[i].v = pts[i - 1].v + Math.hypot(pts[i].r - pts[i - 1].r, pts[i].y - pts[i - 1].y) / (.5 * (pts[i].r + pts[i - 1].r));
  const length = pts.at(-1).v;
  pts.forEach(p => p.v /= length);
  const at = x => { let i = 1; while (i < pts.length - 1 && pts[i].v < x) i++; const a = pts[i - 1], b = pts[i], t = clamp((x - a.v) / (b.v - a.v)); return [mix(a.r, b.r, t), mix(a.y, b.y, t)]; };
  const byHeight = y => { let i = 1; while (i < pts.length - 1 && pts[i].y > y) i++; const a = pts[i - 1], b = pts[i]; return mix(a.v, b.v, clamp((y - a.y) / (b.y - a.y))); };
  return { length, at, byHeight, v: pts.filter(p => p.hoop >= 0).map(p => p.v) };
})();

// Hands relative to the neckline (x is outward), wrist bend, then lean, bow, turn, head turn, nod, tilt.
const POSES = {
  clasp: { R: [.035, -.2, .24], L: [.015, -.215, .25], w: [.2, .2], b: [0, .02, 0, 0, 0, 0] },
  offer: { R: [.42, -.02, .3], L: [-.03, -.1, .17], w: [-.3, .3], b: [.05, .1, -.12, -.1, -.05, .06] },
  offerL: { R: [-.03, -.1, .17], L: [.44, 0, .28], w: [.3, -.3], b: [-.05, .1, .14, .16, -.08, -.06] },
  heart: { R: [-.03, -.09, .16], L: [-.05, -.13, .17], w: [.3, .3], b: [.02, .06, .05, .1, .12, .1] },
  brow: { R: [.05, .3, .1], L: [.5, -.12, -.06], w: [-.9, -.2], b: [.1, -.12, .16, .2, -.34, .16] },
  wide: { R: [.52, .06, .1], L: [.52, .08, .1], w: [-.4, -.4], b: [0, -.05, 0, 0, -.16, 0] },
  soar: { R: [.4, .4, .02], L: [.42, .38, .02], w: [-.35, -.35], b: [0, -.12, 0, 0, -.32, 0] },
  low: { R: [.46, -.32, .1], L: [.46, -.32, .1], w: [-.6, -.6], b: [0, .05, 0, 0, .06, 0] },
  point: { R: [.5, .22, .14], L: [-.02, -.16, .17], w: [0, .3], b: [.08, -.02, -.2, -.3, -.2, .05] },
  away: { R: [.36, .1, .34], L: [.36, .05, .34], w: [-1, -1], b: [0, -.1, .1, .4, .1, .1] },
  spent: { R: [.24, -.42, .12], L: [.24, -.42, .12], w: [.2, .2], b: [0, .06, 0, 0, .3, .08] },
};
// Mouth: half-width and half-opening for each vowel.
export const MOUTHS = { a: [.027, .029], e: [.032, .014], i: [.033, .008], o: [.018, .022], u: [.012, .014], '': [.022, .0025] };

const WIRE_VS = `
layout(location=0) in vec2 corner; layout(location=1) in vec4 p0; layout(location=2) in vec4 p1; layout(location=3) in vec4 p2; layout(location=4) in vec4 p3;
uniform mat4 uVP; uniform vec3 uEye; uniform float uPixel; out vec3 N, S, P; out float s, w;
void main(){
  if(p1.w<=0.||p2.w<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  bool end=corner.y>0.; vec3 p=end?p2.xyz:p1.xyz, d=p2.xyz-p1.xyz;
  vec3 t=normalize(end?(p3.w>0.?p3.xyz-p1.xyz:d):(p0.w>0.?p2.xyz-p0.xyz:d));
  vec3 v=uEye-p; float dist=length(v), px=uPixel*dist; v/=dist; S=normalize(cross(t,v)); N=v;
  float r=end?p2.w:p1.w; w=r/px; r=max(r,px*.7); s=corner.x*(r+px)/r; P=p+S*corner.x*(r+px); gl_Position=uVP*vec4(P,1.);
}`;
const WIRE_FS = `
uniform samplerCube uEnv; uniform vec3 uEye, uTint; uniform float uGlow; in vec3 N,S,P; in float s,w; out vec4 o;
void main(){
  float a=clamp((1.-abs(s))*max(w,.7)+.5,0.,1.)*min(1.,w/.7+.25), c=clamp(s,-1.,1.)*smoothstep(.7,2.4,w); // too thin to resolve its own roundness: shade it flat
  vec3 n=normalize(S*c+N*sqrt(1.-c*c)), R=reflect(normalize(P-uEye),n);
  vec3 e=textureLod(uEnv,R,2.).rgb*1.1+textureLod(uEnv,n,5.).rgb*.7;
  o=vec4(uTint*e*(1.+uGlow)+vec3(.02,.012,.006),a); if(a<.02) discard;
}`;

const MAX_POINTS = 4200;

export class Diva {
  constructor() {
    this.film = new Film(profile.v, profile.at, profile.length);
    this.body = [0, .02, 0, 0, 0, 0]; this.bodyV = this.body.map(() => 0);
    this.hands = { R: [.035, -.2, .24, .2], L: [.015, -.215, .25, .2] }; this.handsV = { R: [0, 0, 0, 0], L: [0, 0, 0, 0] };
    this.chain = Array.from({ length: HOOPS - 1 - WAIST }, () => ({ x: 0, z: 0, vx: 0, vz: 0 }));
    this.pose = 'clasp'; this.mouth = [.022, .0025]; this.lids = 0; this.breath = 0; this.time = 0; this.stiff = 9;
    this.pts = new Float32Array(MAX_POINTS * 4); this.n = 0;
    this.wire = program('wire', WIRE_VS, WIRE_FS);
    // Consecutive points double as segment ends, so one buffer feeds four attributes at different offsets.
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, QUAD, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); gl.bufferData(gl.ARRAY_BUFFER, this.pts.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, 16, i * 16); gl.vertexAttribDivisor(i + 1, 1); }
    // Sleeves, wings and head: grids rebuilt every frame.
    this.grids = [[26, 40], [26, 40], [26, 64], [26, 64], [26, 44]].map(([a, b]) => ({ a, b }));
    const index = []; let base = 0;
    for (const g of this.grids) { g.base = base; for (let i = 0; i < g.a; i++) for (let j = 0; j < g.b; j++) { const k = base + i * (g.b + 1) + j, l = k + g.b + 1; index.push(k, l, k + 1, k + 1, l, l + 1); } base += (g.a + 1) * (g.b + 1); }
    this.verts = new Float32Array(base * 9); this.parts = mesh(this.verts, [3, 3, 3], { index: new Uint32Array(index), dynamic: true });
    this.u = { uC: new Float32Array(HOOPS * 4), uX: new Float32Array(HOOPS * 4), uZ: new Float32Array(HOOPS * 4), uK: new Float32Array(HOOPS * 4) };
    this.pearls = [];
  }
  get programs() { return [...this.film.programs, this.wire]; }

  spring(x, v, target, k, dt) { for (let i = 0; i < target.length; i++) { v[i] += ((target[i] - x[i]) * k * k - v[i] * 1.7 * k) * dt; x[i] += v[i] * dt; } }

  /** Moves the body. `s`: voice level, vowel, note pitch 0..1, breath 0..1. */
  update(dt, s) {
    dt = Math.min(dt, .033); this.time += dt; const t = this.time, p = POSES[this.pose] ?? POSES.clasp, life = s.dead ? 0 : 1;
    const idle = [Math.sin(t * .61) * .016, Math.sin(t * .83 + 1) * .012, Math.sin(t * .37) * .05, Math.sin(t * .47 + 2) * .09, Math.sin(t * .71) * .04, Math.sin(t * .53 + 4) * .04].map(x => x * life);
    this.spring(this.body, this.bodyV, p.b.map((b, i) => b + idle[i] + (i === 4 ? -s.voice * .16 : 0)), 3.4, dt);
    for (const side of 'RL') this.spring(this.hands[side], this.handsV[side], [...p[side], p.w[side === 'R' ? 0 : 1]].map((x, i) => x + life * Math.sin(t * (.9 + i * .23) + (side === 'R' ? 0 : 2)) * .012 + (i === 1 ? s.voice * .035 : 0)), 3, dt);
    this.breath = ease(this.breath, s.breath, 5, dt);
    const m = MOUTHS[s.vowel] ?? MOUTHS[''], open = clamp(s.voice * 1.5, .5, 1.25);
    this.mouth[0] = ease(this.mouth[0], m[0], 16, dt); this.mouth[1] = ease(this.mouth[1], s.vowel ? m[1] * open : m[1], 16, dt);
    this.lids = ease(this.lids, s.lids, 5, dt);
    // Skirt hoops hang from the one above and arrive late.
    const [lean, bow, turn] = this.body, sway = [lean * .35 + Math.sin(t * .61) * .012 * life, bow * .3 + Math.sin(t * .4) * .008 * life];
    this.waist = [sway[0], REST[WAIST][0] + this.breath * .006, sway[1]];
    this.chain.forEach((c, j) => {
      const w = 1 - (j + 1) / this.chain.length, k = 6.5 - j * .7, wind = life * .006 * j;
      c.vx += ((sway[0] * w + turn * .0 + Math.sin(t * .9 - j * .7) * wind + (s.push?.[0] ?? 0) * j * .02 - c.x) * k * k - c.vx * k * .5) * dt; c.x += c.vx * dt;
      c.vz += ((sway[1] * w + Math.cos(t * .7 - j * .6) * wind - c.z) * k * k - c.vz * k * .5) * dt; c.z += c.vz * dt;
    });
    this.build(s);
  }

  // ── wire ──
  start() { const i = this.n++ * 4; this.pts[i + 3] = -1; }
  pt(p, r) { if (this.n >= MAX_POINTS - 4) return; const i = this.n++ * 4; this.pts[i] = p[0]; this.pts[i + 1] = p[1]; this.pts[i + 2] = p[2]; this.pts[i + 3] = r; }
  line(n, f, r) { this.start(); for (let i = 0; i <= n; i++) this.pt(f(i / n, i), r); }
  /** A smooth curve through the given points. */
  bend(ps, n, r, map = p => p) {
    this.start(); const L = ps.length - 1;
    for (let i = 0; i <= n; i++) {
      const x = Math.min(i / n * L, L - 1e-4), k = x | 0, t = x - k, a = ps[Math.max(0, k - 1)], b = ps[k], c = ps[k + 1], d = ps[Math.min(L, k + 2)];
      this.pt(map(b.map((_, j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))), r);
    }
  }

  build(s) {
    this.n = 0; this.pearls.length = 0; this.start();
    const [lean, bow, turn, hy, hp, hr] = this.body, br = this.breath, t = this.time;
    const up = V.norm([-lean, 1, bow]), cy = Math.cos(turn), sy = Math.sin(turn);
    let f = V.norm(V.sub([sy, 0, cy], V.mul(up, V.dot([sy, 0, cy], up)))), r = V.cross(up, f);
    const hoops = REST.map((h, i) => {
      if (i <= WAIST) return { c: V.mad(V.mad(this.waist, up, (h[0] - REST[WAIST][0]) * (1 + br * .012)), f, h[1]), X: V.mul(r, h[2] * (1 + br * (i < 2 ? .045 : 0))), Z: V.mul(f, h[3] * (1 + br * (i < 2 ? .08 : 0))), bust: h[4], fold: h[5] };
      const c = this.chain[i - WAIST - 1], q = i > WAIST + 1 ? this.chain[i - WAIST - 2] : { x: this.waist[0], z: this.waist[2] }, d = REST[i - 1][0] - h[0], a = turn * (1 - (i - WAIST) / 6) * .8;
      const u = V.norm([(q.x - c.x) * .6, d, (q.z - c.z) * .6]), F = V.norm(V.sub([Math.sin(a), 0, Math.cos(a)], V.mul(u, V.dot([Math.sin(a), 0, Math.cos(a)], u)))), swell = 1 + br * .02 * (i - WAIST);
      return { c: [c.x, h[0], c.z + h[1]], X: V.mul(V.cross(u, F), h[2] * swell), Z: V.mul(F, h[3] * swell), bust: h[4], fold: h[5] };
    });
    hoops.forEach((h, i) => {
      this.u.uC.set([...h.c, profile.v[i]], i * 4); this.u.uX.set([...h.X, h.fold], i * 4); this.u.uZ.set([...h.Z, h.bust], i * 4);
      if (i < HOOPS - 1) { const n = hoops[i + 1], r0 = V.len(h.X), r1 = V.len(n.X), d = Math.max(.02, h.c[1] - n.c[1]), [a, z] = catenary(r0, r1, d); this.u.uK.set([a, z, d, i < WAIST ? .1 : .3], i * 4); }
    });
    // Same curve as the shader, evaluated at a hoop.
    const ring = (h, i, a) => {
      const v = profile.v[i], c = h.c, X = h.X, Z = h.Z; let k = 1 + h.fold * (Math.cos(a * 13 + v * 4) + .5 * Math.cos(a * 7 - v * 3 + t * .35));
      if (h.bust) { const l1 = Math.sin(a * .5 - .27) / .18, l2 = Math.sin(a * .5 + .27) / .18; k += h.bust * (Math.exp(-l1 * l1) + Math.exp(-l2 * l2)); }
      const x = Math.sin(a) * k, z = Math.cos(a) * k; return [c[0] + X[0] * x + Z[0] * z, c[1] + X[1] * x + Z[1] * z, c[2] + X[2] * x + Z[2] * z];
    };
    hoops.forEach((h, i) => this.line(i < 5 ? 56 : i < 7 ? 110 : 170, x => ring(h, i, x * TAU), i > 7 ? .0085 : i < 4 ? .0045 : .0055));
    // Four tapes carry the skirt.
    for (const a of [.8, -.8, 2.35, -2.35]) this.bend(hoops.slice(WAIST).map((h, i) => ring(h, i + WAIST, a)), 40, .0028);

    // ── arms ──
    const top = hoops[0].c, arms = {};
    for (const side of 'RL') {
      const g = side === 'R' ? 1 : -1, H = this.hands[side], S = V.add(V.mad(top, r, g * .176), V.mul(up, -.012));
      let T = V.add(top, V.add(V.mul(r, g * H[0]), V.add(V.mul(up, H[1]), V.mul(f, H[2])))), d = V.sub(T, S), L = V.len(d);
      const A = .285, B = .27, max = (A + B) * .985; if (L > max) { T = V.mad(S, d, max / L); d = V.sub(T, S); L = max; }
      const dir = V.mul(d, 1 / L), x = (A * A - B * B + L * L) / (2 * L), hgt = Math.sqrt(Math.max(0, A * A - x * x));
      let pole = V.add(V.mul(r, g * .75), V.add(V.mul(up, -.65), V.mul(f, -.35))); pole = V.norm(V.mad(pole, dir, -V.dot(pole, dir)));
      const E = V.mad(V.mad(S, dir, x), pole, hgt), at = u => u < .36 ? V.mix(S, E, u / .5) : u > .64 ? V.mix(E, T, (u - .5) / .5) : (() => { const k = (u - .36) / .28, a = V.mix(S, E, .72), b = V.mix(E, T, .28); return V.mix(V.mix(a, E, k), V.mix(E, b, k), k); })();
      const fore = V.norm(V.sub(T, E)); arms[side] = { g, S, E, T, at, fore, pole };
      const R = u => { const K = [[0, .05], [.1, .083], [.26, .1], [.44, .068], [.56, .056], [.78, .037], [1, .025]]; let i = 1; while (i < K.length - 1 && K[i][0] < u) i++; return mix(K[i - 1][1], K[i][1], smooth(K[i - 1][0], K[i][0], u)); };
      const frame = u => { const p = at(u), q = V.norm(V.sub(at(Math.min(1, u + .02)), at(Math.max(0, u - .02)))), a = V.norm(V.cross(q, V.norm(V.add(pole, [.01, .02, .03])))); return [p, a, V.cross(q, a)]; };
      const puff = u => 1 + .16 * br * Math.sin(Math.PI * clamp(u / .5));
      this.grid(side === 'R' ? 0 : 1, u => { const [p, a, b] = frame(u), K = R(u) * puff(u); return (v, o) => { const k = K * (1 + .03 * Math.sin(v * TAU * 5 + t)), c = Math.cos(v * TAU * g) * k, n = Math.sin(v * TAU * g) * k; for (let j = 0; j < 3; j++) o[j] = p[j] + a[j] * c + b[j] * n; o[3] = v; o[4] = .04 + .3 * u; o[5] = .05 + .3 * u; }; });
      for (const u of [.02, .26, .53, .99]) { const [p, a, b] = frame(u), k = R(u) * (u < .1 || u > .9 ? 1 : 1.01); this.line(28, x => V.mad(V.mad(p, a, Math.cos(x * TAU) * k), b, Math.sin(x * TAU) * k), .0036); }
      this.line(26, u => { const [p, a, b] = frame(u); return V.mad(p, b, -R(u) * .98); }, .0032);
      // Hand: five wires.
      const side3 = V.norm(V.cross(fore, V.norm(V.add(V.mul(up, .8), V.mul(f, .5))))), palm = V.cross(side3, fore), bend = H[3];
      for (let k = 0; k < 5; k++) {
        const thumb = k === 4, sp = thumb ? -1.3 : (k - 1.5) * .42, len = thumb ? .055 : [.088, .096, .092, .078][k], curl = (thumb ? .1 : .22) + .1 * k + br * .05;
        const p = u => { const a = bend * Math.min(1, u * 1.7) + curl * u * u * 1.6, o = V.mad(V.mul(fore, Math.cos(a) * u * len), palm, -Math.sin(a) * u * len); return V.mad(V.mad(T, o, 1), side3, g * sp * len * (.12 + u * .62)); };
        this.line(9, p, .0032);
      }
    }

    // ── wings: a film between each arm and the skirt, like Loïe Fuller's ──
    const back = ring(hoops[WAIST], WAIST, Math.PI);
    for (const side of 'RL') {
      const { g, S, T, at } = arms[side], hoop = hoops[HOOPS - 1], reach = V.len(V.sub(T, S)), ha = g * mix(2.5, 1.75, smooth(.2, .5, reach)), hem = ring(hoop, HOOPS - 1, ha);
      const bow = V.norm([g, .15, -.3]), open = smooth(.25, .5, reach), out = u => V.add(V.mix(T, hem, u), V.mul(bow, Math.sin(u * Math.PI) * (.05 + .34 * open) + Math.sin(u * TAU * 2.5 - t * 1.3) * .035 * open));
      const low = u => { const x = u * (HOOPS - 1 - WAIST), i = Math.min(HOOPS - 2 - WAIST, x | 0); return V.mix(ring(hoops[WAIST + i], WAIST + i, mix(g * Math.PI, ha, u)), ring(hoops[WAIST + i + 1], WAIST + i + 1, mix(g * Math.PI, ha, u)), x - i); };
      const root = V.mad(S, f, -.05), S0 = at(0), nv = this.grids[2].b, edge = Array.from({ length: nv + 1 }, (_, j) => out(j / nv));
      this.grid(side === 'R' ? 2 : 3, u => {
        const A = at(u), B = low(u), hem1 = Math.sin(u * Math.PI);
        return (v, o) => {
          const E = edge[Math.round(v * nv)], sv = Math.sin(v * Math.PI), w = hem1 * sv * (.12 + .05 * Math.sin(t * 1.1 + u * 5)) + u * Math.sqrt(Math.max(0, sv)) * open * (.05 * Math.sin(v * 17 - t * 1.3 + u * 2) + .028 * Math.sin(v * 31 + t * 1.7 - u * 4));
          for (let j = 0; j < 3; j++) { const c0 = root[j] + (back[j] - root[j]) * v, k0 = S0[j] + (back[j] - S0[j]) * v, k1 = T[j] + (hem[j] - T[j]) * v; o[j] = A[j] + (B[j] - A[j]) * v + c0 + (E[j] - c0) * u - k0 - (k1 - k0) * u + (j === 0 ? g * .2 * w : j === 2 ? -w : 0); }
          o[3] = .5 + g * (.12 + u * .3); o[4] = clamp(.42 + .5 * v, .02, .97); o[5] = clamp(profile.byHeight(o[1]) * .72 + .28 * smooth(0, 1, v) + .02, .02, 1);
        };
      });
      this.line(40, out, .0042);
    }

    // ── head ──
    const neck = V.mad(top, up, .012), cyh = Math.cos(hy), syh = Math.sin(hy), F0 = V.add(V.mul(f, cyh), V.mul(r, syh)), R0 = V.cross(up, F0);
    const F1 = V.norm(V.mad(F0, up, -Math.tan(hp * .9))), U1 = V.cross(F1, R0), Rx = V.add(V.mul(R0, Math.cos(hr)), V.mul(U1, Math.sin(hr))), U = V.cross(F1, Rx), F = F1;
    const C = V.mad(V.mad(V.mad(neck, up, .145), U, .115), F, .012), a = .104, b = .136, c = .112, L = p => V.add(C, V.add(V.mul(Rx, p[0]), V.add(V.mul(U, p[1]), V.mul(F, p[2]))));
    this.head = C; this.face = F;
    this.grid(4, u => { const th = u * Math.PI, x = Math.sin(th) * a * (u > .5 ? 1 - .17 * smooth(.45, 1, u) : 1), y = Math.cos(th) * b, z = Math.sin(th) * c; return (v, o) => { const X = Math.sin(v * TAU) * x, Z = Math.cos(v * TAU) * z; for (let j = 0; j < 3; j++) o[j] = C[j] + Rx[j] * X + U[j] * y + F[j] * Z; o[3] = v; o[4] = .03 + .12 * u; o[5] = .02 + .12 * u; }; });
    const skin = (x, y, lift = 0) => { const jaw = 1 - .15 * smooth(0, -.11, y), k = Math.max(.02, 1 - (x / (a * jaw)) ** 2 - (y / b) ** 2); return [x, y, Math.sqrt(k) * c + .002 + lift]; };
    const face = (ps, n, w) => this.bend(ps.map(p => skin(p[0], p[1], p[2] ?? 0)), n, w, L);
    // One unbroken wire for the brow and nose.
    face([[-.074, .022], [-.055, .046], [-.03, .046], [-.013, .03, .006], [-.006, .008, .012], [-.004, -.014, .024], [.0035, -.03, .034], [.015, -.037, .022], [.013, -.044, .012], [0, -.043, .016], [-.013, -.038, .01]], 54, .0034);
    face([[.02, .04, .002], [.036, .05], [.058, .046], [.076, .022]], 18, .0034);
    for (const g of [-1, 1]) {
      const o = mix(-.007, .011, this.lids), e = [[.017, .006], [.027, .006 + o * .9], [.04, .006 + o * 1.15], [.054, .006 + o * .7], [.064, .004]];
      face(e.map(p => [g * p[0], p[1], .002]), 18, .0031);
      if (this.lids > .25) { face([[.018, .005], [.03, -.003], [.045, -.003], [.063, .004]].map(p => [g * p[0], p[1], .002]), 14, .0022); this.line(14, x => L(skin(g * .041 + Math.cos(x * TAU) * .0062, .006 + Math.sin(x * TAU) * .0062 * Math.min(1, this.lids * 1.3), .003)), .0028); }
      for (const k of [2, 3, 4]) face([[g * e[k][0], e[k][1], .003], [g * (e[k][0] + .004 * (k - 1)), e[k][1] + mix(-.012, .013, this.lids), .012]], 3, .0018);
      // Ear, ringlet, drop.
      this.bend([[.1, .012, .01], [.112, .022, -.004], [.11, -.006, -.008], [.1, -.02, .002]].map(p => [g * p[0], p[1], p[2]]), 12, .0028, L);
      this.line(60, x => L([g * (.112 + .012 * x) + Math.cos(x * TAU * 5) * .013, .055 - x * .2, -.012 + Math.sin(x * TAU * 5) * .013 + x * .02]), .0026);
      this.pearls.push([...L([g * .103, -.045, .012]), .0135]);
    }
    const [mw, mo] = this.mouth, my = -.074;
    this.line(36, x => { const q = x * TAU, X = Math.cos(q), Y = Math.sin(q); return L(skin(X * mw * 1.12, my + (Y > 0 ? Y * (mo + .007) - .0045 * Math.exp(-((X / .2) ** 2)) : Y * (mo + .0095)), .006)); }, .0036);
    if (mo > .005) this.line(26, x => L(skin(Math.cos(x * TAU) * mw * .8, my + Math.sin(x * TAU) * mo * .92, .003)), .0024); else face([[-mw, my], [0, my - .001, .006], [mw, my]], 12, .0024);
    // Hair: waves drawn back into a coil, then a tiara of bubbles.
    for (let k = -3; k <= 3; k++) this.bend([[k * .03, .088 - Math.abs(k) * .017, .078 - Math.abs(k) * .016], [k * .037, .13 - Math.abs(k) * .011, .066], [k * .032, .162 - Math.abs(k) * .008, .012], [k * .012, .168, -.035]], 18, .003, L);
    this.line(150, x => { const q = x * TAU * 5.5, R = .066 * (1 - .62 * x) + .006 * Math.sin(q * 5); return L([Math.cos(q) * R, .15 + x * .1, -.042 + Math.sin(q) * R * .9]); }, .0036);
    this.line(40, x => { const q = (x - .5) * 2.7; return L([Math.sin(q) * .098, .1 + .034 * Math.cos(q), Math.cos(q) * .084 + .008]); }, .0036);
    this.start(); for (let k = 0; k <= 14; k++) { const q = (k / 14 - .5) * 2.7, y = k % 2 ? .034 + .026 * Math.cos(q * 1.1) : 0, p = L([Math.sin(q) * .098, .1 + .034 * Math.cos(q) + y, Math.cos(q) * .084 + .008]); this.pt(p, .0026); if (k % 2) this.pearls.push([...V.mad(p, U, .009), .0075 + .004 * Math.cos(q)]); }
    // Neck and choker.
    for (const [h, w] of [[.03, .05], [.066, .043], [.074, .043], [.082, .043]]) this.line(26, x => V.add(V.mad(V.mix(neck, V.mad(C, U, -.12), h / .16), up, h * .35), V.add(V.mul(r, Math.sin(x * TAU) * w), V.mul(f, Math.cos(x * TAU) * w))), .003);
    for (const g of [-1, 1]) this.bend([V.mad(V.mad(top, r, g * .16), up, .006), V.mad(V.mad(neck, r, g * .07), up, .018), V.mad(V.mad(neck, r, g * .046), up, .08), V.mad(V.mad(V.mad(C, U, -.095), Rx, g * .05), F, -.02)], 18, .0034);
    for (let k = -5; k <= 5; k++) { const q = k * .235; this.pearls.push([...V.add(V.mad(top, up, .03 - .012 * Math.cos(q)), V.add(V.mul(r, Math.sin(q) * .1), V.mul(f, Math.cos(q) * .088 + .004))), .0088 + .0035 * Math.cos(q)]); }

    this.normals(); this.parts.set(this.verts);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf); this.start(); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.pts, 0, this.n * 4);
  }

  /** Fills one mesh. `row(u)` prepares a line of it and returns (v, out) → position, place in the film's texture, height. */
  grid(id, row) {
    const g = this.grids[id], o = this.point ??= new Float64Array(6), V = this.verts; let k = g.base * 9;
    for (let i = 0; i <= g.a; i++) { const f = row(i / g.a); for (let j = 0; j <= g.b; j++) { f(j / g.b, o); V[k] = o[0]; V[k + 1] = o[1]; V[k + 2] = o[2]; V[k + 6] = o[3]; V[k + 7] = o[4]; V[k + 8] = o[5]; k += 9; } }
  }
  normals() {
    const v = this.verts;
    for (const [id, g] of this.grids.entries()) for (let i = 0; i <= g.a; i++) for (let j = 0; j <= g.b; j++) {
      const at = (x, y) => (g.base + x * (g.b + 1) + y) * 9, wrap = id < 2 || id === 4;
      const a = at(Math.max(0, i - 1), j), b = at(Math.min(g.a, i + 1), j), c = at(i, wrap && j === 0 ? g.b - 1 : Math.max(0, j - 1)), d = at(i, wrap && j === g.b ? 1 : Math.min(g.b, j + 1));
      const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[d] - v[c], wy = v[d + 1] - v[c + 1], wz = v[d + 2] - v[c + 2];
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz) || 1, o = at(i, j); v[o + 3] = nx / l; v[o + 4] = ny / l; v[o + 5] = nz / l;
    }
  }

  drawWire(common, tint = [1, .78, .5], glow = 0) {
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST);
    this.wire.use(common, { uTint: tint, uGlow: glow });
    gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.max(0, this.n - 3)); gl.disable(gl.BLEND);
  }
}
