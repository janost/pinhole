// Air. A small velocity solver carries two things: the smell (its age and density, so its
// bands stay razor sharp however far they are stretched) and a warp map that drags the picture.
(() => {
const N_SRC = 6;
const VEL = BY.NOISE + `
in vec2 uv; out vec4 o;
uniform sampler2D uVel, uDye; uniform float uDt, uAsp, uTime, uDamp, uCurlUp;
uniform vec4 uSrc[${N_SRC}];   // position, target velocity
uniform float uSrcR[${N_SRC}];
uniform vec4 uNose;            // position, pull, reach
uniform vec4 uBlast;           // position, strength, reach
void main(){
  vec2 k = vec2(1./uAsp, 1.), p = uv*vec2(uAsp,1.);
  vec2 from = uv - texture(uVel,uv).xy*uDt*k, v = texture(uVel, from).xy;
  v *= step(0.,min(min(from.x,from.y),min(1.-from.x,1.-from.y)));
  v *= exp(-uDt*uDamp);
  // a restless night breeze, divergence free
  float e = .01; vec2 q = p*1.9+vec2(uTime*.05,-uTime*.035);
  float n = vnoise(q);
  v += vec2(vnoise(q+vec2(0.,e))-n, n-vnoise(q+vec2(e,0.)))/e*uDt*.012;
  // whatever moves fast also curls: this is what turns a plume into marbling
  q = p*8.5-vec2(uTime*.35,uTime*.22); e = .05; n = vnoise(q);
  v += vec2(vnoise(q+vec2(0.,e))-n, n-vnoise(q+vec2(e,0.)))/e*min(length(v),.9)*uDt*uCurlUp*smoothstep(.15,.6,texture(uDye,uv).y);
  for(int i=0;i<${N_SRC};i++){ if(uSrcR[i]<=0.) continue; vec2 d = (p-uSrc[i].xy)/uSrcR[i]; v = mix(v, uSrc[i].zw, exp(-dot(d,d))*min(1.,uDt*22.)); }
  vec2 d = uNose.xy-p; float l = length(d)+1e-4;
  v += d/l*uNose.z*uDt*exp(-pow(l/uNose.w,2.))*smoothstep(0.,.03,l);
  d = p-uBlast.xy; l = length(d)+1e-4;
  v += d/l*uBlast.z*exp(-pow(l/uBlast.w,2.))*(.6+.8*vnoise(vec2(atan(d.y,d.x)*4.,uTime*9.)));
  o = vec4(clamp(v,-6.,6.),0.,1.);
}`;
const CURL = `in vec2 uv; out vec4 o; uniform sampler2D uVel; uniform vec2 uPx;
void main(){ o = vec4(texture(uVel,uv+vec2(uPx.x,0.)).y-texture(uVel,uv-vec2(uPx.x,0.)).y-texture(uVel,uv+vec2(0.,uPx.y)).x+texture(uVel,uv-vec2(0.,uPx.y)).x,0.,0.,1.)*.5; }`;
const VORT = `in vec2 uv; out vec4 o; uniform sampler2D uVel, uCurl; uniform vec2 uPx; uniform float uDt, uEps;
void main(){ float l=texture(uCurl,uv-vec2(uPx.x,0.)).x,r=texture(uCurl,uv+vec2(uPx.x,0.)).x,b=texture(uCurl,uv-vec2(0.,uPx.y)).x,t=texture(uCurl,uv+vec2(0.,uPx.y)).x,c=texture(uCurl,uv).x;
 vec2 g=vec2(abs(t)-abs(b),abs(l)-abs(r)); g/=length(g)+1e-4;
 o=vec4(texture(uVel,uv).xy+g*c*uEps*uDt,0.,1.); }`;
const DIV = `in vec2 uv; out vec4 o; uniform sampler2D uVel; uniform vec2 uPx; uniform vec4 uBurst; uniform float uAsp;
void main(){ float b=length(uv*vec2(uAsp,1.)-uBurst.xy)/uBurst.w; o=vec4(-uBurst.z*uPx.y*exp(-b*b)+.5*(texture(uVel,uv+vec2(uPx.x,0.)).x-texture(uVel,uv-vec2(uPx.x,0.)).x+texture(uVel,uv+vec2(0.,uPx.y)).y-texture(uVel,uv-vec2(0.,uPx.y)).y),0.,0.,1.); }`;
const JAC = `in vec2 uv; out vec4 o; uniform sampler2D uP, uDiv; uniform vec2 uPx;
void main(){ o=vec4((texture(uP,uv+vec2(uPx.x,0.)).x+texture(uP,uv-vec2(uPx.x,0.)).x+texture(uP,uv+vec2(0.,uPx.y)).x+texture(uP,uv-vec2(0.,uPx.y)).x-texture(uDiv,uv).x)*.25,0.,0.,1.);
 vec2 e=min(uv,1.-uv)/uPx; o.x*=step(1.,min(e.x,e.y)); } // open sky: no pressure at the frame`;
const GRAD = `in vec2 uv; out vec4 o; uniform sampler2D uP, uVel; uniform vec2 uPx;
void main(){ o=vec4(texture(uVel,uv).xy-.5*vec2(texture(uP,uv+vec2(uPx.x,0.)).x-texture(uP,uv-vec2(uPx.x,0.)).x,texture(uP,uv+vec2(0.,uPx.y)).x-texture(uP,uv-vec2(0.,uPx.y)).x),0.,1.); }`;
// r = age in seconds times density, g = density: weighting the age keeps bands clean at the edges
const DYE = BY.NOISE + `in vec2 uv; out vec4 o; uniform sampler2D uVel, uDye; uniform float uDt, uAsp, uTime, uFade;
uniform vec4 uJet;  // position, radius, on
uniform vec2 uJetDir; uniform vec4 uNose; uniform float uGulp; uniform vec4 uFace; // disc, extra fade
uniform vec4 uBurst;
void main(){
  vec2 k = vec2(1./uAsp,1.), p = uv*vec2(uAsp,1.);
  vec2 v = texture(uVel,uv).xy; v = texture(uVel, uv-v*uDt*.5*k).xy;
  vec2 from = uv-v*uDt*k;
  vec4 c = texture(uDye, from);
  c *= step(0.,min(min(from.x,from.y),min(1.-from.x,1.-from.y))); // clean air blows in from outside
  float age = min(c.x/max(c.y,1e-4),38.)+uDt, den = c.y*exp(-uDt*(uFade*(1.+max(0.,age-9.)*.25) + uFace.w*smoothstep(1.,.80,length(p-uFace.xy)/uFace.z)*smoothstep(1.2,2.6,age)));
  vec2 d = p-uJet.xy; float s = dot(d,uJetDir), n = dot(d, vec2(-uJetDir.y,uJetDir.x));
  float r = length(vec2(s*1.3,n))/uJet.z;
  float w = smoothstep(1.,.72,r)*uJet.w;
  age = mix(age, .06*r*r + .05*vnoise(vec2(n/uJet.z*3.,uTime*3.)), w); den = mix(den, 1., w);
  if(uBurst.z>0.){ // nested shells of ink, torn into fingers
    vec2 q = p-uBurst.xy; float a = atan(q.y,q.x), l = length(q)/(uBurst.w*(.9+.9*vnoise(vec2(a*5.,uTime*2.))));
    float b = smoothstep(1.,.8,l);
    age = mix(age, .03*l*l+.05*vnoise(vec2(a*9.,3.)), b); den = mix(den, 1.15, b);
  }
  float g = length((p-uNose.xy)*vec2(1.,1.25));
  den *= 1.-uGulp*smoothstep(uNose.w, uNose.w*.35, g);
  o = vec4(min(age,38.)*den,den,0.,1.);
}`;
const WARP = `in vec2 uv; out vec4 o; uniform sampler2D uVel, uWarp; uniform float uDt, uAsp;
void main(){ vec2 k=vec2(1./uAsp,1.), v=texture(uVel,uv).xy; vec2 w=texture(uWarp,uv-v*uDt*k).xy; w=(w-v*uDt*.30)*exp(-uDt*1.35); o=vec4(clamp(w,-.6,.6),0.,1.); }`;

BY.Fluid = class {
  constructor(gl) {
    this.gl = gl;
    const P = f => BY.program(gl, BY.QUAD, f);
    this.p = { vel: P(VEL), curl: P(CURL), vort: P(VORT), div: P(DIV), jac: P(JAC), grad: P(GRAD), dye: P(DYE), warp: P(WARP) };
    this.src = new Float32Array(N_SRC * 4);
    this.srcR = new Float32Array(N_SRC);
    this.jet = [0, 0, .02, 0]; this.jetDir = [1, 0];
    this.nose = [0, 0, 0, .3]; this.gulp = 0; this.gulpR = .05;
    this.blast = [0, 0, 0, .5];
    this.face = [0, 0, 1, 0];
    this.burst = [0, 0, 0, .1]; // a sneeze: position, volume, size
    this.fade = .05; this.damp = .32;
  }
  resize(asp, dyeH) {
    this.asp = asp;
    const gl = this.gl, h = asp < 1 ? 200 : 144, w = Math.round(h * asp), dh = Math.round(dyeH), dw = Math.round(dh * asp);
    if (this.vel) for (const t of [this.vel, this.prs, this.dye, this.warp, this.crl, this.dv]) t.free();
    this.vel = BY.pingpong(gl, w, h, 'rg16f'); this.prs = BY.pingpong(gl, w, h, 'r16f');
    this.warp = BY.pingpong(gl, w, h, 'rg16f'); this.dye = BY.pingpong(gl, dw, dh, BY.FINE);
    this.crl = BY.target(gl, w, h, 'r16f'); this.dv = BY.target(gl, w, h, 'r16f');
    this.px = [1 / w, 1 / h];
  }
  step(dt, time) {
    const { gl, p, vel, prs, dye, warp, crl, dv, px, asp } = this;
    BY.pass(gl, p.vel, { uVel: vel.read, uDye: dye.read, uDt: dt, uAsp: asp, uTime: time, uDamp: this.damp, uCurlUp: 2.4, uSrc: this.src, uSrcR: this.srcR, uNose: this.nose, uBlast: this.blast }, vel.write); vel.swap();
    BY.pass(gl, p.curl, { uVel: vel.read, uPx: px }, crl);
    BY.pass(gl, p.vort, { uVel: vel.read, uCurl: crl, uPx: px, uDt: dt, uEps: 10 }, vel.write); vel.swap();
    BY.pass(gl, p.div, { uVel: vel.read, uPx: px, uBurst: this.burst, uAsp: asp }, dv);
    const hot = this.burst[2] > 0;
    for (let i = 0; i < (hot ? 44 : 16); i++) { BY.pass(gl, p.jac, { uP: prs.read, uDiv: dv, uPx: px }, prs.write); prs.swap(); }
    BY.pass(gl, p.grad, { uP: prs.read, uVel: vel.read, uPx: px }, vel.write); vel.swap();
    BY.pass(gl, p.dye, { uVel: vel.read, uDye: dye.read, uDt: dt, uAsp: asp, uTime: time, uFade: this.fade, uJet: this.jet, uJetDir: this.jetDir, uNose: [this.nose[0], this.nose[1], 0, this.gulpR], uGulp: this.gulp, uFace: this.face, uBurst: this.burst }, dye.write); dye.swap();
    BY.pass(gl, p.warp, { uVel: vel.read, uWarp: warp.read, uDt: dt, uAsp: asp }, warp.write); warp.swap();
    this.blast[2] = 0;
  }
};
})();
