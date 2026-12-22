// All GLSL. LAYOUT and POSE are shared by every pass that needs to know where a man is and what he is doing.
const GLSL = (() => {
  'use strict';
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
#define PI 3.14159265
`;

  const HASH = `
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec4 h24(vec2 p){ vec4 q=fract(vec4(p.xyxy)*vec4(.1031,.1030,.0973,.1099)); q+=dot(q,q.wzxy+33.33); return fract((q.xxyz+q.yzzw)*q.zywx); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
`;

  // Two armies share one lattice of NC x NR places. A man's place is (column, row); parity says which army.
  // uMix 0: armies stand apart either side of no man's land. uMix 1: they have marched through each other
  // like two combs and every second place belongs to the other side.
  const LAYOUT = `
uniform float uMix, uMixV;
const vec2 N = vec2(400., 280.);
const float DEPTH = 489.4;
float rowD(float r){ return 1.3*r + .0016*r*r; }
float spc(float d){ return mix(.98, 1.52, d/DEPTH); }
float armyOf(vec2 c){ return mod(c.x+c.y, 2.); }
vec3 manPos(vec2 c, vec4 h, out float vx){
  float a = armyOf(c), j = floor(c.x*.5);
  float d = rowD(c.y + .5*mod(c.x,2.));
  float s = spc(d);
  float xF = (c.x - 199.5)*s;
  float xI = a<.5 ? -16. - (199.-j+.5)*s*1.04 : 16. + (j+.5)*s*1.04;
  vx = (xF-xI)*uMixV;
  vec2 jit = (h.xy-.5)*vec2(.26,.3)*s;
  return vec3(mix(xI,xF,uMix)+jit.x, 0., -d+jit.y);
}
`;

  // What each man is doing. Everything is a function of the beat, his place, and one texel of simulated state.
  const POSE = `
uniform sampler2D uState, uAux;
uniform float uBeat, uClock, uDance, uNight, uLamp, uSpan, uPairs;
uniform vec2 uFront;            // whisper front: men reached in the red army, in the blue army
uniform vec3 uFocus;            // x, z, radius of the patch where men pair off instead of making the picture
// Round the pair being watched the crowd draws back into a ring; area is kept, so nobody is squashed.
const float RING = 4.6;
vec2 makeWay(vec2 p, vec3 f, float k){ vec2 e=p-f.xy; float r=length(e); float w=smoothstep(.80,1.02,r)*k; return p+e/max(r,.001)*(sqrt(r*r+RING*RING*w)-r); }
struct Man { vec3 p; float a, yaw, hop, crouch, walk, lampLit, tone; vec4 h;
  vec3 torso, head; vec3 aL, aR; vec2 lL, lR; float swayX, mouth, blink, tash; };
float bump(float x,float a,float b,float w){ return smoothstep(a-w,a+w,x)*(1.-smoothstep(b-w,b+w,x)); }
Man man(vec2 c){
  Man m; m.h = h24(c+.5); m.a = armyOf(c);
  float vx; m.p = manPos(c, m.h, vx); float fromPair = distance(m.p.xz, uFocus.xy); m.p.xz = makeWay(m.p.xz, uFocus, uPairs);
  vec4 st = texelFetch(uState, ivec2(c), 0), ax = texelFetch(uAux, ivec2(c), 0);
  m.yaw = st.x*PI; m.crouch = ax.x; m.lampLit = ax.y*smoothstep(m.h.y*.8, m.h.y*.8+.2, uLamp); m.tone = ax.z;
  if(fromPair<.9) m.lampLit *= 1.-uPairs; // they need both hands
  float wave = clamp(abs(st.z),0.,1.6);
  float d = -m.p.z;
  float sgn = m.a<.5 ? 1. : -1.;
  // the band is a long way off: sound needs over a second to cross the field, and so does the dance
  float b = uBeat - d*.0033 + (m.h.z-.5)*.07;
  float s = sin(PI*b), c1 = cos(PI*b), dbl = sin(2.*PI*b);
  float bounce = abs(sin(PI*b)); bounce = 1.-(1.-bounce)*(1.-bounce);
  float dn = uDance;
  m.walk = smoothstep(.4,3.,abs(vx));
  dn *= 1.-m.walk;
  float t = uClock + m.h.x*40.;
  // idle fidgets
  m.torso = vec3(.02*sin(t*.9), .03*sin(t*.63), .05*sin(t*.37));
  m.head = vec3(.05*sin(t*.7+2.), .06*sin(t*.41), .35*sin(t*.31+m.h.y*6.)*smoothstep(.2,.8,sin(t*.17)));
  m.aL = vec3(.05+.05*sin(t*.8), .12, .25); m.aR = vec3(.05+.05*sin(t*.7+1.), .12, .25);
  m.lL = vec2(0.); m.lR = vec2(0.);
  m.swayX = .02*sin(t*.5); m.mouth = 0.; m.hop = 0.;
  m.blink = 1.-.9*smoothstep(.985,1.,sin(t*1.3+m.h.w*6.)*.5+.5);
  m.tash = m.h.w<.3 ? 0. : .7+m.h.x*.8;
  // passing it on
  float j = floor(c.x*.5), K = m.a<.5 ? uFront.x : uFront.y;
  float w = (K - j - (c.y>0. ? c.y*.12+m.h.w*2.5 : 0.))/uSpan;
  float listen = bump(w,-.85,.12,.22), tell = bump(w,.3,1.25,.2), after = smoothstep(1.4,2.2,w)*(1.-smoothstep(5.,9.,w));
  float back = m.a<.5 ? 0. : 1.;                 // the blue army passes it backwards, so the teller turns round
  m.yaw += back*tell*PI*.92;
  m.torso.x += .42*tell - .16*listen;            // lean in, lean back
  m.head.z += listen*(back>.5?0.:-1.15) - after*.5*sin(t*3.);
  m.head.y += .28*listen; m.head.x += .1*tell;
  m.aR = mix(m.aR, vec3(2.05,.38,1.75), max(tell, .0));
  m.aL = mix(m.aL, vec3(1.9,.75,2.05), listen);
  m.mouth = tell*(.45+.55*sin(t*23.)*sin(t*9.7)) + after*(.3+.3*sin(t*13.))*step(.45,m.h.y);
  float chat = step(.72,m.h.w)*smoothstep(.0,.4,sin(t*.23+m.h.z*9.));
  m.mouth = max(m.mouth, chat*max(0.,sin(t*11.)*sin(t*4.3))*(1.-dn));
  // men on the march: all in step
  float st1 = sin(PI*uBeat*1.), wk = m.walk;
  m.lL += vec2(.75*st1, .5*max(0.,c1))*wk; m.lR += vec2(-.75*st1, .5*max(0.,-c1))*wk;
  m.aL = mix(m.aL, vec3(-.8*st1,.1,.5), wk); m.aR = mix(m.aR, vec3(.8*st1,.1,.5), wk);
  m.torso.x += .16*wk; m.hop += .05*abs(c1)*wk;
  // the dance: four steps, men change step every four bars, not all at once
  float seg = floor(b/16. + m.h.y); float mv = floor(4.*h11(seg*7.13 + floor(m.h.x*61.)));
  float ring = uPairs*(1.-smoothstep(uFocus.z*.7,uFocus.z,distance(m.p.xz,uFocus.xy)));
  vec3 dL,dR,dT,dH; vec2 gL,gR; float sw=.10*s, hp=.07*bounce;
  dT=vec3(.05+.05*dbl, .17*s, .25*c1); dH=vec3(.12*dbl,-.16*s,.3*c1);
  if(mv<.5){ dL=vec3(2.75+.25*s,.35+.3*s,.35); dR=vec3(2.75-.25*s,.35-.3*s,.35); gL=vec2(.12*s,.3*max(s,0.)); gR=vec2(-.12*s,.3*max(-s,0.)); }
  else if(mv<1.5){ dL=vec3(-1.05*s,.3,.7); dR=vec3(1.05*s,.3,.7); gL=vec2(1.0*max(s,0.)-.4*max(-s,0.),.7*max(-s,0.)); gR=vec2(1.0*max(-s,0.)-.4*max(s,0.),.7*max(s,0.)); hp=.10*bounce; }
  else if(mv<2.5){ dL=vec3(.35,.85,1.9); dR=vec3(2.7+.2*dbl,.15,.5+.4*max(dbl,0.)); gL=vec2(.25*s,.2); gR=vec2(-.25*s,.2); sw=.15*s; }
  else { float f=.5+.5*dbl; dL=vec3(.7,.5+.75*f,2.); dR=vec3(.7,.5+.75*f,2.); gL=vec2(.15*c1,.45*max(c1,0.)); gR=vec2(-.15*c1,.45*max(-c1,0.)); dH.x=.35*dbl; }
  // red and blue, hand in hand
  float ph = mod(c.x,2.)<.5 ? 1. : -1.;
  dL=mix(dL,vec3(1.35+.35*s*ph,.12,.35),ring); dR=mix(dR,vec3(1.35-.35*s*ph,.12,.35),ring);
  dT=mix(dT,vec3(.02,.22*s*ph,.2*c1),ring); gL=mix(gL,vec2(.5*max(s*ph,0.),.4*max(s*ph,0.)),ring); gR=mix(gR,vec2(.5*max(-s*ph,0.),.4*max(-s*ph,0.)),ring);
  // the front of the ring claps
  float cl = uPairs*smoothstep(.85,1.,fromPair)*(1.-smoothstep(3.5,4.2,fromPair)); float hit = .5+.5*cos(2.*PI*b+PI);
  dL=mix(dL,vec3(1.25,-.34+.42*hit,.95),cl); dR=mix(dR,vec3(1.25,-.34+.42*hit,.95),cl);
  m.torso=mix(m.torso,dT,dn); m.head=mix(m.head,dH,dn); m.aL=mix(m.aL,dL,dn); m.aR=mix(m.aR,dR,dn);
  m.lL=mix(m.lL,gL,dn); m.lR=mix(m.lR,gR,dn); m.swayX=mix(m.swayX,sw,dn); m.hop+=hp*dn;
  m.mouth=max(m.mouth,dn*step(.4,m.h.w)*(.35+.35*c1));
  m.p.z += .28*c1*dn*ring*0.; m.p.x += .16*s*dn*ring;
  // at night the right arm holds the lantern up
  m.aR = mix(m.aR, vec3(2.2+.2*s*dn,.25+.15*s*dn,.75), uLamp*.95*(fromPair<.9?1.-uPairs:1.));
  // a wave has reached him: arms up, feet off the ground
  m.hop += wave*.75; m.aL=mix(m.aL,vec3(2.9,.3,.1),min(1.,wave*1.3)); m.aR=mix(m.aR,vec3(2.9,.3,.1),min(1.,wave*1.3)); m.mouth=max(m.mouth,min(1.,wave));
  float cr=m.crouch*(1.-m.walk);
  m.hop -= .52*cr; m.lL+=vec2(1.3,1.9)*cr; m.lR+=vec2(1.3,1.9)*cr; m.torso.x+=.35*cr;
  return m;
}
`;

  // Sun, sky and air.
  const AIR = `
uniform vec3 uZen, uHor, uHorSun, uSunCol, uAmb, uSun, uEye; uniform float uFog, uNightK;
vec3 airCol(vec3 rd){
  float y=max(rd.y,0.); float az=dot(normalize(rd.xz+1e-5),normalize(uSun.xz+1e-5))*.499+.5;
  vec3 h=mix(uHor,uHorSun,pow(az,3.5));
  return mix(uZen,h,exp(-y*(4.5+3.*az)));
}
vec3 fogged(vec3 col, vec3 p){
  vec3 v=p-uEye; float L=length(v); vec3 rd=v/L;
  float hm=max(uEye.y,0.), k=.011; float dy=v.y; // height fog, dense near the snow
  float od=uFog*L*(abs(dy)>.5 ? (exp(-k*max(p.y,0.))-exp(-k*hm))/(k*(hm-max(p.y,0.))) : exp(-k*hm));
  float f=1.-exp(-od);
  vec3 fc=airCol(vec3(rd.x,max(rd.y,.02),rd.z)); fc+=uSunCol*.10*pow(max(dot(rd,uSun),0.),10.);
  return mix(col,fc,f);
}
`;

  const SHADOW = `
uniform sampler2DShadow uSh; uniform mat4 uShVP; uniform vec2 uShPx;
float shade(vec3 p, float bias){
  vec4 q=uShVP*vec4(p,1.); vec3 s=q.xyz*.5+.5; s.z-=bias;
  vec2 e=abs(s.xy-.5); float edge=smoothstep(.5,.46,max(e.x,e.y)); if(edge<=0.) return 1.;
  float v=texture(uSh,s+vec3(-.6*uShPx.x,-.4*uShPx.y,0))+texture(uSh,s+vec3(.6*uShPx.x,-.5*uShPx.y,0))
         +texture(uSh,s+vec3(-.4*uShPx.x,.6*uShPx.y,0))+texture(uSh,s+vec3(.5*uShPx.x,.5*uShPx.y,0));
  return mix(1.,v*.25,edge);
}
`;

  // Lantern light lying on the snow: the lattice itself is the light map.
  const GLOW = `
uniform sampler2D uGlow;
vec2 latticeUV(vec3 p){ float d=-p.z; float r=(-1.3+sqrt(max(1.69+.0064*d,0.)))/.0032; return vec2((p.x/spc(d)+199.5+.5)/N.x,(r+.5)/N.y); }
vec3 glowAt(vec3 p){ vec2 uv=latticeUV(p); vec2 e=smoothstep(vec2(.53,.56),vec2(.495,.495),abs(uv-.5)); return texture(uGlow,clamp(uv,0.,1.)).rgb*e.x*e.y; }
`;

  const FULL_VS = HEAD + `out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,1.,1.); }`;

  // ---------------------------------------------------------------- simulation
  // x: heading/pi, y: turn rate, z: hop wave, w: hop wave rate
  const STATE_FS = HEAD + HASH + LAYOUT + `
in vec2 vUv; layout(location=0) out vec4 oS; layout(location=1) out vec4 oA;
uniform sampler2D uState, uAux, uPic; uniform mat4 uRef; uniform float uDt, uDisp, uNight, uPairs, uClock, uBeat; uniform vec3 uFocus; uniform vec4 uPoke[6];
void main(){
  ivec2 ic=ivec2(gl_FragCoord.xy); vec2 c=vec2(ic); vec4 h=h24(c+.5); float a=armyOf(c), vx; vec3 p=manPos(c,h,vx);
  vec4 s=texelFetch(uState,ic,0), x=texelFetch(uAux,ic,0);
  // where he stands in the photographer's viewfinder, and so which ink he has to be
  vec4 q=uRef*vec4(p+vec3(0,1.1,0),1.); vec2 pc=q.xy/q.w; vec2 ink=texture(uPic,pc/vec2(2.5,1.1)*.5+.5).rg;
  float own=a<.5?ink.r:ink.g, oth=a<.5?ink.g:ink.r;
  float apart=1.-smoothstep(.8,1.,uMix); float mono=max(ink.r,ink.g); own=mix(own,mono,apart); oth=mix(oth,mono,apart);
  float tone=1.-mix(own,oth,uNight);
  float crouch=smoothstep(.25,.8,oth-own)*uDisp*(1.-uNight)*(1.-apart)*(1.-uPairs*(1.-smoothstep(uFocus.z*.7,uFocus.z,distance(p.xz,uFocus.xy))));
  float side=a<.5?1.:-1.;
  float idle=side*(mix(.36,.80,smoothstep(14.,90.,-p.z))+.05*(h.z-.5)+.02*sin(uClock*.6+h.x*30.));
  float walk=smoothstep(.4,3.,abs(vx)); idle=mix(idle,side*mix(.5,.7,smoothstep(14.,90.,-p.z)),walk);
  float want=side*(1.-tone);
  float wv=clamp(abs(s.z)*2.4-.15,0.,1.); want=mix(want,side*tone,wv);
  want=mix(idle,want,uDisp*(1.-walk));
  float ring=uPairs*(1.-smoothstep(uFocus.z*.7,uFocus.z,distance(p.xz,uFocus.xy)));
  float turn=mod(c.x,2.)<.5?.5:-.5; float fp=distance(p.xz,uFocus.xy); if(fp<.9) turn+=.16*sin(PI*uBeat*.5);
  if(fp>.85&&fp<4.2){ vec2 e=uFocus.xy-p.xz; float to=atan(e.x,e.y)/PI; turn=s.x+(fract((to-s.x)*.5+.5)-.5)*2.; } want=mix(want,turn,ring);
  float k=mix(90.,260.,h.w); float acc=k*(want-s.x)-1.35*sqrt(k)*s.y;
  s.y+=acc*uDt; s.x+=s.y*uDt;
  // hop wave on the lattice; before the armies mix, a man's neighbour is two columns away
  int nx=uMix<.5?2:1; ivec2 L=ivec2(N)-1;
  float hc=s.z;
  float lap=texelFetch(uState,clamp(ic+ivec2(nx,0),ivec2(0),L),0).z+texelFetch(uState,clamp(ic-ivec2(nx,0),ivec2(0),L),0).z
           +texelFetch(uState,clamp(ic+ivec2(0,1),ivec2(0),L),0).z+texelFetch(uState,clamp(ic-ivec2(0,1),ivec2(0),L),0).z-4.*hc;
  s.w+=(1500.*lap-2.*hc-.6*s.w)*uDt;
  for(int i=0;i<6;i++){ if(uPoke[i].w==0.) continue; vec2 e=p.xz-uPoke[i].xy; s.w+=uPoke[i].w*exp(-dot(e,e)/(uPoke[i].z*uPoke[i].z))*uDt; }
  s.z+=s.w*uDt; s.z=clamp(s.z,-1.6,1.6); s.w=clamp(s.w,-40.,40.);
  oS=s;
  float lit=mix(1.,smoothstep(.32,.86,1.-abs(s.x)),uDisp*(1.-ring)); lit=max(lit,wv);
  oA=vec4(mix(x.x,crouch,min(1.,uDt*9.)), lit, tone, ring);
}`;

  // Lantern colours in lattice space; blurred afterwards and used as the light map.
  const GLOWSRC_FS = HEAD + HASH + LAYOUT + `
in vec2 vUv; out vec4 o; uniform sampler2D uAux; uniform vec3 uLampR,uLampB; uniform float uLamp;
void main(){ vec3 s=vec3(0); ivec2 b=ivec2(gl_FragCoord.xy)*2; for(int y=0;y<2;y++)for(int x=0;x<2;x++){ ivec2 i=b+ivec2(x,y); s+=(armyOf(vec2(i))<.5?uLampR:uLampB)*texelFetch(uAux,i,0).y; } o=vec4(s*.25*uLamp,1.); }`;
  const BLUR_FS = HEAD + `in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uD;
void main(){ vec4 s=texture(uT,vUv)*.227; s+=(texture(uT,vUv+uD*1.385)+texture(uT,vUv-uD*1.385))*.316; s+=(texture(uT,vUv+uD*3.231)+texture(uT,vUv-uD*3.231))*.07; o=s; }`;

  // ---------------------------------------------------------------- the picture the army is asked to make
  // Output is two inks, red and blue, each 0..1. Neither: cream. Both: aubergine. By lamplight the same
  // numbers read as "this army's lanterns hidden".
  const PIC_FS = HEAD + HASH + `
in vec2 vUv; out vec4 o;
uniform sampler2D uText; uniform float uBeat,uNight,uOpen,uWide,uSceneT; uniform int uA,uB; uniform float uWipe; uniform vec3 uShot;
#define RED vec2(1.,0.)
#define BLU vec2(0.,1.)
#define CRM vec2(0.)
#define DRK vec2(1.)
float sat(float x){ return clamp(x,0.,1.); }
mat2 R(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float cap(vec3 p,vec3 a,vec3 b,float r1,float r2){ vec3 pa=p-a,ba=b-a; float h=sat(dot(pa,ba)/dot(ba,ba)); return length(pa-ba*h)-mix(r1,r2,h); }
float ell(vec3 p,vec3 r){ float k0=length(p/r),k1=length(p/(r*r)); return k0*(k0-1.)/k1; }
float box2(vec2 p,vec2 b){ vec2 d=abs(p)-b; return length(max(d,0.))+min(max(d.x,d.y),0.); }
vec3 ik(vec3 a,vec3 b,float l1,float l2,vec3 hint){ vec3 d=b-a; float L=min(length(d),l1+l2-.001); vec3 n=normalize(d); float x=(L*L+l1*l1-l2*l2)/(2.*L); float y=sqrt(max(l1*l1-x*x,0.)); vec3 h=normalize(hint-n*dot(hint,n)); return a+n*x+h*y; }

// one dancer's skeleton
struct Body { vec3 hip,chest,neck,head,shL,shR,elL,elR,haL,haR,hpL,hpR,knL,knR,ftL,ftR; float roll,sroll,yaw,flare,lag; int kind; float x,s; };
Body G[2]; int nB=0;
// kind 0: polka-dot dress. 1: gentleman in blue. 2: a rusk in heels.
Body dancer(float b,int kind,float x,float yaw,vec3 hL,vec3 hR,float kick){
  Body g; g.kind=kind; g.x=x; g.s=1.; g.yaw=yaw;
  float s=sin(PI*b), c=cos(PI*b), up=abs(c);
  float amp=kind==1?.6:1.;
  g.hip=vec3(.115*s*amp,.93+.045*up,0.); g.roll=.27*s*amp; g.sroll=-.2*s*amp;
  g.chest=vec3(-.02*s,g.hip.y+.40,.02); g.neck=vec3(-.05*s*amp,g.chest.y+.225,0.); g.head=g.neck+vec3(-.045*s,.185,.015);
  g.shL=g.chest+vec3(-.165,.125-.165*g.sroll,0.); g.shR=g.chest+vec3(.165,.125+.165*g.sroll,0.);
  g.haL=g.shL+hL; g.haR=g.shR+hR;
  g.elL=ik(g.shL,g.haL,.25,.25,vec3(-1.,-.6,-.35)); g.elR=ik(g.shR,g.haR,.25,.25,vec3(1.,-.6,-.35));
  float w=kind==1?.085:.11;
  g.hpL=g.hip+vec3(-w,-.04-w*g.roll,0.); g.hpR=g.hip+vec3(w,-.04+w*g.roll,0.);
  float kl=pow(max(s,0.),1.2)*kick, kr=pow(max(-s,0.),1.2)*kick;
  g.ftL=mix(vec3(-.13+.04*s,.06,.02),vec3(-.42,.42,.42),kl); g.ftR=mix(vec3(.13+.04*s,.06,.02),vec3(.42,.42,.42),kr);
  g.ftL.y+=.05*max(-c,0.)*(1.-kl); g.ftR.y+=.05*max(c,0.)*(1.-kr);
  g.knL=ik(g.hpL,g.ftL,.43,.43,vec3(-.35,0.,1.)); g.knR=ik(g.hpR,g.ftR,.43,.43,vec3(.35,0.,1.));
  g.flare=.0; g.lag=cos(PI*b-.5)*.13; return g;
}
// returns distance and material: 1 skin 2 dress 3 hair 4 shoe/glove 5 blue cloth 6 crumb 7 crust 8 white shirt
vec2 U(vec2 a,vec2 b){ return a.x<b.x?a:b; }
vec2 body(vec3 p,Body g){
  p.x-=g.x; p.xz=R(g.yaw)*p.xz;
  float bound=length((p-vec3(0,1.,0))*vec3(.8,.62,.9))-.95; if(bound>.3) return vec2(bound,0.);
  vec2 r=vec2(1e3,0.);
  // legs
  float thL=g.kind==1?.082:.105, caL=g.kind==1?.06:.07;
  float leg=min(cap(p,g.hpL,g.knL,thL,.062),cap(p,g.hpR,g.knR,thL,.062));
  vec3 mL=mix(g.knL,g.ftL,.35)+vec3(0,0,-.02), mR=mix(g.knR,g.ftR,.35)+vec3(0,0,-.02);
  float calf=min(min(cap(p,g.knL,g.ftL,.055,.034),cap(p,g.knR,g.ftR,.055,.034)),min(cap(p,mL,mix(g.knL,g.ftL,.55),caL,.045),cap(p,mR,mix(g.knR,g.ftR,.55),caL,.045)));
  leg=smin(leg,calf,.04); r=U(r,vec2(leg,g.kind==1?5.:1.));
  vec3 fl=p-g.ftL, fr=p-g.ftR; float shoe=min(cap(fl,vec3(0,.0,-.03),vec3(-.02,-.03,.12),.045,.03),cap(fr,vec3(0,.0,-.03),vec3(.02,-.03,.12),.045,.03));
  if(g.kind!=1) shoe=min(shoe,min(cap(fl,vec3(0,0,-.05),vec3(0,-.06,-.05),.022,.012),cap(fr,vec3(0,0,-.05),vec3(0,-.06,-.05),.022,.012)));
  r=U(r,vec2(shoe,4.));
  // arms
  float arm=min(cap(p,g.shL,g.elL,.052,.040),cap(p,g.shR,g.elR,.052,.040)), fore=min(cap(p,g.elL,g.haL,.042,.030),cap(p,g.elR,g.haR,.042,.030));
  float hand=min(length(p-g.haL)-.045,length(p-g.haR)-.045);
  r=U(r,vec2(arm,g.kind==1?5.:1.)); r=U(r,vec2(fore,g.kind==1?5.:4.)); r=U(r,vec2(hand,g.kind==1?1.:4.));
  if(g.kind==2){ // a slice, twice baked
    vec3 q=p-vec3(g.hip.x*.8,1.32,0.); q.xy=R(-g.roll*.7)*q.xy;
    float top=box2(q.xy-vec2(0,-.06),vec2(.25,.27))-.05; top=smin(top,length((q.xy-vec2(0,.23))*vec2(.86,1.))-.27,.08);
    float d=length(max(vec2(top,abs(q.z)-.075),0.))+min(max(top,abs(q.z)-.075),0.)-.025;
    float holes=0.; vec2 cell=q.xy*11.; vec2 id=floor(cell); vec2 f=fract(cell)-.5; vec4 hh=h24(id+3.); holes=smoothstep(.36,.1,length(f-(hh.xy-.5)*.4)/(.5+.6*hh.z));
    d+=holes*.018*step(top,-.045)*step(.0,q.z);
    r=U(r,vec2(d*.8,(top>-.035||q.z<.0)?7.:6.+.5*holes)); return r;
  }
  // torso
  vec3 q=p-g.hip; q.xy=R(-g.roll)*q.xy;
  vec3 t=p-g.chest; t.xy=R(-g.sroll)*t.xy;
  if(g.kind==0){
    float d=ell(q-vec3(0,-.02,0),vec3(.245,.165,.19)); d=smin(d,ell(q-vec3(0,.0,-.09),vec3(.19,.15,.14)),.05);
    vec3 w=p-mix(g.hip,g.chest,.52); d=smin(d,ell(w,vec3(.100,.17,.085)),.12);
    d=smin(d,ell(t-vec3(0,.02,0.),vec3(.155,.155,.105)),.10);
    d=smin(d,length(t-vec3(-.080,-.005,.085))-.100,.04); d=smin(d,length(t-vec3(.080,-.005,.085))-.100,.04);
    // skirt
    float top=g.hip.y+.10, y=(top-p.y)/(.50); float tt=sat(y); vec2 o2=mix(mix(g.chest.xz,g.hip.xz,.8),vec2(g.hip.x*.4+g.lag,0.),tt*tt);
    vec2 e=p.xz-o2; float an=atan(e.y,e.x), rad=mix(.115,.27,smoothstep(0.,.32,tt))+(.15+g.flare)*tt*tt; rad*=1.+.13*tt*cos(an*7.+g.lag*9.);
    float hem=.035*cos(an*7.+1.+g.lag*9.); float sk=max((length(e)-rad)*.72,max(p.y-top,(top-.50+hem-g.flare*.25)-p.y));
    d=smin(d,sk,.03);
    r=U(r,vec2(d,2.));
    // bare shoulders
    float nk=smin(cap(p,g.neck-vec3(0,.09,0),g.head-vec3(0,.05,0),.048,.044),min(length(p-g.shL)-.062,length(p-g.shR)-.062),.08); nk=smin(nk,ell(t-vec3(0,.10,0.),vec3(.15,.07,.075)),.05);
    r=U(r,vec2(nk,1.));
  } else {
    float d=ell(q,vec3(.155,.14,.125)); d=smin(d,ell(t-vec3(0,-.02,0.),vec3(.19,.24,.125)),.1); d=min(d,ell(q-vec3(0,-.02,0.),vec3(.185,.13,.14)));
    d=smin(d,min(length(p-g.shL)-.085,length(p-g.shR)-.085),.06); r=U(r,vec2(d,5.));
    r=U(r,vec2(cap(p,g.neck-vec3(0,.05,0),g.head,.05,.05),1.));
  }
  // head
  vec3 hd=p-g.head; hd.xy=R(.18*g.roll/.27)*hd.xy; hd=(hd-vec3(0,.03,0))/1.28; float hr=ell(hd,vec3(.108,.135,.115)); hr=smin(hr,ell(hd-vec3(0,-.075,.03),vec3(.06,.05,.06)),.05); r=U(r,vec2(hr*1.28,1.));
  if(g.kind==0){
    float h=ell(hd-vec3(0,.035,-.035),vec3(.135,.135,.125)); h=smin(h,ell(hd-vec3(-.105,-.06,-.05),vec3(.062,.115,.075)),.05); h=smin(h,ell(hd-vec3(.105,-.06,-.05),vec3(.062,.115,.075)),.05);
    h=smin(h,length((hd-vec3(-.066,.135,.045))*vec3(1.,1.,.75))-.058,.02); h=smin(h,length((hd-vec3(.066,.135,.045))*vec3(1.,1.,.75))-.058,.02);
    h=max(h,-(ell(hd-vec3(0,-.03,.12),vec3(.088,.125,.12)))); r=U(r,vec2(h*1.05,3.));
  } else { float h=max(ell(hd-vec3(0,.03,-.02),vec3(.122,.135,.125)),-(hd.y-.03+hd.z*.35)); r=U(r,vec2(h*1.2,3.));
    float hat=max(length(hd.xz)-.115+.1*(hd.y-.1),abs(hd.y-.135)-.055); hat=min(hat,max(length(hd.xz)-.19,abs(hd.y-.082-.05*hd.x*hd.x*20.)-.010)); r=U(r,vec2(hat*1.2,5.)); }
  return r;
}
vec2 map(vec3 p){ vec2 r=body(p,G[0]); if(nB>1) r=U(r,body(p,G[1])); return r; }

vec2 shadeInk(float k,vec2 base){ // k: light 0..1
  vec2 lit=base*.96, sh=base==CRM?vec2(.62,.18):DRK; float hi=smoothstep(.93,1.,k); vec2 c=mix(sh,lit,smoothstep(.22,.46,k)); if(base==CRM) c=mix(c,vec2(1.),1.-smoothstep(.02,.16,k)); return mix(c,base==CRM?CRM:base*.25,hi); }

// March the bodies. returns true if hit, writes ink
bool figure(vec2 q,float zoom,vec2 off,float nite,inout vec2 ink){
  if(min(abs(q.x-G[0].x),nB>1?abs(q.x-G[1].x):9.)>.86) return false;
  vec3 ro=vec3(q/zoom+off,3.), rd=normalize(vec3(0,-.03,-1.)); float t=0.; vec2 h=vec2(1.); float mn=1e3; bool hit=false;
  for(int i=0;i<56;i++){ h=map(ro+rd*t); mn=min(mn,h.x); if(h.x<.0025){ hit=true; break; } t+=h.x*.92; if(t>5.) break; }
  if(!hit){ ink=mix(DRK,ink,nite<.5?smoothstep(.014,.024,mn):smoothstep(.02,.06,mn)); return false; }
  vec3 p=ro+rd*t; vec2 e=vec2(.004,0); vec3 n=normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x,map(p+e.yxy).x-map(p-e.yxy).x,map(p+e.yyx).x-map(p-e.yyx).x));
  vec3 L=normalize(vec3(-.55,.65,.62)); float k=dot(n,L)*.5+.5; float ao=sat(map(p+n*.08).x/.08); k*=mix(.55,1.,ao); k=k*k*1.05;
  float spec=pow(max(dot(reflect(rd,n),L),0.),18.); float rim=1.-abs(dot(n,rd)); float m=h.y;
  int gi=0; if(nB>1&&body(p,G[1]).x<body(p,G[0]).x) gi=1; Body g=G[gi];
  vec3 lp=p; lp.x-=g.x; lp.xz=R(g.yaw)*lp.xz;
  vec2 c;
  if(m<1.5){ c=shadeInk(k+.12,CRM); vec3 hd=lp-g.head; hd.xy=R(.18*g.roll/.27)*hd.xy; hd=(hd-vec3(0,.03,0))/1.28;
    if(length(hd)<.17&&hd.z>.02){ vec2 f=hd.xy; float smile=uOpen;
      vec2 lpq=f-vec2(0,-.066-.01*smile); float lip=length(lpq*vec2(1.,1.5-.5*smile))-.043; if(lip<0.) c=lpq.y>-.004&&lpq.y<.004+.01*smile?DRK:RED;
      vec2 ey=vec2(abs(f.x)-.043,f.y-.012); if(length(ey*vec2(.75,1.15))<.019) c=DRK; if(abs(ey.y-.034-ey.x*ey.x*-6.)<.0085&&abs(ey.x)<.030) c=DRK; vec2 ck=vec2(abs(f.x)-.066,f.y+.035); if(length(ck)<.024) c=max(c,vec2(.55,0.)); } }
  else if(m<2.5){ float y=(g.hip.y+.10-lp.y); vec2 e2=lp.xz-vec2(g.hip.x*.4,0.); float an=atan(e2.y,e2.x)/PI*6.; float row=lp.y*8.; an+=.5*mod(floor(row),2.); vec2 cd=vec2(fract(an)-.5,fract(row)-.5); cd.x*=1.35; float dotm=smoothstep(.36,.30,length(cd));
    c=shadeInk(k,RED); c=mix(c,mix(vec2(.7,.5),CRM,smoothstep(.2,.45,k)),dotm); if(abs(lp.y-(g.hip.y+.17))<.022&&length(lp.xz-g.hip.xz)<.16) c=DRK; }
  else if(m<3.5){ float st=.5+.5*sin((lp.x+lp.y*.6)*95.); c=mix(DRK,vec2(.95,.15),smoothstep(.52,.9,k)*st); if(nite>.5) c=mix(vec2(.9,.75),vec2(1.,0.),smoothstep(.35,.8,k)); }
  else if(m<4.5){ c=g.kind==1?shadeInk(k*.7,BLU):shadeInk(k,RED); if(g.kind!=1&&nite>.5) c=shadeInk(k,BLU); }
  else if(m<5.5){ c=shadeInk(k,BLU); vec3 t2=lp-g.chest; if(t2.z>.05&&abs(t2.x)<.05*(1.-smoothstep(-.18,.14,-t2.y))+.0&&t2.y>-.12&&t2.y<.2) c=abs(t2.x)<.018?RED:CRM; }
  else if(m<6.8){ float gr=vn(lp.xy*34.); c=mix(vec2(1.,.45),vec2(.34,.02),smoothstep(.18,.5,k+.25*gr-.12)); vec3 q=lp-vec3(g.hip.x*.8,1.32,0.); q.xy=R(-g.roll*.7)*q.xy; vec2 f=q.xy-vec2(0,.10); c=mix(c,vec2(1.,.55),smoothstep(.2,.7,(m-6.)*2.)*smoothstep(.20,.25,length((f+vec2(0,.07))*vec2(1.,.95)))); vec2 ey=vec2(abs(f.x)-.115,f.y-.02); float lid=step(.92,sin(uBeat*.7)); // it has opinions
    if(length(ey*vec2(1.,.8))<.062) c=lid>.5||length(ey-vec2(.0,-.008)+vec2(.018*sin(uBeat*.4)*sign(f.x),0.))<.032?DRK:CRM; else if(length(ey*vec2(1.,.8))<.076) c=DRK;
    vec2 lq=f-vec2(0,-.155); float op=.3+.7*uOpen; float lx=lq.x/.155; if(abs(lx)<1.){ float en=sqrt(1.-lx*lx); float up=en*(.052+.012*cos(lx*9.))+.05*op*en, dn=-en*.062-.075*op*en; if(lq.y<up&&lq.y>dn) c=(lq.y<.05*op*en&&lq.y>-.075*op*en)?DRK:RED; } }
  else { c=mix(vec2(1.,.8),vec2(1.,.22),smoothstep(.2,.7,k)); }
  if(spec>.55&&m>1.5) c*=.2;
  if(rim>.86&&nite<.5) c=DRK; if(nite>.5) c=mix(c,CRM,smoothstep(.72,.95,rim)*.7);
  ink=c; return true;
}

vec2 burst(vec2 q,float n,float rot,vec2 a,vec2 b){ float an=atan(q.y,q.x)+rot; float w=sin(an*n); return mix(a,b,smoothstep(-.12,.12,w/(max(length(q),.05)*.0+1.))); }

vec2 scText(vec2 q){
  vec2 uv=q/vec2(2.5,1.1)*.5+.5; vec4 t=texture(uText,uv); vec4 s1=texture(uText,uv+vec2(-.0055,.012)),s2=texture(uText,uv+vec2(-.011,.024));
  // words arrive one at a time: word index is stored in blue
  float wi=floor(t.b/max(t.r,.01)*15.+.5), w1=floor(s1.b/max(s1.r,.01)*15.+.5), w2=floor(s2.b/max(s2.r,.01)*15.+.5);
  float on=wi<=uSceneT?1.:0., o1=w1<=uSceneT?1.:0., o2=w2<=uSceneT?1.:0.;
  float d=length(q*vec2(.5,1.)); float ring=.5+.5*sin(d*26.-uBeat*PI*.5);
  vec2 bg=uNight>.5?DRK:mix(CRM,vec2(0.,.34),smoothstep(.2,.8,ring)*smoothstep(.2,1.2,d));
  float sh=max(s1.r*o1,s2.r*o2); bg=mix(bg,uNight>.5?vec2(1.,0.):BLU,sh); bg=mix(bg,DRK,sh*(1.-s1.r*o1)*.6*(1.-uNight));
  bg=mix(bg,uNight>.5?CRM:RED,t.r*on); return bg;
}
vec2 floorInk(vec2 q,vec2 bg,float y,float nite){ if(q.y<y){ float gx=q.x/(y-q.y+.35)*2.2, gy=.9/(y-q.y+.16); float ck=step(.5,fract(gx*.5))-step(.5,fract(gy*.5)); bg=abs(ck)>.5?(nite>.5?vec2(.92,1.):vec2(.5,1.)):(nite>.5?vec2(1.,.7):CRM); } return bg; }

vec2 scDancer(vec2 q,int kind){
  float b=uBeat; float bar=floor(b/4.), ph=fract(b/4.); float hold=mod(bar,4.);
  float s=sin(PI*b), c=cos(PI*b); float tw=mod(bar,4.)==3.?smoothstep(0.,.8,ph):0.;
  vec3 hL,hR; 
  if(hold<1.){ hL=vec3(-.05,-.34,.12); hR=vec3(.22+.1*s,.36+.05*c,.1); } else if(hold<2.){ hL=vec3(-.22+.1*s,.36-.05*c,.1); hR=vec3(.05,-.34,.12); }
  else if(hold<3.){ hL=vec3(-.36,.14+.22*s,.16); hR=vec3(.36,.14-.22*s,.16); } else { hL=vec3(-.16,.42,.0); hR=vec3(.16,.42,.0); }
  nB=1; G[0]=dancer(b,kind,0.,.28*c+tw*2.*PI+(kind==2?.0:0.),hL,hR,hold<2.?.35:.95);
  G[0].flare=.03+.12*sin(PI*ph)*step(3.,hold)*2.*(1.-ph*.4);
  vec2 qq=q/uShot.z+uShot.xy;                       // the shot: pan and zoom inside the picture
  vec2 bg=uNight>.5?burst(q-vec2(0,.1),7.,b*.09,DRK,vec2(1.,.62)):burst(q-vec2(0,.1),9.,b*.09,CRM,kind==2?vec2(0.,.8):vec2(.8,0.));
  if(uNight<.5){ float d=length(q-vec2(0,.12)); vec2 disc=kind==2?vec2(.85,0.):vec2(0.,.95); float pu=.025*exp(-fract(b)*4.); bg=mix(bg,CRM,smoothstep(.02,-.02,d-1.0-pu)); bg=mix(bg,disc,smoothstep(.02,-.02,d-.92-pu)); bg=mix(bg,disc*.55,smoothstep(.02,-.02,abs(d-.80-pu)-.02)); }
  else { vec2 g=q*7.; vec4 h=h24(floor(g)+floor(b*.5)); bg=mix(bg,CRM,step(.86,h.x)*smoothstep(.22,.05,length(fract(g)-.5))); }
  bg=floorInk(q*1.,bg,(.0-uShot.y)*uShot.z-.0,uNight);
  float sh=length((qq-vec2(G[0].hip.x*.4,.02))*vec2(1.,5.)); bg=mix(bg,DRK,smoothstep(.36,.26,sh));
  figure(qq,1.,vec2(0.),uNight,bg); return bg;
}
vec2 scLips(vec2 q){
  float d=length(q*vec2(.62,1.)); vec2 bg=mix(uNight>.5?DRK:CRM,uNight>.5?vec2(1.,.45):BLU*.75,smoothstep(-.25,.25,sin(d*17.-uBeat*PI*2.)));
  float o1=uOpen, W=1.42-.42*uWide-.10*o1; float x=q.x/W, ax=abs(x); q.y-=.05;
  q.y+=.06*x*x*(1.-uWide)-.04; // smile
  if(ax<1.){
    float env=sqrt(1.-ax*ax), e2=pow(1.-ax*ax,.75);
    float bow=.36+.09*exp(-pow((ax-.24)/.17,2.))-.05*exp(-ax*ax*50.);
    float yU=e2*bow*(1.+.15*o1)+.30*o1*env, iU=.30*o1*env*1.02+.012, iL=-.46*o1*env-.012-.035*(1.-o1)*cos(ax*4.)*env, yL=-e2*(.47-.04*o1)-.46*o1*env;
    float dO=max(q.y-yU,yL-q.y);
    if(dO<.0){
      if(q.y<iU&&q.y>iL){ bg=DRK; // inside
        float teeth=iU-.17*sat(o1*2.); if(q.y>teeth&&ax<.8){ bg=CRM; if(abs(fract(x*5.+.5)-.5)<.035) bg=vec2(.6,.3); }
        float tg=length((q-vec2(.05*sin(uBeat*PI*2.),iL+.02))/vec2(.62,.26*o1+.03)); if(tg<1.) bg=mix(vec2(1.,.35),vec2(.75,0.),smoothstep(1.,.4,tg)); }
      else { bool up=q.y>0.; float v=up?(q.y-iU)/(yU-iU):(iL-q.y)/(iL-yL); float n=sin(v*PI); float cr=.5+.5*sin(x*62.+sin(x*9.)*3.); float k=up?.28+.5*n-.22*v:.3+.75*n-.35*v; k-=.16*cr*(1.-n*.5); k*=mix(.6,1.,env);
        bg=mix(DRK,RED,smoothstep(.12,.32,k)); float g=up?smoothstep(.10,.05,abs(v-.55))*smoothstep(.30,.2,abs(ax-.28)):smoothstep(.2,.08,abs(v-.42))*smoothstep(.42,.25,abs(x+.12)); bg=mix(bg,CRM,g*.95); }
    } else if(dO<.02) bg=DRK;
  }
  if(length(q-vec2(1.12,.62))<.055) bg=DRK; // beauty spot
  return bg;
}
float seg2(vec2 p,vec2 a,vec2 b,float r1,float r2,out float s){ vec2 pa=p-a,ba=b-a; float h=sat(dot(pa,ba)/dot(ba,ba)); vec2 e=pa-ba*h; float r=mix(r1,r2,h); s=(ba.x*pa.y-ba.y*pa.x)/length(ba)/r; return length(e)-r; }
vec2 legInk(vec2 p,float kick,vec2 stock,vec2 bg){ // a leg pointing along +x from the origin
  vec2 hip=vec2(.0,0.), kn=vec2(.30,.13*kick), ft=vec2(.60,-.10*kick); float s1,s2,s3; float a=seg2(p,hip,kn,.105,.062,s1), b1=seg2(p,kn,mix(kn,ft,.4),.056,.062,s2), b2=seg2(p,mix(kn,ft,.4),ft,.062,.026,s2), f=seg2(p,ft,ft+vec2(.115,-.015),.03,.014,s3);
  float d=min(a,min(b1,b2)); float sd=d==a?s1:s2; if(min(d,f)<.014) bg=DRK; if(d<0.){ bg=mix(vec2(.8,.3),CRM,smoothstep(-.75,-.2,sd)); if(p.x>.215) bg=mix(max(stock,vec2(.8,.6)),stock,smoothstep(-.75,-.2,sd)); if(p.x>.19&&p.x<.225) bg=DRK; if(abs(sd-.35)<.13) bg*=.35; } if(f<0.) bg=DRK; return bg; }
vec2 scBerkeley(vec2 q){
  float b=uBeat; float r=length(q), an=atan(q.y,q.x); vec2 dk=uNight>.5?vec2(1.,1.):BLU*.8; vec2 bg=mix(uNight>.5?vec2(1.,.75):CRM,dk,smoothstep(-.1,.1,sin(an*16.+r*5.-b*.8)));
  if(r>1.02) bg=mix(uNight>.5?DRK:vec2(.7,0.),bg,step(.5,fract(r*3.-b*.25)));
  // outer ring: twenty legs, kicking in turn
  for(int k=0;k<2;k++){ float n=k==0?20.:10., R0=k==0?.52:.17, dir=k==0?1.:-1.; float a2=an+dir*b*.11; float id=floor(a2/(2.*PI)*n+.5); float la=a2-id*2.*PI/n; vec2 p=vec2(cos(la),sin(la))*r; float md=mod(id+n,2.); float kick=sin(PI*b+md*PI+(k==0?0.:1.57)); float sc=k==0?.95:.78; p=(p-vec2(R0+.05*kick*kick,0.))/sc; if(p.x>-.12&&p.x<.8) bg=legInk(p,kick*(md<.5?1.:-1.),md<.5?RED:(uNight>.5?vec2(0.,1.):BLU),bg);
    // frills over the hips
    float fr=R0+.055+.03*cos(an*n*2.+b*PI)+.012*kick; if(r<fr){ float v=(fr-r); bg=v<.014?DRK:fract(v*13.)<.5?CRM:RED; if(k==0&&r<R0-.02) bg=mix(DRK,vec2(1.,.2),step(.5,fract(an/(2.*PI)*40.))); } }
  if(r<.13+.02*sin(b*PI)){ bg=r<.05?DRK:mix(RED,CRM,step(.5,fract(an/(2.*PI)*12.-b*.25))); }
  return bg;
}
vec2 scCouple(vec2 q){
  float b=uBeat; float ph=b/8.; float w=.5+.5*cos(2.*PI*ph); w=smoothstep(.0,1.,w); float gap=mix(.72,.37,w); float s=sin(PI*b);
  float turn=2.*PI*smoothstep(.55,.95,fract(ph));
  nB=2; float cen=.03*s;
  vec3 hR=vec3(gap*.98-.165*2.+.02,.02+.10*s,.12);
  Body A=dancer(b,1,cen-gap,.55,vec3(-.30,.10+.12*s,.05),vec3(.30,.02,.10),.45);
  Body B=dancer(b+1.,0,cen+gap,-.55-turn,vec3(-.30,.02,.10),vec3(.28,.22+.14*s,.05),.6);
  B.flare=.05+.14*sin(PI*smoothstep(.5,1.,fract(ph)));
  // join hands: put both reaching hands at the point between them
  vec3 J=vec3(cen+.0,1.20+.05*s,.12); vec3 ja=J; ja.x-=A.x; ja.xz=R(A.yaw)*ja.xz; vec3 jb=J; jb.x-=B.x; jb.xz=R(B.yaw)*jb.xz;
  vec3 da=ja-A.shR; A.haR=A.shR+normalize(da)*min(length(da),.495); A.elR=ik(A.shR,A.haR,.25,.25,vec3(0,-1.,0.));
  float reach=1.-smoothstep(.55,.65,fract(ph))+smoothstep(.93,1.,fract(ph)); vec3 db=jb-B.shL; B.haL=mix(B.haL,B.shL+normalize(db)*min(length(db),.495),sat(reach)); B.elL=ik(B.shL,B.haL,.25,.25,vec3(0,-1.,0.));
  G[0]=A; G[1]=B;
  vec2 bg; vec2 z=q-vec2(0,.15);
  if(uNight>.5){ bg=DRK; float d=length(z); float moon=d-.86; if(moon<0.) bg=mix(vec2(.92,.45),vec2(1.,.55),smoothstep(-.6,0.,moon)); if(abs(moon)<.018) bg=CRM; vec2 g=q*6.; vec4 h=h24(floor(g)); float tw=.5+.5*sin(b*PI*.5+h.y*20.); if(moon>.05) bg=mix(bg,h.z<.5?CRM:RED,step(.72,h.x)*smoothstep(.2*tw+.05,.02,length(fract(g)-.5-(h.yz-.5)*.5))); }
  else { bg=burst(z,11.,b*.07,CRM,vec2(.62,0.)); float d=length(z*vec2(.80,1.)); bg=mix(bg,CRM,smoothstep(.02,-.02,d-1.0)); bg=mix(bg,vec2(.95,1.),smoothstep(.02,-.02,d-.93)); vec2 g=q*6.; vec4 h=h24(floor(g)+floor(b*.5)); bg=mix(bg,CRM,step(d,.86)*step(.84,h.x)*smoothstep(.26,.18,length(fract(g)-.5))); }
  vec2 qq=q/uShot.z+uShot.xy; bg=floorInk(q,bg,(.0-uShot.y)*uShot.z,uNight);
  figure(qq,1.,vec2(0.),uNight,bg); return bg;
}
vec2 scGuard(vec2 q){ // parade pattern
  vec2 g=abs(q)*vec2(1.,1.4); float d=max(g.x*.62,g.y*.9)+.12*sin(uBeat*PI*.25); float r=length(q*vec2(.7,1.)); float a=smoothstep(-.12,.12,sin((g.x+g.y)*18.-uBeat*PI*.5)), c=smoothstep(-.12,.12,sin((g.x-g.y)*18.)); vec2 k=vec2(a,c); return uNight>.5?1.-k*.9:k; }
vec2 scene(int s,vec2 q){ if(s==1) return scText(q); if(s==2) return scDancer(q,0); if(s==3) return scLips(q); if(s==4) return scBerkeley(q); if(s==5) return scCouple(q); if(s==6) return scDancer(q,2); return scGuard(q); }
void main(){
  vec2 q=(vUv*2.-1.)*vec2(2.5,1.1);
  float e=length(q*vec2(.62,1.))*.42+.12*sin(atan(q.y,q.x)*6.+uWipe*4.);
  int s=uWipe>=1.||e<uWipe*1.35?uB:uA; vec2 k=scene(s,q);
  if(uWipe<1.&&abs(e-uWipe*1.35)<.022) k=uNight>.5?CRM:DRK;
  // the frame of the photograph
  o=vec4(clamp(k,0.,1.),0.,1.);
}`;

  // ---------------------------------------------------------------- men, modelled
  const MESH_VS = HEAD + HASH + LAYOUT + POSE + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aB; layout(location=3) in float aId;
uniform mat4 uVP; uniform float uCast; uniform vec3 uLight;
out vec3 vW,vN,vO; flat out vec4 vH; flat out vec4 vI; out float vMouth;
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
void limb(inout vec3 p,inout vec3 n,vec3 piv,vec3 r,float side,float elbow){
  p-=piv; float bend=smoothstep(elbow+.05,elbow-.05,p.y)*r.z; vec3 e=vec3(0,elbow,0);
  mat2 b=rot(-bend); p.yz=b*(p.yz-e.yz)+e.yz; n.yz=b*n.yz;
  mat2 ab=rot(r.y*side); p.xy=ab*p.xy; n.xy=ab*n.xy; mat2 pi=rot(-r.x); p.yz=pi*p.yz; n.yz=pi*n.yz; p+=piv; }
void main(){
  vec2 c=vec2(mod(aId,N.x),floor(aId/N.x+.0001)); Man m=man(c); vec3 p=aP,n=aN; float bone=aB.x,mat=aB.y;
  float stout=.93+.2*m.h.y*m.h.y; float tall=.94+.12*m.h.x;
  if((mat>19.5&&mat<20.5&&m.a>.5)||(mat>20.5&&mat<22.5&&m.a<.5)) p=vec3(0.); // the other army's hat
  if(mat>9.5&&mat<11.5&&(uLamp<.02||m.lampLit<.004&&uPairs>.3)) p=vec3(0,-5,0);
  bool head=bone>1.5&&bone<2.5||bone>7.5&&bone<9.5;
  if(bone>7.5&&bone<8.5){ vec3 q=vec3(0,1.493,.118); p=(p-q)*vec3(1.-.25*m.mouth,.25+2.6*m.mouth,1.)+q; }
  if(bone>8.5&&bone<9.5){ vec3 q=vec3(0,1.527,.13); p=(p-q)*max(m.tash,.001)+q; if(m.tash<.01) p=vec3(0,1.55,0); }
  if(mat>5.5&&mat<6.5){ float ey=1.612; p.y=(p.y-ey)*m.blink+ey; }
  if(bone<.5){ float hem=smoothstep(.95,.3,p.y); float sp=smoothstep(-.14,.14,p.x); p.z+=hem*.40*(m.lL.x*(1.-sp)+m.lR.x*sp)*(p.z>0.?1.:.55); p.x+=hem*(-m.torso.y*.45); p.x*=stout; p.z*=stout; }
  else if(bone<1.5){ p.x*=stout; p.z*=stout; }
  if(bone>4.5&&bone<6.5){ bool L=bone<5.5; vec2 l=L?m.lL:m.lR; limb(p,n,vec3(L?-.10:.10,.86,0),vec3(l.x,.0,-l.y),L?-1.:1.,-.42); p.y=max(p.y,.0); }
  if(bone>2.5&&bone<4.5||bone>9.5){ bool L=bone<3.5||bone>9.5; vec3 a=L?m.aL:m.aR; bool eats=m.h.z<.34; 
    if(L&&eats&&uDance<.5&&m.walk<.1){ float mu=smoothstep(.2,.6,sin(uClock*.8+m.h.x*30.)); a=mix(a,vec3(1.15,-.32,1.95),mu); }
    if(bone>9.5&&!eats) p=vec3(0,1.,0); float sd=L?-1.:1.; vec3 pv=vec3(sd*.235*stout,1.335,0); p.x+=sd*(.235*stout-.235); limb(p,n,pv,vec3(a.x,a.y,a.z),sd,-.27); }
  if(bone>6.5&&bone<7.5){ // lantern hangs plumb from the raised hand
    vec3 hp=vec3(.235,1.335-.53,0.), dn=vec3(0,1,0); limb(hp,dn,vec3(.235,1.335,0),m.aR,1.,-.27); p+=hp-vec3(0,0,0); p.xz+=.05*vec2(sin(uBeat*PI),cos(uBeat*PI*.5)); }
  if(head){ vec3 pv=vec3(0,1.43,0); p-=pv; n.yz=rot(m.head.x)*n.yz; p.yz=rot(m.head.x)*p.yz; n.xy=rot(m.head.y)*n.xy; p.xy=rot(m.head.y)*p.xy; n.xz=rot(-m.head.z)*n.xz; p.xz=rot(-m.head.z)*p.xz; p+=pv; }
  if(bone>.5&&(bone<4.5||bone>6.5)){ vec3 pv=vec3(0,.93,0); p-=pv; n.xz=rot(-m.torso.z)*n.xz; p.xz=rot(-m.torso.z)*p.xz; n.yz=rot(m.torso.x)*n.yz; p.yz=rot(m.torso.x)*p.yz; n.xy=rot(m.torso.y)*n.xy; p.xy=rot(m.torso.y)*p.xy; p+=pv; }
  float up=smoothstep(.1,.95,p.y); p.x+=m.swayX*up*(1.-smoothstep(1.1,1.7,p.y)*.6);
  p*=vec3(1.,tall,1.); p.y+=m.hop*(bone>4.5&&bone<6.5&&m.crouch>.05?mix(1.,.2,m.crouch):1.); if(m.crouch>.05) p.y=max(p.y,.0);
  vO=aP; float cy=cos(m.yaw),sy=sin(m.yaw); mat2 Y=mat2(cy,-sy,sy,cy); p.xz=Y*p.xz; n.xz=Y*n.xz;
  vW=p+m.p; vN=n; vH=m.h; vI=vec4(m.a,mat,m.lampLit,m.tone); vMouth=m.mouth;
  gl_Position=uVP*vec4(vW,1.);
}`;

  const LAMPS = `uniform vec3 uLampR,uLampB;`;
  const COAT = `
const vec3 RED_C=vec3(.52,.018,.035), BLU_C=vec3(.018,.075,.30), CREAM=vec3(.80,.69,.50);
vec3 coat(float a){ return a<.5?RED_C:BLU_C; }
`;

  const MESH_FS = HEAD + HASH + LAYOUT + AIR + SHADOW + GLOW + LAMPS + COAT + `
in vec3 vW,vN,vO; flat in vec4 vH; flat in vec4 vI; in float vMouth; out vec4 o; uniform float uLamp; uniform float uNear;
void main(){
  vec3 n=normalize(vN), v=normalize(uEye-vW); float a=vI.x, m=vI.y; vec3 al=vec3(.5); float sheen=0., gloss=0., emi=0., sss=0.;
  float weave=vn(vO.xy*160.)*.5+vn(vO.zy*160.)*.5;
  if(m<.5){ // greatcoat: shearling in front, dyed wool behind
    float edge=vO.z+.018*(vn(vO.xy*28.)-.5)*2.+.012*(vn(vO.yx*70.)-.5); float fr=smoothstep(-.012,.012,edge+.01);
    vec3 fur=CREAM*(.78+.42*vn(vO.xy*46.+vO.z*30.)); vec3 wool=coat(a)*(.72+.5*weave)*(.86+.28*vH.z);
    al=mix(wool,fur,fr); sheen=mix(.9,.35,fr); al*=mix(1.,.55,smoothstep(.02,.0,abs(edge+.01))*step(uNear,1.5)); 
    if(fr>.5){ float bt=length(vec2(vO.x-.035,fract(vO.y*8.)*.125-.0625)); if(bt<.017&&vO.y>.55&&vO.y<1.36&&vO.z>.05){ al=vec3(.75,.48,.14); gloss=1.; } if(abs(vO.x)<.006) al*=.55; }
  }
  else if(m<1.5){ float t=vH.y; al=t<.62?mix(vec3(.80,.47,.32),vec3(.62,.33,.20),t*1.4):mix(vec3(.38,.18,.10),vec3(.13,.058,.035),(t-.62)*2.6);
    vec2 ck=vec2(abs(vO.x)-.075,vO.y-1.555); float bl=exp(-dot(ck,ck)*900.)*step(0.,vO.z); al=mix(al,al*vec3(1.35,.55,.5),bl*.75); if(vO.z>.13&&vO.y<1.6&&vO.y>1.54) al*=vec3(1.18,.72,.66); sss=.35; }
  else if(m<2.5){ al=vec3(.035,.022,.016); gloss=.6; }
  else if(m<3.5){ al=vec3(.055,.05,.065); }
  else if(m<4.5){ float q=vH.w*5.; vec3 s1=q<1.?vec3(.70,.42,.05):q<2.?vec3(.08,.28,.16):q<3.?vec3(.72,.62,.46):q<4.?vec3(.55,.10,.22):vec3(.12,.26,.38); al=s1*(.55+.45*smoothstep(-.3,.6,sin(vO.y*260.+atan(vO.x,vO.z)*3.))); al*=step(.0,sin(vO.y*95.+1.))*.35+.75; sheen=.5; }
  else if(m<5.5){ float q=vH.x; al=q<.3?vec3(.03,.02,.015):q<.55?vec3(.14,.06,.025):q<.8?vec3(.32,.16,.05):vec3(.42,.40,.38); }
  else if(m<6.5){ al=vec3(.012); gloss=2.; }
  else if(m<7.5){ al=vec3(.75,.48,.14); gloss=1.2; }
  else if(m<8.5){ al=vMouth>.12?vec3(.10,.008,.010):vec3(.42,.12,.09); }
  else if(m<9.5){ al=vec3(.16,.07,.03)*(.8+.4*weave); gloss=.25; }
  else if(m<10.5){ emi=1.; al=vec3(.9,.75,.5); }
  else if(m<11.5){ al=vec3(.05,.045,.04); }
  else if(m<12.5){ float cr=vn(vO.xy*90.)*.6+vn(vO.yz*170.)*.4; al=mix(vec3(.62,.36,.12),vec3(.28,.11,.03),cr*cr); al*=.65+.6*step(.38,cr); }
  else if(m<13.5){ al=mix(vec3(.36,.05,.06),vec3(.07,.11,.24),a)*(.6+.6*smoothstep(-.4,.4,sin(vO.y*300.))); sheen=.5; }
  else if(m<20.5){ al=coat(0.)*(.7+.5*weave); if(vO.y<1.715) al=vec3(.028,.022,.03); if(vO.z>.10&&abs(vO.y-1.75)<.022&&abs(vO.x)<.022){ al=vec3(.8,.52,.15); gloss=1.; } sheen=.6; }
  else if(m<21.5){ al=coat(1.)*(.7+.5*weave); sheen=.8; }
  else { al=CREAM*(.7+.5*vn(vO.xy*90.)); sheen=.5; }
  float ndl=dot(n,uSun), sh=uSun.y>.0?shade(vW+n*.03,.0006):1.; float dif=max(0.,(ndl+.18+sss*.4)/(1.18+sss*.4));
  float crowd=mix(.42,1.,smoothstep(.1,1.45,vW.y));
  vec3 sky=mix(uAmb*vec3(.85,.80,.82),uAmb*1.1,n.y*.5+.5)*crowd;
  vec3 bounce=uSunCol*max(uSun.y,0.)*.16*max(0.,.6-n.y)*crowd;
  vec3 L=uSunCol*dif*mix(.0,1.,sh)+sky+bounce; float fres=pow(1.-max(dot(n,v),0.),3.);
  vec3 col=al*L; col+=sheen*fres*(al*.5+.10)*(sky*1.4+uSunCol*sh*.35*max(0.,.3+ndl));
  if(gloss>0.){ vec3 h=normalize(uSun+v); col+=gloss*(uSunCol*sh*pow(max(dot(n,h),0.),60.)*1.2+airCol(reflect(-v,n))*(.05+.4*fres)); }
  // backlit fuzz
  col+=uSunCol*sh*pow(max(dot(-v,uSun),0.),4.)*fres*.35*(al+.12);
  if(uLamp>.0){ vec3 lc=a<.5?uLampR:uLampB; vec3 g=glowAt(vW); vec3 near=glowAt(vW+vec3(n.x,0.,n.z)*1.6);
    col+=al*(near*.62*(.4+.6*crowd)+g*.26)*(.75-.25*n.y); float own=smoothstep(.95,.25,distance(vO,vec3(.18,1.45,.42)))*vI.z; col+=al*lc*own*1.1*(.45+.55*max(0.,n.y*.4+.6));
    if(emi>0.){ float rib=.82+.18*cos(vO.y*150.); float core=pow(max(dot(n,v),0.),1.3); col=lc*(.8+3.4*core)*rib*(vI.z*.93+.07)*uLamp; } }
  o=vec4(fogged(col,vW),1.);
}`;

  // ---------------------------------------------------------------- men, far away: one painted card each
  const CARD_VS = HEAD + HASH + LAYOUT + POSE + `
uniform sampler2D uIds; uniform mat4 uVP; uniform vec3 uEye2,uUpv; uniform float uCard; // uCard: extra breadth for distance
out vec2 vQ; flat out vec4 vI; flat out vec3 vF,vRt; flat out vec4 vArm; flat out vec3 vP; flat out vec4 vH; flat out float vFar;
void main(){
  int v=gl_VertexID&3, k=gl_VertexID>>2; vec2 q=vec2(v&1,v>>1);
  float id=texelFetch(uIds,ivec2(k%512,k/512),0).r; vec2 c=vec2(mod(id,N.x),floor(id/N.x+.0001)); Man m=man(c);
  vec3 to=uEye2-m.p; vec2 f=normalize(to.xz); vec3 rt=vec3(f.y,0.,-f.x);
  float far=uCard-1., fk=min(far*2.,1.); q.x=(q.x-.5)*mix(1.5,.80,fk); q.y=q.y*mix(2.55,2.02,fk)-.05; vQ=q; // tighter cards from the air
  float ps=m.yaw-atan(f.x,f.y); vF=vec3(sin(ps),cos(ps),m.lampLit);
  float hc=cos(ps); // arms seen from here
  vec2 hL=vec2(-.24-.5*sin(m.aL.y)*step(0.,1.), 1.33-.5*cos(m.aL.x)*cos(m.aL.y)), hR=vec2(.24+.5*sin(m.aR.y),1.33-.5*cos(m.aR.x)*cos(m.aR.y));
  float fwdL=.5*sin(m.aL.x), fwdR=.5*sin(m.aR.x); hL.x=hL.x*hc+fwdL*sin(ps); hR.x=hR.x*hc+fwdR*sin(ps); vArm=vec4(hL,hR); vArm.xz=mix(vArm.xz,clamp(vArm.xz,-.26,.26),fk); vArm.yw=mix(vArm.yw,min(vArm.yw,vec2(1.9)),fk);
  float wide=1.+far*(1.+1.25*(.5-.5*vF.y)); vec3 p=m.p+rt*(q.x*wide+(m.swayX-m.torso.y*.25)*smoothstep(.2,1.2,q.y)*hc)+vec3(0,q.y*(1.-(.32+.22*min(far*2.,1.))*m.crouch)+max(m.hop*(1.-m.crouch),-.2),0);
  vI=vec4(m.a,m.crouch,m.walk,m.lL.x); vRt=rt; vP=m.p; vH=m.h; vFar=min(far*1.8,1.); gl_Position=uVP*vec4(p,1.);
}`;
  const CARD_BODY = `
in vec2 vQ; flat in vec4 vI; flat in vec3 vF,vRt; flat in vec4 vArm; flat in vec3 vP; flat in vec4 vH;
float sg(vec2 p,vec2 a,vec2 b){ vec2 pa=p-a,ba=b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)); }
float wid(float y){ return y<.3?.0:y<.95?mix(.35,.225,(y-.3)/.65):y<1.3?mix(.225,.265,(y-.95)/.35):mix(.265,.05,smoothstep(1.3,1.47,y)); }
float shape(vec2 q,out float part){
  float bd=q.y>.28&&q.y<1.47?abs(q.x)-wid(q.y):max(abs(q.x)-.3,max(.28-q.y,q.y-1.47)); part=0.;
  float hd=length((q-vec2(0,1.60))*vec2(1.,.88))-.145; float hat=vI.x<.5?max(abs(q.x)-.145,abs(q.y-1.755)-.09):length((q-vec2(0,1.745))*vec2(1.,1.75))-.19;
  float lg=min(max(abs(q.x+.11-vI.w*.12*vF.x)-.07,q.y-.4),max(abs(q.x-.11+vI.w*.12*vF.x)-.07,q.y-.4)); lg=max(lg,-q.y);
  float ar=min(sg(q,vec2(-.22*abs(vF.y),1.33),vArm.xy),sg(q,vec2(.22*abs(vF.y),1.33),vArm.zw))-.07;
  float d=bd; if(ar<d){ d=ar; part=4.; } if(hd<d){ d=hd; part=1.; } if(hat<d){ d=hat; part=2.; } if(lg<d){ d=lg; part=3.; } return d; }
`;
  const CARD_FS = HEAD + HASH + LAYOUT + AIR + SHADOW + GLOW + LAMPS + COAT + CARD_BODY + `
flat in float vFar; out vec4 o; uniform float uLamp,uA2C;
void main(){
  float part; float d=shape(vQ,part); float fw=max(fwidth(vQ.y),1e-4); float al=clamp(.5-d/fw,0.,1.);
  vec3 lc=vI.x<.5?uLampR:uLampB; vec2 lp=vArm.zw+vec2(0.,-.14); float ld=length(vQ-lp)-.13; float lampA=uLamp*clamp(.5-ld/max(fw,.02),0.,1.)*smoothstep(.0,.25,vF.z);
  al=max(al,lampA); if(al<(uA2C>.5?.06:.5)) discard;
  float w=max(wid(vQ.y),.14); float s=clamp(vQ.x/w,-1.,1.), z=sqrt(1.-s*s); // a cylinder, cream on its front half
  float fr=smoothstep(-.12,.12,s*vF.x+z*vF.y); vec3 back=coat(vI.x)*(.8+.4*vH.z); vec3 a=mix(back,CREAM*(.86+.2*vH.x),fr);
  if(part>.5&&part<1.5){ float t=vH.y; vec3 sk=t<.62?vec3(.72,.42,.28):vec3(.26,.12,.07); a=mix(vec3(.10,.05,.03),sk,smoothstep(-.1,.3,s*vF.x+z*vF.y)); }
  else if(part>1.5&&part<2.5) a=mix(coat(vI.x),a,mix(.35,.85,vFar)); else if(part>2.5&&part<3.5) a=vec3(.03,.022,.02);
  vec3 toE=normalize(vec3(-vRt.z,0.,vRt.x)); vec3 n=normalize(vRt*s+toE*z+vec3(0,.35+(part==2.?.8:0.),0));
  vec3 wp=vP+vRt*vQ.x+vec3(0,vQ.y,0);
  float crowd=smoothstep(.0,1.55,vQ.y); float sh=uSun.y>0.?mix(shade(vP+vec3(0,max(vQ.y,.9),0)+toE*.45,.0015),1.,.18)*mix(.45,1.,crowd):1.;
  float dif=max(0.,dot(n,uSun)*.8+.2); vec3 L=uSunCol*dif*sh+uAmb*(.55+.45*n.y)*mix(.4,1.,crowd)+uSunCol*uSun.y*.06*crowd;
  vec3 v=normalize(uEye-wp); float fres=pow(1.-z*.999,2.); vec3 col=a*L+uSunCol*sh*pow(max(dot(-v,uSun),0.),4.)*fres*.4*(a+.1);
  if(uLamp>0.){ vec3 g=glowAt(wp); col+=a*g*mix(.25,.75,crowd); col+=a*lc*vF.z*smoothstep(.7,.1,distance(vQ,lp))*.5; col=mix(col,lc*(1.6+2.6*smoothstep(.0,-.1,ld))*(1.+.45*vFar),lampA*step(.35,lampA+.0)); }
  o=vec4(fogged(col,wp),uA2C>.5?al:1.);
}`;
  const DEPTH_CARD_FS = HEAD + CARD_BODY + `out vec4 o; void main(){ float p; if(shape(vQ,p)>0.) discard; o=vec4(1); }`;
  const DEPTH_FS = HEAD + `out vec4 o; void main(){ o=vec4(1); }`;

  // ---------------------------------------------------------------- the country they are standing in
  const GROUND_VS = HEAD + `out vec3 vW; uniform mat4 uVP; uniform vec3 uEye2; void main(){ vec2 q=vec2((gl_VertexID==1||gl_VertexID==3)?1.:-1.,gl_VertexID>1?1.:-1.); vW=vec3(q.x*9000.,0.,q.y*9000.-200.); gl_Position=uVP*vec4(vW,1.); }`;
  const COUNTRY = `
// fields and hedges beyond the parade ground. returns hedge darkness and field tint
vec2 fields(vec2 p){ vec2 q=p/vec2(210.,170.); q+=.35*vec2(vn(q*.7),vn(q*.7+9.)); q=mat2(.96,.28,-.28,.96)*q; q.x+=.5*mod(floor(q.y),2.); vec2 i=floor(q),f=fract(q); vec2 e=min(f,1.-f)*vec2(210.,170.); float d=min(e.x,e.y); return vec2(d,h21(i)); }
`;
  const GROUND_FS = HEAD + HASH + LAYOUT + AIR + SHADOW + GLOW + COUNTRY + `
in vec3 vW; out vec4 o; uniform float uLamp,uClock,uTramp;
void main(){
  vec3 p=vW; vec2 g=p.xz; float L=distance(uEye,p); vec3 v=(uEye-p)/L; float near=1.-smoothstep(12.,70.,L), mid=1.-smoothstep(60.,500.,L);
  vec2 e=vec2(.05,0); float n1=0.; vec2 dn=vec2(0.);
  if(near>0.){ vec2 q=g*3.1; float a=vn(q)+.5*vn(q*2.7)+.25*vn(q*7.), b=vn(q+e*3.1)+.5*vn((q+e*3.1)*2.7)+.25*vn((q+e*3.1)*7.), c=vn(q+e.yx*3.1)+.5*vn((q+e.yx*3.1)*2.7)+.25*vn((q+e.yx*3.1)*7.); dn+=vec2(a-b,a-c)*near*.55; }
  { vec2 q=g*.35; float a=vn(q),b=vn(q+vec2(.1,0)),c=vn(q+vec2(0,.1)); dn+=vec2(a-b,a-c)*mid*.8; }
  vec3 n=normalize(vec3(dn.x,1.,dn.y));
  float d=-p.z; vec2 uv=latticeUV(p); float halfw=mix(.5,.5+20./400.,1.-uMix); 
  float inside=smoothstep(.0,.012,uv.y)*smoothstep(1.,.99,uv.y)*(1.-smoothstep(halfw-.004,halfw+.006,abs(uv.x-.5)));
  float gapw=17.*(1.-uMix); inside*=smoothstep(gapw-1.,gapw+1.5,abs(p.x)+uMix*5.);
  vec3 al=vec3(.83,.86,.93); al*=.94+.08*fbm(g*.06);
  al=mix(al,vec3(.40,.35,.37),inside*uTramp*(.35+.6*vn(g*2.3)));       // trodden snow
  vec2 fl=fields(g); float out1=smoothstep(8.,60.,max(max(abs(p.x)-360.,d-500.),-d-90.)); 
  float hedge=smoothstep(5.,1.5,fl.x+2.*vn(g*.12))*out1; float wood=smoothstep(.62,.68,fbm(g*.0016+4.))*smoothstep(250.,500.,max(abs(p.x)-300.,d-400.));
  al*=mix(1.,.86+.2*fl.y,out1); float furrow=.5+.5*sin(dot(g,fl.y<.5?vec2(.9,.3):vec2(.2,1.))*.9); al*=1.-.10*out1*furrow*mid*step(.35,fl.y);
  al=mix(al,vec3(.045,.045,.055)*(.7+.9*vn(g*.35)),max(hedge*.92,wood*(.75+.25*vn(g*.05))));
  float sh=uSun.y>0.?shade(p,.0004):1.; float ndl=max(dot(n,uSun),0.);
  sh*=mix(1.,.55+.45*smoothstep(.62,.40,fbm(g*.0021+vec2(uClock*.012,0.))),out1*step(.2,uSun.y)); float ao=1.-inside*mix(.38,.66,smoothstep(60.,250.,uEye.y)); vec3 col=al*(uSunCol*ndl*sh*1.15*mix(1.,ao,.6)+uAmb*ao*(1.+.25*(1.-uNightK)));
  vec2 gg=g*34.; vec2 gi=floor(gg); vec4 hh=h24(gi); float gl=step(.982,hh.x)*pow(max(dot(normalize(vec3(hh.yz-.5,.55).xzy),normalize(uSun+v)),0.),26.)*smoothstep(26.,4.,L); col+=uSunCol*gl*sh*5.; // glitter
  col+=al*uSunCol*sh*.12*pow(max(dot(-v,uSun),0.),6.);
  if(uLamp>0.){ vec3 lg=glowAt(p); lg=lg*lg/(lg+.55); col+=al*lg*.62; col+=al*texture(uGlow,clamp(uv,.02,.98),4.).rgb*exp(-length(max(abs(uv-.5)-.5,0.))*22.)*.22; }
  o=vec4(fogged(col,p),1.);
}`;
  const SKY_FS = HEAD + HASH + AIR + `
in vec2 vUv; out vec4 o; uniform mat4 uIVP; uniform float uClock; uniform vec3 uMoon;
float ridge(float a,float s,float f){ return s*(.45*vn(vec2(a*f,s*91.))+.3*vn(vec2(a*f*2.7,3.))+.12*vn(vec2(a*f*9.,5.))); }
void main(){
  vec4 a=uIVP*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(a.xyz/a.w-uEye); vec3 col=airCol(rd); float sd=max(dot(rd,uSun),0.);
  col+=uSunCol*(pow(sd,900.)*22.+pow(sd,60.)*.28+pow(sd,8.)*.10)*(1.-uNightK);
  if(rd.y>.0){ vec2 q=rd.xz/(rd.y+.14); float w=fbm(q*vec2(1.1,2.4)+uClock*.006); float cl=smoothstep(.44,.80,fbm(q*vec2(.8,1.9)+w*1.3+uClock*.004)+.12*w); float th=fbm(q*vec2(.8,1.9)+w*1.3+uSun.xz*.12+uClock*.004);
    vec3 lit=mix(uHor*.95,uHorSun*1.15+uSunCol*.08,pow(sd,2.)*.7+.3*smoothstep(.7,.35,th)); col=mix(col,lit,cl*.78*smoothstep(.0,.16,rd.y));
    if(uNightK>.01){ vec3 r3=rd*210.; vec2 sq=vec2(atan(rd.x,rd.z)*110.,rd.y*150.); vec4 h=h24(floor(sq)); float st=step(.955,h.x)*smoothstep(.32,.0,length(fract(sq)-.5-(h.yz-.5)*.5)); col+=uNightK*(1.-cl)*st*vec3(.8,.9,1.2)*(.25+h.w*h.w*1.8)*(.7+.3*sin(uClock*3.+h.w*50.)); float md=dot(rd,uMoon); col+=uNightK*(smoothstep(.99965,.99975,md)*vec3(2.2,2.1,1.8)*(.75+.3*vn(rd.xy*140.))+pow(max(md,0.),160.)*vec3(.10,.13,.2)); } }
  // three ridges of hills, painted flat, paler as they go back
  float az=atan(rd.x,-rd.z); float el=rd.y+uEye.y*.00002; vec3 hz=airCol(vec3(rd.x,.03,rd.z));
  float r3=ridge(az,.085,3.),r2=ridge(az+2.,.055,5.),r1=ridge(az+5.,.03,9.)+.004*vn(vec2(az*160.,1.))+.003*vn(vec2(az*420.,2.));
  vec3 dk=uZen*.5+uAmb*.10; if(el<r3) col=mix(hz,dk,.24); if(el<r2) col=mix(hz,dk,.42); if(el<r1) col=mix(hz,dk,.66); if(rd.y<0.) col=hz;
  o=vec4(col,1.);
}`;
  // trees: cards, with a second sheared copy lying on the snow for the shadow
  const TREE_VS = HEAD + `layout(location=0) in vec4 aT; layout(location=1) in float aK; out vec2 vQ; out vec3 vW; flat out float vK; flat out vec2 vS; uniform mat4 uVP; uniform vec3 uEye2,uSun2; uniform float uFlat;
void main(){ int v=gl_VertexID; vec2 q=vec2(v==1||v==3?1.:0.,v>1?1.:0.); vQ=vec2(q.x*2.-1.,q.y); vec3 b=vec3(aT.x,0.,aT.y); vec2 f=normalize(uEye2.xz-b.xz); vec3 r=vec3(f.y,0,-f.x); vec3 p;
  if(uFlat>.5){ vec2 s=-uSun2.xz/max(uSun2.y,.06); vec2 pr=normalize(vec2(s.y,-s.x)); p=b+vec3(pr.x,0.,pr.y)*vQ.x*aT.w+vec3(s.x,0.,s.y)*aT.z*q.y; p.y=.05; } else p=b+r*vQ.x*aT.w+vec3(0,aT.z*q.y,0);
  vW=p; vK=aK; vS=vec2(dot(r.xz,uSun2.xz),dot(vec2(f.x,f.y),uSun2.xz)); gl_Position=uVP*vec4(p,1.); }`;
  const TREE_FS = HEAD + HASH + AIR + `in vec2 vQ; in vec3 vW; flat in float vK; flat in vec2 vS; out vec4 o; uniform float uFlat;
void main(){ float y=vQ.y,x=vQ.x; float a; vec3 c; float sd=fract(vK*13.7)*50.;
  if(vK<.5){ float t=1.-y; float saw=fract(y*7.+sd+.12*sin(x*9.)); float w=t*(.55+.45*saw)*(.9+.25*vn(vec2(y*22.,x*3.+sd))); a=smoothstep(.03,-.03,abs(x)-w); if(y<.06) a=step(abs(x),.07); float snow=smoothstep(.35,.0,saw+.35*vn(vec2(x*8.+sd,y*26.))-.1); c=mix(vec3(.018,.032,.030),vec3(.75,.8,.9),snow*.85); }
  else { float r=length(vec2(x*1.05,(y-.62)*2.5)); float n=vn(vec2(x*9.+sd,y*15.))*.6+vn(vec2(x*24.+sd,y*40.))*.4; a=smoothstep(.95,.35,r+n*.55)*step(.33,n+.25*(1.-r)); a=max(a,step(abs(x),.05*(1.2-y))*step(y,.7)); c=mix(vec3(.05,.036,.032),vec3(.5,.5,.56),step(.72,n)*.5); }
  if(a<.5) discard; if(uFlat>.5){ o=vec4(0.,0.,0.,.0); float L=distance(uEye,vW); float k=mix(.42,.9,1.-exp(-L*uFog*.7)); o=vec4(vec3(k),1.); return; }
  float s=clamp(x*vS.x+.5*vS.y+.35,0.,1.); vec3 col=c*(uSunCol*s+uAmb*(.6+.5*y)); o=vec4(fogged(col,vW),1.); }`;
  // houses, church, sausage balloons
  const PROP_VS = HEAD + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; uniform mat4 uVP; uniform float uClock; uniform vec4 uBall; centroid out vec3 vW,vN; centroid out vec4 vC; void main(){ vec3 p=aP; if(aC.a>4.5){ float c=cos(uBall.w),s=sin(uBall.w); p.yz=mat2(c,s,-s,c)*p.yz; p+=uBall.xyz; } if(aC.a>1.5&&aC.a<4.){ float i=aC.a; p.x+=6.*sin(uClock*.11+i*3.); p.y+=4.*sin(uClock*.17+i*5.); } vW=p; vN=aN; vC=aC; gl_Position=uVP*vec4(p,1.); }`;
  const PROP_FS = HEAD + HASH + AIR + `centroid in vec3 vW,vN; centroid in vec4 vC; out vec4 o; void main(){ vec3 n=normalize(vN+1e-5); vec3 a=vC.rgb; vec3 col=a*(uSunCol*max(dot(n,uSun)*.85+.15,0.)+uAmb*(.75+.35*n.y)+uSunCol*uSun.y*.10*max(-n.y,0.)); if(vC.a>.5&&vC.a<1.5){ vec2 q=vec2((abs(n.x)>.5?vW.z:vW.x)*.42,vW.y*.42); vec2 f=fract(q)-.5; if(abs(f.x)<.16&&abs(f.y)<.22&&vW.y<9.) col=mix(col*.35,vec3(2.6,1.35,.42)*(.4+h21(floor(q))),uNightK*step(.35,h21(floor(q)+3.))); } o=vec4(fogged(col,vW),1.); }`;
  // breath, kicked-up powder: soft cards attached to men
  const PUFF_VS = HEAD + HASH + LAYOUT + POSE + `uniform sampler2D uIds; uniform mat4 uVP; uniform vec3 uRt,uUpv; uniform float uKind; out vec2 vQ; out float vA; out vec3 vW;
void main(){ int v=gl_VertexID&3,k=gl_VertexID>>2; vec2 q=vec2(v&1,v>>1)*2.-1.; float id=texelFetch(uIds,ivec2(k%512,k/512),0).r; vec2 c=vec2(mod(id,N.x),floor(id/N.x+.0001)); Man m=man(c); vQ=q; vec3 f=vec3(sin(m.yaw),0,cos(m.yaw)); vec3 p; float sz;
  if(uKind<.5){ float t=uClock*.42+m.h.x*7.; float a=fract(t); float hd=m.yaw+m.head.z; f=vec3(sin(hd),0,cos(hd)); p=m.p+vec3(0,1.5+m.hop,0)+f*(.2+.55*a*(1.6-a))+vec3(.12*a+.05*sin(t*7.),.16*a*a,.0); sz=.05+.24*a; vA=(.17+.25*m.mouth)*smoothstep(0.,.12,a)*(1.-a)*(1.-a); }
  else { float t=uBeat*.5+m.h.x*3.; float a=fract(t); float vx; manPos(c,m.h,vx); p=m.p+vec3(-sign(vx)*(.3+1.4*a)+(m.h.y-.5)*.5,.05+.75*a*(1.2-a*.6)+m.h.z*.2,(m.h.w-.5)*.8); sz=uKind<1.5?.12+.55*a:1.4+2.6*a; vA=(uKind<1.5?.30:.13)*m.walk*smoothstep(0.,.1,a)*(1.-a); if(uKind>1.5) p.y+=.8*a; }
  p+=(uRt*q.x+uUpv*q.y)*sz; vW=p; gl_Position=uVP*vec4(p,1.); }`;
  const PUFF_FS = HEAD + HASH + AIR + `in vec2 vQ; in float vA; in vec3 vW; out vec4 o; uniform vec3 uLampAvg; void main(){ float r=length(vQ); float a=vA*smoothstep(1.,.1,r)*(.65+.7*vn(vQ*2.3+vW.xy*2.)); if(a<.003) discard; vec3 v=normalize(vW-uEye); vec3 c=uAmb*1.15+uSunCol*(.24+.5*pow(max(dot(v,uSun),0.),5.))+uLampAvg; o=vec4(c*a,a); }`;
  const FLAKE_VS = HEAD + HASH + `uniform mat4 uVP; uniform vec3 uEye2; uniform float uClock,uPx,uFall; out float vA; void main(){ float i=float(gl_VertexID); vec3 h=vec3(h11(i+.5),h11(i+77.7),h11(i+191.3)); vec3 B=vec3(26.,15.,26.); vec3 p=h*B; p.y-=uClock*(.55+.5*h.x)*uFall; p.x+=uClock*.35+.4*sin(uClock*.7+i); p.z+=.4*cos(uClock*.6+i*1.3); p=mod(p-uEye2+B*.5,B)-B*.5+uEye2; if(p.y<.02) p.y=-9.; vec4 q=uVP*vec4(p,1.); gl_Position=q; gl_PointSize=clamp(uPx*.013*(.6+h.y)/q.w,1.,34.); vA=smoothstep(.25,1.6,q.w)*(1.-smoothstep(9.,13.,q.w))*min(1.,uPx*.013/q.w/1.2); }`;
  const FLAKE_FS = HEAD + AIR + `in float vA; out vec4 o; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.2,r)*vA*.6; if(a<.004) discard; o=vec4((uAmb*1.5+uSunCol*.28)*a,a); }`;

  // ---------------------------------------------------------------- darkroom
  const DOWN_FS = HEAD + `in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uFirst; void main(){ vec3 s=vec3(0); float w=0.; for(int i=0;i<4;i++){ vec2 d=(vec2(i&1,i>>1)*2.-1.)*uPx*.75; vec3 c=texture(uT,vUv+d).rgb; c=min(c,vec3(24.)); float k=uFirst>.5?1./(1.+max(c.r,max(c.g,c.b))):1.; s+=c*k; w+=k; } s/=w; if(uFirst>.5){ float l=max(s.r,max(s.g,s.b)); s*=smoothstep(.75,2.2,l); } o=vec4(s,1.); }`;
  const UP_FS = HEAD + `in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uK; void main(){ vec3 s=vec3(0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float w=(2.-abs(float(x)))*(2.-abs(float(y)))/16.; s+=w*texture(uT,vUv+vec2(x,y)*uPx).rgb; } o=vec4(s*uK,1.); }`;
  // depth of field at half size: colour in rgb, signed blur radius in alpha
  const COC_FS = HEAD + `in vec2 vUv; out vec4 o; uniform sampler2D uT,uD; uniform vec2 uNF; uniform vec3 uLens; void main(){ float z=texture(uD,vUv).r; float n=uNF.x,f=uNF.y; float d=n*f/(f-z*(f-n)); float c=uLens.y*(d-uLens.x)/d; o=vec4(min(texture(uT,vUv).rgb,vec3(30.)),clamp(c,-uLens.z,uLens.z)); }`;
  const BOKEH_FS = HEAD + `in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uMax;
void main(){ vec4 c=texture(uT,vUv); vec3 s=c.rgb; float w=1.; float a=0.; float r=1.; const float GA=2.39996; float jit=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))))*6.28; for(int i=1;i<44;i++){ a=float(i)*GA+jit; r=sqrt(float(i)/44.)*uMax; vec4 t=texture(uT,vUv+vec2(cos(a),sin(a))*r*uPx); float cc=abs(t.a); if(t.a>c.a) cc=min(cc,abs(c.a)*2.); float k=smoothstep(r-.7,r+.7,cc); float lum=1.+max(0.,dot(t.rgb,vec3(.33))-1.)*.35; s+=mix(s/w,t.rgb,k)*lum; w+=lum; } o=vec4(s/w,abs(c.a)); }`;
  const POST_FS = HEAD + HASH + `in vec2 vUv; out vec4 o; uniform sampler2D uT,uBloom,uDof; uniform float uDofOn,uExp,uClock,uNightK,uFade,uBloomK,uFlash; uniform vec2 uRes;
vec3 film(vec3 x){ x=max(vec3(0),x-.0025); return (x*(6.2*x+.5))/(x*(6.2*x+1.7)+.06); }
void main(){ vec2 uv=vUv; vec2 q=uv-.5; vec3 c=texture(uT,uv).rgb; if(uDofOn>.5){ vec4 b=texture(uDof,uv); c=mix(c,b.rgb,smoothstep(.6,2.0,b.a)); }
  c+=texture(uBloom,uv).rgb*uBloomK; c*=uExp; float vg=1.-dot(q,q)*vec2(.62,.62).x; c*=vg*vg;
  // split tone: plum in the shadows, straw in the lights
  float l=dot(c,vec3(.25,.6,.15)); c=mix(c,c*vec3(1.05,1.,.93),smoothstep(.2,1.4,l)); c+=vec3(.008,.002,.010)*(1.-smoothstep(0.,.4,l))*(1.-uNightK*.7); c+=uFlash;
  c=film(c*.62); 
  // starch grain
  vec2 g=floor(gl_FragCoord.xy/1.5)+floor(fract(uClock*.0)*999.); vec4 h=h24(g+floor(mod(uClock*18.,64.))*17.); vec3 gr=(h.xyz-.5); gr=mix(vec3(gr.x),gr,.45); float lum=dot(c,vec3(.3,.6,.1)); c+=gr*.055*(.25+sqrt(max(lum,0.))*(1.-lum*.6));
  o=vec4(c*uFade,1.); }`;

  return { FULL_VS, STATE_FS, GLOWSRC_FS, BLUR_FS, PIC_FS, MESH_VS, MESH_FS, CARD_VS, CARD_FS, DEPTH_CARD_FS, DEPTH_FS, GROUND_VS, GROUND_FS, SKY_FS, TREE_VS, TREE_FS, PROP_VS, PROP_FS, PUFF_VS, PUFF_FS, FLAKE_VS, FLAKE_FS, DOWN_FS, UP_FS, COC_FS, BOKEH_FS, POST_FS };
})();
