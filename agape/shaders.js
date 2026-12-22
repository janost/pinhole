'use strict';
// GLSL for the bathhouse. One std140 block of globals is shared by every program.
const SH = {};

SH.frame = `
layout(std140) uniform Frame {
  mat4 uVP; mat4 uSM;
  vec4 uCam;      // xyz, time
  vec4 uSun;      // direction towards the light, strength
  vec4 uSunC;     // colour, sky brightness in the star holes
  vec4 uTop;      // ambient from above, water roughness
  vec4 uBot;      // light bounced off the water, caustic gain
  vec4 uFog;      // steam colour, density
  vec4 uOrb;      // the breath: xyz, strength
  vec4 uOrbC;     // colour, radius
  vec4 uGlow;     // colour of breath inside a mouth, gain
  vec4 uWoodA; vec4 uWoodB; vec4 uWater;  // uWater.a = milkiness
  vec4 uMisc;     // inhale 0..1, wave front z, wave strength, hall seed
  vec4 uKey;      // light from the giant's throat: xyz, strength
  vec4 uFace;     // light on the giant's face: rgb, unused
  vec4 uRes;      // render size, 1/size
  vec4 uArch;     // the building is a darker cut of the same tree
  vec4 uPaint[8]; // hair, cloth
};`;

SH.lib = `
uniform sampler3D tCut;    // rgb: offset to the nearest gouge centre, a: id
uniform sampler3D tNoise;  // r fbm, g fbm, b fine, a billow
uniform sampler3D tAir;    // r vapour, g glow, on the hall grid
uniform sampler2D tGobo;   // the vault's star holes projected along the sun
uniform highp sampler2DShadow tShadow;
const vec3 AIR0 = vec3(-18., 0., -47.), AIRS = vec3(36., 20., 52.);
vec2 goboUV(vec3 p){ vec2 q = p.xz - uSun.xz / uSun.y * p.y; return vec2(q.x / 60. + .5, q.y / 8.4); }
float inHall(float z){ return smoothstep(2.6, 1.2, z) * smoothstep(-46., -44., z); }
float sunHole(vec3 p, float lod){ return textureLod(tGobo, goboUV(p), lod).r * inHall(p.z); }
vec3 qrot(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float hash1(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
// light from the throat only gets out through the open mouth
float maw(vec3 w){ float d = w.z - uKey.z; if (d < 1.5) return 1.; if (d < 11.) return smoothstep(4., 3., abs(w.x)) * smoothstep(5.2, 4.2, w.y); vec2 a = uKey.xy + (w.xy - uKey.xy) * 11. / d; return smoothstep(3.6, 2.2, abs(a.x)) * smoothstep(3.9, 2.9, a.y); }
vec2 hash2(float n){ return fract(sin(vec2(n * 127.1, n * 311.7)) * vec2(43758.5453, 22578.1459)); }
float caustic(vec2 p, float t){
  vec2 q = p * .33; float a = texture(tNoise, vec3(q, t * .035)).r, b = texture(tNoise, vec3(q * 1.37 + 3.1, .5 - t * .028)).r;
  return pow(clamp(1. - abs(a - b) * 5.2, 0., 1.), 5.);
}`;

// ---------- wood -------------------------------------------------------------
SH.woodVS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aM; layout(location=3) in vec4 aA;
layout(location=4) in vec4 i0; layout(location=5) in vec4 i1; layout(location=6) in vec4 i2; layout(location=7) in vec4 i3;
${SH.frame}
uniform float uS; uniform vec4 uEye; uniform highp int uKind; // 0 head, 1 body, 2 architecture
uniform float uDrop;
out vec3 vP, vNo, vW; out vec4 vM; out vec3 vA; out vec3 vE; flat out vec4 vQ; flat out vec4 vI; flat out int vId;
vec3 qrot(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
vec3 rx(vec3 q, float a){ float c = cos(a), s = sin(a); return vec3(q.x, q.y * c - q.z * s, q.y * s + q.z * c); }
vec3 ry(vec3 q, float a){ float c = cos(a), s = sin(a); return vec3(q.x * c + q.z * s, q.y, -q.x * s + q.z * c); }
void main(){
  vec3 q = aP * uS, n = aN; int id = int(aA.w * 255. + .5); vId = id; vE = vec3(0.);
  vec3 tex = q, w;
  if (uKind == 0) {
    if (id == 1) { vec3 h = vec3(0., -.03, -.08); q = rx(q - h, i2.x) + h; q.y -= uDrop * i2.x; n = rx(n, i2.x); }
    else if (id >= 2) {
      vec3 h = vec3((id == 2 || id == 4) ? uEye.x : -uEye.x, uEye.yz);
      if (id >= 4) { q = rx(q - h, i2.y) + h; n = rx(n, i2.y); }
      else { vE = rx(ry(q - h, -i2.z), i2.w) / uEye.w; }
    }
    w = i0.xyz + qrot(i1, q * i0.w); n = qrot(i1, n);
  } else if (uKind == 1) {
    float up = smoothstep(-1.75, -1.05, q.y) * smoothstep(-.62, -.95, q.y) * smoothstep(.62, .35, abs(q.x));
    q.z += up * i2.x * (.055 + .06 * smoothstep(-.1, .2, q.z)); q.y += i2.x * .045 * smoothstep(-1.6, -.9, q.y) * (1. - smoothstep(.3, .6, q.z)); q.x *= 1. + i2.x * .035 * up;
    w = i0.xyz + qrot(i1, q * i0.w); n = qrot(i1, n);
  } else {
    q *= i2.xyz; tex = q; n = normalize(n / i2.xyz);
    w = i0.xyz + qrot(i1, q); n = qrot(i1, n);
  }
  vP = tex; vNo = n; vW = w; vM = aM; vA = aA.xyz; vQ = i1; vI = i3;
  gl_Position = uVP * vec4(w, 1.);
}`;

SH.woodCommon = `
in vec3 vP, vNo, vW; in vec4 vM; in vec3 vA; in vec3 vE; flat in vec4 vQ; flat in vec4 vI; flat in int vId;
uniform vec4 uEye; uniform highp int uKind;
layout(location=0) out vec4 oC;`;

SH.lights = `
float ggx(float nh, float a){ float d = nh * nh * (a * a - 1.) + 1.; return a * a / (3.1416 * d * d + 1e-5); }
float sunShadow(vec3 w, vec3 n){
  vec4 s = uSM * vec4(w + n * .05, 1.); vec3 c = s.xyz * .5 + .5; if (c.x < 0. || c.y < 0. || c.x > 1. || c.y > 1. || c.z > 1.) return 1.;
  const float e = 1. / 2048.; float r = 0.;
  r += texture(tShadow, c + vec3(-e, -.6 * e, -.0008)); r += texture(tShadow, c + vec3(.7 * e, -e, -.0008)); r += texture(tShadow, c + vec3(-.5 * e, e, -.0008)); r += texture(tShadow, c + vec3(e, .8 * e, -.0008));
  return r * .25;
}
// everything that lights a surface point; returns diffuse irradiance, adds highlights to spec
float vWz;
vec3 light(vec3 w, vec3 n, vec3 v, float ao, float rough, float f0, float wrap, float giant, out vec3 spec){
  vWz = w.z; vec3 e = vec3(0.); spec = vec3(0.); float hall = inHall(w.z);
  float fres = f0 + (1. - f0) * pow(1. - max(dot(n, v), 0.), 5.);
  // sun through the stars
  vec3 L = uSun.xyz; float nl = dot(n, L), s = 0.;
#ifndef CHEAP
  if (nl > -wrap && hall > 0.) s = sunHole(w, 1.6) * sunShadow(w, n);
#else
  s = sunHole(w, 2.5);
#endif
  vec3 S = uSunC.rgb * uSun.w * s; e += S * max((nl + wrap) / (1. + wrap), 0.);
  vec3 h = normalize(L + v); spec += S * ggx(max(dot(n, h), 0.), rough) * max(nl, 0.) * fres * .8;
  // sky light spilling from the vault, water light from below
  float up = n.y * .5 + .5; ao = ao * mix(ao, 1., .35); vec3 amb = mix(uBot.rgb, uTop.rgb, up * up) * .75;
  amb += uTop.rgb * 2.1 * pow(max(dot(n, normalize(vec3(-.5, .62, .6))) * .9 + .1, 0.), 1.3); // the vault as one big soft window, up and to the left
  e += amb * ao * mix(.35, 1., hall);
  spec += mix(uBot.rgb, uTop.rgb, clamp(reflect(-v, n).y * .5 + .5, 0., 1.)) * fres * ao * (1. - rough) * 1.6 * hall;
#ifndef CHEAP
  // ripples of light thrown up by the bath
  float c = caustic(w.xz + n.xz * .6 + vec2(w.y * .35, w.y * .21), uCam.w);
  e += uBot.rgb * uBot.a * c * (1. - .75 * up) * exp(-w.y * .055) * ao * hall;
#endif
  // the breath
  vec3 d = uOrb.xyz - w; float r2 = dot(d, d); d *= inversesqrt(r2);
  float at = uOrb.w / (r2 + .22), on = dot(n, d); vec3 O = uOrbC.rgb * at;
  e += O * max((on + .25) / 1.25, 0.) * mix(.45, 1., ao);
  h = normalize(d + v); spec += O * ggx(max(dot(n, h), 0.), max(rough, .12)) * max(on, 0.) * fres * .6;
  // mouths alight nearby
  vec2 air = texture(tAir, (w + n * .9 - AIR0) / AIRS).rg; e += uGlow.rgb * air.g * uGlow.a * 2.6 * mix(.4, 1., ao);
  // the giant's throat, and the glow upon his face
  d = uKey.xyz - w; r2 = dot(d, d); d *= inversesqrt(r2); float k = uKey.w > .5 ? uKey.w / (r2 + 40.) * maw(w) : 0.; on = dot(n, d);
  if (giant < .5) { e += uGlow.rgb * k * max((on + .15) / 1.15, 0.) * ao; h = normalize(d + v); spec += uGlow.rgb * k * ggx(max(dot(n, h), 0.), max(rough, .15)) * max(on, 0.) * fres * .5; }
  else { vec3 kd = normalize(vec3(-.55, .5, .7)); e += uFace.rgb * max(dot(n, kd) * .85 + .15, 0.) * mix(.25, 1., ao); e += uGlow.rgb * uKey.w * .0014 * max(-n.y * .8 + n.z * .2, 0.); if (vWz < -40.5) e += uGlow.rgb * uKey.w / (r2 + 40.) * max(on, 0.); }
  return e;
}
vec3 fogged(vec3 c, vec3 w){ return c; }`;

SH.woodFS = `#version 300 es
precision highp float; precision highp sampler3D; precision highp sampler2DShadow;
${SH.frame}${SH.lib}${SH.woodCommon}${SH.lights}
void main(){
#ifdef CHEAP
  if (vW.y < -.02) discard;
#endif
  vec3 no = normalize(vNo), v = uCam.xyz - vW; float dist = length(v); v /= dist;
  float seed = vI.x, curv = vA.y, ao = vA.x; bool arch = uKind == 2, giant = vI.w > .5;
  float gs = giant ? 1. : 1.; vec3 p = vP + (arch ? vec3(seed * 7.) : vec3(0.));
  vec3 sd = vec3(hash1(seed), hash1(seed + 3.7), hash1(seed + 9.1));

  // timber: growth rings round a pith somewhere behind the block, cut across by the carving
  vec3 g = arch ? p * .42 : p; float detail = giant ? 1. : 1.;
  vec4 nz = texture(tNoise, g * .55 + sd * 5.);
  vec2 pith = (sd.xy - .5) * vec2(1.6, .7) + vec2(0., -.95); vec2 rr = g.xz - pith + (nz.rg - .5) * .28 + g.y * (sd.zx - .5) * .35;
  float ringF = giant ? 34. : arch ? 15. : 24.; float r = length(rr) * ringF + texture(tNoise, g * vec3(2.6, .5, 2.6) + sd).r * 1.3;
  float fw = fwidth(r), t = fract(r), ring = smoothstep(.05, .8, t) * smoothstep(1., .9, t); ring = mix(ring, .42, smoothstep(.12, .7, fw));
  float fib = texture(tNoise, vec3(g.xz * 9., g.y * .55) + sd.yzx).b;
  // tool marks finer than the mesh carries
  vec3 cs = (arch ? p * vec3(1.) : giant ? p * 5.2 : p * 1.9) * (arch ? .33 : 1.);
  vec4 cut = texture(tCut, cs + sd.zxy); vec3 cd = (cut.xyz - .5) * 2.;
  cd -= no * dot(cd, no);
  float flesh = 1. - max(vA.z, max(vM.a, vId == 2 || vId == 3 ? 1. : 0.));
  float paintB = vM.b, paintG = vM.g;
  float bump = (arch ? .28 : giant ? .2 : .085) * flesh * (1. - .75 * paintG) * (1. - .5 * paintB);
  vec3 n = normalize(no + cd * bump + (vec3(fib, nz.b, nz.a) - .5) * .03 * flesh);

  vec3 wood = mix(uWoodA.rgb, uWoodB.rgb, clamp(ring * .4 + ((fib - .5) * (arch ? .6 : .38) + (nz.r - .5) * .3) * mix(1., .35, smoothstep(5., 18., dist)) + .02, 0., 1.));
  wood *= .86 + .3 * sd.z; wood = mix(wood, wood.gbr * .8 + wood * .3, .06 * (sd.x - .5));
  wood *= .9 + .16 * cut.a;
  if (arch) wood *= uArch.rgb; vec3 col = wood;
  // old paint: rubbed off the ridges, thick in the hollows
  float wear = smoothstep(.56, .86, curv + (fib - .5) * .55 + (nz.g - .5) * .5);
  vec3 hairC = uPaint[int(sd.x * 3.999)].rgb, clothC = uPaint[4 + int(sd.y * 3.999)].rgb;
  float gold = 0.;
  if (!arch) {
    col = mix(col, mix(col * .5, hairC, .82), paintG * (1. - .5 * wear));
    col = mix(col, clothC * (.8 + .4 * fib), paintB * (1. - .75 * wear) * .93);
    col = mix(col, vec3(.46, .07, .045) * (.5 + .95 * fib) * mix(1.12, .72, ring), vM.r * (vM.a > .02 || giant ? .93 : .8 - .5 * wear));
    gold = paintB * (1. - wear) * uPaint[4 + int(sd.y * 3.999)].a + paintG * uPaint[int(sd.x * 3.999)].a * (1. - wear);
  } else if (vId == 9) col = mix(col, vec3(.4, .07, .04), .45);
  col *= mix(.42, 1., smoothstep(.1, .47, curv)) * mix(1., 1.2, smoothstep(.55, .8, curv)); // wax in the cuts, light on the edges
  float rough = .52 - .12 * fib, f0 = .04;
  vec3 em = vec3(0.);

  if (vId == 2 || vId == 3) {
    vec3 ed = normalize(vE); float er = length(ed.xy) + (ed.z < 0. ? 2. : 0.), aa = max(fwidth(er), .012);
    vec3 iris = mix(uPaint[int(sd.z * 3.99)].rgb * 1.2, vec3(.12, .3, .26) + .12 * sd, .75); float spokes = texture(tNoise, vec3(atan(ed.y, ed.x) * 1.3, er * .4, sd.x)).b;
    col = vec3(.80, .74, .62) * (.9 + .2 * nz.b); col = mix(col, vec3(.5, .16, .1), smoothstep(.55, 1.25, er) * .45);
    float R = .47, Pp = .2 + .09 * vI.y;
    col = mix(col, vec3(.05, .035, .03), smoothstep(R + aa, R - aa, er)); col = mix(col, iris * (.45 + 1.1 * spokes), smoothstep(R - .05 + aa, R - .05 - aa, er)); col = mix(col, vec3(.012), smoothstep(Pp + aa, Pp - aa, er));
    rough = .1; n = normalize(no); ao = 1.;
  } else if (vA.z > .02) { col = mix(col, vec3(.74, .66, .5) * (.8 + .3 * fib), vA.z); rough = mix(rough, .22, vA.z); }

  // damp: everything near a waterline is dark and shiny
  float lvl = vI.z, damp = 0.;
  if (!giant && vId != 9) { float h = vW.y - lvl; damp = smoothstep(.75, .0, h + (nz.r - .5) * .8 + (fib - .5) * .3) * .85; damp = max(damp, .22); }
  else if (giant) damp = smoothstep(3., .0, vW.y + (nz.r - .5) * 3.) * .8;
  else damp = .75;
  damp *= flesh; col *= mix(1., .55, damp); rough = mix(rough, .17, damp); f0 = mix(f0, .055, damp);
  if (vId == 8) { // overflow slipping down the front of each trough
    vec2 q = vec2(vW.z * 2.2, vW.y * .42 + uCam.w * .22); float f1 = texture(tNoise, vec3(q, seed)).b, f2 = texture(tNoise, vec3(q * vec2(1.9, 1.3) + .3, seed + uCam.w * .02)).b;
    float film = smoothstep(.42, .75, f1 * .6 + f2 * .5); n = normalize(n + vec3(0., (f1 - .5) * .5, (f2 - .5) * .7) * film); rough = mix(rough, .09, film); f0 = mix(f0, .09, film); col *= 1. - .22 * film;
  }
  if (gold > .01) { rough = mix(rough, .3, gold); f0 = mix(f0, .75, gold); col = mix(col, col * .45, gold); }

  vec3 sp; vec3 e = light(vW, n, v, ao, rough, f0, .22, giant ? 1. : 0., sp);
  if (gold > .01) sp *= mix(vec3(1.), vec3(1.25, .86, .4) * 1.5, gold);
  vec3 c = col * e + sp * mix(.6, 1., ao);
  if (vId == 2 || vId == 3) { // a point of the breath's own light in every eye
    vec3 R = reflect(-v, no); vec3 od = normalize(uOrb.xyz - vW); c += uOrbC.rgb * smoothstep(.985, .995, dot(R, od)) * 2.2 * min(uOrb.w, 1.5);
    c += uTop.rgb * 2. * smoothstep(.9, .94, dot(R, normalize(vec3(-.3, .75, .6))));
  }
  float lit = vI.y, deep = vM.a * vM.a; em += mix(uGlow.rgb * vec3(1., .55, .35), uGlow.rgb * 1.5, deep * min(lit, 1.2)) * deep * lit * (uKind == 1 ? 1.2 : 2.2) * (vA.z > .5 ? .2 : 1.) * (giant ? .12 : 1.);
  oC = vec4(min(c + em, vec3(24.)), 1.);
}`;

SH.shadowFS = `#version 300 es
precision mediump float; void main(){}`;

// ---------- vault ----------------------------------------------------------------
SH.vaultVS = `#version 300 es
precision highp float; layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU;
${SH.frame}
out vec3 vW, vN; out vec2 vU; void main(){ vW = aP; vN = aN; vU = aU; gl_Position = uVP * vec4(aP, 1.); }`;
SH.vaultFS = `#version 300 es
precision highp float; precision highp sampler3D; precision highp sampler2DShadow;
${SH.frame}${SH.lib}${SH.lights}
in vec3 vW, vN; in vec2 vU; layout(location=0) out vec4 oC;
uniform vec4 uStar; // arc cells, arc length of vault half, bay, radius
float star(vec2 u, out float id){ // eight-pointed stars, two staggered rows a bay
  float bay = uStar.z * .5, row = floor(u.y / bay); vec2 c = vec2(u.x / uStar.x + .5 * mod(row, 2.), u.y / bay); vec2 i = floor(c), f = (fract(c) - .5) * vec2(uStar.x, bay); id = i.x * 17. + i.y;
  float cx = abs((i.x + .5 - .5 * mod(row, 2.)) * uStar.x); if (cx > uStar.y || cx < 1.) return 1.;
  vec2 a = abs(f), b = abs(vec2(f.x + f.y, f.x - f.y)) * .7071; float R = uStar.w; return min(max(a.x, a.y), max(b.x, b.y)) - R * .74;
}
void main(){
#ifdef CHEAP
  if (vW.y < 0.) discard;
#endif
  vec3 v = uCam.xyz - vW; float dist = length(v); v /= dist; vec3 n = normalize(vN); float id, s = star(vU, id);
  vec3 T = abs(n.z) > .9 ? vec3(1., 0., 0.) : normalize(cross(n, vec3(0., 0., 1.)));
  // boards
  float bw = .92, b = vU.x / bw, bi = floor(b), bf = fract(b); float jz = vU.y / 6. + hash1(bi) * 3.; float bid = bi * 13. + floor(jz) * 7.; float sd = hash1(bid);
  vec3 g = vec3(vU.x * .9, vU.y * .09, sd * 9.); vec4 nz = texture(tNoise, g); float fib = texture(tNoise, vec3(vU.x * 2.6, vU.y * .16, sd)).b;
  float r = (abs(bf - .3 - .4 * sd) * 2.4 + nz.r * .9 + vU.y * .06) * 9.; float fw = fwidth(r); float ring = mix(smoothstep(0., .8, fract(r)) * smoothstep(1., .9, fract(r)), .4, smoothstep(.3, 1., fw));
  vec4 cut = texture(tCut, vec3(vU.x * .3, vU.y * .16, sd)); vec3 cd = (cut.xyz - .5) * 2.;
  float gap = min(min(bf, 1. - bf) * bw, min(fract(jz), 1. - fract(jz)) * 6.); float gw = max(fwidth(vU.x) * 1.2, .02); float seam = smoothstep(gw, gw + .035, gap);
  vec3 wood = mix(uWoodA.rgb, uWoodB.rgb, clamp(ring * .5 + (fib - .5) * .7 + .15 + (nz.g - .5) * .5, 0., 1.)) * (.7 + .4 * sd) * (.85 + .25 * cut.a); wood *= mix(.18, 1., seam) * uArch.rgb;
  vec3 nn = normalize(n + (T * cd.x + vec3(0., 0., 1.) * cd.y) * .3);
  float ribz = abs(fract(vU.y / uStar.z) - .5) * uStar.z; float ao = mix(.45, 1., smoothstep(uStar.z * .5, uStar.z * .5 - 1.1, ribz)) * smoothstep(-.1, .35, s + .12);
  vec3 sp; vec3 e = light(vW, nn, v, ao, .55, .04, .1, 0., sp); vec3 c = wood * e + sp;
  // the holes have thickness: seen through the inner mouth, sky; otherwise the bright side wall
  float aa = fwidth(vU.y) * .8; float open = smoothstep(aa, -aa, s);
  if (open > 0.) {
    vec3 d = -v; float k = .5 / max(dot(d, -n), .12); vec2 u2 = vU + vec2(dot(d, T), d.z) * k; float i2, s2 = star(u2, i2); if (i2 != id) s2 = 1.;
    float sky = smoothstep(.03, -.03, s2);
    vec3 S = uSunC.rgb * uSunC.a * (.8 + .4 * hash1(id)); vec3 wall = wood * S * .22 * (1. + smoothstep(.5, 0., s2));
    c = mix(c, mix(wall, S, sky) * inHall(vW.z), open);
  } else c += uSunC.rgb * uSunC.a * .05 * exp(-s * 5.) * wood;
  oC = vec4(min(c, vec3(24.)), 1.);
}`;

// ---------- water --------------------------------------------------------------------
SH.waterVS = `#version 300 es
precision highp float; layout(location=0) in vec4 aP; // xyz, tier (-1 trench)
${SH.frame}
out vec3 vW; flat out float vT; void main(){ vW = aP.xyz; vT = aP.w; gl_Position = uVP * vec4(aP.xyz, 1.); }`;
SH.waterFS = `#version 300 es
precision highp float; precision highp sampler3D; precision highp sampler2DShadow;
${SH.frame}${SH.lib}${SH.lights}
in vec3 vW; flat in float vT; layout(location=0) out vec4 oC;
uniform sampler2D tMirror; uniform sampler2D tRipple; uniform vec4 uStar; uniform vec4 uRim; // first rim x, tread, figure spacing, unused
float ripH(vec2 u){ return texture(tRipple, u).r; }
void main(){
  vec3 v = uCam.xyz - vW; float dist = length(v); v /= dist; float t = uCam.w; bool main_ = vT < 0.;
  // small chop, fading with distance so it never shimmers
  vec2 q = vW.xz; float lod = clamp(log2(dist * .16), 0., 4.);
  vec3 a = textureLod(tNoise, vec3(q * .42 + vec2(t * .021, -t * .03), t * .05), lod).rgb - .5, b = textureLod(tNoise, vec3(q * 1.25 - vec2(t * .05, t * .02), t * .07 + .4), lod).rgb - .5;
  vec2 g = (a.rg * .55 + b.gb * .32) * (main_ ? .5 : .28) * uTop.a;
  float foam = 0.;
  if (main_) {
    vec2 u = vec2(q.x / 7.4 + .5, (q.y + 46.) / 72.), e = vec2(1. / 96., 1. / 864.); if (u.y < 1. && u.y > 0.) {
      vec2 d = vec2(ripH(u + vec2(e.x, 0.)) - ripH(u - vec2(e.x, 0.)), ripH(u + vec2(0., e.y)) - ripH(u - vec2(0., e.y))); g += d * 3.2; foam = smoothstep(.12, .5, abs(ripH(u))) * .4; }
  } else { // rings around each bather's chest
    float zc = (floor(q.y / uRim.z) + .5) * uRim.z, xc = sign(q.x) * (uRim.x + vT * uRim.y + .78); vec2 d = q - vec2(xc, zc); d.x *= 1.25; float r = length(d) + .001; float id = zc * 3.1 + vT * 7.;
    float w = cos(r * 17. - t * 2.6 + id) * exp(-max(r - .42, 0.) * 3.4); g += d / r * w * .16; foam = smoothstep(.62, .46, r) * .35;
  }
  vec3 n = normalize(vec3(-g.x, 1., -g.y)); float nv = max(dot(n, v), .02), F = .05 + .95 * pow(1. - nv, 4.2);
  F = min(F * 1.15, .92);
  // what it mirrors
  vec3 R = reflect(-v, n); R.y = abs(R.y); vec3 refl;
  if (main_) { vec2 s = gl_FragCoord.xy * uRes.zw; s += n.xz * vec2(.13, .1) * (1. / (1. + dist * .035)); refl = textureLod(tMirror, clamp(s, vec2(.002), vec2(.998)), 0.).rgb; }
  else {
    refl = mix(uBot.rgb, uTop.rgb, .4) * uWoodA.rgb * 1.3 * inHall(vW.z);
    // stars of the vault, found by following the reflected ray up to it
    vec3 o = vW - vec3(0., 7.66, 0.), iv = vec3(1. / 17.55, 1. / 12.1, 0.); vec3 oo = o * iv, dd = R * iv; float A = dot(dd.xy, dd.xy), B = dot(oo.xy, dd.xy), C = dot(oo.xy, oo.xy) - 1., D = B * B - A * C;
    if (D > 0.) { float k = (-B + sqrt(D)) / A; vec3 h = vW + R * k; refl += uSunC.rgb * uSunC.a * .75 * textureLod(tGobo, goboUV(h), 1.2).r * inHall(h.z); }
    vec2 air = texture(tAir, (vW + R * 1.4 - AIR0) / AIRS).rg; refl += uGlow.rgb * air.g * uGlow.a * 2.;
  }
  // milk
  vec3 sp; vec3 e = light(vW, n, v, 1., .06, .02, .6, 0., sp); float c = caustic(q * 1.3 + g * 1.5, t * 1.3);
  float vz = smoothstep(.0, 1., 1. - nv);
  vec3 body = uWater.rgb * e * (.62 + .5 * c * uWater.a) + uWater.rgb * uFog.rgb * .1;
  body = mix(body, uFog.rgb * dot(e, vec3(.33)) * .7, foam);
  oC = vec4(min(mix(body, refl, F) + sp * .9, vec3(24.)), 1.);
}`;
// ripple field in the trench: classic two-buffer wave equation
SH.quadVS = `#version 300 es
precision highp float; out vec2 u; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); u = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
SH.rippleFS = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform sampler2D tPrev; uniform vec4 uDrops[12]; uniform vec4 uSweep; // sweep: z, strength
void main(){
  vec2 e = 1. / vec2(textureSize(tPrev, 0)); vec2 c = texture(tPrev, u).rg;
  float s = texture(tPrev, u + vec2(e.x, 0.)).r + texture(tPrev, u - vec2(e.x, 0.)).r + texture(tPrev, u + vec2(0., e.y)).r + texture(tPrev, u - vec2(0., e.y)).r;
  float h = c.r + (c.r - c.g) * .985 + (s - 4. * c.r) * .22; h *= .9965; vec2 w = vec2((u.x - .5) * 7.4, u.y * 72. - 46.);
  for (int i = 0; i < 12; i++) { vec2 d = w - uDrops[i].xy; h += uDrops[i].w * exp(-dot(d, d) / (uDrops[i].z * uDrops[i].z)); }
  h += uSweep.y * .35 * exp(-pow((w.y - uSweep.x) / 1.5, 2.));
  o = vec4(clamp(h, -1.5, 1.5), c.r, 0., 1.);
}`;

// ---------- the air ----------------------------------------------------------------------
SH.airFS = `#version 300 es
precision highp float; precision highp sampler3D; precision highp sampler2DShadow;
in vec2 u; out vec4 o; ${SH.frame}${SH.lib}
uniform sampler2D tDepth; uniform mat4 uInv; uniform vec2 uJit;
void main(){
  float z = textureLod(tDepth, u, 0.).r; vec4 h = uInv * vec4(u * 2. - 1., z * 2. - 1., 1.); vec3 e = h.xyz / h.w, d = e - uCam.xyz; float L = length(d); d /= L; L = min(L, 62.);
  const int N = 26; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uJit, vec2(.06711056, .00583715))));
  float T = 1.; vec3 C = vec3(0.); float t = uCam.w, prev = .25; float ph = .55 + 1.7 * pow(max(dot(d, uSun.xyz), 0.), 5.) + .35 * pow(max(dot(d, uSun.xyz), 0.), 1.5);
  vec3 toOrb = uOrb.xyz - uCam.xyz; float inh = uMisc.x;
  for (int i = 0; i < N; i++) {
    float f = (float(i) + j) / float(N); float s = .25 + (L - .25) * f * mix(f, 1., .35); float dt = s - prev; prev = s; if (dt <= 0.) continue;
    vec3 p = uCam.xyz + d * s; float hall = inHall(p.z);
    vec3 pull = uOrb.xyz - p; float pr = length(pull); vec3 q = p + pull / (pr + .5) * inh * 2.2; // inhaling drags the steam towards the breath
    float n = texture(tNoise, q * vec3(.045, .06, .045) + vec3(t * .006, -t * .012, t * .004)).a, m = texture(tNoise, q * .17 + vec3(-t * .012, -t * .03, 0.)).r;
    vec2 air = texture(tAir, (p - AIR0) / AIRS).rg;
    float low = exp(-max(p.y, 0.) * .28); float rho = uFog.a * (.22 + 1.5 * low + .5) * smoothstep(.28, .95, n * .75 + m * .5) * (1. - .72 * inh) + air.r * .55 * (.35 + m * 1.3);
    rho *= mix(.5, 1., hall);
    float sun = sunHole(p, .9);
    vec3 S = uSunC.rgb * uSun.w * sun * ph * 1.15 + uTop.rgb * vec3(.62, .95, 1.12) * .14 * mix(.3, 1., hall);
    vec3 od = uOrb.xyz - p; S += uOrbC.rgb * uOrb.w * .5 / (dot(od, od) + .25);
    S += uGlow.rgb * air.g * uGlow.a * 1.5;
    vec3 kd = p - uKey.xyz; float kr = dot(kd, kd); if (uKey.w > .5) S += uGlow.rgb * uKey.w * .8 * maw(p) / (kr + 40.);
    float a = 1. - exp(-rho * dt); C += T * a * S * uFog.rgb; T *= 1. - a;
  }
  o = vec4(C, T);
}`;
SH.blurFS = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform sampler2D tA; uniform sampler2D tDepth; uniform vec2 uD; uniform vec2 uNF;
float lin(float z){ return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
void main(){ float c = lin(textureLod(tDepth, u, 0.).r); vec4 s = vec4(0.); float w = 0.;
  for (int i = -3; i <= 3; i++) { vec2 q = u + uD * float(i); float d = lin(textureLod(tDepth, q, 0.).r); float k = exp(-float(i * i) * .13) * exp(-abs(d - c) / (.06 * c + .15)); s += textureLod(tA, q, 0.) * k; w += k; } o = s / w; }`;

// ---------- filaments of breath, and the breath itself ------------------------------------
SH.strandVS = `#version 300 es
precision highp float; layout(location=0) in vec2 aT; layout(location=1) in vec4 iM; layout(location=2) in vec4 iS; // mouth xyz, seed | strength, dir, -, -
${SH.frame}
out vec3 vT; out float vA;
vec3 curl(vec3 p){ return vec3(sin(p.y * 1.7 + p.z) + sin(p.z * 2.9 + 1.), sin(p.z * 1.3 + p.x * 1.1) + sin(p.x * 2.3), sin(p.x * 1.9 + p.y) + sin(p.y * 2.7 + 4.)) * .5; }
vec3 path(float t){ vec3 a = iM.xyz, b = uOrb.xyz; vec3 m = mix(a, b, t); float L = length(b - a), k = sin(3.1416 * t); m.y += k * L * .045; m += curl(m * .5 + iM.w * 5. + uCam.w * .4) * k * (.045 * L + .22);
  float sw = pow(t, 3.) * (1. - t) * 5.; float an = iM.w * 40. + t * 9. + uCam.w * 2.; m += vec3(cos(an), sin(an), sin(an * .7)) * sw * .7; return m; }
void main(){ float t = aT.x; vec3 p = path(t), q = path(t + .012); vec4 A = uVP * vec4(p, 1.), B = uVP * vec4(q, 1.); vec2 d = (B.xy / B.w - A.xy / A.w) * uRes.xy; d = length(d) > 1e-4 ? normalize(d) : vec2(1., 0.);
  float w = max(.022 * uRes.y / A.w, 1.1) * (1. + 1.4 * t); vA = min(.03 * uRes.y / A.w, 1.) * smoothstep(.6, 3., A.w); A.xy += vec2(-d.y, d.x) * aT.y * w * uRes.zw * A.w * 2.; vT = vec3(t, aT.y, iM.w); vA *= iS.x; gl_Position = iS.x < .003 ? vec4(2., 2., 2., 1.) : A; }`;
SH.strandFS = `#version 300 es
precision highp float; ${SH.frame} in vec3 vT; in float vA; out vec4 o; uniform float uFlow;
void main(){ float x = 1. - abs(vT.y); float f = fract(vT.x * 1.6 - uFlow + vT.z * 7.3); float p = smoothstep(0., .15, f) * smoothstep(1., .3, f); float e = smoothstep(0., .03, vT.x) * smoothstep(1., .9, vT.x); o = vec4(uGlow.rgb * x * x * (.1 + p) * e * vA * 1.35, 0.); }`;
SH.orbVS = `#version 300 es
precision highp float; ${SH.frame} layout(location=0) in vec4 iP; layout(location=1) in vec4 iC; out vec2 vQ; out vec4 vC;
void main(){ vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.; vQ = c; vC = iC; vec4 p = uVP * vec4(iP.xyz, 1.); p.xy += c * iP.w * vec2(uRes.y / uRes.x, 1.) * 2.2; gl_Position = p; }`;
SH.orbFS = `#version 300 es
precision highp float; in vec2 vQ; in vec4 vC; out vec4 o; void main(){ float r = length(vQ); if (r > 1.) discard; float g = pow(1. - r, 3.) * .35 + smoothstep(.16, .05, r) * vC.a; o = vec4(vC.rgb * g, 0.); }`;

// ---------- post ------------------------------------------------------------------------------
SH.downFS = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform sampler2D tA; uniform vec2 uD; uniform float uFirst;
vec3 s(vec2 q){ vec3 c = textureLod(tA, q, 0.).rgb; if (uFirst > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.75, 2.6, l) / (1. + l * .05); } return c; }
void main(){ o = vec4((s(u) * 4. + s(u + uD) + s(u - uD) + s(u + vec2(uD.x, -uD.y)) + s(u + vec2(-uD.x, uD.y))) / 8., 1.); }`;
SH.upFS = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform sampler2D tA; uniform vec2 uD;
void main(){ vec4 c = vec4(0.); c += textureLod(tA, u + vec2(-uD.x * 2., 0.), 0.); c += textureLod(tA, u + vec2(uD.x * 2., 0.), 0.); c += textureLod(tA, u + vec2(0., uD.y * 2.), 0.); c += textureLod(tA, u - vec2(0., uD.y * 2.), 0.);
  c += 2. * (textureLod(tA, u + uD, 0.) + textureLod(tA, u - uD, 0.) + textureLod(tA, u + vec2(uD.x, -uD.y), 0.) + textureLod(tA, u + vec2(-uD.x, uD.y), 0.)); o = c / 12.; }`;
SH.mixFS = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform sampler2D tC, tAirB, tDepth; uniform vec2 uNF;
float lin(float z){ return uNF.x * uNF.y / (uNF.y - z * (uNF.y - uNF.x)); }
void main(){ // depth-aware upsample of the quarter-res steam
  vec3 c = textureLod(tC, u, 0.).rgb; float d = lin(textureLod(tDepth, u, 0.).r); vec2 sz = vec2(textureSize(tAirB, 0)), q = u * sz - .5, f = fract(q); vec2 b = (floor(q) + .5) / sz, e = 1. / sz; vec4 s = vec4(0.); float w = 0.;
  for (int i = 0; i < 4; i++) { vec2 k = vec2(i & 1, i >> 1), g = b + k * e; float bl = mix(1. - f.x, f.x, k.x) * mix(1. - f.y, f.y, k.y) + .001; float dd = lin(textureLod(tDepth, g, 0.).r); bl /= .02 + abs(dd - d) / d; s += textureLod(tAirB, g, 0.) * bl; w += bl; }
  s /= w; o = vec4(c * s.a + s.rgb, 1.); }`;
SH.finalFS = `#version 300 es
precision highp float; in vec2 u; out vec4 o; uniform sampler2D tC, tB; uniform vec4 uG; // time, bloom, fade, chroma
uniform vec4 uGrade; uniform vec2 uSz;
vec3 tm(vec3 x){ // filmic shoulder that keeps hue in the ambers
  const mat3 A = mat3(.842, .0423, .0424, .0784, .8785, .0784, .0792, .0792, .8791); x = A * max(x, 0.); x = clamp((log2(max(x, 1e-6)) + 11.2) / 15.4, 0., 1.);
  vec3 x2 = x * x, x4 = x2 * x2; x = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + .4298 * x2 + .1191 * x - .00232;
  const mat3 B = mat3(1.1969, -.0528, -.0529, -.098, 1.1519, -.098, -.099, -.0989, 1.1511);
  float l = dot(x, vec3(.2126, .7152, .0722)); x = pow(max(x, 0.), vec3(1.3)); x = l * .0 + mix(vec3(dot(x, vec3(.2126, .7152, .0722))), x, 1.28); return pow(clamp(B * x, 0., 1.), vec3(1.)); }
void main(){
  vec2 c = u - .5; vec2 e = 1. / vec2(textureSize(tC, 0)); vec3 s;
  vec2 ca = c * dot(c, c) * .0025 * uG.w; s = vec3(texture(tC, u + ca).r, texture(tC, u).g, texture(tC, u - ca).b);
  vec3 bl = (texture(tC, u + vec2(e.x, 0.)).rgb + texture(tC, u - vec2(e.x, 0.)).rgb + texture(tC, u + vec2(0., e.y)).rgb + texture(tC, u - vec2(0., e.y)).rgb) * .25;
  s = max(s + clamp((s - bl) * .3, -.07 * s, .08 * s + .005), 0.);
  s = mix(s, textureLod(tB, u, 0.).rgb, uG.y); s *= uGrade.rgb * uGrade.a;
  float vg = 1. - .5 * smoothstep(.18, .95, dot(c * vec2(uSz.x / uSz.y * .72, 1.), c * vec2(uSz.x / uSz.y * .72, 1.)) * 2.); s *= vg;
  s = tm(s) * uG.z; float n = fract(sin(dot(gl_FragCoord.xy + fract(uG.x) * 61., vec2(12.9898, 78.233))) * 43758.5453); s += (n - .5) * (.026 - .012 * s.g); o = vec4(s, 1.);
}`;
