// Light, backdrop and camera for every stop on the line.
import { srgb } from './render.js';
const E = (back, sun, sky, gnd, o = {}) => ({ back: srgb(back).map(v => v * (+back.split(' ')[1] || 1)), sun: srgb(sun[0]).map(v => v * sun[1]), sky: srgb(sky[0]).map(v => v * sky[1]), gnd: srgb(gnd[0]).map(v => v * gnd[1]), dir: o.dir || [-.55, .75, .5], night: o.night || 0, exp: o.exp || .72, soft: o.soft || 1, bounce: o.bounce || 1.1, cut: o.cut || 1.6, vig: o.vig ?? .35, pool: o.pool ?? .4 });
export const scenes = [
  E('#ffc21f', ['#fff0d8', 2.6], ['#ffe9c0', .55], ['#ffcf60', .3]),
  E('#ff9db4', ['#fff0da', 2.7], ['#dfe6ff', .62], ['#ffb3c4', .34], { exp: .84 }),
  E('#8fe0cd', ['#fff3dc', 2.7], ['#d9f4ff', .62], ['#a5ecd9', .34], { dir: [-.6, .72, .55], exp: .84 }),
  E('#ff9350 2.1', ['#ffb27a', 1.05], ['#a77bff', .42], ['#ff8a5c', .42], { dir: [-.85, .5, .25], night: 1, cut: 1.1, bounce: 1.4 }),
  E('#10123f', ['#a9bcff', 1.25], ['#5a6bff', .42], ['#2a2f8a', .3], { dir: [-.4, .8, .6], night: 1, cut: 1.0, bounce: 1.5 }),
  E('#c3b0ff', ['#fff0d8', 2.6], ['#e3dcff', .62], ['#cbb9ff', .34], { dir: [-.5, .8, .5], exp: .84 }),
  E('#0f6d60', ['#ffe2bd', 1.7], ['#cfeee6', .45], ['#4aa595', .3], { dir: [-.3, .8, .75], night: .6, cut: 1.3 }),
  E('#ffc21f', ['#fff1da', 2.5], ['#e8f3ff', .62], ['#ffb870', .34], { dir: [-.5, .8, .6], exp: .8 }),
  E('#ffc21f', ['#fff0d8', 2.6], ['#ffe9c0', .55], ['#ffcf60', .3]),
  E('#ffc21f', ['#fff0d8', 2.6], ['#ffe9c0', .55], ['#ffcf60', .3]),
];
const P = (x, y, z, hw, hh, az, el) => ({ x, y, z, hw, hh, az, el });
export const poses = [
  P(5, .6, 0, 8.6, 8.6, -.12, 1.02),
  P(0, 4.5, 0, 11.8, 8.9, .1, .45),
  P(0, 4.0, 0, 11.8, 8.6, .14, .46),
  P(0, 4.7, 0, 11.8, 9, -.13, .4),
  P(0, 4.4, 0, 11.8, 8.9, .12, .4),
  P(0, 4.8, 0, 11.8, 9, -.16, .37),
  P(0, 4.5, 0, 11.6, 9, 0, .7),
  P(0, 5.05, 0, 11.6, 8.7, .1, .44),
  P(-5, .6, 0, 9, 8.8, .1, 1.0),
  P(-5, .6, 0, 9, 8.8, .1, 1.0),
];
scenes.push(scenes[0]); poses.push(poses[0]);
