/* The film. Two people, one cheeseburger, seventy years.
   Everything is keyed in film seconds and sampled into a table of joints; the table is
   the only thing the glass knows about them. */
const FILM = (() => {
  const T0 = -8, T1 = 90, FPS = 40, NF = (T1 - T0) * FPS + 1, ROWS = 25;
  const GROUND = -0.60, SEAT = -0.42, BEAT = 0.5;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };

  /* Monotone cubic track: no overshoot, so held poses really hold. */
  function track(keys) {
    const n = keys.length, m = new Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
      const h0 = keys[i][0] - keys[i - 1][0], h1 = keys[i + 1][0] - keys[i][0];
      const d0 = (keys[i][1] - keys[i - 1][1]) / h0, d1 = (keys[i + 1][1] - keys[i][1]) / h1;
      m[i] = d0 * d1 <= 0 ? 0 : (3 * (h0 + h1)) / ((2 * h1 + h0) / d0 + (h1 + 2 * h0) / d1);
    }
    let c = 0;
    return t => {
      if (t <= keys[0][0]) return keys[0][1];
      if (t >= keys[n - 1][0]) return keys[n - 1][1];
      if (t < keys[c][0]) c = 0;
      while (t > keys[c + 1][0]) c++;
      const h = keys[c + 1][0] - keys[c][0], s = (t - keys[c][0]) / h, s2 = s * s, s3 = s2 * s;
      return (2 * s3 - 3 * s2 + 1) * keys[c][1] + (s3 - 2 * s2 + s) * h * m[c]
           + (3 * s2 - 2 * s3) * keys[c + 1][1] + (s3 - s2) * h * m[c + 1];
    };
  }

  /* Poses are written facing right, in body units, hands relative to the chest. */
  const P = {
    sit:    { sit: 1, lean: .04, nod: 0, hfx: .13, hfy: -.20, hbx: -.10, hby: -.21, ffx: .21, ffy: .10, fbx: .16, fby: .10 },
    sitOld: { sit: 1, lean: .06, nod: .1, hfx: .17, hfy: -.13, hbx: .11, hby: -.17, ffx: .22, ffy: 0, fbx: .13, fby: 0 },
    stand:  { sit: 0, lean: .03, nod: 0, hfx: .08, hfy: -.22, hbx: -.06, hby: -.23, ffx: .07, ffy: 0, fbx: -.07, fby: 0 },
    wind:   { sit: 0, lean: -.30, nod: -.05, hfx: -.21, hfy: .06, hbx: .17, hby: .02, ffx: .10, ffy: 0, fbx: -.14, fby: 0 },
    punch:  { sit: 0, lean: .38, nod: .12, hfx: .30, hfy: .05, hbx: -.14, hby: -.06, ffx: .16, ffy: 0, fbx: -.18, fby: 0 },
    struck: { sit: 0, lean: -.60, nod: -.55, hfx: .16, hfy: .20, hbx: -.10, hby: .24, ffx: .20, ffy: .10, fbx: -.02, fby: 0 },
    guard:  { sit: 0, lean: .10, nod: 0, hfx: .20, hfy: -.02, hbx: -.17, hby: .06, ffx: .13, ffy: 0, fbx: -.13, fby: 0, sa: 48 },
    high:   { sit: 0, lean: -.12, nod: -.08, hfx: .04, hfy: .22, hbx: -.15, hby: -.02, ffx: .08, ffy: .03, fbx: -.13, fby: 0, sa: 118 },
    strike: { sit: 0, lean: .32, nod: .05, hfx: .28, hfy: .02, hbx: -.20, hby: .10, ffx: .23, ffy: 0, fbx: -.17, fby: 0, sa: 14 },
    low:    { sit: 0, lean: .36, nod: .05, hfx: .26, hfy: -.09, hbx: -.20, hby: .12, ffx: .24, ffy: 0, fbx: -.18, fby: 0, sa: -24 },
    parry:  { sit: 0, lean: -.05, nod: 0, hfx: .20, hfy: .07, hbx: -.14, hby: -.06, ffx: .10, ffy: 0, fbx: -.15, fby: 0, sa: 78 },
    leap:   { sit: 0, lean: .30, nod: .15, hfx: .15, hfy: -.12, hbx: -.18, hby: .16, ffx: .12, ffy: .16, fbx: -.04, fby: .20, sa: -58 },
    duck:   { sit: 0, lean: .95, nod: -.5, hfx: .20, hfy: -.10, hbx: -.10, hby: .10, ffx: .14, ffy: 0, fbx: -.16, fby: 0, sa: 172, low: .11 },
    brolly: { sit: 0, lean: .02, nod: -.05, hfx: .15, hfy: .02, hbx: -.10, hby: -.18, ffx: .09, ffy: 0, fbx: -.11, fby: 0, sa: 66 },
    lean3:  { sit: 0, lean: .16, nod: .02, hfx: .20, hfy: -.12, hbx: -.05, hby: -.22, ffx: .06, ffy: 0, fbx: -.08, fby: 0, sa: -84, pl: 1 },
  };
  const BASE = { x: 0, sit: 0, lean: 0, nod: 0, f: 1, hfx: 0, hfy: -.2, hbx: 0, hby: -.2, ffx: .06, ffy: 0, fbx: -.06, fby: 0, sa: 48, pl: 0, low: 0 };

  const M = [], D = [], jumps = { M: [], D: [] }, clashes = [];
  const key = (who, t, pose, o) => {
    const prev = who.length ? who[who.length - 1][1] : BASE;
    who.push([t, Object.assign({}, prev, { low: 0, pl: 0 }, pose ? P[pose] : null, o)]);
  };

  /* 1. Two children, one bench. */
  key(M, T0, 'sit', { x: -.36, f: 1 });      key(D, T0, 'sit', { x: .36, f: -1 });
  key(M, 4.2, 'sit');                         key(D, 4.7, 'sit');
  key(M, 4.7, 'sit', { hfx: .16, hfy: .20, nod: -.1 });  key(D, 5.2, 'sit', { hfx: .16, hfy: .20, nod: -.1 });
  key(M, 5.0, 'sit', { hfx: .08, hfy: .22 }); key(D, 5.5, 'sit', { hfx: .08, hfy: .22 });
  key(M, 5.3, 'sit', { hfx: .17, hfy: .20 }); key(D, 5.8, 'sit', { hfx: .17, hfy: .20 });
  key(M, 5.8, 'sit');                         key(D, 6.2, 'sit');
  /* it arrives */
  key(M, 6.8, 'sit', { nod: -.55, lean: -.10 }); key(D, 6.9, 'sit', { nod: -.55, lean: -.10 });
  key(M, 7.9, 'sit', { nod: -.1, lean: -.05 });  key(D, 7.9, 'sit', { nod: -.1, lean: -.05 });
  key(M, 8.12, 'sit', { nod: .1, lean: -.32, hfx: .10, hfy: .2, hby: .15, ffy: .2, fby: .2 });
  key(D, 8.12, 'sit', { nod: .1, lean: -.32, hfx: .10, hfy: .2, hby: .15, ffy: .2, fby: .2 });
  key(M, 8.7, 'sit', { nod: .32, lean: .16 });   key(D, 8.7, 'sit', { nod: .32, lean: .16 });
  key(M, 9.2, 'sit', { nod: -.02, lean: .10 });  key(D, 9.3, 'sit', { nod: -.02, lean: .10 });
  key(M, 9.7, 'sit', { nod: .3, lean: .12 });    key(D, 9.7, 'sit', { nod: .3, lean: .12 });
  /* they both reach; the tug of war falls on the beat */
  const hold = { hfx: .25, hfy: -.16, hbx: .22, hby: -.21, nod: .12 };
  key(M, 10.2, 'sit', { x: -.29, lean: .20, ...hold }); key(D, 10.2, 'sit', { x: .29, lean: .20, ...hold });
  for (let i = 0; i < 7; i++) {
    const t = 10.5 + i * BEAT, a = i & 1 ? 1 : -1, k = .5 + i * .1, up = clamp((i - 2) / 3);
    const h = { hfx: .27, hbx: .24, hfy: -.13 + .05 * up, hby: -.18 + .05 * up, sit: 1 - up, ffx: .19 - .02 * up, ffy: .1 * (1 - up), fbx: .14 - .10 * up, fby: .1 * (1 - up) };
    key(M, t, 'sit', { x: -.29 + .05 * a * k - .01 * i, lean: .10 + .30 * a * k, ...h, nod: .05 });
    key(D, t, 'sit', { x: .29 + .05 * a * k + .01 * i, lean: .10 - .30 * a * k, ...h, nod: .05 });
  }
  key(M, 14.0, 'stand', { x: -.36, lean: -.1, hfx: .25, hfy: -.03, hbx: .2, hby: -.08 });
  key(D, 14.0, 'stand', { x: .36, lean: -.1, hfx: .25, hfy: -.03, hbx: .2, hby: -.08 });
  key(M, 14.35, 'struck', { x: -.42, lean: -.35, nod: -.4 }); key(D, 14.35, 'struck', { x: .42, lean: -.35, nod: -.4 });
  key(M, 15.0, 'stand', { x: -.40, nod: -.5 });  key(D, 15.0, 'stand', { x: .40, nod: -.5 });
  key(M, 15.8, 'stand', { x: -.34, nod: .1, lean: .1 });   key(D, 15.8, 'stand', { x: .34, nod: .1, lean: .1 });
  /* 2. the punch: the same instant, both of them */
  key(M, 17.0, 'wind', { x: -.27 });          key(D, 17.0, 'wind', { x: .27 });
  key(M, 17.7, 'wind', { x: -.25, lean: -.36 }); key(D, 17.7, 'wind', { x: .25, lean: -.36 });
  key(M, 18.5, 'punch', { x: -.245, lean: .20, hfy: .02 });  key(D, 18.5, 'punch', { x: .245, lean: .20, hfy: .07 });
  key(M, 18.85, 'punch', { x: -.25, hfy: .02, nod: -.50, lean: .02 }); key(D, 18.85, 'punch', { x: .25, hfy: .07, nod: -.50, lean: .02 });
  key(M, 19.6, 'struck', { x: -.38 });        key(D, 19.6, 'struck', { x: .38 });
  key(M, 20.5, 'stand', { x: -.42, lean: .1, nod: .1 }); key(D, 20.5, 'stand', { x: .42, lean: .1, nod: .1 });
  /* sticks */
  key(M, 21.2, 'duck', { lean: 1.05, nod: .1, hfx: .16, hfy: -.24, sa: 10, low: .06 }); key(D, 21.4, 'duck', { lean: 1.05, nod: .1, hfx: .16, hfy: -.24, sa: 10, low: .06 });
  key(M, 22.0, 'guard', { x: -.40 });         key(D, 22.2, 'guard', { x: .40 });

  /* 3. the feud */
  let side = { M: -1, D: 1 };
  const F = { M, D };
  const other = w => (w === 'M' ? 'D' : 'M');
  function clash(t, w, how = 'strike', amp = 1, soft = 0) {
    const a = F[w], d = F[other(w)], sa = side[w], sd = side[other(w)], r = .39 - .03 * amp;
    key(a, t - .27 - soft, 'high', { x: sa * (r + .05), f: -sa });
    key(a, t, how, { x: sa * (r - .06), f: -sa });
    key(a, t + .10, how, { x: sa * (r - .055), f: -sa });
    key(d, t - .20 - soft, 'guard', { x: sd * r, f: -sd });
    key(d, t, 'parry', { x: sd * (r + .03), f: -sd });
    key(d, t + .10, 'parry', { x: sd * (r + .045), f: -sd });
    clashes.push([t, w]);
  }
  /* One goes over, one goes under: this is what braids the glass. */
  function swap(t0, t1, over, h = .46) {
    const a = F[over], b = F[other(over)], sa = side[over], sb = side[other(over)], tm = (t0 + t1) / 2, k = (t1 - t0);
    key(a, t0 - .12, 'guard', { x: sa * .42, f: -sa, low: .09, lean: .35 });
    key(a, t0 + k * .22, 'leap', { x: sa * .24, f: -sa });
    key(a, tm, 'leap', { x: 0, f: -sa * .9 });
    key(a, t1 - k * .22, 'leap', { x: -sa * .26, f: -sa * .2, ffy: .08, fby: .1 });
    key(a, t1, 'guard', { x: -sa * .42, f: sa, low: .10, lean: .3 });
    key(b, t0 + k * .10, 'guard', { x: sb * .40, f: -sb });
    key(b, tm - k * .15, 'duck', { x: sb * .14, f: -sb });
    key(b, tm + k * .15, 'duck', { x: -sb * .14, f: -sb });
    key(b, t1 - k * .08, 'guard', { x: -sb * .40, f: sb * .6 });
    key(b, t1 + .08, 'guard', { x: -sb * .41, f: sb });
    jumps[over].push([t0, t1, h]);
    side = { M: -side.M, D: -side.D };
  }
  clash(23.0, 'M'); clash(23.5, 'D', 'low'); clash(24.0, 'M'); clash(25.0, 'D'); clash(25.5, 'M', 'low'); clash(26.0, 'D');
  clash(27.0, 'M');
  swap(27.6, 29.0, 'D');
  clash(29.5, 'M'); clash(30.0, 'D');
  swap(30.6, 32.0, 'M');
  clash(32.5, 'D'); clash(33.0, 'M', 'low'); clash(33.5, 'D');
  /* rain, and a truce in name only */
  const bro = (t, w, o) => key(F[w], t, 'brolly', { x: side[w] * .36, f: -side[w], ...o });
  bro(34.5, 'M'); bro(34.5, 'D');
  bro(35.3, 'M', { lean: -.1 }); bro(35.5, 'D');
  bro(35.75, 'M', { x: side.M * .30, sa: 50, lean: .2 }); bro(35.75, 'D', { x: side.D * .30, sa: 50, lean: .2 });
  bro(36.2, 'M'); bro(36.2, 'D'); clashes.push([35.75, 'M']);
  /* up on the umbrella */
  { const a = D, b = M, sa = side.D, sb = side.M, up = { sa: 88, hfx: .06, hfy: .22, hbx: .06, hby: .18, lean: .05, nod: .1, ffx: .06, ffy: .02, fbx: -.02, fby: -.02 };
    key(a, 36.6, 'brolly', { ...up, x: sa * .36, f: -sa }); key(a, 37.3, 'brolly', { ...up, x: sa * .20, f: -sa });
    key(a, 38.0, 'brolly', { ...up, x: -sa * .10, f: -sa }); key(a, 38.8, 'brolly', { ...up, x: -sa * .36, f: -sa * .3 });
    key(a, 39.2, 'brolly', { x: -sa * .38, f: sa });
    key(b, 37.0, 'brolly', { x: sb * .33, f: -sb, nod: -.4 }); key(b, 37.7, 'duck', { x: sb * .06, f: -sb, sa: 150 });
    key(b, 38.3, 'duck', { x: -sb * .22, f: -sb, sa: 160 }); key(b, 38.9, 'brolly', { x: -sb * .38, f: sb * .7 }); key(b, 39.2, 'brolly', { x: -sb * .37, f: sb });
    jumps.D.push([36.6, 38.9, .36]); side = { M: -side.M, D: -side.D }; }
  bro(39.75, 'M', { x: side.M * .30, sa: 48, lean: .2 }); bro(39.75, 'D', { x: side.D * .30, sa: 48, lean: .2 }); clashes.push([39.75, 'D']);
  bro(40.2, 'M'); bro(40.2, 'D');
  bro(40.75, 'M', { x: side.M * .30, sa: 44, lean: .24 }); bro(40.75, 'D', { x: side.D * .30, sa: 44, lean: .24 }); clashes.push([40.75, 'M']);
  bro(41.3, 'M'); bro(41.3, 'D');
  swap(41.8, 43.4, 'M', .46);
  clash(44.0, 'D', 'strike', .9, .05); clash(45.0, 'M', 'low', .8, .08); clash(46.0, 'D', 'strike', .7, .1);
  swap(47.2, 49.2, 'D', .42);
  clash(50.2, 'M', 'strike', .5, .2); clash(51.4, 'D', 'low', .4, .25);
  /* nobody leaps any more: they walk round each other */
  { const mk = (a, s, t, d) => { key(a, t, 'lean3', { x: s * .40, f: -s, sa: -80 }); key(a, t + d * .33, 'lean3', { x: s * .18, f: -s }); key(a, t + d * .66, 'lean3', { x: -s * .18, f: -s }); key(a, t + d, 'lean3', { x: -s * .40, f: -s * .2 }); key(a, t + d + .4, 'lean3', { x: -s * .41, f: s }); };
    mk(M, side.M, 52.2, 1.7); mk(D, side.D, 52.4, 1.7); side = { M: -side.M, D: -side.D }; }
  const old = (t, w, p, o) => key(F[w], t, p, { x: side[w] * .40, f: -side[w], ...o });
  old(55.0, 'M', 'guard', { sa: 30, lean: .05 }); old(55.0, 'D', 'guard', { sa: 30, lean: .05 });
  old(55.5, 'M', 'guard', { x: side.M * .35, sa: 16, lean: .16 }); old(55.5, 'D', 'guard', { x: side.D * .35, sa: 16, lean: .16 }); clashes.push([55.5, 'M']);
  old(56.0, 'M', 'guard', { sa: 26, lean: .05 }); old(56.0, 'D', 'guard', { sa: 26, lean: .05 });
  old(56.5, 'M', 'guard', { x: side.M * .36, sa: 8, lean: .16 }); old(56.5, 'D', 'guard', { x: side.D * .36, sa: 8, lean: .16 }); clashes.push([56.5, 'D']);

  /* 4. the bench, back to back */
  old(57.2, 'M', 'lean3', { lean: .25, nod: .25 }); old(57.4, 'D', 'lean3', { lean: .25, nod: .25 });
  old(58.2, 'M', 'lean3', { f: 0, x: -.41 }); old(58.4, 'D', 'lean3', { f: 0, x: .41 });
  old(59.4, 'M', 'sitOld', { x: -.40, f: -1, pl: 1 }); old(59.6, 'D', 'sitOld', { x: .40, f: 1, pl: 1 });
  old(61.2, 'M', 'sitOld', { x: -.40, f: -1, pl: 1, nod: .2 });
  old(61.6, 'M', 'sitOld', { x: -.40, f: .3, pl: 1, nod: .05 }); old(62.0, 'M', 'sitOld', { x: -.40, f: 1, pl: 1, nod: 0 });
  old(62.8, 'M', 'sitOld', { x: -.40, f: 1, pl: 1, nod: .15 });
  /* he breaks it in half */
  old(63.4, 'M', 'sitOld', { x: -.36, f: 1, lean: .28, hfx: .25, hfy: -.14, hbx: .20, hby: -.17, nod: .25 });
  old(64.0, 'M', 'sitOld', { x: -.36, f: 1, lean: .20, hfx: .24, hfy: -.08, hbx: .19, hby: -.09, nod: .2 });
  old(64.6, 'M', 'sitOld', { x: -.36, f: 1, lean: .34, hfx: .27, hfy: -.12, hbx: .05, hby: -.12, nod: .15 });
  old(65.2, 'M', 'sitOld', { x: -.37, f: 1, lean: .08, hfx: .16, hfy: -.06, hbx: .06, hby: -.17, nod: 0 });
  const toastM = { x: -.47, f: 1, lean: .02, hfx: .30, hfy: -.01, hbx: .07, hby: -.18, nod: -.02 };
  old(66.0, 'M', 'sitOld', toastM); old(T1, 'M', 'sitOld', toastM);
  old(67.2, 'D', 'sitOld', { x: .44, f: 1, pl: 1 });
  old(67.8, 'D', 'sitOld', { x: .44, f: .3, pl: 1, nod: 0 }); old(68.4, 'D', 'sitOld', { x: .44, f: .3, pl: 1, nod: 0 });
  old(69.0, 'D', 'sitOld', { x: .44, f: 1, pl: 1, nod: -.12 });
  old(72.15, 'D', 'sitOld', { x: .45, f: 1, pl: 1, nod: .05 });
  /* too late */
  old(72.35, 'D', 'sitOld', { x: .46, f: -.7, pl: 1, nod: .05 }); old(72.45, 'D', 'sitOld', { x: .46, f: -1, pl: .7, nod: .22 });
  old(72.70, 'D', 'sitOld', { x: .43, f: -1, lean: .24, hfx: .22, hfy: -.12, nod: .3 });
  old(72.85, 'D', 'sitOld', { x: .45, f: -1, lean: .10, hfx: .20, hfy: -.06, nod: .1 });
  const toastD = { x: .47, f: -1, lean: .02, hfx: .28, hfy: -.02, hbx: .07, hby: -.18, nod: -.02 };
  old(73.10, 'D', 'sitOld', toastD); old(T1, 'D', 'sitOld', toastD);

  /* slow channels */
  const S = {
    M: { s: track([[T0, .05], [-1, .06], [1.5, .46], [4.5, .74], [9, .80], [20, .84], [26, .94], [33, 1.05], [44, 1.05], [58, .99], [T1, .99]]),
         kid: track([[21, 1], [32, 0]]), old: track([[43, 0], [57, 1]]), umb: track([[33.9, 0], [34.6, 1], [41.4, 1], [41.9, 0]]),
         hook: track([[42, 0], [48, 1]]), hat: track([[26, 0], [32, 1]]), grey: track([[41, 0], [56, 1]]),
         sl: track([[21.2, 0], [21.9, .42], [63.0, .42], [63.3, 0]]), gone: track([[71.3, 0], [72.2, 1]]),
         cross: track([[13, 0], [15.5, 1], [57, 1], [61.5, .7], [62.4, 0]]), shut: track([[18.4, 0], [18.7, 1], [20, 1], [20.6, 0]]) },
    D: { s: track([[T0, .05], [-.6, .06], [2.0, .50], [5, .82], [9, .88], [20, .92], [26, 1.03], [33, 1.15], [44, 1.15], [58, 1.07], [T1, 1.07]]),
         kid: track([[21, 1], [32, 0]]), old: track([[43, 0], [57, 1]]), umb: track([[33.9, 0], [34.6, 1], [41.4, 1], [41.9, 0]]),
         hook: track([[42, 0], [48, 1]]), hat: track([[26, 0], [32, 1]]), grey: track([[41, 0], [56, 1]]),
         sl: track([[21.4, 0], [22.1, .42], [72.5, .42], [72.65, 0]]), gone: () => 0,
         cross: track([[13, 0], [15.5, 1], [71, 1], [72.5, 0]]), shut: track([[18.4, 0], [18.7, 1], [20, 1], [20.6, 0]]) },
  };
  const chan = {};
  for (const w of ['M', 'D']) {
    F[w].sort((a, b) => a[0] - b[0]);
    chan[w] = {};
    for (const c of Object.keys(BASE)) {
      const ks = [];
      for (const [t, v] of F[w]) if (!ks.length || t > ks[ks.length - 1][0] + 1e-4) ks.push([t, v[c]]);
      chan[w][c] = track(ks);
    }
  }

  /* two-bone reach; returns [joint, end] */
  function reach(ax, ay, tx, ty, l1, l2, bend) {
    let dx = tx - ax, dy = ty - ay, d = Math.hypot(dx, dy) || 1e-5;
    const m = (l1 + l2) * .995;
    if (d > m) { tx = ax + dx / d * m; ty = ay + dy / d * m; dx = tx - ax; dy = ty - ay; d = m; }
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    return [ax + dx / d * a - dy / d * h * bend, ay + dy / d * a + dx / d * h * bend, tx, ty];
  }

  function figure(w, t) {
    const c = chan[w], s = S[w].s(t), k = {};
    for (const n in c) k[n] = c[n](t);
    const kid = S[w].kid(t), old = S[w].old(t), f = k.f;
    let jy = 0;
    for (const [a, b, h] of jumps[w]) if (t > a && t < b) { const u = (t - a) / (b - a); jy = h * 4 * u * (1 - u); }
    const fight = smooth(21.5, 23, t) * (1 - smooth(43, 57, t)), jig = (w === 'M' ? 0 : .5);
    const bob = -.018 * s * fight * Math.abs(Math.sin(Math.PI * (t / BEAT + jig) / 2));
    const breathe = .004 * s * Math.sin(t * 2.1 + jig * 3);
    const hx = k.x, hy = lerp(GROUND + (.345 - k.low) * s, SEAT + .062 * s, k.sit) + jy + bob;
    const lean = (k.lean + old * .24 * (1 - .35 * k.sit)) * f, tl = (.235 - .02 * old) * s;
    const cx = hx + Math.sin(lean) * tl, cy = hy + Math.cos(lean) * tl + breathe;
    const hr = .083 * s * (1 + .42 * kid) * (w === 'M' ? 1.06 : 1);
    const hl = lean * .55, nk = .052 * s + hr;
    const hdx = cx + Math.sin(hl) * nk + .03 * s * f * (1 + old), hdy = cy + Math.cos(hl) * nk;
    const nod = -(k.nod + .06 * old) * f;
    /* kids swing their legs */
    const sw = kid * k.sit * .05, la = Math.sin(t * 3.3 + jig * 4) * sw, lb = Math.sin(t * 3.3 + 2.4 + jig * 4) * sw;
    const step = (c.x(t + .04) - c.x(t - .04)) / .08, st = clamp(Math.abs(step) * .5) * (jy > 0 ? 0 : 1) * (1 - k.sit) * .06;
    const ph = t * 9;
    const ff = reach(hx, hy, hx + f * (k.ffx + la) * s, GROUND + .022 * s + jy + (k.ffy + st * Math.max(0, Math.sin(ph))) * s, .18 * s, .18 * s, f >= 0 ? 1 : -1);
    const fb = reach(hx, hy, hx + f * (k.fbx + lb) * s, GROUND + .022 * s + jy + (k.fby + st * Math.max(0, -Math.sin(ph))) * s, .18 * s, .18 * s, f >= 0 ? 1 : -1);
    const shx = cx, shy = cy - .02 * s;
    const af = reach(shx, shy, cx + f * k.hfx * s, cy + k.hfy * s, .155 * s, .155 * s, f >= 0 ? -1 : 1);
    const ab = reach(shx, shy, cx + f * k.hbx * s, cy + k.hby * s, .155 * s, .155 * s, f >= 0 ? -1 : 1);
    const L = S[w].sl(t) * s, sa = k.sa * Math.PI / 180, dx = Math.cos(sa) * (f >= 0 ? 1 : -1) * Math.max(.25, Math.abs(f)), dy = Math.sin(sa);
    let bx = af[2] + dx * L, by = af[3] + dy * L;
    if (L > 0) { bx = lerp(bx, af[2] + f * .05 * s, k.pl); by = lerp(by, GROUND + .012, k.pl); }
    const ex = L > 0 ? .05 * s : 0, sl = Math.hypot(bx - af[2], by - af[3]) || 1;
    const ax = af[2] - (bx - af[2]) / sl * ex, ay = af[3] - (by - af[3]) / sl * ex;
    return { hdx, hdy, nod: nod - hl * .6, hr, cx, cy, hx, hy, af, ab, ff, fb, ax, ay, bx, by, f, s, umb: S[w].umb(t), hook: S[w].hook(t) * (L > 0 ? 1 : 0),
             kid, old, gone: S[w].gone(t), cross: S[w].cross(t), shut: S[w].shut(t), hat: S[w].hat(t), grey: S[w].grey(t) };
  }

  /* The burger: [t, x, y, how high it flies before the next key, turns before the next key] */
  const by0 = SEAT + .062;
  const BK = [[T0, 0, 1.3, 0, 0], [6.6, 0, 1.2, 0, 0], [8.0, 0, by0, .10, 0], [8.35, 0, by0, .03, 0], [8.55, 0, by0, 0, 0], [10.2, 0, by0, 0, 0],
    [10.5, -.03, by0 + .02, 0, 0], [11.0, .03, by0 + .02, 0, 0], [11.5, -.05, by0 + .03, 0, 0], [12, .05, by0 + .05, 0, 0], [12.5, -.05, by0 + .07, 0, 0], [13, .06, by0 + .09, 0, 0], [13.5, -.06, by0 + .10, 0, 0], [14.0, 0, by0 + .11, 0, 1],
    [16.2, 0, .60, .06, 0], [19.0, 0, .60, 0, 1], [20.6, 0, by0, .05, 0], [20.9, 0, by0, 0, 0], [25.0, 0, by0, .85, 1], [26.6, .06, by0, .04, 0], [27, .06, by0, 0, 0],
    [30.0, .06, by0, .62, 1], [31.0, -.10, .34, 0, 0], [31.9, -.44, -.12, 0, 0], [32.5, -.30, -.10, .46, 2], [34.8, 0, .42, .26, 1], [35.75, 0, .42, .30, -1], [37.0, .46, .16, .24, 1], [38.4, .55, .05, .5, -1], [39.75, 0, .42, .28, 1], [40.75, 0, .42, .32, 1],
    [42.6, -.1, by0, .05, 0], [43, -.1, by0, 0, 0], [45.0, -.1, by0, .72, 1], [46.6, .06, by0, .04, 0], [47, .06, by0, 0, 0], [51.4, .06, by0, .45, 1], [52.9, 0, by0, .03, 0], [53.3, 0, by0, 0, 0], [T1, 0, by0, 0, 0]];
  function flight(t) {
    let i = 0; while (i < BK.length - 2 && t >= BK[i + 1][0]) i++;
    const a = BK[i], b = BK[i + 1], u = clamp((t - a[0]) / (b[0] - a[0]));
    const fall = a[0] === 6.6 ? u * u : a[0] === 14 ? 1 - (1 - u) * (1 - u) : a[0] === 19 ? u * u : a[3] ? u : u * u * (3 - 2 * u);
    let turn = 0; for (let j = 0; j < i; j++) turn += BK[j][4];
    return [lerp(a[1], b[1], a[3] ? u : fall), lerp(a[2], b[2], fall) + a[3] * 4 * u * (1 - u), (turn + a[4] * u) * Math.PI * 2];
  }
  const stretch = t => t > 10.3 && t < 14 ? 1 + .16 * smooth(10.3, 13.8, t) * (1 + .3 * Math.sin(t * Math.PI * 4)) : 1;
  const land = t => { let q = 0; for (const b of [8, 20.6, 26.6, 42.6, 46.6, 52.9]) if (t > b - .02 && t < b + .5) q = Math.max(q, Math.exp(-(t - b) * 9) * Math.cos((t - b) * 22)); return q; };
  const attachA = track([[64.1, 0], [64.7, 1], [T1, 1]]), attachB = track([[72.62, 0], [72.74, 1], [T1, 1]]), last = track([[72.40, 0], [72.72, 1]]);
  const split = track([[63.8, 0], [64.6, 1], [T1, 1]]);
  function burger(t, m, d) {
    const [x, y, a] = flight(t), st = stretch(t), q = land(t), lift = smooth(63.5, 63.9, t) * (1 - smooth(64.3, 64.9, t)) * .06;
    const sx = st * (1 + .16 * q), sy = (1 / Math.sqrt(st)) * (1 - .2 * q), sp = split(t), wA = attachA(t), wB = attachB(t);
    const bx = lerp(x + .20 * sp, d.af[2] - .115, wB), byy = lerp(y + lift, d.af[3] + .068, wB);
    const ax = lerp(x - .03 * sp, m.af[2] + .045, wA), ay = lerp(y + lift, m.af[3] + .068, wA);
    return { A: [ax + .035 * sp, ay, a + .12 * sp, 1 - last(t)], B: [bx - .035 * sp, byy, a - .12 * sp, 1], q: [sx, sy, sp, 0] };
  }

  /* sky: turns per film second, integrated so the helix never kinks. Noon is at the punch;
     the two rates are solved so the sun is low on Murray's side at the toast and the moon is up on Dale's. */
  const SPIN_A = .2215, SPIN_B = .14;
  const spin = track([[T0, .09], [20, .09], [26, SPIN_A], [43, SPIN_A], [58, .10], [62, .02], [69.5, .02], [71, SPIN_B], [74.5, SPIN_B], [76, .01], [T1, .01]]);
  const skyA = new Float64Array(NF); { let a = 0; for (let i = 1; i < NF; i++) { a += spin(T0 + i / FPS) / FPS; skyA[i] = a; } const n = skyA[Math.round((18.5 - T0) * FPS)]; for (let i = 0; i < NF; i++) skyA[i] = Math.PI / 2 - (skyA[i] - n) * Math.PI * 2; }
  const rain = track([[33.6, 0], [35, 1], [40.6, 1], [42, 0]]), leaf = track([[57.5, 0], [60, 1], [71.0, 1], [72.2, 0]]), snow = track([[71.7, 0], [73.0, 1], [T1, 1]]);
  const drift = track([[72.0, 0], [73.6, .7], [T1, 1]]), cane = track([[62.9, 0], [63.3, 1], [T1, 1]]), autumn = track([[54, 0], [62, 1], [T1, 1]]), dusk = track([[70.2, 0], [71.8, 1], [T1, 1]]);

  const data = new Float32Array(NF * ROWS * 4), at = [];
  for (let i = 0; i < NF; i++) {
    const t = T0 + i / FPS, m = figure('M', t), d = figure('D', t), b = burger(t, m, d);
    const put = (r, v) => { for (let j = 0; j < 4; j++) data[(r * NF + i) * 4 + j] = v[j]; };
    [m, d].forEach((g, n) => {
      const r = n * 10;
      put(r, [g.hdx, g.hdy, g.nod, g.hr]); put(r + 1, [g.cx, g.cy, g.hx, g.hy]);
      put(r + 2, g.af); put(r + 3, g.ab); put(r + 4, g.ff); put(r + 5, g.fb);
      put(r + 6, [g.ax, g.ay, g.bx, g.by]); put(r + 7, [g.f, g.s, g.umb, g.hook]);
      put(r + 8, [g.kid, g.old, g.gone, g.cross]); put(r + 9, [g.shut, g.hat, g.grey, 0]);
    });
    put(20, b.A); put(21, b.B); put(22, [b.q[0], b.q[1], b.q[2], cane(t)]);
    /* the sky angle goes in as a vector so it can be interpolated */
    put(23, [Math.cos(skyA[i]), Math.sin(skyA[i]), rain(t), leaf(t)]); put(24, [snow(t), drift(t), autumn(t), dusk(t)]);
    at.push([m.cx, d.cx]);
  }
  /* where each of them is, left to right */
  const who = (t, n) => { const i = clamp(Math.round((t - T0) * FPS), 0, NF - 1); return at[i][n]; };

  /* What the calendar says at film second t. */
  const day = (y, mo, d, h = 12, mi = 0, s = 0) => Date.UTC(y, mo - 1, d, h, mi, s);
  const CAL = [[T0, day(1948, 1, 1)], [-1, day(1949, 11, 2)], [4, day(1957, 5, 1)], [6, day(1958, 8, 14, 14, 50)], [8, day(1958, 8, 14, 15, 2)], [14, day(1958, 8, 14, 15, 6, 40)],
    [15, day(1958, 8, 14, 15, 6, 48)], [20.4, day(1958, 8, 14, 15, 6, 53)], [21, day(1958, 8, 14, 15, 30)], [23, day(1958, 9, 6)], [26, day(1961, 6, 1)], [34, day(1977, 10, 3)], [43, day(1994, 3, 9)],
    [57, day(2015, 9, 1)], [60, day(2017, 10, 2)], [66, day(2019, 10, 12)], [71.3, day(2019, 11, 3)], [72.2, day(2020, 1, 20)], [73.1, day(2021, 12, 1)], [75.5, day(2023, 12, 9)], [T1, day(2031, 1, 1)]];
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function when(t) {
    t = clamp(t, T0, T1);
    let i = 0; while (i < CAL.length - 2 && t >= CAL[i + 1][0]) i++;
    const a = CAL[i], b = CAL[i + 1], ms = lerp(a[1], b[1], (t - a[0]) / (b[0] - a[0])), d = new Date(ms), rate = (b[1] - a[1]) / (b[0] - a[0]);
    const p = n => String(n).padStart(2, '0');
    const date = `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
    if (rate < 2000) return { ms, text: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}.${Math.floor(d.getUTCMilliseconds() / 100)}`, fine: true };
    if (rate < 6e5) return { ms, text: `14 August 1958, ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`, fine: true };
    return { ms, text: date, fine: false };
  }

  return { T0, T1, FPS, NF, ROWS, GROUND, SEAT, data, who, when, clashes, clamp, lerp, smooth, track };
})();
