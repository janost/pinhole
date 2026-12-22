/* All GLSL. World: y up, the soup sits around the origin, the diner sits at +z, daylight comes from a window behind the plate. */
'use strict';
const GLSL = (() => {
const NOISE = `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h22(vec2 p){ float n=h21(p); return vec2(n,h21(p+n+17.1)); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+3.1; a*=.5; } return s; }
`;
const PI = `const float PI=3.14159265;`;
const DOM = `const float D=1.15; vec2 duv(vec2 xz){ return xz/(2.*D)+.5; }`;

const TRI = `out vec2 vUv; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); vUv=p*.5+.5; gl_Position=vec4(p,0,1); }`;

/* ---------------------------------------------------------------- the room, as seen by anything shiny */
const ENVMAP = PI + NOISE + `
in vec2 vUv; out vec4 o;
void main(){
  float az=(vUv.x-.5)*2.*PI, el=(vUv.y-.5)*PI;
  vec3 d=vec3(cos(el)*sin(az), sin(el), -cos(el)*cos(az));
  vec3 c;
  // walls and ceiling: sun-bounced cream over institutional green
  c=mix(vec3(.16,.23,.19),vec3(.42,.38,.29),smoothstep(-.1,.5,d.y));
  vec2 tile=d.xz/max(d.y,.05)*2.4; vec2 g=abs(fract(tile)-.5);
  c*=1.-.35*smoothstep(.42,.5,max(g.x,g.y))*smoothstep(.55,.85,d.y);
  c*=.75+.5*fbm(d.xz*3.+d.y);
  // the window, tall, six panes
  if(d.z<-.05){
    vec2 w=d.xy/-d.z*4.;
    vec2 lo=vec2(-3.1,3.1), hi=vec2(1.0,7.6);
    vec2 q=(w-lo)/(hi-lo);
    vec2 e=smoothstep(vec2(-.004),vec2(.004),q)*smoothstep(vec2(-.004),vec2(.004),1.-q);
    float in_=e.x*e.y;
    vec2 pane=fract(q*vec2(2.,3.)); vec2 pd=min(pane,1.-pane)*vec2(2.05,1.5);
    float glass=smoothstep(.055,.065,min(pd.x,pd.y));
    float cl=fbm(w*vec2(.55,.9)+vec2(3.,1.)); cl=smoothstep(.38,.72,cl);
    vec3 sky=mix(vec3(1.5,2.5,4.1),vec3(8.2,7.8,7.0),cl*cl);
    sky=mix(sky,vec3(.35,.55,.18)*(1.+vn(w*9.)),smoothstep(.36,.30,vn(w*1.7+4.)+q.y*.9-.12)); // a tree outside
    vec3 frame=vec3(.10,.085,.07);
    float glow=exp(-max(max(max(lo.x-w.x,w.x-hi.x),max(lo.y-w.y,w.y-hi.y)),0.)*1.5);
    c+=glow*vec3(.35,.4,.45)*(1.-in_);
    c=mix(c,mix(frame,sky,glass),in_);
  }
  // two pendant lamps, lit out of habit
  for(int i=0;i<2;i++){
    vec3 l=normalize(i==0?vec3(.42,1.,-.34):vec3(.95,.9,.15)); float a=acos(clamp(dot(d,l),-1.,1.));
    c=mix(c,vec3(.05,.12,.09),smoothstep(.135,.128,a));
    c=mix(c,vec3(14.,10.,5.5),smoothstep(.078,.07,a));
  }
  // below: the bright tablecloth
  vec3 tab=vec3(1.05,.80,.30)*(.7+.5*vn(d.xz/max(-d.y,.1)*3.));
  c=mix(c,tab,smoothstep(.02,-.06,d.y));
  o=vec4(c,1);
}`;

const LIGHT = PI + `
uniform sampler2D uEnv; uniform sampler2DShadow uShadow; uniform mat4 uSunMat; uniform vec3 uSun, uCam; uniform float uTime, uGold;
const vec3 SUNC=vec3(4.6,4.05,3.2);
vec3 env(vec3 d,float lod){ return textureLod(uEnv,vec2(atan(d.x,-d.z)/(2.*PI)+.5, asin(clamp(d.y,-1.,1.))/PI+.5),lod).rgb; }
vec3 irr(vec3 n){ return env(n,6.2)*.62+vec3(.10,.10,.11); }
/* Shape of the light on the table: a window bar and some leaves outside. */
float gobo(vec3 P){
  vec2 p=P.xz-uSun.xz/uSun.y*P.y; vec2 q=mat2(.94,-.34,.34,.94)*p;
  float s=1.;
  s*=1.-.86*smoothstep(1.74,1.80,q.x)*smoothstep(2.0,1.94,q.x);
  s*=1.-.86*smoothstep(1.72,1.80,q.y)*smoothstep(1.98,1.90,q.y);
  float sway=sin(uTime*.6)*.04+sin(uTime*.23+1.)*.07; float shade=1.;
  for(int k=0;k<2;k++){ vec2 r=p*(k==0?1.35:1.9)+vec2(sway,sway*.6)*(1.+float(k))+float(k)*5.3; vec2 i=floor(r),f=fract(r); float lv=0.;
    for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){ vec2 c=vec2(a,b); float n=fract(sin(dot(i+c,vec2(12.9,78.2)))*43758.5); vec2 o=vec2(n,fract(n*57.3)); vec2 d=f-c-o; float an=n*6.28+sway*2.; d=mat2(cos(an),-sin(an),sin(an),cos(an))*d; lv=max(lv,smoothstep(.62,.20,length(d*vec2(1.,2.0)))); }
    shade*=1.-.62*lv; }
  s*=mix(1.,shade,max(smoothstep(-1.2,-2.5,p.y+.25*p.x)*smoothstep(.9,1.6,abs(p.x+.2)),smoothstep(2.3,3.3,p.x)));
  return s;
}
float sunlit(vec3 P,vec3 N){
  vec4 q=uSunMat*vec4(P+N*.012,1); vec3 c=q.xyz*.5+.5;
  float a=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)*6.283;
  mat2 r=mat2(cos(a),sin(a),-sin(a),cos(a)); float s=0.;
  if(any(lessThan(c.xy,vec2(0)))||any(greaterThan(c.xy,vec2(1)))) return gobo(P);
  for(int i=0;i<6;i++){ float t=(float(i)+.5)/6.; float b=float(i)*2.399; vec2 o=r*vec2(cos(b),sin(b))*sqrt(t)*.0024; s+=texture(uShadow,vec3(c.xy+o,c.z-.0009)); }
  return s/6.*gobo(P);
}
float ggx(float nh,float a){ float d=nh*nh*(a*a-1.)+1.; return a*a/(PI*d*d); }
vec3 sunSpec(vec3 N,vec3 V,float rough,vec3 F0){
  vec3 H=normalize(uSun+V); float nh=max(dot(N,H),0.),nl=max(dot(N,uSun),0.),nv=max(dot(N,V),.05),vh=max(dot(V,H),0.);
  float a=rough*rough,k=(rough+1.)*(rough+1.)/8.; float g=1./((nl*(1.-k)+k)*(nv*(1.-k)+k))*.25;
  return (F0+(1.-F0)*pow(1.-vh,5.))*ggx(nh,max(a,.0016))*g*nl*SUNC;
}
vec3 fres(float nv,vec3 F0,float rough){ return F0+(max(vec3(1.-rough),F0)-F0)*pow(1.-nv,5.); }
`;

/* Height of the soup: ripples + whatever is poking at the skin + the whirlpool. */
const SURF = DOM + `
uniform sampler2D uWave, uTop; uniform vec4 uVortex; uniform float uSwell;
float vort(vec2 p){ float r2=dot(p,p); float s=uSwell*(1.-r2*.6); if(uVortex.x<.002) return s; // funnel, with two arms winding into it
  float r=sqrt(r2); float arm=sin(2.*atan(p.y,p.x+1e-5)-log(r+.05)*7.5-uVortex.y)*exp(-pow((r-.42)/.26,2.))*.075;
  return uVortex.x*(-.80/(1.+r2*42.)-.42*exp(-r2*4.2)+.20*smoothstep(.45,1.,r)+arm)+s; }
float surfW(vec2 p){ return textureLod(uWave,duv(p),0.).r + vort(p); }
`;

/* ---------------------------------------------------------------- opaque things */
const SOLID_VS = `
in vec3 aPos,aNor; in vec2 aUv; uniform mat4 uVP,uModel; out vec3 vP,vN; out vec2 vUv; out vec3 vL;
void main(){ vec4 p=uModel*vec4(aPos,1); vP=p.xyz; vN=mat3(uModel)*aNor; vUv=aUv; vL=aPos; gl_Position=uVP*p; }`;
const SOLID_FS = LIGHT + NOISE + `
in vec3 vP,vN,vL; in vec2 vUv; out vec4 o;
uniform int uMat; uniform sampler2D uStain,uTex,uBottom; uniform vec3 uFwd; uniform float uLevel,uTide,uWet; uniform vec4 uCheck;
const float SD=3.4;
float seg(vec2 p,vec2 a,vec2 b){ vec2 e=b-a,q=p-a; return length(q-e*clamp(dot(q,e)/dot(e,e),0.,1.)); }
vec3 cloth(vec2 p){
  vec2 q=mat2(.9925,-.122,.122,.9925)*p/.30; vec2 w=fwidth(q)*1.2+.004;
  vec2 s=fract(q*.5); vec2 e=smoothstep(vec2(0.),w,s)-smoothstep(vec2(.5),vec2(.5)+w,s);
  float k=(e.x+e.y)*.5;
  float weave=sin((q.x+q.y)*70.)*.5+.5; float fade=clamp(1.-max(w.x,w.y)*11.,0.,1.);
  k=mix(k,k+(weave-.5)*.35*(1.-abs(k*2.-1.)),fade);
  vec3 c=mix(vec3(.90,.88,.80),vec3(.98,.56,.015),clamp(k,0.,1.));
  // cherries, printed slightly out of register on some of the white squares
  vec2 id=floor(q*.5-.5); vec2 f=(fract(q*.5-.5)-.5)*2.; float r=h21(id);
  if(r>.62){
    float a=(r-.8)*3.; f=mat2(cos(a),-sin(a),sin(a),cos(a))*f; f*=1.12;
    vec2 c1=vec2(-.17,.17),c2=vec2(.17,.22),t=vec2(.06,-.30);
    float aa=w.x*2.2+.01;
    float d=min(length(f-c1),length(f-c2))-.135;
    float st=min(seg(f,c1-vec2(0,.1),t),seg(f,c2-vec2(0,.1),t))-.013;
    vec2 lf=f-t-vec2(.12,.0); float leaf=length(lf*vec2(1.,2.3))-.12;
    vec3 gr=vec3(.05,.24,.06);
    c=mix(c,gr,smoothstep(aa,-aa,st)*.9); c=mix(c,gr*1.5,smoothstep(aa,-aa,leaf));
    float d2=min(length(f-c1-.012),length(f-c2-.012))-.135;
    c=mix(c,vec3(.62,.012,.02),smoothstep(aa,-aa,d2));
    c=mix(c,vec3(.95,.75,.7),smoothstep(aa,-aa,min(length(f-c1+vec2(.05,.05)),length(f-c2+vec2(.05,.05)))-.022)*.8);
  }
  return c;
}
void main(){
  vec3 N=normalize(vN),V=normalize(uCam-vP),P=vP; if(dot(N,V)<0.) N=-N;
  vec3 alb=vec3(.8),F0=vec3(.04); float rough=.5,ao=1.,metal=0.,trans=0.; vec3 add=vec3(0);
  vec2 suv=P.xz/(2.*SD)+.5; float st=0.; vec2 sg=vec2(0);
  if(uMat<=1||uMat==3){
    vec4 s=textureLod(uStain,suv,0.); float px=1./2048.;
    st=s.r*step(abs(suv.x-.5),.5)*step(abs(suv.y-.5),.5); if(uMat==0) st*=smoothstep(1.41,1.47,length(P.xz));
    sg=vec2(textureLod(uStain,suv+vec2(px,0),0.).r-textureLod(uStain,suv-vec2(px,0),0.).r,textureLod(uStain,suv+vec2(0,px),0.).r-textureLod(uStain,suv-vec2(0,px),0.).r);
  }
  if(uMat==0){
    alb=cloth(P.xz); rough=.42;
    float f1=P.x*.99+P.z*.10-1.92, f2=P.z*.995-P.x*.08+1.55; // folds from the packet
    float n=vn(P.xz*1.7)+.5*vn(P.xz*4.1);
    N=normalize(N+vec3(.30*f1*exp(-f1*f1*60.)*6.+.10*(vn(P.xz*2.3+7.)-.5),0.,.30*f2*exp(-f2*f2*60.)*6.+.10*(n-.75)));
    float r=length(P.xz); ao=1.-.80*exp(-max(r-.62,0.)*2.1)*smoothstep(2.3,.9,r);
    vec2 c=P.xz-uCheck.xy; c=mat2(cos(uCheck.z),-sin(uCheck.z),sin(uCheck.z),cos(uCheck.z))*c; vec2 q=abs(c)-vec2(.55,.55*uCheck.w); float bd=length(max(q,0.)); ao*=1.-.35*exp(-bd*14.);
    ao*=1.-.6*exp(-max(length(P.xz-vec2(2.05,-1.55))-.18,0.)*7.); ao*=1.-.6*exp(-max(length(P.xz-vec2(2.62,-1.25))-.25,0.)*7.);
  } else if(uMat==1){
    float r=length(P.xz); alb=vec3(.86,.855,.80); rough=.09; F0=vec3(.05);
    float up=step(.0,N.y);
    float wob=.004*sin(atan(P.z,P.x)*3.)+.002*sin(atan(P.z,P.x)*11.);
    float aa=fwidth(r)*.8+.001; float rr=r+wob;
    float band=smoothstep(-aa,aa,.036-abs(rr-1.325))+smoothstep(-aa,aa,.008-abs(rr-1.255));
    float worn=smoothstep(.30,.42,vn(P.xz*14.)+.35*vn(P.xz*60.));
    if(P.y>.55) alb=mix(alb,vec3(.018,.17,.085),clamp(band,0.,1.)*(.72+.28*worn)*up);
    if(r<.75&&N.y>.0){ // glazed message at the bottom
      vec2 t=P.xz/1.1+.5; float m=texture(uBottom,t).r; alb=mix(alb,vec3(.018,.17,.085),m*.93);
    }
    // the tide line it leaves behind
    float rt=1.06*pow(max(0.,(uTide-.12)/.46),1./3.);
    if(N.y>0.&&r<1.08){
      float an=atan(P.z,P.x);
      float dn=vn(vec2(an*9.,r*3.))*.6+vn(vec2(an*31.,r*9.))*.4;
      float film=smoothstep(rt+.012*dn,rt-.01,r); float ring=exp(-pow((r-rt+.012)/.010,2.));
      float curd=smoothstep(.55,.75,vn(P.xz*22.)*.6+vn(P.xz*57.)*.4);
      float s=film*(.20+.55*curd*smoothstep(.0,.9,r)*dn+.18*dn)+ring*.75;
      s*=mix(1.,.35,smoothstep(.45,.1,r));
      alb*=exp(-s*vec3(1.35,1.75,2.3)); rough=mix(rough,.2,film*curd);
    }
    ao=mix(1.,.62,smoothstep(1.08,.4,r)*step(0.,N.y)); if(N.y<=0.) ao=.55;
  } else if(uMat==2){
    alb=vec3(0); metal=1.; F0=vec3(.80,.79,.76); 
    float sc=vn(vec2(vL.x*9.,vL.z*160.))*.5+vn(vL.xz*46.)*.5; rough=.10+.13*sc;
    N=normalize(N+(vec3(vn(vL.xz*90.),vn(vL.zx*90.+4.),vn(vL.xz*90.+9.))-.5)*.03);
    float rim=smoothstep(-.02,.03,vP.y-uLevel); ao=.8+.2*rim;
    float wet=smoothstep(.6,.36,vL.x+.05*vn(vL.xz*20.))*uWet*smoothstep(.60,.78,vn(vL.xz*13.)*.7+.3*vn(vL.xz*31.)); F0*=1.-.85*wet; rough=mix(rough,.06,wet);
  } else if(uMat==3){
    vec4 t=texture(uTex,vUv,-.8); alb=t.rgb*.84; rough=.7; trans=.35;
    N=normalize(N+vec3(vn(vUv*90.)-.5,0,vn(vUv*90.+5.)-.5)*.10);
  } else if(uMat==4){ alb=vec3(.86,.85,.80); rough=.12; ao=.6+.4*smoothstep(0.,.25,vL.y);
    float nr=length(vL.xz); if(vL.y>.495) { alb=vec3(0); metal=1.; F0=vec3(.75,.74,.72); rough=.16+.1*vn(vP.xz*60.);
      if(vL.y>.66){ vec2 g=fract(vL.xz*16.)-.5; if(length(g)<.22&&nr<.115) {F0*=.05;} } }
  } else if(uMat==5){ alb=vec3(.70,.02,.012); rough=.22; ao=.55+.45*smoothstep(0.,.3,vL.y); trans=.2;
    float a=atan(vL.z,vL.x)/6.283; if(vL.y>.985){ rough=.3; alb*=.92; }
    if(vL.y>.22&&vL.y<.62){ float k=smoothstep(.40,.39,abs(vL.y-.42)*2.05); alb=mix(alb,vec3(.88,.84,.72),k*.96); }
    float drip=smoothstep(.1,.0,abs(a-.22)-.012*vn(vec2(vL.y*6.,1.)))*step(vL.y,1.36)*step(1.12,vL.y); alb*=1.-.6*drip; }
  if(uMat<=1||uMat==3){ // soup that landed where it should not have
    float w=smoothstep(.10,.30,st)*step(0.,N.y);
    float edge=smoothstep(.10,.2,st)*smoothstep(.55,.25,st);
    vec3 ink=mix(vec3(.30,.17,.07),vec3(.022,.014,.010),smoothstep(.15,.5,st));
    if(uMat==3) ink=mix(vec3(.42,.32,.2),vec3(.05,.035,.03),smoothstep(.2,.8,st));
    alb=mix(alb,ink,w*(.96)); rough=mix(rough,uMat==3?.5:.07,w); 
    N=normalize(N-vec3(sg.x,0,sg.y)*w*(uMat==3?.2:1.5));
  }
  float nl=dot(N,uSun); float s=sunlit(P,N);
  float nv=max(dot(N,V),.02);
  vec3 dif=alb*(SUNC/PI*1.9*max(nl,0.)*s + irr(N)*ao);
  if(trans>0.) dif+=alb*alb*SUNC*.25*trans*max(-nl,0.)*gobo(P)+alb*trans*.08*SUNC*s;
  vec3 R=reflect(-V,N); vec3 F=fres(nv,F0,rough);
  vec3 sp=env(R,rough*7.)*F*mix(ao,1.,metal); if(uMat==2) sp=sp*1.5+F0*vec3(.10,.095,.085);
  if(uMat==1&&N.y>0.){ // porcelain sees the black soup next to it
    float dk=smoothstep(.1,-.35,dot(R,normalize(vec3(P.x,.0,P.z))))*smoothstep(1.2,1.0,length(P.xz)); sp*=1.-.6*dk; }
  if(uMat==2){ // the spoon sees the plate it is over
    float overPlate=smoothstep(1.5,1.2,length(P.xz)); float down=smoothstep(.15,-.25,R.y);
    sp=mix(sp,vec3(.03,.028,.027)*F0+F0*.55*smoothstep(-.4,.05,R.y),down*overPlate*.85); }
  sp+=sunSpec(N,V,max(rough,.05),F0)*s;
  vec3 c=dif*(1.-metal)*(1.-F*.6)+sp+add;
  o=vec4(c,dot(P-uCam,uFwd));
}`;

/* ---------------------------------------------------------------- pasta */
const CAP = .165;
const ROT = `mat3 rot(vec3 a){ vec3 c=cos(a),s=sin(a); // a = yaw, pitch, roll
  return mat3(c.x*c.z+s.x*s.y*s.z, c.y*s.z, -s.x*c.z+c.x*s.y*s.z, -c.x*s.z+s.x*s.y*c.z, c.y*c.z, s.x*s.z+c.x*s.y*c.z, s.x*c.y, -s.y, c.x*c.y); }`;
/* iA = position, yaw   iB = pitch, roll, scale, glyph   iC = stain, chive, float, pull */
const LETTER_POS = SURF + ROT + `
in vec3 aPos,aNor; in vec4 iA,iB,iC;
vec3 place(out vec3 n){
  mat3 R=rot(vec3(iA.w,iB.x,iB.y)); vec3 l=R*(aPos*${CAP}*iB.z); n=R*aNor; vec3 p=iA.xyz+l;
  if(iC.z>.001){ float e=.05; vec2 c=iA.xz; float h=surfW(c); vec2 g=vec2(surfW(c+vec2(e,0))-h,surfW(c+vec2(0,e))-h)/e; g=clamp(g,-.4,.4);
    p.y+=iC.z*(h+dot(g,l.xz)); n=normalize(n-vec3(g.x,0,g.y)*iC.z*n.y); }
  return p;
}`;
const LETTER_VS = LETTER_POS + `
uniform mat4 uVP; out vec3 vP,vN,vO; flat out vec4 vC;
void main(){ vec3 n; vec3 p=place(n); vP=p; vN=n; vO=aPos; vC=iC; vC.w=fract(iB.w*.37+iA.w*.0+iB.z*13.); gl_Position=uVP*vec4(p,1); }`;
const LETTER_FS = LIGHT + NOISE + `
in vec3 vP,vN,vO; flat in vec4 vC; out vec4 o; uniform vec3 uFwd; uniform float uLevel;
void main(){
  vec3 N=normalize(vN),V=normalize(uCam-vP);
  float n=vn(vO.xz*7.+vC.w*50.),n2=vn(vO.xz*24.+vC.w*90.);
  N=normalize(N+(vec3(n2,vn(vO.zx*24.+3.),n)-.5)*.16);
  float stain=vC.x, chive=vC.y;
  vec3 fresh=vec3(.93,.70,.345),old=vec3(.40,.275,.15);
  vec3 alb=mix(fresh,old,clamp(stain*.8+(n-.5)*.35*stain,0.,1.));
  float side=1.-clamp(abs(vO.y)/.1,0.,1.); alb=mix(alb,alb*vec3(1.02,.82,.58),side*.7);
  alb=mix(alb,mix(vec3(.10,.30,.03),vec3(.30,.50,.10),n),chive);
  float low=smoothstep(.028,.0,vP.y-uLevel)*step(vP.y-uLevel,.05); 
  alb*=mix(vec3(1),vec3(.42,.32,.24),low*.8); // broth clinging at the waterline
  float sp=0.; { vec2 q=vO.xz*6.5+vC.w*40.,i=floor(q),f=fract(q); for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++){ vec2 c=vec2(a,b),h=h22(i+c); float rr=.05+.17*h.y*h.y; sp=max(sp,smoothstep(rr+.05,rr-.04,length(f-c-h))*step(.45,h21(i+c+9.))); } }
  alb=mix(alb,vec3(.035,.02,.012),sp*(.62+.2*stain)*(1.-chive)); // specks
  float s=sunlit(vP,N); float nl=dot(N,uSun),nv=max(dot(N,V),.02);
  float wrap=max((nl+.45)/1.45,0.); vec3 sss=mix(vec3(wrap*wrap),vec3(max(nl,0.)),.45);
  vec3 thru=alb*alb*vec3(1.,.80,.50)*SUNC*.42*max(-nl,0.)*gobo(vP);
  float back=pow(max(dot(-V,normalize(uSun+N*.5)),0.),3.)*(.35+.65*side);
  vec3 c=alb*(SUNC/PI*1.75*sss*mix(vec3(s),vec3(1.),.06)+irr(N)*1.05+vec3(.05,.04,.03));
  c+=vec3(1.,.52,.16)*alb*SUNC*back*.35*s+thru;
  vec3 F0=vec3(.045); vec3 R=reflect(-V,N); 
  c=c*.95+env(R,1.8)*fres(nv,F0,.25)*.9+sunSpec(N,V,.20,F0)*s*1.1;
  o=vec4(c,dot(vP-uCam,uFwd));
}`;
const LETTER_SHADOW_VS = LETTER_POS + `uniform mat4 uVP; void main(){ vec3 n; gl_Position=uVP*vec4(place(n),1); }`;
const SOLID_SHADOW_VS = `in vec3 aPos; uniform mat4 uVP,uModel; void main(){ gl_Position=uVP*uModel*vec4(aPos,1); }`;
const SHADOW_FS = `void main(){}`;

/* ---------------------------------------------------------------- the skin of the soup, seen from straight above */
const TOP_LETTER_VS = DOM + `in vec4 iA,iB,iC; out vec2 vA,vQ; flat out vec4 vW; uniform float uLevel;
void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vQ=q*1.1; float k=iB.w; vec2 cell=vec2(mod(k,8.),floor(k/8.));
  vA=(cell+(q*.5+.5)*.98+.01)/vec2(8.,4.);
  float s=${CAP}*1.1*iB.z; float c=cos(iA.w),n=sin(iA.w); vec2 p=mat2(c,-n,n,c)*(q*s); 
  float vis=iC.z*smoothstep(-.035,-.004,iA.y-uLevel); vW=vec4(vis,iC.w,iB.z,iC.y);
  gl_Position=vec4((iA.xz+p)/D,0,1); }`;
const TOP_LETTER_FS = `in vec2 vA,vQ; flat in vec4 vW; out vec4 o; uniform sampler2D uAtlas;
void main(){ float d=log(1.+exp(texture(uAtlas,vA).r*30.))/30.; float e=smoothstep(1.1,.7,max(abs(vQ.x),abs(vQ.y)));
  float m=.0105*exp(-d/.085)*vW.x; float a=exp(-d/.10)*vW.x;
  float r=length(vQ); float pull=vW.y/pow(1.+r*r*26.,1.35);
  o=vec4((m+pull)*e,0.,0.,a*e); }`;
/* iA = x, z, radius, kind (0 bubble, 1 fat) */
const TOP_DOT_VS = DOM + `in vec4 iA; out vec2 vQ; flat out vec2 vK; void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vQ=q; vK=iA.zw; gl_Position=vec4((iA.xy+q*iA.z*(iA.w>.5?1.7:1.35))/D,0,1); }`;
const TOP_DOT_FS = `in vec2 vQ; flat in vec2 vK; out vec4 o;
void main(){ float r=length(vQ);
  if(vK.y>.5){ float m=max(0.,1.-r*r); o=vec4(0.,m*m,0.,0.); }
  else { r*=1.35; float in_=step(r,1.); float dome=sqrt(max(0.,1.-r*r)); float ring=smoothstep(.55,.95,r)*smoothstep(1.12,.98,r);
    o=vec4(vK.x*.42*dome*in_+vK.x*.12*exp(-max(r-1.,0.)*7.)*(1.-in_),0.,ring*.8+in_*.12,0.); } }`;

const WAVE_FS = DOM + `in vec2 vUv; out vec4 o; uniform sampler2D uWave; uniform vec4 uSrc[32]; uniform int uN; uniform float uR,uDamp;
void main(){ ivec2 i=ivec2(gl_FragCoord.xy); vec2 c=texelFetch(uWave,i,0).rg; vec2 p=(vUv-.5)*2.*D; float tx=2.*D/float(textureSize(uWave,0).x);
  vec2 l=vec2(0); vec2 off[4]=vec2[4](vec2(1,0),vec2(-1,0),vec2(0,1),vec2(0,-1));
  for(int k=0;k<4;k++){ vec2 q=p+off[k]*tx; l+=(dot(q,q)<uR*uR)?texelFetch(uWave,i+ivec2(off[k]),0).rg:c; }
  l-=4.*c; c.g+=.27*l.x+.045*l.y-.0006*c.r; c.g*=uDamp; c.r+=c.g; c.r*=.9995;
  for(int k=0;k<uN;k++){ vec4 s=uSrc[k]; vec2 e=p-s.xy; float q=dot(e,e)/(s.z*s.z); c.g+=s.w*(1.-q)*exp(-q); }
  c=clamp(c,-.25,.25);
  o=vec4(c,0,1); }`;
const DYE_FS = DOM + NOISE + `in vec2 vUv; out vec4 o; uniform sampler2D uDye,uVel; uniform float uDt,uTime,uHeat,uInit;
void main(){ vec2 v=texture(uVel,vUv).rg; vec2 q=vUv-v*uDt/(2.*D); vec4 c=texture(uDye,q); vec2 p=(vUv-.5)*2.*D;
  float cell=fbm(p*3.1+vec2(uTime*.035,-uTime*.02)); float fine=fbm(p*9.+vec2(-uTime*.05,uTime*.06));
  float tgt=smoothstep(.40,.72,cell*.72+fine*.38);
  float film=fbm(p*1.6+vec2(7.+uTime*.01,uTime*.013))*.8+.35*fbm(p*5.+11.);
  float r=uInit>.5?1.:clamp(uDt*(.22+.9*uHeat),0.,1.);
  c.r=mix(c.r,tgt,r); c.g=mix(c.g,film,uInit>.5?1.:uDt*.10);
  o=c; }`;

const SOUP_VS = SURF + `in vec3 aPos; uniform mat4 uVP; uniform float uLevel,uR; out vec3 vP; 
void main(){ vec2 p=aPos.xz*(uR+.035); vec2 q=p; float edge=length(aPos.xz); float h=surfW(q)+textureLod(uTop,duv(q),0.).r; h=mix(h,vort(q),smoothstep(.985,1.,edge)); 
  float men=.012*exp(-(uR-length(p))/.03)*step(length(p),uR)+.012*step(uR,length(p));
  vP=vec3(p.x,uLevel+h+men,p.y); gl_Position=uVP*vec4(vP,1); }`;
const SOUP_FS = LIGHT + SURF + NOISE + `
in vec3 vP; out vec4 o; uniform sampler2D uScene,uDye; uniform vec2 uRes; uniform float uLevel,uR,uHeat; uniform vec3 uFwd; uniform mat4 uVP;
vec4 T(vec2 p){ return textureLod(uTop,duv(p),0.); }
void main(){
  vec2 p=vP.xz; float r=length(p); float e1=.0068,e2=.0026;
  vec2 g=vec2(surfW(p+vec2(e1,0))-surfW(p-vec2(e1,0)),surfW(p+vec2(0,e1))-surfW(p-vec2(0,e1)))/(2.*e1);
  vec4 a=T(p+vec2(e2,0)),b=T(p-vec2(e2,0)),c=T(p+vec2(0,e2)),d=T(p-vec2(0,e2)),m=T(p);
  g+=vec2(a.r-b.r,c.r-d.r)/(2.*e2);
  float oil=smoothstep(.42,.56,m.g); float oe=smoothstep(.42,.49,m.g)*smoothstep(.70,.50,m.g);
  g-=vec2(a.g-b.g,c.g-d.g)/(2.*e2)*oe*-.030;
  if(r>uR-.06) g+=normalize(p)*.38*exp(-(uR-r)/.03)*step(r,uR); // climbs the porcelain
  vec3 N=normalize(vec3(-g.x,1.,-g.y)),V=normalize(uCam-vP);
  if(dot(N,V)<.03) N=normalize(N+V*(.05-dot(N,V)));
  float nv=max(dot(N,V),0.); vec3 R=reflect(-V,N); R.y=abs(R.y);
  vec2 dy=texture(uDye,duv(p)).rg;
  // what lies beneath
  vec2 uv=gl_FragCoord.xy/uRes; float zf=dot(vP-uCam,uFwd);
  vec2 ref=uv-vec2(N.x,-N.z)*.035/zf*vec2(uRes.y/uRes.x,1.)*3.; vec4 under=textureLod(uScene,ref,0.); if(under.a<zf) under=textureLod(uScene,uv,0.);
  float th=max(under.a-zf,0.)*1.12; vec3 tr=exp(-th*vec3(19.,27.,40.)*mix(2.3,1.,smoothstep(.20,.42,uLevel)));
  float s=sunlit(vP,vec3(0,1,0));
  vec3 lit=SUNC*.42*s*max(dot(N,uSun),0.)+irr(vec3(0,1,0));
  float cloud=dy.r*(.55+.9*uHeat);
  vec3 body=mix(vec3(.0035,.0026,.0026),vec3(.027,.0125,.0050),clamp(cloud,0.,1.))*lit;
  body=mix(body,vec3(.42,.20,.022)*lit*.42,oil*.40);
  vec3 col=under.rgb*tr+body*(1.-tr);
  col+=vec3(.95,.52,.09)*lit*oil*max(dot(vec2(a.g-b.g,c.g-d.g),normalize(uSun.xz)),0.)*.55; // each blob of fat is a small lens
  // grease: a thin film that picks its own colours
  float film=smoothstep(.46,.72,dy.g)*(1.-oil); float ph=(dy.g*7.5+.6*dy.r)*nv;
  vec3 irid=.5-.5*cos(6.2832*ph*vec3(1.,1.22,1.48)+vec3(0.,.4,1.));
  float F=.021+.979*pow(1.-nv,5.); vec3 Fv=mix(vec3(F),vec3(F)*(.45+1.9*irid),film*.55); Fv=mix(Fv,vec3(F*1.45),oil);
  vec3 rf=env(R,.2);
  // the reflection runs into the plate, or into a noodle
  float rd=dot(p,R.xz),rr=dot(R.xz,R.xz); float t=(-rd+sqrt(max(rd*rd-rr*(r*r-1.12*1.12),0.)))/max(rr,1e-4); float hy=vP.y+t*R.y;
  float hit=smoothstep(.635,.615,hy); vec3 porc=vec3(.80,.77,.68)*(.35+.9*smoothstep(uLevel,.62,hy)); rf=mix(rf,porc,hit);
  vec4 near=T(p+R.xz*.028); rf=mix(rf,vec3(1.1,.80,.42),smoothstep(.55,.98,near.a)*.45*(1.-smoothstep(.5,1.,m.a)));
  col+=rf*Fv;
  col+=sunSpec(N,V,.085,vec3(.022))*s*.9*(1.+film*irid*1.5);
  // froth
  float fo=clamp(m.b,0.,1.); col=mix(col,vec3(.42,.31,.20)*lit*.55,fo*.34);
  col*=1.-.55*smoothstep(.80,1.,m.a)*(1.-hit); // contact shade under letters
  float z=dot(vP-uCam,uFwd);
  o=vec4(col,z);
}`;

/* Boiling bubbles: iA = x, z, radius, pop */
const BUB_VS = SURF + `in vec3 aPos; in vec4 iA; uniform mat4 uVP; uniform float uLevel; out vec3 vP,vN; flat out float vA; out float vH;
void main(){ vec3 q=aPos; vP=vec3(iA.x,uLevel+surfW(iA.xy)-iA.z*.12,iA.y)+q*vec3(1.,.82,1.)*iA.z; vN=normalize(q*vec3(1.,1.22,1.)); vA=iA.w; vH=q.y; gl_Position=uVP*vec4(vP,1); }`;
const BUB_FS = LIGHT + `in vec3 vP,vN; flat in float vA; in float vH; out vec4 o;
void main(){ vec3 N=normalize(vN),V=normalize(uCam-vP); float nv=clamp(dot(N,V),0.,1.); float s=sunlit(vP,N);
  float F=.035+.8*pow(1.-nv,3.5); vec3 R=reflect(-V,N); vec3 c=env(R,.4)*F;
  vec3 Ni=normalize(vec3(-N.x,N.y*.7,-N.z)); c+=env(reflect(-V,Ni),1.)*.022; 
  c+=sunSpec(N,V,.10,vec3(.05))*s*1.2+sunSpec(Ni,V,.2,vec3(.03))*s*.7;
  float ph=nv*5.+vH*3.; c+=(.5-.5*cos(6.28*ph*vec3(1.,1.2,1.45)))*F*.35*(.3+s);
  float al=clamp(.12+.65*pow(1.-nv,2.),0.,1.)*vA; o=vec4(c*vA+vec3(.05,.028,.012)*al*.5,al); }`;

/* Flying droplets: iA = position, radius   iB = stretch vector, kind (0 broth, 1 fly's wing, 2 fly's eye) */
const DROP_VS = `in vec3 aPos; in vec4 iA,iB; uniform mat4 uVP; out vec3 vP,vN; flat out float vK;
void main(){ vK=iB.w; float l=length(iB.xyz); vec3 d=l>1e-4?iB.xyz/l:vec3(0,1,0); vec3 u=abs(d.y)<.9?vec3(0,1,0):vec3(1,0,0); vec3 x=normalize(cross(u,d)),z=cross(d,x);
  float st=1.+l,th=1./sqrt(st); vec3 q=x*aPos.x*th+d*aPos.y*st+z*aPos.z*th; vP=iA.xyz+q*iA.w; vN=normalize(x*aPos.x/th+d*aPos.y/st+z*aPos.z/th); gl_Position=uVP*vec4(vP,1); }`;
const LIQ_FS = LIGHT + NOISE + `in vec3 vP,vN; flat in float vK; out vec4 o; uniform vec3 uFwd; uniform float uRip;
void main(){ vec3 N=normalize(vN),V=normalize(uCam-vP); if(uRip>0.){ float r=length(vP.xz*40.-uTime*vec2(9.,14.)); N=normalize(N+vec3(sin(vP.x*47.+vP.z*31.+uTime*16.),0.,sin(vP.z*53.-vP.x*22.-uTime*19.))*.045*uRip); }
  float nv=clamp(dot(N,V),0.,1.); float s=sunlit(vP,N); float F=.022+.978*pow(1.-nv,5.);
  vec3 c=vec3(.012,.007,.005)+env(reflect(-V,N),.6)*F+sunSpec(N,V,.10,vec3(.03))*s;
  c+=vec3(.55,.25,.07)*pow(1.-nv,2.5)*.10*SUNC*max(dot(-V,uSun)*.5+.5,0.)*s; // light leaking through the thin edge
  if(vK>.5) c+=(vK>1.5?vec3(.30,.03,.015):vec3(.16,.145,.12))*(SUNC*.45*max(dot(N,uSun)*.6+.4,0.)*s+irr(N));
  o=vec4(c,dot(vP-uCam,uFwd)); }`;
const FLAT_VS = `in vec3 aPos; uniform mat4 uVP,uModel; out vec3 vP,vN; flat out float vK; void main(){ vK=0.; vec4 p=uModel*vec4(aPos,1); vP=p.xyz; vN=normalize(mat3(uModel)*vec3(0,1,0)); gl_Position=uVP*p; }`;

/* Splats on table, plate and bill. iA = x, z, radius, seed   iB = direction, strength */
const STAIN_VS = `in vec4 iA,iB; out vec2 vQ; flat out vec4 vS; void main(){ vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vQ=q*2.2; vS=vec4(iA.w,iB.xyz);
  gl_Position=vec4((iA.xy+q*2.2*iA.z)/3.4,0,1); }`;
const STAIN_FS = `in vec2 vQ; flat in vec4 vS; out vec4 o; void main(){ vec2 q=vQ-vS.yz*dot(vQ,vS.yz)*.30; float a=atan(q.y,q.x),s=vS.x; float r=length(q);
  float w=1.+.09*sin(a*2.+s*7.)+.07*sin(a*3.+s*13.)+.04*sin(a*5.+s*29.);
  float d=r/w; float k=(1.-smoothstep(.45,1.05,d))*.9+.1*(1.-smoothstep(.9,1.05,d)); o=vec4(k*vS.w,0,0,1); }`;

/* ---------------------------------------------------------------- steam */
const STEAM_FS = LIGHT + `in vec2 vUv; out vec4 o; uniform sampler2D uScene; uniform sampler3D uVol; uniform mat4 uInv; uniform float uSteam,uLevel,uFrame,uPart; uniform vec4 uPuff; uniform vec3 uFwd;
float dens(vec3 p){ float y=p.y-uLevel; float r=length(p.xz-vec2(.10*y*y,-.10*y)); float col=smoothstep(1.02+.10*y,.30,r)*smoothstep(-.02,.22,y)*smoothstep(2.4,.5,y);
  if(col<=.001&&uPuff.w<=.001) return 0.;
  float t=uTime; float a=y*1.1+t*.05; vec3 q=vec3(p.x*cos(a)-p.z*sin(a),p.y,p.x*sin(a)+p.z*cos(a));
  float n=textureLod(uVol,q*vec3(.62,.34,.62)-vec3(0.,t*.115,0.),0.).r; float n2=textureLod(uVol,q*vec3(1.7,.8,1.7)-vec3(t*.02,t*.27,0.)+n*.25,0.).r;
  float w=smoothstep(.54,.92,n*.72+n2*.42);
  float d=col*w*uSteam*mix(1.,.35,uPart*smoothstep(.7,.0,y));
  vec3 e=p-uPuff.xyz; float pd=smoothstep(.30,.0,length(e*vec3(1.,.55,1.)-vec3(0.,.12,0.)))*smoothstep(-.03,.05,e.y)*uPuff.w; d+=pd*smoothstep(.35,.8,n2)*2.6;
  return d; }
void main(){ vec4 a=uInv*vec4(vUv*2.-1.,-1,1),b=uInv*vec4(vUv*2.-1.,1,1); vec3 ro=uCam,rd=normalize(b.xyz/b.w-a.xyz/a.w);
  float zs=textureLod(uScene,vUv,0.).a/dot(rd,uFwd);
  float top=uLevel+2.4; float t0=max((top-ro.y)/rd.y,0.),t1=min((uLevel-ro.y)/rd.y,zs); if(rd.y>=0.){t0=0.;t1=zs;} if(ro.y<top)t0=0.;
  float N=14.; float dt=(t1-t0)/N; float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+uFrame*5.588,vec2(.06711056,.00583715))));
  vec3 acc=vec3(0); float T=1.; float ph=pow(max(dot(rd,uSun),0.),2.)*1.0+.22; 
  if(dt>0.) for(float i=0.;i<N;i++){ vec3 p=ro+rd*(t0+(i+j)*dt); float d=dens(p); if(d>.001){ float g=gobo(p); float k=1.-exp(-d*dt*2.1); acc+=T*k*(SUNC*.30*(ph+.25)*g+vec3(.10,.105,.115)); T*=1.-k; } }
  o=vec4(acc,1.-T); }`;

/* ---------------------------------------------------------------- lens and film */
const COMP_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uScene,uSteamT; uniform float uFocus,uAper; void main(){ vec4 c=textureLod(uScene,vUv,0.); vec4 s=vec4(0); { vec2 px=1./vec2(textureSize(uSteamT,0)); for(int i=0;i<8;i++){ float a=float(i)*2.4,q=sqrt(float(i)+.5)*1.5; s+=textureLod(uSteamT,vUv+vec2(cos(a),sin(a))*q*px,0.); } s/=8.; }
  float coc=clamp(abs(c.a-uFocus)/max(c.a,.1)*uAper,0.,1.); o=vec4(min(c.rgb,vec3(40.))*(1.-s.a)+s.rgb,coc); }`;
const DOWN_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uFirst; void main(){ vec4 s=vec4(0); vec2 k[4]=vec2[4](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1)); float w=0.;
  for(int i=0;i<4;i++){ vec4 c=textureLod(uSrc,vUv+k[i]*uPx,0.); float q=1./(1.+max(c.r,max(c.g,c.b))*uFirst); s+=c*q; w+=q; } o=s/w; }`;
const UP_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uSrc,uAdd; uniform vec2 uPx; uniform float uK; void main(){ vec3 s=vec3(0); for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){ float w=float((2-abs(x))*(2-abs(y))); s+=w*textureLod(uSrc,vUv+vec2(x,y)*uPx,0.).rgb; } o=vec4(textureLod(uAdd,vUv,0.).rgb+s/16.*uK,1); }`;
const DOF_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uMaxR;
void main(){ vec4 c=textureLod(uSrc,vUv,0.); c.rgb=min(c.rgb,vec3(4.5)); vec3 s=c.rgb; float w=1.; float a=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)*.8;
  for(int i=1;i<=44;i++){ float r=sqrt(float(i)/44.)*uMaxR; a+=2.39996; vec4 q=textureLod(uSrc,vUv+vec2(cos(a),sin(a))*r*uPx,0.); q.rgb=min(q.rgb,vec3(4.5)); float k=smoothstep(r-1.2,r+1.2,max(q.a,0.)*uMaxR); k=min(k,1.); s+=q.rgb*k; w+=k; }
  o=vec4(s/w,c.a); }`;
const FINAL_FS = NOISE + `in vec2 vUv; out vec4 o; uniform sampler2D uSharp,uDof,uBloom; uniform vec2 uRes; uniform float uTime,uExp,uScald,uFade,uGold;
vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.); }
void main(){ vec2 uv=vUv; vec2 q=uv-.5;
  if(uScald>.001){ uv+=vec2(sin(uv.y*26.+uTime*31.),cos(uv.x*22.+uTime*27.))*.010*uScald; uv=.5+(uv-.5)*(1.-.04*uScald); }
  vec4 s=textureLod(uSharp,uv,0.); vec4 d=vec4(0); { vec2 px=1.7/uRes*2.; d=(textureLod(uDof,uv+px*vec2(.5,.2),0.)+textureLod(uDof,uv+px*vec2(-.2,.5),0.)+textureLod(uDof,uv+px*vec2(-.5,-.2),0.)+textureLod(uDof,uv+px*vec2(.2,-.5),0.))*.25; } float k=smoothstep(.06,.28,max(s.a,d.a*.9)); k=max(k,uScald*.9);
  vec3 c=mix(s.rgb,d.rgb,k); 
  if(uScald>.001){ vec2 w=vec2(.012*uScald,0); c.r=mix(c.r,textureLod(uDof,uv+w,0.).r,.9); c.b=mix(c.b,textureLod(uDof,uv-w,0.).b,.9); }
  c+=max(textureLod(uBloom,uv,0.).rgb-1.2,0.)*.045;
  float asp=uRes.x/uRes.y; float v=dot(q*vec2(min(asp,1.4),1.)*1.05,q*vec2(min(asp,1.4),1.)*1.05); c*=1.-.62*smoothstep(.08,.95,v*1.6);
  c*=mix(vec3(1),vec3(1.10,.97,.76),uGold*.7);
  c=mix(c,vec3(dot(c,vec3(.3,.6,.1)))*vec3(2.6,.55,.30)+vec3(.5,.02,.0)*uScald,uScald*.75);
  c=aces(c*uExp); c=pow(c,vec3(1./2.2));
  float l=dot(c,vec3(.3,.6,.1)); c=mix(vec3(l),c,1.16); c=mix(c,c*c*(3.-2.*c),.32);
  float g=h21(gl_FragCoord.xy+fract(uTime*7.13)*317.)+h21(gl_FragCoord.xy*1.7+fract(uTime*3.7)*91.)-1.; c+=g*.022*(1.-.5*l);
  o=vec4(c*uFade,1); }`;

return { TRI, ENVMAP, SOLID_VS, SOLID_FS, LETTER_VS, LETTER_FS, LETTER_SHADOW_VS, SOLID_SHADOW_VS, SHADOW_FS, TOP_LETTER_VS, TOP_LETTER_FS, TOP_DOT_VS, TOP_DOT_FS, WAVE_FS, DYE_FS, SOUP_VS, SOUP_FS, BUB_VS, BUB_FS, DROP_VS, LIQ_FS, FLAT_VS, STAIN_VS, STAIN_FS, STEAM_FS, COMP_FS, DOWN_FS, UP_FS, DOF_FS, FINAL_FS, CAP };
})();
