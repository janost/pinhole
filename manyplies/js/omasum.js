// Third stomach, the manyplies. About a hundred leaves hang in it, tall ones
// and short ones in rotation, which is why butchers call it the bible.
(() => {
  const { gl, v3, m4, clamp, mix, smooth, smoother } = M;
  const { sin, cos, PI, floor, max, min, abs, exp } = Math;
  const N = 80, RO = 21, RI = 4.2, PZ = 12.8, PR = 16;
  const S = (M.omasum = {});

  // --- setting the type -------------------------------------------------------------
  const W = 2048, H = 2560, pages = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; });
  let tex = null;
  const FELL = '"IM Fell DW Pica", "Iowan Old Style", Palatino, Georgia, serif';
  const INK = '#1c120c', RED = '#9c1f12', BLUE = '#1d3f63', GOLD = '#b07c1e';
  // Everything she can make of a question by turning it over.
  const ruminate = (text, rnd) => {
    const t = text.toLowerCase().replace(/[?!.]+$/, '').split(/\s+/).filter(Boolean), out = []; if (!t.length) t.push(text);
    const J = (a) => a.join(' '), turn = (k) => J([...t.slice(k % t.length), ...t.slice(0, k % t.length)]), mixUp = () => J([...t].sort(() => rnd() - 0.5));
    const say = ['and again,', 'or else', 'suppose', 'put the other way,', 'chew that:', 'once more,', 'slowly now,', 'swallow, bring it back,', 'on the left side,', 'on the right side,', 'and if not,', 'granted,', 'say it standing up:', 'say it lying down:', 'with grass in it:', 'without the grass:'];
    out.push(J(t) + '?');
    for (let i = 0; i < 90; i++) { const r = rnd(); out.push(r < 0.30 ? turn(1 + floor(rnd() * t.length)) + ',' : r < 0.52 ? mixUp() + '.' : r < 0.80 ? say[floor(rnd() * say.length)] + ' ' + (rnd() < 0.5 ? J(t) : mixUp()) + '?' : r < 0.9 ? t[floor(rnd() * t.length)] + ', ' + t[floor(rnd() * t.length)] + ', ' + t[floor(rnd() * t.length)] + ';' : J([...t].reverse()) + '.'); }
    return out.join(' ').split(' ');
  };
  const vine = (c, x, y0, y1, amp, rnd, flip) => {
    c.lineWidth = 5; c.strokeStyle = '#3c5a34'; c.beginPath(); const at = (y) => x + sin((y - y0) * 0.0125) * amp;
    for (let y = y0; y <= y1; y += 8) y === y0 ? c.moveTo(at(y), y) : c.lineTo(at(y), y); c.stroke();
    for (let y = y0 + 40, i = 0; y < y1; y += 62, i++) { const s = (i % 2 ? 1 : -1) * flip, bx = at(y) + s * 42, by = y - 26; c.lineWidth = 3.5; c.beginPath(); c.moveTo(at(y), y); c.quadraticCurveTo(at(y) + s * 20, y - 4, bx, by); c.stroke();
      if (i % 3 === 2) { for (let k = 0; k < 9; k++) { c.fillStyle = k % 2 ? '#5c4386' : '#7a62a0'; c.beginPath(); c.ellipse(bx + (rnd() - 0.5) * 20, by - 6 - k * 3.6, 6.5, 10, (rnd() - 0.5) * 1.4, 0, 7); c.fill(); } }
      else for (const a of [-1, 0, 1]) { c.fillStyle = a ? '#4f7a3f' : '#6a9150'; c.save(); c.translate(bx, by); c.rotate(a * 1.05 + s * 0.35); c.beginPath(); c.ellipse(0, -17, 9, 18, 0, 0, 7); c.fill(); c.restore(); } }
  };
  const typeset = (which, text) => {
    const cv = pages[which], c = cv.getContext('2d'), rnd = M.rng(text.length * 7 + which * 91 + 5);
    c.clearRect(0, 0, W, H); c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    const L = 250, R = W - 190, T0 = which ? 150 : 900, LH = 124, size = 104, words = ruminate(text, rnd);
    // the left page keeps a blank head: the visitor's own letters are pressed there
    let y = T0 + 70, wi = 0, para = 0;
    const space = () => 26;
    while (y < H - 110) {
      // paragraph with a drop capital
      const cap = [...words[wi].toUpperCase()][0], capW = 330, capH = LH * 3 - 26, col = para % 3 === 0 ? RED : para % 3 === 1 ? BLUE : GOLD, rows = 3 + floor(rnd() * 3) + (para ? 0 : 2);
      if (y + LH * 2.4 > H - 100) break;
      c.fillStyle = col; c.globalAlpha = 0.16; c.fillRect(L - 10, y - 88, capW - 26, capH); c.globalAlpha = 1; c.strokeStyle = col; c.lineWidth = 5; c.strokeRect(L - 10, y - 88, capW - 26, capH); c.lineWidth = 2; c.strokeRect(L + 2, y - 76, capW - 50, capH - 24);
      c.save(); c.textAlign = 'center'; c.font = `330px ${M.FONT}`; M.drawChar(c, cap, L + capW / 2 - 23, y + 172, 330); c.restore();
      let first = [...words[wi]].slice(1).join('');
      for (let r = 0; r < rows && y < H - 110; r++, y += LH) {
        const x0 = r < 3 ? L + capW : L, line = []; let w = 0; c.font = `${size}px ${FELL}`;
        while (true) { const nw = first !== null && !line.length && r === 0 ? first : words[wi % words.length]; const ww = c.measureText(nw).width; if (w + ww + space() * line.length > R - x0 && line.length) break; line.push(nw); w += ww; wi++; if (line.length > 14) break; }
        first = null; const gap = r === rows - 1 ? space() : min(64, (R - x0 - w) / max(1, line.length - 1)); let x = x0;
        line.forEach((q, i) => { const red = /^(and|or|suppose|once|slowly|swallow|granted|chew|say|with|without|put)$/.test(q) && (i === 0 || rnd() < 0.5); c.fillStyle = red ? RED : INK; c.globalAlpha = 0.86 + rnd() * 0.14; c.fillText(q, x, y); x += c.measureText(q).width + gap; }); c.globalAlpha = 1;
      }
      y += 34; para++;
    }
    vine(c, 118, which ? 130 : 880, H - 90, 26, rnd, 1);
    c.strokeStyle = GOLD; c.lineWidth = 4; for (const x of [200, W - 140]) { c.beginPath(); c.moveTo(x, which ? 90 : 850); c.lineTo(x, H - 60); c.stroke(); }
    c.fillStyle = RED; c.font = `italic 78px "IM Fell DW Pica Italic", ${FELL}`; c.textAlign = 'center'; if (which) c.fillText('here she turns it over', W / 2 + 30, 82);
  };

  // --- leaves ------------------------------------------------------------------------------
  const shape = `
uniform float uZ,uGap,uShut;
float wrapA(float a){return a-6.2831853*floor(a/6.2831853+.5);}
float sway(float a,float r,float z){float w=pow(sat((${RO}.-r)/${(RO - RI).toFixed(1)}),1.25);float d=wrapA(a);float near=exp(-(z-uZ)*(z-uZ)/1500.);
 float f=.30*(1.-.8*min(uGap*2.,1.)*near)*sin(a*2.+z*.055-uTime*.42)+.030*sin(z*.42+uTime*1.1+a*7.)*(1.-.6*uGap);f+=uGap*near*d/(abs(d)+.012)*exp(-d*d*1.6);return a+f*w;}
vec3 leaf(float a,float r,float z){float b=sway(a,r,z);return vec3(sin(b)*r,-cos(b)*r,z);}
vec3 haze(vec3 c,vec3 p){float d=length(p-uCam);float t=1.-exp(-d*d*.00034);float r=length(p.xy);return mix(c,mix(vec3(.86,.66,.40),vec3(.16,.045,.028),smoothstep(3.,20.,r))*(1.-uShut),t);}
`;
  const g = [], gi = [], NR = 12, NZ = 74, SPAN = 116;
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NR; i++) g.push(i / NR, j / NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NR; i++) { const a = j * (NR + 1) + i, b = a + NR + 1; gi.push(a, a + 1, b, a + 1, b + 1, b); }
  const leafM = M.mesh({ attrs: { 0: [new Float32Array(g), 2] }, index: new Uint16Array(gi) });
  const wq = [], wi_ = []; for (let j = 0; j <= 12; j++) for (let i = 0; i <= 40; i++) wq.push(i / 40, j / 12); for (let j = 0; j < 12; j++) for (let i = 0; i < 40; i++) { const a = j * 41 + i; wi_.push(a, a + 1, a + 41, a + 1, a + 42, a + 41); }
  const wallM = M.mesh({ attrs: { 0: [new Float32Array(wq), 2] }, index: new Uint16Array(wi_) });
  const leafP = M.program('manyplies', `layout(location=0) in vec2 aQ;${shape}out vec3 vW,vN,vT;out vec2 vP;out float vI;
void main(){float i=float(gl_InstanceID);float a=wrapA((i+.5)/${N}.*6.2831853);float o=mod(i+.5+${N / 2}.,4.);int k=int(mod(i,4.));float ri=k==0||k==3?(${RI}):k==1?8.2:12.6;if(i<1.||i>${N - 2}.)ri=${RI};
 float ez=uZ+10.-aQ.y*${SPAN}.;float edge=1.+.22*sin(ez*.9+i*2.)*.5+.3*n1(vec3(ez*.5,i*3.,1.));float r=mix(${RO}.,ri+edge*.6,aQ.x);
 vec3 p=leaf(a,r,ez),q=leaf(a,r-.3,ez),s=leaf(a,r,ez-.4);vW=p;vN=normalize(cross(s-p,q-p));vT=normalize(q-p);vP=vec2(r,ez);vI=i+aQ.x*0.;gl_Position=uVP*vec4(p,1.);}`, shape + `
in vec3 vW,vN,vT;in vec2 vP;in float vI;out vec4 o;uniform sampler2D uA,uB;uniform float uPrint;
vec4 page(sampler2D s,vec2 u){return texture(s,u);}
void main(){vec3 v=normalize(uCam-vW),n=normalize(vN);vec2 b=normalize(vW.xy);vec3 tang=vec3(-b.y,b.x,0.);if(dot(n,tang)<0.)n=-n;bool A=dot(n,v)>0.;if(!A)n=-n;
 float row=(${RO}.-vP.x)/${PR}.;float z=vP.y/${PZ.toFixed(1)};vec2 ua=vec2(-z,row),ub=vec2(z,row);
 vec4 f=A?page(uA,ua):page(uB,ub),k=A?page(uB,ub):page(uA,ua);float inn=step(row,1.)*step(0.,row)*uPrint;f*=inn;k*=inn;
 float r=length(vW.xy);float fb=n1(vec3(vP*vec2(2.,.7),vI)),fb2=n1(vec3(vP.x*14.,vP.y*3.,vI));vec3 pap=vec3(.90,.80,.62)*(1.+.07*fb+.045*fb2);
 pap=mix(vec3(.62,.27,.18),pap,smoothstep(19.8,16.5,r+fb*.8)); // paper turning back into cow at the root
 vec3 ax=vec3(0,0,uZ-16.);vec3 l1=vec3(0.,1.5,uCam.z-5.)-vW,l2=vec3(0,0,uCam.z-26.)-vW,l3=vec3(0,0,uCam.z-52.)-vW;vec3 F=vec3(0),B=vec3(0);
 #define LT(l,c,q) {float d2=dot(l,l);float nl=dot(n,l)/sqrt(d2);float at=1./(1.+d2*q);F+=c*at*sat(nl*.85+.22);B+=c*at*sat(-nl*.85+.22);}
 LT(l1,vec3(1.,.84,.60)*1.25,.018) LT(l2,vec3(1.,.80,.52)*1.6,.010) LT(l3,vec3(1.,.80,.52)*1.8,.010)
 vec3 root=vec3(1.,.36,.14)*.50*smoothstep(7.,21.,r);B+=root;F+=root*.35;
 vec3 lit=(F+vec3(.05,.045,.05))*mix(1.,.55,k.a*.25)+B*vec3(1.,.66,.36)*.55*(1.-.42*k.a);
 vec3 ink=f.rgb/max(f.a,.02);vec3 c=mix(pap,ink*ink*1.1,f.a*.94)*lit;
 c*=mix(.30,1.,smoothstep(20.,9.,r));
 // gold leaf flashes
 float isG=f.a*smoothstep(.12,.30,ink.r-ink.b)*smoothstep(.1,.3,ink.g);float fl=pow(sat(.5+.5*sin(dot(vW,vec3(.9,1.1,.8))+uTime*1.3)),8.);c+=vec3(1.,.70,.26)*isG*fl*.9;
 float w=fwidth(vP.x);float ri=(int(mod(vI+.5,4.))==0||int(mod(vI+.5,4.))==3)?${RI}:0.;
 c*=1.-uShut*.97;c+=vec3(1.,.55,.18)*uShut*0.;o=vec4(haze(c,vW),1);}`);
  // the outer wall the leaves grow from
  const rootP = M.program('root', `layout(location=0) in vec2 aQ;${shape}out vec3 vW;void main(){float a=aQ.x*6.2831853,r=${RO}.-.1;vW=vec3(sin(a)*r,-cos(a)*r,uZ+10.-aQ.y*${SPAN}.);gl_Position=uVP*vec4(vW,1.);}`, shape + `in vec3 vW;out vec4 o;void main(){float k=n1(vW*.9);vec3 c=vec3(.42,.085,.045)*(.55+.3*k)*(1.-uShut);o=vec4(haze(c,vW),1);}`);
  // gilt fore-edges, one thin ribbon per leaf
  const edgeM = M.mesh({ attrs: { 0: [new Float32Array(Array.from({ length: (NZ + 1) * 2 }, (_, i) => [i % 2, floor(i / 2) / NZ]).flat()), 2] }, count: (NZ + 1) * 2, mode: gl.TRIANGLE_STRIP });
  const edgeP = M.program('gilt', `layout(location=0) in vec2 aQ;${shape}out vec3 vW;out float vS;void main(){float i=float(gl_InstanceID);float a=wrapA((i+.5)/${N}.*6.2831853);int k=int(mod(i,4.));float ri=k==0||k==3?(${RI}):k==1?8.2:12.6;if(i<1.||i>${N - 2}.)ri=${RI};
 float ez=uZ+10.-aQ.y*${SPAN}.;float edge=1.+.22*sin(ez*.9+i*2.)*.5+.3*n1(vec3(ez*.5,i*3.,1.));float r=ri+edge*.6;float d=length(vec3(0,0,ez)-uCam);float w=max(.028,d*.0011);vec3 p=leaf(a+(aQ.x-.5)*2.*w/r,r-.01,ez);vW=p;vS=i;gl_Position=uVP*vec4(p,1.);}`, shape + `in vec3 vW;in float vS;out vec4 o;void main(){float s=pow(.5+.5*sin(vW.z*.55+vS*1.3+uTime*1.8),6.);float s2=pow(.5+.5*n1(vec3(vW.z*9.,vS,uTime*.6)),4.);vec3 c=vec3(1.,.62,.20)*(.42+1.5*s+1.6*s2);c*=1.-uShut;o=vec4(haze(c,vW),1);}`);
  // letters, in gold, and the small black type that has come loose
  const typeP = M.program('type', M.letterVS + M.letterMain, shape + `in vec3 vW,vN,vL;in vec4 vC;out vec4 o;void main(){vec3 n=normalize(vN),v=normalize(uCam-vW),r=reflect(-v,n);float nv=sat(dot(n,v));
 vec3 env=mix(vec3(.10,.035,.02),vec3(1.,.80,.50),smoothstep(-.2,.9,r.y*.55+.45*sin(r.x*6.+r.z*5.)))*1.1;vec3 gold=env*vec3(1.,.66,.26)+vec3(1.,.8,.5)*pow(sat(dot(r,normalize(vec3(.3,.7,.5)))),50.)*2.;
 vec3 milk=vec3(1.,.83,.56)*(.30+.30*n.y+.22*nv)+vec3(1.,.55,.18)*vC.x*(.25+.6*pow(1.-nv,2.));vec3 c=mix(milk,gold,vC.y);c=mix(c,vec3(.028,.018,.014)+.16*pow(1.-nv,3.)*vec3(1.,.8,.6),vC.z);c*=1.-uShut*(1.-vC.y*.55);o=vec4(haze(c,vW),1);}`);

  // the same leaf bend as the shader, for pinning letters to paper
  const wrapA = (a) => a - 2 * PI * floor(a / (2 * PI) + 0.5);
  const sway = (a, r, z, G) => { const w = clamp((RO - r) / (RO - RI)) ** 1.25, d = wrapA(a), near = exp((-(z - G.z) * (z - G.z)) / 1500); let f = 0.30 * (1 - 0.8 * min(G.gap * 2, 1) * near) * sin(a * 2 + z * 0.055 - G.t * 0.42) + 0.030 * sin(z * 0.42 + G.t * 1.1 + a * 7) * (1 - 0.6 * G.gap); f += (G.gap * near * d) / (abs(d) + 0.012) * exp(-d * d * 1.6); return a + f * w; };
  const leafAt = (a, r, z, G) => { const b = sway(a, r, z, G); return [sin(b) * r, -cos(b) * r, z]; };

  let own, mine = [], loose, crumbs = [], lines = [], todo = [];
  const STOP = -152, HEAD = (floor((STOP - 7) / PZ) + 0.5) * PZ - 0.2;
  S.setup = (text) => {
    lines = M.rumen.wrap(text.toUpperCase(), M.target.w && M.target.w < M.target.h ? 8 : 14).slice(0, 5); mine = []; let k = 0;
    S.wide = 1; lines.forEach((ln, i) => { const T = M.setLine(ln); S.wide = max(S.wide, T.width); [...ln].forEach((ch, j) => { if (ch !== ' ') mine.push({ ch, line: i, x: T.x[j], order: k++ }); }); });
    own?.free(); own = M.letterSet(mine.map((q) => ({ ch: q.ch, m: m4.id(), c: [0.4, 0, 0, 0], g: q })), 'hi');
    const r = M.rng(4), abc = [...text.toUpperCase().replace(/\s/g, '')]; crumbs = Array.from({ length: 130 }, () => ({ ch: abc[floor(r() * abc.length)], p: [r(), r(), r()], s: 0.10 + r() * 0.16, q: r() * 9 })); loose ||= M.letterPool('lo');
    todo = [() => typeset(0, text), () => typeset(1, text), () => { tex ? tex.forEach((q) => q.update()) : (tex = pages.map((p) => M.canvasTex(p, { wrap: gl.REPEAT, pre: true }))); }];
  };
  S.prepare = () => { if (todo.length) { todo.shift()(); return true; } return false; };
  const DUR = (S.duration = 30);
  S.draw = (t, look) => {
    while (S.prepare());
    const fly = smoother(0, 1, clamp(t / 17)), z = mix(12, HEAD + 5.5, 1 - (1 - fly) ** 1.25) - max(0, t - 15) * 0.26;
    const dive = smoother(8, 15.5, t), gap = mix(0.62, 0.95, smoother(12, 17, t)) * smoother(6.5, 14, t) * (1 - 0.97 * smoother(24.5, 29.2, t)), shut = smooth(27.2, 29.3, t), G = { z, gap, t: M.globals.uTime };
    const read = smoother(13, 18, t), rollIn = (1 - dive) * (1.4 - t * 0.13);
    const squeeze = smoother(24.5, 29, t), cam = [sin(t * 0.4) * 1.1 * (1 - dive) + look[0] * 1.2 + read * 2.7 * (1 - squeeze), mix(cos(t * 0.33) * 0.9, mix(-12.2, -8.0, read), dive) - look[1], z];
    const yaw = -1.18 * read + look[0] * 0.6, pitch = mix(0, -0.03, read) - 0.5 * sin(PI * clamp((t - 8) / 6.5)) * 0.8 + look[1] * 0.4;
    const dir = [sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch)], asp = M.target.w / M.target.h;
    const vp = m4.mul(m4.persp(mix(mix(1.35, 1.12, dive), 1.06, read) * (asp < 1 ? 1.2 : 1), asp, 0.12, 240), m4.view(cam, v3.add(cam, dir), [sin(rollIn), cos(rollIn), 0]));
    Object.assign(M.globals, { uVP: vp, uCam: cam, uZ: z, uGap: gap, uShut: shut });
    M.begin([0.86 * (1 - shut), 0.66 * (1 - shut), 0.40 * (1 - shut)]);
    gl.disable(gl.CULL_FACE);
    M.use(leafP, { uA: tex[0], uB: tex[1], uPrint: 1 }); leafM.draw(N); M.use(rootP); wallM.draw(); M.use(edgeP); edgeM.draw(N);
    gl.enable(gl.CULL_FACE);
    // press the letters onto the left-hand page, in the space left at its head
    const n = mine.length, a0 = -(0.5 / N) * 2 * PI, sz = min((asp < 1 ? 5.6 : 10.6) / S.wide, 4.6 / lines.length / 1.3, 2.3);
    const headZ = HEAD;
    for (const it of own.items) {
      const q = it.g, k = smoother(0, 1, clamp((t - 15.4 - q.order * (3.4 / n)) / 1.9)), a = q.order * 2.4 + t * 0.5, rr = (0.8 + 1.5 * ((q.order * 0.37) % 1)), ah = 7 + (q.order / n) * 11;
      const F = v3.norm(dir), pos = v3.add(v3.add(cam, v3.mul(F, ah)), [cos(a) * rr * (1 - 0.3 * dive), sin(a) * rr, 0]);
      const r = RO - PR * (1 - (150 + 700 * ((q.line + 0.5) / lines.length)) / H), zz = headZ - q.x * sz, p0 = leafAt(a0, r, zz, G), pr = leafAt(a0, r - 0.4, zz, G), pz = leafAt(a0, r, zz - 0.4, G);
      const ex = v3.norm(v3.sub(pz, p0)), ey0 = v3.norm(v3.sub(pr, p0)), ey = v3.norm(v3.sub(ey0, v3.mul(ex, v3.dot(ex, ey0)))), en = v3.cross(ex, ey), hm = v3.add(p0, v3.mul(en, 0.05 + 2.2 * k * (1 - k)));
      const R0 = m4.mul(m4.ry(t * 0.8 + q.order), m4.rx(t * 0.7 + q.order * 2)), sc = mix(0.85, sz, k), P = M.mix3(pos, hm, k);
      let x = v3.norm(M.mix3([R0[0], R0[1], R0[2]], ex, k)), y = M.mix3([R0[4], R0[5], R0[6]], ey, k); y = v3.norm(v3.sub(y, v3.mul(x, v3.dot(x, y)))); const w = v3.cross(x, y), thin = mix(1, 0.55, k);
      it.m = new Float32Array([...v3.mul(x, sc), 0, ...v3.mul(y, sc), 0, ...v3.mul(w, sc * thin), 0, ...P, 1]); it.c[1] = mix(0.55, 1, smooth(0.5, 1, k)); it.c[0] = 0.55 * (1 - k);
    }
    own.update(); M.use(typeP); own.draw();
    loose.fill(crumbs.map((c) => { const zz = z + 4 - ((c.p[2] * 60 + t * 0.6 - z * 0.0 + 600 + z) % 60), a = c.p[0] * 2 * PI + t * 0.1, r = mix(1 + c.p[1] * 2.6, 6 + c.p[1] * 9, dive), wd = mix(1, 0.18, dive); return { ch: c.ch, m: m4.mul(m4.tr(sin(a) * r * wd, mix(-cos(a) * r, -r, dive) + sin(t * 0.5 + c.q) * 0.5, zz), m4.ry(t * 0.9 + c.q), m4.rx(t * 0.7 + c.q * 2), m4.sc(c.s * 1.6)), c: [0, 0, 1, 0] }; })); loose.draw();
    return { exp: mix(1.05, 1.32, read), bloom: 0.040, vig: 0.8, fade: smooth(0, 1.0, t) * (1 - smooth(DUR - 0.6, DUR, t)) };
  };
})();
