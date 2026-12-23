// Stands between the show and the orchestra. It does nothing until the visitor's first click, because browsers keep the sound off until then.
import { clamp, max, min, mod, hash, floor, abs } from './gl.js';
import { Sound } from './sound.js';
import { KING } from './score.js';
import { play } from './band.js';
const HALL = [.26, .22, .42, .14, .20, .50], AHEAD = .28;
export class Conductor {
  D = null; on = true; zero = 0; cut = 0;
  wake() { if (!this.D) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return; try { this.D = new Sound(new C({ latencyHint: 'interactive' })); } catch { return; } this.quiet(!this.on); } if (this.D.ctx.state === 'suspended' && !document.hidden) this.D.ctx.resume(); }
  sleep() { this.D?.ctx.suspend(); }
  quiet(q) { this.on = !q; const D = this.D; if (D) D.level.gain.setTargetAtTime(q ? 0 : 1, D.ctx.currentTime, .05); }
  get now() { return this.D ? this.D.ctx.currentTime : 0; }
  get live() { return this.D && this.D.ctx.state === 'running'; }
  fresh() { this.D?.fresh(); }
  stop(long) { if (this.live) this.D.stop(this.now, long); this.wind(0); }
  /** Books the music from where it was booked to a little ahead of the beat. */
  follow(S, sec) {
    const b = S.beat + AHEAD / sec, a = max(S.booked, 0); if (!this.live) { S.booked = max(S.booked, S.beat); return; } const z = this.now - S.beat * sec; if (abs(z - this.zero) > .06) this.zero = z; if (b <= a) return; const from = max(a, S.beat - .05), at = x => max(this.now, this.zero + x * sec + .03), B = S.tune ? S.base : 1e9;
    if (from < B) play(this.D, S.no, from, min(b, B), at, sec, null); if (b > B) play(this.D, S.no, max(from, B) - B, b - B, x => at(x + B), sec, S.tune); S.booked = b;
    this.D.bend.offset.setTargetAtTime(clamp(S.rush, -1.5, 3) * 90, this.now, .05);
  }
  /** The visitor touches a stair. */
  pluck(n, no) { if (!this.live) return; const t = this.now + .005; this.D.note('bell', n, t, .5, .32, { attack: .002, decay: .35 }); this.D.note(['aah', 'aah', 'ooh', 'reed', 'brass', 'aah'][no], n, t, .28, .24, { attack: .012, release: .25, voices: 3, spread: 12, cut: [700, 4200, .05] }); this.D.hit('tap', t, .6); }
  /** The lights go up, bulb by bulb, and then the cymbal. */
  curtain(no, lead) { if (!this.live) return; const D = this.D, t = this.now + .02; D.fresh(); D.wet.gain.value = HALL[no]; for (let i = 0; i < 46; i++) D.hit('tick', t + lead * (i / 46) ** .8, .10 + .34 * i / 46, hash(i) * 1.6 - .8); D.slide(t, lead + .1, 1.1, .09); D.hit('crash', t + lead + .03, no === 2 ? .3 : .8); D.hit('kick', t + lead + .03, .7); }
  /** Down the canal. */
  dive() { if (!this.live) return; const D = this.D, t = this.now + .05; D.fresh(); this.wind(.06); D.slide(t + .6, 4.4, .75, .15); for (let i = 0; i < 26; i++) D.hit('tap', t + i * .13 + (i % 2) * .03, .28 * (1 - i / 34), .2 - (i % 2) * .4); D.hit('thud', t + 4.6, .8); }
  wind(v) { const D = this.D; if (this.air) { this.air.stop(this.now); this.air = null; } if (v && D) this.air = D.air(420, .6, v); }
  /** Birds, and not much else. */
  outdoors(dawn) { if (!this.live) return; this.wind(.035); clearInterval(this.birds); if (dawn) return; this.birds = setInterval(() => { if (this.live && Math.random() < .55) this.D.bird(this.now + .05, .018 + .03 * Math.random(), Math.random() * 1.6 - .8); }, 700); }
  indoors() { clearInterval(this.birds); this.wind(0); }
  /** The worm talks in small sung syllables, each a semitone above the last. */
  mumble(words) { if (!this.live) return; const t = this.now + .04, n = max(1, (words.match(/[aeiouy]+/gi) || []).length); for (let i = 0; i < n; i++) this.D.note(i % 2 ? 'aah' : 'ooh', 5 + i, t + i * .125 + .02 * hash(i + n), .07, .20, { attack: .012, release: .07, slide: 3 + i, cut: [500, 2400, .04], voices: 1 }); }
  hum() { if (!this.live) return; const t = this.now + .1; for (const [at, len, n] of KING.slice(0, 7)) this.D.note('ooh', n, t + at * .42, len * .40, .16, { attack: .06, vib: 12, voices: 1, slide: n - 1 }); }
}
