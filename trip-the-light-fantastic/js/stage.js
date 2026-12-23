// Draws one frame: the upside-down picture for the floor, the rooms, the chandeliers, their light, and then the glow and the trails.
import { max, min, round, floor, abs, hypot, sees, upsideDown, face, FULL } from './gl.js';
import { Ornament } from './ornament.js';
import { Room, HALF } from './room.js';
import { Chandeliers } from './chandelier.js';
import { Light } from './light.js';
import { LIGHTS, NOISE } from './glsl.js';
const SIZE = HALF * 2;

const DOWN = `uniform sampler2D uT; uniform vec2 uPx; uniform float uKnee; in vec2 uv; out vec4 o; vec3 t(float x, float y) { return min(max(texture(uT, uv + vec2(x, y) * uPx).rgb, 0.), 60.); }
void main() { vec3 c = t(0., 0.) * .25 + (t(-1., -1.) + t(1., -1.) + t(-1., 1.) + t(1., 1.)) * .125 + (t(-2., 0.) + t(2., 0.) + t(0., 2.) + t(0., -2.)) * .0625; if (uKnee > 0.) { c = min(c, vec3(40)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uKnee * .4, uKnee * 2., l); } o = vec4(c, 1); }`;
const FINAL = `uniform sampler2D uT, uBloom; uniform float uTime, uGlow, uFringe, uExpose, uWash; uniform vec2 uSize; uniform vec3 uTint; in vec2 uv; out vec4 o;
${NOISE}
vec3 film(vec3 x) { x *= .72; return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() {
  vec2 c = uv - .5; float r = dot(c, c); vec2 d = c * r * uFringe; vec3 p = vec3(texture(uT, uv - d).r, texture(uT, uv).g, texture(uT, uv + d).b), b = vec3(texture(uBloom, uv - d * 2.).r, texture(uBloom, uv).g, texture(uBloom, uv + d * 2.).b);
  p = (max(p, 0.) + b * uGlow) * uExpose * uTint; p *= 1. - r * .75; float l = max(p.r, max(p.g, p.b)); vec3 k = film(p), h = p / max(l, 1e-4) * film(vec3(l)); p = mix(k, h, .6); p = mix(p, vec3(1., .985, .95), uWash);
  p = pow(p, vec3(1. / 2.2)); p += (h21(uv * uSize + fract(uTime) * 61.) - .5) * .022; o = vec4(p, 1); }`;

export class Stage {
  constructor(G, many) {
    this.G = G; this.ornament = new Ornament(G); this.room = new Room(G); this.lamps = new Chandeliers(G, many); this.light = new Light(G); this.inside = G.cube(512, 'R11F_G11F_B10F', true);
    this.P = { down: G.program('down', FULL, DOWN), final: G.program('final', FULL, FINAL) }; this.jobs = null; this.w = 0;
  }
  /** Does a little of the painting and gilding each frame. True once the room is ready to be looked at. */
  prepare(budget = 3) { if (!this.G.ready()) return false; if (!this.jobs) this.jobs = [() => this.ornament.bake(0, 0), ...this.room.jobs()]; for (; budget-- && this.jobs.length;) this.jobs.shift()(); return !this.jobs.length; }
  size(w, h) {
    if (this.w === w && this.h === h) return; const { G } = this; this.w = w; this.h = h; for (const t of [this.deep, this.flat, this.under, this.underDeep, ...(this.glow || [])]) G.drop(t);
    this.deep = G.deep(w, h); this.flat = G.target(w, h); const u = [max(8, w >> 1), max(8, h >> 1)]; this.underDeep = G.deep(...u, 0); this.under = G.target(...u); this.glow = []; for (let i = 0, a = w, b = h; i < 6; i++) this.glow.push(G.target(a = max(2, a >> 1), b = max(2, b >> 1)));
  }
  /** The four chandeliers that matter most to a spot, as uniforms. */
  lights(S, x, z, y = 5) {
    const best = []; S.all.forEach((c, i) => { if (c.lit * c.fade < .01) return; const d = hypot(c.p[0] - x, (c.p[1] - y) * .5, c.p[2] - z), k = c.lit * c.scale * c.scale / (d * d + 9); best.push([k, c]); }); best.sort((a, b) => b[0] - a[0]);
    const lp = new Float32Array(LIGHTS * 4), lq = new Float32Array(LIGHTS * 4), lc = new Float32Array(LIGHTS * 3); for (let i = 0; i < LIGHTS; i++) { const c = best[i]?.[1]; lq[i * 4 + 3] = 1; if (!c) continue; lp.set([c.p[0], c.p[1] + .1 * c.scale, c.p[2], c.lit * c.scale * c.scale * c.fade * S.power], i * 4); lq.set(c.q, i * 4); lc.set(c.glow, i * 3); }
    return { uLp: lp, uLq: lq, uLc: lc };
  }
  cells(cam, reach) {
    const list = [], ci = round(cam.eye[0] / SIZE), cj = round(cam.eye[2] / SIZE); for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) { const x = (ci + i) * SIZE, z = (cj + j) * SIZE; if (sees(cam, [x, 5, z], 9.8)) list.push([hypot(x - cam.eye[0], z - cam.eye[2]), x, z, max(abs(i), abs(j))]); } return list.sort((a, b) => a[0] - b[0]);
  }
  /** Draws everything there is from one camera. `under` is the picture in the floor, which can do with less. */
  world(S, cam, base, under) {
    const { G, room, lamps, light } = this, gl = G.gl, V = { uVP: cam.vp, uEye: cam.eye }, all = S.all, e = cam.eye, off = p => hypot(p[0] - e[0], p[1] - e[1], p[2] - e[2]), near = Math.sqrt(S.near ?? 1);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
    // chandeliers: near ones in full, further ones with fewer and bigger beads
    const tiers = [[], [], []], seen = []; all.forEach(c => { if (c.fade < .02) return; const d = off(c.p); if (d > S.sight + 5 * c.scale || !sees(cam, c.p, 4.6 * c.scale)) return; seen.push(c); tiers[min(2, (d < 7.5 * c.scale * near ? 0 : d < 22 * c.scale * near ? 1 : 2) + (under ? 1 : 0))].push(c.row); }); seen.sort((a, b) => off(b.p) - off(a.p)); const rows = l => l.map(c => c.row);
    const N = lamps.now(S.between); tiers.forEach((t, l) => lamps.solid(t, l, base, V, N)); if (S.gone < .5) light.cords(rows(seen.filter(c => c.hook[1] > 0)), base, V, N);
    if (S.ball && !under) light.ball(base, V, { uInside: this.inside, uBall: S.ball, uBend: S.bend, uClear: S.clear });
    const cells = S.gone < 1 ? this.cells(cam, S.reach) : []; for (const [, x, z, k] of cells) {
      const L = this.lights(S, x, z), own = { uCell: [x, z], uDim: S.dim ** k }; room.walls(base, V, L, own, { uGilt: this.ornament.gilt }); if (S.top < 1) room.top(base, V, L, own, { uSkyward: room.fresco, uGone: S.top }); if (!under && !S.sea) room.floor(base, V, L, own, { uField: [x, z, HALF], uWood: room.wood, uUnder: this.under });
    }
    if (!under && S.sea) room.floor(base, V, this.lights(S, S.focus[0], S.focus[2]), { uDim: 1, uField: [e[0], e[2], 900], uWood: room.wood, uUnder: this.under });
    if (S.top > 0) light.sky(cam, base, { uSkyward: room.fresco, uHeaven: S.heaven });
    // light, which adds up, and cloth, which doesn't
    gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE); if (S.farther > 0) light.far(base, V, { uMiddle: S.cam.eye, uBar: S.bar, uBob: .8, uWake: S.wake, uDyed: S.dyed, uWave: S.wave, uFlare: S.farther });
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); lamps.veils(rows(seen.filter(c => c.live > .02)), base, V, N); if (S.glass > 0) for (const [, x, z, k] of cells.slice().reverse()) if (k < (under ? 1 : 2)) light.panes(base, V, { uCellAt: [x, 0, z], uHit: S.hit, uGlass: S.glass });
    gl.blendFunc(gl.ONE, gl.ONE); const close = seen.filter(c => off(c.p) < 26 * c.scale); lamps.flames(rows(seen), base, V, N); if (S.trail > 0) light.trails(rows(close.filter(c => c.live > .5 && c.scale < 9)), base, V, N, { uTrail: S.trail, uLong: S.long, uDye: S.trailDye, uWidth: S.wide });
    if (!under && S.spots > 0 && S.gone < .3) light.spots(rows(close.slice(-4)), 340, base, V, N, { uSpots: S.spots, uSpot: S.spot * (1 - S.gone * 3), uPlink: S.plink, uStill: S.still });
    if (!under && S.beam[2] > 0) for (const [, x, z, k] of cells) if (k < 2) light.beams(base, V, { uCellAt: [x, 0, z], uRay: S.ray, uBeam: S.beam.map(v => v * (1 - S.gone)) });
    if (!under) light.dust(420, base, V, { uMiddle: e, uPx: S.lines, uMote: S.mote }); gl.depthMask(true); gl.disable(gl.BLEND);
  }
  base(S) { const { room } = this; return { uEnv: room.env, uNet: room.net, uClock: S.clock, uTime: S.clock, uBeat: S.plink, uFire: S.fire, uHot: S.hot, uGold: S.gold, uSky: S.sky, uDark: S.dark, uUp: S.up, uDown: S.down, uNetK: S.net, uGlint: S.glint, uTrip: S.trip, uSway: S.sway, uWall: S.wall, uFog: S.fog, uFar: S.far, uGone: S.gone, uSea: S.sea, uDeep: S.deep, uShine: S.shine, uRing: S.rings, uFlame: 1, uDim: 1 }; }
  wipe(t, S) { const { G } = this, gl = G.gl; G.onto(t); gl.clearColor(...S.fog, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
  /** Looks round the ballroom from one spot, one side of the cube at a time. */
  peek(S, eye, i) { const t = this.inside.faces[i], cam = face(eye, i); this.wipe(t, S); this.world({ ...S, cam, farther: 0, spots: 0 }, cam, this.base({ ...S, shine: 0 }), false); this.G.gl.disable(this.G.gl.DEPTH_TEST); }
  draw(S, to = null) {
    const { G, P } = this, gl = G.gl, base = this.base(S); S.lines = this.h / S.cam.h; if (S.gone < 1 && (S.wild > 0 || this.wild > 0) && (this.skip = !this.skip)) { this.ornament.bake(S.clock, S.wild); this.wild = S.wild; }
    this.wipe(this.underDeep, S); this.world(S, upsideDown(S.cam), base, true); G.resolve(this.underDeep, this.under);
    this.wipe(this.deep, S); this.world(S, S.cam, base, false); G.resolve(this.deep, this.flat); gl.disable(gl.DEPTH_TEST);
    const g = this.glow; let from = this.flat; g.forEach((t, i) => { G.pass(P.down, t, { uT: from, uPx: [1 / from.w, 1 / from.h], uKnee: i ? 0 : 1.1 }); from = t; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = g.length - 1; i; i--) G.pass(P.down, g[i - 1], { uT: g[i], uPx: [.5 / g[i].w, .5 / g[i].h], uKnee: 0 }); gl.disable(gl.BLEND);
    G.pass(P.final, to, { uT: this.flat, uBloom: g[0], uTime: S.clock, uGlow: S.bloom, uFringe: S.fringe, uExpose: S.expose, uWash: S.wash, uTint: S.tint, uSize: [gl.drawingBufferWidth, gl.drawingBufferHeight] });
  }
}
