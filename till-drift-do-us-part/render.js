// Draws the world. Depth into the picture is time: the cut face at z = 0 is now, and every older
// slice of the simulation recedes behind it, so the range you see is the recording of its own making.
'use strict';

const REN = {
  NT: 256, DT: 0.35,          // surface history: rows, seconds of flow per row
  NV: 86, VEVERY: 3,          // volume history: slices, rows per slice
  MW: 320, MH: 120, VY: 0.8,  // volume slice size and world height
  VW: 160, VH: 60,            // the light in it is smooth, so it is stored smaller
  NX: 336,                    // terrain mesh columns
  ZA: 0.03, ZB: 0.0012,       // depth = ZA*age + ZB*age^2
};

const GL_SCENE = `
uniform vec3 uCam, uR, uU, uF; uniform vec2 uTan; uniform float uTime, uFlow;
uniform vec4 uHead;                    // row head, row fraction, slice head, slice fraction
const float LEN=3.2, MID=1.6;
float hash1(float n){ return fract(sin(n*12.9898)*43758.5453); }
float hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float noise1(float x){ float i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(hash1(i),hash1(i+1.),f)*2.-1.; }
float noise2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y); }
float zOfAge(float a){ return ZA*a+ZB*a*a; }
float ageOfZ(float z){ return (-ZA+sqrt(ZA*ZA+4.*ZB*max(z,0.)))/(2.*ZB); }
float meander(float z){ return .5*sin(z*.36+.5)*smoothstep(.5,6.,z); }
float coast(float X,float z,float age){ float s=X<0.?-1.:1.;
  return s*.13*noise1((uFlow-age)*.13+s*17.3)*smoothstep(0.,.9,z)*smoothstep(.04,.3,abs(X)); }
// The land goes on for ever: past the simulated edge it is mirrored back and forth.
// Older mountains have had longer to rise.
float rise(float z){ return 1.5*smoothstep(.12,2.2,z); }
float lift(float y,float z){ return y+max(y-.31,0.)*rise(z); }
uniform float uEdge;
float fold(float x,float e,float w){ float a=abs(x); if(a<=e) return x; float m=mod(a-e,2.*w); return sign(x)*(e-(m<w?m:2.*w-m)); }
vec4 project(vec3 p){ vec3 v=p-uCam; float z=dot(v,uF); const float n=.02,f=60.;
  return vec4(dot(v,uR)/uTan.x, dot(v,uU)/uTan.y, z*(f+n)/(f-n)-2.*f*n/(f-n), z); }
`;

// Sky. In the hyperlapse the sun smears into a band the width of its yearly sway, brightest at the
// solstice edges, and the stars are trails around the same pole. When time slows it is one sun again.
const GL_SKY = `
uniform vec4 uRing;    // band amount, star streak, disc amount, brightness of the day
uniform vec4 uMoon;    // disc centre offset from the sun (x,y), size ratio, corona
uniform vec4 uFlash;   // diamond amount, its angle, unused, radius of the sun
const vec2 POLE=vec2(0,-.03); const float RS=.25, BW=.0125;
#define SR uFlash.w
vec3 gradient(float e){
  vec3 c=mix(vec3(1.00,.44,.17),vec3(.52,.20,.20),smoothstep(-.02,.09,e));
  c=mix(c,vec3(.13,.115,.20),smoothstep(.05,.21,e));
  c=mix(c,vec3(.020,.052,.092),smoothstep(.13,.36,e));
  return mix(c,vec3(.006,.014,.038),smoothstep(.3,.9,e));
}
float band(float r,float R,float w){ float x=(r-R)/w; float q=1.-x*x;
  return q>0.? 1./sqrt(q+.03) : 5.*exp(-abs(abs(x)-1.)*w/.0016); }
vec3 stars(vec2 q,float streak){
  float r=length(q), th=atan(q.x,q.y), k=r*210., i=floor(k), f=fract(k)-.5; vec3 c=vec3(0);
  for(float j=0.;j<3.;j++){
    vec2 h=vec2(hash1(i*1.7+j*31.),hash1(i*2.3+j*17.+5.)); float b=pow(hash1(i+j*7.7),5.);
    float len=mix(.0004/max(r,.05),.25+h.y*1.1,streak);
    float d=mod(th-uTime*.012*streak-h.x*6.2832+3.14159,6.2832)-3.14159;
    float a=smoothstep(len+mix(.0011,.002,streak)/r,len*.9,abs(d)); float w=(f-(h.y-.5)*.6);
    c+=b*a*exp(-w*w*40.)*mix(vec3(1.,.78,.58),vec3(.66,.82,1.),h.y);
  }
  return c;
}
vec3 sky(vec3 d,float detail){
  vec2 a=vec2(atan(d.x,d.z),asin(clamp(d.y,-1.,1.))), q=a-POLE; float r=length(q), th=atan(q.x,q.y);
  float e=abs(a.y), day=uRing.w;
  vec3 g=gradient(e);
  // totality: night above, sunset all the way round
  vec3 dark=mix(vec3(.004,.007,.022),vec3(.020,.022,.060),exp(-e*5.))+vec3(.42,.17,.07)*exp(-e*13.);
  vec3 c=mix(dark,g,day);
  if(detail>.5) c+=stars(q,uRing.y)*(1.-smoothstep(.0,.9,day*(1.-smoothstep(.12,.5,e))))*smoothstep(.02,.2,e)*.8;
  // the band
  float lo=smoothstep(1.75,.9,abs(th));
  float reach=smoothstep(uRing.x*1.9+.04,uRing.x*1.6,abs(th));
  vec3 gold=mix(vec3(1.,.36,.09),vec3(1.,.70,.30),lo);
  c+=gold*band(r,RS,BW)*reach*uRing.x*2.6;
  c+=gold*uRing.x*.20*exp(-abs(r-RS)*13.)*day;
  float mr=length(q-vec2(.032,.004)); // the moon's band, wider and silver
  c+=vec3(.62,.74,.95)*band(mr,RS+.052,.011)*reach*uRing.x*.17*lo;
  // one sun
  vec2 s=q-vec2(0,RS); float sr=length(s), mo=length(s-uMoon.xy*SR)-SR*uMoon.z;
  float aa=.0008;
  float disc=smoothstep(SR+aa,SR-aa,sr)*smoothstep(-aa,aa,mo);
  float lit=uRing.z;
  c+=lit*day*(vec3(1.,.62,.32)*.55*exp(-sr*7.)+vec3(1.,.8,.55)*.9*exp(-sr*22.));
  c*=mix(1.,smoothstep(-aa,aa,mo),max(uMoon.w,min(uFlash.x,1.)*.8));
  // corona
  if(uMoon.w>0.){ float an=atan(s.y,s.x), rr=max(sr/SR,1.);
  float ray=.55+.45*noise1(an*2.4+3.)+.35*noise1(an*6.+9.)+.18*noise1(an*17.);
  float eq=.6+.7*pow(abs(cos(an-.35)),2.);
  float cor=(pow(rr,-6.)*1.6+.5*ray*eq*pow(rr,-2.6)+.05*pow(rr,-1.2))*smoothstep(-aa,aa*3.,mo);
  c+=uMoon.w*cor*vec3(.86,.93,1.)*1.6;
  c+=uMoon.w*vec3(1.,.16,.22)*1.5*exp(-abs(mo)/.0012)*smoothstep(.35,.8,noise1(an*3.1+5.)*.6+noise1(an*23.)*.5); }
  c+=lit*vec3(1.,.86,.62)*disc*26.;
  // diamond
  if(uFlash.x>0.){ vec2 dp=vec2(cos(uFlash.y),sin(uFlash.y))*SR; vec2 dq=s-dp; float dr=length(dq);
  float spike=exp(-abs(dq.x*.8+dq.y*.6)*420.)+exp(-abs(dq.x*.6-dq.y*.8)*420.);
  c+=uFlash.x*vec3(1.,.95,.86)*(60.*exp(-dr*dr/(.0045*.0045))+(1.1*exp(-dr*16.)+.012/(dr+.004))*mix(.12,1.,smoothstep(-aa*4.,aa*4.,mo))+3.*spike*exp(-dr*20.)); }
  return c;
}
// A cheaper sky for reflections and haze: small-angle geometry, no stars, no corona rays.
vec3 haze(vec2 a){
  vec3 dark=vec3(.012,.013,.036)+vec3(.42,.17,.07)*exp(-abs(a.y)*13.);
  return mix(dark,gradient(abs(a.y)),uRing.w);
}
vec3 env(vec3 d){
  vec2 a=d.xy/max(d.z,.06), q=a-POLE; float r=length(q); vec3 c=haze(a);
  float front=smoothstep(.0,.2,d.z), up=uRing.x*smoothstep(-.10,.05,q.y+(uRing.x-.5)*.3);
  c+=front*up*(vec3(1.,.66,.27)*(band(r,RS,BW)*2.6+.20*exp(-abs(r-RS)*13.))+vec3(.62,.74,.95)*band(length(q-vec2(.032,.004)),RS+.052,.011)*.15);
  float sr=length(q-vec2(0,RS)); float seen=clamp((length(uMoon.xy)-.03)*.6,0.,1.);
  c+=front*uRing.z*uRing.w*(vec3(1.,.62,.32)*.55*exp(-sr*7.)+vec3(1.,.86,.62)*20.*seen*smoothstep(SR,SR*.8,sr));
  c+=front*vec3(.86,.93,1.)*uMoon.w*.8*exp(-abs(sr-SR)*16.)+uFlash.x*front*vec3(1.,.95,.86)*(8.*exp(-sr*22.)+.9*exp(-sr*5.));
  return c;
}
`;

const GL_VOLUME = `
uniform sampler3D MATTER, LIGHT; uniform vec3 uSunCol, uAmb;
vec3 volUV(vec3 p){
  float age=ageOfZ(p.z), X=p.x-meander(p.z); X-=coast(X,p.z,age);
  float a=age/(DT*VEVERY), r=a<uHead.w?uHead.z-a/uHead.w:uHead.z-1.-(a-uHead.w);
  float y=p.y>.31?.31+(p.y-.31)/(1.+rise(p.z)):p.y;
  return vec3((fold(X,1.56,.7)+MID)/LEN, y/VY, (r+.5)/NV);
}
// Light arriving through the jelly along a refracted ray that starts inside it.
float shafts(vec3 q){ float y=q.y-q.z*.30; vec2 u=vec2(q.x*7.+uFlow*.02,y*2.2+uTime*.03);
  float n=noise2(u+noise2(u*1.7+uTime*.05)*.9); n=1.-abs(n*2.-1.); return .45+1.6*n*n*n; }
vec3 inside(vec3 p,vec3 d,float reach,float jitter,const int N,inout vec3 T){
  vec3 L=vec3(0); float t0=0.;
  for(int i=0;i<N;i++){
    float u=(float(i)+1.)/float(N), t1=reach*u*u, tm=mix(t0,t1,jitter), h=t1-t0;
    vec3 q=p+d*tm; if(q.y<0.) break;
    vec3 uvw=volUV(q); vec4 m=texture(MATTER,uvw); vec3 l=texture(LIGHT,uvw).rgb;
    vec3 c=m.rgb*m.rgb; float milk=smoothstep(.3,1.,m.a);
    float dens=smoothstep(.05,.2,m.a);
    vec3 sig=dens*(-log(max(c,vec3(.012)))*2.1+milk*7.);
    vec3 a=exp(-sig*h);
    L+=T*(1.-exp(-h*(1.6+milk*9.)*dens))*mix(vec3(1),c,.75)*(l*uSunCol*(1.5-.6*milk)*(N>8?shafts(q):.85)+uAmb*.25);
    T*=a; t0=t1;
  }
  return L;
}
`;

const VS_TERRAIN = GL_SCENE + `
uniform sampler2D HIST; uniform float uWhich;
out vec3 vP, vN; out vec4 vS;
vec4 row(float x,float k){                // k = 0 is now
  x=fold(x,1.56,.7);
  float r=mod(uHead.x-k+.5,NT)/NT; return textureLod(HIST,vec2((x+MID)/LEN+.5/GW,r),0.);
}
float ageOfRow(float k){ return k<1.?k*uHead.y*DT:(k-1.+uHead.y)*DT; }
// Weather carves the surface down into older layers, so slopes show their strata as bands.
float carve(vec4 h,float z){ return max(h.w,0.)*(.055+max(h.x-.26,0.)*.62)*smoothstep(0.,.35,z)*smoothstep(.09,.25,h.x); }
float height(vec4 h,float z){
  if(uWhich>.5) return h.y-.004;
  return lift(h.x,z)-carve(h,z)+max(-h.w,0.)*.22*smoothstep(1.5,6.,z)*smoothstep(.1,.3,h.x);
}
void main(){
  float i=float(gl_VertexID%NXI), k=float(gl_VertexID/NXI);
  float t=i/float(NXI-1)*2.-1., e=LEN/float(NXI-1);
  float age=ageOfRow(k), z=zOfAge(age);
  // columns spread apart towards the horizon so the land always fills the view
  float X=t*MID*mix(1.,.55+z*.9+.45,smoothstep(.55,1.,abs(t))*smoothstep(.0,1.,z));
  vec4 c=row(X,k), l=row(X-e,k), r=row(X+e,k);
  float k0=max(k-2.,0.), k1=min(k+2.,NT-2.); vec4 n=row(X,k0), f=row(X,k1);
  float zn=zOfAge(ageOfRow(k0)), zf=zOfAge(ageOfRow(k1));
  float h=height(c,z);
  vec3 dx=vec3(2.*e,height(r,z)-height(l,z),0), dz=vec3(0,height(f,zf)-height(n,zn),max(zf-zn,1e-4));
  vN=normalize(cross(dz,dx));
  vP=vec3(X+coast(X,z,age)+meander(z),h,z);
  vS=vec4(c.z-carve(c,z)/.3*2.1,c.x,c.y,X);
  gl_Position=project(vP);
}`;

const FS_TERRAIN = GL_SCENE + GL_SKY + GL_VOLUME + `
uniform sampler2D STRATA; uniform float uWhich, uSnow;
in vec3 vP, vN; in vec4 vS; out vec4 o;
void main(){
  if(uWhich>.5 && vS.z<.03) discard;
  if(uWhich<.5 && vS.y<.02) discard;
  vec3 V=normalize(vP-uCam), N=normalize(vN); float dist=length(vP-uCam);
  float tau=uFlow-ageOfZ(vP.z);
  vec3 col;
  vec3 lightHere=texture(LIGHT,volUV(vP+vec3(0,.02,0))).rgb;
  if(uWhich>.5){
    // honey: thick slow swells, a mirror for the band
    vec2 w=vec2(vP.x*5.+noise1(tau*.5)*.4, tau*.42);
    float s1=noise2(w)+.5*noise2(w*2.3+uTime*.05);
    vec2 g=vec2(noise2(w+vec2(.05,0))-noise2(w-vec2(.05,0)), noise2(w+vec2(0,.05))-noise2(w-vec2(0,.05)));
    N=normalize(N*vec3(.3,1.,.3)+vec3(g.x*.085,0.,g.y*.05)*exp(-vP.z*.12));
    vec3 R=reflect(V,N); R.y=abs(R.y);
    float F=.05+.95*pow(1.-max(dot(-V,N),0.),5.);
    vec3 r=refract(V,N,1./1.45), T=vec3(1);
    vec3 in1=inside(vP+r*.004,r,.9,.5,4,T);
    col=in1*vec3(1.15,.9,.6)+T*vec3(.10,.035,.004);
    col=mix(col,env(R),F);
  } else {
    float s=clamp(vS.x,0.,1.); vec4 m=textureLod(STRATA,vec2((fold(vS.w,1.5,.7)+MID)/LEN,1.-min(s,.965)),2.5);
    vec3 c=pow(m.rgb,vec3(2.2)); 
    vec4 cut=texture(MATTER,volUV(vP-N*.012)); // cliffs show the layers they cut through
    c=mix(c,cut.rgb*cut.rgb,smoothstep(.42,.16,N.y)*smoothstep(.05,.2,cut.a));
    float gr=noise2(vec2(vS.w*60.,tau*26.))-.5+.5*(noise2(vec2(vS.w*170.,tau*70.))-.5);
    N=normalize(N+vec3(gr*.10,0,(noise2(vec2(vS.w*52.+9.,tau*22.))-.5)*.10)/(1.+dist*.5));
    vec3 R=reflect(V,N); R.y=abs(R.y);
    float nv=max(dot(-V,N),0.), F=.04+.96*pow(1.-nv,5.);
    vec3 L=normalize(vec3(0,.30,1));
    vec3 r=refract(V,N,1./1.38), T=vec3(1);
    vec3 glow=vP.z>2.8?inside(vP+r*.006-vec3(0,.004,0),r,.5,.5,2,T):inside(vP+r*.006-vec3(0,.004,0),r,.55,.5,4,T);
    float dif=max(dot(N,L),0.); float ao=mix(.32,1.,exp(-max(vP.y<vS.y?vS.y-vP.y:0.,0.)*16.));
    vec3 up=mix(uAmb*.5,uAmb*1.2,N.y*.5+.5);
    col=(glow*mix(vec3(1),c,.55)*1.25+c*(up*.5+lightHere*uSunCol*dif*.95))*ao;
    // icing sugar above the snow line, and wherever it is flat enough to lie
    float line=uSnow+.05*(noise2(vec2(vS.w*9.,tau*3.))-.5)+.03*gr;
    float snow=smoothstep(line,line+.035,vP.y)*smoothstep(.30,.62,N.y+gr*.25);
    vec3 sn=vec3(1.,.97,.95)*(up*1.0+lightHere*uSunCol*(dif*.62+.10))+glow*.15;
    float sp=step(.9965,hash2(floor(vec2(vS.w*900.,tau*420.))));
    col=mix(col,sn+sp*uSunCol*1.2*dif,snow*.93);
    col+=min(env(R),vec3(3.))*F*(1.-snow*.9)*.6*ao;
  }
  // air
  float fog=1.-exp(-max(vP.z-.4,0.)*.115);
  vec2 ha=vec2(V.x/V.z,.012); vec3 hz=haze(ha)+vec3(1.,.66,.27)*uRing.x*uRing.w*.16*exp(-abs(length(ha-POLE)-RS)*13.);
  col=mix(col,min(hz,vec3(3.)),fog*fog*.96);
  float fin=smoothstep(9.,11.8,vP.z); col=mix(col,min(hz,vec3(3.)),fin);
  o=vec4(col,1);
}`;

const VS_RAY = GL_SCENE + `
out vec3 vD; void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2)*2.-1.;
  vD=uF+uR*p.x*uTan.x+uU*p.y*uTan.y; gl_Position=vec4(p,.99999,1); }`;
const FS_SKY = GL_SCENE + GL_SKY + `
in vec3 vD; out vec4 o; void main(){ vec3 d=normalize(vD); if(d.y<-.2) discard; o=vec4(sky(vec3(d.x,max(d.y,-.0),d.z),1.),1); }`;

// The slice, sampled with a cubic filter so the layers stay smooth when magnified.
const GL_SLICE = `
uniform sampler2D SLICE, STRATA;
vec4 slice(vec2 p){ p.x=fold(p.x,uEdge,.55); vec2 t=vec2((p.x+MID)/DX+.5,(p.y+FLOOR)/DX+.5)-.5, i=floor(t), f=t-i;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6., w1=2./3.-f*f*(1.-.5*f), w3=f*f*f/6., w2=1.-w0-w1-w3;
  vec2 g0=w0+w1, g1=w2+w3, h0=i-.5+w1/g0, h1=i+1.5+w3/g1, s=1./vec2(GW,GH);
  return (texture(SLICE,(vec2(h0.x,h0.y))*s)*g0.x+texture(SLICE,(vec2(h1.x,h0.y))*s)*g1.x)*g0.y
        +(texture(SLICE,(vec2(h0.x,h1.y))*s)*g0.x+texture(SLICE,(vec2(h1.x,h1.y))*s)*g1.x)*g1.y; }
// Small voids and crumbs along a cut: true where most of the neighbourhood is solid.
uniform sampler2D ROW;
bool pocket(vec2 p){
  vec4 h=texelFetch(ROW,ivec2((fold(p.x,uEdge,.55)+MID)/DX+.5,0),0); if(p.y>max(h.x,h.y)-.004) return false;
  float n=0.; for(int i=0;i<8;i++){ float a=float(i)*.785; vec4 s=slice(p+vec2(cos(a),sin(a))*.026); n+=step(.5,s.x+s.w); }
  return n>3.5;
}
vec2 strataUV(vec4 s){ float w=max(s.x,1e-3); return vec2((s.z/w+MID)/LEN, 1.-clamp(s.y/w,.002,.998)); }
const vec3 HONEY=vec3(1.,.60,.06);
`;

// Low resolution light coming out of the cut face (0), and the face as the table sees it (1).
const FS_GLOW = GL_SCENE + GL_SKY + GL_VOLUME + GL_SLICE + `
in vec2 uv; uniform vec4 uRect; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  vec2 p=mix(uRect.xy,uRect.zw,uv); vec4 s=slice(p); float D=s.x+s.w;
  vec3 V=normalize(vec3(p,0)-uCam), r=refract(V,vec3(0,0,-1),1./1.38), T=vec3(1);
  vec3 L=inside(vec3(p,.012),r,1.7,ign(gl_FragCoord.xy),12,T);
  vec3 q=vec3(p,0)+r*1.7; float open=1.-smoothstep(.05,.2,texture(MATTER,volUV(q)).a);
  L+=T*mix(uSunCol*.06,min(sky(vec3(V.x,abs(V.y),V.z),.0),vec3(4.)),open)*step(0.,q.y);
  o0=vec4(L,1);
  vec4 m=textureLod(STRATA,strataUV(s),3.); vec3 c=mix(pow(m.rgb,vec3(2.2)),HONEY,step(s.x,s.w));
  float a=smoothstep(.35,.65,D);
  o1=vec4((L*mix(vec3(1),c,.55)*1.5+c*uAmb*.4)*a,a);
}`;

const VS_FACE = GL_SCENE + `
uniform vec4 uRect; out vec2 vXY; void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);
  vXY=mix(uRect.xy,uRect.zw,c); gl_Position=project(vec3(vXY,0)); }`;
const FS_FACE = GL_SCENE + GL_SKY + GL_SLICE + `
in vec2 vXY; uniform sampler2D GLOW; uniform vec4 uRect; uniform vec3 uSunCol,uAmb; out vec4 o;
void main(){
  vec4 s=slice(vXY); float D=s.x+s.w, fw=max(fwidth(D),1e-4)*.8, a=smoothstep(.5-fw,.5+fw,D);
  bool hollow=a<.99&&pocket(vXY); if(hollow) a=1.;
  if(a<=0.) discard;
  vec2 gu=(vXY-uRect.xy)/(uRect.zw-uRect.xy);
  vec2 gt=1.1/vec2(textureSize(GLOW,0)); // the glow is dithered, so average a neighbourhood
  vec3 glow=.2*(texture(GLOW,gu).rgb+texture(GLOW,gu+gt).rgb+texture(GLOW,gu-gt).rgb+texture(GLOW,gu+gt*vec2(1,-1)).rgb+texture(GLOW,gu+gt*vec2(-1,1)).rgb);
  vec3 V=normalize(vec3(vXY,0)-uCam), r=refract(V,vec3(0,0,-1),1./1.38);
  float hon=smoothstep(-.12,.12,s.w-s.x);
  vec2 su=strataUV(s); vec4 m=texture(STRATA,su); vec3 c=pow(m.rgb,vec3(2.2)); float milk=m.a*(1.-hon);
  // look a little way in: whatever hangs behind the surface shows through, shifted
  vec4 s2=slice(vXY+r.xy/r.z*.022); vec4 m2=texture(STRATA,strataUV(s2)); vec3 c2=pow(m2.rgb,vec3(2.2));
  float clear=1.-smoothstep(.1,.6,milk);
  vec3 body=mix(c,c*.62+c2*.38,clear);
  glow=mix(glow,vec3(dot(glow,vec3(.34,.42,.24)))*vec3(1.08,1.,.92),milk*.8);
  // edge light: the rim under the surface catches the sky
  float rim=exp(-max(D-.5,0.)*3.2);
  vec2 gD=vec2(dFdx(D),dFdy(D)); 
  vec3 jel=glow*mix(vec3(1),body,mix(.86,.6,milk))*mix(2.3,1.5,milk)+body*uAmb*mix(.10,.42,milk);
  vec3 hn=glow*mix(vec3(1),HONEY,.8)*1.25+HONEY*uAmb*.12;
  vec3 col=mix(jel,hn,hon);
  col+=rim*(uSunCol*.10+uAmb*.35)*mix(vec3(1),c,.5);
  if(hollow) col=mix(glow*vec3(.9,.62,.5),col,smoothstep(.2,.5,D));
  // a wet cut: thin sheen, slightly wavy
  float wv=noise2(vXY*vec2(5.,9.)+3.)+.5*noise2(vXY*vec2(17.,31.));
  vec2 ridge=vec2(dFdx(milk),dFdy(milk))*.35;
  vec3 N=normalize(vec3((noise2(vXY*vec2(6.,10.)+.1)-noise2(vXY*vec2(6.,10.)-.1))*.10-ridge.x,(wv-.75)*.10-ridge.y,-1.));
  float F=.035+.9*pow(1.-abs(dot(V,N)),5.);
  vec3 R=reflect(V,N); vec3 env=mix(vec3(.02,.03,.05),vec3(.30,.36,.48),smoothstep(-.1,.75,R.y))+vec3(1.2,1.1,1.)*smoothstep(.965,1.,sin(R.x*7.+1.2+wv*.4)*.5+.5)*.12;
  col+=env*F*uAmb.z*2.4;
  o=vec4(col,a);
}`;

const FS_MASK = GL_SCENE + GL_SLICE + `in vec2 vXY; out vec4 o; void main(){ vec4 s=slice(vXY); float D=s.x+s.w; if(D<.5+max(fwidth(D),1e-4)*1.2&&!pocket(vXY)) discard; o=vec4(0); }`;

// The tray in front.
const VS_TRAY = GL_SCENE + `out vec3 vP; void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1);
  vP=vec3(mix(-9.,9.,c.x),0.,mix(-4.,0.,c.y)); gl_Position=project(vP); }`;
const FS_TRAY = GL_SCENE + GL_SKY + `
in vec3 vP; uniform sampler2D FACE; uniform vec4 uRect; uniform vec3 uSunCol,uAmb; out vec4 o;
void main(){
  vec3 V=normalize(vP-uCam); float br=noise2(vec2(vP.x*340.,vP.z*3.))-.5;
  vec3 N=normalize(vec3(br*.035,1.,0)); vec3 R=reflect(V,N);
  float t=-vP.z/max(R.z,1e-3); vec3 acc=vec3(0); float cov=0.;
  float blur=.004+.10*(-vP.z);
  for(int i=0;i<7;i++){ float k=(float(i)-3.)/3.; vec2 h=vP.xy+R.xy*t+vec2(0.,k*blur*2.2); h.y=abs(h.y);
    vec2 u=(h-uRect.xy)/(uRect.zw-uRect.xy); vec4 f=textureLod(FACE,u,log2(1.+blur*70.)); float w=exp(-k*k*1.6);
    if(u.y>1.) f=vec4(0); acc+=f.rgb*w; cov+=f.a*w; }
  acc/=3.55; cov/=3.55;
  vec3 up=mix(vec3(.012,.016,.024),vec3(.05,.06,.085),smoothstep(0.,1.,R.y))*uAmb.z*6.;
  float F=.42+.5*pow(1.-max(dot(-V,N),0.),5.);
  vec3 c=(acc+up*(1.-cov))*F*vec3(.96,.98,1.);
  vec4 near=textureLod(FACE,vec2((vP.x-uRect.x)/(uRect.z-uRect.x),.12),5.);
  c+=near.rgb*.30*exp(vP.z*7.);
  c*=smoothstep(-1.9,-.1,vP.z)*.85+.15;
  o=vec4(c,1);
}`;

// History row: the live surface plus a relief value fixed to this moment.
const FS_ROW = GL_SCENE + `
uniform sampler2D ROW; out vec4 o;
float ridge(vec2 p){ float a=.5,s=0.; for(int i=0;i<3;i++){ s+=a*(1.-abs(noise2(p)*2.-1.)); p=mat2(1.6,1.2,-1.2,1.6)*p+7.1; a*=.5; } return s; }
void main(){ int x=int(gl_FragCoord.x); float X=float(x)/160.-MID; vec4 r=texelFetch(ROW,ivec2(int((fold(X,uEdge,.55)+MID)*160.+.5),0),0);
  // positive: how far weather has cut down. Negative: far hills left standing.
  vec2 q=vec2(X*2.6,uFlow*.27); q+=.35*vec2(noise2(q*1.3+3.),noise2(q*1.3+9.));
  float cut=ridge(q), hill=noise2(vec2(X*1.1+4.,uFlow*.10));
  float rel=smoothstep(.38,.98,cut)-1.1*smoothstep(.42,.95,hill)*(1.-smoothstep(.4,.8,cut)); float lvl=SEA_LEVEL; r.y=mix(lvl+(r.y-lvl)*.12,r.y,smoothstep(.02,.05,abs(r.y-lvl))); o=vec4(r.xyz,rel); }`;

// Volume slice: colour (square-rooted) and matter.
const FS_MATTER = GL_SCENE + GL_SLICE + `
in vec2 uv; out vec4 o; void main(){ vec4 s=vec4(0); vec2 p=vec2(uv.x*LEN-MID,uv.y*VY);
  for(int j=0;j<2;j++)for(int i=0;i<3;i++) s+=slice(p+vec2(float(i)-1.,float(j)-.5)*vec2(.0034,.0034));
  s/=6.; vec4 m=textureLod(STRATA,strataUV(s),3.); float D=smoothstep(.3,.7,s.x+s.w), h=smoothstep(-.1,.1,s.w-s.x);
  vec3 c=mix(pow(m.rgb,vec3(2.2)),HONEY,h); o=vec4(sqrt(c),D*mix(.25+.75*m.a,.25,h)); }`;

// One step of sunlight coming towards us through the slices, spreading as it goes.
const FS_LIGHT = `
uniform sampler2D PREV; uniform sampler3D MATTER; uniform float uSlice,uDz,uSlope,uSpread; in vec2 uv;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){
  vec2 p=uv+vec2(0,uSlope*uDz/VY), b=vec2(uSpread/3.2,uSpread/VY);
  vec3 l=texture(PREV,p).rgb*.4+.15*(texture(PREV,p+vec2(b.x,0)).rgb+texture(PREV,p-vec2(b.x,0)).rgb+texture(PREV,p+vec2(0,b.y)).rgb+texture(PREV,p-vec2(0,b.y)).rgb);
  if(p.y>1.) l=vec3(1);
  vec4 m=textureLod(MATTER,vec3(uv,(uSlice+.5)/NV),0.); vec3 c=m.rgb*m.rgb; float milk=smoothstep(.3,1.,m.a), d=smoothstep(.05,.2,m.a);
  vec3 sig=d*(-log(max(c,vec3(.02)))*1.05+milk*2.6);
  o0=o1=vec4(l*exp(-sig*min(uDz,.10)),1);
}`;

const FS_DOWN = `in vec2 uv; uniform sampler2D T; uniform vec2 px; uniform float uFirst; out vec4 o;
vec3 g(vec2 d){ vec3 c=texture(T,uv+d*px).rgb; return uFirst>.5?min(c,vec3(40.))/(1.+max(c.r,max(c.g,c.b))*.05):c; }
void main(){ o=vec4((g(vec2(-1,-1))+g(vec2(1,-1))+g(vec2(-1,1))+g(vec2(1,1)))*.25,1); }`;
const FS_UP = `in vec2 uv; uniform sampler2D T; uniform vec2 px; uniform float k; out vec4 o;
void main(){ vec3 s=texture(T,uv).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(i<2?1:-1,(i&1)*2-1)*px; s+=texture(T,uv+d).rgb+2.*texture(T,uv+vec2(i<2?d.x:0.,i<2?0.:d.y)).rgb; } o=vec4(s/16.*k,1); }`;
const FS_POST = `in vec2 uv; uniform sampler2D HDR,BLOOM; uniform float uTime,uExp,uFade,uAspect; out vec4 o;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 tone(vec3 x){ // filmic shoulder on luminance-weighted peak, keeps the jelly saturated
  float p=max(x.r,max(x.g,x.b)); float q=1.-exp(-p*1.12); vec3 c=x/max(p,1e-5)*q;
  return mix(c,vec3(q),smoothstep(2.2,14.,p)*.9); }
void main(){
  vec3 c=texture(HDR,uv).rgb+texture(BLOOM,uv).rgb*.055;
  vec2 v=(uv-.5)*vec2(uAspect,1.)/1.78; c*=1.-dot(v,v)*.75;
  c=tone(c*uExp); c=pow(max(c,0.),vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.55);
  c+=(h(gl_FragCoord.xy+fract(uTime)*171.)-.5)*.016;
  o=vec4(c*uFade,1);
}`;

const Render = {
  flow: 0, rows: 0,
  cam: { pos: [0, 0.8, -2.1], look: [0, 0.62, 0], fov: 42 },
  s: { ring: [1, 1, 0, 1], moon: [-4, 2, 1.03, 0], flash: [0, 2.65, 0, 0.034], sun: [1.05, 0.86, 0.64], amb: [0.24, 0.25, 0.32], snow: 0.44, exposure: 1, fade: 1 },
  scale: 1,

  init() {
    const gl = GLH.gl, R = REN, f = x => Number(x).toFixed(9);
    this.defs = { ...Sim.defs, NT: f(R.NT), DT: f(R.DT), NV: f(R.NV), VEVERY: f(R.VEVERY), VY: f(R.VY), ZA: f(R.ZA), ZB: f(R.ZB), NXI: R.NX };
    this.defs.SEA_LEVEL = f(SIM.SEA);
    const P = (v, s) => GLH.program(v, s, this.defs);
    this.pr = {
      terrain: P(VS_TERRAIN, FS_TERRAIN), sky: P(VS_RAY, FS_SKY), glow: P(VS_FULL, FS_GLOW), face: P(VS_FACE, FS_FACE), mask: P(VS_FACE, FS_MASK),
      tray: P(VS_TRAY, FS_TRAY), row: P(VS_FULL, FS_ROW), matter: P(VS_FULL, FS_MATTER), light: P(VS_FULL, FS_LIGHT),
      down: P(VS_FULL, FS_DOWN), up: P(VS_FULL, FS_UP), post: P(VS_FULL, FS_POST),
    };
    this.hist = GLH.tex(SIM.W, R.NT, 'RGBA16F', { filter: 'LINEAR', wrapT: 'REPEAT' });
    this.fHist = GLH.fbo(this.hist);
    this.matter = GLH.tex3(R.MW, R.MH, R.NV, 'RGBA8');
    this.light = GLH.tex3(R.VW, R.VH, R.NV, 'R11F_G11F_B10F');
    this.plane = [0, 1].map(() => GLH.tex(R.VW, R.VH, 'R11F_G11F_B10F', { filter: 'LINEAR' }));
    this.fPlane = this.plane.map(p => GLH.fbo(p));
    this.fMatter = []; this.fLight = [[], []];
    for (let i = 0; i < R.NV; i++) {
      this.fMatter.push(GLH.fbo([this.matter, i]));
      this.fLight[0].push(GLH.fbo(this.plane[0], [this.light, i]));
      this.fLight[1].push(GLH.fbo(this.plane[1], [this.light, i]));
    }
    this.glow = GLH.tex(576, 232, 'R11F_G11F_B10F', { filter: 'LINEAR' });
    this.face = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.face);
    gl.texStorage2D(gl.TEXTURE_2D, 7, gl.RGBA16F, 576, 232);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    Object.assign(this.face, { w: 576, h: 232, target: gl.TEXTURE_2D });
    this.fGlow = GLH.fbo(this.glow, this.face);
    // terrain grid, near rows first so the depth test can reject what they hide
    const nx = R.NX, nk = R.NT - 1, idx = new Uint32Array((nx - 1) * (nk - 1) * 6);
    let n = 0;
    for (let k = 0; k < nk - 1; k++) for (let i = 0; i < nx - 1; i++) {
      const a = k * nx + i; idx.set([a, a + 1, a + nx, a + 1, a + nx + 1, a + nx], n); n += 6;
    }
    this.nIdx = n;
    // honey only ever lies near the middle, and it is flat, so it gets a coarser grid
    const wet = [], c0 = Math.round(nx * 0.22), c1 = Math.round(nx * 0.78);
    for (let k = 0; k < nk - 2; k += 2) for (let i = c0; i < c1; i++) { const a = k * nx + i, b = a + 2 * nx; wet.push(a, a + 1, b, a + 1, b + 1, b); }
    this.iboWet = gl.createBuffer(); this.nWet = wet.length;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.iboWet);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(wet), gl.STATIC_DRAW);
    this.ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    this.strata = gl.createTexture();
  },

  setStrata(pixels, w, h) {
    const gl = GLH.gl, aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    gl.bindTexture(gl.TEXTURE_2D, this.strata);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(pixels.buffer));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    Object.assign(this.strata, { w, h, target: gl.TEXTURE_2D });
  },

  resize(w, h) {
    if (this.w === w && this.h === h) return;
    const gl = GLH.gl;
    this.w = w; this.h = h;
    for (const t of this.targets || []) t.fb ? (gl.deleteFramebuffer(t.fb), gl.deleteTexture(t.tex)) : 0;
    for (const r of this.rbs || []) gl.deleteRenderbuffer(r);
    if (this.fMs) gl.deleteFramebuffer(this.fMs);
    const samples = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES)[0] || 0);
    this.rbs = [gl.R11F_G11F_B10F, gl.DEPTH_COMPONENT24].map(fmt => {
      const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, fmt, w, h); return r;
    });
    this.fMs = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fMs);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rbs[0]);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.rbs[1]);
    const mk = (a, b) => { const tex = GLH.tex(a, b, 'R11F_G11F_B10F', { filter: 'LINEAR' }); return { tex, fb: GLH.fbo(tex) }; };
    this.targets = [mk(w, h)];
    for (let i = 1; i < 7; i++) this.targets.push(mk(Math.max(2, w >> i), Math.max(2, h >> i)));
  },

  // Forget the past: fill every slice with the present one.
  fillHistory(flow = 100) {
    this.rows = REN.NT * 3;
    const at = flow;
    for (let i = REN.NT - 1; i >= 0; i--) {
      this.flow = at - i * REN.DT;
      this.rows = Math.floor(this.flow / REN.DT);
      this.writeRow(this.rows);
      if (this.rows % REN.VEVERY === 0) this.writeSlice(Math.floor(this.rows / REN.VEVERY));
    }
    this.flow = at; this.last = Math.floor(at / REN.DT); this.lastV = Math.floor(this.last / REN.VEVERY);
    this.record(0);
    this.half = false; this.sweepLight(); this.sweepLight();
  },

  // half-width of land that is still well behaved
  edge() { return SIM.MID - Sim.p.stopL + 0.12; },

  common() {
    const { NT, DT, NV, VEVERY } = REN, c = this.cam, s = this.s;
    const r = this.flow / DT, v = r / VEVERY;
    // the live row sits one past the last finished one
    const head = [(Math.floor(r) + 1) % NT, Math.max(r % 1, 1e-3), (Math.floor(v) + 1) % NV, Math.max(v % 1, 1e-3)];
    const F = norm(sub(c.look, c.pos)), Rt = norm(cross([0, 1, 0], F)), U = cross(F, Rt);
    // narrow screens open up vertically so the ring still fits across
    const ty = Math.max(Math.tan(c.fov * Math.PI / 360), 0.31 * (c.fov / 42) * this.h / this.w);
    return {
      uCam: c.pos, uR: Rt, uU: U, uF: F, uTan: [ty * this.w / this.h, ty], uTime: this.time || 0, uFlow: this.flow, uHead: head,
      uRing: s.ring, uMoon: s.moon, uFlash: s.flash, uSunCol: s.sun, uAmb: s.amb, uSnow: s.snow, uEdge: this.edge(),
      MATTER: this.matter, LIGHT: this.light, HIST: this.hist, STRATA: this.strata, SLICE: Sim.slice, ROW: Sim.row, GLOW: this.glow, FACE: this.face,
    };
  },

  writeRow(i) {
    GLH.use(this.pr.row, { ROW: Sim.row, uFlow: this.flow, uEdge: this.edge() });
    GLH.draw(this.fHist, SIM.W, 1, 0, ((i % REN.NT) + REN.NT) % REN.NT);
  },
  writeSlice(i) {
    GLH.use(this.pr.matter, { SLICE: Sim.slice, STRATA: this.strata, uEdge: this.edge() });
    GLH.draw(this.fMatter[((i % REN.NV) + REN.NV) % REN.NV], REN.MW, REN.MH);
  },

  // Moves the past back by dt seconds of flow and records the present.
  record(dt) {
    this.flow += dt;
    const { DT, VEVERY } = REN, r = Math.floor(this.flow / DT), v = Math.floor(r / VEVERY);
    for (let i = this.last + 1; i <= r; i++) this.writeRow(i);
    for (let i = this.lastV + 1; i <= v; i++) this.writeSlice(i);
    this.last = r; this.lastV = v;
    this.writeRow(r + 1);
    this.writeSlice(v + 1);
  },

  sweepLight() {
    const gl = GLH.gl, { NV, DT, VEVERY, ZA, ZB } = REN, v = this.flow / DT / VEVERY, f = v % 1, head = Math.floor(v) + 1;
    const z = k => { const a = (k < 1 ? k * f : k - 1 + f) * DT * VEVERY; return ZA * a + ZB * a * a; };
    // the far half and the near half take turns, picking up the plane where the other left it
    const mid = NV >> 1, far = this.half = !this.half;
    let src = far ? 0 : this.src || 0;
    if (far) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.fPlane[0]); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    for (let k = far ? NV - 1 : mid - 1; k >= (far ? mid : 0); k--) {
      const layer = (((head - k) % NV) + NV) % NV, dz = Math.max(z(k + 1) - z(k), 1e-4);
      GLH.use(this.pr.light, { PREV: this.plane[src], MATTER: this.matter, uSlice: layer, uDz: dz, uSlope: 0.30, uSpread: Math.min(0.012, 0.004 + dz * 0.16) });
      src ^= 1;
      GLH.draw(this.fLight[src][layer], REN.VW, REN.VH);
    }
    this.src = src;
  },

  // What part of the cut face is on screen.
  rect(c) {
    const xs = [], ys = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const d = add(add(c.uF, mul(c.uR, sx * c.uTan[0])), mul(c.uU, sy * c.uTan[1])), t = -c.uCam[2] / Math.max(d[2], 1e-3);
      xs.push(c.uCam[0] + d[0] * t); ys.push(c.uCam[1] + d[1] * t);
    }
    const x0 = Math.max(-3, Math.min(...xs) - 0.02), x1 = Math.min(3, Math.max(...xs) + 0.02);
    return [x0, Math.max(0, Math.min(...ys) - 0.02), x1, Math.min(1.05, Math.max(0.1, Math.max(...ys) + 0.02))];
  },

  frame(extra) {
    const gl = GLH.gl;
    this.sweepLight();
    const c = this.common();
    c.uRect = this.rect(c);
    GLH.use(this.pr.glow, c);
    GLH.draw(this.fGlow);
    gl.bindTexture(gl.TEXTURE_2D, this.face); gl.generateMipmap(gl.TEXTURE_2D);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fMs);
    gl.viewport(0, 0, this.w, this.h);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    gl.clearColor(0.03, 0.012, 0.02, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // the solid part of the face goes into the depth buffer first, so nothing behind it gets shaded
    gl.colorMask(false, false, false, false);
    GLH.use(this.pr.mask, c); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.colorMask(true, true, true, true);
    for (const [w, b, n] of [[0, this.ibo, this.nIdx], [1, this.iboWet, this.nWet]]) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b);
      GLH.use(this.pr.terrain, { ...c, uWhich: w }); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_INT, 0);
    }
    GLH.use(this.pr.sky, c); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (extra) extra(c, 0);
    GLH.use(this.pr.tray, c); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    GLH.use(this.pr.face, c); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (extra) extra(c, 1);
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);

    const T = this.targets;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fMs); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T[0].fb);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    for (let i = 1; i < T.length; i++) {
      const a = T[i - 1].tex; GLH.use(this.pr.down, { T: a, px: [1 / a.w, 1 / a.h], uFirst: i === 1 ? 1 : 0 });
      GLH.draw(T[i].fb, T[i].tex.w, T[i].tex.h);
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = T.length - 1; i > 1; i--) {
      const a = T[i].tex; GLH.use(this.pr.up, { T: a, px: [1 / a.w, 1 / a.h], k: 0.62 });
      GLH.draw(T[i - 1].fb, T[i - 1].tex.w, T[i - 1].tex.h);
    }
    gl.disable(gl.BLEND);
    const cv = gl.canvas;
    GLH.use(this.pr.post, { HDR: T[0].tex, BLOOM: T[1].tex, uTime: this.time || 0, uExp: this.s.exposure, uFade: this.s.fade, uAspect: cv.width / cv.height });
    GLH.draw(null, cv.width, cv.height);
  },
};

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => mul(a, 1 / Math.hypot(...a));
