// Cloth on the GPU. Every garment is a set of rectangular patches packed into one atlas of
// particle positions. A patch is cut from a function T(u,v) -> bind-pose point: its rest lengths
// are measured off that shape, then gravity and the body take over. One fragment pass per patch
// per substep does constraints (Jacobi), collisions, air and integration.

const ATLAS_W = 512, ATLAS_H = 256, MAX_CAPS = 20;

const SOLVE_FS = `
layout(location=0) out vec4 oX; layout(location=1) out vec4 oP;
uniform sampler2D uX,uP,uS0,uS1,uS2;
uniform ivec4 uRect;      // x0, y0, nu, nv
uniform ivec4 uTopo;      // wrap, strip width, first cut row, tether row
uniform ivec4 uGrabI;     // active, column, row
uniform vec4 uGrabP;      // target, radius in cells
uniform vec4 uPhys;       // bend, drag, pressure, shear
uniform vec4 uPhys2;      // friction, damping, gravity, pin scale
uniform vec4 uCaps[${MAX_CAPS * 2}];
uniform int uNCap;
uniform vec4 uSkin[48];
uniform float uH,uTime;
uniform vec3 uWind,uBodyV;

ivec2 ij; vec3 p, sum; float wsum;

bool hop(ivec2 d, out ivec2 o){
  o=ij+d;
  if(o.y<0||o.y>=uRect.w) return false;
  if(uTopo.x==1) o.x=(o.x+uRect.z)%uRect.z; else if(o.x<0||o.x>=uRect.z) return false;
  if(uTopo.y>0 && d.x!=0 && max(o.y,ij.y)>=uTopo.z && o.x/uTopo.y!=ij.x/uTopo.y) return false;
  return true;
}
vec3 P(ivec2 q){ return texelFetch(uP,uRect.xy+q,0).xyz; }
vec4 S(ivec2 q){ return texelFetch(uS1,uRect.xy+q,0); }
vec4 Q(ivec2 q){ return texelFetch(uS2,uRect.xy+q,0); }
void con(vec3 q,float rest,float push,float pull){
  vec3 d=q-p; float l=length(d)+1e-7, k=l<rest?push:pull;
  sum+=d*((l-rest)/l*.5*k); wsum+=k;
}
vec3 skin(vec3 t,int b){ vec4 h=vec4(t,1.); return vec3(dot(uSkin[b*3],h),dot(uSkin[b*3+1],h),dot(uSkin[b*3+2],h)); }
vec3 gust(vec3 q){
  vec3 a=q*2.1+vec3(uTime*1.7,uTime*.6,-uTime*2.3), b=q.zxy*5.3+vec3(-uTime*2.9,uTime*3.1,uTime*1.3);
  return vec3(sin(a.y+sin(a.z)),.5*sin(a.z+sin(a.x)),sin(a.x+sin(a.y)))*.6+vec3(sin(b.x)*cos(b.y),sin(b.y)*cos(b.z),sin(b.z)*cos(b.x))*.4;
}
void main(){
  ivec2 tx=ivec2(gl_FragCoord.xy); ij=tx-uRect.xy;
  vec3 x=texelFetch(uX,tx,0).xyz; p=texelFetch(uP,tx,0).xyz;
  vec4 s0=texelFetch(uS0,tx,0), s1=texelFetch(uS1,tx,0);
  sum=vec3(0); wsum=0.;
  ivec2 o; vec3 L=p,R=p,U=p,D=p;
  if(hop(ivec2(1,0),o)){ R=P(o); con(R,s1.x,1.,1.); }
  if(hop(ivec2(-1,0),o)){ L=P(o); con(L,S(o).x,1.,1.); }
  float up=0.,dn=0.;
  if(hop(ivec2(0,-1),o)){ U=P(o); up=abs(s1.y-S(o).y); con(U,up,1.,1.); }
  if(hop(ivec2(0,1),o)){ D=P(o); dn=abs(s1.y-S(o).y); con(D,dn,1.,1.); }
  float sh=uPhys.w, bd=uPhys.x;
  vec4 s2=texelFetch(uS2,tx,0); // rest lengths along both diagonals and across two cells
  if(hop(ivec2(1,1),o)) con(P(o),s2.x,sh,sh);
  if(hop(ivec2(-1,1),o)) con(P(o),s2.y,sh,sh);
  if(hop(ivec2(-1,-1),o)) con(P(o),Q(o).x,sh,sh);
  if(hop(ivec2(1,-1),o)) con(P(o),Q(o).y,sh,sh);
  if(hop(ivec2(2,0),o)) con(P(o),s2.z,bd,0.);
  if(hop(ivec2(0,2),o)) con(P(o),s2.w,bd,.3);
  if(hop(ivec2(-2,0),o)) con(P(o),Q(o).z,bd,0.);
  if(hop(ivec2(0,-2),o)) con(P(o),Q(o).w,bd,.3);
  vec3 q=p+sum/max(wsum,1.)*1.55;

  // long-range tether: no point may drift further from its seam than the cloth between them
  int tr=uTopo.w;
  if(tr>=0 && ij.y>tr && uPhys2.w>.5){
    ivec2 a=ivec2(ij.x,tr); vec3 d=q-P(a); float l=length(d), m=abs(s1.y-S(a).y)*1.015;
    if(l>m) q-=d*((l-m)/l*.85);
  }
  float pin=s0.w*uPhys2.w;
  int bones=int(s1.w); vec3 t=vec3(0);
  if(pin>0.){
    t=mix(skin(s0.xyz,(bones>>4)&15),skin(s0.xyz,bones&15),float(bones>>8)/255.);
    q=mix(q,t,pin);
  }
  if(uGrabI.x==1){
    vec2 g=vec2(ij-uGrabI.yz); if(uTopo.x==1) g.x-=float(uRect.z)*round(g.x/float(uRect.z));
    float w=exp(-dot(g,g)/(uGrabP.w*uGrabP.w));
    q=mix(q,uGrabP.xyz,w*.22);
  }
  // body
  float th=s1.z;
  if(pin<.999) for(int i=0;i<uNCap;i++){
    vec4 a=uCaps[i*2], b=uCaps[i*2+1]; vec3 ba=b.xyz-a.xyz, pa=q-a.xyz;
    float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-8),0.,1.); vec3 d=pa-ba*h; float r=mix(a.w,b.w,h)+th, l=length(d);
    if(l<r){ vec3 n=d/max(l,1e-6); q+=n*(r-l); vec3 mv=q-x-uBodyV*uH; mv-=n*dot(mv,n); q-=mv*uPhys2.x*.5; }
  }
  // floor
  if(q.y<th){ q.y=th; q.xz=mix(q.xz,x.xz,uPhys2.x); }

  vec3 v=(q-x)/uH;
  float sp=length(v); if(sp>14.) v*=14./sp;
  vec3 n=cross(D-U,R-L); float nl=length(n); n=nl>1e-9?n/nl:vec3(0);
  vec3 air=uWind*(1.+.8*gust(q))+uBodyV*.45+gust(q*.6+7.)*.12;
  vec3 rel=air-v;
  vec3 acc=vec3(0,-9.81*uPhys2.z,0)+n*dot(rel,n)*uPhys.y*(1.+abs(dot(rel,n))*.5)+rel*uPhys.y*.06+n*uPhys.z;
  v=v*exp(-uPhys2.y*uH)+acc*uH;
  if(pin>.999) v=vec3(0);
  vec3 np=q+v*uH;
  if(any(isnan(np))||any(isinf(np))){ q=t; np=t; }
  oX=vec4(q,1.); oP=vec4(np,1.);
}`;

/** Doubles the grid with Catmull-Rom so folds read as curves instead of facets. */
const REFINE_FS = `
out vec4 o; uniform sampler2D uX; uniform ivec4 uRect,uTopo;
ivec2 base;
vec3 P(ivec2 q){
  q.y=clamp(q.y,0,uRect.w-1);
  if(uTopo.y>0 && q.y>=uTopo.z){ int s=base.x/uTopo.y*uTopo.y; q.x=clamp(q.x,s,s+uTopo.y-1); }
  if(uTopo.x==1) q.x=(q.x+uRect.z)%uRect.z; else q.x=clamp(q.x,0,uRect.z-1);
  return texelFetch(uX,uRect.xy+q,0).xyz;
}
vec3 row(ivec2 q,bool h){ return h?(P(q)+P(q+ivec2(1,0)))*.5625-(P(q-ivec2(1,0))+P(q+ivec2(2,0)))*.0625:P(q); }
void main(){
  ivec2 I=ivec2(gl_FragCoord.xy)-uRect.xy*2; base=I/2; bool hx=(I.x&1)==1, hy=(I.y&1)==1;
  vec3 r=hy?(row(base,hx)+row(base+ivec2(0,1),hx))*.5625-(row(base-ivec2(0,1),hx)+row(base+ivec2(0,2),hx))*.0625:row(base,hx);
  o=vec4(r,1.);
}`;

/** Normals, plus occlusion read off the grid itself: how much nearby cloth rises above each side. */
const NORMAL_FS = `
layout(location=0) out vec4 oN; layout(location=1) out vec4 oQ;
uniform sampler2D uX,uS1; uniform ivec4 uRect,uTopo;
ivec2 I;
bool ok(ivec2 d,out vec3 r){
  ivec2 q=I+d, sz=uRect.zw*2-1; if(uTopo.x==1){ sz.x+=1; q.x=(q.x+sz.x)%sz.x; }
  bool g=q.x>=0&&q.y>=0&&q.x<sz.x&&q.y<sz.y;
  if(uTopo.y>0 && I.y/2>=uTopo.z){ int s=I.x/2/uTopo.y*uTopo.y*2; g=g&&q.x>=s&&q.x<=s+uTopo.y*2-2; }
  if(!g) q=clamp(q,ivec2(0),sz-1);
  r=texelFetch(uX,uRect.xy*2+q,0).xyz; return g;
}
void main(){
  I=ivec2(gl_FragCoord.xy)-uRect.xy*2;
  vec3 c=texelFetch(uX,ivec2(gl_FragCoord.xy),0).xyz,a,b;
  if(!ok(ivec2(1,0),a)) a=c; if(!ok(ivec2(-1,0),b)) b=c; vec3 du=a-b;
  if(!ok(ivec2(0,1),a)) a=c; if(!ok(ivec2(0,-1),b)) b=c; vec3 dv=a-b;
  vec3 n=normalize(cross(dv,du)+vec3(0,1e-9,0));
  float f=0.,k=0.; vec3 r;
  const ivec2 T[12]=ivec2[12](ivec2(3,0),ivec2(-3,0),ivec2(7,0),ivec2(-7,0),ivec2(15,0),ivec2(-15,0),ivec2(0,5),ivec2(0,-5),ivec2(0,14),ivec2(0,-14),ivec2(28,0),ivec2(-28,0));
  for(int i=0;i<12;i++) if(ok(T[i],r)){
    vec3 d=r-c; float l=length(d)+1e-5, h=dot(d,n)/l, w=1./(1.+l*l*18.);
    f+=max(h-.06,0.)*w; k+=max(-h-.06,0.)*w;
  }
  float rest=texelFetch(uS1,uRect.xy+I/2,0).x;
  oN=vec4(n,exp(-f*.62)); oQ=vec4(exp(-k*.62),length(du)/max(rest,1e-5),0.,0.);
}`;

/** Triangles for a patch. Vertex ids are cell coordinates in the refined grid; `step` 2 gives a coarse version. */
function gridIndex(nu, nv, wrap, strip, cut, step) {
  const W = wrap ? nu * 2 : nu * 2 - 2, H = nv * 2 - 2, idx = [], id = (i, j) => i + j * 2048;
  const band = 14 * step; // narrow vertical bands keep shared vertices in the GPU's cache
  for (let i0 = 0; i0 < W; i0 += band) for (let j = 0; j + step <= H; j += step) for (let i = i0; i < i0 + band && i + step <= W; i += step) {
    if (strip && (j >> 1) >= cut && i % (strip * 2) + step > strip * 2 - 2) continue;
    const a = id(i, j), b = id(i + step, j), c = id(i, j + step), d = id(i + step, j + step);
    idx.push(a, c, b, b, c, d);
  }
  return idx;
}

class Cloth {
  constructor() {
    this.solve = program('solve', FULL_VS, SOLVE_FS);
    this.refine = program('refine', FULL_VS, REFINE_FS);
    this.normal = program('normal', FULL_VS, NORMAL_FS);
    const w = ATLAS_W, h = ATLAS_H;
    const tex = () => texture(w, h, 'rgba32f');
    this.state = [0, 1].map(() => target([tex(), tex()]));
    this.s0 = tex(); this.s1 = tex(); this.s2 = tex();
    this.hi = target([texture(w * 2, h * 2, 'rgba32f')]);
    this.nrm = target([texture(w * 2, h * 2, 'rgba16f'), texture(w * 2, h * 2, 'rg16f')]);
    this.patches = [];
    this.meshes = new Map();
    this.grab = null; this.time = 0; this.pinScale = 1;
  }

  /** Cut and place a list of patches; each keeps the plain data the renderer needs. */
  load(patches) {
    const sorted = [...patches].sort((a, b) => b.nv - a.nv);
    let x = 0, y = 0, shelf = 0;
    for (const p of sorted) {
      if (x + p.nu > ATLAS_W) { x = 0; y += shelf; shelf = 0; }
      if (y + p.nv > ATLAS_H) throw new Error('garment does not fit the atlas: ' + p.name);
      p.rect = [x, y, p.nu, p.nv]; x += p.nu; shelf = Math.max(shelf, p.nv);
    }
    for (const p of patches) this.cut(p);
    this.patches = patches;
    this.grab = null; this.pinScale = 1;
  }

  cut(p) {
    const { nu, nv, rect } = p, n = nu * nv, a = new Float32Array(n * 4), b = new Float32Array(n * 4), e = new Float32Array(n * 4), q = new Float32Array(n * 3);
    let tether = -1;
    for (let j = 0; j < nv; j++) {
      const v = j / (nv - 1); let solid = true;
      for (let i = 0; i < nu; i++) {
        const u = p.wrap ? i / nu : i / (nu - 1), t = p.T(u, v), k = j * nu + i;
        q.set(t.p, k * 3);
        a.set([...t.p, t.pin || 0], k * 4);
        const b0 = t.b ?? B.PEL, b1 = t.b1 ?? b0;
        b[k * 4 + 2] = t.th || 0.006;
        b[k * 4 + 3] = b0 + b1 * 16 + Math.round(clamp(1 - (t.w || 0)) * 255) * 256;
        if (!(t.pin > 0.2)) solid = false;
      }
      if (solid) tether = j;
    }
    const d = (m, o) => Math.hypot(q[m * 3] - q[o * 3], q[m * 3 + 1] - q[o * 3 + 1], q[m * 3 + 2] - q[o * 3 + 2]);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const k = j * nu + i, r = i + 1 < nu ? k + 1 : p.wrap ? j * nu : -1;
      b[k * 4] = (r < 0 ? b[(k - 1) * 4] : d(k, r)) * (p.ease ? p.ease(j / (nv - 1)) : 1);
      b[k * 4 + 1] = j ? b[(k - nu) * 4 + 1] + d(k, k - nu) : 0;
      const at = (x, y) => (p.wrap ? (x + nu) % nu : clamp(x, 0, nu - 1)) + Math.min(y, nv - 1) * nu;
      e.set([d(k, at(i + 1, j + 1)), d(k, at(i - 1, j + 1)), d(k, at(i + 2, j)), d(k, at(i, j + 2))], k * 4);
    }
    p.tether = p.noTether ? -1 : tether;
    p.area = [b[(nv >> 1) * nu * 4] * nu, b[(n - 1) * 4 + 1]];
    p.topo = [p.wrap ? 1 : 0, p.strip || 0, p.cut || 0, p.tether];
    for (const [tex, data] of [[this.s0, a], [this.s1, b], [this.s2, e]]) {
      gl.bindTexture(gl.TEXTURE_2D, tex.tex);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, ...rect, gl.RGBA, gl.FLOAT, data);
    }
    const key = [nu, nv, p.topo].join();
    if (!this.meshes.has(key)) {
      const g = s => mesh([], gridIndex(nu, nv, p.wrap, p.strip || 0, p.cut || 0, s));
      this.meshes.set(key, { fine: g(1), coarse: g(2) });
    }
    Object.assign(p, this.meshes.get(key));
  }

  /** Drop everything back onto the skinned pattern. */
  settle(body) {
    const P = this.place ||= program('place', FULL_VS, `
      layout(location=0) out vec4 oX; layout(location=1) out vec4 oP; uniform sampler2D uS0,uS1; uniform vec4 uSkin[48];
      vec3 skin(vec3 t,int b){ vec4 h=vec4(t,1.); return vec3(dot(uSkin[b*3],h),dot(uSkin[b*3+1],h),dot(uSkin[b*3+2],h)); }
      void main(){ ivec2 q=ivec2(gl_FragCoord.xy); vec3 t=texelFetch(uS0,q,0).xyz; int b=int(texelFetch(uS1,q,0).w);
      vec3 r=mix(skin(t,(b>>4)&15),skin(t,b&15),float(b>>8)/255.); r.y=max(r.y,.004); oX=oP=vec4(r,1.); }`);
    for (const s of this.state) {
      bind(s); use(P); set({ uS0: this.s0, uS1: this.s1 }); setVec4s('uSkin', body.skin); fullscreen();
    }
  }

  begin() {
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  }

  step(body, h, wind) {
    this.time += h;
    const caps = new Float32Array(MAX_CAPS * 8);
    body.caps.forEach(([a, ra, b, rb], i) => caps.set([...a, ra, ...b, rb], i * 8));
    const root = [body.root[12], 0, body.root[14]], bv = this.root ? V.mul(V.sub(root, this.root), 1 / h) : [0, 0, 0];
    this.root = root;
    const [src, dst] = this.state;
    bind(dst); use(this.solve);
    set({ uX: src.colors[0], uP: src.colors[1], uS0: this.s0, uS1: this.s1, uS2: this.s2, uH: h, uTime: this.time, uWind: wind, uBodyV: V.len(bv) > 4 ? [0, 0, 0] : bv });
    setVec4s('uCaps', caps); setVec4s('uSkin', body.skin);
    const g = this.grab;
    for (const p of this.patches) {
      const f = p.phys;
      gl.viewport(...p.rect); setI('uNCap', f.arms ? body.caps.length : body.trunk);
      setIv4('uRect', p.rect); setIv4('uTopo', p.topo);
      setIv4('uGrabI', g && g.patch === p ? [1, g.i, g.j, 0] : [0, 0, 0, 0]);
      if (g) set({ uGrabP: [...g.to, g.r] });
      set({
        uPhys: [f.bend ?? 0.05, f.drag ?? 1.2, f.pressure ?? 0, f.shear ?? 0.3],
        uPhys2: [f.friction ?? 0.12, f.damp ?? 0.6, f.gravity ?? 1, this.pinScale],
      });
      fullscreen();
    }
    this.state.reverse();
  }

  /** Refined positions, normals and occlusion for drawing. */
  finish() {
    for (const [P, to, x] of [[this.refine, this.hi, this.state[0].colors[0]], [this.normal, this.nrm, this.hi.colors[0]]]) {
      bind(to); use(P); set({ uX: x, uS1: this.s1 });
      for (const p of this.patches) {
        gl.viewport(...p.rect.map(v => v * 2));
        setIv4('uRect', p.rect); setIv4('uTopo', p.topo); fullscreen();
      }
    }
  }

  /** Nearest particle to a ray, for pulling on hems. */
  pick(ro, rd, reach = 0.09) {
    let best = null, score = Infinity;
    bind(this.state[0]); gl.readBuffer(gl.COLOR_ATTACHMENT0);
    for (const p of this.patches) {
      if (p.phys.nograb) continue;
      const buf = new Float32Array(p.nu * p.nv * 4);
      gl.readPixels(...p.rect, gl.RGBA, gl.FLOAT, buf);
      for (let k = 0; k < p.nu * p.nv; k++) {
        const d = [buf[k * 4] - ro[0], buf[k * 4 + 1] - ro[1], buf[k * 4 + 2] - ro[2]], t = V.dot(d, rd);
        const off = Math.sqrt(Math.max(0, V.dot(d, d) - t * t));
        if (off < reach && t + off * 6 < score) {
          score = t + off * 6;
          best = { patch: p, i: k % p.nu, j: k / p.nu | 0, at: [buf[k * 4], buf[k * 4 + 1], buf[k * 4 + 2]], depth: t };
        }
      }
    }
    return best;
  }
}
