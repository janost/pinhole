// The lightning, the words in the rain and the scoreboard.
import { gl, instances, program } from './gl.js';
import { COMMON, CHURCH_TURN } from './world.js';

const FACE = [-Math.sin(CHURCH_TURN), Math.cos(CHURCH_TURN)]; // the way the front of the tower looks, x and z

/** A forked stroke behind the church: midpoint displacement, with branches that thin out. */
export function makeBolt(round) {
  const side = [-.50, .27, -.42, .46][round % 4], D = 270, x0 = Math.sin(side) * D, z0 = -Math.cos(side) * D, segs = [];
  const fork = (a, b, w, depth) => {
    let pts = [a, b], j = Math.hypot(b[0] - a[0], b[1] - a[1]) * (depth ? .24 : .15);
    for (let l = 0; l < 6; l++) { const out = [pts[0]]; for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i]; out.push([(p[0] + q[0]) / 2 + (Math.random() - .5) * j, (p[1] + q[1]) / 2 + (Math.random() - .5) * j * .5, (p[2] + q[2]) / 2], q); } pts = out; j *= .54; }
    pts.forEach((p, i) => {
      if (!i) return; const f = i / pts.length, wi = w * (depth ? 1 - f * .85 : 1 - f * .25); segs.push(...pts[i - 1], wi, ...p, wi * .98);
      if (depth < 3 && Math.random() < (depth ? .028 : .075) && f < .85) { const L = (depth ? 30 : 74) * (.45 + Math.random()), s = Math.random() < (side < 0 ? .3 : .7) ? -1 : 1, a = .25 + .8 * Math.random(); fork(p, [p[0] + s * L * Math.sin(a), p[1] - L * Math.cos(a), p[2]], wi * .42, depth + 1); }
    });
  };
  fork([x0 + 34, 215, z0], [x0, 6, z0], .30, 0);
  const d = new Float32Array(segs), l = Math.hypot(x0 + 12, 78, z0);
  return { v: instances([4, 4], d), n: d.length / 8, dir: [(x0 + 12) / l, 78 / l, z0 / l] };
}

const TITLES = [['RAIN STOPPED', 'PLAY'], ['BAD', 'LIGHT'], ['MORE', 'TEA?'], ['STILL', 'RAINING']];

/** Beads that spell the words: [x, y] in screen units from -1 to 1 and the radius at one metre. */
export function titlePoints(w, h, round, max) {
  let lines = TITLES[round ? 1 + (round - 1) % (TITLES.length - 1) : 0]; if (w / h < 1.05 && round === 0) lines = ['RAIN', 'STOPPED', 'PLAY'];
  const c = document.createElement('canvas'), W = c.width = 900, H = c.height = Math.round(900 * h / w), g = c.getContext('2d', { willReadFrequently: true });
  g.font = '100px Bowlby'; const widest = Math.max(...lines.map(l => g.measureText(l).width)), lead = .98;
  const size = Math.min(W * .84 / widest * 100, H * .56 / lines.length / lead);
  g.font = `${size}px Bowlby`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
  const cy = H * (w / h < 1.05 ? .40 : .42); lines.forEach((l, i) => g.fillText(l, W / 2, cy + (i - (lines.length - 1) / 2) * size * lead));
  const a = g.getImageData(0, 0, W, H).data, inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H && a[((y | 0) * W + (x | 0)) * 4 + 3] > 128;
  let area = 0; for (let i = 3; i < a.length; i += 4) if (a[i] > 128) area++;
  const pitch = Math.sqrt(area / max / .866) * 1.01, out = [], tan = Math.tan((w / h < 1 ? 70 : 55) * Math.PI / 360), rad = pitch * .50 / (H / 2) * tan;
  for (let r = 0, y = 0; y < H; y += pitch * .866, r++) for (let x = (r & 1) * pitch / 2; x < W; x += pitch) { const X = x + (Math.random() - .5) * pitch * .24, Y = y + (Math.random() - .5) * pitch * .24; if (inside(X, Y)) out.push([X / W * 2 - 1, 1 - Y / H * 2, rad * (.86 + .22 * Math.random())]); }
  while (out.length > max) out.splice(Math.random() * out.length | 0, 1);
    const ys = out.map(p => p[1]), xs = out.map(p => p[0]);
  out.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  return out;
}

/** Tin numbers hung on hooks. */
export class Board {
  constructor() { this.c = document.createElement('canvas'); this.c.width = 512; this.c.height = 288; this.tex = gl.createTexture(); this.runs = 164; this.wkts = 3; this.last = 41; this.draw(); }
  add(n) { this.runs += n; this.draw(); }
  draw() {
    const g = this.c.getContext('2d'); g.fillStyle = '#0b0f0d'; g.fillRect(0, 0, 512, 288); g.fillStyle = '#f4efe0'; g.textBaseline = 'middle';
    const row = (label, n, y) => { g.font = '34px Bowlby'; g.textAlign = 'left'; g.fillText(label, 24, y); g.font = '66px Bowlby'; g.textAlign = 'center'; [...String(n).padStart(3)].forEach((d, i) => { g.fillStyle = '#1a211d'; g.fillRect(292 + i * 68, y - 38, 62, 78); g.fillStyle = '#f4efe0'; if (d !== ' ') g.fillText(d, 323 + i * 68, y + 3); }); };
    row('TOTAL', this.runs, 54); row('WICKETS', this.wkts, 144); row('LAST MAN', this.last, 234);
    gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, this.c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
}

/** The ball, once it is out here with the rest of us. */
export class Ball {
  constructor() {
    this.p = program('real ball', `uniform vec4 uRect; out vec2 q; void main(){ q=(vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.)*1.05; gl_Position=vec4(uRect.xy+uRect.zw*q,0.,1.); }`, `
in vec2 q; out vec4 o; uniform mat3 uCamM; uniform sampler2D tStorm; uniform float uSpin, uEdge, uBolt; uniform vec3 uBoltDir;
${COMMON}
void main(){ float r=length(q); if(r>=1.) discard; vec3 l=vec3(q,sqrt(1.-r*r)), n=uCamM*l; vec3 b=l; b.yz=rot(uSpin)*b.yz; b.xz=rot(.5+uSpin*.13)*b.xz;
  float s=abs(b.x); float stitch=smoothstep(.030,.018,abs(s-.075))*step(.35,fract(atan(b.y,b.z)*9.5))+smoothstep(.026,.016,abs(s-.14))*step(.35,fract(atan(b.y,b.z)*9.5+.5)); float seam=smoothstep(.022,.008,s);
  float g=vn(b*7.), g2=vn(b*23.); vec3 a=vec3(.42,.018,.014)*(.72+.5*g); a=mix(a,vec3(.20,.03,.02),smoothstep(.62,.8,g2)*.6); a=mix(a,vec3(.72,.62,.45),sat(stitch)*.9); a*=1.-.6*seam;
  n=normalize(n+uCamM*vec3(g2-.5,vn(b*23.+9.)-.5,0.)*.10); vec3 v=-uCamM[2]; vec3 rf=reflect(v,n); float F=.05+.75*pow(1.-l.z,4.);
  vec3 c=a*(vec3(4.3,2.45,1.)*sat(dot(n,SUN_A)*.85+.15)+mix(vec3(.10,.12,.05),vec3(.2,.25,.33),n.y*.5+.5)+uBolt*vec3(.4,.5,.9)*sat(dot(n,uBoltDir))); c+=textureLod(tStorm,panoUV(rf),3.).rgb*F*1.4+vec3(1.,.7,.4)*1.6*pow(sat(dot(rf,SUN_A)),60.);
  float al=1.-smoothstep(1.-uEdge,1.,r); o=vec4(c*al,al); }`);
    this.on = false; this.pos = [0, 0, 0]; this.u = 0; this.r = .037;
  }
  /** Off he goes: up along dir, and in through the belfry window square on, because the wall is made of stone. */
  launch(from, dir, bell) {
    const a = from.map((x, i) => x + dir[i] * .55); this.c = [a, [a[0] + dir[0] * 24, a[1] + 15, a[2] + dir[2] * 24], [bell[0] + FACE[0] * 30, bell[1] + 9, bell[2] + FACE[1] * 30], [bell[0] + FACE[0] * .6, bell[1], bell[2] + FACE[1] * .6]];
    this.u = 0; this.on = true; this.pos = [...a]; this.spin = 0;
  }
  at(u) { const s = u + .045 * Math.sin(u * 6.2832), k = 1 - s, w = [k * k * k, 3 * k * k * s, 3 * k * s * s, s * s * s]; return [0, 1, 2].map(i => w[0] * this.c[0][i] + w[1] * this.c[1][i] + w[2] * this.c[2][i] + w[3] * this.c[3][i]); }
  dir() { const p = this.at(Math.max(0, this.u - .004)), q = this.at(Math.min(1, this.u + .004)), d = q.map((x, i) => x - p[i]), l = Math.hypot(...d) || 1; return d.map(x => x / l); }
  step(dt, len) { this.u = Math.min(1, this.u + dt / len); this.pos = this.at(this.u); this.spin += dt * 9; }
  draw(U, S) {
    const m = S.cam.m, d = this.pos.map((x, i) => x - S.cam.pos[i]), z = -(d[0] * m[6] + d[1] * m[7] + d[2] * m[8]); if (z < .06) return;
    const x = (d[0] * m[0] + d[1] * m[1] + d[2] * m[2]) / z, y = (d[0] * m[3] + d[1] * m[4] + d[2] * m[5]) / z, px = Math.max(2.5, this.r / z * S.K), blur = S.aper * Math.abs(1 / z - 1 / S.focus) * S.K;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); this.p.use(U, { uRect: [x * U.uProj[0], y * U.uProj[1], px / S.w * 2, px / S.h * 2], uSpin: this.spin, uEdge: Math.min(.9, (1.5 + blur) / px) }); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.BLEND);
  }
}
