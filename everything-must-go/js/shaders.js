'use strict';
/* GLSL. COMMON is prepended to everything that reads the Frame block. */

const NOISE = `
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
const mat2 R2=mat2(.8,.6,-.6,.8);
float fbm2(vec2 p){float s=0.,a=.5;for(int i=0;i<2;i++){s+=a*vn(p);p=R2*p*2.03+17.;a*=.5;}return s/.75;}
float fbm3(vec2 p){float s=0.,a=.5;for(int i=0;i<3;i++){s+=a*vn(p);p=R2*p*2.03+17.;a*=.5;}return s/.875;}
float fbm5(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=R2*p*2.03+17.;a*=.5;}return s/.96875;}
float ridge4(vec2 p){float s=0.,a=.5,w=1.;for(int i=0;i<4;i++){float n=1.-abs(vn(p)*2.-1.);n*=n;s+=a*n*w;w=sat(n*1.6);p=R2*p*2.1+9.;a*=.5;}return s/.9375;}
`;

const COMMON = FRAME_GLSL + NOISE + `
uniform sampler2D uSky;   // atmosphere look-up: x azimuth, y elevation
uniform sampler2D uNoise; // r,g smooth fbm, b cellular, a fine grain; tiles
vec2 skyUV(vec3 d){float e=asin(clamp(d.y,-1.,1.))/(PI*.5);return vec2(atan(d.x,-d.z)/(2.*PI)+.5,.5+.5*sign(e)*sqrt(abs(e)));}
vec3 skyLow(vec3 d){return textureLod(uSky,skyUV(d),0.).rgb;}
vec3 skyDiffuse(vec3 n){return mix(ambDn,ambUp,smoothstep(-.9,.9,n.y))*(.82+.36*sat(dot(n,normalize(vec3(sunDir.x,.15,sunDir.z)))));}
/* aerial perspective: distant things take the colour of the sky behind them */
vec3 aerial(vec3 col,vec3 wp){vec3 v=wp-camPos;float d=length(v);vec3 rd=v/d;
  float hh=exp(-max(0.,.5*(wp.y+camPos.y))*.0016);
  float f=1.-exp(-d*fogDen*hh);
  vec3 h=skyLow(normalize(vec3(rd.x,max(rd.y,.012),rd.z)))*fogTint;
  return mix(col,h,f);}
`;

/* Height of the ground around the dancer. He is always at the origin with his feet at zero. */
const HEIGHT = `
float duneShape(float x){x=fract(x);return x<.72?smoothstep(0.,.72,x):1.-pow((x-.72)/.28,.8);}
float mesaField(vec2 p,out float raw){
  vec2 w=vec2(fbm3(p/260.+3.),fbm3(p/260.+41.))-.5;
  float n=vn(p/900.+w*.55+vec2(2.3,7.1))*.62+vn(p/390.+w*.8+11.)*.38;
  float g=ridge4(p/120.+w*2.)*.070+fbm3(p/19.)*.030;
  n+=smoothstep(2600.,7000.,length(p))*.22;
  raw=n;
  return sat((n-g-.475)*6.5);}
float benches(float e,vec2 p){                       // cliffs and slopes, one per hard and soft bed
  float N=7.,x=e*N+(fbm2(p/60.)-.5)*.35;float i=floor(x),f=x-i;
  return clamp((i+f*.20+.80*smoothstep(.62,.80,f))/N,0.,1.);}
float H(vec2 p){
  float r=length(p);
  vec2 c=camPos.xz;float cl=max(dot(c,c),1.);
  float lane=length(p-c*clamp(dot(p,c)/cl,0.,1.15));          // keeps the ground between camera and dancer low
  float open=smoothstep(3.5,26.,lane);
  float h=0.;
  float far=smoothstep(180.,1700.,r);
  if(hills>0.) h+=far*hills*(25.+190.*ridge4(p/1500.+4.)*smoothstep(.2,.7,vn(p/2600.+1.7)));
  if(soil>0.) h+=soil*open*((fbm3(p/34.)-.42)*3.4+(fbm2(p/5.)-.5)*.22*smoothstep(1.,6.,r));
  if(ice>0.){
    float edge=-p.y-(92.+260.*(1.-ice)+30.*(fbm3(vec2(p.x/46.,3.+duneT*.12))-.5)*2.)+.00012*p.x*p.x;
    float w=smoothstep(0.,7.,edge);w=1.-pow(1.-w,3.);
    float top=27.+edge*.030+15.*fbm3(p/60.)-12.*pow(1.-abs(vn(p/vec2(8.,30.)+.5)*2.-1.),5.)*smoothstep(90.,0.,edge);
    h=mix(h,h+top*smoothstep(0.,.12,ice),w);
    h+=ice*open*(1.-w)*(fbm3(p/9.+2.)*1.5*smoothstep(30.,8.,-edge)+.35*fbm2(p/3.));}
  if(dune>0.){
    vec2 q=R2*p;float wv=(fbm2(p/120.+duneT*.02)-.5)*150.;
    float a=duneShape((q.y+wv)/118.-duneT*.16)*(5.+16.*vn(p/170.+duneT*.03));
    float b=duneShape((q.y*.94+q.x*.3+(fbm2(p/33.)-.5)*34.)/31.-duneT*.34)*1.5;
    h+=dune*open*(a*smoothstep(10.,90.,lane)+b-.6);}
  if(bed>0.) h+=bed*open*((fbm3(p/22.+9.)-.45)*3.2+1.9*smoothstep(.62,.8,vn(p/8.+3.))*fbm3(p/1.7));
  if(canyon>0.){
    float raw,e=mesaField(p,raw);
    float g=smoothstep(0.,.75,canyon);
    float around=smoothstep(1.9,2.5,r);
    e=mix(e,0.,around*max(smoothstep(250.,90.,r),smoothstep(75.,30.,lane)));  // a moat, so his column stands alone
    float D=canyon*canyon*165.;
    float cut=sat(e+(1.-g)*1.3);
    float hh=-D*(1.-benches(cut,p));
    float fl=ridge4(p/70.)*7.*canyon;
    hh+=(1.-cut)*(fl-6.*canyon)-around*10.*canyon*cut+ridge4(p/300.)*5.*canyon*cut;
    h=mix(h,hh,around)-(1.-around)*.35;
    if(lavaY>-900.) h=max(h,lavaY);}
  return h;}
`;

const SHADERS = {};

SHADERS.fsq = `out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;

/* Tiling noise baked once. */
SHADERS.bakeNoise = NOISE + `in vec2 uv;out vec4 o;
float tn(vec2 p,float per,float s){vec2 i=floor(p),f=p-i;f=f*f*f*(f*(f*6.-15.)+10.);
  #define C(a) h21(mod(i+a,per)+s)
  return mix(mix(C(vec2(0)),C(vec2(1,0)),f.x),mix(C(vec2(0,1)),C(vec2(1)),f.x),f.y);}
float tf(vec2 q,float per,float s){float a=.5,v=0.;for(int i=0;i<6;i++){v+=a*tn(q*per,per,s+float(i)*31.);per*=2.;a*=.5;}return v/.984;}
float cell(vec2 q,float per){vec2 p=q*per,i=floor(p);float d=9.,e=9.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=i+vec2(x,y);vec2 r=g+h22(mod(g,per)+7.)-p;float l=dot(r,r);if(l<d){e=d;d=l;}else e=min(e,l);}return sqrt(e)-sqrt(d);}
void main(){o=vec4(tf(uv,8.,1.),tf(uv,8.,97.),sat(cell(uv,16.)),h21(floor(uv*512.)));}`;

/* Atmosphere: single scattering plus a cheap multiple-scattering term, up to five suns for the arc. */
SHADERS.skyLUT = NOISE + `in vec2 uv;out vec4 o;
uniform vec4 uSun[5];uniform float uRay,uMie,uOzone,uNight;uniform vec3 uDust;
const float RE=6360.,RA=6420.;
vec2 sph(vec3 p,vec3 d,float R){float b=dot(p,d),c=dot(p,p)-R*R,h=b*b-c;if(h<0.)return vec2(-1);h=sqrt(h);return vec2(-b-h,-b+h);}
vec3 dens(float h){return vec3(exp(-h/8.),exp(-h/1.3),max(0.,1.-abs(h-25.)/15.));}
void main(){
  float e=(uv.y-.5)*2.;e=sign(e)*e*e*PI*.5;float az=(uv.x-.5)*2.*PI;
  vec3 d=vec3(sin(az)*cos(e),sin(e),-cos(az)*cos(e));
  vec3 p=vec3(0.,RE+.35,0.);
  float t=sph(p,d,RA).y;vec2 g=sph(p,d,RE);bool hit=g.x>0.;if(hit)t=g.x;
  vec3 bR=vec3(5.8,13.5,33.1)*1e-3*uRay,bM=vec3(4.4)*1e-3*uMie*uDust,bO=vec3(.65,1.88,.085)*1e-3*uOzone,bMe=bM+vec3(4.4e-4)*uMie*(1.4-uDust);
  vec3 sum=vec3(0),od=vec3(0);const int N=22;float prev=0.;vec3 T=vec3(1);
  for(int i=0;i<N;i++){
    float f=(float(i)+1.)/float(N);float x=t*f*f,dt=x-prev;float m=prev+dt*.5;prev=x;
    vec3 q=p+d*m;float h=max(0.,length(q)-RE);vec3 D=dens(h);
    vec3 st=exp(-(bR*D.x+bMe*D.y+bO*D.z)*dt*.5);T*=st;
    for(int s=0;s<5;s++){
      if(uSun[s].w<=0.)continue;vec3 l=uSun[s].xyz;
      float tl=sph(q,l,RA).y;vec3 ol=vec3(0);float pl=0.;
      for(int j=0;j<6;j++){float ff=(float(j)+1.)/6.;float xl=tl*ff*ff;vec3 ql=q+l*(pl+xl)*.5;ol+=dens(max(0.,length(ql)-RE))*(xl-pl);pl=xl;}
      float sh=smoothstep(-.09,.03,dot(normalize(q),l)+sqrt(max(0.,2.*h/RE)));
      vec3 Ts=exp(-(bR*ol.x+bMe*ol.y+bO*ol.z))*sh;
      float mu=dot(d,l),g1=.76;
      float pR=.0597*(1.+mu*mu),pM=.1194*((1.-g1*g1)*(1.+mu*mu))/((2.+g1*g1)*pow(1.+g1*g1-2.*g1*mu,1.5));
      vec3 S=bR*D.x*pR+bM*D.y*pM;
      vec3 ms=(bR*D.x+bM*D.y)*.0796*(.30+.30*Ts)*smoothstep(-.24,.20,l.y)*1.35;
      sum+=uSun[s].w*T*(S*Ts+ms)*dt;
    }
    T*=st;
  }
  sum*=22.;
  if(hit){ // below the horizon: carry the horizon colour down, a little darker
    sum*=.75;}
  sum+=uNight*vec3(.0040,.0068,.0165)*(1.+2.*exp(-abs(e)*5.));
  o=vec4(sum,1.);}`;

/* A spiral galaxy, face on, baked once. */
SHADERS.bakeGalaxy = NOISE + `in vec2 uv;out vec4 o;uniform sampler2D uNoise;
float f(vec2 p){float s=0.,a=.5;for(int i=0;i<6;i++){s+=a*vn(p);p=R2*p*2.07+13.;a*=.52;}return s;}
void main(){
  vec2 p=(uv-.5)*2.;float r=length(p),th=atan(p.y,p.x);
  float lr=log(r+.02);
  float wob=(f(p*4.+3.)-.5)*1.5;
  float ph=2.*th-lr*5.4+wob;
  float arm=pow(.5+.5*cos(ph),2.2),arm2=pow(.5+.5*cos(ph*1.0+2.6+wob*.6),5.)*.45;
  float disc=exp(-r*4.1)*smoothstep(1.,.62,r);
  float bulge=exp(-r*r*95.)*2.6+exp(-r*17.)*1.5;
  // sheared noise gives the feathered look
  float sh=th*1.6-lr*4.2;vec2 q=vec2(cos(sh),sin(sh))*r;
  float fe=f(q*13.+1.),fi=f(p*30.);
  float dust=smoothstep(.42,.80,f(q*9.+5.)*.6+pow(.5+.5*cos(ph+.95),3.)*.55)*smoothstep(.03,.14,r)*smoothstep(1.,.4,r);
  float dust2=smoothstep(.45,.7,f(q*24.+vec2(8.,2.)))*.6;
  vec3 old=vec3(1.,.70,.42),yng=vec3(.42,.62,1.25);
  float body=disc*(.35+1.9*(arm+arm2)*(.35+1.1*fe));
  vec3 c=old*bulge+mix(old*vec3(1.,.86,.72),yng,smoothstep(.05,.34,r+arm*.1))*body;
  c*=mix(vec3(1),vec3(.10,.055,.035),dust*.92);c*=1.-dust2*.5*smoothstep(.06,.2,r);
  vec2 g=p*46.,ci=floor(g);vec2 rnd=h22(ci);float d=length(fract(g)-.2-.6*rnd);
  float hii=exp(-d*d*38.)*step(.80,h21(ci+9.))*arm*smoothstep(.1,.2,r)*smoothstep(.85,.4,r);
  c+=vec3(1.7,.28,.52)*hii*.55;
  for(int k=0;k<3;k++){vec2 s=p*(150.+110.*float(k)),i=floor(s);vec2 rr=h22(i+float(k)*19.);float dd=length(fract(s)-.25-.5*rr);
    float m=pow(h21(i+3.),14.);c+=mix(vec3(1.,.8,.6),vec3(.7,.85,1.3),rr.x)*exp(-dd*dd*22.)*m*(disc*7.*(.25+arm)+.03*smoothstep(1.,.3,r));}
  c*=.85+.3*fi;
  o=vec4(c*smoothstep(1.,.8,r),1.);}`;

/* The shell the sun throws off: rays, knots and arcs in polar coordinates, two gases in two channels plus glow. */
SHADERS.bakeNebula = NOISE + `in vec2 uv;out vec4 o;
float f(vec2 p){float s=0.,a=.5;for(int i=0;i<7;i++){s+=a*vn(p);p=R2*p*2.05+13.;a*=.52;}return s;}
float rf(vec2 p){float s=0.,a=.5,w=1.;for(int i=0;i<6;i++){float n=1.-abs(vn(p)*2.-1.);n*=n;s+=a*n*w;w=sat(n*1.8);p=R2*p*2.13+5.;a*=.55;}return s;}
void main(){
  vec2 p=(uv-.5)*2.;float r=length(p);
  vec2 w=vec2(f(p*2.3+1.),f(p*2.3+31.))-.5;vec2 q=p+w*.30;float rq=length(q);vec2 dir=q/(rq+1e-4);
  // everything that depends on angle samples a circle, so there is no seam
  float lob=.60+.22*(f(dir*1.6+4.)-.5)*2.;
  float rays=rf(dir*7.+rq*.9+w)*.6+rf(dir*19.+rq*.5)*.4;
  float sh1=exp(-pow((rq-lob*.62)/.10,2.)),sh2=exp(-pow((rq-lob*.98)/.055,2.)),sh3=exp(-pow((rq-lob*1.28)/.16,2.));
  float fil=rf(q*5.+w*2.),fil2=rf(q*11.+3.+w*3.);
  float in1=exp(-rq*rq*9.);
  float knots=pow(sat(rf(dir*24.+vec2(rq*1.2))-.35)*1.6,2.)*smoothstep(lob*.55,lob*.9,rq)*smoothstep(lob*1.25,lob*.95,rq);
  float O=in1*.55*(.5+fil)+sh1*(.35+1.3*fil*fil)+.22*sh2*fil2;
  float Ha=sh2*(.25+1.9*fil*fil2)+knots*1.5+sh1*.18*rays+sh3*.35*rays*fil;
  float S=sh3*(.12+rays*rays*1.0)*(.4+fil2)+knots*.4;
  float dk=smoothstep(.5,.85,f(q*6.+9.));
  o=vec4(vec3(Ha,O,S)*(1.-.55*dk)*smoothstep(1.,.86,r),1.);}`;

/* Sky for every era. Drawn behind everything at the far plane. */
SHADERS.skyVS = COMMON + `out vec3 vd;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
  vd=camFwd+camRight*p.x*tanX+camUp*p.y*tanY;gl_Position=vec4(p,1.,1.);}`;

const SKYLIB = `
uniform sampler2D uGalaxy,uNebTex;uniform sampler3D uVol;
float n3(vec3 p){return textureLod(uVol,p,0.).r;}
vec3 starCol(float h){return h<.25?vec3(1.,.72,.5):h<.7?vec3(1.,.95,.9):vec3(.66,.8,1.25);}
vec3 starLayer(vec3 d,float sc,float k,float dead){
  vec3 g=d*sc,i=floor(g);vec3 r=h33(i+k);vec3 c=i+.3+.4*r;float dd=length(cross(normalize(c),d))*sc;
  float w=max(px*sc*.75,.022);
  float m=pow(r.x,30.)*6.+pow(r.y,14.)*.12;
  float on=smoothstep(0.,.03,h33(i+k+5.).x-dead);
  float tw=.75+.25*sin(time*(3.+6.*r.z)+r.y*40.);
  return starCol(r.z)*m*on*tw*exp(-dd*dd/(w*w))*min(1.,.0011/(w/sc));}
vec3 starTrails(vec3 d){
  vec3 ax=normalize(vec3(.12,-.62,-.78));vec3 u=normalize(cross(ax,vec3(0,1,0))),v=cross(ax,u);
  float th=acos(clamp(dot(d,ax),-1.,1.)),ph=atan(dot(d,v),dot(d,u))/(2.*PI);vec3 s=vec3(0);
  for(int k=0;k<3;k++){float sc=210.+70.*float(k);float x=th*sc+float(k)*.33,i=floor(x);vec3 r=h33(vec3(i,float(k)*7.,3.));
    float a=fract(ph*(1.+floor(r.y*3.))+r.x+starRot/(2.*PI)),L=.10+.35*r.z;
    float w=max(px*sc*.8,.12),dd=(x-i-.5)/w;
    s+=starCol(r.z)*pow(r.y,5.)*exp(-dd*dd)*smoothstep(0.,.02,a)*smoothstep(L,L*.4,a);}
  return s*.10;}
vec3 milkyWay(vec3 d){
  vec3 pole=normalize(vec3(.62,.42,.66)),cx=normalize(cross(pole,vec3(0,1,0))),cy=cross(pole,cx);
  float b=dot(d,pole),l=atan(dot(d,cy),dot(d,cx));
  vec2 q=vec2(l*1.1,b*2.2);
  float n=texture(uNoise,q*.33).r*.6+texture(uNoise,q*1.1+.3).g*.3+texture(uNoise,q*3.7).r*.15;
  float n2=texture(uNoise,q*vec2(.5,.9)+.7).g*.65+texture(uNoise,q*2.3+.1).r*.35;
  float core=exp(-pow((l+1.35)/.55,2.));
  float band=exp(-b*b*(26.-12.*core))*(.45+1.3*core);
  float dk=smoothstep(.45,.62,n2+.30*exp(-b*b*170.)-.09);
  vec3 c=mix(vec3(.55,.66,1.),vec3(1.,.78,.55),core*.8)*band*smoothstep(.25,.85,n);
  c*=mix(vec3(1.),vec3(.16,.10,.09),dk*exp(-b*b*50.));
  float grain=texture(uNoise,q*7.).a;c+=band*pow(grain,30.)*1.4;
  return c;}
vec3 andromeda(vec3 d){
  vec3 c=normalize(androDir),x=normalize(cross(vec3(.42,.9,0.),c)),y=cross(c,x);
  float dz=dot(d,c);if(dz<.05)return vec3(0);
  vec2 q=vec2(dot(d,x),dot(d,y))/dz/androSize;q.y*=mix(3.1,1.35,androTwist);
  float r=length(q);if(r>1.25)return vec3(0);
  float tw=androTwist*(1.5*exp(-r*2.2)-.9*r*r);float cs=cos(tw),sn=sin(tw);q=mat2(cs,-sn,sn,cs)*q;
  q+=androTwist*.16*vec2(sin(q.y*4.+1.),sin(q.x*3.4));                      // tidal pull
  vec3 g=texture(uGalaxy,q*.5+.5,-.7).rgb;
  float halo=exp(-r*3.2)*.16+exp(-r*r*38.)*.5;
  return (g*1.5+halo*vec3(1.,.78,.58))*smoothstep(1.25,.8,r);}
vec3 nebulaCol(vec3 d){
  vec3 c=normalize(dwarfDir),x=normalize(cross(vec3(0,1,0),c)),y=cross(c,x);
  float a=acos(clamp(dot(d,c),-1.,1.));vec2 q=normalize(vec2(dot(d,x),dot(d,y))+1e-5)*a/1.9;
  vec3 s=vec3(0);
  vec3 a1=texture(uNebTex,q/nebZoom*.5+.5,-.5).rgb;
  float ca=cos(1.9),sa=sin(1.9);vec2 q2=mat2(ca,-sa,sa,ca)*q;
  vec3 a2=texture(uNebTex,q2/(nebZoom*1.55)*.5+.5,-.5).rgb;
  vec3 m=a1+a2*.55;
  s+=vec3(1.25,.16,.20)*m.r+vec3(.05,.62,.70)*m.g+vec3(1.0,.36,.07)*m.b;
  s+=vec3(.20,.42,.75)*exp(-a*a*5./(nebZoom*nebZoom))*.22;
  return s;}
vec3 giantSun(vec3 d,inout float cover){
  vec3 c=giantDir;float a=acos(clamp(dot(d,c),-1.,1.))/giantR;
  vec3 x=normalize(cross(vec3(0,1,0),c)),y=cross(c,x);vec2 u=normalize(vec2(dot(d,x),dot(d,y))+1e-6);
  vec3 col=vec3(0);
  float w=max(px/giantR,.0015);float in_=smoothstep(1.+w,1.-w,a);
  if(a<1.02){float r=min(a,.9995),z=sqrt(1.-r*r);vec3 q=vec3(u*r,z);float t=time*.011;
    vec3 s=q*1.1+vec3(t*.6,0,0);
    vec3 wv=vec3(n3(s*1.3+t),n3(s*1.3+.37),n3(s*1.3+.71-t))-.5;
    float n=n3(s*1.2+wv*.30+t*.7)*.5+n3(s*3.1+wv*.55-t)*.28+n3(s*7.3+wv*.8+t*1.4)*.15+n3(s*17.+wv)*.08;
    float cells=1.-abs(n3(s*2.2+wv*.6+t*.8)*2.-1.);
    float spots=smoothstep(.36,.27,n3(s*.9+wv*.25+.2));
    float T=sat((n-.30)*1.9)*.8+cells*cells*.25;T*=1.-.65*spots;
    float limb=.28+.72*pow(z,.62);
    col=mix(vec3(.75,.035,.004),vec3(3.4,.62,.055),smoothstep(.0,.65,T));
    col=mix(col,vec3(7.5,2.9,.62),smoothstep(.52,1.05,T));
    col*=limb*1.25;col+=vec3(1.4,.16,.02)*pow(1.-z,3.)*.8;}
  float o=max(0.,a-1.);
  vec3 pr=vec3(0);
  if(o<.35&&o>0.){float t=time*.02;float n=n3(vec3(u*1.6,t))*.6+n3(vec3(u*4.2,o*4.-t))*.4;
    pr=vec3(3.2,.42,.05)*smoothstep(.52,.78,n)*exp(-o*26.)*1.6+vec3(2.2,.3,.04)*exp(-o*60.);}
  vec3 cor=vec3(1.7,.36,.07)*(exp(-o*7.)*.55+exp(-o*2.2)*.16)*giantGlow;
  cover=in_;
  return col*in_*giantGlow+(1.-in_)*(pr*giantGlow+cor);}
vec4 cloudLayer(vec3 d){                                    // premultiplied
  if(d.y<.004)return vec4(0);
  float k=1./(d.y+.035);vec2 p=d.xz*k;vec2 dr=vec2(cloudT*.9,cloudT*.22);
  vec2 q=p*.030+dr*.02;
  vec2 wq=(texture(uNoise,q*.7+cloudT*.004).rg-.5)*.16;
  float base=texture(uNoise,q+wq).r*.62+texture(uNoise,q*2.9+wq*2.-dr*.013).g*.28+texture(uNoise,q*8.3+wq*3.).r*.14;
  float cov=mix(.74,.36,clouds);
  float dn=smoothstep(cov,cov+.22,base);
  if(dn<=.001)return vec4(0);
  vec2 ls=normalize(sunDir.xz+1e-4)*.012*(1.1-sunDir.y);
  float b2=texture(uNoise,q+wq+ls).r*.62+texture(uNoise,(q+ls)*2.9+wq*2.-dr*.013).g*.28+.07;
  float thick=sat((base-cov)*3.4),toSun=sat((b2-cov)*3.6);
  float mu=dot(d,sunDir);
  float edge=exp(-toSun*3.2);
  float silver=pow(sat(mu*.5+.5),26.)*2.8+pow(sat(mu*.5+.5),5.)*.55+.42;
  vec3 lit=sunCol*edge*silver*.34+ambUp*(.85-.45*thick)*(1.-.75*cloudDark)+skyLow(normalize(vec3(d.x,.05,d.z)))*.22;
  lit*=1.-.5*cloudDark*thick;
  float a=dn*smoothstep(.0,.09,d.y)*.97;
  vec3 hz=skyLow(normalize(vec3(d.x,max(d.y,.02),d.z)));
  lit=mix(hz,lit,smoothstep(.0,.20,d.y));
  return vec4(lit*a,a);}
vec4 cirrusLayer(vec3 d){
  if(d.y<.004)return vec4(0);
  vec2 p=d.xz/(d.y+.10);vec2 q=R2*p*vec2(.030,.11)+vec2(cloudT*.006,.3);
  q+=(texture(uNoise,q*.5).gr-.5)*.13;
  float n=texture(uNoise,q).g*.55+texture(uNoise,q*vec2(2.1,3.3)).r*.30+texture(uNoise,q*vec2(5.,9.)).g*.15;
  float a=smoothstep(.50,.78,n)*cirrus*smoothstep(.02,.22,d.y)*.7;
  float mu=dot(d,sunDir);
  vec3 c=sunCol*(.10+.75*pow(sat(mu*.5+.5),10.))+ambUp*.6;
  return vec4(c*a,a);}
vec3 auroraCol(vec3 d){
  if(d.y<.03)return vec3(0);vec3 s=vec3(0);
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  for(int i=0;i<20;i++){float f=(float(i)+j)/20.;float hgt=1.+f*1.5;vec2 p=d.xz/(d.y+.12)*hgt;
    float t=time*.03;vec2 q=p*.055+vec2(t*.10,0.);
    float w=(texture(uNoise,q*.8+t*.03).r-.5)*.55;
    float n=texture(uNoise,vec2(q.y*.55+w,q.x*.10+t*.05)).g;
    float c=exp(-pow((n-.5)*17.,2.));
    float fine=.55+.9*texture(uNoise,vec2(p.x*.35+w*3.,t*.4)).r;
    vec3 col=mix(vec3(.06,1.,.42),vec3(.52,.10,.95),smoothstep(.15,1.,f));
    s+=col*c*fine*exp(-f*2.3)*smoothstep(0.,.06,f);}
  return s*.15*smoothstep(.03,.25,d.y);}
vec3 sunBand(vec3 d){                                      // the days run together into a bright arch
  vec3 ax=normalize(vec3(0.,.64,.77));                      // pole behind the camera
  float dl=asin(clamp(dot(d,ax),-1.,1.))+.02-arcDecl;
  float w=.0105;float up=smoothstep(-.01,.05,d.y);
  float b=exp(-dl*dl/(w*w))*3.2+exp(-abs(dl)*26.)*.30+exp(-abs(dl)*6.)*.055;
  vec3 tint=mix(vec3(1.,.32,.06),vec3(1.,.72,.36),smoothstep(0.,.55,d.y));
  return tint*b*up;}
vec3 skyColor(vec3 d){
  vec3 base=skyLow(d);vec3 c=base;float cover=0.;
  float vis=smoothstep(-.02,.03,d.y);
  if(night>0.){
    vec3 s=vec3(0);
    if(trail<1.)s+=(starLayer(d,38.,1.,starDead)*1.6+starLayer(d,81.,9.,starDead)*.9+starLayer(d,170.,23.,starDead)*.5)*(1.-trail)*3.;
    if(trail>0.)s+=starTrails(d)*trail*7.;
    if(milky>0.)s+=milkyWay(d)*milky*.085;
    if(androSize>.001)s+=andromeda(d)*androGlow*.30;
    s*=stars;
    c+=s*night*exp(-.35/max(d.y+.03,.03)*.35)*vis;}
  if(aurora>0.)c+=auroraCol(d)*aurora;
  if(nebula>0.)c+=nebulaCol(d)*nebula*mix(.35,1.,vis);
  if(giantR>.001)c=c*(1.)+giantSun(d,cover)*mix(vec3(1.,.55,.4),vec3(1),smoothstep(0.,.3,d.y));
  if(arc>0.)c+=sunBand(d)*arc*1.25;
  if(sunDisc>0.){float a=acos(clamp(dot(d,sunDir),-1.,1.));
    float r=.0125;float disc=smoothstep(r,r*.80,a);
    c+=sunCol*sunDisc*(disc*26.+exp(-a*42.)*.55+exp(-a*11.)*.10)*smoothstep(-.012,.004,d.y);}
  if(moon>0.){vec3 m=moonDir;float a=acos(clamp(dot(d,m),-1.,1.))/.030;
    if(a<1.){vec3 x=normalize(cross(vec3(0,1,0),m)),y=cross(m,x);vec2 u=vec2(dot(d,x),dot(d,y))/.030;vec3 nn=vec3(u,sqrt(max(0.,1.-dot(u,u))));
      float li=sat(dot(nn,normalize(vec3(-.8,.25,.42))));float mr=texture(uNoise,u*.13+.4).r*.7+texture(uNoise,u*.5).g*.3;
      c=mix(c,vec3(.82,.80,.74)*li*(.45+.9*mr)*1.1+base,moon*smoothstep(1.,.96,a));}
    else c+=vec3(.5,.55,.65)*exp(-(a-1.)*1.1)*.05*moon;}
  if(dwarf>0.){float a=acos(clamp(dot(d,normalize(dwarfDir)),-1.,1.));
    vec3 x=normalize(cross(vec3(0,1,0),dwarfDir)),y=cross(normalize(dwarfDir),x);float u=abs(dot(d,x)),v=abs(dot(d,y));
    c+=dwarf*vec3(.75,.88,1.2)*(exp(-a*a*90000.)*60.+exp(-a*150.)*2.2+exp(-a*16.)*.16+exp(-u*900.)*exp(-v*22.)*2.+exp(-v*900.)*exp(-u*22.)*2.);}
  if(cirrus>0.){vec4 k=cirrusLayer(d);c=c*(1.-k.a)+k.rgb;}
  if(clouds>0.){vec4 k=cloudLayer(d);c=c*(1.-k.a)+k.rgb;}
  return c;}
`;
SHADERS.skyFS = COMMON + SKYLIB + `in vec3 vd;out vec4 o;void main(){vec3 d=normalize(vd);if(reflPass>.5)d.y=abs(d.y);o=vec4(skyColor(d),1.);}`;
