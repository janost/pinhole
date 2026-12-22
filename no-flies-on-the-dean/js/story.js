/* The film: 12 exposures a second. scene(f, ...) lays out everything for story frame f and
   returns camera, light, sky. Frames per beat are whole numbers, so feet land on the music. */
'use strict';
const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];
const T = { A: 0, B: 264, C: 664, D: 1144, E: 1336, G: 1528, END: 1768 };
const PLAN = [ // section, first frame, frames per beat, stride per beat
  { k: 'A', f0: T.A, fpb: 10, S: .5 }, { k: 'B', f0: T.B, fpb: 10, S: .5 }, { k: 'C', f0: T.C, fpb: 6, S: .7 },
  { k: 'D', f0: T.D, fpb: 8, S: .55 }, { k: 'E', f0: T.E, fpb: 8, S: .55 }, { k: 'G', f0: T.G, fpb: 8, S: .55 }];
const DAY = [
  { rather: 'THE DEAN WOULD RATHER NOT', arch: ['HE DID NOT', 'GET UP'] }, { rather: 'THE DEAN HAS TRIED MONDAY', arch: ['NOR ON', 'TUESDAY'] }, { rather: 'THE DEAN FEELS A PATTERN', arch: ['STILL', 'NOTHING'] },
  { rather: 'THE DEAN IS GETTING GOOD AT IT', arch: ['UNBEATEN', 'IN BED'] }, { rather: 'THE DEAN HAS PLANS. THESE', arch: ['HE LAY', 'ON'] }, { rather: 'THE DEAN DOES NOT DO WEEKENDS', arch: ['NOT EVEN', 'SATURDAY'] }, { rather: 'THIS IS THE ONE DAY HE WORKS', arch: ['HE HAD', 'ONE JOB'] }];
function captions(day) {
  const d = DAY[day % 7]; return [
    [6, 38, DAYS[day % 7]], [70, 112, d.rather], [166, 184, 'OH'], [204, 256, 'HE DOES LOOK DEAD'],
    [276, 330, 'WORD GOT ROUND'], [470, 520, day ? 'EVERYONE CAME AGAIN' : 'EVERYONE CAME'], [590, 640, 'EVEN THE CATHEDRAL'],
    [908, 948, 'THE SEA SENT A PIECE'], [962, 1004, day ? 'THEY KEPT THE ARCH UP' : 'SOMEBODY BUILT AN ARCH'], [1060, 1110, 'THE HILLS GOT UP AND CAME'],
    [1210, 1262, 'THAT LEFT NOBODY AT HOME'], [1282, 1330, 'SO HOME CAME TOO'], [1352, 1396, 'THEN THE NEIGHBOURS'], [1470, 1520, 'THEN EVERYTHING ELSE'], [1700, 1744, 'TEA, DEAN']];
}
const LIGHT = {
  room: { dir: [.42, .62, .80], key: [3.3, 2.65, 1.85], fill: [.30, .36, .50], bounce: [.30, .20, .13], rimDir: [-.6, .5, -.5], rim: [.20, .28, .45], size: .16, half: 5.5, sky: 0 },
  dirge: { dir: [.55, .75, .55], key: [1.5, 1.42, 1.55], fill: [.36, .42, .62], bounce: [.20, .17, .17], rimDir: [-.5, .35, -.8], rim: [.55, .6, .95], size: .34, half: 11, sky: .82, fog: [.27, .29, .40], fogD: .020 },
  joy: { dir: [.62, .62, .55], key: [3.4, 2.65, 1.75], fill: [.40, .56, .78], bounce: [.44, .30, .16], rimDir: [-.7, .4, -.6], rim: [1.0, .66, .36], size: .15, half: 11, sky: 1.55, fog: [.95, .76, .52], fogD: .007 },
  space: { dir: [-.62, .55, .62], key: [3.6, 3.0, 2.3], fill: [.24, .30, .58], bounce: [.22, .16, .30], rimDir: [.8, .1, -.6], rim: [.5, .75, 1.5], size: .4, half: 13, sky: 1.15 },
};
const SKY = {
  dirge: { pal: [[.60, .56, .55], [.36, .36, .47], [.22, .24, .37], [.13, .15, .27], [.70, .67, .62]], sw: [[-.8, .75, .55, .25], [1.3, .9, -.6, .2], [.2, 1.35, .7, .1], [3, .6, .5, .1]], hor: -.05 },
  joy: { pal: [[1.0, .66, .28], [.96, .44, .27], [.25, .60, .66], [.05, .27, .50], [1.0, .82, .30]], sw: [[-.75, .55, .62, 1.0], [.8, .95, -.6, .28], [1.9, .6, .5, .2], [-2.2, .8, -.5, .2]], hor: -.05 },
  joy1: { pal: [[1.0, .80, .52], [.98, .56, .55], [.72, .42, .62], [.24, .20, .48], [1.0, .90, .55]], sw: [[-.75, .55, .62, 1.0], [.8, .95, -.6, .28], [1.9, .6, .5, .2], [-2.2, .8, -.5, .2]], hor: -.05 },
  joy2: { pal: [[.98, .90, .60], [.62, .82, .52], [.16, .62, .58], [.04, .30, .44], [1.0, .95, .70]], sw: [[-.75, .55, .62, 1.0], [.8, .95, -.6, .28], [1.9, .6, .5, .2], [-2.2, .8, -.5, .2]], hor: -.05 },
  space: { pal: [[.05, .04, .16], [.03, .07, .27], [.05, .16, .42], [.12, .10, .34], [1.0, .80, .36]], sw: [[-.95, .52, .5, .9], [.95, .60, -.6, .8], [.15, -.45, .7, .0], [2.2, .1, .5, .8]], hor: -.9 },
};
const GRASS = { dirge: [[.16, .20, .13], [.22, .23, .12], [.27, .22, .14], [.13, .18, .16]], joy: [[.25, .42, .08], [.48, .50, .10], [.66, .42, .09], [.14, .33, .16]] };
const cam = (pos, tgt, fov, o = {}) => ({ pos, tgt, fov, focus: o.focus ?? V.len(V.sub(tgt, pos)), ap: o.ap ?? .012, maxc: o.maxc ?? .016, ...o });
const shift = (c, dx) => { c.pos = [c.pos[0] + dx, c.pos[1], c.pos[2]]; c.tgt = [c.tgt[0] + dx, c.tgt[1], c.tgt[2]]; return c; };
const ease = (a, b, t) => V.lerp(a, b, t * t * (3 - 2 * t));

function section(f) { let s = PLAN[0]; for (const p of PLAN) if (f >= p.f0) s = p; return s; }

/* u: { f, day, real (exposure count), stareT, fly (world), swat (frames since click or -1), miracles, title } */
function buildScene(P, u) {
  const f = u.f, sec = section(f), W = { f, beat: (f - sec.f0) / sec.fpb, S: sec.S, joy: 0, boil: hash(Math.floor(u.real / 4)) * 9, stareT: u.stareT, fly: u.fly, bedX: 0, day: u.day, sneak: u.sneak || 0, u };
  P.reset(); P.root = null; Clay.np = 0;
  const s = { A: bedroom, B: dirge, C: triumph, D: planet, E: heavens, G: tea }[sec.k](P, W, u, f - sec.f0);
  s.seed = u.real % 1024; s.exp = (s.exp || 1) * (1 + .022 * (hash(u.real * .77) - .5)); return s;
}

/* What the Dean is up to: dead, unless nobody (or a fly) is looking */
function deanPose(W, u, base) {
  const o = { tongue: 1, look: null, openL: 0, openR: 0, grin: -.2, brow: 0, ...base };
  if (u.sneak > .1 && !u.stareT) Object.assign(o, { openL: Math.max(o.openL, .15 + .45 * u.sneak), look: o.openL ? o.look : u.fly }); // one eye on you
  if (u.stareT > 0) { const k = clamp(u.stareT / 2); Object.assign(o, { openL: k, openR: clamp((u.stareT - 2) / 2), look: u.fly, tongue: 0, grin: -.6, mouth: .15 + .1 * (u.real % 5 < 2 ? 1 : 0), brow: 1, shock: 1, turn: .05 * sin(u.real * .9) }); const n = V.len(V.sub(u.fly, u.nose || u.fly)); if (n < .45) o.twitch = (u.real % 2 ? 1 : -1) * (1 - n / .45); }
  if (u.swat >= 0 && u.swat < 13) { const q = u.swat; o.swat = q < 3 ? q / 3 : q < 8 ? 1 : 1 - (q - 8) / 5; o.target = u.swatAt; o.brow = -.8; o.mouth = .5; }
  o.halo = u.miracles; return o;
}
// Close shot on the Dean, with mourners rising around the headboard
function closeUp(P, W, u, bx, by, bz, li, sky, extra) {
  const k = u.stareT, up = i => clamp((k - 8 - i * 3) / 7); [[-1.95, -.42, 'veil', 5, .1], [-1.9, .34, 'top', 8, -.1], [-1.45, -.98, 'wimple', 13, -.5], [-.55, -1.25, 'bowler', 21, -1.1], [-2.3, .95, 'mob', 34, .3], [.35, -1.2, 'mitre', 47, -1.4]].forEach(([x, z, hat, s, yaw], i) => {
    if (extra === null && z < -.4) return; const e = up(i); if (e > 0) person(P, W, bx + x, bz + z, { s, hat, solemn: 1, still: 1, y: by - 1.72 + (.62 + .10 * hash(s)) * e * e * (3 - 2 * e), yaw, st: 1, tall: 1.05, lean: .1 }); });
  const slow = Math.min(k, 60) * .0035; return { cam: cam([bx + .78 - slow, by + 1.52 - slow, bz + 1.42 - slow], [bx - .86, by + .50, bz], 31, { ap: .010, maxc: .022 }), light: { ...li, half: 3.4, at: [bx - .5, by + .3, bz], size: li.size * .5 }, sky, ground: extra };
}

// ---------------------------------------------------------------- A: a bedroom in the deanery
function clock(P, W, x, y, z, ring, flat) {
  const j = ring ? (W.f % 2 ? .06 : -.06) : 0, q = 1 - .72 * flat; P.begin(x, y + (ring ? .05 * (W.f % 2) : 0), z, -.25, 1, { seed: 2, gloss: .8, lump: .004 }); P.rz(j); const c = 0xC2362B;
  P.push().move(0, .2 * q, 0).rx(Math.PI / 2); if (flat > .5) P.rx(-Math.PI / 2 + .1); P.cone(0, 0, 0, .19 + .07 * flat, .075, .19 + .07 * flat, .03, c, .02).cone(0, .06, 0, .155 + .06 * flat, .03, .155 + .06 * flat, .01, C.white, .005); const a = -W.f * .02; P.cap(0, .095, 0, .0, .095, -.09, .012, .009, 0x1a1a1a, .004).cap(0, .095, 0, sin(a + 1.9) * .11, .095, -cos(a + 1.9) * .11, .009, .007, 0x1a1a1a, .004); P.pop();
  for (const s of [1, -1]) P.cap(s * .1, .05 * q, 0, s * .16, 0, .02, .025, .02, C.gold, .02).ell(s * .11 + s * .06 * flat, .41 * q, 0, .085, .065, .075, C.gold, .02); P.cap(0, .4 * q, 0, ring ? j * 1.3 : 0, .50 * q, 0, .013, .02, 0x8a8a8a, .01); P.end();
}
function bedroom(P, W, u, f) {
  const bx = -.35, by = .46, bz = -1.0, title = u.title, ringing = !title && f >= 14 && f < 42, hit = f >= 42 ? 1 : 0;
  // the room
  P.begin(0, 0, 0, 0, 1, { prints: .85, lump: .02, freq: 2 }); P.pat(11).box(0, -.1, 0, 5.4, .1, 3.2, .02, 0x9A6238, .01); P.end();
  P.begin(0, 0, 0, 0, 1, { prints: .85, lump: .02, freq: 2 }); P.push().move(0, 4.9, -2.55).rz(Math.PI / 2).pat(3, 0x54856F).box(0, 0, 0, 5, 5.4, .1, .02, 0x3F6F5E, .01).pop();
  P.cut().box(2.55, 1.0, -2.5, .56, 1.12, .3, .05, 0x2b1d14, .01).box(0, .16, -2.42, 5.4, .16, .05, .02, 0xE6D8BC, .01).cut().box(2.55, 1.0, -2.5, .56, 1.12, .3, .05, 0x2b1d14, .01); P.end();
  P.begin(0, 0, 0, 0, 1, { prints: .85, lump: .02, freq: 2 }); P.push().move(-3.7, 4.9, 0).rx(Math.PI / 2).pat(3, 0x54856F).box(0, 0, 0, .1, 3.2, 5, .02, 0x3F6F5E, .01).pop().push().move(3.9, 2.2, 0).rx(Math.PI / 2).pat(3, 0x54856F).box(0, 0, 0, .1, 3.2, 2.3, .02, 0x3F6F5E, .01).pop().box(-3.58, .16, 0, .05, .16, 2.6, .02, 0xE6D8BC, .01); P.end();
  P.begin(-.1, .012, .15, 0, 1, { prints: .8, lump: .012 }); P.pat(1).ell(0, 0, 0, 1.75, .035, .95, 0xffffff, .01).tor(0, 0, 0, .1, .01, 0x8C2F2B, .01); P.end();
  // window bars that only ever show as shadow
  P.begin(2.9, 4.6, 5.4, 0, 1, { lump: 0 }); for (const i of [-1, 0, 1]) P.box(i * .82, 0, 0, .05, 1.6, .05, .01, 0, .001); for (const i of [-1, 0, 1]) P.box(0, i * .8, 0, 1.2, .05, .05, .01, 0, .001); P.end();
  // door
  const open = title ? 0 : ss(96, 106, f) * 1.9; P.begin(3.08, 0, -2.45, 0, 1, { prints: .5 }); P.ry(open).box(-.52, 1.05, 0, .52, 1.05, .035, .02, 0x7A3B22, .01); for (const y of [.55, 1.5]) P.box(-.52, y, .03, .33, .34, .02, .02, 0x8E4A2C, .02); P.ball(-.92, 1.0, .09, .055, C.gold, .01); P.end();
  P.begin(2.55, 0, -2.42, 0, 1, { prints: .5 }); P.box(-.6, 1.08, 0, .06, 1.1, .07, .03, 0xE6D8BC, .02).box(.6, 1.08, 0, .06, 1.1, .07, .03, 0xE6D8BC, .02).box(0, 2.2, 0, .7, .08, .08, .03, 0xE6D8BC, .02); P.end();
  // table, candle, teeth
  P.begin(-2.25, 0, -1.25, 0, 1, { prints: .6 }); P.cone(0, .72, 0, .42, .035, .42, .02, 0x7D4926, .02).cone(0, .36, 0, .13, .36, .05, .02, 0x6B3A1E, .05).cone(0, .04, 0, .3, .04, .12, .02, 0x6B3A1E, .05); P.cone(.22, .86, -.16, .075, .1, .085, .01, 0xA9C7D4, .01).tor(.22, .93, -.16, .045, .022, 0xE58F7C, .01).tor(.22, .96, -.16, .047, .016, C.white, .01); P.cone(-.22, .78, -.1, .1, .02, .1, .01, C.gold, .01).cap(-.22, .8, -.1, -.22, 1.05, -.1, .035, .033, C.ivory, .02); P.pat(7).ell(-.22, 1.13 + .008 * sin(u.real * 2.1), -.1, .022, .05, .022, 0xFFC24A, .004); P.end();
  clock(P, W, -2.1, .755, -1.02, ringing, hit);
  // a portrait of the last Dean, who never stopped watching flies
  P.begin(1.02, 1.62, -2.4, 0, .92, { prints: .8 }); P.box(0, 0, 0, .42, .52, .04, .03, C.gold, .02).box(0, 0, .03, .34, .44, .025, .01, 0x2E2A2C, .005).ell(0, -.3, .05, .26, .22, .03, 0x15131A, .03).ell(0, .02, .06, .14, .18, .04, 0xD9A58A, .02).ell(0, .14, .06, .17, .08, .04, C.white, .03).ball(0, -.01, .1, .035, 0xC97B5A, .01); P.push().ry(-Math.PI / 2); eye(P, W, .09, .05, .055, .032, .8, .6, 0xC48F76); eye(P, W, .09, .05, -.055, .032, .8, .6, 0xC48F76); P.pop().cap(-.05, -.09, .1, .05, -.09, .1, .01, .01, 0x7A3A30, .01); P.end();
  // the Dean at home
  const people = !title && f > 108; let d = { tongue: 0, brow: -.2, grin: .55 };
  if (title) d.mouth = .10 + .08 * sin(u.real * .16);
  else if (f < 42) Object.assign(d, { grin: ringing ? -.9 : .4, brow: ringing ? -1 : 0, turn: ringing ? .08 * (f % 2) : 0 });
  if (!title) { if (f >= 36 && f < 52) Object.assign(d, { swat: f < 42 ? (f - 36) / 6 : f < 46 ? 1 : 1 - (f - 46) / 6, target: [-2.1, .85, -1.0], lily: false }); if (f < 86) d.lily = false; if (f >= 56 && f < 92) { const l = f < 66 ? [2, 2, 3] : f < 78 ? [3, .5, 1] : [2.5, 1.2, -2]; Object.assign(d, { openL: f < 58 ? .5 : .9, openR: f < 62 ? 0 : .9, look: l, grin: f > 80 ? .9 : -.1, brow: .7 }); } if (f >= 92) Object.assign(d, { tongue: clamp((f - 92) / 4), grin: -.4, brow: 0 }); }
  else d.lily = false;
  if (people || u.stareT > 0) d = deanPose(W, u, d); else if (title) d.halo = 0;
  const near = u.nose && V.len(V.sub(u.fly, u.nose)) < .5; if (title && near) d.twitch = u.real % 2 ? 1 : -1;
  bed(P, W, bx, by, bz, { toe: title ? .15 * sin(u.real * .2) : f > 56 && f < 92 ? .3 * sin(f * .8) : 0 }); dean(P, W, bx, by, bz, d);
  u.nose = [bx - .5, by + .75, bz];
  // the discovery
  if (!title && f > 98) { const w = clamp((f - 104) / 40), x = mix(3.4, 1.75, w), walking = f < 144 && f > 104, sh = f >= 150, W2 = { ...W, beat: walking ? f / 6 : 0 };
    person(P, W2, x, -1.15 - .75 * (1 - ss(0, .5, w)), { s: 7, skin: 0xE8A98A, hat: 'mob', coat: 0x4A5A8C, gown: 0x4A5A8C, sash: C.white, yaw: Math.PI, job: sh ? 'gasp' : 'tray', inst: sh ? 'none' : 'tray', still: !walking, mouth: sh ? 1 : 0, open: sh ? 1 : .6, st: f > 146 ? Math.max(.0, u.stareT > 0 ? 1 : 0) : undefined, hp: sh ? -.1 : -.2, lean: sh ? .12 * (f % 4 < 2 ? 1 : .6) : 0, fat: 1.2, tall: 1.02 });
    if (sh) { const t = Math.min(f - 150, 7) / 7, y = .95 * (1 - t * t); P.begin(x - .55, Math.max(.05, y), -1.05, Math.PI, 1, { gloss: .8 }); teatray(P.move(-.42, -.27, 0), -t * 2.6 * (f > 157 ? .0 : 1), f < 157); P.end(); if (f >= 157) { P.begin(x - .55, .02, -1.0, 0, 1, { gloss: .9, lump: .01 }); P.ell(0, 0, 0, .3 * Math.min(1, (f - 156) / 6), .02, .2 * Math.min(1, (f - 156) / 6), 0x7A3E18, .02).cone(.28, .05, .12, .05, .05, .08, .015, C.white, .01).ball(-.3, .02, .1, .04, 0x7A3E18, .04).ball(.12, .02, .26, .03, 0x7A3E18, .04); P.end(); } }
  }
  if (!title && f > 172) { const e = i => ss(172 + i * 9, 184 + i * 9, f); const nod = (f > 214 && f < 246) ? .22 * sin(f * .9) : 0;
    [[-.55, 'top', 8, -1.45, { brow: 0xD8D2C8, coat: 0x2E3440 }], [.25, 'wimple', 13, -1.75, { job: 'pray', skin: 0xF0BFA0 }], [.95, 'bowler', 21, -2.0, {}], [-1.35, 'mitre', 47, -1.0, { skin: 0xD98B66 }]].forEach(([x, hat, s, yaw, o], i) => { const q = e(i); if (q > 0) person(P, { ...W, beat: 0 }, x, -1.98, { s, hat, solemn: 1, still: 1, y: -1.5 + 1.42 * q, yaw, hy: i ? 0 : nod, hp: -.35, tall: 1.05, ...o }); }); }
  if (u.stareT > 9 && people) { const c = closeUp(P, W, u, bx, by, bz, LIGHT.room, null, null); return { ...c, exp: .92, ao: .5 }; }
  // lettering on threads
  const k = title ? 1 : 1 - ss(0, 10, f); if (k > 0) { const y = 2.56 + (1 - k) * 2.6, sw = i => ({ a: .05 * sin(u.real * .13 + i * 1.7), y: .025 * sin(u.real * .1 + i) }), pal = [0xE4572E, 0xF3B02A, 0xE9DFC6, 0xD9566A, 0xE98A3C];
    letters(P, W, 'NO FLIES', -.1, y + .32, -1.7, 0, .52, pal, { each: sw }); letters(P, W, 'ON THE DEAN', -.1, y - .34, -1.7, 0, .42, pal.slice().reverse(), { each: sw }); }
  const L = { ...LIGHT.room, at: [0, 1, -.8], lamp: [-2.47, 1.25, -1.2], lampC: [.75, .42, .16] }; let c;
  if (title) c = cam([.35 + .12 * sin(u.real * .02), 1.95, 5.6], [-.1, 1.62, -1], 33, { ap: .007 });
  else if (f < 12) c = cam([.35, 1.95, 5.6], [-.1, 1.62, -1], 33, { ap: .007 });
  else if (f < 100) c = cam(ease([-.35, 1.75, 2.5], [.15, 1.55, 1.75], f / 100), [-1.35, .95, -1.02], 32, { ap: .011 });
  else if (f < 148) c = cam([-1.9, 1.85, 2.9], [.85, 1.0, -1.3], 36, { ap: .008 });
  else if (f < 172) c = cam([.35, 1.25, .9], [1.75, 1.3, -1.15], 34, { ap: .012, focus: 2.4 });
  else c = cam(ease([.9, 1.9, 3.9], [.35, 1.85, 3.1], (f - 172) / 92), [-.3, 1.2, -1.2], 34, { ap: .009 });
  return { cam: c, light: L, sky: null, exp: 1.0, ao: .6, flyD: title ? .82 : .8 };
}

// ---------------------------------------------------------------- the marching order
function bearers(P, W, x, z = 0) { [[.82, .43], [.82, -.43], [-.82, .43], [-.82, -.43]].forEach(([a, b], i) => person(P, W, x + a, z + b, { s: 60 + i, coat: 0x23262E, solemn: 1, job: 'carry', tall: 1, fat: 1, hat: 'none', st: stare(W, W.bedX + a, 0), hp: .02 })); }
function band(P, W, x) {
  person(P, W, x + 8.4, 0, { s: 90, hat: 'top', coat: 0x1D1A24, sash: 0xD63A4A, job: W.joy > .5 ? 'umb' : 'swing', umbc: 0xD63A4A, solemn: 1, skin: 0x6E3F2B, tall: 1.1 });
  [['trumpet', 'play', 6.9, .8], ['clar', 'play', 7.0, -.75], ['bone', 'bone', 5.7, .85], ['snare', 'play', 5.8, -.8], ['tuba', 'tuba', 4.3, .8], ['cymbal', 'cymbal', 4.5, -.85], ['drum', 'drum', 3.0, .7]].forEach(([i, j, a, b], n) => person(P, W, x + a, b, { s: 70 + n * 3, hat: 'cap', hatc: 0x7B1E2B, coat: 0x7B1E2B, trous: 0x241A2A, solemn: 1, job: j, inst: i, hp: .05 }));
}
const HATS = ['bowler', 'none', 'top', 'bun', 'mob', 'cap', 'none', 'bowler'];
function folk(P, W, x, z, s, o = {}) { const J = W.joy > .5, h = hash(s * 1.7); person(P, W, x, z, { s, hat: J && h > .72 ? 'party' : HATS[Math.floor(hash(s + 6) * 8)], hatc: J ? C.gay[Math.floor(hash(s + 9) * 8)] : 0x1B1A20, job: J ? (h < .3 ? 'umb' : h < .55 ? 'cheer' : 'swing') : (h < .3 ? 'weep' : 'swing'), umbc: C.gay[Math.floor(hash(s + 8) * 8)], gown: hash(s + 12) > .72 ? (J ? C.gay : C.coat)[Math.floor(hash(s + 3) * 8)] : 0, lag: J ? (hash(s) - .5) * .3 : 0, ...o }); }

// ---------------------------------------------------------------- B: the slow march
function dirge(P, W, u, f) {
  const X = W.S * W.beat, bx = X, by = 1.93; W.bedX = X; const li = { ...LIGHT.dirge }, late = f >= 280;
  const bob = -.025 * cos(W.beat * TAU), tx = .03 * sin(W.beat * Math.PI);
  bed(P, W, bx, by + bob, 0, { short: 1, tx }); const peek = f > 128 && f < 184; dean(P, W, bx, by + bob, 0, { ...deanPose(W, u, peek ? { openL: f > 140 && f < 172 ? .55 : 0, look: f < 156 ? [bx + 6, by + 2, 5] : [bx - 5, by + 1, 4], tongue: f > 140 && f < 172 ? 0 : 1, grin: f > 160 && f < 172 ? .9 : -.2, twitch: f > 128 && f < 138 ? (f % 2 ? .7 : -.7) : 0, brow: f > 140 && f < 172 ? .5 : 0 } : {}), tx }); u.nose = [bx - .5, by + .75, 0];
  bearers(P, W, X); if (u.stareT < 10 || W.f < 0) band(P, W, X);
  person(P, W, X - 2.4, .35, { s: 5, hat: 'veil', gown: 0x1C1A24, job: 'weep', skin: 0xF0BFA0 }); person(P, W, X - 2.6, -.6, { s: 7, skin: 0xE8A98A, hat: 'mob', coat: 0x4A5A8C, gown: 0x4A5A8C, job: 'weep', fat: 1.2 });
  person(P, W, X - 3.7, .55, { s: 8, hat: 'top', coat: 0x2E3440, solemn: 1, brow: 0xD8D2C8 }); person(P, W, X - 3.9, -.55, { s: 47, hat: 'mitre', gown: 0x6B2A5B, skin: 0xD98B66, job: 'pray' });
  for (let i = 0; i < 3; i++) person(P, W, X - 5.1 - i * .75, i & 1 ? -.7 : .6, { s: 13 + i, hat: 'wimple', gown: 0x1F1D26, hatc: 0x1F1D26, job: 'pray', tall: .8 + .14 * i });
  for (let i = 0; i < 3; i++) goose(P, W, X - 7.2 - i * .75, .9 - .5 * (i & 1), i + 2);
  for (let i = 0; i < 9; i++) folk(P, W, X - 7.6 - i * 1.02, i & 1 ? -.75 : .35 + .3 * hash(i), 110 + i);
  snail(P, W, X - 5.9, 1.55, 3); if (late) for (let i = 0; i < 8; i++) folk(P, W, X - 17 - i * .95, i & 1 ? -.8 : .7, 140 + i);
  // the street, still asleep
  const c0 = Math.floor((X - 16) / 2.15), hw = 0; for (let i = c0; i < c0 + 15; i++) { if (hash(i * 3.3) < .1) continue; house(P, W, i * 2.15, -5.2 - .35 * hash(i + 4), i, { y: .03, wake: hw, asleep: 1, side: 1, lit: hash(i + 2) > .45, k: 1.35 }); }
  const cw = ss(336, 352, f); if (f >= 260) cathedral(P, { ...W, beat: 0 }, W.S * 33 - 15.5, -12, { wake: Math.max(cw * .999, .0001), k: 2.9, yaw: -.95, y: mix(-.4, 1.35, cw) });
  // rain
  for (let i = 0; i < 330; i++) { const y = 7 * frac(hash(i) - f * .085 * (1 + .4 * hash(i + 7))), x = X - 17 + 30 * hash(i + 90), z = -4.4 + 6.6 * hash(i + 190); for (let j = 0; j < 5; j++) Clay.pellet(x - j * .012, y + j * .042, z, .021 - j * .0034, 0x9DB9E0); }
  const g = { wet: 1, grass: GRASS.dirge, boil: 0 }, sky = { ...SKY.dirge, t: u.real * .004, sc: 1.55 };
  if (u.stareT > 9) return { ...closeUp(P, W, u, bx, by, 0, li, sky, g), exp: 1.0, ao: .5 };
  let c; if (f < 80) c = shift(cam(ease([10.4, 1.9, 6.8], [8.6, 2.2, 6.4], f / 80), [2.2, 1.45, -.4], 31, { ap: .010 }), X);
  else if (f < 120) c = shift(cam([5.6, .42, 3.5], [3.2, .55, 0], 34, { ap: .013 }), X);
  else if (f < 200) c = shift(cam(ease([1.0, by + 1.35, 1.7], [.62, by + 1.2, 1.35], (f - 120) / 80), [-.85, by + .5, 0], 32, { ap: .012, maxc: .024 }), X);
  else if (f < 280) { const t = (f - 200) / 80; c = shift(cam([mix(1, -8.5, t), 1.75, 8.6], [mix(-.2, -7.8, t), 1.35, -.3], 30, { ap: .010 }), X); }
  else if (f < 330) c = shift(cam(ease([7.5, 5.4, 6.0], [6.4, 5.0, 5.0], (f - 280) / 50), [-6, .9, -2.4], 33, { ap: .008, focus: 9 }), X);
  else { const Xc = W.S * 33; c = cam([Xc - 9.5, 4.6, 5.2], [Xc - 14.6, 4.6 + 1.1 * cw, -11], 42, { ap: .008 }); }
  return { cam: c, light: { ...li, at: V.add([X, 0, 0], f >= 330 ? [W.S * 33 - X - 13, 2, -8] : f >= 280 ? [-3, 1, -1] : [c.tgt[0] - X, 1, 0]), half: f >= 80 && f < 200 ? 5 : f >= 330 ? 13 : 11 }, sky, ground: g, exp: 1.02, sat: .98 };
}

// ---------------------------------------------------------------- C: cut the body loose
function triumph(P, W, u, f) {
  const X = 400 + W.S * W.beat, b = W.beat, by = 1.98 + .09 * Math.abs(sin(b * Math.PI)); W.joy = 1; W.bedX = X; const li = { ...LIGHT.joy }, day = W.day;
  const tz = .05 * sin(b * Math.PI), tx = .06 * sin(b * Math.PI + .8), grin = f > 168 && f < 216; let toe = f > 160 && f < 212 && !(f > 190 && f < 200) ? .35 * sin(b * TAU) : 0;
  bed(P, W, X, by, 0, { short: 1, tx, tz, toe }); dean(P, W, X, by, 0, { ...deanPose(W, u, grin ? { grin: .9, tongue: 0, openR: f > 190 && f < 202 ? .6 : 0, look: [X + 2, by, 3], brow: .5 } : {}), tx, tz }); u.nose = [X - .5, by + .75, 0]; bearers(P, W, X); const far = f >= 384;
  if (!(u.stareT > 9)) {
    band(P, W, X); const R = i => hash(i + day * 13.7);
    person(P, W, X - 2.4, .75, { s: 5, hat: 'veil', hatc: 0xF26CA7, gown: 0xF26CA7, job: 'cheer', skin: 0xF0BFA0 }); person(P, W, X - 2.6, -.8, { s: 7, skin: 0xE8A98A, hat: 'mob', gown: 0x4A5A8C, coat: 0x4A5A8C, job: 'umb', fat: 1.2 }); person(P, W, X - 3.6, .1, { s: 47, hat: 'mitre', gown: 0xA23B72, skin: 0xD98B66, job: 'cheer' });
    for (let i = 0; i < 3; i++) person(P, W, X - 4.4 - i * .7, i & 1 ? -.95 : 1.1, { s: 13 + i, hat: 'wimple', gown: 0x1F1D26, hatc: 0x1F1D26, job: i === 1 ? 'umb' : 'cheer', tall: .8 + .14 * i });
    const slots = [[-7.4, .1], [-10.4, .2], [-13.0, .1], [-14.9, .7]], big = [elephant, octopus, piano, egg]; slots.forEach(([dx, dz], i) => big[(i + day) % 4](P, W, X + dx, dz, i + 1)); seaslab(P, W, X - 17.8, 0, 5);
    for (let i = 0; i < 4; i++) goose(P, W, X + 1.8 - i * .95, 1.95 + .3 * (i & 1), i + 1); snail(P, W, X - 12.0, 2.1, 1); snail(P, W, X - 15.2, -1.2, 2);
    for (let i = 0; i < 14; i++) folk(P, W, X - 6 - i * 1.0 + .3 * R(i), i % 2 ? 1.75 + .5 * R(i + 3) : -1.6 - .5 * R(i + 5), 210 + i + day * 40);
    for (let i = 0; i < 7; i++) folk(P, W, X + 6.6 - i * 1.25, -2.1 - .5 * (i & 1), 240 + i + day * 40);
    // the tall ones keep to the back
    lighthouse(P, W, X + 4.4, -4.3, 1); cathedral(P, W, X - 1.8, -6.2, { y: 0, k: 2.3 }); for (let i = 0; i < 4; i++) house(P, W, X + 7.2 + i * 2.2 - (i > 1 ? 21.5 : 0), -4.4 - .5 * (i & 1), 20 + i + day * 5, { y: 0, k: 1.25 }); for (let i = 0; i < 5; i++) tree(P, { ...W }, X - 6.4 - i * 2.4 + (i > 3 ? 18.5 : 0), -3.7 - .7 * (i & 1), 30 + i); 
    for (let i = 0; i < 3; i++) hill(P, W, X + 9 - i * 12, -14 - 2 * (i & 1), i + 1, { k: 3.9 });
    if (far) for (let i = 0; i < 26; i++) { const x = X - 20 - i * 1.7, z = [-.9, .8, -2.2][i % 3]; if (i % 9 === 4) house(P, W, x, -1.2, 60 + i, { y: 0, k: 1.1 }); else if (i % 9 === 8) elephant(P, W, x, .3, i, [0xC9879A, 0x8E8C99, 0x7FA0B5][i % 3]); else folk(P, W, x, z, 300 + i); if (i % 6 === 3) tree(P, W, x, -3.3, i); }
  }
  // the arch
  const ax = 400 + W.S * (318 / 6); if (Math.abs(ax - X) < 34) { const d = DAY[day % 7].arch, follow = ss(352, 366, f), ac = 0xE0CDA6, a2 = 0xC9B083, jump = follow * .5, x = ax + Math.max(0, f - 366) / 6 * W.S;
    P.begin(x, 0, 0, 0, 1, { seed: 4, prints: .3, lump: .02, freq: 2 }); if (follow > 0) legs(P, { ...W, beat: f > 366 ? W.beat : 0 }, { H: .62 * follow, at: [[0, 2.55], [0, -2.55]], c: 0x3A2F3F, r: .2, r2: .16, b: 2.6, S: f > 366 ? W.S : 0 }); P.push().move(0, jump, 0).box(0, 3.45, 0, .8, 3.5, 3.3, .06, ac, .03).cut().box(0, 1.2, 0, 1.4, 2.5, 1.72, .05, a2, .02); P.cut().push().move(0, 3.4, 0).rz(Math.PI / 2).cone(0, 0, 0, 1.75, 1.4, 1.75, .05, a2, .02).pop();
    for (const q of [1, -1]) { P.box(0, .25, q * 2.52, .95, .28, .92, .05, a2, .02).cap(.88, .5, q * 1.98, .88, 3.5, q * 1.98, .13, .11, C.ivory, .02).cap(.88, .5, q * 3.05, .88, 3.5, q * 3.05, .13, .11, C.ivory, .02).pat(5, C.white).box(.82, 2.2, q * 2.52, .04, .9, .3, .03, 0xB5452C, .01); eye(P, W, .82, 3.98, q * 2.52, .27, stare(W, x, 0), .3 + .5 * follow, a2); }
    P.box(0, 3.62, 2.52, .95, .08, .95, .04, a2, .02).box(0, 3.62, -2.52, .95, .08, .95, .04, a2, .02).box(0, 7.0, 0, .98, .12, 3.5, .05, a2, .02).box(0, 5.3, 0, .92, .06, 3.4, .03, a2, .02); P.pop(); P.end();
    letters(P, W, d[0], x + .88, jump + 6.2, 0, Math.PI / 2, .50, 0x8E1F2D, { r: .062 }); letters(P, W, d[1], x + .88, jump + 5.5, 0, Math.PI / 2, .50, 0x8E1F2D, { r: .062 });
    P.begin(x, 7.1 + jump, 0, 0, .9, { seed: 4 }); const tr = .1 * sin(b * TAU); for (const q of [1, -1]) P.push().move(0, .0, q * 1.3).cone(0, .35, 0, .3, .35, .12, .03, C.gold, .05).ball(.02, .92, 0, .17, C.gold, .04).cap(.12, .92, 0, .7, 1.1 + tr, 0, .03, .1, C.gold, .02).ell(-.2, .6, q * .2, .1, .35, .2, C.gold, .04).pop(); P.end(); }
  for (let i = 0; i < 900; i++) { const h = hash(i), y = 7.5 * frac(h - f * .02 * (1 + hash(i + 3))), a = f * .3 + i; Clay.pellet(X - 14 + 26 * hash(i + 40) + .15 * sin(a), y, -7 + 12.5 * hash(i + 80) + .15 * cos(a), .022 + .02 * hash(i + 8), C.gay[i & 7]); }
  const g = { wet: 0, grass: GRASS.joy, boil: 0 }, sky = { ...[SKY.joy, SKY.joy1, SKY.joy2][day % 3], t: u.real * .009, sc: 1.55 }; if (u.stareT > 9) return { ...closeUp(P, W, u, X, by, 0, li, sky, g), exp: .70, ao: .5 };
  let c; if (f < 96) c = shift(cam(ease([12.5, 1.5, 6.6], [9.6, 2.6, 6.6], f / 96), [1.6, 2.2, -1.4], 36, { ap: .009, focus: 11 }), X);
  else if (f < 144) c = shift(cam([-3.6, .75, 5.4], [-8.2, 1.8, -.4], 42, { ap: .010 }), X);
  else if (f < 216) c = shift(cam(f < 180 ? [1.0, by + 1.2, 1.6] : [2.6, by + .75, .9], [f < 180 ? -.85 : .3, by + .45, 0], f < 180 ? 32 : 36, { ap: .012, focus: f < 180 ? undefined : 2.0 }), X);
  else if (f < 288) { const t = ss(0, 50, f - 216); c = shift(cam([mix(-9.4, -17.0, t), 1.7, 7.2], [mix(-10, -17.2, t), 1.45, -.6], 34, { ap: .010 }), X); }
  else if (f < 384) { const t = (f - 288) / 96, q = t * t * (3 - 2 * t); c = cam([ax + mix(8.4, 9.6, q), mix(1.3, 2.6, q), mix(4.6, 6.4, q)], [ax - .3, mix(3.9, 3.3, q), 0], 48, { ap: .007 }); }
  else { const t = (f - 384) / 96, q = t * t * (3 - 2 * t); c = shift(cam([mix(9, 13, q), mix(3.4, 10.5, q), mix(6.5, 9.5, q)], [mix(-2, -9, q), mix(1.6, .2, q), mix(-1.6, -3, q)], 40, { ap: .006, focus: mix(10, 18, q) }), X); }
  return { cam: c, light: { ...li, at: [c.tgt[0], 1.5, c.tgt[2] - .5], half: f >= 144 && f < 216 ? 4.5 : f >= 384 ? mix(11, 19, (f - 384) / 96) : 11 }, sky, ground: g, exp: .92, pelShadow: 0, sat: 1.12 };
}

// ---------------------------------------------------------------- D: all the way round
const ringQ = a => Q.ax(0, 0, 1, a);
function world(P, W, cx, cy, cz, R, o) { // the globe with the parade round its edge
  const wake = o.wake, st = clamp(W.stareT / 3) * (wake > .5 ? 1 : 0), H = R * .42 * wake; P.root = null;
  P.begin(cx, cy, cz, o.yaw ?? .5, R, { seed: 1, prints: .30, lump: .012, freq: 3, gloss: .5 }); if (wake > 0) { P.move(0, -.80 - .80 * wake, 0); legs(P, { ...W, S: W.S * o.stride }, { H: .80 * wake + .1, w: .34, c: 0x3C5A2A, r: .15, r2: .11, b: 1.35 }); } P.end();
  P.begin(cx, cy, cz, o.yaw ?? .5, R, { seed: 1, prints: .6, lump: .012, freq: 3, gloss: .5 }); P.push().ry(o.spin || 0).pat(6).ell(0, 0, 0, 1, 1, 1, 0x123E66, .02).pop();
  if (wake > 0) { P.push(); face(P, W, st, -1.0 * (1 - wake) , 0, .7); for (const q of [1, -1]) eye(P, W, .93, .16, q * .24, .15, st, .75 * wake, 0x4C6A2E, .5); P.cut().ell(.985, -.17, 0, .08, .02 + .05 * st + .02 * Math.abs(sin(W.beat * Math.PI)), .11, 0x3A1218, .02); P.pop(); } P.end();
}
function planet(P, W, u, f) {
  W.joy = 1; const R = 6, b = W.beat, wake = ss(136, 152, f), n = 40, k = .62, cy = 0; const li = { ...LIGHT.space };
  const legsH = R * .7 * wake, turn = b * W.S * k / R; world(P, W, 0, 0, 0, R, { wake, yaw: -.95, stride: .6, spin: -turn * .5 });
  const WW = { ...W, bedX: 0, S: W.S }; const slot = (i, fn) => { const a = Math.PI / 2 + 1.0 - turn + i * TAU / n, r = R * 1.0, q = ringQ(a - Math.PI / 2); P.root = { p: [cos(a) * r, sin(a) * r + cy, 0], q, s: k }; fn(WW); P.root = null; };
  slot(0, w => { const by = 1.98 + .09 * Math.abs(sin(b * Math.PI)); bed(P, w, 0, by, 0, { short: 1 }); dean(P, w, 0, by, 0, deanPose(w, { ...u, stareT: u.stareT }, {})); bearers(P, w, 0); });
  const big = { 4: w => elephant(P, w, 0, 0, 1), 6: w => cathedral(P, w, 0, 0, { y: 0, k: 1.7 }), 8: w => octopus(P, w, 0, 0, 2), 10: w => lighthouse(P, w, 0, 0, 1), 12: w => piano(P, w, 0, 0, 1), 14: w => seaslab(P, w, 0, 0, 1), 16: w => house(P, w, 0, 0, 22, { y: 0 }), 18: w => tree(P, w, 0, 0, 3), 20: w => hill(P, w, 0, 0, 1, { k: 1.8 }), 22: w => elephant(P, w, 0, 0, 1, 0xC9879A), 24: w => house(P, w, 0, 0, 27, { y: 0 }), 26: w => egg(P, w, 0, 0, 1), 28: w => tree(P, w, 0, 0, 5), 30: w => cathedral(P, w, 0, 0, { y: 0, k: 1.2 }), 32: w => snail(P, w, 0, 0, 1) };
  for (let i = 2; i < 39; i++) { if (f < 40 && i > 14 && i < 26) continue; slot(i, big[i] || (w => i > 34 ? person(P, w, 0, 0, { s: 70 + i, hat: 'cap', hatc: 0x7B1E2B, coat: 0x7B1E2B, solemn: 1, job: ['tuba', 'bone', 'play', 'drum'][i % 4], inst: ['tuba', 'bone', 'trumpet', 'drum'][i % 4] }) : folk(P, w, 0, 0, 400 + i))); }
  stars(420, u.real); const t = clamp(f / 128), q = t * t * (3 - 2 * t), a0 = Math.PI / 2 + 1.0 - turn, r0 = [cos(a0), sin(a0), 0], g0 = [sin(a0), -cos(a0), 0];
  const p0 = V.add(V.mad(V.mul(r0, 8.3), g0, 2.4), [0, 0, 6]), t0 = V.mul(r0, 7.1), up = V.norm(V.lerp(r0, [0, 1, 0], ss(.1, .85, t))); const c = cam(V.lerp(p0, [3.2, 2.0, 33], q), V.lerp(t0, [0, .5 - legsH * .5, 0], Math.sqrt(q)), 36, { up, ap: .006, focus: mix(V.len(V.sub(p0, t0)), 27, q) });
  return { cam: c, light: { ...li, at: V.lerp(t0, [0, 0, 0], q), half: mix(5, 11, q) }, sky: { ...SKY.space, t: u.real * .008, sc: 1.25 }, exp: 1.12, ao: mix(.6, 1.2, q), sat: 1.1 };
}
function stars(n, r) { for (let i = 0; i < n; i++) { const a = hash(i) * TAU, y = hash(i + 50) * 2 - 1, d = 60 + 60 * hash(i + 9), c = Math.sqrt(1 - y * y), tw = .6 + .4 * sin(r * .4 + i); Clay.pellet(cos(a) * c * d, y * d, sin(a) * c * d, (.10 + .30 * hash(i + 3) ** 4) * d / 60, [0xFFE7A8, 0xFFFFFF, 0xBFD8FF, 0xFFC27A][i & 3], .5 * tw); } }

// ---------------------------------------------------------------- E: the neighbours
function orb(P, W, x, y, z, R, o) {
  const st = clamp((W.stareT - .15 * Math.abs(x)) / 3), b = W.beat + (o.lag || 0), bob = .06 * R * Math.abs(sin(b * Math.PI)); P.begin(x, y, z, o.yaw || 0, R, { seed: W.boil * .2 + o.s, prints: .7, lump: .014, freq: 3, gloss: .5 });
  legs(P, { ...W, beat: b, S: W.S * 1.8 / R }, { H: .85, w: .34, c: o.leg || 0x3A3040, r: .13, r2: .10, b: 1.5, lift: .22, bc: o.boot }); P.end();
  P.begin(x, y + bob, z, o.yaw || 0, R, { seed: W.boil * .2 + o.s, prints: .7, lump: .014, freq: 3, gloss: .5 }); P.push().move(0, 1.55, 0).rx(.07 * sin(b * Math.PI)); if (o.body) o.body(P, b); else { if (o.pat) P.pat(o.pat, o.c2); P.ell(0, 0, 0, 1, 1, 1, o.c, .03); }
  P.push(); face(P, W, st, -.72, .04 * sin(b * TAU), 1.4); const e = o.eye || .16, ex = o.ex || .9; for (const q of [1, -1]) { eye(P, W, ex, .2, q * .27, e, st, .72, o.lid || V.lid(o.c)); P.cap(ex + .10, .47, q * .10, ex + .03, .41, q * .42, .035, .025, o.lid || V.lid(o.c), .02); } if (o.nose !== 0) P.ball(ex + .12, .02, 0, .1, o.lid || V.lid(o.c), .04); P.cut().ell(ex + .06, -.22, 0, .1, .03 + .06 * Math.max(st, .5 * Math.abs(sin(b * Math.PI))), .17, 0x3A1218, .02); if (o.hat) o.hat(P, b); P.pop(); if (o.extra) o.extra(P, b); P.pop(); return P.end();
}
function heavens(P, W, u, f) {
  W.joy = 1; W.bedX = 0; const b = W.beat, li = { ...LIGHT.space, half: 15, at: [0, 3, -2] }, tw = t => .5 + .5 * sin(t);
  const topper = c => (P) => P.cone(-.05, .98, 0, .62, .035, .62, .03, c, .02).cone(-.05, 1.34, 0, .36, .35, .40, .03, c, .02).cone(-.05, 1.1, 0, .375, .07, .38, .02, 0xD63A4A, .01);
  const list = [
    [0, 0, 2.3, { s: 1, c: 0x3F6B3A, pat: 6, leg: 0x3C5A2A, lid: 0x4C6A2E, extra: P => { for (let i = 0; i < 26; i++) { const a = -b * .06 + i * TAU / 26; P.cap(cos(a) * 1.02, sin(a) * 1.02, 0, cos(a) * (1.07 + .05 * hash(i)), sin(a) * (1.07 + .05 * hash(i)), 0, .028, .022, C.gay[i & 7], .01); } } }],
    [6.0, -.6, 1.35, { s: 2, c: 0xE4DDC9, leg: 0x8A8474, hat: topper(0x17161B), body: P => { P.ell(0, 0, 0, 1, 1, 1, 0xE4DDC9, .03); [[.45, .5, .85, .24], [-.35, -.1, 1.0, .30], [.1, -.62, .85, .20], [-.75, .5, .55, .22], [-.25, .55, .85, .13], [.55, -.35, .85, .12], [-.8, -.45, .5, .16]].forEach(([x, y, z, r]) => P.cut().ball(x, y, z, r, 0xBBB29C, .07)); } }],
    [9.5, -2.6, .85, { y: 7.2, s: 8, c: 0xBFE3F2, leg: 0x5B8FB0, boot: 0x2E5E8C, lag: .5, lid: 0x8FC3DA }],
    [-7.1, -1.2, 2.7, { s: 3, c: 0xE0A968, pat: 8, c2: 0xB5653A, leg: 0x7A4326, prints: .3 }],
    [-13.2, .3, 1.9, { s: 4, c: 0xE8C987, pat: 8, c2: 0xD0A25E, leg: 0x8A6A3A, extra: P => { P.push().move(0, .1, 0).rz(.12).rx(.28); for (const [r, w, c] of [[1.45, .13, 0xD9566A], [1.75, .10, 0xF0D9A8], [2.0, .07, 0x8A5A9C]]) P.tor(0, 0, 0, r, w * .6, c, .01); P.pop(); } }],
    [11.2, .2, 1.05, { s: 5, c: 0xC2492F, pat: 9, c2: 0xD9774A, leg: 0x6B2418, hat: P => P.cone(0, 1.25, 0, .42, .42, .02, .03, 0xF3B02A, .02).ball(0, 1.7, 0, .12, C.white, .02) }],
    [15.2, .4, 1.4, { s: 6, lid: 0xC9D8DE, c: 0xEDE9DF, leg: 0x2E5E8C, boot: 0x2E5E8C, ex: .92, body: P => { P.pat(3, 0x2E6FA8).ell(0, 0, 0, 1, .9, 1, 0xF2EEE4, .05).cone(0, .84, 0, .5, .07, .42, .04, 0x2E6FA8, .02).ball(0, 1.0, 0, .13, 0x2E6FA8, .03).cap(-.85, .45, 0, -1.4, .4, 0, .08, .08, 0x2E6FA8, .05).cap(-1.4, .4, 0, -1.25, -.2, 0, .08, .08, 0x2E6FA8, .05).cap(-1.25, -.2, 0, -.85, -.35, 0, .08, .08, 0x2E6FA8, .05).cap(.55, -.35, .7, 1.05, .35, 1.0, .19, .09, 0xF2EEE4, .08); } }]];
  const drift = f * .035; for (const [x, z, R, o] of list) orb(P, W, x, o.y || 0, z * 2, R, o);
  // the Sun brings up the rear, being the widow
  P.begin(-22 + drift, 5.6, -13, 0, 5.2, { seed: 9, prints: .6, lump: .02, freq: 3 }); P.pat(7).ell(0, 0, 0, 1, 1, 1, 0xF5A623, .03); for (let i = 0; i < 14; i++) { const a = i * TAU / 14 + b * .1; P.pat(7).cap(cos(a) * 1.05, sin(a) * 1.05, 0, cos(a) * (1.42 + .14 * sin(b * Math.PI + i * 3)), sin(a) * (1.42 + .14 * sin(b * Math.PI + i * 3)), 0, .16, .03, 0xE8641F, .05); } P.end();
  P.begin(-22 + drift, 5.6, -13, -.6, 5.2, { seed: 9 }); face(P, W, clamp(W.stareT / 4)); for (const q of [1, -1]) eye(P, W, .98, .18, q * .3, .17, clamp(W.stareT / 4), .6, 0xD9822B); P.cap(1.02, -.3, -.2, 1.06, -.36, 0, .04, .05, 0x7A2A10, .03).cap(1.06, -.36, 0, 1.02, -.3, .2, .05, .04, 0x7A2A10, .03); P.end();
  P.begin(-22 + drift, 0, -13, 0, 5.2, { seed: 9 }); P.end();
  stars(700, u.real); for (let i = 0; i < 420; i++) { const t = frac(hash(i) + b * .03), a = i * 2.4, w = .55 + t * 1.5, r = Math.sqrt(hash(i + 31)); Clay.pellet(8.7 - 17 * t, 8.5 + 1.2 * t + sin(a) * r * w, -5.2 + cos(a) * r * w, .16 * (1 - t) + .035, t < .25 ? 0xFFF1C4 : i % 3 ? 0x9CC8FF : 0xE9B8E0, .55 * (1 - t) + .1); }
  for (let i = 0; i < 1500; i++) { const x = -30 + 52 * frac(hash(i + 600) - b * W.S * 1.8 / 52), q = hash(i + 700) + hash(i + 800) + hash(i + 900) - 1.5; Clay.pellet(x, -.12 - .5 * hash(i + 20) + .35 * sin(x * .25), -1.2 + q * 5.5, .03 + .10 * hash(i + 11) ** 4, [0xFFE7A8, 0xFFFFFF, 0xBFD8FF, 0xE9A8D0][i & 3], .35); }
  const t = clamp(f / 192), q = t * t * (3 - 2 * t); let c; if (f < 72) c = cam([mix(13, 10.5, f / 72), 1.2, 17], [mix(4.0, 1.5, f / 72), 3.0, -1], 38, { ap: .007 }); else c = cam([mix(6, 3.6, q), mix(3.4, 7.5, q), mix(20, 30.5, q)], [mix(-2, 1.1, q), mix(3.4, 4.4, q), -3], 40, { ap: .006, focus: mix(20, 28, q) });
  return { cam: c, light: li, sky: { ...SKY.space, t: u.real * .010, sc: 1.25 }, exp: 1.15, ao: 1.3, sat: 1.12 };
}

// ---------------------------------------------------------------- G: it was in the tea all along
function tea(P, W, u, f) {
  const R = 10, k = 118; W.joy = 1; W.bedX = 0; const sh = ss(48, 150, f), sp = f * .011, li = V => V;
  const deep = V.lerp([4, 7, 34], [120, 58, 20], sh).map(Math.round), liquid = deep[0] << 16 | deep[1] << 8 | deep[2];
  P.begin(0, 0, 0, 0, k, { lump: 0, prints: .9 * (1 - .4 * sh), gloss: .12 + .6 * sh }); P.cone(0, -.004, 0, .0862, .0035, .0862, .001, liquid, .0001); P.end();
  // cream, or stars
  const cream = [0xF6E7C8, 0xEFD6AC, 0xFBF3E0], star = [0xFFE9B0, 0xFFC46B, 0x9FC4FF, 0xF58BB0, 0xFFFFFF, 0x7FA8FF]; const arms = 3, stir = f > 168 ? (f - 168) * .05 : 0;
  for (let i = 0; i < 7600; i++) { const h = hash(i), h2 = hash(i + 7001), h3 = hash(i + 14001), r = .04 + 9.4 * Math.pow(h, .72), core = Math.exp(-r * .55), a = (i % arms) * TAU / arms + 3.1 * Math.log(r + .6) - sp * (1 + 2.4 / (r + 1)) * 6 + (h2 - .5) * (1.9 * (.42 + core * 2.4)) - stir * 3 / (1 + r * .2), sq = 1 - .8 * sh, y = (h3 - .5) * (.35 + 1.7 * core) * sq + .05;
    const c = Clay.lin(star[(r < 3 ? i % 2 : i % 6)]), d = Clay.lin(cream[i % 3]), o = Clay.np * 8, A = Clay.pel; Clay.pellet(cos(a) * r, y, sin(a) * r, (.022 + .06 * hash(i + 99) ** 3 + .04 * core) * (1 + 1.3 * sh), 0xffffff, sh > .7 ? 0 : .42 * (1 - sh)); A[o + 4] = mix(c[0], d[0], sh); A[o + 5] = mix(c[1], d[1], sh); A[o + 6] = mix(c[2], d[2], sh); }
  if (sh > .02) { // cup, tray and the person holding them, at the same scale as the galaxy
    P.root = { p: [0, 0, 0], q: [0, 0, 0, 1], s: k }; const hb = f > 150 ? .004 * sin(f * .8) : 0;
    P.begin(0, 0, 0, 0, 1, { gloss: .9, lump: .0006, freq: 40, prints: 1.4 }); P.cone(0, -.055, 0, .058, .062, .093, .012, C.white, .004).cut().cone(0, .006, 0, .083, .010, .0875, .001, C.white, .002).tor(0, .006, 0, .091, .0046, C.gold, .002).tor(0, -.115, 0, .11, .02, C.white, .03).push().move(0, -.045, .115).rz(Math.PI / 2).tor(0, 0, 0, .036, .011, C.white, .01).pop(); P.end();
    P.begin(0, -.135, 0, 0, 1, { lump: .002, prints: 1 }); P.box(0, 0, 0, .19, .012, .27, .012, 0x8C5A3A, .01).box(.18, .014, 0, .012, .012, .27, .01, 0x9E6A46, .01).box(-.18, .014, 0, .012, .012, .27, .01, 0x9E6A46, .01).cap(.11, .02, -.2, .11, .02, -.12, .012, .012, 0xE9DFC6, .01); P.end();
    const sa = f * .42, sx = f < 150 ? 1.6 : cos(sa) * .045, sz = f < 150 ? 0 : sin(sa) * .045, lift = f < 150 ? 1 : 0; if (f > 140) { P.begin(0, 0, 0, 0, 1, { gloss: 1, lump: 0, prints: 1.4 }); P.cap(sx, .005 + lift * .1, sz, sx * .4 + .02, .13 + lift * .1, sz * .4 - .12, .006, .009, 0x8E9298, .01).ell(sx, .002 + lift * .1, sz, .022, .008, .016, 0x8E9298, .01); P.end(); }
    person(P, { ...W, beat: f / 8, S: .0, joy: 0 }, -.44, 0, { s: 7, skin: 0xE8A98A, hat: 'mob', coat: 0x4A5A8C, gown: 0x4A5A8C, sash: C.white, job: 'tray', tray: false, fat: 1.2, tall: 1.02, y: -.135 - .91, still: 1, hp: -.5, st: u.stareT > 0 ? 1 : 0, open: .7 });
    P.begin(0, -1.06, 0, 0, 1, { prints: .4, lump: .01, freq: 2 }); P.pat(11).box(1.5, 0, 0, 5, .05, 5, .02, 0x9A6238, .01); P.end(); P.begin(-1.5, 1.2, 0, 0, 1, { prints: .85, lump: .01, freq: 2 }); P.push().rx(Math.PI / 2).pat(3, 0x54856F).box(0, 0, 0, .1, 5, 2.4, .02, 0x3F6F5E, .01).pop().box(.1, -2.05, 0, .06, .17, 5, .02, 0xE6D8BC, .01); P.end();
    P.begin(-1.38, 1.15, -1.25, 0, 1, { prints: .8 }); P.box(0, 0, 0, .03, .42, .34, .03, C.gold, .02).box(.02, 0, 0, .025, .34, .26, .01, 0x2E86AB, .005).ell(.05, -.06, 0, .02, .13, .10, 0xF0BFA0, .02).ell(.05, .1, .05, .02, .07, .05, 0x4E7A3A, .02); P.end(); P.root = null; }
  const z = f < 60 ? mix(0, .10, f / 60) : mix(.10, 1, ss(60, 200, f)), hgt = 7.4 * Math.pow(18.6, z), tilt = mix(1.02, .12, ss(0, 96, f)) + .92 * ss(130, 218, f), yaw = f * .004;
  const c = cam([sin(tilt) * hgt, cos(tilt) * hgt, .001], [mix(0, -26, ss(120, 215, f)), mix(0, 6, ss(120, 215, f)), 0], 44, { up: [-1, 0, 0], ap: mix(.008, .012, sh), focus: hgt, near: .5, far: 900 });
  const A = LIGHT.space, B = LIGHT.room, li2 = { dir: V.lerp([-.4, .8, .5], [.5, .75, .5], sh), key: V.lerp([.9, 1.0, 1.7], [3.4, 2.8, 2.1], sh), fill: V.lerp([.3, .3, .7], [.5, .46, .44], sh), bounce: V.lerp([.2, .15, .3], [.35, .22, .14], sh), rimDir: [-.6, .4, -.6], rim: V.lerp([.3, .5, 1.2], [.3, .3, .35], sh), size: mix(.5, 6, z), half: mix(11, 110, z), at: [-10 * z, 0, 0], sky: 1 };
  return { cam: c, light: li2, sky: null, exp: 1.05, ao: mix(1, 9, z), sat: 1.1, flyD: .8 };
}
