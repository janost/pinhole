// Every hand in the piece: the meshes, the bones, the things a hand can do, and one pile of instances per frame.
import { M, add, cross, dot, hypot, max, min, mul, norm, sin, sub, turn } from './gl.js';

const BW = 256;   // the bone texture is this wide; three texels a bone, end to end

/** One kind of hand. A pose is a flat list: arm stretch, wrist flex, wrist deviation, wrist roll, cupping, then for each digit
 *  three flexes, spread, twist and size. Positive flex curls towards the palm and positive spread goes towards the thumb. */
class Rig {
  constructor(name, meta) {
    this.name = name; this.lods = []; this.n = meta.digits.length; this.bones = 3 + 4 * this.n; this.pose = 5 + 6 * this.n; this.kids = meta.kids; this.kid = meta.kid;
    this.digits = meta.digits.map(d => { const j = d.j, seg = [1, 2, 3].map(i => { const dir = norm(sub(j[i + 1], j[i])), dor = norm(add(d.d, dir, -dot(d.d, dir))); return { p: j[i], dir, dor, lat: cross(dir, dor) }; }); return { mc: j[0], seg, tip: j[4], thumb: d.thumb }; });
    this.radius = max(...this.digits.map(d => hypot(...d.tip))) + .1;
    // Where the pattern on the palm turns, how wide it is, and what sort of hand this is: ordinary, a fan on an arm, or a disc.
    const d = this.digits.at(-1), disc = !this.digits[0].thumb; this.centre = disc ? [d.mc[0], d.mc[1], hypot(d.seg[0].p[0] - d.mc[0], d.seg[0].p[1] - d.mc[1]) + .07, d.mc[1] ? 1 : 2] : [-.03, .56, .62, 0];
  }
  /** Turns a pose into bone matrices at `o` in `out`. They act on the hand as modelled, so an identity pose gives identities. */
  solve(pose, out, o = 0) {
    const t = Rig.t, u = Rig.u; let k = pose[0];
    out[o] = 1; out[o + 1] = out[o + 2] = out[o + 3] = 0; out[o + 4] = 0; out[o + 5] = k; out[o + 6] = 0; out[o + 7] = -.1 * (1 - k); out[o + 8] = out[o + 9] = 0; out[o + 10] = 1; out[o + 11] = 0; for (let i = 0; i < 12; i++) out[o + 12 + i] = out[o + i];
    turn(t, 1, 0, 0, -pose[1]); turn(u, 0, 0, 1, -pose[2]); mul(t, t, u); turn(u, 0, 1, 0, pose[3]); mul(out, u, t, 0, 0, o + 24);
    for (let d = 0, q = 5, b = o + 36; d < this.n; d++, q += 6, b += 48) {
      const D = this.digits[d], s0 = D.seg[0]; turn(t, s0.dir[0], s0.dir[1], s0.dir[2], pose[4] * (D.mc[0] - D.seg[0].p[0]) * 1.5, ...D.mc); mul(out, out, t, o + 24, 0, b);
      let from = b;
      for (let i = 0; i < 3; i++) {
        const s = D.seg[i], p = s.p; turn(t, s.lat[0], s.lat[1], s.lat[2], -pose[q + i], p[0], p[1], p[2], i ? 1 : pose[q + 5]);
        if (!i) { turn(u, s.dor[0], s.dor[1], s.dor[2], -pose[q + 3], p[0], p[1], p[2]); mul(t, u, t); if (pose[q + 4]) { turn(u, s.dir[0], s.dir[1], s.dir[2], pose[q + 4], p[0], p[1], p[2]); mul(t, t, u); } }
        mul(out, out, t, from, 0, b + 12 + i * 12); from = b + 12 + i * 12;
      }
    }
  }
  rest() { const p = new Float32Array(this.pose); p[0] = 1; for (let i = 0; i < this.n; i++) p[10 + 6 * i] = 1; return p; }
}
Rig.t = M(); Rig.u = M();

// ---- gestures for the five-fingered hands, thumb first and then from the little finger across ---------------------------------------
const up = [0, 0, 0, 0], curl = [1.34, 1.62, .68, 0], tuck = [.14, 1, .38, 1.07, .41];
const G = {
  open: [[-.05, -.1, -.1, -.05], [.02, .02, .02, -.13], [0, 0, 0, -.05], [0, 0, 0, .01], [0, 0, 0, .08]],
  spread: [[-.2, -.2, -.25, -.12], [-.08, -.05, -.05, -.28], [-.08, -.05, -.05, -.12], [-.08, -.05, -.05, .03], [-.08, -.05, -.05, .2]],
  easy: [[.05, .2, .2, .15], [.5, .55, .3, -.02], [.4, .5, .3, 0], [.3, .42, .25, 0], [.18, .3, .18, .03]],
  fist: [tuck, curl, curl, curl, curl],
  one: [tuck, curl, curl, curl, up],
  two: [tuck, curl, curl, [0, 0, 0, -.1], [0, 0, 0, .16]],
  three: [[.46, 1.05, .1, .97, .14], [1.25, 1.5, .7, .05], [0, 0, 0, -.12], [0, 0, 0, 0], [0, 0, 0, .13]],
  four: [[.17, 1.1, 1.1, .63, .03], [0, 0, 0, -.16], [0, 0, 0, -.06], [0, 0, 0, .02], [0, 0, 0, .1]],
  five: [[-.1, -.1, -.12, -.06], [0, 0, 0, -.18], [0, 0, 0, -.08], [0, 0, 0, .02], [0, 0, 0, .14]],
  ok: [[-.2, 1, .35, .31, .17], [.02, .05, .05, -.2], [.12, .12, .1, -.1], [.3, .25, .15, 0], [.8, 1.05, .55, 0]],
  horns: [tuck, [0, 0, 0, -.1], curl, curl, [0, 0, 0, .08]],
  shaka: [[-.25, -.2, -.25, -.1], [0, 0, 0, -.25], curl, curl, curl],
  thumb: [[-.3, -.2, -.35, -.2], curl, curl, curl, curl],
  pinch: [[0, 1, -.1, .44, .22], [.5, .6, .4, -.05], [.55, .65, .4, 0], [.6, .75, .4, 0], [.7, .8, .4, 0]],
  adam: [[.1, .25, .2, .3], [.7, .75, .35, -.06], [.62, .7, .35, -.02], [.46, .55, .3, 0], [.10, .16, .08, .04]],
  wing: [[-.1, -.1, 0, 0], [-.05, .05, .05, -.1], [-.05, .05, .05, -.03], [-.05, .05, .05, .02], [-.05, .05, .05, .06]],
};
const BASE = { fist: [1, 0, 0, 0, .2], one: [1, 0, 0, 0, .1], ok: [1, -.1, 0, 0, .2], shaka: [1, 0, 0, 0, .1] };

export class Hands {
  static async load(G_, url) {
    const [meta, raw] = await Promise.all([fetch(url + 'hands.json').then(r => r.json()), fetch(url + 'hands.bin').then(r => r.ok ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : Promise.reject(new Error('no hands')))]);
    return new Hands(G_, meta, raw);
  }
  constructor(G_, meta, raw) {
    this.G = G_; const gl = G_.gl; this.scale = meta.scale; this.rigs = {}; this.max = 7000;
    const vb = gl.createBuffer(), ib = gl.createBuffer(); this.inst = gl.createBuffer(); this.data = new Float32Array(this.max * 20); gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, raw, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, raw, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    this.batches = [];
    for (const name in meta.meshes) {
      const m = meta.meshes[name], rig = this.rigs[name] = new Rig(name, m);
      rig.lods = m.lods.map(([v, , i, n]) => {
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
        gl.vertexAttribPointer(0, 4, gl.SHORT, true, 24, v); gl.vertexAttribPointer(1, 4, gl.BYTE, true, 24, v + 8); gl.vertexAttribPointer(2, 4, gl.BYTE, true, 24, v + 12); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, 24, v + 16); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 24, v + 20);
        for (let a = 0; a < 10; a++) { gl.enableVertexAttribArray(a); if (a > 4) gl.vertexAttribDivisor(a, 1); }
        const b = { vao, i, n, tris: n / 3, rig, list: [], count: 0, at: 0 }; b.mirror = { ...b, list: [], cw: true }; this.batches.push(b, b.mirror); return b;
      });
      // Shadows are drawn with the next coarser mesh.
      rig.lods.forEach((b, i) => b.shadow = b.mirror.shadow = rig.lods[min(rig.lods.length - 1, i + 1)]);
    }
    gl.bindVertexArray(null); this.rows = 128; this.boneData = new Float32Array(BW * this.rows * 4); this.boneTex = G_.tex(BW, this.rows, 'RGBA32F', gl.NEAREST); this.begin();
  }
  begin() { for (const b of this.batches) b.list.length = 0; this.count = 0; this.nb = 0; this.fingers = 0; this.tris = 0; }

  /** Stores a pose for this frame. The result is what `add` and `tip` want. */
  bones(rig, pose) { const o = this.nb; if (o + rig.bones * 12 > this.boneData.length) return 0; rig.solve(pose, this.boneData, o); this.nb += rig.bones * 12; return o; }
  /** The frame at the end of digit d, for whatever grows there. */
  tip(rig, bones, m, d, out, k = 1) { const c = rig.kids[d], r = c.r, s = rig.kid * k, a = Rig.t; for (let i = 0; i < 3; i++) { a[i * 4] = r[0][i] * s; a[i * 4 + 1] = r[1][i] * s; a[i * 4 + 2] = r[2][i] * s; a[i * 4 + 3] = c.o[i]; } mul(Rig.u, this.boneData, a, bones + (3 + 4 * d + 3) * 12); return mul(out, m, Rig.u); }
  /** Puts a hand in the frame. `size` is how much of the screen's height it covers and picks the mesh. */
  add(rig, m, bones, size, paint = 0, palette = 0, seed = 0, glow = 0, a = 0, b = 0, c = 0) {
    if (this.count >= this.max) return; const want = size * size * 26000, L = rig.lods; let i = 0; while (i < L.length - 1 && L[i + 1].tris > want) i++;
    const left = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[1] * (m[4] * m[10] - m[6] * m[8]) + m[2] * (m[4] * m[9] - m[5] * m[8]) > 0;
    (left ? L[i] : L[i].mirror).list.push(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], bones / 4, paint, palette, seed, glow, a, b, c); this.count++; this.fingers += rig.n; this.tris += L[i].tris;
  }
  upload() {
    const gl = this.G.gl; let o = 0; for (const b of this.batches) { b.at = o; b.count = b.list.length / 20; this.data.set(b.list, o * 20); o += b.count; }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW); if (o) gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, o * 20);
    const rows = Math.ceil(this.nb / 4 / BW); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.boneTex); if (rows) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, BW, rows, gl.RGBA, gl.FLOAT, this.boneData);
  }
  /** Draws the lot. `each` is called once per kind of hand to set what depends on it. */
  draw(shadow, each) {
    const gl = this.G.gl; for (const b of this.batches) {
      if (!b.count) continue; const g = shadow ? b.shadow : b; each?.(b.rig); gl.frontFace(b.cw ? gl.CW : gl.CCW); gl.bindVertexArray(g.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); for (let a = 0; a < 5; a++) gl.vertexAttribPointer(5 + a, 4, gl.FLOAT, false, 80, b.at * 80 + a * 16);
      gl.drawElementsInstanced(gl.TRIANGLES, g.n, gl.UNSIGNED_SHORT, g.i, b.count);
    } gl.bindVertexArray(null); gl.frontFace(gl.CCW);
  }
  /** A named gesture as a pose for any rig with a thumb. Extra fingers copy their neighbours. */
  gesture(name, rig = this.rigs.five) {
    const p = rig.rest(), g = G[name], b = BASE[name]; if (b) p.set(b);
    for (let d = 0; d < rig.n; d++) { const t = d === 0 ? 0 : 1 + (d - 1) * 3 / (rig.n - 2), i = min(4, Math.round(t)), s = g[i]; for (let k = 0; k < 5; k++) p[5 + d * 6 + k] = s[k] || 0; if (rig.n > 5 && d) p[8 + d * 6] = s[3] * .5; }
    return p;
  }
}

/** Blends poses into `out`. */
export function blend(out, a, b, t) { for (let i = 0; i < out.length; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; }
/** Small slow drift, so that nothing alive is ever quite still. */
export function alive(out, t, seed, amt = 1) { for (let i = 1; i < out.length; i++) if (i < 5 || (i - 5) % 6 < 4) out[i] += sin(t * (.6 + (i * 7 % 5) * .13) + seed * 9 + i * 2.4) * .035 * amt * ((i - 5) % 6 === 3 ? .5 : 1); return out; }
