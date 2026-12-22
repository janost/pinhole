/* GLSL for the clay renderer. Everything solid is a signed distance field built from a
   short list of primitives per figure ("group"), marched inside that group's bounding box
   and written to a small G-buffer. Lighting, bounce light and lens blur happen afterwards. */
'use strict';
const MAXP = 56;                       // primitives per group
const HEAD = 12;                       // vec4s of group header: 5 of settings, 7 bounding spheres (one per 8 primitives)
const GLSL = {};

GLSL.common = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;

// Group block, primitive distances, field evaluation
GLSL.field = `
layout(std140) uniform G { vec4 H[${HEAD}]; vec4 D[${MAXP * 5}]; };
uvec2 live; // bit set of the primitives this ray can touch
// Visit them in the same order on every pixel: neighbouring rays then run the same code together
#define EACH(i) for(int c=0;c*8<int(H[0].w);c++){ uint m=((c<4?live.x:live.y)>>uint((c&3)*8))&255u; if(m!=0u){ for(int j=0;j<8;j++){ if((m&(1u<<uint(j)))!=0u){ int i=c*8+j;
#define DONE }}}}
vec3 qinv(vec4 q, vec3 v){ vec3 t = 2.*cross(v,q.xyz); return v + q.w*t - cross(q.xyz,t); }
vec3 qrot(vec4 q, vec3 v){ vec3 t = 2.*cross(q.xyz,v); return v + q.w*t + cross(q.xyz,t); }
vec2 lids(float open){ return vec2(mix(-.38,1.15,open), -mix(.38,.95,open)); }
float prim(int i, vec3 p){
  int o = i*5; vec4 A = D[o], B = D[o+1]; int ty = int(D[o+3].z)&7;
  if(ty==0){
    vec3 pa = p-A.xyz, ba = B.xyz-A.xyz;
    float h = clamp(dot(pa,ba)/max(dot(ba,ba),1e-8),0.,1.);
    return length(pa-ba*h)-mix(A.w,B.w,h);
  }
  vec3 q = qinv(D[o+2], p-A.xyz);
  if(ty==1){
    float k0 = length(q/B.xyz), k1 = length(q/(B.xyz*B.xyz))+1e-6;
    return k0*(k0-1.)/k1;
  }
  if(ty==2){
    vec3 e = abs(q)-B.xyz+A.w;
    return length(max(e,0.))+min(max(e.x,max(e.y,e.z)),0.)-A.w;
  }
  if(ty==3){
    vec2 e = vec2(length(q.xz),q.y); float h=B.y-A.w, r1=B.x-A.w, r2=B.z-A.w;
    vec2 k1=vec2(r2,h), k2=vec2(r2-r1,2.*h);
    vec2 ca=vec2(e.x-min(e.x,(e.y<0.)?r1:r2),abs(e.y)-h);
    vec2 cb=e-k1+k2*clamp(dot(k1-e,k2)/dot(k2,k2),0.,1.);
    float s=(cb.x<0.&&ca.y<0.)?-1.:1.;
    return s*sqrt(min(dot(ca,ca),dot(cb,cb)))-A.w;
  }
  if(ty==4) return length(vec2(length(q.xz)-B.x,q.y))-B.y;
  // eye: a ball with two clay lids, local +x is forward
  float r = length(q); vec2 l = lids(B.w);
  float e = q.x>0. ? atan(q.y,q.x) : (q.y>0.?1.6:-1.6);
  return r-A.w-A.w*.14*smoothstep(0.,.14,max(e-l.x,l.y-e));
}
float lump(vec3 p){
  vec3 q=(p-H[2].xyz)*H[4].y; float s=H[2].w;
  return H[1].w*(sin(q.x+s*6.)*sin(q.y*1.13+s*9.)*sin(q.z*.91+s*4.)+.45*sin(q.x*2.3+q.y*1.1+s)*sin(q.z*2.1-q.y*1.7+s*3.));
}
float map(vec3 p){
  float r = 1e3;
  EACH(i)
    float d=prim(i,p), k=D[i*5+3].y;
    if(k<0.){ k=-k; float h=max(k-abs(-d-r),0.)/k; r=max(r,-d)+h*h*k*.25; }
    else { float h=max(k-abs(d-r),0.)/k; r=min(r,d)-h*h*k*.25; }
  DONE
  return r-lump(p);
}
// Mark the primitives this ray can touch, eight at a time; tighten the marching interval to them
bool gather(vec3 ro, vec3 rd, inout float t0, inout float t1){
  int n=int(H[0].w); live=uvec2(0u); float a=1e9,b=-1e9;
  for(int c=0;c*8<n;c++){
    vec4 s=H[5+c]; vec3 oc=s.xyz-ro; float tc=dot(oc,rd),sr=s.w+FAT(max(tc,0.)); if(dot(oc,oc)-tc*tc<sr*sr) for(int i=c*8;i<min(n,c*8+8);i++){
      s=D[i*5+4]; oc=s.xyz-ro; tc=dot(oc,rd); float fat=FAT(max(tc,0.)); sr=abs(s.w)+fat; float h=sr*sr-dot(oc,oc)+tc*tc;
      if(h>0.){ // inside the sphere; now a tighter fit
        vec4 A=D[i*5],B=D[i*5+1],M=D[i*5+3]; int ty=int(M.z)&7; float pad=abs(M.y)*.8+H[1].w*1.5+fat; h=sqrt(h); float ta=tc-h,tb=tc+h; bool on=true;
        if(ty==0){ vec3 ba=B.xyz-A.xyz,oa=ro-A.xyz; float q=dot(ba,rd),u=clamp((dot(ba,oa)-q*dot(rd,oa))/max(dot(ba,ba)-q*q,1e-9),0.,1.); vec3 g=oa+rd*(q*u-dot(rd,oa))-ba*u; float R=max(A.w,B.w)+pad; on=dot(g,g)<R*R; }
        else if(ty<5){ vec3 e=(ty<3?B.xyz:ty==3?vec3(max(B.x,B.z),B.y,max(B.x,B.z)):vec3(B.x+B.y,B.y,B.x+B.y))+pad; vec4 Q=D[i*5+2];
          vec3 dl=qinv(Q,rd),m=1./dl,q=m*qinv(Q,ro-A.xyz),k=abs(m)*e,u=-q-k,v=k-q; ta=max(max(u.x,u.y),u.z); tb=min(min(v.x,v.y),v.z); on=ta<tb; }
        if(on){ if(i<32) live.x|=1u<<uint(i); else live.y|=1u<<uint(i-32); if(s.w>0.){ a=min(a,ta); b=max(b,tb); } }
      }
    }
  }
  t0=max(t0,a); t1=min(t1,b); return t0<t1;
}
bool box(vec3 ro, vec3 rd, out float t0, out float t1){
  vec3 m=1./rd, n=m*(ro-H[0].xyz), k=abs(m)*(H[1].xyz+FAT(length(ro-H[0].xyz)+length(H[1].xyz))), a=-n-k, b=-n+k;
  t0=max(max(a.x,a.y),a.z); t1=min(min(b.x,b.y),b.z); t0=max(t0,0.); return t0<t1;
}
`;

// Bounding box of a group, or the whole screen when the camera is inside it
GLSL.boxVS = GLSL.common + `
layout(std140) uniform G { vec4 H[${HEAD}]; vec4 D[${MAXP * 5}]; };
uniform mat4 uVP; uniform vec3 uRo; uniform float uOrtho; uniform vec2 uFat;
const int I[36]=int[36](0,1,3,0,3,2, 4,6,7,4,7,5, 0,4,5,0,5,1, 2,3,7,2,7,6, 0,2,6,0,6,4, 1,5,7,1,7,3);
void main(){
  vec3 h=H[1].xyz+.002+uFat.x*(length(uRo-H[0].xyz)+length(H[1].xyz))+uFat.y;
  if(uOrtho<.5 && all(lessThan(abs(uRo-H[0].xyz),h+.12))){
    vec2 q=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.);
    gl_Position = gl_VertexID<3 ? vec4(q,-1.,1.) : vec4(2.,2.,2.,1.); return;
  }
  int v=I[gl_VertexID];
  vec3 c=vec3((v&1)!=0?1.:-1.,(v&2)!=0?1.:-1.,(v&4)!=0?1.:-1.);
  gl_Position=uVP*vec4(H[0].xyz+c*h,1.);
}`;

GLSL.ray = `
uniform vec3 uRo,uR,uU,uF; uniform vec2 uTan,uRes,uJit; uniform mat4 uVP;
vec3 ray(vec2 fc){ vec2 n=((fc+uJit)/uRes*2.-1.)*uTan; return normalize(uF+uR*n.x+uU*n.y); }
float depthOf(vec3 p){ vec4 c=uVP*vec4(p,1.); return clamp(c.z/c.w*.5+.5,0.,1.); }
`;

// First pass, one ray per 4 x 4 tile: how far can the whole bundle travel before touching clay?
GLSL.coarseFS = GLSL.common + `

#define FAT(t) (uFat.x*(t)+uFat.y)
uniform vec2 uFat; uniform float uOrtho,uHalf,uFar;
` + GLSL.field + GLSL.ray + `
void main(){
  vec3 ro=uRo,rd; if(uOrtho>.5){ vec2 n=(gl_FragCoord.xy/uRes*2.-1.)*uHalf; ro+=uR*n.x+uU*n.y; rd=uF; } else rd=ray(gl_FragCoord.xy);
  float t0,t1; if(!box(ro,rd,t0,t1) || !gather(ro,rd,t0,t1)) discard;
  float t=t0; bool hit=false;
  for(int i=0;i<44;i++){ float d=map(ro+rd*t); if(d<FAT(t)*1.05){ hit=true; break; } t+=d*.9; if(t>t1) break; }
  if(!hit && t>t1) discard;
  gl_FragDepth=clamp(t/uFar,0.,1.);
}`;

GLSL.gbufFS = GLSL.common + `
//EXT//
#define FAT(t) 0.
` + GLSL.field + GLSL.ray + `
uniform sampler2D uPrints,uCoarse; uniform float uPx,uFar;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
vec3 unpack(float c){ return pow(vec3(floor(c/65536.),floor(mod(c,65536.)/256.),mod(c,256.))/255.,vec3(2.2)); }
float h11(float p){ return fract(sin(p*127.1)*43758.5453); }
float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n3(vec3 p){ return sin(p.x+sin(p.y*1.7))*sin(p.y*1.3+sin(p.z*1.1))*sin(p.z*1.2+sin(p.x*1.9)); }
vec3 quilt(float h){
  if(h<.17) return vec3(.62,.10,.07); if(h<.33) return vec3(.86,.55,.10); if(h<.5) return vec3(.10,.27,.33);
  if(h<.66) return vec3(.80,.70,.52); if(h<.83) return vec3(.27,.36,.14); return vec3(.50,.16,.30);
}
void main(){
  float tc=texelFetch(uCoarse,ivec2(gl_FragCoord.xy)>>2,0).x; if(tc>=1.) discard;
  vec3 rd=ray(gl_FragCoord.xy); float t0,t1;
  if(!box(uRo,rd,t0,t1) || !gather(uRo,rd,t0,t1)) discard;
  float t=max(t0,tc*uFar*.999),d=1.; bool hit=false; if(t>t1) discard;
  for(int i=0;i<30;i++){
    d=map(uRo+rd*t);
    if(d<uPx*t*(.5+.09*float(i))){ hit=true; break; } // grazing rays settle for less
    t+=d*.9; if(t>t1) break;
  }
  if(!hit && !(t<=t1 && d<uPx*t*5.)) discard;
  vec3 p=uRo+rd*t; float e=max(uPx*t,.0012*H[4].w);
  vec2 s=vec2(e,0.); if(!hit) d=map(p);
  vec3 n=normalize(vec3(map(p+s.xyy),map(p+s.yxy),map(p+s.yyx))-d);
  // which lump of clay is this?
  vec3 q=qinv(H[3],p-H[2].xyz)/H[4].w;
  float wob=.006*n3(q*14.)*H[4].w, best=1e9, second=1e9; int bi=0;
  EACH(i)
    float di=prim(i,p); float ck=D[i*5+3].y; if(ck<0.) di=abs(di)<.0025*H[4].w-ck*.35?-1e3:1e3; di+=wob*float((i&1)*2-1);
    if(di<best){ second=best; best=di; bi=i; } else second=min(second,di);
  DONE
  int o=bi*5; vec4 M=D[o+3]; int ty=int(M.z)&7, pat=int(M.z)>>3;
  vec3 c=unpack(M.x); float gloss=H[4].z, emit=0., bump=1.;
  vec3 lq = ty==0 ? q : qinv(D[o+2],p-D[o].xyz);
  if(ty==5){
    vec2 l=lids(D[o+1].w); float el=lq.x>0.?atan(lq.y,lq.x):9.;
    if(el<l.x && el>l.y){
      vec3 dir=normalize(p-D[o].xyz); float a=acos(clamp(dot(dir,D[o+1].xyz),-1.,1.));
      c=mix(vec3(.012),vec3(.88,.85,.78),smoothstep(M.w-.03,M.w+.03,a)); gloss=.5; bump=.12;
    }
  } else if(pat>0){
    vec3 c2=unpack(M.w);
    if(pat==1){ vec2 g=lq.xz*3.6; vec2 id=floor(g), f=abs(fract(g)-.5);
      c=quilt(h21(id+7.)); float st=smoothstep(.40,.49,max(f.x,f.y)); c*=1.-.45*st;
      if(h21(id+3.)>.6) c=mix(c,quilt(h21(id+19.)),smoothstep(.27,.23,length(fract(g)-.5))); }
    else if(pat==2){ vec2 g=abs(n.y)>.7?q.xz*3.:vec2((q.x+q.z)*2.6,q.y*4.6); float row=floor(g.y); g.x+=.5*mod(row,2.);
      vec2 f=abs(fract(g)-.5); float m=smoothstep(.40,.48,max(f.x*.98,f.y)); c=mix(c*(.8+.4*h21(vec2(floor(g.x),row))),c2,m); }
    else if(pat==3){ float s1=ty==0?dot(p-D[o].xyz,normalize(D[o+1].xyz-D[o].xyz)):lq.y; c=mix(c,c2,smoothstep(-.15,.15,sin(s1*(ty==0?42.:30.)/H[4].w))); }
    else if(pat==4){ vec2 g=vec2((abs(n.x)>abs(n.z)?q.z:q.x)*4.2,q.y*6.); float row=floor(g.y); g.x+=.5*mod(row,2.);
      float f=length(vec2(fract(g.x)-.5,fract(g.y)*.8)); c=mix(c*(.75+.5*h21(vec2(floor(g.x),row))),c2,smoothstep(.42,.55,f)); }
    else if(pat==5){ vec3 g=lq*7./H[4].w; vec3 id=floor(g); float r=length(fract(g)-.5-.2*(vec3(h11(id.x+id.y*3.),h11(id.y+id.z*5.),h11(id.z+id.x*7.))-.5)); c=mix(c2,c,smoothstep(.27,.33,r)); }
    else if(pat==6){ vec3 g=normalize(lq)*2.3; float f=n3(g*1.3+2.)+.55*n3(g*3.1)+.3*n3(g*6.7);
      vec3 land=mix(vec3(.24,.42,.10),vec3(.66,.44,.14),smoothstep(-.2,.5,n3(g*4.+9.)));
      c=mix(c,vec3(.10,.38,.48),smoothstep(-.18,.12,f)); c=mix(c,land,smoothstep(.16,.19,f)); c=mix(c,vec3(.86,.85,.8),smoothstep(.95,.97,abs(normalize(lq).y)+.03*n3(g*9.))); }
    else if(pat==7){ emit=.8; }
    else if(pat==8){ float f=sin(lq.y*9.+2.2*n3(lq*1.1)); c=mix(c,c2,smoothstep(-.3,.6,f)); }
    else if(pat==9){ float w=sin(q.x*9.+3.*sin(q.y*3.))+sin(q.y*16.+2.*sin(q.x*5.)); c=mix(c,c2,smoothstep(.6,1.4,w)); }
    else if(pat==10){ vec2 g=vec2(q.x*1.5,q.y*1.5); c*=.86+.22*step(.5,fract(g.x)); vec2 f=fract(g*vec2(1.,1.3)+vec2(.25,.5*floor(g.x)))-.5; c=mix(c,c2,smoothstep(.13,.10,length(f*vec2(1.,.8)))); }
    else if(pat==11){ float g=q.z*2.6; c*=.72+.5*h11(floor(g)); c*=1.-.6*smoothstep(.42,.5,abs(fract(g)-.5)); }
  }
  // fingerprints: triplanar in the figure's own frame, re-touched every few frames
  if(bump>0.){
    vec3 nl=qinv(H[3],n), w=pow(abs(nl),vec3(4.)); w/=w.x+w.y+w.z;
    vec3 u=q*H[4].x; float bs=h11(float(bi)*3.7+H[2].w*7.); u+=bs*vec3(3.1,7.7,5.3);
    float lod=log2(max(t*uPx*H[4].x/H[4].w*1024.,1.))-.4;
    vec4 a=textureLod(uPrints,u.zy,lod), b=textureLod(uPrints,u.xz,lod), g=textureLod(uPrints,u.xy,lod);
    a.xy=a.xy*2.-1.; b.xy=b.xy*2.-1.; g.xy=g.xy*2.-1.;
    vec3 gr=w.x*vec3(0.,a.y,a.x)+w.y*vec3(b.x,0.,b.y)+w.z*vec3(g.x,g.y,0.);
    float ht=w.x*a.z+w.y*b.z+w.z*g.z, mb=w.x*a.w+w.y*b.w+w.z*g.w;
    nl=normalize(nl-bump*1.15*(gr-nl*dot(gr,nl))); n=qrot(H[3],nl);
    c*=1.+bump*(.34*(mb-.5)+.30*(ht-.5)); c=mix(c,c.gbr*vec3(1.,.9,.95),bump*.05*smoothstep(.55,.8,mb));
    c*=1.-.35*bump*smoothstep(.010*H[4].w,0.,second-best);
  }
  o0=vec4(sqrt(clamp(c,0.,1.)), emit>0.?emit:min(gloss,.96)*.5);
  o1=vec4(n,dot(p-uRo,uF));
  gl_FragDepth=depthOf(p);
}`;

// Same field from the lamp's point of view
GLSL.shadowFS = GLSL.common + `
//EXT//
#define FAT(t) 0.
` + GLSL.field + `
uniform sampler2D uCoarse; uniform vec3 uRo,uR,uU,uF; uniform vec2 uRes; uniform float uHalf,uFar;
void main(){
  float tc=texelFetch(uCoarse,ivec2(gl_FragCoord.xy)>>2,0).x; if(tc>=1.) discard;
  vec2 n=(gl_FragCoord.xy/uRes*2.-1.)*uHalf; vec3 ro=uRo+uR*n.x+uU*n.y; float t0,t1;
  if(!box(ro,uF,t0,t1) || !gather(ro,uF,t0,t1)) discard;
  float t=max(t0,tc*uFar*.999),d; bool hit=false; float e=uHalf*2./uRes.x;
  for(int i=0;i<18;i++){ d=map(ro+uF*t); if(d<e*(.8+.15*float(i))){ hit=true; break; } t+=d*.95; if(t>t1) break; }
  if(!hit) discard;
  gl_FragDepth=clamp(t/uFar,0.,1.);
}`;

// Thousands of loose pellets: confetti, rain, stars, cream
GLSL.pelVS = GLSL.common + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; // centre+radius, colour+emission
uniform mat4 uVP; uniform vec3 uR,uU,uF; uniform float uOrtho;
out vec4 vP; flat out vec4 vC;
void main(){
  vec2 q=vec2((gl_VertexID&1)!=0?1.:-1.,(gl_VertexID&2)!=0?1.:-1.)*1.08;
  vP=aP; vC=aC; vec3 p=aP.xyz+(uR*q.x+uU*q.y-uF)*aP.w; gl_Position=uVP*vec4(p,1.);
}`;
GLSL.pelFS = GLSL.common + GLSL.ray + `
in vec4 vP; flat in vec4 vC;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){
  vec3 rd=ray(gl_FragCoord.xy), oc=uRo-vP.xyz; float b=dot(oc,rd), h=b*b-dot(oc,oc)+vP.w*vP.w;
  if(h<0.) discard;
  vec3 p=uRo+rd*(-b-sqrt(h)), n=(p-vP.xyz)/vP.w;
  n=normalize(n+.22*sin(n.yzx*5.+vP.xyz*40.));
  o0=vec4(sqrt(vC.rgb),vC.a>.01?.5+.5*vC.a:.16); o1=vec4(n,dot(p-uRo,uF)); gl_FragDepth=depthOf(p);
}`;
GLSL.pelShFS = GLSL.common + `
in vec4 vP; flat in vec4 vC; uniform vec3 uRo,uR,uU,uF; uniform vec2 uRes; uniform float uHalf,uFar;
void main(){ vec2 n=(gl_FragCoord.xy/uRes*2.-1.)*uHalf; vec3 oc=uRo+uR*n.x+uU*n.y-vP.xyz; float b=dot(oc,uF),h=b*b-dot(oc,oc)+vP.w*vP.w;
  if(h<0.) discard; gl_FragDepth=clamp((-b-sqrt(h))/uFar,0.,1.); }`;

// The ground: cobbles, kerbs, then fields of thumbed-on clay. land() is mirrored in cast.js
GLSL.land = `
float land(vec2 p){
  float k=.04*smoothstep(2.75,2.9,abs(p.y));
  float b=smoothstep(7.,26.,-p.y), f=smoothstep(4.,14.,p.y);
  return k + b*(2.6+1.9*sin(p.x*.13+p.y*.07)+1.2*sin(p.x*.29-p.y*.11+2.)+.6*sin(p.x*.53+p.y*.31))
    - f*1.2 + .05*sin(p.x*1.1)*sin(p.y*1.3)*smoothstep(2.8,4.,abs(p.y));
}`;
GLSL.groundVS = GLSL.common + GLSL.land + `
layout(location=0) in vec2 aQ; uniform mat4 uVP; uniform vec2 uC; out vec3 vW;
void main(){ vec2 p=vec2(uC.x+aQ.x, aQ.y); vW=vec3(p.x,land(p),p.y); gl_Position=uVP*vec4(vW,1.); }`;
GLSL.groundFS = GLSL.common + GLSL.land + GLSL.ray + `
in vec3 vW; uniform sampler2D uPrints,uCob; uniform float uPx,uWet,uBoil; uniform vec3 uGrass[4];
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec3 p=vW; vec2 q=p.xz; float t=length(p-uRo), e=.05;
  vec3 n=normalize(vec3(land(q-vec2(e,0.))-land(q+vec2(e,0.)),2.*e,land(q-vec2(0.,e))-land(q+vec2(0.,e))));
  float az=abs(q.y); vec3 c; float gl=.16; vec2 g=vec2(0.);
  float lodc=log2(max(t*uPx*.42*512.,1.)), lodp=log2(max(t*uPx*.9*1024.,1.))-.4;
  vec4 pr=textureLod(uPrints,q*.9+uBoil,lodp); vec2 pg=pr.xy*2.-1.;
  if(az<2.8){
    vec4 cb=textureLod(uCob,q*.42,lodc); g=(cb.xy*2.-1.)*1.5+pg*.5;
    c=mix(vec3(.33,.20,.13),vec3(.62,.44,.28),cb.w); c=mix(c,vec3(.36,.33,.38),step(.72,fract(cb.w*7.3))); c*=.35+.75*smoothstep(.05,.5,cb.z);
    gl=mix(.16,.42,uWet);
  } else {
    vec2 id=floor(vec2(q.x*.17+.35*sin(q.y*.2),q.y*.21)); float h=h21(id);
    int i=int(h*3.99); c=uGrass[i];
    float r=mix(q.x,q.y,step(.5,h21(id+5.)))*(5.+4.*h); vec2 fr=fract(vec2(q.x*.17+.35*sin(q.y*.2),q.y*.21));
    float edge=min(min(fr.x,1.-fr.x),min(fr.y,1.-fr.y)); float far=smoothstep(60.,25.,t);
    g=vec2(cos(r))*.55*far*vec2(step(h21(id+5.),.5),step(.5,h21(id+5.)))+pg*1.1; c*=.86+.2*sin(r)*far; c*=.6+.4*smoothstep(.0,.05,edge);
    if(az<4.3){ c=vec3(.58,.48,.36)*(.8+.3*h21(floor(vec2(q.x*1.2,az*1.4)))); vec2 f=fract(vec2(q.x*1.2,az*1.4)); c*=.55+.45*smoothstep(0.,.06,min(min(f.x,1.-f.x),min(f.y,1.-f.y))); g=pg; gl=mix(.16,.38,uWet); }
  }
  c*=1.+.34*(pr.w-.5)+.3*(pr.z-.5);
  n=normalize(n-vec3(g.x,0.,g.y)*.8);
  o0=vec4(sqrt(clamp(c,0.,1.)),gl*.5); o1=vec4(n,dot(p-uRo,uF)); gl_FragDepth=depthOf(p);
}`;

GLSL.fsVS = GLSL.common + `void main(){ gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.); }`;

// Tileable sheet of fingerprints: rg = slope, b = height, a = marbling
GLSL.printsFS = GLSL.common + `
uniform float uStage; uniform sampler2D uSrc; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p,float per){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); i=mod(i,per); vec2 j=mod(i+1.,per);
  return mix(mix(h(i),h(vec2(j.x,i.y)),f.x),mix(h(vec2(i.x,j.y)),h(j),f.x),f.y); }
float fbm(vec2 p,float per){ float a=0.,w=.5; for(int i=0;i<5;i++){ a+=w*vn(p,per); p*=2.; per*=2.; w*=.5; } return a; }
void main(){
  vec2 uv=gl_FragCoord.xy/1024.;
  if(uStage>.5){
    vec2 e=vec2(1./1024.,0.); float a=texture(uSrc,uv-e.xy).x,b=texture(uSrc,uv+e.xy).x,c=texture(uSrc,uv-e.yx).x,d=texture(uSrc,uv+e.yx).x;
    vec4 s=texture(uSrc,uv); o=vec4(clamp(vec2(b-a,d-c)*1.7,-1.,1.)*.5+.5,s.x,s.y); return;
  }
  float ht=.5+.32*(fbm(uv*6.,6.)-.5)+.10*(fbm(uv*40.+3.,40.)-.5), top=0.;
  for(int i=0;i<24;i++){
    float fi=float(i); vec2 c=vec2(h(vec2(fi,1.)),h(vec2(fi,2.))), d=fract(uv-c+.5)-.5;
    float a=h(vec2(fi,3.))*6.283, sz=.075+.055*h(vec2(fi,4.)); d=mat2(cos(a),-sin(a),sin(a),cos(a))*d/sz;
    float r=length(d*vec2(1.15,.85)); if(r>1.) continue;
    vec2 w=d+.10*vec2(vn(d*3.+fi+9.,64.)-.5,vn(d*3.+fi+31.,64.)-.5); float ty=h(vec2(fi,5.)),ph;
    if(ty<.45) ph=length(w*vec2(1.25,.9)+vec2(.0,.12*w.x*w.x));
    else if(ty<.8){ vec2 m=w-vec2(.05,-.1); ph=m.y<0.?abs(m.x+.35*m.y):length(m*vec2(1.,.8)); }
    else ph=w.y+.55*exp(-w.x*w.x*5.)*(1.-.4*w.y);
    float rid=.5+.5*sin(ph*58.), m=smoothstep(1.,.66,r)*smoothstep(.30,.62,vn(d*2.3+fi*7.,64.)+.12);
    float press=(.85+.15*r*r);
    ht=mix(ht,(ht-.05*(1.-r*r))*press+.145*(rid-.35),m*.85);
  }
  float scr=0.; for(int i=0;i<16;i++){ float fi=float(i)+50.; vec2 c=vec2(h(vec2(fi,1.)),h(vec2(fi,2.))),d=fract(uv-c+.5)-.5; float a=h(vec2(fi,3.))*6.283; d=mat2(cos(a),-sin(a),sin(a),cos(a))*d;
    scr+=smoothstep(.0035,.0,abs(d.y+.6*d.x*d.x))*smoothstep(.10,.05,abs(d.x)); }
  ht-=.13*scr;
  float mb=fbm(uv*vec2(5.,5.)+2.*vec2(fbm(uv*4.,4.),fbm(uv*4.+7.,4.)),5.);
  o=vec4(clamp(ht,0.,1.),clamp((mb-.5)*1.7+.5,0.,1.),0.,1.);
}`;
// Tileable cobbles: rg slope, b height, a stone id
GLSL.cobFS = GLSL.common + `
uniform float uStage; uniform sampler2D uSrc; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main(){
  vec2 uv=gl_FragCoord.xy/512.;
  if(uStage>.5){ vec2 e=vec2(1./512.,0.); float a=texture(uSrc,uv-e.xy).x,b=texture(uSrc,uv+e.xy).x,c=texture(uSrc,uv-e.yx).x,d=texture(uSrc,uv+e.yx).x;
    vec4 s=texture(uSrc,uv); o=vec4(clamp(vec2(b-a,d-c)*2.2,-1.,1.)*.5+.5,s.x,s.y); return; }
  vec2 g=uv*vec2(7.,8.); float f1=9.,f2=9.,id=0.;
  for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){ vec2 c=floor(g)+vec2(x,y); vec2 m=mod(c,vec2(7.,8.));
    vec2 q=c+.5+vec2(.5*mod(c.y,2.)-.25,0.)+.32*(vec2(h(m),h(m+9.))-.5)-g; float d=length(q*vec2(.92,1.12));
    if(d<f1){ f2=f1; f1=d; id=h(m+3.); } else f2=min(f2,d); }
  float b=clamp((f2-f1)*1.9,0.,1.); o=vec4(sqrt(1.-(1.-b)*(1.-b))*(.86-.25*f1),id,0.,1.);
}`;

// Sky of thumb smears, laid along a flow field. rgb colour, a = relief
GLSL.skyFS = GLSL.common + GLSL.ray + `
uniform vec3 uPal[5]; uniform vec4 uSw[4]; uniform float uT,uSc,uHor; out vec4 o;
float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec2 flow(vec2 p){
  vec2 v=vec2(1.,.4*sin(p.x*2.1+p.y*1.7)+.34*sin(p.x*4.3-2.7*p.y+1.));
  for(int i=0;i<4;i++){ vec2 d=p-uSw[i].xy; float r=abs(uSw[i].z)+1e-4,l=length(d)+1e-4; float w=exp(-l*l/(r*r))*1.4;
    v=mix(v,vec2(-d.y,d.x)/l*sign(uSw[i].z)-.12*d/l,clamp(w,0.,1.)); }
  return normalize(v);
}
vec3 pal(vec2 p,float j){
  float f=clamp((p.y-uHor)*1.5+.10*sin(p.x*3.+p.y*7.)+.09*sin(p.x*7.1-p.y*3.)+(j-.5)*.36,0.,1.)*3.;
  vec3 c=f<1.?mix(uPal[0],uPal[1],f):f<2.?mix(uPal[1],uPal[2],f-1.):mix(uPal[2],uPal[3],f-2.);
  for(int i=0;i<4;i++){ float r=abs(uSw[i].z)+1e-4,l=length(p-uSw[i].xy)/r; float b=uSw[i].w*exp(-l*l*3.2)*(.75+.5*sin(l*11.-j*3.)); c=mix(c,uPal[4],clamp(b,0.,1.)); }
  return c*(.82+.36*j);
}
void main(){
  vec3 rd=ray(gl_FragCoord.xy); vec2 p=vec2(atan(rd.x,-rd.z),asin(clamp(rd.y,-1.,1.)))*uSc;
  float bz=-1.,ht=0.; vec3 c=pal(p,.5);
  for(int L=0;L<3;L++){
    float s=L==0?5.:L==1?8.:13.; vec2 g=p*s; float fl=float(L);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec2 id=floor(g)+vec2(x,y); float a=h(id+fl*17.),b=h(id+fl*31.+5.),age=fract(uT+b);
      if(L==2&&a>.6) continue;
      vec2 ct=(id+.5+.7*(vec2(a,b)-.5))/s, dir=flow(ct); ct+=dir*(age-.5)*.5/s;
      vec2 q=p-ct; float u=dot(q,dir),v=dot(q,vec2(-dir.y,dir.x)); u+=v*v*s*.5;
      float gr=smoothstep(0.,.18,age)*smoothstep(1.,.8,age), ln=(.72+.3*a)/s*gr+1e-5, wd=.30/s*(.4+.6*gr);
      float e=u*u/(ln*ln)+v*v/(wd*wd); if(e>1.) continue;
      float z=fl*.8+a+.3*b; if(z>bz){ bz=z; float r=v/wd; ht=.25*fl+.5*sqrt(1.-e)+.09*sin(r*13.+a*9.+u*s*2.)+.25*smoothstep(.3,.95,u/ln)+.14*r*r; c=pal(ct,h(id+fl*3.+71.)); }
    }
  }
  o=vec4(c,ht*.4+.1);
}`;

// Direct light
GLSL.lightFS = GLSL.common + GLSL.ray + `
uniform sampler2D uG0,uG1,uShadow,uSky; uniform float uHasSky;
uniform vec3 uL,uKey,uFill,uBounce,uRimD,uRim,uLamp,uLampC,uFog; uniform float uFogD,uSize,uSkyG,uSeed;
uniform vec3 sRo,sR,sU,sF; uniform float sHalf,sFar; out vec4 o;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float shadow(vec3 p,vec3 n,float rn){
  vec3 q=p+n*(sHalf*.0045+.012)-sRo; vec2 uv=vec2(dot(q,sR),dot(q,sU))/sHalf*.5+.5; float z=dot(q,sF)/sFar;
  if(any(lessThan(uv,vec2(.002)))||any(greaterThan(uv,vec2(.998)))) return 1.;
  float b=0.,c=0.,bias=sHalf*.0016/sFar+.0006;
  float R=uSize/sHalf*.5;
  for(int i=0;i<7;i++){ float a=(float(i)+rn)*2.39996,r=sqrt((float(i)+.5)/7.)*R*1.6; float d=texture(uShadow,uv+r*vec2(cos(a),sin(a))).x; if(d<z-bias){ b+=d; c+=1.; } }
  if(c<.5) return 1.;
  float w=clamp((z-b/c)*sFar*.16,.05,1.)*R*1.7+.0006, s=0.;
  for(int i=0;i<12;i++){ float a=(float(i)+rn)*2.39996,r=sqrt((float(i)+.5)/12.)*w; s+=step(z-bias,texture(uShadow,uv+r*vec2(cos(a),sin(a))).x); }
  return s/12.;
}
float ggx(float nh,float a){ float d=nh*nh*(a*a-1.)+1.; return a*a/(3.14159*d*d); }
void main(){
  ivec2 ip=ivec2(gl_FragCoord.xy); vec3 rd=ray(gl_FragCoord.xy); vec4 g1=texelFetch(uG1,ip,0);
  if(g1.w<=0.){
    vec2 uv=gl_FragCoord.xy/uRes, e=1.4/uRes; if(uHasSky<.5){ o=vec4(0.,0.,0.,200.); return; }
    vec4 s=texture(uSky,uv); float dx=texture(uSky,uv+vec2(e.x,0.)).a-texture(uSky,uv-vec2(e.x,0.)).a, dy=texture(uSky,uv+vec2(0.,e.y)).a-texture(uSky,uv-vec2(0.,e.y)).a;
    vec3 n=normalize(vec3(-dx*7.,-dy*7.,1.)); vec3 l=normalize(vec3(-.55,.62,.55));
    float d=dot(n,l); o=vec4(s.rgb*uSkyG*(.42+.92*max(d,0.))+uSkyG*.10*pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),30.),200.); return;
  }
  vec4 g0=texelFetch(uG0,ip,0); vec3 alb=g0.rgb*g0.rgb,n=g1.xyz; float z=g1.w; vec3 p=uRo+rd*(z/dot(rd,uF)),v=-rd;
  if(g0.a>=.5){ o=vec4(alb*(g0.a-.5)*2.*7.,z); return; }
  float gl=g0.a*2.,rn=ign(gl_FragCoord.xy+uSeed*5.588)*6.283;
  float sh=shadow(p,n,rn), nl=dot(n,uL); vec3 w=vec3(.34,.17,.11), df=clamp((nl+w)/(1.+w),0.,1.); df*=mix(vec3(1.),df,.35);
  vec3 shc=pow(vec3(sh),vec3(.72,.95,1.05)); vec3 c=alb*uKey*df*shc;
  float a=mix(.62,.16,gl); vec3 hv=normalize(v+uL); float fr=pow(1.-clamp(dot(n,v),0.,1.),5.);
  c+=uKey*sh*max(nl,0.)*ggx(max(dot(n,hv),0.),a)*(.045+.25*fr*gl)*mix(.7,1.6,gl);
  float rl=max(dot(n,uRimD),0.); c+=uRim*(alb*rl*.8+pow(rl,2.)*pow(1.-clamp(dot(n,v),0.,1.),3.)*.55);
  if(uLampC.r>0.){ vec3 ld=uLamp-p; float d2=dot(ld,ld); ld/=sqrt(d2); float q=max((dot(n,ld)+.25)/1.25,0.)/(d2+.35); c+=uLampC*q*(alb+.05*ggx(max(dot(n,normalize(v+ld)),0.),a)); }
  // big soft window overhead: what makes clay look oily
  vec3 r=reflect(rd,n); c+=uFill*(.05+.5*fr)*smoothstep(.1,.95,r.y)*(.25+gl);
  o=vec4(c,z);
}`;

// Occlusion and one bounce, half resolution
GLSL.aoFS = GLSL.common + GLSL.ray + `
uniform sampler2D uG1,uDir; uniform float uAoR,uSeed; out vec4 o;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  vec2 fc=floor(gl_FragCoord.xy)*2.+1.; vec4 g=texelFetch(uG1,ivec2(fc),0); if(g.w<=0.){ o=vec4(0.,0.,0.,1.); return; }
  vec3 rd=ray(fc),p=uRo+rd*(g.w/dot(rd,uF)),n=g.xyz; float rn=ign(gl_FragCoord.xy+uSeed*3.1),occ=0.; vec3 gi=vec3(0.);
  float rp=min(uAoR/(g.w*uTan.y)*uRes.y*.5,uRes.y*.28);
  for(int i=0;i<14;i++){
    float a=(float(i)+rn)*2.39996,r=(float(i)+.3+rn*.7)/14.; r*=r*.8+.2; vec2 q=fc+vec2(cos(a),sin(a))*(r*rp+1.5);
    if(q.x<0.||q.y<0.||q.x>=uRes.x||q.y>=uRes.y) continue;
    vec4 s=texelFetch(uG1,ivec2(q),0); if(s.w<=0.) continue;
    vec3 rq=ray(q),d=uRo+rq*(s.w/dot(rq,uF))-p; float l2=dot(d,d)+1e-6; d/=sqrt(l2);
    float c=max(dot(n,d)-.06,0.),f=1./(1.+5.*l2/(uAoR*uAoR)); occ+=c*f; gi+=min(texelFetch(uDir,ivec2(q),0).rgb,vec3(3.))*c*max(-dot(s.xyz,d)+.1,0.)*f;
  }
  o=vec4(gi/14.*4.2,clamp(1.-occ/14.*3.1,0.,1.));
}`;

GLSL.compFS = GLSL.common + GLSL.ray + `
uniform sampler2D uG0,uG1,uDir,uAo; uniform vec3 uFill,uBounce,uFog; uniform float uFogD; out vec4 o;
void main(){
  ivec2 ip=ivec2(gl_FragCoord.xy); vec4 d=texelFetch(uDir,ip,0),g0=texelFetch(uG0,ip,0),g1=texelFetch(uG1,ip,0);
  if(g1.w>0.&&g0.a<.5){
    vec4 s=vec4(0.); float w=0.; ivec2 hp=ip/2, mx=textureSize(uAo,0)-1;
    for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){ ivec2 q=clamp(hp+ivec2(x,y)-ivec2(1-(ip.x&1),1-(ip.y&1)),ivec2(0),mx); vec4 h=texelFetch(uG1,min(q*2+1,textureSize(uG1,0)-1),0);
      float k=exp(-abs(h.w-g1.w)/(g1.w*.012))*pow(max(dot(h.xyz,g1.xyz),0.),4.)+1e-4; s+=texelFetch(uAo,q,0)*k; w+=k; }
    s/=w; vec3 alb=g0.rgb*g0.rgb; float up=g1.y*.5+.5;
    vec3 amb=mix(uBounce,uFill,up); vec3 ao=pow(vec3(s.a),1.5-.6*alb);
    d.rgb+=alb*(amb*ao+s.rgb);
  }
  if(g1.w>0.){ float f=1.-exp(-max(g1.w-6.,0.)*uFogD); d.rgb=mix(d.rgb,uFog,f); }
  o=vec4(d.rgb,min(d.a,200.));
}`;

GLSL.accFS = GLSL.common + `uniform sampler2D uSrc; uniform float uW; out vec4 o; void main(){ o=vec4(texelFetch(uSrc,ivec2(gl_FragCoord.xy),0)); o.a=min(o.a,200.); o*=uW; }`;

// Halation: a wide soft copy of whatever is over-bright
GLSL.bloomFS = GLSL.common + `uniform sampler2D uSrc; uniform vec2 uRes; out vec4 o; void main(){ vec2 uv=gl_FragCoord.xy/uRes; vec3 s=vec3(0.); float w=0.; for(int i=0;i<40;i++){ float r=(float(i)+.5)/40.,a=float(i)*2.39996; vec2 q=vec2(cos(a),sin(a))*r*r*.11; q.x*=uRes.y/uRes.x; vec3 c=texture(uSrc,uv+q).rgb; float k=exp(-r*r*2.); s+=min(max(c-1.7,0.),vec3(4.))*k; w+=k; } o=vec4(s/w,1.); }`;

// Lens blur, then film
GLSL.postFS = GLSL.common + `
uniform sampler2D uSrc,uBloom; uniform vec2 uRes; uniform float uFocus,uAp,uMaxC,uExp,uSeed,uFade,uSat; uniform vec3 uFadeC; out vec4 o;
float coc(float z){ return clamp(uAp*abs(z-uFocus)/z*uRes.y,0.,uMaxC*uRes.y); }
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 tm(vec3 x){ x*=.72; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){
  vec2 px=1./uRes,uv=gl_FragCoord.xy*px; vec4 c=texture(uSrc,uv); float cc=coc(c.a),mc=uMaxC*uRes.y; vec3 s=c.rgb*1.; float w=1.;
  if(uAp>0.){ float rn=h(gl_FragCoord.xy+uSeed)*6.283;
    for(int i=0;i<44;i++){ float r=sqrt((float(i)+.5)/44.)*mc,a=float(i)*2.39996+rn*.35; vec4 t=texture(uSrc,uv+vec2(cos(a),sin(a))*r*px); float k=coc(t.a); if(t.a>c.a) k=min(k,cc*1.4);
      float m=smoothstep(r-1.2,r+1.2,k)*(1.+.25*dot(t.rgb,vec3(.33))); s+=min(t.rgb,vec3(9.))*m; w+=m; } }
  vec3 x=(s/w+texture(uBloom,uv).rgb*.6)*uExp; vec2 q=uv-.5; x*=1.-.62*smoothstep(.12,.72,dot(q,q)*1.55);
  x=tm(x); float l=dot(x,vec3(.3,.59,.11)); x=mix(vec3(l),x,uSat); x=pow(x,vec3(1./2.2));
  x=x*x*(3.-2.*x)*.28+x*.72; x=mix(x,uFadeC,uFade);
  x+=(h(gl_FragCoord.xy*1.3+uSeed*37.)+h(gl_FragCoord.yx*1.1+uSeed*91.)-1.)*.026*(1.-.5*l);
  o=vec4(x,1.);
}`;

// Edge smoothing for the single-sample quality levels
GLSL.aaFS = GLSL.common + `uniform sampler2D uSrc; uniform vec2 uRes; out vec4 o; float L(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
void main(){ vec2 e=1./uRes,uv=gl_FragCoord.xy*e; vec3 m=texture(uSrc,uv).rgb; float a=L(texture(uSrc,uv+e*vec2(-1.,-1.)).rgb),b=L(texture(uSrc,uv+e*vec2(1.,-1.)).rgb),c=L(texture(uSrc,uv+e*vec2(-1.,1.)).rgb),d=L(texture(uSrc,uv+e).rgb),l=L(m);
  float lo=min(l,min(min(a,b),min(c,d))),hi=max(l,max(max(a,b),max(c,d))); if(hi-lo<max(.07,hi*.14)){ o=vec4(m,1.); return; }
  vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float r=max((a+b+c+d)*.03,.008); g=clamp(g/(min(abs(g.x),abs(g.y))+r),-6.,6.)*e;
  vec3 p=.5*(texture(uSrc,uv-g/6.).rgb+texture(uSrc,uv+g/6.).rgb),q=p*.5+.25*(texture(uSrc,uv-g*.5).rgb+texture(uSrc,uv+g*.5).rgb); float k=L(q); o=vec4(k<lo||k>hi?p:q,1.); }`;

// Projection onto the page: gate weave, gentle sharpening, clay lettering
GLSL.showFS = GLSL.common + `
uniform sampler2D uSrc,uCap,uPrints; uniform vec2 uRes,uSrcRes,uWeave; uniform float uCapA,uSeed,uCapS; uniform vec4 uCapR; uniform vec3 uCapC; out vec4 o;
void main(){
  vec2 uv=gl_FragCoord.xy/uRes; vec2 q=(uv-.5)*.994+.5+uWeave, e=1./uSrcRes;
  vec3 c=texture(uSrc,q).rgb; vec3 b=(texture(uSrc,q+vec2(e.x,0.)).rgb+texture(uSrc,q-vec2(e.x,0.)).rgb+texture(uSrc,q+vec2(0.,e.y)).rgb+texture(uSrc,q-vec2(0.,e.y)).rgb)*.25;
  c=clamp(c+(c-b)*.55,0.,1.);
  if(uCapA>0.){
    vec2 k=(gl_FragCoord.xy-uCapR.xy)/uCapR.zw;
    if(all(greaterThan(k,vec2(-.05)))&&all(lessThan(k,vec2(1.05)))){
      vec2 t=1./vec2(textureSize(uCap,0)); k.y=1.-k.y;
      float sh=0.; for(int i=0;i<5;i++) sh+=smoothstep(.0,.6,textureLod(uCap,k-vec2(.35,.55)*t*uCapS*(.45+float(i)*.16),2.).r); c*=1.-.62*uCapA*sh/5.;
      float ht=textureLod(uCap,k,0.).r, m=smoothstep(.12,.34,ht);
      if(m>0.){
        float st=max(uCapS*.14,1.); vec2 g=vec2(textureLod(uCap,k+vec2(t.x*st,0.),0.).r-textureLod(uCap,k-vec2(t.x*st,0.),0.).r,-(textureLod(uCap,k+vec2(0.,t.y*st),0.).r-textureLod(uCap,k-vec2(0.,t.y*st),0.).r));
        vec4 pr=texture(uPrints,gl_FragCoord.xy/uCapR.w*.42+floor(uSeed*.34)*.37); g+=(pr.xy*2.-1.)*.12;
        vec3 n=normalize(vec3(-g*1.15,.72)),l=normalize(vec3(-.5,.75,.55)); float d=max((dot(n,l)+.18)/1.18,0.);
        vec3 a=uCapC*(1.+.3*(pr.w-.5)); vec3 x=a*(.34+.95*d)+.26*pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),26.); x=pow(clamp(x,0.,1.),vec3(1./2.2)); c=mix(c,x,m*uCapA);
      }
    }
  }
  o=vec4(c,1.);
}`;

// The fly is drawn live, on top, at full refresh rate
GLSL.flyVS = GLSL.common + `uniform vec4 uQ; uniform vec2 uRes; out vec2 vQ; void main(){ vec2 q=vec2((gl_VertexID&1)!=0?1.:-1.,(gl_VertexID&2)!=0?1.:-1.); vQ=q; gl_Position=vec4((uQ.xy+q*uQ.z)/uRes*2.-1.,0.,1.); }`;
GLSL.flyFS = GLSL.common + `
#define FAT(t) 0.
` + GLSL.field + `
in vec2 vQ; uniform vec4 uQ; uniform float uWing,uTilt; uniform vec3 uKeyC; out vec4 o;
vec3 unpack(float c){ return pow(vec3(floor(c/65536.),floor(mod(c,65536.)/256.),mod(c,256.))/255.,vec3(2.2)); }
float field(vec2 q,out vec3 ro,out float t){ ro=vec3(q*1.7,4.); vec3 rd=vec3(0.,0.,-1.); float t0,t1; t=0.; if(!box(ro,rd,t0,t1)||!gather(ro,rd,t0,t1)) return 9.; t=t0; float d=1.,m=9.; for(int i=0;i<40;i++){ d=map(ro+rd*t); m=min(m,d); if(d<.003) return 0.; t+=d*.9; if(t>t1) break; } return m; }
void main(){
  vec3 ro; float t; float m=field(vQ,ro,t); vec4 r=vec4(0.);
  if(m<.02){
    vec3 p=ro-vec3(0.,0.,t); vec2 e=vec2(.004,-.004); vec3 n=normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));
    float best=1e9; int bi=0; EACH(i) float d=prim(i,p); if(d<best){ best=d; bi=i; } DONE
    vec4 M=D[bi*5+3]; vec3 c=unpack(M.x); int ty=int(M.z)&7;
    if(ty==5){ vec3 dir=normalize(p-D[bi*5].xyz); c=mix(vec3(.012),vec3(.88,.85,.78),smoothstep(M.w-.05,M.w+.05,acos(clamp(dot(dir,D[bi*5+1].xyz),-1.,1.)))); }
    vec3 l=normalize(vec3(-.5,.75,.6)); float d=max((dot(n,l)+.25)/1.25,0.);
    vec3 x=c*(.2*(1.+n.y)+1.35*d)*uKeyC+.45*pow(max(dot(n,normalize(l+vec3(0.,0.,1.))),0.),30.);
    x=x/(x+.6)*1.25; r=vec4(pow(clamp(x,0.,1.),vec3(1./2.2)),smoothstep(.02,.0,m));
  }
  // wings: a smear when beating, two petals laid back at rest
  vec2 q=vQ*1.7-vec2(uTilt*-.06,.2); float wa=0.;
  for(int s=-1;s<=1;s+=2){ float back=uTilt>0.?3.0:.14, up=1.571+float(s)*.62, a=mix(back+float(s)*.17,up,uWing); vec2 k=vec2(cos(a)*q.x+sin(a)*q.y,-sin(a)*q.x+cos(a)*q.y); k.x-=.56;
    float e=k.x*k.x/.31+k.y*k.y/mix(.040,.10,uWing); wa=max(wa,smoothstep(1.,.86,e)*(mix(.55,.30,uWing)+.28*smoothstep(.72,1.,e)+.10*smoothstep(.8,1.,sin(k.y*46.+k.x*9.)))); }
  vec4 wg=vec4(vec3(.88,.94,.96),wa*(1.-r.a*mix(.25,1.,uWing)));
  o=vec4(r.rgb*r.a*(1.-wg.a)+wg.rgb*wg.a,r.a*(1.-wg.a)+wg.a);
}`;
