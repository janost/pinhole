// The couple (sugar cake toppers), the cake knife and the hundreds and thousands.
'use strict';

const GL_MARCH = GL_SCENE + GL_SKY + `
in vec3 vP; out vec4 o; uniform vec3 uSunCol,uAmb; uniform float uPx;
float cap(vec3 p,vec3 a,vec3 b,float ra,float rb){ vec3 q=p-a,e=b-a; float h=clamp(dot(q,e)/dot(e,e),0.,1.); return length(q-e*h)-mix(ra,rb,h); }
float box(vec3 p,vec3 b,float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float cyl(vec3 p,float r,float h,float k){ vec2 d=vec2(length(p.xz)-r,abs(p.y)-h)+k; return min(max(d.x,d.y),0.)+length(max(d,0.))-k; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
void put(inout vec2 r,float d,float m){ if(d<r.x) r=vec2(d,m); }
`;

const VS_CARD = GL_SCENE + `
uniform vec3 uMid; uniform vec2 uHalf; uniform float uUpright; out vec3 vP;
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vP=uMid+uR*c.x*uHalf.x+mix(uU,vec3(0,1,0),uUpright)*c.y*uHalf.y; gl_Position=project(vP); }`;

const FS_TOPPER = GL_MARCH + `
uniform vec3 uPos; uniform vec4 uPose;   // tilt, lean, wave, facing (+1 looks right)
uniform float uWho, uSize;
float wob;
vec2 bride(vec3 p){
  vec2 r=vec2(9.,0.); float an=atan(p.z,p.x);
  float t=clamp((p.y-.05)/.5,0.,1.);
  float g=.052+.225*pow(1.-t,1.7)+.011*sin(an*13.+t*2.)*(1.-t)+.013*(1.-t)*abs(sin(t*11.));
  put(r,max((length(p.xz+vec2(.012*(1.-t),0))-g)*.62,abs(p.y-.30)-.25),1.);
  float body=cap(p,vec3(0,.53,0),vec3(.004,.665,0),.047,.058);
  put(r,body,1.);
  put(r,cap(p,vec3(.004,.70,0),vec3(.012,.78,0),.022,.02),2.);
  float arm=min(cap(p,vec3(.0,.675,.062),vec3(.05,.575,.085),.021,.016),cap(p,vec3(.0,.675,-.062),vec3(.05,.575,-.085),.021,.016));
  arm=min(arm,min(cap(p,vec3(.05,.575,.085),vec3(.135,.60,.02),.016,.014),cap(p,vec3(.05,.575,-.085),vec3(.135,.60,-.02),.016,.014)));
  put(r,arm,2.);
  put(r,length(p-vec3(.016,.845,0))-.066,2.);
  put(r,length(p-vec3(.080,.840,0))-.011,2.);
  float hair=max(length(p-vec3(-.004,.862,0))-.074,p.x*.8-p.y*.35+.265);
  put(r,min(hair,length(p-vec3(-.066,.90,0))-.036),3.);
  vec3 v=p-vec3(-.02,.90,0); float vt=clamp(-v.y/.84,0.,1.);
  float w=.078*sqrt(clamp((.055-v.y)/.10,0.,1.))+.165*vt+.012*sin(p.z*46.+vt*5.+wob*5.)*vt;
  float veil=abs(length(vec2(v.x-.005+vt*.105,v.z*.9))-w)-.004; veil=max(veil,max(v.x+.012+vt*.05,max(v.y-.055,-v.y-.84)));
  put(r,veil*.6,4.);
  vec3 b=p-vec3(.150,.605,0);
  put(r,(length(b)-.040-.010*sin(b.x*120.)*sin(b.y*120.)*sin(b.z*120.))*.7,5.);
  put(r,cap(p,vec3(.145,.57,0),vec3(.125,.50,0),.012,.006),6.);
  return r;
}
vec2 groom(vec3 p){
  vec2 r=vec2(9.,0.);
  float leg=min(cap(p,vec3(0,.09,.042),vec3(0,.42,.034),.027,.036),cap(p,vec3(0,.09,-.042),vec3(0,.42,-.034),.027,.036));
  put(r,leg,7.);
  put(r,min(cap(p,vec3(-.012,.068,.044),vec3(.045,.064,.046),.024,.020),cap(p,vec3(-.012,.068,-.044),vec3(.045,.064,-.046),.024,.020)),8.);
  vec3 q=p; q.z*=.82;
  float coat=cap(q,vec3(0,.43,0),vec3(0,.665,0),.058,.070);
  float tail=box(p-vec3(-.058-.05*clamp((.45-p.y)*3.,0.,1.),.37,0),vec3(.018,.135,.05*clamp(1.-(.4-p.y)*1.6,.3,1.)),.01);
  coat=smin(coat,tail,.03);
  bool shirt=p.x>.02&&abs(p.z)<.012+max(p.y-.50,0.)*.17&&p.y>.5;
  put(r,coat,shirt?1.:9.);
  put(r,length((p-vec3(.076,.705,0))*vec3(1.4,1.2,.62))-.016,8.);
  put(r,cap(p,vec3(0,.72,0),vec3(.008,.79,0),.024,.022),2.);
  vec3 h=vec3(.20,.62,.03), e=vec3(.09,.575,.088);
  put(r,min(cap(p,vec3(0,.685,.074),e,.026,.021),cap(p,e,h,.021,.017)),9.);
  put(r,length(p-h-vec3(.014,.004,0))-.018,2.);
  float wv=uPose.z; vec3 e2=mix(vec3(-.03,.55,-.10),vec3(-.09,.72,-.13),wv), h2=mix(vec3(.02,.45,-.10),vec3(-.13+.045*sin(uTime*7.),.90,-.15),wv);
  put(r,min(cap(p,vec3(0,.685,-.074),e2,.026,.021),cap(p,e2,h2,.021,.016)),9.);
  put(r,length(p-h2-normalize(h2-e2)*.018)-.018,2.);
  put(r,length(p-vec3(.012,.845,0))-.064,2.);
  put(r,length(p-vec3(.076,.842,0))-.012,2.);
  put(r,length((p-vec3(.072,.822,0))*vec3(1.,1.5,.55))-.012,3.);
  put(r,max(length(p-vec3(-.004,.853,0))-.069,p.x-.028),3.);
  vec3 k=p-vec3(.004,.90,0); k.xy=mat2(.995,.10,-.10,.995)*k.xy;
  put(r,min(cyl(k-vec3(0,.004,0),.098,.007,.005),cyl(k-vec3(0,.075,0),.060+.012*smoothstep(.02,.14,k.y),.072,.006)),k.y>.012&&k.y<.034?10.:8.);
  return r;
}
vec2 map(vec3 p){
  // half a sugar disc each: together they make one
  vec3 c=p-vec3(.17,.02,0);
  float d=max(cyl(c,.37,.024,.008),p.x-.168); d=min(d,max(max(length(vec2(length(c.xz)-.37,c.y+.004))-.014,p.x-.168),-9.));
  float s=smoothstep(.22,1.,p.y); p.x-=uPose.y*s*s*.17; p.y+=abs(uPose.y)*s*s*.012;
  vec2 r=uWho<.5?bride(p):groom(p);
  put(r,d,11.);
  return r;
}
void main(){
  float ct=cos(uPose.x), st=sin(uPose.x); mat2 rot=mat2(ct,st,-st,ct);   // world to figure
  vec3 a=(uCam-uPos)/uSize, d=normalize(vP-uCam); a.xy=a.xy*rot; vec3 dl=d; dl.xy=dl.xy*rot; a.x*=uPose.w; dl.x*=uPose.w;
  // a slight turn towards the viewer
  float ry=.42; mat2 ro=mat2(cos(ry),sin(ry),-sin(ry),cos(ry)); a.xz=ro*a.xz; dl.xz=ro*dl.xz;
  wob=uTime*.6;
  vec3 bc=a-vec3(0,.52,0); float b=dot(bc,dl), h=b*b-dot(bc,bc)+.50; if(h<0.) discard;
  float t=-b-sqrt(h), tm=-b+sqrt(h), px=uPx*length(uCam-uPos)/uSize, cov=0., near=9.; vec2 m=vec2(0); float th=-1., tn=t;
  for(int i=0;i<70;i++){ m=map(a+dl*t); if(m.x<near){near=m.x;tn=t;} if(m.x<px*.35){th=t;break;} t+=m.x*.9; if(t>tm) break; }
  float solid=step(0.,th); cov=solid>.5?1.:smoothstep(px*1.3,px*.3,near); if(cov<=.01) discard; if(th<0.) th=tn;
  vec3 p=a+dl*th; vec2 e=vec2(1,-1)*max(px*.5,.0018); m=map(p);
  vec3 n=normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);
  float id=m.y; vec3 c=vec3(.93,.90,.86); float gloss=.25;
  vec3 q=p; float ss=smoothstep(.22,1.,q.y); q.x-=uPose.y*ss*ss*.17;
  if(id==2.) c=vec3(.93,.66,.52); if(id==3.) c=uWho<.5?vec3(.28,.10,.04):vec3(.05,.03,.025); if(id==4.) c=vec3(.95,.95,1.);
  if(id==5.) c=mix(vec3(.95,.12,.25),vec3(1.,.75,.35),step(0.,sin(q.x*120.)*sin(q.y*120.)*sin(q.z*120.))); if(id==6.) c=vec3(.15,.4,.12);
  if(id==7.) c=vec3(.13,.13,.17); if(id==8.) {c=vec3(.02,.02,.028);gloss=.9;} if(id==9.) c=vec3(.035,.05,.12); if(id==10.) c=vec3(.75,.80,.9);
  if(id==2.){ // faces
    vec3 f=q-vec3(.014,.845,0); float ey=min(length(vec2(abs(f.z)-.024,f.y-.012)),1.); if(f.x>.02) c=mix(c,vec3(.03),smoothstep(.0085,.006,ey));
    if(f.x>.02) c=mix(c,vec3(.95,.32,.30),.55*smoothstep(.020,.008,length(vec2(abs(f.z)-.036,f.y+.014))));
    if(f.x>.02&&uWho<.5) c=mix(c,vec3(.8,.05,.10),smoothstep(.010,.007,length(vec2(f.z,(f.y+.030)*2.)))); }
  if(id==1.&&uWho<.5) c*=.90+.10*sin(q.y*70.);
  // to world
  vec3 N=n; N.xz=N.xz*ro; N.x*=uPose.w; N.xy=rot*N.xy; vec3 V=d;
  vec3 L=normalize(vec3(0,.30,1.)); float nv=max(dot(-V,N),0.);
  float occ=clamp(map(p+n*.06).x/.06,.25,1.)*mix(.55,1.,smoothstep(0.,.35,p.y));
  float wrap=max((dot(N,L)+.55)/1.55,0.);
  vec3 fill=uAmb*(1.5+.7*N.y+.5*max(-N.z,0.));
  vec3 col=c*(fill*occ+uSunCol*(wrap*wrap*.75+.05));
  if(id==4.||id==1.) col+=c*uSunCol*(id==4.?.42:.14);                   // light comes through sugar and tulle
  col+=uSunCol*pow(1.-nv,3.)*smoothstep(-.35,.5,dot(N,L))*1.1*mix(.35,1.,solid);
  vec3 R=reflect(V,N); col+=min(env(vec3(R.x,abs(R.y),R.z)),vec3(1.6))*(.03+.5*pow(1.-nv,5.))*gloss*2.*occ*solid;
  float A=cov*(id==4.?mix(.72,1.,pow(1.-nv,2.)):1.);
  vec3 w=uCam+d*(th*uSize); vec4 cp=vec4(0); float z=dot(w-uCam,uF); const float zn=.02,zf=60.;
  gl_FragDepth=clamp(((zf+zn)/(zf-zn)-2.*zf*zn/(zf-zn)/z)*.5+.5,0.,1.);
  o=vec4(col,A);
}`;

const FS_KNIFE = GL_MARCH + `
uniform vec3 uTip; uniform float uTurn; const float KS=.60; uniform sampler2D FACE; uniform vec4 uRect;
// Local frame: y up the blade from the tip, x across the blade, z through it.
vec2 map(vec3 p){
  vec2 r=vec2(9.,0.);
  // blade: straight spine on the right, belly curving up to meet it at the tip
  float u=clamp(p.y/.34,0.,1.), edge=mix(-.002,-.142,sqrt(1.-(1.-u)*(1.-u))), w=(.010-edge)*.5, cx=(.010+edge)*.5;
  float th=.0009+.0062*smoothstep(edge,.0,p.x);
  vec3 q=p-vec3(cx,0,0); float d=max(max(abs(q.x)-w,abs(q.z)-th),max(-p.y,p.y-.80)); put(r,d*.6,1.);
  p.x+=.066; float y=p.y-.86;
  put(r,max(length(vec2(p.x*.42,p.z*1.1))-.030*smoothstep(.95,.80,p.y)-.004,max(.795-p.y,p.y-.90)),2.);
  put(r,cap(p,vec3(0,.84,0),vec3(0,.90,0),.022,.017),2.);
  float a=atan(p.z,p.x);
  float prof=.018+.013*smoothstep(.04,.30,y)-.007*smoothstep(.30,.42,y)+.006*exp(-pow((y-.055)*60.,2.))+.007*exp(-pow((y-.40)*60.,2.));
  float hd=max(length(vec2(p.x,p.z*1.25))-prof-.0012*sin(a*6.),max(-y,y-.44)); put(r,hd*.6,2.);
  put(r,length(p-vec3(0,1.315,0))-.027,2.);
  // ribbon
  vec3 b=p-vec3(0,.905,-.024); float flop=.012*sin(uTime*1.7+b.x*20.);
  for(float s=-1.;s<2.;s+=2.){ vec3 l=b-vec3(s*.048,.012,0); l.xy=mat2(.94,s*.34,-s*.34,.94)*l.xy; float e=length(vec2(length(l.xy*vec2(.62,1.15))-.028,0.)); put(r,max(e-.0028,abs(l.z)-.016)*.55,3.);
    vec3 t=b-vec3(s*(.018+max(-b.y,0.)*.32),0.,flop*max(-b.y,0.)*8.); put(r,max(max(abs(t.x)-.012,abs(t.z)-.002),max(b.y,-b.y-.17-.02*s-.6*abs(t.x)))*.6,3.); }
  put(r,length(b*vec3(1.,1.1,1.))-.015,3.);
  return r;
}
void main(){
  float c=cos(uTurn), s=sin(uTurn); mat2 ro=mat2(c,s,-s,c);
  vec3 a=(uCam-uTip)/KS, d=normalize(vP-uCam), dl=d; a.xz=ro*a.xz; dl.xz=ro*dl.xz;
  float t=max(length(vP-uCam)/KS-.45,0.), tm=t+.9, near=9., px=uPx*t, th=-1., tn=t; vec2 m;
  for(int i=0;i<80;i++){ m=map(a+dl*t); if(m.x<near){near=m.x;tn=t;} if(m.x<px*.35){th=t;break;} t+=m.x; if(t>tm) break; }
  float cov=th>0.?1.:smoothstep(px*1.3,px*.3,near); if(cov<=.01) discard; if(th<0.) th=tn;
  vec3 p=a+dl*th; vec2 e=vec2(1,-1)*max(px*.5,.0006); m=map(p);
  vec3 n=normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);
  vec3 N=n; if(m.y<1.5) N=normalize(N+vec3((p.x+.066)*4.2,(noise2(p.xy*vec2(300.,8.))-.5)*.02+sin(p.y*5.+1.)*.07,0)); N.xz=N.xz*ro;
  vec3 R=reflect(d,N); float nv=max(dot(-d,N),0.); vec3 col;
  vec3 up=R.z>0.?env(vec3(R.x,abs(R.y),R.z)):(mix(vec3(.03,.035,.055),vec3(.34,.38,.48),smoothstep(-.35,.8,R.y+.35*sin(R.x*5.+1.)))+vec3(1.1,1.02,.92)*pow(max(0.,1.-abs(R.x+.18+R.y*.5)*3.2),2.))*(uAmb.z*3.4);
  vec2 fu=(vec2(uTip.x+(p.x*3.+R.x*.7),p.y*KS+uTip.y)-uRect.xy)/(uRect.zw-uRect.xy); vec4 f=textureLod(FACE,fu,3.); if(fu.y>1.) f=vec4(0);
  if(m.y<2.5){ vec3 tint=m.y<1.5?vec3(.93,.95,1.):vec3(1.,.80,.46); col=mix(up,f.rgb*.9,f.a*step(R.z,.3)*.6)*tint*(.72+.28*pow(1.-nv,4.));
    if(m.y<1.5){ float bx=p.x+.040, en=smoothstep(.0016,.0006,abs(bx-.034))*step(.10,p.y)*step(p.y,.76)+.8*smoothstep(.0020,.0007,abs(abs(bx-.004-.008*sin(p.y*60.))-.009))*smoothstep(.30,.34,p.y)*step(p.y,.74); col*=1.-.55*en; col+=uSunCol*.10; } }
  else { col=vec3(.98,.95,.90)*(uAmb*(1.7+.8*N.y)+uSunCol*(.25+.5*max(N.z,0.)))+uSunCol*pow(1.-nv,3.)*.5; }
  o=vec4(col,cov);
}`;

// Sprinkles fall, land on whatever is there, and then belong to that moment of the past.
const VS_SPRINKLE = GL_SCENE + `
uniform sampler2D HIST; uniform float uFall, uFlow0; out vec2 vQ; out vec3 vC;
float ageOfRow(float k){ return k<1.?k*uHead.y*DT:(k-1.+uHead.y)*DT; }
void main(){
  float i=float(gl_InstanceID); vec4 h=vec4(hash1(i*1.13),hash1(i*2.71+3.),hash1(i*3.97+7.),hash1(i*5.31+11.)); float hc=hash1(i*7.77+2.);
  float X=(h.x-.5)*2.6*(.4+h.y), z0=h.z<.10?-h.z*5.:mix(0.,2.8,h.z*h.z), age0=ageOfZ(z0)+max(uFlow-uFlow0,0.)*step(0.,z0), z=z0<0.?z0:zOfAge(age0);
  float k=age0/DT, r=k<uHead.y?uHead.x-k/uHead.y:uHead.x-1.-(k-uHead.y);
  vec4 s=textureLod(HIST,vec2((X+MID)/LEN+.5/GW,(mod(r,NT)+.5)/NT),0.);
  float carve=max(s.w,0.)*(.055+max(s.x-.26,0.)*.62)*smoothstep(0.,.35,z)*smoothstep(.09,.25,s.x);
  float floorY=max(lift(s.x,z)-carve,s.y)+.003; if(z<0.) floorY=.004;
  float t=uFall-h.y*7.-h.w*1.5, y=1.35+h.w*.5-t*(.23+.12*h.z), land=step(y,floorY); y=max(y,floorY);
  float a=h.w*6.28+(land>.5?0.:t*(2.+3.*h.x)), el=land>.5?.12:sin(t*3.+i)*1.2;
  vec3 ax=vec3(cos(a)*cos(el),sin(el),sin(a)*cos(el)); 
  vec3 p=vec3(X+(1.-land)*.02*sin(t*2.+i)+coast(X,z,age0)*step(0.,z)+meander(z),y,z);
  if(t<0.||p.y>1.7){ gl_Position=vec4(-9,-9,0,1); return; }
  vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; vec3 vd=normalize(p-uCam); vec3 sd=normalize(cross(ax,vd)+1e-4);
  float L=.0105,W=.0030; vQ=vec2(c.x*(L+W)/W,c.y);
  vec3 pal=hc<.17?vec3(1.,.16,.30):hc<.34?vec3(1.,.72,.10):hc<.5?vec3(.20,.75,.95):hc<.67?vec3(.50,.85,.20):hc<.84?vec3(1.,.95,.9):vec3(.72,.35,.95); vC=pow(pal,vec3(1.8));
  gl_Position=project(p+ax*c.x*(L+W)+sd*c.y*W);
}`;
const FS_SPRINKLE = `in vec2 vQ; in vec3 vC; uniform vec3 uSunCol,uAmb; out vec4 o;
void main(){ const float A=3.5; vec2 q=vec2(max(abs(vQ.x)-A,0.),vQ.y); float d=length(q); float w=fwidth(d); float a=smoothstep(1.,1.-w*1.2,d); if(a<=0.) discard;
  float n=sqrt(max(1.-d*d,0.)); vec3 c=vC*(uAmb*(1.5+vQ.y*.5)+uSunCol*(.35+.5*pow(1.-n,2.)))+uSunCol*.25*pow(max(1.-abs(vQ.y-.45),0.),8.)*step(abs(vQ.x),A); o=vec4(c,a); }`;

const Actors = {
  SIZE: 0.112,
  z: 0.05,              // how far behind the cut face the couple stand
  init() {
    const P = (v, s) => GLH.program(v, s, Render.defs);
    this.pr = { topper: P(VS_CARD, FS_TOPPER), knife: P(VS_CARD, FS_KNIFE), sprinkle: P(VS_SPRINKLE, FS_SPRINKLE) };
    this.toppers = [
      { x: -0.5, y: 0.3, tilt: 0, lean: 0, wave: 0, face: 1 },
      { x: 0.5, y: 0.3, tilt: 0, lean: 0, wave: 0, face: -1 },
    ];
    this.knife = { on: false, x: 0, y: 2, turn: 1.1 };
    this.fall = -1; this.flow0 = 0;
  },
  // stage 0: behind the cut face. stage 1: in front of it.
  draw(c, stage) {
    const gl = GLH.gl, px = 2 * c.uTan[1] / Render.h;
    if (stage === 0) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      if (this.fall >= 0) { GLH.use(this.pr.sprinkle, { ...c, uFall: this.fall, uFlow0: this.flow0 }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 2600); }
      for (const i of [0, 1]) {
        const t = this.toppers[i], S = this.SIZE;
        GLH.use(this.pr.topper, { ...c, uPos: [t.x, t.y, this.z], uPose: [t.tilt, t.lean, t.wave, t.face], uWho: i, uSize: S, uPx: px,
          uMid: [t.x, t.y + S * 0.52, this.z], uHalf: [S * 0.72, S * 0.74], uUpright: 0 });
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.disable(gl.BLEND);
    } else if (this.knife.on) {
      const k = this.knife;
      GLH.use(this.pr.knife, { ...c, uTip: [k.x, k.y, -0.06], uTurn: k.turn, uPx: px, uMid: [k.x, k.y + 0.405, -0.06], uHalf: [0.14, 0.44], uUpright: 1 });
      gl.disable(gl.DEPTH_TEST); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.DEPTH_TEST);
    }
  },
};
