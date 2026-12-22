// First stomach. A gullet that opens into a boarding house the shape of a barrel:
// beds on every wall, and in each bed one letter of something somebody wondered.
(() => {
  const { gl, v3, m4, clamp, mix, smooth, smoother } = M;
  const { sin, cos, PI, floor, max, min, abs } = Math;
  const R0 = 13, SLOTS = 28, DZ = 5.4, MOUTH = 70; // rings start MOUTH metres down
  const RINGS = 21;
  const R = (M.rumen = { SLOTS, DZ, MOUTH });

  // The barrel: radius along z, a slow bend, and the squeeze that travels down it.
  const shape = `
uniform float uZ,uDim,uHome;uniform vec2 uBend;
float radius(float z){float d=-z;float g=2.6+.35*sin(z*1.9)*smoothstep(${MOUTH}.,${MOUTH - 30}.,d);return mix(g,${R0}.,smoothstep(${MOUTH - 26}.,${MOUTH + 2}.,d));}
float squeeze(float z){return 1.-.075*pow(.5+.5*sin(z*.085+uTime*.55),4.);}
vec3 warp(vec3 p){float d=p.z-uZ;p.xy*=squeeze(p.z);p.xy+=uBend*d*d*.0019;return p;}
// lamps hang on the axis, one for every three rings
vec3 lampAt(float i){float h=smoothstep(14.,4.,abs(i*16.2-uHome));return vec3(sin(i*2.4)*.7*(1.-h),cos(i*1.7)*.7+h*6.5,-(${MOUTH + 3}.+i*${(DZ * 3).toFixed(1)}));}
float lampOn(float i){float a=step(0.,i);return a*(1.-smoothstep(0.,.6,uDim-1.-fract(i*.37)*1.5))*(.93+.07*sin(uTime*7.+i*9.)*sin(uTime*3.1+i));}
vec3 light(vec3 p,vec3 n,float wrap){float f=(-p.z-${MOUTH + 3}.)/${(DZ * 3).toFixed(1)},i0=floor(f);vec3 c=vec3(0);
 for(float k=-1.;k<=2.;k++){float i=i0+k;vec3 l=lampAt(i)-p;float d2=dot(l,l);float a=1./(1.+d2*.0105)-.075;c+=vec3(1.,.56,.23)*lampOn(i)*max(a,0.)*sat((dot(n,l)/sqrt(d2)+wrap)/(1.+wrap));}
 // light that travels with the sleepers-to-be
 vec3 l=vec3(0,-2.,uZ-9.)-p;float d2=dot(l,l);c+=vec3(1.,.62,.28)*.42/(1.+d2*.05)*sat((dot(n,l)/sqrt(d2)+wrap)/(1.+wrap))*(1.-smoothstep(1.,3.,uDim));
 return c*2.15;}
// shade under the beds: a soft rounded box around each footprint
float under(vec3 p){float d=-p.z;float s=atan(p.x,-p.y)/6.2831853*${SLOTS}.;vec2 q=abs(vec2(fract(s+.5)-.5,fract((d-${MOUTH}.)/${DZ.toFixed(2)})-.5))*vec2(2.92,${DZ.toFixed(2)});vec2 e=max(q-vec2(.75,1.55),0.);return mix(1.,mix(.16,1.,smoothstep(0.,.95,length(e))),smoothstep(${MOUTH - 1}.,${MOUTH}.,d));}
vec3 haze(vec3 c,vec3 p){float d=length(p-uCam);float t=1.-exp(-d*d*.00024-d*.0008);vec3 f=mix(vec3(.235,.074,.022),vec3(.010,.012,.022),smoothstep(1.,3.6,uDim));f*=.25+.75*smoothstep(${MOUTH - 45}.,${MOUTH + 10}.,-uCam.z+d*.6);return mix(c,f,t);}
`;
  const wallP = M.program('rumenwall', `layout(location=0) in vec2 aQ;${shape}out vec3 vW,vP,vN;
vec3 at(vec2 q){float z=uZ+6.-q.y*150.;float a=q.x*6.2831853;float r=radius(z);vec3 p=vec3(sin(a),-cos(a),0.);float b=n1(vec3(p.xy*2.2,z*.22))*.55+n1(vec3(p.xy*5.,z*.6))*.22-(abs(sin(a*4.+n1(vec3(z*.12))*2.))*1.0+abs(sin(a*13.+z*.2))*.22)*smoothstep(9.,5.,r);r+=b*min(r*.10,1.);p*=r;p.z=z;return p;}
void main(){vec3 p=at(aQ),a=at(aQ+vec2(.004,0.)),b=at(aQ+vec2(0.,.003));vP=p;vW=warp(p);vN=normalize(cross(warp(a)-vW,warp(b)-vW));gl_Position=uVP*vec4(vW,1.);}`, shape + `in vec3 vW,vP,vN;out vec4 o;
void main(){vec3 n=normalize(vN);if(dot(n,vec3(-vP.xy,0.))<0.)n=-n;float g=1.-smoothstep(${MOUTH - 30}.,${MOUTH}.,-vP.z);
 float k=n1(vP*vec3(3.,3.,3.)),m=n1(vP*9.);n=normalize(n+vec3(k,m,n1(vP*7.+4.))*mix(.25,.05,g));
 k*=mix(1.,.4,g);m*=mix(1.,.5,g);vec3 alb=mix(vec3(.105,.036,.030),vec3(.30,.060,.045),g)*(1.+.4*k);
 alb*=under(vP);vec3 c=alb*(light(vW,n,.45)+vec3(.035,.018,.016));
 vec3 v=normalize(uCam-vW),h=normalize(v+normalize(vec3(0,0,uZ-9.)-vW));c+=g*vec3(1.,.55,.35)*pow(sat(dot(n,h)),42.)*.30;
 o=vec4(haze(c,vW),1);}`);
  const q = [], qi = [], NU = 72, NV = 150;
  for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) q.push(i / NU, j / NV);
  for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + NU + 1; qi.push(a, b, a + 1, a + 1, b, b + 1); }
  const wallM = M.mesh({ attrs: { 0: [new Float32Array(q), 2] }, index: new Uint16Array(qi) });

  // papillae: the shag carpet of the place
  const pg = []; { const S = 3; for (let i = 0; i < S; i++) { const a = i / S, b = (i + 1) / S; pg.push(-1, a, 1, a, 1, b, -1, a, 1, b, -1, b); } }
  const papM = M.mesh({ attrs: { 0: [new Float32Array(pg), 2] }, count: pg.length / 2 });
  const PAP = 30000, PSPAN = 108;
  const papP = M.program('papillae', `layout(location=0) in vec2 aQ;${shape}out vec3 vC;
void main(){float i=float(gl_InstanceID);vec3 h=h31(i*1.713+.5);float z0=h.x*${PSPAN}.;float z=uZ+4.-mod(z0+uZ+4.,${PSPAN}.);float a=h.y*6.2831853;
 float d=-z,open=smoothstep(${MOUTH - 14}.,${MOUTH + 4}.,d);float s=(a/6.2831853)*${SLOTS}.;float ring=(d-${MOUTH}.)/${DZ.toFixed(2)};
 float inBed=smoothstep(.50,.40,abs(fract(s+.5)-.5))*smoothstep(.40,.34,abs(fract(ring)-.5));
 float r=radius(z);vec3 n=vec3(-sin(a),cos(a),0.),base=vec3(-n.xy*(r+.25),z);float L=(.8+1.0*h.z)*mix(1.,.36,inBed)*open,w=(.10+.09*h.x);
 float t=aQ.y;vec3 sd=normalize(vec3(cos(a),sin(a),0.)*cos(h.z*6.28)+vec3(0,0,1)*sin(h.z*6.28));
 float sw=sin(uTime*1.1+z*.35+a*2.+h.x*2.)*.35+.25;vec3 lean=cross(sd,n);vec3 p=base+n*L*t*(1.-.18*t*sw)+lean*L*sw*t*t+sd*aQ.x*w*(1.-t*t*.8)*(.7+.9*t*(1.-t)*2.);
 vec3 W=warp(p);vec3 N=normalize(n*.75+lean*(.5-.6*t)*sign(dot(lean,uCam-W))+sd*aQ.x*.5);
 vec3 alb=mix(vec3(.10,.034,.040),mix(vec3(.42,.14,.085),vec3(.34,.20,.085),h.z),t*t*.85+.10);
 vec3 c=alb*light(W,N,.7)*(.25+.75*t)+alb*t*.03;c*=mix(under(vec3(p.xy,p.z)),1.,t*t*.55);vC=haze(c,W);gl_Position=open<.05?vec4(2.,2.,2.,1.):uVP*vec4(W,1.);}`, `in vec3 vC;out vec4 o;void main(){o=vec4(vC,1);}`);

  // --- a bed -------------------------------------------------------------------------
  // local frame: x across, y toward the head, z out of the wall (up, for whoever lies here)
  const bed = M.geo(), iron = [0.62, 0.57, 0.48, 0], tick = [0.42, 0.46, 0.50, 1], linen = [0.46, 0.55, 0.62, 1];
  {
    const W = 0.93, T = 1.75, B = -1.75, leg = 0.62;
    for (const [y, h] of [[T, 1.95], [B, 1.25]]) {
      const arc = []; for (let i = 0; i <= 8; i++) { const a = PI - (i / 8) * PI; arc.push([cos(a) * W, y, h - 0.32 + sin(a) * 0.32]); }
      bed.tube([[-W, y, -0.25], [-W, y, h - 0.32], ...arc.slice(1, -1), [W, y, h - 0.32], [W, y, -0.25]], 0.042, 5, iron);
      for (const x of [-0.56, -0.19, 0.19, 0.56]) bed.tube([[x, y, leg], [x, y, h - 0.32 + 0.32 * Math.sqrt(1 - (x / W) ** 2)]], 0.024, 4, iron);
      bed.tube([[-W, y, leg], [W, y, leg]], 0.03, 4, iron); bed.sphere([0, y, h + 0.05], 0.065, 6, 4, [0.75, 0.52, 0.2, 0]);
    }
    for (const x of [-W, W]) bed.tube([[x, B, leg], [x, T, leg]], 0.035, 4, iron);
    bed.box([0, 0, leg + 0.13], [W - 0.03, 1.70, 0.12], tick);
    // pillow
    const n = 7, base = bed.P.length / 3, P = (u, v) => { const e = Math.sqrt(max(0, 1 - u ** 4)) * Math.sqrt(max(0, 1 - v ** 4)); return [u * 0.78, 1.28 + v * 0.36, leg + 0.25 + 0.20 * e]; };
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = (i / n) * 2 - 1, v = (j / n) * 2 - 1, a = P(u, v), dx = v3.sub(P(u + 0.05, v), P(u - 0.05, v)), dy = v3.sub(P(u, v + 0.05), P(u, v - 0.05)); bed.v(a, v3.norm(v3.add(v3.cross(dx, dy), [u * 0.001, v * 0.001, 0.001])), linen); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, b = a + n + 1; bed.I.push(a, a + 1, b, a + 1, b + 1, b); }
  }
  const inst = new Float32Array(SLOTS * RINGS * 4), instB = M.buffer(inst, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
  const bedM = bed.mesh({ 3: [instB, 4, { divisor: 1 }] });
  const frame = `layout(location=3) in vec4 aI;${shape}
// aI: ring, slot, occupied, tucked
mat3 rest(float slot,out vec3 n){float a=slot/${SLOTS}.*6.2831853;n=vec3(-sin(a),cos(a),0.);return mat3(vec3(cos(a),sin(a),0.),vec3(0,0,-1),n);}
vec3 place(vec3 l,out mat3 m){vec3 n;m=rest(aI.y,n);float z=-(${MOUTH}.+aI.x*${DZ.toFixed(2)}+${(DZ / 2).toFixed(2)});return vec3(-n.xy*${R0}.,z)+m*l;}
`;
  const bedP = M.program('beds', `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;` + frame + `out vec3 vW,vN,vC;
void main(){mat3 m;vec3 p=place(aP,m);vW=warp(p);vN=m*aN;vC=aC.rgb;if(aC.a<.5&&aC.b<.3)vC=aC.rgb;else if(aC.a<.5)vC*=.55+.6*h21(aI.xy*3.7);if(aC.a>.5&&abs(aP.z)<.80&&aN.z<.9)vC*=mix(1.,.55,step(.5,fract(aP.x*4.+aP.y*4.)));gl_Position=uVP*vec4(vW,1.);}`,
    shape + `in vec3 vW,vN,vC;out vec4 o;void main(){vec3 n=normalize(vN),v=normalize(uCam-vW);vec3 al=vC*(1.+.16*n1(vW*2.6)+.10*n1(vW*9.));if(al.b>al.r)al*=mix(1.,.72,step(.62,fract(dot(vW,vec3(3.1,3.3,.2)))));vec3 c=al*(light(vW,n,.25)+vec3(.03,.02,.02));c+=vC*pow(1.-sat(dot(n,v)),3.)*.10*(1.-smoothstep(1.,3.,uDim));o=vec4(haze(c,vW),1);}`);

  // the blanket: a grid that drapes over whoever is under it
  const bg = [], bi = [], BX = 12, BY = 12;
  for (let j = 0; j <= BY; j++) for (let i = 0; i <= BX; i++) bg.push((i / BX) * 2 - 1, j / BY);
  for (let j = 0; j < BY; j++) for (let i = 0; i < BX; i++) { const a = j * (BX + 1) + i, b = a + BX + 1; bi.push(a, a + 1, b, a + 1, b + 1, b); }
  const quiltM = M.mesh({ attrs: { 0: [new Float32Array(bg), 2], 3: [instB, 4, { divisor: 1 }] }, index: new Uint16Array(bi) });
  const quiltP = M.program('quilts', `layout(location=0) in vec2 aQ;` + frame + `out vec3 vW,vN;out vec2 vQ;flat out vec4 vI;
vec3 drape(vec2 q){float h=h21(aI.xy*7.3);float br=sin(uTime*(.9+.4*h)+h*40.)*.5+.5;float top=mix(-1.45,-.40,aI.w);float y=mix(-1.72,top,q.y);float x=q.x*1.42;
 float side=smoothstep(.90,1.05,abs(x));float hang=max(abs(x)-.94,0.);float X=sign(x)*min(abs(x),.95+hang*.18);
 float body=sqrt(max(1.-pow(min(abs(x)/.97,1.),5.),0.))*smoothstep(-1.7,-1.2,y);float bulge=aI.z*(.47+.055*br)*body*(.88+.12*sin(y*5.+h*9.));
 float fold=.045*n1(vec3(x*2.6,y*2.2,h*31.))+.02*sin(x*9.+y*3.+h*20.);
 return vec3(X+fold*.3,y,.92+bulge+fold*(1.-side)-hang*1.15+.03*sin(y*8.+h*7.)*side+smoothstep(.93,1.,q.y)*.05);}
void main(){vec3 a=drape(aQ),b=drape(aQ+vec2(.06,0.)),c=drape(aQ+vec2(0.,.05));mat3 m;vec3 p=place(a,m);vW=warp(p);vN=m*normalize(cross(b-a,c-a));vQ=vec2(aQ.x*1.42,mix(-1.72,mix(-1.45,-.40,aI.w),aQ.y));vI=vec4(aI.xy,aQ.y,0.);gl_Position=uVP*vec4(vW,1.);}`,
    shape + `in vec3 vW,vN;in vec2 vQ;flat in vec4 vI;out vec4 o;
vec3 cloth(float h){return h<.17?vec3(.44,.075,.055):h<.33?vec3(.07,.19,.20):h<.47?vec3(.50,.31,.075):h<.60?vec3(.12,.15,.29):h<.72?vec3(.46,.40,.29):h<.86?vec3(.16,.22,.10):vec3(.36,.15,.17);}
void main(){vec3 n=normalize(vN);float h=h21(vI.xy*5.1);vec2 q=vQ*vec2(2.1,2.1)+8.;vec2 i=floor(q),f=fract(q);float r=h21(i+vI.xy*3.1);
 vec3 c;if(h<.36){c=cloth(fract(r*3.+h));float d=step(f.x+f.y,1.);if(fract(r*7.)>.5)d=step(f.x,f.y);c=mix(c,cloth(fract(r*11.+.3)),d*step(.35,fract(r*5.)));} // patchwork
 else if(h<.68){c=cloth(fract(h*9.));c=mix(c,vec3(.62,.55,.42),step(.72,fract(vQ.y*2.4))*.75);}                                       // army stripe
 else{c=cloth(fract(h*13.));float a=step(.5,fract(vQ.x*1.6)),b=step(.5,fract(vQ.y*1.6));c*=.62+.36*a+.36*b;}                                  // gingham
 vec2 st=abs(f-.5);c*=1.-.35*smoothstep(.44,.5,max(st.x,st.y))*step(h,.36);
 float sheet=smoothstep(-.68,-.66,vQ.y);c=mix(c,vec3(.50,.58,.64),sheet);
 c*=1.+.12*n1(vW*24.);vec3 v=normalize(uCam-vW);if(dot(n,v)<0.)n=-n;
 vec3 l=light(vW,n,.35);vec3 col=c*(l+vec3(.035,.024,.028));col+=c*pow(1.-sat(dot(n,v)),2.5)*.16*(1.-smoothstep(1.,3.,uDim));col*=mix(.55,1.,smoothstep(1.42,.9,abs(vQ.x)));
 o=vec4(haze(col,vW),1);}`);

  // the sleepers
  R.letterFS = shape + `in vec3 vW,vN,vL;in vec4 vC;out vec4 o;void main(){vec3 n=normalize(vN),v=normalize(uCam-vW);float nv=sat(dot(n,v));vec3 alb=vec3(1.,.83,.56);
 vec3 c=alb*(light(vW,n,.55)*1.15+.03);float ed=pow(1.-nv,2.);c+=vec3(1.,.50,.22)*light(vW,-n,.9)*.10+alb*ed*.10*(1.-smoothstep(1.,3.,uDim));c+=vec3(1.,.55,.18)*vC.x*(.32+.5*nv+ed*.8);o=vec4(haze(c,vW),1);}`;
  const sleepP = M.program('sleepers', M.letterVS + shape + `void main(){vec3 p=aP;float br=sin(uTime*(.9+.4*vC.y)+aC.y*40.);p.z*=1.+.10*br*aC.w;p.xy*=1.+.012*br*aC.w;vec4 w=aM*vec4(p,1.);vW=warp(w.xyz);vN=normalize(mat3(aM)*aN);vL=aP;vC=aC;gl_Position=uVP*vec4(vW,1.);}`.replace('.4*vC.y', '.4*aC.y'), R.letterFS);

  // bulbs on their wires
  const bulbG = M.geo(); bulbG.sphere([0, 0, 0], 0.34, 12, 8, [1, 0, 0, 0]); bulbG.tube([[0, 0.3, 0], [0, 0.75, 0]], 0.13, 8, [0, 0, 0, 0]);
  { const s = 16, base = bulbG.P.length / 3; for (const [y, r] of [[0.72, 0.12], [0.62, 0.55], [0.30, 1.25], [0.24, 1.25]]) for (let i = 0; i < s; i++) { const a = (i / s) * 2 * PI; bulbG.v([cos(a) * r, y, sin(a) * r], v3.norm([cos(a) * 0.6, 0.8, sin(a) * 0.6]), [0, 1, 0, 0]); } for (let j = 0; j < 3; j++) for (let i = 0; i < s; i++) { const a = base + j * s + i, b = base + j * s + ((i + 1) % s); bulbG.I.push(a, b, b + s, a, b + s, a + s); } }
  bulbG.tube([[0, 0.7, 0], [0, 17, 0]], 0.028, 4, [0, 0, 0, 0]);
  const bulbM = bulbG.mesh();
  const bulbP = M.program('bulbs', `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;${shape}uniform float uFirst;out vec3 vW,vN,vL;out vec4 vC;out float vOn;
void main(){float i=uFirst+float(gl_InstanceID);vec3 l=lampAt(i);float a=.12*sin(uTime*.8+i*2.);vec3 p=aP;p.xy=rot(a)*p.xy;vL=aP;vW=warp(p+l);vN=aN;vC=aC;vOn=lampOn(i)*step(0.,i);gl_Position=i<0.||abs(i*16.2-uHome)<17.?vec4(2.,2.,2.,1.):uVP*vec4(vW,1.);}`,
    shape + `in vec3 vW,vN,vL;in vec4 vC;in float vOn;out vec4 o;void main(){vec3 n=normalize(vN),v=normalize(uCam-vW);vec3 c;if(vC.x>.5)c=vec3(1.,.66,.30)*(.05+vOn*7.);
 else if(vC.y>.5){bool in_=dot(n,v)<0.||vW.y>uCam.y+.2;c=in_&&vL.y>.2?vec3(.95,.85,.68)*(.03+vOn*1.4)*smoothstep(1.7,.2,length(vL.xz)):vec3(.045,.12,.10)*(light(vW,n,.5)+.1);}else c=vec3(.03,.02,.02);o=vec4(haze(c,vW),1);}`);
  // steam
  const steamP = M.program('steam', `${shape}out vec2 vQ;out float vA;uniform vec2 uAsp;void main(){float i=float(gl_InstanceID);vec3 h=h31(i*3.3+2.);float z=uZ-4.-mod(h.x*90.-uZ*.8+uTime*(1.+h.y),90.);float a=h.y*6.28+uTime*.05;vec3 p=warp(vec3(sin(a)*h.z*9.,-cos(a)*h.z*9.,z));vec4 q=uVP*vec4(p,1.);vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;float near=smoothstep(3.,14.,q.w);q.xy+=k*uAsp*(4.+5.*h.x);vQ=k;vA=near*smoothstep(90.,55.,q.w)*(1.-smoothstep(1.,3.,uDim))*smoothstep(${MOUTH}.,${MOUTH + 14}.,-z);gl_Position=q;}`,
    `in vec2 vQ;in float vA;out vec4 o;void main(){float d=dot(vQ,vQ);if(d>1.)discard;o=vec4(vec3(1.,.50,.22)*.016*vA*(1.-d)*(1.-d),1);}`);

  // --- who is staying tonight ---------------------------------------------------------
  const REGISTER = ['do fish get thirsty', 'who named the colour red', 'where do odd socks go', 'is the moon ever lonely', 'what did i come in here for', 'do trees mind', 'how does soap work', 'what is under the sea floor', 'who was the last person to know everything',
    'why do i like that smell', 'do bees know it is tuesday', 'how old is this water', 'what was my first dream', 'is a hole a thing', 'why does toast land face down', 'can a whale be shy', 'who invented the chair', 'how much does a cloud weigh',
    'what do moths want', 'did anyone hear that', 'why is the kettle quiet then loud', 'when is a pond a lake', 'do snails sleep', 'whose coat is this', 'why do we wave at trains', 'is it rude to outlive a dog', 'what is the oldest joke', 'does the sea remember rivers', 'how far down does the garden go', 'who taught birds', 'why are goodbyes at the door', 'am i left handed in mirrors'].map((s) => s.toUpperCase());

  const wrap = (text, w) => { const L = []; let c = ''; for (const t of text.split(/\s+/).filter(Boolean)) { if (c && (c + ' ' + t).length > w) { L.push(c); c = t; } else c = c ? c + ' ' + t : t; } if (c) L.push(c); return L; };
  R.wrap = wrap;
  let rows = [], guests = [], pool, poolNear, own, lastBase = -1, endRing = 0;
  const HOME = 25; // the ring where the visitor's words go to bed
  const bedMatrix = (ring, slot, lift = 0.98, tilt = 0, s = 1.52) => { const a = (slot / SLOTS) * 2 * PI, n = [-sin(a), cos(a), 0], r = [cos(a), sin(a), 0], z = -(MOUTH + ring * DZ + DZ / 2) - 0.16; return new Float32Array([r[0] * s, r[1] * s, 0, 0, 0, 0, -s, 0, n[0] * s, n[1] * s, 0, 0, -n[0] * R0 + n[0] * lift, -n[1] * R0 + n[1] * lift, z, 1]); };
  R.setup = (text) => {
    const rnd = M.rng(text.length * 31 + text.charCodeAt(0)), reg = [...REGISTER].sort(() => rnd() - 0.5), mine = wrap(text.toUpperCase(), M.target.w && M.target.w < M.target.h ? 6 : 11).slice(0, 6);
    rows = []; guests = [];
    for (let k = 0, g = 0; k < HOME + RINGS + 6; k++) {
      const row = new Array(SLOTS).fill(' ');
      const m = k - HOME;
      if (m >= 0 && m < mine.length) { const L = [...mine[mine.length - 1 - m]], st = -Math.floor(L.length / 2); L.forEach((ch, i) => { const sl = st + i; row[(sl + SLOTS) % SLOTS] = ch; if (ch !== ' ') guests.push({ ch, ring: k, slot: sl + (L.length % 2 ? 0 : 0.0), order: guests.length, line: mine.length - 1 - m, col: i }); }); row.mine = true; }
      else { let t = reg[g++ % reg.length]; const off = m >= -2 && m < mine.length + 2 ? 9 : floor(rnd() * SLOTS); const parts = [...t].slice(0, SLOTS - 1); parts.forEach((ch, i) => { row[(off + i) % SLOTS] = ch; }); if (SLOTS - parts.length > 9) { const u = [...reg[(g + 11) % reg.length]].slice(0, SLOTS - parts.length - 3); u.forEach((ch, i) => { row[(off + parts.length + 2 + i) % SLOTS] = ch; }); } }
      if (!row.mine && m >= -3 && m < mine.length + 2) for (let q = -8; q <= 8; q++) row[(q + SLOTS) % SLOTS] = ' '; // no neighbours to misread
      rows.push(row);
    }
    guests.sort((a, b) => a.line - b.line || a.col - b.col).forEach((g, i) => { g.order = i; });
    R.mine = mine.length; R.wide = max(...mine.map((l) => l.length)); endRing = HOME + (mine.length - 1) / 2;
    pool ||= M.letterPool('lo'); poolNear ||= M.letterPool('mid');
    own?.free(); own = M.letterSet(guests.map((g) => ({ ch: g.ch, m: m4.id(), c: [0.6, rnd(), 0, 0], g })), 'hi'); lastBase = -1;
  };
  const DUR = (R.duration = 34);
  // t in seconds from the swallow
  R.draw = (t, look) => {
    const goal = MOUTH + endRing * DZ + DZ / 2 - 13.5 - max(0, R.mine - 3) * 2.5;
    const z = -(t < 6 ? 12 + t * t * 0.55 + t * 5 : mix(12 + 6 * 6 * 0.55 + 30, goal, smoother(0, 1, clamp((t - 6) / 20) ** 0.86)));
    const settle = smooth(20, 27, t), dim = t < 28.5 ? 0 : (t - 28.5) * 1.15 + 1;
    const spin = (1 - smoother(5, 25, t)) * (M.calm ? -0.6 : -5.2) * smooth(1, 8, t) + 0;
    const open = smooth(5, 9, t);
    const camR = mix(0.2, mix(3.2, 2.2, settle), open);
    const cam = [sin(spin) * camR + look[0] * 1.5, -cos(spin) * camR * (1 - 2 * settle) + settle * (1.4 + clamp((R.wide - (M.target.w < M.target.h ? 3 : 7)) * 1.5, 0, 6.5)) - look[1], z];
    const down = mix(0.04, mix(0.33, 0.82 + 0.035 * clamp((R.wide - 7) * 1.5, 0, 6.5), settle), open), up = [-sin(spin), cos(spin), 0];
    const dir = [-up[0] * down + look[0] * 0.5, -up[1] * down + look[1] * 0.4, -1];
    const asp = M.target.w / M.target.h, fov = mix(mix(1.5, 1.12, open), 0.98 * (asp < 1 ? 1.25 : 1), settle) * (asp < 1 ? 1.25 : 1);
    const vp = m4.mul(m4.persp(fov, asp, 0.12, 260), m4.view(cam, v3.add(cam, dir), up));
    const bend = [sin(z * 0.011 + 1) * 1.6 * (1 - settle), cos(z * 0.014) * 1.1 * (1 - settle)];
    Object.assign(M.globals, { uVP: vp, uCam: cam, uZ: z, uBend: bend, uDim: dim, uHome: endRing * DZ - 3 });
    const lit = smooth(MOUTH - 45, MOUTH + 10, -z + 60) * 0.75 + 0.25;
    M.begin(M.mix3([0.235, 0.074, 0.022], [0.010, 0.012, 0.022], smooth(1, 3.6, dim)).map((q) => q * lit));
    gl.disable(gl.CULL_FACE);
    // rooms booked in view
    const base = max(0, floor((-z - MOUTH) / DZ) - 1);
    if (base !== lastBase) {
      lastBase = base; const far = [], nearL = [];
      for (let r = 0; r < RINGS; r++) for (let s = 0; s < SLOTS; s++) {
        const k = base + r, row = rows[k], ch = row ? row[s] : ' ', o = (r * SLOTS + s) * 4;
        inst.set([k, s, ch === ' ' ? 0 : 1, ch === ' ' ? (M.hash?.(k * 31 + s) ?? 1) : 1], o);
        if (row && ch !== ' ' && !row.mine) (r < 4 ? nearL : far).push({ ch, m: bedMatrix(k, s), c: [0, (k * 0.377 + s * 0.619) % 1, 0, 1] });
      }
      pool.fill(far); poolNear.fill(nearL);
    }
    // the visitor's letters, falling, then finding their beds
    const lie = (g) => smoother(0, 1, clamp((t - 19.5 - g.order * (3.6 / max(guests.length, 1))) / 3.2));
    for (const it of own.items) {
      const g = it.g, k = lie(g), n = guests.length, a = g.order * 2.4 + t * 0.35, rr = 0.75 + 1.3 * open * (0.4 + 0.6 * ((g.order * 0.37) % 1)), ahead = mix(6, 5, open) + (g.order / n) * mix(12, 11, open) + 2 * sin(t * 0.5 + g.order);
      const nd = v3.norm(dir), fly = m4.mul(m4.tr(cam[0] + nd[0] * ahead * 0.8 + sin(a) * rr * (1 + open), cam[1] + nd[1] * ahead * 0.8 - cos(a) * rr * 1.2, z + nd[2] * ahead), m4.ry(t * 0.7 + g.order), m4.rx(t * 0.9 + g.order * 2), m4.sc(mix(0.62, 1.05, open)));
      const home = bedMatrix(g.ring, g.slot, 0.98 + 5 * (1 - k) * k);
      if (k <= 0) it.m = fly; else if (k >= 1) it.m = home; else { // blend positions, slerp-ish axes
        const m = new Float32Array(16); for (let i = 0; i < 16; i++) m[i] = mix(fly[i], home[i], k);
        const s = mix(mix(0.62, 1.05, open), 1.52, k); let x = v3.norm([m[0], m[1], m[2]]), y = [m[4], m[5], m[6]]; y = v3.norm(v3.sub(y, v3.mul(x, v3.dot(x, y)))); const w = v3.cross(x, y);
        m.set([x[0] * s, x[1] * s, x[2] * s, 0, y[0] * s, y[1] * s, y[2] * s, 0, w[0] * s, w[1] * s, w[2] * s, 0]); it.m = m;
      }
      it.c[0] = mix(0.34, 0.16, k); it.c[3] = k;
      const r = g.ring - base; if (r >= 0 && r < RINGS) { const s = (g.slot + SLOTS) % SLOTS; inst[(r * SLOTS + s) * 4 + 2] = smooth(0.75, 1, k); inst[(r * SLOTS + s) * 4 + 3] = smooth(0.8, 1, clamp((t - 21 - g.order * (3.6 / n)) / 3.0)); }
    }
    own.update();
    gl.bindBuffer(gl.ARRAY_BUFFER, instB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst);
    M.use(wallP); wallM.draw();
    const seen = z < -(MOUTH - 95);
    if (seen) {
      M.use(papP); papM.draw(PAP);
      gl.enable(gl.CULL_FACE); M.use(bedP); bedM.draw(SLOTS * RINGS); gl.disable(gl.CULL_FACE);
      M.use(quiltP); quiltM.draw(SLOTS * RINGS);
      const first = max(0, floor((-z - MOUTH) / (DZ * 3)) - 1);
      M.use(bulbP, { uFirst: first }); bulbM.draw(12);
    }
    gl.enable(gl.CULL_FACE); M.use(sleepP); own.draw(); if (seen) { pool.draw(); poolNear.draw(); }
    if (seen) { M.additive(true); gl.bindVertexArray(M.field.vao); M.use(steamP, { uAsp: [1 / asp, 1] }); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 60); M.additive(false); }
    return { exp: mix(1.38, 1.7, smooth(28, 32, t)), bloom: 0.05, vig: 0.9, fade: smooth(0, 1.2, t) * (1 - smooth(DUR - 1.4, DUR, t)) };
  };
})();
