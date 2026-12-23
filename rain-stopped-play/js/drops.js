// The rain. A drop is a quad with a ball lens drawn on it: every pixel bends its ray through a sphere of water and looks
// up what is on the other side. The same quad stretches into a streak while the drop is falling.
//
// Three clouds of drops are placed by the vertex shader from fixed random numbers (far, near and splashes). A fourth, the
// few thousand within arm's reach, is simulated here so that you can push them about.
import { gl, program, instances } from './gl.js';
import { COMMON, BELL } from './world.js';
import { BOW_GLSL } from './bow.js';

/** How fast the bell's note, and time with it, spreads. Metres a second. */
export const WAVE = 14;

const VS_COMMON = `
uniform mat3 uView; uniform vec3 uCam, uCamVel; uniform vec2 uProj; uniform vec2 uRes; uniform float uFocus, uAper, uExpo, uTs, uFall, uWave, uGust; uniform vec4 uClear; uniform float uClearK;
out vec2 vQ; out float vH, vA, vRp, vRb, vGlow, vHue; flat out vec3 vX, vY, vD; out float vDist; flat out vec2 vWob;
const vec3 BELL=vec3(${BELL.map(x => x.toFixed(2)).join(',')});
const float WAVE=${WAVE.toFixed(1)};
void gone(){ gl_Position=vec4(2.,2.,2.,1.); vQ=vec2(0.); vH=0.; vA=0.; vRp=1.; vRb=1.; vGlow=0.; vHue=0.; vX=vY=vD=vec3(0,0,1); vDist=1.; vWob=vec2(0.); }
// P centre, r radius, V velocity in the world, minPx keeps far drops from shimmering
void emit(vec3 P,float r,vec3 V,float glow,float hue,vec2 wob,float minPx){
  vec3 c=uView*(P-uCam); float z=-c.z; if(z<.035||r<=0.){ gone(); return; }
  float K=uProj.y*uRes.y*.5; if(uClearK>0.&&minPx>.69){ vec2 s=c.xy/z*uProj; vec2 e=max(uClear.xy-s,s-uClear.zw); r*=1.-uClearK*smoothstep(.10,-.02,max(e.x,e.y)); if(r<1e-5){ gone(); return; } }
  float rp=r*K/z; float coc=uAper*abs(1./z-1./uFocus)*K; float rb=max(rp+coc,minPx);
  vec3 vv=uView*(V-uCamVel)*uExpo; vec3 a=c-vv*.5, b=c+vv*.5; a.z=min(a.z,-.05); b.z=min(b.z,-.05);
  vec2 sa=a.xy/-a.z*K, sb=b.xy/-b.z*K; vec2 s=sb-sa; float L=length(s); if(L>uRes.y*1.2){ s*=uRes.y*1.2/L; L=uRes.y*1.2; }
  vec2 mid=L<.5?c.xy/z*K:(sa+sb)*.5; if(any(greaterThan(abs(mid),uRes*.5+rb*1.3+L*.5))){ gone(); return; }
  vec2 al=normalize(s*step(.25,L)+vec2(0.,1e-3)), pe=vec2(al.y,-al.x); if(al.y<0.){ al=-al; pe=-pe; }
  vec2 k=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;
  float H=L*.5/rb; float over=1.12+wob.x*.5; vec2 q=vec2(k.x*over,k.y*(H+over));
  vec2 px=mid+(pe*q.x+al*q.y)*rb;
  gl_Position=vec4(px/(uRes*.5),0.,1.);
  vQ=q; vH=H; vRp=rp; vRb=rb; float k1=rp/rb; vA=min(1.,k1*k1*2.2)*(3.1416*.5)/(3.1416*.5+2.*H); vGlow=glow; vHue=hue; vDist=z; vWob=wob;
  vD=normalize(P-uCam); vec3 X=transpose(uView)*vec3(pe,0.), Y=transpose(uView)*vec3(al,0.); vX=normalize(X-vD*dot(X,vD)); vY=normalize(cross(vD,vX)); if(dot(vY,Y)<0.) vY=-vY;
}
// While the bell's note is spreading, time has only started again inside it.
float freed(vec3 p){ return uWave<0.?0.:max(0.,uWave-length(p-BELL)/WAVE); }
float ringing(vec3 p){ if(uWave<0.) return 0.; float d=uWave-length(p-BELL)/WAVE; return exp(-abs(d)*(d>0.?6.:30.)); }
`;

const CLOUD_VS = `
layout(location=0) in vec4 a; layout(location=1) in vec4 b;
uniform vec3 uBox, uInner; uniform vec2 uSize; uniform float uMinPx, uMany;
${VS_COMMON}
void main(){
  if(b.w>uMany){ gone(); return; }
  float sp=mix(6.6,9.4,b.x);
  vec3 f=a.xyz-uCam/uBox; f.y-=sp*uFall/uBox.y; f=fract(f)-.5; vec3 P=uCam+f*uBox;
  float fr=freed(P); if(fr>0.){ P.y-=sp*fr; P.y=uCam.y+(fract((P.y-uCam.y)/uBox.y+.5)-.5)*uBox.y; }
  if(P.y<.01){ gone(); return; }
  vec3 e=abs(P-uCam)/(uBox*.5); float edge=1.-smoothstep(.82,1.,max(e.x,max(e.y,e.z)));
  vec3 i=abs(P-uCam)/(uInner*.5); edge*=smoothstep(.94,1.,max(i.x,max(i.y,i.z)));
  float go=max(uTs,min(1.,fr*3.));
  float rg=ringing(P); if(uWave>=0.&&fr<=0.) rg=max(rg,uBox.x>50.?.55+.45*sin(uWave*3.+b.y*40.):.25); // still waiting, still full of sun
  emit(P,mix(uSize.x,uSize.y,a.w*a.w)*edge,vec3(uGust,-sp,0.)*go,rg*2.6,b.y*.25+.08,vec2(0.),uMinPx+rg*.8);
}`;

// Every splash is a fountain of a few beads on short arcs. When time stops they hang there, a finger's width off the grass.
const SPLASH_VS = `
layout(location=0) in vec4 a; layout(location=1) in vec4 b;
uniform float uMany;
${VS_COMMON}
void main(){
  if(a.z>uMany){ gone(); return; }
  float T=uFall; vec2 box=vec2(15.,15.); float cyc=(T*(1.6+a.w*.9)+a.z*17.); float n=floor(cyc), t=fract(cyc)/(1.6+a.w*.9);
  vec2 h=fract(a.xy+vec2(n*.618,n*.755)); vec2 g=fract(h-uCam.xz/box)-.5; vec3 P=vec3(uCam.x+g.x*box.x,0.,uCam.z+g.y*box.y);
  float fr=freed(P); t+=min(fr,3.);
  float an=b.x*6.2832; vec3 v=vec3(cos(an)*(.25+.35*b.y),1.05+.9*b.z*(1.-.5*b.y),sin(an)*(.25+.35*b.y));
  vec3 q=P+v*t; q.y+=.004-4.9*t*t; if(q.y<0.){ gone(); return; }
  float go=max(uTs,min(1.,fr*3.));
  emit(q,mix(.0022,.0058,b.w*b.w),(v-vec3(0,9.8*t,0))*go,ringing(P),b.y,vec2(0.),.8);
}`;

const HAND_VS = `
layout(location=0) in vec4 a; layout(location=1) in vec4 b; layout(location=2) in vec4 c;
${VS_COMMON}
void main(){ emit(a.xyz,a.w,b.xyz,b.w,c.z,c.xy,c.w>.5?.6:.8); }`;

const FS = `
in vec2 vQ; in float vH, vA, vRp, vRb, vGlow, vHue; flat in vec3 vX, vY, vD; in float vDist; flat in vec2 vWob; out vec4 o;
uniform sampler2D tStorm, tFair; uniform float uFair, uBowAmt, uSunAmt, uBolt; uniform vec3 uBoltDir; uniform float uGain;
${COMMON}${BOW_GLSL}
void main(){
  vec2 q=vec2(vQ.x,sign(vQ.y)*max(abs(vQ.y)-vH,0.)); q*=vec2(1.+vWob.x*vWob.y,1.-vWob.x*vWob.y);
  float b=length(q); if(b>=1.) discard;
  vec2 u=q/max(b,1e-4); vec3 qh=u.x*vX+u.y*vY;
  float ti=asin(b), tt=asin(b*.75); float dev=2.*(ti-tt);
  vec3 D=vD, od=cos(dev)*D-sin(dev)*qh;
  float rs=sin(ti-tt)/max(sin(ti+tt),1e-3), rp=rs*cos(ti+tt)/cos(ti-tt); float F=b<.02?.02:.5*(rs*rs+rp*rp); float T=(1.-F)*(1.-F);
  float lod=clamp(log2(300./vRp)+vH*.6+1.5*(1.-vRp/vRb),1.,8.5);
  vec2 uv=panoUV(od); vec3 img=uFair<.999?textureLod(tStorm,uv,lod).rgb*1.25:vec3(0.); if(uFair>.001) { vec3 f=textureLod(tFair,uv,lod).rgb; f=mix(vec3(dot(f,vec3(.21,.72,.07))),f,1.18)*mix(1.6,1.2,sat(vRp/60.)); img=mix(img,f,uFair); } // small ones are brighter than they should be, or nobody would notice them
  bool plain=vRp<2.2||vH>5.; // too small or too fast for anyone to see a reflection in
  vec3 n=qh*b-D*sqrt(1.-b*b); vec3 r=reflect(D,n);
  vec3 col=img*T; if(!plain) col+=textureLod(tStorm,panoUV(r),max(lod,3.)).rgb*F;
  // the sun and the lightning, as points on the skin and through the glass
  float k2=(vRp*vRp)/(vRb*vRb), sharp=clamp(vRp*vRp*.5,6.,900.)*k2+3.;
  col+=vec3(1.,.72,.42)*uSunAmt*(3.2*min(1.,sharp/60.)*pow(sat(dot(r,SUN_A)),sharp*2.)+5.5*pow(sat(dot(od,SUN_A)),sharp)*T);
  if(uBolt>0.) col+=vec3(.62,.72,1.)*uBolt*(1.1*min(1.,sharp/40.)*pow(sat(dot(r,uBoltDir)),sharp*1.6)+1.3*min(1.,sharp/40.)*pow(sat(dot(od,uBoltDir)),sharp*1.5)*T);
  // which colour of the rainbow this one is sending you
  vec3 bow=bowAt(D); if(uBowAmt>0.){ vec3 s=-SUN_A; vec2 e=vec2(dot(s,vX),dot(s,vY)); e*=.84/max(length(e),1e-4); vec2 g=q-e; float spot=exp(-dot(g,g)*mix(3.,9.,sat(vRb/14.))); col+=bow*uBowAmt*(.55+3.4*spot); col*=1.-.25*uBowAmt*dot(bow,vec3(.33)); }
  if(vGlow>.004){ vec3 hue=.55+.45*cos(6.2832*(vHue+vec3(0.,.33,.67))); col+=vGlow*(hue*1.1+.25)*(.45+.9*exp(-b*b*2.)); }
  float fade=exp(-vDist/70.);
  float soft=clamp((1.4+(vRb-vRp)*.8)/vRb,.02,1.); float al=vA*(1.-smoothstep(1.-soft,1.,b));
  float streak=smoothstep(.4,4.,vH); col=mix(col,col*.7+vec3(.24,.27,.31)+vec3(1.,.66,.34)*uSunAmt*(1.5*pow(sat(dot(D,SUN_A)),5.)+.25*pow(sat(dot(D,SUN_A)),1.5)),streak); // a falling drop is mostly a pale line
  al=min(al*mix(1.,1.9*smoothstep(1.,.25,abs(vQ.y)/(vH+1.)),streak),1.); al*=fade;
  o=vec4(col*uGain*al,al*mix(1.,.55,streak));
}`;

const rnd = (() => { let s = 99; return () => (s = Math.imul(s ^ (s >>> 15), s | 1) ^ (s + Math.imul(s ^ (s >>> 7), s | 61)), ((s ^ (s >>> 14)) >>> 0) / 4294967296); })();

export const HAND_BOX = [3.4, 2.6, 3.4];

export class Rain {
  constructor(q) {
    this.pCloud = program('cloud', CLOUD_VS, FS); this.pSplash = program('splash', SPLASH_VS, FS); this.pHand = program('hand', HAND_VS, FS);
    const cloud = n => { const d = new Float32Array(n * 8); for (let i = 0; i < d.length; i++) d[i] = Math.random(); return { n, v: instances([4, 4], d) }; };
    this.near = cloud(q.near); this.far = cloud(q.far);
    const S = q.splash, per = 9, d = new Float32Array(S * per * 8);
    for (let i = 0; i < S; i++) { const h = [Math.random(), Math.random(), Math.random(), Math.random()]; for (let j = 0; j < per; j++) d.set([...h, (j + Math.random() * .7) / per, Math.random(), Math.random(), Math.random()], (i * per + j) * 8); }
    this.splash = { n: S * per, v: instances([4, 4], d) };

    // the ones you can touch
    const N = this.N = q.hand + q.title; this.loose = q.hand; this.titleN = q.title;
    this.p = new Float32Array(N * 3); this.v = new Float32Array(N * 3); this.r = new Float32Array(N); this.rT = new Float32Array(N); this.sp = new Float32Array(N);
    this.glow = new Float32Array(N); this.wobA = new Float32Array(N); this.wobP = new Float32Array(N); this.hue = new Float32Array(N); this.kind = new Uint8Array(N); this.key = new Float32Array(N); this.busy = new Uint8Array(N);
    this.order = new Uint32Array(N); this.data = new Float32Array(N * 12); this.buf = instances([4, 4, 4], this.data, gl.DYNAMIC_DRAW); this.count = 0;
    this.sx = new Float32Array(N); this.sy = new Float32Array(N); this.ty = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      for (let k = 0; k < 3; k++) this.p[i * 3 + k] = (Math.random() - .5) * HAND_BOX[k] + (k === 1 ? 1.5 : 0);
      this.size(i); this.r[i] = this.rT[i]; this.sp[i] = 6.6 + 2.8 * Math.random(); this.hue[i] = Math.random(); this.wobP[i] = Math.random() * 6.28;
      this.kind[i] = i < q.hand ? 0 : 2; // 0 loose, 1 part of the title, 2 not in use
      if (this.kind[i] === 2) this.r[i] = this.rT[i] = 0;
    }
  }
  size(i) { const u = Math.random(); this.rT[i] = .0022 + .0040 * u * u + (Math.random() < .03 ? .004 + .005 * Math.random() : 0); }

  /** Hangs the title beads where, from this camera and no other, they line up into words. */
  setTitle(points, cam, tanX, tanY) {
    const from = this.loose; let j = 0;
    for (let i = from; i < this.N; i++) {
      const t = points[j++]; if (!t) { this.kind[i] = 2; this.r[i] = this.rT[i] = 0; continue; }
      const z = .72 + 1.25 * Math.random(), x = t[0] * tanX * z, y = t[1] * tanY * z, m = cam.m, k = i * 3;
      for (let a = 0; a < 3; a++) this.p[k + a] = cam.pos[a] + m[a] * x + m[3 + a] * y - m[6 + a] * z;
      this.ty[i] = this.p[k + 1]; this.v[k] = this.v[k + 1] = this.v[k + 2] = 0;
      this.r[i] = this.rT[i] = t[2] * z; this.kind[i] = 1; this.glow[i] = 0; this.wobA[i] = 0;
    }
  }
  /** Lets the words go: from now on they are ordinary rain. */
  scatterTitle() { for (let i = this.loose; i < this.N; i++) if (this.kind[i] === 1) this.kind[i] = 3; }

  step(dt, S) {
    const { p, v, r, rT, glow, wobA, wobP, kind, sp, busy } = this, cam = S.cam.pos, ts = S.ts, B = HAND_BOX;
    const damp = Math.exp(-2.2 * dt), gd = Math.exp(-2.4 * dt), wd = Math.exp(-1.5 * dt), g = S.globe, hold = S.pull > 0 ? S.pull : 0;
    for (let i = 0; i < this.N; i++) {
      const kd = kind[i]; if (kd === 2) continue;
      const k = i * 3;
      if (kd === 1) p[k + 1] = this.ty[i] + sp[i] * S.remain; else p[k + 1] -= sp[i] * ts * dt; // the words have to land exactly
      if (S.wave >= 0) { const d = Math.hypot(p[k] - BELL[0], p[k + 1] - BELL[1], p[k + 2] - BELL[2]), f = S.wave - d / WAVE; if (f > 0) { p[k + 1] -= sp[i] * dt * (1 - ts); if (f < .12) glow[i] = 1.4; } }
      if (busy[i]) {
        p[k] += v[k] * dt; p[k + 1] += v[k + 1] * dt; p[k + 2] += v[k + 2] * dt;
        v[k] *= damp; v[k + 1] *= damp; v[k + 2] *= damp;
        if (Math.abs(v[k]) + Math.abs(v[k + 1]) + Math.abs(v[k + 2]) < 1e-4 && !hold) busy[i] = 0;
      }
      if (hold && r[i] > 0) {
        const dx = g.pos[0] - p[k], dy = g.pos[1] - p[k + 1], dz = g.pos[2] - p[k + 2], d = Math.hypot(dx, dy, dz);
        if (d < hold) {
          if (d < g.R + r[i] * 1.5) { S.swallow(i, r[i], -dx / d, -dy / d, -dz / d); r[i] = 0; glow[i] = 0; v[k] = v[k + 1] = v[k + 2] = 0; this.away(i, cam); if (kd !== 0) kind[i] = 0; continue; }
          const f = (2.2 + 1.1 / (d + .12)) * dt / d, sw = 1.5 * dt / d; // a little sideways, so that they come in on a curl
          v[k] += dx * f + dz * sw; v[k + 1] += dy * f; v[k + 2] += dz * f - dx * sw; busy[i] = 1;
        }
      }
      if (r[i] < rT[i]) r[i] = Math.min(rT[i], r[i] + rT[i] * dt * 1.2);
      if (glow[i] > .001) glow[i] *= gd; if (wobA[i] > .001) { wobA[i] *= wd; wobP[i] += dt * .09 / Math.sqrt(rT[i] + .002) * 9; }
      if (kd === 1) continue;
      if (S.hush && r[i] > 0) this.stepAside(i, S);
      let far = false;
      for (let a = 0; a < 3; a++) { const h = B[a] / 2; let q = p[k + a] - cam[a]; if (q > h || q < -h) { far = true; p[k + a] = cam[a] + ((q + h) % B[a] + B[a]) % B[a] - h; } }
      if (far) { v[k] = v[k + 1] = v[k + 2] = 0; busy[i] = 0; glow[i] *= .3; if (kd === 3) { kind[i] = 0; this.size(i); r[i] = rT[i]; } }
    }
  }
  /** Keeps the air clear between you and the big drop. */
  stepAside(i, S) {
    const k = i * 3, m = S.cam.m, c = S.cam.pos, x = this.p[k] - c[0], y = this.p[k + 1] - c[1], z = this.p[k + 2] - c[2], d = -(x * m[6] + y * m[7] + z * m[8]); if (d > S.hush || d < 0) return;
    const X = x * m[0] + y * m[1] + z * m[2], Y = x * m[3] + y * m[4] + z * m[5]; if (X * X + Y * Y < (d * .62) ** 2) this.r[i] *= .9;
  }
  /** A hand (or a cricket ball) goes through at x, y on the screen, moving by dx, dy pixels. Returns the drops it rang. */
  brush(x, y, dx, dy, reach, S, out) {
    const { sx, sy, p, v, key, glow, wobA, busy, r, kind } = this, m = S.cam.m, l2 = dx * dx + dy * dy || 1, sp = Math.min(1, Math.sqrt(l2) / 40);
    for (let i = 0; i < this.N; i++) {
      if (sx[i] > 1e5 || key[i] > 2.4 || kind[i] === 1) continue;
      const u = Math.max(0, Math.min(1, ((sx[i] - x) * dx + (sy[i] - y) * dy) / l2)), ex = sx[i] - x - dx * u, ey = sy[i] - y - dy * u, d = Math.hypot(ex, ey), R = reach + r[i] / key[i] * S.K; if (d > R) continue;
      const f = (1 - d / R) * key[i] / S.K, k = i * 3, X = (dx * 5 + ex * 3) * f * sp * 1.4, Y = (dy * 5 + ey * 3) * f * sp * 1.4, Z = (Math.random() - .3) * .25 * sp;
      for (let a = 0; a < 3; a++) v[k + a] += m[a] * X + m[3 + a] * Y - m[6 + a] * Z;
      busy[i] = 1; if (wobA[i] < .25 && glow[i] < .35) out.push(i); wobA[i] = Math.min(.5, .15 + sp * .45); glow[i] = Math.max(glow[i], .25 + .6 * sp);
    }
    return out;
  }
  /** The ball goes past at b in the world. */
  wake(b, dir, reach) {
    const { p, v, glow, wobA, busy, kind } = this; let n = 0;
    for (let i = 0; i < this.N; i++) { if (kind[i] === 2) continue; const k = i * 3, x = p[k] - b[0], y = p[k + 1] - b[1], z = p[k + 2] - b[2], d = Math.hypot(x, y, z); if (d > reach) continue; const f = (1 - d / reach) * 1.6 / (d + .05); v[k] += x * f + dir[0] * .8; v[k + 1] += y * f + dir[1] * .8; v[k + 2] += z * f + dir[2] * .8; busy[i] = 1; glow[i] = 1; wobA[i] = .5; n++; }
    return n;
  }
  /** The big drop goes back to being small ones. */
  burst(c, R, n, away) {
    for (let q = 0; q < n; q++) {
      const i = Math.random() * this.loose | 0, k = i * 3, u = Math.random() * 2 - 1, a = Math.random() * 6.283, s = Math.sqrt(1 - u * u), d = [s * Math.cos(a), u, s * Math.sin(a)], f = 1.2 + 3.5 * Math.random();
      for (let j = 0; j < 3; j++) { this.p[k + j] = c[j] + d[j] * R * (.9 + .4 * Math.random()); this.v[k + j] = d[j] * f + away[j] * (1 + 3 * Math.random()); }
      this.kind[i] = 0; this.size(i); this.r[i] = this.rT[i]; this.glow[i] = .5; this.wobA[i] = .5; this.busy[i] = 1;
    }
  }
  away(i, cam) { const k = i * 3; for (let a = 0; a < 3; a++) this.p[k + a] = cam[a] + (Math.random() - .5) * HAND_BOX[a]; this.size(i); }

  /** Projects, sorts far to near and uploads. */
  upload(S) {
    const { p, v, r, glow, wobA, wobP, kind, sp, key, order, data, hue } = this, { pos: c, m } = S.cam, ts = S.ts, K = S.K, hw = S.w / 2, hh = S.h / 2;
    let n = 0;
    for (let i = 0; i < this.N; i++) {
      this.sx[i] = 1e6; if (r[i] <= 0) continue;
      const k = i * 3, x = p[k] - c[0], y = p[k + 1] - c[1], z = p[k + 2] - c[2], d = -(x * m[6] + y * m[7] + z * m[8]);
      if (d < .04 || p[k + 1] < .005) continue;
      const X = (x * m[0] + y * m[1] + z * m[2]) / d * K, Y = (x * m[3] + y * m[4] + z * m[5]) / d * K, e = 60 + r[i] / d * K + (S.streaky ? 400 : 0);
      if (X > hw + e || X < -hw - e || Y > hh + e || Y < -hh - e) continue;
      this.sx[i] = X; this.sy[i] = Y; key[i] = d; order[n++] = i;
    }
    const list = this.sorted(n);
    let j = 0;
    for (let q = 0; q < n; q++) {
      const i = list[q], k = i * 3; let fall = ts;
      if (S.wave >= 0 && S.wave - Math.hypot(p[k] - BELL[0], p[k + 1] - BELL[1], p[k + 2] - BELL[2]) / WAVE > 0) fall = 1;
      data[j++] = p[k]; data[j++] = p[k + 1]; data[j++] = p[k + 2]; data[j++] = r[i];
      data[j++] = v[k] * .35; data[j++] = v[k + 1] * .35 - sp[i] * fall; data[j++] = v[k + 2] * .35; data[j++] = glow[i];
      data[j++] = wobA[i]; data[j++] = Math.sin(wobP[i]); data[j++] = hue[i]; data[j++] = kind[i] === 1 || kind[i] === 3 ? 1 : 0; // the words are never cleared out of their own way
    }
    this.count = n; if (n) this.buf.update(data, j);
  }

  /** Counting sort on 1/depth: near drops need the precision. */
  sorted(n) {
    const B = 1024, c = this.bins ||= new Uint32Array(B + 1), out = this.out ||= new Uint32Array(this.N), { key, order } = this;
    c.fill(0); const b = i => Math.min(B - 1, B * .06 / (key[i] + .02) | 0);
    for (let q = 0; q < n; q++) c[b(order[q]) + 1]++;
    for (let i = 0; i < B; i++) c[i + 1] += c[i];
    for (let q = 0; q < n; q++) out[c[b(order[q])]++] = order[q];
    return out;
  }

  draw(U, S) {
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const many = S.quality;
    this.pCloud.use(U, { uBox: [110, 44, 110], uInner: [15, 10, 15], uSize: S.wave >= 0 ? [.018, .046] : [.010, .030], uMinPx: .75, uMany: many, uGain: 1 }); this.far.v.draw(this.far.n);
    this.pSplash.use(U, { uMany: many, uGain: 1 }); this.splash.v.draw(this.splash.n);
    this.pCloud.use(U, { uBox: [10, 7, 10], uInner: HAND_BOX, uSize: [.0024, .0075], uMinPx: .7, uMany: many, uGain: 1 }); this.near.v.draw(this.near.n);
    if (this.count) { this.pHand.use(U, { uGain: 1 }); this.buf.draw(this.count); }
    gl.disable(gl.BLEND);
  }
}
