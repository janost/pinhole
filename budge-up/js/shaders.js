// GLSL. Rooms and guests are lit in their own metres; only the last step knows how far up the hotel they are.
import { MAT } from './geo.js';
import { BED } from './rooms.js';
import { PM, FIXED } from './puppet.js';
const defs = (o, pre) => Object.entries(o).map(([k, v]) => `#define ${pre}${k} ${v}\n`).join('');
const f = x => `(${Number.isInteger(x) ? x + '.' : x})`;

export const COMMON = `
uniform sampler2D uNoise;uniform float uTime;
#define TAU 6.2831853
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float sq(float x){return x*x;}
vec3 sat(vec3 c,float k){return mix(vec3(dot(c,vec3(.3,.6,.1))),c,k);}
`;
// step with an edge as wide as a pixel
const FRAG = COMMON + `
float aa(float d){float w=fwidth(d)+1e-5;return clamp(.5-d/w,0.,1.);}
float rep(float x,float p){return (fract(x/p+.5)-.5)*p;}
float fade(vec2 u,float p){vec2 w=fwidth(u);return 1.-smoothstep(.25,.7,max(w.x,w.y)/p);}
`;

export const ROOM_VS = COMMON + `
layout(location=0)in vec3 aP;layout(location=1)in vec4 aN;layout(location=2)in vec2 aU;layout(location=3)in vec4 aL;layout(location=4)in vec2 aM;
layout(location=5)in vec4 iP;layout(location=6)in vec4 iA;layout(location=7)in vec4 iB;layout(location=8)in vec4 iC;layout(location=9)in vec4 iD;
uniform mat4 uPV;uniform vec3 uEye;uniform float uSet;uniform vec3 uFold;
out vec3 vP,vN,vE,vL,vW;out vec2 vU,vM;flat out int vMat;flat out vec4 vA,vC,vD;flat out float vS;
float lump(vec2 p){float u=(p.x-${f(BED.x0)})/${f(BED.x1 - BED.x0)},c=(p.y-${f(BED.z)})/${f(BED.w / 2)};
 return smoothstep(0.,.12,u)*(1.-smoothstep(.70,.80,u))*exp(-c*c*3.2)*(.15+.07*exp(-sq((u-.13)/.05))+.03*exp(-sq((u-.55)/.16)));}
void main(){
 vec3 p=aP,n=aN.xyz;int tag=int(aL.w*255.+.5);float mir=iP.w;
 if(tag==1){float u=(p.x-${f(BED.x0)})/${f(BED.x1 - BED.x0)};float o=clamp(iB.z,0.,1.),sit=clamp(iB.z-1.,0.,1.);
  float l=lump(p.xz);l*=o*mix(1.,1.-smoothstep(.45,.62,u),sit);
  l+=.012*o*sin(uTime*1.35+iA.y*40.)*smoothstep(.25,.6,u)*(1.-sit)*step(.01,l);
  // thrown back when nobody is in it
  float out_=(1.-o),fl=smoothstep(.45,.78,u)*out_;p.x-=fl*.34*(u-.45);p.y+=l+fl*.035*(1.+sin(p.z*21.+p.x*8.))*smoothstep(-2.72,-2.6,p.z);
  float e=.02;vec2 g=vec2(lump(p.xz+vec2(e,0))-lump(p.xz-vec2(e,0)),lump(p.xz+vec2(0,e))-lump(p.xz-vec2(0,e)))/(2.*e)*o;n=normalize(n-vec3(g.x,0,g.y)*step(.3,n.y));}
 if(tag==2||tag==3){float a=(tag==2?iB.x:iB.y)*1.62,s=sin(a),c=cos(a),hx=tag==2?0.:4.;vec2 q=vec2((p.x-hx)*mir,p.z+1.36),m=n.xz;m.x*=mir;
  q=vec2(q.x*c+q.y*s,-q.x*s+q.y*c);m=vec2(m.x*c+m.y*s,-m.x*s+m.y*c);p.x=hx+q.x*mir;p.z=q.y-1.36;n.x=m.x*mir;n.z=m.y;}
 if(tag==5){if(iB.w<0.)p=vec3(2.,-.05,-1.);float a=max(iB.w,0.)*1.7,s=sin(a),c=cos(a);vec2 q=vec2(p.x-1.54,p.y-.012);p.xy=vec2(1.54,.012)+vec2(q.x*c-q.y*s,q.y*c+q.x*s);n.xy=vec2(n.x*c-n.y*s,n.y*c+n.x*s);}
 if(tag==7)p.y=3.-(3.-p.y)*iB.x;
 if(tag==6&&iB.w<.05)p=vec3(2.,-.05,-1.);
 vP=p;vN=n;vU=aU;vL=aL.xyz*aL.xyz*aL.xyz*vec3(6.,2.,1.6);if(tag==5)vL=max(vL,vec3(.16,.08,.30));vM=aM;vMat=int(aN.w);vA=iA;vC=iC;vD=iD;vS=iP.z;if(mir<0.){vC.x=4.-vC.x;vD.x=4.-vD.x;}
 vec3 w=vec3(iP.x+iP.z*(mir<0.?4.-p.x:p.x),iP.y+iP.z*p.y,iP.z*p.z);
 vE=vec3((uEye.x-iP.x)/iP.z,(uEye.y-iP.y)/iP.z,uEye.z/iP.z);if(mir<0.)vE.x=4.-vE.x;
 if(uFold.x!=0.){float c=cos(uFold.x),s=sin(uFold.x),y=w.y-uFold.y;w.yz=vec2(uFold.y+y*c-(w.z-uFold.z)*s,w.z*c+y*s);}
 vW=w;gl_Position=uPV*vec4(w,1.);}`;

// Eight wallpapers, printed rugs, sixteen small oil paintings and everything else with a surface.
export const ROOM_FS = FRAG + defs(MAT, 'M_') + `
in vec3 vP,vN,vE,vL,vW;in vec2 vU,vM;flat in int vMat;flat in vec4 vA,vC,vD;uniform sampler2D uLast,uText;uniform mat4 uLastPV;uniform vec2 uNeon;flat in float vS;out vec4 o;
uniform sampler2DArray uWalls;uniform sampler2D uPal;uniform float uSet;uniform vec3 uBulb,uAmb;uniform float uPx;
vec3 pal(int c){return texelFetch(uPal,ivec2(c,int(vA.z)),0).rgb;}
vec4 nz(vec2 p){return texture(uNoise,p);}
float petal(vec2 p,float n,float r,float k){float a=atan(p.y,p.x);return length(p)-r*(1.-k+k*cos(a*n));}
vec3 paper(vec2 u,vec3 a,vec3 b,vec3 c){
 int k=int(vA.w);float t=0.,s=0.;vec2 q;
 if(k==0){float x=rep(u.x,.24);t=aa(abs(x)-.06);s=aa(abs(abs(x)-.078)-.004);}
 else if(k==1){vec2 g=u/vec2(.30,.46);float r=floor(g.y*2.);vec2 e=vec2(fract(g.x+mod(r,2.)*.5)-.5,fract(g.y*2.)-.5);float w=cos(u.x/.30*TAU)*.5+cos(u.y/.46*TAU)*.5;t=aa((abs(w)-.10)*.06);q=e*vec2(.30,.23);t=max(t,aa(petal(q-vec2(0,.012),5.,.045,.35)));t=max(t,aa(length((q-vec2(0,-.045))*vec2(2.6,1.))-.035));s=aa(petal(q-vec2(0,.012),5.,.018,.3));}
 else if(k==2){vec2 g=u/.17;float r=floor(g.y);q=vec2(fract(g.x+mod(r,2.)*.5)-.5,fract(g.y)-.5)*.17;t=aa(petal(q-vec2(0,.012),5.,.020,.32));s=aa(length(q-vec2(0,.012))-.006);t=max(t,.75*aa(length((q-vec2(.012,-.026))*mat2(.8,.6,-.6,.8)*vec2(1.,2.4))-.016));t=max(t,.75*aa(length((q-vec2(-.012,-.026))*mat2(.8,-.6,.6,.8)*vec2(1.,2.4))-.016));}
 else if(k==3){float R=.13;vec2 g=vec2(u.x/(2.*R),u.y/R);float m=9.;for(int i=0;i<3;i++){float r=floor(g.y)-float(i)+0.;float x=(fract(g.x+mod(r,2.)*.5)-.5)*2.*R,y=u.y-r*R;float d=length(vec2(x,y));if(d<R*1.0&&y>=0.){m=d;}}m=m>1.?R:m;float l=abs(rep(m-.004,.026))-.0045;t=aa(l)*step(m,R);s=aa(m-.012);}
 else if(k==4){vec2 g=vec2(u.x+u.y,u.x-u.y)/.23;vec2 e=abs(fract(g)-.5);float l=.5-max(e.x,e.y);t=aa((l-.035)*.16);vec2 c2=fract(g+.5)-.5;s=aa((length(c2)-.09)*.16);q=(fract(g)-.5)*.163;t=max(t,.8*aa(petal(q,4.,.028,.4)));}
 else if(k==5){float x=u.x/.26,c1=floor(x);float sw=sin(u.y*9.+c1*2.)*.035;float d=(fract(x)-.5)*.26-sw;t=aa(abs(d)-.0045);float y=u.y/.085,r=floor(y);float sd=mod(r,2.)*2.-1.;q=vec2(d*sd-.05,(fract(y)-.5)*.085);q=mat2(.86,-.5,.5,.86)*q;t=max(t,aa((length(q*vec2(1.,2.1))-.044)));s=aa(abs(q.y)-.0022)*step(length(q*vec2(1.,2.1)),.044);if(mod(r,5.)<1.){s=max(s,aa(length(vec2(d*sd+.05,q.y))-.016));}}
 else if(k==6){float x=u.x/.16;float z=abs(fract(x)-.5)*.16;float y=rep(u.y+z*1.2,.09);t=aa(abs(y)-.018);s=aa(abs(y-.032)-.004);}
 else{vec2 g=u/.2;float r=floor(g.y);vec2 id=vec2(floor(g.x+mod(r,2.)*.5),r);q=vec2(fract(g.x+mod(r,2.)*.5)-.5,fract(g.y)-.5)*.2;if(h2(id)>.4){t=aa(petal(q,5.,.026,.42));}else{t=max(aa(length(q)-.030)-aa(length(q-vec2(.013,.006))-.026),0.);}s=aa(length(vec2(rep(u.x+.05,.1),rep(u.y+.05,.1)))-.0042);}
 float v=fade(u,.09);vec3 m=mix(a,mix(b,c,.12),.32);return mix(m,mix(mix(a,b,t),c,s),v);}
vec3 painting(vec2 u,float k){
 float n=nz(u*.35+k*.13).r,n2=nz(u*vec2(.9,.35)+k*.31).g;vec3 c;float e=k*7.13+vA.y*31.;vec3 A=.5+.5*cos(vec3(0,2.1,4.2)+e),B=.5+.5*cos(vec3(.6,2.4,4.9)+e*1.7);float ty=mod(k+floor(vA.y*13.),8.);
 if(ty<1.){float hz=.42;c=mix(vec3(.85,.55,.3),vec3(.25,.38,.5),smoothstep(hz,1.,u.y+n*.2));float m=hz+.18*nz(vec2(u.x*.22+k*.1,.3)).r;c=mix(c,vec3(.16,.2,.24),aa((u.y-m)*.5));c=mix(c,mix(vec3(.2,.22,.1),vec3(.45,.4,.16),n2),aa((u.y-hz*.7-n*.1)*.5));}
 else if(ty<2.){c=mix(vec3(.08,.05,.04),vec3(.22,.14,.09),n);vec2 p=(u-vec2(.5,.6))*vec2(1.,.85);c=mix(c,mix(vec3(.05),A*.35,.6),aa((length((u-vec2(.5,.06))*vec2(1.,.9))-.38)));c=mix(c,vec3(.8,.72,.62),aa(abs(u.x-.5)-.07)*aa(abs(u.y-.42)-.045));c=mix(c,vec3(.72,.47,.34)*(1.1-p.x*2.),aa(length(p*vec2(1.25,1.))-.155));c=mix(c,vec3(.12,.08,.06),aa(length((p-vec2(0,.075))*vec2(1.05,1.5))-.15)*step(.03,p.y));}
 else if(ty<3.){float hz=.36;c=mix(vec3(.75,.72,.6),vec3(.35,.5,.58),u.y+n*.3);c=mix(c,vec3(.08,.2,.26)+n2*.2,aa(u.y-hz));vec2 p=u-vec2(.52,.4);c=mix(c,vec3(.14,.08,.06),aa(max(abs(p.x)-.2-p.y*.6,abs(p.y)-.045)));c=mix(c,vec3(.9,.85,.72),aa(max(abs(p.x+p.y*.25-.02)-.15+p.y*.42,abs(p.y-.23)-.16)));}
 else if(ty<4.){c=mix(vec3(.32,.4,.3),vec3(.18,.22,.2),u.y);c=mix(c,vec3(.5,.34,.2),aa(u.y-.28));for(int i=0;i<4;i++){vec2 q=u-vec2(.28+.15*float(i),.33+.05*mod(float(i),2.));c=mix(c,mix(vec3(.75,.18,.1),vec3(.9,.65,.15),h1(float(i)+k))*(1.2-length(q-vec2(-.03,.03))*5.),aa(length(q)-.095));}}
 else if(ty<5.){vec2 g=u*vec2(3.,4.);vec2 i=floor(g+vec2(n*.3));c=mix(A,B,h2(i+k));c=mix(c,vec3(.9,.86,.76),step(.7,h2(i+k+9.)));c*=.75;}
 else if(ty<6.){c=vec3(.86,.8,.66)*(.85+.2*n);vec2 p=u-.5;float m=nz(u*.16+k*.21).b;c=mix(c,vec3(.55,.64,.55),aa((m-.52)*.3)*.8);c=mix(c,vec3(.4,.28,.2),aa(abs(m-.52)*.3-.004));c=mix(c,vec3(.6,.25,.18),aa(abs(rep(u.x,.2))-.0025)*.5+aa(abs(rep(u.y,.25))-.003)*.5);}
 else if(ty<7.){c=mix(vec3(.05,.08,.2),vec3(.12,.2,.35),1.-u.y);c+=vec3(.9,.8,.5)*aa(length((u-vec2(.68,.72))*vec2(1.,1.2))-.1);c+=step(.992,h2(floor(u*60.)))*.6;c=mix(c,vec3(.02,.03,.05),aa((u.y-.2-.25*nz(vec2(u.x*.4,.1)).r)*.5));}
 else{c=vec3(.88,.84,.76);vec2 p=(u-vec2(.5,.45));c=mix(c,vec3(.1,.09,.1),aa(length(p*vec2(1.,.8)+vec2(0,.12))-.2));c=mix(c,vec3(.1,.09,.1),aa(length(p-vec2(0,.17))-.11));for(float s=-1.;s<2.;s+=2.)c=mix(c,vec3(.1,.09,.1),aa(max(abs(p.x-s*.075)-.035+(p.y-.24)*.35,abs(p.y-.28)-.05)));c+=vec3(.8,.7,0.)*aa(length(vec2(abs(p.x)-.04,p.y-.18))-.015);}
 return c*(.75+.35*n2);}
void main(){
 vec3 N=normalize(vN),V=normalize(vE-vP);if(dot(N,V)<0.)N=-N;
 vec3 L=vL;if(vM.x>0.){vec3 t=texture(uWalls,vec3(vM,uSet)).rgb;L=t*t*t*vec3(6.,2.,1.6);}
 float lamp=vA.x;vec3 lc=mix(vec3(1.,.58,.25),vec3(1.,.70,.40),h1(vA.y*91.+.3));
 vec2 u=vU;vec4 n=nz(u*.31+vA.y);vec3 a=vec3(.5),E=vec3(0);float rough=.7,metal=0.,sp=.04;
 vec3 wa=pal(0),wb=pal(1),tr=pal(2);
 if(vMat==M_wall){
  if(vP.y>.95){a=paper(vec2(abs(vN.x)>.5?vP.z:vP.x,vP.y-.95),wa,wb,pal(5));a*=.94+.12*n.r;if(vP.y>2.44)a=mix(tr,wa,.25);}
  else{float x=abs(vN.x)>.5?vP.z+2.8:vP.x-.07;float pw=abs(vN.x)>.5?.55:.483;vec2 q=vec2(abs(rep(x-pw*.5,pw)),abs(vP.y-.53));float d=max(q.x-pw*.5+.075,q.y-.29);a=tr*(.96+.06*n.g);float e=smoothstep(.0,.012,d)*smoothstep(.026,.014,d);a*=1.-.35*e*fade(vP.xy,.06);float hi=smoothstep(-.014,-.004,d)*smoothstep(.004,-.004,d)*sign(vP.y-.53);a*=1.+.12*hi*fade(vP.xy,.05);rough=.45;}}
 else if(vMat==M_boards){float y=u.y/.135;float r=floor(y);float x=u.x+h1(r+vA.y)*3.;float b=floor(x/1.4);float id=h1(r*7.3+b*3.1+vA.y);vec4 g=nz(vec2(x*.12+id*7.,u.y*1.1+id));a=mix(vec3(.30,.145,.065),vec3(.50,.27,.125),id*.6+g.r*.5);a*=.8+.35*nz(vec2(x*.05,u.y*3.)).g;float gp=min(abs(fract(y)-.5),1.);a*=1.-.6*smoothstep(.485,.5,gp)*fade(u,.1);a*=1.-.5*aa(abs(rep(x,1.4))-.002);a=mix(a,a*pal(2)*1.3,.18);rough=.38;}
 else if(vMat==M_tile){vec2 g=vec2(vP.x-.07,vP.z)/.385;float k=mod(floor(g.x)+floor(g.y),2.);vec2 e=abs(fract(g)-.5);float m=nz(g*.13+k*.5).r,v=1.-abs(nz(g*.21+k).g-.5)*2.;a=mix(vec3(.055,.045,.05),vec3(.78,.70,.58),k)*(.8+.3*m);a=mix(a,a*mix(2.2,.72,k),smoothstep(.93,1.,v)*.6);a*=1.-.5*aa((.5-max(e.x,e.y)-.006)*.385)*fade(g,.6);rough=.16;}
 else if(vMat==M_ceiling){a=vec3(.86,.82,.74);}
 else if(vMat==M_trim){a=tr*(.97+.05*n.g)*(vP.z>-.03&&vP.y>.2?.3:1.);rough=.4;}
 else if(vMat==M_rug){bool rd=u.x>1.4;vec2 q=rd?u-vec2(2.,0.):u;float d=rd?.5-length(q-.5):min(min(q.x,1.-q.x)*2.4,min(q.y,1.-q.y));vec3 A=pal(5),B=pal(6);a=A;float w=fwidth(d)*1.5+.004;float b1=smoothstep(.07-w,.07,d),b2=smoothstep(.10-w,.10,d),b3=smoothstep(.17-w,.17,d);a=mix(B,A,b1);a=mix(a,B*.8+.1,b2*(1.-b3)*step(.0,sin((rd?atan(q.y-.5,q.x-.5)*14.:(q.x+q.y)*60.)))*.7);if(d>.18){vec2 g=(q-.5)*vec2(rd?6.:9.,rd?6.:4.);vec2 e=abs(fract(g)-.5);a=mix(a,mix(B,vec3(.85,.75,.55),.3),aa((e.x+e.y-.22)*.1)*.9);a=mix(a,A*.5,aa((abs(e.x+e.y-.34)-.03)*.1)*.8);}a*=.75+.4*nz(u*3.1).r;rough=.95;sp=.01;}
 else if(vMat==M_blanket){vec3 A=pal(3),B=pal(4);float k=mod(floor(vA.y*97.),5.);
  if(k<1.){vec2 g=u/.17;vec2 i=floor(g),q=fract(g);float h=h2(i+floor(vA.y*50.));a=h<.33?A:h<.6?B:h<.8?mix(A,vec3(.9,.8,.62),.75):pal(7);vec2 e=q-.5;float m=h2(i+7.);a=mix(a,mix(a,vec3(1.,.9,.75),.45),m<.3?aa((length(e)-.22)*.17):m<.6?aa((abs(e.x)+abs(e.y)-.3)*.17):m<.8?step(.5,fract(q.x*4.))*.5:0.);float s=max(abs(e.x),abs(e.y));a*=1.-.35*smoothstep(.44,.5,s);}
  else if(k<2.){float x=abs(rep(u.x,.3));a=mix(A,B,aa(x-.05));a=mix(a,vec3(.92,.84,.7),aa(abs(x-.075)-.01));}
  else if(k<3.){vec2 q=abs(vec2(rep(u.x,.2),rep(u.y,.2)));a=A;a=mix(a,mix(A,B,.6),aa(q.x-.05));a=mix(a,mix(a,B,.6),aa(q.y-.05));a=mix(a,vec3(.93,.86,.72),max(aa(abs(q.x-.075)-.004),aa(abs(q.y-.075)-.004))*.8);}
  else if(k<4.){vec2 g=u/.13;vec2 e=fract(g)-.5;a=A*(1.+.25*(.5-length(e)));vec2 d=abs(fract(vec2(g.x+g.y,g.x-g.y)*.5)-.5);a*=1.-.35*smoothstep(.035,.0,min(d.x,d.y));a*=1.1;}
  else{vec2 g=u/.14;float r=floor(g.y);vec2 q=vec2(fract(g.x+mod(r,2.)*.5)-.5,fract(g.y)-.5)*.14;a=mix(A,B,aa(petal(q,5.,.03,.35)));a=mix(a,vec3(.95,.85,.6),aa(length(q)-.009));}
  a*=.82+.3*nz(u*2.7).r;rough=.95;sp=.01;}
 else if(vMat==M_linen){a=vec3(.86,.81,.72)*(.9+.14*nz(u*2.).r);rough=.95;sp=.01;}
 else if(vMat==M_dark||vMat==M_wood){vec4 g=nz(vec2(u.x*.9,u.y*.09)+vA.y),g2=nz(vec2(u.x*.09,u.y*.9)+vA.y);float r=mix(g.r,g2.r,.35)*.7+n.g*.3;a=vMat==M_dark?mix(vec3(.045,.018,.010),vec3(.15,.062,.030),r):mix(vec3(.20,.085,.032),vec3(.46,.23,.10),r);rough=.3;if(vL.x>.1&&vL.x<.125&&vL.z<.5)a*=.42;}
 else if(vMat==M_brass){a=vec3(.93,.62,.24);metal=1.;rough=.27+.12*n.r;}
 else if(vMat==M_gold){a=vec3(.86,.56,.20)*(.75+.35*n.r);metal=.85;rough=.42;}
 else if(vMat==M_curtain){a=pal(7)*(.82+.3*nz(u*vec2(2.,.4)).r);float k=step(.5,h1(vA.y*31.));a=mix(a,mix(a,vec3(.95,.8,.5),.5),k*aa(abs(rep(u.x,.12))-.012));rough=.9;sp=.015;}
 else if(vMat==M_cloth){a=mix(pal(7),pal(4),h1(floor(vP.x*3.)+vA.y))*(.85+.25*n.r);rough=.95;sp=.01;}
 else if(vMat==M_china){a=mix(vec3(.88,.86,.80),mix(tr,wb,.5),step(.6,h1(vA.y*17.))*step(vP.y,1.3)*.8);rough=.12;sp=.05;}
 else if(vMat==M_iron){a=vec3(.035,.034,.037);rough=.35;sp=.06;}
 else if(vMat==M_leather){a=mix(vec3(.26,.105,.045),mix(vec3(.12,.05,.03),vec3(.10,.14,.10),h1(floor(vP.y*4.)+vA.y*9.)),step(.5,h1(floor(vP.y*3.)+vA.y*5.)))*(.75+.4*n.r);rough=.45;}
 else if(vMat==M_leaf){a=mix(vec3(.045,.13,.05),vec3(.13,.24,.07),n.r*.6+h1(vA.y)*.4);rough=.4;}
 else if(vMat==M_clay){a=vec3(.50,.20,.11)*(.8+.3*n.r);rough=.85;}
 else if(vMat==M_books){float id=floor(u.x),fx=fract(u.x);float hq=h1(id*3.7+floor(vA.y*20.)*.31);a=hq<.25?vec3(.30,.07,.045):hq<.42?vec3(.07,.13,.10):hq<.58?vec3(.06,.09,.17):hq<.72?vec3(.42,.27,.12):hq<.86?vec3(.17,.09,.05):vec3(.55,.47,.33);a*=.6+.8*h1(id*9.1);if(abs(vN.z)>.5){a=mix(a,vec3(.75,.55,.22),(aa(abs(u.y-.82)-.012)+aa(abs(u.y-.2)-.012)+.7*step(.3,h1(id))*step(abs(fx-.5),.3)*aa(abs(u.y-.6)-.07))*.75*fade(u,.4));}else if(vN.y>.5)a=vec3(.72,.63,.46);rough=.6;}
 else if(vMat==M_picture){float k=floor(u.x*.5);vec2 q=vec2(u.x-k*2.,u.y);a=painting(q,k);a=pow(a,vec3(1.35));float m=min(min(q.x,1.-q.x),min(q.y,1.-q.y));if(mod(k,3.)<1.)a=mix(vec3(.75,.7,.58),a,step(.1,m));rough=.35;}
 else if(vMat==M_paper){a=vec3(.85,.80,.68);float l=aa(abs(rep(u.y,.028))-.003)*step(.03,u.x)*step(u.x,.17);a*=1.-.5*l*fade(u,.03);}
 else if(vMat==M_keys){float k=u.x/.0238;float w=aa(abs(rep(k,1.)*.0238)-.0012);a=vec3(.86,.82,.72)*(1.-.6*w);float o7=mod(floor(k+.5),7.);float bk=(o7==3.||o7==0.)?0.:1.;if(vN.y>.5)a=mix(a,vec3(.02),bk*aa(abs(rep(k,1.))*.0238-.0062)*step(.045,u.y));rough=.2;}
 else if(vMat==M_ink||vMat==M_void){a=vec3(.018);rough=.5;}
 else if(vMat==M_water){a=vec3(.18,.34,.36);rough=.05;sp=.08;N=normalize(N+vec3(nz(u*.4+uTime*.013).r-.5,0.,nz(u*.4-uTime*.011).g-.5)*.12);}
 else if(vMat==M_duck){a=vec3(.90,.58,.05);rough=.35;}
 else if(vMat==M_globe){float m=nz(vec2(u.x*.5,u.y*.35)+.37).b;a=mix(vec3(.12,.30,.36),vec3(.62,.50,.26),smoothstep(.5,.53,m));a*=1.-.3*(aa(abs(rep(u.x,1./12.))-.0015)+aa(abs(rep(u.y,1./8.))-.002));rough=.3;}
 else if(vMat==M_dial){vec2 p=u-.5;float r=length(p),an=atan(p.x,p.y);a=vec3(.88,.83,.70);if(r>.49)a=vec3(.35,.2,.08);float tk=aa(abs(rep(an,TAU/12.))*r-.011)*step(.36,r)*step(r,.45);float t=uTime*.0145+vA.y*TAU*12.;a=mix(a,vec3(.03),tk);for(int i=0;i<2;i++){float b=i==0?t:t/12.,l=i==0?.36:.24;vec2 d=vec2(sin(b),cos(b));float s=clamp(dot(p,d),0.,l);a=mix(a,vec3(.03),aa(length(p-d*s)-.012-.006*float(i)));}rough=.25;}
 else if(vMat==M_cut){ // sawn through: boards, joists and plaster
  float y=vP.y-2.78,W=fade(vP.xy,.08);vec3 pl=vec3(.70,.60,.46)*(.9+.14*n.r);a=pl;
  if(y>0.){float j=rep(vP.x-.2,.4),jy=y-.085;float in_=max(abs(j)-.052,abs(jy)-.052);vec3 cav=vec3(.030,.020,.018);vec2 e=vec2(j,jy);float ring_=.5+.5*sin(length(e+vec2(.02,.09))*260.+n.r*5.);vec3 end=mix(vec3(.36,.19,.09),vec3(.24,.11,.05),ring_*.8);vec3 m=mix(cav,end,aa(in_));m=mix(m,pl,aa(y-.030));m=mix(m,vec3(.42,.21,.09)*(.8+.4*nz(vP.xy*vec2(.4,3.)).r),aa(.172-y));m=mix(m,cav*1.4,aa(abs(y-.172)-.003));a=mix(vec3(.17,.10,.06),m,W);}
  else{float c=min(vP.x,4.-vP.x);a=mix(a,vec3(.30,.13,.08)*(.7+.5*h1(floor(vP.y/.09)))*mix(.55,1.,step(.12,fract(vP.y/.09))),aa(c-.045)*W);}
  rough=.7;L=vec3(.075,.02,.42);lamp=.55+.45*lamp;}
 else if(vMat==M_mirror){a=vec3(.03);vec3 R=reflect(-V,N);vec2 k=vP.xy+R.xy*1.6;float g=smoothstep(-.4,.8,R.y);E=lamp*lc*(wa*.5+.1)*(.55+.3*g)*.5+uAmb*.35;E*=.8+.25*nz(k*.3).r;sp=.08;rough=.05;}
 else if(vMat==M_brick){vec2 g=u/vec2(.30,.10);float r=floor(g.y);g.x+=mod(r,2.)*.5;vec2 id=vec2(floor(g.x),r),e=abs(fract(g)-.5);float m=smoothstep(.5,.44,e.x)*smoothstep(.5,.40,e.y),v=fade(u,.10);a=mix(vec3(.030,.215,.200),vec3(.060,.330,.285),h2(id));a*=.8+.35*n.r;a=mix(vec3(.045,.25,.225),mix(vec3(.16,.15,.13),a,m),v);rough=mix(.4,.16,v*m);sp=.07;N=normalize(N+vec3((h2(id+3.)-.5)*.10,(h2(id+8.)-.5)*.10,0.)*v);}
 else if(vMat==M_stone){a=vec3(.66,.58,.45)*(.72+.42*n.r);rough=.75;}
 else if(vMat==M_canvas){a=vec3(.46,.37,.25)*(.75+.35*n.r);vec2 q=vec2(rep(vP.x,1.),rep(vP.y,1.5));float b=max(aa(abs(q.x)-.045),aa(abs(q.y)-.045));a=mix(a,vec3(.40,.23,.11)*(.7+.5*nz(u*vec2(.3,3.)).r),b);}
 else if(vMat==M_house){vec2 g=u/vec2(.24,.08);float r=floor(g.y);g.x+=mod(r,2.)*.5;vec2 e=abs(fract(g)-.5);a=mix(vec3(.080,.052,.058),vec3(.125,.075,.075),h2(vec2(floor(g.x),r)))*mix(1.,.6,(1.-smoothstep(.5,.4,e.y)*smoothstep(.5,.46,e.x))*fade(u,.08));
  vec2 w=vec2(u.x/1.9,u.y/3.),i=floor(w),q=(fract(w)-vec2(.5,.45))*vec2(1.9,3.);float in_=max(abs(q.x)-.40,abs(q.y)-.62);if(u.y<20.||u.y>40.){a=mix(a,vec3(.20,.175,.15),aa(in_-.11));float gz=aa(in_);vec3 pane=vec3(.02,.022,.035);float on=step(.62,h2(i+vec2(floor(vP.x/1.9),7.)));vec3 glow=mix(vec3(1.,.55,.2),vec3(.9,.75,.45),h2(i+5.))*(.35+.35*smoothstep(-.8,.8,q.y))*(1.-.5*step(.24,abs(q.x)));E+=glow*on*gz*.42;a=mix(a,pane,gz);float bar=max(aa(abs(q.x)-.018),aa(abs(q.y)-.022))*gz;a=mix(a,vec3(.3,.27,.22),bar);E*=1.-bar*.9;rough=mix(.8,.1,gz);}}
 else if(vMat==M_slate){vec2 g=u/vec2(.22,.15);float r=floor(g.y);g.x+=mod(r,2.)*.5;vec2 id=vec2(floor(g.x),r),e=fract(g);float v=fade(u,.15);a=mix(vec3(.060,.062,.085),vec3(.115,.105,.130),h2(id))*(.75+.4*n.r);a*=mix(1.,.55+.45*smoothstep(.0,.18,e.y)*smoothstep(.0,.05,e.x)*smoothstep(1.,.95,e.x),v);rough=.34;sp=.06;N=normalize(N+vec3(h2(id+4.)-.5,0.,h2(id+9.)-.5)*.16*v);}
 else if(vMat==M_skyline){float far=clamp((-vP.z-5.)/10.,0.,1.),low=smoothstep(4.6,1.2,vP.y);a=vec3(0);vec2 g=vP.xy/vec2(.34,.46),i=floor(g+vP.z),q=abs(fract(g+vP.z)-.5);float w=step(q.x,.17)*step(q.y,.24)*step(.80,h2(i+vP.z));E=mix(vec3(.030,.016,.034),vec3(.082,.036,.055),far)*(1.+.9*low);E+=w*mix(vec3(1.,.52,.18),vec3(1.,.78,.48),h2(i+3.))*mix(.30,.16,far)*step(vP.y,4.);}
 else if(vMat==M_sign){float t=texture(uText,vec2(u.x/1.2,.5+.5*u.y/.24)).r;a=mix(vec3(.05,.015,.012),vec3(.93,.66,.25),t);metal=t;rough=.3;E+=vec3(1.,.62,.22)*t*.55;}
 else if(vMat==M_neon){vec2 q=vec2(u.x/.68,u.y/.38*.5);float t=texture(uText,q).g,b=textureLod(uText,q,4.).g;a=vec3(.02);E+=(vec3(1.,.07,.045)*(t*7.+b*1.1)+vec3(1.,.5,.4)*t*t*3.)*uNeon.x;}
 else if(vMat==M_lead){a=vec3(.055,.050,.052);vec2 g=vW.z>1.6?vP.xz/vec2(.17,.24):vP.xz/vec2(.9,.62);float r=floor(g.y);g.x+=mod(r,2.)*.5;vec2 e=abs(fract(g)-.5);float j=smoothstep(.5,vP.z>1.6?.36:.485,max(e.x,e.y));vec2 id=vec2(floor(g.x),r);a*=(.7+.6*h2(id))*mix(.45,1.,j);float pud=smoothstep(.42,.62,nz(vP.xz*.07+.2).b);rough=mix(.42,.05,pud);sp=.05;
  vec3 bump=vec3(h2(id+2.)-.5,0.,h2(id+6.)-.5)*mix(.10,.012,pud)+vec3(n.r-.5,0.,n.g-.5)*.05*(1.-pud);N=normalize(vec3(0,1,0)+bump);vec3 R=reflect(-V,N);R.z=min(R.z,-.05);float t=-vP.z/R.z;vec3 hit=vP+R*max(t,0.);vec4 c=uLastPV*vec4(vW+(hit-vP)*vS,1.);vec2 uv=c.xy/c.w*.5+.5;float ed=smoothstep(0.,.06,uv.x)*smoothstep(1.,.94,uv.x)*smoothstep(1.02,.96,uv.y);float fr=.10+.90*pow(1.-clamp(dot(N,V),0.,1.),4.);E+=textureLod(uLast,clamp(uv,0.,1.),mix(3.4,.8,pud)).rgb*fr*ed*mix(.75,1.25,pud)*mix(.5,1.,j);E+=mix(vec3(.10,.04,.05),vec3(.02),.5)*fr*(1.-ed);}
 // light
 vec3 rl=uBulb-vP;float d2=dot(rl,rl);rl*=inversesqrt(d2+1e-6);
 vec3 warm=lc*lamp*3.1;vec3 bounce=mix(vec3(1.),wa*2.2+.15,.65);
 vec3 light=warm*(L.x/(1.+L.x*.55)+L.y*bounce*1.9+.012)+uAmb*L.z*2.6;
 float vis=smoothstep(0.,.12,L.x);vec3 F0=mix(vec3(sp),a,metal);float al=rough*rough;vec3 S=vec3(0);
 {vec3 H=normalize(rl+V);float nh=max(dot(N,H),0.),q=nh*nh*(al*al-1.)+1.;S+=warm*al*al/(3.14*q*q+1e-4)*max(dot(N,rl),0.)/(d2+.05)*vis*.35;}
 for(int i=0;i<2;i++){vec4 c=i==0?vC:vD;if(c.w<=0.)continue;vec3 l=c.xyz-vP;float q2=dot(l,l);l*=inversesqrt(q2+1e-6);float nl=max(dot(N,l)*.75+.25,0.);vec3 cc=vec3(1.,.52,.18)*c.w/(q2+.10);light+=cc*nl*(.55+.45*min(L.z*1.4,1.));vec3 H=normalize(l+V);float nh=max(dot(N,H),0.),q=nh*nh*(al*al-1.)+1.;S+=cc*al*al/(3.14*q*q+1e-4)*max(dot(N,l),0.)*.3;}
 vec3 col=a*(1.-metal)*light+F0*S*(metal>.5?1.4:1.);
 // polished things reflect a rough idea of the room
 {vec3 R=reflect(-V,N);float fr=pow(1.-clamp(dot(N,V),0.,1.),5.);vec3 env=warm*mix(wa,vec3(.5),.3)*(.10+.55*pow(max(dot(R,rl),0.),mix(18.,3.,rough))+.10*max(R.y,0.))*(.25+L.x+L.y*3.)+uAmb*(.35+.6*smoothstep(.2,.9,R.z))*(.3+L.z);col+=env*(F0+(1.-F0)*fr*(1.-rough))*(1.-rough*.75)*1.3;}
 if(vMat==M_shade){vec3 sc=mix(vec3(1.),mix(pal(7),vec3(1.,.85,.6),.55),.8);float g=.75+.5*sin(vU.y*3.14);col=sc*(uAmb*.5+warm*.55*g)+sc*light*.2;}
 if(vMat==M_bulb){col=lc*lamp*16.+.02;}
 if(vMat==M_pane){vec2 q=vP.xy;float y=(vP.y-1.1)/1.2;col=mix(vec3(.10,.055,.10),vec3(.025,.03,.075),clamp(y,0.,1.))*1.1;vec2 g=floor(q*22.);col+=step(.985,h2(g+floor(vA.y*99.)))*aa(length(fract(q*22.)-.5)-.16)*vec3(.8,.8,1.)*.8;vec3 R=reflect(-V,N);col+=lc*lamp*.12*(.4+.6*nz(q*.2).r);}
 o=vec4(col+E,1.);}`;

export const PUP_VS = COMMON + `
layout(location=0)in vec3 aP;layout(location=1)in vec4 aN;layout(location=2)in vec2 aU;layout(location=3)in vec4 aL;
layout(location=5)in vec4 iP;layout(location=6)in vec4 iQ;layout(location=7)in vec4 iR;layout(location=8)in vec4 iS;layout(location=9)in vec4 iT;layout(location=10)in vec4 iM;layout(location=11)in vec4 iK;layout(location=12)in vec4 iL;layout(location=13)in vec4 iV;
uniform mat4 uPV;uniform vec3 uEye;
out vec3 vP,vN,vE,vO;out vec2 vU;flat out int vMat,vPart;flat out vec4 vK,vL,vV;flat out vec3 vC;flat out float vSeed,vPlain,vGain;
const int FX[48]=int[48](${FIXED.join(',')});
mat3 rx(float a){float s=sin(a),c=cos(a);return mat3(1,0,0,0,c,s,0,-s,c);}
mat3 ry(float a){float s=sin(a),c=cos(a);return mat3(c,0,-s,0,1,0,s,0,c);}
mat3 rz(float a){float s=sin(a),c=cos(a);return mat3(c,s,0,-s,c,0,0,0,1);}
// hand and arm: raise, elbow, spread
void arm(float t,vec3 g,float sd,out vec3 c,out mat3 B){float a=g.x,e=a+g.y,k=smoothstep(.38,.62,t),L=.46;vec3 d1=vec3(sd*sin(g.z),-cos(a)*cos(g.z),sin(a)),d2=vec3(sd*sin(g.z)*.35,-cos(e),sin(e));c=L*(min(t,.5)*d1+max(t-.5,0.)*d2);vec3 d=-normalize(mix(d1,d2,k)),z=normalize(cross(vec3(1,0,0),d));B=mat3(cross(d,z),d,z);}
void main(){
 int part=int(aL.w*255.+.5),fx=FX[part];int w=part/16;float mk=w==0?iM.x:w==1?iM.y:iM.z;bool on=(int(mk+.5)>>(part-w*16)&1)==1;
 vP=vec3(0);vN=vec3(0,0,1);vE=vP;vO=aP;vU=aU;vMat=int(aN.w);vPart=part;vK=iK;vL=iL;vV=iV;vSeed=iT.z;vPlain=iM.w;vGain=iT.w;vC=vec3(0);
 if(!on){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec3 p=aP,n=aN.xyz;float lie=iQ.y,sink=iQ.z,ph=iQ.w,wk=iR.x,H=iS.w,G=iT.x;float up=1.18*(H-1.);
 vec3 head=vec3(0,1.18*H,0);
 if(fx==0){float y=p.y,k=mix(G,1.,smoothstep(.95,1.17,y));float belly=max(G-1.,0.)*.5*exp(-sq((y-.62)/.24));p.xz*=k;p.z+=belly*step(0.,n.z)*.35;p.y*=H;
  float hem=smoothstep(.8,.1,y);p.z+=wk*.05*sin(ph)*hem*sign(p.x)*.6;p.x+=wk*.018*cos(ph)*hem;p.xz*=1.+iS.y*.03*smoothstep(1.1,.7,y);p.y+=iS.y*.012*smoothstep(.5,1.1,y);}
 else if(fx==1){vec3 q=p-vec3(0,1.18,0);q*=iT.y;mat3 M=ry(iS.z)*rx(iR.w)*rz(iV.w);p=M*q+head;n=M*n;p.y+=iS.y*.012;}
 else if(fx==2||fx==3){float s=fx==2?0.:3.14159,q=ph+s;p.xz*=vec2(mix(1.,G,.5),1.);float f=sin(q)*.17*wk,l=max(0.,cos(q))*.075*wk;p.z+=f;p.y+=l;}
 else{float sd=(fx==4||fx==6)?-1.:1.;vec3 g=sd<0.?vec3(iR.y,iV.x,iV.y):vec3(iR.z,min(1.12,iR.z*2.3),.16);vec3 c;mat3 B;vec3 S=vec3(sd*(.118+.03*G),1.05*H,.0);if(wk>0.&&sd<0.&&iR.y<.3)g.x+=sin(ph)*.45*wk;
  if(fx<6){float t=clamp(-aP.y/.46,0.,1.05);arm(t,g,sd,c,B);p=S+c+B*vec3(aP.x,part==6||part==7?aP.y+.46:0.,aP.z);n=B*n;}
  else{arm(1.02,g,sd,c,B);p+=S+c;if(part==25&&vMat==${PM.flame}){float k=clamp((aP.y-.165)/.092,0.,1.);p.x+=k*.016*sin(uTime*9.+vSeed*50.)+k*k*.02*sin(uTime*23.+vSeed*20.);p.y+=k*.02*sin(uTime*13.+vSeed*9.);}}}
 // the flame, for lighting your own face
 {vec3 c;mat3 B;arm(1.02,vec3(iR.z,1.12,.16),1.,c,B);vC=vec3(.118+.03*G,1.05*H,0.)+c+vec3(0,.21,.03);}
 // sitting: everything below the hip folds away under the blanket
 if(sink>0.){float hip=.60*H;float y=p.y;float q=y>hip?y-hip:-.12*smoothstep(hip,0.,y);p.y=mix(y,q,sink);if(y<hip)p.xz*=mix(1.,.55,sink);vC.y-=hip*sink;}
 p.y+=abs(sin(ph))*.028*wk;p=rz(.055*wk*cos(ph))*p;
 if(lie!=0.){float d=sign(lie),k=abs(lie);p.z*=mix(1.,.34,k*step(p.y,1.12*H));if(fx==1||p.y>1.13*H)p.z+=.10*k;mat3 M=rz(-1.5708*lie)*ry(-(fx==1?1.05:1.52)*lie);p=M*p;n=M*n;vC=M*vC;}
 mat3 Y=ry(iQ.x);p=Y*p;n=Y*n;vC=Y*vC;
 vP=p;vN=n;vE=(uEye-iP.xyz)/iP.w;gl_Position=uPV*vec4(iP.xyz+iP.w*p,1.);}`;

export const PUP_FS = FRAG + defs(PM, 'P_') + `
in vec3 vP,vN,vE,vO;in vec2 vU;flat in int vMat,vPart;flat in vec4 vK,vL,vV;flat in vec3 vC;flat in float vSeed,vPlain,vGain;out vec4 o;uniform vec3 uAmb;
vec3 swatch(float h){int k=int(fract(h)*8.);return k==0?vec3(.72,.08,.055):k==1?vec3(.84,.46,.07):k==2?vec3(.045,.36,.35):k==3?vec3(.84,.26,.14):k==4?vec3(.80,.68,.47):k==5?vec3(.06,.15,.44):k==6?vec3(.40,.12,.36):vec3(.27,.36,.11);}
vec3 up(float f){int c=int(f);vec3 s=vec3(c>>16&255,c>>8&255,c&255)/255.;return s*s*(.7*s+.3);}
void main(){
 vec3 N=normalize(vN),V=normalize(vE-vP);if(dot(N,V)<0.)N=-N;
 vec3 skin=up(vK.x),hair=up(vK.y),A=up(vK.z),B=up(vK.w);float s=vSeed;vec3 acc=swatch(s*5.891);
 vec4 n=texture(uNoise,vO.xy*1.7+vO.z+s),n2=texture(uNoise,vU*vec2(3.,2.)+s);vec3 a=vec3(.5),E=vec3(0);float rough=.9,metal=0.,fuzz=.35;
 if(vMat==P_skin){a=skin;vec3 q=vO-vec3(sign(vO.x)*.088,1.298,.125);if(vPart==1||vPart==44)a=mix(a,a*vec3(1.05,.52,.46)+vec3(.05,.0,.0),exp(-dot(q,q)*520.)*.85+.35*smoothstep(.155,.2,vO.z)*step(vO.y,1.36));if(vPart==30)a*=.7+.6*n.r;rough=.65;fuzz=.18;}
 else if(vMat==P_hair){float st=texture(uNoise,vec2(vU.x*4.,vU.y*.5)+s).r;a=hair*(.55+.9*st);fuzz=.3;rough=.6;}
 else if(vMat==P_gown){float k=vPlain>.5?6.:mod(floor(s*61.),7.);vec2 u=vPart==0?vec2(vU.x*1.2,vU.y):vec2(atan(vO.x,vO.z)/TAU*.36,-vO.y);if(vPart!=0&&vPart!=4&&vPart!=5)u=vec2(.05);a=A;float x;
  if(k<1.){x=rep(u.x,.1);a=mix(A,B,aa(abs(x)-.018));}
  else if(k<2.){x=rep(u.x,.05);a=mix(A,B,aa(abs(x)-.005)*.9);}
  else if(k<3.){vec2 g=u/.075;float r=floor(g.y);vec2 q=vec2(fract(g.x+mod(r,2.)*.5)-.5,fract(g.y)-.5)*.075;a=mix(A,B,aa(length(q)-.014));}
  else if(k<4.){vec2 q=abs(vec2(rep(u.x,.1),rep(u.y,.1)));a=mix(A,mix(A,B,.6),aa(q.x-.022));a=mix(a,mix(a,B,.6),aa(q.y-.022));}
  else if(k<5.){x=rep(u.y,.12);a=mix(A,B,aa(abs(x)-.02));}
  else if(k<6.){vec2 g=u/.1;float r=floor(g.y);vec2 q=vec2(fract(g.x+mod(r,2.)*.5)-.5,fract(g.y)-.5)*.1;float an=atan(q.y,q.x);a=mix(A,B,aa(length(q)-.022*(1.-.4*cos(an*5.))));}
  if(vPart==0&&vO.y<.115)a=B;a*=.8+.35*n2.r;}
 else if(vMat==P_clothB){a=B*(.8+.35*n.r);}
 else if(vMat==P_cap){float x=rep(vU.y,.22);a=mix(A,B,aa(abs(x)-.05))*(.8+.35*n.r);}
 else if(vMat==P_accent){a=acc*(.8+.3*n.r);}
 else if(vMat==P_ink){a=vec3(.02,.015,.02);rough=.3;fuzz=0.;}
 else if(vMat==P_brass){a=vec3(.93,.62,.24);metal=1.;rough=.28;fuzz=0.;}
 else if(vMat==P_steel){a=vec3(.62,.64,.68);metal=1.;rough=.3;fuzz=0.;}
 else if(vMat==P_wax){a=vec3(.92,.84,.68);rough=.5;E=vec3(1.,.5,.18)*vV.z*smoothstep(.02,.16,vO.y)*.9;fuzz=0.;}
 else if(vMat==P_flame){float k=(vO.y-.165)/.092;o=vec4(mix(vec3(1.,.42,.10)*4.,vec3(1.,.72,.34)*9.,smoothstep(1.,.15,k))*vV.z,1.);if(vV.z<.02)discard;return;}
 else if(vMat==P_white){a=vec3(.86,.83,.76)*(.85+.2*n.r);}
 else if(vMat==P_glass){a=vec3(.10,.17,.18);rough=.06;fuzz=0.;E=uAmb*.2;}
 else if(vMat==P_brolly){a=mix(swatch(s*13.7),mix(swatch(s*13.7+.4),vec3(.85,.74,.52),.6),step(.55,h1(s*9.))*step(.5,fract(vU.x*.5)));a*=.85+.2*n.r;fuzz=.1;E=a*vL.w*.05;float t=max(0.,1.-length(vO-vec3(0.,.45,.2))*.9);E+=a*(vec3(1.,.62,.32)*vV.z*(t*1.8+.22));}
 else if(vMat==P_leather){a=mix(vec3(.30,.12,.05),vec3(.10,.17,.14),step(.6,h1(s*5.)))*(.75+.4*n.r);rough=.45;fuzz=0.;}
 else if(vMat==P_fur){a=mix(vec3(.46,.24,.09),vec3(.62,.5,.36),step(.5,h1(s*3.)))*(.7+.5*n.r);fuzz=.6;}
 else if(vMat==P_orange){a=vec3(.95,.28,.03);rough=.3;}
 else if(vMat==P_leaf){a=vec3(.09,.22,.06)*(.8+.4*n.r);rough=.5;}
 else if(vMat==P_clay){a=vec3(.52,.21,.11);}
 else if(vMat==P_wood){a=vec3(.32,.15,.06);rough=.4;fuzz=0.;}
 else if(vMat==P_moon){a=vec3(.9,.85,.7);E=vec3(1.,.82,.5)*(1.1+.8*texture(uNoise,vO.xy*1.3).r);}
 else if(vMat==P_sheet){a=vec3(.80,.79,.76)*(.88+.18*n.r);}
 // lamp (vL: where it is from here, how bright), own candle, night
 vec3 l=vL.xyz-vP;float d2=dot(l,l);l*=inversesqrt(d2+1e-6);vec3 lc=vec3(1.,.64,.33)*vL.w*3.1;
 float wrap=max(dot(N,l)*.62+.38,0.);vec3 light=lc*(wrap/(d2+.35)*.95+.055*(1.+.4*N.y));
 vec3 c=vC-vP;float c2=dot(c,c);c*=inversesqrt(c2+1e-6);vec3 cc=vec3(1.,.52,.18)*vV.z*.30;float cw=max(dot(N,c)*.6+.4,0.);light+=cc*cw/(c2+.13);
 light+=uAmb*(.75+.45*N.y+.3*N.z)*1.5*(1.+vGain);
 float ao=mix(1.,smoothstep(-.1,.5,vP.y+.12),.45)*mix(.75,1.,smoothstep(-.6,.2,N.y));light*=ao;
 float al=rough*rough;vec3 F0=mix(vec3(.04),a,metal),S=vec3(0);{vec3 H=normalize(l+V);float nh=max(dot(N,H),0.),q=nh*nh*(al*al-1.)+1.;S+=lc*al*al/(3.14*q*q+1e-4)*max(dot(N,l),0.)/(d2+.3)*.35;}{vec3 H=normalize(c+V);float nh=max(dot(N,H),0.),q=nh*nh*(al*al-1.)+1.;S+=cc*al*al/(3.14*q*q+1e-4)*max(dot(N,c),0.)/(c2+.05)*.3;}
 float rim=pow(1.-clamp(dot(N,V),0.,1.),3.);vec3 col=a*(1.-metal)*light+F0*S+a*light*rim*fuzz*1.6+uAmb*rim*fuzz*.8;
 if(metal>.5){vec3 R=reflect(-V,N);col+=a*(lc*(.06+.5*pow(max(dot(R,l),0.),6.))/(d2*.3+.6)+uAmb*(.6+.8*smoothstep(0.,.9,R.y))+cc*.5*pow(max(dot(R,c),0.),4.)/(c2+.1));}
 o=vec4(col+E,1.);}`;

// The night above the hotel.
export const SKY_FS = COMMON + `
in vec2 q;out vec4 o;uniform vec4 uView;uniform float uHigh,uAspect,uHz;uniform vec2 uPan;
void main(){
 vec2 p=(q-.5)*vec2(uAspect,1.);float y=(q.y-uHz)/(1.05-uHz);
 vec3 lo=mix(vec3(.36,.125,.085),vec3(.10,.05,.13),uHigh),mid=mix(vec3(.085,.036,.085),vec3(.030,.028,.085),uHigh),hi=vec3(.012,.012,.036);
 vec3 c=mix(lo,mid,smoothstep(-.05,.42,y));c=mix(c,hi,smoothstep(.3,1.05,y));
 vec2 w=p*.55+uPan;float n=texture(uNoise,w*vec2(.30,.62)+uTime*.0007).b*.6+texture(uNoise,w*vec2(.8,1.7)-uTime*.0011).r*.4;c+=mix(vec3(.17,.06,.055),vec3(.03,.035,.09),clamp(y*1.2+uHigh*.5,0.,1.))*smoothstep(.45,.78,n)*.75;
 float cl=1.-.75*smoothstep(.45,.78,n);
 for(int i=0;i<3;i++){float s=i==0?26.:i==1?47.:88.;vec2 g=(p+uPan*(.4+.2*float(i)))*s,k=floor(g);float h=h2(k+float(i)*17.);if(h>.86){vec2 r=fract(g)-.5-(vec2(h2(k+3.1),h2(k+7.7))-.5)*.6;float m=pow(h2(k+1.7),6.)*2.2+.12;float tw=.72+.28*sin(uTime*(1.+3.*h2(k+5.))+h*90.);float d=length(r)/s*uView.y;c+=mix(vec3(.65,.75,1.),vec3(1.,.8,.6),h2(k+9.))*m*tw*exp(-d*d*.9)*cl*smoothstep(.0,.35,y+uHigh*.4)*1.3;}}
 o=vec4(c,1.);}`;

export const POST_DOWN = 'in vec2 q;out vec4 o;uniform sampler2D uT;uniform vec2 uD;uniform float uFirst;void main(){vec3 c=vec3(0);float w=0.;for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){vec3 s=min(texture(uT,q+vec2(i,j)*uD).rgb,vec3(40.));float k=(i==0?2.:1.)*(j==0?2.:1.);if(uFirst>.5)k/=1.+.25*max(s.r,max(s.g,s.b));c+=s*k;w+=k;}c/=w;if(uFirst>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(.55,1.8,l);}o=vec4(c,1.);}';
export const POST_UP = 'in vec2 q;out vec4 o;uniform sampler2D uT;uniform vec2 uD;uniform float uK;void main(){vec3 c=vec3(0);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)c+=texture(uT,q+vec2(i,j)*uD).rgb*(i==0?2.:1.)*(j==0?2.:1.);o=vec4(c/16.*uK,1.);}';
export const POST_OUT = COMMON + `in vec2 q;out vec4 o;uniform sampler2D uT,uB;uniform float uFade,uAspect;uniform vec2 uRes;
vec3 tone(vec3 x){x*=1.12;const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(b*x,0.,1.);}
void main(){vec3 c=texture(uT,q).rgb;vec3 b=texture(uB,q).rgb;c+=b*.55;vec2 p=(q-.5)*vec2(min(uAspect,1.6)/1.6,1.);c*=1.-.55*smoothstep(.25,.95,length(p)*1.15);c=tone(c*uFade);c=pow(c,vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.18);
 float g=h2(gl_FragCoord.xy+fract(uTime*7.31)*vec2(317.,211.))+h2(gl_FragCoord.xy*1.7+fract(uTime*3.17)*vec2(131.,417.))-1.;c+=g*.022*(1.-.5*c);o=vec4(c,1.);}`;

// Floors too small to furnish: a warm dust of windows, thinning out to a line.
export const DUST_VS = 'uniform mat4 uPV;uniform vec4 uRect;out vec2 vW;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vW=mix(uRect.xy,uRect.zw,q);gl_Position=uPV*vec4(vW,-.002,1.);}';
export const DUST_FS = FRAG + `in vec2 vW;out vec4 o;uniform float uPxm,uNight,uK,uHush;uniform uint uI;uniform vec4 uWave;
float hu(uint x){x^=x>>16;x*=0x7feb352dU;x^=x>>15;x*=0x846ca68bU;x^=x>>16;return float(x&0xffffffu)/16777216.;}
void main(){float d=max(6.-vW.y,1e-6),f=max(log2(6./d),0.),fl=min(floor(f),24.),s=exp2(-fl),X=vW.x/(4.*s);int id=int(floor(X));vec2 q=vec2(X-floor(X),(vW.y-6.*(1.-s))/(3.*s));float px=4.*s*uPxm,k=uK+fl;
 uint u=(uI<<uint(fl))+uint(id);float h=hu(u*7u+uint(k)*7919u),h_=hu(u*13u+uint(k)*104729u+5u);
 float a=uWave.x-uWave.z*clamp(k-uWave.y,0.,16.),on=smoothstep(0.,.3,a)*(1.-smoothstep(0.,9.,uWave.w));float p=max(uNight,on)*(1.-uHush);
 vec3 warm=mix(vec3(1.,.50,.20),vec3(1.,.72,.42),h_),wall=.5+.5*cos(vec3(0.,1.9,4.1)+h_*6.2832),mean=vec3(.045,.030,.045)+vec3(.80,.36,.16)*(.42*p);
 float fr=step(.03,q.x)*step(q.x,.97)*step(q.y,.92);vec2 lq=(q-vec2(.3+.4*h_,.4))*vec2(3.2,2.6);vec3 c=mix(vec3(.085,.050,.036),mix(vec3(.030,.026,.046),warm*mix(vec3(.55),wall,.55)*(.22+1.5*exp(-dot(lq,lq)*2.)),step(h,p)),fr);
 float det=smoothstep(2.,7.,px);vec2 g=floor(gl_FragCoord.xy/1.5);float tw=h2(g+floor(uTime*7.)*3.7);c=mix(mean*(.72+.5*h2(g)+2.6*pow(tw,14.)*(.3+p)),c,det);
 c+=vec3(1.,.60,.27)*exp(-d*uPxm*.6)*(.45+1.7*p);o=vec4(c,1.);}`;
export const BLOB_VS = 'layout(location=5)in vec3 iP;layout(location=6)in vec2 iR;uniform mat4 uPV;out vec3 v;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;v=vec3(q,iR.y);gl_Position=uPV*vec4(iP+vec3(q.x*iR.x,0.,q.y*iR.x*.8),1.);}';
export const BLOB_FS = 'in vec3 v;out vec4 o;void main(){float d=length(v.xy);o=vec4(0,0,0,v.z*(1.-smoothstep(.1,1.,d)));}';
export const NUM_VS = 'layout(location=5)in vec4 iP;layout(location=6)in vec4 iU;uniform mat4 uPV;out vec2 v;out float a;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);v=mix(iU.xy,vec2(iU.z,1.),q);a=iU.w;gl_Position=uPV*vec4(iP.xy+iP.zw*q,.05*iP.w,1.);}';
export const NUM_FS = 'in vec2 v;in float a;out vec4 o;uniform sampler2D uT;void main(){float t=texture(uT,v).r;o=vec4(vec3(1.,.74,.38)*.95,1.)*t*a;}';
export const MOTE_VS = 'layout(location=5)in vec4 iP;layout(location=6)in vec4 iC;uniform mat4 uPV;out vec2 v;out vec4 c;void main(){v=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;c=iC;gl_Position=uPV*vec4(iP.xyz+vec3(v*iP.w,0.),1.);}';
export const MOTE_FS = 'in vec2 v;in vec4 c;out vec4 o;void main(){float d=max(0.,1.-dot(v,v));o=c*d*d;}';
