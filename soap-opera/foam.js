// The audience. Every bubble shows two reflections of the room, one the right way up and one not, and in each of them a very small soprano.
import { gl, program, target, mesh, full, FULL, QUAD, M, rng, mix, smooth } from './gl.js';
import { FILM } from './film.js';
import { SOFT, CANDLES, WATER, insideBath, grid } from './set.js';

const wave = (x, z) => Math.sin(x * 1.7 + 1) * Math.sin(z * 1.3) * .5 + Math.sin(x * 3.1 - z * 2.3) * .3 + Math.sin(z * 4.1 + x * .7) * .2;
/** Height of the foam. The stalls are raked. */
const bed = (x, z) => -.3 + .38 * smooth(1.6, 8.5, z) + wave(x, z) * .06 + .3 * smooth(1.9, 3.3, Math.abs(x)) * smooth(-.5, 2.5, z) + .12 * smooth(1.3, 3, Math.abs(x)) - .1 * smooth(.5, -1.8, z) + .13 * Math.exp(-(((Math.hypot(x * .85, z + 1.52) - 2.95) / .3) ** 2));
const onStage = (x, z, m) => { const dz = z + 1.52, f = Math.atan2(x, dz); return Math.abs(f) < 1.7 && Math.hypot(x, dz) < 2.88 * Math.max(.1, Math.cos(.75 * Math.min(1.5, Math.abs(f)))) ** 1.1 + m; };

const COVER = `
uniform float uCover, uFillR; uniform sampler2D uFoamNoise;
// How much foam is left at a point: worn away in lace, or spreading from the taps.
float cover(vec2 p){ float n=texture(uFoamNoise,p*.09).x*.55+texture(uFoamNoise,p*.31).z*.45; return min(uCover*1.5-n, (uFillR-length(p-vec2(0.,-2.))+n*2.)*.5+.0); }`;

const BED_VS = `
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 t; uniform mat4 uVP; uniform float uTime, uVoice, uSink; out vec3 P,N; out float C;
${COVER}
void main(){ C=cover(p.xz); P=p; float k=smoothstep(-.02,.42,C); P.y=${WATER.toFixed(2)}-.01+.05*sqrt(k)+(p.y-(${WATER.toFixed(2)}))*k*(1.-.97*uSink); P.y+=.006*sin(uTime*1.2+p.x*2.+p.z*3.)+uVoice*.004*sin(uTime*34.+p.z*9.); N=normalize(mix(vec3(0.,1.,0.),n,smoothstep(0.,.4,C)*(1.-uSink))); gl_Position=uVP*vec4(P,1.); }`;
// Lather, baked once as a tile of 16 by 16 cells: brightness, tilt of the film, and a glint on some.
const LATHER = `in vec2 uv; out vec4 o;
vec2 h2(vec2 p){ p=mod(p,16.); return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
void main(){
  vec2 x=uv*16., g=floor(x), f=x-g, c=vec2(0.); float a=9.,b=9.,id=0.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 k=vec2(i,j), h=h2(g+k), e=k+.1+.8*h-f; float d=dot(e,e); if(d<a){ b=a; a=d; c=e; id=h.x; } else if(d<b) b=d; }
  vec2 s=c+vec2(.16,-.2); o=vec4(.8+.26*smoothstep(.22,.0,sqrt(b)-sqrt(a))+.2*(id-.5),-c,exp(-dot(s,s)*90.)*step(.35,id));
}`;
const BED_FS = `
${SOFT}
uniform sampler2D uNoise, uLather; uniform vec3 uTintGlow; in vec3 P,N; in float C; out vec4 o;
void main(){
  vec2 q=P.xz+vec2(P.y*.7,P.y*.4); vec4 a=texture(uLather,q*.4375), b=texture(uLather,q*1.0625+.25), c=texture(uLather,q*2.5625+.56);
  float l=a.x*b.x*c.x*1.08; if(C+(l-.9)*.12<.02) discard;
  vec2 t=a.yz*.32+b.yz*.28+c.yz*.22; vec3 d=soft(P,normalize(N+vec3(t.x,0.,t.y)),.6);
  float low=texture(uNoise,P.xz*.23).y; vec3 light=d*3.7+vec3(.075,.08,.105)*(.35+uDusk);
  o=vec4(vec3(1.,.985,.97)*light*l*(.72+.5*low)+(a.w+b.w*.7+c.w*.4)*(d*4.+DUSK*uDusk*.8)+uTintGlow*exp(-dot(P.xz,P.xz)*.16)*l*3.,1.);
}`;

const VS = `
layout(location=0) in vec2 c; layout(location=1) in vec4 p; layout(location=2) in vec4 a; // seed, popped at, born at, kicked at (-99: placed by hand, does not sink)
uniform mat4 uVP; uniform vec3 uEye; uniform float uTime, uVoice, uFocus, uBlur, uPixel, uBeat, uSink; uniform vec4 uL[${CANDLES.length}];
out vec2 q; out vec3 X,Y,Z,C; out vec4 k; out vec3 lit;
void main(){
  float s=a.x, pop=a.y>0.?(uTime-a.y)/.26:0., born=clamp((uTime-a.z)*1.6,0.,1.); born=born<=0.?0.:1.+exp(-born*5.)*sin(born*14.-1.57);
  if(pop>1.||born<=0.||p.w<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; }
  float jolt=exp(-max(0.,uTime-a.w)*5.)*step(0.,uTime-a.w)*sin((uTime-a.w)*38.);
  vec3 w=p.xyz; if(a.w>-50.) w.y=mix(w.y,${WATER.toFixed(2)}+p.w*.8,uSink); // as the foam goes down they come down with it
  float r=p.w*born*(1.+.03*sin(uTime*1.7+s*50.)+uVoice*.035*sin(uTime*41.+s*90.)+jolt*.12);
  w+=vec3(sin(uTime*.7+s*60.)*.05+uBeat*sin(s*30.)*.05,sin(uTime*1.1+s*77.)*.05+uBeat*.12,cos(uTime*.6+s*41.)*.04)*p.w*2.;
  C=w; Z=uEye-w; float dist=length(Z); Z/=dist; X=normalize(cross(vec3(0.,1.,0.),Z)); Y=cross(Z,X);
  float coc=uBlur*max(0.,abs(dist-uFocus)/uFocus-.12)*(dist<uFocus?.13:.05); r*=1.+pop*.35;
  k=vec4(r,coc/r,pop,s); float R=r+coc+uPixel*dist; q=c*R/r;
  lit=vec3(0.); for(int i=0;i<${CANDLES.length};i++){ vec3 L=uL[i].xyz-w; lit+=uL[i].w/(dot(L,L)+.12)*vec3(1.,.53,.2)*.16; }
  gl_Position=uVP*vec4(w+(X*c.x+Y*c.y)*R+Z*r*.3,1.);
}`;
const FS = `
${FILM}
uniform sampler2D uDiva; uniform float uTime, uGain, uPixel, uThin; uniform vec3 uTintGlow; in vec2 q; in vec3 X,Y,Z,C; in vec4 k; in vec3 lit; out vec4 o;
vec3 room(vec3 P, vec3 R, float lod){
  vec3 e=textureLod(uEnv,R,lod).rgb;
  if(R.z<-.02){ vec3 h=P-R*(P.z/R.z); vec2 u=vec2(h.x/3.2+.5,(h.y+.12)/2.4); vec2 m=smoothstep(0.,.06,u)*smoothstep(1.,.94,u); e+=textureLod(uDiva,u,lod).rgb*m.x*m.y*5.; }
  return e;
}
void main(){
  float d=length(q), b=k.y+.012; float a=smoothstep(1.+b,1.-b,d); if(a<=0.) discard;
  float x=min(d/(1.+k.y*.5),.995); vec2 m=q/max(d,1e-4)*x; float z=sqrt(1.-x*x); vec3 V=Z;
  vec3 N=X*m.x+Y*m.y+Z*z, B=-(X*m.x+Y*m.y-Z*z); // the back wall, seen from inside, is a concave mirror
  float lod=clamp(1.2+log2(1.+k.y*14.),0.,6.), s=k.w;
  vec4 n1=texture(uNoise,vec2(s*7.,s*3.)+m*.13+vec2(uTime*.006,-uTime*.004));
  float base=mix(180.,760.,fract(s*13.7))*uThin;
  float h1=base*(1.05-.62*N.y)*(1.+(n1.y-.5)*1.3), h2=base*(1.05+.62*B.y)*(1.+(n1.z-.5)*1.3);
  vec3 c=film(h1,z)*room(C,reflect(-V,N),lod)+film(h2,z)*room(C,reflect(-V,B),lod+.6);
  float rim=pow(x,9.); c=c*uGain+(lit*.06+uTintGlow*.06)*rim*(.6+.8*n1.z)+lit*.012;
  if(k.z>0.){ float an=atan(q.y,q.x), t=texture(uNoise,vec2(an*1.1,s*9.)).w; c=(c*.4+lit*.5+.12)*smoothstep(.82,.97,x)*step(.35+k.z*.4,t)*(1.-k.z)*2.; }
  o=vec4(c*a/(1.+k.y*k.y*.6),1.);
}`;

export class Foam {
  constructor(noise) {
    this.noise = noise; const r = rng(29), cell = .3, map = new Map(), list = [];
    const key = (x, z) => Math.floor(x / cell) * 4096 + Math.floor(z / cell);
    const fits = (x, z, R) => {
      const n = Math.ceil((R + .3) / cell);
      for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const b of map.get(key(x + i * cell, z + j * cell)) ?? []) if ((b[0] - x) ** 2 + (b[2] - z) ** 2 < ((b[3] + R) * .86) ** 2) return false;
      return true;
    };
    for (let i = 0, N = 52000; i < N; i++) {
      const R = .038 + .2 * (1 - i / N) ** 5, x = (r() - .5) * 6.6, z = -2.3 + 13.2 * r() ** 1.15;
      if (!insideBath(x, z, -.04 - R * .8) || onStage(x, z, R * .5 + .02) || CANDLES.some(c => c[4] && Math.hypot(c[0] - x, c[1] - z) < .2 + R) || !fits(x, z, R)) continue;
      const b = [x, bed(x, z) + R * mix(.5, .95, r()), z, R]; list.push(b); const k = key(x, z); map.has(k) ? map.get(k).push(b) : map.set(k, [b]);
    }
    this.n = list.length; this.data = new Float32Array((this.n + 24) * 8); this.home = list;
    list.forEach((b, i) => this.data.set([...b, r(), -1, -9, -9], i * 8));
    this.mesh = mesh(this.data, [4, 4], { dynamic: true, per: 1, corners: QUAD });
    this.program = program('bubbles', VS, FS); this.bedP = program('bed', BED_VS, BED_FS);
    const out = []; grid(out, 84, 170, (u, v) => { const x = mix(-3.45, 3.45, u), z = mix(-2.5, 11.4, v); return [x, bed(x, z), z]; }, () => [0, 0, 0]);
    this.bed = mesh(new Float32Array(out), [3, 3, 3]);
    this.lather = target(512, 512, 'rgba16', { wrapS: gl.REPEAT, wrapT: gl.REPEAT, mips: true });
    const bake = program('lather', FULL, LATHER); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); this.lather.bind(); bake.use(); full(); this.lather.mip();
    this.alive = this.n; this.last = -1; this.cover = 1; this.fillR = 99; this.recent = [];
  }
  get programs() { return [this.program, this.bedP]; }

  get sink() { return 1 - smooth(.25, .95, this.cover); }
  pos(i) { const o = i * 8, d = this.data, r = d[o + 3]; return [d[o], d[o + 7] > -50 ? mix(d[o + 1], WATER + r * .8, this.sink) : d[o + 1], d[o + 2], r]; }
  living(i) { return this.data[i * 8 + 5] < 0 && this.data[i * 8 + 3] > 0; }
  pop(i, t) { if (i < 0 || !this.living(i)) return false; this.data[i * 8 + 5] = t; this.alive--; if (this.recent.push(i) > 40) this.recent.shift(); return true; }
  kick(i, t) { this.data[i * 8 + 7] = t; }

  /** The bubble under a point on the screen, in clip space. */
  pick(vp, x, y, aspect, slack = 1.1) {
    let best = -1, near = 1e9;
    for (let i = 0; i < this.n; i++) { if (!this.living(i)) continue; const p = this.pos(i), c = M.apply(vp, p); if (c[2] < .3) continue; const r = p[3] * vp[5] / c[2] * slack, dx = (c[0] - x) * aspect, dy = c[1] - y; if (dx * dx + dy * dy < r * r && c[2] < near) { near = c[2]; best = i; } }
    return best;
  }
  /** Applause is catching: most bubbles go next to one that has just gone. */
  clap(t, keep) {
    for (let k = 0; k < 8; k++) {
      let i = Math.random() * this.n | 0;
      if (this.recent.length && Math.random() < .7) { const [x, , z] = this.pos(this.recent[Math.random() * this.recent.length | 0]); let bd = 1e9; for (let m = 0; m < 24; m++) { const j = Math.random() * this.n | 0; if (!this.living(j)) continue; const p = this.pos(j), d = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d < bd) { bd = d; i = j; } } }
      if (i !== keep && this.pop(i, t)) return i;
    }
    return -1;
  }
  /** Somebody has to stay: a large one, near the middle, not far from the stage. */
  chooseLast() {
    let best = 0, score = -1e9;
    for (let i = 0; i < this.n; i++) { if (!this.living(i)) continue; const p = this.pos(i), s = Math.min(p[3], .17) * 14 - Math.abs(p[0] - .5) * 1.3 - Math.abs(p[2] - 3.1); if (s > score) { score = s; best = i; } }
    return this.last = best;
  }
  move(i, p) { this.data.set(p, i * 8); this.data[i * 8 + 7] = -99; }
  hide(i) { this.data[i * 8 + 3] = 0; }
  /** Fresh foam, spreading from the taps. */
  refill(t, speed) { this.home.forEach((b, i) => { this.data.set(b, i * 8); this.data[i * 8 + 5] = -1; this.data[i * 8 + 7] = -9; this.data[i * 8 + 6] = t + .8 + Math.hypot(b[0], b[2] + 2) / speed + Math.random() * .5; }); this.alive = this.n; this.recent.length = 0; }

  /** `pearls` are the soprano's own bubbles: necklace, tiara, ear drops. */
  upload(pearls) { const d = this.data; pearls.forEach((p, i) => d.set([...p, .13 + i * .071 % 1, -1, -9, -99], (this.n + i) * 8)); this.total = this.n + pearls.length; this.mesh.set(d); }

  drawBed(common, u) { gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); this.bedP.use(common, u, { uCover: this.cover, uSink: this.sink, uFillR: this.fillR, uFoamNoise: this.noise, uLather: this.lather }); this.bed.draw(); }
  draw(common, u) {
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    this.program.use(common, u, { uSink: this.sink }); this.mesh.instances(this.total ?? this.n); gl.depthMask(true); gl.disable(gl.BLEND);
  }
}
