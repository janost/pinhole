// The X-ray itself. Everything is drawn once, unsorted, into a half-float buffer that only adds up. A solid adds its
// back faces and subtracts its front faces, times the distance from the eye, so what is left is the exact length of
// material in the way. Thin sheets add their thickness over the cosine. A last pass turns the sums into light.
const VS = `#version 300 es
precision highp float; precision highp sampler2D;
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aAnc; layout(location=2) in vec4 aNor; layout(location=3) in vec2 aST; layout(location=4) in uvec4 aMat;
layout(location=5) in vec4 iA; layout(location=6) in vec4 iB; layout(location=7) in vec4 iC; layout(location=8) in vec4 iP;
uniform mat4 uView, uProj; uniform vec4 uBox; uniform sampler2D uJ;
out vec3 vP; out vec3 vN; out float vT; flat out vec3 fR; flat out vec4 fK;
mat4x3 joint(int i) { ivec2 q = ivec2(i * 3 % 1536, i * 3 / 1536); return transpose(mat3x4(texelFetch(uJ, q, 0), texelFetch(uJ, q + ivec2(1, 0), 0), texelFetch(uJ, q + ivec2(2, 0), 0))); }
void main() {
  vec3 p = aPos * uBox.w + uBox.xyz, a = aAnc * uBox.w + uBox.xyz, n = aNor.xyz; int f = int(aNor.w * 127. + .5); bool loose = f >= 2;
  if (loose) a = uBox.xyz;
  if (iP.w >= 0.) { int b = int(iP.w + .5); mat4x3 J = joint(b + int(aMat.y)); a = (loose ? joint(b) : J) * vec4(a, 1); if (aMat.w > 0u) J = J * (1. - float(aMat.w) / 255.) + joint(b + int(aMat.z)) * (float(aMat.w) / 255.); p = J * vec4(p, 1); n = mat3(J) * n; }
  mat4x3 I = transpose(mat3x4(iA, iB, iC)); vec4 v = uView * vec4(I * vec4(p, 1), 1); vP = v.xyz; vN = mat3(uView) * (mat3(I) * n); gl_Position = uProj * v;
  float z = iP.y >= 0. ? iP.y : float(aMat.x) / 80.; fK = z <= 1. ? vec4(1. - z, z, 0, 0) : z <= 2. ? vec4(0, 2. - z, z - 1., 0) : vec4(0, 0, 3. - z, z - 2.); fK *= iP.x;
  fR = vec3(length((uView * vec4(I * vec4(a, 1), 1)).xyz), aST.x, f & 1); vT = aST.y;
}`;
const FS = `#version 300 es
precision highp float;
centroid in vec3 vP; centroid in vec3 vN; centroid in float vT; flat in vec3 fR; flat in vec4 fK; out vec4 o;
void main() {
  float l = length(vP), c = dot(normalize(vN), vP) / l, s = vT / max(abs(c), .12);
  if (fR.z > .5 && gl_FrontFacing != (c < 0.)) s = -s;
  o = fK * ((gl_FrontFacing ? fR.x - l : l - fR.x) * fR.y + s);
}`;
const QUAD = `#version 300 es
out vec2 uv; void main() { uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(uv * 2. - 1., 0, 1); }`;
// Earth: a ray through nested balls. The land map puts mineral where there is land and water where there is not
const EARTH = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform mat3 uCam, uSpin; uniform vec3 uEye; uniform vec2 uTan; uniform float uR, uAmt; uniform sampler2D uLand;
float chord(vec3 e, vec3 d, float r) { float b = dot(e, d), h = b * b - dot(e, e) + r * r; return h > 0. && b < 0. ? 2. * sqrt(h) : 0.; }
float land(vec3 p) { p = uSpin * p; vec2 q = vec2(atan(p.x, p.z) / 6.2831853 + .5, .5 - asin(clamp(p.y, -1., 1.)) / 3.14159265); return textureLod(uLand, q, 0.).r; }
void main() {
  vec3 d = normalize(uCam * vec3((uv * 2. - 1.) * uTan, -1)), e = uEye / uR; float b = dot(e, d), h = b * b - dot(e, e) + 1.; o = vec4(0);
  if (h > 0. && b < 0.) {
    float s = sqrt(h); vec3 p = e + d * (-b - s), q = e + d * (-b + s); float k = 1. / max(s, .07), a = land(p), c = land(q);
    o.x = (2. * s) * .25 + ((1. - a) * .085 + (1. - c) * .03) * k; o.y = (a * .27 + c * .06) * k + chord(e, d, .546) * .32; o.z = chord(e, d, .546) * .22 + chord(e, d, .191) * 1.25 + .012 * k; o.xyz *= uAmt; }
  else { float g = sqrt(max(0., dot(e, e) - b * b)); o.z = b < 0. ? exp((1. - g) * 34.) * .09 * uAmt : 0.; }
}`;
const CITY_VS = `#version 300 es
layout(location=0) in vec4 a; uniform mat4 uView, uProj; uniform mat3 uSpinT; uniform vec3 uC; uniform float uR, uT, uPx; out float w;
void main() { vec4 v = uView * vec4(uC + uSpinT * a.xyz * uR * 1.002, 1); gl_Position = uProj * v; float u = fract(uT * (.9 + fract(a.w * 91.7) * .6) + fract(a.w * 37.3)); float b = exp(-pow((u - .08) / .045, 2.)) + .55 * exp(-pow((u - .3) / .055, 2.)); float s = uPx * uR * (.0065 + .0075 * a.w) * (1. + .45 * b) / -v.z; gl_PointSize = clamp(s, 1.5, uPx * .0045); w = (.55 + .9 * b) * min(1., s * s / 2.25); }`;
const CITY_FS = `#version 300 es
precision highp float; in float w; out vec4 o; uniform float uAmt; void main() { vec2 q = gl_PointCoord * 2. - 1.; o = vec4(0, 0, 0, w * uAmt * exp(-dot(q, q) * 3.2) * .9); }`;
const LIGHT = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uRes; uniform vec4 uLens, uOn; uniform vec3 uNight; uniform float uTime, uSoft, uStars, uGain; uniform vec2 uPan;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
const mat3 SG = mat3(.10, .62, 2.1, 1.55, .42, 1.25, 2.3, 1.15, .24); const vec3 SH = vec3(.12, 3.0, 2.3);
const mat3 EM = mat3(1.45, .6, .13, .26, 1.0, .58, .2, .62, 1.7); const vec3 EH = vec3(2.7, .17, .24);
void main() {
  vec2 px = uv * uRes, e = 1. / uRes; vec4 a = texture(uT, uv), b = textureLod(uT, uv, 1.6); a = max(a + (a - b) * .55, 0.) * uOn;
  vec4 m = (textureLod(uT, uv + e * vec2(40, 24), 5.4) + textureLod(uT, uv - e * vec2(40, 24), 5.4) + textureLod(uT, uv + e * vec2(-24, 40), 5.4) + textureLod(uT, uv + e * vec2(24, -40), 5.4)) * .25 * uOn; m = max(m, 0.);
  float tot = dot(m.xyz, vec3(1)), g = uGain / (1. + uSoft * tot);
  float d = distance(px, uLens.xy), w = uLens.w * smoothstep(uLens.z, uLens.z * .82, d); vec4 n = max(textureLod(uT, uv, 3.), 0.) * uOn; float q = dot(n.xyz, vec3(1)) + tot * .5, k = uGain / (1. + .6 * q + .13 * q * q); vec3 A = a.xyz * mix(g, min(g, k), w); float H = a.w * mix(uGain, 1.6, w);
  float T = dot(A, vec3(1)); vec3 day = exp(-(SG * A + SH * H + vec3(.05) * T * T)); float vg = dot(uv - .5, uv - .5); day *= mix(vec3(1), vec3(.86, .9, .94), vg * 1.5);
  vec4 gl = textureLod(uT, uv, 4.) * .5 + textureLod(uT, uv, 5.5) * .5; vec3 E = EM * A * 1.05 * exp(-H * 2.2) + EH * 1.7 * (1. - exp(-H)) + (EM * max(gl.xyz, 0.) * .10 + EH * min(max(gl.w, 0.), .8) * .55) * uGain; vec3 sky = mix(vec3(.012, .018, .05), vec3(.0, .002, .012), clamp(uv.y * 1.2, 0., 1.));
  if (uStars > 0.) { vec2 q = px / uRes.y * 46. + uPan, c = floor(q); float h = hash(c); if (h > .82) { vec2 f = fract(q) - .5 - (vec2(hash(c + 7.), hash(c + 13.)) - .5) * .7; sky += uStars * vec3(.8, .88, 1) * smoothstep(.055, 0., length(f)) * (h - .8) * 4. * exp(-T * 3.); } }
  vec3 nt = sky + 1. - exp(-E); nt = nt * nt * (3. - 2. * nt) * .35 + nt * .65;
  float wipe = uNight.y > 0. ? smoothstep(-.004, .004, uv.x - 1. + uNight.y * 1.02) : 0., N = max(uNight.x, wipe); vec3 c = mix(day, min(nt, 1.), N);
  if (uNight.y > 0. && uNight.y < 1.) { float s = abs(uv.x - 1. + uNight.y * 1.02) * uRes.x / uRes.y; c += vec3(.35, .6, 1) * (exp(-s * 300.) + .18 * exp(-s * 22.)) * smoothstep(0., .03, uNight.y); }
  float r = abs(d - uLens.z); c = mix(c, mix(vec3(.05, .1, .2), vec3(.7, .85, 1), N), uLens.w * smoothstep(uRes.y * .0016, 0., r) * .6 * smoothstep(.04, .5, dot(textureLod(uT, uLens.xy / uRes, 5.), vec4(1))));
  c += (hash(px + fract(uTime) * 61.) - .5) * mix(.022, .03, N); o = vec4(c, 1);
}`;

export function renderer(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) return null; if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return null;
  const prog = (v, f) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) + gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join('\n')); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u }; };
  const P = { body: prog(VS, FS.replace(/centroid in/g, 'in')), earth: prog(QUAD, EARTH), city: prog(CITY_VS, CITY_FS), light: prog(QUAD, LIGHT) };
  const maxS = Math.max(1, ...(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES) || [1])); let W = 0, H = 0, ms = null, fb = null, rb = null, tex = null, S = 4; const empty = gl.createVertexArray();
  const inst = gl.createBuffer(), jt = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, jt); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const JH = 20, jd = new Float32Array(1536 * JH * 4); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 1536, JH); let jn = 0;
  const meshes = new Map(), lists = new Map(); let id = new Float32Array(16 * 2048); let land = null, city = null, cityN = 0; const R = { gl, meshes, lost: false, tris: 0 };
  R.size = (w, h, samples) => {
    samples = Math.min(samples, maxS); if (w === W && h === H && samples === S && tex) return; W = w; H = h; S = samples; canvas.width = w; canvas.height = h; for (const x of [ms, fb]) gl.deleteFramebuffer(x); gl.deleteRenderbuffer(rb); gl.deleteTexture(tex); tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA16F, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); ms = rb = null; if (S > 1) { rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, S, gl.RGBA16F, w, h); ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, ms); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { gl.deleteFramebuffer(ms); gl.deleteRenderbuffer(rb); ms = rb = null; } }
  };
  R.mesh = (h, verts, index) => {
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW); for (const [i, n, t, norm, o] of [[0, 3, gl.SHORT, true, 0], [1, 3, gl.SHORT, true, 6], [2, 4, gl.BYTE, true, 12], [3, 2, gl.HALF_FLOAT, false, 16]]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, 24, o); } gl.enableVertexAttribArray(4); gl.vertexAttribIPointer(4, 4, gl.UNSIGNED_BYTE, 24, 20);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW); for (let i = 5; i < 9; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null); meshes.set(h.name, { vao, count: h.count, type: h.wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, box: [...h.c, h.r], bytes: h.wide ? 4 : 2 });
  };
  R.has = n => meshes.has(n);
  R.begin = () => { for (const l of lists.values()) l.length = 0; jn = 0; };
  R.put = (n, m, d = 1, k = -1, j = -1) => { if (d <= .004 || !meshes.has(n)) return; let l = lists.get(n); if (!l) lists.set(n, l = []); l.push(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], d, k, 0, j); };
  R.joints = J => { const b = jn; if (J instanceof Float32Array) { if ((jn + J.length / 12) * 12 > jd.length) return b; jd.set(J, jn * 12); jn += J.length / 12; } else for (const m of J) { jd.set(m, jn * 12); jn++; } return b; };
  R.globe = async (landUrl, cityUrl) => { const im = await createImageBitmap(await (await fetch(landUrl)).blob()); land = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, land); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, im); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const c = await (await fetch(cityUrl)).json(), f = new Float32Array(c.length * 4); c.forEach(([lo, la, w], i) => { const a = lo * Math.PI / 180, b = la * Math.PI / 180; f.set([Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a), w], i * 4); }); cityN = c.length; city = gl.createVertexArray(); gl.bindVertexArray(city); const cb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, cb); gl.bufferData(gl.ARRAY_BUFFER, f, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null); };
  // cam: { view, proj (column major), basis, tan }, earth: { c, r, spin, amt, eye }
  R.draw = (cam, earth, L) => {
    let n = 0; for (const l of lists.values()) n += l.length; if (n > id.length) id = new Float32Array(n * 1.5 | 0); let o = 0; const at = []; for (const [k, l] of lists) if (l.length) { id.set(l, o); at.push([k, o, l.length / 16]); o += l.length; } gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferData(gl.ARRAY_BUFFER, id.subarray(0, o), gl.DYNAMIC_DRAW);
    gl.activeTexture(gl.TEXTURE0); if (jn) { gl.bindTexture(gl.TEXTURE_2D, jt); const h = Math.ceil(jn * 3 / 1536); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1536, h, gl.RGBA, gl.FLOAT, jd.subarray(0, 1536 * h * 4)); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, ms || fb); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    if (earth && land) { const u = P.earth.u; gl.useProgram(P.earth.p); gl.bindTexture(gl.TEXTURE_2D, land); gl.uniform1i(u.uLand, 0); gl.uniformMatrix3fv(u.uCam, false, earth.basis); gl.uniformMatrix3fv(u.uSpin, false, earth.spin); gl.uniform3fv(u.uEye, earth.eye); gl.uniform2fv(u.uTan, earth.tan); gl.uniform1f(u.uR, earth.r); gl.uniform1f(u.uAmt, earth.amt); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
      const v = P.city.u; gl.useProgram(P.city.p); gl.uniformMatrix4fv(v.uView, false, earth.view); gl.uniformMatrix4fv(v.uProj, false, earth.proj); gl.uniformMatrix3fv(v.uSpinT, true, earth.spin); gl.uniform3fv(v.uC, earth.c); gl.uniform1f(v.uR, earth.r); gl.uniform1f(v.uT, L.time); gl.uniform1f(v.uPx, H * earth.proj[5]); gl.uniform1f(v.uAmt, earth.amt); gl.bindVertexArray(city); gl.drawArrays(gl.POINTS, 0, cityN); }
    const b = P.body; gl.useProgram(b.p); gl.bindTexture(gl.TEXTURE_2D, jt); gl.uniform1i(b.u.uJ, 0); gl.uniformMatrix4fv(b.u.uView, false, cam.view); gl.uniformMatrix4fv(b.u.uProj, false, cam.proj); R.tris = 0;
    for (const [k, off, c] of at) { const m = meshes.get(k); gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.uniform4fv(b.u.uBox, m.box); const most = Math.max(1, Math.floor(9e5 / m.count)); for (let i = 0; i < c; i += most) { for (let q = 0; q < 4; q++) gl.vertexAttribPointer(5 + q, 4, gl.FLOAT, false, 64, (off + i * 16 + q * 4) * 4); gl.drawElementsInstanced(gl.TRIANGLES, m.count, m.type, 0, Math.min(most, c - i)); } R.tris += c * m.count / 3; }
    gl.disable(gl.BLEND); if (ms) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0]); }
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); const u = P.light.u; gl.useProgram(P.light.p); gl.bindVertexArray(empty); gl.uniform1i(u.uT, 0); gl.uniform2f(u.uRes, W, H); gl.uniform4fv(u.uLens, L.lens); gl.uniform4fv(u.uOn, L.on); gl.uniform3f(u.uNight, L.night, L.wipe, 0); gl.uniform1f(u.uTime, L.time); gl.uniform1f(u.uSoft, L.soft); gl.uniform1f(u.uStars, L.stars); gl.uniform1f(u.uGain, L.gain); gl.uniform2fv(u.uPan, L.pan); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null);
  };
  return R;
}

export async function load(url, R) { // unpacks one file of models and hands them over a few at a time
  const buf = await new Response((await fetch(url)).body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let o = 4 + n;
  for (const h of head.models) { const v = new Uint8Array(buf, o, h.verts * 24); o += h.verts * 24; const b = h.count * (h.wide ? 4 : 2), i = new Uint8Array(buf, o, b); o += Math.ceil(b / 4) * 4; R.mesh(h, v, i); await new Promise(r => setTimeout(r)); } return head;
}
