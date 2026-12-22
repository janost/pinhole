'use strict';
/* Lighting shared by ground, props and cloth, then the ground itself. */

const LIGHT = `
uniform sampler2D uShadow,uShadowCol;   // the dancer and the lot, seen from the sun; cloth tints its shadow
uniform sampler2D uHgt0,uHgt1;          // cached heights, +-90 m and +-1500 m
float hAt(vec2 p){float m=max(abs(p.x),abs(p.y));return m<88.?textureLod(uHgt0,p/180.+.5,0.).r:textureLod(uHgt1,p/3000.+.5,0.).r;}
vec3 mapShadow(vec3 wp,float bias){
  if(shadowOn<=0.)return vec3(1);
  vec4 q=sunProj*vec4(wp,1.);vec3 s=q.xyz*.5+.5;
  if(s.x<.005||s.y<.005||s.x>.995||s.y>.995||s.z>1.)return vec3(1);
  float rot=h21(gl_FragCoord.xy)*6.28;vec2 a=vec2(cos(rot),sin(rot))*(1.3/1024.);vec2 b=vec2(-a.y,a.x);
  vec3 r=vec3(0);
  for(int i=0;i<4;i++){vec2 o=i==0?a:i==1?b:i==2?-a:-b;o*=(i&1)==1?1.6:.8;
    float d=textureLod(uShadow,s.xy+o,0.).r;r+=s.z-bias<=d?vec3(1):textureLod(uShadowCol,s.xy+o,0.).rgb;}
  return mix(vec3(1),r*.25,shadowOn);}
float landShadow(vec3 wp){
  if(sunDir.y>.9)return 1.;
  float t=.6,s=1.;vec3 l=sunDir;
  float jit=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));t*=.93+.14*jit;
  for(int i=0;i<19;i++){vec3 q=wp+l*t;float d=q.y-hAt(q.xz)+.05+t*.006;s=min(s,.5+.5*d/(t*.075+.02));if(s<0.)break;t*=1.44;if(t>700.)break;}
  return smoothstep(0.,1.,max(s,0.));}
float cloudShade(vec3 wp){
  if(cloudShadow<=0.)return 1.;
  vec2 p=wp.xz+sunDir.xz/max(sunDir.y,.15)*900.;vec2 q=p/3000.*.55+vec2(cloudT*.9,cloudT*.22)*.02;
  float b=texture(uNoise,q).r*.62+texture(uNoise,q*2.9).g*.28+.07;float cov=mix(.74,.36,clouds);
  return 1.-cloudShadow*.78*smoothstep(cov-.04,cov+.16,b);}
float causticNet(vec2 q,float sharp){           // two drifting cell nets, bent by a slow swell
  q+=(texture(uNoise,q*.011+time*.004).rg-.5)*9.;
  float a=texture(uNoise,q*.043+time*.011).b,b=texture(uNoise,R2*q*.057-time*.009+.4).b,c=texture(uNoise,q*.020-time*.003).g;
  float l=pow(sat(1.-a*3.2),3.)+pow(sat(1.-b*3.2),3.)+2.2*pow(sat(1.-(a+b)*1.7),3.);
  return .55+mix(.55,l,sharp)*(.5+1.9*smoothstep(.35,.7,c));}
float lotPools(vec2 p){float s=0.;for(int i=0;i<4;i++){vec2 c=vec2(i%2==0?-1.:1.,1.)*(i<2?vec2(14.,-17.3):vec2(12.5,3.5));vec2 d=p-c;s+=1./(1.+dot(d,d)*.030);}return s;}
vec3 lampLight(vec3 wp,vec3 n){vec3 l=lampPos-wp;float d2=dot(l,l);return vec3(1.,.80,.56)*lamp*sat(dot(n,l)/sqrt(d2)*.8+.2)/(d2+.25);}
`;

const STRATA = `
vec3 strata(vec3 wp){
  float y=wp.y+7.*(texture(uNoise,wp.xz*.0013).r-.5)*2.+.7*(texture(uNoise,wp.xz*.021+wp.y*.01).g-.5);
  float a=vn(vec2(y*.085,1.5)),b=vn(vec2(y*.42,7.5)),c=vn(vec2(y*2.1,3.5)),d=vn(vec2(y*7.,9.5));
  vec3 k=mix(vec3(.70,.30,.135),vec3(.83,.55,.30),smoothstep(.25,.75,a));
  k=mix(k,vec3(.50,.155,.085),smoothstep(.60,.72,b)*.85);
  k=mix(k,vec3(.90,.79,.62),smoothstep(.68,.78,vn(vec2(y*.19,21.5)))*.85);
  k=mix(k,vec3(.47,.29,.31),smoothstep(.74,.82,vn(vec2(y*.27,33.5)))*.7);
  k*=.80+.34*c;k*=.90+.2*d;
  return k*(.86+.28*texture(uNoise,vec2(wp.x+wp.z,wp.y*3.)*.11).r);}
`;

SHADERS.heightFS = COMMON + HEIGHT + `in vec2 uv;out vec4 o;uniform float uExt;void main(){o=vec4(H((uv-.5)*2.*uExt),0.,0.,1.);}`;

SHADERS.groundVS = COMMON + HEIGHT + `
layout(location=0) in vec2 g;uniform vec4 uGrid;   // yaw, half angle, near radius, far radius
out vec3 wp,vnrm;
void main(){
  float a=uGrid.x+(g.x-.5)*2.*uGrid.y,r=uGrid.z*exp(g.y*log(uGrid.w/uGrid.z));
  vec2 p=camPos.xz+vec2(sin(a),-cos(a))*r;
  float h=H(p);wp=vec3(p.x,h,p.y);vnrm=vec3(0,1,0);
  if(canyon>0.){float e=max(.15,r*.006);vnrm=normalize(vec3(h-H(p+vec2(e,0)),e,h-H(p+vec2(0,e))));}
  gl_Position=viewProj*vec4(wp,1.);}`;

SHADERS.groundFS = COMMON + HEIGHT + LIGHT + STRATA + `
in vec3 wp,vnrm;out vec4 o;uniform sampler2D uRefl;
float stripe(float x,float w,float aa){return smoothstep(w+aa,w-aa,abs(x));}
vec3 T3(vec2 p){return texture(uNoise,p).rga;}
void main(){
  vec2 p=wp.xz;vec3 V=camPos-wp;float dist=length(V);V/=dist;
  vec3 n;
  if(canyon>0.){                                                // rock: cheaper, and facets suit it
    vec3 fc=normalize(cross(dFdx(wp),dFdy(wp)));if(fc.y<0.)fc=-fc;n=normalize(mix(normalize(vnrm),fc,.45));
  }else{float e=max(.03,dist*.0013),h0=H(p);n=normalize(vec3(h0-H(p+vec2(e,0)),e,h0-H(p+vec2(0,e))));}
  vec3 gn=n;float steep=1.-n.y;
  float near=exp(-dist*.035);
  vec3 tA=T3(p*.021),tB=T3(p*.17),tC=T3(p*1.1);
  vec3 alb=vec3(.10,.075,.05)*(.7+.6*tA.x);                     // bare soil
  float rough=1.,spec=.02,wetness=0.;vec3 emit=vec3(0);vec3 bump=vec3(0);
  float base=1.-sat(sand+snow+bed+canyon*4.+salt);
  if(grassy>0.){
    float s=season;                                             // 0 spring, 1 summer, 2 autumn, 3 winter
    vec3 g=mix(vec3(.085,.15,.022),vec3(.07,.115,.02),sat(s));g=mix(g,vec3(.20,.125,.03),sat(s-1.)*sat(3.4-s));
    vec2 lc=p*4.7+tC.xy*.7;vec2 li=floor(lc);vec2 lr=h22(li);float leaf=smoothstep(.42,.34,length((fract(lc)-.5-.2*(lr-.5))*vec2(1.,1.5)))*step(.25,lr.x);
    vec3 lcol=mix(vec3(.55,.20,.02),vec3(.36,.05,.015),lr.y);lcol=mix(lcol,vec3(.62,.42,.05),step(.75,fract(lr.x*7.)));
    vec3 lit=g*(.55+.9*tB.x)*(.55+.9*tC.z);
    float fallen=smoothstep(1.7,2.3,s)*smoothstep(4.,3.5,s);
    lit=mix(lit,mix(vec3(.30,.115,.025)*(.6+.8*tB.y),lcol*(.55+.8*lr.x),leaf*exp(-dist*.02)),fallen*(.55+.4*tA.x));
    alb=mix(alb,lit,grassy*smoothstep(.25,.5,tA.y+grassy*.4));
    bump.xz+=(vec2(tC.x,tC.y)-.5)*.9*grassy*near;}
  if(lot>0.){                                                   // asphalt with painted stalls and rain on it
    float edge=1.-smoothstep(58.,62.,max(abs(p.x),abs(p.y+14.)*1.15));
    float cr=smoothstep(.07,.015,texture(uNoise,p*.045+.02*tB.xy).b)*smoothstep(.35,.65,tA.x+decay*.5);
    vec3 as=vec3(.040,.042,.046)*(.75+.5*tC.z)*(.8+.5*tA.y);
    float aa=.012+dist*.0016;float pn=0.;
    float zz=p.y;float sx=mod(p.x+1.4,2.8)-1.4;
    float rowA=step(-15.2,zz)*step(zz,-10.)+step(-24.6,zz)*step(zz,-19.4);
    pn=stripe(sx,.055,aa)*rowA*step(abs(p.x),30.);
    pn=max(pn,stripe(zz+15.2,.055,aa)*step(abs(p.x),30.));
    float ar=0.;                                                // a no-parking box around the blower
    vec2 bx=abs(p-vec2(0,.0));float bd=max(bx.x,bx.y);if(bd<1.62){ar=stripe(bd-1.5,.06,aa);ar=max(ar,stripe(mod(p.x+p.y,.52)-.26,.075,aa)*step(bd,1.5)*step(1.0,bd));}
    float wear=smoothstep(.25,.55,tB.x+.25*tC.z-decay*.35);
    as=mix(as,vec3(.72,.70,.62),pn*wear*.85);as=mix(as,vec3(.85,.55,.04),ar*wear);
    as=mix(as,vec3(.012),cr*.8);
    float weeds=smoothstep(.62,.40,tB.y+.25*(1.-cr))*decay;
    as=mix(as,vec3(.09,.13,.03)*(.6+tC.z),weeds);
    float a=lot*edge*(1.-smoothstep(.2,.9,decay)*smoothstep(.35,.6,tA.x+decay*.3));
    alb=mix(alb,as,a);
    float pud=smoothstep(.50,.40,tA.x*.8+tB.y*.22-.02);
    wetness=wet*a*mix(.55,1.,pud);rough=mix(.42,.02,pud*wet);
    bump.xz+=(vec2(tC.x,tC.y)-.5)*.16*(1.-pud)*a;
    spec=mix(spec,.04,a);}
  float sparkle=0.;
  if(snow>0.){float k=sat(snow*1.6-1.3*(1.-.85*ice)*smoothstep(.35,.8,steep)-.35*(1.-tA.x)+ice*.4)*smoothstep(0.,.3,snow);
    alb=mix(alb,vec3(.86,.90,.96),k);rough=mix(rough,.7,k);wetness*=1.-k;
    sparkle=k*pow(texture(uNoise,p*3.1+V.xz*.35).a,60.)*near*6.;bump.xz=mix(bump.xz,(tB.xy-.5)*.25,k);}
  if(ice>0.){float k=ice*sat(smoothstep(.2,.6,steep)+smoothstep(.8,2.,wp.y)*.8);
    float v=texture(uNoise,vec2(p.x*.03,wp.y*.012)).r,v2=texture(uNoise,vec2(p.x*.11,wp.y*.05)).g,cr=smoothstep(.12,.0,texture(uNoise,vec2(p.x*.018,wp.y*.03+p.y*.01)).b);
    float flute=texture(uNoise,vec2(p.x*.16+v*.4,wp.y*.010)).r,band=texture(uNoise,vec2(p.x*.004,wp.y*.09+v*.25)).g;
    vec3 ic=mix(vec3(.10,.42,.72),vec3(.74,.90,1.),smoothstep(.36,.66,flute*.55+v2*.2+band*.35));
    ic=mix(ic,vec3(.02,.17,.42),smoothstep(.40,.28,flute)*.75);ic=mix(ic,vec3(.16,.15,.15),smoothstep(.64,.70,band)*.45);
    float face=max(smoothstep(.2,.5,steep),smoothstep(.8,2.,wp.y)*smoothstep(24.,19.,wp.y));
    alb=mix(alb,ic,k*mix(.25,1.,face));spec=mix(spec,.05,k);rough=mix(rough,.25,k*.7);
    emit+=k*face*mix(vec3(.01,.16,.36),vec3(.06,.30,.40),flute)*(.25+1.2*flute)*(dot(ambUp,vec3(.8))+.03);bump.x+=(flute-.5)*1.6*k*face;}
  if(sand>0.){float k=sat(sand*1.7-.7*(1.-tA.x));
    float r1=sin(dot(R2*p,vec2(.4,7.5))+tA.x*22.+tB.y*2.5),r2=cos(dot(R2*p,vec2(.4,7.5))+tA.x*22.+tB.y*2.5);
    vec3 sd=mix(vec3(.80,.50,.235),vec3(.90,.66,.38),tA.y)*(.90+.14*tC.z);
    alb=mix(alb,sd,k);bump=mix(bump,vec3(.02,0.,.20)*r2*sat(near*1.7)*(1.-steep*1.6),k);alb*=1.+.05*r1*k*near;rough=mix(rough,1.,k);wetness*=1.-k;
    sparkle+=k*pow(tC.z,40.)*near*.8;}
  if(bed>0.){vec3 sd=mix(vec3(.42,.38,.26),vec3(.20,.22,.14),smoothstep(.4,.65,tA.x))*(.8+.35*tC.z);
    float rk=smoothstep(.18,.5,steep);sd=mix(sd,mix(vec3(.17,.12,.10),vec3(.36,.13,.17),tB.y),rk);
    sd=mix(sd,vec3(.62,.20,.12),rk*smoothstep(.6,.75,tC.x));
    alb=mix(alb,sd,bed);bump=mix(bump,vec3((tB.xy-.5)*.5,0.).xzy,bed);wetness*=1.-bed;}
  if(salt>0.){vec2 g=texture(uNoise,p*.0085+(tB.xy-.5)*.006).bb;
    float rid=smoothstep(.10,.015,g.x);vec3 s=vec3(.80,.77,.74)*(.88+.2*tB.x);s=mix(s,vec3(.95,.93,.9),rid);
    alb=mix(alb,s,salt);wetness=mix(wetness,mirror*(1.-rid*.5*(1.-mirror)),salt);rough=mix(rough,.015,salt);bump*=1.-salt;}
  if(canyon>0.){
    vec3 st=strata(wp);float k=smoothstep(.0,.10,canyon);
    float scree=smoothstep(.55,.25,steep)*smoothstep(-4.,-16.,wp.y);
    st=mix(st,vec3(.66,.36,.20)*(.75+.5*tA.y),scree*.75);
    float vs=texture(uNoise,vec2(p.x+p.y*.7,wp.y*.12)*.05).r;st*=mix(1.,.62+.65*vs,smoothstep(.4,.8,steep));
    st*=mix(vec3(1),vec3(.35,.10,.05),smoothstep(.55,.75,texture(uNoise,vec2(p.x-p.y,wp.y*.05)*.02).g)*.55*smoothstep(.5,.8,steep));
    alb=mix(alb,st,k);rough=mix(rough,1.,k);wetness*=1.-k;spec=mix(spec,.02,k);
    bump=mix(bump,vec3((T3(vec2(p.x+wp.y,p.y-wp.y)*.13).xy-.5)*.8,0.).xzy,k);}
  if(charr>0.){alb=mix(alb,vec3(.030,.026,.025)+alb*.10,charr);}
  if(heat>0.){
    float c1=texture(uNoise,p*.0062+(tA.xy-.5)*.05).b,c2=texture(uNoise,p*.031+(tB.xy-.5)*.03).b;
    float crack=smoothstep(.12,.0,c1)+.6*smoothstep(.09,.0,c2)*smoothstep(.6,.2,c1);
    float isl=lavaY>-900.?smoothstep(lavaY+1.2,lavaY+.1,wp.y):0.;
    float fl=texture(uNoise,p*.006+vec2(time*.004,time*.002)+(texture(uNoise,p*.013-time*.003).rg-.5)*.22).r;
    float crust=smoothstep(.43,.60,fl+.12*(texture(uNoise,p*.05+time*.004).g-.5));
    vec3 lav=mix(vec3(9.,2.1,.22),vec3(.32,.022,.004),crust);
    lav+=vec3(5.,.8,.06)*smoothstep(.10,.0,abs(fl-.44));
    emit+=heat*(1.-isl)*vec3(5.5,.75,.06)*crack*(.35+.65*smoothstep(0.,-120.,wp.y));
    emit+=isl*lav*heat;alb*=1.-isl;
    emit+=heat*vec3(1.4,.16,.02)*exp(-max(0.,wp.y-lavaY)*.045)*.35*(1.-isl)*step(-900.,lavaY);}
  if(canyon>0.){float fl=smoothstep(.22,.06,steep);vec3 tD=T3(p*3.7);vec2 pc=p*2.3+tC.xy;vec2 pi=floor(pc);vec2 pr=h22(pi);float peb=smoothstep(.30,.22,length(fract(pc)-.5-.3*(pr-.5))/(.35+.65*pr.y))*step(.45,pr.x)*near;
    alb=mix(alb,vec3(.62,.31,.155)*(.78+.44*tA.y)*(.80+.4*tB.x)*mix(1.,.62+.76*tC.y,near)*mix(1.,.72+.56*tD.x,near),fl*smoothstep(0.,.1,canyon)*(1.-charr));
    alb=mix(alb,mix(vec3(.40,.17,.08),vec3(.72,.55,.38),pr.y),peb*fl*.8*(1.-charr));}
  // light
  n=normalize(n+bump*vec3(1,0,1));
  if(wetness>.5)n=normalize(mix(n,gn,sat(wetness*1.2)));
  float nl=sat(dot(n,sunDir)),gnl=smoothstep(-.02,.10,dot(gn,sunDir));
  vec3 sh=vec3(1);
  if(nl>0.||wetness>0.){sh=mapShadow(wp+gn*.02,.0016);if(dune+ice+canyon+soil>0.)sh*=landShadow(wp+gn*(.06+dist*.002));sh*=cloudShade(wp);}
  float ao=1.;if(canyon>0.)ao=mix(1.,.45+.55*smoothstep(-215.,10.,wp.y),canyon);
  float contact=1.-.55*exp(-max(0.,length(p)-.42)*2.6)*(1.-canyon*0.);ao*=contact;
  float caus=1.;
  if(caustic>0.){vec2 cq=p+sunDir.xz*(seaY-wp.y)*.5;caus=mix(1.,causticNet(cq,exp(-dist*.030)),caustic);}
  vec3 direct=sunCol*sh*nl*gnl*caus;
  if(sand>0.)direct*=1.+.25*sand;
  vec3 col=alb*(direct/PI*1.0+skyDiffuse(n)*ao+lampLight(wp,n));
  col+=alb*sunCol*.035*ao*(1.-nl);                              // light bounced off neighbouring ground
  col+=sparkle*sunCol*sh*.25+sparkle*ambUp*.2;
  if(lotLit>0.)col+=alb*vec3(1.,.74,.42)*lotLit*lotPools(p)*1.5;
  if(wetness>.001){
    vec3 rn=normalize(gn+vec3(bump.x,0.,bump.z)*.5*rough*2.);
    float fr=mix(.02,1.,pow(1.-sat(dot(V,vec3(0,1,0))),5.));fr=mix(fr,1.,.0);
    vec2 su=gl_FragCoord.xy/res;vec2 off=(rn.xz)*vec2(.09,.22)*(near+.15)+(tC.xy-.5)*.018*rough*2.;
    vec3 rf=textureLod(uRefl,su+off,rough*6.5).rgb;
    float k=wetness*sat(fr*1.35+.05);
    col*=1.-.45*wetness*(1.-salt*.55);
    col=mix(col,rf*vec3(.96,.97,1.),k);
  }else if(spec>.03){vec3 hv=normalize(V+sunDir);col+=sunCol*sh*spec*pow(sat(dot(n,hv)),mix(180.,12.,rough))*3.*nl;}
  col+=emit;
  if(reflPass>.5&&wp.y<0.)discard;
  o=vec4(aerial(col,wp),1.);}`;

/* Cloth. Position comes from the simulation texture through a bicubic spline, so a coarse net reads as smooth nylon. */
const CLOTH_VS = `
layout(location=0) in vec2 g;
uniform sampler2D uPos;uniform vec4 uTube;  // rings, segments, row offset, is-arm
vec4 P(int s,int r){int S=int(uTube.y),R=int(uTube.x);s=((s%S)+S)%S;
  if(r<0)return 2.*texelFetch(uPos,ivec2(s,int(uTube.z)),0)-texelFetch(uPos,ivec2(s,int(uTube.z)-r),0);
  if(r>=R)return 2.*texelFetch(uPos,ivec2(s,int(uTube.z)+R-1),0)-texelFetch(uPos,ivec2(s,int(uTube.z)+2*R-2-r),0);
  return texelFetch(uPos,ivec2(s,int(uTube.z)+r),0);}
vec4 cw(float t){float a=1.-t;return vec4(a*a*a,3.*t*t*t-6.*t*t+4.,3.*a*a*a-6.*a*a+4.,t*t*t)/6.;}
vec4 cd(float t){float a=1.-t;return vec4(-a*a,3.*t*t-4.*t,-3.*a*a+4.*a,t*t)*.5;}
void cloth(out vec3 pos,out vec3 du,out vec3 dv,out float pr){
  float fs=g.x*uTube.y,fr=g.y*(uTube.x-1.);int s=int(floor(fs)),r=min(int(floor(fr)),int(uTube.x)-2);
  vec4 a=cw(fs-float(s)),b=cw(fr-float(r)),da=cd(fs-float(s)),db=cd(fr-float(r));
  vec4 q=vec4(0);du=vec3(0);dv=vec3(0);
  for(int j=0;j<4;j++){vec4 ro=vec4(0);vec3 rd=vec3(0);
    for(int i=0;i<4;i++){vec4 t=P(s+i-1,r+j-1);ro+=t*a[i];rd+=t.xyz*da[i];}
    q+=ro*b[j];du+=rd*b[j];dv+=ro.xyz*db[j];}
  // a cubic B-spline shrinks tubes a little; push back out
  pos=q.xyz;pr=q.w;}
`;
SHADERS.clothVS = COMMON + CLOTH_VS + `out vec3 wp,nn,tu;out vec2 uv;out vec3 st;uniform vec2 uRest;
void main(){vec3 p,du,dv;float pr;cloth(p,du,dv,pr);vec3 c=cross(du,dv);
  nn=c/max(length(c),1e-6);tu=normalize(dv+1e-6);p+=nn*.018;
  wp=p;uv=g;st=vec3(length(du)/uRest.x,length(dv)/uRest.y,pr);
  if(reflPass>.5)p.y=-p.y;
  gl_Position=viewProj*vec4(p,1.);}`;
SHADERS.clothShadowVS = COMMON + CLOTH_VS + `void main(){vec3 p,du,dv;float pr;cloth(p,du,dv,pr);gl_Position=sunProj*vec4(p,1.);}`;
SHADERS.shadowFS = `uniform vec4 uCol;out vec4 o;void main(){o=uCol;}`;

const NYLON = `
vec3 nylon(vec3 wp,vec3 N,vec3 V,vec3 tint,float open,float ao,vec3 sh,float wrinkle){
  float nl=dot(N,sunDir),fl=sat(nl),bk=sat(-nl);
  float under=1.;
  vec3 t1=pow(tint,vec3(.8)),t2=tint*tint*1.15+tint*.06;
  vec3 sunL=sunCol*sh;
  if(sea>0.){float d=max(0.,seaY-wp.y);sunL*=exp(-vec3(.12,.035,.03)*d*.22*sea);
    sunL*=mix(1.,.55+.55*causticNet(wp.xz+wp.y*.6+N.xz*.25,1.),caustic);}
  vec3 col=tint*(sunL*fl/PI+skyDiffuse(N)*ao);
  // sun through the far wall, scattered inside, out through this one
  float through=(.30+.70*bk)*(1.-.5*fl);
  col+=t2*sunL*through*.36*mix(.45,1.,open);
  col+=t1*sunL*bk*.10;
  col+=t2*(ambUp+ambDn)*.20;
  // lamp at the blower lights him from within and grazes the outside
  float up=max(0.,wp.y);
  col+=t1*vec3(1.,.72,.42)*lamp*(.42*exp(-up*.50)+.115*exp(-up*.13))*mix(.4,1.,open);
  col+=tint*lampLight(wp,N)*.35;
  if(lotLit>0.)col+=(tint*(.35+.4*sat(N.y+.5))+t2*.35)*vec3(1.,.74,.42)*lotLit*lotPools(wp.xz)*.55;
  vec3 h=normalize(V+sunDir);float nh=sat(dot(N,h)),nv=sat(dot(N,V));
  float fr=.045+.75*pow(1.-nv,5.);
  col+=sunL*fr*(pow(nh,46.)*1.0+pow(nh,9.)*.10)*step(0.,nl);
  vec3 rd=reflect(-V,N);rd.y=abs(rd.y)*.9+.05;col+=textureLod(uSky,skyUV(rd),2.5).rgb*fr*.42*ao;
  if(giantR>.1){float g=sat(dot(N,giantDir)*.5+.5);col+=tint*vec3(3.,.5,.06)*giantGlow*g*g*.12;}
  return col*(1.+.55*sea);}
`;
SHADERS.clothFS = COMMON + LIGHT + NYLON + `
in vec3 wp,nn,tu;in vec2 uv;in vec3 st;out vec4 o;uniform sampler2D uFace;uniform vec4 uTube;uniform float uLen;
void main(){
  if(reflPass>.5&&wp.y<.0)discard;
  vec3 V=normalize(camPos-wp);vec3 N=normalize(nn);bool back=!gl_FrontFacing;if(reflPass>.5)back=!back;
  vec3 T=normalize(tu-N*dot(N,tu)),B=cross(N,T);
  // wrinkles appear where the cloth is shorter than it was cut
  float sv=sat((1.-st.y)*2.6),su=sat((1.-st.x)*3.2);
  float arm=uTube.w;vec2 m=vec2(uv.x*(arm>.5?.97:2.7),uv.y*uLen);
  vec2 q=m*vec2(.23,1.15)+.3*arm;vec2 q2=m*vec2(1.5,.16);
  float e=.012;
  float w0=texture(uNoise,q).r+.5*texture(uNoise,q*2.7).g,w1=texture(uNoise,q+vec2(0,e)).r+.5*texture(uNoise,(q+vec2(0,e))*2.7).g;
  float x0=texture(uNoise,q2).g,x1=texture(uNoise,q2+vec2(e,0)).g;
  float flut=.16+.25*sat(1.-st.z*1.2);
  float a=(w1-w0)/e*(sv*.12+flut*.045),b=(x1-x0)/e*(su*.10+flut*.05);
  N=normalize(N+T*a*.9+B*b*.9);
  if(back)N=-N;
  vec3 tint=dcol;
  float seam=smoothstep(.006,.0,abs(fract(uv.x*2.)-.5)*.5);
  float hem=smoothstep(.985,.99,uv.y)+(arm>.5?0.:smoothstep(.012,.006,uv.y));
  float weave=.94+.06*step(.5,fract(m.x*22.))*step(.5,fract(m.y*22.));
  float grid=max(smoothstep(.045,.0,abs(fract(m.x*9.)-.5)),smoothstep(.045,.0,abs(fract(m.y*9.)-.5)))*exp(-length(camPos-wp)*.09);
  vec4 face=vec4(0);
  if(arm<.5){vec2 fu=vec2((uv.x-.5)/.52+.5,(uv.y-.735)/.215);
    if(fu.x>0.&&fu.x<1.&&fu.y>0.&&fu.y<1.)face=texture(uFace,fu);
    tint=mix(tint,face.rgb/max(face.a,.001),face.a);
  }else tint=mix(tint,hcol,smoothstep(.80,.805,uv.y));
  tint=mix(tint,vec3(dot(tint,vec3(.4)))*vec3(1.05,1.,.92)+.12,dfade);
  tint*=1.-.22*seam-.15*hem;tint*=weave;tint*=1.-.06*grid;
  float open=smoothstep(.02,.35,st.z);
  float ao=(.55+.45*smoothstep(0.,2.4,wp.y+.4))*(.78+.22*open)*(1.-.35*sv);
  vec3 sh=vec3(1);
  if(shadowOn>0.){sh=mapShadow(wp+nn*(back?-1.:1.)*.05+sunDir*.06,.004);sh=mix(vec3(1),max(sh,vec3(.38)),.85);}
  vec3 col=nylon(wp,N,V,tint,open,ao,sh,a);
  if(back)col*=.62;
  o=vec4(aerial(col,wp),1.);}`;

/* Hair and fingers: chains drawn as ribbons. a = (chain, node, side) */
SHADERS.ribbonVS = COMMON + `layout(location=0) in vec3 a;uniform sampler2D uPos;uniform vec4 uRib;  // row, nodes per chain, width, phase
out vec3 wp,nn;out float v;out float id;uniform float uShadowPass;
vec3 Q(int k,int j){return texelFetch(uPos,ivec2(k*int(uRib.y)+clamp(j,0,int(uRib.y)-1),int(uRib.x)),0).xyz;}
void main(){int k=int(a.x),j=int(a.y);vec3 p=Q(k,j),t=normalize(Q(k,j+1)-Q(k,j-1)+1e-5);
  float tw=a.x*2.4+a.y*.33+sin(time*3.+a.x)*.5;vec3 r=normalize(vec3(cos(tw),.1,sin(tw)));vec3 s=normalize(r-t*dot(r,t));
  nn=cross(s,t);v=a.y/(uRib.y-1.);id=a.x;p+=s*a.z*uRib.z*(1.-.45*v);wp=p;
  if(reflPass>.5)p.y=-p.y;
  gl_Position=(uShadowPass>.5?sunProj:viewProj)*vec4(p,1.);}`;
SHADERS.ribbonFS = COMMON + LIGHT + NYLON + `in vec3 wp,nn;in float v,id;out vec4 o;uniform float uAlt;
void main(){vec3 V=normalize(camPos-wp),N=normalize(nn);if(dot(N,V)<0.)N=-N;
  vec3 tint=mix(hcol,uAlt>.5?hcol:mix(dcol,vec3(.92),.75),step(.5,fract(id*.5)));
  float nl=dot(N,sunDir);vec3 col=nylon(wp,N,V,tint,1.,.9,vec3(1),0.);col+=tint*sunCol*sat(-nl)*.16;
  o=vec4(aerial(col,wp),1.);}`;
SHADERS.whiteFS = `in vec3 wp,nn;in float v,id;out vec4 o;void main(){o=vec4(.45,.36,.2,1.);}`;
