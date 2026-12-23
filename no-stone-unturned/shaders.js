// Shapes of the place, shared with main.js. The dome is a cap of a sphere centred on the origin; stones hang on its inside.
export const S = 150, EDGE = 140 / S, RIM = S * Math.sin(EDGE), SPRING = S * Math.cos(EDGE), FLOOR = -170;
const PLACE = `
const float S=${S.toFixed(1)},EDGE=${EDGE.toFixed(6)},RIM=${RIM.toFixed(4)},SPRING=${SPRING.toFixed(4)},FLOOR=${FLOOR.toFixed(1)},PI=3.14159265,TAU=6.2831853;
float hash(float n){return fract(sin(n*12.9898)*43758.5453);}
float hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*noise(p);p=p*2.03+17.;a*=.5;}return s;}`;

// What a polished surface sees: the flame, the ring of lamps, the windows, and the candles people have left on the floor.
const LIGHT = `
uniform vec3 uFlame,uCam,uSky;uniform float uCandle,uLamps,uDay,uTime,uVotive;
const vec3 WARM=vec3(1.,.60,.26);
vec3 seen(vec3 p,vec3 r,float soft){
  vec3 l=uFlame-p;float d=length(l),k=max(0.,dot(r,l/d));
  float w=mix(110.,9.,soft)*(.5+d/90.);
  vec3 c=WARM*uCandle*(exp((k-1.)*w)*mix(11.,1.5,soft)+.9*exp((k-1.)*w*.12));
  float A=dot(r.xz,r.xz)+1e-5,B=dot(p.xz,r.xz),C=dot(p.xz,p.xz)-RIM*RIM,t=(-B+sqrt(max(0.,B*B-A*C)))/A;
  vec3 h=p+r*t;float a=atan(h.z,h.x),y=h.y-SPRING;
  float lamp=exp(-pow((y+7.)/mix(3.,11.,soft),2.))*(.15+.85*pow(.5+.5*cos(a*32.),3.));
  c+=WARM*uLamps*lamp*mix(9.,2.,soft);
  float win=smoothstep(.1,.7,cos(a*16.+PI))*smoothstep(-74.,-60.,y)*smoothstep(-16.,-28.,y);
  c+=uSky*win*uDay*.8;
  if(h.y<FLOOR){t=(FLOOR-p.y)/min(r.y,-1e-3);vec2 q=(p+r*t).xz*.09;float v=max(0.,sin(q.x+1.3*sin(q.y*.7))*sin(q.y+1.1*sin(q.x*.8+uTime*.05)));c+=vec3(1.,.66,.32)*uVotive*(.05+.35*v+5.*v*v*v*v*v*v*v*v);}
  else c+=WARM*.012*(uLamps+uCandle);
  return c;
}
// Light arriving on a matt surface.
vec3 falls(vec3 p,vec3 n){
  vec3 l=uFlame-p;float d2=dot(l,l),c=max(0.,(dot(n,l)/sqrt(d2)+.25)/1.25);
  vec3 e=vec3(1.,.70,.40)*uCandle*c*5600./(d2+1900.)*min(1.,.30+d2*.0004);
  float rim=length(p.xz)/RIM;
  e+=vec3(1.,.70,.40)*uLamps*(.12+.5*pow(rim,8.));
  e+=uSky*uDay*.07+vec3(1.,.78,.55)*uVotive*.16;
  return e;
}`;

export const stoneVS = PLACE + `
layout(location=0)in vec3 aV;layout(location=1)in vec3 aF;
layout(location=2)in vec2 aXA;layout(location=3)in vec4 aSA;layout(location=4)in vec4 aMA;
layout(location=5)in vec2 aXB;layout(location=6)in vec4 aSB;layout(location=7)in vec4 aMB;
layout(location=8)in vec2 aT; // when it starts, and which way it rolls
uniform mat4 uVP;uniform vec3 uCam;uniform float uTime,uBeat,uDur,uBlink,uBreath;uniform vec2 uGaze,uPtr,uDayNo;uniform int uMode; // 0 turning, 1 falling, 2 rising
uniform float uRotA[8],uRotB[8];uniform vec4 kColour[64];
out vec3 vP,vN,vT,vB;out vec2 vUv;flat out vec2 vDim;flat out vec4 vCol;flat out float vSeed;out float vDeep;flat out float vRoll;
struct Slot{vec2 p;float a;vec2 wh;int col;bool lid;};
Slot read(vec2 x,vec4 s,vec4 m,float rot[8]){
  Slot o;o.p=x*284.-142.;int b=int(m.w+.5),rate=b&15;float q=rot[(b>>4)&7];vec2 d=(m.xy-128.)/20.;
  if(rate==8)o.p+=uGaze*d.x;else if(rate>0)o.p+=d*sin(uBeat*float(rate)+m.z*TAU/256.);
  float c=cos(q),z=sin(q);o.p=vec2(o.p.x*c-o.p.y*z,o.p.x*z+o.p.y*c);o.a=(s.x+.5)*PI/256.+q;o.wh=s.yz/64.;o.col=int(s.w+.5);o.lid=b>127;return o;}
vec3 spin(vec3 v,vec3 k,float a){float c=cos(a),s=sin(a);return v*c+cross(k,v)*s+k*dot(k,v)*(1.-c);}
void main(){
  float id=float(gl_InstanceID),h=hash(id*.013+.1),h2=hash(id*.017+3.7),h3=hash(id*.011+7.3);
  Slot s;float tau=uTime-aT.x,p=0.;vec4 colA,colB;float seedA=hash(id*.019+uDayNo.x*1.7),seedB=hash(id*.019+uDayNo.y*1.7);
  if(uMode==2){s=read(aXB,aSB,aMB,uRotB);colA=colB=kColour[s.col];seedA=seedB;}
  else{
    s=read(aXA,aSA,aMA,uRotA);colA=kColour[s.col];colB=colA;
    if(uMode==0&&tau>0.){
      p=clamp(tau/uDur,0.,1.);p=p*p*(3.-2.*p);
      Slot n=read(aXB,aSB,aMB,uRotB);colB=kColour[n.col];float da=n.a-s.a;da-=PI*floor(da/PI+.5);
      s.p=mix(s.p,n.p,p);s.a+=da*p;s.wh=mix(s.wh,n.wh,p);
    }else if(s.lid&&uBlink>0.){p=clamp(uBlink*1.7-(11.-s.p.y)*.09,0.,1.);colB=kColour[36];}
  }
  // the roll: a quarter turn about whichever edge faces the wave
  vec2 way=vec2(cos(aT.y),sin(aT.y)),ax=vec2(cos(s.a),sin(s.a));float wt=dot(way,ax),wb=dot(way,vec2(-ax.y,ax.x));
  vec3 v=aV,f=aF,in3;float ang=p*PI*.5,c=cos(ang),z=sin(ang);
  if(abs(wt)>abs(wb)){float g=sign(wt);z*=g;v=vec3(v.x*c+v.z*z,v.y,-v.x*z+v.z*c);f=vec3(f.x*c+f.z*z,f.y,-f.x*z+f.z*c);in3=vec3(-g,0,0);vUv=aF.z>.5?aV.xy:vec2(aV.z*g,aV.y);if(aF.y!=0.)vUv=aV.xz;}
  else{float g=wb<0.?1.:-1.;z*=g;v=vec3(v.x,v.y*c-v.z*z,v.y*z+v.z*c);f=vec3(f.x,f.y*c-f.z*z,f.y*z+f.z*c);in3=vec3(0,g,0);vUv=aF.z>.5?aV.xy:vec2(aV.x,-aV.z*g);if(aF.x!=0.)vUv=aV.zy;}
  bool front=aF.z>.5,next=dot(aF,in3)>.5;
  vCol=front?colA:next?colB:(p<.5?colA:colB);if(!front&&!next&&vCol.a>.5&&vCol.a<2.5)vCol=vec4(.10,.13,.06,0.);
  vSeed=front?seedA:next?seedB:h;
  float big=step(.01,s.wh.x),r=max(length(s.p),1e-4),th=r/S,sq=sin(th)/max(th,1e-4);vec2 e2=s.p/r;
  vec3 er=vec3(cos(th)*e2.x,-sin(th),cos(th)*e2.y),ep=vec3(-e2.y,0.,e2.x),n=-vec3(sin(th)*e2.x,cos(th),sin(th)*e2.y),P=-n*S;
  float a1=dot(ax,e2),a2=dot(ax,vec2(-e2.y,e2.x));vec3 T=er*a1+ep*a2,B=-er*a2+ep*a1;
  vec2 dim=s.wh*.5*.885*vec2(mix(1.,sq,a2*a2),mix(1.,sq,a1*a1));float deep=.42*big;
  // no two are set quite level, a draught goes over them, and they lean from the hand
  float sd=mix(seedA,seedB,p);vec2 lean=(vec2(fract(sd*91.7),fract(sd*57.3))-.5)*.30;
  vec2 off=s.p-uPtr;off*=.17*exp(-dot(off,off)/70.)/(length(off)+1.);
  vec2 w=vec2(sin(uBreath+s.p.x*.07+s.p.y*.03),sin(uBreath*.83-s.p.y*.08+s.p.x*.02))*.03+off*4.;
  if(uMode==0&&tau>uDur)w+=way*.22*exp(-(tau-uDur)*2.6)*sin((tau-uDur)*13.);
  lean+=vec2(dot(w,ax),dot(w,vec2(-ax.y,ax.x)));
  float up=.05+.13*fract(sd*23.1)+1.7*sin(PI*p)*(uMode==0&&tau>0.?1.:.35);
  vec3 loc=vec3(v.xy*dim,v.z*deep-deep+up);loc.z+=dot(v.xy*dim,lean)*.45;
  vec3 N=normalize(f+vec3(lean,0.)*f.z),q=loc.x*T+loc.y*B,at=P+n*0.;
  vec3 W=P+q+n*loc.z;N=N.x*T+N.y*B+N.z*n;vRoll=uMode==0&&tau>0.?sin(PI*p):0.;vDeep=loc.z;
  if(uMode==1&&tau>0.){
    vec3 k=normalize(vec3(h,h2,h3)-.5);float a=tau*(2.+7.*h2);vec3 m=q+n*(loc.z);m=spin(m,k,a);N=spin(N,k,a);T=spin(T,k,a);B=spin(B,k,a);
    W=P+m+n*min(tau*9.,3.+4.*h)+vec3(h2-.5,0.,h3-.5)*tau*9.;W.y-=75.*tau*tau;vDeep=1.;
    if(W.y<FLOOR-20.)W=vec3(0.,-9e3,0.);
  }
  if(uMode==2){
    float e=clamp(tau/2.6,0.,1.);if(e<=0.)W=vec3(0.,-9e3,0.);
    else if(e<1.){
      float g=1.-e,k3=g*g*g;vec3 k=normalize(vec3(h,h2,h3)-.5);float a=-k3*(9.+9.*h2);vec3 m=spin(q+n*loc.z,k,a);N=spin(N,k,a);T=spin(T,k,a);B=spin(B,k,a);
      float ta=atan(e2.y,e2.x)+k3*(3.2+1.2*h)+g*g*.6,tr=mix(length(P.xz),24.+78.*h3,smoothstep(0.,1.,g*1.15))+2.5*sin(e*9.+h*6.)*g,ty=mix(P.y,FLOOR-30.,g*g*(1.6-.6*g));
      W=vec3(cos(ta)*tr,ty,sin(ta)*tr)+m+n*6.*g*e;vDeep=1.;
    }
  }
  vP=W;vN=N;vT=T;vB=B;vDim=abs(aF.z)>.5||next?dim:vec2(abs(aF.x)>.5?deep:dim.x,abs(aF.y)>.5?deep:dim.y);
  gl_Position=uVP*vec4(W,1.);
}`;

export const stoneFS = PLACE + LIGHT + `
in vec3 vP,vN,vT,vB;in vec2 vUv;flat in vec2 vDim;flat in vec4 vCol;flat in float vSeed;in float vDeep;flat in float vRoll;
out vec4 o;
void main(){
  vec3 n=normalize(vN),V=normalize(uCam-vP);
  vec2 q=vUv*vDim,fw=fwidth(q);float near=clamp(1.2-7.*max(fw.x,fw.y),0.,1.);
  // the face of a cut stone is never flat
  float s1=fract(vSeed*17.3),s2=fract(vSeed*41.9),s3=fract(vSeed*73.1),s4=fract(vSeed*113.7);
  vec2 g=vUv*(vec2(s1,s2)-.35)*.16;float edge=0.,wear=0.;
  if(near>0.){
    vec2 e=vDim-abs(q)+(noise(q*9.+vSeed*90.)-.5)*.07;float m=min(e.x,e.y);
    edge=smoothstep(.055,-.005,m)*near;g+=(e.x<e.y?vec2(sign(q.x),0.):vec2(0.,sign(q.y)))*edge*.9;
    vec2 k=q*5.+vSeed*300.;float a=noise(k),b=noise(k+vec2(.15,0.)),c=noise(k+vec2(0.,.15));g+=vec2(a-b,a-c)*near*(vCol.a>.5?.42:.22);
    k=q*21.+vSeed*70.;a=noise(k);wear=smoothstep(.78,.9,a)*near;
  }
  vec3 N=normalize(n+vT*g.x+vB*g.y);float nv=dot(N,V);if(nv<0.){N=normalize(N-V*nv*1.02);nv=.02;}
  vec3 R=reflect(-V,N),alb=vCol.rgb*(.72+.5*s3);float f=pow(1.-max(nv,0.),5.);
  float bed=smoothstep(-.85,.0,vDeep)*.9+.1;vec3 e=falls(vP,N)*bed,c;
  if(vCol.a<.5){ // glass: colour from inside, a hard shine on top
    alb=mix(alb,alb*alb*1.5+alb*.2,.35)*(1.+near*(noise(q*13.+vSeed*50.)-.5)*.5);
    c=alb*e*1.15+seen(vP,R,.10)*(.018+.5*f)*bed+alb*pow(max(0.,dot(N,normalize(uFlame-vP))),3.)*uCandle*.25*bed;
  }else if(vCol.a<2.5){ // leaf under glass
    vec3 m=vCol.rgb;if(vCol.a<1.5)m=mix(m,m*vec3(1.05,.74,.42),s3*.75);else m=mix(m*1.15,m*vec3(.62,.74,1.),s3);
    c=m*(seen(vP,R,.02+.26*s4*s4)*(.45+1.1*s3)+e*.17)*bed;if(vCol.a<1.5)c=mix(c,vec3(.32,.07,.03)*e*.6,wear*.8);else c+=vec3(.5,.6,.75)*e*.16*bed;
    c+=seen(vP,normalize(R+vT*.1),0.)*.03;
  }else if(vCol.a<3.5)c=alb*(e*(1.+near*(noise(q*vec2(4.,11.)+vSeed*60.)-.5)*.35)+seen(vP,R,.6)*.05);
  else{ // mother-of-pearl
    vec3 ir=.5+.5*cos(TAU*(nv*1.6+s1+q.x*.25+vec3(0.,.33,.67)));c=mix(vec3(.95,.9,.85),ir,.28)*(e*.8+seen(vP,R,.25)*.5)*bed;
  }
  c*=1.-edge*.25;
  c+=vRoll*(vec3(1.,.56,.20)*(.05+7.5*pow(s2,15.))+vCol.rgb*.45); // every stone catches the light once as it goes over
  o=vec4(min(c,vec3(60.)),1.);
}`;

// The mortar bed, and what is painted on it.
export const groutVS = PLACE + `layout(location=0)in vec2 aV;uniform mat4 uVP;out vec3 vP;out vec2 vL;
void main(){float th=aV.x*(EDGE+.012);vec3 d=vec3(sin(th)*cos(aV.y),cos(th),sin(th)*sin(aV.y));vP=d*(S+.62);vL=vec2(cos(aV.y),sin(aV.y))*th*S;gl_Position=uVP*vec4(vP,1.);}`;
export const groutFS = PLACE + LIGHT + `in vec3 vP;in vec2 vL;uniform sampler2D uPaint;uniform float uBare,uSnore;out vec4 o;
void main(){
  vec3 n=-normalize(vP);vec2 q=vL;q.y-=uSnore*2.6*exp(-pow((q.x+8.)/21.,2.))*smoothstep(2.,18.,q.y)*smoothstep(54.,42.,q.y); // he breathes
  vec4 paint=texture(uPaint,q/284.+.5);
  float a=fbm(vL*.16),b=fbm(vL*.16+vec2(.12,0.)),c=fbm(vL*.16+vec2(0.,.12)),d=noise(vL*2.2);
  float r=length(vL);vec3 er=normalize(vec3(vP.x,0.,vP.z)+1e-4);n=normalize(n+(er*(vL.x*(a-b)+vL.y*(a-c))/(r+.1)+vec3(a-b,0.,a-c))*1.1);
  vec3 lime=mix(vec3(.50,.43,.35),vec3(.66,.60,.52),a)*(.86+.2*d);lime=mix(lime,paint.rgb,paint.a*(.62+.38*smoothstep(.25,.6,d+a*.4)));
  vec3 e=falls(vP,n);o=vec4(lime*e*mix(.07,.42,uBare),1.);
}`;

// The drum the dome stands on: sixteen windows between gold piers, seen from far below.
export const drumVS = PLACE + `layout(location=0)in vec2 aV;uniform mat4 uVP;out vec3 vP;out vec2 vL;
void main(){float y=aV.x*-265.,a=RIM+1.4;vP=vec3(cos(aV.y)*a,SPRING+y,sin(aV.y)*a);vL=vec2(aV.y,y);gl_Position=uVP*vec4(vP,1.);}`;
export const drumFS = PLACE + LIGHT + `in vec3 vP;in vec2 vL;uniform vec3 uZenith;uniform float uStars;out vec4 o;
void main(){
  float a=vL.x,y=vL.y,bay=a*16./TAU,i=floor(bay),x=(fract(bay)-.5)*TAU*RIM/16.;vec3 inw=-vec3(cos(a),0.,sin(a)),along=vec3(-sin(a),0.,cos(a)),V=normalize(uCam-vP);
  // window: a tall round-headed opening
  float head=-29.,hw=10.5,d=y>head?length(vec2(x,y-head))-hw:max(abs(x)-hw,-72.-y);
  vec2 st=vec2(a*RIM,y);vec3 n=inw,c;float kind=1.;vec3 col=vec3(1.,.70,.30);
  float band=y>-1.6?0.:y>-3.2?1.:y>-10.?2.:y>-11.6?1.:y>-82.?3.:y>-84.?1.:y>-93.?4.:y>-95.?1.:5.;
  if(d<0.){
    vec2 w=vec2(x,y);vec2 k=fract(w/5.25)-.5;float gl=smoothstep(.485,.455,length(k))+smoothstep(.15,.11,length(abs(k)-.5)); // a pierced screen of roundels
    gl*=1.-.5*smoothstep(.30,.27,abs(length(k)-.0)-.0)*smoothstep(.23,.26,length(k));vec3 sky=mix(uSky,uZenith,smoothstep(-70.,-15.,y));float sp=step(.985,hash2(floor(vec2(x*1.6+i*50.,y*1.6))))*uStars;
    c=(sky*(.75+.25*noise(w*.6+i*9.))+sp*vec3(.9,.95,1.)*1.6)*gl*uDay*.20;c+=WARM*.006*(1.-gl);
    c*=(.35+.65*smoothstep(0.,-2.2,d))*mix(1.,.5,smoothstep(-20.,-75.,y));o=vec4(c,1.);return;
  }
  float sz=band==3.||band==2.?1.35:1.15;vec2 g=st/sz;
  if(d<4.&&band==3.){float an=y>head?atan(x,y-head)*(hw+2.):y-head;g=vec2(an*.9,d*.98)/1.;}
  g.x+=.5*mod(floor(g.y),2.);vec2 id=floor(g),f=abs(fract(g)-.5);float fw=max(fwidth(st.y),fwidth(st.x))/sz,h=hash2(id+band*31.),h2=hash2(id+7.+band),h3=hash2(id*1.7+3.);
  if(band==0.)col=vec3(.62,.56,.48),kind=0.;
  else if(band==1.)col=vec3(1.,.74,.34);
  else if(band==2.){float k=fract(a*96./TAU);bool leaf=length(vec2((k-.5)*7.6,(y+6.5)*1.))<2.4;kind=leaf?1.:0.;col=leaf?vec3(1.,.78,.4):vec3(.03,.06,.30);}
  else if(band==3.){
    if(d<1.){kind=1.;col=vec3(1.,.8,.45);}else if(d<3.){kind=0.;float k=y>head?atan(x,y-head)*14.:y;col=sin(k*1.2)>0.?vec3(.45,.02,.03):vec3(.02,.22,.12);}else if(d<4.){kind=1.;col=vec3(1.,.8,.45);}
    else{ // a cypress on every pier
      float px=abs(x)-TAU*RIM/32.,ty=(y+78.)/58.,w=6.2*pow(max(0.,sin(PI*pow(clamp(ty,0.,1.),.55))),.8);if(ty>0.&&ty<1.&&abs(px)<w){kind=0.;col=abs(px)>w-1.4?vec3(.01,.07,.03):mix(vec3(.03,.22,.07),vec3(.15,.38,.08),step(.5,h3));}else if(y<-76.){kind=0.;col=vec3(.02,.12,.05);}
    }
  }else if(band==4.){float k=fract(a*48./TAU);kind=0.;col=length(vec2((k-.5)*15.,(y+88.5)))<2.2?vec3(.40,.03,.04):vec3(.30,.27,.23);}
  else{kind=0.;float k=fract(a*32./TAU);col=mix(vec3(.16,.12,.11),vec3(.26,.20,.18),fbm(vec2(k*9.+floor(a*32./TAU)*7.,y*.09)));col*=smoothstep(.0,.02,min(k,1.-k));}
  vec2 l=(vec2(h,h2)-.5)*.26;n=normalize(n+along*l.x+vec3(0.,l.y,0.));vec3 R=reflect(-V,n),e=falls(vP,n)+WARM*uLamps*.35*exp(-pow((y+9.)/16.,2.));
  float gap=band==5.?1.:mix(.55,smoothstep(.5,.42,max(f.x,f.y)),clamp(1.3-3.*fw,0.,1.));
  float wink=pow(.5+.5*sin(TAU*(h3*7.+dot(uCam.xz,vec2(h,h2)-.5)*.35)),18.);
  c=kind>.5?col*(seen(vP,R,.12)*(.2+1.1*h3)*1.3+e*.10+vec3(1.,.66,.32)*uLamps*wink*2.6*exp(-pow((y+4.)/26.,2.))):col*(.6+.7*h3)*e*.34;
  c*=gap*smoothstep(0.,-1.2,y-.4)*.42;c*=mix(1.,.16,smoothstep(-14.,-120.,y));o=vec4(c,1.);
}`;

// Flames: the one you hold, and thirty-two that do not move.
export const flameVS = PLACE + `layout(location=0)in vec2 aV;uniform mat4 uVP;uniform vec3 uFlame,uRight,uUp;uniform vec2 uBend;uniform float uLamps,uCandle,uSize,uTime;out vec2 vL;flat out float vK,vI;
void main(){float i=float(gl_InstanceID);vec3 c;float z;vI=i;
  if(gl_InstanceID==0){c=uFlame;z=uSize;vK=uCandle;}else{float a=(i-.5)*TAU/32.;c=vec3(cos(a)*(RIM-3.4),SPRING-7.,sin(a)*(RIM-3.4));z=2.7;vK=clamp(uLamps*33.-hash(i)*32.,0.,1.)*.62;}
  vL=aV*vec2(1.,1.);vec2 p=aV*z*3.2;float t=max(0.,aV.y);p+=(gl_InstanceID==0?uBend:vec2(.25*sin(uTime*2.+i*3.),0.))*t*t*z*2.2;
  gl_Position=vK>0.?uVP*vec4(c+uRight*p.x+uUp*p.y,1.):vec4(2.,2.,2.,1.);if(gl_InstanceID==0)gl_Position.z=-gl_Position.w*.999;}`;
export const flameFS = PLACE + `in vec2 vL;flat in float vK,vI;uniform float uTime;out vec4 o;
void main(){vec2 p=vL*3.2;p.x+=.10*sin(p.y*3.-uTime*9.+vI*2.)*max(0.,p.y+.3);float y=(p.y+.85)/2.7,w=.62*pow(max(0.,sin(PI*pow(clamp(y,0.,1.),.62))),.9),d=abs(p.x)/max(w,.001);
  float body=y>0.&&y<1.?smoothstep(1.,.45,d):0.,core=y>.02&&y<.8?smoothstep(.62,.1,d)*smoothstep(.8,.35,y):0.;
  vec3 c=vec3(1.,.46,.12)*body*5.+vec3(1.,.86,.6)*core*(vI<.5?14.:7.)+vec3(.12,.25,1.)*exp(-pow(length(p-vec2(0.,-.72))/.28,2.))*1.2;
  float r=length(vL-vec2(0.,.04));c+=vec3(1.,.5,.18)*(.20*exp(-r*r*18.)+.05*exp(-r*r*5.))*smoothstep(1.,.6,r);o=vec4(c*vK,1.);}`;

export const screenVS = `out vec2 vUv;void main(){vUv=vec2(gl_VertexID==1?2:0,gl_VertexID==2?2:0);gl_Position=vec4(vUv*2.-1.,0.,1.);}`;
export const downFS = `in vec2 vUv;uniform sampler2D uTex;uniform vec2 uPx;uniform float uCut;out vec4 o;
vec3 g(vec2 d){vec3 c=min(texture(uTex,vUv+d*uPx).rgb,vec3(24.));if(uCut>0.){float l=max(c.r,max(c.g,c.b));c*=max(0.,l-uCut)/(l+.6);}return c;}
void main(){vec3 c=g(vec2(0))*4.;c+=(g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*2.;c+=g(vec2(-2,0))+g(vec2(2,0))+g(vec2(0,-2))+g(vec2(0,2));o=vec4(c/16.,1.);}`;
export const upFS = `in vec2 vUv;uniform sampler2D uTex;uniform vec2 uPx;uniform float uGain;out vec4 o;
void main(){vec3 c=vec3(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=texture(uTex,vUv+vec2(x,y)*uPx).rgb*float((2-abs(x))*(2-abs(y)));o=vec4(c/16.*uGain,1.);}`;
export const lastFS = PLACE + `in vec2 vUv;uniform sampler2D uScene,uBloom;uniform float uTime,uFade,uAspect;out vec4 o;
void main(){vec3 c=texture(uScene,vUv).rgb+texture(uBloom,vUv).rgb*.75;vec2 q=(vUv-.5)*vec2(min(uAspect,1.2),min(1./uAspect,1.2));c*=1.-.55*dot(q,q);
  c*=uFade;float hot=max(c.r,max(c.g,c.b));c=mix(c,vec3(1.,.86,.62)*hot,clamp((hot-1.6)*.045,0.,.5));float l=dot(c,vec3(.25,.6,.15));c=mix(vec3(l),c,1.08);c=max(c,0.);
  c=c*(1.+c*.09)/(1.+c*.62)*1.12;c=1.-exp(-c*1.35);c=pow(c,vec3(1./2.2));
  c+=(hash2(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.014;o=vec4(c,1.);}`;
