// Turns a handful of numbers into bone matrices.
(() => {
  const V = DB.V, M = DB.M, { add, sub, mul, norm, len, mix, mad, dot, cross } = V, { turn, aim, ik } = DB;
  const manB = new Float32Array(23 * 16), dogB = new Float32Array(23 * 16);
  const dist = (a, b) => len(sub(a, b));

  /* man: {pos (pelvis), yaw, pitch, chest, twist, headY, headP, hands:[L,R], feet:[{p, toe, up}], knee:[pole], elbow:[pole]} in world space.
     Left is the model's +x side. */
  DB.poseMan = q => {
    const J = DB.MAN.J, B = [];
    const root = { r: M.mul(M.axis([0, 1, 0], q.yaw), M.euler(q.pitch, 0, q.roll || 0)).r, t: [0, 0, 0] };
    B[0] = M.about(J[0], root, q.pos);
    B[1] = turn(B[0], J[1], M.euler(q.chest || 0, q.twist || 0, 0));
    B[2] = turn(B[1], J[2], M.euler(q.headP || 0, q.headY || 0, q.headR || 0));
    [[3, 0, 1], [5, 1, -1]].forEach(([b, i, s]) => {
      const palm = [s * .278, .825, .05], l1 = dist(J[b], J[b + 1]), l2 = dist(J[b + 1], palm), sh = M.pt(B[1], J[b]);
      const k = ik(sh, q.hands[i], l1, l2, q.elbow[i]);
      B[b] = aim(B[1], J[b], J[b + 1], sh, k.knee); B[b + 1] = aim(B[b], J[b + 1], palm, k.knee, k.end);
    });
    [[7, 0], [10, 1]].forEach(([b, i]) => {
      const l1 = dist(J[b], J[b + 1]), l2 = dist(J[b + 1], J[b + 2]), hip = M.pt(B[0], J[b]), f = q.feet[i], k = ik(hip, f.p, l1, l2, q.knee[i]);
      B[b] = aim(B[0], J[b], J[b + 1], hip, k.knee); B[b + 1] = aim(B[b], J[b + 1], J[b + 2], k.knee, k.end);
      const z = norm(f.toe), x = norm(cross(f.up, z)), y = cross(z, x); B[b + 2] = M.about(J[b + 2], { r: [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]], t: [0, 0, 0] }, k.end);
    });
    const p = (b, v) => M.pt(B[b], v);
    q.lamp = p(2, [0, 1.752, .16]); q.head = p(2, [0, 1.66, .02]); q.harness = p(0, [0, 1.0, .165]);
    q.caps = [[p(0, [0, .92, 0]), p(1, [0, 1.38, -.02]), .15], [q.head, p(2, [0, 1.70, 0]), .10], [p(7, J[7]), p(7, J[8]), .075], [p(8, J[8]), p(8, J[9]), .055], [p(10, J[10]), p(10, J[11]), .075], [p(11, J[11]), p(11, J[12]), .055], [p(1, [0, 1.12, -.2]), p(1, [0, 1.34, -.2]), .12]];
    q.palmL = p(4, [.278, .825, .05]); q.palmR = p(6, [-.278, .825, .05]);
    return DB.packBones(B, manB);
  };

  /* dog: smoothed parameters live in `q`, see main.js. Feet are in the dog's ground frame. */
  DB.poseDog = q => {
    const J = DB.DOG.J, B = [], root = M.place(q.pos, q.yaw);
    const w = q.wag; // -1..1, swings the whole back end
    B[0] = M.mul(root, M.about(J[0], M.euler(-q.pitch, w * q.wiggle * .30, w * q.wiggle * .10 + q.roll), [w * q.wiggle * .035, q.ph + q.hop, q.pz]));
    B[1] = turn(B[0], J[1], M.euler(-q.bend, -w * q.wiggle * .42 + q.turn * .3, -w * q.wiggle * .06));
    B[2] = turn(B[1], J[2], M.euler(-q.neckP, q.lookY * .45, 0));
    B[3] = turn(B[2], J[3], M.euler(-q.headP, q.lookY * .55, q.tilt));
    B[4] = turn(B[3], J[4], M.euler(q.jaw * .32, 0, 0));
    const pant = q.jaw * Math.sin(q.time * 19) * .02;
    B[4] = M.mul(B[4], { r: M.id().r, t: [0, 0, pant] });
    for (const [b, s] of [[5, 1], [6, -1]]) B[b] = turn(B[3], J[b], M.euler(-q.ears * .95 + q.twitch * (s > 0 ? .2 : 0), 0, -s * q.ears * .75));
    const wg = (lag, k) => Math.sin(q.wagPhase - lag) * q.wagAmp * k;
    B[7] = turn(B[0], J[7], M.euler(q.tailP, wg(0, .75), 0)); B[8] = turn(B[7], J[8], M.euler(q.tailC, wg(.5, .42), 0)); B[9] = turn(B[8], J[9], M.euler(q.tailC, wg(1.0, .36), 0)); B[10] = turn(B[9], J[10], M.euler(q.tailC * .6, wg(1.5, .30), 0));
    const fwd = M.rot(root, [0, 0, 1]), up = [0, 1, 0]; q.feet = [];
    [[11, 0, 1], [14, 1, -1]].forEach(([b, i, s]) => {
      const f = q.paw[i], paw = M.pt(root, [s * f[0], f[1], f[2]]), flat = q.lay; const wrist = add(paw, M.rot(root, [0, .115 - .085 * flat, -.018 - .10 * flat]));
      const sh = M.pt(B[1], J[b]), k = ik(sh, wrist, dist(J[b], J[b + 1]), dist(J[b + 1], J[b + 2]), M.rot(root, [s * .15, .1 + .2 * flat, -1]));
      B[b] = aim(B[1], J[b], J[b + 1], sh, k.knee); B[b + 1] = aim(B[b], J[b + 1], J[b + 2], k.knee, k.end); const t = M.rot(root, [0, -.115 + .085 * flat, .018 + .10 * flat]);
      B[b + 2] = aim(root, J[b + 2], [s * .086, 0, .178], k.end, add(k.end, t)); if (flat > .5) B[b + 2] = M.about(J[b + 2], M.mul({ r: root.r, t: [0, 0, 0] }, M.euler(-1.2 * flat, 0, 0)), k.end); q.feet.push(paw);
    });
    [[17, 2, 1], [20, 3, -1]].forEach(([b, i, s]) => {
      const f = q.paw[i], paw = M.pt(root, [s * f[0], f[1], f[2]]), hock = add(paw, M.rot(root, mix([0, .135, -.045], [0, .035, -.135], q.haunch)));
      const hp = M.pt(B[0], J[b]), k = ik(hp, hock, dist(J[b], J[b + 1]), dist(J[b + 1], J[b + 2]), M.rot(root, [s * (.15 + .5 * q.haunch), .25, 1]));
      B[b] = aim(B[0], J[b], J[b + 1], hp, k.knee); B[b + 1] = aim(B[b], J[b + 1], J[b + 2], k.knee, k.end);
      B[b + 2] = aim(root, J[b + 2], [s * .088, .020, -.290], k.end, paw); q.feet.push(paw);
    });
    const p = (b, v) => M.pt(B[b], v);
    q.spine = [p(3, [0, .845, .345]), p(3, [0, .82, .27]), p(2, [0, .73, .17]), p(1, [0, .665, .08]), p(1, [0, .655, -.06]), p(0, [0, .655, -.22])];
    q.headAt = p(3, [0, .78, .36]); q.nose = p(3, [0, .757, .53]);
    q.caps = [[p(1, [0, .50, .13]), p(0, [0, .52, -.25]), .14], [p(2, [0, .62, .22]), p(3, [0, .76, .40]), .08], [p(11, J[11]), q.feet[0], .036], [p(14, J[14]), q.feet[1], .036], [p(18, J[18]), q.feet[2], .045]];
    return DB.packBones(B, dogB);
  };
})();
