// Draws anything made of Foil.
'use strict';
const FoilDraw = {
  init() {
    const VS = GL_FRAME + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in float aC; layout(location=3) in vec4 aUV; uniform mat4 uModel; out vec3 vP, vN; out float vC; out vec4 vUV;
void main(){ vP = (uModel * vec4(aP, 1.)).xyz; vN = mat3(uModel) * aN; vC = aC; vUV = aUV; gl_Position = uVP * vec4(vP, 1.); }`;
    // uFace: pupil offset xy, lid closure, brow anger. uKind 0 = leader print, 1 = plain colour.
    this.FS = GL_LIGHT + `in vec3 vP, vN; in float vC; in vec4 vUV; out vec4 o; uniform sampler2DArray uB; uniform vec4 uFace, uCol; uniform vec3 uParts[6]; uniform float uKind, uUV;
float ell(vec2 p, vec2 c, vec2 r){ vec2 q = (p - c) / r; return (length(q) - 1.) * min(r.x, r.y); }
void main(){ vec3 P = vP, V0 = normalize(uCam.xyz - P), N = normalize(vN); bool fl = vUV.z < 0.; if (dot(N, V0) < 0.) N = -N;
  float code = floor(vUV.w + .5), part = floor(code / 4. + .01), side = mod(code, 4.); vec4 art = vec4(uCol.rgb, 1.); float aa = fwidth(vUV.y);
  if (uKind < .5) { if (part < .5) { art = texture(uB, vec3(vUV.x + .5, 1. - vUV.y / 1.04, side > .5 && side < 1.5 ? 1. : 0.));
      if (side < .5) { vec2 p = vUV.xy; vec2 q = vec2(abs(p.x), p.y); float sg = sign(p.x); vec2 ec = vec2(.053, .757); float e = ell(q, ec, vec2(.026, .030)); // eyes and brows are drawn live
          art = mix(art, vec4(.10, .02, .03, .2), smoothstep(aa, -aa, e - .0028)); art = mix(art, vec4(.93, .91, .84, 0.), smoothstep(aa, -aa, e));
          vec2 pc = vec2(sg * ec.x, ec.y) + uFace.xy; float pu = length(p - pc) - .0135; float in_ = smoothstep(aa, -aa, e); art = mix(art, vec4(.01, .01, .012, .0), smoothstep(aa, -aa, pu) * in_); art = mix(art, vec4(1.), smoothstep(aa, -aa, length(p - pc - vec2(.004, .005)) - .003) * in_);
          float lid = q.y - (ec.y + mix(.034, -.032, uFace.z) + (q.x - ec.x) * .35 * uFace.w); art = mix(art, vec4(.93, .50, .40, .5), smoothstep(-aa, aa, lid) * in_); art = mix(art, vec4(.10, .02, .03, .2), smoothstep(aa, -aa, abs(lid) - .0018) * in_);
          vec2 b = q - vec2(.045, .808 - uFace.w * .004); b.y += (b.x) * mix(.25, -.55, uFace.w) + b.x * b.x * 6.; float br = max(abs(b.y) - .0075 * (1. - abs(b.x) * 12.), abs(b.x) - .034); art = mix(art, vec4(.03, .02, .02, .8), smoothstep(aa, -aa, br)); } }
    else { art = vec4(uParts[int(part + .1)], 1.); if (part > 3.5) { vec2 q = vUV.xy; float fr = step(.5, fract(q.x * 90.)); art.rgb *= mix(1., .6, fr * step(q.y, .612)); } } }
  if (fl) art.a = 1.;
  // Crinkle: finer creases where the sheet is squeezed and along the welds.
  float seam = fl ? 1. : exp(-max(vUV.z, 0.) * 34. / uUV); float am = .10 + min(vC * 5., .8) + seam * .45; vec4 t = texture(uMats, vec3(vUV.xy * 2.1 / uUV + part * .13 + side * .37, 5.)); vec4 t2 = texture(uMats, vec3(vUV.yx * 5.3 / uUV, 5.));
  vec3 dp1 = dFdx(P), dp2 = dFdy(P); vec2 d1 = dFdx(vUV.xy), d2 = dFdy(vUV.xy); vec3 A = cross(dp2, N), B = cross(N, dp1); vec3 T = A * d1.x + B * d2.x, Bi = A * d1.y + B * d2.y; float m = inversesqrt(max(max(dot(T, T), dot(Bi, Bi)), 1e-12)); vec2 n = (t.rg * 2. - 1.) * am * .55 + (t2.rg * 2. - 1.) * am * .30; N = normalize(N + (T * n.x + Bi * n.y) * m); if (dot(N, V0) < .02) N = normalize(N + V0 * (.04 - dot(N, V0)));
  float metal = mix(.25, 1., smoothstep(.0, 1., art.a)); vec3 alb = art.rgb; if (art.a > .8) { float l = max(alb.r, max(alb.g, alb.b)); alb = mix(alb, alb / max(l, .001), .30); } if (side > 1.5) { alb = vec3(.86, .86, .88); metal = 1.; }
  float rough = mix(.62, .15, smoothstep(.25, .8, metal)) + t.a * .05; vec3 c = shade(P, N, alb, rough, metal, 1., 0.);
  float fz = pow(1. - clamp(dot(N, V0), 0., 1.), 4.); c += vec3(.10, .09, .12) * fz * .5;
  o = vec4(haze(c, P), 1.); }`;
    this.prog = GLX.program('foil', VS, this.FS);
    const gl = GLX.gl; gl.useProgram(this.prog.p); gl.uniform1i(this.prog.u.uB, 5);
    this.depth = GLX.program('foilDepth', `layout(location=0) in vec3 aP; uniform mat4 uModel, uDVP; void main(){ gl_Position = uDVP * uModel * vec4(aP, 1.); }`, `out vec4 o; void main(){ o = vec4(1.); }`);
    this.dummy = gl.createTexture(); GLX.tex(5, gl.TEXTURE_2D_ARRAY, this.dummy); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  },
  hex: h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2)),
  leader(L, model, face) {
    const gl = GLX.gl, p = this.prog, u = p.u; gl.useProgram(p.p); GLX.tex(5, gl.TEXTURE_2D_ARRAY, L.texId); gl.uniformMatrix4fv(u.uModel, false, model); gl.uniform4f(u.uFace, ...face); gl.uniform4f(u.uCol, 1, 1, 1, 0); gl.uniform1f(u.uKind, 0); gl.uniform1f(u.uUV, 1);
    const c = [[1, 1, 1], [1.0, .42, .32], [.02, .02, .025], this.hex(L.g.hair).map(x => x + .008), this.hex(L.g.trim), this.hex(L.g.trim)]; gl.uniform3fv(u.uParts, c.flat());
    gl.bindVertexArray(L.foil.vao.v); gl.drawElements(gl.TRIANGLES, L.foil.vao.n, L.foil.vao.itype, 0);
  },
  plain(foil, model, col, uv = 1) {
    const gl = GLX.gl, p = this.prog, u = p.u; gl.useProgram(p.p); GLX.tex(5, gl.TEXTURE_2D_ARRAY, this.dummy); gl.uniformMatrix4fv(u.uModel, false, model); gl.uniform4f(u.uCol, ...col, 0); gl.uniform1f(u.uKind, 1); gl.uniform1f(u.uUV, uv);
    gl.bindVertexArray(foil.vao.v); gl.drawElements(gl.TRIANGLES, foil.vao.n, foil.vao.itype, 0);
  },
  shadow(foil, model, vp) { const gl = GLX.gl; gl.useProgram(this.depth.p); gl.uniformMatrix4fv(this.depth.u.uDVP, false, vp); gl.uniformMatrix4fv(this.depth.u.uModel, false, model); gl.bindVertexArray(foil.vao.v); gl.drawElements(gl.TRIANGLES, foil.vao.n, foil.vao.itype, 0); },
};
