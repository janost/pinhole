/* The cast. Every builder draws one figure with the Pen: +x is the way it walks, y is up.
   W carries what a figure needs to know about the moment (see World in story.js). */
'use strict';
const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos, clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, frac = x => x - Math.floor(x);
const hash = n => frac(Math.sin(n * 127.1 + 311.7) * 43758.5453);
const land = (x, z) => { const s = (a, b, v) => ss(a, b, v), k = .04 * s(2.75, 2.9, Math.abs(z)), b = s(7, 26, -z), f = s(4, 14, z);
  return k + b * (2.6 + 1.9 * sin(x * .13 + z * .07) + 1.2 * sin(x * .29 - z * .11 + 2) + .6 * sin(x * .53 + z * .31)) - f * 1.2 + .05 * sin(x * 1.1) * sin(z * 1.3) * s(2.8, 4, Math.abs(z)); };

const C = { skin: [0xE8A98A, 0xD98B66, 0x9A5B3C, 0x6E3F2B, 0xF0BFA0, 0xC97B5A, 0x8FB08A, 0xE59AA0], coat: [0x2E3440, 0x5B2333, 0x274C43, 0x3B3560, 0x7A3E1D, 0x1F4E6B, 0x8C2F2B, 0x40444A],
  gay: [0xE4572E, 0xF3A712, 0x2E86AB, 0xA23B72, 0x3FA34D, 0xF26CA7, 0x6A4C93, 0x17BEBB], boot: 0x1B1613, gold: 0xDE9E1F, ivory: 0xEFE3C8, dark: 0x241A1C, white: 0xE2DBCD };
const gone = [0, 0, 0];

// Where a planted-then-lifted foot is, relative to a body moving S per beat
function foot(ph, S, lift) {
  ph = frac(ph); if (ph < .5) return [S * (.5 - 2 * ph), 0, 0];
  const u = ph * 2 - 1, e = u * u * (3 - 2 * u); return [S * (e - .5), sin(Math.PI * u) * lift, u < .4 ? -.55 * sin(u / .4 * Math.PI) : .38 * sin((u - .4) / .6 * Math.PI)];
}
function boot(P, x, y, z, a, s, c) { P.push().move(x, y, z).rz(a).scale(s).ell(.06, .06, 0, .15, .07, .08, c, .03).cap(-.02, .07, 0, -.02, .19, 0, .07, .065, c, .05).pop(); }
function limb(P, a, b, L, bend, r1, r2, c, k = .04) {
  const d = V.sub(b, a), l = V.len(d), h = Math.sqrt(Math.max(0, L * L - l * l)) / 2, m = V.mad(V.mul(V.add(a, b), .5), V.norm(bend), h);
  P.cap(...a, ...m, r1, (r1 + r2) / 2, c, k).cap(...m, ...b, (r1 + r2) / 2, r2, c, k); return m;
}
// n boots under anything: people, pianos, cathedrals
function legs(P, W, o) {
  const s = o.b || 1, ph = W.beat / 2 + (o.ph || 0);
  (o.at || [[0, o.w || .12], [0, -(o.w || .12)]]).forEach(([x, z], i) => {
    const f = foot(ph + (o.gait ? o.gait[i] : i * .5), o.S ?? W.S, (o.lift || .16) * s); const up = o.up || 0;
    limb(P, [x, o.H, z], [x + f[0] * (1 - up), f[1] + .17 * s, z], (o.H - .1 * s) * 1.06, [1, .1, 0], o.r || .08, (o.r2 || .06), o.c, .05);
    boot(P, x + f[0] * (1 - up), f[1], z, f[2], s, o.bc || C.boot);
  });
}
// Turn the pen toward the fly as the stare takes hold; returns nothing, mutates pen
function face(P, W, st, yaw = 0, pitch = 0, max = 1.7) {
  if (st > 0) { const l = P.local(W.fly); let y = Math.atan2(-l[2], l[0]); y = clamp(y, -max, max); const p = clamp(Math.atan2(l[1], Math.hypot(l[0], l[2])), -.9, 1); yaw = mix(yaw, y, st); pitch = mix(pitch, p, st); }
  P.ry(yaw).rz(pitch);
}
function eye(P, W, x, y, z, r, st, open, lid, pup = .5, dir = [1, 0, 0]) {
  const w = P.at(x, y, z), fwd = Q.rot(P.q, dir), to = V.norm(V.sub(W.fly, w)), l = V.norm(V.lerp(fwd, to, clamp(Math.max(st, W.sneak * .7) * 1.3)));
  P.eye(x, y, z, r, l, mix(open, 1, st), lid, mix(pup, pup * .62, st));
}
const stare = (W, x, z) => clamp((W.stareT - .25 * Math.hypot(x - W.bedX, z)) / 3);

/* A townsperson. o: seed s, skin, coat, hat, job (what the hands do), gown, tall, fat */
function person(P, W, x, z, o) {
  const s = o.s || 0, tall = o.tall || (.92 + .2 * hash(s + 1)), y0 = o.y || 0, st = o.st ?? stare(W, x, z), J = W.joy;
  const skin = o.skin ?? C.skin[Math.floor(hash(s + 2) * 8)], coat = o.coat ?? (J > .5 && !o.solemn ? C.gay : C.coat)[Math.floor(hash(s + 3) * 8)];
  const b = W.beat + (o.lag || 0), bob = o.still ? 0 : (J > .5 ? .07 * Math.abs(sin(b * Math.PI)) : -.025 * cos(b * TAU)), sway = o.still ? 0 : sin(b * Math.PI) * mix(.075, .13, J), fat = o.fat || (.9 + .35 * hash(s + 4));
  const S = o.still ? 0 : W.S / tall, WW = { ...W, S, beat: b };
  P.begin(x, y0, z, o.yaw || 0, tall, { seed: W.boil + s * .37 });
  if (o.gown) { const g = o.gown; P.cone(0, .55, 0, .33 * fat, .47, .17, .05, g, .06); const f1 = foot(b / 2, S, .1), f2 = foot(b / 2 + .5, S, .1); boot(P, f1[0] * .7 + .04, f1[1], .13, f1[2], 1, C.boot); boot(P, f2[0] * .7 + .04, f2[1], -.13, f2[2], 1, C.boot); }
  else legs(P, WW, { H: .62 + bob, c: o.trous ?? 0x2A2A33, ph: 0 });
  P.push().move(0, .62 + bob, 0).rx(sway).rz(-.05 + (o.lean || 0));
  const body = o.gown || coat;
  P.cap(.0, .06, 0, .01, .4, 0, .235 * fat, .175, body, .12);
  if (!o.gown) P.cap(0, .05, 0, 0, -.06, 0, .23 * fat, .22 * fat, body, .1);
  if (o.sash) P.pat(0).tor(0, .2, 0, .215 * fat, .035, o.sash, .02);
  // arms
  const L = [.02, .45, .19], R = [.02, .45, -.19], sl = o.sleeve ?? body; let hl, hr, sw = sin(b * Math.PI) * .22;
  switch (o.job) {
    case 'carry': hl = [.02, .98 - bob, .2]; hr = [.02, .98 - bob, -.2]; break;
    case 'play': hl = [.30, .56, .10]; hr = [.30, .56, -.06]; break;
    case 'tuba': hl = [.27, .30, .14]; hr = [.24, .46, -.18]; break;
    case 'bone': hl = [.24, .55, .10]; hr = [.42 + .16 * Math.max(0, sin(b * TAU)), .54, -.05]; break;
    case 'drum': hl = [.26, .34 + .22 * Math.max(0, cos(b * TAU)), .38]; hr = [.26, .34 + .22 * Math.max(0, -cos(b * TAU)), -.38]; break;
    case 'cymbal': { const o2 = .06 + .3 * Math.abs(sin(b * Math.PI)); hl = [.33, .42, o2]; hr = [.33, .42, -o2]; break; }
    case 'tray': hl = [.36, .24, .17]; hr = [.36, .24, -.17]; break;
    case 'weep': hl = [.2, .68, .07]; hr = [-sw, .02, -.27]; break;
    case 'gasp': hl = [.20, .60, .10]; hr = [.20, .60, -.10]; break;
    case 'umb': hl = [.2, .62 + .1 * Math.abs(sin(b * Math.PI)), .22]; hr = [-sw, .05, -.27]; break;
    case 'cheer': hl = [.08, .9 + .08 * sin(b * TAU), .3]; hr = [.08, .9 - .08 * sin(b * TAU), -.3]; break;
    case 'pray': hl = [.25, .42, .03]; hr = [.25, .42, -.03]; break;
    case 'lift': hl = [.34, .5, .12]; hr = [.1, .1, -.24]; break;
    default: hl = [sw, .03, .27]; hr = [-sw, .03, -.27];
  }
  if (o.job === 'cheer' && st > 0) { hl[1] = mix(hl[1], .3, st); hr[1] = mix(hr[1], .3, st); }
  limb(P, L, hl, .5, [-.6, -.7, .5], .075, .055, sl); limb(P, R, hr, .5, [-.6, -.7, -.5], .075, .055, sl); P.ball(...hl, .068, o.glove ?? skin, .015).ball(...hr, .068, o.glove ?? skin, .015);
  prop(P, W, o, b, hl, hr, sw);
  // head
  P.push().move(.02, .62, 0); face(P, W, st, o.hy || 0, (o.hp ?? mix(-.22, .06, J)) + (J > .5 ? .06 * sin(b * TAU) : 0)); P.move(0, .13, 0);
  P.ell(0, .02, 0, .185, .21, .18, skin, .05).ell(.045, -.1, 0, .15, .12, .15, skin, .08).ball(.2, -.01, 0, .06 + .035 * hash(s + 5), V.nose(skin), .02).ell(-.02, -.01, .18, .04, .055, .025, skin, .02).ell(-.02, -.01, -.18, .04, .055, .025, skin, .02);
  const op = o.open ?? mix(.45, .8, J); eye(P, W, .145, .075, .068, .056, st, op, V.lid(skin)); eye(P, W, .145, .075, -.068, .056, st, op, V.lid(skin));
  const by = (o.hat === 'mob' ? .135 : .16) + .05 * st, bi = mix(o.job === 'weep' || J < .5 ? .035 : .015, .02, st); P.cap(.17, by + bi, .03, .14, by, .12, .02, .015, o.brow ?? 0x3A2A22, .01).cap(.17, by + bi, -.03, .14, by, -.12, .02, .015, o.brow ?? 0x3A2A22, .01);
  const mo = Math.max(o.mouth || 0, st * .7, J > .5 ? .5 * Math.abs(sin(b * Math.PI)) : 0); P.cut().ell(.19, -.115, 0, .06, .012 + .055 * mo, .055 + .02 * J - .025 * st, 0x4A1218, .015);
  hat(P, o, skin, st, J, b); P.pop().pop(); return P.end();
}
V.nose = c => { const r = c >> 16, g = c >> 8 & 255, b = c & 255; return Math.min(255, r * 1.04 | 0) << 16 | (g * .74 | 0) << 8 | (b * .74 | 0); };
V.lid = c => { const r = c >> 16, g = c >> 8 & 255, b = c & 255; return (r * .88 | 0) << 16 | (g * .8 | 0) << 8 | (b * .82 | 0); };

function hat(P, o, skin, st, J, b) {
  const c = o.hatc ?? 0x17161B, up = .16 + st * .05; P.push().rz(.12);
  switch (o.hat) {
    case 'top': P.cone(0, up + .02, 0, .27, .018, .27, .015, c, .02).cone(0, up + .17, 0, .15, .16, .17, .02, c, .02).cone(0, up + .07, 0, .162, .03, .163, .01, o.band ?? 0x7B1E2B, .005); break;
    case 'bowler': P.cone(0, up + .02, 0, .25, .018, .25, .015, c, .02).ell(0, up + .05, 0, .175, .15, .17, c, .03); break;
    case 'cap': P.cone(0, up + .05, 0, .17, .07, .19, .02, c, .02).ell(.17, up + .0, 0, .1, .018, .13, 0x111111, .01).cone(0, up + .02, 0, .182, .02, .182, .01, C.gold, .005); break;
    case 'veil': P.ell(-.03, .06, 0, .23, .25, .225, c, .02).cone(-.05, -.18, 0, .27, .2, .17, .03, c, .08); break;
    case 'wimple': P.ell(-.10, .03, 0, .2, .25, .232, C.white, .008).ell(-.135, .05, 0, .2, .275, .255, c, .01).cone(-.11, -.2, 0, .25, .18, .18, .03, c, .08); break;
    case 'mitre': P.push().move(0, up + .2, 0).ell(.015, 0, 0, .09, .25, .17, o.hatc ?? C.ivory, .03).ell(-.05, 0, 0, .08, .25, .165, o.hatc ?? C.ivory, .03).box(.07, 0, 0, .03, .2, .022, .01, C.gold, .01).box(.06, -.08, 0, .04, .022, .14, .01, C.gold, .01).pop(); break;
    case 'bun': P.ell(-.05, .08, 0, .19, .19, .19, c, .03).ball(-.08, .3, 0, .095, c, .03); break;
    case 'mob': P.ell(-.07, .17, 0, .22, .16, .22, C.white, .03).tor(-.05, .135, 0, .195, .032, C.white, .03); break;
    case 'party': P.cone(0, up + .16, 0, .15, .17, .01, .012, c, .01).ball(0, up + .35, 0, .045, C.white, .01); break;
    default: P.ell(-.05, .09, 0, .185, .17, .185, o.hair ?? 0x4A2C1A, .03);
  } P.pop();
}
function prop(P, W, o, b, hl, hr, sw) {
  const g = C.gold;
  switch (o.inst || o.job) {
    case 'trumpet': P.push().move(.24, .62, .0).rz(.12 + .1 * sin(b * Math.PI)).cap(0, 0, 0, .5, 0, 0, .022, .022, g, .01).cap(.12, -.07, 0, .4, -.07, 0, .022, .022, g, .02).push().move(.56, 0, 0).rz(-Math.PI / 2).cone(0, 0, 0, .035, .1, .12, .008, g, .03).pop().pop(); break;
    case 'clar': P.push().move(.22, .6, 0).rz(-.7 + .15 * sin(b * Math.PI)).cap(0, 0, 0, .5, 0, 0, .024, .028, 0x15120F, .01).cap(.5, 0, 0, .6, 0, 0, .03, .06, 0x15120F, .02).tor(.0, 0, 0, .02, .01, g, .01).pop(); break;
    case 'bone': P.push().move(.24, .62, 0).rz(.06).cap(-.12, .06, .03, .5, .06, .03, .02, .02, g, .01).push().move(.56, .06, .03).rz(-Math.PI / 2).cone(0, 0, 0, .03, .1, .13, .008, g, .03).pop(); { const e = .42 + .3 * Math.max(0, sin(b * TAU)); P.cap(0, 0, -.05, e, 0, -.05, .016, .016, 0xEBC66A, .01).cap(0, -.09, -.05, e, -.09, -.05, .016, .016, 0xEBC66A, .01).cap(e, 0, -.05, e, -.09, -.05, .018, .018, g, .01); } P.pop(); break;
    case 'tuba': P.push().move(.24, .34, -.02).rz(.1).rx(.08 * sin(b * Math.PI)).push().rx(Math.PI / 2).tor(0, 0, 0, .17, .055, g, .03).pop().cap(-.02, -.12, 0, -.05, .5, 0, .06, .09, g, .05).cone(-.07, .68, 0, .1, .15, .3, .012, g, .06).cut().ell(-.07, .84, 0, .25, .14, .25, 0x7A4A0C, .03).cap(0, .1, .02, .02, .28, .06, .022, .02, g, .02).pop(); break;
    case 'drum': P.push().move(.36, .22, 0).rx(Math.PI / 2).cone(0, 0, 0, .33, .15, .33, .03, o.drumc ?? 0xB23A2E, .02).cone(0, 0, 0, .3, .165, .3, .02, C.ivory, .004).tor(0, .15, 0, .325, .022, g, .01).tor(0, -.15, 0, .325, .022, g, .01).pop(); for (const h of [hl, hr]) P.cap(...h, h[0] + .12, h[1] - .02, h[2] * .72, .014, .014, 0x6B4A2B, .01).ball(h[0] + .13, h[1] - .02, h[2] * .7, .05, C.ivory, .01); break;
    case 'snare': P.push().move(.33, .12, .02).cone(0, 0, 0, .17, .09, .17, .015, 0x2E5E8C, .01).tor(0, .09, 0, .17, .016, g, .01).tor(0, -.09, 0, .17, .016, g, .01).cone(0, .095, 0, .16, .008, .16, .004, C.ivory, .004).pop(); { const r = .10 * Math.abs(sin(b * TAU * 2)); P.cap(.3, .5, .1, .42, .26 + r, .04, .012, .01, 0xE6D2A8, .01).cap(.3, .5, -.06, .42, .36 - r, -.02, .012, .01, 0xE6D2A8, .01); } break;
    case 'cymbal': for (const h of [hl, hr]) P.push().move(h[0] + .02, h[1], h[2] * .82).rx(Math.PI / 2).cone(0, 0, 0, .21, .012, .21, .008, 0xF0BE4A, .01).ball(0, 0, 0, .05, 0xF0BE4A, .02).pop(); break;
    case 'umb': { const h = hl, sp = b * .7; P.push().move(h[0], h[1], h[2]).rz(.12 * sin(b * Math.PI)).rx(.18 * sin(b * Math.PI + 1)).cap(0, -.12, 0, 0, .62, 0, .014, .014, 0x4A3322, .01).ry(sp).pat(5, C.white).cone(0, .6, 0, .44, .1, .05, .02, o.umbc ?? 0xC2362B, .01).ball(0, .73, 0, .035, C.gold, .01); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; P.ball(cos(a) * .42, .49, sin(a) * .42, .035, C.gold, .02); } P.pop(); break; }
    case 'tray': if (o.tray !== false) teatray(P, o.tilt || 0, o.cup); break;
    case 'weep': P.push().move(...hl).box(.03, .0, 0, .05, .06, .045, .025, C.white, .02).pop(); if (W.f % 8 < 5 && !W.stareT) P.ell(.23, .62 - (W.f % 8) * .05, .06, .018, .03, .018, 0x7CC0DD, .005); break;
    case 'trump': P.push().move(.3, .4, .0).cone(0, 0, 0, .02, .16, .1, .01, g, .01).pop(); break;
  }
}
function teatray(P, tilt = 0, cup = true) { P.push().move(.42, .27, 0).rz(-tilt).box(0, 0, 0, .15, .015, .24, .015, 0x8C5A3A, .01).tor(0, .02, 0, .1, .02, C.white, .02); if (cup) { P.cone(0, .09, 0, .05, .055, .085, .015, C.white, .02).cut().cone(0, .13, 0, .05, .05, .078, .01, 0x6A3416, .005).push().move(0, .09, .1).rz(0).rx(0).rz(Math.PI / 2).tor(0, 0, 0, .035, .012, C.white, .01).pop(); } P.pop(); }

/* The bed, in its own frame: +x toward the feet */
function bed(P, W, x, y, z, o = {}) {
  P.begin(x, y, z, o.yaw || 0, 1, { seed: W.boil * .5 + 3, lump: .008 }).rz(o.tz || 0).rx(o.tx || 0);
  const wood = 0x6B3A1E, w2 = 0x7D4926;
  P.box(-1.22, .2, 0, .045, .52, .56, .04, wood, .02).ell(-1.22, .7, 0, .05, .2, .38, wood, .08).box(1.24, .02, 0, .045, .3, .56, .04, wood, .02);
  for (const [px, h] of [[-1.22, .82], [1.24, .44]]) for (const s of [1, -1]) P.cap(px, -.42 + (o.short ? .2 : 0), s * .58, px, h, s * .58, .055, .05, w2, .03).ball(px, h + .07, s * .58, .085, C.gold, .02);
  P.box(0, -.16, 0, 1.2, .06, .55, .03, wood, .02).box(0, 0, 0, 1.17, .14, .51, .09, C.ivory, .02);
  P.ell(-.86, .22, 0, .3, .13, .42, C.white, .05).ell(-.94, .31, 0, .2, .1, .36, C.white, .08);
  const br = .02 * sin(W.f * .16) * (1 - (W.stareT > 0 ? 1 : 0));
  P.pat(1).box(.36, .13, 0, .76, .09, .55, .08, 0xffffff, .09).pat(1).ell(.05, .2 + br, 0, .5, .24 + br, .36, 0xffffff, .12).pat(1).cap(.3, .22, .13, .95, .25, .14, .13, .12, 0xffffff, .14).pat(1).cap(.3, .22, -.13, .95, .25, -.14, .13, .12, 0xffffff, .14);
  P.pat(1).cap(-.4, .2, -.4, -.4, .2, .4, .06, .06, 0xffffff, .05);
  for (const s of [1, -1]) P.pat(1).box(.36, -.08, s * .55, .72, .2, .035, .03, 0xffffff, .05);
  P.end();
  // feet, out in the cold
  P.begin(x, y, z, o.yaw || 0, 1, { seed: W.boil * .5 + 5, lump: .005, prints: .9 }).rz(o.tz || 0).rx(o.tx || 0);
  for (const s of [1, -1]) { const t = s > 0 ? (o.toe || 0) : 0; P.push().move(1.02, .3, s * .15).rz(.12 + t).ry(-s * .12); P.cap(-.06, .0, 0, 0, .0, 0, .075, .07, 0xE9AC92, .05).ell(.02, .09, 0, .055, .14, .075, 0xE9AC92, .05); for (let i = 0; i < 5; i++) P.ball(.035, .235 - .018 * i - (i > 2 ? .01 * i : 0), s * (-.055 + i * .031), .034 - i * .003, 0xE58F7C, .012); P.pop(); }
  P.end();
}
/* The Dean. o: open L/R (0..1), look, grin, mouth, tongue, swat (0..1) with target, brow, twitch, lily, halo */
function dean(P, W, x, y, z, o = {}) {
  const sk = 0xEFB295, pk = 0xE8806F, hair = 0xDED7CB, sh = 0xDDD3BE;
  P.begin(x, y, z, o.yaw || 0, 1, { seed: W.boil * .5 + 1, lump: .006, prints: .9 }).rz(o.tz || 0).rx(o.tx || 0);
  const up = o.sit || 0;
  P.pat(3, 0xC9B4DA).cap(-.62, .27, 0, -.2, .3, 0, .2, .24, sh, .1).cap(-.55, .3, .2, -.55, .3, -.2, .12, .12, sh, .1);
  P.box(-.43, .47, .035, .07, .016, .03, .012, C.white, .01).box(-.43, .47, -.035, .07, .016, .03, .012, C.white, .01);
  // arms folded on a lily; the near one is the one that swats
  const hr = [-.12, .53, -.05], hl0 = [-.16, .56, .06]; let hl = hl0; if (o.swat) { const t = P.local(o.target); const a = [-.5, .34, .24], d = V.sub(t, a), l = Math.min(V.len(d), .86); hl = V.lerp(hl0, V.mad(a, V.norm(d), l), o.swat); if (o.swat > 0 && o.swat < 1) hl[1] += .3 * sin(o.swat * Math.PI); }
  limb(P, [-.52, .32, -.24], hr, .66, [0, .1, -1], .085, .07, sh); limb(P, [-.52, .32, .24], hl, o.swat ? .9 : .66, [0, .1, 1], .085, .07, sh);
  P.ell(...hr, .075, .05, .07, sk, .03);
  P.push().move(...hl).ell(0, 0, 0, .08, .05, .075, sk, .03); for (let i = 0; i < 4; i++) P.cap(.04, .0, -.045 + i * .03, .11, o.swat ? .03 : -.02, -.05 + i * .034, .022, .018, sk, .02); P.pop();
  if (o.lily !== false) P.cap(-.13, .54, 0, -.10, .84, .01, .014, .013, 0x4E7A3A, .01).cap(-.115, .66, 0, -.02, .76, .03, .012, .022, 0x5F8F45, .01).push().move(-.10, .86, .01).rz(-.45 + .05 * sin(W.f * .3)).cone(0, .06, 0, .02, .07, .10, .01, C.white, .02).ball(0, .13, 0, .03, C.gold, .01).pop();
  P.push().move(-.8, .42, 0).rz(.98 + (o.nod || 0)).ry(o.turn || 0).scale(1.12);
  P.ell(0, .02, 0, .235, .265, .225, sk, .05).ell(.055, -.15, 0, .185, .15, .175, sk, .1).ell(.03, -.25, 0, .15, .09, .15, sk, .06);
  P.ell(.165, -.055, .125, .065, .06, .06, pk, .07).ell(.165, -.055, -.125, .065, .06, .06, pk, .07);
  const tw = o.twitch || 0; P.cap(.2, .1, 0, .275, .01 + tw * .02, tw * .025, .038, .06, sk, .06).ell(.3, -.005 + tw * .025, tw * .035, .08, .078, .088, 0xE2674F, .03);
  P.ell(-.03, .0, .235, .045, .075, .03, sk, .03).ell(-.03, .0, -.235, .045, .075, .03, sk, .03);
  for (const s of [1, -1]) { const op = s > 0 ? o.openL || 0 : o.openR || 0, e = P.at(.185, .1, s * .09), dir = o.look ? V.norm(V.sub(o.look, e)) : Q.rot(P.q, [1, 0, 0]); P.eye(.185, .1, s * .09, .078, dir, op, 0xDE9A82, .46 - .1 * (o.shock || 0)); const b = (o.brow || 0) * .035 + op * .03; P.cap(.225 - b * .5, .20 + b, s * .045, .175 - b * .4, .205 + b * .6, s * .165, .036, .024, hair, .03); }
  const g = o.grin || 0, m = o.mouth || 0; for (const s of [1, -1]) P.cut().cap(.235, -.135, 0, .2, -.135 + .045 * g, s * (.075 + .03 * Math.max(g, 0)), .012 + .05 * m, .01 + .02 * m, 0x5A1420, .012);
  if (o.tongue) P.ell(.235, -.165, .05, .035, .055 * o.tongue, .032, 0xD9566A, .01);
  P.ball(-.1, .02, .205, .075, hair, .04).ball(-.1, .02, -.205, .075, hair, .04).ball(-.09, -.08, .19, .06, hair, .04).ball(-.09, -.08, -.19, .06, hair, .04);
  const nc = 0x5E3A8C; P.push().move(-.03, .17, 0).rz(.3).tor(0, .04, 0, .195, .045, C.white, .03).pat(3, 0x8559B5).cone(0, .15, 0, .205, .11, .12, .05, nc, .04).cap(-.01, .24, 0, -.14, .33, .08, .11, .07, nc, .06).cap(-.14, .33, .08, -.25 , .2, .2, .07, .035, nc, .05).ball(-.27, .13, .22, .062, C.white, .02).pop();
  P.pop(); P.end();
  if (o.halo) { P.begin(x, y, z, o.yaw || 0, 1, { lump: .004, gloss: .8 }).rz(o.tz || 0).rx(o.tx || 0); for (let i = 0; i < Math.min(o.halo, 9); i++) P.push().move(-1.02 - .1 * i, .9 + .13 * i, 0).rz(.5 + .06 * sin(W.f * .3 + i)).tor(0, 0, 0, .24 + .05 * i, .022, 0xFFC83A, .01).pop(); P.end(); }
}

// ---- things that were not people but came anyway ----
function goose(P, W, x, z, s) {
  const st = stare(W, x, z), b = W.beat * 2 + s, S = W.S / 2; P.begin(x, 0, z, 0, .8, { seed: W.boil + s }); const r = sin(b * Math.PI) * .16;
  for (const k of [1, -1]) { const f = foot(b / 2 + (k > 0 ? 0 : .5), S / .8, .07); P.cap(0, .26, k * .08, f[0], f[1] + .03, k * .08, .02, .018, 0xE8842B, .02).ell(f[0] + .05, f[1] + .02, k * .08, .08, .018, .055, 0xE8842B, .01); }
  P.push().move(0, .4, 0).rx(r).ell(0, 0, 0, .27, .18, .19, C.white, .05).cap(-.2, .04, 0, -.36, .13, 0, .09, .03, C.white, .08).cap(.17, .06, 0, .27, .42, 0, .085, .05, C.white, .08);
  if (W.joy > .5) P.tor(.24, .3, 0, .065, .024, C.gay[s & 7], .01); P.push().move(.28, .47, 0); face(P, W, st, 0, .1 * sin(b * 3)); P.ell(.03, 0, 0, .09, .075, .07, C.white, .03).cap(.09, -.01, 0, .2, -.02, 0, .035, .018, 0xEE8B2C, .01); eye(P, W, .06, .03, .055, .026, st, .8, 0xD8D2C4, .7, [.3, 0, 1]); eye(P, W, .06, .03, -.055, .026, st, .8, 0xD8D2C4, .7, [.3, 0, -1]); P.pop().pop(); return P.end();
}
function elephant(P, W, x, z, s, c = 0x8E8C99) {
  const st = stare(W, x, z), b = W.beat, k = 1.55; P.begin(x, 0, z, 0, k, { seed: W.boil + s, prints: .5 }); const d = V.lid(c), bob = .02 * cos(b * TAU);
  [[.42, .2, 0], [-.42, .2, .5], [.42, -.2, .5], [-.42, -.2, 0]].forEach(([lx, lz, o]) => { const f = foot(b / 2 + o, W.S / k, .12); P.cap(lx, .62, lz, lx + f[0] * .8, f[1] + .1, lz, .17, .14, c, .08).ell(lx + f[0] * .8 + .03, f[1] + .06, lz, .17, .07, .16, d, .03); });
  P.push().move(0, .95 + bob, 0).rx(.04 * sin(b * Math.PI)).ell(0, 0, 0, .68, .46, .43, c, .1).pat(3, 0xE8B23A).ell(-.03, .1, 0, .42, .40, .44, 0x9B2242, .02).cap(-.66, .1, 0, -.8, -.3, .06 * sin(b * TAU), .03, .02, c, .03).ball(-.8, -.33, .06 * sin(b * TAU), .04, 0x3a3030, .02);
  P.push().move(.72, .2, 0); face(P, W, st, 0, .05 * sin(b * Math.PI), 1); P.ell(.04, .05, 0, .3, .32, .28, c, .1); const fl = .35 + .3 * sin(b * Math.PI) * (1 - st) + .5 * st;
  for (const q of [1, -1]) P.push().move(-.04, .08, q * .24).ry(-q * (.5 + fl)).ell(-.02, -.04, q * .2, .06, .3, .25, c, .04).pop();
  let px = .28, py = -.02, a = -1.1; const curl = mix(W.joy > .5 ? .75 + .25 * sin(b * Math.PI) : .1, .3, st); for (let i = 0; i < 6; i++) { const nx = px + cos(a) * .17, ny = py + sin(a) * .17; P.cap(px, py, 0, nx, ny, 0, .115 - i * .012, .103 - i * .012, i & 1 ? d : c, .04); px = nx; py = ny; a += curl * (i > 0 ? .7 : .1); }
  for (const q of [1, -1]) { P.cap(.24, -.12, q * .15, .44, -.2, q * .19, .045, .02, C.ivory, .02); eye(P, W, .24, .12, q * .16, .055, st, .6, d, .55, [1, 0, q * .5]); } P.cone(-.02, .4, 0, .17, .12, .02, .02, C.gold, .02).ball(-.02, .55, 0, .05, 0xD63A4A, .02); P.pop().pop(); return P.end();
}
function octopus(P, W, x, z, s) {
  const st = stare(W, x, z), b = W.beat; P.begin(x, 0, z, 0, 1.35, { seed: W.boil + s, prints: .5 }); const c = 0xD4553D, d = 0xE98A62, h = 1.15 + .05 * Math.abs(sin(b * Math.PI));
  for (let i = 0; i < 8; i++) { const a = (i + .5) * TAU / 8, up = i === 1 || i === 6; const f = foot(b / 2 + (i * .375), W.S / 1.35, .16), q = [cos(a) * .4, h - .3, sin(a) * .4];
    if (up) { const t = [.15 + .05 * sin(b * Math.PI), h + .45, sin(a) * .9]; P.cap(cos(a) * .15, h - .15, sin(a) * .15, ...q, .12, .09, c, .08).cap(...q, ...t, .09, .05, c, .06); P.push().move(...t).rx(.2 * sin(b * Math.PI + i)).cap(0, -.1, 0, 0, .42, 0, .012, .012, 0x4A3322, .01).ry(b).pat(5, C.white).cone(0, .4, 0, .32, .08, .04, .015, C.gay[(i + s) & 7], .01).pop(); }
    else { const t = [cos(a) * .52 + f[0], f[1] + .06, sin(a) * .52]; P.cap(cos(a) * .15, h - .15, sin(a) * .15, ...q, .12, .10, c, .08).cap(...q, ...t, .10, .07, c, .08).ell(t[0] + .06, t[1] - .02, t[2], .13, .05, .08, d, .04); } }
  P.push().move(0, h + .2, 0); face(P, W, st, 0, 0, 1.3); P.ell(-.08, .16, 0, .32, .42, .33, c, .1).ell(0, -.12, 0, .26, .2, .27, c, .1); for (const q of [1, -1]) { eye(P, W, .19, .04, q * .12, .085, st, .75, 0xB8432F, .5); P.cap(.24, .15, q * .06, .2, .17, q * .19, .02, .015, 0x5A1D18, .01); } P.cut().ell(.25, -.14, 0, .06, .03 + .03 * st, .06, 0x4A1218, .01).cone(-.06, .56, 0, .17, .015, .17, .01, 0x17161B, .01).cone(-.06, .68, 0, .1, .12, .115, .015, 0x17161B, .01); P.pop(); return P.end();
}
function piano(P, W, x, z, s) {
  const st = stare(W, x, z), b = W.beat, h = .74 + .05 * Math.abs(sin(b * Math.PI)); P.begin(x, 0, z, 0, 1.45, { seed: W.boil + s, gloss: .75, prints: .5 }); const k = 0x1D1A20;
  legs(P, { ...W, S: W.S / 1.45 }, { H: h - .05, at: [[.42, .36], [.42, -.36], [-.42, 0]], gait: [0, .5, .25], c: k, r: .06, bc: 0x7A1E22, b: 1.05 });
  P.push().move(0, h + .1, 0).rx(.05 * sin(b * Math.PI)).box(.05, 0, 0, .52, .13, .52, .04, k, .03).ell(-.42, 0, -.12, .36, .125, .38, k, .06).box(.62, -.04, 0, .11, .05, .5, .02, k, .02);
  for (let i = 0; i < 9; i++) P.box(.62, .035 - (((W.f >> 1) + i * 5) % 7 < 2 && !W.stareT ? .02 : 0), -.42 + i * .105, .1, .025, .046, .012, C.white, .002); for (const i of [0, 1, 3, 4, 5, 7]) P.box(.585, .07, -.37 + i * .105, .055, .025, .02, .01, k, .002);
  P.push().move(-.1, .13, -.5).rx(-.95 - .1 * sin(b * TAU) * (1 - st)).box(0, .02, .5, .5, .02, .5, .015, k, .01).pop(); P.push().move(.5, .2, 0); face(P, W, st, 0, 0, .8); eye(P, W, .02, .08, .15, .1, st, .7, k, .5); eye(P, W, .02, .08, -.15, .1, st, .7, k, .5); P.pop().pop(); return P.end();
}
function egg(P, W, x, z, s) {
  const st = stare(W, x, z), b = W.beat + .5, h = .42; P.begin(x, 0, z, 0, 1.15, { seed: W.boil + s, prints: .5 }); legs(P, { ...W, S: W.S / 1.15 }, { H: h, w: .13, c: 0x2E86AB, r: .06, ph: .25 }); const bb = .05 * Math.abs(sin(b * Math.PI));
  P.push().move(0, h + bb, 0).rx(.1 * sin(b * Math.PI)).cone(0, .02, 0, .22, .04, .2, .02, 0x2E86AB, .03).pat(3, C.white).cone(0, .22, 0, .13, .14, .31, .03, 0x2E86AB, .04).ell(0, .56, 0, .28, .38, .28, 0xF3DCC0, .02);
  P.push().move(0, .62, 0); face(P, W, st, 0, 0, 1.4); eye(P, W, .235, .02, .085, .06, st, .8, 0xD9B998); eye(P, W, .235, .02, -.085, .06, st, .8, 0xD9B998); P.cut().ell(.27, -.12, 0, .05, .02 + .04 * st, .07, 0x7A2A20, .01); P.pop();
  const j = .12 + .1 * Math.abs(sin(b * Math.PI)) + .08 * st; P.push().move(0, .84 + j, 0).rz(.25 * sin(b * Math.PI)).ell(0, 0, 0, .19, .12, .19, 0xF3DCC0, .02).cone(0, -.07, 0, .18, .03, .17, .02, C.white, .02).pop().ell(0, .86, 0, .13, .05, .13, 0xF7A81B, .03);
  limb(P, [0, .3, .26], [.2, .5, .42], .5, [0, -1, .5], .035, .03, 0x2E86AB); P.push().move(.2, .5, .42).rz(.4 * sin(b * Math.PI)).cap(0, -.1, 0, 0, .35, 0, .016, .018, 0xC8CCD2, .01).ell(0, .43, 0, .03, .1, .07, 0xC8CCD2, .02).pop().pop(); return P.end();
}
function seaslab(P, W, x, z, s) {
  const st = stare(W, x, z), b = W.beat, k = 1.7, h = .52; P.begin(x, 0, z, 0, k, { seed: W.boil + s, gloss: .8, prints: .45 }); legs(P, { ...W, S: W.S / k }, { H: h, at: [[.55, .38], [-.55, .38], [.55, -.38], [-.55, -.38]], gait: [0, .5, .5, 0], c: 0x1B4965, r: .09, r2: .07, bc: 0xD9A23B });
  P.push().move(0, h + .3, 0).rx(.05 * sin(b * Math.PI)); P.pat(8, 0x2A9DB5).box(0, 0, 0, .95, .3, .6, .04, 0x14506E, .03);
  for (let i = 0; i < 6; i++) { const u = frac(i / 6 + b * .12), wx = -.8 + u * 1.6, a = .07 + .11 * sin(u * Math.PI); P.cap(wx, .28 + a * .4, -.52, wx, .28 + a * .4, .52, a, a, 0x2491A8, .06).cap(wx + a * .7, .28 + a * 1.25, -.45, wx + a * .7, .28 + a * 1.25, .45, .03, .03, C.white, .03); }
  const r = sin(b * Math.PI); P.push().move(-.1, .56 + .05 * r, 0).rz(.2 * r).ell(0, 0, 0, .24, .1, .11, 0xB5452C, .02).cut().ell(0, .08, 0, .19, .07, .08, 0x6B2A18, .01).cap(0, 0, 0, 0, .5, 0, .016, .012, 0x6B4A2B, .01).cone(-.0, .3, 0, .16, .15, .01, .01, C.ivory, .01).pop();
  const fj = frac(b * .25); if (fj < .5 && !W.stareT) P.push().move(.35 + fj * .7, .4 + sin(fj * TAU) * .5, .25).rz(1.2 - fj * 5).ell(0, 0, 0, .12, .06, .035, 0xF08A3C, .02).cap(-.1, 0, 0, -.19, 0, 0, .02, .05, 0xF08A3C, .03).pop();
  P.push().move(.93, .02, 0); face(P, W, st, 0, 0, .7); eye(P, W, .03, .04, .2, .1, st, .7, 0x14506E); eye(P, W, .03, .04, -.2, .1, st, .7, 0x14506E); P.pop().pop(); return P.end();
}
function lighthouse(P, W, x, z, s) {
  const st = stare(W, x, z), b = W.beat, k = 2.3; P.begin(x, 0, z, 0, k, { seed: W.boil + s, prints: .4 }); legs(P, { ...W, S: W.S / k }, { H: .4, w: .17, c: 0x55606A, r: .08, ph: .5 });
  P.push().move(0, .38 + .03 * Math.abs(sin(b * Math.PI)), 0).rx(.07 * sin(b * Math.PI)); for (let i = 0; i < 5; i++) { const a = .34 - i * .036; P.cone(0, .17 + i * .32, 0, a, .16, a - .036, .02, i & 1 ? C.white : 0xC2362B, .015); }
  P.cone(0, 1.65, 0, .24, .025, .24, .02, 0x2B2F36, .01).pat(7).cone(0, 1.8, 0, .13, .13, .13, .02, 0xFFD977, .01).cone(0, 2.0, 0, .2, .1, .02, .02, 0xC2362B, .01).ball(0, 2.12, 0, .035, C.gold, .01); for (let i = 0; i < 5; i++) { const a = i * TAU / 5; P.cap(cos(a) * .16, 1.66, sin(a) * .16, cos(a) * .15, 1.92, sin(a) * .15, .014, .014, 0x2B2F36, .01); }
  P.push().move(0, 1.12, 0); face(P, W, st, 0, 0, 1.5); eye(P, W, .22, 0, .1, .075, st, .7, 0xC9C2B4); eye(P, W, .22, 0, -.1, .075, st, .7, 0xC9C2B4); P.cut().ell(.27, -.2, 0, .06, .03 + .04 * st, .07, 0x4A1218, .01); P.pop().pop(); return P.end();
}
function house(P, W, x, z, s, o = {}) {
  const st = o.asleep ? 0 : stare(W, x, z), b = W.beat + s * .5, wd = .75 + .3 * hash(s), ht = .85 + .75 * hash(s + 1), dp = .7, c = o.c ?? [0xD9A066, 0xC46A4A, 0xE3C98F, 0x9FB3A2, 0xD98C8C, 0x8D9DB6, 0xEAD9BE, 0xB9826B][Math.floor(hash(s + 2) * 8)], rf = [0x7A2E22, 0x3E4A5C, 0x5E3524, 0x4F5B3A][Math.floor(hash(s + 3) * 4)], w = o.wake ?? 1, k = o.k || 1.25;
  P.begin(x, o.y ?? land(x, z), z, o.yaw || 0, k, { seed: W.boil * .4 + s, prints: .8, lump: .02, freq: 2.4 }); const H = .5 * w;
  if (w > 0) legs(P, { ...W, S: W.S / k, beat: b }, { H: H + .05, w: dp * .5, c: 0x3A3330, r: .09, r2: .075, b: 1.2, up: w < 1 ? 1 : 0 });
  P.push().move(0, H + (w > .9 ? .04 * Math.abs(sin(b * Math.PI)) : 0), 0).rx((w > .9 ? .06 * sin(b * Math.PI) : 0) + .04 * (hash(s + 7) - .5)).pat(o.brick || hash(s + 5) > .5 ? 2 : 0, V.lid(c)).box(0, ht, 0, dp, ht, wd, .05, c, .03);
  for (const q of [1, -1]) P.push().move(0, ht * 2 + .27, q * wd * .5).rx(q * .72).pat(4, 0x2A1A16).box(0, 0, 0, dp + .1, .05, wd * .78, .03, rf, .02).pop(); P.box(0, ht * 2 - .02, 0, dp * .98, .22, wd * .55, .1, c, .05).box(-.3, ht * 2 + .55, wd * .35, .1, .3, .1, .02, 0x8C4A3A, .02);
  const sg = o.side ? 1 : 0; // windows are the eyes; the door is the mouth
  if (!o.side) { P.push().move(dp, ht * 1.35, 0); for (const q of [1, -1]) { P.box(.0, 0, q * .34, .04, .2, .17, .02, C.white, .01); if (o.asleep) P.pat(o.lit ? 7 : 0).box(.03, 0, q * .34, .025, .15, .12, .01, o.lit ? 0xF2A93B : 0x2D3340, .004); else eye(P, W, .02, 0, q * .34, .15, st, .75, V.lid(c), .5); } P.pop().cut().box(dp, .3, 0, .12, .34 + .1 * st, .16, .06, 0x3A1C16, .01); }
  if (o.side) { for (const q of [-.38, .38]) { P.box(q, ht * 1.35, wd, .19, .22, .04, .02, C.white, .01); P.pat(o.lit && hash(s + q) > .3 ? 7 : 0).box(q, ht * 1.35, wd + .03, .13, .16, .02, .01, o.lit && hash(s + q) > .3 ? 0xF2A93B : 0x2D3340, .004); } P.box(-.2 + .4 * hash(s + 8), .34, wd + .01, .2, .36, .035, .03, [0x8C2F2B, 0x274C43, 0x1F4E6B, 0x3B3560][Math.floor(hash(s + 9) * 4)], .01).ball(-.08 + .4 * hash(s + 8), .34, wd + .06, .03, C.gold, .01); }
  P.pop(); return P.end();
}
function cathedral(P, W, x, z, o = {}) {
  const wake = o.wake ?? 1, st = stare(W, x, z) * wake, b = W.beat, k = o.k || 2.6, c = 0xC9B79C, d = 0xA9957B, r = 0x4B5568, H = .55 * wake; P.begin(x, o.y ?? land(x, z), z, o.yaw || 0, k, { seed: W.boil * .4 + 11, prints: .7, lump: .012, freq: 3 });
  if (wake > 0) legs(P, { ...W, S: W.S / k }, { H: H + .1, w: .34, c: 0x3A2F3F, r: .13, r2: .1, b: 1.9, up: wake < 1 ? 1 : 0 });
  P.push().move(0, H + (wake > .9 ? .05 * Math.abs(sin(b * Math.PI)) : 0), 0).rx(wake > .9 ? .05 * sin(b * Math.PI) : 0).pat(2, d).box(-.6, .75, 0, 1.0, .75, .42, .03, c, .02);
  for (const q of [1, -1]) { P.push().move(-.6, 1.66, q * .2).rx(q * .75).pat(4, 0x2A2F3C).box(0, 0, 0, 1.02, .035, .32, .02, r, .01).pop(); for (let i = 0; i < 3; i++) P.cap(-1.3 + i * .5, .05, q * .66, -1.3 + i * .5, 1.05, q * .44, .06, .04, d, .03);
    P.pat(2, d).box(.55, 1.15, q * .42, .24, 1.15, .23, .03, c, .02).cone(.55, 2.62, q * .42, .24, .36, .01, .01, r, .01).ball(.55, 3.03, q * .42, .045, C.gold, .01); P.cut().ell(.79, 1.85, q * .42, .08, .22, .09, 0x2B2230, .01); }
  P.pat(2, d).box(.5, .85, 0, .2, .85, .3, .03, c, .02).cone(-.45, 2.35, 0, .13, .75, .01, .01, r, .02).box(-.45, 1.75, 0, .14, .2, .14, .02, c, .02);
  P.cut().cap(.72, .1, 0, .72, .38 + .12 * st, 0, .17, .15, 0x2A1518, .01); P.push().move(.7, 1.2, 0).rz(Math.PI / 2).tor(0, 0, 0, .24, .035, C.gold, .02).pop(); // one rose window, one eye
  if (wake > .3) eye(P, W, .62, 1.2, 0, .24, st, .8 * wake, d, .5); else P.push().move(.66, 1.2, 0).rz(Math.PI / 2).pat(5, 0xE4572E).cone(0, 0, 0, .22, .05, .22, .01, 0x2E86AB, .01).pop();
  P.pop(); return P.end();
}
function tree(P, W, x, z, s, o = {}) {
  const w = o.wake ?? 1, st = stare(W, x, z) * w, b = W.beat + s, k = 1.1 + .7 * hash(s); P.begin(x, land(x, z), z, 0, k, { seed: W.boil * .5 + s, prints: .5, lump: .02 }); const c = [0x4E7A2F, 0x7C9A3A, 0xC9682A, 0x2F6B4F, 0xD99A2B][Math.floor(hash(s + 1) * 5)], h = .3 * w, sw = w > .9 ? .1 * sin(b * Math.PI) : 0;
  if (w > 0) legs(P, { ...W, S: W.S / k, beat: b }, { H: h + .08, w: .12, c: 0x5B3A22, r: .07, b: .9 }); P.push().move(0, h, 0).rx(sw).cap(0, 0, 0, 0, .7, 0, .13, .09, 0x5B3A22, .06);
  for (let i = 0; i < 5; i++) { const a = i * TAU / 4 + s; P.ball(i === 4 ? 0 : cos(a) * .27, i === 4 ? 1.32 : .92 + .12 * hash(s + i), i === 4 ? 0 : sin(a) * .27, .3 + .06 * hash(s + i + 3), c, .06); }
  for (let i = 0; i < 4; i++) { const a = i * 1.9 + s; P.ball(cos(a) * .5, .85 + .3 * hash(i + s), sin(a) * .5, .055, 0xD6402F, .01); }
  if (w > .5) { P.push().move(0, 1.0, 0); face(P, W, st); eye(P, W, .5, 0, .1, .075, st, .8, c); eye(P, W, .5, 0, -.1, .075, st, .8, c); P.pop(); } P.pop(); return P.end();
}
function hill(P, W, x, z, s, o = {}) {
  const st = stare(W, x, z), b = W.beat, k = o.k || 4.2, w = o.wake ?? 1, H = .42 * w; P.begin(x, land(x, z) * .5, z, 0, k, { seed: W.boil * .3 + s, prints: .6, lump: .02, freq: 3 }); const c = [0x6F8F3A, 0x8A9A45, 0x577A3C][s % 3];
  if (w > 0) legs(P, { ...W, S: W.S / k }, { H: H + .1, w: .45, c: 0x5A4632, r: .16, r2: .12, b: 1.6, ph: s * .5 }); P.push().move(0, H, 0).rx(.05 * sin(b * Math.PI)).pat(9, 0xA9B24F).ell(0, .35, 0, 1.0, .75, .85, c, .05).cone(0, .06, 0, .95, .07, 1.0, .05, 0x6B4A2E, .1).pat(9, 0xA9B24F).ell(-.35, .6, .1, .6, .55, .55, c, .1);
  for (let i = 0; i < 5; i++) { const a = i * 1.3 + s, q = .45 + .1 * i, sx = cos(a) * q - .15, sz = sin(a) * q * .7 + .1; const sy = .35 + .78 * Math.sqrt(Math.max(.05, 1 - sx * sx - sz * sz * 1.35)) + .03 * Math.abs(sin(b * Math.PI + i)); P.ell(sx, sy, sz, .085, .06, .06, C.white, .01).ell(sx + .085, sy + .02, sz, .035, .03, .025, 0x1D1A1A, .005); }
  P.push().move(.7, .5, 0); face(P, W, st, 0, 0, .8); eye(P, W, .22, .05, .17, .11, st, .7, c); eye(P, W, .22, .05, -.17, .11, st, .7, c); P.pop().pop(); return P.end();
}
function snail(P, W, x, z, s) {
  const st = stare(W, x, z), b = W.beat; P.begin(x, 0, z, 0, 1.3, { seed: W.boil + s, gloss: .8 }); const q = .06 * sin(b * Math.PI); P.cap(-.6 - q, .07, 0, .35 + q, .09, 0, .06, .11, 0xD9A06A, .06).cap(.3 + q, .1, 0, .5 + q, .4, 0, .11, .1, 0xD9A06A, .08); P.push().move(-.1, .45, 0).rx(Math.PI / 2 + .1 * sin(b * Math.PI)); [[.0, .36, .15], [.05, .21, .13], [.08, .09, .1]].forEach(([y, R, r], i) => { P.tor(0, 0, 0, R - .02, r, [0x8C3B5E, 0xC76B4A, 0xE8B23A][i], .03); }); P.pop();
  for (const k of [1, -1]) { P.cap(.52 + q, .45, k * .04, .6 + q, .72, k * .12, .03, .025, 0xD9A06A, .03); P.push().move(.6 + q, .76, k * .12); face(P, W, st); eye(P, W, 0, 0, 0, .06, st, .8, 0xC48A58); P.pop(); } P.cone(-.1, .98, 0, .2, .018, .2, .01, 0x17161B, .01).cone(-.1, 1.1, 0, .11, .12, .12, .015, 0x17161B, .01); return P.end();
}

/* Sausage lettering, strokes on a 4 x 6 grid; shared by the clay letters and the captions */
const FONT = {
  A: [[0, 0, 2, 6, 4, 0], [.8, 2.2, 3.2, 2.2]], B: [[0, 0, 0, 6, 2.4, 6, 3.4, 4.7, 2.4, 3.3, 0, 3.3], [2.4, 3.3, 3.8, 1.7, 2.6, 0, 0, 0]], C: [[3.8, 5, 2.4, 6, .7, 5.2, 0, 3, .7, .8, 2.4, 0, 3.8, 1]], D: [[0, 0, 0, 6, 1.8, 6, 3.6, 4.6, 3.8, 3, 3.6, 1.4, 1.8, 0, 0, 0]],
  E: [[3.6, 6, 0, 6, 0, 0, 3.6, 0], [0, 3.1, 2.8, 3.1]], F: [[3.6, 6, 0, 6, 0, 0], [0, 3.1, 2.8, 3.1]], G: [[3.8, 5, 2.4, 6, .7, 5.2, 0, 3, .7, .8, 2.4, 0, 3.8, 1, 3.8, 2.7, 2.4, 2.7]], H: [[0, 0, 0, 6], [4, 0, 4, 6], [0, 3, 4, 3]], I: [[.5, 0, .5, 6]], J: [[3, 6, 3, 1.6, 1.8, 0, .4, .8]],
  K: [[0, 0, 0, 6], [3.6, 6, 0, 2.6], [1.3, 3.7, 3.8, 0]], L: [[0, 6, 0, 0, 3.4, 0]], M: [[0, 0, .3, 6, 2.3, 2, 4.3, 6, 4.6, 0]], N: [[0, 0, 0, 6, 4, 0, 4, 6]], O: [[2, 6, .5, 5, 0, 3, .5, 1, 2, 0, 3.5, 1, 4, 3, 3.5, 5, 2, 6]], P: [[0, 0, 0, 6, 2.5, 6, 3.7, 4.5, 2.5, 3, 0, 3]],
  Q: [[2, 6, .5, 5, 0, 3, .5, 1, 2, 0, 3.5, 1, 4, 3, 3.5, 5, 2, 6], [2.5, 1.5, 4.2, -.4]], R: [[0, 0, 0, 6, 2.5, 6, 3.7, 4.5, 2.5, 3, 0, 3], [1.9, 3, 3.8, 0]], S: [[3.6, 5, 2.2, 6, .5, 5.3, .6, 3.8, 3.3, 2.4, 3.5, .8, 2, 0, .2, 1]], T: [[0, 6, 4, 6], [2, 6, 2, 0]], U: [[0, 6, 0, 1.6, 1.2, 0, 2.8, 0, 4, 1.6, 4, 6]],
  V: [[0, 6, 2, 0, 4, 6]], W: [[0, 6, 1, 0, 2.5, 4, 4, 0, 5, 6]], X: [[0, 0, 4, 6], [0, 6, 4, 0]], Y: [[0, 6, 2, 3, 4, 6], [2, 3, 2, 0]], Z: [[0, 6, 3.8, 6, 0, 0, 3.8, 0]], '.': [[.4, .1, .45, .1]], ',': [[.6, .3, .2, -.9]], "'": [[.5, 6.2, .3, 4.8]], '-': [[.2, 2.8, 2.4, 2.8]], '?': [[0, 4.8, 1, 6, 2.8, 5.8, 3.3, 4.5, 1.7, 2.9, 1.7, 1.9], [1.7, .1, 1.75, .1]], '!': [[.5, 6, .5, 2], [.5, .1, .55, .1]], ':': [[.4, .6, .45, .6], [.4, 3.6, .45, 3.6]],
};
const glyphW = c => c === ' ' ? 2.4 : Math.max(...FONT[c].flatMap(s => s.filter((_, i) => i % 2 === 0)));
const textW = (t, gap = 1.7) => [...t].reduce((a, c) => a + glyphW(c) + gap, -gap);
// Clay letters standing in the current frame's x-y plane, centred on x. Splits into groups as needed.
function letters(P, W, t, x, y, z, yaw, h, c, o = {}) {
  const u = h / 6, r = o.r || h * .105, w = textW(t) * u; let cx = -w / 2, i = 0; const open = () => P.begin(x, y, z, yaw, 1, { seed: W.boil * .5 + i, lump: h * .012, freq: 6 / h * .5, prints: o.prints || 1.1 }); open(); let n = 0;
  for (const ch of t) { if (ch === ' ') { cx += (2.4 + 1.7) * u; continue; } const S = FONT[ch], need = S.reduce((a, s) => a + s.length / 2 - 1, 0); if (n + need > MAXP) { P.end(); open(); n = 0; } n += need;
    const col = Array.isArray(c) ? c[i % c.length] : c, f = o.each ? o.each(i, ch) : null; P.push(); if (f) P.move(cx + glyphW(ch) * u / 2 + (f.x || 0), f.y || 0, f.z || 0).rz(f.a || 0).move(-cx - glyphW(ch) * u / 2, 0, 0);
    for (const s of S) for (let j = 0; j < s.length - 2; j += 2) P.cap(cx + s[j] * u, s[j + 1] * u, 0, cx + s[j + 2] * u, s[j + 3] * u, 0, r, r, col, r * .5); P.pop(); cx += (glyphW(ch) + 1.7) * u; i++; }
  P.end();
}
// The fly: built around the origin, facing the way it last moved
function flyFig(P, o) {
  P.reset(); P.begin(0, 0, 0, 0, 1, { lump: 0 }); const c = 0x23313A, g = 0x2F6B62; P.ry(o.yaw).rz(o.pitch); if (o.flat) P.scale(1);
  const q = o.flat || 0, k = 1 - .75 * q; P.ell(-.38, -.02, 0, .42, .3 * k, .32, g, .05).ell(.08, .03, 0, .27, .27 * k, .27, c, .08).ell(.42, .02, 0, .2, .2 * k, .22, c, .04);
  for (const s of [1, -1]) P.eye(.47, .1 * k, s * .17, .17, V.norm(o.look || [0, 0, 1]), 1, 0x8C2F2B, .55); P.cap(.6, -.05, 0, .68, -.17, 0, .035, .05, 0x15191C, .02);
  for (const s of [1, -1]) for (let i = 0; i < 3; i++) { const a = -.12 + i * .17, w = o.rest ? sin(o.t * 9 + i) * (i === 2 ? .1 : 0) : .05 * sin(o.t * 30 + i * 2); P.cap(a, -.12, s * .15, a + (i - 1) * .16 + w, -.34 * k - .08, s * .42, .032, .022, 0x15191C, .01); }
  return P.end();
}
