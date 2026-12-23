// Every shader. Colours are kept as dye: three numbers that say how much red, green and blue the cloth swallows. Laid over each other they add up,
// and white cloth shows exp(-dye). So yellow over blue is green here, as it is in the wash.
export const P = 96; // the land repeats every 96 m

const NOISE = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.; a *= .5; } return s; }
`;
const FULL = `out vec2 vUv; void main() { vUv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; gl_Position = vec4(vUv * 2. - 1., 1, 1); }`;

/* The ground. uLand holds height, slope and openness, uSun how much sun gets there. On top of that move: a lump under the sheet, rings from a flick, and a swell. */
const LAND = `
#define P ${P}.
uniform sampler2D uLand, uLit; uniform vec4 uLump, uRip[6]; uniform vec4 uSwell;
vec2 wrap(vec2 d) { return d - P * round(d / P); }
vec3 moving(vec2 p) {
  vec2 d = wrap(p - uLump.xy); float k = 1. / (uLump.w * uLump.w), g = uLump.z * exp(-dot(d, d) * k); vec3 o = vec3(g, -2. * k * g * d);
  for (int i = 0; i < 6; i++) if (abs(uRip[i].w) > .003) { d = wrap(p - uRip[i].xy); float l = length(d) + 1e-3, s = (l - uRip[i].z) / 2.8, e = uRip[i].w * exp(-s * s); o += vec3(e, d / l * (-2. * s / 2.8) * e); }
  if (uSwell.x > .001) { vec2 a = vec2(1, 2) * 6.2831853 / P, b = vec2(-3, 1) * 6.2831853 / P; float x = dot(p, a) - uSwell.y, y = dot(p, b) - uSwell.y * 1.31; o += uSwell.x * vec3(sin(x) + .55 * sin(y), cos(x) * a + .55 * cos(y) * b); }
  return o; }
`;
/* The light: a low sun, a pale sky, and what the paint makes of them. */
const LIGHT = `
uniform vec3 uEye, uSunDir, uSunCol, uSkyCol, uHor, uZen; uniform vec4 uFog, uTint; uniform sampler2D uShadow; uniform mat4 uShadowM;
vec3 sky(vec3 d) { float s = max(dot(d, uSunDir), 0.); return mix(uHor, uZen, 1. - exp(-max(d.y, 0.) * 2.6)) + uSunCol * (.16 * pow(s, 5.) + .3 * pow(s, 60.)); }
vec3 around(vec3 d, vec3 ground) { return mix(ground, sky(d), smoothstep(-.06, .06, d.y)); }
vec3 haze(vec3 c, vec3 w) { vec3 d = w - uEye; float l = length(d), f = 1. - exp(-pow(l * uFog.x, 1.6)); d /= l; d.y = abs(d.y) * .3 + .02; return mix(c, sky(normalize(d)) * uTint.rgb, f); }
vec3 shade(vec3 w, float turn) { // light that has come through a runner takes its colour
  vec3 s = (uShadowM * vec4(w, 1)).xyz; vec2 e = abs(s.xy - .5); float in_ = smoothstep(.5, .45, max(e.x, e.y)); if (in_ <= 0.) return vec3(1);
  vec2 px = 1.1 / vec2(textureSize(uShadow, 0)), a = vec2(cos(turn), sin(turn)); vec3 c = vec3(0);
  for (int i = 0; i < 5; i++) { vec2 o = i == 0 ? vec2(0) : a * px * 1.5; a = vec2(-a.y, a.x); vec4 t = textureLod(uShadow, s.xy + o, 0.); c += t.a > s.z + .12 ? t.rgb : vec3(1); }
  return mix(vec3(1), c / 5., in_); }
float ggx(float nh, float r) { float a = r * r, d = nh * nh * (a * a - 1.) + 1.; return a * a / (3.14159 * d * d); }
`;
/* Tie-dye. Cloth is pinched in the middle, wound up into a flat spiral, tied and dyed; opened out again, every pleat repeats the one next to it, mirrored. */
const TIE = `
vec3 vivid(vec3 k) { float a = min(k.r, min(k.g, k.b)), b = max(k.r, max(k.g, k.b)); k -= a * .88; return k * min(b / max(b - a * .88, .05), 2.2) * 1.15; } // many dyes together go brown; this takes the brown back out
uniform vec4 uTie, uTie2; // turns, pleats, size on the land, how wide a slice; middle on the land, seed, white
vec4 tie(vec2 q, out float bare) {
  float r = length(q), a = atan(q.y, q.x), sd = uTie2.z; a += uTie.x * log(r + .07) + .16 * (noise(q * 3.1 + sd) - .5) + .05 * (noise(q * 11. + sd) - .5);
  float w = 6.2831853 / uTie.y, id = floor(a / w); a = a - w * id; float m = abs(a - w * .5), side = step(w * .5, a);
  float key = mod(id, uTie.y); float jag = noise(vec2(a / w * 26. + key * 40. + sd, r * 5.)) - .5, fine = noise(vec2(a / w * 90. + key * 40., r * 9. + sd)) - .5;
  r *= 1. + .16 * jag + .07 * fine; m = m * uTie.w + .25 * jag / uTie.y;
  bare = smoothstep(.0, .10, min(m / (w * uTie.w), .5 - m / (w * uTie.w)) + .10 * jag + .05 * fine); return vec4(uTie2.xy + r * uTie.z * vec2(cos(m), sin(m)), r, key * 2. + side); }
`;

export const land_V = `
layout(location = 0) in vec2 aG; uniform mat4 uVP; uniform vec4 uCell, uInner, uMelt; out vec3 vW;
${LAND}
void main() {
  float c = uCell.x, e = max(abs(aG.x), abs(aG.y)), m = smoothstep(70., 93., e), lod = uCell.w + m; lod += .8 * min(lod, 1.); vec2 w = uCell.yz + aG * c; w = mix(w, w - mod(aG, 2.) * c, m);
  vec3 o = moving(w); vW = vec3(w.x, mix(textureLod(uLand, w / P, lod).x + o.x, 1.5, uMelt.x * .85), w.y); gl_Position = uVP * vec4(vW, 1);
  if (uInner.w > 0. && e < 42.) gl_Position = vec4(0, 0, 9, 1) / 0.; }`;
export const land_F = `
in vec3 vW; out vec4 o; uniform vec4 uInner, uMelt, uCell; uniform sampler2D uDye, uWeave; uniform float uWide;
${NOISE}${LAND}${LIGHT}${TIE}
void main() {
  vec2 p = vW.xz; if (uInner.w > 0. && max(abs(p.x - uInner.x), abs(p.y - uInner.y)) < uInner.z - uCell.x * .12) discard;
  vec2 uv = p / P, dx = dFdx(p), dy = dFdy(p); float foot = max(length(dx), length(dy)), near = smoothstep(.07, .02, foot);
  vec4 L = texture(uLand, uv); vec3 mv = moving(p); vec2 g = (L.yz + mv.yz) * (1. - .8 * uMelt.x); vec3 N = normalize(vec3(-g.x, 1, -g.y)), V = normalize(uEye - vW);
  float lit = mix(texture(uLit, uv).x, 1., uMelt.x * .8), open = mix(L.w, 1., uMelt.x * .8);
  // one thread of the cloth takes up the dye as one, so the edge of a stain is made of threads
  vec2 t = p * 16., c = floor(t) + .5, q = mod(c.x + c.y, 2.) < .5 ? vec2(c.x, t.y) : vec2(t.x, c.y); vec2 at = mix(uv, q / (16. * P), near * .85);
  vec4 K; float bare = 1.;
  if (uMelt.x > .001) { // the finale: the land winds itself up
    vec4 z = tie((p - uMelt.zw) * vec2(1, -1) / uMelt.y, bare); vec4 a = textureGrad(uDye, uv, dx / P, dy / P), b = vec4(vivid(textureLod(uDye, z.xy / P, 4.3).rgb) * bare, 0.); float edge = smoothstep(uMelt.x * 2.4 - .5, uMelt.x * 2.4 - .9, length(p - uMelt.zw) / uMelt.y); K = mix(a, b, edge); }
  else K = textureGrad(uDye, at, dx / P, dy / P);
  float wet = K.a, gloss = smoothstep(.12, .5, wet) * (1. - uMelt.x);
  vec4 wv = texture(uWeave, p * 2.); vec2 wn = (wv.xy * 2. - 1.) * mix(1., .12, gloss); vec3 T = normalize(vec3(1, g.x, 0)), B = normalize(vec3(0, g.y, 1)), Nw = normalize(N + (T * wn.x + B * wn.y) * .65);
  vec3 S = uSunDir, sh = shade(vW + N * .05, 6.28 * hash(gl_FragCoord.xy)), base = vec3(.95, .94, .92) * exp(-K.rgb * (1. + .25 * gloss)) * mix(1., wv.z, .5 * (1. - gloss * .8));
  vec3 round_ = exp(-textureLod(uDye, uv, 6.).rgb * .8), near_ = exp(-textureLod(uDye, uv, 4.).rgb * .8);
  float nl = max((dot(Nw, S) + .12) / 1.12, 0.), bump = clamp(mv.x * .06, -.2, .3); lit = clamp(lit + bump, 0., 1.);
  vec3 col = base * (uSunCol * nl * lit * sh + uSkyCol * (.35 + .65 * Nw.y) * pow(open, 1.3) + uSunCol * near_ * round_ * (.30 * (1. - open) + .05));
  if (gloss > .01) { // wet paint stands proud of the cloth and shines
    float e = 1.2 / 1536.; vec2 dW = vec2(textureLod(uDye, at + vec2(e, 0), 0.).a - textureLod(uDye, at - vec2(e, 0), 0.).a, textureLod(uDye, at + vec2(0, e), 0.).a - textureLod(uDye, at - vec2(0, e), 0.).a);
    vec3 n = normalize(N - (T * dW.x + B * dW.y) * .8 + (T * wn.x + B * wn.y) * .5), H = normalize(V + S), R = reflect(-V, n); float fr = .04 + .96 * pow(1. - max(dot(n, V), 0.), 5.);
    col += gloss * (around(R, vec3(.6)) * fr * .8 * open + uSunCol * sh * lit * min(ggx(max(dot(n, H), 0.), .24), 24.) * .05 * max(dot(n, S), 0.)); }
  o = vec4(haze(col, vW), 1); }`;

/* ---- runners ---- */
const POSE = `
uniform sampler2D uPose;
void bone(int b, int row, float w, inout vec4 r0, inout vec4 r1, inout vec4 r2) { r0 += w * texelFetch(uPose, ivec2(b * 3, row), 0); r1 += w * texelFetch(uPose, ivec2(b * 3 + 1, row), 0); r2 += w * texelFetch(uPose, ivec2(b * 3 + 2, row), 0); }
void skin(vec3 b, float g, float ph, float w, inout vec4 r0, inout vec4 r1, inout vec4 r2) {
  float f = fract(ph) * 32.; int k = int(f), row = int(g + .5) * 32;
#if LOD == 0
  float u = f - float(k); int n = row + (k + 1) % 32; k += row; bone(int(b.x), k, w * b.z * (1. - u), r0, r1, r2); bone(int(b.y), k, w * (1. - b.z) * (1. - u), r0, r1, r2); bone(int(b.x), n, w * b.z * u, r0, r1, r2); bone(int(b.y), n, w * (1. - b.z) * u, r0, r1, r2);
#elif LOD == 1
  k += row; bone(int(b.x), k, w * b.z, r0, r1, r2); bone(int(b.y), k, w * (1. - b.z), r0, r1, r2);
#else
  bone(int(b.x), k + row, w, r0, r1, r2);
#endif
}
`;
const RUNNER = `
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aB; layout(location = 3) in vec4 i0; layout(location = 4) in vec4 i1; layout(location = 5) in vec4 i2; layout(location = 6) in vec4 i3;
uniform float uTime;
${POSE}
void figure(out vec3 p, out vec3 n) { // i0: place and heading. i1: phase, move, next move, how far into it. i2: dye, seed. i3: size, how deep in the ground, smear, slope
  vec4 r0 = vec4(0), r1 = vec4(0), r2 = vec4(0);
#if LOD == 0
  skin(aB, i1.y, i1.x, 1. - i1.w, r0, r1, r2); if (i1.w > 0.) skin(aB, i1.z, i1.x, i1.w, r0, r1, r2);
#else
  skin(aB, i1.w > .5 ? i1.z : i1.y, i1.x, 1., r0, r1, r2);
#endif
  p = vec3(dot(r0, vec4(aP, 1)), dot(r1, vec4(aP, 1)), dot(r2, vec4(aP, 1))); n = vec3(dot(r0.xyz, aN), dot(r1.xyz, aN), dot(r2.xyz, aN));
#if LOD < 2
  // the paint streams off behind and drips
  float a = i2.w * 40., s = sin(aP.y * 8. + aP.x * 6. + a + uTime * 1.9) * sin(aP.y * 3.7 - aP.x * 9. - aP.z * 6. + a * 1.7 - uTime * 2.7); s = max(s + .1, 0.); s *= s * 1.3 * max(-n.z * .8 + .3, 0.) * smoothstep(.05, .5, p.y);
  p += vec3(0, -.22, -1.) * s * i3.z; n = normalize(n + vec3(0, .3, .6) * s * i3.z);
  if (i3.y > .001) { p.y -= i3.y * 1.98; float k = exp(-max(p.y, 0.) * 6.) * min(i3.y * 8., 1.); p.xz += n.xz * .26 * k; n = normalize(n + vec3(0, 1.4 * k, 0)); }
#else
  p.y -= i3.y * 1.98;
#endif
  float c = cos(i3.w), d = sin(i3.w); p.yz = vec2(p.y * c - p.z * d, p.y * d + p.z * c); n.yz = vec2(n.y * c - n.z * d, n.y * d + n.z * c); p *= i3.x;
  c = cos(i0.w); d = sin(i0.w); p.xz = vec2(p.x * c + p.z * d, -p.x * d + p.z * c); n.xz = vec2(n.x * c + n.z * d, -n.x * d + n.z * c); p += i0.xyz; }
`;
export const runner_V = `
out vec3 vW, vN, vB; flat out vec4 vK; out float vLit;
${RUNNER}${LAND}
uniform mat4 uVP;
void main() { vec3 p, n; figure(p, n); vW = p; vN = n; vB = aP; vK = i2; vLit = textureLod(uLit, i0.xz / P, 1.).x; gl_Position = uVP * vec4(p, 1); }`;
export const drop_V = `
layout(location = 0) in vec3 aP; layout(location = 1) in vec4 i0; layout(location = 2) in vec4 i1; layout(location = 3) in vec4 i2; out vec3 vW, vN, vB; flat out vec4 vK; out float vLit;
${LAND}
uniform mat4 uVP;
void main() { // a drop, drawn out along the way it is going
  float l = length(i1.xyz); vec3 d = l > .01 ? i1.xyz / l : vec3(0, 1, 0), x = normalize(cross(d, abs(d.y) > .9 ? vec3(1, 0, 0) : vec3(0, 1, 0))), z = cross(x, d); float s = i1.w, t = 1. / sqrt(s), tail = 1. - .45 * smoothstep(0., -1., aP.y) * min(s - 1., 1.);
  vW = i0.xyz + i0.w * (x * aP.x * t * tail + z * aP.z * t * tail + d * aP.y * s); vN = normalize(x * aP.x + z * aP.z + d * aP.y / s); vB = aP; vK = i2; vLit = textureLod(uLit, i0.xz / P, 1.).x; gl_Position = uVP * vec4(vW, 1); }`;
export const paint_F = `
in vec3 vW, vN, vB; flat in vec4 vK; in float vLit; out vec4 o; uniform sampler2D uDye; uniform float uTime; uniform vec4 uPack[8]; uniform vec3 uRight, uUp;
${NOISE}#define P ${P}.
${LIGHT}
void main() {
  vec3 N = normalize(vN), V = normalize(uEye - vW), S = uSunDir; if (dot(N, V) < 0.) N = normalize(N - V * dot(N, V) * 1.02); vec3 K = vK.rgb; float big = 0.;
  if (vK.w > 9.) { big = 1.; // the big ones are marbled with every colour that went into them
    vec2 q = vB.xy * vec2(1.5, 1.1) + vec2(vK.w * 3.7, -uTime * .10); q += 1.1 * vec2(noise(q * 1.3 + 3.), noise(q * 1.3 + 17. + uTime * .05)); float b = noise(q * 1.6) * 9. + noise(q * 4.) * .9 + vB.z * 1.5 + vK.w * 2., f = fract(b), w = fwidth(b) + .02; int i = int(floor(b)); K = mix(uPack[i & 7].rgb, uPack[(i + 1) & 7].rgb, smoothstep(1. - w, 1., f)); K *= mix(.12, 1., smoothstep(.0, .05 + w, abs(f - .1) - .02)) * (.8 + .35 * f); }
  else K *= .92 + .22 * sin(vB.y * 7. + vB.x * 5. + vK.w * 50. + 2. * sin(vB.y * 4. - vB.x * 6. + uTime * .9));
  vec3 base = .96 * exp(-K); vec3 under = .85 * exp(-textureLod(uDye, vW.xz / P, 5.).rgb * .7);
  float nl = dot(N, S), lit = mix(vLit, 1., clamp(big, 0., 1.)), nv = max(dot(N, V), 0.), fr = .045 + .955 * pow(1. - nv, 5.);
  float in_ = .55 + .45 * smoothstep(-.2, .5, N.y);
  vec3 col = base * (uSunCol * max((nl + .25) / 1.25, 0.) * lit + uSkyCol * (.5 + .5 * N.y) + (uSunCol * .42 * lit + .12) * under * (.5 - .5 * N.y));
  // sun shining through the thin parts
  col += base * base * uSunCol * lit * (.75 * pow(max(dot(-V, S), 0.), 3.) * (1. - nv * .6) + .18 * max(-nl, 0.));
  vec3 R = reflect(-V, N), H = normalize(V + S); float w = .5 + .5 * smoothstep(.2, .9, sky(R).b); col += around(R, under * (.45 + .4 * lit)) * fr * .85 * in_ + uSunCol * lit * (min(ggx(max(dot(N, H), 0.), .17), 60.) * .045 + .02 * pow(max(dot(N, H), 0.), 24.)) * smoothstep(-.05, .2, nl);
  // two windows, so that wet paint has something to shine with
  vec2 r = vec2(dot(R, uRight), dot(R, uUp)); float w1 = smoothstep(.0, .05, .20 - abs(r.x + .52)) * smoothstep(.0, .05, .30 - abs(r.y - .44)) * (.55 + .45 * smoothstep(.012, .03, abs(r.x + .52))), w2 = smoothstep(.0, .06, .07 - abs(r.x - .74)) * smoothstep(.0, .1, .42 - abs(r.y - .1)); col += (w1 * .62 + w2 * .38) * (.35 + .65 * lit) * (uSunCol + uSkyCol) * .36;
  o = vec4(haze(col, vW), 1); }`;
export const cast_V = `
${RUNNER}
flat out vec4 vK; out float vD; uniform mat4 uShadowM; uniform vec3 uSunDir;
void main() { vec3 p, n; figure(p, n); vK = i2; vec4 s = uShadowM * vec4(p, 1); vD = s.z; gl_Position = vec4(s.xy * 2. - 1., -s.z * .002, 1); }`;
export const cast_F = `flat in vec4 vK; in float vD; out vec4 o; void main() { o = vec4(vK.w > 9. ? vec3(.42, .4, .5) : .08 + .72 * exp(-vK.rgb * .8), vD); }`;

/* ---- the paint on the ground ---- */
export const full_V = FULL;
export const dye_F = `
in vec2 vUv; out vec4 o; uniform sampler2D uDye, uVel; uniform vec4 uStep; // seconds, fading, drying, downhill
${LAND}
void main() {
  vec4 c = texelFetch(uDye, ivec2(gl_FragCoord.xy), 0); float w = max(c.a, textureLod(uDye, vUv, 2.).a); o = c;
  if (w > .03) { vec2 g = textureLod(uLand, vUv, 0.).yz + moving(vUv * P).yz; vec2 v = (texture(uVel, vUv).xy - g * uStep.w / (1. + .35 * dot(g, g))) * smoothstep(.03, .45, w); vec2 d = v * uStep.x; if (dot(d, d) > 1e-6) { // looking back along the flow blurs a little every time, so sharpen by as much, never past what the neighbours have
      vec2 u = vUv - d / P; float e = 1. / float(textureSize(uDye, 0).x); vec4 m = textureLod(uDye, u, 0.), a = textureLod(uDye, u + vec2(e, 0), 0.), b = textureLod(uDye, u - vec2(e, 0), 0.), f = textureLod(uDye, u + vec2(0, e), 0.), h = textureLod(uDye, u - vec2(0, e), 0.);
      o = clamp(m + .13 * (m - .25 * (a + b + f + h)), min(m, min(min(a, b), min(f, h))), max(m, max(max(a, b), max(f, h)))); } }
  o.a *= exp(-uStep.x * uStep.z); o.rgb *= exp(-uStep.x * uStep.y * (1. - .8 * o.a)); }`;
export const stamp_V = `
layout(location = 0) in vec4 i0; layout(location = 1) in vec4 i1; layout(location = 2) in vec4 i2; out vec2 vQ; flat out vec4 vK, vS; // place, size, direction; dye, strength; length, seed, kind
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vQ = q; vK = i1; vS = i2; vec2 d = vec2(sin(i0.w), cos(i0.w)); vec2 p = i0.xy + (vec2(d.y, -d.x) * q.x + d * q.y * i2.x) * i0.z; gl_Position = vec4(p / ${P}. * 2. - 1., 0, 1); }`;
export const stamp_F = `
in vec2 vQ; flat in vec4 vK, vS; out vec4 o; ${NOISE}
void main() { // a splat: a blob with arms, and drops beyond the ends of them
  float r = length(vQ), a = atan(vQ.x, vQ.y), s = vS.y * 91.; float arm = noise(vec2(a * 2.6 + s, s)) * .5 + noise(vec2(a * 6. + s, 3. + s)) * .5, k;
  if (vS.z < .5) { float e = .30 + .62 * pow(arm, 2.2) ; k = smoothstep(e, e - .16, r); vec2 c = floor(vQ * 5. + s), f = fract(vQ * 5. + s) - .5; float h = hash(c); k = max(k, step(.62, h) * smoothstep(.36 * h * (1.1 - r), .1 * h * (1.1 - r), length(f + .2 * (h - .8))) * step(r, .95)); }
  else k = smoothstep(1., .55, r + .25 * (arm - .5));
  k *= vK.a; if (k < .01) discard; o = vec4(vK.rgb * (.92 + .16 * noise(vQ * 4. + s)), k); }`;
export const push_V = `
layout(location = 0) in vec4 i0; layout(location = 1) in vec4 i1; out vec2 vQ; flat out vec4 vP;
void main() { vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vQ = q; vP = i1; gl_Position = vec4((i0.xy + q * i0.z) / ${P}. * 2. - 1., 0, 1); }`;
export const push_F = `in vec2 vQ; flat in vec4 vP; out vec4 o; void main() { float k = max(1. - dot(vQ, vQ), 0.); o = vec4((vP.xy + vQ * vP.z) * k * k, 0, 0); }`;
export const swirl_F = `in vec2 vUv; out vec4 o; uniform sampler2D uVel; uniform vec4 uStep; void main() { vec2 v = texture(uVel, vUv).xy; v = texture(uVel, vUv - v * uStep.x / ${P}.).xy * exp(-uStep.x * uStep.y); o = vec4(clamp(v, -14., 14.), 0, 0); }`;
export const press_F = `
in vec2 vUv; out vec4 o; uniform sampler2D uVel, uPress; void main() { vec2 e = 1. / vec2(textureSize(uVel, 0)); vec2 x = vec2(e.x, 0), y = vec2(0, e.y);
  float d = .5 * (texture(uVel, vUv + x).x - texture(uVel, vUv - x).x + texture(uVel, vUv + y).y - texture(uVel, vUv - y).y);
  o = vec4((texture(uPress, vUv + x).x + texture(uPress, vUv - x).x + texture(uPress, vUv + y).x + texture(uPress, vUv - y).x - d) * .25, 0, 0, 0); }`;
export const calm_F = `
in vec2 vUv; out vec4 o; uniform sampler2D uVel, uPress; void main() { vec2 e = 1. / vec2(textureSize(uVel, 0)); vec2 x = vec2(e.x, 0), y = vec2(0, e.y);
  o = vec4(texture(uVel, vUv).xy - .5 * vec2(texture(uPress, vUv + x).x - texture(uPress, vUv - x).x, texture(uPress, vUv + y).x - texture(uPress, vUv - y).x), 0, 0); }`;

/* ---- cloth ---- */
export const weave_F = `
in vec2 vUv; out vec4 o; ${NOISE}
float n8(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 m = vec2(64); return mix(mix(hash(mod(i, m)), hash(mod(i + vec2(1, 0), m)), f.x), mix(hash(mod(i + vec2(0, 1), m)), hash(mod(i + 1., m)), f.x), f.y); }
float high(vec2 p) { vec2 t = p * 8., c = floor(t), f = fract(t) - .5; float s = mod(c.x + c.y, 2.); if (s > .5) { f = f.yx; t = t.yx; } // plain weave: over one, under one
  float side = sqrt(max(0., 1. - 3.4 * f.x * f.x)), over = .55 + .45 * cos(f.y * 3.1416); return side * over + .10 * n8(vec2(fract(p.x) * 64., fract(p.y) * 64.)) + .05 * sin((f.x * 3. + f.y * 1.6) * 12.); }
void main() { float e = 1. / 512., h = high(vUv); vec2 g = vec2(high(vUv + vec2(e, 0)) - h, high(vUv + vec2(0, e)) - h) / e * .035; o = vec4(-g * .5 + .5, .5 + .5 * smoothstep(-.1, .8, h), 1); }`;
/* A shirt's worth of tie-dye: from the land, or from a packet. */
export const shirt_F = `
in vec2 vUv; out vec4 o; uniform sampler2D uDye; uniform vec4 uPack[8]; uniform float uFrom;
${NOISE}${TIE}
#define P ${P}.
void main() {
  vec2 q = (vUv - vec2(.5, .56)) * vec2(.9, .8) * 2.2; float bare; vec4 z = tie(q, bare); vec3 K;
  if (uFrom < .5) K = vivid(textureLod(uDye, z.xy / P, 4.3).rgb) * 1.1;
  else { float n = uFrom, t = uTie2.w > .5 ? z.z * 5.2 + .4 * noise(q * 5.) : (z.w + z.z * 1.2 + 24.); t = mod(t, n); float i = floor(t), f = smoothstep(.72, 1., fract(t) + .2 * (noise(q * 24.) - .5)); K = mix(uPack[int(i)].rgb, uPack[int(mod(i + 1., n))].rgb, f); K *= .72 + .5 * noise(vec2(z.w * 7. + q.x * 9., q.y * 9.)); }
  float grain = fbm(q * 30.); K *= mix(.12, 1., clamp(bare + .25 * (grain - .5), 0., 1.)) * (.86 + .28 * grain); o = vec4(K, 0); }`;
/* Rain: the pattern lets go of the shirt, thread by thread, and runs down it. */
export const rinse_F = `
in vec2 vUv; out vec4 o; uniform sampler2D uShirt; uniform vec4 uStep; ${NOISE} // seconds, how hard it rains, time
void main() { float x = vUv.x, n = noise(vec2(x * 23., uStep.z * .15)) * .55 + noise(vec2(x * 71., 4.)) * .45, front = uStep.y * 1.5 - .25 + .28 * n; // vUv.y is 0 at the hem
  float go = smoothstep(-.02, .1, front - (1. - vUv.y) * .8), v = go * (.05 + .3 * n * n) * uStep.y; float side = (noise(vec2(x * 40., vUv.y * 14.)) - .5) * .012 * go;
  vec2 q = vec2(x + side * uStep.x * 2., vUv.y + v * uStep.x); vec4 c = textureLod(uShirt, q, 0.); if (q.y > 1.) c.rgb = vec3(0); c.rgb *= exp(-uStep.x * go * .10 * uStep.y); c.a = min(1., c.a + uStep.x * .25 * uStep.y); o = c; }`;
export const cloth_V = `
layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aU; uniform mat4 uVP; out vec3 vW, vN; out vec3 vU;
uniform vec4 uAt[144]; uniform float uTime; flat out vec4 vI;
void main() { vec4 at = uAt[gl_InstanceID]; vec3 p = aP, n = aN; if (at.w < 0.) { p.x = -p.x; n.x = -n.x; } vW = p + at.xyz; vN = n; vU = aU; vI = vec4(floor(abs(at.w)) - 1., fract(abs(at.w)), at.w, 0); if (gl_InstanceID > 0 || abs(at.w - 1.5) > .001) { float k = (46. - p.y) * .05, a = uTime * 1.7 + vI.y * 40.; vW.z += k * k * 1.4 * sin(a + p.y * .12 + p.x * .1); vW.x += k * k * .5 * sin(a * .7 + 1.); } gl_Position = uVP * vec4(vW, 1); }`;
export const cloth_F = `
in vec3 vW, vN, vU; flat in vec4 vI; out vec4 o; uniform sampler2D uShirt, uTee, uWeave; uniform sampler2DArray uRack; uniform float uMain, uRain, uSoak;
${NOISE}${LIGHT}
void main() { // vU: place on the pattern, and whether this is the front (1) or the back (0)
  vec2 u = vU.xy; float cut = texture(uTee, vec2(u.x / 1.05 + .5, u.y / .95 + .05)).x, front = vU.z, neck = length((u - vec2(0, front > .5 ? -.035 : -.055)) / vec2(.108, front > .5 ? .135 : .085)) - 1.; float hole = neck * .09; float d = max(cut, -hole); float px = fwidth(d) + 1e-5; if (d > px * .5) discard;
  vec2 s = vec2(u.x / .9 + .5, 1. - (u.y + .02) / .8); vec4 A, B; if (uMain > .5) { A = texture(uShirt, s); B = texture(uShirt, vec2(1. - s.x, s.y)); } else { float n = noise(vec2(s.x * 23. + vI.y * 90., 2.)) * .6 + noise(vec2(s.x * 71., vI.y * 50.)) * .4, go = uSoak > 0. ? smoothstep(-.05, .25, uSoak * 1.5 - .25 + .28 * n - (1. - s.y) * .8) : 0.; s.y += go * uSoak * (.15 + .7 * n * n); A = texture(uRack, vec3(s, vI.x)); A.rgb *= step(s.y, 1.) * (1. - .5 * go * uSoak); B = A; }
  bool lining = dot(vN, uEye - vW) < 0.; vec3 K = A.rgb * (lining ? .75 : 1.), V = normalize(uEye - vW), N = normalize(vN), S = uSunDir; if (dot(N, V) < 0.) N = -N;
  vec4 w = texture(uWeave, u * 46.); vec2 wn = w.xy * 2. - 1.; N = normalize(N + vec3(wn.x, wn.y, 0) * .35); float wet = A.a;
  // seams: the hem, the cuffs, the shoulders and the ribbed collar
  float seam = 0., stitch = 0.; if (u.y > .6) { seam = smoothstep(.0245, .0235, .72 - u.y); stitch = smoothstep(.0014, .0006, abs(.72 - u.y - .0225)) * step(.4, fract(u.x * 110.)); } float cuff = -cut; if (abs(u.x) > .3) { seam = max(seam, smoothstep(.0205, .0195, cuff) * step(.1, u.y)); stitch = max(stitch, smoothstep(.0014, .0006, abs(cuff - .0185)) * step(.4, fract(u.y * 110.))); }
  float rib = smoothstep(.024, .0225, hole); seam = max(seam, rib); float ribs = rib * (.5 + .5 * sin(atan(u.x, u.y + .04) * 190.));
  float sl = smoothstep(.0016, .0008, abs(abs(u.x) - .262 + .02 * sin(u.y * 9.))) * step(u.y, .225); seam = max(seam, sl * .8);
  vec3 cloth = vec3(.94, .93, .91), c = cloth * exp(-K * (1. + .25 * wet)); float nl = dot(N, S), thick = 1.15 + .9 * seam + .35 * ribs;
  float slant = .35 + .65 * abs(nl); vec3 through = exp(-(K * .9 + B.rgb * .45) * thick / slant * .8) * exp(-.32 * thick / slant);
  vec3 col = c * (uSkyCol * (.62 + .38 * N.y) * (1. - .18 * ribs) * (.8 + .2 * w.z) + uSunCol * max(nl, 0.) * .95 + .16);
  col += uSunCol * through * smoothstep(.15, -.35, nl) * .95 * (.88 + .12 * w.z); col += through * sky(-V) * .22; col = mix(col, vec3(.93, .92, .88) * (.5 + .5 * uSkyCol), stitch * .55);
  col *= 1. - .16 * seam; vec3 H = normalize(V + S); col += wet * uRain * (.04 + .96 * pow(1. - max(dot(N, V), 0.), 5.)) * sky(reflect(-V, N)) * .35;
  o = vec4(haze(col, vW), 1); }`;
export const prop_V = `layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec3 aC; uniform mat4 uVP; uniform vec4 uMove; out vec3 vW, vN, vC; void main() { vW = aP + uMove.xyz; vN = aN; vC = aC; gl_Position = uVP * vec4(vW, 1); }`;
export const prop_F = `in vec3 vW, vN, vC; out vec4 o; ${NOISE}${LIGHT} void main() { vec3 N = normalize(vN), V = normalize(uEye - vW); float g = vC.x > .5 ? noise(vec2(vW.x * 3., vW.y * .35) * vec2(6, 1)) : .5 + .5 * sin((vW.x * 5. + vW.y * 3.)); vec3 c = vC * (.8 + .35 * g); c *= uSunCol * max(dot(N, uSunDir), 0.) + uSkyCol * (.6 + .4 * N.y) + .15; o = vec4(haze(c, vW), 1); }`;
export const label_V = `layout(location = 0) in vec3 aP; layout(location = 1) in vec3 aN; layout(location = 2) in vec2 aU; uniform mat4 uVP; out vec3 vW, vN; out vec2 vU; void main() { vW = aP; vN = aN; vU = aU; gl_Position = uVP * vec4(aP, 1); gl_Position.z -= .0012 * gl_Position.w; }`;
export const label_F = `
in vec3 vW, vN; in vec2 vU; out vec4 o; uniform sampler2D uText; ${NOISE}${LIGHT}
void main() { vec3 N = normalize(vN), V = normalize(uEye - vW), S = uSunDir; if (dot(N, V) < 0.) N = -N; vec4 t = texture(uText, vU); vec2 th = vU * vec2(230, 330); float f = smoothstep(.9, .2, fwidth(th.x)); // woven satin: every line of the lettering is made of threads
  float weft = .5 + .5 * sin(th.y * 6.2832), warp = .5 + .5 * sin(th.x * 6.2832 + 3.14 * floor(th.y)); vec3 c = t.rgb * (1. - f * .16 * weft); N = normalize(N + vec3(.10 * (warp - .5), .22 * cos(th.y * 6.2832), 0) * f);
  float nl = dot(N, S); vec3 col = c * (uSkyCol * (.66 + .3 * N.y) + uSunCol * max(nl, 0.) + .2) + c * uSunCol * .42 * max(-nl, 0.); vec3 H = normalize(V + S); float sh = 1. - pow(abs(dot(H, vec3(1, 0, 0))), 2.); col += (uSkyCol * .10 * pow(max(sh, 0.), 9.) + pow(max(dot(reflect(-V, N), vec3(.1, .6, .75)), 0.), 6.) * .10) * (.15 + .85 * t.g); o = vec4(col, 1); }`;

/* ---- the sky, which is also cloth ---- */
export const sky_F = `
in vec2 vUv; out vec4 o; uniform vec4 uCamX, uCamY, uCamZ, uHeaven; uniform sampler2D uDye; ${NOISE}${LIGHT}${TIE}
void main() { // uHeaven: how far the dye has spread, how strong, turn
  vec2 q = vUv * 2. - 1.; vec3 d = normalize(uCamX.xyz * q.x + uCamY.xyz * q.y - uCamZ.xyz); vec3 c = sky(vec3(d.x, max(d.y, 0.), d.z));
  vec3 S = uSunDir; float s = max(dot(d, S), 0.); vec3 disc = uSunCol * (1.6 * smoothstep(.99935, .9996, s) + .5 * pow(s, 900.));
  if (uHeaven.y > .002) { vec3 x = normalize(cross(vec3(0, 1, 0), S)), y = cross(S, x); vec2 a = vec2(dot(d, x), dot(d, y)); float r = acos(clamp(dot(d, S), -1., 1.)); a = a / (length(a) + 1e-4) * r; float z = uHeaven.z; a = mat2(cos(z), sin(z), -sin(z), cos(z)) * a; float bare; vec4 t = tie(a * .8, bare);
    float edge = uHeaven.x * (1. + .28 * (noise(vec2(atan(a.y, a.x) * 5., 2.)) - .5) + .14 * (noise(vec2(atan(a.y, a.x) * 23., 7.)) - .5)) - r, on = smoothstep(-.02, .22, edge); vec3 K = textureLod(uDye, t.xy / 96., 2.2).rgb; K *= mix(.2, 1., bare) * on * uHeaven.y; K += .5 * smoothstep(.1, .0, abs(edge - .02)) * K;
    float pleat = .5 + .5 * cos((atan(a.y, a.x) + uTie.x * log(r + .07)) * uTie.y); c *= exp(-K * .95) * (1. - .10 * on * uHeaven.y * pleat); disc *= 1.; }
  o = vec4(c + disc, 1); }`;

/* ---- the lens ---- */
export const down_F = `in vec2 vUv; out vec4 o; uniform sampler2D uPic; uniform vec4 uCut; void main() { vec2 e = .5 / vec2(textureSize(uPic, 0)); vec3 c = vec3(0); for (int i = 0; i < 4; i++) { vec3 t = textureLod(uPic, vUv + e * (vec2(i & 1, i >> 1) * 2. - 1.) * uCut.y, 0.).rgb; t = min(t, 8.); t *= smoothstep(uCut.x, uCut.x + .6, max(t.r, max(t.g, t.b))) * step(.001, uCut.x) + step(uCut.x, .001); c += t; } o = vec4(c * .25, 1); }`;
export const up_F = `in vec2 vUv; out vec4 o; uniform sampler2D uPic; void main() { vec2 e = 1. / vec2(textureSize(uPic, 0)); vec3 c = textureLod(uPic, vUv, 0.).rgb * 4.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; c += textureLod(uPic, vUv + d * e, 0.).rgb * 2. + textureLod(uPic, vUv + (i < 2 ? vec2(d.x, 0) : vec2(0, d.x)) * e * 1.6, 0.).rgb; } o = vec4(c / 16., 1); }`;
/* Shallow focus: at this scale a lens could only keep a hand's breadth sharp. */
export const soft_F = `
in vec2 vUv; out vec4 o; uniform sampler2D uPic, uDepth; uniform vec4 uFocus; ${NOISE} // distance, strength, near, far
float coc(vec2 u) { float z = textureLod(uDepth, u, 0.).x; z = uFocus.z * uFocus.w / (uFocus.w - z * (uFocus.w - uFocus.z)); return clamp((1. / uFocus.x - 1. / z) * uFocus.y, -1., 1.); }
void main() { vec2 px = 1. / vec2(textureSize(uPic, 0)); float c0 = coc(vUv), most = 0.; vec3 s = min(textureLod(uPic, vUv, 0.).rgb, 6.); float n = 1.; float a = 6.28 * hash(gl_FragCoord.xy);
  for (int i = 0; i < 14; i++) { float r = sqrt((float(i) + .5) / 14.); vec2 u = vUv + vec2(cos(a), sin(a)) * r * 9. * px; a += 2.399963; float c = coc(u), k = smoothstep(r * .9 - .15, r * .9 + .15, c > c0 + .05 ? min(abs(c), abs(c0) + .15) : abs(c)); most = max(most, c < 0. ? abs(c) * step(r, abs(c) + .1) : 0.); s += min(textureLod(uPic, u, 0.).rgb, 6.) * k; n += k; }
  o = vec4(s / n, max(abs(c0), most)); }`;
export const post_F = `
in vec2 vUv; out vec4 o; uniform sampler2D uPic, uSoft, uGlow, uHeld; uniform vec4 uTone, uSay; ${NOISE} // exposure, white-out, grain, focus on
void main() { vec4 s = textureLod(uSoft, vUv, 0.); vec3 c = textureLod(uPic, vUv, 0.).rgb; c = mix(c, s.rgb, smoothstep(.10, .34, s.a) * uTone.w); if (uSay.x > 0.) c = mix(c, textureLod(uHeld, vUv, 0.).rgb, uSay.x); c += textureLod(uGlow, vUv, 0.).rgb * .10;
  vec2 q = vUv - .5; c *= uTone.x * (1. - .34 * dot(q, q)); c = c / pow(1. + pow(c, vec3(3.6)), vec3(1. / 3.6)); c = mix(c, c * c * (3. - 2. * c), .38); float l = dot(c, vec3(.25, .65, .1)); c = max(mix(vec3(l), c, 1.12), 0.);
  c = mix(c, vec3(.975, .972, .965), uTone.y); c = pow(c, vec3(1. / 2.2)); c += (hash(gl_FragCoord.xy + uTone.z) - .5) * .018; o = vec4(c, 1); }`;
