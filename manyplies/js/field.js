// Outdoors: dusk, a field of alfalfa, and words written in it with lamps.
(() => {
  const { gl, v3, m4, clamp, mix, mix3, smooth } = M;
  const { sin, cos, PI, min, max, sqrt, abs, floor } = Math;
  const F = (M.field = {});

  // --- words in the field -------------------------------------------------------
  // A canvas laid flat on the ground. Plants whose spot is lit carry a lamp.
  // It slides sideways on tall screens, where the camera has to favour her head.
  const RECT = (F.rect = { x: -35, z: -103, w: 70, h: 61.25 });
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 896;
  const cx = cv.getContext('2d');
  const tex = M.canvasTex(cv, { single: true });
  const words = (F.words = { chars: [], caret: null, key: '' });
  const layout = (text) => {
    cx.font = `100px ${M.FONT}`;
    const T = M.target, asp = T.w / T.h || 1.78, reach = asp < 1 ? 92 : asp < 1.4 ? 50 : 40; // metres of field that fit across the near edge
    const tokens = text.split(/\s+/).filter(Boolean), W = min(960, reach * asp * 13.6), STR = 2.15, LEAD = 0.90;
    const width = (s) => cx.measureText(s).width / 100;
    const pack = (limit) => { const L = []; let c = ''; for (const w of tokens) { const t = c ? c + ' ' + w : w; if (c && width(t) > limit) { L.push(c); c = w; } else c = t; } L.push(c); return L; };
    let best = null;
    for (let n = 1; n <= 5; n++) {
      // the evenest way to break into n lines
      let lim = width(tokens.join(' ')) / n, lines = pack(lim); while (lines.length > n) lines = pack((lim *= 1.03));
      const size = min(W / max(...lines.map(width), 0.01), 780 / (lines.length * STR * LEAD), 200);
      if (!best || size > best.size * 1.02) best = { size, lines };
    }
    // then set it like a poster: short lines grow to meet the long ones
    let sizes = best.lines.map((l) => min(W / width(l), best.size * 1.4, 200)); const tall = sizes.reduce((q, z) => q + z * STR * LEAD, 0); if (tall > 780) sizes = sizes.map((z) => max(best.size * 0.94, z * (780 / tall)));
    const total = sizes.reduce((q, z) => q + z * STR * LEAD, 0), chars = []; let y = 436 - total / 2, end = null;
    best.lines.forEach((line, i) => {
      // far lines are drawn taller, to stand up to the perspective
      const size = sizes[i], n = best.lines.length, str = STR * (n > 1 ? mix(1.30, 0.84, i / (n - 1)) : 1); y += size * str * LEAD; const base = y - size * str * 0.10, x = 512 - (width(line) * size) / 2;
      [...line].forEach((ch, k, a) => { const q = width(a.slice(0, k).join('')), adv = width(a.slice(0, k + 1).join('')) - q; if (ch !== ' ') chars.push({ ch, x: x + (q + adv / 2) * size, y: base, size, str }); });
      end = { x: x + width(line) * size, y: base, size, str };
    });
    return { chars, end };
  };
  // where a character sits on the ground, and how tall its capitals are, in metres
  F.charPlace = (c) => ({ x: RECT.x + (c.x / 1024) * RECT.w, z: RECT.z + ((c.y - c.size * c.str * 0.35) / 896) * RECT.h, cap: ((c.size * 0.7) / 1024) * RECT.w });
  F.write = (text, now, { dim = 0, caret = false, instant = false } = {}) => {
    text = text.toLocaleUpperCase(); RECT.x = M.target.w < M.target.h ? -48 : -35; M.globals.uTextR = [RECT.x, RECT.z, 1 / RECT.w, 1 / RECT.h];
    const L = text.trim() ? layout(text) : { chars: [], end: null }, old = words.chars;
    let same = true;
    words.chars = L.chars.map((c, i) => { same = same && old[i] && old[i].ch === c.ch && !old[i].gone; return { ...c, born: instant ? -99 : same ? old[i].born : now, level: 0, gone: 0 }; });
    words.end = L.end; words.text = text; words.dim = dim; words.caret = caret; words.dirty = true; words.until = now + 1.6; words.edited = now;
  };
  F.updateWords = (now) => {
    const blink = words.caret && (now - words.edited < 0.5 || (now * 1.1) % 1 < 0.55) ? 1 : 0;
    if (!words.dirty && now > words.until && blink === words.blink && !words.dim) return;
    words.blink = blink; words.dirty = false;
    cx.globalCompositeOperation = 'source-over'; cx.fillStyle = '#000'; cx.fillRect(0, 0, 1024, 896);
    cx.textAlign = 'center'; cx.textBaseline = 'alphabetic';
    for (const c of words.chars) {
      const a = now - c.born, up = clamp(a / 0.22), over = 1 + 0.9 * Math.exp(-a * 5) * (a >= 0 ? 1 : 0);
      let l = (a < 0 ? 0 : up) * min(over * 0.52, 1) * (1 - c.gone);
      if (words.dim) l *= words.dim * (0.75 + 0.25 * sin(now * 1.3 - c.x * 0.006));
      c.level = l; if (l < 0.004) continue;
      const g = Math.round(255 * l); cx.fillStyle = `rgb(${g},${g},${g})`;
      cx.font = `${c.size}px ${M.FONT}`;
      cx.save(); cx.translate(c.x, c.y); cx.scale(1, c.str); M.drawChar(cx, c.ch, 0, 0, c.size); cx.restore();
    }
    if (words.caret && blink) {
      const e = words.end || { x: 505, y: 448 + 110, size: 150, str: 2.15 };
      cx.fillStyle = '#8a8a8a'; cx.fillRect(e.x + e.size * 0.08, e.y - e.size * 0.72 * e.str, max(e.size * 0.075, 5), e.size * 0.72 * e.str);
    }
    tex.update();
  };
  M.globals.uText = tex; M.globals.uTextR = [RECT.x, RECT.z, 1 / RECT.w, 1 / RECT.h];

  // --- hours --------------------------------------------------------------------
  const HOURS = {
    dusk: { sun: [-0.86, 0.27, 0.46], sunC: [1.42, 0.92, 0.60], zen: [0.004, 0.030, 0.050], hor: [0.030, 0.075, 0.105], belt: [0.300, 0.150, 0.118], glo: [0.80, 0.32, 0.09], gdir: [-0.66, 0, 0.75], star: 0.35, moon: 1, cloud: [0.50, 0.215, 0.135], fog: 0.00085, exp: 1.55 },
    night: { sun: [-0.35, 0.62, 0.55], sunC: [0.42, 0.55, 0.74], zen: [0.006, 0.016, 0.036], hor: [0.028, 0.055, 0.082], belt: [0.030, 0.060, 0.086], glo: [0.03, 0.05, 0.06], gdir: [-0.66, 0, 0.75], star: 1, moon: 1.2, cloud: [0.05, 0.075, 0.10], fog: 0.0011, exp: 1.5 },
    dawn: { sun: [0.40, 0.17, -0.90], sunC: [3.2, 1.75, 0.85], zen: [0.045, 0.125, 0.190], hor: [0.42, 0.30, 0.21], belt: [0.26, 0.27, 0.27], glo: [1.55, 0.72, 0.24], gdir: [0.40, 0, -0.90], star: 0, moon: 0, cloud: [1.0, 0.62, 0.42], fog: 0.0014, exp: 1.0 },
  };
  F.hour = (a, b = a, t = 0) => {
    const A = HOURS[a], B = HOURS[b], o = {};
    for (const k in A) o[k] = Array.isArray(A[k]) ? mix3(A[k], B[k], t) : mix(A[k], B[k], t);
    o.sun = v3.norm(o.sun); o.gdir = v3.norm(o.gdir);
    F.now = o;
    Object.assign(M.globals, { uSun: o.sun, uSunC: o.sunC, uZen: o.zen, uHor: o.hor, uBelt: o.belt, uGlo: o.glo, uGloDir: o.gdir, uFogB: o.fog });
  };

  // --- sky -----------------------------------------------------------------------
  const skyP = M.program('sky', `uniform mat4 uIVP;out vec3 vD;void main(){vec2 q=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;vec4 a=uIVP*vec4(q,1.,1.);vD=a.xyz/a.w-uCam;gl_Position=vec4(q,1.,1.);}`, M.env + `
in vec3 vD;out vec4 o;uniform vec3 uMoon,uCloudC;uniform float uStar,uMoonA,uBig;
void main(){vec3 d=normalize(vD);vec3 c=skyBase(d);
 if(d.y>-.02){
  // stars
  vec3 s=d*260.;vec3 i=floor(s);float h=h21(i.xy+i.z*17.3);if(h>.9965){vec3 f=fract(s)-.5;float tw=.6+.4*sin(uTime*(1.+h*3.)+h*900.);c+=vec3(.9,.95,1.)*exp(-dot(f,f)*38.)*uStar*tw*smoothstep(.05,.4,d.y)*(.3+fract(h*7919.)*1.6);}
  // moon, low and swollen
  float m=acos(clamp(dot(d,uMoon),-1.,1.))/uBig;if(uMoonA>0.){vec3 mx=normalize(cross(vec3(0,1,0),uMoon)),my=cross(uMoon,mx);vec2 q=vec2(dot(d,mx),dot(d,my))/sin(uBig);
   float disc=smoothstep(1.,.975,m);float sea=smoothstep(-.12,.35,fbm(vec3(q*2.2+4.,3.))+.18*n1(vec3(q*9.,1.)));vec3 mc=mix(vec3(1.,.74,.48),vec3(.62,.42,.30),sea*.85)*(1.15-.35*m*m);
   c=mix(c,mc*.62*uMoonA+c*.35,disc);c+=vec3(1.,.72,.5)*uMoonA*(.05*exp(-max(m-1.,0.)*1.3)+.02*exp(-max(m-1.,0.)*.25));}
  // long, thin cloud lit from under
  float y=max(d.y,.012);vec2 u=d.xz/(y+.10);vec3 q=vec3(u.x*1.1+uTime*.006,u.y*3.4,uTime*.004);float f=fbm(q+vec3(0,fbm(q*.6+9.)*1.6,0));
  float cl=smoothstep(.06,.46,f)*smoothstep(.02,.10,d.y)*smoothstep(.95,.35,d.y);float lit=smoothstep(.0,.5,f-fbm(q+vec3(-.25,.35,.1))*.6+.12);
  c=mix(c,mix(uZen*1.4+uHor*.35,uCloudC*(.55+.6*lit),lit*.8+.1),cl*.72);
  // hills
  float a=atan(d.x,-d.z);float r=.016+.020*n1(vec3(a*7.,3.,1.))+.010*n1(vec3(a*19.,1.,2.))+.004*n1(vec3(a*60.,4.,2.));float r2=.004+.013*n1(vec3(a*11.+30.,3.,1.))+.0035*n1(vec3(a*120.,9.,2.));
  if(d.y>.0)c=mix(c,mix(skyBase(vec3(d.x,.05,d.z)),uHor*.6,.55),smoothstep(r+.0012,r-.0012,d.y));if(d.y>.0)c=mix(c,mix(skyBase(vec3(d.x,.03,d.z)),uHor*.35,.70),smoothstep(r2+.0012,r2-.0012,d.y));
 }
 if(d.y<.0045)c=mix(skyBase(normalize(vec3(d.x,.015,d.z))),c,smoothstep(.0015,.0045,d.y));
 o=vec4(c,1);}`);

  // --- ground and alfalfa ---------------------------------------------------------
  // uVan: a pool of headlight. xy position, zw heading.
  const lightGLSL = `uniform vec4 uVan;uniform float uVanOn;
vec3 lamps(vec2 p,float soft){float g=words(p,soft)*1.1+words(p,6.5)*.55;vec2 r=p-uVan.xy;float f=dot(r,uVan.zw),s=dot(r,vec2(-uVan.w,uVan.z));
 float hd=smoothstep(0.,5.,f)*exp(-max(f,0.)*.055)*smoothstep(1.,.2,abs(s)/(1.2+f*.30));return LAMP*uLamp*g+vec3(1.,.85,.6)*hd*uVanOn*2.4;}
`;
  const groundP = M.program('ground', `out vec3 vW;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vec3 p=vec3(q*2600.+uCam.xz,0.).xzy;p.y=0.;vW=p;gl_Position=uVP*vec4(p,1.);}`, M.env + lightGLSL + `
in vec3 vW;out vec4 o;void main(){float L=length(vW-uCam);vec2 p=vW.xz;float n=n1(vec3(p*.05,1.)),m=n1(vec3(p*.6,4.)),k=n1(vec3(p*2.7,9.));
 float rows=n1(vec3(p.x*.011+p.y*.004,p.y*.035,5.));
 vec3 alb=mix(vec3(.030,.058,.034),vec3(.062,.092,.050),smoothstep(-.6,.6,n*.6+m*.4+rows*.6));alb=mix(alb,vec3(.105,.075,.135),smoothstep(.25,.8,rows+m*.35)*.55);
 alb*=mix(.40,1.,smoothstep(12.,130.,L))*(1.+.5*k*sat(40./L));
 vec3 c=alb*(uSunC*(.42*uSun.y+.16)*shade(vW+vec3(0,.6,0))+(uHor*.7+uZen*1.5+uBelt*.35)*.85);
 c+=(alb+.012)*lamps(p,4.)*1.1;o=vec4(fog(c,vW),1);}`);

  const leaflet = (g, base, dir, side, len, wid, up, fold, h, r) => {
    const n = v3.norm(v3.add(v3.cross(side, dir), [0, 0.5, 0])), tip = v3.add(base, v3.mul(dir, len)), m = v3.add(base, v3.add(v3.mul(dir, len * 0.56), [0, up, 0]));
    const a = g.v(base, n, [0, h, r, 0]), b = g.v(v3.add(m, v3.mul(side, wid)), v3.norm(v3.add(n, v3.mul(side, fold))), [0, h, r, 1]), c = g.v(tip, n, [0, h, r, 0]), d = g.v(v3.add(m, v3.mul(side, -wid)), v3.norm(v3.add(n, v3.mul(side, -fold))), [0, h, r, 1]);
    g.I.push(a, b, c, a, c, d);
  };
  const raceme = (g, c, R, H, k, r) => { // the flower head, or the lamp
    for (let i = 0; i < k; i++) { const t = (i + 0.5) / k, a = i * 2.4, rr = R * sqrt(sin(PI * (0.12 + t * 0.8))), d = [cos(a), 0.35, sin(a)], s = [-sin(a), 0, cos(a)], b = v3.add(c, [cos(a) * rr * 0.25, (t - 0.5) * H, sin(a) * rr * 0.25]); const n = v3.norm(d); const A = g.v(v3.add(b, v3.mul(s, -R * 0.34)), n, [1, 1, r, 0]), B = g.v(v3.add(b, v3.mul(s, R * 0.34)), n, [1, 1, r, 0]), C = g.v(v3.add(b, [d[0] * rr, R * 0.55, d[2] * rr]), n, [1, 1, r, 1]); g.I.push(A, B, C); }
  };
  const near = M.geo(), far = M.geo(), thin = M.geo(); { const r = M.rng(11);
    for (let s = 0; s < 4; s++) {
      const a = s * 1.7 + r(), lean = 0.10 + r() * 0.16, top = 0.66 + r() * 0.24, at = (t) => [cos(a) * (0.03 + lean * t * t), top * t, sin(a) * (0.03 + lean * t * t)];
      for (const q of [[0.006, 0, 0], [0, 0, 0.006]]) { const i = near.v(v3.sub(at(0), q), [0, 1, 0], [0, 0, 0.2, 0]); near.v(v3.add(at(0), q), [0, 1, 0], [0, 0, 0.2, 0]); near.v(at(0.97), [0, 1, 0], [0, 0.97, 0.4, 0]); near.I.push(i, i + 1, i + 2); }
      for (let l = 0; l < 6; l++) { const t = 0.26 + l * 0.125, b = at(t), la = a + l * 2.4 + r(), d = [cos(la), 0.35, sin(la)], stalk = v3.add(b, v3.mul(d, 0.05)); for (const o of [0, 1.05, -1.05]) { const e = v3.norm([cos(la + o), 0.25 - 0.35 * r(), sin(la + o)]), sd = v3.norm(v3.cross(e, [0, 1, 0])); leaflet(near, stalk, e, sd, 0.075 + r() * 0.03, 0.026, 0.012, 0.5, t, r()); } }
      raceme(near, v3.add(at(1), [0, 0.03, 0]), 0.036, 0.075, 13, r());
    }
    for (let l = 0; l < 8; l++) { const a = l * 2.4, t = 0.30 + (l / 8) * 0.5, d = v3.norm([cos(a), 0.45, sin(a)]), sd = v3.norm(v3.cross(d, [0, 1, 0])); leaflet(far, [cos(a) * 0.04, t * 0.8, sin(a) * 0.04], d, sd, 0.25, 0.085, 0.03, 0.5, t, r()); }
    raceme(far, [0.02, 0.76, 0.02], 0.085, 0.13, 6, 0.5);
    for (let l = 0; l < 4; l++) { const a = l * 1.7, t = 0.36 + (l / 4) * 0.42, d = v3.norm([cos(a), 0.5, sin(a)]), sd = v3.norm(v3.cross(d, [0, 1, 0])); leaflet(thin, [cos(a) * 0.03, t * 0.8, sin(a) * 0.03], d, sd, 0.32, 0.125, 0.03, 0.5, t, r()); }
    raceme(thin, [0.02, 0.76, 0.02], 0.105, 0.13, 4, 0.5);
  }
  const CH = 12, K = 35; let spots; {
    const r = M.rng(3), a = []; for (let i = 0; i < K * K; i++) a.push([((i % K) + r()) / K, (floor(i / K) + r()) / K]);
    for (let i = a.length - 1; i > 0; i--) { const j = floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } spots = new Float32Array(a.flat());
  }
  const nearM = near.mesh({ 3: [spots, 2, { divisor: 1 }] }), farM = far.mesh({ 3: [spots, 2, { divisor: 1 }] }), thinM = thin.mesh({ 3: [spots, 2, { divisor: 1 }] });
  // All lighting happens per vertex; the fragment stage only paints.
  const plantP = M.program('alfalfa', M.env + lightGLSL + `
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;layout(location=3) in vec2 aI;uniform vec2 uChunk;uniform float uGrow;uniform vec4 uPart;out vec3 vC;
void main(){vec2 b=uChunk+aI*${CH}.;float h=h21(b*3.1),h2=fract(h*57.),an=h*6.283,sc=(.78+.5*h2)*uGrow;vec3 p=aP;p.xz=rot(an)*p.xz;vec3 n=aN;n.xz=rot(an)*n.xz;
 float g=words(b,1.);float on=smoothstep(h*.35,h*.35+.22,g);float isF=step(.5,aC.x);
 float bare=step(.5,isF)*step(.46,fract(h*131.))*(1.-on);p*=sc;p.y*=1.+.18*on;if(bare>.5)p=vec3(0,.5*sc,0);if(isF>.5)p=mix(p,(p-vec3(0,.76*sc,0))*2.1+vec3(0,.84*sc,0),on*.75);
 float w1=n1(vec3(b*.045-vec2(uTime*.55,uTime*.2),uTime*.05)),w2=n1(vec3(b*.35-vec2(uTime*1.7,0.),uTime*.4));vec2 wind=vec2(.20,.08)*(w1+.35)*1.1+vec2(.05,.05)*w2;float k=aC.y*aC.y;p.xz+=wind*k*sc;p.y-=dot(wind,wind)*k*.8;
 // bow away from a muzzle or a passing lens: xz centre, z radius, w push
 vec2 aw=b-uPart.xy;float al=length(aw)+1e-4;float ps=uPart.w*smoothstep(uPart.z,0.,al)*k;p.xz+=aw/al*ps;p.y-=ps*.6;
 vec3 W=vec3(b.x,0.,b.y)+p;
 float sh=shade1(vec3(b.x,1.2,b.y)),nl=dot(n,uSun);vec3 V=normalize(uCam-W);
 vec3 leaf=mix(vec3(.050,.092,.046),vec3(.085,.128,.055),h2)*(1.+.30*w1);float ao=mix(.22,1.,aC.y*aC.y);
 vec3 pet=mix(vec3(.13,.085,.21),vec3(.22,.15,.30),h2);if(h2>.90)pet=vec3(.40,.37,.27);vec3 alb=mix(leaf,pet,isF);
 float trans=pow(sat(-dot(V,uSun)*.5+.5),3.)*1.4;
 vec3 c=alb*ao*(uSunC*sh*(sat(abs(nl)*.55+.18)+trans*.7)+(mix(uHor,uZen*1.4+uBelt*.35,n.y*.5+.5))*1.05);
 vec3 lp=lamps(b,3.5);c+=(alb*1.4+.010)*lp*(.35+.85*aC.y)*(isF>.5?1.:1.);
 if(isF>.5){float fl=.88+.12*sin(uTime*(2.+h*4.)+h*80.);c+=LAMP*uLamp*on*(1.5+2.2*g)*fl*mix(.7,1.4,aC.w)*mix(vec3(1.,.86,.7),vec3(1.,1.10,1.35),aC.w);
  float worm=step(.985,h2)*smoothstep(.55,1.,sin(uTime*.7+h*300.))*1.5;c+=vec3(.75,1.,.35)*worm*.8;}
 vC=fog(c,W);gl_Position=uVP*vec4(W,1.);}`, `in vec3 vC;out vec4 o;void main(){o=vec4(vC,1);}`);

  // --- drifting seeds of light, rising from lit letters -----------------------------
  const moteP = M.program('motes', M.env + `out vec3 vC;out vec2 vQ;uniform vec2 uAsp;uniform float uRise;
void main(){float i=float(gl_InstanceID);vec3 h=h31(i*1.37+3.);float T=6.+h.x*7.,t=uTime/T+h.y,c=floor(t);t=fract(t);vec3 r=h31(i*3.1+c*17.);
 vec2 b=uTextR.xy+r.xy/uTextR.zw;float g=smoothstep(.12,.4,words(b,1.));
 vec3 p=vec3(b.x,.8+t*(5.+9.*r.z)*uRise,b.y);p.xz+=vec2(sin(uTime*.5+i),cos(uTime*.4+i*1.7))*t*1.6+vec2(2.2,.8)*t*t*3.;
 vec4 q=uVP*vec4(p,1.);vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;float s=(.045+.05*r.y);q.xy+=k*s*uAsp*step(.5,g);vQ=k;vC=LAMP*uLamp*g*smoothstep(0.,.08,t)*pow(1.-t,1.5)*(1.4+sin(uTime*9.*h.z+i)*.6)*1.5;gl_Position=q;}`,
    `in vec3 vC;in vec2 vQ;out vec4 o;void main(){float d=dot(vQ,vQ);if(d>1.)discard;o=vec4(vC*(1.-d)*(1.-d),1);}`);

  // --- ground mist -------------------------------------------------------------------
  const mistP = M.program('mist', `uniform vec4 uM;out vec3 vW;out vec2 vQ;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vQ=q;vec3 p=vec3(uM.x+(q.x-.5)*uM.w,q.y*uM.y,uM.z);vW=p;gl_Position=uVP*vec4(p,1.);}`, M.env + `
in vec3 vW;in vec2 vQ;out vec4 o;uniform vec4 uM;uniform float uMistA;void main(){vec3 q=vec3(vW.x*.012+uTime*.02,vW.y*.075-uTime*.006,uM.z*.13);float n=fbm(q+vec3(0,0,uTime*.01))*.5+.5;
 float a=smoothstep(.42,.85,n+.28*(1.-vQ.y))*smoothstep(1.,.35,vQ.y)*smoothstep(0.,.02,vQ.y)*smoothstep(0.,.2,vQ.x)*smoothstep(1.,.8,vQ.x)*uMistA;
 vec3 c=skyBase(normalize(vec3(vW.x-uCam.x,8.,vW.z-uCam.z)))*1.15+uSunC*.035;c+=LAMP*uLamp*words(vW.xz,7.5)*.6;o=vec4(fog(c,vW)*a,a);}`);

  // --- things to be small next to her --------------------------------------------------
  const props = M.geo(), van = M.geo(); {
    const g = props, wood = [0.055, 0.045, 0.04, 0], LIT = (c) => [...c, 1];
    // telegraph poles along the road
    for (let i = 0; i < 16; i++) { const x = -330 + i * 44, z = -196 - i * 2.4; g.box([x, 4.6, z], [0.13, 4.6, 0.13], wood); g.box([x, 8.5, z], [0.09, 0.08, 1.1], wood); g.box([x, 7.8, z], [0.08, 0.07, 0.8], wood);
      if (i < 15) for (const o of [-1, 1, -0.6]) { const p = []; for (let k = 0; k <= 8; k++) { const t = k / 8; p.push([x + 44 * t, (abs(o) === 1 ? 8.6 : 7.9) - 1.3 * 4 * t * (1 - t), z - 2.4 * t + o]); } g.tube(p, 0.035, 3, wood); } }
    // a farm
    const farm = (x, z, s, a) => { const m = m4.mul(m4.tr(x, 0, z), m4.ry(a), m4.sc(s)), wall = [0.30, 0.10, 0.07, 0], roof = [0.05, 0.055, 0.065, 0], T = (p) => m4.pt(m, p);
      g.box([0, 2.4, 0], [6.5, 2.4, 4], wall, m); for (const q of [-1, 1]) g.quad(...(q > 0 ? [[-6.9, 4.5, 4.4], [6.9, 4.5, 4.4], [6.9, 8.2, 0], [-6.9, 8.2, 0]] : [[6.9, 4.5, -4.4], [-6.9, 4.5, -4.4], [-6.9, 8.2, 0], [6.9, 8.2, 0]]).map(T), roof);
      for (const q of [-1, 1]) { const a0 = T([6.5 * q, 4.8, 4 * q]), b0 = T([6.5 * q, 4.8, -4 * q]), c0 = T([6.5 * q, 8.1, 0]); const n = m4.dir(m, [q, 0, 0]); const i = g.v(a0, n, wall); g.v(b0, n, wall); g.v(c0, n, wall); g.I.push(i, i + 1, i + 2); }
      for (const wx of [-4.4, -1.5, 1.5, 4.4]) g.box([wx, 2.9, 4.05], [0.55, 0.75, 0.05], LIT(wx === 1.5 ? [0.02, 0.03, 0.05] : [1.5, 0.75, 0.25]), m); g.box([0, 1.1, 4.05], [0.6, 1.1, 0.06], [0.06, 0.05, 0.05, 0], m); };
    farm(-96, -214, 1.0, 0.25); farm(-128, -226, 1.35, -0.2); farm(150, -330, 1.2, 0.1); farm(118, -205, 0.9, -0.35);
    for (const [x, z, h] of [[-112, -222, 15], [138, -322, 14]]) { g.tube([[x, 0, z], [x, h, z]], 2.6, 12, [0.22, 0.23, 0.24, 0]); g.sphere([x, h, z], 2.6, 12, 6, [0.30, 0.31, 0.33, 0], [1, 0.75, 1]); }
    // poplars
    const r = M.rng(9), poplar = (x, z, h) => { const n = 9, s = 7, base = g.P.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i < s; i++) { const t = j / n, a = (i / s) * 6.283 + j * 0.4, w = h * 0.115 * sin(PI * min(1, 0.10 + t * 0.9)) ** 0.7 * (0.78 + r() * 0.45); g.v([x + cos(a) * w, h * (0.06 + t * 0.94) + r() * 0.5, z + sin(a) * w], v3.norm([cos(a), 0.3, sin(a)]), [0.022, 0.040, 0.026, 0]); } for (let j = 0; j < n; j++) for (let i = 0; i < s; i++) { const a = base + j * s + i, b = base + j * s + ((i + 1) % s); g.I.push(a, b + s, b, a, a + s, b + s); } };
    for (let i = 0; i < 9; i++) poplar(-150 - i * 7.2 + r() * 2, -232 - r() * 6, 15 + r() * 7);
    for (let i = 0; i < 13; i++) poplar(60 + i * 8.5 + r() * 2, -372 - r() * 8, 16 + r() * 8);
    for (let i = 0; i < 6; i++) poplar(136 + i * 6 + r() * 3, -214 - r() * 12, 12 + r() * 8);
    // the other bookmobile
    const b = van, cream = [0.62, 0.52, 0.36, 0], red = [0.40, 0.055, 0.04, 0], dark = [0.02, 0.02, 0.025, 0];
    b.box([-0.4, 1.75, 0], [3.1, 1.15, 1.15], cream); b.box([-0.4, 1.05, 0], [3.12, 0.38, 1.17], red); b.box([-0.4, 2.93, 0], [3.0, 0.08, 1.05], red); b.box([3.2, 1.25, 0], [0.6, 0.62, 1.05], red); b.box([2.72, 2.2, 0], [0.06, 0.5, 0.95], [0.10, 0.14, 0.17, 0]);
    for (const s of [-1, 1]) { b.box([-0.7, 2.05, 1.16 * s], [2.1, 0.55, 0.03], [1.5, 0.85, 0.35, 1]); for (let i = 0; i < 17; i++) b.box([-2.65 + i * 0.245, 1.9 + (i % 3) * 0.05, 1.19 * s], [0.085, 0.34, 0.02], [[0.3, 0.05, 0.04, 0], [0.05, 0.14, 0.10, 0], [0.25, 0.16, 0.05, 0]][i % 3]); b.box([3.82, 1.3, 0.72 * s], [0.05, 0.16, 0.16], [5, 4.2, 2.8, 1]); b.box([-3.52, 1.2, 0.9 * s], [0.04, 0.12, 0.12], [2.4, 0.12, 0.06, 1]); for (const x of [-2.2, 2.6]) b.tube([[x, 0.45, s * 1.0], [x, 0.45, s * 1.25]], 0.45, 12, dark, true); }
  }
  const propsM = props.mesh(), vanM = van.mesh();
  const propP = M.program('props', `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;uniform mat4 uModel;out vec3 vW,vN;out vec4 vC;void main(){vec4 w=uModel*vec4(aP,1.);vW=w.xyz;vN=mat3(uModel)*aN;vC=aC;gl_Position=uVP*w;}`, M.env + `
in vec3 vW,vN;in vec4 vC;out vec4 o;void main(){vec3 n=normalize(vN);if(vC.a>.5){o=vec4(fog(vC.rgb,vW),1);return;}
 vec3 c=vC.rgb*(uSunC*sat(dot(n,uSun)*.85+.12)*shade(vW+n*.5)+(uHor*.8+uZen*1.5+uBelt*.3));o=vec4(fog(c,vW),1);}`);

  // --- rooks circling her back ------------------------------------------------------------
  const wing = new Float32Array([0, 0, -0.5, 0, 0, 0.45, 1.5, 0, -0.15, 0, 0, -0.5, -1.5, 0, -0.15, 0, 0, 0.45]);
  const rookM = M.mesh({ attrs: { 0: [wing, 3] }, count: 6 });
  const rookP = M.program('rooks', `layout(location=0) in vec3 aP;uniform vec3 uC;out float vF;out vec3 vW;void main(){float i=float(gl_InstanceID);vec3 h=h31(i*7.7+1.);float t=uTime*(.10+.07*h.x)+h.y*40.;float R=26.+60.*h.z;
 vec3 p=uC+vec3(cos(t)*R,h.x*46.-8.+sin(t*2.3+i)*5.,sin(t)*R*.75);float a=-t;float fl=sin(uTime*(5.+3.*h.x)+i*2.)*.7*smoothstep(-.3,.4,sin(t*3.+i));vec3 q=aP;q.y=abs(q.x)*fl*.6;q*=1.15;q.xz=rot(a)*q.xz;vW=p+q;gl_Position=uVP*vec4(vW,1.);}`, M.env + `in vec3 vW;out vec4 o;void main(){o=vec4(fog(uHor*.16,vW),1);}`);

  // --- letters lifted out of the ground ------------------------------------------------------
  F.letterP = M.program('fieldletters', M.letterVS + M.letterMain, M.env + `in vec3 vW,vN,vL;in vec4 vC;out vec4 o;
void main(){vec3 n=normalize(vN),V=normalize(uCam-vW);float w=sat(dot(n,uSun)*.6+.4);vec3 alb=vec3(.93,.84,.68);float ed=pow(1.-sat(dot(n,V)),2.5);
 vec3 c=alb*(uSunC*w*.8+uHor*.8+uZen);c+=LAMP*vC.x*(.55+.9*sat(dot(n,V))+1.4*ed);c+=(uHor+uBelt)*ed*.8;o=vec4(fog(c,vW),1);}`);

  // --- shadow map ------------------------------------------------------------------------------
  const shT = M.tex(2048, 2048, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
  gl.bindTexture(gl.TEXTURE_2D, shT.tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  const shF = M.fbo(null, shT); M.globals.uSh = shT;
  const shadow = (m) => {
    const c = v3.add(M.cow.pos, [0, 52, 0]), dir = v3.mul(m4.dir(m.uModel, [1, 0, 0]), 0.22), at = v3.add(c, dir);
    const s = M.cow.scale * 1.72, vp = m4.mul(m4.ortho(s, s, 1, 1100), m4.view(v3.add(at, v3.mul(F.now.sun, 330)), at));
    gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, 2048, 2048); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.colorMask(false, false, false, false); M.globals.uVP = vp; M.cow.drawDepth(m); gl.colorMask(true, true, true, true);
    M.globals.uShVP = vp;
  };

  // --- drawing -----------------------------------------------------------------------------------
  // s: { cam, at, fov, roll, lamp, density, van, mist, rooks, letters, part, cow }
  F.draw = (s) => {
    const T = M.target, asp = T.w / T.h, H = F.now, m = M.cow.matrices();
    shadow(m);
    const view = m4.mul(m4.rz(s.roll || 0), m4.view(s.cam, s.at)), vp = m4.mul(m4.persp(s.fov, asp, s.near || 0.3, 3200), view);
    Object.assign(M.globals, { uVP: vp, uCam: s.cam, uLamp: s.lamp ?? 1, uVan: s.van ? [s.van[0], s.van[1], cos(s.van[2]), -sin(s.van[2])] : [0, 0, 1, 0], uVanOn: s.van ? 1 : 0, uPart: s.part || [0, 0, 1, 0] });
    M.begin(H.hor);
    if (s.cow !== false) M.cow.draw(m);
    if (s.props !== false) { M.use(propP, { uModel: m4.id() }); gl.disable(gl.CULL_FACE); propsM.draw(); if (s.van) { M.use(propP, { uModel: m4.mul(m4.tr(s.van[0], 0, s.van[1]), m4.ry(s.van[2]), m4.sc(1.25)) }); vanM.draw(); } gl.enable(gl.CULL_FACE); }
    if (s.letters) { M.use(F.letterP); s.letters.draw(); }
    // plants, chunk by chunk
    gl.disable(gl.CULL_FACE);
    M.use(plantP); const uc = plantP.loc.uChunk.l, ug = plantP.loc.uGrow.l;
    const hx = floor(s.cam[0] / CH), hz = floor(s.cam[2] / CH), R = s.reach || 15, list = []; let drawn = 0;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const x = (hx + i) * CH, z = (hz + j) * CH, c = [x + CH / 2, 0.5, z + CH / 2], d = v3.sub(c, s.cam), dist = v3.len(d);
      const q = [0, 1, 3].map((r) => vp[r] * c[0] + vp[r + 4] * c[1] + vp[r + 8] * c[2] + vp[r + 12]), pad = 9 * 2.6;
      if (q[2] < -9 || abs(q[0]) > q[2] + pad || abs(q[1]) > q[2] + pad * 1.4 || dist > R * CH) continue;
      list.push([dist, x, z]);
    }
    list.sort((a, b) => a[0] - b[0]);
    const dens = s.density ?? 1;
    for (const [dist, x, z] of list) {
      const f = min(1, clamp((74 / dist) ** 2.2, 0.05, 1) * dens);
      gl.uniform2f(uc, x, z); gl.uniform1f(ug, min(1 / sqrt(f), 2.7));
      const n = floor(K * K * f); drawn += n;
      (dist < (s.lod || 15) ? nearM : dist < 46 ? farM : thinM).draw(n);
    }
    F.stats = { chunks: list.length, plants: drawn };
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.CULL_FACE); M.use(groundP); gl.bindVertexArray(null); gl.bindVertexArray(F.vao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    M.use(rookP, { uC: v3.add(M.cow.pos, [0, 96, 0]) }); if (s.rooks !== false) rookM.draw(26);
    // sky last, behind everything
    gl.depthMask(false); M.use(skyP, { uIVP: m4.inv(vp), uMoon: F.moon, uCloudC: H.cloud, uStar: H.star, uMoonA: H.moon, uBig: s.moonBig || 0.062 }); M.tri();
    if (s.mist !== 0) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(F.vao); M.use(mistP); const lu = mistP.loc.uM.l; M.use(mistP, { uMistA: 0.62 * (s.mist ?? 1) }); for (const q of [[40, 26, -335, 700], [-30, 20, -292, 560], [60, 17, -246, 520], [-60, 14, -214, 480], [30, 10, -178, 420]]) { gl.uniform4fv(lu, q); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } }
    M.additive(true); gl.bindVertexArray(F.vao); M.use(moteP, { uAsp: [1 / asp, 1], uRise: s.rise || 1 }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.motes ?? 2600); M.additive(false);
    if (s.extra) s.extra(vp);
  };
  F.vao = gl.createVertexArray();
  F.moon = v3.norm([-0.16, 0.30, -0.95]);
})();
