// The train. Every barb is real geometry: about two thousand vertices a feather, a few draw calls for the lot.
// Feathers sit on a logarithmic lattice, so the pattern looks the same at every distance from the bird.
// That is roughly how it works on a peacock. It is also why, later, it never has to stop.
import { program, mesh, rng, clamp, mix, smooth, norm, cross, TAU } from './gl.js';

export const RING = 36;                                      // feathers in a full turn
export const STEP = Math.exp(TAU / RING * Math.sqrt(3) / 2); // each row is this much longer than the last
const LO = -7, LAST = 7, HI = 20;                            // scales start, last row of eyes on a sensible peacock, last row of eyes on this one

const VS = `
layout(location=0) in vec4 iP;   // root, length
layout(location=1) in vec4 iD;   // direction, eye radius
layout(location=2) in vec4 iX;   // across, kind
layout(location=3) in vec4 iB;   // sideways bend, forward bend, lid, seed
layout(location=4) in vec4 iC;   // glow, hue shift, opacity, portal
layout(location=5) in vec4 iG;   // gaze, blink, scale of the bird it belongs to
uniform mat4 uVP;
uniform vec3 uCam, uLight;
uniform vec2 uRes;
uniform float uFocal, uT, uFlutter, uSeg, uStem, uVane;
out vec2 vE; out vec4 vL; out vec4 vD; flat out vec4 fC; flat out vec4 fB; flat out vec4 fG;
float h1(float n){ return fract(sin(n*91.3458)*47453.5453); }
void main(){
  int per=int(uSeg+1.)*2, id=gl_VertexID, b=id/per, r=id%per;
  float u=float(r>>1)/uSeg, e=float(r&1)*2.-1., S=iG.w;
  float L=iP.w/S, R=iD.w/S, kind=iX.w, seed=iB.w;
  int ns=int(uStem)*2;
  float side=(b&1)==1?1.:-1., rnd=h1(float(b)*1.37+seed*17.), rn2=h1(float(b)*2.11+seed*7.);
  float yc=L-R*1.35, z2=0., arch, w, loose=1.;
  vec2 A,B,C;                        // a barb is a quadratic curve A, B, C in the plane of its feather
  if(b<ns){                          // loose barbs down the stem: long and untidy
    float s=(float(b>>1)+rnd)/uStem, y=mix(L*.16,yc-R*1.5,s), a=.62+.5*rn2;
    float l=(.055+.065*rnd)*mix(.6,1.,s)*(L*.45+.55)*step(kind,1.5);
    A=vec2(0,y); C=A+l*vec2(sin(a)*side,cos(a)); B=A+l*.55*vec2(sin(a+.5)*side,cos(a+.5));
    w=.0022*(L*.4+.6)*step(kind,1.5); z2=(rn2-.35)*.035; arch=.02+.03*rnd;
  }else if(b==ns){                   // the stem
    A=vec2(0); C=vec2(0,yc+R*.1); B=C*.5; w=.0052*(L*.5+.5)*(1.-.75*u)*step(kind,1.5); loose=0.; arch=0.;
  }else{                             // the vane around the eye
    int j=b-ns-1; float q=(float(j>>1)+.5)/uVane; side=(j&1)==1?1.:-1.; loose=0.;
    if(kind<.5){
      float psi=mix(2.62,.02,pow(q,.92)), F=R*(1.62+.42*rnd*rnd+.1*rn2);
      C=vec2(sin(psi)*F*side,yc+cos(psi)*F*1.1); A=vec2(0,yc+R*mix(-2.15,.42,pow(q,.85)));
      B=A+(C-A)*vec2(.62,.40); w=R*4.1/uVane;
    }else if(kind<1.5){              // the long ones at the rim end in a fishtail instead of an eye
      float a=mix(.95,.42,q), l=R*(1.9+.4*rnd)*mix(.8,1.25,q);
      A=vec2(0,yc+R*mix(-2.8,1.1,q)); C=A+l*vec2(sin(a)*side,cos(a)); B=A+l*.5*vec2(sin(a+.25)*side,cos(a+.25));
      w=R*3.4/uVane;
    }else{                           // scales on his back: short, round, tidy
      float psi=mix(2.9,.02,q), F=R*(1.42+.06*rnd);
      C=vec2(sin(psi)*F*side,yc+cos(psi)*F); A=vec2(0,yc+R*mix(-2.2,.5,q));
      B=A+(C-A)*vec2(.6,.42); w=R*4.6/uVane;
    }
    z2=(rnd-.5)*R*.35-R*.25; arch=R*(1.3+.5*rn2);
  }
  // when he shivers the loose barbs blur, but the eyes stay put. Peacocks really do this.
  float fl=uFlutter*mix(.1,1.,loose);
  C+=fl*vec2(.012*sin(uT*150.+rnd*6.3+seed*40.),.007*cos(uT*131.+rn2*6.3));
  C+=.0035*vec2(sin(uT*1.7+rnd*30.+seed*9.),cos(uT*1.3+rn2*30.))*mix(.3,1.,loose);

  float v=1.-u;
  vec2 p=A*v*v+B*2.*u*v+C*u*u, t=normalize(B*v-A*v+C*u-B*u+vec2(0,1e-6));
  vec3 D=iD.xyz, X=iX.xyz, N=cross(X,D);
  float along=p.y*p.y/L;
  vec3 P=iP.xyz + S*(D*p.y + X*(p.x+iB.x*along) + N*(z2*u*u + arch*u*v - p.x*p.x*1.6 + iB.y*along));
  vec3 T=normalize(X*t.x+D*t.y+N*(z2*2.*u+arch*(1.-2.*u))/max(length(C-A),1e-4));
  vec3 G=normalize(N-X*p.x*5.+X*(rnd-.5)*.25+D*.1*sin(seed*50.));

  vec4 c0=uVP*vec4(P,1.), c1=uVP*vec4(P+T*.002*S,1.);
  float ppu=uRes.y*.5*uFocal/c0.w*S;            // pixels per unit at this depth
  vec2 dir=normalize((c1.xy/c1.w-c0.xy/c0.w)*uRes+1e-7);
  float hw=w*ppu*.5*mix(1.,.35,u*u), fat=max(hw,.55);
  c0.xy+=vec2(-dir.y,dir.x)*e*(fat+.6)*2./uRes*c0.w;
  gl_Position=c0;

  // Anisotropic shine along the barb, and how far the colour slides towards blue as the light goes round.
  vec3 V=normalize(uCam-P), Ld=normalize(uLight-P), H=normalize(V+Ld);
  float th=dot(T,H), nh=abs(dot(G,H)), aniso=pow(max(1.-th*th,0.),9.);
  vL=vec4(aniso, pow(nh,7.), 1.-nh, mix(iC.w<0.?.8:.12,1.,smoothstep(.45,1.,p.y/L)));
  vD=vec4(e*(fat+.6), fat, min(1.,hw/fat)*iC.z*(1.-.6*u*loose), P.y);
  vE=vec2(p.x,p.y-yc)/R;
  if(b==ns) vE.y=-9.;                            // the stem says so by being impossibly far down
  fC=vec4(kind,iC.xy,max(iC.w,0.)); fB=vec4(iB.z,rnd,seed,0); fG=iG;
}`;

const FS = `
in vec2 vE; in vec4 vL; in vec4 vD; flat in vec4 fC; flat in vec4 fB; flat in vec4 fG;
uniform float uGain, uFloor, uSink, uT; uniform vec3 uAmb, uKey, uVeil;
out vec4 o;
vec3 hue(vec3 c,float a){ // turn a colour round the spectrum
  const vec3 k=vec3(.57735); float s=sin(a), q=cos(a);
  return max(c*q+cross(k,c)*s+k*dot(k,c)*(1.-q),0.);
}
float ell(vec2 p,vec2 c,vec2 r){ return length((p-c)/r); }
void main(){
  float cover=clamp(vD.y+.5-abs(vD.x),0.,1.)*vD.z*smoothstep(uFloor,uFloor+.03,vD.w)*clamp(1.-vD.w*uSink,0.,1.);
  if(cover<.004) discard;
  float sh=clamp(vL.z*2.6,0.,1.), g=1., shine=1.; // g is brightness
  vec3 A,B,add=vec3(0);                           // colour facing the light, colour at a slant
  vec3 bronzeA=vec3(.15,.13,.03), bronzeB=vec3(.015,.19,.10);
  if(vE.y<-8.){ A=vec3(.42,.40,.24); B=vec3(.25,.42,.25); g=.55; }
  else if(fC.x<.5){
    vec2 p=vE; float jag=(fB.y-.5)*.05, m, d, port=fC.w;
    A=mix(bronzeA,vec3(.30,.15,.04),smoothstep(-3.,-1.4,p.y)); B=bronzeB; g=.62;
    m=smoothstep(1.02,.96,ell(p,vec2(0,-.05),vec2(1.46,1.52))+jag);   // green halo
    A=mix(A,vec3(.08,.40,.10),m); B=mix(B,vec3(.0,.33,.38),m); g=mix(g,.8,m);
    m=smoothstep(1.02,.97,ell(p,vec2(0,-.05),vec2(1.27,1.32))+jag);   // a thin violet line
    A=mix(A,vec3(.26,.09,.16),m); B=mix(B,vec3(.13,.07,.36),m);
    m=smoothstep(1.02,.97,ell(p,vec2(0,-.05),vec2(1.20,1.25))+jag);   // olive gold
    A=mix(A,vec3(.38,.40,.05),m); B=mix(B,vec3(.08,.48,.18),m); g=mix(g,1.,m);
    m=smoothstep(1.03,.93,ell(p,vec2(0,-.07),vec2(1.08,1.12))+jag);   // copper
    A=mix(A,vec3(.60,.16,.03),m); B=mix(B,vec3(.44,.32,.03),m); g=mix(g,.9,m);
    m=smoothstep(1.05,.96,ell(p,vec2(0,-.10),mix(vec2(.73,.70),vec2(.98),port))+jag); // turquoise
    A=mix(A,vec3(.0,.58,.74),m); B=mix(B,vec3(.02,.20,.95),m); g=mix(g,1.2,m);
    d=ell(p,vec2(0,-.04),mix(vec2(.48,.43),vec2(.84),port))+jag;
    d=max(d,(1.75-ell(p,vec2(0,-.52),vec2(.17,.27))*.75)*(1.-port));  // the notch that makes it a heart
    m=smoothstep(1.05,.95,d);
    A=mix(A,mix(vec3(.05,.02,.27),vec3(0.),port),m); B=mix(B,mix(vec3(.02,.02,.10),vec3(0.),port),m); g=mix(g,.8,m); shine=mix(1.,1.-port,m);
    if(fB.x>.001){                               // and then they open
      float open=fB.x*(1.-fG.z), k=max(1.-p.x*p.x/1.08,0.), up=.86*pow(k,.62)*open-.02, lo=-(.70*pow(k,.62)*open)-.10*open;
      float in1=smoothstep(-.035,.035,min(up-p.y,p.y-lo))*step(.02,open);
      float lid=smoothstep(.22,.0,abs(min(up-p.y,p.y-lo)))*(1.-in1)*step(.02,open);
      A=mix(A,vec3(.02,.015,.03),lid*.85); B=mix(B,vec3(.02,.015,.05),lid*.85);
      vec2 c=fG.xy*.37+vec2(0,.02), q=p-c; float r=length(q/vec2(1.-.12*abs(fG.x),1.-.12*abs(fG.y)));
      vec3 white=vec3(.60,.50,.33)*(.35+.65*smoothstep(1.15,.2,length(p)))*smoothstep(up+.02,up-.34,p.y);
      vec3 iris=mix(vec3(.62,.25,.03),vec3(.0,.50,.62),smoothstep(.24,.40,r+jag)); iris=mix(iris,vec3(.0,.07,.36),smoothstep(.44,.58,r+jag));
      iris*=.6+.8*fB.y; vec3 eye=mix(iris,white,smoothstep(.56,.60,r)); eye*=smoothstep(.21,.26,r);
      eye*=mix(1.,.45,smoothstep(.10,.0,up-p.y));
      A=mix(A,eye,in1); B=mix(B,eye,in1); g=mix(g,1.,in1); shine*=1.-in1*.8; sh*=1.-in1;
      add+=in1*(eye*.55+vec3(1.1,1.15,1.2)*smoothstep(.10,.05,length(p-c-vec2(-.17,.20))));
    }
  }else if(fC.x<1.5){
    float m=smoothstep(.2,1.6,vE.y-abs(vE.x)*.4);
    A=mix(vec3(.15,.12,.03),vec3(.05,.20,.08),m); B=mix(bronzeB,vec3(.02,.14,.26),m); g=.7;
  }else{
    float rim=smoothstep(1.02,1.3,length(vE)+(fB.y-.5)*.06);
    A=mix(vec3(.24,.25,.03),vec3(.006,.03,.02),rim); B=mix(vec3(.03,.32,.13),vec3(.0,.02,.035),rim); g=.75;
  }
  float round_=1.-.45*pow(clamp(abs(vD.x)/(vD.y+.5),0.,1.),2.)*smoothstep(.7,2.,vD.y);
  vec3 c=mix(A,B,sh)*round_;
  float sheen=vL.x*(.25+.75*vL.y)*(.55+.9*fB.y)*shine;
  vec3 lit=c*vL.w*(uAmb+uKey*g*(.07+sheen*.62)*uGain)+(c*c*1.4+.012)*uKey*g*vL.w*sheen*sheen*uGain;
  lit+=(add*(uAmb+uKey*.35*uGain)+c*(c*2.6+.08)*fC.y)*vL.w;
  if(fC.z!=0.) lit=hue(lit,fC.z);
  o=vec4((lit+uVeil)*cover,cover);
}`;

const ATTRS = 6;

/** Static index buffer for one feather at a level of detail. */
function lod(gl, seg, stem, vane, max) {
  const barbs = stem * 2 + 1 + vane * 2, per = (seg + 1) * 2, idx = new Uint32Array(barbs * seg * 6);
  let n = 0;
  for (let b = 0; b < barbs; b++) for (let k = 0; k < seg; k++) {
    const i = b * per + k * 2;
    idx.set([i, i + 1, i + 2, i + 2, i + 1, i + 3], n); n += 6;
  }
  const attrs = {};
  for (let a = 0; a < ATTRS; a++) attrs[a] = [max * 16, 4, 1];
  return { ...mesh(gl, attrs, idx), seg, stem, vane, barbs };
}

export class Train {
  constructor(gl, detail) {
    this.gl = gl;
    this.prog = program(gl, VS, FS);
    const q = detail;
    this.max = 1100;
    this.lods = [lod(gl, 7, 60, 110, 24), lod(gl, 6, 58 * q | 0, 52 * q | 0, this.max), lod(gl, 4, 18, 20, this.max), lod(gl, 2, 0, 8, this.max)];
    this.data = this.lods.map((l, i) => Array.from({ length: ATTRS }, () => new Float32Array((i ? this.max : 24) * 4)));
    const rand = rng(1871);
    this.rows = []; this.feathers = []; this.drawn = [0, 0, 0, 0];
    for (let k = HI + 2; k >= LO; k--) {
      const row = [];
      for (let i = 0; i < RING; i++) {
        const f = { k, i, rim: k > HI, ang: ((i + (k & 1) * .5) / RING - .5) * TAU + (rand() - .5) * .022 * (k & 1 || i !== RING / 2), long: 1 + (rand() - .5) * (k > HI ? .09 : .03), seed: rand(), x: 0, vx: 0, z: 0, vz: 0, lid: 0, blink: 0, nextBlink: rand() * 6, glow: 0, hue: 0, on: 0, gx: 0, gy: 0, ke: k, late: rand() };
        row.push(f); this.feathers.push(f);
      }
      this.rows.push(row);
    }
  }

  /**
   * Moves every feather's spring and decides which are out.
   * s: raise 0..1, spread 0..1, arc (share of the circle), rows (last row out, 7 is sensible), flow (rows drifting outwards),
   * lids 0..1, wind, spin, wave, t
   */
  update(dt, s) {
    const span = HI - LO + 1;
    for (const f of this.feathers) {
      let k = f.k;
      if (f.rim) k = s.rows + (f.k > HI + 1 ? .82 : .45);
      else if (s.flow) k = LO + ((f.k - LO + s.flow) % span + span) % span;
      f.ke = k;
      const out = f.rim ? 1 : clamp(s.rows - k + 1);
      f.len = STEP ** (Math.min(k, s.rows + 1) - LAST) * f.long;
      f.kind = f.rim ? 1 : k < 0 && !s.flow ? 2 : 0;
      const a = Math.abs(f.ang) / Math.PI;
      f.on = smooth(s.arc + .02, s.arc - .03, a) * out;
      if (s.flow) f.on *= smooth(LO, LO + 2, k) * smooth(HI + 1, HI - 1, k) * (f.rim ? 0 : 1);
      const stiff = 60 / (Math.min(f.len, 3) * .5 + .5);
      f.vx += (-f.x * stiff - f.vx * 3.2 + Math.sin(s.t * .9 + f.ang * 2 + f.len * 3) * .25 * s.wind) * dt;
      f.vz += (-f.z * stiff - f.vz * 3.0 + Math.sin(s.t * .7 + f.ang * 1.3 - f.len * 4) * .3 * s.wind) * dt;
      f.x += f.vx * dt; f.z += f.vz * dt;
      f.glow *= Math.exp(-dt * 2.2);
      // eyes: each opens in its own time, and blinks when it likes
      const want = f.kind ? 0 : smooth(f.late * .7, f.late * .7 + .3, s.lids) * (s.lidWave ? mix(1, smooth(.45, .75, Math.sin(k * .5 - s.t * 1.1 + Math.sin(f.ang * 3) * .8)), s.lidWave) : 1);
      f.lid += (want - f.lid) * Math.min(1, dt * 7);
      f.nextBlink -= dt;
      if (f.nextBlink < 0) f.nextBlink = 2 + ((f.seed * 7919 + s.t) % 1) * 7;
      f.blink = f.nextBlink < .22 ? 1 - Math.abs(f.nextBlink - .11) / .11 : 0;
    }
  }

  /** Where a feather is attached and which way it points, for a bird at m = {pos, yaw, scale, hub}. */
  aim(f, s, m) {
    const spread = mix(.045, 1, s.spread), a = f.ang * spread + (s.spin ? s.spin(f) : 0);
    const pitch = mix(1.63 + .02 * f.ang * f.ang, -.16 + .1 * (1 - Math.min(f.len, 1.2)), s.raise) + (s.bloom ? s.bloom(f) : 0);
    const sa = Math.sin(a), ca = Math.cos(a), sp = Math.sin(pitch), cp = Math.cos(pitch), cy = Math.cos(m.yaw), sy = Math.sin(m.yaw);
    const turn = (x, y, z) => [x * cy + z * sy, y, -x * sy + z * cy];
    f.D = turn(sa, ca * cp, -ca * sp); f.X = turn(ca, -sa * cp, sa * sp);
    // folded, they hang over each other like a cape
    const lie = 1 - s.raise, h = turn(m.hub[0], m.hub[1], m.hub[2]);
    if (lie > .001) {
      const ro = f.ang * .62 * lie, cr = Math.cos(ro), sr = Math.sin(ro), N = cross(f.X, f.D), out = .055 * lie * Math.sqrt(Math.min(1, f.len));
      for (let k = 0; k < 3; k++) { h[k] += (f.X[k] * sr + N[k] * (cr - 1)) * out / 1; f.X[k] = f.X[k] * cr - N[k] * sr; }
    }
    f.P = [m.pos[0] + h[0] * m.scale, m.pos[1] + h[1] * m.scale, m.pos[2] + h[2] * m.scale];
    f.S = m.scale;
  }

  /** World position of the middle of an eye, ignoring the bend. */
  eyeAt(f) { const y = (f.len - this.eyeRadius(f) * 1.35) * f.S; return [f.P[0] + f.D[0] * y, f.P[1] + f.D[1] * y, f.P[2] + f.D[2] * y]; }
  eyeRadius(f) { return (f.kind === 2 ? .055 : f.kind ? .026 : .0425) * Math.pow(f.len, f.len > 1 ? 1 : .88); }

  /** opt: portal (feather whose pupil is a hole), fade, hue(f), glow(f) */
  draw(view, s, m, opt = {}) {
    if (opt.fade < .004) return;
    const { gl } = this, n = [0, 0, 0, 0], sorted = s.flow ? [...this.rows].sort((a, b) => b[0].ke - a[0].ke) : this.rows;
    const fade = opt.fade ?? 1, look = s.look;
    const lists = [];
    let cur = -1, run = null;
    // whatever has come off him falls in front of whatever has not
    const order = sorted.flat();
    if (order.some(f => f.loose)) order.sort((a, b) => !!a.loose - !!b.loose);
    for (const f of order) {
      if (f.on <= 0) continue;
      if (!f.loose) this.aim(f, s, m);
      const R = this.eyeRadius(f), eye = this.eyeAt(f);
      const d0 = eye[0] - view.eye[0], d1 = eye[1] - view.eye[1], d2 = eye[2] - view.eye[2], dist = Math.max(.02 * f.S, -(d0 * view.back[0] + d1 * view.back[1] + d2 * view.back[2]));
      const px = R * f.S * view.res[1] * .5 * view.focal / dist;
      if (px < .35) continue;
      // skip whatever is off screen from root to tip, which is most of him once he is bigger than the screen
      const c = view.vp, reach = 3.2 * R * f.S * view.focal, cw = c[3] * eye[0] + c[7] * eye[1] + c[11] * eye[2] + c[15], hw = c[3] * f.P[0] + c[7] * f.P[1] + c[11] * f.P[2] + c[15];
      if (cw <= 0 && hw <= 0) continue;
      const cx = c[0] * eye[0] + c[4] * eye[1] + c[8] * eye[2] + c[12], cy = c[1] * eye[0] + c[5] * eye[1] + c[9] * eye[2] + c[13], hx = c[0] * f.P[0] + c[4] * f.P[1] + c[8] * f.P[2] + c[12], hy = c[1] * f.P[0] + c[5] * f.P[1] + c[9] * f.P[2] + c[13];
      if (cw > 0 && hw > 0 && (Math.min(cx - cw, hx - hw) > reach || Math.min(-cx - cw, -hx - hw) > reach || Math.min(cy - cw, hy - hw) > reach || Math.min(-cy - cw, -hy - hw) > reach)) continue;
      const l = px > 60 && n[0] < 24 ? 0 : px > 10 ? 1 : px > 3.6 ? 2 : 3;
      if (l !== cur) { run = { l, from: n[l], count: 0 }; lists.push(run); cur = l; }
      const d = this.data[l], i = n[l]++ * 4; run.count++;
      d[0][i] = f.P[0]; d[0][i + 1] = f.P[1]; d[0][i + 2] = f.P[2]; d[0][i + 3] = f.len * f.S;
      d[1][i] = f.D[0]; d[1][i + 1] = f.D[1]; d[1][i + 2] = f.D[2]; d[1][i + 3] = R * f.S;
      d[2][i] = f.X[0]; d[2][i + 1] = f.X[1]; d[2][i + 2] = f.X[2]; d[2][i + 3] = f.kind;
      d[3][i] = f.x; d[3][i + 1] = f.z + (f.loose ? f.curl : mix(-.26, .10, s.raise)); d[3][i + 2] = f.lid * (opt.portal === f ? 0 : 1); d[3][i + 3] = f.seed;
      d[4][i] = f.glow + (opt.glow ? opt.glow(f) : 0); d[4][i + 1] = f.hue + (opt.hue ? opt.hue(f) : 0); d[4][i + 2] = f.on * fade; d[4][i + 3] = opt.portal === f ? opt.hole ?? 1 : f.loose ? -1 : 0;
      // the eyes follow whatever is being looked at
      if (look) {
        const gx = look[0] - eye[0], gy = look[1] - eye[1], gl_ = Math.hypot(gx, gy) || 1, amt = Math.min(1, gl_ / (.5 * f.S)) / gl_;
        const tx = (gx * f.X[0] + gy * f.X[1]) * amt, ty = (gx * f.D[0] + gy * f.D[1]) * amt;
        f.gx += (tx - f.gx) * .16; f.gy += (ty - f.gy) * .16;
      }
      d[5][i] = f.gx; d[5][i + 1] = f.gy; d[5][i + 2] = f.blink; d[5][i + 3] = f.S;
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.lods.forEach((g, l) => {
      if (!n[l]) return;
      for (let a = 0; a < ATTRS; a++) { gl.bindBuffer(gl.ARRAY_BUFFER, g.buffers[a]); gl.bufferData(gl.ARRAY_BUFFER, this.data[l][a].subarray(0, n[l] * 4), gl.STREAM_DRAW); }
    });
    // Feathers go strictly from the longest to the shortest, switching level of detail as often as that takes.
    for (const { l, from, count } of lists) {
      const g = this.lods[l];
      gl.bindVertexArray(g.vao);
      for (let a = 0; a < ATTRS; a++) { gl.bindBuffer(gl.ARRAY_BUFFER, g.buffers[a]); gl.vertexAttribPointer(a, 4, gl.FLOAT, false, 0, from * 16); }
      this.prog.use({ uVP: view.vp, uCam: view.eye, uLight: s.light, uRes: view.res, uFocal: view.focal, uT: s.t % 100, uFlutter: s.flutter, uSeg: g.seg, uStem: g.stem, uVane: g.vane, uGain: s.gain, uAmb: s.amb, uKey: s.key, uVeil: opt.veil ?? [0, 0, 0], uFloor: opt.floor ?? -1e3, uSink: opt.sink ?? 0 });
      gl.drawElementsInstanced(gl.TRIANGLES, g.count, gl.UNSIGNED_INT, 0, count);
    }
    this.drawn = this.drawn.map((v, i) => v + n[i]);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }
}
