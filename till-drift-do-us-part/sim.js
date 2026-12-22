// Two layered jelly continents and a honey sea, simulated in cross-section on the GPU with the
// material point method (MLS-MPM). Particles live in float textures. Each substep splats them to
// a grid with additive blending, moves the grid, and gathers back.
'use strict';

const SIM = {
  W: 512, H: 180,            // grid cells
  DX: 1 / 160,               // world units per cell
  PW: 288, PH: 240,          // particle texture
  MID: 1.6,                  // the suture, half way along the domain
  SHORE: 0.33,               // half width of the strait at the start
  THICK: 0.30,               // continent thickness
  SEA: 0.205,                // honey level
  PPC: 3.0,                  // particles per cell
};
SIM.FLOOR = 3 * SIM.DX;      // world y of the sea bed
SIM.LEN = SIM.W * SIM.DX;

const SIM_COMMON = `
const vec2 G = vec2(GW, GH);
const float dx = DX, inv = 1./DX;
uniform sampler2D P0,P1,P2,P3,MAT;
void weights(vec2 fx, out vec2 w[3]){ w[0]=.5*(1.5-fx)*(1.5-fx); w[1]=.75-(fx-1.)*(fx-1.); w[2]=.5*(fx-.5)*(fx-.5); }
`;

// Particle to grid. rgb = momentum and mass, a = honey mass.
const VS_P2G = SIM_COMMON + `
uniform float dt, honeyK, honeyVisc;
flat out vec2 vBase, vFx, vMom; flat out vec4 vAff; flat out float vHoney;
void main(){
  ivec2 id=ivec2(gl_VertexID%PW, gl_VertexID/PW);
  vec4 a=texelFetch(P0,id,0);
  if(a.y<0.){ gl_Position=vec4(-9,-9,0,1); gl_PointSize=1.; return; }
  vec4 c=texelFetch(P1,id,0), f=texelFetch(P2,id,0), k=texelFetch(P3,id,0);
  vec2 g=a.xy*inv, base=floor(g-.5);
  vec3 tau;                                    // Kirchhoff stress xx, xy, yy
  if(k.z>1.5){
    float J=f.x, p=honeyK*(pow(J,-5.)-1.);
    tau=vec3(-p+2.*honeyVisc*c.x, honeyVisc*(c.y+c.z), -p+2.*honeyVisc*c.w);
    vHoney=1.;
  } else {
    vec4 m=texelFetch(MAT, ivec2(clamp(k.x,0.,.9999)*256., k.z), 0);
    float J=max(f.x*f.w-f.y*f.z,.05), l=m.y*log(J);
    tau=m.x*vec3(f.x*f.x+f.y*f.y-1., f.x*f.z+f.y*f.w, f.z*f.z+f.w*f.w-1.)+vec3(l,0,l);
    // Kelvin-Voigt damping so the wobble rings a few times and settles
    tau+=m.w*vec3(2.*c.x, c.y+c.z, 2.*c.w);
    vHoney=0.;
  }
  float q=-dt*4.*inv*inv;
  vAff=c+q*tau.xyyz; vMom=a.zw; vBase=base; vFx=g-base;
  gl_Position=vec4((base+1.5)/G*2.-1.,0,1); gl_PointSize=3.;
}`;
const FS_P2G = `
flat in vec2 vBase, vFx, vMom; flat in vec4 vAff; flat in float vHoney; out vec4 o;
void main(){
  vec2 n=floor(gl_FragCoord.xy)-vBase;
  if(n.x<0.||n.y<0.||n.x>2.||n.y>2.) discard;
  vec2 r=abs(vFx-n), w=mix(.75-r*r, .5*(1.5-r)*(1.5-r), step(.5,r));
  vec2 d=(n-vFx)*DX; float W=max(w.x*w.y,0.);
  o=vec4(W*(vMom+vec2(dot(vAff.xy,d),dot(vAff.zw,d))), W, W*vHoney);
}`;

// Grid update: gravity, the conveyor under the continents, the visitor's hand, the knife.
const FS_GRID = SIM_COMMON + `
uniform sampler2D GRID;
uniform float dt, gravity, drift, grip, mid, stopL, stopR, damp, haul;
uniform vec4 hand;      // x, y, radius, strength
uniform vec2 handVel;
uniform vec4 knife;     // x, tip height, half width, push
uniform vec2 heart;     // late in the courtship: pull towards the suture, lift under it
out vec4 o;
void main(){
  ivec2 id=ivec2(gl_FragCoord.xy);
  vec4 g=texelFetch(GRID,id,0);
  if(g.z<1e-6){ o=vec4(0); return; }
  vec2 v=g.xy/g.z, p=vec2(id)*dx;
  v.y-=gravity*dt;
  v*=exp(-damp*dt);
  float side=p.x<mid?1.:-1.;
  float near=exp(-(p.x-mid)*(p.x-mid)/.05);
  v+=dt*near*smoothstep(.12,.4,p.y)*vec2(side*heart.x*smoothstep(0.,.03,abs(p.x-mid)),heart.y);
  // after the cut each half moves as one piece
  v.x=mix(v.x,side*drift,1.-exp(-haul*dt));
  // hand
  vec2 q=p-hand.xy; float w=exp(-dot(q,q)/(hand.z*hand.z))*hand.w;
  v=mix(v,handVel,1.-exp(-w*dt));
  // knife
  float kx=p.x-knife.x, kw=knife.z*(1.+.6*clamp((p.y-knife.y)*3.,0.,1.));
  if(knife.w>0. && p.y>knife.y && abs(kx)<kw+dx) v.x=(kx<0.?-1.:1.)*knife.w;
  // sea bed: sticky, moving towards (or away from) the suture
  float bed=side*drift*smoothstep(0.,.025,abs(p.x-mid));
  if(id.y<=4){ v.y=max(v.y,0.); v.x=mix(v.x,bed,id.y<=2?1.:1.-exp(-grip*dt)); }
  if(id.y<=2) v.y=0.;
  // plates are pushed from far behind
  if(p.x<stopL||p.x>stopR) v.x=side*drift;
  if(id.y>=GHI-4) v.y=min(v.y,0.);
  float vm=.35*dx/dt; v=clamp(v,-vm,vm);
  o=vec4(v,g.zw);
}`;

// Grid to particle, then return the elastic strain to the yield surface.
const FS_G2P = SIM_COMMON + `
uniform sampler2D GRID;
uniform float dt, creep, time, mid, sea, firm;
uniform vec4 gap;       // strait left edge, right edge, refill chance, drain chance
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){
  ivec2 id=ivec2(gl_FragCoord.xy);
  vec4 a=texelFetch(P0,id,0), k=texelFetch(P3,id,0);
  o1=vec4(0); o2=texelFetch(P2,id,0);
  if(a.y<0.){                                   // honey in the pantry
    o0=a;
    if(k.z>1.5 && gap.z>0.){
      float r=hash(vec2(id)+fract(time)*vec2(917.3,331.7));
      if(r<gap.z){ float r2=hash(vec2(id.yx)+fract(time*1.7)*vec2(517.3,731.7));
        o0=vec4(mix(gap.x,gap.y,r2), FLOOR+dx*(1.+3.*hash(vec2(id)+7.)),0,0); o2=vec4(1,0,0,1); }
    }
    return;
  }
  vec2 g=a.xy*inv, base=floor(g-.5), fx=g-base;
  vec2 w[3]; weights(fx,w);
  vec2 v=vec2(0); mat2 B=mat2(0); float rho=0.;
  for(int j=0;j<3;j++)for(int i=0;i<3;i++){
    vec4 gn=texelFetch(GRID,ivec2(base)+ivec2(i,j),0); vec2 gv=gn.xy;
    float W=w[i].x*w[j].y; vec2 d=vec2(i,j)-fx;
    v+=W*gv; rho+=W*gn.z; B+=W*mat2(gv*d.x, gv*d.y);
  }
  mat2 C=B*4.*inv;                              // columns are d/dx, d/dy
  vec2 x=clamp(a.xy+dt*v, vec2(3.*dx), (G-4.)*dx);
  o1=vec4(C[0][0],C[1][0],C[0][1],C[1][1]);
  o0=vec4(x,v);
  if(k.z>1.5){
    float J=o2.x*(1.+dt*(C[0][0]+C[1][1]));
    // drift back to the volume the crowding implies, so poured honey piles up instead of overlapping
    J=mix(J,PPC/max(rho,.1),.04);
    o2=vec4(clamp(J,.6,1.),0,0,1);
    // honey above the tide line is skimmed off, slowly where it has been squeezed up over the land
    float r=hash(vec2(id)+fract(time)*vec2(617.1,129.7));
    float over=x.y-sea;
    if(r<gap.w*(over>.03?.05:over>0.?1.:0.)) o0=vec4(x.x,-1,0,0);
    return;
  }
  mat2 F=mat2(o2.x,o2.z,o2.y,o2.w);
  F=(mat2(1)+dt*C)*F;
  float E=.5*(F[0][0]+F[1][1]), Fh=.5*(F[0][0]-F[1][1]), Gh=.5*(F[0][1]+F[1][0]), Hh=.5*(F[0][1]-F[1][0]);
  float Q=length(vec2(E,Hh)), R=length(vec2(Fh,Gh));
  vec2 sg=max(vec2(Q+R,Q-R),vec2(.05));
  vec2 e=log(sg); float mean=.5*(e.x+e.y), dev=.5*(e.x-e.y);
  float Y=texelFetch(MAT, ivec2(clamp(k.x,0.,.9999)*256., k.z), 0).z*firm;
  float a1=R>1e-7?atan(Gh,Fh):0., a2=Q>1e-7?atan(Hh,E):0.;
  float th=.5*(a2-a1), ph=.5*(a2+a1);
  float d2=dev>Y?Y+(dev-Y)*exp(-dt*creep):dev;
  mean=clamp(mean,-.25,.04);
  sg=exp(vec2(mean+d2,mean-d2));
  mat2 U=mat2(cos(ph),sin(ph),-sin(ph),cos(ph)), Vt=mat2(cos(th),sin(th),-sin(th),cos(th));
  F=U*mat2(sg.x,0,0,sg.y)*Vt;
  o2=vec4(F[0][0],F[1][0],F[0][1],F[1][1]);
}`;

// The visible slice: jelly amount, layer coordinate and material x (both premultiplied), honey amount.
const VS_SLICE = SIM_COMMON + `
flat out vec2 vG; flat out vec3 vK;
void main(){
  ivec2 id=ivec2(gl_VertexID%PW, gl_VertexID/PW);
  vec4 a=texelFetch(P0,id,0);
  if(a.y<0.){ gl_Position=vec4(-9,-9,0,1); gl_PointSize=1.; return; }
  vK=texelFetch(P3,id,0).xyz; vec2 g=a.xy*inv; vG=g;
  gl_Position=vec4((floor(g)+1.)/G*2.-1.,0,1); gl_PointSize=4.;
}`;
const FS_SLICE = `
flat in vec2 vG; flat in vec3 vK; out vec4 o;
float B(float x){ x=abs(x); return x<1.?.6666667-x*x+.5*x*x*x:x<2.?(2.-x)*(2.-x)*(2.-x)/6.:0.; }
void main(){
  vec2 d=floor(gl_FragCoord.xy)-vG; float w=B(d.x)*B(d.y)/PPC;
  o=vK.z>1.5?vec4(0,0,0,w):vec4(w,w*vK.x,w*vK.y,0);
}`;

// One row per moment: jelly height, honey height, layer at the surface, side. Second target: surface velocity.
const FS_SCAN = `
uniform sampler2D SLICE, GRID; uniform float floorY;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){
  int x=int(gl_FragCoord.x); float hj=-1., hh=-1.; vec4 pv=vec4(0); vec4 top=vec4(0); int yt=0;
  for(int y=GHI-1;y>=3;y--){
    vec4 s=texelFetch(SLICE,ivec2(x,y),0);
    if(hj<0. && s.x>=.5){ hj=(float(y)+clamp((s.x-.5)/max(s.x-pv.x,1e-4),0.,1.))*DX; top=s; yt=y; }
    if(hh<0. && s.w+s.x>=.5 && s.w>s.x){ hh=(float(y)+clamp((s.w+s.x-.5)/max(s.w+s.x-pv.w-pv.x,1e-4),0.,1.))*DX; if(hj<0.) yt=y; }
    if(hj>=0. && hh>=0.) break;
    pv=s;
  }
  float w=max(top.x,1e-4);
  o0=vec4(max(hj-FLOOR,0.),max(hh-FLOOR,0.),top.y/w,top.z/w);
  o1=vec4(texelFetch(GRID,ivec2(x,yt),0).xy, 0, 0);
}`;

const Sim = {
  time: 0,
  p: {
    dt: 1.5e-3, gravity: 0.55, honeyK: 0.9, honeyVisc: 0.004, damp: 0.02, creep: 2.2, grip: 3, haul: 0, firm: 1,
    drift: 0, mid: SIM.MID, stopL: 0.2, stopR: SIM.LEN - 0.2, sea: SIM.SEA + SIM.FLOOR,
    hand: [0, 0, 0.1, 0], handVel: [0, 0], knife: [0, 9, 0.01, 0], gap: [0, 0, 0, 0], heart: [0, 0],
  },

  init() {
    const { W, H, DX, PW, PH, PPC, FLOOR } = SIM;
    const f = x => Number(x).toFixed(9);
    const defs = { GW: f(W), GH: f(H), GHI: H, DX: f(DX), PW, PH, PPC: f(PPC), FLOOR: f(FLOOR) };
    this.defs = defs;
    this.pr = {
      p2g: GLH.program(VS_P2G, FS_P2G, defs), grid: GLH.program(VS_FULL, FS_GRID, defs),
      g2p: GLH.program(VS_FULL, FS_G2P, defs), slice: GLH.program(VS_SLICE, FS_SLICE, defs),
      scan: GLH.program(VS_FULL, FS_SCAN, defs),
    };
    const pt = () => GLH.tex(PW, PH, 'RGBA32F');
    this.A = [pt(), pt(), pt()];
    this.B = [pt(), pt(), pt()];
    this.fA = GLH.fbo(...this.A);
    this.fB = GLH.fbo(...this.B);
    this.P3 = pt();
    this.mat = GLH.tex(256, 2, 'RGBA32F');
    this.g0 = GLH.tex(W, H, 'RGBA32F');
    this.g1 = GLH.tex(W, H, 'RGBA32F');
    this.fg0 = GLH.fbo(this.g0);
    this.fg1 = GLH.fbo(this.g1);
    this.slice = GLH.tex(W, H, 'RGBA32F', { filter: 'LINEAR' });
    this.fSlice = GLH.fbo(this.slice);
    this.row = GLH.tex(W, 1, 'RGBA32F');
    this.rowV = GLH.tex(W, 1, 'RGBA32F');
    this.fRow = GLH.fbo(this.row, this.rowV);
    const gl = GLH.gl;
    this.pbo = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, W * 32, gl.DYNAMIC_COPY);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.rowData = new Float32Array(W * 4);
    this.velData = new Float32Array(W * 4);
  },

  // Brings the surface row back to the CPU a frame or two late, without stalling.
  poll() {
    const gl = GLH.gl, W = SIM.W;
    if (this.fence) {
      const st = gl.clientWaitSync(this.fence, 0, 0);
      if (st === gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(this.fence); this.fence = null;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.rowData);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, W * 16, this.velData);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fRow);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    for (const i of [0, 1]) { gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.readPixels(0, 0, W, 1, gl.RGBA, gl.FLOAT, i * W * 16); }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  },
  // Highest ground (jelly or honey) within r of world x.
  ground(x, r = 0.03) {
    let h = 0; const a = Math.round((x - r + SIM.MID) / SIM.DX), b = Math.round((x + r + SIM.MID) / SIM.DX);
    for (let i = Math.max(0, a); i <= Math.min(SIM.W - 1, b); i++) h = Math.max(h, this.rowData[i * 4], this.rowData[i * 4 + 1]);
    return h;
  },
  honeyLevel(x = 0) { const c = Math.round((SIM.MID + x) / SIM.DX); let h = 0; for (let i = c - 6; i <= c + 6; i++) h += this.rowData[i * 4 + 1]; return h / 13; },
  energy() { let e = 0; for (let i = 60; i < SIM.W - 60; i++) { const s = i < SIM.W / 2 ? 1 : -1; e += Math.abs(this.velData[i * 4] - s * this.p.drift) + Math.abs(this.velData[i * 4 + 1]); } return e / (SIM.W - 120); },

  // Bakes a fresh pair of continents. `rand` is a seeded generator, `mats` two 256-entry stiffness ramps.
  reset(rand, mats) {
    const gl = GLH.gl;
    const { PW, PH, DX, PPC, FLOOR, THICK, SHORE, MID, LEN, SEA } = SIM;
    const n = PW * PH;
    const a = new Float32Array(n * 4), c = new Float32Array(n * 4), f = new Float32Array(n * 4), k = new Float32Array(n * 4);
    const step = DX / Math.sqrt(PPC);
    const ph = [rand() * 7, rand() * 7, rand() * 7, rand() * 7];
    // continents taper to a beach, and their layers thin out with them
    const height = u => THICK * (0.42 + 0.58 * Math.min(1, Math.pow(Math.max(u, 0) / 0.2, 0.7))) * (1 + 0.05 * Math.sin(u * 9 + ph[0]) + 0.03 * Math.sin(u * 21 + ph[1])) * Math.min(1, Math.sqrt(Math.max(u, 0) / 0.02));
    let i = 0;
    const put = (x, y, s, X, type) => {
      if (i >= n) return;
      a[i * 4] = x; a[i * 4 + 1] = y;
      f[i * 4] = 1; f[i * 4 + 3] = 1;
      k[i * 4] = s; k[i * 4 + 1] = X; k[i * 4 + 2] = type; k[i * 4 + 3] = rand();
      i++;
    };
    const cols = Math.floor((LEN - 8 * DX) / step);
    for (let ix = 0; ix < cols; ix++) {
      for (let iy = 0; iy * step < THICK * 1.2; iy++) {
        const x = 4 * DX + (ix + 0.5 + (rand() - 0.5) * 0.7) * step;
        const y = (iy + 0.5 + (rand() - 0.5) * 0.7) * step;
        const u = Math.abs(x - MID) - SHORE, side = x < MID ? 0 : 1;
        const h = height(side ? u : u * 1.07 + 0.001);
        if (u > 0 && y < h) {
          const s = y / h + 0.018 * Math.sin(x * 38 + ph[2]) * Math.sin(y / h * 3.1) + 0.012 * Math.sin(x * 71 + ph[3]) * Math.sin(y / h * 3.1);
          put(x, FLOOR + y, Math.min(Math.max(s, 0), 1), x - MID, side);
        } else if (y < SEA) {
          put(x, FLOOR + y, 0, x - MID, 2);
        }
      }
    }
    this.count = i;
    while (i < n) { a[i * 4 + 1] = -1; f[i * 4] = f[i * 4 + 3] = 1; k[i * 4 + 2] = 2; k[i * 4 + 3] = rand(); i++; }
    const up = (t, d, w = PW, h = PH) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.FLOAT, d); };
    up(this.A[0], a); up(this.A[1], c); up(this.A[2], f); up(this.P3, k);
    up(this.mat, mats, 256, 2);
    this.time = 0;
    Object.assign(this.p, { drift: 0, mid: MID, stopL: 0.2, stopR: LEN - 0.2, knife: [0, 9, 0.01, 0], hand: [0, 0, 0.1, 0], gap: [0, 0, 0, 0], heart: [0, 0], haul: 0, firm: 1 });
  },

  step(count) {
    const gl = GLH.gl, { W, H, PW, PH } = SIM, p = this.p;
    for (let i = 0; i < count; i++) {
      this.time += p.dt;
      p.stopL += p.drift * p.dt;
      p.stopR -= p.drift * p.dt;
      const u = { ...p, time: this.time, P0: this.A[0], P1: this.A[1], P2: this.A[2], P3: this.P3, MAT: this.mat };
      GLH.use(this.pr.p2g, u);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fg0);
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.drawArrays(gl.POINTS, 0, PW * PH);
      gl.disable(gl.BLEND);
      GLH.use(this.pr.grid, { ...p, GRID: this.g0 });
      GLH.draw(this.fg1);
      GLH.use(this.pr.g2p, { ...u, GRID: this.g1 });
      GLH.draw(this.fB);
      [this.A, this.B] = [this.B, this.A];
      [this.fA, this.fB] = [this.fB, this.fA];
    }
  },

  // Refreshes the slice texture and the surface row from the current particles.
  capture() {
    const gl = GLH.gl, { W, H, PW, PH } = SIM;
    GLH.use(this.pr.slice, { P0: this.A[0], P3: this.P3 });
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fSlice);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, PW * PH);
    gl.disable(gl.BLEND);
    GLH.use(this.pr.scan, { SLICE: this.slice, GRID: this.g1 });
    GLH.draw(this.fRow);
  },
};
