'use strict';
/* Cars, showroom, bunting, blower, the rock column, lettering, particles, trees, fish. */

SHADERS.propVS = COMMON + `
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aU;layout(location=3) in vec2 aM;
layout(location=4) in vec4 iA;layout(location=5) in vec4 iB;layout(location=6) in vec4 iC; // pos+yaw, colour+seed, scale, fossil, gone, tilt
uniform float uShadowPass,uSinkY;
out vec3 wp,nn,lp,ln;out vec2 uv;flat out vec2 mat;flat out vec4 col;flat out float fos;
vec3 cordPath(float t){
  if(canyon<=0.){float a=t*26.;vec3 p=vec3(-.2-a*.8+sin(a*.55)*1.1,.022,-.5-a*.95+cos(a*.42)*1.3-1.3);return mix(vec3(0,.06,-.48),p,smoothstep(0.,.03,t));}
  vec3 e=vec3(3.0,.05,3.7);float f=t*30.;                    // still plugged in to nothing
  if(f<6.){vec3 p=mix(vec3(.45,.05,.25),e,f/6.);p.xz+=vec2(sin(f*.9),cos(f*.7)-1.)*.30*sin(f/6.*PI);return p;}
  float d=f-6.;float sw=sin(time*1.1-d*.10)*.045*d;vec3 o=e+vec3(.26,0.,.34)*(1.-exp(-d*1.8))*2.4;return o+vec3(sw,-d*.98*smoothstep(0.,1.2,d)-.0,sw*.5);}
void main(){
  vec3 p=aP,n=aN;uv=aU;mat=aM;lp=aP;ln=aN;col=iB;fos=iC.y;
  int m=int(aM.x+.5);
  if(m==11){float t=aU.y;vec3 c=cordPath(t),d=normalize(cordPath(min(t+.004,1.))-cordPath(max(t-.004,0.))+1e-5);
    vec3 s=normalize(cross(d,abs(d.y)>.8?vec3(1,0,0):vec3(0,1,0))),u=cross(s,d);float r=t>.993&&canyon>0.?.055:.021;p=c+(s*aP.x+u*aP.y)*r;n=s*aN.x+u*aN.y;}
  else if(m==10){float ph=aU.x,tip=aU.y;float w=tip*tip;
    vec3 fl=vec3(sin(time*5.1+ph)*.10,0.,sin(time*6.3+ph*1.7)*.26+.16)*w;p+=fl;n=normalize(n+vec3(sin(time*5.1+ph+1.)*.5,.25*sin(time*6.3+ph*1.7+1.),0.)*tip);
    float dr=smoothstep(aM.y*.5+.1,aM.y*.5+.5,wreck);p.y-=dr*3.5;}
  if(m!=10&&m!=11&&m!=7&&fos<.5&&aM.y>0.&&aM.y<1.){
    float f=smoothstep(aM.y*.65,aM.y*.65+.35,wreck);                // parts come down in their own time
    float a=f*(aM.y-.45)*1.1;vec2 q=vec2(p.x-iA.x,p.y);q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;p.x=q.x+iA.x;p.y=q.y;
    p.y=mix(p.y,min(p.y,.25+aM.y*.5+.12*sin(p.x*2.)),f);}
  float ti=iC.w;if(ti!=0.){p.yz=mat2(cos(ti),sin(ti),-sin(ti),cos(ti))*p.yz;n.yz=mat2(cos(ti),sin(ti),-sin(ti),cos(ti))*n.yz;}
  p*=iC.x;float c=cos(iA.w),s=sin(iA.w);
  p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z)+iA.xyz;n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);
  if(m!=7&&m!=11&&fos<.5)p.y-=uSinkY;
  if(iC.z>0.&&iC.z<sNow)p=vec3(0,-999.,0);
  wp=p;nn=n;
  if(uShadowPass>.5){gl_Position=sunProj*vec4(p,1.);return;}
  if(reflPass>.5)p.y=-p.y;
  gl_Position=viewProj*vec4(p,1.);}`;

SHADERS.propFS = COMMON + LIGHT + STRATA + `
in vec3 wp,nn,lp,ln;in vec2 uv;flat in vec2 mat;flat in vec4 col;flat in float fos;out vec4 o;
uniform sampler2D uSign;uniform float uLights;
vec3 env(vec3 r,float lod){vec3 u=textureLod(uSky,skyUV(vec3(r.x,max(r.y,.01),r.z)),lod).rgb;
  vec3 g=ground*.35;return mix(g,u,smoothstep(-.10,.06,r.y));}
void main(){
  if(reflPass>.5&&wp.y<0.)discard;
  vec3 N=normalize(nn),V=normalize(camPos-wp);int m=int(mat.x+.5);
  bool back=!gl_FrontFacing;if(reflPass>.5)back=!back;
  if(m==10&&dot(N,V)<0.)N=-N;
  vec3 alb=vec3(.5),emit=vec3(0);float rough=.6,F0=.04,coat=0.,ao=1.;
  float gr=texture(uNoise,wp.xy*.31+wp.z*.17).r;
  if(m==0||m==1){
    alb=col.rgb;coat=1.;rough=.10;
    float ax=abs(lp.x+1.27)<abs(lp.x-1.30)?-1.27:1.30;
    if(m==0){
      float w=length(vec2(lp.x-ax,lp.y-.315));if(w<.40&&abs(lp.z)>.45){alb=vec3(.012);coat=0.;}
      if(lp.x>1.80&&lp.y>.60&&lp.y<.72&&abs(lp.z)>.46){alb=vec3(.20,.21,.22);rough=.05;F0=.2;}
      if(lp.x<-1.90&&lp.y>.60&&lp.y<.84&&abs(lp.z)>.40){alb=vec3(.35,.01,.01);emit=vec3(.8,.02,.01)*.35*(uLights+.3);}
      if(lp.x>1.93&&abs(lp.z)<.38&&lp.y>.36&&lp.y<.52){alb=vec3(.02);coat=.2;}
      if(abs(lp.y-.36)<.012&&abs(lp.x)<1.8)alb*=.35;
      if(lp.y<.30)alb*=.3;
      if(abs(lp.z)>.7&&lp.y<.92&&(abs(lp.x-.86)<.008||abs(lp.x+.18)<.008||abs(lp.x+1.0)<.008))alb*=.25;
    }else{
      float roof=smoothstep(1.33,1.36,lp.y);
      float pil=max(max(step(abs(lp.x+.22),.045),step(abs(lp.x+1.32),.07)),0.);
      float side=step(.55,abs(normalize(ln).z));
      bool gl=lp.y<1.345&&lp.y>.955&&!(pil>.5&&side>.5);
      float az=abs(lp.z);if(side<.5&&az>.60)gl=false;
      if(gl){alb=vec3(.012,.016,.018);rough=.03;F0=.05;
        if(lp.x>.3&&side<.5&&fos<.5){vec2 q=vec2(lp.z/.42,(lp.y-1.12)/.13);if(abs(q.x)<1.&&abs(q.y)<1.){float t=textureLod(uSign,vec2((.5-q.x*.5)*.24+.01+.25*floor(col.a*3.99),(q.y*.5+.5)*.22+.01),max(0.,log2(length(camPos-wp)*px*560.))).a;alb=mix(alb,vec3(1.,.93,.55),t);emit+=t*ambUp*.8;coat=mix(1.,.0,t);}}}
      else if(roof<.5&&side>.5)alb*=.5;
    }
    float rust=smoothstep(.62-decay*.5,.75-decay*.4,gr+.12*texture(uNoise,wp.xy*1.7).g)*step(.05,decay);
    alb=mix(alb,vec3(.16,.055,.02)*(.6+gr),rust);coat*=1.-rust*.95;alb=mix(alb,vec3(dot(alb,vec3(.33)))*1.2,decay*.35);
  }else if(m==2){alb=abs(lp.z)<.665?vec3(.002):vec3(.02);float r=length(vec2(lp.x-(lp.x<0.?-1.27:1.30),lp.y-.315));if(r<.20&&abs(lp.z)>.665){alb=vec3(.55);rough=.25;F0=.5;float sp=abs(sin(atan(lp.y-.315,lp.x-(lp.x<0.?-1.27:1.30))*2.5));alb*=mix(.15,1.,smoothstep(.25,.35,sp+step(r,.06)));}}
  else if(m==3){alb=vec3(.62,.60,.55)*(.8+.3*gr);}
  else if(m==4){alb=vec3(.015);rough=.03;F0=.06;coat=1.;
    vec2 q=uv;float dk=texture(uNoise,vec2(wp.x*.09,wp.y*.02)).r;
    vec3 inr=vec3(1.,.74,.42)*(.55+.6*q.y)*(.45+1.1*smoothstep(.35,.6,dk+q.y*.2));inr*=mix(1.,.35,smoothstep(.34,.30,q.y)*step(.42,texture(uNoise,vec2(wp.x*.13,.5)).g));
    for(int i=0;i<3;i++){float lx=fract(q.x*2.+.17*float(i));inr+=vec3(1.4,1.2,.9)*smoothstep(.06,.0,abs(q.y-.93))*step(.2,lx)*step(lx,.8);}
    emit=inr*1.15*uLights*step(mat.y*.6+.15,1.1-decay*1.2);
    float brk=step(texture(uNoise,uv*.16+mat.y).b*.7+mat.y*.4,wreck*1.4);if(brk>.5){alb=vec3(.01);coat=0.;F0=0.;}}
  else if(m==5){alb=vec3(.33,.34,.35);rough=.4;F0=.35;}
  else if(m==6){alb=vec3(.2);emit=N.y<-.4?vec3(1.,.86,.62)*9.*uLights:vec3(0);}
  else if(m==7){
    alb=vec3(.045,.05,.055);rough=.35;coat=.5;float a=atan(lp.x,lp.z);
    if(mat.y<.5){float b=step(.20,lp.y)*step(lp.y,.46);float st=step(.5,fract((a*2.1+lp.y*2.6)));alb=mix(alb,mix(vec3(.02),vec3(.85,.50,.02),st),b);
      if(lp.y>.645){alb=vec3(.02);coat=0.;}}
    else{alb=vec3(.03);float d=length(lp.xy-vec2(.09,.38));emit=vec3(.1,1.,.25)*3.*smoothstep(.022,.012,d)*step(.02,lampPos.y);
      if(length(lp.xy-vec2(-.05,.33))<.055)alb=vec3(.5,.02,.02);}
    float sandy=sat(sand+canyon+salt);alb=mix(alb,ground*1.3+.02,smoothstep(.35,.0,lp.y)*.6*sandy);
    alb=mix(alb,vec3(.13,.05,.02),smoothstep(.52,.62,gr)*sat(dfade*4.)*.7);}
  else if(m==8){vec4 t=texture(uSign,vec2(uv.x,uv.y*.72+.27));float fl=step(floor(uv.x*17.)/17.*.0+h11(floor(uv.x*17.)+3.)*.95,1.-decay*1.05);
    alb=mix(vec3(.02,.025,.10),t.rgb,t.a);emit=t.rgb*t.a*(.25+2.1*uLights)*fl;rough=.4;}
  else if(m==9){alb=vec3(.70,.68,.64);if(abs(lp.y-4.1)<.16)alb=vec3(.62,.03,.03);}
  else if(m==10){float s=fract(mat.y);int c=int(s*5.);alb=c==0?vec3(.85,.05,.05):c==1?vec3(.95,.85,.80):c==2?vec3(.03,.18,.70):c==3?vec3(.95,.62,.03):vec3(.03,.45,.18);rough=.6;
    emit=alb*alb*sunCol*sat(-dot(N,sunDir))*.42*mapShadow(wp,.002);}
  else if(m==11){alb=vec3(.95,.24,.02);rough=.5;}
  if(fos>.5){                                                  // pressed into the rock for a few hundred million years
    vec3 st=strata(wp);float w=length(vec2(lp.x-(lp.x<0.?-1.27:1.30),lp.y-.315));
    float dk=m==1&&lp.y<1.34&&lp.y>.97?.34:m==2?.42:1.;if(m==0&&w<.40&&w>.31)dk=.34;
    float lum=dot(alb,vec3(.33));
    alb=mix(st,vec3(dot(st,vec3(.33)))*1.15,.25)*dk*(.85+.35*gr);alb=mix(alb,vec3(.26,.105,.05)*(.6+gr),smoothstep(.50,.66,gr)*.55);alb=mix(alb,col.rgb*1.1,.42*smoothstep(.62,.35,gr)*dk);
    float seams=(abs(lp.x-.86)<.018||abs(lp.x+.18)<.018||abs(lp.x+1.0)<.018||abs(lp.y-.93)<.014)&&m==0?.45:1.;alb*=seams;
    coat=0.;rough=1.;F0=.02;emit=vec3(0);N=normalize(N+(vec3(gr,texture(uNoise,wp.zy*.4).g,texture(uNoise,wp.xy*.9).r)-.5)*1.1);}
  vec3 sh=vec3(1);float nl=sat(dot(N,sunDir));
  if(nl>0.||coat>0.)sh=mapShadow(wp+N*.04,.0022);
  if(fos>.5)sh*=cloudShade(wp);
  ao*=.45+.55*smoothstep(0.,1.0,wp.y+(fos>.5?100.:0.));
  vec3 c=alb*(sunCol*sh*nl/PI+skyDiffuse(N)*ao+lampLight(wp,N));
  if(lotLit>0.)c+=alb*vec3(1.,.74,.42)*lotLit*lotPools(wp.xz)*(.3+.5*sat(N.y))*.9;
  float nv=sat(dot(N,V)),fr=F0+(1.-F0)*pow(1.-nv,5.);
  vec3 h=normalize(V+sunDir);float sp=pow(sat(dot(N,h)),mix(900.,14.,sqrt(rough)));
  vec3 R=reflect(-V,N);
  c+=sunCol*sh*sp*fr*mix(14.,1.2,rough)*step(.001,nl);
  c+=env(R,rough*5.)*fr*(coat>0.?1.:.35+F0)*ao*mix(1.,.0,fos);
  c+=emit;
  o=vec4(aerial(c,wp),1.);}`;

/* The column of rock left under him once everything around it has worn away. */
SHADERS.columnVS = COMMON + `layout(location=0) in vec2 g;out vec3 wp;
float bed1(float y){return vn(vec2(y*.42,7.5))*.55+vn(vec2(y*.19,21.5))*.45;}
vec3 S(vec2 q){
  float a=q.x*2.*PI;vec2 d=vec2(sin(a),cos(a));
  float t=q.y;
  if(t<.05){float r=t/.05*4.5;float e=vn(d*3.)*1.1;return vec3(d.x*(r+e*t/.05),-.02-.25*pow(r/4.6,6.)+.05*vn(vec2(d*r)*2.),d.y*(r+e*t/.05));}
  float y=-pow((t-.05)/.95,1.6)*185.;
  float ry=4.5+vn(d*3.)*1.1;
  float led=(bed1(y+.7*vn(d*2.+y*.03))-.5)*2.1*smoothstep(0.,-3.,y);
  float fl=(fbm3(vec2(a*3.2,y*.020)+vec2(0,3.))-.5)*2.6*smoothstep(0.,-8.,y)*(1.);
  fl*=smoothstep(0.,.25,abs(fract(q.x)-.0))*smoothstep(1.,.75,fract(q.x));
  float r=ry+led+fl-.35*smoothstep(0.,-2.,y)+pow(max(0.,-y)/90.,1.8)*5.;
  return vec3(d.x*r,y,d.y*r);}
void main(){wp=S(g);gl_Position=viewProj*vec4(wp,1.);}`;
SHADERS.columnFS = COMMON + LIGHT + STRATA + `in vec3 wp;out vec4 o;
void main(){
  vec3 N=normalize(cross(dFdx(wp),dFdy(wp)));vec3 V=normalize(camPos-wp);if(dot(N,V)<0.)N=-N;
  vec3 rad=normalize(vec3(wp.x,0.,wp.z));float top=smoothstep(-.5,-.15,wp.y);
  float ang=atan(wp.x,wp.z)*7.;
  vec3 q=vec3(ang,wp.y,0.);
  float a=texture(uNoise,q.xy*vec2(.11,.23)).r,b=texture(uNoise,q.xy*vec2(.37,.9)).g,c=texture(uNoise,q.xy*vec2(.02,.45)).r;
  N=normalize(mix(N,normalize(rad+vec3(0,.12,0)),.35*(1.-top))+rad*0.+vec3(0,1,0)*(c-.5)*1.1*(1.-top)+normalize(cross(rad,vec3(0,1,0)))*(a-.5)*1.3*(1.-top));
  vec3 alb=strata(wp);
  if(wp.y>-1.15&&wp.y<-.55){float k=smoothstep(-1.15,-1.05,wp.y)*smoothstep(-.55,-.65,wp.y);alb=mix(alb,vec3(.055,.053,.055)*(.7+.7*b),k);alb=mix(alb,vec3(.75,.62,.2),k*smoothstep(-.70,-.66,wp.y)*step(.62,texture(uNoise,vec2(ang*.021,.3)).r));} // a seam of car park
  float var=smoothstep(.55,.72,texture(uNoise,vec2(ang*.05,wp.y*.004)).g);alb*=mix(vec3(1),vec3(.42,.20,.14),var*.6*(1.-top));
  alb*=.72+.5*b;
  alb=mix(alb,vec3(.70,.42,.24)*(.7+.5*texture(uNoise,wp.xz*.2).r),top);
  if(charr>0.)alb=mix(alb,vec3(.028,.024,.023)+alb*.10,charr);
  float nl=sat(dot(N,sunDir));vec3 sh=mapShadow(wp+N*.05,.002)*cloudShade(wp);
  float ao=mix(.5,1.,smoothstep(-200.,0.,wp.y))*(1.-.45*smoothstep(.5,.3,c));
  if(top>.5)ao*=1.-.55*exp(-max(0.,length(wp.xz)-.42)*2.6);
  vec3 col=alb*(sunCol*sh*nl/PI+skyDiffuse(N)*ao+lampLight(wp,N))+alb*sunCol*.05*ao;
  if(heat>0.){float cr=smoothstep(.14,.0,texture(uNoise,vec2(ang*.045,wp.y*.030)+(vec2(a,b)-.5)*.05).b);
    col+=heat*vec3(4.5,.6,.05)*cr*smoothstep(6.,-60.,wp.y)*(1.-top)+heat*vec3(1.2,.13,.015)*exp((-wp.y-150.)*.02)*.4+heat*vec3(.8,.08,.01)*sat(-N.y*.5+.3);}
  o=vec4(aerial(col,wp),1.);}`;

/* Slogans stand in the landscape, behind him. */
SHADERS.cardVS = COMMON + `layout(location=0) in vec2 g;uniform vec4 uRect;uniform vec4 uBase;out vec2 uv;out vec3 wp;
void main(){uv=g;vec2 q=uRect.xy+g*uRect.zw;vec3 p=uBase.xyz+camRight*0.;float c=cos(uBase.w),s=sin(uBase.w);p+=vec3(c*q.x,q.y,s*q.x);wp=p;if(reflPass>.5)p.y=-p.y;gl_Position=viewProj*vec4(p,1.);}`;
SHADERS.cardFS = COMMON + `in vec2 uv;in vec3 wp;out vec4 o;uniform sampler2D uCard;uniform vec4 uInk;uniform vec4 uMode; // appear 0..1, leave 0..1, style, haze
void main(){vec2 q=uv;
  if(uMode.z>3.5&&uMode.z<4.5)q+=vec2(sin(uv.y*17.+time*1.3),cos(uv.x*13.+time*1.1))*.0045*(1.+uMode.y*7.);
  float a=texture(uCard,q).a;
  float n=texture(uNoise,uv*vec2(1.1,.55)).r*.6+texture(uNoise,uv*vec2(4.,2.)).g*.4;
  a*=smoothstep(0.,.10,uMode.x*1.25-.12-(n*.45+uv.x*.35));
  a*=1.-smoothstep(0.,.14,uMode.y*1.2-(n*.75+.05));
  if(a<(sea>0.?.35:.004))discard;
  vec3 c=uInk.rgb/exposure;
  c=mix(c,skyLow(normalize(vec3(wp.x-camPos.x,2.,wp.z-camPos.z)))*1.1,uMode.w);
  o=vec4(c*a,a*uInk.a);}`;

/* Stateless particles: position is a function of index and time. */
SHADERS.dustVS = COMMON + `uniform vec4 uKind;uniform vec4 uBox;uniform vec4 uVel;uniform vec4 uSize;out vec2 q;out vec4 c;flat out float k;out vec3 wp;
void main(){float id=float(gl_InstanceID);vec3 r=h33(vec3(id,id*.37+3.,uKind.x*7.+1.));vec3 r2=h33(vec3(id*.71+9.,id,uKind.x*3.+5.));
  vec2 g=vec2(gl_VertexID&1,(gl_VertexID>>1)&1)*2.-1.;q=g;k=uKind.x;
  float sp=.6+.8*r2.x;vec3 p=r*uBox.xyz+uVel.xyz*cloudT*0.+uVel.xyz*uKind.w*sp;
  p+=vec3(sin(uKind.w*(1.+r2.y)+r2.z*6.3),cos(uKind.w*(1.3+r2.z)+r2.x*6.3)*.6,sin(uKind.w*(.8+r2.x)+r2.y*6.3))*uVel.w;
  vec3 ce=vec3(camPos.x*.4,uBox.w,camPos.z*.4);
  p=mod(p,uBox.xyz)-uBox.xyz*vec3(.5,0.,.5)+ce;
  float s=uSize.x*(.5+1.*r2.y*r2.y);vec3 v=p-camPos;float d=length(v);
  float pxw=px*d*.75;float al=1.;if(s<pxw){al=s/pxw;al*=al;s=pxw;}
  vec3 R=camRight,U=camUp;
  float fade=smoothstep(.5,2.,d);
  if(uKind.x==3.||uKind.x==6.){float a=uKind.w*(2.+3.*r2.z)+r.x*30.,b=uKind.w*(1.6+2.*r2.x)+r.y*30.;R=normalize(vec3(cos(a),sin(a)*.4,sin(a)));U=normalize(cross(R,vec3(sin(b),cos(b),.3)));}
  if(uKind.x==1.){R=normalize(uVel.xyz);U=normalize(cross(R,v/d));p+=R*g.x*s*uSize.y;p+=U*g.y*s;}
  else p+=(R*g.x+U*g.y*uSize.y)*s;
  c=vec4(r2,al*fade*uSize.z);wp=p;gl_Position=viewProj*vec4(p,1.);}`;
SHADERS.dustFS = COMMON + LIGHT + `in vec2 q;in vec4 c;flat in float k;in vec3 wp;out vec4 o;uniform vec4 uTint;
void main(){float r=length(q);float a;vec3 col=uTint.rgb;vec3 v=normalize(wp-camPos);float mu=sat(dot(v,sunDir));
  if(k==3.){a=step(abs(q.x)*(1.1+q.y*q.y),.8*(1.-.5*q.y*q.y));vec3 lf=mix(vec3(.75,.30,.03),vec3(.60,.08,.02),c.x);lf=mix(lf,vec3(.85,.55,.06),step(.66,c.y));col=lf*(sunCol*(.25+.5*pow(mu,3.))/2.+ambUp);a*=step(.001,c.a);}
  else if(k==6.){a=step(max(abs(q.x),abs(q.y)),.9);int i=int(c.x*5.);vec3 cc=i==0?vec3(.95,.05,.08):i==1?vec3(.98,.75,.04):i==2?vec3(.04,.35,.95):i==3?vec3(.1,.8,.3):vec3(.95,.4,.75);col=cc*(sunCol*.3+ambUp*1.5)+cc*.15;}
  else{a=smoothstep(1.,.0,r)*c.a;
    if(k==1.||k==2.||k==4.)col*=(sunCol*(.10+.9*pow(mu,6.))+ambUp*.8);
    if(k==4.&&c.x>.86){a=c.a*(smoothstep(1.,.85,r)*smoothstep(.55,.9,r)+smoothstep(.35,.0,length(q-vec2(-.35,.4))));}
    if(k==5.)col*=.5+c.x;}
  if(a<.003)discard;
  o=vec4(col*a,k==5.?0.:a);}`;
