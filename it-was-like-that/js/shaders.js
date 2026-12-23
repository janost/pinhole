import { WARP_GLSL, NP, S, THICK, MAXS } from './jar.js';
import { N, STEP, EYE, FLAT } from './dragon.js';
const f = x => Number(x).toFixed(6);

export const NOISE = `
uniform sampler2D uNoise; // four channels of white noise, 256 square, repeating
float h1(vec2 p){ p = fract(p*vec2(.1031,.1030)); p += dot(p, p.yx+33.33); return fract((p.x+p.y)*p.x); }
vec2 h2(vec2 p){ return texelFetch(uNoise,ivec2(p)&255,0).gb; }
float vn(vec2 p){ vec2 i = floor(p), f = p-i; f = f*f*(3.-2.*f); return textureLod(uNoise,(i+f+.5)/256.,0.).r; }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.7; a*=.5; } return s; }
`;
const VLIB = `
uniform mat4 uVP; uniform sampler2D uProf, uRings, uPieces;
uniform vec2 uWin; float across(float a){ return (a-uWin.x)/uWin.y; } // which part of the circumference is being painted: middle, half width
vec4 prof(float Y){ float f = clamp(Y/${f(S)},0.,1.)*${f(NP - 1)}; int i = min(int(f),${NP - 2}); return mix(texelFetch(uProf,ivec2(i,0),0), texelFetch(uProf,ivec2(i+1,0),0), f-float(i)); }
vec3 qrot(vec4 q, vec3 v){ vec3 t = 2.*cross(q.xyz,v); return v + q.w*t + cross(q.xyz,t); }
`;
// ---- light ----
// The gallery has one lamp, two tall windows and a softbox nobody has switched off. The other place has a sky.
export const LIGHT = `
uniform vec3 uCam, uL, uKey, uEyeGlow; uniform mat4 uLP; uniform float uTime, uWorld, uFlash, uShade, uTorch; uniform vec3 uTorchP, uTorchD; uniform highp sampler2DShadow uShadow;
#define PI 3.14159265
float ss(float a, float b, float x){ x = clamp((x-a)/(b-a),0.,1.); return x*x*(3.-2.*x); }
vec3 cobalt(float c){ return exp(-c*(1.+.35*c)*vec3(3.3,2.2,.86)*1.55); }
float boxs(vec2 p, vec2 b, float s){ vec2 d = abs(p)-b; return ss(s,-s,max(d.x,d.y)); }
vec3 envRoom(vec3 d, float r){ float s = .02+r*.5; vec3 c = mix(vec3(.010,.011,.013), vec3(.030,.031,.036), d.y*.5+.5);
  if(d.y>.02){ vec2 p = d.xz/d.y; c += vec3(1.,.96,.88)*6.*boxs(p-vec2(-.75,.55),vec2(.30,.62),s*1.5)/(1.+r*3.); }
  float az = atan(d.x,d.z), e = d.y/length(d.xz);
  c += vec3(.55,.68,.95)*1.7*boxs(vec2(az+1.28,e-.28),vec2(.15,.55),s)*(1.-.85*boxs(vec2(az+1.28,0.),vec2(.010+r*.05,9.),.008+r*.1))*(1.-.7*boxs(vec2(fract(e*2.2)-.5,0.),vec2(.02+r*.05,9.),.01+r*.1));
  c += vec3(.9,.62,.38)*.35*boxs(vec2(az-1.75,e-.1),vec2(.10,.42),s); return c; }
vec3 envSky(vec3 d, float r){ float h = d.y; vec3 c = mix(vec3(.050,.105,.34), vec3(.004,.011,.078), ss(-.06,.30,h)); c = mix(c, vec3(.02,.05,.20), ss(.0,-.35,h)); vec3 m = normalize(vec3(-.44,.30,-.85)); float a = dot(d,m); c += vec3(1.,.97,.9)*(1.5*ss(.955-r*.2,.985+r*.01,a)/(1.+r*5.) + .22*pow(max(a,0.),8.)); 
  float bx = dot(d,normalize(vec3(-.5,.75,.45))); c += vec3(1.,.97,.92)*(1.5*ss(.965-r*.2,.985,bx)+.35*pow(max(bx,0.),6.))/(1.+r*2.); return c; }
vec3 env(vec3 d, float r){ return mix(envRoom(d,r), envSky(d,r)*(1.+uFlash*2.), uWorld); }
float shadow(vec3 p, vec3 n){ vec4 q = uLP*vec4(p+n*.02,1.); vec3 s = q.xyz/q.w*.5+.5; if(any(lessThan(s,vec3(0.)))||any(greaterThan(s,vec3(1.)))) return 1.; float a = 6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))), o = 0.; mat2 R = mat2(cos(a),sin(a),-sin(a),cos(a)); float k = uShade/float(textureSize(uShadow,0).x);
  const vec2 P[8] = vec2[8](vec2(-.33,.2),vec2(.4,-.52),vec2(.75,.3),vec2(-.7,-.55),vec2(.05,.92),vec2(-.92,.32),vec2(.1,-.1),vec2(.3,.45)); for(int i=0;i<8;i++) o += texture(uShadow, vec3(s.xy+R*P[i]*k, s.z-.0012)); return o/8.; }
uniform float uCone; float cone(vec3 p){ return mix(ss(2.75*uCone,1.9*uCone,length(cross(p-vec3(0,1.,0),uL))), 1., uWorld); }
vec3 torch(vec3 p, vec3 n, vec3 v, out vec3 sp){ vec3 l = uTorchP-p; float d = length(l); l /= d; float a = dot(-l,uTorchD), b = uTorch*(ss(.952,.985,a)*(.72+.28*ss(.970,.998,a))*(.94+.06*sin(a*520.))+.03*ss(.6,1.,a)); vec3 c = vec3(1.,.86,.62)*b*120./(d*d); vec3 h = normalize(l+v); sp = c*pow(max(dot(n,h),0.),220.)*3.; return c*max(dot(n,l),0.); }
// Glazed porcelain with c of cobalt under the glaze and g of gold on top of it.
vec3 porcelain(vec3 p, vec3 n, vec3 v, float c, float g, float ao, float gloss){
  vec3 body = vec3(.90,.925,.935)*cobalt(c); float sh = shadow(p,n)*cone(p), nl = dot(n,uL);
  vec3 dif = uKey*(ss(-.18,1.,nl)*.92)*sh*mix(vec3(1.),vec3(.86,.93,1.),ss(.5,0.,nl)); vec3 amb = mix(vec3(.035,.039,.050)*(1.+.5*n.y)+vec3(.05,.045,.04)*max(-n.y,0.)*.6, mix(vec3(.030,.055,.17),vec3(.15,.21,.42),n.y*.5+.5)*(1.+uFlash*1.8), uWorld)*ao;
  vec3 ts, t = torch(p,n,v,ts); vec3 col = body*(dif+amb+t);
  vec3 r = reflect(-v,n), h = normalize(uL+v); float nv = max(dot(n,v),0.), fr = .045+.955*pow(1.-nv,5.);
  vec3 spec = env(r,.0)*fr*mix(.75,1.,sh)*ao + uKey*sh*pow(max(dot(n,h),0.),900.)*2.6*step(0.,nl) + ts;
  col += spec*gloss;
  if(g>0.){ vec3 F = vec3(1.,.72,.29); vec3 gc = F*(env(r,.35)*1.9+.10*amb/ .05*.06+dif*.20 + uKey*sh*(pow(max(dot(n,h),0.),60.)*1.6+.10*max(nl,0.)) + t*.4 + ts*.7 + mix(.05,.12,uWorld)); col = mix(col, gc, g); }
  return col; }
`;
// ---- the jar ----
export const JAR_VS = VLIB + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; uniform float uSide; uniform mat4 uJar; out vec3 vP, vN, vQ; out vec2 vAr; flat out float vLab; out float vSide, vMend; flat out float vRim;
void main(){
  float lab = aPos.z, rim = 0.; if(lab>255.){ lab -= 256.; rim = 1.; } float side = uSide<0. ? aNor.x : uSide; vec4 q = prof(aPos.y); float s = sin(aPos.x), c = cos(aPos.x);
  vec3 n = vec3(q.z*s,q.w,q.z*c), p = vec3(q.x*s,q.y,q.x*c); p -= n*side*${f(THICK)}*ss01(q.x);
  vec3 N = uSide<0. ? normalize(aNor.y*vec3(c,0,-s) + aNor.z*vec3(-q.w*s,q.z,-q.w*c)) : n*(1.-2.*side); vQ = p; vAr = aPos.xy; vLab = lab; vSide = side; vRim = rim;
  int i = int(lab+.5); vec4 off = texelFetch(uPieces,ivec2(i,0),0), rot = texelFetch(uPieces,ivec2(i,1),0), hm = texelFetch(uPieces,ivec2(i,2),0);
  p = qrot(rot,p-hm.xyz)*off.w + hm.xyz + off.xyz; N = qrot(rot,N); vMend = hm.w;
  vec4 w = uJar*vec4(p,1.); vP = w.xyz; vN = mat3(uJar)*N; gl_Position = uVP*w; }`.replace('void main', 'float ss01(float r){ return smoothstep(.02,.4,r); }\nvoid main');
export const JAR_FS = NOISE + LIGHT + `
in vec3 vP, vN, vQ; in vec2 vAr; flat in float vLab; in float vSide, vMend; flat in float vRim; out vec4 o; uniform sampler2D uPaint, uSeams; uniform vec2 uWin; uniform float uCrack, uGold, uWall; uniform vec3 uFrom; uniform float uHurt;
void main(){
  float ang = atan(vQ.x,vQ.z)/6.2831853, u1 = fract(ang), u2 = fract(ang+.5)-.5; vec2 vA = vec2((fwidth(u1)<fwidth(u2)+1e-6?u1:u2)*6.2831853, vAr.y); vec3 n = normalize(vN), v = normalize(uCam-vP); vec2 uv = vec2(vA.x/6.2831853, vA.y/${f(S)}); float far = distance(vQ,uFrom);
  if(uWall>.5 && vRim<.5){ // a broken edge: unglazed, sugary, with the glaze as a thin bright line on each side
    float e = min(vSide,1.-vSide); float grain = vn(vA*vec2(220.,220.)+vSide*30.); vec3 c = porcelain(vP, normalize(n+.35*(grain-.5)), v, mix(.12,.02,ss(.02,.12,e))+.05*grain, 0., 1., ss(.06,.0,e)); o = vec4(c*mix(1.,vec3(.96,.93,.88).x,1.),1.); return; }
  vec2 sm = texture(uSeams,uv).rg*.06; vec2 px = vec2(1./2048.,1./1024.);
  float inside = vSide*(1.-vRim);
  // the bead of gold stands a little proud of the glaze
  float now = uGold*2.9 - far, fresh = ss(0.,.10,now), w1 = .0088+.0038*sin(vQ.x*31.+vQ.y*47.)*sin(vQ.z*39.), d = min(sm.r, mix(9.,sm.g,fresh)), aa = fwidth(d)*.7+.0004, g = ss(w1+aa,w1-aa,d);
  if(g>.01){ vec2 a = texture(uSeams,uv+vec2(px.x,0)).rg*.06, b = texture(uSeams,uv+vec2(0,px.y)).rg*.06; float hx = min(a.r,mix(9.,a.g,fresh))-d, hy = min(b.r,mix(9.,b.g,fresh))-d; vec3 eu = vec3(cos(vA.x),0,-sin(vA.x)), ev = cross(vec3(sin(vA.x),0,cos(vA.x)),eu); n = normalize(n + (eu*hx+ev*hy)*g*260.*ss(0.,w1,d)*(.7+.6*vn(vQ.xy*40.))); }
  else n = normalize(n + .006*(vec3(vn(vQ.xy*9.),vn(vQ.yz*9.+7.),vn(vQ.zx*9.+3.))-.5));
  float c, ao = 1.; vec3 add = vec3(0);
  if(inside>.5){ // night, and it goes further back than the wall of a jar
    c = 1.05+.35*vn(vA*vec2(3.,4.)); vec2 q = vA*vec2(9.,9.), i = floor(q); vec2 r = h2(i); float st = ss(.075*r.x+.02,.0,length(fract(q)-.2-.6*r)); g = max(g, st); ao = mix(ss(-.2,2.2,vQ.y), 1., 1.-vMend); }
  else { vec2 pt = texture(uPaint, uWin.x>1. ? uv : vec2(ang*6.2831853/uWin.y*.5+.5,uv.y)).rg; c = pt.r; c += .10*ss(.55,1.,c)*vn(vA*150.); c *= .94+.12*vn(vA*vec2(14.,14.)); float foot = ss(.60,.52,vA.y); c *= 1.-foot; g = max(g, pt.g); if(vRim>.5) c = .25;
    ao = mix(1., ss(-.06,.34,vQ.y), vMend*(1.-uWorld*.6)); }
  // cracks before it goes: they run out from where the head went through
  float run = ss(0.,.12,uCrack*3.2-far-.25*vn(vQ.xy*6.+vQ.z)); float crk = run*ss(.0028+aa,.0012,sm.g)*(1.-fresh); c = mix(c,1.5,crk*.85); c += run*.18*ss(.02,.0,sm.g)*(1.-fresh);
  vec3 col = porcelain(vP,n,v,c,g,ao,1.);
  col += vec3(1.,.52,.14)*g*4.*ss(.45,.0,now)*step(0.,now)*step(sm.g,sm.r+.0001);                     // still molten
  o = vec4(col,1.); }`;
export const JAR_SHADOW_FS = `out vec4 o; void main(){ o = vec4(1); }`;
// Distance to the nearest crack. Drawn once for each break and kept with MIN blending, so old seams stay.
export const SEAM_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uProf, uSites; uniform int uN; uniform vec2 uCh; ${WARP_GLSL}
void main(){ float a = vUv.x*6.2831853, F = vUv.y*${f(NP - 1)}; int i = min(int(F),${NP - 2}); vec4 q = mix(texelFetch(uProf,ivec2(i,0),0),texelFetch(uProf,ivec2(i+1,0),0),F-float(i)); vec3 p = warp(vec3(q.x*sin(a),q.y,q.x*cos(a))); float b = 1e9, e = 1e9; vec3 B;
  for(int k=0;k<${MAXS};k++){ if(k>=uN) break; vec3 s = texelFetch(uSites,ivec2(k,0),0).xyz; float d = dot(p-s,p-s); if(d<b){ b=d; B=s; } }
  for(int k=0;k<${MAXS};k++){ if(k>=uN) break; vec3 s = texelFetch(uSites,ivec2(k,0),0).xyz; if(s==B) continue; float d = dot(p-s,p-s); e = min(e,(d-b)/(2.*distance(s,B))); }
  e = clamp(e/.06,0.,1.); o = vec4(mix(vec2(1.),vec2(e),uCh),0.,1.); }`;

// ---- the painting on the jar, redrawn every frame ----
export const WAVES = `
// Rows of waves the way they are painted on Ming jars: a crest, foam that curls off it, and lines that follow it down. x repeats every 2 pi.
vec2 row(vec2 p, float f, float y0, float A, float ph, float t, float lw){ float x = p.x*f+ph, w = .5+.5*sin(x), k = pow(w,2.6), sw = .5+.5*sin(p.x*floor(f*.5)+t*.4+ph*3.); float cr = y0 + A*k*(.55+.45*sw); float sl = A*2.6*pow(w,1.6)*.5*cos(x)*f; float d = (cr-p.y)/sqrt(1.+sl*sl*.6); if(d<-.05) return vec2(0.);
  float foam = 0., on = step(0.,d); float cell = p.x*f*5.; vec2 q = vec2(fract(cell)-.5, (d-.004)/(6.2831/(f*5.))*1.0); 
  float b = length(vec2(q.x,(d+.004)*f*5./6.2831*6.2831*.55)); float big = ss(.16,.75,k); foam = ss(.03,-.03,b-.60*big)*step(.02,big); float edge = ss(.07,.0,abs(b-.54*big))*step(.05,big)*step(-.05,d);
  float aa = lw*.6, ln = 0.; float g = d/.024 + .35*sin(p.x*f*2.); float fade = ss(.34,.02,d); ln = ss(.34,.16,abs(fract(g)-.5))*fade*on*.75; float body = on*(.12+.42*ss(.0,.10,d)*ss(.34,.08,d));
  float c = max(body, ln); c = mix(c, .06, foam); c = max(c, edge*.95); c = max(c, on*ss(lw,.0,abs(d-lw*.4))*.95*(1.-foam*.6)); return vec2(c, max(on, foam)); }
`;
export const PAINT_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uInk; uniform vec2 uWin; uniform float uTime, uAlive; float ss(float a, float b, float x){ x = clamp((x-a)/(b-a),0.,1.); return x*x*(3.-2.*x); }
${WAVES}
void main(){ float a = uWin.x+(vUv.x*2.-1.)*uWin.y, Y = vUv.y*${f(S)}; float c = texture(uInk,vec2(a/6.2831853,vUv.y)).r; float y = Y-uAlive;
  if(y>-.02 && y<.75){ float t = uTime; vec2 p = vec2(a,y); vec2 r;
    r = row(p, 5., .34, .20, t*.35, t, .008); c = mix(c,r.x*.62,r.y); r = row(p, 6., .25, .17, 2.-t*.42, t, .008); c = mix(c,r.x*.78,r.y); r = row(p, 4., .16, .20, 4.+t*.5, t, .009); c = mix(c,r.x*.9,r.y); r = row(p, 7., .07, .12, 1.-t*.6, t, .009); c = mix(c,r.x,r.y); }
  o = vec4(c,0.,0.,1.); }`;
export const CLOUD_VS = VLIB + `layout(location=4) in vec4 aA; layout(location=5) in vec4 aB; uniform float uWrap; out vec2 vC; flat out float vI; out float vF; void main(){ vec2 c = vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1., gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.); vF = aB.y; vI = aB.x; vC = c*.5+.5; if(aB.z<0.) vC.x = 1.-vC.x; float r = prof(aA.y)[0]; vec2 p = vec2(aA.x+uWrap+c.x*aA.z/r, aA.y+c.y*aA.w); gl_Position = vec4(across(p.x), p.y/${f(S)}*2.-1., 0., 1.); }`;
export const CLOUD_FS = `in vec2 vC; flat in float vI; in float vF; out vec4 o; uniform sampler2D uClouds; void main(){ vec2 c = (vec2(mod(vI,3.),floor(vI/3.))+clamp(vC,.004,.996))/vec2(3.,2.); vec2 t = texture(uClouds,c).rg; float a = smoothstep(.02,.10,t.g)*vF; if(a<.01) discard; o = vec4(t.r*.88, 0., 0., a); }`;

// ---- the dragon ----
export const DRAGON_VS = VLIB + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; layout(location=2) in vec2 aMat; layout(location=3) in vec2 aUv;
uniform int uKind; uniform vec4 uHang; uniform vec4 uBend; uniform float uTime, uWrap; uniform mat4 uJar; uniform float uSwell; // uHang: ring, side offset, y offset, mirror. uBend: jaw or hip, knee
out vec3 vP, vN, vL, vF; out vec2 vMat, vUv; out float vK, vW, vOn;
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c,s,-s,c); }
void main(){
  vec3 L = aPos, n = aNor; vMat = aMat; if(aMat.x>4.5&&aMat.x<5.5&&uKind==3) vMat.y = 0.; if(uKind==2 && aMat.x<.5) vMat.x = 11.; vUv = aUv; float s = 0., dx; vL = aPos;
  if(uKind==1){ L.xy -= vec2(.02,-.12); mat2 R = rot(uBend.x); L.xy = R*L.xy; n.xy = R*n.xy; L.xy += vec2(.02,-.12); }
  if(uKind==2){ float k = smoothstep(-.16,-.36,L.y)*smoothstep(-.48,-.30,L.x)+.5*smoothstep(-.30,-.48,L.x); vec2 K = vec2(-.30,-.26); mat2 R = rot(uBend.y*k); L.xy = K+R*(L.xy-K); n.xy = R*n.xy; R = rot(uBend.x); L.xy = R*L.xy; n.xy = R*n.xy; mat2 Y = rot(uBend.z*uHang.w); L.yz = Y*L.yz; n.yz = Y*n.yz; L.z *= uHang.w; n.z *= uHang.w; L += vec3(0,uHang.z,uHang.y); }
  if(uKind==3){ s = -L.x; // hair and whiskers keep moving when the rest does not
    if(aMat.x>4.5 && aMat.x<5.5){ float t = aUv.x; float a = uTime*4.2-t*4.+aMat.y*40.; L.y += .10*t*t*sin(a); L.z += .09*t*t*cos(a*.8+aMat.y*9.); }
    if(aMat.x>9.5){ float t = aUv.x, a = uTime*2.6-t*6.; L.y += .16*t*sin(a+aUv.y); L.z += .10*t*cos(a*.9)*aUv.y; } }
  else s = uHang.x;
  float sc = max(s,0.); dx = uKind==3 ? sc-s : L.x; float F = clamp(sc/${f(STEP)},0.,${f(N - 1.001)}); int i = int(F); float t = F-float(i);
  if(uKind==3){ dx = min(s,0.)*-1.; }
  vec4 a0 = texelFetch(uRings,ivec2(i,0),0), a1 = texelFetch(uRings,ivec2(i+1,0),0), q0 = texelFetch(uRings,ivec2(i,1),0), q1 = texelFetch(uRings,ivec2(i+1,1),0), b0 = texelFetch(uRings,ivec2(i,2),0), b1 = texelFetch(uRings,ivec2(i+1,2),0), c0 = texelFetch(uRings,ivec2(i,3),0), c1 = texelFetch(uRings,ivec2(i+1,3),0);
  vec4 C = mix(a0,a1,t), q = normalize(mix(q0, dot(q0,q1)<0. ? -q1 : q1, t)), B = mix(b0,b1,t); if(abs(b1.z-b0.z)>3.) B.z = b0.z; vec2 W = mix(c0.xy,c1.xy,t); float g = C.w;
  vec3 local = vec3(dx,L.y,L.z), wp = C.xyz + g*qrot(q,local), wn = qrot(q,n);
  if(aMat.x>9.5 && uKind==3 && s>0. && s<1.8){ vec4 z0 = texelFetch(uRings,ivec2(0,0),0); wp = mix(z0.xyz+z0.w*qrot(texelFetch(uRings,ivec2(0,1),0),L), wp, smoothstep(0.,1.8,s)); } // whiskers leave the head before they join the stream
  // flat: the same creature pressed into the glaze, seen from its side
  float ca = cos(B.z), sa = sin(B.z), r0 = prof(B.y).x; vec2 off = g*vec2(ca*dx-sa*L.y, sa*dx+ca*L.y); float A = B.x+off.x/r0, Y = B.y+off.y; vF = vec3(A+uWrap,Y,-L.z);
#ifdef FLATTEN
  vec2 nf = vec2(ca*n.x-sa*n.y, sa*n.x+ca*n.y); nf *= uSwell/max(length(nf),.35); gl_Position = vec4(across(vF.x+nf.x/r0), (Y+nf.y)/${f(S)}*2.-1., -L.z*.4+step(.0001,uSwell)*.5, 1.); vN = n; vP = vec3(0);
#else
  vec4 pr = prof(Y); float sA = sin(A), cA = cos(A); vec3 N = vec3(pr.z*sA,pr.w,pr.z*cA), eu = vec3(cA,0,-sA), ev = cross(N,eu); float k = B.w; vec3 mp = vec3(pr.x*sA,pr.y,pr.x*cA)+N*g*max(L.z,-.02)*k*1.02; vec3 mn = normalize(eu*(n.x*ca-n.y*sa)*k + ev*(n.x*sa+n.y*ca)*k + N*max(n.z,.02)); mp = (uJar*vec4(mp,1.)).xyz; mn = mat3(uJar)*mn;
  vP = W.y>.001 ? mix(mp,wp,W.x) : wp; vN = W.y>.001 ? mix(mn,wn,W.x) : wn; gl_Position = uVP*vec4(vP,1.);
#endif
  vK = B.w; vW = W.x; vOn = W.y; }`;
const HIDE = `
uniform float uAwake; uniform vec3 uGaze; uniform float uLid, uGild; in vec3 vL; in vec2 vMat, vUv; in float vK, vW, vOn;
float ss(float a, float b, float x);
// The whorl of a fingertip.
float whorl(vec2 p){ float r = length(p*vec2(1.12,.92)); float a = atan(p.y,p.x); float q = r*21. + .8*sin(a+.6) + .5*sin(a*2.+r*5.) + 2.4*max(0.,-p.y)*abs(p.x)*3.; return ss(-.35,.45,sin(q)); }
// Cobalt and gold on the dragon's hide. out: x cobalt, y gold, z tilt of the scale.
vec4 hide(vec3 n){ float m = vMat.x, ink = vMat.y; vec4 o = vec4(ink*1.05,0,0,0);
  if(m<.5) o.x += .06+.10*ss(.55,.0,abs(fract(vL.x*7.+vL.y*5.)-.5))*ss(.1,.3,ink);
  else if(m<1.5){ o.x = .38+.55*ss(.4,.0,abs(fract(vL.x*11.+.6*vL.y)-.5))+ink; }
  else if(m<2.5) o.x = ink*.5;
  else if(m<3.5) o.x = 0.;
  else if(m<4.5) o.x = .62+ink*.5;
  else if(m<5.5) { float t = vUv.x; o.x = t>.001 ? .72-.62*t+.5*ss(.5,.9,abs(fract(vUv.y)-.5)*2.)*(1.-t) : .45+ink*.8; }
  else if(m<6.5) o.x = .85+ink*.3;
  else if(m<8.5){ float an = abs(vUv.y); if(an>2.25){ float a = fract(vUv.x*.62); o.x = .10+.85*ss(.16,.03,min(a,1.-a))+.25*a+.5*ss(2.42,2.27,an); o.w = a-.5; }
    else { vec2 p = vec2(vUv.x*1.05, vUv.y/6.2831853*20.); float hit = 9., k0 = floor(p.x); for(int i=0;i<3;i++){ float k = k0-1.+float(i), odd = mod(k,2.)*.5, j = floor(p.y-odd+.5)+odd; float d = length((p-vec2(k-.35,j))*vec2(1./1.42,1./.66)); if(d<1. && p.x>k-.45){ hit = d; o.z = (p.x-k)*.5; o.w = (p.y-j); break; } }
      float t = hit>8. ? 1. : hit; o.x = .10+.92*ss(.80,.93,t)+.50*ss(.75,.05,t); o.y = uGild*ss(.86,.80,t)*ss(.25,.4,t); } o.x *= mix(1.,.8,ss(1.2,0.,an)); }
  else if(m>10.5){ vec2 q = vec2(-vL.x*.55-vL.y, vL.x-vL.y*.45)*13.; float hit = 1., k0 = floor(q.x), on = ss(-.60,-.50,vL.y); for(int i=0;i<3;i++){ float k = k0-1.+float(i), odd = mod(k,2.)*.5, j = floor(q.y-odd+.5)+odd, d = length((q-vec2(k-.35,j))*vec2(1./1.42,1./.66)); if(d<1.&&q.x>k-.45){ hit = d; break; } } o.x += (.85*ss(.78,.93,hit)+.35*ss(.75,.05,hit))*on + .06; o.y = uGild*on*ss(.86,.80,hit)*ss(.25,.4,hit); }
  else if(m<9.5) o.x = 1.-.85*vUv.x;
  else o.x = 1.1-.7*vUv.x;
  if(uGild>0. && (m<1.5&&m>.5 || m>5.5&&m<6.5)) { o.y = uGild; } return o; }
vec4 eye(out float glow){ vec3 e = normalize(vec3(vL.xy,abs(vL.z))-vec3(${EYE.map(f).join(',')})); vec3 g = normalize(uGaze), r = normalize(cross(vec3(0,1,0),g)), u = cross(g,r); vec2 p = vec2(dot(e,r),dot(e,u)); float a = dot(e,g)>0. ? length(p) : 2.; glow = 0.;
  if(e.y > mix(.62,-1.1,uLid)-.25*e.x || e.y < mix(-.75,-.2,uLid)) return vec4(.30+.5*ss(.10,.0,abs(e.y-mix(.62,-1.1,uLid)+.25*e.x)),0,0,0); // the lid
  float iris = ss(.74,.70,a)*uAwake, pup = ss(.33,.29,length(p*vec2(1.25,.86)))*uAwake; float wh = whorl(p*1.25); glow = iris*(1.-pup)*(.35+.65*wh); vec4 c = vec4(.05+.30*ss(.7,1.,a),0,0,0); c = mix(c,vec4(1.6*(1.-wh),wh,0,0),iris); c = mix(c,vec4(2.4,0,0,0),max(pup,ss(.06,.02,abs(a-.72))*uAwake)); return c; }
`;
export const DRAGON_FS = NOISE + LIGHT.replace('float ss(float a, float b, float x){', 'float ss(float a, float b, float x){') + `in vec3 vP, vN; out vec4 o; ` + HIDE.replace('float ss(float a, float b, float x);', '') + `
void main(){ if(vOn>.5 && vW<.002 && vK<.03) discard; vec3 n = normalize(vN), v = normalize(uCam-vP); float glow = 0.; vec4 h = vMat.x>2.5&&vMat.x<3.5 ? eye(glow) : hide(n); if(vMat.x<2.5||vMat.x>3.5) h.x *= mix(1.,.56,uWorld*vW);
  if(vMat.x>7.5&&vMat.x<8.5){ vec3 dp = dFdx(vP), dq = dFdy(vP); vec2 a = vec2(dFdx(h.w),dFdy(h.w)), b = vec2(dFdx(vUv.x),dFdy(vUv.x)); vec3 t = normalize(cross(n,vec3(.01,.02,1.)+n.yzx)); n = normalize(n + .0*t); }
  float nv = max(dot(n,v),0.); float c = h.x + .55*pow(1.-nv,3.); float ao = 1.-.55*vMat.y; vec3 col = porcelain(vP,n,v,c,h.y,ao,1.);
  col += uEyeGlow*glow; o = vec4(col,1.); }`;
export const DRAGON_FLAT_FS = `in vec3 vP, vN, vF; out vec4 o; uniform float uSwell; float ss(float a, float b, float x){ x = clamp((x-a)/(b-a),0.,1.); return x*x*(3.-2.*x); }` + HIDE.replace('float ss(float a, float b, float x);', '') + `
void main(){ if(vOn<.5 || vW>.05 || vK>.4) discard; if(uSwell>0.){ o = vec4(.02,0.,0.,1.); return; } float g, nz = abs(normalize(vN).z); vec4 h = vMat.x>2.5&&vMat.x<3.5 ? eye(g) : hide(vN); float c = h.x*.92 + .95*ss(.42,.12,nz) + .10*ss(.8,.3,nz); o = vec4(min(c,1.5)/1.5*1.5, h.y, 0., 1.); }`;
export const DRAGON_SHADOW_FS = `in float vK, vW, vOn; out vec4 o; void main(){ if(vOn>.5 && vW<.002 && vK<.03) discard; o = vec4(1); }`;
// The mark you leave.
export const DAB_FS = `in vec2 vUv; out vec4 o; uniform vec4 uDab; float ss(float a, float b, float x){ x = clamp((x-a)/(b-a),0.,1.); return x*x*(3.-2.*x); } ` + `float whorl(vec2 p){ float r = length(p*vec2(1.12,.92)); float a = atan(p.y,p.x); float q = r*21. + .8*sin(a+.6) + .5*sin(a*2.+r*5.) + 2.4*max(0.,-p.y)*abs(p.x)*3.; return ss(-.35,.45,sin(q)); }
void main(){ vec2 p = vUv*2.-1.; float e = length(p*vec2(1.08,.94)); float a = ss(1.,.82,e)*uDab.w; float w = whorl(p*1.3); o = vec4(1.25*(1.-w*.92), 0., 0., a*(.25+.75*(1.-w*.8))); }`;
export const DAB_VS = VLIB + `uniform vec4 uDab; uniform float uWrap; out vec2 vUv; void main(){ vec2 c = vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1., gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.); vUv = c*.5+.5; float r = prof(uDab.y).x; gl_Position = vec4(across(uDab.x+uWrap+c.x*uDab.z/r), (uDab.y+c.y*uDab.z*1.12)/${f(S)}*2.-1., 0., 1.); }`;

// ---- the other place ----
export const SKY = `
uniform float uSpread;
vec3 haze(){ return mix(vec3(.050,.105,.34),vec3(.0035,.0095,.070),.08)*(1.+uFlash*.9); }
vec3 sky(vec3 d){ vec3 c = envSky(d,0.)-0.; vec3 m = normalize(vec3(-.44,.30,-.85)); float a = acos(clamp(dot(d,m),-1.,1.));
  vec3 u = normalize(cross(vec3(0,1,0),m)), w = cross(m,u); float an = atan(dot(d,w),dot(d,u)); c = mix(vec3(.050,.105,.34), vec3(.0035,.0095,.070), ss(-.06,.30,d.y)); c = mix(c, vec3(.03,.07,.26), ss(.0,-.35,d.y));
  float q = fbm(d.xy*vec2(2.,5.)+d.z*3.+vec2(uTime*.006,0.)); c *= .72+.62*q; 
  // hills, in four washes: a line left white along the top, wet cobalt under it, mist at the foot
  if(d.y<.24 && d.y>-.02){ float az = atan(d.x,-d.z)*3.2; for(int i=0;i<4;i++){ float k = float(i), x = az*(1.+.45*k)+k*17.3+40., hh = (.135-.032*k)*pow(.5+.5*sin(x*.61+k*2.1),2.2)*(.45+1.1*vn(vec2(x*1.9,k)))+.030*vn(vec2(x*6.,k+9.))*(1.-.15*k)+.009*vn(vec2(x*19.,k+3.)); float b = hh-d.y; if(b>-.002){ float foot = ss(.0,.045,d.y); vec3 m2 = mix(mix(vec3(.050,.105,.34),vec3(.085,.16,.44),k/3.), vec3(.0045,.014,.105), exp(-b*(17.+5.*k))*(.80+.35*vn(vec2(x*5.,d.y*60.)))); m2 = mix(m2, vec3(.34,.47,.78), ss(.0030,.0008,abs(b-.0012))*(.35+.4*vn(vec2(x*3.,7.)))); c = mix(c,m2,ss(-.0012,.0012,b)*foot*(.62+.10*k)); } } }
  // The moon is the mouth of the jar, seen from inside. The lip and the key fret are round it.
  float disc = ss(.152,.146,a), ringA = ss(.006,.002,abs(a-.166)), ringB = ss(.005,.002,abs(a-.232)); vec2 k = vec2(fract(an/6.2831853*24.)*6., (a-.176)/.046*6.); float fr = 0.; if(k.y>0.&&k.y<6.){ float l = .55; fr = max(fr, step(k.y,l)); fr = max(fr, step(abs(k.x-5.),l*.7)*step(k.y,4.6)); fr = max(fr, step(abs(k.y-4.4),l*.7)*step(1.4,k.x)*step(k.x,5.3)); fr = max(fr, step(abs(k.x-1.6),l*.7)*step(2.2,k.y)*step(k.y,4.7)); fr = max(fr, step(abs(k.y-2.3),l*.7)*step(1.3,k.x)*step(k.x,3.4)); }
  vec3 rim = vec3(.30,.40,.66); c = mix(c, rim, ss(.240,.236,a)*.85); c = mix(c, vec3(.012,.035,.21), max(max(ringA,ringB),fr*.9)*ss(.24,.236,a)); { vec2 mp = vec2(dot(d,u),dot(d,w))*9.; float sea = ss(.42,.78,fbm(mp*.9+3.)); c = mix(c, vec3(1.02,.99,.90)*cobalt(.02+.20*sea+.25*ss(.120,.150,a)), disc); } c += vec3(.55,.75,1.)*.055*exp(-a*3.4)*(1.-disc);
  // gold stars, and the old seams of the sky, which only show when it thunders
  vec2 g = vec2(atan(d.x,d.z)*9., d.y*13.), i = floor(g); vec2 r = h2(i); float st = ss(.09*r.x*r.x+.015,.0,length(fract(g)-.2-.6*r)/1.)*ss(.16,.5,d.y)*(.6+.4*sin(uTime*2.+r.y*40.)); c += vec3(1.,.72,.32)*st*1.6*(1.-ss(.26,.22,a));
  if(uFlash>.01){ float e1 = 9., e2 = 9.; vec2 sp = vec2(atan(d.x,-d.z)*2.6, d.y*4.); sp += .12*vec2(vn(sp*3.),vn(sp*3.+9.)); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o = vec2(x,y), b = floor(sp)+o; float D = length(b+.15+.7*h2(b)-sp); if(D<e1){ e2 = e1; e1 = D; } else e2 = min(e2,D); }
    c += vec3(1.,.60,.18)*ss(.022,.0,e2-e1)*ss(.03,.45,uFlash)*(.4+uFlash)*2.2*ss(-.05,.2,d.y)*(1.-ss(.26,.22,a)); } return c*(1.+uFlash*.9); }
// Has this bit of the gallery fallen away yet? x: yes, y: the glowing edge.
// It goes a whole tile at a time. at: the point in the room, wall: whether p runs along the wall or the floor.
vec2 gone(vec2 p, vec3 at, bool wall){ if(uSpread>36.) return vec2(1.,0.); vec2 g = p*.9, i = floor(g), f = fract(g); float e1 = 9., e2 = 9.; vec2 id = i; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 o = vec2(x,y); float D = length(o+.1+.8*h2(i+o)-f); if(D<e1){ e2 = e1; e1 = D; id = i+o; } else e2 = min(e2,D); }
  vec2 c = (id+.1+.8*h2(id))/.9-p; at += wall ? vec3(c,0.) : vec3(c.x,0.,c.y); float r = length(at-vec3(0,.6,0)) + (h1(id)-.5)*2.4; float on = step(r,uSpread), hot = ss(1.6,.0,abs(uSpread-r)); return vec2(on, ss(.07,.0,e2-e1)*hot*(1.-on)); }
`;
const SEA_H = `
// Five trains of waves. xyz: where a point of the sheet goes. w: how bunched up it is, which is where foam sits.
vec4 swell(vec2 p, float t, float k){ vec3 o = vec3(p.x,0.,p.y); float b = 0.; const vec4 W[5] = vec4[5](vec4(.93,.36,.62,.40),vec4(.55,.84,.93,.23),vec4(.99,-.12,1.45,.15),vec4(.35,-.94,1.95,.085),vec4(-.75,.66,2.8,.05));
  for(int i=0;i<5;i++){ vec4 w = W[i]; float a = w.w*k, ph = dot(w.xy,p)*w.z - t*sqrt(w.z)*1.55; float c = cos(ph), s = sin(ph); o.xz -= w.xy*a*1.25*s; o.y += a*c; b += a*w.z*1.25*c; } return vec4(o,b); }`;
export const SEA_VS = `layout(location=0) in vec2 aPos; uniform mat4 uVP; uniform float uTime, uSpread; uniform vec3 uBoat; out vec3 vP; out vec2 vS; out float vB; out vec3 vN; ` + SEA_H + `
void main(){ vec2 q = aPos*(.35+.65*dot(aPos,aPos))*46.; float r = length(q), k = smoothstep(uSpread,uSpread-5.,r)*(1.-.55*smoothstep(16.,42.,r)); k *= smoothstep(.2,2.6,r)*.75+.25; vec4 a = swell(q,uTime,k); float e = .06; vec3 u = swell(q+vec2(e,0),uTime,k).xyz, v = swell(q+vec2(0,e),uTime,k).xyz; vN = normalize(cross(v-a.xyz,u-a.xyz)); vP = a.xyz+vec3(0,-2.04+.16*k,0); vS = q; vB = a.w; gl_Position = uVP*vec4(vP,1.); }`;
export const SEA_FS = NOISE + LIGHT + `in vec3 vP, vN; in vec2 vS; in float vB; out vec4 o; ` + SKY + `
void main(){ float r = length(vS); vec2 gn = gone(vS, vec3(vS.x,-2.,vS.y), false); if(gn.x<.5) discard; vec3 v = normalize(uCam-vP), n = normalize(vN+.10*(vec3(vn(vS*3.1+uTime*.5),.5,vn(vS*3.1+17.-uTime*.4))-.5)); float far = distance(uCam,vP), h = vP.y+2.04;
  // Lines of equal height, which is how a wave gets drawn with a brush: every crest is ringed.
  float w = h*10.5+.7*vn(vS*1.1), fw = fwidth(w), l = abs(fract(w)-.5)*2., th = .11+.17*vn(vS*1.7+4.), ln = ss(1.-th-fw*1.6,1.-th*.35,l)*ss(1.1,.3,fw);
  float up = ss(-.62,.70,h); float c = mix(1.05,.04,pow(up,.85))*(.80+.4*vn(vS*.9)) + ln*mix(.65,.8,up);
  // foam on the tops: round lobes with a line round each
  float fo = ss(.50,.62,h*.72+.34*vB+.16*(vn(vS*1.7+uTime*.1)-.5)); vec2 g = vS*2.7+vec2(uTime*.22,0.), i = floor(g); float e1 = 9.; if(fo>0.) for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec2 b = i+vec2(x,y); e1 = min(e1,length(b+.2+.6*h2(b)-g)); } float fe = fwidth(e1); float rim = max(ss(.09+fe,.0,abs(e1-.46)), .7*ss(.06+fe,.0,abs(e1-.24))); c = mix(c, .03+.85*rim*ss(34.,8.,far), fo);
  c = mix(c, .62-.3*up, ss(20.,46.,far)); float ring = length(max(abs(vP.xz)-.74,0.)); c = mix(c, .14, ss(.30,.10,ring+.12*sin(uTime*2.+atan(vS.x,vS.y)*7.)));
  vec3 col = porcelain(vP,n,v,c,0.,1.,.55); float hf = ss(13.,40.,far); col = mix(col,haze(),hf); col += vec3(1.,.6,.2)*gn.y*3.; o = vec4(col,1.); }`;
export const PUFF_VS = `layout(location=4) in vec4 aA; layout(location=5) in vec4 aB; uniform mat4 uVP; uniform vec3 uCam; uniform float uTime; out vec2 vC; out vec3 vP, vR, vU, vF; flat out vec4 vB; void main(){ vec2 c = vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1., gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.); vec3 f = normalize(vec3(uCam.x-aA.x,(uCam.y-aA.y)*.4,uCam.z-aA.z)), r = normalize(cross(vec3(0,1,0),f)), u = cross(f,r); vC = c*.5+.5; if(aB.z<0.) vC.x = 1.-vC.x; vP = aA.xyz+(r*c.x*1.25+u*c.y)*aA.w; vR = r*sign(aB.z); vU = u; vF = f; vB = aB; gl_Position = uVP*vec4(vP,1.); }`;
export const PUFF_FS = NOISE + LIGHT + `in vec2 vC; in vec3 vP, vR, vU, vF; flat in vec4 vB; out vec4 o; uniform sampler2D uClouds; ` + SKY + `
vec2 at(vec2 c){ return texture(uClouds,(vec2(mod(vB.x,3.),floor(vB.x/3.))+clamp(c,.006,.994))/vec2(3.,2.)).rg; }
void main(){ vec2 t = at(vC); float a = ss(.02,.16,t.g)*vB.y*step(length(vP)+1.,uSpread*1.1)*ss(4.,8.5,distance(uCam,vP)); if(a<.01) discard; float e = .012; vec2 g = vec2(at(vC+vec2(e,0)).g-at(vC-vec2(e,0)).g, at(vC+vec2(0,e)).g-at(vC-vec2(0,e)).g); vec3 n = normalize(vF-(vR*g.x+vU*g.y)*1.3), v = normalize(uCam-vP); vec3 c = porcelain(vP,n,v,t.r*.80+.02,0.,1.,.8); float far = distance(uCam,vP); c = mix(c, haze(), ss(14.,46.,far)*.5); o = vec4(c,a); }`;
// Sparks, dust and lightning: each is a soft streak from a to b.
export const STREAK_VS = `layout(location=4) in vec4 aA; layout(location=5) in vec4 aB; layout(location=6) in vec4 aC; uniform mat4 uVP; uniform float uAsp; out vec2 vC; out vec4 vK; void main(){ vec2 c = vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1., gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.); vec4 a = uVP*vec4(aA.xyz,1.), b = uVP*vec4(aB.xyz,1.); if(a.w<.1||b.w<.1){ gl_Position = vec4(2,2,2,1); return; } vec2 d = (b.xy/b.w-a.xy/a.w)*vec2(uAsp,1.); float l = length(d); d = l>1e-5 ? d/l : vec2(1,0); vec2 s = vec2(-d.y,d.x); vec4 m = c.x<0. ? a : b; vec2 q = (d*c.x+s*c.y)*aA.w*1.8/m.w; m.xy += q/vec2(uAsp,1.)*m.w; vC = c; vK = aC; gl_Position = m; }`;
export const STREAK_FS = `in vec2 vC; in vec4 vK; out vec4 o; void main(){ float r = abs(vC.y), e = 1.-smoothstep(.6,1.,abs(vC.x)); float a = exp(-r*r*7.)-.001; o = vec4(vK.rgb*(a+exp(-r*r*70.)*2.)*vK.a*e,0.); }`;
export const PEARL_VS = `uniform mat4 uVP; uniform vec3 uCam, uPearl; uniform float uSize; out vec2 vC; out vec3 vP, vR, vU, vF; void main(){ vec2 c = vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1., gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.); vF = normalize(uCam-uPearl); vR = normalize(cross(vec3(0,1,0),vF)); vU = cross(vF,vR); vC = c*6.; vP = uPearl+(vR*vC.x+vU*vC.y)*uSize; gl_Position = uVP*vec4(vP,1.); }`;
export const PEARL_FS = NOISE + LIGHT + `in vec2 vC; in vec3 vP, vR, vU, vF; out vec4 o; uniform float uSize, uOn; void main(){ float r = length(vC); vec3 c = vec3(0); float a = 0.; if(r<1.){ vec3 n = normalize(vR*vC.x+vU*vC.y+vF*sqrt(1.-r*r)); vec3 e = env(reflect(-vF,n),.12); c = vec3(1.,.66,.24)*(e*1.4+.9+1.1*pow(max(n.y*.5+.5,0.),2.)); a = ss(1.,.94,r); }
  // seven tongues of flame, as they are painted
  float an = atan(vC.y,vC.x), fl = .5+.5*sin(an*7.+uTime*3.+2.*sin(uTime*1.7+an*3.)); float reach = 1.15+1.5*pow(fl,2.5)*(.7+.3*sin(uTime*7.+an*4.)); float f = ss(reach,reach*.72,r)*step(1.,r); vec3 g = vec3(1.,.50,.12)*(f*1.4+.55*exp(-(r-1.)*1.1)*step(1.,r)); g *= ss(6.,3.,r); o = vec4((c*a+g)*uOn, a*uOn); }`;

// ---- the gallery ----
export const ROOM_VS = `uniform mat4 uInv; out vec3 vD; void main(){ vec2 p = vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); vec4 a = uInv*vec4(p,1.,1.); vD = a.xyz/a.w; gl_Position = vec4(p,.99999,1.); }`;
export const ROOM_FS = NOISE + LIGHT + `in vec3 vD; out vec4 o; uniform sampler2D uMirror; uniform vec2 uRes; uniform float uMirrorOn, uPlinth;` + SKY + `
const float FY = -2., BZ = -5.;
void main(){ vec3 d = normalize(vD-uCam); float tf = (FY-uCam.y)/d.y, tb = (BZ-uCam.z)/d.z; if(tf<0.) tf = 1e5; if(tb<0.) tb = 1e5; vec3 col = vec3(.006); float t = min(tf,tb); vec3 p = uCam+d*t; 
  if(t<60.){ if(tb<tf){ // wall
      vec3 n = vec3(0,0,1); float tx = .92+.16*fbm(p.xy*vec2(3.,3.)); vec3 a = vec3(.052,.056,.072)*tx; float wash = exp(-pow(length((p.xy-vec2(0.,1.1))*vec2(.42,.36)),2.)); vec3 ts, tt = torch(p,n,-d,ts); float sh = shadow(p,n); // moonlight through two tall windows somewhere behind us, slid sideways across the wall
      vec2 m = vec2(p.x-(p.y-1.)*.42, p.y); float pane = 0.; for(int i=0;i<2;i++){ vec2 q = m-vec2(-3.9+float(i)*7.2,1.35), h = vec2(.78,2.1); float e = ss(.10,-.10,max(abs(q.x)-h.x,abs(q.y)-h.y)); e *= 1.-.85*ss(.10,.03,abs(q.x)); e *= 1.-.8*ss(.09,.03,abs(fract(q.y/1.05+.5)-.5)*1.05); pane += e*(i==0?1.:.55); }
      col = a*(uKey*.16*wash*(.25+.75*sh) + .13 + tt*.8 + vec3(.42,.58,1.)*pane*.62*(.8+.4*tx-.4)); col *= ss(-2.2,-1.2,p.y)*.35+.65; if(p.y<-1.84){ col = mix(col*.5, col*1.6, ss(-1.86,-1.84,p.y)); }
    } else { // floor
      vec3 n = vec3(0,1,0); vec2 q = p.xz; vec2 g = abs(fract(q/1.6+.5)-.5)*1.6; float joint = ss(.012,.004,min(g.x,g.y)); vec2 id = floor(q/1.6+.5); float vein = fbm(q*1.3+h2(id)*20.+2.*fbm(q*2.1)); vec3 a = mix(vec3(.030,.032,.038), vec3(.075,.078,.088), ss(.35,.75,vein))*(.85+.3*h1(id)); a *= 1.-.6*joint;
      vec2 b = abs(q)-uPlinth; float occ = ss(-.05,.9,length(max(b,0.))); float sh = shadow(p,n)*cone(p); vec3 ts, tt = torch(p,n,-d,ts); col = a*(uKey*1.1*sh*(.4+.6*occ) + .09*occ + tt*1.3); float fr = .05+.75*pow(1.-max(-d.y,0.),4.);
      vec3 r = reflect(d,n); vec3 rf = env(normalize(r),.25)*.35; if(uMirrorOn>.5){ vec2 s = gl_FragCoord.xy/uRes; vec2 w = (vec2(vn(q*7.),vn(q*7.+9.))-.5)*.012; vec4 m = vec4(0); for(int i=0;i<4;i++){ vec2 j = (vec2(h1(gl_FragCoord.xy+float(i)*7.1),h1(gl_FragCoord.yx+float(i)*3.7))-.5)*vec2(.006,.012); m += texture(uMirror,s+w+j); } m *= .25; rf = mix(rf,m.rgb,m.a); } col += rf*fr*(1.-joint*.7)*(.55+.45*vein) + ts*.4; } }
  if(uSpread>0.){ vec2 q = tb<tf ? p.xy+31. : p.xz; vec2 g = t<60. ? gone(q,p,tb<tf) : vec2(step(26.,uSpread),0.); if(g.x>.5) col = sky(d); else col += vec3(1.,.58,.18)*g.y*3.2; }
  o = vec4(col,1.); }`;
export const PLINTH_VS = `layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNor; uniform mat4 uVP; out vec3 vP, vN; void main(){ vP = aPos; vN = aNor; gl_Position = uVP*vec4(aPos,1.); }`;
export const PLINTH_FS = NOISE + LIGHT + `in vec3 vP, vN; out vec4 o; uniform float uPlinth;
void main(){ vec3 n = normalize(vN), v = normalize(uCam-vP); float sh = shadow(vP,n)*cone(vP), nl = max(dot(n,uL),0.); vec3 a = mix(vec3(.030,.031,.037), vec3(.012,.026,.10), uWorld)*(.95+.1*vn(vP.xy*60.+vP.z*40.)); float foot = n.y>.5 ? ss(.50,.75,length(vP.xz)) : 1.; float base = mix(ss(-2.05,-1.3,vP.y),1.,step(.5,n.y)); vec3 ts, t = torch(vP,n,v,ts); vec3 amb = mix(vec3(.10,.105,.12), vec3(.25,.35,.6), uWorld);
  vec3 col = a*(uKey*nl*sh+amb*(.35+.65*foot)*(.4+.6*base)+t); vec3 r = reflect(-v,n); col += env(r,.4)*(.03+.35*pow(1.-max(dot(n,v),0.),5.))*.6*foot + ts*.3; vec3 e = abs(vP); float ed = ss(.985,1.,max(e.x,e.z)/uPlinth)*step(.5,n.y); col += ed*.05*uKey*sh; o = vec4(col,1.); }`;

// ---- lens ----
export const DOWN_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform float uFirst; void main(){ vec2 p = 1./vec2(textureSize(uTex,0)); vec3 c = vec3(0); const vec2 k[5] = vec2[5](vec2(0),vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1)); for(int i=0;i<5;i++){ vec3 s = texture(uTex,vUv+k[i]*p).rgb; if(uFirst>.5){ float l = max(s.r,max(s.g,s.b)); s *= max(l-1.15,0.)/(l+.001)/(1.+l*.06); } c += s*(i==0?.5:.125); } o = vec4(c,1.); }`;
export const UP_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform float uAmt; void main(){ vec2 p = 1./vec2(textureSize(uTex,0)); vec3 c = texture(uTex,vUv).rgb*4.; c += (texture(uTex,vUv+vec2(p.x,0)).rgb+texture(uTex,vUv-vec2(p.x,0)).rgb+texture(uTex,vUv+vec2(0,p.y)).rgb+texture(uTex,vUv-vec2(0,p.y)).rgb)*2.; c += texture(uTex,vUv+p).rgb+texture(uTex,vUv-p).rgb+texture(uTex,vUv+vec2(p.x,-p.y)).rgb+texture(uTex,vUv+vec2(-p.x,p.y)).rgb; o = vec4(c/16.*uAmt,1.); }`;
export const POST_FS = NOISE + `in vec2 vUv; out vec4 o; uniform sampler2D uTex, uBloom; uniform float uTime, uFade, uAspect, uGlow; 
vec3 film(vec3 x){ x = max(x,0.); vec3 a = x*(x*2.35+.06)/(x*(x*2.2+.62)+.13); return clamp(a,0.,1.); }
void main(){ vec2 q = vUv-.5; vec3 c = texture(uTex,vUv).rgb; vec2 ca = q*dot(q,q)*.006; c.r = texture(uTex,vUv+ca).r; c.b = texture(uTex,vUv-ca).b; c += texture(uBloom,vUv).rgb*uGlow; c *= 1.-.42*smoothstep(.25,.95,length(q*vec2(min(uAspect,1.35),1.1))); c = film(c*uFade); c = pow(c,vec3(1./2.2)); c += (h1(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.018; o = vec4(c,1.); }`;
