// Shader pieces that more than one program uses.
export const LIGHTS = 4;
export const NOISE = `
float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec3 h33(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return s; }
`;
export const TURN = `
vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 unturn(vec4 q, vec3 v) { return turn(vec4(-q.xyz, q.w), v); }
`;
/** The colours of the light in the room. The environment map holds three masks: candle flames, gilt, and sky. */
export const ENV = `
uniform samplerCube uEnv; uniform vec3 uHot, uGold, uSky, uDark;
vec3 around(vec3 d, float lod) { vec3 m = textureLod(uEnv, d, lod).rgb; return uDark + m.r * uHot + m.g * uGold + m.b * uSky; }
`;
/** Everything solid is lit by the chandeliers nearest to its room. Each throws a net of bent light that turns with it. */
export const LIT = `
#define NL ${LIGHTS}
uniform vec4 uLp[NL], uLq[NL]; uniform vec3 uLc[NL], uUp, uDown; uniform samplerCube uNet; uniform float uGlint, uNetK, uTrip, uDim, uTime;
${TURN}
${ENV}
vec3 lit(vec3 P, vec3 N, vec3 V, vec3 albedo, float metal, float rough, float ao) {
  vec3 dif = mix(uDown, uUp, N.y * .5 + .5) * ao, spe = vec3(0); float nv = max(dot(N, V), .05), a = rough * rough, a2 = a * a;
  for (int i = 0; i < NL; i++) {
    vec3 L = uLp[i].xyz - P; float q = dot(L, L); L *= inversesqrt(q); float nl = max(dot(N, L), 0.); if (uLp[i].w <= 0.) continue;
    vec3 net = textureLod(uNet, unturn(uLq[i], -L), 0.).rgb * 2.; vec3 r = uLc[i] * (uLp[i].w / (q + 1.2)) * mix(vec3(1), net, uNetK);
    dif += r * (nl * .92 + .08) * mix(ao, 1., .4); vec3 H = normalize(L + V); float nh = max(dot(N, H), 0.), k = nh * nh * (a2 - 1.) + 1.; spe += r * nl * a2 / (k * k) * .8;
  }
  vec3 f0 = mix(vec3(.04), albedo, metal), F = f0 + (1. - f0) * pow(1. - nv, 5.) * (1. - rough);
  return dif * albedo * (1. - metal * .75) + spe * F + around(reflect(-V, N), 1.5 + rough * 4.) * F * ao * uGlint;
}
`;
/** The building starts to sway like weed. */
export const SWAY = `
uniform float uSway, uClock;
vec3 sway(vec3 p) { float h = p.y * .1; vec3 q = p; q.x += uSway * h * (sin(p.z * .35 + uClock * .8) + .5 * sin(p.y * .9 - uClock * 1.3 + p.x)); q.z += uSway * h * (sin(p.x * .31 - uClock * .7) + .5 * sin(p.y * .8 + uClock * 1.1 + p.z)); q.y += uSway * .35 * sin(p.x * .4 + p.z * .45 + uClock) * h; return q; }
`;
