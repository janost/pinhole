// The appointment. Each act has a look, a shortest and longest length in seconds, and things the Moon says.
import { lerp, clamp } from './maths.js';

export const RAVEN = [.014, .012, .017], COPPER = [.42, .088, .014], FROST = [.86, .74, .58];

/** The colour chart, named after the shipping forecast. */
export const SHADES = [
  ['6.46', 'Cromarty Copper', [.6, .16, .03]],
  ['9.03', 'Dogger Blonde', [.82, .5, .17]],
  ['5.66', 'Viking Red', [.5, .018, .03]],
  ['9.65', 'Lundy Rose', [.86, .2, .3]],
  ['8.22', 'Faeroes Lilac', [.4, .2, .66]],
  ['0.11', 'German Bight Blue', [.02, .13, .55]],
  ['0.33', 'Irish Sea Green', [.02, .36, .25]],
  ['10.1', 'Fair Isle Platinum', [.84, .76, .62]],
];

const night = {
  swell: .8, marcel: 1.5, foam: .15, frizz: .1, gust: .15, wet: .15, rain: 0, lather: 0, stars: 1, cloud: .55, pole: .5, lamp: 1, fog: .0016, expose: 1.05,
  moonY: .2, moonX: -.12, moonSize: .1, key: [1.5, 1.75, 2.2], moon: [1.25, 1.2, 1.1],
  zenith: [.004, .010, .030], horizon: [.03, .066, .13], glow: [.11, .15, .23], skyUp: [.04, .065, .14], skyLow: [.015, .028, .055], clouds: [.12, .15, .23], base: RAVEN,
};
const LOOKS = {
  title: { ...night, moonY: .04, moonSize: .15, swell: .55, key: [1.5, 1.4, 1.35], moon: [1.5, 1.12, .78], glow: [.22, .16, .13], horizon: [.05, .07, .12], lamp: .6 },
  hello: { ...night, moonY: .17, moonSize: .115 },
  knots: { ...night, moonY: .135, swell: .9, frizz: .25 },
  wash: { ...night, moonY: .2, moonSize: .1, swell: .8, foam: .5, wet: 1, rain: .8, lather: 1, stars: 0, cloud: 1, frizz: 0, gust: .1, expose: 1.1,
    key: [1.7, 1.95, 2], moon: [1.05, 1.1, 1.1], zenith: [.014, .03, .042], horizon: [.09, .14, .16], glow: [.17, .22, .23], skyUp: [.08, .12, .14], skyLow: [.025, .04, .05], clouds: [.16, .2, .22], base: [.02, .016, .018] },
  colour: { ...night, moonY: .125, moonSize: .125, swell: 1, foam: .35, wet: .25, lather: 0, stars: .25, cloud: .95, gust: .25, pole: .9, lamp: .5, expose: 1.02,
    key: [2.1, 1.62, 1.28], moon: [1.4, 1.12, .86], zenith: [.045, .055, .2], horizon: [.62, .22, .17], glow: [.5, .2, .1], skyUp: [.16, .13, .28], skyLow: [.16, .07, .07], clouds: [.75, .3, .26], base: [.034, .013, .012] },
  rollers: { ...night, moonY: .22, moonSize: .105, swell: 2, marcel: 1.1, foam: 1, wet: .3, stars: .3, cloud: 1, gust: 1, pole: 1.1, lamp: 1.6,
    key: [1.95, 1.85, 1.8], moon: [1.4, 1.33, 1.2], zenith: [.008, .02, .06], horizon: [.05, .12, .22], glow: [.16, .2, .26], skyUp: [.06, .1, .2], skyLow: [.03, .045, .07], clouds: [.1, .15, .24], base: COPPER },
  held: { ...night, moonY: .2, moonX: 1.62, moonSize: .17, swell: 2, marcel: 1.1, foam: 1, wet: .3, stars: 1, cloud: .3, gust: 1, pole: .9, lamp: .8,
    key: [2.15, 1.95, 1.68], moon: [1.5, 1.36, 1.14], zenith: [.007, .022, .075], horizon: [.06, .16, .34], glow: [.24, .24, .24], skyUp: [.07, .12, .26], skyLow: [.05, .055, .08], clouds: [.12, .18, .3], base: COPPER },
  drop: { ...night, moonY: .17, moonX: .02, moonSize: .115, swell: .8, foam: .3, stars: 1, cloud: .4, key: [1.8, 1.7, 1.6], base: COPPER },
};
LOOKS.mirror = LOOKS.back = LOOKS.drop;

// min and max are the same unless there is something to do; then doing it ends the act early.
export const ACTS = [
  { name: 'title', min: 11, max: 11, lines: [] },
  { name: 'hello', min: 16, max: 16, lines: [[1.5, 'Hello, my love.'], [5.5, 'Same as usual?'], [10, 'Come on, then. Let’s have a look at you.']] },
  { name: 'knots', min: 15, max: 34, lines: [[1, 'Ooh, you’ve got some knots in here.'], [7, 'What have you been doing? Is it boats?'], [17, 'Nearly there.'], [25, 'Been busy?']] },
  { name: 'wash', min: 26, max: 26, lines: [[1.5, 'Is the water all right for you?'], [9, 'Going anywhere nice?'], [16, 'Just in and out.'], [20.5, 'No, lovely.']] },
  { name: 'colour', min: 44, max: 44, lines: [[.5, 'And what are we thinking, colour-wise?'], [11, 'Ooh, that’s very you.'], [19, 'Mars went red, you know.'], [24, 'Never got over it.'], [33, 'Couple of highlights?']] },
  { name: 'rollers', min: 36, max: 36, lines: [[1, 'Right. I’ll just pop your rollers in.'], [8, 'Sit still for me.'], [14, 'Still.'], [20, 'Bit of lift at the front.'], [31.5, 'And hold it there.']] },
  { name: 'held', min: 52, max: 52, lines: [[5, 'There. Permanent wave.'], [12.5, 'It isn’t, you know. That’s just what we call it.'], [21, 'I’ve been meaning to say. I’m moving away.'], [28.5, 'Only an inch and a half a year.'], [35, 'When I started I was right on top of you.'], [40, 'You were all over the place.'], [45.5, 'I’ll still do you. I’ll just be reaching.']] },
  { name: 'drop', min: 11, max: 11, lines: [[7, 'Right, then.']] },
  { name: 'mirror', min: 12, max: 12, lines: [[1.5, 'And how’s that for you at the back?']] },
  { name: 'back', min: 32, max: 32, lines: [[7, 'Lovely.'], [13, 'Same time tomorrow, then.'], [19, 'Well.'], [21.5, 'Fifty minutes later.']] },
];

export class Story {
  constructor(at = 0) { this.act = 0; this.t = 0; this.time = 0; this.look = structuredClone(LOOKS.title); this.jump(at); }

  get name() { return ACTS[this.act].name; }

  /** Starts part of the way through, for a link that ends in #knots or similar. */
  jump(name) {
    const i = ACTS.findIndex(a => a.name === name);
    if (i > 0) { this.act = i; this.t = 0; this.look = structuredClone(LOOKS[name]); }
  }

  /** Moves on by dt. done says that the visitor has finished what there was to do. */
  step(dt, done) {
    const a = ACTS[this.act];
    this.t += dt; this.time += dt;
    let changed = false;
    if (this.act < ACTS.length - 1 && (this.t >= a.max || done && this.t >= a.min)) { this.act++; this.t = 0; changed = true; }
    const to = LOOKS[this.name], k = 1 - Math.exp(-dt * ({ title: .3, wash: .4, held: .55, drop: .4 }[this.name] || .28));
    for (const key in to) this.look[key] = typeof to[key] === 'number' ? lerp(this.look[key], to[key], k) : this.look[key].map((v, i) => lerp(v, to[key][i], k));
    return changed;
  }

  /** Lets the Moon remark on something that has just happened. */
  say(text) { this.aside = { text, at: this.time }; }

  /** Starts the appointment again without the title. */
  again() { this.visits = (this.visits || 0) + 1; this.act = 1; this.t = 0; this.look = structuredClone(LOOKS.hello); }

  /** What the Moon is saying now, and how visible the words are. */
  line() {
    if (this.aside) { const t = this.time - this.aside.at; if (t < 3.2) return [this.aside.text, clamp(t / .4) * clamp((3.2 - t) / .5)]; this.aside = null; }
    const { lines } = ACTS[this.act];
    let i = lines.length - 1;
    while (i >= 0 && lines[i][0] > this.t) i--;
    if (i < 0) return ['', 0];
    let [at, text] = lines[i]; if (this.visits && this.act === 1) text = ['Hello, my love. Back again.', 'Same as last time?', 'Come on, then.'][i];
    const hold = 2.2 + text.length * .062, next = lines[i + 1]?.[0] ?? 1e9, end = Math.min(at + hold, next - .3);
    return [text, clamp((this.t - at) / .5) * clamp((end - this.t) / .5)];
  }
}
