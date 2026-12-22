// Every shader in the piece. Geometry lives in textures ("geometry images"):
// one pass writes positions, one writes normals, and the meshes only fetch.
'use strict';

const GRID = { flesh: { u: 768, v: 36, k: 8 }, shell: { u: 512, v: 160, k: 5 }, soft: { u: 192, v: 12 } };

const GLSL = (() => {
  const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube; precision highp sampler2DShadow;
const float PI=3.14159265359, TAU=6.28318530718;
`;

  const FULL = HEAD + `out vec2 vUV; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); vUV=p*.5+.5; gl_Position=vec4(p,1,1); }`;

  // ---------------------------------------------------------------- textures
  const NOISE = HEAD + `in vec2 vUV; out vec4 o; uniform float uSeed;
uint h2(uvec2 q){ q=1103515245u*((q>>1u)^(q.yx)); return 1103515245u*(q.x^(q.y>>3u)); }
vec2 grad(ivec2 i,int per,float s){ i=((i%per)+per)%per; uint h=h2(uvec2(i)+uvec2(uint(s*97.),uint(s*31.)+uint(per)*7u)); float a=float(h&65535u)/65535.*TAU; return vec2(cos(a),sin(a)); }
float gn(vec2 p,int per,float s){ ivec2 i=ivec2(floor(p)); vec2 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(dot(grad(i,per,s),f),dot(grad(i+ivec2(1,0),per,s),f-vec2(1,0)),u.x),mix(dot(grad(i+ivec2(0,1),per,s),f-vec2(0,1)),dot(grad(i+ivec2(1,1),per,s),f-vec2(1,1)),u.x),u.y); }
float fbm(vec2 p,float s){ float a=.5,r=0.; int per=4; for(int i=0;i<6;i++){ r+=a*gn(p*float(per),per,s+float(i)); a*=.52; per*=2; } return r; }
float cell(vec2 p,int per,float s){ p*=float(per); ivec2 i=ivec2(floor(p)); vec2 f=fract(p); float a=9.,b=9.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 g=ivec2(x,y); vec2 r=vec2(g)+.5+.45*grad(i+g,per,s)-f; float d=dot(r,r); if(d<a){b=a;a=d;}else if(d<b)b=d; } return sqrt(b)-sqrt(a); }
void main(){ float e=1./512.; float h=fbm(vUV,uSeed);
  o=vec4(h*1.15+.5,(fbm(vUV+vec2(e,0),uSeed)-h)/e,(fbm(vUV+vec2(0,e),uSeed)-h)/e,cell(vUV,14,uSeed+40.)); }`;

  // Light focused by a rippling surface: brightness is one over the determinant
  // of the ray map, so the bright folds are real caustics. Integer wave vectors keep it tileable.
  const CAUSTIC = HEAD + `in vec2 vUV; out vec4 o; uniform float uT;
void main(){ vec2 x=vUV*TAU; float a=0.,b=0.,c=0.; vec2 g=vec2(0);
  for(int i=0;i<9;i++){ float f=float(i); vec2 k=vec2(int[](1,-2,3,2,-3,4,-1,5,-4)[i],int[](2,1,1,-3,2,1,4,-2,-3)[i]); float l=length(k);
    float p=dot(k,x)+f*2.1-uT*.55*sqrt(l)*((i&1)==0?1.:-1.); float A=.62/(l*l)*cos(p); g+=-k*.62/(l*l)*sin(p); a-=k.x*k.x*A; b-=k.x*k.y*A; c-=k.y*k.y*A; }
  float s=.52; float det=(1.+s*a)*(1.+s*c)-s*s*b*b; float I=.17/(abs(det)+.10);
  o=vec4(vec3(I),1); }`;

  // ---------------------------------------------------------------- geometry
  const FLESH_POS = HEAD + `out vec4 o; uniform float uT,uR,uClench,uBreath; uniform sampler2D uState,uNoise; uniform vec2 uStateSize;
const int U=${GRID.flesh.u},VN=${GRID.flesh.v};
vec4 state(float u,float v,float k){ float n=float(${GRID.soft.v}); return texture(uState,vec2(u,(k*n+.5+v*(n-1.))/uStateSize.y)); }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy); float u=float(q.x)/float(U); int ki=q.y/VN; float k=float(ki),v=float(q.y-ki*VN)/float(VN-1);
  float th=u*TAU,s=sin(th),c=cos(th); vec4 st=state(u,v,min(k,7.)); vec3 P;
  if(ki==7){ // the body underneath, a slack cushion with a hollow in it
    float r=v*3.4; float n=textureLod(uNoise,vec2(c,s)*r*.12+.3,1.).r-.5; float y=-.62+.03*r*r+.35*n*smoothstep(.3,1.5,r)-.25*exp(-r*r*5.)*(1.-uR)-1.1*pow(smoothstep(.72,1.,v),2.);
    P=vec3(c*r*.95,y+.03*sin(uT*.8-r*2.),s*r*1.1);
  } else {
    float cl=clamp(st.w+uClench,0.,1.3); float back=.5-.5*s;
    float r0=.13+uR*.80+k*(.37-.02*uR); float len=(.60+.175*k)*(1.-.30*cl)*(1.+.03*uBreath);
    float a0=mix(1.05,1.45,back)-.05*k+.2*cl, a1=mix(.28,1.05,back)-.23*k+1.25*cl+.06*uBreath;
    float da=a1-a0; if(abs(da)<1e-3)da=1e-3; float a=a0+da*v;
    float r=r0+len*(sin(a)-sin(a0))/da, y=-.60+.06*k+.012*k*k+len*(cos(a0)-cos(a))/da;
    vec2 nn=vec2(-sin(a),cos(a));
    float n1=floor(6.+1.75*k), w=uT*(.42+.03*k);
    float irr=1.+.45*sin(3.*th+k*2.1+uT*.11)+.25*sin(5.*th-k*1.3);
    float p1=n1*th+1.15*sin(2.*th+k*1.7)+.9*sin(3.*th-k*2.3)-w;
    float p2=(3.*n1+1.)*th+1.6*sin(p1)+k-w*1.3, p3=(4.*n1+3.)*th+1.7*sin(p2)+2.*k-w*1.7;
    float A=(.105+.042*k)*irr*(1.-.45*cl); float v2=v*v;
    float A1=A*pow(v,1.5),A2=.80*A*v2*v,A3=.30*A*v2*v2*v2;
    float on=A1*sin(p1)+A2*sin(p2)+A3*sin(p3), ot=-.46*(A1*sin(2.*p1)+1.25*A2*sin(2.*p2)+A3*sin(2.*p3));
    // the hem is lobed and fringed, so no edge is ever a clean cut
    float fr=v2*len*(.075*sin(p1*1.0+1.9)*irr+.050*sin(p2+2.2)+.020*sin(p3*1.0+.7)); r+=cos(a)*fr; y+=sin(a)*fr;
    r+=nn.x*on; y+=nn.y*on;
    vec2 tan2=vec2(-s,c);
    P=vec3((c*r+tan2.x*ot)*.96,y,(s*r+tan2.y*ot)*1.10-.05*k);
  }
  P+=st.xyz*(.15+.85*v); o=vec4(P,1); }`;

  const SHELL_POS = HEAD + `out vec4 o; uniform sampler2D uNoise,uNoise2;
const int U=${GRID.shell.u},VN=${GRID.shell.v};
float N(vec2 p){ return textureLod(uNoise,p,0.).r-.5; }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy); float u=float(q.x)/float(U); int ki=q.y/VN; float v=float(q.y-ki*VN)/float(VN-1); float th=u*TAU,s=sin(th),c=cos(th); vec3 P;
  float lump=1.+.05*sin(3.*th+.6)+.035*sin(5.*th+2.)+.02*sin(11.*th);
  vec2 d=vec2(c*4.75*(1.-.24*smoothstep(.2,1.,-s)),s*5.5)*lump;
  if(ki==4){ // the bed
    float q1=.86+.42*v+7.5*v*v*v; vec2 xz=mix(d*q1,vec2(c,s)*5.*q1,smoothstep(1.,3.,q1)); float h=N(xz*.035)*2.6+N(xz*.13+.4)*.8+N(xz*.5)*.16;
    h=h*smoothstep(1.,2.4,q1)+.56*exp(-pow((q1-1.10)*4.2,2.))*(1.+1.6*N(xz*.21+.7))-.70-1.6*smoothstep(1.02,.86,q1);
    P=vec3(xz.x,h,xz.y);
  } else {
    bool up=ki>1,outer=(ki&1)==1; float sg=up?1.:-1.;
    float rimw=.17*sin(4.*th+1.)+.10*sin(7.*th+.3)+.05*sin(13.*th); float bowl=1.-pow(v,up?1.9:2.3);
    float y=sg*(up?1.2:1.75)*bowl+rimw*v*v*v; P=vec3(d.x*v,y,d.y*v);
    if(outer){
      vec2 xz=P.xz; float n=N(xz*.05+float(ki)*.31),n2=N(xz*.17+.17),n3=N(xz*.7);
      float ph=v*8.5+n*2.6+n2*1.1,saw=fract(ph),id=floor(ph),rnd=fract(sin(id*12.7+float(ki))*43.7); float am=.55+.75*rnd;
      float flute=.5+.30*sin(th*(17.+floor(rnd*9.))+id*2.1+n2*9.)+1.1*N(vec2(th*1.9+id*.37,v*.7+.3)); float leaf=pow(saw,1.35)*(.62+.38*flute); float close=1.-pow(smoothstep(.86,1.,v),1.6);
      float lift=.06+.30*bowl+.235*am*leaf+n*.55*bowl+n2*.12+n3*.035; P.y+=sg*lift*close; P.xz*=1.+.050*am*leaf*v*(.4+.6*close)+.012*n3*close+.030*flute*smoothstep(.9,1.,v);
    } else { P.y+=sg*.05*N(P.xz*.10)*bowl; }
  }
  o=vec4(P,1); }`;

  // Normal in xyz; w is how sunken the point is (valley > 0) seen from the normal's side.
  const NORMALS = HEAD + `out vec4 o; uniform sampler2D uPos; uniform ivec2 uGrid; 
vec3 at(int i,int j,int k){ return texelFetch(uPos,ivec2((i+uGrid.x)%uGrid.x,k*uGrid.y+clamp(j,0,uGrid.y-1)),0).xyz; }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy); int k=q.y/uGrid.y,j=q.y-k*uGrid.y,i=q.x; vec3 P=at(i,j,k);
  vec3 du=at(i+1,j,k)-at(i-1,j,k), dv=at(i,j+1,k)-at(i,j-1,k); if(dot(du,du)<1e-10)du=vec3(-sin(float(i)/float(uGrid.x)*TAU),0,cos(float(i)/float(uGrid.x)*TAU));
  vec3 n=normalize(cross(dv,du)+vec3(0,1e-9,0)); int e=uGrid.x/110;
  vec3 m=(at(i+e,j,k)+at(i-e,j,k)+at(i,j+3,k)+at(i,j-3,k))*.25-P; o=vec4(n,dot(m,n)/(length(at(i+e,j,k)-at(i-e,j,k))+.02)); }`;

  // Damped springs coupled to their neighbours. The pointer drags whatever it passes over.
  const SOFT = HEAD + `layout(location=0) out vec4 oD; layout(location=1) out vec4 oV; uniform sampler2D uD,uV,uPos; uniform vec3 uTouch,uDrag; uniform float uPress,uDt,uJolt;
const ivec2 S=ivec2(${GRID.soft.u},${GRID.soft.v}); const ivec2 G=ivec2(${GRID.flesh.u},${GRID.flesh.v});
vec4 D(int i,int j,int k){ return texelFetch(uD,ivec2((i+S.x)%S.x,k*S.y+clamp(j,0,S.y-1)),0); }
void main(){ ivec2 q=ivec2(gl_FragCoord.xy); int k=q.y/S.y,j=q.y-k*S.y; float v=float(j)/float(S.y-1);
  vec4 d=D(q.x,j,k),w=texelFetch(uV,q,0); vec4 lap=D(q.x+1,j,k)+D(q.x-1,j,k)+D(q.x,j+1,k)+D(q.x,j-1,k)-4.*d;
  vec3 P=texelFetch(uPos,ivec2(q.x*G.x/S.x,k*G.y+j*(G.y-1)/(S.y-1)),0).xyz; vec3 r=P-uTouch; float g=exp(-dot(r,r)*2.6)*uPress;
  vec4 acc=lap*vec4(vec3(150.),260.)-d*mix(140.,46.,v)-w*7.5; acc.xyz+=g*(uDrag*26.+normalize(vec3(r.x,-.55,r.z)+1e-4)*20.); acc.w+=g*8.+uJolt*exp(-dot(P,P)*.12)*160.;
  w+=acc*uDt; d+=w*uDt; oD=clamp(d,-1.2,1.2); oV=clamp(w,-30.,30.); }`;

  // ---------------------------------------------------------------- lighting
  const LIGHT = `
uniform float uT,uDim,uCausAmt; uniform vec3 uCam,uL,uGlow; uniform vec4 uPearl,uSpot; uniform mat4 uLVP;
uniform sampler2D uNoise,uNoise2,uCaus,uFilm,uShadowRaw; uniform sampler2DShadow uShadow; uniform vec4 uFog;
float sq(float x){return x*x;}
vec3 film(float t,float c){ return texture(uFilm,vec2(t,clamp(c,.01,.99))).rgb*2.5; }
// Looking up from the bottom of the sea: one bright, wobbling window, and murk.
vec3 env(vec3 d,float rough){
  vec3 c=mix(vec3(.016,.013,.008),vec3(.022,.040,.034),smoothstep(-.7,.7,d.y));
  vec2 q=d.xz/(abs(d.y)+.4); float w=(textureLod(uNoise,q*.42+vec2(uT*.013,-uT*.009),rough*6.).r-.5)*.30;
  float e=mix(.02,.42,rough); float win=smoothstep(.83-e,.83+e,dot(d,uL)+w);
  float ca=textureLod(uCaus,q*.35,1.5+rough*6.).r; c+=win*vec3(2.3,2.75,2.55)*mix(1.,.45+1.1*ca,1.-rough);
  float rim=smoothstep(.55,1.,dot(d,normalize(vec3(.85,.10,-.52)))); c+=rim*vec3(.50,.34,.17)*.9;
  return c; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float shadowAt(vec3 P,vec3 N,out float thick){ vec4 q=uLVP*vec4(P+N*.035,1); vec3 s=q.xyz*.5+.5; thick=0.; if(s.x<0.||s.x>1.||s.y<0.||s.y>1.)return 1.;
  float a=ign(gl_FragCoord.xy)*TAU,r=0.; mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a));
  const vec2 K[5]=vec2[](vec2(.2,.3),vec2(-.6,.3),vec2(.35,-.7),vec2(-.45,-.55),vec2(.9,.15));
  for(int i=0;i<5;i++) r+=texture(uShadow,vec3(s.xy+R*K[i]*.0036,s.z-.0012));
  float z=0.; for(int i=1;i<3;i++) z+=max(0.,s.z-textureLod(uShadowRaw,s.xy+R*K[i]*.004,0.).r); thick=z*13.; return r/5.; }
float caustic(vec3 P){ vec3 u=normalize(cross(uL,vec3(0,0,1))),w=cross(u,uL); vec2 q=vec2(dot(P,u),dot(P,w))*.135; return mix(1.,.25+texture(uCaus,q).r*1.25,uCausAmt); }
float spot(vec3 P){ vec3 r=P-uSpot.xyz; r-=uL*dot(r,uL); return mix(.022,1.,exp(-dot(r,r)/(uSpot.w*uSpot.w))); }
float ggx(vec3 N,vec3 V,vec3 L,float a){ vec3 H=normalize(L+V); float nh=max(dot(N,H),0.),nl=max(dot(N,L),0.),nv=max(dot(N,V),.05); a*=a; float d=nh*nh*(a*a-1.)+1.; return a*a/(PI*d*d)*nl/(4.*mix(nl*nv,1.,.35)+.05); }
vec3 fog(vec3 c,vec3 P){ vec3 v=P-uCam; float d=length(v); vec3 dir=v/d; float f=1.-exp(-d*uFog.w); vec3 fc=uFog.rgb*(1.+2.2*smoothstep(-.3,.9,dir.y))*(.35+.65*uDim); return mix(c,fc,f*f); }
// The pearl is a sphere, so its reflection and its contact shadow are exact.
float pearlHit(vec3 P,vec3 d){ vec3 o=P-uPearl.xyz; float b=dot(o,d),c=dot(o,o)-uPearl.w*uPearl.w,h=b*b-c; return h>0.&&b<0.?smoothstep(0.,.25*uPearl.w*uPearl.w,h):0.; }
float pearlAO(vec3 P,vec3 N){ vec3 d=uPearl.xyz-P; float l=length(d)+1e-4; return 1.-max(0.,dot(N,d/l))*sq(min(1.,uPearl.w/l))*.92; }
vec3 pearlGlow(vec3 P,vec3 N){ vec3 d=uPearl.xyz-P; float l2=dot(d,d)+.05; return uGlow*sq(dot(N,d/sqrt(l2))*.5+.5)/(l2+.35); }
`;

  const MESH_VS = HEAD + `uniform sampler2D uPos,uNrm; uniform mat4 uVP; uniform ivec2 uGrid; uniform int uK0; uniform float uHinge;
out vec3 vP,vN,vT; out vec3 vQ; out float vC; flat out int vK;
void main(){ int i=gl_VertexID%(uGrid.x+1),j=gl_VertexID/(uGrid.x+1); vK=uK0+gl_InstanceID; int y=vK*uGrid.y+j,x=i%uGrid.x;
  vec3 P=texelFetch(uPos,ivec2(x,y),0).xyz; vec4 N=texelFetch(uNrm,ivec2(x,y),0);
  vec3 T=texelFetch(uPos,ivec2((x+1)%uGrid.x,y),0).xyz-texelFetch(uPos,ivec2((x+uGrid.x-1)%uGrid.x,y),0).xyz;
  if(uHinge!=0.&&(vK==2||vK==3)){ float c=cos(uHinge),s=sin(uHinge); mat3 R=mat3(1,0,0, 0,c,s, 0,-s,c); vec3 h=vec3(0,.12,-5.15); P=R*(P-h)+h; N.xyz=R*N.xyz; T=R*T; }
  vP=P; vN=N.xyz; vT=T; vC=N.w; vQ=vec3(float(i)/float(uGrid.x),float(j)/float(uGrid.y-1),float(vK)); gl_Position=uVP*vec4(P,1); }`;

  const DEPTH_FS = HEAD + `void main(){}`;

  const FLESH_FS = cheap => HEAD + (cheap ? '#define CHEAP\n' : '') + LIGHT + `in vec3 vP,vN,vT,vQ; in float vC; flat in int vK; out vec4 o; uniform float uFlush,uHue;
void main(){ vec3 V=uCam-vP; float dist=length(V); V/=dist; vec3 N=normalize(vN); float side=dot(N,V)<0.?-1.:1.; N*=side; float cav=vC*side;
  float u=vQ.x,v=vQ.y,k=vQ.z; bool body=vK==7; if(body){k=0.;}
  vec2 a=vec2(floor(9.+3.*k)*u,v*.8+k*.37), b=vec2(floor(40.+9.*k)*u,v*1.4+k*.21); if(body){ a=vP.xz*.3; b=vP.xz*vec2(1.7,.5); }
  vec4 na=texture(uNoise,a),nb=texture(uNoise2,b);
#ifndef CHEAP
  vec3 T=normalize(vT+1e-6),B=cross(N,T); float bs=mix(.030,.010,smoothstep(.75,1.,v));
  N=normalize(N-T*(na.y*.02+nb.y*bs)*1.0-B*(na.z*.018+nb.z*bs*.35));
#endif
  // cream at the root, oyster grey, then ink at the frill with a bright hem
  float t=v+(na.x-.5)*.34+(nb.x-.5)*.10-.035*k; 
  float kk=k/6.; vec3 cream=mix(vec3(.90,.66,.47),vec3(.66,.60,.50),kk),grey=mix(vec3(.62,.56,.45),vec3(.27,.32,.30),kk),ink=mix(vec3(.040,.018,.034),vec3(.010,.022,.034),clamp(na.x*1.6-.3+.12*sin(k*2.4),0.,1.));
  vec3 col=mix(cream,grey,smoothstep(.18,.66,t+.03*k)); float inkv=smoothstep(.50,.90,t+.022*k)*(vK==0?.72:1.);
  float speck=smoothstep(.10,.03,nb.w)*smoothstep(.30,.62,t); inkv=max(inkv,speck*.75); if(body){ inkv=0.; float gill=texture(uNoise2,vec2(u*30.,v*.9)).r; col=mix(cream,grey,.3+.5*na.x)*(.42+.55*smoothstep(.25,.75,gill)); N=normalize(N+normalize(vT+1e-6)*(gill-.5)*.7); }
  col=mix(col,ink,inkv); float hem=smoothstep(.95,.99,v+(nb.x-.5)*.03)*(body?0.:1.); col=mix(col,mix(vec3(.80,.74,.52),vec3(.55,.72,.62),kk),hem*.80);
  float ao=body?.30:mix(.06,1.,smoothstep(-.05,.72,v)); ao*=clamp(1.-cav*2.4,.18,1.25); ao*=pearlAO(vP,N);
  float nv=max(dot(N,V),0.),fr=.03+.97*pow(1.-nv,5.); float th; float sh=shadowAt(vP,N,th); float sp=spot(vP)*uDim; float ca=caustic(vP);
  vec3 key=vec3(2.35,2.32,1.98)*sp; float nl=dot(N,uL);
  vec3 lit=key*sh*ca*smoothstep(-.25,1.,nl)*max(nl+.25,0.)/1.25;
  float thin=mix(.35,1.,v)*(1.-.75*inkv); vec3 tr=exp(-(th+.05)*vec3(1.1,2.3,4.2))*thin*max(0.,.55-.45*nl);
  lit+=key*tr*vec3(1.,.62,.34)*1.25*(body?.2:1.);
  vec3 amb=mix(vec3(.026,.018,.010),vec3(.040,.092,.096),N.y*.5+.5)*(.12+sp*1.4);
  vec3 c=col*(lit*mix(.35,1.,ao)+amb*ao+pearlGlow(vP,N)*(1.+thin*.5));
  // blood under the skin when stroked
  c*=mix(vec3(1),vec3(1.12,.95,.86),uFlush*(1.-inkv));
  // wet film, and the same interference that will colour the pearl
  vec3 R=reflect(-V,N); vec3 ir=mix(vec3(1),film(fract(.22+.30*na.x+.18*v+.05*k+uHue),nv),.78)*vec3(.92,1.,.97); float irid=mix(.14,1.,inkv)*(1.-hem);
  float occ=ao*ao; vec3 sky=env(R,.30)*sp*occ;
#ifndef CHEAP
  float ph=pearlHit(vP,R); sky=mix(sky,uGlow*1.5+vec3(.35)*sp,ph*.8);
  c+=ggx(N,V,uL,.34)*key*sh*mix(.6,1.,ca)*(.045+.26*irid*ir)*1.6;
  c+=ggx(N,V,uL,.13)*key*sh*.030;
#endif
  c+=sky*(fr*1.1+irid*ir*(.12+.42*pow(1.-nv,2.)));
  o=vec4(fog(c,vP),dist); }`;

  const SHELL_FS = cheap => HEAD + (cheap ? '#define CHEAP\n' : '') + LIGHT + `in vec3 vP,vN,vT,vQ; in float vC; flat in int vK; out vec4 o; uniform float uHue,uLeak,uHinge;
void main(){ vec3 V=uCam-vP; float dist=length(V); V/=dist; vec3 N=normalize(vN); float sd=dot(N,V)<0.?-1.:1.; N*=sd; float cav=vC*sd; float th; float sp=spot(vP)*uDim;
  bool inner=(vK&1)==0&&vK!=4; vec2 q=vQ.xy; vec3 c; float a0=q.x*TAU; vec2 pl=vec2(cos(a0),sin(a0))*q.y;
  vec3 T=normalize(vT+1e-6),B=cross(N,T);
  if(inner){ // mother of pearl
    vec4 n=texture(uNoise,pl*.34+.2),m=texture(uNoise2,vec2(q.y*3.+n.x*.7,q.x*2.)); float gl=texture(uNoise2,vec2(q.y*17.+n.x*2.,q.x*3.)).r;
    N=normalize(N+T*(n.y*.035)+B*(n.z*.035+(gl-.5)*.05)); float nv=max(dot(N,V),0.);
    float flow=textureLod(uNoise,pl*.21+.4,3.).r; vec3 f=mix(vec3(1),film(fract(.18+.95*flow+.10*n.x+.05*m.x+q.y*.16+uHue+dot(normalize(uL+V),T)*.30),nv),.38);
    vec3 base=mix(vec3(.66,.64,.60),vec3(.10,.115,.15),smoothstep(.70,1.02,q.y+.22*(n.x-.5)))*(.86+.28*gl); float sh=shadowAt(vP,N,th); float nl=max(dot(N,uL),0.);
    vec3 key=vec3(3.4,3.5,3.2)*sp; float ao=mix(.55,1.,q.y); vec3 R=reflect(-V,N);
    c=base*mix(vec3(1),f,.60)*(key*sh*caustic(vP)*nl*.34+vec3(.05,.065,.06)*(.3+sp)*ao+pearlGlow(vP,N)*1.3);
    c+=f*(env(R,.42)*.62+env(R,.10)*.16)*(.12+sp)*ao*mix(.35,1.,sh); c+=ggx(N,V,uL,.36)*key*sh*f*.30;
    vec3 tc=vec3(0,.3,0)-vP; float dl=length(tc); tc/=dl; c+=base*f*vec3(1.,.80,.55)*uLeak*(max(dot(N,tc),0.)*.75+.25*pow(max(dot(R,tc),0.),3.))*2.6/(1.+.05*dl*dl);
  } else if(vK==4){ // mud
    vec4 n1=texture(uNoise,vP.xz*.11),n2=texture(uNoise2,vP.xz*.43),n3=texture(uNoise,vP.xz*1.9);
    N=normalize(N-vec3(n1.y*.018+n2.y*.030+n3.y*.022,0.,n1.z*.018+n2.z*.030+n3.z*.022)); float nv=max(dot(N,V),0.); float sh=shadowAt(vP,N,th);
    float wet=smoothstep(.40,.62,n1.x+.3*(n2.x-.5)); vec3 mud=mix(vec3(.090,.066,.040),vec3(.036,.027,.018),wet)*(.7+.7*n2.x);
    vec3 key=vec3(3.2,3.4,3.)*sp; float nl=max(dot(N,uL),0.); c=mud*(key*sh*caustic(vP)*nl*1.3+vec3(.10,.13,.11)*(.25+sp));
    vec3 R=reflect(-V,N); float fr=.03+.97*pow(1.-nv,5.); c+=env(R,mix(.6,.14,wet))*fr*(.25+sp)*mix(.35,1.,wet)*.9; c+=ggx(N,V,uL,mix(.55,.22,wet))*key*sh*.05;
    c+=uLeak*vec3(.95,.72,.42)*mud*6.*exp(-sq(max(0.,length(vP.xz/vec2(4.75,5.5))-1.))*2.)*smoothstep(-2.,3.,vP.z);
  } else { // the outside: chalk, weed and mud
    vec4 n1=texture(uNoise,pl*1.3+float(vK)*.2),n2=texture(uNoise2,pl*4.),n3=texture(uNoise,pl*13.);
    N=normalize(N-T*(n1.y*.03+n2.y*.05+n3.y*.03)-B*(n1.z*.03+n2.z*.05+n3.z*.03)); float nv=max(dot(N,V),0.); float sh=shadowAt(vP,N,th);
    float rim=smoothstep(.72,1.,q.y); vec3 chalk=mix(vec3(.23,.215,.18),vec3(.40,.38,.32),n2.x*n1.x*2.); chalk=mix(chalk,vec3(.085,.10,.045),smoothstep(.52,.70,n1.x)*.8); chalk=mix(chalk,vec3(.10,.07,.085),rim*.5*n2.x);
    float up=N.y*.5+.5; float mudm=smoothstep(.42,.66,n1.x*.6+n2.x*.35+up*.22-cav*-.8-rim*.12); chalk=mix(chalk,vec3(.060,.044,.028),mudm);
    float ao=clamp(1.-cav*3.5,.15,1.3); vec3 key=vec3(3.2,3.4,3.)*sp; float nl=max(dot(N,uL),0.);
    c=chalk*(key*sh*caustic(vP)*nl*1.15+vec3(.11,.14,.12)*(.3+sp)*ao); vec3 R=reflect(-V,N); c+=env(R,.4)*(.02+.5*pow(1.-nv,5.))*ao*(.3+sp); c+=ggx(N,V,uL,.4)*key*sh*mix(.03,.06,mudm);
    c+=uLeak*vec3(1.,.74,.42)*smoothstep(.93,1.,q.y)*.9*smoothstep(-.6,.6,vP.z)*chalk*4.;
  }
  o=vec4(fog(c,vP),dist); }`;

  // ---------------------------------------------------------------- the pearl
  const PEARL_COMMON = `
uniform vec4 uStrip[13],uBand[13]; uniform float uRad[13]; uniform int uCoat; uniform float uP; uniform sampler2D uStrips;
// uStrip: start angle, direction, turns. uBand: first colatitude, drop per turn, half height.
float turnAt(vec3 d,int n,out float g){ g=acos(clamp(d.z,-1.,1.)); return fract((uStrip[n].x-atan(d.y,d.x))/TAU); }
float sweep(vec3 d,int n){ float g,t=turnAt(d,n,g),T=uStrip[n].z; float i=T>1.5&&g<uBand[n].x-uBand[n].y*(.5+t)?1.:0.; float s=(i+t)/T; return uStrip[n].y<0.?1.-s:s; }
`;
  const PEARL_VS = HEAD + PEARL_COMMON + `uniform mat4 uVP; uniform mat3 uRot; uniform vec4 uBall; uniform float uMud; uniform sampler2D uNoise; out vec3 vL,vP; out float vH;
const int A=128,B=80;
void main(){ int i=gl_VertexID%(A+1),j=gl_VertexID/(A+1); float a=float(i)/float(A)*TAU,b=float(j)/float(B)*PI; vec3 d=vec3(sin(b)*cos(a),sin(b)*sin(a),cos(b)); vL=d;
  float n=textureLod(uNoise,d.xy*.35+d.z*.21,1.).r-.5; float r=1.; float lump=1.+n*.75; float grown=1.;
  if(uCoat>0){ float s=sweep(d,uCoat),c=smoothstep(0.,mix(.30,.06,smoothstep(1.,6.,float(uCoat))),uP-s*mix(.80,.96,smoothstep(1.,6.,float(uCoat)))); c=mix(c,uP,.62*exp(-float(uCoat-1)*.35)); grown=mix(uRad[uCoat-1],uRad[uCoat],min(c,1.))/uRad[uCoat]; }
  float m=uCoat<=1?1.-(uCoat==1?smoothstep(-.005,.05,uP-sweep(d,1))*.75:0.):.25*exp(-float(uCoat-2)*.9); r=grown*mix(1.,lump,m*uMud); vH=n;
  vP=uBall.xyz+uRot*d*r*uBall.w; gl_Position=uVP*vec4(vP,1); }`;

  const PEARL_FS = HEAD + LIGHT + PEARL_COMMON + `in vec3 vL,vP; in float vH; out vec4 o; uniform mat3 uRot; uniform vec4 uBall; uniform float uHue,uFlash,uCut,uStop,uGlowIn; uniform vec3 uCutN; uniform samplerCube uEnv;
vec2 strip(vec3 d,int n,float px){ float g,t=turnAt(d,n,g); vec4 b=uBand[n]; float T=uStrip[n].z; for(int i=0;i<2;i++){ if(float(i)>=T)break; float gc=b.x-b.y*(float(i)+t),v=(g-gc)/b.z; if(abs(v)<.98){ float lod=log2(max(1.,px*96./(2.*b.z))); return vec2(textureLod(uStrips,vec2((float(i)+t)/T,(float(n)-1.+(1.-v)*.5)/12.),lod).r,uStrip[n].y<0.?1.-(float(i)+t)/T:(float(i)+t)/T); } } return vec2(0); }
void main(){ float half_=dot(vL,uCutN); if(uCut>.5&&half_>0.)discard; if(uCut<-.5&&half_<0.)discard;
  vec3 d=normalize(vL),V=uCam-vP; float dist=length(V); V/=dist; vec3 N=normalize(uRot*d); float px=length(fwidth(d));
  float s=uCoat>0?sweep(d,uCoat):1.,cov=uCoat>0?smoothstep(0.,.012,uP-s):0.; bool nacre=uCoat>1||cov>0.;
  vec4 n1=texture(uNoise,d.xy*.62+.13),n2=texture(uNoise2,d.xy*2.3+d.z*.4);
  int top=cov>.5?uCoat:uCoat-1; float th; 
  // mud
  vec4 m1=texture(uNoise2,d.xy*.9+d.z*.5),m2=texture(uNoise,d.xy*2.6-d.z); vec3 Nm=normalize(N-uRot*vec3(m1.yz*.08+m2.yz*.10,0.)); float sp=max(uDim,.12);
  vec3 key=vec3(2.6,2.6,2.35)*sp; float sh=shadowAt(vP,N,th); vec3 R=reflect(-V,Nm);
  vec3 mud=vec3(.10,.066,.036)*(.45+1.1*m1.x)*(key*mix(.5,1.,sh)*max(dot(Nm,uL)+.15,0.)+vec3(.16,.18,.15)*sp)+env(R,.22)*.05*sp+ggx(Nm,V,uL,.28)*key*.06;
  vec3 c=mud;
  if(top>=1){
    float finger=sin((n1.x*3.+d.z*1.5)*46.)*.5+.5; vec3 Nb=normalize(N-uRot*vec3(n1.yz*.010+n2.yz*.004,0.)+uRot*vec3((finger-.5)*.012));
    // emboss of the words set on the surface
    vec2 w=strip(d,top,px); float inkS=w.x; if(top==uCoat) inkS*=smoothstep(0.,.02,uP-w.y);
    if(px<.02){ float e=.012; vec3 tx=normalize(cross(vec3(0,0,1),d)+1e-4),ty=cross(d,tx); float gx=strip(normalize(d+tx*e),top,px).x-strip(normalize(d-tx*e),top,px).x,gy=strip(normalize(d+ty*e),top,px).x-strip(normalize(d-ty*e),top,px).x; if(top==uCoat){ float k=smoothstep(0.,.02,uP-w.y); gx*=k; gy*=k; } Nb=normalize(Nb+uRot*(tx*gx+ty*gy)*.30); }
    float nv=max(dot(Nb,V),0.); float age=float(top)/12.;
    vec3 ov=mix(vec3(1),film(fract(.40+.10*n1.x+.055*float(top)+uHue+.05*finger),mix(nv,1.,.15)),.74);
    vec3 body=mix(vec3(.70,.58,.42),vec3(.90,.87,.82),smoothstep(0.,.45,age)); body*=mix(vec3(1),ov,.20);
    // earlier coats, refracted, sinking
    vec3 vl=transpose(uRot)*(-V),rf=refract(vl,d,1./1.30); float seen=0.; float Rt=1.;
    for(int j=1;j<4;j++){ int q=top-j; if(q<1)break; float Rj=Rt*mix(1.,uRad[q]/uRad[top],.42); float b=dot(d,rf),h=b*b-(1.-Rj*Rj); if(h>0.){ vec3 p=normalize(d+rf*(-b-sqrt(h))); seen+=strip(p,q,px*1.7*float(j)).x*pow(.50,float(j)); } }
    body*=1.-seen*vec3(.42,.50,.55);
    float core=exp(-(uRad[top]-uRad[0])*7.)*smoothstep(.1,1.,-dot(rf,d)); body=mix(body,vec3(.16,.09,.045),core*.8);
    body=mix(body,vec3(.075,.048,.030),inkS*.86);
    vec3 Rr=reflect(-V,Nb); float fr=.045+.955*pow(1.-nv,5.);
    vec3 irr=textureLod(uEnv,Nb,5.5).rgb*.75+vec3(.02,.024,.022)*sp; float nl=dot(Nb,uL); vec3 lit=key*(mix(.25,1.,sh)*pow(smoothstep(-.42,1.10,nl),1.7)*.21)+irr+uGlowIn*vec3(1.,.90,.76)*(.25+.75*nv);
    c=body*lit; vec3 sharp=textureLod(uEnv,Rr,.6).rgb,soft=textureLod(uEnv,Rr,4.2).rgb; 
    c+=ov*soft*(.22+.60*pow(1.-nv,2.))*(1.-.6*inkS)+sharp*(fr*.9+.06); c+=env(Rr,.05)*(fr*.7+.05)*sp; c+=ggx(Nb,V,uL,.34)*key*ov*.10+ggx(Nb,V,uL,.10)*key*.03;
    c+=ov*pow(1.-nv,3.)*.12*sp;
    if(uCoat==1) c=mix(mud,c,cov);
  }
  if(uCoat>0&&uP>0.&&uP<1.){ float f=uP-s; float edge=exp(-abs(f-.004)*140.)+.35*exp(-max(f,0.)*22.)*step(0.,f); c+=edge*film(fract(d.x*1.5+uT*.1),.8)*(.35+.35*n2.x)*1.4; }
  c+=uFlash*(film(fract(uHue+n1.x),.9)*.35+pow(1.-max(dot(N,V),0.),2.)*1.2)*(top>=1?1.:0.);
  o=vec4(mix(fog(c,vP),c,step(.5,abs(uCut)+uStop)),dist); }`;

  // Thousands of aragonite tablets on their way in. Their clock is the stroke, not time.
  const TABLET_VS = HEAD + PEARL_COMMON + `uniform mat4 uVP; uniform mat3 uRot; uniform vec4 uBall; uniform float uT,uDim,uShow; uniform vec3 uCam,uL; uniform sampler2D uFilm; out vec3 vCol; out float vA;
float h(float n){ return fract(sin(n)*43758.5453); }
void main(){ float id=float(gl_InstanceID)+float(uCoat)*913.; float r1=h(id*1.13),r2=h(id*2.71+3.),r3=h(id*3.97+7.),r4=h(id*5.3+1.);
  float T=uStrip[uCoat].z; float s=r1; float t=uStrip[uCoat].y<0.?1.-s:s; float tt=t*T,i=floor(min(tt,T-.001)); float phi=uStrip[uCoat].x-tt*TAU;
  float gm=uBand[uCoat].x-uBand[uCoat].y*(.5+fract(tt)); float g=T>1.5?(i<.5?mix(gm,2.2,r2*r2):gm*sqrt(r2)):acos(1.-1.6*r2);
  vec3 d=vec3(sin(g)*cos(phi),sin(g)*sin(phi),cos(g)); vec3 n=uRot*d; float lead=.10+.16*r3; float f=clamp((uP-(s-lead))/lead,0.,1.);
  float e=f*f*(3.-2.*f); vec3 tgt=uBall.xyz+n*uBall.w*1.005; float R=uBall.w; vec3 up=vec3(0,1,0);
  float an=r4*TAU+r1*3.; vec3 src=uBall.xyz+vec3(cos(an)*(1.5+1.6*r2+R),.2+1.9*r3+R*.6,sin(an)*(1.3+1.4*r2+R)); src+=.12*vec3(sin(uT*.7+id),sin(uT*.5+id*1.7),cos(uT*.6+id*.7));
  vec3 md=mix(src,tgt,.55)+n*(.55+.5*r2)+cross(n,up)*(r4-.5)*1.2; vec3 P=mix(mix(src,md,e),mix(md,tgt,e),e);
  float a1=uT*(.8+r2)+id,a2=uT*(.6+r3)+id*2.; vec3 tn=normalize(vec3(sin(a1),cos(a2),cos(a1))); vec3 nn=normalize(mix(tn,n,smoothstep(.55,1.,f))); vec3 x=normalize(cross(nn,vec3(.31,.2,.9))),y=cross(nn,x);
  int c=gl_VertexID%3,k=gl_VertexID/3; float a=float(k+(c==2?1:0))*TAU/6.; vec2 q=c==0?vec2(0):vec2(cos(a),sin(a)); float size=(.012+.020*r2*r2)*(.55+.45*R)*uShow;
  P+=(x*q.x+y*q.y)*size; vec3 V=normalize(uCam-P); float sp=pow(abs(dot(nn,normalize(uL+V))),26.); float nv=abs(dot(nn,V));
  vCol=texture(uFilm,vec2(fract(r3*.8+nv*.3),nv)).rgb*2.5*(.16+5.*sp)*uDim; vA=smoothstep(0.,.25,f)*(1.-smoothstep(.985,1.,f)); gl_Position=vA<=0.?vec4(2,2,2,1):uVP*vec4(P,1); }`;
  const TABLET_FS = HEAD + `in vec3 vCol; in float vA; out vec4 o; void main(){ o=vec4(vCol*vA,vA*.55); }`;

  // Marine snow and silt: soft round sprites. uKind 0 snow, 1 silt.
  const MOTE_VS = HEAD + `uniform mat4 uVP; uniform vec3 uCam,uRight,uUp,uOrigin; uniform float uT,uAge,uDim,uFocus; uniform int uKind; out vec2 vQ; out float vA,vS;
float h(float n){ return fract(sin(n)*43758.5453); }
void main(){ float id=float(gl_InstanceID); vec3 r=vec3(h(id*1.7+.3),h(id*2.9+5.),h(id*4.3+9.)),P; float size;
  vec2 q=vec2(gl_VertexID==1||gl_VertexID>=4?1.:-1.,(gl_VertexID==2||gl_VertexID==3||gl_VertexID==5)?1.:-1.); if(gl_VertexID==4)q=vec2(1,-1); if(gl_VertexID==3)q=vec2(-1,1);
  if(uKind==0){ vec3 b=vec3(15,8,15); P=fract(r+vec3(sin(uT*.05+id)*.02+uT*.004,-uT*(.006+.006*r.x),cos(uT*.04+id)*.02))*b-vec3(b.x*.5,1.,b.z*.5); float d=distance(P,uCam); float coc=abs(1./d-1./uFocus); size=.007+.012*r.y+coc*.19; vA=.42*pow(.012/size,1.35)*smoothstep(.4,1.4,d)*uDim*(.4+r.z); }
  else { float a=r.x*TAU,el=r.y; float k=1.-exp(-uAge*(1.1+r.z)); vec3 dir=vec3(cos(a),.25+.9*el,sin(a)); P=uOrigin+dir*k*(.35+1.5*r.z)*(uKind==1?1.:3.4)+vec3(sin(uAge+id),uAge*.09,cos(uAge*.8+id))*.10*uAge; size=(.10+.42*k+.10*uAge)*(uKind==1?1.:3.); vA=.30*exp(-uAge*(uKind==1?.75:.6))*smoothstep(0.,.12,uAge); }
  vQ=q; vS=r.x; P+=(uRight*q.x+uUp*q.y)*size; gl_Position=uVP*vec4(P,1); }`;
  const MOTE_FS = HEAD + `in vec2 vQ; in float vA,vS; out vec4 o; uniform int uKind; uniform sampler2D uNoise; uniform float uDim;
void main(){ float r=length(vQ); if(r>1.)discard; if(uKind==0){ float a=vA*smoothstep(1.,.75,r); o=vec4(vec3(.62,.66,.54)*a,0.); } else { float n=texture(uNoise,vQ*.22+vS).r; float a=vA*smoothstep(1.,.1,r)*smoothstep(.25,.7,n+.2); o=vec4(vec3(.075,.056,.034)*(.35+1.3*uDim)*a,a); } }`;

  // ---------------------------------------------------------------- the cut face, which becomes the page
  const CAP_VS = HEAD + `uniform mat4 uVP; uniform vec3 uC,uX,uY; uniform float uSize; out vec2 vXY; out vec3 vP; void main(){ int c=gl_VertexID%3; float a=float(gl_VertexID/3+(c==2?1:0))/256.*TAU; vec2 q=c==0?vec2(0):vec2(cos(a),sin(a)); vXY=q*uSize; vP=uC+(uX*vXY.x+uY*vXY.y); gl_Position=uVP*vec4(vP,1); }`;
  // vXY is in pearl radii while cut, uUnit converts to world units through uX/uY length 1.
  const CAP_FS = HEAD + LIGHT + `in vec2 vXY; in vec3 vP; out vec4 o; uniform vec3 uX,uY,uZ,uStopAt; uniform float uRad[13],uDisc,uCoreR,uPage,uHue,uSheen,uBallR;
void main(){ vec2 p=vXY/uBallR; float r=length(p); float disc=uDisc; vec3 V=uCam-vP; float dist=length(V); V/=dist;
  float phi=atan(p.y,p.x)/TAU; vec2 dirp=p/max(r,1e-4); float fw=fwidth(r);
  float w=textureLod(uNoise,dirp*.23+r*.12,1.).r-.5,w2=textureLod(uNoise2,dirp*.61+r*.2,0.).r-.5; float rr=r+(w*.05+w2*.008)*smoothstep(0.,.35,r)*(1.-smoothstep(.93,1.,r)); 
  float cn=0.,edge=1.,below=0.; for(int i=0;i<13;i++){ float q=uRad[i]; if(rr>q){cn+=1.;below=q;} edge=min(edge,abs(rr-q)+(i==12?1.:0.)); }
  float in01=clamp((rr-below)/.08,0.,1.);
  // growth lines: the same noise stretched along the rings at three scales
  vec2 du=vec2(dFdx(rr),dFdy(rr)); float L=max(fw,1e-5);
  float g1=textureLod(uNoise2,vec2(rr*5.,phi*2.+.1),log2(max(1.,L*5.*512.))).r, g2=textureLod(uNoise,vec2(rr*21.,phi*3.),log2(max(1.,L*21.*512.))).r, g3=textureLod(uNoise2,vec2(rr*70.,phi*5.),log2(max(1.,L*70.*512.))).r;
  float lines=(g1-.5)*.6+(g2-.5)*.8+(g3-.5)*.7; float page=uPage;
  vec3 rad=uX*dirp.x+uY*dirp.y,cir=-uX*dirp.y+uY*dirp.x; 
  vec3 N=normalize(uZ+rad*((g2-.5)*.10+(g3-.5)*.14)*(1.-page)*smoothstep(0.,.2,r)); float nv=max(dot(N,V),0.); vec3 H=normalize(uL+V);
  float hr=dot(H,rad),hc=dot(H,cir);
  vec3 tint=.5+.5*cos(TAU*(vec3(.02,.12,.24)+cn*.37+uHue)); vec3 aged=mix(vec3(.52,.36,.20),vec3(.82,.76,.66),smoothstep(0.,.42,rr)); aged=mix(aged,vec3(.80,.80,.78),smoothstep(.5,1.,rr)); 
  vec3 base=aged*mix(vec3(1),.72+.5*tint,.40)*(1.+lines*.42); float ln=smoothstep(.0055+fw,.0012,edge+(.5-g1)*.004); base*=1.-ln*vec3(.42,.50,.56)*(.6+.6*g1);
  vec3 f=film(fract(.30+uHue+cn*.083+.55*w+.13*lines+hr*1.0),mix(nv,1.,.2)); f=mix(vec3(1),f,.76); 
  // each ring is a groove, so light smears across them as it does on a record
  float an=exp(-hc*hc*30.)*exp(-hr*hr*2.2); float an2; { vec3 L2=normalize(vec3(.75,.35,.55)); vec3 H2=normalize(L2+V); float a=dot(H2,cir),b=dot(H2,rad); an2=exp(-a*a*42.)*exp(-b*b*2.6); }
  vec3 R=reflect(-V,N); vec3 key=vec3(3.2,3.3,3.1);
  vec3 c=base*(key*.165*(.35+.65*max(dot(N,uL),0.))+.12)+f*(an*.80+an2*.42)*uSheen*(.75+.8*lines)+f*env(R,.35)*.24*uSheen+env(R,.06)*(.018+.6*pow(1.-nv,5.));
  // the grain, still there
  float cr=uCoreR*(1.+.22*(textureLod(uNoise,dirp*.31+.6,0.).r-.5)*2.); float inside=smoothstep(cr+fw,cr-fw,r); c*=mix(vec3(1),mix(vec3(.38,.25,.14),vec3(1),smoothstep(cr,cr+.13,r)),step(1e-4,uCoreR));
  if(inside>0.){ vec4 a=texture(uNoise,p*3.1),b=texture(uNoise2,p*9.3); vec3 Nm=normalize(uZ-uX*(a.y*.03+b.y*.05)-uY*(a.z*.03+b.z*.05)); vec3 mud=vec3(.050,.034,.020)*(.35+1.3*b.x+.4*a.x)*(1.5*max(dot(Nm,uL)+.2,0.)+.4)+env(reflect(-V,Nm),.25)*.035+ggx(Nm,V,uL,.3)*.10; mud*=smoothstep(cr*1.02,cr*.80,r)*.5+.5; c=mix(c,mud,inside); }
  // paper
  if(page>0.){ vec4 a=texture(uNoise,vXY*.07),b=texture(uNoise2,vXY*.9); float ray=length(vXY+vec2(2.2,1.4))*1.2+a.x*1.8; vec3 pf=film(fract(ray*.16+uHue+dot(V,uX)*.25),.75); float gl=textureLod(uNoise2,vec2(ray*2.6,.3),2.).r-.5; vec3 paper=vec3(2.25,2.10,1.86)*mix(vec3(1),pf,.085)*(1.+gl*.035+(b.x-.5)*.03);
    vec2 sd=vXY-uStopAt.xy; float sr=uStopAt.z; if(sr>0.){ vec2 so=sd-vec2(.75,-1.05)*sr; float sh=smoothstep(2.3*sr,.35*sr,length(so)); paper*=1.-sh*.55; float ct=smoothstep(1.35*sr,.6*sr,length(sd-vec2(.12,-.2)*sr)); paper*=1.-ct*.45; vec2 cq=sd-vec2(1.25,-1.75)*sr; paper+=vec3(1.,.90,.78)*1.6*exp(-dot(cq,cq)/(sr*sr*.32)); }
    float vg=1.-.16*smoothstep(1.2,5.,length(vXY)); c=mix(c,paper*vg,page); }
  float rimd=smoothstep(disc,disc-max(.012,fw*2.),r); c*=mix(.55,1.,rimd); o=vec4(c,dist); }`;

  // ---------------------------------------------------------------- type
  // Instanced glyph quads from a distance field. uMode 0: light on dark overlay, 1: inlaid in the cut face or page.
  const TYPE_VS = HEAD + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aX; layout(location=2) in vec3 aY; layout(location=3) in vec4 aUV; layout(location=4) in vec4 aC; uniform mat4 uVP; out vec2 vUV; out vec4 vC; out vec3 vP; out vec3 vX,vY;
void main(){ vec2 q=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:0.,(gl_VertexID==2||gl_VertexID==4||gl_VertexID==5)?1.:0.); vUV=mix(aUV.xy,aUV.zw,q); vC=aC; vP=aP+aX*q.x+aY*q.y; vX=normalize(aX); vY=normalize(aY); gl_Position=uVP*vec4(vP,1); }`;
  const TYPE_FS = HEAD + LIGHT + `in vec2 vUV; in vec4 vC; in vec3 vP,vX,vY; out vec4 o; uniform sampler2D uAtlas; uniform int uMode; uniform float uPage;
void main(){ float s=texture(uAtlas,vUV).r; float fw=max(length(vec2(dFdx(s),dFdy(s)))*.75,.004); float th0=.5-min(fw*.30,.07); float a=smoothstep(th0-fw,th0+fw,s); // hairlines hold at small sizes 
  if(uMode==0){ float halo=smoothstep(.0,.55,s)*.80; float al=max(a,halo*(1.-a))*vC.a; o=vec4(vC.rgb*a*vC.a,al); return; }
  vec2 e=vec2(1.2)/vec2(textureSize(uAtlas,0)); vec2 g=vec2(texture(uAtlas,vUV+vec2(e.x,0)).r-texture(uAtlas,vUV-vec2(e.x,0)).r,texture(uAtlas,vUV-vec2(0,e.y)).r-texture(uAtlas,vUV+vec2(0,e.y)).r);
  float bev=smoothstep(.72,.5,s)*(1.-uPage); vec3 Z=normalize(cross(vX,vY)); vec3 V=normalize(uCam-vP); vec3 N=normalize(Z+(vX*g.x+vY*g.y)*9.*bev); vec3 R=reflect(-V,N);
  vec3 c=vC.rgb; if(uPage<1.){ vec3 l=vC.rgb*(.55+.75*max(dot(N,uL),0.))+env(R,.18)*.055*(1.+2.*bev); if(vC.g>.4){ float nv=max(dot(N,V),0.); vec3 f=film(fract(.45+vP.x*.6+vP.y*.4+dot(normalize(uL+V),vX)*1.4),nv); l=vC.rgb*f*(.95+.4*bev)+env(R,.2)*.25*f; } c=mix(l,c,uPage); }
  // a hairline of light along the lower lip of the engraving
  float lip=smoothstep(.30,.48,s)*(1.-a)*(1.-uPage)*step(vC.g,.4); vec3 lc=vec3(1.25,1.2,1.1)*max(0.,dot(normalize(vX*-g.x+vY*-g.y+1e-5),normalize(uL-Z*dot(uL,Z)))); float la=lip*.35*length(lc);
  o=vec4(c*a+lc*la*.5,a+la*.25)*vC.a; }`;

  // ---------------------------------------------------------------- background and lens
  const WATER_FS = HEAD + LIGHT + `in vec2 vUV; out vec4 o; uniform vec3 uRight,uUp,uFwd; uniform vec2 uTan; uniform float uVoid,uFocus;
void main(){ vec2 q=vUV*2.-1.; vec3 d=normalize(uFwd+uRight*q.x*uTan.x+uUp*q.y*uTan.y); vec3 c=uFog.rgb*(1.+2.2*smoothstep(-.3,.9,d.y))*(.35+.65*uDim);
  float s=0.; vec2 p=d.xz/(d.y+1.3); for(int i=0;i<3;i++) s+=textureLod(uNoise,vec2(atan(p.x+.35,p.y+1.4)*1.1+uT*.006*float(i+1),.2*float(i)),2.).r; s=pow(max(s/3.-.34,0.)*3.,2.); c+=vec3(.030,.044,.034)*s*smoothstep(.0,.8,d.y+.25)*uDim*1.4;
  vec3 v=mix(vec3(.020,.016,.012),vec3(.004,.005,.006),length(q)*.75); o=vec4(mix(c,v,uVoid),uVoid>.99?uFocus:60.); }`; // the empty dark counts as in focus, or the lens smears edges into it

  // What surrounds the pearl beyond the flesh: water, or the lit page it lands on.
  const CUBE_FS = HEAD + LIGHT + `in vec2 vUV; out vec4 o; uniform vec3 uRight,uUp,uFwd,uZ; uniform vec2 uTan; uniform float uPage;
void main(){ vec2 q=vUV*2.-1.; vec3 d=normalize(uFwd+uRight*q.x+uUp*q.y); vec3 c=env(d,.12)*uDim; if(uPage>0.){ float k=smoothstep(.12,-.12,dot(d,uZ)); c=mix(c*1.1+vec3(.20,.22,.22),vec3(1.35,1.25,1.10),k); } o=vec4(c,1); }`;

  const DOF_FS = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uFocus,uAperture,uMax;
float coc(float d){ return clamp(abs(1./uFocus-1./max(d,.01))*uAperture,0.,uMax); }
void main(){ vec4 c=textureLod(uSrc,vUV,0.); float cs=coc(c.a),cd=c.a; vec3 acc=min(c.rgb,vec3(24.)); float tot=1.,rad=uMax*.12; float ang=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*TAU; float mx=cs;
  for(int i=0;i<44;i++){ if(rad>uMax)break; ang+=2.39996323; vec2 q=vUV+vec2(cos(ang),sin(ang))*uPx*rad; vec4 s=textureLod(uSrc,q,clamp(log2(rad*.42),0.,2.5)); float sc=coc(s.a); if(s.a>cd) sc=clamp(sc,0.,cs*2.); float m=smoothstep(rad-.9,rad+.9,sc); acc+=mix(acc/tot,min(s.rgb,vec3(24.)),m); tot+=1.; mx=max(mx,m*sc); rad+=uMax*uMax/(88.*rad); }
  o=vec4(acc/tot,mx); }`;
  const DOWN_FS = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uKnee; vec3 t(float x,float y){ return min(textureLod(uSrc,vUV+vec2(x,y)*uPx,0.).rgb,vec3(20.)); }
void main(){ vec3 c=t(0.,0.)*.25+(t(-1.,-1.)+t(1.,-1.)+t(-1.,1.)+t(1.,1.))*.125+(t(-2.,0.)+t(2.,0.)+t(0.,2.)+t(0.,-2.))*.0625; if(uKnee>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(uKnee*.4,uKnee*1.8,l); } o=vec4(c,1); }`;
  const UP_FS = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uSrc; uniform vec2 uPx; uniform float uGain; vec3 t(float x,float y){ return textureLod(uSrc,vUV+vec2(x,y)*uPx,0.).rgb; }
void main(){ o=vec4((t(0.,0.)*4.+(t(-1.,0.)+t(1.,0.)+t(0.,1.)+t(0.,-1.))*2.+t(-1.,-1.)+t(1.,-1.)+t(-1.,1.)+t(1.,1.))/16.*uGain,1); }`;
  const FINAL_FS = HEAD + `in vec2 vUV; out vec4 o; uniform sampler2D uSrc,uDof,uBloom; uniform float uT,uExposure,uBloomAmt,uVig,uFade,uUseDof; uniform vec3 uFadeTo; uniform vec4 uSlash; uniform float uSlashAt;
vec3 tone(vec3 x){ x*=uExposure; const mat3 a=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777),b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); x=a*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(b*x,0.,1.); }
void main(){ vec4 s=texture(uSrc,vUV); vec3 c=s.rgb; if(uUseDof>.5){ vec4 d=texture(uDof,vUV); c=mix(c,d.rgb,smoothstep(.6,2.2,d.a)); } c+=texture(uBloom,vUV).rgb*uBloomAmt; vec2 q=vUV-.5; c*=mix(1.,smoothstep(1.05,.25,length(q*vec2(1.15,1.))),uVig);
  c=tone(c); c=pow(c,vec3(1./2.2)); c=mix(c,uFadeTo,uFade);
  if(uSlash.w>0.){ float h=abs(dot(vec2(q.x*uSlash.z,q.y),uSlash.xy)-uSlashAt); c+=vec3(1.,.97,.9)*exp(-h*900.)*uSlash.w+vec3(.8,.85,.9)*exp(-h*60.)*uSlash.w*.25; }
  float g=fract(52.9829189*fract(dot(gl_FragCoord.xy+floor(uT*24.)*5.588238,vec2(.06711056,.00583715))))-.5; c+=g*.014; o=vec4(c,1); }`;

  return { FULL, NOISE, CAUSTIC, FLESH_POS, SHELL_POS, NORMALS, SOFT, MESH_VS, DEPTH_FS, FLESH_FS, SHELL_FS, PEARL_VS, PEARL_FS, TABLET_VS, TABLET_FS, MOTE_VS, MOTE_FS, CAP_VS, CAP_FS, TYPE_VS, TYPE_FS, WATER_FS, CUBE_FS, DOF_FS, DOWN_FS, UP_FS, FINAL_FS };
})();

// Colour of light returned by a stack of evenly spaced plates, for plate spacing
// 450-890 nm across and viewing angle down. This one table colours all the nacre.
function filmTable(w = 256, h = 64) {
  const g = (x, m, a, b) => { const t = (x - m) * (x < m ? a : b); return Math.exp(-.5 * t * t); };
  const X = l => 1.056 * g(l, 599.8, .0264, .0323) + .362 * g(l, 442, .0624, .0374) - .065 * g(l, 501.1, .049, .0382);
  const Y = l => .821 * g(l, 568.8, .0213, .0247) + .286 * g(l, 530.9, .0613, .0322);
  const Z = l => 1.217 * g(l, 437, .0845, .0278) + .681 * g(l, 459, .0385, .0725);
  const lam = []; let wx = 0, wy = 0, wz = 0;
  for (let l = 390; l <= 720; l += 6) { const e = [l, X(l), Y(l), Z(l)]; lam.push(e); wx += e[1]; wy += e[2]; wz += e[3]; }
  const out = new Uint8Array(w * h * 4), N = 4;
  for (let j = 0; j < h; j++) {
    const ct = Math.sqrt(1 - (1 - ((j + .5) / h) ** 2) / (1.6 * 1.6));
    for (let i = 0; i < w; i++) {
      // wraps, so shaders can use fract() without a seam
      const q = (i + .5) / w, d = 450 + 440 * (q < .5 ? 2 * q : 2 - 2 * q);
      let x = 0, y = 0, z = 0;
      for (const [l, a, b, c] of lam) {
        const p = TAU * 1.6 * d * ct / l, s = Math.sin(p), r = Math.abs(s) < 1e-4 ? 1 : (Math.sin(N * p) / (N * s)) ** 2;
        x += a * r; y += b * r; z += c * r;
      }
      x /= wx; y /= wy; z /= wz;
      let c = [3.2406 * x - 1.5372 * y - .4986 * z, -.9689 * x + 1.8758 * y + .0415 * z, .0557 * x - .204 * y + 1.057 * z];
      // equal-energy white to display white, then even out brightness and keep it in gamut
      c = [c[0] / 1.205, c[1] / .948, c[2] / .909];
      const L = Math.max(.06, .2126 * c[0] + .7152 * c[1] + .0722 * c[2]);
      c = c.map(v => Math.max(0, mix(1, v / L, .62)) * mix(1, Math.pow(L / .25, .35), .7));
      for (let k = 0; k < 3; k++) out[(j * w + i) * 4 + k] = clamp(c[k] * 255 / 2.5, 0, 255);
      out[(j * w + i) * 4 + 3] = 255;
    }
  }
  return out;
}
