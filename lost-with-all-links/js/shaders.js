'use strict';
// All GLSL except the FFT. COMMON is prepended to every scene shader.

const SKY_GLSL = `
uniform vec3 uSunDir; uniform float uDawn,uStorm;
vec3 sky(vec3 d,int oct){
  float y=max(d.y,0.), mu=max(dot(d,uSunDir),0.);
  vec2 az=normalize(d.xz+1e-5), saz=normalize(uSunDir.xz); float side=dot(az,saz)*.5+.5;
  // clear part: a slit of dusk under weather, or a pale paper dawn
  vec3 dusk=mix(vec3(.115,.125,.125),vec3(.020,.036,.055),smoothstep(0.,.35,y));
  dusk+=vec3(1.75,.56,.13)*exp(-y*13.)*pow(side,6.);
  dusk+=vec3(.55,.16,.11)*exp(-y*6.)*pow(side,3.)*.5;
  dusk+=vec3(2.2,.95,.34)*pow(mu,60.)*.9;
  vec3 dawn=mix(vec3(.66,.545,.40),vec3(.42,.455,.44),smoothstep(0.,.55,y));
  dawn=mix(dawn,vec3(.95,.62,.40),exp(-y*6.)*pow(side,4.)*.75);
  dawn+=vec3(.75,.46,.24)*pow(mu,26.)*.45;
  vec3 c=mix(dusk,dawn,uDawn);
  c+=mix(vec3(14.,6.,1.9),vec3(5.,3.9,2.6),uDawn)*smoothstep(.99962,.99986,dot(d,uSunDir));
  // one sheet of cloud, lit from under its edge
  if(d.y>.002){
    vec2 u=d.xz/(d.y+.085)*.034+vec2(uTime*.0011,uTime*.0006); vec2 l=normalize(uSunDir.xz)*.011;
    float a=0.,b=0.,amp=.54,f=1.; vec2 w=u+(texture(uNoise,u*.6+.2).xy-.5)*.05;
    for(int i=0;i<oct;i++){ a+=amp*texture(uNoise,w*f).x; b+=amp*texture(uNoise,(w+l/sqrt(f))*f).x; amp*=.5; f*=2.13; w+=.137; }
    float cover=mix(.375,.53,uDawn), den=smoothstep(cover,cover+.17,a), edge=clamp((a-b)*7.+.30,0.,1.), thick=smoothstep(cover+.05,cover+.36,a);
    vec3 dark=mix(mix(vec3(.052,.066,.078),vec3(.010,.015,.021),thick),vec3(.50,.45,.41),uDawn), lt=mix(vec3(1.9,.62,.17),vec3(.98,.74,.54),uDawn);
    float reach=mix(pow(side,3.)*exp(-d.y*3.4)*1.15,.55,uDawn);
    vec3 cl=dark+lt*edge*edge*reach*(1.-thick*.55);
    c=mix(c,cl,den*smoothstep(.002,.055,d.y)*mix(.97,.6,uDawn));
    if(uDawn<.5){ float veil=smoothstep(.52,.74,texture(uNoise,vec2(atan(d.z,d.x)*.42,.31)).x)*smoothstep(.20,.02,d.y)*(1.-pow(side,5.)); c=mix(c,vec3(.030,.040,.048),veil*.75); }
  }
  return c;
}`;

const COMMON = `
uniform mat4 uVP; uniform vec3 uEye; uniform float uTime;
uniform sampler2D uNoise,uEnv;
uniform vec3 uSurf;                          // light entering the water from above
uniform vec3 uLampPos,uLampDir,uLampCol; uniform vec2 uLampCone; uniform mat4 uLampVP; uniform sampler2DShadow uShadow;
uniform vec4 uGlowP[6]; uniform vec3 uGlowC[6];
uniform vec4 uPulse;                         // discharge ripple: origin, radius
const vec3 KD=vec3(.060,.0165,.0125);        // how fast daylight dies going down
uniform vec3 uFill; uniform float uClear;                        // the deep is clearer than the shallows
#define KV (vec3(.052,.026,.022)*uClear)     // light lost per metre going sideways
vec3 daylight(float y){return uSurf*exp(min(y,0.)*KD);}
vec2 eq(vec3 d){return vec2(atan(d.z,d.x)*.15915494+.5,acos(clamp(d.y,-1.,1.))*.31830989);}
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float hash3(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec4 tri(vec3 p,vec3 n,float s){vec3 w=pow(abs(n),vec3(4.));w/=w.x+w.y+w.z;return texture(uNoise,p.zy*s)*w.x+texture(uNoise,p.xz*s)*w.y+texture(uNoise,p.xy*s)*w.z;}
float caustic(vec3 p){
  vec2 q=p.xz*.045+p.y*.012; float a=texture(uNoise,q+uTime*.006).z,b=texture(uNoise,q*1.31-uTime*.0053+.4).z;
  return pow(1.-abs(a-b),14.)*2.6;
}
float lampShadow(vec3 P,vec3 N){
  vec4 q=uLampVP*vec4(P+N*.06,1.); if(q.w<=0.)return 0.; vec3 c=q.xyz/q.w*.5+.5; c.z-=.0006;
  float a=ign(FC)*6.283,s=0.,r=1.7/1024.;
  for(int i=0;i<4;i++){float g=a+float(i)*1.5708;s+=texture(uShadow,vec3(c.xy+vec2(cos(g),sin(g))*r*(.5+.35*float(i)),c.z));}
  return s*.25;
}
float cone(vec3 L){return smoothstep(uLampCone.x,uLampCone.y,dot(-L,uLampDir));}
/** Light arriving at a wet solid surface underwater, before the trip back to the eye. */
vec3 lit(vec3 P,vec3 N,vec3 V,vec3 alb,float gloss,float ao){
  vec3 day=daylight(P.y); float up=N.y*.5+.5;
  vec3 c=alb*day*(.16+.55*up*up+max(N.y,0.)*caustic(P)*exp(P.y*.02))*ao+alb*uFill*(.25+up*up)*ao;
  vec3 L=uLampPos-P; float d=length(L); L/=d;
  float k=cone(L), nl=dot(N,L);
  if(k>0.&&uLampCol.x>0.){
    float wrap=max((nl+.12)/1.12,0.), sh=lampShadow(P,N); vec3 att=uLampCol*k*sh*exp(-d*KV*.7)/(1.+d*d*.0020);
    vec3 H=normalize(L+V); float sp=pow(max(dot(N,H),0.),mix(8.,90.,gloss))*mix(.06,1.6,gloss)*step(0.,nl);
    c+=att*(alb*wrap*mix(.75,1.,ao)+sp);
    c+=att*alb*.05*ao;
  }
  for(int i=0;i<6;i++){ if(uGlowP[i].w<=0.)continue; vec3 g=uGlowP[i].xyz-P; float q=dot(g,g); g/=sqrt(q)+1e-3;
    c+=(alb*.9+.03)*uGlowC[i]*max(dot(N,g)*.7+.3,0.)*uGlowP[i].w/(1.+q*.22)*ao; }
  return c;
}
/** Ring of living light that runs out from every discharge. */
float ripple(vec3 P){float d=distance(P,uPulse.xyz)-uPulse.w;return d<0.?exp(d*.16)*exp(-uPulse.w*.018):exp(-d*d*2.);}
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
`;

const OCEAN_SAMPLE = `
uniform sampler2D uD0,uD1,uS0,uS1; const vec2 IL=vec2(1./${OCEAN.L[0]}.,1./${OCEAN.L[1]}.);
vec3 swell(vec2 x,float l0,float l1){return textureLod(uD0,x*IL.x,l0).xyz+textureLod(uD1,x*IL.y,l1).xyz;}
`;

const FULL_VS = `out vec2 vUV;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);vUV=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;

const SH = {
  // Tileable noise. x: fbm, y: finer fbm, z: soft cells, w: grain.
  noise: `
in vec2 vUV; out vec4 o;
vec2 h2(vec2 p,float n,float s){p=mod(p,n);p=vec2(dot(p,vec2(127.1,311.7))+s,dot(p,vec2(269.5,183.3))+s);return fract(sin(p)*43758.5453)*2.-1.;}
float gr(vec2 p,float n,float s){vec2 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
 return mix(mix(dot(h2(i,n,s),f),dot(h2(i+vec2(1,0),n,s),f-vec2(1,0)),u.x),mix(dot(h2(i+vec2(0,1),n,s),f-vec2(0,1)),dot(h2(i+vec2(1,1),n,s),f-vec2(1,1)),u.x),u.y);}
float fb(vec2 u,float n,int k,float s){float a=.5,r=0.;for(int i=0;i<k;i++){r+=a*gr(u*n,n,s);n*=2.;a*=.5;}return r;}
float ce(vec2 u,float n,float s){vec2 p=u*n,i=floor(p),f=p-i;float m=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=vec2(x,y),q=g+h2(i+g,n,s)*.5+.5-f;m=min(m,dot(q,q));}return sqrt(m);}
void main(){o=vec4(clamp(fb(vUV,6.,7,3.)*1.15+.5,0.,1.),clamp(fb(vUV,24.,5,9.)*1.15+.5,0.,1.),clamp(ce(vUV,12.,5.),0.,1.),fract(sin(dot(floor(vUV*512.),vec2(12.9898,78.233)))*43758.5453));}`,

  env: COMMON + SKY_GLSL + `
in vec2 vUV; out vec4 o;
void main(){float a=(vUV.x-.5)*6.2831853,t=vUV.y*3.14159265;vec3 d=vec3(cos(a)*sin(t),cos(t),sin(a)*sin(t));d.y=abs(d.y);o=vec4(min(sky(normalize(d),4),vec3(6.)),1.);}`,

  sky: COMMON + SKY_GLSL + `
in vec2 vUV; out vec4 o; uniform mat4 uIVP;
void main(){vec4 a=uIVP*vec4(vUV*2.-1.,1.,1.);vec3 d=normalize(a.xyz/a.w-uEye);d.y=max(d.y,.0005);o=vec4(sky(normalize(d),6),1.);}`,

  oceanVS: COMMON + OCEAN_SAMPLE + `
layout(location=0) in vec3 aP; uniform vec2 uCentre; out vec2 vX; out vec3 vP; out float vR;
void main(){ vec2 x=uCentre+aP.xy; float r=aP.z;
  float l0=max(log2(r*256.*IL.x),0.), l1=max(log2(r*256.*IL.y),0.);
  vec3 d=textureLod(uD0,x*IL.x,l0).xyz+textureLod(uD1,x*IL.y,l1).xyz*smoothstep(2.6,.4,r);
  vX=x; vP=vec3(x.x+d.x,d.y,x.y+d.z); vR=length(aP.xy); gl_Position=uVP*vec4(vP,1.); }`,

  oceanFS: COMMON + OCEAN_SAMPLE + `
in vec2 vX; in vec3 vP; in float vR; out vec4 o;
uniform sampler2D uCol,uDep,uTile; uniform mat4 uIVP; uniform vec2 uRes; uniform vec3 uSunDir; uniform float uDawn,uFlat,uCalm,uBolt;
uniform vec4 uChurn;   // where the page is going under: x, z, radius, strength
void main(){
  vec4 s0=texture(uS0,vX*IL.x),s1=texture(uS1,vX*IL.y); float far=smoothstep(900.,60.,vR);
  vec2 rip=((texture(uNoise,vP.xz*.11+uTime*.021).xy+texture(uNoise,vP.xz*.17-uTime*.017).yx-1.)*.42+(texture(uNoise,vP.xz*.43+uTime*vec2(.05,-.03)).yx-.5)*.30*smoothstep(50.,6.,vR))*smoothstep(170.,10.,vR)*uCalm;
  vec2 s=s0.xy/(1.+max(s0.zw,-.6))+s1.xy/(1.+max(s1.zw,-.6))*far+rip;
  vec3 N=normalize(vec3(-s.x,1.,-s.y)), V=uEye-vP; float d=length(V); V/=d;
  float sun=max(uSunDir.y,.02);
  vec3 amb=textureLod(uEnv,vec2(.25,.2),6.).rgb;
  if(gl_FrontFacing){
    float nv=max(dot(N,V),.02), F=.02+.98*pow(1.-nv,5.);
    F=mix(F,min(F,.55),smoothstep(100.,900.,d));
    vec3 R=reflect(-V,N); R.y=abs(R.y)+.01;
    float lod=clamp(log2(d*.02+1.)*.9+.6,0.,5.);
    vec3 ref=textureLod(uEnv,eq(normalize(R)),lod).rgb;
    vec3 H=normalize(V+uSunDir); float a=mix(.10,.22,smoothstep(20.,700.,d)),a2=a*a*a*a,nh=max(dot(N,H),0.),q=nh*nh*(a2-1.)+1.;
    vec3 spec=mix(vec3(5.,2.1,.75),vec3(3.,2.3,1.7),uDawn)*a2/(3.1416*q*q+1e-6)*.02;
    // body: light that went into the back of the wave and came out of the front
    float hgt=clamp(vP.y*.18+.25,0.,1.4), back=pow(max(dot(-V,normalize(uSunDir+vec3(0,-.25,0))),0.),3.);
    vec3 deep=mix(vec3(.012,.060,.068),vec3(.030,.115,.130),uDawn)*(.35+amb*3.);
    deep*=.62+1.1*hgt; deep+=mix(vec3(.05,.23,.19),vec3(.10,.24,.21),uDawn)*hgt*hgt*(.30+back*2.4*(1.-nv))*(.35+amb*2.4);
    // what lies under, bent and dimmed
    vec2 uv=gl_FragCoord.xy/uRes, bend=N.xz*.045*min(1.,14./d); float z=texture(uDep,uv+bend).x; vec2 u2=uv+bend;
    if(z<gl_FragCoord.z){u2=uv;z=texture(uDep,uv).x;}
    vec4 w=uIVP*vec4(vec3(u2,z)*2.-1.,1.); float th=distance(w.xyz/w.w,vP);
    vec3 below=texture(uCol,u2).rgb*exp(-th*vec3(.34,.13,.11)*1.25); if(z>=1.)below=vec3(0.);
    vec3 c=mix(deep*(1.-exp(-th*.22))+below,ref,F)+spec*F*8.;
    float f0=texture(uD0,vX*IL.x).w,f1=texture(uD1,vX*IL.y).w*far;
    float ch=uChurn.w*smoothstep(uChurn.z,uChurn.z*.2,length(vP.xz-uChurn.xy)+(texture(uNoise,vP.xz*.03+uTime*.01).x-.5)*uChurn.z*1.1);
    // lace: the gaps between cells fill in as the foam thickens
    vec2 fw=vP.xz+(texture(uNoise,vP.xz*.05+uTime*.012).xy-.5)*5.; float tex=texture(uNoise,fw*.041).z*.55+texture(uNoise,fw*.13).z*.34+texture(uNoise,fw*.4).x*.28;
    float foam=clamp(f0*.80+f1*.32+ch*1.25,0.,1.35); foam=smoothstep(.98-foam*.80,1.16-foam*.62,tex+.10)*smoothstep(800.,60.,d);
    vec3 fc=vec3(dot(amb,vec3(.33)))*vec3(.86,.98,1.)*mix(3.4,1.6,uDawn)+mix(vec3(.55,.24,.10),vec3(.2,.15,.1),uDawn)*max(dot(N,uSunDir),0.)*1.3; c=mix(c,fc*(.55+.6*tex),foam*.9);
    c+=vec3(.55,.68,1.)*uBolt*(.05+.6*F);
    vec3 hz=textureLod(uEnv,eq(normalize(vec3(-V.x,.035,-V.z))),2.).rgb;
    c=mix(c,hz,1.-exp(-max(d-60.,0.)*.00065));
    if(uFlat>0.){
      vec2 px=vP.xz/${S}; vec2 cell=floor(px/6.); vec3 t=lin(texture(uTile,px/24.).rgb);
      float th2=hash(cell)*.34+.66*smoothstep(.30,.70,texture(uNoise,cell*.0028+.13).x); c=mix(c,t,step(th2,uFlat*1.001));
    }
    o=vec4(c,1.);
  }else{
    vec3 Nd=-N, I=-V; vec3 T=refract(I,Nd,1.333); float c0=max(dot(I,N),0.);
    vec3 c; vec3 body=daylight(-6.)*vec3(.30,.42,.46);
    if(dot(T,T)<.01) c=body*(.6+.5*texture(uNoise,vP.xz*.05).x);
    else { float F=.02+.98*pow(1.-max(dot(T,N),0.),5.); T.y=max(T.y,.01);
      vec3 S1=textureLod(uEnv,eq(normalize(T)),.5).rgb+mix(vec3(9.,4.5,1.8),vec3(9.,7.4,5.6),uDawn)*pow(max(dot(normalize(T),uSunDir),0.),140.);
      c=mix(S1*vec3(.62,.9,.92)*1.5,body,F); c+=vec3(.6,.8,1.)*uBolt; }
    float ch=uChurn.w*smoothstep(uChurn.z*1.2,0.,length(vP.xz-uChurn.xy));
    c=mix(c,daylight(-3.)*.55,clamp(ch*smoothstep(.35,.7,texture(uNoise,vP.xz*.07+uTime*.02).x+ch*.3),0.,1.));
    o=vec4(c,1.);
  }
}`,

  // ---- the page, flat, floating, broken or settled ----
  wreckVS: COMMON + OCEAN_SAMPLE + `
layout(location=0) in vec4 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUV; layout(location=3) in vec3 aI;
uniform mat4 uSlab[${SLABS.length}]; uniform mat4 uCam; uniform float uRaft,uBend,uLift; uniform bool uDepthOnly;
uniform float uAbove; out vec3 vP,vN,vT,vB; out vec2 vUV; flat out vec2 vI; out float vDry;
void main(){
  int i=int(aI.x+.5); vec3 l=vec3(aP.x,aP.y+aP.w*uBend,aP.z); vec3 n=aN;
  mat3 R=mat3(uSlab[i]); vec3 P=(uSlab[i]*vec4(l,1.)).xyz; vec3 N=R*n,T=R*vec3(1,0,0),B=R*vec3(0,0,1);
  if(uRaft>0.){
    vec3 d=swell(l.xz,2.2,3.5); float e=1.6;
    float hx=swell(l.xz+vec2(e,0.),2.2,4.).y-swell(l.xz-vec2(e,0.),2.2,4.).y, hz=swell(l.xz+vec2(0.,e),2.2,4.).y-swell(l.xz-vec2(0.,e),2.2,4.).y;
    vec3 u=normalize(vec3(-hx,2.*e,-hz)); vec3 rp=vec3(l.x+d.x,d.y+uLift,l.z+d.z)+u*l.y;
    P=mix(P,rp,uRaft); vec3 tx=normalize(vec3(2.*e,hx,0.)),tz=normalize(vec3(0.,hz,2.*e));
    N=normalize(mix(N,tx*n.x+u*n.y+tz*n.z,uRaft)); T=normalize(mix(T,tx,uRaft)); B=normalize(mix(B,tz,uRaft));
  }
  vDry=0.; if(uAbove>0.){ vec3 w=swell(P.xz,1.,2.); vDry=max(P.y-w.y,uRaft*4.-1.5); }
  vP=P; vN=N; vT=T; vB=B; vUV=aUV; vI=aI.xy; gl_Position=uCam*vec4(P,1.);
}`,

  wreckFS: COMMON + `
in vec3 vP,vN,vT,vB; in vec2 vUV; flat in vec2 vI; in float vDry; out vec4 o;
uniform sampler2D uPage,uMap,uCharge; uniform vec2 uPageSize; uniform float uFlat,uWet,uAge,uAbove,uDawn; uniform vec3 uSunDir;
uniform float uBolt;
float H(vec2 u){vec3 m=texture(uMap,u).rgb;return m.r*1.1+m.b*.42;}
void main(){
  vec2 uv=vUV/uPageSize; vec3 V=normalize(uEye-vP), N=normalize(vN);
  bool front=vI.y<.5; vec3 pg=lin(texture(uPage,uv).rgb);
  if(uFlat>=1.){o=vec4(front?pg:vec3(.01),1.);return;}
  vec2 px=1./uPageSize; vec3 mp=front?texture(uMap,uv).rgb:vec3(0.);
  vec3 Q=vec3(vUV.x*${S},vP.y*0.,vUV.y*${S})+vI.x*7.3; if(!front)Q=vP*.9;
  vec4 n1=front?texture(uNoise,Q.xz*.11):tri(vP,N,.13), n2=front?texture(uNoise,Q.xz*.53+.3):tri(vP,N,.6);
  float grime=smoothstep(.62-.30*uAge,.86-.30*uAge,n1.x*.62+n2.x*.42), rustAmt=0.;
  vec3 rust=mix(vec3(.20,.062,.018),vec3(.42,.17,.052),n2.y)*mix(.45,1.15,n1.y); rust=mix(rust,vec3(.030,.017,.012),smoothstep(.55,.75,n2.z*.6+n1.y*.5));
  float ink=0.;
  if(front){
    float dl=clamp(length(fwidth(vUV)),.45,4.); vec2 e=px*dl;
    vec2 g=vec2(H(uv+vec2(e.x,0.))-H(uv-vec2(e.x,0.)),H(uv+vec2(0.,e.y))-H(uv-vec2(0.,e.y)))/dl;
    float k=mix(.0,1.35,max(uWet*.5,uAge));
    float e2=.012; float rh=(texture(uNoise,Q.xz*.53+.3+vec2(e2,0.)).x-n2.x), rv=(texture(uNoise,Q.xz*.53+.3+vec2(0.,e2)).x-n2.x);
    N=normalize(N-(vT*g.x+vB*g.y)*k-(vT*rh+vB*rv)*2.6*uAge*(.35+rustAmt));
    // paint goes first at the edges of boxes and wherever the water sat
    float chip=smoothstep(.02,.35,length(g))*.22;
    rustAmt=uAge*smoothstep(.47,.60,n1.x*.55+n2.x*.36+n1.z*.10+chip);
    ink=mp.b;
  } else rustAmt=uAge;
  vec3 paint=pg; if(uAge>0.){ paint=mix(pg,pg*vec3(.62,.60,.44)+vec3(.006,.012,.008),uAge*.85); paint*=mix(1.,.62+.5*n2.x,uAge); }
  vec3 alb=front?mix(paint,rust,rustAmt):mix(vec3(.018,.040,.048)*(.7+.6*n1.x),rust,rustAmt);
  // lettering is cast metal under the paint, so it outlives it
  alb=mix(alb,mix(vec3(.035,.022,.016),vec3(.55,.50,.40),step(.2,dot(pg,vec3(.333)))),ink*rustAmt*.85*float(front));
  float silt=uAge*smoothstep(.62,.95,N.y+(n1.x-.5)*.9)*.85; alb=mix(alb,vec3(.23,.215,.175)*(.7+.5*n2.y),silt);
  float gloss=mix(.55*uWet+.15,.30,uAge)*(1.-silt)*(front?1.:.6);
  vec3 c=vec3(0.); float abv=uAbove*smoothstep(-.9,.2,vDry);
  if(abv>0.){
    vec3 amb=textureLod(uEnv,vec2(.25,.2),6.).rgb, R=reflect(-V,N); R.y=abs(R.y);
    float F=(.03+.7*pow(1.-max(dot(N,V),0.),5.))*uWet; vec3 sc=mix(vec3(1.75,.74,.28),vec3(1.5,1.15,.8),uDawn);
    vec3 a=alb*(amb*1.9*(.55+.45*N.y)+sc*max(dot(N,uSunDir),0.)*1.4+vec3(.5,.65,1.)*uBolt*1.2);
    a=mix(a,textureLod(uEnv,eq(normalize(R)),2.).rgb,F); a+=sc*pow(max(dot(N,normalize(V+uSunDir)),0.),120.)*uWet*1.5;
    c=a;
  }
  if(abv<1.) c=mix(lit(vP,N,V,alb,gloss,1.),c,abv);
  // links hold a charge
  if(front){
    vec2 q=texture(uCharge,uv).rg; float m=smoothstep(.25,.75,mp.g);
    float h=textureLod(uMap,uv,3.2).g*.5+textureLod(uMap,uv,4.6).g*.9+textureLod(uMap,uv,6.).g*1.1;
    float faint=uAge*.05*(.7+.3*sin(uTime*.7+vI.x));
    vec3 blue=vec3(.035,.10,1.), amber=vec3(1.,.50,.12);
    vec3 hot=blue*3.4*q.r+vec3(.10,.22,.6)*q.r+amber*5.*q.g; c=mix(c,hot,m*max(q.r,q.g));
    c+=h*(blue*.34*q.r+amber*.8*q.g)+m*blue*faint*6.;
  }
  c=mix(c,pg,uFlat);
  o=vec4(c,1.);
}`,

  depthFS: `void main(){}`,

  floorVS: COMMON + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; uniform mat4 uCam; out vec3 vP,vN;
void main(){vP=aP;vN=aN;gl_Position=uCam*vec4(aP,1.);}`,
  floorFS: COMMON + `
in vec3 vP,vN; out vec4 o;
void main(){
  vec3 V=normalize(uEye-vP); float d=distance(uEye,vP); vec2 x=vP.xz; vec3 N=normalize(vN);
  float w=(texture(uNoise,x*.02).x-.5)*9.; float rp=sin((x.x*.8+x.y*2.4)+w)*.5+.5; float fade=exp(-d*.03);
  vec4 a=texture(uNoise,x*.07),b=texture(uNoise,x*.41+.2); const float e=.01;
  vec2 g=vec2(texture(uNoise,x*.41+.2+vec2(e,0)).x-b.x,texture(uNoise,x*.41+.2+vec2(0,e)).x-b.x)*3.2+vec2(.8,2.4)*cos((x.x*.8+x.y*2.4)+w)*.10*smoothstep(.35,.6,a.y);
  N=normalize(N-vec3(g.x,0.,g.y)*fade);
  vec3 alb=mix(vec3(.17,.155,.125),vec3(.30,.275,.225),a.x*.8+b.y*.35)*(.75+.35*rp);
  alb=mix(alb,vec3(.20,.085,.035),smoothstep(.55,.8,texture(uNoise,x*.031+.6).x)*exp(-dot(x,x)*.0006)*.8);  // rust bleeding into the mud
  float shell=step(.985,texture(uNoise,x*.9).w)*step(.6,b.z); alb+=shell*.25;
  vec3 c=lit(vP,N,V,alb,.12,.55+.45*a.y+.2*b.y);
  c+=vec3(.03,.16,.9)*ripple(vP)*smoothstep(.60,.78,b.x)*1.6;
  o=vec4(c,1.);
}`,

  // ---- everything that grew ----
  lifeVS: COMMON + `
layout(location=0) in vec3 aAx; layout(location=1) in vec3 aOff; layout(location=2) in vec3 aN; layout(location=3) in vec2 aB;
layout(location=4) in vec4 iP; layout(location=5) in vec4 iQ; layout(location=6) in vec4 iC;
uniform mat4 uCam; uniform float uGrow,uSway; out vec3 vP,vN; out vec4 vC; out vec2 vB;
vec3 rot(vec4 q,vec3 v){vec3 t=2.*cross(q.xyz,v);return v+q.w*t+cross(q.xyz,t);}
void main(){
  float g=clamp((uGrow-iC.y)/.32,0.,1.); g=1.-pow(1.-g,2.2);
  float th=clamp((g*1.35-aB.x)*3.,0.,1.);
  vec3 l=aAx*mix(.25,1.,g)*step(.001,g)+aOff*th; vec3 P=iP.xyz+rot(iQ,l*iP.w), N=rot(iQ,aN);
  float h=length(aAx)*iP.w, t=uTime*.9; vec3 sw=vec3(sin(t+iC.z*40.+P.y*.6+P.x*.25),0.,cos(t*.83+iC.z*70.+P.z*.3))*.05+vec3(sin(uTime*.23+P.x*.04),0.,sin(uTime*.19+P.z*.05))*.06;
  P+=sw*uSway*h*min(h,2.); vP=P;vN=N;vC=iC;vB=aB; gl_Position=uCam*vec4(P,1.);
}`,
  lifeFS: COMMON + `
in vec3 vP,vN; in vec4 vC; in vec2 vB; out vec4 o; uniform vec3 uPalA[8],uPalB[8]; uniform float uWake;
void main(){
  vec3 V=normalize(uEye-vP),N=normalize(vN); if(dot(N,V)<0.)N=-N; int k=int(vC.x+.5);
  float n=tri(vP,N,.9).x; vec3 a=mix(uPalA[k],uPalB[k],clamp(vB.x*.8+(n-.5)*.9+(vC.z-.5)*.35,0.,1.));
  vec3 c=lit(vP,N,V,a,.35,.45+.55*vB.x);
  float rim=pow(1.-max(dot(N,V),0.),3.);
  vec3 L=normalize(uLampPos-vP); c+=a*uLampCol*cone(L)*rim*.16/(1.+dot(uLampPos-vP,uLampPos-vP)*.0020);
  // tips answer a discharge, and everything answers at the end
  vec3 glow=mix(vec3(.05,.22,1.),vec3(.42,.10,.95),fract(vC.z*7.3)); float r=ripple(vP);
  float b=vB.y*(r*2.2+uWake*(.55+.45*sin(uTime*1.3+vC.z*50.-length(vP.xz)*.25))+.012);
  c+=glow*b*2.6;
  o=vec4(c,1.);
}`,

  metalVS: COMMON + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUV; uniform mat4 uCam; uniform vec3 uShift; out vec3 vP,vN; out vec2 vUV;
void main(){vP=aP+uShift;vN=aN;vUV=aUV;gl_Position=uCam*vec4(vP,1.);}`,
  metalFS: COMMON + `
in vec3 vP,vN; in vec2 vUV; out vec4 o; uniform float uKind,uSignal,uLen,uCut; uniform sampler2D uRingTex;
void main(){
  vec3 V=normalize(uEye-vP),N=normalize(vN); vec4 a=tri(vP,N,.16),b=tri(vP,N,.7);
  vec3 rust=mix(vec3(.17,.055,.018),vec3(.42,.18,.06),b.y)*mix(.5,1.2,a.x); rust=mix(rust,vec3(.03,.018,.013),smoothstep(.5,.75,b.z*.6+a.y*.5));
  vec3 e=vec3(0.); vec3 alb=rust; float gl=.25;
  if(uKind<.5){ // the cable: wrapped yarn over steel, light inside
    float tw=sin(vUV.x*9.+vUV.y*6.2832*2.); alb=mix(vec3(.022,.020,.018),vec3(.09,.07,.045),b.x)*(.7+.4*tw); N=normalize(N+cross(N,vec3(.3,1.,.2))*cos(vUV.x*9.+vUV.y*12.566)*.22);
    float q=vUV.x/uLen, w=0.; for(int i=0;i<4;i++){float c=fract(uTime*.11+float(i)*.25); float d=(q-(1.-c))*uLen; w+=exp(-abs(d)*.35)*step(0.,d+2.)+exp(-d*d*2.);}
    e=vec3(.05,.20,1.)*w*uSignal*1.8+vec3(.3,.5,1.)*w*w*uSignal*.3;
    float tip=abs(q-uCut)*uLen, core=smoothstep(.9,.5,tip); alb=mix(alb,vec3(.75,.30,.10),core); gl=mix(gl,.85,core);   // bare copper at the cut
    e+=vec3(.45,.65,1.)*exp(-tip*1.6)*uSignal*(2.5+4.*step(.55,fract(sin(floor(uTime*17.))*43758.5)));
    alb=mix(alb,vec3(.22,.205,.165),smoothstep(.55,.85,N.y+(a.x-.5))*.8);
  }else{ // the ring: riveted plate with its name on
    float seg=fract(vUV.x*.5); alb*=.8+.35*smoothstep(.0,.06,seg)*smoothstep(1.,.94,seg);
    vec4 t=texture(uRingTex,vec2(vUV.x/uLen*2.,vUV.y*4.-.62)); float in1=step(.155,vUV.y)*step(vUV.y,.405); float m=t.r*in1;
    alb=mix(alb,vec3(.62,.58,.47)*(.6+.6*b.x),m*smoothstep(.72,.45,b.x*.6+a.x*.5)); gl=.3;
    float seq=fract(vUV.x/uLen-uTime*.07); e=vec3(.05,.17,1.)*m*uSignal*(.35+2.2*pow(seq,6.));
    alb=mix(alb,vec3(.23,.215,.175),smoothstep(.7,.95,N.y+(a.x-.5)*.8)*.7);
  }
  o=vec4(lit(vP,N,V,alb,gl,.6+.4*a.y)+e,1.);
}`,

  // ---- glyph creatures, whale, jellies ----
  fishVS: COMMON + `
layout(location=0) in vec2 aP; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; // offset+phase, school+size+glyph+speed
uniform mat4 uCam; uniform vec4 uSchool[4]; out vec2 vUV; out vec3 vP,vN; flat out float vG; out float vF;
vec3 path(float t,float k){return vec3(sin(t*.31+k*2.1)*1.0+sin(t*.17+k)*.6,sin(t*.23+k*1.7)*.28,cos(t*.27+k*.9)*1.+cos(t*.13+k*3.)*.5);}
void main(){
  int k=int(iB.x+.5); vec4 sc=uSchool[k]; float t=uTime*iB.w-iA.w*.9;
  float pack=.55+.45*sin(uTime*.21+iB.x*2.);
  vec3 c=path(t,iB.x), c2=path(t+.12,iB.x); vec3 f=normalize(c2-c+1e-4);
  vec3 off=iA.xyz*(1.4+pack*2.2)*sc.w*.10; off+=vec3(sin(uTime*.9+iA.w*17.),sin(uTime*.7+iA.w*29.),cos(uTime*.8+iA.w*11.))*.35;
  vec3 r=normalize(cross(vec3(0,1,0),f)),u=cross(f,r);
  float sw=sin(uTime*7.*iB.w+iA.w*40.-aP.x*4.2)*(.18+.5*max(-aP.x,0.))*.34;
  vec3 P=sc.xyz+c*sc.w+off+(f*aP.x+u*aP.y*1.+r*sw)*iB.y; float s2=cos(uTime*7.*iB.w+iA.w*40.-aP.x*4.2)*.5;
  vN=normalize(r+f*s2); vP=P; vUV=vec2(aP.x*.5+.5,aP.y+.5); vG=iB.z; vF=iA.w; gl_Position=uCam*vec4(P,1.); if(distance(P,uEye)<3.2)gl_Position=vec4(2.,2.,2.,1.); }`,
  fishFS: COMMON + `
in vec2 vUV; in vec3 vP,vN; flat in float vG; in float vF; out vec4 o; uniform sampler2D uGlyphs; uniform float uVis; uniform bool uDepthOnly;
void main(){ float a=texture(uGlyphs,vec2(vUV.x,(vG+1.-vUV.y)/4.)).r; if(a<.45)discard; if(uDepthOnly){o=vec4(0.);return;}
  vec3 V=normalize(uEye-vP),N=normalize(vN); if(dot(N,V)<0.)N=-N; vec3 day=daylight(vP.y);
  vec3 c=lit(vP,N,V,vec3(.42,.47,.50)*.7,.35,1.)+day*pow(max(dot(N,normalize(vec3(.2,.9,.1)+V)),0.),6.)*1.8;
  c+=vec3(.05,.2,1.)*ripple(vP)*1.4; o=vec4(c*uVis,1.); }`,

  whaleVS: COMMON + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aUV; uniform mat4 uCam,uModel; out vec3 vP,vN,vL; out vec2 vUV;
void main(){ float u=max(0.,.15-aP.x)*.9; float t=uTime*.55; vec3 p=aP; p.y+=sin(t-u*2.6)*u*u*.20; float dy=cos(t-u*2.6)*u*.25; vec3 n=normalize(aN+vec3(-aN.y*dy,0.,0.));
  vec4 w=uModel*vec4(p,1.); vL=aP; vP=w.xyz; vN=mat3(uModel)*n; vUV=aUV; gl_Position=uCam*w; }`,
  whaleFS: COMMON + `
in vec3 vP,vN,vL; in vec2 vUV; out vec4 o; uniform float uVis; uniform sampler2D uGlyphs;
void main(){ vec3 V=normalize(uEye-vP),N=normalize(vN),G0=N; float x=vL.x,y=vL.y;
  vec4 a=tri(vL,G0,2.1),b=tri(vL*vec3(1.,5.,5.),G0,2.6),f=tri(vL,G0,11.);
  // prune skin behind the head, smooth brow in front
  float body=smoothstep(.22,.10,x); vec4 w=tri(vL*vec3(.8,4.5,4.5),G0,4.2); vec3 g=(w.xyz-.5)*vec3(.4,1.6,1.6)*body+(f.xyz-.5)*.35; N=normalize(N+g*.75);
  vec3 alb=mix(vec3(.034,.040,.046),vec3(.105,.115,.120),smoothstep(.38,.68,a.x)); alb*=.65+.7*b.x;
  alb=mix(alb,vec3(.34,.34,.32),smoothstep(.66,.80,a.y+smoothstep(.02,-.07,y)*smoothstep(.1,.4,x)*.20)*.45);     // pale patches round the jaw
  // old arguments with squid
  float s1=abs(fract(x*5.3+y*3.1+a.x*.9)-.5),s2=abs(fract(x*3.7-y*6.3+a.y*1.1)-.5); alb+=(smoothstep(.010,.0,s1)*step(.56,a.z)+smoothstep(.008,.0,s2)*step(.50,b.z))*.22*smoothstep(-.1,.2,x);
  vec2 cr=fract(vL.xy*vec2(22.,22.)+a.xy*3.)-.5; alb+=smoothstep(.05,.02,abs(length(cr)-.22))*step(.66,a.y)*.10*smoothstep(.15,.3,x);
  // the line of the mouth, and the eye
  float my=-.066-.010*sin((x-.2)*9.)-(x-.2)*.03, mouth=smoothstep(.0035,.0,abs(y-my))*smoothstep(.17,.20,x)*smoothstep(.44,.42,x); alb*=1.-.85*mouth; N=normalize(N+vec3(0.,(y-my)*180.,0.)*smoothstep(.008,.0,abs(y-my))*step(.18,x)*step(x,.43));
  vec2 e=vec2(x-.165,(y+.052)*1.25); float eye=length(e); N=normalize(N+vec3(e*26.,0.)*smoothstep(.026,.011,eye)); alb*=mix(1.,.45,smoothstep(.024,.012,eye));
  vec3 c=lit(vP,N,V,alb*.9,.10,1.);
  float r=smoothstep(.0095,.0080,eye); vec3 L=normalize(uLampPos-vP); c=mix(c,vec3(.010,.006,.004)+vec3(.10,.05,.02)*smoothstep(.0035,.0075,eye)*uLampCol*cone(L)*.4,r);
  c+=r*smoothstep(.0022,.0008,length(e-vec2(.0022,.0030)))*uLampCol*cone(L)*1.6;
  c+=vec3(.02,.09,.5)*ripple(vP)*pow(1.-max(dot(G0,V),0.),2.)*1.2;
  o=vec4(c,1.); }`,

  jellyVS: COMMON + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; out vec3 vP; out vec4 vD; out float vH;
void main(){ float t=uTime*(.8+iB.y*.4)+iB.x*20.; float pulse=pow(sin(t)*.5+.5,1.6); vec3 p=aP.xyz; float bell=1.-aP.w;
  if(aP.w<.5){ float r=length(p.xz); p.xz*=mix(1.,.72+.28*(1.-p.y),pulse)*1.; p.y=p.y*mix(.9,1.25,pulse)-r*pulse*.1; }
  else { float h=-p.y; p.xz*=mix(1.,.75,pulse); p.x+=sin(uTime*.9+h*1.1+p.z*4.+iB.x*9.)*.12*h; p.z+=cos(uTime*.75+h*.9+p.x*4.+iB.x*5.)*.12*h; }
  vec3 P=iA.xyz+p*iA.w; P.y+=sin(t+.8)*.35*iA.w+mod(uTime*.25+iB.z*30.,30.)-15.; P.x+=sin(uTime*.1+iB.x*30.)*3.;
  vP=P; vD=vec4(iB.x,pulse,aP.w,length(aP.xz)); vH=aP.y; gl_Position=uVP*vec4(P,1.); }`,
  jellyFS: COMMON + `
in vec3 vP; in vec4 vD; in float vH; out vec4 o; uniform float uVis;
void main(){ vec3 N=normalize(cross(dFdx(vP),dFdy(vP))),V=uEye-vP; float d=length(V); V/=d; if(d<5.)discard; float rim=pow(1.-abs(dot(N,V)),2.);
  vec3 c1=mix(vec3(.05,.20,1.),vec3(.45,.10,.95),vD.x); vec3 day=daylight(vP.y)*.5;
  float ph=fract(uTime*.35+vD.x*3.); float run=exp(-pow((vD.w-ph)*9.,2.));
  float a=vD.z<.5?(.05+rim*.55+run*.35+smoothstep(.93,1.,vD.w)*.5):(.16+.5*exp(-pow(fract(-vH*.35+uTime*.4+vD.x)-.5,2.)*60.))*exp(vH*.42);
  vec3 c=(c1*(.55+ripple(vP)*3.)+day+uLampCol*.02*cone(normalize(uLampPos-vP)))*a; o=vec4(c*uVis*exp(-d*KV*1.),0.); }`,

  // ---- letters: falling as snow, or lifting off to become birds ----
  letterVS: COMMON + `
layout(location=0) in vec2 aQ; layout(location=1) in vec4 iR; layout(location=2) in vec4 iS; layout(location=3) in vec4 iT; layout(location=4) in vec4 iU; layout(location=5) in vec4 iV; layout(location=6) in vec4 iW;
// iR glyph box on the page. iS start position + delay. iT start rotation. iU bird position + wing arm. iV reading direction + bird. iW up direction + tint.
uniform mat4 uBird[2]; uniform vec4 uFlap[2]; uniform vec2 uPageSize; uniform float uRise,uInk,uGlyph; out vec2 vUV; out vec3 vP; out vec4 vC; out float vT;
vec3 rot(vec4 q,vec3 v){vec3 t=2.*cross(q.xyz,v);return v+q.w*t+cross(q.xyz,t);}
vec3 rz(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(v.x*c-v.y*s,v.x*s+v.y*c,v.z);}
vec3 rx(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(v.x,v.y*c-v.z*s,v.y*s+v.z*c);}
void main(){
  int b=int(iV.w+.5); vec3 p=iU.xyz,R=iV.xyz,U=iW.xyz; float arm=iU.w; // signed distance along the wing, 0 on the body
  if(arm!=0.){ float sd=sign(arm); vec4 f=uFlap[b]; float a1=f.x*sd,a2=f.y*sd,tw=f.z; vec3 sh=vec3(sd*.42,.18,.9), el=vec3(sd*2.6,.18,1.35);
    if(abs(arm)>1.){ p-=el; p=rx(p,tw); p=rz(p,a2); R=rz(rx(R,tw),a2); U=rz(rx(U,tw),a2); p+=el; }
    p-=sh; p=rz(p,a1)+sh; R=rz(R,a1); U=rz(U,a1); }
  mat4 B=uBird[b]; vec3 T=(B*vec4(p,1.)).xyz; float bs=length(B[0].xyz);
  float t=clamp((uRise*1.55-iS.w)/.55,0.,1.), e=t*t*(3.-2.*t);
  float an=iS.w*40.+t*7.; vec3 swirl=vec3(cos(an),0.,sin(an))*(6.+9.*fract(iS.w*13.7))*sin(3.14159*t)+vec3(0,1,0)*sin(3.14159*min(t*1.4,1.))*4.;
  vec3 C=mix(iS.xyz,T,e)+swirl*(1.-e*.6); C.y+=.05;
  vec3 sR=rot(iT,vec3(1,0,0)),sU=rot(iT,vec3(0,0,-1)); vec3 bR=normalize(mat3(B)*R),bU=normalize(mat3(B)*U);
  float sp=(1.-smoothstep(.75,1.,t))*smoothstep(0.,.2,t)*3.; vec3 wR=vec3(cos(an*1.3),.3*sin(an),sin(an*1.3)),wU=vec3(.3*sin(an*.7),1.,.3*cos(an));
  R=normalize(mix(mix(sR,bR,e),wR,min(sp,.8))); U=normalize(mix(mix(sU,bU,e),wU,min(sp,.8)));
  vec2 half_=vec2(iR.z/iR.w,1.)*mix(iR.w*${S}*.5,uGlyph*bs*(.8+.2*iW.w),e);
  vP=C+R*aQ.x*half_.x+U*aQ.y*half_.y; vUV=(iR.xy+iR.zw*(aQ*vec2(.5,-.5)+.5))/uPageSize; vC=vec4(float(b),iW.w,t,fract(iS.w*91.7)); vT=t;
  gl_Position=t<=0.?vec4(2.,2.,2.,1.):uVP*vec4(vP,1.); }`,
  letterFS: COMMON + `
in vec2 vUV; in vec3 vP; in vec4 vC; in float vT; out vec4 o; uniform sampler2D uMap; uniform float uInk;
void main(){ float m=texture(uMap,vUV).b; float w=max(fwidth(m),.08),edge=mix(.42,.24,uInk); m=smoothstep(edge-w,edge+w,m); if(m<.02)discard;
  float d=distance(uEye,vP); vec3 hue=vC.x<.5?vec3(.03,.10,1.):vec3(.34,.05,.86); hue=mix(hue,vec3(.75,.82,1.),smoothstep(.55,1.,vC.y)*.8);
  vec3 g=hue*(1.5+1.0*sin(uTime*2.+vC.w*40.)*.35)*smoothstep(0.,.12,vT)*2.0*exp(-d*KV*.55);
  vec3 ink=vC.x<.5?vec3(0.,0.,.85):vec3(.091,.010,.258); ink=mix(ink,vec3(.9,.86,.78),smoothstep(.75,1.,vC.y)*.85);
  o=mix(vec4(g*m,m*.35),vec4(ink*m,m),uInk); }`,

  snowVS: COMMON + `
layout(location=0) in vec2 aQ; layout(location=1) in vec4 iA; layout(location=2) in vec4 iR; uniform vec2 uPageSize; uniform vec3 uFall; uniform float uBox,uLetters; out vec2 vUV,vQ; out vec3 vP; out float vL,vA;
void main(){ vec3 b=vec3(uBox,uBox*.8,uBox); vec3 p=iA.xyz*b+uFall*(.6+.8*iA.w); p+=vec3(sin(uTime*.3+iA.w*50.),0.,cos(uTime*.26+iA.w*70.))*.5;
  p=mod(p-uEye+b*.5,b)-b*.5; float d=length(p); vec3 P=uEye+p; vL=step(iR.w*.0+fract(iA.w*7.7),uLetters);
  vec3 f=normalize(-p); vec3 r=normalize(cross(vec3(0,1,0),f)),u=cross(f,r); float a=uTime*(.3+iA.w*.8)*(iA.w>.5?1.:-1.)+iA.w*60.;
  if(vL>.5){ vec3 r2=r*cos(a*.4)+u*sin(a*.4); vec3 u2=cross(f,r2); r=r2*(.35+.65*abs(cos(a*.7)))+f*sin(a*.7)*.5; u=u2; }
  vec2 h=vL>.5?vec2(iR.z/iR.w,1.)*.10*(.7+iA.w*.9):vec2(mix(.012,.036,fract(iA.w*31.)))*(1.+d*.02);
  vP=P+(r*aQ.x*h.x+u*aQ.y*h.y); vQ=aQ; vUV=(iR.xy+iR.zw*(aQ*vec2(.5,-.5)+.5))/uPageSize; vA=smoothstep(uBox*.5,uBox*.3,d)*smoothstep(.4,1.6,d); gl_Position=uVP*vec4(vP,1.); }`,
  snowFS: COMMON + `
in vec2 vUV,vQ; in vec3 vP; in float vL,vA; out vec4 o; uniform sampler2D uMap; uniform float uVis;
void main(){ float m; if(vL>.5){m=texture(uMap,vUV).b;m=smoothstep(.3,.6,m);}else{float r=dot(vQ,vQ);m=exp(-r*4.)*step(r,1.);} if(m*vA<.01)discard;
  vec3 L=uLampPos-vP; float dl=length(L); L/=dl; float d=distance(uEye,vP);
  float sh=1.; vec4 q=uLampVP*vec4(vP,1.); vec3 c0=q.xyz/q.w*.5+.5; sh=uLampCol.x>0.?texture(uShadow,vec3(c0.xy,c0.z-.001)):0.;
  vec3 c=daylight(vP.y)*.42+uLampCol*cone(L)*sh*.62*exp(-dl*KV*.8)/(1.+dl*dl*.02);
  c+=vec3(.05,.2,1.)*ripple(vP)*.8;
  o=vec4(c*m*vA*uVis*exp(-d*KV),0.); }`,

  // ---- spray and bubbles ----
  bubVS: COMMON + `
layout(location=0) in vec2 aQ; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; uniform vec4 uSrc[${SLABS.length}]; uniform float uMode; out float vPuff; out vec2 vQ; out vec3 vP; out float vA;
void main(){ int k=int(iB.x+.5); vec4 s=uSrc[k]; float life=fract(uTime*(.10+.10*iA.w)+iB.y); vec3 P,vVel=vec3(0.); float sz; vPuff=step(.93,iB.w);
  if(uMode<.5){ P=s.xyz+iA.xyz*vec3(7.,2.5,7.)*(.6+life*1.2); P.y+=life*life*10.+life*24.; float w=life*18.+iB.y*60.; P.xz+=vec2(sin(w),cos(w*.8))*(.15+life*.8); sz=mix(.022,.15,pow(iB.z,7.))*(1.+life); vA=smoothstep(-.4,-3.,P.y)*smoothstep(2.,4.5,distance(P,uEye))*s.w*smoothstep(0.,.06,life)*smoothstep(1.,.75,life); }
  else { life=fract(uTime*(.42+.25*iA.w)+iB.y); float cyc=floor(uTime*(.42+.25*iA.w)+iB.y); vec2 j=vec2(hash(vec2(cyc,iB.y*91.)),hash(vec2(cyc+7.,iB.z*57.)))*2.-1.;
    vec3 v=vec3(iA.x*5.+j.x*3.,7.+9.*iB.z*iB.z,iA.z*5.+j.y*3.); P=s.xyz+vec3(iA.x*8.+j.x*4.,0.,iA.z*8.+j.y*4.); P+=v*life*1.6+vec3(2.*life,-9.8*life*life*1.28,5.*life); sz=mix(.025,.13,iB.w*iB.w)*(1.+life*1.2)+step(.93,iB.w)*(.5+life*2.6); vVel=vec3(v.x*1.6+2.,v.y*1.6-25.*life,v.z*1.6+5.); vA=s.w*smoothstep(0.,.1,life)*smoothstep(1.,.4,life); }
  vec3 f=normalize(uEye-P),r=normalize(cross(vec3(0,1,0),f)),u=cross(f,r); float st=1.; if(uMode>.5&&vPuff<.5){ u=normalize(vVel-f*dot(vVel,f)+1e-3); r=cross(u,f); st=1.+length(vVel)*.10; } vP=P+(r*aQ.x+u*aQ.y*st)*sz; vQ=aQ; gl_Position=uVP*vec4(vP,1.); if(vA<.01)gl_Position=vec4(2.,2.,2.,1.); }`,
  bubFS: COMMON + `
in vec2 vQ; in vec3 vP; in float vA,vPuff; out vec4 o; uniform float uMode;
void main(){ float r=dot(vQ,vQ); if(r>1.)discard; float d=distance(uEye,vP);
  if(uMode<.5){ float ring=smoothstep(.45,.95,r)*smoothstep(1.,.93,r), hi=exp(-dot(vQ-vec2(-.35,.4),vQ-vec2(-.35,.4))*22.); vec3 day=daylight(vP.y);
    vec3 c=day*(ring*.75+hi*2.2+.05)+uLampCol*.03*(ring+hi*2.)*cone(normalize(uLampPos-vP)); o=vec4(c*vA*exp(-d*KV),0.); }
  else { vec3 amb=textureLod(uEnv,vec2(.25,.2),6.).rgb; float n=texture(uNoise,vQ*.13+vP.xz*.02).x; float a=smoothstep(1.,.1,r+(n-.5)*1.4)*vA*mix(.75,.10,vPuff); vec3 g=vec3(dot(amb,vec3(.33)))*vec3(.9,.98,1.)*3.6+vec3(.10,.05,.025); o=vec4(g*a,a); } }`,

  // ---- light in the water, one third resolution ----
  volume: COMMON + `
in vec2 vUV; out vec4 o; uniform sampler2D uDep; uniform mat4 uIVP; uniform vec3 uSunW; uniform float uRays,uVolK;
void main(){ float z=texture(uDep,vUV).x; vec4 w=uIVP*vec4(vec3(vUV,z)*2.-1.,1.); vec3 X=w.xyz/w.w-uEye; float D=length(X); vec3 d=X/D;
  if(uEye.y>4.){o=vec4(0.);return;} float mx=min(D,uRays>0.?130.:58.); if(d.y>0.)mx=min(mx,max(-uEye.y+1.5,0.)/d.y); const int N=18; float j=ign(gl_FragCoord.xy); vec3 a=vec3(0.);
  float ds=mx/float(N); vec3 sd=uSunW;
  for(int i=0;i<N;i++){ float t=(float(i)+j)*ds; vec3 P=uEye+d*t; vec3 T=exp(-t*KV);
    if(uRays>0.&&P.y<0.){ vec2 q=(P.xz-sd.xz/sd.y*P.y)*.028; float r=texture(uNoise,q+uTime*.0042).x*texture(uNoise,q*1.9-uTime*.0057+.37).x; r=smoothstep(.22,.46,r); a+=T*daylight(P.y)*r*uRays*.030*ds*exp(P.y*.004); }
    if(uLampCol.x>0.){ vec3 L=uLampPos-P; float l=length(L); L/=l; float k=cone(L); if(k>0.){ vec4 s=uLampVP*vec4(P,1.); vec3 c=s.xyz/s.w*.5+.5; float sh=texture(uShadow,vec3(c.xy,c.z-.0008));
      float mu=dot(d,L); float ph=.35+.65*pow(max(mu*.5+.5,0.),3.); float dust=.55+.9*texture(uNoise,P.xz*.05+P.y*.037+uTime*.004).x; a+=T*uLampCol*k*sh*ph*dust*exp(-l*KV*.8)/(1.+l*l*.010)*uVolK*ds; } }
    for(int g=0;g<6;g++){ if(uGlowP[g].w<=0.)continue; vec3 q=uGlowP[g].xyz-P; a+=T*uGlowC[g]*uGlowP[g].w*.0036*ds/(1.+dot(q,q)*.5); }
  } o=vec4(a,1.); }`,

  // Fog, waterline and light shafts. Decides per pixel whether the lens is under.
  compose: COMMON + OCEAN_SAMPLE + `
in vec2 vUV; out vec4 o; uniform sampler2D uCol,uDep,uVol; uniform mat4 uIVP; uniform vec2 uRes,uVolRes; uniform float uAbyss,uNearSurf,uFlat; uniform vec3 uCamF;
vec3 vol(vec2 uv,float z0){ vec2 px=1./uVolRes; vec3 s=vec3(0.); float w=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 q=uv+vec2(x,y)*px*1.2; float k=exp(-float(x*x+y*y)*.45); s+=texture(uVol,q).rgb*k; w+=k; } return s/w; }
void main(){ vec3 c=texture(uCol,vUV).rgb; if(uFlat>=1.){o=vec4(c,1.);return;}
  float z=texture(uDep,vUV).x; vec4 a=uIVP*vec4(vec3(vUV,z)*2.-1.,1.); vec3 X=a.xyz/a.w-uEye; float D=length(X); vec3 d=X/D;
  float under=uEye.y<0.?1.:0., line=0.;
  if(uNearSurf>0.){ vec4 n=uIVP*vec4(vUV*2.-1.,-1.,1.); vec3 P=n.xyz/n.w; vec2 x=P.xz; for(int i=0;i<3;i++)x=P.xz-swell(x,0.,0.).xz; float h=swell(x,0.,0.).y-P.y; under=smoothstep(-.0015,.0015,h); line=exp(-abs(h)*170.); }
  if(under>0.){
    vec3 T=exp(-D*KV); float up=d.y*.5+.5; vec3 in1=daylight(min(uEye.y,0.)+d.y*min(D,40.)*.5)*mix(vec3(.05,.10,.11),vec3(.20,.42,.46),up*up)+uFill*vec3(.50,.85,1.05)*(.22+up*up*.9);
    vec3 u=c*T+in1*(1.-T)+vol(vUV,z); c=mix(c,u,under); }
  c=mix(c,c*.35+daylight(-1.)*.05,line*.8);
  o=vec4(c,1.); }`,

  down: `in vec2 vUV; out vec4 o; uniform sampler2D uCol; uniform vec2 uPx; uniform float uFirst;
void main(){ vec3 a=texture(uCol,vUV+uPx*vec2(-1,-1)).rgb,b=texture(uCol,vUV+uPx*vec2(1,-1)).rgb,c=texture(uCol,vUV+uPx*vec2(-1,1)).rgb,d=texture(uCol,vUV+uPx*vec2(1,1)).rgb,e=texture(uCol,vUV).rgb;
  if(uFirst>0.){ vec4 w=1./(1.+vec4(max(a.r,max(a.g,a.b)),max(b.r,max(b.g,b.b)),max(c.r,max(c.g,c.b)),max(d.r,max(d.g,d.b)))); vec3 s=(a*w.x+b*w.y+c*w.z+d*w.w)/dot(w,vec4(1.)); s=min(s,vec3(24.)); float l=max(s.r,max(s.g,s.b)); o=vec4(s*smoothstep(.35,1.6,l),1.); }
  else o=vec4((a+b+c+d)*.2+e*.2,1.); }`,
  up: `in vec2 vUV; out vec4 o; uniform sampler2D uCol; uniform vec2 uPx;
void main(){ vec3 s=texture(uCol,vUV).rgb*4.; s+=(texture(uCol,vUV+uPx*vec2(-1,0)).rgb+texture(uCol,vUV+uPx*vec2(1,0)).rgb+texture(uCol,vUV+uPx*vec2(0,1)).rgb+texture(uCol,vUV+uPx*vec2(0,-1)).rgb)*2.; s+=texture(uCol,vUV+uPx*vec2(-1,-1)).rgb+texture(uCol,vUV+uPx*vec2(1,-1)).rgb+texture(uCol,vUV+uPx*vec2(-1,1)).rgb+texture(uCol,vUV+uPx*vec2(1,1)).rgb; o=vec4(s/16.,1.); }`,

  grade: `in vec2 vUV; out vec4 o; uniform sampler2D uCol,uBloom; uniform float uFlat,uExposure,uBloomK,uVig,uDark; uniform vec2 uRes; 
vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
vec3 enc(vec3 c){return mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));}
void main(){ vec3 c=texture(uCol,vUV).rgb; vec3 f=enc(clamp(c,0.,1.)); if(uFlat>=1.){o=vec4(f,1.);return;}
  vec2 q=vUV-.5; float r=dot(q,q); vec2 ca=q*r*.006; c=vec3(texture(uCol,vUV-ca).r,c.g,texture(uCol,vUV+ca).b);
  c+=texture(uBloom,vUV).rgb*uBloomK; c*=uExposure*(1.-uVig*r*1.25); vec3 g=enc(aces(c)); g=mix(g,f,uFlat); o=vec4(g*(1.-uDark),1.); }`,

  // FXAA (the short console version) plus film grain.
  final: `in vec2 vUV; out vec4 o; uniform sampler2D uCol; uniform vec2 uPx; uniform float uGrain,uTime,uFlat;
float L(vec3 c){return dot(c,vec3(.299,.587,.114));}
void main(){ vec3 m=texture(uCol,vUV).rgb; if(uFlat>=1.){o=vec4(m,1.);return;}
  float nw=L(texture(uCol,vUV+vec2(-1,-1)*uPx).rgb),ne=L(texture(uCol,vUV+vec2(1,-1)*uPx).rgb),sw=L(texture(uCol,vUV+vec2(-1,1)*uPx).rgb),se=L(texture(uCol,vUV+vec2(1,1)*uPx).rgb),l=L(m);
  float mn=min(l,min(min(nw,ne),min(sw,se))),mx=max(l,max(max(nw,ne),max(sw,se))); vec3 c=m;
  if(mx-mn>max(.031,mx*.10)){ vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); float rd=max((nw+ne+sw+se)*.03125,.0078),k=1./(min(abs(d.x),abs(d.y))+rd); d=clamp(d*k,-8.,8.)*uPx;
    vec3 a=.5*(texture(uCol,vUV+d*(1./3.-.5)).rgb+texture(uCol,vUV+d*(2./3.-.5)).rgb),b=a*.5+.25*(texture(uCol,vUV+d*-.5).rgb+texture(uCol,vUV+d*.5).rgb); float lb=L(b); c=(lb<mn||lb>mx)?a:b; }
  float n=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.7,vec2(12.9898,78.233)))*43758.5453)-.5; c+=n*uGrain*(1.-uFlat); o=vec4(c,1.); }`,
};
