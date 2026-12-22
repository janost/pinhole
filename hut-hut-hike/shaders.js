'use strict';
const COMMON = `
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow; precision highp sampler2DArray;
uniform mat4 uVP, uSM;
uniform vec3 uEye, uFwd, uRight, uSun;
uniform vec4 uView;      // half width px, half height px, focal px, time
uniform vec2 uZ;         // depth mapping a + b / dist
uniform float uShK;      // metres to shadow map units
uniform vec3 uS[44];     // two seasons, 22 vec3 each
uniform vec4 uFront;     // season front: centre xz, radius, global mix
uniform vec4 uTopC;      // top-down map: centre xz, half size, frame plane distance
uniform vec4 uWind;      // xz sway, gust, night-lamp level
uniform sampler2DShadow uShadow;
uniform sampler2D uTop;
#define ZEN 0
#define HOR 1
#define CLD 2
#define CLL 3
#define GLI 4
#define GMI 5
#define GDK 6
#define GAC 7
#define WAT 8
#define WAL 9
#define HAZ 10
#define SUNC 11
#define SHA 12
#define LFA 13
#define LFB 14
#define BRK 15
#define ROK 16
#define ROL 17
#define F0 18  // snow, wheat, leaf
#define F1 19  // night, fog, shadow
#define F2 20  // stars, cloud, reed
#define F3 21  // flower, lamps
vec3 S(int s, int k){ return uS[s*22+k]; }
uint pcg(uint v){ uint s=v*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; }
float h1(uint n){ return float(pcg(n))*2.3283064e-10; }
uint hi(ivec2 p){ return pcg(uint(p.x)*1597334677u ^ pcg(uint(p.y)*3812015801u)); }
float hf(ivec2 p){ return float(hi(p))*2.3283064e-10; }
float vn(vec2 p){ vec2 f=floor(p); ivec2 i=ivec2(f); f=p-f; f=f*f*(3.-2.*f);
  return mix(mix(hf(i),hf(i+ivec2(1,0)),f.x),mix(hf(i+ivec2(0,1)),hf(i+ivec2(1,1)),f.x),f.y); }
const float WATER=-8.;
float h0(vec2 p){ float x=p.x,z=p.y;
  return 8.5*sin(x*.011+1.3+1.2*sin(z*.007)) + 6.5*sin(z*.013+.7+1.4*sin(x*.006+2.))
   + 3.*sin((x+z)*.027+1.1*sin(z*.019)) + 1.*sin(x*.061+2.1)*sin(z*.053+.4)
   + 12.*sin(x*.0031+.5)*sin(z*.0027+1.9); }
float ht(vec2 p){ return max(h0(p),WATER); }
vec3 gnorm(vec2 p,float h){ float e=.7; return normalize(vec3(h-ht(p+vec2(e,0)),e,h-ht(p+vec2(0,e)))); }
// Which season has reached this spot; pop is 0..1 while the front passes.
int season(vec2 p,float r,out float pop){ float d=uFront.z-length(p-uFront.xy)-r*26.; pop=smoothstep(0.,14.,d); return d>0.?1:0; }
int seasonG(float r){ return r<uFront.w?1:0; }
vec4 topMap(vec2 p){ vec2 u=(p-uTopC.xy)/uTopC.z*.5+.5; if(any(lessThan(u,vec2(0.)))||any(greaterThan(u,vec2(1.)))) return vec4(0.); return textureLod(uTop,u,0.); }
float shadowAt(vec3 p){ vec3 s=(uSM*vec4(p,1.)).xyz; vec3 q=s*.5+.5; vec2 e=min(q.xy,1.-q.xy); float k=smoothstep(0.,.06,min(e.x,e.y)); if(k<=0.) return 1.;
  float r=.0007; q.z-=.0012; return mix(1.,.25*(texture(uShadow,q+vec3(r,r,0))+texture(uShadow,q+vec3(-r,r,0))+texture(uShadow,q+vec3(r,-r,0))+texture(uShadow,q+vec3(-r,-r,0))),k); }
vec3 lightIt(vec3 base,vec3 n,vec3 p,int s,float glow){
  float lit=smoothstep(-.15,.6,dot(n,uSun)); float st=S(s,F1).z;
  lit*=mix(1.,shadowAt(p+n*.12),mix(.55,1.,st)); lit=mix(.55+.45*lit,lit,st);
  vec3 c=base*mix(S(s,SHA),S(s,SUNC),lit); c*=.93+.07*n.y;
  glow*=mix(.12,1.,S(s,F1).x); return c+glow*vec3(1.,.55,.2)*(.35+base*.9); }
float skyBand(vec3 d){ return pow(clamp(d.y*2.3+.02,0.,1.),.62); }
vec3 hazeCol(vec3 d,int s){ return mix(S(s,HAZ),S(s,HOR),.35); }
vec3 fogged(vec3 c,vec3 p,int s){ float d=length(p-uEye); float f=1.-exp(-d*S(s,F1).y-pow(d*S(s,F1).y*.55,2.)); return mix(c,hazeCol(p-uEye,s),clamp(f,0.,1.)*.94); }

// The painted ground. kind: 0 plain, 1 standing corn, 2 water, 3 hedge
vec3 ground(vec2 p,float h,int s,out float kind){
  vec2 q=p*.0085+.4*vec2(vn(p*.011),vn(p*.011+37.)); vec2 qi=floor(q); float fh=hf(ivec2(qi)+77); vec2 ff=abs(q-qi-.5); float edge=max(ff.x,ff.y);
  float n=vn(p*.038)*.55+vn(p*.16)*.45; vec3 f0=S(s,F0);
  vec3 c=mix(S(s,GMI),S(s,GLI),smoothstep(.3,.72,n+(fh-.5)*.7*(1.-f0.x*.7)));
  c=mix(c,S(s,GDK),smoothstep(.62,.95,vn(p*.06+90.)+(.5-fh)*.35)*(.55-.25*f0.x));
  kind=0.;
  float ac=mix(.74,.87,f0.y); if(fh>ac&&f0.x<.5) c=mix(c,S(s,GAC),.75);
  if(f0.y>0.&&fh<=ac*mix(.4,1.,f0.y)) kind=1.;
  if(edge>.475){ c=mix(c,mix(S(s,GDK),S(s,BRK),.4),.55); if(edge>.485) kind=3.; }
  float wet=h-WATER; if(wet<1.4){ c=mix(mix(S(s,GDK),S(s,BRK),.3),c,smoothstep(-.1,1.4,wet)); if(kind==1.) kind=0.; }
  if(h<WATER){ kind=2.; float w=vn(p*vec2(.05,.13))*.6+vn(p*vec2(.21,.4))*.4; c=mix(S(s,WAT),S(s,WAL),smoothstep(.35,.8,w)); c=mix(c,S(s,WAT)*.72,smoothstep(0.,3.,WATER-h)*.45); }
  return c; }
`;

// Turns a world-space segment into a camera-facing ribbon. Everything visible except the sky fill goes through here.
const STROKE_VS = `
out vec2 vUV; flat out vec4 vCol; flat out vec4 vMisc; // rgb+emissive ; layer, actor, relief, streak
const vec2 QUAD[4]=vec2[4](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1));
#define KILL { gl_Position=vec4(2.,2.,2.,1.); vUV=vec2(0.); vCol=vec4(0.); vMisc=vec4(0.); return; }
bool emit(vec3 P,vec3 T,float w,float bias,float minPx,float maxPx,float seed){
  vec2 c=QUAD[gl_VertexID&3]; vUV=c*.5+.5; if(fract(seed*91.7)>.5) vUV.y=1.-vUV.y;
#ifdef SHADOW
  vec3 a=(uSM*vec4(P-T,1.)).xyz, b=(uSM*vec4(P+T,1.)).xyz; vec2 d=b.xy-a.xy; float L=length(d); vec2 dir=L>1e-6?d/L:vec2(1,0); float hw=w*uShK;
  gl_Position=vec4(mix(a,b,c.x*.5+.5)+vec3(vec2(-dir.y,dir.x)*c.y*hw,0.),1.); return true;
#else
  vec4 a=uVP*vec4(P-T,1.), b=uVP*vec4(P+T,1.);
  if(a.w<.7||b.w<.7) return false;
  vec2 sa=a.xy/a.w*uView.xy, sb=b.xy/b.w*uView.xy, d=sb-sa; float L=length(d); vec2 dir=L>.01?d/L:vec2(1,0);
  float wa=.5*(a.w+b.w), wp=clamp(w*uView.z/wa,minPx,maxPx), ext=max(wp*1.05-L*.5,0.)+wp*.3;
  vec2 pos=mix(sa,sb,c.x*.5+.5)+dir*c.x*ext+vec2(-dir.y,dir.x)*c.y*wp;
  vec2 mid=abs(sa+sb)*.5-uView.xy; if(max(mid.x,mid.y)>L*.5+ext+wp) return false;
  float dist=max(.55,mix(a.w,b.w,c.x*.5+.5)-bias-wa*.0012);
  gl_Position=vec4(pos/uView.xy,uZ.x+uZ.y/dist,1.); return true;
#endif
}
`;

const STROKE_FS = `
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uBrush;
in vec2 vUV; flat in vec4 vCol; flat in vec4 vMisc;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){
#ifdef SHADOW
  o0=vec4(1.); o1=vec4(1.);
#else
  vec4 b=texture(uBrush,vec3(vUV,vMisc.x));
  b.r=clamp((b.r-.42)/max(fwidth(b.r)*1.4,.04)+.5,0.,1.); if(b.r<.06) discard;
  vec3 c=vCol.rgb*(1.+(b.b-.5)*vMisc.w)+(b.b-.5)*vMisc.w*.12;
  o0=vec4(c,b.r); o1=vec4(mix(.5,b.g,vMisc.z),vMisc.y,vCol.a,1.);
#endif
}`;

// Houses (instance attributes, moved by a per-house texture) and every loose stroke the simulation writes.
const HOUSE_XF = `
uniform sampler2D uHouse;
struct HX{ vec4 a,b,c,d,e; };
HX hx(int id){ HX h; h.a=texelFetch(uHouse,ivec2(0,id),0); h.b=texelFetch(uHouse,ivec2(1,id),0); h.c=texelFetch(uHouse,ivec2(2,id),0); h.d=texelFetch(uHouse,ivec2(3,id),0); h.e=texelFetch(uHouse,ivec2(4,id),0); return h; }
vec3 qr(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
vec3 spin(vec3 p,vec3 hub,float a){ float c=cos(a),s=sin(a); p-=hub; p.xy=mat2(c,s,-s,c)*p.xy; return p+hub; }
vec3 housePt(vec3 p,int part,HX h){
  if(part==1) p=spin(p,h.e.xyz,h.c.z); else if(part==2) p=spin(p,vec3(h.e.x,h.e.y,p.z),h.d.x); else if(part==3) p=spin(p,vec3(h.e.x,h.e.y,p.z),h.d.y);
  float sq=h.a.w; p.y*=sq; p.xz*=1.+(1.-sq)*.45;
  float y=max(p.y,0.); p.xz+=h.c.xy*(y*y*.012+y*.06); p.y-=dot(h.c.xy,h.c.xy)*y*.02;
  return qr(h.b,p)+h.a.xyz; }
vec3 houseDir(vec3 v,vec3 p,int part,HX h){
  float y=max(p.y,0.); if(part==1) v=spin(v,vec3(0.),h.c.z); else if(part==2) v=spin(v,vec3(0.),p.z>0.?h.d.x:h.d.x); else if(part==3) v=spin(v,vec3(0.),h.d.y);
  v.xz+=h.c.xy*v.y*(y*.024+.06); return qr(h.b,v); }
`;

const ACTOR_VS = COMMON + STROKE_VS + HOUSE_XF + `
layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 a2; layout(location=3) in vec4 a3;
void main(){
  int mp=int(a2.w+.5), mat=mp&15, part=mp>>4; float seed=a1.w, w=a0.w; vec3 P=a0.xyz,T=a1.xyz,N=a2.xyz; float lamp=0.; vec4 extra=vec4(0.);
  if(w<=0.) KILL
  if(a3.w>=0.){ HX h=hx(int(a3.w+.5)); vec3 lp=P; P=housePt(lp,part,h); T=houseDir(T,lp,part,h); N=houseDir(N,lp,part,h); lamp=h.c.w; extra=h.d; }
#ifdef SHADOW
  if(mat==5||mat==7||mat==10) KILL
  if(!emit(P,T,w,0.,0.,1e3,seed)) KILL
  vCol=vec4(1.); vMisc=vec4(0.);
#else
  vec3 tv=uEye-P; float dist=length(tv); tv/=dist; if(part==1&&dot(N,tv)<0.) N=-N;
  if(mat!=5&&mat!=7&&mat!=8&&mat!=3&&mat!=6&&mat!=11&&dot(N,tv)<-.02) KILL
  float pop; int s=season(P.xz,fract(seed*7.31),pop); vec3 f0=S(s,F0),f1=S(s,F1);
  vec3 base=a3.rgb; float em=0., keep=1., relief=1., streak=.34, bias=.16+.22*fract(seed*13.7), maxPx=90., minPx=.75, actor=1.;
  float px=w*uView.z/dist; keep=clamp(px/1.5,.16,1.);
  if(mat!=2&&mat!=5&&mat!=7&&mat!=8&&mat!=6&&mat!=10){ if(fract(seed*57.31)>keep) KILL w*=1./sqrt(keep); T*=mix(1.25,1.,keep); }
  if(mat==4){ if(f0.x<.05||fract(seed*31.1)>f0.x+.1) KILL base=vec3(.97,.97,.94); base=mix(base,S(s,GLI),.5); bias+=.12; }
  if(mat==1){ float sn=f0.x*smoothstep(.1,.5,N.y); float cover=sn*(1.-extra.w); if(fract(seed*23.7)<cover*.97){ base=mix(S(s,GLI),S(s,GMI),fract(seed*41.)*.8); relief=1.1; streak=.16; } else if(f0.x>.05) base*=.8; }
  if(mat==3){ float t=uView.w*6.+P.x*1.3+P.z*1.7+a0.y*2.; T+=vec3(sin(t)*.4,cos(t*1.3)*.1,cos(t*.9)*.4)*length(T); P+=vec3(sin(t),.3*cos(t),cos(t*.8))*.12; }
  vec3 c;
  if(mat==2){ float id=a3.r; float on=step(fract(id*7.13+.1),lamp*.92); vec3 dk=mix(vec3(.16,.19,.21),S(s,ZEN)*.55,.45); float fl=.92+.08*sin(uView.w*(5.+id*6.)+id*50.);
    vec3 wm=mix(vec3(1.,.66,.24),vec3(1.,.86,.48),fract(seed*17.))*fl; float nite=max(f1.x,.35*on); c=mix(lightIt(dk+.05*fract(seed*5.),N,P,s,0.),wm,on*mix(.55,1.,nite)); em=on*mix(.25,1.,f1.x); bias+=.05; }
  else if(mat==5){ float l=clamp(dot(N,uSun)*.5+.5,0.,1.); c=base*mix(S(s,SHA),S(s,SUNC),l); c=mix(c,S(s,HAZ),.35); streak=.18; relief=.8; bias=0.; actor=1.; maxPx=46.; }
  else if(mat==7){ float k; actor=0.; c=ground(P.xz,h0(P.xz),s,k); if(k==2.){ c=mix(c,S(s,WAL),base.r>.5?.8:.0); c*=base.r>.5?1.06:.8; } else if(base.r>.5) c=mix(c,S(s,GLI),.5)*1.05; else c=mix(c*S(s,SHA),S(s,GDK),.35+.35*f0.y); c=lightIt(c,vec3(0,1,0),P,s,topMap(P.xz).b); bias=.35; relief=.7; }
  else if(mat==10){ float on=max(f1.x,lamp*.6); c=mix(base*.7,base*1.05,on); em=on; }
  else if(mat==11){ c=base; }
  else { if(mat==8) N=normalize(tv+uSun*.6); float g=topMap(P.xz).b*smoothstep(9.,0.,P.y-ht(P.xz))*.55; c=lightIt(base,N,P,s,g); }
  c=fogged(c,P,s);
  if(!emit(P,T,w,bias,minPx,maxPx,seed)) KILL
  actor*=1.-smoothstep(uTopC.w*.93,uTopC.w,dist);
  vCol=vec4(c,em); vMisc=vec4(mat==5?3.+4.*floor(fract(seed*3.3)*3.):floor(fract(seed*3.3)*12.),actor,relief,streak);
#endif
}`;

// Underpaint for the houses.
const SOLID_VS = COMMON + HOUSE_XF + `
layout(location=0) in vec3 a0; layout(location=1) in vec3 a1; layout(location=2) in vec3 a2; layout(location=3) in vec2 a3;
flat out vec4 vCol; flat out float vAct;
void main(){ int mp=int(a3.x+.5), mat=mp&15, part=mp>>4; HX h=hx(int(a3.y+.5)); vec3 P=housePt(a0,part,h);
#ifdef SHADOW
  gl_Position=uSM*vec4(P,1.); vCol=vec4(1.); vAct=0.;
#else
  vec3 N=houseDir(a1,a0,part,h); float pop; int s=season(h.a.xz,.5,pop); vec3 f0=S(s,F0); vec3 base=a2; float em=0.; vec3 c;
  if(mat==1&&f0.x>.5&&h.d.w<.6) base=mix(S(s,GMI),S(s,GDK),.3);
  if(mat==2){ float on=step(fract(a2.r*7.13+.1),h.c.w*.92); c=mix(lightIt(vec3(.13,.15,.17),N,P,s,0.),vec3(1.,.7,.28),on*mix(.5,1.,S(s,F1).x)); em=on*S(s,F1).x; }
  else c=lightIt(base*.86,N,P,s,topMap(P.xz).b*smoothstep(8.,0.,a0.y)*.5);
  c=fogged(c,P,s); vCol=vec4(c,em); float d=length(P-uEye); vAct=1.-smoothstep(uTopC.w*.93,uTopC.w,d);
  gl_Position=uVP*vec4(P,1.);
#endif
}`;
const solidFs = flat => `
precision highp float; ${flat} in vec4 vCol; flat in float vAct;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){ o0=vec4(vCol.rgb,1.); o1=vec4(.42,vAct,vCol.a,1.); }`;
const SOLID_FS = solidFs('flat'), SKY_FS = solidFs('');

// Land mesh: rings round the eye, only there to fill gaps and hide what is behind the hills.
const LAND_VS = COMMON + `
layout(location=0) in vec2 a0; flat out vec4 vCol; flat out float vAct;
void main(){ vec2 p=uEye.xz+a0; float h=h0(p); float pop; int s=season(p,.5,pop); float k; vec3 c=ground(p,h,s,k); float y=max(h,WATER); float g=length(a0);
  c=lightIt(c,gnorm(p,y),vec3(p.x,y,p.y),s,topMap(p).b); vec4 tm=topMap(p); c*=1.-.35*tm.g; vec3 P=vec3(p.x,y-.06-g*.0022,p.y); vCol=vec4(fogged(c,P,s),0.); vAct=0.; gl_Position=uVP*vec4(P,1.); }`;

const LAND_STROKES_VS = COMMON + STROKE_VS + `
uniform sampler2D uBlocks; uniform float uDense;
void main(){
  int bi=gl_InstanceID>>8, li=gl_InstanceID&255; vec4 B=texelFetch(uBlocks,ivec2(bi&255,bi>>8),0); // block x, z, cell size, outer radius
  ivec2 cell=ivec2(B.xy)*16+ivec2(li&15,li>>4); float sz=B.z; uint h=pcg(hi(cell)+uint(sz*64.));
  float r1=h1(h),r2=h1(h+1u),r3=h1(h+2u),r4=h1(h+3u),r5=h1(h+4u);
  vec2 p=(vec2(cell)+vec2(r1,r2))*sz; float d=length(p-uEye.xz); float R=B.w;
  float fade=smoothstep(R,R*.86,d)*(sz<.6?1.:smoothstep(R*.42,R*.5,d)); if(fade<.03) KILL
  float hh=h0(p), y=max(hh,WATER); float pop; int s=season(p,r3,pop); float kind; vec3 c=ground(p,hh,s,kind); vec4 tm=topMap(p);
  vec3 f0=S(s,F0),f1=S(s,F1),f2=S(s,F2),f3=S(s,F3); vec3 N=gnorm(p,y); vec3 P=vec3(p.x,y,p.y);
  float n=vn(p*.05+uFront.w*0.); float ang=n*5.+1.; vec2 grad=N.xz; vec2 cont=vec2(-grad.y,grad.x); cont*=sign(dot(cont,uRight.xz)+1e-4); vec2 dir=normalize(cont*2.2+vec2(cos(ang),sin(ang))*.3+uRight.xz*.75);
  float len=sz*mix(.8,1.35,r4), w=sz*mix(.2,.36,r5), bias=.12+.1*r4+sz*.12, streak=.2+.15*r3, relief=.9; vec3 T=vec3(dir.x,0.,dir.y)*len; T.y=ht(p+dir*len)-y; T.y=clamp(T.y,-len,len);
  c*=1.+(r3-.5)*mix(.13,.05,f0.x); c+=(vec3(r4,r5,r1)-.5)*mix(.05,.022,f0.x);
  float ao=tm.g, tr=tm.r;
  if(kind<2.&&f0.x>.5){ // snow: grass and stubble poking through, cooler hollows
    if(r4>.93&&tm.a<.4){ c=mix(c,S(s,GAC),.6); T=vec3((r1-.5)*.4,1.,(r2-.5)*.4)*min(sz*.7,.55); w*=.22; P.y+=T.y*.6; bias+=.1; }
    c=mix(c,mix(S(s,GDK),S(s,GMI),.4),tr*.65); }
  if(kind==1.&&tr<.45&&d<460.){ // corn
    float hgt=mix(1.45,1.05,r4)*smoothstep(460.,300.,d)*(1.-tr); float gust=sin(p.x*.09+uView.w*1.7+sin(p.y*.05))*.5+.5; T=vec3(uWind.x*(.25+.3*gust)+(r1-.5)*.25,1.,uWind.y*(.25+.3*gust)+(r2-.5)*.25)*hgt*.5; P.y+=hgt*mix(.2,.62,r3); w=max(sz*.15,.05)*mix(.9,1.4,r5);
    c=mix(S(s,GDK),mix(S(s,GLI),vec3(1.,.93,.62),step(.86,r5)*.6),clamp(r3*1.05+gust*.12,0.,1.)); N=normalize(vec3(uSun.x*.6,.7,uSun.z*.6)); streak=.4; }
  else if(kind==1.) c=mix(c,S(s,GDK),.25+.3*tr);
  else if(kind==0.&&f0.x<.5){ c=mix(c,S(s,GDK),tr*.6);
    if(r4>.6&&d<220.){ T=normalize(vec3((r1-.5)*.7+uWind.x*.5,1.,(r2-.5)*.7+uWind.y*.5))*min(sz*.8,.5)*(1.-tr*.8); P.y+=T.y*.7; w*=.45; c=mix(c,S(s,r5>.5?GLI:GDK),.45); }
    float fl=vn(p*.05+400.); if(f3.x>.0&&r5<f3.x*smoothstep(.42,.75,fl)*.55&&tr<.4){ T*=.28; w=min(w*.8,len*.24); P.y+=.18; c=fract(r1*9.)>.66?vec3(1.,.97,.9):fract(r1*9.)>.36?vec3(.98,.82,.25):vec3(.93,.48,.56); if(d>150.) w*=1.4; bias+=.1; } }
  if(kind==3.){ if(r4<.75&&sz<9.){ float hh2=min(1.6,.7+sz*.3)*(.6+r3*.8); T=vec3((r1-.5)*.7,1.,(r2-.5)*.7)*hh2*.6; P.y+=hh2*.55; w=max(.09,sz*.12); c=mix(S(s,BRK),r5>.5?S(s,LFA):S(s,GDK),r3*max(f0.z,.25)); if(f0.x>.5&&r5>.62){ c=S(s,GLI); P.y+=hh2*.5; T=T.yxz*.4; T.y*=.2; w*=1.6; } } }
  if(kind==2.){ T=uRight*len*mix(1.,1.9,r3); w*=.62; float rip=sin(p.x*.35+p.y*.6+uView.w*(1.-f0.x)*1.4+r1*3.); c=mix(c,S(s,WAL),(1.-f0.x)*smoothstep(.55,1.,rip)*.7); if(f0.x<.5&&r5>.94) c=S(s,WAL)*1.08;
    if(f0.x>.5){ if(r5>.9){ float a=r1*6.28; T=vec3(cos(a),0.,sin(a))*len*1.4; w*=.16; c=mix(c,S(s,GLI),.75);} else if(r4>.9) c=mix(c,S(s,GLI),.6); c=mix(c,S(s,GLI),tr*.35);} relief=.55; }
  else if(hh-WATER<.9&&r3<f2.z*.6&&sz<4.){ float a=min(1.5,.6+sz*.5)*(.5+r4); T=vec3((r1-.5)*.35+uWind.x*.3,1.,(r2-.5)*.35+uWind.y*.3)*a*.5; P.y+=a*.5; w=max(.03,sz*.07); c=mix(S(s,GDK),S(s,GAC),r5); }
  c=lightIt(c,N,P,s,tm.b); c*=1.-.45*ao;
  c=fogged(c,P,s); w*=fade; if(uFront.z>-1e4&&s==1) { float o=1.+.9*sin(pop*3.14159); w*=mix(.15,1.,pop)*o; P.y+=(1.-pop)*pop*2.5*sz; }
  if(!emit(P,T*mix(.5,1.,fade),w,bias,.8,70.,r3)) KILL
  vCol=vec4(c,0.); vMisc=vec4(floor(r5*12.),0.,relief,streak); }`;

const TREE_VS = COMMON + STROKE_VS + `
uniform sampler2D uTreeS,uTreeI; uniform ivec2 uTN; // strokes per tree, first tree
void main(){ int si=gl_InstanceID%uTN.x, ti=gl_InstanceID/uTN.x+uTN.y; vec4 A=texelFetch(uTreeI,ivec2(0,ti),0),B=texelFetch(uTreeI,ivec2(1,ti),0),C=texelFetch(uTreeI,ivec2(2,ti),0);
  int k=int(B.y+.5); vec4 a=texelFetch(uTreeS,ivec2(si*2,k),0),b=texelFetch(uTreeS,ivec2(si*2+1,k),0); float w=a.w; if(w<=0.||C.z<=float(si)/float(uTN.x)*.98) KILL
  float seed=fract(C.x+float(si)*.6180339); vec3 p=a.xyz,t=b.xyz; float sy=sin(B.x),cy=cos(B.x); p.xz=mat2(cy,sy,-sy,cy)*p.xz; t.xz=mat2(cy,sy,-sy,cy)*t.xz;
  float leaf=b.w; p*=A.w; float ls=leaf>.5?pow(A.w,.25):A.w; t*=ls; w*=ls; vec3 bs=vec3(A.x,A.y,A.z); float pop; int s=season(bs.xz,.5,pop); vec3 f0=S(s,F0);
  float y=max(p.y,0.); vec2 bend=B.zw+uWind.xy*(.35+.65*sin(uView.w*1.6+C.x*40.+y*.15))*.05*(1.+y*.02); vec2 off=bend*y*(.35+.65*smoothstep(0.,9.,y)); p.xz+=off; t.xz+=bend*t.y; p.y-=dot(off,off)*.045;
  if(leaf>.5) p+=vec3(sin(uView.w*2.3+seed*60.),cos(uView.w*2.9+seed*40.),sin(uView.w*1.9+seed*80.))*.05;
  p.y*=1.-C.y*.94; t.y*=1.-C.y*.9; float far=uTN.x<100?1.:0.; vec3 P=bs+p; vec3 N=normalize(vec3(p.x*.35,(leaf>.5?.35:.2)+(p.y-6.)*.05,p.z*.35)); vec3 c;
#ifdef SHADOW
  if(leaf>.5&&seed>f0.z) KILL if(!emit(P,t,w*(leaf>.5?.8:1.2),0.,0.,1e3,seed)) KILL vCol=vec4(1.); vMisc=vec4(0.);
#else
  float dist=length(P-uEye); float bias=.1+.25*fract(seed*5.),relief=1.,streak=.3; if(far>.5) w*=leaf>.5?1.35:1.35;
  if(leaf>.5){ float amt=f0.z*(uFront.z>-1e4&&s==1?pop:1.); if(seed>amt) KILL float m=fract(seed*17.3); c=mix(S(s,LFA),S(s,LFB),m); if(S(s,F3).x>.5&&k>3) c=mix(S(s,GLI),S(s,GDK),m); c=mix(c,S(s,GDK),step(.8,fract(seed*7.7))*.35*(1.-S(s,F3).x)); c*=.86+.28*fract(seed*33.); bias+=.2; }
  else { c=S(s,BRK)*(.85+.5*fract(seed*9.1)); if(f0.x>.5&&fract(seed*29.)<.4*f0.x&&abs(t.y)<length(t)*.9&&w>.045){ P.y+=w*.8; w*=.7; c=S(s,GLI); N=vec3(0,1,0); bias+=.1; } else if(w>.1) N=normalize(uEye-P+uSun*2.*dist); }
  c=lightIt(c,N,P,s,topMap(bs.xz).b*.4*smoothstep(10.,0.,p.y)); c=fogged(c,P,s);
  if(leaf>.5){ float q=min(1.,13./max(1e-3,w*uView.z/dist)); w*=q; t*=q; }
  if(!emit(P,t,w,bias,leaf>.5?.8:.7,60.,seed)) KILL
  vCol=vec4(c,0.); vMisc=vec4(floor(fract(seed*11.)*12.),0.,relief,streak);
#endif
}`;

const SKYFN = `
float fbm(vec2 p){ return vn(p)*.5+vn(p*2.1+7.)*.27+vn(p*4.3+3.)*.15+vn(p*8.7)*.08; }
vec2 cloudUV(vec3 d){ return d.xz/(max(d.y,0.)+.16)*.95+vec2(uView.w*.006,uView.w*.0035); }
float ridge(float az,float k){ float x=az*k; return abs(vn(vec2(x,k))-.5)*.9+abs(vn(vec2(x*2.3,k+5.))-.5)*.5+abs(vn(vec2(x*5.1,k+9.))-.5)*.25+vn(vec2(x*13.,k))*.06; }
vec3 skyCol(vec3 d,int s,out float cl){ vec3 c=mix(S(s,HOR),S(s,ZEN),skyBand(d)); vec2 u=cloudUV(d); float n=fbm(u); float cov=S(s,F2).y; cl=smoothstep(1.-cov*.62-.16,1.-cov*.62+.1,n+.09);
  float n2=fbm(u+uSun.xz*.22); vec3 cc=mix(S(s,CLD),S(s,CLL),clamp((n-n2)*3.4+.45+(1.-skyBand(d))*.35,0.,1.)); c=mix(c,cc,cl*.9*smoothstep(-.02,.12,d.y));
  float su=max(dot(d,uSun),0.); c+=S(s,SUNC)*vec3(.55,.36,.16)*(pow(su,28.)*.55+pow(su,5.)*.16)*(1.-S(s,F1).x*.85); return c; }
`;
const SKY_VS = COMMON + SKYFN + `
layout(location=0) in vec2 a0; out vec4 vCol; flat out float vAct; uniform vec4 uRay; // tan half w,h ; offset
uniform vec3 uUp;
void main(){ vec3 d=normalize(uFwd+uRight*(a0.x-uRay.z)*uRay.x+uUp*(a0.y-uRay.w)*uRay.y); d.y=max(d.y,-.02); int s=seasonG(.11+.78*clamp(1.-d.y/.75,0.,1.)); float cl; vec3 c=skyCol(d,s,cl);
  float az=atan(d.x,d.z)+3.14159; if(d.y<.01+.1*ridge(az,2.)) c=mix(mix(S(s,ROK),S(s,ROL),.3),hazeCol(d,s),.42);
  vCol=vec4(c*.97,0.); vAct=0.; gl_Position=vec4(a0,.99999,1.); }`;

const SKY_STROKES_VS = COMMON + STROKE_VS + SKYFN + `
uniform int uNSky; uniform vec3 uComet; uniform float uCometOn;
void main(){ int i=gl_InstanceID; bool star=i>=uNSky; float n=float(uNSky); float seed=h1(uint(i)*7u+3u), r2=h1(uint(i)*7u+4u), r3=h1(uint(i)*7u+5u); vec3 d;
  if(!star){ float y=(float(i)+.5)/n; y=-.03+.80*pow(y,1.25); float a=float(i)*2.39996323; float q=sqrt(max(0.,1.-y*y)); d=vec3(cos(a)*q,y,sin(a)*q); }
  else { float y=.04+.8*r2, a=seed*6.2831853, q=sqrt(1.-y*y); d=vec3(cos(a)*q,y,sin(a)*q); }
  if(dot(d,uFwd)<.35) KILL
  int s=seasonG(r3*.22+.78*clamp(1.-d.y/.75,0.,1.)); vec3 side=normalize(cross(vec3(0,1,0),d)), up=cross(d,side); vec3 c,T; float R=2600., w, L, em=0., relief=.95, streak=.2, bias=0.; float cl; float night=S(s,F1).x;
  float az=atan(d.x,d.z); az+=3.14159;
  if(star){ if(S(s,F2).x<.5) KILL float big=pow(seed*h1(uint(i)*7u+6u),3.); float tw=.75+.25*sin(uView.w*(1.5+3.*r3)+r2*90.); L=R*(.0007+.0032*big); w=L; T=side*L; c=mix(vec3(.78,.88,1.),vec3(1.,.9,.66),step(.6,r3))*tw; em=.25*big+.08; skyCol(d,s,cl); if(cl>.5) KILL bias=40.;
    if(d.y<.03+.11*ridge(az,2.)) KILL }
  else { float cw; c=skyCol(d,s,cw); vec2 u=cloudUV(d); float a=vn(u*1.6)*3.6-1.1; T=side*cos(a*.55)+up*sin(a*.55)*.8; L=R*.021*mix(.7,1.35,seed); w=L*mix(.24,.4,r2); c*=1.+(r2-.5)*mix(.09,.16,cw); c+=(vec3(seed,r3,r2)-.5)*.035;
    // far hills, two ranges
    float e=d.y; float r1=.01+.1*ridge(az,2.), rb=.006+.045*ridge(az,5.); vec3 hz=hazeCol(d,s);
    if(e<r1){ float sl=(ridge(az+.012,2.)-ridge(az-.012,2.))/.024, u1=e/r1; float facet=vn(vec2(az*16.+e*22.,e*30.-az*5.)); float lit=smoothstep(.34,.66,facet+.16*sign(sl)*(uSun.x*cos(az+3.14159)-uSun.z*sin(az+3.14159))); vec3 m=mix(S(s,ROK),S(s,ROL),(.12+.7*lit)*smoothstep(.05,.75,u1+(seed-.5)*.25)); c=mix(m,hz,.62-.34*u1); float lean=(facet-.5)*2.2; T=normalize(side*(.55+.3*seed)*(lean>0.?1.:-1.)-up*(.25+.5*abs(lean))); if(u1>.8) T=normalize(side+up*clamp(sl*.1,-.9,.9)); L*=.46; w*=.62; streak=.22; }
    if(e<rb){ c=mix(mix(S(s,ROK),S(s,GDK),.45),hz,.55); T=normalize(side+up*.2*(seed-.5)); L*=.8; w*=.8; }
    if(uCometOn>.0&&e>r1){ vec3 cs=normalize(cross(vec3(0,1,0),uComet)), cu=cross(uComet,cs); vec2 q=vec2(dot(d,cs),dot(d,cu)); vec2 ax=normalize(vec2(.93,.33)); float t=dot(q,ax), v=dot(q,vec2(-ax.y,ax.x))-t*t*.5; float wd=.005+t*.15; float in_=t>-.01&&t<.46?exp(-v*v/(wd*wd))*(1.-t/.46):0.; float hd=exp(-dot(q,q)*14000.);
      float k=clamp(in_*1.15+hd*2.,0.,1.)*uCometOn*night; if(dot(d,uComet)<.2) k=0.; c=mix(c,mix(vec3(.62,.82,.95),vec3(1.,.96,.8),clamp(1.-t*2.4,0.,1.)),k*mix(.55,1.,seed)); em=k*.5+hd*.6; if(k>.12){ vec2 dv=normalize(ax+vec2(-ax.y,ax.x)*t*.7); T=cs*dv.x+cu*dv.y; L*=1.25; w*=.55; bias=30.*k; } } }
  if(!emit(uEye+d*R,T*(star?1.:L),w,bias+R*.02*r3-200.,.8,120.,seed)) KILL
  vCol=vec4(c,em); vMisc=vec4(star?12.:floor(r2*12.),0.,relief,streak); }`;

// Snow, rain, chaff, leaves, petals: a box of weather that travels with the eye.
const FALL_VS = COMMON + STROKE_VS + `
uniform vec4 uFallV[2],uFallC[2],uFallD[2]; uniform float uFallT;
void main(){ uint i=uint(gl_InstanceID); float a=h1(i*5u),b=h1(i*5u+1u),c0=h1(i*5u+2u),r=h1(i*5u+3u),q=h1(i*5u+4u); int s=seasonG(r); if(q>uFallV[s].w) KILL
  vec3 v=uFallV[s].xyz*(.7+.6*r); vec3 L=vec3(64.,38.,64.); vec3 org=uEye+uFwd*30.; vec3 sway=vec3(sin(uView.w*1.7+a*50.),sin(uView.w*2.1+b*40.)*.3,cos(uView.w*1.5+c0*60.))*(uFallD[s].y<.045?.55:0.);
  vec3 P=mod(vec3(a,b,c0)*L+v*uFallT+sway-org,L)-L*.5+org; if(P.y<ht(P.xz)) KILL float d=length(P-uEye); if(d<5.) KILL
  vec3 T=uFallD[s].y>.0?(uFallD[s].y>.045?normalize(v)*.55:vec3(cos(uView.w*3.+a*70.),sin(uView.w*2.3+b*70.),sin(uView.w*2.7+c0*70.))*uFallD[s].x*1.1):uRight*uFallD[s].x;
  vec3 c=mix(uFallC[s].rgb,uFallD[s].xyz*0.+vec3(uFallC[s].rgb*.9),step(.5,q*2.)); c=mix(c,S(s,GLI),.12)*(.88+.2*r); vec3 cc=c*mix(S(s,SHA),S(s,SUNC),.7);
  if(!emit(P,T,uFallD[s].x*(.7+.6*r),0.,  .8,6.,r)) KILL vCol=vec4(cc,0.); vMisc=vec4(uFallD[s].y>.045?floor(r*12.):12.,1.-smoothstep(uTopC.w*.6,uTopC.w*.7,d),.6,.1); }`;

// Top-down helper map: r trampled, g contact shade, b lamplight, a freshly walked.
const TOP_VS = `
precision highp float; layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; uniform vec4 uTopC; out vec2 vQ; flat out vec4 vC;
const vec2 Q[4]=vec2[4](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1));
void main(){ vQ=Q[gl_VertexID]; vC=a1; gl_Position=vec4((a0.xy+vQ*a0.zw-uTopC.xy)/uTopC.z,0.,1.); }`;
const TOP_FS = `precision highp float; in vec2 vQ; flat in vec4 vC; out vec4 o; void main(){ float d=1.-dot(vQ,vQ); if(d<0.) discard; o=vC*smoothstep(0.,.75,d); }`;

const POST_VS = `precision highp float; layout(location=0) in vec2 a0; out vec2 vP; void main(){ vP=a0*.5+.5; gl_Position=vec4(a0,0.,1.); }`;
const BLUR_FS = `precision highp float; uniform sampler2D uA,uB; uniform vec4 uD; in vec2 vP; out vec4 o; // uD.z = 1 on the bright pass
void main(){ vec3 c=vec3(0.); if(uD.z>.5){ for(int i=0;i<4;i++){ vec2 q=vP+vec2(i&1,i>>1)*uD.xy-uD.xy*.5; float e=texture(uB,q).b; c+=texture(uA,q).rgb*e; } o=vec4(c*.25,1.); return; }
  float w[5]=float[5](.227,.195,.121,.054,.016); c=texture(uA,vP).rgb*w[0]; for(int i=1;i<5;i++) c+=(texture(uA,vP+uD.xy*float(i)).rgb+texture(uA,vP-uD.xy*float(i)).rgb)*w[i]; o=vec4(c,1.); }`;

// Varnish, relief, craquelure, and the gallery wall with its ebony frame.
const FINAL_FS = `
precision highp float; precision highp int; uniform sampler2D uCol,uAux,uGlow; uniform vec4 uRes; // w,h,time,frame amount
uniform vec4 uRect;  // centre px, half size px
uniform vec4 uFr;    // frame width px, crack amount, flash, night
in vec2 vP; out vec4 o;
uint pcg(uint v){ uint s=v*747796405u+2891336453u; uint w=((s>>((s>>28u)+4u))^s)*277803737u; return (w>>22u)^w; }
float hf(ivec2 p){ return float(pcg(uint(p.x)*1597334677u ^ pcg(uint(p.y)*3812015801u)))*2.3283064e-10; }
float vn(vec2 p){ vec2 f=floor(p); ivec2 i=ivec2(f); f=p-f; f=f*f*(3.-2.*f); return mix(mix(hf(i),hf(i+ivec2(1,0)),f.x),mix(hf(i+ivec2(0,1)),hf(i+ivec2(1,1)),f.x),f.y); }
float crack(vec2 p,float cell){ p/=cell; p+=.35*vec2(vn(p*1.7),vn(p*1.7+9.)); ivec2 i=ivec2(floor(p)); vec2 f=p-vec2(i); float a=9.,b=9.; for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){ ivec2 q=i+ivec2(x,y); vec2 r=vec2(x,y)+vec2(hf(q),hf(q+51))-f; float d=dot(r,r); if(d<a){b=a;a=d;}else if(d<b)b=d; } return sqrt(b)-sqrt(a); }
float box(vec2 p,vec2 h){ vec2 d=abs(p)-h; return max(d.x,d.y); }
float softbox(vec2 p,vec2 h,float r){ vec2 d=abs(p)-h; return 1.-smoothstep(-r,r,length(max(d,0.))+min(max(d.x,d.y),0.)); }
vec3 paint(vec2 uv,vec2 px,float in_){
  vec2 e=1./uRes.xy; vec4 c=texture(uCol,uv); float h=texture(uAux,uv).r; float hx=texture(uAux,uv+vec2(e.x,0.)).r-texture(uAux,uv-vec2(e.x,0.)).r, hy=texture(uAux,uv+vec2(0.,e.y)).r-texture(uAux,uv-vec2(0.,e.y)).r;
  vec3 n=normalize(vec3(-hx*1.1,-hy*1.1,1.)); float l=dot(n,normalize(vec3(-.45,.75,.6)))-.6/length(vec3(-.45,.75,.6)); vec3 col=c.rgb; col*=1.+l*.55; float sp=pow(max(dot(n,normalize(vec3(-.3,.55,1.))),0.),26.); col+=max(sp-.32,0.)*.05*(1.-.6*uFr.w);
  col+=texture(uGlow,uv).rgb*(.55+.5*uFr.w);
  float weave=(vn(px*.9)-.5)*.018; col*=1.+weave; col=pow(max(col,0.),vec3(1.03,1.,1.02)); 
  if(uFr.y>.003){ float k=crack(px,uRes.y*.021), k2=crack(px+300.,uRes.y*.052); float m=smoothstep(.035,.0,k)*.55+smoothstep(.03,.0,k2)*.8; m*=.55+.45*vn(px*.012); col*=1.-m*.36*uFr.y; col=mix(col,col*vec3(1.045,1.0,.9)+vec3(.012,.008,-.004),.75*uFr.y); }
  return col; }
void main(){ vec2 px=vP*uRes.xy; vec3 col; float fr=uRes.w;
  if(fr<=0.){ col=paint(vP,px,1.); vec2 q=vP-.5; col*=1.-dot(q,q)*.34; }
  else { vec2 p=px-uRect.xy; float d=box(p,uRect.zw), fw=uFr.x; float act=texture(uAux,vP).g;
    if(d<0.){ col=paint(vP,px,1.); float lip=smoothstep(0.,fw*.5,uRect.w-p.y)*.35+.65; lip*=smoothstep(0.,fw*.22,-d)*.3+.7; col*=mix(1.,lip,1.-act); vec2 q=p/uRect.zw; col*=1.-dot(q,q)*.055; }
    else {
      float sh=0.; for(int i=0;i<5;i++){ float a=float(i)*2.4; vec2 of=(vec2(-.35,.95)*fw*(.5+.12*float(i))+vec2(cos(a),sin(a))*fw*.14)/uRes.xy; sh+=texture(uAux,vP+of).g; } sh*=.2;
      vec2 w=p/uRes.y; float spot=exp(-dot(w*vec2(.72,1.),w*vec2(.72,1.))*1.75);
      if(d<fw){ float u=d/fw; vec2 dir=abs(p.x)-uRect.z>abs(p.y)-uRect.w?vec2(sign(p.x),0.):vec2(0.,sign(p.y)); float along=dir.x!=0.?p.y:p.x;
        // height profile of the moulding, inside to outside: gilt bead, ebony hollow, rippled torus, outer fillet
        float g=0.; vec3 base=vec3(.085,.066,.058); float gloss=.5; float rip=0.;
        if(u<.13){ g=cos(u/.13*3.14159)*-1.; base=vec3(.83,.6,.24)*(.8+.25*vn(px*.35)); gloss=.9; g=-(u/.13*2.-1.); }
        else if(u<.36){ g=mix(.9,-.15,(u-.13)/.23); rip=sin(along*6.2831/(fw*.075))*.28; }
        else if(u<.44){ g=-((u-.36)/.08*2.-1.)*.9; base*=1.3; }
        else if(u<.84){ g=-((u-.44)/.4*2.-1.)*1.; rip=sin(along*6.2831/(fw*.11)+u*2.)*.42; }
        else { g=u<.9?.6:-1.1; base*=.9; }
        vec3 n=normalize(vec3(-dir*g+vec2(-dir.y,dir.x)*rip,1.)); n.xy=-n.xy*1.; n=normalize(vec3(dir*-g*1.+vec2(dir.y,dir.x)*rip,1.)); vec3 L=normalize(vec3(-.25,.85,.62)); float df=max(dot(n,L),0.); float sp=pow(max(dot(n,normalize(L+vec3(0,0,1.))),0.),18.);
        col=base*(.35+1.25*df)+mix(vec3(.5,.47,.42),vec3(1.,.85,.5),step(u,.13))*sp*gloss*.55; col*=.55+.75*spot; col*=1.-.6*sh*(1.-act); }
      else { float tex=vn(px*vec2(.9,.16))*.5+vn(px*vec2(.16,.9))*.5; float blot=vn(px*.006)*.6+vn(px*.021)*.4; vec3 wall=mix(vec3(.265,.082,.075),vec3(.335,.112,.09),blot)*(.93+.14*tex); wall*=.34+1.08*spot;
        float dado=1.; wall*=dado; float s1=softbox(p-vec2(fw*.18,-fw*.75),uRect.zw+fw*.9,fw*.95); wall*=1.-.66*s1; wall*=1.-.55*sh; col=wall; }
      if(act>.02){ vec3 a=paint(vP,px,1.); col=mix(col,a,smoothstep(.02,.5,act)); }
    } }
  col+=(hf(ivec2(gl_FragCoord.xy)+int(uRes.z*60.)*7)-.5)/200.; col+=uFr.z; o=vec4(col,1.); }`;
