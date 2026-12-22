// Outside: a city of theatres at sunrise, every one with somebody's applause under its roof.
'use strict';

const City = {
  SUN: V.norm([-.55, .175, -.80]), RANGE: 620,
  build(leader) {
    const gl = GLX.gl, R = rng(404), f = gl.FLOAT, S = 44, houses = [], th = [];
    const B = 46; for (let j = -13; j <= 13; j++) for (let i = -13; i <= 13; i++) {
      const cx = i * B + Math.sin(j * .7) * 9, cz = j * B + 12.5 + Math.sin(i * .6) * 9, d = Math.hypot(cx, cz); if (d > this.RANGE) continue;
      if ((i === 0 && j === 0) || (R() < .34 && d > 30)) { const own = i === 0 && j === 0; th.push([own ? 0 : cx, own ? 12.5 : cz, own ? 0 : Math.floor(R() * 4) * Math.PI / 2 + (R() - .5) * .2, own ? 1e6 : 1 + Math.pow(R(), .85) * 9 + d * .003]); continue; }
      const n = 2 + Math.floor(R() * 3); for (let a = 0; a < n; a++) for (let b = 0; b < 2; b++) { const w = 38 / n; houses.push([cx - 19 + (a + .5) * w, cz + (b - .5) * 19, w * (.42 + .07 * R()), 8 + 1.2 * R(), 7 + R() * 12, R()]); }
    }
    const h = new MeshBuilder(), q = (p, uv, m) => { const n = V.norm(V.cross(V.sub(p[1], p[0]), V.sub(p[2], p[0]))); const v = p.map((P, i) => h.vert(P, n, uv[i][0], uv[i][1], m)); if (v.length === 4) h.quad(...v); else h.i.push(...v); }, U = [[0, 0], [1, 0], [1, 1], [0, 1]];
    q([[-1, 0, 1], [1, 0, 1], [1, 1, 1], [-1, 1, 1]], U, 0); q([[1, 0, -1], [-1, 0, -1], [-1, 1, -1], [1, 1, -1]], U, 0); q([[1, 0, 1], [1, 0, -1], [1, 1, -1], [1, 1, 1]], U, 0); q([[-1, 0, -1], [-1, 0, 1], [-1, 1, 1], [-1, 1, -1]], U, 0);
    q([[-1.06, .99, 1.06], [1.06, .99, 1.06], [1.06, 1.32, 0], [-1.06, 1.32, 0]], U, 1); q([[1.06, .99, -1.06], [-1.06, .99, -1.06], [-1.06, 1.32, 0], [1.06, 1.32, 0]], U, 1); q([[1, 1, 1], [1, 1, -1], [1, 1.3, 0]], [[0, 0], [1, 0], [.5, .5]], 2); q([[-1, 1, -1], [-1, 1, 1], [-1, 1.3, 0]], [[0, 0], [1, 0], [.5, .5]], 2);
    q([[-.7, 1, -.45], [-.5, 1, -.45], [-.5, 1.52, -.45], [-.7, 1.52, -.45]], U, 2); q([[-.5, 1, -.45], [-.5, 1, -.6], [-.5, 1.52, -.6], [-.5, 1.52, -.45]], U, 2); q([[-.7, 1, -.6], [-.7, 1, -.45], [-.7, 1.52, -.45], [-.7, 1.52, -.6]], U, 2); q([[-.7, 1.52, -.45], [-.5, 1.52, -.45], [-.5, 1.52, -.6], [-.7, 1.52, -.6]], U, 2);
    const mk = (mb, inst, div) => { const vb = GLX.buffer(new Float32Array(mb.v)), ib = GLX.buffer(new Float32Array(inst.flat())); return GLX.vao([[0, 3, f, false, S, 0, 0, vb], [1, 3, f, false, S, 12, 0, vb], [2, 2, f, false, S, 24, 0, vb], [3, 1, f, false, S, 32, 0, vb], ...div(ib)], new Uint32Array(mb.i)); };
    this.houses = mk(h, houses, ib => [[4, 4, f, false, 24, 0, 1, ib], [5, 2, f, false, 24, 16, 1, ib]]); this.nH = houses.length;
    // Theatre exterior, centred under its dome: body with a rounded back, fly tower, portico, dome on a drum.
    const t = new MeshBuilder(), box = (x0, y0, z0, x1, y1, z1, m) => { const F2 = (p, w, hh) => { const n = V.norm(V.cross(V.sub(p[1], p[0]), V.sub(p[3], p[0]))); const v = p.map((P, i) => t.vert(P, n, [0, w, w, 0][i], [0, 0, hh, hh][i], m)); t.quad(...v); }; const X = x1 - x0, Y = y1 - y0, Z = z1 - z0; F2([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], X, Y); F2([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], X, Y); F2([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], Z, Y); F2([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], Z, Y); F2([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], X, 0); };
    box(-14, 0, -12, 14, 15.6, 16, 3); box(-10.5, 0, -23, 10.5, 25, -12, 3); box(-12, 0, 16, 12, 13, 23, 3); box(-9.5, 10.5, 23, 9.5, 12, 26.5, 4); for (let i = 0; i < 6; i++) t.lathe([-8.5 + i * 3.4, 0, 25.6], [[.8, 0], [.62, .8], [.52, 9.8], [.85, 10.5]], 8, 4);
    { const n = [0, .5, .86], A = [-9.5, 12, 26.6], Bb = [9.5, 12, 26.6], C = [0, 15.4, 26.6]; t.i.push(t.vert(A, [0, 0, 1], 0, 0, 4), t.vert(Bb, [0, 0, 1], 1, 0, 4), t.vert(C, [0, 0, 1], .5, 1, 4)); t.quad(t.vert(A, [-.3, .95, 0], 0, 0, 5), t.vert(C, [-.3, .95, 0], 0, 0, 5), t.vert([0, 15.4, 20], [-.3, .95, 0], 0, 0, 5), t.vert([-9.5, 12, 20], [-.3, .95, 0], 0, 0, 5)); t.quad(t.vert(Bb, [.3, .95, 0], 0, 0, 5), t.vert(C, [.3, .95, 0], 0, 0, 5), t.vert([0, 15.4, 20], [.3, .95, 0], 0, 0, 5), t.vert([9.5, 12, 20], [.3, .95, 0], 0, 0, 5)); }
    t.lathe([0, 15.6, 0], [[9.6, 0], [9.6, 1.6], [9.0, 1.8], [8.6, 3.2]], 40, 4); const dome = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * Math.PI / 2; dome.push([8.5 * Math.cos(a), 3.2 + 6.2 * Math.sin(a)]); } t.lathe([0, 15.6, 0], dome, 48, 5, 1, 0, 24);
    this.theatres = mk(t, th, ib => [[4, 4, f, false, 16, 0, 1, ib]]); this.nT = th.length; this.th = th;
    // A coarse Leader for the sky, plus the ribbon of air behind each one.
    const P = { ...cutPattern({ sdf: LeaderPattern.sdf(leader.g.cap), box: [-.45, 0, .45, 1.03], h: .032, welds: LeaderPattern.welds(leader.g.cap).slice(0, 4) }), flange: .008 }, mini = new Foil([P]); mini.gravity = 0; mini.pressure = 70 / (.866 * .032 * .032); mini.drag = 4; for (let i = 0; i < 90; i++) mini.step(1 / 60, 8); mini.skin(); mini.upload();
    const ib = GLX.buffer(new Float32Array(th.flat())); this.mini = GLX.vao([[0, 3, f, false, 0, 0, 0, mini.buf[0]], [1, 3, f, false, 0, 0, 0, mini.buf[1]], [2, 1, f, false, 0, 0, 0, mini.buf[2]], [3, 4, f, false, 0, 0, 0, mini.buf[3]], [4, 4, f, false, 16, 0, 1, ib]], mini.idx); this.trail = GLX.vao([[4, 4, f, false, 16, 0, 1, ib]]);
    this._programs();
  },
  _programs() {
    const PATH = `uniform float uT; float h1(float p){ return fract(sin(p * 127.1) * 43758.5453); }
vec3 path(vec4 I, float t){ float s = h1(I.x + I.y * 3.1), w = 2.2 + 2.6 * h1(s * 9.), R = (3. + 9. * h1(s * 17.)) * (1. - exp(-t * .8)); float up = 26. * (1. - exp(-t * .75)) + t * (9. + 7. * h1(s * 5.)); return vec3(I.x + sin(t * w + s * 6.) * R - sin(s * 6.) * R + t * (h1(s * 31.) - .5) * 14., 17. + up, I.y + cos(t * w * .87 + s * 9.) * R - cos(s * 9.) * R + t * (h1(s * 37.) - .5) * 14.); }`;
    const VS = GL_FRAME + PATH + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUV; layout(location=3) in float aM; layout(location=4) in vec4 iA; layout(location=5) in vec2 iB; out vec3 vP, vN; out vec2 vUV; flat out vec3 vI; out vec3 vL; uniform mat4 uDVP; uniform float uKind;
void main(){ vec3 p = aP, n = aN; vUV = aUV; vL = aP; float t = 0.;
  if (uKind < .5) { p = vec3(iA.x + p.x * iA.z, p.y * iB.x, iA.y + p.z * iA.w); vI = vec3(iB.y, iB.x, aM); vUV *= vec2(abs(aN.x) > .5 ? iA.w * 2. : iA.z * 2., iB.x); }
  else { t = uT - iA.w; float sh = t < 0. ? 1. : 0.; float beat = .5 + .5 * cos(uCam.w * 12.6 + h1(iA.x) * .9); float bul = sh * (.03 + .05 * smoothstep(-5., 0., t)) * beat; if (p.y > 15.7) { p.y = 15.7 + (p.y - 15.7) * (1. + bul * 1.6); p.xz *= 1. + bul * .5; } else p.xz *= 1. + bul * .25 * smoothstep(0., 9., p.y); float c = cos(iA.z), s = sin(iA.z); p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); n = vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z); p.xz += iA.xy; vI = vec3(h1(iA.x * .37 + iA.y), t, aM); }
  vP = p; vN = n;
#ifdef DEPTH
  gl_Position = uDVP * vec4(p, 1.);
#else
  gl_Position = uVP * vec4(p, 1.);
#endif
}`;
    const FS = GL_LIGHT + `in vec3 vP, vN; in vec2 vUV; flat in vec3 vI; in vec3 vL; out vec4 o; uniform float uKind;
void main(){ vec3 N = normalize(vN); if (dot(N, uCam.xyz - vP) < 0.) N = -N; int m = int(vI.z + .5); vec3 alb, em = vec3(0.); float rough = .85, metal = 0., s = vI.x; const vec3 PIST = vec3(.46, .58, .47), SALM = vec3(.74, .42, .34), CREAM = vec3(.72, .62, .48);
  float ao = mix(.55, 1., smoothstep(0., 14., vP.y));
  if (m == 5 && vI.y > 0.) { float a = atan(vL.z, vL.x), r = length(vL.xz); if (r < 5.2 * (1. + .2 * sin(a * 3. + s * 9.) + .13 * sin(a * 7. + s * 30.))) discard; }
  if (m == 0 || m == 2) { alb = s < .34 ? PIST : s < .7 ? CREAM : SALM; alb *= .75 + .4 * fract(s * 37.); if (m == 0) { vec2 g = vUV / vec2(2.1, 2.9), c = fract(g) - .5; float w = step(abs(c.x), .20) * step(abs(c.y), .30); vec2 id = floor(g); float l = hash2(id + s * 91.); alb = mix(alb, vec3(.09, .11, .14), w * .85); em = w * step(.86, l) * vec3(1.4, .8, .35) * .8; rough = mix(.9, .25, w); } }
  else if (m == 1) { alb = mix(vec3(.17, .20, .26), vec3(.36, .17, .13), step(.55, fract(s * 11.))) * (.8 + .3 * step(.5, fract(vUV.y * 9.))); }
  else if (m == 3) { alb = mix(CREAM, SALM, step(.5, s)) * .9; vec2 g = vUV / vec2(3.5, 5.), c = fract(g) - .5; float w = step(abs(c.x), .20) * step(abs(c.y), .33); alb = mix(alb, vec3(.12, .10, .10), w * .8); if (N.y > .5) alb = vec3(.25, .24, .25); em = w * vec3(1.6, .85, .3) * (vI.y < 0. ? .55 + .45 * cos(uCam.w * 12.6) : .1); }
  else if (m == 4) alb = vec3(.74, .68, .57);
  else if (m == 5) { float rb = step(.08, abs(fract(vUV.x) - .5)); alb = mix(vec3(.95, .62, .25), vec3(.20, .46, .42), rb); metal = .35; rough = .5; }
  else { alb = mix(vec3(.17, .165, .16), vec3(.13, .17, .11), smoothstep(.45, .6, texture(uNoise, vP.xz * .0021).r)); ao = .6; }
  vec3 c = shade(vP, N, alb, rough, metal, ao, 0.) + em; o = vec4(haze(c, vP), 1.); }`;
    this.prog = GLX.program('city', VS, FS); this.pDepth = GLX.program('cityDepth', VS, `out vec4 o; void main(){ o = vec4(1.); }`, '#define DEPTH');
    this.pGround = GLX.program('ground', GL_FRAME + `out vec3 vP, vN; out vec2 vUV; flat out vec3 vI; out vec3 vL; void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vP = vec3(q.x * 3000., 0., q.y * 3000.); vN = vec3(0, 1, 0); vUV = q; vI = vec3(0, 0, 9); vL = vP; gl_Position = uVP * vec4(vP, 1.); }`, FS);
    // Flying Leaders reuse the foil material. Each one tumbles along its path, shrinking as it empties.
    this.pMini = GLX.program('mini', GL_FRAME + PATH + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in float aC; layout(location=3) in vec4 aUV; layout(location=4) in vec4 iA; out vec3 vP, vN; out float vC; out vec4 vUV;
void main(){ float t = uT - iA.w; float life = 5.5; float k = 15. * smoothstep(0., .25, t) * (1. - smoothstep(life * .55, life, t)); vec3 a = path(iA, max(t, 0.)), b = path(iA, max(t, 0.) + .05), y = normalize(b - a + vec3(0., .02, 0.)); float r = t * (5. + 6. * h1(iA.x)); vec3 x = normalize(cross(y, vec3(sin(r), .1, cos(r)))), z = cross(x, y); vec3 p = aP - vec3(0., .5, 0.); vP = a + (x * p.x + y * p.y + z * p.z) * k; vN = x * aN.x + y * aN.y + z * aN.z; vC = .1; vUV = aUV; gl_Position = (t < 0. || t > life) ? vec4(2., 2., 2., 1.) : uVP * vec4(vP, 1.); }`, FoilDraw.FS);
    const gl = GLX.gl; gl.useProgram(this.pMini.p); gl.uniform1i(this.pMini.u.uB, 5);
    this.pTrail = GLX.program('trail', GL_FRAME + PATH + `layout(location=4) in vec4 iA; out float vA; out float vE;
void main(){ float t = uT - iA.w, n = float(gl_VertexID / 2) / 59., sd = float(gl_VertexID & 1) * 2. - 1.; float tt = min(t, 5.2) - n * 2.6; vec3 a = path(iA, max(tt, 0.)), b = path(iA, max(tt, 0.) + .04); vec3 v = normalize(uCam.xyz - a), s = normalize(cross(b - a + 1e-4, v)); float w = .35 + n * 1.7; vE = sd; vA = (tt < 0. || t < 0.) ? 0. : (1. - n) * (1. - smoothstep(5., 8., t)); gl_Position = uVP * vec4(a + s * sd * w, 1.); }`, GL_FRAME + `in float vA, vE; out vec4 o; void main(){ float a = vA * (1. - vE * vE) * .5; o = vec4(vec3(1.1, .92, .84) * a, a); }`);
  },
  draw(t, L) {
    const gl = GLX.gl; gl.useProgram(this.pGround.p); gl.bindVertexArray(Render.vaoNone); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.useProgram(this.prog.p); gl.uniform1f(this.prog.u.uT, t); gl.uniform1f(this.prog.u.uKind, 0); gl.bindVertexArray(this.houses.v); gl.drawElementsInstanced(gl.TRIANGLES, this.houses.n, this.houses.itype, 0, this.nH);
    gl.uniform1f(this.prog.u.uKind, 1); gl.bindVertexArray(this.theatres.v); gl.drawElementsInstanced(gl.TRIANGLES, this.theatres.n, this.theatres.itype, 0, this.nT);
    const p = this.pMini, u = p.u; gl.useProgram(p.p); GLX.tex(5, gl.TEXTURE_2D_ARRAY, L.texId); gl.uniform1f(u.uT, t); gl.uniform4f(u.uFace, 0, 0, .1, 0); gl.uniform4f(u.uCol, 1, 1, 1, 0); gl.uniform1f(u.uKind, 0); gl.uniform1f(u.uUV, 1); gl.bindVertexArray(this.mini.v); gl.drawElementsInstanced(gl.TRIANGLES, this.mini.n, this.mini.itype, 0, this.nT);
  },
  drawDepth(vp, t) { const gl = GLX.gl, p = this.pDepth; gl.useProgram(p.p); gl.uniformMatrix4fv(p.u.uDVP, false, vp); gl.uniform1f(p.u.uT, t); gl.uniform1f(p.u.uKind, 0); gl.bindVertexArray(this.houses.v); gl.drawElementsInstanced(gl.TRIANGLES, this.houses.n, this.houses.itype, 0, this.nH); gl.uniform1f(p.u.uKind, 1); gl.bindVertexArray(this.theatres.v); gl.drawElementsInstanced(gl.TRIANGLES, this.theatres.n, this.theatres.itype, 0, this.nT); },
  blend(t) { const gl = GLX.gl, p = this.pTrail; gl.useProgram(p.p); gl.uniform1f(p.u.uT, t); gl.bindVertexArray(this.trail.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 120, this.nT); },
};
