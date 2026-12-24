// Turns wishes ("palm here, face there") into a pose: two arms that reach, ten fingers that bend, a head on a neck.
// People face the pins, so +z points out of the screen, towards whoever is looking. Their left hand is on the right. Lengths are in decimetres.
import { B, q, v, rest, write, put } from './people.js';

const D = Math.PI / 180, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// How far each joint of each finger bends, first joint to last, and how far it is spread, in degrees. Each joint of the
// thumb has the angle away from the fingers and the angle out of the palm.
export const HANDS = {
  palm:  { thumb: [[52, 20], [38, 8], [30, 2]], f: [[-2, 2, 2, 9], [-3, 2, 2, 2], [-2, 2, 2, -5], [-1, 3, 3, -14]] },
  wide:  { thumb: [[66, 14], [56, 4], [50, -2]], f: [[-5, 0, 0, 16], [-6, 0, 0, 4], [-5, 0, 0, -9], [-3, 1, 1, -24]] },
  loose: { thumb: [[46, 40], [30, 34], [18, 28]], f: [[16, 22, 12, 5], [20, 26, 14, 1], [22, 28, 14, -3], [22, 26, 14, -8]] },
  point: { thumb: [[32, 58], [-12, 50], [-52, 36]], f: [[4, 7, 5, 0], [74, 88, 40, 0], [78, 92, 42, 0], [78, 88, 40, 0]] },
  fist:  { thumb: [[32, 60], [-16, 56], [-58, 44]], f: [[82, 96, 48, 0], [84, 98, 48, 0], [84, 98, 48, 0], [82, 94, 46, 0]] },
};
export const mixHand = (a, b, t) => ({ thumb: a.thumb.map((g, k) => g.map((x, i) => x + (b.thumb[k][i] - x) * t)), f: a.f.map((g, k) => g.map((x, i) => x + (b.f[k][i] - x) * t)) });

/** Directions of the rest pose that the poses are built from. */
export function measure(person) {
  const J = B.joints[person], I = B.id, n = B.bones.length, m = { person, J, side: [] };
  ['.L', '.R'].forEach((s, h) => {
    const j = b => J[I[b + s]], w = j('wrist'), y = v.norm(v.sub(j('finger3-1'), w)); let x = v.sub(j('finger2-1'), j('finger5-1')); x = v.norm(v.add(x, y, -v.dot(x, y)));   // x runs from the little finger to the thumb
    const z = h ? v.cross(y, x) : v.cross(x, y);   // out of the back or the palm: fixed below
    const palm = v.dot(z, v.sub(v.mix(j('finger3-3'), j('finger3-3'), 0), v.mix(w, j('finger3-1'), .5))) > 0 ? z : v.mul(z, -1);   // resting fingers curl towards the palm
    const tip = f => J[n + h * 5 + f - 1], bones = [];
    for (let f = 1; f <= 5; f++) for (let k = 1; k <= 3; k++) { const a = j(`finger${f}-${k}`), b = k < 3 ? j(`finger${f}-${k + 1}`) : tip(f), d = v.norm(v.sub(b, a)); let l = v.add(x, d, -v.dot(x, d)); l = v.norm(l); bones.push({ i: I[`finger${f}-${k}${s}`], d, l, p: v.cross(l, d) }); }
    const list = ['lowerarm02', 'wrist', 'metacarpal1', 'metacarpal2', 'metacarpal3', 'metacarpal4'].map(b => I[b + s]).concat(bones.map(b => b.i));
    m.side.push({ s, x, y, palm, bones, list, len: bones.map((b, i) => { const f = Math.floor(i / 3) + 1, k = i % 3 + 1; return v.len(v.sub(k < 3 ? j(`finger${f}-${k + 1}`) : tip(f), j(`finger${f}-${k}`))); }), base: [1, 2, 3, 4, 5].map(f => v.sub(j(`finger${f}-1`), w)), shoulder: I['upperarm01' + s], elbow: I['lowerarm01' + s], wrist: I['wrist' + s], up: v.len(v.sub(j('lowerarm01'), j('upperarm01'))), low: v.len(v.sub(w, j('lowerarm01'))),
      upDir: v.sub(j('lowerarm01'), j('upperarm01')), lowDir: v.sub(w, j('lowerarm01')), middle: v.sub(v.mix(j('finger3-1'), w, .3), w), index: v.sub(tip(2), w), knuckle: v.sub(j('finger3-2'), w) });
  });
  const V = B.a['v_' + person]; let tip = [0, 0, -9]; for (let i = 0; i < V.length; i += 3) if (Math.abs(V[i]) < 200 && B.a.bone[i / 3 * 4] === I.head && V[i + 2] / B.scale > tip[2]) tip = [0, V[i + 1] / B.scale, V[i + 2] / B.scale];
  m.face = v.sub(tip, J[I.head]); m.tall = v.sub(J[n + 10], J[I.head]);   // from the top of the neck to the tip of the nose, and to the crown
  return m;
}

const twist = (r, d) => { const k = r[0] * d[0] + r[1] * d[1] + r[2] * d[2], t = [d[0] * k, d[1] * k, d[2] * k, r[3]], l = Math.hypot(...t); return l < 1e-5 ? [0, 0, 0, 1] : t.map(x => x / l); };

/** want: { face: [x, y, z] of the tip of the nose, head: quaternion, lean, hands: [{ at, turn, shape }, ...] } in decimetres on the wall. Returns a pose. */
export function solve(m, want, pose = rest(m.person)) {
  const I = B.id, { J } = m, R = pose.R, set = (b, r) => { R[I[b]] = r; };
  const lean = q.axis([1, 0, 0], want.lean), sway = q.mul(q.axis([0, 1, 0], want.sway || 0), lean); set('root', q.mix(sway, [0, 0, 0, 1], .5)); ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'].forEach(b => set(b, sway));
  ['neck01', 'neck02', 'neck03'].forEach((b, i) => set(b, q.mix(sway, want.head, (i + 1) / 4))); set('head', want.head);
  // put the root where the face ends up where it should be
  let P = [0, 0, 0]; const at = {}; const walk = b => { if (at[b]) return at[b]; const p = B.parent[b]; return at[b] = p < 0 ? [0, 0, 0] : v.add(walk(p), q.rot(R[p], v.sub(J[b], J[p]))); };
  P = v.sub(want.face, v.add(walk(I.head), q.rot(want.head, m.face))); pose.root = P;
  want.hands.forEach((h, k) => {
    const S = m.side[k], out = k ? -1 : 1, chest = sway; set('clavicle' + S.s, chest); set('shoulder01' + S.s, chest);
    const sh = v.add(P, walk(S.shoulder)); let d = v.sub(h.at, sh), l = v.len(d); const max = (S.up + S.low) * .995;
    if (l > max) { d = v.mul(d, max / l); l = max; }
    // two straight bones and a bend that hangs down and out
    const c = (S.up * S.up + l * l - S.low * S.low) / (2 * S.up * l), a = v.norm(d); let pole = [out * .22, -.35, -1.2]; pole = v.norm(v.add(pole, a, -v.dot(pole, a)));
    const e = v.add(v.mul(a, S.up * clamp(c, -1, 1)), pole, S.up * Math.sqrt(1 - Math.min(1, c * c)));
    const Ru = q.from(S.upDir, e), Rl = q.from(S.lowDir, v.sub(d, e)), Rw = h.turn, tw = twist(q.mul(q.inv(Rl), Rw), v.norm(S.lowDir));
    set('upperarm01' + S.s, Ru); set('upperarm02' + S.s, Ru); set('lowerarm01' + S.s, q.mul(Rl, q.mix([0, 0, 0, 1], tw, .3))); set('lowerarm02' + S.s, q.mul(Rl, q.mix([0, 0, 0, 1], tw, .75)));
    fingers(m, k, h, R);
  });
  return pose;
}

function fingers(m, k, h, R) {
  const S = m.side[k]; for (let i = 1; i < 6; i++) R[S.list[i]] = h.turn;
  const flat = q.rot(h.turn, S.palm), y = q.rot(h.turn, S.y), x = q.rot(h.turn, S.x);
  for (let f = 1; f < 5; f++) { const g = h.shape.f[f - 1], sp = g[3] * D; let bend = 0; const d0 = v.add(v.mul(y, Math.cos(sp)), x, Math.sin(sp)), l = v.add(v.mul(x, Math.cos(sp)), y, -Math.sin(sp));
    for (let s = 0; s < 3; s++) { bend += g[s] * D; const b = S.bones[f * 3 + s], d = v.add(v.mul(d0, Math.cos(bend)), flat, Math.sin(bend)); R[b.i] = q.mul(q.basis(l, d, v.cross(l, d)), q.inv(q.basis(b.l, b.d, b.p))); } }
  h.shape.thumb.forEach(([a, up], s) => { const b = S.bones[s]; a *= D; up *= D; const d = v.add(v.add(v.mul(y, Math.cos(a) * Math.cos(up)), x, Math.sin(a) * Math.cos(up)), flat, Math.sin(up)); R[b.i] = q.mul(q.from(q.rot(h.turn, b.d), d), h.turn); });
}

/** Where a part of the hand is, seen from the wrist: 'palm', 'tip' (of the index finger) or 'knuckle'. */
export function part(m, k, turn, shape, what) {
  const S = m.side[k]; if (what === 'palm') return v.add(q.rot(turn, S.middle), q.rot(turn, S.palm), .12);
  const f = what === 'tip' ? 1 : 2, g = shape.f[f - 1], n = what === 'tip' ? 3 : 1, flat = q.rot(turn, S.palm), sp = g[3] * D, d0 = v.add(v.mul(q.rot(turn, S.y), Math.cos(sp)), q.rot(turn, S.x), Math.sin(sp)); let p = q.rot(turn, S.base[f]), bend = 0;
  for (let s = 0; s < n; s++) { bend += g[s] * D; p = v.add(p, v.add(v.mul(d0, Math.cos(bend)), flat, Math.sin(bend)), S.len[f * 3 + s]); } return p;
}

/** A hand without a body behind it: poses only the bones of one hand, with the forearm coming from `from`. */
export function hand(row, m, k, h, scale, at, pose) {
  const S = m.side[k], R = pose.R, P = pose.P ||= [], J = m.J; fingers(m, k, h, R); P[S.wrist] = [0, 0, 0]; const Rl = q.from(S.lowDir, h.from); R[S.list[0]] = q.mul(Rl, q.mix([0, 0, 0, 1], twist(q.mul(q.inv(Rl), h.turn), v.norm(S.lowDir)), .75));
  P[S.list[0]] = v.sub([0, 0, 0], q.rot(R[S.list[0]], v.sub(J[S.wrist], J[S.list[0]])));
  for (const i of S.list) if (i !== S.wrist && i !== S.list[0]) { const p = B.parent[i]; P[i] = v.add(P[p], q.rot(R[p], v.sub(J[i], J[p]))); }
  put(row, S.list, J, R, P, scale, at);
}

/** The turn that lays hand k on the wall: palm towards the viewer, fingers pointing `roll` away from straight up, tipped forward by `tip` (0 = flat, 90 = fingers point at the viewer). */
export function lay(m, k, roll, tip = 0, yaw = 0) {
  const S = m.side[k], y = [Math.sin(roll), Math.cos(roll), 0], z = [0, 0, 1], x = v.cross(y, z), side = v.dot(v.cross(S.y, S.palm), S.x) > 0 ? 1 : -1;
  let r = q.mul(q.basis(x, y, z), q.inv(q.basis(v.mul(S.x, side), S.y, S.palm))); if (yaw) r = q.mul(q.axis(y, yaw), r); return tip ? q.mul(q.axis(x, tip), r) : r;
}
export { write };
