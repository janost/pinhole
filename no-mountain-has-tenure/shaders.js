'use strict';
const GLSL = (() => {
  const quad = 'out vec2 uv;void main(){uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);gl_Position=vec4(uv*2.-1.,1,1);}';

  // ---- shared: frame constants, sky, shadows, lighting -------------------------------------------
  const frame = `
uniform mat4 uVP,uIVP,uS0,uS1;uniform vec3 uCam;uniform float uT;
uniform vec3 uSun,uSunC,uDawn,uZen,uHor,uGlow,uAmbU,uAmbD;uniform float uStars,uFog,uCirrus,uCloudY;
uniform sampler3D tNoise,tCloud;
uniform vec4 uLamp;uniform vec3 uLampC;
const float PI=3.14159265;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 skyBase(vec3 d){
  float y=max(d.y,0.),s=max(dot(d,uDawn),0.),az=dot(normalize(d.xz+1e-5),normalize(uDawn.xz))*.5+.5;
  vec3 c=mix(uHor,uZen,1.-exp(-y*4.2));
  c+=uGlow*(az*az*az*(exp(-y*7.)*.75+exp(-y*2.4)*.16)+pow(s,10.)*.22+pow(s,90.)*.8);
  return c;
}
vec3 fogged(vec3 c,vec3 P){vec3 v=P-uCam;float d=length(v);v/=d;float f=1.-exp(-pow(d*uFog,1.35));return mix(c,skyBase(normalize(vec3(v.x,max(v.y,.015),v.z))),f);}
`;
  const shadow = `
uniform sampler2DShadow tS0,tS1;
float shadow(vec3 P,vec3 N){
  vec3 q=(uS0*vec4(P+N*.006,1)).xyz*.5+.5;float s=0.;
  if(all(lessThan(abs(q.xy-.5),vec2(.48)))&&q.z<1.){
    float e=1./2048.;q.z-=.0006;
    for(int i=0;i<4;i++){vec2 o=vec2(i&1,i>>1)*2.-1.;s+=texture(tS0,vec3(q.xy+o*e*1.1,q.z));}return s*.25;
  }
  q=(uS1*vec4(P+N*.03,1)).xyz*.5+.5;if(any(greaterThan(abs(q-.5),vec3(.49))))return 1.;
  return texture(tS1,vec3(q.xy,q.z-.0012));
}
vec3 light(vec3 P,vec3 N,vec3 alb,float ao,float snow,float sh){
  vec3 V=normalize(uCam-P);float nl=dot(N,uSun);
  float dif=mix(max(nl,0.),max((nl+.25)/1.25,0.),snow*.8);
  float back=pow(max(dot(-V,uSun),0.),4.);
  vec3 c=alb*uSunC*sh*dif;
  c+=alb*uSunC*sh*snow*back*pow(1.-max(dot(N,V),0.),2.)*1.6;                         // light through a snow edge
  c+=alb*ao*mix(uAmbD,uAmbU,N.y*.5+.5);
  c+=alb*ao*uGlow*max(dot(N,normalize(vec3(uDawn.x,.1,uDawn.z)))*.6+.4,0.)*.16;
  vec3 l=uLamp.xyz-P;float r2=dot(l,l);c+=alb*uLampC*max(dot(N,l)/sqrt(r2)*.7+.3,0.)/(1.+r2*uLamp.w);
  return c;
}
`;
  const skin = `
uniform highp sampler2D tBones;uniform float uRows;
mat3x4 boneM(int h,int i){int x=i*3;return mat3x4(texelFetch(tBones,ivec2(x,h),0),texelFetch(tBones,ivec2(x+1,h),0),texelFetch(tBones,ivec2(x+2,h),0));}
mat3x4 skinM(int h,uvec4 s,vec4 w){mat3x4 m=boneM(h,int(s.x))*w.x;if(w.y>0.)m+=boneM(h,int(s.y))*w.y;if(w.z>0.)m+=boneM(h,int(s.z))*w.z;if(w.w>0.)m+=boneM(h,int(s.w))*w.w;return m;}
`;
  // rock, snow, forest: everything a mountain is made of, in the animal's own rest coordinates
  const mountain = `
uniform vec3 uVein; // progress, strength, beat
vec3 terrain(vec3 R,vec3 RN,float h,float seed,float snowline,vec3 tint,float treeLine,float dist,out vec3 rn,out float snow,out vec3 glow){
  vec3 o=vec3(seed*3.1,seed*1.7,seed*2.3);
  vec4 a=texture(tNoise,R*1.35+o),w=texture(tNoise,R*2.9+o.zxy);vec3 q=R+(w.xyz-.5)*.016;
  vec4 b=texture(tNoise,q*vec3(5.1,1.6,5.1)+o),c=texture(tNoise,q*vec3(17.,8.,17.)+o),e=texture(tNoise,q*vec3(41.,27.,41.)+o);
  float rb=abs(b.w-.5)*2.,rc=abs(c.w-.5)*2.,re=abs(e.w-.5)*2.;                         // creases, where the ridges meet
  vec3 g=(a.xyz-.5)*.5+(b.xyz-.5)*sign(b.w-.5)*vec3(1.5,.6,1.5)+(c.xyz-.5)*sign(c.w-.5)*vec3(2.1,1.1,2.1)+(e.xyz-.5)*sign(e.w-.5)*1.5;
  vec3 gs=(a.xyz-.5)*.5+(b.xyz-.5)*vec3(1.1,.5,1.1)+(c.xyz-.5)*.75+(e.xyz-.5)*.25;
  float near=smoothstep(1.4,.25,dist);vec4 d=vec4(.5);
  if(near>0.){d=texture(tNoise,R*vec3(97.,61.,97.)+o);g+=(d.xyz-.5)*sign(d.w-.5)*1.5*near;gs+=(d.xyz-.5)*.30*near;}
  float y=h+R.x*.16+(w.w-.5)*.10+seed;                                                 // beds of rock, tilted and bent
  float st=texture(tNoise,vec3(.37,y*1.7,.21)).w,st2=texture(tNoise,vec3(.7,y*7.3,.5)).w,st3=texture(tNoise,vec3(.1,y*23.,.9)).w;
  vec3 rock=mix(vec3(.050,.055,.070),vec3(.200,.190,.190),smoothstep(.30,.70,st*.45+st2*.35+st3*.25+(e.w-.5)*.25))*tint;
  rock*=(.30+.95*smoothstep(.02,.30,rc))*(.45+.70*smoothstep(.0,.22,rb))*(.55+.6*smoothstep(.0,.25,re));
  float up=RN.y-dot(g-RN*dot(g,RN),vec3(0,1,0))*.30;
  float cov=up*1.35+(h-snowline)*1.25+(a.w-.5)*.7-(rb-.35)*.75-(rc-.35)*.55-(re-.35)*.45+(st2-.5)*.55+(st3-.5)*.45;
  snow=smoothstep(.26,.40,cov);
  float wood=smoothstep(treeLine+.12,treeLine-.1,h+(b.w-.5)*.5)*(1.-snow*.8);
  vec3 alb=mix(rock,vec3(.026,.036,.030)*(.6+.8*c.w),wood*.85);
  alb=mix(alb,vec3(.74,.78,.85),snow);
  g=mix(g*.85,gs*.62,snow);g-=RN*dot(g,RN);rn=normalize(RN-g);
  glow=vec3(0);
  if(uVein.y>0.){                                                                      // serum, finding its way down the gullies
    float D=length(R-vec3(1.2,1.86,0.))+(a.w-.5)*.5,wv=uVein.x-D,th=.010+.007*dist;
    float ln=(1.-smoothstep(th*.3,th,abs(b.w-.5)))*smoothstep(.40,.60,w.w)+.55*(1.-smoothstep(th*.6,th*2.,abs(c.w-.5)))*smoothstep(.50,.62,a.w+(w.w-.5)*.4);
    glow=vec3(1.,.27,.035)*ln*smoothstep(0.,.15,wv)*(exp(-max(wv,0.)*1.0)*1.5+.10+.45*uVein.z)*uVein.y*(1.-snow*.80);
    glow+=vec3(1.,.25,.03)*exp(-wv*wv*60.)*.16*uVein.y;
  }
  return alb;
}
`;

  const horseVS = (depth) => `
layout(location=0) in vec3 aP;layout(location=1) in vec4 aN;layout(location=2) in uvec4 aS;layout(location=3) in vec4 aW;
uniform int uFirst;uniform vec4 uInst[24];
${depth ? 'uniform mat4 uLVP;' : 'uniform mat4 uVP;'}${skin}
${depth ? '' : 'out vec3 vR,vRN,vP;out mat3 vM;out float vAO;flat out vec4 vI,vJ;'}
uniform int uMap[12];
void main(){
  int h=uMap[gl_InstanceID+uFirst];mat3x4 m=skinM(h,aS,aW);
  vec3 P=vec4(aP,1)*m;
  ${depth ? 'gl_Position=uLVP*vec4(P,1);' : 'vR=aP;vRN=aN.xyz;vP=P;vAO=aN.w*.5+.5;vI=uInst[h*2];vJ=uInst[h*2+1];vM=mat3(m[0].xyz,m[1].xyz,m[2].xyz);gl_Position=uVP*vec4(P,1);'}
}`;
  const horseFS = frame + shadow + mountain + `
in vec3 vR,vRN,vP;in mat3 vM;in float vAO;flat in vec4 vI,vJ;out vec4 o;
void main(){
  vec3 RN=normalize(vRN),rn,glow;float snow,dist=length(uCam-vP);
  vec3 alb=terrain(vR,RN,vR.y-.50*smoothstep(1.0,1.2,vR.x)*smoothstep(1.4,1.7,vR.y),vI.x,vI.y,vJ.rgb,vI.z,dist,rn,snow,glow);
  vec3 N=normalize(rn*vM);
  float ao=vAO*vAO;
  // the lids are this same hide with an almond cut in it; the edge, and the inside of the nostril, stay bare and wet
  vec2 ev=(vR.xy-vec2(1.243,1.838))/.030;ev=vec2(ev.x*.93+ev.y*.36,ev.y*.93-ev.x*.36);
  if(dot(ev,ev)<6.&&vR.x>1.1&&vR.y>1.7){
    float op=vJ.w,k=sqrt(max(1.-ev.x*ev.x*.92,0.)),up=op*.60*k-(1.-op)*.16*k,lo=-op*.44*k-(1.-op)*.18*k;
    float rl=ev.y>up?ev.y-up:lo-ev.y;
    bool cut=ev.y<up&&ev.y>lo&&op>.01;if(cut&&abs(ev.x)<.93)discard;
    float in1=smoothstep(1.25,.9,abs(ev.x));
    float rim=smoothstep(.17,.05,abs(rl))*in1,fold=(1.-smoothstep(.0,.055,abs(rl-.30-.10*op)))*step(up,ev.y)*in1+(1.-smoothstep(.0,.04,abs(rl-.24)))*step(ev.y,lo)*in1*.6;
    alb=mix(alb,vec3(.020,.014,.013),max(rim,fold*.65));snow*=1.-max(rim,fold*.5);
    rn=normalize(rn+vec3(0,(ev.y>up?1.:-1.)*(rim*.5-fold*.5),sign(vR.z)*rim*.4));
    if(cut&&abs(ev.x)<1.045){alb=vec3(.016,.010,.010);snow=0.;}                          // the corners, wet and dark
    if(op<.5)alb=mix(alb,vec3(.004),(1.-smoothstep(.0,.035,abs(ev.y-(up+lo)*.5)))*in1*(1.-op*2.));
    N=normalize(rn*vM);ao*=1.-.5*fold;
  }
  float ns=smoothstep(.028,.016,length(vec3(vR.xy-vec2(1.533,1.570),abs(vR.z)-.042)));alb=mix(alb,vec3(.02,.014,.014),ns);
  vec3 c=light(vP,N,alb,ao,snow,shadow(vP,normalize(RN*vM)));
  c+=glow*vI.w;
  if(dist<2.5){float sp=hash(floor(vR.xy*2300.)+floor(vR.z*2300.));c+=uSunC*snow*step(.9985,sp)*pow(max(dot(reflect(-uSun,N),normalize(uCam-vP)),0.),6.)*3.;}
  o=vec4(fogged(c,vP),1);
}`;

  // sleeping ranges: a height field draped over a lying animal, instanced
  const shellVS = (depth) => `
layout(location=0) in vec2 aG;
uniform sampler2D tH;uniform vec4 uSh[36];uniform vec2 uExt;
${depth ? 'uniform mat4 uLVP;' : 'uniform mat4 uVP;out vec3 vR,vRN,vP;out float vAO;flat out vec4 vI;flat out vec3 vTint;out float vK;flat out mat2 vRot;'}
void main(){
  vec4 A=uSh[gl_InstanceID*3],B=uSh[gl_InstanceID*3+1],C=uSh[gl_InstanceID*3+2]; // x z yaw scale | seed snow collapse kind | tint, lift
  vec2 uv=aG;vec4 t=textureLod(tH,vec2(uv.x,(uv.y+B.w)/3.),0.);
  vec3 R=vec3((uv.x-.5)*uExt.x+.15,t.x,(uv.y-.5)*uExt.y);
  float n=fract(sin(dot(floor(uv*vec2(46,38)),vec2(12.9898,78.233)))*43758.5453);
  float k=clamp(B.z*2.2-n*.4-.8*clamp((1.15-R.x)/2.6,0.,1.),0.,1.); // the head comes free first
  k*=k;
  vec3 Q=R;Q.y=mix(R.y,-.35,k);Q.xz+=vec2(sin(n*40.),cos(n*40.))*k*.22;Q.z*=1.+k*.5;
  float c=cos(A.z),s=sin(A.z);vec3 P=vec3(A.x+A.w*(c*Q.x+s*Q.z),A.w*Q.y+C.w,A.y+A.w*(c*Q.z-s*Q.x));
  ${depth ? 'gl_Position=uLVP*vec4(P,1);' : `vR=R;vRN=vec3(t.y,sqrt(max(0.,1.-t.y*t.y-t.z*t.z)),t.z);vP=P;vAO=t.w;vI=B;vTint=C.rgb;vK=k;vRot=mat2(c,-s,s,c);gl_Position=uVP*vec4(P,1);`}
}`;
  const shellFS = frame + shadow + mountain + `
in vec3 vR,vRN,vP;in float vAO;flat in vec4 vI;flat in vec3 vTint;in float vK;flat in mat2 vRot;out vec4 o;
void main(){
  if(vK>0.&&texture(tNoise,vR*2.7).w<.30+vK*3.2)discard;
  vec3 rn,glow;float snow,dist=length(uCam-vP);
  vec3 alb=terrain(vR,normalize(vRN),vR.y*1.25+.72,vI.x,vI.y+.20,vTint,.98,dist,rn,snow,glow);
  vec3 N=rn;N.xz=vRot*rn.xz;
  vec3 c=light(vP,N,alb,vAO,snow,shadow(vP,N));
  if(dist<2.5){float sp=hash(floor(vR.xz*2300.));c+=uSunC*snow*step(.9985,sp)*pow(max(dot(reflect(-uSun,N),normalize(uCam-vP)),0.),6.)*4.;}
  o=vec4(fogged(c,vP),1);
}`;

  // pines: attached to hide or to a range (shell index in place of a bone row)
  const treeVS = `
layout(location=0) in vec4 aV;                      // cone vertex, snow amount
layout(location=1) in vec4 aT;layout(location=2) in vec4 aU;layout(location=3) in uvec4 aS;layout(location=4) in vec4 aW;
uniform int uRow;uniform vec4 uShell;uniform float uLift;uniform float uKeep;${frame}${skin}
out vec3 vP,vN;out float vSn,vAO;
void main(){
  vec3 n=normalize(aU.xyz);float s=aT.w;
  if(fract(aU.w*57.31)>uKeep)s=0.;
  vec3 x=normalize(cross(n,vec3(.13,.2,1))),z=cross(x,n);
  float a=aU.w*40.;vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*aV.xz;
  vec3 L=aT.xyz+(x*q.x+z*q.y+n*aV.y)*s,NL=normalize(x*q.x+z*q.y+n*.35);
  if(uShell.w>0.){float c=cos(uShell.z),d=sin(uShell.z);vP=vec3(uShell.x+uShell.w*(c*L.x+d*L.z),uShell.w*L.y+uLift,uShell.y+uShell.w*(c*L.z-d*L.x));vN=vec3(c*NL.x+d*NL.z,NL.y,c*NL.z-d*NL.x);}
  else{mat3x4 m=skinM(uRow,aS,aW);vP=vec4(L,1)*m;vN=normalize(NL*mat3(m[0].xyz,m[1].xyz,m[2].xyz));}
  vSn=aV.w;vAO=.35+.65*aV.y;gl_Position=uVP*vec4(vP,1);
}`;
  const treeFS = frame + shadow + `
in vec3 vP,vN;in float vSn,vAO;out vec4 o;
void main(){vec3 N=normalize(vN);vec3 alb=mix(vec3(.018,.030,.024),vec3(.30,.34,.40),smoothstep(.6,.95,vSn+N.y*.25));
  o=vec4(fogged(light(vP,N,alb,vAO,.3,shadow(vP,N)),vP),1);}`;

  // small solid things: climber, huts, the village. Boxes and wedges with a colour and an ember.
  const propVS = `
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;
uniform mat4 uM;${frame}
out vec3 vP,vN;out vec4 vC;
void main(){vec4 p=uM*vec4(aP,1);vP=p.xyz;vN=normalize(mat3(uM)*aN);vC=aC;gl_Position=uVP*p;}`;
  const propFS = frame + shadow + `
in vec3 vP,vN;in vec4 vC;uniform float uEmber;out vec4 o;
void main(){vec3 N=normalize(vN);vec3 c=light(vP,N,vC.rgb,1.,0.,shadow(vP,N));o=vec4(fogged(c+vC.rgb*vC.a*uEmber,vP),1);}`;

  // ---- the eye ------------------------------------------------------------------------------------
  const eyeVS = `
layout(location=0) in vec3 aP;uniform int uRow;uniform vec4 uEye;uniform float uSide,uGrow;${frame}${skin}
out vec3 vL,vP;out mat3 vM;
void main(){vL=aP;mat3x4 m=boneM(uRow,4);vec3 r=vec3(uEye.xy,uEye.z*uSide)+aP*uEye.w*uGrow;vP=vec4(r,1)*m;vM=mat3(m[0].xyz,m[1].xyz,m[2].xyz);gl_Position=uVP*vec4(vP,1);}`;
  const eyeFS = frame + shadow + `
in vec3 vL,vP;in mat3 vM;uniform float uSide,uOpen,uGaze;uniform float uWake;out vec4 o;
void main(){
  vec3 n=normalize(vL);n.z*=uSide;                       // outward is +z
  float x=(n.x*.93+n.y*.36)*1.393-.05,y=(n.y*.93-n.x*.36)*1.393;              // the eye slopes down toward the nose
  vec3 W=normalize(normalize(vL)*vM),V=normalize(uCam-vP);
  // refract into the cornea, look at the iris plane
  vec2 q=vec2(x-uGaze*.12,y);float r=length(q*vec2(.90,1.05));
  float a=atan(q.y,q.x);
  float fib=texture(tNoise,vec3(cos(a)*1.3,sin(a)*1.3,r*.35)).w*.55+texture(tNoise,vec3(cos(a)*4.6,sin(a)*4.6,r*.6+.4)).w*.45;
  float ragged=(texture(tNoise,vec3(q.x*2.6,.2,.6)).w-.5)*.16*smoothstep(-.05,.15,q.y);      // the ragged awning over a horse's pupil
  float pup=length(q*vec2(1.,2.0))-mix(.44,.37,uWake)+ragged;                                // which lies on its side
  vec3 iris=mix(vec3(.050,.017,.005),vec3(.23,.085,.018),smoothstep(.25,.80,fib));
  iris*=smoothstep(.98,.60,r)*(.55+.45*smoothstep(.0,.30,pup))*(.6+.55*uWake);
  iris+=vec3(1.,.33,.04)*uWake*.22*pow(fib,2.)*(1.3-r)*smoothstep(.0,.14,pup)*smoothstep(.86,.5,r);
  vec3 c=mix(vec3(.003,.003,.005),iris,smoothstep(-.01,.05,pup));
  c=mix(c,vec3(.040,.028,.026),smoothstep(.84,.96,r));
  float vis=.25+.75*shadow(vP,W);
  c*=(uAmbU+uAmbD)*1.2+uSunC*vis*max(dot(W,uSun)*.6+.4,0.)+uLampC*.25+uWake*.8;
  // the world in it
  vec3 R=reflect(-V,W);float fr=.025+.6*pow(1.-max(dot(W,V),0.),4.);
  vec3 env=skyBase(normalize(vec3(R.x,abs(R.y)*.8+.02,R.z)));float hz=smoothstep(-.02,.05,R.y);
  env=mix(uAmbD*.5+uGlow*.05,env,hz);env*=.6+.8*smoothstep(.3,.7,texture(tNoise,vec3(R.xz*.35,.2)).w);
  c+=env*fr*2.2+uSunC*pow(max(dot(R,uSun),0.),900.)*14.*vis;
  // he is in there too, holding his lamp up
  vec2 m=vec2(x,y)-vec2(-.20,.27);c+=uWake*uLampC*(exp(-dot(m,m)*2600.)*3.+exp(-dot(m,m)*160.)*.10);
  float k=sqrt(max(1.-x*x*.92,0.)),lidS=smoothstep(.0,.30,uOpen*.60*k-y)*smoothstep(-.02,.12,y+uOpen*.44*k);c*=.18+.82*lidS;
  o=vec4(fogged(c,vP),1);
}`;

  // ---- sky ----------------------------------------------------------------------------------------
  const skyFS = frame + `
in vec2 uv;out vec4 o;uniform vec4 uMoon;
void main(){
  vec4 h=uIVP*vec4(uv*2.-1.,1,1);vec3 d=normalize(h.xyz/h.w-uCam);
  vec3 c=skyBase(d);
  if(d.y>0.){
    if(uStars>0.){
      vec3 g=normalize(vec3(.35,.55,.76));float band=exp(-pow(dot(d,g)*3.4,2.));
      vec4 n=texture(tNoise,d*.55),m=texture(tNoise,d*1.9+.4);
      c+=uStars*band*(vec3(.022,.026,.042)*smoothstep(.25,.85,n.w+m.w*.45-.1)+vec3(.03,.018,.014)*pow(m.w,3.))*smoothstep(0.,.3,d.y);
      for(int k=0;k<2;k++){
        float s=k==0?290.:150.;vec3 a=abs(d),f;vec2 q;float face;
        if(a.x>a.y&&a.x>a.z){q=d.yz/a.x;face=d.x>0.?1.:2.;}else if(a.y>a.z){q=d.xz/a.y;face=3.;}else{q=d.xy/a.z;face=d.z>0.?4.:5.;}
        vec2 p=q*s,i=floor(p),u=fract(p)-.5;float r=hash(i+face*71.+float(k)*331.),r2=hash(i+face*17.+91.);
        float on=step(1.-(k==0?.05+.13*band:.022+.03*band),r);vec2 w=vec2(r2,fract(r2*37.7))*.6-.3;
        float b=on*pow(fract(r*91.7),6.)*5.+on*.12;float tw=.75+.25*sin(uT*(2.+r2*5.)+r2*60.);
        c+=uStars*b*tw*mix(vec3(1.,.82,.66),vec3(.7,.84,1.),r2)*smoothstep(.21,.0,length(u-w))*smoothstep(.0,.16,d.y)*.8;
      }
    }
    if(uMoon.w>0.){
      float m=dot(d,uMoon.xyz);float R=.99972;
      if(m>R){vec3 X=normalize(cross(uMoon.xyz,vec3(0,1,0))),Y=cross(X,uMoon.xyz);vec2 p=vec2(dot(d,X),dot(d,Y))/sqrt(1.-R*R);
        vec3 n=vec3(p,sqrt(max(0.,1.-dot(p,p))));float l=max(dot(n,normalize(vec3(-.75,.25,.55))),0.);
        c=mix(c,vec3(.9,.92,1.)*(.03+l*(.55+.6*texture(tNoise,vec3(p*.25,.1)).w)),smoothstep(R,R+.00002,m)*uMoon.w)*mix(1.,1.6,uMoon.w);}
    }
    // high ice cloud, lit from under the horizon long before anything else is
    vec2 p=d.xz/(d.y+.12)*.16+uT*.0012;
    vec2 wp=p+(texture(tNoise,vec3(p*.6,.8)).xy-.5)*.35;
    float f=texture(tNoise,vec3(wp*vec2(.8,2.2),.13)).w*.6+texture(tNoise,vec3(wp*vec2(2.1,6.5),.47)).w*.4;
    float cv=smoothstep(.47,.80,f)*smoothstep(.02,.22,d.y)*uCirrus;
    float s=max(dot(d,uDawn),0.);
    vec3 cc=uHor*.55+uGlow*(.18+1.3*pow(s,3.))*vec3(1.,.72,.70);
    c=mix(c,c*.6+cc,cv*.85);
  }
  if(uMoon.w>0.){float m=max(dot(d,uMoon.xyz),0.);c+=uMoon.w*vec3(.08,.10,.16)*(pow(m,700.)*1.2+pow(m,40.)*.22);}
  c+=uGlow*smoothstep(.99988,.99994,dot(d,uDawn))*9.*smoothstep(-.005,.0,d.y)*step(.2,uGlow.r);
  o=vec4(c,1);
}`;

  // ---- the cloud sea ------------------------------------------------------------------------------
  const cloudLib = `
uniform sampler2D tDist;uniform vec4 uDC;
vec4 disturb(vec2 p){vec2 u=(p-uDC.xy)/uDC.z;float e=max(abs(u.x),abs(u.y));if(e>1.)return vec4(0);return texture(tDist,u*.5+.5)*smoothstep(1.,.85,e);}
float swell(vec2 p){float a=texture(tNoise,vec3(p*.037+uT*.0015,.31)).w,b=texture(tNoise,vec3(p*.13-uT*.003,.66)).w;return (a-.5)*1.25+(b-.5)*.55;}
`;
  const cloudFS = frame + shadow + cloudLib + `
in vec2 uv;out vec4 o;uniform sampler2D tDepth;uniform vec2 uPix;uniform float uShafts,uSteps,uFrame;
float gH;vec4 gD;
float dens(vec3 p,bool fine){
  gD=disturb(p.xz);gH=swell(p.xz)+.02+uCloudY+gD.x;float b=gH-p.y;
  if(b<-.42&&p.y>uCloudY-.18)return 0.;
  float e=texture(tCloud,p*vec3(.30,.36,.30)+vec3(uT*.006,0,0)).r;
  float s=b+(e-.49)*1.75;s=max(s,(uCloudY-.34-p.y)*2.2+(e-.49)*.9); // a lower deck, so there is no floor to see
  if(fine)s+=(texture(tCloud,p*1.25+vec3(0,uT*.02,0)).g-.51)*.50;
  return clamp(s*5.,0.,1.);
}
float inS(vec3 p){vec3 q=(uS1*vec4(p,1)).xyz*.5+.5;if(any(greaterThan(abs(q-.5),vec3(.49))))return 1.;return texture(tS1,vec3(q.xy,q.z-.001));}
void main(){
  float z=texture(tDepth,uv).r;vec4 h=uIVP*vec4(uv*2.-1.,z*2.-1.,1);vec3 E=h.xyz/h.w-uCam;float D=length(E);vec3 d=E/D;
  if(z>=1.)D=1e4;
  float j=ign(gl_FragCoord.xy+uFrame*5.588238);
  float mu=dot(d,uSun),ph=.35+.65*pow(max(mu,0.),3.)+1.7*pow(max(mu,0.),22.);
  vec3 acc=vec3(0);float T=1.;
  // shafts: haze over the cloud, lit wherever no animal is in the way
  if(uShafts>0.){
    float L=min(D,11.),lit=0.,wt=0.;const int N=9;
    for(int i=0;i<N;i++){float t=L*pow((float(i)+j)/float(N),1.4);vec3 p=uCam+d*t;float w=exp(-max(p.y,0.)*.9)*(t+.3);lit+=inS(p)*w;wt+=w;}
    float dens=uShafts*L*exp(-max(uCam.y+d.y*L*.4,0.)*.55);
    acc+=(uSunC*(lit/wt)*(.06+.94*pow(max(mu,0.),6.)))*dens*.016;T*=exp(-dens*.012);
  }
  float yt=.85+uCloudY,yb=-.75,t0=0.,t1=min(D,95.);bool hit=true;
  if(uCam.y>yt){if(d.y>=-.0005)hit=false;else t0=(yt-uCam.y)/d.y;}
  if(d.y<0.)t1=min(t1,(yb-uCam.y)/d.y);else if(uCam.y<yt)t1=min(t1,(yt-uCam.y)/max(d.y,1e-3));
  if(hit&&t0<t1){
    float t=t0,N=uSteps;vec3 S=vec3(0);float Tc=1.;
    t+=(.063+t0*.0126)*j;
    for(float i=0.;i<N;i++){
      if(t>t1||Tc<.02)break;
      float dt=.045+t*.009;
      vec3 p=uCam+d*t;float q=dens(p,t<16.);
      if(q>.003){
        vec4 g=gD;float dep=clamp((gH-p.y)*1.7+.12,0.,1.);
        float q2=dens(p+uSun*.22+vec3(0,.05,0),false);
        float lit=exp(-q2*2.6)*(.25+.75*clamp((q-q2)*1.5+.5,0.,1.))*(1.-dep*.6);
        float sh=t<34.?inS(p):1.;
        vec3 c=uSunC*lit*sh*ph*.62+mix(uAmbU,uAmbD*.55,dep)*.92+uGlow*.10*(1.-dep);
        c+=vec3(.62,.74,1.)*g.y*(.35+dep*1.6);
        vec3 l=uLamp.xyz-p;c+=uLampC*.16/(1.+dot(l,l)*uLamp.w*.5);
        float a=1.-exp(-q*dt*11.);
        float f=1.-exp(-pow(t*uFog,1.35));
        c=mix(c,skyBase(normalize(vec3(d.x,.015,d.z))),f);
        S+=c*a*Tc;Tc*=1.-a;
      }
      else dt=max(dt*1.4,(p.y-gH-.34)/max(-d.y,.05)*.6);
      t+=dt;
    }
    if(D>t&&d.y<0.){                             // under everything there is only more of it
      vec3 c=mix(uAmbU,uAmbD*.55,.6)+uSunC*.05;float f=1.-exp(-pow(max(t,t0)*uFog,1.35));
      S+=mix(c,skyBase(normalize(vec3(d.x,.015,d.z))),f)*Tc;Tc=0.;
    }
    acc+=S*T;T*=Tc;
  }
  o=vec4(acc,T);
}`;

  // the cloud pass is cheap and noisy; the last few frames, moved to where they belong, make it smooth
  const taaFS = `in vec2 uv;out vec4 o;uniform sampler2D tCl,tHist,tDepth;uniform mat4 uIVP,uPVP;uniform vec3 uCam;uniform vec2 uPix;uniform float uKeep,uCloudY;
void main(){
  vec4 c=texture(tCl,uv),lo=c,hi=c,av=c;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){if(x==0&&y==0)continue;vec4 s=texture(tCl,uv+vec2(x,y)*uPix);lo=min(lo,s);hi=max(hi,s);av+=s;}av/=9.;
  float z=texture(tDepth,uv).r;vec4 h=uIVP*vec4(uv*2.-1.,z*2.-1.,1);vec3 E=h.xyz/h.w-uCam;float D=z>=1.?1e4:length(E);vec3 d=normalize(E);
  float t=d.y<-.001?min(D,max((.05+uCloudY-uCam.y)/d.y,.3)):min(D,60.);
  vec4 q=uPVP*vec4(uCam+d*t,1);vec2 u=q.xy/q.w*.5+.5;
  if(q.w<=0.||any(greaterThan(abs(u-.5),vec2(.5)))){o=av;return;}
  vec4 m=texture(tHist,u);vec4 pad=(hi-lo)*.15;m=clamp(m,lo-pad,hi+pad);
  o=mix(mix(c,av,.35),m,uKeep);
}`;

  // hooves, bow waves, avalanches: splats into a sheet that follows the herd
  const splatVS = `layout(location=0) in vec4 aA;layout(location=1) in vec4 aB;uniform vec4 uDC;out vec2 q;flat out vec4 vB;
void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=c;vB=aB;gl_Position=vec4((aA.xy-uDC.xy+c*aA.z)/uDC.z,0,1);}`;
  const splatFS = `in vec2 q;flat in vec4 vB;out vec4 o; // age height flash ring
void main(){float r=length(q);if(r>1.)discard;float w=smoothstep(1.,.7,r);
  float ring=exp(-pow((r-vB.x*.8-.08)*9.,2.))*vB.w*(1.-vB.x),hole=-exp(-r*r*26./(1.+vB.x*3.))*vB.w*1.1*(1.-vB.x);
  o=vec4((vB.y*exp(-r*r*6.)+ring+hole)*w,vB.z*exp(-r*r*7.)*w,0,0);}`;

  const compFS = `in vec2 uv;out vec4 o;uniform sampler2D tCol,tDepth,tCl;uniform vec2 uLow;uniform vec2 uNF;
float lin(float z){return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-(z*2.-1.)*(uNF.y-uNF.x));}
void main(){
  vec3 c=texture(tCol,uv).rgb;float z=lin(texture(tDepth,uv).r);
  vec2 p=uv*uLow-.5,f=fract(p),b=(floor(p)+.5)/uLow;vec4 s=vec4(0);float w=0.;
  for(int i=0;i<4;i++){vec2 k=vec2(i&1,i>>1),u=b+k/uLow;float zz=lin(texture(tDepth,u).r);vec2 g=mix(1.-f,f,k);float a=(g.x*g.y+.002)/(.004+abs(zz-z)/z);s+=texture(tCl,u)*a;w+=a;}
  s/=w;o=vec4(c*s.a+s.rgb,1);
}`;

  // ---- spindrift ----------------------------------------------------------------------------------
  const partVS = `
layout(location=0) in vec4 iP;layout(location=1) in vec4 iV;layout(location=2) in vec4 iM;
out vec4 oP;out vec4 oV;out vec4 oM;
uniform float uDt,uT,uSeed;uniform vec3 uWind;uniform vec4 uEm[12],uHoof[12];uniform int uHero,uRowsN;uniform sampler2D tEmit;uniform sampler3D tNoise;uniform float uGust;
${skin}
uint H(uint x){x^=x>>16;x*=0x7feb352du;x^=x>>15;x*=0x846ca68bu;x^=x>>16;return x;}
float R(inout uint s){s=H(s+0x9e3779b9u);return float(s>>8)/16777216.;}
void main(){
  oP=iP;oV=iV;oM=iM;gl_Position=vec4(0);
  uint s=H(uint(gl_VertexID)*1973u+uint(uSeed)*9277u);
  float dead=step(iV.w,iP.w);
  if(dead>.5){
    int h=gl_VertexID<uHero?0:1+(gl_VertexID%10);vec4 e=uEm[h]*min(uDt*60.,3.);float r=R(s);
    int k=-1;if(r<e.x)k=0;else if((r-=e.x)<e.y)k=1;else if((r-=e.y)<e.z)k=2;else if((r-=e.z)<e.w)k=3;
    if(k<0){oP.w=1.;oV.w=0.;return;}
    int n=682,i=int(R(s)*float(n));int row=k==0?0:k==1?1:k==2?2+int(R(s)*4.):6;
    float hf=1.;if(k==3){hf=uHoof[h][i&3];if(R(s)>hf){oP.w=1.;oV.w=0.;return;}}
    vec4 a=texelFetch(tEmit,ivec2(i*3,row),0),b=texelFetch(tEmit,ivec2(i*3+1,row),0),c=texelFetch(tEmit,ivec2(i*3+2,row),0);
    vec3 j=vec3(R(s),R(s),R(s))*2.-1.;
    vec3 rest=a.xyz+j*(k==3?.05:k==2?.012:.010);
    uvec4 bi=uvec4(b+.5);vec3 P=vec4(rest,1)*skinM(h,bi,c),Q=vec4(rest,1)*skinM(h+uRowsN,bi,c);
    vec3 v=(P-Q)/max(uDt,1e-3);if(dot(v,v)>900.)v=vec3(0);v.y*=.45;
    P-=v*uDt*R(s);
    vec3 u=vec3(R(s),R(s),R(s))*2.-1.;
    oP=vec4(P,0);
    if(k==0){oV=vec4(v*.95+u*.10+vec3(0,.10,0),.40+1.0*R(s)*R(s));oM=vec4(0,.0022+.0040*R(s),.6+.6*R(s),float(h));}
    else if(k==1){oV=vec4(v*.95+u*.09,.35+.95*R(s)*R(s));oM=vec4(1,.0025+.0045*R(s),.6+.6*R(s),float(h));}
    else if(k==2){oV=vec4(v*.8+u*.22+vec3(0,.05,0),1.1+1.9*R(s));oM=vec4(2,.005+.015*R(s)*R(s),.5+.5*R(s),float(h));}
    else{oV=vec4(v*.15+u*vec3(.8,.5,.8)+vec3(0,.9*hf+.6*R(s),0),.8+1.2*R(s));oM=vec4(3,.015+.035*R(s),.5+.5*R(s),float(h));}
    return;
  }
  vec3 p=iP.xyz,v=iV.xyz;float k=iM.x;
  vec3 g=texture(tNoise,p*.55+vec3(uT*.05,0,uT*.03)).xyz-.5,g2=texture(tNoise,p*2.1-vec3(0,uT*.11,0)).xyz-.5;
  vec3 cu=vec3(g.y-g.z,g.z-g.x,g.x-g.y)*2.6+vec3(g2.y-g2.z,g2.z-g2.x,g2.x-g2.y)*1.3;
  float drag=k<.5?1.05:k<1.5?.85:k<2.5?.9:1.3;
  v+=((uWind+cu*uGust)-v)*drag*uDt;v.y-=(k<1.5?.22:k<2.5?.75:.95)*uDt;
  oP=vec4(p+v*uDt,iP.w+uDt);oV=vec4(v,iV.w);
}`;
  const partDrawVS = frame + shadow + `
layout(location=0) in vec4 iP;layout(location=1) in vec4 iV;layout(location=2) in vec4 iM;
uniform vec3 uFlow;uniform float uAsp,uPx;out vec2 q;out vec4 vC;
void main(){
  float a=iP.w/max(iV.w,1e-3);if(a>=1.||iV.w<=0.){gl_Position=vec4(2,2,2,1);return;}
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=c;float k=iM.x;
  float sz=iM.y*(k<1.5?1.+a*2.2:1.+a*(k<2.5?3.2:4.5));
  vec4 A=uVP*vec4(iP.xyz,1);if(A.w<.03){gl_Position=vec4(2,2,2,1);return;}
  vec3 rv=iV.xyz-uFlow;float len=k<1.5?.055:.012;
  vec4 B=uVP*vec4(iP.xyz-rv*len,1);
  vec2 s0=A.xy/A.w*vec2(uAsp,1),s1=B.xy/B.w*vec2(uAsp,1),dir=s0-s1;float L=length(dir);dir=L>1e-5?dir/L:vec2(1,0);
  float px=sz*uPx/A.w,mn=max(px,.0011);
  L=min(L,.35);
  vec2 pos=s0-dir*L*.5+dir*c.x*(L*.5+mn)+vec2(-dir.y,dir.x)*c.y*mn;
  float al=(k<1.5?.42:k<2.5?.26:.18)*iM.z*smoothstep(0.,.08,a)*pow(1.-a,1.3)*min(px/mn,1.);
  al*=mn/(mn+L*.22);al*=smoothstep(.02,.12,A.w)*(k<1.5?mix(.25,1.,smoothstep(.4,2.2,A.w)):1.)*smoothstep(-.15,.12,iP.y-uCloudY);
  vec3 d=normalize(iP.xyz-uCam);float mu=max(dot(d,uSun),0.);
  vec3 lc=uSunC*shadow(iP.xyz,vec3(0))*(.30+.55*pow(mu,3.)+1.3*pow(mu,18.))+mix(uAmbD,uAmbU,.65)*.85+uGlow*.06;
  vec3 l=uLamp.xyz-iP.xyz;lc+=uLampC*.5/(1.+dot(l,l)*uLamp.w);
  float f=1.-exp(-pow(A.w*uFog,1.35));lc=mix(lc,skyBase(normalize(vec3(d.x,max(d.y,.015),d.z))),f);
  vC=vec4(lc,al);gl_Position=vec4(pos/vec2(uAsp,1)*A.w,A.z,A.w);
}`;
  const partFS = `in vec2 q;in vec4 vC;out vec4 o;void main(){float r=dot(q,q);if(r>1.)discard;float a=vC.a*exp(-r*2.6)*(1.-r*r);o=vec4(vC.rgb*a,a);}`;

  // points of light: the lamp, windows, lanterns
  const glowVS = `layout(location=0) in vec4 aP;layout(location=1) in vec4 aC;uniform mat4 uVP;uniform float uAsp,uPx;out vec2 q;out vec3 vC;
void main(){vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;q=c;vC=aC.rgb;vec4 A=uVP*vec4(aP.xyz,1);A.z-=aC.w*A.w*.0;float s=max(aP.w*uPx/A.w,.004);gl_Position=vec4(A.xy+c*s*A.w/vec2(uAsp,1),A.z-.0004*A.w,A.w);}`;
  const glowFS = `in vec2 q;in vec3 vC;out vec4 o;void main(){float r=length(q);if(r>1.)discard;float g=exp(-r*r*90.)*3.+.10/(r*r*60.+.35)*(1.-r);o=vec4(vC*g,0);}`;

  // ---- noise volumes ------------------------------------------------------------------------------
  const volFS = `in vec2 uv;out vec4 o;uniform float uZ;uniform int uMode;
vec3 h3(ivec3 i,int P){i=((i%P)+P)%P;uvec3 q=uvec3(i)+uvec3(17,59,83)*uint(P);q=q*1664525u+1013904223u;q.x+=q.y*q.z;q.y+=q.z*q.x;q.z+=q.x*q.y;q^=q>>16;q.x+=q.y*q.z;q.y+=q.z*q.x;q.z+=q.x*q.y;return vec3(q&0xffffffu)/float(0xffffffu);}
float gn(vec3 p,int P){ivec3 i=ivec3(floor(p));vec3 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);float r=0.;
  for(int k=0;k<8;k++){ivec3 c=ivec3(k&1,k>>1&1,k>>2);vec3 g=h3(i+c,P)*2.-1.,w=mix(1.-u,u,vec3(c));r+=dot(g,f-vec3(c))*w.x*w.y*w.z;}return r;}
float wn(vec3 p,int P){ivec3 i=ivec3(floor(p));vec3 f=fract(p);float m=9.;
  for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){ivec3 c=ivec3(x,y,z);vec3 d=vec3(c)+h3(i+c,P)-f;m=min(m,dot(d,d));}return sqrt(m);}
float f1(vec3 p){return gn(p*4.,4)*.95+gn(p*8.+.37,8)*.52+gn(p*16.+.71,16)*.27;}
void main(){vec3 p=vec3(uv,uZ);
  if(uMode==0){float e=1./64.,v=f1(p);vec3 g=vec3(f1(p+vec3(e,0,0)),f1(p+vec3(0,e,0)),f1(p+vec3(0,0,e)))-v;o=vec4(clamp(g*2.6+.5,0.,1.),clamp(v*.72+.5,0.,1.));}
  else{float w=1.-wn(p*3.,3)*.95,x=1.-wn(p*6.,6)*.95,y=1.-wn(p*12.,12)*.95,g=gn(p*3.,3)*.6+gn(p*6.,6)*.3+.5;
    float a=w*.55+x*.3+y*.15;o=vec4(clamp(mix(a,g,.25)*1.12-.05,0.,1.),clamp(x*.55+y*.45,0.,1.),0,1);}
}`;

  // ---- lens ---------------------------------------------------------------------------------------
  const downFS = `in vec2 uv;out vec4 o;uniform sampler2D tCol;uniform vec2 uPix;uniform float uKnee;
void main(){vec3 c=texture(tCol,uv).rgb*4.;for(int i=0;i<4;i++)c+=texture(tCol,uv+(vec2(i&1,i>>1)*2.-1.)*uPix).rgb;c/=8.;
  if(uKnee>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(uKnee,uKnee*3.5,l);c=min(c,vec3(12.));}o=vec4(c,1);}`;
  const upFS = `in vec2 uv;out vec4 o;uniform sampler2D tCol;uniform vec2 uPix;uniform float uK;
void main(){vec3 c=vec3(0);for(int i=0;i<4;i++){vec2 k=vec2(i&1,i>>1)*2.-1.;c+=texture(tCol,uv+k*uPix*.75).rgb*2.;c+=texture(tCol,uv+vec2(k.x,0)*(i<2?1.:0.)*uPix*1.5+vec2(0,k.x)*(i<2?0.:1.)*uPix*1.5).rgb;}o=vec4(c/12.*uK,1);}`;
  const finalFS = `in vec2 uv;out vec4 o;uniform sampler2D tCol,tBloom;uniform vec2 uPix;uniform float uT,uExp,uFade,uBloom,uAmber,uShake;uniform vec2 uKick;
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 tone(vec3 x){ // filmic, with a little cross-talk so sunlight goes to cream and not to yellow
  x=mat3(.86,.07,.07,.09,.82,.09,.08,.10,.82)*x;x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);x=mat3(1.13,-.065,-.065,-.08,1.17,-.09,-.06,-.09,1.15)*x;return clamp(x,0.,1.);}
void main(){
  vec2 u=uv+uKick;vec2 v=uv-.5;
  vec3 c=texture(tCol,u).rgb;
  vec3 n=texture(tCol,u+vec2(uPix.x,0)).rgb+texture(tCol,u-vec2(uPix.x,0)).rgb+texture(tCol,u+vec2(0,uPix.y)).rgb+texture(tCol,u-vec2(0,uPix.y)).rgb;
  vec3 sh=c+(c-n*.25)*.30;c=max(mix(c,sh,1.),min(c,n*.2));
  c+=texture(tBloom,u).rgb*uBloom;
  c*=uExp*(1.-dot(v,v)*.55);
  c=tone(c);c=pow(c,vec3(1./2.2));
  c=mix(c,c*c*(3.-2.*c),.27);
  float g=hash(gl_FragCoord.xy+fract(uT)*917.)-.5;c+=g*.028*(1.-.5*c.g);
  o=vec4(c*uFade,1);
}`;
  return { quad, horseVS, horseFS, shellVS, shellFS, treeVS, treeFS, propVS, propFS, eyeVS, eyeFS, skyFS, cloudFS, taaFS, splatVS, splatFS, compFS, partVS, partDrawVS, partFS, glowVS, glowFS, volFS, downFS, upFS, finalFS };
})();
