// The sea: a scatter of hair cards that follows the camera, laid over a swell, and three simulated maps that remember
// what the comb did to it (how far each hair was dragged, the comb's teeth marks, and the dye), plus ripples.
import { program, texture, target, pair, QUAD, quad } from './gl.js';
import { NOISE, SEA, BOX } from './glsl.js';
import { ROLL, REACH } from './roller.js';
import { POINTS, PER_ROW, Strands } from './strands.js';

const MAP = 512, POOL = 320, RINGS = 8, FIRST = 3, CELL = .041;

const WHERE = `
in vec2 uv;
uniform vec4 uShip,uMove;uniform vec2 uHalf;uniform float uDt;
vec2 rest(){return vec2(${BOX[0]}.,${BOX[1]}.)+uv*${BOX[2]}.;}
// How much of the comb is at p: a bar across the ship's heading.
float bite(vec2 p,out float across){
  vec2 d=p-uShip.xy;across=dot(d,vec2(-uShip.w,uShip.z));float along=dot(d,uShip.zw);
  float a=across/uHalf.x,b=along/uHalf.y;a*=a;
  return exp(-a*a-b*b);
}`;

const COMB = `${WHERE}
uniform sampler2D uComb;uniform float uHold;out vec4 o;
void main(){
  vec2 e=vec2(1./${MAP}.,0);
  vec4 s=texture(uComb,uv),near=(texture(uComb,uv+e)+texture(uComb,uv-e)+texture(uComb,uv+e.yx)+texture(uComb,uv-e.yx))*.25-s;
  float q,w=bite(rest()+s.xy,q);
  float speed=length(uMove.xy);
  vec2 side=vec2(-uShip.w,uShip.z)*clamp(q/uHalf.x,-1.,1.);
  s.zw=mix(s.zw,uMove.xy*.6+side*speed*.12,w*(1.-exp(-uDt*14.)));
  s.zw+=near.zw*(1.-exp(-uDt*16.));
  s.zw*=exp(-uDt*2.6);
  s.zw-=s.xy*uHold*uDt;
  s.xy+=s.zw*uDt+near.xy*(1.-exp(-uDt*2.2));
  s.xy*=min(1.,6./max(length(s.xy),1e-4));
  o=s;
}`;

const GROOVE = `${WHERE}
uniform sampler2D uComb,uOld;out vec4 o;
void main(){
  vec4 g=texture(uOld,uv);float q,w=bite(rest()+texture(uComb,uv).xy,q)*smoothstep(.4,2.5,length(uMove.xy));
  // red: distance from the comb's centre line when it passed; green: how fresh the marks are
  float on=step(max(g.g*.9,.25),w);
  o=vec4(mix(g.r,q,on),max(g.g*exp(-uDt*.05),w),0,1);
}`;

const DYE = `${WHERE}
uniform sampler2D uComb,uOld;uniform vec4 uShade;uniform float uFlood;out vec4 o;
void main(){
  vec4 d=texture(uOld,uv);float q;vec2 at=rest()+texture(uComb,uv).xy,k=at-uShip.xy;
  float w=exp(-dot(k,k)/(uHalf.x*uHalf.x*4.5))*uShade.a;d.a*=1.-uFlood;
  float a=w+d.a*(1.-w);o=vec4(a>0.?(uShade.rgb*w+d.rgb*d.a*(1.-w))/a:vec3(0),a);
}`;

const POOLS = `${WHERE}
uniform sampler2D uPool;out vec4 o;
void main(){
  vec2 e=vec2(1./${POOL}.,0),s=texture(uPool,uv).xy;
  float n=(texture(uPool,uv+e).x+texture(uPool,uv-e).x+texture(uPool,uv+e.yx).x+texture(uPool,uv-e.yx).x)*.25-s.x;
  float q,w=bite(rest(),q),v=length(uMove.xy);
  s.y+=n*uDt*330.;s.y*=exp(-uDt*.9);
  s.y+=w*uDt*v*(1.4*cos(clamp(q/uHalf.x,-1.6,1.6)*2.2)-.8)*-2.2;
  s.x+=s.y*uDt;s.x*=exp(-uDt*.35);
  s*=smoothstep(0.,.05,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
  o=vec4(clamp(s,-3.,3.),0,1);
}`;

// One texel per point of every hair card.
const LAY = `${NOISE}${SEA}${ROLL}
uniform sampler2D uCells;uniform vec3 uEye,uFrost,uFar;uniform float uThin,uFrizz,uGust,uTime,uFoam;
layout(location=0) out vec4 oAt;layout(location=1) out vec4 oInk;
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy);int id=px.y*${PER_ROW}+px.x/${POINTS};float t=float(px.x%${POINTS})/${POINTS - 1}.;
  vec4 c=texelFetch(uCells,ivec2(id%256,id/256),0);
  vec4 h=rand(ivec4(c)),g=rand(ivec4(c.yxwz)+77);
  float R=c.z,s=R*${CELL};
  vec2 r0=(c.xy+.5+(h.xy-.5)*1.3)*s;
  float far=distance(r0,uEye.xz),fade=smoothstep(.8*R,R,far)*(1.-smoothstep(1.6*R,2.*R,far));
  // knots have their own short hair (c.w is 100), or it could not follow the turns
  float own=step(50.,c.w),tight=smoothstep(.3,.5,knotted(r0));
  float len=R*mix(1.25,.4,own)*(.6+.8*h.z),gap=len/${POINTS - 1}.;
  float fly=step(h.w,.045)*step(R,13.);

  // locks: neighbouring cards share a rope of hair and draw together towards its end
  float lock=R*.085,wander=sin(r0.y/(R*.8)+r0.x/(R*.6))*.9+sin(r0.y/(R*.33)+r0.x/(R*.21))*.4;
  float at=r0.x/lock+wander,f=fract(at)-.5,which=hash(vec2(floor(at),c.w));
  vec2 q=r0;float z=(t-.86)*len;
  q.x-=(f*.62*smoothstep(.1,1.,t)*(1.-fly))*lock;
  // hair far away is seen end-on, where any wiggle turns into bristles
  float loose=mix(1.,.15,smoothstep(8.,40.,R)*(1.-own));
  q.x+=(sin(z/(R*.3)+which*6.28)*.2*lock+(g.x-.5)*lock*.22*t)*(1.-fly*.5)*loose;
  q.x+=uFrizz*loose*lock*(sin(z/(R*.05)*(1.+g.y)+g.z*6.28)*.35+(g.x-.5)*t*2.6);
  q.y+=z;

  vec2 u=box(q);float in1=inbox(u);
  fade=mix(fade*(1.-smoothstep(.3,.5,knotted(q))),tight,own);
  float lod=log2(gap*${MAP/BOX[2]});
  vec4 comb=textureLod(uComb,u,lod)*in1;vec4 mark=texture(uGroove,u);vec4 dye=texture(uDye,u);
  float set=mark.g*in1*uTeeth*smoothstep(1.,.3,gap/3.);
  vec2 w=q+comb.xy;
  vec2 ahead=textureLod(uComb,box(q+vec2(0,1.)),lod).xy*in1-comb.xy+vec2(0,1),across=normalize(vec2(ahead.y,-ahead.x));
  float tooth=6.2832*mark.r/TOOTH;
  w+=across*sin(tooth)*TOOTH*.13*set;
  float dip;w=swirl(w,own>.5?1.:smoothstep(1.4,.3,gap),dip);

  float crest;vec3 p=swell(w,gap,crest);
  vec2 pu=box(w);p.y+=texture(uPool,pu).x*inbox(pu)-dip;
  float dome=1.-4.*f*f;
  p.y+=(t-.3)*R*.017+(dome*lock*.5+(h.w-.5)*lock*.4)*(1.-set*.6)*mix(1.,.5,1.-loose)-cos(tooth)*TOOTH*.12*set;
  p.y+=fly*sin(t*3.)*R*.03;
  p.x+=fly*(g.x-.5)*t*R*.2+uGust*fly*t*t*R*.12*sin(uTime*3.+h.x*9.);
  p.y+=uFrizz*loose*lock*.8*(g.y-.3)*t;

  // the big wave brings its own hair
  if(uRoll.z>.3){
    vec2 c=crestAt(w.x);float d=w.y-uRoll.y,a=1.-abs(d)/(${REACH}*max(c.x,.05)),side=step(0.,d);
    if(a>0.){vec2 o=outline(a,c.y,side)*c.x;p.y=mix(p.y,p.y*.4,smoothstep(0.,.45,a))+o.y;p.z+=o.x-d;fade*=1.-smoothstep(.27,.4,a-step(c.x,1.));}
  }
  float foam=smoothstep(.5,1.05,crest+(g.w-.5)*.35)*uFoam;
  vec3 ink=mix(uFar,dye.rgb,in1*dye.a);
  ink=mix(ink,uFrost,foam*smoothstep(.15,.9,t+(g.x-.5)*.3)*.92);
  ink*=.78+.44*g.z;
  float shade=mix(.35,1.,clamp(dome*.75+h.w*.45,0.,1.))*mix(1.,.55+.45*cos(tooth+3.14),set*.8)*(.55+.45*smoothstep(-.9,.7,crest))*smoothstep(-.05,.35,t);
  oAt=vec4(p,fade*mix(clamp(distance(p,uEye),R*.4,R*3.),distance(p,uEye),own)*.0068*uThin*(.7+.6*g.y)*mix(1.,.3,fly));
  oInk=vec4(sqrt(ink),shade);
}`;

// The scalp under the hair, so that nothing shows through.
const BED_V = `${NOISE}${SEA}${ROLL}
uniform mat4 uView;uniform vec3 uEye;uniform vec2 uFan;out vec3 at;out vec2 lie;
void main(){
  ivec2 g=ivec2(gl_VertexID%97,gl_VertexID/97);
  float r=.6*exp(float(g.y)/128.*7.3),a=uFan.x+(float(g.x)/96.-.5)*uFan.y;
  vec2 q=uEye.xz+r*vec2(sin(a),-cos(a));
  vec2 u=box(q);float dip;vec2 w=swirl(q+texture(uComb,u).xy*inbox(u),1.,dip);
  float crest;vec3 p=swell(w,r*.06,crest);p.y+=texture(uPool,box(w)).x*inbox(box(w))-dip-r*.03;
  if(uRoll.z>.3){
    vec2 c=crestAt(w.x);float d=w.y-uRoll.y,a=1.-abs(d)/(${REACH}*max(c.x,.05)),side=step(0.,d);
    if(a>0.){vec2 o=outline(min(a,.5),c.y,side)*c.x;p.y=mix(p.y,p.y*.4,smoothstep(0.,.45,a))+min(o.y,.1*c.x)-smoothstep(.0,.2,a)*.35-smoothstep(.36,.6,a)*c.x*.3;p.z+=(o.x-d)*step(a,.5);}
  }
  at=p;lie=q;gl_Position=uView*vec4(p,1);
}`;
const BED_F = `in vec3 at;in vec2 lie;uniform vec3 uFar,uKey;out vec4 o;
${SEA}
void main(){vec2 u=box(lie);vec4 d=texture(uDye,u);o=vec4(mix(uFar,d.rgb,inbox(u)*d.a)*.05*dot(uKey,vec3(.33)),1);}`;

export class Sea {
  constructor(gl) {
    this.gl = gl;
    const sim = (size, format) => pair(gl, () => target(gl, texture(gl, size, size, format)));
    this.comb = sim(MAP, 'rgba16f'); this.groove = sim(MAP, 'rg16f'); this.dye = sim(MAP, 'rgba16f'); this.pool = sim(POOL, 'rg16f');
    this.pass = Object.fromEntries(Object.entries({ comb: COMB, groove: GROOVE, dye: DYE, pool: POOLS }).map(([k, fs]) => [k, program(gl, QUAD, fs)]));
    this.hair = new Strands(gl, 36864, LAY);
    this.cells = texture(gl, 256, 144, 'rgba32f', { filter: gl.NEAREST });
    this.list = new Float32Array(256 * 144 * 4);
    this.bed = program(gl, BED_V, BED_F);
    const idx = [];
    for (let y = 0; y < 128; y++) for (let x = 0; x < 96; x++) { const a = y * 97 + x; idx.push(a, a + 1, a + 97, a + 1, a + 98, a + 97); }
    this.bedVao = gl.createVertexArray(); gl.bindVertexArray(this.bedVao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    this.bedCount = idx.length;
    for (const k of ['comb', 'groove', 'dye', 'pool']) for (const t of [this[k].read, this[k].write]) { t.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  }

  get maps() { return { uComb: this.comb.read, uGroove: this.groove.read, uDye: this.dye.read, uPool: this.pool.read }; }

  /** Moves the simulated maps on by dt. ship: {at:[x,z], dir, vel}, dye: {shade:[r,g,b,a], wash, flood}. */
  step(dt, ship, half, hold, dye) {
    const { gl } = this;
    const common = { uShip: [...ship.at, ...ship.dir], uMove: [...ship.vel, 0, 0], uHalf: half, uDt: dt, uHold: hold };
    const run = (name, extra) => { const t = this[name]; t.write.bind(); this.pass[name].use(common, extra); quad(gl); t.swap(); };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    run('comb', { uComb: this.comb.read });
    const c = this.comb.read.textures[0]; gl.bindTexture(gl.TEXTURE_2D, c.tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
    run('groove', { uComb: this.comb.read, uOld: this.groove.read });
    run('dye', { uComb: this.comb.read, uOld: this.dye.read, uShade: dye.shade, uFlood: dye.flood });
    for (let i = 0; i < 2; i++) run('pool', { uPool: this.pool.read, uDt: dt / 2 });
  }

  /** Lists the grid cells in view, near to far. Each ring has cells twice the size of the ring inside it. */
  scatter(eye, yaw, halfAngle, thin, knots) {
    const { list } = this, max = list.length / 4, c = Math.cos(yaw), s = Math.sin(yaw), slope = Math.tan(Math.min(halfAngle, 1.45));
    let n = 0;
    this.thin = Math.sqrt(thin);
    for (let ring = 0; ring < RINGS; ring++) {
      const R = FIRST * 2 ** ring, size = R * CELL * this.thin, r0 = .8 * R, r1 = 2 * R, pad = R * .35;
      const span = Math.ceil(r1 / size), cx = Math.floor(eye[0] / size), cz = Math.floor(eye[2] / size);
      for (let j = span; j >= -span; j--) {
        const z = (cz + j + .5) * size - eye[2];
        for (let i = -span; i <= span; i++) {
          const x = (cx + i + .5) * size - eye[0], d = x * x + z * z;
          if (d > r1 * r1 || d < r0 * r0) continue;
          const ahead = x * s - z * c + pad, side = x * c + z * s;
          if (ahead < 0 || Math.abs(side) > ahead * slope + pad) continue;
          if (n >= max) break;
          list[n * 4] = cx + i; list[n * 4 + 1] = cz + j; list[n * 4 + 2] = R; list[n * 4 + 3] = ring; n++;
        }
      }
    }
    for (const { at: [kx, kz, r], wound } of knots) {
      const R = 10, size = R * CELL * this.thin, span = Math.ceil(r * 1.35 / size), cx = Math.floor(kx / size), cz = Math.floor(kz / size);
      if (Math.abs(wound) > .02) for (let j = span; j >= -span; j--) for (let i = -span; i <= span; i++) if (i * i + j * j < span * span && n < max) { list[n * 4] = cx + i; list[n * 4 + 1] = cz + j; list[n * 4 + 2] = R; list[n * 4 + 3] = 100; n++; }
    }
    this.count = n;
    this.cells.write(0, Math.ceil(n / 256), list.subarray(0, Math.ceil(n / 256) * 1024));
  }

  lay(world) { this.hair.lay(this.count, world, this.maps, { uCells: this.cells, uThin: this.thin, uShape: this.shape }); }

  draw(world) {
    const { gl } = this;
    this.hair.draw(this.count, world);
    this.bed.use(world, this.maps, { uShape: this.shape });
    gl.bindVertexArray(this.bedVao); gl.drawElements(gl.TRIANGLES, this.bedCount, gl.UNSIGNED_SHORT, 0);
  }
}
