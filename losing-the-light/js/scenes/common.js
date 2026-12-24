// What every scene starts from. A scene is a function picture() that says, for a point of the picture, which colour is there, which way a painter
// would pull the brush, how much detail the place deserves, and how much its colours may vary from stroke to stroke.
// p.y goes from -1 (bottom) to 1 (top) on a wide screen. uLight is the light, in the same units.
export const COMMON = `
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uGrain; uniform vec2 uRes; uniform vec2 uLight; uniform float uT,uZoom,uSeed;
layout(location=0) out vec4 oSee; layout(location=1) out vec4 oWay;
#define sat(x) clamp(x,0.,1.)
#define ss smoothstep
const float PI=3.14159265;
// The direction a surface faces at q. F gives the distance from X. A loop, because writing map() out four times makes the shader slow to build.
#define FACING(n,q,h,F) { vec3 X; n=vec3(0); for(int k_=0;k_<4;k_++){ vec3 e_=.5773*(2.*vec3(((k_+3)>>1)&1,(k_>>1)&1,k_&1)-1.); X=(q)+e_*(h); n+=e_*(F); } n=normalize(n); }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,s,-s,c); }
vec4 cell(vec2 i){ return texelFetch(uGrain,ivec2(i)&255,0); }                // four random numbers for a whole-number place
float N(vec2 x){ vec2 i=floor(x),f=x-i; f=f*f*(3.-2.*f); return textureLod(uGrain,(i+f+.5)/256.,0.).r; }
vec4 N4(vec2 x){ vec2 i=floor(x),f=x-i; f=f*f*(3.-2.*f); return textureLod(uGrain,(i+f+.5)/256.,0.); }
float N(vec3 x){ vec3 i=floor(x),f=x-i; f=f*f*(3.-2.*f); vec2 q=textureLod(uGrain,(i.xy+vec2(37,239)*i.z+f.xy+.5)/256.,0.).rg; return mix(q.x,q.y,f.z); }
float fbm(vec2 p){ float a=.5,s=0.; for(int n=0;n<5;n++){ s+=a*N(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
float fbm3(vec2 p){ float a=.55,s=0.; for(int n=0;n<3;n++){ s+=a*N(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
float box(vec3 p,vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }
float box(vec2 p,vec2 b){ vec2 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,q.y),0.); }
float egg(vec3 p,vec3 r){ float k=length(p/r); return k*(k-1.)/length(p/(r*r)); }
float stick(vec3 p,vec3 a,vec3 b,float r){ vec3 q=p-a,d=b-a; return length(q-d*sat(dot(q,d)/dot(d,d)))-r; }
float stick(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*sat(dot(q,d)/dot(d,d))); }
// Big painter's stars. x is the light, more for the middle than for the ring around it. size is the number of cells to a unit.
float stars(vec2 p,float size,float share,float seed){ vec2 g=p*size,i=floor(g); vec4 r=cell(i+seed); float d=length(g-i-.34-.32*r.xy); return step(share,r.z)*(ss(.17,.06,d*(1.5-r.w*.6))+.13*ss(.33,.12,d)); }
// Follows a ray to the first surface, then finds which way the surface faces, how open the air in front of it is, and how much of the light gets there.
// All of that in one loop, so that map() is written out once. Four times, and the shader takes long enough to build to make the picture hitch.
// Behind it all there may be a flat floor (material 9) at a known distance.
struct Hit { float t,m,open,lit; vec3 q,n,v; float d; };                     // m: material, -1 for nothing. v, d: direction and distance of the light
vec3 floorFaces=vec3(0,1,0);
#define LOOK(H,FROM,RD,T0,FAR,FLOOR,STEPS,EPS,STRIDE,AIR,LIGHT,SOFT,LEAST,MOST,MAP) { H=Hit(T0,-1.,1.,1.,vec3(0),vec3(0),vec3(0,1,0),1.); int part=0; float a_=0.; for(int i_=0;i_<STEPS+44;i_++){ \
  vec3 X,e_=vec3(0); if(part==0) X=(FROM)+(RD)*H.t; else if(part<5){ int k_=part-1; e_=.5773*(2.*vec3(((k_+3)>>1)&1,(k_>>1)&1,k_&1)-1.); X=H.q+e_*EPS*1.4*H.t; } else if(part==5) X=H.q+H.n*AIR; else X=H.q+H.n*LEAST*.7+H.v*a_; \
  vec2 m_=MAP; \
  if(part==0){ if(H.t>FLOOR){ H.t=FLOOR; H.q=(FROM)+(RD)*H.t; H.n=floorFaces; H.m=9.; part=5; } else if(m_.x<EPS*H.t||i_>=STEPS){ H.m=m_.y; H.q=(FROM)+(RD)*H.t; part=1; } else { H.t+=m_.x*STRIDE; if(H.t>FAR&&FLOOR>FAR) break; } } \
  else if(part<5){ H.n+=e_*m_.x; if(++part==5) H.n=normalize(H.n); } \
  else if(part==5){ H.open=sat(m_.x/AIR); part=6; vec3 q=H.q; H.v=LIGHT; H.d=length(H.v); H.v/=H.d; a_=LEAST*2.; if(dot(H.n,H.v)<-.12){ H.lit=0.; break; } } \
  else { H.lit=min(H.lit,SOFT*m_.x/a_); a_+=clamp(m_.x,LEAST,MOST); if(H.lit<.01||a_>H.d) break; } } H.lit=ss(0.,1.,sat(H.lit)); }
// Things dropped on the ground, one in some of the squares: fallen leaves, poppies. Gives 1 on one of them.
float litter(vec2 g,float share,float seed){ vec2 i=floor(g); vec4 r=cell(i+seed); vec2 q=rot(r.w*6.28)*(g-i-.3-.4*r.xy); return step(r.z,share)*step(length(q*vec2(1.,1.7)),.29); }
vec3 warm(float x){ return vec3(1.,.32+.45*x,.06+.5*x*x); }                  // the colours of a flame, x from 0 to 1
struct Paint { vec3 c; vec2 way; float fine, vary, hold; };                  // hold: 0 to 1, how sure the painter is about the direction
void picture(vec2 p,inout Paint o);
void main(){
  vec2 p=(gl_FragCoord.xy*2.-uRes)/uRes.y*uZoom; Paint o=Paint(vec3(0),vec2(1,0),0.,.5,1.); picture(p,o);
  vec3 c=pow(1.-exp(-max(o.c,0.)*1.35),vec3(1./2.2)); c=mix(c,c*c*(3.-2.*c),.4); c=max(mix(vec3(dot(c,vec3(.3,.55,.15))),c,1.14),0.); oSee=vec4(c,1);
  vec2 d=o.way/(length(o.way)+1e-5); oWay=vec4(vec2(d.x*d.x-d.y*d.y,2.*d.x*d.y)*o.hold*.5+.5,sat(o.fine),sat(o.vary));
}`;
