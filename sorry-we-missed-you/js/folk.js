// The people of the town: one jointed peg figure, drawn many times. Model units are metres, facing +z.
import { gl, norm } from './gl.js';

export const PROP = { NONE: 0, UMBRELLA: 1, TRUMPET: 2, DRUM: 3, TUBA: 4, PARCEL: 5, BALLOON: 6 };
export const MAX = 72;

export function folkMesh() {
  const v = [];
  const tri = (a, b, c, na, nb, nc, part, slot) => { for (const [p, n] of [[a, na], [b, nb], [c, nc]]) v.push(...p, ...n, part, slot); };
  // Surface of revolution round an axis through c; prof is [radius, height] pairs. axis: 'y' or 'z'. sx, sz squash it.
  const turn = (c, prof, part, slot, { sx = 1, sz = 1, axis = 'y', seg = 14 } = {}) => {
    const P = (r, t, h) => { const x = r * Math.cos(t) * sx, z = r * Math.sin(t) * sz; return axis === 'y' ? [c[0] + x, c[1] + h, c[2] + z] : [c[0] + x, c[1] - z, c[2] + h]; };
    const Nn = (dr, dh, t) => { const n = norm([Math.cos(t) * dh / sx, -dr, Math.sin(t) * dh / sz]); return axis === 'y' ? n : [n[0], -n[2], n[1]]; };
    for (let i = 0; i < seg; i++) for (let k = 0; k + 1 < prof.length; k++) {
      const a = i / seg * 6.28319, b = (i + 1) / seg * 6.28319, [r0, h0] = prof[k], [r1, h1] = prof[k + 1];
      const sl = j => { const p = prof[Math.max(0, j - 1)], q = prof[Math.min(prof.length - 1, j + 1)]; return [q[0] - p[0], q[1] - p[1]]; }, s0 = sl(k), s1 = sl(k + 1);
      const A = P(r0, a, h0), B = P(r0, b, h0), C = P(r1, b, h1), D = P(r1, a, h1), na = Nn(...s0, a), nb = Nn(...s0, b), nc = Nn(...s1, b), nd = Nn(...s1, a);
      tri(A, B, C, na, nb, nc, part, slot); tri(A, C, D, na, nc, nd, part, slot);
    }
  };
  const ball = (c, r, part, slot, sy = 1, o = {}) => turn(c, Array.from({ length: 8 }, (_, i) => { const t = i / 7 * Math.PI; return [r * Math.sin(t) + 1e-4, -r * sy * Math.cos(t)]; }), part, slot, o);
  // torso and coat, legs, shoes, arms, hands
  turn([0, 0, 0], [[.02, .60], [.215, .60], [.205, .75], [.175, .98], [.19, 1.2], [.175, 1.34], [.11, 1.42], [.06, 1.46]], 0, 0, { sz: .72, seg: 18 });
  turn([0, 0, 0], [[.055, 1.40], [.055, 1.50]], 0, 2);
  for (const [s, p] of [[-1, 1], [1, 2]]) { turn([s * .09, 0, 0], [[.055, .06], [.06, .12], [.075, .5], [.085, .84]], p, 1); ball([s * .09, .05, .05], .062, p, 5, .8, { sz: 1.9 }); }
  for (const [s, p] of [[-1, 3], [1, 4]]) { turn([s * .225, 0, 0], [[.02, .76], [.045, .78], [.052, 1.0], [.062, 1.28], [.045, 1.36], [.01, 1.38]], p, 0); ball([s * .225, .74, 0], .042, p, 2, 1.2); }
  // head, nose, hair
  ball([0, 1.60, 0], .112, 0, 2, 1.16); ball([0, 1.595, .115], .021, 0, 2); ball([0, 1.635, -.022], .115, 0, 3, 1.05);
  for (const s of [-1, 1]) ball([s * .042, 1.625, .098], .0125, 0, 5);
  for (const s of [-1, 1]) ball([s * .03, 1.565, .108], .026, 20, 3, .45, { sx: 1.5 });   // whoever wears the cap has a moustache
  // hats: cap, bobble hat, brimmed hat
  turn([0, 1.66, 0], [[.122, 0], [.126, .05], [.10, .085], [.001, .095]], 20, 3); turn([0, 1.665, .075], [[.001, .012], [.11, .006], [.112, 0]], 20, 5, { sz: 1.0 });
  turn([0, 1.655, 0], [[.122, 0], [.124, .05], [.105, .12], [.05, .16], [.001, .17]], 21, 3); ball([0, 1.85, 0], .042, 21, 3);
  turn([0, 1.675, 0], [[.21, 0], [.205, .012], [.12, .015], [.115, .11], [.09, .13], [.001, .12]], 22, 3);
  // props are parts 10 + kind
  turn([.2, 0, .28], [[.012, 1.1], [.012, 2.02]], 11, 5, { seg: 6 }); turn([.12, 0, .16], [[.62, 1.86], [.50, 2.0], [.30, 2.10], [.02, 2.16]], 11, 3, { seg: 16 }); turn([.12, 0, .16], [[.61, 1.85], [.3, 2.05], [.02, 2.1]], 11, 5, { seg: 16 });
  turn([0, 1.53, .13], [[.014, 0], [.016, .42], [.03, .52], [.10, .62], [.105, .625]], 12, 4, { axis: 'z' }); ball([.02, 1.47, .36], .05, 12, 4, 1.3);
  turn([0, 1.02, .16], [[.001, 0], [.27, 0], [.275, .02], [.275, .30], [.27, .32], [.001, .32]], 13, 3, { axis: 'z', seg: 22 }); turn([0, 1.02, .165], [[.282, .01], [.282, .045]], 13, 4, { axis: 'z', seg: 22 }); turn([0, 1.02, .165], [[.282, .27], [.282, .30]], 13, 4, { axis: 'z', seg: 22 });
  turn([.12, 1.9, -.02], [[.05, -.2], [.06, 0], [.12, .18], [.30, .30], [.34, .32]], 14, 4, { axis: 'z', seg: 20 }); for (let i = 0; i < 12; i++) { const a = i / 12 * 5.2 - .6; ball([.02 + .27 * Math.cos(a), 1.35 + .52 * Math.sin(a), .05], .075, 14, 4); }
  { const b = (x0, x1, y0, y1, z0, z1, slot) => { const V = (i, j, k) => [i ? x1 : x0, j ? y1 : y0, k ? z1 : z0], q = (a, b2, c, d, n) => { tri(a, b2, c, n, n, n, 15, slot); tri(a, c, d, n, n, n, 15, slot); }; q(V(0, 0, 1), V(1, 0, 1), V(1, 1, 1), V(0, 1, 1), [0, 0, 1]); q(V(0, 0, 0), V(1, 0, 0), V(1, 1, 0), V(0, 1, 0), [0, 0, -1]); q(V(0, 1, 0), V(1, 1, 0), V(1, 1, 1), V(0, 1, 1), [0, 1, 0]); q(V(0, 0, 0), V(0, 0, 1), V(0, 1, 1), V(0, 1, 0), [-1, 0, 0]); q(V(1, 0, 0), V(1, 0, 1), V(1, 1, 1), V(1, 1, 0), [1, 0, 0]); }; b(-.2, .2, 1.0, 1.28, .2, .5, 4); }
  turn([.25, 0, .25], [[.004, 1.1], [.004, 2.6]], 16, 5, { seg: 4 }); ball([.25, 2.82, .25], .2, 16, 3, 1.2);
  const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 32, o); });
  const data = new Float32Array(MAX * 16); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(3 + i); gl.vertexAttribPointer(3 + i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(3 + i, 1); }
  gl.bindVertexArray(null);
  return {
    n: 0, data,
    clear() { this.n = 0; },
    add({ x, y, z, s = 1, phase = 0, amp = 0, prop = 0, arm = 0, coat = 0, legs = 1, skin = .5, hat = 3, id = 0, turn = 0, kind = 1 }) { if (this.n >= MAX) return; data.set([x, y, z, s, phase, amp, prop, arm, coat, legs, skin, hat, id, 0, turn, kind], this.n++ * 16); },
    upload() { gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, this.n * 16); },
    draw() { if (!this.n) return; gl.bindVertexArray(vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, v.length / 8, this.n); },
  };
}
export const FOLKATTR = { aP: 0, aN: 1, aK: 2, iP: 3, iG: 4, iC: 5, iD: 6 };
