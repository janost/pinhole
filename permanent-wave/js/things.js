// Everything that is not hair: the comb that sails, the barber's pole, kirby grips, butterfly clips and the roller.
import { mesh, program } from './gl.js';
import { LIGHT, NOISE, SKY } from './glsl.js';
import { TAU, add, cross, frame, norm, sub, clamp, lerp } from './maths.js';

const GOLD = 0, SHELL = 1, PEARL = 2, CHROME = 3, PLASTIC = 4, RIBBON = 5, STRIPES = 6, GLOW = 7, SLEEVE = 8;

/** Collects triangles. Every shape is a grid of points from a function of (u, v), so one method does them all. */
class Shape {
  pos = []; nor = []; col = []; idx = [];
  grid(nu, nv, at, colour, material) {
    const base = this.pos.length / 3, e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = at(u, v), s = u > .5 ? -e : e, t = v > .5 ? -e : e;
      let n = cross(sub(at(u + s, v), p).map(x => x / s), sub(at(u, v + t), p).map(x => x / t));
      if (Math.hypot(...n) < 1e-9) n = cross(sub(at(u + s, v + t * 2), at(u, v + t * 2)).map(x => x / s), sub(at(u, v + t * 3), at(u, v + t * 2)).map(x => x / t));
      this.pos.push(...p); this.nor.push(...norm(n)); this.col.push(...colour, material);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + nu + 1; this.idx.push(a, b, a + 1, a + 1, b, b + 1); }
    return this;
  }
  /** A tube along a path; radius is a number or a function of the distance along it, flat squashes it along the local normal. */
  tube(path, radius, colour, material, { sides = 8, steps = 40, flat = 1, up = [0, 0, 1] } = {}) {
    const r = typeof radius === 'function' ? radius : () => radius;
    return this.grid(sides, steps, (u, v) => {
      const p = path(v), d = norm(sub(path(Math.min(1, v + .004)), path(Math.max(0, v - .004)))), x = norm(cross(up, d)), y = cross(d, x), a = -u * TAU;
      return add(add(p, x, Math.cos(a) * r(v)), y, Math.sin(a) * r(v) * flat);
    }, colour, material);
  }
  ball(c, r, colour, material, n = 10) {
    return this.grid(n * 2, n, (u, v) => { const a = u * TAU, b = v * Math.PI, s = Math.sin(b); return [c[0] - r * s * Math.cos(a), c[1] + r * Math.cos(b), c[2] + r * s * Math.sin(a)]; }, colour, material);
  }
  /** A turned shape: profile is a list of [radius, height]. */
  lathe(profile, colour, material, sides = 40) {
    for (let k = 0; k + 1 < profile.length; k++) {
      const [a, b] = [profile[k], profile[k + 1]];
      this.grid(sides, 1, (u, v) => { const r = lerp(a[0], b[0], v), t = -u * TAU; return [r * Math.cos(t), lerp(a[1], b[1], v), r * Math.sin(t)]; }, colour, material);
    }
    return this;
  }
}

const gold = [1, .72, .34], shell = [.62, .24, .05], pearl = [.95, .9, .86], steel = [.86, .88, .92];

function combShip() {
  const s = new Shape();
  const spine = x => [x * 2.7, .3 + .55 * x ** 4, -.75 * x * x];
  s.tube(v => spine(v * 2 - 1), v => .2 * (1 - .55 * (2 * v - 1) ** 6), shell, SHELL, { sides: 10, steps: 48, flat: .62 });
  s.tube(v => add(spine(v * 2 - 1), [0, .2, 0]), .05, gold, GOLD, { sides: 6, steps: 48 });
  for (let i = -12; i <= 12; i++) {
    const x = i / 13, p = spine(x), l = 1.75 - .35 * x * x;
    s.tube(v => [p[0] + x * .1 * v, p[1] - v * l, p[2] + .28 * v * v], v => .085 * (1 - v * .75), shell, SHELL, { sides: 6, steps: 7 });
  }
  // the pierced gallery along the top of the comb
  for (let i = -8; i <= 8; i++) {
    const x = i / 9, p = add(spine(x), [0, .43, 0]), r = .2;
    s.tube(v => [p[0] + r * Math.cos(v * TAU), p[1] + r * Math.sin(v * TAU), p[2]], .028, gold, GOLD, { sides: 5, steps: 18 });
    s.ball(add(p, [0, .3, 0]), .085, pearl, PEARL, 6);
  }
  const mast = (x, z, h) => s.tube(v => [x, .3 + v * h, z], v => .06 * (1 - v * .5), gold, GOLD, { sides: 7, steps: 6, up: [1, 0, 0] });
  const sail = (cx, cz, y0, y1, w0, w1, deep) => {
    const at = (u, v) => { const w = lerp(w0, w1, v), x = (u * 2 - 1), sag = Math.sin(Math.PI * clamp(v * .92 + .04)); return [cx + x * w * (1 - .07 * sag), lerp(y0, y1, v) + .1 * x * x * (1 - v) * 1.6, cz + .06 + deep * (1 - x * x * .85) * (.25 + .75 * sag)]; };
    s.grid(14, 12, at, shell, SHELL);
    const rim = v => { const k = v * 4, f = k % 1, e = Math.min(3, Math.floor(k)); return v >= 1 ? at(0, 0) : [at(f, 0), at(1, f), at(1 - f, 1), at(0, 1 - f)][e]; };
    s.tube(rim, .032, gold, GOLD, { sides: 5, steps: 64, up: [.13, .2, 1] });
    s.tube(v => [cx + (v * 2 - 1) * w1 * 1.12, y1 + .03, cz + .02], .045, gold, GOLD, { sides: 6, steps: 4 });
    for (const e of [-1, 1]) s.ball([cx + e * w1 * 1.14, y1 + .03, cz + .02], .085, pearl, PEARL, 6);
    // ribs, as on a shell
    for (const x of [.25, .5, .75]) s.tube(v => add(at(lerp(.5, x, .55 + .45 * v), v), [0, 0, .015]), .016, gold, GOLD, { sides: 4, steps: 12 });
  };
  mast(0, 0, 6.8); mast(-1.62, -.3, 4.7); mast(1.62, -.3, 4.7);
  sail(0, 0, 1.2, 3.05, 1.02, .92, .62); sail(0, 0, 3.25, 4.75, .86, .7, .5); sail(0, 0, 4.95, 6.05, .62, .42, .34);
  for (const x of [-1.62, 1.62]) { sail(x, -.3, 1.3, 2.75, .62, .55, .4); sail(x, -.3, 2.95, 4.15, .5, .36, .3); }
  for (const [x, z, y] of [[0, 0, 7.15], [-1.62, -.3, 5.05], [1.62, -.3, 5.05]]) s.ball([x, y, z], .11, pearl, PEARL, 7);
  // a hair ribbon for a pennant; the vertex shader makes it fly
  s.grid(26, 2, (u, v) => [u * 3.1, 6.95 - v * .34 * (1 - u * .35), 0], [.75, .02, .06], RIBBON);
  s.tube(v => [0, 1.02 + .0 * v, -.12 - .38 * Math.sin(v * 1.57)], .03, gold, GOLD, { sides: 5, steps: 6, up: [1, 0, 0] });
  s.ball([0, .9, -.52], .17, [1, .62, .25], GLOW, 7);
  return s;
}

function barberPole() {
  const s = new Shape();
  s.lathe([[3.1, -4], [3.1, .5], [2.95, .8], [2.2, 1.1], [2.2, 1.7], [2.45, 1.9], [2.45, 2.3], [1.95, 2.6]], steel, CHROME);
  s.lathe([[1.6, 2.5], [1.6, 13.4]], [1, 1, 1], STRIPES, 48);
  s.lathe([[1.95, 13.3], [2.45, 13.6], [2.45, 14], [2.2, 14.2], [2.2, 14.6], [1.5, 15.2], [.7, 15.5], [.7, 15.9], [1.1, 16.05], [1.1, 16.2]], steel, CHROME);
  s.ball([0, 17.35, 0], 1.25, [1, .86, .62], GLOW, 14);
  s.lathe([[.75, 18.35], [.5, 18.65], [.16, 18.8], [.05, 19.8], [0, 19.9]], steel, CHROME, 20);
  return s;
}

function kirbyGrip() {
  const s = new Shape(), c = [.62, .42, .26];
  const path = v => {
    if (v < .46) return [v / .46 * 2.9 - 1.5, -.1, 0];
    if (v < .56) { const a = (v - .46) / .1 * Math.PI; return [1.4 + .13 * Math.sin(a), .03 - .13 * Math.cos(a), 0]; }
    const t = (v - .56) / .44; return [1.4 - t * 2.5, .16 + .09 * Math.sin(clamp((t - .18) / .6) * Math.PI * 6) + .16 * t * t - .1 * Math.sin(t * Math.PI), 0];
  };
  s.tube(path, .055, c, CHROME, { sides: 7, steps: 110, flat: 2.1 });
  s.ball(path(0), .1, [.7, .5, .24], GOLD, 6); s.ball(path(1), .1, [.7, .5, .24], GOLD, 6);
  return s;
}

function butterflyClip() {
  const s = new Shape(), white = [1, 1, 1];
  const lobe = (cx, cz, rx, rz, turn) => (u, v) => {
    const a = u * TAU, r = v * (1 + .1 * Math.cos(3 * a)), x = Math.cos(a) * rx * r, z = Math.sin(a) * rz * r;
    return [cx + x * Math.cos(turn) - z * Math.sin(turn), .1 * v * v + .02, cz + x * Math.sin(turn) + z * Math.cos(turn)];
  };
  for (const e of [-1, 1]) {
    s.grid(26, 5, (u, v) => { const p = lobe(.62, -.36, .62, .4, -.62)(u, v); return [p[0] * e, p[1], p[2]]; }, white, PLASTIC);
    s.grid(24, 5, (u, v) => { const p = lobe(.45, .34, .44, .32, .6)(u, v); return [p[0] * e, p[1], p[2]]; }, white, PLASTIC);
    s.tube(v => [e * .05 + e * .16 * Math.sin(v * 5), .1 + .05 * v, -.5 - .55 * v], .018, white, PLASTIC, { sides: 5, steps: 12, up: [0, 1, 0] });
  }
  s.tube(v => [0, .06, v * 1.2 - .62], v => .075 * Math.sin(.35 + v * 2.5), white, PLASTIC, { sides: 7, steps: 12, up: [0, 1, 0] });
  return s;
}

function sleeve() {
  const s = new Shape(), pink = [1, .13, .36];
  s.grid(72, 90, (u, v) => { const a = -u * TAU, x = v * 2 - 1, r = 1 + .035 * Math.cos(v * 90 * TAU / 3) ** 8 + .1 * Math.max(0, Math.abs(x) * 40 - 39); return [x, r * Math.cos(a), r * Math.sin(a)]; }, pink, SLEEVE);
  return s;
}

const VERT = `
layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNor;layout(location=2) in vec4 aCol;
uniform mat4 uView,uModel;uniform float uTime,uFlap;uniform vec3 uTint;
out vec3 at,nor,raw;out vec3 col;flat out int kind;
void main(){
  vec3 p=aPos,n=aNor;kind=int(aCol.w+.5);
  if(kind==5){float x=p.x;float a=.35*sin(x*2.4-uTime*7.)*x*.6;p=vec3(x*.72+.0,p.y-.09*x*x*.5+.1*sin(x*3.-uTime*7.),-x*.62+a);n=normalize(vec3(.62-.5*cos(x*2.4-uTime*7.),.2,.75));}
  if(kind==4&&abs(p.x)>.08){float c=cos(uFlap),s=sin(uFlap)*sign(p.x);p.xy=vec2(p.x*c-p.y*s,p.x*s+p.y*c);n.xy=vec2(n.x*c-n.y*s,n.x*s+n.y*c);}
  raw=aPos;col=aCol.rgb*(kind==4?uTint:vec3(1));
  vec4 w=uModel*vec4(p,1);at=w.xyz;nor=normalize(mat3(uModel)*n/vec3(dot(uModel[0],uModel[0]),dot(uModel[1],uModel[1]),dot(uModel[2],uModel[2])));
  gl_Position=uView*w;
}`;
const FRAG = `${NOISE}${LIGHT}${SKY}
in vec3 at,nor,raw;in vec3 col;flat in int kind;uniform vec3 uHaze;uniform float uFog,uTime,uSpin,uPole,uGlowing;
out vec4 o;
float ggx(float nh,float a){float a2=a*a,d=nh*nh*(a2-1.)+1.;return a2/(3.1416*d*d);}
vec3 around(vec3 d,float rough){
  float m=max(dot(d,uMoonDir),0.);
  vec3 c=heavens(vec3(d.x,abs(d.y),d.z))+uMoonCol*pow(m,mix(900.,30.,rough))*mix(4.,.5,rough);
  return mix(uSkyLow*1.4+uKey*.02,c,smoothstep(-.12,.1,d.y));
}
void main(){
  vec3 n=normalize(nor),V=uEye-at;float d=length(V);V/=d;
  if(dot(n,V)<0.)n=-n;
  vec3 r=reflect(-V,n),H=normalize(V+uKeyDir),c;
  float nl=max(dot(n,uKeyDir),0.),nv=max(dot(n,V),.02),fr=pow(1.-nv,5.);
  vec3 L,lc=lamp(at,L);float ll=max(dot(n,L),0.);
  float through=max(-dot(V,uKeyDir),0.)*.5+.5;
  if(kind==0||kind==3){
    float a=kind==0?.28:.14;
    c=col*(around(r,a)*(1.-fr)+fr)+col*uKey*nl*ggx(max(dot(n,H),0.),a)*.3+col*lc*ll*.5+col*ambient(n)*.25;
  }else if(kind==1){
    // tortoiseshell: amber with darker clouds in it, lit from behind
    vec3 q=raw*1.5;float b=smoothstep(.42,.62,fbm(q.xy*1.15+q.z+3.))*.92;
    vec3 amber=mix(vec3(1.,.5,.12),vec3(.16,.035,.008),b);
    float back=max(-dot(n,uKeyDir)*sign(dot(n,V)),0.);
    c=amber*(uKey*(nl*.35+back*back*.95+.12*through)+ambient(n)*.6+lc*.4);
    c+=around(r,.2)*(.045+fr)+uKey*nl*ggx(max(dot(n,H),0.),.16)*.05;
    c+=amber*vec3(1.,.55,.2)*uGlowing*1.1/(1.+dot(raw-vec3(0,.9,-.5),raw-vec3(0,.9,-.5))*.5);
  }else if(kind==2){
    vec3 sheen=.5+.5*cos(6.28*(nv*1.3+vec3(0.,.33,.67)));
    c=col*mix(vec3(1),sheen,.18)*(uKey*(nl*.5+.08)+ambient(n))+around(r,.25)*(.12+fr)+uKey*ggx(max(dot(n,H),0.),.2)*nl*.06;
  }else if(kind==4){
    c=col*(uKey*(nl*.4+through*.5)+ambient(n)*.9+lc*.3)+around(r,.1)*(.06+fr)+uKey*nl*ggx(max(dot(n,H),0.),.12)*.08;
  }else if(kind==5){
    vec3 T=normalize(cross(n,vec3(0,1,0)));float th=dot(T,H);
    c=col*(uKey*(nl*.5+.25)+ambient(n))+col*uKey*pow(max(1.-th*th,0.),30.)*.8+lc*col*.3;
  }else if(kind==6){
    float a=atan(raw.z,raw.x)/6.2832,k=fract(raw.y/6.4+a-uSpin)*4.;
    vec3 s=k<1.?vec3(.9,.03,.03):k<2.?vec3(.95,.92,.86):k<3.?vec3(.03,.07,.5):vec3(.95,.92,.86);
    float e=min(fract(k),1.-fract(k));s*=smoothstep(0.,.04,e)*.2+.8;
    c=s*(uPole*(.55+.45*nv)+uKey*nl*.3+ambient(n)*.5)+around(r,.05)*(.05+fr*.9)+uKey*nl*ggx(max(dot(n,H),0.),.08)*.03;
  }else if(kind==7){c=col*uGlowing*mix(2.,5.,nv);
  }else{
    // the roller: soft plastic with rows of slots
    vec2 g=vec2(raw.x*24.,atan(raw.z,raw.y)/6.2832*14.);g.x+=.5*mod(floor(g.y),2.);
    vec2 f=abs(fract(g)-.5);float slot=length(max(f-vec2(.1,.2),0.));
    if(slot<.13&&abs(raw.x)<.97)discard;
    c=col*(uKey*(nl*.55+.2*through)+ambient(n)*1.1+lc*.25)+around(r,.3)*(.04+fr*.6)+uKey*nl*ggx(max(dot(n,H),0.),.25)*.05;
    c*=mix(.55,1.,smoothstep(.13,.2,slot));
  }
  o=vec4(mix(uHaze,c,exp(-d*uFog)),1);
}`;

export class Things {
  constructor(gl) {
    this.gl = gl;
    this.paint = program(gl, VERT, FRAG);
    this.meshes = Object.fromEntries(Object.entries({ comb: combShip, pole: barberPole, grip: kirbyGrip, clip: butterflyClip, sleeve }).map(([k, make]) => [k, mesh(gl, make())]));
  }

  /** list: [name, model matrix, extra uniforms] */
  draw(world, list) { for (const [name, uModel, extra] of list) { this.paint.use({ uModel, uFlap: 0, uTint: [1, 1, 1] }, world, extra); this.meshes[name].draw(); } }
}
export { frame };
