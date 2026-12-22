'use strict';
// Things standing in the snow: the forest, the village, the refuge, and Ott.
JLT.Props = (() => {
  const { gl, program } = JLT.G, { noise, tile, env, scar } = JLT.GLSL, { M, Land } = JLT;
  const P = { ott: [0, 0, 620], lantern: [1.43, 0, 620.19] }; // the lantern hangs from his left hand

  // ---------- forest ----------
  const TREE = program('tree', noise + env + `
layout(location=0) in vec4 aV; layout(location=1) in vec4 aI; layout(location=2) in vec2 aJ;
uniform mat4 uVP; out vec3 vP, vN; out vec4 vK;
void main(){
  float c = cos(aJ.x), s = sin(aJ.x); vec3 v = aV.xyz;
  float wob = h11(uint(gl_VertexID)*31u + uint(gl_InstanceID)*977u);
  v.xz *= 1. + (wob-.5)*.42*step(.02, length(v.xz)); v.y += (wob-.5)*.035*aV.w;
  v = vec3(c*v.x + s*v.z, v.y, -s*v.x + c*v.z);
  vec3 p = aI.xyz + v*vec3(aI.w*(.75+.4*aJ.y), aI.w, aI.w*(.75+.4*aJ.y));
  p = mix(aI.xyz, p, smoothstep(10., 34., distance(aI.xyz, uCam))); // step aside for the camera
  p.xz += sin(uTime*1.3 + aI.x*.1)*v.y*v.y*.12;
  vP = p; vN = normalize(vec3(v.x, .32*length(v.xz)+.05, v.z)); vK = vec4(aV.w, v.y, aJ.y, length(aV.xz));
  gl_Position = uVP*vec4(p - uCam, 1.);
}`, tile + env + `
in vec3 vP, vN; in vec4 vK; out vec4 o; 
void main(){
  vec3 n = normalize(vN); float d = length(vP-uCam);
  float nz = vnoise(vP.xz*1.7 + vP.y*2.3), n2 = vnoise(vP.xz*.6 - vP.y*.9);
  // aV.w runs 0 at the trunk side of a whorl to 1 at the needle tips.
  float snow = smoothstep(.46, .82, vK.x*.55 + nz*.55 + n2*.22) * (1.-smoothstep(.02,.22,uMelt));
  vec3 needle = mix(vec3(.018,.036,.030), vec3(.040,.085,.030), uDay*.8 + nz*.2)*(.7+.6*vK.z);
  vec3 alb = mix(needle*(.45+.8*vK.x), vec3(.80,.86,.95), snow);
  if(vK.w < .04 && vK.y < .16) alb = vec3(.06,.045,.035);
  float vis = sunVis(vP); vec3 nn = normalize(n + vec3(nz-.5, .2, n2-.5)*.9);
  vec3 c = alb*(uSunCol*vis*(max(dot(nn, uSunDir),0.)*.85+.1) + skyAmbient(nn)*mix(.35, 1., vK.x)*1.1);
  o = vec4(aerial(c, vP), 1.);
}`);

  function treeMesh(layers, seg) {
    const v = [];
    const ring = (y, r, k, w) => { const a = (k / seg) * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r, w]; };
    for (let l = 0; l < layers; l++) {
      const f = l / layers, y0 = .10 + .80 * f, r = .215 * Math.pow(1 - f, .82) + .012, y1 = y0 + (.95 / layers) * 1.75;
      for (let k = 0; k < seg; k++) {
        const kk = k + (l & 1) * .5, a = ring(y0 - .035 * (1 - f), r * (k & 1 ? 1 : .74), kk, 1), b = ring(y0 - .035 * (1 - f), r * ((k + 1) & 1 ? 1 : .74), kk + 1, 1);
        v.push(...a, 0, Math.min(1, y1), 0, 0, ...b);
      }
    }
    for (let k = 0; k < (seg < 8 ? 2 : 4); k++) { const s = (i) => [Math.cos(i * Math.PI / 2) * .014, Math.sin(i * Math.PI / 2) * .014]; const [a, b] = s(k), [c, d] = s(k + 1); v.push(a, 0, b, 0, a, .2, b, 0, c, 0, d, 0, c, 0, d, 0, a, .2, b, 0, c, .2, d, 0); }
    return new Float32Array(v);
  }

  let nearTrees, farTrees;
  function instanced(mesh, inst) {
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    const c = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, c); gl.bufferData(gl.ARRAY_BUFFER, inst, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 0); gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 16); gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null);
    return { vao, n: mesh.length / 4, k: inst.length / 6 };
  }
  function plant() {
    const near = [], far = []; let a = .37, b = .71; const R = (() => { let s = 12345; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const vn = (x, y) => { const h = (i, j) => { const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return q - Math.floor(q); }; const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); return JLT.lerp(JLT.lerp(h(i, j), h(i + 1, j), s), JLT.lerp(h(i, j + 1), h(i + 1, j + 1), s), t); };
    for (let k = 0; k < 190000 && near.length + far.length < 15000 * 6; k++) {
      a = (a + .7548776662) % 1; b = (b + .5698402910) % 1;
      const x = Land.RECT[0] + 60 + a * (Land.RECT[2] - 120) + (R() - .5) * 26, z = -1300 + b * 2700 + (R() - .5) * 26, h = Land.height(x, z);
      const lim = 470 + 90 * (vn(x / 90, z / 90) - .5); if (h > lim) continue;
      const sl = Math.hypot(Land.height(x + 6, z) - Land.height(x - 6, z), Land.height(x, z + 6) - Land.height(x, z - 6)) / 12; if (sl > .95) continue;
      // Nothing old grows in the avalanche path. That is how you know where it is.
      const s = Land.trackS(z), dx = Math.abs(x - Land.trackX(z)); if (s > -.1 && s < 1.25 && dx < Land.trackW(z) * (1.05 + .3 * vn(z / 60, 3))) continue;
      const flat = h < 26 ? 1 : 0, cl = vn(x / 150 + 9, z / 150) * .65 + vn(x / 45, z / 45 + 5) * .35; if (cl < (flat ? .66 : .40) + .26 * JLT.smooth(lim * .6, lim, h)) continue;
      const d = Math.hypot(x - 0, z - 620); if (d < 105) continue;
      const sz = (12 + 13 * R() * R()) * (1 - .35 * JLT.smooth(lim * .5, lim, h));
      (d < 620 || (s > -.1 && s < 1.25 && dx < Land.trackW(z) + 130) ? near : far).push( // finer trees wherever the camera passes
        x, h - .4, z, sz, R() * 6.28, R());
    }
    const at = new Set(); for (const l of [near, far]) for (let i = 0; i < l.length; i += 6) at.add(Math.round(l[i] / 14) + ',' + Math.round(l[i + 2] / 14));
    P.wooded = (x, z) => { const a = Math.round(x / 14), b = Math.round(z / 14); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (at.has((a + i) + ',' + (b + j))) return true; return false; };
    nearTrees = instanced(treeMesh(8, 10), new Float32Array(near)); farTrees = instanced(treeMesh(4, 5), new Float32Array(far));
  }

  // ---------- houses ----------
  const HOUSE = program('house', env + `
layout(location=0) in vec4 aV; layout(location=1) in vec4 aI; layout(location=2) in vec2 aJ; uniform mat4 uVP; out vec3 vP, vL; flat out vec2 vK;
void main(){ float c = cos(aJ.x), s = sin(aJ.x); vec3 v = aV.xyz; vL = v; v *= aI.w; vec3 p = aI.xyz + vec3(c*v.x+s*v.z, v.y, -s*v.x+c*v.z); vP = p; vK = vec2(aV.w, aJ.y); gl_Position = uVP*vec4(p-uCam,1.); }`, tile + env + `
in vec3 vP, vL; flat in vec2 vK; out vec4 o;
void main(){
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP))); if(dot(n, uCam-vP) < 0.) n = -n;
  float vis = sunVis(vP); vec3 alb = vec3(0.), em = vec3(0.);
  if(vK.x > .5 && vK.x < 1.5) { alb = mix(vec3(.82,.87,.95), vec3(.13,.10,.09)*(.7+.6*vnoise(vL.xz*40.)), smoothstep(.1,.4,uMelt)); }
  else if(vK.x > 1.5) alb = vec3(.62,.60,.56);
  else { alb = vec3(.135,.075,.042)*(.6+.8*vnoise(vec2(vL.x+vL.z, vL.y*14.))) ; if(vL.y < .22) alb = vec3(.42,.40,.38); }
  if(vK.x < .5 || vK.x > 1.5){
    vec2 w = abs(n.y) < .3 ? vec2((abs(vL.x) > abs(vL.z)*1.2 ? vL.z : vL.x), vL.y) : vec2(9.);
    vec2 g = vec2(fract(w.x*2.6+.5)-.5, fract(w.y*2.4+.1)-.5); float win = step(abs(g.x),.15)*step(abs(g.y),.20)*step(.18,w.y)*step(w.y,.95);
    float on = step(.35, fract(sin(dot(floor(vec2(w.x*2.6+.5, w.y*2.4+.1)), vec2(12.9,78.2)) + vK.y*91.)*43758.5));
    em = win*on*vec3(2.6,1.25,.42)*(1.-uDay); alb = mix(alb, vec3(.03,.04,.06), win);
  }
  vec3 c = alb*(uSunCol*vis*max(dot(n,uSunDir),0.) + skyAmbient(n)) + em; o = vec4(aerial(c, vP),1.);
}`);
  let houses;
  function village() {
    const v = []; const quad = (a, b, c, d, m) => { for (const p of [a, b, c, a, c, d]) v.push(...p, m); };
    const box = (x0, y0, z0, x1, y1, z1, m) => { quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], m); quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], m); quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], m); quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0], m); };
    box(-.5, -.3, -.62, .5, .62, .62, 0);
    for (const z of [-.62, .62]) v.push(-.5, .62, z, 0, .5, .62, z, 0, 0, .98, z, 0);
    for (const s of [-1, 1]) { quad([s * .68, .50, -.82], [s * .68, .50, .82], [0, 1.0, .82], [0, 1.0, -.82], 1); quad([s * .68, .56, -.82], [s * .68, .56, .82], [0, 1.09, .82], [0, 1.09, -.82], 1); quad([s * .68, .50, .82], [s * .68, .56, .82], [0, 1.09, .82], [0, 1.0, .82], 1); quad([s * .68, .50, -.82], [s * .68, .56, -.82], [0, 1.09, -.82], [0, 1.0, -.82], 1); }
    const nHouse = v.length / 4;
    box(-.16, -.1, -.16, .16, 1.5, .16, 2);
    for (const [a, b] of [[[-.2, -.2], [.2, -.2]], [[.2, -.2], [.2, .2]], [[.2, .2], [-.2, .2]], [[-.2, .2], [-.2, -.2]]]) v.push(a[0], 1.48, a[1], 1, b[0], 1.48, b[1], 1, 0, 2.5, 0, 1);
    const at = [[470, 940, 8, .4], [505, 975, 7, 1.1], [440, 985, 9, -.3], [540, 930, 7.5, .1], [400, 950, 7, .8], [470, 1020, 8, .2], [560, 1000, 8, -.6], [365, 1005, 7, 1.4], [520, 1050, 7, .5], [610, 960, 7, .9], [420, 1060, 8, 0], [398, -262, 7.5, .35]];
    const inst = []; at.forEach(([x, z, s, r], i) => inst.push(x, Land.height(x, z) - .2, z, s, r, i * .137));
    const c = [482, 1000]; const I = new Float32Array([...inst, c[0], Land.height(...c) - .3, c[1], 11, .2, .77]);
    const all = instanced(new Float32Array(v), I); houses = { vao: all.vao, nHouse, n: all.n, k: at.length };
    P.refuge = [398, Land.height(398, -262) + 3, -254];
  }

  // ---------- Ott ----------
  // Signed distances, traced inside a small box. state 0: standing. 1: a hat on the snow.
  // 2: what the spring finds, less one owner's property for every .2 above that.
  const OTT = program('ott', env + `
uniform mat4 uVP; uniform vec3 uBox, uHalf; out vec3 vP;
void main(){ int i = gl_VertexID; int f = i/6, k = i%6; vec2 q = vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1))[k]; float s = (f&1)==0 ? 1. : -1.; if((f/2 == 1) == (s > 0.)) q.x = -q.x; vec3 p = f<2 ? vec3(s,q) : f<4 ? vec3(q.x,s,q.y) : vec3(q,s); vP = uBox + p*uHalf; gl_Position = uVP*vec4(vP-uCam,1.); }`, tile + env + `
in vec3 vP; out vec4 o; uniform mat4 uVP; uniform vec3 uOtt, uHat; uniform vec4 uLantern; uniform float uState, uFlick; uniform vec3 uHatUp; uniform vec3 uBox, uHalf;
float smin(float a, float b, float k){ float h = max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float cap(vec3 p, vec3 a, vec3 b, float r0, float r1){ vec3 pa = p-a, ba = b-a; float h = clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-mix(r0,r1,h); }
float cyl(vec3 p, float r, float h){ vec2 d = abs(vec2(length(p.xz),p.y))-vec2(r,h); return min(max(d.x,d.y),0.)+length(max(d,0.)); }
mat3 basis(vec3 u){ vec3 r = normalize(cross(u, vec3(.12,0.,1.))); return mat3(r, u, cross(r,u)); }
vec2 un(vec2 a, float d, float m){ return d < a.x ? vec2(d,m) : a; }
float hatD(vec3 p, out float band){
  p.y += .02*sin(p.x*9.)*step(p.y,.05); float r = length(p.xz); 
  float brim = max(abs(p.y - .10*r*r*1.6*(.6+.4*sin(atan(p.z,p.x)*2.)))-.012, r-.43);
  vec3 q = p; q.x += p.y*.10; float crown = cyl(q-vec3(0.,.22,0.), .245 + .035*(p.y-.2) + .012*sin(atan(p.z,p.x)*3.+p.y*7.), .21)-.02;
  band = smoothstep(.105,.095,abs(p.y-.09)*1.0); return min(brim, crown);
}
vec2 map(vec3 w){
  vec3 p = w - uOtt; vec2 r = vec2(1e3, 0.);
  if(uState < .5){
    float lump = (vnoise(p.xz*3.1+p.y*2.)-.5)*.05 + (vnoise(p.xy*7.+p.z*3.)-.5)*.018;
    float b = length((p-vec3(0.,.56,0.))*vec3(1.,1.08,1.))-.74; b = smin(b, length(p-vec3(.02,1.38,.0))-.53, .10); b = smin(b, length(p-vec3(-.01,2.04,.02))-.385, .06);
    b = smin(b, (length(p*vec3(1.,7.,1.))-1.12)*.30, .22);
    r = un(r, b + lump, 1.);
    vec3 h = p - vec3(-.01,2.04,.02);
    for(int i=0;i<2;i++){ vec3 e = h - vec3(i==0?-.135:.135, .085, .345); r = un(r, length(e)-.046+(vnoise(e.xy*40.)-.5)*.02, 2.); }
    for(int i=0;i<6;i++){ float a = (float(i)-2.5)*.24; vec3 e = h - vec3(sin(a)*.27, -.09-.055*cos(a*1.7), .335*cos(a*.9)-.005); r = un(r, length(e)-.027, 2.); }
    r = un(r, cap(h, vec3(0.,.0,.33), vec3(.05,-.035,.80), .058, .012)*.8, 3.);
    for(int i=0;i<3;i++){ vec3 e = p - vec3(.02, 1.62-.22*float(i), .515+.0*float(i) - .035*float((i-1)*(i-1))); r = un(r, length(e)-.042, 2.); }
    vec3 n = p - vec3(0.,1.735,.01); float a = atan(n.x,n.z); n.y -= .025*sin(a*2.+1.); vec2 t = vec2(length(n.xz)-.345, n.y); float sc = length(t*vec2(1.,.78))-.085-.006*sin(a*70.);
    vec3 e = p - vec3(.27,1.40,.44+.03*sin(p.y*6.)); e.xy = mat2(.98,.17,-.17,.98)*e.xy; vec3 q = abs(e)-vec3(.095,.34,.018); float tail = length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-.02; r = un(r, min(sc, tail)*.9, 4.);
    for(int i=0;i<2;i++){ float s = i==0?-1.:1.; vec3 A = vec3(s*.42,1.45,.02), B = vec3(s*1.18,1.72+.12*s,.10), C = vec3(s*1.42,1.98,.06), D = vec3(s*1.48,1.74,.2), E = vec3(s*1.30,1.95,.24); float br = min(cap(p,A,B,.030,.020), min(cap(p,B,C,.018,.008), min(cap(p,B,D,.016,.008), cap(p,mix(A,B,.86),E,.013,.007)))); r = un(r, br, 5.); }
  }
  if(uState > 1.5){
    vec3 g = p; float gy = .02;
    r = un(r, cap(g, vec3(-.35,.06,.55), vec3(.10,.05,.62), .055, .012)*.8, 3.);
    if(uState < 2.5) for(int i=0;i<9;i++){ float k = float(i); vec3 e = g - vec3(.55*sin(k*2.4)+.15, .03, .35*cos(k*2.4)*(.4+k*.12)+.25); r = un(r, length(e)-.036, 2.); }
    if(uState < 2.3){ vec3 e = g - vec3(.85,.05,.10); float wv = .16*sin(e.x*4.2); vec3 q = abs(e-vec3(0.,.02*sin(e.x*13.),wv))-vec3(.62,.012,.085); r = un(r, (length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-.022)*.75, 4.); }
    r = un(r, min(cap(g,vec3(-1.0,.04,.2),vec3(-.55,.05,-.25),.026,.014), cap(g,vec3(-.85,.05,.05),vec3(-.95,.10,-.22),.013,.007)), 5.);
  }
  // Hat
  if(uState < 2.1){ float bd; vec3 hp = (w-uHat)*basis(uHatUp); if(dot(hp,hp) < 1.2){ float h = hatD(hp, bd); r = un(r, h*.8, 6.+bd*.5); } else r = un(r, length(hp)-.7, 6.); }
  // Lantern
  if(uState < 2.7){ vec3 l = w - uLantern.xyz; if(uState > 1.5) l = vec3(l.y-.11, -l.x, l.z);
    float dl = length(l-vec3(0.,.2,0.)); if(dl < .6){
      float base = min(cyl(l-vec3(0.,.035,0.), .115,.03), cyl(l-vec3(0.,.33,0.), .10,.025)); base = min(base, cyl(l-vec3(0.,.385,0.), .05,.03));
      for(int i=0;i<4;i++){ float a = float(i)*1.5708+.6; base = min(base, cap(l, vec3(cos(a)*.10,.05,sin(a)*.10), vec3(cos(a)*.09,.32,sin(a)*.09), .007,.007)); }
      vec2 hd = vec2(length(l.xy-vec2(0.,.40))-.10, l.z); base = min(base, max(length(hd)-.006, .40-l.y));
      r = un(r, base, 7.); r = un(r, cyl(l-vec3(0.,.185,0.), .075,.115)-.01, 8.);
    } else r = un(r, dl-.5, 7.); }
  return r;
}
void main(){
  vec3 d = normalize(vP-uCam); vec3 a = (uBox-uHalf-uCam)/d, b = (uBox+uHalf-uCam)/d; vec3 mn = min(a,b), mx = max(a,b); float t = max(max(mn.x,max(mn.y,mn.z)),0.), te = min(mx.x,min(mx.y,mx.z));
  vec2 h; bool hit = false; for(int i=0;i<90;i++){ h = map(uCam+d*t); if(h.x < .0009+t*.0004){ hit = true; break; } t += h.x*.92; if(t > te) break; }
  if(!hit) discard;
  vec3 p = uCam+d*t; vec2 e = vec2(.004+t*.0003, -.004-t*.0003);
  vec3 n = normalize(e.xyy*map(p+e.xyy).x + e.yyx*map(p+e.yyx).x + e.yxy*map(p+e.yxy).x + e.xxx*map(p+e.xxx).x);
  float occ = 0., sc = 1.; for(int i=1;i<5;i++){ float hh = .05*float(i*i); occ += (hh-map(p+n*hh).x)*sc; sc *= .6; } occ = clamp(1.-1.1*occ, .15, 1.);
  float m = h.y; vec3 alb = vec3(.9,.93,.97), em = vec3(0.); float spec = .0, sss = 0.;
  if(m < 1.5){ sss = 1.; n = normalize(n + (h33(uint(int(p.x*400.)*7919 ^ int(p.y*400.)*104729 ^ int(p.z*400.)*1299709))-.5)*.10); }
  else if(m < 2.5){ alb = vec3(.022,.021,.024); spec = .6; }
  else if(m < 3.5){ alb = vec3(.86,.30,.045)*(.75+.35*vnoise(vec2(dot(p,vec3(1.,.3,2.))*38., 2.))); }
  else if(m < 4.5){ float s = fract((p.x+p.y*1.3+atan(p.x-uOtt.x,p.z-uOtt.z)*.35)*3.2); alb = mix(vec3(.46,.035,.045), vec3(.74,.66,.52), step(.62,s)); alb *= .7+.3*sin(p.y*230.)*sin((p.x+p.z)*230.); }
  else if(m < 5.5) alb = vec3(.085,.060,.045);
  else if(m < 6.8){ alb = m > 6.2 ? vec3(.24,.025,.035) : vec3(.030,.028,.032); spec = .12; alb *= .8+.4*vnoise(p.xz*60.); }
  else if(m < 7.5){ alb = vec3(.10,.085,.06); spec = .5; }
  else { alb = vec3(.02); spec = .8; em = vec3(5.2,2.05,.55)*uFlick*uLantern.w*(.35+.65*smoothstep(.14,.0,abs(p.y-uLantern.y-.17))); }
  float vis = sunVis(p); float nl = dot(n,uSunDir); vec3 v = -d;
  vec3 c = alb*(uSunCol*vis*(max(nl,0.)*.86+.12*sss*smoothstep(-.4,.5,nl)) + skyAmbient(n)*occ*1.15);
  // Rose light coming back off the lit face of the mountain, from behind him.
  c += alb*vec3(.46,.20,.19)*(1.-uDay)*pow(clamp(dot(n, normalize(vec3(.05,.55,-.83)))*.6+.4,0.,1.),2.)*mix(.4,1.,occ);
  float fr = pow(1.-max(dot(n,v),0.),4.); c += (skyColor(reflect(d,n))*(.25+spec) )*fr*.35*occ;
  vec3 hv = normalize(uSunDir+v); c += uSunCol*vis*spec*pow(max(dot(n,hv),0.),60.);
  if(uLantern.w > 0.){ vec3 L = uLantern.xyz+vec3(0.,.2,0.)-p; float r2 = dot(L,L); float w = dot(n,L)/sqrt(r2); c += alb*vec3(2.5,1.02,.30)*uFlick*uLantern.w*(max(w,0.)*.85+sss*.22*smoothstep(-.7,.4,w))/(r2+.12)*mix(.5,1.,occ)*step(m,7.5);
    c += vec3(1.,.5,.2)*spec*pow(max(dot(n,normalize(normalize(L)+v)),0.),40.)/(r2+.2)*2.; }
  if(sss > .5){ vec3 gn = normalize(n + (h33(uint(int(p.x*300.)*7919 ^ int(p.y*300.)*104729 ^ int(p.z*300.)*1299709)+7u)*2.-1.)*.9); c += pow(max(dot(gn, normalize(v+normalize(vec3(.3,.8,.5)))),0.),220.)*vec3(.8,.9,1.2)*.8; }
  o = vec4(aerial(c+em, p), 1.);
  vec4 cp = uVP*vec4(p-uCam,1.); gl_FragDepth = cp.z/cp.w*.5+.5;
}`);

  P.init = () => {
    plant(); village();
    P.ott[1] = Land.height(P.ott[0], P.ott[2]) - .05;
    P.lantern[1] = P.ott[1] + 1.27;
  };

  P.draw = (E, cam) => {
    gl.enable(gl.DEPTH_TEST);
    TREE.use().set(E.env).set({ uVP: cam.vp.m, uTile: E.tile });
    for (const t of [nearTrees, farTrees]) { gl.bindVertexArray(t.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, t.n, t.k); }
    HOUSE.use().set(E.env).set({ uVP: cam.vp.m, uTile: E.tile });
    gl.bindVertexArray(houses.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, houses.nHouse, houses.k + 1);
    // The church is the last instance, so its tower shares the first house's corner.
    P.drawOtt(E, cam);
  };
  P.drawOtt = (E, cam) => {
    const o = E.ott; if (!o || M.len(M.sub(cam.pos, o.pos)) > 500) return;
    OTT.use().set(E.env).set({ uVP: cam.vp.m, uTile: E.tile, uOtt: o.pos, uHat: o.hat, uHatUp: M.norm(o.hatUp), uLantern: [...o.lantern, o.flame], uState: o.state, uFlick: .86 + .09 * Math.sin(E.env.uTime * 11) + .07 * Math.sin(E.env.uTime * 17.3 + 1), uBox: M.add(o.pos, [.45, 1.25, .25]), uHalf: [2.15, 1.75, 1.7] });
    gl.bindVertexArray(JLT.G.empty); gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.drawArrays(gl.TRIANGLES, 0, 36); gl.disable(gl.CULL_FACE);
  };
  return P;
})();
