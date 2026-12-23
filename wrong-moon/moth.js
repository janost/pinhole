// Draws moths. One instanced mesh holds the four wings and the body; the vertex shader opens, folds and flaps them.
// Each frame they are drawn twice. The first pass multiplies the light coming from behind, so overlapping wings need no sorting.
// The second lays the light that falls on them from the front over the top.
import { program } from './gl.js';
import { BODY_BOX } from './wings.js';

export const FLOATS = 16;   // per moth: x y z scale | heading roll pitch open | phase flap species blur | tint r g b, how much of it

const f = n => n.toFixed(4);

const VS = species => `
layout(location=0) in vec3 aV;
layout(location=1) in vec4 iPos;
layout(location=2) in vec4 iPose;
layout(location=3) in vec4 iFlap;
layout(location=4) in vec4 iTint;
uniform vec4 uBoxes[${species * 2}]; uniform float uSizes[${species}];
uniform float uAspect, uCam;
out vec3 vUV; out vec3 vN; flat out vec4 vTint; flat out vec2 vPart;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
void main() {
  int sp = int(iFlap.z + .5), part = int(aV.z + .5);
  float size = iPos.w * uSizes[sp], open = iPose.w;
  vec3 p, n = vec3(0, 0, 1);
  if (part < 4) {
    bool fore = part >= 2; float side = (part & 1) == 0 ? 1. : -1.;
    vec4 b = uBoxes[sp * 2 + (fore ? 0 : 1)];
    vec2 w = mix(b.xy, b.zw, aV.xy);
    float s = max(w.x, 0.);
    float a = fore ? mix(-1.12, .4, open) : mix(-1.1, -.02, open);
    if (!fore) w.x *= mix(.62, 1., open);
    w = rot(a) * w;
    w += fore ? vec2(.05, .135) : vec2(.042, .03);
    float beat = iFlap.y * (sin(iFlap.x - s * 1.1 - (fore ? 0. : .5)) + .12) + (1. - iFlap.y * .8) * mix(-.16, .05 + .05 * s, open);
    p = vec3(side * w.x * cos(beat), w.y, w.x * sin(beat) + (fore ? .012 : .0));
    n = vec3(-side * sin(beat), 0, cos(beat));
    vUV = vec3((aV.x + (fore ? 0. : 1.)) / 3., aV.y, sp);
  } else {
    vec2 w = mix(vec2(${f(BODY_BOX[0])}, ${f(BODY_BOX[1])}), vec2(${f(BODY_BOX[2])}, ${f(BODY_BOX[3])}), aV.xy);
    float twitch = smoothstep(.3, .64, w.y) * .05 * sin(iFlap.x * .37 + iFlap.z);
    p = vec3(w.x * (1. + twitch * sign(w.x) * 2.) + twitch * .5, w.y, .05 * smoothstep(.16, .0, abs(w.x)));
    n = normalize(vec3(clamp(w.x * 7., -1., 1.), 0, .6));
    vUV = vec3((aV.x + 2.) / 3., aV.y, sp);
  }
  // pitch, roll, heading
  p.yz = rot(iPose.z) * p.yz; n.yz = rot(iPose.z) * n.yz;
  p.xz = rot(iPose.y) * p.xz; n.xz = rot(iPose.y) * n.xz;
  p.xy = rot(iPose.x) * p.xy; n.xy = rot(iPose.x) * n.xy;
  p = p * size + iPos.xyz;
  float w = uCam - p.z;
  vN = n; vTint = iTint; vPart = vec2(part, iFlap.w);
  gl_Position = w < .06 || iPos.w <= 0. ? vec4(2, 2, 2, 1) : vec4(p.x * uCam / uAspect, p.y * uCam, 0, w);
}`;

const PIGMENT = `
in vec3 vUV; in vec3 vN; flat in vec4 vTint; flat in vec2 vPart; out vec4 o;
uniform sampler2DArray uAtlas;
vec4 pigment() {
  vec4 t = texture(uAtlas, vUV, vPart.y);                                   // the bias blurs moths close to the lens
  if (t.a < .004) discard;
  vec3 c = t.rgb / t.a;
  if (vPart.x < 3.5) c = mix(c, vTint.rgb * (.45 + .9 * sqrt(dot(c, vec3(.3, .55, .15)))), vTint.a);
  return vec4(c, t.a);
}`;

const FS_THROUGH = PIGMENT + `
void main() {
  vec4 c = pigment();
  vec3 T = vPart.x < 3.5 ? pow(c.rgb, vec3(.72)) * mix(.76, 1.02, vTint.a) : mix(c.rgb * .05, (c.rgb * .5 + vTint.rgb * .6) * .42, vTint.a);
  o = vec4(mix(vec3(1), T, c.a), 1);
}`;

const FS_FRONT = PIGMENT + `
uniform vec3 uAmbient, uKey, uKeyDir, uCarry;
void main() {
  vec4 c = pigment();
  vec3 n = normalize(vN); float d = dot(n, uKeyDir);
  vec3 L = uAmbient + uKey * (max(d, 0.) + (vPart.x < 3.5 ? .5 * max(-d, 0.) : .0));
  o = vec4((c.rgb * L + (vPart.x < 3.5 ? pow(c.rgb, vec3(1.1)) * uCarry * vTint.a * (.35 + .65 * abs(n.z)) : vec3(0))) * c.a, c.a);
}`;

// A strip of quads per part, hindwings first so that forewings and body cover them.
function mesh(gl, nx, ny) {
  const v = [], idx = [];
  for (let part = 0; part < 5; part++) {
    const mx = part === 4 ? Math.max(2, nx) : nx, base = v.length / 3;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= mx; i++) v.push(i / mx, j / ny, part);
    for (let j = 0; j < ny; j++) for (let i = 0; i < mx; i++) { const a = base + j * (mx + 1) + i; idx.push(a, a + 1, a + mx + 1, a + 1, a + mx + 2, a + mx + 1); }
  }
  const vb = gl.createBuffer(), ib = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  return { vb, ib, idx: new Uint16Array(idx) };
}

export function mothRenderer(gl, tex) {
  const through = program(gl, VS(tex.count), FS_THROUGH), front = program(gl, VS(tex.count), FS_FRONT);
  // Creates a buffer of moths. `fine` meshes bend smoothly and are meant for the few that are drawn large.
  const batch = (max, fine) => {
    const m = fine ? mesh(gl, 10, 6) : mesh(gl, 3, 1), vao = gl.createVertexArray(), buf = gl.createBuffer(), data = new Float32Array(max * FLOATS);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.idx, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i + 1); gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, FLOATS * 4, i * 16); gl.vertexAttribDivisor(i + 1, 1); }
    gl.bindVertexArray(null);
    return {
      data, count: 0,
      upload() { if (!this.count) return; gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, this.count * FLOATS); },
      draw() { if (!this.count) return; gl.bindVertexArray(vao); gl.drawElementsInstanced(gl.TRIANGLES, m.idx.length, gl.UNSIGNED_SHORT, 0, this.count); },
    };
  };
  const shared = view => ({ uBoxes: tex.boxes, uSizes: tex.sizes, uAtlas: 0, ...view });
  const bind = () => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex.atlas); };
  return {
    batch,
    through(batches, view) {
      bind(); through.use().set(shared(view));
      gl.enable(gl.BLEND); gl.blendFunc(gl.DST_COLOR, gl.ZERO);
      for (const b of batches) b.draw();
      gl.disable(gl.BLEND);
    },
    front(batches, view, light) {
      bind(); front.use().set({ ...shared(view), ...light });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      for (const b of batches) b.draw();
      gl.disable(gl.BLEND);
    },
  };
}
