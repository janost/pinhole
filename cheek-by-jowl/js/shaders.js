// Two passes. BAKE draws one creature per layer, as distances: how far to its outline, to its ink lines, to its two kinds of patches.
// SCENE asks for every pixel: where in the space is this, whose body is it, and where on that body.

// PER: layers from one animal to the next. Three changes can be under way at once.
export const PER = 5, LAYERS = 3 * PER + 1, COPIES = 11, POINTS = 256, STROKES = 112;

export const QUAD = `#version 300 es
void main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0, 1); }`;

export const BAKE = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D body; uniform int row, strokes; uniform vec4 box; uniform float size; out vec4 o;
void main() {
  vec2 p = box.xy + gl_FragCoord.xy / size * box.zw; float d = 1e9, s = -1.; vec2 a = texelFetch(body, ivec2(${POINTS - 1}, row), 0).xy;
  for (int i = 0; i < ${POINTS}; i++) {
    vec2 b = texelFetch(body, ivec2(i, row), 0).xy, e = b - a, w = p - a, q = w - e * clamp(dot(w, e) / max(dot(e, e), 1e-12), 0., 1.); d = min(d, dot(q, q));
    if ((a.y > p.y) != (b.y > p.y) && p.x < e.x * w.y / e.y + a.x) s = -s; a = b;
  }
  o = vec4(s * sqrt(d), 9, 9, 9);
  for (int i = 0; i < ${STROKES}; i++) {
    if (i >= strokes) break;
    vec4 t = texelFetch(body, ivec2(${POINTS} + 2 * i, row), 0), r = texelFetch(body, ivec2(${POINTS + 1} + 2 * i, row), 0);
    vec2 e = t.zw - t.xy, w = p - t.xy; float h = clamp(dot(w, e) / max(dot(e, e), 1e-12), 0., 1.), x = length(w - e * h) - mix(r.x, r.y, h);
    if (r.z < .5) o.y = min(o.y, x); else if (r.z < 1.5) o.z = min(o.z, x); else o.w = min(o.w, x);
  }
  // distances are kept short so that 16-bit floats stay exact where it matters
  o = clamp(o, -1., 1.);
}`;

export const SCENE = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp isampler2D;
uniform sampler2DArray bodies; uniform sampler2D body, bend; uniform isampler2D who;
uniform vec2 res, camA, camB, pointer, mid; uniform float p, k, unit, coef[7], time, grain, gap, trip, seen, stare, same, lit, glow, reveal, waveW;
uniform vec4 rect;                 // half sides in pixels, radius of the disc, that times the derivative of the table
uniform vec4 boxes[${LAYERS}], move[${COPIES}]; uniform ivec2 word[${COPIES}]; uniform int state0, ring;
uniform vec4 wave[3]; uniform int waves;   // centre and radius
uniform vec3 inks[40], line[4], paper[4]; out vec4 outColor;
const float PI = 3.14159265;
vec2 mul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
vec2 div(vec2 a, vec2 b) { return vec2(dot(a, b), a.y * b.x - a.x * b.y) / dot(b, b); }
vec2 turned(float t) { return vec2(cos(t), sin(t)); }
float hash(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float hash2(vec2 q) { return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 table(float t, float r) { float x = t * 1023.; int i = min(int(x), 1022); return mix(texelFetch(bend, ivec2(i, r), 0).xyz, texelFetch(bend, ivec2(i + 1, r), 0).xyz, x - float(i)); }

// pixel (from the middle, y up) to the space as the camera sees it; dz is its derivative, fall 0..1 how near the horizon of the ball
bool lens(vec2 q, out vec2 z, out vec2 dz, out float fall, out bool far) {
  fall = 0.; far = false;
  if (k < -1e-5) {
    bool tall = rect.x < rect.y; if (tall) q = vec2(q.y, -q.x); vec2 h = tall ? rect.yx : rect.xy, t = abs(q) / h; if (max(t.x, t.y) > 1.) return false;
    vec3 a = table(t.x, 0.), b = table(.5 + .5 * q.y / h.y, 1.); a.x *= sign(q.x);
    // sn of (x + iy) as N / D, then half plane to disc
    float D = b.y * b.y + seen * a.x * a.x * b.x * b.x, e = sqrt(sqrt(seen)); vec2 N = e * vec2(a.x * b.z, a.y * a.z * b.x * b.y), M = N + vec2(0, D);
    vec2 cn = vec2(a.y * b.y, -a.x * a.z * b.x * b.z), dn = vec2(a.z * b.y * b.z, -seen * a.x * a.y * b.x);
    z = div(N - vec2(0, D), M); z = rect.z * vec2(-z.y, z.x); dz = -2. * e * rect.w * div(mul(cn, dn), mul(M, M)); if (tall) z = vec2(-z.y, z.x); return true;
  }
  if (k < 1e-5) { z = q / unit; dz = vec2(1. / unit, 0); return true; }
  // the ball, and behind it the far side of the same small world
  float R = unit / (2. * sqrt(k)), s = length(q) / R; far = s >= 1.; if (far) { R = .56 * length(res); s = length(q) / R; q = vec2(-q.x, q.y); }
  float c = sqrt(1. - s * s), m = 1. / (R * (1. + c) * sqrt(k)); z = q * m; dz = vec2(m, 0); if (far) { z = div(vec2(-1, 0), z * k); z.y = -z.y; dz = vec2(m, 0); } fall = 1. - c; return true;
}
// one creature of layer l at the point v of its own frame
vec4 bodyAt(int l, vec2 v) { vec4 b = boxes[l]; vec2 c = (v - b.xy) / b.zw; return min(c.x, c.y) < 0. || max(c.x, c.y) > 1. ? vec4(-.1, 1, 1, 1) : textureLod(bodies, vec3(c, (l + ring) % ${LAYERS}), 0.); }
int turn(int s, int j, int P) { int v = s / P; return v * P + (s - v * P + j + 8 * P) % P; }   // GLSL: no % of negative numbers
int flip(int s) { return texelFetch(who, ivec2(s & 1023, s >> 10), 0).x; }

void main() {
  vec2 px = gl_FragCoord.xy - .5 * res, z, dz; float fall; bool far; vec3 col;
  float g = hash2(floor(gl_FragCoord.xy)) - .5;
  if (!lens(px, z, dz, fall, far)) { col = paper[0]; outColor = vec4(col + g * grain, 1); return; }
  // the camera
  vec2 cd = mul(vec2(-k, 0), mul(vec2(camB.x, -camB.y), z)) + vec2(camA.x, -camA.y); z = div(mul(camA, z) + camB, cd); vec2 J = div(dz, mul(cd, cd));
  // walk home, one move at a time
  float al = 2. * PI / p, m = .5 * (1. - k), dt = .25 * (1. + k) * (1. + k); int P = int(ceil(p - 1e-4)), s = state0;
  for (int i = 0; i < 40; i++) {
    float j = round(atan(z.y, z.x) / al); if (j != 0.) { vec2 r = turned(-j * al); z = mul(z, r); J = mul(J, r); s = turn(s, int(j), P); }
    if (k * dot(z, z) + 2. * m * z.x - 1. <= 1e-5) break;
    vec2 d = vec2(k * z.x + m, k * z.y); z = div(vec2(1. - m * z.x, -m * z.y), d); J = -dt * div(J, mul(d, d)); s = flip(s);
  }
  // to the flat pattern everybody was drawn in
  float r = length(z), t = atan(z.y, z.x); vec2 q = pow(r, p) * turned(p * t), G = vec2(0), H = vec2(0);
  for (int i = 6; i >= 0; i--) { G = mul(G, q) + vec2(coef[i], 0); if (i > 0) H = mul(H, q) + vec2(float(i) * coef[i], 0); }
  vec2 w = mul(pow(r, p / 6.) * turned(t * p / 6.), G);
  vec2 dw = r > 1e-5 ? mul(div(w, z), vec2(p / 6., 0) + p * div(mul(q, H), G)) : vec2(coef[0], 0); J = mul(J, dw);
  float px1 = length(J), foot = px1 / max(1. - fall, .2);
  // the change that is going round
  float u = 0.;
  for (int i = 0; i < waves; i++) { float d = length(px - wave[i].xy), x = clamp((wave[i].z - d) / waveW, 0., 1.); u += x * x * (3. - 2. * x); }
  float lay = u * ${PER}.; int l0 = min(int(lay), ${LAYERS} - 2); float lf = lay - float(l0); int l1 = l0 + 1;
  // whose body is this
  vec4 S = vec4(-9); vec2 y = vec2(0); int me = 0;
  for (int i = 0; i < ${COPIES}; i++) {
    vec2 v = w - move[i].zw; v = vec2(dot(v, move[i].xy), v.y * move[i].x - v.x * move[i].y);
    vec4 a = bodyAt(l0, v); if (lf > .001) a = mix(a, bodyAt(l1, v), lf);
    if (i == 0 || a.x > S.x) { S = a; y = v; me = i; } if (a.x > .03) break;
  }
  s = turn(s, word[me].x, P); if (word[me].y > -90) s = turn(flip(s), word[me].y, P);
  int ink = texelFetch(who, ivec2(s & 1023, 4 + (s >> 10)), 0).x; float self = hash(float(s) + 1.);
  // at the start they arrive one after another, from the middle outwards, small at first
  bool gone = false;
  if (reveal < 90.) {
    float D = length(px - div(mul(y - mid, move[me].xy), J)) / unit, a = clamp((reveal - D) * 1.1 + (D > .4 ? .5 * (self - .7) : 0.), 0., 1.); a = 1. - (1. - a) * (1. - a) * (1. - a);
    gone = a < .02; a = max(a, .02); y = mid + (y - mid) / a; J /= a; px1 /= a; foot /= a; S = gone ? vec4(-1, 1, 1, 1) : bodyAt(0, y);
  }
  // colours of the animal before and after
  float f = clamp(u, 0., 2.999); int A = int(f); f = fract(f); int B = min(A + 1, 3);
  vec3 base = mix(mix(inks[A * 10 + ink], inks[B * 10 + ink], f), mix(inks[A * 10], inks[B * 10], f), same * .9), accent = mix(inks[A * 10 + 5 + ink], inks[B * 10 + 5 + ink], f), dk = mix(line[A], line[B], f);
  float aa = .75 * foot, d = S.x;
  base += (vec3(1) - base) * (float(s % P) == lit ? .34 * glow : 0.);      // whose turn it is
  col = base * mix(.8, 1., smoothstep(0., .13, d));
  float lum = dot(base, vec3(.3, .6, .1));
  col = mix(col, accent, smoothstep(aa, -aa, S.z));
  col = mix(col, mix(base * .72, base + .16, step(lum, .42)), smoothstep(aa, -aa, S.w));
  // rings that follow the outline, more of them as space gets odder
  if (trip > 0.) { float w0 = .055, x = d / w0 - time * .5, e = foot / w0, b = abs(fract(x) - .5) * 2.; b = smoothstep(.5 - e * 1.5, .5 + e * 1.5, b); vec3 c2 = mix(base * .7, mix(base, accent, .7), .5 + .5 * sin(float(ink) * 2. + floor(x) * 1.7)); col = mix(col, c2, trip * b * smoothstep(.02, .06, d) * smoothstep(1.2, .5, e)); }
  col = mix(col, lum < .2 ? base + .45 : dk, smoothstep(aa, -aa, S.y));
  // the eye
  vec4 e0 = texelFetch(body, ivec2(${POINTS + 2 * STROKES}, l0), 0), e1 = texelFetch(body, ivec2(${POINTS + 2 * STROKES}, l1), 0), r0 = texelFetch(body, ivec2(${POINTS + 2 * STROKES + 1}, l0), 0), r1 = texelFetch(body, ivec2(${POINTS + 2 * STROKES + 1}, l1), 0);
  vec4 ee = mix(e0, e1, lf); vec2 er = mix(r0.xy, r1.xy, lf);
  for (int i = 0; i < 2; i++) {
    vec2 c = i == 0 ? ee.xy : ee.zw, v = y - c; float R = i == 0 ? er.x : er.y, D = length(v); if (R <= 0. || D > R * 1.6) continue;
    vec2 T = move[me].xy, at = px - div(mul(v, T), J), look = mul(mul(vec2(T.x, -T.y), J), pointer - at); float far = length(look) / px1;
    look = look / max(length(look), 1e-9) * min(1., far * px1 / (R * 2.5)) * (1. - stare);
    float beat = time * .23 + self * 7., lid = smoothstep(.0, .012, abs(fract(beat) - .5) - .012) ;
    vec2 v2 = vec2(v.x, v.y); float white = smoothstep(aa, -aa, D - R), pupil = smoothstep(aa, -aa, length(v - look * R * .42) - R * .52), ring = smoothstep(aa, -aa, abs(D - R) - R * .14);
    float glint = smoothstep(aa, -aa, length(v - look * R * .42 + mul(vec2(T.x, -T.y), J / px1 * R * vec2(1, -1)).xy * .0 - vec2(-.12, .16) * R) - R * .15);
    vec3 ev = mix(vec3(.98, .97, .92), vec3(.03, .03, .06), pupil); ev = mix(ev, vec3(1), glint * .9);
    ev = mix(base * .82, ev, lid); col = mix(col, ev, white * smoothstep(-aa, aa, d)); col = mix(col, vec3(.03, .03, .06), ring * smoothstep(-aa, aa, d));
  }
  // the line they share
  float lw = max(gap * min(length(dw), 1.3), .55 * foot);
  col = mix(col, dk, smoothstep(lw + aa, lw - aa, d)); if (reveal < 90.) col = mix(col, paper[0], smoothstep(aa, -aa, d));
  if (far) { float R = unit / (2. * sqrt(k)), h = length(px) / R; col = mix(paper[0], col, .06 + .2 * smoothstep(1., 1.9, h)) * (1. - .75 * exp(-(h - 1.) * 9.)); }
  else if (fall > 0.) { vec2 q = px / (unit / (2. * sqrt(k))); col *= 1.06 - .62 * pow(fall, 1.4) + .16 * dot(q, vec2(-.5, .6)); }
  outColor = vec4(col + g * grain, 1);
}`;
