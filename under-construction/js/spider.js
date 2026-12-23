// The webmaster: a garden cross spider, eight legs that hold on to real threads.
// Body space: x right, y forwards, z out of her back. The body is about 1 long.
import { gl, program, buffer, vao, target, random, clamp, mix } from './gl.js';

const BOX = 1.75; // half the size of the square she is drawn in, in body lengths
// per pair of legs: where it joins, where the foot rests, lengths of femur, patella, tibia, foot
const LEGS = [
  { root: [.10, .27, -.02], rest: [.50, 1.22, -.16], len: [.50, .17, .42, .62] },
  { root: [.145, .20, -.03], rest: [1.00, .74, -.16], len: [.47, .16, .38, .56] },
  { root: [.15, .11, -.03], rest: [.74, -.10, -.16], len: [.31, .12, .22, .34] },
  { root: [.115, .04, -.02], rest: [.66, -.98, -.16], len: [.47, .16, .36, .54] },
];
const HANG = [[.34, 1.02, .12], [.62, .80, .10], [.44, .42, .30], [.10, -1.06, .06]]; // on her own line, head down
const BEND = [0, .5, .85, 1.35];

const SKIN = `
uniform vec3 uJ[50]; uniform mat3 uRot; uniform vec2 uSwell;
float legR(float t,float k){ // thickness along a leg, 0..4
  float r=t<1.?mix(.040,.036,t)+.011*sin(t*3.14):t<2.?.034+.004*sin((t-1.)*3.14):t<3.?mix(.032,.024,t-2.)+.005*sin((t-2.)*3.14):mix(.021,.0045,pow(t-3.,.8)); return r*k; }
vec3 legP(int leg,float t,out vec3 T){
  int b=leg*5; float i=min(floor(t),3.), f=t-i; int j=b+int(i); vec3 a=uJ[j], c=uJ[j+1], d=normalize(c-a), e=d;
  if(i>0.&&f<.18) d=normalize(mix(normalize(a-uJ[j-1]),e,.5+f/.36)); if(i<3.&&f>.82) d=normalize(mix(e,normalize(uJ[j+2]-c),(f-.82)/.36));
  T=d; return mix(a,c,f); }
vec3 belly(vec3 n){ float w=1.+.16*n.y-.20*n.y*n.y+.13*exp(-pow(n.y-.42,2.)/.07)*exp(-pow(abs(n.x)-.72,2.)/.09), s=smoothstep(.55,1.,-n.y);
  return vec3(n.x*.315*w*uSwell.x*(1.-.25*s),-.43+n.y*.40*uSwell.x,.10+n.z*(.27+.03*n.y)*w*uSwell.x-.03*s+.05*n.y); }
vec3 chest(vec3 n){ float h=smoothstep(.0,.9,n.y); return vec3(n.x*mix(.205,.125,h),.16+n.y*.255,.02+n.z*(.115+.035*h)-.03*exp(-pow(n.y+.15,2.)/.04)*exp(-n.x*n.x/.02)*step(0.,n.z)); }
`;

export function makeSpider(size = 1024) {
  const RT = target(size, size, { depth: true, samples: 4, mips: true });
  // body parts are all spheres to start with; legs are tubes
  const sph = [], si = [], U = 40, Q = 26;
  for (let j = 0; j <= Q; j++) for (let i = 0; i <= U; i++) sph.push(i / U * 6.28319, j / Q * 3.14159);
  for (let j = 0; j < Q; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i; si.push(a, a + 1, a + U + 1, a + 1, a + U + 2, a + U + 1); }
  const parts = [[0, 0, 0, 0, 0], [1, 0, 0, 0, 0]];
  for (const s of [-1, 1]) {
    for (const [x, y, z, r] of [[.036, .392, .098, .026], [.045, .418, .055, .024], [.115, .372, .062, .018], [.128, .352, .040, .017]]) parts.push([2, s * x, y, z, r]);
    parts.push([3, s * .052, .425, -.045, .062], [4, s * .03, -.845, .05, .035]);
  }
  const body = program(`in vec2 p; in vec4 a; in float r; out vec3 n; out vec3 l; flat out float part;` + SKIN + `
    vec3 at(vec3 n){ if(a.x<.5) return belly(n); if(a.x<1.5) return chest(n); if(a.x<2.5) return a.yzw+n*r; if(a.x<3.5) return a.yzw+n*vec3(.8,.95,1.5)*r+vec3(0,.02,-.03)*n.z*n.z; return a.yzw+n*vec3(.7,1.5,.7)*r; }
    void main(){ vec3 m=vec3(cos(p.x)*sin(p.y),-cos(p.y),sin(p.x)*sin(p.y)); vec3 t1=normalize(abs(m.y)<.99?cross(m,vec3(0,1,0)):vec3(1,0,0)), t2=cross(m,t1);
      vec3 q=at(m), d1=at(normalize(m+t1*.02))-q, d2=at(normalize(m+t2*.02))-q; n=uRot*normalize(cross(d1,d2)); l=m; part=a.x;
      vec3 w=uRot*q; gl_Position=vec4(w.xy/${BOX},-w.z*.4,1); }`, `in vec3 n; in vec3 l; flat in float part; out vec4 o;` + shade() + `
    void main(){ vec3 N=normalize(n), al; float thin=.0, gloss=.25;
      if(part<.5){
        float x=abs(l.x), y=l.y, m=fbm(l.xy*9.+l.z), f=noise(l.xy*46.);
        al=mix(vec3(.30,.13,.045),vec3(.62,.33,.13),smoothstep(.25,.75,m)); // rust and ochre
        float edge=.60-.42*smoothstep(-.1,-1.,y)-.18*smoothstep(.25,1.,y)+.055*sin(y*21.), fol=smoothstep(.05,-.05,x-edge)*step(0.,l.z);
        al=mix(al,vec3(.13,.055,.025)*(.7+m),fol*.75); al=mix(al,vec3(.80,.62,.38),smoothstep(.045,.0,abs(x-edge))*.55*step(-.1,l.z));
        // the cross
        float c=0.; vec2 q=vec2(x,y);
        c=max(c,smoothstep(.075,.045,length((q-vec2(0,.66))*vec2(1.25,.62)))); c=max(c,smoothstep(.07,.045,length((q-vec2(0,.44))*vec2(1.1,.8)))); c=max(c,smoothstep(.062,.04,length((q-vec2(0,.23))*vec2(1.2,.55))));
        c=max(c,smoothstep(.06,.036,length((q-vec2(.17,.435))*vec2(.72,1.2)))); c=max(c,smoothstep(.045,.028,length((q-vec2(.31,.40))*vec2(.8,1.1)))); c=max(c,smoothstep(.04,.022,length(q-vec2(0,.02))));
        for(int i=0;i<4;i++){ float k=float(i); c=max(c,.75*smoothstep(.034,.016,length((q-vec2(.17-.028*k,-.12-.17*k))*vec2(.7,1.1)))); }
        al=mix(al,vec3(.96,.91,.80),c*smoothstep(-.1,.2,l.z)*(.82+.3*f)); al*=.78+.5*f; thin=.16; gloss=.35;
        N=normalize(N+(vec3(noise(l.xy*60.),noise(l.xy*60.+9.),0)-.5)*.22);
      } else if(part<1.5){
        float m=noise(l.xy*22.), v=smoothstep(.09,.0,abs(abs(l.x)-.20-.30*(1.-smoothstep(-.6,.6,l.y))))*.6; al=mix(vec3(.23,.12,.055),vec3(.50,.33,.18),m); al=mix(al,vec3(.08,.035,.02),max(v,smoothstep(.05,.0,abs(l.x))*step(l.y,.1)*.7)); al=mix(al,vec3(.70,.58,.42),smoothstep(.62,.95,abs(l.x))*.5*m); thin=.10; gloss=.4;
      } else if(part<2.5){ al=vec3(.004,.003,.003); gloss=4.; }
      else if(part<3.5){ al=vec3(.16,.07,.03); gloss=1.; } else al=vec3(.25,.13,.06);
      o=vec4(lit(N,al,thin,gloss),1); }`);
  const bodyV = vao([[buffer(new Float32Array(sph)), 2, [[body.at('p'), 2, 0]]], [buffer(new Float32Array(parts.flat())), 5, [[body.at('a'), 4, 0, 1], [body.at('r'), 1, 4, 1]]]], buffer(new Uint16Array(si), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER));

  const TL = 44, TR = 9, tube = [], ti = [];
  for (let i = 0; i <= TL; i++) for (let j = 0; j <= TR; j++) tube.push(i / TL * 4, j / TR * 6.28319);
  for (let i = 0; i < TL; i++) for (let j = 0; j < TR; j++) { const a = i * (TR + 1) + j; ti.push(a, a + 1, a + TR + 1, a + 1, a + TR + 2, a + TR + 1); }
  const ringed = `vec3 legCol(float t,float k){ float b=0.; b=max(b,smoothstep(.72,.9,t)*step(t,1.)); b=max(b,smoothstep(1.55,1.8,t)*step(t,2.)); b=max(b,smoothstep(2.30,2.42,t)*smoothstep(2.62,2.5,t)); b=max(b,smoothstep(2.80,2.92,t)*step(t,3.)); b=max(b,smoothstep(3.22,3.3,t)*smoothstep(3.44,3.36,t)); b=max(b,smoothstep(3.62,3.72,t));
    return mix(mix(vec3(.70,.43,.20),vec3(.55,.30,.12),k),vec3(.15,.06,.03),b*.9); }`;
  const leg = program(`in vec2 p; out vec3 n; out float t; out float s; flat out float id;` + SKIN + `
    void main(){ int g=gl_InstanceID; id=float(g); t=p.x; s=p.y; vec3 T, c=legP(g,t,T), a=normalize(cross(T,abs(T.z)<.9?vec3(0,0,1):vec3(1,0,0))), b=cross(T,a), d=cos(p.y)*a+sin(p.y)*b; n=uRot*d;
      vec3 w=uRot*(c+d*legR(t,g>7?.72:1.)); gl_Position=vec4(w.xy/${BOX},-w.z*.4,1); }`, `in vec3 n; in float t; in float s; flat in float id; out vec4 o;` + shade() + ringed + `
    void main(){ vec3 al=legCol(t,hash(id))*(.8+.4*noise(vec2(t*60.,s*3.))); o=vec4(lit(normalize(n),al,.55,.5),1); }`);
  const legV = vao([[buffer(new Float32Array(tube)), 2, [[leg.at('p'), 2, 0]]]], buffer(new Uint16Array(ti), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER));

  // hairs: [place, t or angle, phase, length]; place 0-9 legs, 10 belly, 11 chest
  const R = random(77), hair = [];
  for (let g = 0; g < 10; g++) for (let i = 0; i < (g > 7 ? 60 : 190); i++) { const big = R() < .16; hair.push(g, .12 + R() * 3.75, R() * 6.283, big ? .09 + R() * .05 : .028 + R() * .034); }
  for (let i = 0; i < 2600; i++) hair.push(i < 1900 ? 10 : 11, R() * 6.283, Math.acos(1 - 2 * R()), .024 + R() * .042);
  const fuzz = program(`in vec2 p; in vec4 a; out vec3 n; out float k; out float w1;` + SKIN + `
    void main(){ vec3 c,d,T; if(a.x<9.5){ c=legP(int(a.x),a.y,T); vec3 u=normalize(cross(T,abs(T.z)<.9?vec3(0,0,1):vec3(1,0,0))), v=cross(T,u); d=cos(a.z)*u+sin(a.z)*v; c+=d*legR(a.y,a.x>7.5?.72:1.)*.9; d=normalize(d+T*.75); }
      else { vec3 m=vec3(cos(a.y)*sin(a.z),-cos(a.z),sin(a.y)*sin(a.z)); c=a.x<10.5?belly(m):chest(m); d=normalize(m+vec3(0,a.x<10.5?-.7:.5,0)); }
      n=uRot*d; k=p.y; w1=a.x; vec3 w=uRot*(c+d*a.w*p.y); vec2 s=normalize(vec2(-n.y,n.x)+1e-5); w.xy+=s*p.x*.0024*(1.-p.y*.85); gl_Position=vec4(w.xy/${BOX},-w.z*.4,1); }`, `in vec3 n; in float k; in float w1; out vec4 o;` + shade() + `
    void main(){ vec3 al=w1<9.5?vec3(.42,.25,.12):vec3(.62,.44,.26); vec3 c=lit(normalize(n+vec3(0,0,.4)),al,1.1,.2); o=vec4(c,1); }`);
  const fuzzV = vao([[buffer(new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1])), 2, [[fuzz.at('p'), 2, 0]]], [buffer(new Float32Array(hair)), 4, [[fuzz.at('a'), 4, 0, 1]]]]);

  const stamp = program(`in vec2 p; out vec2 q; uniform mat4 uView,uProj; uniform vec3 uAt; uniform float uSize; uniform vec2 uGrow;
    void main(){ q=p*uGrow; gl_Position=uProj*uView*vec4(uAt+vec3(q*uSize,0),1.); }`, `in vec2 q; out vec4 o; uniform sampler2D uTex; uniform float uLod,uFade; uniform vec2 uSmear;
    void main(){ vec4 s=vec4(0); for(int i=0;i<9;i++){ vec2 a=(q+uSmear*(float(i)/8.-.5))*.5+.5; vec2 e=step(abs(a-.5),vec2(.5)); s+=textureLod(uTex,a,uLod)*e.x*e.y; } o=s/9.*uFade; }`);
  const stampV = vao([[buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), 2, [[stamp.at('p'), 2, 0]]]]);

  const J = new Float32Array(150), feet = [];
  for (let i = 0; i < 8; i++) feet.push({ x: 0, y: 0, z: 0, fx: 0, fy: 0, tx: 0, ty: 0, t: 1, node: -1, ox: 0, oy: 0, last: 0 });
  const me = {
    feet, scale: .15, x: 0, y: 2, z: .02, vx: 0, vy: 0, a: -Math.PI / 2, spin: 0, tip: 0, hang: 1, wave: 0, breath: 0, time: 0, steps: 0, fade: 1,
    get speed() { return Math.hypot(me.vx, me.vy); },
    // turn: around her long axis (hanging on a line she slowly spins)
    rot() {
      const c = Math.cos(me.a), s = Math.sin(me.a), ct = Math.cos(me.spin), st = Math.sin(me.spin), cp = Math.cos(me.tip), sp = Math.sin(me.tip);
      const r = [s, -c, 0], f = [c, s, 0], u = [0, 0, 1];
      const r2 = r.map((q, i) => q * ct - u[i] * st), u2 = r.map((q, i) => q * st + u[i] * ct);
      const f3 = f.map((q, i) => q * cp + u2[i] * sp), u3 = u2.map((q, i) => q * cp - f[i] * sp);
      return [...r2, ...f3, ...u3];
    },
    out(r, p) { const s = me.scale; return [me.x + (r[0] * p[0] + r[3] * p[1] + r[6] * p[2]) * s, me.y + (r[1] * p[0] + r[4] * p[1] + r[7] * p[2]) * s, me.z + (r[2] * p[0] + r[5] * p[1] + r[8] * p[2]) * s]; },
    spinneret() { return me.out(me.rot(), [0, -.9, .02]); },
    // goal: { x, y, face, stiff }. grip(x, y) finds a thread to hold: [node, x, y] or null
    step(dt, goal, web, grip) {
      me.time += dt; me.breath = Math.sin(me.time * 2.1);
      const k = goal.stiff ?? 60, c = 2 * Math.sqrt(k);
      me.vx += ((goal.x - me.x) * k - me.vx * c) * dt; me.vy += ((goal.y - me.y) * k - me.vy * c) * dt; me.x += me.vx * dt; me.y += me.vy * dt;
      const sp = me.speed, want = goal.face ?? (sp > .12 ? Math.atan2(me.vy, me.vx) : me.a); let da = (want - me.a) % 6.28319; if (da > Math.PI) da -= 6.28319; if (da < -Math.PI) da += 6.28319;
      me.a += clamp(da, -9 * dt * (1 + sp * 2), 9 * dt * (1 + sp * 2)) * Math.min(1, .25 + Math.abs(da));
      const r = me.rot(), s = me.scale; me.stride = 0;
      for (let i = 0; i < 8; i++) {
        const f = feet[i], L = LEGS[i >> 1], sd = i & 1 ? 1 : -1, odd = ((i >> 1) + (i & 1)) & 1;
        if (me.hang > .5) { f.t = 1; f.node = -1; continue; }
        const w = me.out(r, [L.rest[0] * sd, L.rest[1], L.rest[2]]), lead = clamp(.09 / (1 + sp), .02, .09), dx = w[0] + me.vx * lead, dy = w[1] + me.vy * lead;
        if (f.t < 1) { f.t = Math.min(1, f.t + dt / clamp(.13 / (1 + sp * 2.4), .022, .13)); const e = f.t * f.t * (3 - 2 * f.t); f.x = mix(f.fx, f.tx, e); f.y = mix(f.fy, f.ty, e); f.z = Math.sin(e * Math.PI) * s * .28; if (f.t >= 1) { me.steps++; me.stride = 1; me.foot = f; } continue; }
        if (f.node >= 0) { f.x = web.x(f.node) + f.ox; f.y = web.y(f.node) + f.oy; f.z = web.z(f.node); } else f.z = 0;
        const off = Math.hypot(f.x - dx, f.y - dy), busy = feet.some((g, j) => g.t < 1 && ((((j >> 1) + (j & 1)) & 1) !== odd));
        if (off > s * (busy ? .95 : .34)) { const g = grip(dx, dy); f.fx = f.x; f.fy = f.y; f.node = g ? g[0] : -1; f.tx = g ? g[1] : dx; f.ty = g ? g[2] : dy; f.ox = g ? g[1] - web.x(g[0]) : 0; f.oy = g ? g[2] - web.y(g[0]) : 0; f.t = 0; }
      }
    },
    pose() {
      const r = me.rot(), s = me.scale;
      const solve = (at, root, foot, len, up) => {
        let d = foot.map((q, i) => q - root[i]), l = Math.hypot(...d), tot = len.reduce((a, b) => a + b, 0); d = d.map(q => q / (l || 1)); l = clamp(l, tot * .24, tot * .985);
        let u = up; const du = u[0] * d[0] + u[1] * d[1] + u[2] * d[2]; u = u.map((q, i) => q - d[i] * du); const ul = Math.hypot(...u) || 1; u = u.map(q => q / ul);
        const end = b => { let x = 0, y = 0; for (let k = 0; k < 4; k++) { x += Math.cos(BEND[k] * b) * len[k]; y -= Math.sin(BEND[k] * b) * len[k]; } return [x, y]; };
        let lo = 0, hi = 2.5; for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2, e = end(m); Math.hypot(...e) > l ? lo = m : hi = m; }
        const e = end(lo), t0 = -Math.atan2(e[1], e[0]); let x = 0, y = 0; J.set(root, at * 15);
        for (let k = 0; k < 4; k++) { x += Math.cos(t0 - BEND[k] * lo) * len[k]; y += Math.sin(t0 - BEND[k] * lo) * len[k]; J.set([0, 1, 2].map(i => root[i] + d[i] * x + u[i] * y), at * 15 + k * 3 + 3); }
      };
      for (let i = 0; i < 8; i++) {
        const L = LEGS[i >> 1], sd = i & 1 ? 1 : -1, f = feet[i], w = [(f.x - me.x) / s, (f.y - me.y) / s, (f.z - me.z) / s - .02];
        let foot = [0, 1, 2].map(k => r[k * 3] * w[0] + r[k * 3 + 1] * w[1] + r[k * 3 + 2] * w[2]);
        const H = HANG[i >> 1], sway = Math.sin(me.time * 1.7 + i * 2.1) * .05 + Math.sin(me.time * .7 + i) * .05, hang = [H[0] * sd * (1 + sway) + (i === 6 ? .05 : 0), H[1] + sway * .6 + (i === 7 ? -.14 : 0), H[2] + sway]; foot = foot.map((q, k) => mix(q, hang[k], me.hang));
        if (me.wave > 0 && i === 1) foot = foot.map((q, k) => mix(q, [.62 + .16 * Math.sin(me.time * 13), 1.02 + .08 * Math.cos(me.time * 13), .95][k], me.wave));
        solve(i, [L.root[0] * sd, L.root[1], L.root[2]], foot, L.len, [sd * (.85 - .2 * me.hang), (i >> 1) === 0 ? -.15 : (i >> 1) === 3 ? .25 : 0, .62]);
      }
      for (const sd of [-1, 1]) solve(sd < 0 ? 8 : 9, [sd * .07, .38, -.05], [sd * (.13 + .02 * Math.sin(me.time * 3.1 + sd)), .68 + .03 * Math.sin(me.time * 4.3 + sd * 2), -.10], [.13, .06, .10, .10], [sd * .5, .1, .9]);
    },
    // Draws her into her own texture first, then u places her in the picture.
    render(light) {
      me.pose();
      RT.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.BLEND);
      const u = { ...light, uRot: me.rot(), uJ: J, uSwell: [1 + me.breath * .006, 1] };
      for (const [p, v, n, k] of [[body, bodyV, si.length, parts.length], [leg, legV, ti.length, 10]]) { p.use(u); gl.bindVertexArray(v); gl.drawElementsInstanced(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, 0, k); }
      fuzz.use(u); gl.bindVertexArray(fuzzV); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, hair.length / 4);
      gl.disable(gl.DEPTH_TEST); RT.resolve();
    },
    // px: screen pixels per unit where she is; blur: radius in pixels
    draw(u, px, blur) {
      if (me.fade <= 0) return;
      const half = BOX * me.scale, texel = size / (2 * half * px), sm = [me.vx / 110 / half, me.vy / 110 / half];
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      stamp.use(u).set({ uAt: [me.x, me.y, me.z], uSize: half, uGrow: [1 + Math.abs(sm[0]) * .5, 1 + Math.abs(sm[1]) * .5], uSmear: sm, uTex: RT, uLod: Math.max(0, Math.log2(texel) - .3, Math.log2(texel * Math.max(1, blur * .9))), uFade: me.fade });
      gl.bindVertexArray(stampV); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND);
    },
    texture: RT,
  };
  return me;
}

function shade() {
  return `
  uniform vec3 uKey,uKeyCol,uAmb,uMist,uZen,uFill;
  vec3 lit(vec3 N,vec3 al,float thin,float gloss){ vec3 kc=mix(uKeyCol,vec3(dot(uKeyCol,vec3(.4,.45,.15))),.42);
    float back=max(dot(N,uKey),0.), up=.5+.5*N.y, rim=pow(1.-max(N.z,0.),2.6);
    vec3 c=al*(mix(uAmb*.35,uAmb*1.1+uZen*.5+uMist*.25,up)*(.45+.55*max(N.z,0.))+uFill*max(dot(N,normalize(vec3(-.4,.55,.75))),0.)+kc*back*.30);
    float side=max(dot(normalize(N.xy+1e-4),normalize(uKey.xy+1e-4))*.5+.62,0.);
    c+=(al*1.4+.10)*kc*rim*side*.26; // light coming round the edge
    c+=al*al*vec3(1.4,1.,.55)*kc*thin*(.07+.20*side); // and through her
    vec3 r=reflect(vec3(0,0,-1),N); c+=(uZen*.6+uMist*.5)*gloss*(.03+.25*pow(1.-max(N.z,0.),4.))*smoothstep(-.2,.7,r.y)+uFill*gloss*.55*pow(max(dot(r,normalize(vec3(-.35,.5,.8))),0.),60.);
    return c; }`;
}
