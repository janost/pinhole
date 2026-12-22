// Fourth stomach, the one that does the work. The question is taken apart and
// whatever can still be spelled with its letters is put back together.
(() => {
  const { gl, v3, m4, clamp, mix, smooth, smoother } = M;
  const { sin, cos, PI, floor, max, min, abs, exp } = Math;
  const S = (M.abomasum = {}), MAX = 64, PER = 1300;

  // A whirlpool of folds. radius shrinks as it goes down; twelve pleats wind round it.
  const shape = `
uniform float uSpin,uFlash;
float throat(float y){return 3.0+26.*exp(y*.052);} // y<=0 below the rim
vec3 fold(vec2 q,out float ridge){float y=6.-pow(q.y,1.5)*96.;float a=q.x*6.2831853;float r=throat(min(y,0.))+max(y,0.)*2.4;float ph=a*7.+log(r+2.)*9.5+uSpin;float s=sin(ph+.55*sin(ph));ridge=s;
 float amp=r*.115*smoothstep(0.,.1,q.y);float w=n1(vec3(cos(a)*r,sin(a)*r,y)*.16+vec3(0,uTime*.12,0))*.05*r;return vec3(cos(a),0.,sin(a))*(r-amp*(s*.5+.5)-w)+vec3(0,y+amp*.4*s,0);}
vec3 haze(vec3 c,vec3 p){float d=length(p-uCam);return mix(c,mix(vec3(.006,.024,.024),vec3(1.,.62,.20)*1.3,smoothstep(-38.,-90.,p.y)),1.-exp(-d*d*.00013));}
`;
  const g = [], gi = [], NA = 168, NR = 110;
  for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) g.push(i / NA, j / NR);
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; gi.push(a, a + 1, b, a + 1, b + 1, b); }
  const wellM = M.mesh({ attrs: { 0: [new Float32Array(g), 2] }, index: new Uint16Array(gi) });
  const wellP = M.program('well', `layout(location=0) in vec2 aQ;${shape}out vec3 vW,vN;out float vR;void main(){float r,x;vec3 p=fold(aQ,r),a=fold(aQ+vec2(.0025,0.),x),b=fold(aQ+vec2(0.,.0035),x);vW=p;vR=r;vN=normalize(cross(b-p,a-p));gl_Position=uVP*vec4(p,1.);}`, shape + `in vec3 vW,vN;in float vR;out vec4 o;
void main(){vec3 n=normalize(vN),v=normalize(uCam-vW);if(dot(n,vec3(-vW.x,2.,-vW.z))<0.)n=-n;vec4 k=n4(vW*1.7+vec3(0,uTime*.2,0)),k2=n4(vW*.55);n=normalize(n+k.xyz*.018+k2.xyz*.05);vec3 r=reflect(-v,n);
 vec3 deep=mix(vec3(.004,.030,.030),vec3(.020,.105,.082),vR*.5+.5);deep=mix(deep,vec3(.105,.014,.026),smoothstep(.35,-1.,vR)*.8);
 vec3 low=vec3(0,-80.,0)-vW;float ld=length(low);float dn=sat(dot(n,low/ld)*.7+.3);vec3 gold=vec3(1.,.58,.18);
 vec3 c=deep*(.35+gold*3.2*dn*exp(vW.y*-.004-1.6)*smoothstep(10.,-60.,vW.y)+vec3(.9,.7,.45)*sat(n.y*.6+.4)*.55);
 // silk highlights: the bright well below, a pale window above, the words themselves
 c+=gold*pow(sat(dot(r,low/ld)),9.)*.55;c+=vec3(.55,.95,.85)*pow(sat(dot(r,normalize(vec3(.35,.9,.25)))),26.)*.34;vec3 wd=vec3(0,2.,0)-vW;float wl=length(wd);c+=vec3(1.,.72,.36)*pow(sat(dot(r,wd/wl)),14.)*.8/(1.+wl*wl*.004);
 float fr=pow(1.-sat(dot(n,v)),4.);c+=vec3(.05,.17,.15)*fr;c*=mix(.42,1.,smoothstep(-1.,.6,vR));o=vec4(haze(c,vW)+gold*uFlash,1);}`);

  const letterP = M.program('dissolve', M.letterVS + M.letterMain, shape + `in vec3 vW,vN,vL;in vec4 vC;out vec4 o;void main(){float q=n1(vL*7.+vC.y*30.)*.5+.5;q=q*.62+.38*(.5-vL.y*.7);float cut=vC.z*1.25-.12;if(q<cut)discard;
 vec3 n=normalize(vN),v=normalize(uCam-vW),r=reflect(-v,n);if(dot(n,v)<0.)n=-n;float nv=sat(dot(n,v));vec3 a=vec3(1.,.84,.57);vec3 c=a*(vec3(1.05,.92,.72)*pow(sat(dot(n,normalize(vec3(.25,.75,.45)))*.6+.4),1.6)+vec3(1.,.46,.12)*.75*sat(-n.y*.8+.05)+vec3(.06,.20,.17)*(1.-nv));
 c+=vec3(1.,.58,.20)*vC.x*(.25+.5*nv+.8*pow(1.-nv,2.));c+=vec3(1.,.9,.7)*pow(sat(dot(r,normalize(vec3(.35,.8,.5)))),40.)*.35;
 c+=vec3(1.,.55,.14)*smoothstep(.10,.0,q-cut)*step(.001,vC.z)*5.;o=vec4(c+vec3(1.,.58,.18)*uFlash,1);}`);

  // dust shed by dissolving letters; each grain leaves when its bit of letter goes
  let dustM = null, dustN = 0;
  const dustP = M.program('dust', `layout(location=0) in vec4 aP;uniform vec4 uL[${MAX}];uniform vec2 uK[${MAX}];uniform float uPx;${shape}out vec3 vC;void main(){int i=int(aP.w);vec4 L=uL[i];float t0=uK[i].x,rate=uK[i].y;vec3 h=h31(float(gl_VertexID)*.713+aP.w);
 float q=n1(aP.xyz*7.+(aP.w+.5)/${MAX}.*30.)*.5+.5;q=q*.62+.38*(.5-aP.y*.7);float born=t0+(q+.12)/1.25*rate;float t=uTime-born;float life=3.2+3.6*h.x;
 vec3 p=L.xyz+aP.xyz*L.w;float k=max(t,0.);vec3 c1=n4(p*.55+vec3(0,-k*.25,h.y)).xyz,c2=n4(p*1.7+k*.35+7.).xyz;p+=(c1*1.6+c2*.6)*k*(.45+.4*h.y)*smoothstep(0.,1.4,k);
 float down=k*k*(.55+.6*h.z);float a=k*k*.07*(1.+h.y);p.y-=down;p.xz=rot(a)*p.xz;p.xz*=1./(1.+down*.02);
 float vis=step(0.,t)*smoothstep(life,life*.3,t);vec4 g=uVP*vec4(p,1.);gl_Position=vis<=0.?vec4(2.,2.,2.,1.):g;gl_PointSize=clamp(uPx*(.030+.045*h.z)/g.w,1.,14.);vC=mix(vec3(1.,.50,.12),vec3(1.,.80,.45),h.y)*vis*(1.4+4.*exp(-k*3.))*min(1.,uPx*.05/g.w);}`,
    `in vec3 vC;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;o=vec4(vC*(1.-d),1);}`);
  // the slow gold rain that is always going down the well
  const rainP = M.program('rain', `uniform float uPx;${shape}out vec3 vC;void main(){float i=float(gl_VertexID);vec3 h=h31(i*.917+3.);float T=9.+9.*h.x,t=fract(uTime/T+h.y);float y=14.-pow(t,1.6)*98.;float r=(throat(min(y,0.)))*(.08+.80*sqrt(h.z))*.82;float a=h.y*40.+uTime*.10+t*t*9.*(1.2-h.z*.5);vec3 p=vec3(cos(a)*r,y,sin(a)*r);p+=n4(p*.3+uTime*.1).xyz*.8;
 vec4 g=uVP*vec4(p,1.);gl_Position=g;gl_PointSize=clamp(uPx*(.03+.06*h.x*h.x)/g.w,1.,12.);vC=mix(vec3(1.,.55,.16),vec3(.45,.95,.75),step(.86,h.x))*smoothstep(0.,.08,t)*(.35+.9*t)*min(1.,uPx*.04/g.w)*smoothstep(.6,3.,g.w);}`,
    `in vec3 vC;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;o=vec4(vC*(1.-d),1);}`);

  let own, L = [], ans, uL = new Float32Array(MAX * 4), uK = new Float32Array(MAX * 2), outLines = 1;
  const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  const layout = (text, w) => { const lines = M.rumen.wrap(text, w), T = lines.map(M.setLine), big = max(...T.map((l) => l.width), 1); return { lines, big, at: (i, j) => [T[i].x[j], (lines.length - 1) / 2 - i] }; };
  S.setup = (text, answer) => {
    const narrow = M.target.w && M.target.w < M.target.h, q = layout(text.toUpperCase(), narrow ? 8 : 13), a = layout(answer, narrow ? 7 : 11); ans = answer; outLines = a.lines.length;
    L = []; q.lines.forEach((ln, i) => [...ln].forEach((ch, j) => { if (ch !== ' ' && L.length < MAX - 6) { const [x, y] = q.at(i, j); L.push({ ch, key: plain(ch)[0] || ch, from: [x, y], s0: min(1.5, 13 / q.big, 7 / q.lines.length), to: null }); } }));
    const s1 = min(2.7, 15.5 / a.big, 8.5 / a.lines.length); let k = 0; const want = [];
    a.lines.forEach((ln, i) => [...ln].forEach((ch, j) => { if (ch !== ' ') want.push({ ch, pos: a.at(i, j), k: k++ }); }));
    for (const w of want) { let best = null; for (const c of L) if (!c.to && c.key === w.ch && (!best || Math.hypot(c.from[0] - w.pos[0], c.from[1] - w.pos[1]) < Math.hypot(best.from[0] - w.pos[0], best.from[1] - w.pos[1]))) best = c; if (!best) { best = { ch: w.ch, key: w.ch, from: [w.pos[0], w.pos[1] - 9], s0: 0.01, to: null }; L.push(best); } best.to = w.pos; best.k = w.k; best.s1 = s1; best.ch = w.ch; }
    const lost = L.filter((c) => !c.to); lost.forEach((c, i) => { c.lost = i / max(1, lost.length); });
    S.left = lost.map((c) => c.key).sort().join(' ');
    S.count = want.length;
    own?.free(); own = M.letterSet(L.map((c, i) => ({ ch: c.ch, m: m4.id(), c: [0.3, (i + 0.5) / MAX, 0, 0], g: c, i })), 'hi');
    const r = M.rng(8), pts = []; L.forEach((c, i) => { const P = M.glyphPoints(c.ch, PER, r); for (let n = 0; n < PER; n++) pts.push(P[n * 3], P[n * 3 + 1], P[n * 3 + 2], i); });
    if (dustM) { gl.deleteVertexArray(dustM.vao); gl.deleteBuffer(S.buf); } S.buf = M.buffer(new Float32Array(pts)); dustN = pts.length / 4; dustM = M.mesh({ attrs: { 0: [S.buf, 4] }, count: dustN, mode: gl.POINTS });
  };
  const DUR = (S.duration = 27);
  S.events = () => L.filter((c) => c.to).map((c) => ({ t: 9.6 + c.k * (3.6 / max(1, S.count)) + 1.5, k: c.k }));
  S.draw = (t, look) => {
    const asp = M.target.w / M.target.h, T = M.globals.uTime, read = smoother(8.5, 14, t), go = smoother(21.5, 26.5, t);
    const a = -0.5 + t * 0.045 + look[0] * 0.35, R = mix(mix(21, 17.5, smooth(0, 6, t)), 18.5, read) * (asp < 1 ? 1.35 : 1), h = mix(mix(23, 13.5, smooth(0, 7, t)), 9.0, read) + look[1] * 4 - go * 1.5;
    const cam = [sin(a) * R * (1 - go * 0.18), h, cos(a) * R * (1 - go * 0.18)], at = [0, mix(-5.0, -2.6, read) - go * 1.0, 0];
    const vp = m4.mul(m4.persp(0.92, asp, 0.2, 260), m4.view(cam, at, [sin(t * 0.2) * 0.05, 1, 0]));
    const flash = Math.pow(smooth(23.6, 26.6, t), 2) * 1.6;
    Object.assign(M.globals, { uVP: vp, uCam: cam, uSpin: -T * 0.55, uFlash: flash });
    M.begin([0.006, 0.024, 0.024]); gl.disable(gl.CULL_FACE); M.use(wellP); wellM.draw();
    const X = [cos(a), 0, -sin(a)], F = v3.norm([sin(a), 0.22, cos(a)]), Y = v3.norm(v3.cross(F, X)), W = v3.cross(X, Y), T0 = T - t;
    for (const it of own.items) {
      const c = it.g, i = it.i, inn = smoother(0, 1, clamp((t - 0.2 - (i / L.length) * 1.4) / 2.4)), churn = smoother(4.6, 7.0, t);
      const A = [c.from[0] * c.s0, (c.from[1] * 1.45) * c.s0 + 2.2, 0];
      const th = i * 2.4 + t * (0.75 + 0.2 * sin(i)), rr = 3 + 5.4 * ((i * 0.618) % 1), B = [cos(th) * rr * 1.25, 1.6 + sin(i * 1.7 + t * 0.8) * 2.8, sin(th) * rr];
      let p = M.mix3(A, B, churn), s = c.s0, wob = churn, melt = 0; p = M.mix3([A[0] * 1.6, A[1] + 16, 8], p, inn);
      if (c.to) { const k = smoother(0, 1, clamp((t - 9.6 - c.k * (3.6 / max(1, S.count))) / 1.7)); const D = [c.to[0] * c.s1, c.to[1] * 1.30 * c.s1 + 1.7, 0]; p = M.mix3(p, D, k); p[2] += 5 * k * (1 - k); s = mix(c.s0, c.s1, k); wob = churn * (1 - k); melt = clamp((t - 21.4 - c.k * 0.05) / 3.4); if (melt > 0) { uK[i * 2] = T0 + 21.4 + c.k * 0.05; uK[i * 2 + 1] = 3.4; } else uK[i * 2] = 1e6; }
      else { const st = 7.2 + c.lost * 3.4; melt = clamp((t - st) / 2.6); wob *= 1 - smooth(st - 1.2, st - 0.1, t); if (melt > 0) { if (!c.fz) { c.fz = p; } p = c.fz; } else c.fz = null; uK[i * 2] = t > st ? T0 + st : 1e6; uK[i * 2 + 1] = 2.6; }
      const P = v3.add(v3.add(v3.mul(X, p[0]), v3.mul(Y, p[1])), v3.mul(W, p[2])), r = m4.mul(m4.ry(wob * (t * 0.9 + i)), m4.rx(wob * (t * 0.7 + i * 2)), m4.rz(0.05 * sin(t * 1.2 + i)));
      const ax = (o) => { const q = [r[o], r[o + 1], r[o + 2]]; return v3.mul(v3.add(v3.add(v3.mul(X, q[0]), v3.mul(Y, q[1])), v3.mul(W, q[2])), s); };
      it.m = new Float32Array([...ax(0), 0, ...ax(4), 0, ...ax(8), 0, ...P, melt >= 1 ? 0 : 1]); if (melt >= 1) it.m.fill(0); it.c[2] = melt; it.c[0] = 0.22 + (c.to ? 0.30 * smooth(12, 15, t) : 0);
      uL.set([...P, s], i * 4);
    }
    own.update(); M.use(letterP); own.draw();
    const px = M.target.h / (2 * Math.tan(0.46));
    M.additive(true); M.use(rainP, { uPx: px }); gl.bindVertexArray(M.field.vao); gl.drawArrays(gl.POINTS, 0, 5200);
    gl.useProgram(dustP.p); dustP.finish(); M.use(dustP, { uPx: px }); gl.uniform4fv(dustP.loc.uL.l, uL); gl.uniform2fv(dustP.loc.uK.l, uK); dustM.draw(); M.additive(false);
    return { exp: 1.3, bloom: 0.05, vig: 0.85, fade: smooth(0, 1.2, t), fadeCol: [0, 0, 0] };
  };
})();
