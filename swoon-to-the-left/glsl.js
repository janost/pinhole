'use strict';
/* All shader source. Units: the inside of the glass has radius 1, soda fills y = 0..H. */
const GEO = { R: 1.0, RO: 1.075, H: 3.0, BASE: -0.36, RIM: 3.62, MAXR: 10,
  VX: 48, VY: 96, GX: 20, GY: 31, RB: 96, VARIANTS: 3, QMAX: 8 };

const GLSL = {};

GLSL.head = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler3D; precision highp usampler3D;
#define R 1.0
#define RO 1.075
#define H 3.0
#define BASE -0.36
#define RIM 3.62
#define NR ${GEO.MAXR}
#define PI 3.14159265
`;

GLSL.quad = `#version 300 es
out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

GLSL.noise = `
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx)*2.-1.; }
float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float gn(vec3 p){ p+=57.; vec3 i=floor(p), f=p-i, u=f*f*f*(f*(f*6.-15.)+10.);
  #define G(o) dot(h33(i+o),f-o)
  return mix(mix(mix(G(vec3(0,0,0)),G(vec3(1,0,0)),u.x),mix(G(vec3(0,1,0)),G(vec3(1,1,0)),u.x),u.y),
             mix(mix(G(vec3(0,0,1)),G(vec3(1,0,1)),u.x),mix(G(vec3(0,1,1)),G(vec3(1,1,1)),u.x),u.y),u.z); }
`;

/* Raisin shape. wr() is how far the skin has fallen in at a given direction: noise folded about zero
   gives rounded hills with sharp valleys, stretched so the folds run along the length. */
GLSL.raisinFn = `
const vec3 AX = vec3(1.0,.72,.66);
float fold(float n,float k){ return exp(-sqrt(n*n+.0016)*k); }
float wr(vec3 n,float s){
  vec3 q=n*vec3(.80,1.45,1.45)+s*19.7;
  vec3 w=vec3(gn(q*1.05),gn(q*1.05+17.),gn(q*1.05+41.));
  q+=.42*w;
  float a=gn(q*1.25),b=gn(q*2.35+w*.6),c=gn(q*4.6+w*.8);
  float hill=smoothstep(.02,.30,abs(a));   // small folds live on the big ones and thin out in the valleys
  return .245*fold(a,5.6)+.165*fold(b,6.2)*(.4+.6*hill)+.062*fold(c,5.6)*(.3+.7*hill)+.15*gn(q*.62+3.)
       +.09*smoothstep(.93,1.,n.x)-.03;
}
float rshape(vec3 p,float s){ vec3 q=p/AX; float l=length(q); return (l-(1.-wr(q/max(l,1e-4),s)*smoothstep(.15,.7,l)))*.66; }
`;

GLSL.bake = GLSL.head + GLSL.noise + GLSL.raisinFn + `
in vec2 vUv; uniform float uLayer; layout(location=0) out vec4 o0;
layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3;
vec4 one(float layer){
  const float N=${GEO.RB}.; float s=floor(layer/N), z=layer-s*N;
  vec3 p=(vec3(vUv,(z+.5)/N)-.5)*2.4; const float e=.016;
  float d=rshape(p,s);
  vec3 g=vec3(rshape(p+vec3(e,0,0),s)-rshape(p-vec3(e,0,0),s),rshape(p+vec3(0,e,0),s)-rshape(p-vec3(0,e,0),s),rshape(p+vec3(0,0,e),s)-rshape(p-vec3(0,0,e),s))/(2.*e);
  float l=max(length(g),.35);
  return vec4(g/l,clamp(d/l,-1.,1.));
}
void main(){ o0=one(uLayer); o1=one(uLayer+1.); o2=one(uLayer+2.); o3=one(uLayer+3.); }`;

/* Surface radius by direction, read back so the bubbles can sit exactly on the skin. */
GLSL.radii = GLSL.head + GLSL.noise + GLSL.raisinFn + `
in vec2 vUv; out vec4 o;
void main(){ float v=vUv.y*3., s=floor(v); float th=fract(v)*PI, ph=vUv.x*2.*PI;
  vec3 d=vec3(cos(th),sin(th)*cos(ph),sin(th)*sin(ph)); vec3 q=d/AX; float l=length(q);
  o=vec4((1.-wr(q/l,s))/l,0,0,1); }`;

/* Sugar concentration: advected by the dancers, by stirring and by the slow drift to the left. */
GLSL.sugar = GLSL.head + GLSL.noise + `
in vec2 vUv; uniform sampler3D uC; uniform float uLayer,uDt,uTime,uStir,uSugar;
uniform int uNR; uniform vec4 uRp[NR],uRv[NR],uRo[NR];
${Array.from({length:8},(_,i)=>`layout(location=${i}) out vec4 o${i};`).join('')}
const vec3 N=vec3(${GEO.VX}.,${GEO.VY}.,${GEO.VX}.);
vec3 vel(vec3 p){
  float r2=dot(p.xz,p.xz); vec3 v=uStir*vec3(p.z,0.,-p.x)*max(0.,1.-r2*r2);
  v.y+=uStir*uStir*.05*(r2-.45);
  float a=uTime*.11;
  v+=.035*vec3(sin(p.y*2.1+a)*cos(p.z*2.7-a),.55*sin(p.x*3.1+a*1.3)*sin(p.z*2.9+p.y*1.7),cos(p.x*2.3+p.y*1.9-a));
  for(int i=0;i<uNR;i++){ vec3 d=p-uRp[i].xyz; float s=uRp[i].w*1.25; float k=exp(-dot(d,d)/(s*s));
    v+=k*(uRv[i].xyz+cross(uRo[i].xyz,d)*.8); }
  return v;
}
vec4 one(float layer){
  vec3 p=vec3((vUv.x-.5)*2.,(layer+.5)/N.y*H,(vUv.y-.5)*2.);
  vec3 b=p-vel(p)*uDt; float rb=length(b.xz); if(rb>.98) b.xz*=.98/rb; b.y=clamp(b.y,.02,H-.02);
  float c=texture(uC,vec3(b.x*.5+.5,b.z*.5+.5,b.y/H)).r;
  float rest=uSugar*mix(1.22,.72,p.y/H);
  c+=(rest-c)*uDt*.045;
  for(int i=0;i<uNR;i++){ vec3 d=p-uRp[i].xyz; float s=uRp[i].w*1.15; c+=uDt*uRv[i].w*exp(-dot(d,d)/(s*s)); }
  return vec4(clamp(c,0.,3.),0.,0.,1.);
}
void main(){ ${Array.from({length:8},(_,i)=>`o${i}=one(uLayer+${i}.);`).join('')} }`;

/* The lamp points straight down. For every point: how much sugar the light has crossed (x),
   how bright it still is after ripples, dancers and the straw (y), and the local sugar (z). */
GLSL.light = GLSL.head + `
in vec2 vUv; uniform sampler3D uC; uniform sampler2D uSurf; uniform float uLayer; uniform vec3 uSa,uSb;
uniform int uNR; uniform vec4 uRp[NR];
${Array.from({length:8},(_,i)=>`layout(location=${i}) out vec4 o${i};`).join('')}
const float NY=${GEO.VY}.;
vec4 one(float layer){
  float y=(layer+.5)/NY*H; vec2 xz=(vUv-.5)*2.;
  float q=0., dy=2.*H/NY; float n=0.;
  for(float l=layer+1.;l<NY;l+=2.){ q+=texture(uC,vec3(vUv,(l+.5)/NY)).r*dy; }
  float c=texture(uC,vec3(vUv,(layer+.5)/NY)).r;
  float lap=texture(uSurf,vUv).a, dep=H-y;
  float vis=1./(1.+clamp(lap*(.25+dep)*.085,-.64,8.));
  vis=mix(vis,1.,.18);
  vis*=1.-smoothstep(.58,1.0,length(xz)+.03*dep);
  for(int i=0;i<uNR;i++){ float dh=uRp[i].y-y; if(dh<0.) continue;
    float d=length(xz-uRp[i].xz)/uRp[i].w; float so=.10+dh*.16; vis*=1.-(.86/(1.+dh*.35))*smoothstep(.86+so,.80-so,d); }
  vec2 a=mix(uSa,uSb,clamp((y-uSa.y)/(uSb.y-uSa.y),0.,1.)).xz, b=mix(uSa,uSb,(H+.6-uSa.y)/(uSb.y-uSa.y)).xz;
  vec2 ab=b-a; float t=clamp(dot(xz-a,ab)/max(dot(ab,ab),1e-4),0.,1.); vis*=mix(.4,1.,smoothstep(.06,.15,length(xz-a-ab*t)));
  return vec4(q,max(vis,0.),c,1.);
}
void main(){ ${Array.from({length:8},(_,i)=>`o${i}=one(uLayer+${i}.);`).join('')} }`;

GLSL.scene = GLSL.head + GLSL.noise + `
in vec2 vUv; out vec4 oCol;
uniform sampler3D uLight,uRais; uniform usampler3D uGrid; uniform sampler2D uBub,uLut,uSurf;
uniform vec3 uCam; uniform mat3 uCamM; uniform vec2 uRes,uJit,uShift; uniform float uFocal,uTime,uFrame,uTwist,uLamp,uBeat,uFill;
uniform vec2 uPol; uniform bool uInside; uniform vec3 uSa,uSb;
uniform int uNR; uniform vec4 uRp[NR],uRq[NR],uRw[NR];

const vec3 GMIN=vec3(-1.,0.,-1.); const float CS=.1; const ivec3 GN=ivec3(${GEO.GX},${GEO.GY},${GEO.GX});
float PX; float J;

float sq(float x){return x*x;}
float fres(float c,float n){ // unpolarised Fresnel, n = n2/n1, c = cos of incidence
  float g=n*n-1.+c*c; if(g<=0.) return 1.; g=sqrt(g);
  float a=(g-c)/(g+c), b=(c*(g+c)-1.)/(c*(g-c)+1.); return .5*a*a*(1.+b*b); }

/* ---- the room ---- */
vec3 room(vec3 d){
  float az=atan(d.x,-d.z), el=asin(clamp(d.y,-1.,1.));
  vec3 c=vec3(.0030,.0012,.0013)*(1.+2.2*exp(-sq((el-.10)*3.)));
  c+=vec3(.020,.0040,.0022)*exp(-sq((az-.95)*1.1))*exp(-sq((el-.2)*2.6));
  c+=vec3(.0014,.0052,.0048)*exp(-sq((az+1.2)*1.0))*exp(-sq((el-.0)*2.2));
  // out of focus: a theatre marquee across the street, its bulbs chasing to the left
  for(int k=0;k<4;k++){
    float fk=float(k), n=k<2?84.:k==2?84.:22., rad=k<3?.021:.075;
    float arch=.075*pow(abs(cos(az*1.5+.35)),.6);
    float e0=k==0?.150+arch:k==1?.100+arch:k==2?.045:.02+.05*sin(az*3.+1.);
    float u=az/(2.*PI)*n+(k==1?.5:0.), id=floor(u);
    for(int o=-1;o<=1;o++){ float i=id+float(o), im=mod(i,n); float h=h12(vec2(im,fk*7.+1.));
      if(k==3&&h<.5) continue; if(k<3&&h<.05) continue;
      vec2 q=vec2((u-i-.5)*2.*PI/n*cos(el),el-e0-(k==3?.30*(fract(h*17.)-.4):0.));
      float r=length(q)/(rad*(.9+.2*h)); float disc=smoothstep(1.,.80,r)*(.55+.45*smoothstep(.2,1.,r));
      float chase=k==3?.6:.16+.84*pow(.5+.5*cos(2.*PI*(im/6.+uTime*.55+fk*.5)),4.);
      vec3 tint=k==3?(h<.72?vec3(.60,.035,.02):h<.88?vec3(.02,.16,.15):vec3(.45,.20,.06)):mix(vec3(1.,.34,.07),vec3(1.,.48,.16),h);
      c+=tint*disc*chase*(k==3?.022:.20); } }
  return c*uFill; }
vec3 roomR(vec3 d){ // as reflected: two tall lamps out of shot draw the edges of the glass
  float az=atan(d.x,-d.z), el=asin(clamp(d.y,-1.,1.)); vec3 c=vec3(0);
  float s1=smoothstep(.17,.05,abs(az-2.25))*smoothstep(.85,.45,abs(el-.25));
  float s2=smoothstep(.07,.02,abs(az+1.95))*smoothstep(.95,.55,abs(el-.2));
  c+=vec3(1.,.80,.60)*1.3*s1+vec3(.50,.72,.85)*.9*s2;
  return room(d)+c*uFill;
}
vec3 lampSky(vec3 d){ // looking up out of the soda, or anything pointing at the lamp
  float a=acos(clamp(d.y,-1.,1.));
  float disc=smoothstep(.42,.36,a);
  vec3 c=vec3(1.,.93,.80)*(disc*(1.15+.5*smoothstep(.30,.0,a))+.35*exp(-a*3.2));
  c+=vec3(.9,.45,.15)*1.2*smoothstep(.03,.0,abs(a-.44));
  return c*uLamp+room(d)*1.2;
}

/* ---- light inside the soda ---- */
vec4 lightAt(vec3 p){ return textureLod(uLight,vec3(p.x*.5+.5,p.z*.5+.5,p.y/H),0.); }
/* Exact spectral integral of dipole scattering for light that has turned by q, seen along v.
   cos and sin transforms of the spectrum are in the LUT, so it costs two fetches. */
vec3 viewAB(vec3 v){ float X=v.x*v.x-v.z*v.z,Y=2.*v.x*v.z; return vec3(uPol.x*X+uPol.y*Y,-uPol.y*X+uPol.x*Y,v.x*v.x+v.z*v.z); }
vec3 spec(float q,vec3 ab){ float u=q*uTwist/${GEO.QMAX}.;
  vec3 C=textureLod(uLut,vec2(u,.25),0.).rgb,S=textureLod(uLut,vec2(u,.75),0.).rgb;
  vec3 s=max(1.-.5*ab.z-.5*(ab.x*C+ab.y*S),0.); return s*s*1.2; }
float dens(float c){ return .15+.33*c; }
vec3 cheapVol(vec3 p,vec3 d){ // a few steps along a secondary ray
  vec3 ab=viewAB(d),a=vec3(0); float t=.05;
  for(int i=0;i<4;i++){ vec3 q=p+d*t; q.y=clamp(q.y,.02,H-.02); vec4 l=lightAt(q); a+=spec(l.x,ab)*l.y*dens(l.z)*(.12+t*.9)*smoothstep(1.04,.94,length(q.xz)); t=t*1.9+.05; }
  a*=uLamp; return max(mix(vec3(dot(a,vec3(.3,.55,.15))),a,1.35),0.)*.55;
}
vec3 march(vec3 ro,vec3 rd,float t1,int n,bool near){ // near: thin the haze right in front of the lens
  vec3 ab=viewAB(rd),a=vec3(0); float dt=t1/float(n);
  for(int i=0;i<n;i++){ float t=(float(i)+J)*dt; vec4 l=lightAt(ro+rd*t); a+=spec(l.x,ab)*l.y*dens(l.z)*(near?.22+.98*smoothstep(.15,1.,t):1.); }
  a*=dt*uLamp; return max(mix(vec3(dot(a,vec3(.3,.55,.15))),a,1.85),0.)*.60;
}

/* ---- dancers ---- */
vec3 qrot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
vec3 qinv(vec4 q,vec3 v){ return qrot(vec4(-q.xyz,q.w),v); }
const vec3 GR=vec3(1.02,.86,.86);
vec4 rtex(vec3 p,float var){ vec3 u=p/2.4+.5; const float g=.5/${GEO.RB}.; u.z=(var+clamp(u.z,g,1.-g))/3.; return textureLod(uRais,u,0.); }
vec4 rmap(vec3 p,vec4 w){ // xyz normal, w distance; w.x blends from grape to raisin
  vec4 a=rtex(p,w.y); if(w.x>.999) return a;
  float k0=length(p/GR),k1=length(p/(GR*GR)); vec4 b=vec4(p/(GR*GR)/max(k1,1e-4),k0*(k0-1.)/max(k1,1e-4));
  return mix(b,a,w.x); }
float raisins(vec3 ro,vec3 rd,float tm,out int ri,out vec3 rn,out vec3 rl,bool fine){
  float best=tm; ri=-1;
  for(int i=0;i<uNR;i++){
    float s=uRp[i].w; vec3 oc=ro-uRp[i].xyz; float b=dot(oc,rd),c=dot(oc,oc)-s*s*1.24; float h=b*b-c; if(h<0.) continue;
    h=sqrt(h); float t0=max(-b-h,0.),t1=min(-b+h,best); if(t0>=t1) continue;
    vec3 lo=qinv(uRq[i],oc)/s, ld=qinv(uRq[i],rd)/s; float t=t0;
    int n=fine?40:16;
    for(int k=0;k<n;k++){ float d=rmap(lo+ld*t,uRw[i]).w; t+=d*s*.80; if(d<.003+PX*t*.35/s){ t+=rmap(lo+ld*t,uRw[i]).w*s*.8; if(t<best){best=t;ri=i;rl=lo+ld*t;} break; } if(t>t1) break; }
  }
  if(ri>=0){ vec4 w=uRw[ri]; const vec2 e=vec2(.021,-.021); // average a few normals so voxels never show
    rn=normalize(qrot(uRq[ri],rmap(rl+e.xyy,w).xyz+rmap(rl+e.yyx,w).xyz+rmap(rl+e.yxy,w).xyz+rmap(rl+e.xxx,w).xyz)); }
  return best;
}
vec3 shadeRaisin(int i,vec3 p,vec3 n,vec3 rl,vec3 rd){
  vec4 w=uRw[i]; float s=uRp[i].w; vec3 v=-rd;
  vec3 up=qinv(uRq[i],vec3(0,1,0));
  float th=0.,ds=.10; for(int k=0;k<5;k++){ th+=max(0.,-rmap(rl+up*(.05+ds*float(k)*float(k+1)*.62),w).w)*ds*float(k+1)*1.5; }
  float back=0.; { vec3 lr=qinv(uRq[i],rd); for(int k=1;k<4;k++) back+=max(0.,-rmap(rl+lr*.16*float(k),w).w); }
  float ao=clamp(rmap(rl+qinv(uRq[i],n)*.09,w).w/.09,0.,1.); float mid=clamp(rmap(rl+qinv(uRq[i],n)*.17,w).w/.17,0.,1.); ao=mix(1.,.12+.88*ao*(.35+.65*mid),w.x);
  float wide=clamp(rmap(rl+qinv(uRq[i],n)*.28,w).w/.28,0.,1.); ao*=.55+.45*wide;
  vec4 l=lightAt(vec3(p.x,min(uRp[i].y+s*1.1,H-.03),p.z)); float vis=(.12+l.y)*uLamp;
  float old=smoothstep(.04,.75,w.x);                                          // 0 grape, 1 sultana
  vec3 sig=mix(vec3(1.5,.45,3.6),vec3(1.1,4.2,15.0),old)*(.85+.45*w.w);
  vec3 trans=exp(-sig*th*3.2);
  float dif=max(0.,.45+.55*n.y); dif=dif*dif;
  vec3 alb=mix(vec3(.17,.23,.045),mix(vec3(.44,.165,.028),vec3(.26,.070,.014),w.w),old);
  float speck=gn(rl*22.+w.w*9.),patchy=gn(rl*4.+7.); alb*=1.+.35*speck+.3*patchy;
  alb=mix(alb,vec3(.50,.36,.22),smoothstep(.12,.6,patchy+.35*speck)*.35*old); // sugar bloom
  float deep=mix(1.,ao,old); alb*=mix(vec3(1),vec3(1.,.72,.5),(1.-deep)*.8);
  if(old<.99){ float ph=atan(rl.z,rl.y); float vein=pow(abs(sin(ph*6.+1.6*gn(rl*2.2+3.))),18.)*smoothstep(1.05,.4,abs(rl.x)); alb*=1.+.9*vein*(1.-old); sig*=1.-.25*vein*(1.-old); }
  vec3 r=reflect(rd,n); float ndv=max(0.,dot(n,v)),f=.03+.97*pow(1.-ndv,5.);
  vec3 a0=cheapVol(p+n*.02,normalize(n+r*.35)); a0=mix(vec3(dot(a0,vec3(.33))),a0,.6);
  vec3 c=alb*mix(1.,ao*ao*.7+.3*ao,old)*(dif*vis*1.15+a0*1.5+.02*uFill)*mix(.45,1.,old);
  c+=trans*vis*mix(vec3(.17,.24,.045),vec3(.62,.215,.030),old)*(.12+.88*ao)*(.20+.50*max(0.,-n.y)+.45*(1.-ndv)*(1.-ndv));
  c+=mix(vec3(.55,.75,.22),vec3(1.,.36,.07),old)*exp(-sig*back*.62)*a0*mix(.45,.36,old)*(.3+.7*ao);                   // light from behind
  if(old<.99){ vec3 g=normalize(refract(rd,n,1./1.12)); c+=(1.-old)*exp(-sig*(.25+.5*ndv))*cheapVol(p+g*s*1.7*ndv,g)*vec3(.72,1.,.34)*1.0*(.35+.65*ndv);   // a grape is nearly clear
    c+=(1.-old)*vis*vec3(.50,.72,.14)*pow(max(0.,dot(n,normalize(vec3(rd.x*.5,-1.,rd.z*.5)))),6.)*.55; }
  c+=mix(vec3(.10,.16,.03),vec3(.55,.14,.02),old)*w.z*(.2+.8*exp(-back*2.5))*.28*ao;                        // glows a little while singing
  // skin reflects polarised light unevenly, so highlights pick up the stripe colour
  vec3 tint=mix(vec3(1),spec(l.x,viewAB(normalize(v+vec3(1e-3))))*1.6,.6);
  float gl=.75+.5*speck; c+=mix(1.,ao*ao,old)*gl*(vis*tint*(pow(max(0.,r.y),55.)*1.1+pow(max(0.,r.y),7.)*.10)+cheapVol(p+n*.02,r)*(f*2.2+.05));
  return c;
}

/* ---- the straw ---- */
bool strawHit(vec3 ro,vec3 rd,float tm,out float t,out vec3 n,out vec3 col){
  const float r=.088; vec3 ba=uSb-uSa,oc=ro-uSa; float baba=dot(ba,ba),bard=dot(ba,rd),baoc=dot(ba,oc);
  float a=baba-bard*bard,b=baba*dot(oc,rd)-baoc*bard,c=baba*dot(oc,oc)-baoc*baoc-r*r*baba,h=b*b-a*c;
  if(h<0.) return false; h=sqrt(h); bool in_=false; t=(-b-h)/a; float y=baoc+t*bard;
  if(t<0.||y<0.||y>baba){ t=(-b+h)/a; y=baoc+t*bard; in_=true; if(t<0.||y<0.||y>baba) return false; }
  if(t>tm) return false;
  n=(oc+t*rd-ba*y/baba)/r; if(in_) n=-n;
  vec3 ax=ba/sqrt(baba),u=normalize(cross(ax,vec3(0,0,1))),w=cross(ax,u); float ang=atan(dot(n,w),dot(n,u))/(2.*PI),al=y/sqrt(baba);
  float st=fract(al*2.6+ang+(in_?.5:0.)); float e=.02; float s=smoothstep(.0,e,st)*smoothstep(.46+e,.46,st);
  col=mix(vec3(.82,.76,.66),vec3(.62,.035,.03),s); float seam=smoothstep(.012,.0,abs(st-.73)); col*=1.-.18*seam;
  col*=.93+.07*h12(floor(vec2(al*420.,ang*90.))); if(in_) col*=.35; return true;
}

/* ---- bubbles: walk the grid front to back and composite what we meet ---- */
void bubbles(vec3 ro,vec3 rd,float tm,int maxStep,out vec3 bc,out float vf,out float ta){
  bc=vec3(0); vf=0.; ta=1.; float tPrev=0.;
  vec3 g=(ro-GMIN)/CS,inv=1./(abs(rd)+1e-6); ivec3 c=ivec3(floor(g)),st=ivec3(sign(rd)); vec3 tD=CS*inv;
  vec3 tM=(mix(1.-fract(g),fract(g),lessThan(rd,vec3(0))))*CS*inv; float t=0.; int hits=0;
  for(int i=0;i<maxStep;i++){
    float tn=min(tM.x,min(tM.y,tM.z));
    if(all(greaterThanEqual(c,ivec3(0)))&&all(lessThan(c,GN))){
      uvec2 oc=texelFetch(uGrid,c.xzy,0).xy;
      for(uint j=0u;j<oc.y;j++){ uint k=oc.x+j; vec4 b=texelFetch(uBub,ivec2(int(k&255u),int(k>>8)),0);
        vec3 q=b.xyz-ro; float tc=dot(q,rd); if(tc<t||tc>=tn||tc>tm+b.w||tc<.02) continue;
        float d2=dot(q,q)-tc*tc; float px=PX*tc; float rr=b.w+px*.5; if(d2>rr*rr) continue;
        float x=sqrt(max(d2,0.))/b.w; float cov=clamp((b.w-sqrt(d2))/px+.5,0.,1.)*smoothstep(.02,.12,tc-b.w);
        float xx=min(x,.999); vec3 hp=ro+rd*(tc-sqrt(1.-xx*xx)*b.w); if(tc-sqrt(1.-xx*xx)*b.w>tm) continue;
        vec3 n=(hp-b.xyz)/b.w; float F=xx>.746?1.:.025+.975*pow(xx/.746,9.);
        vec3 r=reflect(rd,n); vec3 rc=cheapVol(hp+n*.004,r)*1.5+vec3(.004,.003,.003)*uFill;
        vec4 l=lightAt(hp);
        // the lamp caught twice: on top of the bubble and on the inside of its floor
        rc+=l.y*uLamp*(vec3(1.,.97,.9)*pow(max(r.y,0.),40.)*1.6+vec3(1.,.95,.86)*.30*smoothstep(-.55,-.95,n.y)*smoothstep(.99,.8,xx));
        float a=F*cov; bc+=ta*a*rc+ta*(1.-a)*cov*l.y*uLamp*vec3(1.,.97,.92)*(.010+.9*pow(max(0.,dot(n,normalize(vec3(0,1,0)-rd))),260.));
        vf+=ta*(tc-tPrev); tPrev=tc; ta*=1.-a; hits++;
      }
    }
    if(tn>tm||ta<.06||hits>14) break; t=tn;
    if(tM.x<=tM.y&&tM.x<=tM.z){c.x+=st.x;tM.x+=tD.x;} else if(tM.y<=tM.z){c.y+=st.y;tM.y+=tD.y;} else {c.z+=st.z;tM.z+=tD.z;}
  }
  vf=(vf+ta*max(0.,tm-tPrev))/max(tm,1e-3);
}

/* ---- counter ---- */
vec3 counterLit(vec3 p){
  float r=length(p.xz); vec2 dr=p.xz/max(r,1e-3);
  float vein=pow(1.-abs(gn(vec3(p.xz*.8,3.)+.6*gn(vec3(p.xz*1.9,9.)))),14.);
  vec3 alb=vec3(.030,.034,.032)+vec3(.05,.05,.045)*vein*.6+.008*gn(vec3(p.xz*9.,1.));
  vec3 L=vec3(0);
  // the glass is a lantern whose colour depends on where you stand, so the spill comes out as spokes
  if(r>.9){ for(int i=0;i<6;i++){ vec3 s=vec3(dr.x*.35,(float(i)+J)*.5,dr.y*.35); vec3 d=p-s; float d2=dot(d,d); vec4 l=lightAt(s);
      L+=spec(l.x,viewAB(d/sqrt(d2)))*l.y*(s.y-BASE)/(d2*sqrt(d2)+.25); } L*=1.0*uLamp; }
  else { vec4 l=lightAt(vec3(p.xz*.95,.03)); L=vec3(1.,.95,.85)*l.y*4.*uLamp; }
  L+=vec3(.03,.018,.012)*uFill*exp(-r*.25); L*=exp(-max(0.,r-4.)*.25);
  return alb*L*(r>.9?smoothstep(.95,1.7,r)*.7+.3:1.);
}

vec3 beyond(vec3 p,vec3 d){ // the room or the counter, seen through the far wall
  if(d.y>=0.) return room(d); vec3 m=vec3(d.x,-d.y,d.z); float f=.035+.965*pow(1.+d.y,5.);
  return counterLit(p+d*min((BASE-p.y)/d.y,40.))+f*room(normalize(m+vec3(0,.02,0))); }

/* ---- inside the soda ---- */
void liquid(vec3 ro,vec3 rd,inout vec3 col,inout vec3 T,inout float depth){
  float acc=0.,d0=uInside?0.:depth;
  for(int s=0;s<3;s++){
    float a=dot(rd.xz,rd.xz)+1e-7,b=dot(ro.xz,rd.xz),c=dot(ro.xz,ro.xz)-R*R; float tw=(-b+sqrt(max(b*b-a*c,0.)))/a;
    float tb=rd.y<0.?-ro.y/rd.y:1e9, tt=rd.y>0.?(H-ro.y)/rd.y:1e9; float tm=max(min(tw,min(tb,tt)),1e-3);
    int kind=tm==tw?0:tm==tb?1:2;
    int ri; vec3 rn,rl; float te=raisins(ro,rd,tm,ri,rn,rl,s==0);
    float ts; vec3 sn,sc; bool sh=strawHit(ro,rd,te,ts,sn,sc); if(sh) te=ts;
    vec3 V=march(ro,rd,te,s==0?22:9,uInside&&s==0);
    vec3 bc; float vf,ta; if(s<2) bubbles(ro,rd,te,s==0?64:26,bc,vf,ta); else {bc=vec3(0);vf=1.;ta=1.;}
    col+=T*(V*vf+bc); T*=ta*exp(-te*vec3(.10,.085,.10)); acc+=te; if(s==0) depth=d0+te;
    vec3 p=ro+rd*te;
    if(sh){ vec4 l=lightAt(p+sn*.05); vec3 am=cheapVol(p+sn*.03,sn)*1.5+cheapVol(p+sn*.03,reflect(rd,sn))*.5;
      col+=T*sc*(l.y*uLamp*(max(0.,sn.y)*.5+.10)+am*.6+.01*uFill); return; }
    if(ri>=0){ col+=T*shadeRaisin(ri,p,rn,rl,rd); return; }
    if(kind==0){ vec3 n=-vec3(p.x,0.,p.z)/R; float F=fres(max(0.,-dot(rd,n)),1./1.34); 
      if(F<1.){ vec3 o=refract(rd,n,1.34); col+=T*(1.-F)*beyond(p,o)*(uInside?.45:.8); }
      T*=F*.96; ro=p+n*2e-3; rd=reflect(rd,n);
    } else if(kind==1){ vec4 l=lightAt(vec3(p.x,.03,p.z)); float e=smoothstep(1.,.93,length(p.xz));
      float sp=pow(max(0.,gn(vec3(p.xz*14.,2.))),3.);
      col+=T*(vec3(.050,.046,.040)*(1.+3.*sp)*l.y*uLamp*e+vec3(.35,.4,.38)*(1.-e)*cheapVol(p,vec3(0,1,0)));
      T*=(.20+.80*pow(1.-abs(rd.y),3.))*e; ro=p+vec3(0,2e-3,0); rd.y=-rd.y; 
    } else { vec4 w=textureLod(uSurf,p.xz*.5+.5,0.); float sc2=min(1.,3./(acc+1.)); vec3 n=normalize(vec3(w.y*sc2,-1.,w.z*sc2));
      float ci=max(0.,-dot(rd,n)); float F=fres(ci,1./1.34);
      if(F<1.){ vec3 o=refract(rd,n,1.34); col+=T*(1.-F)*lampSky(o)*.55; }
      T*=F; ro=p-vec3(0,2e-3,0); rd=reflect(rd,n); if(rd.y>-.01) {rd.y=-.01; rd=normalize(rd);} }
    if(max(T.x,max(T.y,T.z))<.03) return;
  }
  col+=T*.12*cheapVol(ro,rd);
}

/* ---- outside the glass ---- */
float cyl(vec3 ro,vec3 rd,float r,bool far){ float a=dot(rd.xz,rd.xz)+1e-9,b=dot(ro.xz,rd.xz),c=dot(ro.xz,ro.xz)-r*r,h=b*b-a*c; if(h<0.) return -1.; h=sqrt(h); return (far?-b+h:-b-h)/a; }
int hitGlass(vec3 ro,vec3 rd,out float t){
  t=-1.; if(ro.y>RIM&&rd.y<0.){ float k=(RIM-ro.y)/rd.y; vec3 p=ro+rd*k; float r=length(p.xz); if(r<RO){ t=k; return r<R?2:3; } }
  float k=cyl(ro,rd,RO,false); if(k>0.){ float y=ro.y+rd.y*k; if(y>BASE&&y<RIM){ t=k; return 1; } } return 0; }
bool strawShade(vec3 ro,vec3 rd,float tm,inout vec3 col,vec3 T){ float t; vec3 n,c; if(!strawHit(ro,rd,tm,t,n,c)) return false; vec3 p=ro+rd*t;
  float lit=smoothstep(1.4,.5,length(p.xz)); vec3 e=roomR(reflect(rd,n))*.10+room(n)*.35+vec3(.03,.022,.018)*uFill;
  float up=smoothstep(H+1.2,H,p.y); e+=lightAt(vec3(p.xz*.6,H-.1)).y*uLamp*(max(0.,n.y)*.55+.05+.12*up*max(0.,-n.y))*lit*vec3(1.,.95,.85);
  col+=T*c*e; return true; }

void main(){
  vec2 px=(gl_FragCoord.xy+uJit-.5*uRes)/uRes.y-uShift; PX=1./(uRes.y*uFocal)*.9;
  J=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uFrame*.61803399);
  vec3 ro=uCam,rd=normalize(uCamM*vec3(px,-uFocal)); vec3 col=vec3(0),T=vec3(1); float depth=1e3;
  if(uInside){ liquid(ro,rd,col,T,depth); oCol=vec4(max(col,0.),min(depth,60.)); return; }
  float t; int k=hitGlass(ro,rd,t); float tc=rd.y<0.?(BASE-ro.y)/rd.y:-1.;
  if(tc>0.&&(k==0||tc<t)){
    vec3 p=ro+rd*tc; depth=tc; col+=counterLit(p);
    float f=.035+.965*pow(1.-abs(rd.y),5.); 
    vec3 jn=vec3(h12(gl_FragCoord.xy+uFrame*7.1)-.5,0.,h12(gl_FragCoord.yx+uFrame*3.7)-.5)*vec3(.03,0.,.03); float ry=abs(h12(gl_FragCoord.xy*1.7+uFrame*5.3)+h12(gl_FragCoord.yx*1.3+uFrame*2.9)-1.);
    T*=f*1.1; ro=p+vec3(0,1e-3,0); rd=normalize(vec3(rd.x,-rd.y+ry*.10,rd.z)+jn); k=hitGlass(ro,rd,t);
  }
  if(strawShade(ro,rd,k==0?1e3:t,col,T)){ oCol=vec4(col,depth>999.?length(uCam):depth); return; }
  // light beam in the air above the soda
  { float a=dot(rd.xz,rd.xz)+1e-6; float tn=-dot(ro.xz,rd.xz)/a; vec3 p=ro+rd*tn; float r=length(p.xz); if(tn>0.) col+=T*vec3(1.,.93,.8)*uLamp*.030*smoothstep(.95,.2,r)*smoothstep(H-.02,H+.1,p.y)*(.8+.4*gn(vec3(p.xz*2.,p.y-uTime*.1))); }
  if(k==0){ col+=T*room(rd); oCol=vec4(max(col,0.),depth>999.?14.:depth); return; }
  vec3 p=ro+rd*t; if(depth>999.) depth=t;
  bool air=false;
  if(k==3){ vec3 n=normalize(vec3(p.xz*(length(p.xz)-1.037)*22.,1.).xzy); col+=T*(roomR(reflect(rd,n))*.35+vec3(.10,.10,.09)*lightAt(vec3(p.xz*.7,H-.05)).y*uLamp); oCol=vec4(col,depth); return; }
  if(k==1){
    vec3 n=vec3(p.x,0.,p.z)/RO; float F=fres(max(0.,-dot(rd,n)),1.5); col+=T*F*roomR(reflect(rd,n)); T*=(1.-F)*vec3(.95,.985,.965);
    float lip=smoothstep(RIM-.055,RIM,p.y); if(lip>0.) col+=T*lip*(roomR(reflect(rd,normalize(n+vec3(0,lip*1.4,0))))*.5+.05*uLamp);
    rd=refract(rd,n,1./1.5);
    float ti=cyl(p,rd,R,false); float yi=p.y+rd.y*ti; float tb=(BASE-p.y)/(rd.y-1e-7);
    if(ti>0.&&yi>0.){ // reached the inner wall
      p+=rd*ti; n=vec3(p.x,0.,p.z)/R;
      if(p.y<H+.02){ float men=smoothstep(H-.05,H+.0,p.y); rd=refract(rd,n,1.5/1.34);
        if(p.y>H-.001) p.y=H-.001; col+=T*men*(.10*uLamp*lightAt(vec3(p.x*.7,H-.1,p.z*.7)).y+.02*uFill); 
        liquid(p+rd*1e-4,rd,col,T,depth); oCol=vec4(max(col,0.),depth); return; }
      vec3 o=refract(rd,n,1.5); if(o==vec3(0)){ col+=T*roomR(reflect(rd,n))*.6; oCol=vec4(col,depth); return; } rd=o; air=true;
    } else if(p.y<0.||yi<=0.){ // the thick base works as a lens
      float tf=rd.y>0.?-p.y/rd.y:-1.; vec3 q=p+rd*tf; float te=cyl(p,rd,RO,true);
      if(tf>0.&&length(q.xz)<R){ col+=T*vec3(.05,.055,.05)*lightAt(vec3(q.xz,.03)).y*uLamp; rd=refract(rd,vec3(0,-1,0),1.5/1.34); if(rd!=vec3(0)) liquid(q+vec3(0,1e-3,0),rd,col,T,depth); }
      else if(tb>0.&&tb<te){ vec3 b=p+rd*tb; float r=length(b.xz); vec4 l=lightAt(vec3(b.xz*.9,.03)); vec3 ab=viewAB(rd);
        col+=T*(vec3(.16,.15,.13)*l.y*uLamp*smoothstep(1.02,.85,r)+spec(l.x,ab)*.10*uLamp*smoothstep(.6,1.05,r)+.004*uFill);
        vec3 r2=vec3(rd.x,-rd.y,rd.z); float tu=-BASE/max(r2.y,1e-3); vec3 u=b+r2*tu; if(length(u.xz)<R){ vec3 r3=refract(r2,vec3(0,-1,0),1.5/1.34); if(r3!=vec3(0)) col+=T*.35*cheapVol(u+vec3(0,.01,0),r3)*2.; } }
      else { vec3 b=p+rd*te; vec3 nn=-vec3(b.x,0.,b.z)/RO; vec3 o=refract(rd,nn,1.5); col+=T*(o==vec3(0)?room(reflect(rd,nn)):room(o))*.8; }
      oCol=vec4(max(col,0.),depth); return;
    } else { // edge: only glass in the way
      float te=cyl(p+rd*.001,rd,RO,true); vec3 b=p+rd*te; vec3 nn=-vec3(b.x,0.,b.z)/RO; vec3 o=refract(rd,nn,1.5); 
      vec4 l=lightAt(vec3(b.x*.8,clamp(b.y,.05,H-.05),b.z*.8));
      col+=T*((o==vec3(0)?room(reflect(rd,nn)):room(o))*.75+(b.y<H?1.:0.)*spec(l.x,viewAB(rd))*l.y*.10*uLamp); oCol=vec4(max(col,0.),depth); return;
    }
  }
  // air inside the glass, above the soda
  float tw=cyl(p,rd,R,true); float th=rd.y<0.?(H-p.y)/rd.y:1e9; if(k==2&&!air){} 
  if(strawShade(p,rd,min(tw,th),col,T)){ oCol=vec4(col,depth); return; }
  if(th<tw){ p+=rd*th; vec4 w=textureLod(uSurf,p.xz*.5+.5,0.); vec3 n=normalize(vec3(-w.y,1.,-w.z)); float F=fres(max(0.,-dot(rd,n)),1.34); vec3 r=reflect(rd,n);
    float tr=cyl(p,r,R,true); float ry=p.y+r.y*tr; vec3 rc=roomR(r); if(ry<RIM) rc=rc*.8+vec3(.05,.047,.04)*uLamp*exp(-(ry-H)*4.); float ts; vec3 sn,sc; if(strawHit(p,r,1e3,ts,sn,sc)) rc=sc*(.12*uLamp+.05);
    col+=T*F*rc+T*pow(max(0.,r.y),90.)*vec3(1.,.95,.85)*.5*uLamp; T*=1.-F; rd=refract(rd,n,1./1.34); liquid(p-vec3(0,2e-3,0),rd,col,T,depth); }
  else { p+=rd*tw; if(p.y<RIM){ vec3 n=-vec3(p.x,0.,p.z)/R; float F=fres(max(0.,-dot(rd,n)),1.5); vec3 r=reflect(rd,n); col+=T*F*1.6*(roomR(r)+vec3(.02)*uLamp); T*=1.-F; float lip=smoothstep(RIM-.05,RIM,p.y); col+=T*lip*.06*uLamp; }
    if(!strawShade(p,rd,1e3,col,T)){ float t2=rd.y<0.?(BASE-p.y)/rd.y:-1.; col+=T*beyond(p,rd); } }
  oCol=vec4(max(col,0.),depth);
}`;

/* ---- picture finishing ---- */
GLSL.taa = GLSL.head + `
in vec2 vUv; out vec4 o; uniform sampler2D uCur,uHist; uniform vec2 uRes; uniform mat3 uCamM,uPrevM; uniform vec3 uCam,uPrev; uniform float uFocal,uPrevF,uKeep; uniform vec2 uShift,uPrevS;
vec3 tm(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));} vec3 itm(vec3 c){return c/max(1e-3,1.-max(c.r,max(c.g,c.b)));}
void main(){ ivec2 q=ivec2(gl_FragCoord.xy); vec4 c=texelFetch(uCur,q,0); vec3 m=vec3(0),m2=vec3(0); float dn=c.a;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec4 s=texelFetch(uCur,clamp(q+ivec2(x,y),ivec2(0),ivec2(uRes)-1),0); vec3 k=tm(s.rgb); m+=k; m2+=k*k; dn=min(dn,s.a); }
  m/=9.; vec3 sd=sqrt(max(m2/9.-m*m,0.));
  vec3 w=uCam+normalize(uCamM*vec3((gl_FragCoord.xy-.5*uRes)/uRes.y-uShift,-uFocal))*min(dn,14.);
  vec3 v=(w-uPrev)*uPrevM; vec2 uv=(v.xy/-v.z*uPrevF+uPrevS)*vec2(uRes.y/uRes.x,1.)+.5; vec3 cur=tm(c.rgb);
  float keep=uKeep; if(v.z>-.01||any(lessThan(uv,vec2(0)))||any(greaterThan(uv,vec2(1)))) keep=0.;
  vec3 h=tm(texture(uHist,uv).rgb); h=clamp(h,m-1.25*sd,m+1.25*sd);
  o=vec4(itm(mix(cur,h,keep)),c.a); }`;

GLSL.dof = GLSL.head + `
in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uRes; uniform float uFocus,uApt,uFrame;
float coc(float d){ return clamp(uApt*abs(d-uFocus)/max(d,.05),0.,uRes.y*.022); }
void main(){ vec4 c=texture(uT,vUv); float r0=coc(c.a); vec3 a=c.rgb; float w=1.; float ph=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))))*6.283;
  float mr=max(r0,uRes.y*.010*step(.01,uApt));
  if(uApt>.01) for(int i=1;i<20;i++){ float fr=sqrt(float(i)/20.)*mr, an=float(i)*2.39996+ph; vec4 s=texture(uT,vUv+vec2(cos(an),sin(an))*fr/uRes); float cs=coc(s.a); if(s.a>c.a) cs=min(cs,r0*1.5);
    float k=smoothstep(fr-1.,fr+.5,cs); float b=1.+min(3.,dot(s.rgb,vec3(.5))); a+=s.rgb*k*b; w+=k*b; }
  o=vec4(a/w,c.a); }`;

/* One pixel of light meter, eased over time like an eye getting used to the glass. */
GLSL.meter = GLSL.head + `
in vec2 vUv; out vec4 o; uniform sampler2D uT,uOld; uniform float uEase;
void main(){ float a=0.,w=0.; for(int y=0;y<9;y++)for(int x=0;x<14;x++){ vec2 u=(vec2(x,y)+.5)/vec2(14.,9.); float k=exp(-dot(u-.5,u-.5)*3.5); vec3 c=min(texture(uT,u).rgb,vec3(4.)); a+=k*log(.012+dot(c,vec3(.3,.5,.2))); w+=k; }
  float e=clamp(.122/exp(a/w),.28,1.06); o=vec4(mix(texture(uOld,vec2(.5)).r,e,uEase)); }`;

GLSL.down = GLSL.head + `
in vec2 vUv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uThr;
void main(){ vec3 c=texture(uT,vUv+uPx*vec2(-1,-1)).rgb+texture(uT,vUv+uPx*vec2(1,-1)).rgb+texture(uT,vUv+uPx*vec2(-1,1)).rgb+texture(uT,vUv+uPx*vec2(1,1)).rgb; c*=.25;
  if(uThr>0.){ c=min(c,vec3(12.)); float l=max(c.r,max(c.g,c.b)); c*=smoothstep(uThr*.4,uThr*1.8,l); } o=vec4(c,1); }`;
GLSL.up = GLSL.head + `
in vec2 vUv; out vec4 o; uniform sampler2D uT,uB; uniform vec2 uPx; uniform float uMix;
void main(){ vec3 c=vec3(0); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float w=(x==0?2.:1.)*(y==0?2.:1.); c+=w*texture(uT,vUv+vec2(x,y)*uPx).rgb; } o=vec4(c/16.*uMix+texture(uB,vUv).rgb,1); }`;

GLSL.final = GLSL.head + `
in vec2 vUv; out vec4 o; uniform sampler2D uT,uBloom; uniform vec2 uSrc,uDst; uniform float uTime,uBloomK,uVeil,uExp; uniform sampler2D uMeter;
vec3 S(vec2 u){ return texture(uT,u).rgb; }
vec3 curve(vec3 x){ x*=uExp*texture(uMeter,vec2(.5)).r; float l=max(x.r,max(x.g,x.b)); x=mix(x,vec3(l),smoothstep(1.5,10.,l)*.6); // filmic, hue kept until very bright
  x=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); return x; }
void main(){ vec2 px=1./uSrc; vec2 c=vUv-.5; vec2 ca=c*dot(c,c)*.0045;
  vec3 m=vec3(S(vUv-ca).r,S(vUv).g,S(vUv+ca).b);
  vec3 a=S(vUv+vec2(px.x,0)),b=S(vUv-vec2(px.x,0)),d=S(vUv+vec2(0,px.y)),e=S(vUv-vec2(0,px.y));
  vec3 mn=min(m,min(min(a,b),min(d,e))),mx=max(m,max(max(a,b),max(d,e)));
  vec3 sh=m+(m*4.-a-b-d-e)*.22; m=clamp(sh,mn*.9,mx*1.06);
  vec3 k=m+texture(uBloom,vUv).rgb*uBloomK; float v=1.-.42*smoothstep(.25,.95,length(c*vec2(1.12,1.)));
  k=curve(k*v*uVeil); k=pow(k,vec3(1./2.2)); 
  vec2 g=floor(gl_FragCoord.xy); float n=fract(sin(dot(g+fract(uTime)*91.,vec2(12.9898,78.233)))*43758.5453)-.5; k+=n*.022*(1.-k*.6);
  o=vec4(k,1); }`;
