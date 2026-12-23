// The title, written in one lock of hair. Letters are single pen strokes; the lock is thicker where the pen comes down.
import { texture } from './gl.js';
import { NOISE } from './glsl.js';
import { POINTS, PER_ROW, Strands } from './strands.js';

// Each letter is a list of pen positions (baseline 0, small letters 1 high) and how far it moves the pen along.
const PEN = {
  e: [[.1, .2, .42, .46, .7, .84, .52, 1.04, .26, .86, .2, .4, .44, .02, .84, .1], 1.08],
  r: [[.14, .3, .34, .84, .42, 1.12, .56, .98, .86, .96, .9, .76, .82, .32, .98, .02, 1.22, .1], 1.42],
  m: [[.14, .46, .34, .96, .5, .82, .48, .36, .46, -.02, .58, .46, .86, .98, 1.04, .8, 1.02, .36, 1, -.02, 1.12, .46, 1.4, .98, 1.6, .8, 1.56, .32, 1.7, .0, 1.98, .1], 2.18],
  n: [[.14, .46, .34, .96, .5, .82, .48, .36, .46, -.02, .58, .46, .88, .98, 1.08, .8, 1.04, .32, 1.18, .0, 1.46, .1], 1.66],
  a: [[.3, .56, .82, .84, .62, 1.03, .28, .84, .18, .36, .4, .0, .72, .26, .92, .94, .88, .4, 1.02, .0, 1.28, .1], 1.48],
  t: [[.16, .36, .46, 1.2, .6, 2, .54, 1.4, .46, .42, .62, .02, .94, .12], 1.16],
  w: [[.06, .5, .26, .98, .34, .6, .4, .14, .62, -.02, .86, .4, .98, .94, .94, .4, 1.12, -.02, 1.4, .22, 1.54, .82, 1.46, 1.02, 1.56, .86, 1.84, .84], 1.86],
  v: [[.06, .5, .26, .98, .4, .66, .52, .1, .62, -.02, .92, .46, 1.04, .98, 1.12, .84, 1.4, .8], 1.42],
};
const CAPITAL = [-4.6, .5, -3.7, 1, -2.9, .5, -2.1, .75, -1.2, 1.55, -.3, 2.3, .4, 2.52, .52, 2.1, .3, 1.1, .02, .2, -.36, -.16, -.62, .1, -.24, .62, .4, 1.5, .9, 2.3, 1.6, 2.64, 2.2, 2.36, 2.16, 1.7, 1.6, 1.18, 1.06, 1.1, 1.1, .5];
const SLANT = .32, N = 1024;

const pairs = a => a.reduce((o, v, i) => (i % 2 ? o[o.length - 1].push(v) : o.push([v]), o), []);

function pen() {
  const points = pairs(CAPITAL);
  let x = 1.5, bar;
  for (const word of ['ermanent', 'wave']) {
    for (const ch of word) {
      const [p, step] = PEN[ch];
      if (ch === 't') bar = x;
      points.push(...pairs(p).map(([a, b]) => [x + a, b])); x += step;
    }
    x += .62;
  }
  x -= .62;
  points.push([x + .5, .5], [x + 1.3, .92], [x + 2.1, .5], [x + 3, .9], [x + 3.9, .5], [x + 5, .72]);
  return { strokes: [points, [[bar - .1, 1.32], [bar + .5, 1.44], [bar + 1.2, 1.36], [bar + 1.75, 1.5]]], left: -.8, right: x + .2 };
}

function trace(points) {
  const P = [points[0], ...points, points.at(-1)], fine = [];
  for (let i = 1; i < P.length - 2; i++) for (let k = 0; k < 24; k++) {
    const t = k / 24, [a, b, c, d] = P.slice(i - 1, i + 3);
    fine.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3)));
  }
  const run = [0];
  for (let i = 1; i < fine.length; i++) run.push(run[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const total = run.at(-1), out = [];
  for (let k = 0, i = 1; k < N; k++) {
    const s = k / (N - 1) * total;
    while (i < run.length - 1 && run[i] < s) i++;
    const f = (s - run[i - 1]) / (run[i] - run[i - 1] || 1), p = [0, 1].map(j => fine[i - 1][j] + (fine[i][j] - fine[i - 1][j]) * f);
    out.push([p[0] + p[1] * SLANT, p[1]]);
  }
  return { out, total };
}

const LAY = `${NOISE}
uniform sampler2D uPath;uniform vec3 uPlace,uAcross,uUp;uniform vec4 uWrite;uniform vec2 uLengths;uniform float uTime,uCards,uBoost;uniform vec3 uEye;
layout(location=0) out vec4 oAt;layout(location=1) out vec4 oInk;
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy);int id=px.y*${PER_ROW}+px.x/${POINTS};float t=float(px.x%${POINTS})/${POINTS - 1}.;
  vec4 h=rand(ivec4(id,21,5,7)),g=rand(ivec4(id,8,2,33));
  float row=step(uCards*uLengths.x/(uLengths.x+uLengths.y),float(id)),total=row<.5?uLengths.x:uLengths.y;
  float len=mix(1.5,3.4,h.z)*(1.-row*.45),s0=h.x*(total+1.)-len*.5,s=s0+t*len;
  float u=clamp(s/total,0.,1.);
  float at=u*${N - 1}.;int k=min(int(at),${N - 2});vec4 c=mix(texelFetch(uPath,ivec2(k,int(row)),0),texelFetch(uPath,ivec2(k+1,int(row)),0),at-float(k));
  vec2 dir=normalize(c.zw),nrm=vec2(-dir.y,dir.x);
  // three plaited strands that open out into loose hair
  float down=clamp(-dir.y,0.,1.),R=.045+.095*smoothstep(-.1,.9,down);
  float ends=smoothstep(0.,2.6,s)*smoothstep(total,total-3.2,s);R*=mix(.55,1.,ends);
  float ply=floor(h.w*3.),a=s*2.4+ply*2.094,b=g.x*6.283+s*3.;
  vec2 o=vec2(cos(a),sin(a))*R*.55+vec2(cos(b),sin(b))*R*(.3+.42*g.y);
  float fly=step(g.z,.045);o+=fly*vec2(cos(b*.6),sin(b*.6))*R*2.2*sin(t*3.14);
  vec2 p=c.xy+nrm*o.x+dir*(s-u*total);
  p.y+=.035*sin(p.x*.8-uTime*1.3);
  vec3 w=uPlace+uAcross*p.x+uUp*p.y+normalize(cross(uAcross,uUp))*o.y*length(uUp);
  float along=row<.5?s/total:(s/total*.03+.66);
  float on=smoothstep(uWrite.x,uWrite.x-.012,along)*smoothstep(uWrite.y-.012,uWrite.y,along);
  oAt=vec4(w,on*length(uUp)*.034*uBoost*(.7+.6*h.y)*mix(1.,.35,fly));
  float deep=clamp(o.y/R*.5+.5,0.,1.);
  vec3 ink=mix(vec3(.5,.13,.025),vec3(.85,.5,.2),g.w*.55+.25*sin(s*.5));
  oInk=vec4(sqrt(ink),mix(.16,1.,deep*deep));
}`;

export class Title {
  constructor(gl) {
    const { strokes, left, right } = pen(), traced = strokes.map(trace), data = new Float32Array(N * 2 * 4);
    traced.forEach(({ out }, r) => out.forEach((p, i) => { const a = out[Math.max(0, i - 2)], b = out[Math.min(N - 1, i + 2)]; data.set([...p, b[0] - a[0], b[1] - a[1]], (r * N + i) * 4); }));
    this.lengths = traced.map(t => t.total); this.left = left; this.right = right;
    this.path = texture(gl, N, 2, 'rgba32f', { data, filter: gl.NEAREST });
    this.count = 9000;
    this.hair = new Strands(gl, this.count, LAY);
  }
  /** Places the title in a plane facing the camera. from and to are how much of it has been written and pulled out again. */
  lay(world, { centre, right, up, width, to, from }) {
    const s = width / (this.right - this.left), mid = (this.right + this.left) / 2 + .3;
    this.hair.lay(this.count, world, { uPath: this.path, uLengths: this.lengths, uCards: this.count, uBoost: Math.max(1, 1.1 * world.uPixel * 40 / s / .034 * 1.6), uWrite: [to, from, 0, 0], uPlace: centre.map((c, i) => c - right[i] * mid * s - up[i] * 1.1 * s), uAcross: right.map(v => v * s), uUp: up.map(v => v * s) });
  }
  draw(world) { this.hair.draw(this.count, world, 2); }
}
