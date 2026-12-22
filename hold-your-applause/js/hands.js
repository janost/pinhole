// Your own hands. Cotton gloves and a dress coat, until the room starts applauding you and they fill with air.
'use strict';

const Hands = {
  build() {
    const cell = .0036, thin = gloveSDF({ curl: .16, spread: 1.15 }), fat = gloveSDF({ curl: .05, spread: 2.1, fat: 1 }), m = surfaceNets(thin, [-.055, -.10, -.075], [.055, .16, .10], cell), d = [], e = .002;
    // Each vertex also carries where it sits on the inflated hand, found by walking outward to that surface.
    for (let i = 0; i < m.pos.length; i += 3) {
      const p = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], n = [m.nor[i], m.nor[i + 1], m.nor[i + 2]]; let q = p.slice();
      for (let k = 0; k < 14; k++) { const s = fat(...q); const g = V.norm([fat(q[0] + e, q[1], q[2]) - fat(q[0] - e, q[1], q[2]), fat(q[0], q[1] + e, q[2]) - fat(q[0], q[1] - e, q[2]), fat(q[0], q[1], q[2] + e) - fat(q[0], q[1], q[2] - e)]); const dir = k < 7 ? n : g; q = V.mad(q, dir, -s * .7); }
      const g = V.norm([fat(q[0] + e, q[1], q[2]) - fat(q[0] - e, q[1], q[2]), fat(q[0], q[1] + e, q[2]) - fat(q[0], q[1] - e, q[2]), fat(q[0], q[1], q[2] + e) - fat(q[0], q[1], q[2] - e)]);
      d.push(...p, ...n, ...q, ...g, 0);
    }
    const idx = m.idx.slice(); let base = d.length / 13;
    // Shirt cuff, coat sleeve and a cufflink around the wrist.
    const tube = (prof, mat, fatK) => { const S = 30, b = d.length / 13; prof.forEach(([r, y], k) => { const a = prof[Math.max(0, k - 1)], c = prof[Math.min(prof.length - 1, k + 1)], nr = -(c[1] - a[1]), ny = c[0] - a[0]; for (let i = 0; i <= S; i++) { const t = i / S * TAU, ca = Math.cos(t), sa = Math.sin(t), n = V.norm([ca * nr, ny, sa * nr]), bend = (y + .08) * (y + .08) * .25, w = (rr) => [ca * rr * .82 + bend, y, sa * rr]; d.push(...w(r), ...n, ...w(r * fatK), ...n, mat); } }); for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < S; i++) { const a = b + k * (S + 1) + i; idx.push(a, a + 1, a + S + 2, a, a + S + 2, a + S + 1); } };
    tube([[.034, -.060], [.040, -.062], [.041, -.075], [.040, -.105]], 1, 1.35);
    tube([[.040, -.088], [.048, -.090], [.050, -.105], [.053, -.16], [.058, -.23], [.064, -.31], [.070, -.42], [.076, -.55]], 2, 1.7);
    const gl = GLX.gl, S = 52, f = gl.FLOAT, b = GLX.buffer(new Float32Array(d));
    this.vao = GLX.vao([[0, 3, f, false, S, 0, 0, b], [1, 3, f, false, S, 12, 0, b], [2, 3, f, false, S, 24, 0, b], [3, 3, f, false, S, 36, 0, b], [4, 1, f, false, S, 48, 0, b]], new Uint32Array(idx));
    this.prog = GLX.program('hands', GL_FRAME + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aQ; layout(location=3) in vec3 aM; layout(location=4) in float aK; uniform mat4 uModel; uniform float uSide, uFat; out vec3 vP, vN, vH; out float vK;
void main(){ float f = smoothstep(0., 1., uFat * 1.35 - .35 * sat((.14 - aP.y) * 4.)); vec3 p = mix(aP, aQ, f + .08 * sin(f * PI)), n = normalize(mix(aN, aM, f)); vH = aP; vK = aK; p.x *= uSide; n.x *= uSide; vP = (uModel * vec4(p, 1.)).xyz; vN = mat3(uModel) * n; gl_Position = uVP * vec4(vP, 1.); }`,
      // The follow spot always reaches your own hands, whoever is standing behind you.
      GL_LIGHT.replace('s *= shadow4(uShadowMap, uSpotVP, P + N * .03, .0004, .0012);', 's *= mix(.085, .7, uFat);').replace('uniform samplerCube uEnv;', 'uniform samplerCube uEnv; uniform float uFat;') + `in vec3 vP, vN, vH; in float vK; out vec4 o; uniform float uSag; uniform vec3 uCoat; uniform vec3 uTrim;
vec3 bumpT(vec3 N, vec2 uv, vec2 t){ vec3 dp1 = dFdx(vP), dp2 = dFdy(vP); vec2 d1 = dFdx(uv), d2 = dFdy(uv); vec3 a = cross(dp2, N), b = cross(N, dp1); vec3 T = a * d1.x + b * d2.x, B = a * d1.y + b * d2.y; float m = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-14)); return normalize(N + (T * t.x + B * t.y) * m); }
void main(){ vec3 P = vP, N = normalize(vN), V0 = normalize(uCam.xyz - P); if (dot(N, V0) < 0.) N = -N; vec2 uv = vec2(vH.z, vH.y); float foil = smoothstep(.25, .75, uFat * 1.35 - .35 * sat((.14 - vH.y) * 4.));
  vec4 w = texture(uMats, vec3(uv * 5., 3.)); vec3 alb = vec3(.84, .82, .77); float rough = .82, sheen = .35, metal = 0., ao = 1.; vec4 w2 = texture(uNoise, uv * 2.6); vec3 Nc = bumpT(N, uv, (w2.rg - .5) * .16); alb *= .95 + .10 * w2.b;
  if (vK < .5) { float back = step(.004, vH.x); for (int i = 0; i < 3; i++) { float z = -.0205 + .0205 * float(i); float l = abs(vH.z - z * (1. + vH.y * 2.)); float on = back * smoothstep(-.030, -.024, vH.y) * smoothstep(.040, .034, vH.y); float st = smoothstep(.0022, .0010, l) * on; alb *= 1. - .28 * st; alb *= 1. - .12 * smoothstep(.005, .002, l) * on; }
    float gap = smoothstep(.034, .048, vH.y); ao = mix(1., .72, gap * (1. - smoothstep(.05, .09, vH.y)) ); alb *= mix(1., .92, smoothstep(.1, .0, abs(vH.x) * 8.)); }
  else if (vK < 1.5) { alb = vec3(.80, .80, .78); rough = .6; if (length(vec2(vH.y + .083, vH.z)) < .007 && vH.x > 0.) { alb = vec3(.9, .65, .25); metal = 1.; rough = .2; } }
  else { alb = vec3(.030, .032, .042); rough = .9; if (vH.y > -.104 && vH.y < -.097) alb *= .5; }
  // Foil version of the same hand.
  vec4 c1 = texture(uMats, vec3(uv * 6., 5.)), c2 = texture(uMats, vec3(uv.yx * 15., 5.)); float seam = exp(-abs(vH.x + .001) * 420.) * (vK < .5 ? 1. : 0.); vec4 c0 = texture(uMats, vec3(uv * 2.6 + .3, 5.)); vec3 Nf = bumpT(N, uv * 6., (c0.rg * 2. - 1.) * .30 + (c1.rg * 2. - 1.) * (.10 + .35 * seam + uSag * .35) + (c2.rg * 2. - 1.) * (.03 + .22 * seam + uSag * .10));
  vec3 fa = vK < .5 ? vec3(.93, .92, .90) : vK < 1.5 ? uTrim : uCoat; if (vK < .5) fa *= 1. - .3 * smoothstep(.0014, .0005, abs(vH.x + .001));
  vec3 A = shade(P, normalize(mix(Nc, Nf, foil)), mix(alb, fa, foil), mix(rough, .16, foil), mix(metal, 1., foil), ao, mix(sheen, 0., foil)); o = vec4(A, 1.); }`);
  },
  // pose: per hand {p: camera-space position, rx, ry, rz, s}. c: camera basis.
  draw(c, L, R, fat, sag, coat, trim) {
    const gl = GLX.gl, p = this.prog, u = p.u; gl.useProgram(p.p); gl.uniform1f(u.uFat, fat); gl.uniform1f(u.uSag, sag); gl.uniform3f(u.uCoat, ...coat); gl.uniform3f(u.uTrim, ...trim); gl.bindVertexArray(this.vao.v);
    const C = M.model(c.pos, c.r, c.u, c.b);
    for (const [h, side] of [[L, -1], [R, 1]]) { gl.uniformMatrix4fv(u.uModel, false, M.mul(C, M.trs(h.p, h.ry, h.rx, h.rz, h.s))); gl.uniform1f(u.uSide, side); gl.drawElements(gl.TRIANGLES, this.vao.n, this.vao.itype, 0); }
  },
};
