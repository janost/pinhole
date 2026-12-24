// Draws the wall and everything on it. One quad for each thing, with its shadow in the same quad. All photographs live in one atlas of 64 px cells;
// the ones that are seen from close by also get a place in a second texture, at 224 px.
const VS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec2 corner; layout(location=1) in vec3 was; layout(location=2) in vec3 is; layout(location=3) in vec4 what; layout(location=4) in vec3 tint;
uniform vec4 view; uniform vec3 mixing; uniform vec2 light; // view: middle and half size; mixing: between two steps, how much tint, pixels in a unit
out vec2 q; out vec2 lean; flat out vec2 cell; flat out float near; flat out vec3 gain; flat out float px;
void main() {
  vec3 p = mix(was, is, mixing.x); float s = sin(p.z), c = cos(p.z), e = what.x * (1. + .13 * mixing.y); px = e * mixing.z; lean = mat2(c, -s, s, c) * light / e;
  vec2 far = lean * .35; q = px > 26. ? corner * 1.42 : corner * (.89 + abs(far)) + far; // from far away, just enough room for the photo and its shadow
  vec2 w = p.xy + mat2(c, s, -s, c) * (q * e); gl_Position = vec4((w - view.xy) / view.zw, 0, 1);
  cell = vec2(mod(what.y, 64.), floor(what.y / 64.)); near = what.z; gain = mix(vec3(1), tint * 2.55, mixing.y);
}`;
const FS = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 q; in vec2 lean; flat in vec2 cell; flat in float near; flat in vec3 gain; flat in float px;
uniform sampler2D atlas, close; uniform vec2 grid; uniform float shade; out vec4 o;
float ghost(vec2 p, float lod) { vec2 c = clamp(p, -.86, .86); float fall = 1. - smoothstep(.0, .3, length(p - c)); return textureLod(atlas, (cell + vec2(c.x, -c.y) * .5 + .5) / grid, lod).a * fall; }
void main() {
  vec4 t = vec4(0); float m = max(abs(q.x), abs(q.y));
  if (m < 1.) {
    if (near >= 0.) t = textureLod(close, (vec2(mod(near, 8.), floor(near / 8.)) + clamp(vec2(q.x, -q.y) * .5 + .5, .01, .99)) / 8., log2(128. / px) - .3);
    else t = textureLod(atlas, (cell + clamp(vec2(q.x, -q.y) * .5 + .5, .03, .97)) / grid, log2(32. / px) - .4);
  }
  // A shadow on whatever lies behind it
  vec3 rgb = t.rgb * gain; float s = 0.;
  if (px < 26.) { if (t.a < .98) s = ghost(q - lean * .7, 2.5) * .8; }
  else { s = ghost(q - lean * .85, 2.8) * .75; float up = ghost(q + lean * .3, 2.) - ghost(q - lean * .3, 2.); rgb *= 1. - .35 * clamp(up, -.5, 1.); } // a little more light on the side it comes from
  o = vec4(min(rgb, t.a), t.a + (1. - t.a) * s * shade);
}`;
const WALL_VS = `#version 300 es
layout(location=0) in vec2 corner; out vec2 p; void main() { p = corner; gl_Position = vec4(corner, 0, 1); }`;
const WALL_FS = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 p; uniform vec3 paint; uniform vec4 view; uniform float behind; uniform sampler2D heap; out vec4 o;
float h(vec2 v) { return fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 w = view.xy + p * view.zw; float d = length((p - vec2(-.35, .75)) * vec2(.8, .62)); vec3 c = paint * (1.07 - .2 * d * d);
  c *= 1. - .22 * exp(-max(0., w.y) / (view.w * .10)); // the corner where the wall meets the floor
  float x = clamp(w.x - .5, 0., 510.), top = mix(texelFetch(heap, ivec2(x, 0), 0).r, texelFetch(heap, ivec2(x + 1., 0), 0).r, fract(x)); // it is dark behind the heap
  c *= 1. - behind * .78 * smoothstep(0., 1.5, top - w.y);
  o = vec4(c + (h(gl_FragCoord.xy) - .5) / 200., 1);
}`;

export function makeRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'default', desynchronized: false }); if (!gl) return null; gl.clearColor(.87, .85, .8, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  const link = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); } gl.linkProgram(p); return p; };
  const things = link(VS, FS), wall = link(WALL_VS, WALL_FS), at = {}, wallAt = {}, CAP = 22000; let ok = null, rows = 1;
  const look = () => { // after the first frame, so the compile doesn't hold up the page
    for (const p of [things, wall]) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p) || 'the shader did not link');
    for (const n of ['view', 'mixing', 'light', 'atlas', 'close', 'grid', 'shade']) at[n] = gl.getUniformLocation(things, n); for (const n of ['paint', 'view', 'behind', 'heap']) wallAt[n] = gl.getUniformLocation(wall, n); ok = true;
  };
  const buffer = (data, use) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, use); return b; };
  const quad = buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW), places = [0, 1].map(() => buffer(CAP * 12, gl.STREAM_DRAW)), what = buffer(CAP * 16, gl.DYNAMIC_DRAW), tint = buffer(CAP * 3, gl.DYNAMIC_DRAW);
  const vaos = [0, 1].map(flip => { // the two steps take turns at being the old one
    const v = gl.createVertexArray(); gl.bindVertexArray(v); const a = (i, b, n, type, norm, d) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, norm, 0, 0); gl.vertexAttribDivisor(i, d); };
    a(0, quad, 2, gl.FLOAT, false, 0); a(1, places[flip], 3, gl.FLOAT, false, 1); a(2, places[1 - flip], 3, gl.FLOAT, false, 1); a(3, what, 4, gl.FLOAT, false, 1); a(4, tint, 3, gl.UNSIGNED_BYTE, true, 1); return v;
  });
  const bare = gl.createVertexArray(); gl.bindVertexArray(bare); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  const texture = (unit, w, h, levels) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, levels, gl.RGBA8, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  texture(1, 2048, 2048, 3); let flip = 0;
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, 512, 1); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  // Every photograph from close by comes with a border and two smaller copies of itself
  const desk = [256, 128, 64].map(s => { const c = document.createElement('canvas'); c.width = c.height = s; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; return x; });
  return {
    gl, atlas(image) { rows = image.height / 64; texture(0, image.width, image.height, 6); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D); },
    close(slot, image) {
      gl.activeTexture(gl.TEXTURE1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      desk.forEach((x, l) => { const s = 256 >> l; x.clearRect(0, 0, s, s); x.drawImage(image, s / 16, s / 16, s * .875, s * .875); gl.texSubImage2D(gl.TEXTURE_2D, l, slot % 8 * s, (slot >> 3) * s, gl.RGBA, gl.UNSIGNED_BYTE, x.canvas); });
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    },
    // Where everything is after the latest step. What wasn't there in the step before appears where it is now.
    places(now, before, n) { flip = 1 - flip; gl.bindBuffer(gl.ARRAY_BUFFER, places[1 - flip]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, now, 0, n * 3); if (before < n) { gl.bindBuffer(gl.ARRAY_BUFFER, places[flip]); gl.bufferSubData(gl.ARRAY_BUFFER, before * 12, now, before * 3, (n - before) * 3); } },
    what(data, from, to) { gl.bindBuffer(gl.ARRAY_BUFFER, what); gl.bufferSubData(gl.ARRAY_BUFFER, from * 16, data, from * 4, (to - from) * 4); },
    tint(data, from, to) { gl.bindBuffer(gl.ARRAY_BUFFER, tint); gl.bufferSubData(gl.ARRAY_BUFFER, from * 3, data, from * 3, (to - from) * 3); },
    heap(top) { gl.activeTexture(gl.TEXTURE2); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 1, gl.RED, gl.FLOAT, top); },
    draw(n, cam, between, paint, bright = 0) { // bright: how light the picture is, because a light one can't have gaps as dark as a dark one

      if (!ok) look(); const { width: w, height: h } = canvas, px = w / cam.w, far = 1 - Math.min(1, Math.max(0, (px / (devicePixelRatio || 1) - 16) / 50)), view = [cam.x, cam.y, cam.w / 2, cam.w / 2 * h / w]; gl.viewport(0, 0, w, h); gl.disable(gl.BLEND);
      gl.useProgram(wall); gl.bindVertexArray(bare); gl.uniform3fv(wallAt.paint, paint); gl.uniform4fv(wallAt.view, view); gl.uniform1f(wallAt.behind, far * (1 - .9 * bright)); gl.uniform1i(wallAt.heap, 2); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); if (!n) return;
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(things); gl.bindVertexArray(vaos[flip]); 
      gl.uniform4fv(at.view, view); gl.uniform3f(at.mixing, between, .12 + .7 * far, px); gl.uniform2f(at.light, .16, -.24); gl.uniform1i(at.atlas, 0); gl.uniform1i(at.close, 1); gl.uniform2f(at.grid, 64, rows); gl.uniform1f(at.shade, .92 - .6 * bright); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    },
  };
}
