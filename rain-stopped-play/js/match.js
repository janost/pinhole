// The match inside the drop. It is drawn straight into the shape a ball lens makes of it, so the drop only has to look it up.
import { gl, program, target, fullscreen, FULL_VS } from './gl.js';
import { COMMON, SUN_B, EYE_B, WICKET_Z, WICKET_FAR, CHURCH } from './world.js';

/** A ray that meets a drop at b (0 centre, 1 rim) leaves it bent by this much. */
export const dev = b => 2 * (Math.asin(b) - Math.asin(.75 * b));
const undevGL = `float undev(float t){ float x=t*t; return min(1.,t*(2.+x*(-2.790774+x*(3.838766+x*(-3.240754+x*(1.393742-x*.232021)))))); }`;
export const undev = t => { const x = t * t; return Math.min(1, t * (2 + x * (-2.790774 + x * (3.838766 + x * (-3.240754 + x * (1.393742 - x * .232021)))))); };
export const LENS_ZOOM = .56, LENS_PITCH = -.115, LENS_YAW = .035; // a real drop takes in the whole green; this one leans in a little

const cy = Math.cos(LENS_YAW), sy = Math.sin(LENS_YAW), cp = Math.cos(LENS_PITCH), sp = Math.sin(LENS_PITCH);
export const LENS_CAM = new Float32Array([cy, 0, -sy, sy * sp, cp, cy * sp, sy * cp, -sp, cy * cp]);
export const LENS_GLSL = `${undevGL}
vec3 lensDir(vec2 q){ float b=min(length(q),1.); float th=${LENS_ZOOM.toFixed(3)}*2.*(asin(b)-asin(.75*b)); vec2 u=q/max(length(q),1e-5); return vec3(sin(th)*u,-cos(th)); }`;

const FIG_VS = `uniform vec4 uRect; uniform float uSub; out vec2 q; void main(){ vec2 k=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.; q=uRect.xy+uRect.zw*k; gl_Position=vec4((q*.5+.5)*uSub*2.-1.,0.,1.); }`;

// Joints: 0 pelvis 1 chest 2 head 3,4 shoulders 5,6 elbows 7,8 hands 9,10 knees 11,12 ankles 13,14 toes 15,16 bat (tip, top)
const FIGURE = `
uniform vec4 uJ[17]; uniform vec4 uKind; uniform float uFat; uniform vec3 uFace, uBatN, uCap; // kind: x pads, y bat, z umpire, w skin
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float cone(vec3 p,vec3 a,vec3 b,float r,float s){ vec3 q=p-a, d=b-a; float h=clamp(dot(q,d)/dot(d,d),0.,1.); return length(q-d*h)-mix(r,s,h); }
float gMat;
float body(vec3 p,bool m){
  // far off, a person is a capsule and perhaps a bat
  float co=cone(p,(uJ[11].xyz+uJ[12].xyz)*.5,uJ[2].xyz,uFat,uFat); if(uKind.y>.5) co=min(co,cone(p,uJ[15].xyz,uJ[16].xyz,.10,.10)); if(co>.10){ gMat=0.; return co; }
  vec3 up=normalize(uJ[1].xyz-uJ[0].xyz), rt=normalize(uJ[4].xyz-uJ[3].xyz+1e-4);
  vec3 fw=normalize(cross(up,rt));
  // whites
  vec3 pl=uJ[0].xyz; float low=p.y-pl.y-.22, leg=low, fold=0.; if(low<.05){ float hipL=cone(p,pl-rt*.085,uJ[9].xyz,.105,.078), hipR=cone(p,pl+rt*.085,uJ[10].xyz,.105,.078);
  float shL=cone(p,uJ[9].xyz,uJ[11].xyz,.078,.070), shR=cone(p,uJ[10].xyz,uJ[12].xyz,.078,.070);
  shL-=.014*sat((uJ[9].y-p.y)*2.); shR-=.014*sat((uJ[10].y-p.y)*2.); leg=min(smin(hipL,shL,.05),smin(hipR,shR,.05)); float pel=cone(p,pl-rt*.05,pl+rt*.05,.135,.135); leg=smin(leg,pel,.08); }
  vec3 c=uJ[1].xyz; float tor=smin(cone(p,pl+up*.06-rt*.035,c-rt*.07-up*.05,.128,.120),cone(p,pl+up*.06+rt*.035,c+rt*.07-up*.05,.128,.120),.07);
  tor=smin(tor,cone(p,uJ[3].xyz,uJ[4].xyz,.070,.070),.09);
  float slv=min(cone(p,uJ[3].xyz,uJ[5].xyz,.070,.060),cone(p,uJ[4].xyz,uJ[6].xyz,.070,.060)); tor=smin(tor,slv,.04);
  if(min(tor,leg)<.035){vec3 fq=p-uJ[0].xyz+uCap*9.+4.; float fw1=vn(fq*vec3(9.,5.,9.)), fd=abs(sin((p.y*.9+p.x*.35-p.z*.3)*24.+fw1*9.)); fold=(.6-fd)*.0065*smoothstep(.25,.7,vn(fq*4.+7.))+(.5-vn(fq*vec3(27.,15.,27.)))*.007; leg+=fold; tor+=fold*1.3; }
  float wy=dot(p-pl,up); float d=min(tor,leg); float mat=tor<leg?(wy<.135?12.:1.):2.; if(mat<1.5){ vec3 v=p-c-up*.10; float fr=dot(v,fw), sd=abs(dot(v,rt)); float vee=-dot(v,up)-sd*1.9; if(fr>0.&&vee<.0) mat=1.; if(fr>.02&&abs(vee-.03)<.026&&sd<.12) mat=12.; }
  if(uKind.z>.5){ float ct=cone(p,c-up*.1,pl-vec3(0,.42,0),.165,.285); ct=max(ct,-(p.y-(pl.y-.44)))+fold; d=min(d,ct); if(tor<ct&&tor<leg) mat=9.; else if(ct<leg) mat=9.; else mat=8.; }
  // skin
  float arm=min(cone(p,uJ[5].xyz,uJ[7].xyz,.050,.034),cone(p,uJ[6].xyz,uJ[8].xyz,.050,.034)); if(uKind.z>.5) arm+=-.016;
  if(arm<d){ d=arm; mat=uKind.z>.5?9.:3.; }
  float gl=uKind.x>.5?.058:.044; float hd=min(length(p-uJ[7].xyz)-gl,length(p-uJ[8].xyz)-gl); if(hd<d){ d=hd; mat=uKind.x>.5?6.:3.; }
  vec3 h=uJ[2].xyz, f=normalize(uFace), hr=normalize(cross(f,vec3(0,1,0))), hu=cross(hr,f);
  float nk=cone(p,c+up*.08,h-hu*.07,.066,.055); if(nk<d){ d=nk; mat=3.; }
  vec3 l=p-h; float hb=length(l)-.27; if(hb>.05) d=min(d,hb); else {
  vec3 e=vec3(dot(l,hr),dot(l,hu),dot(l,f));
  float sk=length(e*vec3(1.12,.92,1.))-.108; sk=smin(sk,length((e-vec3(0,-.072,.035))*vec3(1.,1.,.95))-.062,.05); sk=smin(sk,length(e-vec3(0,-.018,.108))-.016,.02); sk=min(sk,length(vec3(abs(e.x)-.100,e.y+.012,e.z+.008)*vec3(1.6,1.,1.))-.028);
  if(sk<d){ d=sk; mat=e.z<.035-.5*e.y&&e.y>-.075-.35*e.z&&abs(e.x)<.0985?4.:3.; if(e.z<-.03&&e.y>-.07) mat=4.; }
  if(uKind.z>.5){ float br=max(length(e.xz)-.195,abs(e.y-.052-.25*e.x*e.x)-.009); float cr=max(length(e*vec3(1.,.8,.95)-vec3(0,.02,0))-.118,.05-e.y); cr=min(br,cr); if(cr<d){ d=cr; mat=9.; } }
  else { float cp=max(length((e-vec3(0,.022,-.004))*vec3(1.02,1.,1.))-.122,.030-.10*e.z-e.y); float pk=max(length((e-vec3(0,.045,.085))*vec3(1.,1.,.85))-.085,abs(e.y-.052+.35*(e.z-.09))-.007); pk=max(pk,.05-e.z); cp=min(cp,pk); if(cp<d){ d=cp; mat=5.; } }
  }
  if(low<.05){
  float sh=min(cone(p,uJ[11].xyz-vec3(0,.035,0),uJ[13].xyz,.052,.042),cone(p,uJ[12].xyz-vec3(0,.035,0),uJ[14].xyz,.052,.042)); if(sh<d){ d=sh; mat=7.; }
  if(uKind.x>.5){ vec3 kf=normalize(vec3(uJ[13].x-uJ[11].x,0.,uJ[13].z-uJ[11].z)+1e-4), kg=normalize(vec3(uJ[14].x-uJ[12].x,0.,uJ[14].z-uJ[12].z)+1e-4);
    float a=cone(p,uJ[9].xyz+vec3(0,.11,0)+kf*.035,uJ[11].xyz+kf*.035+vec3(0,-.02,0),.098,.082), b=cone(p,uJ[10].xyz+vec3(0,.11,0)+kg*.035,uJ[12].xyz+kg*.035+vec3(0,-.02,0),.098,.082);
    vec3 ka=normalize(cross(kf,vec3(0,1,0))), kb=normalize(cross(kg,vec3(0,1,0))); float ra=dot(p-uJ[11].xyz,ka), rb=dot(p-uJ[12].xyz,kb); a+=.006*cos(ra*110.); b+=.006*cos(rb*110.); float pd=min(a,b); if(pd<d){ d=pd; mat=6.; } }
  }
  if(uKind.y>.5){ vec3 t=uJ[15].xyz, o=uJ[16].xyz, ax=normalize(t-o), bn=normalize(uBatN-ax*dot(uBatN,ax)), bw=cross(ax,bn); vec3 b=p-o; float y=dot(b,ax), x=dot(b,bw), z=dot(b,bn); float L=length(t-o);
    float hnd=max(length(vec2(x,z))-.017,max(-y,y-.34)); vec3 k=abs(vec3(x,y-mix(.31,L,.5),z))-vec3(.048,(L-.31)*.5,.012+.014*sat(1.-abs(x)/.05)); float bl=length(max(k,0.))+min(max(k.x,max(k.y,k.z)),0.)-.008; float bt=min(hnd,bl); if(bt<d){ d=bt; mat=hnd<bl?11.:10.; } }
  gMat=mat; return d;
}`;

const FIG_FS = `
in vec2 q; out vec4 o; uniform vec3 uEye; uniform mat3 uCamM; uniform vec4 uBall; uniform float uPix;
${COMMON}${LENS_GLSL}${FIGURE}
vec3 look(float m,vec3 p,vec3 n){
  if(m<1.5) return vec3(.80,.78,.72); if(m<2.5) return vec3(.76,.735,.665)*mix(.9,1.,smoothstep(.0,.35,p.y)); if(m<3.5) return uKind.w>.5?vec3(.30,.16,.09):vec3(.62,.36,.245);
  if(m>11.5) return uCap*.9+.02; if(m<4.5) return vec3(.10,.055,.03); if(m<5.5) return uCap; if(m<6.5) return vec3(.80,.79,.75); if(m<7.5) return vec3(.72,.70,.65); if(m<8.5) return vec3(.03,.03,.035); if(m<9.5) return vec3(.86,.85,.80); if(m<10.5) return mix(vec3(.66,.47,.25),vec3(.76,.60,.36),vn(p*40.)); return vec3(.07,.03,.03); }
void main(){
  if(dot(q,q)>1.) discard; vec3 rd=uCamM*lensDir(q), ro=uEye; vec3 c=uBall.xyz-ro; float tc=dot(c,rd), h2=dot(c,c)-tc*tc, R=uBall.w; if(h2>R*R) discard; float hw=sqrt(R*R-h2), t=max(tc-hw,.05), te=tc+hw;
  float best=1e9, tb=t; bool hit=false; for(int i=0;i<44;i++){ float d=body(ro+rd*t,false); float k=d/t; if(k<best){ best=k; tb=t; } if(d<.0012){ hit=true; break; } t+=d*.93; if(t>te) break; }
  float pix=uPix; float cov=hit?1.:sat(1.-best/pix); if(cov<=.01) discard; if(!hit) t=tb;
  vec3 p=ro+rd*t; body(p,true); float m=gMat; vec2 k=vec2(1,-1); float e=max(.0012,t*pix*.45); vec3 n=normalize(k.xyy*body(p+k.xyy*e,false)+k.yyx*body(p+k.yyx*e,false)+k.yxy*body(p+k.yxy*e,false)+k.xxx*body(p+k.xxx*e,false));
  float s=1., u=.03; for(int i=0;i<11;i++){ float d=body(p+n*.012+SUN_B*u,false); s=min(s,.5+9.*d/u); if(s<=0.) break; u+=clamp(d*1.1,.03,.3); if(u>1.2) break; } s=sat(s); s=s*s*(3.-2.*s);
  float ao=sat(.35+body(p+n*.10,false)*6.5);
  vec3 a=look(m,p,n); vec3 sun=vec3(3.1,2.85,2.3); vec3 amb=mix(vec3(.13,.20,.055),vec3(.30,.42,.66)*1.15,n.y*.5+.5);
  vec3 L=a*(sun*sat(dot(n,SUN_B))*s+amb*ao); if(m>2.5&&m<3.5) L+=a*vec3(.5,.13,.06)*sun*.18*sat(dot(n,SUN_B)*.5+.5)*(1.-s*.5); float fr=pow(1.-sat(-dot(n,rd)),4.); L+=vec3(.30,.42,.66)*fr*.16*ao;
  if(m>9.5&&m<10.5) L+=sun*.06*pow(sat(dot(reflect(rd,n),SUN_B)),24.)*s;
  L=mix(vec3(.50,.64,.80),L,exp(-t/1400.)); o=vec4(L*cov,cov);
}`;

const SHADE_FS = `
in vec2 q; out vec4 o; uniform vec3 uEye; uniform mat3 uCamM; uniform vec4 uBall;
${COMMON}${LENS_GLSL}${FIGURE}
void main(){ if(dot(q,q)>1.) discard; vec3 rd=uCamM*lensDir(q); if(rd.y>-.001) discard; vec3 p=uEye-rd*uEye.y/rd.y; p.y=.01; vec3 c=uBall.xyz-p; float tc=dot(c,SUN_B), h2=dot(c,c)-tc*tc; float ct=exp(-dot(p.xz-uJ[0].xz,p.xz-uJ[0].xz)*5.)*.35; float s=1.;
  if(h2<uBall.w*uBall.w){ float t=.02; for(int i=0;i<20;i++){ float d=body(p+SUN_B*t,false); s=min(s,.5+14.*d/(t+.15)); if(s<=0.) break; t+=clamp(d,.02,.35); if(t>3.6) break; } s=sat(s); s=s*s*(3.-2.*s); }
  o=vec4(mix(vec3(.27,.33,.47),vec3(1.),s)*(1.-ct),1.); }`;

// The scoreboard is hung on afterwards, because the score changes.
const PLATE_FS = `in vec2 uv; out vec4 o; uniform sampler2D tIn, tBoard; uniform vec3 uEye; uniform mat3 uCamM; ${LENS_GLSL}
void main(){ vec3 c=textureLod(tIn,uv,0.).rgb; vec2 q=uv*2.-1.; if(dot(q,q)<1.){ vec3 rd=uCamM*lensDir(q); float t=(-62.18-uEye.z)/rd.z; vec2 b=((uEye+rd*t).xy-vec2(8.5,2.6))/vec2(2.86,1.61); if(t>0.&&max(abs(b.x),abs(b.y))<1.) c=mix(c,textureLod(tBoard,b*.5+.5,1.).rgb*vec3(1.5,1.45,1.35)+.01,.95); } o=vec4(c,1.); }`;

// Stumps at both ends and the ball. uOut runs from 0, when the wicket is broken.
const BITS_FS = `
in vec2 q; out vec4 o; uniform vec3 uEye; uniform mat3 uCamM; uniform vec3 uAt; uniform float uOut, uPix;
${COMMON}${LENS_GLSL}
float cyl(vec3 p,vec3 a,vec3 b,float r){ vec3 d=b-a; float h=clamp(dot(p-a,d)/dot(d,d),0.,1.); return length(p-a-d*h)-r; }
float sd(vec3 p){ p-=uAt; float d=1e9; for(int i=0;i<3;i++){ float f=float(i)-1.; float k=sat(uOut*3.)*(i==1?1.:.45); vec3 b=vec3(f*.10+k*.10*f,.71*cos(k*.75),.71*sin(k*.75)); d=min(d,cyl(p,vec3(f*.10,0,0),b,.019)); }
  for(int i=0;i<2;i++){ float f=float(i)*2.-1.; vec3 c=vec3(f*.052,.728,0); vec3 a=vec3(.048,0,0); if(uOut>0.){ float t=uOut; c+=vec3(f*.5,2.6,1.9+f*.4)*t-vec3(0,4.9*t*t,0); c.y=max(c.y,.02); float s=t*13.; a=vec3(cos(s),sin(s)*.8,sin(s*.7))*.05; } d=min(d,cyl(p,c-a,c+a,.011)); } return d; }
void main(){ if(dot(q,q)>1.) discard; vec3 rd=uCamM*lensDir(q), ro=uEye; float t=length(uAt-ro)-1.4, best=1e9, tb=t; bool hit=false; float T0=t; for(int i=0;i<40;i++){ float d=sd(ro+rd*t); if(d/t<best){ best=d/t; tb=t; } if(d<.001){ hit=true; break; } t+=d; if(t>T0+3.4) break; }
  float cov=hit?1.:sat(1.-best/uPix); if(cov<.01) discard; if(!hit) t=tb; vec3 p=ro+rd*t; vec2 k=vec2(1,-1); float e=.002; vec3 n=normalize(k.xyy*sd(p+k.xyy*e)+k.yyx*sd(p+k.yyx*e)+k.yxy*sd(p+k.yxy*e)+k.xxx*sd(p+k.xxx*e)); vec3 a=vec3(.70,.52,.29);
  o=vec4(a*(vec3(3.1,2.85,2.3)*sat(dot(n,SUN_B))+mix(vec3(.13,.2,.055),vec3(.3,.42,.66),n.y*.5+.5))*cov,cov); }`;
const BALL_FS = `
in vec2 q; out vec4 o; uniform vec4 uRect; uniform float uSpin, uFlat; const vec3 L=vec3(.543,.754,.368);
void main(){ if(dot(q,q)>1.) discard; vec2 p=(q-uRect.xy)/uRect.zw; float r=length(p); if(uFlat>.5){ float a=.6*smoothstep(1.,.2,r); o=vec4(0.,0.,0.,a); return; } if(r>1.) discard; vec3 n=vec3(p,sqrt(1.-r*r)); vec3 a=vec3(.52,.030,.022); float s=n.x*cos(uSpin)+n.y*sin(uSpin); a=mix(a,vec3(.8,.72,.6),smoothstep(.14,.06,abs(s))*.7); vec3 c=a*(vec3(3.1,2.85,2.3)*max(dot(n,L),0.)+vec3(.2,.27,.36))+pow(max(dot(reflect(vec3(0,0,-1),n),L),0.),20.)*.5; float al=smoothstep(1.,.86,r); o=vec4(c*al,al); }`;

/* ---------- people ---------- */
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = v => Math.hypot(v[0], v[1], v[2]), unit = v => { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = t => (t = clamp(t), t * t * (3 - 2 * t));
/** Two bones from a to c, bending towards the pole. */
function bend(a, c, l1, l2, pole) {
  let d = sub(c, a), L = len(d); const M = (l1 + l2) * .995; if (L > M) { c = add(a, unit(d), M); d = sub(c, a); L = M; }
  const u = unit(d), x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(l1 * l1 - x * x, 0)), k = u[0] * pole[0] + u[1] * pole[1] + u[2] * pole[2], n = unit(add(pole, u, -k));
  return [add(add(a, u, x), n, h), c];
}

/** Fills in shoulders, elbows and knees round the few joints a pose names. */
function person({ pelvis, chest, head, side, handL, handR, footL, footR, toeL, toeR, elbowPole = [0, -1, 0], elbowPoleR, kneePole, face, bat = null, batN = [0, 0, -1] }) {
  const s = unit(side), shL = add(add(chest, s, -.18), [0, .035, 0]), shR = add(add(chest, s, .18), [0, .035, 0]);
  const [elL, hL] = bend(shL, handL, .29, .27, elbowPole), [elR, hR] = bend(shR, handR, .29, .27, elbowPoleR || elbowPole);
  const [knL] = bend(add(pelvis, s, -.09), footL, .44, .44, kneePole), [knR] = bend(add(pelvis, s, .09), footR, .44, .44, kneePole);
  return { j: [pelvis, chest, head, shL, shR, elL, elR, hL, hR, knL, knR, footL, footR, toeL, toeR, ...(bat || [[0, -9, 0], [0, -8, 0]])], face, batN, bat: !!bat };
}
/** How far anything but the bat gets from the line between the feet and the head. */
function fat(j) { const a = lerp(j[11], j[12], .5), d = sub(j[2], a), l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2; let m = 0; for (let i = 0; i < 15; i++) { const q = sub(j[i], a), h = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / l2); m = Math.max(m, len(add(q, d, -h))); } return m + .15; }
const ANK = .085;
/** Somebody standing at x, z and facing f, crouched by k. */
function fielder(x, z, f, k, t, lookAt, arms = 0) {
  const F = [Math.sin(f), 0, -Math.cos(f)], S = [Math.cos(f), 0, Math.sin(f)], sway = Math.sin(t * 1.3 + x) * .012, at = (r, u, fw) => [x + S[0] * r + F[0] * fw, u, z + S[2] * r + F[2] * fw];
  const pel = at(sway, .90 - .20 * k, -.12 * k), ch = at(sway * 1.6, 1.33 - .32 * k, .02 + .22 * k), hd = at(sway * 2, 1.62 - .38 * k, .05 + .36 * k), w = .13 + .13 * k;
  const up = arms, h = r => { const down = k > .4 ? at(r * .15, .62, .40) : at(r * .26, .86, .06), high = at(r * .33, 2.12, .03); return lerp(down, high, up); };
  return person({ pelvis: pel, chest: ch, head: hd, side: S, handL: h(-1), handR: h(1), footL: at(-w, ANK, 0), footR: at(w, ANK, 0), toeL: at(-w - .03, .05, .15), toeR: at(w + .03, .05, .15), elbowPole: up > .5 ? add([0, 0, 0], F, -.3) : unit(add([0, -.3, 0], F, -1)), kneePole: F, face: unit(sub(lookAt, hd)) });
}
/** Somebody running; ph is in strides. */
function runner(x, z, f, ph, amp, lookAt, arm = null, hop = 0) {
  const F = [Math.sin(f), 0, -Math.cos(f)], S = [Math.cos(f), 0, Math.sin(f)], a = ph * Math.PI * 2, b = Math.abs(Math.sin(a)) * .05 * amp + hop, at = (r, u, fw) => [x + S[0] * r + F[0] * fw, u + b, z + S[2] * r + F[2] * fw];
  const leg = (o, r) => { const s = Math.sin(a + o), c = Math.cos(a + o); return [at(r, ANK + Math.max(0, c) * .34 * amp - b * (c > 0 ? 0 : 1), s * .44 * amp - (c > 0 ? .10 * amp : 0)), Math.max(0, c)]; };
  const [fl, u1] = leg(0, -.09), [fr, u2] = leg(Math.PI, .09), sw = Math.sin(a) * amp, pel = at(0, .90, 0), ch = at(0, 1.33, .10 * amp), hd = at(0, 1.62, .15 * amp);
  return person({ pelvis: pel, chest: ch, head: hd, side: unit(add(S, F, -.35 * sw)), handL: arm?.l || at(-.24, 1.08 - .08 * sw, .16 - .32 * sw), handR: arm?.r || at(.24, 1.08 + .08 * sw, .16 + .32 * sw), footL: fl, footR: fr, toeL: add(add(fl, F, .15), [0, u1 > .2 ? -.10 : -.035, 0]), toeR: add(add(fr, F, .15), [0, u2 > .2 ? -.10 : -.035, 0]), elbowPole: unit(add([0, -.4, 0], F, -1)), kneePole: F, face: unit(sub(lookAt, hd)), });
}

// The stroke, as keys: hands, which way the bat points, body, front foot. Offsets from where the batsman stands.
const KEYS = [
  { t: 0, h: [.24, .80, -.02], b: [.12, -.93, .34], p: [-.04, .84, .02], c: [.10, 1.24, -.03], d: [.21, 1.49, -.10], f: [0, ANK, -.20] },
  { t: 1, h: [.15, 1.07, .30], b: [-.10, .72, .62], p: [-.05, .85, .06], c: [.08, 1.27, .01], d: [.19, 1.52, -.09], f: [.01, ANK + .05, -.34] },
  { t: 1.55, h: [.23, .88, -.05], b: [.16, -.35, .92], p: [-.03, .82, -.14], c: [.10, 1.22, -.20], d: [.19, 1.46, -.32], f: [.05, ANK, -.66] },
  { t: 2, h: [.28, .86, -.52], b: [.16, -.97, .16], p: [-.02, .80, -.25], c: [.11, 1.20, -.37], d: [.20, 1.43, -.50], f: [.06, ANK, -.72] },
  { t: 2.45, h: [.18, 1.16, -.93], b: [-.02, -.12, -.99], p: [-.01, .84, -.29], c: [.06, 1.27, -.41], d: [.13, 1.52, -.52], f: [.06, ANK, -.72] },
  { t: 3, h: [-.02, 1.52, -.84], b: [-.42, .80, .10], p: [-.01, .87, -.30], c: [.02, 1.32, -.40], d: [.07, 1.59, -.47], f: [.06, ANK, -.72] },
  { t: 3.6, h: [-.10, 1.55, -.72], b: [-.55, .25, .80], p: [-.01, .88, -.30], c: [.01, 1.33, -.39], d: [.05, 1.61, -.45], f: [.06, ANK, -.72] },
];
const STANCE = [-.40, 0, WICKET_Z - 1.12];
function batsman(w, lookAt, t) {
  let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1].t < w) i++;
  const a = KEYS[i], b = KEYS[i + 1], k = smooth((w - a.t) / (b.t - a.t)), g = n => add(STANCE, lerp(a[n], b[n], k)), dir = unit(lerp(a.b, b.b, k)), tap = w < .2 ? Math.max(0, Math.sin(t * 5.5)) ** 6 * .05 : 0;
  const h = g('h'); dir[1] += tap; const top = add(h, dir, -.13), tip = add(h, dir, .73), turn = clamp((w - 2) / 1), side = unit([-.25 + .95 * turn, 0, 1 - .45 * turn]);
  const back = add(STANCE, [w > 2.2 ? .04 : 0, ANK + (w > 2.2 ? .05 * turn : 0), .20]), front = g('f');
  // left hand on top, and he faces point until he has hit it
  return person({ pelvis: g('p'), chest: g('c'), head: g('d'), side, handL: add(h, dir, -.055), handR: add(h, dir, .055), footL: front, footR: back, toeL: add(front, [.10, -.035, -.10]), toeR: add(back, [.145, -.035, -.02]), elbowPole: [.55, -.15, -.75], elbowPoleR: [.4, -.8, .35], kneePole: [.85, 0, -.5], face: unit(sub(lookAt, g('d'))), bat: [tip, top], batN: unit([.25 * turn, dir[1] < 0 ? .1 : -.4, -1]) });
}

const RELEASE = [.42, 2.13, WICKET_FAR + 1.15], PITCHES = [.12, .035, -10.4], CONTACT = [.03, .52, STANCE[2] - .62], FLIGHT = .98;
const HOME = [.13, .015, .03], AWAY = [.03, .05, .16];

export class Match {
  constructor() {
    this.fig = program('figure', FIG_VS, FIG_FS); this.shade = program('shade', FIG_VS, SHADE_FS); this.plate = program('plate', FULL_VS, PLATE_FS); this.bits = program('bits', FIG_VS, BITS_FS); this.ballP = program('ball', FIG_VS, BALL_FS);
    this.t = 0; this.clock = -3.4; this.w = 0; this.balls = 0; this.misses = 0; this.outAt = -1; this.hit = null; this.swing = -1; this.speed = 1; this.ball = null; this.on = () => {}; this.live = false; this.auto = false;
    this.lens = null; this.sub = 1; this.umpire = 0;
  }
  next() { this.clock = -3.0; this.w = 0; this.hit = null; this.swing = -1; this.outAt = -1; this.ball = null; this.umpire = 0; this.balls++; this.done = false; }
  /** Bat now. */
  tap() { if (this.live && this.swing < 0 && this.clock > FLIGHT * .35 && this.clock < FLIGHT + .3) this.swing = this.clock; }

  step(dt) {
    this.t += dt; const c = this.clock; let k = 1;
    // time thickens as the ball gets to him
    if (this.live && !this.done) k = c > .45 && c < FLIGHT + .12 ? .42 : c > .1 && c < .5 ? .7 : 1;
    if (this.hit?.six) k = .55;
    this.speed += (k - this.speed) * Math.min(1, dt * 9); const d = dt * this.speed; this.clock += d;
    if (this.auto && this.swing < 0 && this.clock > FLIGHT - .12) this.swing = this.clock;
    if (this.clock > 0 && !this.ball) this.ball = { p: [...RELEASE], v: [0, 0, 0] };
    if (this.ball && !this.hit && this.outAt < 0) {
      const t = this.clock, was = this.ball.p;
      if (t < FLIGHT * .66) { const u = t / (FLIGHT * .66); this.ball.p = lerp(RELEASE, PITCHES, u); this.ball.p[1] += 1.05 * u * (1 - u); }
      else { const u = (t - FLIGHT * .66) / (FLIGHT * .34); if (!this.bounced) { this.bounced = true; this.on('bounce'); } this.ball.p = lerp(PITCHES, CONTACT, u); this.ball.p[1] += .16 * u * (1 - Math.min(u, 1)); }
      if (t >= FLIGHT && this.swing >= 0) {
        const err = Math.abs(this.swing + .115 - FLIGHT), wide = this.auto ? 9 : this.misses * .07;
        if (err < .15 + wide) this.strike(true); else if (err < .27 + wide) this.strike(false);
      }
      if (!this.hit && this.ball.p[2] > WICKET_Z - .02) { this.outAt = 0; this.misses++; this.on('bowled'); this.ball.v = [.4, 1.2, 3]; }
    } else if (this.ball) { const b = this.ball; b.v[1] -= 9.8 * d; b.p = add(b.p, b.v, d); if (b.p[1] < .036) { b.p[1] = .036; b.v[1] *= -.42; b.v[0] *= .985; b.v[2] *= .985; } }
    if (this.outAt >= 0) this.outAt += d;
    // hands
    if (this.swing >= 0) { const s = this.clock - this.swing; this.w = s < .115 ? 1 + s / .115 : 2 + Math.min(1.6, (s - .115) * 4.6); }
    else this.w += ((this.clock > -.25 && this.clock < FLIGHT + .25 ? 1 : 0) - this.w) * Math.min(1, d * 9);
    if (this.hit) this.hit.t += d;
    if (this.hit?.six) this.umpire = smooth((this.hit.t - .7) / .5);
    const over = this.hit ? (this.hit.six ? 99 : 2.6) : this.outAt >= 0 ? 1.7 : 99; if ((this.hit?.t ?? this.outAt) > over) this.next();
    if (this.clock < 0) this.bounced = false;
  }
  strike(six) {
    const to = unit([CHURCH[0] + 4 - CONTACT[0], 0, CHURCH[2] - CONTACT[2]]);
    this.hit = { six, t: 0 }; this.done = true; this.ball.v = six ? [to[0] * 27, 14.5, to[2] * 27] : [9, 2.2, -21]; this.misses = 0; this.on(six ? 'six' : 'four');
  }

  /** Everyone, far to near. */
  people() {
    const t = this.t, c = this.clock, ball = this.ball ? this.ball.p : null, look = ball || [0, 1.5, WICKET_FAR], bat = [0, 1, STANCE[2]], out = [], ready = smooth((c + 1.2) / .8) * (this.hit || this.outAt >= 0 ? 0 : 1);
    const put = (p, o) => out.push({ ...p, ...o });
    const field = [[5.5, -29, 0], [-7.5, -28, 0], [15, -17, 1], [-15.5, -17, 0], [12.5, -7.2, 0], [-18, -45, 0], [17, -44, 0], [2.0, -39, 1]];
    for (const [x, z, skin] of field) put(fielder(x, z, Math.atan2(bat[0] - x, z - bat[2]), ready * .9, t, ball || bat), { cap: HOME, skin });
    put(fielder(-1.05, WICKET_FAR - 1.7, Math.PI, 0, t, look, this.umpire), { umpire: 1, cap: AWAY, skin: 0 });
    put(fielder(-13.5, -5.8, Math.PI / 2, 0, t, look, 0), { umpire: 1, cap: AWAY, skin: 0 });
    { const p = fielder(-1.55, WICKET_FAR + .9, Math.PI * .86, .12, t, look); p.j[15] = [-1.22, .06, WICKET_FAR + 1.25]; p.j[16] = [-1.36, .86, WICKET_FAR + 1.10]; p.bat = true; p.j[7] = [-1.37, .86, WICKET_FAR + 1.09]; put(p, { cap: AWAY, pads: 1, skin: 1 }); }
    // the bowler
    { const v = 5.6, z0 = WICKET_FAR + 1.0; let z, amp = 1, arm = null, hop = 0, ph; const x = .62;
      if (c < 0) { const s = Math.max(0, c + 2.55); z = z0 - .15 - v * Math.min(2.55, 2.55 - s); amp = clamp((c + 2.7) * 3); ph = s * 1.45; hop = c > -.36 ? Math.sin(clamp((c + .36) / .3) * Math.PI) * .20 : 0; }
      else { const s = Math.min(c, 1.1); z = z0 + s * 2.6 * (1 - s * .42); amp = clamp(1 - c * 1.1); ph = 2.55 * 1.45 + s * .9; }
      if (c > -.42 && c < .5) { const a = c < 0 ? mixN(-2.7, .12, smooth((c + .42) / .42)) : mixN(.12, 2.5, smooth(c / .34)); const s = [x - .19, 1.38 + hop, z + .10]; arm = { r: [s[0] + .05, s[1] + Math.cos(a) * .55, s[2] + Math.sin(a) * .55], l: c < 0 ? [x + .30, 1.95 - 1.0 * smooth((c + .25) / .25), z + .42] : [x + .28, 1.05, z - .1] }; }
      put(runner(x, z, Math.PI, ph, amp, c < .1 ? bat : look, arm, hop), { cap: HOME, skin: 0, bare: 1 }); }
    put(batsman(this.w, this.hit || c > 0 ? look : [.3, 1.6, WICKET_FAR], t), { cap: AWAY, pads: 1, skin: 0 });
    return out.sort((a, b) => a.j[0][2] - b.j[0][2]);
  }

  rect(c, r) {
    const d = sub(c, EYE_B), x = d[0] * LENS_CAM[0] + d[1] * LENS_CAM[1] + d[2] * LENS_CAM[2], y = d[0] * LENS_CAM[3] + d[1] * LENS_CAM[4] + d[2] * LENS_CAM[5], z = -(d[0] * LENS_CAM[6] + d[1] * LENS_CAM[7] + d[2] * LENS_CAM[8]), D = len(d); if (z < .05) return null;
    const th = Math.atan2(Math.hypot(x, y), z), b = undev(th / LENS_ZOOM), l = Math.hypot(x, y) || 1, a = Math.asin(Math.min(.95, r / D));
    return { rect: [x / l * b, y / l * b, 0, 0], ang: a, pad: Math.min(1.2, 2 * a / LENS_ZOOM * 1.04), th };
  }

  /** The box on the lens that holds these joints, with m metres to spare. */
  around(j, bat, m) {
    let x0 = 9, y0 = 9, x1 = -9, y1 = -9; for (let i = 0; i < (bat ? 17 : 15); i++) { const r = this.rect(j[i], m); if (!r) continue; const [x, y] = r.rect; x0 = Math.min(x0, x - r.pad); x1 = Math.max(x1, x + r.pad); y0 = Math.min(y0, y - r.pad); y1 = Math.max(y1, y + r.pad); }
    return [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
  }

  /** Paints the lens picture, px across. */
  draw(px, bake, noise, board) {
    this.lens ||= target(1280, 1280);
    const n = Math.min(1024, Math.max(64, Math.round(px * .92))), L = this.lens, sub1 = this.sub = n / 1280; L.bind();
    gl.viewport(0, 0, n, n); gl.disable(gl.BLEND); this.plate.use({ tIn: bake.plate, tBoard: board, uEye: EYE_B, uCamM: LENS_CAM }); fullscreen(); gl.viewport(0, 0, 1280, 1280);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, n, n); gl.enable(gl.BLEND);
    const base = { tNoise: noise, uEye: EYE_B, uCamM: LENS_CAM, uSub: sub1, uPix: LENS_ZOOM * 1.1 / n };
    const quad = (prog, u, rect) => { prog.use(base, u, { uRect: rect }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    const people = this.people().map(p => {
      const J = new Float32Array(68); p.j.forEach((v, i) => J.set(v, i * 4)); const c = add(p.j[0], [p.pads ? .05 : 0, .10, p.pads ? -.2 : 0]), R = p.pads ? 1.28 : 1.22;
      return { u: { uJ: J, uKind: [p.pads ? 1 : 0, p.bat ? 1 : 0, p.umpire ? 1 : 0, p.skin || 0], uFace: p.face, uBatN: p.batN, uCap: p.cap, uBall: [...c, R], uFat: fat(p.j) }, c, R, rect: this.around(p.j, p.bat, .19), shade: this.around(p.j.map(v => [v[0] - v[1] * SUN_B[0] / SUN_B[1], .01, v[2] - v[1] * SUN_B[2] / SUN_B[1]]), p.bat, .24) };
    });
    gl.blendFunc(gl.ZERO, gl.SRC_COLOR);
    for (const p of people) quad(this.shade, p.u, p.shade);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const ballAt = () => { if (!this.ball) return; const b = this.ball.p, g = this.rect([b[0] - b[1] * .72, .01, b[2] - b[1] * .49], .07), r = this.rect(b, .036); if (g && b[1] < 6) quad(this.ballP, { uSpin: 0, uFlat: 1 }, [g.rect[0], g.rect[1], Math.max(g.pad, .006), Math.max(g.pad * .4, .003)]); if (r) quad(this.ballP, { uSpin: this.t * 21, uFlat: 0 }, [r.rect[0], r.rect[1], Math.max(r.pad * 1.25, .0085), Math.max(r.pad * 1.25, .0085)]); };
    const st = (z, out) => { const r = this.rect([0, .5, z], .75); quad(this.bits, { uAt: [0, 0, z], uOut: out }, [r.rect[0], r.rect[1], r.pad, r.pad]); };
    let ballDone = false; st(WICKET_FAR, 0); const bz = this.ball ? this.ball.p[2] : 1e9;
    for (const p of people) { if (!ballDone && p.c[2] > bz) { ballAt(); ballDone = true; } quad(this.fig, p.u, p.rect); }
    if (!ballDone && bz < WICKET_Z) { ballAt(); ballDone = true; } st(WICKET_Z, Math.max(0, this.outAt)); if (!ballDone) ballAt();
    gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
  }
  /** Where the ball is in the lens, or null. */
  ballInLens() { if (!this.ball) return null; const r = this.rect(this.ball.p, .036); return r && [r.rect[0], r.rect[1]]; }
}
const mixN = (a, b, t) => a + (b - a) * t;
