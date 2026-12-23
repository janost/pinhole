// Everything that is drawn once a frame behind the rain: the backdrop, the live ground, the church, the lightning.
// It is rendered at half size on purpose. The focus is on the drops.
import { gl, program, target, fullscreen, FULL_VS } from './gl.js';
import { COMMON, CHURCH_SDF, TURF, CHURCH, CHURCH_TURN, EYE, BELL } from './world.js';
import { WAVE } from './drops.js';
import { BOW_GLSL } from './bow.js';

const v3 = a => `vec3(${a.map(x => x.toFixed(4)).join(',')})`;

const WORLD_FS = `
in vec2 uv; out vec4 o;
uniform vec3 uCam; uniform mat3 uCamM; uniform vec2 uTan; uniform sampler2D tStorm, tTower, tBoard; uniform vec3 uTower; uniform float uTo, uBowAmt, uFall, uTs, uBolt, uSwing, uWet, uBoardOn, uWave; uniform vec3 uBoltDir;
#define SWING uSwing
${COMMON}${CHURCH_SDF}${TURF}${BOW_GLSL}
// A panorama is only right from where it was baked. Hanging it on a wall round the field gives the rest of the parallax.
vec3 hang(sampler2D t,vec3 eye,float R,vec3 ro,vec3 rd,float lod){
  vec2 c=ro.xz-(t_is(eye)); float a=dot(rd.xz,rd.xz), b=dot(c,rd.xz), k=dot(c,c)-R*R; float s=a>1e-6&&k<0.?(-b+sqrt(max(b*b-a*k,0.)))/a:300.;
  if(rd.y<0.) s=min(s,-ro.y/rd.y); return textureLod(t,panoUV(normalize(ro+rd*min(s,4000.)-eye)),lod).rgb; }
vec3 backdrop(vec3 ro,vec3 rd,float lod){ vec3 c=vec3(0.); if(uTo<1.) c=hang(tStorm,${v3(EYE)},64.,ro,rd,lod); if(uTo>0.) c=mix(c,hang(tTower,uTower,70.,ro,rd,lod),uTo); return c; }
float shCh(vec3 p,vec3 l){ float t=.12,s=1.; for(int i=0;i<18;i++){ float d=mapChurch(p+l*t).x; s=min(s,.5+10.*d/t); if(s<=0.) break; t+=clamp(d,.12,3.); if(t>30.) break; } s=sat(s); return s*s*(3.-2.*s); }
vec2 mapC(vec3 p){ return mapChurch(p); }
vec3 nC(vec3 p,float e){ vec2 k=vec2(1,-1); return normalize(k.xyy*mapC(p+k.xyy*e).x+k.yyx*mapC(p+k.yyx*e).x+k.yxy*mapC(p+k.yxy*e).x+k.xxx*mapC(p+k.xxx*e).x); }
vec2 mapS(vec3 p){ // stumps, with somebody's bat and cap left behind on them
  vec3 q=p; q.z=abs(q.z+14.)-9.; float st=1e9; for(int i=-1;i<2;i++){ vec3 s=q-vec3(float(i)*.098,0,0); st=min(st,max(length(s.xz)-.019,s.y-.71)); st=min(st,length(s-vec3(0,.71,0))-.019); }
  float bl=length(vec2(length(vec2(q.y-.735,q.z)),max(abs(q.x)-.115,0.)))-.010; vec2 r=vec2(min(st,bl),1.);
  vec3 b=p-vec3(.235,.0,-4.93); b.xy=rot(.24)*b.xy; b.yz=rot(-.05)*b.yz; float bd=box(b-vec3(0,.30,0),vec3(.054,.29,.014+.012*sat(1.-abs(b.x)/.054)))-.006; bd=min(bd,max(length(b.xz)-.0165,abs(b.y-.74)-.16)); r=mn(r,vec2(bd,b.y>.60?3.:2.));
  vec3 c=p-vec3(-.098,.775,-5.); c.xz=rot(.5)*c.xz; float cp=max(length(c*vec3(1.,1.35,1.))-.098,-c.y-.01); cp=min(cp,box(c-vec3(0,-.004,.115),vec3(.062-.35*max(c.z-.1,0.),.004,.05))-.003); r=mn(r,vec2(cp,4.)); r=mn(r,vec2(length(c-vec3(0,.075,0))-.010,4.5));
  return r; }
float ripples(vec2 x,float T){ float s=0.; for(int i=0;i<2;i++){ vec2 g=x/(.21+.13*float(i))+float(i)*7.3, id=floor(g); float h=hash2(id).x; float c=T*(1.3+h)+h*9.; vec2 q=fract(g)-.5-(hash2(id+floor(c))-.5)*.5; float t=fract(c), r=length(q)-t*.42; s+=sin(r*62.)*exp(-r*r*260.)*(1.-t); } return s; }
void main(){
  vec3 rd=normalize(uCamM*vec3((uv*2.-1.)*uTan,-1.)), ro=uCam; vec3 sunC=vec3(4.3,2.45,1.0), sky=vec3(.15,.195,.26), hz=vec3(.10,.125,.145);
  vec3 c=backdrop(ro,rd,0.); float dist=300.; float open=rd.y<.24?smoothstep(-.012,.022,c.b-c.g)*smoothstep(.07,.11,rd.y):1.; // is this sky? the lightning has to go behind the trees
  float bg=exp(-9.*(1.-sat(dot(rd,uBoltDir)))); c+=uBolt*vec3(.40,.47,.75)*bg*(.03+c*1.3)*smoothstep(-.02,.05,rd.y);
  if(rd.y<-.002){ float t=-ro.y/rd.y; vec3 p=ro+rd*t; float lim=mix(56.,52.,uTo); float edge=smoothstep(lim,lim-12.,length(p.xz-vec2(0,-14.*uTo)-vec2(0,-4.)))*smoothstep(150.,110.,t);
    if(edge>0.){ float worn; vec3 a=turf(p.xz,t,worn); float sh=textureLod(tGround,gUV(p.xz),0.).r;
      vec3 g=a*(sunC*SUN_A.y*1.9*sh+sky*1.3);
      // soaked: the hollows hold water and the water holds the sky
      float near=exp(-t*.05); float low=vn(vec3(p.xz*.42,8.))*.66+vn(vec3(p.xz*1.3,3.))*.27+vn(vec3(p.xz*4.6,3.))*.07; float high=smoothstep(3.,12.,uCam.y); float pw=.018+.0012*min(t,60.); float pud=smoothstep(-pw,pw,low+worn*.05-.590-.050*high)*uWet; float rp=pud>0.&&near>.1?ripples(p.xz,uFall)*near:0.;
      vec3 n=normalize(vec3(rp*.10+(vn(vec3(p.xz*30.,1.))-.5)*.02,1.,rp*.10*cos(p.x*40.))); vec3 r=reflect(rd,n); r.y=abs(r.y); vec3 rf=textureLod(tStorm,panoUV(r),1.).rgb; rf+=uBolt*vec3(.40,.47,.75)*exp(-9.*(1.-sat(dot(r,uBoltDir))))*.35; rf+=bowAt(normalize(r))*uBowAmt*.22;
      float fr=.03+.97*pow(1.-sat(dot(-rd,n)),4.); g=mix(g,g*.55,pud); g=mix(g,rf*1.1,pud*mix(.35,1.,fr));
      float gl=vn(vec3(p.xz*90.,2.)); g+=rf*(1.-pud)*uWet*fr*.35*(.4+1.6*gl*gl)*exp(-t*.02);
      if(uWave>0.){ float d=uWave*${WAVE.toFixed(1)}-length(p-${v3(BELL)}); float br=vn(vec3(p.xz*3.,uFall*4.)); g+=vec3(1.,.80,.50)*(exp(-abs(d)*(d>0.?.16:2.2))*(.35+.9*br)+.6*exp(-d*d*1.4))*.42*exp(-uWave*.13); }
      g=mix(hz,g,exp(-t/330.)); c=mix(c,g,edge); } dist=t; open=0.; }
  if(uBoardOn>0.&&rd.z<0.){ float t=(-62.18-ro.z)/rd.z; vec3 p=ro+rd*t; vec2 q=(p.xy-vec2(8.5,2.6))/vec2(2.86,1.61); if(t>0.&&max(abs(q.x),abs(q.y))<1.) c=mix(c,textureLod(tBoard,q*.5+.5,1.).rgb*vec3(.95,.72,.48)*1.25+.008,.95); }
  // the church stands in front of its own panorama
  { vec3 bc=CHURCH+vec3(-3.,16.,-8.), bh=vec3(16.,16.5,17.); vec3 iv=1./rd, t0=(bc-bh-ro)*iv, t1=(bc+bh-ro)*iv; vec3 mi=min(t0,t1), ma=max(t0,t1); float a=max(max(mi.x,max(mi.y,mi.z)),.05), b=min(ma.x,min(ma.y,ma.z));
    if(b>a){ float t=a; vec2 h; bool hit=false; for(int i=0;i<70;i++){ h=mapC(ro+rd*t); if(h.x<.0016*t){ hit=true; break; } t+=h.x; if(t>b) break; }
      if(hit){ vec3 p=ro+rd*t; if(p.y>-.05){ vec3 n=nC(p,.004+.0016*t); float ao=0.; for(int i=1;i<4;i++){ float s=float(i)*.4; ao+=max(s-mapC(p+n*s).x,0.)/pow(1.7,float(i)); } ao=exp(-ao*1.1);
        float sh=shCh(p+n*.06,SUN_A); vec3 a=vec3(.5); float gloss=.12;
        if(h.y<2.5) a=mix(stone(p,n),vec3(.33,.27,.185)*(.75+.5*vn(p*.7)),.75*smoothstep(25.,75.,t)); else if(h.y<3.5){ float r=fract(p.y/.24+.3*hash(floor(p.y/.24))); a=mix(vec3(.12,.13,.15),vec3(.20,.20,.215),vn(p*vec3(3.,4.2,3.)))*mix(.7,1.,smoothstep(0.,.2,r)); gloss=.5; }
        else if(h.y<5.5) a=vec3(.09,.06,.035); else if(h.y<9.2) a=vec3(.9,.6,.18); else if(h.y<9.8){ vec3 q=p-CHURCH; q.xz=rot(${CHURCH_TURN.toFixed(3)})*q.xz; q.y-=9.55; q.xy/=.95; float R=length(q.xy), an=atan(q.x,q.y); float ink=step(.72,R)*step(R,.88)*step(abs(fract(an/(2.*PI)*12.+.5)-.5),.09)+step(abs(dot(q.xy,vec2(cos(4.1),-sin(4.1)))),.05)*step(0.,dot(q.xy,vec2(sin(4.1),cos(4.1))))*step(R,.75)+step(abs(dot(q.xy,vec2(cos(5.3),-sin(5.3)))),.065)*step(0.,dot(q.xy,vec2(sin(5.3),cos(5.3))))*step(R,.5)+step(.93,R); a=vec3(.80,.77,.66)*(1.-.92*sat(ink)); }
        else { a=vec3(.46,.29,.10)*(.7+.6*vn(p*9.)); gloss=2.2; }
        vec3 L=a*(sunC*sat(dot(n,SUN_A))*sh+mix(vec3(.05,.06,.045),sky,n.y*.5+.5)*ao*1.3); L+=a*uBolt*vec3(.5,.6,1.)*1.1*sat(dot(n,uBoltDir))*ao;
        vec3 r=reflect(rd,n); float fr=pow(1.-sat(-dot(rd,n)),5.); L+=(.05+.6*fr)*gloss*textureLod(tStorm,panoUV(r),5.).rgb*ao*1.4+sunC*gloss*.7*pow(sat(dot(r,SUN_A)),50.)*sh;
        if(uWave>=0.&&h.y>9.8) L+=a*vec3(6.,4.2,2.)*exp(-uWave*1.6)*(.25+.75*sat(dot(n,normalize(vec3(.6,.3,.7)))))*(.6+.4*cos(uWave*37.))*.7;
        c=mix(hz,L,exp(-t/330.)); dist=t; open=0.; } } } }
  { vec3 bc=vec3(0.,.5,-14.); float t=(-4.7-ro.z)/rd.z; if(ro.z>-4.6&&rd.z<0.){ vec3 p0=ro+rd*t; bool nearHit=max(abs(p0.x-.1),abs(p0.y-.45))<.62; float t2=(-22.8-ro.z)/rd.z; vec3 p2=ro+rd*t2; if(!nearHit&&max(abs(p2.x),abs(p2.y-.4))<.45) t=t2; else if(!nearHit) t=-1.;
      if(t>0.){ vec2 h; bool hit=false; float t0=t; for(int i=0;i<34;i++){ h=mapS(ro+rd*t); if(h.x<.0006*t){ hit=true; break; } t+=h.x*.9; if(t>t0+1.3) break; }
        if(hit){ vec3 p=ro+rd*t; vec2 k=vec2(1,-1); float e=.0008*t; vec3 n=normalize(k.xyy*mapS(p+k.xyy*e).x+k.yyx*mapS(p+k.yyx*e).x+k.yxy*mapS(p+k.yxy*e).x+k.xxx*mapS(p+k.xxx*e).x);
          float gr=vn(p*vec3(90.,4.,90.)); vec3 a=h.y<1.5?mix(vec3(.50,.33,.15),vec3(.62,.44,.22),gr):h.y<2.5?mix(vec3(.58,.43,.23),vec3(.70,.55,.32),gr):h.y<3.5?vec3(.05,.045,.05):h.y<4.2?vec3(.21,.025,.04)*(abs(fract(atan(p.x+.098,p.z+5.)*1.2)-.5)<.06?.6:1.):vec3(.55,.40,.12);
          vec3 L=a*(sunC*sat(dot(n,SUN_A))+mix(vec3(.06,.08,.03),sky,n.y*.5+.5)*1.2*smoothstep(-.1,.25,p.y)); vec3 r=reflect(rd,n); L+=(.05+.5*pow(1.-sat(-dot(rd,n)),5.))*textureLod(tStorm,panoUV(r),4.).rgb+sunC*.35*pow(sat(dot(r,SUN_A)),70.); c=L; dist=t; open=0.; } } } }
  c+=bowAt(rd)*uBowAmt*.46*(1.-exp(-dist/55.));
  o=vec4(max(c,0.),open);
}`.replace('t_is(eye)', 'eye.xz');

// The stroke. A fork of thick lines in the sky, hottest along the middle.
const BOLT_VS = `
layout(location=0) in vec4 a; layout(location=1) in vec4 b; // two ends and their widths
uniform mat3 uView; uniform vec3 uCam; uniform vec2 uProj, uRes; out vec2 vX; out float vW;
void main(){ vec3 p=uView*(a.xyz-uCam), q=uView*(b.xyz-uCam); if(p.z>-1.||q.z>-1.){ gl_Position=vec4(2.); return; }
  float K=uProj.y*uRes.y*.5; vec2 s=p.xy/-p.z*K, e=q.xy/-q.z*K; vec2 d=normalize(e-s), n=vec2(d.y,-d.x); vec2 k=vec2(float(gl_VertexID&1)*2.-1.,float(gl_VertexID>>1));
  float w0=a.w*K/-p.z, w1=b.w*K/-q.z; float glow=9.; float w=max(mix(w0,w1,k.y),.35); vec2 x=mix(s,e,k.y)+n*k.x*(w*glow+1.5)+d*(k.y*2.-1.)*w; vX=vec2(k.x*(glow+1.5/w),0.); vW=mix(w0,w1,k.y); gl_Position=vec4(x/(uRes*.5),0.,1.); }`;
const BOLT_FS = `in vec2 vX; in float vW; out vec4 o; uniform float uBolt; void main(){ float x=abs(vX.x); float c=smoothstep(1.5,.4,x), g=exp(-x*.62)*smoothstep(10.,3.,x); o=vec4((vec3(5.5,6.,8.)*c+vec3(.34,.42,1.1)*g)*uBolt*min(1.,vW/.35+.25),0.); }`;

const BLUR_FS = `in vec2 uv; out vec4 o; uniform sampler2D tIn; uniform vec2 uPx; uniform float uR;
void main(){ vec3 s=vec3(0.); float w=0.; float n=22.; for(float i=0.;i<n;i++){ float r=sqrt((i+.5)/n), a=i*2.39996; vec3 c=textureLod(tIn,uv+vec2(cos(a),sin(a))*r*uR*uPx,0.).rgb; float k=1.+1.6*dot(c,vec3(.33)); s+=c*k; w+=k; } o=vec4(s/w,1.); }`;

// uDim takes the world down a stop while the rain hangs, so that the drops are the brightest thing in it.
const COPY_FS = `in vec2 uv; out vec4 o; uniform sampler2D tIn; uniform float uDim; void main(){ vec3 c=textureLod(tIn,uv,0.).rgb; float l=dot(c,vec3(.21,.72,.07)); o=vec4(c*mix(1.,.52+.34*smoothstep(.05,1.2,l),uDim),1.); }`;
const DOWN_FS = `in vec2 uv; out vec4 o; uniform sampler2D tIn; uniform vec2 uPx; uniform float uThr;
void main(){ vec3 c=vec3(0.); c+=textureLod(tIn,uv+uPx*vec2(-1,-1),0.).rgb+textureLod(tIn,uv+uPx*vec2(1,-1),0.).rgb+textureLod(tIn,uv+uPx*vec2(-1,1),0.).rgb+textureLod(tIn,uv+uPx*vec2(1,1),0.).rgb; c*=.25; float l=max(c.r,max(c.g,c.b)); c*=max(l-uThr,0.)/max(l,1e-4); o=vec4(min(c,vec3(24.)),1.); }`;
const UP_FS = `in vec2 uv; out vec4 o; uniform sampler2D tIn; uniform vec2 uPx; uniform float uK; void main(){ vec3 c=textureLod(tIn,uv,0.).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(i==0?1:i==1?-1:0,i==2?1:i==3?-1:0); c+=textureLod(tIn,uv+uPx*d*1.4,0.).rgb*2.; vec2 e=vec2(i<2?1:-1,(i&1)==0?1:-1); c+=textureLod(tIn,uv+uPx*e,0.).rgb; } o=vec4(c/16.*uK,1.); }`;
const FINAL_FS = `in vec2 uv; out vec4 o; uniform sampler2D tIn, tBloom; uniform float uFlash, uSeed, uBlack, uFairLook; uniform vec2 uRes;
vec3 agx(vec3 v){ // AgX, the short polynomial fit
  const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  v=m*v; v=clamp(log2(max(v,1e-10)),-12.47393,4.026069); v=(v+12.47393)/16.5; vec3 x2=v*v, x4=x2*x2; return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; }
vec3 unagx(vec3 v){ const mat3 m=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return m*v; }
void main(){
  vec2 q=uv-.5; vec3 c=textureLod(tIn,uv,0.).rgb; c+=textureLod(tBloom,uv,0.).rgb*.04;
  c+=uFlash*vec3(.75,.85,1.2); c*=1.-.62*dot(q,q)*1.3;
  c=agx(c*1.55); vec3 l=vec3(dot(c,vec3(.2126,.7152,.0722))); c=pow(c,vec3(1.22)); c=l+(c-l)*1.38; c=unagx(c);
  float g=fract(sin(dot(gl_FragCoord.xy+uSeed*61.7,vec2(12.9898,78.233)))*43758.5453)-.5; c+=g*.022*(1.-.6*l);
  o=vec4(clamp(c,0.,1.)*uBlack,1.);
}`;

export class View {
  constructor() {
    this.pWorld = program('world', FULL_VS, WORLD_FS); this.pBolt = program('bolt', BOLT_VS, BOLT_FS); this.pBlur = program('blur', FULL_VS, BLUR_FS);
    this.pDown = program('down', FULL_VS, DOWN_FS); this.pUp = program('up', FULL_VS, UP_FS); this.pFinal = program('final', FULL_VS, FINAL_FS); this.pCopy = program('copy', FULL_VS, COPY_FS);
  }
  resize(w, h) {
    for (const t of this.all || []) t.free();
    this.w = w; this.h = h; const f = (k, o) => target(Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k)), o);
    this.world = f(.5, { format: 'hdra' }); this.soft = f(.5); this.main = f(1); this.mips = [.5, .25, .125, .0625, .03125].map(k => f(k));
    this.all = [this.world, this.soft, this.main, ...this.mips];
  }
  drawWorld(U, bolt, blur, dim) {
    gl.disable(gl.BLEND);
    this.world.bind(); this.pWorld.use(U); fullscreen();
    if (U.uBolt > 0) { gl.enable(gl.BLEND); gl.blendFunc(gl.DST_ALPHA, gl.ONE); this.pBolt.use(U, { uRes: [this.world.w, this.world.h] }); bolt.v.draw(bolt.n); gl.disable(gl.BLEND); }
    // never quite sharp: a little blur hides that this pass is half size
    this.soft.bind(); this.pBlur.use({ tIn: this.world, uPx: [1 / this.world.w, 1 / this.world.h], uR: Math.max(.75, blur) }); fullscreen();
    this.main.bind(); this.pCopy.use({ tIn: this.soft, uDim: dim }); fullscreen();
  }
  finish(S, out) {
    let from = this.main;
    this.mips.forEach((m, i) => { m.bind(); this.pDown.use({ tIn: from, uPx: [.5 / from.w, .5 / from.h].map(x => x * 1), uThr: i ? 0 : .75 }); fullscreen(); from = m; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.mips.length - 1; i > 0; i--) { this.mips[i - 1].bind(); this.pUp.use({ tIn: this.mips[i], uPx: [1 / this.mips[i].w, 1 / this.mips[i].h], uK: 1.15 }); fullscreen(); }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, out.width, out.height);
    this.pFinal.use({ tIn: this.main, tBloom: this.mips[0], uFlash: S.flash, uSeed: S.seed, uBlack: S.black, uRes: [out.width, out.height] }); fullscreen();
  }
}
