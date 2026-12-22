'use strict';
/* Builds and draws the instanced props. Instance layout: pos+yaw, colour+seed, scale, fossil, gone-at, tilt */
SHADERS.treeVS = COMMON + `
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aL; // leaf corner xy, is leaf, seed
layout(location=4) in vec4 iA;                                                            // x, z, size, seed
uniform float uPass,uTrees;out vec3 wp,nn;out vec2 lq;flat out vec3 tn;
void main(){
  float s=mod(season,4.);
  float age=fract(iA.w*7.3+sNow*.055*(.6+.8*iA.w));float gr=smoothstep(0.,.35,age)*step(age,.985);
  float k=iA.z*uTrees*(.25+.75*gr)*smoothstep(iA.w*.5,iA.w*.5+.5,uTrees);if(uTrees<.99&&k<.03)k=0.;
  float full=min(smoothstep(3.4,4.1,s)+step(s,2.9)*smoothstep(-.6,.3,s),1.)*(1.-smoothstep(2.05+aL.w*.7,2.2+aL.w*.75,s)*step(s,3.4));
  vec3 p=aP*k;vec3 n=aN;
  float a=iA.w*40.,c=cos(a),q=sin(a);mat2 r=mat2(c,q,-q,c);p.xz=r*p.xz;n.xz=r*n.xz;
  float sway=p.y*p.y*.0016;p.x+=sin(time*2.1+iA.x*.3+p.y*.2)*sway*1.2;p.z+=sin(time*1.7+iA.y*.3)*sway;
  vec3 w=vec3(iA.x,0.,iA.y)+p;w.y-=.15;
  if(aL.z>.5){float z=k*.145*full*(.6+.8*aL.w);w+=(camRight*aL.x+camUp*aL.y)*z*1.5;}
  wp=w;nn=n;lq=aL.xy;tn=vec3(aL.z,aL.w,iA.w);
  if(uPass>.5){gl_Position=sunProj*vec4(w,1.);return;}
  if(reflPass>.5)w.y=-w.y;gl_Position=viewProj*vec4(w,1.);}`;
SHADERS.treeFS = COMMON + LIGHT + `in vec3 wp,nn;in vec2 lq;flat in vec3 tn;out vec4 o;uniform float uPass;
void main(){
  if(tn.x>.5){float a=atan(lq.y,lq.x)+tn.y*20.,r=length(lq);float e=.62+.25*sin(a*3.+tn.y*50.)+.16*sin(a*7.+tn.z*30.);if(r>e)discard;}
  if(uPass>.5){o=vec4(.05,.06,.03,1.);return;}
  vec3 V=normalize(camPos-wp),N=normalize(nn);vec3 alb;float s=mod(season,4.);
  if(tn.x>.5){
    vec3 gn=mix(vec3(.17,.30,.035),vec3(.055,.125,.022),smoothstep(0.,.9,s))*(.75+.5*tn.y);
    if(s>3.)gn=vec3(.20,.33,.05);
    vec3 au=mix(vec3(.80,.33,.02),vec3(.55,.055,.02),smoothstep(.3,.75,tn.z+(tn.y-.5)*.25));au=mix(au,vec3(.88,.62,.06),step(.72,fract(tn.z*3.7)));
    alb=mix(gn,au,smoothstep(1.35+tn.z*.4,1.75+tn.z*.4,s)*step(s,3.3));
    float mu=pow(sat(dot(-V,sunDir)*.5+.5),4.);
    float nl=dot(N,sunDir);vec3 c=alb*(sunCol*(.20+.8*sat(nl*.6+.4))/PI*.8+skyDiffuse(N)*(.45+.55*sat(N.y*.5+.6)));
    c+=alb*sunCol*(.16+.9*mu)*.42;o=vec4(aerial(c,wp),1.);return;}
  alb=vec3(.085,.062,.045)*(.6+.8*texture(uNoise,vec2(wp.x+wp.z,wp.y*.3)*.5).r);alb=mix(alb,vec3(.8,.85,.92),smoothstep(.2,.7,N.y)*snow);
  vec3 c=alb*(sunCol*sat(dot(N,sunDir))/PI+skyDiffuse(N));o=vec4(aerial(c,wp),1.);}`;

/* Grass around the camera, placed by instance number. */
SHADERS.grassVS = COMMON + HEIGHT + `out vec3 wp;out float tip,var;
void main(){float id=float(gl_InstanceID);vec3 r=h33(vec3(id,id*.37+3.,11.)),q=h33(vec3(id*.7,2.,id*.13));
  vec2 p=vec2((r.x-.5)*46.,14.-r.y*44.);p.x*=.35+.65*smoothstep(15.,-6.,p.y);
  int b=gl_VertexID/3,v=gl_VertexID%3;float a=q.x*6.3+float(b)*2.1;float h=(.10+.34*q.y*q.y)*grassy*smoothstep(q.z*.7,q.z*.7+.3,grassy)*(1.-.75*lot*(1.-decay));
  h*=smoothstep(.55,1.1,length(p));
  vec2 o=vec2(cos(a),sin(a));vec3 w=vec3(p.x,H(p),p.y);w.xz+=o*.03*float(b);
  if(v<2)w.xz+=vec2(-o.y,o.x)*(v==0?-1.:1.)*.012;else{w.y+=h;w.xz+=o*h*.45+vec2(sin(time*2.3+p.x*.8+p.y*.5),cos(time*1.9+p.x))*h*.16;}
  tip=v<2?0.:1.;var=q.z;wp=w;gl_Position=viewProj*vec4(w,1.);}`;
SHADERS.grassFS = COMMON + LIGHT + `in vec3 wp;in float tip,var;out vec4 o;
void main(){float s=mod(season,4.);vec3 g=mix(vec3(.13,.24,.03),vec3(.10,.17,.03),sat(s));g=mix(g,vec3(.42,.27,.07),smoothstep(1.2,2.1,s)*step(s,3.5));g*=.7+.6*var;
  vec3 V=normalize(wp-camPos);float mu=pow(sat(dot(V,sunDir)*.5+.5),4.);vec3 sh=mapShadow(wp,.002);
  vec3 c=g*(.35+.65*tip)*(sunCol*sh*(.16+.55*mu*tip)+ambUp*.8);o=vec4(aerial(c,wp),1.);}`;

SHADERS.fishVS = COMMON + `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in float aK;uniform vec4 uKind;out vec3 wp,nn,lp;flat out float id;
vec3 path(float i,float t){vec3 r=h33(vec3(i,i*.31+2.,4.));float R=2.6+4.6*r.x*r.x+1.2*sin(t*.23+r.z*3.);float a=t*(.55+.12*r.y)/(.45+R*.13)+r.z*6.28+i*.0;
  float y=1.2+6.6*r.y+1.0*sin(t*.31+r.x*6.)+1.3*sin(a*1.+t*.17);return vec3(sin(a)*R,y,cos(a)*R*.85);}
void main(){vec3 p=aP,n=aN;lp=aP;
  if(uKind.x<.5){id=float(gl_InstanceID);float t=time;vec3 c=path(id,t),d=normalize(path(id,t+.06)-c);vec3 s=normalize(cross(vec3(0,1,0),d)),u=cross(d,s);
    float w=sin(t*9.+id*1.7+p.x*3.4)*.10*(1.1-p.x);float z=(.16+.16*h11(id+3.))*uKind.y;p.z+=w;
    wp=c+(d*p.x+u*p.y+s*p.z)*z;nn=d*n.x+u*n.y+s*n.z;}
  else{id=-1.;float t=time*.55;float bend=sin(t+p.x*1.5)*.16*(1.2-p.x)*(1.2-p.x);p.y+=bend;n.x-=cos(t+p.x*1.5)*.22*(1.2-p.x)*n.y;
    if(aK>.5)p.y+=sin(t*.8+1.)*abs(p.z)*.35;
    float a=uKind.w,c=cos(a),s=sin(a);p=vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z);n=vec3(c*n.x+s*n.z,n.y,-s*n.x+c*n.z);
    wp=vec3(uKind.y,17.+sin(time*.21)*1.2,uKind.z)+p*11.5;nn=n;}
  gl_Position=viewProj*vec4(wp,1.);}`;
SHADERS.fishFS = COMMON + LIGHT + `in vec3 wp,nn,lp;flat in float id;out vec4 o;
void main(){vec3 N=normalize(nn),V=normalize(camPos-wp);if(dot(N,V)<0.)N=-N;
  float d=max(0.,seaY-wp.y);vec3 sun=sunCol*exp(-vec3(.12,.035,.03)*d*.22);
  vec2 cq=wp.xz;float ca=.3+.8*causticNet(cq,1.);
  vec3 alb;float sp;
  if(id>=0.){alb=mix(vec3(.75,.78,.72),vec3(.06,.12,.16),smoothstep(-.02,.09,lp.y));alb=mix(alb,vec3(.9,.65,.1),smoothstep(.03,.0,abs(lp.y-.01))*.8);if(length(lp.xy-vec2(.66,.03))<.045)alb=vec3(.01);sp=1.;}
  else{float n=texture(uNoise,vec2(lp.x*.4,lp.z*.5+lp.y*.4)).r;alb=mix(vec3(.52,.56,.55),vec3(.045,.065,.08),smoothstep(-.10,.02,lp.y+.05*(n-.5)));alb*=.7+.7*n;
    if(lp.y<-.06)alb*=.72+.28*smoothstep(.2,.5,abs(fract(lp.z*24.)-.5));if(length(lp.xy-vec2(.70,-.035))<.012)alb=vec3(.0);sp=.25;}
  vec3 c=alb*(sun*ca*sat(dot(N,sunDir))/PI+skyDiffuse(N)*.8+sunCol*vec3(.01,.05,.06)*.6);
  vec3 h=normalize(V+sunDir);c+=sun*pow(sat(dot(N,h)),40.)*sp*.5*ca+sp*skyDiffuse(reflect(-V,N))*.35;
  o=vec4(c,1.);}`;

const Props = (() => {
  const vnj = (x, y) => { // the shader's value noise, so the fossils sit exactly on the column's face
    const fr = v => v - Math.floor(v), h = (a, b) => { let p = fr(a * .1031), q = fr(b * .1031), r = fr(a * .1031); const d = p * (q + 33.33) + q * (r + 33.33) + r * (p + 33.33); p += d; q += d; r += d; return fr((p + q) * r); };
    const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * u * (u * (u * 6 - 15) + 10); v = v * v * v * (v * (v * 6 - 15) + 10);
    return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v);
  };
  const fbm3 = (x, y) => { let s = 0, a = .5; for (let i = 0; i < 3; i++) { s += a * vnj(x, y);[x, y] = [(.8 * x - .6 * y) * 2.03 + 17, (.6 * x + .8 * y) * 2.03 + 17]; a *= .5; } return s / .875; };
  function columnRadius(a, y) {
    const dx = Math.sin(a), dz = Math.cos(a), yy = y + .7 * vnj(dx * 2 + y * .03, dz * 2 + y * .03);
    const bed = vnj(yy * .42, 7.5) * .55 + vnj(yy * .19, 21.5) * .45, q = ((a / (2 * Math.PI)) % 1 + 1) % 1, sm = smooth;
    let fl = (fbm3(a * 3.2, y * .02 + 3) - .5) * 2.6 * sm(0, -8, y); fl = fl || 0;
    return 4.5 + vnj(dx * 3, dz * 3) * 1.1 + (bed - .5) * 2.1 * sm(0, -3, y) + fl * sm(0, .25, q) * (1 - sm(.75, 1, q)) - .35 * sm(0, -2, y) + Math.pow(Math.max(0, -y) / 90, 1.8) * 5;
  }

  const inst = (o) => [o.x || 0, o.y || 0, o.z || 0, o.yaw || 0, ...(o.c || [.5, .5, .5]), o.seed || 0, o.k || 1, o.fos || 0, o.gone || 0, o.tilt || 0];
  const IA = [[4, 4, 0], [5, 4, 4], [6, 4, 8]];
  const POSTS = [[-14, -17.3], [14, -17.3], [-12.5, 3.5], [12.5, 3.5], [-30, -17.3], [30, -17.3]];

  function treeMesh(seed) {
    let s = seed; const rnd = () => h01(s++ * 1.713 + seed * 9.1);
    const d = [], leaf = [];
    const limb = (a, b, r0, r1, n = 5) => {
      const t = V3.norm(V3.sub(b, a)), u = V3.norm(V3.cross(Math.abs(t[1]) > .9 ? [1, 0, 0] : [0, 1, 0], t)), w = V3.cross(t, u);
      const at = (c, r, i) => { const q = i / n * 2 * Math.PI, nn = V3.add(V3.mul(u, Math.cos(q)), V3.mul(w, Math.sin(q))); return [V3.add(c, V3.mul(nn, r)), nn]; };
      for (let i = 0; i < n; i++) { const A = at(a, r0, i), B = at(a, r0, i + 1), C = at(b, r1, i + 1), D = at(b, r1, i); for (const v of [A, B, C, A, C, D]) d.push(...v[0], ...v[1], 0, 0, 0, 0); }
    };
    const grow = (p, dir, len, r, lvl) => {
      const q = V3.add(p, V3.mul(dir, len)); limb(p, q, r, r * .66, lvl ? 4 : 7);
      if (lvl >= 2) for (let i = 0; i < 9; i++) leaf.push(V3.add(q, [(rnd() - .5) * 2.7, (rnd() - .4) * 2.0, (rnd() - .5) * 2.7]));
      if (lvl >= 3) return;
      const n = lvl === 0 ? 5 : 3;
      for (let i = 0; i < n; i++) {
        const a = (i + rnd() * .7) / n * 2 * Math.PI, tilt = .45 + rnd() * .45, sd = [Math.cos(a) * tilt, 0, Math.sin(a) * tilt];
        const at = lvl === 0 ? V3.add(p, V3.mul(dir, len * (.62 + .38 * i / n))) : q;
        grow(at, V3.norm(V3.add(V3.mul(dir, .85), sd)), len * (lvl === 0 ? .52 : .68) * (.8 + .4 * rnd()), r * (lvl === 0 ? .5 : .62), lvl + 1);
      }
    };
    grow([0, 0, 0], V3.norm([(rnd() - .5) * .15, 1, (rnd() - .5) * .15]), 4.4, .24, 0);
    const c = leaf.reduce((a, b) => V3.add(a, b), [0, 0, 0]).map(v => v / leaf.length);
    for (const l of leaf) { const n = V3.norm(V3.add(V3.sub(l, c), [0, 1, 0])), sd = rnd(); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) d.push(...l, ...n, x, y, 1, sd); }
    return new Float32Array(d);
  }

  function fishMesh(whale) {
    const B = new Builder(), N = whale ? 24 : 10, rings = [];
    const prof = whale
      ? [[-1, .012, .010], [-.92, .03, .022], [-.7, .07, .05], [-.45, .115, .09], [-.15, .155, .14], [.15, .17, .165], [.45, .165, .165], [.7, .135, .14], [.86, .10, .10], [.96, .055, .06], [1, .01, .01]]
      : [[-.72, .035, .015], [-.5, .09, .035], [-.2, .19, .07], [.15, .24, .09], [.5, .20, .085], [.78, .12, .06], [.95, .05, .03], [1, .005, .005]];
    const fine = []; // smooth the profile
    for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < 4; j++) { const t = j / 4, q = k => prof[Math.max(0, Math.min(prof.length - 1, i + k))]; fine.push([0, 1, 2].map(c => { const a = q(-1)[c], b = q(0)[c], d = q(1)[c], e = q(2)[c]; return .5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); })); }
    fine.push(prof[prof.length - 1]);
    for (const [x, h, w] of whale ? fine : prof) rings.push(Array.from({ length: N }, (_, i) => { const a = i / N * 2 * Math.PI; return [x, Math.sin(a) * h + (whale ? .02 * x : 0), Math.cos(a) * w]; }));
    B.loft(rings, true, 0, 0, true);
    const raw = B.d, d = [];
    for (let i = 0; i < raw.length; i += 10) d.push(...raw.slice(i, i + 6), 0);
    const tri = (a, b, c, k) => { const n = V3.norm(V3.cross(V3.sub(b, a), V3.sub(c, a))); for (const p of [a, b, c]) d.push(...p, ...n, k); };
    if (whale) {
      for (const s of [-1, 1]) {
        tri([-.95, 0, 0], [-1.10, .0, s * .30], [-1.19, .0, s * .27], 0); tri([-.95, 0, 0], [-1.19, .0, s * .27], [-1.06, 0, 0], 0);
        tri([.48, -.07, s * .13], [.20, -.17, s * .46], [.10, -.17, s * .44], 1); tri([.48, -.07, s * .13], [.10, -.17, s * .44], [.30, -.08, s * .14], 1);
      }
      tri([-.42, .10, 0], [-.60, .165, 0], [-.60, .07, 0], 0);
    } else {
      tri([-.66, 0, 0], [-1.05, .24, 0], [-.92, 0, 0], 0); tri([-.66, 0, 0], [-.92, 0, 0], [-1.05, -.24, 0], 0);
      tri([.25, .2, 0], [-.3, .34, 0], [-.35, .14, 0], 0); tri([.1, -.2, 0], [-.2, -.30, 0], [-.3, -.14, 0], 0);
    }
    return new Float32Array(d);
  }

  function build(M) {
    const paint = [[.60, .02, .02], [.75, .74, .70], [.02, .06, .20], [.30, .32, .34], [.03, .03, .035], [.55, .30, .03], [.03, .16, .14], [.62, .60, .52], [.35, .02, .05], [.10, .22, .42]];
    const cars = []; let k = 0;
    const add = (x, z, yaw) => { const h = h01(k * 3.1 + 2), keep = h01(k * 5.7 + 9) > .70; cars.push(...inst({ x, z, yaw: yaw + (h - .5) * .05, c: paint[Math.floor(h01(k * 7.3 + 1) * paint.length)], seed: h, gone: keep ? 0 : 14 + 13 * h })); k++; };
    for (let i = -10; i <= 9; i++) { const x = i * 2.8 + 1.4; if (Math.abs(x) > 2.8) add(x, -12.5, -Math.PI / 2); if (h01(i + 50) > .12) add(x, -21.9, -Math.PI / 2); }
    const cm = carMesh();
    M.cars = GLX.mesh(cm, 10, PROP_ATTR, null, new Float32Array(cars), 12, IA);
    M.lot = GLX.mesh(lotMesh(POSTS), 10, PROP_ATTR, null, new Float32Array(inst({})), 12, IA);
    const h = 8.35, p = i => [POSTS[i][0], h, POSTS[i][1]];
    M.flags = GLX.mesh(buntingMesh([[p(0), p(1), 1.5], [p(0), p(2), 1.0], [p(1), p(3), 1.0], [p(4), p(0), .9], [p(1), p(5), .9], [p(2), [-14, h, 22], .9], [p(3), [14, h, 22], .9]]), 10, PROP_ATTR, null, new Float32Array(inst({})), 12, IA);
    M.blower = GLX.mesh(blowerMesh(), 10, PROP_ATTR, null, new Float32Array(inst({})), 12, IA);
    const fos = [];
    const put = (a, y, tilt, flipIt, c) => { const r = columnRadius(((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), y + .7) - .42; fos.push(...inst({ x: Math.sin(a) * r, y, z: Math.cos(a) * r, yaw: a + (flipIt ? Math.PI : 0), c, fos: 1, tilt, k: 1.12 })); };
    put(.28, -4.7, .05, false, paint[0]); put(-.52, -7.6, -.07, true, paint[9]); put(.62, -11.2, .10, true, paint[5]); put(-.12, -14.6, -.04, false, paint[2]);
    put(-.72, -18.4, .08, false, paint[7]); put(.38, -21.5, -.10, true, paint[6]); put(-.25, -27.0, .05, true, paint[0]); put(.72, -30.5, .05, false, paint[1]); put(1.35, -6.5, .02, false, paint[4]); put(-1.4, -12.5, .0, true, paint[3]);
    M.fossils = GLX.mesh(cm, 10, PROP_ATTR, null, new Float32Array(fos), 12, IA);

    M.trees = [3, 17, 41].map((sd, v) => {
      const t = []; for (let i = 0; i < 95; i++) {
        const q = i * 3 + v, r = 15 + 125 * Math.pow(h01(q * 1.9 + .3), 1.25), a = h01(q * 2.7 + .7) * 2 * Math.PI, x = Math.sin(a) * r, z = Math.cos(a) * r;
        if (z > -2 && Math.abs(x) < 9 + z * .55) continue;
        if (Math.abs(x) < 6 && z > -34) continue;
        t.push(x, z, .75 + .75 * h01(q * 5.1), h01(q * 8.3 + .1));
      }
      return GLX.mesh(treeMesh(sd), 10, [[0, 3, 0], [1, 3, 3], [2, 4, 6]], null, new Float32Array(t), 4, [[4, 4, 0]]);
    });
    M.fish = GLX.mesh(fishMesh(false), 7, [[0, 3, 0], [1, 3, 3], [2, 1, 6]]);
    M.whale = GLX.mesh(fishMesh(true), 7, [[0, 3, 0], [1, 3, 3], [2, 1, 6]]);
  }

  function drawSolid(M, st, prog, shadow, mirror) {
    if (st.lotOn) { GLX.draw(M.lot); GLX.draw(M.cars); GLX.draw(M.flags); }
    if (st.blower) GLX.draw(M.blower);
    if (st.f.canyon > .05 && !shadow && !mirror) GLX.draw(M.fossils);
  }
  function drawTrees(M, st, prog) { prog.set({ uTrees: st.trees }); for (const t of M.trees) GLX.draw(t); }
  function drawFish(M, st, prog) {
    prog.set({ uKind: [0, st.fish, 0, 0] }); GLX.draw(M.fish, 420);
    if (st.whale) { prog.set({ uKind: st.whale }); GLX.draw(M.whale); }
  }
  return { build, drawSolid, drawTrees, drawFish };
})();
