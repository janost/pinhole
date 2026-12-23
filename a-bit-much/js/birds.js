// The two birds. A bird is a spine with a radius, shingled with small feathers from the tail to the head,
// so drawing them in order is enough and nothing needs a depth buffer. Legs, beak and eyes are feathers too, as far
// as the renderer is concerned.
import { program, mesh, rng, clamp, mix, smooth, norm, cross, sub, dot, add, TAU } from './gl.js';

const COLS = 2, ROWS = 5, DYN = 12, STA = 8;

const VS = `
layout(location=0) in vec2 iv;                 // across -1..1, along 0..1
layout(location=1) in vec4 iP;                 // position, length
layout(location=2) in vec4 iD;                 // direction, width
layout(location=3) in vec4 iN;                 // normal, curl
layout(location=4) in vec4 iA;                 // colour facing the light, pattern
layout(location=5) in vec4 iB;                 // colour at a slant, seed
uniform mat4 uVP; uniform vec3 uCam, uLight;
out vec2 v; out vec3 vP, vX, vD; flat out vec4 fA, fB; flat out vec2 fS;
void main(){
  vec3 D=iD.xyz, N=iN.xyz, X=normalize(cross(D,N)); float u=iv.y, c=iN.w;
  vec3 P=iP.xyz + D*u*iP.w + X*iv.x*iD.w + N*(c*u*u*iP.w - iv.x*iv.x*iD.w*.35);
  v=iv; vP=P; vX=X; vD=normalize(D+N*2.*c*u); fA=iA; fB=iB; fS=vec2(iP.w,iD.w);
  gl_Position=uVP*vec4(P,1);
}`;

const FS = `
in vec2 v; in vec3 vP, vX, vD; flat in vec4 fA, fB; flat in vec2 fS;
uniform vec3 uCam, uLight, uAmb, uKey, uRim; uniform float uGain, uBlink, uHue, uFade;
out vec4 o;
vec3 hue(vec3 c,float a){ const vec3 k=vec3(.57735); float s=sin(a), q=cos(a); return max(c*q+cross(k,c)*s+k*dot(k,c)*(1.-q),0.); }
float h(float n){ return fract(sin(n*127.1+fB.w*311.7)*43758.5453); }
void main(){
  float x=v.x, y=v.y, ax=abs(x), k=fA.w, a; vec3 A=fA.rgb, B=fB.rgb;
  vec3 N=normalize(cross(vX,vD)), V=normalize(uCam-vP); if(dot(N,V)<0.) N=-N;
  float fw=fwidth(x)*1.2+.001, fy=fwidth(y)*1.2+.001;
  if(k>8.5){                                   // a disc of plain dark, to fill him in
    float r=length(vec2(x,y*2.-1.)); a=smoothstep(1.,1.-fw,r);
    vec3 c=A*(uAmb+uKey*.12*uGain); o=vec4(c*a,a)*uFade; return;
  }
  if(k>7.5){                                   // eye
    vec2 q=vec2(x,y*2.-1.); float r=length(q); a=smoothstep(1.,1.-fw,r);
    float lid=step(uBlink*2.2-1.1,q.y*-1.);
    vec3 c=mix(vec3(.10,.045,.015),vec3(.004),smoothstep(.70,.60,r)); c=mix(vec3(.14,.13,.12),c,lid);
    c+=lid*1.4*smoothstep(.26,.1,length(q-vec2(-.28,.34)))*(uKey*.6*uGain+uAmb); o=vec4(c*a,a)*uFade; return;
  }
  if(k>6.5){                                   // legs and beak: round, bare
    float w=mix(1.,fB.w,y); a=smoothstep(w,w-fw,ax)*smoothstep(1.,1.-fy,y); float s=ax/w;
    vec3 n=normalize(vX*x/w+N*sqrt(max(1.-s*s,0.))); vec3 L=normalize(uLight-vP);
    vec3 c=A*(uAmb*1.2+uKey*uGain*(max(dot(n,L),0.)*.5+pow(max(dot(n,normalize(L+V)),0.),20.)*.25)); 
    c*=.8+.2*step(.35,fract(y*fS.x*110.)); o=vec4(c*a,a)*uFade; return;
  }
  // outline of a feather: narrow at the root, round at the end, a little frayed
  float barb=y*fS.x/fS.y*7.-ax*3.6, id=floor(barb*1.6), fray=(h(id)-.5);
  float w, tip=1.; vec3 rach=vec3(1);
  if(k>3.5&&k<4.5){ w=y<.70?.09:.09+.91*sqrt(max(1.-pow((y-.87)/.17,2.),0.)); }  // crest: a bare stalk with a small fan on it
  else w=mix(.55,1.,smoothstep(0.,.45,y))*sqrt(max(1.-pow(max(y-.45,0.)/(.55+fray*.05),2.),0.));
  w*=1.+fray*.05*smoothstep(10.,40.,1./fw); a=smoothstep(w+fw*.5,w-fw*.5,ax); if(a<.004) discard;
  vec3 T=normalize(vX*sign(x)*.8+vD*.7), L=normalize(uLight-vP), H=normalize(L+V);
  float th=dot(T,H), nh=max(dot(N,H),0.), nl=max(dot(N,L),0.), rim=pow(1.-max(dot(N,V),0.),3.);
  float g=.75+.5*h(id+9.), sh=clamp((1.-nh)*2.2,0.,1.), pat=1.;
  vec3 c=mix(A,B,sh); float gloss=1.;
  if(k<.5){ c*=mix(1.,.45,smoothstep(.62,.95,max(y,ax*.8))); }                    // small iridescent, dark at the edge
  else if(k<1.5){ c=mix(c,vec3(.004,.02,.012),smoothstep(.66,.80,length(vec2(x,(y-.5)*1.9)))); } // gold scale with a black rim
  else if(k<2.5){ float b=smoothstep(-.25,.25,sin(y*17.+ax*3.+fB.w*20.+fray*1.5)); c=mix(A,B,b); gloss=.12; } // barred wing
  else if(k<3.5){ c=mix(A,B,smoothstep(.55,1.,y)); gloss=.18; c=mix(c,vec3(.45,.38,.25),smoothstep(.07,.02,ax)*.6*smoothstep(1.,.5,y)); } // quills
  else if(k<4.5){ gloss=.5; c*=mix(1.15,.22,smoothstep(.35,1.,ax/max(w,.01)))*mix(.55,1.,smoothstep(.72,.9,y)); if(y<.7) c=vec3(.10,.10,.09); }
  else { float e=smoothstep(.5,.95,max(y,ax)); c=mix(A,B,e); gloss=.12; }          // plain brown hen, pale edge
  float sheen=pow(max(1.-th*th,0.),7.)*(.3+.7*pow(nh,4.));
  float body=.10+.42*nl;
  vec3 lit=c*g*(uAmb*(.55+.45*N.y)+uKey*uGain*(body+sheen*gloss*1.1))+(c+.02)*uKey*uGain*pow(nh,40.)*gloss*.7 + uRim*rim*(.15+c)*.9;
  lit*=mix(.45,1.,smoothstep(0.,.5,y));
  if(uHue!=0.) lit=hue(lit,uHue);
  o=vec4(lit*a,a)*uFade;
}`;

/** Catmull-Rom through control rows. */
function spline(P, x, out) {
  const n = P.length - 1, s = clamp(x) * n, i = Math.min(n - 1, s | 0), t = s - i;
  const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)];
  for (let k = 0; k < out.length; k++) out[k] = .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t);
  return out;
}

// height, forward, half-width, half-height. Tail to beak.
const STAND = [[.375, -.235, .022, .018], [.385, -.16, .062, .05], [.372, -.05, .098, .088], [.365, .05, .104, .1], [.385, .13, .085, .088], [.455, .172, .05, .056], [.555, .168, .033, .036], [.645, .152, .0255, .027], [.695, .163, .0265, .029], [.712, .192, .023, .025], [.708, .216, .011, .013]];
const PROUD = [[.375, -.215, .022, .018], [.39, -.15, .065, .05], [.38, -.05, .102, .09], [.375, .045, .11, .104], [.40, .115, .094, .092], [.47, .142, .056, .058], [.565, .118, .035, .037], [.655, .098, .0265, .028], [.707, .114, .027, .029], [.722, .143, .023, .025], [.716, .167, .011, .013]];
const PECK = [[.43, -.215, .022, .018], [.425, -.145, .062, .05], [.385, -.045, .098, .088], [.35, .05, .104, .1], [.33, .135, .08, .085], [.30, .215, .05, .054], [.225, .28, .034, .036], [.14, .318, .0265, .027], [.09, .335, .0265, .029], [.058, .350, .023, .025], [.034, .360, .011, .013]];
const SLEEPY = [[.36, -.235, .022, .018], [.37, -.16, .066, .055], [.36, -.05, .106, .098], [.355, .045, .115, .112], [.375, .115, .1, .098], [.43, .14, .066, .068], [.49, .13, .043, .046], [.54, .118, .031, .033], [.57, .136, .0285, .031], [.578, .166, .024, .026], [.57, .19, .011, .013]];

const C = {
  cock: { neckA: [.004, .060, .40], neckB: [.012, .15, .42], breastA: [.004, .125, .33], breastB: [.008, .22, .25], belly: [.004, .012, .018], goldA: [.36, .40, .04], goldB: [.03, .42, .14], under: [.004, .012, .03] },
  hen: { neckA: [.05, .16, .05], neckB: [.02, .12, .10], back: [.105, .062, .036], backE: [.20, .135, .085], belly: [.42, .34, .25], bellyE: [.62, .53, .42], face: [.62, .55, .45], under: [.05, .032, .02] },
};

export class Bird {
  constructor(gl, sex) {
    this.gl = gl; this.sex = sex; this.cock = sex === 'cock';
    const iv = [], idx = [];
    for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) iv.push(c / COLS * 2 - 1, r / ROWS);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const i = r * (COLS + 1) + c; idx.push(i, i + 1, i + COLS + 1, i + COLS + 1, i + 1, i + COLS + 2); }
    this.plan();
    const n = this.list.length;
    this.dyn = new Float32Array(n * DYN);
    const sta = new Float32Array(n * STA);
    this.list.forEach((f, i) => sta.set([...f.a, f.k, ...f.b, f.seed], i * STA));
    const m = mesh(gl, { 0: [new Float32Array(iv), 2] }, new Uint32Array(idx));
    gl.bindVertexArray(m.vao);
    const buf = (data, usage, first, count) => {
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage);
      for (let i = 0; i < count; i++) { gl.enableVertexAttribArray(first + i); gl.vertexAttribPointer(first + i, 4, gl.FLOAT, false, count * 16, i * 16); gl.vertexAttribDivisor(first + i, 1); }
      return b;
    };
    this.dynBuf = buf(this.dyn, gl.DYNAMIC_DRAW, 1, 3); buf(sta, gl.STATIC_DRAW, 4, 2);
    gl.bindVertexArray(null);
    this.m = m; this.prog = Bird.prog ??= program(gl, VS, FS);
    this.pose = { pos: [0, 0, 0], yaw: 0, scale: this.cock ? 1 : .86, proud: 0, peck: 0, sleepy: 0, look: 0, tilt: 0, wings: 0, puff: 0, stride: 0, step: 0, stub: 0, blink: 0, bob: 0 };
  }

  /** Decides where every feather grows, once, on the resting bird. */
  plan() {
    const { cock } = this, rand = rng(cock ? 7 : 23), L = this.list = [], c = cock ? C.cock : C.hen;
    const put = o => L.push({ a: [0, 0, 0], b: [0, 0, 0], seed: rand(), k: 0, ...o });
    // legs first: everything else hangs over them
    for (const s of [-1, 1]) {
      const a = cock ? [.20, .17, .14] : [.18, .15, .12];
      for (let j = 0; j < 4; j++) put({ part: 'toe', s, j, k: 7, a, seed: .35 });
      put({ part: 'shin', s, k: 7, a, seed: .8 });
      put({ part: 'thigh', s, k: cock ? 5 : 5, a: cock ? [.030, .020, .013] : c.back, b: cock ? [.055, .038, .024] : c.backE });
    }
    // tail: a stub for him, a short fan for her
    for (let i = 0; i < 13; i++) put({ part: 'tail', x: i / 12 * 2 - 1, k: 3, a: cock ? [.10, .055, .03] : [.07, .042, .026], b: cock ? [.14, .09, .05] : [.26, .19, .13] });
    for (let i = 0; i < 46; i++) put({ part: 'fill', t: i / 45 * .985, k: 9, a: c.under });
    const P = [0, 0, 0, 0], Q = [0, 0, 0, 0];
    let t = .015, row = 0;
    while (t < .985) {
      spline(STAND, t, P); spline(STAND, t + .002, Q);
      const speed = Math.hypot(Q[0] - P[0], Q[1] - P[1]) / .002, neck = smooth(.42, .62, t), head = smooth(.74, .82, t);
      const fine = cock ? smooth(.36, .46, t) : 0, len = mix(mix(mix(.058, .040, fine), .026, neck), .0145, head) * (cock ? 1 : 1.08), wid = len * mix(.40, .36, neck);
      const n = Math.max(7, Math.round(TAU * (P[2] + P[3]) * .5 / (wid * 1.15)));
      for (let i = 0; i < n; i++) {
        const phi = ((i + (row & 1) * .5) / n + (rand() - .5) * .3 / n) * TAU - Math.PI, up = Math.cos(phi), side = Math.abs(Math.sin(phi));
        const f = { part: 'skin', t: t + (rand() - .5) * .006, phi, len: len * (.92 + rand() * .2), wid };
        const j = .85 + rand() * .3, tone = (x, m = j) => x.map(v => v * m);
        if (cock) {
          const breast = smooth(.56, .38, t);
          f.a = tone(c.neckA.map((v, q) => mix(v, c.breastA[q], breast))); f.b = tone(c.neckB.map((v, q) => mix(v, c.breastB[q], breast)));
          if (t < .40 && up < -.25) { f.a = tone(c.belly); f.b = tone(c.belly); f.k = 5; }
          else if (t < .37 && up > .35) { f.a = tone(c.goldA); f.b = tone(c.goldB); f.k = 1; }
          else if (t < .36) { f.a = [.34, .27, .18]; f.b = [.03, .024, .02]; f.k = 2; f.len *= 1.35; f.wing = 1; }
          if (t > .845 && side > .45) { // bare white skin above and below the eye, a dark line through it
            const y = up; if (Math.abs(y - .12) < .22) { f.a = f.b = [.01, .012, .03]; } else if (y > -.75 && y < .72) { f.a = f.b = [.75, .76, .74]; f.k = 5; f.len *= .8; }
          }
        } else {
          f.k = 5; f.a = tone(c.back); f.b = tone(c.backE, .8 + rand() * .3);
          if (t > .44 && t < .74) { f.k = 0; const w = smooth(.62, .74, t); f.a = tone(c.neckA.map((v, q) => mix(v, c.back[q] * 1.6, w))); f.b = tone(c.neckB.map((v, q) => mix(v, c.back[q] * 1.6, w))); if (up < -.45 && t > .62) { f.k = 5; f.a = tone(c.face); f.b = tone(c.face); } }
          if (t < .44 && up < -.1) { const w = smooth(-.1, -.7, up); f.a = tone(c.back.map((v, q) => mix(v, c.belly[q], w))); f.b = tone(c.backE.map((v, q) => mix(v, c.bellyE[q], w))); }
          if (t >= .74) { f.a = tone([.16, .075, .035]); f.b = tone([.22, .11, .05]); if (side > .4 && up < .5) { f.a = tone(c.face); f.b = tone(c.face); if (Math.abs(up - .12) < .16) f.a = f.b = [.05, .03, .02]; } if (up < -.3) f.a = f.b = c.face; }
          if (t < .37 && Math.abs(up) < .5) { f.k = 2; f.a = [.135, .085, .05]; f.b = [.07, .042, .026]; f.len *= 1.3; f.wing = 1; }
        }
        put(f);
      }
      t += len * .40 / speed; row++;
    }
    // quills fold along the flank, and drop when he displays. They go in just behind the wing.
    const at = L.findIndex(f => f.part === 'skin' && f.t > .30);
    const quills = [];
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) quills.push({ part: 'quill', s, i, k: 3, a: cock ? [.36, .115, .02] : [.10, .06, .036], b: cock ? [.24, .07, .015] : [.2, .14, .09], seed: rand() });
    L.splice(at, 0, ...quills);
    for (let i = 0; i < 24; i++) put({ part: 'crest', x: i / 23 * 2 - 1, j: rand(), k: 4, a: cock ? [.006, .10, .34] : [.09, .075, .03], b: cock ? [.01, .26, .28] : [.06, .10, .035] });
    for (const s of [-1, 1]) put({ part: 'eye', s, k: 8 });
    put({ part: 'jaw', k: 7, a: [.20, .18, .15], seed: .3 }); put({ part: 'beak', k: 7, a: [.30, .27, .23], seed: .12 });
  }

  /** Poses the bird and writes every feather into world space. */
  update(t, cam) {
    const p = this.pose, dyn = this.dyn, sc = p.scale, cy = Math.cos(p.yaw), sy = Math.sin(p.yaw);
    const ctl = STAND.map((s, i) => s.map((v, k) => {
      let q = v; q = mix(q, PROUD[i][k], p.proud); q = mix(q, SLEEPY[i][k], p.sleepy); q = mix(q, PECK[i][k], p.peck);
      if (k > 1) q *= 1 + p.puff * smooth(9, 3, i) * .16;
      return q;
    }));
    const breath = Math.sin(t * 1.9 + (this.cock ? 0 : 2)) * .0025;
    ctl[3][3] += breath; ctl[4][3] += breath; ctl[4][2] += breath;
    for (let i = 5; i < 11; i++) { ctl[i][1] += p.bob * smooth(4, 7, i); ctl[i][0] -= Math.abs(p.bob) * .15 * smooth(4, 7, i); }
    // the head turns about the top of the neck
    const nx = ctl[8][1], side = ctl.map(() => 0);
    for (let i = 9; i < 11; i++) { const d = ctl[i][1] - nx; side[i] = Math.sin(p.look) * d; ctl[i][1] = nx + Math.cos(p.look) * d; }
    for (let i = 8; i < 11; i++) { ctl[i][0] += p.tilt * (i - 8) * .012; }
    const P5 = ctl.map((c, i) => [side[i], c[0], c[1], c[2], c[3]]);
    const world = (x, y, z) => [p.pos[0] + (x * cy + z * sy) * sc, p.pos[1] + y * sc, p.pos[2] + (-x * sy + z * cy) * sc];
    const turn = v => [v[0] * cy + v[2] * sy, v[1], -v[0] * sy + v[2] * cy];
    const a = [0, 0, 0, 0, 0], b = [0, 0, 0, 0, 0];
    const frame = x => {
      spline(P5, x, a); spline(P5, Math.min(1, x + .004), b); if (x > .995) spline(P5, x - .004, a);
      const T = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), w = smooth(.76, .84, x) * p.look, S0 = [Math.cos(w), 0, -Math.sin(w)];
      const U = norm(cross(T, S0)), S = norm(cross(U, T));
      return { T, U, S, x: a[0], y: a[1], z: a[2], rx: a[3], ry: a[4] };
    };
    const cache = new Map(), at = x => { const k = Math.round(x * 400); let f = cache.get(k); if (!f) cache.set(k, f = frame(k / 400)); return f; };
    let o = 0;
    const out = (P, len, D, wid, N, curl) => {
      const w = world(...P), d = turn(D), n = turn(N);
      dyn[o++] = w[0]; dyn[o++] = w[1]; dyn[o++] = w[2]; dyn[o++] = len * sc; dyn[o++] = d[0]; dyn[o++] = d[1]; dyn[o++] = d[2]; dyn[o++] = wid * sc; dyn[o++] = n[0]; dyn[o++] = n[1]; dyn[o++] = n[2]; dyn[o++] = curl;
    };
    const hide = () => out([0, -9, 0], 0, [0, 1, 0], 0, [0, 0, 1], 0);
    // the camera in the bird's own space, for things that always face it
    const cl = (() => { const d = sub(cam, p.pos); return [(d[0] * cy - d[2] * sy) / sc, d[1] / sc, (d[0] * sy + d[2] * cy) / sc]; })();
    const facing = (P, D) => { const v = norm(sub(cl, P)); return norm(sub(v, D.map(q => q * dot(v, D)))); };
    const rod = (A, B, w) => { const d = sub(B, A), l = Math.hypot(...d), D = norm(d); out(A, l, D, w, facing(A, D), 0); };
    const head = at(.875), rump = at(.06);
    for (const f of this.list) {
      if (f.part === 'skin') {
        const s = at(f.t), cu = Math.cos(f.phi), su = Math.sin(f.phi);
        let N = norm([s.U[0] * cu / s.ry + s.S[0] * su / s.rx, s.U[1] * cu / s.ry + s.S[1] * su / s.rx, s.U[2] * cu / s.ry + s.S[2] * su / s.rx]);
        const r = f.wing ? 1.07 : 1, P = [s.x + (s.U[0] * cu * s.ry + s.S[0] * su * s.rx) * r, s.y + (s.U[1] * cu * s.ry + s.S[1] * su * s.rx) * r, s.z + (s.U[2] * cu * s.ry + s.S[2] * su * s.rx) * r];
        const v = sub(cl, P); if (dot(v, N) < -.25 * Math.hypot(...v)) { hide(); continue; }
        const lift = .14 + p.puff * .28 * (f.t < .72 ? 1 : .3), D = norm([-s.T[0] + N[0] * lift, -s.T[1] + N[1] * lift - (f.wing ? p.wings * .5 : 0), -s.T[2] + N[2] * lift]);
        out(add(P, D, -f.len * .35), f.len * (f.wing ? 1.1 : 1), D, f.wid, N, -.10);
      } else if (f.part === 'fill') {
        const s = at(f.t), P = [s.x, s.y, s.z], v = norm(sub(cl, P));
        // a disc across the spine, squashed to the bird's section as seen from here
        const D = norm(add(s.U, v, -dot(s.U, v))), N = v, X = cross(D, N), wide = Math.hypot(dot(s.S, X) * s.rx, dot(s.T, X) * s.rx * .7), tall = s.ry;
        out(add(P, D, -tall * .96), tall * 1.92, D, wide * .96, N, 0);
      } else if (f.part === 'tail') {
        if (this.cock && p.stub < .01) { hide(); continue; }
        const spread = this.cock ? .55 : .30 + p.puff * .3, an = f.x * spread, len = this.cock ? .17 : .25 - Math.abs(f.x) * .03, up = (this.cock ? .75 : -.05) + p.puff * .5;
        const D = norm([Math.sin(an), up * Math.cos(an) * .6, -Math.cos(an)]), N = norm(cross(D, [-Math.cos(an), 0, -Math.sin(an)]));
        out([rump.x + Math.sin(an) * .02, rump.y + .01 - Math.abs(f.x) * .012, rump.z + .03], len, D, .024, N[1] < 0 ? N.map(q => -q) : N, -.12);
      } else if (f.part === 'quill') {
        const s = at(mix(.30, .16, p.wings * .3)), q = f.i / 8, w = p.wings, sh = Math.sin(t * 9 + f.i) * .02 * w;
        const D = norm([f.s * mix(.04, .42 + q * .1, w), mix(-.10 - q * .10, -1.15 + q * .55, w), -mix(1, .22 + q * .75, w) + sh]);
        out([f.s * s.rx * mix(.95, 1.12, w), s.y + mix(.035 - q * .06, .03 - q * .012, w), s.z + mix(.075 - q * .012, .035 - q * .06, w)], mix(.30 - q * .10, .235 - q * .015, w), D, .017, norm([f.s, .15, mix(.0, .75, w)]), -.05);
      } else if (f.part === 'crest') {
        const an = f.x * .55, lat = f.x * .34, len = (this.cock ? .098 : .072) * (1 - Math.abs(f.x) * .16 + f.j * .13), sway = Math.sin(t * 3.1 + f.x * 4) * .03;
        const D = norm([head.S[0] * lat - head.T[0] * (an * .9 + .12) + head.U[0] + sway * .3, head.S[1] * lat - head.T[1] * (an * .9 + .12) + head.U[1], head.S[2] * lat - head.T[2] * (an * .9 + .12) + head.U[2] + sway]);
        const P = [head.x + head.U[0] * head.ry * .9 - head.T[0] * f.x * .012, head.y + head.U[1] * head.ry * .9 - head.T[1] * f.x * .012, head.z + head.U[2] * head.ry * .9 - head.T[2] * f.x * .012];
        out(P, len, D, .0060, facing(P, D), 0);
      } else if (f.part === 'eye') {
        const s = head, cu = .16, su = f.s * .985, r = 1.03, N = norm([s.U[0] * cu + s.S[0] * su, s.U[1] * cu + s.S[1] * su, s.U[2] * cu + s.S[2] * su]);
        const P = [s.x + (s.U[0] * cu * s.ry + s.S[0] * su * s.rx) * r + s.T[0] * .004, s.y + (s.U[1] * cu * s.ry + s.S[1] * su * s.rx) * r + s.T[1] * .004, s.z + (s.U[2] * cu * s.ry + s.S[2] * su * s.rx) * r + s.T[2] * .004];
        if (dot(sub(cl, P), N) < 0) { hide(); continue; }
        const e = .0078; out(add(P, s.U, -e), e * 2, s.U, e, N, 0);
      } else if (f.part === 'beak' || f.part === 'jaw') {
        const s = at(.975), j = f.part === 'jaw', D = norm([s.T[0], s.T[1] - (j ? .18 + p.sleepy * .0 + (p.gape || 0) * .9 : .22), s.T[2]]), P = [s.x - s.T[0] * .012, s.y - s.T[1] * .012 - (j ? .006 : -.003), s.z - s.T[2] * .012];
        out(P, j ? .036 : .046, D, j ? .008 : .0125, facing(P, D), j ? 0 : -.0);
      } else { // legs
        const ph = p.step + (f.s > 0 ? Math.PI : 0), sw = Math.sin(ph) * p.stride, li = Math.max(0, Math.cos(ph)) * p.stride;
        const hip = [f.s * .048, .30, .02], foot = [f.s * .052, .004 + li * .07, .035 + sw * .13], knee = [f.s * .054, .175 + li * .04, .005 + sw * .05 - .02];
        if (f.part === 'thigh') { const d = sub(knee, hip), D = norm(d); out([hip[0], hip[1] + .03, hip[2]], .155, D, .036, facing(hip, D), 0); }
        else if (f.part === 'shin') rod(knee, foot, .0085);
        else { const an = [-.55, 0, .55, Math.PI][f.j], l = f.j === 3 ? .035 : .068; rod(foot, [foot[0] + Math.sin(an) * l, .002 + li * .05 - li * .02, foot[2] + Math.cos(an) * l], .0062); }
      }
    }
    this.head = world(head.x, head.y, head.z);
    this.beak = world(...(() => { const s = at(.99); return [s.x, s.y, s.z]; })());
  }

  draw(view, s) {
    const { gl } = this;
    gl.bindVertexArray(this.m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.dyn);
    this.prog.use({ uVP: view.vp, uCam: view.eye, uLight: s.light, uAmb: s.amb, uKey: s.key, uRim: s.rim, uGain: s.gain, uBlink: this.pose.blink, uHue: s.birdHue ?? 0, uFade: s.birdFade ?? 1 });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawElementsInstanced(gl.TRIANGLES, this.m.count, gl.UNSIGNED_INT, 0, this.list.length);
    gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
}
