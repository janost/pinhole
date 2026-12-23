// Who is in the water, where they are, and drawing them into the picture the wall is a window onto.
import { V, clamp, smooth, lerp, damp, random } from './gl.js';
import * as C from './creatures.js';

export function bay(K) {
  const { gl } = K, R = random(1016);
  const prog = { swim: K.program('swim', C.swimVS, C.swimFS), shoal: K.program('shoal', C.shoalVS, C.shoalFS), jelly: K.program('jelly', C.jellyVS, C.jellyFS), kelp: K.program('kelp', C.kelpVS, C.kelpFS), ship: K.program('ship', C.shipVS, C.shipFS) };
  const LONG = [[3, 4, 0], [4, 4, 4], [5, 4, 8]], PAIR = [[3, 4, 0], [4, 4, 4]];
  const school = (geo, n) => ({ n, data: new Float32Array(n * 12), geo });
  const kinds = { whale: school(C.whale(), 4), giant: school(C.whale(2.6), 1), dolphin: school(C.dolphin(), 7), seal: school(C.seal(), 3), shark: school(C.shark(), 3) };
  for (const k in kinds) kinds[k].mesh = C.meshOf(K, kinds[k].geo, { data: kinds[k].data, stride: 12, attrs: LONG });

  const FISH = 4200, SHOALS = 6, share = [900, 500, 700, 800, 700, 600], fish = new Float32Array(FISH * 6);
  for (let i = 0, s = 0, left = share[0]; i < FISH; i++) { if (!left--) left = share[++s] - 1; fish.set([R(), R(), R(), R(), s, R()], i * 6); }
  const shoal = C.meshOf(K, C.herring(), { data: fish, stride: 6, attrs: [[3, 4, 0], [4, 2, 4]] });
  const around = (n, f) => { const d = new Float32Array(n * 8); for (let i = 0; i < n; i++) d.set(f(i), i * 8); return d; };
  const JELLIES = 34, jelly = C.meshOf(K, C.jelly(), { data: around(JELLIES, i => { const y = 2.2 + 70 * (i / JELLIES) ** 1.5; return [(R() - .5) * (26 + y * 1.6), y, -21 - R() * 26, .5 + R() * (.5 + y * .035), R(), R(), R(), R()]; }), stride: 8, attrs: PAIR });
  const KELP = 90, kelp = C.meshOf(K, C.kelp(), { data: around(KELP, () => { const c = Math.floor(R() * 7), x = [-38, -21, -9, 11, 24, 41, 62][c] + (R() - .5) * 11, z = [-26, -23, -30, -24, -27, -22, -31][c] - R() * 11; return [x, 0, z, 5 + R() * 13, R(), R(), R(), R()]; }), stride: 8, attrs: PAIR });
  const SHIPS = 6, ships = new Float32Array(SHIPS * 8), fleet = C.meshOf(K, C.ship(), { data: ships, stride: 8, attrs: PAIR });
  const berth = Array.from({ length: SHIPS }, (_, i) => ({ x: [-34, -13, 9, 27, 52, -61][i], back: [9, 17, 6.5, 14, 22, 19][i], yaw: [.5, 2.2, -.35, 1.2, 2.7, .9][i], size: [21, 25, 23, 20, 27, 24][i] }));

  const shoals = new Float32Array(SHOALS * 4), forms = new Float32Array(SHOALS * 4), chase = [0, 3, 0];
  const put = (kind, i, p, len, f, bank, phase, beat, turn, coat) => kinds[kind].data.set([p[0], p[1], p[2], len, f[0], f[1], f[2], bank, phase, beat, turn, coat], i * 12);
  const gone = [0, -500, 0];
  // Follows a path given as a function of time; heading and turn come from the path itself.
  const follow = (kind, i, path, t, len, beat, rate, coat, bank = .5) => {
    const p = path(t), a = path(t + .5), b = path(t + 1.4), f = V.norm(V.sub(a, p)), g = V.norm(V.sub(b, a)), turn = f[0] * g[2] - f[2] * g[0];
    put(kind, i, p, len, f, clamp(-turn * bank * 6, -.7, .7), t * rate + i * 1.9, beat, clamp(turn * 3, -.8, .8), coat);
  };

  let time = 0;
  function update(S, dt) {
    time += dt;
    const t = time, H = S.H, under = S.D < -40, face = under ? -4 : Math.min(-S.D, -4), inY = (y, room) => Math.min(y, H - room);
    // the herring are curious about the hand; the others have things to do
    const hand = S.hand[3] > .01 ? [S.hand[0], S.hand[1], face - 3 - H * .06] : [Math.sin(t * .13) * 9, H * .5, face - 5 - H * .1]; if (S.near > .01) { hand[0] = lerp(hand[0], -17, S.near); hand[1] = lerp(hand[1], 15, S.near); hand[2] -= 8 * S.near; } // manners
    for (let k = 0; k < 3; k++) chase[k] = damp(chase[k], hand[k], .55, dt);
    const set = (i, x, y, z, r, ball, stretch, speed, len) => { shoals.set([x, y, z, r], i * 4); forms.set([ball, stretch, speed, len], i * 4); };
    const r0 = under ? 3.6 : clamp(H * .30, .25, 7.5) * lerp(1, .45, S.near || 0);
    if (under) { chase[0] = Math.sin(t * .2) * .6; chase[1] = 2.5; chase[2] = r0 * .7; }
    set(0, chase[0], clamp(chase[1], r0 * .7, Math.max(r0 * .7, H - r0)), chase[2] - r0 * .7, r0, 1, 1, under ? 2.2 : lerp(.7, 5.5, clamp(H / 40)), under ? .24 : clamp(.10 + H * .02, .1, .62));
    set(1, Math.sin(t * .05) * 14 - 5, H * .36, face - 4 - H * .10, clamp(H * .16, .18, 5), 0, 1.5, 2.6, clamp(.09 + H * .016, .09, .5));
    set(2, 26 + Math.sin(t * .04) * 8, H * .62, face - 14 - H * .25, clamp(H * .16, .2, 9), .92, 1, 4.6, clamp(.09 + H * .017, .1, .66));
    set(3, -30, H * .78, face - 20 - H * .22, clamp(H * .13, .2, 8), 0, 2.2, 3.4, clamp(.09 + H * .015, .1, .62));
    set(4, -36 + Math.sin(t * .031) * 9, H * .27, face - 10 - H * .16, clamp(H * .13, .2, 7.5), 1, 1, 4.2, clamp(.09 + H * .015, .1, .58));
    set(5, 14, H * .16, face - 8 - H * .2, clamp(H * .08, .15, 5), 0, 2.6, 2.8, clamp(.09 + H * .012, .09, .46));

    // seals first: they will come and look at anything
    for (let i = 0; i < 3; i++) {
      const y = inY(.9 + i * 1.7 + H * .12 * i, .5), show = H > 1.7 + i * 2.2;
      follow('seal', i, u => [Math.sin(u * (.31 + i * .05) + i * 2.4) * (3.4 + i * 3), y + Math.sin(u * .53 + i) * Math.min(.5, H * .1) + .1, face - 1.4 - i * 1.5 - (1 + Math.cos(u * .37 + i * 2)) * 1.7], t, show ? 1.9 : 0, .8, 5, 2, .9);
    }
    const dl = smooth(7, 13, H);
    for (let i = 0; i < 7; i++) {
      const lag = i * .55 + (i % 3) * .4, y = Math.max(2.5, H * .60);
      follow('dolphin', i, u => { const a = (u - lag) * .23; return [Math.sin(a) * 30 + (i % 3) * 1.2, inY(y + Math.sin((u - lag) * .9) * H * .10 + (i % 4) * 1.1, 1.3), face - 9 - H * .10 + Math.cos(a) * 9 + (i % 2) * 1.8]; }, t, dl * 3.1, 1, 7.5, 1, .8);
    }
    for (let i = 0; i < 3; i++) follow('shark', i, u => { const a = u * .10 + i * 2.1; return [Math.sin(a) * (22 + i * 6), inY(3 + H * (.10 + i * .09), 2.5), face - 13 - H * .12 + Math.cos(a) * (7 + i * 2)]; }, t, smooth(9, 14, H) * (6 + i), 1, 2.6, 3, .6);
    // a family of whales, at a whale's pace
    for (let i = 0; i < 4; i++) {
      const calf = i === 2, L = [21, 18, 8, 23][i], from = [15, 21, 21, 40][i];
      follow('whale', i, u => { const a = u * .052 + [0, 2.6, 2.72, 4.4][i]; return [Math.sin(a) * [46, 52, 52, 64][i] + 6, inY(H * [.60, .42, .47, .74][i] + Math.sin(u * .11 + i) * H * .05 + (calf ? 3 : 0), L * .22), face - [21, 27, 25, 40][i] - H * [.12, .16, .15, .22][i] - Math.cos(a) * [9, 11, 11, 16][i]]; }, t, smooth(from, from + 6, H) * L, 1, 1.05, 0, .5);
    }
    if (S.giant) put('giant', 0, ...S.giant); else put('giant', 0, gone, 0, [1, 0, 0], 0, 0, 0, 0, 0);
    for (let i = 0; i < SHIPS; i++) { const b = berth[i], k = Math.min(1, .5 + H * .03); ships.set([b.x * lerp(1, 1.15, clamp(H / 80)), H - .17 - .4 + Math.sin(t * .6 + i * 2) * .25, face - b.back * k - 8 + Math.abs(b.x) * .30, b.size, Math.sin(b.yaw), 0, Math.cos(b.yaw), .04 * Math.sin(t * .5 + i)], i * 8); }
    for (const k in kinds) kinds[k].mesh.update(kinds[k].data, 'instance');
    fleet.update(ships, 'instance');
  }

  function draw(U, part) {
    const all = { ...U, uShoal: shoals, uForm: forms, uPart: part };
    gl.disable(gl.CULL_FACE);
    for (const k in kinds) { K.set(prog.swim, all, { uFishy: k === 'shark' || k === 'seal' ? 1 : 0 }); kinds[k].mesh.draw(kinds[k].n); }
    K.set(prog.shoal, all); shoal.draw(FISH);
    K.set(prog.kelp, all); kelp.draw(KELP);
    K.set(prog.jelly, all); jelly.draw(JELLIES);
    K.set(prog.ship, all); fleet.draw(SHIPS);
  }
  return { update, draw, prog };
}
