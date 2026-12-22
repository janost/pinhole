// GLSL for the shaft, the steppe under it, and the post chain.
(() => {
  const F = x => Number(x).toFixed(5);
  const D = DB.DIM = { BOT: -DB.ERA_H * DB.ERAS, GROUND: -DB.ERA_H * DB.ERAS - 74, NEAR: .06, FAR: 3000 };
  D.FIRE = [2.5, D.GROUND + .35, -9.1];

  const COMMON = `
  #define R ${F(DB.R)}
  #define EH ${F(DB.ERA_H)}
  #define TILE ${F(DB.TILE)}
  #define CIRC ${F(DB.CIRC)}
  #define BOT ${F(D.BOT)}
  #define GY ${F(D.GROUND)}
  #define PI 3.14159265
  uniform float uTime, uFire, uHole; uniform vec3 uFireP;
  const vec3 GLOW[7]=vec3[7](vec3(1.,.16,.52),vec3(.22,.50,.62),vec3(1.,.50,.13),vec3(1.,.86,.66),vec3(.10,.34,.95),vec3(1.,.13,.045),vec3(.02,.035,.09));
  float sq(float x){return x*x;}
  vec3 glowAt(float y){ float e=clamp(-y/EH,0.,6.); int i=int(e); float f=e-float(i); vec3 g=GLOW[i]; if(i<6) g=mix(g,GLOW[i+1],smoothstep(.93,1.,f)*.5); if(i>0) g=mix(g,GLOW[i-1],smoothstep(.07,0.,f)*.5); return g; }
  float toDepth(float z){ float n=${F(D.NEAR)}, f=${F(D.FAR)}; return .5*((f+n)/(f-n)-2.*f*n/((f-n)*z))+.5; }
  // soft occlusion of a ray by a capsule (after Quilez)
  float capOcc(vec3 ro, vec3 rd, vec3 a, vec3 b, float r, float k){ vec3 ba=b-a, oa=ro-a; float oad=dot(oa,rd), dba=dot(rd,ba), baba=dot(ba,ba), oaba=dot(oa,ba); float den=baba-dba*dba;
    vec2 th=vec2(-oad*baba+dba*oaba, oaba-oad*dba)/max(den,1e-4); th.x=max(th.x,.0001); th.y=clamp(th.y,0.,1.); vec3 p=a+ba*th.y, q=ro+rd*th.x; float d=length(p-q)-r; float s=clamp(k*d/th.x+.5,0.,1.); return s*s*(3.-2.*s); }
  `;
  DB.COMMON = COMMON;

  /* ---------------------------------------------------------------- the big fullscreen pass */
  DB.sceneFS = OUT => `
  #define OUT ${OUT ? 1 : 0}
  ` + COMMON + DB.NOISE + `
  uniform vec2 uRes; uniform float uTan, uFrame; uniform vec3 uCam; uniform mat3 uM;
  uniform vec3 uLamp, uLampD; uniform float uLampI;
  uniform sampler2DArray tH, tA, tB, tG;
  uniform float uScroll[16]; uniform vec4 uPulse[4]; uniform vec4 uValve; // y0, state0, y1, state1 (y1 is the one above)
  uniform vec4 uCaps[24]; uniform int uNCap; uniform vec3 uMan;
  uniform vec4 uDogStar[11]; uniform float uLines;
  out vec4 o;

  #define SHELL_IN (R-.66)
  #define SHELL_OUT (R+.62)
  const float LINES[6]=float[6](1.,22.,18.,10.,2.,1.);

  float pulseAt(float y){ float s=0.; for(int i=0;i<4;i++){ vec4 p=uPulse[i]; if(p.z>.001){ float d=abs(y-p.x)-p.y; s+=p.z*exp(-d*d*.8); } } return s; }
  vec2 tileUV(vec2 uy,int e){ float c=uy.x/TILE; float col=floor(c); vec2 t=vec2(c,-uy.y/TILE); if(e==0){ int r=int(mod(floor(fract(t.y)*16.),16.)); t.x+=uScroll[r]; } else { float N=LINES[e]; t.y+=floor(h21(vec2(col,float(e)*7.3))*N)/N; } return t; }
  vec2 bigUV(vec2 uy,int e){ return vec2(uy.x/CIRC+.5, -uy.y/EH-float(e)); }
  float bigH(float s,float g,int e){
    if(e==0) return .26*smoothstep(-.01,.05,s);
    if(e==1) return .27*smoothstep(-.035,.02,s);
    if(e==2) return g<-.5?.03:.17*sqrt(clamp(s/.32,0.,1.))*(g>.2?1.:.35);
    if(e==3) return -min(max(s,0.)*.85,.46);
    if(e==4) return -.11*smoothstep(-.01,.05,s);
    return s; }
  float cornice(float y){ if(y<BOT+2.) return 0.; float d=abs(y-EH*round(y/EH)); return .30*smoothstep(1.02,.86,d)+.16*smoothstep(.62,.50,d)+.10*smoothstep(.22,.14,d)-.12*smoothstep(.40,.36,d)*smoothstep(.24,.28,d); }
  float wallH(vec2 uy,float lod,float lodB,out float s,out float g){ int e=clamp(int(-uy.y/EH),0,5); vec2 b=textureLod(tG,vec3(bigUV(uy,e),float(e)),lodB).rg; s=b.x; g=b.y; float t=textureLod(tH,vec3(tileUV(uy,e),float(e)),lod).r;
    float h=bigH(s,g,e); float keep=e==5?1.:e==4?.6:1.-.85*smoothstep(-.03,.02,s); h+=t*keep; float d=abs(uy.y-EH*round(uy.y/EH)); if(d<1.1&&uy.y>BOT+2.){ h=mix(h,0.,smoothstep(1.1,.95,d)); h+=cornice(uy.y); } return h; }

  vec3 ggx(vec3 n,vec3 v,vec3 l,vec3 alb,float metal,float ro){ float nl=max(dot(n,l),0.); if(nl<=0.) return vec3(0); vec3 h=normalize(v+l); float nh=max(dot(n,h),0.), nv=max(dot(n,v),.05), vh=max(dot(v,h),0.); float a=ro*ro, a2=a*a; float d=nh*nh*(a2-1.)+1.; float D_=a2/(PI*d*d); float k=(ro+1.)*(ro+1.)/8.; float G=1./((nv*(1.-k)+k)*(nl*(1.-k)+k)); vec3 f0=mix(vec3(.045),alb,metal); vec3 F_=f0+(1.-f0)*pow(1.-vh,5.); return (alb*(1.-metal)/PI+F_*D_*G*.25)*nl; }
  float lampCone(vec3 p,out float d,out vec3 l){ vec3 v=uLamp-p; d=length(v); l=v/d; float c=dot(-l,uLampD); return smoothstep(.72,.97,c)*(.55+.45*smoothstep(.93,.995,c))+.05*smoothstep(.0,.8,c); }

  vec3 neonCol(float g,float u,float y){ vec3 c=g<.33?mix(vec3(1.,.05,.34),vec3(1.,.42,.07),g/.33):g<.66?mix(vec3(1.,.42,.07),vec3(.10,.55,1.),(g-.33)/.33):mix(vec3(.10,.55,1.),vec3(.62,.20,1.),(g-.66)/.34);
    float r=floor(-y/9.), id=floor(u/4.7); float bad=step(.88,h21(vec2(id,r+3.))); return c*(1.-bad*step(.45,n3(vec3(id,r,uTime*9.)))*.85); }

  const vec3 SUN=vec3(.2492,-.7974,-.5482); // Rome gets one real sunbeam, through an eye in the ceiling
  float beam(vec3 p){ vec3 q=p-vec3(-4.,-3.*EH-1.,5.5); return smoothstep(2.9,2.2,length(q-SUN*dot(q,SUN))); }
  // Shade a point on the wall. u,y in metres along the surface.
  vec3 shadeWall(vec3 p,vec3 rd,float t,bool relief){
    float rr=length(p.xz); float a=atan(p.x,-p.z); vec2 uy=vec2(a*R,p.y); int e=clamp(int(-uy.y/EH),0,5); float fe=float(e);
    vec3 N0=vec3(-p.x,0.,-p.z)/rr, T=vec3(cos(a),0.,sin(a)); float cs=max(abs(dot(rd,N0)),.12);
    float px=t*uTan*2./uRes.y; float lod=max(log2(px/cs*${F(1536 / DB.TILE)})*.8-.6,0.), lodB=max(log2(px/cs*${F(3072 / DB.CIRC)})*.8-.3,0.);
    vec2 tuv=tileUV(uy,e), b=bigUV(uy,e); vec2 G=textureLod(tG,vec3(b,fe),lodB).rg; float s=G.x,g=G.y;
    if(e==0) lod+=.5; vec4 A=textureLod(tA,vec3(tuv,fe),lod), B=textureLod(tB,vec3(tuv,fe),lod); vec3 alb=A.rgb*A.rgb; float metal=A.a, ro=B.b, ao=B.a; vec3 emi=vec3(0);
    float ep=max(.022,px*1.2); vec2 ex=vec2(ep/CIRC,0.), ey=vec2(0.,ep/EH);
    #define BHT(q) (e==5?textureLod(tG,vec3(q,5.),lodB).r:bigH(textureLod(tG,vec3(q,fe),lodB).r,g,e))
    vec2 gb=vec2(BHT(b+ex)-BHT(b-ex),-(BHT(b+ey)-BHT(b-ey)))/(2.*ep);
    float in_=e==5?0.:smoothstep(-.012-px,.012+px,s); float k=e==5?1.:e==4?.6:1.-.85*in_;
    vec2 tn=(B.rg*2.-1.); vec2 gt=-tn/max(sqrt(max(1.-dot(tn,tn),.05)),.2); gt.y=-gt.y; gt.x=gt.x; vec2 gr=gb+gt*k*(e==5?1.6:1.);
    float dc=uy.y<BOT+2.?9.:abs(uy.y-EH*round(uy.y/EH)); float corn=smoothstep(1.06,1.0,dc); 
    if(e==0){ vec3 nc=neonCol(clamp(g,0.,1.),uy.x,uy.y); emi=A.rgb*A.rgb*A.a*2.4*(1.-in_); alb=mix(vec3(.022),vec3(.03,.028,.034),in_); metal=0.; ro=mix(ro,.22,in_); float tube=exp(-sq((s-.10)/.050)); emi+=nc*tube*8.+vec3(1.)*exp(-sq((s-.10)/.018))*3.2; emi+=nc*(.10*in_+.85*exp(-max(-s,0.)*2.6)*(1.-in_)*(.35+.65*dot(A.rgb,vec3(.33))+.25)); }
    if(e==1){ float n=n3(vec3(uy*vec2(3.,30.),1.)); vec3 wood=mix(vec3(.12,.055,.022),vec3(.30,.15,.06),n); float face=smoothstep(.02,.06,s); vec3 bc=mix(wood,vec3(.018,.017,.022),face*smoothstep(.2,.5,fb3(vec3(uy*1.7,3.),3)+.1)); alb=mix(alb,bc,in_); metal*=1.-in_; ro=mix(ro,mix(.55,.17+.1*n,face),in_); ao=mix(ao,1.,in_); }
    if(e==2){ float n=fb3(vec3(uy*3.,2.),3), n2=n3(vec3(uy*17.,5.)); vec3 bc; if(g<-.5){ in_=1.; bc=mix(vec3(.015,.05,.32),vec3(.03,.11,.55),n); float fil=smoothstep(.05,.015,abs(fract(length(fract(uy*1.1)-.5)*5.-n*1.2)-.5)); bc=mix(bc,vec3(.9,.72,.35),fil*.55); metal=fil*.6; ro=.45; ao=1.; alb=bc; }
      else if(g>.75){ bc=vec3(1.,.69,.26)*(.82+.3*n); metal=mix(metal,1.,in_); ro=mix(ro,.17+.22*n2,in_); gr+=in_*.16*(vec2(n3(vec3(uy*9.,1.)),n3(vec3(uy*9.,8.)))-.5); alb=mix(alb,bc,in_); ao=mix(ao,1.,in_); }
      else { bc=g>.25?vec3(.60,.045,.02)*(.75+.5*n):vec3(.05,.028,.018); alb=mix(alb,bc,in_); ro=mix(ro,.38,in_); metal*=1.-in_; ao=mix(ao,1.,in_); } }
    if(e==3){ float n=fb3(vec3(uy*1.4,2.),4); vec3 red=vec3(.62,.07,.025); alb=mix(alb,mix(vec3(.60,.55,.50),red,smoothstep(.40,.56,n)),in_*.94); ro=mix(ro,.7,in_); }
    if(e==4){ float n=fb3(vec3(uy*1.1,2.),4), n2=n3(vec3(uy*40.,2.)); vec3 terra=mix(vec3(.60,.20,.07),vec3(.86,.40,.16),n)*(.85+.3*n2); alb=mix(alb,terra,in_); ro=mix(ro,.6,in_); }
    if(e==5){ float dep=smoothstep(.42,-.40,s+(g-.0)*.0); alb*=mix(1.25,.42,dep); { float gx=textureLod(tG,vec3(b,fe),lodB+3.).g; emi+=mix(vec3(.16,.34,1.),vec3(.80,.90,1.),smoothstep(.45,1.,gx))*g*(.25+2.3*gx*gx*gx)*(.75+.25*sin(uTime*1.3+floor(uy.x*.3)*2.)); emi+=vec3(.10,.22,.75)*textureLod(tG,vec3(b,fe),lodB+5.).g*.5*(1.-g); } ao*=mix(1.,.45,dep); ro=.62; metal=0.; }
    if(corn>0.){ float n=n3(vec3(uy*vec2(6.,40.),fe)); gr=mix(gr,vec2(0.,(cornice(uy.y+.02)-cornice(uy.y-.02))/.04),corn); float dn=step(.36,abs(fract(uy.x*1.273*2.)-.5))*smoothstep(.50,.56,dc)*smoothstep(.86,.80,dc); vec3 bz=mix(vec3(.20,.115,.05),vec3(.10,.17,.13),smoothstep(.5,.8,n)); alb=mix(alb,bz*(1.-.7*dn),corn); metal=mix(metal,.85,corn); ro=mix(ro,.38,corn); ao=mix(ao,1.-.5*dn,corn); emi*=1.-corn; }
    vec3 Tt=T, n=normalize(N0-gr.x*Tt-gr.y*vec3(0,1,0)); vec3 v=-rd;
    if(dot(n,v)<.02) n=normalize(n+v*(.04-dot(n,v)));
    // light coves run round the top and bottom of every era
    float yt=-EH*fe-1.15, yb=-EH*(fe+1.)+1.15; vec3 c=emi; float h0=0.,sd,gg; float sT=1.,sB=1.;
    if(relief){ h0=wallH(uy,lod,lodB,sd,gg); float mT=0.,mB=0.; for(int i=0;i<4;i++){ float q=.05*pow(2.6,float(i))*(.8+.4*h21(gl_FragCoord.xy+float(i))); mT=max(mT,(wallH(uy+vec2(0.,q),lod+.5,lodB,sd,gg)-h0)/q); mB=max(mB,(wallH(uy-vec2(0.,q),lod+.5,lodB,sd,gg)-h0)/q); } sT=1.-smoothstep(.28,.62,mT); sB=1.-smoothstep(.28,.62,mB); ao*=1.-.35*clamp(max(mT,mB),0.,1.); }
    vec3 gc=GLOW[e], gn=GLOW[min(e+1,6)]; float flick=e==2?.8+.35*n3(vec3(uTime*5.,floor(a*3.),1.)):1.; float gain=e==3?3.1:e==4?1.7:e==1?1.7:e==5?1.05:1.;
    float dT=max(yt-uy.y,0.), dB=max(uy.y-yb,0.); vec3 LT=normalize(N0*.40+vec3(0,1,0)), LB=normalize(N0*.40-vec3(0,1,0));
    vec3 ET=gc*gain*flick*(e==3?11.:7.)/(1.+dT*.55+dT*dT*.030), EB=mix(gc,gn,.55)*gain*3.2/(1.+dB*.7+dB*dB*.05);
    c+=ggx(n,v,LT,alb,metal,max(ro,.2))*ET*sT+ggx(n,v,LB,alb,metal,max(ro,.2))*EB*sB;
    if(e==3){ float b1=beam(p); if(b1>0.) c+=ggx(n,v,-SUN,alb,metal,max(ro,.2))*vec3(1.,.86,.62)*17.*b1*sT; }
    if(e==4){ vec2 w=uy*.34; w+=.9*vec2(n3(vec3(w,uTime*.22)),n3(vec3(w+7.,uTime*.22))); float k1=1.-abs(2.*n3(vec3(w*1.6,uTime*.30))-1.), k2=1.-abs(2.*n3(vec3(w*1.6+9.,uTime*.26+4.))-1.); float ca=pow(k1*k2,5.)*smoothstep(-EH*5.,-EH*4.35,uy.y)*.0+pow(k1*k2,5.)*(.35+.65*smoothstep(-EH*4.2,-EH*4.9,uy.y)); c+=(alb*2.4+.030*(1.-in_))*vec3(.22,.62,1.)*ca*2.6*(.5+.5*sB); }
    // fill from the opposite wall and a cheap reflection of the shaft
    c+=alb*(1.-metal)*glowAt(uy.y)*gain*(e==3?.045:.10)*ao*(.6+.4*n.y);
    vec3 rf=reflect(rd,n); vec3 f0=mix(vec3(.04),alb,metal); vec3 fr=f0+(1.-f0)*pow(1.-max(dot(n,v),0.),5.)*(1.-ro); float band=exp(-sq((rf.y-.55)/(.10+ro*.5)))*1.5+exp(-sq((rf.y+.6)/(.10+ro*.5)))*.7+.16; c+=fr*glowAt(uy.y+rf.y*14.)*gain*band*ao*(1.-ro*.55)*.8;
    // headlamp
    float ld; vec3 l; float cone=lampCone(p,ld,l)*uLampI; if(cone>.004){ float sh=1.; if(relief&&ld<26.){ float st=.05; for(int i=0;i<12;i++){ st+=max(ld*.012,.03)*pow(1.28,float(i)); if(st>ld*.94)break; vec3 q=p+N0*.012+l*st; float qr=length(q.xz); if(qr<SHELL_IN)break; float hh=wallH(vec2(atan(q.x,-q.z)*R,q.y),lod+.6,lodB,sd,gg); sh=min(sh,.5+(R-hh-qr)/(st*.055)); if(sh<.02)break; } sh=smoothstep(0.,1.,clamp(sh,0.,1.)); }
      c+=ggx(n,v,l,alb,metal,max(ro,.16))*vec3(1.,.90,.74)*cone*sh*95./(1.+ld*ld*.42); }
    // the beat travelling through the stone
    float pu=pulseAt(uy.y); vec3 blood=vec3(1.,.05,.025); c+=blood*pu*(e==5?1.6:.12)*(.25+ao)*(e==5?smoothstep(.4,-.4,s)*1.2+.15:1.)*(.4+alb);
    if(e==5){ float deep=smoothstep(.05,-.42,s); float lip=exp((BOT-uy.y)*.16); c+=alb*vec3(1.,.20,.06)*lip*3.4*(.35+ao); c+=vec3(1.,.09,.02)*deep*deep*(.16+.05*sin(uTime*1.7+uy.y)); }
    if(dc>1.03&&dc<1.17) c+=(uy.y>-EH*(fe+.5)?gc:mix(gc,gn,.5))*gain*6.*smoothstep(1.03,1.06,dc)*smoothstep(1.17,1.14,dc);
    // the climber's shadow, thrown by the cove above him
    if(uNCap>0){ vec3 dm=p-uMan; if(dot(dm,dm)<30.&&relief){ vec3 kl=normalize(N0*.9+vec3(0,1.,0)); float so=1.,ao2=1.; for(int i=0;i<uNCap;i++){ vec4 a1=uCaps[i*2],b1=uCaps[i*2+1]; so=min(so,capOcc(p,kl,a1.xyz,b1.xyz,a1.w,5.)); } c*=mix(.35,1.,so); } }
    return c; }

  // March the relief shell. Returns distance, or -1 when the ray leaves by the top or bottom.
  float hitWall(vec3 ro,vec3 rd,out bool relief){ relief=false; float a=dot(rd.xz,rd.xz); if(a<1e-7) return -1.; float b=dot(ro.xz,rd.xz), c0=dot(ro.xz,ro.xz); float t=(-b+sqrt(max(b*b-a*(c0-SHELL_IN*SHELL_IN),0.)))/a, t1=(-b+sqrt(max(b*b-a*(c0-SHELL_OUT*SHELL_OUT),0.)))/a; t=max(t,0.);
    float ym=ro.y+rd.y*t; float ye=ro.y+rd.y*t1; if((ym>0.&&rd.y>0.)||(ym<BOT&&rd.y<0.)) return -1.;
    if(t>46.){ t=(-b+sqrt(max(b*b-a*(c0-R*R),0.)))/a; float y=ro.y+rd.y*t; return y>0.||y<BOT?-1.:t; }
    relief=true; float px=uTan*2./uRes.y; float pul=pulseAt(ym)*.16; float tp=t,s,g; vec3 p; float vt=sqrt(max(1.-a,0.)); float lod=max(log2(t*px*${F(1536 / DB.TILE)}),0.)+.4, lodB=max(log2(t*px*${F(3072 / DB.CIRC)}),0.);
    float dt=0.; bool hit=false; t+=h21(gl_FragCoord.xy+uFrame)*.01;
    for(int i=0;i<44;i++){ p=ro+rd*t; if(p.y>0.||p.y<BOT) return -1.; float r=length(p.xz); float h=wallH(vec2(atan(p.x,-p.z)*R,p.y),lod,lodB,s,g)+pul; float q=R-h-r; if(q<.0015*t){ hit=q<0.; break; } tp=t; float vr=abs(dot(p.xz,rd.xz))/r; dt=max(q/(vr+1.15*sqrt(max(1.-vr*vr,0.)))*.92,.004+.0022*t); t+=dt; if(t>t1) break; }
    if(hit){ float lo=tp,hi=t; for(int i=0;i<5;i++){ float m=.5*(lo+hi); p=ro+rd*m; float q=R-wallH(vec2(atan(p.x,-p.z)*R,p.y),lod,lodB,s,g)-pul-length(p.xz); if(q<0.)hi=m; else lo=m; } t=hi; }
    return t; }

  // Three leaflets that shut behind you. x = open width; returns hit distance or -1.
  float valveH(vec2 q,float w,out float edge){ float r=length(q); float a=atan(q.x,-q.y); float se=2.*PI/3.; float ph=mod(a+0.,se)-se*.5; float d=r*sin(max(PI/3.-abs(ph),0.)); float rn=clamp(r/R,0.,1.); edge=d-w*sqrt(max(1.-rn*rn*rn,0.)); return 1.5*(1.-exp(-max(d,0.)*.9))*(1.-pow(rn,5.))+.10*exp(-max(edge,0.)*5.)*sin(uTime*13.+a*5.)*step(.02,w); }
  float hitValve(vec3 ro,vec3 rd,float yv,float st,out vec3 n,out vec2 q,out float edge){ if(st<.004||abs(rd.y)<1e-4) return -1.; float w=pow(max(1.-st,0.),1.3)*R*1.25; float tA=(yv+.12-ro.y)/rd.y, tB=(yv-1.75-ro.y)/rd.y; float t0=min(tA,tB), t1=max(tA,tB); if(t1<0.) return -1.; t0=max(t0,0.); float t=t0, dt=(t1-t0)/14.; float sg=0.; edge=0.;
    for(int i=0;i<15;i++){ vec3 p=ro+rd*t; q=p.xz; float h=valveH(q,w,edge); float f=p.y-(yv-h); if(i==0) sg=sign(f); if(f*sg<0.&&length(q)<R+.4){ float lo=t-dt,hi=t; for(int j=0;j<5;j++){ float m=.5*(lo+hi); p=ro+rd*m; h=valveH(p.xz,w,edge); if((p.y-(yv-h))*sg<0.)hi=m; else lo=m; } t=hi; p=ro+rd*t; q=p.xz; h=valveH(q,w,edge); if(edge<0.) return -1.; float e1,e=.05; n=normalize(vec3(valveH(q+vec2(e,0),w,e1)-h,e,valveH(q+vec2(0,e),w,e1)-h)); return t; } t+=dt; }
    return -1.; }
  vec3 shadeValve(vec3 p,vec3 n,vec3 rd,vec2 q,float edge,float yv){ float r=length(q),a=atan(q.x,-q.y); vec3 up=glowAt(yv+6.), dn=glowAt(yv-6.); vec2 pc=vec2(a*4.5,(R-r)*.62);
    float v1=1.-abs(2.*fb3(vec3(pc*vec2(1.3,.55),2.),4)-1.), v2=1.-abs(2.*fb3(vec3(pc*vec2(3.1,1.4),9.),3)-1.); float vein=smoothstep(.86,.985,v1)*smoothstep(0.,2.,r)+.6*smoothstep(.88,.99,v2); float thin=.45+.55*fb3(vec3(q*1.1,4.),4);
    vec3 skin=mix(vec3(.80,.50,.38),vec3(.95,.74,.58),thin); vec3 c=skin*up*thin*(.55+.45*smoothstep(R,0.,r))*.62; c=mix(c,vec3(.34,.012,.01)*(.35+up*.5),clamp(vein,0.,1.)*.75); 
    vec3 nn=rd.y>0.?-n:n; float ld; vec3 l; float cone=lampCone(p,ld,l)*uLampI; c+=ggx(nn,-rd,l,skin*(1.-.6*vein),0.,.33)*vec3(1.,.9,.74)*cone*80./(1.+ld*ld*.42); c+=skin*dn*.10*(.5+.5*nn.y)+dn*pow(1.-abs(dot(nn,rd)),4.)*.35; float rim=smoothstep(.28,.0,edge); c=mix(c,vec3(1.,.82,.66)*(up*.9+.12),rim*.6); return c*(1.+pulseAt(yv)*1.2); }

  #if OUT
  /* ---------- outside: 4000 BC ---------- */
  float hill(vec2 p){ float r=length(p-vec2(0.,-8.)); float h=(n3h(vec3(p*.35,4.))-.5)*.10; if(r>12.) h+=(n3h(vec3(p*.05,4.))-.5)*2.2*smoothstep(12.,60.,r); if(r>22.) h+=(n3h(vec3(p*.013,1.))-.38)*30.*smoothstep(22.,190.,r); if(r>300.) h+=smoothstep(300.,900.,r)*(n3h(vec3(p*.0042,7.))*150.-26.); return h; }
  float hillFar(vec2 p){ float r=length(p-vec2(0.,-8.)); float h=(n3h(vec3(p*.013,1.))-.38)*30.*smoothstep(22.,190.,r); if(r<220.) h+=(n3h(vec3(p*.05,4.))-.5)*2.2*smoothstep(12.,60.,r); if(r>300.) h+=smoothstep(300.,900.,r)*(n3h(vec3(p*.0042,7.))*150.-26.); return h; }
  // Stars are asterisks, because that is what the word means.
  float aster(vec2 q,float s,float px){ float r=length(q); if(r>s*1.3) return 0.; float a=atan(q.y,q.x); a=abs(mod(a+PI/6.,PI/3.)-PI/6.); vec2 z=r*vec2(cos(a),sin(a)); float w=s*.17*pow(clamp(z.x/s,0.,1.),.55)*sqrt(max(1.-z.x/s,0.))*1.9+s*.035; return smoothstep(px,-px,z.y-w)*smoothstep(s+px,s-px,z.x); }
  vec3 starTint(float h){ return h<.5?mix(vec3(.72,.82,1.),vec3(1.),h*2.):mix(vec3(1.),vec3(1.,.80,.58),h*2.-1.); }
  vec3 starLayer(vec3 d,float N,float p,float size,float px){ vec3 a=abs(d); vec2 f; float face; if(a.x>a.y&&a.x>a.z){f=d.yz/a.x;face=d.x>0.?1.:2.;} else if(a.y>a.z){f=d.xz/a.y;face=d.y>0.?3.:4.;} else {f=d.xy/a.z;face=d.z>0.?5.:6.;} vec2 g=f*N, c=floor(g); vec2 id=c+face*131.; float h=h21(id); if(h>p) return vec3(0); vec2 j=h22(id+7.)*.6+.2; vec2 q=(g-c-j)/N; float m=pow(h21(id+3.),5.); float s=size*(.30+m*1.15); float an=(h21(id+5.)-.5)*.8; q=mat2(cos(an),-sin(an),sin(an),cos(an))*q; float tw=.72+.28*sin(uTime*(1.5+4.*h21(id+9.))+h*99.); float br=(.16+2.7*m)*tw; float pp=px*.75; float v=s>pp*1.6?aster(q,s,pp):exp(-dot(q,q)/(pp*pp))*min(1.,s/pp); return starTint(h21(id+11.))*v*br; }
  uniform sampler2D tSky; vec2 oct(vec3 d){ d/=abs(d.x)+abs(d.y)+abs(d.z); vec2 p=d.y>=0.?d.xz:(1.-abs(d.zx))*vec2(d.x>=0.?1.:-1.,d.z>=0.?1.:-1.); return p*.5+.5; }
  vec3 sky(vec3 d,float px){ vec3 c=mix(vec3(.010,.017,.042),vec3(.0035,.006,.020),smoothstep(0.,.7,d.y)); float hz=exp(-max(d.y,0.)*7.); c+=vec3(.020,.050,.060)*hz+vec3(.05,.022,.012)*hz*hz*pow(max(dot(normalize(d.xz+1e-4),vec2(-.35,-.94)),0.),3.); 
    vec4 mw=textureLod(tSky,oct(d),0.); c+=mw.rgb;
    float dn=mw.a; vec3 s=starLayer(d,13.,.20,.0125,px)*1.1+starLayer(d.zxy,41.,.30*dn+.07,.0056,px)*.80+starLayer(d.yzx,110.,.55*dn,.0021,px)*.50+starLayer(d.zyx,230.,.75*dn,.0012,px)*.36; c+=s*smoothstep(-.01,.10,d.y);
    if(uDogStar[0].w>0.){ for(int i=0;i<11;i++){ vec4 q=uDogStar[i]; float k=dot(d,q.xyz); if(k>.996){ vec3 x=normalize(cross(vec3(0,1,0),q.xyz)), y=cross(q.xyz,x); vec2 z=vec2(dot(d,x),dot(d,y)); float s1=.0085+.012*q.w; c+=mix(vec3(1.),vec3(.75,.86,1.),step(1.2,q.w))*(aster(z,s1,px)*(1.+2.*q.w)+exp(-dot(z,z)*5e3)*.10*q.w); } } }
    if(uLines>0.){ const ivec2 E[10]=ivec2[10](ivec2(0,1),ivec2(0,2),ivec2(2,10),ivec2(10,0),ivec2(0,6),ivec2(6,3),ivec2(3,5),ivec2(3,4),ivec2(4,7),ivec2(1,8)); for(int i=0;i<10;i++){ float g=clamp(uLines*10.-float(i),0.,1.); if(g<=0.)break; vec3 a=uDogStar[E[i].x].xyz,b1=uDogStar[E[i].y].xyz; vec3 pa=d-a,ba=b1-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,g); float l=length(d-normalize(a+ba*h)); c+=vec3(.55,.70,1.)*.34*smoothstep(px*1.5,px*.3,l); } }
    return c; }
  vec3 haze(vec3 d){ d=normalize(vec3(d.x,.02,d.z)); return vec3(.010,.017,.042)+vec3(.020,.050,.060)+vec3(.05,.022,.012)*pow(max(dot(normalize(d.xz+1e-4),vec2(-.35,-.94)),0.),3.); }
  float fireShadow(vec3 p){ vec3 l=uFireP+vec3(0.,.25,0.)-p; float L=length(l); l/=L; float s=1.; for(int i=0;i<uNCap;i++){ vec4 a=uCaps[i*2],b=uCaps[i*2+1]; vec3 m=.5*(a.xyz+b.xyz)-p; if(dot(m,l)>0.&&dot(m,m)<L*L+1.) s=min(s,capOcc(p,l,a.xyz,b.xyz,a.w,7.)); } return s; }
  vec3 shadeGround(vec3 p,vec3 rd,float t,float px_){ vec2 q=p.xz; float e=.25+t*.004; float h=hill(q); vec3 n=normalize(vec3(h-hill(q+vec2(e,0)),e,h-hill(q+vec2(0,e)))); float g=fb3(vec3(q*vec2(1.3,1.3),2.),4), g2=n3(vec3(q*9.,2.)); vec3 alb=mix(vec3(.055,.060,.022),vec3(.16,.125,.050),g)*(.7+.6*g2); 
    float df=length(q-uFireP.xz); float bare=smoothstep(1.9,.7,df+g*.5); alb=mix(alb,vec3(.035,.026,.020)*(.6+.8*g2),bare); 
    vec3 c=alb*(vec3(.050,.076,.135)*(.6+.4*n.y)); float gust=smoothstep(.45,.75,n3(vec3(q*.06-vec2(uTime*.35,uTime*.12),1.))); float r0=length(q-vec2(0.,-8.)); vec2 qr=vec2(dot(q,vec2(.95,.32)),dot(q,vec2(-.32,.95))); float wv=n3(vec3(qr*vec2(.42,.075)-vec2(uTime*1.5,0.),3.))*.65+n3(vec3(qr*vec2(1.1,.2)-vec2(uTime*2.6,0.),6.))*.35; float gm=smoothstep(.40,.75,n3(vec3(q*.026-vec2(uTime*.16,uTime*.05),5.))); c+=vec3(.018,.026,.039)*smoothstep(.42,.90,wv)*gm*(.5+.5*g2)*smoothstep(8.,30.,r0)+vec3(.004,.006,.010)*gust*g2;
    { float rv=abs(n3(vec3(q*.0052+vec2(3.1,.4),2.))-.52); float w=smoothstep(.0135,.0095,rv+.004*n3(vec3(q*.05,1.)))*smoothstep(55.,95.,r0); if(w>0.){ vec3 rr=reflect(rd,normalize(vec3(.02*sin(q.x*.7+uTime),1.,.02*cos(q.y*.6-uTime)))); rr.y=abs(rr.y); c=mix(c,sky(rr,px_*2.)*.75,w); } }
    vec3 L=uFireP-p; float d2=dot(L,L); if(d2<3600.){ vec3 l=normalize(L); float sh=t<60.?fireShadow(p+vec3(0,.03,0)):1.; c+=alb*vec3(1.,.42,.12)*uFire*7.*(max(dot(n,l),0.)*.7+.22)*sh/(1.+d2*.55); }
    vec3 H=vec3(0.,BOT,0.)-p; float hd=dot(H,H); vec3 hl=H/sqrt(hd); c+=alb*vec3(1.,.13,.045)*uHole*max(dot(n,hl),0.)*pow(max(hl.y,0.),3.)*.30*5476./hd; 
    float ld; vec3 l; float cone=lampCone(p,ld,l)*uLampI; c+=alb*vec3(1.,.9,.74)*cone*max(dot(n,l),.1)*22./(1.+ld*ld*.42);
    if(uNCap>0){ float a=1.; for(int i=0;i<uNCap;i++){ vec4 a1=uCaps[i*2],b1=uCaps[i*2+1]; vec3 pa=p-a1.xyz,ba=b1.xyz-a1.xyz; float k=clamp(dot(pa,ba)/max(dot(ba,ba),1e-4),0.,1.); float d=length(pa-ba*k); a=min(a,smoothstep(0.,1.,d/(a1.w*3.2))); } c*=mix(.35,1.,a); }
    return c; }
  float hitGround(vec3 ro,vec3 rd){ float top=GY+135., t=0.; if(ro.y>top){ if(rd.y>=0.) return -1.; t=(top-ro.y)/rd.y; } if(t>2600.||(rd.y>.2&&ro.y>GY)) return -1.;
    if(rd.y<-.004&&length(ro.xz-vec2(0.,-8.))<12.){ float tp=(GY+.06-ro.y)/rd.y; if(tp>0.&&length((ro+rd*tp).xz-vec2(0.,-8.))<11.5) t=max(t,tp); }
    float tp=t; for(int i=0;i<56;i++){ vec3 p=ro+rd*t; float d=p.y-GY-(t<45.?hill(p.xz):hillFar(p.xz)); if(d<.0012*t+.002){ if(d<0.&&t>45.){ float hi=t; for(int j=0;j<5;j++){ float m=.5*(tp+hi); p=ro+rd*m; if(p.y-GY-hillFar(p.xz)<0.) hi=m; else tp=m; } return hi; } return t; } tp=t; float r=length(p.xz-vec2(0.,-8.)); float sl=.05+.62*smoothstep(12.,120.,r); t+=max(d/(max(-rd.y,0.)+sl)*.85,.01+.030*t*smoothstep(8.,60.,t)); if(t>2600.||(rd.y>0.&&p.y>top)) return -1.; } return rd.y<0.?t:-1.; }
  float scatter(vec3 ro,vec3 rd,vec3 lp,float t){ vec3 q=ro-lp; float b=dot(rd,q), c=dot(q,q); float s=1./sqrt(max(c-b*b,.02)); return s*(atan((t+b)*s)-atan(b*s)); }
  #endif

  void main(){
    vec2 q=(gl_FragCoord.xy-.5*uRes)/uRes.y*2.*uTan; vec3 rd=normalize(uM*vec3(q,1.)); vec3 ro=uCam; float px=2.*uTan/uRes.y; vec3 c=vec3(0); float t=${F(D.FAR * .9)}; bool rel=false; float jit=h21(gl_FragCoord.xy+vec2(uFrame*7.13,uFrame*3.7));
    float tEnd=t; bool inside=ro.y>BOT; bool outside=!inside; float base=0.; vec3 wo=ro;
    #if OUT
    if(!inside&&rd.y>0.){ float th=(BOT-ro.y)/rd.y; vec3 p=ro+rd*th; if(length(p.xz)<R-.2){ inside=true; outside=false; base=th+.001; wo=ro+rd*base; } }
    #endif
    bool wall=false;
    if(inside){ float tw=hitWall(wo,rd,rel); vec3 vn_; vec2 vq; float ve; float tv=-1.; float yv=uValve.x; 
      vec3 n1; vec2 q1; float e1; float ta=hitValve(wo,rd,uValve.x,uValve.y,n1,q1,e1); if(ta>0.&&(tw<0.||ta<tw)){ tv=ta; vn_=n1; vq=q1; ve=e1; }
      float tb=hitValve(wo,rd,uValve.z,uValve.w,n1,q1,e1); if(tb>0.&&(tw<0.||tb<tw)&&(tv<0.||tb<tv)){ tv=tb; vn_=n1; vq=q1; ve=e1; yv=uValve.z; }
      if(tv>0.){ t=tv+base; c=shadeValve(wo+rd*tv,vn_,rd,vq,ve,yv); wall=true; }
      else if(tw>0.){ t=tw+base; c=shadeWall(wo+rd*tw,rd,t,rel&&t<46.); wall=true; }
      else if(rd.y>0.){ // out through the lid: a city sky
        t=140.; float g=max(rd.y,0.); c=mix(vec3(.20,.05,.16),vec3(.035,.018,.075),g)*(.7+.6*fb3(vec3(rd.xz/max(g,.1)*2.+uTime*.02,1.),4)); wall=true; }
      else { outside=true; }
      #if OUT
      if(base>0.&&uHole<1.) c=mix(sky(rd,px),c,uHole); // the way back closes over
      #endif
    }
    #if OUT
    if(outside&&!(inside&&ro.y<=BOT)){ float tg=hitGround(ro,rd); if(tg>0.){ t=tg; c=shadeGround(ro+rd*t,rd,t,px); c=mix(c,haze(rd)*.58,1.-exp(-t*.0011)); } else { t=${F(D.FAR * .9)}; c=sky(rd,px); }
      if(ro.y<BOT+2.){ float th=(BOT-ro.y)/rd.y; if(th>0.){ float r=length((ro+rd*th).xz); if(r>R-.2){ c+=vec3(1.,.13,.04)*uHole*(.35*exp(-(r-R+.2)*.9)+.10*exp(-(r-R)*.16)); c*=mix(1.,mix(.55,1.,smoothstep(R-.2,R+1.5,r)),uHole); } } }
      c+=vec3(1.,.36,.10)*uFire*.034*scatter(ro,rd,uFireP+vec3(0.,.5,0.),min(t,400.)); c+=vec3(1.,.10,.03)*uHole*.0; }
    else if(outside) c=vec3(0.);
    #else
    if(outside){ c=vec3(.004,.007,.018); }
    #endif
    // dust: the colour of each era hanging in the air, and the lamp cutting through it
    { float tm=min(t,inside?90.:60.); vec3 acc=vec3(0); float N=7.; float ext=inside?.0042:.0; 
      if(inside&&base<=0.) c*=exp(-t*ext);
      for(float i=0.;i<N;i++){ float f=(i+jit)/N; float s=tm*f*f, ds=tm*(2.*f)/N; vec3 p=ro+rd*s; if(inside&&s>base&&p.y>BOT&&p.y<4.){ float vis=1.; if(uValve.y>.5&&p.y>uValve.x&&ro.y<uValve.x) vis=0.; if(p.y<-3.*EH&&p.y>-4.*EH) acc+=vec3(1.,.86,.60)*beam(p)*(.7+.6*n3(p*1.3+vec3(0.,uTime*.2,0.)))*ds*.055; float ed=abs(p.y-EH*round(p.y/EH)); acc+=glowAt(p.y)*vis*exp(-s*ext)*ds*.0017*(1.+4.*exp(-ed*.40)); }
        float ld; vec3 l; float cn=lampCone(p,ld,l); float mote=.75+.5*n3(p*1.7+vec3(0.,uTime*.25,0.)); acc+=vec3(1.,.88,.70)*uLampI*cn*mote*ds*(inside?.055:.030)/(1.+ld*ld*.30); }
      c+=base>0.?acc*uHole:acc; }
    float z=t*dot(rd,uM[2]); gl_FragDepth=toDepth(clamp(z,.07,${F(D.FAR * .95)})); o=vec4(max(c,0.),1.); }`;

  DB.skyFS = DB.NOISE + `in vec2 vUV; out vec4 o; float sq(float x){return x*x;} void main(){ vec2 q=vUV*2.-1.; vec3 d=vec3(q.x,1.-abs(q.x)-abs(q.y),q.y); if(d.y<0.) d.xz=(1.-abs(d.zx))*vec2(d.x>=0.?1.:-1.,d.z>=0.?1.:-1.); d=normalize(d);
    vec3 mn=normalize(vec3(.74,.30,.42)); float b=dot(d,mn); float along=dot(d,normalize(cross(mn,vec3(0,1,0)))); float w=fb3(d*3.1+2.,5); float dens=exp(-sq((b+(w-.5)*.16)/.20)); float rift=smoothstep(.44,.66,fb3(d*5.2+vec3(3.,1.,8.),5)+.20*exp(-sq(b/.07))-.06); float cl=fb3(d*9.,4); vec3 mw=mix(vec3(.10,.13,.27),vec3(.40,.25,.19),smoothstep(-.3,.75,along))*dens*(.35+1.15*cl)*(1.-.88*rift); o=vec4(mw*.80,.30+.65*dens*(1.-.8*rift)); 
 }`;

  /* ---------------------------------------------------------------- post */
  DB.brightFS = `uniform sampler2D uS; uniform vec2 uPx; uniform float uFirst; in vec2 vUV; out vec4 o; void main(){ vec3 c=vec3(0); float w=0.; for(int y=-1;y<=1;y+=2)for(int x=-1;x<=1;x+=2){ vec3 s=min(texture(uS,vUV+vec2(x,y)*uPx).rgb,vec3(30.)); float k=uFirst>.5?1./(1.+max(s.r,max(s.g,s.b))):1.; c+=s*k; w+=k; } o=vec4(c/w,1.); }`;
  DB.upFS = `uniform sampler2D uS,uP; uniform vec2 uPx; uniform float uMix; in vec2 vUV; out vec4 o; void main(){ vec3 c=vec3(0); c+=texture(uS,vUV).rgb*4.; c+=(texture(uS,vUV+uPx*vec2(1,0)).rgb+texture(uS,vUV-uPx*vec2(1,0)).rgb+texture(uS,vUV+uPx*vec2(0,1)).rgb+texture(uS,vUV-uPx*vec2(0,1)).rgb)*2.; c+=texture(uS,vUV+uPx).rgb+texture(uS,vUV-uPx).rgb+texture(uS,vUV+uPx*vec2(1,-1)).rgb+texture(uS,vUV+uPx*vec2(-1,1)).rgb; o=vec4(mix(texture(uP,vUV).rgb,c/16.,uMix),1.); }`;
  DB.gradeFS = `uniform sampler2D uS,uB; uniform vec2 uRes; uniform float uTime,uBloom,uFade,uExp,uCA,uVig; uniform vec3 uTint; in vec2 vUV; out vec4 o;
  float h21(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x); }
  vec3 agx(vec3 v){ const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104); const mat3 mi=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);
    v=m*v; v=clamp((log2(max(v,1e-10))+12.47393)/(4.026069+12.47393),0.,1.); vec3 x2=v*v,x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; v=pow(max(v,0.),vec3(1.38)); float l=dot(v,vec3(.2126,.7152,.0722)); v=l+(v-l)*1.38; v=mi*v; return clamp(v,0.,1.); }
  void main(){ vec2 d=vUV-.5; float r2=dot(d,d); vec2 k=d*r2*uCA; vec3 c=vec3(texture(uS,vUV-k).r,texture(uS,vUV).g,texture(uS,vUV+k).b); vec3 b=texture(uB,vUV).rgb; c=c+b*uBloom; c*=uExp*uTint; c*=1.-uVig*smoothstep(.10,.85,r2*1.5); c=agx(c); c=pow(c,vec3(1.)); c+=(h21(gl_FragCoord.xy+fract(uTime)*311.)-.5)*.020*(1.-.6*dot(c,vec3(.33))); c*=uFade; o=vec4(c,dot(c,vec3(.299,.587,.114))); }`;
  DB.fxaaFS = `uniform sampler2D uS; uniform vec2 uPx; in vec2 vUV; out vec4 o; void main(){ vec4 m=texture(uS,vUV); float nw=texture(uS,vUV+vec2(-1,-1)*uPx).a, ne=texture(uS,vUV+vec2(1,-1)*uPx).a, sw=texture(uS,vUV+vec2(-1,1)*uPx).a, se=texture(uS,vUV+vec2(1,1)*uPx).a; float mn=min(m.a,min(min(nw,ne),min(sw,se))), mx=max(m.a,max(max(nw,ne),max(sw,se))); if(mx-mn<max(.03,mx*.10)){ o=vec4(m.rgb,1.); return; }
    vec2 d=vec2(-((nw+ne)-(sw+se)),(nw+sw)-(ne+se)); float rd=max((nw+ne+sw+se)*.03125,.0078125), rc=1./(min(abs(d.x),abs(d.y))+rd); d=clamp(d*rc,-8.,8.)*uPx; vec3 a=.5*(texture(uS,vUV+d*(1./3.-.5)).rgb+texture(uS,vUV+d*(2./3.-.5)).rgb); vec3 b=a*.5+.25*(texture(uS,vUV-d*.5).rgb+texture(uS,vUV+d*.5).rgb); float l=dot(b,vec3(.299,.587,.114)); o=vec4(l<mn||l>mx?a:b,1.); }`;
})();
