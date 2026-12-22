// Everything that is a mesh but not a body: rope, grass, fire, dust, debris, embers.
(() => {
  const V = DB.V; let gl, P = {}, rope, grass, quad, dust, parts, logs;

  const ROPEVS = DB.COMMON + `
  layout(location=0) in vec2 aQ; uniform mat4 uVP; uniform vec3 uCam; uniform vec2 uRes; uniform float uTan; uniform sampler2D uPts; uniform float uN; out vec2 vQ; out float vA; out vec3 vP, vD;
  void main(){ float f=aQ.x*(uN-1.); int i=min(int(f),int(uN)-2); vec4 a=texelFetch(uPts,ivec2(i,0),0), b=texelFetch(uPts,ivec2(i+1,0),0); vec3 p=mix(a.xyz,b.xyz,f-float(i)), d=normalize(b.xyz-a.xyz+1e-6); vec3 v=uCam-p; float D=length(v); vec3 s=normalize(cross(d,v)); float px=D*uTan*2./uRes.y; float w=max(.0115,px*.80); vA=min(1.,.0115/w*1.6); vQ=vec2(mix(a.w,b.w,f-float(i)),aQ.y); vP=p; vD=d; gl_Position=uVP*vec4(p+s*aQ.y*w,1.); }`;
  const ROPEFS = DB.COMMON + `
  uniform vec3 uCam,uLamp,uLampD,uKeyD,uKeyC,uAmbU,uAmbD; uniform float uLampI,uOut; in vec2 vQ; in float vA; in vec3 vP, vD; out vec4 o;
  void main(){ float x=vQ.y; vec3 v=normalize(uCam-vP), s=normalize(cross(vD,v)), n=normalize(s*x+v*sqrt(max(1.-x*x,0.))); float tw=.5+.5*sin(vQ.x*170.+x*2.4); vec3 c=mix(vec3(.50,.10,.06),vec3(.86,.78,.60),smoothstep(.35,.65,.5+.5*sin(vQ.x*58.+x*2.)))*(.55+.6*tw); vec3 l=uLamp-vP; float d=length(l); l/=d; float cn=smoothstep(.72,.97,dot(-l,uLampD))*uLampI/(1.+d*d*.42); vec3 f=uFireP-vP; float fd=dot(f,f);
    vec3 r=c*(uKeyC*(max(dot(n,uKeyD),0.)+.25)+mix(uAmbD,uAmbU,.6)*2.+vec3(1.,.9,.74)*cn*14.*max(dot(n,l)+.3,0.)+vec3(1.,.42,.12)*uFire*uOut*4./(1.+fd*.5)+vec3(1.,.13,.045)*uHole*uOut*.8); o=vec4(r,vA); }`;

  const GRASSVS = DB.COMMON + DB.NOISE + `
  layout(location=0) in vec2 aQ; layout(location=1) in vec4 aI; layout(location=2) in vec4 aJ; uniform mat4 uVP; uniform vec4 uCaps[24]; uniform int uNCap; uniform vec3 uCam,uLamp,uLampD; uniform float uLampI,uTan; uniform vec2 uRes; out vec3 vC;
  float hill(vec2 p){ float r=length(p-vec2(0.,-8.)); float h=(n3h(vec3(p*.35,4.))-.5)*.10; if(r>12.) h+=(n3h(vec3(p*.05,4.))-.5)*2.2*smoothstep(12.,60.,r); if(r>22.) h+=(n3h(vec3(p*.013,1.))-.38)*30.*smoothstep(22.,190.,r); if(r>300.) h+=smoothstep(300.,900.,r)*(n3h(vec3(p*.0042,7.))*150.-26.); return h; }
  void main(){ vec3 b=vec3(aI.x,GY+hill(aI.xy),aI.y); float df=length(aI.xy-uFireP.xz); float H=aI.z*smoothstep(62.,26.,length(uCam-b))*mix(.42,1.,smoothstep(2.6,6.5,df+aJ.w))*smoothstep(.75,1.8,df+aJ.w*.5)*(.6+.8*n3(vec3(aI.xy*.22,3.))); float t=aQ.y; float gu=n3(vec3(aI.xy*.16-vec2(uTime*.75,uTime*.30),2.)); float gust=.12+.65*smoothstep(.35,.8,gu); vec2 bend=vec2(.95,.32)*gust*H*.9+vec2(cos(aI.w),sin(aI.w))*H*.42+vec2(sin(uTime*3.+aI.x*5.),cos(uTime*2.6+aI.y*5.))*.035*H;
    float sh=1.; vec2 push=vec2(0.); vec3 mid=b+vec3(0.,H*.5,0.); vec3 L=uFireP+vec3(0.,.3,0.)-mid; float ll=length(L); vec3 l=L/ll; for(int i=0;i<uNCap;i++){ vec4 a=uCaps[i*2],c=uCaps[i*2+1]; vec3 ba=c.xyz-a.xyz; float k=clamp(dot(b-a.xyz,ba)/max(dot(ba,ba),1e-4),0.,1.); vec3 q=a.xyz+ba*k; vec2 dv=b.xz-q.xz; float d=length(dv); float lowq=smoothstep(.55,.05,q.y-GY); push+=dv/max(d,.02)*smoothstep(.34,.04,d)*lowq*.30; if(dot(a.xyz-mid,l)>-.2&&ll>.5) sh=min(sh,capOcc(mid,l,a.xyz,c.xyz,a.w,6.)); }
    float flat_=clamp(length(push)*3.,0.,.85); H*=1.-flat_; bend+=push; vec3 p=b+vec3(bend.x*t*t,H*t*(1.-.22*t*gust),bend.y*t*t); vec3 v=uCam-b; float D=length(v); vec3 side=normalize(vec3(cos(aI.w+1.6),0.,sin(aI.w+1.6))); side=normalize(mix(side,normalize(cross(vec3(0,1,0),v)),.55)); float px=D*uTan*2./uRes.y; float w=max(.0065*(.7+aJ.x*.8),px*.55)*(1.-t*t*.92); p+=side*aQ.x*w; float cov=min(1.,.0065*2./max(px,.001));
    vec3 c=mix(vec3(.050,.055,.018),mix(vec3(.24,.19,.070),vec3(.14,.15,.045),aJ.y),t*.9+.1)*(.6+.8*aJ.z); float ao=.18+.82*t; vec3 toC=normalize(uCam-p); float back=pow(max(dot(-toC,l),0.),2.5); vec3 n=normalize(cross(side,vec3(bend.x,H,bend.y))); float lam=abs(dot(n,l));
    vC=c*vec3(1.,.42,.12)*uFire*8.5*(.25+.55*lam+2.1*back*t)*sh*ao/(1.+ll*ll*.55); vC+=c*vec3(.085,.130,.240)*ao*(1.+1.8*gust*t); vec3 h=vec3(0.,BOT,0.)-b; vC+=c*vec3(1.,.13,.045)*uHole*pow(max(normalize(h).y,0.),3.)*.26*ao*(.5+.8*t); vec3 lv=uLamp-p; float ld=length(lv); vC+=c*vec3(1.,.9,.74)*smoothstep(.72,.97,dot(-lv/ld,uLampD))*uLampI*20.*ao/(1.+ld*ld*.42);
    float far=smoothstep(34.,24.,length(aI.xy-vec2(0.,-8.))); gl_Position=(H<.02||far<=0.)?vec4(2.,2.,2.,1.):uVP*vec4(p,1.); }`;
  const GRASSFS = `in vec3 vC; out vec4 o; void main(){ o=vec4(vC,1.); }`;

  const FIREVS = DB.COMMON + `layout(location=0) in vec2 aQ; uniform mat4 uVP; uniform vec3 uCam; out vec2 vQ; void main(){ vec3 b=uFireP-vec3(0.,.42,0.); vec3 s=normalize(cross(vec3(0,1,0),uCam-b)); vec3 t=normalize(cross(uCam-b,s)); t=normalize(mix(vec3(0,1,0),t,.35)); vQ=aQ; gl_Position=uVP*vec4(b+s*aQ.x*.85+t*(aQ.y*.5+.5)*1.9,1.); }`;
  const FIREFS = DB.COMMON + DB.NOISE + `in vec2 vQ; out vec4 o; void main(){ vec2 q=vec2(vQ.x*.85,(vQ.y*.5+.5)*1.9); float y=q.y; float t=uTime; vec3 c=vec3(0.); for(int i=0;i<3;i++){ float k=float(i); float x=q.x+(k-1.)*.13; float w1=(n3(vec3(x*3.+k*9.,y*2.2-t*2.6,t*.9+k))-.5)*.55*smoothstep(.05,.9,y)+(n3(vec3(x*8.,y*5.-t*5.2,t*1.7+k*3.))-.5)*.20*smoothstep(.05,.5,y); x+=w1; float ht=(.95+.35*sin(t*1.9+k*2.1)+.35*n3(vec3(t*2.3,k,1.)))*(i==1?1.15:.72); float wd=.25*sqrt(clamp(1.-y/ht,0.,1.))*(.55+.75*smoothstep(0.,.22,y)); float f=smoothstep(wd,wd*.15,abs(x))*smoothstep(ht,ht*.35,y)*smoothstep(-.02,.10,y); float core=smoothstep(wd*.62,0.,abs(x))*smoothstep(ht*.62,.0,y); c+=vec3(1.,.27,.045)*f*1.15+vec3(1.,.66,.22)*core*f*2.1; } c+=vec3(1.,.20,.03)*exp(-dot(q-vec2(0.,.10),q-vec2(0.,.10))*22.)*1.6; o=vec4(c*uFire*1.8,0.); }`;

  // motes of dust in a box that wraps round the camera
  const DUSTVS = DB.COMMON + DB.NOISE + `layout(location=0) in vec4 aI; uniform mat4 uVP; uniform vec3 uCam,uLamp,uLampD; uniform float uLampI,uOut; uniform vec2 uRes; out float vA; out vec3 vC; void main(){ vec3 B=vec3(16.,14.,16.); vec3 p=aI.xyz*B; p+=vec3(sin(uTime*.31+aI.w*40.),uTime*(uOut>.5?.02:.10)+sin(uTime*.2+aI.w*9.)*.3,cos(uTime*.27+aI.w*60.))*.8; p=uCam+mod(p-uCam+B*.5,B)-B*.5; vec3 l=uLamp-p; float d=length(l); l/=d; float c=smoothstep(.72,.97,dot(-l,uLampD))*uLampI/(1.+d*d*.30); vec3 g=glowAt(p.y)*(uOut>.5?0.:.016); float D=length(p-uCam); vC=(vec3(1.,.9,.74)*c*3.2+g)*(.4+aI.w); vA=1.; vec4 q=uVP*vec4(p,1.); gl_Position=length(p.xz)>R-.6&&uOut<.5?vec4(2.):q; gl_PointSize=clamp(uRes.y*.0065*(.5+aI.w)/D*2.,1.2,uRes.y*.012); vC*=smoothstep(.3,1.2,D); }`;
  const DUSTFS = `in vec3 vC; in float vA; out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.) discard; o=vec4(vC*(1.-d)*(1.-d),0.); }`;

  // debris and floaters. kind: 0 heart 1 lead sort 2 gold leaf 3 marble 4 sherd 5 sand 6 ember 7 floating heart
  const PARTVS = DB.COMMON + `layout(location=0) in vec2 aQ; layout(location=1) in vec4 aP; layout(location=2) in vec4 aK; uniform mat4 uVP; uniform vec3 uCam; out vec2 vQ; out vec3 vN,vP; flat out int vK; flat out float vS; void main(){ int k=int(aK.x+.5); float a=aK.y, s=aP.w; vec3 X,Y; if(k==6||k==7){ vec3 f=normalize(uCam-aP.xyz); X=normalize(cross(vec3(0,1,0),f)); Y=cross(f,X); float c=cos(a),n=sin(a); vec3 x2=X*c+Y*n; Y=Y*c-X*n; X=x2; } else { vec3 ax=normalize(vec3(sin(aK.z*7.),cos(aK.z*3.),sin(aK.z*5.+1.))); vec3 u=normalize(cross(ax,vec3(.31,.7,.2))), w=cross(ax,u); X=u*cos(a)+w*sin(a); Y=k==1?ax*1.5:ax; } vec3 p=aP.xyz+(X*aQ.x+Y*aQ.y)*s; vQ=aQ; vN=normalize(cross(X,Y)); vP=p; vK=k; vS=aK.w; gl_Position=uVP*vec4(p,1.); }`;
  const PARTFS = DB.COMMON + DB.NOISE + `in vec2 vQ; in vec3 vN,vP; flat in int vK; flat in float vS; uniform vec3 uCam,uLamp,uLampD,uKeyD,uKeyC,uAmbU; uniform float uLampI; out vec4 o;
  float hrt(vec2 p){ p.x=abs(p.x); p.y=p.y*1.05+.55; if(p.y+p.x>1.) return sqrt(dot(p-vec2(.25,.75),p-vec2(.25,.75)))-.3536; return sqrt(min(dot(p-vec2(0.,1.),p-vec2(0.,1.)),dot(p-.5*max(p.x+p.y,0.),p-.5*max(p.x+p.y,0.))))*sign(p.x-p.y); }
  void main(){ vec2 q=vQ; if(vK==6){ float d=dot(q,q); if(d>1.)discard; o=vec4(vec3(1.,.36,.07)*exp(-d*3.5)*7.*vS,0.); return; } if(vK==7||vK==0){ float d=hrt(q*.72); if(d>0.)discard; vec3 c=vec3(1.,.06,.24)*(1.1+5.*exp(-d*d*260.)); o=vec4(c*vS,1.); return; }
    vec3 n=normalize(vN), v=normalize(uCam-vP); if(dot(n,v)<0.) n=-n; vec3 c; float sp=.04; if(vK==1){ vec2 a=abs(q); if(max(a.x,a.y)>.98) discard; c=vec3(.10,.105,.115); if(a.x<.55&&a.y<.36&&h21(floor(q*vec2(3.,4.)+vS*99.))>.42) c=vec3(.01); sp=.5; } else { float r=length(q)*(1.+.5*n3(vec3(q*2.3,vS*77.))); if(r>.98) discard; if(vK==2){ c=vec3(1.,.69,.26); sp=1.; } else if(vK==3){ c=vec3(.88,.85,.80); } else if(vK==4){ c=h21(vec2(vS,2.))>.5?vec3(.74,.32,.13):vec3(.03,.025,.022); sp=.12; } else { c=vec3(.85,.34,.14); } }
    vec3 l=uLamp-vP; float d=length(l); l/=d; float cn=smoothstep(.60,.97,dot(-l,uLampD))*uLampI/(1.+d*d*.42); vec3 h=normalize(l+v), hk=normalize(uKeyD+v); o=vec4(c*(uKeyC*max(dot(n,uKeyD),.15)+uAmbU*2.+vec3(1.,.9,.74)*cn*20.*max(dot(n,l),.12))+sp*c*(uKeyC*pow(max(dot(n,hk),0.),40.)*4.+vec3(1.,.9,.74)*cn*160.*pow(max(dot(n,h),0.),40.)),1.); }`;

  const SOLIDVS = DB.COMMON + `layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aC; uniform mat4 uVP; out vec3 vN,vP,vC; void main(){ vP=aP+vec3(uFireP.x,GY,uFireP.z); vN=aN; vC=aC; gl_Position=uVP*vec4(vP,1.); }`;
  const SOLIDFS = DB.COMMON + DB.NOISE + `in vec3 vN,vP,vC; uniform vec3 uAmbU; out vec4 o; void main(){ vec3 n=normalize(vN); vec3 f=uFireP-vP; float d=dot(f,f); float g=n3(vP*22.), g2=n3(vP*70.); vec3 c=vC*(.6+.7*g); vec3 r=c*(uAmbU*(.4+.6*n.y)+vec3(1.,.42,.12)*uFire*3.2*max(dot(n,normalize(f))+.15,0.)/(.35+d)); if(vC.r<.1){ float e=smoothstep(.52,.74,g*.7+g2*.35+.12*sin(uTime*1.6+g*9.))*smoothstep(.62,.12,length(vP.xz-uFireP.xz)); r+=vec3(1.,.17,.02)*e*uFire*5.; } o=vec4(r,1.); }`;

  DB.initOutside = () => {
    gl = DB.gl; P = { rope: DB.program(ROPEFS, ROPEVS, 'rope'), grass: DB.program(GRASSFS, GRASSVS, 'grass'), fire: DB.program(FIREFS, FIREVS, 'fire'), dust: DB.program(DUSTFS, DUSTVS, 'dust'), part: DB.program(PARTFS, PARTVS, 'part'), solid: DB.program(SOLIDFS, SOLIDVS, 'solid') };
    Object.assign(DB.render.P, P);
    quad = DB.mesh([[new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2]]);
    const NR = 220; const rq = new Float32Array(NR * 4); for (let i = 0; i < NR; i++) rq.set([i / (NR - 1), -1, i / (NR - 1), 1], i * 4); rope = DB.mesh([[rq, 2]]); rope.tex = DB.texture(64, 1, 'RGBA16F', { nearest: true });
    // RGBA16F cannot hold metres at this depth precisely enough, so upload full floats
    gl.deleteTexture(rope.tex.t); rope.tex = { t: gl.createTexture(), target: gl.TEXTURE_2D, w: 64, h: 1 }; gl.bindTexture(gl.TEXTURE_2D, rope.tex.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 64, 1); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    // grass, densest round the fire
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const NG = 40000, a = new Float32Array(NG * 4), b = new Float32Array(NG * 4); for (let i = 0; i < NG; i++) { const r = 32 * Math.pow(rnd(), .72), t = rnd() * 6.2832; a.set([Math.cos(t) * r, -8 + Math.sin(t) * r, .24 + .34 * rnd() * rnd() + r * .006, rnd() * 6.2832], i * 4); b.set([rnd(), rnd(), rnd(), rnd()], i * 4); }
    const gq = []; for (let i = 0; i < 4; i++) gq.push(-1, i / 4, 1, i / 4); gq.push(0, 1); grass = DB.mesh([[new Float32Array(gq), 2], [a, 4, 1], [b, 4, 1]]); grass.count = NG;
    const nd = 1500, d = new Float32Array(nd * 4); for (let i = 0; i < nd * 4; i++) d[i] = rnd(); dust = DB.mesh([[d, 4]]);
    // instanced particles with a dynamic buffer
    const MAXP = 420; parts = { max: MAXP, pos: new Float32Array(MAXP * 4), kind: new Float32Array(MAXP * 4), n: 0, vao: gl.createVertexArray(), b1: gl.createBuffer(), b2: gl.createBuffer() };
    gl.bindVertexArray(parts.vao); const qb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    [[parts.b1, 1, parts.pos], [parts.b2, 2, parts.kind]].forEach(([bf, i, arr]) => { gl.bindBuffer(gl.ARRAY_BUFFER, bf); gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(i, 1); }); gl.bindVertexArray(null);
    DB.parts = parts;
    // hearth: a ring of stones and crossed logs
    const pos = [], nor = [], col = []; const blob = (c, r, cl, ax, sg) => { const nu = 12, nv = 8, pt = (i, j) => { const t = j / nv * Math.PI, f = i / nu * 6.28318; let q = [Math.sin(t) * Math.cos(f), Math.cos(t), Math.sin(t) * Math.sin(f)]; const w = 1 + .16 * Math.sin(q[0] * 5 + sg) * Math.cos(q[2] * 4 + sg * 2); return [q[0] * r[0] * w, q[1] * r[1] * w, q[2] * r[2] * w]; }; const m = DB.M.euler(ax[0], ax[1], ax[2]); for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const A = pt(i, j), B = pt(i + 1, j), C = pt(i, j + 1), D = pt(i + 1, j + 1); for (const q of [A, B, C, B, D, C]) { const w = DB.M.rot(m, q), n = V.norm(DB.M.rot(m, [q[0] / r[0] ** 2, q[1] / r[1] ** 2, q[2] / r[2] ** 2])); pos.push(c[0] + w[0], c[1] + w[1], c[2] + w[2]); nor.push(...n); col.push(...cl); } } };
    for (let i = 0; i < 11; i++) { const t = i / 11 * 6.2832 + .2, s = .085 + .035 * rnd(); blob([Math.cos(t) * .62, .05, Math.sin(t) * .62], [s * 1.25, s, s], [.20, .17, .15], [rnd(), t, rnd() * .5], i); }
    for (let i = 0; i < 5; i++) { const t = i / 5 * 6.2832 + .5; blob([Math.cos(t) * .17, .15 + .02 * i, Math.sin(t) * .17], [.055, .34, .055], [.055, .035, .025], [Math.PI / 2 - .42, -t + Math.PI / 2, 0], i * 3); }
    logs = DB.mesh([[new Float32Array(pos), 3], [new Float32Array(nor), 3], [new Float32Array(col), 3]]);
  };

  DB.drawOutside = (S, U) => {
    if (S.zone === 2 || S.nearGround) { P.solid.use(U); logs.draw(); if (S.nearGround) { P.grass.use(U); grass.draw(grass.count, gl.TRIANGLE_STRIP); } }
    if (parts.n) { gl.bindBuffer(gl.ARRAY_BUFFER, parts.b1); gl.bufferSubData(gl.ARRAY_BUFFER, 0, parts.pos); gl.bindBuffer(gl.ARRAY_BUFFER, parts.b2); gl.bufferSubData(gl.ARRAY_BUFFER, 0, parts.kind); }
    gl.enable(gl.BLEND);
    if (S.rope) { gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.bindTexture(gl.TEXTURE_2D, rope.tex.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 64, 1, gl.RGBA, gl.FLOAT, S.rope); P.rope.use(U).set({ uPts: rope.tex, uN: 64 }); rope.draw(0, gl.TRIANGLE_STRIP); }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); // alpha 0 output adds, alpha 1 replaces
    if (parts.n) { gl.depthMask(!S.nearGround); P.part.use(U); gl.bindVertexArray(parts.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, parts.n); }
    gl.depthMask(false);
    if (S.zone === 2 || S.nearGround) { P.fire.use(U); quad.draw(0, gl.TRIANGLE_STRIP); }
    P.dust.use(U); dust.draw(0, gl.POINTS);
    gl.depthMask(true); gl.disable(gl.BLEND);
  };
})();
