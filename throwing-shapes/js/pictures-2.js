// G to M: brush, notebook, burin, woodblock, camera, dots, impasto.
export default [
{ key: 'G', when: '1240', where: 'a monastery in Zhejiang', dance: ['twirl', 'lunge', 'solo1'], cast: () => [{ x: 0, skirt: .75, fat: .94 }],
  ground: `
  vec4 pic(vec2 p, vec2 f){
    vec3 c = hex(0xf3ecdc) * (.95 + .06 * fbm(p * 2.)); float fib = 0.; for (int i = 0; i < 3; i++) { vec2 q = rot(float(i) * 1.1 + .3) * p * vec2(9., 130.) + float(i) * 31.; fib += smoothstep(.80, .95, vn(q)); } c *= 1. - .05 * fib;
    for (int i = 0; i < 4; i++) { float n = float(i), y = 1.42 - .33 * n + (.38 - .05 * n) * (fbm(vec2(p.x * (.9 + .5 * n) + n * 19., n)) - .5) * 2.2 + .03 * fb3(vec2(p.x * 9., n)); float d = y - p.y; float den = smoothstep(0., .02 + .03 * vn(p * 4. + n), d) * exp(-max(d, 0.) * (3.4 - .4 * n)) * (.13 + .06 * n) * (.6 + .8 * fbm(p * vec2(3., 9.) + n * 7.)); c = mix(c, hex(0x2c3238), den * smoothstep(.25, 1.3, abs(p.x) + .1)); }
    vec2 s = p - vec2(hi().x - .24, lo().y + .40); float d = box(s, vec2(.066)); float cut = min(min(abs(s.x) - .006, abs(s.y - .02) - .006), min(box(s - vec2(.03, -.03), vec2(.016)), abs(length(s - vec2(-.032, -.03)) - .016) - .005)); cut = min(cut, abs(box(s, vec2(.052))) - .0035); if (s.x < -.045 || s.y > .055) cut = min(cut, abs(box(s, vec2(.052))) - .0035);
    c = mix(c, hex(0xb4261a), ink(d + .006 * vn(p * 60.)) * (1. - ink(cut)) * (.75 + .25 * vn(p * 90.))); return vec4(c, 1);
  }`,
  main: `
  vec3 pic(vec2 p, vec2 f){
    vec3 c = ground(f).rgb, black = hex(0x14151a); vec2 w = .007 * (vec2(vn(p * 40.), vn(p * 40. + 50.)) - .5);
    vec2 q = p - vec2(0, 1.0); float r = length(q) + .02 * sin(atan(q.y, q.x) * 2. + .6), t = fract(atan(-q.x, -q.y) / (2. * PI) + .06), bar = mod(uBeat, 16.), pr = smoothstep(0., 9., bar) * 1.02; float wide = .062 + .03 * sin(t * 5.); float bris = vn(vec2(r * 170., t * 3.)) * .6 + .4 * vn(vec2(r * 420., t * 9.)), ring = smoothstep(wide, wide - .012, abs(r - 1.02) + .006 * vn(q * 60.)) * step(t, pr) * smoothstep(-.12, .22, bris - t * .78 + .24); ring *= smoothstep(16., 14.8, bar); c = mix(c, black, ring * .82);
    float a = age(p + w * 5.); c *= 1. - .34 * exp(-a * 1.5) * smoothstep(.25, .8, fbm(p * 5. + 3.));
    Body b = body(p + w); int k = kind(b.part); float id = float(b.part), n = vn(vec2(b.u * 4. + id * 7.3, b.v * 7. + id)), n2 = vn(vec2(b.u * 9. + id * 3.1, b.v * 24.)), speed = clamp(length(uJ[b.part < 16 ? 20 : 21].xy) * .0 + .5, 0., 1.);
    float den = smoothstep(.004, -.004, b.d), tone;
    if (k == 8) { float s = vn(vec2(b.v * 17., b.u * 2.5)) * .65 + .35 * vn(vec2(b.v * 52., b.u * 5.)); tone = mix(.16, .92, smoothstep(.42, .66, s + .25 * smoothstep(.6, 1., b.u) - .12)); tone = max(tone, .8 * smoothstep(.014, .002, b.e) * step(.3, n)); }
    else if (k == 3) { tone = .55 + .4 * smoothstep(.35, .7, vn(p * vec2(26., 7.) + 3.)); }
    else if (k == 1) tone = .97; else if (b.part == 1) tone = .0;
    else if (b.part == 0) { vec2 h = face(p); h.x = abs(h.x); tone = b.u > .94 ? .97 : .9 * smoothstep(.007, .003, abs(b.d)); tone = max(tone, smoothstep(.0055, .0025, min(seg(h, vec2(.02, .008), vec2(.042, .013)), seg(h, vec2(.018, .036), vec2(.044, .040))))); }
    else { float dry = smoothstep(.25, 1.05, b.u) * .8; tone = mix(.95, .06, smoothstep(-.10, .10, dry - (n * .45 + n2 * .6))); tone = max(tone, .55 * smoothstep(.010, .002, b.e)); if (k == 5) tone = max(tone, .8); }
    if (b.d < -.004) tone *= smoothstep(.0, .0065, abs(b.e)); c = mix(c, black, den * tone); c = mix(c, hex(0xf3ecdc), den * (1. - tone) * .55 * step(float(k), 7.5));
    for (int i = 0; i < 2; i++) { vec2 g = p / .09 + float(i) * 40., id2 = floor(g), o = h2(id2 + floor(uBeat / 4.) * 13.), m = (id2 + o - float(i) * 40.) * .09; float ag = age(m), s = .012 * pow(h1(id2 + 7.), 5.); c = mix(c, black, smoothstep(s, s - .003, length(p - m)) * step(ag, 1.1) * step(.02, body(m).d) * step(.004, s)); }
    return c;
  }` },

{ key: 'H', when: '1490', where: 'Milan, a notebook', dance: ['spread', 'balance', 'solo2'], cast: () => [{ x: 0, fat: 1.05, tail: 0 }, { x: 0, ago: .75, fat: 1.05, tail: 0 }],
  ground: `
  float scrawl(vec2 p, vec2 at, vec2 sz, float seed){ vec2 q = p - at; if (box(q - sz * vec2(.5, -.5), sz * .5) > .02) return 9.; const float LH = .034; float row = floor(-q.y / LH), y = fract(-q.y / LH) - .5; float len = sz.x * (.72 + .28 * h1(vec2(row, seed))); if (q.x > len || q.x < 0. || row < 0. || row > sz.y / LH) return 9.; float x = q.x * 95. + row * 31. + seed * 9.; float word = vn(vec2(q.x * 17. + row * 13., seed)); float wave = (vn(vec2(x, row)) - .5) * .62 + (step(.82, h1(vec2(floor(x * .5), row + seed))) * .35 * sin(x * 3.)); return (abs(y - wave * .8) * LH - .0011) + step(word, .3) * .1; }
  vec4 pic(vec2 p, vec2 f){
    vec3 c = hex(0xe2c795) * (.82 + .24 * fbm(p * 1.4 + 2.)) * (.95 + .08 * fb3(p * 30.)); c = mix(c, hex(0xa87a44), .38 * smoothstep(.6, .9, fbm(p * 2.6 + 40.))); vec2 e = min(p - lo(), hi() - p); float edge = min(e.x, e.y); c *= mix(.62, 1., smoothstep(-.02, .16, edge + .05 * fbm(p * 6.)));
    vec3 inkc = hex(0x4a2814); float d = 9.; float wob = .0025 * (vn(p * 9.) - .5) * 2.; vec2 o = vec2(0, .985);
    d = min(d, abs(length(p - o) - 1.02 + wob) - .0012); d = min(d, abs(box(p - vec2(0, .87), vec2(.875)) + wob) - .0012); d = min(d, max(abs(p.x) - .0006, abs(p.y - .9) - 1.05)); for (int i = 0; i < 5; i++) { float y = .87 + (float(i) - 2.) * .4375; d = min(d, max(abs(p.y - y) - .0005, abs(p.x) - .92)); }
    if (abs(p.x) < .875 && p.y < -.03 && p.y > -.10) { d = min(d, max(abs(p.y + .065) - .001, -9.)); float x = p.x / .072917; d = min(d, max(abs(fract(x + .5) - .5) * .0729 - .0009, abs(p.y + .065) - (mod(floor(x + .5), 6.) == 0. ? .026 : .013))); }
    float W = hi().x; if (W > 1.6) { float w = W - 1.28; d = min(d, scrawl(p, vec2(-W + .16, 2.02), vec2(w, .60), 1.)); d = min(d, scrawl(p, vec2(1.18, 1.98), vec2(w, .42), 2.)); d = min(d, scrawl(p, vec2(-W + .16, .42), vec2(w, .36), 3.)); d = min(d, scrawl(p, vec2(1.18, .34), vec2(w, .30), 4.));
      vec2 q = p - vec2(-W + .16 + w * .5, .98); float R = min(.26, w * .42); d = min(d, abs(length(q) - R) - .001); for (int i = 0; i < 6; i++) { float a = float(i) * PI / 3.; d = min(d, abs(length(q - R * vec2(cos(a), sin(a))) - R) + step(R, length(q)) * .1 - .0008); }
      q = p - vec2(1.18 + w * .5, 1.02); for (int i = 0; i < 12; i++) { float a = float(i) * PI / 6. + .2; vec2 A = vec2(cos(a), sin(a) * .36) * R; vec2 B = vec2(cos(a + PI / 6.), sin(a + PI / 6.) * .36) * R; d = min(d, seg(q, A * .72 + vec2(0, -.22), B * .72 + vec2(0, -.22)) - .0011); d = min(d, seg(q, A + vec2(0, .02), B + vec2(0, .02)) - .0011); d = min(d, seg(q, A * .72 - vec2(0, .22), A + vec2(0, .02)) - .0008); d = min(d, seg(q, A + vec2(0, .02), vec2(0, .3)) - .0007); } }
    c = mix(c, inkc, clamp(ink(d - .0003) * (.65 + .5 * vn(p * 34.)), 0., 1.) * .95); return vec4(c, 1);
  }`,
  main: `
  vec3 pic(vec2 p, vec2 f){
    vec3 c = ground(f).rgb, inkc = hex(0x4a2411), chalk = hex(0x9c3f22); vec2 w = .0045 * (vec2(vn(p * 13.), vn(p * 13. + 20.)) - .5); Body b = body(p + w), b2 = body(p - w * 1.7 + vec2(.002, .001)); bool ghost = b.who == 1; int k = kind(b.part);
    float on = ink(b.d); c = mix(c, mix(c, hex(0xf0dcb4), .5), on * (ghost ? .35 : 1.)); vec3 n = normal(b); if (k == 3) { vec2 t = p - chest(); n = normalize(vec3(t.x * 6., t.y * 1.5, 1.)); } vec3 L = normalize(vec3(-.6, .55, .65)); float sh = 1. - clamp(dot(n, L) * 1.08, 0., 1.); if (b.d < 0.) sh = max(sh, .75 * smoothstep(.028, .0, b.e));
    float h = (p.x + p.y) * .7071 + w.x * 2., s = abs(fract(h / .0125) - .5) * .0125, hatch = ink(s - .0042 * smoothstep(.28, 1., sh)) * step(.3, sh) * (.7 + .5 * vn(p * 60.)); h = (p.x * .35 + p.y) + w.y * 2.; s = abs(fract(h / .0125) - .5) * .0125; hatch = max(hatch, ink(s - .0034 * smoothstep(.62, 1., sh)));
    c = mix(c, ghost ? chalk : inkc, clamp(hatch, 0., 1.) * on * (ghost ? .3 : .8)); if (hairy(b) && !ghost) c = mix(c, inkc, on * smoothstep(.35, .7, vn(vec2(b.v * 9., b.u * 4.))) * .8);
    float press = .5 + .8 * vn(p * 7.); float l = line(b.d + .001, .0045 * press) + .6 * line(b2.d - .003, .0022) + .4 * line(b2.d + .005, .0016); if (b.d < -.004) l += line(b.e, .004 * press) + .5 * line(b2.e - .003, .002); c = mix(c, ghost ? chalk : inkc, clamp(l, 0., 1.) * (ghost ? .5 : .92));
    if (!ghost && b.part == 0) { vec2 e = face(p); float d = min(abs(length((e - vec2(.028, .012)) * vec2(1, 1.8)) - .011), abs(length((e + vec2(.028, -.012)) * vec2(1, 1.8)) - .011)) - .0016; d = min(d, seg(e, vec2(-.045, .034), vec2(-.014, .037)) - .0022); d = min(d, seg(e, vec2(.045, .034), vec2(.014, .037)) - .0022); d = min(d, seg(e, vec2(-.018, -.048), vec2(.018, -.048)) - .0018); d = min(d, seg(e, vec2(.004, .02), vec2(.007, -.02)) - .0012); c = mix(c, inkc, ink(d) * .9); }
    return c;
  }` ,
  shapes(d, s) { const j = s.joints[0], k = [.55, .2, .1]; for (const i of [1, 2, 4, 5, 7, 8, 16, 17, 18, 19, 20, 21]) { const [a, b] = j.p(i); d.ring(a, b, .024, .024, 0, k, .0011, .8); } for (const h of [20, 21, 7, 8]) { const [a, b] = j.p(h); d.line(a, b, 0, .985, .0016, k, .4); } } },

{ key: 'I', when: '1514', where: 'Nuremberg, cut in copper', dance: ['battle', 'reach', 'solo3'], cast: () => [{ x: 0, skirt: .7, fat: 1.04 }],
  main: `
  float cut(float x, float period, float w){ return ink((abs(fract(x / period + .5) - .5) - w * .5) * period); }
  vec3 pic(vec2 p, vec2 f){
    vec3 paper = hex(0xefe6d0) * (.95 + .07 * fb3(p * 5.)) * (.97 + .05 * vn(p * 210.)), inkc = hex(0x16181f); Body b = body(p); int k = kind(b.part); float P = max(.0128, 4.6 * px()), a = 0.;
    vec2 c0 = vec2(0, 1.08), q = p - c0; float r = length(q), th = atan(q.y, q.x), W = hi().x; vec2 e = min(p - lo(), hi() - p); float fr = min(e.x, e.y);
    if (b.d < 0.) { vec3 n = normal(b); vec3 L = normalize(vec3((uMouse - p) * .6, .8)); float along = dot(p, b.dir), sh, x;
      if (k == 3) { vec2 t = p - chest(); n = normalize(vec3(t.x * 7., t.y * 1.2, 1.)); along = p.y + 1.2 * t.x * t.x; } else if (k == 0) { vec2 t = p - head(); n = normalize(vec3(t * 9., 1.)); along = p.y - 2.2 * t.x * t.x; } else if (k == 8) { n = normalize(vec3(sin(b.v * 15.) * .9, -.1, .8)); along = b.v * .42; } else along += .016 * (1. - b.v * b.v);
      sh = 1. - clamp(dot(n, L), 0., 1.); sh = clamp(sh * 1.05 + .55 * smoothstep(.02, 0., b.e) * step(.2, sh), 0., 1.); if (hairy(b)) { along = b.v * .05 + .01 * sin(b.u * 8.); sh = .62 + .35 * sin(b.u * 9. + b.v * 3.); }
      a = cut(along, P, smoothstep(.12, 1., sh) * .82); if (sh > .52) a = max(a, cut(dot(p, vec2(b.dir.y, -b.dir.x)) + dot(p, b.dir) * .8, P, smoothstep(.52, 1., sh) * .6)); if (sh > .8) a = max(a, cut(p.x + p.y, P, .4)); if (k == 7) a = max(a, cut(p.x + p.y, P, .55));
      if (b.part == 0) { vec2 m = face(p); m.x = abs(m.x); float d = min(length((m - vec2(.029, .014)) * vec2(1, 1.6)) - .008, seg(m, vec2(.013, .036), vec2(.045, .036)) - .0025); d = min(d, max(abs(m.y + .046) - .002, m.x - .02)); a = max(a, ink(d)); }
      a = max(a, line(b.e, .0055)); }
    else if (fr < .055) { a = fr < .008 || abs(fr - .042) < .004 ? 1. : cut(p.x + p.y, P, .42); }
    else if (p.y < .0 + .02 * vn(vec2(p.x * 9., 3.))) { float z = -p.y + .02, y = log(z + .05) * .28, shade = smoothstep(.75, .1, length((p - vec2(uJ[0].x, -.02)) * vec2(1., 4.))); a = cut(y + .012 * fb3(vec2(p.x * 7., y * 40.)), P * 1.5, .3 + .5 * shade); if (shade > .3) a = max(a, cut(p.x * .7 + p.y, P, shade * .6)); float s = h1(floor(p / .05)); vec2 g = (fract(p / .05) - .5) * .05; if (s > .86) a = max(a, line(length(g * vec2(1, 1.8)) - .012, .003)); }
    else { float cl = fbm(p * vec2(1.5, 2.6) + vec2(.02 * uBeat, 0.)), cd = smoothstep(.45, .62, cl); float x = p.y + .035 * cl + .012 * sin(p.x * 3. + uBeat * .2); a = cut(x, P * 1.12, (.10 + .30 * smoothstep(.1, 1.5, p.y)) * (1. - cd)); float rim = smoothstep(.05, .0, abs(cl - .47)); a = max(a, cut(x + p.x * .6, P, rim * .6 * step(cl, .5)));
      float N = 150., R = 1.12, ray = abs(fract(th / (2. * PI) * N) - .5) / N * 2. * PI * r, beam = .5 + .5 * sin(th * 14. + uBeat * .39); float fade = smoothstep(1.7, .5, r); if (r > .5 && h1(vec2(floor(th / (2. * PI) * N), 3.)) > .25) a = max(a * (1. - .8 * fade), ink(ray - .0032 * beam * fade)); else a *= 1. - .8 * fade;
      float hill = .34 + .22 * fbm(vec2(p.x * 1.3 + 7., 0.)) * smoothstep(.3, 1.3, abs(p.x)) - .2 * smoothstep(1.1, .3, abs(p.x)); if (p.y < hill) { float s = hill - p.y; a = cut(p.x * .5 + p.y * .9 + .05 * fbm(p * 5.), P, .2 + .5 * smoothstep(.0, .3, fbm(p * 4.) - .3)); a = max(a, smoothstep(.007, .002, s)); a = max(a, cut(p.x * .9 - p.y * .5, P, .5 * smoothstep(.5, .7, fbm(p * 3. + 9.)))); } }
    a = max(a, line(b.d, .008)); return mix(paper, inkc, clamp(a, 0., 1.) * (.86 + .14 * vn(p * 120.)));
  }` },

{ key: 'J', when: '1831', where: 'Edo', dance: ['sway', 'tango', 'solo4'], fps: 12, cast: () => [{ x: 0, skirt: .96, fat: 1.0, tail: 0 }],
  main: `
  float crest(float x, float s, float t){ float u = x * s + t; return pow(abs(sin(u)), .55) ; }
  vec3 pic(vec2 p, vec2 f){
    vec3 paper = hex(0xefe2c4), navy = hex(0x1b2f55), blue = hex(0x2f6690), pale = hex(0x9fc0c4), inkc = hex(0x14181f); float grain = vn(vec2(p.x * 7. + .6 * fb3(p * 1.5), p.y * 150.)), T = hi().y, W = hi().x;
    vec3 c = mix(paper, hex(0xf2cf9a), smoothstep(1.0, .35, p.y)); c = mix(c, navy, smoothstep(T - .62, T - .06, p.y + .02 * fb3(vec2(p.x * 2., 1.))) * .96); vec2 s = p - vec2(W * .56, 1.44); float sun = length(s) - .33; c = mix(c, mix(hex(0xc9341e), hex(0xe2683c), smoothstep(.2, -.35, s.y)), ink(sun));
    float fj = .50 + .70 * exp(-abs(p.x + W * .56) * 1.9); vec2 m = p - vec2(-W * .56, 0); if (p.y < fj && p.y > .2) { c = mix(hex(0x7fa3ab), hex(0x34607c), smoothstep(.4, 1.1, p.y)); float snow = fj - p.y - .10 - .05 * abs(sin(m.x * 26.)) - .03 * sin(m.x * 11.); if (p.y > .70 && snow < 0.) c = hex(0xf6efdd); c = mix(c, inkc, line(fj - p.y - .004, .006)); }
    float sh = fb3(vec2(p.x * 1.2 + uT * .02, p.y * 14.)); if (p.y > .55 && p.y < 1.0) c = mix(c, paper, smoothstep(.50, .62, sh) * smoothstep(.55, .62, p.y) * smoothstep(1., .9, p.y) * .9);
    vec3 sea = c; float hop = sin(uBeat * PI * .5);
    for (int i = 0; i < 2; i++) { float n = float(i), dir = i == 0 ? 1. : -1., y = .33 - .15 * n + .05 * sin(p.x * 1.7 + n * 2. + uBeat * .39 * dir) + .012 * hop; float u = p.x * (3.4 + n) + n * 1.7 + uBeat * .39 * dir, ridge = y + .10 * pow(abs(sin(u)), 1.6); float d = p.y - ridge; if (d < 0.) { float st = fract((ridge - p.y) * 13. - .15 * sin(u * 2.)); c = mix(i == 0 ? blue : navy, pale, step(st, .3) * step(p.y, ridge - .03)); vec2 g = vec2(fract(u * 2.2) - .5, (d + .012) * 5.5); float foam = length(g * vec2(.5, 1.)) - .22; if (d > -.05 && foam < 0.) c = hex(0xf6efdd); c = mix(c, inkc, max(line(d, .008), line(foam * .15, .005) * step(-.05, d))); } }
    // the great wave, rearing up at the edge of the sheet
    { vec2 o = vec2(-W + .34 + .05 * hop, .92), q = p - o; float a = atan(q.y, q.x), r = length(q * vec2(1., .92)); vec2 h = q - vec2(.34, -.16); float hollow = length(h * vec2(1., .86)) - .50, back = r - .74; float w = max(back, -hollow); if (p.x > o.x + .36 && p.y < o.y - .1) w = 1.; w = max(w, .10 - p.y);
      float tip = smoothstep(-.35, .25, q.y) * smoothstep(-.1, .3, q.x), claw = .055 * tip * abs(sin(a * 13. + 2. * sin(a * 4.))); float body_ = w - claw * step(hollow, .12);
      if (body_ < 0. && q.x < .9) { float st = fract(hollow * 11. + .1 * sin(a * 7.)); c = mix(st < .36 ? pale : st < .68 ? blue : navy, navy, step(.36, hollow) * .5); float foam = .11 * smoothstep(.02, .55, tip); if (w > -foam && foam > .002) c = hex(0xfdf8ec); c = mix(c, inkc, max(line(body_, .008), foam > .004 ? line(w + foam + .012 * sin(a * 31.) * step(.03, foam), .005) : 0.)); }
      for (int i = 0; i < 2; i++) { vec2 g = (q - vec2(.02, -.03) * uBeat * .2) / (.09 + .05 * float(i)), id = floor(g), o2 = h2(id + 9.); float s = .013 * o2.x; if (body_ > .004 && hollow < .25 && body_ < .26 * tip) c = mix(c, hex(0xf6efdd), ink(length(g - id - .3 - .4 * o2) * (.09 + .05 * float(i)) - s)); } }
    Body b = body(p); int k = kind(b.part);
    if (b.d < 0.) { vec3 skin = hex(0xf4e3c8), col = skin; vec2 g = p * 15. + vec2(sin(p.y * 6.), 0.);
      if (k == 8) { float hem = step(.86, b.u); vec2 t = vec2(b.v * 6., b.u * 7.), i = floor(t), q = fract(t) - .5; float fl = length(q) - .22 - .09 * cos(atan(q.y, q.x) * 5. + i.x); col = mix(hex(0xb5341f), hex(0x8c2318), smoothstep(.2, 1., b.u)); if (mod(i.x + i.y, 2.) < 1.) col = fl < 0. ? (length(q) < .09 ? hex(0xe8b13c) : hex(0xf4e3c8)) : col; if (hem > .5) col = navy; float fold = abs(fract(b.v * 2.4 + .16 * sin(b.u * 5.)) - .5) - .012; col = mix(col, inkc, smoothstep(.02, .0, fold) * step(.15, b.u)); if (b.u < .24) { col = hex(0x2f6656); if (abs(fract(b.v * 7.) - .5) < .13) col = hex(0xe8b13c); } }
      else if (k == 3) { vec2 t = p - neck(); col = hex(0xb5341f); float vee = abs(t.x) - max(0., -t.y) * .0 - .02 - .35 * max(0., t.y + .17); if (vee < 0. && t.y > -.2) col = skin; if (abs(vee) < .012) col = hex(0xf4e3c8) * .98; if (length(fract(p * 9.) - .5) < .14 && vee > .02) col = hex(0xf4e3c8); }
      else if (k == 4) { col = b.part == 11 || b.part == 16 ? hex(0xb5341f) : b.u < .7 ? hex(0xb5341f) : skin; if (k == 4 && (b.part == 12 || b.part == 17) && abs(b.u - .72) < .06) col = navy; }
      else if (hairy(b)) { col = hex(0x15161c); if (b.part > 0 && abs(b.v + .2) < .10) col = hex(0x39404d); } else if (k == 7) col = hex(0xf6efdd);
      if (b.part == 0 && !hairy(b)) { vec2 m = face(p); float d = min(seg(vec2(abs(m.x), m.y), vec2(.016, .008), vec2(.044, .015)) - .0032, seg(vec2(abs(m.x), m.y), vec2(.02, .043), vec2(.042, .046)) - .0042); col = mix(col, inkc, ink(d)); col = mix(col, hex(0xc02a1c), ink(length((m + vec2(0, .045)) * vec2(1, 1.2)) - .0085)); }
      c = col; }
    float th = .006 + .008 * vn(p * 5.); c = mix(c, inkc, max(line(b.d, th), b.d < -.003 && k != 3 ? line(b.e, th * .8) : 0.)); vec2 bx = p - vec2(W - .2, T - .48); if (W > 1.5) { float d = box(bx, vec2(.055, .25)); c = mix(c, hex(0xc9341e), ink(d)); c = mix(c, paper, line(d + .010, .004)); for (int i = 0; i < 4; i++) { vec2 q = bx - vec2(0, .165 - .11 * float(i)); float g = min(min(abs(q.x) - .004, abs(q.y - .02) - .004), abs(q.y + .018 - q.x * (float(i) - 1.5) * .5) - .004); g = max(g, box(q, vec2(.03, .036))); c = mix(c, paper, ink(g)); } }
    c *= .90 + .13 * grain; return mix(c, c * hex(0xf6ead2), .5);
  }`,
  shapes(d, s) { for (const j of s.joints) { const [x, y] = j.head, e = j.side, c = [.9, .7, .24]; d.line(x - e * .16, y + .17, x + e * .06, y + .10, .008, c); d.line(x - e * .15, y + .11, x + e * .05, y + .16, .008, c); d.oval(x - e * .165, y + .172, .015, .015, 0, [.75, .2, .12]); } } },

{ key: 'K', when: '1883', where: 'Paris, one plate, many moments', dance: ['jete', 'leap', 'solo1'], cast: () => [{ x: 0, tail: 0, fat: .9 }],
  main: `
  vec3 pic(vec2 p, vec2 f){
    float g = h1(f + floor(uT * 12.) * 91.), W = hi().x; vec3 c = vec3(.030, .029, .027) + .022 * fbm(p * 1.7) + .02 * (g - .5); Body b = body(p); c = mix(c, vec3(.115, .112, .104) + .05 * (1. - b.v * b.v), ink(b.d) * .9);
    if (p.y < -.035 && p.y > -.115) { float x = p.x / .1; float t = abs(fract(x + .5) - .5) * .1 - .0016; bool big = mod(floor(x + .5), 5.) == 0.; if (p.y > (big ? -.10 : -.07)) c += .55 * ink(t); } c += .5 * line(p.y + .035, .003);
    float dust = smoothstep(.9965, 1., vn(p * 70.)) + smoothstep(.985, 1., vn(vec2(p.x * 260., p.y * 2.))) * .10; c += dust * .5; vec2 u = p / hi(); c *= 1. - .35 * dot(u * .7, u * .7); c += .05 * smoothstep(.72, 1.05, length((p - vec2(0, 1.)) * vec2(.52, .9))); return c * vec3(1.06, 1., .9);
  }`,
  shapes(d, s) { // the recording knows what comes next as well as what came before
    const N = s.x1 > 1.6 ? 15 : 6, step = .2, gap = Math.min(.16, (s.x1 - .2) / N), near = [[16, 18], [18, 20], [1, 4], [4, 7], [12, 0]], chain = [[16, 18], [18, 20], [17, 19], [19, 21], [1, 4], [4, 7], [2, 5], [5, 8], [12, 0], [16, 17], [1, 2]], sub = s.beat - Math.floor(s.beat / step) * step;
    for (let i = -N; i <= N; i++) { const ago = i * step + (i ? sub : 0), P = i ? s.dance.at(ago) : s.dance.P, x = i ? -(i + sub / step) * gap : 0, a = i ? .3 + .6 * (1 - Math.abs(i) / (N + 1)) : 1, c = [1, .98, .93], q = j => [x + P[j * 3] * 6 / (6 - P[j * 3 + 2]), P[j * 3 + 1] * 6 / (6 - P[j * 3 + 2])];
      for (const [u, v] of i ? near : chain) { const A = q(u), B = q(v); d.line(A[0], A[1], B[0], B[1], i ? .0048 : .011, c, a * (v > 15 || u > 15 || i === 0 ? 1 : .8)); }
      for (const j of i ? [16, 18, 20, 1, 4, 7] : [18, 19, 20, 21, 4, 5, 7, 8, 16, 17, 1, 2]) { const A = q(j); d.oval(A[0], A[1], i ? .0085 : .016, i ? .0085 : .016, 0, c, Math.min(1, a * 1.3)); } const h = q(39); d.ring(h[0], h[1], i ? .055 : .085, i ? .068 : .1, 0, c, i ? .0022 : .005, a); } } },

{ key: 'L', when: '1886', where: 'an island in the Seine', dance: ['balance', 'swing', 'kick'], cast: w => [{ x: 0, skirt: .9, fat: 1 }], margin: .3,
  scene: `
  vec3 look(vec2 p, float r){
    float W = hi().x, shade = 0.; vec3 c; float bank = .50 - .18 * p.x / W, far = 1.22 + .02 * sin(p.x * 7.);
    if (p.y > far) { c = mix(hex(0xfbe6b8), hex(0x8fbfe8), smoothstep(far, hi().y, p.y)); if (p.y < far + .16 * fbm(vec2(p.x * 2.4, 1.)) + .06) c = hex(0x5d8a4a); float cl = fbm(p * vec2(1.4, 3.) + vec2(uT * .01, 0)); c = mix(c, hex(0xfff2dc), smoothstep(.55, .7, cl) * step(far + .2, p.y)); }
    else if (p.y > bank) { c = mix(hex(0x3f7fc4), hex(0x9fd0e8), smoothstep(bank, far, p.y)); c = mix(c, hex(0xfff0c0), step(.62, vn(vec2(p.x * 7. + uT * .4, p.y * 46.)))); for (int i = 0; i < 3; i++) { vec2 q = p - vec2(mod(float(i) * 1.7 + uT * (.03 + .01 * float(i)) + W, 2. * W + .8) - W - .4, .82 + .13 * float(i)); float s = .8 - .16 * float(i); q /= s; if (q.x > 0. && q.y > 0. && q.x < .20 * (1. - q.y / .42) || q.x < 0. && q.y > .03 && -q.x < .11 * (1. - q.y / .34)) c = hex(0xfffaf0); if (abs(q.x) < .2 - q.y * -.6 && q.y < 0. && q.y > -.035) c = hex(0x7a3a2c); } }
    else { c = mix(hex(0x86b23a), hex(0xb9cf4c), vn(p * 2.4)); float tree = fbm(p * vec2(1.3, 3.4) + 4.); c = mix(c, hex(0x2f6a3a), smoothstep(.5, .56, tree) * .92); }
    if (p.x < -W * .62 + .07 * sin(p.y * 3.) && p.x > -W * .62 - .10 + .05 * sin(p.y * 3.) && p.y > .22) c = mix(hex(0x5c3a5a), hex(0xb0703c), smoothstep(-.1, .0, p.x + W * .62)); if (p.y > 1.62 + .22 * fbm(p * 2.2) + .5 * smoothstep(-W * .1, W * .5, p.x)) c = mix(hex(0x2c6a3c), hex(0x7ea83a), vn(p * 6.));
    vec2 sp = vec2(p.x - uJ[0].x - (p.y - .02) * -2.2, p.y); if (p.y < .12 && length((p - vec2(uJ[0].x + .28, .02)) * vec2(1., 5.)) < .42) c = hex(0x2b5b52);
    Body b = body(p); int k = kind(b.part); if (b.d < 0.) { float l = .5 - .5 * b.v; vec3 lit, dk; if (k == 8) { lit = hex(0xf2603c); dk = hex(0x7a2a6c); l = .5 + .5 * sin(b.v * 13.); } else if (k == 3 || b.part == 11 || b.part == 16) { lit = hex(0xf6e9e0); dk = hex(0x8a8ad0); if (k == 3) l = .5 - (p.x - chest().x) * 5.; } else if (hairy(b)) { lit = hex(0xe89a30); dk = hex(0x5a2a3a); } else if (k == 7) { lit = hex(0x3a3a7a); dk = hex(0x1a1a3a); } else { lit = hex(0xffd2a4); dk = hex(0xc0708c); } c = mix(dk, lit, smoothstep(.2, .8, l + (r - .5) * .5)); }
    else c = mix(c, c * vec3(.62, .66, 1.05), smoothstep(.06, .0, b.d) * .5); return c;
  }
  void scene(vec2 p, out vec4 a, out vec4 b){ a = vec4(look(p, .5), 1); b = a; }`,
  main: `
  vec3 pic(vec2 p, vec2 f){
    vec3 c = hex(0xe8dcc0); float S = max(.0200, 6.2 * px());
    for (int l = 0; l < 3; l++) { vec2 g = p / S + vec2(.37, .61) * float(l), i0 = floor(g); vec2 fr = g - i0; vec2 o = vec2(fr.x < .5 ? -1. : 0., fr.y < .5 ? -1. : 0.);
      for (int j = 0; j < 4; j++) { vec2 i = i0 + o + vec2(j & 1, j >> 1); vec3 r = h3(i + float(l) * 57.); vec2 m = i + .5 + (r.xy - .5) * .75; float d = length(g - m) - (.40 + .16 * r.z); if (d < .1) { vec3 k = s0((m - vec2(.37, .61) * float(l)) * S).rgb; float y = dot(k, vec3(.3, .59, .11)); vec3 split = mix(vec3(y), k, 1.22) * .97; split += r.y < .17 ? vec3(.26, .07, -.16) : r.y < .36 ? vec3(-.17, -.05, .24) : r.y < .46 ? vec3(.16, .13, .10) : (r.zxy - .5) * .2; c = mix(c, clamp(split, 0., 1.), ink(d * S) * .96); } } }
    return c;
  }` },

{ key: 'M', when: '1889', where: 'Saint-Rémy, not sleeping', dance: ['leap', 'jete', 'battle'], cast: () => [{ x: 0, skirt: .8, fat: 1.08 }], margin: .3,
  scene: `
  vec2 flow(vec2 p, out float swirl){ float W = hi().x; vec2 v = vec2(1., .16 * sin(p.x * 1.6 + 1.)); swirl = 0.; for (int i = 0; i < 4; i++) { vec2 c = i == 0 ? vec2(-W * .32, 1.62) : i == 1 ? vec2(W * .22, 1.30) : i == 2 ? vec2(W * .80, 2.02) : vec2(-W * .82, 1.75); float R = i == 0 ? .42 : i == 1 ? .30 : i == 2 ? .34 : .22; vec2 q = p - c; float r = length(q), k = exp(-r * r / (R * R)) * 3.4; v += vec2(-q.y, q.x) / max(r, .02) * k * (i == 1 ? -1. : 1.); swirl += exp(-r * r / (R * R * .5)); } return normalize(v); }
  vec3 look(vec2 p, float r, out vec2 d){
    float s, W = hi().x; d = flow(p, s); vec3 c = mix(hex(0x1c3f8c), hex(0x3f7fc0), smoothstep(.2, .8, fbm(p * 2. + d * .3))); float band = sin(dot(p, vec2(-d.y, d.x)) * 30.); c = mix(c, r < .5 ? hex(0x9fc8d8) : hex(0x16306c), smoothstep(.2, 1., band) * .6); c = mix(c, hex(0xe8e4a0), smoothstep(.75, 1., s) * .5);
    for (int i = 0; i < 9; i++) { vec2 m = i == 0 ? vec2(W * .80, 2.02) : vec2((h1(vec2(i, 5)) * 2. - 1.) * W, 1.22 + 1.0 * h1(vec2(i, 6))); float R = i == 0 ? .15 : .035 + .035 * h1(vec2(i, 7)); R *= 1. + .12 * sin(uBeat * PI * .5 + float(i)); vec2 q = p - m; float l = length(q); if (l < R * 3.) { d = vec2(-q.y, q.x) / max(l, .001); float ring = .5 + .5 * sin(l / R * 7.); c = mix(c, l < R ? (r < .6 ? hex(0xf8c820) : hex(0xf8f0a8)) : mix(hex(0xe8dc70), hex(0x7fb8b0), ring), smoothstep(3., 1.4, l / R)); } }
    float hill = .62 + .22 * sin(p.x * 1.4 + 2.) + .08 * sin(p.x * 4.); if (p.y < hill) { d = normalize(vec2(1., .3 * cos(p.x * 1.4 + 2.) + .4 * sin(p.x * 9. + p.y * 5.))); c = r < .3 ? hex(0x5c8ca0) : r < .7 ? hex(0x1f3f70) : hex(0x14264c); } if (p.y < .30 + .05 * sin(p.x * 3.)) { d = normalize(vec2(1., .5 * sin(p.x * 6.) + .2)); c = r < .35 ? hex(0xd8b030) : r < .65 ? hex(0xa87c20) : r < .85 ? hex(0x5c7a30) : hex(0xf0d868); }
    float cx = -W * .70; float cy = p.y / 2.25, w = .24 * pow(max(0., 1. - cy), .7) * (1. + .25 * sin(p.y * 9.)); float q = p.x - cx - .05 * sin(p.y * 5.); if (abs(q) < w) { d = normalize(vec2(.35 * sin(p.y * 9. + q * 20.) - q * 1.5, 1.)); c = r < .4 ? hex(0x14301c) : r < .75 ? hex(0x28502c) : r < .9 ? hex(0x6a5a24) : hex(0x101c1c); }
    Body b = body(p); int k = kind(b.part); if (b.d < 0.) { d = b.dir; if (d.y < 0.) d = -d; float l = b.v * .5 + .5; if (k == 8) { d = b.dir; float f2 = sin(b.v * 12. + b.u * 3.); c = f2 > .3 ? (r < .5 ? hex(0xf6a01c) : hex(0xf8d040)) : r < .5 ? hex(0xd8481c) : hex(0xa82c1c); } else if (k == 3) { d = normalize(vec2(.3, 1.)); c = r < .5 ? hex(0x2f8c6c) : r < .8 ? hex(0x8cc890) : hex(0x145044); } else if (hairy(b)) { c = r < .5 ? hex(0xd8541c) : r < .8 ? hex(0x8c2c14) : hex(0xf09030); d = normalize(b.dir + .4 * vec2(sin(b.u * 8.), 0)); } else if (k == 7) c = hex(0x5c1c14); else { c = r < .4 ? hex(0xf8d8a0) : r < .7 ? hex(0xe8a868) : l > .6 ? hex(0x88a070) : hex(0xfae8c0); } if (b.e < .010 || b.d > -.007) c = hex(0x101a34); }
    return c;
  }
  void scene(vec2 p, out vec4 a, out vec4 b){ vec2 d; vec3 dark = look(p, .85, d); a = vec4(look(p, .3, d), 1); b = vec4(dark, atan(d.y, d.x)); }`,
  main: `
  vec3 pic(vec2 p, vec2 f){
    // Strokes from the top one down, until nothing underneath can show.
    vec3 c = vec3(0); float ht = 0., lit = 0., seen = 1.;
    for (int n = 0; n < 18; n++) { int l = 2 - n / 9; float S = l == 1 ? .054 : .036, fl = float(l); vec2 i = floor(p / S + fl * 17.3) + vec2(1 - n % 3, 1 - n / 3 % 3); vec3 r = h3(i + fl * 31.); float life = fract(r.z + uBeat / 8.); vec2 m = (i + .5 + (r.xy - .5) * .8 - fl * 17.3) * S; vec4 kb = s1(m); vec2 d = vec2(cos(kb.a), sin(kb.a)), q = p - m - d * (life - .5) * S * .7; float al = dot(q, d); q = vec2(al, dot(q, vec2(-d.y, d.x)) + 6. * al * al * (r.y - .5));
      vec2 h = vec2(.92, .21) * S * (.8 + .5 * r.y); float e = length(vec2(max(abs(q.x) - h.x, 0.), q.y)) - h.y; if (e > .002) continue; float br = vn(vec2(q.y / h.y * 3.5 + r.x * 90., q.x / S * 1.2)), a = smoothstep(.002, -.002, e + .004 * br) * smoothstep(0., .15, life) * smoothstep(1., .85, life) * seen; if (a < .01) continue;
      vec3 k = mix(s0(m).rgb, kb.rgb, r.x < .55 ? r.x * .5 : .6 + .4 * r.y); c += a * k * (.90 + .22 * r.y); ht += a * (1. - pow(abs(q.y) / h.y, 2.) * .6 + .55 * (br - .5)); lit += a * clamp((q.y / h.y * -d.x + q.x / h.x * -d.y * .3) * .5 + (br - .5) * .9, -1., 1.); seen -= a; if (seen < .02) break; }
    c += seen * mix(s0(p).rgb, hex(0x141f40), .5); return c * (1. + .30 * lit) + vec3(.10, .10, .08) * smoothstep(.35, .9, lit) * ht;
  }` },
];
