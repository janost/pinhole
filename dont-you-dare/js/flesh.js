// The cat: skin meshes from flesh.bin, and fur grown on them at load. A strand is an instanced ribbon that turns to the camera.
import { gl, mesh, program, use, set, draw } from './gl.js';
import { COMMON, EYE_VS, EYE_FS, HAND_VS, HAND_FS } from './shaders.js';
import { sub, mul, add, dot, norm, cross, mix, smooth, clamp, rng, trs, qrot, qmul, qaxis, qnorm, qconj, qid, qbasis, len } from './math.js';

const SKIN = `
uniform mat4 uModel,uModel2;uniform vec4 uPush;
vec3 squash(vec3 w,out float k){k=0.;if(uPush.w<=0.)return w;vec3 d=w-uPush.xyz;float r=length(d);k=smoothstep(uPush.w*1.022,uPush.w*.992,r);return r<uPush.w?uPush.xyz+d/max(r,1e-5)*uPush.w:w;}
`;
const SKIN_VS = COMMON + SKIN + `layout(location=0) in vec3 aPos;layout(location=1) in vec4 aNor;layout(location=2) in vec4 aCol;out vec3 vP,vN,vL;out vec4 vC;out float vK;
void main(){float h=aCol.a;vec4 a=uModel*vec4(aPos,1),b=uModel2*vec4(aPos,1);vec3 w=mix(b.xyz,a.xyz,h);vP=squash(w,vK);vN=mix(mat3(uModel2)*aNor.xyz,mat3(uModel)*aNor.xyz,h);vC=aCol;vL=aPos;gl_Position=uVP*vec4(vP-uCam,1);}`;
// Lamp, fire, the moon through the window, and what comes back off the globe.
const FURLIGHT = `
uniform vec4 uBall;uniform float uGlowE;
vec3 LP[4];vec3 LC[4];
void lights(vec3 p){vec3 d=uLampP-p;LP[0]=normalize(d);LC[0]=LAMPC*uLamp*min(.40/(dot(d,d)+.02),2.6)*1.25;d=vec3(-1.95,-.35,1.9)-p;LP[1]=normalize(d);LC[1]=vec3(1.,.36,.10)*uFire*1.1/(dot(d,d)+.25);
 LP[2]=normalize(uMoon-p);LC[2]=MOONC*uLamp*.42*smoothstep(1.3,.2,p.z);d=uBall.xyz-p;LP[3]=normalize(d);LC[3]=vec3(.62,.80,1.)*(.10+.90*uLamp)*.0062/(dot(d,d)+.012);}
`;
const SKIN_FS = COMMON + FURLIGHT + `in vec3 vP,vN,vL;in vec4 vC;in float vK;out vec4 o;uniform vec3 uOut;
void main(){vec3 n=normalize(vN),V=normalize(vP-uCam);lights(vP);float pink=vC.g;
 vec3 alb=mix(vec3(.012,.010,.010),vec3(.62,.55,.50),vC.r);alb=mix(alb,(pink>.75?vec3(.80,.36,.33):vec3(.34,.15,.13)),pink>.75?pink:pink*1.6);float b=n3(vL*26.);if(pink>.4){alb*=.82+.30*b;alb=mix(alb,vec3(.88,.50,.45),vK*.60);}
 vec3 c=vec3(0);for(int i=0;i<4;i++){float nl=dot(n,LP[i]);vec3 w=mix(vec3(.15),vec3(.55,.25,.18),pink);c+=alb*LC[i]*max(vec3(0),(nl+w)/(1.+w));if(pink>.4)c+=LC[i]*ggx(n,-V,LP[i],.38)*.05;}
 c+=alb*vec3(.035,.026,.024)*(.4+.6*uLamp);c*=mix(1.,.55,step(pink,.3));
 o=vec4(min(haze(c,length(vP-uCam)),24.)*uOut.x,uOut.y);}`;
const SEG = 4;
const FUR_VS = COMMON + SKIN + FURLIGHT + `layout(location=1) in vec4 aNor;layout(location=4) in vec4 aRoot;layout(location=5) in vec4 aDir;layout(location=6) in vec4 aTint;
uniform float uPx,uWide,uPuff,uLight,uSegs;uniform vec3 uWind;out vec3 vC;
void main(){float t=float(gl_VertexID>>1)/uSegs,sd=float(gl_VertexID&1)*2.-1.;float L=aRoot.w*(1.+uPuff*.35),id=aDir.w*.5+.5,h=aTint.b;
 vec3 nn=aNor.xyz,dir=normalize(aDir.xyz+nn*uPuff*.9);vec3 bend=vec3(0,-.30,0)*(1.-uPuff)+uWind*(.4+id)-nn*.22*(1.-uPuff);
 vec3 lp=aRoot.xyz+L*(dir*t+bend*t*t*min(1.,L*.6)),tg=normalize(dir+bend*2.*t*min(1.,L*.6));
 vec3 w=mix((uModel2*vec4(lp,1)).xyz,(uModel*vec4(lp,1)).xyz,h),T=normalize(mix(mat3(uModel2)*tg,mat3(uModel)*tg,h)),N=normalize(mix(mat3(uModel2)*nn,mat3(uModel)*nn,h));
 float k;w=squash(w,k);vec3 V=w-uCam;float z=length(V);V/=z;vec3 S=normalize(cross(T,V));float wd=max(uWide*length(uModel[0])*(1.-t*t*.92),z*uPx*.42*(1.-t*.6));
 lights(w);vec3 alb=mix(vec3(.020,.016,.014),vec3(.80,.74,.68),aTint.r)*(.75+.5*id);alb=mix(alb,vec3(.55,.40,.37),aTint.g);vec3 c=vec3(0);float dk=mix(.22,1.,t);
 for(int i=0;i<4;i++){float tl=dot(T,LP[i]),nl=dot(N,LP[i]),occ=smoothstep(-.35,.55,nl);float df=sqrt(max(0.,1.-tl*tl))*(.35+.65*max(nl,0.));vec3 H=normalize(LP[i]-V);float th=dot(T,H),sh=sqrt(max(0.,1.-th*th));
  float th2=dot(normalize(T+N*.22),H),s2=sqrt(max(0.,1.-th2*th2));float rim=pow(max(dot(V,LP[i]),0.),5.)*smoothstep(-.9,.1,nl);
  c+=LC[i]*(alb*df*occ+occ*mix(vec3(.052,.050,.050)*pow(sh,70.)+vec3(.050,.034,.024)*pow(s2,16.),vec3(.05)*pow(sh,30.),aTint.r)+rim*t*mix(vec3(.10,.07,.05),vec3(.9,.75,.6),aTint.r)*.55);}
 c+=alb*vec3(.055,.042,.038)*(.4+.6*uLamp);
 vC=min(haze(c*dk,z)*uLight,vec3(12.));gl_Position=uVP*vec4(w+S*sd*wd-uCam,1);}`;
const FUR_FS = `in vec3 vC;out vec4 o;uniform vec3 uOut;void main(){o=vec4(vC*uOut.x,uOut.y);}`;
const FDEPTH_VS = SKIN + `layout(location=0) in vec3 aPos;layout(location=1) in vec4 aNor;layout(location=2) in vec4 aCol;uniform mat4 uSM,uUp;void main(){vec3 p=aPos+aNor.xyz*aCol.b*1.6;vec3 w=mix((uModel2*vec4(p,1)).xyz,(uModel*vec4(p,1)).xyz,aCol.a);gl_Position=uSM*(uUp*vec4(w,1));}`;

export const EYE = [2.05, .02, 1.02], EYE_R = 1.2;
const parts = {}, P = {};
let eyeball, whiskers;

export function fleshPrograms() {
  P.skin = program('skin', SKIN_VS, SKIN_FS); P.fur = program('fur', FUR_VS, FUR_FS); P.depth = program('fdepth', FDEPTH_VS, 'void main(){}');
  P.eye = program('eye', EYE_VS, EYE_FS); P.hand = program('hand', HAND_VS, HAND_FS); P.hdepth = program('hdepth', `layout(location=0) in vec3 aPos;uniform mat4 uModel,uSM,uUp;void main(){gl_Position=uSM*(uUp*(uModel*vec4(aPos,1)));}`, 'void main(){}');
}
// Which way the hair lies. Returns an unnormalised tangent field.
const FLOW = {
  head: p => { const x = Math.abs(p[0]), s = Math.sign(p[0]) || 1; let f = norm(sub(p, [0, -1.35, 3.6])); const n = smooth(-1.5, -5.5, p[2] + p[1] * .3); f = add(mul(f, 1 - n), mul([s * .1, -.85, -.6], n)); if (p[1] > 3.6 && x > 1) f = [s * .35, 1, -.1]; const c = smooth(1.5, 3.5, x) * smooth(1, -1, p[1]); return add(f, mul([s * .25, -.55, -.2], c)); },
  body: p => { const s = Math.sign(p[0]) || 1; return [s * .12, -1, p[2] < -8 ? -.6 : .15]; },
  paw: p => { const k = smooth(-1.5, -4, p[2]); return add(mul([p[0] * .12, 1, .35], 1), mul([0, 0, .9], k)); },
};
function grow(name, m, count, rnd) {
  const { P: pos, N, C, I } = m, nt = I.length / 3, cum = new Float32Array(nt); let s = 0;
  for (let i = 0; i < nt; i++) { const a = I[i * 3] * 3, b = I[i * 3 + 1] * 3, c = I[i * 3 + 2] * 3; const u = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], v = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]]; const L = C[I[i * 3] * 4 + 2]; const front = name === 'head' ? (pos[a + 2] > -3 ? 1.5 : .5) : name === 'paw' ? (pos[a + 2] > -8 ? 1 : .45) : 1; s += L < 1 ? 0 : len(cross(u, v)) * front * (L < 40 ? 1.7 : 1); cum[i] = s; }
  const root = new Float32Array(count * 4), dir = new Int8Array(count * 4), nor = new Int8Array(count * 4), tint = new Uint8Array(count * 4);
  for (let k = 0; k < count; k++) {
    const r = rnd() * s; let lo = 0, hi = nt - 1; while (lo < hi) { const q = lo + hi >> 1; cum[q] < r ? lo = q + 1 : hi = q; }
    let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, i = [I[lo * 3], I[lo * 3 + 1], I[lo * 3 + 2]];
    const g = (A, n, e) => A[i[0] * n + e] * w + A[i[1] * n + e] * u + A[i[2] * n + e] * v;
    const p = [g(pos, 3, 0), g(pos, 3, 1), g(pos, 3, 2)], n = norm([g(N, 4, 0), g(N, 4, 1), g(N, 4, 2)]); const c = [0, 1, 2, 3].map(e => g(C, 4, e) / 255);
    const f = FLOW[name](p), t = norm(sub(f, mul(n, dot(f, n)))), id = rnd(), L = c[2] * 4 * (.65 + .6 * rnd());
    const j = [rnd() - .5, rnd() - .5, rnd() - .5], d = norm(add(add(t, mul(n, name === 'paw' ? .42 : .38 + .15 * id)), mul(j, .34)));
    root.set([p[0], p[1], p[2], L], k * 4); for (let e = 0; e < 3; e++) { dir[k * 4 + e] = d[e] * 127; nor[k * 4 + e] = n[e] * 127; } dir[k * 4 + 3] = (id * 2 - 1) * 127;
    const wh = c[0] > rnd() * .6 + .2 ? 1 : 0; tint.set([wh * 255, c[1] > .4 ? 255 : 0, name === 'body' ? 0 : c[3] * 255, 0], k * 4);
  }
  return { root, dir, nor, tint };
}
// Long hairs that are placed by hand: whiskers, eyebrows, the white tufts in the ears.
function longHairs(rnd) {
  const root = [], dir = [], nor = [], tint = []; const add1 = (p, L, d, w, n = [0, 0, 1]) => { d = norm(d); root.push(...p, L); dir.push(...d.map(v => v * 127), (rnd() * 2 - 1) * 127); nor.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); tint.push(w, 0, 255, 0); };
  for (const s of [-1, 1]) {
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) add1([s * (1.25 + k * .24), -1.72 - r * .28, 3.35 - k * .34 - r * .05], 4.6 + 2.4 * rnd() - k * .3, [s * (1 + .1 * rnd()), .34 - r * .19 + .1 * rnd(), .38 - k * .16], 255);
    for (let k = 0; k < 4; k++) add1([s * (1.7 + k * .3), 1.35 + .1 * k, 1.5 - .2 * k], 3 + rnd(), [s * (.35 + .2 * k), 1, .25], 255);
    for (let k = 0; k < 260; k++) { const t = rnd(), u = rnd() - .5; add1([s * (2.4 + 1.1 * t + u * 1.6), 3.3 + 2.6 * t, -1.9 - .6 * Math.abs(u) - .3 * t], 1.1 + 1.5 * rnd(), [s * (-.35 + rnd() * .9), .6 + .5 * rnd(), .55 + .5 * rnd()], 200, [0, .3, 1]); }
  }
  return { root: new Float32Array(root), dir: new Int8Array(dir), nor: new Int8Array(nor), tint: new Uint8Array(tint) };
}
const strandMesh = (h, segs) => { const m = mesh({ aNor: [h.nor, 4, true, 1], aRoot: [h.root, 4, false, 1], aDir: [h.dir, 4, true, 1], aTint: [h.tint, 4, true, 1] }, null, gl.TRIANGLE_STRIP); m.count = segs * 2 + 2; m.segs = segs; return m; };

export async function loadFlesh(quality) {
  const buf = await (await fetch(new URL('../flesh.bin', import.meta.url))).arrayBuffer(), n = new DataView(buf).getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), b = 4 + n, rnd = rng(11);
  for (const k in info) {
    const e = info[k], q = new Int16Array(buf, b + e.p, e.n * 3), pos = new Float32Array(e.n * 3); for (let i = 0; i < pos.length; i++) pos[i] = q[i] * e.s;
    const N = new Int8Array(buf, b + e.q, e.n * 4), C = new Uint8Array(buf, b + e.c, e.n * 4), I = new (e.w === 2 ? Uint16Array : Uint32Array)(buf, b + e.i, e.ni);
    const m = parts[k] = mesh({ aPos: [pos, 3], aNor: [N, 4, true], aCol: [C, 4, true] }, I);
    const count = { head: 52000, body: 20000, paw: 26000 }[k]; if (count) m.fur = strandMesh(grow(k, { P: pos, N, C, I }, Math.round(count * quality), rnd), SEG);
    if (k !== 'hand') await new Promise(r => setTimeout(r));
  }
  whiskers = strandMesh(longHairs(rnd), 9);
  // unit sphere for the eyes and the tea
  const S = 40, p = [], ix = []; for (let j = 0; j <= S / 2; j++) for (let i = 0; i <= S; i++) { const a = j / (S / 2) * Math.PI, c = i / S * Math.PI * 2; p.push(Math.sin(a) * Math.cos(c), Math.sin(a) * Math.sin(c), Math.cos(a)); }
  for (let j = 0; j < S / 2; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i; ix.push(a, a + S + 1, a + 1, a + 1, a + S + 1, a + S + 2); }
  eyeball = mesh({ aPos: [new Float32Array(p), 3] }, new Uint16Array(ix));
  return { ball: eyeball };
}

// Matrices for a pose. cat = { p, q, body: {p, q}, paws: [{ p, q, on, side }], gaze, pupil, lid, shine }
const CM = .01;
export function pose(cat) {
  const head = trs(cat.p, cat.q, CM), body = trs(cat.body.p, cat.body.q, CM);
  return { head, body, paws: cat.paws.map(w => { const m = trs(w.p, w.q, CM * 1.22); if (w.side < 0) for (let i = 0; i < 3; i++) m[i] = -m[i]; return { m, on: w.on, side: w.side }; }), cat };
}
// v: uniforms shared by the view. o: { head, paws, px (radians per pixel), lod, push }
export function drawCat(v, ps, o) {
  const { cat } = ps, dist = Math.max(.02, len(sub(v.uCam, cat.p))), size = .12 / dist / o.px; // head size in pixels
  const strands = (m, M, M2, detail, extra = {}) => {
    const n = Math.round(clamp(detail) * m.fur.inst); if (n < 200) return;
    use(P.fur, v); set({ uModel: M, uModel2: M2, uPx: o.px, uSegs: SEG, uWide: .0105 / Math.sqrt(Math.max(.05, n / m.fur.inst)), uPuff: cat.puff, uWind: cat.wind, uLight: 1, ...extra }); draw(m.fur, n);
  };
  gl.disable(gl.CULL_FACE);
  if (o.head) {
    use(P.skin, v); set({ uModel: ps.head, uModel2: ps.body, uPush: [0, 0, 0, 0] }); draw(parts.head);
    set({ uModel: ps.body, uModel2: ps.body }); draw(parts.body);
    const e = { uPush: [0, 0, 0, 0] }; strands(parts.head, ps.head, ps.body, size / 420 * o.lod, e); strands(parts.body, ps.body, ps.body, size / 420 * o.lod, e);
    if (size > 60) { use(P.fur, v); set({ uModel: ps.head, uModel2: ps.head, uPx: o.px, uSegs: 9, uWide: .011, uPuff: cat.puff * .2, uWind: mul(cat.wind, .3), uLight: 1, uPush: [0, 0, 0, 0] }); draw(whiskers); }
    if (size > 8) for (const s of [-1, 1]) {
      const m = Float32Array.from(ps.head), c = [EYE[0] * s, EYE[1], EYE[2]]; for (let i = 0; i < 3; i++) { m[12 + i] += m[i] * c[0] + m[4 + i] * c[1] + m[8 + i] * c[2]; } for (let i = 0; i < 12; i++) m[i] *= EYE_R;
      use(P.eye, v); set({ uModel: m, uGaze: cat.gaze[s < 0 ? 0 : 1], uPupil: cat.pupil, uLid: cat.lid, uShine: cat.shine, uGlowE: cat.glow, uSide: s }); draw(eyeball);
    }
  }
  if (o.paws) for (const w of ps.paws) {
    if (!w.on) continue; const d = Math.max(.03, len(sub(v.uCam, [w.m[12], w.m[13], w.m[14]]))), sz = .05 / d / o.px, push = o.push;
    gl.frontFace(w.side < 0 ? gl.CW : gl.CCW);
    use(P.skin, v); set({ uModel: w.m, uModel2: w.m, uPush: push }); draw(parts.paw); strands(parts.paw, w.m, w.m, sz / 200 * o.lod, { uPush: push });
    gl.frontFace(gl.CCW);
  }
}
export function drawHand(v, M, push) { gl.disable(gl.CULL_FACE); use(P.hand, v); set({ uModel: M, uPush: push }); draw(parts.hand); }
// Everything that can get between the lamp and the globe, for the shadow maps.
export function castFlesh(sm, up, ps, hand, head = true) {
  use(P.depth, { uSM: sm, uUp: up, uPush: [0, 0, 0, 0] }); if (head) { set({ uModel: ps.head, uModel2: ps.body }); draw(parts.head); set({ uModel: ps.body, uModel2: ps.body }); draw(parts.body); }
  for (const w of ps.paws) if (w.on) { set({ uModel: w.m, uModel2: w.m }); draw(parts.paw); }
  if (hand) { use(P.hdepth, { uSM: sm, uUp: up, uModel: hand }); draw(parts.hand); }
}
