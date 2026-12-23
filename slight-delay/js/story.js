import { CUE } from './score.js';

// Station announcements: [from, to, text]. Sound is not restricted, so these are always on time.
export const LINES = [
  [.5, 6.5, 'The lights are on. You will see them shortly.'],
  [17.5, 25.5, 'A temporary speed restriction of 10 miles an hour is in force. It applies only to light.'],
  [26.6, 30.8, 'All the clocks in this station are right.'],
  [32.2, 39, 'Everybody has just raised their hat to you at the same moment. You will have to take our word for it.'],
  [CUE.lamp + .5, CUE.lamp + 15, 'You have been issued with a lamp. Press and hold, and swing it about.', 'lamp'],
  [CUE.walk + .5, CUE.walk + 10, 'Everything you can see has already happened. Walk up to something to bring it up to date.', 'walk'],
  [CUE.walk + 11.5, CUE.walk + 21, 'Passengers walking backwards at more than 10 miles an hour will see things un-happen.', 'walk'],
  [CUE.train - 11.5, CUE.train - 5.6, 'Stand well back, please. The 19.04 is arriving now.'],
  [CUE.train - 4.6, CUE.train - .2, 'It is going past you. You will see it shortly.'],
  [CUE.train + 1.6, CUE.train + 8, 'It was doing 20 in a 10, so you will see it arrive in both directions.'],
  [CUE.train + 11, CUE.run - .4, 'The person you are meeting is standing at the first door.'],
  [CUE.run + .8, CUE.run + 4.6, 'She has started running. Those are her footsteps.'],
  [CUE.run + 5.6, CUE.run + 12, 'She is here. You may also see her running backwards into herself. Please disregard this.'],
  [CUE.run + 13, CUE.run + 20, 'At this distance she is half a second ago. That is as close as anybody gets.'],
  [CUE.brolly - 7, CUE.brolly - 1.4, 'Would all passengers kindly put up their umbrellas.'],
  [CUE.brolly + 1.6, CUE.brolly + 7, 'Thank you. That was everybody at once.'],
  [CUE.brolly + 17, CUE.brolly + 26, 'Everyone here is exactly on time. It only looks otherwise from wherever you are standing.'],
  [CUE.sun - 9, CUE.sun - 1, 'The sunrise is running eight minutes late. It always does.'],
  [CUE.normal + .8, CUE.normal + 5.4, 'Normal service has been resumed.'],
  [CUE.normal + 6, CUE.normal + 10.6, 'She is now seven nanoseconds ago.'],
  [CUE.normal + 11.4, 1e9, 'We regret that this is the best we can do.'],
];

export const STOPS = [
  ['Lights', 0], ['Clocks', 26.5], ['Lamp', CUE.lamp], ['A walk', CUE.walk], ['The 19.04', CUE.train - 12], ['Her', CUE.run - 6],
  ['Umbrellas', CUE.brolly - 8], ['Morning', CUE.sun - 10], ['Normal service', CUE.normal - 6],
];

// Where the camera drifts by itself: [t, x, y, z, yaw, pitch, fov].
const PATH = [
  [-9, 2.6, 1.68, 11, -.05, .07, 62],
  [6, 2.6, 1.68, 11, -.04, .10, 62],
  [11, 2.6, 1.68, 11, .0, .24, 64],
  [20, 2.6, 1.68, 10.6, .0, .22, 64],
  [27, 2.6, 1.68, 10, -.12, .06, 58],
  [40, 2.6, 1.68, 10, -.08, .03, 62],
  [CUE.train - 16, 2.7, 1.68, 6, .02, .05, 62],
  [CUE.train - 6.5, 1.4, 1.62, -13.6, .75, .05, 66],
  [CUE.train - 3.6, 1.4, 1.62, -13.6, 1.26, .08, 72],
  [CUE.train + 5, 1.4, 1.62, -13.6, 1.16, .08, 72],
  [CUE.train + 8, 1.4, 1.62, -13.6, .80, .06, 68],
  [CUE.train + 15.5, 3.7, 1.66, 3.4, .13, .02, 50],
  [CUE.run + 3.8, 3.7, 1.66, 3.4, .07, .02, 48],
  [CUE.run + 5.2, 3.7, 1.66, 3.4, .04, .0, 58],
  [CUE.run + 13, 3.7, 1.66, 3.4, .04, .0, 58],
  [CUE.brolly - 9, 3.7, 1.66, 3.4, .04, .0, 58],
  [CUE.brolly + .5, 1.0, 10.5, 33, .0, -.40, 62],
  [CUE.brolly + 16, -5.0, 11.5, 33, .10, -.46, 62],
  [CUE.brolly + 32, 6.0, 9.0, 30, -.12, -.36, 64],
  [CUE.sun - 3, 2.0, 7.0, 31, -.10, -.16, 66],
  [CUE.sun + 9, -2.0, 6.0, 30, -.24, .02, 68],
  [CUE.sun + 26, 3.9, 1.9, 7.5, -.28, .16, 66],
  [CUE.normal - 4, 3.7, 1.68, 3.7, -.10, .05, 58],
  [CUE.normal + 6, 3.7, 1.66, 3.4, -.03, .0, 52],
  [1e6, 3.7, 1.66, 3.4, -.03, .0, 52],
];
// On a tall screen the train needs more distance: the viewer stands across the platform. Index in a PATH entry: value.
const TALL = { 1: -5, 3: -10.6, 4: 1.05 };
export function autopilot(t, aspect = 2) {
  let i = 0; while (i < PATH.length - 2 && PATH[i + 1][0] <= t) i++;
  const a = PATH[i], b = PATH[i + 1], k = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))), s = k * k * (3 - 2 * k);
  const tall = Math.max(0, Math.min(1, (1.15 - aspect) / .5)), here = k => k[3] === -13.6 && tall ? k.map((v, j) => j in TALL ? v + (TALL[j] - v) * tall : v) : k;
  const p = here(a), q = here(b);
  return p.map((v, j) => v + (q[j] - v) * s).slice(1);
}
export const lineAt = t => LINES.find(l => t >= l[0] && t < l[1]);
