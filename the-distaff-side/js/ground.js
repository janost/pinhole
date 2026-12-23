// The land itself, the pile that grows out of it, and the sea.
import { program, floats, texture, layout } from './gl.js';
import { MAP, COLS, ROWS, DW, DH, frame } from './world.js';
import { LIGHT } from './light.js';
import { SHADOW_FS } from './folk.js';
import { floor, clamp } from './maths.js';

const GRID = 24; // columns of land in one strip

const LAND_VS = `
layout(location=0) in vec2 aAt; uniform mat4 uVP; uniform float uFirst; ${MAP} out vec3 vP, vN; out vec2 vM; out float vOff;
void main(){
  ivec2 g = ivec2(int(aAt.x + uFirst), int(aAt.y)); vec4 l = texelFetch(uLand, g, 0); float x = mix(SPAN.x, SPAN.y, float(g.x) / ${COLS - 1}.), v = float(g.y) / ${ROWS - 1}.; vOff = ${frame.k}. * sinh(v * ${(frame.v0 + frame.v1).toFixed(5)} - ${frame.v0.toFixed(5)});
  vP = vec3(x, l.x, texelFetch(uWay, ivec2(g.x, 0), 0).x + vOff); vN = normalize(vec3(-l.y, 1, -l.z)); vM = vec2(x, vOff); gl_Position = uVP * vec4(vP, 1.);
}`;
const LAND_FS = `
in vec3 vP, vN; in vec2 vM; in float vOff; out vec4 o; ${LIGHT} ${MAP} uniform sampler2D uRoving, uFelt;
void main(){
  float dist = length(vP - uEye), far = smoothstep(6., 34., dist); vec2 q = vP.xz; float w = .5 * sin(q.x * .05) + .35 * sin(q.y * .07 + 1.); q = mat2(cos(w), sin(w), -sin(w), cos(w)) * q;
  // Combed strands, close and far; each one carries the colour from a little way off, so that colours meet in a blend of wool.
  vec4 a = texture(uRoving, q * vec2(.16, .3)), b = texture(uRoving, q.yx * vec2(.021, .034) + .3), f = texture(uFelt, vP.xz * .7);
  vec4 pile = pileAt(vM.x + (b.a - .5) * 2.2 + (a.a - .5) * .5, vOff + ((a.a - .5) * .9 + (b.a - .5) * 2.4) * (1. + abs(vOff) * .015));
  vec3 n = normalize(vN), bend = vec3(a.r - .5, 0, a.g - .5) * (1. - far) * .9 + vec3(b.r - .5, 0, b.g - .5) * 1.1 + vec3(f.r - .5, 0, f.g - .5) * .7 * (1. - far); vec3 m = normalize(n + bend);
  float body = mix(mix(f.b, a.b, .55), b.b * 1.1, far * .75); vec3 c = pile.rgb * (.5 + .85 * body);
  vec3 l = wool(c, m, vP, mix(.62, 1., body) , shadowAt(vP, n), .5); o = vec4(fold10(air(l, vP)), 1.);
}`;

// Tufts: two nets of ribbons that follow the camera, a fine one near it and a coarse one further off.
const PILE_VS = `
uniform mat4 uVP; uniform vec2 uPixel; uniform vec4 uNet; uniform float uSide, uTime, uTall; ${LIGHT} ${MAP} out vec4 vC;
void main(){
  int side = int(uSide), id = gl_InstanceID; vec2 cell = floor(uNet.xy / uNet.z) + vec2(id % side, id / side) - uSide * .5; float h1 = hash2(cell + 7.3), h2 = hash2(cell.yx + 91.7), h3 = hash2(cell * 1.7 + 3.1);
  vec2 at = (cell + vec2(h1, h2)) * uNet.z; float off = at.y - way(at.x), wide; vec4 pile = pileAt(at.x + (h3 - .5) * .5, off + (h1 - .5) * .6); vec2 m = onMap(at.x, off); vec3 p = vec3(at.x, landAt(m), at.y), root = p; float dist = length(p - uEye);
  float reach = uNet.z * uSide * .5, fade = smoothstep(reach, reach * .72, length(at - uNet.xy)) * smoothstep(uNet.w * .55, uNet.w, dist + .001), len = pile.a * uTall * (.45 + .9 * h3 * h3 + .5 * h1) * fade;
  int seg = gl_VertexID >> 1; float s = float(gl_VertexID & 1) * 2. - 1., t = float(seg) / 3., turn = h2 * 6.283, w = .8 + 2.6 * h1; vec3 g = vec3(cos(turn), 0, sin(turn)), up = vec3(0, 1, 0); vec4 lp = texelFetch(uLand, ivec2(clamp(m, 0., 1.) * vec2(${COLS - 1}, ${ROWS - 1})), 0); vec3 n = normalize(vec3(-lp.y, 1, -lp.z));
  float wet = uSea.y * smoothstep(0., .4, uSea.x - p.y), blow = sin(uTime * mix(1.6, .8, wet) + at.x * .7 + at.y * .4) * mix(.1, .3, wet) + .05 * sin(uTime * 3.7 + h1 * 40.);
  p += len * (up * (sin(t * w * .8) / (w * .8)) + g * (1. - cos(t * w)) / w * .9 + vec3(blow, 0, blow * .4) * t * t); p.y -= .004;
  vec4 e = uVP * vec4(p, 1.); vec3 along = up * cos(t * w * .8) + g * sin(t * w); vec4 d = uVP * vec4(p + along * .01, 1.); vec2 dir = normalize((d.xy / d.w - e.xy / e.w) / uPixel + 1e-6); float px = uNet.z * .055 / e.w * uVP[1][1] / uPixel.y * mix(1.2, .25, t); wide = max(px, .6);
  e.xy += vec2(-dir.y, dir.x) * uPixel * s * wide * e.w; gl_Position = len < .004 ? vec4(2, 2, 2, 1) : e;
  float sh = shadowAt(root + vec3(0, .03, 0), n); vec3 v = normalize(uEye - p), c = pile.rgb * (.55 + .75 * t) * (.8 + .4 * h2), l = wool(c, normalize(n + along * .5), p, mix(.45, 1., t), sh, .6); l += c * uSunCol * pow(max(0., dot(-v, uSun)), 3.) * .28 * sh * t;
  vC = vec4(fold10(air(l, p)), clamp(px / wide, .3, 1.));
}`;
const PASS_FS = 'in vec4 vC; out vec4 o; void main(){ o = vC; }';

// The sea is a sheet of blue roving with white locks where it meets the sand.
const SEA_VS = `
layout(location=0) in vec2 aAt; uniform mat4 uVP; uniform vec4 uNet; ${LIGHT} ${MAP} out vec3 vP; out vec2 vM; out float vDeep;
void main(){ vec2 q = aAt * abs(aAt) * uNet.z + uNet.xy; float off = q.y - way(q.x), h = landAt(onMap(q.x, off)); vDeep = uSea.x - h; float t = uSea.w; float w = .035 * sin(q.x * 1.3 + t * 1.1) + .03 * sin(q.y * 1.7 - t * .9 + q.x * .6) + .05 * sin(q.x * .5 - t * .7); vP = vec3(q.x, uSea.x + w * smoothstep(-.1, .8, vDeep), q.y); vM = vec2(q.x, off); gl_Position = uVP * vec4(vP, 1.); }`;
const SEA_FS = `
in vec3 vP; in vec2 vM; in float vDeep; out vec4 o; ${LIGHT} uniform sampler2D uRoving, uFelt;
void main(){
  if (vDeep < -.12) discard; float t = uSea.w, under = step(uEye.y, vP.y); vec3 v = normalize(uEye - vP); vec2 q = vP.xz;
  vec4 a = texture(uRoving, vec2(q.y * .1 + .012 * sin(q.x * 2. + t), q.x * .16 - t * .012)), b = texture(uRoving, vec2(q.y * .031 - t * .004, q.x * .05)), f = texture(uFelt, q * .55 + .02 * sin(t * .5 + q.yx));
  vec3 n = normalize(vec3((a.g - .5) * 1.3 + (b.g - .5) * .8, 1., (a.r - .5) * .7)); if (under > .5) n = -n;
  float lap = vDeep + .09 * sin(t * .8 + q.x * .25) + (f.b - .5) * .16 + (a.a - .5) * .12, foam = smoothstep(.2, .02, lap) + smoothstep(.1, 0., abs(lap - .42 - .1 * sin(t * .5))) * .7 + smoothstep(.1, 0., abs(lap - .95)) * .3; foam = clamp(foam, 0., 1.);
  vec3 c = mix(uSeaCol * 1.25, uSeaCol * .55 + vec3(0, .02, .05), smoothstep(.1, 2.6, vDeep + (a.a - .5) * 1.1)); c = mix(c, vec3(.35, .68, .66), .55 * smoothstep(.72, .95, a.a) * a.b); c = mix(c, vec3(.94, .93, .88), foam * (.5 + .6 * f.b)); c *= .6 + .7 * a.b;
  vec3 l = wool(c, n, vP + vec3(0, .02, 0), .9, 1., .6), h = normalize(v + uSun); l += uSunCol * pow(max(dot(n, h), 0.), 60.) * .35 * (1. - foam);
  float fres = pow(1. - abs(v.y), 3.), alpha = mix(smoothstep(-.1, .5, vDeep) * .55 + .35 * fres, 1., foam);
  if (under > .5) { l = uSeaCol * (1.3 + 1.6 * ripple(q * .8, t)) + uSunCol * .1 * a.b; alpha = .55; }
  o = vec4(fold10(air(l, vP)), alpha * smoothstep(-.12, -.02, vDeep));
}`;

export function ground(gl, map) {
  const landP = program(gl, LAND_VS, LAND_FS, 'land'), pileP = program(gl, PILE_VS, PASS_FS, 'pile'), seaP = program(gl, SEA_VS, SEA_FS, 'sea'), depthP = program(gl, LAND_VS, SHADOW_FS, 'land shadow'), empty = gl.createVertexArray();
  const uLand = floats(gl, COLS, ROWS, map.relief), uPile = texture(gl, DW, DH, { internal: gl.RGBA8, format: gl.RGBA, type: gl.UNSIGNED_BYTE, data: map.pile, filter: gl.LINEAR, wrap: gl.CLAMP_TO_EDGE });
  const uWay = texture(gl, COLS, 1, { internal: gl.RGBA16F, format: gl.RGBA, type: gl.FLOAT, data: map.way, filter: gl.LINEAR, wrap: gl.CLAMP_TO_EDGE });
  const at = [], tri = []; for (let v = 0; v < ROWS; v++) for (let u = 0; u <= GRID; u++) at.push(u, v);
  for (let v = 0; v < ROWS - 1; v++) for (let u = 0; u < GRID; u++) { const a = v * (GRID + 1) + u, b = a + 1, c = a + GRID + 1, d = c + 1; tri.push(a, c, b, b, c, d); }
  const landVao = layout(gl, [{ data: new Float32Array(at), attrs: [[0, 2, gl.FLOAT, false, 0, 0]] }], new Uint16Array(tri));
  const net = [], mesh = [], S = 72; for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) net.push(i / S * 2 - 1, j / S * 2 - 1);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i; mesh.push(a, a + S + 1, a + 1, a + 1, a + S + 1, a + S + 2); }
  const seaVao = layout(gl, [{ data: new Float32Array(net), attrs: [[0, 2, gl.FLOAT, false, 0, 0]] }], new Uint16Array(mesh));
  const maps = { uLand, uPile, uWay };
  const strips = (x0, x1, p) => {
    const col = (x) => (x - frame.left) / (frame.right - frame.left) * (COLS - 1); gl.bindVertexArray(landVao);
    for (let s = floor(clamp(col(x0), 0, COLS - 1) / GRID); s * GRID < clamp(col(x1), 0, COLS - 1); s++) { p.set({ uFirst: Math.min(s * GRID, COLS - 1 - GRID) }); gl.drawElements(gl.TRIANGLES, tri.length, gl.UNSIGNED_SHORT, 0); }
  };
  return {
    maps,
    draw(env, tex, x0, x1) { landP.use().set(env).set(maps).set({ uRoving: tex.roving, uFelt: tex.felt }); strips(x0, x1, landP); },
    pile(env, x, z, size, share) {
      pileP.use().set(env).set(maps); gl.bindVertexArray(empty);
      for (const [cell, n, near, tall] of [[0.05, 150, 0, 0.17], [0.15, 150, 3.2, 0.24]]) { const side = floor(n * Math.sqrt(share)), c = cell * size * n / side; pileP.set({ uNet: [x, z, c, near * size], uSide: side, uTall: tall * (0.35 + 0.65 * size) }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 8, side * side); }
    },
    sea(env, tex, x, z, reach) { seaP.use().set(env).set(maps).set({ uNet: [x, z, reach, 0], uRoving: tex.roving, uFelt: tex.felt }); gl.bindVertexArray(seaVao); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.drawElements(gl.TRIANGLES, mesh.length, gl.UNSIGNED_SHORT, 0); gl.depthMask(true); gl.disable(gl.BLEND); },
    depth: depthP,
  };
}
