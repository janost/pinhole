// All the GLSL. A card is a number, `id`. Every frame a "form" pass writes where each card should be (one texel per card), the "sim" pass
// flies the cards there on springs, and the card shader draws them from the result. Cards 0 to 31 are placed by hand from the script.
export const ROW = 256, HERO = 32;

const maths = `
const float PI = 3.14159265, TAU = 6.2831853;
float rnd(float n, float k) { uint x = uint(n) * 1597334677u ^ uint(k) * 3812015801u; x ^= x >> 15; x *= 2246822519u; x ^= x >> 13; x *= 3266489917u; x ^= x >> 16; return float(x >> 8) / 16777216.; }
vec3 spin(vec4 q, vec3 v) { vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
vec4 qmul(vec4 a, vec4 b) { return vec4(a.w * b.xyz + b.w * a.xyz + cross(a.xyz, b.xyz), a.w * b.w - dot(a.xyz, b.xyz)); }
vec4 turn(vec3 n, float a) { return vec4(n * sin(a * .5), cos(a * .5)); }
vec4 facing(vec3 x, vec3 y, vec3 z) { float t = x.x + y.y + z.z; if (t > 0.) { float s = sqrt(t + 1.) * 2.; return vec4(y.z - z.y, z.x - x.z, x.y - y.x, s * s * .25) / s; } if (x.x > y.y && x.x > z.z) { float s = sqrt(max(1e-6, 1. + x.x - y.y - z.z)) * 2.; return vec4(s * s * .25, y.x + x.y, z.x + x.z, y.z - z.y) / s; } if (y.y > z.z) { float s = sqrt(max(1e-6, 1. + y.y - x.x - z.z)) * 2.; return vec4(y.x + x.y, s * s * .25, z.y + y.z, z.x - x.z) / s; } float s = sqrt(max(1e-6, 1. + z.z - x.x - y.y)) * 2.; return vec4(z.x + x.z, z.y + y.z, s * s * .25, x.y - y.x) / s; }
/* a card with its face towards z and its top towards y, as near as it can be */
vec4 lay(vec3 z, vec3 y) { z = normalize(z); vec3 x = normalize(cross(y, z)); return facing(x, cross(z, x), z); }
`;
export const full = `out vec2 vUv; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; vUv = p; gl_Position = vec4(p * 2. - 1., 0, 1); }`;

/* ---- where the cards should be ---- */
const formHead = `${maths}
uniform float uT, uN; uniform sampler2D uHero;
layout(location=0) out vec4 oP; layout(location=1) out vec4 oQ; layout(location=2) out vec4 oL;
vec3 P = vec3(0, -60, 0); vec4 Q = vec4(0, 0, 0, 1); float S = 1., K = 0., loose = 0., bend = 0., grip = 1.;   // place, turn, size, kind, in free fall, bend, how hard it is pulled
`;
const formTail = `
void main() { float id = floor(gl_FragCoord.y) * ${ROW}. + floor(gl_FragCoord.x); if (id < ${HERO}.) { ivec2 h = ivec2(int(id), 0); vec4 a = texelFetch(uHero, h, 0), l = texelFetch(uHero, h + ivec2(0, 2), 0); P = a.xyz; S = a.w; Q = texelFetch(uHero, h + ivec2(0, 1), 0); bend = l.x; grip = l.y; } else if (id >= uN) S = 0.; else form(id - ${HERO}.); oP = vec4(P, K * 1024. + S); oQ = Q; oL = vec4(bend, loose, grip, 0); }`;

export const forms = {
  /* shut up in the deck */
  pack: `uniform vec3 uAt; void form(float id) { P = uAt; S = 0.; }`,

  /* A riffle shuffle that has got out of hand: two half packs, cards springing up on both sides and falling into the middle, in rows side by side
     for as far as you can see. Then the rest of the pack, streaming over in ribbons. */
  riffle: `uniform float uFlow, uLong, uWide; uniform vec3 uAt;
  void form(float id) {
    const float DEEP = 13., ROWS = 7.; float cols = floor((uN * .56) / (DEEP * 2. * ROWS)), n = DEEP * 2. * ROWS * cols;
    if (id < n) {
      float s = mod(id, 2.) * 2. - 1., k = mod(floor(id * .5), DEEP), rest = floor(id / (DEEP * 2.)), row = mod(rest, ROWS) - 3., col = floor(rest / ROWS), len = cols * .75, z0 = col * .75 - uFlow, z = mod(z0, len) - 5.; if (s > 0.) z += .37;
      float lane = abs(row), u = fract(k / DEEP - uT * .30 + z * .085 + lane * .21 + (s > 0. ? .5 / DEEP : 0.) + (rnd(col, 3.) - .5) * .03), fall = clamp(u / .8, 0., 1.), f = fall * fall * fall * (fall * (fall * 6. - 15.) + 10.), sunk = max(0., u - .8), rise = smoothstep(0., .16, u);
      float a = mix(2.5, 0., f), curl = 1.5 * sin(PI * f) * (1. - f) + .25, big = 1.;
      vec3 d = vec3(-s * cos(a), sin(a), 0), up = vec3(s * sin(a), cos(a), 0);
      P = uAt + vec3(row * 2.62 + s * .80, .35 * lane - .1 * rise * 0., 0) + d * .5 + vec3(0, -sunk * 1.6 + rnd(id, 5.) * .004, -z); bend = curl; S = rise * smoothstep(1., .9, u) * smoothstep(uLong + 1., uLong, z) * smoothstep(-uLong - 1., -uLong, z) * smoothstep(lane - .9, lane - .2, uWide);
      vec3 x = cross(d, up); Q = facing(x, d, up); if (s < 0.) { Q = facing(-x, d, -up); bend = -bend; }
    } else {
      float w = id - n, r = mod(w, 3.), m = floor(w / 3.), row = mod(m, 7.), c = floor(m / 7.), L = floor((uN - n) / 21.) * .6, z = mod(c * .6 + uT * (4. + r * 1.3), L), ph = r * 2.1 + z * .062 - uT * .1, rad = 8. + 2.5 * sin(z * .09 + r * 2.);
      vec3 c0 = vec3(cos(ph) * rad * 1.25, 2.6 + (sin(ph) * .5 + .5) * rad, 8. - z), tx = normalize(vec3(-sin(ph) * rad * .078, cos(ph) * rad * .031, -1.)), o = normalize(vec3(cos(ph), sin(ph) + .2, 0.)), side = normalize(cross(tx, o)); float roll = 1.6 * sin(z * .16 - uT * .9 + r * 2.); vec3 s2 = side * cos(roll) + o * sin(roll), up = normalize(cross(s2, tx));
      P = uAt + c0 + s2 * (row - 3.) * .80 + up * (.03 * mod(c, 2.) + .16 * sin(row * .9 + z * .7 - uT * 5.)); Q = facing(-s2, tx, up); if (up.y < 0.) Q = facing(s2, tx, -up); bend = .25; S = 1.1 * smoothstep(0., 3., z) * smoothstep(L, L - 6., z) * smoothstep(uLong * 2., uLong * 2. - 10., z);
    }
  }`,

  /* The town: a house, or a hundred, of cards. The script works out where they stand. uBoom is a ring of things falling over. */
  town: `uniform sampler2D uMapP, uMapQ; uniform vec4 uBoom[3]; uniform float uShake, uFrom;
  void house(float id) { ivec2 c = ivec2(int(mod(id, ${ROW}.)), int(id / ${ROW}.)); vec4 a = texelFetch(uMapP, c, 0); P = a.xyz; S = a.w; Q = texelFetch(uMapQ, c, 0); float w = P.y * .07 * uShake; P.x += w * sin(uT * 31. + P.z * .7 + P.y); P.z += w * .6 * sin(uT * 27. + P.x); for (int i = 0; i < 3; i++) if (distance(P.xz, uBoom[i].xy) < uBoom[i].z) loose = 1.; bend = (rnd(id, 7.) - .5) * .12; }
  void form(float id) { house(id); }`,

  /* The far half of the town gets up. Every card belongs to one or two of the rabbit's bones. */
  hunt: `uniform sampler2D uMapP, uMapQ, uRabP, uRabN; uniform vec4 uBoom[3], uBoneQ[16]; uniform vec3 uBoneP[16], uPivot[16]; uniform float uShake, uFrom, uSize, uRab;
  void house(float id) { ivec2 c = ivec2(int(mod(id, ${ROW}.)), int(id / ${ROW}.)); vec4 a = texelFetch(uMapP, c, 0); P = a.xyz; S = a.w; Q = texelFetch(uMapQ, c, 0); float w = P.y * .07 * uShake; P.x += w * sin(uT * 31. + P.z * .7 + P.y); for (int i = 0; i < 3; i++) if (distance(P.xz, uBoom[i].xy) < uBoom[i].z) loose = 1.; }
  void form(float id) {
    if (id < uFrom) { house(id); return; } float j = mod((id - uFrom) * 1., uRab); ivec2 c = ivec2(int(mod(j, ${ROW}.)), int(j / ${ROW}.)); vec4 a = texelFetch(uRabP, c, 0), b = texelFetch(uRabN, c, 0);
    float code = a.w, w = mod(code, 1.), i0 = mod(floor(code), 16.), i1 = floor(code / 16.); int A = int(i0), B = int(i1); vec3 p0 = spin(uBoneQ[A], a.xyz - uPivot[A]) + uBoneP[A], p1 = spin(uBoneQ[B], a.xyz - uPivot[B]) + uBoneP[B]; P = mix(p0, p1, w) * 1.;
    vec3 n = normalize(mix(spin(uBoneQ[A], b.xyz), spin(uBoneQ[B], b.xyz), w)), back = spin(uBoneQ[A], b.w > 1.5 && b.w < 2.5 ? vec3(0, -1, -.2) : vec3(0, -.35, -1)); K = b.w; float ruff = b.w > 2.5 ? .05 : .32 + .2 * sin(uT * 9. + P.x * .1 + rnd(id, 2.) * 3.);
    vec3 y = normalize(back - n * dot(back, n) + 1e-4), z = normalize(n * cos(ruff) - y * sin(ruff) * -1.); P += n * (rnd(id, 4.) * .5 + (b.w > 2.5 ? .5 : 0.)); S = b.w > 2.5 ? 1.35 : 1.5 + rnd(id, 9.) * .5; Q = lay(z, -y); bend = .3; grip = 1.5;
  }`,

  /* Night. Most of the pack turns slowly overhead. The rest lies on the water. */
  sea: `uniform float uLift; void form(float id) {
    float r = rnd(id, 1.), q = rnd(id, 2.);
    if (rnd(id, 8.) < .13) { float R = 14. + 150. * sqrt(r), a = q * TAU + uT * .006; P = vec3(cos(a) * R, .06 + .05 * sin(uT * .8 + R), -30. + sin(a) * R); Q = qmul(turn(vec3(0, 1, 0), q * 40. + uT * .05 * (r - .5)), lay(vec3(.04 * sin(uT * .7 + id), rnd(id, 3.) < .5 ? 1. : -1., .04 * cos(uT * .9 + id)), vec3(0, 0, -1))); S = 1.7; bend = .1; return; }
    float arm = floor(rnd(id, 3.) * 4.), R = 36. + 175. * pow(r, .75), th = (rnd(id, 4.) + rnd(id, 5.) + rnd(id, 6.) - 1.5) * .62, a = arm * TAU / 4. + th - R * .021 - uT * (.05 + 1.6 / R), h = (q - .5) * (4. + 14. * exp(-R * .02));
    vec3 c = vec3(cos(a) * R, h, sin(a) * R); const float tilt = 1.02; c.yz = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * c.yz; P = c + vec3(0, 108. + uLift, -200.); S = 2. + 2.6 * rnd(id, 9.) * rnd(id, 9.); K = 6.; float s = uT * (.5 + 1.2 * rnd(id, 7.)) + id; Q = qmul(turn(normalize(vec3(rnd(id, 10.) - .5, rnd(id, 11.) - .5, rnd(id, 12.) - .5) + 1e-3), s), vec4(0, 0, 0, 1)); bend = .2;
  }`,

  /* Everything comes down flat, and every card has its own square. */
  field: `uniform vec2 uCells; uniform float uBreeze, uFlip; void form(float id) {
    float n = uCells.x * uCells.y; if (id >= n) { S = 0.; P = vec3((rnd(id, 1.) - .5) * 100., 40., (rnd(id, 2.) - .5) * 140.); return; } float j = float(uint(id) * 7919u % uint(n)), i = mod(j, uCells.x), k = floor(j / uCells.x); P = vec3((i + .5 - uCells.x * .5) * .716, .02 + rnd(j, 1.) * .012 * uBreeze, (k + .5 - uCells.y * .5)); S = 1.02; K = 5.;
    float g = sin(P.x * .21 + P.z * .13 - uT * 1.7) * .5 + .5, g2 = sin(P.x * .07 - P.z * .19 - uT * 1.1), a = uBreeze * (pow(g, 6.) * (.55 + .35 * g2) + .04 * (rnd(j, 3.) - .5)); Q = qmul(turn(vec3(1, 0, 0), a), lay(vec3(0, 1, 0), vec3(0, 0, -1))); P.y += sin(abs(a)) * .5; bend = a * .8; float f = smoothstep(0., 1., uFlip * 2.6 - 1.6 * (.5 + .35 * (P.x / (uCells.x * .358)) + .15 * rnd(j, 6.))); if (f > 0.) { Q = qmul(Q, turn(vec3(0, 1, 0), f * PI)); P.y += sin(f * PI) * 9.; }
  }`
};
export const form = name => formHead + forms[name] + formTail;

/* ---- how they get there ---- */
export const sim = `${maths}
uniform sampler2D uPos, uOff, uVel, uTurn, uAP, uAQ, uAL, uBP, uBQ, uBL; uniform float uDt, uB, uPull, uSettle, uT, uJolt; uniform vec4 uDelay; uniform vec3 uCentre, uRayO, uRayD, uWind; uniform int uNew;
layout(location=0) out vec4 oPos; layout(location=1) out vec4 oOff; layout(location=2) out vec4 oVel; layout(location=3) out vec4 oTurn;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy); float id = float(c.y * ${ROW} + c.x); vec4 p = texelFetch(uPos, c, 0), o = texelFetch(uOff, c, 0), v = texelFetch(uVel, c, 0), q = texelFetch(uTurn, c, 0), bp = texelFetch(uBP, c, 0), ap = texelFetch(uAP, c, 0);
  bool hand = id < ${HERO}.; float was = uNew == 1 ? 0. : v.w, wait = hand ? 0. : uDelay.x * rnd(id, 21.) + uDelay.y * bp.y + uDelay.z * distance(bp.xz, uCentre.xz) + uDelay.w, now = max(was, step(wait, uB)), age = now > .5 ? uB - wait : 9.;
  vec4 t = now > .5 ? bp : ap, tq = now > .5 ? texelFetch(uBQ, c, 0) : texelFetch(uAQ, c, 0), l = now > .5 ? texelFetch(uBL, c, 0) : texelFetch(uAL, c, 0); float dt = uDt;
  float kind = floor(t.w / 1024.), S = mod(t.w, 1024.), size = mod(p.w, 1024.);
  vec3 off = hand ? p.xyz - t.xyz : now != was || uNew == 1 ? p.xyz - t.xyz : o.xyz, vel = v.xyz;
  if (size < .002 && !hand) { off *= S > 0. && age > 1.5 ? 0. : 1.; }
  float pos0 = p.y, w = uPull * l.z * (hand ? 1. : mix(.65, 1.35, rnd(id, 22.))); vec3 acc = mix(-w * w * off - 2. * w * (hand ? .86 : .78) * vel, vec3(0, -26, 0) - vel * 1.6 + 7. * vec3(sin(uT * 3. + id), 0, cos(uT * 2.3 + id * 1.7)), l.y);
  /* the visitor's hand goes by */
  vec3 r = p.xyz - uRayO; float far = dot(r, uRayD), R = .5 + far * .11; vec3 side = r - uRayD * far; float push = exp(-dot(side, side) / (R * R)) * step(0., far); acc += (uWind * far * 1.6 + normalize(side + 1e-4) * length(uWind) * far * 1.2) * push * (hand ? .02 : 1.);
  if (l.y > .5 && uJolt > 0.) vel += uJolt * vec3((rnd(id, 31.) - .5) * 1.5, rnd(id, 32.), (rnd(id, 33.) - .5) * 1.5);
  if (l.y > .5 && dot(vel, vel) < .02 && pos0 > .3) vel += (vec3(rnd(id, 31.), rnd(id, 32.) * .9, rnd(id, 33.)) - vec3(.5, 0, .5)) * vec3(26, 16, 26);
  vel += acc * dt; float sp = length(vel); vel *= min(1., 400. / max(sp, 1e-3)); off += vel * dt; vec3 pos = t.xyz + off; bool down = false;
  if (l.y > .5 && pos.y < .05 + rnd(id, 40.) * .1) { pos.y = .05 + rnd(id, 40.) * .1; off = pos - t.xyz; vel *= vec3(.8, 0, .8); down = true; }
  /* turning */
  vec4 aim = tq; if (dot(aim, q) < 0.) aim = -aim; float k = hand ? 7. * l.z : mix(3.5, uSettle, smoothstep(.5, 2.5, age)); vec4 nq = mix(q, aim, 1. - exp(-k * dt));
  if (l.y > .5) { vec3 ax = normalize(vec3(rnd(id, 34.), rnd(id, 35.), rnd(id, 36.)) - .5 + 1e-3), n = spin(q, vec3(0, 0, 1)); nq = qmul(down ? vec4(cross(n, vec3(0, n.y < 0. ? -1. : 1., 0)) * .5 * min(1., 9. * dt), 1) : turn(ax, (3. + 7. * rnd(id, 37.)) * dt), q); }
  else if (!hand && sp > .5) { vec3 h = cross(spin(q, vec3(0, 0, 1)), vel) * .02 / (1. + sp * .1); nq = qmul(vec4(h * min(1., dt * 30.), 1), nq); }
  float s = mix(size, S, 1. - exp(-dt * (hand ? 9. : 5.))); if (size < .002 && S > 0.) s = max(s, .003);
  oPos = vec4(pos, kind * 1024. + s); oOff = vec4(off, mix(o.w, l.x, 1. - exp(-9. * dt))); oVel = vec4(vel, now); oTurn = normalize(nq);
}`;
export const setup = `${maths}
uniform sampler2D uAP, uAQ, uAL; layout(location=0) out vec4 oPos; layout(location=1) out vec4 oOff; layout(location=2) out vec4 oVel; layout(location=3) out vec4 oTurn;
void main() { ivec2 c = ivec2(gl_FragCoord.xy); oPos = texelFetch(uAP, c, 0); oOff = vec4(0, 0, 0, texelFetch(uAL, c, 0).x); oVel = vec4(0); oTurn = texelFetch(uAQ, c, 0); }`;

/* ---- the light, the inks and the sky, shared by everything that is drawn ---- */
const light = `
uniform vec3 uEye, uSun, uSunC, uSkyC, uGroundC, uFogC, uFogD, uFillD, uFillC; uniform float uFog, uTime; uniform highp sampler2DShadow uShade; uniform mat4 uShadeM; uniform float uShadeR;
uniform vec3 uInkA[5], uInkB[5];
float shade(vec3 p, vec3 n) { vec4 s = uShadeM * vec4(p + n * uShadeR * 2.2, 1); vec3 c = s.xyz * .5 + .5; if (any(greaterThan(abs(s.xy), vec2(.99)))) return 1.; c.z -= .0009; vec2 e = vec2(1.1, .55) / vec2(textureSize(uShade, 0)); return (texture(uShade, c + vec3(e.x, e.y, 0)) + texture(uShade, c + vec3(-e.y, e.x, 0)) + texture(uShade, c + vec3(-e.x, -e.y, 0)) + texture(uShade, c + vec3(e.y, -e.x, 0))) * .25; }
vec3 press(vec4 w, vec3 ink[5]) { return ink[0] * mix(vec3(1), ink[1], w.r) * mix(vec3(1), ink[2], w.g) * mix(vec3(1), ink[3], w.b) * mix(vec3(1), ink[4], w.a); }
vec3 around(vec3 d) { float u = d.y * .5 + .5; vec3 c = mix(uGroundC, uSkyC, smoothstep(.25, .8, u)); float s = max(dot(d, uSun), 0.); return c * (.7 + .5 * sin(d.y * 14. + d.x * 5.)) + uSunC * (.35 * pow(s, 12.) + 1.6 * pow(s, 90.)); }
vec3 haze(vec3 c, vec3 p) { vec3 v = p - uEye; float d = length(v), f = 1. - exp(-pow(d * uFog, 1.5)); return mix(c, mix(uFogC, uFogD, smoothstep(-.05, .5, v.y / d)), f); }
float gloss = 1.;
/* varnished card: light on the front, light coming through from the back, gold leaf where the ink is gold */
vec3 varnish(vec3 col, vec3 p, vec3 n, float gold, float thin, float ao) {
  vec3 v = normalize(uEye - p), h = normalize(v + uSun); float nl = dot(n, uSun), sh = shade(p, n * sign(nl)), nv = max(dot(n, v), .02), f = .04 + .96 * pow(1. - nv, 5.), sp = pow(max(dot(n, h), 0.), 70.);
  vec3 lit = col * (uSunC * .36 * (max(nl, 0.) * sh + thin * max(-nl, 0.) * sh * mix(vec3(1), col, .5)) + mix(uGroundC, uSkyC, n.y * .5 + .5) * ao + uFillC * max(dot(n, uFillD), 0.) * ao), refl = around(reflect(-v, n));
  lit += uSunC * sp * sh * gloss * (.22 + 1.2 * gold) * step(0., nl); return mix(lit + refl * f * .5 * ao, refl * col * 1.25 + lit * .45, gold * .6);
}`;

const zig = `
/* the zigzag rings on the backs and the aces: distance from the middle, bent n times round */
float zig(vec2 p, float n, float deep) { float a = atan(p.y, p.x); return length(p) * (1. + deep * cos(a * n)); }
float band(float x, float w) { float f = fwidth(x) + 1e-4; x = abs(fract(x) - .5); return smoothstep(w - f, w + f, x); }`;

/* A sky is printed too. 0 is a dark room, 1 a sunburst, 2 evening, 3 night, 4 morning. */
export const sky = `${maths}${zig}
uniform vec3 uX, uY, uZ, uEye, uSun, uInkA[5], uInkB[5]; uniform vec2 uLens, uLook; uniform float uTime, uSkyMix, uBeat; uniform int uSky, uSky2; uniform sampler2DArray uCards;
in vec2 vUv; out vec4 o;
float heart(vec2 p) { p.x = abs(p.x); p.y += .55; if (p.y + p.x > 1.) return sqrt(dot(p - vec2(.25, .75), p - vec2(.25, .75))) - .35355; vec2 a = p - vec2(0, 1), b = p - .5 * max(p.x + p.y, 0.); return sqrt(min(dot(a, a), dot(b, b))) * sign(p.x - p.y); }
/* the disc of one of the aces, used as a sun. r is its size */
vec4 orb(vec2 p, float layer, float r) { vec2 u = p / r * vec2(.36, .26) * vec2(1, -1) + .5; vec4 w = textureLod(uCards, vec3(u, layer), 0.); return w; }
float cloud(vec2 p) { float a = 0., k = .5; for (int i = 0; i < 4; i++) { a += k * (sin(p.x + 1.7 * sin(p.y * 1.3 + float(i))) * cos(p.y * 1.7 - p.x * .4) * .5 + .5); p = p * 1.9 + 3.1; k *= .5; } return a; }
vec3 paint(int k, vec3 d) {
  if (k == 0) return mix(vec3(.010, .007, .006), vec3(.0025, .002, .003), clamp(d.y * 3. + .4, 0., 1.));
  if (k == 1) { vec2 p = d.xy / max(.12, 1. - d.z * .999 - .55) ; p = d.xy / (1. - d.z) * 2.; float r = length(p); float z = zig(p, 12., .10 + .03 * sin(uTime)); float l = log(z + .02) * 3.2 - uTime * .55, i = floor(l), m = mod(i, 4.); vec3 c = m < .5 ? uInkA[1] : m < 1.5 ? uInkA[2] : m < 2.5 ? uInkB[0] : uInkB[3]; float line = band(l + .5, .43); c = mix(c * 1.15, uInkA[4], line * smoothstep(.02, .2, r)); return mix(c, vec3(3.4, 2.5, 1.3), exp(-r * r * 26.)) + vec3(1.2, .7, .25) * exp(-r * 3.4); }
  if (k == 2) {
    float e = asin(clamp(d.y, -1., 1.)), a = atan(d.x, -d.z); vec3 lo = vec3(1.25, .62, .22), mi = vec3(1.05, .24, .34), hi = vec3(.10, .16, .52); vec3 c = mix(lo, mi, smoothstep(.0, .3, e)); c = mix(c, hi, smoothstep(.22, .95, e));
    float cl = cloud(vec2(a * 3.2 + uTime * .012, e * 9.)), tone = smoothstep(.42, .78, cl) * smoothstep(1.1, .2, e) * smoothstep(-.02, .1, e); float f = e * 74. + 3.2 * cl + .8 * sin(a * 9. + uTime * .1); float w = fwidth(f), ln = smoothstep(.5 * tone + w, .5 * tone - w, abs(fract(f) - .5) * 1.02 + .02); c = mix(c, vec3(1.45, 1.0, .72), ln * .85);
    vec2 s = vec2(a, e - .30) / .27; float h = heart(s * vec2(1, 1.) * .52); float fw = fwidth(h) + 1e-4; float inside = smoothstep(fw, -fw, h);
    c += vec3(1.1, .35, .16) * exp(-max(h, 0.) * 2.6) * .55; float rays = smoothstep(.0, .12, sin(atan(s.y, s.x) * 24. + uTime * .15)); c = mix(c, vec3(1.6, .9, .3), .28 * rays * exp(-max(h, 0.) * 1.3) * (1. - inside));
    float z = zig(s * vec2(1, 1.) + vec2(0, .02), 16., .09) * 7.2 - uTime * .7, m = mod(floor(z), 3.); vec3 q = m < .5 ? vec3(1.9, .12, .16) : m < 1.5 ? vec3(2.1, 1.3, .3) : vec3(2.1, 1.75, 1.3); q = mix(q, vec3(.25, .02, .06), band(z + .5, .44)); q = mix(q, vec3(1.9, .1, .14), smoothstep(-.10, -.085, h));
    vec2 y = s / vec2(.36, .36); float lid = abs(y.y) - (1. - y.x * y.x) * .62; float fl = fwidth(lid) + 1e-4; if (abs(y.x) < 1.1) { vec3 eye = vec3(2., 1.75, 1.4); vec2 g = y - uLook * vec2(.34, .2); float ir = length(g); eye = mix(eye, mix(vec3(.05, .16, .6), vec3(.15, .5, 1.1), step(.5, fract(atan(g.y, g.x) * 24. / TAU))), smoothstep(.42 + .02, .42, ir)); eye = mix(eye, vec3(.01), smoothstep(.22, .20, ir)); eye = mix(eye, vec3(2.4), smoothstep(.08, .06, length(g - vec2(-.1, .12)))); q = mix(q, vec3(.06, .01, .03), smoothstep(.10 + fl, .10 - fl, lid)); q = mix(q, eye, smoothstep(fl, -fl, lid)); }
    return mix(c, q, inside);
  }
  if (k == 3) {
    d.y = abs(d.y); float e = asin(clamp(d.y, -1., 1.)), a = atan(d.x, -d.z); vec3 c = mix(vec3(.05, .10, .30), vec3(.008, .012, .05), smoothstep(0., .7, e)); c += vec3(.35, .12, .20) * exp(-e * 9.) * .6;
    vec2 m = vec2(a, e - .405) / .125; float r = length(m); float z = zig(m, 18., .05 / (1. + r * .2)) * 5.; float ln = 1. - band(z - uTime * .12, .5 - .24 * exp(-max(0., r - 1.) * .62)); ln = clamp(1. - ln, 0., 1.); if (r > 1.) c += vec3(.95, .62, .2) * ln * exp(-(r - 1.) * .55) * .75;
    vec3 moon = vec3(1.55, 1.35, 1.0); float zz = zig(m, 18., .06) * 6.5 + uTime * .2, q = mod(floor(zz), 2.); moon = mix(q < .5 ? vec3(1.6, 1.35, .95) : vec3(1.35, .85, .28), vec3(.16, .10, .22), band(zz + .5, .44)); vec2 y = m / .62; float lid = abs(y.y) - (1. - y.x * y.x) * .6, fl = fwidth(lid) + 1e-4;
    if (abs(y.x) < 1.1) { vec3 eye = vec3(1.7, 1.5, 1.2); vec2 g = y - uLook * vec2(.34, .2); float ir = length(g); eye = mix(eye, mix(vec3(.5, .02, .06), vec3(1.2, .16, .1), step(.5, fract(atan(g.y, g.x) * 24. / TAU))), smoothstep(.44, .42, ir)); eye = mix(eye, vec3(.01), smoothstep(.22, .2, ir)); eye = mix(eye, vec3(2.), smoothstep(.08, .06, length(g - vec2(-.1, .12)))); moon = mix(moon, vec3(.05, .02, .07), smoothstep(.1 + fl, .1 - fl, lid)); moon = mix(moon, eye, smoothstep(fl, -fl, lid)); }
    float mw = fwidth(r) + 1e-4; c = mix(c, moon, smoothstep(1. + mw, 1. - mw, r));
    vec2 g = vec2(a * 26., e * 30.), id = floor(g), f = fract(g) - .5; float n = rnd(id.x + 200., id.y + 50.); if (n > .72) { f -= (vec2(rnd(id.x + 200., id.y + 90.), rnd(id.x + 300., id.y + 50.)) - .5) * .6; float s = .05 + .10 * rnd(id.x + 200., id.y + 130.), l = pow(abs(f.x) / s, .62) + pow(abs(f.y) / s, .62); c += vec3(1.3, 1.1, .8) * smoothstep(1.15, .75, l) * (.65 + .35 * sin(uTime * 2. + n * 90.)) * smoothstep(1.05, 1.5, r); }
    return c;
  }
  float e = asin(clamp(d.y, -1., 1.)), a = atan(d.x, -d.z); vec3 c = mix(vec3(.98, .70, .52), vec3(.20, .46, .80), smoothstep(-.02, .62, e)); float cl = cloud(vec2(a * 2.6 + uTime * .01, e * 8.)), tone = smoothstep(.4, .8, cl) * smoothstep(1.2, .3, e); float f = e * 62. + 3. * cl, w = fwidth(f); return mix(c, vec3(1.15, 1.08, .96), smoothstep(.5 * tone + w, .5 * tone - w, abs(fract(f) - .5) + .02) * .8);
}
void main() { vec2 s = (vUv * 2. - 1.) * uLens; vec3 d = normalize(uX * s.x + uY * s.y - uZ); vec3 c = paint(uSky, d); if (uSkyMix > 0.) c = mix(c, paint(uSky2, d), uSkyMix); o = vec4(c, 1); }`;

/* ---- cards ---- */
const cardV = `${maths}
uniform int uAcross, uDown; uniform sampler2D uPos, uOff, uTurn, uHero; uniform mat4 uVP; uniform float uMirror; uniform int uFirst;
struct Card { vec3 p, n; float size, kind; int id; };
vec2 aP;
Card place() { Card c; int per = (uAcross + 1) * (uDown + 1), v = gl_VertexID % per; aP = vec2(float(v % (uAcross + 1)) / float(uAcross), float(v / (uAcross + 1)) / float(uDown)) - .5; c.id = gl_VertexID / per + uFirst; ivec2 t = ivec2(c.id % ${ROW}, c.id / ${ROW}); vec4 P = texelFetch(uPos, t, 0), Q = texelFetch(uTurn, t, 0); float k = texelFetch(uOff, t, 0).w; c.kind = floor(P.w / 1024.); c.size = mod(P.w, 1024.); if (abs(k) < 1e-3) k = 1e-3; float a = k * aP.y; vec3 l = vec3(aP.x * .716, sin(a) / k, (1. - cos(a)) / k); c.p = P.xyz + spin(Q, l) * c.size; c.n = spin(Q, vec3(0, -sin(a), cos(a))); c.p.y *= uMirror; c.n.y *= uMirror; return c; }`;
export const cardShadow = [`${cardV} void main() { Card c = place(); gl_Position = c.size < .004 ? vec4(2, 2, 2, 1) : uVP * vec4(c.p, 1); }`, `void main() {}`];
export const cards = [`${cardV}
uniform vec2 uCells; uniform float uMixB, uCourts; out vec3 vP, vN; out vec2 vUv; flat out vec2 vTile; flat out vec4 vCard; flat out vec4 vLook;
void main() { Card c = place(); float id = float(c.id); vP = c.p; vN = c.n; vUv = aP + .5; vTile = vec2(0); vLook = vec4(0, c.kind, rnd(id, 51.), c.size);
  if (c.id < ${HERO}) { vCard = texelFetch(uHero, ivec2(c.id, 3), 0); vLook.x = 0.; }
  else { float f = floor(rnd(id, 50.) * 27.); if (rnd(id, 52.) < uCourts) f = floor(rnd(id, 53.) * 16.); if (c.kind == 1.) f = 16. + floor(rnd(id, 54.) * 11.); vCard = vec4(f, 29, 0, 0); vLook.x = step(rnd(id, 55.), uMixB); if (c.kind == 5.) { float n = uCells.x * uCells.y, j = float(uint(c.id - ${HERO}) * 7919u % uint(n)); vTile = vec2(mod(j, uCells.x), floor(j / uCells.x)); } }
  gl_Position = c.size < .004 ? vec4(2, 2, 2, 1) : uVP * vec4(c.p, 1); }`,
`${maths}${zig}${light}
uniform sampler2DArray uCards; uniform sampler2D uBig, uBig2; uniform vec2 uLook, uCells; uniform float uMirror, uOp, uSlip, uTile, uGlow, uMine; in vec3 vP, vN; in vec2 vUv; flat in vec2 vTile; flat in vec4 vCard, vLook; out vec4 o;
/* the eyes on a court card follow you: layers 0 to 3 are kings, 4 to 7 queens, 8 to 11 jacks, 27 the joker */
vec4 eyes(vec4 w, vec2 u, float f, float seed) { vec2 q = (u - .5) * vec2(716, 1000), l = uLook * vec2(1, -1); if (q.y > 0.) { q = -q; l = -l; } float s = sign(q.x), wide = f > 26. ? 21. : f < 4. ? 19. : f < 8. ? 21. : 19., high = f > 26. ? 15. : f < 4. ? 12.5 : f < 8. ? 14. : 13.5; vec2 e = vec2(q.x - s * (f > 26. ? 28. : 27.), q.y + (f < 4. ? 265. : 262.)); if (abs(e.x) > wide || abs(e.y) > high) return w;
  float blink = smoothstep(.985, 1., sin(uTime * 1.3 + seed * 80.)), in_ = 1. - e.x * e.x / (wide * wide) - abs(e.y) / (high * .8); e -= l * vec2(5.5, 3.5); float r = length(e), a = min(fwidth(r) * .6 + .3, 3.); float iris = smoothstep(9.4 + a, 9.4 - a, r) * smoothstep(-.02, .12, in_); w = mix(w, vec4(0, .15, 1., .35), iris); w = mix(w, vec4(0, 0, 0, 1), smoothstep(6. + a, 6. - a, r) * iris); w = mix(w, vec4(0), smoothstep(2.4 + a, 2.4 - a, length(e - vec2(-3, -3))) * iris); return mix(w, vec4(.15, .1, 0, .0), blink * smoothstep(0., .1, in_)); }
void main() {
  bool front = gl_FrontFacing == (uMirror > 0.); vec2 u = vec2(front ? vUv.x : 1. - vUv.x, 1. - vUv.y); float layer = front ? vCard.x : vCard.y;
  vec2 q = abs(u - .5) * vec2(716, 1000) - vec2(358, 500) + 46.; float edge = length(max(q, 0.)) - 46.; float cut = clamp(.5 - edge / max(fwidth(edge), .01), 0., 1.); if (cut < .02) discard;
  vec4 w; if (uSlip > 0.) { float s = uSlip * (.5 + vLook.z); vec2 a = vec2(cos(uTime * .7 + vLook.z * 6.), sin(uTime * .9 + vLook.z * 9.)) * s; w = vec4(texture(uCards, vec3(u + a, layer)).r, texture(uCards, vec3(u + a.yx * vec2(-1, 1), layer)).g, texture(uCards, vec3(u - a, layer)).b, texture(uCards, vec3(u, layer)).a); } else w = texture(uCards, vec3(u, layer));
  if (layer < 12. || layer == 27.) w = eyes(w, u, layer, vLook.z);
  vec3 n = normalize(vN) * (front ? 1. : -1.); float kind = vLook.y, thin = .5; vec3 col;
  if (!front && uOp > 0. && layer > 28.5 && layer < 29.5) {   /* the back starts to move */
    vec2 p = (u - .5) * vec2(1.43, 2.); float z = zig(p, 12., .11 + .05 * sin(uTime * 1.4 + vLook.z * 9.)) * 7. - uTime * 1.1 - vLook.z * 4., m = mod(floor(z), 4.), f = fwidth(z); vec4 g = m < .5 ? vec4(1, 0, 0, 0) : m < 1.5 ? vec4(0) : m < 2.5 ? vec4(0, 0, 1, 0) : vec4(0, 1, 0, 0); g = mix(g, vec4(0, 0, 0, 1), band(z + .5, .43)); g = mix(g, vec4(.3, .25, .3, .15), smoothstep(.35, 1., f)); g = mix(g, vec4(0), smoothstep(-26., -30., edge) < .5 ? 1. : 0.); vec2 e = p / vec2(.2, .2); if (abs(e.y) - (1. - e.x * e.x) * .7 < .1 && abs(e.x) < 1.05) g = w; w = mix(w, g, uOp); }
  col = press(w, uInkA); if (vLook.x > .5) col = press(w, uInkB);
  if (kind == 1.) col = mix(col, uInkA[0] * 1.06, .5) * (.72 + .36 * vLook.z); else if (kind == 2.) col = vec3(.98, .42, .50) * (.8 + .2 * w.r); else if (kind == 3.) col = vec3(.035, .015, .04); else if (kind == 4.) col = vec3(1.6, 1.5, 1.4);
  float gold = w.g * (1. - w.a) * (1. - .7 * max(w.r, w.b));
  if (kind == 5.) { vec2 at = (vTile + u) / uCells, gx = dFdx(at), gy = dFdy(at); vec4 b = front ? textureGrad(uBig, at, gx, gy) : textureGrad(uBig2, at, gx, gy); if (front && uMine < 12.) b = eyes(b, at, uMine, .3); vec3 c = press(b, uInkA); col = mix(c * mix(vec3(1), press(w, uInkA) / uInkA[0], .8), c, uTile); gold = 0.; gloss = 1. - .88 * min(1., uTile * 2.5); cut = mix(cut, 1., uTile); thin *= 1. - uTile; vec2 k = max(abs(at - .5) * vec2(716, 1000) - vec2(312, 454), 0.); if (length(k) > 46.) discard; }
  vec3 c = varnish(col, vP, n, gold * (1. - uTile), thin, 1.);
  if (kind == 6.) { float r = length((vP - vec3(0, 108. * uMirror, -200.)) * vec3(1, 1.18, 0)) / 175., f = abs(dot(n, normalize(uEye - vP))); vec3 t = mix(mix(vec3(1.9, 1.15, .42), vec3(1.25, .30, .52), smoothstep(.18, .5, r)), vec3(.22, .42, 1.25), smoothstep(.45, .95, r)); c = c * .35 + (col * .8 + .2) * t * (.22 + 1.5 * f * f * f * f) * (.55 + .9 * vLook.z); } c += col * vCard.z * uGlow; o = vec4(haze(c, vP), cut); }`];

/* ---- the card table ---- */
export const table = [`layout(location=0) in vec2 aP; uniform mat4 uVP; uniform vec4 uTable; out vec3 vP; void main() { vP = vec3(aP.x * uTable.z * 60. + uTable.x, uTable.w, aP.y * uTable.z * 60. + uTable.y); gl_Position = uVP * vec4(vP, 1); }`,
`${maths}${light} uniform vec4 uTable; uniform float uLamp; in vec3 vP; out vec4 o; float h(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); } float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
void main() { vec2 p = (vP.xz - uTable.xy) / uTable.z; float d = length(p * vec2(1, 1.25)), w = fwidth(p.x) * 60.; float fib = mix(vn(p * vec2(90, 34) + vn(p * 7.) * 6.) * .5 + vn(p.yx * vec2(120, 40) + 9.) * .5, .5, clamp(w * .8 - .2, 0., 1.)); vec3 c = vec3(.012, .125, .062) * (.62 + .8 * fib) * (.86 + .28 * vn(p * 1.3)); float ring = smoothstep(.02, .0, abs(d - 6.1) - .035); c = mix(c, vec3(.42, .27, .07), ring * .6); float pool = exp(-pow(d / 5.4, 2.6)), sh = shade(vP, vec3(0, 1, 0)); c = c * (uSunC * sh * pool * uLamp * .72 + uSkyC * .35); o = vec4(haze(c, vP), 1); }`];

/* ---- the court, waist deep. uHalf is 1 above the water and -1 for the other half, which is turned round, not mirrored ---- */
export const court = [`${maths}
layout(location=0) in vec2 aP; uniform mat4 uVP; uniform sampler2D uRelief; uniform vec3 uPlace; uniform vec4 uPose; uniform float uHalf, uSize, uTime; out vec3 vP, vT, vB, vN; out vec2 vUv;
void main() { vec2 q = vec2(aP.x * 500., (aP.y + .5) * 440. - 6.); vUv = vec2(.5 + q.x / 716., .5 - q.y / 1000.); vec4 r = textureLod(uRelief, vUv, 0.); float up = q.y / 440.; vec3 p = vec3(q, r.r * 92. * smoothstep(.0, .25, r.a));
  float head = smoothstep(.36, .5, up); vec3 nk = vec3(0, 190, 40), l = p - nk; float yaw = uPose.x * head, nod = uPose.y * head, tilt = uPose.z * head; l.xy = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * l.xy; l.xz = mat2(cos(yaw), -sin(yaw), sin(yaw), cos(yaw)) * l.xz; l.yz = mat2(cos(nod), sin(nod), -sin(nod), cos(nod)) * l.yz; p = nk + l; p.x += up * up * 26. * uPose.w; p.z -= p.x * p.x * .0009; p.y += (sin(uTime * .9 + uPlace.x) * 4.) * up;
  vec3 T = vec3(1, 0, -p.x * .0018), B = vec3(0, 1, 0), N = vec3(p.x * .0018, 0, 1); T.xz = mat2(cos(yaw), -sin(yaw), sin(yaw), cos(yaw)) * T.xz; N.xz = mat2(cos(yaw), -sin(yaw), sin(yaw), cos(yaw)) * N.xz; p.xy *= uHalf; T.xy *= uHalf; B.xy *= uHalf; N.xy *= uHalf; vP = uPlace * vec3(1, uHalf, 1) + p * uSize; vT = T; vB = B; vN = N; gl_Position = uVP * vec4(vP, 1); }`,
`${maths}${light} uniform sampler2D uPlates, uRelief; uniform vec2 uLook, uSight; uniform vec3 uWho; uniform float uHalf, uLit, uOp; in vec3 vP, vT, vB, vN; in vec2 vUv; out vec4 o;
void main() { if (vP.y * uHalf < 0.) discard; vec4 r = texture(uRelief, vUv); float cut = clamp((r.a - .5) / max(fwidth(r.a), .02) + .5, 0., 1.); if (cut < .02) discard; vec2 e = 1.4 / vec2(textureSize(uRelief, 0)); float hx = texture(uRelief, vUv + vec2(e.x, 0)).r - texture(uRelief, vUv - vec2(e.x, 0)).r, hy = texture(uRelief, vUv - vec2(0, e.y)).r - texture(uRelief, vUv + vec2(0, e.y)).r;
  vec4 w = texture(uPlates, vUv); vec2 q = (vUv - .5) * vec2(716, 1000); float s = sign(q.x); vec2 g = vec2(q.x - s * 27., q.y + uSight.y) - uLook * vec2(6., -4.); float ir = length(g), a = fwidth(ir) + .1, ball = smoothstep(.3, .7, r.g), lid = smoothstep(.0, 1., uWho.z);
  if (abs(q.y + 262.) < 24. && abs(q.x) < 52.) { float sp = step(.5, fract(atan(g.y, g.x) * 18. / TAU)); w = mix(w, mix(vec4(0, .1, .9, .0), vec4(0, .3, .5, 0), sp), smoothstep(9.4 + a, 9.4 - a, ir) * ball); w = mix(w, vec4(0, 0, 0, 1), smoothstep(5. + a, 5. - a, ir) * ball); w = mix(w, vec4(0), smoothstep(2.2 + a, 2.2 - a, length(g - vec2(-3., -3.))) * ball); w = mix(w, vec4(.12, .06, 0, .0), ball * step(q.y + uSight.y, mix(-20., 20., lid))); }
  vec3 n = normalize(normalize(vN) - (normalize(vT) * hx + normalize(vB) * hy) * 9.); vec3 col = press(w, uInkA); float gold = r.b * smoothstep(.4, .8, w.g) * (1. - w.a);
  vec3 c = varnish(col, vP, n, gold, 0., smoothstep(-.05, .35, r.r) * .6 + .4); vec3 rim = pow(1. - max(dot(n, normalize(uEye - vP)), 0.), 3.) * uSkyC; c += rim * .6 + col * uLit; o = vec4(haze(c, vP), cut); }`];

/* ---- still water: what is under it, a little out of true ---- */
export const water = [`layout(location=0) in vec2 aP; uniform mat4 uVP; uniform vec3 uEye; out vec3 vP; void main() { vP = vec3(aP.x * 900. + uEye.x, 0, aP.y * 900. + uEye.z); gl_Position = uVP * vec4(vP, 1); }`,
`${maths}${light} uniform sampler2D uUnder; uniform vec2 uRes; uniform float uRough; uniform vec4 uDrops[4]; in vec3 vP; out vec4 o;
vec2 slope(vec2 p) { vec2 g = vec2(0); float a = .4; for (int i = 0; i < 5; i++) { vec2 d = vec2(cos(a), sin(a)); float k = .22 * pow(1.75, float(i)); g += d * cos(dot(p, d) * k + uTime * sqrt(k) * 1.5) * .5; a += 2.1; } return g; }
void main() { vec3 v = vP - uEye; float d = length(v); v /= d; vec2 g = slope(vP.xz) * .012 * uRough; for (int i = 0; i < 4; i++) { vec2 r = vP.xz - uDrops[i].xy; float l = length(r) + 1e-3, t = uTime - uDrops[i].z, x = l - t * 9.; g += r / l * sin(x * 1.6) * exp(-x * x * .035) * uDrops[i].w * exp(-t * .5) * step(0., t); }
  vec2 uv = gl_FragCoord.xy / uRes + g * vec2(1., 2.2) * (30. / (30. + d)) * vec2(1.4); vec3 c = texture(uUnder, clamp(uv, .002, .998)).rgb; float f = .04 + .96 * pow(1. - max(-v.y, 0.), 4.); c *= mix(vec3(.30, .42, .62), vec3(.92, .94, 1.), clamp(f * 1.6 + .35, 0., 1.)); vec3 n = normalize(vec3(-g.x * 3., 1, -g.y * 3.)); vec3 h = normalize(uSun - v); c += uSunC * pow(max(dot(n, h), 0.), 260.) * .6; o = vec4(haze(c, vP), 1); }`];

/* ---- after the picture is drawn ---- */
export const down = `uniform sampler2D uSrc; uniform float uKnee; in vec2 vUv; out vec4 o; void main() { vec2 e = .5 / vec2(textureSize(uSrc, 0)) * 2.; vec3 c = texture(uSrc, vUv).rgb * 4. + texture(uSrc, vUv + e).rgb + texture(uSrc, vUv - e).rgb + texture(uSrc, vUv + vec2(e.x, -e.y)).rgb + texture(uSrc, vUv - vec2(e.x, -e.y)).rgb; c = min(c / 8., vec3(24.)); if (uKnee > 0.) { float l = max(c.r, max(c.g, c.b)); c *= max(0., l - uKnee) / max(l, 1e-4); } o = vec4(c, 1); }`;
export const upward = `uniform sampler2D uSrc, uUp; uniform float uK; in vec2 vUv; out vec4 o; void main() { vec2 e = 1. / vec2(textureSize(uSrc, 0)); vec3 c = vec3(0); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture(uSrc, vUv + vec2(i, j) * e).rgb * float((2 - abs(i)) * (2 - abs(j))); o = vec4(c / 16. * uK + texture(uUp, vUv).rgb, 1); }`;
export const finish = `uniform sampler2D uSrc, uBloom; uniform float uTime, uDark, uExp, uVig, uGlare; in vec2 vUv; out vec4 o;
vec3 film(vec3 x) { x = max(vec3(0), x); return x * (1. + x * .06) / (1. + x * .62) * 1.42; }
void main() { vec3 c = texture(uSrc, vUv).rgb + texture(uBloom, vUv).rgb * uGlare; vec2 p = vUv - .5; c *= uExp * (1. - uVig * dot(p, p) * 1.9); c = film(c); float l = dot(c, vec3(.3, .6, .1)); c = max(vec3(0), mix(vec3(l), c, 1.1)) * uDark; c = pow(min(c, 1.), vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .42); float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)) + uTime * 7.)); o = vec4(c + (g - .5) / 255. * 1.6, 1); }`;
