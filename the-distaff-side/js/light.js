// GLSL shared by everything in the world: how wool takes light, and what the air and the sea do to it.
export const LIGHT = `
uniform vec3 uEye, uSun, uSunCol, uSky, uBounce, uFogCol, uFogGlow; uniform vec4 uFog, uSea; uniform vec3 uSeaCol, uGlow; uniform vec4 uLamp;
uniform mat4 uShadowM; uniform sampler2DShadow uShadow;
float hash1(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
float hash2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float shadowAt(vec3 p, vec3 n){
  vec3 c = (uShadowM * vec4(p + n * .025, 1.)).xyz * .5 + .5; vec2 e = abs(c.xy - .5); float edge = smoothstep(.5, .42, max(e.x, e.y));
  if (edge <= 0. || c.z > 1.) return 1.;
  float s = texture(uShadow, c) * 2.; const float r = 1.3 / 2048.;
  s += texture(uShadow, c + vec3(r, r * .5, 0)) + texture(uShadow, c + vec3(-r, -r * .5, 0)) + texture(uShadow, c + vec3(-r * .5, r, 0)) + texture(uShadow, c + vec3(r * .5, -r, 0));
  return mix(1., s / 6., edge);
}
// Light from the surface of the sea: thin moving lines on whatever is under it.
float ripple(vec2 p, float t){ vec2 q = p; float a = 0.; for (int i = 0; i < 3; i++) { q += vec2(sin(q.y * 1.7 + t), cos(q.x * 1.5 - t * .8)) * .55; a += 1. / (1. + 34. * abs(sin(q.x + q.y * .6 + float(i)))); q *= 1.35; } return a; }
// Wool scatters light into its own halo: soft terminator, bright edge against the sun, warm folds.
vec3 wool(vec3 base, vec3 n, vec3 p, float ao, float sh, float fuzz){
  vec3 v = normalize(uEye - p); float nl = dot(n, uSun), depth = uSea.x - p.y, wet = uSea.y * smoothstep(0., .5, depth);
  vec3 sun = uSunCol * mix(vec3(1), exp(-max(depth, 0.) * uSea.z * vec3(1.1, .45, .3)) * (.55 + 1.5 * ripple(p.xz * 1.1 + p.y * .4, uSea.w)), wet);
  float d = max(0., (nl + .32) / 1.32); d *= .35 + .65 * d;
  float edge = pow(1. - clamp(abs(dot(n, v)), 0., 1.), 2.6), back = pow(.5 + .5 * dot(-v, uSun), 3.);
  vec3 fold = pow(max(base, 1e-4), vec3(1. + .35 * (1. - ao)));
  vec3 c = fold * sun * d * sh * mix(.6, 1., ao) + sqrt(base) * sun * edge * fuzz * (.1 + .85 * back) * mix(.25, 1., sh);
  c += fold * mix(uBounce, uSky, n.y * .5 + .5) * ao * (1. + fuzz * edge * .8);
  c += fold * (uSunCol * .13 + uSky * .16) * max(0., dot(n, v) + .25) * ao; // a sheet of card held up beside the camera
  vec3 l = uLamp.xyz - p; float q = dot(l, l); c += fold * uGlow * uLamp.w * max(0., (dot(n, l) / sqrt(q + 1e-4) + .4) / 1.4) / (1. + q * .55) * ao;
  return c;
}
vec3 air(vec3 c, vec3 p){
  vec3 d = p - uEye; float dist = length(d); d /= dist;
  float wetPart = uSea.y > 0. ? clamp(min(uSea.x - min(uEye.y, p.y), abs(d.y) * dist) / max(abs(d.y) * dist, 1e-4), 0., 1.) * step(min(uEye.y, p.y), uSea.x) : 0.;
  if (uSea.y > 0. && max(uEye.y, p.y) < uSea.x) wetPart = 1.;
  float dry = dist * (1. - wetPart), wet = dist * wetPart, low = exp(-max(p.y, 0.) * uFog.y);
  float f = 1. - exp(-pow(dry * uFog.x, 1.35) * mix(.6, 1., low)); f = min(f, uFog.z);
  c = mix(c, uFogCol + uFogGlow * pow(max(0., dot(d, uSun)), 6.), f);
  if (wet > 0.) { vec3 k = exp(-wet * uSea.z * vec3(1.25, .62, .5) - max(0., uSea.x - p.y) * .02); float w = 1. - exp(-wet * uSea.z * .9); c = mix(c * k, uSeaCol * (1. + .5 * d.y), w); }
  return c;
}
// The scene is drawn into ten bits a channel, so light is folded into 0..1 first. post.js unfolds it.
vec3 fold10(vec3 c){ c = max(c, 0.); return sqrt(c / (1. + c)); }
`;

// Felt from the fibre sheet, laid on from three sides.
export const FELT = `
uniform sampler2D uFelt;
vec4 felt(vec3 p, vec3 n, float s, out vec3 bend){
  vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z; p *= s;
  vec4 a = texture(uFelt, p.zy), b = texture(uFelt, p.xz + .37), c = texture(uFelt, p.xy + .71);
  bend = vec3(0, a.y - .5, a.x - .5) * w.x + vec3(b.x - .5, 0, b.y - .5) * w.y + vec3(c.x - .5, c.y - .5, 0) * w.z;
  return a * w.x + b * w.y + c * w.z;
}
`;
