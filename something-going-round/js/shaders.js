'use strict';
// Every shader in the piece. Units are metres, z is up, the floor is z = 0.
const NA = 64, NR = 24, GX = 12, GY = 9, MAXG = GX * GY;   // threads round, threads down, gowns in the atlas
const LW = 512;                                             // limb data texture width in texels

const DEFS = `
#define NA ${NA}
#define NR ${NR}
#define GX ${GX}
#define LW ${LW}
#define PI 3.14159265
#define TAU 6.2831853
`;

const S = {};

S.full = `out vec2 vUv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); vUv=p*.5+.5; gl_Position=vec4(p,0,1);} `;

S.noise = `
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
`;

// ---------------------------------------------------------------- cloth
// Gown rows in uG: 0 pos+heading, 1 step+spin+state, 2 hoop a,b, waist z, length, 3 train,frill,stiff,flare,
// 4 and 5 neighbours, 6 weft+pattern, 7 warp+stain, 8 trim+glow, 9 lean+copyFrom+seed
S.simHead = S.noise + `
uniform sampler2D uG;
vec4 G(int g,int r){return texelFetch(uG,ivec2(g,r),0);}
ivec2 cell(int g){return ivec2((g%GX)*NA,(g/GX)*NR);}
float bell(float t){t=clamp(t,0.,1.2);return .16+.84*pow(t,.62);}
vec3 waist(int i,vec4 g0,vec4 g2,vec4 g9){
  float a=TAU*float(i)/float(NA)+g0.w; vec2 c=vec2(cos(a),sin(a));
  return vec3(c*.118+g9.xy*g2.z, g0.z+g2.z-dot(c,g9.xy)*.135);
}
float lenAt(int i,vec4 g2,vec4 g3){
  float th=TAU*float(i)/float(NA); float back=smoothstep(.1,1.,-cos(th));
  return g2.w+g3.x*back;
}`;

S.predict = S.simHead + `
uniform sampler2D uP,uV; uniform float uDt,uFrac,uTime,uFirst;
layout(location=0) out vec4 oP; layout(location=1) out vec4 oO;
void main(){
  ivec2 t=ivec2(gl_FragCoord.xy); int g=(t.y/NR)*GX+t.x/NA; int i=t.x%NA,j=t.y%NR;
  vec4 g1=G(g,1); if(g1.w<.5){oP=vec4(0);oO=vec4(0);return;}
  vec4 g0=G(g,0),g2=G(g,2),g3=G(g,3),g9=G(g,9);
  float s=float(j)/float(NR-1);
  if(g1.w>1.5 && g9.z<-.5){                       // dressed from nothing: laid over the hoop
    float th=TAU*float(i)/float(NA); float r=bell(s)*(1.+.05*sin(th*9.+float(g))*s);
    vec2 q=vec2(cos(th)*g2.y,sin(th)*g2.x)*r; q.x-=g3.x*s*s*smoothstep(.1,1.,-cos(th));
    float c=cos(g0.w),n=sin(g0.w);
    vec3 p=vec3(mat2(c,n,-n,c)*q,g2.z*(1.-s)+.03); if(j==0)p=waist(i,g0,g2,g9);
    oP=vec4(p,0);oO=vec4(p,0);return;
  }
  ivec2 src=t; if(g1.w>1.5) src=cell(int(g9.z+.5))+ivec2(i,j);   // a copy: the parent's cloth, thread for thread
  vec4 p=texelFetch(uP,src,0); vec3 v=texelFetch(uV,src,0).xyz;
  if(uFirst>.5){ float ex=G(g,4).w,c=cos(ex),n=sin(ex); mat2 m=mat2(c,n,-n,c); p.xy=m*p.xy; v.xy=m*v.xy; }
  vec3 old=p.xyz-vec3(g1.xy*uFrac,0);
  v.z-=9.81*uDt;
  // most of the air under a gown travels with it
  vec2 air=g1.xy*60.*.8+vec2(-old.y,old.x)*g1.z*60.*.75;
  v.xy=air+(v.xy-air)*exp(-2.6*uDt); v.z*=exp(-3.5*uDt);
  // the room's own draught, too small to see and enough to keep silk alive
  vec2 w=vec2(vn(old.xy*1.3+uTime*.5+float(g)*3.1),vn(old.yx*1.3-uTime*.4+float(g)*7.7))-.5;
  v.xy+=w*uDt*2.2*s;
  vec3 np=old+v*uDt;
  if(j==0) np=waist(i,g0,g2,g9);
  oP=vec4(np,p.w); oO=vec4(old,0);
}`;

S.solve = S.simHead + `
uniform sampler2D uP; uniform int uLast;
out vec4 oP;
void main(){
  ivec2 t=ivec2(gl_FragCoord.xy); int g=(t.y/NR)*GX+t.x/NA; int i=t.x%NA,j=t.y%NR;
  vec4 g1=G(g,1); vec4 P=texelFetch(uP,t,0); if(g1.w<.5||j==0){oP=P;return;}
  ivec2 c0=cell(g); vec3 p=P.xyz;
  vec4 g0=G(g,0),g2=G(g,2),g3=G(g,3);
  float len=lenAt(i,g2,g3), lr=len/float(NR-1);
  float sj=lr*float(j);
  float fr=j>=NR-3?g3.y:1.;
  float la=TAU*(.135+g3.w*sj)/float(NA)*fr;
  vec3 sum=vec3(0); float n=0.;
  #define Q(di,dj) texelFetch(uP,c0+ivec2((i+(di)+NA)%NA,j+(dj)),0).xyz
  #define C(q,L,kS,kC,w) {vec3 d=(q)-p;float l=max(length(d),1e-5);float e=l-(L);sum+=d/l*e*(e>0.?(kS):(kC))*(w);n+=1.;}
  C(Q(-1,0),la,1.,.12,.5) C(Q(1,0),la,1.,.12,.5)
  C(Q(0,-1),lr,1.,.35,(j==1?1.:.5))
  if(j<NR-1) C(Q(0,1),lr,1.,.35,.5)
  float ld=sqrt(la*la+lr*lr);
  C(Q(-1,-1),ld,.30,.0,.5) C(Q(1,-1),ld,.30,.0,.5)
  if(j<NR-1){ C(Q(-1,1),ld,.30,.0,.5) C(Q(1,1),ld,.30,.0,.5) }
  C(Q(-2,0),la*1.8,0.,g3.z,.5) C(Q(2,0),la*1.8,0.,g3.z,.5)
  C(Q(-3,0),la*2.55,0.,g3.z*.8,.5) C(Q(3,0),la*2.55,0.,g3.z*.8,.5)
  if(j>2) C(Q(0,-2),lr*1.9,0.,.12,.5)
  if(j<NR-2) C(Q(0,2),lr*1.9,0.,.12,.5)
  p+=sum/n*2.3;
  // no thread may be further from the waist than it is long
  vec3 w0=texelFetch(uP,c0+ivec2(i,0),0).xyz; vec3 dw=p-w0; float lw=length(dw); if(lw>sj*1.01)p=w0+dw*(sj*1.01/lw);
  float hit=0.;
  { // the hoop underneath
    float c=cos(g0.w),s=sin(g0.w); vec2 q=mat2(c,-s,s,c)*p.xy; vec2 e=q/vec2(g2.y,g2.x);
    float t1=(g2.z+g0.z-p.z)/g2.z; float r=length(e),b=bell(t1);
    if(t1<1.15&&r<b&&r>1e-4){ vec2 k=q*(b/r); q=mix(q,k,.85); hit=1.; }
    // gathered at the waist into pleats, and each thread remembers which pleat it belongs to
    float th=TAU*float(i)/float(NA),kn=floor(6.+3.*g3.w+mod(float(g)*3.7,3.)); th+=sin(th*kn+1.5*sin(th*2.+float(g)*1.7)+.9*sin(th*3.+float(g)*2.9))*.16/kn; vec2 h=normalize(vec2(cos(th)*g2.y,sin(th)*g2.x));
    float rq=length(q); q=mix(q,h*rq,(.004+.008*hit)*smoothstep(0.,.3,rq)); p.xy=mat2(c,s,-s,c)*q;
  }
  for(int k=4;k<6;k++){ // whoever is standing too close
    vec4 o=G(g,k); if(o.z>0.){ vec2 d=p.xy-o.xy; float r=length(d); float R=o.z*bell((1.05-p.z)/1.05); if(r<R&&r>1e-4) p.xy+=d/r*(R-r)*.5; }
  }
  if(p.z<.012){p.z=.012;hit=max(hit,.6);}
  oP=vec4(p,hit);
}`;

S.velocity = S.simHead + `
uniform sampler2D uP,uO; uniform float uDt,uFull;
out vec4 oV;
void main(){
  ivec2 t=ivec2(gl_FragCoord.xy); int g=(t.y/NR)*GX+t.x/NA;
  vec4 g1=G(g,1); if(g1.w<.5){oV=vec4(0);return;}
  vec4 P=texelFetch(uP,t,0); vec3 v=(P.xyz-texelFetch(uO,t,0).xyz)/uDt;
  vec3 body=vec3(g1.xy/uFull+vec2(-P.y,P.x)*g1.z/uFull,0);
  if(P.w>.9) v.xy=mix(v.xy,body.xy,.16); else if(P.w>.3) v.xy*=.93;
  float l=length(v); if(l>14.) v*=14./l;
  if(any(isnan(v))) v=vec3(0);
  oV=vec4(v,0);
}`;

// Normals, tangents and the dark in the bottom of the folds, once per frame.
S.normals = S.simHead + `
uniform sampler2D uP;
layout(location=0) out vec4 oN; layout(location=1) out vec4 oT;
void main(){
  ivec2 t=ivec2(gl_FragCoord.xy); int g=(t.y/NR)*GX+t.x/NA; int i=t.x%NA,j=t.y%NR; ivec2 c0=cell(g);
  #define R(di,dj) texelFetch(uP,c0+ivec2((i+(di)+NA)%NA,clamp(j+(dj),0,NR-1)),0).xyz
  vec3 p=R(0,0),a=R(1,0)-R(-1,0),b=R(0,1)-R(0,-1);
  vec3 n=normalize(cross(b,a)+vec3(0,0,1e-6));
  vec3 m1=(R(2,0)+R(-2,0))*.5-p, m2=(R(4,0)+R(-4,0))*.5-p;
  float cav=dot(m1,n)*7.+dot(m2,n)*3.6;
  float squeeze=length(a);
  oN=vec4(n,clamp(1.-cav,.12,1.35)); oT=vec4(normalize(b+1e-5),squeeze);
}`;

// ---------------------------------------------------------------- shared lighting
S.light = `
uniform sampler2D uSh0,uSh1; uniform vec4 uShR; uniform vec3 uLs[8]; uniform int uK;
uniform vec3 uL,uLc,uAmb,uSky,uEye; uniform float uLr,uBelow,uAbove,uTime,uFever,uBeat;
const vec3 HZ=vec3(1.0,.965,.90);
float shadowAt(vec3 P,float bias,float soft,vec2 fc){
  if(uAbove<.002) return 0.;
  float s=0.,n=ign(fc)*TAU; vec2 o=vec2(cos(n),sin(n));
  for(int i=0;i<uK;i++){
    vec3 L=uLs[i]; float k=L.z/max(L.z-P.z,.06); vec2 F=L.xy+(P.xy-L.xy)*k;
    o=mat2(-.737,.675,-.675,-.737)*o; 
    vec2 uv=(F+o*(.012+.02*float(i&3)/3.)-uShR.xy)*uShR.zw*.5+.5;
    float h=(i<4?texture(uSh0,uv)[i]:texture(uSh1,uv)[i-4])*2.8;
    s+=smoothstep(bias,bias+soft,h-P.z);
  }
  return 1.-s/float(uK);
}
vec3 candle(vec3 P){ vec3 d=uL-P; return uLc/(1.+dot(d,d)/(uLr*uLr)); }
float ggx(float nh,float a){float a2=a*a;float d=nh*nh*(a2-1.)+1.;return a2/(PI*d*d);}
// what polished things see when they look up: a dark ceiling and too many candles
vec3 room(vec3 r){
  float up=max(r.z,0.);
  vec3 c=mix(vec3(.05,.03,.025),vec3(.30,.20,.13),smoothstep(-.2,1.,r.z));
  vec2 q=r.xy/max(.25+r.z,.15)*3.; vec2 g=abs(fract(q)-.5); float f=exp(-dot(g,g)*42.)*up;
  return c+vec3(1.,.72,.42)*f*1.9;
}
`;

// ---------------------------------------------------------------- the gowns
S.clothVS = `
uniform int uK;
uniform sampler2D uP,uN,uT,uG; uniform mat4 uVP;
uniform vec3 uLs[8]; uniform vec4 uShR;
layout(location=0) in vec2 aIJ;
#ifdef SHADOW
flat out int vK; out float vZ;
#else
out vec3 vPos,vN,vTn; out vec2 vS; out float vAo,vSq; flat out int vG;
#endif
ivec2 cell(int g){return ivec2((g%GX)*NA,(g/GX)*NR);}
void main(){
#ifdef SHADOW
  int g=gl_InstanceID/uK; vK=gl_InstanceID%uK;
#else
  int g=gl_InstanceID;
#endif
  vec4 g1=texelFetch(uG,ivec2(g,1),0);
  if(g1.w<.5){gl_Position=vec4(2,2,2,1);return;}
  vec4 g0=texelFetch(uG,ivec2(g,0),0); ivec2 c=cell(g); int j=int(aIJ.y);
  float fi=aIJ.x; int i0=int(floor(fi)); float f=fi-float(i0);
  #define TP(k) texelFetch(uP,c+ivec2((i0+(k)+NA)%NA,j),0).xyz
  vec3 p;
#ifdef SHADOW
  p=TP(0);
  p.xy+=g0.xy; vec3 L=uLs[vK]; float w=(L.z-p.z)/L.z; vZ=p.z;
  gl_Position=vec4((L.xy*w+(p.xy-L.xy)-uShR.xy*w)*uShR.zw,0,w);
#else
  if(f<.01){p=TP(0);} else {vec3 a=TP(-1),b=TP(0),d=TP(1),e=TP(2); p=(-a+9.*b+9.*d-e)/16.;}
  #define TN(k) texelFetch(uN,c+ivec2((i0+(k)+NA)%NA,j),0)
  #define TT(k) texelFetch(uT,c+ivec2((i0+(k)+NA)%NA,j),0)
  vec4 n=mix(TN(0),TN(1),f),t=mix(TT(0),TT(1),f);
  p.xy+=g0.xy; vPos=p; vN=n.xyz; vAo=n.w; vTn=t.xyz; vSq=t.w; vS=vec2(fi/float(NA),aIJ.y/float(NR-1)); vG=g;
  gl_Position=uVP*vec4(p,1);
#endif
}`;

S.shadowFS = `
flat in int vK; in float vZ;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){ float h=clamp(vZ/2.8,.004,1.); o0=vec4(0);o1=vec4(0); vec4 e=vec4(equal(ivec4(vK%4),ivec4(0,1,2,3)))*h; if(vK<4)o0=e; else o1=e; }`;

S.clothFS = S.noise + S.light + `
uniform sampler2D uG,uEmb; uniform float uDetail;
in vec3 vPos,vN,vTn; in vec2 vS; in float vAo,vSq; flat in int vG;
out vec4 o;
vec4 G(int r){return texelFetch(uG,ivec2(vG,r),0);}
void main(){
  vec4 g2=G(2),g3=G(3),g6=G(6),g7=G(7),g8=G(8),g9=G(9);
  vec3 V=normalize(uEye-vPos); vec3 N=normalize(vN); vec3 T=normalize(vTn);
  if(dot(N,V)<0.) N=-N;
  float len=g2.w; float s=vS.y;
  // embroidery: eight repeats round the hem; the pattern sheet has one motif set per channel
  float seed=g9.w; vec2 uv=vec2(vS.x*8.+seed*7.,s);
  vec4 em=texture(uEmb,uv);
  int pat=int(g6.w+.5); float thread=pat==0?em.r:pat==1?em.g:pat==2?em.b:em.r*.45*smoothstep(.55,.75,s);
  float hem=smoothstep(.93,.955,s);
  float lace=em.a;
  if(s>.955&&lace<.35&&uDetail>.2) discard;
  // crushed silk: where the weave is squeezed it wrinkles
  float want=TAU*(.135+g3.w*s*len)/float(NA)*2.; float sq=clamp(1.-vSq/max(want,1e-3),0.,1.);
  vec2 cu=vec2(vS.x*NAF,s*18.);
  float wr=(vn(cu*vec2(1.7,.55)+seed*31.)-.5)+(vn(cu*vec2(4.1,1.3)+seed*17.)-.5)*.5;
  vec3 B=normalize(cross(N,T));
  float dw=(vn(cu*vec2(1.7,.55)+vec2(.35,0)+seed*31.)-.5)-(vn(cu*vec2(1.7,.55)-vec2(.35,0)+seed*31.)-.5);
  float dv=(vn(cu*vec2(1.7,.55)+vec2(0,.35)+seed*31.)-.5)-(vn(cu*vec2(1.7,.55)-vec2(0,.35)+seed*31.)-.5);
  N=normalize(N+(B*dw*(.10+.75*sq)+T*dv*.10)*uDetail);
  float nv=clamp(dot(N,V),0.,1.);
  float ao=clamp(vAo,0.12,1.25)*mix(.75,1.,smoothstep(.0,.25,s));
  // --- lit from above: shot silk, one colour along the thread, another across it
  vec3 L=normalize(uL-vPos); float nl=dot(N,L);
  float sh=shadowAt(vPos,.11,.16,gl_FragCoord.xy);
  vec3 H=normalize(L+V); float nh=max(dot(N,H),0.);
  float turn=pow(1.-nv,1.6);
  vec3 dye=mix(g6.rgb,g7.rgb,clamp(turn*1.25+.10*wr,0.,1.));
  vec3 gold=vec3(1.,.70,.34);
  vec3 trim=g8.rgb;
  dye=mix(dye,trim,hem*.9);
  vec3 kd=mix(dye,gold*.42,thread*.85);
  vec3 lc=candle(vPos)*sh;
  float dif=max(nl*.86+.14,0.);
  float back=pow(max(-nl,0.),1.)*.32;
  float tH=dot(T,H),bH=dot(B,H);
  float satin=pow(max(1.-tH*tH,0.),30.)*.42+pow(max(1.-bH*bH,0.),70.)*.30;
  satin*=smoothstep(-.05,.35,nl);
  vec3 spec=vec3(ggx(nh,.36)*.20+satin)*mix(vec3(1.),dye*1.6,.55);
  spec=mix(spec,gold*(ggx(nh,.22)*.5+.12),thread*.9);
  float sheen=pow(1.-nv,3.5)*.55;
  vec3 up=mix(uAmb*.45,uSky,N.z*.5+.5);
  vec3 c=kd*(lc*(dif*ao+back)+up*ao*ao);
  c+=lc*spec*max(nl+.1,0.)*ao;
  c+=dye*sheen*(up*1.2+lc*.25*max(nl+.4,0.))*ao;
  c+=thread*gold*room(reflect(-V,N))*.35*uSky*3.*ao;
  c+=g8.w*mix(vec3(.05,.75,.6),dye,.2)*(turn*.9+.12);
  // --- lit from below: a stained thing on a glass slide
  float path=1./max(abs(dot(normalize(vN),V)),.16);
  vec3 stain=mix(vec3(1.)-g7.a*vec3(.10,.42,.30),dye,.18);
  vec3 ab=g7.a*mix(vec3(.10,.40,.24),1.-dye,g7.a>1.4?1.:.55);   // the one in tan takes a different stain
  float gran=uBelow>.002?vn(cu*vec2(1.2,2.4)+seed*9.)*.5+vn(cu*vec2(3.2,6.)+seed*5.)*.5:0.;
  vec3 m=HZ*exp(-ab*(.60*path+.45*thread+1.1*(gran-.4))*(.7+.45*(1.-vAo)+.3*hem));
  o=vec4(c*uAbove+m*uBelow,1);
}`.replace(/NAF/g, NA.toFixed(1));

// ---------------------------------------------------------------- limbs: arms, wigs, columns, chandeliers
// 4 texels each: A+ra, B+rb, rgb+material, squash axis (length = amount)
S.limbVS = `
uniform int uK;
uniform sampler2D uD; uniform mat4 uVP; uniform vec3 uLs[8]; uniform vec4 uShR; uniform int uBase; uniform vec3 uShiftK;
layout(location=0) in vec3 aP;   // unit direction xyz with x along the bone; sign of x picks the end
#ifdef SHADOW
flat out int vK; out float vZ;
#else
out vec3 vPos,vN; out vec4 vLoc; flat out vec4 vCol; flat out vec4 vAx;
#endif
void main(){
#ifdef SHADOW
  int id=uBase+gl_InstanceID/uK; vK=gl_InstanceID%uK;
#else
  int id=uBase+gl_InstanceID;
#endif
  ivec2 t=ivec2((id*4)%LW,(id*4)/LW);
  vec4 A=texelFetch(uD,t,0),B=texelFetch(uD,t+ivec2(1,0),0),C=texelFetch(uD,t+ivec2(2,0),0),Q=texelFetch(uD,t+ivec2(3,0),0);
  vec3 ax=B.xyz-A.xyz; float L=length(ax); ax=L>1e-5?ax/L:vec3(0,0,1);
  vec3 u=normalize(abs(ax.z)<.9?cross(ax,vec3(0,0,1)):cross(ax,vec3(0,1,0))),v=cross(ax,u);
  bool e=aP.x>0.||(aP.x==0.&&gl_VertexID%2==1);
  float r=e?B.w:A.w;
  vec3 n=normalize(aP.x*ax+aP.y*u+aP.z*v);
  vec3 o=n*r; float q=length(Q.xyz); if(q>.01){vec3 k=Q.xyz/q; o-=k*dot(o,k)*q; n=normalize(n+k*dot(n,k)*q*2.);}
  vec3 p=(e?B.xyz:A.xyz)+o;
#ifdef SHADOW
  vec3 S=uLs[vK]; float w=(S.z-p.z)/S.z; vZ=p.z;
  gl_Position=vec4((S.xy*w+(p.xy-S.xy)-uShR.xy*w)*uShR.zw,0,w);
#else
  vPos=p; vN=n; vCol=C; vAx=vec4(ax,L); vLoc=vec4(clamp((e?1.:0.)+aP.x*r/max(L,.001)*.0,0.,1.),atan(aP.z,aP.y),length(aP.yz),max(A.w,B.w));
  gl_Position=uVP*vec4(p,1);
#endif
}`;

S.limbFS = S.noise + S.light + `
in vec3 vPos,vN; in vec4 vLoc; flat in vec4 vCol; flat in vec4 vAx;
uniform float uDetail;
out vec4 o;
void main(){
  vec3 N=normalize(vN),V=normalize(uEye-vPos); int mat=int(vCol.w+.5); vec3 k=vCol.rgb;
  float rough=.5,metal=0.,sp=.3,dens=.3; vec3 mst=vec3(.12,.42,.28); float ao=1.;
  if(mat==2){ // a wig: ropes of powdered hair wound into a bun
    vec3 u=normalize(abs(vAx.z)<.9?cross(vAx.xyz,vec3(0,0,1)):cross(vAx.xyz,vec3(0,1,0))),v=cross(vAx.xyz,u);
    vec2 q=vec2(dot(N,u),dot(N,v)); float a=atan(q.y,q.x),r=length(q)*1.2+dot(N,vAx.xyz)*-.35+(vLoc.x-.5)*.8;
    float w=a/TAU*2.+r*3.1; float f=abs(fract(w)-.5)*2.; vec2 fl=vec2(w*11.,a*1.6+r*3.);
    float strand=vn(fl)*.6+vn(fl*vec2(2.3,1.7)+5.)*.4;
    ao=mix(.50,1.,smoothstep(0.,.36,f))*(.70+.55*strand);
    vec3 rd=normalize(u*q.x+v*q.y+1e-4-vAx.xyz*.3); N=normalize(N+rd*(fract(w)-.5)*.45*uDetail*smoothstep(0.,.3,length(q))+(strand-.5)*.55*uDetail*rd);
    rough=.5; sp=.4; dens=2.1; mst=vec3(.62,.82,.30);
    dens*=.72+.6*vn(vPos.xy*46.)+.35*vn(vPos.xy*19.+7.);
  } else if(mat==3){ metal=1.; rough=.24; sp=1.; dens=.9; mst=vec3(.3,.42,.55); }
  else if(mat==4){ rough=.18; sp=1.; dens=.5; }
  else if(mat==5){ o=vec4(k*uAbove*6.+HZ*uBelow*.9,1); return; }
  else if(mat==1){ rough=.45; sp=.45; dens=.45; }
  else if(mat==6){ rough=.8; sp=.05; dens=.7; }
  else if(mat==8){ // ostrich plume: a quill and a great many barbs
    vec3 u=normalize(cross(vAx.xyz,vec3(.0,.02,1.))); float x=dot(N,u); float al=vLoc.x*vAx.w; float bar=vn(vec2(al*90.+abs(x)*14.+vAx.x*40.,x*3.+vAx.y*30.)); 
    if(abs(x)>.52+.55*bar) discard; ao=mix(.45,1.1,bar)*(1.-.35*smoothstep(.09,.0,abs(x))); N=normalize(N+vec3(0,0,.6)); rough=.7; sp=.12; dens=.25; }
  else if(mat==9){ // a ruffle of lace, edge on
    float a=vLoc.y,rim=vLoc.z; float sc=.5+.5*sin(a*13.); if(rim>.90+.09*sc&&uDetail>.3) discard; ao=mix(.55,1.05,sc)*(rim>.72?1.:.8); if(rim>.80&&rim<.86&&sin(a*39.)>.55&&uDetail>.5) discard; rough=.75; sp=.08; dens=.2; }
  else if(mat==7){ rough=.55; sp=.25; dens=.55; mst=vec3(.35,.5,.35); // a fluted column
    if(vAx.w>1.){ float fl=sin(vLoc.y*14.); vec3 u=normalize(cross(vAx.xyz,vec3(0,1,0))),v=cross(vAx.xyz,u); vec3 tg=-sin(vLoc.y)*u+cos(vLoc.y)*v; N=normalize(N+tg*cos(vLoc.y*14.)*.55*uDetail); ao=mix(.5,1.,smoothstep(-1.,.1,fl)); }
    k*=.75+.45*fbm(vPos.xz*vec2(2.,.7)+vPos.yy); }
  vec3 L=normalize(uL-vPos); float nl=dot(N,L); vec3 H=normalize(L+V);
  float sh=shadowAt(vPos,.09,.10,gl_FragCoord.xy); vec3 lc=candle(vPos)*sh;
  float nv=max(dot(N,V),0.);
  float up=N.z*.5+.5; vec3 am=mix(uAmb*.5,uSky,up)*ao;
  vec3 c=k*(1.-metal)*(lc*max(nl*.85+.15,0.)*ao+am);
  vec3 f0=mix(vec3(.05),k,metal);
  c+=lc*f0*ggx(max(dot(N,H),0.),rough*rough+.02)*max(nl,0.)*mix(1.6,1.,metal)*ao;
  c+=(f0+(1.-f0)*pow(1.-nv,5.)*.5)*room(reflect(-V,N))*uSky*3.2*sp*ao;
  float path=min(1./max(nv,.2),3.);
  if(mat==2) path=mix(1.,path,.35);
  vec3 m=HZ*exp(-mst*dens*path*.8);
  o=vec4(c*uAbove+m*uBelow,1);
}`;

// ---------------------------------------------------------------- trays: red discs, dished in the middle
S.trayVS = `
uniform int uK;
uniform sampler2D uD; uniform mat4 uVP; uniform int uBase; uniform vec3 uLs[8]; uniform vec4 uShR;
layout(location=0) in vec3 aP;
#ifdef SHADOW
flat out int vK; out float vZ;
#else
out vec3 vPos,vN; out vec2 vQ; flat out vec4 vI;
#endif
float prof(float r){return .075+.13*pow(smoothstep(.12,.72,r),1.4)-.21*pow(smoothstep(.70,1.,r),2.2);}
void main(){
#ifdef SHADOW
  int id=uBase+gl_InstanceID/uK; vK=gl_InstanceID%uK;
#else
  int id=uBase+gl_InstanceID;
#endif
  ivec2 t=ivec2((id*4)%LW,(id*4)/LW);
  vec4 A=texelFetch(uD,t,0),B=texelFetch(uD,t+ivec2(1,0),0);  // centre+radius, normal+turn
  vec3 z=normalize(B.xyz),x=normalize(cross(vec3(0,1,.01),z)),y=cross(z,x);
  float r=length(aP.xy); float h=prof(r)*aP.z; float e=.02;
  float dh=(prof(min(r+e,1.))-prof(max(r-e,0.)))/(2.*e)*aP.z;
  vec2 dir=r>1e-4?aP.xy/r:vec2(1,0);
  vec3 n=normalize(vec3(-dir*dh,aP.z)); 
  vec3 p=A.xyz+(x*aP.x+y*aP.y+z*h)*A.w;
#ifdef SHADOW
  vec3 S=uLs[vK]; float w=(S.z-p.z)/S.z; vZ=p.z;
  gl_Position=vec4((S.xy*w+(p.xy-S.xy)-uShR.xy*w)*uShR.zw,0,w);
#else
  vPos=p; vN=x*n.x+y*n.y+z*n.z; float c=cos(B.w),s=sin(B.w); vQ=mat2(c,s,-s,c)*aP.xy; vI=texelFetch(uD,t+ivec2(2,0),0);
  gl_Position=uVP*vec4(p,1);
#endif
}`;
S.trayFS = S.noise + S.light + `
in vec3 vPos,vN; in vec2 vQ; flat in vec4 vI; out vec4 o;
void main(){
  vec3 N=normalize(vN),V=normalize(uEye-vPos); float r=length(vQ);
  float a=atan(vQ.y,vQ.x);
  float line=smoothstep(.012,.0,abs(r-.93))+smoothstep(.01,.0,abs(r-.885))*.8;
  float petal=smoothstep(.02,.0,abs(r-(.70+.05*cos(a*12.))))*.7;
  float gl=clamp(line+petal,0.,1.);
  // four glasses, because it carries four of them
  vec3 glass=vec3(0); float gm=0.;
  for(int i=0;i<4;i++){ float t=float(i)*PI*.5+.785; vec2 q=vQ-vec2(cos(t),sin(t))*.33; float d=length(q);
    gm=max(gm,smoothstep(.150,.140,d)); glass+=vec3(1.,.93,.78)*(smoothstep(.014,.0,abs(d-.142))*.9+smoothstep(.01,0.,abs(d-.09))*.25)+vec3(1.)*smoothstep(.03,.0,length(q-vec2(.05,.06)))*1.4;
    N=normalize(N+vec3(q*7.*smoothstep(.15,.10,d),0)*.6);
    gl*=smoothstep(.13,.15,d); }
  vec3 k=mix(vI.rgb,vec3(1.,.72,.36)*.8,gl); k=mix(k,vec3(.86,.62,.26),gm*.62);
  float metal=gl;
  vec3 L=normalize(uL-vPos); float nl=dot(N,L); vec3 H=normalize(L+V); vec3 lc=candle(vPos)*shadowAt(vPos,.1,.10,gl_FragCoord.xy);
  vec3 c=k*(lc*max(nl*.9+.1,0.)*(1.-metal*.6)+mix(uAmb*.4,uSky,N.z*.5+.5));
  vec3 f0=mix(vec3(.06),k,metal);
  c+=lc*f0*(ggx(max(dot(N,H),0.),.10)*.6+ggx(max(dot(N,H),0.),.3))*max(nl,0.);
  c+=(f0+.35*pow(1.-max(dot(N,V),0.),4.))*room(reflect(-V,N))*uSky*3.; c+=glass*gm*(lc*.35+uSky*.7);
  float thick=.35+.9*smoothstep(.1,.72,r)-.5*smoothstep(.8,1.,r);
  vec3 m=HZ*exp(-vec3(.06,.55,.46)*thick*1.05);
  o=vec4(c*uAbove+m*uBelow,1);
}`;

// ---------------------------------------------------------------- the guest's twenty faces
S.plateVS = `
uniform sampler2D uD; uniform mat4 uVP; uniform int uBase;
layout(location=0) in vec3 aP;   // barycentric-ish: corner id, inset flag, side
out vec3 vPos,vN,vB; out float vEdge; flat out vec4 vI,vC2;
void main(){
  int id=uBase+gl_InstanceID; ivec2 t=ivec2((id*4)%LW,(id*4)/LW);
  vec4 A=texelFetch(uD,t,0),X=texelFetch(uD,t+ivec2(1,0),0),Z=texelFetch(uD,t+ivec2(2,0),0),C=texelFetch(uD,t+ivec2(3,0),0);
  vec3 x=X.xyz,z=Z.xyz,y=cross(z,x);
  int k=int(aP.x); float a=float(k)*TAU/3.+PI/2.; vec2 d=k<3?vec2(cos(a),sin(a)):vec2(0);
  float R=A.w*(aP.y>.5?.90:.985); vec3 p=A.xyz+(x*d.x+y*d.y)*R+z*(aP.z*.028+(aP.y>.5?.012:0.)*sign(aP.z))*A.w*1.4;
  vB=k==0?vec3(1,0,0):k==1?vec3(0,1,0):k==2?vec3(0,0,1):vec3(1./3.); if(aP.y>.5) vB=mix(vec3(1./3.),vB,.905);
  vEdge=aP.y; vPos=p; vN=normalize(z*sign(aP.z+.001)+(x*d.x+y*d.y)*(aP.y>.5?0.:.9)); vI=vec4(C.rgb,Z.w); vC2=vec4(C.a,X.w,0,0);
  gl_Position=uVP*vec4(p,1);
}`;
S.plateFS = S.noise + S.light + `
in vec3 vPos,vN,vB; in float vEdge; flat in vec4 vI,vC2; out vec4 o;
void main(){
  vec3 N=normalize(vN),V=normalize(uEye-vPos); if(dot(N,V)<0.)N=-N;
  float m=min(vB.x,min(vB.y,vB.z)), fw=fwidth(m)+.002;
  vec2 q=vec2((vB.y-vB.z)*.866,vB.x-(vB.y+vB.z)*.5);        // face-on coordinates, one corner up
  float gold=smoothstep(.030+fw,.030,m)+smoothstep(.008+fw,.008,abs(m-.075))+smoothstep(.005+fw,.005,abs(m-.10));
  // a mask on every face
  vec2 e=vec2(abs(q.x)-.20,q.y-.02); e=mat2(.94,-.34,.34,.94)*e; float eye=length(e*vec2(1.,2.1))-.105;
  float brow=abs(length((e-vec2(.02,-.05))*vec2(1.,1.15))-.17); brow=max(brow,-(e.y-.045));
  float nose=max(abs(q.x)-.028-.02*smoothstep(.1,-.25,q.y),abs(q.y+.11)-.13);
  float lip=abs(length(vec2(q.x,(q.y+.30)*1.9+abs(q.x)*.25))-.085);
  float line=min(min(abs(eye),brow),min(abs(nose),lip));
  gold+=smoothstep(.010+fw,.010,line)*step(.12,m);
  float rays=smoothstep(.5,.0,abs(fract(atan(q.y+.02,q.x)*24./TAU)-.5)/ (.12+fw*4.))*smoothstep(.40,.46,length(q))*step(.12,m)*.45; gold+=rays;
  float hole=smoothstep(.0+fw,-fw,eye);
  gold=clamp(gold,0.,1.)*(1.-hole);
  vec3 lac=vI.rgb*(.75+.5*fbm(q*5.+vC2.x*9.)); vec3 k=mix(lac,vec3(1.,.70,.32),gold); k=mix(k,vec3(.004),hole);
  float rough=mix(.16,.26,gold);
  N=normalize(N+(.5-fbm(q*9.+vC2.x*3.))*.10*vec3(q,0.));
  vec3 L=normalize(uL-vPos); float nl=dot(N,L); vec3 H=normalize(L+V); vec3 lc=candle(vPos);
  float nv=max(dot(N,V),0.);
  vec3 c=k*(lc*max(nl*.8+.2,0.)*(1.-gold*.7)+uSky*.8);
  vec3 f0=mix(vec3(.07),k,gold);
  c+=lc*f0*ggx(max(dot(N,H),0.),rough)*max(nl,0.)*.9;
  c+=(f0+(1.-f0)*pow(1.-nv,5.))*room(reflect(-V,N))*uSky*5.;
  c+=hole*vI.rgb*vec3(1.6,2.2,2.)*(1.+.5*sin(uTime*3.+vC2.x*TAU))*vI.a;
  vec3 mm=HZ*exp(-(1.-vI.rgb)*(.95+.8*gold+.5*(1.-smoothstep(0.,.05,m))));
  o=vec4(c*uAbove+mm*uBelow,1);
}`;

// ---------------------------------------------------------------- the floor
S.floorVS = `uniform mat4 uVP; uniform vec4 uRect; out vec3 vPos;
void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1); vPos=vec3(mix(uRect.xy,uRect.zw,q),0); gl_Position=uVP*vec4(vPos,1);} `;
S.floorFS = S.noise + S.light + `
in vec3 vPos; out vec4 o;
uniform sampler2D uFloor,uOcc; uniform vec4 uPuff[24]; uniform vec3 uPuffC; uniform float uRiver,uHaze; uniform sampler2D uTile;
float river(float y){return -13.4-1.5*sin(y*.17+.6)-.35*sin(y*.41);}
const float E=${(1.6).toFixed(2)};
void main(){
  vec2 p=vPos.xy; vec3 V=normalize(uEye-vPos);
  // triangular paving, side E
  float hgt=E*.8660254; vec2 g=vec2(p.x-p.y*.57735027,p.y*1.1547005)/E; vec2 ip=floor(g),f=fract(g);
  bool up=f.x+f.y<1.; vec3 bc=up?vec3(f.x,f.y,1.-f.x-f.y):vec3(1.-f.x,1.-f.y,f.x+f.y-1.);
  vec2 id=ip*2.+(up?0.:1.); float m=min(bc.x,min(bc.y,bc.z)),fw=fwidth(m);
  vec4 tx=texture(uFloor,p/12.+h22(id)*3.7);
  float hh=h21(id+11.);
  vec3 tan0=mix(vec3(.60,.43,.27),vec3(.78,.62,.43),hh);
  tan0=mix(tan0,vec3(.43,.27,.16),step(.86,h21(id+3.)));
  tan0=mix(tan0,vec3(.86,.76,.60),step(.88,h21(id+5.)));
  vec3 k=tan0*tan0*(.62+.62*tx.r)*.60; k=mix(vec3(dot(k,vec3(.35,.5,.15))),k,.74); k=mix(k,vec3(.50,.40,.28),tx.g*.26); k*=1.-.35*tx.b;
  float inlay=0.; float owned=0.;
  ivec2 tc=ivec2(int(id.x)+64,int(ip.y)+32); // faces of guests who have been before
  if(tc.x>=0&&tc.y>=0&&tc.x<128&&tc.y<64){ vec4 t=texelFetch(uTile,tc,0); owned=t.a; k=mix(k,t.rgb*t.rgb*(.55+.9*tx.r)+tx.g*.06,owned); }
  float brass=smoothstep(.012+fw,.012-fw*.5,m); brass=max(brass,owned*smoothstep(.006+fw,.006,abs(m-.075)));
  float grout=smoothstep(.022+fw,.012,m)*(1.-brass);
  k*=1.-.5*grout; k=mix(k,vec3(.80,.50,.20)*.42,brass);
  // the red corridor
  float rd=abs(p.x-river(p.y)),w=2.35; float car=smoothstep(w+.02,w-.02,rd)*uRiver;
  float pile=vn(p*60.)*.35+vn(p*vec2(9.,3.))*.25+.55; 
  float band=smoothstep(.03,.0,abs(rd-w+.22))+smoothstep(.02,.0,abs(rd-w+.36))+smoothstep(.02,0.,abs(rd-w+.08));
  float scr=smoothstep(.05,.0,abs(rd-w+.66+.12*sin(p.y*5.)))+smoothstep(.05,.0,abs(rd-w+.66-.12*sin(p.y*5.)));
  vec3 ck=vec3(.36,.022,.026)*pile; ck=mix(ck,vec3(.80,.50,.20)*pile,clamp(band+scr*.8,0.,1.)*.8);
  k=mix(k,ck,car);
  float edge=smoothstep(.35,.0,abs(rd-w-.12))*uRiver*(1.-car); 
  vec4 oc=texture(uOcc,(p-uShR.xy)*uShR.zw*.5+.5);
  float ao=(1.-.62*oc.r)*(1.-.45*oc.g)*(1.-.25*edge);
  // candle
  vec3 N=normalize(vec3((h22(id+23.)-.5)*.022*(1.-car)+(tx.r-.5)*.012,1.));
  N=normalize(N+vec3(vn(p*3.)-.5,vn(p*3.+9.)-.5,0.)*.012);
  vec3 L=normalize(uL-vPos); float nl=max(dot(N,L),0.); vec3 H=normalize(L+V);
  float sh=shadowAt(vPos,.02,.34,gl_FragCoord.xy); vec3 lc=candle(vPos)*sh;
  float polish=(1.-car)*(1.-.4*grout);
  vec3 c=k*(lc*(nl*.72+.28*smoothstep(0.,.12,nl))+uSky*ao*ao);
  float nh=max(dot(N,H),0.);
  vec3 f0=mix(vec3(.05),vec3(1.,.72,.36),brass*(1.-car));
  c+=lc*f0*(ggx(nh,.055)*.04+ggx(nh,.18)*.42)*polish*nl*(1.-.45*brass);
  c+=lc*brass*(1.-car)*vec3(1.,.7,.35)*.07*pow(max(1.-abs(dot(normalize(L+V),vec3(0,0,1))-.8),0.),4.);
  // chandeliers, seen in the polish
  c+=(f0+.02)*room(vec3(reflect(-V,N).xy*1.+p*.02,.9))*uSky*1.6*polish*ao;
  // gossip hangs low
  float ps=0.,swirl=0.; if(uHaze>.5){ for(int i=0;i<24;i++){ vec4 q=uPuff[i]; if(q.w>0.){vec2 d=p-q.xy; ps+=q.w*exp(-dot(d,d)/(q.z*q.z));} }
    if(ps>.004){ swirl=fbm(p*1.1+vec2(uTime*.12,-uTime*.09)+fbm(p*2.-uTime*.1)*1.4); c+=uPuffC*ps*(.25+1.3*swirl*swirl)*(.35+.65*ao); } }
  // from below: glass, plasma, a little fluff
  vec3 mc=vec3(0);
  if(uBelow>.002){
    float fib=fbm(p*vec2(.9,1.1)+fbm(p*.5)*3.); float fine=vn(p*22.)*.5+vn(p*47.)*.5;
    vec3 gls=HZ*(1.-.035*fine-.05*fib);
    vec3 tis=gls*exp(-vec3(.10,.26,.24)*(.35+.6*fib)*.55); vec3 pl=HZ*vec3(1.,.985,.93);
    float inr=smoothstep(w+.05,w-.05,rd); mc=mix(tis,pl,inr*uRiver);
    mc*=1.-.28*smoothstep(.10,.0,abs(rd-w-.05))*uRiver*vec3(.5,.9,.6);
    mc*=1.-.02*smoothstep(.02,.0,m);
    mc*=1.-.10*oc.r;
    mc+=-ps*vec3(.02,.12,.22)*.8*(.4+swirl);
  }
  o=vec4(max(c,0.)*uAbove+max(mc,0.)*uBelow,1);
}`;

// ---------------------------------------------------------------- floating light: gossip, dust, flames
S.moteVS = S.noise + `
uniform mat4 uVP; uniform vec4 uPuff[24]; uniform float uTime,uPx,uAbove,uBelow; uniform int uMode; uniform vec3 uEye,uL; uniform vec4 uFl[64]; uniform float uFlScale;
out vec4 vC; out float vSoft; flat out int vM;
void main(){
  vec3 p; float size; vC=vec4(0); vSoft=1.; vM=uMode; float id=float(gl_VertexID);
  if(uMode==0){ // gossip
    int k=gl_VertexID%24; vec4 q=uPuff[k]; float h=h11(id*1.7),h2=h11(id*3.1+4.),h3=h11(id*5.3+9.);
    float a=h*TAU+uTime*(.25+.5*h2)*(h3>.5?1.:-1.); float r=q.z*sqrt(-log(max(h2,.02)))*.62;
    p=vec3(q.xy+vec2(cos(a),sin(a))*r+vec2(sin(uTime*.7+id),cos(uTime*.6+id*1.3))*.18, .25+1.9*h3+.2*sin(uTime+id));
    size=.018+.03*h11(id+.5); vC=vec4(vec3(1.,.66,.26)*(uAbove*2.6)-uBelow*vec3(.1,.35,.6),1.)*min(q.w,1.)*(.5+.5*sin(uTime*(2.+3.*h)+id));
    if(q.w<=0.)size=0.;
  } else if(uMode==1){ // dust in the candlelight
    vec3 h=vec3(h11(id*1.13),h11(id*2.71+3.),h11(id*4.17+7.));
    p=vec3((h.xy-.5)*vec2(42,26),h.z*4.5); p.xy+=vec2(sin(uTime*.11+id),cos(uTime*.09+id*2.))*1.2; p.z+=sin(uTime*.2+id)*.4;
    vec3 d=p-uL; float at=1./(1.+dot(d,d)*.10); size=.011+.012*h.x; vC=vec4(vec3(1.,.75,.45)*at*1.1*uAbove,1); if(at<.03)size=0.;
  } else { // flames
    vec4 f=uFl[gl_VertexID]; p=f.xyz; size=uFlScale*(.9+.2*vn(vec2(uTime*7.,id*9.)));  vC=vec4(vec3(1.,.55,.20)*f.w*uAbove,1); vSoft=0.;
  }
  gl_Position=uVP*vec4(p,1); float s=size*uPx/gl_Position.w; float px=max(s,1.2); vC.rgb*=min(1.,s*s/(px*px)); gl_PointSize=min(px,512.);
  if(size<=0.) gl_Position=vec4(3,3,3,1);
}`;
S.moteFS = `in vec4 vC; in float vSoft; flat in int vM; out vec4 o;
void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); if(r>1.)discard; float a=vM==2?exp(-r*26.)*5.+exp(-r*5.5)*.20*(1.-r):(1.-r)*(1.-r); o=vec4(vC.rgb*a,0); }`;

// ---------------------------------------------------------------- post
S.occFS = `uniform sampler2D uSh0; in vec2 vUv; out vec4 o; void main(){o=texture(uSh0,vUv);}`;
S.footVS = `uniform sampler2D uG; uniform vec4 uShR; out vec2 vQ;
void main(){ vec4 g1=texelFetch(uG,ivec2(gl_InstanceID,1),0),g0=texelFetch(uG,ivec2(gl_InstanceID,0),0),g2=texelFetch(uG,ivec2(gl_InstanceID,2),0);
  vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vQ=q; float c=cos(g0.w),s=sin(g0.w); vec2 p=g0.xy+mat2(c,s,-s,c)*(q*vec2(g2.y,g2.x)*1.5);
  gl_Position=g1.w<.5?vec4(3,3,3,1):vec4((p-uShR.xy)*uShR.zw,0,1); }`;
S.footFS = `in vec2 vQ; out vec4 o; void main(){ float r=length(vQ)*1.5; o=vec4(smoothstep(1.45,.75,r),smoothstep(1.5,.2,r),0,1); }`;

S.down = `uniform sampler2D uT; uniform vec2 uPx; uniform float uKnee; in vec2 vUv; out vec4 o;
vec3 s(vec2 d){vec3 c=min(texture(uT,vUv+d*uPx).rgb,vec3(40.)); if(uKnee>0.){float l=max(c.r,max(c.g,c.b)); c*=smoothstep(uKnee*.7,uKnee*2.2,l);} return c;}
void main(){ o=vec4(s(vec2(0))*.25+(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.1+(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)))*.0875,1);} `;
S.up = `uniform sampler2D uT; uniform vec2 uPx; uniform float uK; in vec2 vUv; out vec4 o;
void main(){ vec3 c=vec3(0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=(x==0?2.:1.)*(y==0?2.:1.)/16.; c+=texture(uT,vUv+vec2(x,y)*uPx*1.2).rgb*w;} o=vec4(c*uK,1);} `;
S.final = S.noise + `
uniform sampler2D uT,uB; uniform vec2 uRes; uniform float uTime,uBelow,uAbove,uFever,uFade,uExp,uIris; in vec2 vUv; out vec4 o;
vec3 agx(vec3 v){
  mat3 a=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  v=a*v; v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.);
  vec3 x2=v*v,x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
  float l=dot(v,vec3(.2126,.7152,.0722)); v=pow(max(v,0.),vec3(1.22)); v=l+(v-l)*1.28;
  mat3 b=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
  return pow(clamp(b*v,0.,1.),vec3(2.2));
}
void main(){
  vec2 q=vUv-.5; float asp=uRes.x/uRes.y; vec2 qa=q*vec2(asp,1.); float r=length(qa);
  float ca=(.0012+.0035*uBelow)*dot(q,q)*2.; vec3 c;
  c.r=texture(uT,vUv+q*ca).r; c.g=texture(uT,vUv).g; c.b=texture(uT,vUv-q*ca).b;
  vec3 b=texture(uB,vUv).rgb; c+=b*uAbove*.55;
  c*=uExp;
  vec3 ball=agx(c*(1.-.42*smoothstep(.35,1.15,r)));
  vec3 slide=c*(1.-.30*smoothstep(.3,1.1,r)); slide=pow(clamp(slide,0.,1.),vec3(1.12));
  c=mix(ball,slide,uBelow/(uBelow+uAbove+1e-4));
  // the round edge of an eyepiece
  float iris=smoothstep(uIris+.004,uIris-.012,r*max(1.,1./asp)); c*=mix(.0,1.,iris);
  c=pow(max(c,0.),vec3(1./2.2));
  float gr=h21(gl_FragCoord.xy+fract(uTime)*311.)-.5; c+=gr*(.022*(1.-uBelow)+.012);
  o=vec4(c*uFade,1);
}`;
