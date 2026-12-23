// What the world gets up to outside, day by day. Every day writes the whole state of the world from two clocks:
// t, seconds since the day began, and e, seconds since its card was put down (negative until then).
import { place, clamp, mix, smooth } from './gl.js';
import { ground, WATER, TRACK, HALF } from './town.js';
import { PROP } from './folk.js';

export const BPM = 100, BEAT = 60 / BPM;
const hash = n => { const s = Math.sin(n * 127.1 + 3.3) * 43758.5453; return s - Math.floor(s); };
const TAU = Math.PI * 2, wrap = (x, n) => ((x % n) + n) % n;

const GREEN = [[.075, .15, .035], [.15, .23, .06]], PINK = [[.80, .38, .46], [.92, .72, .75]], RUST = [[.45, .16, .04], [.60, .36, .08]];
export const base = () => ({ h: 9, cov: .4, wind: 0, rain: 0, snowing: 0, snow: 0, wet: 0, gust: 1, leafN: 1, leafA: GREEN[0], leafB: GREEN[1], fog: .00035, petals: 0, confetti: 0, bow: 0, bias: 1, lit: undefined, indoors: 0 });

// Sun by the clock. It comes up out of the sea, straight ahead, and goes down behind the house.
export function sunAt(h) { h = wrap(h, 24); return h >= 6 && h <= 19 ? { sunEl: 62 * Math.sin(Math.PI * (h - 6) / 13), sunAz: 5 + ((h - 6) / 13) ** 1.3 * 172 } : { sunEl: -19 * Math.sin(Math.PI * wrap(h - 19, 24) / 11), sunAz: 177 + wrap(h - 19, 24) / 11 * 188 }; }

export function createCast(W, sound) {
  const { folk, props } = W, once = new Set();
  const cast = {
    age: 99, fill: 1, props: {}, people: [0],       // seconds into the day, how much of the crowd is about, and what was last asked for
    reset() { once.clear(); },
    // Between days: everyone goes home, the band marches off down the hill and the tram goes with them. k runs 0 to 1.
    dusk(time, k, beat, band) {
      const go = 60 * smooth(0, .5, k) ** 1.5; cast.age = 99; if (k < .5) cast.fleet(time, { ...cast.was, tram: cast.tramAt + (84 - cast.tramAt) * smooth(0, .45, k) ** 2, tramV: 1 }); else cast.fleet(time, { nogulls: 1 });
      cast.fill = 1 - smooth(0, .35, k); if (cast.people[0]) cast.crowd(time, ...cast.people); if (band && k < .5) { const n = folk.n; cast.band(5.4 + go, beat, true); for (let i = n; i < folk.n; i++) folk.data[i * 16 + 14] = Math.PI; }
    },
    cue(k, ok, f) { if (ok && !once.has(k)) { once.add(k); f(); } },
    // ---- things that are always there
    fleet(time, o = {}) {
      if (o.tram !== undefined && cast.age < 90) { o = { ...o, tram: mix(84, o.tram, smooth(0, 7, cast.age)), tramV: 1 }; cast.was = o; cast.tramAt = o.tram; }
      const L = W.objects = [];
      for (let i = 0; i < 11; i++) { const x = -34 + i * 6.6 + hash(i) * 3, z = -113 - hash(i + 9) * 22; L.push({ mesh: props.boat, tint: [[.03, .14, .34], [.42, .05, .035], [.035, .22, .15], [.62, .38, .05], [.55, .55, .5]][i % 5], far: 1, m: place(x, WATER + .12 + .1 * Math.sin(time * 1.1 + i * 2), z, i * 1.7 + .12 * Math.sin(time * .3 + i), 1.15, .035 * Math.sin(time * .9 + i)) }); }
      for (let i = 0; i < 6; i++) { const x = wrap(-150 + i * 61 + time * (1.2 + .5 * hash(i)), 340) - 170; L.push({ mesh: props.sail, tint: [.6, .58, .54], far: 1, m: place(x, WATER + .1, -210 - i * 62, 1.9 + .3 * Math.sin(time * .1 + i), 2, .04 * Math.sin(time * .7 + i)) }); }
      if (!o.nogulls) for (let i = 0; i < 9; i++) { const a = time * (.28 + .1 * hash(i)) + i * 2.1, r = 7 + 9 * hash(i + 4), cx = -4 + 9 * hash(i + 7), cz = -30 - 40 * hash(i + 2); L.push({ mesh: props.gull, far: 1, flap: .35 * smooth(-.2, .7, Math.sin(time * .5 + i * 3)) + .06, m: place(cx + Math.cos(a) * r, 5 + ground(-cz) * .45 + 7 * hash(i + 11) + Math.sin(a * 1.7), cz + Math.sin(a) * r, -a, 1.25, .25 * Math.sin(a)) }); }
      if (o.balloon) { const b = o.balloon; L.push({ mesh: props.balloon, far: 1, m: place(b[0] + Math.sin(time * .15) * 2, b[1] + Math.sin(time * .22) * 1.2, b[2], time * .05, 1.35) }); }
      if (o.bunting) L.push({ mesh: props.bunting, m: place(0, 0, 0) });
      if (o.snowman) L.push({ mesh: props.snowman, shadow: 1, m: place(2.7, ground(7.4), -7.4, -.25, 1.05) });
      if (o.tram !== undefined) { const d = o.tram, a = Math.atan((ground(d - 1.5) - ground(d + 1.5)) / 3); L.push({ mesh: props.tram, shadow: 1, m: place(TRACK, ground(d + 1.4) + .12 + .012 * Math.sin(time * 21) * (o.tramV || 0), -d, 0, 1) }, { mesh: props.chassis, m: place(TRACK, ground(d), -d, 0, 1, a) }); }
    },
    // ---- people
    crowd(time, n, o = {}) {
      if (cast.age < 90) cast.people = [n, o]; n = Math.round(n * cast.fill);
      for (let i = 0; i < n; i++) {
        const s = hash(i * 3.1 + (o.seed || 0)), up = i % 2, v = (1 + .5 * s) * (o.v || 1), go = time * v + s * 160, d = 5 + wrap(up ? -go : go, 82), side = hash(i + 5) < .5 ? -1 : 1, x = side * (4.75 + .5 * hash(i + 8)), kid = hash(i + 21) < .16;
        folk.add({ x, y: ground(d) + .13, z: -d, turn: up ? 0 : Math.PI, phase: go * 4.4 / (kid ? .7 : 1), amp: .62, prop: o.prop ?? (hash(i + 31) < .12 ? PROP.PARCEL : 0), arm: o.arm ?? (hash(i + 31) < .12 ? 1.1 : 0), s: (kid ? .66 : .94 + .1 * s), coat: hash(i + 2) * 9 | 0, legs: [6, 1, 8, 4][i % 4], skin: .28 + .42 * hash(i + 13), hat: hash(i + 17) * 9 | 0, kind: o.kind ?? (hash(i + 19) * 3 + .3 | 0) + (hash(i + 19) < .4 ? 0 : 1), id: i });
      }
    },
    // The postman comes up the right-hand side, stops with his face at the hole, posts the card, and goes. u: seconds since he set off, 0..12.
    postman(u, stay) {
      if (u < 0 || u > 13) return; let d, x, turn = 0, walk = 1, arm = 1.05, bend = 0;
      if (u < 5) { const k = u / 5; d = mix(15, 1.15, k); x = mix(3.6, .12, smooth(.25, 1, k)); turn = 0; } else if (u < 6.8 || stay) { d = 1.15 - .25 * smooth(5, 5.6, u); x = .12; walk = 0; arm = 1.05 + .5 * smooth(5.4, 5.8, u); bend = .10 * smooth(5.2, 5.7, u) * (1 - smooth(6.3, 6.8, u)); } else { const k = (u - 6.8) / 6; d = mix(1.0, 15.5, k); x = mix(.12, 3.6, smooth(0, .6, k)); turn = Math.PI; }
      folk.add({ x, y: ground(d) - bend, z: -d, turn, phase: d * 4.6, amp: walk * .6, prop: PROP.PARCEL, arm, coat: 1, legs: 1, skin: .55, hat: 1, kind: 1, id: 77 });
      const T = (n, at, f) => cast.cue('post' + n, u > at && u < at + 1, f);
      T(0, .2, () => sound.whistle(4.6)); T(1, 5.7, () => sound.letterbox()); for (let i = 0; i < 8; i++) T('s' + i, .4 + i * .56, () => sound.step(.25 + i * .09));
    },
    // Fourteen in uniform, marching three abreast. d is where the front rank has got to.
    band(d, beat, march) {
      const kit = [[2, 2, 2], [2, 4, 2], [4, 2, 4], [3, 3, 3], [2, 4]]; let i = 0;
      kit.forEach((row, r) => row.forEach((p, c) => { const D = d + r * 1.75, x = 1.35 + (c - (row.length - 1) / 2) * 1.12, hit = p === 3 ? .35 * Math.max(0, Math.cos(beat * Math.PI)) : 0; if (D < 120) folk.add({ x, y: ground(D) + (march ? 0 : .02 * Math.abs(Math.sin(beat * Math.PI))), z: -D, turn: march ? 0 : .06 * Math.sin(beat * Math.PI / 2 + r), phase: beat * Math.PI + (march ? 0 : Math.PI / 2), amp: march ? .75 : .05, prop: p, arm: p === 3 ? .9 + hit : p === 2 ? 1.75 : 1.2, s: .96 + .07 * hash(i), coat: 0, legs: 6, skin: .3 + .4 * hash(i + 40), hat: 0, kind: 1, id: 90 + i }); i++; }));
    },
  };
  return cast;
}

// Seconds from the start of a day until the postman sets off, and from then until his card is on the floor.
const SETOFF = 2.2, POST = 6.1;

export const DAYS = [
  { key: 'morning', name: 'Morning', dur: 17, start: 6.02,
    run(S, t, e, c, time) {
      S.h = 6.02 + .95 * smooth(0, 14, t) + 1.35 * smooth(0, 24, Math.max(e, 0)); S.cov = .40; S.lit = .3; S.fog = .0006; S.bias = 1.0;
      const go = Math.max(e, 0), d = go < 13 ? mix(80, 7.4, smooth(0, 13, go)) : 7.4; c.fleet(time, { tram: d, tramV: go > .1 && go < 12.6 ? 1 : 0 });
      c.crowd(time, 5 + 9 * smooth(0, 5, go), {}); c.postman(t - SETOFF); c.cue('bells', t > .8, () => c.snd.bells(6)); c.cue('ding', go > 12.6, () => c.snd.tram()); c.cue('gull', go > 2, () => c.snd.gulls(4));
    } },
  { key: 'weather', name: 'Weather', dur: 21, start: 13.2,
    run(S, t, e, c, time) {
      const clear = smooth(8, 13, e), on = smooth(-.5, 3, t); S.h = 13.2 + 1.8 * smooth(0, 14, e); S.sunEl = 38; S.sunAz = 150; S.cov = mix(1, .50, clear); S.rain = on * (1 - smooth(7, 11, e)); S.wet = smooth(0, 5, t); S.gust = mix(2.3, 1, clear); S.fog = mix(.0022, .0004, clear); S.bow = smooth(10, 14.5, e); S.bias = mix(.86, 1.02, clear); S.lit = .5;
      c.fleet(time, { tram: 24 + 14 * Math.sin(time * .12), tramV: 1, nogulls: e < 9 }); const wet = S.rain > .15; c.crowd(time, 16, wet ? { prop: PROP.UMBRELLA, arm: 1.95, v: 1.35 } : {}); c.postman(t - SETOFF);
      c.snd.rain(S.rain); c.cue('thunder', e > 1.2, () => c.snd.thunder()); if (e > 1.2 && e < 1.9) S.flash = [2.2, 2.4, 2.9].map(v => v * (Math.sin((e - 1.2) * 40) > -.2 ? 1 : .2) * (1 - (e - 1.2) / .7)); c.cue('bow', e > 10.5, () => c.snd.shimmer());
    } },
  { key: 'band', name: 'Band', dur: 29, start: 9.6,
    run(S, t, e, c, time, beat) {
      S.h = 9.6 + .5 * smooth(0, 25, e); S.sunEl = 44; S.sunAz = 62; S.cov = .36; S.confetti = .9 * smooth(13, 16, e) * (1 - smooth(27, 29, e)); S.gust = 1.2;
      const m = clamp((e + 1) / 15), d = mix(52, 5.4, m); c.fleet(time, { bunting: 1, balloon: [-16 - 6 * smooth(0, 28, e), 7 + 16 * smooth(0, 28, e), -120] }); c.crowd(time, 13, { v: .8 }); if (e > -1) c.band(d, beat, m < 1); c.postman(t - SETOFF);
      c.cue('band', e > -.8, () => c.snd.band(true)); c.snd.bandNear(e > -.8 ? clamp(m) : 0); c.cue('stop', e > 28, () => c.snd.band(false)); for (let i = 0; i < 6; i++) if (e > 14) c.folk.add({ x: (i % 2 ? 1 : -1) * (4.6 + .3 * (i % 3)), y: ground(8 + i * 1.6) + .13 + .12 * Math.abs(Math.sin(time * 5 + i)), z: -8 - i * 1.6, turn: i % 2 ? -1.2 : 1.2, arm: 2.4 + .4 * Math.sin(time * 9 + i), prop: i % 3 ? 0 : PROP.BALLOON, coat: i + 2, legs: 1, hat: i, kind: 2, s: i % 2 ? .68 : 1, id: i });
    } },
  { key: 'snow', name: 'Snow', dur: 21, start: 15.9,
    run(S, t, e, c, time) {
      S.h = 15.9; S.sunEl = mix(4, -5.5, smooth(-4, 18, e)); S.sunAz = 176; S.cov = mix(.72, .60, smooth(0, 12, e)); S.snow = 1; S.snowing = .75; S.leafN = .035; S.leafA = S.leafB = [.5, .5, .55]; S.gust = .5; S.fog = .0011; S.lit = .75; S.bias = .95;
      c.fleet(time, { tram: 46 - 30 * smooth(2, 19, e), tramV: 1, snowman: 1, nogulls: 1 }); c.crowd(time, 8, { v: .7, kind: 2 }); c.postman(t - SETOFF); c.cue('hush', t > .5, () => c.snd.wind()); c.cue('kids', e > 1, () => c.snd.kids());
      for (let i = 0; i < 7; i++) { const u = wrap(time * .16 + i / 7, 1), down = u < .42, d = down ? mix(5.5, 40, (u / .42) ** 1.6) : mix(40, 5.5, (u - .42) / .58), x = 2.2 + 1.3 * Math.sin(i * 2.1) + (down ? 0 : .8); c.folk.add({ x, y: ground(d) - (down ? .28 : 0), z: -d, turn: down ? Math.PI : 0, phase: down ? 0 : d * 7, amp: down ? 0 : .7, arm: down ? 2.6 : 0, s: .64, coat: (i * 2 + 2) % 10, legs: 1, skin: .5, hat: i * 3 % 9, kind: 2, id: i }); }
    } },
  { key: 'year', name: 'New year', dur: 21, start: 23.9,
    run(S, t, e, c, time) {
      S.h = 23.9; S.sunEl = -17; S.sunAz = 0; S.cov = .22; S.lit = .85; S.leafN = .05; S.leafA = S.leafB = [.3, .2, .1]; S.snow = .25; S.fog = .0004; S.bias = 1.05;
      c.fleet(time, { tram: 31, nogulls: 1 }); c.postman(t - SETOFF);
      for (let i = 0; i < 26; i++) { const d = 9 + hash(i) * 17, x = (hash(i + 3) * 2 - 1) * 4.4; if (x < -.4 && d < 12) continue; const j = e > 1 ? Math.max(0, Math.sin(time * 4 + i * 2)) * .12 * (hash(i + 5) < .4 ? 1 : 0) : 0; c.folk.add({ x, y: ground(d) + j, z: -d, turn: Math.PI + (hash(i + 7) - .5) * .7, arm: e > 1 && hash(i + 5) < .4 ? 2.5 : 0, prop: hash(i + 9) < .16 ? PROP.BALLOON : 0, s: hash(i + 6) < .25 ? .66 : 1, coat: hash(i + 1) * 9 | 0, legs: 6, skin: .3 + .4 * hash(i + 2), hat: hash(i + 8) * 9 | 0, kind: 2, id: i }); }
      c.cue('midnight', e > -.2, () => c.snd.bells(4)); const n = Math.floor(e * 2.1); if (e > 1.5 && e < 20) c.cue('fw' + n, true, () => { const C = [[1, .30, .10], [.25, .55, 1], [.35, 1, .45], [1, .72, .25], [1, .35, .75], [.75, .8, 1]][hash(n * 3 + 1) * 6 | 0], p = [mix(-50, 56, hash(n + .3)), mix(4, 50, hash(n * 1.7)), -175 - 30 * hash(n + 4)]; c.boom(p, C, hash(n * 5) * 3 | 0, time + .02, e > 15 ? 1.5 : 1.1); c.snd.firework(hash(n)); });
    } },
  { key: 'spring', name: 'Spring', dur: 18, start: 7.9,
    run(S, t, e, c, time) {
      S.h = 7.9 + 1.3 * smooth(0, 18, e); S.cov = .34; S.leafA = PINK[0]; S.leafB = PINK[1]; S.leafN = .92; S.petals = .35 + .65 * smooth(0, 4, e); S.gust = 1.3; S.indoors = smooth(1, 6, e); S.bias = 1.04;
      c.fleet(time, { tram: 30 + 22 * Math.cos(time * .13), tramV: 1 }); c.crowd(time, 15, { kind: 3 }); c.postman(t - SETOFF); c.cue('birds', t > .5, () => c.snd.birds()); c.cue('tune', e > .3, () => c.snd.musicbox());
    } },
  { key: 'you', name: 'All of it', dur: 1e9, start: 6.7,
    run(S, t, e, c, time, beat) {
      S.h = 6.95; S.sunEl = 10.5 + 3 * smooth(0, 70, t); S.sunAz = 7; S.cov = .40; S.leafA = PINK[0]; S.leafB = PINK[1]; S.leafN = .92; S.petals = .6; S.gust = 1.1; S.lit = .25; S.fog = .0007; S.bias = 1.0; if (c.out) S.confetti = .6 * smooth(1.5, 4, e) * (1 - smooth(20, 30, e));
      c.fleet(time, { tram: c.out ? 15 : 7.4, bunting: 1, balloon: [17, 19, -125] }); c.crowd(time, 9, { v: .7 }); if (c.out) c.greet(time); else c.postman(t - SETOFF); c.band(10.5, beat, false);
      for (let i = 0; i < 12; i++) { const L = i % 2 ? 1 : -1, d = 6.5 + i * 1.5, x = L * (3.5 + .6 * hash(i)), wave = i % 3 !== 2; if (L > 0 && d < 10) continue; c.folk.add({ x, y: ground(d) + (Math.abs(x) > 4.1 ? .13 : 0), z: -d, turn: -L * .45, arm: wave ? 2.5 + .35 * Math.sin(time * 6 + i) : 0, prop: i % 4 === 1 ? PROP.BALLOON : 0, s: i % 3 === 1 ? .66 : 1, coat: (i * 2 + 1) % 10, legs: 6, skin: .3 + .4 * hash(i + 2), hat: i % 9, kind: i % 3 === 0 ? 2 : 3, id: i }); }
      if (c.out) for (let i = 0; i < 9; i++) { const x = [-19, -17.9, -11, -6.5, -5.7, -1.6, -.7, 13.5, 21][i], kid = i === 1 || i === 4; c.folk.add({ x, y: ground(100), z: -(106.4 - .5 * hash(i)), turn: Math.PI + (hash(i + 6) - .5) * .8, arm: i === 6 ? 2.3 + .3 * Math.sin(time * 5) : 0, prop: kid ? PROP.BALLOON : 0, s: kid ? .64 : 1, coat: [2, 5, 4, 3, 7, 9, 5, 8, 4][i], legs: 6, skin: .3 + .4 * hash(i + 2), hat: i, kind: 2 + i % 2, id: i }); } // and some who are already down by the water
      c.cue('birds', t > .2, () => c.snd.birds()); c.cue('gull', t > 1, () => c.snd.gulls(3));
    } },
];
export const DELIVER = SETOFF + POST;

export function mixState(a, b, k) { const o = {}; for (const q of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[q], y = b[q]; o[q] = typeof x === 'number' && typeof y === 'number' ? mix(x, y, k) : Array.isArray(x) && Array.isArray(y) ? x.map((v, i) => mix(v, y[i], k)) : k < .5 ? x : y; } return o; }
