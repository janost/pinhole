// Shaders for the world outside.
export const SKYMAP = `
const float AZ=3.4907, E0=.035;                                   // the panorama covers 200 degrees, facing the sea
vec2 skyUV(vec3 d){ float az=atan(d.x,-d.z), el=asin(clamp(d.y,-1.,1.)); return vec2(.5+clamp(az/AZ,-.498,.498),sqrt(clamp((el+E0)/(1.5708+E0),0.,1.))); }
vec3 skyDir(vec2 u){ float az=(u.x-.5)*AZ, el=u.y*u.y*(1.5708+E0)-E0, c=cos(el); return vec3(sin(az)*c,sin(el),-cos(az)*c); }
`;
const NOISE = `
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
`;
export const NOISE3D = NOISE + `
in vec2 vUV; out vec4 o; uniform float uZ;
float wor(vec3 p,float n){ p*=n; vec3 i=floor(p),f=p-i; float d=9.; for(int x=-1;x<2;x++)for(int y=-1;y<2;y++)for(int z=-1;z<2;z++){ vec3 g=vec3(x,y,z),q=g+h33(mod(i+g,n))-f; d=min(d,dot(q,q)); } return 1.-sqrt(d); }
float gr(vec3 i,vec3 f,float n){ return dot(h33(mod(i,n)+7.)*2.-1.,f); }
float per(vec3 p,float n){ p*=n; vec3 i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.); vec2 e=vec2(0,1);
  return mix(mix(mix(gr(i,f,n),gr(i+e.yxx,f-e.yxx,n),u.x),mix(gr(i+e.xyx,f-e.xyx,n),gr(i+e.yyx,f-e.yyx,n),u.x),u.y),mix(mix(gr(i+e.xxy,f-e.xxy,n),gr(i+e.yxy,f-e.yxy,n),u.x),mix(gr(i+e.xyy,f-e.xyy,n),gr(i+e.yyy,f-e.yyy,n),u.x),u.y),u.z); }
void main(){ vec3 p=vec3(vUV,uZ);
  float pf=per(p,4.)+per(p,8.)*.5+per(p,16.)*.25; pf=clamp(pf*.75+.5,0.,1.);
  float w=wor(p,4.)*.625+wor(p,8.)*.25+wor(p,16.)*.125;
  o=vec4(clamp((pf-(1.-w)*.55)/(1.-(1.-w)*.55)*1.0,0.,1.),wor(p,8.)*.625+wor(p,16.)*.375,per(p,6.)*.7+.5,h33(floor(p*64.)).x); }`;

// Sky panorama: clear sky, then cloud. Alpha is how much of the sky behind still shows, for the sun, moon and stars.
export const SKY = SKYMAP + `
in vec2 vUV; out vec4 o; uniform sampler3D tN3; uniform sampler2D tPrev;
uniform vec3 uSun,uSunC,uZen,uHor,uGlow,uCAmb,uKey; uniform float uCov,uWind,uFrame,uBlend,uBow;
float dens(vec3 p,bool fine){ float h=(p.y-900.)/1300.; if(h<0.||h>1.) return 0.; vec3 q=vec3(p.x+uWind,p.y*1.1,p.z)/5200.;
  vec4 n=texture(tN3,q); float big=texture(tN3,q*.27+.3).z; float cov=clamp(uCov+(big-.5)*.55,0.,1.);
  float pr=smoothstep(0.,.10,h)*smoothstep(1.,.25,h); float d=clamp((n.x*pr-(1.-cov))/max(cov,.05),0.,1.);
  if(fine&&d>0.){ float e=texture(tN3,q*4.3).y; d=clamp((d-(1.-e)*.32)/(1.-.32),0.,1.); } return d; }
void main(){ vec3 d=skyDir(vUV); float h=max(d.y,0.);
  vec3 c=mix(uZen,uHor,exp(-h*4.2)); float mu=dot(d,uSun);
  c+=uGlow*(pow(max(mu,0.),6.)*.35*exp(-h*3.)+pow(max(mu,0.),60.)*.55+pow(max(mu,0.),900.)*1.2);
  // the rainbow: drawn tighter than life so that it fits on a wall
  if(uBow>0.&&d.y>-.02){ float a=degrees(acos(clamp(dot(d,normalize(vec3(.05,-.01,-1.))),-1.,1.))), x=(a-15.2)/3.6; // x runs violet to red
    vec3 b=clamp(vec3(1.-abs(x-.86)*3.2,1.-abs(x-.53)*3.4,1.-abs(x-.20)*3.4),0.,1.); b+=vec3(.55,.40,0.)*clamp(1.-abs(x-.68)*6.,0.,1.)+vec3(.30,0.,.35)*clamp(1.-abs(x-.03)*6.,0.,1.); b*=b*(3.-2.*min(b,1.)); c=mix(c,c*.72,uBow*smoothstep(.0,.25,x)*smoothstep(1.6,1.,x)*.8); c+=b*uBow*uKey*.95; c*=1.+.22*uBow*smoothstep(.05,-.6,x); }
  float T=1.; vec3 L=vec3(0);
  if(d.y>.012){ float t0=900./d.y,t1=min(2200./d.y,26000.); if(t0<26000.){ const int N=26; float dt=(t1-t0)/float(N), j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFrame*.618034);
    float ph=.35+1.9*pow(max(mu,0.),12.)+.55*max(mu,0.); float fd=exp(-t0*.00006);
    for(int i=0;i<N;i++){ vec3 p=d*(t0+dt*(float(i)+j)); float s=dens(p,true); if(s>.003){ float od=0.; for(int k=0;k<3;k++) od+=dens(p+uSun*(90.+170.*float(k)*float(k+1)*.7),false)*(120.+130.*float(k)); float lit=exp(-od*.0068)+.28*exp(-od*.0016); float e=exp(-s*dt*.0075);
      vec3 S=uSunC*lit*ph*(1.-exp(-s*9.)*.6)*.62+uCAmb*(.55+.6*(p.y-900.)/1300.); L+=T*(1.-e)*S; T*=e; if(T<.02) break; } }
    L*=fd; T=mix(1.,T,fd); L=mix(L,L*.7+c*(1.-T)*.3,smoothstep(3000.,20000.,t0)); } }
  vec4 r=vec4(c*T+L,T); o=mix(r,texture(tPrev,vUV),uBlend); }`;

const LAYOUT = `in vec3 aP; in vec4 aN; in vec3 aC; in float aM; in vec2 aL; in vec2 aU; in float aI;`;
const VARY = `vP; IO vec3 vN; IO vec3 vC; flat IO int vM; IO vec2 vL; IO vec2 vU; flat IO float vI;`;
export const ATTR = { aP: 0, aN: 1, aC: 2, aM: 3, aL: 4, aU: 5, aI: 6 };
const VARYO = 'out vec3 ' + VARY.replaceAll('IO', 'out').replace('flat out', 'flat out'), VARYI = 'in vec3 ' + VARY.replaceAll('IO', 'in');

export const VS = LAYOUT + VARYO + `
uniform mat4 uVP,uM; uniform float uTime,uGust,uFlap;
void main(){ vec3 p=aP; vec3 n=aN.xyz; int m=int(aM+.5);
  if(aN.w>0.&&uFlap>0.) p.y+=aN.w*aN.w*uFlap*sin(uTime*9.+aI);
  else if(m==7){ p+=vec3(sin(uTime*1.7+aI+p.y),sin(uTime*2.3+aI*2.)*.5,cos(uTime*1.3+aI))*.035*uGust; }
  else if(aN.w>0.){ float w=aN.w*aN.w; float s=sin(uTime*2.6+aI+p.x*2.)+.5*sin(uTime*5.1+aI*3.+p.x*5.); p.z+=w*(s*.13+.16)*uGust; p.y+=w*.10*uGust*(1.+s*.4); n.y+=w*s*.2*uGust; }
  vec4 q=uM*vec4(p,1); vP=q.xyz; vN=normalize(mat3(uM)*n); vC=aC*aC; vM=m; vL=aL; vU=aU; vI=aI; gl_Position=uVP*q; }`;
// People: one body whose parts swing about their joints. Instances carry place, heading, gait and colours.
export const FOLKVS = `in vec3 aP; in vec3 aN; in vec2 aK; in vec4 iP; in vec4 iG; in vec4 iC; in vec4 iD;
` + VARYO + `
uniform mat4 uVP; uniform float uTime;
mat2 R(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
vec3 pal(float i){ return i<.5?vec3(.62,.05,.04):i<1.5?vec3(.03,.07,.22):i<2.5?vec3(.75,.52,.10):i<3.5?vec3(.75,.72,.65):i<4.5?vec3(.10,.28,.22):i<5.5?vec3(.62,.25,.22):i<6.5?vec3(.05,.05,.055):i<7.5?vec3(.18,.33,.55):i<8.5?vec3(.32,.16,.07):vec3(.70,.42,.12); }
void main(){ float part=aK.x, slot=aK.y, ph=iG.x, amp=iG.y, prop=iG.z, arm=iG.w; vec3 p=aP,n=aN; float hide=1.;
  float s=sin(ph)*amp;
  if(part==1.||part==2.){ float a=(part==1.?s:-s)*.7; p.yz=R(a)*(p.yz-vec2(.82,0))+vec2(.82,0); n.yz=R(a)*n.yz; }
  if(part==3.||part==4.){ float a=(part==3.?-s:s)*.6; float up=part==3.?arm:(prop>.5?arm:0.); a-=up; p.yz=R(a)*(p.yz-vec2(1.34,0))+vec2(1.34,0); n.yz=R(a)*n.yz; }
  if(part>=10.) hide=abs(part-10.-prop)<.5?1.:0.;
  if(part==20.) hide=iD.w>.5&&iD.w<1.5?1.:0.; if(part==21.) hide=iD.w>1.5&&iD.w<2.5?1.:0.; if(part==22.) hide=iD.w>2.5?1.:0.;
  p.y+=abs(cos(ph))*amp*.045; p.x+=sin(ph)*amp*.02; p*=iP.w*hide;
  float c=cos(iD.z),q=sin(iD.z); vec3 w=vec3(p.x*c+p.z*q,p.y,-p.x*q+p.z*c)+iP.xyz; vN=vec3(n.x*c+n.z*q,n.y,-n.x*q+n.z*c); vP=w;
  vC=slot<.5?pal(iC.x):slot<1.5?pal(iC.y):slot<2.5?vec3(iC.z,iC.z*.62,iC.z*.46):slot<3.5?pal(iC.w):slot<4.5?vec3(.72,.42,.08):vec3(.04);
  vM=slot>3.5&&slot<4.5?20:17; vL=vec2(0); vU=p.xy; vI=iD.x; gl_Position=uVP*vec4(w,1); }`;

export const FS = NOISE + SKYMAP + VARYI + `
out vec4 o;
uniform vec3 uSun,uSunC,uAF,uAL,uAR,uAU,uBounce,uEye,uLeafA,uLeafB,uTint,uLampC; uniform mat4 uSVP;
uniform sampler2DShadow tSh; uniform sampler2D tAO,tSky,tNz;
uniform float uNight,uLit,uSnow,uWet,uTime,uLeafN,uFog,uShOn; uniform vec4 uLamp[12]; uniform vec4 uFw[6]; uniform vec3 uFwC[6];
float nz(vec2 p){ return texture(tNz,p/64.).r; }
float shadow(vec3 p,vec3 n){ if(uShOn<.5) return 1.; vec4 q=uSVP*vec4(p+n*.09,1); vec3 s=q.xyz*.5+.5; if(any(lessThan(s,vec3(0)))||any(greaterThan(s,vec3(1)))) return 1.; float r=0.; vec2 e=1./vec2(textureSize(tSh,0));
  for(int i=0;i<4;i++) r+=texture(tSh,vec3(s.xy+(vec2(i&1,i>>1)-.5)*e*1.7,s.z)); return r*.25; }
vec3 env(vec3 d,float l){ d.y=max(d.y,.01); return textureLod(tSky,skyUV(d),l).rgb; }
void main(){
  vec3 V=vP-uEye; float dist=length(V); V/=dist; vec3 N=normalize(vN), A=vC, E=vec3(0); float gloss=0., tr=0.; int m=vM; float px=max(length(dFdx(vU)),length(dFdy(vU)));
  bool two=m==7||m==8||m==21; if(two&&dot(N,V)>0.) N=-N;
  vec4 ao; bool lm=!two&&vL.x+vL.y>0.;
  if(lm) ao=texture(tAO,vL); else { float u=.5+.5*N.y; ao=vec4(max(-N.z,0.)*.30+.08,max(-N.x,0.)*.25+.07,max(N.x,0.)*.25+.07,.32*u+.10)*.9; }
  float n1=nz(vU*1.3+vI*3.1), n2=nz(vU*7.+vI);
  if(m==0){ A*=.84+.22*n1+.08*n2; A=mix(A,A*vec3(.70,.66,.60),smoothstep(.56,.86,nz(vec2(vU.x*4.,vU.y*.45)+vI*7.))*.55); }
  else if(m==1||m==12){ A*=.80+.28*n1+.10*n2; }
  else if(m==11){ vec2 g=vU/.17,f=abs(fract(g)-.5); float d=length(f), k=smoothstep(.05,.02,abs(d-.33))+smoothstep(.13,.10,d)+smoothstep(.06,.03,abs(f.x-f.y))*step(.2,d); float w=clamp(px/.05,0.,1.); vec3 t=mix(vec3(.72,.72,.68),A*.8,clamp(k,0.,1.)); A=mix(t,mix(vec3(.72,.72,.68),A*.8,.42),w)*(.93+.12*h2(floor(g))); gloss=.35; }
  else if(m==2){ vec2 g=vec2(vU.x/.24,vU.y/.38); g.x+=.5*mod(floor(g.y),2.); vec2 i=floor(g),f=fract(g); float w=clamp(1.3-px/.10,0.,1.); A*=mix(1.,.72+.55*h2(i+vI),w); float s=sin(f.x*6.2832); N=normalize(N+vec3(0,0,1)*s*.55*w); A*=mix(.9,(.62+.38*smoothstep(0.,.16,f.y))*(.80+.20*cos((f.x-.5)*6.2832)),w); A*=.75+.45*n1; }
  else if(m==5){ // granite setts, none of them quite square
    vec2 g=vU/vec2(.125,.115); g.x+=.5*mod(floor(g.y),2.)+.35*nz(vec2(floor(g.y)*3.7,1.)); g+=(vec2(nz(vU*4.),nz(vU*4.+9.))-.5)*.55; vec2 i=floor(g),f=fract(g)-.5; float w=clamp(1.35-px/.05,0.,1.), h=h2(i), e=length(max(abs(f)-vec2(.20+.08*h,.21),0.))/.24; float k=smoothstep(1.05,.55,e);
    A*=mix(.80,(.66+.40*h)*mix(.58,1.,k),w)*(.70+.52*n1)*(.86+.22*n2)*mix(vec3(1),vec3(1.05,.98,.90),h); N=normalize(N+vec3(f.x,0,f.y)*(.55*smoothstep(.22,.5,length(f)))*w+vec3(h-.5,0,fract(h*7.)-.5)*.13*w); gloss=.16*k; }
  else if(m==4){ vec2 f=fract(vU/vec2(.49,.62)); float e=min(min(f.x,1.-f.x)*.49,min(f.y,1.-f.y)*.62); A*=.72+.35*smoothstep(.05,.075,e)-.25*smoothstep(.03,.0,abs(e-.062)); A*=.85+.25*n2; gloss=.3; }
  else if(m==10){ float w=clamp(1.3-px/.03,0.,1.),s=fract(vU.y/.055); A*=mix(.8,.5+.6*s,w); }
  else if(m==15){ A=mix(A,vec3(.78,.75,.68),step(.5,fract(vU.x/.36))); }
  else if(m==13){ gloss=1.2; A*=.6; }
  else if(m==17){ A*=.90+.16*n2; gloss=.12; }
  else if(m==19){ A=uTint; gloss=.4; }
  else if(m==20){ gloss=2.2; A*=.75; }
  else if(m==7){ vec2 q=vL-.5; if(vC.r>uLeafN||dot(q,q)>.25) discard; A=mix(uLeafA,uLeafB,vC.g)*(.55+.45*vC.b); tr=.55; }
  else if(m==21){ vec2 q=vL-.5; if(dot(q,q)>.25) discard; tr=.35; }
  else if(m==8){ tr=.45; A*=.92+.1*n2; }
  else if(m==16&&vI>.5){ vec2 g=vec2(vU.x/1.55,vU.y/2.2); vec2 i=floor(g),f=fract(g); float w=clamp(1.5-px/.7,0.,1.), k=step(abs(f.x-.5),.24)*step(abs(f.y-.52),.28); float hh=h2(i+vI*13.); A=mix(A*(.88+.2*n1),vec3(.05,.06,.08),k*w*.9+(1.-w)*.12); E+=vec3(1.,.52,.18)*step(hh,uLit*.55)*mix(.13,k,w)*uNight*1.5; }
  if(m==9){ E+=uLampC*uNight*(vI>8.5?9.:5.)+(vI==8.?uLampC*(4.+3.*sin(uTime*11.)*sin(uTime*3.)):vec3(0)); }
  if(m==3||m==18){ // a window: some sky off the glass, and a room behind it
    vec3 r=vC; float F=.05+.95*pow(1.-abs(dot(N,V)),5.); vec3 R=reflect(V,N); R.y=abs(R.y); R+=(vec3(nz(vU*2.+vI),nz(vU*2.+vI+5.),0)-.5)*.05; vec3 sk=env(R.z>0.?vec3(R.x,R.y,-R.z*.3):R,2.);
    vec3 in_=vec3(.022,.024,.03); float cur=m==3?step(.5,r.g)*smoothstep(.02,.0,abs(fract(vU.x/.43+.5)-.5)*.43-(.05+.12*r.b)*(.7+.3*sin(vU.y*3.))):0.; vec3 warm=mix(vec3(1.,.50,.17),vec3(1.,.72,.36),r.b);
    if(m==18){ float sh=step(.92,fract(vU.y/.52)), it=h2(floor(vec2(vU.x/.13,vU.y/.52))+vI); in_=mix(vec3(.10,.065,.035),vec3(.5,.3,.15)*it,step(fract(vU.y/.52),.25+.5*it)*.8)*(1.-sh); }
    float on=m==18?.9:step(r.r,uLit); A=vec3(0); o.rgb=(in_+cur*.35)*(uAF+uAU)*.35+sk*(F+.05)*(m==18?.35:.8);
    o.rgb+=warm*on*uNight*(m==18?1.6*(.35+in_*2.):vec3(1.15*(.55+.45*cur)*(.8+.4*nz(vU*.8+vI))))+sk*F*.2;
    E=o.rgb; }
  float sn=uSnow*smoothstep(.30,.72,N.y+(nz(vP.xz*2.)-.5)*.5)*(two?.35:1.); if(m!=3&&m!=18&&m!=9) A=mix(A,vec3(.80,.83,.88),sn);
  float ndl=dot(N,uSun); float sh=ndl>0.||tr>0.?shadow(vP,ndl>0.?N:-N):0.;
  vec3 L=uSunC*(max(ndl,0.)+tr*max(-ndl,0.)*.8)*sh;
  float sum=dot(ao,vec4(1)); L+=uAF*ao.x+uAL*ao.y+uAR*ao.z+uAU*ao.w+uBounce*clamp(1.-sum,0.,1.)*(.35+.65*min(sum*2.5,1.));
  if(uNight>0.01) for(int i=0;i<12;i++){ vec3 l=uLamp[i].xyz-vP; float d2=dot(l,l); if(d2<150.){ L+=uLampC*uNight*(max(dot(N,l)/sqrt(d2),0.)*.9+.1)*2.6/(1.+d2)*smoothstep(150.,60.,d2); } }
  for(int i=0;i<6;i++) if(uFw[i].w>0.){ vec3 l=normalize(uFw[i].xyz-vP); L+=uFwC[i]*uFw[i].w*(.25+max(dot(N,l),0.)*max(sum*2.,.15)); }
  vec3 c=A*L+E;
  if(gloss>0.){ vec3 T=m==20?A*1.2:vec3(1); vec3 H=normalize(uSun-V); c+=T*uSunC*sh*pow(max(dot(N,H),0.),90.)*gloss*1.4*max(sign(ndl),0.); vec3 R=reflect(V,N); c+=T*env(vec3(R.x,abs(R.y),-abs(R.z)),4.)*(m==20?.8*smoothstep(-.6,.5,R.y)+.1:1.)*gloss*(.05+.5*pow(1.-max(-dot(N,V),0.),5.))*min(sum*1.6,1.); }
  if(uWet>0.&&N.y>.6&&m!=7){ float pud=smoothstep(.42,.62,nz(vP.xz*.9))*.75+.25; vec3 R=reflect(V,normalize(vec3((nz(vP.xz*9.+uTime*2.)-.5)*.05,1.,(nz(vP.xz*9.-uTime*2.)-.5)*.05))); c=mix(c*mix(1.,.55,uWet),env(R,1.5)*min(sum*1.3,1.)+uLampC*uNight*.12,uWet*pud*(.10+.75*pow(1.-max(-V.y,0.),4.))); }
  vec3 fd=normalize(vec3(V.x,max(V.y,.015),V.z)); c=mix(c,textureLod(tSky,skyUV(fd),3.).rgb*.95,1.-exp(-dist*uFog));
  c*=1.+(fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5)*.022; o=vec4(min(c,vec3(80)),1); }`;

export const WATERVS = `out vec3 vP; uniform mat4 uVP; uniform float uY;
void main(){ vec2 g=vec2(gl_VertexID%2,gl_VertexID/2); float z=g.y<.5?107.:9000.; vec3 p=vec3((g.x*2.-1.)*(g.y<.5?240.:11000.),uY,-z); vP=p; gl_Position=uVP*vec4(p,1); }`;
export const WATER = NOISE + SKYMAP + `in vec3 vP; out vec4 o; uniform vec3 uEye,uSun,uSunC,uDeep,uMoon,uMoonC,uLampC,uBeam; uniform float uTime,uFog,uNight,uRain; uniform sampler2D tSky,tNz; uniform vec4 uFw[6]; uniform vec3 uFwC[6];
vec2 w(vec2 p,float s,float v){ vec2 a=texture(tNz,p/s+vec2(uTime*v,uTime*v*.6)).gb, b=texture(tNz,p.yx/s*.83-vec2(uTime*v*.7,-uTime*v)).gb; return a+b-1.; }
void main(){ vec3 V=vP-uEye; float d=length(V); V/=d; float k=1./(1.+d*.006);
  vec2 n=w(vP.xz,900.,.0016)*.5+w(vP.xz,260.,.004)*.55*mix(.5,1.,k)+w(vP.xz,70.,.011)*.45*k+w(vP.xz,19.,.03)*.35*k*k; n*=.30*(1.+uRain);
  vec3 N=normalize(vec3(n.x,1.,n.y)); vec3 R=reflect(V,N); R.y=abs(R.y)+.004; float F=.02+.98*pow(1.-max(dot(-V,N),0.),5.); F=min(F,.75);
  vec3 c=mix(uDeep,textureLod(tSky,skyUV(R),1.2).rgb,F);
  float g=max(dot(R,uSun),0.); c+=uSunC*(pow(g,500.)*9.+pow(g,60.)*.35)*F*1.6; c+=uMoonC*(pow(max(dot(R,uMoon),0.),300.)*6.+pow(max(dot(R,uMoon),0.),40.)*.2)*F;
  for(int i=0;i<6;i++) if(uFw[i].w>0.){ vec3 l=normalize(uFw[i].xyz-vP); vec3 r=normalize(vec3(R.x,R.y*.6+.02,R.z)); vec2 q=vec2((atan(l.x,-l.z)-atan(r.x,-r.z))*9.,(l.y-r.y)*2.6); c+=uFwC[i]*uFw[i].w*exp(-dot(q,q)*3.)*1.6*F; }
  // town lamps, smeared along the quay
  float lx=abs(fract(vP.x/8.+n.x*1.2)-.5)*8.; c+=uLampC*uNight*exp(-lx*lx*2.)*exp(-(-vP.z-108.)*.035)*.5*step(abs(vP.x),46.);
  vec3 fd=normalize(vec3(V.x,.012,V.z)); c=mix(c,textureLod(tSky,skyUV(fd),3.).rgb*.95,1.-exp(-d*uFog*.55)); o=vec4(min(c,vec3(60)),1); }`;

// The sky behind everything: the panorama, plus the things too sharp for it.
export const BACKVS = `out vec3 vD; uniform mat4 uIVP; uniform vec3 uEye; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; vec4 q=uIVP*vec4(p,1,1); vD=q.xyz/q.w-uEye; gl_Position=vec4(p,1,1); }`;
export const BACK = NOISE + SKYMAP + `in vec3 vD; out vec4 o; uniform sampler2D tSky,tNz; uniform vec3 uSun,uDisc,uMoon,uMoonC; uniform float uNight,uTime,uPhase;
void main(){ vec3 d=normalize(vD); vec4 s=texture(tSky,skyUV(vec3(d.x,max(d.y,0.),d.z))); vec3 c=s.rgb; float T=s.a*s.a;
  c+=uDisc*smoothstep(.99989,.99993,dot(d,uSun))*T;
  if(uNight>.02&&d.y>0.){ vec3 g=d*190.,i=floor(g),h=h33(i); vec3 f=g-i-.5-(h-.5)*.6; float b=pow(h.z,7.); c+=vec3(.8,.9,1.1)*smoothstep(.20,.03,length(f))*step(.955,h.x)*(b*3.+.12)*(.75+.25*sin(uTime*3.+h.y*40.))*uNight*T*smoothstep(0.,.12,d.y)*.55; }
  float m=dot(d,uMoon); if(uMoonC.b>.001&&m>.99){ vec3 X=normalize(cross(uMoon,vec3(0,1,0))),Y=cross(X,uMoon); vec2 q=vec2(dot(d,X),dot(d,Y))/.021; float r=length(q); if(r<1.){ vec3 n=vec3(q,sqrt(1.-r*r)); float l=smoothstep(-.1,.25,dot(n,normalize(vec3(cos(uPhase),.25,sin(uPhase))))); float mar=texture(tNz,q*.018+.3).r*.6+texture(tNz,q*.05+.1).r*.4; c+=uMoonC*mix(.012,1.,l)*(.62+.6*smoothstep(.35,.65,mar))*smoothstep(1.,.95,r)*1.5*T; } c+=uMoonC*.035*exp(-(r-1.)*1.3)*step(1.,r)*T; }
  o=vec4(min(c,vec3(200)),1); }`;

export const DEPTHFS = `in vec2 vL; flat in int vM; in vec3 vC; uniform float uLeafN; void main(){ if(vM==7||vM==21){ vec2 q=vL-.5; if((vM==7&&vC.r>uLeafN)||dot(q,q)>.25) discard; } }`;
// The same light, gathered from every direction once at load: how much sky each point sees ahead, left, right and above.
export const AOVS = LAYOUT + `out vec3 vP; out vec3 vN; uniform vec2 uPad; void main(){ vP=aP; vN=aN.xyz; gl_Position=vec4(aL*2.-1.,0,1); if(aL.x+aL.y<=0.) gl_Position=vec4(2,2,2,1); }`;
export const AOFS = `in vec3 vP; in vec3 vN; out vec4 o; uniform vec3 uDir; uniform float uW; uniform mat4 uSVP; uniform sampler2DShadow tSh;
void main(){ vec3 n=normalize(vN); float c=dot(n,uDir); if(c<=0.) discard; vec3 s=(uSVP*vec4(vP+n*.12+uDir*.05,1)).xyz*.5+.5; float v=any(lessThan(s,vec3(0)))||any(greaterThan(s,vec3(1)))?1.:texture(tSh,s); vec3 q=uDir*uDir; o=vec4(uDir.z<0.?q.z:0.,uDir.x<0.?q.x:0.,uDir.x>0.?q.x:0.,q.y+(uDir.z>0.?q.z:0.))*c*v*uW; }`;
export const GROW = `in vec2 vUV; out vec4 o; uniform sampler2D t; void main(){ ivec2 p=ivec2(gl_FragCoord.xy); vec4 c=texelFetch(t,p,0); if(c.a+c.r<=0.){ vec4 s=vec4(0); float n=0.; for(int x=-1;x<2;x++)for(int y=-1;y<2;y++){ vec4 q=texelFetch(t,clamp(p+ivec2(x,y),ivec2(0),textureSize(t,0)-1),0); if(q.a+q.r>0.){ s+=q; n++; } } if(n>0.) c=s/n; } o=c; }`;

// Things that fall. Rain is drawn as lines, everything else as spinning flecks.
export const FALLVS = NOISE + `uniform mat4 uVP; uniform vec3 uEye,uVel; uniform float uTime,uPx,uRain,uSize,uKind,uAmt; out vec3 vC; out vec2 vR; out float vA; flat out int vK;
void main(){ int id=uRain>.5?gl_VertexID/2:gl_VertexID; vec3 h=h33(vec3(id,id/7,3.7)); vec3 B=vec3(34,20,44); vec3 v=uVel*(.75+.5*h.x); vec3 p=h*B+v*uTime; if(uRain<.5) p+=vec3(sin(uTime*1.1+h.x*40.),0,cos(uTime*.9+h.y*40.))*.45; p=mod(p,B)-vec3(17.,8.,45.); p.y+=.17*p.z*step(0.,-p.z); p.y+=2.;
  if(uRain>.5&&(gl_VertexID&1)==1) p-=v*.022; vec4 q=uVP*vec4(p,1); gl_Position=q; float d=max(q.w,.4); gl_PointSize=clamp(uSize*(.6+.8*h.y)*uPx/d,1.,46.); float a=uTime*(1.+3.*h.z)+h.x*50.; vR=vec2(cos(a),sin(a)); vA=(h.z<uAmt?1.:0.)*(uRain>.5?.16:clamp(uSize*uPx/d,.25,1.)); vK=int(uKind); float k=fract(h.x*17.);
  vC=uKind<.5?vec3(.62,.68,.78):uKind<1.5?vec3(.86,.89,.95):uKind<2.5?mix(vec3(.90,.46,.52),vec3(.93,.78,.78),k):k<.2?vec3(.75,.05,.04):k<.4?vec3(.85,.55,.05):k<.6?vec3(.05,.35,.35):k<.8?vec3(.85,.82,.75):vec3(.08,.12,.4); if(vA<=0.) gl_Position=vec4(2,2,2,1); }`;
export const FALLFS = `in vec3 vC; in vec2 vR; in float vA; flat in int vK; out vec4 o; uniform vec3 uL; uniform float uRain; void main(){ float a=vA; if(uRain<.5){ vec2 p=gl_PointCoord*2.-1.; p=vec2(p.x*vR.x+p.y*vR.y,p.y*vR.x-p.x*vR.y); if(vK>1) p.y/=.35+.6*abs(vR.y); float r=dot(p,p); if(r>1.) discard; a*=vK==1?smoothstep(1.,.2,r):1.; } o=vec4(vC*uL*a,a); }`;
// Fireworks: six shells, each a few hundred sparks with short tails, all worked out from the vertex number.
export const FWVS = NOISE + `uniform mat4 uVP; uniform float uPx; uniform vec4 uB[6]; uniform vec4 uBC[6]; out vec3 vC;
void main(){ int N=260,T=5; int b=gl_VertexID/(N*T), k=gl_VertexID%(N*T), i=k/T, t=k%T; float age=uB[b].w-float(t)*.045; vec3 c=uBC[b].rgb; float kind=uBC[b].w; if(age<0.||age>3.4){ gl_Position=vec4(2,2,2,1); vC=vec3(0); return; }
  float z=(float(i)+.5)/float(N)*2.-1., a=float(i)*2.39996; vec3 d=vec3(sqrt(1.-z*z)*cos(a),z,sqrt(1.-z*z)*sin(a)); vec3 h=h33(vec3(i,b,9)); if(kind>1.5) d=normalize(vec3(d.x,d.y*.12,d.z)); float sp=kind>.5&&kind<1.5?26.*(.5+.5*h.x):24.*(.92+.16*h.x);
  float dr=kind>.5&&kind<1.5?1.1:1.9; vec3 p=uB[b].xyz+d*sp*(1.-exp(-dr*age))/dr*1.7+vec3(0,-3.2*age*age*(kind>.5&&kind<1.5?1.2:.55),0); vec4 q=uVP*vec4(p,1); gl_Position=q; float f=exp(-age*(kind>.5&&kind<1.5?.75:1.35))*smoothstep(3.4,2.2,age)*(.6+.8*step(.5,fract(h.y*9.+age*(9.+h.z*7.)))); f*=1.-float(t)*.17; gl_PointSize=clamp(.62*uPx/q.w*(1.-float(t)*.12),1.2,14.); vC=mix(vec3(1.,.9,.7),c,smoothstep(0.,.35,age))*f*22.; }`;
export const FWFS = `in vec3 vC; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); if(r>1.) discard; o=vec4(vC*(1.-r),0); }`;
