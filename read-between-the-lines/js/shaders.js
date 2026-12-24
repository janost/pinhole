// The shaders. Everything is measured in ems of the text. The sheet is flat at z = 0, x runs to the right and y down the page.

/** A square of sea that tiles. Each wave fits it a whole number of times. */
export const WAVES = `
in vec2 uv; layout(location = 0) out vec4 wave; layout(location = 1) out vec4 sway;
uniform float time, size, seed, spread; uniform vec2 wind;
float hash(float n) { return fract(sin(n * 91.7 + seed * 17.3) * 43758.5); }
void main() {
  vec4 w = vec4(0); vec2 s = vec2(0); float total = 0.;
  for (int i = 0; i < 36; i++) {
    float f = float(i), len = 1.6 * pow(1.082, f), a = atan(wind.y, wind.x) + (hash(f) - .5) * spread; vec2 k = round(len * vec2(cos(a), sin(a))); float l = length(k); if (l < 1.) continue;
    float amp = pow(l, -1.55) * (.5 + hash(f + 50.)), turn = 6.2832 * (dot(k, uv) + hash(f + 9.)) - sqrt(10.3 * 6.2832 * l / size) * time, c = cos(turn), q = sin(turn);
    w.x += amp * c; w.yz -= amp * q * k * 6.2832; s -= amp * q * k / l; total += amp * amp;
  }
  float g = 1. / sqrt(total * .5); wave = vec4(w.x, w.yz / size, 0) * g; sway = vec4(s * g, 0, 0);
}`;

/** Rings on the water: height and speed. The sheet is stiff at the edge. */
export const POND = `
in vec2 uv; out vec4 o; uniform sampler2D pond; uniform vec2 sheet; uniform vec4 drops[8]; uniform float shore, still;
void main() {
  vec2 e = 1. / vec2(textureSize(pond, 0)), v = texture(pond, uv).xy;
  float near = texture(pond, uv + vec2(e.x, 0)).x + texture(pond, uv - vec2(e.x, 0)).x + texture(pond, uv + vec2(0, e.y)).x + texture(pond, uv - vec2(0, e.y)).x, far = texture(pond, uv + e).x + texture(pond, uv - e).x + texture(pond, uv + vec2(e.x, -e.y)).x + texture(pond, uv + vec2(-e.x, e.y)).x;
  float lap = (near * 4. + far) / 20. - v.x; v.y += lap * .62; v.y *= .9935; v.x += v.y; v.x *= .9985;
  vec2 p = uv * sheet; for (int i = 0; i < 8; i++) { vec2 d = (p - drops[i].xy) / drops[i].z; v.y += drops[i].w * exp(-dot(d, d)); }
  vec2 b = min(uv, 1. - uv) * sheet; v *= mix(.9, 1., ramp(0., 14., min(b.x, b.y))); o = vec4(v * still, 0, 1);
}`;

/** The whale seen from above. */
const WHALE = `
uniform sampler2D shape; uniform vec4 whale, body, bend;   // x, y, heading | length, depth, stroke, how hard he strokes | turn, pitch, how solid he is, how far his flukes have come away from the water
uniform vec4 sock, limb, pull;      // x, y, heading | length out of the water, 0 tail or 1 head, lean at the foot, lean at the top | how far it has let go, roll, sunk, -
/** Height of a cloth over a ridge of half width a and height t, at a distance q from the middle. */
float ridge(float q, float a, float t) { q = abs(q); float u = q / a; u *= u; return q < a ? t * (1. - u * mix(u, 1., .35)) : (a - q) * 1.4; }
/** The whale seen from above. How far his back is over the water at p, and how close p is to him. */
float back(vec2 p) {
  vec2 d = p - whale.xy; float s = .4 - dot(d, whale.zw) / body.x, q = dot(d, vec2(-whale.w, whale.z)) / body.x; q -= bend.x * (s - .4) * (s - .4);
  if (s < -.25 || s > 1.25 || abs(q) > .6) return -30.;
  vec4 f = texture(shape, vec2(clamp(s, 0., 1.), .25)); float spine = body.y + bend.y * (s - .4) * body.x - bend.w * 34. * ramp(.5, .88, s) + body.w * body.x * (.01 + .055 * s * s) * sin(5.5 * s - body.z), ends = max(max(-s * 3.2, (s - 1.) * 1.4), 0.);
  float trunk = ridge(q, f.x, f.y), fluke = ridge(q, max(f.z, .001), f.w) - .006; vec2 fin = vec2(s - .335 - (abs(q) - .08) * .75, abs(q) - .125) / vec2(.03, .065); float paddle = ridge(length(fin) * .045, .045, .016) - .022;
  return spine + body.x * (max(trunk, max(fluke, paddle)) - ends);
}
`;

/** Where a point of the sheet is in space. */
export const SHEET = WHALE + `
uniform sampler2D waveA, swayA, waveB, swayB, sky, pond;
uniform vec4 sheet; uniform vec3 pit; // width, height, where the land ends, how much of the sea is awake | the eddy: x, y, radius
const float TA = 236., TB = 61.;
float awake(vec2 p) {
  float land = ramp(sheet.z - 8., sheet.z + 60., p.x + 14. * sin(p.y * .021) + 9. * sin(p.y * .057 + 2.)); vec2 out_ = max(max(-p, p - sheet.xy), 0.);
  return land * sheet.w * ramp(34., 0., length(out_)) * mix(.45, 1.7, texture(sky, clamp(p / sheet.xy, 0., 1.)).x);
}
float soft(float x, float k) { return x > 12. * k ? x : k * log(1. + exp(x / k)); }
/** The sheet pulled up over something that stands in the water, like a sock. */
vec3 pulled(vec2 p, vec3 flat_) {
  vec2 d = p - sock.xy; float rho = length(d), out_ = limb.x, edge = out_ * 1.35 + 24.; if (rho >= edge || out_ < .01) return flat_;
  vec2 fwd = sock.zw, side = vec2(-fwd.y, fwd.x), a = rho > 1e-4 ? vec2(dot(d, side), dot(d, fwd)) / rho : vec2(0, 1);
  float row = limb.y > .5 ? .875 : .625, s = min(rho, out_); vec4 f = texture(shape, vec2(min(s / 64., 1.), row)); float h = max(texture(shape, vec2(min(out_ / 64., 1.), row)).z - f.z, 0.), tall = limb.y > .5 ? 58. : 34., k = (limb.w - limb.z) / tall; if (abs(k) < 1e-4) k = 1e-4;
  float c = cos(pull.y), r = sin(pull.y); vec2 b;
  if (limb.y > .5) {   // the head: a blunt forehead that hangs over a thin jaw, a dent for an eye, a flipper on either side
    vec2 t = vec2(c * a.x - r * a.y, r * a.x + c * a.y); float under = ramp(-.15, .75, t.y), wide = abs(t.x), solid = 1. - ramp(3., 15., pull.z), there = ramp(8., 13., s) * ramp(35., 27., s); f.y = mix(f.y, f.w, under);
    f.xy += there * vec2(1.9 * ramp(.42, .2, wide) - 1.1 * ramp(.3, .46, wide) * ramp(.75, .52, wide)) * under; f.xy -= 1.1 * solid * exp(-(pow((s - 30.) / 1.6, 2.) + pow((t.y - .3) / .13, 2.)));
    f.xy *= 1. + .02 * sin(s * 1.7 + 2.5 * t.y) * ramp(31., 42., s); float fin = solid * exp(-pow((s - 39.) / 2.6, 2.)) * ramp(.8, .97, wide) * ramp(-.25, .15, t.y);
    b = vec2(t.x * f.x, t.y * f.y) + vec2(sign(t.x) * 11., 5.) * fin; h = max(h - fin * 6., 0.); b = vec2(c * b.x + r * b.y, -r * b.x + c * b.y);
  } else b = a * f.xy;
  float lean = limb.z + k * h; vec2 at = vec2(cos(limb.z) - cos(lean), sin(lean) - sin(limb.z)) / k;     // along the heading, and up
  float foot = min(3.4, out_ * .3), flare = foot * exp(-h / max(foot, .01)); b += normalize(b + 1e-5) * flare; at.x += b.y * cos(lean); at.y -= b.y * sin(lean) * (1. - exp(-h / 4.));
  if (limb.y < .5) { float x = abs(b.x) / 14.8, lift = (1.5 * sin(3.1416 * min(x, 1.) * .8) - 2.2 * exp(-x * x * 70.) + 1.2 * x * x) * exp(-f.z / 5.); at += lift * vec2(sin(lean), cos(lean)); }
  vec3 o = vec3(sock.xy + side * b.x + fwd * at.x, flat_.z * ramp(8., 0., h) + at.y - pull.z);
  if (rho > out_) { float m = (rho - out_) / (edge - out_); o = vec3(mix(o.xy, flat_.xy, m * (.5 + m * (1. - .5 * m))), mix(o.z, flat_.z, ramp(0., .25, m))); }
  o.z = flat_.z + soft(o.z - flat_.z, .5) - .3466 * exp(-abs(o.z - flat_.z));
  return mix(o, flat_, pull.x);
}
/** The eddy draws the sheet down. */
float dip(vec2 p) { float r = length(p - pit.xy) / pit.z; return r > 1.5 ? 0. : (1. / (.05 + r * r) - 1. / 2.3) * .95 * ramp(1.5, .7, r); }
vec3 lie(vec2 p) {
  float a = awake(p) * ramp(.55, 1.2, length(p - pit.xy) / pit.z); vec4 u = texture(waveA, p / TA), v = texture(waveB, p / TB); vec2 e = max(vec2(0), max(-p, p - sheet.xy));
  vec3 o = vec3(p + a * (texture(swayA, p / TA).xy * 2.2 + texture(swayB, p / TB).xy * .42), a * (u.x * 2.7 + v.x * .5) + texture(pond, clamp(p / sheet.xy, 0., 1.)).x * exp(-dot(e, e) * .004));
  float b = back(p); o.z = mix(o.z, o.z * .35, ramp(-6., 2., b) * bend.z) + soft(b, 1.3) * bend.z;
  o.z -= dip(p); return pulled(p, o);
}`;

export const SHEET_VS = SHEET + `
uniform mat4 view; uniform vec3 eye; uniform vec4 rays[3]; uniform ivec2 grid; uniform float stretch;
out vec2 page; out vec3 normal, place; out float foam;
void main() {
  vec2 q = vec2(gl_VertexID % (grid.x + 1), gl_VertexID / (grid.x + 1)) / vec2(grid) * 2. - 1., far = max(abs(q) - .84, 0.) / .16; vec2 more = sign(q) * vec2(1, -1) * far * far * stretch; q *= 1.12; vec3 ray = rays[0].xyz * q.x + rays[1].xyz * q.y + rays[2].xyz; vec2 p = (eye + ray * (eye.z / max(-ray.z, .02))).xy + more; float e = clamp(eye.z / float(grid.y) * .55, .06, 3.);
  #ifdef QUICK
  gl_Position = view * vec4(lie(p), 1); return;
  #endif
  vec3 o = lie(p), x = lie(p + vec2(e, 0)) - o, y = lie(p + vec2(0, e)) - o; vec3 n = cross(x, y); normal = n / max(length(n), 1e-6); page = p; place = o; foam = ramp(1.5, 3.4, awake(p) * (texture(waveA, p / TA).x + texture(waveB, p / TB).x * .35));
  gl_Position = view * vec4(o, 1);
}`;

/** How the letters print: shared by the sheet and by the letters that come off it. */
export const PRINT = `
uniform sampler2D type, metrics; uniform vec4 set;   // atlas width and height, pixels per em, reach
const vec3 PAPER = vec3(.95, .922, .855), BLACK = vec3(.085, .075, .08), RED = vec3(.8, .13, .06);
/** Distance in ems to the edge of a letter, in a weight from 0 (light) to 1 (black) and a bit beyond on either side. */
float letter(int g, vec2 p, float weight) {
  vec4 a = texelFetch(metrics, ivec2(g, 0), 0), b = texelFetch(metrics, ivec2(g, 1), 0); vec2 q = vec2(p.x - b.x, b.y - p.y) * set.z; if (q.x < .5 || q.y < .5 || q.x > a.z - .5 || q.y > a.w - .5) return -1.;
  vec2 d = textureLod(type, (a.xy + q) / set.xy, 0.).rg; float w = clamp(weight, 0., 1.); return (mix(d.r, d.g, w) - .5) * 2. * set.w + (weight - w) * .022;
}
`;

export const SHEET_FS = PRINT + WHALE + `
in vec2 page; in vec3 normal, place; in float foam; out vec4 o;
uniform sampler2D cells, marks, gone, grey, found, sky, grain; uniform highp sampler2DShadow shade; uniform mat4 sun; uniform vec3 light; uniform vec4 sheet, cut, lines; // cut: pitch, measure, line height, base | lines: rows, cells per line, lines per row of the texture, columns
uniform float shaded, seek, showing;
bool slot(vec2 p, out vec2 q, out ivec2 at) {
  float col = floor((p.x + .4) / cut.x), row = floor(p.y / cut.z); if (col < 0. || row < 0. || col >= lines.w || row >= lines.x) return false;
  q = vec2(p.x - col * cut.x, cut.w - (p.y - row * cut.z)); int c = int(floor(q.x * 5.12)) + 2; if (c < 0 || c >= int(lines.y)) return false;
  int l = int(col * lines.x + row), n = int(lines.z); at = ivec2(l % n * int(lines.y) + c, l / n); return true;
}
/** Black ink and red ink at a point of the page. */
vec2 print(vec2 p, float weight, float blur) {
  vec2 q; ivec2 at; if (!slot(p, q, at)) return vec2(0); vec4 c = texelFetch(cells, at, 0) * 255. + .5; if (c.x < 1.) return vec2(0);
  float mark = texelFetch(marks, at, 0).x * 255., red = mark > .5 && (seek < .5 || mark > 1.5) ? 1. : 0., left = float(at.x % int(lines.y) - 2) * .1953125, ink = 0.; vec2 away = texelFetch(gone, at, 0).xy; weight += mark > 1.5 ? .9 : 0.;
  for (int i = 0; i < 2; i++) { int g = int(i == 0 ? c.x : c.z); if (g < 8) break; float x = left + (floor(i == 0 ? c.y : c.w) - 200.) / 128.; ink = max(ink, clamp(.5 + letter(g, vec2(q.x - x, q.y), weight) / blur, 0., 1.) * (1. - (i == 0 ? away.x : away.y))); }
  return ink * vec2(1, red);
}
void main() {
  float pale = max(ramp(-9., 1.5, back(page)) * bend.z, .62 * ramp(limb.x + 2., limb.x - 4., length(page - sock.xy)) * ramp(2., 9., limb.x) * (1. - pull.x)); vec2 dx = dFdx(page), dy = dFdy(page); float fx = max(length(vec2(dx.x, dy.x)), 1e-4), fy = max(length(vec2(dx.y, dy.y)), 1e-4), fine = sqrt(fx * fy);
  vec2 at = page / sheet.xy, e = max(vec2(0), max(-page, page - sheet.xy)); float dark = texture(sky, clamp(at, 0., 1.)).y * exp(-dot(e, e) * .006) * (1. - pale);
  float lit = clamp(dot(normalize(normal), light) / light.z, 0., 2.2), sh = 1.;
  if (shaded > .5) { vec4 s = sun * vec4(place, 1); s.xyz = s.xyz * .5 + .5; if (all(greaterThan(s.xyz, vec3(0))) && all(lessThan(s.xyz, vec3(1)))) { sh = 0.; float r = 1.3 / float(textureSize(shade, 0).x); s.z -= .0022; for (int i = 0; i < 4; i++) sh += texture(shade, s.xyz + vec3(vec2(i % 2, i / 2) * 2. - 1., 0) * r) * .25; } }
  lit = mix(min(lit, .35), lit, sh);
  // The engraver's trick: there is one ink, and shade is made by cutting the letters heavier.
  float weight = clamp(.15 + (1. - lit) * (lit < 1. ? 1.5 : .8) + dark * 1.15 - pale * .8 - foam * .7, -1.1, 2.4); vec2 ink = vec2(0); float near = 1. - ramp(.19, .36, fine);
  if (near > 0.) {
    if (fine < .035) ink = print(page, weight, max(fine, .002) * 1.1);
    else { float b = max(fx, fy) * .72; ink = (print(page + dx * .375 + dy * .125, weight, b) + print(page - dx * .125 + dy * .375, weight, b) + print(page - dx * .375 - dy * .125, weight, b) + print(page + dx * .125 - dy * .375, weight, b)) * .25; }
  }
  if (near < 1.) {   // too small to read: how much ink there is hereabouts, still in lines for as long as the lines can be told apart
    vec4 g = texture(grey, at); vec2 in_ = step(vec2(0), page) * step(page, sheet.xy); float cover = g.x / 1.7 * mix(.8, 1.75, clamp(weight, 0., 1.)) * (1. + min(weight, 0.) * .55 + max(weight - 1., 0.) * .32) * in_.x * in_.y;
    float line = 1. + 1.15 * cos(6.2832 * (page.y - cut.w + .24) / cut.z) * exp(-pow(fy / cut.z * 1.9, 2.)), red = g.y; if (seek > .5) { float f = texture(found, at).x * in_.x * in_.y; red = clamp(f * 5., 0., 1.); cover = max(cover, clamp(f * 2.6, 0., .95)); }
    ink = mix(clamp(cover * max(line, 0.), 0., 1.) * vec2(1, red), ink, near);
  }
  float rag = (texture(grain, page * .37).x - .5) * .05 * ramp(.12, .02, fine) + (texture(grain, page * .031).y - .5) * .03; vec3 paper = mix(PAPER, vec3(.995, .985, .955), max(pale, foam * .5)) * (1. + rag) * mix(1., min(lit, 1.25), .32);
  vec3 dye = mix(BLACK, RED, ink.x > 0. ? ink.y / ink.x : 0.); if (fine < .02) {   // close up, the type has bitten into the paper: ink gathers at the edges, and the edges catch the light
    float k = ramp(.02, .006, fine); vec2 l = normalize(light.xy) * .011; float up = print(page + l, weight, .012).x, down = print(page - l, weight, .012).x; dye += (texture(grain, page * 1.7).x - .42) * .16 * k + .07 * k * min(up, down); paper *= 1. + k * (.1 * up - .13 * down) * (1. - ink.x);
  }
  o = vec4(mix(paper, dye, clamp(ink.x, 0., 1.) * ramp(0., 1., showing) * .96), 1);
}`;

export const SHADE_FS = 'void main() {}';

/** Letters that are not in the columns: the title, the notes in the margin, the eddy at the end, and whatever has come off the sheet. */
export const LOOSE_VS = SHEET + `
layout(location = 0) in vec4 a; layout(location = 1) in vec4 b; layout(location = 2) in vec4 c; // x, y, size, turn | glyph, red, when, how long | away x, away y, height, tumble
uniform mat4 view; uniform float now; uniform int parts; uniform vec4 eddy; uniform sampler2D metrics; uniform vec4 set; out vec2 q; out vec3 normal; flat out float glyph; out float red;
void main() {
  glyph = b.x; red = b.y; vec4 m = texelFetch(metrics, ivec2(int(b.x), 0), 0), k = texelFetch(metrics, ivec2(int(b.x), 1), 0); int N = parts; int cell = gl_VertexID / 6, j = gl_VertexID % 6; ivec2 g = ivec2(cell % N, cell / N) + ivec2(j == 1 || j == 2 || j == 4 ? 1 : 0, j == 2 || j == 4 || j == 5 ? 1 : 0); vec2 t = vec2(g) / float(N);
  q = vec2(k.x + t.x * m.z / set.z, k.y - t.y * m.w / set.z); vec2 v = vec2(q.x, -q.y) * a.z; float turn = a.w, z = 0.; vec2 at = a.xy; vec3 up = vec3(0, 0, 1);
  if (b.w > 0.) {   // thrown: up, out and back to where it was printed
    float f = (now - b.z) / b.w; if (f <= 0. || f >= 1.) { gl_Position = vec4(2, 2, 2, 1); return; }
    float arc = 4. * f * (1. - f), spin = f * 6.2832 * c.w; at += c.xy * arc * (1. - f * .35); z = c.z * arc; vec2 mid = vec2(.25, -.2); v = (v - mid) * (1. + arc * 1.1); vec3 w = vec3(v.x * cos(spin), v.y, v.x * sin(spin)); float s2 = sin(spin * .7), c2 = cos(spin * .7); w = vec3(w.x, w.y * c2 - w.z * s2, w.y * s2 + w.z * c2); w.xy += mid;
    vec3 o = lie(at); up = vec3(-sin(spin) * .5, s2 * .5, 1); normal = normalize(up); gl_Position = view * vec4(o + w + vec3(0, 0, z), 1); return;
  }
  if (b.w < 0.) { float s = -now * eddy.w; turn += s; vec2 d = at - eddy.xy; at = eddy.xy + mat2(cos(s), sin(s), -sin(s), cos(s)) * d; }
  float co = cos(turn), si = sin(turn); at += vec2(co * v.x - si * v.y, si * v.x + co * v.y); vec3 o = lie(at), x = lie(at + vec2(.3, 0)) - o, y = lie(at + vec2(0, .3)) - o; normal = normalize(cross(x, y));
  gl_Position = view * vec4(o, 1); gl_Position.z -= .0006 * gl_Position.w;
}`;
export const LOOSE_FS = PRINT + `
in vec2 q; in vec3 normal; flat in float glyph; in float red; out vec4 o; uniform vec3 light; uniform float showing;
void main() {
  float lit = clamp(dot(normalize(normal), light) / light.z, 0., 2.), blur = max(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y)))), d = letter(int(glyph + .5), q, .17 + (1. - lit) * 1.2); float ink = clamp(.5 + d / max(blur, 1e-4), 0., 1.) * showing; if (ink < .01) discard;
  o = vec4(mix(BLACK, RED, red), ink * .96);
}`;

/** Marks the letters that have left the page, so that the page does not print them too. */
export const GONE_VS = `layout(location = 0) in vec4 a; uniform vec2 size; uniform float now; flat out vec2 which; void main() { bool up = now > a.z && now < a.w; float c = a.x; gl_PointSize = 1.; gl_Position = up ? vec4((vec2(mod(c, size.x), floor(c / size.x)) + .5) / size * 2. - 1., 0, 1) : vec4(2, 2, 2, 1); which = vec2(1. - a.y, a.y); }`;
export const GONE_FS = 'flat in vec2 which; out vec4 o; void main() { o = vec4(which, 0, 1); }';

export const SHOW = 'in vec2 uv; out vec4 o; uniform sampler2D picture; void main() { o = texture(picture, uv); }';
