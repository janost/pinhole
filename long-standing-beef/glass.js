/* The glass. The film is baked once into a solid block (x, y, time), and every frame a ray
   goes in through the polished cut or the side, bends, bounces off the walls and lands on
   whatever moment is in the way. */
const GLASS = (() => {
  const Z = 0.32;                       // rod length per film second, in rod radii
  const VERT = `#version 300 es
void main(){ vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.; gl_Position=vec4(p,0,1); }`;
  const HEAD = `#version 300 es
precision highp float; precision highp sampler3D;
#define Z ${Z.toFixed(3)}
`;
  const LIGHT = `const vec3 SUN=vec3(.62,.78,.08);`;

  const BAKE = HEAD + SCENE + `
uniform float uZ; uniform vec2 uN; layout(location=0) out vec4 o; layout(location=1) out vec4 oC;
void main(){ gFlood=true; vec2 p=gl_FragCoord.xy/uN.x*2.-1.; float t=mix(T0,T1,(uZ+.5)/uN.y); float d=scene(p,t)-.003; o=vec4((d+.05)/.255); oC=vec4(sqrt(gC),1); }`;

  /* Things that move fast are steep in the block, so the flat distances lie; look along time and fix them. */
  const SOLID = HEAD + `uniform sampler3D uVol; uniform float uZ; uniform vec2 uN; uniform float uDz; out vec4 o;
void main(){ vec2 p=gl_FragCoord.xy/uN.x; float m=texture(uVol,vec3(p,(uZ+.5)/uN.y)).r*.255-.05;
  if(m>0.) for(int k=1;k<=12;k++){ float h=float(k)*uDz; if(h>m) break; for(int j=-1;j<=1;j+=2){ float v=max(0.,texture(uVol,vec3(p,(uZ+.5+float(k*j))/uN.y)).r*.255-.05); m=min(m,sqrt(v*v+h*h)); } }
  o=vec4((m+.05)/.255); }`;

  /* Light through the rod on to the paper: forward-traced once per strip, stained by what it meets. */
  const CAUSTIC = HEAD + SCENE + LIGHT + `
uniform vec2 uN; uniform vec2 uX; out vec4 o;
void main(){ gPx=.03; vec2 uv=gl_FragCoord.xy/uN; float t=mix(T0,T1,uv.x), x=mix(uX.x,uX.y,uv.y);
  vec2 L=normalize(SUN.xy), P=vec2(L.y,-L.x); vec3 I=vec3(0); float w0=.022;
  const int N=72;
  for(int i=0;i<N;i++){ float h=(float(i)+.5)/float(N)*2.-1.; float c=sqrt(1.-h*h);
    vec2 a=L*c+P*h, d=refract(-L,a,1./1.5); float len=-2.*dot(a,d); vec2 b=a+d*len; vec2 e=refract(d,-b,1.5);
    if(dot(e,e)<.1||e.y>-.05) continue; float s=(-1.-b.y)/e.y; float xl=b.x+e.x*s; float k=(x-xl)/w0; if(abs(k)>3.) continue;
    vec3 T=vec3(1); const int M=16;
    for(int j=0;j<M;j++){ vec2 q=a+d*len*(float(j)+.5)/float(M); float D=scene(q,t); if(D<0.) T*=mix(vec3(1),min(gC*1.35+.03,1.),.80); }
    float F=.96*(1.-pow(1.-c,5.)); I+=T*F*exp(-.5*k*k); }
  I*=2./float(N)/(w0*2.5066)/L.y*.62;
  float hd=(x-L.x*(-1./L.y))*L.y; /* where it would have gone without the glass */
  vec3 T=vec3(1); float hc=clamp(hd,-.995,.995), c=sqrt(1.-hc*hc); const int M=22;
  for(int j=0;j<M;j++){ vec2 q=P*hc+L*c*(1.-2.*(float(j)+.5)/float(M)); float D=scene(q,t); if(D<0.) T*=mix(vec3(1),min(gC*1.5+.05,1.),.62); }
  float pen=mix(.03,.14,smoothstep(1.,-1.,hd)); I+=mix(T*.60,vec3(1),smoothstep(-pen,pen,abs(hd)-1.));
  o=vec4(I,1); }`;

  const TRACE = HEAD + SCENE + LIGHT + `
uniform sampler3D uVol, uCol; uniform sampler2D uCau; uniform vec2 uX;
uniform vec3 uCam; uniform mat3 uView; uniform vec2 uRes, uShift; uniform float uFoc;
uniform float uTc, uSig, uTau, uPiv; uniform vec3 uPaper; uniform int uSteps;
out vec4 o;
const vec3 ABS=vec3(.115,.034,.040);
vec3 gN; float gZs;
float vol(vec3 p){ return texture(uVol,vec3(p.xy*.5+.5,(p.z/Z+uTc-T0)/(T1-T0))).r*.255-.05; }
float planeZ(vec2 p){ return Z*(uSig*(p.x-uPiv)+uTau*p.y); }

vec3 paper(){ return uPaper; }
vec3 backdrop(vec3 rd){
  float side=smoothstep(-.35,.80,dot(rd,-uView[2]));
  vec3 c=paper()*mix(vec3(1.02),vec3(.80,.86,.92),smoothstep(.0,.62,rd.y));
  return c*mix(.12,1.,side);
}
float rect(vec2 q, vec2 b, float e){ vec2 d=smoothstep(b+e,b-e,abs(q)); return d.x*d.y; }
/* what the polish shows: a long softbox over the bench, a window behind you */
vec3 lamps(vec3 p, vec3 rd){
  vec3 c=vec3(0);
  if(rd.y>.02){ vec3 q=p+rd*(6.-p.y)/rd.y; c+=vec3(1.,.97,.92)*7.*rect(q.xz-vec2(3.4,-3.),vec2(.9,9.),.35)+vec3(.8,.9,1.)*2.2*rect(q.xz-vec2(-3.2,-4.),vec2(.35,8.),.25); }
  if(rd.z>.02){ vec3 q=p+rd*(9.-p.z)/rd.z; vec2 w=q.xy-vec2(-5.6,4.2); float g=rect(w,vec2(2.3,2.9),.10); g*=1.-rect(vec2(w.x,1.),vec2(.10,9.),.05); g*=1.-rect(vec2(w.y-.4,1.),vec2(.10,9.),.05); c+=vec3(.86,.95,1.)*2.4*g; }
  return c;
}
vec3 floorAt(vec3 q, float dist){
  vec3 c=paper(); float z0=gZs;
  float uc=(q.x-uX.x)/(uX.y-uX.x), t=q.z/Z+uTc;
  vec3 I=vec3(1);
  if(uc>0.&&uc<1.) I=texture(uCau,vec2((t-T0)/(T1-T0),uc)).rgb;
  vec2 L=normalize(SUN.xy); float h=(q.x+L.x/L.y)*L.y; h=clamp(h,-1.,1.);
  float edge=planeZ(vec2(L.y*h,-L.x*h)); float soft=.05+.02*abs(q.x);
  float in_=(1.-smoothstep(edge-soft,edge+soft,q.z))*smoothstep(z0-soft,z0+soft,q.z);
  I=mix(vec3(1),I,in_);
  float zc=(1.-smoothstep(planeZ(vec2(0,-1))-.25,planeZ(vec2(0,-1))+.30,q.z))*smoothstep(z0-.3,z0+.3,q.z);
  float ao=1.-.55*zc/(1.+q.x*q.x*2.2);
  vec3 lit=c*(.42*ao*vec3(.95,.98,1.03)+.66*I);
  float f=exp(-dist*.045);
  return mix(c*1.0,lit,f*smoothstep(26.,10.,length(q.xz)));
}
vec3 env(vec3 p, vec3 rd){
  if(rd.y<-.004){ float s=(-1.-p.y)/rd.y; vec3 q=p+rd*s; float d=length(q-uCam); return mix(backdrop(vec3(rd.x,.0,rd.z)),floorAt(q,d),smoothstep(34.,12.,d))*mix(.35,1.,smoothstep(-.35,.80,dot(normalize(vec3(rd.x,-.15,rd.z)),-uView[2]))); }
  return backdrop(rd);
}
float schlick(float c){ return .04+.96*pow(1.-clamp(c,0.,1.),5.); }

vec3 wall(vec3 p){ /* the side was pulled by hand */
  float w=sin(p.z*2.3+1.)*.5+sin(p.z*5.1+p.x*2.)*.3+sin(p.z*.7)*.8; float a=sin(p.z*1.3+atan(p.y,p.x)*3.);
  return normalize(vec3(p.xy+vec2(-p.y,p.x)*.010*a, .012*w)); }

float inside(vec3 p, vec3 d, vec3 n, out vec3 ne){ /* distance to the way out */
  float a=dot(d.xy,d.xy), b=dot(p.xy,d.xy), c=dot(p.xy,p.xy)-1.; float se=1e5;
  if(a>1e-6) se=(-b+sqrt(max(0.,b*b-a*c)))/a; ne=vec3(0);
  float dn=dot(n,d); if(dn>1e-5){ float s=(-dot(n,p)+n.z*Z*(-uSig*uPiv))/dn; if(s<se){ se=max(s,0.); ne=n; } }
  if(d.z<-1e-5){ float s=(gZs-p.z)/d.z; if(s<se){ se=max(s,0.); ne=vec3(0,0,-1); } }
  if(ne==vec3(0)){ vec3 q=p+d*se; ne=wall(q); }
  return se;
}

vec3 matte(vec3 p, vec3 rd, vec3 n){ /* coloured glass sunk in clear glass: no shine, only colour */
  const float h=.016; vec3 N=vec3(0); for(int i=0;i<4;i++){ vec3 e=vec3(((i+3)>>1)&1,(i>>1)&1,i&1)*2.-1.; N+=e*vol(p+e*h); } N=normalize(N+1e-5);
  vec3 q=p-N*.009, c=texture(uCol,vec3(q.xy*.5+.5,(q.z/Z+uTc-T0)/(T1-T0))).rgb; c*=c;
  float s=.04, sh=1.; for(int i=0;i<5;i++){ float v=vol(p+N*.012+SUN*s); sh=min(sh,.12+v*7./(s+.12)); s+=max(v*.9,.08); if(s>1.1) break; }
  sh=clamp(sh,0.,1.);
  float ao=clamp(vol(p+N*.09)/.09,0.,1.);
  float dif=clamp(dot(N,SUN)*.7+.3,0.,1.);
  float front=clamp(dot(N,-rd),0.,1.);
  vec3 sky=mix(vec3(.62,.60,.62),vec3(.98,1.,1.06),N.y*.5+.5)*(.35+.65*ao);
  vec3 L=sky*.62+vec3(1.10,1.02,.90)*dif*sh*.85+.10*front;
  return c*L + c*c*.16*(1.-front);
}

vec3 through(vec3 p, vec3 d, vec3 n, float milk, out float dep){
  vec3 att=vec3(1), acc=vec3(0), ne; int b=0; dep=0.; float se=inside(p,d,n,ne), s=.004, tot=0.;
  for(int i=0;i<uSteps;i++){
    if(tot+s>(milk>0.?2.4:15.)) break; /* nothing further in would show through the milk */
    vec3 q=p+d*s; float v=vol(q);
    if(v<.003&&s<se){ if(b==0) dep=s; att*=exp(-ABS*s); vec3 m=matte(q,d,n); float far=exp(-(tot+s)*.035); m=mix(paper()*vec3(.34,.56,.66),m,far)*att; return acc+mix(paper()*vec3(.88,.97,1.),m,1.-milk*(1.-exp(-(tot+s)*1.9))*.90); }
    s+=max(v*.93,.008);
    if(s>=se){
      att*=exp(-ABS*se); tot+=se; vec3 x=p+d*se; vec3 r=refract(d,-ne,1.5);
      if(dot(r,r)<.1){ if(b>=4) break; b++; d=reflect(d,-ne); vec3 nn=abs(ne.z)>.9||ne==n?ne:vec3(normalize(x.xy),0); p=x-nn*.002; d=normalize(d); se=inside(p,d,n,ne); s=.004; continue; }
      float F=schlick(dot(r,ne)); acc+=att*(1.-F)*(env(x+ne*.002,r)+lamps(x,r)*.6); att*=F; acc+=att*paper()*.4; return mix(acc,paper()*vec3(.88,.97,1.),milk*(1.-exp(-tot*1.2))*.6);
    }
  }
  return acc+mix(att*paper()*vec3(.34,.54,.64),paper()*vec3(.88,.97,1.),milk*.90);
}

void main(){
  vec2 uv=(gl_FragCoord.xy-.5*uRes)/uRes.y*2.-uShift;
  vec3 rd=normalize(uView*vec3(uv,-uFoc)), ro=uCam; float pix=2./uRes.y/uFoc;
  gZs=(T0-uTc)*Z+.3;
  vec3 n=normalize(vec3(-Z*uSig,-Z*uTau,1.)); float off=n.z*Z*(-uSig*uPiv);
  /* solid = cylinder, cut, far end */
  float a=dot(rd.xy,rd.xy), b=dot(ro.xy,rd.xy), c=dot(ro.xy,ro.xy)-1., disc=b*b-a*c; float s0=-1e5,s1=1e5; int k=0;
  bool hit=disc>0.&&a>1e-7;
  if(hit){ disc=sqrt(disc); s0=(-b-disc)/a; s1=(-b+disc)/a;
    float dn=dot(n,rd), sn=(off-dot(n,ro))/dn; if(dn<0.){ if(sn>s0){ s0=sn; k=1; } } else s1=min(s1,sn);
    float se=(gZs-ro.z)/rd.z; if(rd.z>0.){ if(se>s0){ s0=se; k=2; } } else s1=min(s1,se);
    hit=s1>s0&&s0>0.; }
  vec3 col; float depth;
  if(!hit){ col=env(ro,rd); depth=rd.y<-.004?min(60.,(-1.-ro.y)/rd.y):60.; }
  else {
    vec3 p=ro+rd*s0, N=k==0?wall(p):k==1?n:vec3(0,0,-1); depth=s0;
    float r=length(p.xy); vec3 Ns=N; float bev=0.;
    if(k==1){ bev=smoothstep(.968,.982,r); Ns=normalize(mix(n,normalize(vec3(p.xy/r,.35)),bev*.75)); }
    else if(k==0){ float g=planeZ(p.xy)-p.z; bev=smoothstep(.030,.012,g); Ns=normalize(mix(N,n,bev*.55)); }
    float ci=clamp(dot(-rd,Ns),0.,1.), F=schlick(ci);
    vec3 rf=reflect(rd,Ns); vec3 spec=lamps(p,rf)+env(p+Ns*.01,rf)*.55;
    vec3 body; float A=0.; vec3 flat_=vec3(0);
    if(k==1){ gPx=s0*pix/max(dot(n,-rd),.25)*1.1; float d=scene(p.xy,p.z/Z+uTc); A=clamp(.5-d/gPx,0.,1.); flat_=gC*(.90+.16*dot(n,normalize(vec3(-.2,.5,.8)))+.05*p.y); }
    if(A<.995){ vec3 d=refract(rd,Ns,1./1.5); float dep; body=through(p-N*.003,d,n,k==1?1.:0.,dep); if(k==1||dep>0.) depth=s0+dep; body=mix(body,flat_,A); depth=mix(depth,s0,A); } else body=flat_;
    /* the edge of the cut is left ground, not polished */
    body=mix(body,paper()*(.62+.42*clamp(dot(Ns,normalize(vec3(.3,.8,.5))),0.,1.)),bev*.80);
    col=body*(1.-F)+spec*F;
  }
  o=vec4(max(col,0.),depth);
}`;

  const DOWN = HEAD + `uniform sampler2D uA; uniform vec2 uD; uniform float uCut; out vec4 o;
void main(){ vec2 u=gl_FragCoord.xy*uD; vec3 c=vec3(0); float w=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float k=(x==0?2.:1.)*(y==0?2.:1.); c+=k*min(texture(uA,u+vec2(x,y)*uD*.75).rgb,vec3(12.)); w+=k; } c/=w; o=vec4(uCut>0.?max(c-uCut,0.):c,1); }`;

  const POST = HEAD + `uniform sampler2D uA,uB1,uB2,uB3; uniform vec2 uPxl; uniform float uFocus,uAp,uTime,uFade; uniform vec3 uFadeC; out vec4 o;
float coc(float z){ return clamp(abs(1./uFocus-1./z)*uAp,0.,1.); }
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 tone(vec3 x){ x*=1.09; vec3 a=x*(1.+x*.10); a=a/(1.+max(a-.72,0.)*.62); return a; }
void main(){ vec2 u=gl_FragCoord.xy*uPxl; vec4 C=texture(uA,u); float R=.014, c0=coc(C.a); vec3 s=C.rgb; float w=1.;
  float ang=h12(gl_FragCoord.xy)*6.283; float asp=uPxl.x/uPxl.y;
  if(uAp>0.) if(c0>.05) for(int i=1;i<17;i++){ float r=sqrt(float(i)/17.); ang+=2.39996; vec2 d=vec2(cos(ang)*asp,sin(ang))*r*R; vec4 q=texture(uA,u+d*max(c0,.0)); float cq=coc(q.a); float k=smoothstep(r-.25,r+.05,max(cq,.0)/max(c0,.04))*step(.06,c0); s+=min(q.rgb,vec3(6.))*k; w+=k; }
  s/=w; s+=texture(uB1,u).rgb*.10+texture(uB2,u).rgb*.10+texture(uB3,u).rgb*.12;
  s=tone(s); vec2 v=u-.5; s*=1.-dot(v,v)*.24; s=mix(s,uFadeC,uFade);
  s=pow(clamp(s,0.,1.),vec3(1./2.2)); s+=(h12(gl_FragCoord.xy+fract(uTime)*97.)-.5)*.014; o=vec4(s,dot(s,vec3(.3,.59,.11))); }`;

  const FXAA = HEAD + `uniform sampler2D uA; uniform vec2 uPxl, uOut; out vec4 o;
void main(){ vec2 u=gl_FragCoord.xy*uOut; vec4 m=texture(uA,u); float a=texture(uA,u+vec2(-1,-1)*uPxl).a,b=texture(uA,u+vec2(1,-1)*uPxl).a,c=texture(uA,u+vec2(-1,1)*uPxl).a,d=texture(uA,u+vec2(1,1)*uPxl).a;
  float lo=min(m.a,min(min(a,b),min(c,d))),hi=max(m.a,max(max(a,b),max(c,d))); if(hi-lo<.035){ o=vec4(m.rgb,1); return; }
  vec2 r=vec2(-((a+b)-(c+d)),((a+c)-(b+d))); float k=max((a+b+c+d)*.03125,.0078); r=clamp(r/(min(abs(r.x),abs(r.y))+k),-8.,8.)*uPxl;
  vec3 A=.5*(texture(uA,u+r*(1./3.-.5)).rgb+texture(uA,u+r*(2./3.-.5)).rgb), B=A*.5+.25*(texture(uA,u-r*.5).rgb+texture(uA,u+r*.5).rgb);
  float l=dot(B,vec3(.3,.59,.11)); o=vec4(l<lo||l>hi?A:B,1); }`;

  let gl, prog = {}, tex = {}, fb, targets, W = 0, H = 0, vaa;
  const U = new Map();

  function shader(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function program(name, frag) {
    const p = gl.createProgram(), f = shader(gl.FRAGMENT_SHADER, frag);
    gl.attachShader(p, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, f); gl.linkProgram(p);
    prog[name] = { p, f, u: {} };
  }
  const linked = name => {
    const q = prog[name];
    if (!gl.getProgramParameter(q.p, gl.LINK_STATUS)) throw new Error(name + ': ' + (gl.getShaderInfoLog(q.f) || gl.getProgramInfoLog(q.p)));
  };
  function use(name, vals) {
    const q = prog[name]; gl.useProgram(q.p); let unit = 0;
    for (const k in vals) {
      const v = vals[k]; if (!(k in q.u)) q.u[k] = gl.getUniformLocation(q.p, k); const l = q.u[k]; if (!l) continue;
      if (v && v.tex) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(v.kind || gl.TEXTURE_2D, v.tex); gl.uniform1i(l, unit++); }
      else if (v && v.int !== undefined) gl.uniform1i(l, v.int);
      else if (typeof v === 'number') gl.uniform1f(l, v);
      else if (v.length === 2) gl.uniform2fv(l, v); else if (v.length === 3) gl.uniform3fv(l, v); else gl.uniformMatrix3fv(l, false, v);
    }
  }
  const tri = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  function tex2(w, h, ifmt, fmt, type, filter, data = null) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { tex: t, w, h };
  }
  function tex3(n, d, fmt) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, fmt, n, n, d);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, f, gl.LINEAR);
    for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, f, gl.CLAMP_TO_EDGE);
    return { tex: t, kind: gl.TEXTURE_3D };
  }
  function target(w, h, half = true) {
    const t = half ? tex2(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR) : tex2(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR);
    t.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0); return t;
  }
  const into = (t, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, t); gl.viewport(0, 0, w, h); };

  const CX = [-2.6, 1.2];
  /* A generator: it yields the film time the block has been made up to, and is told how many layers to do next. */
  function* make(canvas, small) {
    gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('no-webgl2');
    gl.getExtension('OES_texture_float_linear');
    vaa = gl.createVertexArray(); gl.bindVertexArray(vaa);
    const par = gl.getExtension('KHR_parallel_shader_compile');
    const all = { bake: BAKE, solid: SOLID, caustic: CAUSTIC, trace: TRACE, down: DOWN, post: POST, fxaa: FXAA };
    for (const n in all) program(n, all[n]);
    gl.flush(); yield null;
    if (par) for (const n in all) while (!gl.getProgramParameter(prog[n].p, par.COMPLETION_STATUS_KHR)) yield null;
    for (const n in all) linked(n);
    tex.tr = tex2(FILM.NF, FILM.ROWS, gl.RGBA16F, gl.RGBA, gl.FLOAT, gl.LINEAR, FILM.data);
    const n = small ? 144 : 192, d = Math.min(gl.getParameter(gl.MAX_3D_TEXTURE_SIZE), small ? 1024 : 2048), cw = d;
    fb = gl.createFramebuffer();
    const flat = tex3(n, d, gl.R8), dz = Z * (FILM.T1 - FILM.T0) / d; tex.vol = tex3(n, d, gl.R8); tex.col = tex3(n, d, gl.RGB565); tex.cau = target(cw, 256);
    let f = 0, z = 0;
    const layer = (t, i, slot = gl.COLOR_ATTACHMENT0) => gl.framebufferTextureLayer(gl.FRAMEBUFFER, slot, t, 0, i);
    while (z < d) {
      const chunk = yield FILM.T0 + z / d * (FILM.T1 - FILM.T0), f1 = Math.min(d, f + chunk);
      into(fb, n, n);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      for (; f < f1; f++) { layer(flat.tex, f); layer(tex.col.tex, f, gl.COLOR_ATTACHMENT1); use('bake', { uTr: tex.tr, uZ: f, uN: [n, d] }); tri(); }
      layer(null, 0, gl.COLOR_ATTACHMENT1); gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      const z1 = f === d ? d : Math.max(z, f - 13), x0 = z;
      for (; z < z1; z++) { layer(tex.vol.tex, z); use('solid', { uVol: flat, uZ: z, uN: [n, d], uDz: dz }); tri(); }
      gl.enable(gl.SCISSOR_TEST); into(tex.cau.fb, cw, 256); gl.scissor(x0, 0, z1 - x0, 256); use('caustic', { uTr: tex.tr, uN: [cw, 256], uX: CX }); tri(); gl.disable(gl.SCISSOR_TEST);
      gl.flush();
    }
    gl.deleteTexture(flat.tex);
  }

  function resize(w, h) {
    w = Math.max(16, w | 0); h = Math.max(16, h | 0); if (w === W && h === H) return; W = w; H = h;
    if (targets) for (const k in targets) { gl.deleteTexture(targets[k].tex); gl.deleteFramebuffer(targets[k].fb); }
    targets = { a: target(w, h), b1: target(w >> 2, h >> 2), b2: target(w >> 3, h >> 3), b3: target(w >> 5, h >> 5), c: target(w, h, false) };
  }

  /* v: tc, sig (film seconds per radius across), tau (up), piv, and a camera */
  function draw(v) {
    const T = targets, cv = gl.canvas, c = v.cam;
    into(T.a.fb, W, H);
    use('trace', { uTr: tex.tr, uVol: tex.vol, uCol: tex.col, uCau: tex.cau, uX: CX, uCam: c.pos, uView: c.view, uRes: [W, H], uShift: c.shift, uFoc: c.foc, uTc: v.tc, uSig: v.sig, uTau: v.tau, uPiv: v.piv, uPaper: v.paper, uSteps: { int: v.steps || 90 } }); tri();
    into(T.b1.fb, T.b1.w, T.b1.h); use('down', { uA: T.a, uD: [1 / T.b1.w, 1 / T.b1.h], uCut: 1.0 }); tri();
    into(T.b2.fb, T.b2.w, T.b2.h); use('down', { uA: T.b1, uD: [1 / T.b2.w, 1 / T.b2.h], uCut: 0 }); tri();
    into(T.b3.fb, T.b3.w, T.b3.h); use('down', { uA: T.b2, uD: [1 / T.b3.w, 1 / T.b3.h], uCut: 0 }); tri();
    into(T.c.fb, W, H); use('post', { uA: T.a, uB1: T.b1, uB2: T.b2, uB3: T.b3, uPxl: [1 / W, 1 / H], uFocus: c.focus, uAp: c.ap, uTime: v.time, uFade: v.fade || 0, uFadeC: v.fadeC || [1, 1, 1] }); tri();
    into(null, cv.width, cv.height); use('fxaa', { uA: T.c, uPxl: [1 / W, 1 / H], uOut: [1 / cv.width, 1 / cv.height] }); tri();
  }
  return { Z, make, resize, draw, size: () => [W, H] };
})();
