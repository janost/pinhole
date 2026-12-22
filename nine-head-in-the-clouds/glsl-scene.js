'use strict';
GL.ray = `
uniform vec3 uCam,uCF,uCR,uCU; uniform vec2 uTan;
vec3 rayDir(vec2 uv){ vec2 n=uv*2.-1.; return uCF+uCR*n.x*uTan.x+uCU*n.y*uTan.y; }
const float ZN=.02,ZF=90.;
float linZ(float d){ return 2.*ZN*ZF/(ZF+ZN-(d*2.-1.)*(ZF-ZN)); }
`;
GL.fog = `
uniform float uMist;
vec3 fogCol(vec3 d){ return skyBase(normalize(vec3(d.x,max(d.y,.035)+.02,d.z))); }
float mistOD(vec3 ro,vec3 rd,float t){ const float h=.035; float a=exp(-max(ro.y,0.)/h),b=exp(-max(ro.y+rd.y*t,0.)/h); float y=rd.y*t; return uMist*(abs(y)<1e-4?a*t:abs((a-b)*h/rd.y))*.55; }
`;

GL.skyPass = GL.hash + GL.sky + GL.skyFull + GL.ray + `
in vec2 vUV; out vec4 o; void main(){ o=vec4(min(skyFull(normalize(rayDir(vUV)),1.),vec3(200.)),1.); }`;

// ------------------------------------------------------------------ ground
GL.terrVS = `
layout(location=0) in vec4 aNode; uniform sampler2D uH; uniform mat4 uVP; uniform vec3 uCam; uniform float uHalf,uSplit,uMirror; out vec3 vP;
void main(){
  const float N=64.; vec2 g=vec2(float(gl_VertexID%65),float(gl_VertexID/65)); vec2 p=aNode.xy+g/N*aNode.z; float d=length(vec3(p.x,0.,p.y)-vec3(uCam.x,0.,uCam.z));
  float m=smoothstep(.72,.97,d/(aNode.z*2.*uSplit)); g-=fract(g*.5)*2.*m; p=aNode.xy+g/N*aNode.z;
  float h=textureLod(uH,p/(2.*uHalf)+.5,0.).r; vP=vec3(p.x,h,p.y); gl_Position=uVP*vec4(p.x,uMirror>.5?-h:h,p.y,1.);
}`;
GL.terrFS = mirror => GL.hash + GL.sky + GL.shade + GL.ray + GL.fog + `
in vec3 vP; out vec4 o; uniform sampler2D uNA,uSA,uSB,uRefl; uniform vec2 uRes; uniform vec3 uFlashP,uFlashC2;
vec2 bump(vec2 s,float k){ float e=.004; float a=texture(uN2,s).r; return vec2(texture(uN2,s+vec2(e,0.)).r-a,texture(uN2,s+vec2(0.,e)).r-a)*k; }
void main(){
  ${mirror ? 'if(vP.y<.004) discard;' : ''}
  vec3 v=vP-uCam; float dist=length(v); v/=dist; vec2 wuv=vP.xz/(2.*uHalf)+.5;
  vec3 na=texture(uNA,wuv).rgb; vec3 N; N.xz=na.xy*2.-1.; N.y=sqrt(max(.02,1.-dot(N.xz,N.xz))); float steep=smoothstep(.12,.42,1.-N.y);
  vec4 sa=texture(uSA,wuv),sb=texture(uSB,wuv);
  vec2 rz=mat2(.803,.596,-.596,.803)*vP.xz; vec4 n0=.5*(texture(uN2,rz*.071)+texture(uN2,vP.xz*.0393+.37)); vec4 n1=texture(uN2,rz*.63+.3),n2=texture(uN2,vP.xz*5.3);
  // rock: horizontal strata, vertical fluting on the walls
  vec2 wx=vec2(vP.z,vP.y*.12)*2.1,wz=vec2(vP.x,vP.y*.12)*2.1; float ax=smoothstep(.3,.7,abs(N.x)/(abs(N.x)+abs(N.z)+1e-4)); float fl=mix(texture(uN2,wz*1.6).r,texture(uN2,wx*1.6).r,ax),fl2=mix(texture(uN2,wz*6.).r,texture(uN2,wx*6.).r,ax);
  float y=vP.y+(n1.r-.5)*.020+(fl-.5)*.012+(fl2-.5)*.006; float st=texture(uN2,vec2(y*2.6,.37)).r,st2=texture(uN2,vec2(y*11.,.71)).r; float strat=st*.6+st2*.4;
  vec3 rock=mix(vec3(.30,.105,.055),vec3(.68,.31,.155),smoothstep(.25,.72,strat)); rock=mix(rock,vec3(.80,.56,.38),smoothstep(.64,.84,st2)*.40); rock*=.55+.75*smoothstep(.2,.7,fl*.65+fl2*.35);
  vec3 sand=mix(vec3(.55,.265,.135),vec3(.76,.48,.275),smoothstep(.25,.8,n0.r*.6+n1.r*.4))*(.80+.4*n2.b); sand*=1.-.32*n2.a*smoothstep(.45,.7,n1.r)*smoothstep(.004,.012,vP.y);
  float cell=texture(uN2,vP.xz*.74).g,cell2=texture(uN2,vP.xz*3.1+.2).g; vec3 salt=mix(vec3(.70,.615,.55),vec3(.90,.86,.82),n1.r)*(.82+.3*n2.b); salt+=vec3(.16)*max(cell*.8,cell2*.45);
  float isSalt=smoothstep(.010,.0025,vP.y+(n1.r-.5)*.006); vec3 alb=mix(sand,salt,isSalt); alb=mix(alb,rock,steep);
  // ripples and pebbles tilt the normal
  vec2 bp=bump(vP.xz*.9,1.8)+bump(vP.xz*5.3,.7); bp*=1.-.8*isSalt; N=normalize(N+vec3(-bp.x,0.,-bp.y)*(1.-steep*.3)*smoothstep(14.,2.,dist)); if(steep>.0) N=normalize(N+vec3(N.z,0.,-N.x)*(fl2-.5)*steep*1.1+vec3(0.,(st2-.5)*steep*.9,0.));
  // what the rain left behind
  float wet=sa.a; alb*=mix(1.,.56,wet*(1.-sb.r*.6)*(1.-.4*isSalt));
  float gr1=texture(uN2,rz*1.9).r; float vg=smoothstep(.10,.55,sb.r*(.25+.85*n1.r+.65*gr1)-.10*(1.-n2.a)); vec3 green=mix(vec3(.12,.21,.05),vec3(.34,.45,.10),n2.r)*(.7+.6*n0.r); alb=mix(alb,green,vg*.92);
  float fa=0.; if(sb.g>.01){ float pat=texture(uN2,vP.xz*.115+.61).r,pat2=texture(uN2,vP.xz*.31+.13).r; float k=pat*.60+pat2*.36+(n2.r-.5)*.16+(n1.r-.5)*.10+.02; vec3 f=mix(vec3(1.,.20,.01),vec3(1.,.62,.02),smoothstep(.35,.45,k)); f=mix(f,vec3(.42,.12,.86),smoothstep(.45,.52,k)); f=mix(f,vec3(1.,.16,.44),smoothstep(.53,.60,k)); f=mix(f,vec3(1.,.95,.86),smoothstep(.61,.69,k));
    float dots=texture(uN2,vP.xz*13.).a,far=smoothstep(2.,7.,dist); float drift=smoothstep(.34,.54,n1.r*.35+gr1*.35+pat2*.3+sb.g*.20); fa=sb.g*drift*mix(smoothstep(.05,.42,dots),.78,far); alb=mix(alb,f*(.95+.75*n2.b),sat(fa*1.25)); }
  float ao=na.b; vec3 P=vP; float sh=terrShadow(P+vec3(0.,.002,0.)); float csh=cloudShadow(P); float nl=sat(dot(N,uL)); nl=mix(nl,.50+.50*nl,max(vg*.6,fa)); 
  vec3 E=uSunC*sh*csh*nl; vec3 A=(amb(0)*(.55+.45*N.y)+amb(1)*.42*(1.-N.y*.6))*ao; vec3 bnc=uSunC*vec3(.42,.22,.12)*.16*(1.-N.y*.5)*ao*sat(uL.y*3.+.2);
  vec3 fh=uFlashP-vP; float fd=dot(fh,fh); vec3 Ef=uFlashC2*sat(dot(N,normalize(fh)))/(fd+.12);
  vec3 c=alb*(E+A+bnc+Ef)*.42;
  ${mirror ? '' : `
  // standing water: salt ridges break the surface first
  float ridge=isSalt*(cell*.075+cell2*.03)+(n2.r-.5)*.05+(n1.r-.5)*.07; float dep=sa.r-ridge*.9; float cov=smoothstep(.0,.045,dep)*(1.-steep);
  if(cov>.001){
    vec2 suv=gl_FragCoord.xy/uRes; float nd=max(.02,-v.y); float calm=1./(1.+dist*.22);
    vec2 w1=bump(vP.xz*3.7+uTime*vec2(.011,.004),1.),w2=bump(vP.xz*9.1-uTime*vec2(.007,.016),1.); vec2 wn=(w1*.20+w2*.10)*calm*(.35+.65*sat(dep*2.))+clamp(sa.gb*.22,-.4,.4);
    float ft=.02+.98*pow(1.-sat(nd),5.); 
    vec2 off=vec2(dot(wn,uCR.xz),dot(wn,uCF.xz))*vec2(.42,.62)/(1.+dist*.10);
    vec3 rf=vec3(0.); float bl=(.0035+.006*sat(dep))*calm*2.; rf+=textureLod(uRefl,suv+off,0.).rgb*.4; rf+=textureLod(uRefl,suv+off*1.25+vec2(.0008,bl),0.).rgb*.3; rf+=textureLod(uRefl,suv+off*.8-vec2(.0008,bl*.8),0.).rgb*.3; 
    vec3 body=alb*(E*.6+A+Ef)*.42*exp(-max(dep,0.)*vec3(1.1,.62,.55)*1.4)+vec3(.018,.040,.042)*(amb(0)+.3*uSunC*sh*sat(uL.y))*(1.-exp(-max(dep,0.)*1.2)); 
    vec3 wN=normalize(vec3(-wn.x*.7,1.,-wn.y*.7)); vec3 H=normalize(uL-v); float nh=sat(dot(wN,H)); float a2=.0016+.0004*dist; float sp=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.))*.25*(.02+.98*pow(1.-sat(dot(H,uL)),5.)); vec3 glint=uSunC*sh*csh*min(sp,40.)*.55;
    float foam=smoothstep(.03,.18,length(sa.gb))*smoothstep(4.,9.,vP.y*1000.)*n2.r; 
    vec3 w=mix(body*.8,rf,mix(ft,1.,.30)*.96)+glint; w=mix(w,(E+A)*.30,foam*.55); c=mix(c,w,cov); }`}
  ${mirror ? 'vec3 ext=fogT(dist); c=c*ext+fogCol(vec3(v.x,abs(v.y),v.z))*(1.-ext);' : ''}
  o=vec4(min(c,vec3(200.)),1.);
}`;

// ---------------------------------------------------------- hat, town, poles
GL.meshVS = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aC; uniform mat4 uVP,uM; uniform float uMirror,uKind,uTime; out vec3 vP,vN,vQ; out vec4 vC;
void main(){ vec3 q=aP; if(uKind>1.5) q+=aN*sin(aP.y*3.+atan(aP.z,aP.x)*4.+uTime*9.)*.05*clamp(.3-aP.y,0.,1.); vec4 p=uM*vec4(q,1.); vP=p.xyz; vQ=aP; vN=mat3(uM)*aN; vC=aC; if(uMirror>.5) p.y=-p.y; gl_Position=uVP*p; }`;
GL.meshFS = GL.hash + GL.sky + GL.shade + GL.ray + GL.fog + `
in vec3 vP,vN,vQ; in vec4 vC; out vec4 o; uniform float uKind,uLamps,uMirror; uniform vec3 uFlashP,uFlashC2;
void main(){
  vec3 v=normalize(vP-uCam); vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 alb=vC.rgb; float em=0.;
  if(uKind>.5){ // felt: nap, wear, and a moth-eaten brim
    float a=atan(vQ.z,vQ.x); float n=texture(uN2,vec2(a*.9,length(vQ.xz)*2.1+vQ.y*2.)).r; float g=texture(uN2,vQ.xz*2.3+vQ.y).b; float w=texture(uN2,vQ.xz*.55+.2).r; 
    if(vC.a>.5){ float edge=length(vQ.xz); if(edge>.955+.06*n) discard; float hole=smoothstep(.76,.78,texture(uN2,vQ.xz*.42+.13).r); if(hole>.5&&edge>.55) discard; alb*=mix(.72,1.15,n)*(.82+.36*g); alb=mix(alb,alb*vec3(1.5,1.42,1.3),smoothstep(.55,.8,w)*.5); alb*=1.-.45*smoothstep(.55,.70,texture(uN2,vQ.xz*.42+.13).r)*step(.5,edge); }
  if(uKind>1.5){ float a=atan(vQ.z,vQ.x); vec2 g=vec2(a*3.2,vQ.y*3.4); g.x+=floor(g.y)*.5; vec2 q=fract(g)-.5; alb=mix(vec3(.56,.035,.022),vec3(.88,.80,.68),smoothstep(.24,.19,length(q))); alb*=.8+.4*texture(uN2,vec2(a,vQ.y)*3.).b; } } else em=vC.a;
  float sh=terrShadow(vP+vec3(0.,.004,0.))*(uKind>.5?1.:cloudShadow(vP)); float nl=dot(N,uL); float wrap=uKind>.5?sat(nl*.8+.2):sat(nl); vec3 E=uSunC*sh*wrap; vec3 A=amb(0)*(.5+.5*N.y)+amb(1)*.5; vec3 fh=uFlashP-vP; 
  vec3 c=alb*(E+A+uSunC*vec3(.40,.22,.12)*.25*sat(.3-N.y)+uFlashC2*sat(dot(N,normalize(fh)))/(dot(fh,fh)+.12))*.42; if(uKind>.5) c+=alb*uSunC*sh*pow(1.-sat(-dot(N,v)),3.)*.35*sat(dot(v,uL)+.4);
  if(em>0.) c=mix(c,vec3(1.,.55,.18)*3.2,em*uLamps);
  if(uMirror>.5){ if(vP.y<-.001) discard; float d=length(vP-uCam); vec3 e=fogT(d); c=c*e+fogCol(vec3(v.x,abs(v.y),v.z))*(1.-e); }
  o=vec4(c,1.);
}`;

// Ribbons facing the camera: lasso, lightning. aA = position + across, aB = tangent + width.
GL.ribVS = `
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; layout(location=2) in vec4 aC; uniform mat4 uVP; uniform vec3 uCam; uniform float uMirror,uPix; out vec4 vC; out float vX,vD;
void main(){ vec3 p=aA.xyz; vec3 v=p-uCam; float d=length(v); vD=d; float w=max(aB.w,d*uPix); vec3 s=normalize(cross(aB.xyz,v)); p+=s*aA.w*w; if(uMirror>.5) p.y=-p.y; vX=aA.w; vC=aC; vC.a*=min(1.,aB.w/w+.25); gl_Position=uVP*vec4(p,1.); }`;
GL.ribFS = GL.ray + `in vec4 vC; in float vX; in float vD; out vec4 o; uniform float uOcc; uniform vec2 uRes; uniform sampler2D uCl,uMo,uDepth;
void main(){ float a=1.-vX*vX; if(uOcc>.5){ vec2 uv=gl_FragCoord.xy/uRes; float z=textureLod(uDepth,uv,0.).r; if(z<1.&&linZ(z)*length(rayDir(uv))<vD-.01) discard; float T=textureLod(uCl,uv,0.).a; if(textureLod(uMo,uv,0.).z<vD-.03) a*=vC.a>.01?T:max(T,.02); } o=vec4(vC.rgb*a,vC.a*a); }`;

// Soft puffs: hoof dust, spray.
GL.puffVS = `
layout(location=0) in vec4 aA; layout(location=1) in vec4 aB; uniform mat4 uVP; uniform vec3 uCR,uCU; uniform float uMirror; out vec2 vQ; out vec4 vB; out vec3 vP;
void main(){ vec2 q=vec2((gl_VertexID&1)*2-1,(gl_VertexID>>1)*2-1); vec3 p=aA.xyz+(uCR*q.x+uCU*q.y)*aA.w; vQ=q; vB=aB; vP=p; if(uMirror>.5) p.y=-p.y; gl_Position=uVP*vec4(p,1.); }`;
GL.puffFS = GL.hash + GL.sky + GL.shade + `
in vec2 vQ; in vec4 vB; in vec3 vP; out vec4 o;
void main(){ float r=dot(vQ,vQ); if(r>1.) discard; float n=texture(uN2,vQ*.11+vB.zw*.37).r; float a=vB.x*(1.-r)*smoothstep(.25,.75,n+.35*(1.-r)); float s=dot(vec3(vQ,sqrt(1.-r)),vec3(.3,.6,.6))*.3+.7; vec3 alb=mix(vec3(.80,.52,.33),vec3(.9,.95,1.),vB.y); vec3 c=alb*(uSunC*cloudShadow(vP)*terrShadow(vP)*.42*s+amb(0)*.42+amb(1)*.2); o=vec4(c*a,a); }`;

// ------------------------------------------------------------------ clouds
GL.cloudPass = GL.hash + `#define STEPS 76\n` + GL.sky + GL.shade + GL.ray + GL.fog + GL.march + `
in vec2 vUV; layout(location=0) out vec4 oC; layout(location=1) out vec4 oM; uniform sampler2D uDepth; uniform vec2 uJit; uniform mat4 uPrevVP; uniform float uFrame,uDt;
void main(){
  vec2 uv=vUV+uJit; vec3 rr=rayDir(uv); float l=length(rr); vec3 rd=rr/l; float z=textureLod(uDepth,uv,0.).r; float d=z>=1.?60.:linZ(z)*l;
  float jit=h33(ivec3(gl_FragCoord.xy,int(uFrame))).x; vec4 c; float dep; vec3 vel; march(uCam,rd,.0,d,jit,c,dep,vel);
  float a=1.-c.a; if(a>0.){ vec3 e=fogT(dep); c.rgb=c.rgb*e+fogCol(rd)*(1.-e)*a; }
  // shafts: how much of the haze along this ray is in the herd's shadow
  float V=0.; float L=min(d,11.); for(int i=0;i<9;i++){ float t=(float(i)+jit)/9.; V+=cloudShadow(uCam+rd*L*t); } V/=9.;
  vec3 P=uCam+rd*min(dep,60.)-vel*uDt; vec4 q=uPrevVP*vec4(P,1.); vec2 pu=q.xy/q.w*.5+.5; oC=c; oM=vec4(uv-pu,min(dep,60.),V);
}`;
GL.reflCloud = GL.hash + `#define STEPS 48\n` + GL.sky + GL.skyFull + GL.shade + GL.ray + GL.fog + GL.march + `
in vec2 vUV; out vec4 o; uniform sampler2D uDepth,uScene;
void main(){
  vec3 rr=rayDir(vUV); float l=length(rr); vec3 rd=rr/l; if(rd.y>.012){ o=vec4(0.); return; } rd.y=min(rd.y,-.0008); vec3 up=vec3(rd.x,-rd.y,rd.z); vec3 ro=vec3(uCam.x,-uCam.y,uCam.z);
  float z=textureLod(uDepth,vUV,0.).r; bool sky=z>=1.; float d=sky?60.:linZ(z)*l; float t0=uCam.y/max(up.y,1e-4); vec3 bg=sky?skyFull(up,.5):textureLod(uScene,vUV,0.).rgb;
  float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec4 c; float dep; vec3 vel; march(ro,up,min(t0,59.),d,jit,c,dep,vel); float a=1.-c.a; if(a>0.){ vec3 e=fogT(dep); c.rgb=c.rgb*e+fogCol(up)*(1.-e)*a; }
  o=vec4(min(bg*c.a+c.rgb,vec3(60.)),1.);
}`;

// Temporal upsampling of the half-resolution cloud pass.
GL.taa = `
in vec2 vUV; layout(location=0) out vec4 oC; layout(location=1) out vec4 oV; uniform sampler2D uCur,uMot,uHist,uHistV; uniform vec2 uJit; uniform float uReset;
void main(){
  vec2 px=1./vec2(textureSize(uCur,0)); vec2 uv=vUV-uJit; vec4 cur=texture(uCur,uv); vec4 mo=texture(uMot,uv); vec4 a=cur,b=cur,m1=vec4(0.),m2=vec4(0.); float bd=mo.z; vec2 mv=mo.xy; float V=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 q=uv+vec2(x,y)*px; vec4 c=textureLod(uCur,q,0.); vec4 m=textureLod(uMot,q,0.); m1+=c; m2+=c*c; V+=m.w; if(m.z<bd){bd=m.z;mv=m.xy;} }
  m1/=9.; m2/=9.; V/=9.; vec4 sg=sqrt(max(m2-m1*m1,0.))*1.25; vec2 hu=vUV-mv; float al=.10; if(any(lessThan(hu,vec2(0.)))||any(greaterThan(hu,vec2(1.)))||uReset>.5) al=1.;
  vec4 h=clamp(textureLod(uHist,hu,0.),m1-sg-1e-4,m1+sg+1e-4); float hv=textureLod(uHistV,hu,0.).r; al=min(1.,al+.35*sat_(length(mv)*22.)); oC=mix(h,cur,al); oV=vec4(mix(hv,V,max(al*.7,uReset)),0.,0.,1.);
}`.replace('sat_(', 'min(1.,');

GL.composite = GL.hash + GL.sky + GL.shade + GL.ray + GL.fog + `
in vec2 vUV; out vec4 o; uniform sampler2D uScene,uDepth,uCloud,uCloudV;
void main(){
  vec3 rr=rayDir(vUV); float l=length(rr); vec3 rd=rr/l; vec3 c=texture(uScene,vUV).rgb; float z=textureLod(uDepth,vUV,0.).r; float V=texture(uCloudV,vUV).r; vec4 cl=texture(uCloud,vUV); float cs=dot(rd,uL); float k=.30+.45*pow(sat(cs*.5+.5),4.);
  vec3 fc=fogCol(rd)*mix(1.,V,k); 
  if(z<1.){ float d=linZ(z)*l; vec3 e=fogT(d); float m=exp(-mistOD(uCam,rd,d)); c=c*e*m+fc*(1.-e*m); }
  else { c*=mix(1.,V,k*.75*exp(-max(rd.y,0.)*3.)); }
  c=c*cl.a+cl.rgb; o=vec4(min(max(c,0.),vec3(200.)),1.);
}`;

GL.down = `in vec2 vUV; out vec4 o; uniform sampler2D uT; uniform float uFirst;
void main(){ vec2 p=1./vec2(textureSize(uT,0)); vec3 s=vec3(0.); 
  #define S(x,y) texture(uT,vUV+vec2(x,y)*p).rgb
  vec3 a=S(-1.,-1.),b=S(1.,-1.),c=S(-1.,1.),d=S(1.,1.); if(uFirst>.5){ a/=1.+max(a.r,max(a.g,a.b))*.12; b/=1.+max(b.r,max(b.g,b.b))*.12; c/=1.+max(c.r,max(c.g,c.b))*.12; d/=1.+max(d.r,max(d.g,d.b))*.12; } o=vec4((a+b+c+d)*.25,1.); }`;
GL.up = `in vec2 vUV; out vec4 o; uniform sampler2D uT,uB; uniform float uK;
void main(){ vec2 p=1./vec2(textureSize(uT,0)); vec3 s=texture(uT,vUV).rgb*4.; s+=(texture(uT,vUV+vec2(p.x,0.)).rgb+texture(uT,vUV-vec2(p.x,0.)).rgb+texture(uT,vUV+vec2(0.,p.y)).rgb+texture(uT,vUV-vec2(0.,p.y)).rgb)*2.; s+=texture(uT,vUV+p).rgb+texture(uT,vUV-p).rgb+texture(uT,vUV+vec2(p.x,-p.y)).rgb+texture(uT,vUV+vec2(-p.x,p.y)).rgb; o=vec4(mix(texture(uB,vUV).rgb,s/16.,uK),1.); }`;

// Tone map: per-channel shoulder over a hue-keeping log curve, then a warm print.
GL.final = GL.hash + `
in vec2 vUV; out vec4 o; uniform sampler2D uT,uBloom; uniform float uExp,uFrame,uBK,uFade; uniform vec2 uOut;
vec3 agx(vec3 v){ const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  v=A*v; v=clamp(log2(max(v,1e-10)),-12.47393,4.026069); v=(v+12.47393)/16.5; vec3 x2=v*v,x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; 
  // look: a little more slope and colour than the base curve
  v=pow(max(v,0.),vec3(1.34)); float l=dot(v,vec3(.2126,.7152,.0722)); v=l+1.42*(v-l);
  const mat3 I=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return pow(max(I*v,0.),vec3(2.2)); }
void main(){
  vec2 px=1./vec2(textureSize(uT,0)); vec3 c=texture(uT,vUV).rgb; vec3 n=(texture(uT,vUV+vec2(px.x,0.)).rgb+texture(uT,vUV-vec2(px.x,0.)).rgb+texture(uT,vUV+vec2(0.,px.y)).rgb+texture(uT,vUV-vec2(0.,px.y)).rgb)*.25; 
  vec3 sh=c+(c-n)*.45; c=clamp(sh,min(c,n)*.7,max(c,n)*1.35); c=mix(c,texture(uBloom,vUV).rgb,uBK); vec2 q=vUV-.5; c*=1.-.42*dot(q,q)*1.6; c=agx(c*uExp); c=pow(c,vec3(1./2.2));
  float g=h33(ivec3(gl_FragCoord.xy,int(uFrame))).x-.5; c+=g*.020*(1.-.6*dot(c,vec3(.33))); o=vec4(c*uFade,1.);
}`;
