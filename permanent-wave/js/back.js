// What the hand mirror shows: the sea from behind, sat in the chair with the night round its shoulders.
import { mesh, program, quad } from './gl.js';
import { NOISE, LIGHT } from './glsl.js';
import { POINTS, PER_ROW, Strands } from './strands.js';
import { TAU } from './maths.js';

const HEAD = `
uniform float uBreath;
// A point on the hairdo: a is the way round, b runs from 0 at the crown to 1 at the ends, z is height above the surface, k differs from
// lock to lock.
vec3 hairdo(float a,float b,float z,float k){
  // below 0.86 the ends turn out and up in a roll
  float past=max(b-.86,0.),th=min(b,.86)*2.35,wave=sin(b*25.-1.2+.5*sin(a*2.+1.)-uBreath);
  float set=smoothstep(.1,.34,b)*smoothstep(.98,.8,b);
  float r=1.+.055*wave*set+.10*smoothstep(.3,.6,b)-.10*smoothstep(.66,.86,b)-.02*sin(a*3.)-.10*exp(-b*b*160.);
  a+=.075*cos(b*25.-1.2+.5*sin(a*2.+1.)-uBreath)*set/max(sin(th),.3)+1.5*exp(-b*9.);  // a whorl at the crown
  float phi=past*(17.+12.*k),rho=.07+.09*k;
  r+=(z+rho)*(1.-cos(phi))*.5+z*cos(phi)+rho*(1.-cos(phi))*.5;
  float y=cos(th)*1.08*(1.+z*step(past,0.))-.30*smoothstep(.5,.9,b)-(rho-z)*sin(phi)-past*.5;
  float s=sin(min(th,1.95));
  return vec3(cos(a)*s*r*.98,y*mix(r,1.12,smoothstep(.6,.86,b)),sin(a)*s*r*1.06);
}
vec3 crown(vec3 p){float c=.924,s=.383;return vec3(p.x,p.y*c-p.z*s,p.y*s+p.z*c);}
`;
const LAY = `${NOISE}${HEAD}
uniform vec3 uPalette[6];uniform vec3 uEye;uniform float uTime,uDense;
layout(location=0) out vec4 oAt;layout(location=1) out vec4 oInk;
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy);int id=px.y*${PER_ROW}+px.x/${POINTS};float t=float(px.x%${POINTS})/${POINTS - 1}.;
  vec4 h=rand(ivec4(id,13,5,71)),g=rand(ivec4(id,18,22,3));
  float a=h.x*${TAU.toFixed(5)},n=floor(a*9.+.8*sin(a*5.)),f=fract(a*9.+.8*sin(a*5.))-.5;
  vec4 l=rand(ivec4(int(n)+90,6,1,2));
  float b0=mix(-.05,.92,pow(h.y,.75)),len=mix(.17,.3,h.z),b=max(b0+t*len,0.),end=.985+.03*l.x+.03*g.x;
  b=min(b,end);
  a-=f/9.*.4*smoothstep(.0,1.,t)*smoothstep(.1,.5,b);
  a+=(g.y-.5)*.03*t;
  float dome=1.-4.*f*f,z=(t-.35)*.035+dome*.022+(h.w-.5)*.022;
  float fly=step(g.z,.05);z+=fly*.05*sin(t*3.14);a+=fly*(g.x-.5)*.25*t;
  vec3 p=crown(hairdo(a,b,z,l.w));
  float pick=fract(l.y+b*.3+g.w*g.x*.55)*6.;int k=int(pick);
  vec3 ink=mix(uPalette[k],uPalette[(k+1)%6],smoothstep(.55,1.,fract(pick)));
  ink=mix(ink,ink*1.35+.03,smoothstep(.75,1.05,b)*.7)*(.76+.48*g.y);
  float wave=sin(b*25.-1.2+.5*sin(a*2.+1.)-uBreath);
  oAt=vec4(p,distance(p,uEye)*.0040*uDense*(.7+.6*h.z)*mix(1.,.35,fly)*(1.-smoothstep(end-.001,end,b)*.4));
  oInk=vec4(sqrt(ink),mix(.4,1.,clamp(dome*.7+h.w*.5,0.,1.))*mix(.55,1.,smoothstep(-1.,.7,wave))*smoothstep(-.05,.35,t));
}`;

const CAPE_V = `layout(location=0) in vec3 aPos;layout(location=1) in vec3 aNor;layout(location=2) in vec4 aCol;uniform mat4 uView;out vec3 at,nor,col;void main(){at=aPos;nor=aNor;col=aCol.rgb;gl_Position=uView*vec4(aPos,1);}`;
const CAPE_F = `${NOISE}${LIGHT}in vec3 at,nor,col;out vec4 o;
void main(){
  vec3 n=normalize(nor),V=normalize(uEye-at);if(dot(n,V)<0.)n=-n;
  float a=atan(at.z,at.x*.62);n=normalize(n+vec3(cos(a),0,sin(a)).zyx*.35*sin(a*13.+2.*sin(at.y*2.))*smoothstep(-1.2,-2.6,at.y));
  float fr=pow(1.-max(dot(n,V),0.),4.);vec3 H=normalize(V+uKeyDir);
  vec3 c=col*(uKey*max(dot(n,uKeyDir),0.)*.5+ambient(n))+uKey*pow(max(dot(n,H),0.),18.)*.05*vec3(.4,.55,1.)+fr*uKey*.05*vec3(.35,.5,1.);
  // the cape is the night, so it has stars in it
  vec2 q=vec2(a*9.,at.y*8.);vec2 i=floor(q);vec4 h=rand(ivec4(ivec2(i)+300,5,5));
  if(h.z<.5&&at.y<-1.35){float r=length(q-i-.2-.6*h.xy);c+=vec3(.7,.82,1.)*exp(-r*r*240.)*h.w*h.w*1.4;}
  o=vec4(c,1);
}`;

const BED_V = `${HEAD}uniform mat4 uView;uniform vec3 uPalette[6];out vec3 ink;void main(){float a=float(gl_VertexID%65)/64.*${TAU.toFixed(5)},b=float(gl_VertexID/65)/48.*.97;ink=uPalette[0]*.04;gl_Position=uView*vec4(crown(hairdo(a,b,-.03,.2)),1);}`;
const BED_F = 'in vec3 ink;out vec4 o;void main(){o=vec4(ink,1);}';

// The mirror itself, drawn over the Moon.
const GLASS = `${NOISE}
in vec2 uv;uniform sampler2D uImage,uMoonMap;uniform vec4 uDisc;uniform vec2 uAspect;uniform float uTurn,uFrame,uGlare;uniform vec3 uKey,uMoonCol,uZenith;out vec4 o;
vec3 metal(vec3 n){
  vec3 r=reflect(vec3(0,0,-1),n);
  float s=smoothstep(-.2,.9,r.y+.3*r.x);
  return vec3(1.,.64,.27)*(mix(.10,1.5,s*s)+3.2*pow(max(dot(r,normalize(vec3(-.4,.7,.6))),0.),24.)+.35*pow(max(dot(r,normalize(vec3(.8,-.3,.5))),0.),8.));
}
void main(){
  vec2 p=(uv*2.-1.)*uAspect-uDisc.xy;float r=length(p)/uDisc.z;
  float c=cos(uDisc.w),s=sin(uDisc.w);vec2 q=mat2(c,s,-s,c)*p/uDisc.z;
  float e=fwidth(r)*1.2;vec4 col=vec4(0);
  // handle
  float hy=-q.y-1.1,w=.105+.035*sin(clamp(hy,0.,1.6)*4.2-.6)+.03*smoothstep(1.2,1.5,hy);
  float hd=max(abs(q.x)-w,max(-hy,hy-1.62));float round1=length(vec2(q.x,-q.y-2.72))-.16;hd=min(hd,round1);
  float neck=length(vec2(q.x,-q.y-1.16))-.17;hd=min(hd,neck);
  if(hd<e&&r>1.){
    vec3 n=normalize(vec3(clamp(q.x/w,-1.,1.)*.95,.25*cos(hy*26.)*smoothstep(.0,.2,hy),.55));
    col=vec4(metal(n),smoothstep(e,-e,hd)*uFrame);
  }
  // ring, with beads
  if(r>1.-e&&r<1.17+e){
    vec2 d=normalize(q);float x=(r-1.085)/.085;vec3 n=normalize(vec3(d*x*1.1,.6));
    float a=atan(q.y,q.x)*36./6.2832,bx=(fract(a)-.5)*.17,by=(r-1.085);
    float bead=length(vec2(bx,by))/.055;
    if(bead<1.){vec2 t=vec2(-d.y,d.x);n=normalize(vec3((d*by+t*bx)/.055,sqrt(1.-bead*bead)));}
    vec3 m=metal(n)*(bead<1.?1.:.7);
    col=mix(col,vec4(m,1),smoothstep(e,-e,abs(r-1.085)-.085)*uFrame);
  }
  if(r<1.+e){
    vec3 face=texture(uMoonMap,p/uDisc.z*.5+.5).rgb*uMoonCol*(1.-.18*r*r)+uZenith*.2;
    vec3 img=texture(uImage,uv).rgb;
    float bevel=smoothstep(.93,.985,r);
    img=mix(img,img*1.5+.04,bevel*uFrame);
    img+=uGlare*vec3(.9,.95,1.)*(smoothstep(.12,.0,abs(q.x*.8+q.y*.6-.1+uTurn*2.6-1.3))*.5+smoothstep(.05,.0,abs(q.x*.8+q.y*.6+.2+uTurn*2.6-1.3))*.35);
    vec3 g=mix(face,img,smoothstep(0.,1.,uTurn));
    float a=smoothstep(1.+e,1.-e,r)*smoothstep(0.,.02,uTurn);
    col=vec4(mix(col.rgb,g,a),max(col.a,a));
  }
  o=col;
}`;

export class Back {
  constructor(gl) {
    this.gl = gl;
    this.count = 40000;
    this.hair = new Strands(gl, this.count, LAY);
    this.bed = program(gl, BED_V, BED_F); this.fabric = program(gl, CAPE_V, CAPE_F);
    this.glass = program(gl, 'out vec2 uv;void main(){uv=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(uv*2.-1.,0,1);}', GLASS);
    const idx = [];
    for (let y = 0; y < 48; y++) for (let x = 0; x < 64; x++) { const a = y * 65 + x; idx.push(a, a + 1, a + 65, a + 1, a + 66, a + 65); }
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW); gl.bindVertexArray(null);
    this.bedCount = idx.length;
    // neck and shoulders
    const pos = [], nor = [], col = [], tri = [], U = 72, V = 60;
    const line = [[.35, -.7], [.35, -.95], [.38, -1.2], [.52, -1.4], [.84, -1.56], [1.13, -1.72], [1.33, -1.96], [1.42, -2.3], [1.5, -2.9], [1.62, -3.6], [1.8, -4.6], [2, -5.6]];
    const at = (u, v) => {
      const a = u * TAU, k = Math.min(line.length - 1.001, v * (line.length - 1)), i = Math.floor(k), f = k - i, [p, q, r, s] = [-1, 0, 1, 2].map(o => line[Math.min(line.length - 1, Math.max(0, i + o))]);
      const [w, y] = [0, 1].map(n => .5 * (2 * q[n] + (r[n] - p[n]) * f + (2 * p[n] - 5 * q[n] + 4 * r[n] - s[n]) * f * f + (3 * q[n] - p[n] - 3 * r[n] + s[n]) * f ** 3)), wide = Math.min(1, Math.max(0, (w - .4) / .5));
      return [Math.cos(a) * w * (1 + wide * .42), y, Math.sin(a) * w * (1 - wide * .34)];
    };
    for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
      const u = i / U, v = j / V, p = at(u, v), a = at(u + .002, v), b = at(u, v + .002), d = a.map((x, k) => x - p[k]), f = b.map((x, k) => x - p[k]);
      const n = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], l = Math.hypot(...n);
      pos.push(...p); nor.push(...n.map(x => x / l)); col.push(...(v < .2 ? [.03, .022, .03] : [.006, .009, .022]), 0);
    }
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i; tri.push(a, a + 1, a + U + 1, a + 1, a + U + 2, a + U + 1); }
    this.cape = mesh(gl, { pos, nor, col, idx: tri });
  }

  lay(world, values, quality) { this.now = Math.floor(this.count * quality); this.hair.lay(this.now, world, values, { uDense: 1 / Math.sqrt(quality) }); }

  draw(world, values) {
    const { gl } = this;
    this.hair.draw(this.now, world, 3);
    this.bed.use(world, values); gl.bindVertexArray(this.vao); gl.drawElements(gl.TRIANGLES, this.bedCount, gl.UNSIGNED_SHORT, 0);
    this.fabric.use(world, values); this.cape.draw();
  }

  drawGlass(world, values) {
    const { gl } = this;
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    this.glass.use(world, values); quad(gl);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST);
  }
}
/** Where something pinned in the hair sits: the same shape as hairdo() above, without the waves. */
export function pin(a, b, z) {
  const th = b * 2.35, r = 1 + .16 * Math.min(1, Math.max(0, (b - .45) / .45)) + z, s = Math.sin(Math.min(th, 1.72));
  const p = [Math.cos(a) * s * r * .98, Math.cos(th) * 1.08 * r, Math.sin(a) * s * r * 1.06];
  return [p[0], p[1] * .924 - p[2] * .383, p[1] * .383 + p[2] * .924];
}
