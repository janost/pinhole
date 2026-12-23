// The stone, the field round it, the loch behind it and the weather.
'use strict';
const TH = 1.15;   // half the thickness of the stone, metres
const NEAR = { x: -1.2, y: 3.4, s: 4 };   // the bit of the face that is looked at closely
const FACE = { x0: -UX, w: UX * 2, h: 21.504 }, SDF = { x0: -9, y0: -2, w: 18, h: 25, nx: 216, ny: 300 };
const ROCKS = [[-24, -10, 1.05, 5.4, .35], [23, -15, 1.25, 4.6, -.5], [33, 7, 1.0, 5.7, .8], [-34, 12, 1.3, 4.1, -.6], [-14, -27, 1.1, 5.0, .1], [14.5, -30, 1.0, 5.6, .3]]; // x, z, half width, height, turn

const WORLD = `
uniform vec3 uL,uLc,uEye; uniform float uTime,uSnow,uHaze,uPix; uniform sampler2D uFace,uSdf,uAmb,uNoise; uniform vec4 uRock[14];
${SKYFN}
const float TH=${TH.toFixed(3)};
float sdf(vec2 p){ return textureLod(uSdf,(p-vec2(${SDF.x0}.,${SDF.y0}.))/vec2(${SDF.w}.,${SDF.h}.),0.).r; }
float face(vec2 p){ return textureLod(uFace,(p-vec2(${FACE.x0},0.))/vec2(${FACE.w},${FACE.h}),0.).r; }
uniform vec3 uGold;
vec3 amb(int i){ vec3 a=texelFetch(uAmb,ivec2(i,0),0).rgb; return mix(a,vec3(dot(a,vec3(.25,.6,.15))),.38)*vec3(.64,.62,.61); }
// x: how much light gets round the stone to P. y: what comes through the holes.
vec2 lit(vec3 P){
  if(abs(uL.z)<.002||uL.y<.004) return vec2(1,0); float a=(TH-P.z)/uL.z, b=(-TH-P.z)/uL.z, t0=min(a,b), t1=max(a,b); if(t1<=0.) return vec2(1,0); t0=max(t0,0.); float c=0.;
  for(int i=0;i<4;i++){ float t=mix(t0,t1,float(i)/3.), r=.0047*t+.03; c=max(c,smoothstep(r,-r,sdf(P.xy+uL.xy*t)+(i==0||i==3?.25:0.))); }
  return vec2(1.-c, uL.z<0.&&P.z>TH-.2?c*face(P.xy+uL.xy*a):0.); }
// The same with fewer looks at the outline, for blades of grass.
vec2 litq(vec3 P){ if(abs(uL.z)<.002||uL.y<.004) return vec2(1,0); float a=(TH-P.z)/uL.z, b=(-TH-P.z)/uL.z, t0=min(a,b), t1=max(a,b); if(t1<=0.) return vec2(1,0); t0=max(t0,0.); float r=.0047*t0+.04, c=smoothstep(r,-r,min(sdf(P.xy+uL.xy*t0),sdf(P.xy+uL.xy*t1))); return vec2(1.-c, c>.01&&uL.z<0.&&P.z>TH-.2?c*face(P.xy+uL.xy*a):0.); }
float rocks(vec3 P){ float v=1.; for(int i=0;i<14;i++){ vec4 k=uRock[i]; bool s=i>5; vec3 R=vec3(k.z,s?.80:k.w,s?k.z:k.z*.6), p=(P-vec3(k.x,s?k.w:0.,k.y))/R, d=uL/R; float t=-dot(p,d)/dot(d,d); if(t>0.){ float m=length(p+d*t), w=.05+.0047*t/k.z; v*=1.-smoothstep(1.+w,1.-w,m); } } return v; }
vec4 nz(vec2 p){ return texture(uNoise,p); }
float shore(float x){ return -78.+6.*sin(x*.021+1.)+3.*sin(x*.07); }
// The far air: everything fades into the sky behind it.
vec3 far(vec3 c,vec3 D,float d){ vec3 H=skyAt(normalize(vec3(D.x,.012,D.z))); float k=1.-exp(-d*mix(.00004,.0008,uHaze*uHaze)); return mix(c,H,k); }
`;
const seasonU = `uniform vec3 uRoot,uTip,uBare; uniform vec4 uFlower; uniform float uTall;`;

const groundShader = () => program(`${HEAD}layout(location=0) in vec2 a; uniform mat4 uVP; out vec3 P; void main(){ P=vec3(a.x,0.,a.y); gl_Position=uVP*vec4(P,1); }`, `${HEAD}in vec3 P; out vec4 o; ${WORLD}${seasonU}
void main(){ vec3 V=P-uEye; float d=length(V); V/=d; float s=shore(P.x); vec3 c;
 const mat2 T1=mat2(.79,.61,-.61,.79), T2=mat2(.33,-.94,.94,.33); vec4 n1=nz(P.xz*.013), n2=nz(T1*P.xz*.071+.3), n3=mix(nz(T2*P.xz*.31),nz(T1*P.xz*.83),.45);
 float edge=P.z-s+ (n2.r-.5)*7.;
 if(edge<0.){ // the loch
  float ff=exp(-d*.0035); vec2 q=P.xz, w=vec2(uTime*.010,uTime*.017); const mat2 A=mat2(.83,.56,-.56,.83), B2=mat2(.42,-.91,.91,.42); vec2 g=(nz(q*.017+w).rg-.5)*.5+(nz(A*q*.041-w*1.3).gb-.5)*.7+(nz(B2*q*.113+w*2.1).rb-.5)*.7+(nz(A*A*q*.31-w*3.).gr-.5)*.6*ff; g*=mix(.07,.30,ff); vec3 N=normalize(vec3(g.x*.7,1.,g.y)), R=reflect(V,N); R.y=abs(R.y)+.004;
  float F=.02+.98*pow(1.-sat(dot(-V,N)),5.); F=mix(F,.75,.0); c=skyAt(normalize(R))*F*.86+vec3(.004,.010,.012)*amb(0);
  vec3 Hh=normalize(uL-V); float sp=pow(sat(dot(N,Hh)),mix(260.,900.,ff)); c+=uLc*sp*F*mix(5.,16.,ff)*step(0.,uL.y); c=mix(c,vec3(.8)*amb(0)/PI*.9+uLc*max(uL.y,0.)*.22,uSnow*smoothstep(-14.,0.,edge)*.8);
 } else {
  float clump=n1.r*.6+n2.g*.4, bare=smoothstep(.62,.74,n1.g*.55+n2.b*.45)*.7; bare=max(bare,smoothstep(5.,0.,edge)); bare=max(bare,smoothstep(3.2,.6,length(vec2(max(abs(P.x)-7.,0.),P.z)))*.75);
  vec3 g=mix(uRoot,uTip,.22+.45*clump+.25*(n3.r-.5)*exp(-d*.02)); g=mix(g,uBare,bare); g*=.60+.36*n3.g+.40*nz(T2*P.xz*.045).r; float fw=step(.955,nz(T1*P.xz*.21).a)*smoothstep(.46,.62,nz(P.xz*.027+.6).r); g=mix(g,uFlower.rgb,fw*uFlower.a*(1.-bare));
  float gone=smoothstep(35.,95.,d); g=mix(g,mix(uRoot,uTip,.45+.3*clump),gone*.7);
  float sn=uSnow*1.35-.35*(n2.r*.8+n3.r*.35)-.18*bare; sn=smoothstep(.0,.35,sn); vec3 snow=vec3(.86,.89,.93)*(.93+.1*n3.g); g=mix(g,snow,sn);
  vec3 N=normalize(vec3((n2.r-.5)*.35+(n3.r-.5)*.5,1.,(n2.g-.5)*.35+(n3.b-.5)*.5)*vec3(mix(1.,.45,sn),1,mix(1.,.45,sn)));
  vec2 v=lit(P); v.x*=rocks(P); float nl=max(dot(N,uL),0.), wrap=mix(.32*sqrt(max(uL.y,0.))+nl*.60, nl+.05*sqrt(max(uL.y,0.)), sn);
  float back=pow(sat(dot(V,uL)),3.)*.5*(1.-sn)*sqrt(max(uL.y,0.)); 
  vec3 dir=(uLc*v.x+uGold*v.y*(2.3+1.3*uL.y))*(wrap+back)*mix(1.55,1.,sn);
  float ao=1.-.5*smoothstep(2.2,.0,length(vec2(max(abs(P.x)-6.6,0.),max(abs(P.z)-TH,0.)))); 
  c=g/PI*(dir+amb(0)*ao*mix(.8,1.,sn));
  c+=sn*(uLc*v.x+uGold*v.y)*step(.985,nz(P.xz*3.1).a)*pow(sat(dot(reflect(V,vec3(0,1,0)),uL)*.5+.5),6.)*.6*exp(-d*.03);
 }
 o=vec4(far(c,V,d),1); }`, 'ground');

const skyShader = () => program(`${HEAD}out vec3 D; uniform mat4 uIVP; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; vec4 a=uIVP*vec4(p,1,1), b=uIVP*vec4(p,-1,1); D=a.xyz/a.w-b.xyz/b.w; gl_Position=vec4(p,1,1); }`, `${HEAD}in vec3 D; out vec4 o; ${WORLD}${seasonU} uniform vec3 uSun,uMoon,uMoonC,uSunC; uniform float uCloud,uWind,uNight,uAurora;
float ridge(float a,float s,float k){ float x=a*k+s; vec4 n=textureLod(uNoise,vec2(x*.031,s*.13),0.), m=textureLod(uNoise,vec2(x*.17,s*.37),0.), q=textureLod(uNoise,vec2(x*.9,s*.77),0.); return n.r*.7+m.g*.22+q.r*.08; }
float bump(float x,float c,float w){ x=(x-c)/w; return exp(-x*x); }
float puffs(vec2 p){ vec2 w=vec2(-uWind,uWind*.23); float a=nz(p*.021+w*.021).r, b=nz(p*.067+w*.05+.4).g, c=nz(p*.23+w*.09).r; return a*.62+b*.27+c*.13; }
void main(){ vec3 d=normalize(D); vec3 c=skyAt(d); float el=d.y, az=atan(d.x,-d.z); // 0 is south, west is positive
 float cs=dot(d,uSun); vec3 sunG=uSunC*(pow(sat(cs),900.)*.10+pow(sat(cs),90.)*.012*(1.+uHaze*2.)); c+=sunG;
 float disc=smoothstep(.99996,.999985,cs); float md=dot(d,uMoon); vec3 cloudT=vec3(1);
 if(el>.0){ vec2 p=d.xz/(el+.10)*2.2; float cov=uCloud, q=puffs(p), den=smoothstep(1.-cov*.62-.12,1.-cov*.62+.13,q+.12)*smoothstep(.0,.07,el);
   if(den>.001){ vec2 sd=normalize(uL.xz+1e-4)*.16; float q2=puffs(p+sd*1.2)*.5+puffs(p+sd*2.6)*.5, th=smoothstep(1.-cov*.62-.12,1.-cov*.62+.3,q2+.12); float ph=.35+1.6*pow(sat(dot(d,uL)*.5+.5),8.)+3.*pow(sat(dot(d,uL)),40.); vec3 cl=uLc*exp(-th*2.6)*ph*.085*(.35+.65*sat(uL.y*6.+.3))+amb(0)*mix(.30,.17,den); cl=mix(cl,c,.25+.55*exp(-el*9.)); c=mix(c,cl,den*.92); disc*=1.-den*.97; cloudT=vec3(1.-den); }
   float ci=smoothstep(.50,.86,nz(d.xz/(el+.12)*vec2(.05,.16)+vec2(uWind*.012,0)).r*.75+nz(d.xz/(el+.12)*vec2(.19,.5)-vec2(uWind*.02,.3)).g*.35)*smoothstep(.02,.2,el); c+=ci*(uLc*(.010+.05*pow(sat(dot(d,uL)),12.))+amb(0)*.03)*(1.-uNight*.7);
 }
 c+=disc*uSunC*60.; 
 if(md>.9){ vec3 mx=normalize(cross(uMoon,vec3(0,1,0))), my=cross(mx,uMoon); vec2 q=vec2(dot(d,mx),dot(d,my))/.0085; float r=length(q); if(r<1.05){ float mar=nz(q*.09+.2).r*.7+nz(q*.3).g*.3; c+=uMoonC*smoothstep(1.04,.96,r)*mix(.5,1.1,smoothstep(.35,.6,mar))*9.*cloudT; } c+=uMoonC*(.09*exp(-max(r-1.,0.)*.55)+.016*exp(-r*.10))*cloudT; }
 if(uAurora>0.&&el>.02){ vec3 A=vec3(0); float jt=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); for(int i=0;i<11;i++){ float f=(float(i)+jt)/11., h=.55+f*f*1.9; vec2 p=d.xz/(el+.16)*h; // a curtain hung from a line that wanders over the sky, seen from underneath
   float w=nz(p*.022+vec2(uTime*.0021,uTime*.0013)).r-.5, w2=nz(p*.071+vec2(-uTime*.0034,.3)).g-.5, l=abs(sin(p.y*.55+p.x*.12+w*9.+w2*3.2)); float c1=exp(-l*l*90.), ray=.35+.9*nz(vec2(p.x*.31+w*2.,uTime*.013)).r*nz(vec2(p.x*1.1+w2*2.,uTime*.02+.5)).g*2.2;
   A+=c1*ray*mix(vec3(.05,1.,.36),vec3(.55,.10,.72),smoothstep(.25,.95,f))*(1.-f*.75)*smoothstep(0.,.08,f+.03); } c+=A*uAurora*.034*smoothstep(.02,.16,el); }
 // the hills of Hoy, and nearer ground
 float a=az; vec3 H=skyAt(normalize(vec3(d.x,.015,d.z)));
 float e3=.010+.050*bump(a,.40,.15)+.062*bump(a,.63,.12)+.036*bump(a,.86,.18)+.020*ridge(a,3.,2.2)+.014*bump(a,-.5,.5);
 float e2=.004+.022*ridge(a,9.,3.)+.018*bump(a,-.8,.35)+.010*bump(a,.2,.2);
 float e1=-.002+.010*ridge(a,21.,2.5)*smoothstep(.15,-.5,a)+.008*bump(a,1.5,.4);
 float px=uPix*.7; vec3 G=mix(uRoot,uTip,.5), up=(uLc*max(uL.y,0.)*.8+amb(0)*.7)/PI;
 float sl=(ridge(a+.004,3.,2.2)-ridge(a-.004,3.,2.2))*18.; vec3 h3=mix(mix(G*.7,vec3(.8,.84,.9),smoothstep(.1,.7,uSnow*1.2+el*8.*uSnow))*up*(1.+.5*sl*sign(uL.x)*.4),H,.34+.40*uHaze); c=mix(c,h3,smoothstep(px,-px,el-e3));
 vec3 h2=mix(mix(G*.8,vec3(.8,.84,.9),smoothstep(.2,.8,uSnow))*up,H,.18+.45*uHaze); c=mix(c,h2,smoothstep(px,-px,el-e2));
 vec3 h1=mix(mix(G*.8,vec3(.8,.84,.9),smoothstep(.3,.9,uSnow))*up,H,.10+.45*uHaze); c=mix(c,h1,smoothstep(px,-px,el-e1));
 o=vec4(min(c,vec3(4e3)),1); }`, 'sky');

const STONEFN = `
float strata(vec3 p){ return nz(vec2(p.x*.035+p.z*.03,p.y*.16)).r*.5+nz(vec2(p.x*.11+.5+p.z*.1,p.y*.42)).g*.3+nz(vec2(p.x*.5+p.z*.4,p.y*.8)).r*.2; }
`;
const stoneShader = () => program(`${HEAD}layout(location=0) in vec3 a; layout(location=1) in vec3 n; uniform mat4 uVP,uM; out vec3 P,N,Q; void main(){ vec4 w=uM*vec4(a,1); P=w.xyz; Q=a; N=mat3(uM)*n; gl_Position=uVP*w; }`, `${HEAD}in vec3 P,N,Q; out vec4 o; ${WORLD}${seasonU} uniform sampler2D uPits,uNear; uniform float uBig; ${STONEFN}
float crack(vec2 p){ vec2 q=p+(nz(p*.11).rg-.5)*2.4; float a=abs(nz(q*vec2(.045,.021)+.37).r-.5), b=abs(nz(q*vec2(.10,.027)+.71).g-.5); return max(smoothstep(.016,.0,a),smoothstep(.010,.0,b)*.7); }
float relief(vec3 p){ vec2 q=mat2(.8,.6,-.6,.8)*p.xy; float bed=nz(vec2(p.x*.02+p.z*.05,p.y*.55)).g; return strata(p)*.60+abs(bed-.5)*.35+nz(q*.27+p.z*.2).b*.34+nz(q*1.1+p.z).r*.14+nz(p.xy*3.7+p.z*2.).g*.05; }
void main(){ vec3 V=P-uEye; float d=length(V); V/=d; vec3 n=normalize(N); float h=relief(Q), ck=crack(Q.xy+Q.z*1.7), pit=0.; if(uBig>.5&&Q.z>0.) pit=texture(uPits,(Q.xy-vec2(${FACE.x0},0.))/vec2(${FACE.w},${FACE.h})).r*.8; vec2 nq=(Q.xy-vec2(${NEAR.x},${NEAR.y}))/${NEAR.s}.; float nk=uBig>.5&&Q.z>0.?smoothstep(24.,7.,d)*smoothstep(.0,.12,min(min(nq.x,1.-nq.x),min(nq.y,1.-nq.y))):0., np=nk>0.?texture(uNear,nq).r:0.; pit=mix(pit,0.,nk); h-=ck*.10+pit*.05+np*nk*.03;
 vec3 dx=dFdx(P), dy=dFdy(P); float hx=dFdx(h), hy=dFdy(h); vec3 r1=cross(dy,n), r2=cross(n,dx); float det=dot(dx,r1); vec3 gr=sign(det)*(hx*r1+hy*r2); n=normalize(abs(det)*n-gr*mix(.30,.62,smoothstep(2.,14.,d))*mix(1.,.55,smoothstep(20.,60.,d)));
 float st=strata(Q); vec2 q2=mat2(.6,.8,-.8,.6)*Q.xy;
 vec3 c=mix(vec3(.115,.095,.078),vec3(.40,.335,.265),smoothstep(.28,.72,st+(nz(Q.xy*.6).g-.5)*.3)); c=mix(c,vec3(.27,.235,.21),smoothstep(.45,.7,nz(q2*.043+.2).g)*.55);
 float li=smoothstep(.57,.64,nz(q2*.052).r*.55+nz(Q.xy*.37).g*.30+nz(Q.xy*1.9).r*.16); c=mix(c,vec3(.50,.50,.42),li*.55); float yel=smoothstep(.60,.66,nz(q2*.061+.7).b*.55+nz(Q.xy*.8+.3).g*.42)*smoothstep(5.,18.,Q.y+(1.-uBig)*12.); c=mix(c,vec3(.58,.34,.07),yel*.65);
 float damp=smoothstep(2.8,.0,Q.y*(uBig>.5?1.:2.)+(st-.5)*4.); c=mix(c,vec3(.075,.08,.04),damp*.7); c*=.45+1.1*h; c*=1.+.9*smoothstep(16.,4.,d)*uBig; c*=(1.-.55*ck)*(1.-.72*pit)*(1.-.94*smoothstep(.35,.8,np)*nk)*(1.+.5*smoothstep(.02,.2,np)*smoothstep(.5,.25,np)*nk);
 float cap=uSnow*smoothstep(.25,.6,n.y+(h-.5)*.4); c=mix(c,vec3(.85,.88,.93),cap);
 vec2 v=uBig>.5?vec2(1,0):lit(P); float nl=max(dot(n,uL),0.); vec3 A=mix(amb(2),amb(1),sat(n.z*.5+.5))*(1.-abs(n.y)*.7)+amb(0)*max(n.y,0.)*.9;
 vec3 bounce=mix(uTip*.55,vec3(.8),uSnow)*(amb(0)*.5+uLc*max(uL.y,0.)*.8*(uBig>.5?.55:1.))/PI*exp(-Q.y*.09)*.62*(1.-max(n.y,0.));
 float ao=.45+.55*smoothstep(0.,2.5,Q.y); vec3 col=c/PI*((uLc*v.x+uGold*v.y*2.)*nl+A*ao+bounce*2.2); 
 float rim=pow(1.-sat(dot(-V,n)),4.)*pow(sat(dot(V,uL)*.5+.5),6.); col+=uLc*rim*.018;
 o=vec4(far(col,V,d),1); }`, 'stone');

const grassShader = () => program(`${HEAD}layout(location=0) in vec4 a; uniform mat4 uVP; uniform float uKeep; ${WORLD}${seasonU} out vec3 C; 
void main(){ if(fract(a.z*91.7)>uKeep){ gl_Position=vec4(2,2,2,1); return; } int k=gl_VertexID; float y=k<2?0.:1., side=k==0?-1.:k==1?1.:0.; vec2 g=a.xy; float d=distance(uEye.xz,g); vec4 at=uVP*vec4(g.x,.2,g.y,1); if(at.w<.3||abs(at.x)>at.w*1.06+.5||at.y<-at.w*1.1-.5){ gl_Position=vec4(2,2,2,1); return; } vec4 n1=textureLod(uNoise,g*.013,0.), n2=textureLod(uNoise,g*.09+.3,0.);
 float bare=smoothstep(.62,.74,n1.g*.55+n2.b*.45)*.8; float hide=max(smoothstep(TH+1.2,TH+.1,abs(g.y))*step(abs(g.x),7.2),step(g.y,shore(g.x)+4.)); float sn=smoothstep(.15,.85,uSnow)*step(.12,fract(a.w*7.3));
 float H=uTall*(.45+.75*n2.g+.5*a.z*a.z)*(1.-bare*.75)*(1.-hide)*(1.-sn); H*=1.-smoothstep(70.,100.,d);
 float th=a.w*6.283; vec2 dir=vec2(cos(th),sin(th)); float gust=textureLod(uNoise,g*.012-vec2(uTime*.05,uTime*.018),0.).r, w=(gust-.32)*1.5+.12*sin(uTime*2.6+a.w*40.+g.x*.6); vec2 bend=dir*(.18+.35*a.z)+vec2(.85,.25)*w; 
 float wd=max(.017+.014*a.z,uPix*d*.74); vec2 across=normalize(cross(vec3(0,1,0),vec3(g.x,0,g.y)-uEye).xz)*wd*(1.-y*.55)*side;
 vec3 P=vec3(g.x+across.x+bend.x*H*y*y*.7,H*y*(1.-.18*y*dot(bend,bend)),g.y+across.y+bend.y*H*y*y*.7);
 if(H<.02){ gl_Position=vec4(2,2,2,1); return; }
 vec2 v=litq(P); v.x*=rocks(P); vec3 V=normalize(P-uEye); float back=pow(sat(dot(V,uL)*.55+.45),3.);
 vec3 col=mix(uRoot*.75,uTip*(.72+.5*a.z+.35*(n1.r-.5)),y); col=mix(col,uBare*1.25,step(.86,a.w)*.6*y); col*=.72+.6*textureLod(uNoise,g*.031+.2,0.).g; float fl=step(.90,a.z)*smoothstep(.44,.60,textureLod(uNoise,g*.027+.6,0.).r)*uFlower.a; col=mix(col,uFlower.rgb*1.5,fl*smoothstep(.5,.9,y));
 float sL=max(uL.y,0.); vec3 dirL=(uLc*v.x+uGold*v.y*(2.3+1.6*uL.y))*1.55*(.30*sqrt(sL)+.42*sL+back*.42*(.25+.75*y)*sqrt(sqrt(sL+1e-4)));
 vec3 c=col/PI*(dirL+amb(0)*(.35+.65*y)); C=far(c,V,d); gl_Position=uVP*vec4(P,1); }`, `${HEAD}in vec3 C; out vec4 o; void main(){ o=vec4(C,1); }`, 'grass');

// Sheep. They have seen it before.
const FLOCK = 8, SHEEP = [ // each part: along, up, across, then its three radii and whether it is wool
  [0, 1.0, 0, .78, .50, .48, 1], [-.42, 1.02, 0, .44, .46, .44, 1], [.46, 1.06, 0, .42, .42, .40, 1], [.98, 1.0, 0, .27, .17, .15, 0], [.84, 1.16, .20, .06, .05, .13, 0], [.84, 1.16, -.20, .06, .05, .13, 0], [.46, .32, .20, .07, .36, .07, 0], [.46, .32, -.20, .07, .36, .07, 0], [-.46, .32, .20, .07, .36, .07, 0], [-.46, .32, -.20, .07, .36, .07, 0]];
const sheepShader = () => program(`${HEAD}layout(location=0) in vec3 a; layout(location=1) in vec4 c; layout(location=2) in vec4 r; uniform mat4 uVP; out vec3 P,N; out float W; void main(){ float s=sin(c.w), k=cos(c.w); vec3 q=a*r.xyz, n=normalize(a/r.xyz); if(r.w>.5) q*=1.+.05*sin(a.x*17.)*sin(a.y*19.+c.x)*sin(a.z*18.); P=c.xyz+vec3(q.x*k+q.z*s,q.y,-q.x*s+q.z*k); N=vec3(n.x*k+n.z*s,n.y,-n.x*s+n.z*k); W=r.w; gl_Position=uVP*vec4(P,1); }`, `${HEAD}in vec3 P,N; in float W; out vec4 o; ${WORLD}${seasonU} void main(){ vec3 V=P-uEye; float d=length(V); V/=d; vec3 n=normalize(N+(nz(P.xy*2.3+P.z).rgb-.5)*W*.9); vec3 c=mix(vec3(.035,.03,.028),vec3(.66,.61,.52),W); vec2 v=lit(P); float nl=max(dot(n,uL),0.)*.8+.12; float rim=pow(1.-sat(dot(-V,n)),2.5)*pow(sat(dot(V,uL)*.5+.5),3.)*W*.55; vec3 A=mix(amb(2),amb(1),sat(n.z*.5+.5))*(1.-abs(n.y)*.6)+amb(0)*max(n.y,0.); o=vec4(far(c/PI*((uLc*v.x+uGold*v.y*2.6)*(nl+rim)+A*(.34+.36*sat(P.y))),V,d),1); }`, 'sheep');
function ball(n = 9, m = 12) { const p = [], at = (i, j) => { const a = i / n * Math.PI, b = j / m * 2 * Math.PI; return [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; }; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) p.push(...at(i, j), ...at(i + 1, j), ...at(i, j + 1), ...at(i, j + 1), ...at(i + 1, j), ...at(i + 1, j + 1)); return new Float32Array(p); }
// A day goes by in ten seconds, so they shuffle: a few steps, a mouthful, a few steps.
function flock(T, parts, shade) {
  const h = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); }, spot = (i, k) => { const a = k * .19 + i * 1.7; let x = [-20, -13, 14, 24, -28, 19, 11, -9][i] + 5.5 * Math.sin(a) + 2.6 * h(i, k), z = [6, 17, 14, 2, -7, 24, -11, 27][i] + 4.5 * Math.cos(a * 1.3) + 2.6 * h(i + 9, k); return [x, z]; };
  for (let i = 0; i < FLOCK; i++) {
    const c = T / 1.25 + i * .37, k = Math.floor(c), u = ease(0, .42, c - k), a = spot(i, k), b = spot(i, k + 1), o = spot(i, k - 1), y0 = Math.atan2(-(a[1] - o[1]), a[0] - o[0]), y1 = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), dy = Math.atan2(Math.sin(y1 - y0), Math.cos(y1 - y0)), yaw = y0 + dy * ease(0, .16, c - k), x = lerp(a[0], b[0], u), z = lerp(a[1], b[1], u), hop = Math.abs(Math.sin(u * Math.PI * 3)) * .07 * (u < 1 ? 1 : 0), graze = ease(.5, .62, c - k) * (1 - ease(.9, 1, c - k)) * (h(i, k + 5) > .25 ? 1 : 0), S = 1.0 + .14 * h(i, 3), s = Math.sin(yaw), q = Math.cos(yaw);
    SHEEP.forEach((p, j) => { let [px, py, pz, rx, ry, rz, w] = p; if (j >= 3 && j <= 5) { py -= graze * .62; px += graze * .10; } parts.set([x + (px * q + pz * s) * S, (py + hop) * S, z + (-px * s + pz * q) * S, yaw, rx * S, ry * S, rz * S, w], (i * SHEEP.length + j) * 8); }); shade.set([x, z, .80 * S, .74 * S], (6 + i) * 4);
  }
}

const starShader = () => program(`${HEAD}layout(location=0) in vec4 a; uniform mat4 uVP; uniform vec3 uEye; uniform vec2 uSid; uniform float uNight,uPx,uTime; out vec3 C;
void main(){ float ha=uSid.x-a.x, dec=a.y; float cd=cos(dec), sd=sin(dec), ch=cos(ha); const float sl=.8571, cl=.5151; vec3 D=vec3(cd*sin(ha), sd*sl+cd*ch*cl, sd*cl-cd*ch*sl); float m=a.z; float f=pow(10.,-.4*(m-1.2)); float tw=1.+.35*sin(uTime*(5.+fract(a.x*77.)*7.)+a.x*300.)*(1.-sat(D.y*1.6));
 float b=a.w; vec3 col=mix(vec3(.62,.75,1.),mix(vec3(1.,.97,.92),vec3(1.,.72,.42),sat((b-.6)/1.1)),sat((b+.2)/.8)); C=col*pow(f,.72)*tw*smoothstep(.02,.22,D.y)*uNight; gl_PointSize=uPx*clamp(1.6+1.5*pow(f,.3),1.6,5.); gl_Position=uVP*vec4(uEye+D*4000.,1); gl_Position.z=gl_Position.w*.99999; }`, `${HEAD}in vec3 C; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q); o=vec4(C*exp(-r*4.5)*(1.-smoothstep(.7,1.,r)),0); }`, 'stars');

// Shared by everything that draws a hole. a: x, y, step, size as 16-bit integers.
const HOLE = `layout(location=0) in uvec4 a; uniform mat4 uVP; uniform vec3 uL,uEye; uniform float uStep,uStep2,uPix; 
vec3 spot(out float w){ float s=float(a.z); w=max(0.,1.-abs(s-uStep))*float(a.w)/30000.; return vec3(float(a.x)/${KU}.-${UX},float(a.y)/${KV}.,${TH.toFixed(3)}); }
`;
const dotShader = () => program(`${HEAD}${HOLE} uniform float uSpread; out vec2 q; out float b; void main(){ float w; vec3 E=spot(w); q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; float D=E.y/max(uL.y,.02), r=.05+.0052*min(D,95.)*uSpread; vec2 d=normalize(uL.xy+1e-4); float st=min(1./max(abs(uL.z),.05),2.2); vec2 p=q*1.15*r; p=d*dot(p,d)*st+vec2(-d.y,d.x)*dot(p,vec2(-d.y,d.x)); b=w*min(1.,pow(.115/r,.8)); vec2 f=(E.xy+p-vec2(${FACE.x0},0.))/vec2(${FACE.w},${FACE.h}); gl_Position=w<=0.?vec4(2,2,2,1):vec4(f*2.-1.,0,1); }`, `${HEAD}in vec2 q; in float b; out vec4 o; void main(){ float r=length(q)*1.15; o=vec4(b*smoothstep(1.12,.72,r),0,0,1); }`, 'dots');
const pitShader = () => program(`${HEAD}${HOLE} uniform vec4 uBox; uniform float uPt,uEvery; void main(){ vec2 f=(vec2(float(a.x)/${KU}.-${UX},float(a.y)/${KV}.)-uBox.xy)/uBox.zw; gl_Position=mod(float(gl_VertexID),uEvery)>.5?vec4(2,2,2,1):vec4(f*2.-1.,0,1); gl_PointSize=uPt*(.8+.4*fract(float(gl_VertexID)*.618)); }`, `${HEAD}uniform float uInk; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; o=vec4(uInk*smoothstep(1.,.3,length(q)),0,0,1); }`, 'pits');
const glintShader = () => program(`${HEAD}${HOLE} uniform vec3 uX,uY; uniform float uGain,uHot; out vec2 q; out float b,h; void main(){ float w; vec3 E=spot(w); q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 V=E-uEye; float d=length(V); V/=d; h=exp((dot(V,uL)-1.)*55.); b=w*uGain*(1.+uHot*h); float r=max(.050+.022*w,uPix*d*1.15)*2.6*(1.+.6*h); vec3 K=E+(uX*q.x+uY*q.y)*r; gl_Position=uVP*vec4(K,1); vec4 n=uVP*vec4(K-V*.7,1); gl_Position.z=n.z/n.w*gl_Position.w; if(w<=.01) gl_Position=vec4(2,2,2,1); }`, `${HEAD}in vec2 q; in float b,h; out vec4 o; uniform vec3 uC; void main(){ float r=length(q); float k=smoothstep(.40,.20,r)*1.5+exp(-r*r*8.)*.42; k*=1.-smoothstep(.8,1.,r); o=vec4(uC*k*b,0); }`, 'glints');
const beamShader = () => program(`${HEAD}${HOLE} uniform float uFar,uThin,uGain; out vec3 q; out float b; out vec3 W; void main(){ float w; vec3 E=spot(w); if(uThin>1.&&mod(float(gl_InstanceID),uThin)>.5) w=0.; w*=uThin; float y=float(gl_VertexID>>1), s=float(gl_VertexID&1)*2.-1.; float D=min(E.y/max(uL.y,.02),uFar); vec3 A=E-uL*D*y; vec3 V=A-uEye; float d=length(V); vec3 side=normalize(cross(uL,V)); float r=mix(.05,.05+.0050*D,y), rp=max(r,uPix*d*.7); q=vec3(s,y,D); W=A; float near=smoothstep(1.,9.,d); b=w*uGain*pow(r/rp,.9)*(.12/(.05+r))*near; float c=dot(normalize(V),uL); float ph=.20+.55*pow(sat(c*.5+.5),6.)+1.9*pow(sat(c),24.); b*=ph; gl_Position=w<=.01?vec4(2,2,2,1):uVP*vec4(A+side*s*rp*1.3,1); }`, `${HEAD}in vec3 q; in float b; in vec3 W; out vec4 o; uniform vec3 uC; uniform float uTime; uniform sampler2D uNoise,uDepth; uniform vec2 uTx; void main(){ if(gl_FragCoord.z>texture(uDepth,gl_FragCoord.xy*uTx).r) discard; float x=1.-q.x*q.x; float t=q.y*q.z; float n=texture(uNoise,W.xz*.03+vec2(uTime*.01,W.y*.04)).r*.8+texture(uNoise,W.xz*.11+vec2(-uTime*.02,W.y*.13)).g*.6; float fog=mix(.55,1.35,smoothstep(.35,.95,n))*(.35+exp(-W.y*.16)*1.0); o=vec4(uC*b*x*x*fog*smoothstep(0.,.35,t)*mix(1.,.6,q.y),0); }`, 'beams');
const moteShader = () => program(`${HEAD}layout(location=0) in vec4 a; uniform mat4 uVP; ${WORLD} uniform vec3 uAt; uniform vec4 uMote; uniform float uPx; out vec4 C; 
void main(){ vec3 B=vec3(44.,18.,44.); float s=uTime*uMote.y; vec3 p=a.xyz*B+vec3(s*.9+sin(uTime*.7+a.w*40.)*.7,-uTime*uMote.x*(.7+.6*a.w)+sin(uTime*.5+a.w*70.)*.3*uMote.w,s*.3+cos(uTime*.6+a.w*90.)*.6); p=mod(p-uAt+B*.5,B)-B*.5+uAt; if(p.y<.05||a.w>uMote.z){ gl_Position=vec4(2,2,2,1); return; }
 vec2 v=lit(p); vec3 V=p-uEye; float d=length(V); V/=d; float c=dot(V,uL), ph=.25+2.5*pow(sat(c*.5+.5),8.); vec3 col=((uLc*v.x*.8+uGold*v.y*3.6)*ph+amb(0)*.5)/PI; float r=mix(.008,.028,uSnow)*(.6+a.w*.8), px=r/(uPix*d); C=vec4(col,1.)*min(1.,px*px*1.4+.02)*smoothstep(1.5,5.,d)*smoothstep(24.,14.,d); gl_PointSize=clamp(px*2.,1.6*uPx,14.*uPx); gl_Position=uVP*vec4(p,1); }`, `${HEAD}in vec4 C; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; o=vec4(C.rgb*smoothstep(1.,.2,length(q)),0); }`, 'motes');

// Haze between the eye and whatever is behind it, with the shadow of the stone cut out of it. Half size.
const hazeShader = () => pass(`${WORLD} uniform sampler2D uDepth; uniform mat4 uIVP; uniform float uFrame;
void main(){ float z=texture(uDepth,uv).r; vec4 w=uIVP*vec4(uv*2.-1.,z*2.-1.,1); vec3 P=w.xyz/w.w, V=P-uEye; float d=length(V); V/=d; float T=min(d,150.); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFrame*5.588,vec2(.06711056,.00583715)))); 
 float c=dot(V,uL), ph=.045+.16*pow(sat(c*.5+.5),5.)+1.1*pow(sat(c),18.)*.5; vec3 S=vec3(0); float tr=1.; float den0=mix(.0004,.0060,uHaze*uHaze); 
 for(int i=0;i<18;i++){ float f=(float(i)+j)/18., t=T*f*f*.6+T*f*.4, ds=T*(1.2*f+.4)/18.; vec3 p=uEye+V*t; float n=textureLod(uNoise,p.xz*.012+vec2(uTime*.006,p.y*.03),0.).r; float den=den0*exp(-max(p.y,0.)*mix(.05,.13,uHaze))*mix(.4,1.7,smoothstep(.3,.75,n)); vec2 v=vec2(1,0); if(uL.y>.004&&abs(uL.z)>.002){ float t0=-p.z/uL.z; if(t0>0.){ float r=.0047*t0+.1; v.x=1.-smoothstep(r,-r,sdf(p.xy+uL.xy*t0)); } } float st=exp(-den*ds); S+=tr*(1.-st)*(uLc*v.x*ph*5.+amb(3)*.42+amb(0)*.08); tr*=st; }
 o=vec4(S,tr); }`, 'haze');
const mixShader = () => pass(`uniform sampler2D uA,uB; uniform vec2 uTx; void main(){ vec3 c=texture(uA,uv).rgb; vec4 f=vec4(0); f+=texture(uB,uv+uTx*vec2(-.75,-.25)); f+=texture(uB,uv+uTx*vec2(.25,-.75)); f+=texture(uB,uv+uTx*vec2(.75,.25)); f+=texture(uB,uv+uTx*vec2(-.25,.75)); f*=.25; o=vec4(c*f.a+f.rgb,1); }`, 'mix');
const downShader = () => pass(`uniform sampler2D uA; uniform vec2 uTx; uniform float uFirst; vec3 s(vec2 d){ vec3 c=min(texture(uA,uv+d*uTx).rgb,vec3(900.)); return uFirst>.5?c/(1.+max(c.r,max(c.g,c.b))*.02):c; } void main(){ vec3 a=s(vec2(0))*.125; a+=(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125; a+=(s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,-2))+s(vec2(0,2)))*.0625; a+=(s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2)))*.03125; o=vec4(a,1); }`, 'down');
const upShader = () => pass(`uniform sampler2D uA; uniform vec2 uTx; uniform float uK; void main(){ vec3 a=vec3(0); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) a+=texture(uA,uv+vec2(i,j)*uTx).rgb*float((2-abs(i))*(2-abs(j))); o=vec4(a/16.*uK,1); }`, 'up');
const lastShader = () => pass(`uniform sampler2D uA,uB; uniform float uEV,uBloom,uFade,uFrame,uCool,uAsp; 
vec3 tone(vec3 x){ x=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return sat(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x); }
void main(){ vec3 c=texture(uA,uv).rgb, b=texture(uB,uv).rgb; c=mix(c,b,uBloom)*uEV; float L=dot(c,vec3(.2,.7,.1)); c=mix(c,L*vec3(.62,.86,1.42),uCool*(1.-smoothstep(.0,1.6,L)*.45)*(1.-smoothstep(0.,.22,(c.g-max(c.r,c.b*.92))/(L+.001)))); vec2 q=(uv-.5)*vec2(min(uAsp,1.4),1.); c*=1.-.55*dot(q,q); c=tone(c); c=pow(c,vec3(1./2.2)); float g=dot(c,vec3(.3,.6,.1)); c=mix(c,c*c*(3.-2.*c),.28); c*=mix(vec3(.94,.985,1.07),vec3(1.045,1.0,.93),smoothstep(.12,.75,g))*(1.-uCool*vec3(.10,.02,-.03)); 
 float n=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFrame*3.1,vec2(.06711056,.00583715)))); c+=(n-.5)*.018; o=vec4(c*uFade,1); }`, 'last');
const noiseShader = () => pass(`uint h(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v.x; }
float g(ivec2 p,int per,int c){ p=((p%per)+per)%per; return float(h(uvec3(p,c*131+per))>>8u)/16777215.; }
float vn(vec2 p,int per,int c){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(g(i,per,c),g(i+ivec2(1,0),per,c),f.x),mix(g(i+ivec2(0,1),per,c),g(i+ivec2(1,1),per,c),f.x),f.y); }
float fb(int c,int p0,int n,float k){ float a=1.,s=0.,w=0.; int p=p0; for(int i=0;i<n;i++){ s+=a*vn(uv*float(p),p,c); w+=a; a*=k; p*=2; } return sat((s/w-.5)*1.55+.5); }
void main(){ o=vec4(fb(1,4,7,.55),fb(2,4,7,.55),fb(3,8,6,.62),g(ivec2(gl_FragCoord.xy),512,9)); }`, 'noise');

// ── geometry ──
function stoneMesh(poly, th, middle, seed, rings = 40, segs = 200) {
  // the drawn outline, rounded off and roughened, filled with rings from the middle out, once for each side
  const n = poly.length, edge = t => { const x = t * n, i = Math.floor(x), f = x - i, p = j => poly[(i + j + n) % n], c = k => { const a = p(-1)[k], b = p(0)[k], d = p(1)[k], e = p(2)[k]; return b + .5 * f * (d - a + f * (2 * a - 5 * b + 4 * d - e + f * (3 * (b - d) + e - a))) * .8 + (d - b) * f * .2; }; return [c(0), c(1)]; };
  const big = th > 1, r = rng(seed), W = Array.from({ length: 6 }, () => [r() * 6.28, r() * 6.28, r()]), rough = (x, y, z) => { let v = 0; for (let i = 0; i < 6; i++) { const k = .22 * 1.75 ** i; v += Math.sin(x * k * (1 + W[i][2]) + W[i][0] + 1.7 * Math.sin(y * k * .8 + W[i][1])) * Math.sin(y * k * (1.3 + W[i][2] * .5) + z * .5 + W[i][1]) / 1.6 ** i; } return v; };
  const pos = [], idx = [], c = middle, wear = big ? .13 : .07;
  for (const s of [1, -1]) for (let j = 0; j <= rings; j++) for (let i = 0; i < segs; i++) {
    const u = j / rings, k = 1 - Math.pow(1 - u, 1.7), e = edge(i / segs), sq = Math.pow(1 - Math.pow(k, 26), .5), x = c[0] + (e[0] - c[0]) * k, y = c[1] + (e[1] - c[1]) * k, q = rough(x, y, s * 3), step = s < 0 ? .25 * Math.tanh(3 * Math.sin(y * .55 + x * .12)) : .04 * Math.tanh(4 * Math.sin(y * .7 + x * .2));
    pos.push(x + q * wear * k ** 8, y + q * wear * k ** 8, s * (th * (.10 + .90 * sq)) + (s > 0 ? q * (big ? .05 : .06) : q * .10 - step * (big ? 1 : .3)) * sq);
  }
  const at = (s, j, i) => (s ? (rings + 1) * segs : 0) + j * segs + i % segs;
  for (let s = 0; s < 2; s++) for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) { const a = at(s, j, i), b = at(s, j, i + 1), d = at(s, j + 1, i), e = at(s, j + 1, i + 1); if (s) idx.push(a, d, b, b, d, e); else idx.push(a, b, d, b, e, d); }
  for (let i = 0; i < segs; i++) { const a = at(0, rings, i), b = at(0, rings, i + 1), d = at(1, rings, i), e = at(1, rings, i + 1); idx.push(a, b, d, b, e, d); }
  const P = new Float32Array(pos), N = new Float32Array(P.length); let vol = 0;
  for (let t = 0; t < idx.length; t += 3) { const [a, b, d] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[d] - P[a], P[d + 1] - P[a + 1], P[d + 2] - P[a + 2]], m = V.cross(u, v); const lim = th * .7; if (P[a + 2] > lim && P[b + 2] > lim && P[d + 2] > lim) vol += m[2]; for (const q of [a, b, d]) { N[q] += m[0]; N[q + 1] += m[1]; N[q + 2] += m[2]; } }
  if (vol < 0) for (let i = 0; i < N.length; i++) N[i] = -N[i];
  return { P, N, I: new Uint32Array(idx) };
}
// The smaller stones of the ring: narrow slabs, broken off at a slant.
function smallStone(w, h, seed) { const r = rng(seed), j = () => (r() - .5) * .22 * w, s = r() < .5 ? -1 : 1, lean = (r() - .5) * .10 * h, L = [], R = []; for (const y of [-.12, .15, .4, .62, .8]) { L.push([-w * (1 - y * .18) + lean * y + j(), y * h]); R.push([w * (1.02 - y * .12) + lean * y + j(), y * h]); } const p = [...L, [-w * .72 + lean + j(), h * (s > 0 ? .99 : .80)], [-w * .1 + lean + j(), h * (s > 0 ? .95 : .92)], [w * .6 + lean + j(), h * (s > 0 ? .82 : 1)], ...R.reverse()]; return stoneMesh(p, w * .34, [lean * .4, h * .45], seed + 50, 14, 72); }
const outlineField = () => { const d = new Float32Array(SDF.nx * SDF.ny); for (let j = 0; j < SDF.ny; j++) for (let i = 0; i < SDF.nx; i++) d[j * SDF.nx + i] = outline(SDF.x0 + (i + .5) / SDF.nx * SDF.w, SDF.y0 + (j + .5) / SDF.ny * SDF.h); return d; };
function grassField(n) { // thickest where the shadow falls and the camera stands
  const r = rng(12), a = new Float32Array(n * 4); for (let i = 0; i < n; i++) { let x, z; const k = r(); if (k < .62) { x = (r() + r() - 1) * 38; z = 13 + (r() + r() - 1) * 46; } else { x = (r() - .5) * 170; z = -74 + r() * 122; } a.set([x, z, r(), r()], i * 4); }
  // nearest the camera first, so what is behind them is never shaded
  const o = Uint32Array.from({ length: n }, (_, i) => i), k = i => Math.hypot(a[i * 4], a[i * 4 + 1] - 42); o.sort((i, j) => k(i) - k(j)); const b = new Float32Array(n * 4); o.forEach((i, j) => b.set(a.subarray(i * 4, i * 4 + 4), j * 4)); return b;
}
