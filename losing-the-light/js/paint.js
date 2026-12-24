// The painter. A picture (what the scene looks like now) and a canvas (what has been painted so far) go in. Several thousand brushes compare
// the two, go where they differ most, take the colour they need, and pull it across the canvas. The canvas is never cleared.
// All lengths are in millimetres. A canvas of any shape has the area of one square metre.

const HEAD = `
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uGrain;
`;
export const FULL = HEAD + `out vec2 vUv; void main(){ vUv=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(vUv*2.-1.,0,1); }`;
export const NOTHING = `precision mediump float; void main(){}`;

/** Picture minus canvas, with a sign, so that its smaller copies give the difference over larger areas. */
export const DIFFERENCE = HEAD + `
in vec2 vUv; out vec4 o; uniform sampler2D uSee,uCan; uniform vec2 uCell;
void main(){
  vec3 c=vec3(0); for(int n=0;n<4;n++) c+=texture(uCan,vUv+(vec2(n&1,n>>1)-.5)*uCell*.5).rgb;
  o=vec4(texture(uSee,vUv).rgb-c*.25,1);
}`;

/** One step for every brush. a0: place, heading, distance gone. a1: width, length, seed, thickness. a2, a3: the two colours on it. */
export const BRUSHES = HEAD + `
layout(location=0) in vec4 a0; layout(location=1) in vec4 a1; layout(location=2) in vec4 a2; layout(location=3) in vec4 a3;
out vec4 b0,b1,b2,b3;
uniform sampler2D uSee,uWay,uOff,uCan;
uniform vec2 uSize,uAt; uniform float uCellMm,uSeeMm,uDt,uTry,uHurry,uReach; uniform uint uTick;
uniform float uLarge; // how often the large brushes are used
uniform vec4 uHand; // brush size, stroke length in widths, how much colours vary, how much strokes wander
uniform vec4 uBody; // thickness, dryness, how much a brush picks up, smallest difference worth a stroke
uvec4 pcg(uvec4 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.w; v.y+=v.z*v.x; v.z+=v.x*v.y; v.w+=v.y*v.z; v^=v>>16u; v.x+=v.y*v.w; v.y+=v.z*v.x; v.z+=v.x*v.y; v.w+=v.y*v.z; return v; }
vec4 rnd(uint k){ return vec4(pcg(uvec4(uint(gl_VertexID),uTick,k,77u)))/4294967295.; }
float lum(vec3 c){ return dot(c,vec3(.3,.55,.15)); }

// The direction to paint in, as a vector of twice the angle, because a stroke has no front or back. Strokes follow edges where there are any.
vec2 way(vec2 mm,float w){
  vec2 uv=mm/uSize, e=vec2(max(w*.45,uSeeMm))/uSize; float lod=log2(max(w*.4/uSeeMm,1.));
  float l=lum(textureLod(uSee,uv-vec2(e.x,0),lod).rgb), r=lum(textureLod(uSee,uv+vec2(e.x,0),lod).rgb), d=lum(textureLod(uSee,uv-vec2(0,e.y),lod).rgb), u=lum(textureLod(uSee,uv+vec2(0,e.y),lod).rgb);
  vec2 g=vec2(r-l,u-d); float m=length(g);
  return textureLod(uWay,uv,0.).xy*2.-1. - vec2(g.x*g.x-g.y*g.y,2.*g.x*g.y)/(m*m+1e-6)*smoothstep(.05,.3,m)*1.6;
}
void main(){
  b0=a0; b1=a1; b2=a2; b3=a3; gl_Position=vec4(0);
  if(a1.y>0.&&a0.w<a1.y){ // pull
    float w=a1.x, ds=min(uDt*a1.y*uHurry/(.6+w*.012),w*.8);
    vec2 f=way(a0.xy,w); float want=atan(f.y,f.x)*.5+(rnd(9u).x-.5)*uHand.w, turn=want-a0.z; turn-=3.14159265*floor(turn/3.14159265+.5);
    b0.z=a0.z+clamp(turn*.45,-ds/w*.9,ds/w*.9);
    vec2 to=vec2(cos(b0.z),sin(b0.z)); b0.xy+=to*ds; b0.w+=ds;
    vec2 ahead=(b0.xy+to*w*.6)/uSize; float lod=log2(max(w*.4/uSeeMm,1.));
    vec3 see=textureLod(uSee,ahead,lod).rgb, can=texture(uCan,ahead).rgb;
    float wrong=distance(see,can); if(distance(see,a2.rgb)>wrong+.05||(wrong<uBody.w*.8&&b0.w>w*3.)) b1.y=min(a1.y,b0.w+w*.5); // the next bit is good as it is
    if(ahead!=clamp(ahead,-.03,1.03)) b1.y=min(b1.y,b0.w);
    b2.rgb=mix(a2.rgb,can,uBody.z*ds/w); b3.rgb=mix(a3.rgb,can,uBody.z*2.*ds/w);
    return;
  }
  b1.y=0.; vec4 z=rnd(8u); if(z.x>uTry) return;
  float most=0.; vec2 uv=vec2(0); float w=0.;
  for(uint k=0u;k<8u;k++){
    vec4 r=rnd(k); float size=(r.z<.025*uLarge?74.:r.z<.09*uLarge?40.:r.z<.30?21.:r.z<.66?11.:5.4)*uHand.x*mix(.75,1.3,r.w);
    vec4 far=textureLod(uWay,r.xy,0.); float fine=far.z; if(size>90.*(1.-fine)+9.) size=mix(size,9.,fine); size*=1.-.45*smoothstep(.72,1.,fine);
    float off=length(textureLod(uOff,r.xy,log2(max(size*.8/uCellMm,1.))).rgb*vec3(1.05,1.25,.8));
    vec2 q=(r.xy-uAt)*uSize/330.; if(length(q)*330.>uReach*(.75+.5*r.w)) continue;
    float score=(off-uBody.w*mix(1.,.6,fine))*pow(size,.36)*(1.+.8*exp(-dot(q,q)))*(1.+1.3*fine);
    if(score>most){ most=score; uv=r.xy; w=size; }
  }
  if(most<=0.) return;
  vec4 r=rnd(20u), q=rnd(21u); vec2 mm=uv*uSize, f=way(mm,w); float a=atan(f.y,f.x)*.5+(r.x-.5)*uHand.w; if(cos(a-.7)<0.!=(r.y<.2)) a+=3.14159265;
  vec2 along=vec2(cos(a),sin(a)), across=vec2(-along.y,along.x); float lod=log2(max(w*.3/uSeeMm,1.));
  vec3 c=textureLod(uSee,uv,lod).rgb, left=textureLod(uSee,uv+across*w*.42/uSize,lod).rgb, right=textureLod(uSee,uv-across*w*.42/uSize,lod).rgb, on=textureLod(uSee,uv+along*w*.8/uSize,lod).rgb;
  w=max(w*mix(1.,.24,smoothstep(.07,.30,max(max(distance(c,left),distance(c,right)),distance(c,on)*.7))),min(w,4.)); // a smaller brush near an edge
  lod=log2(max(w*.35/uSeeMm,1.)); c=textureLod(uSee,uv,lod).rgb;
  float vary=uHand.z*textureLod(uWay,uv,0.).w*2.*mix(.55,1.,smoothstep(4.,16.,w));
  vec3 one=vec3(1)*(q.x-.5)*.12+vec3(.6,-.1,-.7)*(q.y-.5)*.17+vec3(-.45,.35,-.2)*(q.z-.5)*.12;
  b2=vec4(clamp(c+one*vary,0.,1.),1); b3=vec4(clamp(mix(c,r.z<.5?left:right,.6)-one*vary*.8+vec3(.05)*(r.w-.4)*vary,0.,1.),1);
  b0=vec4(mm-along*w*.5,a,0.);
  b1=vec4(w,min(w*uHand.y*mix(.55,1.5,q.w)*mix(1.25,.7,smoothstep(8.,50.,w)),260.),r.w*97.+q.x*13.,uBody.x*(.35+.9*lum(c))*mix(.7,1.3,z.y)*pow(w/14.,.55));
}`;

/** The strip of canvas that every brush went over in this step. */
export const STROKE = HEAD + `
layout(location=0) in vec4 a0; layout(location=1) in vec4 b0; layout(location=2) in vec4 b1; layout(location=3) in vec4 b2; layout(location=4) in vec4 b3;
uniform vec2 uSize; out vec2 vAt; flat out vec4 vBrush; flat out vec3 vOne,vTwo;
void main(){
  bool now=(gl_VertexID>>1)==1; float side=float(gl_VertexID&1)*2.-1.; vec4 e=now?b0:a0;
  vBrush=b1; vOne=b2.rgb; vTwo=b3.rgb; vAt=vec2(side,e.w);
  if(b1.y<=0.||b0.w<=a0.w){ gl_Position=vec4(2,2,2,1); return; } // resting, or has just been dipped
  gl_Position=vec4((e.xy+vec2(-sin(e.z),cos(e.z))*side*b1.x*.5)/uSize*2.-1.,0,1);
}`;
export const BRISTLES = HEAD + `
in vec2 vAt; flat in vec4 vBrush; flat in vec3 vOne,vTwo; uniform float uDry,uPxMm;
layout(location=0) out vec4 oColour; layout(location=1) out vec4 oHeight;
void main(){
  float w=vBrush.x,len=vBrush.y,s=vAt.y,x=vAt.x*w*.5; vec2 seed=vec2(vBrush.z*.37,vBrush.z*.71);
  vec4 hair=texture(uGrain,vec2(x*.85+s*.012,s*.028)/256.*vec2(1,1)+seed), lock=texture(uGrain,vec2(x*.24,s*.02)/256.+seed.yx);
  float n=hair.r*.6+lock.b*.4, load=1.-s/len;
  float round_=(1.-sqrt(max(1.-vAt.x*vAt.x,0.)))*w*.5;
  float in_=s-round_-(.05+.5*lock.a*hair.b)*min(w,16.)*.5, out_=len-s-round_*.9-(lock.r*.9+hair.a*.4)*min(w*.6,20.);
  float rim=w*.5-abs(x)-(.03+texture(uGrain,vec2(s*.035,sign(x)*9.)/256.+seed).g*.17)*min(w,24.);
  float soft=max(.75/uPxMm,.35), cover=smoothstep(-soft,soft,min(min(in_*.7,out_*.6),rim));
  cover*=smoothstep(uDry-.12,uDry+.12,n+load*.85-.12);
  if(cover<.02) discard;
  float ridge=smoothstep(max(w*.17,1.6),0.,rim)*.55+smoothstep(w*.3,0.,out_)*.4;
  float h=vBrush.w*(.42+1.1*(hair.r*.5+lock.b*.5)*(1.-.35*ridge)+ridge)*(.55+.45*load);
  vec3 c=mix(vOne,vTwo,smoothstep(.42,.66,lock.b*.75+hair.b*.25)); c*=1.+(hair.r-.5)*.1;
  oColour=vec4(c,cover); oHeight=vec4(h,n,0,cover*.86);
}`;

/** The canvas on the wall, with the light where the pointer is, a hand's width in front of it. */
export const SHOW = HEAD + `
in vec2 vUv; out vec4 o; uniform sampler2D uCan,uHigh; uniform vec2 uSize,uPx,uAt; uniform vec4 uLamp; uniform float uPxMm;
float cloth(vec2 m){ vec2 q=m*2.1; float a=sin(q.x*3.14159)*sin(q.y*3.14159); return a*.5+(textureLod(uGrain,vec2(m.x*.05,m.y*1.1)/256.,0.).r+textureLod(uGrain,vec2(m.x*1.1,m.y*.05)/256.+.3,0.).r-1.)*.8; }
float high(vec2 uv){ float h=texture(uHigh,uv).r; if(h<.9) h+=cloth(uv*uSize)*.13*smoothstep(.9,.0,h); return h; }
void main(){
  vec2 e=uPx, m=vUv*uSize; vec3 c=texture(uCan,vUv).rgb;
  float x0=high(vUv-vec2(e.x,0)),x1=high(vUv+vec2(e.x,0)),y0=high(vUv-vec2(0,e.y)),y1=high(vUv+vec2(0,e.y)),h=high(vUv);
  float X0=texture(uHigh,vUv-vec2(e.x*3.,0)).r,X1=texture(uHigh,vUv+vec2(e.x*3.,0)).r,Y0=texture(uHigh,vUv-vec2(0,e.y*3.)).r,Y1=texture(uHigh,vUv+vec2(0,e.y*3.)).r;
  vec2 g=(vec2(x1-x0,y1-y0)*.62+vec2(X1-X0,Y1-Y0)*.2)*uPxMm*.5;
  vec3 n=normalize(vec3(-g,1)), l=vec3(uAt*uSize-m,150.); float d=length(l); l/=d; l=normalize(l+vec3(0,0,.12));
  float lit=max(dot(n,l),0.)/l.z, groove=clamp((X0+X1+Y0+Y1)*.25-h,0.,2.);
  vec3 a=c*c; // near enough to linear
  a*=mix(vec3(1),uLamp.rgb,.16)*(1.+(clamp(lit,.25,2.1)-1.)*uLamp.w)*(1.-.22*groove);
  vec3 q=normalize(l+vec3((.5-vUv)*vec2(.5,.35),1.)); float s=pow(max(dot(n,q),0.),46.), flat_=pow(max(q.z,0.),46.);
  a+=uLamp.rgb*max(s-flat_*.8,0.)*.2*smoothstep(.1,.7,h);
  vec2 t=uAt*uSize-m; a+=uLamp.rgb*(a+.06)*(.22*exp(-dot(t,t)/900.)+.10*exp(-dot(t,t)/22000.)); // the light itself, before anybody has painted it
  o=vec4(sqrt(clamp(a,0.,1.)),1);
}`;
export const COPY = HEAD + `in vec2 vUv; layout(location=0) out vec4 a; layout(location=1) out vec4 b; uniform sampler2D uCan,uHigh; void main(){ a=texture(uCan,vUv); b=texture(uHigh,vUv); }`;
