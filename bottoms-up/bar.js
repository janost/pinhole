// The bar: one tumbler on a counter, four in the morning. Everything in it is analytic (cones, planes and
// painted, defocused walls) so refraction is exact and cheap. Caustics are four million real photons
// traced from the lamp through the same glass and counted where they land.
BU.bar = (g) => {
  const { gl } = g;
  const { NOISE } = BU.crystals(g);

  const GLASS = `
  const float GH = 1.5, GB = .25, GL = .05;            // height, inside floor, depth of what is left in it
  const vec2 GO = vec2(.68, .08), GI = vec2(.537, .132); // outer and inner radius = x + y*height
  float outerR(float y){ return GO.x + GO.y*y; }
  float innerR(float y){ return GI.x + GI.y*y; }
  float ripple = 0.; // blown glass is never quite round; photons see a little more of that than the eye does
  int medium(vec3 p){
    float r = length(p.xz);
    if (p.y < 0. || p.y > GH || r > outerR(p.y)) return 0;
    if (p.y > GB && r < innerR(p.y)) return p.y < GB+GL ? 2 : 0;
    return 1;
  }
  void cone(vec3 o, vec3 d, vec2 k, float y0, float y1, float id, inout float t, inout vec3 n, inout float hit){
    float e = k.x + k.y*o.y, f = k.y*d.y;
    float A = dot(d.xz,d.xz) - f*f, B = dot(o.xz,d.xz) - e*f, C = dot(o.xz,o.xz) - e*e, D = B*B - A*C;
    if (D < 0.) return;
    D = sqrt(D);
    float s = (-B-D)/A, y = o.y + s*d.y;
    if (s < 1e-4 || y < y0 || y > y1) { s = (-B+D)/A; y = o.y + s*d.y; }
    if (s > 1e-4 && s < t && y >= y0 && y <= y1) { t = s; vec3 p = o + s*d; n = normalize(vec3(p.x, -k.y*(k.x+k.y*y), p.z)); hit = id; }
  }
  void disc(vec3 o, vec3 d, float h, float r0, float r1, float id, inout float t, inout vec3 n, inout float hit){
    float s = (h - o.y)/d.y; if (s < 1e-4 || s >= t) return;
    vec2 q = o.xz + s*d.xz; float r = dot(q,q);
    if (r >= r0*r0 && r <= r1*r1) { t = s; n = vec3(0.,1.,0.); hit = id; }
  }
  // Nearest boundary of the glass. The outside is cut in flutes and the rim is rounded; both only bend the normal.
  float boundary(vec3 o, vec3 d, out vec3 n){
    float t = 1e5, hit = 0.; n = vec3(0.,1.,0.);
    cone(o, d, GO, 0., GH, 1., t, n, hit);
    cone(o, d, GI, GB, GH, 2., t, n, hit);
    disc(o, d, 0., 0., GO.x, 3., t, n, hit);
    disc(o, d, GH, innerR(GH), outerR(GH), 4., t, n, hit);
    disc(o, d, GB, 0., innerR(GB), 5., t, n, hit);
    disc(o, d, GB+GL, 0., innerR(GB+GL), 6., t, n, hit);
    if (hit == 0.) return -1.;
    vec3 p = o + t*d; vec2 r = normalize(p.xz);
    if (hit == 1.) {
      float a = atan(p.z, p.x)*15./6.28318, f = fract(a) - .5, m = smoothstep(.1,.16,p.y)*smoothstep(.98,.86,p.y);
      float b = -(f + 1.1*f*f*f)*.62*m + ripple*(.6*sin(a*2.1+p.y*5.) + .4*sin(a*4.7-p.y*9.)); n.xz = mat2(cos(b), sin(b), -sin(b), cos(b))*n.xz;
      n.y += .5*smoothstep(.06,.0,.92-p.y)*step(p.y,.92) + ripple*.7*sin(p.y*17.+a*1.3);
      n = normalize(n);
    }
    if (hit == 2. && ripple > 0.) { float a = atan(p.z,p.x); n = normalize(n + ripple*vec3(sin(a*7.+p.y*8.), .8*sin(p.y*13.+a*3.), cos(a*5.-p.y*6.))*.5); }
    if (hit == 5. && ripple > 0.) n = normalize(n + ripple*vec3(sin(p.x*21.+p.z*5.), 0., cos(p.z*19.-p.x*7.))*.6);
    float rim = smoothstep(GH-.045, GH, p.y);
    if (hit < 3.) n = normalize(mix(n, vec3(0.,1.,0.), .75*rim*rim));
    if (hit == 4.) { float w = (length(p.xz) - innerR(GH))/(outerR(GH)-innerR(GH))*2.-1.; n = normalize(vec3(r.x*w*.9, 1., r.y*w*.9)); }
    if (hit == 6.) { float w = smoothstep(innerR(GB)-.10, innerR(GB), length(p.xz)); n = normalize(vec3(-r.x*w, 1., -r.y*w)); }
    return t;
  }
  float schlick(float c, float a, float b){ float r = (a-b)/(a+b); r *= r; return r + (1.-r)*pow(clamp(1.-c,0.,1.),5.); }
  const vec3 LAMP = vec3(-3.1, 2.9, -3.5);`;

  // ---- photons -------------------------------------------------------------------------------------------------
  const photons = g.program(`in vec3 vE; out vec4 o; void main(){ o = vec4(vE, 0.); }`, `${GLASS}
  uniform vec3 uTint; uniform float uSide; uniform int uSalt; out vec3 vE;
  float h1(uint n){ n = (n<<13u)^n; n = n*(n*n*15731u+789221u)+1376312589u; return float(n&0x7fffffffu)/2147483647.; }
  void main(){
    ripple = .11;
    int ch = gl_VertexID%3, i = gl_VertexID/3, side = int(uSide);
    vec2 cell = vec2(i%side, i/side); i += uSalt*side*side;
    vec2 q = (cell + vec2(h1(uint(i)), h1(uint(i)+7777777u)))/uSide*2.-1.;
    vec3 L = LAMP + .05*(vec3(h1(uint(i)+1u), h1(uint(i)+2u), h1(uint(i)+3u))-.5);
    vec3 c = vec3(0.,.75,0.), f = normalize(c-L), r = normalize(cross(f, vec3(0.,1.,0.))), u = cross(r,f);
    vec3 d = normalize(c + (r*q.x + u*q.y)*1.2 - L), o = L;
    float ior = 1.47 + .035*float(ch), e = 1.; bool touched = false, dead = false; vec3 tint = uTint;
    for (int k=0;k<10;k++){
      vec3 n; float t = boundary(o, d, n);
      if (t < 0.) break;
      touched = true;
      vec3 p = o + t*d; int a = medium(o + d*min(t*.5,1e-3)), b = medium(p + d*1e-3);
      if (a == 2) e *= exp(-t*26.*(1.-tint[ch]));
      if (a == 1) e *= exp(-t*.12);
      if (p.y < 1e-3 && d.y < 0.) { o = p; d = vec3(0.,-1.,0.); break; }
      if (a != b) {
        float n1 = a==0?1.:a==1?ior:1.34, n2 = b==0?1.:b==1?ior:1.34;
        if (dot(n,d) > 0.) n = -n;
        vec3 w = refract(d, n, n1/n2);
        if (w == vec3(0.)) d = reflect(d, n); else { e *= 1.-schlick(-dot(n,d), n1, n2); d = w; }
      }
      o = p + d*2e-4;
      if (k == 9) dead = true;
    }
    if (d.y > -.02) dead = true;
    vec3 land = o + d*(max(o.y,0.)/max(-d.y,.02));
    if (abs(land.x) > 3. || abs(land.z) > 3.) dead = true;
    vE = vec3(0.); vE[ch] = e * (2.4*2.4/(uSide*uSide*16.)) / (36./(768.*768.));
    gl_Position = (dead || !touched) ? vec4(9.,9.,9.,1.) : vec4(land.x/3., land.z/3., 0., 1.);
    gl_PointSize = 1.;
  }`);

  // Lightmap: rgb = caustics (denoised a little where they are thin), a = how much of the lamp a point can see.
  const lightmap = g.program(`${GLASS} uniform sampler2D uRaw; in vec2 vUv; out vec4 o;
  void main(){
    vec3 p = vec3(vUv.x*6.-3., 0., vUv.y*6.-3.); float v = 0.;
    for (int i=0;i<24;i++){ float a = float(i)*2.4, r = sqrt((float(i)+.5)/24.)*.16;
      vec3 d = normalize(LAMP + vec3(cos(a)*r, 0., sin(a)*r) - p), n; float t = 1e5, h = 0.;
      cone(p, d, GO, 0., GH, 1., t, n, h); v += h == 0. ? 1. : 0.; }
    v = length(p.xz) < GO.x ? 0. : v/24.;
    vec3 a = texture(uRaw, vUv).rgb, b = vec3(0.);
    for (int i=0;i<16;i++){ float k = float(i)*2.4, r = sqrt((float(i)+.5)/16.)*2.6; b += texture(uRaw, vUv + vec2(cos(k),sin(k))*r/768.).rgb; }
    b /= 16.;
    o = vec4(mix(b, a, smoothstep(.6,3.,b)), v);
  }`);

  // ---- painted surroundings ------------------------------------------------------------------------------------
  const defocus = g.program(`uniform sampler2D uBase, uLights; uniform float uRadius; in vec2 vUv; out vec4 o;
  void main(){
    vec2 px = 1./vec2(textureSize(uBase,0)); vec3 c = vec3(0.);
    for (int i=0;i<150;i++){ float a = float(i)*2.39996, r = sqrt((float(i)+.5)/150.)*uRadius; vec2 q = vUv + vec2(cos(a),sin(a))*r*px;
      c += textureLod(uBase,q,1.).rgb*1.25 + textureLod(uLights,q,1.).rgb*26.; }
    o = vec4(c/150., 1.);
  }`);

  const wood = g.program(`${NOISE} uniform float uRings; uniform int uSalt; in vec2 vUv; out vec4 o;
  void main(){
    vec2 p = vUv*8.-4.;
    float warp = fbm(vUv, 5, 3)*.5;
    float grain = fbm(vec2(vUv.x*.12 + warp*.02, vUv.y + warp*.05), 64, 11), fine = vnoise(vec2(vUv.x*.06, vUv.y+warp*.05), 512, 21);
    float tone = .35 + .8*grain + .25*(fine-.5);
    float smear = fbm(vUv, 9, 40);
    float rings = 0.;
    for (float i=0.; i<uRings; i++){ // one more every round
      vec2 c = vec2(hash(ivec2(int(i),1),uSalt), hash(ivec2(int(i),2),uSalt))*vec2(5.6,3.)-vec2(2.8,1.1);
      float d = length(p-c)-.70, a = atan(p.y-c.y,p.x-c.x);
      rings += smoothstep(.035,.0,abs(d))*smoothstep(.25,.6,vnoise(vec2(a/6.2832+.5, i*.1), 5, int(i)+70));
    }
    float scratch = 0.;
    for (int i=0;i<26;i++){ vec3 h = hash3(ivec2(i,5), 9); vec2 c = h.xy*8.-4.; float a = h.z*3.1+.2; vec2 q = mat2(cos(a),-sin(a),sin(a),cos(a))*(p-c); scratch += smoothstep(.006,.0,abs(q.y+.06*q.x*q.x))*smoothstep(1.2,.2,abs(q.x)); }
    o = vec4(tone, smear, rings, scratch);
  }`);

  // Everything one round of the bar needs, in slices small enough to hide between frames. Yields 'wait' while
  // the painter is still busy.
  function* dress(round) {
    const drink = BU.menu[round % BU.menu.length];
    BU.paint.order(round);
    let art; while (!(art = BU.paint.collect(round))) yield 'wait';
    const base = g.image(art.base); yield;
    const lights = g.image(art.lights); yield;
    const sign = g.image(art.sign, { linear: true }), tab = g.image(art.tab); yield;
    for (const k of ['base', 'lights', 'sign', 'tab']) art[k].close();
    const wall = g.target(2048, 1024, { format: 'r11', mips: true });
    yield* g.strips(defocus, wall, { uBase: base, uLights: lights, uRadius: 15 }, 16); wall.mip(); base.free(); lights.free(); yield;
    const raw = g.target(768, 768, {}), side = 300;
    for (let i = 0; i < 16; i++) { g.pass(photons, raw, { uTint: drink.tint, uSide: side, uSalt: i }, { count: side * side * 3, points: true, add: true, clear: i === 0 }); yield; }
    const light = g.target(1024, 1024, { mips: true });
    yield* g.strips(lightmap, light, { uRaw: raw }, 4); light.mip(); raw.free(); yield;
    const counter = g.target(1024, 1024, { mips: true, format: 'rgba8', aniso: 8 });
    yield* g.strips(wood, counter, { uRings: Math.min(round, 9), uSalt: 77 }, 4); counter.mip();
    return { wall, sign, tab, light, counter, free() { [wall, sign, tab, light, counter].forEach((t) => t.free()); } };
  }

  // ---- the shot ------------------------------------------------------------------------------------------------
  const scene = g.program(`${GLASS}
  uniform sampler2D uWall, uSign, uTab, uLight, uCounter, uPool;
  uniform vec3 uEye, uRight, uUp, uFwd, uNeon, uNeon2, uTint; uniform vec2 uView, uHum, uJit; uniform float uTilt, uWorn, uFlip, uSpecs, uTime, uPoolK;
  in vec2 vUv; out vec4 o;

  vec3 env(vec3 p, vec3 d, float lod){
    vec3 c = vec3(.010,.007,.006)*(1.+d.y);
    if (d.z < -.03) {
      float t = (-6.-p.z)/d.z; vec2 q = p.xy + t*d.xy;
      vec2 uv = (q - vec2(-9.,-1.2))/vec2(18.,9.);
      vec2 e = smoothstep(vec2(0.), vec2(.04), uv)*smoothstep(vec2(1.), vec2(.96), uv);
      c += textureLod(uWall, uv, lod).rgb*e.x*e.y;
      vec2 s = (q - vec2(-4.,1.2))/vec2(8.,4.);
      vec3 n = textureLod(uSign, clamp(s,0.,1.), max(lod-.6,0.)).rgb;
      vec2 w = smoothstep(vec2(0.),vec2(.06),s)*smoothstep(vec2(1.),vec2(.94),s); n *= w.x*w.y;
      c += uHum.x*(uNeon*(n.g*n.g*1.7 + n.r*5.) + n.r*n.r*vec3(2.2)) + uHum.y*(uNeon2*(n.b*n.b*5.) + n.b*n.b*n.b*vec3(1.3));
      float r2 = dot(q-vec2(0.,3.4), q-vec2(0.,3.4)); c += c*uNeon*uHum.x*2.2*exp(-r2*.09);
    }
    // Pendant lamps over the counter. On a wide screen you only see them reflected.
    vec3 L[3]; L[0] = vec3(-2.6,4.4,2.6); L[1] = vec3(1.1,4.8,1.2); L[2] = vec3(3.4,4.2,3.4);
    float soft = .0004 + .004*lod;
    for (int i=0;i<3;i++){ float a = 1.-dot(normalize(L[i]-p), d); c += vec3(9.,5.6,2.9)*smoothstep(.0045+soft,.0045-min(soft,.0044),a); c += vec3(.5,.28,.12)*exp(-a*28.); }
    return c;
  }

  vec3 residue(vec3 p, vec3 d, float lod){
    vec2 q = p.xz/innerR(GB+GL);
    float r = length(q), ring = smoothstep(.80,1.,r);
    vec3 c = textureLod(uPool, vec2(q.x,-q.y)*.5+.5, lod).rgb;
    vec3 dull = uTint*(.16+.22*uTint)*(1.+.3*r);           // without the glasses it is just a stain
    c = mix(dull, c*1.25 + uTint*.02, uWorn);
    return c*(1.-.75*ring) + ring*uTint*uTint*.28;
  }

  // Follows one ray through the tumbler. Leaves o,d at the exit; returns what was picked up on the way.
  vec3 through(inout vec3 p, inout vec3 d, inout vec3 thr, int events){
    vec3 sum = vec3(0.);
    for (int k=0;k<events;k++){
      vec3 n; float t = boundary(p, d, n);
      if (t < 0.) break;
      vec3 h = p + t*d; int a = medium(p + d*min(t*.5,1e-3)), b = medium(h + d*1e-3);
      float fuzz = clamp(float(k)*.45-.6, 0., 2.5);       // rays that have bounced a lot spread; blur what they see
      if (a == 1) thr *= exp(-t*vec3(.20,.10,.13));
      if (a == b) { p = h + d*2e-4; continue; }
      if (dot(n,d) > 0.) n = -n;
      if (a == 2 || b == 2) { // the dregs: mostly opaque, a little gloss
        float f = b == 2 && a == 0 ? schlick(-dot(n,d), 1., 1.34) : 0.;
        sum += thr*(residue(h, d, fuzz)*(1.-f) + (f > 0. ? env(h, reflect(d,n), 1.)*f : vec3(0.)));
        thr *= .10;
        if (a == 0) { thr = vec3(0.); break; }
      }
      float n1 = a==0?1.:a==1?1.5:1.34, n2 = b==0?1.:b==1?1.5:1.34;
      vec3 w = refract(d, n, n1/n2);
      if (w == vec3(0.)) d = reflect(d, n);
      else {
        float f = schlick(-dot(n,d), n1, n2);
        if (a == 0) sum += thr*f*env(h, reflect(d,n), fuzz);
        thr *= 1.-f; d = w;
      }
      p = h + d*2e-4;
      if (max(thr.r, max(thr.g,thr.b)) < .02) break;
    }
    return sum;
  }

  // Bare lit surface at y = 0: lamp, caustics, neon spill, and the paper tab.
  vec3 counterLit(vec3 p, float lod, out float gloss, out float rough){
    vec4 w = textureLod(uCounter, vec2(p.x, p.z)/8.+.5, lod);
    vec3 albedo = mix(vec3(.010,.0045,.003), vec3(.105,.045,.022), clamp(w.x*w.x*w.x,0.,1.));
    gloss = 1. - .35*w.z - .3*w.w; rough = .9 + 1.4*w.y + 1.5*w.z;
    albedo *= 1. + .8*w.w;
    vec3 L = LAMP - p; float d2 = dot(L,L), cosA = L.y/sqrt(d2);
    vec4 m = vec4(0.,0.,0.,1.); vec2 mu = vec2(p.x,p.z)/6.+.5;
    if (all(greaterThan(mu,vec2(0.))) && all(lessThan(mu,vec2(1.)))) m = textureLod(uLight, mu, lod);
    float edge = smoothstep(4.2, 1.2, length(p.xz-vec2(.2,.3)));
    vec3 lamp = vec3(1.,.74,.48)*46.*cosA/d2*edge;
    vec3 E = lamp*(m.a + m.rgb*3.4);
    vec3 S = vec3(0.,3.4,-6.)-p; float s2 = dot(S,S); float shade = 1.-.75*smoothstep(1.35,.6,length(p.xz-vec2(0.,.35)));
    E += uNeon*uHum.x*26.*S.y/pow(s2,1.5)*1.1*shade + vec3(.030,.018,.012);
    // The tab.
    vec2 q = p.xz - vec2(1.62,.62); float a = -.24; q = mat2(cos(a),sin(a),-sin(a),cos(a))*q; vec2 hs = vec2(.40,.80);
    vec2 e = abs(q)-hs; float sd = length(max(e,0.))+min(max(e.x,e.y),0.);
    E *= 1.-.6*smoothstep(.09,.0,length(max(abs(q-vec2(.03,.035))-hs,0.)))*step(0.,sd);
    if (sd < 0.) {
      vec3 ink = textureLod(uTab, vec2(q.x,-q.y)/hs*.5+.5, max(lod-.5,0.)).rgb;
      float curl = 1.+.18*sin(q.y*2.1+.6)-.3*smoothstep(.62,.8,q.y);
      albedo = ink*vec3(.80,.77,.70)*curl; gloss = .04; rough = 5.;
    }
    if (uSpecs > 0.) { vec2 s = (p.xz-vec2(-1.40,1.10)); E *= 1.-.55*uSpecs*exp(-dot(s*vec2(1.1,1.9),s*vec2(1.1,1.9))*2.2); }
    return albedo*E;
  }
  // Reflection off lacquer, split into its two polarisations. The glasses pass one of them, depending on how you hold your head.
  float glare(float c){
    float s = sqrt(1.-c*c)/1.5, ct = sqrt(1.-s*s);
    float rs = (c-1.5*ct)/(c+1.5*ct), rp = (ct-1.5*c)/(ct+1.5*c); rs *= rs; rp *= rp;
    float a = sin(uTilt); a *= a;
    return mix(.5*(rs+rp), mix(rp, rs, a), uWorn);
  }
  bool onCounter(vec3 p, vec3 d, out vec3 h){ if (d.y >= -1e-4) return false; h = p - d*(p.y/d.y); return h.z > -2.5 && h.z < 7. && abs(h.x) < 14.; }

  vec3 look(vec2 s, out bool inGlass){
    s.x *= uFlip;
    vec3 d = normalize(uFwd + s.x*uRight + s.y*uUp), p = uEye, thr = vec3(1.), col = vec3(0.), h, n;
    vec3 e = p; inGlass = boundary(p, d, n) > 0.;
    if (inGlass) col += through(p, d, thr, 11);
    if (max(thr.r,max(thr.g,thr.b)) > .01) {
      if (onCounter(p, d, h)) {
        float gloss, rough, dist = length(h-e), c = -d.y;
        float lod = max(0., log2(dist*uView.y*.45/max(c,.15)) + (inGlass?.8:0.));
        vec3 lit = counterLit(h, lod, gloss, rough);
        vec3 r = reflect(d, vec3(0.,1.,0.)), rp = h + vec3(0.,1e-3,0.), rthr = vec3(1.), spec = vec3(0.), q;
        float f = glare(c)*gloss;
        if (!inGlass && boundary(rp, r, q) > 0.) { spec = through(rp, r, rthr, 7); }
        if (r.y > 0.) { float k = rough; spec += rthr*(env(rp, r, k)*.5 + env(rp, normalize(r+vec3(0.,.035*k,0.)), k+1.)*.25 + env(rp, normalize(r-vec3(0.,.028*k,0.)), k+1.)*.25); }
        else spec += rthr*lit;
        col += thr*(lit*(1.-f) + spec*f);
      } else col += thr*env(p, d, inGlass ? 1. : 0.);
    }
    return col;
  }
  // 1 where the eye sees the dregs directly, so the dive can hand over to the microscope.
  float seesPool(vec2 s){
    s.x *= uFlip; vec3 d = normalize(uFwd + s.x*uRight + s.y*uUp), n; float t = (GB+GL-uEye.y)/d.y;
    return t > 0. && length((uEye+t*d).xz) < innerR(GB+GL)*.985 && boundary(uEye, d, n) > t-.01 ? 1. : 0.;
  }
  void main(){
    vec2 s = (vUv*2.-1.+uJit)*uView, q = vec2(dFdx(vUv.x), dFdy(vUv.y))*.5*uView;
    bool inGlass, again; vec3 c = look(s-q, inGlass);
    if (inGlass) c = mix(c, look(s+q*vec2(1.,-.4), again), .5); // cut glass is all edges: look twice
    o = vec4(c, seesPool(s));
  }`);

  return { dress, scene };
};
