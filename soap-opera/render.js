// Puts one frame together: film, room, foam, water, steam, bloom.
import { gl, canvas, program, target, cube, mesh, full, FULL, M, V, rng } from './gl.js';
import { Diva } from './diva.js';
import { House, LIGHTS, WATER } from './set.js';
import { Foam } from './foam.js';

const GLOW = `
uniform sampler2D uDepth, uNoise; uniform vec4 uL[${LIGHTS}]; uniform mat4 uInv; uniform vec3 uEye; uniform float uTime, uSteam, uDusk; in vec2 uv; out vec4 o;
// Light scattered by steam on the way to each surface: closed form for a point light in thin fog.
void main(){
  float z=texture(uDepth,uv).x; vec4 h=uInv*vec4(uv*2.-1.,z*2.-1.,1.); vec3 P=h.xyz/h.w, d=P-uEye; float D=length(d); d/=D; float sum=0.;
  for(int i=0;i<${LIGHTS};i++){ vec3 L=uL[i].xyz-uEye; float b=dot(L,d), c=sqrt(max(1e-4,dot(L,L)-b*b)+.012); sum+=uL[i].w*(atan((D-b)/c)+atan(b/c))/c; }
  vec3 mid=uEye+d*min(D,6.5); float n=texture(uNoise,mid.xy*.11+vec2(uTime*.004,-uTime*.012)).x*.6+texture(uNoise,mid.xy*.23+vec2(-uTime*.007,-uTime*.021)).y*.5;
  float low=exp(-max(0.,mid.y+.1)*.55); vec3 c=vec3(1.,.5,.2)*sum*.0026*(.35+n*1.5)*uSteam;
  c+=vec3(.2,.27,.5)*uDusk*.028*uSteam*n*n*(.4+low*1.5)*min(D/7.,1.4); o=vec4(c,1.);
}`;
const DOWN = `uniform sampler2D uA; uniform float uCut; in vec2 uv; out vec4 o; void main(){ vec2 h=.5/vec2(textureSize(uA,0)); vec3 c=texture(uA,uv).rgb*4.;
  c+=texture(uA,uv+h*vec2(-2.,-2.)).rgb+texture(uA,uv+h*vec2(2.,-2.)).rgb+texture(uA,uv+h*vec2(-2.,2.)).rgb+texture(uA,uv+h*2.).rgb; c/=8.; if(uCut>0.){ float l=max(c.r,max(c.g,c.b)); c*=min(1.,l/uCut); c=min(c,vec3(24.)); } o=vec4(c,1.); }`;
const UP = `uniform sampler2D uA; uniform float uK; in vec2 uv; out vec4 o; void main(){ vec2 h=.5/vec2(textureSize(uA,0)); vec3 c=texture(uA,uv+h*vec2(-2.,0.)).rgb+texture(uA,uv+h*vec2(2.,0.)).rgb+texture(uA,uv+h*vec2(0.,2.)).rgb+texture(uA,uv+h*vec2(0.,-2.)).rgb;
  c+=2.*(texture(uA,uv+h).rgb+texture(uA,uv-h).rgb+texture(uA,uv+h*vec2(1.,-1.)).rgb+texture(uA,uv+h*vec2(-1.,1.)).rgb); o=vec4(c/12.*uK,1.); }`;
const FINAL = `
uniform sampler2D uA, uBloom, uGlow; uniform float uTime, uFade, uExposure, uAsp; in vec2 uv; out vec4 o;
float lum(vec3 c){ return dot(c,vec3(.3,.59,.11))/(1.+dot(c,vec3(.3,.59,.11))); }
vec3 tone(vec3 x){ x*=uExposure; float l=dot(x,vec3(.2126,.7152,.0722)); vec3 a=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); float k=clamp((l*(2.51*l+.03))/(l*(2.43*l+.59)+.14),0.,1.); vec3 b=x/max(l,1e-4)*k; return mix(a,min(b,vec3(1.)),.25); }
void main(){
  vec2 px=1./vec2(textureSize(uA,0)); vec3 m=texture(uA,uv).rgb, a=texture(uA,uv+px*vec2(-.5,-.5)).rgb, b=texture(uA,uv+px*vec2(.5,-.5)).rgb, c=texture(uA,uv+px*vec2(-.5,.5)).rgb, d=texture(uA,uv+px*vec2(.5,.5)).rgb;
  float lm=lum(m), la=lum(a), lb=lum(b), lc=lum(c), ld=lum(d), lo=min(lm,min(min(la,lb),min(lc,ld))), hi=max(lm,max(max(la,lb),max(lc,ld)));
  if(hi-lo>.06){ vec2 g=vec2(-((la+lb)-(lc+ld)),(la+lc)-(lb+ld)); g=clamp(g/(min(abs(g.x),abs(g.y))+.015),-4.,4.)*px; m=.5*(texture(uA,uv-g*.17).rgb+texture(uA,uv+g*.17).rgb); }
  vec3 x=m+texture(uGlow,uv).rgb+texture(uBloom,uv).rgb*.11; vec2 q=(uv-.5)*vec2(uAsp>1.?1.:uAsp,uAsp>1.?1.:1.); x*=exp(-dot(q,q)*1.9);
  x=pow(tone(x),vec3(1./2.2)); float n=fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453); o=vec4((x+(n-.5)*.018)*uFade,1.);
}`;
const DROPS_VS = `layout(location=0) in vec4 a; uniform sampler2D uPos; uniform mat4 uVP; uniform vec3 uEye; uniform float uBurstAge, uSpeed, uH; out float f; out vec3 dir;
void main(){ vec4 p=texture(uPos,a.xy); vec3 n=normalize(p.xyz-vec3(0.,p.y+.1,-.1)); float t=uBurstAge-(a.y+.12)/uSpeed-a.z*.03; f=1.-t/(.7+a.w*.9);
  if(t<0.||f<=0.){ gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=0.; return; } float k=(1.-exp(-t*3.))/3.; vec3 w=p.xyz+n*k*(.35+a.z*1.3)+vec3(sin(a.w*40.),1.1*a.w-.1,cos(a.w*51.))*k*.7-vec3(0.,1.1*t*t,0.);
  gl_Position=uVP*vec4(w,1.); dir=reflect(normalize(w-uEye),normalize(n+vec3(sin(t*30.+a.w*9.),cos(t*23.),0.)*.6)); gl_PointSize=max(1.2,(.004+.009*a.w*a.w)*uVP[1][1]*uH/gl_Position.w); }`;
const DROPS_FS = `uniform samplerCube uEnv; in float f; in vec3 dir; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.) discard; o=vec4((textureLod(uEnv,dir,1.).rgb*.8+.12)*(1.5-d)*min(1.,f*2.5),1.); }`;
const STREAM_VS = `layout(location=0) in vec2 c; uniform mat4 uVP; uniform vec3 uEye, uFrom; uniform float uLen, uRun; out vec2 q; void main(){ float h=c.y*.5+.5; vec3 z=normalize(uEye-uFrom), x=normalize(cross(vec3(0.,1.,0.),z)); q=vec2(c.x,h); gl_Position=uVP*vec4(uFrom+x*c.x*mix(.034,.06,h)-vec3(0.,h*uLen*min(1.,uRun*3.),0.),1.); }`;
const STREAM_FS = `uniform sampler2D uNoise; uniform samplerCube uEnv; uniform float uTime, uRun; in vec2 q; out vec4 o; void main(){ float n=texture(uNoise,vec2(q.x*.18,q.y*.22-uTime*1.3)).z, e=1.-q.x*q.x; vec3 R=normalize(vec3(q.x*1.5+(n-.5)*2.,n-.5,1.)); o=vec4((textureLod(uEnv,R,2.).rgb*.34+vec3(.05,.04,.03))*(.2+pow(1.-e,2.)+smoothstep(.55,.75,n))*smoothstep(0.,.25,e)*min(1.,uRun*2.),1.); }`;

export class Render {
  constructor() {
    this.diva = new Diva(); const { noise } = this.diva.film;
    this.house = new House(noise); this.foam = new Foam(noise); this.noise = noise;
    this.env = cube(256); this.black = cube(1); this.black.render([0, 0, 0], () => { gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); });
    this.divaTex = target(256, 256, 'rgb11', { mips: true, depth: true });
    this.glowP = program('glow', FULL, GLOW); this.down = program('down', FULL, DOWN); this.up = program('up', FULL, UP); this.final = program('final', FULL, FINAL);
    this.drops = program('drops', DROPS_VS, DROPS_FS); this.stream = program('stream', STREAM_VS, STREAM_FS);
    const r = rng(3); this.dropMesh = mesh(Float32Array.from({ length: 6000 * 4 }, (_, i) => i % 4 === 1 ? Math.sqrt(r()) : r()), [4]);
    this.quad = mesh(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), [2]); this.scale = 1; this.tick = 0; this.baked = '';
  }
  get programs() { return [...this.diva.programs, ...this.house.programs, ...this.foam.programs, this.glowP, this.down, this.up, this.final, this.drops, this.stream]; }
  resize(w, h) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); if (this.w === w && this.h === h) return;
    for (const t of [this.hdr, this.mirror, this.glow, ...(this.chain ?? [])]) t?.free();
    canvas.width = w; canvas.height = h; this.w = w; this.h = h;
    this.hdr = target(w, h, 'rgb11', { depth: true }); this.mirror = null;
    this.glow = target(Math.ceil(w / 5), Math.ceil(h / 5), 'rgb11'); this.chain = [];
    for (let i = 1, a = w, b = h; i <= 6 && b > 12; i++) { a = Math.ceil(a / 2); b = Math.ceil(b / 2); this.chain.push(target(a, b, 'rgb11')); }
  }

  /** What the room looks like from the stage, for everything that reflects it. */
  bake(s) {
    const { house, foam } = this;
    this.env.render([0, .85, .5], (vp, view) => {
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const c = { ...this.common(s, vp, [0, .85, .5]), uEnv: this.black, uPixel: .01 };
      house.draw(c, 1); if (foam.cover > .2) foam.drawBed(c, { uTintGlow: [0, 0, 0] }); house.drawFlames(c, 0);
    });
  }
  common(s, vp, eye) { return { uVP: vp, uEye: eye, uEnv: this.env, uNoise: this.noise, uTime: s.time, uL: this.house.lights, uDusk: s.dusk, uNight: s.night, uWet: 1, uVoice: s.voice, uPixel: 2 * Math.tan(s.fov / 2) / this.h, uClip: -99, uFloat: s.float ?? 0 }; }

  /** One step of the film's own weather. */
  pour(dt, s, gone = false) {
    const { diva } = this;
    diva.film.update(dt, { gone, time: s.time, hoops: diva.u, puff: diva.breath * .02 + s.voice * .012, voice: s.voice * 1.1, omega: 11 + s.pitch * 26, modes: 2 + s.pitch * 9, vp: this.vp, aspect: this.w / this.h, pointer: s.pointer, poke: s.poke, gravity: 5, stir: s.stir });
  }
  frame(dt, s) {
    const { diva, house, foam } = this, asp = this.w / this.h;
    s.float = -.22 * foam.sink; house.flicker(s.time, s.candles, s.gust, s.float);
    const view = M.look(s.eye, s.look, s.up), P = M.persp(s.fov, asp, .08, 60), vp = M.mul(P, view);
    this.vp = vp; this.view = view;
    const gone = s.burst > 1.4; // nothing left to draw
    this.pour(dt, s, gone);
    const key = [s.dusk.toFixed(1), s.night.toFixed(1), foam.cover.toFixed(1), Math.min(9, foam.fillR | 0), s.candles.toFixed(1)].join(); if (key !== this.baked) { this.baked = key; this.bake(s); }
    const look = { uH: s.thickness, uBurst: s.burst, uFill: s.fill, uGain: s.gain, uFlat: s.flat };

    // The soprano as the audience has her, for their bubbles.
    if (this.tick++ % 2 === 0) {
      const eye = [0, .9, 7], v = M.look(eye, [0, 1.08, 0]), c = { ...this.common(s, M.mul(M.persp(.345, 3.2 / 2.4, .1, 40), v), eye), uPixel: .0015 };
      this.divaTex.bind(); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); diva.drawWire(c); if (!gone) diva.film.draw(c, look, diva.parts); this.divaTex.mip();
    }
    const cam = this.common(s, vp, s.eye), water = foam.cover < .995 || foam.fillR < 20;
    if (water) {
      this.mirror ??= target(Math.ceil(this.w / 2), Math.ceil(this.h / 2), 'rgb11', { depth: true });
      const R = new Float32Array([1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1, 0, 0, 2 * WATER, 0, 1]), c = { ...cam, uVP: M.mul(vp, R), uEye: [s.eye[0], 2 * WATER - s.eye[1], s.eye[2]] };
      this.mirror.bind(); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      house.draw(c, 0, WATER); diva.drawWire(c); if (!gone) diva.film.draw(c, look, diva.parts); house.drawFlames(c, s.gust);
    }
    this.hdr.bind(); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    house.draw(cam);
    if (water) house.drawWater(cam, { uMirror: this.mirror, uView: [this.w, this.h], uRing: s.ring });
    if (foam.cover > .01) foam.drawBed(cam, { uTintGlow: s.tint });
    diva.drawWire(cam, undefined, s.wireGlow); if (!gone) diva.film.draw(cam, look, diva.parts);
    foam.draw(cam, { uLut: diva.film.lut, uDiva: this.divaTex, uFlat: 0, uFocus: s.focus, uBlur: s.blur, uBeat: s.beat, uGain: s.foamGain ?? 1.7, uThin: s.thin, uTintGlow: s.tint });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    if (s.burstAge > 0) { this.drops.use(cam, { uPos: diva.film.pos, uBurstAge: s.burstAge, uSpeed: s.burstSpeed, uH: this.h }); this.dropMesh.draw(gl.POINTS); }
    if (s.run > .01) for (const p of house.spouts) { this.stream.use(cam, { uFrom: V.add(p, [0, -.03, 0]), uLen: p[1] - WATER, uRun: s.run }); this.quad.draw(gl.TRIANGLE_STRIP); }
    gl.depthMask(true); house.drawFlames(cam, s.gust);

    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    this.glow.bind(); this.glowP.use(cam, { uDepth: this.hdr.depth, uInv: invert(vp), uSteam: s.steam }); full();
    let src = this.hdr; for (const [i, t] of this.chain.entries()) { t.bind(); this.down.use({ uA: src, uCut: i ? 0 : 1.1 }); full(); src = t; }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.chain.length - 2; i >= 0; i--) { this.chain[i].bind(); this.up.use({ uA: this.chain[i + 1], uK: 1 }); full(); }
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h);
    this.final.use({ uA: this.hdr, uBloom: this.chain[0], uGlow: this.glow, uTime: s.time, uFade: s.fade, uExposure: s.exposure, uAsp: asp }); full();
  }
}

function invert(m) {
  const a = Array.from(m), o = new Float32Array(16), [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = a;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  o.set([(a11 * b11 - a12 * b10 + a13 * b09) * d, (a02 * b10 - a01 * b11 - a03 * b09) * d, (a31 * b05 - a32 * b04 + a33 * b03) * d, (a22 * b04 - a21 * b05 - a23 * b03) * d, (a12 * b08 - a10 * b11 - a13 * b07) * d, (a00 * b11 - a02 * b08 + a03 * b07) * d, (a32 * b02 - a30 * b05 - a33 * b01) * d, (a20 * b05 - a22 * b02 + a23 * b01) * d, (a10 * b10 - a11 * b08 + a13 * b06) * d, (a01 * b08 - a00 * b10 - a03 * b06) * d, (a30 * b04 - a31 * b02 + a33 * b00) * d, (a21 * b02 - a20 * b04 - a23 * b00) * d, (a11 * b07 - a10 * b09 - a12 * b06) * d, (a00 * b09 - a01 * b07 + a02 * b06) * d, (a31 * b01 - a30 * b03 - a32 * b00) * d, (a20 * b03 - a21 * b01 + a22 * b00) * d]);
  return o;
}
