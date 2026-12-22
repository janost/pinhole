// The court. Nobody ever sees the judges, only what the lamp throws on the wall behind the accused.
'use strict';

class Bench {
  constructor() {
    this.cv = document.createElement('canvas');
    this.cv.width = 1024; this.cv.height = 640;
    this.cx = this.cv.getContext('2d');
    this.soft = document.createElement('canvas'); this.soft.width = 1024; this.soft.height = 640;
    this.sx = this.soft.getContext('2d');
  }

  // Closed smooth curve through points; a point flagged 1 stays a hard corner.
  blob(pts) {
    const c = this.cx, n = pts.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    c.beginPath();
    let m = mid(pts[n - 1], pts[0]); c.moveTo(m[0], m[1]);
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n], e = mid(p, q);
      if (p[2]) { c.lineTo(p[0], p[1]); c.lineTo(e[0], e[1]); } else c.quadraticCurveTo(p[0], p[1], e[0], e[1]);
    }
    c.fill();
  }

  oval(x, y, a, b, r = 0) { const c = this.cx; c.beginPath(); c.ellipse(x, y, a, b, r, 0, 7); c.fill(); }

  // One judge in profile, facing +x, skull about one unit tall, origin at the ear.
  judge(kind, jaw) {
    const c = this.cx;
    this.oval(-0.06, 0.34, 0.2, 0.34);
    const hinge = fn => { c.save(); c.translate(-0.06, 0.16); c.rotate(jaw * 0.34); c.translate(0.06, -0.16); fn(); c.restore(); };
    if (kind === 0) {
      // The presiding one: all jowl, wearing a full-bottomed wig.
      this.oval(0.0, -0.12, 0.40, 0.42);
      this.blob([[0.1, -0.5], [0.34, -0.36], [0.40, -0.17], [0.375, -0.07], [0.47, 0.0], [0.52, 0.08], [0.45, 0.14], [0.38, 0.15], [0.41, 0.2], [0.36, 0.235], [0, 0.2], [-0.1, -0.2]]);
      hinge(() => this.blob([[0.33, 0.24], [0.40, 0.27], [0.37, 0.32], [0.41, 0.40], [0.36, 0.49], [0.27, 0.51], [0.33, 0.6], [0.24, 0.72], [0.0, 0.78], [-0.2, 0.4], [0, 0.2]]));
      for (let i = 0; i < 15; i++) { const t = i / 14; this.oval(-0.02 - 0.36 * Math.sin(t * 2.0) - 0.05 * t, -0.52 + 1.55 * t, 0.17 - 0.02 * Math.sin(i), 0.105); }
      for (let i = 0; i < 6; i++) this.oval(0.06 + i * 0.035, -0.56 + i * i * 0.008, 0.13, 0.09);
      this.blob([[-0.3, 0.7], [0.22, 0.72], [0.62, 1.05], [0.95, 1.9], [-1.25, 1.9], [-0.85, 1.05]]);
    } else if (kind === 1) {
      // The thin one: a stovepipe hat, a small upturned nose, a chin like a shovel.
      this.oval(-0.02, -0.08, 0.31, 0.38);
      this.blob([[0.1, -0.45], [0.26, -0.3], [0.29, -0.12], [0.27, -0.04], [0.36, 0.015], [0.445, 0.02], [0.41, 0.085], [0.30, 0.12], [0.325, 0.18], [0.28, 0.21], [-0.1, 0.2], [-0.1, -0.2]]);
      hinge(() => this.blob([[0.25, 0.215], [0.32, 0.24], [0.28, 0.29], [0.33, 0.36], [0.44, 0.45], [0.43, 0.53], [0.31, 0.53], [0.12, 0.44], [-0.12, 0.36], [-0.05, 0.18]]));
      this.blob([[-0.44, -0.31, 1], [0.47, -0.34, 1], [0.47, -0.40, 1], [0.27, -0.41, 1], [0.32, -1.34, 1], [-0.34, -1.31, 1], [-0.27, -0.39, 1], [-0.44, -0.37, 1]]);
      this.blob([[-0.2, 0.2], [0.09, 0.36], [0.1, 0.85], [0.5, 1.15], [0.66, 1.9], [-0.95, 1.9], [-0.62, 1.1], [-0.2, 0.8]]);
      for (let i = 0; i < 9; i++) this.oval(-0.42 + i * 0.105, 0.83 + 0.05 * Math.cos(i * 2.1), 0.085, 0.13);
    } else {
      // The learned one: mortarboard, tassel, spectacles, enormous whiskers.
      this.oval(-0.03, -0.08, 0.35, 0.39);
      this.blob([[0.1, -0.45], [0.31, -0.28], [0.345, -0.13], [0.33, -0.05], [0.42, 0.04], [0.43, 0.12], [0.35, 0.14], [0.37, 0.2], [0.32, 0.23], [-0.1, 0.2], [-0.1, -0.2]]);
      hinge(() => { this.blob([[0.29, 0.24], [0.35, 0.26], [0.34, 0.34], [0.36, 0.42], [0.24, 0.5], [0, 0.45], [-0.1, 0.2]]); for (let i = 0; i < 9; i++) this.oval(0.30 - i * 0.055, 0.42 + 0.14 * Math.sin(i * 0.4 + 0.5) + i * 0.012, 0.1, 0.15 + 0.03 * Math.sin(i * 1.7), 0.3); });
      c.lineWidth = 0.028; c.strokeStyle = c.fillStyle; c.beginPath(); c.ellipse(0.43, -0.07, 0.035, 0.085, 0, 0, 7); c.stroke(); c.beginPath(); c.moveTo(0.4, -0.08); c.lineTo(0.1, -0.12); c.stroke();
      this.blob([[-0.36, -0.22, 1], [0.33, -0.3, 1], [0.31, -0.5, 1], [-0.34, -0.47, 1]]);
      this.blob([[-0.70, -0.45, 1], [0.05, -0.60, 1], [0.72, -0.53, 1], [0.1, -0.41, 1]]);
      c.lineWidth = 0.022; c.beginPath(); c.moveTo(0.02, -0.52); c.quadraticCurveTo(0.6, -0.5, 0.63, -0.2); c.stroke(); this.oval(0.635, -0.13, 0.035, 0.09);
      this.blob([[-0.25, 0.25], [0.15, 0.4], [0.2, 0.75], [0.6, 1.05], [0.8, 1.9], [-1.0, 1.9], [-0.7, 1.0], [-0.25, 0.75]]);
    }
  }

  // A sleeve and an accusing finger. Origin at the wrist, pointing along +x.
  hand() {
    this.blob([[-2.2, -0.42], [-0.5, -0.2], [-0.16, -0.2, 1], [-0.12, 0.22, 1], [-0.5, 0.26], [-2.2, 0.62]]);
    this.blob([[-0.2, -0.13], [0.1, -0.17], [0.27, -0.15], [0.36, -0.1], [0.34, 0.09], [0.24, 0.17], [0.0, 0.16], [-0.2, 0.12]]);
    this.blob([[0.2, -0.155], [0.55, -0.125], [0.80, -0.095], [0.86, -0.06], [0.80, -0.032], [0.55, -0.03], [0.2, -0.0]]);
    for (let i = 0; i < 3; i++) this.oval(0.30 - i * 0.012, 0.02 + i * 0.062, 0.075, 0.042, 0.1);
    this.blob([[0.0, -0.13], [0.14, -0.25], [0.29, -0.245], [0.31, -0.2], [0.2, -0.16], [0.14, -0.08]]);
  }

  /** o: { t: film time, lean: 0..1, talk: how much each of the three is speaking, point: 0..1, blur } */
  draw(o) {
    const c = this.cx, W = 1024, H = 640, t = o.t;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff';
    const lean = o.lean || 0, place = (x, y, s, flip, rot, fn) => { c.save(); c.translate(x, y); c.scale(flip ? -s : s, s); c.rotate(rot); fn(); c.restore(); };
    const sway = (i, a) => a * Math.sin(t * (0.7 + i * 0.13) + i * 2.1);
    const jaw = i => (o.talk && o.talk[i] ? o.talk[i] * (0.5 + 0.5 * Math.sin(t * 9.1 + i)) * (0.6 + 0.4 * Math.sin(t * 3.3 + i * 2)) : 0);
    place(215 + lean * 60 + sway(0, 5), 285 + lean * 26, 215, false, 0.05 + lean * 0.16 + sway(0, 0.02), () => this.judge(0, jaw(0)));
    place(470 + lean * 40 + sway(1, 6), 275 + lean * 34, 172, false, 0.03 + lean * 0.2 + sway(1, 0.025), () => this.judge(1, jaw(1)));
    place(905 - lean * 60 + sway(2, 5), 300 + lean * 24, 190, true, 0.04 + lean * 0.16 + sway(2, 0.02), () => this.judge(2, jaw(2)));
    if (o.point > 0) place(mix(-220, 560, ease(o.point)), 452 + sway(3, 5), 225, false, 0.06 + 0.03 * Math.sin(t * 7), () => this.hand());
    // The lamp is large, so the edges are soft.
    this.sx.filter = `blur(${o.blur ?? 5}px)`; this.sx.drawImage(this.cv, 0, 0);
  }
}
