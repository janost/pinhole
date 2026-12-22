// All GLSL. Shared chunks first, then one entry per program.
'use strict';

const G = {};

// Multisampled edges are averaged in a compressed, roughly perceptual space; decodeF undoes it after the resolve.
// Without this a dark beak against a bright sky comes out in stairs.
G.enc = `vec3 enc(vec3 c){c=max(c,0.);return sqrt(c/(1.+max(c.r,max(c.g,c.b))));}
`;

G.noise = `
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float vn3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm2(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn2(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
float fbm3(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn3(p);p=p.yzx*2.03+5.1;a*=.5;}return s;}
`;

// Scene lighting shared by everything that is lit. finish() applies haze and decides how much colour survives.
G.light = G.enc + `
uniform vec3 uEye,uKeyDir,uKeyCol,uSky,uGnd,uRimDir,uRimCol;
uniform mat4 uShadowM; uniform sampler2DShadow uShadow; uniform float uShadowTexel;
uniform vec4 uHaze;   // rgb, density
uniform vec3 uHazeSun; uniform float uHazeY;
uniform float uMono,uKeep; uniform vec4 uReveal; // centre xy in pixels, radius, softness
float shadowAt(vec3 p,vec3 n){
  vec4 q=uShadowM*vec4(p+n*uShadowTexel*2.2,1.);vec3 c=q.xyz*.5+.5;
  if(any(lessThan(c,vec3(0)))||any(greaterThan(c,vec3(1))))return 1.;
  float s=0.,r=1.35/float(textureSize(uShadow,0).x),a=h21(gl_FragCoord.xy)*6.283;mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a));
  c.z-=.0006;
  for(int i=0;i<6;i++){float t=(float(i)+.5)/6.,b=float(i)*2.4;s+=texture(uShadow,vec3(c.xy+R*vec2(cos(b),sin(b))*sqrt(t)*r*1.6,c.z));}
  return s/6.;
}
vec3 ambient(vec3 n){return mix(uGnd,uSky,n.y*.5+.5);}
const vec3 LUM=vec3(.2,.55,.25);
vec3 finish(vec3 c,vec3 p,float keep){
  if(uHaze.a>0.){
    // Exponential height fog, integrated along the view ray.
    vec3 d=p-uEye;float l=length(d);d/=l;
    float ky=1.1*d.y,run=abs(ky*l)<1e-3?l:(1.-exp(-ky*l))/ky;
    float f=1.-exp(-uHaze.a*exp(-1.1*(uEye.y-uHazeY))*run);
    float g=pow(max(dot(d,uKeyDir),0.),6.);
    c=mix(c,uHaze.rgb+uHazeSun*g,clamp(f,0.,1.));
  }
  float m=uMono;
  if(uReveal.z>0.)m*=smoothstep(uReveal.z-uReveal.w,uReveal.z,distance(gl_FragCoord.xy,uReveal.xy));
  float l=dot(c,LUM);
  return enc(mix(c,vec3(l),m*(1.-keep*uKeep)));
}
`;

// Structural colour: interference in the ~0.5 micron keratin skin of a neck barbule. Third order, so it is green
// face-on and swings through violet towards gold as the angle opens, which is what a pigeon's neck does.
G.film = `
vec3 film(float c,float nd){
  float c2=sqrt(1.-(1.-c*c)/2.4336);
  vec3 x=2.*nd*c2/vec3(612.,545.,452.);
  vec3 r=.5+.5*cos(6.28318*x);
  return pow(r,vec3(1.6))*vec3(.95,.72,1.1)+.03;
}
`;

G.sheet = `
const float NS=${NS}.,NT=${NT}.;
uniform sampler2D uPos,uNrm;
vec3 sheet(sampler2D tx,float layer,float s,float t){
  bool open=layer>1.5&&layer<4.5;
  t=open?clamp(t,0.,1.):fract(t);
  float fs=clamp(s,0.,1.)*(NS-1.),ft=t*NT;
  vec2 b=vec2(min(floor(ft),NT-1.),min(floor(fs),NS-2.)),f=vec2(ft,fs)-b;
  ivec2 i=ivec2(b)+ivec2(0,int(layer)*${NS});
  return mix(mix(texelFetch(tx,i,0).xyz,texelFetch(tx,i+ivec2(1,0),0).xyz,f.x),mix(texelFetch(tx,i+ivec2(0,1),0).xyz,texelFetch(tx,i+ivec2(1,1),0).xyz,f.x),f.y);
}
`;

G.featherV = shadowPass => `
layout(location=0) in vec2 aV;
layout(location=1) in vec4 aA; // layer s t seed
layout(location=2) in vec4 aB; // length halfwidth angle lift
layout(location=3) in vec4 aC; // colour iridescence
layout(location=4) in vec4 aD; // kind band0 band1 cup
uniform mat4 uModel,uVP; uniform float uTime,uAspect,uRuffle,uPuff,uWind,uFlat;
uniform vec4 uTouch;      // pointer in clip space, radius, strength
uniform vec2 uTouchDir;
uniform vec4 uWave;       // origin in bird space, radius of an expanding shiver
${shadowPass ? '' : 'uniform vec3 uEye;'}
${G.sheet}
out vec2 vUV; out vec3 vP,vN,vF,vS; out vec4 vC; flat out vec4 vD,vB; flat out float vSeed;
float outline(float v,float kind){
  if(kind<.5)return sqrt(max(0.,1.-pow(v,3.2)))*mix(.42,1.,smoothstep(0.,.5,v));
  if(kind<1.5)return pow(max(0.,sin(3.14159*mix(.1,1.,v))),.75);
  return sqrt(max(0.,1.-pow(v,11.)))*mix(.5,1.,smoothstep(0.,.35,v));
}
void main(){
  float layer=aA.x,s=aA.y,t=aA.z;
  float grow=texelFetch(uPos,ivec2(0,int(layer)*int(NS)+int(clamp(s,0.,1.)*(NS-1.))),0).w;
  if(uFlat>.02&&layer<.5&&abs(t-.5)<.03){gl_Position=vec4(2,2,2,1);return;}
  float L=aB.x*grow,W=aB.y*grow;
  vec3 P0=sheet(uPos,layer,s,t),N0=normalize(sheet(uNrm,layer,s,t));
  float s1=min(s+1.2/NS,1.),s0=max(s-1.2/NS,0.),t1=t+1.2/NT,t0=t-1.2/NT;
  if(layer>1.5&&layer<4.5){t1=min(t1,1.);t0=max(t0,0.);}
  vec3 Ps=(sheet(uPos,layer,s1,t)-sheet(uPos,layer,s0,t))/(s1-s0),Pt=(sheet(uPos,layer,s,t1)-sheet(uPos,layer,s,t0))/(t1-t0);
  float ls=max(length(Ps),1e-4),lt=max(length(Pt),1e-4);
  vec3 S=Ps/ls,T=Pt/lt;
  vec4 clip0=uVP*(uModel*vec4(P0,1.));
  vec3 Nw=normalize(mat3(uModel)*N0),Pw=(uModel*vec4(P0,1.)).xyz;
  ${shadowPass ? '' : `
  // Feathers facing well away from the lens, or far off screen, collapse to nothing.
  vec2 nd=clip0.xy/max(clip0.w,1e-3);float reach=3.*L*length(uModel[0].xyz)*uVP[1][1]/max(clip0.w,1e-3);
  if((aD.x<1.5&&dot(Nw,normalize(uEye-Pw))<-.55)||clip0.w<-L*2.*length(uModel[0].xyz)||(clip0.w>L*2.&&any(greaterThan(abs(nd),vec2(1.15+reach))))){gl_Position=vec4(2,2,2,1);vUV=vec2(0);vP=vN=vF=vS=vec3(0);vC=vD=vB=vec4(0);vSeed=0.;return;}
  `}
  float ang=aB.z,ruf=uRuffle;
  // Pointer: feathers under the hand lie down and swing with the stroke, feathers beside it stand up.
  vec2 td=clip0.xy/max(clip0.w,1e-3)-uTouch.xy;td.x*=uAspect;
  float near=exp(-dot(td,td)/(uTouch.z*uTouch.z))*uTouch.w*step(-.2,dot(Nw,normalize(vec3(0,0,1))+1.));
  vec4 sc=uVP*vec4(mat3(uModel)*T,0.);
  ang+=near*clamp(dot(uTouchDir,normalize(sc.xy+1e-5)),-1.,1.)*.9;
  ruf+=near*.85;
  float wr=distance(P0,uWave.xyz)-uWave.w;ruf+=uWave.w>0.?3.6*exp(-wr*wr*16.)*exp(-uWave.w*.35):0.;
  float gust=sin(P0.x*5.+uTime*1.7+sin(P0.y*4.+uTime*.9)*1.4)*sin(P0.z*3.7-uTime*1.1);
  ang+=uWind*(.13*gust+.08*sin(uTime*6.+aA.w*40.));ruf+=uWind*max(0.,gust)*.35;

  float ca=cos(ang),sa=sin(ang),v=aV.y,w=outline(v,aD.x),a=v*L,c=aV.x*W*w;
  vec2 q=vec2(-ca*a+sa*c,sa*a+ca*c);
  float ss=s+q.x/ls,tt=t+q.y/lt,sk=clamp(ss,0.,1.);
  vec3 P=sheet(uPos,layer,sk,tt)+Ps*(ss-sk),N=normalize(sheet(uNrm,layer,sk,tt));
  if(layer>1.5&&layer<4.5)P+=Pt*(tt-clamp(tt,0.,1.));
  // Loose feathers at the jaw and nape hang straight instead of following the skull underneath.
  if(aD.x>1.1&&aD.x<1.4){P=P0+S*q.x+T*q.y;N=N0;}
  float lift=aB.w*(1.+2.6*ruf)+(layer<.5?.35:.1)*uPuff*aB.w;
  float h=.004+lift*L*pow(v,1.25)+aD.w*W*w*(1.-aV.x*aV.x)*.8;
  P+=N*h;
  vec3 F=-ca*S+sa*T,X=sa*S+ca*T;
  F=normalize(F-N*dot(F,N));X=normalize(X-N*dot(X,N));
  vec3 n=normalize(N+X*aV.x*aD.w*1.5-F*lift*1.1);
  mat3 R=mat3(uModel);
  vP=(uModel*vec4(P,1.)).xyz;vN=R*n;vF=R*F;vS=R*X;vUV=vec2(aV.x,v);vC=aC;vD=aD;vB=vec4(aB.xy,layer,s);vSeed=aA.w;
  gl_Position=uVP*vec4(vP,1.);
}`;

// Vane outline with frayed barbs; shared by colour and shadow passes.
G.vane = `
float spacing(){return vD.x<.5?.0030:vD.x<1.5?.00135:.0046;}
float wid(float v){return vD.x<.5?sqrt(max(0.,1.-pow(v,3.2)))*mix(.42,1.,smoothstep(0.,.5,v)):vD.x<1.5?pow(max(0.,sin(3.14159*mix(.1,1.,v))),.75):sqrt(max(0.,1.-pow(v,11.)))*mix(.5,1.,smoothstep(0.,.35,v));}
`;

G.featherF = `
in vec2 vUV; in vec3 vP,vN,vF,vS; in vec4 vC; flat in vec4 vD,vB; flat in float vSeed;
out vec4 o;
uniform float uFlat,uFilm,uSheen,uGloss,uDetail,uTime;
${G.noise}${G.light}${G.film}${G.vane}
void main(){
  float u=vUV.x,v=vUV.y,L=vB.x,W=vB.y,ax=abs(u),sd=sign(u),x=ax*W*wid(v);
  float sp=spacing()*(1.-.52*uFlat),slope=vD.x<1.5?1.05:.8;
  float bc=(v*L-x*slope)/sp+1.5*(vn2(vec2(x/W*2.6+sd*4.,v*7.+vSeed*90.))-.5),fw=fwidth(bc),lod=1.-smoothstep(.22,.75,fw);
  // Barbs cling in little sheaves; between sheaves the vane splits.
  float sheaf=vD.x<.5?7.:vD.x<1.5?3.:13.,g=bc/sheaf+h11(vSeed*91.)*7.,gi=floor(g),gf=fract(g);
  float gn=h21(vec2(gi+sd*57.,vSeed*311.));
  float lim=1.-(vD.x<1.5?.34:.07)*gn*gn-(vD.x<1.5?.2:.05)*smoothstep(.3,.5,abs(gf-.5));
  float aw=fwidth(ax)+1e-4,al=smoothstep(lim+aw*.7,lim-aw*.7,ax);
  float tipf=smoothstep(.93,1.,v);
  float strand=.5+.5*cos(6.28318*bc);
  float loose=(vD.x<.5?smoothstep(.5,1.,max(ax,v*v*v)):vD.x<1.5?smoothstep(.12,.8,max(ax,v*v)):0.);
  al*=mix(1.,smoothstep(.22,.62,strand+.75*(1.-loose)),loose*lod);
  al*=1.-tipf*.35*gn;
  if(al<.02)discard;

  vec3 V=normalize(uEye-vP),N=normalize(vN);if(!gl_FrontFacing&&dot(N,V)<0.)N=-N;
  vec3 F=normalize(vF),S=normalize(vS),B=normalize(F*.68+S*sd*.73),A=normalize(F*.73-S*sd*.68);
  float jit=h21(vec2(floor(bc),vSeed*77.+sd))-.5,close=mix(.42,1.,smoothstep(.01,.16,fw));
  N=normalize(N-A*sin(6.28318*bc)*.42*lod*uDetail*close+A*jit*.2*lod);
  // Barbules: a second, finer comb between the barbs, visible only from very close.
  float cb=(x*1.7+(abs(fract(bc)-.5))*sp*1.6)/(sp*.21),lb=1.-smoothstep(.2,.7,fwidth(cb));
  N=normalize(N+B*sin(6.28318*cb)*.5*lb*uDetail);
  // Broad, soft irregularity so a vane seen from a wing's breadth away is not machined.
  N=normalize(N+(B*(vn2(vec2(bc*.09,vSeed*40.+x/W*3.))-.5)+A*(vn2(vec2(bc*.06+9.,x/W*4.+vSeed*20.))-.5))*.42);

  vec3 al3=vC.rgb;
  al3*=1.+.16*(vn2(vec2(bc*.35,vSeed*50.+sd*9.))-.5);
  float band=smoothstep(vD.y-.03,vD.y+.03,v+.03*(gn-.5))*(1.-smoothstep(vD.z-.03,vD.z+.03,v+.03*(gn-.5)));
  al3=mix(al3,vec3(.02,.021,.025),band*.94);
  al3=mix(al3,vec3(dot(al3,vec3(.33)))*1.2+.05,(1.-smoothstep(.1,.45,v))*.6);
  al3*=mix(1.,(1.-.18*close+.36*close*strand)*(1.+.42*jit),lod*.7)*mix(1.,.8+.4*(.5+.5*cos(6.28318*cb)),lb*.6);
  float shaft=1.-smoothstep(.6,1.,x/(L*.0085*(1.15-v)+1e-5));
  if(vD.x>.5&&vD.x<1.5)shaft=0.;
  al3=mix(al3,al3*.45+vec3(.05,.045,.04),shaft*.8);
  float ao=mix(.24,1.,smoothstep(.38,.96,v))*mix(1.,.8,smoothstep(.5,1.,ax)*(1.-tipf));

  vec3 Lk=uKeyDir,H=normalize(Lk+V);
  float ndl=dot(N,Lk),ndv=max(dot(N,V),0.),sh=shadowAt(vP,normalize(vN));
  float dif=max(0.,(ndl+.22)/1.22),thr=pow(max(0.,-dot(normalize(vN),Lk)*.6+.4),2.)*.35;
  float tb=dot(B,H),kk=pow(sqrt(max(0.,1.-tb*tb)),42.)*max(0.,ndl+.15);
  vec3 c=al3*(uKeyCol*(dif*sh+thr*mix(sh,1.,.3))+ambient(N)*ao+uRimCol*max(0.,dot(N,uRimDir)+.1)*ao);
  c+=uKeyCol*sh*kk*(.05+al3*.3)*uGloss*ao;
  float fr=pow(1.-ndv,4.);
  c+=(ambient(reflect(-V,N))*.12+uRimCol*.35*max(0.,dot(N,uRimDir)+.35))*fr*ao;

  // The neck.
  float ir=vC.a*uFilm*(1.-shaft);
  if(ir>.01){
    float nd=1.5*(545.+26.*(h11(vSeed*37.)-.5)+34.*(vn2(vP.xy*3.)-.5)+30.*jit*lod);
    float nh=max(dot(N,H),0.);
    vec3 a=film(max(dot(H,V),0.05),nd)*uKeyCol*sh*(pow(nh,9.)*.55+pow(nh,60.)*.9);
    vec3 b=film(max(ndv,.05),nd)*(ambient(reflect(-V,N))*uSheen+uRimCol*pow(max(dot(N,normalize(uRimDir+V)),0.),8.)*.6);
    c=c*mix(1.,.6,ir)+(a+b)*ir*ao*mix(1.,1.+(.48*strand-.24)*close+.25*jit,lod);
  }
  o=vec4(finish(c,vP,ir),clamp(al*1.15,0.,1.));
}`;

G.featherShadowF = `
in vec2 vUV; in vec3 vP,vN,vF,vS; in vec4 vC; flat in vec4 vD,vB; flat in float vSeed;
void main(){ if(abs(vUV.x)>.93)discard; }`;

G.skinV = `
${G.sheet}
uniform mat4 uModel,uVP;
out vec3 vP,vN; flat out float vL; out vec2 vST;
void main(){
  int id=gl_VertexID,cols=${NT + 1};ivec2 i=ivec2(id%cols,id/cols);
  vec3 n=normalize(texelFetch(uNrm,i,0).xyz+1e-6);vL=floor(float(i.y)/NS);
  float sink=vL>1.5&&vL<4.5?.004:.014;
  vP=(uModel*vec4(texelFetch(uPos,i,0).xyz-n*sink,1.)).xyz;vN=mat3(uModel)*n;vST=vec2(float(i.x)/NT,mod(float(i.y),NS)/(NS-1.));
  gl_Position=uVP*vec4(vP,1.);
}`;
G.skinF = `
in vec3 vP,vN; flat in float vL; in vec2 vST; out vec4 o; uniform float uFlat;
${G.noise}${G.light}
void main(){
  vec3 N=normalize(vN),V=normalize(uEye-vP);if(dot(N,V)<0.)N=-N;
  if((vL>1.5&&vL<4.5)&&vST.y<.3)discard;
  if(uFlat>.02&&vL<.5&&(vST.y>.94||vST.y<.02||abs(vST.x-.5)<.05))discard;
  vec3 a=mix(vec3(.05,.052,.058),vec3(.24,.26,.29),vL<.5?1.-smoothstep(.4,.62,vST.y):vL>1.5?1.:0.)*(.6+.8*vn3(vP*60.));
  vec3 c=a*(uKeyCol*max(0.,dot(N,uKeyDir))*shadowAt(vP,N)+ambient(N)*.5);
  o=vec4(finish(c,vP,0.),1.);
}`;
G.nullF = `void main(){}`;

// What a wet surface sees. 0: the court's tall window with the bench silhouetted against it. 1: the sky inside.
G.env = `
uniform int uEnv; uniform sampler2D uBench; uniform float uEnvGain;
vec3 envMap(vec3 r){
  if(uEnv==0){
    vec3 c=mix(vec3(.05),vec3(.42),smoothstep(-.5,.7,r.y));
    // Window plane, in front of the bird and a little to the left of the lens.
    vec3 wz=normalize(uKeyDir*vec3(1.,.55,1.)),wx=normalize(cross(vec3(0,1,0),wz)),wy=cross(wz,wx);
    float d=dot(r,wz);
    if(d>0.){
      vec2 q=vec2(dot(r,wx),dot(r,wy))/d;
      vec2 b=smoothstep(vec2(.0),vec2(.03),vec2(.40,.62)-abs(q));
      vec2 m=smoothstep(vec2(.012),vec2(.03),abs(vec2(q.x,abs(q.y)-.2)));
      float arch=smoothstep(.0,.03,.66-length(q*vec2(1.15,1.)));
      float w=b.x*b.y*m.x*m.y*arch;
      vec2 tuv=vec2(q.x*1.1+.5,q.y*1.0+.62);
      float j=texture(uBench,vec2(tuv.x,1.-tuv.y)).r;
      c+=vec3(8.5)*w*mix(1.,.10,j*step(0.,tuv.y)*step(tuv.y,1.));
    }
    return c*uEnvGain;
  }
  float s=max(dot(r,uKeyDir),0.);
  return (mix(uGnd,uSky,smoothstep(-.3,.5,r.y))*1.6+uKeyCol*(pow(s,700.)*60.+pow(s,18.)*.35)+uHaze.rgb*exp(-abs(r.y)*5.))*uEnvGain;
}
`;

G.eyeV = `
layout(location=0) in vec2 aP;
uniform mat4 uModel,uVP; uniform int uPart; uniform float uBlink;
out vec3 vP,vN,vX,vY,vZ; out vec2 vQ; out float vR;
float dome(vec2 p){return .0135*(1.-dot(p,p)/.0025);}
vec3 lid(float r,float a){
  vec2 p=mix(.0405,.064,r)*vec2(cos(a),sin(a))*vec2(1.02,.98);
  float z=.0045+.0062*sin(3.14159*pow(clamp(r,0.,1.),.6))-.017*r*r;
  float line=-.004+.010*(1.-pow(p.x/.045,2.))-.006*step(0.,-p.x)*pow(p.x/.05,2.);
  float k=uBlink*pow(max(0.,1.-r),1.15);
  p.y=mix(p.y,line,k);
  float d=dome(p)+.0032+.002*k;
  return vec3(p,mix(z,max(z,d),smoothstep(0.,.25,k+.0)));
}
void main(){
  vec3 p,n;
  if(uPart==0){vec2 q=aP.x*.0495*vec2(cos(aP.y),sin(aP.y));p=vec3(q,dome(q));n=normalize(vec3(q*.027/.0025,1.));}
  else{float e=.004;p=lid(aP.x,aP.y);vec3 a=lid(aP.x+e,aP.y)-lid(aP.x-e,aP.y),b=lid(aP.x,aP.y+.02)-lid(aP.x,aP.y-.02);n=normalize(cross(a,b));}
  vQ=p.xy;vR=aP.x;
  vX=normalize(mat3(uModel)*vec3(1,0,0));vY=normalize(mat3(uModel)*vec3(0,1,0));vZ=normalize(mat3(uModel)*vec3(0,0,1));
  vP=(uModel*vec4(p,1.)).xyz;vN=normalize(mat3(uModel)*n);gl_Position=uVP*vec4(vP,1.);
}`;

G.iris = `
// Iris in polar form; r is 0 at the centre and 1 at the limbus.
vec3 irisColor(vec2 q,float pupil,out float hole){
  float r=length(q),a=atan(q.y,q.x);
  float e=pupil*(1.+.010*sin(a*3.+1.)+.006*sin(a*7.)+.004*sin(a*23.));
  hole=smoothstep(e-.018,e+.018,r);
  float t=clamp((r-e)/(1.-e),0.,1.);
  vec2 w=vec2(cos(a),sin(a));
  float f=vn3(vec3(w*26.,r*3.+pupil*2.))*.6+vn3(vec3(w*61.,r*5.))*.4;
  float f2=vn3(vec3(w*13.,r*9.));
  float cap=1.-smoothstep(.0,.10,abs(vn3(vec3(w*19.+f*.3,r*1.1))-.5));
  vec3 c=mix(vec3(1.1,.60,.13),vec3(1.0,.30,.035),smoothstep(.03,.34,t));
  c=mix(c,vec3(.62,.085,.015),smoothstep(.35,.95,t));
  c*=.5+.95*pow(f,1.3)+.25*f2;
  c=mix(c,vec3(.42,.02,.008),cap*.42*smoothstep(.08,.35,t));
  c*=1.+.55*exp(-t*t*160.);
  c*=1.-.93*smoothstep(.80,1.02,r);
  return c*hole*.55;
}
`;

G.eyeF = `
in vec3 vP,vN,vX,vY,vZ; in vec2 vQ; in float vR; out vec4 o;
uniform int uPart; uniform float uPupil,uNict,uIrisKeep,uGlow,uTear;
${G.noise}${G.light}${G.env}${G.iris}
void main(){
  vec3 V=normalize(uEye-vP),N=normalize(vN);if(dot(N,V)<0.)N=-N;
  float sh=shadowAt(vP,N);
  if(uPart==1){
    // Orbital skin: chalky, pebbled in rings.
    float rr=length(vQ),a=atan(vQ.y,vQ.x);vec2 w=vec2(cos(a),sin(a));
    vec3 q=vec3(w*22.,rr*520.);
    float h=vn3(q),hx=vn3(q+vec3(.5,0,0)),hy=vn3(q+vec3(0,.5,0)),hz=vn3(q+vec3(0,0,.5));
    vec3 g=vec3(hx,hy,hz)-h;
    N=normalize(N-(vX*(-w.y)+vY*w.x)*(g.x*w.y-g.y*w.x)*-1.1-(vX*w.x+vY*w.y)*g.z*1.5);
    vec3 al=mix(vec3(.17,.16,.165),vec3(.36,.345,.35),h);
    al=mix(al,vec3(.10,.07,.07),1.-smoothstep(.0,.14,vR));
    al*=mix(1.,.3,smoothstep(.72,1.,vR));
    vec3 H=normalize(uKeyDir+V);
    vec3 c=al*(uKeyCol*max(0.,(dot(N,uKeyDir)+.2)/1.2)*sh+ambient(N)*.8+uRimCol*max(0.,dot(N,uRimDir)));
    float wet=1.-smoothstep(.02,.16,vR);
    c+=uKeyCol*sh*(pow(max(dot(N,H),0.),24.)*.09+wet*pow(max(dot(N,H),0.),120.)*1.6);
    o=vec4(finish(c,vP,0.),1.);return;
  }
  vec3 Vl=vec3(dot(V,vX),dot(V,vY),dot(V,vZ));
  // Look through the cornea: the iris sits on a plane behind it.
  vec2 q=vQ-Vl.xy/max(Vl.z,.25)*(.0068+.0135*(1.-dot(vQ,vQ)/.0025))*.72;
  float hole;vec3 ir=irisColor(q/.0425,uPupil,hole);
  vec3 Ll=vec3(dot(uKeyDir,vX),dot(uKeyDir,vY),dot(uKeyDir,vZ));
  float lit=max(0.,Ll.z*.8+.35)*(.55+.9*smoothstep(-.9,1.,-dot(normalize(q+1e-5),Ll.xy)*length(q)/.0425));
  // Lids and brow shade the top of the ball.
  float occ=mix(.35,1.,smoothstep(.0495,.034,length(vQ)))*mix(.55,1.,smoothstep(.046,.012,vQ.y));
  vec3 c=ir*(uKeyCol*lit*mix(.35,1.,sh)+ambient(vZ))*occ;
  c+=ir*uGlow;
  c+=vec3(.012,.008,.008)*(1.-hole);
  // Third eyelid, sweeping from the bill side.
  float nx=vQ.x+.35*vQ.y*vQ.y/.045,edge=mix(.056,-.056,uNict),nm=smoothstep(edge-.0015,edge+.0015,nx);
  vec3 mem=vec3(.36,.37,.38)*(.85+.3*vn2(vQ*vec2(180.,700.)))*(uKeyCol*max(0.,dot(N,uKeyDir)*.7+.3)*sh+ambient(N));
  c=mix(c,mem,nm*.82);
  float ndv=max(dot(N,V),0.),fr=.028+.97*pow(1.-ndv,5.);
  vec3 R=reflect(-V,N);
  c+=envMap(R)*fr*mix(1.,.6,nm)*mix(.35,1.,occ);
  // Tear film gathering on the lower lid.
  float men=smoothstep(-.0375+.006*uTear,-.0415+.004*uTear,vQ.y+.0*vQ.x)*smoothstep(.0495,.044,length(vQ));
  vec3 nt=normalize(N+vY*.9);
  c+=men*envMap(reflect(-V,nt))*(.06+.12*uTear);
  o=vec4(finish(c,vP,uIrisKeep),1.);
}`;

G.dropV = `
layout(location=0) in vec2 aP;
uniform mat4 uVP; uniform vec3 uC,uDx,uDy,uDz; uniform vec3 uSize;
out vec3 vP,vN; out vec2 vQ;
void main(){
  float a=aP.x*1.62;vec3 d=vec3(sin(a)*cos(aP.y),sin(a)*sin(aP.y),cos(a));
  float taper=1.-.42*smoothstep(-.1,1.,d.y);
  vec3 p=d*uSize;p.x*=taper;p.y*=d.y>0.?1.7:1.;
  vec3 n=normalize(d/uSize);
  vP=uC+uDx*p.x+uDy*p.y+uDz*p.z;vN=uDx*n.x+uDy*n.y+uDz*n.z;vQ=d.xy;gl_Position=uVP*vec4(vP,1.);
}`;
G.dropF = `
in vec3 vP,vN; in vec2 vQ; out vec4 o;
uniform float uAlpha;
${G.noise}${G.light}${G.env}
void main(){
  vec3 N=normalize(vN),V=normalize(uEye-vP);
  float ndv=max(dot(N,V),0.),fr=.03+.97*pow(1.-ndv,4.);
  vec3 L=uKeyDir;
  vec3 c=envMap(reflect(-V,N))*fr*1.4;
  // Light focused through the bead lands on the side away from the lamp.
  float ca=pow(max(0.,dot(N,normalize(-L+V*1.6))),5.);
  c+=uKeyCol*ca*.55;
  c+=uKeyCol*pow(max(0.,dot(N,normalize(L+V))),180.)*5.;
  float a=clamp(.34+fr*1.2+ca*.8+pow(max(0.,dot(N,normalize(L+V))),180.),0.,1.)*smoothstep(1.,.86,length(vQ))*uAlpha;
  o=vec4(finish(c,vP,0.),a);
}`;

G.meshV = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUV; layout(location=3) in float aM;
uniform mat4 uModel,uVP;
out vec3 vP,vN,vO; out vec2 vUV; flat out float vM;
void main(){vec4 w=uModel*vec4(aP,1.);vP=w.xyz;vN=mat3(uModel)*aN;vO=aP;vUV=aUV;vM=aM;gl_Position=uVP*w;}`;

G.meshF = `
in vec3 vP,vN,vO; in vec2 vUV; flat in float vM; out vec4 o;
uniform float uSnow;
${G.noise}${G.light}
float relief(vec3 p){
  if(vM<1.)return vn3(p*vec3(60.,190.,120.))*.0010+vn3(p*22.)*.0016;
  if(vM<2.)return vn3(p*230.)*.0018+vn3(p*95.)*.0030;
  if(vM<3.)return vn3(p*170.)*.0016+vn3(p*vec3(60.,90.,60.))*.002;
  if(vM<4.)return vn3(p*80.)*.0008;
  if(vM<5.){float g=vn3(p*vec3(2.2,26.,26.)+vn3(p*3.)*2.5);return g*.006+vn3(p*vec3(9.,140.,140.))*.003;}
  if(vM<6.)return fbm3(p*vec3(3.,3.,3.))*.05+vn3(p*26.)*.004;
  if(vM<7.)return fbm3(p*9.)*.03+vn3(p*70.)*.006;
  if(vM<8.)return fbm3(p*7.)*.03+vn3(p*90.)*.005;
  if(vM<9.)return vn3(p*vec3(20.,150.,150.))*.006+fbm3(p*30.)*.01;
  if(vM<10.)return (.5+.5*sin(p.x*380.))*(.5+.5*sin(p.z*380.))*.0010+fbm3(p*6.)*.012;
  return vn3(p*120.)*.0008;
}
void main(){
  vec3 N=normalize(vN),V=normalize(uEye-vP);if(dot(N,V)<0.&&vM<4.)N=-N;
  float e=.0016*max(1.,length(uEye-vP)*.6),h=relief(vO);
  vec3 g=vec3(relief(vO+vec3(e,0,0)),relief(vO+vec3(0,e,0)),relief(vO+vec3(0,0,e)))-h;
  N=normalize(N-(g-N*dot(g,N))/e);
  vec3 al=vec3(.5);float gl=20.,sp=.04,sss=0.;
  if(vM<1.){al=mix(vec3(.05,.043,.045),vec3(.13,.115,.11),smoothstep(.45,1.,vUV.x)*.8+.2*vn3(vO*40.));gl=46.;sp=.22;
    // Nostril slit, tucked under the cere.
    if(vM<.25){vec2 q=(vO.xy-vec2(.232,-.013))*mat2(.95,-.3,.3,.95);al*=mix(.05,1.,smoothstep(.0025,.007,length(q*vec2(.3,1.))));}
    al*=mix(.35,1.,smoothstep(.0,.02,abs(vO.y+.041+.02*smoothstep(.26,.39,vO.x))+.004));}
  else if(vM<2.){al=vec3(.74,.70,.68)*(.72+.45*vn3(vO*150.));gl=12.;sp=.03;sss=.2;}
  else if(vM<3.){float sc=abs(sin(vUV.x*40.));al=mix(vec3(.36,.075,.075),vec3(.52,.17,.16),sc)*(.75+.5*vn3(vO*70.));gl=26.;sp=.09;sss=.1;}
  else if(vM<4.){al=vec3(.05,.045,.045);gl=50.;sp=.2;}
  else if(vM<5.){float g=vn3(vO*vec3(2.2,26.,26.)+vn3(vO*3.)*2.5);al=mix(vec3(.10,.062,.038),vec3(.24,.155,.095),g)*(.75+.5*vn3(vO*vec3(8.,120.,120.)));gl=30.;sp=.10;}
  else if(vM<6.){al=vec3(.80,.78,.74)*(.86+.2*fbm3(vO*1.3));gl=4.;sp=0.;}
  else if(vM<7.){al=vec3(.34,.33,.32)*(.6+.75*fbm3(vO*5.));gl=8.;sp=.02;}
  else if(vM<8.){al=vec3(.86,.88,.92);gl=30.;sp=.05;sss=.4;}
  else if(vM<9.){al=mix(vec3(.11,.075,.05),vec3(.3,.23,.17),vn3(vO*vec3(14.,60.,60.)));gl=16.;sp=.05;}
  else if(vM<10.){al=vec3(.20,.080,.090)*(.75+.5*vn3(vO*14.))*(1.+1.6*pow(1.-abs(dot(N,V)),2.));gl=6.;sp=.02;sss=.25;}
  else if(vM<11.){al=vec3(.78,.74,.64);gl=6.;sp=.01;}
  else{al=vec3(.62,.48,.22);gl=20.;sp=.1;}
  float ndl=dot(N,uKeyDir),sh=shadowAt(vP,normalize(vN));
  vec3 H=normalize(uKeyDir+V);
  float fr=pow(1.-max(dot(N,V),0.),4.);
  vec3 c=al*(uKeyCol*mix(max(ndl,0.),max(0.,(ndl+.5)/1.5),sss)*sh+ambient(N)+uRimCol*max(0.,dot(N,uRimDir)));
  c+=uKeyCol*sh*pow(max(dot(N,H),0.),gl)*sp*(1.+3.*fr)*step(0.,ndl);
  if(vM<4.)c+=(ambient(reflect(-V,N))*.5+uRimCol*max(0.,dot(N,uRimDir)+.3)*.4)*fr;
  o=vec4(finish(c,vP,0.),1.);
}`;

G.triV = `out vec2 vT;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vT=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;

G.copyF = `in vec2 vT;out vec4 o;uniform sampler2D uTex;uniform vec4 uRect;uniform float uGain,uUpright;
void main(){vec2 p=(vT-uRect.xy)/uRect.zw;if(uUpright>.5)p.y=1.-p.y;o=vec4(any(lessThan(p,vec2(0)))||any(greaterThan(p,vec2(1)))?vec3(0):texture(uTex,vec2(p.x,1.-p.y)).rgb*uGain,1.);}`;

G.decodeF = `in vec2 vT;out vec4 o;uniform sampler2D uTex;void main(){vec3 s=texture(uTex,vT).rgb;s*=s;o=vec4(s/max(.02,1.-max(s.r,max(s.g,s.b))),1.);}`;

// Single-pass bokeh gather over the resolved frame.
G.dofF = `in vec2 vT;out vec4 o;uniform sampler2D uTex,uDepth;uniform vec2 uPx;uniform float uFocus,uAperture,uMaxR,uNear,uFar;
float lin(float d){return 2.*uNear*uFar/(uFar+uNear-(d*2.-1.)*(uFar-uNear));}
float coc(float z){return clamp(uAperture*(z-uFocus)/z,-1.,1.)*uMaxR;}
void main(){
  float zc=lin(texture(uDepth,vT).r),cc=abs(coc(zc));vec3 c=texture(uTex,vT).rgb;float tot=1.,r=1.,a=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)*6.283;float m=cc;
  for(int i=0;i<56;i++){
    a+=2.39996323;r=sqrt((float(i)+.6)/56.)*uMaxR;
    vec2 t=vT+vec2(cos(a),sin(a))*uPx*r;float z=lin(texture(uDepth,t).r),s=abs(coc(z));
    if(z>zc)s=clamp(s,0.,cc*2.);
    float w=smoothstep(r-1.,r+1.,s);vec3 q=min(texture(uTex,t).rgb,vec3(9.));
    c+=mix(c/tot,q,w);m=max(m,w*s*.8);tot+=1.;
  }
  o=vec4(c/tot,m);
}`;

G.downF = `in vec2 vT;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;uniform float uThr;
void main(){vec3 s=vec3(0);
 for(int y=0;y<2;y++)for(int x=0;x<2;x++)s+=min(texture(uTex,vT+(vec2(x,y)*2.-1.)*uPx*1.).rgb,vec3(14.));
 s*=.25;if(uThr>0.){float l=max(s.r,max(s.g,s.b));s*=smoothstep(uThr*.35,uThr*1.6,l);}
 o=vec4(s,1.);}`;
G.upF = `in vec2 vT;out vec4 o;uniform sampler2D uTex,uBase;uniform vec2 uPx;uniform float uMix;
void main(){vec3 s=vec3(0);
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){float w=(x==0?2.:1.)*(y==0?2.:1.);s+=w*texture(uTex,vT+vec2(x,y)*uPx).rgb;}
 o=vec4(texture(uBase,vT).rgb+s/16.*uMix,1.);}`;

// The print: everything a projector, a century and a careless archivist do to a picture.
G.printF = `in vec2 vT;out vec4 o;
uniform sampler2D uTex,uBlur,uBloom;uniform vec2 uRes;uniform vec4 uGate;uniform float uFrame,uAge,uExposure,uUseBlur,uBloomAmt,uCalm,uTime,uFade,uSat,uGateSoft;
uniform vec3 uIris; // centre in gate units, radius
uniform vec4 uReveal;
${G.noise}
vec3 curve(vec3 x){x=max(x,0.);return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 px=vT*uRes,g=(px-uGate.xy)/uGate.zw; // gate space, 0..1
  float fr=uFrame,j1=h11(fr*.731),j2=h11(fr*1.37+9.);
  vec2 weave=(vec2(vn2(vec2(fr*.21,3.)),vn2(vec2(fr*.23,8.)))-.5)*vec2(.0030,.0042)+(vec2(j1,j2)-.5)*vec2(.0005,.0012);
  if(j1>.988)weave.y+=.011*(j2-.3);
  float age=uAge;
  if(uReveal.z>0.)age*=smoothstep(uReveal.z-uReveal.w*2.,uReveal.z,distance(px,uReveal.xy));
  vec2 t=vT+weave*age*uCalm*uGate.zw/uRes;
  vec4 b=texture(uBlur,t);vec3 c=texture(uTex,t).rgb;
  c=mix(c,b.rgb,uUseBlur*smoothstep(.5,1.6,b.a));
  vec3 bl=texture(uBloom,t).rgb;
  c=mix(c,bl*.32,uBloomAmt)+bl*uBloomAmt*.22;
  c*=uExposure;
  float flick=1.+age*uCalm*(.055*(h11(fr*3.11)-.5)+.05*(vn2(vec2(fr*.11,1.))-.5));
  c*=flick;
  vec3 d=curve(c);
  float l=dot(d,vec3(.2126,.7152,.0722));
  d=mix(vec3(l),d,uSat);
  if(age>0.001){
    // Orthochromatic stock: crisp mids, chalky whites, faint silver warmth.
    vec3 e=pow(d,vec3(1.10));e=mix(e,e*e*(3.-2.*e),.42);
    float lm=dot(e,vec3(.3,.59,.11));
    e*=mix(vec3(.97,.955,.93),vec3(1.,.98,.94),lm);
    vec2 q=g-.5;
    e*=1.-.55*pow(clamp(dot(q,q)*1.9,0.,1.),1.35);
    e*=.94+.1*vn2(g*2.5+fr*.05);
    vec2 gp=px/max(1.,uRes.y/900.);vec2 off=vec2(j1,j2)*733.;
    float gr=(h21(floor(gp)+off)+h21(floor(gp*.5+.5)+off*1.7)+vn2(gp*.62+off)*1.4)/3.4-.5;
    e+=gr*(.20*(1.-lm)*sqrt(lm+.02)+.045);
    // Scratches run down the film and drift sideways from frame to frame.
    for(int i=0;i<3;i++){float k=float(i),on=step(.72,vn2(vec2(fr*.035+k*37.,k*5.)));float x=.5+.46*(vn2(vec2(fr*.05+k*11.,k))*2.-1.);x+=.0015*sin(g.y*9.+fr);
      float w=smoothstep(.0011,.0002,abs(g.x-x));e+=w*on*(.16*h21(vec2(floor(g.y*22.),fr))+.05)*(k<1.5?1.:-1.);}
    for(int i=0;i<4;i++){float k=float(i);vec2 s=h22(vec2(fr*1.9+k*17.,k));float on=step(.80,h11(fr*7.7+k*3.));
      vec2 r=(g-s)*vec2(1.333,1.);r+=.006*(vec2(vn2(g*70.+s*99.),vn2(g*70.+s*57.+9.))-.5);float w=smoothstep(.0052*h11(fr+k)+.0012,.0008,length(r));e=mix(e,vec3(k<2.?.93:.02),w*on*.85);}
    float hair=step(.965,h11(floor(fr/5.)*3.3));vec2 hp=g-vec2(.2+.6*h11(floor(fr/5.)),.985);
    e*=1.-hair*.85*smoothstep(.0022,.0006,abs(length(hp-vec2(.02,.05))-.075+.01*sin(hp.x*60.)))*step(-.09,hp.y);
    d=mix(d,e,age);
  }else{
    d=mix(d,d*d*(3.-2.*d),.42);
    d+=(h21(px+fr*13.)-.5)*.012;
    vec2 q=g-.5;d*=1.-.28*dot(q,q)*1.6;
  }
  // Iris diaphragm and the rounded gate.
  vec2 ig=(g-uIris.xy)*vec2(uGate.z/uGate.w,1.);
  d*=1.-smoothstep(uIris.z-.055,uIris.z+.012,length(ig));
  vec2 c2=abs(g-.5)*uGate.zw,h=uGate.zw*.5,rr=vec2(uGateSoft*.022*uGate.w);
  float e2=length(max(c2-(h-rr),0.))-rr.x+(vn2(px*.09)-.5)*1.6*uGateSoft;
  d*=1.-smoothstep(-1.2,1.2,uGateSoft>0.001?e2:-9.);
  o=vec4(d*uFade,1.);
}`;

// Court wall with the bench's shadows on it.
G.wallF = `
in vec3 vP,vN,vO; in vec2 vUV; flat in float vM; out vec4 o;
uniform sampler2D uBench; uniform vec4 uBenchT; uniform float uBenchAmt; uniform vec4 uPool; // light pool centre xy, radius, floor
${G.noise}${G.light}
float hgt(vec2 p){return fbm2(p*1.1)*.16+fbm2(p*7.)*.022+vn2(p*46.)*.0024;}
void main(){
  vec2 p=vP.xy;float e=.006,h=hgt(p);
  vec3 N=normalize(vec3(h-hgt(p+vec2(e,0)),h-hgt(p+vec2(0,e)),e*1.7));
  vec3 al=vec3(.80,.78,.74)*(.80+.3*fbm2(p*.8+3.));
  float cr=abs(fbm2(p*.9+11.)-.5);al*=mix(.62,1.,smoothstep(.0,.006,cr+.004*vn2(p*30.)));
  float sh=shadowAt(vP,vec3(0,0,1));
  vec2 bt=(p-uBenchT.xy)/uBenchT.zw;
  float b=texture(uBench,vec2(bt.x,1.-bt.y)).r*step(0.,bt.x)*step(bt.x,1.)*step(0.,bt.y)*step(bt.y,1.);
  float pool=mix(uPool.w,1.,exp(-pow(length((p-uPool.xy)*vec2(.85,1.))/uPool.z,2.)));
  float d=max(0.,dot(N,uKeyDir))*sh*(1.-b*uBenchAmt)*pool;
  vec3 c=al*(uKeyCol*d+ambient(N)*mix(.45,1.,pool));
  o=vec4(finish(c,vP,0.),1.);
}`;

// The city at dusk, painted on nothing: layers of roofs going out like lamps into the haze.
G.cityF = G.enc + `in vec2 vT;out vec4 o;uniform mat4 uInv;uniform vec2 uRes;uniform float uTime,uWarm;
${G.noise}
float roofs(float x,float k){
  float c=floor(x),f=fract(x),h=h11(c*7.13+k*91.);
  float top=.25+.75*h;
  float g=h11(c*3.7+k*13.);
  if(g>.62)top+=(.5-abs(f-.5))*.55;               // gable
  if(g<.12)top+=.55*smoothstep(.09,.0,abs(f-.5)-.02)*1.; // spire
  float ch=h11(c*5.1+k*29.);if(ch>.4&&abs(f-(.2+.6*h11(c+k)))<.045)top+=.18;
  return top;
}
void main(){
  vec2 n=vT*2.-1.;vec4 a=uInv*vec4(n,-1.,1.),b=uInv*vec4(n,1.,1.);vec3 d=normalize(b.xyz/b.w-a.xyz/a.w);
  float az=atan(d.x,-d.z),el=asin(d.y);
  vec3 lo=mix(vec3(.92,.90,.87),vec3(1.25,.70,.46),uWarm),hi=mix(vec3(.17,.175,.19),vec3(.16,.17,.42),uWarm);
  vec3 c=mix(lo,hi,smoothstep(-.06,.62,el));
  c+=.10*(fbm2(vec2(az*2.6+uTime*.004,el*7.))-.45)*smoothstep(0.,.2,el);
  float sun=exp(-pow(length(vec2(az-.36,(el-.035)*1.15))/.15,2.));c+=vec3(1.,.93,.82)*sun*.75+vec3(1.,.50,.20)*sun*uWarm*1.6;
  for(int i=0;i<6;i++){
    float k=float(i),t=k/5.,sc=mix(22.,6.5,t),hgt=mix(.05,.15,t),base=mix(.012,-.17,t);
    float y=base+hgt*roofs(az*sc+k*4.7,k);
    float m=smoothstep(.0014,-.0014,el-y);
    vec3 col=mix(lo*.93,mix(vec3(.13,.13,.14),vec3(.15,.10,.17),uWarm),pow(t,1.15)*.88);
    col=mix(col,lo*.8,smoothstep(.0,.16,y-el)*.5*(1.-t*.4));
    vec2 w=vec2(az*sc*6.,el*sc*8.);vec2 wi=floor(w),wf=fract(w);
    float lit=step(.955,h21(wi+k*31.))*step(.3,wf.x)*step(wf.x,.75)*step(.25,wf.y)*step(wf.y,.8)*step(.02,y-el);
    col+=mix(vec3(1.05),vec3(1.5,1.0,.5),uWarm)*lit*t*(.8+.2*sin(uTime*.7+wi.x));
    c=mix(c,col,m);
  }
  o=vec4(enc(c*.72),1.);gl_FragDepth=.99999;
}`;

G.flakeV = `
layout(location=0) in vec2 aP;
uniform mat4 uVP;uniform float uTime,uPxl,uSize;uniform vec3 uBox,uOrg;out vec2 vQ;out float vA;
${G.noise}
void main(){
  float k=float(gl_InstanceID);vec3 r=vec3(h11(k*.913),h11(k*1.37+4.),h11(k*2.11+8.));
  float sp=.35+.4*h11(k*3.3);
  vec3 p=r*uBox;p.y=mod(p.y-uTime*sp,uBox.y);p.x=mod(p.x+uTime*.10+.16*sin(uTime*.8*sp+k),uBox.x);p.z=mod(p.z+.12*cos(uTime*.6+k*2.),uBox.z);
  p+=uOrg;vec4 c=uVP*vec4(p,1.);float s=(.010+.016*h11(k*5.7))*uSize;
  c.xy+=aP*s*vec2(uPxl,1.)*1.9;vQ=aP;vA=smoothstep(.4,1.2,c.w)*.75;gl_Position=c;
}`;
G.flakeF = `in vec2 vQ;in float vA;out vec4 o;void main(){float a=smoothstep(1.,.2,length(vQ))*vA;if(a<.01)discard;o=vec4(vec3(.72),a);}`;

// ---- Inside ----------------------------------------------------------------------------------------------------------

G.skyFn = `
uniform vec3 uSunDir,uTop,uMid,uLow,uSunCol;uniform float uStars,uTime;
vec3 sky(vec3 d){
  float s=max(dot(d,uSunDir),0.),h=d.y;
  vec3 c=mix(uMid,uTop,smoothstep(.02,.62,h));c=mix(uLow,c,smoothstep(-.12,.20,h));
  // The pattern of polarised light a pigeon steers by, strongest a quarter-turn from the sun.
  float pol=1.-dot(d,uSunDir)*dot(d,uSunDir);
  c*=mix(vec3(1.),vec3(.78,.86,1.22),pow(pol,3.)*.55*smoothstep(-.05,.3,h));
  c+=uSunCol*(pow(s,5.)*.10+pow(s,28.)*.28+pow(s,260.)*1.1+smoothstep(.99965,.99985,s)*22.);
  return c;
}`;

G.skyF = G.enc + `in vec2 vT;out vec4 o;uniform mat4 uInv;
${G.noise}${G.skyFn}
void main(){
  vec2 n=vT*2.-1.;vec4 a=uInv*vec4(n,-1.,1.),b=uInv*vec4(n,1.,1.);vec3 d=normalize(b.xyz/b.w-a.xyz/a.w);
  vec3 c=sky(d);
  if(uStars>0.){vec3 q=d*170.,i=floor(q);float r=h31(i);vec3 f=fract(q)-.5;
    float st=step(.985,r)*smoothstep(.34,.02,length(f))*(.5+.5*sin(uTime*2.*fract(r*77.)+r*400.));c+=vec3(.85,.92,1.1)*st*uStars*3.*smoothstep(.02,.35,d.y);}
  if(d.y>.01){vec2 p=d.xz/(d.y+.12);float w=fbm2(p*vec2(1.1,.45)+vec2(uTime*.012,0.)),x=fbm2(p*vec2(5.,1.2)+w*2.);
    float ci=smoothstep(.46,.86,w*.75+x*.35)*smoothstep(.02,.22,d.y)*.7;float s=max(dot(d,uSunDir),0.);
    c=mix(c,uLow*1.15+uSunCol*(.10+.5*pow(s,6.)),ci*.75);}
  o=vec4(enc(c),1.);gl_FragDepth=.99999;
}`;

// Sea of cloud, marched at reduced size and laid over the frame.
G.cloudF = `in vec2 vT;out vec4 o;uniform mat4 uInv;uniform sampler2D uDepth;uniform sampler3D uVol;uniform vec3 uEye;uniform float uTop0,uBase0,uDens,uJit,uScale;
${G.skyFn}
float dens(vec3 p,float lod){
  float h=(p.y-uBase0)/(uTop0-uBase0);if(h>1.||h<0.)return 0.;
  vec3 w=vec3(uTime*.018,0.,uTime*.010);
  p*=uScale;
  float a=texture(uVol,p*vec3(.115,.16,.115)+w*.5).r,b=texture(uVol,p*.37+w).g;
  float d=a*.72+b*.32+.09-h;
  if(lod>.5&&d>-.1)d+=(texture(uVol,p*1.35+w*2.).g-.5)*.26;
  return clamp(d*2.6,0.,1.)*uDens;
}
void main(){
  vec2 n=vT*2.-1.;float z=texture(uDepth,vT).r;
  vec4 a=uInv*vec4(n,-1.,1.),b=uInv*vec4(n,1.,1.),q=uInv*vec4(n,z*2.-1.,1.);
  vec3 ro=uEye,rd=normalize(b.xyz/b.w-a.xyz/a.w);float tz=z>.9999?60.:length(q.xyz/q.w-ro);
  float t0=(uTop0-ro.y)/rd.y,t1=(uBase0-ro.y)/rd.y;
  if(ro.y>uTop0){if(rd.y>=-.0005){o=vec4(0);return;}}
  else if(ro.y>uBase0){t0=0.;t1=rd.y>0.?(uTop0-ro.y)/rd.y:t1;if(t1<0.)t1=60.;}
  if(t0>t1){float s=t0;t0=t1;t1=s;}
  t0=max(t0,0.);t1=min(min(t1,tz),46.);if(t1<=t0){o=vec4(0);return;}
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJit);
  float T=1.;vec3 c=vec3(0);float mu=dot(rd,uSunDir),ph=.32+.9*pow(max(mu,0.),6.)+2.4*pow(max(mu,0.),40.);
  vec3 amb=mix(uLow,uMid,.62)*.9;float pt=t0;
  t1=min(t1,t0+9.+t0*.8);
  for(int i=0;i<25;i++){
    float f=(float(i)+j)/25.,t=mix(t0,t1,f*f*.6+f*.4),dt=t-pt;pt=t;
    vec3 p=ro+rd*t;float d=dens(p,1.);
    if(d>.003){
      float sh=dens(p+uSunDir*.22,0.)*.9+dens(p+uSunDir*.6,0.)*.8;
      float h=clamp((p.y-uBase0)/(uTop0-uBase0),0.,1.);
      vec3 L=uSunCol*exp(-sh*1.5)*ph*1.5+amb*(.32+.8*h);
      L=mix(L,sky(vec3(rd.x,.02,rd.z)),1.-exp(-t*.045));
      float e=exp(-d*dt*5.);c+=T*(1.-e)*L;T*=e;if(T<.01)break;
    }
  }
  o=vec4(c,1.-T);
}`;
G.overF = `in vec2 vT;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;void main(){vec4 s=texture(uTex,vT)*.4;for(int i=0;i<4;i++){vec2 d=vec2(i<2?1.:-1.,(i&1)==0?1.:-1.);s+=texture(uTex,vT+d*uPx)*.15;}o=s;}`;

// Lines of the earth's field, sprung from her.
G.dipole = `
uniform vec3 uCore;uniform float uBurst;
vec3 onLine(float L,float az,float th){
  vec3 ax=normalize(vec3(.32,.92,-.18)),u=normalize(cross(ax,vec3(0,0,1))),v=cross(ax,u);
  float s=sin(th),r=L*s*s;return uCore+r*(s*(cos(az)*u+sin(az)*v)+cos(th)*ax);
}`;
G.fieldV = `
uniform mat4 uVP;uniform vec3 uEye;uniform float uTime,uAmt;out vec3 vC;out float vX;
${G.noise}${G.film}${G.dipole}
void main(){
  float k=float(gl_InstanceID),e=float(gl_VertexID/2)/72.,sd=float(gl_VertexID%2)*2.-1.;
  float L=2.6+9.5*pow(h11(k*1.71),1.4),az=k*2.39996+.05*uTime,th=mix(.12,3.02,e);
  vec3 p=onLine(L,az,th),q=onLine(L,az,th+.01);
  vec3 t=normalize(q-p),v=normalize(uEye-p),x=normalize(cross(t,v));
  float dist=length(uEye-p),w=(.003+.0011*dist)*(.6+.9*h11(k*4.4));
  vX=sd;float run=fract(e*1.0-uTime*(.05+.05*h11(k*3.1))+h11(k*9.));
  float pulse=exp(-run*7.)*1.6+.16;float ends=smoothstep(0.,.12,e)*smoothstep(1.,.88,e);
  vC=(film(.35+.65*h11(k*5.),1.5*545.)*.8+vec3(.25,.16,.08))*(pulse*ends)*uAmt*smoothstep(.0,1.,uAmt*2.2-h11(k*8.8))*smoothstep(.5,2.5,dist)*smoothstep(1.1,2.9,length(p-uCore));
  gl_Position=uVP*vec4(p+x*sd*w,1.);
}`;
G.fieldF = `in vec3 vC;in float vX;out vec4 o;void main(){float a=1.-abs(vX);o=vec4(vC*a*a*.34,1.);}`;

// Everyone she ever flew with.
G.flockV = `
uniform mat4 uVP;uniform vec3 uEye;uniform float uTime,uAmt,uClear;uniform vec4 uEscort;uniform vec3 uEscF,uEscU;out vec3 vN,vP;out float vA;
${G.noise}${G.dipole}
const vec3 Q[24]=vec3[24](
 vec3(.5,0,0),vec3(-.05,.085,.03),vec3(-.05,-.085,.03), vec3(-.05,.085,.03),vec3(-.6,.07,0),vec3(-.6,-.07,0),
 vec3(.2,.05,.02),vec3(-.16,.05,.02),vec3(.14,.5,.5), vec3(-.16,.05,.02),vec3(-.14,.5,.5),vec3(.14,.5,.5), vec3(.14,.5,.5),vec3(-.14,.5,.5),vec3(-.2,1.02,1.),
 vec3(.2,-.05,.02),vec3(.14,-.5,.5),vec3(-.16,-.05,.02), vec3(-.16,-.05,.02),vec3(.14,-.5,.5),vec3(-.14,-.5,.5), vec3(.14,-.5,.5),vec3(-.2,-1.02,1.),vec3(-.14,-.5,.5));
void main(){
  float k=float(gl_InstanceID),r1=h11(k*.731+.3),r2=h11(k*1.93+2.),r3=h11(k*3.17+5.);
  vec3 p,f;float size,fl;
  if(k<uEscort.w){
    // A few fly ahead of the lens and show the way.
    vec3 R=cross(uEscF,uEscU);float t=uTime*.7+k;
    vec3 o=vec3(.42+.95*r1+.05*sin(t*.6),(r2-.5)*.95*(.3+r1)+.05*sin(t*.8+r3*6.),-.02+.13*r3*(.3+r1)+.02*sin(t*1.1));
    p=uEscort.xyz+uEscF*o.x+R*o.y+uEscU*o.z;f=normalize(uEscF+R*.18*cos(t*.8+r3*6.));size=.0105;fl=uTime*(17.+5.*r2)+k*2.;
  }else{
    float cl=floor(k/220.),c1=h11(cl*1.7+.1),c2=h11(cl*2.9+7.);
    float L=2.5+7.5*c1*c1*c1,az=6.283*c2+.05*uTime*(c1>.5?1.:-1.)+(r1-.5)*.42/(.6+c1),sp=.32/L;
    float th=mix(.16,2.98,fract(uTime*sp*.35+c1*7.+(r2-.5)*.13));
    L+=(r3-.5)*(.5+.5*sin(uTime*.5+cl));
    p=onLine(L,az,th);f=normalize(onLine(L,az,th+.012)-p);
    p+=.16*vec3(sin(uTime*.9+k*.37+p.y*2.),sin(uTime*1.1+k*.71),cos(uTime*.8+k*.53+p.x*2.));
    p+=normalize(p-uCore)*uBurst*(1.2+3.*r1);
    size=.022*(.75+.5*r3);fl=uTime*(11.+5.*r2)+k*1.7;
    float d=length(p-uEye);size=max(size,d*.00105)*smoothstep(.12,.9,d)*mix(1.,smoothstep(2.,3.6,length(p-uCore)),uClear);
  }
  vec3 up=vec3(0,1,0),R=normalize(cross(f,up)),U=cross(R,f);
  vec3 q=Q[gl_VertexID];float beat=sin(fl),glide=smoothstep(-.2,.6,sin(fl*.07+k));
  q.z*=mix(beat*.72+.12,.28,glide*.7);
  vec3 a=f*q.x+R*q.y+U*q.z;vP=p+a*size;vN=normalize(U+R*sign(q.y)*(-q.z)*.8);
  vA=k<uEscort.w?1.:step(h11(k*6.1),uAmt);
  gl_Position=vA>.5?uVP*vec4(vP,1.):vec4(2,2,2,1);
}`;
G.flockF = G.enc + `in vec3 vN,vP;in float vA;out vec4 o;uniform vec3 uEye,uSunDir,uSunCol,uSky,uGnd;uniform vec4 uHaze;uniform vec3 uTint;
void main(){
  vec3 N=normalize(vN),V=normalize(uEye-vP);if(dot(N,V)<0.)N=-N;
  float thr=pow(max(dot(-V,uSunDir),0.),3.);
  vec3 c=vec3(.42,.42,.46)*(uSunCol*max(dot(N,uSunDir),0.)*.7+mix(uGnd,uSky,N.y*.5+.5)*.8)+uSunCol*thr*.22;
  float l=length(uEye-vP);c=mix(c,uTint,1.-exp(-l*.05));
  o=vec4(enc(c),1.);
}`;

// Irises inside irises, each pupil opening on the next.
G.tunnelF = `in vec2 vT;out vec4 o;uniform vec2 uRes,uSteer;uniform float uT,uOpen,uTime;
${G.noise}${G.iris}
void main(){
  vec2 p=(vT*uRes-.5*uRes)/uRes.y;float a=0.;vec3 c=vec3(0);float cov=0.;
  float rr=length(p);
  for(int i=0;i<7;i++){
    float k=float(i),z=uT-k;            // each iris swells exponentially as we reach it
    if(z<-4.4||z>2.7)continue;
    float s=.17*exp(z);
    vec2 q=(p-uSteer*.10*exp(-z*.5))/s;float r=length(q);
    float an=.35*sin(k*2.3)+(uTime*.06)*(mod(k,2.)*2.-1.);q=mat2(cos(an),-sin(an),sin(an),cos(an))*q;
    if(r>1.02)continue;
    float hole;vec3 ir=irisColor(q,.44+.03*sin(uTime*2.+k),hole);
    // Relief: fibres catch light from the opening ahead.
    float deep=smoothstep(-4.4,-1.4,z);
    ir*=2.6*deep*(1.+1.2*exp(-pow((r-.46)*9.,2.)));
    // The first iris is his own; the ones behind it borrow from her neck.
    vec3 tint=k<1.?vec3(1.,.72,.28):k<2.?vec3(.95,.86,.34):k<3.?vec3(.26,.86,.55):k<4.?vec3(.24,.52,1.05):k<5.?vec3(.55,.34,1.12):k<6.?vec3(1.02,.36,.72):vec3(1.15,.66,.42);
    float lm=dot(ir,vec3(.45,.45,.1));
    ir=mix(ir,min(lm,1.4)*tint*.82,k<.5?0.:.92);
    float m=hole*smoothstep(1.02,.985,r);
    float fade=1.-smoothstep(2.1,2.7,z);
    c=mix(c,ir,m*fade);cov=max(cov,m*fade);
    if(k>uOpen-.5&&k<uOpen+.5)a=max(a,(1.-hole)*step(r,1.));
  }
  // uOpen: index of the iris whose pupil looks out on the world.
  o=vec4(c,1.-a);
}`;
