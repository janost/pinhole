// Pattern cutting: helpers that turn a few measurements into cloth patches (see cloth.js).

const FIT = [ // y, half-width, half-depth, forward offset of a close-fitting bodice
  [1.575, .066, .058, 0], [1.54, .115, .066, 0], [1.50, .156, .084, .006], [1.41, .156, .110, .018], [1.34, .134, .104, .010],
  [1.27, .114, .099, .004], [1.20, .105, .097, 0], [1.13, .128, .107, -.005], [1.06, .170, .122, -.012], [.98, .174, .124, -.012], [.86, .172, .122, -.010],
];
/** Interpolate rows of numbers keyed by their first column (descending). */
function rowAt(rows, y) {
  if (y >= rows[0][0]) return rows[0];
  for (let i = 1; i < rows.length; i++) if (y >= rows[i][0]) {
    const a = rows[i - 1], b = rows[i], t = smooth(0, 1, (a[0] - y) / (a[0] - b[0])) * 0.5 + (a[0] - y) / (a[0] - b[0]) * 0.5;
    return a.map((x, k) => mix(x, b[k], t));
  }
  return rows.at(-1);
}
const fit = y => rowAt(FIT, y);

/** Which spine bones carry a point at height y. */
function spineBone(y) {
  if (y > 1.60) return { b: B.HEA };
  if (y > 1.40) return { b: B.CHE };
  if (y > 1.27) return { b: B.SPI, b1: B.CHE, w: smooth(1.27, 1.40, y) };
  if (y > 1.10) return { b: B.PEL, b1: B.SPI, w: smooth(1.10, 1.24, y) };
  return { b: B.PEL };
}

/** Catmull-Rom through stations (objects of equal shape), parameterised by arc length in (r, y). */
function spline(st) {
  const len = [0];
  for (let i = 1; i < st.length; i++) len[i] = len[i - 1] + Math.hypot(st[i].y - st[i - 1].y, (st[i].rx + st[i].rz) / 2 - (st[i - 1].rx + st[i - 1].rz) / 2, st[i].cz - st[i - 1].cz) + 1e-6;
  return v => {
    const s = v * len.at(-1); let i = 1; while (i < st.length - 1 && len[i] < s) i++;
    const t = (s - len[i - 1]) / (len[i] - len[i - 1]), a = st[Math.max(0, i - 2)], b = st[i - 1], c = st[i], d = st[Math.min(st.length - 1, i + 1)], o = {};
    for (const k in b) { const m = b[k], n = c[k]; o[k] = 0.5 * (2 * m + (n - a[k]) * t + (2 * a[k] - 5 * m + 4 * n - d[k]) * t * t + (3 * m - a[k] - 3 * n + d[k]) * t * t * t); }
    o.pin = mix(b.pin, c.pin, t);
    return o;
  };
}

/**
 * A garment that goes round the body. Stations run top to bottom:
 * {y, rx, rz, cz, pin, pl (pleat depth)}; missing radii are taken from the body. `arc` leaves it
 * open: [from, to] angles, 0 at the front and increasing towards her left. `flip` keeps the outside
 * out on pieces that are cut upwards, like collars.
 */
function gown({ name, nu = 256, nv = 96, stations, pleats = 0, top, mat, phys = {}, th = 0.008, bell, arc, flip, twist = 0, ...rest }) {
  const st = stations.map(s => {
    const f = fit(s.y), e = s.ease || 0;
    return { y: s.y, rx: s.rx ?? f[1] + e, rz: s.rz ?? f[2] + e, cz: s.cz ?? f[3], cx: s.cx || 0, pin: s.pin ?? 0, pl: s.pl || 0, sq: s.sq || 0 };
  });
  const at = spline(st);
  return {
    name, nu, nv, wrap: !arc, mat, phys, ...rest,
    T(u, v) {
      const s = at(v), a = arc ? mix(arc[0], arc[1], u) : (flip ? -u : u) * TAU + twist * v;
      const w = pleats ? s.pl * (Math.sin(a * pleats) + 0.35 * Math.sin(a * pleats * 0.37 + 2) + 0.12 * Math.sin(a * 7 + 1)) : 0;
      const c = Math.cos(a), n = Math.sin(a), k = 1 / Math.pow(Math.pow(Math.abs(c), 2 + s.sq) + Math.pow(Math.abs(n), 2 + s.sq), 1 / (2 + s.sq));
      let y = s.y; if (top) y += top(a, v) * (1 - smooth(0, 0.14, v));
      const p = [s.cx + n * k * (s.rx + w), Math.max(y, 0.012), s.cz + c * k * (s.rz + w)];
      return { p, pin: clamp(s.pin), th, ...(bell && y < 1.16 ? { b: B.PEL, b1: B.BELL, w: smooth(1.16, 1.0, y) } : spineBone(y)) };
    },
  };
}

/** Tube round an arm. `r(t)` is the radius at t metres from the shoulder; runs from t0 to t1. */
function sleeve(side, { t0 = 0, t1 = 0.55, r, pin = () => 0, nu = 40, nv = 48, mat, phys = {}, pleats = 0, pl = () => 0, th = 0.006, ...rest }) {
  const J = JOINT, a = side * J.armOut, o = [side * J.shoulderX, J.hipY + J.spine + J.chest + J.shoulderY, 0];
  const dir = [Math.sin(a), -Math.cos(a), 0], X = [Math.cos(a), Math.sin(a), 0];
  return {
    name: 'sleeve', nu, nv, wrap: true, mat, phys, ...rest,
    T(u, v) {
      const t = mix(t0, t1, v), q = u * TAU, R = r(t) + pl(t) * Math.sin(q * pleats), s = Math.sin(q) * R, c = Math.cos(q) * R;
      return {
        p: [o[0] + dir[0] * t + X[0] * s, o[1] + dir[1] * t + X[1] * s, c], pin: pin(t), th,
        b: side > 0 ? B.UAL : B.UAR, b1: side > 0 ? B.FAL : B.FAR, w: smooth(J.upper - 0.05, J.upper + 0.05, t),
      };
    },
  };
}

/** Skin-tight leg from `top` down to the ankle; a little loose so it creases at the knee. */
function boot(side, { top = 0.9, bottom = 0.15, mat, ease = 0.006, pin = 0.35, nu = 32, nv = 56, flare = 0, phys = {} }) {
  return {
    name: 'boot', nu, nv, wrap: true, mat, phys: { bend: 0.1, drag: 0.2, nograb: true, ...phys },
    T(u, v) {
      const y = mix(top, bottom, v), knee = JOINT.hipY - JOINT.thigh, q = u * TAU;
      const r = (y > knee ? mix(0.056, 0.088, (y - knee) / JOINT.thigh) : mix(0.042, 0.056 + 0.012 * Math.sin(Math.PI * clamp((y - 0.25) / 0.36)), (y - 0.12) / (knee - 0.12))) + ease * smooth(0.15, 0.32, y) + flare * smooth(0.2, 0, v);
      return {
        p: [side * JOINT.hipX + Math.sin(q) * r, y, Math.cos(q) * r], pin, th: 0.004,
        b: side > 0 ? B.SHL : B.SHR, b1: side > 0 ? B.THL : B.THR, w: smooth(knee - 0.05, knee + 0.05, y),
      };
    },
  };
}

/** One wide trouser leg, hung from the waist. */
function trouser(side, { top = 1.12, bottom = 0.02, r0 = 0.105, r1 = 0.24, nu = 88, nv = 88, pl = 0.02, pleats = 7, mat, phys = {} }) {
  return {
    name: 'trouser', nu, nv, wrap: true, mat, phys: { bend: 0.03, drag: 1.2, ...phys },
    T(u, v) {
      const y = mix(top, bottom, v), q = u * TAU, r = mix(r0, r1, smooth(0, 1, v)) + pl * smooth(0, 0.3, v) * Math.sin(q * pleats), seat = smooth(top - 0.16, top - 0.02, y);
      const [th, sh] = side > 0 ? [B.THL, B.SHL] : [B.THR, B.SHR], knee = JOINT.hipY - JOINT.thigh; // loosely pinned to the leg, so it cannot step out of its own trousers
      const bones = y > knee + 0.08 ? { b: th, b1: B.PEL, w: smooth(top - 0.2, top - 0.08, y) } : { b: sh, b1: th, w: smooth(knee - 0.08, knee + 0.08, y) };
      return { p: [side * (JOINT.hipX - 0.005 + (r - r0) * 0.55) + Math.sin(q) * r, y, Math.cos(q) * r * 1.05 - 0.01], pin: v < 0.03 ? 1 : Math.max(0.25 * seat, 0.022), th: 0.008, ...bones };
    },
  };
}

/** Flat ring of pleats round the neck, or anywhere else a frill is wanted. */
function ruff({ y = 1.6, r0 = 0.06, r1 = 0.26, n = 22, amp = 0.035, rise = 0.03, nu = 256, nv = 14, pin = 0.12, mat, phys = {}, b = B.CHE, b1 = B.HEA, w = 0.35, cz = 0 }) {
  return {
    name: 'ruff', nu, nv, wrap: true, mat, phys: { bend: 0.2, drag: 0.4, gravity: 0.3, nograb: true, ...phys },
    T(u, v) {
      const q = u * TAU, r = mix(r0, r1, v), k = smooth(0, 0.35, v);
      return { p: [Math.sin(q) * r, y + rise * v + amp * k * Math.sin(q * n), cz + Math.cos(q) * r], pin: v < 0.12 ? 1 : pin, th: 0.003, b, b1, w };
    },
  };
}

/** Free sheet given directly by a function of (u, v). */
const sheet = o => ({ name: 'sheet', nu: 128, nv: 96, wrap: false, phys: {}, ...o });
