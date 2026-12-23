// Night, a thread, a spider, a web, dew, sunrise, and then everybody else's webs.
import { start, clamp, mix, smooth, norm, perspective, look } from './gl.js';
import { makeWorld } from './world.js';
import { makeWeb, SPIRAL, LINE } from './web.js';
import { makeSilk } from './silk.js';
import { makeSpider } from './spider.js';
import { makePost } from './post.js';
import { makeHarp, chordNote, degree, CHORDS } from './harp.js';
import { listen } from './hands.js';
import { icon } from './icon.js';

const canvas = document.querySelector('canvas');
if (!start(canvas)) { document.body.classList.add('dark'); throw new Error('WebGL 2 is not available'); }

const small = Math.min(screen.width, screen.height) < 700 || (navigator.hardwareConcurrency || 8) < 5;
const WORDS = [['hello', 'world'], ['hello', 'again'], ['still', 'here'], ['good', 'morning']];
const world = makeWorld(small ? .5 : 1), silk = makeSilk(), spider = makeSpider(small ? 640 : 1024), post = makePost(), harp = makeHarp();
let W, H, scale = .7, detail = .4, aspect, fov, D, web, night = 0, now = 0, frame = 0;

// Everything the camera and the weather can do. The phases set goals, the values follow.
const v = { elev: -14, sun: 1, focus: 0, dew: 0, wet: .22, stars: 1, cx: 0, cy: 0, lean: .62, yaw: 0, eyeY: 1.1, eyeZ: 0, pitch: .03, fade: 0, gust: 0, pad: 0, birds: 0 }, to = { ...v, fade: 1 };
const rate = { elev: .9, sun: .5, focus: .9, dew: 3, wet: .6, stars: .5, cx: 1.6, cy: 1.6, lean: 1.3, yaw: 1.1, eyeY: .35, eyeZ: .2, pitch: .35, fade: .8, gust: 2, pad: .6, birds: .4 };

function size() {
  const cap = small ? 1.4e6 : 2.8e6, dpr = Math.min(devicePixelRatio || 1, 2), k = Math.min(dpr, Math.sqrt(cap / (innerWidth * innerHeight))) * scale;
  W = Math.max(2, Math.round(innerWidth * k)); H = Math.max(2, Math.round(innerHeight * k));
  canvas.width = W; canvas.height = H; world.resize(W, H, detail); post.resize(W, H);
  const was = aspect; aspect = W / H; fov = aspect < 1 ? mix(.95, .628, smooth(.45, 1, aspect)) : .628; D = 1 / Math.tan(fov / 2);
  if (web && Math.abs(was - aspect) > .001) {
    const turned = aspect / web.born > 1.7 || aspect / web.born < .59;
    if (turned) rebuild(); else { web.stretch(aspect); spider.x *= aspect / was; }
  }
}
// A window that changes this much needs a different web. She does not make a fuss about it.
function rebuild() {
  const p = phase, was = web; web = makeWeb(aspect, 11 + night * 7, WORDS[night % WORDS.length], small ? 1.5 : 1); web.born = aspect;
  if (['free', 'dew', 'sunrise', 'world'].includes(p.name)) { web.finish(); web.settle(1.5); web.letter(); web.letters.forEach(l => { l.done = 1e3; }); web.dew = v.dew; spider.x = web.x(web.hub); spider.y = web.y(web.hub); broken.length = 0; }
  else if (was) go('line');
}

// --- playing
const rings = world.rings; let ringAt = 0;
const ring = (strength, hue, delay = 0) => { rings.set([now + delay, strength, hue, 0], ringAt * 4); ringAt = (ringAt + 1) % 16; };
const panOf = x => clamp(x / aspect, -1, 1) * .8;
let touched = -99, heard = [], alarm = 0, alarmAt = [0, 0], lastNote = 0, lap = 0;

function sound(s, x, strength) {
  const inner = 1 - web.turnOf[s], k = web.kind[s], midi = k === LINE ? 38 : k === SPIRAL ? degree(6 + inner * 15) : degree(1 + inner * 3 + (web.spokeOf[s] * 7 % 5));
  if (now - lastNote > .022) { lastNote = now; harp.pluck(midi, strength * (k === SPIRAL ? .34 : .5), { pan: panOf(x) }); }
  heard.push([now, midi, strength]); if (heard.length > 14) heard.shift();
  ring(.35 + strength * .9, (midi % 12) / 12, .15);
}
// The pointer went from a to b on the web. Every thread in between gets plucked.
function strum(ax, ay, bx, by, speed) {
  const P = web.P, dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy); if (l < 1e-5) return;
  const hits = [], k = clamp(speed * .35, .25, 1);
  for (let s = 0; s < web.ns; s++) {
    if (!web.live[s]) continue;
    const a = web.A[s] * 3, b = web.B[s] * 3, ex = P[b] - P[a], ey = P[b + 1] - P[a + 1], d = dx * ey - dy * ex; if (Math.abs(d) < 1e-9) continue;
    const qx = P[a] - ax, qy = P[a + 1] - ay, t = (qx * ey - qy * ex) / d, u = (qx * dy - qy * dx) / d;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) hits.push([t, s]);
  }
  hits.sort((p, q) => p[0] - q[0]).slice(0, 14).forEach(([, s]) => {
    const f = k * (web.kind[s] === SPIRAL ? 1.5 : 2.6);
    for (const i of [web.A[s], web.B[s]]) web.hit(i, dx / l * f * .5, dy / l * f * .5, -f);
    sound(s, bx, k); alarm = Math.min(3, alarm + k * .16); alarmAt = [bx, by];
  });
  if (hits.length) { touched = now; if (phase.name === 'line') phase.woken ??= phase.t; }
}

// --- things that break and fall
const falling = [], broken = []; let grab = null;
const shed = (d, x, y, z, vx, vy, vz) => { if (falling.length < 320) falling.push({ x, y, z, vx, vy, vz, r: d.r }); d.drop = 2.5; };
function shake(dt) {
  const { P, V, bead, curve } = web;
  for (let i = frame % 4; i < bead.length; i += 4) {
    const d = bead[i]; if (d.drop > 0) { d.drop = Math.max(0, d.drop - dt * 4 * .12); continue; } if (web.dew < .5 || d.r < .0035) continue;
    const j = (curve[d.c][1] >= 0 ? curve[d.c][1] : curve[d.c][0]) * 3, q = V[j] * V[j] + V[j + 1] * V[j + 1] + V[j + 2] * V[j + 2];
    if (q > 7 && Math.random() < dt * 4 * Math.min(6, q * .16)) shed(d, P[j], P[j + 1], P[j + 2], V[j] * .5, V[j + 1] * .5, Math.max(-1, V[j + 2] * .4));
  }
  for (let i = falling.length; i--;) { const d = falling[i]; if (d.held) continue; d.vy -= 6.5 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; if (d.y < -1.4 || d.z > D) falling.splice(i, 1); }
}
function snap(g) {
  const near = g.list.filter(n => n.w > .62), gone = new Set(near.map(n => n.i)), cut = [];
  for (let s = 0; s < web.ns; s++) if (web.live[s] && (gone.has(web.A[s]) || gone.has(web.B[s]))) { cut.push(s); web.cut(s); }
  if (!cut.length) return;
  const x = web.x(near[0].i), was = new Set(cut);
  web.bead.forEach(d => { const c = web.curve[d.c]; if (was.has(c[4]) || was.has(c[5])) shed(d, web.x(c[0]) + (Math.random() - .5) * .04, web.y(c[0]) + (Math.random() - .5) * .04, .03, (Math.random() - .5) * 1.4, Math.random() * 1.2 - .2, Math.random() * .5); });
  gone.forEach(i => { if (i !== web.hub) web.placed[i] = 0; });
  harp.snap(); [33, 40, 52].forEach((m, i) => harp.pluck(m, .5, { pan: panOf(x), delay: i * .03 })); ring(1.8, .05); broken.push({ x: g.x0, y: g.y0, near, cut, at: now }); alarm = 3; alarmAt = [g.x0, g.y0];
}
// The first live thread at a point, plus one; 0 when there is none.
function holds(i) { for (let s = 0; s < web.ns; s++) if (web.live[s] && (web.A[s] === i || web.B[s] === i)) return s + 1; return 0; }
function mend(b) {
  b.near.forEach(n => web.put(n.i, n.x, n.y)); b.cut.sort((p, q) => web.kind[p] - web.kind[q] || web.turnOf[q] - web.turnOf[p]); b.k = 0;
}
// A few threads a second until the hole is gone.
function darn(dt) {
  for (const b of broken) { if (b.k === undefined) continue; b.k += dt * Math.max(14, b.cut.length / 1.5); while (b.cut.length && b.k > 1) { const s = b.cut.shift(); b.k--; web.lay(s); web.hit(web.A[s], 0, 0, -.6); if (now - lastNote > .07) { lastNote = now; harp.pluck(chordNote(lap, 5 + b.cut.length % 9), .22, { pan: panOf(b.x) }); } } }
  for (let i = broken.length; i--;) if (!broken[i].cut.length) broken.splice(i, 1);
}

const hands = listen(canvas, {
  first: () => { harp.unlock(); },
  place: (px, py) => { // where a point on the glass is on the web
    const t = Math.tan(fov / 2), x = (px * 2 - 1) * t * aspect, y = (1 - py * 2) * t, e = eye(), c = Math.cos(v.yaw), s = Math.sin(v.yaw), k = e[2] / Math.max(.2, c - x * s);
    return [e[0] + (x * c + s) * k, e[1] + y * k];
  },
  move: (a, b, speed) => { if (phase.name === 'dew') return; strum(a[0], a[1], b[0], b[1], speed); },
  grab: p => {
    const list = []; for (let i = 0; i < web.nn; i++) { if (!web.placed[i] || !holds(i)) continue; const d = Math.hypot(web.x(i) - p[0], web.y(i) - p[1]), w = Math.exp(-d * d * 55); if (w > .06) list.push({ i, x: web.x(i), y: web.y(i), w }); }
    list.sort((a, b) => b.w - a.w); if (!list.length || list[0].w < .4) return false; grab = { x: p[0], y: p[1], x0: p[0], y0: p[1], list }; touched = now; return true;
  },
  pull: p => { if (!grab) return; grab.x = p[0]; grab.y = p[1]; touched = now; if (Math.hypot(p[0] - grab.x0, p[1] - grab.y0) > .5 && phase.name !== 'line') { snap(grab); grab = null; } },
  drop: () => {
    if (!grab) return; const l = Math.hypot(grab.x - grab.x0, grab.y - grab.y0), k = clamp(l * 2.6, .15, 1), i = grab.list[0].i, s = holds(i) - 1;
    if (s >= 0) { sound(s, grab.x0, k); harp.pluck(38, k * .4, { pan: panOf(grab.x0) }); ring(k * 1.5, .1); } grab.list.forEach(n => web.hit(n.i, 0, 0, -3 * k * n.w)); alarm = Math.min(3, alarm + k * 1.4); alarmAt = [grab.x0, grab.y0]; if (phase.name === 'line') phase.woken ??= phase.t; grab = null;
  },
});

// --- the spider's errands
const goal = { x: 0, y: 1.5, face: undefined, stiff: 60 }; let silkFrom = null, errand = null;
const grip = (x, y) => { let b = -1, bd = .10 * .10; for (let i = 0; i < web.nn; i++) { if (!web.placed[i] || i >= web.plumb[0] && i <= web.plumb.at(-1) && !web.live[web.line[0]]) continue; const dx = web.P[i * 3] - x, dy = web.P[i * 3 + 1] - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; b = i; } } return b < 0 ? null : [b, web.x(b), web.y(b)]; };
const where = i => web.where(i);
const home = (k = 40) => { goal.x = web.x(web.hub); goal.y = web.y(web.hub); goal.stiff = k; };

// Resting, she sits head down in the middle and listens. Tug hard enough and she comes to see what it is.
function rest(dt) {
  if (errand) {
    errand.t += dt; const d = Math.hypot(spider.x - errand.x, spider.y - errand.y);
    if (errand.back) { home(26); goal.face = undefined; if (Math.hypot(spider.x - goal.x, spider.y - goal.y) < .05) errand = null; return; }
    goal.x = errand.x; goal.y = errand.y; goal.stiff = 95; goal.face = d > .1 ? undefined : spider.a;
    if (d < .09 && errand.there === undefined) { errand.there = errand.t; if (errand.fix) mend(errand.fix); }
    if (errand.there !== undefined) { spider.wave = smooth(0, .25, errand.t - errand.there) * smooth(1.5, 1.2, errand.t - errand.there); if (errand.t - errand.there > 1.6) { spider.wave = 0; errand.back = true; } }
    if (errand.t > 6) { spider.wave = 0; errand.back = true; }
    return;
  }
  home(30); const b = broken.find(b => b.k === undefined && now - b.at > .7);
  if (b) { errand = { x: b.x, y: clamp(b.y, -.85, .85), t: 0, fix: b }; return; }
  if (alarm > 1.5) { const l = Math.hypot(alarmAt[0] - goal.x, alarmAt[1] - goal.y); if (l > .16) { errand = { x: mix(goal.x, alarmAt[0], Math.max(.1, 1 - .13 / l)), y: clamp(mix(goal.y, alarmAt[1], Math.max(.1, 1 - .13 / l)), -.86, .86), t: 0 }; alarm = 0; return; } }
  goal.face = alarm > .12 ? Math.atan2(alarmAt[1] - goal.y, alarmAt[0] - goal.x) : now - touched > 5 ? -Math.PI / 2 : spider.a;
}

// --- phases
let phase = { name: '', t: 0 };
const PH = {
  // One thread in the dark. Touch it, or wait.
  line: {
    enter() {
      web = makeWeb(aspect, 11 + night * 7, WORDS[night % WORDS.length], small ? 1.5 : 1); web.born = aspect; web.plumb.forEach(i => web.put(i, ...where(i))); web.line.forEach(web.lay);
      Object.assign(to, { elev: -14, sun: 1, focus: 0, dew: 0, wet: .22, stars: 1, cx: 0, cy: 0, lean: .62, yaw: 0, eyeY: 1.1, eyeZ: 0, pitch: .03, pad: 0, birds: 0 });
      Object.assign(spider, { hang: 1, x: web.x(web.hub), y: 1.42, vx: 0, vy: 0, a: -Math.PI / 2, spin: .5, tip: 0, fade: 1 }); silkFrom = null; errand = null; broken.length = 0; document.title = 'Under construction';
      falling.length = 0; falling.push(phase.drop = { x: 0, y: .3, z: .01, vx: 0, vy: 0, vz: 0, r: .004, held: true });
    },
    // The first drop of the night runs down it. When it lets go, she comes to look.
    tick() {
      const t = phase.t, d = phase.drop; goal.x = web.x(web.hub); goal.y = 1.42; goal.stiff = 40; to.cy = -.04; to.cx = web.x(web.hub);
      if (d.held) { d.y = .34 - .34 * smooth(.4, 5.2, t); d.x = lineX(d.y); d.z = lineZ(d.y) + .012; d.r = .004 + .021 * smooth(0, 3.2, t); if (t > 5.8 || phase.woken !== undefined && t > phase.woken + .12) { d.held = false; d.vy = -.1; phase.off = t; [81, 74, 69].forEach((m, i) => harp.pluck(m, .4, { delay: i * .13 })); web.hit(web.plumb[Math.round(web.down(0))], 0, 0, 1.5); ring(.8, .5, .2); } }
      if (phase.off !== undefined && t > phase.off + 1) go('descend');
    },
  },
  descend: {
    tick() {
      const t = phase.t, hy = web.y(web.hub), f = .34 * smooth(0, .9, t) + .30 * smooth(1.5, 2.3, t) + .36 * smooth(3.1, 4.4, t); goal.y = mix(1.42, hy, f); goal.x = lineX(goal.y); goal.stiff = 34; goal.face = -Math.PI / 2;
      spider.spin = .75 * Math.cos(t * 1.15) * smooth(5.6, 3.6, t); spider.hang = smooth(5.6, 4.7, t);
      const near = smooth(.9, 2, t) * smooth(6.4, 5.2, t); to.lean = near * .66; to.cx = goal.x * near; to.cy = spider.y * near;
      const i = Math.max(1, Math.round(web.down(spider.y))); web.hit(web.plumb[i], 0, 0, .12 * Math.sin(now * 20) * Math.min(1, spider.speed)); if (Math.abs(spider.vy) > .25 && now - lastNote > .16) { lastNote = now; harp.pluck(degree(2 + (1 - spider.y) * 3), .10, { soft: 1 }); }
      to.elev = -12; if (t > 5.4) go('moor');
    },
  },
  // Lines out to the edges of the window.
  moor: {
    enter() { const c = web.spokes.filter(s => s.corner), n = c.length; phase.list = [0, 4, 2, 6, 1, 5, 3, 7].filter(i => i < n).map(i => c[i]); to.lean = 0; to.cx = to.cy = 0; to.elev = -11; },
    tick() {
      home(80); const each = .40, k = Math.floor(phase.t / each), s = phase.list[k]; if (!s) { web.free = true; return go('frame'); }
      const t = smooth(.10, .85, phase.t / each - k), list = [...s.chain, ...s.moor.map(m => m[1])]; goal.face = s.a;
      web.span(list, t); layPlaced(s.springs); layPlaced(s.moor.map(m => m[0])); if (t >= 1 && !s.hit) { s.hit = 1; strike(s, 1.6); harp.pluck([38, 50, 45, 57, 42, 54, 47, 61][k], .62, { pan: panOf(s.corner.x) }); ring(.6, k / 8, .1); }
    },
  },
  frame: {
    enter() { const s = web.spokes, a = s.findIndex(q => q.corner); phase.path = [web.hub, s[a].turn[4], s[a].turn.at(-1), ...s.map((_, i) => s[(a + i) % s.length].end), s[a].end, s[a].turn.at(-1), s[a].turn[4], web.hub]; phase.a = a; },
    tick() {
      const L = along(phase.path, phase.t * 1.6 + .9 * phase.t * phase.t * .35); goal.x = L.x; goal.y = L.y; goal.stiff = 1; goal.face = undefined; const N = web.N, k = L.i - 2;
      if (k >= 0 && k <= N) { const s = web.spokes, at = i => s[(phase.a + i) % N];
        let c0 = Math.min(k, N - 1); while (!at(c0).corner) c0--; let c1 = c0 + 1; while (!at(c1).corner) c1++;
        const list = []; for (let i = c0; i <= c1; i++) list.push(at(i).end); const a = where(list[0]), b = where(list.at(-1)), l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        web.span(list, k >= N ? 1 : Math.hypot(L.x - a[0], L.y - a[1]) / l); for (let i = 0; i < Math.min(k + 1, N); i++) if (!web.placed[at(i).end]) web.put(at(i).end, ...where(at(i).end));
        for (let i = 0; i < Math.min(c1, N); i++) if (!web.live[at(i).rim] && web.placed[at(i).end] && web.placed[at(i + 1).end]) web.lay(at(i).rim);
        silkFrom = k < N ? at(k).end : null; if (at(k % N).corner && phase.last !== k) { phase.last = k; harp.pluck(chordNote(1, 2 + (k * 3 % 7)), .42, { pan: panOf(L.x) }); web.hit(at(k).end, 0, 0, 1.2); }
      } else silkFrom = null;
      to.elev = -10; if (L.done) { web.spokes.forEach(s => web.lay(s.rim)); go('spokes'); }
    },
  },
  spokes: {
    enter() { phase.list = web.spokes.filter(s => !s.corner); web.line.forEach(web.cut); silkFrom = null; },
    tick() {
      home(80); const each = .185, k = Math.floor(phase.t / each);
      for (let i = Math.max(0, k - 2); i <= Math.min(k, phase.list.length - 1); i++) { const s = phase.list[i], t = smooth(0, 1.15, phase.t / each - i); web.span(s.chain, t); layPlaced(s.springs); if (t >= 1 && !s.hit) { s.hit = 1; strike(s, 1); harp.pluck(chordNote(i < 12 ? 2 : 3, 3 + Math.round((1 - Math.cos(s.a - 1.6)) * 4)), .36, { pan: panOf(Math.cos(s.a) * s.l) }); ring(.4, i / 24, .1); } }
      const s = phase.list[Math.min(k, phase.list.length - 1)]; goal.face = s.a; to.elev = -9.4; if (k > phase.list.length + 2) go('hub');
    },
  },
  hub: { tick() { home(60); goal.face = phase.t * 7; const all = [0, 1, 2].flatMap(k => web.spokes.map(s => s.hubs[k]).filter(q => q !== undefined)); for (let i = 0; i < Math.min(all.length, phase.t * all.length / .9); i++) web.lay(all[i]); to.elev = -9; if (phase.t > 1) go('spiral'); } },
  // Out to the rim, and round and round towards the middle.
  spiral: {
    enter() {
      const path = []; let S = 0, prev = where(web.hub);
      web.spiral.forEach((q, i) => { const a = where(q.from), b = where(q.at); if (q.first || !i) { S += Math.hypot(a[0] - prev[0], a[1] - prev[1]); } const s0 = S; S += Math.hypot(b[0] - a[0], b[1] - a[1]); path.push([s0, S]); prev = b; });
      phase.path = path; phase.S = S; phase.s = 0; phase.i = 0; phase.len = clamp(S / 3.3, 14, 22); phase.k = 0; let sum = 0; phase.v = u => .13 + .87 * smooth(0, .30, u) * (1 - .72 * smooth(.88, 1, u)); for (let i = 0; i < 200; i++) sum += phase.v((i + .5) / 200) / 200; phase.norm = 1 / sum;
    },
    tick(dt) {
      const pace = 1 - .8 * smooth(.35, .8, alarm); phase.k += dt * pace / phase.len; phase.s += dt * pace / phase.len * phase.S * phase.norm * phase.v(phase.k) + (phase.i ? 0 : dt * 1.6);
      const all = web.spiral; while (phase.i < all.length && phase.s >= phase.path[phase.i][1]) { layTurn(all[phase.i]); phase.i++; }
      const i = Math.min(phase.i, all.length - 1), q = all[i], [a0, a1] = phase.path[i], a = where(q.from), b = where(q.at); let x, y;
      if (phase.s < a0) { const p = i ? where(all[i - 1].at) : where(web.hub), z0 = i ? phase.path[i - 1][1] : 0, f = (phase.s - z0) / (a0 - z0 || 1); x = mix(p[0], a[0], f); y = mix(p[1], a[1], f); silkFrom = null; }
      else { const f = clamp((phase.s - a0) / (a1 - a0)); x = mix(a[0], b[0], f); y = mix(a[1], b[1], f); silkFrom = q.from; }
      const hx = web.x(web.hub), hy = web.y(web.hub), l = Math.hypot(x - hx, y - hy) || 1, inw = Math.min(.045, l * .3); goal.x = x - (x - hx) / l * inw; goal.y = y - (y - hy) / l * inw; goal.stiff = 1; goal.face = alarm > .5 ? Math.atan2(alarmAt[1] - spider.y, alarmAt[0] - spider.x) : undefined;
      to.elev = mix(-9, -5.2, phase.s / phase.S); if (phase.i >= all.length) go('write');
    },
  },
  // The part of the web that everybody notices.
  write: {
    enter() { silkFrom = null; web.letter(); phase.S = web.letters.reduce((s, l) => s + l.pts.at(-1).s, 0); phase.d = 0; phase.n = 0; phase.pause = 0; },
    tick(dt) {
      if (phase.t < .5) { const p = web.unpin(web.letters[0].pts[0].pin); goal.x = p[0]; goal.y = p[1]; goal.stiff = 60; goal.face = undefined; return; }
      const pace = 1 - .8 * smooth(.35, .8, alarm); phase.d += dt * pace * phase.S / 7.4;
      let d = phase.d, l = web.letters[0]; for (l of web.letters) { const len = l.pts.at(-1).s; if (d <= len) break; l.done = l.pts.length; d -= len; }
      const k = l.pts.findIndex(p => p.s >= d); if (k > 0) { const a = l.pts[k - 1], b = l.pts[k], f = (d - a.s) / (b.s - a.s || 1); l.done = k - 1 + f; const p = web.unpin(a.pin), q = web.unpin(b.pin); goal.x = mix(p[0], q[0], f); goal.y = mix(p[1], q[1], f) + .02; goal.stiff = 1; goal.face = undefined; if (Math.floor(phase.d / .16) !== phase.n) { phase.n = Math.floor(phase.d / .16); harp.pluck(chordNote(l.k ? 7 : 4, 6 + phase.n * 5 % 8), .2, { pan: panOf(goal.x) }); const g = grip(goal.x, goal.y); if (g) web.hit(g[0], 0, 0, .5); } }
      to.elev = mix(-5.2, -4, phase.d / phase.S); to.birds = .3; if (phase.d >= phase.S) { web.letters.forEach(q => { q.done = q.pts.length; }); document.title = WORDS[night % WORDS.length].join(' '); go('dew'); }
    },
  },
  // Close enough to see what is in the drops.
  dew: {
    tick(dt) {
      rest(dt); const t = phase.t, hx = web.x(web.hub), hy = web.y(web.hub), wide = aspect > 1 ? 1 : .3; to.dew = smooth(.8, 8, t); to.wet = 1; to.elev = mix(-4, -.9, smooth(0, 9, t)); to.birds = .7;
      const k = smooth(.2, 3.2, t) * smooth(12.6, 10.2, t); to.lean = (aspect > 1 ? .75 : .62) * k; to.yaw = -.36 * k * wide; to.cx = hx * k + (.10 * wide + .22 * wide * smooth(1.5, 11, t)) * k; to.cy = (hy - .035 + t * .004) * k; to.pad = .25;
      if (t > 1 && now - lastNote > .42 + Math.random() * .5) { lastNote = now; harp.pluck(chordNote(2 + Math.floor(t / 4), 9 + Math.random() * 7 | 0), .10 + Math.random() * .06, { pan: Math.random() - .5, soft: .4 }); }
      if (t > 11.4) go('sunrise');
    },
  },
  sunrise: { enter() { Object.assign(to, { lean: 0, yaw: 0, cx: 0, cy: 0, stars: 0, dew: 1, wet: 1, elev: 1, pad: 1, birds: 1 }); }, tick(dt) { rest(dt); to.elev = mix(-.9, 1.3, smooth(0, 7, phase.t)); if (phase.t > 3 && !phase.a) { phase.a = 1; [38, 45, 50, 54, 57, 61, 64, 69].forEach((m, i) => harp.pluck(m, .6, { pan: i / 5 - .7, delay: i * .14 })); web.hit(web.hub, 0, 0, -2); } if (phase.t > 9.5) go('world'); } },
  // And then you look past it.
  world: {
    enter() { Object.assign(to, { focus: 1, eyeY: 4.1, pitch: -.125, eyeZ: 1.2 }); touched = -99; heard = []; greet(.6, 1); },
    tick(dt) { rest(dt); to.elev = mix(1.3, 1.5, phase.t / 14); if (phase.t > 3.6 && !phase.a) { phase.a = 1; answer(motif(), 0, 1); } if (phase.t > 8.4 && !phase.b) { phase.b = 1; answer(motif(), 12, .7); } if (phase.t > 13) go('free'); },
  },
  free: {
    enter() { phase.said = now; phase.end = 200; },
    tick(dt) {
      rest(dt); const quiet = now - touched, t = phase.t; to.focus = quiet < 3 || errand || broken.length ? 0 : 1; to.elev = 1.5 + 2.6 * smooth(10, 220, t);
      const last = heard.at(-1); if (last && now - last[0] > 1.3) { const n0 = heard[0][0], notes = heard.slice(-10).map(([q, m, k]) => [Math.min(q - n0, 3), m, k]); answer(notes, 0, .9); answer(notes, 12, .5, 2.1); heard = []; phase.said = now + 5; }
      if (now - phase.said > 7.5 && quiet > 7) { phase.said = now + Math.random() * 4; answer(motif(1), [0, 0, 12, -12][Math.random() * 4 | 0], .55); }
      if (t > phase.end && quiet > 25 && !document.hidden) go('dusk');
    },
  },
  // Taken down every evening.
  dusk: {
    enter() { Object.assign(to, { focus: 0, eyeY: 1.1, pitch: .03, eyeZ: 0, sun: 0, dew: 0, elev: 9, pad: .15, birds: .2 }); document.title = 'Down for maintenance'; phase.i = web.spiral.length; errand = null; },
    tick(dt) {
      const t = phase.t; if (t > 5) { to.elev = -14; to.stars = smooth(9, 14, t); to.birds = 0; to.pad = 0; } if (t < 6) { rest(dt); return; }
      const n = web.spiral.length, u = clamp((t - 6) / 9), i = Math.floor(n * (1 - u * u * (3 - 2 * u))); while (phase.i > i) { const q = web.spiral[--phase.i]; q.on.forEach(web.cut); web.placed[q.mid] = 0; if (now - lastNote > .09) { lastNote = now; harp.pluck(chordNote(Math.floor(phase.i / 60), 2 + phase.i % 9), .12, { pan: panOf(web.x(q.at)), soft: 1 }); } }
      web.letters.forEach(l => { l.done = Math.min(l.done, l.pts.length * (1 - smooth(6, 9, t))); });
      if (t < 15.2) { const q = web.spiral[Math.max(0, Math.min(n - 1, phase.i - 1))], p = where(q.at); goal.x = p[0]; goal.y = p[1]; goal.stiff = 1; goal.face = undefined; return; }
      if (!phase.up) { phase.up = 1; web.plumb.forEach(i => web.put(i, ...where(i))); web.line.forEach(web.lay); }
      const k = Math.floor((t - 15.2) / .07); web.spokes.forEach((s, i) => { if (i <= k) { s.springs.forEach(web.cut); s.hubs?.forEach(web.cut); } if (i <= k - 6) { web.cut(s.rim); s.moor?.forEach(m => web.cut(m[0])); } }); if (t < 16.4) home(40);
      else { goal.y = mix(web.y(web.hub), 1.5, smooth(16.4, 19.5, t)); goal.x = lineX(goal.y); goal.stiff = 40; goal.face = Math.PI / 2; } if (t > 20.5) { night++; go('line'); }
    },
  },
};
function go(name) { phase = { name, t: 0 }; PH[name].enter?.(); }

const lineZ = y => web.z(web.plumb[Math.round(web.down(y))]);
const lineX = y => { const i = web.down(y), a = web.plumb[i | 0], f = i % 1; return web.placed[a] ? mix(web.x(a), web.x(a + 1), f) : web.x(web.hub); };
const layPlaced = list => { for (const s of list) if (!web.live[s] && web.placed[web.A[s]] && web.placed[web.B[s]]) web.lay(s); };
const strike = (s, k) => s.chain.forEach((i, j) => web.hit(i, 0, 0, k * Math.sin(j / s.chain.length * 3.14)));
function layTurn(q) {
  const a = where(q.from), b = where(q.at); web.put(q.mid, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (web.z(q.from) + web.z(q.at)) / 2); q.on.forEach(web.lay); web.hit(q.at, 0, 0, -.35);
  lap = q.l; if (now - lastNote > .068) { lastNote = now; const s = web.spokes[q.i], up = 1 - q.l / 22; if (q.l !== phase.lap) { phase.lap = q.l; if (now - (phase.bass ?? -9) > .8) { phase.bass = now; const c = CHORDS[q.l % CHORDS.length]; harp.pluck(c[0], .34, { soft: .6 }); harp.pluck(c[1], .22, { pan: .2, soft: .5, delay: .03 }); } }
    harp.pluck(chordNote(q.l, 4 + Math.round(up * 5 + (1 - Math.cos(s.a + 1.57)) * 3)), .20 + .10 * up + .06 * Math.random(), { pan: panOf(b[0]) }); if (frame % 5 === 0) ring(.28, q.i / web.N, .1); }
}
function along(path, s) { for (let i = 0; i < path.length - 1; i++) { const a = where(path[i]), b = where(path[i + 1]), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s <= l) return { x: mix(a[0], b[0], s / l), y: mix(a[1], b[1], s / l), i }; s -= l; } const e = where(path.at(-1)); return { x: e[0], y: e[1], i: path.length - 1, done: true }; }

// hel-lo-world, five notes; the meadow says it back
const motif = loose => (loose && Math.random() < .5 ? [[0, 69, .5], [.24, 66, .5], [.48, 62, .6]] : [[0, 57, .7], [.30, 62, .7], [.62, 64, .6], [.92, 69, .8], [1.45, 66, .7]]);
function greet(delay, k) { motif().forEach(([t, m, g]) => { harp.pluck(m, g * .55 * k, { delay: t + delay }); harp.pluck(m - 12, g * .35 * k, { delay: t + delay }); ring(g * 1.8, m % 12 / 12, t + delay); }); web.hit(web.hub, 0, 0, -3); }
function answer(notes, up, k, late = 0) {
  notes.forEach(([t, m, g]) => { for (let j = 0; j < 3; j++) harp.pluck(m + up + (j === 2 ? 12 : 0), g * k * (.5 - j * .12), { far: .45 + j * .25, pan: Math.random() * 1.8 - .9, delay: late + t + j * (.09 + Math.random() * .12) }); ring(g * k * 1.7, (m % 12) / 12, late + t); });
}

const eye = () => { const z = D * (1 - v.lean); return [v.cx + Math.sin(-v.yaw) * z, v.cy, z * Math.cos(v.yaw)]; };
const MOON = norm([-.34, .40, -.85]);

let prev = 0, slow = 0, easy = 0, settled = false, skip = 20;
function loop(ms) {
  requestAnimationFrame(loop); const raw = (ms - prev) / 1000; prev = ms; const dt = clamp(raw, .001, .06); now += dt; frame++;
  // Start with few pixels and add more while that goes well. Once it does not, take some away again, first in the meadow
  // and then everywhere, and stop adding. A very long frame counts for a lot.
  // The first frames say nothing, they are spent on compiling, and neither does the one after a pause or a change of size.
  if (skip) skip--;
  else {
    slow = raw > .024 ? slow + Math.min(raw, 1) * (raw > .1 ? 2 : 1) : Math.max(0, slow - raw * .5); easy = raw > .024 ? 0 : easy + raw;
    if (slow > 1.8) { slow = 0; skip = 2; settled = true; if (detail > .3) { detail *= .7; world.resize(W, H, detail); } else if (scale > .45) { scale *= .8; size(); } }
    else if (!settled && easy > .6) {
      if (scale < 1) { easy = 0; skip = 2; scale = Math.min(1, scale + .15); size(); }
      else if (detail < 1 && v.focus > .4) { easy = 0; skip = 2; detail = Math.min(1, detail + .15); world.resize(W, H, detail); }
    }
  }
  phase.t += dt; alarm = Math.max(0, alarm - dt * .55); PH[phase.name].tick?.(dt);
  for (const k in v) v[k] += (to[k] - v[k]) * (1 - Math.exp(-dt * rate[k] * (k === 'focus' && to.focus < v.focus ? 3 : 1)));
  web.dew = v.dew;

  const wind = { t: now, x: .5 + v.gust * 5, z: .35 + v.gust * 5 }; to.gust = clamp(Math.sin(now * .13) * Math.sin(now * .31 + 1) * 1.6 - .75) * .6;
  web.step(Math.min(dt, 1 / 40), wind, hands.air, grab); shake(dt); darn(dt);
  if (goal.stiff === 1) { const f = 1 - Math.exp(-dt * 26), x = mix(spider.x, goal.x, f), y = mix(spider.y, goal.y, f); spider.vx = (x - spider.x) / dt; spider.vy = (y - spider.y) / dt; const vx = spider.vx, vy = spider.vy; spider.step(dt, { x: spider.x, y: spider.y, face: goal.face, stiff: 0 }, web, grip); spider.x = x; spider.y = y; spider.vx = vx; spider.vy = vy; }
  else spider.step(dt, goal, web, grip);
  if (spider.hang < .5) spider.z += ((grip(spider.x, spider.y) ? web.z(grip(spider.x, spider.y)[0]) : 0) + .026 - spider.z) * Math.min(1, dt * 14);
  if (spider.stride && spider.foot.node >= 0) { web.hit(spider.foot.node, 0, 0, -.10); if (frame % 2) harp.tick(.012 + .010 * Math.min(1, spider.speed), panOf(spider.x)); }

  const dayness = smooth(-9, 1, v.elev), e = eye(), lens = 1 / Math.max(.2, D * (1 - v.lean)), near = lens * (1 - v.focus);
  const sway = Math.sin(now * .055) * .9 * v.focus, S = { time: now, elev: v.elev, east: v.sun, az: aspect > 1 ? .155 : .06, fov, eye: [sway + hands.x * .16, v.eyeY + Math.sin(now * .09) * .12 * v.focus, v.eyeZ - v.focus * 1.2 * Math.sin(now * .023)], yaw: v.yaw, pitch: v.pitch, focus: v.focus, blur: .1 * near, dew: v.wet, gust: v.gust, stars: v.stars, fog: 1, env: frame < 3 || frame % (v.lean > .05 || v.yaw ? 3 : 10) === 0 };
  world.draw(S, post.scene);
  const extra = []; if (silkFrom !== null && web.placed[silkFrom]) { const a = [web.x(silkFrom), web.y(silkFrom), web.z(silkFrom)], c = spider.spinneret(); extra.push([a, a.map((q, i) => (q + c[i]) / 2), c, SPIRAL, 3]); }
  silk.load(web, extra, falling, v.focus > .6 ? .005 : v.focus > .3 ? .003 : 0);

  const air = world.air, moon = (1 - smooth(-9, -2.5, v.elev)) * 1.9 + .2 * (1 - dayness), sunK = air.sun[0] / 12, key = norm(world.sun.map((q, i) => mix(MOON[i], q, clamp(sunK * 6)))), keyCol = air.sun.map((q, i) => q + [.55, .78, 1.25][i] * moon);
  const view = look(e, v.yaw, 0), wv = world.view, sv = [0, 1, 2].map(i => wv[i] * key[0] + wv[4 + i] * key[1] + wv[8 + i] * key[2]), focal = H / 2 / Math.tan(fov / 2), iris = .1 * H, veil = 1 - .76 * smooth(.3, 1, v.focus);
  const u = { uView: view, uProj: perspective(fov, aspect, .02, 60), uRes: [W, H], uFocal: focal, uIris: iris, uNear: near, uEye: e, uKey: key, uKeyCol: keyCol, uAmb: air.amb, uMist: air.mist, uZen: air.zen, uAway: air.away, uDew: v.dew, uGain: veil, uTime: now, uSunV: sv, uEnv: world.env, uSunCol: keyCol, uMoonCol: [0, 0, 0], uFill: air.zen.map((q, i) => q * .5 + air.away[i] * .25 + [.05, .075, .13][i] * moon), uWords: 1 - smooth(.15, .8, v.focus) };
  const depth = Math.max(.05, (spider.x - e[0]) * Math.sin(v.yaw) + (e[2] - spider.z) * Math.cos(v.yaw)), seen = spider.y < 1.45; if (seen) spider.render(u);
  post.scene.bind(); silk.draw(u); if (seen) { spider.fade = 1 - .5 * smooth(.4, 1, v.focus); spider.draw(u, focal / depth, Math.min(iris * Math.abs(1 / depth - near), H * .03)); }
  post.draw({ expo: mix(1.5, .52, smooth(-13, 0, v.elev)) * (1 - dayness * mix(.14, .06, v.focus)), bloom: mix(.16, .11, dayness), fade: v.fade, time: now });
  harp.ambience({ night: 1 - smooth(-9, -4, v.elev), dawn: v.birds, sun: v.pad, wind: v.gust }); icon(web, spider, frame, phase.name);
}

size(); go('line'); addEventListener('resize', size); document.addEventListener('visibilitychange', () => { harp.sleep(document.hidden); skip = 2; });
requestAnimationFrame(loop);
