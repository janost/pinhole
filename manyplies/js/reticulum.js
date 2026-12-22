// Second stomach. The lining of a cow's reticulum really is honeycomb,
// so this one is a library: a shaft of hexagonal alcoves, all the way down.
(() => {
  const { gl, v3, m4, clamp, mix, smooth, smoother } = M;
  const { sin, cos, PI, floor, max, min, abs, sqrt } = Math;
  const RAD = 15, COLS = 36, RH = (2 * PI * RAD) / COLS / 1.5, VH = sqrt(3) * RH, ROWS = 36, HALF = VH / 2;
  const S = (M.reticulum = {});
  const f = (x) => x.toFixed(4);

  const shape = `
uniform vec2 uBend;uniform float uY,uWarm;
vec3 warp(vec3 p){float d=p.y-uY;float s=1.+.085*sin(p.y*.10+uTime*.6)*(1.-uWarm*.7)+.02*sin(p.y*.31-uTime*.9+atan(p.x,p.z)*3.);p.xz*=s;p.xz+=uBend*d*d*.0016;return p;}
vec3 haze(vec3 c,vec3 p){float d=length(p-uCam);float t=1.-exp(-d*d*.00027-d*.001);float dn=smoothstep(4.,-46.,p.y-uCam.y);return mix(c,mix(vec3(.022,.026,.018),vec3(.66,.34,.085),dn*dn*dn)*.62,t);}
// aI: column, row, theirs (1 when it holds one of the visitor's letters), lit
vec3 cell(vec4 I,vec3 l,out mat3 m){float a=(I.x+l.x/(${f(1.5 * RH)}))/${COLS}.*6.2831853;vec3 e=vec3(sin(a),0.,-cos(a));m=mat3(vec3(cos(a),0.,sin(a)),vec3(0,1,0),e);
 float y=-(I.y+.5*mod(I.x,2.))*${f(VH)};return e*(${RAD}.+l.z)+vec3(0,y+l.y,0);}
const vec3 LP=vec3(0.,${f(HALF * 0.70)},.28);
vec3 lampCol(vec4 I){float h=h21(I.xy+3.);return (h<.86?mix(vec3(1.,.58,.22),vec3(1.,.70,.36),h):h<.94?vec3(1.,.40,.18):vec3(.72,.92,.62))*(.92+.08*sin(uTime*(2.+5.*h)+h*60.));}
vec3 glow(vec3 l,vec3 n,vec4 I){vec3 d=LP-l;float d2=dot(d,d);return lampCol(I)*I.w*(sat((dot(n,d)/sqrt(d2)+.3)/1.3)*2.1/(.35+d2*.75)+.10);}
vec3 shaft(vec3 w,vec3 n){return vec3(.040,.044,.030)*(1.+n.y*.4)+vec3(1.,.62,.24)*.22*sat(-n.y*.5+.5)*smoothstep(10.,-30.,w.y-uCam.y)+vec3(1.,.64,.28)*.10*sat(dot(n,normalize(uCam-w)))/(1.+dot(uCam-w,uCam-w)*.006);}
`;
  const inst = new Float32Array(COLS * ROWS * 4), instB = M.buffer(inst, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);

  // --- the comb ---------------------------------------------------------------------
  const comb = M.geo(), prof = [[1.004, -0.36], [0.972, -0.355], [0.935, -0.25], [0.905, -0.02], [0.885, 0.45], [0.875, 1.75]], SUB = 4;
  const hexAt = (t) => { const k = floor(t) % 6, u = t - floor(t), a = (k * PI) / 3, b = ((k + 1) * PI) / 3; return [mix(cos(a), cos(b), u) * RH, mix(sin(a), sin(b), u) * RH]; };
  {
    const n = 6 * SUB;
    prof.forEach(([s, z], j) => { for (let i = 0; i < n; i++) { const [x, y] = hexAt(i / SUB), r = 1 - 0.055 * (1 - Math.abs(((i % SUB) / SUB) * 2 - 1)) * 0; const q = prof[min(j + 1, prof.length - 1)], p = prof[max(j - 1, 0)]; const l = Math.hypot(x, y), k = [-(x / l), -(y / l)], ds = (q[0] - p[0]) * RH, dz = q[1] - p[1], w = Math.hypot(ds, dz); comb.v([x * s * r, y * s * r, z], v3.norm([k[0] * (dz / w), k[1] * (dz / w), (ds / w)]), [j / (prof.length - 1), 0, 0, 0]); } });
    for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + ((i + 1) % n); comb.I.push(a, a + n, b, b, a + n, b + n); }
    const c = comb.v([0, 0, 1.75], [0, 0, -1], [1, 1, 0, 0]), o = (prof.length - 1) * n; for (let i = 0; i < n; i++) comb.I.push(c, o + ((i + 1) % n), o + i);
    comb.sphere([0, HALF * 0.70, 0.28], 0.105, 8, 6, [0, 0, 1, 0]); comb.tube([[0, HALF * 0.70, 0.28], [0, HALF * 0.9, 0.28]], 0.018, 3, [0, 0, 0, 1]);
  }
  const combM = comb.mesh({ 3: [instB, 4, { divisor: 1 }] });
  const combP = M.program('comb', `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;layout(location=3) in vec4 aI;${shape}out vec3 vW,vN,vL,vLN;out vec4 vC;flat out vec4 vI;
void main(){mat3 m;vec3 l=aP;vec3 w0=cell(aI,l,m);if(aC.z<.5&&aC.w<.5){float k=1.-aC.x;vec3 q=n4(w0*1.1).xyz*.13+n4(w0*3.1).xyz*.035;l+=q*vec3(1,1,1.6)*(.35+.65*k)*(1.-aC.y);w0=cell(aI,l,m);}
 vW=warp(w0);vN=m*aN;vLN=aN;vL=l;vC=aC;vI=aI;gl_Position=uVP*vec4(vW,1.);}`, shape + `in vec3 vW,vN,vL,vLN;in vec4 vC;flat in vec4 vI;out vec4 o;
void main(){vec3 n=normalize(vN),v=normalize(uCam-vW);if(vC.z>.5){o=vec4(haze(lampCol(vI)*(vI.w*7.+.05),vW),1);return;}if(vC.w>.5){o=vec4(vec3(.01),1);return;}
 float px=length(fwidth(vL));vec4 k=n4(vL*17.+vI.xyx*5.)*sat(.03/px),g=n4(vL*5.+vI.xyx*3.);vec3 ln=normalize(vLN+k.xyz*.45+g.xyz*.2);n=normalize(n+(k.xyz*.45+g.xyz*.2));
 float rim=1.-vC.x;vec3 alb=mix(vec3(.17,.105,.055),vec3(.66,.53,.33),smoothstep(.0,.9,rim))*(1.+.25*g.w);alb*=1.+.30*k.x;alb=mix(alb,vec3(.045,.028,.016),vC.y);
 float fl=smoothstep(-.74,-.80,vL.y/${f(HALF)})*step(.02,vL.z);alb=mix(alb,vec3(.20,.085,.04)*(.7+.5*step(.5,fract(vL.x*2.6))),fl*.8);
 vec3 c=alb*(glow(vL,ln,vI)*1.2+shaft(vW,n)*1.4);
 // thin membrane: lamplight comes through the ridges
 c+=vec3(1.,.42,.14)*lampCol(vI)*vI.w*.15*smoothstep(.55,1.,rim)*(1.+.5*k.x);
 vec3 h=normalize(v+vec3(0,-.4,0));c+=pow(sat(dot(n,h)),24.)*.07*rim;
 o=vec4(haze(c,vW),1);}`);

  // --- the stock -------------------------------------------------------------------------
  const books = M.geo(), PER = [11, 9]; {
    const tag = (i, shelf) => [i / 32, shelf, 0, 0];
    let id = 0;
    PER.forEach((n, s) => { for (let i = 0; i < n; i++, id++) { const g0 = books.P.length / 3; books.box([0, 0.5, 0.5], [0.5, 0.5, 0.5], tag(id, s)); for (let q = 0; q < 24; q++) books.C[(g0 + q) * 4 + 2] = (i + 0.5) / n; } });
    const plank = (y, w, d) => { const g0 = books.P.length / 3; books.box([0, y, 0.95], [w, 0.045, d], [0, 0, 0, 1]); return g0; };
    plank(-0.04, RH * 0.90, 0.72);
  }
  const booksM = books.mesh({ 3: [instB, 4, { divisor: 1 }] });
  const booksP = M.program('books', `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;layout(location=3) in vec4 aI;${shape}out vec3 vW,vN,vL,vLN;out vec3 vB;flat out vec4 vI;flat out vec4 vH;
void main(){mat3 m;vec3 l=aP;vH=vec4(0);vB=aP;if(aC.w<.5){float id=aC.x*32.;vec3 h=h31(id*3.7+aI.x*17.1+aI.y*61.7),h2=h31(id*9.1+aI.y*13.3+aI.x*5.9);vH=vec4(h,h2.x);bool up=aC.y<.5;float W=up?1.16:.80,n=up?${PER[0]}.:${PER[1]}.;
  float w=2.*W/n*(.62+.36*h.x),H=up?.70+.34*h.y:.74+.36*h.y,gone=step(h2.y,.10);vec3 b=l;l=vec3(l.x*w,l.y*H,.55+l.z*.62-.10*h2.z);float lean=(h2.x>.86?.22:.02*(h.z-.5));l.x+=l.y*lean;
  l.x+=(aC.z*2.-1.)*W;l.y+=up?.005:${f(-HALF * 0.86)};l*=1.-gone;if(gone>.5)l=vec3(0,0,1.7);}
 l=mix(l,vec3(0,0,1.7),aI.z);vec3 w=cell(aI,l,m);vW=warp(w);vN=m*aN;vLN=aN;vL=l;vI=aI;gl_Position=uVP*vec4(vW,1.);}`, shape + `in vec3 vW,vN,vL,vLN,vB;flat in vec4 vI,vH;out vec4 o;
vec3 hideCol(float h){return h<.20?vec3(.33,.050,.035):h<.36?vec3(.045,.15,.11):h<.50?vec3(.42,.24,.075):h<.62?vec3(.055,.085,.19):h<.78?vec3(.56,.47,.31):h<.90?vec3(.16,.075,.04):vec3(.42,.13,.045);}
void main(){vec3 n=normalize(vN),v=normalize(uCam-vW);vec3 c;float gilt=0.;if(vH.x+vH.y==0.){c=vec3(.20,.10,.045)*(1.+.3*n1(vec3(vL.x*3.,vL.yz*40.)));}
 else{c=hideCol(vH.z)*(.7+.6*vH.w);if(vLN.y>.5)c=vec3(.66,.58,.42)*(.8+.2*sin(vB.x*60.));else if(vLN.z<-.5){float y=vB.y,x=abs(vB.x)*2.;float b=max(step(abs(y-.88),.012),max(step(abs(y-.12),.012),step(abs(y-.80),.008)));
   float t=step(.60,y)*step(y,.74)*step(x,.62)*step(.35,h21(vec2(floor(vB.x*7.+3.5),floor(y*46.))+vH.xy*50.));float t2=step(.5,vH.x)*step(.30,y)*step(y,.38)*step(x,.35);gilt=max(b,max(t,t2));
   c*=1.-.55*x*x*x;vec3 ln=normalize(vec3(vB.x*1.6,0.,-1.));n=normalize(n+vec3(0));c=mix(c,vec3(.95,.62,.22),gilt*.85);}}
 vec3 l=c*(glow(vL,vLN,vI)+shaft(vW,n)*1.3);l+=gilt*lampCol(vI)*vI.w*.35;o=vec4(haze(l,vW),1);}`);

  // --- readers perched on the sills, loose leaves, and the thing she swallowed ------------
  const letterP = M.program('libletters', M.letterVS + shape + `void main(){vec4 w=aM*vec4(aP,1.);w.y+=.05*sin(uTime*1.3+aC.y*40.)*aC.z;vW=warp(w.xyz);vN=normalize(mat3(aM)*aN);vL=aP;vC=aC;gl_Position=uVP*vec4(vW,1.);}`,
    shape + `in vec3 vW,vN,vL;in vec4 vC;out vec4 o;void main(){vec3 n=normalize(vN),v=normalize(uCam-vW);float nv=sat(dot(n,v)),e=pow(1.-nv,2.);vec3 a=mix(vec3(1.,.83,.56),h31(vC.y*91.)*vec3(.8,.7,.55)+.12,vC.z*.55);
 vec3 c=a*(shaft(vW,n)*2.2+vec3(1.,.66,.30)*(.62*pow(sat(n.y*.55+.5),2.2)+.10*nv)+vec3(1.,.42,.12)*.22*pow(sat(-n.y*.8),2.));c+=vec3(1.,.55,.18)*vC.x*(.32+.5*nv+.8*e);o=vec4(haze(c,vW),1);}`);
  const leafP = M.program('leaves', `${shape}out vec3 vW,vN;out vec2 vQ;void main(){float i=float(gl_InstanceID);vec3 h=h31(i*2.7+4.),g=h31(i*5.1);float y=uY+16.-mod(h.x*64.+uTime*(.5+.5*g.x)+uY,64.);float a=h.y*6.28+uTime*.15*(g.y-.5),r=2.5+h.z*9.;vec2 q=vec2(gl_VertexID%5,gl_VertexID/5)/vec2(4.,1.);
 int k=gl_VertexID;int c=k/6,e=k%6;vec2 u=vec2(float(c)+float(e==1||e==2||e==4),float(e==2||e==4||e==5))/vec2(4.,1.);vQ=u;vec2 s=(u-.5)*vec2(.78,1.05);float t=uTime*(1.+g.z)+i;vec3 p=vec3(s.x,sin(u.x*3.+t)*.13,s.y);vec3 n=normalize(vec3(-cos(u.x*3.+t)*.5,1.,0.));
 float ax=sin(t*.6)*1.1,az=cos(t*.43+i)*1.2;p.yz=rot(ax)*p.yz;n.yz=rot(ax)*n.yz;p.xy=rot(az)*p.xy;n.xy=rot(az)*n.xy;p.xz=rot(t*.3)*p.xz;n.xz=rot(t*.3)*n.xz;
 vec3 o0=vec3(sin(a)*r,y,-cos(a)*r);vec3 w=o0+p*smoothstep(2.5,7.,distance(o0,uCam));vW=warp(w);vN=n;gl_Position=uVP*vec4(vW,1.);}`, shape + `in vec3 vW,vN;in vec2 vQ;out vec4 o;void main(){vec3 n=normalize(vN),v=normalize(uCam-vW);if(dot(n,v)<0.)n=-n;vec2 u=vQ*vec2(1.,1.35);float l=step(.12,vQ.x)*step(vQ.x,.12+.76*(.6+.4*h11(floor(vQ.y*17.))))*step(.1,vQ.y)*step(vQ.y,.9)*step(.45,fract(vQ.y*17.));
 vec3 c=vec3(.86,.78,.60)*(1.-.55*l)*(shaft(vW,n)*3.2+vec3(1.,.62,.28)*.16);o=vec4(haze(c,vW),1);}`);
  const mag = M.geo(); {
    const r = M.rng(21), steel = [0.22, 0.24, 0.26, 0.6], rust = [0.26, 0.11, 0.05, 0.1];
    mag.tube([[-0.95, 0, 0], [-0.92, 0, 0], [-0.86, 0, 0], [0.86, 0, 0], [0.92, 0, 0], [0.95, 0, 0]], (t) => [0.0, 0.17, 0.23, 0.23, 0.17, 0.0][Math.round(t * 5)], 20, [0.34, 0.37, 0.40, 1]);
    const at = (x, a, k) => [x, cos(a) * k, sin(a) * k];
    for (let i = 0; i < 26; i++) { const e = i % 2 ? 1 : -1, a = r() * 6.28, x = e * (0.62 + r() * 0.3), L = 0.35 + r() * 0.55, out = v3.norm([e * (0.5 + r()), cos(a) * (0.3 + r()), sin(a) * (0.3 + r())]), b = at(x, a, 0.21), t = v3.add(b, v3.mul(out, L)), c = r() < 0.5 ? steel : rust; mag.tube([b, v3.add(b, v3.mul(out, L * 0.5)), t], (q) => 0.022 * (q > 0.99 ? 0.2 : 1), 5, c); if (r() < 0.7) mag.tube([v3.add(b, v3.mul(out, L * 0.0)), v3.add(b, v3.mul(out, 0.02))], 0.055, 6, c, true); }
    for (let i = 0; i < 5; i++) { const e = i % 2 ? 1 : -1, a = r() * 6.28, b = at(e * 0.8, a, 0.28), p = []; for (let k = 0; k < 14; k++) { const q = k / 13; p.push([b[0] + e * q * 0.5, b[1] + cos(a + q * 9) * 0.12 * (1 + q), b[2] + sin(a + q * 9) * 0.12 * (1 + q)]); } mag.tube(p, 0.010, 4, rust); }
  }
  const magM = mag.mesh();
  const magP = M.program('magnet', `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;uniform mat4 uModel;${shape}out vec3 vW,vN;out vec4 vC;void main(){vec4 w=uModel*vec4(aP,1.);vW=warp(w.xyz);vN=normalize(mat3(uModel)*aN);vC=aC;gl_Position=uVP*vec4(vW,1.);}`, shape + `in vec3 vW,vN;in vec4 vC;out vec4 o;void main(){vec3 n=normalize(vN),v=normalize(uCam-vW),r=reflect(-v,n);
 float a=atan(r.x,-r.z)/6.2831853*36.,b=r.y*7.;float win=smoothstep(.48,.30,abs(fract(a)-.5))*smoothstep(.48,.28,abs(fract(b+.5*mod(floor(a),2.))-.5));vec3 env=vec3(1.,.60,.25)*win*(.4+1.2*h21(floor(vec2(a,b))))+vec3(.06,.05,.03);
 vec3 c=vC.rgb*(shaft(vW,n)*3.+vec3(1.,.62,.28)*.25*sat(n.y*.5+.6))+env*vC.a*(.35+.6*pow(1.-sat(dot(n,v)),4.));o=vec4(haze(c,vW),1);}`);

  // --- shelving the visitor's words ---------------------------------------------------------
  const HOME = 44; let mine = [], own, pool, last = -1, lines = 1, wide = 1;
  const slotPos = (c) => { const a = (c.col / COLS) * 2 * PI, y = -(c.row + 0.5 * (((c.col % 2) + 2) % 2)) * VH; return { a, y }; };
  S.setup = (text) => {
    const L = M.rumen.wrap(text.toUpperCase(), M.target.w && M.target.w < M.target.h ? 7 : 12).slice(0, 5); lines = L.length; wide = max(...L.map((l) => l.length)); mine = []; let k = 0;
    L.forEach((ln, i) => [...ln].forEach((ch, j) => { if (ch !== ' ') mine.push({ ch, col: j - floor(ln.length / 2), row: HOME + i * 2, order: k++ }); }));
    own?.free(); own = M.letterSet(mine.map((g) => ({ ch: g.ch, m: m4.id(), c: [0.7, 0, 0, 0], g })), 'hi'); pool ||= M.letterPool('lo'); last = -1;
  };
  const DUR = (S.duration = 31);
  S.draw = (t, look) => {
    const centre = -(HOME + (lines - 1) + 0.25) * VH, fall = 21;
    const s = clamp(t / fall), y = mix(8, centre, 1 - (1 - s) ** 1.9 * (1 - 0.0)), end = smoother(0, 1, clamp((t - 14) / 9));
    const ang = (1 - end) * (M.calm ? 0.3 : t * 0.17 + 1.9), cr = mix(5.5, 12.2, end);
    const cam = [-sin(ang) * cr + look[0] * 2, y + mix(5, 0.3, end) + look[1], cos(ang) * cr];
    const pitch = mix(-0.95, 0, end) + look[1] * 0.25, ya = ang + look[0] * 0.5;
    const dir = [sin(ya) * cos(pitch), sin(pitch), -cos(ya) * cos(pitch)], roll = sin(t * 0.23) * 0.22 * (1 - end);
    const asp = M.target.w / M.target.h, fov = mix(1.15 * (asp < 1 ? 1.25 : 1), min(1.8, max(0.92 + 0.10 * max(0, lines - 3), 2 * Math.atan((wide * 1.42) / 26 / asp))), end), up = [sin(roll) * cos(ya), cos(roll), sin(roll) * sin(ya)];
    const vp = m4.mul(m4.persp(fov, asp, 0.15, 220), m4.view(cam, v3.add(cam, dir), up));
    Object.assign(M.globals, { uVP: vp, uCam: cam, uY: y, uWarm: end, uBend: [sin(y * 0.02) * 1.6 * (1 - end), cos(y * 0.017) * 1.6 * (1 - end)] });
    M.begin(M.mix3([0.022, 0.026, 0.018], [0.66, 0.34, 0.085], 1 - end * 0.9).map((q) => q * 0.62));
    const base = floor((-y - mix(18, asp < 1 ? 34 : 17, end)) / VH);
    const taken = new Set(mine.map((g) => ((g.col + COLS) % COLS) + ':' + g.row));
    const lodge = (g) => smoother(0, 1, clamp((t - 18.2 - g.order * (4.2 / max(mine.length, 1))) / 2.2));
    const live = new Map(mine.map((g) => [((g.col + COLS) % COLS) + ':' + g.row, lodge(g)]));
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const row = base + r, k = c + ':' + row, h = Math.abs(sin(row * 127.1 + c * 311.7) * 43758.5453) % 1, m = taken.has(k); inst.set([c, row, m ? 1 : 0, m ? 0.15 + 1.5 * smooth(0.7, 1, live.get(k)) : h < 0.13 ? 0.03 : 1 - 0.55 * end], (r * COLS + c) * 4); }
    gl.bindBuffer(gl.ARRAY_BUFFER, instB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst);
    if (base !== last) {
      last = base; const list = [], abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ&?';
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const row = base + r, h = Math.abs(sin(row * 91.7 + c * 47.3) * 24634.6345) % 1; if (h > 0.085 || taken.has(c + ':' + row) || (row > HOME - 2 && row < HOME + lines * 2 + 1 && (c < 7 || c > COLS - 8))) continue;
        const a = ((c + (h * 60 % 1 - 0.5) * 0.4) / COLS) * 2 * PI, e = [sin(a), 0, -cos(a)], q = [cos(a), 0, sin(a)], k = 1.05, yy = -(row + 0.5 * (c % 2)) * VH - HALF * 0.87 + 0.53, rr = RAD + 0.12;
        list.push({ ch: abc[floor(h * 9973) % abc.length], m: new Float32Array([q[0] * k, 0, q[2] * k, 0, -e[0] * 0.1, k, -e[2] * 0.1, 0, -e[0] * k, 0, -e[2] * k, 0, e[0] * rr, yy, e[2] * rr, 1]), c: [0.02, h * 11, 1, 0] }); }
      pool.fill(list);
    }
    const n = mine.length, fwd = v3.norm(dir);
    for (const it of own.items) {
      const g = it.g, k = lodge(g), p = slotPos(g), a = g.order * 2.4 + t * 0.4, ah = 9 + (g.order / n) * 15 + sin(t * 0.6 + g.order), rr = 1.4 + 3.0 * ((g.order * 0.37) % 1);
      const c0 = v3.add(cam, v3.mul(fwd, ah)), X = [cos(ya), 0, sin(ya)], Y = v3.cross(X, v3.mul(fwd, -1)).map((q) => -q);
      const pos = v3.add(c0, v3.add(v3.mul(X, sin(a) * rr), v3.mul(Y, cos(a) * rr * 0.8)));
      const e = [sin(p.a), 0, -cos(p.a)], q = [cos(p.a), 0, sin(p.a)], hm = v3.add(v3.mul(e, RAD + 0.55 - 4 * k * (1 - k)), [0, p.y - 0.02, 0]);
      const rot = m4.mul(m4.ry(t * 0.8 + g.order), m4.rx(t * 0.6 + g.order * 2)), sc = mix(1.15, 1.95, k);
      const P = M.mix3(pos, hm, k); let x = v3.norm(M.mix3([rot[0], rot[1], rot[2]], q, k)), yv = M.mix3([rot[4], rot[5], rot[6]], [0, 1, 0], k); yv = v3.norm(v3.sub(yv, v3.mul(x, v3.dot(x, yv)))); const w = v3.cross(x, yv);
      it.m = new Float32Array([...v3.mul(x, sc), 0, ...v3.mul(yv, sc), 0, ...v3.mul(w, sc), 0, ...P, 1]); it.c[0] = mix(0.26, 0.40, k); it.c[1] = 0; it.c[2] = 0;
    }
    own.update();
    M.use(combP); gl.disable(gl.CULL_FACE); combM.draw(COLS * ROWS); gl.enable(gl.CULL_FACE);
    M.use(booksP); booksM.draw(COLS * ROWS);
    M.use(letterP); pool.draw(); own.draw();
    gl.disable(gl.CULL_FACE); gl.bindVertexArray(M.field.vao); M.use(leafP); gl.drawArraysInstanced(gl.TRIANGLES, 0, 24, 90); gl.enable(gl.CULL_FACE);
    const my = mix(8, centre, 1 - (1 - 10.5 / fall) ** 1.9) - 1, ma = 1.9 + 10.5 * 0.17;
    M.use(magP, { uModel: m4.mul(m4.tr(-sin(ma) * 1.2, my, cos(ma) * 1.2), m4.ry(t * 0.5), m4.rz(0.6 + sin(t * 0.4) * 0.3), m4.sc(1.5)) }); magM.draw();
    return { exp: 1.45, bloom: 0.045, vig: 0.85, fade: smooth(0, 1.0, t) * (1 - smooth(DUR - 1.2, DUR, t)) };
  };
})();
