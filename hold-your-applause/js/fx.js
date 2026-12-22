// Loose things in the air: foil confetti, plaster flakes, chunks of ceiling, billowing dust.
'use strict';

const FX = {
  N: 2600,
  build() {
    const gl = GLX.gl, R = rng(31), f = gl.FLOAT, d = new Float32Array(this.N * 4); for (let i = 0; i < d.length; i++) d[i] = R(); const b = GLX.buffer(d); this.flakes = GLX.vao([[0, 4, f, false, 0, 0, 1, b]]);
    // uKind 0 confetti fired from the wings, 1 plaster sifting from the ceiling, 2 dust motes near the camera.
    this.pFlake = GLX.program('flake', GL_FRAME + `layout(location=0) in vec4 aR; uniform float uT, uKind, uAmt; uniform vec3 uC0, uC1; out vec3 vP, vN, vC; out vec2 vQ;
void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vQ = q; vec4 r = aR; vec3 p; float sz = .035, t; bool on = r.w < uAmt; float s2 = fract(r.x * 77.7), s3 = fract(r.y * 53.1);
  if (uKind < .5) { t = uT - r.z * 9.; float sd = r.x < .5 ? -1. : 1.; vec3 v = vec3(-sd * (2. + 9. * s2), 9. + 7. * s3, 5. + 13. * r.y); float k = 1.15; float e = (1. - exp(-k * max(t, 0.))) / k; p = vec3(sd * 6., 2.2, 1.2) + v * e; p.y -= max(0., t - .55) * (1.1 + .7 * s2); p.x += sin(t * 1.7 + r.y * 40.) * .35; p.z += cos(t * 1.3 + r.x * 30.) * .35; on = on && t > 0. && p.y > .6; sz = .030 + .022 * s2; }
  else if (uKind < 1.5) { float per = 7. + 5. * r.z; t = mod(uT + r.z * per, per); p = vec3((r.x - .5) * 22., 15.3 - t * (1.4 + s2), 1.5 + r.y * 26.); p.x += sin(t * 2. + r.y * 20.) * .2; sz = .012 + .025 * s3 * s3; }
  else { vec3 c = floor(uCam.xyz / 5.) * 5.; p = c + (fract(r.xyz + vec3(uT * .004, -uT * .006 * (1. + s2), uT * .003)) - .5) * 10.; vec3 dlt = p - uCam.xyz; p = uCam.xyz + (fract(dlt / 10. + .5) - .5) * 10.; sz = .0035 + .004 * s3; }
  if (uKind < 1.5) sz *= smoothstep(.7, 3., distance(p, uCam.xyz)); // nothing big across the lens
  float a = uT * (4. + 9. * s2) + r.x * 40., b = uT * (3. + 7. * s3) + r.y * 40.; vec3 n = vec3(cos(a) * sin(b), cos(b), sin(a) * sin(b)); vec3 T = normalize(cross(n, vec3(.3, .9, .2))), B = cross(n, T);
  if (uKind > 1.5) { vec3 V = normalize(uCam.xyz - p); T = normalize(cross(V, vec3(0, 1, 0))); B = cross(V, T); n = V; } vP = p + (T * q.x + B * q.y * (uKind < .5 ? .55 : .8)) * sz; vN = n; float c = fract(r.w * 91.7); vC = c < .45 ? uC0 : c < .85 ? uC1 : vec3(.9); gl_Position = on ? uVP * vec4(vP, 1.) : vec4(2., 2., 2., 1.); }`,
      GL_LIGHT + `in vec3 vP, vN, vC; in vec2 vQ; out vec4 o; uniform float uKind; void main(){ vec3 V0 = normalize(uCam.xyz - vP), N = normalize(vN); if (dot(N, V0) < 0.) N = -N;
  if (uKind < .5) { o = vec4(shade(vP, N, vC, .22, 1., 1., 0.), 1.); return; }
  if (uKind < 1.5) { o = vec4(shade(vP, N, vec3(.72, .66, .55), .9, 0., 1., 0.), 1.); return; }
  float r = length(vQ); if (r > 1.) discard; vec3 L; float s = spotCone(vP, L); if (s > .001) s *= shadow4(uShadowMap, uSpotVP, vP, .001, .001); vec3 c = uSpotC.rgb * s * .22; if (uHole.z > .05) { float m = sunMask(vP); if (m > .01) m *= shadow4(uA, uSunVP, vP, .001, .001); c += uSunC.rgb * m * .16; } float d = distance(vP, uCam.xyz); float a = (1. - r) * smoothstep(.25, .9, d) * smoothstep(6., 3., d); o = vec4(c * a, 0.); }`);
    // Ceiling chunks: rough slabs with a painted face.
    const mb = new MeshBuilder(), pts = []; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + R() * .5, r = .75 + R() * .4; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
    const tri = (a, b2, c, m) => { const n = V.norm(V.cross(V.sub(b2, a), V.sub(c, a))); mb.i.push(mb.vert(a, n, a[0], a[2], m), mb.vert(b2, n, b2[0], b2[2], m), mb.vert(c, n, c[0], c[2], m)); };
    for (let i = 0; i < 6; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % 6], h = .16; tri([0, -h, 0], [ax, -h, az], [bx, -h, bz], 1); tri([0, h, 0], [bx * .85, h, bz * .85], [ax * .85, h, az * .85], 0); tri([ax, -h, az], [ax * .85, h, az * .85], [bx, -h, bz], 0); tri([bx, -h, bz], [ax * .85, h, az * .85], [bx * .85, h, bz * .85], 0); }
    const vb = GLX.buffer(new Float32Array(mb.v)), cd = []; this.nChunk = 190; for (let i = 0; i < this.nChunk; i++) cd.push(R(), R(), R(), R()); const cb = GLX.buffer(new Float32Array(cd)), S = 44;
    this.chunk = GLX.vao([[0, 3, f, false, S, 0, 0, vb], [1, 3, f, false, S, 12, 0, vb], [3, 1, f, false, S, 32, 0, vb], [4, 4, f, false, 0, 0, 1, cb]], new Uint16Array(mb.i));
    this.pChunk = GLX.program('chunk', GL_FRAME + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=3) in float aM; layout(location=4) in vec4 aR; uniform float uT; out vec3 vP, vN; out float vM, vR;
mat3 rotA(vec3 a, float t){ float c = cos(t), s = sin(t); a = normalize(a); return mat3(c + a.x * a.x * (1. - c), a.y * a.x * (1. - c) + a.z * s, a.z * a.x * (1. - c) - a.y * s, a.x * a.y * (1. - c) - a.z * s, c + a.y * a.y * (1. - c), a.z * a.y * (1. - c) + a.x * s, a.x * a.z * (1. - c) + a.y * s, a.y * a.z * (1. - c) - a.x * s, c + a.z * a.z * (1. - c)); }
void main(){ float s = aR.z; float sz = mix(.07, .52, s * s * s); float t = uT - aR.w * aR.w * 1.3; float a = aR.x * 6.283, r = sqrt(aR.y) * 3.3; vec2 h = vec2(cos(a), sin(a)); float up = 3.5 * (1. - aR.y) * (1. - s * .6); vec3 p = vec3(uHole.x + h.x * r, 15.6, uHole.y + h.y * r); float tt = max(t, 0.); p.xz += h * tt * (.6 + 1.8 * aR.y); p.y += up * tt - 4.9 * tt * tt;
  mat3 R = rotA(vec3(aR.y - .5, aR.x - .5, .3), tt * (1.5 + 5. * (1. - s))); vP = p + R * (aP * sz); vN = R * aN; vM = aM; vR = aR.x; gl_Position = (t < 0. || p.y < 1.) ? vec4(2., 2., 2., 1.) : uVP * vec4(vP, 1.); }`,
      GL_LIGHT + `in vec3 vP, vN; in float vM, vR; out vec4 o; void main(){ vec3 N = normalize(vN); if (dot(N, uCam.xyz - vP) < 0.) N = -N; vec3 alb = vM > .5 ? mix(vec3(.25, .43, .52), vec3(.8, .55, .46), step(.5, vR)) : vec3(.66, .58, .46); o = vec4(haze(shade(vP, N, alb, .9, 0., 1., 0.), vP), 1.); }`);
    // Dust: a handful of big soft puffs.
    this.pDust = GLX.program('dust', GL_FRAME + `layout(location=0) in vec4 aR; uniform float uT; uniform vec2 uPS; out vec2 vQ; out float vA; out vec3 vP; out float vR;
void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float t = uT - aR.w * 1.2; float life = 7. + 6. * aR.z; float k = clamp(t / life, 0., 1.); float a = aR.x * 6.283; vec3 p = vec3(uHole.x + cos(a) * 2.5 * aR.y, 15.2, uHole.y + sin(a) * 2.5 * aR.y); float fall = 1. - exp(-t * .55); p.y -= fall * (3. + 11.5 * aR.z); p.xz += vec2(cos(a), sin(a)) * (fall * (1. + 5. * aR.y)); float sz = 1.0 + 3.6 * (1. - exp(-t * .6)); vQ = q; vR = aR.x; vA = smoothstep(0., .06, k) * pow(1. - k, 1.6); vP = p; vec4 c = uVP * vec4(p, 1.); c.xy += q * uPS * sz; gl_Position = t < 0. ? vec4(2.) : c; }`,
      GL_FRAME + `in vec2 vQ; in float vA, vR; in vec3 vP; out vec4 o; uniform sampler2D uNoise; uniform vec3 uDC; void main(){ float r = length(vQ); if (r > 1.) discard; float n = texture(uNoise, vQ * .021 + vR * 7.).r * .6 + texture(uNoise, vQ * .05 + vR * 3.).g * .4; float a = vA * smoothstep(1., .1, r + (n - .5) * .9) * .075; o = vec4(uDC * (.75 + .35 * vQ.y) * a, a); }`);
  },
  flake(kind, t, amt, c0 = [1, 0, 0], c1 = [1, 1, 0], n = this.N) { if (amt <= 0) return; const gl = GLX.gl, p = this.pFlake, u = p.u; gl.useProgram(p.p); gl.uniform1f(u.uT, t); gl.uniform1f(u.uKind, kind); gl.uniform1f(u.uAmt, amt); gl.uniform3f(u.uC0, ...c0); gl.uniform3f(u.uC1, ...c1); gl.bindVertexArray(this.flakes.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); },
  chunks(t) { if (t < 0 || t > 5) return; const gl = GLX.gl, p = this.pChunk; gl.useProgram(p.p); gl.uniform1f(p.u.uT, t); gl.bindVertexArray(this.chunk.v); gl.drawElementsInstanced(gl.TRIANGLES, this.chunk.n, this.chunk.itype, 0, this.nChunk); },
  dust(t, sx, sy, col, n = 90) { if (t < 0 || t > 14) return; const gl = GLX.gl, p = this.pDust; gl.useProgram(p.p); gl.uniform1f(p.u.uT, t); gl.uniform2f(p.u.uPS, sx, sy); gl.uniform3f(p.u.uDC, ...col); gl.bindVertexArray(this.flakes.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); },
};
