// Her house. It stands on the nucleus itself, in the middle of the garden. Lengths here are metres; the garden is about a hundred of them across.
// Only compiled into the pass that draws the last few halvings, when there is something to see.
export const METRE = .0095;       // in the units of the copy, whose heart is one across

export const HOME = `
uniform vec4 car; uniform float door, lampsOn, smoke;    // car: x, z, heading, headlamps
const float M = ${METRE};
float bx(vec3 p, vec3 b) { vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }
float bx2(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float cap(vec3 p, vec3 a, vec3 b, float r) { vec3 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)) - r; }
float hh(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float nz(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hh(i), hh(i + vec3(1, 0, 0)), f.x), mix(hh(i + vec3(0, 1, 0)), hh(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hh(i + vec3(0, 0, 1)), hh(i + vec3(1, 0, 1)), f.x), mix(hh(i + vec3(0, 1, 1)), hh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }

// Ground: lumpy snow, with the path dug out of it. The path runs from the door to the gate and on to the drive.
float pathX(float z) { return 1.1 * sin((z - 3.) * .16) * smoothstep(3., 9., z); }
float ground(vec2 p) {
  float s = .32 * nz(vec3(p * .16, 1.)) + .10 * nz(vec3(p * .7, 5.));
  float path = smoothstep(.62, 1.05, abs(p.x - pathX(p.y))) + step(p.y, 3.) + smoothstep(14., 15.4, p.y);
  float bank = exp(-pow(abs(p.x - pathX(p.y)) - 1.25, 2.) * 5.) * .16 * step(3., p.y) * smoothstep(15., 14., p.y);
  float drive = smoothstep(1.5, 2.3, abs(p.y - 16.5));
  s = s * min(clamp(path, 0., 1.), drive) + bank * drive;
  s += .55 * exp(-max(bx2(p, vec2(5., 3.2)), 0.) * 1.1) * step(.9, abs(p.x) + step(p.y, 0.));   // drifted against the walls
  return s;
}
vec3 fir(vec3 p, float h, float n) {               // distance, height up the tree, snow on it
  float y = clamp(p.y / h, 0., 1.), r = length(p.xz), a = atan(p.z, p.x), tier = fract(y * 6. - .15 * sin(a * 5. + n));
  float w = h * .30 * (1. - y) * (.62 + .5 * (1. - tier)) + .03; w *= 1. + .09 * sin(a * 9. + floor(y * 6.) * 2. + n) + .06 * sin(a * 17. - n) + .22 * (nz(p * 3.2 + n) - .5);
  float d = max((r - w) * .5, max(p.y - h, .5 - p.y));
  return vec3(min(d, max(r - .16, p.y - 1.)), y, smoothstep(.75, .2, tier));
}
// id: 1 snow, 2 wall, 3 fir, 4 chimney, 5 car body, 6 car glass, 7 tyre, 8 snowman's hat, 9 carrot, 10 her, 11 inside the door, 12 the Christmas tree, 13 wood
vec2 pick(vec2 a, vec2 b) { return a.x < b.x ? a : b; }
vec2 house(vec3 p) {
  vec2 r = vec2(bx(p - vec3(0, 2.2, 0), vec3(4.6, 2.4, 2.9)) - .04, 2);
  float gable = max(abs(p.x) - 4.6, dot(vec2(abs(p.z), p.y - 6.75), vec2(.70, .714)) - .02); r.x = min(r.x, max(gable, 4. - p.y));
  // Roof, with a good foot of snow on it.
  float sl = dot(vec2(abs(p.z), p.y - 6.95), vec2(.70, .714)), lump = .10 * nz(vec3(p.xz * .9, 2.)), along = abs(p.x) - 5.05, eave = 4.05 - p.y;
  float snow = max(max(sl - .34 - lump, -sl - .04), max(along, eave)); snow = max(snow, -1e3); 
  float tile = max(max(abs(sl + .08) - .07, along - .05), eave + .06);
  r = pick(r, vec2(snow - .05, 1)); r = pick(r, vec2(tile, 13));
  vec3 q = p - vec3(3.3, 7.1, -.2); r = pick(r, vec2(bx(q, vec3(.55, 1.5, .5)), 4)); r = pick(r, vec2(bx(q - vec3(0, 1.62, 0), vec3(.62, .13, .57)) - .08, 1));
  r = pick(r, vec2(bx(q - vec3(0, 1.85, 0), vec3(.2, .22, .2)), 4));
  // Porch
  vec3 o = p - vec3(0, 2.75, 3.5); float ps = dot(vec2(abs(o.x), o.y - .55), vec2(.6, .8));
  r = pick(r, vec2(max(max(ps - .12, -ps - .10), max(abs(o.z) - .85, abs(o.x) - 1.25)) - .03, 1));
  vec3 br = vec3(abs(p.x) - 1.02, p.yz); r = pick(r, vec2(min(cap(br, vec3(0, 1.75, 2.95), vec3(0, 2.7, 4.0), .055), cap(br, vec3(0, 2.72, 2.9), vec3(0, 2.72, 4.2), .06)), 13));
  // The doorway is hollow, so there is somewhere for the light to come from.
  float hole = bx(p - vec3(0, 1.1, 2.7), vec3(.52, 1.1, .6)); if (-hole > r.x) r = vec2(-hole, 11);
  if (door < .99) { float a = door * 1.9; vec3 d = p - vec3(-.52, 1.1, 2.86); d.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * d.xz; r = pick(r, vec2(bx(d - vec3(.52, 0, 0), vec3(.51, 1.08, .035)), 14)); }
  if (door > .02) {  // and there she is
    vec3 g = p - vec3(-.10, 0, 2.66 + .42 * door); float w = .02 * sin(time * 1.3);
    float b = smin(cap(g, vec3(0, .1, 0), vec3(0, .95, 0), .25 - .07 * g.y), cap(g, vec3(0, 1.0, 0), vec3(0, 1.18, 0), .17), .15);
    b = smin(b, length((g - vec3(w, 1.47, .02)) * vec3(1, .92, 1)) - .135, .05); b = min(b, length(g - vec3(w, 1.62, -.06)) - .085);
    vec3 hnd = vec3(.38, 1.42 + .10 * sin(time * 5.) * door, .16); b = smin(b, cap(g, vec3(.17, 1.12, 0), vec3(.36, 1.08, .1), .055), .04); b = smin(b, cap(g, vec3(.36, 1.08, .1), hnd, .045), .03);
    b = smin(b, cap(g, vec3(-.17, 1.12, 0), vec3(-.2, .8, .14), .055), .05);
    r = pick(r, vec2(b, 10));
  }
  return r;
}
vec2 motor(vec3 p) {                               // a small estate car with too much on the roof
  p.xz -= car.xy; float c = cos(car.z), s = sin(car.z); p.xz = mat2(c, -s, s, c) * p.xz;   // nose along +x
  float far = bx(p - vec3(0, .8, 0), vec3(2.3, 1.1, 1.)); if (far > 1.5) return vec2(far, 5);
  float body = bx(p - vec3(0, .62, 0), vec3(1.95, .26, .74)) - .12, cab = max(bx(p - vec3(-.45, 1.1, 0), vec3(1.4, .36, .62)) - .1, dot(p - vec3(1.0, 1.1, 0), vec3(.75, .66, 0)) - .12);
  vec2 r = vec2(smin(body, cab, .12), 5);
  float glass = max(cab - .015, max(abs(p.y - 1.18) - .2, -min(abs(abs(p.x + .35) - .62) - .06, 1.)));
  if (glass < r.x + .012) r.y = 6.;
  r = pick(r, vec2(bx(p - vec3(-.45, 1.68, 0), vec3(.95, .13, .5)) - .06, 8)); r = pick(r, vec2(bx(p - vec3(-.45, 1.9, 0), vec3(.9, .02, .46)) - .06, 1));
  vec3 w = vec3(abs(p.x) - 1.22, p.y - .34, abs(p.z) - .78); r = pick(r, vec2(max(length(w.xy) - .33, abs(w.z) - .11), 7));
  return r;
}
vec2 yard(vec3 p) {
  vec2 r = vec2((p.y - ground(p.xz)) * .8, 1);
  float dh = bx(p - vec3(0, 4.4, .4), vec3(5.4, 4.9, 4.2)); r = pick(r, dh > 1. ? vec2(dh, 2) : house(p));
  r = pick(r, motor(p));
  // Snowman, wearing the hat
  vec3 q = p - vec3(-6.4, .1, 9.); float sm = length(q - vec3(0, .55, 0)) - .68;
  if (sm > 2.) r = pick(r, vec2(sm - 1.2, 1)); else {
    sm = smin(smin(sm, length(q - vec3(0, 1.45, 0)) - .47, .08), length(q - vec3(0, 2.1, 0)) - .31, .06); r = pick(r, vec2(sm, 1));
    r = pick(r, vec2(min(max(length(q.xz) - .24, abs(q.y - 2.6) - .2), max(length(q.xz) - .4, abs(q.y - 2.38) - .025)), 8));
    r = pick(r, vec2(cap(q, vec3(.1, 2.1, .28), vec3(.2, 2.08, .62), .035), 9));
    r = pick(r, vec2(min(cap(q, vec3(.4, 1.5, 0), vec3(1.15, 1.95, .15), .025), cap(q, vec3(-.4, 1.5, 0), vec3(-1.1, 1.8, .3), .025)), 13)); }
  // The tree by the door, and the ones that were always there
  vec3 t = p - vec3(6.6, 0, 7.6); r = pick(r, vec2(fir(t, 5.2, 1.).x, 12));
  float f = 1e5; 
  for (int i = 0; i < 9; i++) { vec4 k = vec4[9](vec4(-10, -7, 9, 1), vec4(-14, -2, 7, 2), vec4(9, -9, 11, 3), vec4(13.5, -4, 8, 4), vec4(-7, -12, 12, 5), vec4(3, -13, 10, 6), vec4(17, 3, 6, 7), vec4(-17, 6, 6.5, 8), vec4(15, -11, 12.5, 9))[i];
    vec3 e = p - vec3(k.x, 0, k.y); if (length(e.xz) - k.z * .36 < f) f = min(f, fir(e, k.z, k.w).x); }
  r = pick(r, vec2(f, 3));
  // Garden wall with a gap for the path and one for the drive
  float wall = max(bx(vec3(abs(p.x) - 11., p.y - .4, p.z - 13.), vec3(9.6, .45 + .05 * nz(p * 2.), .24)), -1e3);
  r = pick(r, vec2(wall, 4)); r = pick(r, vec2(bx(vec3(abs(p.x) - 11., p.y - .96, p.z - 13.), vec3(9.6, .06, .26)) - .07 - .03 * nz(p * 3.), 1));
  r = pick(r, vec2(bx(vec3(abs(p.x) - 1.45, p.y - .75, p.z - 13.), vec3(.2, .75, .3)), 4)); r = pick(r, vec2(length(vec3(abs(p.x) - 1.45, p.y - 1.6, p.z - 13.)) - .24, 1));
  return r;
}
vec3 yardNormal(vec3 p, float e) { vec2 k = vec2(1, -1); return normalize(k.xyy * yard(p + k.xyy * e).x + k.yyx * yard(p + k.yyx * e).x + k.yxy * yard(p + k.yxy * e).x + k.xxx * yard(p + k.xxx * e).x); }

// The windows: x from the middle, y from the ground, half width, half height
const vec4 WIN[5] = vec4[5](vec4(-2.7, 1.75, .62, .62), vec4(2.7, 1.75, .62, .62), vec4(-2.7, 3.55, .5, .42), vec4(0., 3.75, .42, .4), vec4(2.7, 3.55, .5, .42));
const float LIT[5] = float[5](1., .85, .0, .35, .55);
vec3 pane(vec3 p, vec4 w, float lit, float n) {    // what you can see through one of them
  vec2 u = (p.xy - w.xy) / w.zw; float bar = min(min(abs(u.x), abs(u.y)), min(1. - abs(u.x), 1. - abs(u.y)));
  float curtain = smoothstep(.38, .62 + .06 * sin(u.y * 3.), abs(u.x)); vec3 warm = mix(vec3(1., .56, .20), vec3(1., .72, .38), .5 + .5 * u.y);
  vec3 c = warm * (1.5 - .5 * length(u - vec2(.2, .3))) * mix(1., .42 + .16 * sin(u.x * 42.), curtain);
  if (n == 0.) { vec2 e = u - vec2(-.12, -1.); float cat = min(length((e - vec2(0, .16)) * vec2(1.15, .75)) - .24, length(e - vec2(.02, .56)) - .15);      // the cat
    cat = min(cat, max(abs(abs(e.x - .02) - .10) * 1.9 + e.y - .80, .58 - e.y)); c = mix(c, vec3(.03, .015, .01), smoothstep(.03, 0., cat) * .9); }
  return mix(vec3(.05, .045, .04), c * lit * 2.6 + vec3(.012, .018, .035), smoothstep(.05, .10, bar));
}
// Light on the ground and on everything else, from the windows, the door and the headlamps
vec3 warmth(vec3 p, vec3 n) {
  vec3 l = vec3(0);
  for (int i = 0; i < 5; i++) { vec4 w = WIN[i]; vec3 d = vec3(w.xy, 3.) - p; float z = p.z - 3.; if (z < 0.) continue;
    float s = .4 + z * .30, a = smoothstep(s, -s * .6, abs(p.x - w.x) - w.z - z * .28); l += vec3(1., .52, .19) * LIT[i] * a * max(dot(n, normalize(d)), 0.) * 7. / (2. + z * z * .55 + z); }
  vec3 d = vec3(0, 1.4, 2.9) - p; float z = p.z - 2.9;
  if (z > 0.) { float s = .12 + z * .16; l += vec3(1., .60, .26) * door * smoothstep(s, -s, abs(p.x) - .5 - z * .24) * max(dot(n, normalize(d)), .0) * 13. / (1.6 + z * z * .30 + z); }
  d = vec3(6.6, 2.4, 7.6) - p; l += vec3(.9, .45, .35) * lampsOn * 1.0 / (1. + dot(d, d) * .14) * (.4 + .6 * max(dot(n, normalize(d)), 0.));
  d = vec3(0, 2.5, 3.9) - p; l += vec3(1., .6, .28) * .8 / (1. + dot(d, d) * .8) * max(dot(n, normalize(d)), 0.);
  vec2 h = vec2(cos(car.z), sin(car.z)), q = p.xz - car.xy - h * 2.; float along = dot(q, h), side = abs(dot(q, vec2(-h.y, h.x)));
  if (along > 0.) l += vec3(1., .88, .68) * car.w * smoothstep(1., -.2, (side - .9) / (.5 + along * .34)) * 6. / (2. + along * along * .10) * (.3 + .7 * max(-dot(n.xz, h), 0.) + .35 * n.y);
  return l;
}
vec3 yardShade(vec3 p, vec3 rd, float t, float id, vec3 n, vec3 sunD, vec3 moonD) {
  vec3 alb = vec3(.86, .90, .97), glow = vec3(0); float shine = 0.;
  if (id == 1.) { alb *= .94 + .1 * nz(p * 9.); vec3 g = floor(p * 26.); glow = vec3(.6, .7, 1.) * step(.998, hh(g)) * .32 * night; }
  else if (id == 2.) {
    vec2 u = abs(n.z) > .6 ? p.xy : p.zy; u.x += .5 * floor(u.y * 3.2) + .07 * sin(u.y * 7. + u.x * 3.); u.y += .035 * sin(u.x * 4.3); vec2 c = floor(u * vec2(1.7, 3.2)), f = fract(u * vec2(1.7, 3.2)); float k = hh(vec3(c, 3.));
    alb = mix(vec3(.34, .29, .24), vec3(.52, .46, .38), k) * mix(.62, 1., smoothstep(0., .10, min(f.x, 1. - f.x) * .6) * smoothstep(0., .12, min(f.y, 1. - f.y))) * (.85 + .3 * nz(p * 7.));
    if (n.z > .6) for (int i = 0; i < 5; i++) { vec4 w = WIN[i]; vec2 e = abs(p.xy - w.xy) - w.zw; float m = max(e.x, e.y);
      if (m < 0.) { glow = pane(p, w, LIT[i], float(i)); alb = vec3(.02); shine = .5; } else if (m < .10) alb = vec3(.78, .76, .70); if (e.x < .18 && abs(p.y - w.y + w.w + .13) < .05) alb = vec3(.9, .93, 1.); }
    if (n.z > .6 && abs(p.x) < .66 && p.y < 2.32) alb = vec3(.75, .73, .68);
  } else if (id == 3. || id == 12.) {
    vec3 q = id == 12. ? p - vec3(6.6, 0, 7.6) : p; alb = vec3(.022, .050, .040); float h = id == 12. ? 5.2 : 9.;
    alb = mix(alb, vec3(.80, .86, .95), smoothstep(.25, .75, n.y + .35 * nz(p * 3.)) * (id == 12. ? .45 : .8));
    if (id == 12.) { float a = atan(q.z, q.x), y = q.y; vec2 g = vec2(a * 2.228 + y * 1.5, y * 2.9), c = floor(g); float k = hh(vec3(mod(c.x, 14.), c.y, 9.)); vec2 b = (c + .5 + .5 * vec2(fract(k * 17.) - .5, fract(k * 53.) - .5)) / vec2(1., 2.9); b.x = (b.x - b.y * 1.5) / 2.228;
      float rb = length(q.xz) + .03, d = length(q - vec3(cos(b.x) * rb, b.y, sin(b.x) * rb)); vec3 hue = k < .3 ? vec3(1., .16, .05) : k < .5 ? vec3(.12, .75, .25) : k < .7 ? vec3(.16, .34, 1.) : k < .85 ? vec3(1., .55, .08) : vec3(.9, .18, .7);
      float tw = .65 + .35 * sin(time * (1.2 + k * 2.) + k * 40.); glow = hue * lampsOn * tw * (7. * smoothstep(.075, .03, d) + .30 * exp(-d * d * 45.)); glow += vec3(1., .8, .4) * lampsOn * 5. * smoothstep(.16, .05, length(q - vec3(0, 5.25, 0))); }
  } else if (id == 4.) alb = mix(vec3(.26, .20, .17), vec3(.42, .34, .28), nz(floor(p * vec3(3., 5., 3.)))) * (.8 + .4 * nz(p * 8.));
  else if (id == 5.) { alb = vec3(.05, .20, .26); shine = .35; vec2 q = p.xz - car.xy; float c = cos(car.z), s = sin(car.z); q = vec2(c * q.x + s * q.y, -s * q.x + c * q.y);
    if (abs(abs(q.y) - .58) < .17 && abs(p.y - .68) < .1) { if (q.x > 1.9) glow = vec3(1., .9, .72) * car.w * 9. + .05; if (q.x < -1.9) glow = vec3(1., .03, .01) * (car.w * 3. + .08); } if (p.y > 1.55) alb = vec3(.86, .9, .97); }
  else if (id == 6.) { alb = vec3(.02); shine = .7; glow = vec3(.10, .07, .04) * (.4 + car.w); }
  else if (id == 7.) alb = vec3(.02);
  else if (id == 8.) alb = vec3(.03, .03, .035);
  else if (id == 9.) alb = vec3(.9, .32, .05);
  else if (id == 10.) { alb = p.y > 1.38 ? vec3(.75, .66, .6) : mix(vec3(.30, .12, .20), vec3(.72, .70, .66), step(abs(p.x + .10), .13) * step(p.y, 1.05)); glow = vec3(1., .5, .2) * .12 * pow(1. - abs(dot(n, rd)), 2.); }
  else if (id == 11.) { alb = vec3(.5, .3, .16); glow = vec3(1., .58, .24) * (1.2 + 1.2 * step(p.z, 2.2)) * smoothstep(0., .3, door); }
  else if (id == 13.) alb = vec3(.13, .09, .065);
  else if (id == 14.) alb = vec3(.42, .035, .03);
  vec3 up = vec3(0, 1, 0);
  float s = 1., a = .25; vec3 q = p + n * .05; for (int i = 0; i < 14; i++) { float d = yard(q + moonD * a).x; s = min(s, 7. * d / a); a += clamp(d, .15, 2.); if (s < .02 || a > 22.) break; } s = clamp(s, 0., 1.);
  float ao = clamp(yard(p + n * .35).x / .35, 0., 1.) * .5 + clamp(yard(p + n * 1.2).x / 1.2, 0., 1.) * .5;
  vec3 light = vec3(.016, .027, .072) * (.55 + .45 * n.y) * (.35 + .65 * ao) + vec3(.022, .010, .016) * (1. - n.y) * .6 + vec3(.17, .23, .40) * max(dot(n, moonD), 0.) * s * .9 + warmth(p, n) * (.5 + .5 * ao) * .55;
  vec3 c = alb * light + glow;
  if (shine > 0.) { vec3 rf = reflect(rd, n); float fr = .04 + .96 * pow(1. - max(dot(-rd, n), 0.), 5.); c += skyCol(vec3(rf.x, abs(rf.y), rf.z)) * fr * shine * 2.; }
  return c;
}
`;
