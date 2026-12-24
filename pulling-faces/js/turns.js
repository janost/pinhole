// The faces they pull when they think you are not looking. face() gets the seconds so far and sets how much of each movement there is; look() says where the eyes go, in cm.
import { S } from './mesh.js';
const bump = (t, long, edge = .25) => Math.min(1, t / edge, Math.max(0, (long - t) / edge));
const turn = (long, parts, look) => ({ long, look, face(t, to, seed) { const b = bump(t, long); for (const k in parts) { const v = parts[k]; to[S[k]] = b * (typeof v === 'function' ? v(t, seed) : v); } } });
export const TURNS = [
  turn(2.4, { puff: 1.25, browL: .9, browR: .9, pucker: .4 }, () => [0, -.8]),                                              // cross-eyed, cheeks full
  turn(2.2, { sneer: 1.1, side: .9, blinkR: 1, frown: .7, browL: .8 }),                                                      // a proper gurn
  turn(2.2, { sneer: 1.1, side: -.9, blinkL: 1, frown: .7, browR: .8 }),
  turn(2, { smile: 1.25, jaw: .35, browL: 1, browR: 1, blinkL: -.3, blinkR: -.3 }),                                          // all the teeth
  turn(1.8, { pucker: 1.25, browL: .7, browR: .7, blinkL: .6, blinkR: .6 }),                                                 // a kiss
  turn(3, { jaw: t => 1.25 * Math.sin(Math.min(1, t / 2.8) * Math.PI), browL: 1, browR: 1, blinkL: t => t > .5 && t < 2.3 ? 1 : .2, blinkR: t => t > .5 && t < 2.3 ? 1 : .2 }, () => [8, 24]), // a yawn
  turn(2, { jaw: .95, browL: 1.3, browR: 1.3, blinkL: -.5, blinkR: -.5 }, t => [t % .8 < .4 ? -30 : 30, 4]),                 // horror
  turn(2.4, { sad: 1.3, frown: 1, puff: .3 }, () => [0, -26]),                                                               // sulking
  turn(2.4, { browL: t => 1.2 * Math.max(0, Math.sin(t * 13)), browR: t => 1.2 * Math.max(0, -Math.sin(t * 13)), smile: .6 }), // eyebrows
  turn(1.9, { puff: t => .9 + .4 * Math.sin(t * 60), pucker: t => .7 + .35 * Math.sin(t * 73), jaw: .12, frown: .5 }),       // a raspberry
  turn(1.6, { browL: 1.1, smile: .7, blinkR: t => t > .35 && t < 1 ? 1 : 0 }),                                               // a wink
  turn(2.2, { jaw: .8, side: t => Math.sin(t * 7) * 1.1, blinkL: .4, blinkR: .4, pucker: .3 }, () => [0, 30]),               // chewing at the ceiling
  turn(2.3, { smile: -.8, sneer: .9, jaw: .55, blinkL: -.4, blinkR: -.4, frown: 1.2 }, () => [0, 0]),                         // a gargoyle
];
