// Bakes the moths in species.js into a texture array, one layer per species: forewing, hindwing and body (from above), side by side.
// Colours are premultiplied by coverage.
import { program, FULL, NOISE } from './gl.js';
import { species } from './species.js';

const rgb = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const PTS = 72;

// Resamples an outline to PTS points along a Catmull-Rom curve.
function outline(pts) {
  const out = [], n = pts.length;
  for (let k = 0; k < PTS; k++) {
    const t = k / PTS * n, i = Math.floor(t), f = t - i;
    const [a, b, c, d] = [-1, 0, 1, 2].map(o => pts[(i + o + n) % n]);
    for (const j of [0, 1]) out.push(.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f));
  }
  return out;
}

// Everything the shader needs for one wing.
function wing(w, seed) {
  const pts = outline(w.shape.pts), xs = pts.filter((_, i) => i % 2 === 0), ys = pts.filter((_, i) => i % 2);
  const pad = .035;
  const box = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
  // Bands follow the outer edge: its distance from the hinge as a quadratic in the angle, through apex, middle and tornus.
  const polar = p => [Math.atan2(p[1], p[0]), Math.hypot(...p)];
  const { apex, tornus } = w.shape, P = w.shape.pts;
  const [a0, r0] = polar(P[apex]), [a1, r1] = polar(P[(apex + tornus) >> 1]), [a2, r2] = polar(P[tornus]);
  const top = .16, bottom = a2 - .22;
  const v = a => (top - a) / (top - bottom), [v0, v1, v2] = [a0, a1, a2].map(v);
  const L = (x, a, b) => 1 / ((x - a) * (x - b));
  const k0 = r0 * L(v0, v1, v2), k1 = r1 * L(v1, v0, v2), k2 = r2 * L(v2, v0, v1);
  const rad = [k0 * v1 * v2 + k1 * v0 * v2 + k2 * v0 * v1, -(k0 * (v1 + v2) + k1 * (v0 + v2) + k2 * (v0 + v1)), k0 + k1 + k2];
  const pad4 = (list, n) => { const f = list.flat(); while (f.length < n * 4) f.push(0); return f; };
  const bands = w.bands || [], spots = w.spots || [], lines = w.lines || [], rows = [...(w.rows || []), ...(w.cells ? [{ ...w.cells, dash: 1 }] : [])];
  const mott = w.mottle || ['#000000', 0, 5], speck = w.speck || ['#000000', 0], vein = w.vein || ['#000000', 0], fr = w.fringe || ['#ffffff', '#ffffff', 0];
  return {
    box,
    uniforms: {
      uBox: box, uPts: pts, uAng: [top, bottom], uRad: rad, uSeed: seed, uScallop: w.scallop || 0,
      uBase: w.base.flatMap(rgb), uStop: w.stop || [.45, .95],
      uMott: [...rgb(mott[0]), mott[1]], uMottS: mott[2], uSpeck: [...rgb(speck[0]), speck[1]],
      uVein: [...rgb(vein[0]), vein[1]],
      uFrA: [...rgb(fr[0]), fr[2]], uFrB: rgb(fr[1]),
      uNet: w.net ? [...rgb(w.net[0]), w.net[3]] : [0, 0, 0, 0], uNetS: w.net ? [w.net[1], w.net[2]] : [1, 0],
      uDots: w.dots ? [...rgb(w.dots[0]), w.dots[3]] : [0, 0, 0, 0], uDotS: w.dots ? [w.dots[1], w.dots[2]] : [1, 0],
      uBandN: bands.length,
      uBandA: pad4(bands.map(b => [b.u, b.w, b.soft || .006, b.wave || 0]), 8),
      uBandB: pad4(bands.map(b => [...rgb(b.c), b.a]), 8),
      uBandC: pad4(bands.map(b => [b.freq || 1.5, b.scallop || 0, b.slant || 0, b.jit || .008]), 8),
      uBandD: bands.map(b => b.curve || 0).concat(Array(8).fill(0)).slice(0, 8),
      uSpotN: spots.length,
      uSpotA: pad4(spots.map(s => [...s.at, ...s.r]), 6),
      uSpotB: pad4(spots.map(s => [...s.rings, s.a]), 6),
      uSpotC: pad4(spots.map(s => [s.rot || 0, s.soft || .05, s.bean || 0, s.tri || 0]), 6),
      uSpotD: pad4(spots.flatMap(s => s.c.map(c => [...rgb(c), 1])), 24),
      uLineN: lines.length,
      uLineA: pad4(lines.map(l => l.p), 4),
      uLineB: pad4(lines.map(l => [...rgb(l.c), l.a]), 4),
      uLineC: pad4(lines.map(l => [...l.w, l.soft, l.bow || 0]), 4),
      uRowN: rows.length,
      uRowA: pad4(rows.map(r => [r.u, r.size, r.a, r.dash || 0]), 8),
      uRowB: pad4(rows.map(r => [...rgb(r.c), 1]), 8),
    },
  };
}

const WING = `
in vec2 uv; out vec4 o;
uniform vec4 uBox; uniform vec2 uPts[${PTS}]; uniform vec2 uAng; uniform vec3 uRad; uniform float uSeed, uScallop, uCells;
uniform vec3 uBase[3]; uniform vec2 uStop; uniform vec4 uMott; uniform float uMottS; uniform vec4 uSpeck, uVein, uFrA; uniform vec3 uFrB;
uniform vec4 uNet, uDots; uniform vec2 uNetS, uDotS;
uniform int uBandN, uSpotN, uLineN, uRowN;
uniform vec4 uBandA[8], uBandB[8], uBandC[8], uSpotA[6], uSpotB[6], uSpotC[6], uSpotD[24], uLineA[4], uLineB[4], uLineC[4], uRowA[8], uRowB[8]; uniform float uBandD[8];
${NOISE}
float outline(vec2 p) {
  float d = dot(p - uPts[0], p - uPts[0]), s = 1.;
  for (int i = 0, j = ${PTS - 1}; i < ${PTS}; j = i, i++) {
    vec2 e = uPts[j] - uPts[i], w = p - uPts[i], b = w - e * clamp(dot(w, e) / dot(e, e), 0., 1.);
    d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= uPts[i].y, p.y < uPts[j].y, e.x * w.y > e.y * w.x);
    if (all(c) || all(not(c))) s = -s;
  }
  return s * sqrt(d);
}
// Nearest and second nearest cell of a jittered grid.
vec3 cells(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 best = vec2(9); float id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y), h = hash2(i + g + uSeed * 7.), r = g + .15 + .7 * h - f; float d = length(r);
    if (d < best.x) { best = vec2(d, best.x); id = h.x + h.y; } else best.y = min(best.y, d);
  }
  return vec3(best, id);
}
void main() {
  vec2 p = mix(uBox.xy, uBox.zw, uv);
  float px = length(fwidth(p)) * .7;
  float ang = atan(p.y, p.x), r = length(p);
  float v = (uAng.x - ang) / (uAng.x - uAng.y), R = uRad.x + uRad.y * v + uRad.z * v * v, u = r / R;
  float cell = v * uCells, inCell = fract(cell) - .5;                        // veins sit on whole numbers
  float arc = r * (uAng.x - uAng.y) / uCells;                               // width of one cell here
  float lobe = 1. - 4. * inCell * inCell;                                    // 1 between veins, 0 on them
  float outer = smoothstep(.45, .8, u);

  float d = outline(p) + uScallop * outer * (1. - lobe) * 1.6 + (noise(p * 90.) - .5) * .004;

  // ground colour
  vec3 c = mix(mix(uBase[0], uBase[1], smoothstep(0., uStop.x, u)), uBase[2], smoothstep(uStop.x, uStop.y, u));
  vec2 along = vec2(u * 1.1, v * 1.6);
  float m = fbm(along * uMottS + uSeed) * .7 + fbm(along * uMottS * vec2(1., 3.) + uSeed + 9.) * .5;
  c = mix(c, uMott.rgb, uMott.a * smoothstep(.42, .78, m));
  c *= .9 + .2 * fbm(p * 9. + uSeed * 3.);

  if (uNet.a > 0.) {
    vec2 q = vec2(u, v * .85) * uNetS.x; q += (vec2(noise(q * 1.7 + 3.), noise(q * 1.7 + 8.)) - .5) * .5;
    vec3 k = cells(q); c = mix(c, uNet.rgb, uNet.a * (1. - smoothstep(uNetS.y, uNetS.y + .05, k.y - k.x)) );
  }
  if (uDots.a > 0.) {
    vec3 k = cells(vec2(u, v * .8) * uDotS.x);
    c = mix(c, uDots.rgb, uDots.a * (1. - smoothstep(uDotS.y, uDotS.y + .05, k.x)) * step(.75, k.z) * smoothstep(.08, .16, u));
  }

  for (int i = 0; i < uBandN; i++) {
    vec4 A = uBandA[i], B = uBandB[i], C = uBandC[i];
    float w = v - .5;
    float at = A.x + A.w * sin(v * C.x * 6.283 + A.x * 9. + uSeed) + C.y * (lobe - .5) * (.35 + .65 * outer) + C.z * w - uBandD[i] * w * w + C.w * (noise(vec2(v * 16., A.x * 40. + uSeed)) - .5) * 2.;
    float soft = max(A.z, px / R);
    c = mix(c, B.rgb, B.a * (1. - smoothstep(A.y - soft, A.y + soft, abs(u - at))) * (.8 + .4 * noise(p * 40.)));
  }
  for (int i = 0; i < uLineN; i++) {
    vec4 A = uLineA[i], B = uLineB[i], C = uLineC[i];
    vec2 e = A.zw - A.xy; float t = clamp(dot(p - A.xy, e) / dot(e, e), 0., 1.);
    vec2 n = normalize(vec2(-e.y, e.x)); vec2 on = A.xy + e * t + n * C.w * 4. * t * (1. - t);
    float dist = abs(dot(p - on, n)) + max(0., length(p - on) - .06) * .0, w = mix(C.x, C.y, t);
    float ends = step(-.02, dot(p - A.xy, e) / dot(e, e)) * step(dot(p - A.xy, e) / dot(e, e), 1.02);
    c = mix(c, B.rgb, B.a * ends * (1. - smoothstep(w - C.z, w + C.z, dist + (noise(p * 50.) - .5) * .006)));
  }
  for (int i = 0; i < uRowN; i++) {
    vec4 A = uRowA[i]; float id = floor(cell) + float(i) * 17.;
    float sz = A.y * mix(.55 + .9 * hash(vec2(id, uSeed)), 1., A.w);
    vec2 q = vec2((u - A.x - (hash(vec2(id, 3. + uSeed)) - .5) * .05 * (1. - A.w)) * R, inCell * arc); if (A.w > 0.) q *= vec2(1., .55);
    c = mix(c, uRowB[i].rgb, A.z * (1. - smoothstep(sz * .5 - px, sz * .5 + px + .004, length(q) + (noise(p * 60.) - .5) * .012 * (1. - A.w))));
  }

  // veins, and the pleats between them
  float vd = (.5 - abs(inCell)) * arc;
  float cellar = smoothstep(.5, .56, u);                                    // the discal cell has fewer veins
  float few = max(cellar, step(abs(cell - floor(uCells * .28) ), .5) + step(abs(cell - floor(uCells * .62)), .5) + step(uCells * .8, cell));
  float vein = (1. - smoothstep(.0015, .0045 + px, vd)) * clamp(few, 0., 1.);
  vein = max(vein, (1. - smoothstep(.0015, .0045 + px, abs(u - .53 - .03 * sin(v * 9.)) * R)) * step(.28, v) * step(v, .62) * .5);
  c = mix(c, uVein.rgb, uVein.a * vein * smoothstep(.02, .2, u));
  c *= 1. + .1 * sin(inCell * 6.283) * smoothstep(.15, .5, u);

  for (int i = 0; i < uSpotN; i++) {
    vec4 A = uSpotA[i], B = uSpotB[i], C = uSpotC[i];
    vec2 q = p - A.xy; float cs = cos(C.x), sn = sin(C.x); q = mat2(cs, sn, -sn, cs) * q; q /= A.zw;
    q.x += C.z * (q.y * q.y - .4);
    float dist = C.w > 0. ? max(dot(q, vec2(0, 1)), max(dot(q, vec2(.87, -.5)), dot(q, vec2(-.87, -.5)))) * 1.35 : length(q);
    dist += (noise(p * 45. + float(i) * 5.) - .5) * .09;
    float s = max(C.y, px / A.z);
    vec3 k = mix(uSpotD[i * 4].rgb, uSpotD[i * 4 + 1].rgb, smoothstep(B.x - s, B.x + s, dist));
    k = mix(k, uSpotD[i * 4 + 2].rgb, smoothstep(B.y - s, B.y + s, dist));
    k = mix(k, uSpotD[i * 4 + 3].rgb, smoothstep(B.z - s, B.z + s, dist));
    c = mix(c, k, B.w * (1. - smoothstep(1. - s, 1. + s, dist)));
  }

  // single scales: dark ones scattered over the pattern, then the grain of all of them
  vec2 sc = vec2(u * R * 230., v * 150.); sc.x += step(1., mod(floor(sc.y), 2.)) * .5;
  float h = hash(floor(sc));
  c = mix(c, uSpeck.rgb, uSpeck.a * step(.86, hash(floor(sc * .6) + 5.)) * (.5 + .5 * noise(p * 12.)));
  c *= .86 + .28 * h * mix(1., .6, fract(sc.x)) + .06 * noise(p * 200.);

  // hair near the hinge
  float hair = noise(vec2(v * 60., u * 7.)) * .6 + noise(vec2(v * 130., u * 10.)) * .4;
  c *= mix(1., .7 + .65 * hair, smoothstep(.34, .06, u));

  // fringe
  float edge = smoothstep(.6, .8, u) * step(0., v);
  float fr = (1. - smoothstep(uFrA.a * .8, uFrA.a, -d)) * edge;
  float comb = noise(vec2(v * 260., 2.)) * .5 + noise(vec2(v * 520., 7.)) * .5;
  c = mix(c, mix(uFrA.rgb, uFrB, smoothstep(.25, .5, abs(inCell))) * (.75 + .5 * comb), fr);
  c *= 1. - .35 * fr * smoothstep(.004, .0, abs(-d - uFrA.a));

  float a = 1. - smoothstep(-px, px, d + edge * comb * uFrA.a * .4);
  o = vec4(clamp(c, 0., 1.) * a, a);
}`;

const BODY = `
in vec2 uv; out vec4 o;
uniform vec4 uBox; uniform vec3 uFurA, uFurB, uAbA, uAbB, uCollar, uStripe, uAntC, uCrest, uSkull, uDotC, uRingC;
uniform vec4 uHas;      // collar, stripe, skull, dots
uniform vec4 uForm;     // length, width, taper, crest
uniform vec4 uAnt;      // kind (0 none, 1 thread, 2 comb), length
uniform vec2 uRings;    // count, strength
uniform float uSeed;
${NOISE}
float ell(vec2 p, vec2 r) { float k = length(p / r); return (k - 1.) * min(r.x, r.y); }
float smin(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
float abd(vec2 p) {
  float t = clamp((.06 - p.y) / (uForm.x - .19), 0., 1.);
  float w = uForm.y * (1. - .1 * t) * sqrt(max(0., 1. - pow(t, 2.4 * uForm.z)));
  return max(abs(p.x) - w, max(p.y - .06, .06 - uForm.x + .19 - p.y)) ;
}
float torso(vec2 p) { return ell(p - vec2(0, .085), vec2(uForm.y * 1.22, .15)); }
float head(vec2 p) { return ell(p - vec2(0, .245), vec2(uForm.y * .62, .05)); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 e = b - a, w = p - a; return length(w - e * clamp(dot(w, e) / dot(e, e), 0., 1.)); }

// Colour of the fur that grows at p. x: which part.
vec3 coat(vec2 p, float part) {
  float ax = abs(p.x);
  if (part < .5) {                                                            // abdomen
    float t = clamp((.06 - p.y) / (uForm.x - .19), 0., 1.);
    vec3 c = mix(uAbA, uAbB, smoothstep(.2, 1., ax / uForm.y));
    float ring = abs(fract(t * uRings.x + .1) - .5);
    c = mix(c, uRingC, uRings.y * smoothstep(.16, .3, ring) * (uHas.z > 0. ? 1. : .9) * smoothstep(1.02, .9, t));
    if (uHas.y > 0.) c = mix(c, uStripe, smoothstep(.028, .018, ax));
    if (uHas.w > 0.) c = mix(c, uDotC, smoothstep(.024, .016, length(vec2(ax * .8, (fract(t * 6.) - .5) * .085))));
    return c;
  }
  if (part < 1.5) {                                                           // thorax
    vec3 c = mix(uFurA, uFurB, smoothstep(.35, 1., ax / uForm.y + .25 * noise(p * 14. + uSeed)));
    if (uHas.x > 0.) c = mix(c, uCollar, smoothstep(.03, .015, abs(p.y - .195 + ax * ax * 4.)));
    if (uHas.y > 0. && uHas.z < .5) c = mix(c, uStripe, .8 * smoothstep(.02, .012, abs(ax - uForm.y * .95)));
    c = mix(c, uCrest, uForm.w * smoothstep(.05, .0, abs(ax - .025)) * smoothstep(.0, .1, p.y));
    if (uHas.z > 0.) {                                                        // the skull
      vec2 q = vec2(ax, p.y - .085);
      float sk = smin(ell(q - vec2(0, .02), vec2(.068, .058)), ell(q - vec2(0, -.04), vec2(.04, .045)), .02);
      float hole = min(ell(q - vec2(.028, .012), vec2(.018, .02)), ell(q - vec2(0, -.022), vec2(.008, .014)));
      hole = min(hole, max(abs(q.y + .058) - .003, q.x - .026));
      c = mix(c, uSkull, smoothstep(.004, -.004, sk)); c = mix(c, uFurB * .4, smoothstep(.004, -.004, hole));
    }
    return c;
  }
  return mix(uFurA, uFurB, smoothstep(.2, 1., ax / (uForm.y * .6)));
}
void main() {
  vec2 p = mix(uBox.xy, uBox.zw, uv); float px = length(fwidth(p)) * .7;
  vec4 acc = vec4(0);
  float side = sign(p.x); vec2 q = vec2(abs(p.x), p.y);

  // legs, folded forward and just showing
  float leg = min(min(seg(q, vec2(.07, .16), vec2(.15, .3)), seg(q, vec2(.15, .3), vec2(.12, .42))), min(seg(q, vec2(.08, .1), vec2(.27, .2)), seg(q, vec2(.27, .2), vec2(.33, .31))));
  float la = 1. - smoothstep(.0045, .0045 + px + .002, leg + (noise(p * 160.) - .5) * .003);
  acc = vec4(uFurB * .5 * la, la);

  // antennae
  if (uAnt.x > .5) {
    float L = uAnt.y, best = 9., t = 0.;
    vec2 prev = vec2(.018, .275);
    for (int i = 1; i <= 14; i++) {
      float k = float(i) / 14.; vec2 nx = vec2(.018 + L * (.85 * k - .12 * k * k), .275 + L * (1.05 * k - .62 * k * k));
      float dd = seg(q, prev, nx); if (dd < best) { best = dd; t = k; } prev = nx;
    }
    float w = uAnt.x > 1.5 ? .0035 : mix(.0052, .0022, t);
    float an = 1. - smoothstep(w, w + px + .0015, best);
    if (uAnt.x > 1.5) {
      float fan = .042 * sin(3.1416 * pow(clamp(t + .04, 0., 1.), .75));
      vec2 dir = normalize(vec2(.85 - .24 * t, 1.05 - 1.24 * t)); float s = dot(q, dir) * 105.;
      float tooth = smoothstep(.62, .35, abs(fract(s + best * 40.) - .5) * 2.);
      an = max(an, tooth * .9 * (1. - smoothstep(fan * .8, fan, best)) * step(.005, fan));
    }
    acc = mix(acc, vec4(uAntC * (.7 + .5 * noise(p * 150.)), 1), an);
  }

  // fur: march back along each hair to its root, and keep the outermost one that covers this point
  for (int part = 0; part < 3; part++) {
    float P = float(part);
    vec2 flow = part == 0 ? vec2(p.x * 1.1, -1.) : part == 1 ? normalize(vec2(p.x * 5., (p.y - .16) * 5. - .35) + 1e-4) : normalize(vec2(p.x * 9., (p.y - .24) * 9. + .2) + 1e-4);
    float len = part == 0 ? .05 : part == 1 ? .062 : .038;
    vec4 hit = vec4(0); bool inside = (part == 0 ? abd(p) : part == 1 ? torso(p) : head(p)) < 0.;
    for (int i = 0; i < 26; i++) {
      float s = float(i) / 25.; vec2 root = p - flow * len * s;
      float dd = part == 0 ? abd(root) : part == 1 ? torso(root) : head(root);
      if (dd > 0.) continue;
      vec2 side2 = vec2(-flow.y, flow.x);
      float strand = noise(vec2(dot(root, side2) * 260., dot(root, flow) * 17. + P * 40.)) * .55 + noise(vec2(dot(root, side2) * 560., dot(root, flow) * 24. + 9.)) * .45;
      if (strand * 1.12 > s) {
        float width = part == 2 ? uForm.y * .62 : uForm.y * 1.1;
        float roundness = sqrt(max(0., 1. - pow(min(abs(root.x) / width, 1.), 2.)));
        float shade = (.5 + .55 * s) * (.4 + .74 * roundness) * (.6 + .74 * strand);
        hit = vec4(coat(root, P) * shade * 1.15, inside ? 1. : 1. - .7 * smoothstep(.3, 1., s));
      }
    }
    // a soft shadow where one part meets the next
    float sh = part == 1 ? smoothstep(.05, .0, torso(p)) : part == 2 ? smoothstep(.03, .0, head(p)) : 0.;
    acc.rgb *= 1. - .45 * sh;
    acc = vec4(mix(acc.rgb, hit.rgb, hit.a), max(acc.a, hit.a));
  }
  // eyes
  float eye = length((q - vec2(uForm.y * .52, .262)) / vec2(1., 1.1)) - .023;
  float ea = 1. - smoothstep(-px, px, eye);
  vec3 ec = mix(vec3(.012, .01, .01), vec3(.35, .3, .26), smoothstep(.012, .002, length(q - vec2(uForm.y * .52 + side * -.004, .27))));
  acc = mix(acc, vec4(ec, 1), ea);
  o = vec4(clamp(acc.rgb, 0., 1.) * acc.a, acc.a);
}`;

export const BODY_BOX = [-.5, -.78, .5, .64];

// Returns { atlas, boxes, sizes, count }: the texture array, the part of the wing plane that each wing's picture covers, and relative sizes.
export function bake(gl, draw, res = 512) {
  const N = species.length, wingProg = program(gl, FULL, WING), bodyProg = program(gl, FULL, BODY);
  const array = (w, h) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.SRGB8_ALPHA8, w, h, N);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    if (aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  };
  const atlas = array(res * 3, res), fb = gl.createFramebuffer();
  const boxes = [], sizes = species.map(s => s.size);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.disable(gl.BLEND);
  species.forEach((s, i) => {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, atlas, 0, i);
    [s.fw, s.hw].forEach((w, k) => {
      const { box, uniforms } = wing(w, i * 1.7 + k * .6);
      boxes.push(...box);
      gl.viewport(k * res, 0, res, res);
      wingProg.use().set({ ...uniforms, uCells: k ? 7 : 8 });
      draw();
    });
    const b = s.body, c = h => rgb(h || '#000000');
    gl.viewport(res * 2, 0, res, res);
    bodyProg.use().set({
      uBox: BODY_BOX, uSeed: i, uFurA: c(b.fur[0]), uFurB: c(b.fur[1]), uAbA: c(b.ab[0]), uAbB: c(b.ab[1]), uCollar: c(b.collar), uStripe: c(b.stripe), uAntC: c(b.antC),
      uCrest: c(b.crest), uSkull: c(b.skull), uDotC: c(b.dots), uRingC: c(b.bands ? b.bands[0] : b.ab[1]),
      uHas: [+!!b.collar, +!!b.stripe, +!!b.skull, +!!b.dots], uForm: [b.len, b.w, b.taper || 1, +!!b.crest],
      uAnt: [{ none: 0, thread: 1, comb: 2 }[b.ant], b.antL || .27, 0, 0], uRings: b.bands ? [b.bands[1], b.bands[2]] : [7, .35],
    });
    draw();
  });
  gl.deleteFramebuffer(fb);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, atlas); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  return { atlas, boxes, sizes, count: N };
}
