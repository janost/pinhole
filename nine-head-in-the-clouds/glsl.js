'use strict';
// Shader library. Units are kilometres unless a name says otherwise.
const GL = {};

GL.hash = `
uvec3 pcg3(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 h33(ivec3 p){ return vec3(pcg3(uvec3(p+32768)))*(1./4294967295.); }
vec3 h32(ivec2 p){ return h33(ivec3(p,7)); }
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
`;

// ---------------------------------------------------------------- noise bakes
// Tileable 3D noise. R: billows (inverted Worley fbm), G and B: two wisps (value fbm).
GL.noise3 = GL.hash + `
in vec2 vUV; uniform float uZ; out vec4 o;
float worley(vec3 p, int per){
  ivec3 i=ivec3(floor(p)); vec3 f=fract(p); float d=1e9;
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    ivec3 c=ivec3(x,y,z); ivec3 g=(i+c+per*4)%per;
    vec3 r=vec3(c)+h33(g+per*131)-f; d=min(d,dot(r,r)); }
  return sqrt(d);
}
float vnoise(vec3 p, int per){
  ivec3 i=ivec3(floor(p)); vec3 f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); float s=0.;
  for(int k=0;k<8;k++){ ivec3 c=ivec3(k&1,(k>>1)&1,(k>>2)&1); ivec3 g=(i+c+per*4)%per;
    vec3 w=mix(1.-f,f,vec3(c)); s+=h33(g+per*77).x*w.x*w.y*w.z; }
  return s;
}
void main(){
  vec3 p=vec3(vUV,uZ);
  float b=0.,a=.58; int per=4;
  for(int i=0;i<3;i++){ b+=a*(1.-min(1.,worley(p*float(per),per)*1.05)); a*=.5; per*=2; }
  float w=0.; a=.53; per=4;
  for(int i=0;i<4;i++){ w+=a*vnoise(p*float(per),per); a*=.5; per*=2; }
  float w2=0.; a=.53; per=4; vec3 p2=p+vec3(.37,.61,.13); p2=fract(p2);
  for(int i=0;i<4;i++){ w2+=a*vnoise(p2*float(per),per); a*=.5; per*=2; }
  o=vec4(sat(b*1.25),sat((w-.5)*1.7+.5),sat((w2-.5)*1.7+.5),1.);
}`;

// Tileable 2D noise. R: fbm, G: salt polygon ridges, B: fine grain, A: dots.
GL.noise2 = GL.hash + `
in vec2 vUV; out vec4 o;
float vn(vec2 p,int per,int s){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); f=f*f*(3.-2.*f); 
  #define H(a,b) h33(ivec3((i+ivec2(a,b)+per)%per,s)).x
  return mix(mix(H(0,0),H(1,0),f.x),mix(H(0,1),H(1,1),f.x),f.y); }
float fbm(vec2 u,int per,int oct,int s){ float r=0.,a=.5,n=0.; for(int i=0;i<oct;i++){ r+=a*vn(u*float(per),per,s+i); n+=a; a*=.52; per*=2; } return r/n; }
void main(){
  float f=fbm(vUV,4,7,1);
  int per=14; vec2 p=vUV*float(per)+ (vec2(fbm(vUV,8,4,31),fbm(vUV,8,4,53))-.5)*.9; ivec2 i=ivec2(floor(p)); vec2 q=fract(p);
  vec2 mr,mg; float md=8.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 g=ivec2(x,y); vec2 r=vec2(g)+h33(ivec3((i+g+per)%per,9)).xy*.8+.1-q; float d=dot(r,r); if(d<md){md=d;mr=r;mg=vec2(g);} }
  md=8.;
  for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){ ivec2 g=ivec2(mg)+ivec2(x,y); vec2 r=vec2(g)+h33(ivec3((i+g+per*2)%per,9)).xy*.8+.1-q; if(dot(mr-r,mr-r)>1e-5) md=min(md,dot(.5*(mr+r),normalize(r-mr))); }
  float gr=fbm(vUV,64,3,71);
  int pd=60; vec2 dp=vUV*float(pd); ivec2 di=ivec2(floor(dp)); vec2 df=fract(dp); float dots=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 h=h33(ivec3((di+ivec2(x,y)+pd)%pd,17)); vec2 r=vec2(x,y)+h.xy-df; dots=max(dots,(1.-smoothstep(.1,.42,length(r)))*(.4+.6*h.z)); }
  o=vec4(sat((f-.5)*1.9+.5),1.-smoothstep(0.,.13,md),gr,dots);
}`;

// ------------------------------------------------------------------ terrain
GL.terrainH = GL.hash + `
in vec2 vUV; out vec4 o; uniform float uHalf;
#define NB ${'${NB}'}
uniform vec4 uButte[NB]; // x, z, radius, height
uniform vec4 uButteB[NB]; // stretch, angle, seed, kind
float vn(vec2 p,int s){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h33(ivec3(i,s)).x,h33(ivec3(i+ivec2(1,0),s)).x,f.x),mix(h33(ivec3(i+ivec2(0,1),s)).x,h33(ivec3(i+ivec2(1,1),s)).x,f.x),f.y); }
float fbm(vec2 p,int o,int s){ float r=0.,a=.5; for(int i=0;i<o;i++){ r+=a*vn(p,s+i); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return r; }
float ridged(vec2 p,int o,int s){ float r=0.,a=.5,w=1.; for(int i=0;i<o;i++){ float n=1.-abs(vn(p,s+i)*2.-1.); n*=n*w; w=sat(n*1.6); r+=a*n; p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return r; }
float river(float z){ return -1.3+1.5*sin(z*.55+.4)+.55*sin(z*1.45+1.); }
float smax(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return max(a,b)+h*h*k*.25; }
float butteProfile(float d,float h,float n){
  // d: signed distance from the cap edge. Vertical cap, ledge, then a concave talus skirt.
  float cap=1.-smoothstep(-.012,.030,d+n*.02);
  float ledge=1.-smoothstep(.028,.062,d+n*.03);
  float tw=h*1.25+.08; float t=sat(1.-(d-.03)/tw); float talus=t*t*(.42+.10*n);
  return h*max(max(cap*(1.-.03*sat(-d*4.)),ledge*.72),talus);
}
void main(){
  vec2 p=(vUV*2.-1.)*uHalf;
  vec2 w=vec2(fbm(p*.45,4,3),fbm(p*.45+31.,4,9))-.47;
  float dP=length((p-vec2(.2,.3))*vec2(.82,1.08)+w*3.2)-4.3;
  float up=smoothstep(0.,1.1,dP);
  float h=.020*up+.085*smoothstep(.8,9.,dP);
  h+=up*.018*(fbm(p*1.6,5,20)-.2);
  float bad=smoothstep(.55,.75,fbm(p*.22+7.,3,40))*smoothstep(1.,3.,dP);
  h+=bad*.16*ridged(p*1.1+w,6,50);
  // northern plateau with stepped rim
  float pl=fbm(p*.5+3.,5,60); float dN=-(p.y+6.6+ (pl-.5)*4.2);
  float plate=.13*smoothstep(0.,.05,dN)+.12*smoothstep(.55,.62,dN+.5*(fbm(p*1.3,3,66)-.5))+.03*smoothstep(-.7,0.,dN);
  h=max(h,h*.6+plate*(.9+.15*fbm(p*1.2,4,70)));
  // dunes, south-east
  float dm=smoothstep(1.2,3.4,dP)*smoothstep(2.,6.,p.x*.7+p.y*.75);
  { vec2 q=p*mat2(.86,.5,-.5,.86); float s=q.x*2.3+2.2*fbm(q*vec2(.5,.8),3,80)+.3*sin(q.y*1.7); float f=fract(s); float cr=f<.72?smoothstep(0.,.72,f):1.-smoothstep(.72,1.,f); h=mix(h,h*.6+.03+.105*cr*(.45+fbm(q*.6,2,85)),dm); }
  for(int i=0;i<NB;i++){
    vec4 b=uButte[i],c=uButteB[i]; vec2 q=p-b.xy; if(dot(q,q)>16.) continue;
    float ca=cos(c.y),sa=sin(c.y); q=mat2(ca,-sa,sa,ca)*q; q.x/=c.x;
    float n1=fbm(p*2.6+c.z,4,100)-.47, n2=fbm(p*9.+c.z,3,120)-.45;
    float r=length(q); vec2 a=abs(q); r=mix(r,max(a.x,a.y),.45);
    float d=(r-b.z)+n1*min(.55,b.z*1.1)+n2*.10;
    h=smax(h,butteProfile(d,b.w,n2*2.)+ (d<0.? .012*n1:0.),.012);
  }
  // river and its canyon
  { float zr=p.y; float xr=river(zr); float sl=(river(zr+.02)-river(zr-.02))/.04; float d=abs(p.x-xr)/sqrt(1.+sl*sl);
    float bed=.085*smoothstep(-3.3,-12.,zr); float ww=.07+.05*fbm(p*2.,3,140); 
    float cl=bed+.16*smoothstep(ww,ww+.05,d)+.16*smoothstep(ww+.18,ww+.25,d+.08*(fbm(p*4.,3,150)-.5))+2.*smoothstep(ww+.5,ww+.9,d)-.003*(1.-smoothstep(0.,ww,d));
    float m=1.-smoothstep(-3.6,-2.9,zr); h=mix(h,min(h,cl),m); }
  // the town stands on a flat shoulder of the shore
  { float d=length((p-vec2(5.15,1.0))*vec2(1.,.8)); h=mix(.014,h,smoothstep(.55,1.3,d)); }
  float playa=1.-smoothstep(-.6,.25,dP);
  h=mix(h,-.0007+.0011*fbm(p*1.1,4,160),playa*(1.-step(.03,h)));
  o=vec4(h,0.,0.,1.);
}`;

GL.terrainN = `
in vec2 vUV; out vec4 o; uniform sampler2D uH; uniform float uHalf;
#define H(a) textureLod(uH,a,0.).r
void main(){
  vec2 px=1./vec2(textureSize(uH,0)); float c=2.*uHalf*px.x;
  float hl=H(vUV-vec2(px.x,0)),hr=H(vUV+vec2(px.x,0)),hd=H(vUV-vec2(0,px.y)),hu=H(vUV+vec2(0,px.y));
  vec3 n=normalize(vec3(hl-hr,2.*c,hd-hu)); float h0=H(vUV);
  float ao=0.; for(int i=0;i<12;i++){ float a=float(i)*.5236+.2; vec2 d=vec2(cos(a),sin(a)); float m=0.;
    for(int k=1;k<=6;k++){ float s=.035*pow(1.75,float(k)); m=max(m,(H(vUV+d*s/(2.*uHalf))-h0)/s); } ao+=1.-m/sqrt(1.+m*m); }
  o=vec4(n.x*.5+.5,n.z*.5+.5,ao/12.,1.);
}`;

// For each texel, the height below which the ground there is in shadow.
GL.terrainShadow = `
in vec2 vUV; out vec4 o; uniform sampler2D uH; uniform float uHalf; uniform vec3 uL;
float h_(vec2 p){ return fract(52.98*fract(dot(p*1024.,vec2(.0671,.00584)))); }
void main(){
  vec2 d=normalize(uL.xz+1e-5); float tn=max(uL.y,.004)/max(length(uL.xz),1e-4);
  float s=.02+.012*h_(vUV),m=-1.; for(int i=0;i<72;i++){ vec2 q=vUV+d*s/(2.*uHalf); if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) break; m=max(m,textureLod(uH,q,0.).r-s*tn); s*=1.072; if(s*tn>.7) break; }
  o=vec4(m,0.,0.,1.);
}`;

// ---------------------------------------------------------------- hydrology
// Shallow water by virtual pipes. State: water depth (m), ground wetness, vegetation, flowers.
GL.flux = `
out vec4 o; uniform sampler2D uS,uF,uSimH; uniform float uDt;
const float DX=${'${DX}'};
void main(){
  ivec2 i=ivec2(gl_FragCoord.xy), n=textureSize(uS,0)-1;
  #define Z(d) (texelFetch(uSimH,clamp(i+d,ivec2(0),n),0).r+texelFetch(uS,clamp(i+d,ivec2(0),n),0).r)
  float w=texelFetch(uS,i,0).r, h=texelFetch(uSimH,i,0).r+w;
  vec4 dh=h-vec4(Z(ivec2(-1,0)),Z(ivec2(1,0)),Z(ivec2(0,-1)),Z(ivec2(0,1)));
  vec4 f=max(vec4(0.),texelFetch(uF,i,0)*.9965+uDt*24000.*DX*dh*min(1.,.15+w*2.));
  float s=(f.x+f.y+f.z+f.w)*uDt; f*=min(1.,w*DX*DX/max(s,1e-6))*.98; o=f;
}`;
GL.water = GL.hash + `
out vec4 o; uniform sampler2D uS,uF,uSimH; uniform float uDt,uSunny,uTime; uniform vec4 uRainS[9],uRainR[9],uHoof[8]; uniform vec4 uDevS; uniform float uHalf;
const float DX=${'${DX}'};
void main(){
  ivec2 i=ivec2(gl_FragCoord.xy), n=textureSize(uS,0)-1; vec4 s=texelFetch(uS,i,0); vec4 f=texelFetch(uF,i,0);
  #define F(d) texelFetch(uF,clamp(i+d,ivec2(0),n),0)
  float in_=F(ivec2(-1,0)).y+F(ivec2(1,0)).x+F(ivec2(0,-1)).w+F(ivec2(0,1)).z;
  s.r+=uDt*(in_-(f.x+f.y+f.z+f.w))/(DX*DX);
  vec2 p=(vec2(gl_FragCoord.xy)/vec2(textureSize(uS,0))*2.-1.)*uHalf; float rain=0.;
  for(int k=0;k<9;k++){ if(uRainS[k].w<=0.) continue; vec2 d=p-uRainS[k].xy; d=vec2(dot(d,uRainR[k].xy),dot(d,vec2(-uRainR[k].y,uRainR[k].x)))/uRainS[k].z; rain+=uRainS[k].w*exp(-pow(abs(d.x+.1)/.62,2.6)-pow(abs(d.y)/.44,2.4)); }
  vec3 rn=h33(ivec3(i,int(uTime*60.)));
  s.r+=rain*uDt*.42*(.4+1.2*rn.x);
  if(s.r>.02) for(int k=0;k<8;k++){ if(uHoof[k].w==0.) continue; float r=length(p-uHoof[k].xy)/uHoof[k].z; s.r+=uHoof[k].w*(1.-r*r)*exp(-r*r)*min(1.,s.r*3.); }
  { float r=length(p-uDevS.xy)/uDevS.z; s.r-=min(s.r,uDevS.w*exp(-r*r*3.)*uDt*(.6+.8*rn.y)); }
  s.r=max(0.,s.r-uDt*(.00015+.0026*uSunny)*(s.r<.03?.25:1.));
  float wetT=max(rain>0.05?1.:0.,smoothstep(.015,.06,s.r));
  s.g+=(wetT>s.g?uDt*1.6*(wetT-s.g):-uDt*(.004+.012*uSunny)*s.g);
  // damp creeps outward, and the green follows it
  vec4 e4=texelFetch(uS,clamp(i+ivec2(1,0),ivec2(0),n),0),e5=texelFetch(uS,clamp(i-ivec2(1,0),ivec2(0),n),0),e6=texelFetch(uS,clamp(i+ivec2(0,1),ivec2(0),n),0),e7=texelFetch(uS,clamp(i-ivec2(0,1),ivec2(0),n),0); vec4 av=(e4+e5+e6+e7)*.25; s.g=max(s.g,mix(s.g,av.g,uDt*2.2*rn.y)); float seed_=max(s.b,av.b);
  float H=texelFetch(uSimH,i,0).r; float hx=texelFetch(uSimH,clamp(i+ivec2(1,0),ivec2(0),n),0).r-H, hz=texelFetch(uSimH,clamp(i+ivec2(0,1),ivec2(0),n),0).r-H;
  float ok=smoothstep(2.2,6.,H)*(1.-smoothstep(14.,30.,length(vec2(hx,hz))))*(1.-smoothstep(.5,1.4,s.r));
  s.b+=uDt*(.20*smoothstep(.14,.45,s.g)*ok*(1.05-s.b)*(.25+.75*smoothstep(0.,.25,seed_)+.5*rn.z)-(.0035+.004*uSunny)*(1.-smoothstep(.05,.3,s.g))*s.b);
  s.a+=uDt*(.17*smoothstep(.35,.8,s.b)*(1.05-s.a)-.007*(1.-smoothstep(.03,.2,s.g))*s.a);
  o=vec4(clamp(s.r,0.,40.),sat(s.g),sat(s.b),sat(s.a));
}`;
// Smoothed copy for shading: A = water, surface slope, wetness. B = vegetation, flowers.
GL.surf = `
uniform sampler2D uS,uSimH; layout(location=0) out vec4 a; layout(location=1) out vec4 b;
const float DX=${'${DX}'};
void main(){
  ivec2 i=ivec2(gl_FragCoord.xy), n=textureSize(uS,0)-1; vec4 s=vec4(0.); vec2 g=vec2(0.); float W=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 q=clamp(i+ivec2(x,y),ivec2(0),n); vec4 t=texelFetch(uS,q,0); float w=(x==0?2.:1.)*(y==0?2.:1.);
    s+=t*w; W+=w; float z=texelFetch(uSimH,q,0).r+t.r; if(t.r<.02) z=texelFetch(uSimH,i,0).r+texelFetch(uS,i,0).r; g+=vec2(x,y)*z*(x==0?2.:1.)*(y==0?2.:1.); }
  s/=W; g/=8.*DX; a=vec4(s.r,g,s.g); b=vec4(s.b,s.a,0.,1.);
}`;

// --------------------------------------------------------------- atmosphere
GL.atmosCore = `
const float Rg=6360.,Rt=6460.;
const vec3 bR=vec3(5.802,13.558,33.1)*1e-3; const float bMs=3.996e-3*2.2,bMa=.44e-3*2.2; const vec3 bO=vec3(.650,1.881,.085)*1e-3;
void medium(float h,out vec3 sR,out float sM,out vec3 ext){ float dr=exp(-h/8.),dm=exp(-h/1.4),dz=max(0.,1.-abs(h-25.)/15.); sR=bR*dr; sM=bMs*dm; ext=sR+sM+bMa*dm+bO*dz*1.25; }
float raySph(float r,float mu,float R){ float d=r*r*(mu*mu-1.)+R*R; return d<0.?-1.:-r*mu+sqrt(d); }
bool hitsGround(float r,float mu){ return mu<0.&&r*r*(mu*mu-1.)+Rg*Rg>=0.; }
vec2 transUV(float r,float mu){ float H=sqrt(Rt*Rt-Rg*Rg),rho=sqrt(max(0.,r*r-Rg*Rg)); float d=max(0.,-r*mu+sqrt(max(0.,r*r*(mu*mu-1.)+Rt*Rt))); float a=Rt-r,b=rho+H; return vec2((d-a)/(b-a),rho/H); }
`;
GL.trans = GL.atmosCore + `
in vec2 vUV; out vec4 o;
void main(){
  float H=sqrt(Rt*Rt-Rg*Rg),rho=H*vUV.y,r=sqrt(rho*rho+Rg*Rg); float a=Rt-r,b=rho+H,d=a+vUV.x*(b-a); float mu=d==0.?1.:clamp((H*H-rho*rho-d*d)/(2.*r*d),-1.,1.);
  float L=raySph(r,mu,Rt); vec3 od=vec3(0.); const int N=40; for(int i=0;i<N;i++){ float t=(float(i)+.5)/float(N)*L; float h=sqrt(r*r+t*t+2.*r*mu*t)-Rg; vec3 sR,e; float sM; medium(max(h,0.),sR,sM,e); od+=e; }
  o=vec4(exp(-od*L/float(N)),1.);
}`;
GL.multi = GL.atmosCore + `
in vec2 vUV; out vec4 o; uniform sampler2D uTrans;
void main(){
  float mus=vUV.x*2.-1.,r=Rg+.01+vUV.y*(Rt-Rg-.02); vec3 L2=vec3(0.),F=vec3(0.);
  for(int i=0;i<64;i++){ float ct=1.-2.*(float(i&7)+.5)/8.,ph=6.2831853*(float(i>>3)+.5)/8.,st=sqrt(1.-ct*ct); vec3 d=vec3(st*cos(ph),ct,st*sin(ph)); vec3 s=vec3(sqrt(1.-mus*mus),mus,0.);
    bool g=hitsGround(r,ct); float L=g?-r*ct-sqrt(max(0.,r*r*(ct*ct-1.)+Rg*Rg)):raySph(r,ct,Rt); vec3 T=vec3(1.); const int N=20; float dt=L/float(N);
    for(int k=0;k<N;k++){ float t=(float(k)+.4)*dt; vec3 p=vec3(0.,r,0.)+d*t; float rr=length(p); vec3 sR,e; float sM; medium(max(0.,rr-Rg),sR,sM,e); float mm=dot(p,s)/rr; vec3 st2=hitsGround(rr,mm)?vec3(0.):texture(uTrans,transUV(rr,mm)).rgb; vec3 ti=exp(-e*dt),sc=sR+sM; vec3 I=(1.-ti)/max(e,1e-6); F+=T*sc*I; L2+=T*sc*st2*I/(4.*3.14159265); T*=ti; }
    if(g){ vec3 p=vec3(0.,r,0.)+d*L; vec3 n=normalize(p); float mm=dot(n,s); if(mm>0.) L2+=T*texture(uTrans,transUV(Rg,mm)).rgb*mm*.35/3.14159265; } }
  o=vec4(L2/64./(1.-F/64.),1.);
}`;
// Sky view: x = azimuth from the sun, y = sqrt of elevation.
GL.skyview = GL.atmosCore + `
in vec2 vUV; out vec4 o; uniform sampler2D uTrans,uMulti; uniform vec3 uSunDir;
void main(){
  float az=vUV.x*vUV.x*3.14159265,el=vUV.y*vUV.y*1.5707963; vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az)); float sh=length(uSunDir.xz); vec3 s=vec3(sh,uSunDir.y,0.);
  float r=Rg+.35,mu=d.y; float L=raySph(r,mu,Rt); float c=dot(d,s); float pR=.0596831*(1.+c*c); float g=.78; float pM=.1193662*(1.-g*g)*(1.+c*c)/((2.+g*g)*pow(1.+g*g-2.*g*c,1.5));
  vec3 T=vec3(1.),S=vec3(0.); const int N=30; float tp=0.;
  for(int i=0;i<N;i++){ float a=float(i+1)/float(N); float t1=a*a*L,dt=t1-tp,t=tp+dt*.35; tp=t1; vec3 p=vec3(0.,r,0.)+d*t; float rr=length(p); vec3 sR,e; float sM; medium(rr-Rg,sR,sM,e); float mm=dot(p,s)/rr;
    float vis=smoothstep(-.006,.004,mm+sqrt(max(0.,1.-Rg*Rg/(rr*rr)))); vec3 st=vis*texture(uTrans,transUV(rr,mm)).rgb; vec3 ms=texture(uMulti,vec2(mm*.5+.5,(rr-Rg)/(Rt-Rg))).rgb; vec3 ti=exp(-e*dt); S+=T*(st*(sR*pR+sM*pM)+ms*(sR+sM))*(1.-ti)/max(e,1e-6); T*=ti; }
  o=vec4(S,1.);
}`;

GL.sky = `
uniform sampler2D uSky,uN2; uniform vec3 uSunDir,uMoonDir; uniform float uNight,uTime,uSunI;
vec3 skyLut(vec3 d){ float yy=max(d.y,0.); if(yy<.06) yy=.03+yy*yy/.12; float el=asin(min(yy,1.)); vec2 a=normalize(d.xz+1e-6),b=normalize(uSunDir.xz+1e-6); float az=acos(clamp(dot(a,b),-1.,1.)); return texture(uSky,vec2(sqrt(az/PI),sqrt(el/1.5707963))).rgb*uSunI*vec3(1.05,.955,1.06); }
vec3 skyBase(vec3 d){ float y=max(d.y,0.); return skyLut(d)+uNight*(mix(vec3(.0135,.0165,.0285),vec3(.0032,.0056,.0135),sqrt(y))); }
`;
// Everything beyond the terrain: sun, moon, stars, high thin cloud.
GL.skyFull = `
uniform vec3 uSunG;
vec3 stars(vec3 d){
  vec3 a=abs(d); vec2 uv; float f; if(a.x>a.y&&a.x>a.z){uv=d.yz/a.x;f=d.x>0.?0.:1.;}else if(a.y>a.z){uv=d.xz/a.y;f=d.y>0.?2.:3.;}else{uv=d.xy/a.z;f=d.z>0.?4.:5.;}
  vec3 s=vec3(0.); vec3 ax=normalize(vec3(.35,.45,-.82)); float b=dot(d,ax); float mw=exp(-b*b*11.); vec4 n=texture(uN2,uv*.23+f*.17); vec4 n2=texture(uN2,uv*.61+f*.31);
  float dust=smoothstep(.38,.72,n.r*.6+n2.r*.4+.25*(1.-abs(b)*6.));
  s+=mw*vec3(.075,.070,.088)*(.18+1.2*n2.r*n2.r)*(1.-.85*dust*exp(-b*b*45.));
  for(int k=0;k<2;k++){ float sc=k==0?150.:75.; vec2 g=uv*sc; ivec2 i=ivec2(floor(g)); vec3 h=h33(ivec3(i,int(f)+k*8)); float th=k==0?mix(.55,.2,mw):.72; if(h.z>th){ vec2 q=fract(g)-.5-(h.xy-.5)*.7; float m=pow((h.z-th)/(1.-th),7.)*(k==0?.5:2.); float tw=.8+.2*sin(uTime*(2.+h.x*5.)+h.y*40.); s+=exp(-dot(q,q)*(k==0?110.:260.))*m*tw*mix(vec3(1.,.72,.5),vec3(.65,.8,1.),h.x)*1.4; } }
  return s;
}
vec4 cirrus(vec3 d){
  if(d.y<.012) return vec4(0.); vec2 p=d.xz/(d.y+.09)*.16; p+=uTime*vec2(.00035,.0001);
  float w=texture(uN2,p*.6).r; vec2 q=mat2(.8,.6,-.6,.8)*p; float th=texture(uN2,vec2(q.x*.35,q.y*3.4)+w*.32).r; float th2=texture(uN2,vec2(q.x*1.1,q.y*9.)+w*.7).r;
  float c=smoothstep(.46,.95,texture(uN2,p*.23+.4).r*.62+w*.38+(th-.5)*.42+(th2-.5)*.2); return vec4(vec3(1.),c*.62*smoothstep(.012,.16,d.y));
}
vec3 skyFull(vec3 d,float disc){
  vec3 c=skyBase(d); float cs=dot(d,uSunDir);
  float dk=uNight*smoothstep(.0,.25,d.y+.05); if(dk>.01) c+=stars(d)*dk*.5;
  { float m=dot(d,uMoonDir); float r=acos(clamp(m,-1.,1.))/.0185; if(uNight>.01){ if(r<1.){ vec3 rt=normalize(cross(vec3(0,1,0),uMoonDir)),up=cross(uMoonDir,rt); vec2 q=vec2(dot(d,rt),dot(d,up))/.0185; float z=sqrt(max(0.,1.-dot(q,q))); float mare=texture(uN2,q*.16+.33).r; float ph=sat(dot(vec3(q,z),normalize(vec3(.75,.2,.62)))*2.2); c=mix(c,vec3(1.,.94,.82)*(.55+.6*mare)*1.5,ph*(1.-smoothstep(.93,1.,r))*uNight); } c+=uNight*vec3(.35,.42,.6)*(.05*exp(-r*.35)+.012*exp(-r*.06)); } }
  float under=smoothstep(-.10,.06,uSunDir.y);
  vec4 ci=cirrus(d); vec3 hi=uSunG*(.10+.55*pow(sat(cs*.5+.5),6.)+.9*pow(sat(cs),40.))+skyLut(normalize(vec3(d.x,.25,d.z)))*1.1+uNight*vec3(.02,.025,.035); c=mix(c,hi,ci.a*.75);
  if(disc>0.&&uSunDir.y>-.03){ float a=acos(clamp(cs,-1.,1.))/.0088; c+=disc*uSunG*(1.-smoothstep(.9,1.05,a))*(60.*(1.-.45*(1.-sqrt(max(0.,1.-min(a*a,1.)))))); c+=uSunG*disc*.22*exp(-a*.32); }
  return c;
}`;
// Tiny table of light colours that every surface shader reads: 0 up, 1 mean horizon, 2 toward sun, 3 away.
GL.amb = GL.hash + GL.sky + `
out vec4 o;
void main(){
  int k=int(gl_FragCoord.x); vec2 s=normalize(uSunDir.xz+1e-6); vec3 c=vec3(0.); float w=0.;
  for(int e=0;e<4;e++)for(int a=0;a<8;a++){ float el=(float(e)+.35)/4.*1.4,az=float(a)*.7853982+.3; vec3 d=vec3(cos(el)*cos(az),sin(el),cos(el)*sin(az)); float q;
    if(k==0) q=d.y*cos(el); else if(k==1) q=cos(el)*exp(-d.y*4.); else q=exp(-d.y*5.)*pow(sat((k==2?1.:-1.)*dot(d.xz,s)*.5+.5),4.); c+=skyBase(d)*q; w+=q; }
  o=vec4(c/w,1.);
}`;

GL.shade = `
uniform sampler2D uAmb,uCloudSh,uTerrSh; uniform vec3 uL,uShC,uShU,uShV; uniform float uShR,uHalf; uniform vec3 uSunC,uFogB; 
vec3 amb(int i){ return texelFetch(uAmb,ivec2(i,0),0).rgb; }
float cloudShadow(vec3 p){ vec3 r=p-uShC; vec2 uv=vec2(dot(r,uShU),dot(r,uShV))/uShR; if(max(abs(uv.x),abs(uv.y))>.985) return 1.; vec2 m=textureLod(uCloudSh,uv*.5+.5,0.).rg; float l=dot(r,uL); return mix(1.,exp(-m.r),smoothstep(m.g+.28,m.g-.22,l)*smoothstep(.985,.80,max(abs(uv.x),abs(uv.y)))); }
float terrShadow(vec3 p){ vec2 uv=p.xz/(2.*uHalf)+.5; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return 1.; float s=textureLod(uTerrSh,uv,0.).r; return smoothstep(-.004,.012,p.y-s); }
vec3 fogT(float d){ return exp(-d*uFogB); }
`;
