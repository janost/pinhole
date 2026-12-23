// Puts one frame together: who is where, what they are doing, and what the camera sees.
import { context, texture } from './gl.js';
import { sheets } from './cloth.js';
import { folk, FIG, PAL, FIBRES } from './folk.js';
import { ground } from './ground.js';
import { sky } from './sky.js';
import { post } from './post.js';
import { yarn } from './yarn.js';
import { props } from './props.js';
import { dye } from './dyes.js';
import { animal, LAST } from './rig.js';
import { N, place, onPath, height, lightAt, survey } from './world.js';
import { M, V, sin, cos, tan, atan2, floor, max, min, abs, exp, mix, clamp, smooth, hash, round } from './maths.js';

export function* build(canvas) {
  const gl = context(canvas); if (!gl) throw new Error('WebGL2');
  const F = folk(gl, N), S = sky(gl), P = post(gl), Y = yarn(gl), T0 = props(gl); yield 0.05;
  const tex = sheets(gl, 1024); yield 0.2;
  for (let i = 0; i < F.jobs.length; i++) { F.jobs[i](); if (i % 6 === 5) yield 0.2 + 0.3 * i / F.jobs.length; }
  let map, k = 0; for (const g = survey(); ;) { const r = g.next(); if (r.done) { map = r.value; break; } yield 0.5 + 0.4 * k++ / 90; }
  const G = ground(gl, map);
  for (let i = 0; i < N; i++) dye(i, F.dyes, i * PAL * 4); F.dyed();
  const SH = 2048, uShadow = texture(gl, SH, SH, { internal: gl.DEPTH_COMPONENT24, format: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, filter: gl.LINEAR, wrap: gl.CLAMP_TO_EDGE });
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const shadowFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, uShadow, 0); gl.drawBuffers([gl.NONE]);
  // The scenery arrives a piece at a time, nearest first.
  const carver = new Worker(new URL('./carve.js', import.meta.url), { type: 'module' }); carver.onmessage = (e) => { T0.add(e.data); if (T0.got >= T0.wanted) carver.terminate(); };
  yield 0.95;

  const body = place.map((p, i) => { const a = animal(i); return { ...p, a, S: a.S, reach: a.reach, y: height(p.x, p.z, i), yaw: -p.turn + 0.3, palm: [a.palm[0] * a.S, (a.palm[1] + a.lift) * a.S, a.palm[2] * a.S], pivot: (a.head[0] - a.head[3] * 0.85 + a.lift) * a.S, seed: hash(i * 5 + 77), depth: max(a.torso[2][3], a.skirt[1][2], a.skirt[2][2]) * a.S }; });
  const at = (i, key) => { const c = clamp(i, 0, LAST), a = floor(c), b = min(LAST, a + 1); return mix(body[a][key], body[b][key], c - a); };
  const joints = new Float32Array(N * 3), rot = (yaw, x, z) => [cos(yaw) * x + sin(yaw) * z, -sin(yaw) * x + cos(yaw) * z];

  // ---- where the camera stands to look at place u ----
  function stand(u, aspect) {
    const wide = clamp((aspect - 0.5) / 1.1), s = mix(at(u, 'S'), 1, 0.08), [x, z] = onPath(u), [ax, az] = onPath(u + 9), [bx, bz] = onPath(u - 3), l = Math.hypot(ax - bx, az - bz), past = [(ax - bx) / l, (az - bz) / l], front = [past[1], -past[0]];
    if (front[1] < 0) { front[0] *= -1; front[1] *= -1; }
    const open = smooth(0.42, 0.22, at(u, 'reach')), back = mix(mix(3.0, 2.5, wide), 1.8, open) * s, side = mix(mix(1.0, 1.62, wide), 2.3, open) * s, eye = [x - past[0] * back + front[0] * side, 0, z - past[1] * back + front[1] * side], y = height(x, z);
    eye[1] = max(y + mix(1.4, 0.96, wide) * s, height(eye[0], eye[2]) + 0.42 * s);
    const fov = mix(0.86, 0.62, wide), hh = Math.atan(tan(fov / 2) * aspect), yaw = atan2(x - eye[0], z - eye[2]) + mix(0.3, 0.42, wide) * hh, dist = Math.hypot(x - eye[0], z - eye[2]);
    const aim = [eye[0] + sin(yaw) * dist, y + mix(0.72, 0.73, wide) * s, eye[2] + cos(yaw) * dist];
    return { eye, aim, fov, size: s, focus: dist };
  }

  const env = { uSea: [0, 1, 0.07, 0], uFog: [0, 0.16, 1, 0] };
  // One picture. state: u (place in the line), view (from stand), t, w, h, scale and detail (quality), and, when they differ from a quiet walk:
  // ahead and behind (how much of the line to draw), pulse and heat (where a squeeze is and how strong), slack, free (where your mother's near hand reaches),
  // look (what the nearest one watches), wink, thread (draws extra yarn), rock, tail, flash, haze, blur, sea, wideShadow, lamp, fade.
  function render(state) {
    const { u, view, t, w, h, detail = 1, pulse = -1e3, heat = 0, watch = 1, haze = 1, fade = 0, slack = 1, look = null, lamp = 0 } = state, beat = floor(t * 12), T = beat / 12, L = lightAt(state.light ?? u), pw = round(w * state.scale), ph = round(h * state.scale);
    P.resize(pw, ph, detail > 0.55 ? 4 : 2); const near = 0.12 * view.size, far = 420, proj = M.perspective(view.fov, w / h, near, far), cam = M.look(view.eye, view.aim), uVP = M.mul(proj, cam);

    // Who is in the picture.
    const first = max(state.you ? 1 : 0, floor(u - (state.behind ?? 7))), ahead = state.ahead ?? 130, behind = state.behind ?? 7, last = min(LAST, floor(u + ahead)), n0 = [], n1 = [], n2 = [], wear = [], fwd = V.norm(V.sub(view.aim, view.eye));
    for (let i = first; i <= last; i++) {
      const b = body[i], o = i * FIG * 4, D = F.now, seed = b.seed * 40, d = Math.hypot(b.x - view.eye[0], b.y - view.eye[1], b.z - view.eye[2]), ring = exp(-((i - pulse) ** 2) / 9), hop = max(0, 1 - abs(i - pulse) / 2.2);
      const lean = 0.012 * sin(T * 0.7 + seed), turn = b.yaw;
      D[o] = b.x; D[o + 1] = b.y; D[o + 2] = b.z; D[o + 3] = turn;
      D[o + 4] = i; D[o + 5] = b.seed; D[o + 6] = b.pivot; D[o + 7] = hop * hop * 0.05 * b.S;
      D[o + 11] = i === state.wink ? 1 : ((T * 0.31 + b.seed * 9) % 1) < 0.035 ? 1 : 0.08; D[o + 15] = ring * heat;
      // Heads wander; the nearest one turns to whoever is looking.
      let yaw = 0.18 + 0.42 * sin(T * 0.33 + seed * 1.7) * sin(T * 0.21 + seed), pitch = 0.07 * sin(T * 0.27 + seed * 2.1), roll = 0.05 * sin(T * 0.23 + seed * 3);
      const care = max(watch * exp(-((i - round(u)) ** 2) / 0.5) * smooth(9, 5, d / view.size), ring), eye = look || view.eye; if (care > 0.01) { const hx = eye[0] - b.x, hz = eye[2] - b.z, want = clamp(Math.atan2(hx, hz) - turn, -1.25, 1.25), up = -Math.atan2(eye[1] - b.y - b.pivot, Math.hypot(hx, hz)); yaw = mix(yaw, want, care); pitch = mix(pitch, clamp(up, -0.6, 0.5), care); roll = mix(roll, 0.09, care); }
      D[o + 16] = yaw; D[o + 17] = pitch; D[o + 18] = roll; D[o + 19] = sin(T * 1.5 + seed); D[o + 20] = lean; D[o + 21] = 0.01 * sin(T * 0.5 + seed * 2); D[o + 22] = 0.05 * sin(T * 0.4 + seed); D[o + 23] = 0.012 * sin(T * 1.5 + seed) + ring * 0.03;
      const along = (b.x - view.eye[0]) * fwd[0] + (b.z - view.eye[2]) * fwd[2]; if (along < -1.2 * b.S) continue;
      const size = d / b.S; (size < mix(4, 7, detail) ? n0 : size < mix(12, 24, detail) ? n1 : n2).push(i); if (size < mix(9, 17, detail)) wear.push([i, size]);
    }
    // Hands meet half way, and rise together when somebody squeezes.
    for (let i = max(0, first - 1); i <= last; i++) {
      const b = body[i], c = body[min(LAST, i + 1)], [rx, rz] = rot(b.yaw, -b.palm[0], b.palm[2]), [lx, lz] = rot(c.yaw, c.palm[0], c.palm[2]), wave = exp(-((i + 0.5 - pulse) ** 2) / 7), s = (b.S + c.S) / 2;
      joints[i * 3] = i === LAST ? b.x + rx : (b.x + rx + c.x + lx) / 2; joints[i * 3 + 1] = (i === LAST ? b.y + b.palm[1] : (b.y + b.palm[1] + c.y + c.palm[1]) / 2) + s * (0.012 * sin(T * 0.9 + b.seed * 30) + 0.34 * wave * heat); joints[i * 3 + 2] = i === LAST ? b.z + rz : (b.z + rz + c.z + lz) / 2;
      if (i === 0 && state.you) joints.set(state.free || [c.x + lx, c.y + c.palm[1] + 0.012 * sin(T * 0.9) + 0.3 * wave * heat, c.z + lz], 0); // your mother's other hand, which is for you
    }
    for (let i = first; i <= last; i++) {
      const b = body[i], o = i * FIG * 4, put = (j, k, side) => { const dx = joints[j * 3] - b.x, dz = joints[j * 3 + 2] - b.z, y = b.yaw; F.now[o + k] = cos(y) * dx - sin(y) * dz - side * b.palm[0]; F.now[o + k + 1] = joints[j * 3 + 1] - b.y - b.palm[1]; F.now[o + k + 2] = sin(y) * dx + cos(y) * dz - b.palm[2]; };
      if (i > 0) put(i - 1, 8, 1); else F.now.fill(0, o + 8, o + 11);
      put(i, 12, -1);
    }
    F.choose(n0, n1, n2); T0.choose(t, u, ahead, behind, view, fwd);

    const focus = [view.aim[0], view.aim[1], view.aim[2]], sun = L.sun, half = 6.5 * view.size * (state.wideShadow || 1), up = [0, 1, 0], sv = M.look(V.add(focus, V.mul(sun, 30)), focus, up), snap = 2 * half / SH; sv[12] = round(sv[12] / snap) * snap; sv[13] = round(sv[13] / snap) * snap;
    const uShadowM = M.mul(M.ortho(half, half, 5, 60), sv);
    Object.assign(env, { uVP, uEye: view.eye, uSun: sun, uSunCol: L.sunCol, uSky: L.sky, uBounce: L.bounce, uFogCol: L.fog, uFogGlow: L.glow, uSeaCol: L.deep, uShadowM, uShadow, uPixel: [2 / pw, 2 / ph], uTime: T, uBeat: beat % 7, uClose: 0.55 * view.size, uGlow: [1.5, 0.95, 0.5], uLamp: [...T0.origin, L.lamp * 7 + lamp] });
    env.uFog = [L.haze * haze, 0.16, 1, 0]; env.uSea = [0, 1, L.murk * haze, t];

    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFbo); gl.viewport(0, 0, SH, SH); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4); gl.colorMask(false, false, false, false);
    F.shadow(uShadowM, T); T0.shadow(uShadowM, T); gl.colorMask(true, true, true, true); gl.disable(gl.POLYGON_OFFSET_FILL);

    P.begin(); F.draw(env, tex); T0.draw(env, tex);
    const x0 = onPath(u + ahead + 20)[0] - 30, x1 = max(view.eye[0], onPath(u - behind)[0]) + 22; G.draw(env, tex, x0, x1);
    S.draw(env, tex, { uUnproject: M.invert(uVP), uTop: L.top, uMid: L.mid, uLow: L.low, uCloud: L.cloud, uSkyish: [L.clouds, L.stars, L.disc, 0], uFlash: state.flash || [0, 0, 0], uRock: state.rock || [0, 1, 0, 0], uTail: state.tail || [0, 1, 0], uTime: t });

    // The thread hangs from hand to hand and pulls straight when it is hauled on.
    Y.clear(); let s = 0; if (last === LAST) { const [x, y, z] = T0.origin, j = LAST * 3; for (let k = 0; k < 7; k++) { const f = k / 7, e = f * f * (3 - 2 * f); Y.add(mix(x, joints[j], f), mix(y - 0.1, joints[j + 1], e) - 0.12 * f * (1 - f), mix(z + 0.05, joints[j + 2], f), s++, 0.0062); } }
    for (let i = min(last, floor(u + 260)); i >= first; i--) {
      const b = body[i], j = i * 3, k = max(0, i - 1) * 3, r = 0.0125 * mix(b.S, 1, 0.12), sag = b.palm[1] * mix(0.2, 0.02, 1 - slack) * b.a.reach / 0.47 + 0.36 * b.S * heat * exp(-((i - pulse) ** 2) / 7), g = heat * exp(-((i - pulse) ** 2) / 5), [fx, fz] = rot(b.yaw, 0, b.depth + 0.03 * b.S), hx = i ? joints[k] : joints[j] + 2 * (b.x - joints[j]), hy = i ? joints[k + 1] : joints[j + 1], hz = i ? joints[k + 2] : joints[j + 2] + 2 * (b.z - joints[j + 2]);
      Y.add(joints[j], joints[j + 1], joints[j + 2], s, r, g); for (const f of [0.25, 0.5, 0.75]) { const q = 4 * f * (1 - f); Y.add(mix(joints[j], hx, f) + fx * q, mix(joints[j + 1], hy, f) - sag * q, mix(joints[j + 2], hz, f) + fz * q, s + f * 6, r, g); } s += 6;
      if (i === first) { Y.add(hx, hy, hz, s, r, g); Y.cut(); }
    }
    if (state.thread) state.thread(Y, joints);
    Y.draw(env, beat % 7);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    G.pile(env, view.aim[0] * 0.62 + view.eye[0] * 0.38, view.aim[2] * 0.62 + view.eye[2] * 0.38, view.size, mix(0.3, 1, detail));
    F.fuzz(env, wear.map(([i, d]) => [i, floor(FIBRES * mix(0.35, 1, detail) * clamp(4.2 / d, 0.06, 1) ** 1.5), d > 7 ? 1.25 : 1])); T0.fuzz(env, detail);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); if (u > 205 || state.sea) G.sea(env, tex, view.eye[0] - 12, view.eye[2], state.sea || 70);
    T0.lint(env, state.light ?? u, view.eye, fwd, view.size, t);
    P.finish([w, h], { lens: [view.focus, (state.blur ?? 1) * ph * 0.0115, ph * 0.0065], clip: [near, far], look: [0.5, 0.42, (state.exposure ?? 1) * 0.86], tint: [1, 1, 1], time: t, fade });
  }
  return { gl, render, stand, body, joints, at, things: T0 };
}
