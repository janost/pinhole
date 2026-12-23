// Every shader works on the viewer's past light cone: a point p is drawn as it was at uT - |p - eye| / c,
// and it is lit by whatever the lamps were doing |p - lamp| / c before that.

export const NL = 51, EMIT_W = 2048, EMIT_ROWS = 5, EMIT_RATE = 30, TORCH_W = 2048, TORCH_RATE = 60;

const COMMON = `
#define PI 3.14159265
#define NL ${NL}
uniform float uT, uInvC, uTEnd;
uniform vec3 uEye, uSun;
uniform float uTSun, uTBrolly;
uniform vec4 uLamp[NL];
uniform sampler2D uEmit, uTorch;
uniform sampler2DShadow uLampSh, uSunSh;
uniform mat4 uSunM;
uniform vec4 uTorchPos;
float sat(float x){ return clamp(x, 0., 1.); }
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float seen(vec3 p){ return uT - distance(p, uEye)*uInvC; }
// What lamp k was putting out at time t. The whole evening is baked into the table.
vec3 emitted(int k, float t){
  if (t < 0.) return vec3(0);
  float c = min(t, uTEnd)*${EMIT_RATE}., b = floor(c/${EMIT_W}.), x = c - b*${EMIT_W}.;
  return textureLod(uEmit, vec2(clamp(x, .5, ${EMIT_W}.-.5)/${EMIT_W}., (float(k) + b*float(NL) + .5)/float(NL*${EMIT_ROWS})), 0.).rgb;
}
// Paraboloid shadow map looking down from each lamp, packed 8 x 8.
float lampShadow(int k, vec3 d, float r){
  vec3 n = d/r;
  if (n.y > -.04) return 1.;
  vec2 q = n.xz/(1. - n.y);
  return textureLod(uLampSh, vec3((vec2(k&7, k>>3) + q*.49 + .5)/8., r/26. - .005), 0.);
}
float sunShadow(vec3 p){
  vec3 q = (uSunM*vec4(p, 1.)).xyz*.5 + .5;
  if (any(greaterThan(abs(q.xy-.5), vec2(.5)))) return 1.;
  return textureLod(uSunSh, vec3(q.xy, q.z - .0009), 0.);
}
// Sunlight is a plane wave: whatever is nearer the sun gets its morning first.
vec3 sunlight(vec3 p, float t){
  float a = t - uTSun + dot(p, uSun)*uInvC;
  if (a < 0.) return vec3(0);
  return mix(vec3(1., .34, .09), vec3(1., .66, .34), 1. - exp(-a/9.))*(1. + 1.3*exp(-a/1.4))*smoothstep(0., .12, a);
}
float dayAt(vec3 p, float t){ return smoothstep(0., 9., t - uTSun + dot(p, uSun)*uInvC); }
vec4 torchLog(float t, float row){
  if (t > uT || t < uT - ${(TORCH_W / TORCH_RATE - .3).toFixed(1)}) return vec4(0);
  return textureLod(uTorch, vec2(t*${TORCH_RATE}./${TORCH_W}., row), 0.);
}
// Light from the hand lamp: a beam that keeps the direction it left in, plus the flash of a tap.
vec3 torchlight(vec3 p, float t, out vec3 l){
  vec3 d = p - uTorchPos.xyz; float r = length(d);
  vec4 b = torchLog(t - r*uInvC, .75);
  if (b.w >= 0. && dot(b.xyz, b.xyz) > 0.) { d = p - b.xyz; r = length(d); }
  l = -d/r;
  vec4 a = torchLog(t - r*uInvC, .25);
  float k = dot(d, a.xyz)/max(r, .01);
  float beam = a.w*(smoothstep(.9940, .9966, k) + .10*smoothstep(.95, .994, k));
  return vec3(1., .84, .56)*beam*30./(1. + r*r*.02) + vec3(1., .86, .7)*max(b.w, 0.)*42./(1.5 + r*r*.09);
}
vec3 sky(vec3 d){
  float y = max(d.y, 0.), s = dot(d, uSun);
  vec3 night = mix(vec3(.030, .026, .085), vec3(.004, .010, .034), pow(sat(y*1.5), .55));
  night += vec3(.10, .030, .045)*exp(-y*9.);
  vec2 g = vec2(atan(d.x, -d.z)*60., d.y*70.);
  float st = hash(floor(g)); vec2 o = fract(g) - .5 - (vec2(hash(floor(g)+7.), hash(floor(g)+13.)) - .5)*.7;
  night += step(.93, st)*smoothstep(.11, .0, length(o))*vec3(.9, .85, .7)*(.4 + st)*smoothstep(.05, .3, y);
  // Dawn reaches the sky nearest the sun first and opens outward from there.
  float a = uT - uTSun + 1.2 - (1. - s)*16.*min(uInvC*4.5, 1.);
  float day = smoothstep(0., 7., a), edge = exp(-pow(max(a, 0.)/1.6, 2.))*step(0., a);
  vec3 dawn = mix(vec3(1.0, .34, .10), vec3(1.0, .60, .24), smoothstep(0., .18, y));
  dawn = mix(dawn, vec3(.62, .78, .66), smoothstep(.14, .34, y)*(1. - .8*smoothstep(.75, .98, s)));
  dawn = mix(dawn, vec3(.05, .50, .78), smoothstep(.26, .60, y)*(1. - .85*smoothstep(.72, .97, s)));
  dawn += vec3(1., .50, .16)*(pow(sat(s), 10.)*.35 + pow(sat(s), 80.)*1.0) + vec3(1., .86, .6)*smoothstep(.9984, .9990, s)*16.;
  return mix(night, dawn*.85, day) + vec3(1., .45, .15)*edge*.9;
}
`;

// Worldlines of the two things in the station that move faster than the light they are seen by.
// g(t) = t + |x(t) - eye| / c is when an event at t is seen. Where the mover outruns light g runs backwards,
// so one arrival time has up to three solutions, and each solution is an image.
const WORLDLINES = `
uniform float uTTrain, uTRun;
uniform vec3 uRunFrom, uRunTo;
const float VT = 8.94, AT = 4., ZSTOP = -2.7;
const float AH = 9.;
vec3 trainPos(vec3 q, float t, out vec3 v){
  float a = uTTrain - t, tb = VT/AT, z = 0.; v = vec3(0);
  if (a > tb) { z = -.5*AT*tb*tb - VT*(a - tb); v.z = VT; } else if (a > 0.) { z = -.5*AT*a*a; v.z = AT*a; }
  return vec3(8. + q.x, q.y, ZSTOP + z + q.z);
}
float runDur(){ return (distance(uRunFrom, uRunTo) - .5*VT*VT/AH)/VT + VT/AH; }
vec3 herPos(float t, out vec3 v){
  vec3 d = uRunTo - uRunFrom; float D = length(d); d /= D; v = vec3(0);
  float a = uTRun + runDur() - t, tb = VT/AH, left = 0.;
  if (a > 0.) { if (t < uTRun) left = D; else if (a > tb) { left = .5*AH*tb*tb + VT*(a - tb); v = d*VT; } else { left = .5*AH*a*a; v = d*AH*a; } }
  // Before that she comes down from the coach.
  float k = smoothstep(uTTrain + 3., uTTrain + 4.6, t);
  return uRunTo - d*left + vec3(8. - uRunFrom.x, .1, 0.)*(1. - k);
}
`;

const LIT = COMMON + `
uniform usampler2D uCells;
uniform sampler2D uRefl, uFogPrev, uPoster;
uniform vec4 uScreen;    // 1/w, 1/h, mirror pass, horizon in uv
uniform float uTTrain;
in vec3 vP; in vec3 vN; in vec2 vUv; in vec4 vCol; flat in int vMat;
out vec4 oCol;

vec3 lit(vec3 p, vec3 N, vec3 V, vec3 alb, float gloss, float wrap){
  float t = seen(p);
  vec3 sum = alb*(mix(vec3(.0025, .0045, .015), vec3(.006, .010, .030), N.y*.5+.5)*(1. + .8*smoothstep(-40., -190., p.z)));
  uvec4 c[2];
  ivec2 cell = ivec2(clamp(floor((p.xz - vec2(-34., -200.))/4.), vec2(0), vec2(16, 62)));
  c[0] = texelFetch(uCells, cell, 0); c[1] = texelFetch(uCells, cell + ivec2(17, 0), 0);
  for (int i = 0; i < 6; i++) {
    int k = int(c[i>>2][i&3]);
    if (k > 200) break;
    vec3 d = p - uLamp[k].xyz; float r = length(d), w = 1. - r/22.;
    if (w <= .05) continue;
    vec3 L = -d/r; float nl = sat((dot(N, L) + wrap)/(1. + wrap));
    float sp = gloss > 0. ? gloss*pow(sat(dot(N, normalize(L+V))), 60.)*2.5 : 0.;
    if (nl + sp <= 0.) continue;
    vec3 e = emitted(k, t - r*uInvC);
    sum += e*(alb*nl + sp)*w*w*lampShadow(k, d, r)*5.6/(1. + r*r*.10);
  }
  vec3 tl; vec3 torch = torchlight(p, t, tl);
  if (torch.r > 0.) sum += torch*(alb*sat((dot(N, tl)+wrap)/(1.+wrap)) + gloss*pow(sat(dot(N, normalize(tl+V))), 40.));
  vec3 s = sunlight(p, t);
  if (s.r > 0.) {
    float nl = sat((dot(N, uSun)+wrap)/(1.+wrap));
    sum += s*(alb*nl*4.2 + gloss*pow(sat(dot(N, normalize(uSun+V))), 60.)*9.)*sunShadow(p + N*.04);
    sum += alb*dayAt(p, t)*mix(vec3(.26, .15, .11), vec3(.20, .27, .36), N.y*.5+.5)*.9;
  }
  return sum;
}
float line(float x, float w){ float f = fwidth(x) + 1e-5; return 1. - smoothstep(w - f*.5, w + f*.5 + 1e-5, abs(x)); }
float grid1(float x, float period, float w){ float f = max(fwidth(x), 1e-5), d = abs(fract(x/period + .5) - .5)*period; return mix(1. - smoothstep(w, w + f, d), min(1., 2.*w/period), smoothstep(period*.4, period*1.2, f)); }
`;

export const STATIC_VS = COMMON + `
uniform mat4 uVP;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUv; layout(location=3) in vec4 aC;
out vec3 vP; out vec3 vN; out vec2 vUv; out vec4 vCol; flat out int vMat;
void main(){ vP = aP; vN = aN; vUv = aUv; vCol = vec4(pow(aC.rgb/255., vec3(2.2)), 1.); vMat = int(aC.a); gl_Position = uVP*vec4(aP, 1.); }`;

export const STATIC_FS = LIT + `
vec3 clockFace(vec2 q, float t, vec3 warm){
  float r = length(q), a = atan(q.x, q.y), f = fwidth(r) + 1e-4;
  // 19:04 on the dot when the train is due.
  float s = floor(t - uTTrain + 1e-3), m = 4. + s/60., h = 19. + m/60.;
  float k = fract((t - uTTrain)), tick = s + smoothstep(0., .08, k) - 1. + .06*sin(k*70.)*exp(-k*22.);
  vec3 col = vec3(.93, .88, .74);
  float five = abs(fract(a/(2.*PI)*12. + .5) - .5)*2.*PI/12.*r, one = abs(fract(a/(2.*PI)*60. + .5) - .5)*2.*PI/60.*r;
  float ink = (1. - smoothstep(.026, .026+f, five))*smoothstep(.66-f, .66, r)*(1. - smoothstep(.9, .9+f, r));
  ink = max(ink, (1. - smoothstep(.008, .008+f, one))*smoothstep(.82-f, .82, r)*(1. - smoothstep(.9, .9+f, r)));
  vec2 dm = vec2(sin(m*PI/30.), cos(m*PI/30.)), dh = vec2(sin(h*PI/6.), cos(h*PI/6.)), ds = vec2(sin(tick*PI/30.), cos(tick*PI/30.));
  #define HAND(d, l0, l1, w) (1. - smoothstep(w, w+f, abs(q.x*d.y - q.y*d.x)))*step(-l0, dot(q, d))*(1. - smoothstep(l1, l1+f, dot(q, d)))
  ink = max(ink, max(HAND(dm, .14, .8, .032), HAND(dh, .14, .5, .05)));
  col = mix(col, vec3(.05, .05, .06), ink);
  float sec = max(HAND(ds, .22, .84, .017), 1. - smoothstep(.055, .055+f, r));
  sec = max(sec, 1. - smoothstep(.085, .085+f, length(q - ds*.62)));
  col = mix(col, vec3(.85, .09, .03), sec);
  return col*warm;
}
void main(){
  vec3 p = vP, V = normalize(uEye - p), N = normalize(vN), alb = vCol.rgb, emi = vec3(0);
  if (uScreen.z > .5 && p.y < -.001) discard;
  if (dot(N, V) < 0.) N = -N;
  float gloss = 0., t = seen(p);
  bool plain = true;
  if (vMat == ${1}) {
    // Checker on the concourse, flagstones on the platforms.
    vec2 g = p.xz;
    float refl;
    if (p.z > 0.) {
      vec2 q = mat2(.7071, .7071, -.7071, .7071)*g/1.5, w = fwidth(q) + 1e-4;
      vec2 i = 2.*(abs(fract((q - .5*w)*.5) - .5) - abs(fract((q + .5*w)*.5) - .5))/w;
      float ck = .5 - .5*i.x*i.y, n = noise(g*1.7)*.5 + noise(g*7.)*.5;
      float vein = smoothstep(.06, .0, abs(noise(g*1.3 + noise(g*3.)*2.) - .5));
      alb = mix(vec3(.030, .036, .045), vec3(.56, .50, .39), ck)*(.8 + .35*n) + vein*mix(.03, -.05, ck);
      float seam = max(grid1(q.x, 1., .006), grid1(q.y, 1., .006));
      alb = mix(alb, vec3(.04), seam*.5);
      refl = .75 - .2*n;
    } else {
      float e = 9.; for (int i = 0; i < 4; i++) e = min(e, abs(abs(g.x - vec4(-22., -8., 8., 22.)[i]) - 1.7));
      float row = floor(g.y/.8); vec2 q = vec2(g.x + mod(row, 2.)*.6, g.y);
      float n = noise(g*2.3)*.5 + noise(g*9.)*.5, id = hash(vec2(floor(q.x/1.2), row));
      alb = vec3(.20, .185, .165)*(.65 + .4*n + .3*id);
      alb *= 1. - .65*max(grid1(q.x, 1.2, .008), grid1(g.y, .8, .008));
      if (e < .5) alb = vec3(.30, .28, .25)*(.7 + .4*n)*(1. - .6*grid1(g.y, 1.6, .01));
      alb = mix(alb, vec3(.78, .74, .62), line(e - .62, .07)*(.75 + .25*n));
      refl = .16 + .75*smoothstep(.46, .62, noise(g*.35 + 3.)*.7 + noise(g*1.1)*.3);
    }
    if (p.x > 0. && p.x < 6.3 && t > uTTrain - 3.) {
      // The carriage windows lie along the platform.
      float s = -2.7 - 23.6 - p.z, z = mod(s, 18.5), k = (z - 2.1)/1.533, dx = 6.3 - p.x, sp = .06 + dx*.10;
      float w = smoothstep(.56 + sp, .56 - sp, abs((fract(k) - .5)*1.533))*step(0., k)*step(k, 9.);
      w += smoothstep(.24 + sp, .24 - sp, min(abs(z - 1.1), abs(z - 16.9)));
      float on = step(0., s)*step(s, 92.)*smoothstep(uTTrain - .4, uTTrain, t);
      emi += alb*w*on*vec3(1., .52, .20)*2.6*smoothstep(3.6, .6, dx)*(1. - .8*smoothstep(uTSun, uTSun + 8., uT));
    }
    if (uScreen.z < .5) {
      vec2 suv = gl_FragCoord.xy*uScreen.xy, rip = (vec2(noise(g*5.), noise(g*5. + 31.)) - .5)*.010;
      float fr = .05 + .95*pow(1. - sat(V.y), 4.);
      vec2 fuv = vec2(suv.x, 2.*uScreen.w - suv.y) + rip;
      vec3 r = textureLod(uRefl, suv + rip, 0.).rgb + textureLod(uFogPrev, clamp(fuv, 0., 1.), 0.).rgb*.6;
      emi += r*fr*refl;
      alb *= 1. - fr*refl;
    }
  } else if (vMat == ${2}) {
    float a = abs(vUv.x - 90.), glass = step(a, 58.)*step(3.2, a);
    float bar = max(grid1(vUv.y, .9, .035), grid1(vUv.x, 3.333, .10));
    float grime = .5 + .5*noise(vec2(vUv.x*.4, vUv.y*.5))*noise(vUv*3.);
    vec3 th = sky(-V)*mix(.75, .9, dayAt(p, t));
    if (glass > .5) { emi += th*(1.-bar)*(.55 + .4*grime); alb = mix(vec3(.10, .12, .12)*grime, vec3(.05, .09, .085), bar); }
    else alb = vec3(.075, .060, .048)*(.7 + .5*hash(vec2(floor(vUv.x*1.4), floor(vUv.y/.25)))) * (1. - .5*grid1(vUv.y, .25, .012));
    oCol = vec4(lit(p, N, V, alb, 0., .3) + emi, 1.); return;
  } else if (vMat == ${7}) {
    // Fan window: radiating mullions and concentric arcs.
    float r = length(vec2(p.x, (p.y - 7.)*34./22.));
    float bar = max(grid1(vUv.x, 7.5, .35*12./max(r, 4.)), grid1(r, 5.5, .16));
    bar = max(bar, grid1(r, 1.1, .035)*.8);
    emi = sky(-V)*(1. - bar)*.9; alb = vec3(.05, .07, .07);
  } else if (vMat == ${3}) {
    vec3 e = emitted(int(vUv.x), t);
    oCol = vec4(e*(2.2 + 2.6*pow(sat(dot(N, V)), 2.)) + vec3(.012, .012, .016), 1.); return;
  } else if (vMat == ${4}) {
    // The dials are lit from inside, by the same switch.
    vec3 e = vec3(1., .86, .6)*smoothstep(.0, .05, t)*.95 + vec3(.012, .014, .03);
    oCol = vec4(clockFace(vUv, t, e + dayAt(p, t)*.4), 1.); return;
  } else if (vMat == ${5}) { gloss = .30;
  } else if (vMat == ${6}) {
    vec2 q = abs(N.x) > .5 ? p.zy : p.xy;
    float row = floor(q.y/.16); vec2 h = vec2(q.x + mod(row, 2.)*.17, q.y);
    float far = smoothstep(.02, .12, fwidth(q.x));
    alb *= .72 + .4*mix(hash(vec2(floor(h.x/.34), row)), .5, far);
    alb *= 1. - .35*max(grid1(h.x, .34, .010), grid1(q.y, .16, .010));
    if (abs(N.x) > .5 && p.y > 0.) {
      // Blind arches between the piers.
      float u = (fract((p.z - 50.)/9.) - .5)*9., v = p.y - 3.9, ar = p.y < 3.9 ? abs(u) - 3. : length(vec2(u, v)) - 3.;
      alb *= mix(1., .55, 1. - smoothstep(-.05, .05, ar)); alb = mix(alb, vec3(.42, .36, .25), line(ar - .12, .13));
      alb = mix(alb, vec3(.03, .10, .10), smoothstep(1.32, 1.3, p.y)); alb = mix(alb, vec3(.42, .36, .25), line(p.y - 1.34, .05));
    }
  } else if (vMat == ${8}) { alb *= .5 + noise(p.xz*9.)*noise(p.xz*3.)*1.6;
    float sl = step(.35, fract(p.z/.7)); float dT = 9.; for (int i = 0; i < 4; i++) dT = min(dT, abs(p.x - vec4(-22., -8., 8., 22.)[i]));
    if (dT < 1.25) alb = mix(vec3(.045, .032, .024), alb, mix(sl, .6, smoothstep(.1, .5, fwidth(p.z))));
  } else if (vMat == ${10}) {
    vec2 q = abs(N.x) > .5 ? p.zy : p.xy; vec2 c = floor(q/vec2(2.2, 3.));
    vec2 f = abs(fract(q/vec2(2.2, 3.)) - .5);
    float on = step(.80, hash(c + vUv.x*91.))*step(f.x, .24)*step(f.y, .27)*step(1., p.y)*step(p.y, vUv.y - 1.5)*step(abs(N.y), .5);
    float day = smoothstep(0., 6., uT - uTSun);
    vec3 haze = mix(vec3(.022, .020, .055), vec3(.95, .52, .28), day);
    float hz = 1. - exp(-distance(p, uEye)*.0035);
    vec3 c0 = lit(p, N, V, alb, 0., 0.)*.5 + on*vec3(1., .62, .26)*(1.-day)*.55*smoothstep(0., .3, uT);
    oCol = vec4(mix(c0, haze, hz), 1.); return;
  } else if (vMat == ${11}) {
    // Signals. The second road clears just before the train is due.
    float go = vUv.x > 1.5 && vUv.x < 2.5 ? step(uTTrain - 30., t)*step(t, uTTrain - 9.) : 0.;
    oCol = vec4(mix(vec3(1., .06, .02), vec3(.05, 1., .45), go)*9.*smoothstep(0., .05, t), 1.); return;
  } else if (vMat == ${12}) { alb = texture(uPoster, vUv).rgb*.8; gloss = .05;
  }
  oCol = vec4(lit(p, N, V, alb, gloss, 0.) + emi, 1.);
}`;

/* ---- People ------------------------------------------------------------- */

const PERSON_POSE = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUv; layout(location=3) in vec4 aC;
layout(location=4) in vec4 iA;   // x, z, yaw, scale
layout(location=5) in vec4 iB;   // seed, coat, hat, brolly (packed colours)
layout(location=6) in vec4 iC;   // y, unused
uniform float uTHats, uTTrain, uBeat;
uniform vec3 uEyeReal;
float h11(float n){ return fract(sin(n*127.1)*43758.5453); }
float wob(float t){ return sin(t) + .5*sin(t*2.3 + 1.7) + .3*sin(t*4.1 + .6); }
void rx(inout vec3 p, vec3 o, float a){ p -= o; float c = cos(a), s = sin(a); p.yz = vec2(p.y*c - p.z*s, p.y*s + p.z*c); p += o; }
void ry(inout vec3 p, vec3 o, float a){ p -= o; float c = cos(a), s = sin(a); p.xz = vec2(p.x*c + p.z*s, -p.x*s + p.z*c); p += o; }
void rz(inout vec3 p, vec3 o, float a){ p -= o; float c = cos(a), s = sin(a); p.xy = vec2(p.x*c - p.y*s, p.x*s + p.y*c); p += o; }
struct Pose { vec2 la, ra; float lin, rin, nod, turn, lean, bob, open, spin, up, run, hat; vec2 ll, rl; };
// Rest position and bone in, posed position out, in the figure's own frame.
vec3 posed(vec3 p, float bone, Pose q){
  vec3 zero = vec3(0);
  if (bone > 99.) {
    // Canopy: angle in x, distance along the rib in y, position within the segment in z.
    float r = p.y, o = q.open, th = mix(.045, 1.30, o), len = mix(.66, .74, o), a = p.x*2.*PI + q.spin;
    float bend = th - o*.62*(1. - r), sc = 1. - o*.10*r*(1. - pow(abs(p.z*2. - 1.), 2.)) - (1. - o)*.45*r*(1. - pow(abs(p.z*2. - 1.), 1.));
    float R = sin(bend)*r*len*sc + .004, y = -(1. - cos(bend))*r*len*.9 - (1. - o)*r*.02;
    y = o > .5 ? -(1. - cos(bend*.9))*r*len*1.1 : -cos(bend)*r*len;
    y = mix(-cos(bend)*r*len, -(1. - cos(bend*.95))*r*len*1.05, smoothstep(0., 1., o));
    p = vec3(cos(a)*R, .86 + y, sin(a)*R);
    bone = 10.;
  }
  if (bone > 9.5 && bone < 10.5) {
    // In the hand: hanging point down when furled, upright when open.
    vec3 hand = vec3(-.257, .83, .03);
    rx(p, zero, mix(PI*.97, 0., q.up)); rz(p, zero, mix(0., -.24, q.up)); rx(p, zero, mix(0., -.20, q.up));
    vec3 e = vec3(-.257, 1.11, -.012), s = vec3(-.215, 1.40, 0.);
    vec2 ra = mix(q.ra, vec2(.02, .14), q.hat);   // it stands by itself while the hand is busy
    rx(hand, e, -ra.y); rx(hand, s, -ra.x); rz(hand, s, q.rin);
    p += hand;
  }
  if (bone > 10.5) { vec3 h = vec3(.26, .83, .03), h0 = h; rx(h, vec3(.257, 1.11, -.012), -q.la.y); rx(h, vec3(.215, 1.4, 0.), -q.la.x); p += h - h0; }
  if (bone > 2.5 && bone < 3.5) { rx(p, vec3(.257, 1.11, -.012), -q.la.y); bone = 2.; if (q.la.y > 1.) rz(p, vec3(.257, 1.11, 0.), q.lin*2.); }
  if (bone > 4.5 && bone < 5.5) { rx(p, vec3(-.257, 1.11, -.012), -q.ra.y); bone = 4.; }
  if (bone > 1.5 && bone < 2.5) { rx(p, vec3(.215, 1.40, 0.), -q.la.x); rz(p, vec3(.215, 1.4, 0.), -q.lin); }
  if (bone > 3.5 && bone < 4.5) { rx(p, vec3(-.215, 1.40, 0.), -q.ra.x); rz(p, vec3(-.215, 1.4, 0.), q.rin); }
  if (bone > 6.5 && bone < 7.5) { rx(p, vec3(.09, .49, 0.), q.ll.y); bone = 6.; }
  if (bone > 8.5 && bone < 9.5) { rx(p, vec3(-.09, .49, 0.), q.rl.y); bone = 8.; }
  if (bone > 5.5 && bone < 6.5) rx(p, vec3(.09, .9, 0.), -q.ll.x);
  if (bone > 7.5 && bone < 8.5) rx(p, vec3(-.09, .9, 0.), -q.rl.x);
  if (bone > .5 && bone < 1.5) { rx(p, vec3(0., 1.5, 0.), q.nod); ry(p, vec3(0., 1.5, 0.), q.turn); }
  // Everything above the hem leans; the hem swings a little when running.
  float k = smoothstep(.2, 1.5, p.y); rx(p, vec3(0., .5, 0.), q.lean*k);
  if (bone < .5) p.z -= q.run*.10*smoothstep(1., .4, p.y);
  p.y += q.bob;
  return p;
}
`;

const CROWD = `
Pose crowdPose(float t, float seed, float tx){
  Pose q; float a = h11(seed), b = h11(seed + 3.), c = h11(seed + 7.);
  q.la = vec2(.04 + .05*a, .12 + .12*b); q.ra = vec2(.05*b, .14); q.lin = -.03; q.rin = -.03;
  q.ll = q.rl = vec2(0); q.run = 0.; q.open = 0.; q.spin = 0.; q.up = 0.; q.bob = 0.;
  float w = wob(t*(.25 + .2*c) + seed*17.);
  q.nod = .03*wob(t*.4 + seed*5.) + .05*(b - .4); q.lean = .012*wob(t*.31 + seed*3.);
  q.turn = .55*smoothstep(-.9, .9, sin(t*(.13 + .1*b) + seed*40.))*2.*(a - .5) + .12*w;
  // Everybody raises their hat together.
  q.hat = smoothstep(0., .45, t - uTHats)*(1. - smoothstep(2.3, 3., t - uTHats));
  q.ra = mix(q.ra, vec2(2.35, .95), q.hat); q.nod = mix(q.nod, .16, q.hat); q.lean = mix(q.lean, .07, q.hat);
  // Umbrellas up.
  float o = t - uTBrolly;
  q.up = smoothstep(-.62, -.12, o); q.open = smoothstep(-.10, .10, o);
  q.open += .12*sin(o*26.)*exp(-o*9.)*step(0., o);
  q.ra = mix(q.ra, vec2(.42, 1.95), q.up);
  if (o > 0.) {
    // Three to the bar, and all of it together.
    float bt = o/uBeat, bar = bt/3., f = fract(bar), n = floor(bar), dance = smoothstep(2., 5., bar)*(1. - smoothstep(41., 43., bar));
    if (bar > 42.) q.spin = 42.*PI/4.;
    float pump = step(bar, 42.)*exp(-fract(bt)*5.)*(mod(floor(bt), 3.) < .5 ? 1. : .35);
    q.spin = (n + smoothstep(0., .42, f))*PI/4.;
    // On every downbeat the whole station half shuts its umbrellas and throws them open again.
    float snap = smoothstep(0., .10, f)*(1. - smoothstep(.13, .36, f))*step(1.5, bar)*step(bar, 40.5);
    q.open *= 1. - .62*snap; q.ra.x += snap*.5; q.ra.y -= snap*.3;
    q.ra.x += pump*.55; q.ra.y -= pump*.35;
    q.bob = .05*abs(sin(bt*PI))*dance; q.nod -= .1; q.turn *= .3;
    q.lean += .07*sin(bar*PI)*dance;
  }
  return q;
}
`;

const UNPACK = `vec3 unpackC(float f){ vec3 c = vec3(floor(f/65536.), floor(mod(f, 65536.)/256.), mod(f, 256.))/255.; return pow(c, vec3(2.2)); }`;

export const PERSON_VS = COMMON + PERSON_POSE + CROWD + UNPACK + `
uniform mat4 uVP;
out vec3 vP; out vec3 vN; out vec3 vO; flat out vec4 vI; flat out vec3 vC0; flat out vec3 vC1; flat out vec3 vC2; flat out vec2 vB; out float vSeg;
void main(){
  vec3 base = vec3(iA.x, iC.x, iA.y);
  float t = seen(base + vec3(0., 1.2, 0.));
  Pose q = crowdPose(t, iB.x, iA.x);
  // Look round once the train can be seen from where they stand.
  float tr = t - uTTrain + 1.5 - distance(base, vec3(8., 0., -14.))*uInvC*.8;
  if (tr > 0. && uTBrolly - t > 1.) {
    vec2 d = vec2(8., -8.) - iA.xy; float w = atan(d.x, d.y) - iA.z; w = mod(w + PI, 2.*PI) - PI;
    q.turn = mix(q.turn, clamp(w, -1.15, 1.15), smoothstep(0., .5, tr)*(1. - smoothstep(16., 18., tr)));
  }
  float bone = aUv.x; vec3 p = posed(aP, bone, q), n;
  if (bone > 99.) {
    vec3 a = posed(aP + vec3(.004, 0., 0.), bone, q) - posed(aP - vec3(.004, 0., 0.), bone, q), b = posed(aP + vec3(0., .03, 0.), bone, q) - posed(aP - vec3(0., .03*step(.05, aP.y), 0.), bone, q);
    n = normalize(cross(b, a));
  } else n = normalize(posed(aP + aN*.01, bone, q) - p);
  if (bone > .5 && bone < 1.5 && (aC.r == 1. || aC.r == 7. || aC.r == 3.)) { rz(p, vec3(0., 1.75, 0.), .30*q.hat); p += vec3(-.07, .29, .05)*q.hat; }
  float turn = iA.z;
  if (t > uTBrolly) { float bar = min((t - uTBrolly)/uBeat/3., 42.), d = smoothstep(3.9, 4.1, bar); float f = fract(bar), k = floor(bar) + smoothstep(.0, .75, f); turn += d*max(k - 4., 0.)*PI/2.; }
  ry(p, vec3(0), turn); ry(n, vec3(0), turn);
  vP = p*iA.w + base; vN = n; vO = aP; vSeg = aP.z;
  vI = vec4(iB.x, aC.r, iA.w, 0.); vC0 = unpackC(iB.y); vC1 = unpackC(iB.z); vC2 = unpackC(iB.w); vB = vec2(bone, 0.);
  gl_Position = uVP*vec4(vP, 1.);
}`;

export const PERSON_FS = LIT.replace('in vec2 vUv; in vec4 vCol; flat in int vMat;', 'in vec3 vO; flat in vec4 vI; flat in vec3 vC0; flat in vec3 vC1; flat in vec3 vC2; flat in vec2 vB; in float vSeg;') + `
uniform float uHer; uniform vec3 uEyeReal;
void main(){
  vec3 p = vP, V = normalize(uEye - p), N = normalize(vN), o = vO;
  if (uScreen.z > .5 && p.y < -.001) discard;
  if (dot(N, V) < 0.) N = -N;
  int s = int(vI.y + .5);
  float seed = vI.x, f = length(fwidth(o)) + 1e-5, gloss = 0., wrap = .25;
  vec3 alb = vC0;
  vec3 skin = mix(vec3(.72, .46, .32), vec3(.26, .13, .075), pow(fract(seed*7.31), 1.6));
  if (uHer > .5) skin = vec3(.74, .42, .28);
  if (s == 0) {
    float front = step(0., o.z);
    if (vB.x < .5 && f < .05) {
      float y = o.y, x = o.x;
      float lap = abs(x) - (y - 1.17)*.30;                       // lapels open in a V
      if (y > 1.17 && y < 1.47 && front > .5) {
        alb = mix(alb, vC1*.9 + .02, smoothstep(f, 0., lap));    // scarf
        alb = mix(alb, alb*.45, smoothstep(f + .004, 0., abs(lap)));
        alb = mix(alb, vC0*1.25, smoothstep(f, 0., abs(lap - .028) - .022)*step(.012, lap));
      }
      if (front > .5 && y < 1.17) {
        alb *= 1. - .55*smoothstep(.004 + f, .002, abs(x - .03));
        vec2 b = vec2(abs(x - .0) - .055, mod(y - .86 + .075, .15) - .075);
        if (y > .78 && y < 1.2) alb = mix(alb, vec3(.55, .42, .22), smoothstep(.0125 + f, .0125, length(b)));
      }
      alb *= 1. - .5*smoothstep(.022 + f, .02, abs(y - 1.03))*smoothstep(.0, .004, .022 - abs(abs(y - 1.03) - .0));  // belt
      if (front > .5) alb *= 1. - .45*smoothstep(.003 + f, .001, abs(y - .88))*step(.09, abs(x))*step(abs(x), .19);
    }
    alb *= .92 + .16*noise(o.xy*220.)*smoothstep(.02, .003, f);
    wrap = .35;
  } else if (s == 1) { alb = vC1; wrap = .35; }
  else if (s == 2) {
    alb = skin; wrap = .4;
    if (vB.x > .5 && vB.x < 1.5 && o.z > .02 && f < .03) {
      vec2 e = vec2(abs(o.x) - .034, o.y - 1.643);
      float bl = uHer > .5 ? smoothstep(.09, .03, abs(fract(seen(p)*.23) - .5)) : 0.;
      float eye = length(e*vec2(1., mix(.66, 5., bl))) - (uHer > .5 ? .0108 : .0088);
      alb = mix(alb, alb*vec3(1.25, .62, .55), .55*smoothstep(.03, .0, length(vec2(abs(o.x) - .05, o.y - 1.603))));
      alb = mix(alb, vec3(.035, .02, .02), smoothstep(f, 0., eye));
      float br = abs(o.y - 1.672 + (abs(o.x) - .034)*(abs(o.x) - .034)*9.) - .0028;
      alb = mix(alb, vec3(.08, .045, .03), smoothstep(f, 0., br)*step(abs(abs(o.x) - .034), .017));
      float sm = uHer > .5 ? 13. : (fract(seed*3.7) - .35)*8.;
      float mo = abs(o.y - 1.579 - (o.x*o.x)*sm) - (uHer > .5 ? .0058*(1. - .75*sat(abs(o.x)/.03)) : .0026);
      alb = mix(alb, uHer > .5 ? vec3(.62, .03, .05) : vec3(.22, .06, .05), smoothstep(f, 0., mo)*smoothstep(.030 + f, .030, abs(o.x)));
      if (uHer < .5 && fract(seed*5.3) > .8 && vC2.r < .9) { float mu = length(vec2(o.x*.45, o.y - 1.592)) - .012; alb = mix(alb, vec3(.07, .045, .03), smoothstep(f, 0., mu)); }
      if (uHer > .5) { alb = mix(alb, vec3(.03, .015, .015), smoothstep(f, 0., abs(length((e + vec2(0., .004))*vec2(1., .8)) - .0165) - .0016)*step(.006, e.y)*(1. - bl)); vec2 g = e - vec2(-.003, .0045); if (bl < .5) alb = mix(alb, vec3(1.), smoothstep(f, 0., length(g) - .0028)); }
    }
  } else if (s == 3) { alb = mix(vec3(.030, .032, .040), vC0*.16, .4); gloss = .10; }
  else if (s == 4) alb = uHer > .5 ? vec3(.05, .018, .012) : mix(vec3(.045, .026, .018), vec3(.36, .30, .25), step(.72, fract(seed*9.1)));
  else if (s == 5) {
    // Canopy: alternate panels, each rib a dark line. Cloth lets the light through.
    float panel = mod(vB.x - 100., 2.);
    alb = mix(vC2, vec3(.86, .78, .62), panel);
    alb *= 1. - .6*smoothstep(.03, .0, min(vSeg, 1. - vSeg));
    vec3 back = lit(p, -N, V, alb, 0., .3);
    oCol = vec4(lit(p, N, V, alb, .06, .3) + back*.45, 1.); return;
  } else if (s == 6) { alb = mix(vec3(.30, .13, .06), vec3(.09, .06, .05), step(.5, fract(seed*4.7))); if (uHer > .5) alb = vec3(.80, .72, .56); gloss = .12; }
  else if (s == 7) { alb = uHer > .5 ? vec3(.86, .80, .70) : mix(vec3(.16, .11, .08), vec3(.55, .48, .40), step(.6, fract(seed*6.1))); wrap = .6; if (vB.x > .5 && vB.x < 1.5) alb = vC0*.35; }
  else if (s == 8) { alb = vec3(.10, .045, .02); gloss = .2; }
  // She stands in the light of whatever you are holding.
  vec3 near = uHer > .5 ? alb*vec3(1., .70, .44)*(.015 + .26*pow(sat(dot(N, normalize(V*.8 + vec3(.55, .5, 0.)))), 1.6))*smoothstep(9., 2., distance(p, uEyeReal))*(1. + 2.2*dayAt(p, seen(p))) : vec3(0);
  oCol = vec4(lit(p, N, V, alb, gloss, wrap) + near, 1.);
}`;

/* ---- Shadow passes ------------------------------------------------------ */

const PARAB = `
uniform vec3 uL;
void parab(vec3 p){
  vec3 d = p - uL; float r = length(d); vec3 n = d/r;
  vec2 q = n.xz/max(1. - n.y, .05)*.98;
  gl_Position = vec4(q, r/26.*2. - 1., 1.);
  if (n.y > .35 || r > 26.) gl_Position = vec4(9., 9., 9., 1.);
}`;
export const LAMPSH_STATIC_VS = COMMON + PARAB + `
layout(location=0) in vec3 aP;
void main(){ parab(aP); }`;
export const LAMPSH_PERSON_VS = COMMON + PERSON_POSE + CROWD + PARAB + `
void main(){ vec3 base = vec3(iA.x, iC.x, iA.y); float t = seen(base + vec3(0., 1.2, 0.)); vec3 p = posed(aP, aUv.x, crowdPose(t, iB.x, iA.x)); ry(p, vec3(0), iA.z); parab(p*iA.w + base); }`;
export const SUNSH_STATIC_VS = COMMON + `
layout(location=0) in vec3 aP; layout(location=2) in vec2 aUv; layout(location=3) in vec4 aC; out vec2 vUv; flat out int vMat;
void main(){ vUv = aUv; vMat = int(aC.a); gl_Position = uSunM*vec4(aP, 1.); }`;
export const SUNSH_STATIC_FS = `in vec2 vUv; flat in int vMat;
void main(){
  if (vMat == 2) { float a = abs(vUv.x - 90.); if (a < 58. && a > 3.2 && abs(fract(vUv.y/.9 + .5) - .5) > .06 && abs(fract(vUv.x/3.333 + .5) - .5) > .045) discard; }
  if (vMat == 7 || vMat == 10) discard;
}`;
export const SUNSH_PERSON_VS = COMMON + PERSON_POSE + CROWD + `
void main(){ vec3 base = vec3(iA.x, iC.x, iA.y); float t = seen(base + vec3(0., 1.2, 0.)); vec3 p = posed(aP, aUv.x, crowdPose(t, iB.x, iA.x)); ry(p, vec3(0), iA.z); gl_Position = uSunM*vec4(p*iA.w + base, 1.); }`;
export const NULL_FS = `void main(){}`;

/* ---- Fog ---------------------------------------------------------------- */

export const FOG_FS = COMMON + 'uniform float uTTrain; const float ZSTOP = -2.7;' + `
in vec2 uv; out vec4 oCol;
uniform sampler2D uDepth, uPrev;
uniform mat4 uInvVP, uPrevVP;
uniform vec4 uPick[14];      // lamp index, weight
uniform int uNPick;
uniform float uFrame, uReset, uFogK, uBase, uSunFog, uKeep;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056, .00583715)))); }
void main(){
  float z = texelFetch(uDepth, ivec2(uv*vec2(textureSize(uDepth, 0))), 0).r;
  vec4 h = uInvVP*vec4(uv*2. - 1., z*2. - 1., 1.); vec3 P = h.xyz/h.w, d = P - uEye; float S = length(d); d /= S;
  S = min(S, 150.);
  float j = ign(gl_FragCoord.xy + 5.588238*mod(uFrame, 64.));
  vec3 sum = vec3(0);
  const float RHO = .020;
  for (int i = 0; i < uNPick; i++) {
    int k = int(uPick[i].x); vec3 L = uLamp[k].xyz;
    // Equiangular samples, so the glow round a globe is smooth and the shells stay sharp.
    float dl = dot(L - uEye, d), D = max(length(uEye + d*dl - L), .12), a0 = atan(-dl/D), a1 = atan((S - dl)/D);
    vec3 acc = vec3(0);
    int N = i < 4 ? 11 : 6;
    for (int n = 0; n < N; n++) {
      float th = mix(a0, a1, (float(n) + fract(j + float(i)*.618))/float(N)), x = dl + D*tan(th);
      vec3 p = uEye + d*x; vec3 q = p - L; float r = length(q);
      vec3 e = emitted(k, uT - (x + r)*uInvC);
      // The air shows what changes more than what stays: steady light is a tight halo, a pulse is a shell that carries.
      vec3 pulse = max(e - uBase*vec3(1.02, .714, .367), 0.), calm = e - pulse;
      float w = sat(1. - r/34.);
      acc += (pulse*w*w*r*r/(.5 + r*(.55 + r*.045)) + calm*w*.95/(1. + .06*r*r))*exp(-RHO*x)*lampShadow(k, q, r);
    }
    sum += acc*(a1 - a0)/D/float(N)*uPick[i].y;
  }
  sum *= RHO*3.1*uFogK;
  // The hand lamp.
  {
    const int N = 32; float s1 = min(S, 75.);
    vec3 acc = vec3(0);
    for (int n = 0; n < N; n++) {
      float a = (float(n) + j)/float(N), x = s1*a*a, dx = 2.*s1*a/float(N);
      vec3 p = uEye + d*x, tl; acc += torchlight(p, uT - x*uInvC, tl)*exp(-RHO*x)*dx;
    }
    sum += acc*RHO*.95;
  }
  // The engine's headlamp, while it stands: a cone down the platform, on from the moment it stopped.
  if (uT > uTTrain) {
    const int N = 16; vec3 H = vec3(8., 1., ZSTOP + .1); vec3 acc = vec3(0);
    float dl = dot(H - uEye, d), D = max(length(uEye + d*dl - H), .1), a0 = atan(-dl/D), a1 = atan((S - dl)/D);
    for (int n = 0; n < N; n++) {
      float x = dl + D*tan(mix(a0, a1, (float(n) + j)/float(N))); vec3 q = uEye + d*x - H; float r = length(q), mu = q.z/r;
      float on = smoothstep(0., .1, uT - (x + r)*uInvC - uTTrain + .4);
      acc += vec3(1., .80, .50)*on*(smoothstep(.84, .985, mu)*r*r/(.3 + r*1.1 + r*r*.12) + .10)*exp(-RHO*x);
    }
    sum += acc*(a1 - a0)/D/float(N)*RHO*6.*(1. - .7*smoothstep(uTSun, uTSun + 10., uT));
  }
  // Sun through the roof.
  if (uT > uTSun - 2.) {
    const int N = 30; vec3 acc = vec3(0); float mu = dot(d, uSun), ph = .30 + .85*pow(sat(mu), 3.) + 1.6*pow(sat(mu), 24.);
    float s1 = min(S, 110.);
    for (int n = 0; n < N; n++) {
      float a = (float(n) + j)/float(N), x = s1*a*sqrt(a), dx = s1*1.5*sqrt(a)/float(N);
      vec3 p = uEye + d*x; float t = uT - x*uInvC; vec3 s = sunlight(p, t);
      if (s.r > 0.) acc += (s*sunShadow(p)*ph*1.5 + dayAt(p, t)*vec3(.20, .17, .20)*.30)*exp(-RHO*.7*x)*dx;
    }
    sum += acc*RHO*.55*uSunFog;
  }
  vec4 cur = vec4(sum, S);
  // Keep a running average along the same line of sight.
  vec4 q = uPrevVP*vec4(uEye + d*min(S, 14.), 1.); vec2 pu = q.xy/q.w*.5 + .5;
  if (uReset < .5 && all(lessThan(abs(pu - .5), vec2(.5)))) {
    vec4 pr = textureLod(uPrev, pu, 0.);
    vec2 rim = .5 - abs(pu - .5);
    float k = uKeep*smoothstep(.5, .15, abs(pr.a - S)/S)*smoothstep(0., .12, min(rim.x, rim.y));
    cur.rgb = mix(cur.rgb, pr.rgb, k);
  }
  oCol = cur;
}`;

// Spreads what noise is left over a 5 x 5 patch, without crossing edges.
export const DENOISE_FS = `in vec2 uv; out vec4 oCol; uniform sampler2D uSrc;
void main(){
  ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(uSrc, 0) - 1; vec4 c = texelFetch(uSrc, p, 0); vec3 s = vec3(0); float w = 0.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) {
    vec4 q = texelFetch(uSrc, clamp(p + ivec2(x, y), ivec2(0), m), 0);
    float k = exp(-float(x*x + y*y)*.22)*exp(-abs(q.a - c.a)/(.05*c.a + .1)*1.5); s += q.rgb*k; w += k;
  }
  oCol = vec4(s/w, c.a);
}`;

/* ---- Post --------------------------------------------------------------- */

export const COMPOSITE_FS = COMMON + `
in vec2 uv; out vec4 oCol;
uniform sampler2D uScene, uDepth, uFog; uniform mat4 uInvVP; 
void main(){
  vec3 c = textureLod(uScene, uv, 0.).rgb;
  vec4 h = uInvVP*vec4(uv*2. - 1., textureLod(uDepth, uv, 0.).r*2. - 1., 1.); float S = min(distance(h.xyz/h.w, uEye), 150.);
  // Nine taps: the noise in the fog pass is arranged so that a 3 x 3 patch cancels it.
  vec2 sz = vec2(textureSize(uFog, 0)), g = uv*sz, f = fract(g) - .5; ivec2 b = ivec2(floor(g));
  vec3 fog = vec3(0); float ws = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec4 s = texelFetch(uFog, clamp(b + ivec2(x, y), ivec2(0), ivec2(sz) - 1), 0);
    vec2 q = vec2(x, y) - f; float w = exp(-dot(q, q)*.85)*exp(-abs(s.a - S)/(.05*S + .1)*1.5) + 1e-5;
    fog += s.rgb*w; ws += w;
  }
  fog /= ws;
  float tr = exp(-S*.0085), day = smoothstep(0., 10., uT - uTSun);
  vec3 amb = mix(vec3(.0022, .0032, .0125), vec3(.20, .105, .070), day);
  oCol = vec4(c*tr + amb*(1. - tr) + fog, 1.);
}`;

export const BLOOM_DOWN_FS = `in vec2 uv; out vec4 oCol; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uFirst;
void main(){
  vec3 s = vec3(0);
  s += textureLod(uSrc, uv, 0.).rgb*4.;
  s += textureLod(uSrc, uv + uPx*vec2(1, 1), 0.).rgb + textureLod(uSrc, uv + uPx*vec2(-1, 1), 0.).rgb + textureLod(uSrc, uv + uPx*vec2(1, -1), 0.).rgb + textureLod(uSrc, uv + uPx*vec2(-1, -1), 0.).rgb;
  s /= 8.;
  if (uFirst > .5) { float l = max(s.r, max(s.g, s.b)); s *= smoothstep(.6, 2.2, l); s = min(s, vec3(12.)); }
  oCol = vec4(s, 1.);
}`;
export const BLOOM_UP_FS = `in vec2 uv; out vec4 oCol; uniform sampler2D uSrc, uAdd; uniform vec2 uPx;
void main(){
  vec3 s = vec3(0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) s += textureLod(uSrc, uv + vec2(x, y)*uPx, 0.).rgb*float((2 - abs(x))*(2 - abs(y)));
  oCol = vec4(textureLod(uAdd, uv, 0.).rgb + s/16.*.85, 1.);
}`;

export const FINAL_FS = `in vec2 uv; out vec4 oCol; uniform sampler2D uSrc, uBloom; uniform vec2 uRes; uniform float uTime, uExp, uFade;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 tone(vec3 x){
  // Filmic curve with a little cross-talk, so hot lamps go cream and not yellow.
  x = mat3(.88, .06, .06, .09, .86, .05, .03, .08, .89)*x;
  return (x*(2.51*x + .03))/(x*(2.43*x + .59) + .14);
}
void main(){
  vec3 c = textureLod(uSrc, uv, 0.).rgb + textureLod(uBloom, uv, 0.).rgb*.16;
  vec2 q = uv - .5; c *= 1. - dot(q, q)*.55;
  c = tone(c*uExp);
  // Ink: shadows sit on a printed navy, highlights on cream stock.
  float l = dot(c, vec3(.3, .55, .15));
  c = max(mix(vec3(l), c, 1.16), 0.);
  c = c*(1. + .16*smoothstep(.02, .5, l)) - .0012;
  c += vec3(.0012, .0022, .0085)*(1. - smoothstep(0., .12, l));
  c = pow(clamp(c, 0., 1.), vec3(1./2.2));
  // Lithographic grain, strongest in the mid tones.
  float g = hash(floor(uv*uRes) + fract(uTime)*61.) - .5;
  c += g*.055*(1. - abs(l*2. - .7)*.6);
  oCol = vec4(c*uFade, 1.);
}`;


/* ---- The 19.04 and the person on it ------------------------------------- */

export const TRAIN_VS = COMMON + WORLDLINES + `
uniform mat4 uVP; uniform float uBranch;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUv; layout(location=3) in vec4 aC;
out vec3 vP; out vec3 vN; out vec2 vUv; out vec4 vCol; flat out int vMat; out float vSeen; out vec3 vO; out float vRoll;
float g(vec3 q, float t){ vec3 v; return t + distance(trainPos(q, t, v), uEye)*uInvC; }
float dg(vec3 q, float t){ vec3 v; vec3 x = trainPos(q, t, v) - uEye; return 1. + dot(v, x)/max(length(x), .01)*uInvC; }
void main(){
  vec3 q = aP, v; int m = int(aC.a);
  float lo = uTTrain - 170., hi = uTTrain + .01, fold = lo;
  bool two = dg(q, lo) < 0.;
  if (two) { for (int i = 0; i < 24; i++) { float md = .5*(lo + hi); if (dg(q, md) < 0.) lo = md; else hi = md; } fold = .5*(lo + hi); }
  vSeen = uT - g(q, fold);
  float a, b, t;
  if (uBranch > 0.) { a = fold; b = max(uT, fold + .001); for (int i = 0; i < 26; i++) { t = .5*(a + b); if (g(q, t) < uT) a = t; else b = t; } }
  else { a = uTTrain - 170.; b = fold; for (int i = 0; i < 26; i++) { t = .5*(a + b); if (g(q, t) > uT) a = t; else b = t; } if (!two) vSeen = -1.; }
  t = .5*(a + b); if (vSeen < 0.) t = fold;
  // Triangles across the fold reach right up to it, so the two images stay joined.
  vSeen = step(0., vSeen);
  vec3 x = trainPos(q, t, v); float roll = trainPos(vec3(0), t, v).z/1.02;
  if (aUv.x > 76.5 && aUv.x < 77.5) x.yz += .36*vec2(-sin(roll), cos(roll));
  // It breathes a little on its springs while it moves.
  x.y += .012*sin(t*9. + q.z)*min(length(v), 1.);
  vP = x; vN = aN; vUv = aUv; vO = aP; vCol = vec4(aC.rgb/255., 1.); vMat = m; vRoll = roll;
  gl_Position = uVP*vec4(x, 1.);
}`;

export const TRAIN_FS = LIT.replace('in vec2 vUv;', 'in vec2 vUv; in float vSeen; in vec3 vO; in float vRoll;') + `
void main(){
  if (vSeen < 1e-4) discard;
  vec3 p = vP, V = normalize(uEye - p), N = normalize(vN), alb = pow(vCol.rgb, vec3(2.2))*1.25, emi = vec3(0);
  if (uScreen.z > .5 && p.y < -.001) discard;
  if (dot(N, V) < 0.) N = -N;
  float gloss = .3, t = seen(p);
  if (vMat == 13) {
    gloss = 1.1;
    float s = vUv.y, u = abs(vUv.x - .5), f = fwidth(vUv.x) + 1e-5;
    if (s < 900.) {
      // Four gold whiskers that all start at the nose.
      float w = .0065, g = 0.;
      for (int i = 0; i < 4; i++) { float c = .345 + float(i)*.034; g = max(g, 1. - smoothstep(w, w + f, abs(u - c))); }
      g *= smoothstep(.25, .8, s);
      alb = mix(alb, vec3(.88, .52, .12), g); emi += vec3(.05, .028, .006)*g;
      // Cab window.
      if (s > 12.4 && s < 14.6 && s < 90.) { vec2 q = vec2(s - 13.5, vO.y - 1.72); float bx = max(abs(q.x) - .72, abs(q.y) - .32); float e = smoothstep(.02, .0, bx)*step(.62, abs(N.x)); alb = mix(alb, vec3(.02), e); emi += e*vec3(1., .45, .15)*.8; }
      if (s > 90.) alb = mix(alb, vec3(.03, .025, .025), smoothstep(2.05, 2.1, vO.y));
    } else {
      float z = mod(s, 100.), side = step(.55, abs(N.x));
      alb = mix(alb, vec3(.075, .07, .07), smoothstep(2.34, 2.38, vO.y));
      float y = vO.y, fy = fwidth(y) + 1e-4, g = 0.;
      for (int i = 0; i < 4; i++) g = max(g, 1. - smoothstep(.022, .022 + fy, abs(y - (.12 + float(i)*.13))));
      alb = mix(alb, vec3(.88, .52, .12), g*side); emi += vec3(.05, .028, .006)*g*side;
      // Windows, with people in them.
      float door = min(abs(z - 1.1), abs(z - 16.9)), k = (z - 2.1)/1.533, id = floor(k), x = (fract(k) - .5)*1.533;
      vec2 h = vec2(.56, .42), q = vec2(x, y - 1.62); bool win = k > 0. && k < 9.;
      if (door < .5) { h = vec2(.24, .42); q.x = z < 9. ? z - 1.1 : z - 16.9; win = true; }
      vec2 r = abs(q) - h + .08; float bx = length(max(r, 0.)) + min(max(r.x, r.y), 0.) - .08, fb = fwidth(bx) + 1e-4;
      if (win && side > .5) {
        float rim = 1. - smoothstep(.0, fb, abs(bx - .03) - .028);
        alb = mix(alb, vec3(.80, .50, .16), rim);
        float in1 = 1. - smoothstep(0., fb, bx);
        float hd = hash(vec2(id, floor(s/100.) + sign(vO.x)*3.)), hx = (hd - .5)*.7;
        float who = door < .5 ? 1. : min(length((q - vec2(hx, -.10))*vec2(1., .85)) - .12, max(abs(q.x - hx) - .24 + max(q.y + .18, 0.)*1.2, q.y + .18));
        float hat = door < .5 ? 1. : max(abs(q.x - hx) - (hd > .5 ? .2 : .13), abs(q.y - .02) - .02);
        float sil = 1. - smoothstep(0., fb, min(who, hat)); if (hd > .72) sil = 0.;
        vec3 glow = mix(vec3(1., .58, .22), vec3(1., .74, .42), smoothstep(-.4, .4, q.y))*1.35;
        glow *= mix(1., .55, smoothstep(.36, .5, abs(q.x))) ;
        emi = mix(emi, mix(glow, vec3(.05, .02, .01), sil*.93), in1); alb = mix(alb, vec3(.02), in1);
      }
      if (door < .62) alb *= 1. - .6*(1. - smoothstep(.008, .02, abs(door - .56)))*side*step(y, 2.3);
    }
  } else if (vMat == 16) {
    float r = length(vUv), R = vCol.r*255./100., a = atan(vUv.y, vUv.x) + vRoll*1.02/R;
    float sp = abs(fract(a/6.2832*(R > .8 ? 16. : 10.)) - .5)/(R > .8 ? 16. : 10.)*6.2832*r;
    if (r < .86 && r > .22 && sp > .035/R) alb = vec3(.012); else alb = vec3(.42, .035, .04);
    if (r > .93) alb = vec3(.5); if (R > .8 && dot(vUv, vec2(cos(-vRoll), sin(-vRoll))) > .30 && r < .8) alb = r > .60 && r < .84 ? vec3(.3, .02, .03) : alb;
  } else if (vMat == 15) {
    oCol = vec4(vec3(1., .93, .78)*9., 1.); return;
  }
  if (vMat == 13) {
    // Varnish: a broad sheen and a cool edge from the roof.
    float fr = pow(1. - sat(dot(N, V)), 4.); vec3 Rr = reflect(-V, N);
    emi += fr*(vec3(.014, .020, .050) + vec3(1., .6, .26)*.05*smoothstep(.0, .5, Rr.y)) + sky(Rr)*fr*.5*step(0., Rr.y)*dayAt(p, t);
  }
  oCol = vec4(lit(p, N, V, alb, gloss, .1) + emi, 1.);
}`;

export const HER_VS = COMMON + PERSON_POSE.replace('uniform float uTHats, uTTrain, uBeat;', 'uniform float uTHats, uBeat;') + WORLDLINES + UNPACK + `
uniform mat4 uVP; uniform float uBranch; uniform vec4 uHerCols;
out vec3 vP; out vec3 vN; out vec3 vO; flat out vec4 vI; flat out vec3 vC0; flat out vec3 vC1; flat out vec3 vC2; flat out vec2 vB; out float vSeg; out float vSeen;
float g(float t){ vec3 v; return t + distance(herPos(t, v) + vec3(0., 1.3, 0.), uEye)*uInvC; }
float dg(float t){ vec3 v; vec3 x = herPos(t, v) + vec3(0., 1.3, 0.) - uEye; return 1. + dot(v, x)/max(length(x), .01)*uInvC; }
void main(){
  float t0 = uTRun, t1 = uTRun + runDur(), lo = t0 + .001, hi = t1 + .01, fold = t0;
  bool two = dg(lo) < 0.;
  if (two) { for (int i = 0; i < 24; i++) { float md = .5*(lo + hi); if (dg(md) < 0.) lo = md; else hi = md; } fold = .5*(lo + hi); }
  float gs = g(t0), gf = g(fold), a, b, t; vSeen = 1.;
  // Branch 0: here. 1: running, the wrong way round. 2: still in the doorway.
  if (uBranch < .5) { vSeen = uT - gf; a = fold; b = max(uT, fold + .01); for (int i = 0; i < 26; i++) { t = .5*(a + b); if (g(t) < uT) a = t; else b = t; } }
  else if (uBranch < 1.5) { vSeen = two ? min(uT - gf, gs - uT) : -1.; a = t0; b = fold; for (int i = 0; i < 26; i++) { t = .5*(a + b); if (g(t) > uT) a = t; else b = t; } }
  else { vSeen = two ? gs - uT : -1.; a = uTTrain - 5.; b = t0; for (int i = 0; i < 26; i++) { t = .5*(a + b); if (g(t) < uT) a = t; else b = t; } if (g(uTTrain - 5.) > uT) vSeen = -1.; }
  t = .5*(a + b); vSeen = step(0., vSeen);
  vec3 vel, base = herPos(t, vel); float sp = length(vel), k = smoothstep(.3, 5., sp);
  vec3 run = normalize(uRunTo - uRunFrom);
  Pose q; q.open = 0.; q.hat = 0.; q.spin = 0.; q.up = 0.; q.bob = 0.; q.run = k;
  // Run cycle.
  float ph = (t - t0)*2.*PI*1.65, s0 = sin(ph), s1 = sin(ph + PI);
  q.ll = vec2(.95*s0 + .15, .55 + .75*max(0., sin(ph - 1.9)))*k; q.rl = vec2(.95*s1 + .15, .55 + .75*max(0., sin(ph + PI - 1.9)))*k;
  q.la = mix(vec2(.05, .16), vec2(-.35*s0 + .1, .5), k); q.ra = mix(vec2(.05, .16), vec2(-.9*s1 + .1, 1.4), k);
  q.lin = -.03 - .06*k; q.rin = -.03 - .06*k; q.lean = .26*k; q.nod = -.14*k; q.turn = 0.; q.bob = .055*abs(cos(ph))*k;
  // Waving from the door, and again when she gets here.
  float w = smoothstep(uTTrain + 5., uTTrain + 5.6, t)*(1. - smoothstep(t0 - .5, t0 - .1, t));
  w = max(w, smoothstep(t1 + 1.6, t1 + 2.1, t)*(1. - smoothstep(t1 + 4.2, t1 + 4.8, t))*.8);
  q.ra = mix(q.ra, vec2(2.55, .45 + .35*sin(t*9.)), w); q.rin = mix(q.rin, -.25, w);
  // Out of breath.
  float br = exp(-max(t - t1, 0.)*.22)*step(t1, t); q.lean += .05*br*sin((t - t1)*5.); q.bob += .008*br*sin((t - t1)*5.);
  if (t > t1) { q.turn = .10*sin(t*.5); q.nod = -.05 + .03*sin(t*.7); }
  float o = t - uTBrolly;
  q.up = max(q.up, smoothstep(-.62, -.12, o)); q.open = smoothstep(-.10, .10, o) + .12*sin(o*26.)*exp(-max(o, 0.)*9.)*step(0., o);
  q.ra = mix(q.ra, vec2(.42, 1.95), smoothstep(-.62, -.12, o));
  if (o > 0.) { float bar = o/uBeat/3., f = fract(bar), snap = smoothstep(0., .10, f)*(1. - smoothstep(.13, .36, f))*step(1.5, bar)*step(bar, 40.5); q.open *= 1. - .62*snap; q.ra.x += snap*.5; q.ra.y -= snap*.3; q.spin = (floor(bar) + smoothstep(0., .42, f))*PI/4.; q.turn = 0.; q.bob = .02*abs(sin(o/uBeat*PI))*step(bar, 42.); if (bar > 42.) q.spin = 42.*PI/4.; }
  float bone = aUv.x; vec3 p = posed(aP, bone, q), n;
  if (bone > 99.) {
    vec3 a = posed(aP + vec3(.004, 0., 0.), bone, q) - posed(aP - vec3(.004, 0., 0.), bone, q), b = posed(aP + vec3(0., .03, 0.), bone, q) - posed(aP - vec3(0., .03*step(.05, aP.y), 0.), bone, q);
    n = normalize(cross(b, a));
  } else n = normalize(posed(aP + aN*.01, bone, q) - p);
  if ((bone > 99. || abs(bone - 10.) < .5) && o < -.6) p = vec3(0., -9., 0.);   // her umbrella stays out of the way until it is wanted
  vec2 look = uEyeReal.xz - base.xz; float yaw = mix(atan(look.x, look.y), atan(run.x, run.z), smoothstep(.0, 2., sp));
  if (t < t0) yaw = mix(-PI*.5, yaw, smoothstep(uTTrain + 4., uTTrain + 5., t));
  ry(p, vec3(0), yaw); ry(n, vec3(0), yaw);
  vP = p*.96 + base; vN = n; vO = aP; vSeg = aP.z;
  vI = vec4(3.2, aC.r, .96, 0.); vC0 = unpackC(uHerCols.x); vC1 = unpackC(uHerCols.y); vC2 = unpackC(uHerCols.z); vB = vec2(bone, 0.);
  gl_Position = uVP*vec4(vP, 1.);
}`;
export const HER_FS = PERSON_FS.replace('in float vSeg;', 'in float vSeg; in float vSeen;').replace('void main(){', 'void main(){\n  if (vSeen < 1e-4) discard;');

/* ---- The name over the platforms ---------------------------------------- */

export const SIGN_VS = COMMON + `
uniform mat4 uVP; uniform vec4 uAt; uniform vec2 uSize; out vec2 vUv; out vec3 vP;
void main(){ vec2 q = vec2(gl_VertexID&1, gl_VertexID>>1); vUv = q; vP = uAt.xyz + vec3((q - .5)*uSize, 0.)*uAt.w; gl_Position = uVP*vec4(vP, 1.); }`;
export const SIGN_FS = COMMON + `
in vec2 vUv; in vec3 vP; out vec4 oCol; uniform sampler2D uTex; uniform vec2 uSignT; uniform float uGain;
void main(){
  float t = seen(vP), on = step(uSignT.x, t)*step(t, uSignT.y); if (on < .5) discard;
  // Cold tubes stutter before they catch.
  float a = t - uSignT.x, fl = a < .5 ? step(.45, fract(sin(floor(a*22.)*12.9)*43758.5)) : 1.;
  vec4 s = texture(uTex, vUv);
  oCol = vec4((s.r*vec3(1., .80, .50)*3.4 + s.g*vec3(1., .16, .05)*2.6 + s.b*vec3(1., .25, .08)*.5)*fl*uGain, 1.);
}`;

const toShadow = (vs, how) => vs.replace('gl_Position = uVP*vec4(x, 1.);', how === 'lamp' ? 'parab(x);' : 'gl_Position = uSunM*vec4(x, 1.);').replace('gl_Position = uVP*vec4(vP, 1.);', how === 'lamp' ? 'parab(vP);' : 'gl_Position = uSunM*vec4(vP, 1.);').replace('void main(){', (how === 'lamp' ? PARAB : '') + '\nvoid main(){');
export const SEEN_FS = `in float vSeen; void main(){ if (vSeen < 1e-4) discard; }`;
export const LAMPSH_TRAIN_VS = toShadow(TRAIN_VS, 'lamp'), SUNSH_TRAIN_VS = toShadow(TRAIN_VS, 'sun'), LAMPSH_HER_VS = toShadow(HER_VS, 'lamp'), SUNSH_HER_VS = toShadow(HER_VS, 'sun');
