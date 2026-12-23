// All the GLSL that is not anatomy.
'use strict';

// ── the ground: sand everywhere, with up to two flat things lying on it ─────────────────────────────────
// ground() is called from the floor shader and from the skin, with the same arguments. That is the whole trick.
const G_GROUND = `
uniform vec3 uCam; uniform float uPix;           // eye position; size of one pixel per unit of distance
uniform sampler2D uSandT,uCausT,uA,uAx,uB,uBx,uMirT; uniform sampler2DShadow uShT;
uniform vec4 uAp,uAq,uBp,uBq;                    // place (x,z,cos,sin) and (half size, kind, how wrong its guess is)
uniform mat4 uShM,uVP0; uniform float uCausA,uDark,uShR; uniform vec3 uSun;
const vec3 SUNC=vec3(1.0,.885,.70)*2.35, SKYC=vec3(.36,.52,.68)*.92;

vec3 wrongHue(vec3 c,float a){                   // same brightness, different colour
  float y=dot(c,LUM);vec3 d=c-(c.r+c.g+c.b)/3.;
  float cs=cos(a),sn=sin(a);const vec3 k=vec3(.57735);
  d=d*cs+cross(k,d)*sn;d-=dot(d,LUM);d*=1.45;
  float m=1.;for(int i=0;i<3;i++){float v=i==0?d.r:i==1?d.g:d.b;if(v<0.)m=min(m,(y*.985)/-v);else if(v>0.)m=min(m,(1.15-min(y,1.))/v);}
  return y+d*m;
}
vec2 sheetUV(vec2 q,vec4 p){q-=p.xy;return vec2(p.z*q.x+p.w*q.y,-p.w*q.x+p.z*q.y);}
// fp: footprint in world units. guess: 0 truth, 1 what the animal believes. m: kind of thing hit (0 sand).
vec3 oneSheet(vec3 under,vec2 q,float fp,float guess,vec4 p,vec4 s,sampler2D T,sampler2D X,inout float m,inout vec2 suv){
  if(s.z<.5)return under;
  vec2 l=sheetUV(q,p),e=abs(l)-s.xy;float d=max(e.x,e.y);
  if(s.z<1.){if(d>0.)return under;vec4 w=textureLod(T,l/s.xy*.5+.5,log2(max(fp*float(textureSize(T,0).x)/(2.*s.x),.25)));float k=w.a*s.w*(.80+.30*under.r);return mix(under,under*vec3(.16,.075,.045),k);} // writing on the sand
  vec2 so=sheetUV(q+uSun.xz*.22/uSun.y,p);vec2 es=abs(so)-s.xy; // its thin shadow on the sand
  if(m<.5)under*=mix(1.,.52,smoothstep(.22,-.06,max(es.x,es.y)));
  if(d>fp)return under;
  vec2 u=l/s.xy*.5+.5;vec2 ts=vec2(textureSize(T,0));float lod=log2(max(fp*ts.x/(2.*s.x),.25));
  vec4 a;
  if(s.z>3.5&&s.z<4.5){vec4 c=uVP0*vec4(q.x,0.,q.y,1.);a=vec4(textureLod(uMirT,c.xy/c.w*.5+.5,max(.6,log2(fp/uPix/30.))).rgb,1.);}
  else{a=textureLod(T,u,lod);if(guess>.001){vec3 g=s.w>=0.?wrongHue(a.rgb,s.w+.35*sin(l.x*.21+l.y*.16)):textureLod(X,u,lod).rgb;a.rgb=mix(a.rgb,g,guess);}}
  float k=a.a*smoothstep(fp,-fp,d);
  if(k>.5){m=s.z;suv=u;}
  return mix(under,a.rgb,k);
}
vec3 ground(vec2 q,float fp,float guess,out float m,out vec2 suv){
  m=0.;suv=vec2(0);
  float lod=log2(max(fp*85.3,.25));
  vec3 c=textureLod(uSandT,q/24.,lod).rgb;
  c*=.80+.40*textureLod(uSandT,q/61.+.31,4.).a*1.1;
  c=oneSheet(c,q,fp,guess,uAp,uAq,uA,uAx,m,suv);
  c=oneSheet(c,q,fp,guess,uBp,uBq,uB,uBx,m,suv);
  return c;
}
float caustic(vec2 q){
  float a=texture(uCausT,q/13.).r,b=texture(uCausT,q.yx/17.3+.37).r;
  return mix(1.,.42+1.1*min(a,b)+.35*a*b,uCausA);
}
float shadow(vec3 w,float r){
  vec4 s=uShM*vec4(w,1.);vec3 p=s.xyz*.5+.5;if(max(abs(s.x),abs(s.y))>.98)return 1.;
  float a=0.,j=h21(gl_FragCoord.xy)*6.28;
  for(int i=0;i<10;i++){float t=float(i)*2.4+j,d=sqrt((float(i)+.5)/10.)*r;a+=texture(uShT,vec3(p.xy+d*vec2(cos(t),sin(t)),p.z-.002));}
  return a/10.;
}
// light arriving at a flat bit of floor, without the animal's shadow
vec3 floorLight(vec2 q,float m){
  vec3 L=SKYC+SUNC*uSun.y*caustic(q);
  L*=1.-.35*smoothstep(10.,30.,length(q-vec2(-1.,1.)));
  L*=1.-uDark;
  if(m>2.5&&m<3.5)L=vec3(1.45);else if(m>3.5)L=vec3(1.);
  return L;
}
vec3 water(vec3 c,vec2 q){float d=smoothstep(-6.,-34.,q.y);return mix(c,vec3(.04,.24,.32)*(1.-uDark),d*.8);}
`;

// ── things drawn once ───────────────────────────────────────────────────────────────────────────────────
const FS_SAND = G_COMMON + `
in vec2 uv;out vec4 o;
float per;vec2 wr(vec2 i){return mod(i,per);}
void main(){
  vec2 p=uv;per=12.;float n=0.,a=.5;vec2 q=p*per;
  for(int i=0;i<6;i++){vec2 I=floor(q),f=q-I;f=f*f*(3.-2.*f);n+=a*mix(mix(h21(wr(I)+.5),h21(wr(I+vec2(1,0))+.5),f.x),mix(h21(wr(I+vec2(0,1))+.5),h21(wr(I+vec2(1,1))+.5),f.x),f.y);a*=.55;q*=2.;per*=2.;}
  vec3 c=mix(vec3(.46,.31,.17),vec3(.74,.57,.36),smoothstep(.25,.85,n));
  // grains
  per=600.;q=p*per;float bd=9.;vec3 id=vec3(0);vec2 bv=vec2(0);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=floor(q)+vec2(x,y);vec3 h=h23(wr(g)+3.3);vec2 v=g+.5+.8*(h.xy-.5)-q;float d=dot(v,v);if(d<bd){bd=d;id=h23(wr(g)+17.);bv=v;}}
  c*=.72+.50*id.x;c*=1.+.35*dot(bv,vec2(-.7,.7));
  c=mix(c,vec3(.86,.80,.70),step(.93,id.y)*.8);c=mix(c,vec3(.12,.09,.08),step(id.y,.055)*.8);c=mix(c,vec3(.55,.22,.12),step(.95,id.z)*.6);
  c*=1.-.35*smoothstep(.10,.55,bd);
  // pebbles and broken shell, three sizes
  for(int k=0;k<3;k++){
    per=k==0?104.:k==1?39.:15.;q=p*per;float dens=k==0?.20:k==1?.17:.20;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 g=floor(q)+vec2(x,y);vec3 h=h23(wr(g)+float(k)*31.7+5.),e=h23(wr(g)+float(k)*11.3+90.);if(h.z>dens)continue;
      vec2 v=q-(g+.5+.5*(h.xy-.5));float R=.12+.26*e.x*e.x;vec2 w=rot(e.y*6.28)*v;w.y*=1.2+.8*e.z;w+=.04*sin(w.yx*17.+e.xy*20.);
      float d=length(w)/R;
      vec2 sh=v-vec2(-.05,-.05)*(.5+R);sh=rot(e.y*6.28)*sh;sh.y*=1.2+.8*e.z;c*=1.-.45*smoothstep(1.25,.8,length(sh)/R);
      float in1=smoothstep(1.,.88,d);
      vec3 pc=e.z<.3?vec3(.80,.74,.66):e.z<.5?vec3(.36,.20,.14):e.z<.68?vec3(.24,.25,.26):e.z<.86?vec3(.62,.47,.30):vec3(.74,.50,.42);
      pc*=.75+.5*h21(floor(w*30./R)*.1+g);float z=sqrt(max(0.,1.-d*d));
      pc*=.62+.55*z+.45*dot(v/R,vec2(.6,.6))*(1.-z*.4);
      c=mix(c,pc,in1);
    }
  }
  float rip=sin(6.2832*(p.y*8.+.35*sin(6.2832*(p.x*3.+.2*sin(6.2832*p.y*2.)))+n*.5));
  c*=1.+.13*rip;
  o=vec4(c,n);
}`;

// Skin relief and handy noise, laid out on the pelt. r papillae, g wrinkles, b slow noise, a fast noise
const FS_PAP = G_COMMON + `
in vec2 uv;out vec4 o;
void main(){
  vec2 p=uv*PELTS-PELT0;float r=length(p*vec2(p.x>0.?1./3.9:1./5.7,1./2.8)),h=0.;
  for(int k=0;k<2;k++){
    float f=k==0?1.05:2.5;vec2 q=p*f;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 g=floor(q)+vec2(x,y);vec3 e=h23(g+float(k)*77.+2.);if(e.z>(k==0?.55:.5))continue;vec2 v=q-(g+.5+.7*(e.xy-.5));float R=.20+.22*e.z;h+=(k==0?.42:.16)*exp(-dot(v,v)/(R*R));}
  }
  h*=.55+.7*smoothstep(.45,.95,r);if(p.x>4.75)h*=.7;
  for(int i=0;i<6;i++){float x=-3.6+1.25*float(i);vec2 v=vec2(p.x-x,abs(p.y)-2.55*sqrt(max(0.,1.-pow(x/(x>0.?4.2:5.9),2.))));h+=.34*exp(-dot(v,v)*7.);} // the row along the edge of the back
  vec2 w=p*rot(.3);float wr=abs(vn(w*vec2(5.,9.))-.5)+.6*abs(vn(w*vec2(13.,17.)+4.)-.5)+.3*abs(vn(p*34.)-.5);
  o=vec4(h,wr,fbm(p*.55+3.),vn(p*21.));
}`;

const VS_CAUS = `
layout(location=0) in vec4 aP;uniform float uT;out vec2 a,b;
void main(){vec2 p=aP.xy*1.3-.15,g=vec2(0);
  #define W(kx,ky,am,ph) {vec2 k=vec2(kx,ky)*6.28318;float l=length(k);g+=k/l*(am)*cos(dot(k,p)+uT*sqrt(l)*.42+ph);}
  W(1.,2.,.9,0.)W(-2.,1.,.8,1.7)W(3.,-1.,.7,2.9)W(2.,3.,.62,4.1)W(-3.,2.,.6,.6)W(4.,1.,.5,5.2)W(-1.,-5.,.46,3.3)W(5.,-3.,.36,1.1)W(-4.,-4.,.33,2.2)W(6.,2.,.26,4.9)W(-3.,7.,.22,.3)W(7.,-5.,.17,3.9)
  a=p;b=p+g*.030;gl_Position=vec4(b*2.-1.,0,1);}`;
const FS_CAUS = `in vec2 a,b;out vec4 o;void main(){float A=length(cross(vec3(dFdx(a),0),vec3(dFdy(a),0))),B=length(cross(vec3(dFdx(b),0),vec3(dFdy(b),0)));o=vec4(min(A/max(B,1e-9),6.)*.5,0,0,1);}`;

// ── passes that draw the animal ─────────────────────────────────────────────────────────────────────────
const VS_BODY = G_BODY + `
layout(location=0) in vec4 aP;uniform mat4 uVP;uniform float uMode;  // 0 drawn, 1 pelt, 2 shadow, 3 reflection
out vec3 vW,vN,vAux;out vec2 vPelt;flat out float vPart;flat out float vSide;
void main(){
  vW=surf(aP.xy,aP.z,aP.w,vPelt,vAux);vPart=aP.z;vSide=aP.w;vN=vec3(0,1,0);
  if(uMode<.5||uMode>2.5)vN=surfN(aP.xy,aP.z,aP.w,vW);
  if(uMode>.5&&uMode<1.5)gl_Position=vec4(peltUV(vPelt)*2.-1.,0,1);
  else if(uMode>2.5)gl_Position=uVP*vec4(vW.x,-vW.y,vW.z,1);
  else gl_Position=uVP*vec4(vW,1);
}`;
const FS_NONE = `void main(){}`;
const FS_POS = `in vec3 vW,vN,vAux;in vec2 vPelt;flat in float vPart,vSide;out vec4 o;void main(){if(vPart>1.5&&vPart<2.5&&vAux.x<0.)discard;o=vec4(vW,1);}`;
const FS_DILATE = `in vec2 uv;out vec4 o;uniform sampler2D uS;void main(){vec2 t=1./vec2(textureSize(uS,0));vec4 c=texture(uS,uv);if(c.a>.99){o=c;return;}c=vec4(0);for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec4 s=texture(uS,uv+vec2(x,y)*t*1.5);c+=s*exp(-float(x*x+y*y)*.5);}o=c.a>.001?c/c.a:vec4(0);}`;

// ── the skin's mind ─────────────────────────────────────────────────────────────────────────────────────
// One texel of pelt is a patch of pigment sacs. Each frame it looks at the ground behind it, decides, and changes a little.
const FS_SIM = G_COMMON + G_GROUND + `
in vec2 uv;out vec4 o;
uniform sampler2D uPrev,uPosM,uPapT,uKT,uMem;
uniform float uT,uDt,uMimic,uGuess,uBlur,uRate,uCloud,uPale,uFeed,uDream,uCloudPh; uniform vec4 uPoke[6]; uniform vec2 uRot; uniform vec3 uPos;

vec3 own(vec2 p,vec4 n){ // what it looks like when it is not looking like something else
  float z=abs(p.y),r=length(p*vec2(p.x>0.?1./3.9:1./5.7,1./2.8)),t=uT;
  bool hd=p.x>4.75,arm=p.x>8.2&&z<2.9;
  vec3 plum=vec3(.115,.020,.045),rust=vec3(.40,.085,.028),cream=vec3(.86,.72,.50),yel=vec3(.86,.44,.035),teal=vec3(.03,.42,.44),pink=vec3(.62,.07,.17);
  vec3 c=mix(plum,rust,smoothstep(.35,.72,n.b+.18*n.a));
  c*=.62+.75*smoothstep(.2,.7,n.a);c=mix(c,vec3(.72,.24,.05),.55*smoothstep(.62,.80,vn(p*3.1+n.b*4.))*smoothstep(1.,.5,r));
  float w=sin(p.x*3.9+7.*n.b+1.3*cos(z*1.7)+z*1.2),w2=sin(p.x*11.+9.*n.b+2.*cos(z*2.3+1.)); // zebra, wide and narrow
  float env=1.-smoothstep(.78,1.,r+.12*(n.b-.5)),zb=max(smoothstep(.66,.80,w+.22*(n.a-.5)),smoothstep(.80,.93,w2+.25*(n.a-.5))*smoothstep(.1,-.6,w)*.75)*env;
  if(hd)zb=0.;
  c*=1.-.65*smoothstep(.25,.62,w)*env*(hd?0.:1.);
  c=mix(c,cream,zb*.92);
  float fl=smoothstep(.70,.78,vn(p*8.3+2.))*smoothstep(.45,.6,n.b+.1);c=mix(c,cream*.9,fl*.8);
  if(!hd){
    float sq=smoothstep(.10,-.04,max(abs(p.x+.5)-.72,z-.95)+.16*(n.b-.5)+.05*(n.a-.5));c=mix(c,cream*1.08,sq*.94);
    float sp=exp(-pow((p.x-2.55)*2.6,2.)-pow((z-1.0)*3.,2.));c=mix(c,cream,smoothstep(.4,.6,sp));
    float line=exp(-pow((r-1.035)*22.,2.));c=mix(c,teal*1.5,line*smoothstep(.2,.6,sin(p.x*7.+z*3.)*.5+.6));
    float fin=smoothstep(1.03,1.10,r);
    float fs=sin(p.x*5.5+z*2.+t*1.2);
    c=mix(c,mix(vec3(.24,.05,.22),yel,smoothstep(.1,.7,fs)),fin*.95);
    float dots=smoothstep(.55,.75,vn(p*4.7+9.));c=mix(c,cream,dots*fin*.8);
  }else if(!arm){
    c=mix(plum,pink,smoothstep(.3,.8,n.b+.2*n.a));
    float bar=smoothstep(.13,.02,abs(p.x-6.0-.25*cos(p.y*1.6))-.10);c=mix(c,cream,bar*.95);
    c=mix(c,yel,smoothstep(.35,.0,abs(length(vec2(p.x-6.85,z-1.25))-.62)-.02)*.9);
    if(p.x>10.&&z>2.8){vec2 e=vec2(p.x-11.2,z-3.68);float q=length(e)/.86;c=mix(yel,pink*.8,smoothstep(.45,.95,q+.3*(n.b-.5)));c=mix(c,cream,smoothstep(.7,.9,sin(atan(e.y,e.x)*11.))*smoothstep(.5,.7,q)*.7);}
  }
  if(arm&&z<3.){
    float i=floor(p.y/.72),l=(p.y-(i+.5)*.72)/.33,s=(p.x-8.3)/5.9;
    c=mix(plum*1.4,pink,smoothstep(-.2,.5,sin(s*34.+i*2.-t*1.5)));c=mix(c,yel,smoothstep(.25,.0,abs(l)-.12)*.85*(1.-s));
    c=mix(c,vec3(.75,.05,.02),smoothstep(.55,.95,s));c=mix(c,cream,smoothstep(.60,.78,vn(vec2(s*26.+i*7.,l*2.2)))*.85);
  }
  return c;
}
void main(){
  vec2 p=uv*PELTS-PELT0;vec4 W=texture(uPosM,uv),S=texture(uPrev,uv);
  if(W.a<.02){o=vec4(textureLod(uPrev,uv,3.).rgb,0);return;}
  W.xyz/=W.a;vec4 n=texture(uPapT,uv);
  vec2 q=uCam.xz+(W.xz-uCam.xz)*uCam.y/max(uCam.y-W.y,.1);
  float lag=h21(floor(uv*vec2(620.,262.))); // every patch has its own reaction time
  float K=smoothstep(.36,.64,texture(uKT,uv).r+(lag-.5)*.42+(n.b-.5)*.35);
  float m;vec2 su;float fp=max(uPix*distance(uCam,W.xyz),PELTS.x/float(textureSize(uPrev,0).x));
  float lost=uBlur*(.6+.8*n.b);
  vec3 copy=ground(q+lost*.25*vec2(n.a-.5,lag-.5),fp*(1.+lost*lost*26.),uGuess*(1.-K),m,su);
  vec3 me=own(p,n);
  float front=(14.6-p.x)/21.8+.20*(n.b-.5)+.05*(lag-.5),mm=smoothstep(0.,.14,uMimic*1.42-front-.16);
  vec3 T=mix(me,copy,mm);
  float edge=mm*(1.-mm)*4.;T=mix(T,vec3(.93,.80,.55),edge*.55*step(.35,lag));
  float fbk=0.;
  if(uFeed>0.){ // in front of a mirror there is nothing to copy but the copy
    float t=uT*.23;
    vec2 c1=vec2(3.2*sin(t*.7)-1.,1.2*sin(t*1.1)),d=p-c1;
    float a=.030*sin(t*.9)+.018,z=.982+.012*sin(t*1.7);
    vec2 u2=peltUV(c1+rot(a)*d*z+.03*vec2(sin(p.y*2.+t*3.),cos(p.x*1.7-t*2.)));
    // alpha carries the pattern: sharpened, turned a little and fed back to itself, so stripes grow out of nothing
    float lv=2.9+.55*sin(t*1.3+p.x*.25),u0=textureLod(uPrev,u2,0.).a,b1=textureLod(uPrev,u2,lv).a,b2=textureLod(uPrev,u2,lv+2.1).a,b3=textureLod(uPrev,u2,6.5).a;
    fbk=u0+(b1-b2)*1.7+(.5-b3)*.10+.05*(vn(p*3.+vec2(t*9.,-t*7.))-.5)+.03*(n.a-.5);fbk=clamp(.5+(fbk-.5)*1.05,0.,1.);
    float ph=t*.80+n.b*2.4+p.x*.10+.25*sin(p.y*.8+t),i4=mod(floor(ph),4.),f4=smoothstep(.35,.65,fract(ph)+.3*(lag-.5));
    #define PD(i) ((i)<.5?vec3(.055,.03,.42):(i)<1.5?vec3(.40,.012,.07):(i)<2.5?vec3(.004,.13,.20):vec3(.17,.012,.24))
    #define PL(i) ((i)<.5?vec3(.98,.36,.01):(i)<1.5?vec3(.01,.56,.50):(i)<2.5?vec3(.96,.15,.19):vec3(1.,.70,.26))
    float i5=mod(i4+1.,4.);vec3 da=mix(PD(i4),PD(i5),f4),li=mix(PL(i4),PL(i5),f4);
    vec3 g=mix(da,li,smoothstep(.34,.66,fbk));g=mix(g,vec3(1.08,.98,.82),smoothstep(.90,1.,fbk)*.12);
    T=mix(T,g,uFeed);
  }
  if(uDream>0.){ // asleep: it goes back through everything it has been
    float t=uT/6.5+.35*fbm(p*.22+uT*.02),k=floor(t),f=fract(t);
    vec2 w=vec2(fbm(p*.30+vec2(uT*.13,3.)),fbm(p*.30+vec2(7.,-uT*.11)))-.47;
    #define ME(i,v) textureLod(uMem,(fract((v)*.97)*.985+.0075+vec2(mod(i,2.),floor(mod(i,4.)*.5)))*.5,.5).rgb
    float zA=.80+.18*sin(uT*.21+k*2.),zB=.80+.18*sin(uT*.21+k*2.+2.);vec2 c0=vec2(1.5,0.);
    vec3 A=ME(k,peltUV(c0+rot(.10*sin(uT*.17+k))*(p-c0)*zA+w*2.2)),B=ME(k+1.,peltUV(c0+rot(.10*sin(uT*.17+k+1.))*(p-c0)*zB-w*2.2));
    float fr=.5+.55*sin(p.x*.42+k*2.1)*.6+1.1*(n.b-.5)+.06*(lag-.5),mm=smoothstep(.0,.10,f*1.7-.2-fr);
    vec3 D=mix(A,B,mm);float y=dot(D,LUM);D=max(y+(D-y)*1.55,0.);
    float br=smoothstep(-.75,.5,sin(p.x*.62+.5*sin(p.y*.7)-uT*.8+n.b*3.));D*=.22+1.05*br;
    D+=vec3(1.,.62,.25)*mm*(1.-mm)*3.*(.3+.7*lag);D+=vec3(.010,.004,.022);
    T=mix(T,D,uDream);
  }
  if(uCloud>0.){float b=sin(p.x*1.05+.35*abs(p.y)-uCloudPh+n.b*1.4);b=smoothstep(.15,.75,b+.2*(lag-.5));T=mix(T,T*vec3(.10,.07,.09),b*uCloud);}
  if(uPale>0.){ // the bluff: go white, and draw two large eyes on your back
    vec2 e=vec2(p.x+.3,abs(p.y)-1.25);float d=length(e*vec2(1.,1.1));
    vec3 g=vec3(.93,.88,.78);float r=length(p*vec2(p.x>0.?1./3.9:1./5.7,1./2.8));
    g=mix(g,vec3(.03,.015,.02),smoothstep(.62,.54,d));g=mix(g,vec3(.35,.2,.12),smoothstep(.07,.0,abs(d-.72)));
    if(p.x<4.7)g=mix(g,vec3(.04,.02,.03),smoothstep(.05,.0,abs(r-1.30)-.05));
    T=mix(T,g,uPale*smoothstep(.0,.2,uPale*1.3-front*.3));
  }
  vec2 lb=W.xz-uPos.xz;lb=vec2(uRot.x*lb.x-uRot.y*lb.y,uRot.y*lb.x+uRot.x*lb.y); // back to body coordinates
  float fl=0.;
  for(int i=0;i<6;i++){vec4 k=uPoke[i];if(k.w<=0.)continue;float d=length(lb-k.xy)+.5*(n.b-.5),R=k.z*6.5;float ring=smoothstep(1.15,.25,abs(d-R))*exp(-k.z*1.25)*k.w;fl+=ring;T=mix(T,mix(vec3(1.,.90,.68),T*.08,smoothstep(-.2,.2,d-R)),sat(ring*1.3));}
  float rate=uRate*(.35+1.5*lag*lag)*(1.+6.*sat(fl)+5.*uPale);
  vec3 c=mix(S.rgb,T,1.-exp(-uDt*rate));
  o=vec4(c,uFeed>0.?mix(S.a,fbk,.6):mix(S.a,sat(fl+edge),1.-exp(-uDt*8.)));
}`;

// ── how skin turns into light ───────────────────────────────────────────────────────────────────────────
// Pigment sits in elastic sacs over a pale reflecting layer. Muscles pull a sac open to darken that spot. Three kinds,
// three sizes. Each layer leaves the average colour of the area alone, so from a distance the copy stays exact.
const G_SACS = `
uniform sampler2D uSkin;uniform float uGrain,uTw;
vec3 sacs(vec2 p,vec3 T,float px,float fr,float sd,vec3 kd,vec3 cw,inout float glint){
  float cpx=1./(fr*px),fade=smoothstep(1.7,4.2,cpx);if(fade<=0.)return vec3(1);
  float near=smoothstep(9.,26.,cpx);
  vec2 g=p*fr+sd*7.1,I=floor(g);vec3 pr=vec3(1),kg=mix(vec3(1),kd,mix(uGrain,1.,near));float cv=0.;
  float Y0=dot(T,LUM),m0=max(T.r,max(T.g,T.b))+.04,a0=clamp(cw.x*(1.-sqrt(sat(Y0*1.12)))+cw.y*sat((T.r-T.g)/m0)+cw.z*sat((min(T.r,T.g)-T.b)/m0),.03,.80);
  vec3 E=.3844*a0*3.1416*(1.-pow(kg,vec3(1.45-.8*a0)));  // expected loss of light, given back below
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 c=I+vec2(x,y);vec3 h=h23(c+sd*19.7);vec2 at=c+.5+.70*(h.xy-.5);vec2 v=g-at;float d=length(v);if(d>.80)continue;
    vec3 t=near>0.?textureLod(uSkin,peltUV((at-sd*7.1)/fr),0.).rgb:T;
    float Y=dot(t,LUM),mx=max(t.r,max(t.g,t.b))+.04;
    float a=cw.x*(1.-sqrt(sat(Y*1.12)))+cw.y*sat((t.r-t.g)/mx)+cw.z*sat((min(t.r,t.g)-t.b)/mx);
    a=clamp(a*(.66+.68*h.z),.030,.80);
    float r=.62*sqrt(a)*(1.+.10*uTw*sin(uTime*(1.5+5.*h.x)+h.y*40.)),ru=r,den=1.;
    if(near>0.){
      if(d>r*1.8+.05)continue;
      float an=atan(v.y,v.x),n=11.+floor(h.z*8.);
      ru=r*(1.+near*(.030*sin(an*n+h.x*9.)+.045*sin(an*3.+h.y*7.)+.03*sin(an*5.+h.x*17.)));
      float q=d/max(ru,.01);den=mix(1.,.62+.62*smoothstep(1.,.35,q)+.35*smoothstep(.16,.0,abs(q-.93)),near); // thin in the middle ground, dark at the core and the hem
      float mus=smoothstep(.16,.0,abs(fract(an*n/6.2832+h.x)-.5)*d/r*2.)*smoothstep(r*1.75+.05,r,d)*step(ru,d)*near; // muscles that pull it open
      pr*=1.-.16*mus;
    }
    float aa=max(.75/cpx,.012+.03*near),cov=smoothstep(ru+aa,ru-aa,d);
    if(cov<=0.)continue;vec3 k=pow(kg,vec3((1.45-.8*a)*den));
    pr*=mix(vec3(1),k,cov);cv=max(cv,cov);
  }
  glint=max(glint,(1.-cv)*near);
  return mix(vec3(1),pr*exp(min(E,vec3(1.2))),fade);
}
vec3 pigment(vec2 p,vec3 T,float px,out float bare){
  bare=0.;vec3 k=sacs(p,T,px,12.,1.,vec3(.30,.20,.19),vec3(.92,.10,.0),bare);
  k*=sacs(p,T,px,18.,2.,vec3(.98,.44,.28),vec3(.10,.70,.12),bare);
  k*=sacs(p,T,px,27.,3.,vec3(1.,.86,.32),vec3(.06,.10,.62),bare);
  return k;
}`;

const FS_SKIN = G_COMMON + G_GROUND + `
uniform float uTime;` + G_SACS + `
in vec3 vW,vN,vAux;in vec2 vPelt;flat in float vPart,vSide;out vec4 o;
uniform sampler2D uPapT;uniform float uCS,uWet,uIri,uGlow,uLid,uPupil,uMode,uFlat,uFinA,uPapA;uniform vec2 uGaze;uniform vec2 uRot;uniform float uUnder;

float pupilD(vec2 e){ // the W
  float w=.40,x=clamp(e.x/w,-1.,1.),op=uPupil;
  float yc=.105*cos(x*6.2832)*(1.-op*.75)-.03*x*x-.02;
  float th=mix(.082,.24,op)*pow(max(0.,1.-x*x*.92),.45);
  return length(vec2(max(abs(e.x)-w,0.),e.y-yc))-th;
}
void main(){
  vec3 V=normalize(uCam-vW);float dist=distance(uCam,vW),fp=uPix*dist;
  if(uMode>2.5){V=normalize(vec3(uCam.x,-uCam.y,uCam.z)-vec3(vW.x,vW.y,vW.z));V=normalize(vec3(uCam.x-vW.x,-uCam.y-vW.y,uCam.z-vW.z));}
  vec3 N=normalize(vN);
  bool fin=vPart<.5;
  float r=length(vPelt*vec2(vPelt.x>0.?1./3.9:1./5.7,1./2.8));
  float finK=fin?smoothstep(1.05,1.35,r)*step(vPelt.x,3.4):0.;
  if(dot(N,V)<0.)N=-N;
  // relief
  vec2 pu=peltUV(vPelt),dx=vec2(.035,0);
  vec4 n0=texture(uPapT,pu);
  float hx=texture(uPapT,pu+vec2(.035/PELTS.x,0)).g-n0.g,hz=texture(uPapT,pu+vec2(0,.035/PELTS.y)).g-n0.g;
  vec3 tx=vec3(uRot.x,0,-uRot.y),tz=vec3(uRot.y,0,uRot.x);
  float nz=smoothstep(.0036,.0013,fp);
  if(nz>0.){vec2 e=vec2(.004,0);
    #define FW(v) (abs(vn((v)*vec2(31.,47.))-.5)+.5*abs(vn((v)*vec2(83.,61.)+5.)-.5))
    float f0=FW(vPelt);hx=mix(hx,.24*(FW(vPelt+e.xy)-f0),nz);hz=mix(hz,.24*(FW(vPelt+e.yx)-f0),nz);}
  vec3 Nd=normalize(N-(tx*hx+tz*hz)*(.42+1.0*uPapA));
  vec4 S=texture(uSkin,pu);vec3 T=max(S.rgb,0.);
  float bare;vec3 pg=pigment(vPelt,T,fp,bare);
  vec3 alb=T*pg;
  // what is behind this point, and its light
  vec2 q=uCam.xz+(vW.xz-uCam.xz)*uCam.y/max(uCam.y-vW.y,.1);
  float cs=uCS,m=uUnder;vec2 su;vec3 gc=vec3(0),Lf=gc;bool see=cs>.001||finK>0.;
  if(see){gc=ground(q,fp,0.,m,su);Lf=floorLight(q,m);}
  // light on the body
  vec3 Ls=uSun;float nl=dot(Nd,Ls);
  float sh=uMode>2.5||cs>.985?1.:shadow(vW+N*.10,.004+.004*uShR);
  float dif=max(nl,0.)*.88+.12*max((nl+.5)/1.5,0.);
  vec3 L=SKYC*(.55+.5*N.y)+SUNC*dif*mix(.25,1.,sh)*caustic(vW.xz-uSun.xz/uSun.y*vW.y);
  L+=(uMode>2.5?vec3(.80,.95,1.)*1.3:vec3(.42,.30,.18)*.9)*max(-N.y+.25,0.); // bounce off the sand, or off the mirror
  L*=1.-uDark;
  if(m>2.5&&m<3.5)L+=vec3(.30,.34,.40)*(1.-N.y*.5);
  vec3 thru=SUNC*pow(max(dot(-V,-reflect(-Ls,vec3(0,1,0))),0.),2.)*.0+SUNC*max(-nl,0.)*.35*finK*(1.-uDark);
  vec3 lit=alb*(L+thru);
  // iridescence under the pigment: thin plates, so the colour depends on the angle
  float nv=max(dot(Nd,V),0.);
  float plate=h21(floor(vPelt*70.));
  if(nz>0.){vec2 g=rot(.5+n0.b*2.)*vPelt*vec2(38.,90.);float b=9.;vec2 id;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 i=floor(g)+vec2(x,y),h=h22(i+3.);float d=length(g-i-.5-.8*(h-.5));if(d<b){b=d;id=h;}}plate=mix(plate,id.x*smoothstep(.75,.35,b),nz);}
  float film=2.3*nv+1.7*n0.b+.55*plate;
  vec3 iri=(.5+.5*cos(6.2832*(film+vec3(.0,.33,.62))));iri*=mix(vec3(.25,1.,.95),vec3(1.),.35);
  float ib=(fin?exp(-pow((r-1.0)*7.,2.)):.35)+.25*(1.-smoothstep(.1,.5,dot(T,LUM)));
  float spk=pow(plate,6.)*smoothstep(1.2,3.,1./(70.*fp));
  lit+=iri*uIri*(ib*(.20+.9*spk)+bare*(.05+.5*plate*plate))*(L*.30+.05)*(1.-cs);
  vec3 H=normalize(Ls+V);float nh=max(dot(Nd,H),0.);
  lit+=SUNC*uWet*(1.-uDark)*sh*(pow(nh,90.)*.55+pow(nh,18.)*.07)*(1.-cs);
  lit+=SKYC*uWet*(1.-uDark)*pow(1.-nv,4.)*.35*(1.-cs);
  // countershading: spend pigment to cancel the shading, so the form disappears too
  vec3 hid=alb*Lf;
  hid*=mix(1.,.90+.10*smoothstep(.2,1.,dot(N,normalize(vec3(.2,1.,.1)))),.8);
  vec3 col=mix(lit,hid,cs);
  col+=alb*uGlow*(1.+2.*S.a)*(.35+.85*nv)+iri*uGlow*uIri*pow(1.-nv,3.)*.10;
  // fins are thin
  float clear=finK*.30*(1.-cs)*smoothstep(1.2,1.6,r)*step(m,3.5);
  if(uMode<2.5)col=mix(col,gc*Lf,clear*(1.-uGlow));
  // the lid of the eye, and what is in it
  if(vPart>2.5&&vPart<3.5&&vAux.z>.0){
    vec3 d=normalize(vAux);vec2 e=d.xy;
    float w=max(0.,1.-e.x*e.x/.60),yt=-.10+.60*uLid*pow(w,.75)-.14*uLid*e.x*w,yb=-.10-.36*uLid*pow(w,.8);
    float ap=max(e.y-yt,yb-e.y),aa=max(fwidth(ap),.004);
    float rim=smoothstep(.16,.0,ap)*smoothstep(.0,.05,uLid);
    col*=mix(1.,.55,rim*(1.-cs*.75));
    if(ap<aa&&uLid>.01){
      vec2 g=e*1.04-uGaze*vec2(.26,.17);float rr=length(g*vec2(1.,1.12));
      float an=atan(g.y,g.x);
      vec3 iris=mix(vec3(1.0,.73,.32),vec3(.66,.24,.05),smoothstep(.16,.60,rr));
      iris*=.72+.45*vn(vec2(an*9.,rr*5.))+.25*vn(vec2(an*31.,rr*9.));
      iris=mix(iris,vec3(.55,.68,.62),.45*smoothstep(.30,.52,rr)*vn(vec2(an*5.,3.)));
      vec3 eye=mix(iris,vec3(.10,.035,.02),smoothstep(.50,.72,rr));
      eye*=.55+.45*smoothstep(.0,.05,abs(pupilD(g)-.045));
      float pd=pupilD(g),pa=max(fwidth(pd),.004);
      eye=mix(eye,vec3(.004,.004,.006),smoothstep(pa,-pa,pd));
      eye*=.30+.85*smoothstep(.0,-.16,ap);                         // shade of the lid
      vec3 Ne=normalize(mix(N,V,.0));vec3 le=SKYC*.8+SUNC*max(dot(Ne,Ls)*.6+.4,0.)*.9;le*=1.-uDark*.93;
      vec3 ec=eye*le;
      vec3 R=reflect(-V,Ne);float sun=smoothstep(.965,.985,dot(R,normalize(Ls+vec3(0,.0,.75))));
      ec+=vec3(1.,.97,.9)*(sun*2.6+.10*smoothstep(.2,.9,R.y))*(1.-uDark*.9);
      ec+=SKYC*pow(1.-max(dot(Ne,V),0.),3.)*.5*(1.-uDark);
      col=mix(col,ec,smoothstep(aa,-aa,ap));
    }
  }
  if(uMode>2.5){col*=.92;col=mix(col,vec3(.10,.30,.34)*(1.-uDark),.10);o=vec4(col,1);return;}
  o=vec4(water(col,q),1);
}`;

// ── the floor ───────────────────────────────────────────────────────────────────────────────────────────
const VS_FLOOR = `layout(location=0) in vec4 aP;uniform mat4 uVP;out vec2 q;void main(){q=(aP.xy-.5)*vec2(150.,110.)-vec2(0.,14.);gl_Position=uVP*vec4(q.x,0,q.y,1);}`;
const FS_FLOOR = G_COMMON + G_GROUND + `
in vec2 q;out vec4 o;uniform float uTime,uShK,uGlow;uniform sampler2D uSkin;uniform vec3 uPos;uniform vec2 uRot;
void main(){
  float dist=distance(uCam,vec3(q.x,0,q.y)),fp=uPix*dist,m;vec2 su;
  vec3 c=ground(q,fp,0.,m,su);
  if(m<.5){ // grains, close up
    for(int k=0;k<2;k++){
      float fr=k==0?21.:47.,kk=smoothstep(7.,17.,1./(fr*fp));if(kk<=0.)continue;
      vec2 g=rot(.6+float(k))*q*fr;g+=.35*vec2(vn(g*.7),vn(g*.7+9.));float b=9.,b2=9.;vec3 id;vec2 bv;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 i=floor(g)+vec2(x,y);vec3 h=h23(i+.7);vec2 v=rot(h.z*6.)*(g-(i+.5+.95*(h.xy-.5)));v.y*=1.+.5*h.z;float d=length(v)-.34*h.z*h.z;if(d<b){b2=b;b=d;id=h23(i+40.);bv=g-(i+.5+.95*(h.xy-.5));}else b2=min(b2,d);}
      float ed=smoothstep(.0,.16,b2-b),dome=1.-b*1.2;
      vec3 t=mix(vec3(1),mix(vec3(1.25,.95,.70),vec3(.80,.95,1.15),id.y),.55);
      vec3 g0=c*t*(.55+.95*id.x*id.x+.25);g0=mix(g0,vec3(.92,.86,.76),step(.90,id.y)*.7);g0=mix(g0,vec3(.10,.08,.08),step(id.y,.05)*.8);
      g0*=(.45+.62*ed)*(.8+.7*dot(bv,vec2(.6,-.6)))*(.75+.4*dome);
      g0+=.55*smoothstep(.09,.0,length(bv-vec2(.15,-.15)))*step(.6,id.z)*ed;
      c=mix(c,g0,kk*(k==0?1.:.45));
    }
  }else if(m<1.5){ // print: a rosette of ink dots
    float k=smoothstep(2.5,6.,1./(15.*fp));if(k>0.){vec3 cm=1.-pow(sat(c),vec3(.6));vec3 r=vec3(1);for(int i=0;i<4;i++){float a=i==0?.26:i==1?1.31:i==2?.0:.785;vec2 g=rot(a)*q*15.;g=fract(g)-.5;float kk=min(cm.r,min(cm.g,cm.b));float v=i==3?kk:(i==0?cm.r:i==1?cm.g:cm.b)-kk*.8;float d=smoothstep(.06,-.06,length(g)-.62*sqrt(sat(v)));vec3 ink=i==0?vec3(.05,.62,.82):i==1?vec3(.85,.10,.42):i==2?vec3(.98,.86,.08):vec3(.08);r*=mix(vec3(1),ink,d);}
      vec3 paper=vec3(.93,.90,.83)*(.93+.12*vn(q*70.));c=mix(c,r*paper,k*.92);}
  }else if(m<2.5){ // rug: every texel is a knot
    vec2 g=su*vec2(768.,480.);float k=smoothstep(2.,6.,1./(fp*28.6));
    if(k>0.){vec2 f=fract(g)-.5,i=floor(g);vec3 h=h23(i);float d=length(f*vec2(1.,1.15)+.12*(h.xy-.5));float t=1.-smoothstep(.30,.62,d);float fib=vn(g*9.+h.xy*30.);c*=mix(1.,(.35+.85*t)*(.75+.5*fib)*(1.+.5*dot(f,vec2(.5,-.6))),k);}
  }else if(m<3.5){ // screen: red, green and blue
    float k=smoothstep(2.5,7.,1./(17.*fp));if(k>0.){vec2 g=q*17.,f=fract(g);vec3 s=vec3(smoothstep(.02,.07,f.x)*smoothstep(.32,.27,f.x),smoothstep(.35,.40,f.x)*smoothstep(.65,.60,f.x),smoothstep(.68,.73,f.x)*smoothstep(.98,.93,f.x));s*=smoothstep(.03,.1,f.y)*smoothstep(.97,.9,f.y);c=mix(c,c*s*3.6,k);}
  }
  float sh=shadow(vec3(q.x,.0,q.y),.003+.018*uShR);
  vec3 L=floorLight(q,m);
  if(m<2.5){vec3 F=SKYC*(1.-uDark);L=mix(F*.72+(L-F)*.12,L,mix(1.,sh,uShK));}
  else if(m>3.5)L*=mix(1.,.93,0.);
  if(uGlow>0.){vec2 lb=q-uPos.xz;lb=vec2(uRot.x*lb.x-uRot.y*lb.y,uRot.y*lb.x+uRot.x*lb.y);
    vec2 pl=clamp(lb,vec2(-6.,-3.),vec2(11.,3.));float d=length((lb-vec2(1.5,0.))*vec2(.55,1.));
    L+=textureLod(uSkin,peltUV(pl*vec2(.45,.2)+vec2(1.,0.)),7.5).rgb*uGlow*(2.2*exp(-d*.50)+.25*exp(-d*.16))*(1.-.75*exp(-pow(length(lb*vec2(.2,.36)),4.))*1.);}
  o=vec4(water(c*L,q),1);
}`;
// What a mirror on the sea floor sees when nobody is over it: the underside of the surface.
const FS_SKY = G_COMMON + `
in vec2 uv;out vec4 o;uniform mat4 uIVP;uniform vec3 uCam;uniform float uTime,uDark;uniform sampler2D uCausT;uniform vec3 uSun;
void main(){
  vec4 a=uIVP*vec4(uv*2.-1.,1.,1.);vec3 d=normalize(a.xyz/a.w-uCam);d.y=-d.y; // the ray after the bounce
  vec2 h=d.xz/max(d.y,.15);
  vec2 q=(uCam.xz+d.xz/max(d.y,.1)*(uCam.y+16.));
  float w=texture(uCausT,q/38.).r+texture(uCausT,q.yx/27.+.3).r*.6;
  float r=length(h+.09*vec2(w,-w));
  vec3 c=mix(vec3(.62,.90,.92)*1.25,vec3(.03,.20,.27),smoothstep(.82,1.12,r+.12*(w-.8)));
  c*=.72+.36*w;
  c+=vec3(1.,.95,.8)*3.*exp(-dot(h-uSun.xz/uSun.y+.1*(w-.8),h-uSun.xz/uSun.y+.1*(w-.8))*26.);
  o=vec4(c*(1.-uDark),1);
}`;
const FS_COPY = `in vec2 uv;out vec4 o;uniform sampler2D uS;uniform float uFlip;void main(){o=vec4(texture(uS,mix(uv,1.-uv,uFlip)).rgb,1);}`;

// The screensaver. Drawn twice a frame: now, and a little while ago in the wrong colours.
const FS_SAVER = G_COMMON + `
in vec2 uv;out vec4 o;uniform float uTime;
void main(){
  vec2 p=(uv-.5)*vec2(1.6,1.);float t=uTime;
  float w=p.x*13.+1.5*sin(p.y*4.6+t*.55)+.95*sin(p.y*9.+p.x*3.-t*.8)+.7*sin(length(p-vec2(.4*sin(t*.31),.25*cos(t*.43)))*12.-t*1.1)-t*.6;
  float k=mod(floor(w),6.),f=fract(w);
  vec3 P[6];P[0]=vec3(.90,.10,.07);P[1]=vec3(.98,.80,.50);P[2]=vec3(.01,.33,.42);P[3]=vec3(.98,.52,.03);P[4]=vec3(.06,.05,.24);P[5]=vec3(.93,.34,.42);
  vec3 a=P[int(k)],b=P[int(mod(k+1.,6.))];float aa=fwidth(w);aa=min(aa,1.);
  o=vec4(mix(a,b,smoothstep(1.-aa,1.,f)),1);
}`;

// ── drifting specks, and the ink ────────────────────────────────────────────────────────────────────────
const VS_SNOW = G_COMMON + `uniform mat4 uVP;uniform float uTime,uPx,uN;out float vA;
void main(){float i=float(gl_VertexID);vec3 h=h23(vec2(i,3.7)),g=h23(vec2(i,9.1));vec3 p=vec3(h.x*44.-22.,h.y*17.,h.z*34.-19.);
  p+=vec3(sin(uTime*.12+g.x*6.),-uTime*.10*(.4+g.y),cos(uTime*.1+g.z*6.))*vec3(1.4,1.,1.4);p.y=mod(p.y,17.)+.3;
  gl_Position=uVP*vec4(p,1);float s=(.018+.035*g.x*g.x),bl=abs(p.y-1.)*.006;gl_PointSize=min(max(1.,(s+bl)*uPx/gl_Position.w),90.);vA=.55*smoothstep(0.,1.5,p.y)*smoothstep(17.,13.,p.y)*s*s/((s+bl)*(s+bl));}`;
const FS_SNOW = `in float vA;out vec4 o;uniform float uDark;void main(){vec2 p=gl_PointCoord*2.-1.;float d=dot(p,p);if(d>1.)discard;o=vec4(vec3(.85,.95,.9)*vA*smoothstep(1.,.6,d)*(1.-uDark*.9),0);}`;

const INK = {
  adv: `in vec2 uv;out vec4 o;uniform sampler2D uVel,uS;uniform float uDt,uKeep;uniform vec2 uAsp;void main(){vec2 v=texture(uVel,uv).xy;vec2 p=uv-v*uDt*uAsp;o=texture(uS,p)*uKeep;}`,
  splat: `in vec2 uv;out vec4 o;uniform sampler2D uS;uniform vec2 uAt,uAsp;uniform vec4 uAdd;uniform float uR;void main(){vec2 d=(uv-uAt)/uAsp;o=texture(uS,uv)+uAdd*exp(-dot(d,d)/(uR*uR));}`,
  curl: `in vec2 uv;out vec4 o;uniform sampler2D uVel;uniform vec2 uTx;uniform float uEps,uDt,uT;
  float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float cu(vec2 u){return texture(uVel,u+vec2(uTx.x,0)).y-texture(uVel,u-vec2(uTx.x,0)).y-texture(uVel,u+vec2(0,uTx.y)).x+texture(uVel,u-vec2(0,uTx.y)).x;}
  void main(){float c=cu(uv);vec2 g=vec2(abs(cu(uv+vec2(uTx.x,0)))-abs(cu(uv-vec2(uTx.x,0))),abs(cu(uv+vec2(0,uTx.y)))-abs(cu(uv-vec2(0,uTx.y))));g/=length(g)+1e-4;vec2 v=texture(uVel,uv).xy;v+=uEps*c*vec2(g.y,-g.x)*uDt;v*=1.-smoothstep(.48,.5,max(abs(uv.x-.5),abs(uv.y-.5)))*.6;o=vec4(v,0,1);}`,
  div: `in vec2 uv;out vec4 o;uniform sampler2D uVel;uniform vec2 uTx;void main(){float d=texture(uVel,uv+vec2(uTx.x,0)).x-texture(uVel,uv-vec2(uTx.x,0)).x+texture(uVel,uv+vec2(0,uTx.y)).y-texture(uVel,uv-vec2(0,uTx.y)).y;o=vec4(d*.5,0,0,1);}`,
  jac: `in vec2 uv;out vec4 o;uniform sampler2D uP,uD;uniform vec2 uTx;void main(){o=vec4((texture(uP,uv+vec2(uTx.x,0)).x+texture(uP,uv-vec2(uTx.x,0)).x+texture(uP,uv+vec2(0,uTx.y)).x+texture(uP,uv-vec2(0,uTx.y)).x-texture(uD,uv).x)*.25,0,0,1);}`,
  grad: `in vec2 uv;out vec4 o;uniform sampler2D uP,uVel;uniform vec2 uTx;void main(){vec2 v=texture(uVel,uv).xy;v-=.5*vec2(texture(uP,uv+vec2(uTx.x,0)).x-texture(uP,uv-vec2(uTx.x,0)).x,texture(uP,uv+vec2(0,uTx.y)).x-texture(uP,uv-vec2(0,uTx.y)).x);o=vec4(v,0,1);}`,
};

// ── the picture ─────────────────────────────────────────────────────────────────────────────────────────
const FS_DOWN = `in vec2 uv;out vec4 o;uniform sampler2D uS;uniform float uTh;void main(){vec2 t=1./vec2(textureSize(uS,0));vec3 c=vec3(0);for(int y=0;y<2;y++)for(int x=0;x<2;x++)c+=min(texture(uS,uv+(vec2(x,y)*2.-1.)*t).rgb,vec3(6.));c*=.25;float l=max(c.r,max(c.g,c.b));c*=uTh>0.?smoothstep(uTh,uTh*2.2,l):1.;o=vec4(c,1);}`;
const FS_UP = `in vec2 uv;out vec4 o;uniform sampler2D uS,uAdd;uniform float uW;void main(){vec2 t=1.2/vec2(textureSize(uS,0));vec3 c=texture(uS,uv).rgb*4.;c+=(texture(uS,uv+vec2(t.x,0)).rgb+texture(uS,uv-vec2(t.x,0)).rgb+texture(uS,uv+vec2(0,t.y)).rgb+texture(uS,uv-vec2(0,t.y)).rgb)*2.;c+=texture(uS,uv+t).rgb+texture(uS,uv-t).rgb+texture(uS,uv+vec2(t.x,-t.y)).rgb+texture(uS,uv+vec2(-t.x,t.y)).rgb;o=vec4(c/16.*uW+texture(uAdd,uv).rgb,1);}`;
const FS_FINAL = G_COMMON + `
in vec2 uv;out vec4 o;uniform sampler2D uS,uBl,uInkT;uniform float uInk,uVis,uAspect,uTime,uExp,uFade;uniform vec2 uEyeAt;
float W(vec2 e,float s){float w=1.05,x=e.x/w;float yc=.24*cos(x*6.2832)*(1.-.5*smoothstep(.6,2.,s));float th=.34*pow(max(0.,1.-x*x),.5);float d=abs(e.y-yc)-th;return abs(x)<1.?d:length(vec2(abs(e.x)-w,e.y-yc))+.0;}
vec3 tone(vec3 c){c*=uExp;vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081;return pow(sat(a/b),vec3(1./2.2));}
void main(){
  vec2 u=uv;
  float k=uInk>.001?texture(uInkT,uv).r*uInk:0.;
  
  vec3 c=texture(uS,u).rgb+texture(uBl,u).rgb*.075;
  if(k>.002){ // sepia is this animal's ink. That is where the word comes from
    vec2 t=1./vec2(textureSize(uInkT,0)),g=vec2(0);for(int i=1;i<4;i++){float r=float(i*i)*1.6;g+=vec2(texture(uInkT,uv+vec2(t.x*r,0)).r-texture(uInkT,uv-vec2(t.x*r,0)).r,texture(uInkT,uv+vec2(0,t.y*r)).r-texture(uInkT,uv-vec2(0,t.y*r)).r)/float(i);}
    g*=min(uInk,1.4)*.55;g/=1.+length(g);float li=sat(.42-.55*(g.x*.5+g.y));
    vec3 s=mix(vec3(.010,.005,.004),vec3(.30,.135,.05),li*li*(.12+.88*exp(-k*.42)));
    float a=1.-exp(-k*1.9);c*=mix(vec3(1),vec3(.80,.55,.34),1.-exp(-k*1.2));c=mix(c,s,a);
  }
  if(uVis>0.){ // through its eye: a W-shaped window, and no colour
    vec2 e=(uv-mix(uEyeAt,vec2(.5),smoothstep(.1,.9,uVis)))*vec2(uAspect,1.)*2.;float s=mix(.03,5.2,uVis*uVis*uVis);
    e/=max(s,.001)*max(1.,uAspect*.62);float d=W(e,s)*s,aa=.004+.05*uVis;
    float in1=smoothstep(aa,-aa,d);
    float y=dot(c,LUM);vec3 g=vec3(y)*vec3(.98,1.,1.03);
    c=mix(c*mix(1.,.02,smoothstep(0.,.25,uVis)),g,in1);
  }
  vec2 v=uv-.5;c*=1.-dot(v,v)*.62;
  c=tone(c);c+=(h21(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.018;
  o=vec4(c*uFade,1);
}`;
