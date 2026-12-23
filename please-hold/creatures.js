// The sea's side of the conversation: whales, dolphins, seals, sharks, herring, jellyfish, kelp and the king's own fleet.
// Every body is lofted from a few measured stations. A body is 1 long, nose at z=.5, tail at z=-.5, y up.
import { curve, clamp, random } from './gl.js';
import { FRAME } from './sea.js';

const TAU = Math.PI * 2;

// vertex: position 3, normal 3, tag 4 (part, along, across, side)
function build() {
  const pos = [], tag = [], idx = [];
  return {
    pos, tag, idx,
    grid(nu, nv, closed, fn) {                               // fn(i, j) -> [x, y, z, part, along, across, side]
      const base = pos.length / 3, cols = closed ? nv : nv + 1;
      for (let i = 0; i <= nu; i++) for (let j = 0; j < cols; j++) { const q = fn(i / nu, j / nv); pos.push(q[0], q[1], q[2]); tag.push(q[3], q[4], q[5], q[6]); }
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = base + i * cols + j, b = base + i * cols + (j + 1) % cols, c = a + cols, d = b + cols; idx.push(a, c, b, b, c, d); }
    },
    done() {
      const n = pos.length / 3, N = new Float32Array(n * 3), out = new Float32Array(n * 10);
      for (let t = 0; t < idx.length; t += 3) {
        const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
        for (const i of [a, b, c]) { N[i] += x; N[i + 1] += y; N[i + 2] += z; }
      }
      for (let i = 0; i < n; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; for (let k = 0; k < 3; k++) { out[i * 10 + k] = pos[i * 3 + k]; out[i * 10 + 3 + k] = N[i * 3 + k] / l; } for (let k = 0; k < 4; k++) out[i * 10 + 6 + k] = tag[i * 4 + k]; }
      return { vertex: out, index: n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx) };
    },
  };
}
const ATTRS = [[0, 3, 0], [1, 3, 3], [2, 4, 6]];

// stations: [along 0..1, top, bottom, half width]; e squares the section off
function body(B, stations, nu, nv, { e = 1, relief = null, dense = null } = {}) {
  const [top, bot, wid] = [1, 2, 3].map(k => curve(stations.map(s => [s[0], s[k]])));
  B.grid(nu, nv, true, (i, j) => {
    const u = dense ? dense(i) : i, a = j * TAU - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), t = top(u), b = bot(u), m = (t + b) / 2, h = (t - b) / 2, r = relief ? 1 + relief(u, a) : 1;
    return [Math.sign(c) * Math.abs(c) ** e * wid(u) * r, m + Math.sign(s) * Math.abs(s) ** e * h * r, .5 - u, 0, u, a, Math.sign(c)];
  });
}
// A fin: at(s) gives [middle of the chord x,y,z, chord, thickness]. across: which way it is thin.
function fin(B, part, at, chordDir, thin, n = 14, side = 1) {
  B.grid(n, 10, true, (s, j) => {
    const a = j * TAU, [x, y, z, chord, th] = at(s), c = Math.cos(a) * .5, t = Math.sin(a) * th * (.55 + .45 * Math.cos(a));
    return [x + chordDir[0] * c * chord + thin[0] * t, y + chordDir[1] * c * chord + thin[1] * t, z + chordDir[2] * c * chord + thin[2] * t, part, s, Math.cos(a), side];
  });
}

const HUMPBACK = [[0, -.004, -.016, .004], [.015, .008, -.034, .021], [.05, .021, -.058, .042], [.1, .036, -.082, .058], [.16, .050, -.100, .071], [.22, .062, -.113, .081], [.3, .074, -.120, .090], [.4, .081, -.112, .092], [.5, .080, -.090, .081], [.58, .078, -.070, .067], [.66, .070, -.052, .051], [.76, .048, -.037, .032], [.86, .031, -.026, .018], [.94, .018, -.016, .010], [1, .006, -.006, .004]];
export function whale(fine = 1) {
  const B = build(), knob = (u, a) => {                      // bumps along the snout, and the hump
    let r = .10 * Math.exp(-(((u - .63) / .035) ** 2) - ((a - 1.571) / .35) ** 2);
    if (u < .2) for (let k = 0; k < 9; k++) for (const [row, sp] of [[1.571, 0], [.95, .5], [2.19, .5], [.35, .2], [2.79, .2]]) { const du = (u - .022 - (k + sp) * .019) / .0045, da = (a - row) / .10; r += .035 * Math.exp(-du * du - da * da); }
    return r;
  };
  body(B, HUMPBACK, Math.round(90 * fine), Math.round(36 * fine), { e: .94, relief: knob, dense: i => i < .5 ? i * .6 : .3 + (i - .5) * 1.4 });
  for (const m of [1, -1]) {
    fin(B, 1, s => { const k = 1 + .07 * Math.sin(s * 46) * (1 - s); return [m * (.066 + .26 * s), -.056 - .045 * s, .195 - .02 * s - .125 * s * s, (.052 + .035 * Math.sin(Math.min(1, s * 1.4) * 3)) * k * (1 - .85 * s ** 5) + .002, .010 * (1 - .75 * s)]; }, [-.12 * m, 0, .99], [.17 * m, .98, 0], 22, m);
    fin(B, 2, s => [m * .185 * s, .004 * s, -.478 + .018 * s - .075 * s * s, (.078 - .035 * s) * (1 - s ** 4 * .93) * (1 + .05 * Math.sin(s * 40)), .0075 * (1 - .8 * s)], [0, 0, 1], [0, 1, 0], 16, m);
  }
  return B.done();
}
export function dolphin() {
  const B = build();
  body(B, [[0, -.006, -.018, .006], [.04, .002, -.024, .013], [.085, .008, -.03, .019], [.11, .03, -.036, .032], [.16, .05, -.05, .046], [.28, .072, -.072, .062], [.4, .076, -.080, .066], [.55, .064, -.066, .054], [.7, .043, -.040, .033], [.85, .025, -.022, .015], [.95, .014, -.012, .008], [1, .004, -.004, .003]], 34, 16);
  for (const m of [1, -1]) { fin(B, 1, s => [m * (.05 + .13 * s), -.045 - .05 * s, .19 - .10 * s, .055 * (1 - .8 * s * s) + .003, .007 * (1 - .7 * s)], [0, 0, 1], [.35 * m, .93, 0], 7, m); fin(B, 2, s => [m * .125 * s, 0, -.475 - .035 * s * s, .06 * (1 - .85 * s * s), .005], [0, 0, 1], [0, 1, 0], 7, m); }
  fin(B, 3, s => [0, .066 + .085 * s, .01 - .075 * s - .02 * s * s, .10 * (1 - .85 * s) + .004, .007 * (1 - .7 * s)], [0, 0, 1], [1, 0, 0], 7);
  return B.done();
}
export function seal() {
  const B = build();
  body(B, [[0, -.004, -.02, .008], [.02, .012, -.034, .022], [.06, .034, -.042, .037], [.11, .046, -.046, .044], [.16, .044, -.052, .045], [.24, .060, -.075, .066], [.38, .088, -.098, .094], [.52, .088, -.092, .092], [.68, .062, -.060, .064], [.82, .036, -.032, .034], [.9, .022, -.02, .024], [.95, .012, -.012, .018], [1, .004, -.004, .01]], 34, 18);
  for (const m of [1, -1]) { fin(B, 1, s => [m * (.07 + .10 * s), -.06 - .07 * s, .20 - .10 * s, .075 * (1 - .5 * s * s), .008 * (1 - .6 * s)], [0, 0, 1], [.5 * m, .86, 0], 6, m); fin(B, 2, s => [m * (.012 + .055 * s), 0, -.44 - .11 * s, .05 * (1 - .3 * s) + .02 * s, .006], [.3 * m, 0, .95], [0, 1, 0], 6, m); }
  return B.done();
}
export function shark() {
  const B = build();
  body(B, [[0, .012, .004, .003], [.03, .024, -.012, .018], [.08, .038, -.04, .036], [.16, .054, -.066, .052], [.3, .07, -.076, .062], [.45, .068, -.066, .058], [.62, .046, -.044, .038], [.78, .027, -.025, .02], [.9, .016, -.014, .01], [1, .008, -.004, .003]], 34, 16);
  for (const m of [1, -1]) fin(B, 1, s => [m * (.05 + .17 * s), -.045 - .06 * s, .17 - .13 * s, .10 * (1 - .8 * s) + .004, .007 * (1 - .7 * s)], [0, 0, 1], [.3 * m, .95, 0], 7, m);
  fin(B, 3, s => [0, .06 + .12 * s, .05 - .09 * s, .13 * (1 - .82 * s) + .004, .008 * (1 - .7 * s)], [0, 0, 1], [1, 0, 0], 7);
  fin(B, 2, s => [0, .16 * s, -.47 - .10 * s, .075 * (1 - .75 * s) + .003, .005], [0, 0, 1], [1, 0, 0], 7, 1);
  fin(B, 2, s => [0, -.09 * s, -.47 - .055 * s, .065 * (1 - .75 * s) + .003, .005], [0, 0, 1], [1, 0, 0], 5, 1);
  return B.done();
}
export function herring() {
  const B = build();
  body(B, [[0, .002, -.006, .003], [.12, .055, -.06, .028], [.35, .095, -.11, .045], [.65, .06, -.065, .026], [.88, .018, -.018, .007], [1, .012, -.012, .003]], 6, 6);
  B.grid(1, 2, false, (i, j) => [0, (j - .5) * (.03 + i * .24), -.46 - i * (.10 + .10 * Math.abs(j - .5) * 2), 2, i, j, 1]);
  return B.done();
}
export function jelly() {
  const B = build(), R = random(4);
  B.grid(12, 24, true, (i, j) => { const a = j * TAU, th = i * 1.9, r = Math.sin(Math.min(th, 1.75)) * (i > .85 ? .96 : 1) * (1 + .03 * Math.cos(a * 8) * i); return [Math.cos(a) * r * .5, Math.cos(th) * .42 + .1, Math.sin(a) * r * .5, 0, i, a, 1]; });
  for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, L = 1.6 + R() * 1.6, w = k % 3 ? .012 : .05, r = k % 3 ? .44 : .14; B.grid(14, 1, false, (i, j) => [Math.cos(a) * r + (j - .5) * w * 2 * (1 - i * .7), .02 - i * L, Math.sin(a) * r, k % 3 ? 1 : 2, i, a, k * .37]); }
  return B.done();
}
export function kelp() {
  const B = build(), R = random(9);
  B.grid(30, 1, false, (i, j) => [(j - .5) * .012, i, 0, 0, i, 0, 0]);
  for (let k = 0; k < 40; k++) { const y = .06 + .94 * (k / 40) ** .8, a = k * 2.4 + R(), L = (.075 + .06 * R()) * (1.15 - y * .5); B.grid(5, 2, false, (i, j) => { const w = .011 * Math.sin(Math.PI * Math.min(1, i * .9 + .1)) * (j - .5) * 2, d = i * L; return [Math.cos(a) * d - Math.sin(a) * w * .3, y + d * .55 + w, Math.sin(a) * d, 1, y, i, a]; }); }
  return B.done();
}
// A longship from underneath: what a fish thinks of a navy.
export function ship() {
  const B = build();
  const half = u => .098 * Math.sin(Math.PI * clamp(u * .94 + .03)) ** .62, sheer = u => .055 + .15 * Math.abs(u * 2 - 1) ** 3.6, keel = u => -.045 + .16 * Math.abs(u * 2 - 1) ** 5;
  B.grid(44, 18, false, (u, j) => { const s = j * 2 - 1, k = Math.abs(s), st = Math.floor(k * 7) / 7, y = keel(u) + (sheer(u) - keel(u)) * k ** 1.9, w = half(u) * (1 - (1 - k) ** 2.1) + (k - st) * .010; return [Math.sign(s) * w, y, .5 - u, 0, u, k, s]; });
  B.grid(44, 18, false, (u, j) => { const s = 1 - j * 2, k = Math.abs(s), y = keel(u) + .012 + (sheer(u) - keel(u) - .012) * k ** 1.9, w = half(u) * .96 * (1 - (1 - k) ** 2.1); return [Math.sign(s) * w, y, .5 - u, 0, u, k, s]; });
  B.grid(20, 6, true, (u, j) => { const a = j * TAU; return [Math.cos(a) * .006, keel(u) - .010 + Math.sin(a) * .016, .5 - u, 0, u, 0, 0]; });
  for (const e of [1, -1]) B.grid(12, 6, true, (i, j) => { const a = j * TAU, c = i * (e > 0 ? 2.3 : 1.7), r = .013 * (1 - i * .35); return [Math.cos(a) * r, .195 + .12 * Math.sin(c) + Math.sin(a) * r * .4, e * (.485 + .055 * Math.sin(c * .5) - .06 * (i ** 3)) + Math.sin(a) * r, 0, i, a, 0]; });
  for (let k = 0; k < 10; k++) for (const m of [1, -1]) { const z = .26 - k * .056; B.grid(5, 5, true, (i, j) => { const a = j * TAU, r = i > .72 ? .010 : .0028; return [m * (.085 + i * .20) + Math.sin(a) * .002, .040 - i * .105, z + Math.cos(a) * r, 1, i, a, m]; }); }
  B.grid(10, 6, true, (i, j) => { const a = j * TAU; return [Math.cos(a) * .008, i * .5, .02 + Math.sin(a) * .008, 2, i, a, 0]; });
  B.grid(8, 10, false, (i, j) => { const x = (j - .5) * .30, y = .16 + i * .32; return [x, y, .035 + .05 * Math.sin(Math.PI * i) * Math.cos(x * 9), 3, i, j, 0]; });
  return B.done();
}
export const meshOf = (K, g, instance) => K.mesh(g.vertex, 10, ATTRS, g.index, instance);

// Where a thing in standing water appears to be: finds the point on the face its light leaves by.
export const BEND = `
uniform float uUnder,uPart;
vec4 seen(vec3 P,out float path){
  float zw=faceZ(P.x,P.y);vec3 E=P;path=0.;
  if(uUnder>.5){path=length(P-uCam);return uVP*vec4(P,1.);}
  if(P.z<zw-.01&&uCam.z>zw){
    for(int k=0;k<2;k++){
      float s=max(zw-P.z,.001),d=max(uCam.z-zw,.1);vec2 v=P.xy-uCam.xy;float r=length(v)+1e-4,e=r*d/(d+s/1.333);
      for(int i=0;i<4;i++){float h=e*e+d*d,si=e/(sqrt(h)*1.333),co=sqrt(1.-si*si),f=e+s*si/co-r,g=1.+s*(d*d/(h*sqrt(h)*1.333))/(co*co*co);e=clamp(e-f/g,0.,r);}
      E=vec3(uCam.xy+v/r*e,zw);zw=mix(zw,faceZ(E.x,E.y),.6);
    }
    path=length(P-E);
  }
  vec3 dir=normalize(E-uCam);return uVP*vec4(uCam+dir*(length(E-uCam)+path),1.);
}`;

const LIT = `
const vec3 LW=vec3(.10,.66,-.745);
vec3 light(vec3 p,vec3 n,vec3 v,vec3 albedo,float gloss,float path){
  float depth=uSea.x-p.y;vec3 b=bodyLight(depth);
  vec2 q=p.xz+LW.xz*(depth/LW.y);float c=texture(uCaustic,q*.045).r*.9+texture(uCaustic,q*.016+.3).r;
  float d=max(dot(n,LW),0.),up=.5+.5*n.y;
  vec3 near=exp(-vec3(2.6,1.,.92)/(uSea.x*.55+13.)*path);     // daylight from the beach reaches the ones that come close
  vec3 l=b*(d*(.7+2.4*c)+up*.42+.05)*1.1+near*mix(vec3(.40,.43,.46),vec3(.42,.34,.46),uLight.y)*(.14+.86*max(n.z*.8+n.y*.25,0.))*uLight.w;
  vec3 h=normalize(LW+v);float rim=pow(1.-abs(dot(n,v)),3.);
  return albedo*l+b*rim*(.10+.6*max(dot(LW,-v),0.))*.55+gloss*(b*pow(max(dot(n,h),0.),30.)*(1.+2.*c)+near*.05*pow(max(dot(reflect(-v,n),normalize(vec3(.2,.5,.8))),0.),14.));
}`;

// ── swimmers: one row of numbers per animal, worked out by the story ──
export const swimVS = FRAME + BEND + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aTag;
layout(location=3) in vec4 iPos; layout(location=4) in vec4 iFwd; layout(location=5) in vec4 iMove;   // where+length, heading+bank, phase+beat+turn+coat
uniform float uFishy;
out vec3 vP,vN,vM,vMN; out vec4 vTag; out float vPath; flat out vec4 vMove; flat out float vLen; flat out mat3 vB;
void main(){
  vec3 p=aP,n=aN;float u=.5-p.z,ph=iMove.x,beat=iMove.y,s=aTag.w;
  if(aTag.x>.5&&aTag.x<1.5){                                // flippers row
    float a=s*(sin(ph*.5+.6)*.32*beat-.12),r=aTag.y*.35*sin(ph*.5+2.)*beat;vec2 o=vec2(s*.06,-.05),q=p.xy-o;float c=cos(a),d=sin(a);
    p.xy=o+vec2(c*q.x-d*q.y,d*q.x+c*q.y);n.xy=vec2(c*n.x-d*n.y,d*n.x+c*n.y);p.z+=r*.12;
  }
  float w=beat*(.012+.075*u*u*u),k=ph-u*3.2,off=w*sin(k),sl=-(beat*.225*u*u*sin(k)-w*3.2*cos(k));
  if(uFishy>.5){p.x+=off;n=normalize(vec3(n.x,n.y,n.z-n.x*sl));}
  else{p.y+=off;n=normalize(vec3(n.x,n.y,n.z-n.y*sl));if(aTag.x>1.5&&aTag.x<2.5)p.y+=cos(k)*beat*.35*(.47+aP.z);}
  float t=iMove.z,v=u-.42;p.x+=t*v*v*sign(v)*.6;n=normalize(vec3(n.x,n.y,n.z+n.x*t*abs(v)*1.2));
  vec3 f=normalize(iFwd.xyz),r=normalize(cross(f,vec3(0.,1.,0.))),up=cross(r,f);float c=cos(iFwd.w),d=sin(iFwd.w);
  vec3 R=r*c+up*d,U=up*c-r*d;mat3 B=mat3(R,U,f);
  vP=iPos.xyz+B*p*iPos.w;vN=B*n;vM=aP;vMN=aN;vTag=aTag;vMove=iMove;vLen=iPos.w;vB=B;
  gl_Position=seen(vP,vPath);
}`;

export const swimFS = FRAME + LIT + `
in vec3 vP,vN,vM,vMN; in vec4 vTag; in float vPath; flat in vec4 vMove; flat in float vLen; flat in mat3 vB; out vec4 o;
uniform vec4 uEye;   // how open, where it looks (across, up), how wide the pupil is
uniform vec3 uEyeAt; // on the body
uniform float uUnder;
vec4 tri(vec2 a,vec2 b,float k){return mix(texture(uNoise,a),texture(uNoise,b),k);}
void main(){
  float coat=vMove.w,part=floor(vTag.x+.5);vec3 v=normalize(uCam-vP),n=normalize(vN),m=vM;
  float u=.5-m.z,top=smoothstep(-.5,.9,vMN.y),gloss=.5;vec3 al;
  vec2 s1=m.zy*vec2(1.,1.),s2=m.zx;float k=smoothstep(.45,.8,abs(vMN.y));
  if(coat<.5){                                               // humpback
    vec4 a=tri(s1*3.1+.1,s2*3.1+.3,k),b=tri(s1*11.,s2*11.+.4,k),c=tri(s1*37.,s2*37.,k);
    vec3 dark=mix(vec3(.030,.040,.050),vec3(.085,.105,.120),a.r),pale=vec3(.50,.52,.50)*(.62+.5*b.r);
    float belly=smoothstep(.012,-.022,m.y+.052-.030*smoothstep(.35,.7,u)+(a.r-.5)*.10+(b.r-.5)*.03),scar=smoothstep(.80,.95,c.a)*smoothstep(.5,.7,a.a);
    if(part>.5&&part<1.5)belly=smoothstep(.35,.6,a.r*.6+b.r*.4+.12*vTag.z+(vMN.y<0.?.22:-.02));
    if(part>1.5&&part<2.5)belly=vMN.y<0.?smoothstep(.48,.62,a.r)*smoothstep(-.95,-.5,-abs(vTag.z)):0.;
    vec3 bump=vec3(0.);
    if(part<.5){                                             // throat grooves and the long line of the mouth
      float mouth=-.004-.030*smoothstep(.0,.20,u)-.020*smoothstep(.15,.225,u);
      float an=atan(m.x,-(m.y+.02)),z=smoothstep(.02,.06,u)*smoothstep(.62,.50,u)*smoothstep(mouth-.004,mouth-.016,m.y),g=an*13.+(a.r-.5)*.5,gr=pow(abs(sin(g)),.45);
      belly=max(belly*.85,0.);al=mix(dark,pale,belly)*mix(1.,.28+.72*gr,z);
      bump.x+=z*cos(g)*sign(sin(g))*.45;
      float ml=(m.y-mouth)/.0032,on=smoothstep(.235,.225,u);al*=1.-.72*exp(-ml*ml)*on;bump.y+=on*exp(-sq((m.y-mouth-.004)/.005))*.5;
    } else al=mix(dark,pale,belly);
    // barnacles where the water is slowest: chin, brow, leading edges
    float bz=max(smoothstep(.10,.0,u)*.8,part>.5?smoothstep(.75,1.,vTag.z)*.9:0.);bz=max(bz,smoothstep(.70,.80,a.a)*.75*smoothstep(.6,.2,u));
    vec4 bar=tri(s1*26.,s2*26.,k);float bd=smoothstep(.52,.30,bar.g)*step(.45,bz+(b.r-.5));al=mix(al,vec3(.40,.38,.33)*(.4+.9*smoothstep(.05,.35,bar.g)),bd*.9);
    al=mix(al,vec3(.30,.33,.34),scar*.5*(1.-belly));
    if(vLen>50.){                                            // close enough to read its face
      vec4 e=tri(s1*90.,s2*90.,k),h=tri(s1*240.,s2*240.,k);bump.x+=(e.r-.5)*.8+(c.r-.5)*.7;bump.y+=(h.r-.5)*.5+(e.a-.5)*.4;al*=.78+.5*e.r;
      vec2 q=(vec2(m.z,m.y)-uEyeAt.zy)*vec2(1.,1.)/.0170;float side=step(0.,m.x*uEyeAt.x),R=length(q*vec2(.80,1.));
      if(side>.5&&R<4.6){
        float open=uEye.x,yy=q.y+.10*q.x*q.x*.35,lidU=.70*open*sqrt(max(1.-q.x*q.x/1.55,0.)),lidL=-.50*open*sqrt(max(1.-q.x*q.x/1.55,0.));
        float inE=smoothstep(.05,-.05,max(yy-lidU,lidL-yy))*step(abs(q.x),1.24)*step(.02,open);
        // folds of skin that ring the eye, closer together as they get near it
        float rr=length(vec2(q.x*.80,yy*(yy>0.?1.05:1.35))),fold=sin(log(rr+.12)*11.+(a.r-.5)*4.+(b.r-.5)*3.)*smoothstep(4.6,1.6,rr)*smoothstep(.55,1.0,rr);
        vec2 gd=normalize(vec2(q.x*.8,yy)+1e-4);bump.xy+=gd.yx*vec2(1.,1.)*fold*.85;al*=1.+.30*fold;al=mix(al,al*.55,smoothstep(1.7,.9,rr)*(1.-inE));
        bump.xy+=gd.yx*exp(-sq((rr-1.12)/.16))*1.2;        // the lids stand proud
        if(inE>0.){
          vec2 g=vec2(q.x,yy)-uEye.yz*vec2(.42,.22);float r=length(g),I=.66;
          float pw=mix(.30,.62,uEye.w),ph=mix(.10,.34,uEye.w),pup=length(g/vec2(pw,ph));        // a sideways pupil, like the real thing
          float fib=texture(uNoise,vec2(atan(g.y,g.x)*.95,r*.35)).r,fi2=texture(uNoise,vec2(atan(g.y,g.x)*2.6,r*.8+.3)).a;
          vec3 iris=mix(vec3(.50,.24,.060),vec3(.10,.065,.040),smoothstep(.30,.66,r+(fib-.5)*.35))*(.55+1.1*fi2*fib)+vec3(.18,.22,.20)*smoothstep(.10,.0,abs(r-.60))*.35;
          vec3 white=vec3(.30,.25,.23)*(.5+.5*fib);
          vec3 c=mix(iris,white,smoothstep(I-.03,I+.05,r));c*=smoothstep(.92,1.12,pup);
          vec3 en=normalize(vec3(vec2(q.x,yy)*.62,1.));                                       // the ball, in its own axes: x forward, y up, z out
          float shade=smoothstep(0.,.42,lidU-yy)*smoothstep(0.,.16,yy-lidL);
          vec3 day=vec3(.42,.44,.46)*uLight.w,ec=c*(day*1.7*(.35+.65*en.y+.3)+bodyLight(uSea.x-vP.y))*(.25+.75*shade);
          // the beach, in the wet of it: pale sky, dark sand, and somebody very small in red holding up a hand
          vec2 w=vec2(q.x,yy);
          vec3 mir=mix(vec3(.030,.030,.032),mix(vec3(.62,.50,.46),vec3(.20,.27,.38),smoothstep(-.05,.6,w.y)),smoothstep(-.17,-.12,w.y));
          vec2 kq=(w-vec2(-.16,-.10))*vec2(9.,9.);
          float man=max(smoothstep(.34,.26,length((kq-vec2(0.,-.25))*vec2(1.,.55))),max(smoothstep(.17,.12,length(kq-vec2(0.,.62))),smoothstep(.09,.05,abs(kq.x-.10-kq.y*.35)+step(1.15,abs(kq.y-.70)))*step(.1,kq.y)*step(kq.y,1.35)));
          mir=mix(mir,mix(vec3(.55,.03,.025),vec3(.75,.55,.25),smoothstep(.55,.8,kq.y)*step(abs(kq.x),.2)),man);
          float fr=.10+.9*pow(1.-en.z,2.2);ec+=mir*fr*uLight.w*1.5*shade;
          vec2 gl=w-vec2(.24,.26);ec+=vec3(1.3,1.35,1.3)*smoothstep(.13,.06,length(gl*vec2(1.,1.4)))*shade*uLight.w*.9;
          o=vec4(ec,vPath+.001);return;
        }
      }
    }
    vec3 T=normalize(vB*normalize(vec3(-vMN.y,vMN.x,0.)+1e-4));
    n=normalize(n+T*bump.x*.55+vB[1]*bump.y*.45);
  } else if(coat<1.5){                                       // dolphin
    float a=texture(uNoise,s1*2.).r,sd=smoothstep(.035,.005,m.y+.012*sin(u*9.)+(a-.5)*.03);al=mix(vec3(.035,.05,.065),vec3(.34,.37,.38),sd*step(part,.5));gloss=1.;
    al=mix(al,vec3(.02),smoothstep(.010,.005,length(vec2(m.z-.345,m.y-.006)))*step(part,.5));
  } else if(coat<2.5){                                       // seal, freckled
    float a=tri(s1*4.,s2*4.,k).r,b=tri(s1*17.,s2*17.,k).g;al=mix(vec3(.13,.12,.11),vec3(.36,.34,.30),smoothstep(.02,-.04,m.y+(a-.5)*.08));al*=mix(.35,1.,smoothstep(.22,.42,b));gloss=.8;
    vec2 e=vec2(m.z-.447,m.y-.012);float ey=smoothstep(.0125,.0095,length(e));al=mix(al,vec3(.004),ey);if(part<.5&&ey>.5&&length(e-vec2(.003,.004))<.0032)al=vec3(1.3);
    al=mix(al,vec3(.01),smoothstep(.007,.004,length(vec2(m.z-.497,m.y+.004)))*step(part,.5));
  } else {                                                   // shark
    al=mix(vec3(.10,.125,.14),vec3(.42,.44,.43),smoothstep(.0,-.02,m.y+.01));gloss=.4;
    if(part<.5&&u>.13&&u<.205)al*=.35+.65*smoothstep(.0,.35,abs(sin((u-.13)*210.)))+step(.02,abs(m.y+.01)-.03);
    al=mix(al,vec3(.01),smoothstep(.007,.005,length(vec2(m.z-.43,m.y-.012)))*step(part,.5));
  }
  o=vec4(light(vP,n,v,al,gloss,uUnder>.5?0.:vPath),vPath+.001);
}`;

// ── herring: nobody keeps a list. Each fish works out where it ought to be. ──
export const shoalVS = FRAME + BEND + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aTag;
layout(location=3) in vec4 iR; layout(location=4) in vec2 iS;
uniform vec4 uShoal[6]; uniform vec4 uForm[6];              // middle+radius; how much of a ball it is, stretch, speed, fish length
out vec3 vP,vN; out float vPath,vSide,vU;
vec3 at(float t){
  int s=int(iS.x);vec4 c=uShoal[s],f=uForm[s];float R=c.w;
  float r=(.30+.70*sqrt(iR.x)),h=(iR.y-.5)*2.,a=iR.z*6.2832+t*f.z/(R*r)*(.75+.5*iR.w);
  float squeeze=sqrt(max(1.-h*h,.05));
  vec3 ball=vec3(cos(a)*r*squeeze,h*.85+.12*sin(a*2.+h*3.),sin(a)*r*squeeze)*R;
  float l=fract(iR.z+t*f.z*.045/f.y)-.5;                    // or a river of them, going somewhere
  vec3 river=vec3(l*f.y*R*5.,(sin(l*7.+t*.23)*.55+h*.32*(1.2-abs(l)*2.)*squeeze)*R,(cos(l*5.+t*.17)*.6+(iR.x-.5)*.75)*R);
  vec3 p=mix(river,ball,f.x);
  p+=.10*R*sin(vec3(1.7,2.3,1.9)*(t*.6+iR.w*6.)+iR.xyz*9.)*.4;
  return c.xyz+p;
}
void main(){
  float t=uT;vec3 a=at(t),f=normalize(at(t+.06)-a+vec3(1e-4,0.,0.));float L=uForm[int(iS.x)].w*(.8+.4*iS.y);
  vec3 r=normalize(cross(f,vec3(0.,1.,0.))),u=cross(r,f),p=aP;p.x+=sin(t*11.+iR.w*40.-(.5-p.z)*4.)*.06*(.5-p.z);
  a.y=min(a.y,uSea.x-.35-L);
  float dry=faceZ(a.x,a.y)-a.z;a.z-=max(0.,L*.8-dry);       // nobody falls out
  L*=smoothstep(2.4,4.6,length(a-uCam));vP=a+(r*p.x+u*p.y+f*p.z)*L;vN=r*aN.x+u*aN.y+f*aN.z;vSide=aN.y;vU=p.y;
  gl_Position=seen(vP,vPath);
}`;
export const shoalFS = FRAME + LIT + `
in vec3 vP,vN; in float vPath,vSide,vU; out vec4 o; uniform float uUnder;
void main(){vec3 n=normalize(vN),v=normalize(uCam-vP);if(dot(n,v)<0.)n=-n;float back=smoothstep(.02,.07,vU);
  vec3 al=mix(vec3(.55,.60,.60),vec3(.03,.07,.08),back);vec3 c=light(vP,n,v,al,0.,uUnder>.5?0.:vPath);
  float fl=pow(max(dot(reflect(-LW,n),v),0.),6.)+.5*pow(max(dot(reflect(-v,n),normalize(vec3(.1,.35,.9))),0.),5.);
  c+=bodyLight(uSea.x-vP.y)*fl*3.*(1.-back)*vec3(1.1,1.,.9);o=vec4(c,vPath+.001);}`;

// ── things that only hang there ──
export const jellyVS = FRAME + BEND + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aTag; layout(location=3) in vec4 iPos; layout(location=4) in vec4 iR;
out vec3 vP,vN; out vec4 vTag; out float vPath; flat out vec4 vR;
void main(){
  float t=uT*(.55+.3*iR.x)+iR.y*6.28,b=pow(.5+.5*sin(t*2.),2.);vec3 p=aP,n=aN;
  if(aTag.x<.5){float k=aTag.y;p.xz*=1.-.30*b*k*k;p.y+=.10*b*(1.-k)-.08*b*k;}
  else{float k=aTag.y;p.xz*=1.-.25*b;p.xz+=vec2(sin(k*7.-t*1.6+aTag.w*5.),cos(k*6.-t*1.3+aTag.w*7.))*.16*k*(aTag.x>1.5?1.4:1.);p.x+=.25*k*sin(t*.4);n=vec3(0.,0.,1.);}
  float a=.35*sin(uT*.13+iR.z*9.);p.xy=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xy;
  vec3 c=iPos.xyz+vec3(sin(uT*.05+iR.w*20.)*2.,sin(uT*.09+iR.x*30.)*1.6,0.);
  c.y=min(c.y,uSea.x-iPos.w*1.2);vP=c+p*iPos.w;vN=n;vTag=aTag;vR=iR;gl_Position=seen(vP,vPath);
  if(iPos.y>uSea.x)gl_Position=vec4(2.,2.,2.,1.);
}`;
export const jellyFS = FRAME + LIT + `
in vec3 vP,vN; in vec4 vTag; in float vPath; flat in vec4 vR; out vec4 o; uniform float uDither;
void main(){
  vec3 n=normalize(vN),v=normalize(uCam-vP);float ed=1.-abs(dot(n,v)),al;vec3 b=bodyLight(uSea.x-vP.y),tint=mix(vec3(1.5,.72,.62),vec3(1.25,.85,1.25),vR.z),c;
  if(vTag.x<.5){al=.22+.75*ed*ed+.3*smoothstep(.92,1.,vTag.y);float rib=pow(abs(cos(vTag.z*8.)),14.);c=tint*b*(.55+2.2*ed+1.1*rib*vTag.y);al+=.35*rib*vTag.y;}
  else{al=vTag.x>1.5?.55*(1.-vTag.y):.42*(1.-vTag.y);c=tint*b*1.5;}
  c+=tint*exp(-vPath*.12)*.10*uLight.w;
  if(al<fract(texelFetch(uNoise,ivec2(gl_FragCoord.xy)&255,0).b+uDither))discard;
  o=vec4(c,vPath+.001);
}`;
export const kelpVS = FRAME + BEND + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aTag; layout(location=3) in vec4 iPos; layout(location=4) in vec4 iR;
out vec3 vP,vN; out vec4 vTag; out float vPath;
void main(){
  float L=min(iPos.w,uSea.x*.86),y=aP.y;L*=1.-uPart*smoothstep(26.,16.,abs(iPos.x-9.));vec3 p=vec3(aP.x,0.,aP.z)*max(L,min(iPos.w,5.)*.5)*1.15,g=vec3(iPos.x,sandY(iPos.z),iPos.z);
  float s=uT*.35+iPos.x*.05+iR.x*3.;vec2 sway=vec2(sin(s-y*2.2)*.16+sin(s*.41+iR.y*9.)*.10,cos(s*.8-y*2.)*.09)*y*y*L;
  vP=g+vec3(sway.x,y*L*(1.-.06*y),sway.y)+p;vP.z=min(vP.z,faceZ(vP.x,vP.y)-.25);vN=aN;vTag=aTag;gl_Position=seen(vP,vPath);if(uSea.x<.7)gl_Position=vec4(2.,2.,2.,1.);
}`;
export const kelpFS = FRAME + LIT + `
in vec3 vP,vN; in vec4 vTag; in float vPath; out vec4 o; uniform float uUnder;
void main(){vec3 n=normalize(vN),v=normalize(uCam-vP);if(dot(n,v)<0.)n=-n;vec3 b=bodyLight(uSea.x-vP.y);
  vec3 c=light(vP,n,v,vec3(.10,.085,.028),.4,uUnder>.5?0.:vPath)+b*vec3(.75,.50,.10)*(.25+.75*abs(dot(n,LW)))*.55;o=vec4(c,vPath+.001);}`;

// ── the fleet, moored in the bay this morning, now some way up ──
export const shipVS = FRAME + BEND + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec4 aTag; layout(location=3) in vec4 iPos; layout(location=4) in vec4 iFwd;
out vec3 vP,vN; out vec4 vTag; out float vPath;
void main(){
  vec3 p=aP,n=aN;
  float a=iFwd.w,b=.05*sin(uT*.5+iPos.z);vec3 f=normalize(vec3(iFwd.x,a,iFwd.z)),r=normalize(cross(f,vec3(b,1.,0.))),u=cross(r,f);
  vP=iPos.xyz+(r*p.x+u*p.y+f*p.z)*iPos.w;vN=r*n.x+u*n.y+f*n.z;vTag=aTag;
  gl_Position=seen(vP,vPath);
}`;
export const shipFS = FRAME + LIT + `
in vec3 vP,vN; in vec4 vTag; in float vPath; uniform float uUnder; out vec4 o;
void main(){
  vec3 n=normalize(vN),v=normalize(uCam-vP);if(dot(n,v)<0.)n=-n;float g=texture(uNoise,vec2(vTag.y*3.,vTag.z*6.)).r;
  vec3 al=vec3(.13,.085,.05)*(.5+g)*(.35+.65*smoothstep(0.,.18,fract(vTag.z*7.)));if(vTag.x>2.5)al=mix(vec3(.50,.045,.035),vec3(.62,.55,.42),step(.5,fract(vTag.z*4.5)));
  o=vec4(light(vP,n,v,al,.1,uUnder>.5?0.:vPath),vPath+.001);
}`;
