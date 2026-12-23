// The big drop. A wobbling body of water, ray-marched: in through the front, across, out through the back, and then
// whatever that bent ray would have seen in the match.
import { gl, program } from './gl.js';
import { COMMON } from './world.js';
import { LENS_GLSL } from './match.js';
import { BOW_GLSL } from './bow.js';

const VS = `uniform vec4 uRect; void main(){ vec2 k=vec2(float(gl_VertexID&1),float(gl_VertexID>>1)); gl_Position=vec4(mix(uRect.xy,uRect.zw,k),0.,1.); }`;
const FS = `
out vec4 o; uniform vec3 uCam; uniform mat3 uCamM; uniform vec2 uTan, uRes; uniform vec4 uG, uMode[4], uSat[8]; uniform vec3 uRt, uU, uF; uniform sampler2D tLens, tStorm; uniform float uSub, uBolt, uGlow, uBowAmt, uCalm; uniform vec3 uBoltDir; uniform vec4 uHole;
${COMMON}${LENS_GLSL}${BOW_GLSL}
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float body(vec3 p){ float r=length(p); vec3 n=p/max(r,1e-4); float s=0.;
  float x=dot(n,uMode[0].xyz); s+=uMode[0].w*(1.5*x*x-.5); x=dot(n,uMode[1].xyz); s+=uMode[1].w*(2.5*x*x*x-1.5*x); x=dot(n,uMode[2].xyz); s+=uMode[2].w*(1.5*x*x-.5); x=dot(n,uMode[3].xyz); float x2=x*x; s+=uMode[3].w*(4.375*x2*x2-3.75*x2+.375);
  float d=(r-1.-s)*.86; for(int i=0;i<8;i++) if(uSat[i].w>0.) d=smin(d,length(p-uSat[i].xyz)-uSat[i].w,.16); return d; }
vec3 nrm(vec3 p){ vec2 k=vec2(1,-1); float e=.004; return normalize(k.xyy*body(p+k.xyy*e)+k.yyx*body(p+k.yyx*e)+k.yxy*body(p+k.yxy*e)+k.xxx*body(p+k.xxx*e)); }
// Measured against the ray that went in, not against the drop. From this close a true ball lens would show you one blade of grass.
vec3 aR,aU,aF;
vec3 lens(vec3 d,float s){ vec3 l=vec3(dot(d,aR),dot(d,aU),dot(d,aF)); float th=acos(clamp(l.z,-1.,1.))*s; float b=undev(min(th,1.4454))*.992; vec2 q=l.xy/max(length(l.xy),1e-5)*b; vec3 c=textureLod(tLens,(q*.5+.5)*uSub,0.).rgb; return c*mix(1.,.45,smoothstep(1.4,2.2,th)); }
void main(){
  vec2 ndc=gl_FragCoord.xy/uRes*2.-1.; vec3 rd=normalize(uCamM*vec3(ndc*uTan,-1.)), ro=(uCam-uG.xyz)/uG.w; float pix=uTan.y*2./uRes.y;
  float hole=1., lip=0.; if(uHole.z>0.){ vec2 h=(ndc-uHole.xy)*vec2(uTan.x/uTan.y,1.); float a=atan(h.y,h.x), r=length(h); float R=uHole.z*(1.+.10*sin(a*7.+uHole.w)*sin(a*3.-uHole.w*.6)+.05*sin(a*17.+2.)); hole=smoothstep(R-.012,R+.012,r); lip=exp(-max(r-R,0.)*9.)*hole; if(hole<=0.) discard; rd=normalize(rd+uCamM*vec3(h/max(r,1e-3)*lip*.35,0.)); }
  aF=rd; aR=normalize(uRt-rd*dot(uRt,rd)); aU=cross(aR,aF);
  float b=dot(ro,rd), c=dot(ro,ro)-2.1; float disc=b*b-c; if(disc<0.) discard; float t=max(0.,-b-sqrt(disc)), te=-b+sqrt(disc); float best=1e9, tb=t; bool hit=false;
  if(uCalm>.5){ float c1=dot(ro,ro)-1., h=b*b-c1; hit=h>0.; tb=t=hit?-b-sqrt(h):max(-b,.02); best=hit?0.:(sqrt(max(c1+1.-b*b,1.))-1.)/t; } // a settled drop is only a sphere
  else for(int i=0;i<40;i++){ float d=body(ro+rd*t); if(d/max(t,.02)<best){ best=d/max(t,.02); tb=t; } if(d<.0012){ hit=true; break; } t+=d; if(t>te) break; }
  float cov=hit?1.:sat(1.-best/(pix*1.6)); if(cov<=.01) discard; if(!hit) t=tb;
  vec3 p=ro+rd*t, n=uCalm>.5?normalize(p):nrm(p); float ci=sat(-dot(rd,n)); float ti=acos(ci), tt=asin(sin(ti)*.75); float rs=sin(ti-tt)/max(sin(ti+tt),1e-3), rp=rs*cos(ti+tt)/cos(ti-tt); float F=ci>.999?.02:.5*(rs*rs+rp*rp);
  vec3 d1=refract(rd,n,.75); vec3 q=p-n*.03; float s=0.; if(uCalm>.5) s=max(0.,-2.*dot(q,d1)); else for(int i=0;i<16;i++){ float d=-body(q+d1*s); if(d<.0025) break; s+=max(d,.004); if(s>3.) break; }
  vec3 e=q+d1*s, m=uCalm>.5?-normalize(e):-nrm(e); vec3 d2=refract(d1,m,1.3333); float tir=0.; if(dot(d2,d2)<.1){ d2=reflect(d1,m); tir=1.; }
  vec3 col=vec3(lens(d2,.994).r,lens(d2,1.).g,lens(d2,1.007).b)*(1.-F)*mix(1.,.6,tir)*1.12;
  float depth=length(e-p); col*=exp(-vec3(.10,.035,.02)*depth);
  vec3 r=reflect(rd,n); col+=textureLod(tStorm,panoUV(r),2.5).rgb*F*1.1+bowAt(r)*uBowAmt*F*.8;
  col+=vec3(1.,.72,.42)*(1.6*pow(sat(dot(r,SUN_A)),2600.)+.05*pow(sat(dot(r,SUN_A)),30.)); col+=vec3(.6,.72,1.)*uBolt*(2.2*pow(sat(dot(r,uBoltDir)),300.)+.7*F*pow(sat(dot(r,uBoltDir)),6.));
  col+=uGlow*vec3(.8,.9,1.)*(.06+.5*pow(1.-ci,3.)); col+=lip*vec3(1.1,1.2,1.35)*.8;
  o=vec4(col*cov*hole,cov*hole);
}`;

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export class Globe {
  constructor() {
    this.p = program('globe', VS, FS); this.pos = [0, 1.5, -.5]; this.R = 0; this.vol = 0; this.glow = 0; this.hole = [0, 0, 0, 0];
    this.mode = [0, 1, 2, 3].map(() => ({ ax: unit([Math.random() - .5, Math.random() - .5, Math.random() - .5]), a: 0, v: 0 }));
    this.freq = [5.2, 9.4, 6.1, 14.2]; this.sats = [];
  }
  reset() { this.R = this.vol = 0; this.sats.length = 0; this.hole = [0, 0, 0, 0]; for (const m of this.mode) m.a = m.v = 0; }
  /** A drop of radius r arrives from direction n (seen from the middle). */
  take(r, n, gain) {
    const was = this.R; this.vol += r ** 3 * gain; this.grow = this.vol ** (1 / 3); const k = Math.min(.5, r / Math.max(was, .01));
    const m = this.mode[Math.random() * 4 | 0]; m.ax = unit(m.ax.map((x, i) => x + (n[i] - x) * .5)); m.v += k * 1.3; this.glow = Math.min(1, this.glow + .10);
    this.sats.push({ n, r, t: 0 }); if (this.sats.length > 8) this.sats.shift();
  }
  poke(n, a) { const m = this.mode[0]; m.ax = unit(n); m.v += a; this.mode[3].v += a * .5; }
  step(dt, calm = 1.7) {
    if (this.vol > 0) this.R += (this.vol ** (1 / 3) - this.R) * Math.min(1, dt * 5);
    const heavy = .13 / Math.max(this.R, .03); // small drops ring faster
    this.mode.forEach((m, i) => { const w = this.freq[i] * heavy ** .75; m.v += (-w * w * m.a - calm * m.v) * dt; m.a = Math.max(-.13, Math.min(.13, m.a + m.v * dt)); });
    this.glow *= Math.exp(-dt * 2.2); for (const s of this.sats) s.t += dt * 3.2; while (this.sats.length && this.sats[0].t > 1) this.sats.shift();
  }
  /** Screen radius in pixels. */
  px(S) { const d = Math.hypot(...this.pos.map((x, i) => x - S.cam.pos[i])); return d > this.R * 1.02 ? this.R / Math.sqrt(d * d - this.R * this.R) * S.K : 1e4; }
  frame(S) { const F = unit(this.pos.map((x, i) => x - S.cam.pos[i])), Rt = unit(cross(F, [0, 1, 0])), U = cross(Rt, F); return { F, Rt, U }; }
  draw(Un, S, lens, sub) {
    if (this.R < .002) return;
    const { F, Rt, U } = this.frame(S), m = S.cam.m, c = this.pos.map((x, i) => x - S.cam.pos[i]), z = -(c[0] * m[6] + c[1] * m[7] + c[2] * m[8]); let rect = [-1, -1, 1, 1];
    if (z > this.R * 1.6) { const f = Un.uTan, x = (c[0] * m[0] + c[1] * m[1] + c[2] * m[2]) / z / f[0], y = (c[0] * m[3] + c[1] * m[4] + c[2] * m[5]) / z / f[1], r = this.R * 1.5 / Math.sqrt(z * z - this.R * this.R * 2.2); rect = [x - r / f[0], y - r / f[1], x + r / f[0], y + r / f[1]]; }
    const sat = new Float32Array(32); this.sats.forEach((s, i) => { const k = s.r / this.R, d = 1.06 - s.t * .5; sat.set([s.n[0] * d, s.n[1] * d, s.n[2] * d, Math.max(.001, k * (1 - s.t) + .02 * (1 - s.t))], i * 4); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.p.use(Un, { uRect: rect, uG: [...this.pos, this.R], uMode: new Float32Array(this.mode.flatMap(m => [...m.ax, m.a])), uSat: sat, uRt: Rt, uU: U, uF: F, tLens: lens, uSub: sub, uGlow: this.glow, uCalm: !this.sats.length && this.mode.every(m => Math.abs(m.a) + Math.abs(m.v) * .1 < .0025) ? 1 : 0, uHole: this.hole });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND);
  }
}
