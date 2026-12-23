// One song thrush. Facing +x, up +y, near side +z. It is the same on both sides, so a mirrored bird is a turned one.
// Every vertex carries a folded and a spread pose; the shader does the rest.
import { program } from './gl.js';
import { COMMON, ENGRAVE } from './shaders.js';

const PART = { body: 0, head: 1, upper: 2, lower: 3, feather: 4, tail: 5, leg: 6 };
export const STRIDE = 20; // floats per bird instance

const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const dir = d => { const a = d * Math.PI / 180; return [Math.cos(a), Math.sin(a), 0]; };

// k scales the number of segments: 1 up close, less for a bird a few pixels wide.
function build(k = 1) {
  const K = n => Math.max(2, Math.round(n * k));
  const v = [], ix = [];
  let n = 0;
  // part, s, t, layer | folded root, length | spread root, half width | folded dir, side | spread dir, kind
  const vert = (part, s, t, lay, rf, L, rs, w, df, side, ds, kind) => { v.push(part, s, t, lay, ...rf, L, ...rs, w, ...df, side, ...ds, kind); return n++; };

  const surface = (part, nu, nv, f, lay = 0, hull = 0) => {
    const base = n;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const { p, m } = f(i / nu, j / nv * Math.PI * 2);
      vert(part, i / nu, j / nv, lay, p, 0, p, hull, m, 0, m, hull);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const k = base + i * (nv + 1) + j;
      ix.push(k, k + 1, k + nv + 1, k + 1, k + nv + 2, k + nv + 1);
    }
  };
  const quad = (seg, part, lay, rf, L, rs, w, df, side, ds, kind) => {
    const base = n;
    for (let i = 0; i <= seg; i++) for (const t of [-1, 1]) vert(part, i / seg, t, lay, rf, L, rs, w, df, side, ds, kind);
    for (let i = 0; i < seg; i++) { const k = base + i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  };

  // Body: an egg swept along a bent spine.
  const B = [[-.5, .03], [-.2, -.1], [.2, -.1], [.41, .25]];
  const bx = (s, k) => { const m = 1 - s; return m * m * m * B[0][k] + 3 * m * m * s * B[1][k] + 3 * m * s * s * B[2][k] + s * s * s * B[3][k]; };
  const body = grow => (u, a) => {
    const e = .01, c = [bx(u, 0), bx(u, 1)], T = norm([bx(Math.min(u + e, 1), 0) - bx(Math.max(u - e, 0), 0), bx(Math.min(u + e, 1), 1) - bx(Math.max(u - e, 0), 1)]);
    const r = .245 * Math.pow(Math.sin(Math.PI * (.06 + .74 * u)), .85) * (1 - .34 * Math.max(0, (u - .8) / .2) ** 1.5) + grow, N = [-T[1], T[0]];
    const y = Math.cos(a), z = Math.sin(a), ry = r * (y < 0 ? 1.06 : .94);
    return { p: [c[0] + N[0] * ry * y, c[1] + N[1] * ry * y, r * .86 * z], m: norm([N[0] * y, N[1] * y, z]) };
  };
  const ball = grow => (u, a) => {
    const c = -Math.cos(u * Math.PI), s = Math.sin(u * Math.PI), y = Math.cos(a) * s, z = Math.sin(a) * s;
    return { p: [.435 + c * (.165 + grow), .285 + y * (.142 + grow) + .012 * c, z * (.13 + grow)], m: [c, y, z] };
  };
  surface(PART.body, K(14), K(16), body(0));
  surface(PART.head, K(10), K(16), ball(0), 1);
  surface(PART.body, K(14), K(16), body(.011), 0, 1);
  surface(PART.head, K(10), K(16), ball(.011), 0, 1);
  for (const [part, sgn] of [[PART.upper, 1], [PART.lower, -1]]) for (const hull of [0, 1]) {
    surface(part, K(5), K(8), (u, a) => {
      const r = (.036 + hull * .009) * Math.pow(1 - u, .7), y = Math.max(0, Math.cos(a) * sgn) * sgn;
      const L = (sgn > 0 ? .155 : .14) + hull * .012;
      return { p: [.57 + u * L, .272 + y * r * (sgn > 0 ? 1.05 : .8) - (sgn > 0 ? u * u * .018 : -u * .004), Math.sin(a) * r * .8], m: norm([.2, Math.cos(a), Math.sin(a)]) };
    }, 2, hull);
  }

  for (const side of [1, -1]) {
    const f = (lay, rf, a, L, w, rs, ds, kind, seg = 4) => quad(K(seg), PART.feather, lay, [rf[0], rf[1], .2], L, rs, w, norm([...dir(a).slice(0, 2), -.16]), side, norm(ds), kind);
    const fan = d => { const a = d * Math.PI / 180; return [-Math.sin(a), 0, Math.cos(a)]; };
    for (let i = 0; i < 8; i++) f(2 + i, [-.02 + i * .012, -.075 + i * .012], 179 + i * .6, .6 - i * .036, .034, [.1 - i * .004, 0, .5 - i * .018], fan(6 + i * 10.5), 0, 5);
    for (let i = 0; i < 8; i++) f(12 + i, [.08 + i * .006, -.07 + i * .019], 183 + i * .4, .37 - i * .016, .037, [.09, .002, .38 - i * .045], fan(82 + i * 1.5), 1);
    for (let i = 0; i < 8; i++) f(22 + i, [.17 + i * .003, -.075 + i * .024], 187 - i * .5, .2 - i * .004, .03, [.1, .006, .5 - i * .055], fan(76 + i * 2), 2, 3);
    for (let i = 0; i < 7; i++) f(32 + i, [.225 - i * .004, -.06 + i * .026], 190 - i, .125, .027, [.115, .01, .48 - i * .06], fan(80 + i * 2), 3, 3);
    for (let i = 0; i < 6; i++) f(41 + i, [.255 - i * .008, -.035 + i * .026], 194 - i * 2, .085, .024, [.13, .014, .44 - i * .065], fan(84), 4, 2);
    for (let i = 0; i < 5; i++) f(48 + i, [.262 - i * .012, -.005 + i * .025], 196 - i * 3, .06, .021, [.145, .017, .38 - i * .07], fan(86), 4, 2);
  }
  for (let i = 0; i < 7; i++) {
    const u = i / 6 * 2 - 1, a = u * 26 * Math.PI / 180, lay = 1.4 - Math.abs(u) * 1.2;
    quad(K(4), PART.tail, lay, [-.44, .03 + u * .022, .012 - Math.abs(u) * .008], .47 - .03 * Math.abs(u), [-.44, .03, u * .03], .03, dir(182 + u * 6.5), 1, [-Math.cos(a), 0, Math.sin(a)], i);
  }
  for (const side of [1, -1]) {
    const z = .07 * side, x = side > 0 ? 0 : .07, hip = [.0 + x, -.27, z], foot = [.055 + x, -.44, z];
    const leg = (a, b, w) => { const d = norm(b.map((q, i) => q - a[i])), L = Math.hypot(...b.map((q, i) => q - a[i])); quad(K(2), PART.leg, -1, a, L, a, w, d, side, d, 0); };
    leg(hip, foot, .011);
    for (const [dx, dy] of [[.1, -.012], [.075, -.035], [-.055, -.02]]) leg(foot, [foot[0] + dx, foot[1] + dy, z], .009);
  }
  return { v: new Float32Array(v), ix: new Uint16Array(ix) };
}

const VS = COMMON + `
layout(location = 0) in vec4 a0;
layout(location = 1) in vec4 a1;
layout(location = 2) in vec4 a2;
layout(location = 3) in vec4 a3;
layout(location = 4) in vec4 a4;
layout(location = 5) in vec4 i0;   // position, scale
layout(location = 6) in vec4 i1;   // rotation
layout(location = 7) in vec4 i2;   // flat, wing spread, flap, tail spread
layout(location = 8) in vec4 i3;   // head yaw, head pitch, beak, blink
layout(location = 9) in vec4 i4;   // colourway, puff, strawberry, printed
uniform mat4 uVP;
uniform vec3 uEye;
uniform float uSilhouette;
out vec3 vL, vN; out vec2 vST;
flat out vec4 vP;                  // part, kind, hull, blink
flat out vec4 vI;
out float vW;
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  int part = int(a0.x + .5);
  float s = a0.y, t = a0.z, lay = a0.w, flatness = i2.x, spread = i2.y, side = a3.w, hull = 0.;
  vec3 p, n;
  vW = a2.w;
  vL = a1.xyz;
  if (part == 4) {
    vec3 r = mix(a1.xyz, a2.xyz, spread), d = normalize(mix(a3.xyz, a4.xyz, spread) + vec3(0, 0, .25 * spread * (1. - spread)));
    vec3 up = normalize(mix(vec3(0, 0, 1), vec3(0, 1, 0), spread));
    vec3 w = normalize(cross(up, d));
    float L = a1.w;
    p = r + d * s * L + w * t * a2.w * mix(1., 1.75, spread);
    p += up * (lay * .0006 + spread * (-.05 * s * s - .012 * t));
    // The flap: the whole wing turns at the shoulder and the hand follows late.
    float out_ = max(p.z - .12, 0.), ang = spread * (i2.z * (1. + .7 * out_));
    float cy = cos(ang), sy = sin(ang);
    vec3 q = p - vec3(0, 0, .1);
    p = mix(p, vec3(q.x - abs(i2.z) * out_ * .12 * spread, q.y * cy + q.z * sy, q.z * cy - q.y * sy + .1), step(.001, spread));
    n = up; n = vec3(n.x, n.y * cy + n.z * sy, n.z * cy - n.y * sy);
    p.y += spread * .07;
    p.z *= side; n.z *= side;
  } else if (part == 5) {
    vec3 r = mix(a1.xyz, a2.xyz, i2.w), d = normalize(mix(a3.xyz, a4.xyz, i2.w));
    vec3 up = normalize(mix(vec3(0, 0, 1), vec3(0, 1, 0), i2.w));
    p = r + d * s * a1.w + normalize(cross(up, d)) * t * a2.w * mix(1., 1.3, i2.w);
    n = up;
  } else if (part == 6) {
    vec3 d = a3.xyz, r = a1.xyz;
    p = r + d * s * a1.w + vec3(-d.y, d.x, 0) * t * a2.w;
    vec2 hip = vec2(.03, -.24), q = p.xy - hip; float g = -spread * 1.9, c = cos(g), sn = sin(g);
    p.xy = hip + mat2(c, sn, -sn, c) * q * mix(1., .55, spread);
    n = vec3(0, 0, 1);
  } else {
    p = a1.xyz; n = a3.xyz; hull = a4.w;
    float puff = i4.y * (part == 0 ? exp(-pow((s - .72) * 4., 2.)) : 0.);
    p += n * puff * .05;
    if (part == 0) { p.yz = mix(p.yz, vec2(p.y * .86 + .01, p.z * .84), spread); p.x -= .04 * spread; }
    if (part >= 1) {
      if (part == 2) p.y += (p.x - .57) * i3.z * .35;
      if (part == 3) p.y -= (p.x - .57) * i3.z * .75;
      vec3 c = vec3(.40, .25, 0); p -= c;
      float cp = cos(i3.y), sp = sin(i3.y), cw = cos(i3.x), sw = sin(i3.x);
      p.xy = mat2(cp, sp, -sp, cp) * p.xy; n.xy = mat2(cp, sp, -sp, cp) * n.xy;
      p = vec3(p.x * cw - p.z * sw, p.y, p.z * cw + p.x * sw); n = vec3(n.x * cw - n.z * sw, n.y, n.z * cw + n.x * sw);
      p += c;
    }
  }
  // Pressed flat into the paper.
  float zside = part == 4 ? side : sign(p.z + 1e-4);
  p.z = mix(p.z, p.z * .035 + (part == 4 ? zside * lay * .0009 : part == 5 ? lay * .0002 : part == 6 ? 0. : zside * lay * .004), flatness);
  vec3 w = turn(i1, p * i0.w) + i0.xyz;
  if (hull > .5) {
    vec3 back = mix(normalize(w - uEye), vec3(0, 0, -1), flatness);
    w += back * i0.w * mix(.3, .012, flatness);
    w -= turn(i1, a3.xyz) * i0.w * .011 * smoothstep(5., 11., distance(w, uEye)) * (1. - flatness);
  }
  gl_Position = uVP * vec4(w, 1);
  vN = turn(i1, n); vST = vec2(s, t);
  vP = vec4(a0.x, a4.w, hull, i3.w); vI = i4;
}`;

const FS = COMMON + ENGRAVE.replace('uniform int uWay;', 'int uWay;') + `
in vec3 vL, vN; in vec2 vST; in float vW;
flat in vec4 vP; flat in vec4 vI;
uniform vec3 uLight;
uniform float uSilhouette;
out vec4 o;
void main() {
  uWay = int(vI.x + .5);
  int part = int(vP.x + .5);
  float s = vST.x, t = vST.y;
  vec3 c, n = normalize(vN);
  float lit = abs(dot(n, normalize(uLight))) - normalize(uLight).z;
  if (part >= 4) {
    // Rounded feather end.
    float m = part == 6 ? 1. : sqrt(clamp(1. - pow(max(0., (s - .72) / .28), 2.), 0., 1.)) * mix(.75, 1., smoothstep(0., .3, s));
    float tt = t / max(m, 1e-3), at = abs(tt), cov = clamp((1. - at) / (fwidth(tt) + 1e-6) + .5, 0., 1.);
    if (cov < .35) discard;
    float edge = (1. - at) * vW * m, px = (fwidth(t) * vW) + 1e-6;
    int kind = int(vP.y + .5);
    float close = 1. - smoothstep(.12, .45, px / vW);   // key lines go when a feather is only a few pixels wide
    if (part == 6) { c = mix(vec3(.93, .60, .46), vec3(.76, .32, .25), smoothstep(-.2, .6, t)); c = mix(c, vec3(.24, .13, .1), smoothstep(.6, .9, abs(t))); }
    else {
      int set = part == 5 ? 13 : 12;
      float barb = s * (kind == 0 || part == 5 ? 22. : 11.) + at * 2.2;
      float d = .42 + .3 * (1. - s) + (tt < 0. ? .16 : -.12) - lit * 1.2;
      c = engrave(set, barb, d);
      if (part == 4 && kind >= 2) c = mix(c, ink(9, 2), smoothstep(.62, .7, s + at * .12) * step(float(kind), 3.5) * .9);
      if (part == 4 && kind == 4) c = engrave(10, barb, d);
      c = mix(c, ink(set, 3), (1. - smoothstep(0., px, at * vW - .0022 * (1. - s * .6))) * mix(.4, 1., close));
      c = mix(c, ink(set, 3), (1. - smoothstep(.0045, .0045 + px, edge)) * step(tt, 0.) * smoothstep(.1, .3, s));
      c = mix(c, ink(15, 0), (1. - smoothstep(px * .3, px * 1.2, edge)) * .8 * close);
    }
  } else if (vP.z > .5) {
    c = ink(15, 0);
  } else if (part == 0) {
    float a = abs(fract(t + .5) - .5) * 2.;                 // 0 along the back, 1 along the breast
    float k = a + .035 * sin(s * 40.) + .02 * sin(s * 93.);
    float d = .5 - lit * 1.1 + (a - .75) * .5;
    vec3 breast = engrave(11, a * 14. + s * 5., d - .12);
    vec3 back = engrave(10, s * 20. + a * 6., .5 - lit * 1.1);
    // Speckles, in offset rows, each a small arrowhead.
    vec2 g = vec2(s * 15., (a - .3) * 12.); g.y += .5 * mod(floor(g.x), 2.);
    vec2 id = floor(g), f = fract(g) - .5;
    f.x += .22 * abs(f.y) * 2.;
    float r = .27 * smoothstep(.2, .55, s) * (1. - .45 * smoothstep(.8, 1., a)) * (.8 + .4 * hash(id));
    float spot = 1. - smoothstep(r - .08, r + .08, length(f * vec2(1., 1.25)));
    breast = mix(breast, ink(11, 3), spot * step(.02, r));
    c = mix(back, breast, stepaa(.47 - .1 * smoothstep(.7, 1., s) + .22 * smoothstep(.35, .05, s), k));
  } else if (part == 1) {
    vec3 q = (vL - vec3(.435, .285, 0)) / vec3(.165, .142, .13);
    float az = abs(q.z);
    float d = .5 - lit * 1.1;
    vec3 crown = engrave(10, q.y * 5. - q.x * 1.5, d), cheek = engrave(11, q.x * 6. + q.y * 5., d - .05);
    vec2 g = vec2(q.x * 5. + q.y * 2., (q.y - q.x * .4) * 7.); g.y += .5 * mod(floor(g.x), 2.);
    float spot = 1. - smoothstep(.16, .3, length((fract(g) - .5) * vec2(.8, 1.3)));
    cheek = mix(cheek, ink(11, 3), spot * smoothstep(.45, -.2, q.x) * .9);
    c = mix(crown, cheek, stepaa(0., -(q.y - .02 + .35 * q.x * .4 - .03 * sin(q.x * 40.))));
    // Moustache line, eyebrow, eye.
    c = mix(c, ink(11, 3), (1. - smoothstep(.02, .06, abs(q.y + .5 - .25 * q.x))) * smoothstep(-.1, .2, q.x) * step(q.x, .8) * .8);
    vec2 e = vec2(q.x - .42, q.y - .2) * vec2(1.16, 1.);
    float r = length(e), px = fwidth(r) + 1e-5, vis = step(.2, az);
    c = mix(c, ink(11, 2), (1. - smoothstep(.31, .31 + px, r)) * vis);
    float eye = (1. - smoothstep(.245, .245 + px, r)) * vis;
    vec3 iris = mix(vec3(.055, .035, .03), vec3(.36, .2, .1), smoothstep(.15, .24, r));
    iris = mix(iris, vec3(1., .98, .9), 1. - smoothstep(.055, .055 + px, length(e - vec2(.06, .09))));
    float lid = mix(.3, -.3, vP.w);
    iris = mix(iris, ink(10, 2), stepaa(lid, e.y));
    iris = mix(iris, ink(15, 0), 1. - smoothstep(.02, .02 + px, abs(e.y - lid)));
    c = mix(c, iris, eye);
  } else {
    c = mix(ink(9, 1), ink(12, 0), smoothstep(.1, .55, s) * .85);
    c = mix(c, ink(9, 2), (1. - s) * smoothstep(.0, .5, n.y) * .6);
  }
    o = uSilhouette > .5 ? vec4(1) : vec4(mix(ink(14, 1) * (1. + lit * .3), c, vI.w), 1);
}`;

export function createBirds(gl, palTex, max) {
  const { p, u } = program(gl, VS, FS), data = new Float32Array(max * STRIDE);
  const inst = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, inst);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  const mesh = k => {
    const g = build(k), vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, g.v, gl.STATIC_DRAW);
    for (let i = 0; i < 5; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 80, i * 16); }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.ix, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    for (let i = 0; i < 5; i++) {
      gl.enableVertexAttribArray(5 + i); gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, STRIDE * 4, i * 16); gl.vertexAttribDivisor(5 + i, 1);
    }
    gl.bindVertexArray(null);
    return { vao, n: g.ix.length };
  };
  const near = mesh(1), far = mesh(.5);
  return {
    data,
    draw(s, count, { silhouette = 0, distant = false } = {}) {
      if (!count) return;
      const m = distant ? far : near;
      gl.useProgram(p);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, palTex);
      gl.uniform1i(u.uPal, 1);
      gl.uniformMatrix4fv(u.uVP, false, s.vp);
      gl.uniform3fv(u.uEye, s.eye);
      gl.uniform3fv(u.uLight, s.light);
      gl.uniform1f(u.uSilhouette, silhouette);
      gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * STRIDE);
      gl.bindVertexArray(m.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, count);
      gl.bindVertexArray(null);
    },
  };
}

// Quaternion for: roll about the view axis, then turn about up. Bird frame to world.
export const quat = (yaw, pitch, roll) => {
  // Rotate about x (roll), z (pitch), then y (yaw).
  const [sy, cy, sp, cp, sr, cr] = [Math.sin(yaw / 2), Math.cos(yaw / 2), Math.sin(pitch / 2), Math.cos(pitch / 2), Math.sin(roll / 2), Math.cos(roll / 2)];
  const m = (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  return m([0, sy, 0, cy], m([0, 0, sp, cp], [sr, 0, 0, cr]));
};
