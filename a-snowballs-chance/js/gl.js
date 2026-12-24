// The little WebGL that is shared here, and the shaders.
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
const float FOLD = 1.93, BEND = .42, TOP = 1.36, LEN = 2.66589;
`;
// Compiles without waiting. ready() turns true when the program can be used.
export function program(gl, vs, fs) {
  const p = gl.createProgram(), later = gl.getExtension('KHR_parallel_shader_compile'), shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, text]) => { const s = gl.createShader(type); gl.shaderSource(s, HEAD + text); gl.compileShader(s); gl.attachShader(p, s); return s; });
  gl.linkProgram(p); let done = false; const u = {};
  return { u, p, use() { gl.useProgram(p); }, ready() {
    if (done) return true; if (gl.isContextLost() || later && !gl.getProgramParameter(p, later.COMPLETION_STATUS_KHR)) return false;
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { if (gl.isContextLost()) return false; throw new Error(shaders.map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p)); }
    for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
    return done = true;
  } };
}
export function target(gl, w, h, [internal, format, type]) {
  const tex = gl.createTexture(), fbo = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { tex, fbo, w, h, free() { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); } };
}
// Pictures keep their own colours: the graphics card does the conversion to light and back.
export function picture(gl, image, { srgb = true, repeat = false } = {}) {
  const t = gl.createTexture(), wide = gl.getExtension('EXT_texture_filter_anisotropic'); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  if (wide) gl.texParameterf(gl.TEXTURE_2D, wide.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t;
}

// ---- Shared by the shaders ----
const ROOM = `
uniform mat4 view; uniform vec3 place;
// p is x across the table, y up the table, z off the board
vec3 room(vec3 p) { float a = clamp((p.y - FOLD) / BEND, 0., TOP), s = sin(a), c = cos(a), o = max(p.y - FOLD, 0.) - a * BEND; return place + vec3(p.x - .5, BEND * (1. - c) + o * s + p.z * c, -(min(p.y, FOLD) + BEND * s + o * c) + p.z * s); }`;
const LIGHTS = `
uniform vec4 lamp[12]; uniform vec3 shine[12]; uniform vec3 dusk;
vec3 lit(vec3 p) { vec3 c = dusk; for (int i = 0; i < 12; i++) { vec3 d = p - lamp[i].xyz; float k = max(0., 1. - dot(d, d) / (lamp[i].w * lamp[i].w)); c += shine[i] * k * k; } return c; }`;
const FULL = `out vec2 at; void main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; at = p; gl_Position = vec4(p * 2. - 1., 0, 1); }`;

export const SHADERS = {
  // the board: ground, city, snow, ice and the way down
  board: [`layout(location = 0) in vec2 p; ${ROOM} ${LIGHTS} uniform vec4 blaze[9]; out vec2 at; out vec3 light; out float alive; out vec3 where;
void main() { at = p; light = lit(vec3(p, .02)); float s = 0., w = 1e-3; for (int i = 0; i < 9; i++) { vec2 d = p - blaze[i].xy; float k = exp(-dot(d, d) * 22.); w += k; s += k * blaze[i].w; } alive = s / w; where = room(vec3(p, 0)); gl_Position = view * vec4(where, 1); }`,
  `in vec2 at; in vec3 light; in float alive; in vec3 where; out vec4 o; uniform sampler2D ground, snow, grain, winter; uniform float time, frost;
void main() {
  vec2 uv = vec2(at.x, 1. - at.y / LEN); vec3 c = texture(ground, uv).rgb; vec4 g = texture(grain, at * 3.1), g2 = texture(grain, mat2(.80, .60, -.60, .80) * at * 7.3 + .37); float l = dot(c, vec3(.3, .6, .1)); c = mix(vec3(l), c, mix(.78, 1., smoothstep(1.2, 1.7, at.y))) * vec3(.90, 1., 1.02); c *= .62 + .76 * smoothstep(.25, .75, g.r * .6 + g2.b * .4 + .06);
  // what burns in the painting burns
  float hot = smoothstep(.03, .22, c.r - .55 * c.b - .15 * c.g) * smoothstep(1.62, 1.86, at.y), flick = .8 + .25 * sin(time * 9. + at.x * 31.) * sin(time * 6.3 + at.y * 23.) + .2 * (texture(grain, vec2(at.x * 2.3, at.y * 1.3 - time * .16)).r - .5) * 4.;
  float glow = smoothstep(.02, .30, l) * smoothstep(1.95, 2.15, at.y);
  vec3 lamplight = mix(light, vec3(1), .45 * smoothstep(1.9, 2.1, at.y)), fire = c * hot * alive * flick * 3.2;
  c *= mix(1., mix(.30, 1., alive), max(hot, glow)); vec4 s = texture(snow, uv.xy * vec2(1, -1) + vec2(0, 1));
  // the lake shows what is behind it, upside down
  float ice = s.g; if (ice > .01) { vec2 r = vec2(at.x + (g.r - .5) * .03, 1.62 + (1.62 - at.y) * 2.6 + (g.g - .5) * .06); vec3 back = textureLod(ground, vec2(r.x, 1. - r.y / LEN), 3.6).rgb; float cut = smoothstep(.70, .74, texture(grain, at * vec2(1.3, 5.) + .2).b); vec3 q = vec3(.055, .072, .095) + c * .5 + back * mix(1.3, .5, frost) + vec3(.10, .12, .14) * cut * .35; c = mix(c, q, ice * .8); }
  c = c * lamplight + fire;
  // Snow. First a few grains, then patches, then everything.
  vec4 g3 = texture(grain, mat2(.28, .96, -.96, .28) * at * 16.7), g4 = texture(grain, mat2(.6, -.8, .8, .6) * at * 1.9 + .11); float fine = g2.g * .30 + g3.r * .30 + g4.g * .40, k = s.r * 1.18 + (g.r - .5) * .26 + (fine - .5) * .85 + frost * .45 * step(.4, s.r), lies = smoothstep(.36, .66, k), thick = smoothstep(.5, 1.2, k); vec2 e = vec2(1. / 96., 0);
  vec2 n = vec2(texture(snow, vec2(at.x + e.x, at.y / LEN)).r - texture(snow, vec2(at.x - e.x, at.y / LEN)).r, texture(snow, vec2(at.x, at.y / LEN + e.x * .4)).r - texture(snow, vec2(at.x, at.y / LEN - e.x * .4)).r) * mix(.8, 2.1, frost) + (g.gb - .5) * mix(.20, .34, frost) + (g2.rb - .5) * .34 + (g3.gb - .5) * .30;
  float slope = clamp(.86 + n.y * .42 - n.x * .24, .35, 1.2); vec3 white = mix(vec3(.46, .55, .78), vec3(.96, .98, 1.), slope) * slope * mix(.80, 1., thick) * (light * .62 + .24); white += step(.985, g2.a) * lies * .8 * step(.6, fract(sin(dot(floor(at * 500.), vec2(12.9, 78.2)) + floor(time * 2.)) * 43758.5));
  // in the great frost it is a winter's day: warm light from the left, blue shadows, and the city as it looks under snow
  vec3 day = mix(vec3(.20, .30, .50), vec3(.80, .81, .80), clamp(.66 + n.y * .34 - n.x * .60 + (g.r - .5) * .75 + (g2.b - .5) * .3, 0., 1.)) * (light * .44 + .32); vec3 town = texture(winter, uv).rgb * (light * .35 + .55); day = mix(day, town, smoothstep(1.90, 2.06, at.y)); white = mix(white, day, frost);
  float up = 1. - .55 * (1. - frost) * smoothstep(1.98, 2.35, at.y) * (1. - smoothstep(.10, .32, l)); c = mix(c, white, lies * up);
  // the way down
  float side = abs(at.x - .5), lip = .50 - (side - .488) / (.27 - .488) * .31, under = smoothstep(.0, .012, lip - at.y) * step(.262, side); vec3 dark = vec3(.030, .010, .008) * (.6 + g.r) * light * 1.4; c = mix(c, mix(dark, day * .82, frost * lies), under);
  float hole = smoothstep(.150, .128, at.y + (g.r - .5) * .05 + side * side * .1); vec3 pit = mix(vec3(1.3, .32, .05), vec3(.18, .34, .6), frost) * pow(texture(grain, vec2(at.x * 1.6, at.y * 2.2 + time * .05)).r, 2.5) * 1.1 * smoothstep(-.02, .13, at.y); c = mix(c, pit, hole);
  o = vec4(c, 1); }`],

  // a cut-out, standing or lying
  figure: [`layout(location = 0) in vec2 p; ${ROOM} ${LIGHTS}
uniform vec4 size; // left, bottom, width and height, from the point where it stands
uniform vec4 stand; // x, y, h, lean
uniform vec4 pose; // roll, sway, breathe, mirror
uniform vec4 cut; uniform vec2 pivot; uniform float flat_; out vec2 uv, q; out vec3 light;
void main() {
  q = p; uv = cut.xy + vec2(p.x, 1. - p.y) * cut.zw; vec2 v = size.xy + p * size.zw, m = size.xy + size.zw * .5; v = m + (v - m) * (1. + pose.z * vec2(1, .6)); float t = max(0., p.y); v.x += pose.y * t * t * size.w; v.x *= pose.w;
  v -= pivot; float c = cos(pose.x), s = sin(pose.x); v = mat2(c, s, -s, c) * v + pivot; float a = stand.w; vec3 b = vec3(stand.x + v.x, stand.y + v.y * cos(a), stand.z + v.y * sin(a));
  if (flat_ > 1.5) b = vec3(stand.xy + v, .003); else if (flat_ > 0.) b = vec3(stand.x + v.x + v.y * .16 * sign(stand.x - .5), stand.y + v.y * flat_, .003);
  light = lit(vec3(b.xy, max(b.z, .02))); gl_Position = view * vec4(room(b), 1); }`,
  `in vec2 uv, q; in vec3 light; out vec4 o; uniform sampler2D people, caps, grain; uniform vec4 tint; uniform float white, flat_, fade, gleam, frost; uniform vec2 px;
void main() {
  if (flat_ > 1.5) { o = vec4(0, 0, 0, smoothstep(1., .25, length(q * 2. - 1.)) * .55 * fade); return; }
  if (flat_ > 0.) { float a = textureLod(people, uv, 2.6 + q.y * 1.5).a; o = vec4(0, 0, 0, a * .62 * fade * (1. - q.y * .55)); return; }
  vec4 c = texture(people, uv); float back = texture(people, uv + px * vec2(-2.4, -3.2)).a, a = max(c.a, back); if (a < .01) discard;
  vec4 g = texture(grain, uv * vec2(9, 14)); float cap = texture(caps, uv).r, l = dot(c.rgb, vec3(.3, .6, .1)); vec3 k = c.rgb; k = mix(k, tint.rgb * (l * 1.5 + .05), tint.a);
  k *= light; k += k * gleam * (.7 + smoothstep(.5, 1., sin(q.x * 9. + gleam * 6.))); k += light * light * pow(cap, 5.) * .10 * (c.rgb + .1);
  float on = smoothstep(1.02 - white * 1.02, 1.24 - white * 1.02, cap + (g.r - .5) * .34) * step(.001, white); vec3 snow = mix(vec3(.62, .73, .95), vec3(.93, .96, 1.), smoothstep(.45, 1., cap + (g.g - .5) * .4)) * (light * .72 + .16);
  k = mix(k, snow, on); vec3 plank = vec3(.055, .032, .018) * light; k = mix(plank, k, c.a); o = vec4(k, 1) * a * fade; }`],

  // the snowball
  ball: [`${ROOM} uniform vec4 at_; uniform vec3 right, up; out vec2 q; void main() { q = (vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.) * 1.3; gl_Position = view * vec4(room(at_.xyz) + (right * q.x + up * q.y) * at_.w, 1); }`,
  `in vec2 q; out vec4 o; uniform vec3 right, up, light, warm; uniform mat3 turn; uniform float wet, ghost, dirt, frost; uniform sampler2D grain;
float h(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(h(i), h(i + vec3(1, 0, 0)), f.x), mix(h(i + vec3(0, 1, 0)), h(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h(i + vec3(0, 0, 1)), h(i + vec3(1, 0, 1)), f.x), mix(h(i + vec3(0, 1, 1)), h(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
void main() {
  float r = length(q); vec3 fwd = cross(right, up); vec2 e = q / max(r, 1e-3); vec3 rim = turn * (right * e.x + up * e.y); float edge = 1. + (noise(rim * 3.4 + 7.) - .5) * .20 + (noise(rim * 9.) - .5) * .06; if (r > edge) discard;
  vec2 u = q / edge; float z = sqrt(max(0., 1. - dot(u, u))); vec3 n = right * u.x + up * u.y + fwd * z, p = turn * n;
  float a = noise(p * 4. + 3.), b = noise(p * 11.), c = noise(p * 27.); vec3 bump = vec3(noise(p * 9. + 5.), noise(p * 9. + 25.), noise(p * 9. + 45.)) - .5; n = normalize(n + (bump * .8 + (vec3(c, b, a) - .5) * .35) * (1. - .6 * wet) * mat3(turn));
  float k = clamp(dot(n, normalize(vec3(-.35, .85, .30))) * .5 + .5, 0., 1.); vec3 col = mix(vec3(.24, .33, .56), vec3(.97, .98, 1.), smoothstep(.12, .80, k + (b - .5) * .25)); col *= .72 + .28 * smoothstep(.25, .6, a + .4 * b);
  float speck = smoothstep(.60, .86, noise(p * 4.3 + 11.) * .62 + b * .38) * dirt; col = mix(col, col * vec3(.42, .28, .20), speck); col *= .84 * light; col += warm * (.5 + .5 * dot(n, normalize(vec3(0, .1, -1)))) * .5 * (1. - z * .5); col = mix(col, col * vec3(.72, .84, .96), wet * .6);
  col += pow(max(0., dot(n, normalize(vec3(-.3, .9, .55)))), mix(14., 60., wet)) * mix(.05, .8, wet) + step(.95, c) * step(.7, k) * .25; col *= mix(vec3(1), mix(vec3(.30, .42, .68), vec3(1), smoothstep(.10, .75, z * .75 + k * .35)), frost); float al = smoothstep(edge, edge - .05, r); o = vec4(col, 1) * al * ghost; }`],

  // frame, rails and lanes
  wood: [`layout(location = 0) in vec3 p; layout(location = 1) in vec4 n; ${ROOM} ${LIGHTS} out vec3 light, at; out float gold; void main() { at = p; gold = n.w; light = lit(p + n.xyz * .03) * (.55 + .45 * max(0., n.z) + .15 * n.x); gl_Position = view * vec4(room(p), 1); }`,
  `in vec3 light, at; in float gold; out vec4 o; uniform sampler2D grain, snow; uniform float time; void main() { vec4 g = texture(grain, vec2(at.x * 6. + at.z * 4., at.y * .9)), f = texture(grain, at.xy * 7. + at.z); vec3 c = mix(vec3(.050, .026, .014), vec3(.105, .058, .030), g.r) * (.6 + .8 * f.g); c = mix(c, vec3(.30, .175, .05) * (.35 + 1.3 * f.r * f.r + .4 * g.g), gold); c *= min(light, 1.6) * 1.35;
  float s = texture(snow, vec2(clamp(at.x, .02, .98), at.y / LEN)).r; c = mix(c, mix(vec3(.42, .52, .72), vec3(.80, .85, .90), f.r * .7 + .3 * g.g) * (light * .72 + .10), smoothstep(.5, .75, s + (f.r - .5) * .6) * step(.02, at.z)); o = vec4(c, 1); }`],

  // the other tables: everybody has one
  far: [`layout(location = 0) in vec2 p; layout(location = 1) in vec3 spot; ${ROOM} out vec2 at; out vec3 id; out float away; void main() { at = p; id = spot; vec3 w = room(vec3(p, 0)) + vec3(spot.x, 0, spot.y); away = length(vec2(spot.x, spot.y * .8)); gl_Position = view * vec4(w, 1); }`,
  `in vec2 at; in vec3 id; in float away; out vec4 o; uniform sampler2D flat_, winter, grain; uniform float time, wave, dim, solid; uniform vec3 mist, haze; uniform vec4 echo[4];
void main() { vec2 e = min(at, vec2(1, LEN) - at), uv = vec2(at.x, 1. - at.y / LEN); vec3 c = texture(flat_, uv).rgb; vec4 g = texture(grain, at * 1.3 + id.z); float flick = .85 + .3 * sin(time * (3. + id.z * 2.) + id.z * 40.) * sin(time * 7.1 + id.z * 9.); vec3 hot = c * smoothstep(.03, .2, c.r - .6 * c.b) * smoothstep(1.7, 2.2, at.y) * 2.4 * flick;
  float cold = smoothstep(0., .16, wave - away - (g.r - .5) * .5 - at.y * .12); vec3 s = c * vec3(1., .82, .66) * (.55 + .25 * smoothstep(1., 2.2, at.y) * flick) + hot; s = mix(s, texture(winter, uv).rgb * vec3(.80, .84, .90), cold); s += vec3(.5, .7, 1.) * exp(-pow((wave - away - (g.r - .5) * .5 - at.y * .12 - .08) * 7., 2.)) * .8 * step(.01, wave); s = mix(s, mix(vec3(.09, .05, .03), vec3(.45, .50, .58), cold), 1. - smoothstep(.0, .012, min(e.x, e.y)));
  for (int i = 0; i < 4; i++) { vec2 d = at - echo[i].xy; float r = echo[i].z; if (r > 0.) { float k = dot(d, d) / (r * r); s = mix(s, vec3(1.1), smoothstep(1.15, .85, k)); s += vec3(.3, .4, .6) * exp(-k * .25) * .25; } }
  o = vec4(mix(s * mix(dim, 1., cold), mix(mist, haze, cold), 1. - exp(-max(0., away - 2.) * .062)), 1) * solid; }`],

  // fire, painted
  flame: [`${ROOM} uniform vec4 at_; uniform vec3 right; uniform float tall; out vec2 q; void main() { q = vec2(gl_VertexID & 1, gl_VertexID >> 1); gl_Position = view * vec4(room(at_.xyz) + right * (q.x - .5) * at_.w + vec3(0, .92, -.25) * q.y * tall, 1); }`,
  `in vec2 q; out vec4 o; uniform sampler2D grain; uniform float time, seed, life; void main() { vec2 p = vec2(q.x - .5, q.y); float t = time * .55 + seed; float n = texture(grain, vec2(p.x * .55 + seed, p.y * .34 - t)).r * .6 + texture(grain, vec2(p.x * 1.3 - seed, p.y * .8 - t * 1.7)).g * .4; p.x += (n - .5) * .42 * q.y; float w = .36 * pow(1. - q.y, .75) * smoothstep(0., .14, q.y + .05) + .02, d = 1. - abs(p.x) / w; float f = smoothstep(.0, .85, d + (n - .5) * 1.7 - q.y * .50) * smoothstep(1., .70, q.y) * smoothstep(-.02, .12, q.y); f *= life; vec3 c = mix(vec3(.30, .025, .004), vec3(.95, .23, .025), smoothstep(.05, .45, f)); c = mix(c, vec3(1.25, .66, .16), smoothstep(.40, .78, f)); c = mix(c, vec3(1.35, 1.05, .52), smoothstep(.80, 1., f)); o = vec4(c * smoothstep(0., .5, f), smoothstep(0., .6, f) * .62); }`],

  // sparks, steam, snow in the air
  speck: [`layout(location = 0) in vec4 p; layout(location = 1) in vec4 c; layout(location = 2) in vec2 k; ${ROOM} uniform vec3 right, up; out vec2 q; out vec4 col; out float kind; void main() { q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; col = c; kind = k.y; float s = sin(k.x), t = cos(k.x); vec2 r = mat2(t, s, -s, t) * q; gl_Position = view * vec4(room(p.xyz) + (right * r.x + up * r.y) * p.w, 1); }`,
  `in vec2 q; in vec4 col; in float kind; out vec4 o; uniform sampler2D grain; void main() { float r = length(q), a; if (kind < .5) a = smoothstep(1., .2, r); else if (kind < 1.5) { a = smoothstep(1., 0., r + (texture(grain, q * .22 + col.rg).r - .5) * .9); a *= a; } else { a = smoothstep(1., .75, r + .25 * abs(sin(atan(q.y, q.x) * 3.))); } if (a < .004) discard; o = col * a; }`],
  flakes: [`${ROOM} uniform vec3 right, up; uniform float time, much; out vec2 q; out float a; float h(float n) { return fract(sin(n * 91.7) * 47453.5); } void main() { float i = float(gl_InstanceID); q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float sp = .10 + .10 * h(i + .3), y = fract(h(i) - time * sp); vec3 p = vec3((h(i + .1) - .5) * 3.4 + .06 * sin(time * (.6 + h(i + .7)) + i), y * 1.9 - .1, .2 - h(i + .2) * 3.); a = step(h(i + .9), much) * smoothstep(0., .1, y) * (.5 + .5 * h(i + .5)); float s = .0022 + .0042 * h(i + .6) * h(i + .4); gl_Position = view * vec4(p + (right * q.x + up * q.y) * s, 1); }`,
  `in vec2 q; in float a; out vec4 o; void main() { float k = smoothstep(1., .3, length(q)) * a; if (k < .004) discard; o = vec4(vec3(.86, .92, 1.) * k * .9, k * .8); }`],

  down: [FULL, `in vec2 at; out vec4 o; uniform sampler2D src; uniform vec2 px; uniform float cut; void main() { vec3 c = vec3(0); for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; c += min(texture(src, at + d * px).rgb, 6.); } c *= .25; float l = max(c.r, max(c.g, c.b)); o = vec4(cut > 0. ? c * smoothstep(cut, cut + .9, l) : c, 1); }`],
  up: [FULL, `in vec2 at; out vec4 o; uniform sampler2D src; uniform vec2 px; void main() { vec3 c = texture(src, at).rgb * 2.; for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; c += texture(src, at + d * px).rgb * 1.5; } o = vec4(c / 8., 1); }`],
  last: [FULL, `in vec2 at; out vec4 o; uniform sampler2D src, bloom, grain; uniform float time, frost, dark; uniform vec2 full;
void main() { vec3 c = texture(src, at).rgb + texture(bloom, at).rgb * mix(.55, .32, frost); vec2 v = at - .5; c *= 1. - dot(v, v) * mix(1.05, .55, frost); c *= dark; c = mix(c, c * vec3(.97, .99, 1.03), frost); c = c * (1. + c * .10) / (1. + c * .42); c = min(pow(max(c * 1.28, 0.), vec3(1. / 2.2)), 1.); c = mix(c, c * c * (3. - 2. * c), .28); c += (texture(grain, at * full / 256. + fract(time * vec2(7.3, 3.1))).a - .5) * .022; o = vec4(c, 1); }`],
};
