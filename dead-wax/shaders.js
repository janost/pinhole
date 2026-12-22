// All GLSL. World space has its origin where the needle touches the groove:
// +x points away from the spindle, -z is where the needle is going, +y is up.
// A point on the disc is (rho, a): distance from the spindle and angle ahead of the needle.

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
#define TAU 6.28318530718
#define PI 3.14159265359
const float H = 0.44, R0 = 120.0, TURNS = 78.0;
uniform mat4 uVP; uniform vec3 uCam; uniform vec2 uRes;
uniform float uTime, uMirror;
uniform float uRN;      // needle's distance from the spindle
uniform float uRG;      // radius of the groove centre line at the needle's angle
uniform float uTF; uniform int uTI;  // turns so far at that point: whole and fraction
uniform float uPhiOff;  // angle between that groove and the needle, 0 when the needle is in it
uniform float uW;       // 0 in the valley, 1 in the room
uniform float uSpeed;   // groove units per second right now
uniform float uSmear;   // groove units the disc turns during one frame
uniform vec3 uL, uLC;   // the lit stylus
uniform float uLvl, uEng, uGZ;
uniform vec3 uFogC; uniform float uFogD, uLamp;
uniform vec3 uTint;

float h11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 er(float a){ return vec3(cos(a),0.,-sin(a)); }
vec3 et(float a){ return vec3(-sin(a),0.,-cos(a)); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
`;

// How the needle's light reaches a point: past the ridges, and past the forks.
const LIGHT = `
uniform sampler2DShadow uShadow; uniform float uRidge;
vec2 shUV(vec3 v, float d){ return vec2(atan(v.z,-v.x)/TAU+.5, asin(clamp(v.y/d,-1.,1.))/(PI*.8)+.5); }
float ridgeVis(vec3 P){
  vec2 c = vec2(P.x+uRN, P.z); float rho = length(c), a = atan(-c.y, c.x);
  float d = rho-(uRG-a/TAU), ad = abs(d), v = 1.;
  if(ad > .5){ float hr = uL.y+(P.y-uL.y)*(.46/ad); v *= smoothstep(H-.05,H+.03,hr); }
  vec2 A = vec2(uRN,0.), B = c-A; float t = clamp(-dot(A,B)/max(dot(B,B),1e-6),0.,1.);
  float rm = length(A+B*t), y = mix(uL.y,P.y,t);
  v *= 1.-smoothstep(.27,.44,uRG-rm-(a*t)/TAU)*(1.-smoothstep(H-.06,H+.05,y));
  return mix(1.,v,uRidge);
}
float forkShadow(vec3 P){
  vec3 v = P-uL; float d = length(v); vec2 uv = shUV(v,d); float z = sqrt(d/30.)-.0035;
  float s = 0.; vec2 e = vec2(.0009,.0022);
  s += texture(uShadow, vec3(uv+e*vec2(-.6,-.6), z)); s += texture(uShadow, vec3(uv+e*vec2(.6,-.6), z));
  s += texture(uShadow, vec3(uv+e*vec2(-.6,.6), z)); s += texture(uShadow, vec3(uv+e*vec2(.6,.6), z));
  return s*.25;
}
vec3 glowAlong(vec3 ro, vec3 rd, float tmax){   // unshadowed mist lit by the stylus, closed form
  vec3 q = uL-ro; float D = dot(q,rd), h = sqrt(max(dot(q,q)-D*D,0.)+.012);
  return uLC*uFogC*uFogD*(atan((tmax-D)/h)-atan(-D/h))/h;
}
float hg(float c, float g){ float k = 1.+g*g-2.*g*c; return (1.-g*g)/(k*sqrt(k)); }
`;

// What polished steel in the valley sees.
const ENV = `
uniform vec3 uBoxDir;
vec3 valleyEnv(vec3 R, vec3 P, float rough){
  vec3 q = uL-P; float d2 = dot(q,q), d = sqrt(d2); vec3 l = q/d; float c = max(dot(R,l),0.);
  vec3 sky = mix(vec3(.006,.009,.011), vec3(.014,.020,.024), smoothstep(0.,.8,R.y));
  float nb = smoothstep(.62-rough*.3,.80,dot(R,uBoxDir));
  sky += nb*vec3(.30,.20,.10)*uLC*.05*(.7+.5*uLvl);
  float side = pow(1.-abs(R.y),2.)*abs(R.x);
  vec3 wall = vec3(.16,.028,.014)*uLC*side/(d2*.7+.5)*.30;
  float near = rough<.25 ? exp(-length(P-uCam)*.45) : 0., pan = .55+.45*near*sin(R.y*31.)*sin(atan(R.z,R.x)*17.+P.z*9.);
  wall += vec3(.62,.30,.10)*side*pan*pan*(rough<.25?.42:.16)*(1.-uW);
  vec3 mist = uLC*uFogC*(pow(c,5.)*.35+pow(c,24.)*.9)*uFogD*5./(d+.35);
  float dn = smoothstep(0.,-.5,R.y);
  return sky*(1.-.75*dn)*.9+wall+mist*(1.-.6*dn);
}
float ggx(float nh, float r){ float a = r*r, a2 = a*a, k = nh*nh*(a2-1.)+1.; return a2/(PI*k*k); }
`;

const DISP = `
// The recording itself, cut sideways: both walls of a groove move together.
float cut(float ws, float k, float t, float lod){
  float e = .55+.45*sin(ws*.21+k*1.7)*sin(ws*.083+k*2.3);
  float f1 = 1.-smoothstep(.10,.32,lod), f2 = 1.-smoothstep(.03,.12,lod), f3 = 1.-smoothstep(.01,.035,lod);
  float d = .030*e*sin(ws*6.9+2.*sin(ws*.9+k))*f1 + .0125*e*sin(ws*17.3+k+t*1.6)*f1
          + .0048*sin(ws*47.+3.*sin(ws*2.1)+t*2.6)*f2 + .0011*sin(ws*131.+4.*sin(ws*3.3))*f3;
  return d*(1.-t*t*t);
}
float wallU(float t){ float q = t*t*t; return .272+.045*t+.183*q*q; }
float wallY(float t){ return -.05+(H+.05)*(1.-pow(1.-t,1.38)); }
float grooveMask(float T){ return smoothstep(.0,.25,T)*(1.-smoothstep(TURNS-.35,TURNS-.02,T)); }
`;

// Shared by both groove strips.
const STRIPV = `
layout(location=0) in vec3 aP;
uniform int uM0; uniform float uK, uAC, uSpan, uDQ;
float spanA(float q){ return sign(q)*uSpan*(exp(uK*abs(q))-1.)/(exp(uK)-1.); }
out vec3 vW; out vec4 vG; flat out float vSide; out float vM; out float vA;
`;

export const wallVS = HEAD + DISP + STRIPV + `
void main(){
  float m = float(uM0+gl_InstanceID), a = uAC+spanA(aP.x), t = aP.y;
  float tot = uTF+a/TAU+m, T = float(uTI)+tot, k = floor(T), fr = fract(tot);
  float rc = uRG-a/TAU-m, circ = TAU*(R0-k), ws = fr*circ;
  float gm = grooveMask(T), lod = uDQ*uSpan*uK*exp(uK*abs(aP.x))/(exp(uK)-1.)*rc;
  float seam = smoothstep(0.,2.,ws)*smoothstep(0.,2.,circ-ws);
  float u = aP.z*wallU(t)+cut(ws,k,t,lod)*seam*gm;
  float y = mix(-.02, wallY(t), gm);
  if(rc < 41.) y = -.02;
  vec3 P = er(a)*(rc+u)-vec3(uRN,0,0); P.y = y;
  vW = P; vG = vec4(tot,t,u,gm); vSide = aP.z; vM = m; vA = a;
  gl_Position = uVP*vec4(P.x,P.y*uMirror,P.z,1.);
}`;

const FAR = `
uniform sampler2D uRefl; uniform sampler2DShadow uLampSh; uniform mat4 uLampVP; uniform vec3 uLampDir;
uniform float uRing, uPx; uniform vec3 uLampPos;
float lampShadow(vec3 P){
  vec3 ax = P-uLampPos; float al = dot(ax,-uLampDir), cone = smoothstep(.40,.20,length(ax+uLampDir*al)/max(al,1.));
  vec4 q = uLampVP*vec4(P,1.); vec3 c = q.xyz/q.w*.5+.5; if(c.z>1.) return 1.;
  float s = 0.; for(int i=0;i<4;i++){ vec2 o = vec2(i&1,i>>1)*2.-1.; s += texture(uLampSh, vec3(c.xy+o*.0011, c.z-.0025)); }
  return s*.25*cone;
}
// Candles going past too fast to see one by one leave trails, as in a long exposure.
float trails(float u, float ws, float k, float w){
  float s = 0.; w = max(w,.013);
  for(int j=0;j<5;j++){ float fj = float(j), x = (h21(vec2(k,fj*3.7+1.))-.5)*.50, d = (u-x)/w; s += exp(-d*d)*(.25+.95*vnoise(vec2(ws*.45+fj*9.,k*3.+fj))); }
  return s*.013/w;
}
// The disc seen from far enough away that a groove is thinner than a pixel.
vec3 farDisc(vec3 P, float a, float rho, float T, vec3 V, bool past, float k, float ws){
  vec3 tg = et(a), Hv = normalize(V+uLampDir); float th = dot(tg,Hv), s2 = max(1.-th*th,0.);
  // radial size of a pixel on the disc, from the camera and not from derivatives, which misbehave on slivers
  float fr = length(uCam-P)/uPx*mix(1.,1./max(V.y,.1),abs(dot(er(a),normalize(vec3(V.x,1e-4,V.z)))));
  float loud = .55+.45*vnoise(vec2(k*.37,3.))+.25*sin(k*2.1);
  float inG = smoothstep(.0,.3,T)*(1.-smoothstep(TURNS-.3,TURNS,T));
  float sh = lampShadow(P);
  float line = .72+.55*h11(k+3.);
  vec3 sp = vec3(1.,.80,.56)*(pow(s2,26.)*.10+pow(s2,260.)*.52)*loud*line*inG;
  sp += vec3(1.,.8,.56)*pow(max(dot(vec3(0,1,0),Hv),0.),700.)*3.*(1.-inG);
  vec3 c = vec3(.0075,.0035,.0028)*(.5+line*.6)+sp*sh*1.3;
  float F = .04+.96*pow(clamp(1.-V.y,0.,1.),5.);
  vec2 uv = gl_FragCoord.xy/uRes; vec3 rf = vec3(0.);
  float jt = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  for(int i=0;i<4;i++) rf += min(texture(uRefl, uv+vec2(0.,(float(i)-1.5+jt)*.008*inG)).rgb,vec3(1.5));
  c += rf*.25*F*mix(1.,.55,inG);
  c *= mix(.12,1.,uLamp);
  if(past && inG>.5){
    float cell = floor(ws/.62), fl = h21(vec2(cell,k));
    vec2 q = vec2(fract(ws/.62)-.5, 0.);
    float lat = fract(rho-uRG+a/TAU+.5)-.5, pt = smoothstep(.32,.0,abs(q.x))*step(.35,fl)*2.2;
    pt *= mix(smoothstep(.34,.0,abs(lat+(h11(fl*71.)-.5)*.2))*2.2, 1., smoothstep(.25,.6,fr));
    float flat_ = mix(min(trails(lat,ws,k,fr*.7)*5.,3.5), .9, smoothstep(.25,.6,fr));
    float g = mix(pt, flat_, smoothstep(.08,.40,uSmear+fwidth(ws)*.4+max(uW-.6,0.)*2.));
    c += vec3(1.,.44,.12)*g*(.055+.045*h11(k*1.3))*(.4+.6*line);
  }
  float rw = max(fr*1.3,.35);
  c += vec3(1.,.72,.42)*smoothstep(rw,0.,abs(rho-uRing))*step(0.,uRing)*1.6;
  return c;
}
`;

export const wallFS = HEAD + LIGHT + ENV + DISP + FAR + `
in vec3 vW; in vec4 vG; flat in float vSide; in float vM; in float vA; out vec4 o;
void main(){
  vec3 P = vW; if(uMirror<0. && P.y<0.) discard;
  float t = clamp(vG.y,0.,1.), tot = vG.x, T = float(uTI)+tot, k = floor(T), circ = TAU*(R0-k), ws = fract(tot)*circ;
  vec3 V = normalize(uCam*vec3(1,uMirror,1)-P);
  float foot = max(length(fwidth(P.xz)), 1e-5), rho = length(P.xz+vec2(uRN,0.));
  float dphi = vA+TAU*vM+uPhiOff; bool past = dphi<0.;
  float fm = max(smoothstep(.16,.55,foot),smoothstep(.55,.8,uW));
  vec3 far = vec3(0.);
  if(fm>0.){ far = farDisc(P,vA,rho,T,V,past,k,ws); if(fm>=1.){ o = vec4(far,1.); return; } }
  float lod = foot*.8, e = .0025+foot*.5, seam = smoothstep(0.,2.,ws)*smoothstep(0.,2.,circ-ws);
  float dDw = (cut(ws+e,k,t,lod)-cut(ws-e,k,t,lod))/(2.*e)*seam*vG.w;
  float dt = .01, tt = min(t,.985);
  float du = vSide*(wallU(tt+dt)-wallU(tt))/dt+(cut(ws,k,tt+dt,lod)-cut(ws,k,tt,lod))/dt*seam;
  float dy = (wallY(tt+dt)-wallY(tt))/dt;
  vec3 dW = vec3(dDw,0.,1.), dT = vec3(du,dy,0.);
  vec3 n = normalize(cross(dT,dW))*-vSide; n *= -sign(n.x*vSide+1e-6)*1.; if(n.y<0.) n = -n;
  if(vSide*n.x>0.&&t<.9) n.x = -n.x;
  // faint horizontal bedding, so the cliffs look cut and not moulded
  float bed = sin(P.y*210.+sin(ws*3.)*2.)*sin(P.y*77.+ws*.7); n.y += bed*.05*(1.-smoothstep(.002,.008,foot));
  // lathe marks run along the land between two grooves
  float land = smoothstep(.70,.95,t), mk = sin(vG.z*620.+vnoise(vec2(ws*1.5,vG.z*40.))*5.)+.7*sin(vG.z*233.+1.); n.x += mk*.055*land*(1.-smoothstep(.0012,.006,foot));
  float grain = .80+.20*vnoise(vec2(ws*3.,vG.z*170.)); n = normalize(n);
  vec3 N = er(vA)*n.x+vec3(0,n.y,0)+et(vA)*n.z;
  vec3 q = uL-P; float d2 = dot(q,q), d = sqrt(d2); vec3 l = q/d, Hh = normalize(l+V);
  float nl = max(dot(N,l),0.), nv = max(dot(N,V),.03);
  float vis = ridgeVis(P+N*.01), sh = d<14.&&abs(vM)<.5 ? forkShadow(P+N*.008) : 1.;
  vec3 E = uLC*vis/(d2+.02);
  float r = .26+.16*vnoise(vec2(ws*2.,P.y*14.))+smoothstep(0.,.05,foot)*.25;
  float F = .045+.955*pow(clamp(1.-dot(V,Hh),0.,1.),5.);
  vec3 c = E*sh*nl*ggx(max(dot(N,Hh),0.),r)*F*(.55-.35*smoothstep(.75,1.,n.y));
  vec3 R = reflect(-V,N); float Fe = .045+.95*pow(1.-nv,5.);
  float crest = smoothstep(.72,1.,t); c += valleyEnv(R,P,r)*Fe*(abs(vM)<.5?1.:mix(.35,1.,crest));
  // shellac is resin: light soaks in and comes back garnet, and thin ridges glow amber from behind
  vec3 gar = vec3(.42,.050,.020);
  c += E*(.25+.75*sh)*gar*(nl*.075+.010)*(1.+.5*bed);
  float th = mix(1.6,.27,pow(t,1.6));
  float od = abs(length(P.xz+vec2(uRN,0.))-(uRG-vA/TAU));
  float along = exp(-max(d-.7,0.)*.32);
  vec3 tr = exp(-vec3(1.1,3.9,8.5)*th*(1.+max(od-.5,0.)*2.4));
  c += uLC*tr*.125*mix(1.,grain*grain*1.15,land)*along*smoothstep(.45,1.,t)*(abs(vM)<.5?mix(.6,1.,crest):1.)/(1.+d2*.05);
  // windows
  float sincev = -dphi*(uRG-vA/TAU);
  if(abs(vM)<.5 && vG.w>.9){
    vec2 g = vec2(ws/.0105, P.y/.0115), id = floor(g), f = fract(g)-.5; float hh = h21(id+k*17.);
    float town = smoothstep(.52,.74,vnoise(vec2(ws*.85+k*9.,k+vSide*4.))+.26*vnoise(vec2(ws*2.6+k,P.y*9.))-.10)*smoothstep(.025,.05,P.y)*smoothstep(.40,.36,P.y);
    float on = smoothstep(-15.+hh*7.,-13.5+hh*7.,sincev)*(1.-smoothstep(3.+hh*12.,3.4+hh*12.,sincev));
    float fw = foot/.0105, box = smoothstep(.20+fw*.5,.20-fw*.5,abs(f.x))*smoothstep(.27+fw*.5,.27-fw*.5,abs(f.y));
    box = mix(box,.10,smoothstep(.6,1.6,fw));
    float lit = step(1.-.50*town,hh)*on*step(.02,town);
    float mull = 1.-.6*smoothstep(.06,.03,abs(f.x))*(1.-smoothstep(.06,.2,fw));
    c += mix(vec3(1.,.50,.17),vec3(1.,.74,.42),h11(hh*91.))*box*mull*lit*(.55+.9*h11(hh*37.))*(.93+.07*sin(uTime*(2.+hh*5.)+hh*60.))*1.5*(1.-uW);
  }
  c += vec3(.0030,.0042,.0050)*max(n.y,0.)*(1.-uW);
  if(uLamp>.01){ vec3 Hl = normalize(V+uLampDir); float la = lampShadow(P)*uLamp*max(dot(N,uLampDir),0.);
    c += vec3(1.,.8,.56)*la*(ggx(max(dot(N,Hl),0.),.30)*.045+.004); c += gar*la*.03; }
  o = vec4(mix(c,far,fm),1.);
}`;

export const waterVS = HEAD + STRIPV + `
void main(){
  float m = float(uM0+gl_InstanceID), a = uAC+spanA(aP.x), rc = uRG-a/TAU-m, u = aP.y;
  vec3 P = er(a)*(rc+u)-vec3(uRN,0,0);
  vW = P; vG = vec4(uTF+a/TAU+m,0.,u,1.); vSide = 0.; vM = m; vA = a;
  gl_Position = uVP*vec4(P,1.);
}`;

export const waterFS = HEAD + LIGHT + FAR + `
in vec3 vW; in vec4 vG; flat in float vSide; in float vM; in float vA; out vec4 o;
uniform vec4 uRip[12]; uniform float uSpark;
void main(){
  vec3 P = vW; vec3 V = normalize(uCam-P); float dist = length(uCam-P);
  float tot = vG.x, T = float(uTI)+tot, k = floor(T), ws = fract(tot)*TAU*(R0-k), rho = length(P.xz+vec2(uRN,0.));
  float dphi = vA+TAU*vM+uPhiOff; bool past = dphi<0.;
  float foot = max(length(fwidth(P.xz)),1e-5), fm = max(smoothstep(.16,.55,foot),smoothstep(.55,.8,uW));
  vec3 far = vec3(0.);
  if(fm>0.){ far = farDisc(P,vA,rho,T,V,past,k,ws); if(fm>=1.){ o = vec4(far,1.); return; } }
  vec2 g = vec2(0.);
  float fd = 1.-smoothstep(.006,.05,foot);
  bool own = abs(vM)<.5||T>TURNS-.35;
  if(dist<16.&&own){
    for(int i=0;i<12;i++){ vec4 r = uRip[i]; if(r.w<=0.) continue; vec2 d = P.xz-r.xy; float l = length(d)+1e-4, w = l-r.z*.30;
      if(abs(w)>.2) continue;
      g += d/l*r.w*exp(-w*w*150.)*cos(w*64.)*exp(-r.z*.75)/(1.+l*2.5); }
    if(P.z>-.05&&P.z<5.){ float ax = abs(P.x), w = ax-.26*(P.z+.03), e = exp(-P.z*.8)*uEng;
      g += vec2(sign(P.x),-.3)*(exp(-w*w*(500./(1.+P.z*5.)))*cos(w*85.-P.z*4.)*.5+.16*sin(P.z*42.)*exp(-ax*ax*90.))*e; }
  }
  vec2 wp = vec2(P.x,P.z-uGZ);
  g += .020*vec2(sin(wp.y*5.+wp.x*9.+uTime*.7),cos(wp.y*7.-wp.x*6.-uTime*.6))*.6;
  g += .012*vec2(sin(wp.y*23.-uTime*1.3),cos(wp.x*31.+wp.y*17.+uTime));
  g *= fd;
  vec3 N = normalize(vec3(-g.x*.22,1.,-g.y*.22));
  vec2 uv = gl_FragCoord.xy/uRes;
  vec4 c0 = uVP*vec4(P,1.), c1 = uVP*vec4(P+vec3(N.x,0.,N.z)*.42*min(dist,2.5),1.);
  vec2 off = (c1.xy/c1.w-c0.xy/c0.w)*.5; uv = clamp(uv+off,.002,.998);
  vec3 rf = texture(uRefl,uv).rgb*.5+texture(uRefl,uv+vec2(0.,.004)).rgb*.25+texture(uRefl,uv-vec2(0.,.004)).rgb*.25;
  float F = .05+.95*pow(clamp(1.-dot(V,N),0.,1.),4.2);
  vec3 q = uL-P; float d2 = dot(q,q);
  float vis = ridgeVis(P+vec3(0,.01,0));
  float sh = d2<200.&&own ? forkShadow(P+vec3(0,.004,0)) : 1.;
  vec3 rr = reflect(-V,N); vec3 c = (rf+(own?glowAlong(P,rr,5.)*(.3+.7*vis)*(.15+.85*hg(dot(rr,normalize(q)),.65))*.045:vec3(0.)))*F*.92;
  c += uLC*vis*(.35+.65*sh)*vec3(.12,.020,.010)*.10/(d2+.05);
  c += uLC*uFogC*vis*sh*.004/(d2+.10);
  if(past && T<TURNS && length(P.xz)>uSpark){
    float cell = floor(ws/.36), h = h21(vec2(cell,k)), hx = h11(h*57.); vec2 cc = vec2(fract(ws/.36)-.5+.3*(h-.5), 0.);
    float sz = max(.022,foot*.9), sm = min(uSmear,.22), dd = length(vec2(max(abs(cc.x)*.36-sm*.5,0.),vG.z-(hx-.5)*.42)), blur = smoothstep(.08,.40,uSmear);
    c += vec3(1.,.46,.13)*exp(-dd*dd/(sz*sz))*(.022*.022)/(sz*sz)/(1.+sm*.6/sz)*(1.-blur)*step(.25,h)*14.*(.85+.15*sin(uTime*7.*h+h*50.));
    c += vec3(1.,.42,.11)*(.010+trails(vG.z,ws,k,foot*.7)*.75*blur);
  }
  float dead = smoothstep(TURNS-.4,TURNS,T)+smoothstep(.3,0.,T);
  c = mix(c, c*vec3(.9,.95,1.), dead);
  o = vec4(mix(c,far,fm),1.);
}`;

// Flat ring of dead wax and the lead-in: same water, drawn as one annulus.
export const plainVS = HEAD + `
layout(location=0) in vec3 aP;
uniform vec2 uRad;
out vec3 vW; out vec4 vG; flat out float vSide; out float vM; out float vA;
void main(){
  float a = aP.x*PI, rho = mix(uRad.x,uRad.y,aP.y);
  vec3 P = er(a)*rho-vec3(uRN,0,0); P.y = -.002; vW = P; float dr = uRG-a/TAU-rho; vM = dr; vSide = 0.;
  vG = vec4(uTF+a/TAU+dr,0.,0.,0.); vA = a;
  gl_Position = uVP*vec4(P,1.);
}`;

const FORKV = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aX;
layout(location=3) in vec4 iA;  // angle, groove, offset across, height
layout(location=4) in vec4 iB;  // loudness, random, time last touched, pitch hue
uniform float uDA; uniform int uReed; uniform float uReedF; uniform int uReedN; uniform float uSink, uWinR;
struct Fk { vec3 base; float a, h, since, rnd, hue, vel, touch; };
Fk getFork(){
  Fk f; vec4 A = iA, B = iB; float a, m;
  if(uReed>=0){
    float id = float(uReed%65536+gl_InstanceID); float r1 = h11(id*.713+1.), r2 = h11(id*1.31+7.), r3 = h11(id*.377+3.);
    float ds = (float(gl_InstanceID-uReedN)+r1-uReedF)*.055; a = ds/uRN; m = 0.;
    A = vec4(a,0.,(r2<.5?-1.:1.)*(.105+.15*sqrt(r3)),.030+.055*r1*r3); B = vec4(.12,r2,-100.,r1);
  } else { a = A.x-uDA; m = A.y; }
  float rc = uRG-a/TAU-m;
  f.a = a; f.h = A.w; f.rnd = B.y; f.hue = B.w; f.vel = B.x; f.touch = B.z;
  f.since = -(a+TAU*m+uPhiOff)*rc;
  f.base = er(a)*(rc+A.z)-vec3(uRN,0,0);
  f.h *= 1.-smoothstep(.72,1.,length(f.base)/uWinR);
  return f;
}
float tSince(Fk f){ return f.since/max(uSpeed,.05); }
float sunk(Fk f){ return smoothstep(2.4+f.rnd*1.3,8.2+f.rnd*2.8,f.since); }
vec3 place(Fk f, vec3 p, out vec3 nrm){
  float ts = tSince(f), tt = uTime-f.touch;
  float amp = (f.since>0. ? exp(-max(ts,0.)*.85)*f.vel : 0.)+(tt<9.?exp(-tt*1.1)*.8:0.);
  float w = clamp((p.y-.40)/.60,0.,1.); w *= w;
  p.x += aX.x*w*amp*.030*sin(uTime*61.+f.rnd*40.);
  float kick = f.since>0. ? exp(-ts*1.5)*sin(ts*7.)*.10*f.vel : 0.;
  kick += tt<9. ? exp(-tt*2.2)*sin(tt*9.)*.10 : 0.;
  float gust = f.since<0. ? .10*exp(f.since*2.2) : 0.;
  vec3 n = aN; float yaw = f.a+(f.rnd-.5)*1.1, c = cos(yaw), s = sin(yaw);
  vec3 q = p*f.h;
  float lean = (f.rnd-.5)*.10+kick, fall = gust+kick*.6;
  q.x += q.y*lean; q.z -= q.y*fall;
  q = vec3(c*q.x+s*q.z,q.y,-s*q.x+c*q.z); nrm = normalize(vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z));
  q.y -= sunk(f)*(f.h-.016-.010*f.rnd)*uSink;
  return f.base+q;
}
vec3 hueOf(float h){ return .5+.5*cos(TAU*(h+vec3(.02,.36,.66))); }
`;

export const forkVS = HEAD + FORKV + `
out vec3 vW, vN; out float vY; out vec4 vF;
void main(){
  Fk f = getFork(); vec3 n; vec3 P = place(f,aP,n);
  float ts = tSince(f), tt = uTime-f.touch;
  vW = P; vN = n; vY = aP.y;
  float hit = (f.since>0.?exp(-ts*1.6)*f.vel:0.)+(tt<9.?exp(-tt*1.8)*.9:0.);
  vF = vec4(hueOf(f.hue)*hit, f.rnd);
  gl_Position = uVP*vec4(P.x,P.y*uMirror,P.z,1.);
}`;

export const forkFS = HEAD + LIGHT + ENV + `
in vec3 vW, vN; in float vY; in vec4 vF; out vec4 o;
void main(){
  vec3 P = vW; if(P.y<0.) discard;
  vec3 eye = uCam*vec3(1,uMirror,1), V = normalize(eye-P), N = normalize(vN); if(dot(N,V)<0.) N = reflect(N,V);
  vec3 q = uL-P; float d2 = dot(q,q), d = sqrt(d2); vec3 l = q/d, Hh = normalize(l+V);
  // blued steel: heat colours run up the tines
  float y = clamp(vY+(vF.w-.5)*.22,0.,1.);
  vec3 tint = mix(vec3(.80,.56,.27),vec3(.46,.16,.36),smoothstep(.12,.32,y));
  tint = mix(tint,vec3(.10,.17,.62),smoothstep(.28,.50,y));
  tint = mix(tint,vec3(.26,.46,.80),smoothstep(.60,1.0,y));
  float nv = clamp(dot(N,V),0.,1.), fr = pow(1.-nv,5.);
  vec3 F = mix(tint,vec3(1.),fr*.9);
  float vis = ridgeVis(P), sh = forkShadow(P+N*.006+l*.012);
  vec3 E = uLC*vis*sh/(d2+.015);
  vec3 c = F*E*max(dot(N,l),0.)*ggx(max(dot(N,Hh),0.),.34)*.62;
  c += F*E*pow(clamp(1.-abs(dot(N,V)),0.,1.),3.)*.16*max(dot(-V,l),0.);  // light catching the edges from behind
  c += F*valleyEnv(reflect(-V,N),P,.2)*2.1;
  c += F*pow(1.-nv,2.5)*vec3(.030,.044,.070)*(1.-uW);
  c += tint*E*max(dot(N,l),0.)*.10;
  c += vF.rgb*(pow(1.-nv,2.5)*.9+.05+.35*smoothstep(.90,1.,vY))*smoothstep(.2,.6,vY)*.80;
  c += vec3(1.,.8,.56)*uLamp*.05*tint;
  o = vec4(c,1.);
}`;

export const forkShVS = HEAD + FORKV + `
void main(){
  Fk f = getFork(); vec3 n; vec3 P = place(f,aP,n);
  vec3 v = P-uL; float d = length(v); vec3 b = f.base-uL;
  float az = atan(v.z,-v.x), ab = atan(b.z,-b.x); az += TAU*floor((ab-az)/TAU+.5);
  gl_Position = vec4(az/PI, asin(clamp(v.y/d,-1.,1.))/(PI*.4), sqrt(d/30.)*2.-1., 1.);
  if(d>29.||P.y<-.05) gl_Position = vec4(2.,2.,2.,1.);
}`;
export const nullFS = `#version 300 es
precision mediump float; void main(){}`;

// What a fork gives off once it has been rung.
export const dustVS = HEAD + FORKV + `
uniform float uPx; out vec3 vC;
void main(){
  Fk f = getFork(); float j = float(gl_VertexID), r1 = h11(j*1.17+f.rnd*311.), r2 = h11(j*2.31+f.rnd*97.), r3 = h11(j*.77+f.rnd*53.);
  float t = f.since/1.4-r1*r1*3.2, life = 6.+r2*9.;
  float tt = uTime-f.touch; if(tt<9. && f.since<=0.){ t = tt-r1*.5; life = 1.5+r2*3.; if(j>26.) t = -1.; }
  gl_PointSize = 0.; gl_Position = vec4(2.,2.,2.,1.); vC = vec3(0.);
  if(t<=0.||t>life||f.since>24.) return;
  float y0 = f.h*mix(.35,1.,sqrt(r3))*(1.-sunk(f)*.6);
  vec3 P = f.base+vec3((r2-.5)*.10*f.h,y0,(r1-.5)*.05);
  float ph = r1*TAU, sw = 1.-exp(-t*.5);
  P += vec3(sin(ph+t*.9)*.05+sin(t*.37+f.rnd*9.)*.07, .035*t+.0085*t*t, cos(ph*2.+t*.7)*.05+.06*t*(r3-.3))*sw;
  P.xz += (vec2(r2,r3)-.5)*.16*sw;
  vec4 c = uVP*vec4(P.x,P.y*uMirror,P.z,1.); gl_Position = c;
  float fade = smoothstep(0.,.25,t)*(1.-smoothstep(life*.45,life,t)), tw = .45+.55*sin(uTime*(3.+r2*7.)+j);
  vec3 q = uL-P; float near = 1./(dot(q,q)*.55+.22);
  float sz = (.0026+.0050*r3*r3*r3)*uPx/max(c.w,.02);
  float k = min(sz/1.6,1.); gl_PointSize = clamp(sz,1.6,16.);
  vC = (mix(vec3(1.,.86,.66),hueOf(f.hue),.30)*uLC*.075*near+hueOf(f.hue)*.16+vec3(.26,.18,.10))*fade*(.35+tw*tw*1.5)*k*k*(.35+f.vel);
  if(sz>16.) vC *= 16./sz;
}`;
export const dustFS = `#version 300 es
precision highp float; in vec3 vC; out vec4 o;
void main(){ float r = length(gl_PointCoord-.5)*2.; o = vec4(vC*(exp(-r*r*5.)*1.25+exp(-r*r*60.)*1.6)*smoothstep(1.,.7,r),0.); }`;

// A candle on every fork that has gone under.
export const candleVS = HEAD + FORKV + `
out vec2 vQ; out float vK, vS;
void main(){
  Fk f = getFork(); vec2 q = vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;
  float on = smoothstep(6.0+f.rnd*3.,7.8+f.rnd*3.,f.since)*step(.09,f.h);
  gl_Position = vec4(2.,2.,2.,1.); vQ = q; vK = 0.; vS = f.rnd; if(on<=0.) return;
  vec3 P = f.base+vec3(0.,.034,0.); vec4 c = uVP*vec4(P.x,P.y*uMirror,P.z,1.);
  float s = max(.030+.012*f.rnd, c.w*3.2/uRes.y); float sc = (.030+.012*f.rnd)/s;
  vec3 R = vec3(uVP[0][0],uVP[1][0],uVP[2][0]); R = normalize(R);
  P += R*q.x*s+vec3(0,1,0)*q.y*s; gl_Position = uVP*vec4(P.x,P.y*uMirror,P.z,1.);
  vK = on*sc*sc*(1.-smoothstep(7.,17.,uCam.y));
}`;
export const candleFS = `#version 300 es
precision highp float; in vec2 vQ; in float vK, vS; out vec4 o; uniform float uTime;
void main(){
  float fl = sin(uTime*9.+vS*70.)*.5+sin(uTime*14.7+vS*31.)*.5; vec2 q = vQ; q.x += fl*.035*(q.y+.4);
  float r = dot(vQ,vQ), y = q.y*.5+.32; float w = .085*sqrt(clamp(y*2.6,0.,1.))*(1.-smoothstep(.15,.75,y));
  float core = smoothstep(w+.05,w*.2,abs(q.x))*step(0.,y)*step(y,.75);
  float halo = max(1.-r,0.); halo = halo*halo*halo*.30/(.12+r*2.);
  vec3 c = mix(vec3(1.,.42,.09),vec3(1.,.82,.45),smoothstep(.5,.0,abs(y-.18)))*core*2.6+vec3(1.,.38,.08)*halo*.55;
  o = vec4(c*vK*(.9+.1*fl),0.);
}`;

// Everything made by whoever built the gramophone.
export const machVS = HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aX;
uniform mat4 uModel; out vec3 vW, vN, vO; out vec2 vX; flat out float vMat;
void main(){
  vec4 w = uModel*vec4(aP,1.); vW = w.xyz; vN = mat3(uModel)*aN; vO = aP; vX = aX; vMat = floor(aX.x+.0001);
  gl_Position = uVP*vec4(w.x,w.y*uMirror,w.z,1.);
}`;
export const machShVS = HEAD + `
layout(location=0) in vec3 aP; uniform mat4 uModel, uLampVP;
void main(){ gl_Position = uLampVP*(uModel*vec4(aP,1.)); }`;

export const machFS = HEAD + LIGHT + FAR + `
in vec3 vW, vN, vO; in vec2 vX; flat in float vMat; out vec4 o;
uniform sampler2D uLabel; uniform float uDisc, uLabelBlur; uniform vec3 uBoxAx;
float sbox(vec2 p, vec2 b, float s){ vec2 d = abs(p)-b; return smoothstep(s,-s,max(d.x,d.y)); }
vec3 room(vec3 R, float rough){
  vec3 c = mix(vec3(.004,.005,.006),vec3(.034,.026,.019),smoothstep(-.3,1.,R.y));
  vec3 u = normalize(cross(uLampDir,vec3(0,1,0))), v = cross(u,uLampDir); float f = dot(R,uLampDir);
  if(f>0.){ vec2 p = vec2(dot(R,u),dot(R,v))/f; c += vec3(1.,.76,.48)*sbox(p,vec2(.30,.42),.04+rough)*5.5; }
  vec3 w = normalize(vec3(-.95,.22,-.25)); vec3 wu = normalize(cross(w,vec3(0,1,0))), wv = cross(wu,w); f = dot(R,w);
  if(f>0.){ vec2 p = vec2(dot(R,wu),dot(R,wv))/f; float pane = sbox(vec2(abs(p.x)-.17,abs(abs(p.y)-.22)-.0),vec2(.14,.19),.03+rough); c += vec3(.20,.34,.46)*pane*1.1; }
  c += vec3(.25,.10,.03)*pow(max(dot(R,normalize(vec3(.8,-.05,.5))),0.),6.)*.4;
  return c;
}
void main(){
  if(uMirror<0. && vW.y<0.) discard;
  vec3 eye = uCam*vec3(1,uMirror,1), V = normalize(eye-vW), N = normalize(vN); bool back = dot(N,V)<0.; if(back) N = -N;
  float m = vMat, rough = .12, metal = 1.; vec3 b = vec3(.88,.60,.27); float emis = 0.; vec3 em = vec3(0.); float clear = 0.;
  if(m<.5){ float br = vnoise(vec2(vX.y*400.,vO.y*2.)); rough = .10+.10*br; b *= .92+.1*br; }
  else if(m<1.5){ b = vec3(.60,.61,.63); rough = .16; float yy = length(vO.xyz); N = normalize(N+uBoxAx*(.07*sin(yy*150.)*smoothstep(1.95,1.75,yy)*step(1.4,yy)*(1.-smoothstep(.004,.02,fwidth(yy)))+.05*(vnoise(vec2(yy*30.,1.))-.5))); }
  else if(m<2.5){ // mica, corrugated, trembling
    float r = length(vO.xz), wob = sin(r*2.6-uTime*17.)*uLvl*.10+sin(r*1.35+uTime*9.)*uLvl*.05;
    float rib = sin(r*5.4)*.16*smoothstep(15.5,14.,r)+wob; N = normalize(N+rib*normalize(cross(N,cross(normalize(vW-uL),N)))*.55);
    b = mix(vec3(.30,.19,.09),vec3(.17,.13,.085),smoothstep(2.,16.,r)); float fleck = vnoise(vO.xz*2.2)*vnoise(vO.xz*7.); b *= .65+1.5*fleck; rough = .22; metal = .55;
    vec3 q = uL-vW; em = vec3(1.,.56,.22)*uLC*(.026+.034*uLvl)*(1.-uW)*(.45+.55*sin(r*5.4+1.))*exp(-r*.09)*(.7+.8*fleck);
  }
  else if(m<3.5){ // the horn: a painted morning glory
    float t = vX.y, a = fract(vX.x), pet = 9., pa = abs(fract(a*pet)-.5)*2.; // 0 on a petal's middle, 1 at a seam
    rough = .10; metal = 0.; clear = 1.;
    if(back){ vec3 thr = vec3(.86,.62,.26), mid = vec3(.62,.13,.085), rim = vec3(.115,.012,.022);
      b = mix(thr,mid,smoothstep(.45,.74,t)); b = mix(b,rim,smoothstep(.72,.97,t+.05*pa));
      float rib = smoothstep(.16,.0,pa)*smoothstep(1.,.70,t)*smoothstep(.45,.6,t); b = mix(b,vec3(.93,.74,.47),rib*.75);
      b *= .84+.32*vnoise(vec2(a*260.,t*9.));
      em = vec3(1.,.62,.26)*smoothstep(.80,.42,t)*(.03+.25*uLvl)*uLamp;
    } else { b = vec3(.010,.040,.038); float lw = max(fwidth(pa),.02), st = smoothstep(.03+lw,.03-lw*.5,abs(pa-.90))*min(1.,.05/lw); b = mix(b,vec3(.72,.48,.18),st*.9); metal = st*.8; }
    float gold = smoothstep(.006,.003,abs(t-.982)); b = mix(b,vec3(.85,.58,.25),gold); metal = max(metal,gold);
  }
  else if(m<4.5){ b = vec3(.013,.008,.006); metal = 0.; clear = 1.; rough = .09;
    vec2 e = abs(vO.xz-vec2(0.,-22.)); float top = step(.9,vN.y), q1 = max(e.x-142.,e.y-144.), lw = max(fwidth(q1),.2); float ln = (smoothstep(.45+lw,.45-lw*.5,abs(q1))+smoothstep(.2+lw,.2-lw*.5,abs(q1+3.))*.6)*top*min(1.,.8/lw);
    b = mix(b,vec3(.80,.53,.22),min(ln,1.)); metal = min(ln,1.); }
  else if(m<5.5){ b = vec3(.030,.052,.040); metal = 0.; rough = .9; }
  else if(m<6.5){ // paper label
    float a0 = atan(-vO.z,vO.x), r = length(vO.xz)/36.; vec4 s = vec4(0.);
    for(int i=0;i<12;i++){ float a = a0+uDisc+(float(i)/11.-.5)*uLabelBlur; s += texture(uLabel, .5+.5*r*vec2(cos(a),sin(a))); }
    s /= 12.; b = s.rgb; metal = 0.; rough = .55;
    if(vN.y<.5) b = vec3(.30,.05,.04);
  }
  else { b = vec3(.020,.012,.008)*(.7+.6*vnoise(vec2(vO.x*.02,vO.z*.35))); metal = 0.; rough = .5; }
  vec3 R = reflect(-V,N); float nv = clamp(dot(N,V),0.,1.), fr = pow(1.-nv,5.);
  vec3 F0 = mix(vec3(.04+.02*clear),b,metal), F = F0+(max(vec3(1.-rough),F0)-F0)*fr;
  float sh = lampShadow(vW+N*.8);
  float nl = max(dot(N,uLampDir),0.); vec3 Hl = normalize(V+uLampDir);
  vec3 amb = mix(vec3(.018,.014,.012),vec3(.050,.040,.032),N.y*.5+.5)+vec3(.020,.034,.046)*max(-N.x,0.);
  vec3 c = b*(1.-metal)*(amb+vec3(1.,.77,.50)*nl*sh*1.05)*uLamp;
  float a2 = pow(rough,4.)+1e-4, nh = max(dot(N,Hl),0.), k = nh*nh*(a2-1.)+1.;
  c += F*(room(R,rough)*(m>4.5&&m<6.5?.3:1.)*mix(.55,1.,sh))*mix(.030,1.,uLamp);
  // the stylus lights its own machinery from below
  vec3 q = uL-vW; float d = length(q); vec3 l = q/d; float nn = max(dot(N,l),0.);
  vec3 LL = uLC*(1.-uW)*(.085/(1.+d*d*.0035)+.35/(d*d+1.5)*smoothstep(9.,5.,d)); Hl = normalize(V+l); nh = max(dot(N,Hl),0.);
  float a3 = pow(max(rough,.30),4.), k3 = nh*nh*(a3-1.)+1.;
  c += LL*nn*(b*(1.-metal)*.35+F*a3/(PI*k3*k3)*.6+b*metal*.055);
  c += b*pow(1.-nv,3.)*LL*.55;
  if(m>.5&&m<1.5){ float az = R.x; c = c*.45+b*uLC*(1.-uW)*(pow(max(1.-abs(az+.25)*3.2,0.),2.)*.22+pow(max(1.-abs(az-.62)*7.,0.),2.)*.10)*exp(-d*.14);
    c += b*vec3(.75,.36,.12)*(1.-uW)*smoothstep(.55,.95,abs(az))*.34*exp(-max(d-.6,0.)*.55); }
  c += em;
  if(m>6.5&&vO.y<-60.) c = mix(c,mix(vec3(.0050,.0042,.0040),vec3(.012,.0095,.0075),.4)*(.55+.45*uLamp),smoothstep(260.,900.,length(vO.xz)));
  if(uMirror<0. && uW<.5) c = c*.96;
  o = vec4(c,1.);
}`;

export const gemVS = HEAD + `
layout(location=0) in vec3 aP; uniform mat4 uModel; out vec3 vW;
void main(){ vec4 w = uModel*vec4(aP,1.); vW = w.xyz; gl_Position = uVP*vec4(w.x,w.y*uMirror,w.z,1.); }`;
export const gemFS = HEAD + `
in vec3 vW; out vec4 o; uniform mat4 uModel; uniform vec4 uPl[25];
vec3 envB(vec3 d){
  d = mat3(uModel)*d; vec3 c = mix(vec3(.03,.02,.02),vec3(.26,.22,.17),smoothstep(-.2,.9,d.y));
  float a = atan(d.z,d.x); c += vec3(1.5)*pow(.5+.5*sin(a*5.+uGZ*.7),14.)*smoothstep(.9,.1,abs(d.y-.1));
  c += vec3(2.4,2.1,1.7)*smoothstep(.93,.97,sin(a*3.+d.y*9.+uGZ*.4));
  return c;
}
vec3 fire(float x){ return .5+.5*cos(TAU*(x+vec3(0.,.33,.67))); }
void main(){
  if(uMirror<0. && vW.y<0.) discard;
  mat3 B = transpose(mat3(uModel)); vec3 org = uModel[3].xyz;
  vec3 eye = uCam*vec3(1,uMirror,1), ro = B*(eye-org), rd = normalize(B*(vW-eye));
  float t0 = -1e9, t1 = 1e9; vec3 n = vec3(0,1,0);
  for(int i=0;i<25;i++){ float dn = dot(uPl[i].xyz,rd), q = uPl[i].w-dot(uPl[i].xyz,ro);
    if(abs(dn)<1e-6){ if(q<0.) discard; continue; } float t = q/dn;
    if(dn<0.){ if(t>t0){ t0 = t; n = uPl[i].xyz; } } else t1 = min(t1,t); }
  if(t0>t1) discard;
  vec3 p = ro+rd*t0; float F = .17+.83*pow(1.-max(dot(-rd,n),0.),5.);
  vec3 col = envB(reflect(rd,n))*F*1.4, thr = vec3(1.-F), glow = uLC*.19;
  rd = refract(rd,n,1./2.42);
  for(int b=0;b<5;b++){
    float t = 1e9; vec3 nn = vec3(0,1,0);
    for(int i=0;i<25;i++){ float dn = dot(uPl[i].xyz,rd); if(dn>1e-4){ float q = (uPl[i].w-dot(uPl[i].xyz,p))/dn; if(q<t){ t = q; nn = uPl[i].xyz; } } }
    t = max(t,0.);
    vec3 c0 = vec3(0.,.20,0.)-p; float s = clamp(dot(c0,rd),0.,t), dd = length(c0-rd*s);
    col += thr*glow*(.9*exp(-dd*dd*90.)+.16*exp(-dd*dd*12.)+.05)*(1.+fire(dot(rd,vec3(1.7,.9,1.1))+uGZ*.05)*1.8);
    p += rd*t;
    float ci = dot(rd,nn), k = 0.;
    for(int c=0;c<3;c++){ float ior = 2.38+.055*float(c); vec3 ex = refract(rd,-nn,ior);
      if(dot(ex,ex)>.1){ float fr = .17+.83*pow(1.-max(dot(ex,nn),0.),5.); col[c] += thr[c]*(1.-fr)*envB(ex)[c]*1.6; thr[c] *= fr; } else thr[c] *= .97; }
    rd = reflect(rd,-nn);
  }
  o = vec4(min(col,vec3(26.)),1.);
}`;

// Stars, from down there. Dust, from up here.
export const moteVS = HEAD + `
uniform mat4 uRoom; uniform float uPx; uniform vec3 uLampPos, uLampDir; out vec3 vC; out float vB;
void main(){
  float i = float(gl_VertexID), a = h11(i*1.31+.5), b = h11(i*2.17+3.1), c = h11(i*.73+9.7), e = h11(i*3.33+1.9);
  float r = 22.+520.*pow(c,.85), ph = a*TAU+uTime*.0016*(e-.5), y = mix(-.04,1.,b);
  vec3 P = vec3(cos(ph)*sqrt(max(1.-y*y,0.)),y,sin(ph)*sqrt(max(1.-y*y,0.)))*r;
  P += vec3(sin(uTime*.11+i),sin(uTime*.083+i*1.7),cos(uTime*.097+i*2.3))*3.*uW; P.y += 4.;
  vec3 W = (uRoom*vec4(P,1.)).xyz; vec4 q = uVP*vec4(W.x,W.y*uMirror,W.z,1.); gl_Position = q;
  float dist = q.w, tw = .72+.28*sin(uTime*(.6+e*2.2)+i);
  float big = pow(e,7.);
  float px = mix(1.25+2.3*big, clamp((.32+.6*big)*uPx/max(dist,1.),1.2,34.), smoothstep(.12,.55,uW))*max(uRes.y/900.,.8);
  gl_PointSize = max(px,1.2); vB = smoothstep(5.,14.,px);
  vec3 ax = W-uLampPos; float al = dot(ax,-uLampDir), of = length(ax+uLampDir*al), beam = smoothstep(.36,.10,of/max(al,1.));
  float star = (.10+1.5*big)*tw*smoothstep(-.02,.25,y)*(1.-smoothstep(.15,.5,uW));
  float mote = (.05+.80*beam)*(.35+big)*uW*uLamp/(1.+px*px*.05)*tw*1.1;
  vC = mix(vec3(1.,.90,.74),vec3(.78,.88,1.),step(.6,a))*star+vec3(1.,.80,.54)*mote;
}`;
export const moteFS = `#version 300 es
precision highp float; in vec3 vC; in float vB; out vec4 o;
void main(){ float r = length(gl_PointCoord-.5)*2.; float s = mix(smoothstep(1.,.0,r), smoothstep(1.,.88,r)*(.55+.45*r), vB); o = vec4(vC*s,0.); }`;

// What comes out of the horn.
export const breathVS = HEAD + `
uniform mat4 uRoom; uniform float uPx, uBreath; uniform vec3 uHornP, uHornD; out vec3 vC; out float vB;
void main(){
  float i = float(gl_VertexID), a = h11(i*1.71+.3), b = h11(i*2.57+1.1), c = h11(i*.91+4.7), life = 9.+8.*b, t = fract(uTime/life+a)*life, n = t/life;
  vec3 u = normalize(cross(uHornD,vec3(0,1,0))), v = cross(u,uHornD); float ang = c*TAU+t*.13;
  float out1 = 14.+t*(11.+9.*b)*(1.-.25*n), spread = (3.+pow(out1*.045,1.5)*13.)*sqrt(h11(i*4.1));
  vec3 P = uHornP+uHornD*(out1-46.)+(u*cos(ang)+v*sin(ang))*spread; P.y += t*t*.10; P += vec3(sin(t*.7+i),cos(t*.6+i*2.),sin(t*.5+i*3.))*(1.+4.*n);
  vec3 W = (uRoom*vec4(P,1.)).xyz; vec4 q = uVP*vec4(W.x,W.y*uMirror,W.z,1.); gl_Position = q;
  float px = clamp((.26+.55*pow(b,4.))*uPx/max(q.w,1.),1.2,20.); gl_PointSize = px; vB = 0.;
  vC = mix(vec3(1.,.72,.38),.5+.5*cos(TAU*(a+vec3(.0,.33,.66))),.35)*smoothstep(0.,.12,n)*smoothstep(1.,.45,n)*uBreath*(.25+.75*sin(uTime*(2.+5.*b)+i))*.85;
}`;

export const skyVS = `#version 300 es
layout(location=0) in vec2 aP; out vec2 vU; void main(){ vU = aP*.5+.5; gl_Position = vec4(aP,.99999,1.); }`;
export const skyFS = HEAD + `
in vec2 vU; out vec4 o; uniform mat4 uIVP; uniform vec3 uLampDir;
void main(){
  vec4 p = uIVP*vec4(vU*2.-1.,1.,1.); vec3 d = normalize(p.xyz/p.w-uCam); d.y *= uMirror;
  vec3 near = mix(vec3(.0085,.0125,.0125),vec3(.0032,.0036,.0050),smoothstep(-.02,.55,d.y));
  near += uTint*.010*exp(-abs(d.y)*9.);
  vec3 far = mix(vec3(.0050,.0042,.0040),vec3(.022,.0165,.0125),smoothstep(-.5,.7,d.y+.25*dot(d,uLampDir)));
  far *= .55+.45*uLamp;
  o = vec4(mix(near,far,smoothstep(.25,.8,uW)),1.);
}`;
export const starFS = HEAD + ` // glare round the stylus
in vec2 vQ; out vec4 o; uniform float uGlare;
void main(){ float r = length(vQ); if(r>1.) discard; float a = atan(vQ.y,vQ.x);
  float s = pow(max(1.-r,0.),3.)/(r*20.+1.4)*(.75+.25*sin(a*6.+uTime*.3)*sin(a*10.-uTime*.21));
  o = vec4(uLC*uGlare*s*mix(vec3(1.),vec3(.9,.95,1.1),r),0.); }`;
export const starVS = HEAD + `
uniform float uSize; out vec2 vQ;
void main(){ vQ = vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 P = uL+normalize(uCam*vec3(1,uMirror,1)-uL)*min(.45,length(uCam-uL)*.3); vec4 c = uVP*vec4(P.x,P.y*uMirror,P.z,1.);
  c.xy += vQ*uSize*vec2(uRes.y/uRes.x,1.)*c.w; gl_Position = c; }`;

// Mist. Equiangular sampling puts the steps where the light is, and the shadow map cuts the forks out of it.
export const fogFS = HEAD + LIGHT + `
in vec2 vU; out vec4 o; uniform sampler2D uDepth; uniform mat4 uIVP; uniform float uSeed;
uniform sampler2DShadow uLampSh; uniform mat4 uLampVP; uniform vec3 uLampPos, uLampDir;
void main(){
  float z = texture(uDepth,vU).r; vec4 p = uIVP*vec4(vU*2.-1.,z*2.-1.,1.); vec3 W = p.xyz/p.w, rd = W-uCam; float tm = length(rd); rd /= tm;
  float n = fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uSeed);
  vec3 c = vec3(0.); float ext = 0.;
  if(uFogD>.0005){
    float tmax = min(tm,45.); vec3 q = uL-uCam; float D = dot(q,rd), h = sqrt(max(dot(q,q)-D*D,0.)+.010), A = atan(-D/h), B = atan((tmax-D)/h);
    const int S = 20; float ph = .45+.55*hg(dot(rd,normalize(q)),.55); vec3 sum = vec3(0.);
    for(int i=0;i<S;i++){
      float th = mix(A,B,(float(i)+n)/float(S)), t = h*tan(th)+D; vec3 P = uCam+rd*t; vec3 v = P-uL; float d = length(v);
      float dens = .035+1.2*exp(-max(P.y,0.)*5.2); vec2 g = vec2(P.x,P.z-uGZ);
      dens *= .10+.90*smoothstep(.10,1.3,d);  // the air is clear right around the stone
      dens *= .72+.42*sin(g.x*4.+g.y*1.7+uTime*.13)*sin(g.y*2.3-uTime*.10+P.y*6.);
      float s = ridgeVis(P); if(s>.01&&d<29.) s *= texture(uShadow,vec3(shUV(v,d),sqrt(d/30.)-.002));
      sum += dens*s*exp(-(t+d)*uFogD*.50);
    }
    c = sum/float(S)*(B-A)/h*uLC*uFogC*uFogD*ph;
    ext = 1.-exp(-min(tm,60.)*uFogD*.32);
    c += uTint*ext*.0035;
  }
  if(uW>.25){
    const int S = 14; float a = max(length(uCam)*.35,0.), b = min(tm,length(uCam)*1.75), s = 0.;
    for(int i=0;i<S;i++){ vec3 P = uCam+rd*mix(a,b,(float(i)+n)/float(S)); vec3 ax = P-uLampPos; float al = dot(ax,-uLampDir), of = length(ax+uLampDir*al);
      float beam = smoothstep(.36,.05,of/max(al,1.)); if(beam<=0.) continue; vec4 lq = uLampVP*vec4(P,1.); vec3 lc = lq.xyz/lq.w*.5+.5;
      s += beam*texture(uLampSh,vec3(lc.xy,min(lc.z,.9999)-.002)); }
    c += vec3(1.,.74,.45)*s/float(S)*.024*uLamp*smoothstep(.25,.7,uW);
  }
  o = vec4(c,ext);
}`;

export const downFS = `#version 300 es
precision highp float; in vec2 vU; out vec4 o; uniform sampler2D uTex; uniform vec2 uPix; uniform float uFirst;
vec3 s(vec2 d){ vec3 c = texture(uTex,vU+d*uPix).rgb; if(uFirst>.5){ float l = max(c.r,max(c.g,c.b)); c *= smoothstep(.35,1.6,l); c = min(c,vec3(14.)); c /= 1.+max(c.r,max(c.g,c.b))*.04; } return c; }
void main(){ vec3 c = s(vec2(0))*.25; c += (s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125; c += (s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)))*.0625; o = vec4(c,1.); }`;
export const upFS = `#version 300 es
precision highp float; in vec2 vU; out vec4 o; uniform sampler2D uTex, uAdd; uniform vec2 uPix; uniform float uMix;
void main(){ vec3 c = texture(uTex,vU).rgb*.25; for(int i=0;i<4;i++){ vec2 d = vec2(i&1,i>>1)*2.-1.; c += texture(uTex,vU+d*uPix).rgb*.1875; }
  o = vec4(texture(uAdd,vU).rgb+c*uMix,1.); }`;

export const finalFS = `#version 300 es
precision highp float; in vec2 vU; out vec4 o;
uniform sampler2D uTex, uBloom, uFog; uniform vec2 uRes, uFogPix; uniform float uTime, uExpo, uFade, uBloomK, uFlash;
vec4 fog(vec2 u){ vec4 c = vec4(0.); for(int i=0;i<16;i++){ vec2 d = vec2(i&3,i>>2)-1.5; c += texture(uFog,u+d*uFogPix); } return c*.0625; }
vec3 tone(vec3 x){ // filmic, but keeps saturated lights from going straight to white
  float l = max(max(x.r,x.g),max(x.b,1e-5)); vec3 r = x/l; float t = 1.-exp(-l*1.35), d = smoothstep(.8,9.,l); r = mix(r,vec3(1.),d*.80); return r*t; }
void main(){
  vec2 q = vU-.5; float v = dot(q,q); vec2 ca = q*v*.0026;
  vec3 c = vec3(texture(uTex,vU+ca).r,texture(uTex,vU).g,texture(uTex,vU-ca).b); vec4 f = fog(vU);
  c = c*(1.-f.a)+f.rgb;
  vec3 b = texture(uBloom,vU).rgb; c += b*uBloomK*vec3(1.,.94,.90);
  c *= uExpo*(1.+uFlash); c *= 1.-v*1.05;
  float lu = dot(c,vec3(.25,.6,.15)); c = max(mix(vec3(lu),c,1.16),0.); c *= smoothstep(-.012,.075,lu)*.86+.14;
  c = tone(c);
  c = pow(max(c,0.),vec3(1./2.2));
  float g = fract(52.9829189*fract(dot(gl_FragCoord.xy+fract(uTime*7.3)*517.,vec2(.06711056,.00583715))))-.5;
  c += g*(.018+.020*(1.-c.g)); o = vec4(c*uFade,1.);
}`;
