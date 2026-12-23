// What is on the belt. Each stop puts models at places; r.put(name, matrix, density, kind, joints).
import { V, M, at, rng, mix, clamp, smooth, TAU, Rig } from './rig.js';

const PI = Math.PI, beat = (t, bpm, ph = 0) => { const u = ((t * bpm / 60 + ph) % 1 + 1) % 1; return Math.exp(-((u - .08) ** 2) / .0022) + .55 * Math.exp(-((u - .3) ** 2) / .003); };
const X = [0, 13, 25.5, 37, 47.5, 62.5, 81, 97], PX = 316, PY = 5; // where things stand along the belt, and the aeroplane
export const PACKS = ['first', 'food', 'cat', 'small', 'small', 'cello', 'home', 'cello', 'plane', 'plane', 'trays'];
export const rigs = {};
export const setRig = (name, joints) => { rigs[name] = new Rig(joints); };

// ---------- 0 a suitcase
const first = {
  view: { at: [X[0], 2.15, 0], w: 6.8, h: 4.9, yaw: -.38, pitch: .1 },
  draw(r, t) {
    const o = at(X[0], 2.12, 0), p = (n, m, ...a) => r.put(n, M.mul(o, m), ...a); p('trolley', M.id());
    p('shirt', at(-1.42, .05, -.62)); p('jumper', at(1.3, .0, -.62)); p('shoe', at(-2.02, -1.45, .02)); p('shoe', at(-1.05, 1.42, .02, 0, 0, PI));
    r.put('clock', M.mul(o, at(.18, .72, .34, 0, -.1, .06, .74)), 1, -1, r.joints(clockwork(t)));
    p('hairdryer', at(1.5, -.42, .3, 0, 0, -.12, .7)); p('camera', at(1.62, 1.1, .42, 0, -.15, -.06, .82)); p('teddy', at(.12, -.98, .16, 0, .1, -.1, .68)); p('washbag', at(-.55, -.55, -.32, 0, 0, .1, .62)); p('shampoo', at(-1.02, -1.62, .55, 0, .3, -.12, .8)); p('duck', at(2.2, -.05, -.45, 0, .6, .2, .6)); p('glasses', at(-.6, 1.5, .62, .5, .1, -.2, .85)); p('keys', at(-.35, -.1, .75, 0, .2, .4, .62)); p('strap', at(-1.55, .1, .5, 1.2, 0, .3, .78)); p('sock', at(2.2, 1.45, -.3, 0, 0, 0, .9)); p('sock', at(.95, -1.5, -.3, 0, 2, 0, .8)); p('charger', at(.75, 1.55, -.2, 0, 0, .2, .7)); p('book', at(-.3, .55, -.75, 0, .05, .12, .8));
  },
};
function clockwork(t) { const J = [M.id()], G = [[-.12, -.18, .05], [.24, .1, -.19], [-.08, .28, .7], [.22, .42, -2.4], [-.3, .36, 5]], spin = (x, y, a) => M.chain(M.t(x, y, 0), M.rz(a), M.t(-x, -y, 0)), tick = Math.floor(t * 4) + smooth(0, .25, (t * 4) % 1); for (const [x, y, w] of G) J.push(spin(x, y, tick * w * .4)); J.push(spin(.2, -.34, Math.sin(t * TAU * 2) * 2.4)); const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = d.getHours() + m / 60; J.push(M.rz(-h / 12 * TAU), M.rz(-m / 60 * TAU), M.rz(-(Math.floor(s) + smooth(0, .12, s % 1)) / 60 * TAU), M.id()); return J; }

// ---------- 1 a mother's packing
const food = {
  view: { at: [X[1], 2.2, 0], w: 6.8, h: 4.9, yaw: .34, pitch: .12 },
  draw(r, t) {
    const o = at(X[1], 2.0, 0), b = 1 + .008 * Math.sin(t * 1.7), p = (n, m, ...a) => r.put(n, M.mul(o, m), ...a); p('oldcase', M.s(b, b, 1.12 + .03 * Math.sin(t * 1.7)));
    p('fish', at(-.7, 1.12, .55, 0, .06, .03, .82)); p('chicken', at(-1.35, -.62, .2, 0, -.25, .05, .78)); p('eggs', at(1.42, -1.35, .3, 0, .05, 0, .86)); p('jar0', at(2.12, -.72, -.2, 0, .4, .04, .95)); p('jar1', at(.95, -.75, -.35, 0, 0, -.03, .82)); p('pot', at(-.05, -.3, -.3, 0, .3, 0, .74)); p('sausages', at(.6, .52, .72, .1, .1, .12, .9)); p('loaf', at(-1.6, .55, -.45, 0, .1, .06, .72)); p('cheese', at(.75, .75, -.3, .4, .3, .1, .75)); p('thermos', at(2.42, .2, .25, 0, 0, .16, .58)); p('thermos', at(-2.4, -1.55, -.35, 0, 0, .03, .55)); p('tin', at(-.45, -1.55, .55, .25, .2, .06, .72)); p('tin', at(-.38, -1.3, .62, .3, .25, -.04, .72)); p('banana', at(1.55, .72, .5, 0, .1, -.5, .72)); p('banana', at(1.6, .88, .42, .2, .2, -.42, .72)); p('grater', at(-2.35, .5, .3, 0, .4, -.1, .6)); p('ladle', at(.35, -.4, -.2, 0, 0, -.32, .72)); p('whisk', at(-.7, .4, .1, 0, 0, 2.1, .62)); p('sock', at(2.4, 1.45, -.35, 0, 0, 0, .62)); p('sock', at(2.05, 1.5, -.5, 0, 2, 0, .58));
    for (const [x, y, z, a] of [[-2.35, 1.3, .1, 0], [-2.0, 1.45, .55, 1], [.5, 1.5, -.1, 2], [.05, 1.55, -.55, 3], [.95, 1.42, -.55, 1.5], [-.1, -1.0, .7, .7], [2.45, -1.5, .45, 2.2]]) p('orange', at(x, y, z, a * .7, a, a * .3, .82));
  },
};

// ---------- 2 a cat
const cat = {
  view: { at: [X[2] + .05, 1.2, -.05], w: 6.6, h: 5.4, yaw: 0, pitch: 1.0 }, look: [0, 0], ear: 0, wake: 0,
  draw(r, t, c) {
    const o = at(X[2], .1, .6), g = rigs.cat, w = c.wake, a = c.look; r.put('opencase', o, .62);
    const breath = Math.sin(t * 1.9), tail = Math.sin(t * .8) * .12 + .3 * Math.max(0, Math.sin(t * .31)) ** 8, e = Math.max(0, Math.sin(t * 1.27) * Math.sin(t * .53)) ** 14;
    const J = g.solve({ root: at(0, 0, 0), neck1: [0, a[0] * .22 * w, w * .1], neck2: [w * .22, a[0] * .3 * w, w * .3], head: [0, a[0] * .5 * w, w * .5 + a[1] * w * .5], jaw: [0, 0, 0], tail1: [0, tail * .15, 0], tail2: [0, tail * .3, 0], tail3: [.0, tail * .5, 0], tail4: [Math.sin(t * 2.3) * .05, tail * 1.4 + w * .4 * Math.sin(t * 3.1), .1], earL: [0, -e * .7, e * .4], earR: [0, e * .3, 0] }, null, { heart: 1 + .13 * beat(t, 132) });
    r.put('cat', M.mul(o, M.chain(M.t(.05, 1.42 + .008 * breath, .02), M.s(1.12 + .004 * breath, 1.1 + .035 * breath, 1.12 + .004 * breath))), 1, -1, r.joints(J));
  },
};

// ---------- 3 butterflies
const N = 130, flies = (() => { const R = rng(31); return Array.from({ length: N }, (_, i) => ({ p: [(R() - .5) * 3.6, .5 + R() * 2.3, (R() - .5) * .9], v: [0, 0, 0], q: V.norm([R() - .5, R() * .6 + .2, R() - .5]), ph: R() * 9, s: .3 + R() * .3, home: [(R() - .5) * 3.7, .45 + R() * 2.4, (R() - .5) * .95], r: [3 + R() * 3.5, R() * TAU, R() * 9, .25 + R() * .35], out: 0, go: R() })); })();
const date = {
  view: { at: [X[3], 3.0, 0], w: 8, h: 6.6, yaw: -.25, pitch: .1 }, open: 0, flies,
  step(t, dt, c) { // c.open: 0 shut, 1 open. c.poke: a point they keep away from
    dt = Math.min(dt, .05); for (const f of flies) { if (c.open > f.go * .9 + .05 && f.out < 1) f.out = Math.min(1, f.out + dt * 1.1); else if (c.open < .01) f.out = Math.max(0, f.out - dt * .5);
      const a = f.r[1] + t * f.r[3], k = f.out > 0, T = k ? [Math.cos(a) * f.r[0] * 1.15, 3.1 + Math.sin(a * 1.7 + f.r[2]) * 2.5, Math.sin(a) * f.r[0] * .6] : [f.home[0] + .25 * Math.sin(t * .7 + f.ph), f.home[1] + .2 * Math.sin(t * .9 + f.ph * 2), f.home[2]]; if (k && f.out < .5) { T[0] = f.p[0] * .5; T[1] = 4.6; T[2] = 0; }
      const w = k ? 2.4 : 1.2, n = [Math.sin(t * 5 + f.ph * 7), Math.sin(t * 6.1 + f.ph * 3), Math.sin(t * 4.3 + f.ph * 5)]; for (let i = 0; i < 3; i++) f.v[i] += ((T[i] - f.p[i]) * w + n[i] * (k ? 3 : .7) - f.v[i] * 2.2) * dt; if (c.poke) { const d = V.sub(f.p, c.poke), l = V.len(d); if (l < 1.5) f.v = V.mad(f.v, d, (1.5 - l) * 14 * dt / (l + .1)); } f.p = V.mad(f.p, f.v, dt); if (!k) { f.p[0] = clamp(f.p[0], -2, 2); f.p[1] = clamp(f.p[1], .3, 3); f.p[2] = clamp(f.p[2], -.6, .6); }
      f.q = V.norm(V.mix(f.q, V.norm(V.add(V.norm(f.v), [0, .5, 0])), Math.min(1, dt * 4))); f.flap = (k ? 15 : 5) + f.ph; f.beat = (f.beat || f.ph) + dt * f.flap; } },
  draw(r, t, c) {
    const o = at(X[3], 1.95, 0), p = (n, m, ...a) => r.put(n, M.mul(o, m), ...a); p('handbag', M.id()); p('perfume', at(1.35, -1.0, .1, 0, .2, .1, .8)); p('lipstick', at(-1.3, -1.35, .3, 0, 0, 1.2, .9)); p('compact', at(-1.4, -.75, -.1, 1.2, .3, .2, .85)); p('ticket', at(.5, .35, -.35, 0, .1, .2, 1)); p('ticket', at(.62, .2, -.3, 0, .15, .08, 1)); p('keys', at(.25, -.95, .25, .2, 0, .3, .75));
    for (const f of flies) butterfly(r, M.mul(M.t(X[3], 0, 0), M.t(...f.p)), f.q, f.beat || f.ph, f.s);
  },
};
function butterfly(r, m, q, b, s) { const a = .25 + .95 * (Math.sin(b) * .5 + .5), J = [M.id(), M.ry(-a), M.ry(a)]; r.put('butterfly', M.chain(m, M.yto(q), M.rx(.2), M.s(s)), 1.15, -1, r.joints(J)); }

// ---------- 4 a grudge
const grudge = {
  view: { at: [X[4], 2.05, 0], w: 5.8, h: 4.7, yaw: -.42, pitch: .1 },
  draw(r, t) { const sag = .03 * Math.sin(t * .9), o = at(X[4], 1.84, 0, 0, 0, .012 * Math.sin(t * .45)); r.put('briefcase', o); const g = M.mul(o, at(0, -.32 + sag * .2, 0, 0, t * .05, 0, .98)); r.put('grudge', g); r.put('bicycle', M.mul(g, at(0, -.42, 0, 0, 0, 0, .118)), 3.2, 3, r.joints([M.id(), wheel(-3.4, 2.25, -t * .6), wheel(3.4, 2.25, -t * .6)])); },
};
const wheel = (x, y, a) => M.chain(M.t(x, y, 0), M.rz(a), M.t(-x, -y, 0));

// ---------- 5 a cello
const cello = {
  view: { at: [X[5], 10.3, 0], w: 14.5, h: 22.5, yaw: .3, pitch: .06 }, bow: 0, string: 1, finger: .4,
  draw(r, t, c) {
    const o = at(X[5], 1.2, 0), put = (n, m, ...a) => r.put(n, M.mul(o, m), ...a); put('basscase', M.s(1.13, 1.04, 1.06)); const I = at(.35, .1, -1.75); put('stool', M.mul(I, M.t(0, 0, 0)));
    const C = M.chain(I, at(.42, 0, 6.05, -.42, .06, .07)), g = rigs.person, u = c.bow, str = c.string; put('cello', C);
    const con = M.p(C, [(str - 1.5) * .2, 6.75, 1.55]), tilt = (str - 1.5) * .22, xd = V.norm(M.d(C, [Math.cos(tilt), -Math.sin(tilt), 0])), yd = V.norm(M.d(C, [Math.sin(tilt) * .4, 0, 1])), zd = V.cross(xd, yd), y2 = V.cross(zd, xd), frog = V.mad(con, xd, -u); put('bow', M.cols(xd, y2, zd, V.mad(frog, y2, .06)));
    const root = M.chain(I, at(0, -4.05, .1, -.03)), down = V.norm([.42, -.9, .12]), hold = V.add(V.mad(frog, down, -.98), [.05, .12, -.12]), cd = V.norm(M.d(C, [-1, -.28, -.12])), stop = V.mad(M.p(C, [.1, 11.4 - c.finger * 2.6, 1.02]), cd, -1.05), sway = Math.sin(t * .8) * .05;
    const J = g.solve({ root, lumbar: [.05, 0, 0], chest: [.1 + sway * .5, sway * .8, sway], neck: [.12, -.1, .02], head: [.22 + sway, -.25 + sway * 2, -.04], fingR: [0, 0, .35], tipsR: [0, 0, .45], fingL: [0, 0, -.5 - .05 * Math.sin(t * 33)], tipsL: [0, 0, -.9], thighL: [-1.42, 0, .52], shinL: [1.3, 0, -.12], footL: [.1, 0, 0], thighR: [-1.42, 0, -.52], shinR: [1.3, 0, .12], footR: [.1, 0, 0] }, [['armL', stop, [1, -.8, -.1], [cd, M.d(C, [0, 0, -1])]], ['armR', hold, [-1, -.35, -.35], [down, [.1, 0, -1]]]], { heart: 1 + .12 * beat(t, 72) });
    put('person2', M.id(), 1, -1, r.joints(J));
  },
};

// ---------- 6 everything
const TINY = .0238; // the people in the street
const home = {
  view: { at: [X[6], 2.25, 0], w: 7, h: 4.9, yaw: -.42, pitch: .12 }, smoke: [],
  draw(r, t) {
    const o = at(X[6], 2.06, 0), S = at(X[6], .3, -.05); r.put('homecase', o); const wind = Math.sin(t * 1.1) * .5 + Math.sin(t * 2.3) * .3, bell = Math.sin(t * 2.6) * .42 * smooth(.2, .5, Math.sin(t * .22)), sw = Math.sin(t * 1.9) * .5;
    const pv = (p, m) => M.chain(M.t(...p), m, M.t(-p[0], -p[1], -p[2])); r.put('street', S, 1, -1, r.joints([M.id(), pv([-.02, 2.2, -.36], M.rz(bell)), pv([.62, .98, .42], M.rx(sw)), pv([.32, 0, .34], M.rz(wind * .012)), pv([-1.5, .58, .46], M.rx(wind * .22 + .1))]));
    const g = rigs.person, who = (m, pose, reach, k = 1, bpm = 74) => { const J = g.solve(pose, reach, { heart: 2.6 * (1 + .2 * beat(t, bpm, bpm)), ...(k < 1 ? { head: 1.3 } : {}) }); r.put('person0', M.chain(S, m, M.s(TINY * k)), 1.05, -1, r.joints(J)); }, sit = { thighL: [-1.5, 0, .1], thighR: [-1.5, 0, -.1], shinL: [1.45, 0, 0], shinR: [1.45, 0, 0] };
    who(at(-.36, .0, .62, 0, .15), { armL: [0, 0, 2.35 + Math.sin(t * 5) * .28], foreL: [0, 0, .35 + Math.sin(t * 5 + .5) * .35], head: [0, .1, .06 * Math.sin(t * 2.5)], armR: [0, 0, .2] }, null, 1.02, 66); // waving at the gate
    who(at(-.98 - .24, .02 - .09, -.24, 0, PI / 2), { ...sit, armL: [-.8, 0, -.25], foreL: [-1.0, 0, 0], armR: [-.8 + .3 * Math.sin(t * 1.3), 0, .25], foreR: [-1.1, 0, 0], head: [.2, 0, 0] }, null, 1, 70); // at the table
    who(at(-.98 + .24, .02 - .09, -.24, 0, -PI / 2), { ...sit, armL: [-.7, 0, -.25], foreL: [-1.1, 0, 0], armR: [-.7, 0, .25], foreR: [-1.1 - .3 * Math.sin(t * 1.7), 0, 0], head: [.1, .2 * Math.sin(t * .6), 0] }, null, .72, 98);
    { const q = M.chain(M.t(.62, .98, .42), M.rx(sw), M.t(0, -.98 + .2 - .13, 0)); who(q, { ...sit, shinL: [.7 - sw, 0, 0], shinR: [.7 - sw, 0, 0], armL: [0, 0, 2.5], armR: [0, 0, -2.5], head: [-.2, 0, 0] }, null, .66, 110); } // on the swing
    who(at(.98 - .02 + .15, .52 + .175, -.24, -PI / 2, PI / 2), { armL: [0, 0, -.3], armR: [0, 0, .3] }, null, .7, 60); // asleep upstairs
    who(at(-1.15, 0, .6, 0, 2.6), { armL: [-2.3, 0, -.2], armR: [-2.2, 0, .2], foreL: [-.5, 0, 0], foreR: [-.6, 0, 0], head: [-.3, 0, 0] }, null, .98, 78); // the washing
    who(at(2.0, .02 - .07, -.24, 0, .3), { ...sit, armL: [-.6, 0, -.2], foreL: [-1, 0, 0], armR: [-.6, 0, .2], foreR: [-1, 0, 0], head: [.45, 0, 0] }, null, 1, 58);
    for (const [i, p] of home.smoke.entries()) for (let k = 0; k < 7; k++) { const u = ((t * .13 + k / 7 + i * .21) % 1), s = .035 + u * .11; r.put('puff', M.chain(S, M.t(p[0] + u * .34 + .05 * Math.sin(u * 9 + i), p[1] + u * .62, p[2]), M.s(s, s * .85, s)), 5 * (1 - u) * smooth(0, .1, u) / (s * 9), 0); }
  },
};

// ---------- 7 some help
const BABY = { lumbar: [.5, 0, 0], chest: [.62, 0, 0], neck: [.42, 0, 0], head: [.38, 0, 0], thighL: [-2.15, 0, -.1], thighR: [-2.25, 0, .1], shinL: [2.2, 0, 0], shinR: [2.0, 0, 0], footL: [-.3, 0, 0], footR: [-.3, 0, 0], armL: [-1.0, 0, -.35], foreL: [-2.1, 0, .2], armR: [-1.25, 0, .35], foreR: [-1.9, 0, -.1], fingL: [0, 0, -.9], fingR: [0, 0, .9], tipsL: [0, 0, -.9], tipsR: [0, 0, .9] };
export function mother(r, o, t, name = 'person2', seated = null, far = 1) {
  const g = rigs.person, b = Math.sin(t * 1.35), W = [0, 10.15, 1.0], kick = Math.max(0, Math.sin(t * .47)) ** 24, R = 1.8, on = (n, d) => { n = V.norm(n); const p = V.mad(W, n, R + b * .012), f = V.norm(V.mad(d, n, -V.dot(d, n))); return [V.mad(p, f, -.7), [f, V.mul(n, -1)]]; }, top = on([-.12, .62, .74], [1, -.12, 0]), under = on([.05, -.58, .82], [-1, .1, 0]);
  const pose = seated || { root: M.id(), chest: [-.06 + b * .008, 0, 0], neck: [.12, 0, 0], head: [.38 + .05 * Math.sin(t * .37), .12 * Math.sin(t * .29), 0], fingL: [0, 0, -.32], fingR: [0, 0, .3], tipsL: [0, 0, -.3], tipsR: [0, 0, .28], thighL: [0, 0, .03], thighR: [.04, 0, -.05], shinR: [.08, 0, 0] }, reach = seated ? null : [['armL', under[0], [1, -.2, -.8], under[1]], ['armR', top[0], [-1, -.3, -.7], top[1]]];
  r.put(name, o, 1, -1, r.joints(g.solve(pose, reach, { heart: (1 + .12 * beat(t, 78)) * far }))); const w = seated ? M.mul(o, M.p(M.mul(seated.root, M.rx(-.12)), W).length ? M.t(...M.p(M.mul(seated.root, M.rx(-.12)), W)) : M.id()) : M.mul(o, M.t(...W)); r.put('womb', M.mul(w, M.s(1.62 + b * .01, 1.72, 1.66 + b * .012)), .8, 0);
  const B = M.chain(w, M.t(.0, .25, 1.05), M.rx(-1.05 + .12 * Math.sin(t * .4)), M.ry(PI + .3 + .1 * Math.sin(t * .23)), M.rz(PI), M.t(0, -10.35, -.2)); const p = { ...BABY, root: M.id(), thighL: [-2.15 + kick * .7, 0, -.1], shinL: [2.2 - kick * 1.5, 0, 0], armR: [-1.25 + .1 * Math.sin(t * .6), 0, .35] };
  p.root = B; const J = g.solve(p, null, { pelvis: .37, head: 1.6, thighL: .72, thighR: .72, armL: .82, armR: .82, heart: 1.25 * (1 + .16 * beat(t, 142)) * Math.sqrt(far) }); r.put(name, M.id(), 1.05, -1, r.joints(J));
}
const help = {
  view: { at: [X[7], 10.9, .6], w: 8, h: 13.4, yaw: 1.12, pitch: .04 },
  draw(r, t) { mother(r, at(X[7], .1, 0), t); },
};

// ---------- 8 and 9 everybody
const F = -5, ROW0 = -112, PITCH = 8.1, SZ = [-15.1, -10.3, -5.5, 5.5, 10.3, 15.1], rowX = i => ROW0 + i * PITCH;
const crowd = (() => {
  const R = rng(77), L = [], seats = []; for (let i = 0; i < 28; i++) for (let k = 0; k < 6; k++) { seats.push([rowX(i), SZ[k]]); const cast = i >= 4 && i <= 9 && k > 2; if (cast || R() < (k < 3 ? .5 : .82)) L.push({ x: rowX(i), z: SZ[k], row: i, k, kind: Math.floor(R() * 9), ph: R() * 99, bpm: 56 + R() * 36, s: .93 + R() * .12, J: null }); }
  const who = (row, k, o) => Object.assign(L.find(p => p.row === row && p.k === k), o); who(4, 5, { kind: 'window' }); who(5, 5, { kind: 'cat', s: 1 }); who(5, 3, { kind: 'child', s: .66, bpm: 104 }); who(6, 4, { kind: 'dateL', s: 1 }); who(6, 5, { kind: 'dateR', s: 1.03 }); who(7, 3, { kind: 'cellist', s: 1 }); who(8, 5, { kind: 'grudge', s: 1.04, bpm: 92 }); who(8, 3, { kind: 'read' }); who(9, 4, { kind: 'mother', s: 1 }); who(9, 5, { kind: 'partner', s: 1.05 }); const drop = (row, k) => L.splice(L.findIndex(p => p.row === row && p.k === k), 1); drop(7, 4); return { L, seats };
})();
const SIT = { pelvis: [-.16, 0, 0], neck: [.12, 0, 0], thighL: [-1.34, 0, .07], thighR: [-1.34, 0, -.07], shinL: [1.42, 0, 0], shinR: [1.42, 0, 0], footL: [.08, 0, 0], footR: [.08, 0, 0] };
function sitter(p, t) { // a pose in the person's own space, hips where the seat expects them
  const q = { ...SIT }, s = Math.sin(t * .5 + p.ph), f = Math.sin(t * .23 + p.ph * 2), lap = (a = .62, b = -1.05) => { q.armL = [-a, 0, -.3]; q.foreL = [b, 0, 0]; q.armR = [-a, 0, .3]; q.foreR = [b, 0, 0]; q.fingL = [0, 0, -.5]; q.fingR = [0, 0, .5]; }; q.head = [.05 + .04 * s, .25 * f, 0]; let reach = null, prop = null;
  switch (p.kind) {
    case 0: lap(); q.head = [.62 + .03 * s, .1, .16]; q.neck = [.28, 0, .05]; break;                               // asleep
    case 1: q.head = [-.3, .3, -.22]; lap(.5, -.8); q.jaw = [.26 + .05 * Math.sin(t * 1.5 + p.ph), 0, 0]; break;     // asleep, mouth open
    case 2: case 'read': reach = [['armL', [.75, 12.3, 3.4], [1, -1, 0], -1.0], ['armR', [-.75, 12.3, 3.4], [-1, -1, 0], 1.0]]; q.head = [.42, .06 * s, 0]; prop = ['book', at(0, 12.75, 3.55, -.5 + PI, 0, 0, 1)]; break;
    case 3: lap(.55, -1.2); q.head = [.1 + .1 * Math.sin(t * 5.2 + p.ph), 0, .04 * Math.sin(t * 2.6)]; prop = ['headphones', null]; break;
    case 4: reach = [['armL', [.7, 11.0 + .05 * Math.sin(t * 9 + p.ph), 3.7], [1, -.7, -.3], -1.4], ['armR', [-.7, 11.0 + .05 * Math.sin(t * 11 + p.ph), 3.7], [-1, -.7, -.3], 1.4]]; q.head = [.35, 0, 0]; prop = ['laptop', at(0, 10.6, 3.7, 0, PI, 0, .95)]; break;
    case 5: lap(); q.head = [.08, .9 * smooth(-.4, .4, f) - .1, 0]; break;                                           // talking
    case 6: lap(.7, -1.3); q.thighR = [-1.6, 0, .2]; q.shinR = [1.05, 0, 0]; break;
    case 7: reach = [['armR', [-.35, 14.7 + .25 * s, 2.0], [-1, -1, .2], 1], ['armL', [.9, 10.4, 2.6], [1, -.6, -.4], -1]]; break;                                 // drinking
    case 8: lap(.45, -1.5); q.armL = [.35, 0, .6]; q.foreL = [-2.2, 0, -.5]; break;
    case 'window': q.head = [.05, 1.05, .0]; q.chest = [.1, .35, 0]; lap(); break;
    case 'cat': reach = [['armL', [1.3, 11.0, 2.6 + .25 * s], [1, -.8, -.4], -1.2], ['armR', [-.6, 11.5, 3.0 + .5 * Math.sin(t * 1.1)], [-1, -.6, -.4], 1.3]]; q.head = [.5, 0, .05]; break;
    case 'child': q.root2 = true; q.thighL = [-.5, 0, .1]; q.thighR = [-.5, 0, -.1]; q.shinL = [2.2, 0, 0]; q.shinR = [2.2, 0, 0]; q.pelvis = [0, 0, 0]; q.armL = [-1.3, 0, .1]; q.armR = [-1.3, 0, -.1]; q.foreL = [-.4, 0, 0]; q.foreR = [-.4, 0, 0]; q.head = [0, .4 * Math.sin(t * .7), 0]; break;
    case 'dateL': lap(); q.head = [.1, -.55 - .15 * s, .1]; reach = [['armL', [2.35, 10.55, 2.2], [.8, -.8, -.4], -1.1]]; break;   // holding hands
    case 'dateR': lap(); q.head = [.1, .55 + .15 * s, -.1]; reach = [['armR', [-2.3, 10.5, 2.2], [-.8, -.8, -.4], 1.1]]; break;
    case 'cellist': lap(.5, -1.0); q.head = [.05, -.5 + .1 * s, .1]; break;
    case 'grudge': reach = [['armL', [1.7, 12.3, 3.0], [1, -.5, -.4], -.6], ['armR', [-1.7, 12.3, 3.0], [-1, -.5, -.4], .6]]; q.head = [.25, -.12, 0]; q.chest = [.18, 0, 0]; break;
    case 'mother': reach = [['armL', [.95, 10.3, 3.0], [1, -.4, -.7], -1.2], ['armR', [-.8, 11.6, 2.7], [-1, -.3, -.6], 1.2]]; q.head = [.35, .3 * smooth(0, .5, f), 0]; break;
    case 'partner': reach = [['armR', [-3.4, 11.2, 2.6], [-.6, -1, .2], 1.0]]; q.armL = [-.62, 0, -.3]; q.foreL = [-1.05, 0, 0]; q.head = [.3, -.6, .1]; break;
  } return [q, reach, prop];
}
export const cabin = {
  night: 0, gear: 1, speed: 1, tilt: 0, frame: 0, roll: 0,
  draw(r, t, c) { // c.wide: 0 beside the passengers, 1 from outside. c.x0..x1: what is in sight
    const { wide, x0, x1 } = c, bob = c.gear < .5 ? 1 : 0, A = c.A = M.chain(M.t(PX, PY + bob * Math.sin(t * .6) * 1.2, 0), M.rz((1 - c.gear) * .045 + bob * .006 * Math.sin(t * .43)), M.rx(bob * .02 * Math.sin(t * .37))), P = (n, m, ...a) => r.put(n, M.mul(A, m), ...a), inX = x => { const w = A[3] + x; return w > x0 - 9 && w < x1 + 9; };
    const spin = (z, a) => M.chain(M.t(0, -21, z), M.rx(a), M.t(0, 21, -z)), fold = (p, m) => M.chain(M.t(...p), m, M.t(-p[0], -p[1], -p[2])), g = 1 - c.gear; const wj = r.joints([M.id(), spin(57, c.roll * 1), spin(57, -c.roll * 1.7), fold([-150, -12, 0], M.rz(-g * 1.75)), fold([18, -13, 38], M.rx(g * 1.5)), fold([18, -13, -38], M.rx(-g * 1.5)), spin(-57, c.roll * 1), spin(-57, -c.roll * 1.7)]); P('hull', M.id(), mix(.3, 1, wide)); if (wide > .02) P('wings', M.id(), smooth(.02, .6, wide), -1, wj);
    const far = z => wide > .5 ? 1 : z < 0 ? .2 : .72; for (const [x, z] of crowd.seats) if (inX(x)) P(wide > .4 ? 'seat0' : 'seat', at(x, F, z), .8 * far(z) * mix(.6, 1, wide));
    const g2 = rigs.person, hs = mix(1, 2.3, wide), lod = wide > .4 ? 'person0' : 'person1'; cabin.frame++; let n = 0;
    for (const p of crowd.L) { if (!inX(p.x)) continue; const base = p.kind === 'child' ? M.chain(M.t(p.x + .5, F + 4.9 - 4.85 * p.s, p.z), M.ry(PI / 2), M.s(p.s)) : M.chain(M.t(p.x + 1.3, F + 5.35 - 9.0 * p.s, p.z), M.ry(-PI / 2), M.s(p.s)); if (!p.J || (cabin.frame + n) % (wide > .5 ? 6 : 2) === 0) { const [pose, reach, prop] = sitter(p, t); p.pose = pose; const o = g2.solve(pose, reach); p.J = p.J || new Float32Array(o.length); p.J.set(o); const h = g2.i.heart * 12; p.H = o.slice(h, h + 12); p.h0 = g2.j[g2.i.heart].at; p.head = g2.W[g2.i.head].slice(); p.prop = prop; }
      n++; const h = g2.i.heart * 12, k = hs * (1 + .15 * beat(t, p.bpm, p.ph)), a = p.h0; for (let q = 0; q < 3; q++) { const o = q * 4; const e = p.H[o] * a[0] + p.H[o + 1] * a[1] + p.H[o + 2] * a[2]; p.J[h + o] = p.H[o] * k; p.J[h + o + 1] = p.H[o + 1] * k; p.J[h + o + 2] = p.H[o + 2] * k; p.J[h + o + 3] = p.H[o + 3] + e * (1 - k); }
      const d = far(p.z); if (p.kind === 'mother') { mother(r, M.mul(A, base), t, wide > .4 ? 'person0' : 'person1', { ...p.pose, root: M.id() }, hs); } else P(lod, base, d, -1, r.joints(p.J));
      if (p.prop && wide < .6) { const [m, x] = p.prop; P(m, M.mul(base, x || M.mul(p.head, M.t(0, .55, 0))), d); }
      if (p.kind === 'cat') P('cat', M.chain(base, M.t(.1, 11.15, 2.4), M.ry(1.2), M.s(.92)), 1, -1, r.joints(rigs.cat.solve({ tail3: [0, .3 * Math.sin(t), 0], tail4: [0, .8 * Math.sin(t * 1.2), 0] }, null, { heart: hs * (1 + .13 * beat(t, 132)) })));
      if (p.kind === 'grudge') { const G = M.chain(base, M.t(0, 12.2, 3.1), M.ry(0)); P('briefcase', M.mul(G, M.s(.9))); P('grudge', M.mul(G, at(0, -.28, 0, 0, 0, 0, .88))); P('bicycle', M.mul(G, at(0, -.66, 0, 0, 0, 0, .104)), 3.2, 3, r.joints([M.id(), M.id(), M.id()])); } }
    if (inX(rowX(7))) P('cello', M.chain(M.t(rowX(7) + .4, F + 2.4, 10.3), M.rz(-.2), M.ry(-PI / 2)), 1); if (inX(rowX(6)) && wide < .6) for (let i = 0; i < 16; i++) { const f = flies[i], a = f.r[1] + t * f.r[3] * 1.3, e = [rowX(6) - 1 + Math.cos(a) * (2 + f.r[0] * .8), F + 13 + Math.sin(a * 1.7 + f.r[2]) * 3.4, 12 + Math.sin(a) * 3]; butterfly(r, M.mul(A, M.t(...e)), V.norm([-Math.sin(a), .6 + Math.cos(a * 1.7), Math.cos(a) * .6]), t * 15 + f.ph, .85); }
    for (const s of [-1, 1]) if (inX(-160)) { const b = M.chain(M.t(-157, F + 1.8, s * 5.6), M.ry(-PI / 2)); P('seat', at(-158, F + .9, s * 5.6)); const o = g2.solve({ ...SIT, head: [.05, s * .3 * Math.sin(t * .4 + s), 0] }, [['armL', [s > 0 ? 1.8 : 1.2, 11.2, 4.4], [1, -.6, 0], -1], ['armR', [s > 0 ? -1.2 : -1.8, 11.2, 4.4], [-1, -.6, 0], 1]], { heart: hs * (1 + .15 * beat(t, 62 + s * 4)) }); P(lod, M.mul(b, M.t(0, -4.9, 0)), 1, -1, r.joints(o)); if (wide < .5) P('headphones', M.chain(b, M.t(0, -4.9, 0), g2.W[g2.i.head], M.t(0, .55, 0))); }
    if (inX(-130)) { const b = M.chain(M.t(-131, F + 5.6 - 9.0, 12), M.ry(PI / 2)), o = g2.solve({ ...SIT, pelvis: [.22, 0, 0], chest: [.35, 0, 0], thighL: [-1.72, 0, .16], thighR: [-1.72, 0, -.16], shinL: [1.5, 0, 0], shinR: [1.5, 0, 0], head: [.1 + .05 * Math.sin(t * .6), 0, 0] }, [['armL', [.8, 11.8, 4.1], [1, -1, 0], -1], ['armR', [-.8, 11.8, 4.1], [-1, -1, 0], 1]], { heart: hs * (1 + .15 * beat(t, 71)) }); P(lod, b, 1, -1, r.joints(o)); if (wide < .5) P('book', M.chain(b, at(0, 12.3, 4.3, -.4 + PI, 0, 0, 1.1))); }
    if (inX(rowX(12))) { const cx = rowX(12) + Math.sin(t * .1) * 4; P('cart', at(cx, F, 0)); const o = g2.solve({ root: M.id(), head: [.1, .3 * Math.sin(t * .5), 0] }, [['armL', [.9, 10.4, 3.2], [1, -.7, -.3], -1.2], ['armR', [-.9, 10.4, 3.2], [-1, -.7, -.3], 1.2]], { heart: hs * (1 + .15 * beat(t, 80)) }); P(lod, M.chain(M.t(cx + 6.9, F, 0), M.ry(-PI / 2)), 1, -1, r.joints(o)); }
    // the hold and the bins
    for (const b of bags) if (inX(b[1][3])) P(b[0], b[1], b[2]); if (inX(-76)) { P('basscase', at(-76, -9.9, 3, 0, 0, PI / 2, .82), .8); } if (inX(60)) P('homecase', at(60, -13.2, 4, 0, .2, 0, 1)), P('street', at(60, -14.95, 3.9, 0, .2, 0, .98), 1, -1, r.joints([M.id(), M.id(), M.id(), M.id(), M.id()]));
  },
};
const bags = (() => { const R = rng(5), L = []; for (let i = 0; i < 34; i++) for (let l = 0; l < 2; l++) { const x = -108 + i * 6.2; if ((x > -92 && x < -60) || (x > 52 && x < 68) || R() < .25 || (x > -45 && x < 34)) continue; for (const z of [-6, 1, 7]) if (R() < .8) L.push(['bag0', at(x, -13.1 + l * 4.1, z, 0, (R() - .5) * .3, 0, .95 + R() * .1), .75]); } for (let i = 0; i < 34; i++) for (const z of [-13, 13]) if (R() < .72) L.push(['bag0', at(-116 + i * 6.4, 10.4, z, .1, (R() - .5) * .2, 0, .78), z < 0 ? .35 : .6]); return L; })();

// ---------- 10 the last trays
export const EARTH = { c: [0, 3.75, 0], r: 3.35 };
const trays = {
  view: { at: [0, 2.4, 0], w: 31, h: 11, yaw: -.12, pitch: .42 }, tall: { w: 15.5 },
  draw(r, t, c) { const k = c.show; if (k <= 0) return; const p = (n, m, d = 1, ...a) => r.put(n, m, d * k, ...a); p('tray', M.id()); { const a = t * .16; p('rock', at(4.75 + .35 * Math.sin(a), 1.12, 2.55 * Math.cos(a * .7), 0, a, 0, .92)); }
    p('tray', M.t(14.6, 0, 0)); p('gas', at(11.7, 2.7, -.6, .3, t * .1, .1, 2.45)); p('rings', at(16.4, 2.2, .5, .06, t * .02, -.36, .8)); p('tray', M.t(-14.6, 0, 0)); p('orion', at(-14.6, .35, 0));
    p('tray', M.t(29.2, 0, 0)); p('rock', at(26, 1.1, -2, 0, t * .2, 0, .8)); p('rock', at(27.4, 1.5, 2, 0, t * .15, .3, 1.25)); p('gas', at(31.4, 2.3, 0, .4, t * .1, 1.6, 2.1)); p('tray', M.t(-29.2, 0, 0)); p('gas', at(-29.2, 3.9, 0, 0, t * .2, .05, 3.7)); p('tray', M.t(43.8, 0, 0)); p('tray', M.t(-43.8, 0, 0)); },
};

export const STOPS = [first, food, cat, date, grudge, cello, home, help, { view: { at: [PX + rowX(6.6), 7.6, 6], w: 39, h: 22, yaw: -.16, pitch: .05 }, tall: { w: 23 } }, { view: { at: [PX + 2, PY + 9, 0], w: 400, h: 190, yaw: .42, pitch: .17 }, tall: { w: 235, yaw: 1.02, pitch: .3 } }, trays];
export { X, PX, PY, F as FLOOR, rowX, first, cat as catStop, date as dateStop, cello as celloStop, home as homeStop, trays as trayStop, beat };
