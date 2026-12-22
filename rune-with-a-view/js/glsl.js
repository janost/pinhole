// All shader sources. Every half of the world (above / below the ice) is shaded in its own frame, "q",
// where +y always points away from the ice. q = (h*x, h*y, z) for h = +1 or -1, a proper rotation.
'use strict';

const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;precision highp sampler3D;
const float PI=3.14159265;
const float FS=256.;
uint hu(uvec3 x){x=((x>>8U)^x.yzx)*1103515245U;x=((x>>8U)^x.yzx)*1103515245U;x=((x>>8U)^x.yzx)*1103515245U;return x.x^x.y;}
float h31(vec3 p){return float(hu(uvec3(ivec3(floor(p)))+4096U)&0xffffffU)/16777215.;}
float h21(vec2 p){return h31(vec3(p,7.));}
vec2 h22(vec2 p){return vec2(h31(vec3(p,1.)),h31(vec3(p,2.)));}
vec3 h13(float p){return vec3(h31(vec3(p,1.,5.)),h31(vec3(p,2.,5.)),h31(vec3(p,3.,5.)));}
float shoreR(float a){return 110.+6.*sin(a*2.+1.)+4.*sin(a*3.+2.1)+2.5*sin(a*5.+.7);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;

const FS_VERT = HEAD + `out vec2 vUv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUv=p;gl_Position=vec4(p*2.-1.,1.,1.);}`;

/* ---------- baked textures ---------- */

// Tileable gradient noise, fbm, voronoi borders, worley.
const NOISE = `
vec2 gr(vec2 p,vec2 per){p=mod(p,per);float a=h21(p)*6.2831853;return vec2(cos(a),sin(a));}
float pn(vec2 p,vec2 per){vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(dot(gr(i,per),f),dot(gr(i+vec2(1,0),per),f-vec2(1,0)),u.x),mix(dot(gr(i+vec2(0,1),per),f-vec2(0,1)),dot(gr(i+1.,per),f-1.),u.x),u.y);}
float fbm(vec2 p,vec2 per,int o){float s=0.,a=.5;for(int i=0;i<o;i++){s+=a*pn(p,per);p*=2.;per*=2.;a*=.5;}return s;}
// x: distance to nearest cell border, yz: cell id
vec3 vor(vec2 p,float per){vec2 n=floor(p),f=p-n,mr=vec2(0),mg=vec2(0);float md=9.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),o=h22(mod(n+g,per))*.86+.07,r=g+o-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
 md=9.;for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 g=mg+vec2(i,j),o=h22(mod(n+g,per))*.86+.07,r=g+o-f;if(dot(mr-r,mr-r)>1e-5)md=min(md,dot(.5*(mr+r),normalize(r-mr)));}
 return vec3(md,mod(n+mg,per));}
float wor(vec2 p,float per){vec2 n=floor(p),f=p-n;float md=9.;for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),r=g+h22(mod(n+g,per)+31.)-f;md=min(md,dot(r,r));}return sqrt(md);}
`;

// R fbm, G inverted worley, B fine fbm, A ridged
const F_NOISE2 = HEAD + NOISE + `in vec2 vUv;out vec4 o;void main(){vec2 p=vUv;
 float a=fbm(p*5.,vec2(5),7)*.9+.5,g=1.-wor(p*12.,12.),b=fbm(p*32.+7.,vec2(32),4)*.9+.5;
 float r=0.,am=.55;vec2 q=p*4.;float per=4.;for(int i=0;i<6;i++){r+=am*(1.-abs(pn(q,vec2(per)))*2.2);q*=2.;per*=2.;am*=.5;}
 o=vec4(a,g,b,clamp(r*.8,0.,1.));}`;

// The ice tile. R cracks, G trapped bubbles, B crystal pattern (melt/freeze threshold), A crust height
const F_ICE = HEAD + NOISE + `in vec2 vUv;out vec4 o;
float line(float d,float w){return smoothstep(w,0.,d);}
void main(){vec2 p=vUv,w=vec2(fbm(p*6.,vec2(6),4),fbm(p*6.+19.,vec2(6),4));
 vec2 fine=vec2(fbm(p*24.,vec2(24),3),fbm(p*24.+9.,vec2(24),3));
 vec3 A=vor(p*3.+w*.42+fine*.05,3.),B=vor(p*8.+w*.5+fine*.12,8.),C=vor(p*23.+fine*.4,23.);
 float bd=h31(vec3(B.yz,4.)),cd=h31(vec3(C.yz,5.));
 float ck=line(A.x,.012)+line(A.x,.07)*.22;
 ck=max(ck,(line(B.x,.016)*.8+line(B.x,.06)*.16)*step(.35,bd));
 ck=max(ck,line(C.x,.035)*.42*step(.55,cd)*smoothstep(.35,.7,fbm(p*4.+3.,vec2(4),3)+.55));
 // bubbles, stacked in clouds
 float bu=0.;for(int k=0;k<3;k++){float s=k==0?26.:k==1?48.:90.;vec2 c=p*s,n=floor(c),f=c-n;vec2 r=h22(mod(n,s)+float(k)*17.);float rad=.10+.30*h21(mod(n,s)+3.+float(k));
  float d=length(f-(.35+.3*r))/rad;bu=max(bu,smoothstep(1.,.75,d)*(.35+.65*smoothstep(.4,1.,d))*step(.62,h21(mod(n,s)+9.)));}
 bu*=smoothstep(.42,.62,fbm(p*5.+11.,vec2(5),4)+.5);
 // feathered crystals: per cell, six-fold barbs
 float cr=1.;for(int k=0;k<2;k++){float s=k==0?7.:17.;vec2 c=p*s+w*.6,n=floor(c),f=c-n;float md=9.;vec2 mr=vec2(0),mi=vec2(0);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 g=vec2(i,j),r=f-g-h22(mod(n+g,s)+float(k)*5.);float d=dot(r,r);if(d<md){md=d;mr=r;mi=mod(n+g,s);}}
  float a0=h21(mi+2.)*6.28,an=atan(mr.y,mr.x)+a0,l=length(mr);float sec=PI/3.;an=abs(mod(an,sec)-sec*.5);vec2 q=l*vec2(cos(an),sin(an));
  float spine=smoothstep(.05,0.,q.y),barb=abs(fract((q.x-q.y*.62)*9.)-.5)*2.;barb=smoothstep(.2,.9,barb)*smoothstep(.42,.02,q.y);
  float v=1.-max(spine,barb*.8);cr=min(cr,mix(v,1.,k==0?.0:.35));}
 cr=clamp(cr*.7+(fbm(p*10.+5.,vec2(10),4)+.5)*.45-.05,0.,1.);
 float he=fbm(p*9.,vec2(9),6)*.8+.5;
 o=vec4(clamp(ck,0.,1.),bu,cr,he);}`;

// 3D cloud noise, one slice at a time. R perlin-worley, G worley mid, B worley fine
const F_NOISE3 = HEAD + `in vec2 vUv;out vec4 o;uniform float uZ;
vec3 g3(vec3 p,float per){p=mod(p,per);float a=h31(p)*6.2831,z=h31(p+77.)*2.-1.,r=sqrt(1.-z*z);return vec3(r*cos(a),r*sin(a),z);}
float p3(vec3 p,float per){vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);float s=0.;
 for(int k=0;k<8;k++){vec3 c=vec3(k&1,(k>>1)&1,k>>2);vec3 w=mix(1.-u,u,c);s+=w.x*w.y*w.z*dot(g3(i+c,per),f-c);}return s;}
float w3(vec3 p,float per){vec3 n=floor(p),f=p-n;float md=9.;for(int k=-1;k<=1;k++)for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec3 g=vec3(i,j,k),c=mod(n+g,per);
 vec3 r=g+vec3(h31(c),h31(c+31.),h31(c+63.))-f;md=min(md,dot(r,r));}return 1.-min(sqrt(md),1.);}
void main(){vec3 p=vec3(vUv,uZ);float pf=0.,a=.6,per=4.;for(int i=0;i<4;i++){pf+=a*p3(p*per,per);per*=2.;a*=.5;}
 float w=w3(p*4.,4.)*.625+w3(p*8.,8.)*.25+w3(p*16.,16.)*.125,m=w3(p*8.,8.)*.625+w3(p*16.,16.)*.25+w3(p*32.,32.)*.125;
 float P=clamp(pf*.9+.5,0.,1.);o=vec4(clamp((P-(1.-w)*.55)/(1.-(1.-w)*.55)*1.1,0.,1.),w,m,1.);}`;

// The valley, in world xz over a 2048 m square. R height, GB normal.xz, A occlusion.
const TERR_H = `
float wrapA(float a){return mod(a+PI,2.*PI)-PI;}
float hgt(vec2 p){float a=atan(p.y,p.x),d=length(p)-shoreR(a);if(d<=0.)return 0.;
 vec2 q=p/2048.+.5;vec2 wp=q+vec2(fbm(q*6.+3.,vec2(64),3),fbm(q*6.+8.,vec2(64),3))*.05;
 float r=0.,am=.5,pr=1.;vec2 f=wp*7.;for(int i=0;i<8;i++){float n=1.-abs(pn(f,vec2(512))*1.9);n*=n;r+=n*am*pr;pr=clamp(n*1.5,0.,1.);f=f*2.03+7.3;am*=.5;}
 float glen=1.-.82*exp(-pow(wrapA(a+2.05)/.30,2.))-.60*exp(-pow(wrapA(a-1.25)/.24,2.));
 float big=smoothstep(10.,520.,d);
 float h=big*(r*250.+60.)*glen*(1.-.35*smoothstep(700.,1100.,d));
 float roll=(fbm(q*38.,vec2(256),4)+.32)*30.*smoothstep(0.,90.,d);
 return h+max(roll,0.)+d*.045+min(d,9.)*.16;}`;
const F_TERR = HEAD + NOISE + TERR_H + `in vec2 vUv;out vec4 o;void main(){vec2 p=(vUv-.5)*2048.;float e=1.,h=hgt(p);
 float a=hgt(p+vec2(e,0)),b=hgt(p-vec2(e,0)),c=hgt(p+vec2(0,e)),d=hgt(p-vec2(0,e));
 float E=14.,oc=(hgt(p+vec2(E,0))+hgt(p-vec2(E,0))+hgt(p+vec2(0,E))+hgt(p-vec2(0,E)))*.25-h;
 vec3 n=normalize(vec3(b-a,2.*e,d-c));o=vec4(h,n.x,n.z,clamp(.75-oc*.05,.15,1.));}`;

// Soft sun shadow over the valley, for one sun direction (world xz).
const F_TSHADOW = HEAD + `in vec2 vUv;out vec4 o;uniform sampler2D tH;uniform vec3 uL;void main(){vec2 p=(vUv-.5)*2048.;float h=texture(tH,vUv).r+.6,s=1.,t=3.;
 for(int i=0;i<44;i++){vec3 q=vec3(p.x,h,p.y)+uL*t;float d=q.y-textureLod(tH,q.xz/2048.+.5,0.).r;s=min(s,d/t*14.+.5);t+=max(3.,t*.07);if(q.y>420.)break;}
 s=clamp(s,0.,1.);o=vec4(s*s*(3.-2.*s));}`;

// Rune strokes: R distance to stroke / 32, G arc length along the whole rune / 1024.
const F_RUNE = HEAD + `in vec2 vUv;out vec4 o;uniform vec4 uSeg[20];uniform float uArc[20];uniform float uNs;void main(){vec2 p=(vUv-.5)*FS;float b=1e3,a=0.;
 for(int i=0;i<20;i++){if(float(i)>=uNs)break;vec4 s=uSeg[i];vec2 d=s.zw-s.xy;float l=length(d);float t=clamp(dot(p-s.xy,d)/(l*l),0.,1.);float e=length(p-s.xy-d*t);if(e<b){b=e;a=uArc[i]+t*l;}}
 o=vec4(b/32.,a/1024.,0,1);}`;

// The summer sky, baked to a hemisphere map: single scattering air plus raymarched cumulus.
const F_ENV = HEAD + `in vec2 vUv;out vec4 o;uniform sampler3D tN3;uniform sampler2D tN;uniform vec3 uSun;uniform float uCover,uSeed;
const vec3 bR=vec3(5.8,13.5,33.1)*1e-3;const float bM=2.6e-3;const vec3 bO=vec3(.65,1.88,.085)*1e-3;
const float RE=6360.,RA=6440.;
float esc(vec3 p,vec3 d,float R){float b=dot(p,d),c=dot(p,p)-R*R;float D=b*b-c;return -b+sqrt(max(D,0.));}
vec3 dens(float h){return vec3(exp(-h/8.),exp(-h/1.2),max(0.,1.-abs(h-25.)/15.));}
vec3 ext(vec3 od){return exp(-(bR*od.x+bM*1.1*od.y+bO*od.z));}
vec3 sunT(vec3 p,vec3 l){float t=esc(p,l,RA),dt=t/8.;vec3 od=vec3(0);for(int i=0;i<8;i++){vec3 q=p+l*(float(i)+.5)*dt;od+=dens(length(q)-RE)*dt;}
 float b=dot(p,l);float pd=length(p-l*b);float sh=b<0.?smoothstep(RE-14.,RE+14.,pd):1.;return ext(od)*sh;}
vec3 air(vec3 d,vec3 l){vec3 p=vec3(0,RE+.25,0);float t=esc(p,d,RA),pt=0.;vec3 od=vec3(0),R=vec3(0),Mi=vec3(0);
 for(int i=0;i<20;i++){float nt=t*pow((float(i)+1.)/20.,2.),dt=nt-pt;vec3 q=p+d*(pt+dt*.5);pt=nt;vec3 dn=dens(length(q)-RE)*dt;od+=dn;vec3 a=ext(od)*sunT(q,l);R+=a*dn.x;Mi+=a*dn.y;}
 float m=dot(d,l),g=.78;float pR=.0597*(1.+m*m),pM=.0796*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5);
 return (R*bR*(pR+.02)+Mi*bM*(pM+.01))*22.;}
float cl(vec3 p,float lod){float h=(p.y-.9)/1.7;if(h<0.||h>1.)return 0.;
 vec2 w=p.xz+vec2(uSeed*3.7,uSeed*1.9);
 float wx=textureLod(tN,w*.045,0.).r*.62+textureLod(tN,w*.013+.4,0.).r*.5-.06;
 float nearSun=smoothstep(.93,.995,dot(normalize(p),uSun));
 float cv=clamp(uCover+(wx-.5)*2.3-nearSun*.55,0.,1.);if(cv<.02)return 0.;
 float shape=smoothstep(0.,.10,h)*smoothstep(1.,.25,h/(cv*.9+.12));
 vec4 n=textureLod(tN3,vec3(w.x,p.y*1.15,w.y)*.42,lod);
 float b=n.r*.75+n.g*.35;float d=b*shape-(1.-cv)*.72;if(d<=0.)return 0.;
 vec4 e=textureLod(tN3,vec3(w.x,p.y,w.y)*1.9+.3,lod);d-=(e.g*.5+e.b*.5)*.26*(1.-d*1.4);
 return clamp(d*2.6,0.,1.);}
float hg(float m,float g){return .0796*(1.-g*g)/pow(1.+g*g-2.*g*m,1.5);}
void main(){vec2 c=(vUv*2.-1.)/.985;float r2=min(dot(c,c),1.12);vec3 d=normalize(vec3(2.*c.x,1.-r2,2.*c.y));d.y=max(d.y,.0015);d=normalize(d);
 vec3 l=uSun,sky=air(d,l);
 vec3 P=vec3(0,RE+1.5,0);vec3 sc=sunT(P,l)*3.1;vec3 zen=air(normalize(vec3(.3,1,.2)),l),hor=air(normalize(vec3(-l.x,.12,-l.z)),l);
 float t0=.9/d.y,t1=2.6/d.y;vec3 col=sky;
 if(t0<42.){t1=min(t1,t0+9.);const int N=56;float dt=(t1-t0)/float(N),T=1.;vec3 S=vec3(0);float m=dot(d,l);
  float ph=mix(hg(m,.8),hg(m,-.25),.45)*4.2+.18;float tt=t0+dt*h21(gl_FragCoord.xy);float wd=0.,ws=0.;
  for(int i=0;i<N;i++){vec3 p=d*tt;float de=cl(p,0.);
   if(de>.003){float od=0.,s=.05;vec3 lp=p;for(int k=0;k<6;k++){lp+=l*s;od+=cl(lp,1.)*s;s*=1.75;}
    float be=exp(-od*11.)*.75+exp(-od*2.6)*.25;float pw=1.-exp(-de*9.-od*8.);
    float hh=clamp((p.y-.9)/1.7,0.,1.);vec3 L=sc*be*ph*mix(.55,1.35,pw)+mix(hor*.55,zen*1.5,.35+.65*hh)*(.42+.58*hh);
    float ex=de*17.*dt,a=1.-exp(-ex);S+=T*a*L;ws+=T*a*tt;wd+=T*a;T*=1.-a;if(T<.01)break;}
   tt+=dt;}
  float far=wd>0.?ws/wd:0.;float hz=exp(-far*.045);
  col=mix(sky,sky*T+S,hz*smoothstep(42.,26.,t0));}
 o=vec4(max(col,0.),1.);}`;

/* ---------- simulation ---------- */

// Field over the loch (world xz). R thaw, G salt, B tracks or foam, A bloom.
const F_FIELD = HEAD + `in vec2 vUv;out vec4 o;uniform sampler2D tF,tR,tI;uniform vec4 uTrail,uDir;uniform float uDt,uSpread,uPlough,uFill,uWinter,uHeal,uKill,uBloomK,uSeedA;
float cap(vec2 p,vec2 a,vec2 b){vec2 d=b-a;float t=clamp(dot(p-a,d)/max(dot(d,d),1e-4),0.,1.);return length(p-a-d*t);}
void main(){vec2 p=(vUv-.5)*FS;vec2 e=vec2(1./1024.,0);vec4 f=texture(tF,vUv);
 float av=(texture(tF,vUv+e.xy).r+texture(tF,vUv-e.xy).r+texture(tF,vUv+e.yx).r+texture(tF,vUv-e.yx).r)*.25;
 float rd=texture(tR,vUv).r*32.;float cr=texture(tI,p/14.).b;
 float on=smoothstep(4.9,4.1,rd);
 float d=cap(p,uTrail.xy,uTrail.zw);
 float g=h31(vec3(floor(vUv*1024.),floor(uSeedA)));
 if(uWinter>.5){
  f.g+=uSpread*uDt*smoothstep(6.4,1.5,d)*(1.2+2.2*g*g);
  f.r=mix(f.r,av,.10+.10*on);
  float melt=min(f.g,1.2)*uDt*mix(.62,2.3,on)*(.7+.6*(1.-cr));f.r+=melt;f.g=max(f.g-melt*.55-uDt*.02,0.);
  float cap2=mix(.36,1.25,on);f.r-=max(f.r-cap2,0.)*uDt*5.;
  f.r+=uFill*on*uDt*.9;f.g=min(f.g,2.5);
  f.r=max(0.,f.r-uDt*uHeal*(1.-on)*(.035+.05*cr));
  // wheels and plough
  float side=dot(p-uTrail.zw,uDir.zw);float w=uPlough*smoothstep(1.9,1.2,d);
  float rut=smoothstep(.34,.18,abs(abs(side)-.95))*smoothstep(2.2,1.6,d)*uPlough;
  f.b=max(f.b,max(w*(.55+.3*g),rut));f.b=max(0.,f.b-uDt*.012);
  f.a=max(0.,f.a-uDt*.25);
 }else{
  f.r=max(0.,f.r-uDt*.6);f.g=max(0.,f.g-uDt*2.);
  f.b=max(f.b*exp(-uDt*.55),uPlough*smoothstep(2.0,.4,d)*(.5+.5*g));
  f.a+=uBloomK*uDt*smoothstep(11.,3.,d)*(1.-f.a)*2.6;f.a=max(0.,f.a-uKill*uDt);
 }
 f.r*=step(length(p),126.);
 o=clamp(f,0.,4.);}`;

// Shallow ripples. R height, G velocity.
const F_WAVE = HEAD + `in vec2 vUv;out vec4 o;uniform sampler2D tW;uniform vec4 uPush,uRing;uniform float uDamp,uAmp;void main(){vec2 e=vec2(1./512.,0);vec2 p=(vUv-.5)*FS;
 vec2 c=texture(tW,vUv).rg;float l=texture(tW,vUv+e.xy).r+texture(tW,vUv-e.xy).r+texture(tW,vUv+e.yx).r+texture(tW,vUv-e.yx).r;
 float a=atan(p.y,p.x);float in_=smoothstep(0.,3.,shoreR(a)-length(p));
 c.g+=(l*.25-c.r)*.92;c.g*=uDamp;c.r+=c.g;
 float d=length(p-uPush.xy);c.r-=uPush.z*exp(-d*d*.45);c.r+=uPush.z*.45*exp(-(d-2.4)*(d-2.4)*1.6);
 float r=length(p-uRing.xy);c.r+=uRing.z*exp(-pow((r-uRing.w)/1.7,2.));
 c.r*=in_*.9995;o=vec4(clamp(c,-3.,3.)*uAmp,0,1);}`;

// What the windows let through: colour of light per ice texel, mipmapped for soft shafts.
const F_LMASK = HEAD + `in vec2 vUv;out vec4 o;uniform sampler2D tF,tI,tR;uniform float uGuide,uWinter;uniform vec4 uHole;void main(){vec2 p=(vUv-.5)*FS;vec4 f=texture(tF,vUv);
 float th=.28+.38*texture(tI,p/14.).b;float op=smoothstep(th-.1,th+.1,f.r);
 vec3 c=mix(vec3(.05,.22,.21)*smoothstep(0.,.3,f.r)*.5,vec3(1.,.93,.78),op);
 vec2 r=texture(tR,vUv).rg;c+=vec3(.02,.12,.13)*uGuide*smoothstep(5.,2.,r.r*32.)*(1.-op);
 float h=length(p-uHole.xy);c=mix(c,vec3(1.,.97,.9),smoothstep(uHole.z+.5,uHole.z-3.,h)*uHole.w);
 o=vec4(c*uWinter,1);}`;

/* ---------- shared shading ---------- */

const ENV = `
uniform sampler2D tE0,tE1,tN,tLM;
uniform float uEmix,uDay,uTime,uH,uFogK,uSnow,uCeil;
uniform vec3 uMoonD,uShD,uShC,uSunD,uSunC,uAmbU,uAmbD,uEye;
vec2 fuv(vec2 q){return vec2(q.x*uH,q.y)/FS+.5;}
vec3 dayEnv(vec3 d,float lod){d=normalize(vec3(d.x,max(d.y,.002),d.z));vec2 u=d.xz/(1.+d.y)*.4925+.5;return mix(textureLod(tE0,u,lod).rgb,textureLod(tE1,u,lod).rgb,uEmix);}
const float CEIL=92.;const vec3 MOONC=vec3(.62,.76,1.);
vec3 nightSky(vec3 d,vec3 ro,float det){float up=max(d.y,0.);
 vec3 c=mix(vec3(.013,.021,.038),vec3(.0022,.0040,.0105),pow(up,.4));
 float md=dot(d,uMoonD);
 if(det>.5){vec3 a=abs(d);vec2 s;float f;if(a.y>=a.x&&a.y>=a.z){s=d.xz/a.y;f=1.;}else if(a.x>a.z){s=d.yz/a.x;f=2.;}else{s=d.xy/a.z;f=3.;}
  for(int k=0;k<2;k++){vec2 g=s*(k==0?70.:150.);vec2 n=floor(g);vec3 r=h13(dot(n,vec2(1.,317.))+f*7919.+float(k)*131.);float b=step(k==0?.86:.80,r.z);float m=pow(fract(r.z*37.),6.)*2.6+.10;
   float dd=length(fract(g)-.2-.6*r.xy);float tw=.75+.25*sin(uTime*(2.+5.*r.x)+r.y*40.);c+=b*m*tw*smoothstep(k==0?.085:.11,0.,dd)*mix(vec3(1.,.82,.66),vec3(.7,.85,1.),r.x)*.55;}}
 float disc=smoothstep(.99955,.99968,md);if(disc>0.){vec3 t=normalize(cross(uMoonD,vec3(0,1,0))),b=cross(t,uMoonD);vec2 mp=vec2(dot(d,t),dot(d,b))*22.;float mr=texture(tN,mp*.22+.3).r;c+=disc*MOONC*(1.1+1.9*smoothstep(.35,.65,mr));}
 c+=MOONC*(.012*pow(max(md,0.),24.)+.05*pow(max(md,0.),700.));
 // snow cloud, lit by the moon above and by whatever is written in the ice below
 if(d.y>.004){float H=CEIL;float t=max(H-ro.y,1.)/d.y;vec2 p=ro.xz+d.xz*t;vec2 w=p+vec2(uTime*2.2,uTime*1.1);
  float n1=textureLod(tN,w/900.,0.).r,n2=textureLod(tN,w/240.+.3,0.).r,n3=textureLod(tN,w/70.+.6,0.).r;
  float n=n1*.55+n2*.32+n3*.16;float cv=smoothstep(.40,.66,n+uCeil*.16);
  float far=exp(-t*.0014);
  vec3 cc=vec3(.010,.0145,.024)*(.6+1.3*n2)+MOONC*(.35*pow(max(md,0.),40.)+.05*pow(max(md,0.),6.))*(1.-cv*.75);
  vec2 lp=p-uShD.xz/uShD.y*H+(vec2(n2,n3)-.5)*11.;vec3 pr=textureLod(tLM,fuv(lp),1.6).rgb*.95+textureLod(tLM,fuv(lp),4.5).rgb*.7;
  vec2 q=abs(fuv(lp)-.5);pr*=smoothstep(.5,.46,max(q.x,q.y));
  cc+=pr*uShC*(.30+.55*n3)*(.4+uCeil);
  c=mix(c,cc,cv*far*smoothstep(.004,.07,d.y));}
 return c;}
vec3 skyCol(vec3 d,vec3 ro,float det){vec3 c=vec3(0);if(uDay>.001)c+=dayEnv(d,0.)*uDay;if(uDay<.999)c+=nightSky(d,ro,det)*(1.-uDay);return c;}
vec3 fogCol(vec3 d){vec3 c=vec3(0);if(uDay>.001)c+=dayEnv(normalize(vec3(d.x,.045,d.z)),4.)*uDay*.92;
 if(uDay<.999){float m=max(dot(d,uMoonD),0.);c+=(vec3(.012,.019,.034)+MOONC*.02*pow(m,8.)+textureLod(tLM,vec2(.5),9.).rgb*uShC*.10)*(1.-uDay);}return c;}
vec3 fog(vec3 c,vec3 q){vec3 v=q-uEye;float D=length(v);float hf=exp(-max(q.y,0.)*.006);float f=1.-exp(-D*uFogK*mix(.35,1.,hf));return mix(c,fogCol(v/D),f);}
`;

const LIGHT = `
uniform vec3 uHeadP,uHeadD,uHeadC,uBeaC,uBea0,uBea1;uniform vec2 uBeaA;uniform mat4 uTkI;uniform float uTkOn;
float bx(vec3 p,vec3 l,vec3 c,vec3 h){vec3 m=1./(l+vec3(1e-5)),n=m*(p-c),k=abs(m)*h,a=-n-k,b=-n+k;float tn=max(max(a.x,a.y),a.z),tf=min(min(b.x,b.y),b.z);return tf<0.?0.:smoothstep(-.12,.4,tf-max(tn,0.));}
float tkOcc(vec3 q,vec3 l){if(uTkOn<.5)return 0.;vec3 p=(uTkI*vec4(q,1)).xyz,d=(uTkI*vec4(l,0)).xyz;return max(bx(p,d,vec3(0,1.85,3.05),vec3(1.2,1.2,.9)),bx(p,d,vec3(0,1.75,-.9),vec3(1.2,1.0,2.6)));}
float lobe(vec3 l,float a){vec2 h=normalize(l.xz+1e-5);float x=dot(h,vec2(cos(a),sin(a)));return exp((x-1.)*26.)+.03;}
vec3 beaL(vec3 q,vec3 n){vec3 a=uBea0-q,b=uBea1-q;float A=dot(a,a),B=dot(b,b);a/=sqrt(A);b/=sqrt(B);
 return uBeaC*(lobe(-a,uBeaA.x)*(max(dot(n,a),0.)*.85+.15)/(1.+A*.012)+lobe(-b,uBeaA.y)*(max(dot(n,b),0.)*.85+.15)/(1.+B*.012));}
vec3 headL(vec3 q,vec3 n){vec3 l=uHeadP-q;float D=dot(l,l);l/=sqrt(D);float c=dot(-l,uHeadD);return uHeadC*smoothstep(.80,.97,c)*(max(dot(n,l),0.)*.8+.2)/(1.+D*.0045);}
vec3 shaftL(vec3 q,vec3 n){float y=max(q.y,0.);vec2 p=q.xz-uShD.xz/uShD.y*y;vec2 u=fuv(p);vec2 e=abs(u-.5);return textureLod(tLM,u,1.+log2(1.+y*.6)).rgb*uShC*step(max(e.x,e.y),.5)*max((dot(n,-uShD)+.35)/1.35,0.);}
vec3 ambL(vec3 n){return mix(uAmbD,uAmbU,n.y*.5+.5);}
`;

/* ---------- world geometry ---------- */

const V_SKY = HEAD + `out vec3 vD;uniform mat4 uIVP;uniform vec3 uEye;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;gl_Position=vec4(p,1.,1.);vec4 a=uIVP*vec4(p,1.,1.);vD=a.xyz/a.w-uEye;}`;
const F_SKY = HEAD + ENV + `in vec3 vD;out vec4 o;void main(){vec3 d=normalize(vD);if(d.y<-.03){o=vec4(fogCol(d),1);return;}
 vec3 c=skyCol(d,uEye,1.);float m=dot(d,uSunD);c+=uSunC*uDay*(smoothstep(.99980,.99993,m)*70.+.55*pow(max(m,0.),1200.)+.085*pow(max(m,0.),70.));o=vec4(c,1);}`;

// aPos.x = angle, aPos.y = metres from the shore
const V_TERR = HEAD + `in vec3 aPos;uniform sampler2D tH;uniform mat4 uVP;uniform float uH;out vec3 vQ;out vec2 vW;void main(){float r=shoreR(aPos.x)+aPos.y;vec2 w=vec2(cos(aPos.x),sin(aPos.x))*r;float h=textureLod(tH,w/2048.+.5,0.).r;h*=smoothstep(0.,1.5,aPos.y);if(aPos.y>880.)h*=max(0.,1.-(aPos.y-880.)/400.);
 vW=w;vQ=vec3(w.x*uH,h,w.y);gl_Position=uVP*vec4(vQ,1);}`;
const F_TERR2 = HEAD + ENV + LIGHT + `in vec3 vQ;in vec2 vW;out vec4 o;uniform sampler2D tH,tSh;uniform vec3 uGrass,uHeath;void main(){vec2 u=vW/2048.+.5;vec4 h=texture(tH,u);
 vec3 n=vec3(h.y,0,h.z);n.y=sqrt(max(0.,1.-dot(n,n)));
 float a=texture(tN,vW/37.).b,b=texture(tN,vW/11.).b,c0=texture(tN,vW/210.).r;
 float a2=texture(tN,vW/37.+vec2(.004,0)).b,a3=texture(tN,vW/37.+vec2(0,.004)).b;
 vec3 nd=normalize(n+vec3(a-a2,0,a-a3)*2.2);float slope=n.y;nd.x*=uH;n.x*=uH;
 float rock=smoothstep(.80,.66,slope+(a-.5)*.35-(b-.5)*.15);
 vec3 g=mix(uGrass,uHeath,smoothstep(.45,.62,c0+(a-.5)*.4+h.r*.0007));g=mix(g,vec3(.30,.27,.12),smoothstep(.5,.75,b)*.35);
 g=mix(g,mix(vec3(.115,.11,.112),vec3(.20,.185,.165),c0)*(.45+.65*a+.4*b),rock);float sand=smoothstep(3.5,.5,length(vW)-shoreR(atan(vW.y,vW.x))+(a-.5)*4.);g=mix(g,vec3(.34,.29,.21)*(.7+.6*b),sand);
 float sn=uSnow*smoothstep(.62,.80,slope+(a-.5)*.3+(1.-uSnow)*-.4+uSnow*.05);vec3 al=mix(g,vec3(.80,.86,.93)*(.86+.2*a),sn);
 float ao=h.a;vec3 L=ambL(nd)*ao;float sh=texture(tSh,u).r;L+=uSunC*max(dot(nd,uSunD),0.)*mix(1.,sh,uDay);
 L+=headL(vQ,nd)+beaL(vQ,nd)*1.2;float out_=max(length(vQ.xz)-110.,0.);L+=shaftL(vQ,vec3(0,-1,0))*.10*smoothstep(150.,0.,out_)+textureLod(tLM,vec2(.5),9.).rgb*uShC*.22*exp(-out_*.010)*max(.25,dot(nd,normalize(vec3(-vQ.x,30.,-vQ.z))));
 vec3 c=fog(al*L,vQ);if(uDay<.99&&vQ.y>45.){float k=smoothstep(45.,CEIL+18.,vQ.y+(c0-.5)*46.)*(1.-uDay);c=mix(c,nightSky(normalize(vQ-uEye),uEye,0.),k);}o=vec4(c,1);}`;

// Trees, stones, truck, cottage, birds, poles. iA = world pos + scale, iB = yaw cos/sin, y scale, seed, iC = extra.
const V_MESH = HEAD + `in vec3 aPos,aNor;in float aMat;in vec2 aUv;in vec4 iA,iB,iC;uniform mat4 uM,uVP;uniform float uH,uTime,uDay;out vec3 vQ,vN,vL;out vec2 vUv;flat out float vM,vS;flat out vec4 vI;
void main(){vec3 p=aPos;p.y*=iB.z;p*=iA.w;vec3 n=aNor;n.y/=iB.z;float s=iB.y*uH,c=iB.x;
 if(aMat>34.5&&aMat<35.5){float w=sin(uTime*(9.+4.*iB.w)+iB.w*40.);float gl=smoothstep(-.2,.5,sin(uTime*.7+iB.w*20.));p.y+=abs(p.x)*w*.7*gl+abs(p.x)*.18*iA.w;}
 p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);
 if(aMat>19.5&&aMat<23.5){float k=p.y*p.y*.0016*(.4+uDay);p.x+=sin(uTime*1.3+iA.x*.2+p.y*.3)*k;p.z+=cos(uTime*1.1+iA.z*.2)*k;}
 p+=vec3(iA.x*uH,iA.y,iA.z);vec4 q=uM*vec4(p,1);vQ=q.xyz;vN=normalize(mat3(uM)*n);vL=aPos;vUv=aUv;vM=aMat;vI=iC;vS=iB.w;gl_Position=uVP*q;}`;
const F_MESH = HEAD + ENV + LIGHT + `in vec3 vQ,vN,vL;in vec2 vUv;flat in float vM,vS;flat in vec4 vI;out vec4 o;
uniform sampler2D tA;uniform float uBrake,uLit,uSelf;uniform vec3 uLeaf,uPaint,uLed;
bool is(float m){return abs(vM-m)<.25;}
void main(){vec3 n=normalize(vN),V=normalize(uEye-vQ);if(dot(n,V)<0.&&vM>19.5)n=-n;
 vec3 al=vec3(.5),em=vec3(0);float gl=0.,F0=.04,snow=0.,tr=0.;float nz=texture(tN,vL.xz*.31+vL.y*.23).b,nz2=texture(tN,vL.zy*.9+vL.x*.4).b;
 if(is(0.)){al=uPaint;gl=.55;float dirt=smoothstep(1.5,.6,vL.y+(nz-.5)*1.3);al=mix(al,vec3(.17,.15,.13),dirt*.75);al*=.88+.2*nz2;snow=.8;}
 else if(is(1.)){al=vec3(.10,.105,.115)*(.7+.6*nz);gl=.25;F0=.3;snow=.5;}
 else if(is(2.)){al=vec3(.012,.016,.02);gl=1.;F0=.09;em=vec3(.30,.17,.07)*uLit*.12;}
 else if(is(3.)){al=vec3(.028)*(.6+.9*nz);snow=.35;}
 else if(is(4.)){al=vec3(.8);em=vec3(1.,.90,.72)*(.6+uLit*(6.+46.*pow(max(dot(V,uHeadD),0.),12.)));gl=.6;}
 else if(is(5.)){al=vec3(.8,.3,.03);gl=.6;float a=vUv.x>.5?uBeaA.y:uBeaA.x;vec2 h=normalize(n.xz+1e-4);float f=pow(max(dot(h,vec2(cos(a),sin(a))),0.),4.);float fc=pow(max(dot(normalize(V.xz),vec2(cos(a),sin(a))),0.),12.);em=vec3(1.,.36,.03)*(1.1+7.*f+34.*fc);}
 else if(is(6.)){float s=step(.5,fract(vUv.x+vUv.y));al=mix(vec3(.75,.03,.02),vec3(.93,.72,.04),s);gl=.3;em=al*.05*uLit;}
 else if(is(7.)){float t=texture(tA,vUv).r;al=mix(vec3(.018,.028,.06),vec3(.93,.91,.84),t);gl=.35;em=al*t*.10*uLit;}
 else if(is(8.)){float t=texture(tA,vUv).r;vec2 g=fract(vUv*1024./5.)-.5;float dt=smoothstep(.5,.25,length(g));al=vec3(.02);em=uLed*t*dt*5.;}
 else if(is(9.)){al=vec3(.3,.01,.01);em=vec3(1.,.03,.012)*(.8+uBrake*7.)*uLit;gl=.5;}
 else if(is(10.)){al=mix(vec3(.52,.38,.27),vec3(.75,.62,.50),nz2)*.9;}
 else if(is(11.)){al=vec3(.42)*(.7+.5*nz);gl=.5;F0=.4;}
 else if(is(12.)){float s=step(.5,fract(vUv.x*3.+vUv.y*.5));al=mix(vec3(.90,.24,.02),vec3(.95,.92,.86),s*step(.78,vUv.y));al*=.8+.35*nz;gl=.35;snow=.25;float wear=smoothstep(.25,.0,vUv.y+(nz-.5)*.3);al=mix(al,vec3(.33),wear);}
 else if(is(13.)){al=vec3(.02);gl=.2;snow=.3;}
 else if(is(14.)){al=vec3(.9);em=vec3(.35)*uLit;gl=.4;}
 else if(is(20.)){float k=vUv.x;al=mix(uLeaf*.30,uLeaf*(.95+.7*vS),k*k)*mix(.55,1.1,vUv.y);al=mix(al,al.grb*vec3(1.1,1.,.8),vS*.22);al*=.7+.6*nz;snow=1.2;tr=.30;}
 else if(is(21.)){al=vec3(.10,.07,.05);}
 else if(is(22.)){float k=vUv.x;al=mix(vec3(.10,.17,.03),vec3(.36,.44,.09),k)*(.8+.5*vS);al=mix(al,vec3(.20,.14,.12),uSnow);snow=.7;tr=.6;}
 else if(is(23.)){al=mix(vec3(.75,.73,.68),vec3(.08),step(.68,nz2));}
 else if(is(30.)){al=vec3(.21,.215,.22)*(.55+.9*nz2);al=mix(al,vec3(.20,.24,.10),smoothstep(.55,.75,nz)*.6*(1.-uSnow));float id=vI.x;
  if(vUv.x>=0.){vec2 c=vec2(mod(id,8.),floor(id/8.));vec2 a=(vec2(c.x,4.+c.y*1.3333)+vec2(vUv.x,(1.-vUv.y)*1.3333))/8.;float t=textureLod(tA,a,clamp(log2(length(uEye-vQ)*.074),0.,5.)).r;al=mix(al,al*.25,t);float lit=vI.y;em=mix(vec3(.02,.10,.11)*uSnow*vI.z*(.6+.4*sin(uTime*1.4)),vec3(1.,.62,.20)*2.6,lit)*t;}
  snow=.9;}
 else if(is(31.)){al=vec3(.72,.70,.64)*(.8+.3*nz);}
 else if(is(32.)){al=vec3(.13,.13,.15)*(.6+.8*nz);snow=1.2;}
 else if(is(33.)){al=vec3(.05);vec2 g=abs(fract(vUv*2.)-.5);float fr=step(.44,max(g.x,g.y));em=mix(vec3(1.,.55,.18)*3.2*(1.-uDay),vec3(0),fr);al=mix(al,vec3(.7),fr);gl=.6;}
 else if(is(34.)){float s=step(.5,fract(vL.y*.55));al=mix(vec3(.85,.04,.03),vec3(.95),s);vec3 l=normalize(uHeadP-vQ);float rr=pow(max(dot(V,l),0.),6.)*smoothstep(.80,.97,dot(-l,uHeadD));em=al*(rr*2.2+.02*uSnow);if(vL.y>1.62){al=vec3(.9,.5,.1);em+=vec3(1.,.55,.12)*(rr*9.+.06*uSnow);}}
 else if(is(35.)){al=vec3(.035,.04,.055);tr=.2;}
 else if(is(36.)){al=vec3(.22,.15,.10)*(.6+.8*nz);snow=.8;}
 float sk=snow*uSnow*smoothstep(.35,.75,n.y+(nz-.5)*.7);if(uSelf>.5)sk*=smoothstep(.42,.6,nz2+.15);sk=clamp(sk,0.,1.);al=mix(al,vec3(.82,.88,.95),sk);gl*=1.-sk;
 float nl=dot(n,uSunD);float sh=1.;if(uSelf<.5)sh=1.-tkOcc(vQ+n*.1,uSunD);else sh=smoothstep(-.1,.25,nl);
 vec3 L=ambL(n)*(uSelf>.5?(.75+.65*smoothstep(.2,2.2,vL.y)):1.);
 L+=uSunC*(max(nl,0.)+tr*max(-nl,0.)*.6+tr*.15)*sh;
 L+=headL(vQ,n)*(1.-uSelf*.85)+beaL(vQ,n)*(uSelf>.5?.35:1.);
 L+=shaftL(vQ,n)*(vM>19.5&&vM<33.5?.12:1.);
 if(uSelf>.5){vec2 h=n.xz*(2.+vQ.y*.8);vec3 w=textureLod(tLM,fuv(vQ.xz+h),3.6).rgb*uShC;L+=w*(.10+.55*max(-n.y,0.)+.32*(1.-abs(n.y)));L+=uHeadC*max(dot(n,uHeadD),0.)*.10;}
 vec3 c=al*L*(1.-F0*gl);
 if(gl>.05){vec3 r=reflect(-V,n);float fr=F0+(1.-F0)*pow(1.-max(dot(n,V),0.),5.);vec3 e=vec3(0);
  if(uDay>.01)e+=(r.y>0.?dayEnv(r,2.5):dayEnv(vec3(r.x,-r.y,r.z),4.)*.45)*uDay;if(uDay<.99)e+=(vec3(.012,.018,.03)+vec3(.03,.045,.07)*max(r.y,0.)+shaftL(vQ+r*2.,-r)*.35)*(1.-uDay);
  c+=e*fr*gl*1.3;c+=uSunC*pow(max(dot(r,uSunD),0.),mix(30.,300.,gl))*gl*mix(1.,5.,gl)*uDay*step(0.,nl)*fr*4.;}
 c+=em;o=vec4(fog(c,vQ),1);}`;

/* ---------- the membrane ---------- */

const V_PLANE = HEAD + `in vec3 aPos;uniform mat4 uVP;out vec3 vQ;void main(){vQ=vec3(aPos.x,0,aPos.z);gl_Position=uVP*vec4(vQ,1);}`;
const F_PLANE = HEAD + ENV + LIGHT + `in vec3 vQ;out vec4 o;
uniform sampler2D tF,tR,tI,tB,tS,tW;uniform float uIce,uGuide,uCov,uSOn,uPulse,uWinK;uniform vec2 uRes;uniform vec4 uHole;uniform vec3 uDeep;
float crust(vec2 w){return texture(tI,w/53.+.37).a+texture(tI,w/14.).a*.5+texture(tN,vec2(w.x*.9+w.y*.4,w.y*.35-w.x*.15)/26.).a*.7;}
void main(){vec2 w=vec2(vQ.x*uH,vQ.z),uv=w/FS+.5;float shore=shoreR(atan(w.y,w.x))-length(w);if(shore<-3.)discard;
 vec3 vv=uEye-vQ;float D=length(vv);vec3 V=vv/D;vec2 suv=gl_FragCoord.xy/uRes;vec4 f=texture(tF,uv);
 vec4 i1=texture(tI,w/14.);float hEdge=0.;
 if(uHole.w>.0){float hd=length(w-uHole.xy)+(i1.b-.5)*5.;if(hd<uHole.z){o=vec4(texture(tB,suv).rgb,1);return;}hEdge=smoothstep(7.,0.,hd-uHole.z);}
 vec4 i2=texture(tI,w/53.+.37);
 float fz=smoothstep(-.06,.06,uIce*1.35-(1.-exp(-max(shore,0.)/70.))-i2.b*.28);
 vec3 L0=ambL(vec3(0,1,0))+uSunC*uSunD.y*(1.-tkOcc(vQ,uSunD));vec3 hl=headL(vQ,vec3(0,1,0)),bl=beaL(vQ,vec3(0,1,0));
 vec3 col=vec3(0);
 if(fz<.999){ // open water
  float e=1./512.;float hx=texture(tW,uv+vec2(e,0)).r-texture(tW,uv-vec2(e,0)).r,hz=texture(tW,uv+vec2(0,e)).r-texture(tW,uv-vec2(0,e)).r;
  float t=uTime*.03;vec2 r1=vec2(texture(tN,w/19.+vec2(t,0)).b-texture(tN,w/19.+vec2(t+.012,0)).b,texture(tN,w/19.+vec2(t,0)).b-texture(tN,w/19.+vec2(t,.012)).b);
  vec2 r2=vec2(texture(tN,w/6.3-vec2(0,t*2.)).b-texture(tN,w/6.3+vec2(.012,-t*2.)).b,texture(tN,w/6.3-vec2(0,t*2.)).b-texture(tN,w/6.3+vec2(0,-t*2.+.012)).b);
  float calm=1./(1.+D*.012);vec2 g=(r1*.30+r2*.20)*calm;vec3 n=normalize(vec3((-hx*.9+g.x)*uH,1.,-hz*.9+g.y));
  float c=max(dot(n,V),0.);float F=.022+.978*pow(1.-c,5.);vec3 r=reflect(-V,n);r.y=abs(r.y);
  vec3 rf=uSOn>.5?texture(tS,suv+vec2(n.x,n.z)*vec2(.10,.16)).rgb:skyCol(r,vQ,0.);
  vec3 th=uDeep*(L0+.02);th+=texture(tB,suv+n.xz*.025).rgb*vec3(.55,.86,.92)*1.15;
  vec3 wc=mix(th,rf,F);wc+=uSunC*uDay*(pow(max(dot(r,uSunD),0.),900.)*26.+pow(max(dot(r,uSunD),0.),90.)*.35)*(1.-tkOcc(vQ,uSunD));
  float crest=smoothstep(.30,1.0,texture(tW,uv).r+length(vec2(hx,hz))*.3);
  float fo=clamp(f.b*.95*smoothstep(.38,.74,i1.a+f.b*.22)+crest*.8*smoothstep(.3,.6,i1.a),0.,1.);fo=max(fo,smoothstep(1.4,.2,shore+(i1.a-.5)*1.5+sin(uTime*.8+w.x*.1)*.25)*.55);
  wc=mix(wc,vec3(.85,.9,.92)*(L0*.9+hl+bl),fo);col=wc;}
 if(fz>.001){
  float th=.28+.38*i1.b,open=smoothstep(th-.1,th+.1,f.r),clear=smoothstep(th,th+.45,f.r),rim=smoothstep(th-.16,th,f.r)*(1.-smoothstep(th+.02,th+.34,f.r));
  float dr=texture(tN,w/120.).r*.62+texture(tN,w/31.+.2).r*.38;float lee=texture(tN,vec2(w.x*.9+w.y*.4,w.y*.35-w.x*.15)/26.).a;
  float cov=smoothstep(.50,.62,dr+(uCov-.5)*.5+(lee-.5)*.16);cov=max(cov,smoothstep(9.,1.,shore));cov*=1.-smoothstep(.15,.75,f.b)*.93;cov*=1.-smoothstep(.04,.24,max(f.r,f.g*.35));cov*=smoothstep(.2,.9,uIce);
  // relief
  float a=crust(w);vec2 gs=vec2(a-crust(w+vec2(.35,0)),a-crust(w+vec2(0,.35)))*2.4;
  vec3 ns=normalize(vec3(gs.x*uH,1.,gs.y));vec3 ni=normalize(vec3((i1.a-.5)*.05*uH+gs.x*.025*uH,1.,(i2.a-.5)*.05+gs.y*.025));
  // sheets of cracks hanging down into the ice
  vec3 rr=refract(-V,vec3(0,1,0),.76);vec2 px=rr.xz/max(-rr.y,.3);px.x*=uH;float ck=0.,ww=1.,jt=ign(gl_FragCoord.xy)*.9;
  for(int k=0;k<6;k++){float z=(float(k)+jt)*.13;ck+=texture(tI,(w+px*z)/27.).r*ww*.42;ww*=.70;}
  float bu=texture(tI,(w+px*.35)/11.).g*.7+texture(tI,(w+px*.8)/17.+.5).g*.4;
  vec3 up=textureLod(tLM,uv,3.2).rgb*.55+textureLod(tLM,uv,5.).rgb*.8;vec3 teal=vec3(.12,.62,.66);
  vec3 Ls=L0*.75+hl*.5+bl*.5;
  vec3 ice=vec3(.0035,.0095,.0150)+Ls*vec3(.010,.022,.030);ice+=(ck*.55+bu*.35)*(Ls*vec3(.55,.70,.80)+up*uShC*vec3(.20,.75,.78)*.55);ice+=up*uShC*teal*.050;
  // the road, lit from below
  vec2 rn=texture(tR,uv).rg;float rd=rn.r*32.;float arc=rn.g*1024.;float run=pow(.5+.5*cos(arc*.10-uTime*2.2),8.);
  float gd=uGuide*(1.-open);vec3 gc=vec3(.03,.42,.46)*gd*(smoothstep(6.,0.,rd)*(.10+.9*ck+.30*run)*.55+smoothstep(.55,.0,abs(rd-4.6))*(.04+.34*i1.a*i1.a));
  ice+=gc;
  // window
  vec3 win=vec3(0);if(open>.0){vec2 e2=vec2(1./1024.,0);vec2 gt=vec2(texture(tF,uv+e2.xy).r-texture(tF,uv-e2.xy).r,texture(tF,uv+e2.yx).r-texture(tF,uv-e2.yx).r);
   vec2 of=(gt*vec2(uH,1.)*.16*rim+vec2(i1.a-.5,i2.a-.5)*.018*(1.-clear*.8));of*=min(1.,22./D);
   vec3 b;b.r=texture(tB,suv+of*1.25).r;b.g=texture(tB,suv+of).g;b.b=texture(tB,suv+of*.75).b;
   b=max(mix(vec3(dot(b,vec3(.3,.55,.15))),b,1.28),0.)*uWinK;win=b*mix(vec3(.36,.80,.84),vec3(.97,1.,.985),clear);win+=ck*.10*(1.-clear)*uShC;}
  vec3 c=mix(ice,win,open);c+=uShC*vec3(.16,.70,.68)*rim*(.35+.65*i1.a)*.42;
  // reflections on the wet surface
  float cs=max(dot(ni,V),0.);float F=.022+.978*pow(1.-cs,5.);vec3 r=reflect(-V,ni);
  vec3 rf=uSOn>.5?texture(tS,suv+ni.xz*vec2(.22,.5)).rgb:nightSky(vec3(r.x,abs(r.y),r.z),vQ,0.);
  vec3 b0=normalize(uBea0-vQ),b1=normalize(uBea1-vQ);vec3 sp=uBeaC*(pow(max(dot(r,b0),0.),90.)*lobe(-b0,uBeaA.x)+pow(max(dot(r,b1),0.),90.)*lobe(-b1,uBeaA.y))*.9+uHeadC*pow(max(dot(r,normalize(uHeadP-vQ)),0.),60.)*.15;
  c=mix(c,rf,F*.9)+sp*F*6.;
  // salt
  float gr=step(1.-min(f.g*.30,.35),h21(floor(w*16.)));c=mix(c,vec3(.55,.42,.32)*(L0+hl+bl+.02),gr*.8*(1.-clear)*smoothstep(70.,20.,D));
  // snow
  if(cov>.001){vec3 l=ambL(ns)*(.85+.3*i2.a);l+=uSunC*max(dot(ns,uSunD),0.)*(1.-tkOcc(vQ,uSunD));l+=headL(vQ,ns)+beaL(vQ,ns);l+=up*uShC*vec3(.25,.62,.62)*.16;
   vec3 s=vec3(.82,.88,.95)*l;s+=gc*.75;vec2 sg=floor(w*22.);float sk=step(.992,h21(sg));vec3 sn=normalize(h13(dot(sg,vec2(1.,73.)))-.5);s+=sk*pow(max(dot(normalize(V+normalize(uHeadP-vQ)),sn),0.),18.)*(hl+bl*1.5+uSunC*.6)*9.*smoothstep(45.,8.,D);
   c=mix(c,s,cov*.97);}
  float ao=1.;if(uTkOn>.5){vec3 p=(uTkI*vec4(vQ,1)).xyz;vec2 q=abs(p.xz-vec2(0,.4))-vec2(1.0,3.6);float d=length(max(q,0.));ao=mix(1.,.25,exp(-d*d*2.2)*exp(-max(-p.y,0.)*1.2));}
  c*=mix(ao,1.,open*.8);
  c+=hEdge*(uShC*vec3(.4,.95,.95)*(.07+ck*.9));c+=uPulse*uShC*vec3(.35,.9,.9)*(ck*.75*(.25+1.1*i2.a)+.03)*exp(-max(rd-4.,0.)*.11);
  col=mix(col,c,fz);}
 o=vec4(fog(col,vQ),1);}`;

/* ---------- lilies, shards ---------- */

// iA = world xz, size, opening threshold; iB = yaw, tint, palette pick, stacking height
const V_LILY = HEAD + `in vec3 aPos,aNor;in float aMat;in vec2 aUv;in vec4 iA,iB;uniform sampler2D tF,tW;uniform mat4 uVP;uniform float uH,uTime;out vec3 vQ,vN,vL;out vec2 vUv;flat out float vM;flat out vec4 vI;
void main(){vec2 u=iA.xy/FS+.5;float g=textureLod(tF,u,0.).a;float gr=smoothstep(iA.w*.55,iA.w*.55+.38,g);float ov=1.+.25*sin(clamp(gr,0.,1.)*PI);
 vec3 p=aPos;float op=smoothstep(.35,1.,gr);if(aMat>.5){float ph=.35+1.05*op;float r=length(p.xz);p.y=p.y*mix(1.5,1.,op)+r*(1.-op)*1.6;p.xz*=ph*.75;}
 p*=iA.z*gr*ov;float c=cos(iB.x),s=sin(iB.x);p.xz=mat2(c,s,-s,c)*p.xz;vec3 n=aNor;n.xz=mat2(c,s,-s,c)*n.xz;
 float e=2./512.;float h=textureLod(tW,u,0.).r,hx=textureLod(tW,u+vec2(e,0),0.).r-textureLod(tW,u-vec2(e,0),0.).r,hz=textureLod(tW,u+vec2(0,e),0.).r-textureLod(tW,u-vec2(0,e),0.).r;
 p.y+=.035+iB.w*.02+clamp(h,-1.2,1.2)*.8+(hx*p.x*uH+hz*p.z)*.25;p.x+=iA.x*uH;p.z+=iA.y;p.xz+=vec2(sin(uTime*.5+iA.x),cos(uTime*.43+iA.y))*.06;
 vQ=p;vN=n;vL=aPos;vUv=aUv;vM=aMat;vI=iB;gl_Position=gr<.01?vec4(2,2,2,1):uVP*vec4(p,1);}`;
const F_LILY = HEAD + ENV + LIGHT + `in vec3 vQ,vN,vL;in vec2 vUv;flat in float vM;flat in vec4 vI;out vec4 o;uniform vec3 uP0,uP1,uP2;void main(){vec3 n=normalize(vN),V=normalize(uEye-vQ);vec3 al;float tr=0.;float sp=0.;
 if(vM<.5){float r=length(vL.xz),a=atan(vL.z,vL.x);if(r>.97+.03*sin(a*9.+vI.x)||abs(a)<.16*r+.02)discard;float vein=smoothstep(.10,.0,abs(fract(a*2.55+.5)-.5)*r);al=mix(vec3(.05,.17,.035),vec3(.16,.30,.05),vI.y)*(.8+.5*r)+vein*.05;al=mix(al,vec3(.30,.10,.07),smoothstep(.86,.99,r)*.7);n=normalize(vec3(-vL.x*.18*r,1,-vL.z*.18*r));sp=.6;}
 else if(vM<1.5){if(dot(n,V)<0.)n=-n;vec3 pc=vI.z<.45?uP0:vI.z<.8?uP1:uP2;al=mix(pc*vec3(1.,.55,.62),mix(pc,vec3(1),.35),smoothstep(0.,.9,vUv.x));tr=.7;}
 else{al=vec3(1.,.62,.05);tr=.3;}
 float nl=dot(n,uSunD);float sh=1.-tkOcc(vQ+vec3(0,.1,0),uSunD);vec3 L=ambL(n)+uSunC*(max(nl,0.)+tr*max(-nl,0.)*.8+tr*.22)*sh+headL(vQ,n)+beaL(vQ,n);vec3 c=al*L;
 vec3 r=reflect(-V,n);float F=.03+.97*pow(1.-max(dot(n,V),0.),5.);if(sp>0.)c+=dayEnv(vec3(r.x,abs(r.y),r.z),3.)*uDay*F*.55+uSunC*pow(max(dot(r,uSunD),0.),60.)*.35*sh;
 o=vec4(fog(c,vQ),1);}`;

// Ice plates thrown through into the other half. aMat = delay, aUv = centroid from the point of impact.
const V_SHARD = HEAD + `in vec3 aPos,aNor;in float aMat;in vec2 aUv;uniform mat4 uVP;uniform float uH,uBT;uniform vec2 uC;uniform vec3 uEye,uTkC;out vec3 vQ,vN,vL;flat out float vS;
mat3 rot(vec3 a,float t){float c=cos(t),s=sin(t);a=normalize(a);return mat3(c)+(1.-c)*outerProduct(a,a)+s*mat3(0,a.z,-a.y,-a.z,0,a.x,a.y,-a.x,0);}
void main(){vec3 r=h13(floor(aUv.x*31.)+floor(aUv.y*57.)*977.);float t=uBT-aMat;vec2 d=aUv;float l=length(d);float v=mix(25.,4.,smoothstep(0.,58.,l))*(.45+.72*r.x);
 float y=v*t-4.9*t*t;vec2 out_=d/max(l,.5)*(1.5+5.5*r.y)*t*exp(-l*.02);mat3 R=rot(r-.5,t*(1.2+3.2*r.z)*(r.y>.5?1.:-1.));vec3 q=vec3((uC.x+aUv.x+out_.x)*uH,y,uC.y+aUv.y+out_.y);
 // keep the lens and the line of sight to the lorry clear
 vec3 s=uTkC-uEye;float k=clamp(dot(q-uEye,s)/dot(s,s),0.,1.);float sc=smoothstep(5.,13.,length(q-uEye))*mix(1.,smoothstep(2.,6.5,length(q-uEye-s*k)),smoothstep(1.,.85,k));vec3 p=R*aPos*sc;
 vN=R*aNor;vL=aPos;vS=r.z;vQ=p+q;gl_Position=(t<0.||y<-1.5)?vec4(2,2,2,1):uVP*vec4(vQ,1);}`;
const F_SHARD = HEAD + ENV + LIGHT + `in vec3 vQ,vN,vL;flat in float vS;out vec4 o;uniform sampler2D tI;
vec3 ev(vec3 d){return d.y>0.?dayEnv(d,1.5):dayEnv(vec3(d.x,-d.y,d.z),4.)*vec3(.35,.5,.52);}
void main(){vec3 n=normalize(vN),V=normalize(uEye-vQ);if(dot(n,V)<0.)n=-n;vec4 t=texture(tI,vL.xz/9.+vS);n=normalize(n+(vec3(t.a,t.b,t.g)-.5)*.16);
 vec3 r=reflect(-V,n);float F=.03+.97*pow(1.-max(dot(n,V),0.),5.);
 vec3 xr=vec3(ev(refract(-V,n,.74)).r,ev(refract(-V,n,.76)).g,ev(refract(-V,n,.78)).b);
 vec3 c=xr*vec3(.72,.95,.97)+vec3(.55,.85,.9)*(t.r*.7+t.g*.3+.06)*(uAmbU+uSunC*(.25+.5*abs(dot(n,uSunD))));c=mix(c,ev(r),F);
 float top=smoothstep(.0,.05,abs(vL.y)-.24);c=mix(c,vec3(.9,.95,1.)*(uAmbU+uSunC*max(dot(n,uSunD),.15)),top*smoothstep(.5,.62,t.a+.06)*.7);
 c+=uSunC*pow(max(dot(r,uSunD),0.),220.)*14.+uSunC*pow(max(dot(-V,uSunD),0.),10.)*.35;c+=beaL(vQ,n)*.4;o=vec4(fog(c,vQ),1);}`;

/* ---------- particles ---------- */

// Snow (and in summer, drifting seed fluff): a box of flakes wrapped around the eye.
const V_SNOW = HEAD + ENV + LIGHT + `uniform mat4 uVP;uniform vec3 uDrift,uVel,uRight,uUp;uniform float uSummer,uAmt;out vec2 vP;out vec3 vC;out float vZ;
void main(){int i=gl_InstanceID;vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec3 r=h13(float(i)),r2=h13(float(i)+50000.);vec3 B=vec3(54.,34.,54.);
 vec3 dr=uDrift*(.75+.5*r2.x);dr.xz+=vec2(sin(uTime*(.6+r2.x)+r2.y*30.),cos(uTime*(.5+r2.y)+r2.x*30.))*.9;
 vec3 p=mod(r*B+dr-uEye,B)-B*.5;p+=uEye;if(p.y<0.02||r2.z>uAmt){gl_Position=vec4(2,2,2,1);return;}
 vec3 rel=p-uEye;float D=length(rel);float sz=mix(.018,.034,r2.y)*mix(1.,1.5,uSummer);float bk=smoothstep(3.2,.7,D);sz=max(sz*(1.+bk*2.2),D*.00085);
 vec3 st=uVel*.016;vec3 ax=normalize(st+uUp*1e-4);vec3 sd=normalize(cross(ax,normalize(rel)));float ln=max(sz,min(length(st)*.5,.45)+sz*.4);if(uSummer>.5){ax=uUp;sd=uRight;ln=sz;}
 vec3 q=p+sd*c.x*sz+ax*c.y*ln;gl_Position=uVP*vec4(q,1);vP=c;vZ=gl_Position.w;
 vec3 L=uAmbU+uSunC*(uSummer>.5?.7+3.*pow(max(dot(normalize(rel),uSunD),0.),12.):.5);
 vec3 l=uHeadP-p;float dd=dot(l,l);l/=sqrt(dd);L+=uHeadC*smoothstep(.80,.97,dot(-l,uHeadD))*1.6/(1.+dd*.006);
 vec3 a=p-uBea0,b=p-uBea1;L+=uBeaC*(lobe(a,uBeaA.x)/(1.+dot(a,a)*.012)+lobe(b,uBeaA.y)/(1.+dot(b,b)*.012))*.8;
 vec2 u=fuv(p.xz-uShD.xz/uShD.y*p.y);vec2 e=abs(u-.5);if(max(e.x,e.y)<.5&&uSummer<.5)L+=textureLod(tLM,u,1.+p.y*.06).rgb*uShC*1.5*(1.-tkOcc(p,-uShD))*smoothstep(2.,10.,D);
 float ar=sz/max(sz,ln);vC=L*mix(.75,.55,uSummer)*smoothstep(27.,18.,D)*mix(ar,1.,.55)*(1.-bk*.82)*min(1.,sz/(D*.00085)*.8);}`;
const DEPTHF = `uniform sampler2D tD;uniform vec2 uRes,uNF;float sceneZ(){float z=texture(tD,gl_FragCoord.xy/uRes).r;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-(z*2.-1.)*(uNF.y-uNF.x));}`;
const F_SNOW = HEAD + DEPTHF + `in vec2 vP;in vec3 vC;in float vZ;out vec4 o;void main(){float r=dot(vP,vP);if(r>1.)discard;float z=sceneZ();if(z<vZ)discard;o=vec4(vC*(1.-r)*min(1.,(z-vZ)*3.),0.);}`;

// Ballistic grains. iA = p0,t0  iB = v0,seed  iC = kind (0 salt, 1 water, 2 petal, 3 ice chip),size,life,_
const V_GRIT = HEAD + ENV + LIGHT + `in vec4 iA,iB,iC;uniform mat4 uVP;uniform vec3 uRight,uUp;uniform float uSim;uniform vec3 uP0,uP1,uP2;out vec2 vP;out vec4 vC;out float vZ;flat out float vK;
void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;float t=uSim-iA.w,k=iC.x;if(t<0.||t>iC.z){gl_Position=vec4(2,2,2,1);return;}
 vec3 p,v=iB.xyz;float g=9.8;float fd=smoothstep(iC.z,iC.z*.7,t);
 if(k<.5||k>2.5){p=iA.xyz+v*t-vec3(0,.5*g*t*t,0);float vy=v.y,T=(vy+sqrt(vy*vy+2.*g*max(iA.y,0.)))/g;if(t>T){float t2=t-T;vec3 b=iA.xyz+vec3(v.x,0,v.z)*T;b.y=0.;float vb=(g*T-vy)*.38,T2=2.*vb/g;float s=min(t2,T2);p=b+vec3(v.x,0,v.z)*.45*s;p.y=max(vb*s-.5*g*s*s,.02);v=vec3(v.x*.45,s<T2?vb-g*s:0.,v.z*.45);}else v.y-=g*t;}
 else if(k<1.5){p=iA.xyz+v*t-vec3(0,.5*g*t*t,0);v.y-=g*t;if(p.y<0.)fd=0.;}
 else{float dr=(1.-exp(-t*1.6))/1.6;p=iA.xyz+v*dr;p.y-=.55*t;p+=vec3(sin(t*2.+iB.w*30.),0.,cos(t*1.7+iB.w*20.))*.25*min(t,1.);v=vec3(0);p.y=max(p.y,.05);}
 vec3 rel=p-uEye;float D=length(rel);float sz=max(iC.y,D*.0008);vec3 ax=uUp,sd=uRight;float ln=sz;
 if(k<1.5||k>2.5){float sp=length(v);vec3 a=v/max(sp,1e-3);sd=normalize(cross(a,normalize(rel))+1e-4);ax=a;ln=max(sz,min(sp*.010,.30));}
 else{float a=t*3.+iB.w*20.;vec2 z=vec2(cos(a),sin(a));ax=(uUp*z.x+uRight*z.y);sd=(uRight*z.x-uUp*z.y)*(.35+.65*abs(cos(t*4.+iB.w*9.)));}
 vec3 q=p+sd*c.x*sz+ax*c.y*ln;gl_Position=uVP*vec4(q,1);vP=c;vZ=gl_Position.w;vK=k;
 vec3 L=uAmbU*1.2+uSunC*(.65+(k>.5&&k<1.5?6.*pow(max(dot(normalize(rel),uSunD),0.),8.):0.));vec3 a=p-uBea0,b=p-uBea1;L+=uBeaC*(lobe(a,uBeaA.x)/(1.+dot(a,a)*.03)+lobe(b,uBeaA.y)/(1.+dot(b,b)*.03)+.06/(1.+dot(b,b)*.1))*1.4;
 L+=vec3(1.,.08,.03)*.8/(1.+dot(b,b)*.12)*(1.-uDay);
 vec2 u=fuv(p.xz-uShD.xz/uShD.y*max(p.y,0.));L+=textureLod(tLM,clamp(u,0.,1.),1.).rgb*uShC*1.2;
 vec3 al=k<.5?vec3(1.,.80,.60)*1.5:k<1.5?vec3(.85,.95,1.):k<2.5?(iB.w<.45?uP0:iB.w<.8?uP1:uP2):vec3(.75,.95,1.)*1.1;vC=vec4(al*L,fd*(k<1.5&&k>.5?.75*pow(min(1.,.035/iC.y),1.5)*smoothstep(.6,5.,D):smoothstep(.8,2.5,D)));}`;
const F_GRIT = HEAD + DEPTHF + `in vec2 vP;in vec4 vC;in float vZ;flat in float vK;out vec4 o;void main(){float r=dot(vP,vP);if(r>1.||sceneZ()<vZ-.02)discard;float a=vC.a*smoothstep(1.,.3,r);if(vK>1.5&&vK<2.5){float w=(1.-vP.y*vP.y)*(.62+.25*vP.y);if(abs(vP.x)>w)discard;a=vC.a;}o=vec4(vC.rgb*a,a);}`;

/* ---------- air ---------- */

const F_VOL = HEAD + ENV + LIGHT + `in vec2 vUv;out vec4 o;uniform sampler2D tD;uniform mat4 uIVP;uniform float uFrame,uVK,uNearF;
float beam(vec3 l,vec2 a,float fall){float D=dot(l,l);float x=max(dot(l.xz,a)*inversesqrt(dot(l.xz,l.xz)+1e-4)*7.-6.,0.);return (x*x*x+.03)/((1.+D*fall)*(1.+l.y*l.y*.09));}
void main(){float z=texture(tD,vUv).r;vec4 a=uIVP*vec4(vUv*2.-1.,z*2.-1.,1);vec3 w=a.xyz/a.w,d=w-uEye;float L=length(d);d/=L;
 float tm=min(L,250.);if(d.y>.001)tm=min(tm,(CEIL+2.-uEye.y)/d.y);tm=max(tm,.01);const int N=18;float j=ign(gl_FragCoord.xy+mod(uFrame,16.)*5.588238);float pt=0.;vec3 S=vec3(0);float T=1.;vec2 sk=uShD.xz/uShD.y;
 // the ray and the shaft direction in the lorry's own frame, for its shadow in the light
 vec3 to=(uTkI*vec4(uEye,1)).xyz,td=(uTkI*vec4(d,0)).xyz,tl=(uTkI*vec4(-uShD,0)).xyz;vec2 b0=vec2(cos(uBeaA.x),sin(uBeaA.x)),b1=vec2(cos(uBeaA.y),sin(uBeaA.y));
 for(int i=0;i<N;i++){float x=(float(i)+j)/float(N);float t=tm*x*sqrt(x);float dt=t-pt;pt=t;vec3 p=uEye+d*t;if(p.y<0.)break;
  float de=.0085*(exp(-p.y*.035)+.30);float nz=textureLod(tN,(p.xz+vec2(uTime*3.,p.y*2.3))/75.,1.).r;de*=.35+2.4*nz*nz;
  vec2 g=p.xz-sk*p.y,u=fuv(g);vec2 e=abs(u-.5);vec3 q=vec3(0);
  if(max(e.x,e.y)<.5){vec3 m=textureLod(tLM,u,1.+p.y*.022).rgb;if(m.r+m.g>.004){float s1=textureLod(tN,g/41.+uTime*.004,0.).r,s2=textureLod(tN,g/13.-uTime*.006,0.).r;float st=smoothstep(.30,.72,s1*.6+s2*.4);
   float oc=0.;if(uTkOn>.5){vec3 tp=to+td*t;if(dot(tp.xz,tp.xz)<900.)oc=max(bx(tp,tl,vec3(0,1.85,3.05),vec3(1.2,1.2,.9)),bx(tp,tl,vec3(0,1.75,-.9),vec3(1.2,1.0,2.6)));}
   q+=m*uShC*uVK*(.25+2.1*st*st)*(.30+1.5*exp(-p.y*.030))*smoothstep(uNearF*.25,uNearF,t)*(1.-oc);}}
  q+=uBeaC*(beam(p-uBea0,b0,.010)+beam(p-uBea1,b1,.010))*.42;
  vec3 l=p-uHeadP;float D=dot(l,l);q+=uHeadC*smoothstep(.86,.985,dot(l,uHeadD)*inversesqrt(D))/(1.+D*.012)*.32;
  S+=T*q*de*dt;T*=1.-min(de*dt*.35,.9);}
 o=vec4(S,1);}`;
const F_VBLUR = HEAD + `in vec2 vUv;out vec4 o;uniform sampler2D tX,tD;uniform vec2 uStep,uNF;float lz(vec2 u){float z=texture(tD,u).r;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-(z*2.-1.)*(uNF.y-uNF.x));}void main(){float c=lz(vUv),W=0.;vec3 s=vec3(0);for(int i=-3;i<=3;i++){vec2 u=vUv+uStep*float(i);float w=exp(-float(i*i)*.16)*exp(-abs(lz(u)-c)/(c*.06+.2));s+=texture(tX,u).rgb*w;W+=w;}o=vec4(s/W,1);}`;

/* ---------- finishing ---------- */

const F_COPY = HEAD + `in vec2 vUv;out vec4 o;uniform sampler2D tX;uniform float uK;void main(){o=vec4(texture(tX,vUv).rgb*uK,1);}`;
const F_DOWN = HEAD + `in vec2 vUv;out vec4 o;uniform sampler2D tX;uniform vec2 uPx;uniform float uFirst;vec3 s(vec2 d){vec3 c=min(texture(tX,vUv+d*uPx).rgb,vec3(60));if(uFirst>.5)c/=1.+max(c.r,max(c.g,c.b))*.06;return c;}
void main(){vec3 a=s(vec2(0))*.125+(s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2)))*.03125+(s(vec2(0,-2))+s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,2)))*.0625+(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125;o=vec4(a,1);}`;
const F_UP = HEAD + `in vec2 vUv;out vec4 o;uniform sampler2D tX,tY;uniform vec2 uPx;uniform float uK;vec3 s(float x,float y){return texture(tX,vUv+vec2(x,y)*uPx).rgb;}
void main(){vec3 a=(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))+(s(0.,-1.)+s(-1.,0.)+s(1.,0.)+s(0.,1.))*2.+s(0.,0.)*4.;o=vec4(texture(tY,vUv).rgb+a/16.*uK,1);}`;
const F_FINAL = HEAD + `in vec2 vUv;out vec4 o;uniform sampler2D tX,tG,tV,tN,tD;uniform vec2 uVs,uNF;uniform float uExp,uTime,uAsp,uWet,uFlash,uBloom,uFade,uGrain,uVol,uWarm;
float lz(vec2 u){float z=texture(tD,u).r;return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-(z*2.-1.)*(uNF.y-uNF.x));}
// the air is rendered small; weigh its texels by depth so edges stay clean
vec3 air(vec2 u){vec2 p=u*uVs-.5,i=floor(p),f=p-i;float c=lz(u),W=0.;vec3 s=vec3(0);for(int k=0;k<4;k++){vec2 o=vec2(k&1,k>>1),q=(i+o+.5)/uVs;vec2 b=mix(1.-f,f,o);float w=(b.x*b.y+.002)/(.03+abs(lz(q)-c)/c);s+=texture(tV,q).rgb*w;W+=w;}return s/W;}
vec3 aces(vec3 x){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);return clamp(b*x,0.,1.);}
void main(){vec2 u=vUv,c=u-.5;if(uWet>.001){vec2 p=u*vec2(uAsp,1.);vec2 q=vec2(p.x*.55,p.y*.16+uTime*.07);float e=.012;float h0=textureLod(tN,q,2.).r,h1=textureLod(tN,q+vec2(e,0),2.).r,h2=textureLod(tN,q+vec2(0,e),2.).r;u+=vec2(h0-h1,h0-h2)*uWet*.65;}
 vec2 ca=c*dot(c,c)*.010;vec3 x=vec3(texture(tX,u+ca).r,texture(tX,u).g,texture(tX,u-ca).b);if(uVol>.5)x+=air(u);x=mix(x,texture(tG,u).rgb,uBloom);
 x*=uExp;x*=1.-.62*pow(length(c*vec2(.95,1.05)),2.4);x=mix(x,x*vec3(1.06,1.,.90),uWarm);x+=uFlash*vec3(.92,1.,1.);
 x=aces(x*1.75);x=pow(x,vec3(1./2.2));x=mix(x,x*x*(3.-2.*x),.16);
 float g=h31(vec3(gl_FragCoord.xy,floor(uTime*24.)))-.5;x+=g*uGrain*(1.-x*.6);x*=uFade;o=vec4(x,1);}`;
