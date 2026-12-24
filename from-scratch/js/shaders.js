// Everything scratched goes into one picture first (the mask): red is how far the wax is gone, green is red times the scratch's own hue.
// The last pass shows foil where the wax is gone.

const head = '#version 300 es\nprecision highp float;\nprecision highp int;\n';

export const quadVS = head + 'out vec2 uv; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1); uv = p * 2.; gl_Position = vec4(p * 4. - 1., 0, 1); }';

// Baked once, tiles: white noise, soft noise, a random number per facet, fibres.
export const noiseFS = head + `in vec2 uv; out vec4 o;
float h(vec2 p) { uvec2 q = uvec2(ivec2(p) + 4096) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; n *= 2246822519u; n ^= n >> 13; return float(n) / 4294967295.; }
float n(vec2 p, float w) { vec2 i = floor(p), f = p - i; f = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 a = mod(i, w), b = mod(i + 1., w); return mix(mix(h(a), h(vec2(b.x, a.y)), f.x), mix(h(vec2(a.x, b.y)), h(b), f.x), f.y); }
void main() {
  vec2 p = gl_FragCoord.xy; float s = 0., a = .5; for (float w = 4.; w < 200.; w *= 2.) { s += a * n(p / 512. * w + w, w); a *= .55; }
  float f = .5 * n(p / 512. * vec2(6., 180.) + 7., 360.) + .5 * n(p / 512. * vec2(12., 360.) + 3., 720.);
  o = vec4(h(p + 900.), clamp((s - .55) * 1.9 + .5, 0., 1.), h(p + 2100.), f);
}`;

// One piece of a scratch: a capsule from a to b in pixels.
export const lineVS = head + `layout(location=0) in vec4 ab; layout(location=1) in vec4 how; // width, strength, hue, place along the scratch
uniform vec2 size; out vec2 p; flat out vec4 e; flat out vec4 h;
void main() {
  vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1), d = ab.zw - ab.xy; float l = max(length(d), 1e-4), r = how.x * .5 + 1.2; d /= l;
  p = mix(ab.xy, ab.zw, c.x) + d * (c.x * 2. - 1.) * r + vec2(-d.y, d.x) * (c.y * 2. - 1.) * r; e = ab; h = how; gl_Position = vec4(p / size * 2. - 1., 0, 1); gl_Position.y *= -1.;
}`;
export const lineFS = head + `in vec2 p; flat in vec4 e; flat in vec4 h; uniform sampler2D noise; out vec4 o;
void main() {
  vec2 d = e.zw - e.xy, q = p - e.xy; float l = dot(d, d), t = l > 0. ? clamp(dot(q, d) / l, 0., 1.) : 0., side = (q.x * d.y - q.y * d.x) / sqrt(max(l, 1e-6)), away = length(q - d * t), r = h.x * .5, u = h.w + t;
  // wax never comes off cleanly: the edge wanders, and thin streaks stay behind along the scratch
  float edge = texture(noise, vec2(u * .0075, h.w * .00003 + sign(side) * .13)).g - .5, streak = texture(noise, vec2(u * .0065, side * .0042 + .3)).a;
  float k = clamp(r * (1. + edge * 1.3) - away + .5, 0., 1.); k *= mix(1., smoothstep(.30, .56, streak + (1. - away / max(r, .5)) * .16), clamp((h.x - 2.) * .4, 0., .92));
  k *= h.y; if (k < .004) discard; o = vec4(k, k * h.z, 0, 1);
}`;

// Puts the wax back inside a closed outline, so that what walks in front hides what is behind.
export const fillVS = head + 'layout(location=0) in vec2 p; uniform vec2 size; void main() { gl_Position = vec4(p / size * 2. - 1., 0, 1); gl_Position.y *= -1.; }';
export const fillFS = head + 'out vec4 o; void main() { o = vec4(0, 0, 0, 1); }';

const foil = `
uniform sampler2D mask, noise, steps; uniform vec2 size, light; uniform vec4 globe; uniform vec3 layers; uniform float time, dpr, drawn, lit;
const float TAU = 6.2831853;
const vec3 inks[7] = vec3[7](vec3(1., .16, .47), vec3(1., .33, .13), vec3(1., .72, .16), vec3(.42, .93, .36), vec3(.08, .86, .84), vec3(.16, .42, 1.), vec3(.60, .20, 1.));
vec3 spectrum(float t) { t = fract(t) * 7.; int i = int(t); float f = t - float(i); return mix(inks[i], inks[(i + 1) % 7], f * f * (3. - 2. * f)); }
// Holographic foil. Its grooves throw a fan of colour round the light, broken into bands, bent by the unevenness of the sheet. Away from the
// light it is deep and dark, near it nearly white.
vec3 foil(vec2 p, float hue, float soft) {
  vec2 d = (p - light) / dpr, q = p / dpr; float r = length(d), w = texture(noise, q * .00037 + .1).g, w2 = texture(noise, q * .0016 + .6).g, near = exp(-r * r / 90000.);
  float t = r * .0011 + w * 1.05 + w2 * .22 + hue + time * .006, grate = dot(q, normalize(vec2(.8, .6) + (w - .5) * 1.4));
  float a = .5 + .5 * sin(grate * .085 + w2 * 9. + r * .012), b = .5 + .5 * sin(grate * .31 - r * .02 + w * 20.); vec3 c = spectrum(t + (a - .5) * .16 + (b - .5) * .06);
  c *= .78 + .85 * a + .30 * b + 1.0 * near; c += (.10 + .55 * near) * a * a * a * (.55 + .45 * b) * mix(vec3(1), c, .35);
  if (soft < .5) { vec4 g = texelFetch(noise, ivec2(q * .5) & 511, 0); float s = pow(.5 + .5 * cos(TAU * (g.r * 7. + r * .0025 + time * .10 * (g.b + .3))), 30.); c += s * step(.45, g.b) * (.75 + 1.4 * near) * mix(vec3(1), spectrum(t + .35 + g.b), .4); }
  return c;
}
// The inside of the planet: where feet have stood, going down with time. x is how bare it is, y its hue.
vec2 inside(vec2 p, float blur) {
  vec2 d = (p - globe.xy) * vec2(1, -1); float r = length(d) / globe.z; if (r >= 1.) return vec2(0);
  // what has come all the way down is packed into a hard bright core
  if (r < globe.w * 1.5) { float e = globe.w * (1. + .5 * (texture(noise, p * .0021).g - .5)), k = clamp((e - r) * globe.z + .5, 0., 1.); if (k > 0.) return vec2(k * (.6 + .4 * texture(noise, d * .006).a), r * 2.5); }
  float age = -log(max(r, .02)) * layers.x; if (age > float(textureSize(steps, 0).y) / layers.z - 2.) return vec2(0); float row = (layers.y - age * layers.z) / float(textureSize(steps, 0).y), wide = float(textureSize(steps, 0).x), px = max(wide / (TAU * r * globe.z), layers.x * layers.z / (r * globe.z));
  vec2 s = textureLod(steps, vec2(atan(d.y, d.x) / TAU, row), max(0., log2(px) - .35 + blur)).rg; float deep = smoothstep(1., .1, r), k = s.r * (1. + 2.4 * deep * deep);
  return vec2(min(k, 1.), s.g / max(s.r, .004) + deep * .22);
}`;

// A small soft copy for the shine around the scratches.
export const glowFS = head + 'in vec2 uv; out vec4 o;' + foil + `
uniform float scale;
void main() { vec2 p = gl_FragCoord.xy * scale; p.y = size.y - p.y; vec2 m = vec2(0); for (int i = 0; i < 4; i++) m += texture(mask, uv + (vec2(i & 1, i >> 1) - .5) * scale * .5 / size).rg * .25; vec2 s = inside(p, 1.); m = m.r > s.x ? m : vec2(s.x, s.x * s.y); o = vec4(foil(p, m.g / max(m.r, .01), 1.) * m.r, 1); }`;
export const blurFS = head + 'in vec2 uv; uniform sampler2D from; uniform vec2 dir; out vec4 o; void main() { vec3 c = texture(from, uv).rgb * .227; c += (texture(from, uv + dir * 1.385).rgb + texture(from, uv - dir * 1.385).rgb) * .316; c += (texture(from, uv + dir * 3.231).rgb + texture(from, uv - dir * 3.231).rgb) * .0702; o = vec4(c, 1); }';

export const sheetFS = head + 'in vec2 uv; out vec4 o;' + foil + `
uniform sampler2D glow, glow2;
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y), q = p / dpr, t = 1. / size; vec4 fine = texture(noise, q * .0127), g = texture(noise, q * .0017 + (fine.ga - .5) * .05);
  vec2 m = texture(mask, uv).rg; float bare = m.r, hue = m.g / max(m.r, .004);
  // the ground: a ring scratched by hand
  vec2 d = p - globe.xy; float r = length(d), line = 0.;
  if (abs(r - globe.z) < 4. * dpr) {
    float a = atan(-d.x, d.y) / TAU + .5, rough = texture(noise, vec2(a * 3., .37)).g - .5; // a: 0 to 1, clockwise from the top
    line = clamp(dpr * (1.5 + rough * 1.6) - abs(r - globe.z + rough * dpr * 1.4) + .5, 0., 1.) * step(a, drawn) * (.55 + .45 * smoothstep(.2, .6, texture(noise, vec2(a * 9., r / dpr * .02)).a));
  }
  vec2 s = inside(p, 0.); if (line > bare) { bare = line; hue = 0.; } if (s.x > bare) { bare = s.x; hue = s.y; }
  // the wax, with the light of the room on it and a small ridge along every scratch
  float ridge = texture(mask, uv + vec2(1.1, 1.1) * dpr * t).r - texture(mask, uv - vec2(1.1, 1.1) * dpr * t).r; vec2 l = (p - light) / dpr; float shine = exp(-dot(l, l) / 90000.) * lit;
  vec3 wax = vec3(.0125, .0110, .0160) + vec3(.009, .0075, .013) * smoothstep(.1, 1., g.g) + vec3(.020, .017, .026) * (fine.g - .5) * (.35 + shine) + vec3(.010, .009, .012) * (texture(noise, q * vec2(.0011, .0043) + .2).a - .5) + vec3(.034, .028, .044) * shine * (.45 + .6 * g.a) + (fine.r - .5) * .006;
  wax += max(ridge, 0.) * (1. - bare) * vec3(.11, .10, .13) * (.5 + shine) - max(-ridge, 0.) * (1. - bare) * .012;
  vec3 c = mix(wax, bare > .003 ? foil(p, hue, 0.) : vec3(0), bare);
  c += texture(glow, uv).rgb * .10 + texture(glow2, uv).rgb * .15;
  float far = length((p - size * .5) / size.y); c *= 1. - .22 * smoothstep(.45, 1.1, far); c = 1. - exp(-c * 1.35); o = vec4(pow(c, vec3(.94)) + (fine.r - .5) / 255., 1);
}`;

// Crumbs of wax and dust, straight on the sheet.
export const crumbVS = head + `layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform vec2 size; out vec2 q; flat out vec4 c;
void main() { vec2 k = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float s = sin(a.w), o = cos(a.w); vec2 e = k * vec2(a.z, a.z * (.55 + .3 * b.w)); q = k; c = b; gl_Position = vec4((a.xy + vec2(e.x * o - e.y * s, e.x * s + e.y * o)) / size * 2. - 1., 0, 1); gl_Position.y *= -1.; }`;
export const crumbFS = head + `in vec2 q; flat in vec4 c; out vec4 o;
void main() { float k = max(abs(q.x) + .35 * abs(q.y), abs(q.y) + .25 * q.x); if (k > 1.) discard; o = vec4(mix(vec3(.10, .09, .115) + max(0., -q.y - q.x * .4) * .16, c.rgb, step(.001, dot(c.rgb, vec3(1)))), 1); }`;
