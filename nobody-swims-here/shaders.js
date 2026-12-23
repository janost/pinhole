// Everything the camera sees. The light on the floor arrives finished from water.js; nothing here adds a picture to it.
const FRAME = GLSL_FIELD + `
uniform vec3 uEye, uSun, uSunCol, uZenith, uHorizon, uGlow, uAmb, uLamp; uniform float uTime, uNight, uCloudy, uStars, uWindows;
uniform vec2 uLean; // where the sun's rays have got to by the time they reach the floor
uniform sampler2D uNoise, uFloor, uSlope, uVol, uGround; uniform highp sampler2DShadow uShadow; uniform mat4 uShadowVP;
#define DECK ${DECK.toFixed(3)}
#define SLICES 12
const vec3 ABSORB = vec3(.36, .070, .034);
const vec3 SCATTER = vec3(.006, .135, .20);
vec4 noi(vec2 p){ return textureLod(uNoise, p, 0.); }
float hash1(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x+q.y)*q.z); }

// ---- the beam that carries the light to the clouds on the last night ----
const float CLOUD_H = 150.;
const vec2 POOL_C = POOL*.5, CLOUD_C = vec2(18., -205.), CLOUD_M = vec2(15.5, 27.);
/** Which part of the pool's light passes through p. Bent on the way so that the picture on the clouds looks square from the ground. */
vec2 beamUV(vec3 p, out float h){
  h = clamp(p.y/CLOUD_H, 0., 1.); vec2 c = mix(POOL_C, CLOUD_C, h), m = mix(vec2(1.), CLOUD_M, h), q = (p.xz - c)/m/POOL;
  float d = 271. - q.y*270.; vec2 w = vec2(q.x*305./sqrt(d*d + 19600.), (atan(140./max(d, 20.)) - .332)/.468 - .5)*vec2(.74, .74);
  q = mix(q, w, h*h); q.y = mix(q.y, -q.y, smoothstep(.0, .25, h)); return q + .5; }
float beamEdge(vec2 uv){ vec2 q = abs(uv - .5)*2.; q *= q; return smoothstep(1., .55, length(q)); }

float cumulus(vec2 p, float cover){
  float n = noi(p).x*.55 + noi(p*2.03 + .3).y*.27 + noi(p*4.1 + .7).x*.13 + noi(p*8.3).z*.07;
  return smoothstep(1. - cover, 1.18 - cover*.75, n);
}
vec3 sky(vec3 d, float sunDisc){
  float y = max(d.y, 0.), s = max(dot(d, uSun), 0.);
  vec3 c = mix(uHorizon, uZenith, 1. - exp(-y*3.6));
  c += uGlow * (pow(s, 6.)*.22 + pow(s, 60.)*.55);
  c += uSunCol * sunDisc * (smoothstep(.99985, .99995, dot(d, uSun))*60. + pow(s, 900.)*1.2);
  if (uStars > .01 && d.y > .02) {
    vec2 q = d.xz/(1. + d.y)*150.; vec2 i = floor(q), f = fract(q) - .5; float h = hash1(i);
    vec2 o = vec2(hash1(i + 7.1), hash1(i + 3.7))*.7 - .35; float tw = .7 + .3*sin(uTime*(1. + 4.*hash1(i + 1.3)) + h*50.);
    c += uStars * tw * step(.80, h) * smoothstep(.13, .0, length(f - o)) * (.10 + pow((h - .80)/.20, 6.)*2.4) * smoothstep(.02, .25, d.y);
  }
  if (uCloudy < .99 && d.y > .004) {
    vec2 p = d.xz/(d.y + .055);
    float a = cumulus(p*.021 + vec2(uTime*.00035, .13), .50) * smoothstep(.004, .06, d.y) * smoothstep(1.2, .25, d.y);
    float b = cumulus(p*.021 + vec2(uTime*.00035, .13) + uSun.xz*.012, .53);
    float wisp = noi(p*vec2(.013, .045) + vec2(uTime*.0002, .0)).y * noi(p*vec2(.05, .16)).x;
    vec3 lit = uSunCol*.34 + uHorizon*.55, dark = mix(uZenith, uHorizon, .75)*.92 + uSunCol*.06;
    c = mix(c, mix(lit, dark, sat(b*.9)), a*.93*(1. - uCloudy));
    c += (uSunCol*.09 + uHorizon*.1) * smoothstep(.32, .75, wisp)*.7 * smoothstep(.05, .4, d.y) * (1. - uCloudy);
  }
  return c;
}
/** The overcast on the last night, lit from below by the pool. */
vec3 overcast(vec3 ro, vec3 d, float soft){
  vec3 c = sky(d, 0.);
  if (uCloudy < .01 || d.y < .012) return c;
  float t = (CLOUD_H - ro.y)/d.y; vec2 p = ro.xz + d.xz*t; vec2 w = vec2(uTime*1.1, uTime*.35);
  vec2 q = (p + w)/900.; vec2 warp = noi(q*1.3).xy - .5;
  float n1 = noi(q + warp*.06).x, n2 = noi(q*3.1 + warp*.13).y, n3 = noi(q*8.7 + warp*.2 + n2*.02).x, n4 = noi(q*23.).z;
  float n = n1*.50 + n2*.31 + n3*.14 + n4*.05, m = .78 + .22*smoothstep(.30, .56, n);
  vec2 g = vec2(noi((p + w + vec2(14, 0))/900.*3.1 + warp*.13).y - n2, noi((p + w + vec2(0, 14))/900.*3.1 + warp*.13).y - n2);
  p += d.xz/d.y * (n - .45)*17.; // the underside is not flat
  float h; vec2 uv = beamUV(vec3(p.x, CLOUD_H, p.y), h); float e = beamEdge(uv);
  float lod = soft + log2(1. + t/420.);
  vec3 L = textureLod(uFloor, uv, lod).rgb*.82 + textureLod(uFloor, uv, lod + 3.).rgb*.25; L = max(L - .16, 0.); L = L*L/(L + 1.5)*e*1.2;
  vec2 far = uv - .5; float halo = exp(-dot(far, far)*4.2), body = .74 + .62*(n - .5) + 1.6*(g.x + g.y);
  vec3 cloud = uHorizon*(.10 + 1.15*n*n) + uZenith*.45;
  cloud += uLamp * vec3(.50, .95, 1.) * (L*max(body, .15)*.95 + halo*.05*(.25 + n));
  c = mix(c, cloud, m*uCloudy * smoothstep(.012, .14, d.y));
  return mix(c, uHorizon, exp(-d.y*14.)*.8);
}
float shade(vec3 p){
  vec4 q = uShadowVP*vec4(p, 1.); vec3 s = q.xyz*.5 + .5; if (any(greaterThan(abs(s - .5), vec3(.499)))) return 1.;
  float r = 0.; for (int i = 0; i < 5; i++) { vec2 o = i == 0 ? vec2(0.) : i == 1 ? vec2(.9, .4) : i == 2 ? vec2(-.4, .9) : i == 3 ? vec2(-.9, -.4) : vec2(.4, -.9); r += texture(uShadow, vec3(s.xy + o/2048., s.z - .0007)); }
  return r/5.;
}

// ---- the inside of the pool ----
float line(float d, float w, float aa){ return 1. - smoothstep(w - aa, w + aa, abs(d)); }
/** Mosaic. p in metres on the face, aa: footprint of a pixel. */
vec3 mosaic(vec2 p, vec2 size, float isFloor, float aa){
  float T = .10; vec2 c = floor(p/T), f = abs(fract(p/T) - .5)*T; float g = smoothstep(.5*T - .006 - aa, .5*T - .001, max(f.x, f.y)) * smoothstep(.055, .01, aa);
  float r = hash1(c), keep = smoothstep(.13, .03, aa);
  vec3 a = mix(vec3(.74, .90, .90), vec3(.62, .85, .87), r*keep); a = mix(a, vec3(.86, .95, .93), step(.88, r)*keep*.7);
  vec2 e = min(p, size - p); float d = isFloor > .5 ? min(e.x, e.y) : size.y - p.y;
  vec3 navy = vec3(.045, .16, .36), blue = vec3(.10, .42, .62);
  if (isFloor > .5) {
    a = mix(a, blue, line(d - .55, .10, aa)*.8); a = mix(a, navy, line(d - .80, .05, aa)*.85);
    float w = fract((e.x < e.y ? p.y : p.x)/.8) - .5; a = mix(a, blue, line(d - .30 - .10*sin(w*TAU), .045, aa)*.7);
  } else { a = mix(a, navy, line(d - .10, .10, aa)*.9); a = mix(a, blue, line(d - .32, .05, aa)*.8); }
  return a * (1. - .22*g);
}
vec3 tap(sampler2D t, vec2 uv, float lod){ vec2 e = smoothstep(vec2(-.002), vec2(.002), uv)*smoothstep(vec2(1.002), vec2(.998), uv); return textureLod(t, uv, lod).rgb*e.x*e.y; }
/** Light part of the way down: twelve slices, near-uniform at the surface and in focus on the floor. */
float volume(vec2 uv, float k){
  if (any(greaterThan(abs(uv - .5), vec2(.5)))) return 0.;
  float z = clamp(k, 0., 1.)*float(SLICES) - 1., a = floor(z); uv = clamp(uv, vec2(.004, .008), vec2(.996, .992));
  vec2 g = vec2(4., 3.); float r[2];
  for (int i = 0; i < 2; i++) { float s = clamp(a + float(i), 0., 11.); r[i] = textureLod(uVol, (uv + vec2(mod(s, 4.), floor(s/4.)))/g, 0.).x; if (a + float(i) < 0.) r[i] = 1.; }
  return mix(r[0], r[1], z - a);
}
/** Colour of a point on the pool's lining, before the water between it and the eye. */
vec3 lining(vec3 h, vec3 n, float dist, float lod){
  bool fl = n.y > .5; float down = -h.y, k = down/DEPTH; vec2 lean = uLean*k, q = h.xz - lean;
  float aa = dist*.0011*(fl ? 1.6 : 1.4);
  vec3 alb = fl ? mosaic(h.xz, POOL, 1., aa) : mosaic(vec2(abs(n.x) > .5 ? h.z : h.x, h.y + DEPTH), vec2(abs(n.x) > .5 ? POOL.y : POOL.x, DEPTH), 0., aa);
  float sun = shade(vec3(h.x - lean.x, .0, h.z - lean.y)), lamps = 0.;
  vec3 L;
  if (fl) { L = tap(uFloor, q/POOL, lod); }
  else { vec2 uv = q/POOL + n.xz*.012; L = vec3(volume(uv, k)); L *= .18 + 1.5*max(dot(n, -normalize(vec3(uLean.x, -DEPTH, uLean.y))), 0.); }
  L = L*L/(L + .75)*1.25; // the eye adapts to a bright floor: keep the dim parts dim
  if (abs(n.z) > .5) { vec2 q = vec2(mod(h.x, 4.) - 2., h.y + 1.05); float r = length(q); alb = mix(alb, vec3(.55, .60, .60), smoothstep(.21, .20, r)); alb *= 1. - .6*smoothstep(.02, .0, abs(r - .165)); lamps = smoothstep(.165, .10, r); }
  float corner = fl ? smoothstep(0., 1.1, min(min(h.x, POOL.x - h.x), min(h.z, POOL.y - h.z)))*.35 + .65 : mix(.75, 1., 1. - k);
  vec3 lit = uSunCol*L*sun*1.02 + uAmb*.85*corner;
  vec3 a = vec3(.62, 1.9, 2.0)*uLamp;
  lit += a*(fl ? .10 + .16*L : vec3(.26));
  return (alb*lit + lamps*vec3(5., 9., 9.)*uLamp)*exp(-ABSORB*down*1.05)/1.6;
}
vec3 haze(){ return SCATTER*(uSunCol*.20 + uAmb*.75) + vec3(.015, .30, .36)*uLamp*.22; }
bool inBox(vec3 ro, vec3 rd, out vec3 h, out vec3 n, out float t){ // exit point of the pool's box
  vec3 lo = vec3(0., -DEPTH, 0.), hi = vec3(POOL.x, 0., POOL.y), a = (mix(lo, hi, step(0., rd)) - ro)/rd;
  t = min(a.x, min(a.y, a.z)); h = ro + rd*t; n = t == a.x ? vec3(-sign(rd.x), 0, 0) : t == a.y ? vec3(0, -sign(rd.y), 0) : vec3(0, 0, -sign(rd.z)); return t == a.y && rd.y > 0.;
}
/** Slope of the surface: the waves, plus part of the picture's own relief. The full relief would bend the view as much as the light. */
vec2 slopeAt(vec2 xz, float relief){ vec4 s = texture(uSlope, xz/POOL); return (s.zw + s.xy*relief)/FOCAL; }
`;

const S_MESH = gl && program(FRAME + `
  layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; layout(location=3) in vec2 aT;
  uniform mat4 uVP; uniform sampler2D uAO; uniform int uAOW; uniform float uFlip;
  out vec3 vP, vN; out vec2 vT; flat out int vM; out vec3 vC; out float vA;
  void main(){ vP = aP; vN = aN; vC = aC.rgb; vM = int(aC.a + .5); vT = aT; vec2 a = texelFetch(uAO, ivec2(gl_VertexID % uAOW, gl_VertexID / uAOW), 0).xy; vA = a.y > 0. ? .12 + .88*a.x/a.y : 1.;
    gl_Position = uVP*vec4(aP.x, aP.y*uFlip, aP.z, 1.); }`, FRAME + `
  in vec3 vP, vN; in vec2 vT; flat in int vM; in vec3 vC; in float vA; out vec4 o;
  uniform sampler2D uSigns, uDecal; uniform float uFlip;
  void main(){
    if (uFlip < 0. && vP.y < -.02) discard;
    vec3 V = normalize(uEye - vP), n = normalize(vN); if (dot(n, V) < 0.) n = -n;
    vec3 a = vC; float ao = vA, gloss = .0, emit = 0.; float dist = length(uEye - vP);
    if (vM == ${M.PAVING}) {
      vec2 g = vP.xz; float aa = max(fwidth(g.x), fwidth(g.y)); vec2 c = floor(g/1.2), f = abs(fract(g/1.2) - .5)*1.2;
      float r = hash1(c); a = mix(vec3(.80, .66, .50), vec3(.77, .61, .46), r); a = mix(a, vec3(.84, .74, .61), step(.5, fract((c.x + c.y)*.5))*.8);
      vec2 e = max(-g, g - POOL); float d = max(e.x, e.y); // a coral band around the water
      a = mix(a, vec3(.84, .40, .32), line(d - 1.05, .09, aa)); a = mix(a, vec3(.86, .78, .67), step(d, .96));
      a *= .93 + .14*texture(uNoise, g*.31).x; a *= .97 + .06*texture(uNoise, g*2.7).y;
      a *= 1. - .30*smoothstep(.6 - .012 - aa, .6, max(f.x, f.y))*smoothstep(.06, .01, aa);
      vec4 s = texture(uDecal, (g - vec2(-6., -8.))/vec2(32., 26.)); if (g.x > -6. && g.x < 26. && g.y > -8. && g.y < 18.) a = mix(a, s.rgb/max(s.a, .01), s.a*(.86 + .25*texture(uNoise, g*1.1).z));
      vec2 q = (g - vec2(-26., -8.))/vec2(57., 27.5); vec2 l = texture(uGround, q).xy; ao = l.y > 0. ? l.x/l.y : 1.;
      float wet = smoothstep(.62, .3, d + .5*texture(uNoise, g*.17).x)*smoothstep(.45, .7, texture(uNoise, g*.09 + .2).y); a *= 1. - .38*wet; gloss = wet*.5;
    } else if (vM == ${M.COPING}) { float s = abs(vP.x - 10.) - 10. > abs(vP.z - 5.) - 5. ? vP.z : vP.x; float f = abs(fract(s/.5) - .5)*.5; a *= 1. - .25*smoothstep(.243, .249, f)*smoothstep(.05, .01, fwidth(s)); if (vP.y < DECK - .05) a = vec3(.10, .34, .62); gloss = .35;
    } else if (vM == ${M.SIGN}) { a = texture(uSigns, vT).rgb; a *= a; emit = uLamp.x*.32;
    } else if (vM == ${M.METAL}) { gloss = .9;
    } else if (vM == ${M.HOUSE}) {
      if (vT.y > -5.) { vec2 w = vT/vec2(2.1, 2.9); vec2 c = floor(w), f = fract(w) - vec2(.5, .52); float win = step(abs(f.x), .22)*step(abs(f.y), .27)*step(0., vT.y);
        float r = hash1(c*1.7 + floor(vP.zz*.1)); a = mix(a, vec3(.10, .13, .17), win); emit = 0.;
        o.rgb = vec3(1., .62, .26)*win*smoothstep(r - .02, r + .02, uWindows)*(.5 + r)*1.5; } else o.rgb = vec3(0.);
    } else if (vM == ${M.GRASS}) { a *= .8 + .7*texture(uNoise, vP.xz*.004).x; a = mix(a, vec3(.55, .48, .36), smoothstep(4., 1., vP.y)); }
    vec3 em = vM == ${M.HOUSE} ? o.rgb : vec3(0.);
    float nl = max(dot(n, uSun), 0.), sh = vM == ${M.HOUSE} || vM == ${M.GRASS} ? 1. : nl > 0. ? shade(vP + n*.015) : 0.;
    if (vM == ${M.CLOTH}) { float back = max(dot(-n, uSun), 0.); nl = nl*.85 + back*.42*(1. - sh) + .1; }
    vec3 up = mix(vec3(.80, .66, .52)*(uSunCol*uSun.y*.36 + uAmb*.5), uAmb, n.y*.5 + .5);
    // sunlight thrown up off the water
    vec3 b = vec3(0.); if (vP.y > DECK) { vec3 r = vec3(-uSun.x, uSun.y, -uSun.z); vec2 q = (vP.xz - r.xz*vP.y/max(r.y, .2)); vec2 uv = q/POOL; if (all(lessThan(abs(uv - .5), vec2(.5)))) { vec2 e = smoothstep(vec2(0.), vec2(.06, .12), uv)*smoothstep(vec2(1.), vec2(.94, .88), uv); b = (textureLod(uFloor, uv, 1.5).rgb*.5 + .25)*max(dot(n, -r), 0.)*.17*e.x*e.y*uSunCol; }
      vec3 g = vec3(10., 0., 5.) - vP; float gd = length(g); b += uLamp*vec3(.05, .75, .85)*(.25 + .75*max(dot(n, g/gd), 0.))*8.5/(10. + gd*gd*.30)*(.75 + .5*textureLod(uFloor, fract(vP.zy*.05 + vP.x*.04), 5.).x); }
    vec3 c = a*(uSunCol*nl*sh + up*ao + b) + em + a*emit;
    if (gloss > 0.) { vec3 r = reflect(-V, n); float f = mix(.04, 1., pow(1. - max(dot(n, V), 0.), 5.)); vec3 s = sky(r, 0.)*mix(.6, 1., ao); s = r.y < 0. ? mix(a*uAmb, vec3(.3, .6, .65)*uAmb, .5) : s; c = mix(c, s, f*gloss) + uSunCol*pow(max(dot(r, uSun), 0.), 160.)*gloss*sh*3.; if (vM == ${M.METAL}) c = mix(c, s*a, .38); }
    if (dist > 60.) { float f = 1. - exp(-pow(dist/950., 1.3)*1.6); c = mix(c, uHorizon*.92 + uGlow*.05, f*(1. - .55*uNight)); }
    o = vec4(c, 1.);
  }`, 'mesh');

const S_SKY = gl && program(`uniform vec3 uX, uY, uZ; uniform vec2 uTan; out vec3 vD; void main(){ vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); vD = uX*p.x*uTan.x + uY*p.y*uTan.y - uZ; gl_Position = vec4(p, 1., 1.); }`, FRAME + `
  in vec3 vD; out vec4 o; void main(){ vec3 d = normalize(vD); d.y = max(d.y, -.02); o = vec4(uCloudy > .01 ? overcast(uEye, d, .0) : sky(d, 1.), 1.); }`, 'sky');

const S_SEA = gl && program(FRAME + `
  uniform mat4 uVP; out vec3 vP; void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vP = vec3(mix(-4000., 4000., c.x), -2.6, mix(3000., -5000., c.y)); gl_Position = uVP*vec4(vP, 1.); }`, FRAME + `
  in vec3 vP; out vec4 o;
  void main(){
    vec3 v = vP - uEye; float d = length(v); v /= d; vec2 p = vP.xz;
    vec2 n = (noi(p*.011 + uTime*vec2(.006, .004)).xy - .5)*.28 + (noi(p*.037 - uTime*vec2(.009, -.011)).yz - .5)*.55 + (noi(p*.17 + uTime*vec2(.02, .03)).zx - .5)*.4*exp(-d*.006);
    vec3 N = normalize(vec3(n.x*.62, 1., n.y*.62)); N = normalize(mix(N, vec3(0, 1, 0), smoothstep(200., 3000., d)*.75));
    vec3 r = reflect(v, N); r.y = abs(r.y) + .01; r = normalize(r); float f = .02 + .98*pow(1. - max(dot(-v, N), 0.), 5.);
    vec3 deep = vec3(.010, .115, .16)*(uAmb*1.5 + uSunCol*.30); vec3 s = uCloudy > .01 ? overcast(vP, r, 5.5)*.8 : sky(r, 0.);
    vec3 c = mix(deep, s, min(f, .85));
    c += uSunCol*pow(max(dot(r, uSun), 0.), 420.)*7.*smoothstep(-.02, .06, uSun.y);
    float off = max(max(-26. - p.x, p.x - 31.), max(-8.5 - p.y, p.y - 19.5)); vec2 fn = noi(p*.045 + uTime*vec2(.012, .02)).xy; float foam = smoothstep(.0, .06, .07 - abs(fn.x - .5) - max(off, 0.)*.012 - .05*fn.y); c += foam*(uAmb*.5 + uSunCol*.16);
    c = mix(c, uHorizon*.92, 1. - exp(-pow(d/1900., 1.5)));
    o = vec4(c, 1.);
  }`, 'sea');

const S_WATER = gl && program(FRAME + `
  uniform mat4 uVP; out vec3 vP; void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1); vP = vec3(c.x*POOL.x, 0., c.y*POOL.y); gl_Position = uVP*vec4(vP, 1.); }`, FRAME + `
  in vec3 vP; out vec4 o; uniform sampler2D uMirror; uniform vec2 uRes; uniform float uHasMirror;
  void main(){
    vec3 v = vP - uEye; float d = length(v); v /= d;
    vec2 g = slopeAt(vP.xz, .11); vec2 e = min(vP.xz, POOL - vP.xz); g *= smoothstep(-.1, .5, min(e.x, e.y))*.5 + .5;
    vec2 fine = (texture(uNoise, vP.xz*.23 + uTime*vec2(.021, .013)).xy + texture(uNoise, vP.xz*.41 - uTime*vec2(.017, .024)).zw - 1.);
    vec3 N = normalize(vec3(-g.x*.62 - fine.x*.035, 1., -g.y*.62 - fine.y*.035));
    float c1 = max(dot(-v, N), 0.), F = .02 + .98*pow(1. - c1, 5.);
    vec3 R = refract(v, N, 1./1.333), h, n; float t; vec3 ro = vP - vec3(0, 1e-4, 0);
    inBox(ro, R, h, n, t);
    float lod = log2(1. + d*.0011*(2048./POOL.x)*.55);
    vec3 c = lining(h, n, d + t, lod);
    vec3 T = exp(-ABSORB*t); c = c*T + haze()*(1. - exp(-t*.42));
    vec3 r = reflect(v, N); r.y = abs(r.y); vec3 s;
    vec2 uv = gl_FragCoord.xy/uRes + vec2(N.x, -N.z)*vec2(.10, .16);
    if (uHasMirror > .5) s = textureLod(uMirror, clamp(uv, .002, .998), 0.).rgb; else s = uCloudy > .01 ? overcast(vP, r, 2.) : sky(r, 0.);
    c = mix(c, s, F);
    float sh = shade(vP); vec3 H = normalize(uSun - v); float nh = max(dot(H, N), 0.);
    c += uSunCol*sh*(pow(nh, 2600.)*22. + pow(nh, 260.)*.14)*smoothstep(-.02, .05, uSun.y);
    o = vec4(c, 1.);
  }`, 'water');

// From inside. The ceiling is the same surface seen from below: a round window straight up, a mirror everywhere else.
const S_UNDER = gl && program(null, FRAME + `
  uniform vec3 uX, uY, uZ; uniform vec2 uTan, uRes; uniform samplerCube uAbove; out vec4 o;
  void main(){
    vec2 p = gl_FragCoord.xy/uRes*2. - 1.; vec3 d = normalize(uX*p.x*uTan.x + uY*p.y*uTan.y - uZ), h, n; float t;
    bool up = inBox(uEye, d, h, n, t); vec3 c, H = haze();
    if (!up) { c = lining(h, n, t, log2(1. + t*.0011*(2048./POOL.x)*.5)); }
    else {
      vec2 g = slopeAt(h.xz, .20); vec2 fine = (texture(uNoise, h.xz*.23 + uTime*vec2(.021, .013)).xy + texture(uNoise, h.xz*.41 - uTime*vec2(.017, .024)).zw - 1.);
      vec3 N = -normalize(vec3(-g.x*.75 - fine.x*.04, 1., -g.y*.75 - fine.y*.04)); vec3 r = refract(d, N, 1.333);
      float ci = max(dot(-d, N), 0.), F = .02 + .98*pow(1. - ci, 5.); if (dot(r, r) < .5) F = 1.; else { float ct = max(dot(-r, N), 0.); F = clamp(.5*(pow((1.333*ci - ct)/(1.333*ci + ct), 2.) + pow((1.333*ct - ci)/(1.333*ct + ci), 2.)), .02, 1.); }
      vec3 m = reflect(d, N), h2, n2; float t2; m.y = -abs(m.y); inBox(vec3(h.x, -1e-3, h.z), m, h2, n2, t2);
      vec3 under = lining(h2, n2, t + t2, 1. + log2(1. + (t + t2)*.05))*exp(-ABSORB*t2) + H*(1. - exp(-t2*.42));
      vec3 above = F < .999 ? textureLod(uAbove, normalize(r)*vec3(1, 1, -1), 0.).rgb + uSunCol*pow(max(dot(normalize(r), uSun), 0.), 380.)*7. : vec3(0.);
      c = mix(above, under, F);
    }
    c = c*exp(-ABSORB*t*.8) + H*(1. - exp(-t*.42));
    o = vec4(c, 1.);
  }`, 'under');

// Shafts: single scattering through the twelve slices, in the pool by day and up to the clouds by night.
const S_SHAFTS = gl && program(null, FRAME + `
  uniform vec3 uX, uY, uZ; uniform vec2 uTan, uRes, uClip; uniform sampler2D uDepth; uniform float uWet; out vec4 o;
  void main(){
    vec2 q = gl_FragCoord.xy/uRes, p = q*2. - 1.; vec3 f = uX*p.x*uTan.x + uY*p.y*uTan.y - uZ; float fl = length(f); vec3 d = f/fl;
    ivec2 g = ivec2(gl_FragCoord.xy) & 3; int by = (g.x ^ g.y); float j = (float(((by & 1) << 3) | ((g.y & 1) << 2) | (by & 2) | ((g.y & 2) >> 1)) + .5)/16., s = 0.; // sixteen offsets, averaged away again by the next pass
    if (uWet > .5) {
      vec3 h, n; float t; inBox(uEye, d, h, n, t); t = min(t, 16.); const int K = 30;
      float ph = .55 + 1.6*pow(max(dot(d, normalize(vec3(-uLean.x, DEPTH, -uLean.y))), 0.), 5.);
      for (int i = 0; i < K; i++) { float a = (float(i) + j)/float(K), u = t*a*a, du = 2.*t*a/float(K); vec3 w = uEye + d*u; float k = -w.y/DEPTH; vec2 uv = (w.xz - uLean*k)/POOL; float L = volume(uv, k); s += pow(max(L - .85, 0.), 1.25)*exp(-.16*(u - w.y))*du; }
      o = vec4(vec3(.20, .78, 1.)*(uSunCol*.19 + uLamp*.22)*s*ph, 1.);
    } else {
      float z = textureLod(uDepth, q, 0.).x, far = 2.*uClip.x*uClip.y/(uClip.y + uClip.x - (z*2. - 1.)*(uClip.y - uClip.x))*fl; if (z > .99999) far = 1e5;
      // the slab of air between pool and cloud
      float t0 = max(0., (0. - uEye.y)/d.y), t1 = d.y > 0. ? (CLOUD_H*.97 - uEye.y)/d.y : -uEye.y/d.y; if (d.y > 0.) t0 = 0.; else { t0 = 0.; } t1 = min(min(t1, far), 620.);
      const int K = 44; vec3 c = vec3(0.);
      for (int i = 0; i < K; i++) { float a = (float(i) + j)/float(K), u = t1*a*a, du = 2.*t1*a/float(K); vec3 w = uEye + d*u; if (w.y < .02) continue; float h; vec2 uv = beamUV(w, h); if (any(greaterThan(abs(uv - .5), vec2(.5)))) continue;
        float mist = .5 + 1.*noi(w.xz*.012 + vec2(w.y*.011, uTime*.01)).x, e = mix(1., beamEdge(uv), smoothstep(.02, .3, h));
        s += max(volume(uv, .12 + .88*h) - .22, 0.)*1.25*e*mist*(.026*exp(-w.y*.30) + .0034*exp(-h*3.) + .0011)*du; }
      o = vec4(vec3(.30, .92, 1.)*uLamp*s*.24, 1.);
    }
  }`, 'shafts');

const S_SMOOTH = gl && program(null, `uniform sampler2D uT; out vec4 o; void main(){ vec2 h = 1./vec2(textureSize(uT, 0)); vec4 c = vec4(0.); for (int i = 0; i < 4; i++) c += textureLod(uT, (gl_FragCoord.xy + vec2(float(i & 1)*2. - .5, float(i >> 1)*2. - .5))*h, 0.)*.25; o = c; }`, 'smooth');
const S_SHADOW = gl && program(`layout(location=0) in vec3 aP; uniform mat4 uVP; void main(){ gl_Position = uVP*vec4(aP, 1.); }`, `void main(){}`, 'shadow');
// Sky light: how much of the sky each vertex, and each spot of paving, can see. Summed over many directions at load.
const S_AO = gl && program(`layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; uniform mat4 uShadowVP; uniform vec3 uDir; uniform vec2 uAOSize; uniform float uFlat; out vec3 vS; out float vW;
  void main(){ vec3 p = aP, n = aN; vec2 g;
    if (uFlat > .5) { vec2 c = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); g = c; p = vec3(-26. + 57.*(c.x*.5 + .5), ${(DECK + .001).toFixed(3)}, -8. + 27.5*(c.y*.5 + .5)); n = vec3(0, 1, 0); }
    else { int w = int(uAOSize.x); g = (vec2(gl_VertexID % w, gl_VertexID / w) + .5)/uAOSize*2. - 1.; gl_PointSize = 1.; }
    vS = (uShadowVP*vec4(p + n*.03, 1.)).xyz*.5 + .5; vW = max(dot(n, uDir), 0.); gl_Position = vec4(g, 0., 1.); }`, `
  uniform highp sampler2DShadow uShadow; in vec3 vS; in float vW; out vec4 o; void main(){ float v = 0.; for (int i = 0; i < 4; i++) v += texture(uShadow, vec3(vS.xy + (vec2(i & 1, i >> 1) - .5)*3./1024., vS.z - .002))*.25; o = vec4(v*vW, vW, 0., 0.); }`, 'ao');

const S_DROPS = gl && program(FRAME + `
  layout(location=0) in vec4 aP; uniform mat4 uVP; uniform float uH; out float vA; void main(){ gl_Position = uVP*vec4(aP.xyz, 1.); gl_PointSize = clamp(aP.w*uH/gl_Position.w, 1.2, 60.); vA = min(1., aP.w*uH/gl_Position.w/1.2); }`, FRAME + `
  in float vA; out vec4 o; void main(){ vec2 p = gl_PointCoord*2. - 1.; float r = dot(p, p); if (r > 1.) discard; float rim = smoothstep(.2, 1., r); vec3 c = mix(uAmb*1.2 + uLamp*vec3(.1, .8, .9), uSunCol*1.1 + uAmb, .35 + .65*rim); c += uSunCol*3.*smoothstep(.25, .0, length(p - vec2(-.3, -.35))); o = vec4(c, 1.)*vA*(.45 + .55*rim); }`, 'drops');

// ---- post ----
const S_DOWN = gl && program(null, `uniform sampler2D uT; uniform vec2 uRes; uniform float uKnee; out vec4 o; void main(){ vec2 uv = gl_FragCoord.xy/uRes, h = .5/uRes; vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) { vec3 s = min(textureLod(uT, uv + (vec2(i & 1, i >> 1) - .5)*2.*h, 0.).rgb, 40.); if (uKnee > 0.) { float l = max(s.r, max(s.g, s.b)); s *= max(l - uKnee, 0.)/max(l, 1e-3); } c += s*.25; } o = vec4(c, 1.); }`, 'down');
const S_UP = gl && program(null, `uniform sampler2D uT, uB; uniform vec2 uRes; uniform float uMix; out vec4 o; void main(){ vec2 uv = gl_FragCoord.xy/uRes, h = 1./vec2(textureSize(uT, 0)); vec3 c = vec3(0.);
  for (int i = 0; i < 9; i++) { vec2 k = vec2(i%3 - 1, i/3 - 1); c += textureLod(uT, uv + k*h, 0.).rgb*(2. - abs(k.x))*(2. - abs(k.y))/16.; } o = vec4(textureLod(uB, uv, 0.).rgb + c*uMix, 1.); }`, 'up');
const S_FINAL = gl && program(null, `
  uniform sampler2D uT, uBloom, uShafts, uNoise; uniform vec2 uRes; uniform float uExposure, uBloomK, uShaftK, uFade, uTime, uUnder, uPlunge; uniform vec3 uFadeCol; out vec4 o;
  vec3 tone(vec3 c){ // keeps hues: compresses only the brightest channel, then lets it wash towards white
    float x = min(c.r, min(c.g, c.b)), of = x < .08 ? x - 6.25*x*x : .04; c -= of; float p = max(c.r, max(c.g, c.b)), s = .72; if (p < s) return c;
    float d = 1. - s, np = 1. - d*d/(p + d - s); c *= np/p; float g = 1. - 1./(.18*(p - np) + 1.); return mix(c, vec3(np), g); }
  void main(){
    vec2 uv = gl_FragCoord.xy/uRes, q = uv - .5;
    if (uUnder > 0.) uv += uUnder*.0016*vec2(sin(uv.y*17. + uTime*1.7), cos(uv.x*13. + uTime*1.3));
    if (uPlunge > 0.) { float n = texture(uNoise, uv*vec2(1.3, .5) + vec2(0., uTime*.5)).x - .5; uv += uPlunge*n*.12*vec2(.6, 1.); }
    vec3 c = textureLod(uT, uv, 0.).rgb + textureLod(uShafts, uv, 0.).rgb*uShaftK;
    c = c*(1. - uBloomK*.5) + textureLod(uBloom, uv, 0.).rgb*uBloomK;
    if (uPlunge > 0.) { // through the surface: a rush of bubbles
      float f = 0.; for (int i = 0; i < 3; i++) { float k = 5. + 6.*float(i); vec2 p = (uv + float(i)*.37)*vec2(uRes.x/uRes.y, 1.)*k - vec2(0., uTime*(3. - .5*float(i))*k*.12), id = floor(p); vec3 h = fract(sin(vec3(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)), dot(id, vec2(419.2, 371.9))))*43758.5453);
        float r = .10 + .30*h.x, d = length(fract(p) - .5 - (h.yz - .5)*.3); f += step(h.y, uPlunge*1.15)*smoothstep(r, r - .05, d)*(.18 + .82*smoothstep(r - .16, r - .02, d)); }
      c = mix(c, vec3(.75, 1.05, 1.12)/uExposure*.9, clamp(f*.75 + uPlunge*uPlunge*.30, 0., .92)); }
    c *= uExposure*(1. - dot(q, q)*.38); c = tone(c); c = pow(max(c, 0.), vec3(1./2.2));
    c = mix(c, c*c*(3. - 2.*c), .22); c = mix(c, uFadeCol, uFade);
    c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime)*61., vec2(12.9898, 78.233)))*43758.5453) - .5)/160.;
    o = vec4(c, 1.);
  }`, 'final');
const S_NOISE = gl && program(null, `
  uniform vec2 uRes; out vec4 o; float h(vec2 p, float s){ vec3 q = fract(vec3(p.xyx)*vec3(.1031, .1030, .0973) + s); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
  float n(vec2 p, float m, float s){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6. - 15.) + 10.); return mix(mix(h(mod(i, m), s), h(mod(i + vec2(1, 0), m), s), f.x), mix(h(mod(i + vec2(0, 1), m), s), h(mod(i + 1., m), s), f.x), f.y); }
  void main(){ vec2 p = gl_FragCoord.xy/uRes; vec4 c = vec4(0.); float a = .5; float m = 8.; for (int i = 0; i < 6; i++) { c += a*vec4(n(p*m, m, .11), n(p*m, m, 3.7), n(p*m, m, 7.3), n(p*m, m, 11.9)); a *= .5; m *= 2.; } o = (c/.984 - .5)*1.35 + .5; }`, 'noise');
