// A to F: cave, tomb, vase, mosaic, shadow play, window.
// ground: the part that never moves, painted once per visit. pic: the part that does. cast: who dances where.
const trio = w => w > 3.4 ? [{ x: 0 }, { x: -1.32 }, { x: 1.32 }] : [{ x: 0 }];

export default [
{ key: 'A', when: '38,000 BC', where: 'by the light of a burning branch', dance: ['stomp', 'crouch', 'lunge'], cast: () => [{ x: 0, fat: 1.06, tail: 0 }],
  ground: `
  const vec2 BULL[26] = vec2[26](vec2(.74,.30),vec2(.60,.47),vec2(.50,.53),vec2(.32,.56),vec2(.18,.58),vec2(-.1,.48),vec2(-.35,.47),vec2(-.56,.45),vec2(-.64,.36),vec2(-.62,.18),vec2(-.56,.02),vec2(-.6,-.16),vec2(-.53,-.17),vec2(-.48,.02),vec2(-.38,.16),vec2(-.15,.12),vec2(.1,.10),vec2(.26,.12),vec2(.28,-.04),vec2(.25,-.18),vec2(.32,-.19),vec2(.36,-.02),vec2(.42,.16),vec2(.52,.24),vec2(.66,.235),vec2(.74,.30));
  float hand(vec2 p){ float d = length(p * vec2(1, .88)) - .043; d = min(d, seg(p, vec2(-.028, .03), vec2(-.05, .108)) - .0115); d = min(d, seg(p, vec2(-.008, .04), vec2(-.014, .13)) - .012); d = min(d, seg(p, vec2(.013, .035), vec2(.022, .12)) - .0115); d = min(d, seg(p, vec2(.03, .02), vec2(.054, .09)) - .0105); d = min(d, seg(p, vec2(-.03, -.012), vec2(-.085, .03)) - .0125); return min(d, seg(p, vec2(0, -.03), vec2(.004, -.12)) - .028); }
  void bull(inout vec3 c, vec2 p, float grain){
    if (max(abs(p.x), abs(p.y - .25)) > .95) return; p += .012 * (vec2(vn(p * 14.), vn(p * 14. + 9.)) - .5);
    float d = 9.; bool in_ = false; for (int i = 0; i < 25; i++) { vec2 a = BULL[i], b = BULL[i + 1]; d = min(d, seg(p, a, b)); if ((a.y > p.y) != (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) in_ = !in_; }
    d = min(d, seg(p, vec2(-.42, .12), vec2(-.36, 0.))); d = min(d, seg(p, vec2(-.36, 0.), vec2(-.41, -.13))); d = min(d, seg(p, vec2(.2, .1), vec2(.15, -.04))); d = min(d, seg(p, vec2(.15, -.04), vec2(.2, -.15)));
    d = min(d, seg(p, vec2(.52, .53), vec2(.6, .66))); d = min(d, seg(p, vec2(.6, .66), vec2(.72, .66))); d = min(d, seg(p, vec2(.72, .66), vec2(.79, .74))); d = min(d, seg(p, vec2(.48, .54), vec2(.51, .69))); d = min(d, seg(p, vec2(.51, .69), vec2(.61, .73)));
    d = min(d, seg(p, vec2(-.64, .36), vec2(-.74, .2))); d = min(d, seg(p, vec2(-.74, .2), vec2(-.72, .04)));
    float fill = in_ ? smoothstep(.05, .4, p.y + .3 * (vn(p * 5.) - .5)) : 0.; c *= mix(vec3(1), vec3(.72, .4, .2), fill * (.35 + .55 * grain));
    float w = .011 + .014 * vn(p * 6. + 4.); c *= mix(vec3(1), vec3(.2, .15, .13), smoothstep(w, w * .3, d) * (.35 + .65 * grain));
    c *= mix(vec3(1), vec3(.16), smoothstep(.014, .008, length(p - vec2(.6, .39))));
  }
  vec4 pic(vec2 p, vec2 f){
    float r = fbm(p * 1.3 + 3.) + .35 * fbm(p * 5.) + .14 * fbm(p * 21.), grain = smoothstep(.42, .62, .55 * vn(p * 190.) + .45 * vn(p * 60.) + .1 * r);
    vec3 c = mix(hex(0x80603c), hex(0xdcbd8c), smoothstep(.4, 1.1, r)); c = mix(c, hex(0xc9bfae), .55 * smoothstep(.5, .72, fbm(p * .8 + 9.)));
    float k = abs(fbm(p * 1.7 + vec2(fb3(p * 3.), 2.)) - .47); c *= mix(.55, 1., smoothstep(0., .008, k)); r += .22 * smoothstep(.0, .02, k);
    float W = hi().x, thin = step(W, 1.2); if (thin < .5) { bull(c, (p - vec2(-W * .62, 1.05)) / 1.12, grain); bull(c, (p - vec2(W * .64, .62)) * vec2(-1, 1) / .98, grain); } bull(c, (p - vec2(W * .2 * (1. - thin), 1.95 + .12 * thin)) / (.55 + .2 * thin), grain);
    for (int i = 0; i < 9; i++) { if (thin > .5 && i % 3 == 1) continue; vec2 s = h2(vec2(i, 40)), at = vec2(mix(-1., 1., (float(i) + .3 * s.x) / 8.) * W * .93, i % 3 == 0 ? .28 + .3 * s.y : 1.66 + .42 * s.y); if (abs(at.x) < .62) at.y = thin > .5 ? (i % 2 == 0 ? -.34 : 2.52) : 2.08; float d = hand((p - at) * rot((s.x - .5) * 1.1) * (i % 2 == 0 ? vec2(1) : vec2(-1, 1)) / 1.15);
      float spray = exp(-max(d, 0.) * 15.) * smoothstep(-.004, .006, d + .008 * (vn(p * 80.) - .5)); c *= mix(vec3(1), i % 4 == 1 ? vec3(.2, .16, .15) : vec3(.55, .17, .07), clamp(spray * (.3 + .9 * grain), 0., 1.) * step(d, .4)); }
    for (int i = 0; i < 7; i++) { float d = length(p - vec2(.78 + .085 * float(i), 1.62 + .012 * sin(float(i) * 2.))) - .02; c *= mix(vec3(1), vec3(.5, .15, .07), smoothstep(.006, -.006, d + .01 * (vn(p * 70.) - .5)) * (.5 + .5 * grain)); }
    return vec4(c, r * .5);
  }`,
  main: `
  bool k9(Body b){ return b.part > 10; }
  vec3 pic(vec2 p, vec2 f){
    vec4 g = ground(f); vec3 c = g.rgb; vec2 q = p + .010 * (vec2(vn(p * 26.), vn(p * 26. + 30.)) - .5); Body b = body(q);
    float grain = smoothstep(.36, .62, .55 * vn(p * 190.) + .45 * vn(p * 60.) + .2 * (g.a - .4)), a = age(q);
    c *= mix(vec3(1), vec3(.66, .36, .2), exp(-a * 1.1) * .62 * (.3 + .7 * grain) * smoothstep(0., .01, b.d));
    float den = smoothstep(.012, -.012, b.d + .016 * (vn(p * 44.) - .5)); vec3 red = mix(hex(0x8c2c10), hex(0x5a1608), smoothstep(.0, 1., vn(p * 7.)));
    if (kind(b.part) == 1 || (b.part == 0 && b.u > .94)) red = hex(0x2a1a14);
    c = mix(c, c * red * 1.25 + red * .12, den * (.72 + .28 * grain));
    float w = .014 * vn(p * 9.) + .004; c *= mix(vec3(1), vec3(.14, .1, .09), smoothstep(w, w * .2, abs(b.d + .004)) * (.45 + .55 * grain)); if (b.d < -.01 && k9(b)) c *= mix(1., .35, smoothstep(.009, .002, abs(b.e)) * .5);
    vec2 to = uMouse - p; float flick = .9 + .1 * vn(vec2(uT * 4., 1.)) + .05 * vn(vec2(uT * 9., 5.)), far = exp(-.42 * dot(to, to));
    vec2 slope = vec2(dFdx(g.a), dFdy(g.a)) * uView.z; c *= clamp(1. - .16 * dot(slope, normalize(to + 1e-4)), .55, 1.6);
    c *= vec3(1.32, .97, .62) * (far * 1.28 * flick + .13) + vec3(.02, .025, .05); return pow(c, vec3(.92));
  }` },

{ key: 'B', when: '1400 BC', where: 'Thebes', dance: ['frame', 'point', 'wave'], cast: w => trio(w).map(d => ({ ...d, profile: 1, skirt: .52, tail: 0, fat: .96 })),
  ground: `
  float glyph(vec2 q, float n){ int k = int(n * 8.);
    if (k == 0) return abs(q.y - .25 * (abs(fract(q.x * 2.5) * 2. - 1.) - .5)) - .09; if (k == 1) return min(abs(length(q) - .34) - .06, length(q) - .1); if (k == 2) return max(length(q + vec2(0, .2)) - .42, -q.y - .2);
    if (k == 3) return max(length(q * vec2(2.6, .9) - vec2(.35, 0)) - .5, -abs(q.x - .02) + .03); if (k == 4) return min(max(length(q - vec2(0, .28)) - .5, length(q + vec2(0, .28)) - .5), 9.) * (length(q) < .16 ? -1. : 1.);
    if (k == 5) return min(box(q + vec2(0, .3), vec2(.4, .07)), box(q - vec2(-.2, .05), vec2(.07, .35))); if (k == 6) return min(length(q - vec2(.12, .16)) - .17, min(max(length(q * vec2(.8, 1.5) + vec2(.05, .1)) - .32, -9.), seg(q, vec2(0, -.2), vec2(.02, -.44)) - .04)); return min(box(q, vec2(.07, .42)), abs(length(q - vec2(0, .3)) - .16) - .05); }
  vec4 pic(vec2 p, vec2 f){
    float n = fbm(p * 2.2), m = fb3(p * 24.); vec3 wall = hex(0xecdcb4) * (.84 + .16 * n + .08 * m), c = wall, blue = hex(0x2f6f8f), red = hex(0xa8432a), green = hex(0x4c8a5c), gold = hex(0xe0a83a), dark = hex(0x241a14);
    float t = hi().y - p.y; vec2 L = lo(), H = hi(); float e = px();
    if (t < .42) { float s = .012;
      if (t < .05) c = blue; else if (t < .125) { float x = p.x / .115, i = floor(x); x = fract(x); vec3 k = mod(i, 4.) < 1. ? blue : mod(i, 4.) < 2. ? red : mod(i, 4.) < 3. ? green : gold; c = x < .1 || x > .9 ? dark : x < .2 || x > .8 ? wall : k; }
      else if (t < .145) c = red; else if (t < .37) { vec2 q = vec2((fract(p.x / .115) - .5) * .115, t - .37); float y = -q.y; float w = y < .06 ? .042 - .02 * smoothstep(.02, .06, y) : y < .15 ? .02 + .026 * sin((y - .06) / .09 * PI) : .014 + .5 * (y - .15); if (abs(q.x) < w) { c = y < .06 ? (fract(y * 60.) < .5 ? green : gold) : y < .15 ? mix(blue, red, step(.012, abs(length(vec2(q.x, y - .105)) - .012))) : fract(q.x * 90.) < .5 ? green : blue; } c = mix(c, dark, ink(abs(abs(q.x) - w) - .0022)); }
      else if (t < .385) c = dark; }
    float w = smoothstep(-.004, .004, .0); // columns of writing between dancers
    if (H.x > 1.7) for (int k = 0; k < 4; k++) { float cx = (k < 2 ? -1. : 1.) * (k % 2 == 0 ? .66 : min(2.12, H.x - .22)); vec2 q = p - vec2(cx, 0); if (p.y > .55 && t > .46) { c = mix(c, dark, line(abs(q.x) - .085, .006)); if (abs(q.x) < .08) { float y = p.y / .15, id = h1(vec2(k * 7, floor(y))); vec2 g = vec2(q.x / .15, fract(y) - .5); float d = glyph(g, id) * .15; vec3 col = id * 97. - floor(id * 97.) < .4 ? blue : fract(id * 53.) < .5 ? red : dark; c = mix(c, col, ink(d) * .9); } } }
    if (p.y < 0.) { float y = -p.y; c = y < .018 ? dark : y < .075 ? gold : y < .09 ? dark : y < .15 ? red : y < .165 ? dark : hex(0x5b4a38) * (.8 + .4 * n); }
    c *= .86 + .22 * m; float k = abs(fbm(p * 1.4 + 5.) - .5); c = mix(c, hex(0xc9b58a), .75 * smoothstep(.62, .66, fbm(p * 1.9 + 31.))); c *= mix(.62, 1., smoothstep(0., .005, k)); return vec4(c, 1);
  }`,
  main: `
  vec3 pic(vec2 p, vec2 f){
    vec4 g = ground(f); vec3 c = g.rgb, wall = c; Body b = body(p); int k = kind(b.part); float wear = .86 + .22 * fb3(p * 24.), chip = smoothstep(.62, .66, fbm(p * 1.9 + 31.));
    bool man = b.who % 2 == 0; vec3 skin = man ? hex(0x9a4522) : hex(0xd79c4c), dark = hex(0x1f1713), col = skin;
    if (k == 8) { float r = fract(b.v * 11. + .3 * sin(b.u * 4.)); col = mix(hex(0xf6efdc), hex(0xb9a57c), line(r - .5, .16) * .0 + smoothstep(.12, .0, abs(r - .5)) * .8); if (b.u < .16) col = b.u < .05 || b.u > .13 ? hex(0x2f6f8f) : hex(0xe0a83a); if (abs(b.v) < .13) col = fract(b.u * 14.) < .5 ? hex(0xa8432a) : hex(0x2f6f8f); }
    if (k == 1 || (b.part == 0 && b.u > .74)) { col = dark; if (abs(b.part == 0 ? b.u - .8 : 9.) < .06) col = hex(0xe0a83a); }
    if ((k == 3 || k == 2) && length(p - neck()) < .19) { float r = fract(length(p - neck()) * 21.); col = r < .28 ? hex(0x3a8a8a) : r < .56 ? hex(0xe0a83a) : r < .84 ? hex(0xa8432a) : hex(0xf2e6c8); }
    if ((b.part == 12 || b.part == 17) && b.u > .72 && b.u < .93 || (b.part == 22 || b.part == 25) && b.u > .84 && b.u < .96) col = fract(b.u * 14.) < .5 ? hex(0x2f6f8f) : hex(0xe0a83a);
    c = mix(c, mix(col * wear, wall, chip * .8), ink(b.d)); c = mix(c, dark, max(line(b.d, .009), b.d < -.004 ? line(b.e, .007) : 0.) * (1. - chip * .6)); return c;
  }`,
  shapes(d, s) { for (const j of s.joints) { const [x, y] = j.head, k = j.side, r = j.size, w = [.97, .93, .82], b = [.1, .07, .06]; d.oval(x + k * .052 * r, y + .012, .027 * r, .0125 * r, 0, w); d.ring(x + k * .052 * r, y + .012, .028 * r, .0135 * r, 0, b, .0028); d.oval(x + k * .056 * r, y + .012, .011 * r, .012 * r, 0, b); d.line(x + k * .03 * r, y + .012, x - k * .004 * r, y + .006, .006 * r, b); d.line(x + k * .085 * r, y + .038 * r, x + k * .015 * r, y + .036 * r, .0075 * r, b); } } },

{ key: 'C', when: '540 BC', where: 'Athens', dance: ['reach', 'attitude', 'lunge'], cast: w => [{ x: 0, skirt: .5, fat: .92 }],
  ground: `
  const int KEY[8] = int[8](255, 128, 190, 162, 186, 130, 254, 0);
  float meander(vec2 q){ ivec2 i = ivec2(floor(fract(q) * 8.)); return float((KEY[i.y] >> (7 - i.x)) & 1); }
  vec4 pic(vec2 p, vec2 f){
    float n = fbm(p * 3.), t = hi().y - p.y, black = 0.; vec3 clay = hex(0xc96a2e) * (.86 + .2 * n + .1 * fb3(p * 40.));
    if (t < .3) { vec2 q = vec2((fract(p.x / .085) - .5) * .085, t - .11); black = t < .085 || t > .285 ? 1. : 0.; if (t > .09 && t < .275) { float d = length(vec2(q.x, max(0., -(.1 - q.y) + .0) * 1.)) - .03; d = max(abs(q.x) - .03 * sqrt(max(0., 1. - pow(max(0., (q.y - .08) / .075), 2.))), q.y - .155); black = ink(d) - ink(d + .009) + ink(d + .016); } if (abs(t - .082) < .0045 || abs(t - .278) < .003) black = 0.; }
    float y = -p.y; if (y > 0.) { black = 1.; if (y > .035 && y < .155) { vec2 q = vec2(p.x / .12, (.155 - y) / .12); black = 1. - meander(vec2(q.x, 1. - q.y)); } if (abs(y - .02) < .004 || abs(y - .17) < .004) black = 0.; if (y > .2) { float x = abs(fract(p.x / .16) - .5) * .16; black = 1. - ink(x - .045 * (.5 - (y - .2)) ); } }
    float W = hi().x; for (int s = -1; s < 2; s += 2) { vec2 q = (p - vec2(float(s) * min(W - .28, 1.75), 1.05)); q.x *= float(s); float d = 9.; float stem = abs(q.x - .05 * sin(q.y * 5.)) - .006; if (abs(q.y) < .85) d = stem; for (int i = 0; i < 9; i++) { float yy = -.78 + float(i) * .19, sg = i % 2 == 0 ? 1. : -1.; vec2 a = q - vec2(.05 * sin(yy * 5.), yy); a = rot(sg * .9) * vec2(a.x, a.y); d = min(d, max(length(a - vec2(sg * .06, .045)) - .075, length(a - vec2(-sg * .01, .085)) - .085)); d = min(d, length(q - vec2(-sg * .1 + .05 * sin(yy * 5.), yy + .05)) - .017); } black = max(black, ink(d)); }
    vec3 c = mix(clay, hex(0x15100e) * (.9 + .5 * fb3(p * 9.)), clamp(black, 0., 1.)); return vec4(c, black);
  }`,
  main: `
  vec3 pic(vec2 p, vec2 f){
    vec4 g = ground(f); vec3 c = g.rgb, clay = hex(0xcf6f30) * (.9 + .15 * fb3(p * 30.)); float gloss = g.a; Body b = body(p); int k = kind(b.part);
    float on = ink(b.d); vec3 col = hex(0x14100f); if (k == 8) { float fold = smoothstep(.10, .03, abs(fract(b.v * 6. + b.u * .4) - .5)); col = mix(mix(hex(0x5e1a1c), hex(0x14100f), step(.0, sin(b.v * 19.))), clay, fold * .85); if (b.u > .5 && b.u < .56 || b.u < .12) col = fract(b.v * 14.) < .5 ? hex(0xefe0c0) : hex(0x14100f); }
    if (k == 3) { vec2 q = p - chest(); vec2 ax = normalize(neck() - uJ[0].xy); q = vec2(q.x * ax.y - q.y * ax.x, dot(q, ax)); if (abs(q.y - .10 + .35 * abs(q.x)) < .004 || abs(q.x) < .003 && q.y < .09 || abs(abs(q.y + .03) - .035) < .003 && abs(q.x) < .06) col = clay; } if (k == 1 && b.part == 2) { col = mix(col, clay, smoothstep(.22, .12, abs(fract(length(p - head()) * 46.) - .5))); } if (k == 1 && b.part > 2) col = mix(hex(0x5e1a1c), clay, smoothstep(.3, .2, abs(fract(b.v * 2.5) - .5)));
    if (k == 6 && b.part != 21 && b.part != 24) { if (abs(b.v - .25) < .05 && b.u > .12 && b.u < .55) col = clay; if (length(vec2(b.u * .4, b.v * .05)) < .02) col = clay; } if ((b.part == 22 || b.part == 25) && b.u > .88) col = hex(0x5e1a1c);
    c = mix(c, col, on); gloss = mix(gloss, 1., on); c = mix(c, clay, b.d < -.003 ? line(b.e - .001, .0055) : 0.);
    float W = hi().x, x = p.x / W; c *= mix(1.06, .34, pow(abs(x), 2.6)); float sheen = exp(-pow((x + .46 - .1 * (uMouse.x / W)) * 7., 2.)) + .5 * exp(-pow((x - .62) * 13., 2.)); c += gloss * sheen * vec3(.30, .27, .24) * (.75 + .25 * vn(p * vec2(2., 5.))) + (1. - gloss) * sheen * .05; return c;
  }`,
  shapes(d, s) { for (const j of s.joints) { const [x, y] = j.head, k = j.side, c = [.84, .46, .2]; d.ring(x + k * .045, y + .015, .017, .014, 0, c, .0025); d.oval(x + k * .045, y + .015, .0045, .0045, 0, c); d.line(x + k * .07, y + .042, x + k * .02, y + .045, .0045, c); d.line(x + k * .085, y - .03, x + k * .055, y - .032, .004, c); d.line(x + k * .02, y - .01, x + k * .012, y + .01, .004, c); } } },

{ key: 'D', when: 'AD 540', where: 'Ravenna', dance: ['spread', 'balance', 'reach'], cast: () => [{ x: 0, skirt: .92, fat: 1.04, tail: 0 }], margin: .5,
  scene: `
  vec3 look(vec2 p, out float gold, out float ang){
    Body b = body(p); int k = kind(b.part); gold = 0.; ang = 0.; vec2 e = vec2(.012, 0), n = vec2(body(p + e.xy).soft - body(p - e.xy).soft, body(p + e.yx).soft - body(p - e.yx).soft); float r = .5;
    vec2 H = head(), T = hi(), L = lo(); float t = T.y - p.y, s = min(T.x - abs(p.x), t);
    if (b.d < 0.) { ang = atan(b.dir.y, b.dir.x); vec3 sk = mix(hex(0xe9b48c), hex(0xb06a4c), smoothstep(.2, .95, b.v)); if (b.v < -.55) sk = hex(0xf7dcc0);
      if (k == 8 || k == 3) { float f = k == 8 ? b.v * 7. : b.v * 3.5; vec3 robe = mix(hex(0x5a1c66), hex(0x8e3a8c), smoothstep(-.3, .6, sin(f * 2.4))); if (sin(f * 2.4) > .82) robe = hex(0xd48cc4); if (k == 8 && b.u > .82 || abs(b.v) < .12) robe = hex(0xe8b93c), gold = .8; return robe; }
      if (k == 1 || (b.part == 0 && b.u > .94)) return mix(hex(0x3c1c10), hex(0x7a3c1c), r); if (b.part == 0) { vec2 q = face(p); if (length(vec2(abs(q.x) - .032, q.y - .012)) < .013) return hex(0x1a1210); if (abs(q.y + .045) < .008 && abs(q.x) < .024) return hex(0xa8362a); }
      if (b.e < .012) return k == 4 || k == 5 ? hex(0x8c4a30) : hex(0x6a3424); if (k == 7) return hex(0xb02c22); if ((b.part == 12 || b.part == 17) && b.u > .75) { gold = 1.; return hex(0xf0c040); } return sk; }
    if (b.d < .02) { ang = atan(n.y, n.x); return hex(0x2a1814); }
    float h = length(p - H); if (h < .235) { vec2 q = p - H; ang = atan(q.y, q.x); if (h > .205) return hex(0xb32a20); if (h > .19) return hex(0xf4ead4); gold = 1.; return hex(0xffd45a); }
    if (s < .2 && p.y > 0.) { ang = 0.; if (s < .03) return hex(0x8c1c18); if (s < .055) return hex(0xf4ead4); if (s > .175) return hex(0xf4ead4); float w = (T.x - abs(p.x) < t ? p.y : p.x), a = sin(w * 26.) * .045, y = s - .115; if (abs(y - a) < .016) return hex(0xe8b93c); if (abs(y + a) < .016) return hex(0xc43a2c); if (length(vec2(fract(w * 26. / PI) - .5, y * 8.)) < .22) return hex(0xf4ead4); return hex(0x174c8c); }
    if (p.y < .02) { float y = p.y - .02 * sin(p.x * 9.); if (y > -.012) return hex(0x20401c); vec2 c = floor(vec2(p.x / .24, p.y / .16)), q = (fract(vec2(p.x / .24, p.y / .16)) - .5) * vec2(.24, .16); if (length(q - (h2(c) - .5) * .06) < .034) return h1(c) < .5 ? hex(0xe04838) : hex(0xf4ead4); return mix(hex(0x2c6a34), hex(0x5c9c44), r); }
    if (b.d < .16) ang = atan(n.y, n.x); else { vec2 c = vec2((floor(p.x / .5) + .5) * .5, (floor(p.y / .25)) * .25), q = p - c; if (mod(floor(p.y / .25), 2.) > .5) { c.x = floor(p.x / .5 + .5) * .5; q = p - c; } ang = atan(q.y, q.x); }
    gold = 1.; return mix(hex(0xe0a02c), hex(0xffd060), r);
  }
  void scene(vec2 p, out vec4 a, out vec4 b){ float g, r; a.rgb = look(p, g, r); a.a = g; b = vec4(r); }`,
  main: `
  vec3 pic(vec2 p, vec2 f){
    const float S = .0265; Body b = body(p); float edge, gl; vec2 id, c; vec3 col; float row = floor(b.d / S), rim = min(hi().x - abs(p.x), hi().y - p.y);
    if (b.d > 0. && row < 3. && p.y > .02 && rim > .2) { // three rows that follow her outline
      vec2 h = vec2(.008, 0), n = normalize(vec2(body(p + h.xy).d - body(p - h.xy).d, body(p + h.yx).d - body(p - h.yx).d) + 1e-5); float a = floor(atan(n.y, n.x) * 2.5 + .5) / 2.5; vec2 t = vec2(-sin(a), cos(a)); float along = dot(p, t) / S + row * .5, u = fract(along), v = fract(b.d / S); id = vec2(floor(along) + row * 71., a * 50. + 300.); edge = min(min(u, 1. - u), min(v, 1. - v)); c = p - t * (u - .5) * S - n * (v - .5) * S; }
    else if (b.d > 0. && p.y > .02 && rim > .2 && length(p - head()) > .235) { // the gold is laid in fans
      vec2 k = vec2(floor(p.x / .5) + .5, floor(p.y / .25)), o = k; float far = 9.; for (int j = 0; j < 2; j++) for (int i = -1; i < 2; i++) { float ry = k.y - float(j), sh = mod(ry, 2.) * .5; vec2 m = vec2((floor(p.x / .5 - sh + .5) + float(i) + sh) * .5, ry * .25); if (length(p - m) < .29 && ry < far) { far = ry; o = m; } }
      vec2 q = p - o; float r = length(q) / S, ring = floor(r), cnt = max(4., floor(6.2832 * (ring + .5))), t = (atan(q.y, q.x) / 6.2832 + .5) * cnt, u = fract(t), v = fract(r); id = vec2(ring + o.x * 60., floor(t) + o.y * 40.); edge = min(min(u, 1. - u) * 6.2832 * (ring + .5) / cnt, min(v, 1. - v)); float an = ((floor(t) + .5) / cnt - .5) * 6.2832; c = o + (ring + .5) * S * vec2(cos(an), sin(an)); }
    else { vec2 g = p / S, i0 = floor(g); float best = 9., nd = 9.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 i = i0 + vec2(x, y), m = (i + .5 + .34 * (h2(i) - .5)) * S; float a = s1(m).x; vec2 q = rot(-a) * (p - m) / S; float d = max(abs(q.x), abs(q.y)) + .12 * length(q); if (d < best) { nd = best; best = d; id = i; c = m; } else nd = min(nd, d); } edge = min((nd - best) * .5, .6 - best); }
    vec4 sc = s0(c); col = sc.rgb; gl = sc.a; if (b.d > S && gl < .5 && rim > .2 && p.y > .02 && length(p - head()) > .24) { col = hex(0xf0b63c); gl = 1.; }
    vec3 r = h3(id + 5.); col *= .70 + .46 * r.x + .16 * (r - .5); vec3 n = normalize(vec3((r.yz - .5) * .62, 1.)), l = normalize(vec3(uMouse - p, .9)); float s = max(0., dot(n, normalize(l + vec3(0, 0, 1)))); col = col * (.62 + .5 * max(0., dot(n, l))) + gl * vec3(1., .82, .42) * pow(s, 60.) * 1.1 + pow(s, 90.) * .12; col *= mix(1., .78, smoothstep(.12, .0, edge));
    return mix(hex(0x5a4a3c) * (.7 + .3 * vn(p * 160.)), col, smoothstep(.02, .07, edge));
  }` },

{ key: 'E', when: '1000', where: 'Java, after dark', dance: ['point', 'wave', 'cross'], cast: () => [{ x: 0, skirt: .6, fat: .8, head: .96, profile: 1 }], margin: .3,
  main: `
  float leaf(vec2 q, out float hole){ float y = clamp(q.y / 1.5, 0., 1.), w = .36 * pow(sin(PI * pow(y, .62)), .8) * (1. - .25 * y) + .012; float d = max(abs(q.x) - w, abs(q.y - .75) - .75); vec2 a = vec2(abs(q.x), q.y); float s = sin(a.y * 26. + 9. * a.x) * sin(a.x * 40. - a.y * 13.); hole = smoothstep(.45, .6, s) * smoothstep(.02, .05, -d) * smoothstep(.02, .03, a.x); hole = max(hole, smoothstep(.006, .0, abs(abs(d + .03) - .006))); return d; }
  vec3 pic(vec2 p, vec2 f){
    vec2 lamp = vec2(uMouse.x * .35, 1.35 + .12 * (uMouse.y - 1.)); float r = length((p - lamp) * vec2(.8, 1.)), fl = .95 + .05 * vn(vec2(uT * 3.5, 2.)); vec3 light = mix(hex(0xfff0b4), hex(0xf08a24), smoothstep(0., 1.05, r)); light = mix(light, hex(0x6e1c08), smoothstep(.8, 2.3, r)); light *= fl * (.93 + .1 * vn(p * vec2(170., 6.)) * vn(p * vec2(6., 170.)) + .04 * fb3(p * 3.));
    vec3 c = light; Body b = body(p); int k = kind(b.part); float dz = clamp(abs(b.z) * .03, 0., .012) + .003, sh = smoothstep(dz, -dz, b.d);
    vec3 tint = hex(0x1c0a05); float hole = 0.; float rr = b.v;
    if (b.d < 0.) { float len = k == 8 ? 9. : k == 4 ? 7. : 8.; vec2 q = vec2(b.u * len, b.v * (k == 8 ? 5. : k == 3 ? 2.5 : 1.6)); vec2 c2 = fract(q) - .5; float o = length(c2); hole = smoothstep(.36, .28, o) * smoothstep(.12, .2, o) + smoothstep(.10, .05, o); if (k == 8) hole = max(hole, smoothstep(.07, .03, abs(fract(q.y + .3 * sin(q.x * 1.5)) - .5))); hole *= smoothstep(.004, .010, b.e) * smoothstep(.9, .7, abs(b.v)); if (k == 0 || k == 5 || k == 7) hole = 0.; if (b.e < .013 && b.e > .007 && k != 5) hole = .8;
      tint = k == 8 ? hex(0x7a2008) : k == 3 ? hex(0x64300a) : k == 1 ? hex(0x200c05) : hex(0x3c1406); }
    c = mix(c, light * tint * .8 + tint * .06, sh); c = mix(c, light * (k == 8 ? vec3(1., .62, .3) : k == 3 ? vec3(1., .8, .4) : vec3(1., .7, .4)), hole * sh * .86);
    float W = min(hi().x - .42, 1.85); for (int s = -1; s < 2; s += 2) { float h, sw = .03 * sin(uBeat * PI * .25 + float(s)); vec2 q = p - vec2(float(s) * W, -.05); q = rot(sw * q.y * .6) * q; float d = leaf(q, h); c = mix(c, light * vec3(.13, .045, .02), smoothstep(.006, -.006, d)); c = mix(c, light * mix(vec3(1., .72, .32), vec3(.9, .3, .16), step(.8, q.y)), h * smoothstep(.0, -.01, d) * .9); }
    float y = p.y + .02 + .012 * vn(vec2(p.x * 5., 1.)); c = mix(c, c * vec3(.10, .04, .02), smoothstep(.01, -.01, y)); return c * (1. - .35 * smoothstep(.9, 1.5, length(p.x / hi().x)));
  }`,
  shapes(d, s) { for (const j of s.joints) { const k = [.09, .035, .015], [x, y] = j.head, e = j.side; for (const [h, sx] of [[24, 1], [25, -1]]) { const [a, b] = j.p(h); d.line(a, b, a * .8 + sx * .16, s.y0 - .1, .011, k, .92); } for (const i of [16, 17, 18, 19]) { const [a, b] = j.p(i); d.oval(a, b, .0075, .0075, 0, [1, .78, .4]); } d.line(x + e * .03, y + .014, x + e * .075, y + .004, .006, [1, .74, .36]); d.line(x - e * .1, y + .15, x - e * .02, y + .13, .045, k); d.line(x - e * .1, y + .15, x - e * .055, y + .24, .035, k); d.wedge(x - e * .035, y + .265, .03, .05, -e * .5, k); for (let i = 0; i < 4; i++) d.oval(x - e * (.085 - i * .02), y + .15 + (i % 2) * .02, .007, .007, 0, [1, .72, .34]); } } },

{ key: 'F', when: '1200', where: 'Chartres', dance: ['reach', 'sway', 'spread'], cast: () => [{ x: 0, skirt: .85, fat: 1.05, tail: 0 }], margin: .3,
  main: `
  vec3 jewel(float r){ return r < .42 ? hex(0x0c2fb8) : r < .6 ? hex(0xc01220) : r < .74 ? hex(0x1c50e0) : r < .84 ? hex(0x0c7c3c) : r < .93 ? hex(0xe8a014) : hex(0x7a1c9c); }
  vec3 pic(vec2 p, vec2 f){
    Body b = body(p); int k = kind(b.part); vec2 c0 = vec2(0, 1.12), q = p - c0; float r = length(q), a = atan(q.x, q.y), lead = 9.; vec2 id; vec3 col;
    if (b.d < 0.) { float n = k == 8 ? 3. : k == 3 ? 2. : k == 6 ? 2. : k == 4 ? 2. : 1., m = k == 8 ? 5. : k == 3 ? 2. : 1.; vec2 g = vec2(b.u * n + (k == 8 ? .25 * sin(b.v * 6.) : 0.), (b.v * .5 + .5) * m), i = floor(g), w = fract(g); id = vec2(float(b.part) * 7. + i.x, i.y); float len = k == 8 ? .2 : k == 3 ? .13 : .2, wid = k == 8 ? .12 : .1; lead = min(b.e, 9.); if (n > 1.) lead = min(lead, min(w.x, 1. - w.x) * len + (i.x < .5 && w.x < .5 || i.x > n - 1.5 && w.x > .5 ? 1. : 0.)); if (m > 1.) lead = min(lead, min(w.y, 1. - w.y) * wid + (i.y < .5 && w.y < .5 || i.y > m - 1.5 && w.y > .5 ? 1. : 0.)); lead = min(lead, -b.d);
      col = k == 8 ? (mod(i.x + i.y, 2.) < 1. ? hex(0xd01424) : hex(0xe83414)) : k == 3 ? hex(0x0f9a4c) : hairy(b) ? hex(0xf0a010) : k == 7 ? hex(0xe8b020) : hex(0xffe2c0); if (k == 8 && b.u > .8) col = hex(0xffc020);
      if (b.part == 0) { vec2 h = face(p); lead = min(lead, length(vec2(abs(h.x) - .032, h.y - .012)) - .002); if (h.y < -.03 && h.y > -.06) lead = min(lead, max(abs(h.y + .044), abs(h.x) - .022)); } if ((k == 3 || k == 8) && abs(fract(b.v * 6.) - .5) < .06) col *= .35; }
    else { float ring = r < .30 ? 0. : r < .56 ? 1. : r < .84 ? 2. : r < 1.10 ? 3. : 4.; float N = ring < 1. ? 6. : 12., tw = ring == 2. ? .5 : 0.; float s = a / (2. * PI) * N + tw + .02 * uBeat * (mod(ring, 2.) * 2. - 1.); float w = fract(s), i = mod(floor(s), N); id = vec2(ring * 13. + 90., i);
      lead = min(w, 1. - w) * 2. * PI / N * r; for (int j = 0; j < 4; j++) lead = min(lead, abs(r - (j == 0 ? .30 : j == 1 ? .56 : j == 2 ? .84 : 1.10)));
      col = ring == 1. ? (mod(i, 2.) < 1. ? hex(0x0c30c8) : hex(0xb8101c)) : jewel(h1(id));
      if (ring > .5 && ring < 3.5) { float mid = ring == 1. ? .43 : ring == 2. ? .70 : .97, rad = ring == 1. ? .085 : .1; vec2 m = vec2(r - mid, (w - .5) * 2. * PI / N * mid); float d = length(m) - rad; lead = min(lead, abs(d)); if (d < 0.) { id.y += 40.; float t = atan(m.y, m.x), pe = length(m) - .062 - .02 * cos(t * 4.); lead = min(lead, abs(pe)); col = pe < 0. ? (ring == 2. ? hex(0xf0b020) : hex(0xe02030)) : ring == 2. ? hex(0xb8101c) : hex(0x1040d8); if (pe < 0.) id.y += 40.; } }
      if (ring > 3.5) { lead = r - 1.10; vec2 g = p / vec2(.21, .21); g.x += .5 * mod(floor(g.y), 2.); vec2 w2 = abs(fract(g) - .5); id = floor(g); float d = (w2.x + w2.y - .5) * .15; lead = min(lead, abs(d)); if (d < 0.) { col = mod(id.x + id.y, 3.) < 1. ? hex(0xb8101c) : hex(0x0c34cc); } else { id = floor(g + .5) + 500.; col = hex(0x083c58); } float bx = min(hi().x - abs(p.x), min(hi().y - p.y, p.y - lo().y)); lead = min(lead, abs(bx - .1)); if (bx < .1) { float t = (hi().x - abs(p.x) < .1 ? p.y : p.x) / .12; id = vec2(floor(t), 900.); lead = min(abs(bx - .1), min(fract(t), 1. - fract(t)) * .12); col = mod(id.x, 2.) < 1. ? hex(0xb01018) : hex(0xc8a878); } }
      lead = min(lead, b.d); }
    vec3 R = h3(id + 3.); float mott = .5 * fb3(p * 9. + R.xy * 40.) + .5 * vn(p * vec2(50., 16.) + R.y * 9.), sun = exp(-.32 * dot(p - uMouse, p - uMouse)); float l = (.38 + .95 * sun) * (.55 + .7 * R.x) * (.6 + .8 * mott); l *= 1. + .25 * uHit * step(.8, R.z); l *= .78 + .22 * smoothstep(0., .03, lead);
    vec3 c = col * l * 1.75; c = c / (1. + .28 * c) + pow(c, vec3(2.)) * .16; float seed = h1(floor(p * 120.)); c += col * step(.996, seed) * .3;
    float w = b.d < .012 && b.d > -.012 ? .0085 : .0062, m = smoothstep(w + px(), w - px(), lead); c = mix(c, vec3(.012, .012, .016) + vec3(.05, .06, .085) * smoothstep(.55, 0., abs(lead / w - .25)) * .5, m); return c;
  }` },
];
