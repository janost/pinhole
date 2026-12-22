'use strict';
/* All GLSL. The interior (roads, towns, mold shape) is baked once into a 3D distance field;
   every frame then traces light through a wobbling, refracting body that contains it. */

const SH = {};

SH.head = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp usampler3D;
#define PI 3.14159265
#define TAU 6.2831853
const vec3 LO=vec3(-1.2,0.,-1.2), HI=vec3(1.2,1.02,1.2);
const vec3 EXT=HI-LO;
float sq(float x){return x*x;}
float hash1(uint n){n=(n<<13U)^n;n=n*(n*n*15731U+789221U)+1376312589U;return float(n&0x7fffffffU)/2147483648.;}
float hash2(ivec2 p){return hash1(uint(p.x)*1973U+uint(p.y)*9277U+26699U);}
float hash3(ivec3 p){return hash1(uint(p.x)*1973U+uint(p.y)*9277U+uint(p.z)*26699U);}
float vnoise(vec2 p){ivec2 i=ivec2(floor(p));vec2 f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+ivec2(1,0)),f.x),mix(hash2(i+ivec2(0,1)),hash2(i+ivec2(1,1)),f.x),f.y);}
float vnoise3(vec3 p){ivec3 i=ivec3(floor(p));vec3 f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+ivec3(1,0,0)),f.x),mix(hash3(i+ivec3(0,1,0)),hash3(i+ivec3(1,1,0)),f.x),f.y),
             mix(mix(hash3(i+ivec3(0,0,1)),hash3(i+ivec3(1,0,1)),f.x),mix(hash3(i+ivec3(0,1,1)),hash3(i+ivec3(1,1,1)),f.x),f.y),f.z);}
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float box(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float box2(vec2 p,vec2 b){vec2 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,q.y),0.);}
`;

/* The mold. Mirrors jelly() in world.js. */
SH.mold = `
float quat2(vec2 p,float a,float R,float n,float amp){
  vec2 q=sqrt(p*p+6e-4)-a; float th=atan(q.y,q.x)-PI*.25;
  return smin(length(q)-R-amp*cos(n*th),length(p)-a,.08);
}
float tier(float d2,float y,float top,float r){vec2 w=vec2(d2+r,y-top+r);return min(max(w.x,w.y),0.)+length(max(w,0.))-r;}
float mold(vec3 p){
  float y=p.y;
  float t1=tier(quat2(p.xz,.5,.60-.09*y,16.,.011),y,.35,.075);
  vec2 r=vec2(p.x+p.z,p.z-p.x)*.70710678;
  float t2=tier(quat2(r,.3,.335-.115*(y-.35),12.,.009),y,.61,.06);
  float l=length(p.xz);
  float t3=tier(l-.37+.133*(y-.6)-.011*cos(12.*atan(p.z,p.x)),y+.35*l*l,.94,.12);
  return smin(smin(t1,t2,.045),t3,.045);
}
`;

/* Buildings, trees, lamps. Local units; part comes back as a material hint. */
SH.objects = `
uniform sampler2D uObj;
float treeD(vec3 q,float seed,out int part){
  float tr=max(length(q.xz)-.11,abs(q.y-.35)-.4);
  float a=seed*40.;
  float c=length(q-vec3(0,1.12,0))-.66;
  c=smin(c,length(q-vec3(.42*cos(a),.88,.42*sin(a)))-.44,.12);
  c=smin(c,length(q-vec3(-.42*cos(a+.6),.95,-.42*sin(a+.6)))-.40,.12);
  c+=.055*sin(q.x*13.+a)*sin(q.y*12.)*sin(q.z*13.+a);
  part=c<tr?1:0; return min(tr,c);
}
float pineD(vec3 q,out int part){
  float tr=max(length(q.xz)-.09,abs(q.y-.2)-.25);
  float l=length(q.xz)+.05*sin(atan(q.z,q.x)*7.), d=9.;
  for(int i=0;i<3;i++){float b=.3+float(i)*.48,h=.85,R=.62-float(i)*.15;float y=q.y-b;
    d=min(d,max(dot(vec2(l,y),vec2(h,R)/length(vec2(h,R)))-h*R/length(vec2(h,R)),-y));}
  part=d<tr?1:0; return min(d,tr);
}
float gable(vec3 q,vec3 b,float base,float rise,float over){ // roof prism along z
  vec2 n=normalize(vec2(rise,b.x)); vec2 p=vec2(abs(q.x),q.y-base-rise);
  float slab=abs(dot(p,n)+.05)-.05; return max(max(slab,abs(q.z)-b.z-over),p.x-b.x-over);
}
float houseBody(vec3 q,vec3 b,float rise){
  vec2 n=normalize(vec2(rise,b.x)); float d=box(q-vec3(0,b.y,0),b+vec3(0,0,0));
  float g=max(max(dot(vec2(abs(q.x),q.y-2.*b.y-rise),n),abs(q.z)-b.z),b.y-q.y);
  return min(d,g);
}
float objD(int ty,vec3 q,float seed,out int part){
  part=0; float d=9.,e;
  if(ty==0) return treeD(q,seed,part);
  if(ty==1) return pineD(q,part);
  if(ty==2){ d=houseBody(q,vec3(.78,.42,1.),.55); e=gable(q,vec3(.78,.42,1.),.84,.55,.12); if(e<d){d=e;part=1;}
    e=box(q-vec3(.35,1.35,.45),vec3(.12,.35,.12)); if(e<d){d=e;part=2;}
    e=box(q-vec3(-.95,.3,-.3),vec3(.25,.3,.6)); if(e<d){d=e;part=0;} return d; }
  if(ty==3){ d=houseBody(q,vec3(.6,.5,1.2),.75); e=gable(q,vec3(.6,.5,1.2),1.,.75,.08); if(e<d){d=e;part=1;}
    e=box(q-vec3(0,1.1,1.45),vec3(.32,1.1,.32)); if(e<d){d=e;part=0;}
    vec3 s=q-vec3(0,2.2,1.45); e=max(max(abs(s.x),abs(s.z))*.96+s.y*.24-.36,-s.y)*.95; if(e<d){d=e;part=1;}
    e=min(box(s-vec3(0,1.7,0),vec3(.035,.24,.035)),box(s-vec3(0,1.75,0),vec3(.13,.035,.035))); if(e<d){d=e;part=3;} return d; }
  if(ty==4){ d=box(q-vec3(0,.42,0),vec3(2.3,.42,.6)); e=box(q-vec3(0,.88,.12),vec3(2.45,.07,.86)); if(e<d){d=e;part=1;}
    float x=q.x-clamp(floor(q.x/.75+.5),-3.,3.)*.75; e=max(length(vec2(x,q.z-.9))-.05,abs(q.y-.42)-.42); if(e<d){d=e;part=2;} return d; }
  if(ty==5){ d=max(length(q.xz)-.07,abs(q.y-1.2)-1.2); e=box(q-vec3(0,2.3,0),vec3(.95,.42,.10))-.03; if(e<d){d=e;part=3;}
    vec3 s=q-vec3(-.75,3.02,0); float a=atan(s.y,s.x); e=max(length(s.xy)-.30-.13*cos(5.*a-PI*.5),abs(s.z)-.08)*.6; if(e<d){d=e;part=4;}
    e=box(q-vec3(.1,1.62,0),vec3(.6,.14,.07)); if(e<d){d=e;part=5;} return d; }
  if(ty==6){ d=max(length(q.xz)-.035,abs(q.y-.48)-.5); e=box(q-vec3(.17,.97,0),vec3(.19,.018,.022)); d=min(d,e);
    e=length((q-vec3(.34,.93,0))*vec3(1,1.6,1))-.075; if(e<d){d=e*.8;part=3;} return d; }
  if(ty==7){ d=box(q-vec3(0,1.15,0),vec3(.06,.62,1.15)); part=d<9.?3:0; e=min(box(vec3(q.x+.12,q.y-.4,abs(q.z)-.8),vec3(.05,.5,.06)),box(q-vec3(-.09,1.15,0),vec3(.04,.68,1.22))); if(e<d){d=e;part=0;} return d; }
  if(ty==8){ d=box(q-vec3(0,.06,0),vec3(1.1,.09,.6))-.04; part=max(abs(q.x)-1.02,abs(q.z)-.52)<0.?3:0; return d; }
  if(ty==9){ d=max(length(q.xz)-.0,0.); return d; }
  if(ty==10){ // half a quince, cut side up and tilted at the audience
    float t=.55; vec3 r=vec3(q.x*cos(t)+q.y*sin(t),q.y*cos(t)-q.x*sin(t),q.z);
    float a=atan(r.z,r.x); d=length(r*vec3(1.,1.05,1.))-.98-.05*cos(5.*a); d=max(d,abs(r.y)-.13)-.02;
    part=r.y>.1?3:0; return d*.9; }
  if(ty==11){ d=length((q-vec3(0,2.55,0))*vec3(1,1.25,1))-.72; d*=.85; part=3;
    vec2 c=abs(q.xz)-mix(.62,.4,q.y/2.2); e=max(length(c)-.05,abs(q.y-1.1)-1.1); e=min(e,max(length(q.xz)-.07,abs(q.y-1.1)-1.1)); e=min(e,box(vec3(abs(q.x)-.0,q.y-1.1,abs(q.z)-.5),vec3(.5,.03,.03)));
    if(e<d){d=e;part=0;} return d; }
  if(ty==12){ d=box(q-vec3(0,.4,0),vec3(.8,.4,.6)); e=box(q-vec3(0,.86,0),vec3(.95,.06,.8)); if(e<d){d=e;part=1;}
    e=length((q-vec3(0,1.25,0))*vec3(1.,1.,1.))-.28; if(e<d){d=e;part=3;} return d; }
  return d;
}
float objBound(int ty,float s){
  if(ty==0||ty==1) return 1.9*s; if(ty==2) return 2.*s; if(ty==3) return 4.4*s; if(ty==4) return 2.7*s; if(ty==5) return 3.6*s;
  if(ty==6) return 1.1*s; if(ty==7) return 2.*s; if(ty==9) return s+.02; if(ty==11) return 3.5*s; return 1.8*s;
}
vec3 objLocal(vec3 p,vec4 a,vec4 b){vec3 d=p-a.xyz;return vec3(d.x*b.x+d.z*b.y,d.y,-d.x*b.y+d.z*b.x)/b.z;}
float objWorld(vec3 p,vec4 a,vec4 b,out int part){
  int ty=int(a.w+.5);
  if(ty==9){ part=0; vec3 q=objLocal(p,a,b)*b.z; float cap=box(q-vec3(0,b.z-.008,0),vec3(.008,.006,.030));
    return min(max(box2(vec2(q.x,abs(q.z)-.016),vec2(.0055)),abs(q.y-b.z*.5)-b.z*.5),cap); }
  return objD(ty,objLocal(p,a,b),b.w,part)*b.z;
}
float ground(vec2 p){return .021+.004*sin(p.x*9.+1.)*sin(p.y*8.);}
`;

SH.fullVS = `#version 300 es
precision highp float; out vec2 vUv;
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,0,1);}`;

/* One horizontal slice of the interior: distance to solid things, distance to the mold, id of the nearest thing. */
SH.bakeFS = SH.head + SH.mold + SH.objects + `
uniform sampler2D uSeg; uniform int uSegN,uObjN; uniform float uY;
in vec2 vUv; layout(location=0) out vec2 oD; layout(location=1) out uint oId;
void main(){
  vec3 p=vec3(LO.x+vUv.x*EXT.x,uY,LO.z+vUv.y*EXT.z);
  float j=mold(p); float d=.12; uint id=0u;
  if(j<.03){
    float g=max((p.y-ground(p.xz))*.95,max(quat2(p.xz,.5,.60,16.,.011)+.028,-p.y+.004));
    if(g<d){d=g;id=1u;}
    for(int i=0;i<uSegN;i++){
      vec4 a=texelFetch(uSeg,ivec2(i,0),0); vec3 e=p-a.xyz;
      if(abs(e.y)>.10+d) continue;
      if(abs(e.x)>.09+d||abs(e.z)>.09+d) continue;
      vec4 t=texelFetch(uSeg,ivec2(i,1),0); if(t.w<0.) continue;
      float ll=dot(t.xyz,t.xyz), f=clamp(dot(e,t.xyz)/ll,0.,1.); vec3 c=e-t.xyz*f;
      vec3 fw=t.xyz/sqrt(ll), sd=normalize(vec3(-fw.z,0,fw.x)), up=cross(sd,fw);
      float u=dot(c,sd),h=dot(c,up),al=dot(c,fw);
      float q=min(box2(vec2(u,h),vec2(t.w,.006)),box2(vec2(abs(u)-t.w+.0015,h-.006),vec2(.002,.0095)));
      q=q>0.?length(vec2(q,al)):max(q,abs(al)>1e-5?abs(al):q);
      if(q<d){d=q;id=1000u+uint(i);}
    }
    for(int i=0;i<uObjN;i++){
      vec4 a=texelFetch(uObj,ivec2(i,0),0),b=texelFetch(uObj,ivec2(i,1),0);
      float R=objBound(int(a.w+.5),b.z); if(length(p-a.xyz-vec3(0,.5*b.z,0))-R>d) continue;
      int part; float q=objWorld(p,a,b,part)*.9; if(q<d){d=q;id=2u+uint(i);}
    }
  }
  oD=vec2(d,j); oId=id;
}`;

/* Shared by everything that sends rays through the jelly. */
SH.jelly = SH.mold + `
uniform sampler3D uVol,uDisp;
uniform vec4 uScoop[8]; uniform int uScoopN; uniform float uStill,uIor;
const vec3 DS=vec3(18.,10.,18.)/vec3(19.,11.,19.), DO=vec3(.5)/vec3(19.,11.,19.);
vec3 dispT(vec3 q){return texture(uDisp,(clamp(q,LO,HI)-LO)/EXT*DS+DO).xyz;}
vec3 toRest(vec3 q){ if(uStill>.5) return q; vec3 d=dispT(q); d=dispT(q-d); return q-d; }
float scoop(vec3 r,float j){ for(int i=0;i<uScoopN;i++){ float s=uScoop[i].w-length(r-uScoop[i].xyz); j=max(j,s); } return j; }
vec2 vol(vec3 r){ vec3 c=clamp(r,LO,HI); vec2 d=texture(uVol,((c-LO)/EXT).xzy).xy; d.y=scoop(r,d.y+length(r-c)); return d; }
float jellyD(vec3 r){return scoop(r,mold(r));}
vec3 jellyN(vec3 q){ // outward normal in world space, through the deformation
  const vec2 k=vec2(1,-1); const float e=.0022;
  vec3 r=toRest(q);
  vec3 n=k.xyy*jellyD(r+k.xyy*e)+k.yyx*jellyD(r+k.yyx*e)+k.yxy*jellyD(r+k.yxy*e)+k.xxx*jellyD(r+k.xxx*e);
  if(uStill<.5){
    const float h=.07; vec3 d0=dispT(r);
    vec3 dx=(dispT(r+vec3(h,0,0))-dispT(r-vec3(h,0,0)))/(2.*h),dy=(dispT(r+vec3(0,h,0))-dispT(r-vec3(0,h,0)))/(2.*h),dz=(dispT(r+vec3(0,0,h))-dispT(r-vec3(0,0,h)))/(2.*h);
    n-=vec3(dot(dx,n),dot(dy,n),dot(dz,n));
  }
  return normalize(n);
}
const vec3 BLO=vec3(-1.3,0.,-1.3),BHI=vec3(1.3,1.16,1.3);
bool boxHit(vec3 ro,vec3 rd,out float t0,out float t1){
  vec3 iv=1./rd,a=(BLO-ro)*iv,b=(BHI-ro)*iv,mn=min(a,b),mx=max(a,b);
  t0=max(max(mn.x,max(mn.y,mn.z)),0.); t1=min(mx.x,min(mx.y,mx.z)); return t1>t0;
}
float hitJelly(vec3 ro,vec3 rd,int steps){ // -1 on a miss
  float t,t1; if(!boxHit(ro,rd,t,t1)) return -1.;
  for(int i=0;i<steps;i++){
    vec3 q=ro+rd*t; float d=vol(toRest(q)).y;
    if(d<.0025){ t+=jellyD(toRest(q))*.9; t+=jellyD(toRest(ro+rd*t))*.9; return (ro+rd*t).y>-.002?t:-1.; }
    t+=d*.88; if(t>t1) return -1.;
  }
  return t<t1&&vol(toRest(ro+rd*t)).y<.012?t:-1.;
}
`;

SH.car = `
float carD(vec3 q,out int part){ // x right, y up, z forward; metres/100
  vec3 a=vec3(abs(q.x),q.y,q.z);
  float body=box(a-vec3(0,.0062,0),vec3(.0074,.0020,.0205))-.0020;
  float hood=box(a-vec3(0,.0082,.0128),vec3(.0052,.0014,.0070))-.0018;
  body=smin(body,hood,.002);
  float fin=box(a-vec3(.0080,.0098-.12*max(0.,q.z+.020)*.6,-.0165),vec3(.0002,.0016,.0060))-.0007; body=smin(body,fin,.0015);
  float cab=box(a-vec3(0,.0118,-.0022),vec3(.0062-.18*max(q.y-.0095,0.),.0032,.0088-.45*max(q.y-.0095,0.)))-.0014;
  vec2 w=vec2(length(vec2(q.y-.0030,abs(q.z)-.0125))-.0034,abs(a.x-.0078)-.0012); float wh=min(max(w.x,w.y),0.)+length(max(w,0.));
  float bump=box(vec3(a.x,q.y-.0045,abs(q.z)-.0230),vec3(.0082,.0008,.0006))-.0005;
  float d=body; part=0; if(cab<d){d=cab;part=1;} if(wh<d){d=wh;part=2;} if(bump<d){d=bump;part=3;}
  return d;
}
`;

/* Sunlight through the mold, landing on the table: a grid of rays is bent through the jelly in the
   vertex shader, and brightness is how much each grid cell got squeezed on arrival. */
SH.causticVS = SH.head + SH.jelly + `
uniform vec3 uSun; uniform int uGrid; uniform vec3 uAbs; uniform vec3 uAxisU,uAxisV; uniform float uHalf; uniform float uEta;
out vec2 vSrc; out vec3 vTint; out float vOk;
void main(){
  ivec2 g=ivec2(gl_VertexID%(uGrid+1),gl_VertexID/(uGrid+1));
  vec2 s=(vec2(g)/float(uGrid)*2.-1.)*1.62; vSrc=s;
  vec3 ro=uAxisU*s.x+uAxisV*s.y+vec3(0,.42,0)+uSun*4., rd=-uSun;
  vOk=0.; vTint=vec3(0); gl_Position=vec4((ro-uSun*ro.y/uSun.y).xz/uHalf,0,1); // a miss lands where it was going anyway
  float t=hitJelly(ro,rd,40); if(t<0.) return;
  vec3 p=ro+rd*t,n=jellyN(p); float F=.02+.98*pow(1.-max(dot(n,uSun),0.),5.);
  rd=refract(rd,n,1./uEta); p+=rd*.006; float len=0.; float dim=1.; bool out_=false;
  for(int k=0;k<56;k++){
    vec3 r=toRest(p); vec2 d=vol(r);
    if(p.y<=.0){ out_=true; break; }
    if(d.y>0.){ vec3 m=jellyN(p); vec3 o=refract(rd,-m,uEta); if(dot(o,o)<.5){ rd=reflect(rd,-m); p-=m*.012; dim*=.9; } else { rd=o; out_=true; break; } }
    if(d.x<.004) dim*=.55;
    float st=clamp(min(max(abs(d.x),.02),-d.y+.008),.008,.09); p+=rd*st; len+=st;
  }
  if(!out_||rd.y>-.02) return;
  p+=rd*max(p.y,0.)/-rd.y;
  vTint=exp(-uAbs*(len+.16))*(1.-F)*dim; vOk=1.;
  gl_Position=vec4(p.xz/uHalf,0,1);
}`;
SH.causticFS = SH.head + `
in vec2 vSrc; in vec3 vTint; in float vOk; uniform float uPx; uniform vec3 uGain; out vec4 o;
void main(){ if(vOk<.02) discard;
  vec2 a=dFdx(vSrc),b=dFdy(vSrc); float J=abs(a.x*b.y-a.y*b.x)/(uPx*uPx);
  o=vec4(vTint*min(J,6.)*smoothstep(.0,1.,vOk)*uGain,0.); }`;

/* Headlights at night: each photon rides along with one car and leaves its streak on the tablecloth. */
SH.beamVS = SH.head + SH.jelly + `
uniform sampler2D uCars; uniform int uCarN; uniform vec3 uAbs; uniform float uHalf,uEta,uRes; out vec3 vC;
void main(){
  int id=gl_VertexID; int c=1+id%max(uCarN,1); int k=id/max(uCarN,1);
  vec4 a=texelFetch(uCars,ivec2(c,0),0),b=texelFetch(uCars,ivec2(c,1),0),e=texelFetch(uCars,ivec2(c,2),0);
  gl_Position=vec4(9,9,9,1); gl_PointSize=1.; vC=vec3(0); if(e.y<.5) return;
  float h1=hash1(uint(k)*7919U+uint(c)*104729U),h2=hash1(uint(k)*6271U+uint(c)*3571U+99U),h3=hash1(uint(k)*31U+uint(c)*17U);
  vec3 f=b.xyz,s=normalize(vec3(-f.z,0,f.x)); bool tail=h3>.72;
  vec3 rd=normalize(f*(tail?-1.:1.)+s*(h1-.5)*(tail?2.2:.9)+vec3(0,(h2-.62)*(tail?1.4:.75),0));
  vec3 p=a.xyz+vec3(0,.012,0)+rd*.03; p+=dispT(p); float len=0.,dim=1.; bool ok=false;
  for(int i=0;i<44;i++){
    vec3 r=toRest(p); vec2 d=vol(r);
    if(p.y<=0.){ok=true;break;}
    if(d.y>0.){ vec3 m=jellyN(p); vec3 o=refract(rd,-m,uEta); if(dot(o,o)<.5){rd=reflect(rd,-m);p-=m*.014;dim*=.8;} else {rd=o;ok=true;break;} }
    if(d.x<.002&&i>2) return;
    float st=clamp(min(max(d.x,.012),-d.y+.01),.012,.1); p+=rd*st; len+=st;
  }
  if(!ok||rd.y>-.015) return;
  float ex=p.y/-rd.y; p+=rd*max(ex,0.);
  if(abs(p.x)>uHalf||abs(p.z)>uHalf) return;
  float px=(k%4==0?5.:13.)+ex*17.; gl_PointSize=px;
  vC=exp(-uAbs*len*.8)*dim*(tail?vec3(1.,.09,.03)*(.35+.9*e.x):vec3(1.,.82,.52))*a.w*smoothstep(3.2,.4,ex)*uRes/(px*px);
  gl_Position=vec4(p.xz/uHalf,0,1);
}`;
SH.beamFS = SH.head + `in vec3 vC; uniform float uGain; out vec4 o; void main(){vec2 q=gl_PointCoord*2.-1.;float g=max(0.,1.-dot(q,q));o=vec4(vC*g*g*uGain,0.);}`;

/* Table lighting in table space: sun shadow in alpha, glow spilling out of the jelly in rgb. */
SH.tableFS = SH.head + SH.jelly + `
uniform sampler3D uLight; uniform vec3 uSun,uAbs; uniform float uHalf,uSpill; uniform float uSeed; in vec2 vUv; out vec4 o;
void main(){
  vec3 p=vec3((vUv.x*2.-1.)*uHalf,.0,(vUv.y*2.-1.)*uHalf);
  float sh=1.; { float t=.01,t1,tn; vec3 q=p+vec3(0,.004,0);
    if(boxHit(q,uSun,tn,t1)){ t=max(t,tn); for(int i=0;i<28;i++){ float d=vol(toRest(q+uSun*t)).y; sh=min(sh,.5+.5*d/(.022*t+.004)); if(sh<=0.||t>t1) break; t+=clamp(d*.9,.008,.2); } } sh=clamp(sh,0.,1.); sh=sh*sh*(3.-2.*sh); }
  vec3 g=vec3(0);
  if(uSpill>0.) for(int i=0;i<20;i++){
    float a=(float(i)+uSeed)*2.399963, r=sqrt((float(i)+.5)/20.)*.98, y=.05+fract(float(i)*.618+uSeed)*.5*(1.2-r*.7);
    vec3 s=vec3(cos(a)*r,y,sin(a)*r),v=s-p; float d2=dot(v,v)+.03; vec3 L=texture(uLight,(s-LO)/EXT).rgb; L*=L*4.;
    g+=L*exp(-uAbs*.55)*(.12+v.y/sqrt(d2))/d2;
  }
  o=vec4(g*uSpill/20.,sh);
}`;

/* ---- the picture ---- */
SH.sceneFS = SH.head + SH.jelly + SH.objects + SH.car + `
uniform highp usampler3D uId,uGridT; uniform sampler3D uLight; uniform sampler2D uSeg,uCars,uCaustic,uPlate,uDoily,uRoom,uRoomGlow;
uniform vec3 uCam,uRight,uUp,uFwd; uniform vec2 uTan,uShift,uJit,uRes; uniform float uFrame,uTime;
uniform vec3 uSun,uSunC,uSkyC,uAmb,uLampC,uAbs,uScat; uniform vec3 uAura; uniform float uGlow,uNight,uHalf,uInside;
uniform vec3 uSpoonP; uniform mat3 uSpoonM; uniform float uSpoonOn,uBlob; uniform vec4 uSpill[24]; uniform mat3 uSpillM[24]; uniform int uSpillN; uniform float uMovie;
in vec2 vUv; layout(location=0) out vec4 oC;

float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}

/* the kitchen, painted on the inside of a sphere */
vec3 room(vec3 d,float lod){
  vec2 uv=vec2(atan(d.x,-d.z)/TAU+.5,acos(clamp(d.y,-1.,1.))/PI);
  vec3 alb=textureLod(uRoom,uv,lod).rgb, g=textureLod(uRoomGlow,uv,lod).rgb;
  float lampFall=.35+1.1*exp(-3.*length(d-normalize(vec3(.75,.45,-.5))));
  return alb*(uAmb*1.15+uLampC*lampFall*.6)+g.r*uSkyC*2.5+g.g*uLampC*9.+g.b*vec3(.2,.9,.55)*(.15+uNight)*.5;
}
float gobo(vec3 p){ // the window's shadow
  vec3 u=normalize(cross(vec3(0,1,0),uSun)),v=cross(uSun,u); vec2 q=vec2(dot(p,u),dot(p-vec3(0,.35,0),v));
  float s=.055; vec2 a=vec2(2.35,1.75);
  float w=smoothstep(a.x+s,a.x-s,abs(q.x+.1))*smoothstep(a.y+s,a.y-s,abs(q.y));
  w*=1.-.92*smoothstep(.07+s,.07-s,abs(q.x+.1-1.35)); w*=1.-.92*smoothstep(.07+s,.07-s,abs(q.x+.1+1.35)); w*=1.-.92*smoothstep(.05+s,.05-s,abs(q.y-1.05));
  return w;
}
vec3 lightAt(vec3 r){vec3 c=texture(uLight,(r-LO)/EXT).rgb;return c*c*4.;}

const float PLATE=1.82;
float plateH(vec2 p){ float r=length(p),a=atan(p.y,p.x); float R=PLATE+.022*cos(16.*a);
  if(r>R) return -.055; float k=smoothstep(1.40,1.73,r); return k*.075+ .012*smoothstep(R-.05,R-.012,r)-.03*smoothstep(R-.012,R,r); }
float jellyAO(vec3 p){float j=vol(toRest(p+vec3(0,.02,0))).y; return smoothstep(-.05,.34,j);}

/* cloth, doily or china at a point on the table */
vec3 shadeTable(vec3 p,vec3 rd,float dist,bool cheap){
  float r=length(p.xz),a=atan(p.z,p.x),lip=PLATE+.022*cos(16.*a); bool plate=r<lip&&p.y>-.04;
  vec2 cu=p.xz/uHalf*.5+.5; vec4 ca=texture(uCaustic,cu); float ed=smoothstep(1.,.9,max(abs(p.x),abs(p.z))/uHalf); ca=mix(vec4(0,0,0,1),ca,ed);
  vec3 n=vec3(0,1,0); vec3 alb; float gloss=0.;
  if(plate){
    float e=.01; n=normalize(vec3(plateH(p.xz-vec2(e,0))-plateH(p.xz+vec2(e,0)),2.*e,plateH(p.xz-vec2(0,e))-plateH(p.xz+vec2(0,e))));
    alb=texture(uPlate,p.xz/3.87+.5).rgb; gloss=1.;
  } else {
    vec2 g=p.xz*4.6; vec2 fw=max(fwidth(g)*.7,.01); vec2 s=smoothstep(.5-fw,.5+fw,abs(fract(g)-.5)*2.);
    float chk=(s.x+s.y)*.5; alb=mix(vec3(.88,.90,.86),vec3(.075,.40,.41),chk*.92);
    float det=1./(1.+dist*dist*.02); vec2 w=p.xz*150.; float weave=sin(w.x)*sin(w.y);
    alb*=1.+.10*weave*det*step(dist,9.);
    float fold=exp(-sq((p.x-2.3)/.02))+exp(-sq((p.z+2.6)/.02))+exp(-sq((p.x+3.6)/.02)); alb*=1.-.10*fold;
    n=normalize(vec3(.05*(vnoise(p.xz*2.7)-.5)*2.+.03*cos(w.x)*det,1.,.05*(vnoise(p.zx*2.3+7.)-.5)*2.+.03*cos(w.y)*det));
    vec4 dl=texture(uDoily,p.xz/5.7+.5); float sh=texture(uDoily,p.xz/5.7+.5+uSun.xz*.0022).r;
    alb*=1.-.38*sh; float k=dl.r; alb=mix(alb,vec3(.93,.91,.85)*(.80+.25*dl.g),k); n=normalize(n+vec3(dl.b-.5,0.,dl.g-.5)*k*.5);
    float rim=PLATE+.02; alb*=mix(.42,1.,smoothstep(0.,.17,r-rim)); // under the lip
  }
  float ao=mix(.35,1.,jellyAO(p));
  vec3 sun=uSunC*max(dot(n,uSun),0.)*ca.a*gobo(p);
  vec3 c=alb*(sun+ca.rgb*(.55+.45*gobo(p))+ (uAmb*(.75+.35*n.y)+uSkyC*.10*max(dot(n,normalize(vec3(-.55,.6,-.7))),0.)+uLampC*.22)*ao);
  if(gloss>0.&&!cheap){
    vec3 rf=reflect(rd,n); float F=.04+.96*pow(1.-max(dot(-rd,n),0.),5.); float gold=smoothstep(.012,.004,abs(r-(PLATE-.028+.022*cos(16.*a))));
    vec3 e=room(rf,3.); float j=hitJelly(p+n*.01,rf,16); if(j>0.) e=mix(e,vec3(.62,.23,.06)*(uAmb+uSunC*.35)+lightAt(toRest(p+rf*(j+.12)))*1.4,.85);
    c=mix(c,e*mix(vec3(1),vec3(1.,.72,.32),gold),mix(F,.85,gold));
  }
  return c;
}

float spoonD(vec3 w){
  vec3 p=(w-uSpoonP)*uSpoonM; // bowl at origin, handle towards +x
  vec3 b=p/vec3(1.28,.46,.86); float R=.155; float o=(length(b)-R)*.46, i=(length(b-vec3(0,.055,0))-R*1.02)*.46;
  float bowl=max(o,-i); bowl=max(bowl,p.y-.012);
  float x=clamp((p.x-.17)/.95,0.,1.); vec3 c=vec3(.17+.95*x,.012+.085*sin(x*2.4),0.);
  vec2 q=abs(vec2(p.z,p.y-c.y))-vec2(mix(.020,.047,x*x),.0085); float h=length(vec2(length(max(q,0.)),max(abs(p.x-.645)-.475,0.)))+min(max(q.x,q.y),0.)-.006;
  return smin(bowl,h,.035)*.8;
}
float blobD(vec3 w){ vec3 p=(w-uSpoonP)*uSpoonM; p.y-=.035*uBlob; float d=length(p/vec3(1.25,.72,.9))-.135*uBlob; return (d+.010*sin(p.x*31.+uTime*9.)*sin(p.z*27.)*uBlob)*.68; }
float spoonAll(vec3 w){ float d=spoonD(w); return uBlob>.01?min(d,blobD(w)):d; }
float quinceD(vec3 p,out float cal){ // a lumpy yellow quince, lying down
  float a=atan(p.z,p.x); float l=length(p*vec3(1.,.93,1.)); float up=p.y/max(l,1e-3);
  float d=l-.355-.013*cos(5.*a+.4)*(1.-up*up)-.012*sin(p.x*7.+1.)*sin(p.z*6.+p.y*4.)-.075*smoothstep(.35,.95,up);
  cal=smoothstep(.986,.996,up); d+=.035*smoothstep(.965,1.,up);
  float stem=max(length(p.xz-vec2(.06*(p.y-.4),0.))-.022,abs(p.y-.44)-.08); if(stem<d) cal=2.; return min(d*.85,stem);
}
const vec3 Q1=vec3(-2.10,.285,-1.48),Q2=vec3(-1.60,.285,-2.34);
mat3 rotQ(float a,float b){float c=cos(a),s=sin(a),d=cos(b),e=sin(b);return mat3(c,0,s,0,1,0,-s,0,c)*mat3(d,-e,0,e,d,0,0,0,1);}
bool sph(vec3 ro,vec3 rd,vec3 c,float r,out float t0,out float t1){vec3 o=ro-c;float b=dot(o,rd),h=b*b-dot(o,o)+r*r;if(h<0.)return false;h=sqrt(h);t0=max(-b-h,0.);t1=-b+h;return t1>0.;}

vec3 carPaint(int i){ return i==0?vec3(.88,.85,.75):i==1?vec3(.10,.46,.44):i==2?vec3(.80,.10,.05):i==3?vec3(.93,.60,.12):i==4?vec3(.02,.02,.025):i==5?vec3(.38,.68,.48):i==6?vec3(.22,.42,.70):i==7?vec3(.22,.015,.02):vec3(.92,.34,.27); }
vec3 carShade(vec3 q,vec3 n,vec3 rdL,vec4 b,vec4 e,vec3 diff,out vec3 emis,mat3 toW){
  int part; carD(q,part); vec3 c=carPaint(int(b.w+.5)); emis=vec3(0); vec3 rw=toW*reflect(rdL,n); float F=.05+.6*pow(1.-max(dot(-rdL,n),0.),4.); vec3 env=room(rw,3.5);
  if(part==1){ bool glass=q.y<.0138&&q.y>.0100; vec3 two=vec3(.9,.88,.8); c=glass?vec3(.03,.05,.055):(int(b.w)%3==0?c:two); if(glass){emis=vec3(.9,.55,.25)*.05*uNight;F+=.25;} }
  else if(part==2){ c=length(vec2(q.y-.003,abs(q.z)-.0125))<.0018?vec3(.75):vec3(.03); F=0.; }
  else if(part==3){ c=vec3(.3); F=.7; }
  else { if(abs(q.y-.0074)<.0004) {c=vec3(.6);F=.5;} }
  float ax=abs(q.x);
  if(q.z>.0205&&length(vec2(ax-.0060,q.y-.0070))<.0017) emis=vec3(1.,.86,.6)*(e.y>.5?mix(.35,14.,uNight):.0)+.1;
  if(q.z<-.0205&&length(vec2(ax-.0068,q.y-.0076))<.0016) emis=vec3(1.,.05,.02)*(e.y>.5?(mix(.12,1.3,uNight)+e.x*3.2):.05);
  return c*diff+env*F*.8;
}

float carsNear(vec3 r,out int id){
  id=0; ivec3 c=ivec3((r-LO)/EXT*vec3(64.,26.,64.)); if(any(lessThan(c,ivec3(0)))||any(greaterThanEqual(c,ivec3(64,26,64)))) return 9.;
  uvec4 g=texelFetch(uGridT,c,0); float d=.012;
  for(int k=0;k<4;k++){ int i=int(g[k]); if(i==0) break;
    vec4 a=texelFetch(uCars,ivec2(i,0),0); vec3 v=r-a.xyz; if(dot(v,v)>.0014) continue;
    vec3 f=texelFetch(uCars,ivec2(i,1),0).xyz,s=normalize(vec3(-f.z,0,f.x)),u=cross(s,f); float sc=max(a.w,.02);
    vec3 l=vec3(dot(v,s),dot(v,u),dot(v,f))/sc; int pt; float q=box(l-vec3(0,.0082,0),vec3(.0095,.0088,.0242))*sc; if(q<.0022) q=carD(l,pt)*sc; if(q<d){d=q;id=i;} }
  return d;
}

float sunThrough(vec3 r,vec3 n){ // how much sun reaches a point inside, past roads and roofs
  vec3 l=normalize(uSun+vec3(0,.35,0)); float t=.012,s=1.; r+=n*.006;
  for(int i=0;i<7;i++){ vec2 d=vol(r+l*t); if(d.y>0.) break; s=min(s,.35+d.x/(.09*t+.002)*.65); if(s<.02) break; t+=clamp(d.x,.016,.09); }
  return clamp(s,0.,1.);
}

uint idAt(vec3 r){return texelFetch(uId,ivec3(((clamp(r,LO,HI)-LO)/EXT).xzy*vec3(textureSize(uId,0))),0).r;}
/* The baked field is too coarse for guard rails and window sills, so the last centimetre is measured against the real thing. */
float exact(vec3 r,float d){
  uint id=idAt(r);
  if(id>=1000u){ int i=int(id-1000u); vec4 a=texelFetch(uSeg,ivec2(i,0),0),t=texelFetch(uSeg,ivec2(i,1),0); vec3 e=r-a.xyz; float ll=dot(t.xyz,t.xyz),f=clamp(dot(e,t.xyz)/ll,-.3,1.3); vec3 c=e-t.xyz*f;
    vec3 fw=t.xyz/sqrt(ll),sd=normalize(vec3(-fw.z,0,fw.x)),up=cross(sd,fw); float u=dot(c,sd),h=dot(c,up),al=dot(c,fw);
    float post=max(abs(fract((a.w+f*sqrt(ll))/.012)-.5)*.012-.0012,0.);
    float q=min(box2(vec2(u,h),vec2(t.w,.006)),min(box2(vec2(abs(u)-t.w+.0015,h-.0125),vec2(.0011,.0017)),length(vec2(max(box2(vec2(abs(u)-t.w+.0015,h-.009),vec2(.0008,.004)),0.),post)))); return length(vec2(max(q,0.),al))+min(q,0.); }
  if(id>=2u){ int i=int(id-2u),pt; return min(objWorld(r,texelFetch(uObj,ivec2(i,0),0),texelFetch(uObj,ivec2(i,1),0),pt)*.9,max(d,.003)); }
  return d;
}
vec3 roadColor(vec3 r,int si,out vec3 n,out vec3 em){
  vec4 a=texelFetch(uSeg,ivec2(si,0),0),t=texelFetch(uSeg,ivec2(si,1),0); vec3 e=r-a.xyz; float ll=dot(t.xyz,t.xyz),f=dot(e,t.xyz)/ll;
  vec3 c=e-t.xyz*f,fw=normalize(t.xyz),sd=normalize(vec3(-fw.z,0,fw.x)),up=cross(sd,fw); float u=dot(c,sd),h=dot(c,up),s=a.w+f*sqrt(ll); em=vec3(0);
  float w=t.w;
  if(h>.0045&&abs(u)<w-.0042){ n=up; vec3 as=vec3(.115,.112,.12)*(.85+.3*vnoise3(r*vec3(170.)))*(1.-.15*smoothstep(.006,.0,abs(abs(u)-.0165)));
    float aa=.0006; float edge=smoothstep(.0011+aa,.0011-aa,abs(abs(u)-(w-.0068)));
    float dash=w>.03?smoothstep(.0010+aa,.0010-aa,abs(u))*smoothstep(.45,.5,abs(fract(s/.052)-.5)*2.):0.;
    as=mix(as,vec3(.86,.62,.16),step(0.,-u)*edge); as=mix(as,vec3(.80,.78,.72),max(step(0.,u)*edge,dash)); return as; }
  if(abs(u)>w-.0045&&h>.0062){ n=h>.0138?up:sd*sign(u)*(abs(u)>w-.0015?1.:-1.); return vec3(.60,.62,.62); }
  n=h<0.?-up:sd*sign(u); return vec3(.42,.40,.38);
}

vec3 movie(vec2 q){ // what is on at the drive-in: a mold, wobbling, in black and white
  float w=.12*sin(uTime*7.)*exp(-2.*fract(uTime*.31)); q.x+=w*(q.y+.5); float d=min(length(q*vec2(1.,1.2)-vec2(0,-.05))-.36,box2(q+vec2(0,.28),vec2(.5,.1)));
  float ribs=.75+.25*cos(q.x*34.); float c=d<0.?ribs*.95:.16+.08*sin(q.y*9.+uTime); c*=.82+.18*sin(uTime*23.)*sin(uTime*7.1); return vec3(c)*vec3(1.,.98,.9); }

vec3 shadeInterior(vec3 r,vec3 rd,uint id,out vec3 em){
  vec3 n=vec3(0,1,0),alb=vec3(.4); em=vec3(0); float wrap=0.;
  if(id>=1000u) alb=roadColor(r,int(id-1000u),n,em);
  else if(id>=2u){
    int i=int(id-2u); vec4 a=texelFetch(uObj,ivec2(i,0),0),b=texelFetch(uObj,ivec2(i,1),0),c=texelFetch(uObj,ivec2(i,2),0); int ty=int(a.w+.5),part,pp;
    const vec2 k=vec2(1,-1); float e=ty==9||ty==6?.0008:.022*b.z;
    n=normalize(k.xyy*objWorld(r+k.xyy*e,a,b,pp)+k.yyx*objWorld(r+k.yyx*e,a,b,pp)+k.yxy*objWorld(r+k.yxy*e,a,b,pp)+k.xxx*objWorld(r+k.xxx*e,a,b,pp)+1e-7);
    objWorld(r,a,b,part); vec3 q=objLocal(r,a,b); vec3 nl=vec3(n.x*b.x+n.z*b.y,n.y,-n.x*b.y+n.z*b.x);
    alb=pow(c.rgb,vec3(1.8));
    if(ty<=1){ if(part==0) alb=vec3(.14,.08,.04); else { alb*=.75+.6*vnoise3(q*7.); wrap=.35;
        if(ty==0&&b.w>.58){ vec3 g=q*4.6; ivec3 ci=ivec3(floor(g)); vec3 o=fract(g)-.5; if(hash3(ci+ivec3(i))>.42&&length(o)<.36) {alb=vec3(.98,.66,.07); em=vec3(1.,.58,.14)*(.02+uNight*1.1);} } } }
    else if(ty==2||ty==3||ty==4||ty==12){
      if(part==1) alb=ty==2?mix(vec3(.30,.09,.06),vec3(.10,.12,.14),step(.5,b.w))*(.8+.25*step(.5,fract(q.z*5.+floor(q.y*7.)*.5))):ty==4?mix(vec3(.10,.42,.42),vec3(.75,.73,.66),step(abs(q.z-.12),.72)*step(abs(q.x),2.3)*.55):ty==12?vec3(.9,.85,.7):vec3(.13,.16,.2);
      else if(part==2) alb=vec3(.42,.16,.11);
      else if(part==3) {alb=vec3(.9,.7,.3); em=ty==12?vec3(1.,.8,.4)*uNight*1.5:vec3(0);}
      else if(abs(nl.y)<.5){ vec2 w=abs(nl.x)>.5?q.zy:q.xy; vec2 gs=ty==4?vec2(.75,.84):vec2(.5,.55); vec2 g=w/gs; vec2 gf=fract(g)-.5; ivec2 gi=ivec2(floor(g));
        vec2 ws=ty==3?vec2(.17,.36):vec2(.24,.27); float win=step(abs(gf.x),ws.x)*step(abs(gf.y),ws.y)*step(q.y,ty==3?1.9:(ty==2?.95:.8));
        float lit=step(hash2(gi+i*13+int(abs(nl.x)>.5)*7),mix(.15,.62,uNight));
        if(win>.5){ alb=vec3(.05,.07,.08); em=mix(vec3(1.,.62,.24),vec3(1.,.8,.5),hash2(gi+i))*lit*uNight*2.4; } else alb*=.94+.06*step(.5,fract(q.y*9.)); } }
    else if(ty==5){ if(part==3){ vec2 g=q.xy-vec2(0,2.3); alb=vec3(.55,.05,.05); float ln=min(abs(abs(g.x)-.85),abs(abs(g.y)-.34)); float tx=step(abs(g.y),.17)*step(.42,fract(g.x*3.1+.2))*step(abs(g.x),.72); em=(vec3(1.,.25,.35)*smoothstep(.05,.0,ln)+vec3(1.,.9,.7)*tx)*(.12+uNight*3.); }
      else if(part==4){ alb=vec3(.95,.7,.2); em=vec3(1.,.75,.25)*(.1+uNight*2.6)*(.6+.4*sin(uTime*5.)); } else if(part==5){alb=vec3(.1); em=vec3(.3,1.,.9)*(.08+uNight*1.6)*step(.3,fract(q.x*5.))*step(abs(q.y-1.62),.08);} else alb=vec3(.7); }
    else if(ty==6){ if(part==3){alb=vec3(.9);em=vec3(1.,.74,.38)*uNight*3.4;} else alb=vec3(.16,.24,.24); }
    else if(ty==7){ if(part==3&&nl.x>.5){ vec2 g=vec2(-q.z/2.3,(q.y-1.15)/1.24); alb=vec3(.85); em=movie(g*1.05)*uMovie; } else alb=vec3(.3,.32,.33); }
    else if(ty==8){ if(part==3){ alb=vec3(.05,.42,.48); float ca=sin(q.x*19.+uTime*2.+3.*sin(q.z*13.+uTime)); em=vec3(.05,.75,.85)*(.05+uNight)*(.8+.45*ca*ca); } else alb=vec3(.8,.78,.72); }
    else if(ty==10){ float t=.55; vec3 z=vec3(q.x*cos(t)+q.y*sin(t),q.y*cos(t)-q.x*sin(t),q.z); float l=length(z.xz),an=atan(z.z,z.x); wrap=.6; alb=vec3(.97,.72,.30);
      if(part==3){ float cell=abs(fract(an/TAU*5.)-.5)*2.; float core=smoothstep(.40,.34,l)*smoothstep(.05,.09,l); alb=mix(alb,vec3(.82,.48,.13),core*.6); float sd=smoothstep(.09,.05,length(vec2((fract(an/TAU*5.)-.5)*l*1.25,l-.24)*vec2(1.6,.7))); alb=mix(alb,vec3(.10,.03,.01),sd); alb*=.94+.10*vnoise3(z*16.); alb=mix(alb,vec3(.9,.62,.1),smoothstep(.90,.97,l)); } else alb=vec3(.92,.62,.10); }
    else if(ty==11){ if(part==3){ alb=vec3(.72,.80,.78); if(abs(q.y-2.55)<.09) alb=vec3(.75,.16,.10); } else alb=vec3(.45,.5,.5); }
    else if(ty==9) alb=vec3(.50,.48,.44);
  } else { // grass, with mower stripes and the odd path
    float e=.006; n=normalize(vec3(ground(r.xz-vec2(e,0))-ground(r.xz+vec2(e,0)),2.*e,ground(r.xz-vec2(0,e))-ground(r.xz+vec2(0,e))));
    float m=vnoise(r.xz*34.),s=step(.5,fract((r.x+r.z)*11.)); alb=mix(vec3(.045,.17,.075),vec3(.12,.27,.10),m*.7+.12*s); alb*=.8+.4*vnoise(r.xz*190.); wrap=.2; if(r.y<.012) alb=vec3(.20,.12,.06);
  }
  float j=-vol(r).y; vec3 inAtt=exp(-uAbs*(j*1.1+.05));
  float nl=max((dot(n,normalize(uSun+vec3(0,.25,0)))+wrap)/(1.+wrap),0.); float sh=dot(uSunC,vec3(1))>.02?sunThrough(r,n):0.;
  vec3 dif=uSunC*nl*sh*inAtt*1.25+(uAmb*1.5+uSkyC*.12)*(.62+.38*n.y)*inAtt;
  dif+=lightAt(r+n*.035)*1.5;
  return alb*dif;
}

/* March through the jelly from p. Leaves the ray at its exit and returns collected light; alive=false if something was hit. */
vec3 inside(inout vec3 p,inout vec3 rd,inout vec3 thr,float dith,int steps,out bool alive,out float travelled){
  vec3 col=vec3(0); float t=dith*.02; int bounce=0; alive=false; travelled=0.;
  for(int i=0;i<steps;i++){
    vec3 q=p+rd*t,r=toRest(q); vec2 d=vol(r);
    if(q.y<=.002){ p=vec3(q.x,.0,q.z); travelled+=t; col+=thr*shadeTable(p,rd,travelled,true); return col; }
    if(d.y>0.){
      t-=min(d.y,.01)*.5; q=p+rd*t; vec3 n=jellyN(q); vec3 o=refract(rd,-n,uIor); float cs=max(dot(rd,n),0.);
      float F=dot(o,o)<.5?1.:.02+.98*pow(1.-max(dot(o,n),0.),5.); travelled+=t;
      if(F>.6){ if(bounce>=2){ col+=thr*(uAmb*.5+lightAt(r)*.4)*vec3(1.,.5,.2); return col; } bounce++; rd=reflect(rd,-n); p=q-n*.008; t=0.; continue; }
      thr*=1.-F; p=q+n*.004; rd=o; alive=true; return col;
    }
    float m=d.x<.011?exact(r,d.x):d.x; int cid=0; if(d.x<.022){ float c=carsNear(r,cid); if(c<m) m=c; else cid=0; }
    float eps=.0009+.0004*(travelled+t);
    if(m<eps){
      vec3 em,c; travelled+=t;
      if(cid>0){
        vec4 a=texelFetch(uCars,ivec2(cid,0),0),b=texelFetch(uCars,ivec2(cid,1),0),e=texelFetch(uCars,ivec2(cid,2),0);
        vec3 f=b.xyz,s=normalize(vec3(-f.z,0,f.x)),u=cross(s,f); mat3 M=mat3(s,u,f); float sc=max(a.w,.02); vec3 l=((r-a.xyz)*M)/sc; const vec2 k=vec2(1,-1); const float h=.0005; int pt;
        vec3 n=normalize(k.xyy*carD(l+k.xyy*h,pt)+k.yyx*carD(l+k.yyx*h,pt)+k.yxy*carD(l+k.yxy*h,pt)+k.xxx*carD(l+k.xxx*h,pt)); vec3 nw=M*n;
        float j=-d.y; vec3 at=exp(-uAbs*(j*1.1+.05)); vec3 dif=uSunC*max(dot(nw,normalize(uSun+vec3(0,.25,0))),0.)*sunThrough(r,nw)*at*1.2+(uAmb*1.5+uSkyC*.12)*(.62+.38*nw.y)*at+lightAt(r+nw*.03)*1.2;
        c=carShade(l,n,rd*M,b,e,dif,em,M);
      } else { uint id=idAt(r+rd*.0008); if(id==0u) id=1u; c=shadeInterior(r,rd,id,em); }
      return col+thr*(c+em);
    }
    float s=clamp(m*.9,.0018,.11); s=min(s,max(-d.y*.97,.0)+.0035);
    vec3 at=exp(-uAbs*s); vec3 L=uNight>0.?lightAt(r)*uScat*uGlow:vec3(0); L+=(uSunC*.115*exp(uAbs*d.y*1.6)+uAmb*.10+uAura)*uScat*vec3(1.,.72,.42);
    col+=thr*L*s; thr*=at; t+=s;
  }
  travelled+=t; col+=thr*vec3(.3,.12,.04)*uAmb; return col;
}

vec3 metal(vec3 p,vec3 n,vec3 rd){
  vec3 r=reflect(rd,n); vec3 e=room(r,1.8); if(r.y<-.02){ float t=(p.y+.05)/-r.y; vec3 h=p+r*t; e=length(h.xz)<9.?shadeTable(vec3(h.x,plateH(h.xz),h.z),r,t+3.,true)*.9:e; }
  float j=hitJelly(p+n*.02,r,14); if(j>0.) e=mix(e,vec3(.75,.27,.07)*(uAmb*1.2+uSunC*.4)+lightAt(toRest(p+r*(j+.15)))*1.5,.8);
  return e*vec3(.93,.92,.88)+uSunC*pow(max(dot(r,uSun),0.),220.)*4.*gobo(p);
}

vec3 outside(vec3 ro,vec3 rd,bool full,out float dist){
  float best=1e9; int kind=0; vec3 hp=vec3(0);
  if(full){ // still-life on the far side of the table, and your spoon
    float a,b;
    for(int k=0;k<2;k++){ vec3 c=k==0?Q1:Q2; if(sph(ro,rd,c,.56,a,b)&&a<best){ mat3 M=k==0?rotQ(2.5,1.15):rotQ(.9,.45); float t=a,cal; for(int i=0;i<22;i++){ float d=quinceD((ro+rd*t-c)*M,cal); if(d<.004){best=t;kind=1+k;break;} t+=d; if(t>b)break; } } }
    if(uSpoonOn>.5&&sph(ro,rd,uSpoonP+uSpoonM*vec3(.46,.02,0),.72,a,b)&&a<best){ float t=a; for(int i=0;i<44;i++){ float d=spoonAll(ro+rd*t); if(d<.0012){best=t;kind=3;break;} t+=d; if(t>b||t>best)break; } }
    for(int k=0;k<uSpillN;k++){ if(sph(ro,rd,uSpill[k].xyz,.034,a,b)&&a<best){ mat3 M=uSpillM[k]; float t=a; int pt; for(int i=0;i<14;i++){ float d=carD((ro+rd*t-uSpill[k].xyz)*M+vec3(0,.007,0),pt); if(d<.0008){best=t;kind=100+k;break;} t+=d; if(t>b)break; } } }
  }
  float tt=1e9; // china, then cloth
  if(rd.y<0.){
    float a=max((ro.y-.09)/-rd.y,0.),b=max((ro.y+.055)/-rd.y,0.); vec3 pa=ro+rd*a,pb=ro+rd*b;
    if(min(length(pa.xz),length(pb.xz))<PLATE+.03||length(ro.xz)<PLATE){ float t=a,st=(b-a)/14.; bool h=false; for(int i=0;i<15;i++){ vec3 q=ro+rd*t; if(q.y<plateH(q.xz)){h=true;break;} t+=st; } if(h){ float lo=max(t-st,0.),hi=t; for(int i=0;i<5;i++){ float m=.5*(lo+hi); vec3 q=ro+rd*m; if(q.y<plateH(q.xz)) hi=m; else lo=m; } tt=hi; vec3 q=ro+rd*hi; if(length(q.xz)>PLATE-.03&&q.y<.035) tt=b; } else tt=b; }
    else tt=b;
  }
  if(tt<best){ vec3 p=ro+rd*tt; float R=length(p.xz-vec2(0,-.4)); if(R<5.6){ dist=tt; vec3 c=shadeTable(p,rd,tt,!full);
      if(full){ // contact shadows of the props
        float s=1.; vec3 pool=vec3(0); for(int k=0;k<2;k++){ vec3 q=(k==0?Q1:Q2); float d=length((p.xz-q.xz-uSun.xz*-.18)); s*=mix(.35,1.,smoothstep(.12,.62,d)); }
        if(uSpoonOn>.5){ float d=max(spoonD(p+vec3(0,.01,0)),0.); s*=mix(.45,1.,smoothstep(0.,.16,d)); }
        for(int k=0;k<uSpillN;k++){ vec3 q=uSpill[k].xyz; float d=length(p.xz-q.xz); s*=mix(.4,1.,smoothstep(.008,.034+max(q.y-p.y,0.)*.6,d)); pool+=uSpill[k].w*vec3(1.,.74,.42)*uNight*exp(-sq(length(p.xz-q.xz-uSpillM[k][2].xz*.10)/.055)); }
        c=c*s+pool/(1.+pool.r)*.42*(tt<best&&length(p.xz)<PLATE?1.:.6); }
      return c; }
    if(best>1e8){ dist=11.; return room(rd,3.2); } }
  if(kind==0){ dist=14.; return room(rd,2.4); }
  dist=best; hp=ro+rd*best; const vec2 k=vec2(1,-1);
  if(kind==3&&uBlob>.01&&blobD(hp)<spoonD(hp)){ const float e=.003; vec3 n=normalize(k.xyy*blobD(hp+k.xyy*e)+k.yyx*blobD(hp+k.yyx*e)+k.yxy*blobD(hp+k.yxy*e)+k.xxx*blobD(hp+k.xxx*e));
    float F=.03+.97*pow(1.-max(dot(-rd,n),0.),5.); vec3 r=reflect(rd,n),q=refract(rd,n,1./uIor); vec3 b=q.y<-.05?vec3(.55,.52,.46)*(uAmb*1.4+uSunC*.35):room(q,2.5); float th=.30*uBlob*max(dot(-n,q),.15);
    return b*exp(-uAbs*th*7.)*(1.-F)+(uSunC*.10+uAmb*.3)*vec3(1.,.42,.14)+room(r,1.)*F+uSunC*pow(max(dot(r,uSun),0.),500.)*14.; }
  if(kind==3){ const float e=.002; vec3 n=normalize(k.xyy*spoonD(hp+k.xyy*e)+k.yyx*spoonD(hp+k.yyx*e)+k.yxy*spoonD(hp+k.yxy*e)+k.xxx*spoonD(hp+k.xxx*e)); return metal(hp,n,rd); }
  if(kind>=100){ int i=kind-100; mat3 M=uSpillM[i]; vec3 l=(hp-uSpill[i].xyz)*M+vec3(0,.007,0); const float e=.0005; int pt; vec3 n=normalize(k.xyy*carD(l+k.xyy*e,pt)+k.yyx*carD(l+k.yyx*e,pt)+k.yxy*carD(l+k.yxy*e,pt)+k.xxx*carD(l+k.xxx*e,pt)),nw=M*n,em;
    vec4 ca=texture(uCaustic,hp.xz/uHalf*.5+.5); vec3 dif=uSunC*max(dot(nw,uSun),0.)*ca.a*gobo(hp)+ca.rgb*.6+uAmb*(.7+.4*nw.y)+uLampC*.25; vec3 c=carShade(l,n,rd*M,vec4(0,0,0,float(i*5%9)),vec4(.2,uSpill[i].w,0,0),dif,em,M); return c+em; }
  vec3 c=kind==1?Q1:Q2; mat3 M=kind==1?rotQ(2.5,1.15):rotQ(.9,.45); const float e=.006; float z,cal; vec3 l=(hp-c)*M;
  vec3 n=M*normalize(k.xyy*quinceD(l+k.xyy*e,z)+k.yyx*quinceD(l+k.yyx*e,z)+k.yxy*quinceD(l+k.yxy*e,z)+k.xxx*quinceD(l+k.xxx*e,z)); quinceD(l,cal);
  vec3 al=mix(vec3(.86,.60,.07),vec3(.62,.58,.10),vnoise3(l*5.)*.7); al=mix(al,vec3(.55,.42,.30),.35*smoothstep(.45,.75,vnoise3(l*9.+3.))); if(cal>.5) al=cal>1.5?vec3(.14,.08,.04):mix(al,vec3(.13,.08,.03),.8);
  float ndl=max((dot(n,uSun)+.2)/1.2,0.); float fz=pow(1.-max(dot(-rd,n),0.),3.);
  return al*(uSunC*ndl*gobo(hp)+uAmb*(.8+.4*n.y)*mix(.5,1.,smoothstep(-.9,.4,n.y))+uLampC*.3*max(dot(n,normalize(vec3(.75,.45,-.5)))+.3,0.)+texture(uCaustic,hp.xz/uHalf*.5+.5).rgb*max(-n.y+.4,0.)*.5)+fz*(uAmb+uSkyC*.08)*.35*vec3(1.,.9,.7);
}

void main(){
  vec2 ndc=((gl_FragCoord.xy+uJit)/uRes*2.-1.)-uShift;
  vec3 rd=normalize(uFwd+uRight*ndc.x*uTan.x+uUp*ndc.y*uTan.y),ro=uCam;
  float dith=fract(ign(gl_FragCoord.xy)+uFrame*.61803);
  vec3 col=vec3(0),thr=vec3(1); float depth=1e3; bool first=true,alive=true; bool in_=uInside>.5;
  for(int pass=0;pass<2;pass++){
    if(!in_){
      float t=hitJelly(ro,rd,pass==0?56:20); if(t<0.) break;
      if(first){ // props can stand in front of the jelly
        float a,b; if(uSpoonOn>.5&&sph(ro,rd,uSpoonP+uSpoonM*vec3(.46,.02,0),.72,a,b)&&a<t){ float s=a; bool h=false; for(int i=0;i<44;i++){ float d=spoonAll(ro+rd*s); if(d<.0012){h=true;break;} s+=d; if(s>b||s>t)break; } if(h) break; }
        bool blocked=false; for(int k=0;k<uSpillN;k++){ if(sph(ro,rd,uSpill[k].xyz,.034,a,b)&&a<t){ float s=a; int pt; for(int i=0;i<12;i++){ float d=carD((ro+rd*s-uSpill[k].xyz)*uSpillM[k]+vec3(0,.007,0),pt); if(d<.0008){blocked=s<t;break;} s+=d; if(s>b)break; } } if(blocked)break; } if(blocked) break;
      }
      vec3 p=ro+rd*t,n=jellyN(p); float c=max(dot(-rd,n),0.); float F=.022+.978*pow(1.-c,5.);
      vec3 rf=reflect(rd,n); vec3 e;
      if(rf.y<-.03){ float tt=(p.y)/-rf.y; vec3 h=p+rf*tt; e=pass==0&&length(h.xz)<5.?shadeTable(h,rf,tt+3.,true):uAmb*.4; } else e=room(rf,pass==0?.6:3.);
      e+=uSunC*pow(max(dot(rf,uSun),0.),900.)*40.*gobo(p);
      col+=thr*F*e; thr*=1.-F; if(first){depth=t;first=false;}
      ro=p-n*.004; rd=refract(rd,n,1./uIor);
    }
    float tr; col+=inside(ro,rd,thr,dith,pass==0?110:40,alive,tr); if(first){depth=tr;first=false;} in_=false; if(!alive) break;
  }
  if(alive){ float d; vec3 o=outside(ro,rd,true,d); col+=thr*o; if(first) depth=d; }
  oC=vec4(min(max(col,0.),vec3(60.)),depth);
}`;

/* ---- after the picture ---- */
SH.taaFS = SH.head + SH.jelly + `
uniform sampler3D uDispP; uniform vec3 uSpoonP,uSpoonX,uSpoonV;
uniform sampler2D uCur,uHist; uniform vec2 uRes,uCurRes,uJit; uniform vec3 uCam,uRight,uUp,uFwd,uPCam,uPRight,uPUp,uPFwd; uniform vec2 uTan,uShift,uPTan,uPShift; uniform float uReset,uMotion;
in vec2 vUv; out vec4 o;
vec3 yc(vec3 c){c=c/(1.+max(c.r,max(c.g,c.b)));return vec3(.25*c.r+.5*c.g+.25*c.b,.5*c.r-.5*c.b,-.25*c.r+.5*c.g-.25*c.b);}
vec3 cy(vec3 y){vec3 c=vec3(y.x+y.y-y.z,y.x+y.z,y.x-y.y-y.z);return max(c/(1.-min(max(c.r,max(c.g,c.b)),.995)),0.);}
void main(){
  vec2 px=vUv*uCurRes-uJit; ivec2 ip=ivec2(floor(px)); vec3 m=vec3(0),m2=vec3(0),s=vec3(0); float ws=0.; float dep=1e9; ivec2 mx=ivec2(uCurRes)-1;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 q=clamp(ip+ivec2(x,y),ivec2(0),mx); vec4 t=texelFetch(uCur,q,0); vec3 c=yc(t.rgb); m+=c;m2+=c*c; vec2 d=vec2(q)+.5-px; float w=exp(-dot(d,d)*mix(2.2,1.05,uMotion)); s+=c*w; ws+=w; dep=min(dep,t.a); }
  m/=9.; m2=sqrt(max(m2/9.-m*m,0.)); vec3 cur=s/ws;
  vec2 ndc=(vUv*2.-1.)-uShift; vec3 rd=normalize(uFwd+uRight*ndc.x*uTan.x+uUp*ndc.y*uTan.y); vec3 q=uCam+rd*min(dep,40.); float mvw=0.;
  if(uStill<.5&&all(greaterThan(q,BLO))&&all(lessThan(q,BHI))&&vol(toRest(q)).y<.03){ vec3 g=(clamp(q,LO,HI)-LO)/EXT*DS+DO, d=texture(uDisp,g).xyz-texture(uDispP,g).xyz; q-=d; mvw=length(d); }
  { float a=clamp(dot(q-uSpoonP,uSpoonX),-.2,1.15); if(length(q-uSpoonP-uSpoonX*a)<.24){ q-=uSpoonV; mvw+=length(uSpoonV); } } // the spoon moves too
  vec3 w=q-uPCam; float z=dot(w,uPFwd); vec2 h=(vec2(dot(w,uPRight)/uPTan.x,dot(w,uPUp)/uPTan.y)/z+uPShift)*.5+.5;
  vec3 res=cur;
  if(uReset<.5&&z>0.&&all(greaterThan(h,vec2(0)))&&all(lessThan(h,vec2(1)))){
    vec3 hs=yc(texture(uHist,h).rgb); float mv=length((h-vUv)*uRes); vec3 lo=m-m2*1.35,hi=m+m2*1.35; vec3 cl=clamp(hs,min(lo,cur),max(hi,cur));
    float near=exp(-dot(fract(px)-.5,fract(px)-.5)*3.); float a=mix(.055,.13,near)+min(mv*.012,.12)+min(mvw*22.,.30); res=mix(cl,cur,a);
  }
  o=vec4(cy(res),dep);
}`;

SH.downFS = SH.head + `uniform sampler2D uT; uniform float uFirst; in vec2 vUv; out vec4 o;
void main(){ vec2 e=1./vec2(textureSize(uT,0)); vec3 c=vec3(0);
  c+=texture(uT,vUv).rgb*4.; c+=texture(uT,vUv+e*vec2(1,1)).rgb+texture(uT,vUv+e*vec2(-1,1)).rgb+texture(uT,vUv+e*vec2(1,-1)).rgb+texture(uT,vUv+e*vec2(-1,-1)).rgb; c/=8.;
  if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.75,2.4,l); c=min(c,vec3(14.)); } o=vec4(c,1); }`;
SH.upFS = SH.head + `uniform sampler2D uT,uB; uniform float uW; in vec2 vUv; out vec4 o;
void main(){ vec2 e=1./vec2(textureSize(uT,0)); vec3 c=texture(uT,vUv).rgb*4.;
  c+=2.*(texture(uT,vUv+e*vec2(1,0)).rgb+texture(uT,vUv-e*vec2(1,0)).rgb+texture(uT,vUv+e*vec2(0,1)).rgb+texture(uT,vUv-e*vec2(0,1)).rgb);
  c+=texture(uT,vUv+e).rgb+texture(uT,vUv-e).rgb+texture(uT,vUv+e*vec2(1,-1)).rgb+texture(uT,vUv+e*vec2(-1,1)).rgb;
  o=vec4(c/16.*uW+texture(uB,vUv).rgb,1); }`;

SH.dofFS = SH.head + `uniform sampler2D uT; uniform float uFocus,uAper,uMax; uniform vec2 uRes; in vec2 vUv; out vec4 o;
float coc(float z){float c=(1.-uFocus/max(z,.05))*uAper;return clamp(sign(c)*max(abs(c)-.07,0.),-1.,1.)*uMax;}
void main(){ vec4 c=texture(uT,vUv); float cc=coc(c.a); vec3 col=c.rgb; float tot=1.; float r=1.2; vec2 px=1./uRes;
  float k=TAU*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); for(int i=0;i<56;i++){ k+=2.399963; r+=2.1/r; if(r>uMax) break; vec2 q=vUv+vec2(cos(k),sin(k))*r*px; vec4 s=texture(uT,q); float sc=abs(coc(s.a)); if(s.a>c.a) sc=min(sc,abs(cc)*2.); float m=smoothstep(r-1.,r+1.,sc); col+=mix(col/tot,min(s.rgb,vec3(12.)),m); tot+=1.; }
  o=vec4(col/tot,abs(cc)); }`;

SH.gradeFS = SH.head + `uniform sampler2D uT,uDof,uBloom; uniform float uExp,uNight,uAsp,uMax,uFade; in vec2 vUv; out vec4 o;
vec3 film(vec3 x){ // a soft shoulder that lets hot amber go to yellow instead of clipping to orange
  x*=uExp; float l=max(x.r,max(x.g,x.b)); x=mix(x,vec3(l),smoothstep(1.2,9.,l)*.55*smoothstep(.12,.45,x.g/max(l,1e-4)));
  vec3 a=x*(2.51*x+.03),b=x*(2.43*x+.59)+.14; return clamp(a/b,0.,1.); }
void main(){
  vec4 s=texture(uT,vUv),d=vec4(0); { vec2 e=1./vec2(textureSize(uDof,0)); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++) d+=texture(uDof,vUv+e*vec2(x,y)*1.2)*(x==0?2.:1.)*(y==0?2.:1.); d/=16.; } vec3 c=mix(s.rgb,d.rgb,smoothstep(.6,2.2,d.a)); c+=texture(uBloom,vUv).rgb*mix(.055,.105,uNight);
  c=film(c*.92); vec2 q=(vUv-.5)*vec2(min(uAsp,1.6),1.); c*=mix(1.,.55,smoothstep(.35,1.05,length(q)));
  float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.10); c=mix(c,c*c*(3.-2.*c),.28); c+=vec3(.010,.016,.022)*(1.-l); // teal lift in the blacks, like old Ektachrome
  o=vec4(pow(max(c*uFade,0.),vec3(1./2.2)),1.); }`;

/* The last pass is the printing press. uPrint=1 is a page from 1961, 0 is the real thing. */
SH.printFS = SH.head + `uniform sampler2D uT; uniform vec2 uRes; uniform float uPrint,uTime,uDpr; in vec2 vUv; out vec4 o;
float dotScreen(vec2 fc,float ang,vec2 off,int ch,float cell){
  float c=cos(ang),s=sin(ang); mat2 R=mat2(c,-s,s,c); vec2 g=R*(fc+off)/cell; vec2 id=floor(g)+.5; vec2 ctr=(id*cell)*R-off; vec3 p=texture(uT,ctr/uRes).rgb;
  p=mix(vec3(dot(p,vec3(.33))),p,1.35); vec3 cmy=clamp(1.-pow(clamp(p*1.10,0.,1.),vec3(.80)),0.,1.); float k=min(cmy.r,min(cmy.g,cmy.b)); float ink=ch==3?k*k*.95:(cmy[ch]-k*k*.75)*1.05; ink=clamp(ink,0.,1.);
  float r=sqrt(ink/PI)*1.13; float d=length(g-id); return smoothstep(r+.11,r-.11,d); }
void main(){
  vec3 c=texture(uT,vUv).rgb;
  if(uPrint>.002){
    vec2 fc=gl_FragCoord.xy; float cell=mix(1.6,4.1,uPrint)*uDpr; float m=uPrint*uDpr;
    vec3 paper=vec3(.955,.93,.865)*(1.-.05*vnoise(fc*.35)-.03*vnoise(fc*.045));
    float C=dotScreen(fc,.2618,vec2(1.1,-.6)*m,0,cell),M=dotScreen(fc,1.309,vec2(-.9,.5)*m,1,cell),Y=dotScreen(fc,0.,vec2(.2,.9)*m,2,cell),K=dotScreen(fc,.7854,vec2(0),3,cell);
    vec3 pr=paper; pr*=mix(vec3(1),vec3(.10,.62,.80),C*.93); pr*=mix(vec3(1),vec3(.88,.17,.40),M*.9); pr*=mix(vec3(1),vec3(.99,.84,.14),Y*.92); pr*=mix(vec3(1),vec3(.16,.13,.15),K*.9);
    c=mix(c,mix(pr,c*vec3(1.,.97,.9)+vec3(.05,.045,.03),.16),smoothstep(0.,.35,uPrint));
  }
  float g=hash2(ivec2(gl_FragCoord.xy)+ivec2(int(uTime*24.)*131,int(uTime*24.)*71))-.5; c+=g*.022; o=vec4(c,1); }`;

SH.copyFS = SH.head + `uniform sampler2D uT; uniform float uBlur; in vec2 vUv; out vec4 o; void main(){ vec4 c=texture(uT,vUv)*2.; vec2 e=uBlur/vec2(textureSize(uT,0)); for(int i=0;i<4;i++){ float a=float(i)*1.5708+.5; vec2 d=vec2(cos(a),sin(a))*e; c+=texture(uT,vUv+d)+texture(uT,vUv+d*2.)*.5; } o=c/8.; }`;
