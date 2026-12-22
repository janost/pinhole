'use strict';
// The renderer. It owns GL objects and draws whatever the cast has written into its data textures.
const MAXL = 4096;              // limbs, trays and plates share one data texture, 4 texels each
const LH = Math.ceil(MAXL * 4 / LW);
const LIGHTS = 8;              // most samples across the flame, for soft shadows

const Stage = {
  g: new Float32Array(MAXG * 10 * 4),
  l: new Float32Array(LW * LH * 4),
  nLimb: 0, nGhost: 0,          // ghosts are limbs that exist only as shadows
  scale: 1, lights: LIGHTS, frame: 0, simOn: true,
};

// Paints the pattern sheet. Channels: three embroideries (R, G, B) and lace holes (A).
function embroidery() {
  const W = 512, H = 1024, out = new Uint8ClampedArray(W * H * 4);
  const layer = fn => {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.strokeStyle = x.fillStyle = '#fff'; x.lineCap = x.lineJoin = 'round';
    for (const dx of [-W, 0, W]) { x.save(); x.translate(dx, 0); fn(x); x.restore(); }
    return x.getImageData(0, 0, W, H).data;
  };
  const oval = (x, cx, cy, a, b, r, lw) => { x.lineWidth = lw; x.beginPath(); x.ellipse(cx, cy, a, b, r, 0, TAU); x.stroke(); };
  // a bean with a folded lining, embroidered as a paisley
  const bean = (x, cx, cy, s, r) => {
    x.save(); x.translate(cx, cy); x.rotate(r); x.scale(s, s);
    oval(x, 0, 0, 46, 22, 0, 5); x.lineWidth = 4; x.beginPath();
    for (let i = -36; i <= 36; i += 3) { const y = Math.sin(i * .42) * 13 * Math.sqrt(1 - (i / 42) ** 2); i === -36 ? x.moveTo(i, y) : x.lineTo(i, y); }
    x.stroke(); x.restore();
  };
  // nine triplets in a ring, embroidered as a rosette
  const nine = (x, cx, cy, R) => {
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * TAU;
      for (let k = 0; k < 3; k++) { const b = a + k * .2, r = R + k * R * .22; oval(x, cx + Math.cos(b) * r, cy + Math.sin(b) * r, R * .13, R * .13, 0, R * .07); }
    }
    oval(x, cx, cy, R * .3, R * .3, 0, 3);
  };
  // a stack of flattened sacs, embroidered as a swag
  const swag = (x, cx, cy, w) => {
    for (let k = 0; k < 5; k++) { x.lineWidth = 6 - k * .6; x.beginPath(); x.arc(cx, cy - w * .9 + k * 13, w * (1 - k * .07), Math.PI * .22, Math.PI * .78); x.stroke(); }
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(cx + s * (w * .72 + k * 12), cy - w * .28 - k * 9, 5 - k, 0, TAU); x.fill(); }
  };
  const vine = (x, y0, amp, n, lw) => {
    x.lineWidth = lw; x.beginPath();
    for (let i = 0; i <= 128; i++) { const u = i / 128 * W, y = y0 + Math.sin(i / 128 * TAU * n) * amp; i ? x.lineTo(u, y) : x.moveTo(u, y); }
    x.stroke();
  };
  const A = layer(x => {
    vine(x, 905, 16, 2, 5); vine(x, 905, -16, 2, 5); vine(x, 935, 0, 1, 7);
    nine(x, 128, 800, 44); nine(x, 384, 800, 44); bean(x, 256, 760, 1.15, -1.1); bean(x, 0, 760, 1.15, 1.1);
    bean(x, 256, 560, .8, .6); bean(x, 0, 480, .8, -.6); nine(x, 128, 400, 24); nine(x, 384, 330, 24);
    for (let i = 0; i < 40; i++) { x.beginPath(); x.arc((i * 197) % W, 180 + (i * 311) % 560, 4, 0, TAU); x.fill(); }
  });
  const B = layer(x => {
    for (const cx of [0, 256]) swag(x, cx + 128, 900, 118);
    for (const cx of [0, 256]) nine(x, cx, 800, 26);
    vine(x, 938, 0, 1, 6); vine(x, 950, 0, 1, 3);
    for (let r = 0; r < 7; r++) for (let i = 0; i < 4; i++) bean(x, i * 128 + (r % 2) * 64, 640 - r * 84, .42, .8 + r + i);
  });
  const C = layer(x => {
    for (let i = 0; i < 16; i++) { x.lineWidth = 7; x.beginPath(); x.moveTo(i * 32 + 16, 945); x.quadraticCurveTo(i * 32 + 16 + (i % 2 ? 26 : -26), 800, i * 32 + 16, 640 + (i % 4) * 26); x.stroke(); }
    vine(x, 850, 22, 4, 6); vine(x, 850, -22, 4, 6);
    for (let i = 0; i < 8; i++) nine(x, i * 64 + 32, 600 - (i % 2) * 50, 15);
    for (let i = 0; i < 70; i++) { x.beginPath(); x.arc((i * 173) % W, 90 + (i * 227) % 440, 3.4, 0, TAU); x.fill(); }
  });
  const L = layer(x => {
    x.fillRect(0, 0, W, 972);
    for (let i = 0; i < 16; i++) {
      const cx = i * 32 + 16; x.beginPath(); x.arc(cx, 986, 20, 0, TAU); x.fill();
    }
    x.fillStyle = '#000';
    for (let i = 0; i < 32; i++) { x.beginPath(); x.arc(i * 16 + 8, 990 + (i % 2) * 7, 4.4, 0, TAU); x.fill(); x.beginPath(); x.arc(i * 16, 978, 2.4, 0, TAU); x.fill(); }
  });
  for (let i = 0; i < W * H; i++) { out[i * 4] = A[i * 4]; out[i * 4 + 1] = B[i * 4]; out[i * 4 + 2] = C[i * 4]; out[i * 4 + 3] = L[i * 4]; }
  return texUpload(out, W, H);
}

function texUpload(data, w, h) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer));
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const an = gl.getExtension('EXT_texture_filter_anisotropic');
  if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  return { tex: t, w, h };
}

// Marble, once, on the GPU: grain in R, veins in G, wear in B.
const MARBLE = S.noise + `in vec2 vUv; out vec4 o;
float pn(vec2 p,float n){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(mod(i,n)),h21(mod(i+vec2(1,0),n)),f.x),mix(h21(mod(i+vec2(0,1),n)),h21(mod(i+vec2(1,1),n)),f.x),f.y);}
float pf(vec2 p,float n){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*pn(p,n);p*=2.;n*=2.;a*=.5;}return s;}
void main(){ vec2 p=vUv*6.; vec2 w=vec2(pf(p,6.),pf(p+3.,6.));
 float g=pf(p*2.+w*3.,12.); float v=1.-abs(pf(p+w*2.5,6.)*2.-1.); v=pow(v,14.); float v2=pow(1.-abs(pf(p*2.+w*4.+1.7,12.)*2.-1.),22.);
 float b=smoothstep(.55,.8,pf(p*8.,48.))*.7; o=vec4(g,clamp(v+v2*.6,0.,1.),b,1); }`;

Stage.init = function (canvas) {
  gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  if (!gl) return false;
  if (!gl.getExtension('EXT_color_buffer_float')) return false;
  gl.getExtension('OES_texture_float_linear');
  const P = this.P = {};
  const sh = '#define SHADOW\n' + DEFS;
  P.predict = program('predict', S.full, S.predict, DEFS); P.solve = program('solve', S.full, S.solve, DEFS);
  P.velocity = program('velocity', S.full, S.velocity, DEFS); P.normals = program('normals', S.full, S.normals, DEFS);
  P.cloth = program('cloth', S.clothVS, S.clothFS, DEFS); P.clothSh = program('clothSh', S.clothVS, S.shadowFS, sh);
  P.limb = program('limb', S.limbVS, S.limbFS, DEFS); P.limbSh = program('limbSh', S.limbVS, S.shadowFS, sh);
  P.tray = program('tray', S.trayVS, S.trayFS, DEFS); P.traySh = program('traySh', S.trayVS, S.shadowFS, sh);
  P.plate = program('plate', S.plateVS, S.plateFS, DEFS); P.floor = program('floor', S.floorVS, S.floorFS, DEFS);
  P.mote = program('mote', S.moteVS, S.moteFS, DEFS); P.foot = program('foot', S.footVS, S.footFS, DEFS);
  P.down = program('down', S.full, S.down); P.up = program('up', S.full, S.up); P.final = program('final', S.full, S.final);

  const cw = NA * GX, ch = NR * GY, ct = f => texture(cw, ch, f);
  this.pos = [ct('rgba32f'), ct('rgba32f'), ct('rgba32f')]; this.old = ct('rgba32f'); this.vel = [ct('rgba32f'), ct('rgba32f')];
  this.nrm = ct('rgba16f'); this.tan = ct('rgba16f');
  this.fPred = [target([this.pos[1], this.old]), target([this.pos[2], this.old])];
  this.fPos = this.pos.map(t => target([t])); this.fVel = this.vel.map(t => target([t])); this.fNrm = target([this.nrm, this.tan]);
  this.tG = texture(MAXG, 10, 'rgba32f'); this.tL = texture(LW, LH, 'rgba32f');
  this.emb = embroidery();
  const mt = texture(1024, 1024, 'rgba8', { linear: true, mip: true, repeat: true }), mf = target([mt]), mp = program('marble', S.full, MARBLE);
  bind(mf); use(mp, {}); this.empty = gl.createVertexArray(); gl.bindVertexArray(this.empty); tri();
  gl.bindTexture(gl.TEXTURE_2D, mt.tex); gl.generateMipmap(gl.TEXTURE_2D); this.marble = mt;
  this.sh = [texture(1536, 864, 'rgba8', { linear: true }), texture(1536, 864, 'rgba8', { linear: true })]; this.fSh = target(this.sh);
  this.occ = target([texture(384, 216, 'rgba8', { linear: true })]); this.occ2 = target([texture(192, 108, 'rgba8', { linear: true })]);
  this.tile = texture(128, 64, 'rgba8');
  this.meshes();
  this.resize(true);
  return true;
};

Stage.meshes = function () {
  const grid = (nu, nj, su) => {
    const p = [], id = [];
    for (let j = 0; j < nj.length; j++) for (let i = 0; i <= nu; i++) p.push(i * su, nj[j]);
    const w = nu + 1;
    for (let j = 0; j < nj.length - 1; j++) for (let i = 0; i < nu; i++) { const a = j * w + i; id.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    return mesh(p, id, 2);
  };
  const rows = [...Array(NR).keys()];
  this.mCloth = grid(NA * 2, rows, .5); this.mClothLow = grid(NA, rows, 1);
  this.mClothSh = grid(32, [0, 3, 6, 10, 14, 18, NR - 1], 2);
  const caps = (seg, cap) => {      // a capsule of unit directions; the vertex's x sign picks its end
    const p = [], id = [];
    for (let k = 0; k <= cap * 2 + 1; k++) {
      const end = k <= cap ? -1 : 1, q = k <= cap ? k : k - 1, a = -Math.PI / 2 + q / (cap * 2) * Math.PI;
      let x = Math.sin(a), r = Math.cos(a); if (Math.abs(x) < 1e-6) x = end * 1e-4;
      for (let i = 0; i <= seg; i++) { const t = i / seg * TAU; p.push(x, Math.cos(t) * r, Math.sin(t) * r); }
    }
    const w = seg + 1;
    for (let k = 0; k < cap * 2 + 1; k++) for (let i = 0; i < seg; i++) { const a = k * w + i; id.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
    return mesh(p, id);
  };
  this.mLimb = caps(18, 6); this.mLimbLow = caps(10, 3); this.mLimbSh = caps(6, 1);
  const disc = (seg, rings) => {
    const p = [], id = [], w = seg + 1;
    for (const s of [1, -1]) for (let k = 0; k <= rings; k++) for (let i = 0; i <= seg; i++) { const t = i / seg * TAU, r = k / rings; p.push(Math.cos(t) * r, Math.sin(t) * r, s); }
    for (let s = 0; s < 2; s++) for (let k = 0; k < rings; k++) for (let i = 0; i < seg; i++) { const a = (s * (rings + 1) + k) * w + i; id.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    return mesh(p, id);
  };
  this.mTray = disc(40, 14); this.mTraySh = disc(16, 1);
  const pl = [], pi = [];           // a bevelled triangular plate
  const v = (k, inset, s) => { pl.push(k, inset, s); return pl.length / 3 - 1; };
  for (const s of [1, -1]) { const a = v(0, 1, s), b = v(1, 1, s), c = v(2, 1, s); pi.push(a, b, c); }
  for (let k = 0; k < 3; k++) {
    const n = (k + 1) % 3;
    for (const s of [1, -1]) { const a = v(k, 1, s), b = v(n, 1, s), c = v(k, 0, s * .4), d = v(n, 0, s * .4); pi.push(a, b, c, c, b, d); }
    const a = v(k, 0, .4), b = v(n, 0, .4), c = v(k, 0, -.4), d = v(n, 0, -.4); pi.push(a, b, c, c, b, d);
  }
  this.mPlate = mesh(pl, pi);
};

Stage.resize = function (force) {
  const c = gl.canvas, dpr = Math.min(devicePixelRatio || 1, 2);
  const W = Math.max(2, Math.round(c.clientWidth * dpr)), H = Math.max(2, Math.round(c.clientHeight * dpr));
  const w = Math.max(2, Math.round(W * this.scale)), h = Math.max(2, Math.round(H * this.scale));
  if (!force && this.W === W && this.H === H && this.w === w && this.h === h) return;
  this.W = W; this.H = H; this.w = w; this.h = h; c.width = W; c.height = H;
  if (this.ms) { gl.deleteFramebuffer(this.ms); gl.deleteRenderbuffer(this.rc); gl.deleteRenderbuffer(this.rd); gl.deleteFramebuffer(this.hdr.fb); gl.deleteTexture(this.hdr.tex); this.bl.forEach(b => { gl.deleteFramebuffer(b.fb); gl.deleteTexture(b.tex); }); }
  const n = Math.min(4, gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES)[0] || 0);
  this.ms = gl.createFramebuffer(); this.rc = gl.createRenderbuffer(); this.rd = gl.createRenderbuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms);
  gl.bindRenderbuffer(gl.RENDERBUFFER, this.rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.R11F_G11F_B10F, w, h);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rc);
  gl.bindRenderbuffer(gl.RENDERBUFFER, this.rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.rd);
  this.hdr = target([texture(w, h, 'r11f', { linear: true })]);
  this.bl = []; let bw = w, bh = h;
  for (let i = 0; i < 6; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); this.bl.push(target([texture(bw, bh, 'r11f', { linear: true })])); }
};

// One sixtieth of a second of silk.
Stage.simulate = function (time) {
  const P = this.P, SUB = 3, IT = this.scale < 1 ? 2 : 3, dt = 1 / 60 / SUB;
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.empty);
  this.upG();
  let vi = this.vi || 0, top = 0; for (let g = 0; g < MAXG; g++) if (this.g[(MAXG + g) * 4 + 3] > .5) top = g + 1;
  gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, NA * GX, NR * Math.ceil(top / GX));       // only the gowns that are out
  for (let s = 0; s < SUB; s++) {
    // pos[0] holds the settled state; 1 and 2 are scratch
    bind(this.fPred[0]); use(P.predict, { uG: this.tG, uP: this.pos[0], uV: this.vel[vi], uDt: dt, uFrac: 1 / SUB, uTime: time, uFirst: s === 0 ? 1 : 0 }); tri();
    let a = 1;
    for (let k = 0; k < IT; k++) { const b = k === IT - 1 ? 0 : 3 - a; bind(this.fPos[b]); use(P.solve, { uG: this.tG, uP: this.pos[a] }); tri(); a = b; }
    bind(this.fVel[1 - vi]); use(P.velocity, { uG: this.tG, uP: this.pos[0], uO: this.old, uDt: dt, uFull: 1 / 60 }); tri(); vi = 1 - vi;
    if (s === 0) { let any = false; for (let g = 0; g < MAXG; g++) if (this.g[(MAXG + g) * 4 + 3] > 1.5) { this.g[(MAXG + g) * 4 + 3] = 1; any = true; } if (any) this.upG(); }
  }
  gl.disable(gl.SCISSOR_TEST); this.vi = vi;
};
Stage.upG = function () {
  gl.bindTexture(gl.TEXTURE_2D, this.tG.tex);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, MAXG, 10, gl.RGBA, gl.FLOAT, this.g);
};

// v: view description built by the director (camera, lights, moods).
Stage.draw = function (v) {
  const P = this.P; this.frame++;
  this.resize(false);
  const w = this.w, h = this.h, asp = w / h;
  const proj = M4.persp(v.fov, asp, 1.2, 160), view = M4.look(v.eye, v.at, v.up), VP = M4.mul(proj, view);
  // what part of the floor can be seen, so the shadow map covers just that
  const z = V.norm(V.sub(v.eye, v.at)), x = V.norm(V.cross(v.up, z)), y = V.cross(z, x), t = Math.tan(v.fov / 2);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const d = [0, 1, 2].map(i => -z[i] + x[i] * a * t * asp + y[i] * b * t);
    const k = d[2] < -.05 ? Math.min(v.eye[2] / -d[2], 60) : 60, X = v.eye[0] + d[0] * k, Y = v.eye[1] + d[1] * k;
    x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
  }
  const R = this.rect = [(x0 + x1) / 2, (y0 + y1) / 2, 1 / ((x1 - x0) / 2 + .6), 1 / ((y1 - y0) / 2 + .6)];
  const K = this.lights, Ls = new Float32Array(LIGHTS * 3);
  for (let i = 0; i < K; i++) { const a = i * 2.39996, r = v.lightSize * Math.sqrt((i + .5) / K); Ls[i * 3] = v.light[0] + Math.cos(a) * r; Ls[i * 3 + 1] = v.light[1] + Math.sin(a) * r; Ls[i * 3 + 2] = v.light[2] + (i % 2 ? .3 : -.3) * v.lightSize; }

  gl.bindTexture(gl.TEXTURE_2D, this.tL.tex);
  const total = this.count.total, rowsL = Math.min(LH, Math.ceil(total * 4 / LW));
  if (rowsL) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LW, rowsL, gl.RGBA, gl.FLOAT, this.l);
  this.upG();
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.empty);
  bind(this.fNrm); use(P.normals, { uG: this.tG, uP: this.pos[0] }); tri();

  if (Ball.tilesDirty) { gl.bindTexture(gl.TEXTURE_2D, this.tile.tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 128, 64, gl.RGBA, gl.UNSIGNED_BYTE, Ball.tiles); Ball.tilesDirty = false; }
  const n = this.count;
  // shadows: every caster drawn once per light sample, each sample in its own channel
  bind(this.fSh); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  if (v.above > .002) {
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    const su = { uK: K, uLs: Ls, uShR: R, uG: this.tG, uP: this.pos[0], uD: this.tL };
    use(P.clothSh, su); drawMesh(this.mClothSh, n.gowns * K);
    use(P.limbSh, { ...su, uBase: 0 }); drawMesh(this.mLimbSh, (n.limbs + n.ghosts) * K);
    use(P.traySh, { ...su, uBase: n.trayAt }); drawMesh(this.mTraySh, n.trays * K);
    gl.blendEquation(gl.FUNC_ADD);
  }
  // where skirts meet the floor
  bind(this.occ); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); gl.bindVertexArray(this.empty);
  use(P.foot, { uG: this.tG, uShR: R }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n.gowns);
  gl.disable(gl.BLEND);

  gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 1); gl.clearDepth(1);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const L = {
    uVP: VP, uEye: v.eye, uL: v.light, uLc: v.lightCol, uLr: v.lightReach, uLs: Ls, uK: K, uShR: R, uSh0: this.sh[0], uSh1: this.sh[1],
    uAmb: v.bounce, uSky: v.sky, uBelow: v.below, uAbove: v.above, uTime: v.time, uFever: v.fever, uBeat: v.beat,
    uG: this.tG, uP: this.pos[0], uN: this.nrm, uT: this.tan, uD: this.tL, uDetail: v.detail,
  };
  const near = v.dist < 15;
  use(P.cloth, { ...L, uEmb: this.emb }); drawMesh(v.dist < (K > 4 ? 26 : 19) ? this.mCloth : this.mClothLow, n.gowns);
  use(P.limb, { ...L, uBase: 0 }); drawMesh(near ? this.mLimb : this.mLimbLow, n.limbs);
  if (n.extras) { use(P.limb, { uBase: n.extraAt }); drawMesh(this.mLimbLow, n.extras); }
  use(P.tray, { ...L, uBase: n.trayAt }); drawMesh(this.mTray, n.trays);
  use(P.plate, { ...L, uBase: n.plateAt }); drawMesh(this.mPlate, n.plates);
  gl.bindVertexArray(this.empty);
  use(P.floor, { ...L, uRect: [x0 - 1, y0 - 1, x1 + 1, y1 + 1], uFloor: this.marble, uOcc: this.occ, uPuff: v.puffs, uPuffC: v.puffCol, uRiver: 1, uHaze: v.puffOn ? 1 : 0, uTile: this.tile });
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  // floating light
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
  const M = { uVP: VP, uPuff: v.puffs, uTime: v.time, uPx: h / (2 * t), uAbove: v.above, uBelow: v.below, uEye: v.eye, uL: v.light, uFl: v.flames, uFlScale: v.flameScale };
  if (v.puffOn) { use(P.mote, { ...M, uMode: 0 }); gl.drawArrays(gl.POINTS, 0, 2400); }
  if (v.above > .01) {
    use(P.mote, { ...M, uMode: 1 }); gl.drawArrays(gl.POINTS, 0, 900);
    use(P.mote, { ...M, uMode: 2 }); gl.drawArrays(gl.POINTS, 0, v.nFlames);
  }
  gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);

  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.hdr.fb);
  gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
  let src = this.hdr;
  this.bl.forEach((b, i) => { bind(b); use(P.down, { uT: src, uPx: [1 / src.w, 1 / src.h], uKnee: i ? 0 : 1.1 }); tri(); src = b; });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  for (let i = this.bl.length - 1; i > 0; i--) { bind(this.bl[i - 1]); use(P.up, { uT: this.bl[i], uPx: [1 / this.bl[i].w, 1 / this.bl[i].h], uK: .85 }); tri(); }
  gl.disable(gl.BLEND);
  bind(null); use(P.final, { uT: this.hdr, uB: this.bl[0], uRes: [this.W, this.H], uTime: v.time, uBelow: v.below, uAbove: v.above, uFever: v.fever, uFade: v.fade, uExp: v.exposure, uIris: v.iris }); tri();
  this.VP = VP;
};
