// The house: a roll-top bath, two brass taps, a scallop soap dish for a stage, green tiles, candles, a window behind you.
import { gl, program, mesh, QUAD, V, TAU, rng, mix, smooth } from './gl.js';

export const WATER = -.42;
const HW = 3.3, HL = 6.9, ZC = 4.5, SE = 2.5, WALL = -3.5;

/** Point on the bath's outline, pushed out by `o`; a = 0 is the right-hand side, a = -π/2 the tap end. */
const outline = (a, o = 0) => { const c = Math.cos(a), s = Math.sin(a), p = 2 / SE; return [Math.sign(c) * Math.abs(c) ** p * (HW + o), ZC + Math.sign(s) * Math.abs(s) ** p * (HL + o)]; };
export const insideBath = (x, z, o = 0) => (Math.abs(x) / (HW + o)) ** SE + (Math.abs(z - ZC) / (HL + o)) ** SE < 1;
const tapEnd = (x, o) => ZC - (HL + o) * (1 - (Math.abs(x) / (HW + o)) ** SE) ** (1 / SE);
const side = (z, o) => (HW + o) * (1 - (Math.abs(z - ZC) / (HL + o)) ** SE) ** (1 / SE);

// x, z, base height, wax height, kind (0 wax on the rim, 1 tealight afloat), strength
export const CANDLES = [
  [-2.62, tapEnd(2.62, .24), .4, .62, 0, 1], [-2.1, tapEnd(2.1, .24), .42, 1.02, 0, 1.1], [-1.66, tapEnd(1.66, .24), .42, .4, 0, .9],
  [1.64, tapEnd(1.64, .24), .42, .72, 0, 1], [2.12, tapEnd(2.12, .24), .42, .34, 0, .9], [2.6, tapEnd(2.6, .24), .4, 1.18, 0, 1.1],
  [-side(.4, .24), .4, .4, .5, 0, .9], [side(.75, .24), .75, .4, .8, 0, .9], [-side(3.3, .24), 3.3, .4, .9, 0, .9], [side(3.7, .24), 3.7, .4, .42, 0, .9],
  [-1.62, 1.2, -.22, .13, 1, .75], [-.66, 1.78, -.24, .13, 1, .75], [.66, 1.78, -.24, .13, 1, .75], [1.62, 1.2, -.22, .13, 1, .75],
];
export const LIGHTS = CANDLES.length;

const VS = `
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 t; uniform mat4 uVP; uniform float uFloat; out vec3 P,N,T;
void main(){ P=p; if(t.y<-90.) P.y+=uFloat; N=n; T=t; gl_Position=uVP*vec4(P,1.); }`;

export const LIGHTING = `
uniform vec4 uL[${LIGHTS}]; uniform float uDusk; uniform vec3 uEye;
const vec3 FLAME=vec3(1.,.6,.29), DUSK=vec3(.3,.42,.85);
// Diffuse in rgb of d, highlights in s. wrap softens the edge of the light for wax, foam and china.
void lights(vec3 P, vec3 N, vec3 Vw, float wrap, float gloss, out vec3 d, out vec3 s){
  float a=0., b=0.;
  for(int i=0;i<${LIGHTS};i++){ vec3 L=uL[i].xyz-P; float r2=dot(L,L), k=uL[i].w/(r2+.06); L*=inversesqrt(r2);
    float nl=dot(N,L); a+=k*max(0.,(nl+wrap)/(1.+wrap)); float h=max(0.,dot(N,normalize(L+Vw))); b+=k*pow(h,gloss)*step(0.,nl+wrap); }
  d=FLAME*a*.15; s=FLAME*b*(gloss+8.)*.008;
  vec3 W=normalize(vec3(0.,4.,14.5)-P); d+=DUSK*uDusk*max(0.,(dot(N,W)+wrap)/(1.+wrap))*.42; s+=DUSK*uDusk*pow(max(0.,dot(N,normalize(W+Vw))),gloss*.3)*.5;
}`;

/** The same light without highlights, for the lather, which covers most of the screen. */
export const SOFT = `
uniform vec4 uL[${LIGHTS}]; uniform float uDusk; uniform vec3 uEye;
const vec3 FLAME=vec3(1.,.6,.29), DUSK=vec3(.3,.42,.85);
vec3 soft(vec3 P, vec3 N, float wrap){
  float a=0.; for(int i=0;i<${LIGHTS};i++){ vec3 L=uL[i].xyz-P; float r2=dot(L,L); a+=uL[i].w/(r2+.06)*max(0.,(dot(N,L)*inversesqrt(r2)+wrap)/(1.+wrap)); }
  return FLAME*a*.15+DUSK*uDusk*max(0.,(dot(N,normalize(vec3(0.,4.,14.5)-P))+wrap)/(1.+wrap))*.42;
}`;

const FS = `
${LIGHTING}
uniform samplerCube uEnv; uniform sampler2D uNoise; uniform float uBake, uWet, uClip, uNight; in vec3 P,N,T; out vec4 o;
float h21(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
vec3 soft(vec3 r){ vec3 e=(textureLod(uEnv,r,2.4).rgb+textureLod(uEnv,r,3.4).rgb+textureLod(uEnv,r,4.6).rgb*2.)*.25; return e/(1.+.55*max(e.r,max(e.g,e.b))); }
void main(){
  if(P.y<uClip) discard;
  vec3 n=normalize(N), v=normalize(uEye-P), col=vec3(0.), d, s; int m=int(T.z+.5);
  if(dot(n,v)<0.) n=-n;
  if(m==0){ // glazed tiles, half-bonded, each set a little crooked
    vec2 q=T.xy/vec2(1.08,.54); q.x+=.5*mod(floor(q.y),2.); vec2 id=floor(q), f=fract(q); float r=h21(id), r2=h21(id+7.3);
    vec2 e=min(f,1.-f)*vec2(1.08,.54); float edge=min(e.x,e.y), grout=smoothstep(.022,.012,edge);
    vec3 tx=normalize(abs(n.y)>.9?vec3(1.,0.,0.):cross(vec3(0.,1.,0.),n)), ty=cross(n,tx);
    vec2 bev=vec2(f.x<.5?-1.:1.,f.y<.5?-1.:1.)*vec2(smoothstep(.06,.015,e.x),smoothstep(.06,.015,e.y))*.55;
    vec4 nz=texture(uNoise,T.xy*.33); vec2 wob=(nz.zw-.5)*.09+(vec2(r,r2)-.5)*.05;
    vec4 dew=texture(uNoise,T.xy*2.1); wob+=(dew.wz-.5)*.22*smoothstep(.6,.72,dew.w)*uWet;
    vec3 nn=normalize(n+tx*(bev.x+wob.x)+ty*(bev.y+wob.y)); lights(P,nn,v,.0,190.,d,s);
    vec3 base=mix(vec3(.004,.075,.06),vec3(.01,.14,.085),r)*(.6+.8*nz.y);
    vec3 dg,sg; float F=.04+.5*pow(1.-max(0.,dot(nn,v)),5.);
    col=mix(base*(d*3.+DUSK*uDusk*.05)+s*.3,vec3(.035,.03,.026)*d,grout)+F*vec3(.7,1.,.9)*.42*textureLod(uEnv,reflect(-v,nn),2.5).rgb*(1.-grout)*(1.-uBake);
  } else if(m==1){ // hammered copper
    vec3 tx=normalize(cross(vec3(0.,1.,0.),n)+vec3(1e-4)), ty=cross(n,tx); vec2 q=T.xy*vec2(62.,17.), g=floor(q), f=fract(q)-.5-.24*(vec2(h21(g),h21(g+3.1))-.5); float hit=smoothstep(.62,.1,length(f));
    n=normalize(n+(tx*f.x+ty*f.y)*hit*.17); lights(P,n,v,.0,70.,d,s); vec3 b=mix(vec3(.95,.46,.27),vec3(.55,.3,.2),smoothstep(.35,.8,texture(uNoise,P.xz*.17+P.y*.2).y));
    col=b*(soft(reflect(-v,n))*(1.-uBake)*.62+d*.22+s*.8);
  } else if(m==2){ // brass
    lights(P,n,v,.0,60.,d,s); vec3 b=vec3(1.,.72,.36); col=b*(textureLod(uEnv,reflect(-v,n),1.6).rgb*(1.-uBake)*1.1+d*.16+s*.9);
  } else if(m==3){ // the shell: thin china, lit through
    lights(P,n,v,.55,130.,d,s); vec3 b=mix(vec3(1.,.66,.55),vec3(.98,.95,.9),smoothstep(.05,.6,T.x)); float g=.5+.5*cos(T.y); b*=mix(vec3(.8,.62,.55),vec3(1.),smoothstep(.0,.45,g));
    float F=.05+.5*pow(1.-max(0.,dot(n,v)),5.); vec3 pearl=.5+.5*cos(6.283*(dot(n,v)*1.3+T.x*.9+vec3(.0,.33,.67))); b*=mix(vec3(1.),.55+.8*pearl,.42*smoothstep(1.,.3,T.x)+.12); // mother-of-pearl, more of it near the hinge
    col=b*(d*1.25+DUSK*.3*uDusk)+s*.5+F*textureLod(uEnv,reflect(-v,n),2.).rgb*(1.-uBake);
  } else if(m==4){ // wax, glowing from inside near the wick
    lights(P,n,v,.6,30.,d,s); float k=exp(-T.x*3.6); col=vec3(.86,.77,.62)*d*.35+vec3(1.,.42,.12)*k*.8+vec3(1.,.72,.38)*k*k*.6+s*.1;
  } else if(m==5){ // the frosted window at dusk
    vec2 q=T.xy; vec2 pane=fract(q*vec2(3.,4.)); float bar=smoothstep(.0,.02,min(min(pane.x,1.-pane.x)*.6,min(pane.y,1.-pane.y)*.5)-.028);
    float n1=texture(uNoise,q*vec2(3.,4.)).a; vec3 sky=mix(vec3(1.35,.62,.42),vec3(.32,.42,1.05),smoothstep(.0,.6,q.y+n1*.12)); sky=mix(sky,vec3(.2,.27,.85),smoothstep(.5,1.,q.y));
    sky=mix(sky,mix(vec3(.24,.36,.62),vec3(.1,.17,.42),q.y)*.42,uNight); col=sky*bar*(1.+.35*(n1-.5))*4.2*uDusk+vec3(.01);
  } else if(m==6){ // ceiling: steam with all the candlelight in it. Only reflections ever see it.
    float c=texture(uNoise,P.xz*.05).x; col=mix(vec3(1.05,.72,.5),vec3(.5,.62,1.),smoothstep(-2.,11.,P.z+c*6.))*(.45+.9*c)*exp(-dot(P.xz-vec2(0.,1.),P.xz-vec2(0.,1.))*.004)*1.15;
  } else { lights(P,n,v,.0,20.,d,s); col=vec3(.03,.025,.02)*d; }
  if(uBake>.5&&m==0) col+=mix(vec3(.16,.1,.06),vec3(.16,.2,.42)*uDusk*2.,smoothstep(-2.,10.,P.z))*(.6+.05*P.y); // steam between here and the wall
  o=vec4(col,1.);
}`;

const FLAME_VS = `
layout(location=0) in vec2 c; layout(location=1) in vec4 p; uniform mat4 uVP; uniform vec3 uEye; uniform float uTime, uGust, uFloat; out vec2 q; out float id;
void main(){
  id=p.w; vec3 a=p.xyz; if(id>10.5) a.y+=uFloat; vec3 z=normalize(uEye-a); vec3 x=normalize(cross(vec3(0.,1.,0.),z)); float t=uTime*(1.4+fract(id*.37)), h=c.y*.5+.5;
  float sway=(sin(t*2.3+id*4.)*.5+sin(t*5.1+id))*.014*(1.+uGust*4.)*h*h; q=c;
  vec3 w=a+x*(c.x*.13+sway)+vec3(0.,1.,0.)*((h-.22)*.36*(1.+.09*sin(t*3.7+id*2.)-.2*uGust)); gl_Position=uVP*vec4(w,1.);
}`;
const FLAME_FS = `
in vec2 q; in float id; out vec4 o; uniform float uTime;
void main(){
  float y=q.y*.5+.5, w=.62*sqrt(max(0.,y))*pow(max(0.,1.-y),.72)*1.45; float d=abs(q.x)/max(w,.001), body=smoothstep(1.,.35,d)*smoothstep(0.,.05,y)*smoothstep(1.,.9,y);
  vec3 c=mix(vec3(1.,.34,.05),vec3(1.,.78,.42),smoothstep(1.,.2,d))*mix(.15,1.,smoothstep(.05,.42,y)); c+=vec3(.05,.12,.5)*smoothstep(.25,.02,y)*.35;
  o=vec4(c*body*13.+vec3(1.,.4,.1)*exp(-dot(q*vec2(1.6,1.3)-vec2(0.,.05),q*vec2(1.6,1.3)-vec2(0.,.05))*4.)*.12,1.);
}`;

const WATER_FS = `
${LIGHTING}
uniform sampler2D uMirror, uNoise; uniform float uTime; uniform vec2 uView; uniform vec4 uRing; in vec3 P,N,T; out vec4 o;
void main(){
  vec2 w=(texture(uNoise,P.xz*.13+uTime*.006).zw-.5)+(texture(uNoise,P.xz*.31-uTime*.009).zw-.5)*.5;
  float r=length(P.xz-uRing.xy), a=uTime-uRing.z, ph=r-a*.9; float ring=sin(ph*22.)*exp(-ph*ph*9.)*exp(-a*.7)*uRing.w; vec2 rd=(P.xz-uRing.xy)/(r+.01)*ring;
  vec3 n=normalize(vec3(w.x*.05+rd.x*.16,1.,w.y*.05+rd.y*.16)), v=normalize(uEye-P); float F=.03+.97*pow(1.-max(0.,dot(n,v)),5.);
  vec2 uv=gl_FragCoord.xy/uView; vec3 m=texture(uMirror,uv+n.xz*vec2(.5,.9)).rgb, d,s; lights(P,n,v,.0,500.,d,s);
  o=vec4(m*max(F,.12)*1.35+vec3(.012,.03,.034)*d+s*.3,1.);
}`;

export class House {
  constructor(noise) {
    this.noise = noise;
    this.program = program('set', VS, FS); this.flame = program('flame', FLAME_VS, FLAME_FS); this.water = program('water', VS, WATER_FS);
    const out = []; this.build(out); this.mesh = mesh(new Float32Array(out), [3, 3, 3]);
    this.count = out.length / 9;
    const pool = []; grid(pool, 1, 1, (u, v) => [mix(-4, 4, u), WATER, mix(-3, 12, v)], () => [0, 0, 1]); this.pool = mesh(new Float32Array(pool), [3, 3, 3]);
    this.lights = new Float32Array(LIGHTS * 4);
    this.flames = mesh(new Float32Array(CANDLES.flatMap(([x, z, y, h, k], i) => [x, y + h + (k ? .0 : .035), z, i + 1])), [4], { per: 1, corners: QUAD });
  }

  get programs() { return [this.program, this.flame, this.water]; }

  build(out) {
    const put = (nu, nv, f, t, flip) => grid(out, nu, nv, f, t, flip);
    // Bath: one rolled profile carried round the outline.
    const prof = [[-.75, -2.4], [-.42, -1.5], [-.16, -.6], [-.03, .1], [0, .26], [.03, .34], [.1, .41], [.22, .43], [.34, .41], [.44, .33], [.47, .22], [.42, .12], [.3, .08], [.24, -.1], [.2, -.8], [-.3, -2.8], [-1.6, -3.4]];
    const pr = v => { const x = Math.min(v * (prof.length - 1), prof.length - 1.001), i = x | 0, t = x - i, a = prof[Math.max(0, i - 1)], b = prof[i], c = prof[i + 1], d = prof[Math.min(prof.length - 1, i + 2)]; return [0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)); };
    put(160, 64, (u, v) => { const [o, y] = pr(v), [x, z] = outline(u * TAU, o); return [x, y, z]; }, () => [0, 0, 1]);
    // Scallop.
    const N = 15, fan = f => 2.88 * Math.cos(.75 * f) ** 1.1;
    const shell = (u, v, dy = 0) => { const f = mix(-1.5, 1.5, u), lip = 1 + .018 * Math.cos(f * N * 2), rr = v * fan(f) * lip, rise = .2 * smooth(.6, 1.02, v) ** 1.6, flute = .034 * Math.cos(f * N * 2) * smooth(.12, .8, v); return [Math.sin(f) * rr, -.075 + rise + flute + dy * (1 - v * .4), -1.52 + Math.cos(f) * rr]; };
    put(240, 26, (u, v) => shell(u, v), (u, v) => [v, mix(-1.5, 1.5, u) * N * 2, 3], true);
    put(240, 10, (u, v) => shell(u, v, -.06 - .9 * (1 - v ** 2.2)), (u, v) => [v, mix(-1.5, 1.5, u) * N * 2, 3]);
    put(240, 3, (u, v) => { const a = shell(u, 1), b = shell(u, 1, -.06); return V.mix(a, b, v); }, u => [1, mix(-1.5, 1.5, u) * N * 2, 3], true);
    // Taps.
    const lathe = (c, pf, m, n = 28, tag = 0) => put(n, (pf.length - 1) * 3, (u, v) => { const x = Math.min(v * (pf.length - 1), pf.length - 1.001), i = x | 0, t = x - i, r = mix(pf[i][0], pf[i + 1][0], t * t * (3 - 2 * t)), y = mix(pf[i][1], pf[i + 1][1], t); return [c[0] + Math.sin(u * TAU) * r, c[1] + y, c[2] + Math.cos(u * TAU) * r]; }, (u, v) => [0, tag, m]);
    const tube = (path, r, m, n = 24) => put(18, n, (u, v) => { const p = path(v), d = V.norm(V.sub(path(Math.min(1, v + .01)), path(Math.max(0, v - .01)))), a = V.norm(V.cross(d, Math.abs(d[1]) > .9 ? [1, 0, 0] : [0, 1, 0])), b = V.cross(d, a), R = typeof r === 'function' ? r(v) : r; return V.mad(V.mad(p, a, Math.cos(u * TAU) * R), b, Math.sin(u * TAU) * R); }, () => [0, 0, m]);
    this.spouts = [];
    for (const g of [-1, 1]) {
      const x = g * 1.02, z = tapEnd(1.02, .24), c = [x, .42, z];
      lathe(c, [[.2, 0], [.2, .04], [.13, .07], [.085, .12], [.085, .5], [.12, .55], [.125, .72], [.09, .78], [.06, .84], [.06, .93], [.1, .95], [.1, 1.02], [0, 1.03]], 2);
      const S = u => { const a = u * 1.95; return [x, .42 + .62 + .1 * Math.sin(Math.min(1, u * 1.4) * Math.PI) - (u > .55 ? (u - .55) * .72 : 0), z + .04 + Math.sin(a) * .62]; };
      tube(S, v => mix(.075, .068, v), 2); this.spouts.push(S(1)); lathe(V.add(S(1), [0, -.03, 0]), [[.082, .05], [.085, .0], [.07, -.012], [.055, .02]], 2);
      for (const a of [.35, .35 + Math.PI / 2]) { const h = [Math.cos(a), 0, Math.sin(a)], o = [x, .42 + .985, z]; tube(v => V.mad(o, h, mix(-.27, .27, v)), v => .03 + .018 * Math.exp(-(((Math.abs(v - .5) - .47) / .04) ** 2)), 2, 40); }
      lathe([x, 1.43, z], [[.085, 0], [.085, .02], [.06, .035], [0, .04]], 1);
    }
    // Candles.
    const R = rng(11);
    for (const [x, z, y, h, k] of CANDLES) {
      if (k) { lathe([x, y, z], [[.0, 0], [.17, 0], [.19, h], [.18, h + .005]], 2, 32, -99); put(20, 3, (u, v) => [x + Math.sin(u * TAU) * .178 * v, y + h - .03, z + Math.cos(u * TAU) * .178 * v], (u, v) => [v * .22, -99, 4]); continue; }
      const w = .15 + R() * .025, ph = R() * 9, drip = a => .5 + .5 * Math.cos(a * 5 + ph) * Math.cos(a * 3 - ph);
      put(40, 16, (u, v) => { const a = u * TAU, Y = v * h, run = .02 * smooth(.35, 1, drip(a)) * smooth(h * (.9 - drip(a)), h * .9, Y); return [x + Math.sin(a) * (w + run + .02 * (1 - v) ** 6), y + Y + .02 * drip(a + 1) * v, z + Math.cos(a) * (w + run + .02 * (1 - v) ** 6)]; }, (u, v) => [(1 - v) * h, 0, 4]);
      put(40, 4, (u, v) => { const a = u * TAU; return [x + Math.sin(a) * w * (1 - v), y + h + .02 * drip(a + 1) * (1 - v) - .035 * Math.sin(v * Math.PI / 2), z + Math.cos(a) * w * (1 - v)]; }, (u, v) => [.02, 0, 4]);
      tube(v => [x + .004 * v, y + h - .04 + v * .075, z], .007, 7, 4);
    }
    // Walls, floor, and a ceiling only the reflections see. Last, so whatever stands in front has already hidden most of them.
    put(1, 1, (u, v) => [mix(-9, 9, u), mix(-6, 9, v), WALL], (u, v) => [mix(-9, 9, u), mix(-6, 9, v), 0]);
    for (const g of [-1, 1]) put(1, 1, (u, v) => [g * 8, mix(-6, 9, v), g * mix(15, WALL, u) * (g > 0 ? 1 : -1)], (u, v) => [mix(0, 18.5, u), mix(-6, 9, v), 0]);
    put(1, 1, (u, v) => [mix(8, -8, u), mix(-6, 9, v), 15], (u, v) => [mix(0, 16, u), mix(-6, 9, v), 0]);
    put(1, 1, (u, v) => [mix(3.5, -3.5, u), mix(.9, 8.5, v), 14.9], (u, v) => [u, v, 5]);
    put(1, 1, (u, v) => [mix(-8, 8, u), 9, mix(WALL, 15, v)], () => [0, 0, 6]);
    put(1, 1, (u, v) => [mix(-8, 8, u), -6, mix(15, WALL, v)], () => [0, 0, 7]);
  }

  /** Candle positions and strengths for this instant, w = strength. */
  flicker(t, level = 1, gust = 0, float = 0) {
    CANDLES.forEach(([x, z, y, h, k, s], i) => { const f = 1 + .06 * Math.sin(t * (7 + i % 3) + i * 2.1) + .05 * Math.sin(t * 13.3 + i * 5) + (.05 + gust * .25) * Math.sin(t * 3.1 + i); this.lights.set([x, y + h + .12 + k * float, z, s * f * level], i * 4); });
  }

  draw(common, bake = 0, clip = -99) {
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    this.program.use(common, { uBake: bake, uClip: clip }); this.mesh.draw();
  }
  drawFlames(common, gust = 0) {
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    this.flame.use(common, { uGust: gust }); this.flames.instances(LIGHTS); gl.depthMask(true); gl.disable(gl.BLEND);
  }
  drawWater(common, u) { gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); this.water.use(common, u); this.pool.draw(); }
}

/** Appends a parametric surface as triangles, with normals from finite differences. */
export function grid(out, nu, nv, f, tex, flip = false) {
  const e = 1e-3, node = (i, j) => {
    const u = i / nu, v = j / nv, p = f(u, v), a = V.sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v)), b = V.sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e)));
    let n = V.norm(V.cross(a, b)); if (flip) n = V.mul(n, -1); return [...p, ...n, ...tex(u, v)];
  };
  let prev = Array.from({ length: nv + 1 }, (_, j) => node(0, j));
  for (let i = 1; i <= nu; i++) { const cur = Array.from({ length: nv + 1 }, (_, j) => node(i, j)); for (let j = 0; j < nv; j++) out.push(...prev[j], ...cur[j], ...prev[j + 1], ...prev[j + 1], ...cur[j], ...cur[j + 1]); prev = cur; }
}
