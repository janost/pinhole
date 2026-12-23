// All GLSL. The world is in metres: x east, y up, z south, with the river at zero.
export const VH = 1.25;   // buildings are drawn a little taller than they are, and hills more so
export const EXT = 4608, EXTO = 14000;

const FRAME = `
uniform mat4 uVP; uniform vec3 uEye; uniform float uYear, uT, uNight, uExt, uExtO;
uniform sampler2D uHeight, uHeightO, uRiver, uNoise;
const float PI = 3.14159265;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash1(float n) { return fract(sin(n * 12.9898) * 43758.547); }
float riverAt(vec2 p) { return (textureLod(uRiver, p / (2. * uExt) + .5, 0.).r - .5) * 256.; }   // metres from the bank, negative in the water
float ground(vec2 p) {
  vec2 q = abs(p) / uExt; float e = max(q.x, q.y);
  float o = textureLod(uHeightO, p / (2. * uExtO) + .5, 0.).r;
  float h = e < .97 ? mix(textureLod(uHeight, p / (2. * uExt) + .5, 0.).r, o, smoothstep(.85, .97, e)) : o;
  h = (h - 7.) * 2.1;
  if (e < 1.) h = mix(max(h, 5.), h, smoothstep(.8, 1., e)) * smoothstep(-4., 60., riverAt(p));
  return max(h, 0.);
}`;

const SKY = `
uniform vec3 uSunPos, uZen, uHor, uGlow, uDir, uCol;
vec3 sky(vec3 d) {
  float up = max(d.y, 0.), mu = max(dot(d, uSunPos), 0.);
  vec3 c = mix(uHor, uZen, 1. - exp(-up * 4.2));
  float low = exp(-up * 5.);
  c += uGlow * (pow(mu, 6.) * .30 * low + pow(mu, 40.) * .35 * mix(1., low, .5) + pow(mu, 400.) * .6);
  return c;
}
uniform float uMist;
vec3 haze(vec3 c, vec3 p) {
  vec3 v = p - uEye; float d = length(v); v /= d;
  vec3 s = sky(normalize(vec3(v.x, .03, v.z)));
  c = mix(c, s, 1. - exp(-d * vec3(.000034, .000045, .000070)));
  // mist lies along the river before the sun gets to it
  float m = uMist * exp(-max(p.y, 0.) * .055) * (1. - exp(-d * .0011));
  if (m > .002) { m *= .35 + 1.1 * texture(uNoise, p.xz * .00042 + uT * vec2(.0016, .0007)).r * texture(uNoise, p.xz * .0013 - uT * .002).g * 2.; c = mix(c, s * 1.05 + uCol * .035, clamp(m, 0., .82)); }
  return c;
}`;

const LIT = `
uniform sampler2DShadow uShadow0, uShadow1; uniform mat4 uSM0, uSM1;
uniform sampler2D uOcc, uClouds; uniform float uExtOcc; uniform vec2 uDrift;
uniform vec4 uLamp;      // colour of the street lighting, and how much of it
uniform vec4 uFire;      // the first campfire: where, and how bright
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float shadow(vec3 p, vec3 n) {
  float r = ign(gl_FragCoord.xy) * 6.283, s = sin(r), c = cos(r); mat2 R = mat2(c, s, -s, c);
  vec4 q = uSM0 * vec4(p + n * 1.2, 1.); vec3 a = q.xyz * .5 + .5;
  vec2 e = abs(a.xy - .5);
  if (max(e.x, e.y) < .49) {
    float o = 0., t = 1.25 / float(textureSize(uShadow0, 0).x);
    o += texture(uShadow0, vec3(a.xy + R * vec2(.35, .1) * t, a.z)); o += texture(uShadow0, vec3(a.xy + R * vec2(-.7, .5) * t, a.z));
    o += texture(uShadow0, vec3(a.xy + R * vec2(.2, -.95) * t, a.z)); o += texture(uShadow0, vec3(a.xy + R * vec2(-.3, -.5) * t, a.z));
    return o * .25;
  }
  q = uSM1 * vec4(p + n * 3., 1.); a = q.xyz * .5 + .5; e = abs(a.xy - .5); float m = max(e.x, e.y);
  if (m < .495) return mix(texture(uShadow1, a), .82, smoothstep(.40, .495, m));
  return .82;
}
float cloudShade(vec3 p) { return texture(uClouds, (p.xz - uDir.xz / max(uDir.y, .16) * 420.) / 9000. + uDrift).r; }
float openSky(vec3 p, float up) {                                  // how much sky the ground sees between the houses
  vec2 q = p.xz / (2. * uExtOcc) + .5;
  if (min(min(q.x, q.y), min(1. - q.x, 1. - q.y)) < 0.) return 1.;
  float h = (textureLod(uOcc, q, 1.5).r * 1.4 + textureLod(uOcc, q, 3.).r) * 42.;
  return 1. / (1. + max(0., h - up) * .075);
}
vec3 light(vec3 alb, vec3 n, vec3 p, float ao, float sh) {
  float nl = max(dot(n, uDir), 0.);
  vec3 amb = mix(uHor * .45 + uGlow * .08, uZen * 1.05 + uHor * .30, n.y * .5 + .5) + uCol * .032 * (1. - n.y * .5);
  vec3 c = alb * (uCol * .32 * nl * sh + amb * ao);
  if (uFire.w > 0.) { vec3 f = uFire.xyz - p; float d2 = dot(f, f); c += alb * vec3(2.6, .95, .24) * uFire.w * max(dot(n, f / sqrt(d2)) * .75 + .25, 0.) / (1. + d2 * .0016); }
  return c;
}`;

// ---------------------------------------------------------------- ordinary buildings
export const cityVS = `
layout(location=0) in vec4 aV; layout(location=1) in ivec2 iPos; layout(location=2) in uvec4 iDim; layout(location=3) in ivec2 iLife; layout(location=4) in uvec4 iSty;
${FRAME}
uniform float uUnit, uSlow;
out vec3 vP; flat out vec3 vN; out vec3 vUV; flat out vec4 vS; flat out vec4 vLife;
void main() {
  float birth = float(iLife.x), death = float(iLife.y), ruin = float(iSty.z), seed = float(iSty.y) / 255., st = float(iSty.x);
  float gone = death + (ruin > 254.5 ? 9. : ruin > .5 ? ruin * 4. : 7.);
  gl_Position = vec4(2., 2., 2., 1.); vP = vec3(0.); vN = vec3(0., 1., 0.); vUV = vec3(0.); vS = vec4(0.); vLife = vec4(0.);
  if (uYear < birth || uYear > gone) return;
  float w = float(iDim.x) * .5, d = float(iDim.y) * .5, a = float(iDim.z) / 256. * PI, h = float(iDim.w) * .25 * ${VH};
  if (w < d) { float t = w; w = d; d = t; a += PI * .5; }
  vec2 c = vec2(float(iPos.x), -float(iPos.y)) * uUnit, U = vec2(cos(a), -sin(a)), V = vec2(-sin(a), -cos(a));
  // going up: walls first, then the roof lands on top
  float t = (uYear - birth) / (uSlow * (.7 + seed)), up = clamp(t * 1.35, 0., 1.), lid = clamp((t - .7) * 3.3, 0., 1.);
  up = 1. - pow(1. - up, 3.); lid = lid <= 0. ? 0. : 1. + 1.7 * pow(lid - 1., 3.) + .7 * pow(lid - 1., 2.);
  float q = (uYear - death) / (ruin > 254.5 ? 9. : ruin > .5 ? 38. : 7.), age = 0.;
  if (ruin > 254.5) q = (q - .62 * smoothstep(.25, .75, textureLod(uNoise, c * .0011, 0.).r) - .12 * seed) / .38;
  if (q > 0.) {
    if (ruin > 254.5) { up *= 1. - .8 * smoothstep(.35, 1., q); lid *= 1. - smoothstep(.2, .5, q); }
    else if (ruin > .5) { age = clamp(q, 0., 1.); lid *= 1. - smoothstep(.05, .3, q - seed * .3); up *= mix(1., .22 + .3 * seed, smoothstep(.1, 1., q)); up *= 1. - smoothstep(.7, 1., (uYear - death) / (ruin * 4.)); }
    else up *= 1. - smoothstep(0., 1., q);
  }
  float tower = step(2.4 * w, h);
  float pitch = st < .5 ? 1.05 : st < 1.5 ? .40 : st < 2.5 ? .36 : st < 3.5 ? .46 : st < 4.5 ? .34 : st < 5.5 ? .26 : st < 6.5 ? .06 : .14;
  float hip = st < .5 ? 1.6 : st < 2.5 ? (seed < .6 ? 0. : 1.) : st < 3.5 ? .0 : st < 6.5 ? 1. : 0.;
  if (tower > .5) { pitch = .05; hip = 1.; }
  if (st < .5) lid = lid * .999 + .001;
  float rh = d * .5 * pitch * lid * ${VH}, inset = min(d * .5 * hip, w * .5), eave = (st > 5.5 ? .0 : .55) * step(.01, lid);
  float lev = aV.y, face = aV.w; vec2 uv = vec2(aV.x * w * .5, aV.z * d * .5);
  vec3 n;
  if (face < .5) n = vec3(0., 0., 1.); else if (face < 1.5) n = vec3(0., 0., -1.); else if (face < 2.5) n = vec3(1., 0., 0.); else if (face < 3.5) n = vec3(-1., 0., 0.);
  else { float sl = rh / (d * .5 + eave); if (face < 4.5) n = normalize(vec3(0., 1., sl)); else if (face < 5.5) n = normalize(vec3(0., 1., -sl)); else n = normalize(vec3((face < 6.5 ? 1. : -1.) * rh, max(inset, .001), 0.)); }
  float y = lev < .5 ? 0. : h * up;
  if (face > 3.5) { if (lev < 1.5) { uv += sign(uv) * eave; y -= eave * pitch; } else { uv = vec2(aV.x * max(w * .5 - inset, 0.), 0.); y += rh; } }
  float g = ground(c);
  vec2 P = c + U * uv.x + V * uv.y;
  vP = vec3(P.x, g + (lev < .5 ? -9. : y), P.y);
  vec2 nh = U * n.x + V * n.z; vN = vec3(nh.x, n.y, nh.y);
  vUV = vec3(face < 1.5 ? aV.x * w * .5 : face < 3.5 ? aV.z * d * .5 : face < 5.5 ? uv.x : uv.y, vP.y - g, face < 1.5 ? w : face < 3.5 ? d : 0.);
  vS = vec4(st + tower * .25, seed, h, face); vLife = vec4(1. - clamp(t, 0., 1.), ruin > 254.5 && q > 0. ? clamp(q, .001, 1.) : 0., age, h * up);
  gl_Position = uVP * vec4(vP, 1.);
}`;

export const cityFS = `
in vec3 vP; flat in vec3 vN; in vec3 vUV; flat in vec4 vS; flat in vec4 vLife; out vec4 O;
${FRAME}${SKY}${LIT}
uniform vec4 uWin;     // light in the windows: colour, and the share of them that are lit
uniform sampler2D uMap;
void main() {
  float st = floor(vS.x), tower = fract(vS.x) * 4., seed = vS.y, h = vS.z, face = vS.w, k = hash1(seed * 91.7 + st), k2 = hash1(seed * 37.1 + 4.);
  vec3 wall, roof = mix(vec3(.42, .19, .10), vec3(.54, .30, .17), k), n = vN; float dist = length(vP - uEye);
  if (st < .5) { wall = vec3(.30, .22, .14); roof = mix(vec3(.38, .29, .15), vec3(.27, .20, .11), k); }
  else if (st < 1.5) wall = mix(mix(vec3(.46, .29, .18), vec3(.56, .43, .28), k), vec3(.62, .50, .38), step(.7, k2));
  else if (st < 2.5) { wall = k < .30 ? vec3(.58, .32, .20) : k < .52 ? vec3(.74, .55, .36) : mix(vec3(.78, .70, .58), vec3(.90, .86, .78), k2); roof = mix(vec3(.55, .25, .13), vec3(.66, .38, .22), k2);
    // brick, until Augustus: the marble starts at the Forum and works outwards
    wall = mix(mix(vec3(.50, .29, .19), vec3(.56, .42, .28), k2), wall, smoothstep(0., 10., uYear + 19. - length(vP.xz - vec2(150., 230.)) * .042 - seed * 14.)); }
  else if (st < 3.5) { wall = mix(vec3(.40, .30, .20), vec3(.56, .43, .29), k); roof = mix(vec3(.44, .25, .15), vec3(.58, .37, .23), k2); }
  else if (st < 4.5) wall = k < .35 ? vec3(.80, .52, .26) : k < .6 ? vec3(.76, .42, .24) : k < .8 ? vec3(.84, .68, .46) : mix(vec3(.72, .38, .28), vec3(.86, .78, .64), k2);
  else if (st < 5.5) wall = k < .4 ? vec3(.80, .66, .44) : k < .7 ? vec3(.74, .54, .34) : vec3(.82, .76, .62);
  else if (st < 6.5) { wall = k < .35 ? vec3(.80, .72, .58) : k < .6 ? vec3(.74, .56, .42) : k < .85 ? vec3(.82, .80, .74) : vec3(.62, .40, .28); roof = mix(vec3(.46, .42, .38), vec3(.56, .40, .30), step(.45, k2)); }
  else { wall = vec3(.62, .60, .56); roof = mix(vec3(.45, .46, .46), vec3(.56, .42, .34), step(.6, k)); }
  vec3 em = vec3(0.), alb; float ao = 1.;
  if (face < 3.5) {
    // y is metres above the street
    float y = vUV.y, W = vUV.z, fl = st > 4.5 ? 4.1 : st > 3.5 ? 5. : 3.9, bay = st < 3.5 ? 3.6 : 3.4;
    float nf = max(1., floor(h / fl)), nb = max(1., floor(W / bay)); fl = h / nf; bay = W / nb;
    vec2 g = vec2(vUV.x / bay + nb * .5, y / fl), id = floor(g), f = fract(g) - .5, px = max(fwidth(g), 1e-4);
    vec2 sz = st < 2.5 ? vec2(.17, .24) : st < 3.5 ? vec2(.14, .18) : st < 5.5 ? vec2(.17, .29) : vec2(.29, .24);
    if (id.y < .5 && st > 1.5) sz = vec2(.30, .36);
    vec2 a = smoothstep(sz + px * .5, sz - px * .5, abs(f + vec2(0., .02)));
    float fade = smoothstep(1.1, .35, max(px.x, px.y)), win = mix(sz.x * sz.y * 4., a.x * a.y, fade) * step(0., y);
    if (st < .5) win = step(abs(vUV.x), .8) * step(y, 2.7) * step(face, .5) * step(0., y);      // a hut has a door
    if (tower > .5) win *= step(.72, hash(id + seed * 50.));
    alb = wall * (.93 + .14 * hash(floor(vUV.xy * vec2(.5, 1.) + seed * 99.)) * fade);
    if (st > 3.5 && st < 5.5) { float co = smoothstep(.10, .02, abs(fract(g.y + .02) - .02) * step(.5, id.y)) * fade; alb = mix(alb, vec3(.80, .72, .60), co * .55); if (id.y < .5) alb *= vec3(.82, .80, .80); }
    if (st > 5.5 && st < 6.5) alb = mix(alb, alb * .72, step(.34, abs(f.y)) * fade * .8);        // balconies
    alb = mix(alb, alb * .10 + vec3(.01, .014, .02), win * .85);
    if (st > 3.5) alb = mix(alb, mix(vec3(.18, .26, .20), vec3(.34, .22, .14), step(.5, k2)), smoothstep(.02, .0, abs(abs(f.x) - sz.x - .06) - .045) * step(abs(f.y), sz.y) * step(.5, id.y) * fade * .8);   // shutters
    // from far off, whole groups of windows share a light, so the town still twinkles
    vec2 far = exp2(max(floor(log2(max(px * 1.4, 1e-3))), 0.)), gid = floor(g / far); float on = step(hash(gid + vec2(seed * 717., face * 13.)), uWin.w * (id.y < .5 ? 1.4 : 1.)), warm = hash(gid * 1.7 + seed * 31.);
    vec3 wc = uWin.rgb * mix(vec3(1.), uYear > 1960. && warm > .72 ? vec3(.55, .85, 1.6) : vec3(1.15, .85, .6), .55) * (.5 + warm);
    em += wc * win * (st < .5 ? 1.2 * step(.02, uWin.w) : on * (st < 3.5 ? .8 : 1.));
    ao = mix(.42, 1., smoothstep(-1., 15., y)) * mix(.8, 1., smoothstep(h + .5, h - 1.5, y));
    // light from the street climbs the walls
    float near = max(abs(vP.x), abs(vP.z)) < uExt ? textureLod(uMap, (vP.xz + n.xz * 7.) / (2. * uExt) + .5, 2.).g : .3;
    em += alb * uLamp.rgb * uLamp.w * exp(-max(y, 0.) * .17) * (.04 + .95 * near * near) * (.5 + hash1(floor(vUV.x / 14.) + seed * 40.));
  } else {
    float row = fract(vUV.x * .55), px = fwidth(vUV.x) * .55;
    alb = roof * (1. + (smoothstep(.0, .5, abs(row - .5)) - .5) * .35 * smoothstep(.8, .2, px)) * (.86 + .28 * texture(uNoise, vP.xz * .021 + seed).r);
    if (st > 5.5 && st < 6.5) { float m = texture(uNoise, vP.xz * .05 + seed * 3.).g; alb = mix(alb, vec3(.30, .34, .20), step(.63, m) * step(.6, k)); }   // roof gardens
    alb = mix(alb, alb * vec3(.55, .56, .45), smoothstep(.55, .8, texture(uNoise, vP.xz * .008).g) * (st < 4.5 ? .6 : .2));
  }
  // timber and new brick while it is going up
  alb = mix(alb, vec3(.58, .43, .26) * (.55 + .9 * step(.42, fract(vUV.x * .33)) * step(.3, fract(vUV.y * .4))), smoothstep(.05, .5, vLife.x) * .8);
  if (vLife.z > 0.) {                                         // left to itself
    float r = texture(uNoise, vP.xz * .06 + vP.y * .05).r;
    if (vUV.y > vLife.w * (.55 + .8 * texture(uNoise, vP.xz * .11).g)) discard;
    alb = mix(alb, mix(vec3(.42, .30, .21), vec3(.50, .42, .32), r), smoothstep(0., .5, vLife.z)); alb = mix(alb, vec3(.17, .22, .08), smoothstep(.42, .62, r + n.y * .12) * vLife.z);
    em *= max(0., 1. - vLife.z * 3.);
  }
  if (vLife.y > 0.) {                                         // on fire
    float fl = texture(uNoise, vec2(vP.x + vP.z, vP.y * .7 - uT * 9.) * .035 + seed).r * texture(uNoise, vec2(vP.x - vP.z, vP.y * .5 - uT * 14.) * .06).g * 2.4;
    float on = smoothstep(0., .15, vLife.y) * smoothstep(1., .55, vLife.y);
    alb = mix(alb, vec3(.035, .03, .03), smoothstep(.0, .3, vLife.y)); em = em * (1. - on) + mix(vec3(1.9, .24, .02), vec3(5.4, 1.65, .22), fl) * pow(fl, 2.) * on * 2.2;
  }
  float sh = dot(n, uDir) > 0. ? shadow(vP, n) * cloudShade(vP) : 0.;
  vec3 c = light(alb, n, vP, ao, sh) + em;
  O = vec4(haze(c, vP), 1.);
}`;

export const depthFS = `void main() {}`;
// seen from straight above: how tall, and how much light it throws on the street
export const occFS = `in vec3 vP; flat in vec3 vN; in vec3 vUV; flat in vec4 vS; flat in vec4 vLife; out vec4 O;
void main() { O = vec4(clamp(vLife.w / 42., 0., 1.), vLife.y > 0. ? smoothstep(0., .2, vLife.y) * smoothstep(1., .6, vLife.y) : 0., 0., 1.); }`;

// ---------------------------------------------------------------- the ground, the river and the streets
export const groundVS = `
layout(location=0) in vec2 aP; ${FRAME} uniform float uOuter; out vec3 vP;
void main() { vec2 p = aP * (uOuter > .5 ? uExtO : uExt); float y = ground(p); if (uOuter > .5) y -= 5. * smoothstep(1.02, .96, max(abs(p.x), abs(p.y)) / uExt); vP = vec3(p.x, y, p.y); gl_Position = uVP * vec4(vP, 1.); }`;
export const groundFS = `
in vec3 vP; out vec4 O; ${FRAME}${SKY}${LIT}
uniform float uOuter; uniform sampler2D uField, uFieldO, uMap, uGreenO, uMapO;
uniform vec3 uFlood;
float yr(float v) { return v * 255. * 11. - 753.; }
void main() {
  vec2 p = vP.xz; float dist = length(vP - uEye);
  if (uOuter > .5 && max(abs(p.x), abs(p.y)) < uExt * .985) discard;
  float e = uOuter > .5 ? 60. : 14.;
  vec3 n = normalize(vec3(ground(p - vec2(e, 0.)) - ground(p + vec2(e, 0.)), 2. * e, ground(p - vec2(0., e)) - ground(p + vec2(0., e))));
  vec4 n1 = texture(uNoise, p * .00031), n2 = texture(uNoise, p * .0021 + .3), n3 = texture(uNoise, p * .013), n4 = texture(uNoise, p * .071);
  vec2 q = p / (2. * uExt) + .5, qo = p / 24000. + .5; bool in_ = uOuter < .5;
  vec4 F = in_ ? texture(uField, p / 8192. + .5) : vec4(1., 0., 1., texture(uFieldO, qo).r);
  if (in_) F.a = mix(F.a, texture(uFieldO, qo).r, smoothstep(3700., 4000., max(abs(p.x), abs(p.y))));
  vec3 M = in_ ? texture(uMap, q).rgb : texture(uMapO, qo).rgb;
  if (!in_ && max(abs(p.x), abs(p.y)) > 11900.) { F.a = 1.; M = vec3(0.); }
  float jit = (n2.r - .5) * 90. + (n3.g - .5) * 60.;
  // how much of a town this is, in each of its lives
  float A = smoothstep(-20., 40., uYear - yr(F.r) + jit) * (1. - smoothstep(-60., 90., uYear - yr(F.g) - jit)) * step(F.r, .97);
  float D = smoothstep(-20., 40., uYear - yr(F.b) + jit) * step(F.b, .97), X = smoothstep(-9., 9., uYear - yr(F.a) + jit * .12) * step(F.a, .985);
  float farmed = smoothstep(-560., -200., uYear) * (1. - .55 * smoothstep(420., 640., uYear) * (1. - smoothstep(1100., 1500., uYear)));

  // meadow, scrub and ploughland
  float dry = clamp(n1.r * .9 + n2.g * .6 - .35, 0., 1.);
  vec3 grass = mix(vec3(.140, .165, .044), vec3(.340, .295, .115), dry) * (.72 + .56 * n3.r) * (.85 + .3 * n4.g);
  grass = mix(grass, vec3(.070, .092, .032), smoothstep(.52, .68, n2.b + (n3.b - .5) * .25) * .8);
  vec2 cell = floor(p / 1300. + n1.g * .6); float ca = hash(cell) * PI; mat2 cr = mat2(cos(ca), sin(ca), -sin(ca), cos(ca)); vec2 fp = cr * p, ps = vec2(170., 95.), fid = floor(fp / ps), ff = fract(fp / ps);
  float fh = hash(fid + cell * 17.); vec3 plot = fh < .3 ? vec3(.30, .27, .10) : fh < .55 ? vec3(.17, .21, .06) : fh < .75 ? vec3(.26, .18, .11) : vec3(.12, .16, .05);
  float rows = mix(1., .78 + .44 * step(.5, fract(fp.y * .16)), smoothstep(2.2, .5, fwidth(fp.y) * .32) * step(.5, fh));
  plot *= rows * (.8 + .4 * n3.r); vec2 fe = min(ff, 1. - ff) * ps; plot = mix(vec3(.08, .11, .035), plot, smoothstep(1., 5., min(fe.x, fe.y)));
  float wild = smoothstep(.40, .56, n1.b + (n2.a - .5) * .3 + smoothstep(.04, .14, 1. - n.y));
  vec3 col = mix(grass, plot, farmed * (1. - wild) * .85);
  float W = in_ ? riverAt(p) : (M.b > .5 ? -40. : 60.);
  col = mix(col, vec3(.085, .105, .045), smoothstep(90., 10., W) * (1. - .8 * max(A, X)) * .7);
  float marsh = (1. - smoothstep(-640., -420., uYear)) * smoothstep(13., 5., vP.y) * smoothstep(.42, .60, n2.r + (n3.r - .5) * .3) * step(W, 420.);
  // streets
  float ambO = in_ ? openSky(vP, 0.) : 1.;
  vec3 dust = mix(vec3(.44, .36, .25), vec3(.56, .48, .36), n3.g), old = mix(vec3(.31, .24, .16), vec3(.40, .32, .22), n3.g), tar = mix(vec3(.185, .18, .175), vec3(.30, .28, .25), n3.g * .7 + step(uYear, 1880.) * .5);
  col = mix(col, dust, A * .93); col = mix(col, old, D * (1. - X) * .88);
  float park = in_ ? M.r : texture(uGreenO, qo).r;
  float roads = M.g, aroad = in_ ? M.b * smoothstep(-740., -560., uYear + n2.r * 60. - length(p) * .05) : 0.;
  float yard = smoothstep(.50, .66, n3.a + n2.g * .25 - .12);
  vec3 town = mix(mix(tar * 1.12, vec3(.38, .34, .28), .35), vec3(.11, .15, .055), yard * .55 * smoothstep(1860., 1930., yr(F.a)));
  col = mix(col, town, X * (1. - park * .9)); col = mix(col, grass * vec3(.72, .95, .7), park * X * .8);
  col = mix(col, mix(vec3(.52, .45, .33), vec3(.46, .43, .39), A), aroad * (1. - max(D, X) * .7) * (1. - .75 * smoothstep(500., 760., uYear)) * .85);
  float rx = roads * smoothstep(-14., 10., uYear - yr(F.a) + 24. * step(F.a, .985));
  col = mix(col, tar, rx * .92 * step(F.a, .99));
  vec3 em = vec3(0.);
  float lampR = in_ ? textureLod(uMap, q, 2.4).g * .8 + textureLod(uMap, q, 4.2).g * .8 : M.g;
  em += col * uLamp.rgb * uLamp.w * lampR * mix(1., X, .75) * 2.4;
  float hot = in_ ? textureLod(uOcc, p / (2. * uExtOcc) + .5, 2.5).g + textureLod(uOcc, p / (2. * uExtOcc) + .5, 4.5).g : 0.;
  em += (col + .02) * vec3(3.2, .95, .18) * hot * 1.6;
  float sh = shadow(vP, vec3(0., 1., 0.)) * cloudShade(vP);
  vec3 c = light(col, n, vP, ambO, sh) + em;

  // Nero's lake, where the Colosseum is going to go
  float lake = uFlood.x > 0. ? smoothstep(1.02, .96, length((p - vec2(720., 477.)) / vec2(150., 105.)) + (n3.r - .5) * .12) * uFlood.x : 0.;
  float wet = max(max(smoothstep(1.5, -1.5, W), marsh * .85), lake);
  if (wet > .002) {
    vec3 v = normalize(uEye - vP); float far = smoothstep(200., 6000., dist);
    vec3 r1 = texture(uNoise, p * .011 + uT * vec2(.010, .017)).rgb, r2 = texture(uNoise, p * .031 - uT * vec2(.021, .012)).rgb, r3 = texture(uNoise, p * .0021 + uT * .003).rgb;
    vec3 wn = normalize(vec3((r1.xy - .5) * .16 + (r2.xy - .5) * .13 + (r3.xy - .5) * .04, 1.).xzy);
    vec3 R = reflect(-v, wn); R.y = abs(R.y) + .02; R = normalize(R);
    float fr = .03 + .97 * pow(1. - max(dot(v, wn), 0.), 5.);
    vec3 deep = mix(vec3(.05, .062, .03), vec3(.10, .095, .05), smoothstep(0., -60., W)) * (uCol * .22 * max(uDir.y, .1) * sh + uZen + uHor * .4);
    vec3 refl = sky(R);
    float glint = pow(max(dot(normalize(uDir + v), wn), 0.), mix(420., 90., far));
    c = mix(c, mix(deep, refl, clamp(fr * 1.25, 0., 1.)) + uCol * glint * (1.4 + 3. * fr) * sh + uLamp.rgb * uLamp.w * lampR * .35 + vec3(2., .6, .12) * hot, wet);
  }
  O = vec4(haze(c, vP), 1.);
}`;

// ---------------------------------------------------------------- trees
export const treeVS = `
layout(location=0) in vec4 aV; layout(location=1) in ivec2 iPos; layout(location=2) in uvec4 iK; layout(location=3) in ivec2 iLife;
${FRAME} uniform float uUnit, uFat; out vec3 vP; out vec3 vN; flat out vec3 vC;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vP = vec3(0.); vN = vec3(0., 1., 0.); vC = vec3(0.);
  float b = float(iLife.x), d = float(iLife.y); if (uYear < b || uYear > d + 6.) return;
  float s = float(iK.x) * .01 * (b < -752. ? 1. : smoothstep(-4., 55., uYear - b)) * (1. - smoothstep(0., 6., uYear - d)) * uFat, k = float(iK.y), r = float(iK.z) / 255.;
  vec2 c = vec2(float(iPos.x), -float(iPos.y)) * uUnit; float g = ground(c), a = r * 6.28;
  vec3 v = aV.xyz; float top = step(.5, aV.w);                  // w: 1 for leaves, 0 for the trunk
  if (k < .5) v = top > .5 ? v * vec3(6.2, 6.4, 5.6) + vec3(0., 7.6, 0.) : v * vec3(.6, 5., .6);
  else if (k < 1.5) v = top > .5 ? v * vec3(8.4, 2.9, 8.) + vec3(0., 18., 0.) : v * vec3(.7, 17., .7);
  else v = top > .5 ? vec3(v.x * 2.1 * (1. - .75 * max(v.y, 0.)), v.y * 9.5 + 10., v.z * 2.1 * (1. - .75 * max(v.y, 0.))) : v * vec3(.4, 3., .4);
  v *= s; v.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * v.xz;
  vP = vec3(c.x, g, c.y) + v; vN = top > .5 ? normalize(v - vec3(0., (k < .5 ? 5.5 : k < 1.5 ? 15. : 8.) * s, 0.)) : normalize(vec3(v.x, 0., v.z) + 1e-3);
  vC = mix(k < .5 ? mix(vec3(.085, .125, .034), vec3(.145, .155, .045), r) : k < 1.5 ? vec3(.070, .115, .040) : vec3(.045, .078, .032), vec3(.16, .11, .07), 1. - top);
  gl_Position = uVP * vec4(vP, 1.);
}`;
export const treeFS = `in vec3 vP; in vec3 vN; flat in vec3 vC; out vec4 O; ${FRAME}${SKY}${LIT}
void main() {
  vec3 n = normalize(vN); float r = texture(uNoise, vP.xz * .09 + vP.y * .07).r; n = normalize(n + (vec3(r, texture(uNoise, vP.xy * .1).g, texture(uNoise, vP.zy * .1).b) - .5) * 1.1);
  float sh = shadow(vP, vec3(0., 1., 0.) * 2.5) * cloudShade(vP);
  vec3 c = light(vC * (.65 + .8 * r), n, vP, mix(.45, 1., n.y * .5 + .5), sh);
  c += vC * uCol * .10 * pow(max(dot(normalize(vP - uEye), uDir), 0.), 3.) * sh;
  c += vC * uLamp.rgb * uLamp.w * .35 * max(0., .6 - n.y);
  O = vec4(haze(c, vP), 1.);
}`;

// ---------------------------------------------------------------- sky
export const skyVS = `out vec2 vQ; void main() { vQ = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(vQ, 1., 1.); }`;
export const skyFS = `in vec2 vQ; out vec4 O; uniform mat4 uInv; ${FRAME}${SKY}
uniform vec3 uMoon; uniform float uMoonUp, uSpin, uCloudT;
float fbm(vec2 p) { return texture(uNoise, p).r * .5 + texture(uNoise, p * 2.1 + .2).g * .28 + texture(uNoise, p * 4.7).b * .15 + texture(uNoise, p * 11.).r * .07; }
void main() {
  vec4 a = uInv * vec4(vQ, 1., 1.); vec3 d = normalize(a.xyz / a.w - uEye); vec3 c = sky(d);
  if (d.y < 0.) { O = vec4(sky(normalize(vec3(d.x, .03, d.z))), 1.); return; }
  // stars go round with the clock
  float cs = cos(uSpin), sn = sin(uSpin); vec3 ax = vec3(0., .668, -.744), sd = d * cs + cross(ax, d) * sn + ax * dot(ax, d) * (1. - cs);
  vec3 cu = abs(sd); vec2 uv; float fc; if (cu.x > cu.y && cu.x > cu.z) { uv = sd.yz / cu.x; fc = sign(sd.x); } else if (cu.y > cu.z) { uv = sd.xz / cu.y; fc = 3. * sign(sd.y); } else { uv = sd.xy / cu.z; fc = 5. * sign(sd.z); }
  vec2 g = uv * 90., id = floor(g); float h = hash(id + fc * 131.); vec2 o = fract(g) - .5 - (vec2(hash(id + 7.7 + fc), hash(id + 3.1 + fc)) - .5) * .7;
  float st = smoothstep(.10, .0, length(o)) * step(.90, h) * pow(fract(h * 77.7), 3.) * 1.6; st *= .7 + .3 * sin(uT * 5. + h * 900.);
  c += st * vec3(.8, .9, 1.1) * smoothstep(.0, .25, d.y) * uNight * (1. - .6 * smoothstep(1890., 1980., uYear));
  float mu = dot(d, uMoon);
  if (uMoonUp > 0.) { float disc = smoothstep(.99982, .99987, mu); vec2 mq = (d - uMoon * mu).xy * 60.; c += uMoonUp * (vec3(.9, .92, .95) * disc * (1.3 + 1.2 * texture(uNoise, mq * .35 + .13).r) + vec3(.10, .13, .20) * (pow(max(mu, 0.), 900.) * .9 + pow(max(mu, 0.), 60.) * .16)); }
  // time-lapse clouds
  vec2 cp = d.xz / (d.y + .09) * .030; float f = fbm(cp + uCloudT * vec2(.020, .006)), cl = smoothstep(.52, .74, f) * smoothstep(.01, .16, d.y);
  float th = smoothstep(.52, .80, fbm(cp + uCloudT * vec2(.020, .006) + normalize(uDir.xz + 1e-4) * .006));
  vec3 lit = uHor * .9 + uGlow * (.35 + 1.3 * pow(max(dot(d, uSunPos), 0.), 5.)) + uCol * .055 * (1. - .75 * th) + vec3(.03, .02, .012) * uNight * smoothstep(1900., 1980., uYear);
  c = mix(c, lit, cl * .82);
  c += vec3(34., 21., 10.) * smoothstep(.99985, .99992, dot(d, uSunPos)) * clamp(uCol.r * .3, 0., 1.) * (1. - .7 * cl);
  O = vec4(c, 1.);
}`;

// ---------------------------------------------------------------- street lamps, traffic, smoke and sparks
export const lampVS = `layout(location=0) in vec4 aL; ${FRAME} uniform float uPx, uFocal, uPower; out vec3 vC; out float vA;
void main() {
  gl_Position = vec4(2., 2., 2., 1.); vC = vec3(0.); vA = 0.; gl_PointSize = 1.; float born = aL.z;
  if (uYear < born || uNight < .01 || uPower < .5) return;
  float r = hash1(aL.w * 7.3 + .1), on = smoothstep(0., .25, uNight * 1.25 - r * .25); vec3 p = vec3(aL.x, 0., -aL.y); p.y = ground(p.xz) + 7.;
  float d = length(p - uEye), s = 1.25 * uFocal / d;
  vec3 gas = vec3(1.5, .95, .38), bulb = vec3(1.7, 1.02, .46), sodium = vec3(2.1, .92, .22), led = vec3(1.7, 1.52, 1.22);
  float y = uYear + (r - .5) * 6.; vec3 c = mix(gas * .45, bulb * .8, smoothstep(1888., 1912., y)); c = mix(c, sodium * 1.15, smoothstep(1958., 1972., y)); c = mix(c, led * 1.1, smoothstep(2015.6, 2018.4, uYear + (r - .5) * 1.4));
  gl_Position = uVP * vec4(p, 1.); float px = max(s * 2.4, 1.6 * uPx); gl_PointSize = min(px, 26.);
  vC = c * on * 9. * min(1., pow(s * 2.4 / px, 2.) * 15.) * (.85 + .15 * sin(uT * 17. + r * 90.)) * exp(-d * .00006); vA = 1.;
}`;
export const lampFS = `in vec3 vC; in float vA; out vec4 O; void main() { vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1. || vA < .5) discard; float g = 1. - r; O = vec4(vC * g * g, 0.); }`;

export const carVS = `layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; ${FRAME} uniform float uPx, uFocal; out vec3 vQ; flat out vec2 vK; out float vF;
void main() {
  // aA: position (x, north), direction. aB: distance along the road, side, class, seed
  vec2 dir = aA.zw, nr = vec2(-dir.y, dir.x); float side = aB.y; vec3 p = vec3(aA.x, 0., -aA.y); p.y = ground(p.xz) + 1.8;
  float d = length(p - uEye), w0 = aB.z < 1.5 ? 7. : 4.6, w = max(w0, 1.1 * uPx * d / uFocal);
  p.xz += vec2(nr.x, -nr.y) * side * w; vQ = vec3(aB.x, side, w); vK = vec2(aB.z, aB.w); vF = min(1., w0 / w); gl_Position = uVP * vec4(p, 1.);
}`;
export const carFS = `in vec3 vQ; flat in vec2 vK; in float vF; out vec4 O; ${FRAME} uniform float uCars;
void main() {
  float lane = sign(vQ.y), x = abs(vQ.y), v = vK.x < 1.5 ? 190. : 90.;
  float s = vQ.x * .012 - lane * uT * v * .012 + vK.y * 7. + lane * 3.3, a = texture(uNoise, vec2(s * .21, vK.y)).r, b = texture(uNoise, vec2(s * .9, vK.y + .4)).g;
  float on = smoothstep(.50, .62, a * .75 + b * .35) * smoothstep(1., .75, x) * smoothstep(.05, .3, x);
  vec3 c = lane > 0. ? vec3(1.9, 1.65, 1.25) : vec3(1.9, .16, .06);
  O = vec4(c * on * uCars * vF * 2., 0.);
}`;

export const puffVS = `layout(location=0) in vec2 aQ; layout(location=1) in vec4 iP; layout(location=2) in vec4 iC; ${FRAME} uniform vec3 uRight, uUp; out vec2 vQ; out vec4 vC; out vec3 vP; flat out float vR;
void main() { float a = iP.x * 3. + iP.z; vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * aQ; vP = iP.xyz + (uRight * q.x + uUp * q.y) * iP.w; vQ = aQ; vC = iC; vR = fract(a * 7.); gl_Position = uVP * vec4(vP, 1.); }`;
export const puffFS = `in vec2 vQ; in vec4 vC; in vec3 vP; flat in float vR; out vec4 O; ${FRAME}${SKY}
void main() {
  float r = dot(vQ, vQ); if (r > 1.) discard;
  float n = texture(uNoise, vQ * .17 + vR).r * .65 + texture(uNoise, vQ * .5 + vR * 3.).g * .35, a = vC.a * smoothstep(1., .15, r) * smoothstep(.28, .62, n + .16 * (1. - r));
  // colours above one glow by themselves
  vec3 c = min(vC.rgb, 1.) * (uHor * .55 + uZen * .5 + uCol * .15 * (.6 + .5 * dot(normalize(vec3(vQ, .4)), vec3(0., .8, .4)))) + max(vC.rgb - 1., 0.) * 2.;
  O = vec4(haze(c, vP) * a, a);
}`;

// ---------------------------------------------------------------- film
export const downFS = `in vec2 vQ; out vec4 O; uniform sampler2D uSrc; uniform float uFirst;
void main() { vec2 q = vQ * .5 + .5, t = 1. / vec2(textureSize(uSrc, 0)); vec3 c = vec3(0.); float w = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec3 s = min(texture(uSrc, q + vec2(i, j) * t * 1.35).rgb, vec3(60.)); float k = (i == 0 ? 2. : 1.) * (j == 0 ? 2. : 1.); if (uFirst > .5) k /= 1. + max(s.r, max(s.g, s.b)) * .35; c += s * k; w += k; }
  O = vec4(c / w, 1.); }`;
export const upFS = `in vec2 vQ; out vec4 O; uniform sampler2D uSrc, uAdd; uniform float uK;
void main() { vec2 q = vQ * .5 + .5, t = 1. / vec2(textureSize(uSrc, 0)); vec3 c = texture(uSrc, q).rgb * .25;
  c += (texture(uSrc, q + t * vec2(1., 0.)).rgb + texture(uSrc, q - t * vec2(1., 0.)).rgb + texture(uSrc, q + t * vec2(0., 1.)).rgb + texture(uSrc, q - t * vec2(0., 1.)).rgb) * .125;
  c += (texture(uSrc, q + t).rgb + texture(uSrc, q - t).rgb + texture(uSrc, q + t * vec2(1., -1.)).rgb + texture(uSrc, q + t * vec2(-1., 1.)).rgb) * .0625;
  O = vec4(mix(texture(uAdd, q).rgb, c, uK), 1.); }`;
export const filmFS = `in vec2 vQ; out vec4 O; uniform sampler2D uSrc, uSoft, uBloom, uDepth; uniform float uExposure, uFocus, uBlur, uNear, uFar, uT, uFade, uGlowK, uNight;
// a soft shoulder that lets bright lights keep some of their colour
vec3 film(vec3 x) { x = max(x, 0.); float l = max(dot(x, vec3(.2126, .7152, .0722)), 1e-5); vec3 a = x * (1. + x / 14.) / (1. + x * .92); float m = l * (1. + l / 14.) / (1. + l * .92); vec3 b = x / l * m; return clamp(mix(b, a, clamp(m * 1.1, .35, 1.)), 0., 1.); }
void main() {
  vec2 q = vQ * .5 + .5; float z = texture(uDepth, q).r, d = 2. * uFar * uNear / (uFar + uNear - (z * 2. - 1.) * (uFar - uNear));
  float coc = clamp(abs(d - uFocus) / uFocus * uBlur - .12, 0., 1.) * (d > uFar * .9 ? .5 : 1.);
  vec3 c = mix(texture(uSrc, q).rgb, texture(uSoft, q).rgb, smoothstep(0., .8, coc));
  c = mix(c, texture(uBloom, q).rgb, uGlowK);
  c *= uExposure * (1. - .24 * pow(length(vQ * vec2(.72, .82)), 3.));
  c = film(c * 1.35); c = pow(c, vec3(1. / 2.2));
  c = mix(c, c * c * (3. - 2. * c), .62); float l = dot(c, vec3(.3, .6, .1)); c = max(mix(vec3(l), c, 1.10), 0.);
  // eyes lose colour in the dark, and what is left is blue
  c = mix(c, l * vec3(.80, .97, 1.34), uNight * .5 * smoothstep(.36, .05, l) * smoothstep(.10, -.04, c.r - c.b));
  float g = fract(sin(dot(gl_FragCoord.xy + fract(uT) * 61., vec2(12.9898, 78.233))) * 43758.5453) - .5;
  O = vec4((c + g * .018) * uFade, 1.);
}`;

// ---------------------------------------------------------------- the works: temples, domes, walls, bridges
export const workVS = `
layout(location=0) in vec3 aP; layout(location=1) in vec2 aT; layout(location=2) in vec4 aN; layout(location=3) in uvec2 aM;
${FRAME} uniform sampler2D uParts;
out vec3 vP; out vec3 vN; out vec2 vT; flat out vec4 vK; flat out vec4 vR;
void main() {
  int i = int(aM.y) * 2; ivec2 c = ivec2(i % 256, i / 256); vec4 a = texelFetch(uParts, c, 0), b = texelFetch(uParts, c + ivec2(1, 0), 0);
  // a: birth, how long it takes, death, how long that takes. b: ground, height, share left as a ruin, when that goes too
  vP = aP; vN = aN.xyz; vT = aT; float over = uYear - a.z;
  float up = clamp((uYear - a.x) / a.y, 0., 1.), down = clamp(over / a.w, 0., 1.), left = 1. - smoothstep(0., 40., uYear - b.w);
  bool gone = uYear < a.x || (over > a.w && b.z <= 0.) || left <= 0.;
  vK = vec4(float(aM.x), b.x + b.y * (up < 1. ? up * 1.04 : 9.), down, (uYear - a.x) / 100.);
  vR = vec4(b.x, b.y * mix(1.3, b.z, down) * left, b.z, up);
  gl_Position = gone ? vec4(2., 2., 2., 1.) : uVP * vec4(vP, 1.);
}`;
const CUT = `
  // building goes up in courses, and comes down raggedly
  if (vP.y > vK.y + 1.6 * step(.5, hash(floor(vP.xz * .4)))) discard;
  if (vK.z > 0. && vP.y - vR.x > vR.y * mix(1., .35 + 1.3 * texture(uNoise, vP.xz * .013 + vR.x).r + .25 * hash(floor(vP.xz * .22)), step(.001, vR.z))) discard;
  int mt = int(vK.x + .5);
  if (mt == 22) { vec2 f = vec2(fract(vT.x) - .5, vT.y); float hw = .36; if (abs(f.x) < hw && f.y < .62 + .20 * sqrt(max(0., 1. - f.x * f.x / (hw * hw)))) discard; }
  if (mt == 21) { vec2 g = vT * vec2(.28, .42), f = abs(fract(g) - .5), px = fwidth(g); float pole = step(.5 - max(.055, px.x * .5), f.x), plank = step(.5 - max(.05, px.y * .5), f.y), br = step(abs(fract(g.x * .5 + g.y * .5) - .5), .02); if (pole + plank + br < .5 || (pole + br < .5 && hash(floor(g)) < .25)) discard; }
  if (mt == 18) { vec2 f = abs(fract(vT) - .5); float br = min(abs(fract(vT.x + vT.y) - .5), abs(fract(vT.x - vT.y) - .5)); vec2 px = fwidth(vT); if (f.x < .5 - max(.05, px.x * .5) && f.y < .5 - max(.05, px.y * .5) && br > .04) discard; }`;
export const workDepthFS = `in vec3 vP; in vec3 vN; in vec2 vT; flat in vec4 vK; flat in vec4 vR; ${FRAME} void main() { ${CUT} }`;
export const workOccFS = `in vec3 vP; in vec3 vN; in vec2 vT; flat in vec4 vK; flat in vec4 vR; out vec4 O; ${FRAME} void main() { ${CUT} O = vec4(clamp((vP.y - vR.x) / 42., 0., 1.), 0., 0., 1.); }`;
export const workFS = `
in vec3 vP; in vec3 vN; in vec2 vT; flat in vec4 vK; flat in vec4 vR; out vec4 O;
${FRAME}${SKY}${LIT}
uniform vec4 uWin, uFlood;            // uFlood: floodlighting on the sights
float arch(vec2 f, float hw, float sp, float asp) { return f.y < sp ? step(abs(f.x), hw) : step(length(vec2(f.x, (f.y - sp) * asp)), hw); }
void main() {
  ${CUT}
  vec3 v = normalize(uEye - vP), n = normalize(vN); float back = step(dot(n, v), 0.); if (back > .5) n = -n;
  float r = texture(uNoise, vP.xz * .04 + vP.y * .03).r, r2 = texture(uNoise, vec2(vP.x + vP.z, vP.y) * .11).g, age = vK.w, y = vP.y - vR.x;
  float worn = clamp(smoothstep(2.5, 8., age) * (1. - .45 * step(1990., uYear)), 0., 1.);
  vec3 marble = mix(vec3(.90, .87, .80), vec3(.60, .53, .42), worn), brick = mix(vec3(.62, .33, .21), vec3(.47, .31, .21), worn), stone = mix(vec3(.82, .74, .60), vec3(.60, .52, .40), worn);
  vec3 a = marble, em = vec3(0.); float gloss = 0., ao = mix(.5, 1., smoothstep(-1., 14., y));
  vec2 px = fwidth(vT); float fine = smoothstep(.9, .3, max(px.x, px.y));
  if (mt == 1) a = brick * (.86 + .28 * step(.5, fract(vT.y * .5)) * fine);
  else if (mt == 2) { a = mix(vec3(.56, .26, .14), vec3(.44, .27, .18), worn * .6); a *= 1. + (abs(fract(vT.x * .5) - .5) - .25) * .5 * smoothstep(.7, .2, px.x * .5); }
  else if (mt == 3) a = stone; else if (mt == 4) a = vec3(.44, .36, .26);
  else if (mt == 5) { a = vec3(.95, .62, .20); gloss = 1.; } else if (mt == 6) { a = vec3(.42, .46, .48) * (.9 + .25 * step(.85, abs(fract(vT.x) * 2. - 1.))); gloss = .25; }
  else if (mt == 7) a = mix(vec3(.80, .62, .40), vec3(.72, .66, .56), step(.5, hash(floor(vR.xx * 3.)))); else if (mt == 8 || mt == 21) a = vec3(.50, .36, .20) * (.7 + .5 * hash(floor(vT * .3)));
  else if (mt == 9 || mt == 10 || mt == 22) {
    a = mt == 9 ? stone : brick;
    if (mt != 22) {
      vec2 f = vec2(fract(vT.x) - .5, fract(vT.y)); float sm = smoothstep(.75, .3, max(px.x, px.y)), hole = arch(f, .30, .52, 1.35), lip = arch(f + vec2(0., -.012), .345, .52, 1.35) - hole;
      float in_ = mix(.46, hole, sm); vec3 dark = a * mix(.10, .34, smoothstep(.75, .0, f.y)) ; a = mix(a, a * 1.12, lip * sm); a = mix(a, dark, in_);
      a *= mix(1., .80 + .3 * smoothstep(.0, .06, f.y) - .25 * step(.93, f.y), sm); a = mix(a, a * 1.14, step(.43, abs(f.x)) * sm * (1. - in_));
      em += vec3(2.2, 1.0, .35) * uWin.w * in_ * .10 * uNight * step(.5, hash(floor(vT) + vR.x));
    }
  }
  else if (mt == 11) a = vec3(.03); else if (mt == 12) a = vec3(.70, .58, .38) * (.85 + .3 * r); else if (mt == 13) a = mix(vec3(.17, .20, .07), vec3(.34, .24, .14), smoothstep(.45, .62, r));
  else if (mt == 14) a = mix(vec3(.80, .74, .60), vec3(.62, .16, .10), step(.5, fract(vT.x * .055))); else if (mt == 15) a = mix(vec3(.93, .92, .89), vec3(.80, .79, .76), worn);
  else if (mt == 16) {
    vec2 g = vec2(vT.x / 5.2, vT.y / 7.), f = fract(g) - .5, q = fwidth(g); float sm = smoothstep(.9, .3, max(q.x, q.y)), w = mix(.22, step(abs(f.x), .17) * step(abs(f.y + .04), .30), sm); a = mix(stone, vec3(.80, .66, .46), .4);
    a = mix(a, a * .14, w); a *= mix(1., .86 + .2 * step(.46, abs(f.x)), sm); em += uWin.rgb * w * step(hash(floor(g) + vR.x), uWin.w * .7) * .8;
  }
  else if (mt == 17) { a = vec3(.30, .48, .40); gloss = .1; } else if (mt == 18) a = vec3(.46, .30, .20); else if (mt == 19) { a = vec3(.16, .20, .22) * (.8 + .5 * step(.1, abs(fract(vT.x * .25) - .5))); gloss = .5; em += uWin.rgb * uWin.w * .5; }
  else if (mt == 20) a = vec3(.24, .23, .22); else if (mt == 23) { a = stone * (.72 + .4 * step(.45, fract(vT.y * .55)) * fine); float crowd = step(.52, hash(floor(vP.xz * .8))) * step(vK.z, 0.) * step(vR.w, 1.) * step(1., vR.w) * step(age, 5.); a = mix(a, .15 + .75 * vec3(hash(floor(vP.xz * .8) + 3.), hash(floor(vP.xz * .8) + 5.), hash(floor(vP.xz * .8) + 9.)), crowd * .6 * fine); }
  else if (mt == 26) em += vec3(26., 23., 18.) * (.08 + uNight); else if (mt == 27) em += vec3(14., .7, .3) * uNight * step(.45, fract(uT * .6));
  else if (mt == 24) { a = vec3(.26, .30, .22); gloss = .4; } else if (mt == 25) { a = vec3(.10, .26, .28); gloss = .8; }
  a *= .84 + .30 * r;
  a = mix(a, a * vec3(.52, .47, .42), smoothstep(.52, .78, r2 + (1. - n.y) * .05) * worn * .7);
  if (vK.z > 0.) a = mix(a, n.y > .7 ? mix(vec3(.17, .20, .06), a * .7, smoothstep(.60, .72, r2)) : mix(brick, vec3(.18, .23, .08), smoothstep(.50, .66, r)), vK.z * .88);
  if (back > .5) { a *= .55; ao *= .6; }
  if (mt == 0 || mt == 3 || mt == 15 || mt == 9) a = mix(a, a * vec3(1.02, .98, .92), .5);
  float sh = dot(n, uDir) > 0. ? shadow(vP, n) * cloudShade(vP) : 0.;
  vec3 c = light(a, n, vP, ao, sh);
  vec3 h = normalize(uDir + v); c += gloss * a * (uCol * pow(max(dot(n, h), 0.), 40.) * 2.2 * sh + sky(reflect(-v, n)) * .55);
  // lamps at the foot of anything worth looking at
  c += a * uFlood.rgb * uFlood.w * exp(-max(y, 0.) * .022) * (.12 + .88 * (1. - abs(n.y))) * step(.5, vR.w) * (vK.z > 0. ? .7 * step(n.y, .7) : 1.);
  c += a * uLamp.rgb * uLamp.w * exp(-max(y, 0.) * .12) * (n.y > .7 && vK.z > 0. ? .16 : .9) + em;
  if (mt == 21 && uNight > .2) c += a * vec3(3., 1.5, .5) * uNight * .16 * step(.86, hash(floor(vT * .12)));
  O = vec4(haze(c, vP), 1.);
}`;

// fireworks: every spark is worked out from its number
export const sparkVS = `${FRAME} uniform vec4 uBurst; uniform vec3 uTint; uniform float uKind, uSeed, uFocal, uPx; out vec3 vC;
void main() {
  float i = float(gl_VertexID), a = hash1(i * .731 + uSeed), b = hash1(i * 1.37 + uSeed * 2.), c = hash1(i * 2.11 + uSeed * 3.), t = uBurst.w; vec3 p = uBurst.xyz; float life;
  if (uKind < .5) { float z = b * 2. - 1., r = sqrt(1. - z * z), R = 205. * (.86 + .14 * c) * (.75 + .5 * hash1(uSeed)); life = 1.7 + c * 1.3; p += vec3(r * cos(a * 6.283), z, r * sin(a * 6.283)) * R * (1. - exp(-2.6 * t)); p.y -= 17. * t * t; }
  else { t -= c * 2.2; life = 1.9 + a * .8; float sp = 150. + 60. * b, lean = (a - .5) * 1.9, turn = b * 6.283; p += vec3(sin(lean) * cos(turn), cos(lean), sin(lean) * sin(turn)) * sp * (1. - exp(-1.5 * max(t, 0.))); p.y -= 16. * t * t; }
  float k = t < 0. || t > life ? 0. : 1. - t / life; float d = length(p - uEye), s = 2.2 * uFocal / d, px = max(s, 1.5 * uPx);
  gl_Position = k > 0. ? uVP * vec4(p, 1.) : vec4(2., 2., 2., 1.); gl_PointSize = min(px * 1.6, 12.);
  vC = mix(uTint, vec3(1.6, 1.3, .9), smoothstep(.75, 1., k)) * k * (.55 + .9 * step(.5, fract(c * 40. + t * 9.))) * 14. * min(1., pow(s / px, 2.) * 4.);
}`;
export const sparkFS = `in vec3 vC; out vec4 O; void main() { vec2 q = gl_PointCoord * 2. - 1.; float g = max(0., 1. - dot(q, q)); O = vec4(vC * g * g, 0.); }`;
