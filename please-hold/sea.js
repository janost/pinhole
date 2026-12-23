// Shaders for everything that is not a solid object: sky, sand, and the water, standing or otherwise.
// Metres. x right, y up, the sea is towards -z. The king sits at the origin and looks at it.

// ───────── tiles, drawn once ─────────
// WAVE: r height, gb its gradient, a a value that thresholds into a lace of foam. Repeats.
export const waveFS = `
uniform vec2 uSize; out vec4 o;
float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
vec2 h2(vec2 p){return vec2(h1(p),h1(p+37.7));}
float cell(vec2 uv,float n,float seed){                 // distance to the nearest edge between cells
  vec2 g=floor(uv*n),f=fract(uv*n);float a=9.,b=9.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 c=vec2(i,j),q=c+h2(mod(g+c,n)+seed)-f;float d=dot(q,q);if(d<a){b=a;a=d;}else if(d<b)b=d;}
  return sqrt(b)-sqrt(a);
}
void main(){
  vec2 uv=gl_FragCoord.xy/uSize;float H=0.;vec2 G=vec2(0.);
  for(int i=0;i<72;i++){
    float f=float(i),r=pow(f/72.,1.6)*26.+1.,a=h1(vec2(f,3.))*6.2832;vec2 k=floor(vec2(cos(a),sin(a))*r+.5);float m=length(k);if(m<.5)continue;
    float A=.42*pow(m,-1.25),ph=6.2832*(dot(k,uv)+h1(vec2(f,9.)));
    float s=sin(ph),e=exp(s-1.);                         // peaked crests, flat troughs
    H+=A*(e*1.6-.75);G+=A*1.6*e*cos(ph)*k*6.2832;
  }
  vec2 w=uv+vec2(sin(uv.y*6.2832*2.+1.),cos(uv.x*6.2832*3.))*.018+vec2(sin(uv.y*6.2832*7.),sin(uv.x*6.2832*6.+2.))*.006;
  float l=1.-smoothstep(0.,.55,cell(w,9.,1.));l=max(l,.86*(1.-smoothstep(0.,.5,cell(w,21.,5.))));l=max(l,.7*(1.-smoothstep(0.,.5,cell(w,47.,11.))));
  o=vec4(H,G*.05,l);
}`;

// NOISE: r soft fbm, g distance to a speck, b white noise, a ridged fbm. Repeats.
export const noiseFS = `
uniform vec2 uSize; out vec4 o;
float h1(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float g(vec2 i,vec2 f,float n,float s){i=mod(i,n);float a=h1(i+s)*6.2832;return dot(vec2(cos(a),sin(a)),f);}
float grad(vec2 uv,float n,float s){vec2 p=uv*n,i=floor(p),f=p-i,u=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(g(i,f,n,s),g(i+vec2(1,0),f-vec2(1,0),n,s),u.x),mix(g(i+vec2(0,1),f-vec2(0,1),n,s),g(i+vec2(1),f-vec2(1),n,s),u.x),u.y);}
void main(){
  vec2 uv=gl_FragCoord.xy/uSize;float a=.6,s=0.,r=0.,n=4.;
  for(int i=0;i<6;i++){float v=grad(uv,n,float(i)*17.);s+=a*v;r+=a*(1.-abs(v)*2.6);a*=.52;n*=2.;}
  vec2 q=uv*24.,c=floor(q),f=fract(q);float d=9.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){vec2 e=vec2(i,j),k=mod(c+e,24.);d=min(d,length(e+vec2(h1(k),h1(k+7.7))-f)/(.4+.8*h1(k+3.1)));}
  o=vec4(s*.9+.5,clamp(d,0.,1.),h1(gl_FragCoord.xy+.5),clamp(r*.75,0.,1.));
}`;

// CAUSTIC: light through a moving surface, redrawn every frame. Repeats. (After joltz0r and Dave Hoskins.)
export const causticFS = `
uniform vec2 uSize; uniform float uT; out vec4 o;
void main(){
  vec2 p=gl_FragCoord.xy/uSize*6.28318-250.,i=p;float c=1.;
  for(int n=0;n<5;n++){float t=uT*.55*(1.-3.5/float(n+1));
    i=p+vec2(cos(t-i.x)+sin(t+i.y),sin(t-i.y)+cos(t+i.x));
    c+=1./length(vec2(p.x/(sin(i.x+t)/.005),p.y/(cos(i.y+t)/.005)));}
  c=1.17-pow(c/5.,1.4);o=vec4(vec3(clamp(pow(abs(c),8.),0.,1.)),1.);
}`;

// ───────── shared by every pass that knows about the scene ─────────
export const FRAME = `
uniform vec3 uCam,uRight,uUp,uFwd; uniform vec4 uLens; uniform vec2 uRes; uniform mat4 uVP; uniform float uT;
uniform vec4 uSea;    // height it stands to, how far off its face is, how far the top leans in, where the cove is centred
uniform vec4 uSea2;   // how sharply the cove closes, its width, foam on the face, how much ordinary weather is left
uniform vec4 uHand;   // the place on the face the king is pressing, how big, how hard
uniform vec4 uLight;  // sun's height, dusk, murk, exposure of what is inside
uniform vec3 uSun;
uniform sampler2D uWave,uNoise,uCaustic;
const float REST=-.17;                                    // still water, on this beach
float sq(float x){return x*x;}
float sandY(float z){return z>0.?z*.012:-1.3*(1.-exp(z*.032));}
float coveZ(float x){float q=(x-uSea.w)/uSea2.y;return uSea2.x*uSea2.y*(sqrt(1.+q*q)-1.);}
float faceZ(float x,float y){float v=clamp(y/max(uSea.x,.05),0.,1.3);return -uSea.y+coveZ(x)+uSea.z*uSea.x*v*v*v-uSea.x*.05*v;}
// Water light. depth is metres below the surface; tall water is a little clearer than it should be, or there would be nothing to see.
vec3 inkK(){return vec3(4.2,1.62,1.10)/(uSea.x*.62+9.);}
vec3 bodyLight(float depth){return exp(-inkK()*max(depth,0.))*vec3(.20,.64,.46);}
`;

export const SKY = `
vec3 sky(vec3 d,float clouds){
  float e=max(d.y,0.),s=max(dot(d,uSun),0.),az=max(dot(normalize(d.xz+1e-5),normalize(uSun.xz)),-1.)*.5+.5,dusk=uLight.y;
  vec3 low=mix(vec3(.46,.42,.50),vec3(1.25,.70,.30),pow(az,3.)),mid=mix(vec3(.30,.40,.50),vec3(.62,.66,.58),az*az),top=vec3(.055,.125,.235);
  low=mix(low,mix(vec3(.38,.27,.40),vec3(1.2,.42,.26),pow(az,2.)),dusk);mid=mix(mid,mix(vec3(.20,.20,.36),vec3(.74,.42,.42),az*az),dusk);top=mix(top,vec3(.045,.06,.16),dusk);
  vec3 c=mix(low,mid,smoothstep(0.,.20,e));c=mix(c,top,smoothstep(.08,.75,e));
  float glow=pow(s,7.)*.32+pow(s,60.)*.7+pow(s,600.)*2.2;
  if(clouds>0.){
    vec2 q=d.xz/(e+.10);
    float n=texture(uNoise,q*.035+uT*.0004).r+.55*(texture(uNoise,q*.11+vec2(.3,uT*.001)).r-.5)+.25*(texture(uNoise,q*.37).r-.5);
    float n2=texture(uNoise,q*vec2(.014,.05)+vec2(.7,.1)).r+.4*(texture(uNoise,q*vec2(.05,.17)+.4).r-.5);
    float a=smoothstep(.46-.10*smoothstep(.1,.6,e),.74,n)*smoothstep(.0,.10,e),b=smoothstep(.48,.80,n2)*smoothstep(.01,.12,e)*.8;
    float lit=smoothstep(.80,.48,n+.35*(texture(uNoise,q*.035+uT*.0004-uSun.xz*.012).r-.5));
    vec3 warm=mix(vec3(1.2,.74,.42),vec3(1.3,.42,.30),dusk),cool=mix(vec3(.20,.25,.33),vec3(.17,.14,.25),dusk);
    vec3 ca=mix(cool,warm*(.38+1.5*pow(s,5.)),lit*(.38+.62*pow(az,2.))*(1.-.40*smoothstep(.1,.9,e)));
    c=mix(c,mix(cool*1.5,warm,.35+.5*az)*(.55+.6*pow(s,3.)),b*.55*clouds);c=mix(c,ca,a*.86*clouds);glow*=1.-.72*a*clouds;
  }
  c+=glow*mix(vec3(1.25,.80,.42),vec3(1.4,.55,.28),dusk);
  return c;
}`;

// Light scattered towards the eye along a ray inside the water, plus whatever solid thing was drawn there.
const INSIDE = `
uniform float uAll;                                        // under water the light comes from everywhere
const vec3 LW=vec3(.10,.66,-.745);                         // towards the sun, once it has bent into the water
float shaft(vec3 p){                                       // bright and dark columns falling from the waves on top
  float up=(uSea.x-p.y)/LW.y;vec2 q=p.xz+LW.xz*up;float k=1./(16.+uSea.x*.55);
  float s=textureLod(uCaustic,q*k,3.2).r*1.35+textureLod(uCaustic,q*k*.31+.4,2.2).r*1.1;
  return mix(.62,s*2.1,exp(-up*.7/(uSea.x*.6+12.)));
}
vec3 inside(vec3 p,vec3 r,float len,vec4 thing,float dither,out float seen){
  float clear=1./(uSea.x*.55+13.)*uLight.z,hold=thing.a>0.?min(thing.a,len):len;
  vec3 ext=vec3(2.6,1.0,.92)*clear;
  float s=max(dot(r,normalize(vec3(uSun.x*.6,.44,-.9))),0.),phase=.16+1.25*pow(s,3.)+1.7*pow(s,16.);
  vec3 sum=vec3(0.),T=vec3(1.);float L=min(hold,3.2/clear);const int N=12;float t0=0.;
  for(int i=0;i<N;i++){
    float a=(float(i)+1.)/float(N),t1=L*a*a,t=mix(t0,t1,dither),dt=t1-t0;vec3 q=p+r*t;
    vec3 e=exp(-ext*dt),src=bodyLight(uSea.x-q.y)*(phase+uAll)*shaft(q);
    src+=vec3(.95,.62,.20)*exp(-inkK()*max(uSea.x-q.y,0.)*.75)*pow(s,10.)*1.1;
    sum+=T*src*(1.-e);T*=e;t0=t1;
  }
  seen=0.;
  if(thing.a>0.&&thing.a<len){vec3 F=exp(-ext*max(thing.a-L,0.))*T;sum+=thing.rgb*F;seen=F.y;}
  else sum+=T*bodyLight(uSea.x-(p.y+r.y*L))*(phase+uAll)*.7;
  return sum*uLight.w;
}`;

// ───────── the picture: sky, sand and water ─────────
export const seaFS = FRAME + SKY + INSIDE + `
uniform sampler2D uThings,uLast,uKing; uniform mat4 uLastVP; uniform float uDither,uUnder,uWet,uQuiet; uniform vec2 uZ;
out vec4 o;
float px;                                                  // size of a pixel, a metre away
vec4 wave(vec2 p,float size,float t){return textureLod(uWave,p/size,max(0.,log2(px*t*512./size)));}

// ── height of the sea when nobody is holding it ──
float swell(vec2 q,out float foam){
  float off=-q.y,n=textureLod(uNoise,q*vec2(.012,.006)+.2,1.).r-.5,n2=textureLod(uNoise,vec2(q.x*.045,uT*.013),1.).r-.5;
  float near=smoothstep(60.,8.,off);
  float ph=(off+n*16.)*.52+uT*.80,s=.5+.5*sin(ph),c=mix(s*s,pow(s,5.),near);
  float A=.52*smoothstep(3.6,11.,off)*(1.-.55*smoothstep(20.,90.,off))*(.55+1.2*(n2+.35));
  float run=(sin(uT*.40+n2*5.)*.5+n2*1.3)*.075*smoothstep(12.,3.,off);
  foam=smoothstep(.52,.9,c)*smoothstep(15.,8.,off)*smoothstep(3.,5.,off)*(.5+n2);
  foam=max(foam,.55*pow(.5+.5*sin(ph-1.1),2.)*smoothstep(15.,6.,off));
  return (c*A+run)*uSea2.w;
}
float topY(vec2 q,float t){
  float f,big=min(1.,uSea.x*.06),h=REST+uSea.x+(uSea2.w>.01?swell(q,f):0.);
  h+=wave(q+vec2(uT*.7,uT*.9),23.,t).r*(.05*uSea2.w*smoothstep(2.,12.,-q.y)+big*.8);if(big>.02)h+=big*1.1*wave(q-vec2(uT*2.,0.),71.,t).r;
  return h;
}
float dent(vec2 q){vec2 a=(q-uHand.xy)/uHand.z;return uHand.w*exp(-dot(a,a));}
// White water: heaps of it, tumbling. q is a place on the face.
float billow(vec2 q){float L=clamp(uSea.x*.55,1.6,34.);q=q/L;q.y+=uT*.55;return .58*textureLod(uNoise,q*.22,0.).a+.30*textureLod(uNoise,q*.61+vec2(.3,uT*.10),0.).a+.16*textureLod(uNoise,q*1.7+vec2(0.,uT*.22),0.).r;}
float faceD(vec2 q,float t){
  float k=min(1.,uSea.x*.07);vec2 u=vec2(q.x,q.y-uT*1.6);
  return k*(1.7*wave(u+vec2(uT*.6,0.),61.,t).r+.75*wave(u.yx*vec2(.8,1.)-vec2(0.,uT*.8),19.,t).r)+min(1.,uSea.x*.3)*.10*wave(u,5.3,t).r-dent(q)+(uSea2.z>.01?uSea2.z*uSea2.z*min(uSea.x*.16,5.)*(billow(q)-.25):0.);
}
float F(vec3 p,float t){
  float a=uSea.x>6.&&p.y<uSea.x*.96-4.2?-99.:p.y-topY(p.xz,t);if(uSea.x<.02)return a;
  float b=p.z-faceZ(p.x,p.y)-faceD(p.xy,t);if(a<-98.)return b;
  float r=clamp(uSea.x*.4,.02,2.4),h=max(r-abs(a-b),0.)/r;
  return max(a,b)+h*h*r*.25;
}
float march(vec3 ro,vec3 rd,float tmax){
  float cap=REST+uSea.x+.9*uSea2.w+uSea.x*.03,t=0.,steep=1.+uSea.z*1.6;
  if(ro.y>cap){if(rd.y>=0.)return -1.;t=(cap-ro.y)/rd.y;}
  if(uSea.x>2.){float m=3.+uHand.w*.2+uSea2.z*5.;for(int i=0;i<12;i++){vec3 p=ro+rd*t;float f=p.z-faceZ(p.x,p.y)-m;if(f<.4)break;t+=f*.92/steep;}}   // most of the way there without reading a texture
  for(int i=0;i<56;i++){
    vec3 p=ro+rd*t;if(t>tmax)return -1.;if(p.y>cap+.5&&rd.y>0.)return -1.;
    float f=F(p,t);if(f<.0012*t+.001)return t;
    t+=max(f*.78/steep,.003*t);
  }
  return t;
}

vec3 project(vec3 p,mat4 m){vec4 q=m*vec4(p,1.);return vec3(q.xy/q.w*.5+.5,q.w);}

// What a wet beach would see in this direction. Uses the last frame where it can.
vec3 mirror(vec3 p,vec3 r,float rough){
  vec3 far;float hit=0.;
  if(uSea.x>.3){float t=max(0.,(p.z-faceZ(p.x,p.y))/max(-r.z,.05));for(int i=0;i<4;i++){vec3 q=p+r*t;t+=(q.z-faceZ(q.x,q.y))/max(-r.z+.1,.12);}
    vec3 q=p+r*max(t,0.);hit=smoothstep(uSea.x+1.,uSea.x-1.,q.y)*step(r.z,-.02);
    float s=max(dot(r,uSun),0.);
    far=mix(sky(r,1.),bodyLight(uSea.x-q.y)*(.35+1.2*pow(s,3.))*uLight.w,hit);
    p=q;}
  else{far=sky(r,1.);p+=r*400.;}
  vec3 u=project(p,uLastVP);vec2 e=smoothstep(vec2(0.),vec2(.06),u.xy)*smoothstep(vec2(1.),vec2(.94),u.xy);
  return u.z>0.?mix(far,min(texture(uLast,u.xy).rgb,vec3(6.)),e.x*e.y*.9):far;
}

vec3 sandColour(vec3 p,vec3 rd,float t,float damp){
  vec2 q=p.xz;float far=exp(-px*t*9.);
  // ripples left by the last tide, running along the shore, broken by noise
  float n=texture(uNoise,q*.021).r,n1=texture(uNoise,q*.13).r,n2=texture(uNoise,q*.9).r,n3=texture(uNoise,q*4.3+.2).r,near=exp(-t*.10);
  float ph=q.y*7.+n*40.+n1*9.,rip=sin(ph)*far*smoothstep(-1.,-9.,q.y)*smoothstep(.35,.6,n1+.1);
  float dry=smoothstep(2.,14.,q.y+n*9.-4.)*(1.-uWet)*(1.-damp);
  float pool=smoothstep(.50,.44,n+.10*(n1-.5))*(1.-dry)*smoothstep(3.,-2.,q.y);
  vec3 g=normalize(vec3((texture(uNoise,q*.9+.004).r-n2)*2.*far+(n1-.5)*.12,1.,cos(ph)*.17*far*smoothstep(-1.,-9.,q.y)*smoothstep(.35,.6,n1+.1)+(n2-.5)*.25*far));
  g=normalize(g+vec3(n3-.5,0.,texture(uNoise,q*4.3+.7).r-.5)*.55*near);
  g=normalize(mix(g,vec3(wave(q+uT*.05,1.7,t).gb*.006,1.).xzy,pool));
  vec3 base=mix(vec3(.115,.088,.066),vec3(.30,.235,.165),dry)*(.72+.5*n1+.45*(n2-.5)+1.1*(n3-.5)*near+.10*rip);
  // shells and bits: one per cell, some cells
  vec2 c=floor(q*3.1),f=fract(q*3.1)-.5,h=vec2(texelFetch(uNoise,ivec2(mod(c,256.)),0).b,texelFetch(uNoise,ivec2(mod(c+91.,256.)),0).b);
  float bit=smoothstep(.085,.05,length(f-(h-.5)*.6)*(1.+h.x))*step(.82,h.y)*far;base=mix(base,mix(vec3(.50,.44,.38),vec3(.10,.09,.09),step(.5,h.x)),bit*.8);
  vec3 amb=mix(vec3(.62,.62,.66),vec3(.20,.42,.42),min(1.,uSea.x*.03))*(.55+.25*uLight.y);
  vec3 r=reflect(rd,g);r.y=abs(r.y)+.01;r=normalize(r);
  float sunUp=1.-smoothstep(-.02,.05,uSea.x/max(uSea.y+8.,1.)-uSun.y);
  vec3 c0=base*(amb+vec3(1.5,.95,.5)*max(dot(g,uSun),0.)*1.6*sunUp);
  float Fr=.03+.97*pow(1.-max(dot(-rd,g),0.),5.);
  float gloss=mix(mix(.62,.16,dry),1.,pool);
  vec3 m=mirror(p,r,1.-gloss);
  return mix(c0,m,clamp(Fr*gloss+.05*gloss,0.,1.));
}

vec3 foamLight(vec3 n,float depth,float thin,float heap){
  float s=max(dot(n,normalize(vec3(.1,.5,.85))),0.),tall=min(1.,uSea.x*.05);
  vec3 back=mix(vec3(1.25,.86,.46),vec3(1.2,.52,.36),uLight.y)*thin;
  vec3 day=mix(vec3(.52,.60,.64),vec3(.50,.42,.55),uLight.y)*(.50+.60*s)*mix(1.,.62+.38*exp(-depth*2./(uSea.x+6.)),tall)*(1.25+.7*uSea2.z);
  return mix(day,day*vec3(.22,.46,.52)+bodyLight(depth)*.45,heap)+back;
}

void main(){
  vec2 uv=gl_FragCoord.xy/uRes,n2=uv*2.-1.;
  vec3 rd=normalize(uFwd+uRight*(n2.x*uLens.x+uLens.z)+uUp*(n2.y*uLens.y+uLens.w)),ro=uCam;
  px=uLens.y*2./uRes.y;
  float dith=fract(texelFetch(uNoise,ivec2(gl_FragCoord.xy)&255,0).b+uDither);
  float tS=1e9;                                            // the beach
  if(rd.y<-.0005){tS=(sandY(ro.z)-ro.y)/rd.y;for(int i=0;i<4;i++){float z=ro.z+rd.z*tS;tS=(sandY(max(z,-400.))-ro.y)/rd.y;}if(tS<0.)tS=1e9;}
  vec3 col;float dist=4000.;

  if(uUnder>.5){
    // ── the camera is in it ──
    float up=(uSea.x+REST-ro.y)/max(rd.y,1e-3),len=min(tS,240.);if(rd.y>0.)len=min(len,up);
    vec4 th=texture(uThings,uv+vec2(wave(uv*40.+uT*2.,30.,1.).gb)*.0007);
    float seen;col=inside(ro,rd,len,th,dith,seen);
    float clear=1./(uSea.x*.55+13.)*uLight.z;vec3 T=exp(-vec3(2.6,1.,.92)*clear*len);
    if(th.a<=0.||th.a>=len){
      if(rd.y>0.&&len==up){vec3 p=ro+rd*up;vec2 g=wave(p.xz+uT,19.,up).gb*.10+wave(p.xz-uT*.7,6.,up).gb*.06;
        float win=smoothstep(.60,.72,rd.y+dot(g,vec2(.6)));col+=T*mix(vec3(.02,.12,.12),vec3(.75,.95,.80)*1.6,win);}
      else if(tS<240.){vec3 p=ro+rd*tS;float c=texture(uCaustic,p.xz*.11).r;
        col+=T*(vec3(.30,.28,.21)*(.35+texture(uNoise,p.xz*.2).r*.6))*bodyLight(uSea.x)*2.*(.5+2.2*c)*uLight.w;}
      dist=min(len,200.);
    } else dist=th.a;
    o=vec4(col,dist);gl_FragDepth=1.;return;
  }

  float tW=march(ro,rd,min(tS+.4,240.));
  if(tW<0.&&rd.y<-.0005&&uSea.x<ro.y){float t=(REST+uSea.x-ro.y)/rd.y;vec3 p=ro+rd*t;if(t<tS&&t>=230.&&p.z<faceZ(p.x,p.y))tW=t;}
  if(tW>0.&&tW<tS){
    vec3 p=ro+rd*tW;float e=max(.02,px*tW*1.5);dist=tW;
    vec2 k=vec2(1,-1);
    vec3 N=normalize(k.xyy*F(p+k.xyy*e,tW)+k.yyx*F(p+k.yyx*e,tW)+k.yxy*F(p+k.yxy*e,tW)+k.xxx*F(p+k.xxx*e,tW));
    float wall=smoothstep(.75,.35,N.y)*step(.05,uSea.x),depth=REST+uSea.x-p.y,big=min(1.,uSea.x*.06);
    // finer ripples than the march can feel
    vec2 a=vec2(p.x,p.y-uT*1.1),b=p.xz+vec2(uT*.35,uT*.5);
    vec2 gw=wave(a,7.1,tW).gb*.055+wave(a.yx*vec2(1.,.6)+uT*.4,2.3,tW).gb*.030+wave(a+uT*.3,.71,tW).gb*.012;
    vec2 gt=wave(b,5.7,tW).gb*.060+wave(b.yx-uT*.3,1.9,tW).gb*.045+wave(b*1.1+uT*.2,.63,tW).gb*.022;
    vec3 n=normalize(N-mix(vec3(gt.x,0.,gt.y)*.9,vec3(gw,0.)*.75,wall));
    if(dot(n,-rd)<.02)n=normalize(n-rd*(.02-dot(n,rd)));
    float fr=.02+.98*pow(1.-max(dot(n,-rd),0.),5.);
    vec3 r=reflect(rd,n),ref;
    if(wall>.5){ref=r.y>0.?sky(r,0.)*.62:vec3(.05,.055,.055);}
    else{r.y=abs(r.y);ref=sky(r,1.);
      // the sun, broken up on the water
      float far=smoothstep(4.,120.,tW);vec3 h=normalize(uSun-rd);float sp=max(dot(normalize(n+vec3(0.,far*.35,0.)),h),0.);
      ref+=vec3(1.6,1.0,.5)*(pow(sp,mix(900.,160.,far))*mix(26.,7.,far))*(1.-uLight.y*.25);}
    vec3 q=refract(rd,n,1./1.333);
    vec2 bend=vec2(dot(n-N,uRight),dot(n-N,uUp));
    vec4 th=uSea.x>.6?texture(uThings,clamp(uv-bend*.055,.001,.999)):vec4(0.);
    float floorT=q.y<-.001?(sandY(p.z)-p.y)/q.y:1e3,seen;
    vec3 body;
    if(uSea.x<.6&&wall<.5){                                 // ordinary shallow sea
      float d=max(p.y-sandY(p.z),0.);
      vec3 T=exp(-vec3(1.9,.62,.55)*d*(1.+2.*(1.-max(-q.y,0.))));
      vec3 bed=vec3(.24,.185,.125)*(.5+.9*texture(uCaustic,p.xz*.16).r)*vec3(1.,.92,.8);
      float thru=pow(max(dot(rd,vec3(uSun.x,0.,uSun.z)),0.),4.)*smoothstep(.10,.55,p.y-REST)*smoothstep(40.,4.,tW);
      body=bed*T+vec3(.02,.115,.115)*(1.-T)+vec3(.12,.50,.34)*thru*1.3;
    } else {
      body=inside(p,q,floorT,th,dith,seen);
      if(floorT<200.&&seen==0.){float clear=1./(uSea.x*.55+13.)*uLight.z;vec3 s=p+q*floorT;float c=textureLod(uCaustic,s.xz*.1,1.).r;body+=exp(-vec3(2.6,1.,.92)*clear*floorT)*vec3(.24,.21,.15)*bodyLight(uSea.x)*(.7+2.*c);}
      // the thin lip at the top lets the sun straight through
      float lip=exp(-max(depth,0.)/(.35+uSea.x*.028));body+=lip*wall*vec3(.62,.86,.36)*(.45+.9*pow(max(dot(normalize(vec3(rd.x,0.,rd.z)),normalize(vec3(uSun.x,0.,uSun.z))),0.),6.))*mix(1.,.5,uLight.y);
    }
    col=mix(body,ref,fr*mix(1.,.8,wall));
    // foam
    float fs;swell(p.xz,fs);
    float lace=wave(p.xz+vec2(0.,-uT*.25),3.6,tW).a,streak=wave(vec2(p.x+.8*wave(a,19.,tW).r,p.y*.22-uT*.35),8.,tW).a*.8+.35*wave(a,2.6,tW).a;
    float top=fs*uSea2.w*.8;
    float edge=smoothstep(.10,.0,p.y-sandY(p.z))*uSea2.w*.55*smoothstep(-30.,-6.,p.z);
    float cover=mix(max(top,edge),0.,wall);
    float crest=exp(-max(depth,0.)/(.25+uSea.x*.022))*.62*smoothstep(.15,1.5,uSea.x),foot=exp(-max(p.y-sandY(p.z),0.)/min(.12+uSea.x*.018,.42)*(1.-.45*uQuiet))*.78;
    float cw=max(max(crest,foot),.27*(1.-uQuiet)*mix(1.,.45,min(1.,uSea.x*.025))*smoothstep(.54,.76,texture(uNoise,p.xy*vec2(.013,.006)+vec2(0.,-uT*.004)).r))*smoothstep(.0,.15,uSea.x);
    cover=mix(cover,cw,wall);float bl=billow(p.xy);float ends=max(exp(-max(depth,0.)/(uSea.x*.10+.4)),exp(-max(p.y,0.)/(uSea.x*.05+.5)));cover=max(cover,(.35+1.1*bl)*smoothstep(1.-uSea2.z*1.1,1.25-uSea2.z*.9,max(ends,uSea2.z*uSea2.z*uSea2.z)));
    float la=mix(lace,streak,wall),f=smoothstep(1.-cover*1.15,1.35-cover*1.15,la+.12*cover);
    f*=mix(1.,.80,wall);
    float thin=mix(.25*pow(max(dot(rd,uSun),0.),2.),exp(-max(depth,0.)/(.8+uSea.x*.07))*.9,wall);
    float heap=mix(.35*(1.-smoothstep(.2,.8,texture(uNoise,p.xy*.21+p.zx*.17).r)),smoothstep(.62,.36,bl),min(1.,uSea2.z*2.));
    col=mix(col,foamLight(n,depth,thin,heap),clamp(f,0.,1.));
  } else if(tS<1e8){
    vec3 p=ro+rd*tS;dist=tS;
    col=sandColour(p,rd,tS,smoothstep(1.4,.2,p.z+4.));
    vec4 k=tS<120.?texture(uKing,uv+vec2(wave(p.xz,1.3,tS).gb*.0006)):vec4(0.);
    col=mix(col,k.rgb,k.a*.55);
  } else col=sky(rd,1.);
  // haze over distance
  float hz=1.-exp(-max(dist-30.,0.)*.0016);if(dist<3999.)col=mix(col,sky(normalize(vec3(rd.x,.03,rd.z)),0.)*mix(1.,.12,min(1.,uSea.x*.02)),hz*mix(.8,.35,min(1.,uSea.x*.02)));
  o=vec4(max(col,0.),dist);
  float zc=dot(rd,uFwd)*dist;gl_FragDepth=clamp((uZ.y+uZ.x/zc)*.5+.5,0.,1.);
}`;
