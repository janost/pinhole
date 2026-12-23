// Toys, furniture and one patient, made of boxes and turned wood. 13 floats per vertex: position, normal, uv, colour, material, swing.
export const MAT = { matte: 0, screen: 1, cloth: 2, gloss: 3, lamp: 4, mercury: 5, linen: 6, window: 7 };
const rgb = c => [1, 3, 5].map(i => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2);

export class Mesh {
  constructor() { this.v = []; this.i = []; this.stack = [[1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]]; this.colour = [1, 1, 1]; this.mat = 0; this.swing = 0; }
  paint(c, mat = 'matte', swing = 0) { this.colour = rgb(c); this.mat = MAT[mat]; this.swing = swing; return this; }
  // Runs f with the pen moved, turned (about z, then x, then y) and scaled.
  at([x, y, z], f, { rx = 0, ry = 0, rz = 0, s = 1 } = {}) {
    const m = this.stack.at(-1), [sx, sy, sz] = [].concat(s, s, s), cx = Math.cos(rx), nx = Math.sin(rx), cy = Math.cos(ry), ny = Math.sin(ry), cz = Math.cos(rz), nz = Math.sin(rz);
    const r = [[(cy * cz + ny * nx * nz) * sx, cx * nz * sx, (-ny * cz + cy * nx * nz) * sx], [(-cy * nz + ny * nx * cz) * sy, cx * cz * sy, (ny * nz + cy * nx * cz) * sy], [ny * cx * sz, -nx * sz, cy * cx * sz]];
    const dir = a => [0, 1, 2].map(k => m[k] * a[0] + m[3 + k] * a[1] + m[6 + k] * a[2]);
    this.stack.push([...dir(r[0]), ...dir(r[1]), ...dir(r[2]), ...[0, 1, 2].map(k => m[k] * x + m[3 + k] * y + m[6 + k] * z + m[9 + k])]); f(this); this.stack.pop(); return this;
  }
  vertex(p, n, u = 0, v = 0) {
    const m = this.stack.at(-1), q = [0, 1, 2].map(k => m[k] * p[0] + m[3 + k] * p[1] + m[6 + k] * p[2] + m[9 + k]), l = [0, 1, 2].map(c => m[c * 3] ** 2 + m[c * 3 + 1] ** 2 + m[c * 3 + 2] ** 2);
    const w = [0, 1, 2].map(k => m[k] * n[0] / l[0] + m[3 + k] * n[1] / l[1] + m[6 + k] * n[2] / l[2]), d = Math.hypot(...w) || 1;
    this.v.push(...q, w[0] / d, w[1] / d, w[2] / d, u, v, ...this.colour, this.mat, this.swing); return this.v.length / 13 - 1;
  }
  // A sheet of (a + 1) x (b + 1) points from f(s, t) -> position, normals from the neighbours. `out` is a point the normals should face away from.
  sheet(a, b, f, out) {
    const e = 1e-3, base = this.v.length / 13;
    for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) {
      const s = i / a, t = j / b, p = f(s, t), s0 = Math.max(0, s - e), s1 = Math.min(1, s + e), t0 = Math.max(0, t - e), t1 = Math.min(1, t + e), A = f(s0, t), B = f(s1, t), C = f(s, t0), D = f(s, t1);
      const u = [0, 1, 2].map(k => B[k] - A[k]), v = [0, 1, 2].map(k => D[k] - C[k]); let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
      if (l < 1e-12) { n = out ? p.map((c, k) => c - out[k]) : [0, 1, 0]; l = Math.hypot(...n) || 1; }
      if (out && n.reduce((q, c, k) => q + c * (p[k] - out[k]), 0) < 0) l = -l;
      this.vertex(p, n.map(c => c / l), s, t);
    }
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const k = base + j * (a + 1) + i; this.i.push(k, k + 1, k + a + 2, k, k + a + 2, k + a + 1); }
    return this;
  }
  // A box with rounded edges of radius r. n = steps in each corner.
  box(w, h, d, r = 0, n = 2) {
    const half = [w / 2 - r, h / 2 - r, d / 2 - r];
    for (const [a, b, c, s] of [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]]) {
      const steps = r ? [...Array.from({ length: n + 1 }, (_, i) => [-1, -Math.tan((1 - i / n) * Math.PI / 4)]), ...Array.from({ length: n + 1 }, (_, i) => [1, Math.tan(i / n * Math.PI / 4)])] : [[-1, 0], [1, 0]], base = this.v.length / 13, m = steps.length;
      for (const [j, [sv, tv]] of steps.entries()) for (const [i, [su, tu]] of steps.entries()) {
        const dir = [0, 0, 0]; dir[a] = tu; dir[b] = tv; dir[c] = s; const l = Math.hypot(...dir), p = [0, 0, 0]; p[a] = su * half[a]; p[b] = sv * half[b]; p[c] = s * half[c];
        this.vertex(p.map((q, k) => q + dir[k] / l * r), dir.map(q => q / l), i / (m - 1), j / (m - 1));
      }
      for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) { const k = base + j * m + i; s > 0 ? this.i.push(k, k + 1, k + m + 1, k, k + m + 1, k + m) : this.i.push(k, k + m + 1, k + 1, k, k + m, k + m + 1); }
    }
    return this;
  }
  // Turned on a lathe: profile = [[radius, height], ...]
  turn(profile, n = 12) { const m = profile.length - 1; return this.sheet(n, m, (s, t) => { const q = t * m, i = Math.min(m - 1, Math.floor(q)), f = q - i, r = profile[i][0] * (1 - f) + profile[i + 1][0] * f, y = profile[i][1] * (1 - f) + profile[i + 1][1] * f, a = -s * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; }); }
  ball(r, n = 10, [sx, sy, sz] = [1, 1, 1]) { return this.sheet(n, Math.ceil(n * .7), (s, t) => { const a = -s * Math.PI * 2, b = (t - .5) * Math.PI; return [Math.cos(a) * Math.cos(b) * r * sx, Math.sin(b) * r * sy, Math.sin(a) * Math.cos(b) * r * sz]; }, [0, 0, 0]); }
  tube(r, a, b, n = 8) { const d = b.map((c, k) => c - a[k]), l = Math.hypot(...d), z = d.map(c => c / l), q = Math.abs(z[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; let x = [q[1] * z[2] - q[2] * z[1], q[2] * z[0] - q[0] * z[2], q[0] * z[1] - q[1] * z[0]]; const m = Math.hypot(...x); x = x.map(c => c / m); const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    return this.sheet(n, 1, (s, t) => { const c = Math.cos(s * 2 * Math.PI) * r, e = Math.sin(s * 2 * Math.PI) * r; return [0, 1, 2].map(k => a[k] + d[k] * t + x[k] * c + y[k] * e); }); }
  upload(gl) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.v), gl.STATIC_DRAW);
    [[3, 0], [3, 3], [2, 6], [4, 8], [1, 12]].forEach(([n, o], i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 52, o * 4); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(this.i), gl.STATIC_DRAW);
    const inst = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, inst); for (const [i, o] of [[5, 0], [6, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, o); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null); return { vao, inst, n: this.i.length, count: 0 };
  }
}

const TAU = Math.PI * 2;

// The patient. Origin at the middle of its chin, facing +z (towards the foot of the bed).
export function patient() {
  const m = new Mesh(), beige = '#d9cdb2', shade = '#b9ab8d';
  m.paint(beige).at([0, 1.5, -.1], () => m.box(2.7, 3, 2.3, .16, 3));
  m.paint(shade).at([0, 1.92, 1.06], () => m.box(2.2, 1.78, .1, .05)); m.paint('#2b2a28', 'gloss').at([0, 1.92, 1.1], () => m.box(2, 1.56, .06, .03));
  m.paint('#ffffff', 'screen').sheet(12, 10, (s, t) => { const a = s * 2 - 1, b = t * 2 - 1; return [a * .88, 1.92 + b * .68, 1.135 + .09 * (1 - a * a) * (1 - b * b)]; }, [0, 1.9, -3]);
  // the disk slot is the mouth, and there is a thermometer in it
  m.paint('#4a4236').at([.12, .62, 1.06], () => m.box(1.25, .1, .05, .02)); m.paint(shade).at([.12, .62, 1.05], () => m.box(1.5, .3, .02, .01));
  m.at([.05, .64, 1.0], () => { m.paint('#f4f7f5', 'gloss').tube(.085, [0, 0, 0], [0, 0, 1.75], 12); m.at([0, 0, 1.75], () => m.ball(.086, 10)); m.paint('#ff2a1c', 'mercury').tube(.045, [-.056, .022, .25], [-.056, .022, 1.65], 8); }, { rx: -.2, ry: 1.02 });
  m.paint('#7a6f58').at([-.95, .62, 1.06], () => m.box(.2, .12, .03, .01)); m.paint('#8a2422').at([-.95, .42, 1.06], () => m.box(.12, .05, .03, .01));
  for (let i = 0; i < 6; i++) m.paint(shade).at([0, 2.55 + i * .07 - .1, -1.26], () => m.box(1.8, .03, .02));
  // a cold flannel on the forehead
  m.paint('#c9dfe4', 'linen').sheet(20, 16, (s, t) => { const x = (s - .5) * 1.85, q = t * 1.84 - 1.05, w = .02 * Math.sin(x * 7 + q * 3) + .015 * Math.sin(q * 9 - x * 2), over = Math.max(0, q - .52); return over ? [x * (1 + over * .08), 3.12 + w - over * .95, 1.0 + .13 * Math.sin(Math.min(1, over * 6) * 1.57) + .02 * Math.sin(x * 6 + 1) * Math.min(1, over * 4)] : [x, 3.1 + w, q + .48]; }, [0, 1, -1]);
  return m;
}
// Two pillows, a headboard, a bedside table and the lamp that everything is lit by.
export function bedhead() {
  const m = new Mesh(), wood = '#6e3f22', dark = '#4b2814';
  // a cushion pinched at its four corners, with a dent where a head goes
  const pillow = (x, y, z, w, h, d, o) => m.at([x, y, z], () => { for (const side of [1, -1]) m.paint('#efe6d6', 'linen').sheet(34, 24, (s, t) => { const a = s * 2 - 1, b = t * 2 - 1, pin = .13, X = a * (1 - pin * (1 - b * b)), Y = b * (1 - pin * 1.3 * (1 - a * a)), full = ((1 - a ** 4) * (1 - b ** 4)) ** .55, dent = .35 * Math.exp(-(a * a * 5 + (b + .1) ** 2 * 6)), crease = .05 * Math.sin(a * 11 + b * 7) * full * (Math.abs(a) ** 2 + b * b) + .035 * Math.sin(b * 15 - a * 4) * full * Math.abs(a); return [X * w, Y * h, side * d * (full * (1 - dent) + crease)]; }, [0, 0, -side * 40]); }, o);
  pillow(-2.35, 2.2, -1.75, 2.55, 1.7, .75, { rx: -.3, rz: .13 }); pillow(2.3, 2.1, -1.95, 2.55, 1.7, .75, { rx: -.26, rz: -.1 });
  pillow(0, -.62, -.35, 3.1, 1.9, .72, { rx: -1.5 });
  m.paint('#f3ecdf', 'linen').at([0, -1.05, -.9], () => m.box(10.3, 1.3, 4.4, .45, 4));
  m.paint(wood, 'gloss'); for (const s of [-1, 1]) { m.at([s * 5.5, -4.5, -2.9], () => m.turn([[.0, 0], [.3, 0], [.3, 7.4], [.4, 7.5], [.4, 7.7], [.22, 7.85], [.36, 8.1], [.42, 8.4], [.3, 8.72], [0, 8.85]], 16)); }
  m.sheet(40, 1, (s, t) => { const x = (s - .5) * 10.6; return [x, -3 + t * (5.4 + 1.5 * Math.cos(x / 10.6 * Math.PI) ** 1.5), -2.75]; }, [0, 0, -9]);
  m.paint(dark, 'gloss'); for (let i = 0; i < 24; i++) { const y = x => 2.4 + 1.5 * Math.max(0, Math.cos(x / 10.6 * Math.PI)) ** 1.5, a = (i / 24 - .5) * 10.6, b = ((i + 1) / 24 - .5) * 10.6; m.tube(.13, [a, y(a), -2.72], [b, y(b), -2.72], 6); }
  // table
  m.paint(wood, 'gloss').at([8.4, -.35, -.7], () => { m.box(3.3, .22, 3.1, .08); m.paint(dark).at([0, -3.1, -.1], () => m.box(2.9, 6, 2.7, .05)); m.paint(wood, 'gloss').at([0, -.95, 1.3], () => m.box(2.5, 1.2, .1, .05)); m.paint('#d9a441', 'gloss').at([0, -.95, 1.42], () => m.ball(.13, 8)); });
  m.at([8.5, -.24, -1.1], () => { // lamp
    m.paint('#2c7d80', 'gloss').turn([[0, 0], [.62, 0], [.62, .1], [.3, .22], [.34, .5], [.62, 1], [.58, 1.45], [.24, 1.85], [.12, 2], [.1, 2.4], [0, 2.4]], 24);
    m.paint('#ffd9a0', 'lamp').sheet(32, 4, (s, t) => { const a = s * TAU, r = 1.35 - .62 * t; return [Math.cos(a) * r, 2.15 + 1.5 * t, Math.sin(a) * r]; }); m.paint('#fff0d0', 'lamp').at([0, 2.7, 0], () => m.ball(.3, 10)); });
  m.at([7.45, -.24, .1], () => { m.paint('#dff0ee', 'gloss').turn([[0, .04], [.26, .04], [.3, 0], [.36, .95], [.33, .95], [.28, .1]], 16); m.paint('#d8d8d0', 'gloss').tube(.03, [-.1, .1, 0], [.45, 1.35, .1], 6); });
  m.at([8.75, -.24, .35], () => { m.paint('#6a3010', 'gloss').turn([[0, 0], [.3, 0], [.33, .06], [.33, .72], [.12, .92], [.12, 1.1], [0, 1.1]], 14); m.paint('#efe3c8').turn([[.336, .2], [.336, .6]], 14); m.paint('#1f1a18').at([0, 1.1, 0], () => m.turn([[0, 0], [.17, 0], [.17, .2], [0, .2]], 12)); });
  return m;
}
export function soldier() { // one unit tall, marching towards +z
  const m = new Mesh(), white = '#efe9dc', black = '#17161c', gold = '#e0ac3c', skin = '#f0b796', red = '#c4242a';
  for (const s of [-1, 1]) { m.paint(white, 'gloss', s).at([s * .075, .24, 0], () => m.box(.1, .3, .11)); m.paint(black, 'gloss', s).at([s * .075, .06, .02], () => m.box(.11, .12, .17)); }
  m.paint(red, 'cloth').at([0, .52, 0], () => m.turn([[.15, -.16], [.125, -.02], [.155, .12], [.09, .18], [0, .19]], 8), { s: [1, 1, .75] });
  m.paint(white, 'gloss').at([0, .53, .085], () => m.box(.05, .27, .05), { rz: .6 }); m.paint(gold, 'gloss').at([0, .42, 0], () => m.box(.27, .03, .22));
  m.paint(red, 'cloth', -.5).at([.185, .54, .01], () => m.box(.07, .27, .09)); m.paint(red, 'cloth').at([-.18, .56, .06], () => m.box(.07, .1, .26), { rx: -.25 });
  m.paint(gold, 'gloss'); for (const s of [-1, 1]) m.at([s * .17, .675, 0], () => m.box(.1, .03, .12));
  m.paint(skin, 'gloss').at([0, .765, 0], () => m.ball(.082, 7)); m.paint(black); for (const s of [-1, 1]) m.at([s * .032, .78, .078], () => m.box(.014, .022, .01)); m.paint(black, 'gloss').at([0, .81, 0], () => m.turn([[.092, 0], [.088, .05], [.1, .17], [0, .19]], 8)); m.paint(black, 'gloss').at([0, .82, .08], () => m.box(.13, .015, .07));
  m.paint(gold, 'gloss').at([0, .9, .09], () => m.box(.04, .05, .02)); m.paint(white).at([0, 1.02, .04], () => m.ball(.03, 5, [1, 1.6, 1]));
  m.paint('#5b3216', 'gloss').at([-.17, .74, .1], () => m.box(.03, .62, .04)); m.paint('#c8ccd0', 'gloss').at([-.17, 1.12, .1], () => m.box(.014, .18, .014));
  return m;
}
export function ship() { // about two units long, bow towards +z
  const m = new Mesh(), wood = '#7d4424', cream = '#f0e4c8';
  m.paint(wood, 'gloss').sheet(16, 8, (s, t) => { const z = (s - .5) * 2, a = (t - .5) * Math.PI, w = .34 * (1 - Math.abs(z) ** 2.6) + .001, k = Math.abs(z) ** 3 * .22; return [Math.sin(a) * w, .3 + k - Math.cos(a) * (.42 * (1 - z * z * .35)), z * 1.02]; }, [0, .5, 0]);
  m.paint('#c79a5e').sheet(16, 1, (s, t) => { const z = (s - .5) * 2, w = .33 * (1 - Math.abs(z) ** 2.6); return [(t * 2 - 1) * w, .24 + Math.abs(z) ** 3 * .2, z]; }, [0, -5, 0]);
  m.paint('#a8322d', 'gloss').at([0, .44, -.82], () => m.box(.4, .34, .3, .03, 1)); m.paint('#ffd070', 'window'); for (const x of [-.1, .1]) m.at([x, .47, -.98], () => m.box(.09, .1, .02));
  for (const [z, h, w] of [[.5, 1.35, .62], [-.12, 1.75, .8], [-.66, 1.2, .5]]) { m.paint('#4b2814').tube(.028, [0, .1, z], [0, h, z], 6);
    for (const [y, k] of [[.42, 1], [.76, .74]]) m.paint('#ffffff', 'cloth').sheet(8, 6, (s, t) => { const x = (s - .5) * w * k * (1 + .12 * (1 - t)), q = t - .5; return [x, h * y + q * h * .32 + .1, z + .05 + .17 * (1 - (2 * s - 1) ** 2 * .6) * (1 - 4 * q * q * .8)]; }, [0, h * y, z - 9]);
    m.paint('#e0483a', 'cloth').sheet(3, 1, (s, t) => [.01 * Math.sin(s * 6), h + .02 + t * .1 * (1 - s * .7), z - s * .3], [5, h, z]); }
  m.paint('#4b2814').tube(.022, [0, .42, .9], [0, .72, 1.4], 6); m.paint(cream, 'cloth').sheet(4, 4, (s, t) => [.02 + .06 * Math.sin(s * Math.PI) * t, .5 + t * .75 * (1 - s), .55 + s * .75], [-9, 1, 1]);
  return m;
}
export function house() { // one unit wide, door towards +z
  const m = new Mesh();
  m.paint('#ffffff', 'cloth').at([0, .5, 0], () => m.box(1, 1, .9, .03, 1)); m.paint('#7d3a30').sheet(1, 4, (s, t) => { const q = t * 4, p = [[-.62, .88], [-.6, .95], [0, 1.62], [.6, .95], [.62, .88]][Math.round(q)]; return [p[0], p[1], (s - .5) * 1.12]; }, [0, .5, 0]);
  for (const z of [-.45, .45]) m.paint('#efe0c0').sheet(1, 1, (s, t) => [(s - .5) * 1 * (1 - t), .98 + t * .56, z], [0, 1, 0]);
  m.paint('#6e3f22').at([.3, 1.45, 0], () => m.box(.15, .5, .15)); m.paint('#4b2814', 'gloss').at([0, .24, .46], () => m.box(.22, .46, .03));
  m.paint('#ffd070', 'window'); for (const [x, y] of [[-.3, .34], [.3, .34], [-.3, .74], [0, .74], [.3, .74]]) for (const s of [1, -1]) m.at([x, y, s * .46], () => m.box(.17, .2, .02)); for (const s of [1, -1]) for (const z of [-.22, .22]) m.at([s * .505, .6, z], () => m.box(.02, .22, .2)); m.at([0, 1.2, .455], () => m.box(.15, .15, .02));
  return m;
}
export function tree() { const m = new Mesh(); m.paint('#6e3f22').turn([[.09, 0], [.06, .5]], 8); m.paint('#3f7a4a', 'cloth').at([0, .3, 0], () => m.turn([[0, 0], [.42, .02], [.24, .5], [.32, .5], [.16, .95], [.22, .95], [0, 1.5]], 12)); return m; }
