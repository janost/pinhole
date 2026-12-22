// The ceiling. One 4096px disc, drawn as seen by somebody standing in the middle of the floor and looking
// straight up: distance from the centre is the angle from the zenith (rim = SPAN degrees), so every ring stays
// a ring from that one spot. Figures stand with their feet to the rim.
// Motifs follow the painted wooden synagogues (Gwozdziec, Chodorow): three hares, the zodiac without any human
// figure, the leopard, eagle, deer and lion, elephants with towers, vines.
(function () {
  'use strict';
  const SPAN = 105;
  const INK = '#1d1611', BONE = '#ecdcbb', CREAM = '#f5e8c8', VERM = '#c8371b', OXIDE = '#8a2416', OCHRE = '#d88f22',
    GOLD = '#f0b93c', TEAL = '#1f8a80', GREEN = '#4d8142', BLUE = '#2f62a8', NIGHT = '#1a3768', ROSE = '#dd8468', BROWN = '#80471f';
  const TAU = Math.PI * 2;

  let c, S, K; // context, size, px per degree
  let rs = 7;
  const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };

  // ---- shapes ----------------------------------------------------------------------------------------------
  // A limb is a spline with a half-width at every point. All animals are built from limbs.
  function limb(pts, closedEnds) {
    const L = [], R = [], n = pts.length, st = 9;
    const at = i => pts[Math.max(0, Math.min(n - 1, i))];
    const cr = (a, b, d, e, t) => 0.5 * ((2 * b) + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (-a + 3 * b - 3 * d + e) * t * t * t);
    const line = [];
    for (let i = 0; i < n - 1; i++) for (let s = 0; s < st + (i === n - 2 ? 1 : 0); s++) {
      const t = s / st, a = at(i - 1), b = at(i), d = at(i + 1), e = at(i + 2);
      line.push([cr(a[0], b[0], d[0], e[0], t), cr(a[1], b[1], d[1], e[1], t), Math.max(0.002, cr(a[2], b[2], d[2], e[2], t))]);
    }
    const m = line.length;
    let a0, a1;
    for (let i = 0; i < m; i++) {
      const p = line[Math.max(0, i - 1)], q = line[Math.min(m - 1, i + 1)], o = line[i];
      const a = Math.atan2(q[1] - p[1], q[0] - p[0]);
      if (!i) a0 = a; a1 = a;
      L.push([o[0] + Math.sin(a) * o[2], o[1] - Math.cos(a) * o[2]]);
      R.push([o[0] - Math.sin(a) * o[2], o[1] + Math.cos(a) * o[2]]);
    }
    const p = new Path2D();
    p.moveTo(L[0][0], L[0][1]);
    for (const q of L) p.lineTo(q[0], q[1]);
    const e = line[m - 1], b = line[0];
    if (closedEnds !== false) p.arc(e[0], e[1], e[2], a1 - Math.PI / 2, a1 + Math.PI / 2);
    for (let i = m - 1; i >= 0; i--) p.lineTo(R[i][0], R[i][1]);
    if (closedEnds !== false) p.arc(b[0], b[1], b[2], a0 + Math.PI / 2, a0 + Math.PI * 1.5);
    p.closePath();
    return p;
  }
  const disc = (x, y, r, ry, rot) => { const p = new Path2D(); p.ellipse(x, y, r, ry || r, rot || 0, 0, TAU); return p; };
  const poly = (pts) => { const p = new Path2D(); pts.forEach((q, i) => i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1])); p.closePath(); return p; };
  // Outline the union of parts, then flood them.
  function fig(parts, col, lw, pattern) {
    c.lineJoin = c.lineCap = 'round';
    c.strokeStyle = INK; c.lineWidth = lw * 2;
    for (const p of parts) c.stroke(p);
    c.fillStyle = col;
    for (const p of parts) c.fill(p);
    if (pattern) {
      c.save();
      const u = new Path2D(); for (const p of parts) u.addPath(p);
      c.clip(u); pattern(); c.restore();
    }
  }
  const line = (pts, w, col) => { c.strokeStyle = col || INK; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke(); };
  const curve = (x0, y0, x1, y1, x2, y2, w, col) => { c.strokeStyle = col || INK; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(x1, y1, x2, y2); c.stroke(); };
  const dot = (x, y, r, col) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  const eye = (x, y, r) => { dot(x, y, r * 1.75, INK); dot(x, y, r * 1.35, CREAM); dot(x + r * 0.25, y, r * 0.72, INK); };
  const spots = (x0, y0, x1, y1, step, r, col) => { let k = 0; for (let y = y0; y < y1; y += step * 0.8, k++) for (let x = x0 + (k & 1) * step / 2; x < x1; x += step) dot(x + (rnd() - .5) * step * .25, y + (rnd() - .5) * step * .25, r * (0.75 + rnd() * .5), col); };
  function petals(x, y, n, r, w, col, rot, stroke) {
    for (let i = 0; i < n; i++) {
      c.save(); c.translate(x, y); c.rotate((rot || 0) + i * TAU / n);
      c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(w, -r * .35, w, -r * .95, 0, -r); c.bezierCurveTo(-w, -r * .95, -w, -r * .35, 0, 0);
      c.fillStyle = col; c.fill(); if (stroke) { c.lineWidth = stroke; c.strokeStyle = INK; c.stroke(); } c.restore();
    }
  }
  function rosette(x, y, r, a, b, d) {
    petals(x, y, 8, r, r * .36, a, 0, r * .05); petals(x, y, 8, r * .68, r * .22, b, Math.PI / 8, r * .04);
    dot(x, y, r * .25, INK); dot(x, y, r * .2, d); for (let i = 0; i < 6; i++) dot(x + Math.cos(i * TAU / 6) * r * .11, y + Math.sin(i * TAU / 6) * r * .11, r * .025, INK);
  }
  function tulip(x, y, r, a, b, rot) {
    c.save(); c.translate(x, y); c.rotate(rot || 0); c.lineWidth = r * .07; c.strokeStyle = INK;
    const side = s => { c.beginPath(); c.moveTo(0, r * .5); c.bezierCurveTo(s * r * .85, r * .5, s * r * .75, -r * .2, s * r * .6, -r * .75); c.bezierCurveTo(s * r * .3, -r * .5, s * r * .1, -r * .2, 0, r * .5); c.fillStyle = a; c.fill(); c.stroke(); };
    side(1); side(-1);
    c.beginPath(); c.moveTo(0, r * .5); c.bezierCurveTo(r * .42, r * .1, r * .3, -r * .5, 0, -r * .95); c.bezierCurveTo(-r * .3, -r * .5, -r * .42, r * .1, 0, r * .5); c.fillStyle = b; c.fill(); c.stroke();
    c.restore();
  }
  function leaf(x, y, l, w, rot, col) {
    c.save(); c.translate(x, y); c.rotate(rot); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(l * .45, -w, l, 0); c.quadraticCurveTo(l * .45, w, 0, 0);
    c.fillStyle = col; c.fill(); c.lineWidth = l * .08; c.strokeStyle = INK; c.stroke(); c.lineWidth *= .7; c.beginPath(); c.moveTo(l * .1, 0); c.lineTo(l * .8, 0); c.stroke(); c.restore();
  }

  // ---- animals, all facing right in a box of roughly -1..1 with the ground at y = .8 -------------------------
  const hoofLeg = (x, y, k, f, w) => limb([[x, y, w * 1.7], [x + k * .5, y + .3, w], [x + k, y + .52, w * .72], [x + k + f, y + .74, w * .8]]);
  const A = {
    ram(col) {
      fig([hoofLeg(-.42, .08, .03, -.04, .06), hoofLeg(.36, .08, -.03, .03, .06)], BROWN, .035);
      fig([limb([[-.5, -.02, .25], [-.1, .0, .27], [.32, -.06, .25]]), limb([[.28, -.12, .2], [.52, -.4, .15]]), limb([[.5, -.47, .14], [.82, -.34, .075]]),
        hoofLeg(-.55, .1, -.02, .04, .065), hoofLeg(.24, .1, .05, .03, .065), limb([[-.72, -.12, .05], [-.86, .08, .08], [-.84, .26, .04]])], col, .035, () => {
        c.strokeStyle = INK; c.lineWidth = .02;
        for (let y = -.3, k = 0; y < .24; y += .1, k++) for (let x = -.8 + (k & 1) * .075; x < .44; x += .15) { c.beginPath(); c.arc(x, y, .07, 0, Math.PI); c.stroke(); }
      });
      fig([limb([[.42, -.6, .085], [.26, -.62, .085], [.18, -.42, .08], [.3, -.27, .07], [.46, -.34, .055], [.42, -.46, .03]])], GOLD, .03, () => { for (let i = 0; i < 12; i++) { const a = i * .5; line([[.33, -.44], [.33 + Math.cos(a) * .4, -.44 + Math.sin(a) * .4]], .014); } });
      eye(.6, -.47, .035); line([[.8, -.31], [.86, -.3]], .025);
    },
    bull(col) {
      fig([hoofLeg(-.42, .08, .05, -.05, .07), hoofLeg(.4, .1, .12, -.1, .07)], OXIDE, .035);
      fig([limb([[-.55, -.08, .24], [-.1, -.02, .25], [.34, -.12, .32]]), limb([[.36, -.18, .27], [.66, -.18, .17]]), limb([[.66, -.2, .16], [.9, .06, .1]]),
        hoofLeg(-.58, .06, -.03, .02, .08), hoofLeg(.26, .12, .02, .02, .08)], col, .035, () => { spots(-.8, -.34, .5, .2, .24, .05, CREAM); });
      fig([limb([[-.76, -.18, .035], [-.92, -.4, .03], [-.7, -.6, .03], [-.54, -.5, .06], [-.46, -.44, .02]])], col, .03);
      fig([limb([[.6, -.36, .06], [.56, -.6, .05], [.72, -.74, .015]]), limb([[.76, -.32, .06], [.94, -.44, .05], [.96, -.64, .015]])], CREAM, .03);
      fig([limb([[.54, -.3, .03], [.42, -.42, .06], [.32, -.4, .02]])], col, .025);
      eye(.74, -.15, .035); dot(.93, .06, .022, INK); curve(.86, .15, .92, .17, .96, .12, .022);
    },
    birds() {
      for (const s of [-1, 1]) { c.save(); c.scale(s, 1); c.translate(.46, 0); c.scale(-.62, .62); A.dove(s > 0 ? TEAL : VERM); c.restore(); }
      curve(0, .74, .03, .2, 0, -.5, .05, GREEN); for (const s of [-1, 1]) { leaf(0, .1, .24, .09, s > 0 ? -.6 : Math.PI + .6, GREEN); leaf(0, -.2, .2, .08, s > 0 ? -.7 : Math.PI + .7, GREEN); }
      tulip(0, -.62, .22, VERM, GOLD);
    },
    dove(col) {
      line([[-.02, .34], [-.02, .78], [.12, .78]], .05); line([[.16, .34], [.18, .78], [.32, .78]], .05);
      fig([limb([[-.75, .3, .03], [-.95, .42, .12], [-1.15, .5, .16]]), limb([[-.8, .3, .07], [-.3, .12, .26], [.2, .02, .3], [.42, -.3, .16], [.5, -.52, .14]])], col, .04, () => spots(.0, -.2, .6, .4, .13, .025, CREAM));
      fig([limb([[.12, -.08, .15], [-.25, .06, .16], [-.72, .22, .04]])], GOLD, .035, () => { for (let i = 0; i < 6; i++) curve(-.7 + i * .15, -.1, -.6 + i * .15, .1, -.72 + i * .15, .32, .022); });
      fig([poly([[.62, -.6], [.86, -.52], [.62, -.45]])], OCHRE, .03); eye(.53, -.56, .035);
    },
    crab(col) {
      for (const s of [-1, 1]) {
        c.save(); c.scale(s, 1);
        for (let i = 0; i < 4; i++) fig([limb([[.3, .05 + i * .11, .06], [.62, -.1 + i * .2, .05], [.84, .12 + i * .2, .02]])], col, .028);
        fig([limb([[.26, -.18, .07], [.56, -.3, .07], [.5, -.58, .09]])], col, .03);
        fig([limb([[.48, -.6, .1], [.34, -.78, .08], [.3, -.92, .02]]), limb([[.52, -.6, .1], [.68, -.76, .07], [.56, -.94, .02]])], col, .03);
        c.restore();
      }
      fig([disc(0, .12, .46, .38)], col, .035, () => { for (let r = .1; r < .4; r += .1) { c.strokeStyle = INK; c.lineWidth = .02; c.beginPath(); c.ellipse(0, .16, r * 1.2, r, 0, 0, TAU); c.stroke(); } spots(-.5, -.3, .5, .5, .17, .025, GOLD); });
      for (const s of [-1, 1]) { line([[s * .12, -.24], [s * .14, -.38]], .035); eye(s * .14, -.42, .04); }
    },
    lion(col) {
      fig([limb([[-.4, .1, .11], [-.34, .4, .07], [-.42, .66, .055], [-.3, .76, .055]]), limb([[.4, .1, .1], [.62, .24, .065], [.78, .42, .055], [.92, .4, .05]])], BROWN, .035);
      fig([limb([[-.68, -.06, .035], [-.94, -.22, .032], [-.8, -.5, .03], [-.96, -.72, .035]]), limb([[-.96, -.7, .05], [-.98, -.86, .09], [-.84, -.96, .02]])], col, .035);
      fig([limb([[-.55, -.02, .21], [-.1, -.02, .17], [.32, -.12, .24]]), limb([[-.55, .06, .16], [-.62, .34, .08], [-.72, .62, .06], [-.56, .76, .06]]), limb([[.28, .08, .13], [.3, .4, .075], [.26, .66, .06], [.42, .76, .06]])], col, .035, () => { for (let i = 0; i < 6; i++) curve(-.62 + i * .14, -.3, -.54 + i * .14, -.18, -.6 + i * .14, -.08, .02); });
      petals(.46, -.36, 14, .44, .12, OXIDE, 0, .022); petals(.46, -.36, 14, .34, .09, VERM, TAU / 28, .018);
      for (const s of [-1, 1]) fig([disc(.46 + s * .19, -.56, .07)], col, .025);
      fig([disc(.46, -.36, .23, .24)], col, .03); eye(.37, -.42, .032); eye(.56, -.42, .032);
      curve(.32, -.49, .37, -.53, .43, -.48, .022); curve(.5, -.48, .56, -.53, .61, -.49, .022);
      fig([poly([[.4, -.31], [.53, -.31], [.465, -.24]])], INK, .012); curve(.465, -.24, .44, -.17, .36, -.2, .022); curve(.465, -.24, .49, -.17, .57, -.2, .022);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) line([[.465 + s * .09, -.27 + i * .025], [.465 + s * .27, -.3 + i * .05]], .012);
    },
    leopard(col) {
      A.cat(col, () => { for (let i = 0; i < 60; i++) { const x = -.95 + rnd() * 1.9, y = -.7 + rnd() * 1.4; dot(x, y, .038, INK); dot(x + .006, y, .018, VERM); } });
    },
    cat(col, pat) {
      fig([limb([[-.42, .06, .1], [-.3, .36, .06], [-.4, .64, .045], [-.28, .76, .05]]), limb([[.36, .04, .1], [.56, .3, .06], [.66, .56, .045], [.8, .62, .045]])], BROWN, .035, pat);
      fig([limb([[-.64, -.1, .05], [-.9, -.06, .04], [-1.0, -.36, .038], [-.78, -.56, .036], [-.88, -.78, .04]]), limb([[-.56, -.02, .2], [-.1, -.0, .16], [.32, -.1, .21]]), limb([[.3, -.14, .17], [.52, -.36, .13]]),
        limb([[.52, -.42, .16], [.72, -.34, .11]]), limb([[-.56, .06, .15], [-.64, .34, .07], [-.76, .62, .05], [-.6, .76, .055]]), limb([[.26, .06, .12], [.24, .4, .065], [.16, .66, .05], [.32, .76, .055]]),
        limb([[.44, -.55, .06], [.4, -.66, .03]]), limb([[.58, -.56, .06], [.6, -.67, .03]])], col, .035, pat);
      eye(.6, -.45, .035); fig([disc(.82, -.37, .035)], INK, .01); curve(.8, -.3, .74, -.24, .66, -.26, .022);
      for (let i = 0; i < 3; i++) line([[.76, -.32 + i * .02], [.98, -.36 + i * .06]], .012);
    },
    hand(col, x, y, r, rot, grip) { // a hand from the clouds: the painters' way round drawing a person
      c.save(); c.translate(x, y); c.rotate(rot); c.scale(r, r);
      fig([limb([[-1.05, 0, .3], [-.6, 0, .25], [-.45, 0, .22]])], VERM, .05, () => { for (let i = 0; i < 7; i++) line([[-1.2 + i * .13, -.4], [-1.2 + i * .13, .4]], .03, GOLD); });
      fig([limb([[-.42, 0, .19], [0, 0, .26], [.12, 0, .24]])], col, .045);
      for (let i = 0; i < 4; i++) { const yy = -.18 + i * .125; fig([grip ? limb([[.1, yy, .075], [.36, yy, .07], [.42, yy + .02, .06], [.26, yy + .03, .055]]) : limb([[.1, yy, .075], [.4, yy * 1.25, .065], [.6 - Math.abs(i - 1.4) * .06, yy * 1.4, .05]])], col, .035); }
      fig([limb([[-.12, -.2, .08], [.06, -.4, .07], [.24, -.44, .055]])], col, .035);
      c.restore();
    },
    maiden() { // Virgo
      curve(-.05, .3, .12, -.1, .02, -.42, .05, GREEN); curve(.0, .1, .32, -.08, .44, -.3, .045, GREEN); curve(-.02, .1, -.3, -.1, -.42, -.34, .045, GREEN);
      leaf(.05, .0, .24, .08, -.4, GREEN); leaf(-.02, .02, .24, .08, Math.PI + .4, GREEN);
      rosette(.02, -.62, .3, VERM, GOLD, CREAM); tulip(.52, -.46, .24, ROSE, VERM, .5); tulip(-.5, -.5, .24, GOLD, VERM, -.5);
      A.hand(CREAM, .1, .42, .62, -.12, true);
    },
    scales() {
      A.hand(CREAM, .1, -.66, .42, 0, true);
      fig([limb([[.18, -.56, .03], [.18, -.36, .03]])], GOLD, .025); fig([limb([[-.66, -.3, .035], [0, -.4, .05], [.66, -.3, .035]])], GOLD, .03); fig([disc(.0, -.4, .07)], VERM, .025);
      for (const s of [-1, 1]) { const x = s * .64; line([[x, -.28], [x - .26, .3]], .02); line([[x, -.28], [x + .26, .3]], .02); line([[x, -.28], [x, .3]], .02);
        c.beginPath(); c.arc(x, .28, .3, 0, Math.PI); c.closePath(); c.fillStyle = s > 0 ? VERM : TEAL; c.fill(); c.strokeStyle = INK; c.lineWidth = .05; c.stroke(); for (let i = 0; i < 4; i++) dot(x - .17 + i * .115, .38, .03, GOLD); }
      fig([poly([[-.1, .72], [.1, .72], [0, .5]])], GOLD, .03);
    },
    scorpion(col) {
      for (const s of [-1, 1]) { c.save(); c.scale(s, 1); for (let i = 0; i < 4; i++) line([[.12, -.12 + i * .15], [.44, -.24 + i * .17], [.54, -.04 + i * .17]], .045);
        fig([limb([[.12, -.36, .05], [.4, -.42, .055], [.42, -.66, .07]]), limb([[.42, -.66, .08], [.3, -.84, .05], [.32, -.94, .015]]), limb([[.44, -.66, .07], [.58, -.8, .05], [.5, -.95, .015]])], col, .03); c.restore(); }
      fig([limb([[0, .4, .1], [.06, .66, .085], [.3, .82, .075], [.58, .72, .07], [.68, .46, .065], [.56, .28, .055]]), limb([[.56, .28, .07], [.46, .16, .045], [.5, .04, .01]])], col, .032, () => { for (let i = 0; i < 9; i++) line([[-.1 + i * .1, .3], [-.02 + i * .1, 1]], .018); });
      fig([limb([[0, -.4, .14], [0, -.1, .23], [0, .36, .13]])], col, .035, () => { for (let i = 0; i < 6; i++) curve(-.3, -.22 + i * .12, 0, -.12 + i * .12, .3, -.22 + i * .12, .024); });
      eye(-.06, -.4, .03); eye(.07, -.4, .03);
    },
    bow() { // Sagittarius
      c.lineCap = 'round'; for (const [w, k] of [[.13, INK], [.075, GOLD]]) { c.strokeStyle = k; c.lineWidth = w; c.beginPath(); c.moveTo(.12, -.86); c.bezierCurveTo(.3, -.5, .66, -.36, .62, 0); c.bezierCurveTo(.66, .36, .3, .5, .12, .86); c.stroke(); }
      line([[.12, -.86], [-.34, 0], [.12, .86]], .025); line([[-.36, 0], [.86, 0]], .06); line([[-.36, 0], [.86, 0]], .03, CREAM);
      fig([poly([[.82, -.12], [1.04, 0], [.82, .12]])], VERM, .03);
      A.hand(CREAM, -.5, .0, .5, 0, true); A.hand(ROSE, .64, .2, .4, -1.45, true);
    },
    goat(col) {
      fig([limb([[-.36, .1, .09], [-.2, .4, .05], [-.32, .7, .045], [-.24, .8, .05]]), limb([[.34, -.06, .08], [.62, .02, .05], [.76, .22, .04], [.86, .2, .04]])], BROWN, .035);
      fig([limb([[-.5, .06, .2], [-.1, -.04, .18], [.26, -.24, .19]]), limb([[.24, -.28, .15], [.42, -.56, .1]]), limb([[.42, -.6, .11], [.7, -.48, .06]]), limb([[-.5, .14, .13], [-.56, .42, .06], [-.7, .68, .045], [-.6, .8, .05]]),
        limb([[.26, -.14, .1], [.48, .1, .055], [.46, .34, .042], [.58, .38, .042]]), limb([[-.66, -.02, .05], [-.8, -.14, .06], [-.84, -.26, .015]]), limb([[.34, -.6, .05], [.18, -.54, .05], [.12, -.44, .015]])], col, .035, () => spots(-.8, -.4, .4, .5, .17, .03, CREAM));
      fig([limb([[.42, -.7, .05], [.32, -.9, .045], [.04, -.98, .035], [-.16, -.82, .012]]), limb([[.52, -.7, .045], [.5, -.92, .04], [.26, -1.06, .03], [.06, -1.02, .01]])], GOLD, .028);
      fig([limb([[.6, -.42, .045], [.6, -.3, .035], [.54, -.18, .008]])], CREAM, .022); eye(.5, -.62, .032); dot(.74, -.5, .02, INK);
    },
    bucket() { // Aquarius: a well sweep and pail
      fig([limb([[-.72, .8, .06], [-.7, -.5, .045]])], BROWN, .032); fig([limb([[-.96, -.2, .06], [-.7, -.52, .045], [.42, -.92, .025]])], OCHRE, .03);
      line([[.42, -.9], [.3, -.26]], .03); curve(-.02, -.02, .3, -.52, .62, -.02, .04);
      fig([poly([[-.06, -.04], [.66, -.04], [.54, .52], [.06, .52]])], TEAL, .035, () => { for (let i = 0; i < 6; i++) line([[-.06 + i * .14, -.1], [.02 + i * .11, .6]], .018); line([[-.2, .1], [.8, .1]], .06, GOLD); line([[-.2, .38], [.8, .38]], .06, GOLD); });
      for (let i = 0; i < 5; i++) { const x = .0 + i * .15; fig([limb([[x, .6 + (i % 2) * .06, .008], [x, .72 + (i % 2) * .08, .035]])], BLUE, .016); }
      fig([disc(.3, -.04, .36, .07)], BLUE, .03); curve(.06, -.04, .3, .02, .54, -.04, .018, CREAM);
    },
    fish(col, col2) {
      fig([limb([[-.58, 0, .05], [-.82, -.16, .08], [-.96, -.3, .015]]), limb([[-.58, 0, .05], [-.82, .16, .08], [-.96, .3, .015]])], col2, .03);
      fig([limb([[-.2, -.18, .08], [.0, -.34, .06], [-.24, -.42, .01]]), limb([[.0, .2, .06], [-.1, .38, .04], [-.2, .4, .01]])], col2, .028);
      fig([limb([[-.6, 0, .05], [-.2, 0, .22], [.3, 0, .24], [.72, 0, .1]])], col, .035, () => { c.strokeStyle = INK; c.lineWidth = .018; for (let y = -.3, k = 0; y < .3; y += .09, k++) for (let x = -.7 + (k & 1) * .065; x < .34; x += .13) { c.beginPath(); c.arc(x, y, .075, -1.3, 1.3); c.stroke(); } });
      curve(.42, -.22, .3, 0, .42, .22, .028); eye(.56, -.06, .038); curve(.8, .02, .7, .05, .66, .03, .022);
    },
    fishes() {
      c.save(); c.translate(0, -.36); c.scale(.86, .86); A.fish(VERM, GOLD); c.restore(); c.save(); c.translate(0, .36); c.scale(-.86, .86); A.fish(TEAL, GOLD); c.restore();
      curve(.66, -.34, 1.02, 0, .8, .36, .025); curve(-.66, .36, -1.02, 0, -.8, -.36, .025);
    },
    stag(col) {
      const ant = s => { fig([limb([[.42, -.66, .035], [.3 + s, -.9, .032], [.12 + s, -1.06, .012]]), limb([[.36 + s * .5, -.8, .028], [.5 + s, -1.0, .01]]), limb([[.26 + s, -.95, .024], [.3 + s, -1.16, .01]]), limb([[.4 + s * .3, -.72, .026], [.58 + s, -.82, .01]])], CREAM, .024); };
      ant(-.1);
      fig([limb([[-.42, .04, .1], [-.62, .3, .05], [-.86, .42, .04], [-.96, .56, .035]]), limb([[.34, .02, .08], [.64, .14, .045], [.88, .06, .035], [.98, .14, .032]])], BROWN, .035);
      fig([limb([[-.5, -.04, .18], [-.1, -.02, .16], [.28, -.12, .18]]), limb([[.26, -.16, .14], [.42, -.46, .09]]), limb([[.42, -.52, .1], [.68, -.44, .05]]), limb([[-.5, .04, .13], [-.52, .32, .055], [-.78, .54, .04], [-.8, .7, .038]]),
        limb([[.26, .0, .1], [.44, .28, .05], [.68, .36, .036], [.76, .48, .034]]), limb([[-.66, -.12, .05], [-.78, -.24, .05], [-.76, -.36, .01]]), limb([[.34, -.56, .04], [.2, -.62, .045], [.12, -.58, .01]])], col, .035, () => spots(-.7, -.2, .4, .16, .14, .028, CREAM));
      ant(.04); eye(.5, -.55, .032); dot(.71, -.45, .022, INK);
    },
    unicorn(col) {
      fig([limb([[-.38, .08, .1], [-.26, .36, .055], [-.36, .64, .045], [-.28, .78, .055]]), limb([[.36, .02, .09], [.62, .1, .05], [.7, .32, .042], [.84, .32, .045]])], TEAL, .035);
      fig([limb([[-.62, -.12, .06], [-.86, .02, .09], [-.88, .36, .07], [-1.0, .52, .01]])], GOLD, .03, () => { for (let i = 0; i < 4; i++) curve(-.68 - i * .06, -.14, -.9 - i * .05, .1, -.84 - i * .06, .54, .016); });
      fig([limb([[-.5, -.02, .21], [-.1, -.02, .18], [.3, -.12, .21]]), limb([[.28, -.18, .17], [.42, -.52, .1]]), limb([[.42, -.56, .11], [.72, -.36, .065]]), limb([[-.52, .06, .14], [-.52, .36, .06], [-.66, .62, .046], [-.56, .78, .055]]), limb([[.28, .04, .11], [.34, .38, .055], [.26, .64, .045], [.36, .78, .055]])], col, .035);
      fig([limb([[.4, -.7, .04], [.24, -.62, .08], [.12, -.36, .09], [.0, -.22, .02]])], GOLD, .03, () => { for (let i = 0; i < 6; i++) curve(.44 - i * .06, -.76, .2 - i * .04, -.6, .1 - i * .05, -.1, .016); });
      fig([limb([[.52, -.68, .042], [.84, -1.08, .006]])], CREAM, .026, () => { for (let i = 0; i < 7; i++) line([[.46 + i * .055, -.72 - i * .06], [.6 + i * .05, -.7 - i * .06]], .016, VERM); });
      eye(.53, -.52, .032); dot(.75, -.33, .02, INK);
    },
    elephant(col) {
      fig([limb([[-.36, .2, .12], [-.36, .74, .1]]), limb([[.34, .2, .12], [.38, .74, .1]])], BROWN, .035);
      fig([limb([[-.4, .02, .32], [.0, .0, .34], [.32, -.02, .3]]), disc(.54, -.14, .27), limb([[.7, -.06, .12], [.88, .2, .085], [.86, .5, .065], [1.02, .62, .05], [1.08, .5, .035]]), limb([[-.52, .2, .15], [-.54, .74, .11]]), limb([[.16, .2, .14], [.16, .74, .11]]), limb([[-.7, -.02, .03], [-.86, .2, .025], [-.84, .4, .04]])], col, .035);
      fig([limb([[.68, .1, .045], [.86, .3, .035], [1.0, .3, .008]])], CREAM, .024); fig([disc(.36, -.1, .17, .24, .3)], ROSE, .03); curve(.32, -.24, .42, -.1, .32, .06, .02); eye(.62, -.2, .035);
      fig([poly([[-.56, -.24], [.2, -.24], [.24, .12], [-.6, .12]])], VERM, .03, () => { spots(-.6, -.2, .3, .14, .15, .035, GOLD); line([[-.7, .08], [.4, .08]], .04, GOLD); });
      fig([poly([[-.44, -.28], [.1, -.28], [.1, -.62], [-.44, -.62]])], BONE, .032, () => { for (let y = 0; y < 5; y++) line([[-.6, -.34 - y * .08], [.2, -.34 - y * .08]], .014); });
      fig([poly([[-.52, -.62], [.18, -.62], [-.17, -.96]])], VERM, .032); for (let i = 0; i < 3; i++) fig([limb([[-.34 + i * .17, -.36, .04], [-.34 + i * .17, -.48, .04]])], INK, .008); dot(-.17, -1.0, .05, GOLD);
    },
    eagle(col) {
      for (const s of [-1, 1]) { c.save(); c.scale(s, 1);
        for (let i = 0; i < 7; i++) { const a = -1.15 + i * .24; fig([limb([[.18, -.12, .06], [.18 + Math.cos(a) * .5, -.08 + Math.sin(a) * .5, .085], [.18 + Math.cos(a + .12) * .84, -.06 + Math.sin(a + .12) * .84, .02]])], i & 1 ? TEAL : VERM, .026); }
        fig([limb([[.1, -.24, .09], [.36, -.34, .11], [.52, -.52, .05]])], col, .03, () => spots(0, -.7, .7, 0, .1, .02, INK));
        line([[.12, .42], [.2, .72]], .07); for (let i = 0; i < 3; i++) line([[.2, .72], [.1 + i * .1, .84]], .04); c.restore(); }
      for (let i = -2; i <= 2; i++) fig([limb([[i * .05, .36, .06], [i * .12, .62, .075], [i * .18, .9, .02]])], i & 1 ? GOLD : col, .026);
      fig([limb([[0, -.28, .17], [0, .02, .22], [0, .4, .12]]), limb([[0, -.3, .11], [.02, -.56, .1], [.06, -.64, .12]])], col, .034, () => { c.strokeStyle = INK; c.lineWidth = .018; for (let y = -.3, k = 0; y < .5; y += .09, k++) for (let x = -.3 + (k & 1) * .06; x < .3; x += .12) { c.beginPath(); c.arc(x, y, .055, 0, Math.PI); c.stroke(); } });
      fig([limb([[.16, -.66, .06], [.3, -.62, .04], [.3, -.52, .008]])], GOLD, .024); eye(.08, -.68, .035);
      fig([poly([[-.12, -.76], [-.14, -.96], [-.02, -.84], [.05, -1.0], [.12, -.84], [.24, -.96], [.2, -.76]])], GOLD, .024);
    },
    squirrel(col) {
      fig([limb([[-.3, .62, .1], [-.66, .5, .18], [-.76, .06, .22], [-.56, -.4, .22], [-.2, -.66, .17], [-.06, -.42, .1], [-.2, -.3, .03]])], col, .035, () => { for (let i = 0; i < 16; i++) { const a = 2.2 + i * .28; curve(-.45, -.02, -.45 + Math.cos(a) * .3, Math.sin(a) * .4, -.45 + Math.cos(a + .25) * .75, Math.sin(a + .25) * .8, .018); } });
      fig([limb([[-.12, .5, .24], [.06, .16, .22], [.2, -.14, .16]]), limb([[.24, -.28, .17], [.5, -.18, .08]]), limb([[-.02, .6, .15], [.2, .72, .07], [.4, .74, .05]]), limb([[.16, .04, .08], [.42, .12, .055], [.52, -.0, .045]]), limb([[.18, -.42, .055], [.12, -.62, .015]]), limb([[.3, -.44, .05], [.3, -.62, .015]])], col, .035);
      fig([disc(.6, -.02, .1, .12)], GREEN, .026); fig([limb([[.5, -.1, .04], [.6, -.13, .05], [.7, -.1, .04]])], BROWN, .02); eye(.32, -.32, .035); dot(.57, -.19, .025, INK); fig([limb([[.0, .2, .06], [-.06, .46, .1]])], CREAM, .015);
    },
    peacock(col) {
      for (let i = 0; i < 9; i++) { const a = 2.5 + i * .2, x = -.2 + Math.cos(a) * .86, y = .06 + Math.sin(a) * .78; fig([limb([[-.2, .1, .02], [(-.2 + x) / 2, (.06 + y) / 2, .05], [x, y, .1]])], i & 1 ? TEAL : GREEN, .024); dot(x, y, .075, INK); dot(x, y, .06, GOLD); dot(x, y, .034, BLUE); }
      line([[.1, .4], [.06, .78], [.2, .78]], .05); line([[.24, .4], [.28, .78], [.42, .78]], .05);
      fig([limb([[-.24, .16, .1], [.1, .18, .24], [.36, -.02, .17], [.42, -.36, .08], [.5, -.58, .09]])], col, .036, () => spots(-.3, -.1, .6, .5, .11, .022, GOLD));
      fig([poly([[.57, -.64], [.78, -.55], [.57, -.52]])], OCHRE, .026); eye(.51, -.61, .032); for (let i = 0; i < 3; i++) { line([[.48, -.68], [.38 + i * .1, -.88]], .02); dot(.38 + i * .1, -.9, .035, VERM); }
      fig([limb([[.14, .08, .12], [-.14, .2, .1], [-.36, .3, .02]])], VERM, .03, () => { for (let i = 0; i < 5; i++) curve(-.3 + i * .1, 0, -.22 + i * .1, .16, -.32 + i * .1, .36, .018); });
    }
  };

  // ---- the layout ------------------------------------------------------------------------------------------
  const deg = d => d * K;
  // Draw fn at bearing a (0 = bottom of the disc, clockwise), th degrees from the zenith, scaled to r px.
  function put(a, th, r, fn) { c.save(); c.translate(S / 2, S / 2); c.rotate(a); c.translate(0, deg(th)); c.scale(r, r); fn(); c.restore(); }
  function ringFill(t0, t1, col) { c.fillStyle = col; c.beginPath(); c.arc(S / 2, S / 2, deg(t1), 0, TAU); c.arc(S / 2, S / 2, deg(t0), 0, TAU, true); c.fill(); }
  function ringLine(t, w, col) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(S / 2, S / 2, deg(t), 0, TAU); c.stroke(); }
  function band(t0, t1, n, bg, fn) {
    ringFill(t0, t1, bg);
    for (let i = 0; i < n; i++) put(i * TAU / n, (t0 + t1) / 2, 1, () => fn(i, deg(t1 - t0) / 2, deg((t0 + t1) / 2) * TAU / n / 2));
    ringLine(t0, 7, INK); ringLine(t1, 7, INK);
  }
  const chevrons = (a, b) => (i, h, w) => { c.fillStyle = i & 1 ? a : b; c.beginPath(); c.moveTo(-w, -h); c.lineTo(0, h * .2); c.lineTo(w, -h); c.lineTo(w, 0); c.lineTo(0, h); c.lineTo(-w, 0); c.fill(); };
  const beads = (a, b) => (i, h, w) => { dot(0, 0, h * .62, INK); dot(0, 0, h * .5, i & 1 ? a : b); dot(-h * .14, -h * .14, h * .13, CREAM); };
  const flames = (a, b) => (i, h, w) => { c.beginPath(); c.moveTo(-w, h); c.quadraticCurveTo(-w * .3, h * .1, 0, -h * .9); c.quadraticCurveTo(w * .3, h * .1, w, h); c.closePath(); c.fillStyle = i & 1 ? a : b; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke(); };
  const rope = (a, b) => (i, h, w) => { c.beginPath(); c.moveTo(-w * 1.5, h); c.bezierCurveTo(-w * .3, h * .7, -w * .3, -h * .7, w * .5, -h); c.lineTo(w * 1.5, -h); c.bezierCurveTo(w * .7, -h * .7, w * .7, h * .7, -w * .5, h); c.closePath(); c.fillStyle = i & 1 ? a : b; c.fill(); c.lineWidth = 3.5; c.strokeStyle = INK; c.stroke(); };

  function hares() { // three hares, three ears between them, and every hare has two
    const r = deg(13.2);
    c.save(); c.translate(S / 2, S / 2);
    const V = k => { const a = k * TAU / 3, x = .1 * r, y = -.35 * r; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; };
    for (let k = 0; k < 3; k++) {
      c.save(); c.rotate(k * TAU / 3); c.translate(0, -r * .62); c.scale(r * .5, r * .5);
      // body runs clockwise along the rim; head tucks in to the triangle corner
      fig([limb([[-.5, .12, .13], [-.86, .3, .07], [-1.12, .24, .05]]), limb([[.42, -.02, .1], [.78, .1, .055], [1.02, .3, .045]])], BROWN, .04);
      fig([limb([[-.56, .08, .24], [-.14, -.1, .25], [.3, -.02, .2]]), limb([[.3, .0, .17], [.32, .3, .12]]), limb([[.18, .38, .14], [.4, .46, .15]].reverse()), limb([[-.62, .12, .17], [-.78, .42, .08], [-1.06, .5, .055], [-1.2, .44, .04]]), limb([[.4, .04, .11], [.68, .28, .055], [.86, .5, .045]]), disc(-.82, .0, .1)], k === 0 ? CREAM : k === 1 ? GOLD : ROSE, .04, () => { spots(-.8, -.3, .3, .12, .16, .02, INK); });
      dot(-.84, -.01, .06, CREAM);
      c.restore();
    }
    // the ears, one per side of the triangle
    for (let k = 0; k < 3; k++) {
      const a = V(k), b = V((k + 1) % 3), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, l = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, an = Math.atan2(b[1] - a[1], b[0] - a[0]);
      c.save(); c.translate(mx, my); c.rotate(an); c.scale(l, l);
      fig([limb([[-1.0, 0, .05], [-.45, -.04, .13], [.45, -.04, .13], [1.0, 0, .05]])], [CREAM, GOLD, ROSE][k], .06); fig([limb([[-.7, -.02, .015], [0, -.04, .065], [.7, -.02, .015]])], VERM, .015); c.restore();
    }
    for (let k = 0; k < 3; k++) { c.save(); c.rotate(k * TAU / 3); c.translate(0, -r * .62); c.scale(r * .5, r * .5); eye(.3, .42, .045); dot(.53, .5, .035, INK); c.restore(); }
    c.restore();
  }

  const SIGNS = [['טלה', () => A.ram(CREAM)], ['שור', () => A.bull(VERM)], ['תאומים', () => A.birds()], ['סרטן', () => A.crab(VERM)], ['אריה', () => A.lion(GOLD)], ['בתולה', () => A.maiden()],
    ['מאזנים', () => A.scales()], ['עקרב', () => A.scorpion(OCHRE)], ['קשת', () => A.bow()], ['גדי', () => A.goat(ROSE)], ['דלי', () => A.bucket()], ['דגים', () => A.fishes()]];
  const BEASTS = [['stag', OCHRE], ['lion', GOLD], ['eagle', OCHRE], ['leopard', GOLD], ['elephant', ROSE], ['unicorn', CREAM], ['squirrel', VERM], ['peacock', BLUE]];

  function draw(size) {
    const cv = document.createElement('canvas'); cv.width = cv.height = S = size; K = S / 2 / SPAN;
    c = cv.getContext('2d'); c.lineJoin = c.lineCap = 'round'; rs = 7;
    const u = S / 4096; // everything in px below was tuned at 4096
    c.fillStyle = OXIDE; c.fillRect(0, 0, S, S);

    // walls: hangings
    ringFill(77, 110, TEAL);
    for (let k = 0; k < 6; k++) for (let i = 0; i < 48; i++) put((i + (k & 1) / 2) * TAU / 48, 80.5 + k * 5, deg(4.6) , () => {
      c.fillStyle = (i + k) % 3 ? OXIDE : VERM; c.beginPath(); c.moveTo(0, -1); c.lineTo(1.1, 0); c.lineTo(0, 1); c.lineTo(-1.1, 0); c.fill(); c.strokeStyle = GOLD; c.lineWidth = .1; c.stroke(); petals(0, 0, 4, .55, .22, k & 1 ? GOLD : CREAM, 0, .05);
    });

    // arcade
    ringFill(61, 77, VERM);
    for (let i = 0; i < 24; i++) put(i * TAU / 24, 69, deg(8), () => {
      const w = .92;
      c.beginPath(); c.moveTo(-w, 1); c.lineTo(-w, -.15); c.arc(0, -.15, w, Math.PI, TAU); c.lineTo(w, 1); c.closePath(); c.fillStyle = i & 1 ? NIGHT : BONE; c.fill(); c.lineWidth = .16; c.strokeStyle = INK; c.stroke(); c.lineWidth = .1; c.strokeStyle = GOLD; c.stroke();
      const dk = i & 1;
      fig([poly([[-.24, .92], [.24, .92], [.36, .52], [.2, .4], [-.2, .4], [-.36, .52]])], dk ? VERM : TEAL, .035, () => { line([[-.5, .62], [.5, .62]], .05, GOLD); });
      curve(0, .42, .05, 0, 0, -.4, .05, GREEN); for (const s of [-1, 1]) { curve(0, .3, s * .3, .16, s * .46, -.12, .045, GREEN); leaf(0, .18, .3, .1, s > 0 ? -.25 : Math.PI + .25, GREEN); leaf(0, -.1, .24, .08, s > 0 ? -.6 : Math.PI + .6, GREEN); }
      rosette(0, -.5, .3, dk ? ROSE : VERM, GOLD, CREAM); tulip(-.5, -.2, .2, dk ? GOLD : BLUE, VERM, -.4); tulip(.5, -.2, .2, dk ? GOLD : BLUE, VERM, .4);
    });
    for (let i = 0; i < 24; i++) put((i + .5) * TAU / 24, 69, deg(8), () => { fig([limb([[0, 1, .1], [0, -.2, .08]])], GOLD, .03, () => { for (let y = 0; y < 9; y++) line([[-.2, .9 - y * .15], [.2, .78 - y * .15]], .035, VERM); }); fig([disc(0, -.28, .13)], CREAM, .03); });

    band(57.4, 61, 96, INK, rope(CREAM, VERM));

    // beasts
    ringFill(42, 57.4, BONE);
    c.globalAlpha = .5; for (let i = 0; i < 900; i++) { const a = rnd() * TAU, t = 42.6 + rnd() * 14; put(a, t, 1, () => petals(0, 0, 4, 9, 4, i % 3 ? ROSE : OCHRE, rnd() * 3)); } c.globalAlpha = 1;
    for (let i = 0; i < 16; i++) {
      const even = !(i & 1), b = BEASTS[i >> 1];
      // a flowering tree between the pairs, a vase between the two of a pair
      put(i * TAU / 16, 50, deg(7), () => {
        const g = even ? GREEN : TEAL;
        curve(0, .96, .06, .2, 0, -.62, .09, INK); curve(0, .96, .06, .2, 0, -.62, .05, g);
        for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { curve(0, .55 - k * .36, s * .2, .4 - k * .36, s * .27, .2 - k * .34, .05, g); leaf(0, .6 - k * .36, .26, .09, s > 0 ? -.1 : Math.PI + .1, g); if (even) { dot(s * .28, .16 - k * .34, .1, INK); dot(s * .28, .16 - k * .34, .075, k & 1 ? GOLD : VERM); } else tulip(s * .29, .13 - k * .34, .13, k & 1 ? GOLD : VERM, CREAM, s * .4); }
        rosette(0, -.74, .24, VERM, GOLD, CREAM);
        if (!even) fig([poly([[-.16, .98], [.16, .98], [.26, .7], [.14, .62], [-.14, .62], [-.26, .7]])], BLUE, .03, () => line([[-.3, .8], [.3, .8]], .05, GOLD));
      });
      put((i + .5) * TAU / 16, 50.2, deg(6.8), () => { if (even) c.scale(-1, 1); A[b[0]](b[1]); });
    }
    band(39.6, 42, 120, TEAL, chevrons(GOLD, CREAM));

    // zodiac, right to left
    ringFill(18, 39.6, VERM);
    ringFill(35.2, 39.6, NIGHT); ringLine(35.2, 7 * u, INK);
    for (let i = 0; i < 12; i++) put((i + .5) * TAU / 12, 26.2, deg(8.4), () => {
      for (const s of [-1, 1]) { tulip(0, .74 * s, .2, CREAM, GOLD, s > 0 ? Math.PI : 0); }
      curve(0, -.5, .14, 0, 0, .5, .06, INK); curve(0, -.5, .14, 0, 0, .5, .035, GOLD); petals(0, 0, 6, .26, .08, GOLD, 0, .02); leaf(0, .3, .2, .07, .3, TEAL); leaf(0, .3, .2, .07, Math.PI - .3, TEAL); leaf(0, -.3, .2, .07, -.3, TEAL); leaf(0, -.3, .2, .07, Math.PI + .3, TEAL);
    });
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < 12; i++) {
      const a = i * TAU / 12;
      put(a, 26.6, deg(6.55), () => {
        dot(0, 0, 1.16, INK); dot(0, 0, 1.12, GOLD); dot(0, 0, 1.0, INK); dot(0, 0, .97, i & 1 ? BONE : '#a9c7b4');
        for (let k = 0; k < 24; k++) dot(Math.cos(k * TAU / 24) * 1.06, Math.sin(k * TAU / 24) * 1.06, .032, k & 1 ? VERM : INK);
        c.save(); c.beginPath(); c.arc(0, 0, .96, 0, TAU); c.clip();
        c.save(); c.globalAlpha = .35; c.fillStyle = GREEN; c.beginPath(); c.ellipse(0, 1.06, 1.1, .42, 0, 0, TAU); c.fill(); c.restore();
        c.scale(.76, .76); c.translate(0, .02); SIGNS[i][1](); c.restore();
      });
      const w = [...SIGNS[i][0]], step = 2.9 / 37.4; // letters on the curve, first letter rightmost
      w.forEach((ch, k) => put(a - ((w.length - 1) / 2 - k) * step, 37.5, 1, () => { c.font = '700 ' + deg(3.5) + 'px Ruhl, "Frank Ruhl Libre", "Noto Serif Hebrew", serif'; c.fillStyle = GOLD; c.fillText(ch, 0, deg(.15)); }));
      put(a + TAU / 24, 37.4, deg(1.5), () => rosette(0, 0, 1, VERM, CREAM, GOLD));
    }
    band(15.6, 18, 60, INK, beads(GOLD, VERM));
    band(13.2, 15.6, 48, NIGHT, flames(GOLD, VERM));

    // the middle
    ringFill(0, 13.2, NIGHT);
    for (let i = 0; i < 90; i++) { const a = rnd() * TAU, t = Math.sqrt(rnd()) * 12.8; put(a, t, 1, () => petals(0, 0, 4, 6 + rnd() * 9, 2.5, GOLD, rnd() * 3)); }
    hares();
    ringLine(13.2, 8 * u, INK);

    age(u);
    return cv;
  }

  // Three centuries of candle smoke: grain, flaking, soot. Kept light so the colour survives.
  function age(u) {
    const n = 512, g = document.createElement('canvas'); g.width = g.height = n;
    const x = g.getContext('2d'), d = x.createImageData(n, n);
    for (let i = 0; i < n * n; i++) { const v = 215 + (Math.random() - .5) * 58; d.data[i * 4] = v; d.data[i * 4 + 1] = v * .985; d.data[i * 4 + 2] = v * .95; d.data[i * 4 + 3] = 255; }
    x.putImageData(d, 0, 0);
    c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = .55;
    c.fillStyle = c.createPattern(g, 'repeat'); c.fillRect(0, 0, S, S);
    c.setTransform(6, 0, 0, 1.2, 0, 0); c.globalAlpha = .3; c.fillStyle = c.createPattern(g, 'repeat'); c.fillRect(0, 0, S / 6, S / 1.2); c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = .28;
    for (let i = 0; i < 5200; i++) { c.fillStyle = i % 3 ? '#cbb48c' : '#4a2417'; const px = rnd() * S, py = rnd() * S, r = (.6 + rnd() * rnd() * 5) * u; c.beginPath(); c.ellipse(px, py, r * (1 + rnd() * 2), r * .7, rnd() * 3, 0, TAU); c.fill(); }
    c.restore();
  }

  window.Painting = { SPAN, draw };
})();
