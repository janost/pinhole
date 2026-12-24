// The pins. Every texel of `state` is one pin: how far it sticks out, how warm it is, how firmly it stays put, how fast it just moved.
// Lengths are in pin spacings. Rows are staggered, so row j sits half a pin to the right when j is odd.
import { gl, program, ready, texture, target, drop, pass, fill } from './gl.js';
import * as people from './people.js';

export const TOUCHES = 12;
const COMMON = `
uniform float ROW;   // the distance between rows, close to the square root of 3/4, rounded so that rows fall on whole pixels
vec2 place(ivec2 c) { return vec2(float(c.x) + .25 + .5 * float(c.y & 1), (float(c.y) + .5) * ROW); }
float hash(ivec2 c) { uvec2 v = uvec2(c) * uvec2(1597334677u, 3812015801u); return float((v.x ^ v.y) * 1597334677u >> 8) / 16777216.; }
`;

const MOVE = COMMON + `
uniform sampler2D state, body; uniform vec2 size; uniform float dt, fresh, quick, linger; uniform vec3 pen; uniform vec4 ring[4]; uniform sampler2D stamp; uniform float stampHigh; uniform vec4 touch[${TOUCHES}]; uniform vec2 how[${TOUCHES}]; uniform int touches;
out vec4 o;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), n = textureSize(state, 0), m = textureSize(body, 0); vec2 p = place(c), k = vec2(m) / size; float r = hash(c), r2 = hash(c + 977);
  float d = -99.; for (int i = 0; i < 5; i++) d = max(d, texelFetch(body, clamp(ivec2((p + .3 * vec2(ivec2[](ivec2(0), ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1))[i])) * k), ivec2(0), m - 1), 0).x);
  if (d > 30.) d = 30. + 18. * (1. - exp((30. - d) / 18.));   // pins are only so long
  vec4 s = texelFetch(state, c, 0); float want = max(d, 0.), h = s.x, warm = d > 0. ? 1. : 0., mine = 0., mark = 0., stick = s.z;
  float word = stampHigh * smoothstep(.25, .75, texture(stamp, p / size).x); if (word > .2) d = max(d, word);
  if (d > 0.) stick = mix(stick, length(p - pen.xy) < pen.z ? 1. : 0., 1. - exp(-dt * 9.));
  // a finger from this side
  for (int i = 0; i < touches; i++) { vec4 t = touch[i]; float l = length(p - t.xy); if (l > t.z * 1.6) continue;
    float level = max(texture(body, t.xy / size).x, 0.), give = level > 1. ? min(t.w * .3, 1.7) : t.w, z = level - give * (1. - pow(l / t.z, 2.4));   // skin gives way less than pins do
    if (z < max(want, h)) { want = min(want, z); mine = max(mine, how[i].x); if (z < 0.) { stick = max(stick, how[i].y); mark = max(mark, how[i].y * smoothstep(0., -2., z)); } } }
  float was = h, wave = 0.; for (int i = 0; i < 4; i++) { float l = length(p - ring[i].xy) - ring[i].z; wave = max(wave, ring[i].w * exp(-l * l * .05) * (.55 + .45 * r)); } want = max(want, wave);
  if (mine > 0. && h > want) h = mix(want, h, exp(-dt * 40.));
  else if (want > wave) h = mix(want, h, exp(-dt * (h < want ? 26. + 14. * r : 9. + 5. * r)));
  else if (h < want) h = want;
  else { float tau = wave > .05 && h < 9. ? .12 : mix(h < 0. ? 2.2 : linger * (1. + .5 * r * r), 9. + 4. * r, stick); h = want + (h - want) * exp(-dt / tau); h -= sign(h - want) * min(abs(h - want), dt * .35); }
  if (fresh > 0.) h = want;
  // warmth spreads from pin to pin
  float w = 0.; int q = c.y & 1; for (int i = 0; i < 6; i++) { ivec2 e = ivec2[](ivec2(1, 0), ivec2(-1, 0), ivec2(q, 1), ivec2(q - 1, 1), ivec2(q, -1), ivec2(q - 1, -1))[i]; w += texelFetch(state, clamp(c + e, ivec2(0), n - 1), 0).y; }
  float heat = mix(w / 6., s.y, exp(-dt * mix(3., .5, stick))), goal = d > 0. ? .33 + .65 * (1. - exp(-d / 27.)) : 0.;
  if (mine > 0.) goal = max(goal, .5);
  heat = goal > heat ? mix(goal, heat, exp(-dt * (stick > .3 ? 5. : quick) / (1.5 + r2))) : mix(goal, heat, exp(-dt / (goal > 0. ? 3. : 3.4 + 1.2 * r2 + 9. * stick)));
  if (length(p - pen.xy) < pen.z && d > 0.) heat = max(heat, .62); if (mark > 0.) heat = max(heat, .5 * mark);   // lines stay warm
  if (fresh > 0.) heat = goal * (.9 + .04 * r2);
  if (d <= 0. && mine == 0.) stick *= exp(-dt / 30.);
  o = vec4(h, heat, stick, mix((h - was) / max(dt, .001), s.w, exp(-dt * 8.)));
}`;

// What light reaches each pin: two lamps with soft shadows, and how open the sky is.
const LIGHT = COMMON + `
uniform sampler2D state; uniform vec3 lamp[2]; out vec4 o;
float H(vec2 p) { float j = floor(p.y / ROW); ivec2 c = ivec2(floor(p.x + .25 - .5 * mod(j, 2.)), j); return texelFetch(state, clamp(c, ivec2(0), textureSize(state, 0) - 1), 0).x; }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy); vec2 p = place(c); float h = texelFetch(state, c, 0).x + .4, r = hash(c + 31), s[2];
  for (int k = 0; k < 2; k++) { float top = -9., l = .9 + .4 * r; for (int i = 0; i < 15; i++) { top = max(top, (H(p + lamp[k].xy * l) - h) / l); l = l * 1.18 + .45; } s[k] = 1. - smoothstep(lamp[k].z * .45, lamp[k].z * 1.7, top); }
  float open = 0.; for (int i = 0; i < 10; i++) { float a = (float(i) + r) * .6283185, t = 0.; vec2 e = vec2(cos(a), sin(a)); for (int j = 0; j < 4; j++) { float l = float[](1.2, 2.8, 6., 12.)[j]; t = max(t, (H(p + e * l) - h) / l); } open += 1. / sqrt(1. + t * t * 1.6); }
  vec2 g = vec2(0); float w = 0.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 e = vec2(x, y); float a = exp(-dot(e, e) * .22); g += e * a * clamp(H(p + e) - h + .4, -7., 7.); w += dot(e, e) * a * .5; }
  // both lamps share one number, 45 steps each: phones can only draw into half floats, and those count to 2048 without a gap
  o = vec4(min(floor(s[0] * 44. + r), 44.) + 45. * min(floor(s[1] * 44. + hash(c + 5)), 44.), open / 10., g / w);
}`;

// The highest pin near each block of pins, so that the eye's rays can start just above it.
const TOPS = `uniform sampler2D from; uniform int step_; out vec4 o;
void main() { ivec2 c = ivec2(gl_FragCoord.xy), n = textureSize(from, 0) - 1; float t = -99.;
  if (step_ == 0) { for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) t = max(t, texelFetch(from, min(c * 8 + ivec2(x, y), n), 0).x); }
  else for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) t = max(t, texelFetch(from, clamp(c + ivec2(x, y), ivec2(0), n), 0).x);
  o = vec4(t, 0, 0, 1); }`;

const LOOK = COMMON + `
uniform sampler2D state, light, tops; uniform vec2 size, view; uniform vec3 eye, lamp[2], tint[2]; uniform float px; uniform vec4 beat[3]; out vec4 o;
vec3 temper(float t) {   // the colours polished steel takes on as it is heated: straw, bronze, purple, blue
  const vec3 k[8] = vec3[](vec3(.55, .58, .63), vec3(.95, .74, .34), vec3(.98, .44, .09), vec3(.80, .11, .13), vec3(.46, .07, .50), vec3(.07, .17, .85), vec3(.10, .52, .95), vec3(.42, .86, .86));
  float x = clamp(t, 0., 1.) * 7.; int i = int(min(x, 6.)); return mix(k[i], k[i + 1], smoothstep(0., 1., x - float(i)));
}
float pulse(vec2 p, float warm) { float a = 0.; for (int i = 0; i < 3; i++) { float l = length(p - beat[i].xy) - beat[i].z; a += beat[i].w * exp(-l * l * .006); } return a * smoothstep(.04, .3, warm); }   // a heartbeat, running out through the warm pins
vec3 ray(vec2 s, float z) {
  vec2 slope = (eye.xy - s) / eye.z;   // the ray passes s at height 0 and leans towards the eye
  vec3 c = vec3(.004, .005, .008); float l2 = max(dot(slope, slope), 1e-7), L = sqrt(l2); vec2 dir = -slope / L;
  const float R = .455;
  for (int i = 0; i < 22; i++) {
    vec2 p = s + slope * z; float j = floor(p.y / ROW), od = .5 * mod(j, 2.) - .25; ivec2 id = ivec2(floor(p.x - od), j); vec2 m = place(id), lo = m - vec2(.5, .5 * ROW);
    vec2 e = mix(lo, lo + vec2(1., ROW), step(0., dir)), w = (e - p) / (dir + vec2(equal(dir, vec2(0))) * 1e-9); float run = max(min(w.x, w.y), 0.) + .0005, zout = z - run / L;   // where the ray leaves this cell
    if (id.x >= 0 && id.y >= 0 && id.x < textureSize(state, 0).x && id.y < textureSize(state, 0).y) {
      vec4 pin = texelFetch(state, id, 0); float h = pin.x;
      vec2 q = p - m; float b = dot(q, dir), cc = dot(q, q) - R * R, D = b * b - cc;
      if (D > 0. && zout < h) {
        D = sqrt(D); float zin = z - max(-b - D, 0.) / L, zend = z - (-b + D) / L;
        if (-b + D > 0. && zend < h) {
          vec4 raw = texelFetch(light, id, 0); vec2 g = raw.zw; vec3 li = vec3(mod(raw.x, 45.) / 44., floor(raw.x / 45.) / 44., raw.y); vec3 metal = temper(pin.y + pulse(m, pin.y)), n, sum = vec3(0); float fade = 1.;
          if (zin < h) {   // the side of the pin
            vec2 at = q + dir * max(-b - D, 0.); n = vec3(at / R, .12); float deep = h - zin, bare = max(dot(g, dir), 0.); fade = .04 + .85 * smoothstep(.25, 1.6, bare) * exp(-max(deep - bare, 0.) * 1.6 - deep * .05);   // only the part above its neighbours gets light
            for (int k = 0; k < 2; k++) sum += tint[k] * li[k] * (pow(max(dot(n.xy, lamp[k].xy), 0.), 2.) * 1.1 + .05);
            sum += .10 * li.z;
          } else {         // its head
            vec2 at = s + slope * h - m; float d = length(at) / R; n = normalize(vec3(at / R * .55 - g * .25, 1.)); vec3 big = normalize(vec3(-g * 1.15, 1.));
            for (int k = 0; k < 2; k++) { vec3 t = normalize(lamp[k]), hv = normalize(t + vec3(0, 0, 1)); float nl = max(dot(big, t), 0.), nh = max(dot(n, hv), 0.); sum += tint[k] * li[k] * (nl * nl * 1.25 + (.15 + nl) * pow(nh, 30.) * .8); }
            sum += (.05 + .05 * big.y) * li.z * vec3(.8, .9, 1.1); fade = 1. - .75 * smoothstep(1. - px * 2.4, 1. + px * .6, d);
          }
          c = metal * sum * fade * mix(.35, 1., li.z); break;
        }
      }
      
    }
    z = zout; if (z < -14.) break;
  }
  c *= 1.5; return clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.);
}
uniform float fine;
void main() {
  vec2 s = gl_FragCoord.xy / view * size, slope = (eye.xy - s) / eye.z; float z = -99.;
  for (int i = 0; i < 4; i++) z = max(z, texelFetch(tops, clamp(ivec2((s + slope * float(i) * 24.) / vec2(8., 8. * ROW)), ivec2(0), textureSize(tops, 0) - 1), 0).x);
  vec3 c; z += .6; if (fine > 0. && z > 1.4) { vec2 d = size / view; c = .5 * (ray(s + d * vec2(.25, .22), z) + ray(s - d * vec2(.25, .22), z)); } else c = ray(s, z);   // the plain wall is sharp as it is
  vec2 u = gl_FragCoord.xy / view - .5; o = vec4(pow(c * (1. - .5 * dot(u, u)), vec3(1. / 2.2)), 1.);
}`;

let P = null, S = null;
export async function build() {
  const p = { body: program(people.FRAG, people.VERT), move: program(MOVE), light: program(LIGHT), tops: program(TOPS), look: program(LOOK) };
  for (const k in p) await ready(p[k]); P = p;
}

/** Makes a field of nx by ny pins, with the rows `row` apart. */
export function field(nx, ny, row) {
  if (S) { for (const k of ['a', 'b', 'body', 'light', 't0', 't1']) drop(S[k]); gl.deleteTexture(S.stamp); }
  const size = [nx, ny * row], half = [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT], tx = Math.ceil(nx / 8), ty = Math.ceil(ny / 8);
  S = { nx, ny, row, size, a: target(nx, ny, ...half, gl.NEAREST), b: target(nx, ny, ...half, gl.NEAREST), body: target(nx * 2, Math.round(size[1] * 2), gl.R16F, gl.RED, gl.HALF_FLOAT, gl.LINEAR, true),
    light: target(nx, ny, ...half, gl.NEAREST), t0: target(tx, ty, ...half, gl.NEAREST), t1: target(tx, ty, ...half, gl.NEAREST) };
  S.stamp = texture(nx * 2, Math.round(size[1] * 2), gl.R8, gl.RED, gl.UNSIGNED_BYTE, null, gl.LINEAR);
  for (const t of [S.a, S.b]) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  return S;
}

/** Raised lettering, pushed out by scene.word pins. */
export function letter(text, tall, x, y) {
  const w = S.nx * 2, h = Math.round(S.size[1] * 2), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d', { willReadFrequently: true }); g.scale(1, -1); g.translate(0, -h);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${tall * 2.75}px "Helvetica Neue", Arial, "Nimbus Sans", sans-serif`; g.letterSpacing = tall * .3 + 'px'; g.fillText(text, x * 2, h - y * 2);
  const d = g.getImageData(0, 0, w, h).data, a = new Uint8Array(w * h); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; gl.bindTexture(gl.TEXTURE_2D, S.stamp); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RED, gl.UNSIGNED_BYTE, a); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
}

/** One frame. scene: { jobs, touches: [{ x, y, r, depth, mark }], fresh, quick, pen: [x, y, r], word, rings: [[x, y, radius, height]], beats: [[x, y, radius, strength]], eye: [x, y, z], lamps: [{ dir: [x, y], low, color }] } */
export function frame(scene, dt) {
  let u; people.draw(P.body, S.body, S.size, scene.jobs);
  u = pass(P.move, S.b, { state: S.a.tex, body: S.body.tex, stamp: S.stamp }); gl.uniform1f(u.ROW, S.row); gl.uniform2f(u.size, ...S.size); gl.uniform1f(u.dt, dt); gl.uniform1f(u.quick, scene.quick || 1); gl.uniform1f(u.linger, scene.linger || 1.05); gl.uniform3f(u.pen, ...(scene.pen || [0, 0, 0])); gl.uniform1f(u.stampHigh, scene.word || 0);
  gl.uniform4fv(u.ring, [0, 1, 2, 3].flatMap(i => scene.rings?.[i] || [0, 0, 0, 0])); gl.uniform1f(u.fresh, scene.fresh ? 1 : 0);
  const t = scene.touches.slice(0, TOUCHES); gl.uniform1i(u.touches, t.length); if (t.length) { gl.uniform4fv(u.touch, t.flatMap(a => [a.x, a.y, a.r, a.depth])); gl.uniform2fv(u.how, t.flatMap(a => [1, a.mark || 0])); } fill();
  [S.a, S.b] = [S.b, S.a];
  const lamp = scene.lamps.flatMap(l => [...l.dir, l.low]), tint = scene.lamps.flatMap(l => l.color);
  u = pass(P.light, S.light, { state: S.a.tex }); gl.uniform1f(u.ROW, S.row); gl.uniform3fv(u.lamp, lamp); fill();
  u = pass(P.tops, S.t0, { from: S.a.tex }); gl.uniform1i(u.step_, 0); fill();
  u = pass(P.tops, S.t1, { from: S.t0.tex }); gl.uniform1i(u.step_, 1); fill();
  u = pass(P.look, null, { state: S.a.tex, light: S.light.tex, tops: S.t1.tex }); gl.uniform1f(u.ROW, S.row); gl.uniform2f(u.size, ...S.size); gl.uniform2f(u.view, gl.drawingBufferWidth, gl.drawingBufferHeight);
  gl.uniform3f(u.eye, ...scene.eye); gl.uniform1f(u.fine, scene.fine ? 1 : 0); gl.uniform3fv(u.lamp, lamp); gl.uniform3fv(u.tint, tint); gl.uniform4fv(u.beat, [0, 1, 2].flatMap(i => scene.beats?.[i] || [0, 0, 0, 0])); gl.uniform1f(u.px, S.nx / gl.drawingBufferWidth); fill();
}
