// Everything that touches the graphics card: the pack, the flight of the cards, and the passes that make up a frame.
import { GL } from './gl.js';
import { ROW, HERO, form, forms, sim, setup, full, sky, cards, cardShadow, table, court, water, down, upward, finish } from './shaders.js';
import { Plate, card, figure, EYES } from './art.js';
import { town, coat, pivots } from './build.js';
import { lamp, min, max, round, floor, sqrt } from './math.js';

const SUITS = ['h', 's', 'd', 'c'];
/** The twenty-seven cards of the trick, then the ones that aren't in it, then the letters of the title. */
export const TRICK = [...['K', 'Q', 'J', 'A'].flatMap(r => SUITS.map(s => r + s)), '2s', '3d', '5h', '6c', '7d', '7h', '8s', '9c', '9d', '10h', '10s'];
export const EXTRA = ['joker', 'ducks', 'back'], TITLE = '=N +O =T +P =L +A =Y +I =N +G =W +I =T +H =A +F =U +L =L +D =E +C =K =s +h +d =c'.split(' '), LETTERS = [...new Set(TITLE)];
export const PACK = [...TRICK, ...EXTRA, ...LETTERS], layerOf = id => PACK.indexOf(id);
export const SIZE = 6.6;   // of the rabbit

export class Stage {
  constructor(canvas, small) {
    const G = this.G = new GL(canvas); this.canvas = canvas; this.small = small; this.rows = small ? 72 : 160; this.count = ROW * this.rows; this.swarm = this.count - HERO; const n = floor(sqrt(this.swarm)); this.cells = [n, n]; this.half = n / 2; this.scale = small ? .8 : .72;
    this.P = { sim: G.program('sim', full, sim), setup: G.program('setup', full, setup), sky: G.program('sky', full, sky), cards: G.program('cards', ...cards), shadow: G.program('shadow', ...cardShadow), table: G.program('table', ...table), court: G.program('court', ...court), water: G.program('water', ...water), down: G.program('down', full, down), up: G.program('up', full, upward), finish: G.program('finish', full, finish) };
    this.F = Object.fromEntries(Object.keys(forms).map(n => [n, G.program(n, full, form(n))]));
    this.fine = G.many(4, 12, HERO); this.coarse = G.many(1, 5, this.swarm); this.flat = G.many(1, 2, this.swarm); this.quad = G.grid(1, 1); this.body = G.grid(120, 110);
    const T = (n, f = 'RGBA32F') => Array.from({ length: n }, () => G.texture(ROW, this.rows, f, { linear: false }));
    this.state = [0, 1].map(() => G.target(...T(4))); this.aims = [0, 1].map(() => G.target(...T(3))); this.hand = new Float32Array(HERO * 4 * 4); this.handT = G.texture(HERO, 4, 'RGBA32F', { linear: false });
    this.shade = G.texture(small ? 1024 : 2048, small ? 1024 : 2048, 'DEPTH_COMPONENT24', { linear: true }); const gl = G.gl; gl.bindTexture(gl.TEXTURE_2D, this.shade.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); this.shadeF = G.target(this.shade);
    this.built = false; this.cw = small ? 256 : 384; this.ch = small ? 358 : 536; this.stack = G.stack(this.cw, this.ch, PACK.length); this.plate = new Plate(this.cw, this.ch); this.printed = 0; this.order = [...LETTERS, ...TRICK, ...EXTRA].map(layerOf);
    this.bw = small ? 716 : 1074; this.bh = small ? 1000 : 1500; this.args = { pack: { uAt: [0, 2, 0] } }; this.A = this.B = 'pack'; this.since = 99; this.fresh = true; this.move = { delay: [0, 0, 0, 0], centre: [0, 0, 0], pull: 5, settle: 9 }; this.now = 0; this.drops = new Float32Array(16);
  }
  /** Prints one card. True when the whole pack is done. */
  print() {
    if (this.printed >= this.order.length) return true; const i = this.order[this.printed++]; card(this.plate, PACK[i]); this.G.layer(this.stack, i, this.plate.plates()); if (this.printed === this.order.length) { const gl = this.G.gl; gl.bindTexture(this.stack.target, this.stack.t); gl.generateMipmap(this.stack.target); return true; } if (this.printed === LETTERS.length) { const gl = this.G.gl; gl.bindTexture(this.stack.target, this.stack.t); gl.generateMipmap(this.stack.target); } return false;
  }
  /** The town and the rabbit, then the court, in pieces small enough to do between frames. */
  *build() {
    const t = town(this.swarm); yield; this.town = t; const tex = (d, r) => this.G.texture(ROW, r, 'RGBA32F', { linear: false, data: d }), rab = min(this.swarm - t.near, this.small ? 11000 : 25000), c = coat(rab, SIZE); yield;
    this.maps = { uMapP: tex(t.P, t.rows), uMapQ: tex(t.Q, t.rows), uRabP: tex(c.P, c.rows), uRabN: tex(c.N, c.rows), uRab: rab, uFrom: this.swarm - rab, uPivot: pivots(SIZE) }; yield;
    const P = new Plate(this.small ? 512 : 860, this.small ? 715 : 1200, true); this.figures = []; for (const id of ['Ks', 'Qh', 'Jd']) { figure(P, id); yield; const plates = this.G.texture(P.w, P.h, 'RGBA8', { mip: true, data: P.plates() }); yield; this.figures.push({ plates, relief: this.G.texture(P.w, P.h, 'RGBA8', { mip: true, data: P.relief() }), sight: [0, EYES[id[0]][1]] }); yield; }
    const D = new Plate(this.bw, this.bh); card(D, 'ducks'); this.big2 = this.G.texture(this.bw, this.bh, 'RGBA8', { mip: true, data: D.plates() }); this.bigPlate = D; yield;
  }
  /** The best place on a card to stand and look up it: somewhere with plenty of ink ahead. x and y from the middle, in cards. */
  viewpoint(d) {
    const w = this.bw, h = this.bh, inky = (x, y) => { const i = (min(h - 1, max(0, floor((y + .5) * h))) * w + min(w - 1, max(0, floor((x + .5) * w)))) * 4; return min(1, (d[i] + d[i + 1] + d[i + 2] + d[i + 3]) / 255); }; let best = [0, .21], top = -1;
    for (let y = .40; y > -.1; y -= .03) for (let x = -.30; x < .31; x += .1) { let s = 0, n = 0, on = 0; for (let k = 1; k < 9; k++) { const far = .014 * k * k * .35 + .02 * k; for (let j = -3; j <= 3; j++) { const v = inky(x + j * far * .42, y - far); on += v; s += Math.abs(v - inky(x + j * far * .42 + .02, y - far)) + Math.abs(v - inky(x + j * far * .42, y - far - .02)); n++; } } const f = on / n, score = min(.5, s / n) + 1.2 * min(f, 1 - f) - .25 * Math.abs(x); if (score > top) { top = score; best = [x, y]; } } return best;
  }
  /** Prints the card the visitor thought of at full size. */
  enlarge(id) { this.mine = layerOf(id); card(this.bigPlate, id); const d = this.bigPlate.plates(); this.stand = this.viewpoint(d); if (this.big) this.G.fill(this.big, d, true); else this.big = this.G.texture(this.bw, this.bh, 'RGBA8', { mip: true, data: d }); }
  /** Puts one of the hand-placed cards somewhere at once, without the flight. */
  place(i, { p, q, s }) { const gl = this.G.gl, [P, O, V, Q] = this.state[0].tex; for (const [t, d] of [[P, [...p, s]], [O, [0, 0, 0, 0]], [V, [0, 0, 0, 0]], [Q, q]]) { gl.bindTexture(gl.TEXTURE_2D, t.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, i, 0, 1, 1, gl.RGBA, gl.FLOAT, new Float32Array(d)); } }
  /** Sends the pack somewhere else. delay = [random, per unit of height, per unit from the centre, all]. */
  go(name, args, move = {}) { this.A = this.B; this.B = name; this.args[name] = args || this.args[name]; this.move = { delay: [0, 0, 0, 0], centre: [0, 0, 0], pull: 5, settle: 9, ...move }; this.since = 0; this.fresh = true; }

  resize(w, h) {
    const G = this.G; this.canvas.width = w = round(w); this.canvas.height = h = round(h); const s = this.scale, W = max(2, round(w * s)), H = max(2, round(h * s)); if (this.W === W && this.H === H) return; this.W = W; this.H = H;
    G.drop(this.aa); G.drop(this.pic); G.drop(this.under); this.blur?.forEach(b => G.drop(b)); this.aa = G.smooth(W, H); this.pic = G.target(G.texture(W, H, 'R11F_G11F_B10F')); this.under = G.target(G.texture(max(2, W * .6 | 0), max(2, H * .6 | 0), 'R11F_G11F_B10F'), G.texture(max(2, W * .6 | 0), max(2, H * .6 | 0), 'DEPTH_COMPONENT24', { linear: false }));
    this.blur = []; for (let i = 1; i < 7; i++) this.blur.push(...[0, 1].map(() => G.target(G.texture(max(2, W >> i), max(2, H >> i), 'R11F_G11F_B10F')))); }

  /** Where the cards should be now, then a step of getting there. */
  fly(S, dt) {
    const G = this.G, gl = G.gl; this.now += dt; this.since += dt; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); G.fill(this.handT, this.hand);
    const aim = (n, f) => G.sweep(this.F[n], f, { uT: this.now, uN: S.many ? min(S.many, this.count) : this.count, uHero: this.handT }, this.args[n], n === 'town' || n === 'hunt' ? this.maps : {}); aim(this.A, this.aims[0]); if (this.B !== this.A || this.fresh) aim(this.B, this.aims[1]);
    const [a, b] = this.aims.map(x => x.tex), T = { uAP: a[0], uAQ: a[1], uAL: a[2], uBP: b[0], uBQ: b[1], uBL: b[2] }; if (this.B === this.A) { T.uBP = a[0]; T.uBQ = a[1]; T.uBL = a[2]; }
    if (!this.begun) { this.begun = true; G.sweep(this.P.setup, this.state[0], T); }
    const n = dt > .022 ? 2 : 1; for (let i = 0; i < n; i++) { const [p, o, v, q] = this.state[0].tex, m = this.move; G.sweep(this.P.sim, this.state[1], T, { uPos: p, uOff: o, uVel: v, uTurn: q, uDt: dt / n, uB: this.since, uPull: m.pull, uSettle: m.settle, uT: this.now, uDelay: m.delay, uCentre: m.centre, uNew: this.fresh ? 1 : 0, uJolt: i ? 0 : S.jolt || 0, uRayO: S.cam.eye, uRayD: S.ray, uWind: S.wind }); this.state.reverse(); this.fresh = false; }
  }

  draw(S) {
    const G = this.G, gl = G.gl, P = this.P, [pos, off, , trn] = this.state[0].tex, C = S.cam, n = S.empty ? 0 : (S.many ? min(S.many, this.count) : this.count) - HERO; gl.disable(gl.BLEND);
    const M = lamp(S.sun, S.mid, S.reach), all = { uPos: pos, uOff: off, uTurn: trn, uHero: this.handT, uEye: C.eye, uSun: S.sun, uSunC: S.sunC, uSkyC: S.skyC, uGroundC: S.groundC, uFogC: S.fogC, uFogD: S.fogD, uFog: S.fog, uFillD: S.fillD, uFillC: S.fillC, uTime: this.now, uShade: this.shade, uShadeM: M, uShadeR: S.reach / this.shade.w * 2, uInkA: S.inkA, uInkB: S.inkB, uLook: S.look, uVP: C.m, uMirror: 1, uCards: this.stack, uBig: this.big || this.big2, uBig2: this.big2 || this.big, uCells: S.cells, uMixB: S.mixB, uCourts: S.courts, uOp: S.op, uSlip: S.slip, uTile: S.tile, uGlow: 1, uMine: this.mine ?? 99, uLit: S.lit || 0 };
    if (!all.uBig) all.uBig = all.uBig2 = this.handT;
    /* shadows */
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); G.bind(this.shadeF); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    if (n > 0 && S.casts > .5) { G.use(P.shadow, all, this.flat.set, { uVP: M, uFirst: HERO }); G.list(this.flat, n); } G.use(P.shadow, all, this.fine.set, { uVP: M, uFirst: 0 }); G.list(this.fine, HERO); gl.disable(gl.POLYGON_OFFSET_FILL);
    const heaven = flip => { gl.disable(gl.DEPTH_TEST); gl.depthMask(false); const y = v => [v[0], v[1] * flip, v[2]]; G.use(P.sky, all, { uX: y(C.x), uY: y(C.y), uZ: y(C.z), uLens: [C.w, C.h], uSky: S.sky, uSky2: S.sky2, uSkyMix: S.skyMix }); gl.bindVertexArray(G.none); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); };
    const pack = mirror => { if (n > 0) { const near = mirror > 0 ? floor(n * S.fine) : 0; for (const [m, a, b] of [[this.coarse, 0, near], [this.flat, near, n]]) if (b > a) { G.use(P.cards, all, m.set, { uFirst: HERO, uMirror: mirror }); G.list(m, b - a, a); } } if (mirror > 0 || S.water) { G.use(P.cards, all, this.fine.set, { uFirst: 0, uMirror: mirror }); G.list(this.fine, HERO); } };
    const people = half => { if (S.court) for (let i = 0; i < 3; i++) { const c = S.court[i], f = this.figures?.[i]; if (!f || c.sunk > .999) continue; G.use(P.court, all, { uPlates: f.plates, uRelief: f.relief, uSight: f.sight, uPlace: c.at, uPose: c.pose, uWho: [0, 0, c.blink], uLook: c.look, uHalf: half, uSize: c.size, uLit: c.lit }); G.draw(this.body, 1); } };
    /* the other half of everything, under the water */
    if (S.water) { G.bind(this.under); gl.clear(gl.DEPTH_BUFFER_BIT); heaven(-1); people(-1); pack(-1); }
    G.bind(this.aa); gl.clear(gl.DEPTH_BUFFER_BIT); heaven(1); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); pack(1); people(1); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if (S.table) { G.use(P.table, all, { uTable: S.table, uLamp: S.lamp }); G.draw(this.quad, 1); } if (S.water) { G.use(P.water, all, { uUnder: this.under.tex[0], uRes: [this.W, this.H], uRough: S.rough, uDrops: this.drops }); G.draw(this.quad, 1); }
    G.resolve(this.aa, this.pic); gl.disable(gl.DEPTH_TEST);
    let src = this.pic.tex[0]; const B = this.blur, L = B.length / 2; for (let i = 0; i < L; i++) { G.sweep(P.down, B[i * 2], { uSrc: src, uKnee: i ? 0 : .95 }); src = B[i * 2].tex[0]; }
    for (let i = L - 2; i >= 0; i--) { G.sweep(P.up, B[i * 2 + 1], { uSrc: src, uUp: B[i * 2].tex[0], uK: .9 }); src = B[i * 2 + 1].tex[0]; }
    G.sweep(P.finish, null, { uSrc: this.pic.tex[0], uBloom: src, uTime: this.now, uDark: S.dark, uExp: S.exp, uVig: S.vig, uGlare: S.glare / L });
  }
}
