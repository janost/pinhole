// All GLSL lives here. Chunks are concatenated by engine.js.
window.NNE = window.NNE || {};
NNE.glsl = (() => {
  const head = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube; precision highp sampler2DShadow;
#define PI 3.14159265
`;

  const noise = `
uniform sampler2D uNoise;
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return textureLod(uNoise,(i+f+.5)/256.,0.).r; }
float fbm(vec2 p,int o){ float s=0.,a=.5,n=0.; for(int i=0;i<o;i++){ s+=a*vn(p); n+=a; p=mat2(1.6,1.2,-1.2,1.6)*p+17.3; a*=.5; } return s/n; }
`;

  // The dawn. Nacreous (mother-of-pearl) cloud over a cold sky, one oversized sun.
  const sky = `
uniform vec3 uSunDir; uniform float uTime;
vec3 pearl(float t){ return .5+.5*cos(6.28318*(t+vec3(.0,.36,.68))); }
vec3 sunHalo(vec3 d){
  float c=max(dot(d,uSunDir),0.);
  return vec3(1.,.62,.36)*(.55*pow(c,18.)+.9*pow(c,140.))+vec3(1.,.42,.38)*.22*pow(c,4.);
}
vec3 skyGrad(vec3 d){
  float y=max(d.y,0.);
  float side=.5+.5*dot(normalize(d.xz+1e-5),normalize(uSunDir.xz));
  vec3 zen=vec3(.030,.055,.20), up=vec3(.075,.20,.40), mid=vec3(.30,.47,.58);
  vec3 low=mix(vec3(.42,.33,.55),vec3(1.05,.52,.38),side*side);
  vec3 hor=mix(vec3(.50,.38,.56),vec3(1.35,.80,.46),side*side*side);
  vec3 c=mix(hor,low,smoothstep(0.,.07,y));
  c=mix(c,mid,smoothstep(.04,.24,y));
  c=mix(c,up,smoothstep(.20,.52,y));
  c=mix(c,zen,smoothstep(.45,1.,y));
  return c;
}
vec4 clouds(vec3 d,int oct){
  float y=max(d.y,0.);
  vec2 p=d.xz/(y+.16);
  float ca=.94,sa=.34; p=mat2(ca,sa,-sa,ca)*p;
  p.x+=uTime*.006;
  vec2 q=p*vec2(.55,1.9);
  float w=fbm(q*.9+vec2(3.1,uTime*.004),3);
  float n=fbm(q+vec2(w*2.6,w*1.1)+7.7,oct);
  float fine=fbm(p*vec2(2.2,9.)+w*5.,max(oct-2,2));
  float dens=smoothstep(.44,.78,n+.10*(fine-.5));
  float sun=max(dot(d,uSunDir),0.);
  float ph=dens*1.55+w*1.1+sun*.7+fine*.18;
  vec3 ir=pearl(ph);
  ir=mix(vec3(dot(ir,vec3(.333))),ir,.80);
  vec3 lit=mix(vec3(.62,.58,.78),vec3(1.25,.92,.78),pow(sun,2.));
  vec3 col=lit*(.42+.95*ir);
  col+=vec3(1.3,.72,.5)*pow(sun,24.)*.8;
  float a=dens*smoothstep(.015,.16,y)*.93;
  return vec4(col,a);
}
vec3 skyCol(vec3 d,int oct){
  vec3 c=skyGrad(d);
  vec4 k=clouds(d,oct);
  c=mix(c,k.rgb,k.a);
  return c+sunHalo(d);
}
// how far the colour has bled from the horizon at view direction d. uFlood runs 0..1
uniform float uFlood;
float floodMask(vec3 d,out float rim){
  if(uFlood<=0.){ rim=0.; return 0.; }
  if(uFlood>=1.){ rim=0.; return 1.; }
  float e=abs(d.y)/length(d);
  float az=atan(d.x,-d.z);
  float n=fbm(vec2(az*5.,e*9.+3.),4)*.55+fbm(vec2(az*21.,e*30.),3)*.13+abs(az)*.10;
  float f=uFlood*2.05-n-.02;
  float k=f-e;
  rim=smoothstep(-.012,.0,k)*smoothstep(.055,.0,k);
  return smoothstep(-.006,.010,k);
}
`;

  const studio = `
// The room the brass reflects before there is a sky: blue paper, a big soft window, two strips, black flags.
float box(vec3 d,vec3 c,vec3 r,vec3 u,vec2 h,float s){ float k=dot(d,c); if(k<=0.) return 0.; vec2 p=vec2(dot(d,r),dot(d,u))/k; vec2 q=smoothstep(h+s,h-s,abs(p)); return q.x*q.y; }
vec3 studioCol(vec3 d){
  float y=d.y;
  vec3 paper=vec3(.50,.565,.61);
  vec3 c=mix(paper*.92,vec3(.17,.21,.26),smoothstep(-.02,.75,y));
  c=mix(c,vec3(.035,.045,.065),smoothstep(.0,.10,y)*smoothstep(.34,.14,y)*.85);
  c=mix(c,paper*.80,smoothstep(.0,-.12,y));
  c*=mix(1.,.45,smoothstep(-.25,-1.,y));
  vec3 a=normalize(vec3(-.55,.78,.35)),r=normalize(cross(vec3(0,1,0),a)),u=cross(a,r);
  c+=vec3(5.6,5.0,4.3)*box(d,a,r,u,vec2(.42,.30),.07);
  a=normalize(vec3(.92,.30,.30)); r=normalize(cross(vec3(0,1,0),a)); u=cross(a,r);
  c+=vec3(2.7,2.75,3.0)*box(d,a,r,u,vec2(.10,.75),.04);
  a=normalize(vec3(-.95,.12,-.35)); r=normalize(cross(vec3(0,1,0),a)); u=cross(a,r);
  c+=vec3(2.6,2.2,1.7)*box(d,a,r,u,vec2(.07,.8),.035);
  a=normalize(vec3(.15,.35,-1.)); r=normalize(cross(vec3(0,1,0),a)); u=cross(a,r);
  c+=vec3(1.7,1.9,2.2)*box(d,a,r,u,vec2(.8,.10),.05);
  a=normalize(vec3(.2,.10,1.)); r=normalize(cross(vec3(0,1,0),a)); u=cross(a,r);
  c+=vec3(1.5,1.4,1.3)*box(d,a,r,u,vec2(.16,.5),.08);
  return c;
}
`;

  const fsq = head + `out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,1.,1.); }`;

  // ---- environment cubes ----
  const envFS = head + noise + sky + studio + `
in vec2 vUv; out vec4 o; uniform int uFace; uniform float uDawn;
vec3 dirOf(vec2 uv,int f){ vec2 p=uv*2.-1.; vec3 d;
  if(f==0)d=vec3(1,-p.y,-p.x); else if(f==1)d=vec3(-1,-p.y,p.x); else if(f==2)d=vec3(p.x,1,p.y);
  else if(f==3)d=vec3(p.x,-1,-p.y); else if(f==4)d=vec3(p.x,-p.y,1); else d=vec3(-p.x,-p.y,-1); return normalize(d); }
void main(){ vec3 d=dirOf(vUv,uFace); vec3 c;
  if(uDawn>.5){
    if(d.y>=0.){ c=skyCol(d,4); float s=dot(d,uSunDir); c+=vec3(14.,8.4,4.6)*smoothstep(.985,.9945,s)*smoothstep(-.02,.03,d.y); 
      c+=vec3(1.5,1.35,1.5)*smoothstep(.55,1.,dot(d,normalize(vec3(-.4,.65,.75))))*1.1; }
    else { vec3 r=vec3(d.x,-d.y,d.z); float f=.04+.96*pow(1.-r.y,5.); c=mix(vec3(.012,.050,.075),skyCol(r,3),clamp(f*1.4,0.,1.)); }
  } else c=studioCol(d);
  o=vec4(min(c,vec3(30.)),1.); }`;

  const prefFS = head + `
in vec2 vUv; out vec4 o; uniform int uFace; uniform float uRough; uniform samplerCube uSrc; uniform float uSize;
vec3 dirOf(vec2 uv,int f){ vec2 p=uv*2.-1.; vec3 d;
  if(f==0)d=vec3(1,-p.y,-p.x); else if(f==1)d=vec3(-1,-p.y,p.x); else if(f==2)d=vec3(p.x,1,p.y);
  else if(f==3)d=vec3(p.x,-1,-p.y); else if(f==4)d=vec3(p.x,-p.y,1); else d=vec3(-p.x,-p.y,-1); return normalize(d); }
float vdc(uint b){ b=(b<<16u)|(b>>16u); b=((b&0x55555555u)<<1u)|((b&0xAAAAAAAAu)>>1u); b=((b&0x33333333u)<<2u)|((b&0xCCCCCCCCu)>>2u);
  b=((b&0x0F0F0F0Fu)<<4u)|((b&0xF0F0F0F0u)>>4u); b=((b&0x00FF00FFu)<<8u)|((b&0xFF00FF00u)>>8u); return float(b)*2.3283064365386963e-10; }
void main(){ vec3 N=dirOf(vUv,uFace); vec3 up=abs(N.y)<.99?vec3(0,1,0):vec3(1,0,0); vec3 T=normalize(cross(up,N)),B=cross(N,T);
  float a=uRough*uRough; vec3 s=vec3(0); float w=0.; const int M=48;
  for(int i=0;i<M;i++){ vec2 x=vec2((float(i)+.5)/float(M),vdc(uint(i)));
    float ph=6.28318*x.x, ct=sqrt((1.-x.y)/(1.+(a*a-1.)*x.y)), st=sqrt(1.-ct*ct);
    vec3 H=T*(st*cos(ph))+B*(st*sin(ph))+N*ct; vec3 L=2.*dot(N,H)*H-N; float nl=dot(N,L);
    if(nl>0.){ float d=(a*a)/(PI*pow(ct*ct*(a*a-1.)+1.,2.)); float pdf=d*.25+1e-4;
      float lod=.5*log2((4.*PI/(6.*uSize*uSize))/(1./(float(M)*pdf)))*-1.+1.; 
      s+=textureLod(uSrc,L,max(lod,0.)).rgb*nl; w+=nl; } }
  o=vec4(s/max(w,1e-3),1.); }`;

  // ---- instanced brass ----
  const meshVS = head + `
layout(location=0) in vec4 aPos; layout(location=1) in vec3 aNrm;
layout(location=2) in vec4 iA; layout(location=3) in vec4 iB; layout(location=4) in vec4 iC; layout(location=5) in vec4 iD;
uniform mat4 uVP;
out vec3 vW; out vec3 vN; out vec3 vL; flat out vec3 vI; flat out vec3 vAx;
void main(){
  vec3 p=aPos.xyz; p.x+=aPos.w*iD.w;
  vec3 w=vec3(dot(iA.xyz,p)+iA.w,dot(iB.xyz,p)+iB.w,dot(iC.xyz,p)+iC.w);
  vec3 cx=vec3(iA.x,iB.x,iC.x),cy=vec3(iA.y,iB.y,iC.y),cz=vec3(iA.z,iB.z,iC.z);
  vN=cross(cy,cz)*aNrm.x+cross(cz,cx)*aNrm.y+cross(cx,cy)*aNrm.z;
  vW=w; vL=vec3(aPos.x-aPos.w,aPos.yz); vI=iD.xyz; vAx=cz;
  gl_Position=uVP*vec4(w,1.);
}`;
  const depthVS = head + `
layout(location=0) in vec4 aPos;
layout(location=2) in vec4 iA; layout(location=3) in vec4 iB; layout(location=4) in vec4 iC; layout(location=5) in vec4 iD;
uniform mat4 uVP;
void main(){ vec3 p=aPos.xyz; p.x+=aPos.w*iD.w; gl_Position=uVP*vec4(dot(iA.xyz,p)+iA.w,dot(iB.xyz,p)+iB.w,dot(iC.xyz,p)+iC.w,1.); }`;
  const depthFS = head + `void main(){}`;

  const shadowFn = `
uniform sampler2DShadow uShadow; uniform sampler2D uShadowRaw; uniform mat4 uSVP; uniform float uSTexel;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float shadowPcf(vec3 w,float r,int n,float rot){
  vec4 h=uSVP*vec4(w,1.); vec3 q=h.xyz*.5+.5; if(any(greaterThan(abs(h.xy),vec2(.99)))) return 1.;
  q.z-=.0012; float s=0.; 
  for(int i=0;i<n;i++){ float a=(float(i)+rot)*2.399963,rr=sqrt((float(i)+.5)/float(n))*r; s+=texture(uShadow,vec3(q.xy+vec2(cos(a),sin(a))*rr,q.z)); }
  return s/float(n);
}
`;

  const meshFS = head + noise + shadowFn + `
in vec3 vW; in vec3 vN; in vec3 vL; flat in vec3 vI; flat in vec3 vAx;
out vec4 o;
uniform vec3 uCam; uniform vec3 uKey; uniform vec3 uKeyCol; uniform samplerCube uEnvA; uniform samplerCube uEnvB;
uniform float uEnvMix; uniform float uTime; uniform float uBlush; uniform vec4 uInkBox; uniform sampler2D uInk;
uniform float uPenGlow; uniform vec3 uFloorCol;
vec3 env(vec3 r,float rough){ float l=rough*5.5; vec3 a=textureLod(uEnvA,r,l).rgb; return uEnvMix>0.?mix(a,textureLod(uEnvB,r,l).rgb,uEnvMix):a; }
vec2 ab(float nv,float r){ vec4 c0=vec4(-1.,-.0275,-.572,.022),c1=vec4(1.,.0425,1.04,-.04); vec4 q=r*c0+c1; float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; return vec2(-1.04,1.04)*a+q.zw; }
float ggx(vec3 N,vec3 V,vec3 L,float r){ vec3 H=normalize(V+L); float a=r*r,nh=max(dot(N,H),0.),nl=max(dot(N,L),0.),nv=max(dot(N,V),.05);
  float d=nh*nh*(a*a-1.)+1.; float D=a*a/(PI*d*d); float k=(r+1.)*(r+1.)/8.; float G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)); return D*G*.25*nl; }
vec3 temper(float t){ t=fract(t)*4.; vec3 a=vec3(.95,.66,.26),b=vec3(.86,.20,.34),c=vec3(.20,.17,.78),d=vec3(.32,.74,.86);
  vec3 r=mix(a,b,smoothstep(0.,1.,t)); r=mix(r,c,smoothstep(1.,2.,t)); r=mix(r,d,smoothstep(2.,3.,t)); return mix(r,a,smoothstep(3.,4.,t)); }
void main(){
  vec3 N=normalize(vN); vec3 V=normalize(uCam-vW); if(dot(N,V)<0.&&vI.x!=8.) N=normalize(N-1.02*dot(N,V)*V);
  int m=int(vI.x+.5); float seed=vI.y, hue=vI.z;
  vec3 F0=vec3(.93,.645,.27); float rough=.20; vec3 diff=vec3(0); vec3 emit=vec3(0); float coat=0.; float irid=1.;
  float grime=vn(vW.xz*0.+vL.xy*3.1+seed*37.)*.6+vn(vL.yz*7.+seed*11.)*.4;
  F0*=mix(vec3(1.),vec3(1.05,.93,.80),fract(seed*7.31)*.55);
  if(m==0){ rough=.13+.13*grime; }
  else if(m==1){ // satin, slightly tarnished
    rough=.30+.16*grime; F0*=mix(vec3(1.),vec3(.80,.74,.62),grime*.7); }
  else if(m==2){ F0=vec3(.055,.10,.34); rough=.17; diff=vec3(.002,.004,.02); irid=.4; }
  else if(m==3){ // jewel in a chaton
    float r=length(vL.yz); 
    if(r<.60){ F0=vec3(.09); rough=.06; float k=1.-r/.60; diff=vec3(0); irid=0.;
      vec3 rf=refract(-V,N,.57); emit=vec3(.95,.018,.075)*(.10+.9*pow(max(dot(env(rf,.35),vec3(.33)),0.),1.)*(.35+.65*k)); }
    else { F0=vec3(.95,.70,.33); rough=.14; } }
  else if(m==4){ // blued screw with a slot
    float a=seed*6.283; vec2 q=vL.yz; q=vec2(q.x*cos(a)+q.y*sin(a),-q.x*sin(a)+q.y*cos(a));
    F0=vec3(.06,.12,.42); rough=.14; irid=.3; if(abs(q.x)<.15&&length(q)<.92){ F0*=.10; rough=.5; } }
  else if(m==6){ F0=vec3(.77,.79,.80); rough=.16+.10*vn(vec2(vL.y*60.,vL.x*2.)); irid=.0;
    emit=vec3(1.4,1.5,1.35)*uPenGlow; }
  else if(m==7){ F0=vec3(.05); rough=.05; diff=vec3(.002,.002,.006); irid=0.; }
  else if(m==8){ F0=vec3(.025); rough=.55; diff=vec3(.004,.004,.010); irid=0.; }
  else if(m==9){ // the linkage. bluer than anything
    F0=vec3(.045,.17,.86); rough=.12+.05*grime; irid=0.; diff=vec3(.001,.008,.06); }
  else if(m==10){ // engine-turned head and collar
    float th=atan(vL.x,vL.z),y=vL.y; float k=y*46.+3.2*sin(th*12.)*sqrt(max(1.-y*y,0.)); float s=sin(k*2.), c=cos(k*2.);
    float fw=clamp(1.-fwidth(k)*.9,0.,1.); vec3 up=normalize(vec3(0,1,0)-N*N.y+1e-4); N=normalize(N+up*c*.20*fw); rough=.17+.10*(1.-fw)+.06*grime; F0*=.80+.20*smoothstep(-1.,.2,s)*fw+.2*(1.-fw); }
  float ao=1.;
  if(m==5){ // the eye: an iris diaphragm behind glass. seed = pupil, hue = ember
    vec3 q=normalize(vL); float r=acos(clamp(q.z,-1.,1.)),ph=atan(q.y,q.x); float p=mix(.12,.70,seed); const float NB=11.; float st=6.28318/NB;
    float tw=p*2.4; float a=ph-tw; float pr=r*cos(mod(a,st)-st*.5)/cos(st*.5);
    irid=0.; coat=1.; vec3 T=normalize(cross(vec3(0,1,0),N)),B=cross(N,T);
    if(r>1.02){ F0=vec3(.95,.70,.33); rough=.12; coat=0.; }
    else if(pr<p){ F0=vec3(.0); diff=vec3(.0015,.002,.006); rough=.3; float g=smoothstep(p,.0,r); emit=vec3(.004,.012,.045)*g+vec3(.10,.22,.95)*hue*pow(g,3.)*.10; }
    else { float psi=a-acos(clamp(p/max(r,p),0.,1.)); float k=psi/st; float f=fract(k),id=floor(k);
      F0=mix(vec3(.90,.58,.20),vec3(.98,.80,.46),f); rough=.26; float ln=smoothstep(.0,.05,f)*smoothstep(1.,.93,f);
      vec3 tl=normalize(T*cos(psi+1.2)+B*sin(psi+1.2)); N=normalize(N+tl*(.30*(f-.5))); 
      ao=(.35+.65*smoothstep(0.,.45,f))*mix(.35,1.,ln)*mix(.55,1.,smoothstep(p,p+.10,pr)); 
      F0*=1.-.75*smoothstep(.93,1.02,r); }
  }
  // waves of temper colour: the squid blushing
  if(uBlush>0.&&irid>0.){ float ph=hue*2.1-uTime*.16; float w=smoothstep(.15,.95,.5+.5*sin(ph*6.283+1.7*sin(hue*3.+uTime*.21))); vec3 t=temper(hue*.62-uTime*.085+seed*.06);
    F0=mix(F0,t,uBlush*w*irid*.90); }
  float nv=max(dot(N,V),.02); vec3 R=reflect(-V,N);
  float rot=ign(gl_FragCoord.xy)*6.283; float sh=mix(1.,shadowPcf(vW+normalize(vN)*.02,.0016,5,rot),1.);
  vec2 e=ab(nv,rough); vec3 spec=F0*e.x+e.y*min(1.,F0.g*20.);
  vec3 ir=env(R,rough);
  // the paper, and what is drawn on it, seen in the metal
  if(R.y<-.03&&uEnvMix<1.){ vec3 h=vW+R*(max(vW.y,0.)/-R.y); vec2 iu=h.xz*uInkBox.z+.5; float lod=log2(1.+length(h-vW)*rough*uInkBox.w*.55);
    float ink=(all(lessThan(abs(iu-.5),vec2(.5))))?textureLod(uInk,iu,lod).r:0.; float fs=shadowPcf(h,.004,3,rot);
    vec3 fl=uFloorCol*mix(.42,1.,fs)*exp(-ink*vec3(3.4,3.1,2.6)); fl*=exp(-length(h.xz)*.03); ir=mix(ir,fl,smoothstep(-.03,-.12,R.y)*(1.-uEnvMix)*(1.-rough*.6)); }
  vec3 c=ir*spec*mix(.52,1.,sh)*ao;
  c+=diff*env(N,1.)*3.+diff*max(dot(N,uKey),0.)*uKeyCol*sh;
  c+=F0*ggx(N,V,uKey,max(rough,.22))*uKeyCol*sh*ao;
  if(coat>0.){ vec3 Ng=normalize(vN); float f=.04+.96*pow(1.-max(dot(Ng,V),0.),5.); c=c*(1.-f)+env(reflect(-V,Ng),.03)*f*1.25+ggx(Ng,V,uKey,.12)*.04*uKeyCol*sh; }
  c+=emit; o=vec4(c,1.);
}`;

  // ---- floor: paper that becomes sea ----
  const floorVS = head + `layout(location=0) in vec2 aP; uniform mat4 uVP; void main(){ gl_Position=uVP*vec4(aP.x,0.,aP.y,1.); }`;
  const floorFS = head + noise + sky + shadowFn + `
out vec4 o; uniform vec3 uCam; uniform vec3 uRt; uniform vec3 uUp; uniform vec3 uFw; uniform vec2 uShift; uniform vec4 uInkBox; uniform sampler2D uInk; uniform vec2 uRes; uniform vec3 uFloorCol; uniform vec3 uBgCol; uniform float uCaus; uniform float uSwell;
vec2 waveN(vec2 p,float dist){ float f=1./(1.+dist*dist*.0022); vec2 g=vec2(0);
  float t=uTime; 
  for(int i=0;i<4;i++){ float s=exp2(float(i))*.42; float a=float(i)*1.9+.6; vec2 d=vec2(cos(a),sin(a)); vec2 q=p*s+d*t*(.32+.1*float(i)); float h=vn(q),hx=vn(q+vec2(.18,0)),hy=vn(q+vec2(0,.18)); g+=vec2(hx-h,hy-h)/.18*(i<2?1.:.6); }
  return g*f; }
void main(){
  vec2 nd=gl_FragCoord.xy/uRes*2.-1.; vec3 d=uFw+uRt*(nd.x+uShift.x)+uUp*(nd.y+uShift.y); d.y=min(d.y,-1e-5); d=normalize(d); float dist=min(uCam.y/-d.y,3e4); vec3 vW=uCam+d*dist; float rim; float fm=floodMask(d,rim);
  vec3 c=vec3(0);
  if(fm<1.){
    float rot=ign(gl_FragCoord.xy)*6.283; vec4 h=uSVP*vec4(vW,1.); float sh=1.;
    if(all(lessThan(abs(h.xy),vec2(.99)))){ vec3 q=h.xyz*.5+.5; float bz=0.,bn=0.;
      for(int i=0;i<8;i++){ float a=(float(i)+rot)*2.399963,rr=sqrt((float(i)+.5)/8.)*.030; float z=textureLod(uShadowRaw,q.xy+vec2(cos(a),sin(a))*rr,0.).r; if(z<q.z-.001){ bz+=z; bn+=1.; } }
      if(bn>0.) { float pen=clamp((q.z-bz/bn)*.10,.0014,.030); sh=shadowPcf(vW,pen,14,rot); } }
    vec2 iu=vW.xz*uInkBox.z+.5; float ink=0.; 
    vec2 fib=vec2(vn(vW.xz*31.),vn(vW.zx*29.+9.))-.5;
    if(all(lessThan(abs(iu-.5),vec2(.5)))) ink=texture(uInk,iu+fib*.00010,-.35).r;
    float gr=fbm(vW.xz*3.,3)*.6+vn(vW.xz*47.)*.4; float laid=.5+.5*sin(vW.x*70.); float nearF=1./(1.+dist*.16);
    vec3 pc=uFloorCol*(1.+(gr-.5)*.10+(laid-.5)*.035*nearF);
    vec2 cp=vW.xz*.55; float t=uTime*.25; float w1=vn(cp*1.3+t),w2=vn(cp*1.3-t*.8+5.); 
    float ca=pow(1.-abs(vn(cp*2.+vec2(w1,w2)*1.6)-.5)*2.,7.)+pow(1.-abs(vn(cp*2.7-vec2(w2,w1)*1.5+3.)-.5)*2.,8.);
    vec3 lit=mix(vec3(.40,.47,.58),vec3(1.),sh)*(1.+uCaus*(ca-.35)*sh);
    vec3 dens=vec3(3.6,3.3,2.7); pc*=exp(-ink*(.88+.25*gr)*dens);
    c=pc*lit; float fd=smoothstep(7.,30.,length(vW.xz)); c=mix(c,uBgCol,fd);
  }
  if(fm>0.){
    vec2 g=waveN(vW.xz,dist)*uSwell; vec3 N=normalize(vec3(-g.x*.16,1.,-g.y*.16)); float nv=max(dot(N,-d),.0);
    float F=.02+.66*pow(1.-max(nv,.05),3.6);
    vec3 r=reflect(d,N); r.y=abs(r.y)+.004; r=normalize(r); vec3 sk=skyCol(r,3);
    float sg=max(dot(r,uSunDir),0.); sk+=vec3(16.,8.6,4.2)*(pow(sg,900.)*1.6+pow(sg,160.)*.16);
    vec3 body=mix(vec3(.010,.060,.120),vec3(.03,.20,.27),clamp(g.x*.3+.4,0.,1.));
    vec3 s=mix(body,sk,clamp(F+.05,0.,1.));
    s=mix(s,(skyGrad(normalize(vec3(d.x,.004,d.z)))*.42+vec3(.0,.05,.09))+sunHalo(normalize(vec3(d.x,.004,d.z)))*.45,smoothstep(120.,1800.,dist)*.8);
    c=mix(c,s,fm);
  }
  c*=1.-rim*vec3(.55,.62,.35);
  o=vec4(c,1.);
}`;

  const skyFS = head + noise + sky + `
in vec2 vUv; out vec4 o; uniform vec3 uRt; uniform vec3 uUp; uniform vec3 uFw; uniform vec2 uShift; uniform vec3 uBgCol;
void main(){
  vec2 nd=vUv*2.-1.; vec3 d=normalize(uFw+uRt*(nd.x+uShift.x)+uUp*(nd.y+uShift.y)); float rim; float fm=floodMask(d,rim); vec3 c=vec3(0);
  if(fm<1.) c=uBgCol*mix(1.,.80,smoothstep(0.,.65,d.y))*(1.+(vn(gl_FragCoord.xy*.7)-.5)*.02);
  if(fm>0.){ vec3 s=skyCol(d,6); float sd=acos(clamp(dot(d,uSunDir),-1.,1.)); float w=fwidth(sd); float disc=smoothstep(.074+w,.074-w,sd);
    float cl=clouds(d,3).a; float up=clamp((d.y-uSunDir.y)/.148+.5,0.,1.); s=mix(s,mix(vec3(1.45,.30,.20),vec3(2.0,.78,.30),up),disc*(1.-.55*cl)); 
    c=mix(c,s,fm); }
  c*=1.-rim*vec3(.55,.62,.35);
  o=vec4(c,1.); }`;

  // ---- ink on the paper ----
  const inkVS = head + `
layout(location=0) in vec4 iS; layout(location=1) in vec2 iW; uniform float uScale; out vec2 vP; flat out float vLen; flat out float vR; flat out float vA;
void main(){ vec2 a=iS.xy,b=iS.zw; vec2 d=b-a; float l=length(d); d=l>1e-6?d/l:vec2(1,0); float r=iW.x*1.8; vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1));
  vec2 p=vec2(mix(-r,l+r,c.x),mix(-r,r,c.y)); vP=p; vLen=l; vR=iW.x; vA=iW.y; vec2 w=a+d*p.x+vec2(-d.y,d.x)*p.y; gl_Position=vec4(w*uScale*2.,0.,1.); }`;
  const inkFS = head + `in vec2 vP; flat in float vLen; flat in float vR; flat in float vA; out vec4 o; uniform float uPx;
void main(){ float d=length(vec2(max(max(-vP.x,vP.x-vLen),0.),vP.y)); float a=smoothstep(vR+uPx,vR-uPx,d)*vA; o=vec4(a); }`;

  // ---- post ----
  const aoFS = head + `
in vec2 vUv; out vec4 o; uniform sampler2D uDepth; uniform mat4 uIP; uniform mat4 uP; uniform vec2 uRes; uniform float uRad;
vec3 pos(vec2 uv){ float z=textureLod(uDepth,uv,0.).r; vec4 h=uIP*vec4(uv*2.-1.,z*2.-1.,1.); return h.xyz/h.w; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){ float z0=textureLod(uDepth,vUv,0.).r; if(z0>=.99999){ o=vec4(1.); return; }
  vec3 p=pos(vUv); if(p.z<-70.){ o=vec4(1.); return; } vec2 px=1./uRes; vec3 r=pos(vUv+vec2(px.x,0.)),l=pos(vUv-vec2(px.x,0.)),u=pos(vUv+vec2(0.,px.y)),b=pos(vUv-vec2(0.,px.y));
  vec3 dx=abs(r.z-p.z)<abs(l.z-p.z)?r-p:p-l, dy=abs(u.z-p.z)<abs(b.z-p.z)?u-p:p-b; vec3 N=normalize(cross(dx,dy));
  float R=uRad*uP[1][1]*.5/max(-p.z,.1); R=min(R,.22); float rot=ign(gl_FragCoord.xy)*6.283; float s=0.; const int M=10;
  for(int i=0;i<M;i++){ float a=rot+float(i)*2.399963; float rr=R*(float(i)+.6)/float(M); vec2 uv=vUv+vec2(cos(a)*uRes.y/uRes.x,sin(a))*rr; vec3 q=pos(uv)-p; float d2=dot(q,q); float f=max(1.-d2/(uRad*uRad),0.); s+=max(dot(q,N)-.012*(-p.z)*.2,0.)/(sqrt(d2)+.02)*f; }
  o=vec4(clamp(1.-s*2.3/float(M),0.,1.)); }`;
  const aoBlurFS = head + `in vec2 vUv; out vec4 o; uniform sampler2D uSrc; uniform sampler2D uDepth; uniform vec2 uRes; uniform float uNear;
float lz(vec2 uv){ return uNear/max(1.-textureLod(uDepth,uv,0.).r,1e-6); }
void main(){ float z=lz(vUv),s=0.,w=0.; for(int x=-1;x<=2;x++)for(int y=-1;y<=2;y++){ vec2 uv=vUv+(vec2(x,y)-.5)/uRes; float k=exp(-abs(lz(uv)-z)*9./max(z*.2,.2))+1e-3; s+=texture(uSrc,uv).r*k; w+=k; } o=vec4(s/w); }`;

  const preFS = head + `in vec2 vUv; out vec4 o; uniform sampler2D uCol; uniform sampler2D uAO; uniform sampler2D uDepth; uniform float uNear; uniform vec3 uDof; uniform float uAOk;
void main(){ vec3 c=min(texture(uCol,vUv).rgb,vec3(40.)); float a=mix(1.,texture(uAO,vUv).r,uAOk); c*=pow(vec3(a),vec3(.85,1.,1.28)); float z=uNear/max(1.-textureLod(uDepth,vUv,0.).r,1e-6);
  float coc=clamp((1./uDof.x-1./z)*uDof.y,-uDof.z,uDof.z); o=vec4(c,coc); }`;
  const dofFS = head + `in vec2 vUv; out vec4 o; uniform sampler2D uSrc; uniform vec2 uRes; uniform float uMax; float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){ vec4 c0=texture(uSrc,vUv); vec3 c=c0.rgb; float t=1.; float a=ign(gl_FragCoord.xy)*6.283; float cs=abs(c0.a); vec2 px=vec2(uRes.y/uRes.x,1.);
  const int M=42; for(int i=1;i<=M;i++){ a+=2.399963; float rr=sqrt(float(i)/float(M))*uMax; vec4 s=textureLod(uSrc,vUv+vec2(cos(a),sin(a))*rr*px,0.); float sz=abs(s.a); if(s.a>c0.a) sz=clamp(sz,0.,cs*2.); float m=smoothstep(rr-.0016,rr+.0016,sz); c+=mix(c/t,min(s.rgb,vec3(9.)),m); t+=1.; }
  o=vec4(c/t,c0.a); }`;
  const downFS = head + `in vec2 vUv; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uThr;
void main(){ vec3 s=vec3(0); s+=texture(uSrc,vUv+uPx*vec2(-1,-1)).rgb; s+=texture(uSrc,vUv+uPx*vec2(1,-1)).rgb; s+=texture(uSrc,vUv+uPx*vec2(-1,1)).rgb; s+=texture(uSrc,vUv+uPx*vec2(1,1)).rgb; s*=.25;
  if(uThr>0.){ float l=max(s.r,max(s.g,s.b)); s*=max(l-uThr,0.)/max(l,1e-3); s=min(s,vec3(8.)); } o=vec4(s,1.); }`;
  const upFS = head + `in vec2 vUv; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uK;
void main(){ vec3 s=texture(uSrc,vUv).rgb*4.; s+=(texture(uSrc,vUv+uPx*vec2(1,0)).rgb+texture(uSrc,vUv-uPx*vec2(1,0)).rgb+texture(uSrc,vUv+uPx*vec2(0,1)).rgb+texture(uSrc,vUv-uPx*vec2(0,1)).rgb)*2.;
  s+=texture(uSrc,vUv+uPx).rgb+texture(uSrc,vUv-uPx).rgb+texture(uSrc,vUv+uPx*vec2(1,-1)).rgb+texture(uSrc,vUv+uPx*vec2(-1,1)).rgb; o=vec4(s/16.*uK,1.); }`;

  const finalFS = head + noise + `in vec2 vUv; out vec4 o; uniform sampler2D uCol; uniform sampler2D uAO; uniform sampler2D uDepth; uniform sampler2D uDofT; uniform sampler2D uBloom; uniform sampler2D uDye; uniform float uNear; uniform vec3 uDof; uniform float uAOk; uniform float uBloomK; uniform float uExp; uniform float uSplash; uniform float uTime; uniform vec2 uRes; uniform float uVig; uniform float uFade;
vec3 neutral(vec3 c){ float st=.8-.04,ds=.15; float x=min(c.r,min(c.g,c.b)); float of=x<.08?x-6.25*x*x:.04; c-=of; float p=max(c.r,max(c.g,c.b)); if(p<st) return c; float d=1.-st; float np=1.-d*d/(p+d-st); c*=np/p; float g=1.-1./(ds*(p-np)+1.); return mix(c,vec3(np),g); }
void main(){
  vec2 uv=vUv; float dye=0.; 
  if(uSplash>0.){ vec2 e=vec2(1./640.,1./360.); dye=texture(uDye,uv).r; vec2 g=vec2(texture(uDye,uv+vec2(e.x,0)).r-texture(uDye,uv-vec2(e.x,0)).r,texture(uDye,uv+vec2(0,e.y)).r-texture(uDye,uv-vec2(0,e.y)).r); uv+=g*.010*uSplash; }
  vec3 c=min(texture(uCol,uv).rgb,vec3(40.)); float a=mix(1.,texture(uAO,uv).r,uAOk); c*=pow(vec3(a),vec3(.85,1.,1.28));
  if(uDof.y>0.){ float z=uNear/max(1.-textureLod(uDepth,uv,0.).r,1e-6); float coc=abs((1./uDof.x-1./z)*uDof.y); vec4 b=texture(uDofT,uv); float k=max(coc,abs(b.a)*.8); c=mix(c,b.rgb,smoothstep(.0012,.0040,k)); }
  c+=texture(uBloom,uv).rgb*uBloomK;
  vec2 q=vUv-.5; float v=1.-uVig*smoothstep(.25,.95,length(q*vec2(1.,.86))*1.35); c*=v*uExp;
  if(uSplash>0.){ float d=dye*uSplash; c*=exp(-d*vec3(3.3,3.6,3.0)); c+=vec3(.010,.006,.020)*smoothstep(.2,1.4,d); }
  c=neutral(max(c,0.)); c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
  c+=(fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.014;
  o=vec4(c*uFade,1.); }`;

  // ---- the squirt: a small fluid solver on the lens ----
  const advFS = head + `in vec2 vUv; out vec4 o; uniform sampler2D uV; uniform sampler2D uSrc; uniform float uDt; uniform float uDiss; uniform float uAsp;
void main(){ vec2 v=texture(uV,vUv).xy; o=texture(uSrc,vUv-v*uDt*vec2(1./uAsp,1.))*uDiss; }`;
  const splatFS = head + `in vec2 vUv; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPt; uniform vec4 uVal; uniform float uRadS; uniform float uAsp;
void main(){ vec2 p=(vUv-uPt)*vec2(uAsp,1.); o=texture(uSrc,vUv)+uVal*exp(-dot(p,p)/uRadS); }`;
  const divFS = head + `in vec2 vUv; out vec4 o; uniform sampler2D uV; uniform vec2 uPx; 
void main(){ float l=texture(uV,vUv-vec2(uPx.x,0)).x,r=texture(uV,vUv+vec2(uPx.x,0)).x,b=texture(uV,vUv-vec2(0,uPx.y)).y,t=texture(uV,vUv+vec2(0,uPx.y)).y; o=vec4(.5*(r-l+t-b)); }`;
  const curlFS = head + `in vec2 vUv; out vec4 o; uniform sampler2D uV; uniform vec2 uPx; uniform float uDt;
float w(vec2 p){ return texture(uV,p+vec2(uPx.x,0)).y-texture(uV,p-vec2(uPx.x,0)).y-texture(uV,p+vec2(0,uPx.y)).x+texture(uV,p-vec2(0,uPx.y)).x; }
void main(){ float c=w(vUv),l=abs(w(vUv-vec2(uPx.x,0))),r=abs(w(vUv+vec2(uPx.x,0))),b=abs(w(vUv-vec2(0,uPx.y))),t=abs(w(vUv+vec2(0,uPx.y))); vec2 g=vec2(t-b,l-r); g/=length(g)+1e-4; o=vec4(texture(uV,vUv).xy+g*c*9.*uDt,0.,1.); }`;
  const prsFS = head + `in vec2 vUv; out vec4 o; uniform sampler2D uPr; uniform sampler2D uDiv; uniform vec2 uPx;
void main(){ o=vec4((texture(uPr,vUv-vec2(uPx.x,0)).x+texture(uPr,vUv+vec2(uPx.x,0)).x+texture(uPr,vUv-vec2(0,uPx.y)).x+texture(uPr,vUv+vec2(0,uPx.y)).x-texture(uDiv,vUv).x)*.25); }`;
  const gradFS = head + `in vec2 vUv; out vec4 o; uniform sampler2D uPr; uniform sampler2D uV; uniform vec2 uPx;
void main(){ vec2 g=vec2(texture(uPr,vUv+vec2(uPx.x,0)).x-texture(uPr,vUv-vec2(uPx.x,0)).x,texture(uPr,vUv+vec2(0,uPx.y)).x-texture(uPr,vUv-vec2(0,uPx.y)).x); o=vec4(texture(uV,vUv).xy-.5*g,0.,1.); }`;

  return { fsq, envFS, prefFS, meshVS, meshFS, depthVS, depthFS, floorVS, floorFS, skyFS, inkVS, inkFS, aoFS, aoBlurFS, preFS, dofFS, downFS, upFS, finalFS, advFS, splatFS, divFS, curlFS, prsFS, gradFS };
})();
