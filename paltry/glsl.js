// Shared GLSL: the room, its lights, and the one analytic environment every shiny thing reflects.

const PORTAL_Z = -21.4;

const NOISE = `
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+17.; a*=.5; } return s; }
`;

/** Uniforms describing the current look's room; see `Scene.room()`. */
const ROOM = NOISE + `
uniform vec3 uCore,uEdge,uWall,uAmb,uKeyCol,uFloorCol;
uniform float uOpen,uHouse,uTime;   // portal gape, house lights, seconds
uniform vec3 uEye;
const float PZ=${PORTAL_Z.toFixed(2)};
const vec2 PC=vec2(0.,2.12); const vec2 PR=vec2(2.05,2.75);

float eggF(vec2 p){ p=(p-PC)/PR; return length(vec2(p.x/(1.-.15*p.y),p.y)); }
float zig(float x){ return .34*(abs(fract(x*.83+.13)-.5)-.25)*2.+.22*(abs(fract(x*1.91+.4)-.5)-.25)*2.+.09*(abs(fract(x*4.7)-.5)-.25)*2.; }

/** Radiance of the hatching egg at wall point p; soft widens every edge (for rough reflections). */
vec3 portal(vec2 p,float soft){
  float f=eggF(p), w=.004+soft;
  float inside=smoothstep(1.+w*.6,1.-w*.6,f);
  float gap=uOpen*uOpen*3.4+uOpen*.02, y=p.y-PC.y+.25-zig(p.x);
  inside*=smoothstep(gap+w*1.5,gap-w*1.5,abs(y))*smoothstep(0.,.02,uOpen)*mix(1.,.35,smoothstep(0.,2.,soft));
  vec3 c=mix(uCore,uEdge,smoothstep(.12,1.02,f+.12*(p.y-PC.y)/PR.y));
  return c*inside;
}
float strips(vec2 q,float w){
  float d=abs(abs(q.x)-2.5)-.13, pane=smoothstep(.5+w,.44-w,abs(fract(q.y*.45)-.5));
  return smoothstep(w,-w,d)*mix(pane,.8,min(w*2.,1.))*smoothstep(-23.,-20.,q.y)*smoothstep(9.,7.,q.y)*(.26/(.26+w));
}
float gSoft=0.; // extra blur on the lamps; the floor sets it, being worse polished than the clothes
/** What a surface at P sees along R. */
vec3 env(vec3 P,vec3 R,float rough){
  vec3 c=uAmb*(.16+.5*smoothstep(-.2,.9,R.y))+uWall*.25*smoothstep(.2,-.9,R.z);
  float dim=1.;
  if(R.y<0.){ float t=min(-P.y/min(R.y,-1e-3),14.); P+=R*t; R.y=-R.y; dim=.32; c=uAmb*.1+uFloorCol*.25; rough=min(rough+.12,1.); }
  { // the house: rows of dim eggs up both sides, and the bounce off them
    float t=(4.2*sign(R.x)-P.x)/(abs(R.x)<.02?.02*sign(R.x+1e-5):R.x); vec3 q=P+R*min(t,40.); float w=rough*rough*t*1.2+.03;
    float h=smoothstep(-.4-w,.5,q.y)*smoothstep(3.6+w,2.2,q.y)*smoothstep(8.,5.,q.z)*exp(-t*.05);
    vec2 k=(fract(vec2(q.z/.43,q.y/.36))-.5)*vec2(.43,.36); float e=smoothstep(.17+w,.17-w,length(k))/(1.+w*7.); e*=.45+.9*hash(floor(vec2(q.z/.43,q.y/.36)));
    c+=(uKeyCol*vec3(.62,.50,.42)*uHouse*.42+uAmb*1.2)*h*mix(e,.34,smoothstep(.05,.3,w))*dim;
    c+=uKeyCol*uHouse*.62*exp(-(R.y-.38)*(R.y-.38)*6.8)*smoothstep(-.2,.9,R.z)*dim; // front fill
  }
  if(R.z<-.01&&P.z>PZ){ float t=(PZ-P.z)/R.z; vec2 q=(P+R*t).xy; if(q.y>-.2) c+=portal(q,rough*rough*t*.7+rough*.12+gSoft*.14)*dim; }
  if(R.y>.02){ float t=(6.4-P.y)/R.y; vec2 q=(P+R*t).xz; c+=uKeyCol*strips(q,rough*rough*t*.6+.01+gSoft)*9.*dim; }
  if(R.z>.02&&P.z<9.){ // lamp bank behind the photographers
    float t=(9.5-P.z)/R.z; vec2 q=(P+R*t).xy-vec2(0.,4.6); float w=rough*rough*t*.8+.02;
    vec2 g=abs(q)-vec2(3.2,.9); float box=smoothstep(w,-w,max(g.x,g.y));
    vec2 k=(fract(q/vec2(.8,.6))-.5)*vec2(.8,.6); float dots=smoothstep(.2+w,.2-w,length(k))/(1.+w*6.);
    c+=uKeyCol*box*mix(dots*17.,2.6,smoothstep(.1,.5,w))*dim*uHouse;
  }
  return c;
}
/** Diffuse light from the portal and the overhead strips. */
vec3 glow(vec3 P,vec3 N){
  float dz=max(P.z-PZ,.4); vec3 L=vec3(clamp(P.x*.5,-1.6,1.6)-P.x,clamp(P.y*.6+.8,.3,4.2)-P.y,-dz); float d2=dot(L,L); L/=sqrt(d2);
  float a=22.*uOpen*uOpen;
  vec3 e=mix(uCore,uEdge,.35)*a*max(dot(N,L)*.92+.08,0.)*max(-L.z,0.)/(3.14*(d2+3.));
  e+=uKeyCol*(.07+.17*max(N.y,0.)+.1*abs(N.x))*uHouse;
  e+=uAmb*(.34+.26*N.y);
  return e;
}
/** Haze between the eye and a point: single scattering from the portal, closed form. */
vec3 haze(vec3 ro,vec3 rd,float D){
  vec3 q=ro-vec3(PC.x,PC.y,PZ+.6); float b=dot(rd,q), c=dot(q,q)+1.6, s=inversesqrt(max(c-b*b,.05));
  float l=s*(atan((D+b)*s)-atan(b*s));
  return mix(uCore,uEdge,.6)*l*.026*uOpen*uOpen+uAmb*.0022*min(D,40.);
}
vec3 fogged(vec3 c,vec3 P){
  vec3 d=P-uEye; float D=length(d);
  c=min(max(c,vec3(0)),vec3(80.)); // also stops a stray NaN from reaching the bloom
  return mix(uAmb*.12,c,exp(-D*.011))+haze(uEye,d/D,D);
}
`;

const LIGHTS = `
uniform vec3 uKeyPos,uFlashPos,uFlashCol;
uniform mat4 uKeyVP,uFlashVP;
uniform sampler2DShadow uKeyMap,uFlashMap;
uniform vec4 uPops[4]; // audience flashes: position, strength
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float shadowAt(sampler2DShadow m,mat4 vp,vec3 P,float r){
  vec4 h=vp*vec4(P,1.); vec3 q=h.xyz/h.w*.5+.5;
  if(q.x<.01||q.y<.01||q.x>.99||q.y>.99||q.z>1.) return 1.;
  float a=ign(gl_FragCoord.xy)*6.283, s=0.;
  for(int i=0;i<8;i++){ float t=a+float(i)*2.39996, k=sqrt((float(i)+.5)/8.)*r; s+=texture(m,vec3(q.xy+vec2(cos(t),sin(t))*k,q.z-.0012)); }
  return s*.125;
}
float keyCone(vec3 P){ return smoothstep(2.4,.7,abs(P.x))*.85+.15; }
`;

/** GGX, in the usual cheap form. */
const BRDF = `
float D_ggx(float nh,float a){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(3.1416*d*d); }
vec3 spec(vec3 N,vec3 V,vec3 L,float rough,vec3 F0){
  vec3 H=normalize(V+L); float nl=clamp(dot(N,L),0.,1.),nv=clamp(dot(N,V),.03,1.),nh=clamp(dot(N,H),0.,1.),vh=clamp(dot(V,H),0.,1.);
  float a=max(rough*rough,.004),k=a*.5; float G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.);
  return (F0+(1.-F0)*pow(1.-vh,5.))*D_ggx(nh,a)*G*nl;
}
vec3 fres(vec3 F0,float nv,float rough){ return F0+(max(vec3(1.-rough),F0)-F0)*pow(clamp(1.-nv,0.,1.),5.); }
`;
