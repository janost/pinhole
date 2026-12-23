// The big one. Its cross-section is two curves that meet at the tip of the lip: the back of the wave, combed up and over
// the crest, and the face, combed up from the trough and forward under the lip. Both are stored for every stage of
// breaking, so a hair only needs to know which curve it is on and how far along.
import { program, texture } from './gl.js';
import { NOISE, SEA } from './glsl.js';
import { POINTS, PER_ROW, Strands } from './strands.js';

export const REACH = 1.9; // half the width of the wave at sea level, in heights
const STEPS = 128, STAGES = 5;

// Control points as [forward, up] in units of the wave's height, sea level first and the lip last.
const BACK = [
  [[-1.9, 0], [-1.5, .06], [-1.1, .24], [-.75, .52], [-.42, .8], [-.2, .94], [0, 1]],
  [[-1.9, 0], [-1.4, .07], [-.95, .27], [-.55, .58], [-.2, .87], [.02, .98], [.16, 1]],
  [[-1.9, 0], [-1.35, .08], [-.88, .29], [-.46, .62], [-.08, .92], [.2, 1], [.4, .93]],
  [[-1.9, 0], [-1.3, .08], [-.82, .3], [-.38, .66], [.05, .96], [.42, .98], [.66, .78]],
  [[-1.9, 0], [-1.3, .08], [-.8, .3], [-.36, .67], [.08, .97], [.5, .96], [.8, .7], [.84, .48]],
];
const FACE = [
  [[1.9, 0], [1.5, .06], [1.1, .24], [.75, .52], [.42, .8], [.2, .94], [0, 1]],
  [[1.9, 0], [1.4, -.02], [.95, .06], [.62, .26], [.4, .56], [.26, .84], [.16, .99]],
  [[1.9, 0], [1.3, -.05], [.75, -.02], [.35, .14], [.14, .42], [.14, .7], [.38, .9]],
  [[1.9, 0], [1.2, -.07], [.6, -.07], [.12, .08], [-.12, .36], [-.05, .66], [.24, .82], [.62, .76]],
  [[1.9, 0], [1.2, -.08], [.56, -.1], [.06, .02], [-.2, .28], [-.18, .56], [.06, .77], [.38, .82], [.68, .68], [.8, .48]],
];

/** Evenly spaced points along a Catmull-Rom curve. */
function trace(points, n) {
  const at = t => {
    const i = Math.min(points.length - 2, Math.floor(t)), f = t - i, p = k => points[Math.min(points.length - 1, Math.max(0, i + k))];
    return [0, 1].map(a => { const [p0, p1, p2, p3] = [p(-1)[a], p(0)[a], p(1)[a], p(2)[a]]; return .5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f); });
  };
  const fine = Array.from({ length: 801 }, (_, i) => at(i / 800 * (points.length - 1)));
  const run = [0];
  for (let i = 1; i < fine.length; i++) run.push(run[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  return Array.from({ length: n }, (_, k) => {
    const s = k / (n - 1) * run[800]; let i = run.findIndex(r => r >= s); if (i < 1) i = 1;
    const f = (s - run[i - 1]) / (run[i] - run[i - 1]);
    return [0, 1].map(a => fine[i - 1][a] + (fine[i][a] - fine[i - 1][a]) * f);
  });
}

export const ROLL = `
uniform sampler2D uShape;uniform vec4 uRoll;uniform vec2 uBreak; // uRoll: centre x, z, height, half width; uBreak: stage, x where the shoulder starts
// How tall the wave is at x, and how far it has broken there.
vec2 crestAt(float x){
  float d=(x-uRoll.x)/uRoll.w,h=exp(-d*d*d*d*.9)*(1.+.07*sin(x*.31+1.)+.05*sin(x*.73));
  return vec2(uRoll.z*h,uBreak.x*smoothstep(1.35,.35,abs(d-.08)));
}
// a: 0 at sea level, 1 at the lip. side: 0 back, 1 face.
vec2 outline(float a,float stage,float side){
  float r=clamp(stage,0.,1.)*${STAGES - 1}.;
  return texture(uShape,vec2((clamp(a,0.,1.)*${STEPS - 1}.+.5)/${STEPS}.,(r+.5+side*${STAGES}.)/${STAGES * 2}.)).xy;
}
`;

const LAY = `${NOISE}${SEA}${ROLL}
uniform vec3 uEye,uFrost,uFar;uniform float uGust,uTime,uDense;
layout(location=0) out vec4 oAt;layout(location=1) out vec4 oInk;
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy);int id=px.y*${PER_ROW}+px.x/${POINTS};float t=float(px.x%${POINTS})/${POINTS - 1}.;
  vec4 h=rand(ivec4(id,3,5,7)),g=rand(ivec4(id,11,2,9));
  float side=step(.56,h.w),lipward=step(g.w,.5);
  float x0=uRoll.x+(h.x*2.-1.)*uRoll.w*1.75;
  // locks wander along the crest, so that the lip breaks up into fingers
  float lock=1.15,wander=sin(x0*.9)*.35+sin(x0*.37+2.)*.5,at=x0/lock+wander,f=fract(at)-.5,n=floor(at);
  vec4 l=rand(ivec4(int(n)+400,int(side),1,2));
  vec2 c=crestAt(x0);
  float H=c.x,stage=c.y*(.93+.14*l.x);
  float len=mix(.42,.3,lipward)*(.7+.6*h.z);
  float a0=mix(g.x*.88+.05,mix(.62,.86,g.x),lipward*(1.-side*.7));
  float over=(1.-side)*lipward*stage*(.25+1.05*l.w); // how much of the hair hangs past the lip
  float reach=a0+t*len*(1.+over*.45);
  float end=mix(1.,.985,side);
  float past=max(reach-end,0.)*(1.-side);
  float a=min(reach,end);
  vec2 p=outline(a,stage,side),q=outline(min(a,.99)-.012,stage,side),q2=outline(min(a,.99)+.01,stage,side);
  vec2 dir=normalize(q2-q);
  vec2 out2=side>.5?vec2(dir.y,-dir.x):vec2(-dir.y,dir.x);
  // fingers of foam: each lock ends in a curl of its own size
  float rho=(.028+.05*l.y*l.y)*(1.-.5*past),turn=min(past/rho*.52,7.2);
  p+=(dir*sin(turn)+vec2(dir.y,-dir.x)*(1.-cos(turn)))*rho*(1.-.06*turn);
  float roll=x0+(sin(a*9.+n*.35)*.55+sin(a*21.+l.z*6.28)*.16)*(1.-past*3.);
  float lay=(t-.3)*.018+(1.-4.*f*f)*.024+(h.y-.5)*.02;
  p+=out2*lay*(1.-smoothstep(0.,.05,past));
  roll-=f*lock*mix(.35,.68,smoothstep(.55,1.05,a))*smoothstep(.0,.8,t);
  roll+=turn*.05*(l.w-.5)*3.+(l.x-.5)*1.1*smoothstep(.8,1.1,reach)*(1.-side)*stage;
  float fly=step(g.z,.05);
  p.y+=fly*.03*sin(t*3.)*(1.+uGust);p.x+=fly*uGust*.03*t*sin(uTime*2.+h.x*20.);
  vec3 w=vec3(roll,p.y*H,uRoll.y+p.x*H);
  float crest,flat1=smoothstep(.45,0.,a);
  vec3 sw=swell(vec2(w.x,uRoll.y+(side>.5?1.:-1.)*(1.-a)*${REACH}*H),1.2,crest);
  w.y+=sw.y*flat1;
  float rest=uRoll.y+(side>.5?1.:-1.)*(1.-a)*${REACH}*max(H,1.);
  vec2 u=box(vec2(x0,rest));
  vec4 dye=texture(uDye,u);vec3 ink=mix(uFar,dye.rgb,inbox(u)*dye.a);
  float tips=smoothstep(.8+.12*l.z,1.02,reach+(g.y-.5)*.12)*stage;
  ink=mix(ink,uFrost,tips*.9);
  ink*=.76+.48*g.x;
  float shade=mix(.35,1.,clamp((1.-4.*f*f)*.7+h.y*.5,0.,1.))*smoothstep(-.02,.3,t);
  shade*=mix(1.,mix(.16,.85,smoothstep(.35,1.,a))+.3*(1.-smoothstep(0.,.3,a)),side*stage);
  float on=smoothstep(.3,.9,H);
  oAt=vec4(w,on*(1.-2.*side)*distance(w,uEye)*.0056*uDense*(.7+.6*h.z)*mix(1.,.3,fly));
  oInk=vec4(sqrt(ink),shade);
}`;

// A solid lining, so that the wave is not see-through.
const LINE_V = `${NOISE}${SEA}${ROLL}
uniform mat4 uView;uniform vec3 uFar;out vec3 ink;out float dark,along;
void main(){
  float a=mix(.3,.93,float(gl_VertexID%65)/64.),x=uRoll.x+(float(gl_VertexID/65%121)/60.-1.)*uRoll.w*1.75,side=float(gl_VertexID/7865);
  vec2 c=crestAt(x),p=outline(a,c.y,side),q=outline(min(a,.98)+.02,c.y,side)-outline(min(a,.98),c.y,side);
  vec2 n=normalize(side>.5?vec2(q.y,-q.x):vec2(-q.y,q.x));p-=n*.014;
  float crest,s=side>.5?1.:-1.;vec3 sw=swell(vec2(x,uRoll.y+s*(1.-a)*${REACH}*c.x),1.2,crest);
  vec3 w=vec3(x,p.y*c.x+sw.y*smoothstep(.45,0.,a)-.5*(1.-a),uRoll.y+p.x*c.x);
  vec2 u=box(vec2(x,uRoll.y+s*(1.-a)*${REACH}*c.x));
  vec4 dye=texture(uDye,u);ink=mix(uFar,dye.rgb,inbox(u)*dye.a);dark=mix(1.,.4,side)*c.y;
  along=x;gl_Position=uView*vec4(w,1);
}`;
const LINE_F = `${NOISE}in vec3 ink;in float dark,along;uniform vec3 uKey;out vec4 o;void main(){float s=noise(vec2(along*9.,3.))*.6+noise(vec2(along*31.,7.))*.4;o=vec4(ink*.06*s*s*dot(uKey,vec3(.33)),1);}`;

export class Roller {
  constructor(gl) {
    this.gl = gl;
    this.total = 23040;
    this.hair = new Strands(gl, this.total, LAY);
    const data = new Float32Array(STEPS * STAGES * 2 * 4);
    [...BACK, ...FACE].forEach((curve, r) => trace(curve, STEPS).forEach(([z, y], i) => data.set([z, y, 0, 0], (r * STEPS + i) * 4)));
    this.shape = texture(gl, STEPS, STAGES * 2, 'half', { data });
    this.line = program(gl, LINE_V, LINE_F);
    const idx = [];
    for (let s = 0; s < 2; s++) for (let y = 0; y < 120; y++) for (let x = 0; x < 64; x++) { const a = s * 7865 + y * 65 + x; idx.push(a, a + 1, a + 65, a + 1, a + 66, a + 65); }
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null); this.lineCount = idx.length;
  }

  lay(world, maps, quality) { this.count = Math.floor(this.total * quality); this.hair.lay(this.count, world, maps, { uShape: this.shape, uDense: 1 / Math.sqrt(quality) }); }

  draw(world, maps) {
    const { gl } = this;
    this.hair.draw(this.count, world, 1);
    this.line.use(world, maps, { uShape: this.shape });
    gl.bindVertexArray(this.vao); gl.drawElements(gl.TRIANGLES, this.lineCount, gl.UNSIGNED_SHORT, 0);
  }
}
