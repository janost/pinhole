// Everything the graphics card does.
const HEAD = `#version 300 es
precision highp float; precision highp sampler3D;
uniform mat3 uEye; uniform vec2 uLens; uniform vec3 uCam; uniform vec2 uSize; uniform float uTime;
const float FC = 2. / log2(90001.);
// A dome, not a window: the picture is stereographic, so an animal at the edge keeps its shape. Distances run from half a light year to twenty
// thousand, so depth is kept as a logarithm.
vec4 dome(vec3 p) { vec3 v = (p - uCam) * uEye; float d = length(v), w = (d + v.z) * .5; return vec4(v.xy / uLens, (log2(1. + d) * FC - 1.) * w, w); }
`;
const SKY = [`${HEAD} out vec2 v; void main() { v = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(v, 1., 1.); }`, `${HEAD}
in vec2 v; out vec4 o; uniform vec3 uDeep, uLight, uMilk; uniform sampler3D uNoise;
const vec3 POLE = vec3(-.867667, -.000301, .497147), MID = vec3(-.054876, -.993821, -.096477);
float n(vec3 p) { return texture(uNoise, p).r; }
void main() {
  vec2 s = v * uLens; float k = dot(s, s) * .25; vec3 d = uEye * vec3(s, 1. - k) / (1. + k);
  float a = n(d * .9) * .5 + n(d * 2.1 + .3) * .3 + n(d * 5.3 + .6) * .2, brush = n(vec3(d.xy * 9. + a, d.z * 38.)) - .5;
  float b = dot(d, POLE) + (n(d * 1.3 + .7) - .5) * .16, l = dot(d, MID) * .5 + .5, cloud = n(d * 3.1 + .1) * .6 + n(d * 7.7) * .4;
  float milk = exp(-b * b / (.014 + .03 * l * l)) * (.35 + .65 * l) * smoothstep(.28, .75, cloud + .18 * l) * (1. - .75 * l * exp(-pow((b + .015) / .035, 2.)) * smoothstep(.4, .6, n(d * 4.3 + .45)));
  vec3 c = mix(uDeep, uLight, clamp(.18 + .9 * (a - .35) + .10 * brush + .1 * d.z, 0., 1.));
  c = mix(c, uMilk, milk * .55 + .02 * brush);
  float vig = dot(v, v); c = mix(c, uDeep, .22 * smoothstep(.6, 2., vig));
  o = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) / 255., 1.);
}`];

const STAR = [`${HEAD}
layout(location = 0) in vec3 aAt; layout(location = 1) in vec2 aKind; uniform vec4 uRange; uniform vec3 uStar; uniform float uUnit, uDark; out vec4 vTint; out vec3 vForm;
void main() {
  vec3 r = aAt - uCam; float d = length(r), m = aKind.x * 28.3333 - 12. + 5. * log2(max(d, 1e-3) / 32.61564) * .30103, h = fract(float(gl_VertexID) * .61803);
  gl_Position = vec4(2.); gl_PointSize = 0.; if (m > uRange.y || m < uRange.x || d < .3) return;
  vec4 q = dome(aAt); if (q.w < d * .12) return; q.z = 0.; gl_Position = q;
  float s = m < 4.6 ? 6.5 + 6. * (4.6 - m) : 1.3 + 4.1 * pow(max(0., (7.6 - m) / 3.), 1.4); s = min(s, 36. + 6. * max(0., -1.5 - m)); s = min(s, 90.);
  s *= 1. + .1 * sin(uTime * (.7 + h * 1.6) + h * 50.) * step(m, 4.);
  float px = s * uUnit; gl_PointSize = max(px, 1.) * (1. + .2 * smoothstep(5., 9., s)) + 2.;
  float c = aKind.y * 2.8333 - .5; vec3 heat = mix(vec3(.74, .86, 1.), mix(vec3(1., .95, .84), vec3(1., .62, .36), smoothstep(.7, 1.7, c)), smoothstep(-.1, .6, c));
  vTint = vec4(mix(uStar, uStar * heat, uDark * .75), clamp(px, 0., 1.) * mix(1., .34, smoothstep(4.6, 7.4, m)) * uRange.z);
  vForm = vec3(gl_PointSize * .5, h * 6.28, smoothstep(5., 9., s));
}`, `${HEAD}
in vec4 vTint; in vec3 vForm; out vec4 o; uniform vec3 uEdge;
void main() {
  vec2 p = (gl_PointCoord - .5) * 2. * vForm.x; float r = length(p), R = (vForm.x - 1.) / (1. + .2 * vForm.z), a = atan(p.y, p.x) + vForm.y;
  float ray = pow(abs(cos(a * 4.)), 5.), edge = R * mix(1., mix(.36, 1., ray), vForm.z);
  float body = clamp(edge - r + .5, 0., 1.), line = clamp(edge + max(1.2, R * .16) - r + .5, 0., 1.) * vForm.z * .85;
  float k = max(body, line) * vTint.a; o = vec4(mix(uEdge, vTint.rgb * (1.06 - .22 * r / R), body / max(body, line + 1e-4)) * k, k);
}`];

const SHEET = [`${HEAD}
layout(location = 0) in vec2 aUV; layout(location = 1) in vec4 aAt; layout(location = 2) in vec3 aSide; uniform vec3 uFrom; uniform float uSway, uSeed; out vec3 vSide; out vec2 vUV; out vec3 vAt; out float vFar;
void main() {
  // the skin is pinned to its stars and hangs loose between them
  vec3 p = aAt.xyz; float e = aAt.w, t = uTime * .5 + uSeed; vec3 u = normalize(p);
  p += length(p) * uSway * e * vec3(sin(t + u.y * 9.), sin(t * 1.13 + u.z * 9. + 2.), sin(t * .91 + u.x * 9. + 4.)) * .0075;
  vUV = aUV; vSide = aSide; vFar = e; vAt = p + uFrom - uCam; gl_Position = dome(p + uFrom);
}`, `${HEAD}
in vec2 vUV; in vec3 vAt, vSide; in float vFar; out vec4 o; uniform sampler2D uInk, uPaint; uniform sampler3D uNoise; uniform vec3 uInkCol, uLine, uFog; uniform float uShow, uOff, uHot, uVeil;
void main() {
  float side = dot(normalize(vAt), uEye[2]); if (side < .02) discard;                 // on a dome, a piece right behind you would be drawn round everything else
  vec4 c = texture(uPaint, vUV); vec2 g = vUV * 4096.; float px = max(length(dFdx(g)), length(dFdy(g)));
  float w = clamp(px * .3, .07, .5), a = smoothstep(.5 - w, .5 + w, c.a);
  float n = texture(uNoise, vec3(vUV * 9., .5)).r, front = uShow * 1.5 - vFar - .5 * n; a *= smoothstep(0., .03, front); if (a < .01) discard;
  float i = texture(uInk, vUV).r; w = clamp(px * .42, .16, .62); i = px < 1.6 ? smoothstep(.45 - w, .45 + w, i) : min(1., i * 1.25);
  vec3 N = normalize(vSide + 1e-9), V = normalize(vAt); float face = abs(dot(N, V)), d = length(vAt);
  vec3 col = c.rgb * mix(1., .82 + .34 * pow(face, .8), uOff); col *= 1. + .22 * uHot;
  col = mix(col, uInkCol, i * .94);
  float rim = 1. - smoothstep(0., .16, front); col = mix(col, uLine * 1.15, rim);
  col = mix(col, uFog, uOff * .7 * (1. - exp(-d / 5200.)));
  a *= smoothstep(.4, 3.2, d) * smoothstep(.02, .27, side) * mix(1., uVeil, uOff); o = vec4(col * a, a);
}`];

// threads between the stars, and the globe: straight pieces with a width in pixels
const THREAD = [`${HEAD}
layout(location = 0) in vec4 aA; layout(location = 1) in vec4 aB; uniform vec3 uFrom; uniform float uWide, uScale; uniform float uShows[64]; uniform int uPlain; out float vX, vK, vW;
void main() {
  float t = float(gl_VertexID & 1), s = float(gl_VertexID >> 1) * 2. - 1.; vec3 A = aA.xyz * uScale + uFrom, B = aB.xyz * uScale + uFrom;
  vec4 a = dome(A), b = dome(B); gl_Position = vec4(2.); if (a.w < length(A - uCam) * .06 || b.w < length(B - uCam) * .06) return;
  vec2 p = a.xy / a.w * uSize, q = b.xy / b.w * uSize, e = q - p; float l = length(e); e = l > 1e-4 ? e / l : vec2(1., 0.);
  vec4 c = t < .5 ? a : b; c.xy += vec2(-e.y, e.x) * s * (uWide + 1.) / uSize * c.w; gl_Position = c;
  vX = s * (uWide + 1.); vW = uWide; float show = uPlain == 1 ? aB.w : uShows[int(aB.w)]; vK = uPlain == 1 ? show : clamp(show * 2.6 - aA.w * .9 - .4 * t, 0., 1.);
}`, `${HEAD}
in float vX, vK, vW; out vec4 o; uniform vec4 uTone; void main() { float a = clamp(vW * .5 + .6 - abs(vX) * .5, 0., 1.) * uTone.a * vK; if (a < .003) discard; o = vec4(uTone.rgb * a, a); }`];

// the graduated circle of the ecliptic, cut as on the woodcut: single degrees, and three of the twelve signs in solid blocks
const RING = [`${HEAD} layout(location = 0) in vec2 aAt; uniform float uScale; out vec2 v; out float vZ; void main() { v = aAt; float h = aAt.y * .0105; vec3 p = vec3(cos(aAt.x), sin(aAt.x), h) * uScale; vZ = dot(p - uCam, uEye[2]); gl_Position = dome(p); }`, `${HEAD}
in vec2 v; in float vZ; out vec4 o; uniform vec4 uTone, uGround;
void main() {
  if (vZ < 0.) discard;
  float g = degrees(v.x), w = fwidth(g) * .9, y = abs(v.y), wy = fwidth(v.y); float tick = 1. - smoothstep(w * .6, w * 1.4, abs(fract(g + .5) - .5)), five = 1. - smoothstep(w * .6, w * 1.6, abs(fract(g / 30. + .5) - .5) * 30.);
  float rim = 1. - smoothstep(wy, wy * 2.2, abs(y - .9)), block = mod(floor(g / 30.), 4.) == 1. ? step(.5, fract(g * .5)) * step(y, .9) : 0.;
  float l = max(max(rim, tick * .7 * step(y, .9) * smoothstep(.5, .16, w)), max(five * step(y, .98), block * smoothstep(.9, .3, w))), fill = step(y, .93) * uGround.a; vec4 c = vec4(uGround.rgb * fill, fill); c = c * (1. - l) + vec4(uTone.rgb, 1.) * l; o = c * uTone.a; if (o.a < .003) discard;
}`];

// colouring in: the paint class of every spot becomes a colour, with pigment that settles unevenly and gathers at the edges
const TINT = [`#version 300 es
layout(location = 0) in vec4 aBox; flat out int vN; out vec2 vUV; void main() { vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vUV = mix(aBox.xy, aBox.zw, c); vN = gl_InstanceID; gl_Position = vec4(vUV * 2. - 1., 0., 1.); }`, `#version 300 es
precision highp float; precision highp sampler3D; flat in int vN; in vec2 vUV; out vec4 o; uniform sampler2D uPaint; uniform sampler2D uBox; uniform sampler3D uNoise; uniform float uSeed;
int kind(vec2 uv) { return int(texelFetch(uPaint, ivec2(uv * vec2(textureSize(uPaint, 0))), 0).r * 255. / 24. + .5); }
vec3 paint(int k) { return texelFetch(uBox, ivec2(k, vN), 0).rgb; }
void main() {
  float z = uSeed + float(vN) * .37; vec2 j = vec2(texture(uNoise, vec3(vUV * 40., z)).r, texture(uNoise, vec3(vUV * 40. + .5, z)).r) - .5; vec2 uv = vUV + j * .0032; int k = kind(uv);
  float edge = 0.; vec3 c = paint(k); for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; vec2 q = vec2(cos(a), sin(a)); int m = kind(uv + q * .0011); if (m != k) { edge += 1. / 6.; c += paint(m) * .12; } } c /= 1. + .72 * edge;
  float wash = texture(uNoise, vec3(vUV * 7., z)).r * .55 + texture(uNoise, vec3(vUV * 19. + .2, z)).r * .3 + texture(uNoise, vec3(vUV * 67., z)).r * .15;
  float cov = texture(uPaint, vUV).g, rim = 0.; for (int i = 0; i < 8; i++) { float a = float(i) * .7854; rim += 1. - texture(uPaint, vUV + vec2(cos(a), sin(a)) * .0042).g; } rim /= 8.;
  c *= .80 + .42 * wash; c = mix(c, c * c * (1.4 - .4 * c), .55 * smoothstep(.05, .5, rim) + .35 * edge); c = mix(c, vec3(dot(c, vec3(.3, .6, .1))), -.08);
  o = vec4(c, cov);
}`];

export async function painter(canvas, data) {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!gl) return null;
  const small = Math.min(screen.width, screen.height) < 700 || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 4096;
  const quick = gl.getExtension('KHR_parallel_shader_compile'), aniso = gl.getExtension('EXT_texture_filter_anisotropic'), clock = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const started = Object.entries({ SKY, STAR, SHEET, THREAD, RING, TINT }).map(([name, src]) => { const p = gl.createProgram(); src.forEach((s, i) => { const h = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); }); gl.linkProgram(p); return [name, p]; });
  const P = {};
  for (const [name, p] of started) {
    if (quick) while (!gl.isContextLost() && !gl.getProgramParameter(p, quick.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 12));
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(name + ': ' + gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join(' ') + gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); } P[name] = { p, u };
  }
  const buffer = (d, use = gl.STATIC_DRAW, kind = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, d, use); return b; };
  const vao = f => { const v = gl.createVertexArray(); gl.bindVertexArray(v); f(); gl.bindVertexArray(null); return v; };
  const attr = (b, i, n, type = gl.FLOAT, norm = false, stride = 0, at = 0, each = 0) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, norm, stride, at); gl.vertexAttribDivisor(i, each); };

  // noise, as a small block that repeats
  const N = 32, cube = new Uint8Array(N ** 3); { let s = 7; for (let i = 0; i < cube.length; i++) { s = Math.imul(s, 1103515245) + 12345 | 0; cube[i] = s >>> 16; } }
  const tex = (kind, f) => { const t = gl.createTexture(); gl.bindTexture(kind, t); f(); return t; }, set = (kind, o) => { for (const k in o) gl.texParameteri(kind, gl['TEXTURE_' + k], gl[o[k]]); };
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const noise = tex(gl.TEXTURE_3D, () => { gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, N, N, N, 0, gl.RED, gl.UNSIGNED_BYTE, cube); set(gl.TEXTURE_3D, { MIN_FILTER: 'LINEAR', MAG_FILTER: 'LINEAR', WRAP_S: 'REPEAT', WRAP_T: 'REPEAT', WRAP_R: 'REPEAT' }); });
  const sheet = (image, inner, format) => tex(gl.TEXTURE_2D, () => { gl.texStorage2D(gl.TEXTURE_2D, Math.log2(image.width) + 1, inner, image.width, image.height); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, format, gl.UNSIGNED_BYTE, image); set(gl.TEXTURE_2D, { MIN_FILTER: 'LINEAR_MIPMAP_LINEAR', MAG_FILTER: 'LINEAR', WRAP_S: 'CLAMP_TO_EDGE', WRAP_T: 'CLAMP_TO_EDGE' }); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 6); });
  const open = async (blob, size) => createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(size ? { resizeWidth: size, resizeHeight: size, resizeQuality: 'high' } : {}) });
  const breath = () => new Promise(r => setTimeout(r, 0));
  const inkImage = await open(data.ink, small ? 2048 : 0), ink = sheet(inkImage, gl.R8, gl.RED); inkImage.close(); await breath(); gl.bindTexture(gl.TEXTURE_2D, ink); gl.generateMipmap(gl.TEXTURE_2D); await breath();
  const paintImage = await open(data.paint), kinds = sheet(paintImage, gl.RG8, gl.RG); paintImage.close(); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);

  const SIDE = small ? 1024 : 2048, corner = buffer(new Float32Array(8));
  const starAt = buffer(data.xyz), starKind = buffer(data.kind), uv = buffer(data.uv), index = data.index;
  const stars = vao(() => { attr(starAt, 0, 3); attr(starKind, 1, 2, gl.UNSIGNED_BYTE, true); });
  const boxes = vao(() => attr(buffer(data.boxes), 0, 4, gl.FLOAT, false, 0, 0, 1)), nothing = gl.createVertexArray();
  const boxTex = gl.createTexture(), frame = gl.createFramebuffer();
  // the globe: twelve meridians and two small circles, as pieces
  const globe = []; const at = (lon, lat) => [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)], piece = (a, b, k) => globe.push(...a, 0, ...b, k);
  for (let m = 0; m < 12; m++) for (let k = -21; k < 21; k++) { const lon = m * Math.PI / 6; piece(at(lon, k * Math.PI / 45), at(lon, (k + 1) * Math.PI / 45), 1); }
  for (const lat of [-84, 84, 66.56, -66.56]) for (let k = 0; k < 90; k++) piece(at(k * Math.PI / 45, lat * Math.PI / 180), at((k + 1) * Math.PI / 45, lat * Math.PI / 180), .7);
  const line = d => { const b = buffer(d, gl.DYNAMIC_DRAW); return { b, n: d.length / 8, v: vao(() => { attr(b, 0, 4, gl.FLOAT, false, 32, 0, 1); attr(b, 1, 4, gl.FLOAT, false, 32, 16, 1); }) }; };
  const cage = line(new Float32Array(globe));
  const band = []; for (let k = 0; k <= 360; k++) band.push(k * Math.PI / 180, -1, k * Math.PI / 180, 1); const ring = vao(() => attr(buffer(new Float32Array(band)), 0, 2));

  // two skies at most: the one you are leaving and the one you are coming to
  const sky = () => {
    const at = buffer(new Float32Array(data.verts * 4), gl.DYNAMIC_DRAW), side = buffer(new Float32Array(data.verts * 3), gl.DYNAMIC_DRAW), i = vao(() => { attr(uv, 0, 2); attr(at, 1, 4); attr(side, 2, 3); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, index.b ||= buffer(index, gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER)); });
    const colour = tex(gl.TEXTURE_2D, () => { gl.texStorage2D(gl.TEXTURE_2D, Math.log2(SIDE) + 1, gl.RGBA8, SIDE, SIDE); set(gl.TEXTURE_2D, { MIN_FILTER: 'LINEAR_MIPMAP_LINEAR', MAG_FILTER: 'LINEAR', WRAP_S: 'CLAMP_TO_EDGE', WRAP_T: 'CLAMP_TO_EDGE' }); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); });
    return { at, side, i, colour, threads: line(new Float32Array(8)) };
  };
  const bind = (unit, kind, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(kind, t); };
  const use = (n, w) => { const { p, u } = P[n]; gl.useProgram(p); if (w && u.uEye) { gl.uniformMatrix3fv(u.uEye, false, w.look); gl.uniform2fv(u.uLens, w.lens); gl.uniform3fv(u.uCam, w.cam); gl.uniform1f(u.uTime, w.time); } if (w && u.uSize) gl.uniform2f(u.uSize, gl.drawingBufferWidth, gl.drawingBufferHeight); return u; };

  return {
    gl, clock, small, sky,
    fill(s, made) { gl.bindBuffer(gl.ARRAY_BUFFER, s.at); gl.bufferSubData(gl.ARRAY_BUFFER, 0, made.out); gl.bindBuffer(gl.ARRAY_BUFFER, s.side); gl.bufferSubData(gl.ARRAY_BUFFER, 0, made.normals); gl.bindBuffer(gl.ARRAY_BUFFER, s.threads.b); gl.bufferData(gl.ARRAY_BUFFER, made.threads, gl.DYNAMIC_DRAW); s.threads.n = made.threads.length / 8; },
    // Colours a sky in, a strip at a time: call it with part 0, 1, 2 … until it returns false.
    colour(s, pixels, seed, part) {
      const PARTS = 8, u = use('TINT'); if (part > PARTS) return false;
      gl.bindTexture(gl.TEXTURE_2D, null); if (part === PARTS) { bind(0, gl.TEXTURE_2D, s.colour); gl.generateMipmap(gl.TEXTURE_2D); return false; }
      bind(1, gl.TEXTURE_2D, boxTex); if (!part) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 9, pixels.length / 36, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels); set(gl.TEXTURE_2D, { MIN_FILTER: 'NEAREST', MAG_FILTER: 'NEAREST' }); }
      bind(0, gl.TEXTURE_2D, kinds); bind(2, gl.TEXTURE_3D, noise); gl.uniform1i(u.uPaint, 0); gl.uniform1i(u.uBox, 1); gl.uniform1i(u.uNoise, 2); gl.uniform1f(u.uSeed, seed);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.colour, 0); gl.viewport(0, 0, SIDE, SIDE); gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(0, part * SIDE / PARTS, SIDE, SIDE / PARTS); if (!part) { gl.disable(gl.SCISSOR_TEST); gl.clearColor(.5, .4, .3, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.SCISSOR_TEST); }
      gl.bindVertexArray(boxes); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, data.boxes.length / 4); gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return true;
    },
    // w is the world as main.js sees it now.
    draw(w) {
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight; let u; gl.viewport(0, 0, W, H); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); u = use('SKY', w); gl.uniform3fv(u.uDeep, w.box.deep); gl.uniform3fv(u.uLight, w.box.light); gl.uniform3fv(u.uMilk, w.box.milk); bind(0, gl.TEXTURE_3D, noise); gl.uniform1i(u.uNoise, 0); gl.bindVertexArray(nothing); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      const dots = (from, to, k) => { const u = use('STAR', w); gl.uniform4f(u.uRange, from, to, k, 0); gl.uniform3fv(u.uStar, w.box.star); gl.uniform3fv(u.uEdge, w.edge); gl.uniform1f(u.uUnit, w.unit); gl.uniform1f(u.uDark, w.dark); gl.bindVertexArray(stars); gl.drawArrays(gl.POINTS, 0, data.stars); };
      dots(-40, 7.6, 1);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      const globeAt = front => {
        gl.depthMask(false); if (w.globe.k < .01) return; const s = w.globe.r, t = w.box.line;
        u = use('THREAD', w); gl.uniform1i(u.uPlain, 1); gl.uniform1f(u.uScale, s); gl.uniform3f(u.uFrom, 0, 0, 0); gl.uniform1f(u.uWide, 1.1 * w.unit); gl.uniform4f(u.uTone, ...t, w.globe.lines * w.globe.k); gl.bindVertexArray(cage.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cage.n);
        u = use('RING', w); gl.uniform1f(u.uScale, s); gl.uniform4f(u.uTone, ...t, w.globe.k); gl.uniform4f(u.uGround, ...w.box.deep, .72); gl.bindVertexArray(ring); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 722);
      };
      for (const s of w.skies) {
        u = use('SHEET', w); bind(0, gl.TEXTURE_2D, ink); bind(1, gl.TEXTURE_2D, s.gpu.colour); bind(2, gl.TEXTURE_3D, noise); gl.uniform1i(u.uInk, 0); gl.uniform1i(u.uPaint, 1); gl.uniform1i(u.uNoise, 2); gl.uniform3fv(u.uFrom, s.from); gl.uniform3fv(u.uInkCol, s.box.ink); gl.uniform3fv(u.uLine, s.box.line); gl.uniform3fv(u.uFog, w.fog); gl.uniform1f(u.uOff, s.off); gl.uniform1f(u.uSway, w.sway); gl.uniform1f(u.uVeil, .96);
        gl.depthMask(true); gl.bindVertexArray(s.gpu.i);
        for (const f of s.order) { if (f.show <= 0) continue; gl.uniform1f(u.uShow, f.show); gl.uniform1f(u.uHot, f.hot); gl.uniform1f(u.uSeed, f.n * 1.7); gl.drawElements(gl.TRIANGLES, data.figures[f.n].i[1], gl.UNSIGNED_SHORT, data.figures[f.n].i[0] * 2); }
        gl.depthMask(false); u = use('THREAD', w); gl.disable(gl.DEPTH_TEST); gl.uniform1i(u.uPlain, 0); gl.uniform1f(u.uScale, 1); gl.uniform3fv(u.uFrom, s.from); gl.uniform1f(u.uWide, 2.2 * w.unit); gl.uniform4f(u.uTone, ...s.box.line, s.thread); gl.uniform1fv(u.uShows, s.shows); gl.bindVertexArray(s.gpu.threads.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.gpu.threads.n); gl.enable(gl.DEPTH_TEST);
      }
      globeAt(); gl.disable(gl.DEPTH_TEST); dots(-40, 4.6, 1);
    },
  };
}
