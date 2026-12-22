'use strict';
// Snow crystals. One shape function with a handful of numbers per flake; six arms because water insists.
JLT.Crystal = (() => {
  const { gl, program, target, tri, empty, FSQ } = JLT.G;
  const { noise, env } = JLT.GLSL;
  const C = {};

  // uA: [plate radius, arm width, branch count, branch reach]
  // uB: [sub-branch reach, tip plate radius, taper, spacing skew]
  // uC: [ring count, ridge strength, folds (6 or 12), side-branch width]
  const SHAPE = `
float hexD(vec2 q, float r){ return dot(q, vec2(.8660254, .5)) - r*.8660254; }
// A facetted bar from the origin along +x: half width w, length l, pointed at 60 degrees like ice does it.
float bar(vec2 q, float l, float w){ q.y = abs(q.y); return max(max(q.y - w, dot(q - vec2(l,0.), vec2(.8660254,.5))), -q.x - w); }
// Returns signed distance; hgt gets the relief of the plate.
float crystal(vec2 p, vec4 A, vec4 B, vec4 K, float seed, float grow, out float hgt){
  float r = length(p), an = atan(p.y, p.x), sec = 6.2831853/K.z;
  float id = floor((an + sec*.5)/sec); an = abs(mod(an + sec*.5, sec) - sec*.5);
  uint s0 = uint(int(seed)); float flaw = 1. + (h11(s0*31u + uint(int(id)+16)) - .5)*.030;
  vec2 q = vec2(cos(an), sin(an))*r/flaw; vec2 raw = q;
  float R = grow; hgt = 0.;
  float cr = min(A.x, R); float d = hexD(q, cr); float plate = d;
  // Rings in the plate: each one is a change in the weather.
  float hd = dot(q, vec2(.8660254,.5))/.8660254;
  for(int i=0;i<5;i++){ if(float(i) >= K.x) break; float rr = A.x*(.22 + .74*fract(h11(s0+uint(i)*71u)*.35 + float(i)/max(K.x,1.))); if(rr < cr) hgt += smoothstep(.012, .0, abs(hd-rr))*.30; }
  hgt += .32*smoothstep(.0, .035, -plate);
  hgt += smoothstep(A.x*.26, A.x*.22, hd)*.12;
  // Seams where the six sectors meet.
  if(K.y > .0) hgt += K.y*smoothstep(.010, .0, abs(q.y - q.x*.57735)*.8660254)*step(hd, cr-.01)*.3;
  // The arm.
  float aw = A.y*mix(1., B.z, q.x); float arm = bar(q, R, aw); d = min(d, arm);
  hgt = max(hgt, .42*smoothstep(0., .02, -arm)); hgt += .42*smoothstep(A.y*.42+.004, 0., q.y)*step(q.x, R-.02);
  // A plate on the end of the arm.
  if(B.y > .01){ float pr = min(B.y, max(0., R - (1.-B.y*1.05))*1.25); vec2 t = q - vec2(R - pr, 0.); float an2 = atan(abs(t.y), t.x); float a3 = abs(mod(an2+.5235988, 1.0471976)-.5235988); vec2 tq = vec2(cos(a3), sin(a3))*length(t);
    float tp = hexD(tq, pr); d = min(d, tp); hgt = max(hgt, .40*smoothstep(0., .03, -tp)); hgt += (.22*smoothstep(.010,0.,abs(dot(tq,vec2(.866,.5))/.866-pr*.62)) + .2*smoothstep(.008,0.,tq.y)*step(length(tq),pr*.9))*step(tp,0.); }
  // Side branches, and branches on those.
  int n = int(A.w > 0. ? A.z : 0.);
  float x0 = max(A.x*.75, .10);
  for(int k=0;k<14;k++){
    if(k >= n) break; float f = (float(k)+.35+.5*h11(s0*17u+uint(k)))/float(n);
    float x = mix(x0, .95, pow(f, B.w)); if(x > R) continue;
    float want = A.w*(.35+.9*h11(s0*5u+uint(k)*13u)); want *= mix(1., .55, smoothstep(.6,1.,x));
    float l = min(min(want, .93)*x, (R-x)*(.85+.3*h11(s0+uint(k)*7u))); if(l < .006) continue;
    vec2 b = q - vec2(x,0.); vec2 u = vec2(.5*b.x + .8660254*b.y, -.8660254*b.x + .5*b.y);
    float bw = K.w*(.6+.8*h11(s0*3u+uint(k)))*mix(1.,.6,x); float e = bar(u, l, bw); d = min(d, e);
    hgt = max(hgt, .36*smoothstep(0.,.016,-e)); hgt += .30*smoothstep(bw*.45+.003,0.,abs(u.y))*step(e,-.002);
    if(B.x > .01 && l > .10){ float sp = .055 + .02*h11(s0+uint(k)*3u); float j = clamp(floor(u.x/sp), 1., floor(l/sp)-1.);
      for(int m=0;m<2;m++){ float jj = j - float(m); if(jj < 1.) break; float sx = jj*sp; float sl = min(B.x*(.4+.8*h11(uint(jj)+s0*9u+uint(k)*41u))*.22, (l-sx)*.7); sl = min(sl, sp*2.2); vec2 c = vec2(u.x-sx, abs(u.y)); vec2 w = vec2(.5*c.x+.8660254*c.y, -.8660254*c.x+.5*c.y); float g = bar(w, sl, bw*.5); d = min(d, g); hgt = max(hgt, .30*smoothstep(0.,.012,-g)); hgt += .18*smoothstep(bw*.3,0.,abs(w.y))*step(g,-.001); } }
  }
  return d*flaw;
}`;

  const BAKE = program('crystal', FSQ, noise + SHAPE + `
in vec2 uv; out vec4 o; uniform vec4 uA, uB, uC; uniform float uSeed, uGrow, uPx;
void main(){
  vec2 p = (uv*2.-1.)*1.08; float h, d = crystal(p, uA, uB, uC, uSeed, uGrow, h);
  float cov = smoothstep(uPx*1.2, -uPx*1.2, d);
  h += .035*(vnoise(p*9.+uSeed)-.5)*step(d,0.);
  o = vec4(h*cov, cov, smoothstep(.05, .0, abs(d)), 1.);
}`);

  // ---------- the microscope ----------
  const HERO = program('hero', `
uniform vec3 uTilt; uniform vec2 uCtr; uniform float uScale, uAsp; out vec2 vQ; out vec3 vX, vY;
void main(){ vec2 q = vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1))[gl_VertexID]; vQ = q*.5+.5;
  float cx = cos(uTilt.x), sx = sin(uTilt.x), cy = cos(uTilt.y), sy = sin(uTilt.y), cz = cos(uTilt.z), sz = sin(uTilt.z);
  mat3 m = mat3(cy,0.,-sy, 0.,1.,0., sy,0.,cy)*mat3(1.,0.,0., 0.,cx,sx, 0.,-sx,cx)*mat3(cz,sz,0., -sz,cz,0., 0.,0.,1.);
  vX = m[0]; vY = m[1]; vec3 p = m*vec3(q*1.08*uScale, 0.); float w = 1. - p.z*.28; gl_Position = vec4(uCtr*w + p.xy*vec2(1./uAsp,1.), 0., w); }`, noise + `
in vec2 vQ; in vec3 vX, vY; out vec4 o; uniform sampler2D uC; uniform float uPx, uFade, uTime; uniform vec3 uCold, uWarm, uKey; uniform vec2 uMouse;
vec3 back(vec2 d){ // coloured light from below the stage, as snowflake photographers do it
  float a = dot(d, normalize(vec2(.7,.72))); vec3 c = mix(uCold, uWarm, smoothstep(-.75, .85, a)); c += uKey*pow(clamp(a,0.,1.), 5.)*1.6; c += uCold*1.4*pow(clamp(dot(d, normalize(vec2(-.9,.3))),0.,1.),4.); return c; }
void main(){
  vec4 c = texture(uC, vQ); if(c.g < .004) discard;
  vec2 e = vec2(uPx*1.4, 0.); vec2 g = vec2(texture(uC,vQ+e.xy).r - texture(uC,vQ-e.xy).r, texture(uC,vQ+e.yx).r - texture(uC,vQ-e.yx).r);
  vec2 g2 = vec2(texture(uC,vQ+e.xy*5.).r - texture(uC,vQ-e.xy*5.).r, texture(uC,vQ+e.yx*5.).r - texture(uC,vQ-e.yx*5.).r);
  vec3 nl = normalize(vec3(-(g*4.2 + g2*1.5), 1.)); vec3 n = normalize(vX*nl.x + vY*nl.y + cross(vX,vY)*nl.z);
  vec2 q = vQ*2.-1.; vec2 b = q*.55 + uMouse*.35;
  // Three refractions, one per colour.
  vec3 col = vec3(back(b + n.xy*1.45).r, back(b + n.xy*1.58).g, back(b + n.xy*1.74).b)*(.16 + .70*n.z);
  vec3 L1 = normalize(vec3(.55+uMouse.x*.8, .65+uMouse.y*.8, .62)), L2 = normalize(vec3(-.8, .25, .45)), v = vec3(0.,0.,1.);
  float s1 = pow(max(dot(n, normalize(L1+v)),0.), 90.), s2 = pow(max(dot(n, normalize(L2+v)),0.), 46.);
  col += s1*vec3(1.25,1.15,1.05)*1.7 + s2*uCold*2.2;
  // Thin-film shimmer on the flats, tilting with the pointer.
  float film = c.r*3.1 + dot(n, vec3(uMouse, 1.))*2.2; col += (.5+.5*cos(6.2832*(film + vec3(0.,.33,.67))))*.085*c.g;
  col += c.b*c.g*.22*mix(uCold, vec3(1.), .5); // edges gather light
  float body = .34 + .30*smoothstep(.1,.8,c.r) + length(g)*2.2; body = clamp(body + s1 + s2*.5, 0., .96);
  float sp = pow(max(0., sin(h11(uint(int(vQ.x*900.))*7919u + uint(int(vQ.y*900.)))*80. + uTime*1.7 + uMouse.x*9.)), 60.); col += sp*.5*c.g;
  float a = c.g*body*uFade; o = vec4(col*c.g*uFade*(.55+.45*body)*1.15, a);
}`);

  // Other flakes around it, out of focus. One quad each, back to front.
  const CROWD = program('crowd', noise + `
layout(location=0) in vec4 aP; layout(location=1) in vec4 aQ; uniform float uZ, uAsp, uFocus, uTime; uniform vec2 uCtr, uDrift; out vec2 vQ; flat out vec4 vT; flat out vec3 vL;
void main(){ vec2 q = vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1))[gl_VertexID];
  float z = uZ - aP.z; gl_Position = vec4(9.); vT = vec4(0.); vQ = q; if(z < .25) return;
  float blur = clamp(abs(1./z - 1./uFocus)*7., 0., 5.); float s = aP.w/z;
  float a = aQ.y + uTime*aQ.z, t = aQ.w; vec2 r = vec2(cos(a)*q.x - sin(a)*q.y, (sin(a)*q.x + cos(a)*q.y)*mix(.45,1.,t));
  float grow = 1. + blur*.35; vec2 c = (aP.xy + uDrift*(.4+aQ.w) )/z; vec2 p = uCtr*clamp(1.-uZ/30.,0.,1.) + c + r*s*grow*1.08; gl_Position = vec4(p*vec2(1./uAsp,1.), 0., 1.);
  vQ = q*grow; vT = vec4(mod(aQ.x, 8.), floor(aQ.x/8.), clamp(log2(1.+blur*13.), 0., 6.), 1./(1.+blur*.75)); // Keep the crowd quiet behind the testimony.
  float hush = (uAsp > 1. ? smoothstep(-.05, .30, gl_Position.x) : smoothstep(.05, -.3, gl_Position.y))*smoothstep(12., 4., uZ);
  vL = vec3(smoothstep(.25, 1.1, z)*smoothstep(80., 40., z)*(1.-.74*hush), t, z); }`, `
in vec2 vQ; flat in vec4 vT; flat in vec3 vL; out vec4 o; uniform sampler2D uAtlas; uniform vec3 uCold, uWarm; uniform float uFade;
void main(){ vec2 q = vQ*.5+.5; if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) discard; q = clamp(q, .04, .96); vec4 c = textureLod(uAtlas, (vT.xy+q)/8., vT.z); float a = c.g*vT.w*.62*vL.x*uFade; vec3 k = mix(uCold, uWarm, vL.y*.8)*(.35 + 1.5*c.r + .5*c.b); o = vec4(k*a*1.25, a*.75); }`);

  // Deep field behind everything in the microscope.
  const FIELD = program('stage', FSQ, noise + `
in vec2 uv; out vec4 o; uniform float uFade, uAsp, uTime; uniform vec3 uCold, uWarm; uniform vec2 uCtr;
void main(){ vec2 q = (uv*2.-1.)*vec2(uAsp,1.); vec2 c = q - uCtr*vec2(uAsp,1.); float r = length(c);
  vec3 a = mix(uCold*.055, uWarm*.10, smoothstep(-1.4,1.6,q.x*.6+q.y)); a += uCold*.17*exp(-r*r*.9); a += .03*uWarm*fbm(q*1.3+uTime*.02, 3);
  o = vec4(a*uFade, uFade); }`);

  // ---------- what a flake looks like, from its number ----------
  const hash = (n) => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  C.hash = hash;
  C.KINDS = ['stellar dendrite', 'fernlike dendrite', 'sectored plate', 'stellar plate', 'hexagonal plate', 'twelve-branched crystal'];
  C.TEMP = [-15, -14, -12, -17, -2, -15];
  // The habit follows the temperature it grew at, roughly after Nakaya's diagram.
  C.params = (id) => {
    const h = (k) => hash(id * 16 + k + 1), t = h(0);
    const kind = t < .34 ? 0 : t < .56 ? 1 : t < .72 ? 2 : t < .89 ? 3 : t < .97 ? 4 : 5;
    let A, B, K;
    if (kind === 0 || kind === 5) { A = [.08 + .14 * h(1), .016 + .012 * h(2), 5 + Math.floor(6 * h(3)), .55 + .4 * h(4)]; B = [.35 + .65 * h(5), h(6) < .3 ? .07 + .05 * h(7) : 0, .55, .8 + .5 * h(8)]; K = [1 + Math.floor(3 * h(9)), .6, kind === 5 ? 12 : 6, .012 + .007 * h(10)]; if (kind === 5) { A[3] *= .52; A[2] = Math.min(A[2], 7); B[0] *= .3; } }
    else if (kind === 1) { A = [.05 + .05 * h(1), .013 + .007 * h(2), 11 + Math.floor(3.9 * h(3)), .85 + .25 * h(4)]; B = [.7 + .5 * h(5), 0, .6, 1]; K = [1, .3, 6, .0085 + .004 * h(10)]; }
    else if (kind === 2) { A = [.42 + .22 * h(1), .045 + .03 * h(2), 2 + Math.floor(3 * h(3)), .35 + .3 * h(4)]; B = [0, .17 + .10 * h(7), 1, 1.1]; K = [3 + Math.floor(2.9 * h(9)), 1, 6, .028 + .02 * h(10)]; }
    else if (kind === 3) { A = [.22 + .2 * h(1), .024 + .016 * h(2), 2 + Math.floor(4 * h(3)), .25 + .35 * h(4)]; B = [h(5) < .4 ? .4 : 0, .16 + .16 * h(7), .85, .9]; K = [2 + Math.floor(3 * h(9)), .8, 6, .016 + .012 * h(10)]; }
    else { A = [.86 + .10 * h(1), .03, 0, 0]; B = [0, 0, 1, 1]; K = [4 + Math.floor(1.9 * h(9)), 1, 6, .02]; }
    return { kind, A, B, K, seed: Math.floor(h(11) * 60000) + 1 };
  };

  C.init = () => {
    C.tex = target(1024, 1024, [{ fmt: 'rgba16f', mips: true }]);
    // Sheet of 64 strangers for the crowd.
    const A = target(2048, 2048, [{ fmt: 'rgba8', mips: true }]); A.bind(); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    BAKE.use(); for (let i = 0; i < 64; i++) { const c = C.params(i * 7919 + 13); gl.viewport((i % 8) * 256 + 4, (i >> 3) * 256 + 4, 248, 248); BAKE.set({ uA: c.A, uB: c.B, uC: c.K, uSeed: c.seed, uGrow: 1, uPx: 2 / 248 }); tri(); }
    gl.bindTexture(gl.TEXTURE_2D, A.c[0].tex); gl.generateMipmap(gl.TEXTURE_2D); C.atlas = A.c[0];
    const N = 420, rows = []; for (let i = 0; i < N; i++) { const h = (k) => hash(i * 91 + k * 7 + 5); const z = -26 + 86 * Math.pow(h(0), .8); const a = h(1) * 6.283, far = Math.max(0, -z), R = 2.2 + far * .16 + (Math.max(0, z) * .35 + 8 + far * .5) * Math.sqrt(h(2)); rows.push([Math.cos(a) * R, Math.sin(a) * R * .8, z, .45 + .8 * h(3), Math.floor(h(4) * 64), h(5) * 6.28, (h(6) - .5) * .25, h(7)]); }
    rows.sort((a, b) => a[2] - b[2]);
    const vao = gl.createVertexArray(), b = gl.createBuffer(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rows.flat()), gl.STATIC_DRAW);
    for (const k of [0, 1]) { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, 4, gl.FLOAT, false, 32, k * 16); gl.vertexAttribDivisor(k, 1); } gl.bindVertexArray(null);
    C.crowd = { vao, n: N };
  };

  let last = '';
  C.grow = (id, g) => {
    const key = id + ':' + g.toFixed(4); if (key === last) return; last = key;
    const c = C.params(id); C.tex.bind(); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    BAKE.use().set({ uA: c.A, uB: c.B, uC: c.K, uSeed: c.seed, uGrow: g, uPx: 2.16 / 1024 }); tri();
    gl.bindTexture(gl.TEXTURE_2D, C.tex.c[0].tex); gl.generateMipmap(gl.TEXTURE_2D);
  };
  // m: { fade, zoom, ctr, scale, tilt, mouse, cold, warm, key, time, hero }
  C.draw = (dst, m) => {
    dst.bind(); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const asp = dst.w / dst.h;
    FIELD.use().set({ uFade: m.fade, uAsp: asp, uTime: m.time, uCold: m.cold, uWarm: m.warm, uCtr: m.ctr }); tri();
    CROWD.use().set({ uZ: m.zoom, uAsp: asp, uFocus: 3.2, uTime: m.time, uCtr: m.ctr, uDrift: [Math.sin(m.time * .13) * .5 - m.mouse[0] * .5, -m.time * .02 % 1 - m.mouse[1] * .5], uAtlas: C.atlas, uCold: m.cold, uWarm: m.warm, uFade: m.fade });
    gl.bindVertexArray(C.crowd.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, C.crowd.n);
    if (m.hero > 0) { HERO.use().set({ uTilt: m.tilt, uCtr: m.ctr, uScale: m.scale * 3.2 / m.zoom, uAsp: asp, uC: C.tex.c[0], uPx: 1 / 1024, uFade: m.fade * m.hero, uTime: m.time, uCold: m.cold, uWarm: m.warm, uKey: m.key, uMouse: m.mouse }); gl.bindVertexArray(empty); gl.drawArrays(gl.TRIANGLES, 0, 6); }
    gl.disable(gl.BLEND);
  };
  // Points inside a crystal, for the million to stand on.
  C.sites = (id, n) => {
    const s = 512, t = target(s, s, ['rgba8']), c = C.params(id); t.bind(); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    BAKE.use().set({ uA: c.A, uB: c.B, uC: c.K, uSeed: c.seed, uGrow: 1, uPx: 2.16 / s }); tri();
    const px = new Uint8Array(s * s * 4); gl.readPixels(0, 0, s, s, gl.RGBA, gl.UNSIGNED_BYTE, px); t.free();
    const cdf = new Float64Array(s * s); let sum = 0; for (let i = 0; i < s * s; i++) { const cov = px[i * 4 + 1] / 255, h = px[i * 4] / 255; sum += cov * (.25 + 1.6 * h * h + .35 * px[i * 4 + 2] / 255); cdf[i] = sum; }
    const out = new Float32Array(n * 3); let k = 0; // stratified, then shuffled by the reader
    for (let i = 0; i < n; i++) { const u = (i + hash(i)) / n * sum; while (k < s * s - 1 && cdf[k] < u) k++; out[i * 3] = ((k % s + hash(i * 3 + 1)) / s * 2 - 1) * 1.08; out[i * 3 + 1] = (((k / s | 0) + hash(i * 3 + 2)) / s * 2 - 1) * 1.08; out[i * 3 + 2] = px[k * 4] / 255; }
    return out;
  };
  return C;
})();
