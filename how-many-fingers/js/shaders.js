// All the GLSL. Lengths are the hand's own units (a decimetre at scale 1).
const NOISE = `
float h1(float p){ p = fract(p*.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
float h3(vec3 q){ q = fract(q*.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y)*q.z); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + 1.), f.x), f.y); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f); vec2 e = vec2(0,1);
  return mix(mix(mix(h3(i), h3(i + e.yxx), f.x), mix(h3(i + e.xyx), h3(i + e.yyx), f.x), f.y), mix(mix(h3(i + e.xxy), h3(i + e.yxy), f.x), mix(h3(i + e.xyy), h3(i + 1.), f.x), f.y), f.z); }
`;

// The whole world can be bent on its way to the screen: uRoll curls the ground up at the sides until it closes into a tube, uFall drops the horizon.
const WARP = `
uniform float uRoll, uFall; uniform vec3 uEye;
void warp(inout vec3 p, inout vec3 n){
  float d = p.z - uEye.z; p.y -= d*d*uFall;
  if (uRoll > 1e-4) { float a = p.x*uRoll, s = sin(a), c = cos(a), h = sin(a*.5); p = vec3(s/uRoll - p.y*s, 2.*h*h/uRoll + p.y*c, p.z); n = vec3(n.x*c - n.y*s, n.x*s + n.y*c, n.z); }
}`;

const SKIN = `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aN; layout(location=2) in vec4 aC; layout(location=3) in uvec4 aB; layout(location=4) in vec4 aW;
layout(location=5) in vec4 iA; layout(location=6) in vec4 iB; layout(location=7) in vec4 iC; layout(location=8) in vec4 iP; layout(location=9) in vec4 iQ;
uniform sampler2D uBones; uniform float uScale, uTime;
vec4 row(int i){ return texelFetch(uBones, ivec2(i & 255, i >> 8), 0); }
void skin(out vec3 p, out vec3 n){
  vec4 a = vec4(0), b = vec4(0), c = vec4(0); int o = int(iP.x + .5);
  for (int k = 0; k < 4; k++) { float w = aW[k]; if (w == 0.) continue; int j = o + int(aB[k])*3; a += w*row(j); b += w*row(j + 1); c += w*row(j + 2); }
  vec4 q = vec4(aP.xyz*uScale, 1); vec3 m = normalize(aN.xyz); p = vec3(dot(a, q), dot(b, q), dot(c, q)); n = vec3(dot(a.xyz, m), dot(b.xyz, m), dot(c.xyz, m));
  q = vec4(p, 1); p = vec3(dot(iA, q), dot(iB, q), dot(iC, q)); n = normalize(vec3(dot(iA.xyz, n), dot(iB.xyz, n), dot(iC.xyz, n)));
}`;

export const SHADOW_VS = SKIN + `uniform mat4 uVP; void main(){ vec3 p, n; skin(p, n); gl_Position = uVP*vec4(p, 1); }`;
// Depth first, so that only the hands in front get painted.
export const FIRST_VS = SKIN + WARP + `uniform mat4 uVP; invariant gl_Position; void main(){ vec3 p, n; skin(p, n); if (iQ.x < 1.) warp(p, n); gl_Position = uVP*vec4(p, 1); }`;
export const SHADOW_FS = `void main(){}`;

export const HAND_VS = SKIN + WARP + `
uniform mat4 uVP, uSh; invariant gl_Position; out vec3 vP, vN, vF, vR, vS; out vec4 vC, vM; flat out vec4 vI; flat out vec4 vQ; flat out float vId;
void main(){
  vec3 p, n; skin(p, n); vS = (uSh*vec4(p + n*length(iA.xyz)*.02, 1)).xyz*.5 + .5; vF = n; vR = aP.xyz*uScale;
  if (iQ.x < 1.) warp(p, n); vP = p; vN = n; vC = vec4(aC.xy*.2, aC.z*3., 0); vId = floor(aC.w*127. + .5); vM = vec4(aN.w, aP.w, 0, 0); vI = iP; vQ = iQ; gl_Position = uVP*vec4(p, 1);
}`;

// Light, shared by the hands and the ground.
const LIGHT = `
uniform vec3 uL, uLc, uUp, uDown, uRim, uBlood, uFog, uSkyward; uniform float uFogK, uShade; uniform vec4 uBox; uniform sampler2DShadow tShadow;
float shadow(vec3 s, float nl){
  if (uShade <= 0. || any(greaterThan(abs(s - .5), vec3(.5)))) return 1.; float t = 1./2048., b = .0012 + .002*(1. - nl), r = 0.; s.z -= b; vec2 o = fract(gl_FragCoord.xy*.5)*2. - .5;
  r += texture(tShadow, s + vec3(-1.4 + o.x, -.6 + o.y, 0)*t) + texture(tShadow, s + vec3(.6 + o.x, -1.4 + o.y, 0)*t) + texture(tShadow, s + vec3(-.6 + o.x, .9 + o.y, 0)*t) + texture(tShadow, s + vec3(1.1 + o.x, .7 + o.y, 0)*t); return mix(1., r*.25, uShade);
}
/** What a glossy surface sees: a sky, a floor, and a soft box where the lamp is. */
vec3 env(vec3 r, float rough){ float w = .15 + rough; vec3 c = mix(uDown, uUp, smoothstep(-w - .1, w + .1, dot(r, uSkyward))); float d = dot(r, uL); c += uLc*uBox.x*smoothstep(uBox.y - rough*.5, uBox.y + .02 + rough*.35, d); c += uRim*uBox.z*smoothstep(.1 + rough, 0., abs(r.x*.8 + r.y*.3 + .72)); return c; }
`;

export const HAND_FS = NOISE + LIGHT + `
in vec3 vP, vN, vF, vR, vS; in vec4 vC, vM; flat in vec4 vI; flat in vec4 vQ; flat in float vId; out vec4 o;
uniform vec3 uEye, uPal[32]; uniform vec4 uCentre; uniform float uTime, uDetail, uGloss, uFlow, uLift, uInk; uniform vec3 uPool;
vec3 bump(vec3 n, vec3 p, float h, float k){ vec3 dx = dFdx(p), dy = dFdy(p), a = cross(dy, n), b = cross(n, dx); float d = dot(dx, a); vec3 g = sign(d)*(dFdx(h)*a + dFdy(h)*b); return normalize(abs(d)*n - k*g); }
float line(float d, float w){ return clamp(.5 - d/w, 0., 1.); }

/** One band of a pattern that goes round something. x counts repeats, f runs from -.5 to .5 across the band. */
float motif(float x, float f, float kind){
  float s = abs(fract(x) - .5), d;
  if (kind < 1.) d = abs(abs(f) - .17) - .055;
  else if (kind < 2.) d = length(vec2(s*1.3, f)) - .25;
  else if (kind < 3.) d = abs(f - (s*1.5 - .37)) - .10;
  else if (kind < 4.) d = abs(length(vec2(s*1.25, f + .5)) - .62) - .075;
  else if (kind < 5.) d = max(s*1.5 - .33*(1. - 2.*f), -f - .34);
  else d = abs(length(vec2(s*1.1, f)) - .3) - .07;
  return min(d, .445 - abs(f) > 0. ? .445 - abs(f) : -.05);
}
/** The three lines a fortune teller looks at. */
float crease(vec2 p, vec3 c, vec2 a, vec2 b){ vec2 e = b - a; float t = clamp(dot(p - a, e)/dot(e, e), -.2, 1.2), k = smoothstep(-.06, .12, t)*smoothstep(1.06, .75, t); return k*exp(-pow((length(p - c.xy) - c.z)/.0085, 2.)); }
float palmLines(vec2 p){ return 1.*crease(p, vec3(0.3626, 0.3874, 0.4049), vec2(0.23, 0.77), vec2(0.05, 0.13)) + 0.8*crease(p, vec3(0.6456, -0.6165, 1.4187), vec2(0.23, 0.74), vec2(-0.29, 0.45)) + 0.9*crease(p, vec3(-0.4139, 1.2447, 0.5963), vec2(-0.37, 0.65), vec2(0.05, 0.87)); }
/** The wheel in the middle of a palm, in units of its radius. Returns ink and accent. */
vec2 wheel(vec2 q, float t, float w){
  float r = length(q), th = atan(q.x, q.y)/6.2831853, d = 9., fill = 0.;
  for (int i = 0; i < 4; i++) {
    vec4 k = i == 0 ? vec4(.0, .17, 8, 1) : i == 1 ? vec4(.19, .47, 10, -1) : i == 2 ? vec4(.55, .83, 15, 1) : vec4(.87, 1.12, 20, -1);
    float f = clamp((r - k.x)/(k.y - k.x), 0., 1.), arc = 6.2831853*max(r, .02)/k.z, x = abs(fract(th*k.z + t*k.w) - .5), wd = .47*pow(sin(3.14159*pow(f, .72)), .75), e = (x - wd)*arc; e = r > k.x && r < k.y ? e : .1;
    d = min(d, abs(e) - .009); if (i > 0) d = min(d, abs(length(vec2(x*arc, (r - mix(k.x, k.y, .42))*.8)) - (k.y - k.x)*.13) - .006); fill = max(fill, line(e + .035, w));
  }
  d = min(d, abs(r - .185) - .006); d = min(d, abs(abs(r - .51) - .035) - .006); d = min(d, abs(r - .85) - .008); float x = fract(th*28. + t*2.) - .5; d = min(d, length(vec2(x*6.2831853*r/28., r - .51)) - .016); return vec2(line(d, w), fill);
}
void main(){
  vec3 N = normalize(vN), F = normalize(vF);
  vec3 V = normalize(uEye - vP); float ao = vM.x, thick = vM.y, seed = vI.w, paint = vI.y; int pal = int(vI.z + .5)*4;
  float a = vC.x, b = vC.y, u = vC.z, px = length(fwidth(vR)); 
  float rad = length(vec2(a, b)), ang = atan(a, b);                        // 0 along the back of the finger
  bool isThumb = vId == 1. && uCentre.w < .5;
  float knuckle = uCentre.w > .5 ? .30 : isThumb ? 1.04 : .42, uw = max(fwidth(u), .004), fin = smoothstep(knuckle - uw, knuckle + uw, u)*step(rad, .185);

  // a nail, on the back of the last joint
  vec2 nq = isThumb ? vec2(a/.088, (u - 2.62)/.33) : vec2(a/.066, (u - 2.665)/.262); float nd = pow(pow(abs(nq.x), 3.) + pow(abs(nq.y), 3.), 1./3.) - 1.; nd = b > .0 ? nd : 1.; float nw = clamp(px*16., .02, .5), nail = line(nd, nw)*step(.5, fin);

  // ridges on the pads: loops round the middle of the fingertip, and lines across the rest
  float pad = smoothstep(.02, -.03, b)*fin, tip = smoothstep(1.95, 2.25, u); vec2 pq = vec2(a, (u - 2.62)*.24); float sw = vId*2.4 + seed*20.;
  float whorl = length(pq*vec2(1.15, .8))*118. + atan(pq.x, pq.y)*(mod(vId, 2.) < 1. ? 1. : -1.) + sin(pq.y*30. + sw)*.7, cross_ = u*62. + a*a*420. + sin(a*40. + sw); float ph = mix(cross_, whorl, tip);
  float ridgeK = pad*smoothstep(1.4, .35, fwidth(ph)*.5);

  vec3 alb = vec3(.80, .765, .715); float rough = .62, spec = .035; vec3 glowC = vec3(0);

  // paint
  float front = paint*4.2 - length(vR - vQ.yzw) - n3(vR*7. + seed*9.)*.35, wet = paint >= 1. ? 1. : smoothstep(0., .05, front);
  if (wet <= 0.) glowC = vec3(1., .42, .14)*vQ.x*exp(-length(vR - vQ.yzw)*7.);
  if (wet > 0.) {
    vec3 c0 = uPal[pal], c1 = uPal[pal + 1], c2 = uPal[pal + 2], c3 = uPal[pal + 3]; float U, X, N0, fw, id; float t = uTime*uFlow;
    vec2 q = (vR.xy - uCentre.xy)/uCentre.z; float r = length(q);
    if (fin > .5) { U = u*2.6 - t*.35 + seed*7.; N0 = 6.; X = ang/6.2831853 + .5; fw = max(fwidth(U), length(fwidth(vC.xy))/max(rad, .02)*1.2); id = floor(U) + vId*17.; }
    else if (vR.y < -.12 && uCentre.w < 1.5) { U = -vR.y*4.6 + t*.35*4.6/8.; N0 = 14.; X = atan(vR.x, vR.z)/6.2831853 + .5; fw = max(fwidth(U), px*4.); id = floor(U) + 71.; }
    else { U = 0.; N0 = 1.; X = 0.; id = 31.; fw = max(px*1.6, length(fwidth(q))); }
    float k1 = h1(id*1.37 + seed*51.), k2 = h1(id*2.11 + seed*13.), f = fract(U) - .5; float cover, far = smoothstep(.14, .5, fw); vec3 ground, ink = k2 > .34 && k2 < .68 ? mix(c1, c3, .85) : c1;
    bool onPalm = fin < .5 && !(vR.y < -.12 && uCentre.w < 1.5);
    if (onPalm) { vec2 k = wheel(q, t*.04 + seed, clamp(fw*1.5, .006, .3)); far = smoothstep(.035, .10, fw); cover = k.x; ground = mix(c0, c2, k.y); ink = c1; }
    else { cover = line(motif(X*N0, f, floor(k1*6.)), clamp(fw*1.4, .02, 1.)); ground = mix(c0, c2, step(.68, k2)); }
    float inked = paint > 1.5 ? 1. : uInk; cover = mix(cover, .16, far)*inked; ground = mix(c0, mix(ground, mix(c0, c2, .10), far), inked); float seam = line(abs(u - knuckle - .015) - .04, uw*2.)*step(knuckle - .1, u); vec3 col = mix(mix(ground, ink, cover), c1, seam);
    float dip = fin*smoothstep(2.2, 2.24, u + .05*cos(ang*5.)); col = mix(col, mix(c2, c1, mix(.5, line(sin(ph)*.35, clamp(fwidth(ph)*.4, .02, 1.)), smoothstep(1.6, .5, fwidth(ph)))), dip);
    alb = mix(alb, col*col, wet); rough = mix(rough, .30, wet); spec = mix(spec, .05, wet);
    glowC = col*col*(.35 + .65*cover)*vQ.x*wet; vec3 nc = c3*c3; alb = mix(alb, nc, nail*wet); rough = mix(rough, .12, nail*wet); spec = mix(spec, .16, nail*wet); glowC += nc*nail*vQ.x*wet;
    float edge = wet*(1. - smoothstep(0., .12, front)); if (paint < 1.) glowC += c3*edge*1.5;
  }
  // relief
  if (uDetail > 0.) {
    float h = sin(ph)*.5*ridgeK*.0011 + n3(vR*46.)*.0012*(1. - wet*.8) + n3(vR*130.)*.0007*(1. - wet); h -= .0035*(1. - smoothstep(0., .09, abs(nd)))*step(.0, b)*step(.5, fin); h += nail*.002; float cr = uCentre.w < .5 ? palmLines(vR.xy + (n3(vR*9.) - .5)*.02)*smoothstep(-.02, -.08, vR.z)*(1. - wet)*step(fin, .5) : 0.; h -= cr*.007; alb *= 1. - cr*.30;
    N = bump(N, vP, h*uDetail, 1.); alb *= 1. - .10*(1. - wet)*smoothstep(.55, .75, n3(vR*9. + 4.)); alb = mix(alb, alb*vec3(1.05, .985, .95), nail*(1. - wet)); rough = mix(rough, .4, nail*(1. - wet));
  }
  float nl = dot(F, uL), sh = shadow(vS, max(nl, 0.)), wrap = smoothstep(-.25, 1., nl)*.35 + max(nl, 0.)*.65;
  vec3 lit = uLc*mix(vec3(wrap), vec3(wrap, wrap*wrap*.4 + wrap*.6, wrap*wrap*.55 + wrap*.45), .5)*mix(sh, 1., .0);
  // light that comes through thin parts from behind
  float back = pow(clamp(dot(V, -normalize(uL + N*.35)), 0., 1.), 2.5) + .22*clamp(-nl + .2, 0., 1.); vec3 through = uLc*uBlood*back*exp(-max(thick, smoothstep(-.15, -.5, vR.y))*3.6)*1.7*mix(sh, 1., .6);
  float aoc = mix(ao, 1., .0); vec3 amb = mix(uDown, uUp, .5 + .5*dot(F, uSkyward))*aoc*aoc;
  vec3 R = reflect(-V, N); float nv = max(dot(N, V), 0.), fres = spec + (1. - spec)*pow(1. - nv, 5.)*(1. - rough*.75); vec3 H = normalize(uL + V); float nh = max(dot(N, H), 0.), al = rough*rough, dn = nh*nh*(al*al - 1.) + 1., D = al*al/(3.14159*dn*dn);
  vec3 c = alb*(lit + amb) + alb*through + uLc*D*spec*max(nl, 0.)*sh*1.2*uGloss + env(R, rough)*fres*aoc*uGloss + uRim*pow(1. - nv, 3.)*(.25 + .75*(dot(N, uSkyward)*.5 + .5))*aoc + glowC + alb*uLift*wet*aoc;
  float lamp = smoothstep(uPool.x, uPool.y, vP.y); c *= mix(1., .012 + .988*lamp*lamp, uPool.z);   // the lamp is on the hand, and the arm goes off into the dark
  c = mix(uFog, c, mix(exp(-length(uEye - vP)*uFogK), 1., step(1., vQ.x))); o = vec4(clamp(c, 0., 6.), 1);
}`;

// ---- the ground: raked in rings round everything that grows on it ------------------------------------------------------------------
export const GROUND_VS = WARP + `
layout(location=0) in vec2 aG; uniform mat4 uVP, uSh; uniform vec3 uArea; out vec3 vP, vN, vS; out vec2 vG;
float hill(vec2 p){ return sin(p.x*.11 + 1.3)*cos(p.y*.09)*.55 + sin(p.x*.05 - p.y*.043)*.8; }
void main(){ vec2 g = vec2(aG.x*uArea.x, uArea.z - aG.y*uArea.y); vec3 p = vec3(g.x, hill(g), g.y), n = normalize(vec3(hill(g - vec2(.1, 0)) - hill(g + vec2(.1, 0)), .2, hill(g - vec2(0, .1)) - hill(g + vec2(0, .1)))); vG = g; vN = n; vS = (uSh*vec4(p, 1)).xyz*.5 + .5; warp(p, n); vP = p; gl_Position = uVP*vec4(p, 1); }`;
export const GROUND_FS = NOISE + LIGHT + `
in vec3 vP, vN, vS; in vec2 vG; out vec4 o; uniform vec3 uEye, uSoil[4]; uniform sampler2D tCells; uniform float uTime;
/** Smoothed distance to the nearest plants; its level lines are the furrows. */
vec3 rake(vec2 p){ vec2 c = floor(p/7.); float s = 0.; vec2 g = vec2(0); for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) { vec2 e = c + vec2(i, j); vec4 t = texelFetch(tCells, ivec2(e) & ivec2(15, 63), 0); vec2 d = p - (e + t.xy)*7.; float l = length(d) + 1e-4, w = exp(-1.5*(l - t.z)); s += w; g += w*d/l; } return vec3(-log(s)/1.5, g/s); }
void main(){
  vec3 k = rake(vG); vec3 V = normalize(uEye - vP); float dist = length(uEye - vP), ph = k.x*3.4 - uTime*.12, w = fwidth(ph), f = fract(ph) - .5, near = smoothstep(.6, .15, w);
  float ridge = cos(f*6.2831853), id = floor(ph); vec3 N = normalize(vN); N = normalize(N + vec3(k.y, 0, k.z)*sin(f*6.2831853)*.75*near);
  float t = .5 + .5*sin(id*.9 + n2(vG*.06)*7.), big = n2(vG*.035 + 3.); vec3 c = mix(mix(uSoil[0], uSoil[1], t), mix(uSoil[2], uSoil[3], t), smoothstep(.35, .65, big)); c = mix(mix(mix(uSoil[0], uSoil[1], .5), mix(uSoil[2], uSoil[3], .5), smoothstep(.35, .65, big)), c, near); c *= c;
  float crest = smoothstep(.55, 1., ridge)*near; c = mix(c, c*1.5 + .03, crest*.6); c *= mix(1., .55 + .45*smoothstep(-1., .4, ridge), near);
  float nl = max(dot(N, uL), 0.), sh = shadow(vS, nl); vec3 lit = uLc*nl*sh + mix(uDown, uUp, .5 + .5*dot(N, uSkyward)); vec3 r = reflect(-V, N); vec3 col = c*lit + env(r, .5)*(.03 + .22*pow(1. - max(dot(N, V), 0.), 4.));
  col = mix(uFog, col, exp(-dist*uFogK)); o = vec4(col, 1);
}`;

// ---- screen passes -----------------------------------------------------------------------------------------------------------------
export const FULL = `out vec2 v; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); v = p; gl_Position = vec4(p*2. - 1., uFar, 1); }`;
export const fullscreen = far => `const float uFar = ${far ? '1.' : '0.'};` + FULL;

// How long ago something solid was near here. Time spreads outwards from every silhouette, so the bands keep the shape things had when they set off.
export const WAVE_FS = `
in vec2 v; out vec4 o; uniform sampler2D tOld, tDepth; uniform vec2 uStep, uPull; uniform float uDt, uSpin, uAsp, uCut, uNew; uniform mat3 uLook;
void main(){
  vec3 q = uLook*vec3((v*2. - 1.)*vec2(uAsp, 1), -1); vec2 p = q.z < 0. ? q.xy/-q.z/vec2(uAsp, 1)*.5 + .5 : v; float a = 60.;
  for (int i = 0; i < 9; i++) { float t = uSpin + float(i)*.6981317; vec2 s = vec2(cos(t), sin(t))*uStep; vec2 e = p + s; a = min(a, texture(tOld, e).r + (e == clamp(e, 0., 1.) ? 0. : 60.)); } a += uDt;
  float d = min(min(texture(tDepth, v).r, texture(tDepth, v + vec2(uStep.x*.4, 0)).r), texture(tDepth, v + vec2(0, uStep.y*.4)).r); if (d < uCut) a = 0.; o = vec4(uNew > 0. ? 60. : min(a, 60.), 0, 0, 1);
}`;
export const SKY_FS = NOISE + `
in vec2 v; out vec4 o; uniform sampler2D tWave; uniform vec3 uSky[6], uHigh, uLow, uEye, uX, uY, uZ, uSun, uSunC; uniform float uBands, uRate, uDrift, uAge, uTime, uFade, uAsp; uniform vec2 uTan; uniform vec4 uGlow;
void main(){
  float a = texture(tWave, v).r, t = a*uRate - uTime*uDrift, w = clamp(fwidth(t)*1.3, .001, .5), f = fract(t); int i = int(mod(floor(t), 6.) + .5);
  vec3 c0 = uSky[(i + 5) % 6], c1 = uSky[i % 6], c2 = uSky[(i + 1) % 6]; vec3 c = mix(mix(c0, c1, smoothstep(-w, w, f)), c2, smoothstep(1. - w, 1., f)*.5); c *= .93 + .10*f;
  vec3 d = normalize(uX*(v.x*2. - 1.)*uTan.x + uY*(v.y*2. - 1.)*uTan.y - uZ); float g = smoothstep(-.05, .75, d.y); vec3 base = mix(uLow, uHigh, g);
  vec2 q = (v - uGlow.xy)*vec2(uAsp, 1); base += uGlow.z*uHigh*exp(-dot(q, q)*uGlow.w); float s = max(dot(d, uSun), 0.); base += uSunC*(pow(s, 6.)*.25 + pow(s, 60.)*.5);
  c = mix(base, c*mix(1., .55 + .45*(1. - g), uFade), uBands*exp(-a*uFade*.12)*smoothstep(.9, .3, fwidth(t))*smoothstep(58., 40., a)*smoothstep(uAge, uAge - .5, a)); o = vec4(c*c, 1);
}`;
export const AO_FS = NOISE + `
in vec2 v; out vec4 o; uniform sampler2D tDepth; uniform vec2 uPx, uTan, uNF; uniform float uRad;
float lin(float d){ return 2.*uNF.x*uNF.y/(uNF.y + uNF.x - (d*2. - 1.)*(uNF.y - uNF.x)); }
vec3 pos(vec2 u){ float z = lin(texture(tDepth, u).r); return vec3((u*2. - 1.)*uTan*z, -z); }
void main(){
  float d = texture(tDepth, v).r; if (d >= 1.) { o = vec4(1); return; } vec3 p = pos(v), dx = dFdx(p), dy = dFdy(p); vec3 ax = pos(v + vec2(uPx.x, 0)) - p, bx = p - pos(v - vec2(uPx.x, 0)), ay = pos(v + vec2(0, uPx.y)) - p, by = p - pos(v - vec2(0, uPx.y)); dx = abs(ax.z) < abs(bx.z) ? ax : bx; dy = abs(ay.z) < abs(by.z) ? ay : by;
  vec3 n = normalize(cross(dx, dy)); float R = uRad*(-p.z)*.5 + uRad*.0, s = 0., an = h2(gl_FragCoord.xy)*6.283, r2 = R*R;
  for (int i = 0; i < 9; i++) { float f = (float(i) + .5)/9., t = an + float(i)*2.4; vec2 e = vec2(cos(t), sin(t))*sqrt(f)*uRad*.5/uTan; vec3 q = pos(v + e*.5) - p; float l = dot(q, q); s += max(dot(q, n)/sqrt(l + 1e-9) - .12, 0.)*max(0., 1. - l/r2/1.2); }
  o = vec4(clamp(1. - s/9.*2.4, 0., 1.));
}`;
export const BLUR_FS = `in vec2 v; out vec4 o; uniform sampler2D tIn, tDepth; uniform vec2 uPx; void main(){ float d = texture(tDepth, v).r, s = 0., w = 0.; for (int i = -1; i < 3; i++) for (int j = -1; j < 3; j++) { vec2 u = v + (vec2(i, j) - .5)*uPx; float k = exp(-abs(texture(tDepth, u).r - d)*4e3*(1.001 - d)*8.); s += texture(tIn, u).r*k; w += k; } o = vec4(s/max(w, 1e-4)); }`;
export const DOWN_FS = `in vec2 v; out vec4 o; uniform sampler2D tIn; uniform vec2 uPx; uniform float uKnee; void main(){ vec3 c = texture(tIn, v).rgb*4.; for (int i = 0; i < 4; i++) c += texture(tIn, v + uPx*(vec2(i & 1, i >> 1)*2. - 1.)).rgb; c = min(c/8., 24.); if (uKnee > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uKnee*.5, uKnee*1.6, l); } o = vec4(c, 1); }`;
export const UP_FS = `in vec2 v; out vec4 o; uniform sampler2D tIn; uniform vec2 uPx; void main(){ vec3 c = vec3(0); for (int i = 0; i < 8; i++) { float t = float(i)*.7853982; c += texture(tIn, v + uPx*vec2(cos(t), sin(t))*(1. + float(i & 1)*.6)).rgb; } o = vec4(c/8., 1); }`;
export const FINAL_FS = NOISE + `
in vec2 v; out vec4 o; uniform sampler2D tScene, tAO, tBloom; uniform float uTime, uTrip, uAsp, uBloom, uVig, uAOk, uExp, uSat, uFlash, uDim, uGrain; uniform vec3 uFlashC, uAOc; uniform vec2 uC;
/** Leaves colours alone until they are nearly white, then rounds them off. */
vec3 tone(vec3 x){ x *= uExp; vec3 h = max(x - .68, 0.)/.32; return min(x, .68) + .32*(1. - exp(-h*.85)); }
void main(){
  vec2 q = (v - .5)*vec2(uAsp, 1); float r = length(q); vec2 u = v;
  u += uTrip*.0045*vec2(sin(q.y*7. + uTime*.9) + sin(q.y*3.1 - uTime*.57 + q.x*2.), sin(q.x*6. - uTime*.7) + sin(q.x*2.7 + uTime*.43 + q.y*3.)); vec2 e = (u - .5)*uTrip*.0035*r;
  vec3 c = vec3(texture(tScene, u + e).r, texture(tScene, u).g, texture(tScene, u - e).b); float ao = mix(1., texture(tAO, u).r, uAOk); c *= mix(uAOc*(1. - ao) + ao, vec3(1), smoothstep(1.5, 4., max(c.r, max(c.g, c.b))));
  c += texture(tBloom, u).rgb*uBloom*.32; c = mix(c, uFlashC, uFlash); c = tone(c); c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, uSat); c *= 1. - uVig*smoothstep(.35, 1.15, r); c = pow(max(c, 0.), vec3(1./2.2)); c *= 1. - uDim;
  c += (h2(gl_FragCoord.xy + fract(uTime)*61.) - .5)*uGrain; o = vec4(c, 1);
}`;
