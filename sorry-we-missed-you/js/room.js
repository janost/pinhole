// The bedroom. Its surfaces and the way light bounces round it were worked out beforehand for one fixed viewpoint;
// here each point looks back through the holes in the door, sees some of the street, and is lit by that.
// Room units are metres: x right, y away from the door, z up. The door is the plane y = 0.
import * as G from './gl.js';
import { gl, clamp, mix } from './gl.js';

export const HOLE = [-.35, 1.55], CAM = [.25, .35, 1.5];
const BAKE = [-1, 1, -1.1, .85];                               // the edges of the baked picture, as tangents
export const MAIN = [-.62, .62, -.46, .62], WIDE = 2.6;        // the two pictures of the street: a sharp one and one that sees round corners
export const MAXH = 14, CARDS = 8;

const COMMON = `
uniform sampler2D tMain,tWide; const vec4 MR=vec4(${MAIN.join(',')}); const float WR=${WIDE.toFixed(2)};
vec3 street(vec2 t,float l){ vec2 u=(t-MR.xz)/(MR.yw-MR.xz); vec2 e=min(u,1.-u); float w=smoothstep(0.,.05,min(e.x,e.y)); vec2 v=clamp(t/(2.*WR)+.5,.003,.997); vec3 c=vec3(0);
  if(w<1.) c=textureLod(tWide,v,max(l-2.6,0.)).rgb; if(w>0.) c=mix(c,textureLod(tMain,u,l).rgb,w); return c; }`;

const COEF = COMMON + `
in vec2 vUV; out vec4 o; uniform sampler2D tPrev; uniform float uW[180]; uniform float uArea,uDt,uSnap,uBias; const float UB[6]=float[6](-2.6,-.39,-.08,.22,.53,2.6); const float VB[5]=float[5](-2.6,-.30,-.04,.23,2.6);
// Mean radiance of the street through each of the 20 parts of the hole's view that the bounce light was baked for. Room up is street down.
vec3 cell(int i,int j){ vec3 s=vec3(0); float w=0.; for(int a=0;a<5;a++)for(int b=0;b<5;b++){ vec2 t=vec2(mix(UB[i],UB[i+1],(float(a)+.5)/5.),-mix(VB[j],VB[j+1],(float(b)+.5)/5.)); float k=1./pow(1.+dot(t,t),2.); s+=street(t,4.)*k; w+=k; } return s/w; }
void main(){ int x=int(gl_FragCoord.x); vec3 s=vec3(0); if(x<9){ for(int i=0;i<5;i++)for(int j=0;j<4;j++) s+=cell(i,j)*uW[x*20+i*4+j]; o=vec4(s*uArea,1); }
  else { for(int i=1;i<4;i++)for(int j=0;j<4;j++) s+=cell(i,j); float l=dot(s/12.,vec3(.3,.55,.15))*uArea+1e-5; float e=pow(l,-.86)*uBias; float p=texelFetch(tPrev,ivec2(9,0),0).x; o=vec4(uSnap>.5||p<=0.||isnan(p)?e:exp(mix(log(p),log(e),1.-exp(-uDt*(e<p?2.2:.9)))),l,0,1); } }`;

const ROOM = COMMON + `
in vec2 vUV; out vec4 o;
uniform sampler2D tAlb,tDir,tT1,tT2,tT3,tI1,tI2,tI3,tDep,tCoef,tCard; uniform vec4 uView; uniform vec3 uH[${MAXH}]; uniform int uN; uniform vec2 uBlur; uniform float uArea,uDoor,uTime,uFrame,uLvl,uHaze,uShade; uniform vec4 uCard[${CARDS}]; uniform vec3 uCardS[${CARDS}]; uniform vec4 uYou;
const vec3 CAM=vec3(${CAM.join(',')});
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
// The hole is about 9 mm across, so its picture is softer on whatever is near.
vec3 look(vec2 t,float r,float y){ if(uBlur.x<.003){ float a=.0072/y*(1.+2.6*dot(t,t)), l=max(log2(a*930.)-.25,.3); return street(t,l)*.4+(street(t+vec2(a,a*.4),l)+street(t+vec2(-a*.4,a),l)+street(t-vec2(a,a*.4),l)+street(t+vec2(a*.4,-a),l))*.15; }
  vec3 s=vec3(0); float l=log2(max(uBlur.x,uBlur.y)*930.*1.05); const int N=9; for(int i=0;i<N;i++){ float a=(float(i)+r)*2.39996,q=sqrt((float(i)+.5)/float(N)); s+=street(t+vec2(cos(a),sin(a))*q*uBlur*1.12,max(l,0.)); } return s/float(N); }
void main(){
  vec2 v=mix(uView.xz,uView.yw,vUV); vec2 u=(v-vec2(${BAKE[0]}.,${BAKE[2]}))/vec2(${BAKE[1] - BAKE[0]}.,${(BAKE[3] - BAKE[2]).toFixed(2)}); u.y=1.-u.y;
  float dep=texture(tDep,u).r; vec3 P=CAM+vec3(v.x,1.,v.y)*(dep-CAM.y); vec3 A=texture(tAlb,u).rgb; A*=A; vec4 D=texture(tDir,u); D*=D; float r=ign(gl_FragCoord.xy+uFrame*5.588);
  float g0=D.r, gd=D.b, gl0=D.g;
  if(P.z<.05&&v.y<0.){ vec2 fl=CAM.xy+vec2(v.x,1.)*(CAM.z/-v.y); for(int i=0;i<${CARDS};i++){ if(uCard[i].w<=0.) continue; vec2 q=fl-uCard[i].xy; float c=cos(uCard[i].z),s=sin(uCard[i].z); q=vec2(q.x*c+q.y*s,-q.x*s+q.y*c)/(uCard[i].w*vec2(1.,.66)); vec2 e=abs(q); float sh=max(e.x-.5,(e.y-.5)*.66)*uCard[i].w; if(max(e.x,e.y)<.5){ A=texture(tCard,vec2((q.x+.5)*uCardS[i].x+uCardS[i].y,(.5-q.y)*uCardS[i].x*.66+uCardS[i].z)).rgb; A*=A*.92; gl0*=.4; break; } else A*=1.-.45*exp(-max(sh,0.)*90.); } }
  vec3 t1=texture(tT1,u).rgb,t2=texture(tT2,u).rgb,t3=texture(tT3,u).rgb; vec3 E=vec3(0),S=vec3(0);
  for(int i=0;i<uN;i++){ vec3 q=P-vec3(uH[i].x,0.,uH[i].y); q.y=max(q.y,.05); float d2=dot(q,q); vec2 t=vec2(q.x,-q.z)/q.y; float n; float a=uH[i].z;
    if(i==0) n=mix(g0,gd,uDoor); else { vec2 g=clamp((uH[i].xy-vec2(-1.7,.75))/vec2(1.35,.78),0.,2.); vec3 wx=max(1.-abs(g.x-vec3(0,1,2)),0.),wz=max(1.-abs(g.y-vec3(0,1,2)),0.); vec3 c=vec3(dot(t1,wz),dot(t2,wz),dot(t3,wz)); n=dot(c*c,wx); }
    vec3 L=look(t,r,q.y); float k=q.y/(sqrt(d2)*d2)*a;
    if(uYou.w>0.&&i==0){ // you, standing in the doorway
      float y=P.z/uYou.y, x=abs(P.x-uYou.x)/uYou.y; float hd=length(vec2(x,(y-1.70)*.80))-.118;
      float w=y>1.50?.062+.10*smoothstep(1.56,1.50,y):mix(.245,.162,smoothstep(1.40,1.50,y)); w=min(w,.245); w+=-.050*smoothstep(1.36,1.05,y)+.045*smoothstep(1.02,.80,y); if(y>1.60) w=-.3; float bd=x-w; if(y<.80) bd=max(bd,.030*smoothstep(.80,.5,y)-x);
      float m=smoothstep(-uYou.z,uYou.z,min(hd,bd)*uYou.y); k*=mix(1.,m,uYou.w*smoothstep(1.2,3.2,P.y)); }
    E+=L*n*k; if(i==0) S+=street(t,3.)*gl0*k*3.; }
  vec3 b1=texture(tI1,u).rgb,b2=texture(tI2,u).rgb,b3=texture(tI3,u).rgb; b1*=b1; b2*=b2; b3*=b3;
#define K(i) texelFetch(tCoef,ivec2(i,0),0).rgb
  vec3 B=K(0)*b1.r+K(1)*b1.g+K(2)*b1.b+K(3)*b2.r+K(4)*b2.g+K(5)*b2.b; vec3 R=K(6)*b3.r+K(7)*b3.g+K(8)*b3.b;
  // In a white room the bounced light outweighs the picture three to one. Held well below that here, as if the walls were darker, so the street reads.
  vec3 c=A*(E+B*.13)+S+R*.35;
  // dust in the air: a little of the picture, smeared along every line of sight
  vec3 H=vec3(0); vec3 dir=vec3(v.x,1.,v.y); for(int i=0;i<7;i++){ float s=(float(i)+.5)/7.*(dep-CAM.y); vec3 q=CAM+dir*s-vec3(uH[0].x,0,uH[0].y); H+=street(vec2(q.x,-q.z)/q.y,4.5)*uH[0].z/(dot(q,q)+.5); } c+=H*uHaze*(dep-CAM.y)/7.;
  o=vec4(c*texelFetch(tCoef,ivec2(9,0),0).x*uLvl,1); }`;

// Petals that got in, falling through the light.
const PETALVS = COMMON + `uniform sampler2D tDep,tCoef; uniform vec4 uView; uniform vec3 uH[${MAXH}]; uniform float uTime,uPx,uLvl,uAmt; out vec3 vC; out vec2 vR; out float vS; const vec3 CAM=vec3(${CAM.join(',')});
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
void main(){ vec3 h=h33(vec3(gl_VertexID,gl_VertexID/7,8.1)); float t=uTime*(.8+.4*h.x); vec3 B=vec3(4.2,3.6,2.75); vec3 P=mod(h*B+vec3(sin(t*.9+h.z*30.)*.22+t*.10,t*.16+cos(t*.7+h.x*20.)*.1,-t*.27),B)+vec3(-2.1,1.15,0.);
  vec3 q=P-CAM; vec2 v=vec2(q.x,q.z)/q.y; vec2 n=(v-uView.xz)/(uView.yw-uView.xz); vec2 u=(v-vec2(${BAKE[0]}.,${BAKE[2]}))/vec2(${BAKE[1] - BAKE[0]}.,${(BAKE[3] - BAKE[2]).toFixed(2)}); u.y=1.-u.y; float dep=textureLod(tDep,u,0.).r;
  gl_Position=vec4(n*2.-1.,0,1); if(dep<P.y||fract(h.y*7.)>uAmt) gl_Position=vec4(3,3,3,1); vec3 w=P-vec3(uH[0].x,0,uH[0].y); gl_PointSize=clamp((.013+.007*h.z)*uPx/q.y,2.,60.); float a=t*2.3+h.x*20.; vR=vec2(cos(a),sin(a)); vS=.3+.7*abs(sin(t*1.7+h.y*9.)); vec2 tt=vec2(w.x,-w.z)/w.y; vC=vec3(.92,.62,.67)*(street(tt,1.5)*uH[0].z/dot(w,w)*1.1+street(vec2(0.,.1),6.)*uH[0].z*.02)*texelFetch(tCoef,ivec2(9,0),0).x*uLvl; }`;
const PETALFS = `in vec3 vC; in vec2 vR; in float vS; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; p=vec2(p.x*vR.x+p.y*vR.y,p.y*vR.x-p.x*vR.y); p.y/=vS; float r=dot(p,p)+.5*p.x*p.y*p.y; if(r>1.) discard; float a=smoothstep(1.,.8,r); o=vec4(vC*(.8+.3*p.y)*a,a); }`;

// Motes: bokeh discs that light up with whatever part of the street falls on them.
const DUSTVS = COMMON + `uniform sampler2D tDep,tCoef; uniform vec4 uView; uniform vec3 uH[${MAXH}]; uniform float uTime,uPx,uLvl; out vec3 vC; const vec3 CAM=vec3(${CAM.join(',')});
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
void main(){ vec3 h=h33(vec3(gl_VertexID,gl_VertexID/9,1.3)); float t=uTime*.03; vec3 B=vec3(3.6,3.2,2.2); vec3 P=mod(h*B+vec3(sin(t*3.+h.z*30.)*.12+t*.35,cos(t*2.3+h.x*30.)*.1,sin(t*2.+h.y*30.)*.13-t*.18),B)+vec3(-1.8,.95,.35);
  vec3 q=P-CAM; vec2 v=vec2(q.x,q.z)/q.y; vec2 n=(v-uView.xz)/(uView.yw-uView.xz); vec2 u=(v-vec2(${BAKE[0]}.,${BAKE[2]}))/vec2(${BAKE[1] - BAKE[0]}.,${(BAKE[3] - BAKE[2]).toFixed(2)}); u.y=1.-u.y; float dep=textureLod(tDep,u,0.).r;
  gl_Position=vec4(n*2.-1.,0,1); if(dep<P.y) gl_Position=vec4(3,3,3,1); vec3 w=P-vec3(uH[0].x,0,uH[0].y); float s=(.0011+.0011*h.x+abs(q.y-3.2)*.0013)*uPx/q.y; s=max(s,2.2); gl_PointSize=min(s,26.); float a=min(1.,5./(s*s))*.55+.012; vC=street(vec2(w.x,-w.z)/w.y,2.)*uH[0].z/dot(w,w)*texelFetch(tCoef,ivec2(9,0),0).x*uLvl*a*(.35+.65*sin(uTime*(.4+h.y)+h.z*40.)*.5+.5*.65)*1.5; }`;
const DUSTFS = `in vec3 vC; out vec4 o; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=dot(p,p); o=vec4(vC*smoothstep(1.,.75,r),0); }`;

const POST = `in vec2 vUV; out vec4 o; uniform sampler2D t; uniform float uTime,uBloom,uVig,uRod,uFade,uGrain,uWhite,uSat; uniform vec2 uRes;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 agx(vec3 v){ v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*max(v,1e-6); v=clamp((log2(v)+12.47393)/(4.026069+12.47393),0.,1.); vec3 a=v*v,b=a*a; v=15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;
  float l=dot(v,vec3(.2126,.7152,.0722)); v=l+(pow(max(v*1.02,0.),vec3(1.22))-l)*1.16*uSat; v=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v; return clamp(v,0.,1.); }
void main(){ vec3 c=texture(t,vUV).rgb; vec3 b=textureLod(t,vUV,3.).rgb*.30+textureLod(t,vUV,4.6).rgb*.32+textureLod(t,vUV,6.2).rgb*.38; c=mix(c,b,uBloom); vec2 q=(vUV-.5)*vec2(min(uRes.x/uRes.y,1.6)/1.6,1.); c*=mix(1.,smoothstep(1.05,.18,length(q)*1.25),uVig);
  float g=h(gl_FragCoord.xy+fract(uTime)*vec2(911.,617.))+h(gl_FragCoord.xy*.5+fract(uTime*1.3)*vec2(331.,877.))-1.;
  // Before the eye has settled it sees no colour, little detail and a lot of noise.
  float l=dot(c,vec3(.12,.50,.38)); vec3 night=vec3(.62,.80,1.10)*l; c=mix(c,night,uRod); c+=c*g*(.10+1.1*uRod)*uGrain+g*.012*uRod*uRod; c=c*uFade+uWhite;
  c=agx(c); c+=(h(gl_FragCoord.xy+7.)-.5)/255.+g*.010*uGrain; o=vec4(c,1); }`;

async function pic(url) { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); }
function upload(img, mips) {
  const t = G.texture(img.width, img.height, 'rgba8', { mips }); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, img.width, img.height, gl.RGBA, gl.UNSIGNED_BYTE, img); if (mips) G.mipmap(t); img.close(); return t;
}

export function createRoom() {
  const P = { coef: G.program(G.FULL, COEF), room: G.program(G.FULL, ROOM), dust: G.program(DUSTVS, DUSTFS), post: G.program(G.FULL, POST), petal: G.program(PETALVS, PETALFS) };
  const T = {}, coef = [0, 1].map(() => G.target(10, 1, 'sum', { filter: gl.NEAREST })); let ci = 0, frame = 0, W = null;
  const ev = gl.createVertexArray();
  const R = {
    P, holes: [[...HOLE, 1]], cards: [], view: [-.9, .9, -.6, .3], ready: false,
    async load(base = 'room/', onpart) {
      const names = ['alb', 'dir', 't1', 't2', 't3', 'i1', 'i2', 'i3']; let n = 0; const tick = x => { onpart?.(++n / (names.length + 2)); return x; };
      const [m, d, ...im] = await Promise.all([fetch(base + 'room.json').then(r => r.json()).then(tick), pic(base + 'dep.png').then(tick), ...names.map(k => pic(`${base}${k}.avif`).then(tick))]);
      names.forEach((k, i) => T[k] = upload(im[i], k === 'alb' || k === 'dir')); W = new Float32Array(m.w.flat());
      // depth travels as two bytes; put it back together on the CPU so that it can be filtered
      const c = Object.assign(document.createElement('canvas'), { width: d.width, height: d.height }), x = c.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' }); x.drawImage(d, 0, 0); const px = x.getImageData(0, 0, d.width, d.height).data, f = new Float32Array(d.width * d.height * 4); for (let i = 0; i < f.length; i += 4) f[i] = m.dep[0] + (px[i] * 256 + px[i + 1]) / 65535 * (m.dep[1] - m.dep[0]);
      const fl = !!gl.getExtension('OES_texture_float_linear'); T.dep = G.texture(d.width, d.height, 'rgba32f', { data: f, filter: fl ? gl.LINEAR : gl.NEAREST }); R.ready = true;
    },
    setCards(canvas) { if (!T.card) { T.card = G.texture(canvas.width, canvas.height, 'rgba8', { mips: true }); } gl.bindTexture(gl.TEXTURE_2D, T.card.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas); G.mipmap(T.card); },
    // The part of the baked picture that a window of this shape shows. px, py in -1..1 pan it slightly.
    frame(aspect, px = 0, py = 0, zoom = 1) {
      const p = clamp((1.15 - aspect) / .6); let hw = mix(.93, .40, p), hh = hw / aspect; if (hh > .93) { hh = .93; hw = hh * aspect; } hw /= zoom; hh /= zoom; const mx = 1 - hw, cx = clamp(mix(0, -.13, p) + px * Math.min(.045, mx), -mx, mx);
      const lo = BAKE[2] + hh, hi = BAKE[3] - hh, cy = clamp(mix(-.62, -1.04, p) + hh + py * .03, lo, hi); return R.view = [cx - hw, cx + hw, cy - hh, cy + hh];
    },
    // s: { open 0..1, area, blur [x, y], dt, time, snap, bias, level, haze, you }
    draw(target, main, wide, s) {
      frame++; const area = s.area * R.holes.reduce((a, h) => a + h[2], 0), prev = coef[ci], next = coef[ci ^= 1]; gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
      G.bind(next); G.use(P.coef, { tMain: main, tWide: wide, tPrev: prev.tex, uW: W, uArea: area, uDt: s.dt, uSnap: s.snap ? 1 : 0, uBias: s.bias }); G.fullscreen();
      const H = new Float32Array(MAXH * 3); R.holes.forEach((h, i) => H.set([h[0], h[1], h[2] * s.area], i * 3));
      const C = new Float32Array(CARDS * 4), CS = new Float32Array(CARDS * 3); [...R.cards].reverse().slice(0, CARDS).forEach((c, i) => { C.set([c.x, c.y, c.r, c.w], i * 4); CS.set(c.uv, i * 3); });
      G.bind(target); G.use(P.room, { tMain: main, tWide: wide, tAlb: T.alb, tDir: T.dir, tT1: T.t1, tT2: T.t2, tT3: T.t3, tI1: T.i1, tI2: T.i2, tI3: T.i3, tDep: T.dep, tCoef: next.tex, tCard: T.card, uView: R.view, uH: H, uN: R.holes.length, uBlur: s.blur, uDoor: s.door, uTime: s.time, uFrame: frame % 64, uLvl: s.level, uHaze: s.haze, uCard: C, uCardS: CS, uYou: s.you || [0, 1, .02, 0] }); G.fullscreen();
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); G.use(P.dust, { tMain: main, tWide: wide, tDep: T.dep, tCoef: next.tex, uView: R.view, uH: H, uTime: s.time, uPx: target.h / (R.view[3] - R.view[2]), uLvl: s.level * s.dust }); gl.bindVertexArray(ev); gl.drawArrays(gl.POINTS, 0, 420);
      if (s.petals > .01) { gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); G.use(P.petal, { tMain: main, tWide: wide, tDep: T.dep, tCoef: next.tex, uView: R.view, uH: H, uTime: s.time, uPx: target.h / (R.view[3] - R.view[2]), uLvl: s.level, uAmt: s.petals }); gl.drawArrays(gl.POINTS, 0, 150); }
      gl.disable(gl.BLEND);
    },
    post(target, s) { G.mipmap(target.tex); G.bind(null); G.use(P.post, { t: target.tex, uRes: [target.w, target.h], ...s }); G.fullscreen(); },
    // Where a point on the screen (0..1, y up) lands in the room.
    at(u, v) { const w = R.view, x = mix(w[0], w[1], u), y = mix(w[2], w[3], v), D = 5.2 - CAM[1]; const t = [D, x > 0 ? (2.4 - CAM[0]) / x : (-2.4 - CAM[0]) / x, y > 0 ? (2.75 - CAM[2]) / y : -CAM[2] / y].reduce((a, b) => b > 0 && b < a ? b : a, D); return [CAM[0] + x * t, CAM[1] + t, CAM[2] + y * t]; },
  };
  return R;
}
