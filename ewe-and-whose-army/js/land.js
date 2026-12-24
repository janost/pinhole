// The land: everything that never moves. It is painted once, in tiles, into two pictures: the colours, and which way the ground slopes.
import { WORLD, LINE, inside } from './field.js';

const { floor, sin, cos, hypot, atan2, max, min, PI } = Math;
let seed = 7; const pick = a => a[floor(rnd() * a.length)], rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// The fields beyond the wall are the cells round these points.
export const FIELDS = (() => { const out = []; for (let j = 0; j < 5; j++) for (let i = 0; i < 8; i++) out.push([(i + .5 + (rnd() - .5) * .75 + (j % 2) * .4 - .2) / 8 * WORLD[0] - WORLD[0] / 2, (j + .5 + (rnd() - .5) * .7) / 5 * WORLD[1] - WORLD[1] / 2, rnd(), rnd()]); return out; })();
const edge = (x, y) => { let a = 1e9, b = 1e9, p, q; for (const f of FIELDS) { const d = hypot(x - f[0], y - f[1]); if (d < a) { b = a; q = p; a = d; p = f; } else if (d < b) { b = d; q = f; } } const l = hypot(p[0] - q[0], p[1] - q[1]); return [(b * b - a * a) / (2 * l), p, q]; };

export const GLSL_NOISE = `
float hash(vec2 p){ p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1; a *= .5; } return s; }`;

// Height of the down in the same unit as everything else. Long backs with dry valleys running into them.
export const SLOPE = `#version 300 es
precision highp float; precision highp sampler2D; out vec4 o; in vec2 p; ${GLSL_NOISE}
float height(vec2 q){
  vec2 w = q + 46. * (vec2(noise(q * .0062 + 3.), noise(q * .0062 + 19.)) - .5); float h = 74. * noise(w * .0047 + 1.7) + 26. * noise(w * .0105 + 9.2) + 6. * noise(w * .027);
  float v = abs(noise(w * .0072 + 40.) - .5); h -= 15. * exp(-v * v * 260.);                      // dry valleys
  float t = smoothstep(.56, .7, noise(q * .0085 + 71.)); h += t * 1.1 * sin(h * 1.15);                // old ploughing terraces on some of the hillsides
  return h;
}
void main(){ float e = .8, h = height(p); vec2 g = vec2(height(p + vec2(e, 0)) - h, height(p + vec2(0, e)) - h) / e; o = vec4(g, h / 100., 1); }`;

// The colours. The brush follows the lie of the land, as in the old railway posters.
export const PAINT = `#version 300 es
precision highp float; precision highp sampler2D; out vec4 o; in vec2 p; uniform sampler2D slope, wall; uniform vec4 fields[40]; ${GLSL_NOISE}
vec3 S(vec2 q){ return texture(slope, q / vec2(${WORLD}.) + .5).xyz; }
vec2 rot(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }
float brush(vec2 q, float size, vec2 along){ // smears noise along the contour lines
  float s = 0., n = 0.; for (int k = 0; k < 2; k++) { vec2 a = q, d = along * (k == 0 ? 1. : -1.); for (int i = 0; i < 9; i++) { s += noise(a / size + float(k) * .0); n += 1.; vec2 g = S(a).xy, c = vec2(-g.y, g.x); float l = length(c); if (l > .004) { c /= l; if (dot(c, d) < 0.) c = -c; d = normalize(mix(d, c, .5)); } a += d * size * 1.1; } }
  return smoothstep(.33, .67, s / n);
}
void main(){
  vec3 s = S(p); vec2 c = vec2(-s.y, s.x); float steep = length(c); c = steep > .004 ? c / steep : vec2(1, 0); c = normalize(c + .25 * (vec2(noise(p * .05), noise(p * .05 + 9.)) - .5));
  float w = (texture(wall, p / vec2(${WORLD}.) + .5).r - .5) * 64., n = fbm(p * .012), fine = brush(p, .62, c), broad = brush(p + 50., 2.1, c); vec3 col;
  // the pasture
  col = mix(vec3(.33, .45, .22), vec3(.47, .54, .26), smoothstep(.28, .66, n + s.z * .22 - .08)); col = mix(col, vec3(.60, .59, .32), smoothstep(.55, .80, fbm(p * .021 + 31.) + s.z * .12) * .5);
  col = mix(col, vec3(.27, .41, .24), smoothstep(.62, .36, s.z + .22 * noise(p * .03)) * .55); col *= .86 + .2 * fine + .12 * broad; col = mix(col, vec3(.70, .67, .40), smoothstep(.72, 1., fine) * .2 * smoothstep(.3, .6, n)); col = mix(col, vec3(.22, .38, .30), smoothstep(.72, 1., 1. - broad) * .32);
  float trod = smoothstep(.1, .24, steep) * smoothstep(.55, .95, sin(s.z * 100. * 4.2 + 2. * noise(p * .1))); col = mix(col, vec3(.72, .69, .48), trod * .2); // the paths sheep wear along a slope
  float chalk = smoothstep(.80, .84, fbm(p * .06 + 80.) + .10 * smoothstep(.12, .3, steep) - .03 * fine); col = mix(col, vec3(.88, .85, .72), chalk * (.45 + .4 * fine));
  col = mix(col, vec3(.66, .60, .42), smoothstep(5.5, 1., abs(w - 5.)) * .42 * (.5 + noise(p * .18))); col = mix(col, vec3(.24, .36, .15), smoothstep(3.2, .4, w) * .7);
  if (w < 1.) {
    float a = 1e9, b = 1e9; vec4 F = vec4(0), G = vec4(0); for (int i = 0; i < 40; i++) { float d = distance(p, fields[i].xy); if (d < a) { b = a; G = F; a = d; F = fields[i]; } else if (d < b) { b = d; G = fields[i]; } }
    float e = (b * b - a * a) / (2. * distance(F.xy, G.xy)); vec2 q = rot(p - F.xy, F.w * 3.14); float bend = 7. * (noise(p * .012 + F.z * 40.) - .5), row = q.y + bend, k = F.z * 7.; vec3 f;
    float line = .5 + .5 * sin(row * 3.3), wide = .5 + .5 * sin(row * .55), tram = smoothstep(.93, .99, cos(row * .42)) * .6, head = smoothstep(9., 7., e); if (head > .5) line = .5 + .5 * sin(e * 3.3);
    if (k < 1.3) f = mix(vec3(.60, .42, .30), vec3(.80, .66, .50), line) * (.88 + .2 * fine);                                                     // ploughed, with the chalk showing
    else if (k < 2.6) f = mix(vec3(.78, .60, .24), vec3(.93, .78, .40), smoothstep(.2, .8, wide) * .6 + .4 * line) * (.9 + .14 * fine);                // stubble
    else if (k < 3.7) f = mix(vec3(.33, .50, .30), vec3(.48, .63, .36), line * .7 + .3 * fine);                                                        // young wheat
    else if (k < 4.6) f = mix(vec3(.86, .74, .20), vec3(.93, .84, .33), fine) * (.92 + .1 * wide);                                                     // rape in flower
    else if (k < 5.6) { f = mix(vec3(.55, .62, .30), vec3(.68, .70, .38), smoothstep(.35, .65, wide)); f *= .9 + .16 * fine; }                      // cut hay
    else f = col * vec3(.94, 1.02, .9);
    f = mix(f, f * .72, tram * step(1.3, k) * step(k, 4.6)); f *= .93 + .16 * n; float verge = smoothstep(3.4, 1.6, e); f = mix(f, vec3(.30, .43, .19) * (.8 + .4 * fine), verge);
    float lane = smoothstep(4.4, 3.6, abs(w + 7.5)); f = mix(f, vec3(.34, .46, .20) * (.8 + .4 * fine), smoothstep(8.2, 6.4, abs(w + 7.5))); f = mix(f, vec3(.86, .82, .70) * (.92 + .1 * broad), lane); f = mix(f, vec3(.50, .56, .28), lane * smoothstep(1.1, .5, abs(w + 7.5)) * .75); // the lane, with grass down the middle
    col = mix(col, f, smoothstep(.6, -.2, w));
  }
  o = vec4(pow(col, vec3(1.6)), 1); // stored a little darker than it looks, for finer steps in the darks
  o.rgb = sqrt(o.rgb);
}`;

export function wallMap(step = 4) { // distance to the wall for the paint, 8 bits
  const w = WORLD[0] / step, h = WORLD[1] / step, d = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d[j * w + i] = max(0, min(255, (inside((i + .5) * step - WORLD[0] / 2, (j + .5) * step - WORLD[1] / 2) / 64 + .5) * 255)); return { w, h, d };
}

// Blades of grass and a few flowers, one square that repeats. Grey is no change.
export function turf(size = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, size, size); g.lineCap = 'round';
  const draw = (x, y, f) => { for (const a of [0, size, -size]) for (const b of [0, size, -size]) { if (x + a < -40 || x + a > size + 40 || y + b < -40 || y + b > size + 40) continue; f(x + a, y + b); } };
  for (let k = 0; k < 7000; k++) {
    const x = rnd() * size, y = rnd() * size, l = 9 + rnd() * 20, a = .9 + (rnd() + rnd() - 1) * 1.5, b = a + (rnd() - .5) * 1.1, v = 128 + (rnd() - .48) * 74 * (k / 7000 + .25); g.strokeStyle = `rgb(${v * 1.03},${v},${v * .93})`; g.lineWidth = 1.1 + rnd() * 1.9;
    draw(x, y, (x, y) => { g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + cos(a) * l * .5, y + sin(a) * l * .5, x + cos(a) * l * .5 + cos(b) * l * .5, y + sin(a) * l * .5 + sin(b) * l * .5); g.stroke(); });
  }
  for (let k = 0; k < 150; k++) { const x = rnd() * size, y = rnd() * size, r = 1.1 + rnd() * .9; g.fillStyle = pick(['rgb(255,252,244)', 'rgb(255,252,244)', 'rgb(255,232,60)']); draw(x, y, (x, y) => { for (let p = 0; p < 5; p++) { g.beginPath(); g.arc(x + cos(p * 1.257) * r, y + sin(p * 1.257) * r, r * .8, 0, 7); g.fill(); } }); }
  return c;
}

// Things that stand on the land. A thing is three rows of a matrix and a colour; colour's fourth number says what it is made of: 0 plain, 1 leaves, 2 stone.
export function thing(out, x, y, z, a, sx, sy, sz, col, stuff = 0, tilt = 0) {
  const c = cos(a), s = sin(a), C = cos(tilt), S = sin(tilt); // tilt lifts the front end
  out.push(c * C * sx, -s * sy, -c * S * sz, x, s * C * sx, c * sy, -s * S * sz, y, S * sx, 0, C * sz, z, col[0], col[1], col[2], stuff);
}
export function furniture() {
  const balls = [], boxes = [], leaf = () => { const k = rnd(); return k < .5 ? [.25, .37, .15] : k < .8 ? [.33, .43, .17] : k < .93 ? [.20, .32, .19] : [.52, .43, .16]; };
  const tree = (x, y, r) => { const c = leaf(); for (let k = 0; k < 4; k++) { const a = rnd() * 6.28, d = k ? r * .55 : 0, q = r * (k ? .62 + rnd() * .2 : .95); thing(balls, x + cos(a) * d, y + sin(a) * d, r * (k ? .9 : 1.25), rnd() * 6, q, q, q * 1.05, c.map(v => v * (.86 + rnd() * .3)), 1); } };
  // hedges along the edges of the fields, with trees left to grow in them
  for (let y = -WORLD[1] / 2 + 3; y < WORLD[1] / 2; y += 2.6) for (let x = -WORLD[0] / 2 + 3; x < WORLD[0] / 2; x += 2.6) {
    const px = x + (rnd() - .5) * 1.6, py = y + (rnd() - .5) * 1.6; if (Math.abs(px) < 365 && Math.abs(py) < 222 && inside(px, py) > -13) continue; const [e, f, g] = edge(px, py); if (e > 1.15 || inside(px, py) > -13 || (f[2] * 13 + g[2] * 17) % 1 < .16) continue;
    if (rnd() < .05) tree(px, py, 4 + rnd() * 3.4); else { const r = 1.5 + rnd() * .9, c = leaf(); thing(balls, px, py, .8, rnd() * 6, r * 1.15, r, 1.7 + rnd() * .5, c, 1); }
  }
  // woods in the corners of some fields, a ring of beeches on the top of the down
  for (const f of FIELDS) if (f[3] > .8) for (let k = 0; k < 46; k++) { const a = rnd() * 6.28, d = Math.sqrt(rnd()) * 30, x = f[0] + cos(a) * d * 1.4, y = f[1] + sin(a) * d; if (inside(x, y) < -16) tree(x, y, 3.6 + rnd() * 3); }
  for (const f of FIELDS) if (f[2] * 7 > 1.3 && f[2] * 7 < 2.6 || f[2] * 7 > 4.6 && f[2] * 7 < 5.6) for (let k = 0; k < 16; k++) { const x = f[0] + (rnd() - .5) * 90, y = f[1] + (rnd() - .5) * 80, [e, g] = edge(x, y); if (g === f && e > 8 && inside(x, y) < -18) thing(boxes, x, y, 0, f[3] * 3.14 * -1, 1.9, 1.1, 1.7, [.84, .68, .34], 0); }
  // the wall
  let far = 0; const n = LINE.length;
  for (let i = 0; i < n; i += 2) {
    const ax = LINE[i], ay = LINE[i + 1], bx = LINE[(i + 2) % n], by = LINE[(i + 3) % n], l = hypot(bx - ax, by - ay), a = atan2(by - ay, bx - ax);
    for (; far < l; far += 1.12) { const t = far / l, v = .42 + rnd() * .42, warm = rnd() * .05; thing(boxes, ax + (bx - ax) * t + (rnd() - .5) * .16, ay + (by - ay) * t + (rnd() - .5) * .16, 0, a + (rnd() - .5) * .12, .63, .5 + rnd() * .12, 1.35 + rnd() * .35, [.70 * v + warm, .67 * v, .58 * v], 2); } far -= l;
  }
  // a farm and a barn by the lane
  const house = (x, y, a, l, w, h, roof) => {
    thing(boxes, x, y, 0, a, l, w, h, [.80, .76, .66], 2); const c = cos(a), q = sin(a), C = cos(.68), S = sin(.68), W = w / C * .58;
    for (const s of [1, -1]) { const px = -q * s, py = c * s; boxes.push(c * l * 1.07, px * C * W, px * S * .3, x + px * w * .53, q * l * 1.07, py * C * W, py * S * .3, y + py * w * .53, 0, -S * W, C * .3, h + S * W * .82, ...roof.map(v => v * (s > 0 ? 1 : .94)), 0); }
  };
  house(-392, 62, 1.45, 11, 5, 4.6, [.63, .30, .20]); house(-404, 34, .1, 8, 4.2, 3.6, [.63, .30, .20]); house(-386, 96, 1.5, 7, 3.4, 3, [.42, .42, .45]); house(398, -78, 1.7, 9, 4.4, 4, [.40, .40, .44]);
  for (const [x, y] of [[-410, 58], [-411, 74], [-396, 112], [410, -60], [413, -92]]) tree(x, y, 4 + rnd() * 2);
  return { balls: new Float32Array(balls), boxes: new Float32Array(boxes) };
}
