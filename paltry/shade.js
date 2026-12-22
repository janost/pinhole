// Surface shaders: cloth and its paltry materials, eggs, floor, seating, room.

const CRUMPLE_FS = `
in vec2 vUv; out vec4 o; uniform float uSeed;
vec2 h2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
// Lower envelope of randomly tilted planes: flat facets meeting in creases, the way foil and film fold.
float facets(vec2 p,float n,float s){
  vec2 g=p*n,i=floor(g); float m=9.;
  for(int y=-2;y<=2;y++) for(int x=-2;x<=2;x++){
    vec2 c=i+vec2(x,y), w=mod(c,n)+s*57.; vec2 r=h2(w), d=g-c-r; vec2 t=(h2(w+91.7)-.5)*2.1;
    m=min(m,dot(d,t)+dot(d,d)*.62+h2(w+13.1).x*.35);
  }
  return m/n;
}
float H(vec2 p){
  p=fract(p); vec2 q=p+.012*vec2(sin(6.2832*(p.y*3.+p.x)),cos(6.2832*(p.x*3.-p.y)));
  return facets(q,7.,1.+uSeed)*1.-facets(q+.37,15.,2.+uSeed)*.9+facets(q+.11,33.,3.+uSeed)*.7-facets(q+.53,70.,5.+uSeed)*.42;
}
void main(){
  float e=1./1024.; float a=H(vUv+vec2(e,0)),b=H(vUv-vec2(e,0)),c=H(vUv+vec2(0,e)),d=H(vUv-vec2(0,e)),m=H(vUv);
  vec2 g=vec2(a-b,c-d)/(2.*e); float crease=clamp(abs(a+b+c+d-4.*m)*340.,0.,1.);
  o=vec4(clamp(g*.32+.5,0.,1.),clamp(m*3.+.5,0.,1.),crease);
}`;

// --- cloth ---------------------------------------------------------------------------------

const CLOTH_VS = `
uniform sampler2D uPos,uNrm,uQ; uniform ivec4 uRect,uTopo; uniform mat4 uVP,uPlace; uniform vec2 uArea;
out vec3 vP,vN,vT; out vec2 vM,vG; out vec3 vA;
ivec2 cell(ivec2 I){ if(uTopo.x==1) I.x=I.x%(uRect.z*2); return uRect.xy*2+I; }
void main(){
  ivec2 I=ivec2(gl_VertexID&2047,gl_VertexID>>11);
  vP=texelFetch(uPos,cell(I),0).xyz; vec4 n=texelFetch(uNrm,cell(I),0); vec2 q=texelFetch(uQ,cell(I),0).xy;
  int s=(uTopo.x==0&&I.x>=uRect.z*2-2)||(uTopo.y>0&&I.x%(uTopo.y*2)>=uTopo.y*2-2)?-1:1;
  vT=(texelFetch(uPos,cell(I+ivec2(s,0)),0).xyz-vP)*float(s);
  vN=mat3(uPlace)*n.xyz; vA=vec3(n.w,q); vT=mat3(uPlace)*vT; vP=(uPlace*vec4(vP,1.)).xyz;
  vec2 sz=vec2(uTopo.x==1?uRect.z*2:uRect.z*2-2,uRect.w*2-2); vG=vec2(I)/sz; vM=vG*uArea;
  gl_Position=uVP*vec4(vP,1.);
}`;

const CLOTH_FS = ROOM + LIGHTS + BRDF + `
in vec3 vP,vN,vT; in vec2 vM,vG; in vec3 vA; out vec4 o;
uniform sampler2D uCrumple,uPrint;
uniform vec3 mFront,mBack,mGlowThru; uniform vec4 mCrump; uniform vec4 mSurf; // rough, metal, coat, film
uniform vec4 mSurf2; // back rough, back metal, alpha, sheen
uniform vec4 mPatP; uniform int mPat,uStrip; uniform vec2 uSize;
float line(float x,float w){ float f=fwidth(x)*.8; return smoothstep(w+f,w-f,abs(fract(x)-.5)); }
void main(){
  vec3 V=normalize(uEye-vP);
  bool front=gl_FrontFacing;
  vec3 Ng=normalize(vN); if(!front) Ng=-Ng; float ao=front?vA.x:vA.y;
  if(dot(Ng,V)<0.) Ng=normalize(Ng-V*dot(Ng,V)*1.02);
  vec3 T=normalize(vT-Ng*dot(vT,Ng)+1e-6), Bt=cross(Ng,T);
  vec3 base=front?mFront:mBack; float rough=front?mSurf.x:mSurf2.x, metal=front?mSurf.y:mSurf2.y, coat=mSurf.z, film=mSurf.w, alpha=mSurf2.z;
  float retro=0.,emit=0.; vec3 thru=mGlowThru; vec2 bump=vec2(0);

  // crumple: two scales, tighter where the cloth is squeezed
  float squeeze=clamp((1.02-vA.z)*6.,0.,1.5);
  vec4 c1=texture(uCrumple,vM*mCrump.xy), c2=texture(uCrumple,vM.yx*mCrump.xy*2.7+.31);
  bump+=(c1.xy-.5)*mCrump.z*(1.+squeeze)+(c2.xy-.5)*mCrump.w;
  float crease=max(c1.w*mCrump.z,c2.w*mCrump.w);

  if(mPat==1){ // laundry-bag tartan
    vec2 p=vM*mPatP.x; vec2 f=fract(p);
    vec2 blue=smoothstep(.02,.0,abs(abs(f-.5)-.13)-.075), red=smoothstep(.012,.0,abs(f-.02)-.028)+smoothstep(.012,.0,abs(f-.5)-.018);
    base=mix(vec3(.88,.87,.82),vec3(.035,.10,.42),(blue.x+blue.y)*.5); base=mix(base,vec3(.62,.02,.03),clamp((red.x+red.y)*.5,0.,1.));
    vec2 w=vM*mPatP.x*52.; float k=smoothstep(.9,.3,fwidth(w.x)); base*=1.-.16*k*step(.5,fract(w.x*.5+floor(w.y)*.5)); bump+=k*.10*cos(6.283*w);
  } else if(mPat==2){ // printed
    vec4 t=texture(uPrint,uStrip>0?vec2(fract(vG.x*mPatP.z),-vM.y*mPatP.y+floor(vG.x*mPatP.z)*.377):vec2(vM.x,-vM.y)*mPatP.xy);
    base=mix(base,t.rgb,t.a*(front?1.:mPatP.w)); thru*=1.-t.a*.7;
  } else if(mPat==3){ // hazard tape
    float s=line((vM.x+vM.y)*mPatP.x,.25); base=mix(vec3(.95,.62,.0),vec3(.012),s);
  } else if(mPat==4){ // net
    vec2 p=vec2(vM.x+vM.y*.55,vM.x-vM.y*.55)*mPatP.x; vec2 d=abs(fract(p)-.5), f=fwidth(p);
    float w=mPatP.y; vec2 k=smoothstep(.5-w-f,.5-w+f*.2,d); float cover=max(k.x,k.y); cover=mix(cover,w*3.2,smoothstep(.35,.9,max(f.x,f.y)));
    alpha=cover; bump+=(fract(p)-.5)*k*1.2;
  } else if(mPat==5){ // bubble wrap
    vec2 p=vM*mPatP.x; p.x+=.5*mod(floor(p.y/.866),2.); p.y/=.866; vec2 f=fract(p)-.5; f.y*=.866; float r=length(f);
    float k=smoothstep(.8,.3,fwidth(p.x)); float dome=smoothstep(.42,.36,r); bump+=f*dome*4.2*k; alpha+=smoothstep(.05,.0,abs(r-.40))*.25*k; ao*=1.-.25*k*smoothstep(.34,.46,r);
  } else if(mPat==6){ // hi-vis with retroreflective bands
    float v=vG.y; float s=max(max(smoothstep(.004,.0,abs(v-mPatP.x)-mPatP.w),smoothstep(.004,.0,abs(v-mPatP.y)-mPatP.w)),smoothstep(.004,.0,abs(v-mPatP.z)-mPatP.w));
    vec2 w=vM*190.; base=mix(base*(1.-.12*smoothstep(.9,.3,fwidth(w.x))*step(.5,fract(w.x))),vec3(.38,.39,.40),s); retro=s; emit=(1.-s)*.42; rough=mix(rough,.4,s); thru*=1.-s;
    vec2 g=abs(fract(vM*vec2(46.,46.))-.5); base*=1.-s*.22*step(.44,max(g.x,g.y));
  } else if(mPat==7){ // tarpaulin: weave, a white hem, eyelets
    vec2 w=vM*150.; float k=smoothstep(.8,.25,fwidth(w.x)); bump+=k*.12*vec2(cos(6.283*w.x),cos(6.283*w.y)); base*=1.-.12*k*step(.5,fract((floor(w.x)+floor(w.y))*.5));
    float hem=uArea_y()-vM.y; vec2 e=vec2((fract(vM.x*mPatP.x)-.5)/mPatP.x,hem-.045); float r=length(e);
    base=mix(base,vec3(.75,.77,.78),smoothstep(.003,.0,abs(hem-.012)-.006)); if(r<.0085) alpha=0.; float ring=smoothstep(.0015,.0,abs(r-.0125)-.004); metal=mix(metal,1.,ring); base=mix(base,vec3(.8,.74,.6),ring); rough=mix(rough,.2,ring); thru*=1.-ring;
  } else if(mPat==8){ // quilted, perforated ply
    vec2 p=vM/vec2(.115,.135); float perf=line(p.y,.012)*step(.5,fract(p.x*18.)); vec2 g=fract(vM*vec2(60.,60.)*mat2(.707,.707,-.707,.707))-.5; float k=smoothstep(.7,.25,fwidth(vM.x*60.));
    bump+=k*g*smoothstep(.42,.2,length(g))*1.5; base*=1.-.35*perf; ao*=1.-.18*k*smoothstep(.3,.5,length(g));
  } else if(mPat==9){ // cage: hoops and tapes only
    float h=line(vG.y*mPatP.x,mPatP.z), t=line(vG.x*mPatP.y,mPatP.w); alpha=max(h,t); bump+=vec2(0.);
  } else if(mPat==10){ // fingerboard: ebony with frets, dots and an inlaid edge
    float f=vM.y*mPatP.x; float wire=line(f+.5,.045); base=mix(base*(.8+.4*fbm(vM*vec2(90.,4.))),vec3(.85,.72,.42),wire); metal=mix(metal,1.,wire); rough=mix(rough,.18,wire);
  }
  if(alpha<.02) discard;

  vec3 N=normalize(Ng+T*bump.x+Bt*bump.y*(front?1.:-1.));
  if(dot(N,V)<.02) N=normalize(N+V*(.04-dot(N,V)));
  float nv=clamp(dot(N,V),.02,1.);
  if(film>0.){ float ph=(c1.z*2.2+nv*2.4+vM.y*.35)*film; vec3 ir=.5+.5*cos(6.283*(ph+vec3(0.,.33,.67))); coat*=1.; base=mix(base,ir,.55); }
  vec3 F0=mix(vec3(.045),base,metal); if(film>0.) F0=mix(F0,base*.35,.6);
  vec3 dif=base*(1.-metal);

  float hang=mix(.42,1.,smoothstep(.0,.5,vP.y)); float occ=ao*(front?1.:.5)*mix(hang,1.,.4);
  // key light
  vec3 L=uKeyPos-vP; L=normalize(L); float sh=shadowAt(uKeyMap,uKeyVP,vP+Ng*.008,.0042)*keyCone(vP);
  float ndl=dot(N,L); vec3 key=uKeyCol*2.5*uHouse;
  vec3 c=dif/3.1416*key*(max(ndl,0.)*sh)*mix(1.,ao,.5);
  c+=(spec(N,V,L,max(rough,.12),F0)+coat*spec(normalize(mix(Ng,N,.6)),V,L,.16,vec3(.045)))*key*sh;
  // light bleeding through thin stuff
  if(dot(thru,vec3(1))>0.){ vec3 back=glow(vP,-N);
#ifndef LITE
    back+=key*max(-dot(Ng,L),0.)*shadowAt(uKeyMap,uKeyVP,vP-Ng*.03,.006)*.4;
#endif
    c+=thru*back*.55*mix(1.,ao,.5); }
  c+=dif*glow(vP,N)*occ;
  // reflections
  vec3 R=reflect(-V,N); float so=clamp(occ*1.5-.12+pow(nv+ao,3.)*.1,0.,1.);
  c+=env(vP+Ng*.01,R,rough)*fres(F0,nv,rough)*so;
#ifndef LITE
  if(coat>0.){ vec3 Nc=normalize(mix(Ng,N,.75)); c+=coat*env(vP,reflect(-V,Nc),.09)*fres(vec3(.045),clamp(dot(Nc,V),.02,1.),.09)*so; }
#endif
  c+=mSurf2.w*base*pow(max(1.-nv,0.),3.)*(glow(vP,Ng)+uAmb)*ao;
  c+=emit*base*(.35+.65*ao)*(uHouse*.5+.25);
  // flashes
  float ff=dot(uFlashCol,vec3(1));
  if(ff>0.){ vec3 l=uFlashPos-vP; float d2=dot(l,l); l/=sqrt(d2); float s=shadowAt(uFlashMap,uFlashVP,vP+Ng*.01,.0016);
    vec3 e=uFlashCol*s; c+=(dif/3.1416*max(dot(N,l),0.)*mix(1.,ao,.6)+min(spec(N,V,l,max(rough,.22),F0)*.35+coat*.12*spec(N,V,l,.2,vec3(.045)),vec3(.5)))*e; c+=retro*e*vec3(1.,1.,1.05)*3.2*pow(max(dot(V,l),0.),60.)*max(dot(Ng,l),0.); c+=emit*base*e*.12; }
  for(int i=0;i<4;i++) if(uPops[i].w>0.){ vec3 l=uPops[i].xyz-vP; float d2=dot(l,l); l/=sqrt(d2); vec3 e=vec3(.9,.95,1.)*uPops[i].w/(d2+1.); c+=(dif/3.1416*max(dot(N,l),0.)*ao+spec(N,V,l,max(rough,.2),F0)*.6)*e; c+=retro*e*.15; }
  if(mPat==8||mPat==2) c*=1.+crease*.05;
  c=fogged(c,vP);
  if(alpha<1.&&mPat!=4&&mPat!=9&&mPat!=7){ // films: tint little, reflect a lot
    float a=clamp(alpha+(1.-nv)*(1.-nv)*.42+crease*.10,0.,.92); o=vec4(c*mix(a,1.,.55),a); return;
  }
  o=vec4(min(c,vec3(60.)),alpha);
}`.replace('uArea_y()', 'uSize.y');

const DEPTH_VS = CLOTH_VS;
const DEPTH_FS = `
in vec3 vP,vN,vT; in vec2 vM,vG; in vec3 vA; uniform int mPat; uniform vec4 mPatP; uniform float uSolid; out vec4 o;
float line(float x,float w){ return step(abs(fract(x)-.5),w); }
void main(){
  if(mPat==4){ vec2 p=vec2(vM.x+vM.y*.55,vM.x-vM.y*.55)*mPatP.x; vec2 d=abs(fract(p)-.5); if(max(d.x,d.y)<.5-mPatP.y*1.3) discard; }
  if(mPat==9&&max(line(vG.y*mPatP.x,mPatP.z),line(vG.x*mPatP.y,mPatP.w))<.5) discard;
  if(uSolid<1.&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>uSolid) discard;
  o=vec4(1);
}`;

// --- eggs ----------------------------------------------------------------------------------

/** One vertex shader for the star's head, the audience and the designer. */
const EGG_VS = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 iPos; layout(location=3) in vec4 iVar;
uniform mat4 uVP,uModel; uniform float uCrowd,uTime,uGasp,uClap,uBeat; uniform vec3 uStar;
out vec3 vP,vN,vL; out vec4 vVar; out float vSeat;
void main(){
  vec3 p=aP,n=aN; vL=aP;
  if(uCrowd>.5){
    float s=iPos.w; vVar=iVar; p*=s; vec3 at=iPos.xyz; float r=iVar.x*6.283;
    // the whole house leans to watch her go by
    vec3 to=uStar-at; float yaw=atan(to.x,to.z); float near=1./(1.+dot(to,to)*.05);
    float tilt=.05+.16*near+.05*uBeat*near+.03*sin(uTime*.7+r); float roll=.05*sin(uTime*(.5+iVar.y)+r*3.)+uClap*.13*sin(uTime*(34.+14.*iVar.y)+r*5.);
    float cy=cos(yaw),sy=sin(yaw),ct=cos(tilt),st=sin(tilt),cr=cos(roll),sr=sin(roll);
    mat3 M=mat3(cy,0,-sy,0,1,0,sy,0,cy)*mat3(1,0,0,0,ct,st,0,-st,ct)*mat3(cr,sr,0,-sr,cr,0,0,0,1);
    p=M*p; n=M*n; p+=at;
    p.y+=max(0.,sin(clamp(uGasp*1.7-iVar.y*.5,0.,1.)*3.1416))*(.10+.12*iVar.z)+uClap*.012*abs(sin(uTime*(17.+7.*iVar.y)+r));
    vSeat=p.y-at.y+s*1.1;
  } else { p=(uModel*vec4(p,1.)).xyz; n=normalize(mat3(uModel)*n); vVar=vec4(0); vSeat=1.; }
  vP=p; vN=n; gl_Position=uVP*vec4(p,1.);
}`;

const EGG_FS = ROOM + LIGHTS + BRDF + `
in vec3 vP,vN,vL; in vec4 vVar; in float vSeat; out vec4 o;
uniform float uCrowd; uniform vec3 uShell,uSpeck; uniform vec4 uSkinP; // speck scale, amount, gloss, pearl
uniform sampler2D uStamp; uniform float uStampOn; uniform vec4 uCut; // jagged cut plane for broken shells
void main(){
  if(uCut.w!=0.){ float a=atan(vL.z,vL.x); float j=.12*(abs(fract(a*1.9)-.5)-.25)+.07*(abs(fract(a*4.3+.3)-.5)-.25)+uCut.y; if((vL.y-j)*uCut.w<0.) discard; }
  vec3 N=normalize(vN), V=normalize(uEye-vP); vec3 base; float gloss=.38,pearl=0.; float inside=0.;
  if(!gl_FrontFacing){ N=-N; inside=1.; }
  vec3 S=vL*vec3(1.,.76,1.); vec2 sp=vec2(atan(S.z,S.x)*1.3,vL.y*1.6);
  if(uCrowd>.5){
    float k=vVar.w; base=k<.42?vec3(.80,.72,.62):k<.72?vec3(.55,.30,.17):k<.86?vec3(.42,.20,.11):k<.95?vec3(.46,.62,.60):vec3(.78,.70,.58);
    float f=fbm(sp*vec2(9.,9.)+vVar.x*50.); base*=.92+.16*f; if(k>.95||(k>.42&&k<.5)) base=mix(base,vec3(.10,.05,.03),smoothstep(.56,.62,vnoise(sp*7.+vVar.x*90.)));
  } else {
    base=uShell; float f=fbm(sp*8.); base*=.94+.12*f;
    float a=vnoise(sp*uSkinP.x+3.), b=vnoise(sp*uSkinP.x*2.7+9.), c=vnoise(sp*uSkinP.x*6.+1.);
    base=mix(base,uSpeck,smoothstep(1.-uSkinP.y,1.03-uSkinP.y,a*.55+b*.3+c*.25)*.9); gloss=uSkinP.z; pearl=uSkinP.w;
    if(uStampOn>0.&&vL.z>0.){ vec2 q=vec2(asin(clamp(vL.x/.8,-1.,1.))*.62,vL.y*.5)+vec2(0.,.02); q*=uStampOn; vec4 t=texture(uStamp,q+.5); base=mix(base,vec3(.55,.012,.035),t.a*.92*step(max(abs(q.x),abs(q.y)),.5)); }
  }
  if(inside>.5){ base=vec3(.85,.80,.74); gloss=.8; }
  float shades=0.;
  if(uCrowd>.5&&vVar.z>.86&&vL.z>0.){ vec2 q=vec2(abs(vL.x)-.36,vL.y-.12); q.y+=q.x*.1; float d=length(q*vec2(1.,1.25+.5*step(q.y,0.)))-.27; float bar=max(abs(vL.y-.24)-.035,abs(vL.x)-.72); shades=smoothstep(.02,.0,min(d,bar)); base=mix(base,vec3(.004),shades); gloss=mix(gloss,.05,shades); }
  float nv=clamp(dot(N,V),.02,1.); if(pearl>0.){ base=mix(base,.6+.4*cos(6.283*(nv*.9+vec3(0.,.33,.67)+.1)),pearl*.35); }
  float ao=uCrowd>.5?smoothstep(-.1,.34,vSeat)*.9+.1:mix(.5,1.,smoothstep(-1.1,-.2,vL.y));
  if(inside>.5) ao*=.7;
  vec3 g=glow(vP,N), c=base*(g+uAmb*.1)*ao;
  // egg shell is thin: light creeps round the terminator, warm
  c+=base*vec3(1.,.55,.35)*glow(vP,normalize(N-V*.8))*.16*ao*(1.-shades);
  vec3 L=normalize(uKeyPos-vP); float sh=uCrowd>.5?0.:shadowAt(uKeyMap,uKeyVP,vP+N*.01,.003)*keyCone(vP);
  vec3 key=uKeyCol*2.5*uHouse; float w=clamp((dot(N,L)+.18)/1.18,0.,1.);
  if(uCrowd<.5){ c+=base/3.1416*key*w*sh*ao; c+=spec(N,V,L,gloss,vec3(.04))*key*sh; }
  if(uCrowd>.5){ // spill from the runway
    float d=max(abs(vP.x)-1.5,0.); vec3 l=normalize(vec3(-sign(vP.x)*1.,.45,0.)); c*=.25+.75*exp(-d*.30); c+=base*uKeyCol*uHouse*.50*max(dot(N,l)*.9+.1,0.)*exp(-d*.62)*ao; }
  vec3 R=reflect(-V,N); c+=env(vP,R,gloss*.75)*fres(vec3(.04+pearl*.1),nv,gloss)*ao*(1.+shades);
  float ff=dot(uFlashCol,vec3(1)); if(ff>0.){ vec3 l=uFlashPos-vP; float d2=dot(l,l); l/=sqrt(d2); float s=uCrowd>.5?8./(8.+d2):shadowAt(uFlashMap,uFlashVP,vP+N*.01,.0016); c+=(base/3.1416*max(dot(N,l),0.)+min(spec(N,V,l,max(gloss,.3),vec3(.04))*.3,vec3(.3)))*uFlashCol*s*ao; }
  for(int i=0;i<4;i++) if(uPops[i].w>0.){ vec3 l=uPops[i].xyz-vP; float d2=dot(l,l); l/=sqrt(d2); c+=base/3.1416*max(dot(N,l),0.)*vec3(.9,.95,1.)*uPops[i].w/(d2+.6)*ao*(uCrowd>.5?.35:1.); }
  o=vec4(fogged(c,vP),1.);
}`;

// --- plain rigid things: shoes, hands, yolk, seating -----------------------------------------

const RIGID_VS = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; uniform mat4 uVP,uModel; out vec3 vP,vN,vL;
void main(){ vec4 p=uModel*vec4(aP,1.); vP=p.xyz; vN=mat3(uModel)*aN; vL=aP; gl_Position=uVP*p; }`;
const RIGID_FS = ROOM + LIGHTS + BRDF + `
in vec3 vP,vN,vL; out vec4 o; uniform vec3 mFront; uniform vec4 mSurf; uniform float uKind;
void main(){
  vec3 N=normalize(vN),V=normalize(uEye-vP); if(dot(N,V)<0.) N=normalize(N-V*dot(N,V)*1.02); vec3 base=mFront; float rough=mSurf.x,metal=mSurf.y,coat=mSurf.z,ao=1.,a=1.; if(uKind<.5&&!gl_FrontFacing){ base*=.04; coat=metal=0.; rough=1.; ao=.3; }
  if(uKind>.5&&uKind<1.5){ // moulded pulp seating
    float d=max(abs(vP.x)-1.9,0.); float f=fbm(vP.xz*34.); base=mix(vec3(.23,.22,.205),vec3(.33,.315,.29),f)*mix(vec3(1),vec3(.8,.82,.9),vnoise(vP.xz*3.));
    N=normalize(N+.22*vec3(vnoise(vP.xz*90.)-.5,0.,vnoise(vP.zx*90.+7.)-.5)); ao=smoothstep(-.02,.15,vL.y)*.85+.08; rough=.95;
  }
  if(uKind>1.5&&uKind<2.5){ N=normalize(N+.03*vec3(vnoise(vP.xz*30.)-.5,0.,vnoise(vP.zx*30.)-.5)); a=clamp(vL.y*26.+.42,0.,.9); }
  vec3 F0=mix(vec3(.045),base,metal),dif=base*(1.-metal); float nv=clamp(dot(N,V),.02,1.);
  vec3 c=dif*(glow(vP,N))*ao; vec3 L=normalize(uKeyPos-vP); vec3 key=uKeyCol*2.5*uHouse; float sh=(uKind>.5&&uKind<1.5)?0.:shadowAt(uKeyMap,uKeyVP,vP+N*.008,.003)*keyCone(vP);
  c+=dif/3.1416*key*max(dot(N,L),0.)*sh+(spec(N,V,L,max(rough,.1),F0)+coat*spec(N,V,L,.12,vec3(.045)))*key*sh;
  if(uKind>.5&&uKind<1.5){ float d=max(abs(vP.x)-1.5,0.); vec3 l=normalize(vec3(-sign(vP.x),.45,0.)); c*=.2+.8*exp(-d*.30); c+=base*uKeyCol*uHouse*.45*max(dot(N,l)*.9+.1,0.)*exp(-d*.62)*ao; }
  else { vec3 R=reflect(-V,N); c+=(env(vP,R,rough)*fres(F0,nv,rough)+coat*env(vP,R,.06)*fres(vec3(.045),nv,.06))*mix(.45,1.,smoothstep(0.,.12,vP.y)); }
  float ff=dot(uFlashCol,vec3(1)); if(ff>0.){ vec3 l=uFlashPos-vP; float d2=dot(l,l); l/=sqrt(d2); float s=(uKind>.5&&uKind<1.5)?8./(8.+d2):shadowAt(uFlashMap,uFlashVP,vP+N*.01,.0016); c+=(dif/3.1416*max(dot(N,l),0.)+spec(N,V,l,max(rough,.15),F0)*.5+coat*.4*spec(N,V,l,.12,vec3(.045)))*uFlashCol*s*ao; }
  if(uKind>2.5){ c+=base*vec3(1.,.5,.1)*.25*glow(vP,normalize(N-V)); }
  c=fogged(c,vP); o=vec4(c*a+(1.-a)*0.,a);
}`;

// --- floor and room --------------------------------------------------------------------------

const FLOOR_VS = `uniform mat4 uVP; uniform vec4 uBox; uniform float uY; out vec3 vP;
void main(){ vec2 q=vec2(gl_VertexID&1,(gl_VertexID>>1)&1); vP=vec3(mix(uBox.xy,uBox.zw,q),uY).xzy; gl_Position=uVP*vec4(vP,1.); }`;
const FLOOR_FS = ROOM + LIGHTS + BRDF + `
in vec3 vP; out vec4 o; uniform sampler2D uRefl; uniform vec2 uRes; uniform float uGloss;
void main(){
  vec3 V=normalize(uEye-vP); float D=length(uEye-vP);
  float fade=smoothstep(.03,.004,fwidth(vP.x)); vec2 wob=(vec2(vnoise(vP.xz*vec2(7.,2.5)),vnoise(vP.zx*vec2(2.5,7.)+9.))-.5)*.02+(vec2(vnoise(vP.xz*60.),vnoise(vP.zx*60.))-.5)*.008*fade;
  float scuff=fbm(vP.xz*vec2(3.,1.2))*.6+.4*fbm(vP.xz*vec2(26.,5.)); vec3 N=normalize(vec3(wob.x,1.,wob.y));
  float seam=smoothstep(.006,.0,abs(fract(vP.z/2.44)-.5)*2.44-.0)*fade; float edge=smoothstep(1.70,1.66,abs(vP.x));
  float rough=mix(.08,.3,scuff)*mix(1.6,.8,uGloss); vec3 base=uFloorCol*(.8+.4*scuff)*(1.-.6*seam);
  float nv=clamp(dot(N,V),.02,1.);
  float sh=shadowAt(uKeyMap,uKeyVP,vP,.006)*keyCone(vP);
  vec3 L=normalize(uKeyPos-vP), key=uKeyCol*2.5*uHouse;
  vec3 c=base*(glow(vP,N)*1.1+key/3.1416*L.y*sh*exp(-pow(abs(vP.z-uKeyPos.z+5.5)*.22,2.)));
  vec3 R=reflect(-V,N); gSoft=1.1; vec3 e=min(env(vP,R,rough),vec3(2.2));
  vec2 uv=gl_FragCoord.xy/uRes+wob*vec2(.7,1.4)/(1.+D*.05);
  vec4 r=textureLod(uRefl,uv,rough*7.)*.6+textureLod(uRefl,uv,rough*12.)*.4; e=e*(1.-r.a)+r.rgb;
  float F=.05+.95*pow(1.-nv,5.); F=mix(F,F*.72+.14,uGloss);
  c+=e*F*(1.-.35*seam);
  float ff=dot(uFlashCol,vec3(1)); if(ff>0.){ vec3 l=uFlashPos-vP; float d2=dot(l,l); l/=sqrt(d2); float s=shadowAt(uFlashMap,uFlashVP,vP,.0016); c+=(base/3.1416*l.y+spec(N,V,l,.3,vec3(.04))*.3)*uFlashCol*s*9./(9.+d2); }
  for(int i=0;i<4;i++) if(uPops[i].w>0.){ vec3 l=uPops[i].xyz-vP; float d2=dot(l,l); l/=sqrt(d2); c+=(base*l.y*.3+spec(N,V,l,.28,vec3(.05)))*uPops[i].w/(d2+1.); }
  o=vec4(fogged(c*mix(.25,1.,edge),vP),1.);
}`;

/** Everything beyond the furniture: back wall, the egg, ceiling battens. */
const BACK_FS = ROOM + `
in vec2 vUv; out vec4 o; uniform mat4 uInvVP; uniform vec2 uRes;
void main(){
  vec4 a=uInvVP*vec4(vUv*2.-1.,1.,1.); vec3 rd=normalize(a.xyz/a.w-uEye); vec3 c=uAmb*.05; float D=60.;
  if(rd.z<-1e-3){ float t=(PZ-uEye.z)/rd.z; vec3 p=uEye+rd*t; D=t; float f=eggF(p.xy);
    float wash=exp(-max(f-1.,0.)*1.5)*uOpen*uOpen;
    c=uWall*(.05+.55*wash+.10*exp(-abs(p.y)*.35))+uEdge*wash*.18; c*=.85+.3*fbm(p.xy*.7);
    float y=p.y-PC.y+.25-zig(p.x), gap=uOpen*uOpen*3.4;
    float shell=smoothstep(1.012,.99,f); // the closed shell, faintly lit, sliding apart
    vec3 sh=vec3(.32,.27,.23)*(uAmb*.5+uWall*.4+.02)*(1.-f*f*.75)+uEdge*exp(-abs(abs(y)-gap)*5.)*.25*smoothstep(0.,.05,uOpen);
    c=mix(c,sh,shell*step(gap,abs(y)));
    c+=portal(p.xy,.0)*1.0;
    c=mix(uAmb*.12,c,exp(-t*.011));
  } else c=uAmb*.04;
  if(rd.y>.01){ float t=(6.4-uEye.y)/rd.y; if(t<D){ vec2 q=(uEye+rd*t).xz; c+=uKeyCol*uHouse*strips(q,.03)*1.1*exp(-t*.03); } }
  if(rd.y<0.){ float t=-uEye.y/rd.y; if(t<D) c=mix(c,uAmb*.03,.6); D=min(D,t); }
  o=vec4(c+haze(uEye,rd,D),1.);
}`;

const POP_VS = `layout(location=0) in vec2 aQ; uniform mat4 uVP; uniform vec4 uAt[24]; uniform vec2 uAspect; out vec2 vQ; out float vS;
void main(){ vec4 a=uAt[gl_InstanceID]; vec4 p=uVP*vec4(a.xyz,1.); vS=a.w; vQ=aQ; p.xy+=aQ*uAspect*max(.42,.012*p.w)*step(.001,a.w); gl_Position=p; }`;
const POP_FS = `in vec2 vQ; in float vS; out vec4 o; void main(){ float r=length(vQ); float k=exp(-r*r*240.)*46.+exp(-r*r*26.)*.9+exp(-abs(vQ.y)*46.)*exp(-abs(vQ.x)*3.6)*1.1; k*=smoothstep(1.,.6,r); o=vec4(vec3(.86,.93,1.)*k*vS,0.); }`;
