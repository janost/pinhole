// Everything that happens to the picture after it has been drawn.
import { FRAME } from './sea.js';

// Blends each frame into the last ones, following the camera. Smooths edges and the noise of the light in the water.
export const settleFS = FRAME + `
uniform sampler2D uNow,uLast; uniform mat4 uLastVP; uniform float uKeep; out vec4 o;
vec3 pack(vec3 c){return c/(1.+max(c.r,max(c.g,c.b)));} vec3 unpack(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b)),.002);}
void main(){
  ivec2 i=ivec2(gl_FragCoord.xy),hi=ivec2(uRes)-1;vec2 uv=gl_FragCoord.xy/uRes,n=uv*2.-1.;
  vec4 c=texelFetch(uNow,i,0);vec3 a=pack(c.rgb),m=a,s=a*a;float d=c.a;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){if(x==0&&y==0)continue;vec4 q=texelFetch(uNow,clamp(i+ivec2(x,y),ivec2(0),hi),0);vec3 k=pack(q.rgb);m+=k;s+=k*k;d=min(d,q.a);}
  m/=9.;s=sqrt(max(s/9.-m*m,0.));
  vec3 rd=normalize(uFwd+uRight*(n.x*uLens.x+uLens.z)+uUp*(n.y*uLens.y+uLens.w));
  vec4 q=uLastVP*vec4(uCam+rd*d,1.);vec2 u=q.xy/q.w*.5+.5;
  float keep=uKeep*step(0.,q.w)*step(0.,u.x)*step(u.x,1.)*step(0.,u.y)*step(u.y,1.);
  vec3 h=clamp(pack(max(texture(uLast,u).rgb,0.)),m-s*1.25,m+s*1.25);
  o=vec4(unpack(mix(a,h,keep)),c.a);
}`;

export const downFS = `uniform sampler2D uSrc; uniform vec2 uStep; out vec4 o;
vec3 g(vec2 u){return min(texture(uSrc,u).rgb,vec3(30.));}
void main(){vec2 u=gl_FragCoord.xy*uStep*2.;vec3 c=g(u)*4.+g(u+uStep)+g(u-uStep)+g(u+uStep*vec2(1,-1))+g(u-uStep*vec2(1,-1));c/=8.;o=vec4(c,1.);}`;
export const upFS = `uniform sampler2D uSrc,uAdd; uniform vec2 uStep,uSize; out vec4 o;
void main(){vec2 u=gl_FragCoord.xy/uSize;vec3 c=vec3(0.);
  for(int i=0;i<8;i++){float a=float(i)*.7854;c+=texture(uSrc,u+vec2(cos(a),sin(a))*uStep*(1.+float(i&1))).rgb;}
  o=vec4(texture(uAdd,u).rgb+c/8.,1.);}`;

// Beams: smears whatever is bright near the sun outwards from it.
export const beamFS = `uniform sampler2D uSrc; uniform vec2 uSize; uniform vec4 uSunAt; out vec4 o;
float h(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
void main(){vec2 u=gl_FragCoord.xy/uSize,d=(uSunAt.xy-u)/22.;vec3 c=vec3(0.);float w=1.,s=0.;u+=d*h(gl_FragCoord.xy);
  for(int i=0;i<22;i++){vec3 q=texture(uSrc,clamp(u,.002,.998)).rgb;float l=max(q.r,max(q.g,q.b));c+=min(q,vec3(4.))*smoothstep(uSunAt.w,uSunAt.w*2.4,l)*w;s+=w;w*=.93;u+=d*.86;}
  o=vec4(c/s*uSunAt.z,1.);}`;

export const showFS = `uniform sampler2D uPic,uBloom,uBeam,uNoise; uniform vec2 uSize,uTexel; uniform float uT,uFade,uGain,uDrops,uAspect,uWhite; out vec4 o;
vec3 film(vec3 x){ // a soft filmic curve that keeps saturated greens from going neon
  const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  const mat3 B=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
  x=A*x;x=clamp((log2(max(x,1e-10))+12.47393)/16.5,0.,1.);
  vec3 a=x*x,b=a*a;x=15.5*b*a-40.14*b*x+31.96*b-6.868*a*x+.4298*a+.1191*x-.00232;
  float l=dot(x,vec3(.2126,.7152,.0722));x=l+(x-l)*1.18;x=pow(max(x,0.),vec3(1.55))*1.09;
  return clamp(B*x,0.,1.);
}
void main(){
  vec2 u=gl_FragCoord.xy/uSize,q=u;
  float wet=0.;
  if(uDrops>.01){ // water left on the lens
    for(int k=0;k<2;k++){float n=k==0?7.:15.;vec2 g=vec2(u.x*uAspect,u.y+uT*(k==0?.012:.004))*n,c=floor(g),f=fract(g)-.5;vec4 r=texelFetch(uNoise,ivec2(mod(c*7.+float(k)*31.,256.)),0),r2=texelFetch(uNoise,ivec2(mod(c*5.+90.,256.)),0);
      vec2 e=f-vec2(r.b-.5,r2.b-.5)*.5;e.y*=.8;float R=.05+.24*r2.b*r2.b,on=step(1.-uDrops*.62,r.b);float d=length(e)/R;if(d<1.&&on>0.){q-=e*(1.-d*.4)*vec2(1./uAspect,1.)/n*3.4;wet=(1.-d)*.25;}}
  }
  vec3 c=texture(uPic,q).rgb,l=(texture(uPic,q+uTexel).rgb+texture(uPic,q-uTexel).rgb+texture(uPic,q+uTexel*vec2(1,-1)).rgb+texture(uPic,q-uTexel*vec2(1,-1)).rgb)*.25;
  c=max(c+(c-l)*.35,0.);
  vec3 bl=texture(uBloom,q).rgb/6.;c=mix(c,bl,.055)+bl*.045+texture(uBeam,q).rgb;
  vec2 v=(u-.5)*vec2(min(uAspect,1.4),1.);c*=1.-.62*smoothstep(.25,1.05,length(v));
  c=film(c*uGain*1.35);
  float g=texelFetch(uNoise,ivec2(mod(gl_FragCoord.xy+floor(fract(uT*7.13)*256.)*vec2(1,3),256.)),0).b-.5;
  c+=g*(.028-.016*dot(c,vec3(.333)));
  if(uWhite>.004){ // white water, thinning from the holes outwards
    float n=.6*texture(uNoise,u*vec2(uAspect,1.)*.42+vec2(0.,-uT*.10)).a+.4*texture(uNoise,u*vec2(uAspect,1.)*1.3+vec2(uT*.07,-uT*.23)).r;
    float a=smoothstep(n*.75,n*.75+.30,uWhite);c=mix(c,mix(vec3(.42,.80,.76),vec3(.97,.985,.98),smoothstep(.0,.55,uWhite-n*.35)),a);}
  o=vec4(c*uFade,1.);
}`;
