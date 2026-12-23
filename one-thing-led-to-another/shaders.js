// All GLSL. Units are "one falling domino tall" (rel) unless a name says metres. uH converts: metres = rel * uH.

export const FULL_VS = `
out vec2 vUv;
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); vUv = p; gl_Position = vec4(p * 2. - 1., 1., 1.); }`;

// Tileable fbm, four independent channels.
export const NOISE_FS = `
in vec2 vUv; out vec4 o;
uint h(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; return v.x ^ (v.x >> 15u); }
float r(ivec2 p, int per, int s){ p = ((p % per) + per) % per; return float(h(uvec3(p, s)) & 0xffffffu) / 16777215.; }
float vn(vec2 p, int per, int s){ ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(r(i,per,s), r(i+ivec2(1,0),per,s), f.x), mix(r(i+ivec2(0,1),per,s), r(i+ivec2(1),per,s), f.x), f.y); }
float fbm(vec2 p, int per, int s){ float a = .5, v = 0.; for (int i = 0; i < 7; i++){ v += a * vn(p * float(per), per, s + i * 17); per *= 2; a *= .5; } return v; }
void main(){ o = vec4(fbm(vUv, 4, 1), fbm(vUv, 4, 200), fbm(vUv, 8, 400), fbm(vUv, 16, 600)); }`;

export const COMMON = `
#define NB 12
uniform vec3 uEye, uSun, uZen, uHor, uLit, uAmb;
uniform vec4 uLamp; uniform vec3 uLampC; uniform float uLampS, uGlow; // one lamp: the lantern on the blanket, later the Sun, later everything
uniform mat3 uCam; uniform vec2 uTan;
uniform float uH, uU, uTime, uKap, uSpace, uGlass, uPix, uCloud, uBeat, uDark, uAir;
uniform sampler2D uNoise;
uniform highp sampler2DShadow uShadow; uniform mat4 uSh0, uSh1;
uniform vec4 uBox[NB * 3]; uniform float uPip, uStars; // centre+half height, axis x + first pips, axis y + second pips

float sat(float x){ return clamp(x, 0., 1.); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec4 nz(vec2 p, float fw){ return textureLod(uNoise, p, log2(max(fw * 512., 1.))); }
vec2 globe(vec2 w, vec3 n, float dither){ // w: metres from the picnic. Below 60 degrees the map would smear, so switch to one seen from the side
  return uH > 1e6 && n.y < .42 + .3 * (dither - .5) ? vec2(dot(n.xz, vec2(.8, .6)), n.y) * 6.4e6 + vec2(2.1e6, 9.7e6) : w; }
vec4 nq(vec2 p, float fw){ return mix(nz(p, fw), vec4(.5), smoothstep(.006, .03, fw)); } // goes flat before the repeats show

float tap(vec3 p, float layer){
  vec2 o = vec2(p.x * .5 + layer * .5, p.y);
  return texture(uShadow, vec3(o, p.z));
}
float shadow(vec3 p, vec3 n, float dither, int taps){
  vec3 q = p + n * .012 + uSun * .004;
  vec3 a = (uSh0 * vec4(q, 1.)).xyz, b = (uSh1 * vec4(p + n * .05 + uSun * .01, 1.)).xyz;
  bool near = all(lessThan(abs(a.xy - .5), vec2(.485)));
  vec3 c = near ? a : b; float layer = near ? 0. : 1., r = near ? .0052 : .0017;
  vec2 e = abs(c.xy - .5); if (max(e.x, e.y) > .495 || c.z > 1.) return 1.;
  float s = 0., k = float(taps);
  for (int i = 0; i < taps; i++){
    float t = (float(i) + dither) / k, g = 2.399963 * float(i) + dither * 6.283;
    s += tap(vec3(clamp(c.xy + sqrt(t) * r * vec2(cos(g), sin(g)), .003, .997), c.z), layer);
  }
  return s / k;
}

vec3 lampAt(vec3 p, vec3 n, float wrap){ vec3 l = uLamp.xyz - p; float d = dot(l, l); return uLampC * uLamp.w * sat(dot(n, l) / sqrt(d + 1e-9) * (1. - wrap) + wrap) / (d / (uLampS * uLampS) + .55); }

// Sky behind everything. d is a unit direction.
vec3 stars(vec3 d, float amt){
  vec3 c = vec3(0.);
  vec3 a = abs(d); vec2 uv; float f;
  if (a.y > a.x && a.y > a.z){ uv = d.xz / a.y; f = d.y > 0. ? 0. : 1.; } else if (a.x > a.z){ uv = d.yz / a.x; f = d.x > 0. ? 2. : 3.; } else { uv = d.xy / a.z; f = d.z > 0. ? 4. : 5.; }
  for (int i = 0; i < 2; i++){
    float g = i == 0 ? 46. : 110.;
    vec2 q = uv * g, id = floor(q); vec2 h = hash2(id + f * 71. + float(i) * 13.);
    vec2 e = fract(q) - .15 - .7 * h; float m = hash(id.yx + 7. + f);
    float px = max(uPix * g * .8, .035), b = pow(m, i == 0 ? 9. : 5.) * (i == 0 ? 1.5 : .5);
    b *= .75 + .25 * sin(uTime * (1.5 + 3. * h.x) + m * 40.) * (1. - uSpace);
    c += b * exp(-dot(e, e) / (px * px)) * (.035 * .035) / (px * px) * 6. * mix(vec3(1., .72, .5), vec3(.6, .78, 1.), h.y);
  }
  return c * amt;
}
vec3 skyBase(vec3 d){
  float y = max(d.y, 0.), g = 1. - exp(-y * 3.2);
  vec3 c = mix(uHor, uZen, g);
  float s = max(dot(d, uSun), 0.), hz = exp(-y * 5.);
  c += uLit * (.55 * pow(s, 6.) * (.35 + .65 * hz) + .9 * pow(s, 60.));
  return c * mix(1., .012 * uStars, uSpace);
}
uniform float uDeep; // how much luminous gas there is about
vec3 gas(vec3 d){
  // drawn on a cylinder of directions, so there is no seam anywhere the camera looks
  vec2 q = vec2(d.x * .9 + d.z * .25, d.y * 1.25 + d.z * .35);
  float a = nz(q * .21 + .13, uPix).r, b = nz(q * .43 + a * .55 + .31, uPix).g, k = nz(q * .95 + b * .45, uPix * 2.).b, f = nz(q * 2.6 + k * .3, uPix * 3.).r;
  float ridge = 1. - abs(k * 2. - 1.), body = smoothstep(.50, .78, a * .5 + b * .62), dark = smoothstep(.40, .62, nz(q * .7 + vec2(.5, .2) + f * .06, uPix).a);
  vec3 c = uHor * body * (.12 + ridge * ridge * .9) * (.4 + f) + uLit * body * body * smoothstep(.72, .98, ridge) * .35 * f;
  return c * mix(.25, 1., dark) * uDeep + uZen * .016 * uStars;
}
vec3 sky(vec3 d){
  vec3 c = skyBase(d);
  float up = smoothstep(.02, .5, d.y);
  if (uSpace > 0.) c += uSpace * gas(d);
  c += stars(d, mix(up * .8, 1.15, uSpace) * uStars);
  return c;
}

// Pips: returns (dark mask, slope.xy) for a half tile, q in units of the half's width.
vec3 pipsOf(vec2 q, float n, float aa){
  float R = .118, best = 9.; vec2 dir = vec2(0.);
  for (int i = 0; i < 7; i++){
    vec2 c = i == 0 ? vec2(0.) : i == 1 ? vec2(-1., 1.) : i == 2 ? vec2(1., -1.) : i == 3 ? vec2(1.) : i == 4 ? vec2(-1.) : i == 5 ? vec2(-1., 0.) : vec2(1., 0.);
    bool on = i == 0 ? mod(n, 2.) > .5 : i < 3 ? n > 1.5 : i < 5 ? n > 3.5 : n > 5.5;
    if (!on) continue;
    vec2 e = q - c * .27; float l = length(e); if (l < best){ best = l; dir = e; }
  }
  return vec3(smoothstep(R + aa, R - aa, best), dir / R * step(best, R));
}
`;

// Ground and sky: one full-screen pass that writes its own depth.
export const WORLD_FS = COMMON + `
in vec2 vUv; out vec4 o;
uniform mat4 uVP;

float sq(float x, float duty, float fw){ // filtered square wave, 0..1
  fw = max(fw, 1e-5); float a = fract(x), lo = smoothstep(-fw, fw, a) - smoothstep(-fw, fw, a - duty) + smoothstep(-fw, fw, a - 1.);
  return mix(lo, duty, smoothstep(.35, 1., fw));
}
float line(float x, float w, float fw){ float d = abs(fract(x - .5) - .5); return mix(smoothstep(w + fw, max(w - fw, 0.), d), 2. * w, smoothstep(.12, .45, fw)); }
// A scatter of lamps, one per cell. Keeps its total light when the lamps get smaller than a pixel.
float lamps(vec2 p, float r, float fw, float keep){
  vec2 i = floor(p), h = hash2(i); float on = step(1. - keep, hash(i + 5.3)); vec2 e = p - i - .2 - .6 * h;
  float R = max(r, fw * .75); float v = on * exp(-dot(e, e) / (R * R)) * (r * r) / (R * R) * (.4 + 1.2 * hash(i + 9.1));
  return mix(v, keep * r * r * 3.14 * .95, smoothstep(.35, .9, fw));
}
float land(vec2 w, float fw){ // metres
  float k = 1. / 5.2e6; float n = nz(w * k + vec2(.31, .62), fw * k).r + .35 * (nz(w * k * 5. + .2, fw * k * 5.).g - .5);
  float home = exp(-dot(w - vec2(3e4, -5e4), w - vec2(3e4, -5e4)) / (1.5e5 * 1.5e5));
  return n - .5 + home * .4;
}

struct Surf { vec3 col; vec3 emi; vec3 nrm; float gloss; float wet; };

Surf surface(vec2 w, float fw, float R){
  Surf s; s.col = vec3(.05); s.emi = vec3(0.); s.nrm = vec3(0., 1., 0.); s.gloss = 0.; s.wet = 0.;
  float lr = log(max(R, 1e-3));

  // blanket
  const float ca = .9553, sa = .2955;
  vec2 q = vec2(ca * w.x - sa * w.y, sa * w.x + ca * w.y) + vec2(.12, -.08);
  vec4 fold = nz(q * .55 + .3, fw * .55);
  vec2 edge = abs(q) - vec2(1.02, .92) + (fold.r - .5) * .05; float cloth = smoothstep(fw + .002, -fw, max(edge.x, edge.y));

  if (cloth > 0.){
    float p = 1. / .00042, F = fw * p; vec2 t = q * p, ti = floor(t), tf = fract(t) - .5;
    const float CH = .021;
    float sx = sq(q.x / CH / 2., .5, fw / CH / 2.), sz = sq(q.y / CH / 2., .5, fw / CH / 2.);
    float over = mod(ti.x + ti.y, 2.), seen = 1. - smoothstep(.12, .5, F);
    float a = mix(.5 * (sx + sz), over > .5 ? sx : sz, seen);
    vec3 cream = vec3(.80, .74, .62), red = vec3(.52, .018, .03);
    s.col = mix(cream, red, a);
    // threads pass over and under each other
    vec2 along = over > .5 ? tf.yx : tf.xy; // along.x: across the thread on top... along.y: its length
    float round = 1. - 4. * tf.x * tf.x * (over > .5 ? 1. : .25) - 4. * tf.y * tf.y * (over > .5 ? .25 : 1.);
    s.col *= mix(1., (.45 + .7 * sat(round)) * (.86 + .28 * hash(ti)), seen);
    vec2 nn = over > .5 ? vec2(tf.x * 1.5, tf.y * .7) : vec2(tf.x * .7, tf.y * 1.5);
    float e = .012; vec2 g = vec2(nz(q * .55 + .3 + vec2(e, 0.), fw * .55).r, nz(q * .55 + .3 + vec2(0., e), fw * .55).r) - fold.r;
    vec2 cr = vec2(line(q.x / .5, .004, fw * 2.), line(q.y / .5, .004, fw * 2.)); // where it was folded in the hamper
    s.nrm = normalize(vec3(-g.x * 5. + nn.x * seen * .8, 1., -g.y * 5. + nn.y * seen * .8));
    s.col *= 1. - .12 * max(cr.x, cr.y);
    s.col *= .55 + .45 * smoothstep(0., -.03, max(edge.x, edge.y));
  }

  // lawn
  if (cloth < 1.){
    vec4 g1 = nz(w * .11, fw * .11), g2 = nz(w * 1.7, fw * 1.7), g3 = nz(w * 14., fw * 14.);
    float mow = sq(dot(w, vec2(.8, .6)) / 2.6, .5, fw / 2.6);
    vec3 c = mix(vec3(.018, .05, .012), vec3(.05, .105, .02), g1.r * .5 + g2.g * .5) * (.62 + .5 * mow) * (.45 + 1.1 * g3.b);
    c *= mix(1., .4 + .6 * smoothstep(0., .07, max(edge.x, edge.y)), step(R, 3.));
    s.nrm = mix(s.nrm, normalize(vec3((g2.r - .5) * .9, 1., (g2.g - .5) * .9)), 1. - cloth);
    // gravel walk
    float walk = smoothstep(1.3 + fw, 1.3 - fw, abs(length(w - vec2(4., 26.)) - 38.)) * step(R, 95.);
    c = mix(c, vec3(.20, .17, .13) * (.6 + .8 * g3.r), walk);
    // the lake
    vec2 lk = (w - vec2(-62., -92.)) / vec2(74., 38.); float ld = length(lk) + (g1.g - .5) * .5 * (1. - .0) - 1.;
    float lake = smoothstep(.015 + fw * .01, -.015 - fw * .01, ld) * step(R, 400.);
    c = mix(c, c * .5, smoothstep(.12, 0., ld) * (1. - lake) * step(R, 400.));

    // town: streets on a bent grid, blocks, a river
    float town = smoothstep(120., 190., R + (g1.g - .5) * 90.);
    if (town > 0.){
      vec2 b = vec2(.9492 * w.x - .3146 * w.y, .3146 * w.x + .9492 * w.y); // same turn as in world.js
      float T1 = b.x / 92., T2 = b.y / 61., f1 = fw / 92., f2 = fw / 61.;
      float st = max(line(T1, .05, f1), line(T2, .062, f2)), av = max(line(T1 / 5., .022, f1 / 5.), line(T2 / 5., .03, f2 / 5.));
      float dens = smoothstep(.60, .40, nz(w * 2.4e-5 + .17, 0.).g + smoothstep(3e3, 1.4e4, R) * .32 - .1);
      vec3 yard = mix(vec3(.018, .032, .016), vec3(.05, .045, .045), .5 + .5 * hash(floor(vec2(T1, T2) + .5)));
      vec3 tc = mix(yard, vec3(.035, .034, .04), max(st, av));
      float lamp1 = lamps(vec2(T1 * 4., T2 * 3.), .10, fw / 21., .8) * st * 3.;
      float lamp2 = lamps(b / 13., .16, fw / 13., .35) * (1. - st) * smoothstep(700., 1300., R);
      vec3 warm = vec3(1., .56, .2);
      vec3 te = warm * (st * .07 + av * .30 + lamp1 * 7.) + mix(warm, vec3(.8, .9, 1.), hash(floor(b / 13.)) * .7) * lamp2 * 4.5;
      // country past the last street
      vec2 fc = w / 420. + .5 * (nz(w * 3e-4, fw * 3e-4).rg - .5); vec2 fi = floor(fc); fc.x += .5 * mod(fi.y, 2.); fi = floor(fc); vec2 ff = abs(fract(fc) - .5);
      float hedge = smoothstep(.47, .49, max(ff.x, ff.y)) * (1. - smoothstep(.02, .3, fw / 420.));
      vec3 cc = mix(mix(vec3(.03, .055, .015), vec3(.10, .085, .03), hash(fi)), vec3(.012, .022, .01), max(hedge, smoothstep(.52, .6, nz(w * 1.1e-4, fw * 1.1e-4).b)));
      float vill = smoothstep(.60, .70, nz(w * 6e-5 + .4, 0.).r) ;
      vec3 ce = warm * (lamps(w / 45., .1, fw / 45., .5) * vill * 7. + lamps(w / 900., .012, fw / 900., .5) * 60.);
      ce += warm * 2. * line(nz(w * 2.2e-5 + .3, fw * 2.2e-5).g * 9., .012, .012 + fw * 2.2e-5 * 9.) * step(R, 9e4);
      tc = mix(cc, tc, dens); te = mix(ce, te, dens);
      float rv = abs(w.y + 620. + 240. * sin(w.x / 700.) + 1500. * (nz(vec2(w.x * 2e-5, .3), 0.).r - .5) + w.x * .12);
      float river = smoothstep(48. + fw, 48. - fw, rv) * step(R, 6e4) * (1. - smoothstep(.0, .6, fw / 96.) * .0);
      te *= 1. - river; te += warm * .8 * exp(-pow((rv - 58.) / 7., 2.)) * (1. - smoothstep(.1, .6, fw / 30.)) * dens;
      tc = mix(tc, vec3(.008, .012, .02), river);
      c = mix(c, tc, town); s.emi += te * town * uDark * (1. - cloth); s.wet = max(s.wet, river * town);
    }
    // continents
    if (R > 2.5e4){
      float L = land(w, fw), far = smoothstep(2.5e4, 9e4, R), sea = 1. - smoothstep(-.002, .006, L);
      vec4 v = nq(w / 1.1e6, fw / 1.1e6); vec4 v2 = nq(w / 1.7e5, fw / 1.7e5);
      vec3 lc = mix(vec3(.028, .05, .02), vec3(.13, .10, .055), smoothstep(.42, .62, v.r)); lc = mix(lc, vec3(.35, .36, .38), smoothstep(.62, .72, v.g * .7 + v2.r * .3)); lc *= .5 + v2.b;
      vec3 sc = mix(vec3(.004, .014, .03), vec3(.01, .05, .06), smoothstep(-.05, 0., L));
      c = mix(c, mix(lc, sc, sea), far);
      float pop = smoothstep(.5, .72, nz(w / 1.9e6 + .7, 0.).b * .8 + v2.g * .3 + .12 * smoothstep(.06, 0., L));
      float ce = lamps(w / 9e3, .10, fw / 9e3, .6) * 1.6 + lamps(w / 3.6e4, .07, fw / 3.6e4, .5) * 5. + lamps(w / 1.7e5, .05, fw / 1.7e5, .6) * 14.;
      s.emi = mix(s.emi, vec3(1., .6, .25) * ce * pop * (1. - sea) * 3. * uDark, far);
      s.wet = mix(s.wet, sea * .8, far);
    }
    s.col = mix(c, s.col, cloth); s.wet = max(s.wet * (1. - cloth), lake * (1. - cloth));
    s.col = mix(s.col, vec3(.006, .012, .016), lake * (1. - cloth));
  }
  return s;
}

// The dominoes, ray traced as plain boxes, for reflections.
vec4 mirror(vec3 p, vec3 d){
  float best = 1e9; vec3 col = vec3(0.);
  for (int i = 0; i < NB; i++){
    vec4 c = uBox[i * 3], x = uBox[i * 3 + 1], y = uBox[i * 3 + 2]; if (c.w <= 0.) continue;
    vec3 z = cross(x.xyz, y.xyz), r = p - c.xyz; float h = c.w * 2.;
    vec3 lo = vec3(dot(r, x.xyz), dot(r, y.xyz), dot(r, z)), ld = vec3(dot(d, x.xyz), dot(d, y.xyz), dot(d, z)), e = vec3(.075, .5, .25) * h;
    vec3 m = 1. / ld, n = m * lo, k = abs(m) * e, t1 = -n - k, t2 = -n + k; float tn = max(max(t1.x, t1.y), t1.z), tf = min(min(t2.x, t2.y), t2.z);
    if (tn > tf || tf < 0. || tn < 0. || tn > best) continue;
    best = tn; vec3 N = -sign(ld) * step(t1.yzx, t1.xyz) * step(t1.zxy, t1.xyz), wn = x.xyz * N.x + y.xyz * N.y + z * N.z;
    vec3 q = (lo + ld * tn) / h; float ivory = step(q.x, .0);
    col = mix(vec3(.02), vec3(.78, .72, .60), ivory) * (uLit * 2.1 * sat(dot(wn, uSun)) + uAmb * (.6 + .4 * wn.y));
    if (N.x < -.5){ float hi = step(0., q.y); vec3 pp = pipsOf(vec2(q.z, q.y - (hi - .5) * .5) * 2., hi > .5 ? y.w : x.w, .03); col = mix(col, mix(vec3(.01), mix(uHor, vec3(1.), .30) * 2.4 * uPip, uSpace), pp.x); }
  }
  return vec4(col, best < 1e8 ? exp(-best * .03) : 0.);
}
float contact(vec3 p){
  float a = 1.;
  for (int i = 0; i < NB; i++){
    vec4 c = uBox[i * 3]; if (c.w <= 0.) continue; vec3 x = uBox[i * 3 + 1].xyz, y = uBox[i * 3 + 2].xyz, r = p - c.xyz; float h = c.w * 2.;
    if (dot(r, r) > h * h * 2.) continue;
    vec3 l = abs(vec3(dot(r, x), dot(r, y), dot(r, cross(x, y)))) / h - vec3(.075, .5, .25); float d = length(max(l, 0.));
    a *= 1. - .62 * exp(-d * 7.) - .22 * exp(-d * 2.2);
  }
  return a;
}

void main(){
  vec2 s = (vUv * 2. - 1.) * uTan; vec3 d = normalize(uCam * vec3(s, -1.));
  // the Earth touches the origin from underneath. Written so that a flat Earth is just uKap = 0
  float a = uKap * .5, b = dot(uEye, d) * uKap + d.y, c = dot(uEye, uEye) * uKap * .5 + uEye.y, disc = b * b - 4. * a * c;
  float t = disc > 0. && b < 0. ? 2. * c / (-b + sqrt(disc)) : -1.;
  bool pane = uGlass > 0. && d.y < 0.; float tg = pane ? -uEye.y / d.y : -1.;
  vec3 col; float depth = 1e6;
  float dn = ign(gl_FragCoord.xy);

  if (t > 0. && t < 9e5){
    vec3 p = uEye + d * t, n = normalize(vec3(p.x * uKap, 1. + p.y * uKap, p.z * uKap));
    float hr = length(p.xz), arc = uKap > 1e-7 ? atan(hr * uKap, 1. + p.y * uKap) / uKap : hr;
    vec2 w = globe(p.xz / max(hr, 1e-9) * arc * uH, n, dn); float R = arc * uH;
    float fw = t * uPix / sqrt(max(-dot(d, n), .02)) * uH;
    Surf f = surface(w, fw, R);
    vec3 N = normalize(f.nrm + n - vec3(0., 1., 0.));
    float sh = shadow(p, n, dn, 6), ao = contact(p), nl = sat(dot(N, uSun));
        col = f.col * (uLit * 2.1 * nl * sh + uAmb * ao * (.75 + .25 * N.y) + lampAt(p, N, .0));
    col += f.emi;
    if (f.wet > 0.){
      vec2 wv = p.xz * uH; float amp = .03 / (1. + fw * 2.);
      vec3 rn = normalize(n + amp * vec3(nz(wv * .06 + uTime * .01, fw * .06).r - .5, 0., nz(wv * .07 - uTime * .012, fw * .07).g - .5) * 2.);
      vec3 r = reflect(d, rn); r.y = abs(r.y); float fr = .03 + .97 * pow(1. - sat(dot(-d, rn)), 5.);
      col = mix(col, skyBase(r) * mix(1., .25, uSpace), f.wet * min(fr * 1.2, 1.)); col += f.wet * uLit * 3. * pow(sat(dot(r, uSun)), 180.) * sh;
    }
    // day side and the thin blue edge, once it is a globe
    if (uAir < 1.){ float g = 1. - uAir; col = mix(col, uHor * .9, g * pow(1. - sat(dot(-d, n)), 3.) * .85 * smoothstep(-.2, .3, dot(n, uSun))); }
    depth = t;
  } else {
    col = sky(d);
    if (uKap > 1e-7 && uAir < 1.){ // air seen edge on
      vec3 cen = vec3(0., -1. / uKap, 0.), oc = cen - uEye; float tc = max(dot(oc, d), 0.), alt = (length(oc - d * tc) - 1. / uKap) * uKap;
      float lit = smoothstep(-.35, .5, dot(normalize(uEye + d * tc - cen), uSun));
      col += (1. - uAir) * (uHor * 1.3 + uLit * .3) * exp(-max(alt, 0.) * 55.) * (.12 + .88 * lit) * step(0., alt + .02);
    }
  }
  if (pane){ // after the ground runs out they stand on a sheet of black glass
    vec3 p = uEye + d * tg; float R = length(p.xz);
    vec2 g = p.xz; float fw = tg * uPix / sqrt(max(-d.y, .02));
    vec3 n = normalize(vec3((nz(g * .05, fw * .05).r - .5) * .012, 1., (nz(g * .05 + .4, fw * .05).g - .5) * .012));
    vec3 r = reflect(d, n); float fr = .055 + .945 * pow(1. - sat(-d.y), 5.);
    vec4 m = mirror(p, r); vec3 rc = mix(gas(r) + skyBase(r) + stars(r, uStars * smoothstep(.12, .5, r.y)), m.rgb, m.a);
    float sh = shadow(p, vec3(0., 1., 0.), dn, 8), ao = contact(p);
    vec3 under = col * mix(1., .55, uGlass) * mix(1., ao, .8);
    float k = min(fr * 2.2, 1.); under = under * (1. - k) + (uLit * .016 * sh * uGlass + uHor * .010 * uStars) * smoothstep(22., 1.5, R);
    col = mix(col, under + rc * k, uGlass * smoothstep(400., 40., R));
  }
  o = vec4(min(col, 60.), 1.);
  vec4 cp = uVP * vec4(uEye + d * min(depth, 8e4), 1.);
  gl_FragDepth = depth > 7.9e4 ? .9999999 : clamp(cp.z / cp.w * .5 + .5, 0., .9999999);
}`;

// Dominoes. One rounded box, instanced.
const DOM_IN = `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm;
layout(location=4) in vec4 iC; layout(location=5) in vec4 iX; layout(location=6) in vec4 iY; layout(location=7) in vec4 iT;`;
export const DOM_VS = DOM_IN + `
uniform mat4 uVP; out vec3 vL, vN, vP; flat out vec4 vT; out vec3 vLn; flat out mat3 vM; flat out float vLit;
void main(){
  float h = iC.w * 2.; mat3 M = mat3(iX.xyz, iY.xyz, cross(iX.xyz, iY.xyz));
  vL = aPos; vLn = aNrm; vM = M; vP = iC.xyz + M * (aPos * h); vN = M * aNrm; vT = vec4(iX.w, iY.w, iT.x, h); vLit = iT.y;
  gl_Position = uVP * vec4(vP, 1.);
}`;
export const DOM_SH = DOM_IN + `
uniform mat4 uVP;
void main(){ mat3 M = mat3(iX.xyz, iY.xyz, cross(iX.xyz, iY.xyz)); gl_Position = uVP * vec4(iC.xyz + M * (aPos * iC.w * 2.), 1.); }`;
export const DOM_FS = COMMON + `
in vec3 vL, vN, vP; flat in vec4 vT; in vec3 vLn; flat in mat3 vM; flat in float vLit; out vec4 o;
float ggx(float nh, float a){ float d = nh * nh * (a * a - 1.) + 1.; return a * a / (3.1416 * d * d); }
void main(){
  vec3 n = normalize(vLn), v = normalize(uEye - vP); float h = vT.w, fw = length(uEye - vP) * uPix / h;
  float x = vL.x, seam = smoothstep(-fw - .001, fw + .001, x - .008); // ivory in front, ebony behind
  vec2 f = vec2(vL.z, vL.y);  float face = smoothstep(-.6, -.95, n.x), back = smoothstep(.6, .95, n.x);
  vec2 gu = vL.yz * vec2(1., 1.) + vT.z * .37;
  vec4 g = nz(vec2(gu.x * .7, gu.y * 5.), fw * 5.), g2 = nz(gu * 9. + vL.x * 3., fw * 9.), g3 = nz(gu * 1.3, fw * 1.3);
  vec3 ivory = mix(vec3(.84, .77, .62), vec3(.93, .89, .79), g.r); ivory *= .90 + .16 * g3.g; ivory = mix(ivory, vec3(.66, .50, .30), smoothstep(.62, .8, g3.r) * .22);
  float wear = smoothstep(.022, .0, .25 - abs(vL.z)) + smoothstep(.022, 0., .5 - abs(vL.y - .0)); ivory = mix(ivory, vec3(.70, .56, .36), sat(wear) * .18);
  ivory *= 1. - .30 * smoothstep(.56, .70, g2.b) * smoothstep(.5, .7, g3.b); // scuffs
  vec3 ebony = mix(vec3(.011, .008, .008), vec3(.035, .022, .016), g.g * g.g * 1.6);
  vec3 alb = mix(ivory, ebony, seam); float rough = mix(.30 + .15 * g2.r, .24 + .16 * g.b, seam), metal = 0.; vec3 emi = vec3(0.), F0 = vec3(.045);
  alb *= 1. - .6 * smoothstep(.004 + fw, .0, abs(x - .008)) * (1. - face) * (1. - back);
  float cav = 1.;
  if (face > 0.){
    // groove, pin and pips
    float gr = abs(f.y), gw = .0075; float in1 = smoothstep(gw + fw, max(gw - fw, 0.), gr) * step(abs(f.x), .222);
    float pd = length(f), pin = smoothstep(.030 + fw, .030 - fw, pd);
    n.y += sign(f.y) * in1 * smoothstep(0., gw, gr) * .9 * face * (1. - pin); cav *= 1. - .55 * in1 * (1. - pin); alb *= 1. - .5 * in1 * (1. - pin);
    float hi = step(0., f.y); vec3 pp = pipsOf(vec2(f.x, f.y - (hi - .5) * .5) * 2., hi > .5 ? vT.y : vT.x, fw * 2.);
    vec2 dish = pp.yz; float rim = smoothstep(1., .55, length(dish));
    n.yz -= vec2(dish.y, dish.x) * -.55 * pp.x * face; cav *= 1. - pp.x * .45 * rim;
    alb = mix(alb, vec3(.012, .010, .012), pp.x * face); rough = mix(rough, .16, pp.x);
    emi += pp.x * face * uSpace * mix(uHor, vec3(1.), .30) * (1.3 + 3.0 * rim) * uPip;
    if (pin > 0.){ vec2 e = f / .030; float dome = sqrt(max(1. - dot(e, e), 0.)); n = mix(n, normalize(vec3(-.55 - dome, e.y, e.x)), pin); alb = mix(alb, vec3(.86, .58, .24), pin); metal = pin; rough = mix(rough, .26, pin); cav *= mix(1., .75 + .25 * dome, pin); }
  }
  n = normalize(n); vec3 N = normalize(vM * n);
  // the tall ones have weather on top
  float alt = vP.y * uH, cold = smoothstep(2600., 5200., alt + (g3.r - .5) * 2500.) * (1. - uSpace) * smoothstep(1500., 2500., uH * h);
  float frost = cold * smoothstep(.25, .6, N.y + g2.r * .5 + .15); alb = mix(alb, vec3(.86, .9, .95), frost * .85); rough = mix(rough, .7, frost);
  F0 = mix(F0, alb, metal); alb *= 1. - metal;
  float sh = shadow(vP, normalize(vN), ign(gl_FragCoord.xy), 8), nl = sat(dot(N, uSun)), nv = max(dot(N, v), .02);
  vec3 H = normalize(uSun + v); float nh = sat(dot(N, H)), lh = sat(dot(uSun, H)), k = (rough + 1.); k = k * k / 8.;
  vec3 F = F0 + (1. - F0) * pow(1. - lh, 5.); float sp = ggx(nh, rough * rough) / (4. * (nl * (1. - k) + k) * (nv * (1. - k) + k));
  // light that has been inside the ivory
  float wrap = sat((dot(N, uSun) + .45) / 1.45), sss = (1. - seam) * (1. - metal) * (1. - frost);
  vec3 col = uLit * 2.1 * sh * (alb * nl + F * min(sp, 40.) * nl) + uLit * alb * vec3(1., .62, .36) * (wrap * wrap - nl * nl * .5) * sss * .42 * (.35 + .65 * sh);
  float ao = .42 + .58 * smoothstep(0., .5, vP.y / h + .12 + max(N.y, 0.) * .5);
  vec3 r = reflect(-v, N), bounce = mix(uHor * .30, uAmb, .5 + .5 * N.y);
  float fr = pow(1. - nv, 5.); vec3 env = skyBase(vec3(r.x, abs(r.y), r.z)) * (r.y > 0. ? 1. : .25);
  col += alb * bounce * ao * cav * 1.05 + env * (F0 + (max(vec3(1. - rough), F0) - F0) * fr) * mix(.9, 1.5, metal) * ao * cav;
  col += alb * (lampAt(vP, N, .2) + vec3(1., .46, .16) * uGlow * exp(-vP.y * 2.6) * (.6 - .4 * N.y)) * cav;
  // rim, so that nothing is ever lost against the dark
  col += uHor * fr * .55 * ao * (1. - .5 * uSpace) * (1. - frost); col += emi; col *= vLit;
  o = vec4(min(col, 60.), 1.);
}`;
export const NULL_FS = `void main(){}`;

// Everything else that has a shape. Vertex colour + a material number.
const MESH_IN = `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec4 aCol;
layout(location=4) in vec4 iP; layout(location=5) in vec4 iQ; // place (m), scale | yaw, seed, stretch y, sway
uniform float uS, uTime, uBeat, uH, uKap; uniform vec4 uHop; uniform mat4 uVP;
vec3 put(out vec3 n){
  float c = cos(iQ.x), s = sin(iQ.x); mat3 R = mat3(c, 0., -s, 0., 1., 0., s, 0., c);
  vec3 l = aPos * vec3(1., iQ.z, 1.) * iP.w; n = R * normalize(aNrm / vec3(1., iQ.z, 1.)); l = R * l;
  if (iQ.w > 0.){ float k = l.y / iP.w; l.x += iQ.w * iP.w * k * k * (.6 * sin(uTime * 1.3 + iP.x * .9 + iP.z * .4) + .4 * sin(uTime * 2.9 + iP.x * 3.1)); }
  vec3 p = iP.xyz + l; vec3 q = p * uS;
  // small things jump when a big one lands
  float d = length(iP.xz * uS - uHop.xy); q.y += uHop.z * exp(-d * .9) * smoothstep(1.2, .1, iP.w * uS) * uHop.w;
  q.y -= dot(q.xz, q.xz) * uKap * .5; return q;
}`;
export const MESH_VS = MESH_IN + `
out vec3 vP, vN, vL; out vec4 vC; flat out vec4 vI;
void main(){ vec3 n; vP = put(n); vN = n; vC = aCol; vL = aPos * vec3(1., iQ.z, 1.) * iP.w; vI = vec4(iQ.y, iP.w, iP.xz); gl_Position = uVP * vec4(vP, 1.); }`;
export const MESH_SH = MESH_IN + `void main(){ vec3 n; gl_Position = uVP * vec4(put(n), 1.); }`;
export const MESH_FS = COMMON + `
in vec3 vP, vN, vL; in vec4 vC; flat in vec4 vI; out vec4 o; uniform float uFade;
void main(){
  if (uFade < 1. && ign(gl_FragCoord.xy + 17.) > uFade) discard;
  vec3 N = normalize(vN), v = normalize(uEye - vP); if (dot(N, v) < 0. && vC.a != 4.) N = -N; float m = vC.a; vec3 alb = vC.rgb, emi = vec3(0.); float gloss = 0., tr = 0.;
  float seed = vI.x, dist = length(uEye - vP), fw = dist * uPix * uH;
  alb *= .86 + .28 * nz(vL.xz / max(vI.y, 1e-9) * .35 + vL.y / max(vI.y, 1e-9) * .21 + seed, .02).r;
  if (m > .5 && m < 1.5 && abs(N.y) < .4){ // walls with windows, in metres
    float u = abs(N.x) > abs(N.z) ? vL.z : vL.x; bool block = vI.y > 1.5; vec2 cell = block ? vec2(3.4, 3.2) : vec2(2.5, 2.7);
    vec2 q = vec2(u, vL.y - .2) / cell, i = floor(q), f = fract(q) - vec2(.5, .52); vec2 e = abs(f) - vec2(.24, .27);
    float a = fw / 2.4, w = smoothstep(a, -a, max(e.x, e.y)); w = mix(w, .26, smoothstep(.3, 1., a));
    float bar = max(smoothstep(.022 + a, 0., abs(f.x)), smoothstep(.02 + a, 0., abs(f.y))) * (1. - smoothstep(.1, .4, a));
    float side = abs(N.x) > abs(N.z) ? sign(N.x) : 2. + sign(N.z), l = hash(i + seed * 91. + side * 7.3), on = step(.52, l), blind = hash(i.yx + seed * 31. + side);
    on = mix(on, .48, smoothstep(.5, 1.4, a));
    vec3 lc = mix(vec3(1., .47, .13), vec3(1., .78, .46), blind); if (l > .965) lc = vec3(.35, .6, 1.);
    alb = mix(alb, vec3(.012), w * (1. - bar)); gloss = w * .8;
    emi = lc * w * (1. - bar * .85) * on * (.55 + 1.5 * blind) * (.75 + .25 * smoothstep(.27, -.27, f.y)) * uDark;
  } else if (m > 1.5 && m < 2.5) emi = alb * 5. * mix(uDark, 1., step(vI.y, .9));   // lit
  else if (m > 2.5 && m < 3.5) gloss = 1.;                                            // glazed
  else if (m > 3.5 && m < 4.5) tr = 1.;                                               // leaves
  else if (m > 4.5) { gloss = 1.; tr = .6; }                                          // glass
  float sh = shadow(vP, N, ign(gl_FragCoord.xy), 4), nl = sat(dot(N, uSun));
  float ao = .45 + .55 * smoothstep(0., .5, vL.y / max(vI.y, 1e-9) + .25);
  vec3 col = alb * (uLit * 2.1 * (nl * sh + tr * .55 * sat(dot(-N, uSun) * .7 + .3) * (.4 + .6 * sh)) + mix(uHor * .28, uAmb, .5 + .5 * N.y) * ao);
  col += alb * lampAt(vP, N, .25);
  vec3 r = reflect(-v, N); float fr = pow(1. - sat(dot(N, v)), 5.);
  col += gloss * (skyBase(vec3(r.x, abs(r.y), r.z)) * (.045 + .7 * fr) + uLit * 5. * pow(sat(dot(r, uSun)), 220.) * sh);
  col += uHor * fr * .22 * ao; col += emi; o = vec4(min(col, 60.), 1.);
}`;

// Worlds: planets, moons and the Sun. A quad per ball, ray traced.
export const BALL_VS = `
layout(location=4) in vec4 iP; layout(location=5) in vec4 iQ; layout(location=6) in vec4 iR; // centre (rel), radius | kind, seed, ring, tilt | colour
uniform mat4 uVP; uniform mat3 uCam; uniform vec3 uEye; out vec3 vW; flat out vec4 vB, vK, vCol;
void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float d = length(iP.xyz - uEye);
  float R = iP.w * (iQ.z > 0. ? 2.9 : 1.3) * (d > iP.w * 1.1 ? d / sqrt(d * d - iP.w * iP.w) : 3.);
  vW = iP.xyz + (uCam[0] * q.x + uCam[1] * q.y) * R + uCam[2] * 0.; vB = iP; vK = iQ; vCol = iR; gl_Position = uVP * vec4(vW, 1.); }`;
export const BALL_FS = COMMON + `
in vec3 vW; flat in vec4 vB, vK, vCol; out vec4 o; uniform mat4 uVP;
void main(){
  vec3 d = normalize(vW - uEye), oc = uEye - vB.xyz; float R = vB.w, b = dot(oc, d), c = dot(oc, oc) - R * R, q = b * b - c; float t = q > 0. ? -b - sqrt(q) : -1.;
  float ring = -1.; vec3 rp; vec3 ax = normalize(vec3(sin(vK.w), cos(vK.w), .35));
  if (vK.z > 0.){ float tr = -dot(oc, ax) / dot(d, ax); rp = oc + d * tr; float rr = length(rp) / R; if (tr > 0. && rr > 1.25 && rr < 2.4 && (t < 0. || tr < t)) ring = rr; if (ring > 0.){ float g = nz(vec2(rr * .8, .5), .01).r * .6 + .4 * sin(rr * 60.) * .5 + .35; if (abs(rr - 1.98) < .05) g = 0.; if (g < .25 + .3 * ign(gl_FragCoord.xy)) ring = -1.; else t = tr; } }
  if (t < 0.) discard;
  vec3 p = uEye + d * t, n = normalize(p - vB.xyz), col;
  if (ring > 0.){ col = vCol.rgb * (.35 + .5 * nz(vec2(ring * 1.7, .2), .01).g) * (uLit * 1.6 + uAmb); float sb = dot(rp, uSun); if (sb < 0. && length(rp - uSun * sb) < R) col *= .08; }
  else {
    vec3 m = normalize(vec3(dot(n, normalize(cross(ax, vec3(.3, .1, 1.)))), dot(n, ax), dot(n, normalize(cross(ax, cross(ax, vec3(.3, .1, 1.)))))));
    float lon = atan(m.x, m.z) / 6.2832 + uTime * .004 + vK.y, lat = m.y; float fw = length(uEye - p) * uPix / R;
    vec4 a = nz(vec2(lon * 2., lat * .7 + vK.y), fw), e = nz(vec2(lon * 6., lat * 2.1), fw * 3.); vec3 alb = vCol.rgb; float kind = vK.x;
    if (kind < .5){ // stone
      alb *= .55 + .9 * a.r; alb *= 1. - .5 * smoothstep(.5, .62, a.g); n = normalize(n + .5 * vec3(e.r - .5, e.g - .5, e.b - .5));
    } else if (kind < 1.5){ // gas
      float y = lat * 5. + (a.g - .5) * .9 + (e.r - .5) * .25; float bd = nz(vec2(y * .13 + vK.y, .37), .02).r; alb = mix(vCol.rgb * .55, vCol.rgb * 1.25, smoothstep(.35, .65, bd)); alb = mix(alb, vec3(.9, .85, .75), smoothstep(.55, .7, nz(vec2(y * .31, .8), .02).g) * .5);
      vec2 sp = vec2(fract(lon) - .5, (lat + .35) * .45) * vec2(6., 9.); if (vK.z == 0.) alb = mix(alb, vec3(.6, .16, .07), smoothstep(.45, .25, length(sp)));
    } else { // the Sun
      float g = nz(vec2(lon * 9., lat * 3.) + uTime * .003, fw * 9.).b, s2 = a.r; float mu = sat(dot(n, -d));
      col = mix(vec3(1.9, .42, .05), vec3(3.6, 1.7, .55), pow(mu, .55)); if (kind > 2.5){ g = mix(g, a.g, .7); col = mix(vec3(.75, .05, .01), vec3(2.6, .55, .10), pow(mu, .7)); } col *= (.65 + .8 * g) * (1. - .85 * smoothstep(.66, .74, s2)) * 2.4; o = vec4(col, 1.);
      vec4 cp = uVP * vec4(p, 1.); gl_FragDepth = clamp(cp.z / cp.w * .5 + .5, 0., 1.); return;
    }
    float nl = dot(n, uSun), day = sat(nl * 1.2 + .06); col = alb * (uLit * 2.1 * day * day * (3. - 2. * day) + uAmb * .25);
    col += uHor * pow(1. - sat(dot(n, -d)), 3.) * (kind > .5 ? .5 : .12) * smoothstep(-.3, .4, nl);
  }
  o = vec4(col, 1.); vec4 cp = uVP * vec4(p, 1.); gl_FragDepth = clamp(cp.z / cp.w * .5 + .5, 0., 1.);
}`;

// Points of light: fairy lights, lamps, stars, galaxies. Sizes are in metres and never shrink below a pixel, they only get dimmer.
export const PT_VS = `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; layout(location=2) in vec4 aX; // place, size (m) | colour, power | seed, kind, angle, flat
uniform mat4 uVP; uniform float uS, uTime, uPx, uGain, uKap, uMin, uDark, uSpin, uMaxPx; uniform vec4 uHop; uniform vec3 uTint;
out vec4 vC; flat out vec4 vX; out float vD;
void main(){
  vec3 q = aP.xyz * uS;
  if (uSpin != 0.){ float r = length(aP.xz), a = uSpin; q.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz; }
  q.y -= dot(q.xz, q.xz) * uKap * .5; gl_Position = uVP * vec4(q, 1.); float w = max(gl_Position.w, 1e-4);
  float s = aP.w * uS * uPx / w, m = max(uMin, 1.6), z = clamp(s, m, uMaxPx); float dim = min(s * s / (z * z), 4.);
  float tw = aX.y == 1. ? .72 + .28 * sin(uTime * (5. + 9. * aX.x) + aX.x * 60.) * sin(uTime * 3.7 + aX.x * 20.) : aX.y == 2. ? step(.5, fract(uTime * .55 + aX.x)) : 1.;
  vC = vec4(aC.rgb * uTint, aC.w * uGain * tw * max(dim, uMin > 0. ? .16 : 0.)); vX = aX; vD = w; gl_PointSize = z; if (vC.a < .002) gl_Position = vec4(2., 2., 2., 1.);
}`;
export const PTQ_VS = `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; layout(location=2) in vec4 aX; // place, size (m) | colour, power | seed, kind, angle, flat
uniform mat4 uVP; uniform float uS, uTime, uPx, uGain, uKap, uMin, uDark, uSpin, uMaxPx; uniform vec4 uHop; uniform vec3 uTint;
out vec4 vC; flat out vec4 vX; out float vD; out vec2 vQ; uniform mat3 uCam;
void main(){
  vec3 q = aP.xyz * uS;
  if (uSpin != 0.){ float r = length(aP.xz), a = uSpin; q.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * q.xz; }
  q.y -= dot(q.xz, q.xz) * uKap * .5; gl_Position = uVP * vec4(q, 1.); float w = max(gl_Position.w, 1e-4);
  float s = aP.w * uS * uPx / w, m = max(uMin, 1.6), z = max(s, m); float dim = min(s * s / (z * z), 4.);
  float tw = aX.y == 1. ? .72 + .28 * sin(uTime * (5. + 9. * aX.x) + aX.x * 60.) * sin(uTime * 3.7 + aX.x * 20.) : aX.y == 2. ? step(.5, fract(uTime * .55 + aX.x)) : 1.;
  vC = vec4(aC.rgb * uTint, aC.w * uGain * tw * max(dim, uMin > 0. ? .16 : 0.)); vX = aX; vD = aX.y < 3. ? w - aP.w * uS * .8 : w; vQ = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; q += (uCam[0] * vQ.x + uCam[1] * vQ.y) * aP.w * uS * .5; gl_Position = vC.a < .002 ? vec4(2., 2., 2., 1.) : uVP * vec4(q, 1.);
}`;
export const PT_FS = `
in vec4 vC; flat in vec4 vX; in float vD; out vec4 o; uniform sampler2D uDepth; uniform vec2 uRes, uNF; uniform float uFogK; uniform sampler2D uNoise;
#ifdef QUAD
in vec2 vQ;
#endif
void main(){
  float z = texture(uDepth, gl_FragCoord.xy / uRes).r, l = 2. * uNF.x * uNF.y / (uNF.y + uNF.x - (z * 2. - 1.) * (uNF.y - uNF.x)); if (l < vD * .995 - .01) discard;
  
#ifdef QUAD
  vec2 p = vQ; float g;
#else
  vec2 p = gl_PointCoord * 2. - 1.; float g;
#endif
  if (vX.y == 3.){ // a galaxy
    float c = cos(vX.z), s = sin(vX.z); p = mat2(c, s, -s, c) * p; p.y /= mix(.22, 1., vX.w); float r = length(p), a = atan(p.y, p.x); float arm = .5 + .5 * cos(2. * a - 7. * log(r + .06) + vX.x * 6.);
    g = exp(-r * 9.) * 3.2 + exp(-r * 3.6) * (.25 + .95 * arm * smoothstep(.05, .3, r)) * smoothstep(1., .6, r);
  } else if (vX.y == 4.){ // a cloud between the stars
    float r = length(p); vec4 n = texture(uNoise, p * .16 + vX.x * 7.); vec4 m = texture(uNoise, p * .4 + n.rg * .3 + vX.x * 3.); g = smoothstep(1., 0., r + (n.r - .5) * 1.3) * smoothstep(.36, .8, m.g) ; g *= g * 1.4;
  } else if (vX.y == 5.){
    float r2 = dot(p, p); if (r2 > 1.) discard; float h = sqrt(1. - r2); vec3 a = vec3(p, h); float n = texture(uNoise, a.xy / (1.4 + h) * .9 + .3).a, m = texture(uNoise, a.xy / (1.4 + h) * 2.6).b;
    float limb = pow(1. - h, 2.6), q = smoothstep(.38, .62, n * .7 + m * .3); o = vec4(mix(vec3(.16, .26, .9), vec3(1., .42, .14), q) * (limb * 1.5 + .035) * vC.a * smoothstep(1., .985, r2), 0.); return;
  } else { float r = dot(p, p); g = (exp(-r * 6.) - .0025) * 1.; if (r > 1.) discard; }
  o = vec4(vC.rgb * vC.a * max(g, 0.) * exp(-vD * uFogK), 0.);
}`;

// Self-similar drift: motes, moths, then stars. The same few thousand points at every scale, recycled as they fall into the middle.
export const DRIFT_VS = `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform mat4 uVP; uniform float uU, uTime, uPx, uGain, uSpace, uSpan; uniform vec3 uLit, uHor; uniform vec3 uEye;
out vec4 vC; flat out vec4 vX; out float vD;
void main(){
  float k = mod(aP.w - uU * .405465, uSpan), r = exp(k - uSpan * .30); vec3 d = aP.xyz; d.y = mix(abs(d.y) * .5, d.y * .9, uSpace); vec3 q = d * r * 1.6;
  q += (1. - uSpace) * r * .05 * vec3(sin(uTime * .7 + aC.x * 40.), sin(uTime * .9 + aC.y * 40.), cos(uTime * .6 + aC.z * 40.));
  gl_Position = uVP * vec4(q, 1.); float w = max(gl_Position.w, 1e-3), e = smoothstep(0., .8, k) * smoothstep(uSpan, uSpan - 1.6, k);
  float s = (.006 + .012 * aC.w * aC.w) * r * uPx / w * mix(1., .8, uSpace), z = clamp(s, 1.7, 26.);
  vec3 c = mix(uLit * 1.2, mix(mix(vec3(1., .62, .36), vec3(.55, .75, 1.), aC.x), uLit, .3), uSpace);
  vC = vec4(c, uGain * e * min(s * s / (z * z) * 1.3, 1.) * mix(.35 + .65 * step(.5, aC.w), .3 + 4. * pow(aC.y, 8.), uSpace)); vX = vec4(aC.x, 0., 0., 0.); vD = w; gl_PointSize = z;
  if (w < .4) gl_Position = vec4(2., 2., 2., 1.);
}`;

// Dust kicked up where they land.
export const PUFF_VS = `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; uniform mat4 uVP; uniform mat3 uCam; out vec2 vQ; out vec4 vC; out float vD, vS;
void main(){ vec2 q = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; float a = aC.x * 6.28 + aC.y; vQ = q; vec2 r = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
  vec3 p = aP.xyz + (uCam[0] * r.x + uCam[1] * r.y) * aP.w; vC = aC; gl_Position = uVP * vec4(p, 1.); vD = gl_Position.w; vS = aP.w; }`;
export const PUFF_FS = `
in vec2 vQ; in vec4 vC; in float vD, vS; out vec4 o; uniform sampler2D uDepth, uNoise; uniform vec2 uRes, uNF; uniform vec3 uHor, uLit, uAmb; uniform float uSpace;
void main(){
  float z = texture(uDepth, gl_FragCoord.xy / uRes).r, l = 2. * uNF.x * uNF.y / (uNF.y + uNF.x - (z * 2. - 1.) * (uNF.y - uNF.x));
  float r = length(vQ), n = texture(uNoise, vQ * .22 + vC.x * 5.).r, a = smoothstep(1., .1, r + (n - .5) * 1.5) * clamp((l - vD) / (vS * .7) + .1, 0., 1.) * vC.w * smoothstep(.2, 1., vD);
  vec3 c = mix(uHor * .55 + uAmb * .4 + uLit * .5 * (.5 + n) * (.6 - .4 * vQ.y), uHor * .5 + uLit * .35, uSpace); o = vec4(c * a * mix(1., .6, uSpace), a * mix(.85, .1, uSpace));
}`;

// Shafts of light: marches the shadow map at low resolution.
export const SHAFT_FS = COMMON + `
in vec2 vUv; out vec4 o; uniform sampler2D uDepth; uniform vec2 uNF; uniform float uFrame;
void main(){
  float z = texture(uDepth, vUv).r, l = 2. * uNF.x * uNF.y / (uNF.y + uNF.x - (z * 2. - 1.) * (uNF.y - uNF.x));
  vec3 v = uCam * vec3((vUv * 2. - 1.) * uTan, -1.); float vl = length(v); vec3 d = v / vl; float t1 = min(l * vl, 34.), j = fract(ign(gl_FragCoord.xy) + uFrame * .618);
  float s = 0., wsum = 0.; const int N = 14;
  for (int i = 0; i < N; i++){ float a = (float(i) + j) / float(N), t = t1 * a * a, dt = t1 * 2. * a / float(N); vec3 p = uEye + d * t;
    float den = exp(-max(p.y, 0.) * .13); vec3 q = (uSh1 * vec4(p, 1.)).xyz; vec2 e = abs(q.xy - .5); float lit = max(e.x, e.y) > .495 ? 1. : tap(vec3(q.xy, min(q.z, 1.)), 1.);
    s += lit * den * dt * exp(-t * .035); }
  o = vec4(s, 0., 0., 1.);
}`;

// Air, clouds and shafts laid over the solid picture.
export const AIR_FS = COMMON + `
in vec2 vUv; out vec4 o; uniform sampler2D uDepth, uImg, uShaft; uniform vec2 uNF, uRes; uniform float uFog;
float lin(float z){ return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - (z * 2. - 1.) * (uNF.y - uNF.x)); }
void main(){
  float z = texture(uDepth, vUv).r, l = lin(z); vec3 v = uCam * vec3((vUv * 2. - 1.) * uTan, -1.); float vl = length(v); vec3 d = v / vl; float t = l * vl; bool gone = z > .99999;
  vec3 c = texture(uImg, vUv).rgb;
  // shafts, blurred along depth so they do not leak round edges
  float s = 0., w = 0.; vec2 px = 2.5 / uRes;
  for (int i = 0; i < 6; i++){ float a = float(i) * 1.047 + ign(gl_FragCoord.xy) * 6.28; vec2 q = vUv + px * vec2(cos(a), sin(a)) * (1. + float(i & 1)); float k = 1. / (.05 + abs(lin(texture(uDepth, q).r) - l) / max(l, .1)); s += texture(uShaft, q).r * k; w += k; }
  s /= w;
  float far = gone ? 1e5 : t, sc = .11; // thin with height
  float od = uFog * exp(-uEye.y * sc) * (abs(d.y) > 1e-4 ? (1. - exp(-min(far * d.y * sc, 60.))) / (d.y * sc) : far); od = gone ? min(od, 1.2) : od;
  float T = exp(-max(od, 0.)); vec3 fogc = skyBase(d); if (uSpace > 0.) fogc = mix(fogc, gas(d) + skyBase(d), uSpace);
  if (!gone || d.y < 0.) c = mix(c, fogc, (1. - T) * (gone ? 1. - uSpace : 1.));
  float ph = .35 + 1.9 * pow(sat(dot(d, uSun) * .5 + .5), 5.);
  c += uLit * s * uFog * 1.15 * ph * mix(1., .05, uSpace);
  // cloud, as three thin shells at 2 to 5 km
  if (uCloud > 0.){
    for (int i = 2; i >= 0; i--){
      float A = (1900. + 1300. * float(i)) / uH, Rk = uKap, a = Rk * .5, ey = uEye.y - A; float b = dot(uEye, d) * Rk + d.y, k0 = dot(uEye, uEye) * Rk * .5 + ey, D = b * b - 4. * a * k0; float tc = -1.;
      if (D > 0.){ float sq = sqrt(D); tc = ey > 0. ? (b < 0. ? 2. * k0 / (-b + sq) : -1.) : (b > 0. || Rk > 1e-9 ? -2. * k0 / (b + sq) : -1.); }
      if (tc <= 0.) continue; float edge = gone ? 1. : sat((t - tc) / (1.2 * A * .12 + .4) + .5); if (edge <= 0.) continue;
      vec3 p = uEye + d * tc; vec2 m = globe(p.xz * uH, normalize(vec3(p.x * Rk, 1. + p.y * Rk, p.z * Rk)), ign(gl_FragCoord.xy)); float fw = tc * uPix / sqrt(max(abs(d.y), .03)) * uH;
      vec2 wnd = vec2(uTime * 6., uTime * 2.) + float(i) * 900.;
      const mat2 T1 = mat2(.8, .6, -.6, .8), T2 = mat2(.28, .96, -.96, .28); vec4 wp = nz(T1 * m / 4.1e6, 0.); vec2 sw = m + (wp.rg - .5) * 1.6e6;
      float big = nq(sw / 6.3e6 + .13, fw / 6.3e6).r, md2 = nq(T2 * (sw + m) / 1.7e6 + .4, fw / 8.5e5).b, mid = nq(T1 * (m + wnd) / 1.9e5 + wp.r * .6, fw / 1.9e5).g, sm = nq(T2 * (m + wnd) / 2.3e4, fw / 2.3e4).r, ti = nq((m + wnd * 1.5) / 3.1e3, fw / 3.1e3).b; 
      float r0 = length(p.xz) * uH, cov = mix(.0, .045, smoothstep(2e5, 2e6, r0)) + .10 * smoothstep(4e3, 1.5e4, r0) * (1. - smoothstep(1e5, 6e5, r0));
      float hiW = smoothstep(3e4, 6e5, uH); float n = mix(md2 * .30 + mid * .32 + sm * .24 + ti * .14, big * .42 + md2 * .34 + mid * .16 + sm * .08, hiW), den = smoothstep(.505 - cov + float(i) * .018, .64 - cov, n); if (den <= .002) continue;
      vec2 lo = normalize(uSun.xz) * mix(1.1e4, 1.2e5, hiW); float sh2 = nq(T1 * (m + wnd + lo) / 1.9e5 + wp.r * .6, fw / 1.9e5).g * .6 + nq(T2 * (m + wnd + lo * .3) / 2.3e4, fw / 2.3e4).r * .4 - (mid * .6 + sm * .4); float rel = clamp(1. - sh2 * 4.5, .25, 1.7);
      den *= smoothstep(.02, .45, abs(ey)) * edge * exp(-tc / max(A, 9.) * mix(.10, .02, uSpace)) * uCloud; float top = ey > 0. ? 1. : 0.;
      vec3 lc = mix(uHor * .8 + uLit * .35, uLit * 1.1 + uHor * .35, top) * (.45 + .75 * smoothstep(.5, .8, n)) * mix(1., rel, top) + uAmb * .3; float dl = smoothstep(-.25, .25, uSun.y + dot(p.xz, uSun.xz) * uKap); lc *= mix(.12, 1., dl);
      c = mix(c, lc, den * .82);
    }
  }
  o = vec4(c, 1.);
}`;

export const DOWN_FS = `
in vec2 vUv; out vec4 o; uniform sampler2D uImg; uniform vec2 uTx; uniform float uKnee;
void main(){ vec3 a = texture(uImg, vUv).rgb * 4.; vec2 e = uTx; a += texture(uImg, vUv + e).rgb + texture(uImg, vUv - e).rgb + texture(uImg, vUv + vec2(e.x, -e.y)).rgb + texture(uImg, vUv + vec2(-e.x, e.y)).rgb; a /= 8.;
  if (uKnee > 0.){ float l = max(a.r, max(a.g, a.b)); a = min(a, 24.); a *= smoothstep(uKnee * .5, uKnee * 1.6, l); } o = vec4(a, 1.); }`;
export const UP_FS = `
in vec2 vUv; out vec4 o; uniform sampler2D uImg; uniform vec2 uTx; uniform float uAmt;
void main(){ vec2 e = uTx; vec3 a = (texture(uImg, vUv + vec2(e.x, 0.)).rgb + texture(uImg, vUv - vec2(e.x, 0.)).rgb + texture(uImg, vUv + vec2(0., e.y)).rgb + texture(uImg, vUv - vec2(0., e.y)).rgb) * 2.
  + texture(uImg, vUv + e).rgb + texture(uImg, vUv - e).rgb + texture(uImg, vUv + vec2(e.x, -e.y)).rgb + texture(uImg, vUv + vec2(-e.x, e.y)).rgb; o = vec4(a / 12. * uAmt, 1.); }`;

// Depth of field: wide for things you could pick up, none for things you could not.
export const DOF_FS = `
in vec2 vUv; out vec4 o; uniform sampler2D uImg, uDepth; uniform vec2 uRes, uNF; uniform float uFocus, uBlur, uMaxR, uFrame;
float lin(float z){ return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - (z * 2. - 1.) * (uNF.y - uNF.x)); }
float coc(float d){ return clamp(abs(1. - uFocus / d) * uBlur, 0., uMaxR); }
void main(){
  float d0 = lin(texture(uDepth, vUv).r), c0 = coc(d0); vec3 c = texture(uImg, vUv).rgb; vec3 s = min(c, 12.); float w = 1.;
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.283;
  for (int i = 1; i < 34; i++){ float r = sqrt(float(i) / 34.) * uMaxR, a = float(i) * 2.399963 + j; vec2 q = vUv + vec2(cos(a), sin(a)) * r / uRes; float d = lin(texture(uDepth, q).r), cc = coc(d); if (d > d0) cc = min(cc, c0 * 1.6); float k = smoothstep(r - 1.5, r + .5, cc); vec3 e = min(texture(uImg, q).rgb, 12.); k /= 1. + cc * cc * .02; s += e * k; w += k; }
  o = vec4(s / w, 1.);
}`;

export const OUT_FS = `
in vec2 vUv; out vec4 o; uniform sampler2D uImg, uBloom, uSoft, uDepth; uniform vec2 uRes, uShake, uNF; uniform float uTime, uExp, uBl, uVeil, uFocus, uBlur, uMaxR;
vec3 aces(vec3 x){ const mat3 A = mat3(.59719, .07600, .02840, .35458, .90834, .13383, .04823, .01566, .83777), B = mat3(1.60475, -.10208, -.00327, -.53108, 1.10813, -.07276, -.07367, -.00605, 1.07602); x = A * x; x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081); return clamp(B * x, 0., 1.); }
float lin(float z){ return 2. * uNF.x * uNF.y / (uNF.y + uNF.x - (z * 2. - 1.) * (uNF.y - uNF.x)); }
float soft = 0.;
vec3 samp(vec2 p){ return textureLod(uImg, p, 0.).rgb; }
void main(){
  vec2 uv = vUv + uShake, e = 1. / uRes; vec2 q = uv - .5; float r2 = dot(q, q);
  if (uMaxR > 0.){ for (int i = 0; i < 8; i++){ float a = float(i) * .785 + .39, z = lin(texture(uDepth, uv + e * (i < 4 ? .45 : 1.) * vec2(cos(a * 2.), sin(a * 2.))).r); soft += smoothstep(.6, 2.4, min(abs(1. - uFocus / z) * uBlur, uMaxR)) * .125; } }
  // a light edge filter for the pixels multisampling cannot see
  vec3 m = samp(uv), a = samp(uv + vec2(-e.x, -e.y) * .5), b = samp(uv + vec2(e.x, -e.y) * .5), c0 = samp(uv + vec2(-e.x, e.y) * .5), d = samp(uv + vec2(e.x, e.y) * .5);
  vec3 c = m * .6 + (a + b + c0 + d) * .1;
  vec2 ca = q * r2 * .0045; c.r = mix(c.r, samp(uv + ca).r, .8); c.b = mix(c.b, samp(uv - ca).b, .8);
  if (soft > 0.) c = mix(c, (texture(uSoft, uv + e * vec2(1.4, .5)).rgb + texture(uSoft, uv + e * vec2(-.5, 1.4)).rgb + texture(uSoft, uv + e * vec2(-1.4, -.5)).rgb + texture(uSoft, uv + e * vec2(.5, -1.4)).rgb) * .25, soft);
  c += texture(uBloom, uv).rgb * uBl; c *= uExp * (1. - r2 * .75);
  c = aces(c); c = pow(c, vec3(1. / 2.2)); float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.08);
  float g = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 91.7, vec2(12.9898, 78.233))) * 43758.5453) - .5; c += g * .028 * (1. - l * .6);
  o = vec4(mix(c, vec3(0.), uVeil), 1.);
}`;
