// Who plays what in each of the six productions.
import { mod, hash, max, min, floor } from './gl.js';
import { bach, round } from './score.js';
const before = {};   // the note a sliding voice comes from
/** Late off-beats: 0.5 is straight, 0.66 is a full shuffle. */
const swing = (b, k) => { const n = floor(b), f = b - n; return n + (f < .5 ? f * 2 * k : k + (f - .5) * 2 * (1 - k)); };
const every = (a, b, step, f) => { for (let n = Math.ceil(a / step - 1e-9); n * step < b - 1e-9; n++) f(n * step, n); };
const grid = (s, n) => s[mod(n, s.length)];
export const SWING = [.5, .64, .58, .5, .5, .5];

/** Books everything that begins from beat a up to beat b. `at` turns a beat into a time, `sec` is the length of a beat. `tune` is the visitor's, or nothing. */
export function play(D, no, a, b, at0, sec, tune) {
  const at = x => at0(swing(x, SWING[no])), E = tune ? round(tune, a, b) : bach(a, b), n = (v, e, vel, o, len = e.len * sec * .92) => D.note(v, e.note, at(e.at), len, vel, o), B = tune ? tune.beats : 32, turn = x => floor(x / B), full = a >= (no ? 0 : 16);
  // the bass plays what the leading voice of the canon is on, because Bach wrote that voice as the bass. A visitor's tune gets its own first note and the fifth above it
  const root = x => turn(x) * 2 + (tune ? tune.key : 0), low = x => { if (tune) return root(x) + (x % 8 ? 7 : 0); let n = 0; for (const e of bach(max(0, x - 3), x + .01)) if (e.voice === 1) n = e.note; return n; };
  for (const e of E) switch (no) {
    case 0: if (e.voice === 0) n(e.at < 32 ? 'ooh' : 'aah', e, .34, { attack: .05, vib: 16, release: .2, cut: [500, 3600, .12] }); if (e.voice === 1) { n('pluck', e, .26, { attack: .003, decay: .22, pan: -.35 }, .3); if (e.at >= 32) n('bell', e, .07, { attack: .002, decay: .3, pan: .5 }, .4); } if (e.voice === 2) { n('pluck', e, .24, { attack: .003, decay: .25, pan: .35 }, .3); if (e.at >= 16) n('reed', e, .09, { attack: .03, pan: .4, cut: [900, 2400, .1] }); } break;
    case 1: if (e.voice === 0) { n('brass', e, .24, { attack: .018, cut: [500, 5200, .05, 1900, .25], vib: 10, voices: 3, spread: 9 }); n('aah', e, .17, { attack: .03, vib: 18 }); } if (e.voice === 1) n('reed', e, .20, { attack: .012, pan: -.4, cut: [1200, 3600, .04], vib: 14 }); if (e.voice === 2) n('bass', e, .24, { attack: .006, decay: .35 }, .4); break;
    case 2: if (e.voice === 0) { n('ooh', e, .32, { attack: .09, vib: 34, release: .3, slide: before.n }); before.n = e.note; } if (e.voice === 1) n('organ', e, .13, { attack: .02, vib: 22, pan: -.3, cut: [900, 1700, .1], spread: 11 }); if (e.voice === 2) { n('bell', e, .12, { attack: .002, decay: .5, pan: .4 }, .9); } break;
    case 3: if (e.voice === 0) { n('reed', e, .18, { attack: .004, cut: [3000, 1200, .1] }, min(e.len, .5) * sec * .6); every(e.at + .5, e.at + e.len, .5, x => D.note('reed', e.note, at(x), sec * .22, .10, { attack: .004, cut: [2200, 900, .08] })); n('aah', e, .15, { attack: .02, vib: 0 }); } if (e.voice === 1) n('pluck', e, .30, { attack: .002, decay: .09, pan: -.5 }, .12); if (e.voice === 2) n('pluck', e, .28, { attack: .002, decay: .09, pan: .5 }, .12); break;
    case 4: if (e.voice === 0) { n('brass', e, .20, { attack: .01, cut: [900, 6500, .04, 2600, .2], voices: 3, spread: 16 }); n('aah', e, .19, { attack: .02, vib: 26, voices: 3, spread: 14 }); } if (e.voice === 1) n('brass', e, .17, { attack: .003, q: 14, cut: [260, 700 + 2600 * (.5 + .5 * Math.sin(e.at * .19)), .012, 240, .17], decay: .3, voices: 1, slide: before.b ?? e.note }, e.len * sec * .7), before.b = e.note; if (e.voice === 2) n('organ', e, .09, { attack: .004, decay: .16, pan: .45 }, .2); break;
    case 5: if (e.voice === 0) { n('aah', e, .26, { attack: .07, vib: 18, voices: 3, spread: 12, release: .35 }); n('brass', e, .13, { attack: .05, cut: [500, 3200, .2], release: .3 }); } n('organ', e, [.10, .085, .085][e.voice], { attack: .012, pan: [0, -.4, .4][e.voice], release: .16, spread: 7 }); break;
  }
  // the floor under the tune, one tone higher every time round
  every(a, b, 4, x => { if (no === 0 && full) D.note('bass', low(x), at(x), sec * 3, .15, { attack: .02, decay: .9 }); if (no === 2) D.note('bass', low(x), at(x), sec * 3.6, .21, { attack: .01, decay: 1.1 }); if (no === 5) { D.note('organ', low(x), at(x), sec * 3.8, .07, { attack: .1, release: .4 }); D.note('bass', low(x), at(x), sec * 3.8, .18, { attack: .02 }); } });
  every(a, b, 2, x => { if (no === 3) D.note('bass', low(x), at(x), .3, .21, { attack: .004, decay: .22 }); });
  every(a, b, .5, (x, i) => { if (no === 4) D.note('bass', low(x), at(x), .12, i % 2 ? .22 : .10, { attack: .003, decay: .12 }); });
  // drums and feet
  const hit = (k, x, v, p) => D.hit(k, at(x), v, p);
  every(a, b, .25, (x, i) => {
    const e = i % 2 === 0, j = i / 2, pan = hash(i % 64) * 1.2 - .6;
    if (no === 0 && (full || x >= 8)) { const v = grid('5..3.3.35..3.353', i); if (v !== '.') hit('tap', x, v / 5 * .5, pan); if (e && full) { if (j % 8 === 0) hit('kick', x, .5); if (j % 8 === 4) hit('brush', x, .8); } }
    if (no === 1) { if (e) { hit('ride', x, j % 2 ? .6 : 1, .35); if (j % 4 === 0) hit('kick', x, .75); if (j % 4 === 2) { hit('snare', x, .55); hit('clap', x, .45, -.2); } if (j % 16 === 15 || j % 16 === 13) hit('snare', x, .3); } if (mod(x, 32) === 0) hit('crash', x, .7); if (grid('5..3', i) === '3' && hash(i) > .45) hit('tap', x, .4, pan); }
    if (no === 2 && e) { if (j % 8 === 0) hit('thud', x, .8); if (j % 8 === 4) hit('rim', x, .35, .2); hit('brush', x, j % 2 ? .35 : .18, -.3); }
    if (no === 3) { if (e && 'xxx.xx.x.xx.'[j % 12] === 'x') hit('clap', x, .42, -.45); if (e && 'xxx.xx.x.xx.'[(j + floor(j / 48)) % 12] === 'x') hit('wood', x, .7, .45); if (x % 1 === 0) hit('kick', x, .42); if (!e) hit('hat', x, .35); }
    if (no === 4) { if (x % 1 === 0) hit('kick', x, .95); if (x % 1 === .5) hit('open', x, .9); hit('hat', x, e ? .5 : .8, pan * .5); if (x % 2 === 1) { hit('clap', x, .8); hit('snare', x, .5); } if (mod(x, 32) >= 30) hit('snare', x, .2 + .15 * (mod(x, 32) - 30)); if (mod(x, 32) === 0) hit('crash', x, .9); }
    if (no === 5 && e) { if (j % 8 === 0) hit('timp', x, .9); if (j % 8 === 7) hit('timp', x, .4); if (mod(x, 32) === 0) hit('crash', x, 1); if (x % 2 === 0) D.note('bell', low(x), at(x), 1.4, .13, { attack: .002, decay: .7, pan: x % 4 ? .5 : -.5 }); }
  });
}

