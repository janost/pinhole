// The cow: skinning, hide, and the lit honeycomb of rooms behind her patches.
(() => {
  const { gl, v3, m4, clamp, mix } = M;
  const { sin, cos, PI, abs } = Math;
  const D = window.COW_DATA;
  // The payload is gzipped, split into byte planes and delta coded. See tools/build-cow.mjs.
  const unpack = async (s) => new Uint8Array(await new Response(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());

  // Shared outdoor light: dusk sky, fog, shadow, and light thrown up by the words in the field.
  M.env = `
uniform vec3 uSun,uSunC,uZen,uHor,uBelt,uGlo,uGloDir;uniform float uFogB;uniform mat4 uShVP;uniform sampler2DShadow uSh;uniform sampler2D uText;uniform vec4 uTextR;uniform float uLamp;
const vec3 LAMP=vec3(1.,.52,.13);
vec3 skyBase(vec3 d){float y=max(d.y,0.);vec2 h=normalize(d.xz+1e-5);float az=dot(h,uGloDir.xz)*.5+.5;
 vec3 c=mix(uHor,uBelt,smoothstep(-.01,.17,y));c=mix(c,uZen,smoothstep(.05,.40,y));c+=uGlo*exp(-y*(9.-5.*az))*(.04+.96*az*az*az);return c;}
vec3 fog(vec3 c,vec3 p){vec3 r=p-uCam;float L=length(r);vec3 d=r/L;float k=.018,y0=max(uCam.y,0.);float dy=d.y*L*k;
 float t=uFogB*exp(-y0*k)*L*(abs(dy)<.001?1.:(1.-exp(-dy))/dy);return mix(skyBase(normalize(vec3(d.x,max(d.y,.015),d.z))),c,exp(-t));}
float shade(vec3 p){vec4 q=uShVP*vec4(p,1.);vec3 s=q.xyz*.5+.5;if(any(greaterThan(abs(q.xy),vec2(.98))))return 1.;float a=0.;
 for(int i=0;i<4;i++){vec2 o=vec2(i&1,i>>1)*1.5-.75;a+=texture(uSh,vec3(s.xy+o/2048.,s.z-.0016));}return a*.25;}
float shade1(vec3 p){vec4 q=uShVP*vec4(p,1.);if(any(greaterThan(abs(q.xy),vec2(.98))))return 1.;vec3 s=q.xyz*.5+.5;return texture(uSh,vec3(s.xy,s.z-.0016));}
float words(vec2 xz,float lod){vec2 u=(xz-uTextR.xy)*uTextR.zw;vec2 e=smoothstep(vec2(-.12),vec2(.05),u)*smoothstep(vec2(1.12),vec2(.95),u);return textureLod(uText,vec2(u.x,1.-u.y),lod).r*e.x*e.y;}
`;

  M.cowVS = `
layout(location=0) in vec4 aP;layout(location=1) in vec2 aN;layout(location=2) in vec2 aF;layout(location=3) in vec2 aA;layout(location=4) in vec4 aB;
uniform mat4 uNeck[6],uJaw,uEarL,uEarR,uModel;uniform float uBreath;
const vec3 LO=vec3(${D.lo.map((x) => x.toFixed(3))}),SZ=vec3(${D.size.map((x) => x.toFixed(3))});
vec3 oct(vec2 e){vec3 n=vec3(e,1.-abs(e.x)-abs(e.y));if(n.z<0.)n.xy=(1.-abs(n.yx))*vec2(n.x>=0.?1.:-1.,n.y>=0.?1.:-1.);return normalize(n);}
mat4 skin(float s,float jaw,float ear,float side){float f=s*5.;int i=min(int(f),4);mat4 m=uNeck[i]*(1.-(f-float(i)))+uNeck[i+1]*(f-float(i));
 mat4 a=mat4(1.);if(jaw>0.)a=uJaw*jaw+a*(1.-jaw);if(ear>0.)a=(side>0.?uEarL:uEarR)*ear+a*(1.-ear);return m*a;}
vec3 breathe(vec3 p,vec3 n){return p+n*uBreath*smoothstep(.75,.0,length((p-vec3(-.1,.95,0.))/vec3(1.1,.75,1.)));}
`;
  const cowMain = `
out vec3 vR,vW,vN,vNR,vD;out vec3 vF;out vec4 vB;out float vAO;
void main(){vec3 p=LO+aP.xyz*SZ,n=oct(aN);mat4 k=uModel*skin(aP.w,aA.y,aB.x,p.z);vec4 w=k*vec4(breathe(p,n),1.);mat3 r=mat3(k);
 vR=p;vW=w.xyz;vNR=n;vN=normalize(r*n);vF=oct(aF);vB=aB;vAO=aA.x;float s=length(r[0]);vD=transpose(r)*(w.xyz-uCam)/(s*s);gl_Position=uVP*w;}`;

  // Holstein patches. Positive inside, roughly in body metres. Every patch is a window.
  M.patchGLSL = `
float blob(vec3 p,vec3 c,vec3 r){return (1.-length((p-c)/r))*min(r.x,r.y);}
float patches(vec3 p){vec3 w=p+.055*n4(p*5.+3.).xyz+.02*n4(p*15.).xyz;w.z=p.z;
 float d=blob(w,vec3(-.10,1.03,.42),vec3(.40,.31,.34));
 d=max(d,blob(w,vec3(.52,1.20,.10),vec3(.19,.36,.40)));
 d=max(d,blob(w,vec3(-.88,1.20,.10),vec3(.23,.25,.36)));
 d=max(d,blob(w,vec3(-.66,.80,.30),vec3(.12,.15,.2)));
 d=max(d,blob(w,vec3(.12,1.0,-.42),vec3(.33,.36,.34)));
 d=max(d,blob(w,vec3(-.52,1.18,-.40),vec3(.26,.24,.30)));
 d=max(d,blob(w,vec3(.86,1.12,-.2),vec3(.13,.17,.2)));
 d=max(d,blob(w,vec3(.97,1.24,.12),vec3(.10,.13,.14)));
 d=max(d,blob(w,vec3(.34,.74,.35),vec3(.12,.08,.2)));
 d=max(d,blob(w,vec3(.52,.62,-.25),vec3(.10,.13,.2)));
 return d;}
`;
  // One hexagonal room: bookshelves, a bed with somebody in it, a lamp.
  M.roomGLSL = `
const float HX=.0415;
vec3 spines(vec2 u,float id,out float gap){ // u.x along the shelf, u.y in shelf rows
 float row=floor(u.y),fy=fract(u.y),x=u.x*9.+h11(row+id*7.1)*20.,i=floor(x),fx=fract(x);vec3 h=h31(i+row*57.+id*131.);
 float hgt=.62+.3*h.x;gap=step(fy,hgt)*step(.06,fx)*step(fx,.97)*step(.07,h.y);
 vec3 c=h.z<.3?vec3(.34,.06,.05):h.z<.5?vec3(.08,.17,.13):h.z<.68?vec3(.42,.27,.10):h.z<.84?vec3(.55,.47,.34):vec3(.07,.10,.20);
 c*=.6+.8*h.x;c=mix(c,vec3(.8,.58,.24),.7*step(abs(fy-hgt*.76),.035)*step(.35,h.y));return c*(1.-.5*pow(abs(fx-.5)*2.,3.));}
vec3 room(vec3 p,vec3 d,float px,out float lit){
 vec2 s=vec2(3.4641016,2.)*HX,a=mod(p.xy,s)-s*.5,b=mod(p.xy-s*.5,s)-s*.5,q=dot(a,a)<dot(b,b)?a:b;vec2 id=floor((p.xy-q)/HX*2.+.5);
 float h=h21(id+17.3*step(0.,p.z)),h2=h11(h*91.7),H=HX*.90;
 const vec2 N0=vec2(0,1),N1=vec2(.8660254,.5),N2=vec2(.8660254,-.5);
 vec3 e=vec3(dot(q,N0),dot(q,N1),dot(q,N2)),f=vec3(dot(d.xy,N0),dot(d.xy,N1),dot(d.xy,N2));
 float edge=max(abs(e.x),max(abs(e.y),abs(e.z)));
 float on=step(.20,fract(h*7.+floor(uTime*.02+h2*9.)*.37));vec3 lc=h2<.80?mix(vec3(1.,.52,.16),vec3(1.,.66,.30),h):h2<.91?vec3(1.,.34,.16):h2<.96?vec3(.66,.84,.46):vec3(.46,.66,.90);
 lc*=(.55+.75*h)*(1.+.05*sin(uTime*(2.+h*5.)+h*40.));lit=on;
 if(edge>H){lit=0.;return vec3(.55,.40,.28)*(.08+.30*smoothstep(HX,H,edge)*on);}
 vec3 t=(H-e*sign(f))/max(abs(f),1e-5);float dz=max(abs(d.z),1e-4),Z=.105,tb=Z/dz,T=min(tb,min(t.x,min(t.y,t.z)));
 vec3 hit=vec3(q+d.xy*T,dz*T);vec2 hq=hit.xy/H;vec3 n,c;float gap=1.;
 if(T==tb){n=vec3(0,0,-1);c=spines(vec2(hq.x,hq.y*2.2+4.),h*50.,gap);c=mix(vec3(.10,.055,.03),c,gap);}
 else if(T==t.x){n=vec3(0,-sign(f.x),0);c=f.x<0.?mix(vec3(.24,.12,.06),vec3(.40,.10,.09)*(.6+.6*step(.5,fract(hit.z*90.))),step(abs(hq.x),.42)):vec3(.42,.33,.24);}
 else{n=vec3(-(T==t.y?N1*sign(f.y):N2*sign(f.z)),0);c=spines(vec2(hit.z/H,hq.y*2.2+4.),h*50.+3.,gap);c=mix(vec3(.13,.07,.04),c,gap);}
 // the bed
 vec3 ro=vec3(q,0.),bc=vec3(0,-.70*H,Z*.52),bs=vec3(.50*H,.17*H,Z*.24);vec3 m=1./(d*vec3(1,1,sign(d.z))+1e-6),k=abs(m)*bs,nn=m*(ro-bc);float tn=max(max(-nn.x-k.x,-nn.y-k.y),-nn.z-k.z),tf=min(min(-nn.x+k.x,-nn.y+k.y),-nn.z+k.z);
 if(tn<tf&&tn>0.&&tn<T){T=tn;hit=ro+vec3(d.xy,dz)*T;vec3 l=(hit-bc)/bs;n=abs(l.y)>.97?vec3(0,1,0):abs(l.z)>.97?vec3(0,0,-1):vec3(sign(l.x),0,0);
  vec3 q3=h31(h*77.);c=mix(.25+.6*q3,vec3(.55,.2,.12),.4)*(.75+.25*step(.5,fract(l.x*2.5+floor(l.y*2.)*.5)));if(l.x<-.45)c=vec3(.95,.9,.82);if(l.y<-.1)c*=.35;}
 // whoever is asleep
 vec3 sc=vec3(-.30*H,-.44*H,Z*.52);float sr=.17*H;vec3 rd=normalize(vec3(d.xy,dz)),oc=ro-sc;float sb=dot(oc,rd),sd=sb*sb-dot(oc,oc)+sr*sr;
 float L=length(vec3(d.xy,dz));if(sd>0.){float st=(-sb-sqrt(sd))/L;if(st>0.&&st<T){T=st;hit=ro+vec3(d.xy,dz)*T;n=normalize(hit-sc);c=vec3(1.,.93,.82);}}
 vec3 lp=vec3(.32*H*(h2-.5),.50*H,Z*.42),ld=lp-hit;float l2=dot(ld,ld);
 float dif=max(dot(n,normalize(ld)),0.)*.8+.25;vec3 col=c*lc*on*dif/(.25+l2/(H*H))*1.7+c*vec3(.05,.07,.10)*(.4+hit.z*-2.);
 vec3 o2=ro-lp;float tl=clamp(-dot(o2,rd),0.,T*L);float dl=length(o2+rd*tl)/H;col+=lc*on*(.012/(dl*dl+.004));
 col*=mix(1.,.55,sat(hit.z/Z)*.5)*1.9;
 float far=smoothstep(.0022,.009,px);return mix(col,lc*lc*on*(.80+.9*(1.-edge/HX))*vec3(1.,.8,.62)+vec3(.012,.016,.022),far*.8);}
`;
  const hide = M.program('cow', M.cowVS + cowMain, M.env + M.patchGLSL + M.roomGLSL + `
in vec3 vR,vW,vN,vNR,vD;in vec3 vF;in vec4 vB;in float vAO;out vec4 o;uniform mat4 uModel;uniform float uRooms,uClose;
void main(){
 vec3 N=normalize(vN),V=normalize(uCam-vW),D=normalize(vD),F=normalize(vF);float px=length(fwidth(vR));
 float wet=vB.y,horn=vB.z,skin=vB.w,pa=patches(vR)-smoothstep(.0,.3,max(max(wet,horn),skin))*.5-smoothstep(1.42,1.55,vR.x)*.2;
 {float ng=length(fwidth(vec2(pa,0.)))/max(px,1e-6);pa/=clamp(ng*1.5,.28,1.6);}
 // coat: noise stretched along the lie of the hair
 vec3 q=vR-F*dot(vR,F)*.88;vec4 a=n4(q*95.),b=n4(q*260.+a.xyz*.6),c=n4(vR*22.);
 float fade=sat(.0035/px),hair=(a.x*.32*sat(.010/px)+b.x*.45*fade)*(1.-max(wet,horn));
 vec3 bump=(a.xyz*.35*sat(.010/px)+b.xyz*.45*fade)*(1.-wet)*(1.-horn);bump-=vNR*dot(bump,vNR);
 if(wet>.01){const mat3 R=mat3(.36,.48,-.8,-.8,.6,0.,.48,.64,.6);vec4 w1=n4(R*vR*105.)+.7*n4(R*(R*vR)*170.+9.);bump+=w1.xyz*.26*wet*sat(.004/px);}
 float hd=smoothstep(1.1,1.25,vR.x);vec3 wr=n4(vR*vec3(30,14,30)).xyz*.16*(1.-hd)+n4(vR*60.).xyz*.10*skin;bump+=wr-vNR*dot(wr,vNR);
 vec3 n=normalize(N+mat3(uModel)*bump/length(uModel[0])*.8);
 vec3 alb=vec3(.90,.875,.82)*(1.+hair*.34)*(1.+c.x*.10);alb*=mix(1.,.82,smoothstep(.45,.1,vR.y)*(.5+.5*c.y));
 alb=mix(alb,vec3(.50,.29,.24),skin*.75);alb=mix(alb,vec3(.42,.25,.235)*(1.+.3*c.z),wet);alb=mix(alb,vec3(.13,.115,.10)*(1.+.4*n1(vec3(vR.y*120.,vR.xz*30.))),horn);
 float sh=shade(vW+N*1.2),nl=dot(n,uSun);
 float dif=sat((nl+.18)/1.18)*sh;
 vec3 amb=mix(uHor*.85+uGlo*.18,uZen*1.6+uHor*.3,n.y*.5+.5)*.62;
 amb+=uGlo*.30*pow(sat(dot(n,uGloDir)*.5+.5),2.);
 // light coming up off the written field
 float g=words(vW.xz,7.)*.5+words(vW.xz+N.xz*14.,8.)*.8;vec3 up=LAMP*uLamp*g*(.35+.65*sat(.55-n.y))*exp(-vW.y*.028)*3.2;
 vec3 col=alb*(uSunC*dif+(amb+up)*vAO);
 float fr=pow(1.-sat(dot(n,V)),3.);col+=alb*fr*(1.-wet)*(1.-horn)*(uSunC*sh*sat(nl+.4)*.55+uGlo*.55*sat(dot(N,uGloDir)*.5+.65)+uHor*.5)*vAO;
 if(wet+horn>.01){vec3 h=normalize(uSun+V);float sp=pow(sat(dot(n,h)),60.);vec3 r=reflect(-V,n);col+=(uSunC*sp*1.2*sh+skyBase(r)*(.05+.6*fr))*max(wet,horn*.4)*vAO;}
 // the windows
 float w=smoothstep(-px*.5,px*.5,pa);
 if(uRooms>0.){
  float halo=exp(min(pa,0.)/.020)*(1.-w);col+=alb*vec3(1.,.55,.22)*halo*.55*uRooms;
  if(pa>-px){float lit;float rim=smoothstep(.011,.004,pa);vec3 rc=room(vR+D*.004,D,px,lit)*uRooms;
   vec3 lip=vec3(.62,.36,.25)*(.12+.55*uRooms*smoothstep(0.,.011,pa))+alb*uSunC*dif*.2;
   col=mix(col,mix(rc,lip,rim),w);}
 }else col=mix(col,col*.12,w);
 o=vec4(fog(col,vW),1);}`);
  // One tuft per mesh vertex. Same skinning as the hide, thrown clear of it.
  const hairP = M.program('hair', M.cowVS + M.env + M.patchGLSL + `out vec3 vC;uniform float uHairL;
void main(){vec3 p=LO+aP.xyz*SZ,n=oct(aN),f=oct(aF);int id=gl_VertexID/3,k=gl_VertexID%3;vec3 h=h31(float(gl_InstanceID)*1.13+float(id)*77.7);
 float bald=max(max(aB.y,aB.z),aB.w)+aA.y*.0;vec3 t=normalize(f-n*dot(f,n)+(h.xyz-.5)*.5),s=normalize(cross(n,t));float head=smoothstep(1.02,1.2,p.x);
 float grid=mix(.013,.0065,head);p+=s*(h.x-.5)*grid*2.+t*(h.y-.5)*grid*2.;float pa=patches(p);
 float L=uHairL*mix(.026,.013,head)*(.6+.8*h.z)*(1.-smoothstep(.0,.35,bald))*step(pa,-.002);
 float poll=smoothstep(.10,.0,length((p-vec3(${(D.poll[0] + 0.02).toFixed(3)},${(D.poll[1] - 0.01).toFixed(3)},0.))/vec3(1.,1.,1.)));L*=1.+poll*2.6;
 vec3 q=breathe(p,n);if(k==2)q+=normalize(t*(1.-.25*poll)+n*(.38+.5*h.x*h.x+.4*poll)+s*(h.y-.5)*(.5+poll))*L;else q+=(s*(float(k)*2.-1.)*mix(.0013,.00062,head)*uHairL-n*.001)*step(1e-5,L);
 mat4 K=uModel*skin(aP.w,aA.y,aB.x,p.z);vec4 w=K*vec4(q,1.);vec3 N=normalize(mat3(K)*n),V=normalize(uCam-w.xyz);
 vec3 alb=vec3(.92,.89,.83)*(k==2?1.08:.80)*(.86+.28*h.z);float sh=shade(w.xyz+N*1.6),nl=dot(N,uSun);
 vec3 amb=mix(uHor*.85+uGlo*.18,uZen*1.6+uHor*.3,N.y*.5+.5)*.62+uGlo*.30*pow(sat(dot(N,uGloDir)*.5+.5),2.);
 float g=words(w.xz,7.)*.5+words(w.xz+N.xz*14.,8.)*.8;vec3 up=LAMP*uLamp*g*(.35+.65*sat(.55-N.y))*exp(-w.y*.028)*3.2;
 float fr=pow(1.-sat(dot(N,V)),2.);vec3 c=alb*(uSunC*sat((nl+.25)/1.25)*sh+(amb+up)*aA.x)+alb*fr*(uSunC*sh*sat(nl+.5)*.6+uGlo*.6*sat(dot(N,uGloDir)*.5+.65)+uHor*.45)*aA.x*(k==2?1.:.3);
 c+=alb*vec3(1.,.55,.22)*exp(min(pa,0.)/.020)*.55*step(pa,0.);
 vC=fog(c,w.xyz);gl_Position=uVP*w;}`, `in vec3 vC;out vec4 o;void main(){o=vec4(vC,1);}`);
  const depthP = M.program('cowdepth', M.cowVS + `void main(){vec3 p=LO+aP.xyz*SZ;gl_Position=uVP*uModel*skin(aP.w,aA.y,aB.x,p.z)*vec4(p,1.);}`, `out vec4 o;void main(){o=vec4(1);}`);

  let body, hair;
  const load = async () => {
  const [vp, tp] = await Promise.all([unpack(D.verts), unpack(D.tris)]), N = D.n, vb = new Uint8Array(N * 20), T = tp.length / 4, ib = new Uint32Array(T);
  for (let c = 0; c < 20; c++) for (let i = 0, a = 0; i < N; i++) vb[i * 20 + c] = a = (a + vp[c * N + i]) & 255;
  for (let i = 0, a = 0; i < T; i++) ib[i] = a += tp[i] | (tp[T + i] << 8) | (tp[2 * T + i] << 16) | (tp[3 * T + i] << 24);
  const st = { stride: 20 };
  body = M.mesh({
    attrs: {
      0: [vb, 4, { ...st, type: gl.UNSIGNED_SHORT, norm: true, offset: 0 }], 1: [vb, 2, { ...st, type: gl.SHORT, norm: true, offset: 8 }],
      2: [vb, 2, { ...st, type: gl.BYTE, norm: true, offset: 12 }], 3: [vb, 2, { ...st, type: gl.UNSIGNED_BYTE, norm: true, offset: 14 }],
      4: [vb, 4, { ...st, type: gl.UNSIGNED_BYTE, norm: true, offset: 16 }],
    }, index: ib,
  });
  const inst = (type, norm, offset) => ({ ...st, type, norm, offset, divisor: 1 });
  hair = M.mesh({ attrs: { 0: [vb, 4, inst(gl.UNSIGNED_SHORT, true, 0)], 1: [vb, 2, inst(gl.SHORT, true, 8)], 2: [vb, 2, inst(gl.BYTE, true, 12)], 3: [vb, 2, inst(gl.UNSIGNED_BYTE, true, 14)], 4: [vb, 4, inst(gl.UNSIGNED_BYTE, true, 16)] }, count: 3 });
  hair.n = N;
  };

  // --- rigid attachments: horns, eyes, lashes ---------------------------------
  const HA = D.headAngle, U = [cos(HA), -sin(HA), 0], Vv = [sin(HA), cos(HA), 0];
  const hp = (M.headPoint = (u, v, z) => [D.poll[0] + u * U[0] + v * Vv[0], D.poll[1] + u * U[1] + v * Vv[1], z]);
  const spline = (P, n) => { const o = []; for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < n || (i === P.length - 2 && k === n); k++) { const t = k / n, a = P[Math.max(i - 1, 0)], b = P[i], c = P[i + 1], d = P[Math.min(i + 2, P.length - 1)]; o.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t))); } return o; };
  M.spline = spline;
  const horns = M.geo();
  for (const s of [-1, 1]) {
    // [up, forward, across] from the poll
    const pts = spline([[-0.02, -0.01, 0.05], [-0.005, 0.0, 0.14], [0.03, 0.03, 0.235], [0.11, 0.055, 0.31], [0.225, 0.05, 0.335], [0.345, 0.01, 0.300], [0.44, -0.02, 0.290], [0.50, -0.025, 0.325]].map(([y, x, z]) => [D.poll[0] - 0.01 + x, D.poll[1] - 0.005 + y, z * s]), 9);
    horns.tube(pts, (t) => (0.034 * (1 - t) ** 0.62 + 0.0028) * (1 + 0.055 * sin(t * 190) * (1 - t) ** 3), 14, (t) => [t, 0, 0, 1], true);
  }
  const lashes = M.geo();
  for (const s of [-1, 1]) for (let i = 0; i < 30; i++) {
    const t = i / 29, a = (t - 0.5) * 2, c = hp(D.eye[0], D.eye[1], D.eye[2] * s), r = 0.031;
    const root = v3.add(c, v3.add(v3.add(v3.mul(U, a * r * 0.98), v3.mul(Vv, r * 0.66 * Math.sqrt(1 - a * a * 0.9))), [0, 0, s * r * (0.62 - 0.35 * a * a)]));
    const out = v3.norm(v3.add(v3.add(v3.mul(U, a * 0.7), v3.mul(Vv, 0.5)), [0, 0, s * 1.0])), L = 0.030 + 0.006 * sin(i * 7.3);
    const at = (t) => v3.add(v3.add(root, v3.mul(out, L * t)), v3.mul(Vv, 0.010 * t * t - 0.004 * t));
    lashes.tube([0, 0.25, 0.5, 0.75, 1].map(at), (q) => 0.0011 * (1 - q * 0.85), 3, [0, 1, 0, 1]);
  }
  const eyes = M.geo();
  for (const s of [-1, 1]) eyes.sphere(hp(D.eye[0], D.eye[1], (D.eye[2] - 0.012) * s), D.eyeR * 1.12, 40, 28, [s, 0, 0, 1]);
  const rigidVS = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;uniform mat4 uHead,uModel;uniform float uTip;
out vec3 vW,vN,vR;out vec4 vC;void main(){vec3 p=aP;mat4 k=uModel*uHead;vec4 w=k*vec4(p,1.);vW=w.xyz;vN=normalize(mat3(k)*aN);vR=aP;vC=aC;gl_Position=uVP*w;}`;
  const hornP = M.program('horn', rigidVS, M.env + `in vec3 vW,vN,vR;in vec4 vC;out vec4 o;
void main(){vec3 n=normalize(vN),V=normalize(uCam-vW);float t=vC.x;float g=n1(vec3(t*60.,vR.z*12.,vR.y*12.))*.5+n1(vR*vec3(90.,90.,90.))*.3;
 vec3 alb=mix(vec3(.80,.70,.52),vec3(.045,.04,.045),smoothstep(.52,.86,t+g*.09));alb*=1.+g*.22;alb=mix(alb*vec3(.62,.5,.4),alb,smoothstep(0.,.16,t));if(vC.y>.5)alb=vec3(.03,.025,.02);
 float sh=shade(vW+n),nl=dot(n,uSun);vec3 col=alb*(uSunC*sat((nl+.2)/1.2)*sh+mix(uHor*.8,uZen*1.6+uHor*.3,n.y*.5+.5)*.6+uGlo*.3*sat(dot(n,uGloDir)*.5+.5));
 float fr=pow(1.-sat(dot(n,V)),4.);vec3 r=reflect(-V,n);col+=(uSunC*pow(sat(dot(r,uSun)),40.)*.5*sh+skyBase(r)*(.04+.5*fr))*(1.-vC.y);
 col+=alb*LAMP*uLamp*words(vW.xz,8.)*exp(-vW.y*.028)*2.;
 o=vec4(fog(col,vW),1);}`);
  // The eye mirrors the sky, the horizon and whatever is written in the field.
  const eyeP = M.program('eye', rigidVS, M.env + `in vec3 vW,vN,vR;in vec4 vC;out vec4 o;uniform float uBlink;uniform vec2 uGaze;uniform vec3 uEyeC;uniform float uRead;
const vec3 U=vec3(${U.map((x) => x.toFixed(6))}),VV=vec3(${Vv.map((x) => x.toFixed(6))});
void main(){vec3 n=normalize(vN),V=normalize(uCam-vW);vec3 c=uEyeC;c.z*=vC.x;vec3 e=normalize(vR-c);vec3 l=vec3(dot(e,U),dot(e,VV),e.z*vC.x);
 float a=l.x*.97+l.y*.22,b=l.y*.97-l.x*.22;
 vec2 g=l.xy-uGaze*.35;float pu=length(vec2(l.x-uGaze.x*.35,(l.y-uGaze.y*.35)*2.1));float ir=length(g);
 vec3 iris=mix(vec3(.050,.022,.010),vec3(.004,.003,.003),smoothstep(.72,.42,pu))*(1.+.5*n1(vec3(atan(g.y,g.x)*9.,ir*3.,2.)));
 vec3 alb=mix(iris,vec3(.55,.42,.36),smoothstep(.80,.92,ir));
 vec3 r=reflect(-V,n);float fr=.045+.95*pow(1.-sat(dot(n,V)),5.);
 vec3 env=skyBase(r);if(r.y<-.02){float t=uCam.y>0.?vW.y/-r.y:0.;vec2 x=vW.xz+r.xz*t;env=vec3(.010,.022,.016)+LAMP*uLamp*words(x,1.5)*9.*(1.-uRead)*exp(-t*.0012);env=mix(env,skyBase(vec3(r.x,.02,r.z)),1.-exp(-t*.0016));}
 // what she is looking at, laid across the curve of the eye as a mirror would
 vec3 cr=normalize(cross(vec3(0,1,0),V)),cu=cross(V,cr);vec2 m=vec2(dot(n,cr),dot(n,cu));m/=1.-.38*dot(m,m);vec2 mu=vec2(.5-(m.x-.17)*1.22,.60-m.y*1.15);float mw=smoothstep(.06,.0,max(abs(mu.x-.5),abs(mu.y-.5))-.47);
 env+=LAMP*uLamp*uRead*textureLod(uText,vec2(mu.x,1.-mu.y),.6).r*mw*7.;
 float spec=pow(sat(dot(r,uSun)),900.)*14.+pow(sat(dot(r,uSun)),60.)*.25;
 vec3 col=alb*(uSunC*sat(dot(n,uSun)*.6+.4)*.7+uHor*.6)+env*(fr*1.6+.10)+uSunC*spec;
 // lids sweep down over the ball
 float top=mix(.60,-.52,uBlink)-a*a*.42,bot=-.56+a*a*.40;float lid=max(b-top,bot-b);
 col*=smoothstep(.0,-.12,lid)*.8+.2;
 if(lid>0.){vec3 q=vR*vec3(60.);vec3 la=vec3(.62,.52,.45)*(1.+.2*n1(q*3.));la*=smoothstep(.0,.09,lid)*.85+.12;la*=1.-.25*smoothstep(.3,.0,abs(fract(lid*7.)-.5));
  col=la*(uSunC*sat(dot(n,uSun)*.8+.2)*shade(vW+n)+mix(uHor*.8,uZen*1.6,n.y*.5+.5)*.6+LAMP*uLamp*words(vW.xz,7.)*exp(-vW.y*.03)*2.);}
 o=vec4(fog(col,vW),1);}`);

  // --- tail ------------------------------------------------------------------
  const tail = M.geo();
  tail.tube(spline([[-0.96, 1.305, 0], [-1.045, 1.275, 0], [-1.085, 1.12, 0], [-1.085, 0.90, 0], [-1.075, 0.66, 0], [-1.07, 0.50, 0]], 7), (t) => mix(0.034, 0.013, t ** 0.6), 10, (t) => [t, 0, 0, 1]);
  { const r = M.rng(5); for (let i = 0; i < 260; i++) { const y = 0.66 - r() ** 1.6 * 0.18, a = r() * 6.28, l = 0.24 + r() * 0.16, w = 0.018 + 0.05 * r(); const p = [-1.073 + cos(a) * 0.012, y, sin(a) * 0.012]; tail.tube([p, [p[0] + cos(a) * w * 0.7, y - l * 0.35, p[2] + sin(a) * w * 0.7], [p[0] + cos(a) * w, y - l * 0.75, p[2] + sin(a) * w], [p[0] + cos(a) * w * 0.7, y - l, p[2] + sin(a) * w * 0.7]], (t) => 0.0042 * (1 - t * 0.85), 3, [0.5, 1, r(), 1]); } }
  const tailVS = `layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec4 aC;uniform mat4 uModel;uniform vec2 uSway;out vec3 vW,vN,vR;out vec4 vC;
void main(){vec3 p=aP;float t=sat((1.30-p.y)/1.1);float a=uSway.x*pow(t,1.15),b=uSway.y*t*t;p.z+=a*.55+b*.30*sin(t*3.);p.x-=(abs(a)*.16+.03*t);p.y+=abs(a)*.30*t;vec4 w=uModel*vec4(p,1.);vW=w.xyz;vN=normalize(mat3(uModel)*aN);vR=aP;vC=aC;gl_Position=uVP*w;}`;
  const tailP = M.program('tail', tailVS, M.env + `in vec3 vW,vN,vR;in vec4 vC;out vec4 o;void main(){vec3 n=normalize(vN),V=normalize(uCam-vW);
 vec3 alb=vec3(.80,.755,.68)*(1.+.3*n1(vR*vec3(160,40,160)));if(vC.y>.5)alb=vec3(.86,.80,.70)*(.45+.55*vC.z)*(.6+.5*smoothstep(.75,.3,vR.y));
 float sh=shade(vW+n);vec3 col=alb*(uSunC*sat((dot(n,uSun)+.3)/1.3)*sh+mix(uHor*.8,uZen*1.6+uHor*.3,n.y*.5+.5)*.6+uGlo*.35*sat(dot(n,uGloDir)*.5+.5));
 col+=alb*pow(1.-sat(dot(n,V)),3.)*(uGlo*.4+uHor*.4);o=vec4(fog(col,vW),1);}`);
  const shadowRigid = M.program('rigiddepth', rigidVS, `in vec3 vW;out vec4 o;void main(){o=vec4(1);}`);
  const shadowTail = M.program('taildepth', tailVS, `in vec3 vW;out vec4 o;void main(){o=vec4(1);}`);

  const hornM = horns.mesh(), lashM = lashes.mesh(), eyeM = eyes.mesh(), tailM = tail.mesh();

  // --- pose -------------------------------------------------------------------
  // pitch < 0 lowers the neck; head adds its own nod; jaw 0 shut, 1 wide open.
  const cow = (M.cow = {
    load,
    scale: 62, pos: [0, 0, 0], heading: 0, rooms: 1,
    pose: { neck: 0.35, head: 0.1, yaw: 0, tilt: 0, jaw: 0, chew: 0, earL: 0, earR: 0, blink: 0, breath: 0, sway: [0, 0], gaze: [0, 0] },
    model() { return m4.mul(m4.tr(...cow.pos), m4.ry(cow.heading), m4.sc(cow.scale)); },
    matrices() {
      const P = cow.pose, A = D.neckA, B = D.neckB, neck = new Float32Array(96), jp = hp(D.jawPivot[0], D.jawPivot[1], 0);
      let m = m4.id(); neck.set(m, 0);
      const w = [0.34, 0.24, 0.16, 0.12, 0.14];
      for (let i = 1; i <= 5; i++) {
        const t = (i - 0.5) / 5, j = [mix(A[0], B[0], t), mix(A[1], B[1], t), 0];
        const last = i === 5;
        const r = m4.mul(m4.ry(P.yaw * (last ? 0.3 : 0.175)), m4.rz(P.neck * w[i - 1] + (last ? P.head * 0.7 : i === 4 ? P.head * 0.3 : 0)), last ? m4.rx(P.tilt) : m4.id());
        m = m4.mul(m, m4.about(j, r)); neck.set(m, i * 16);
      }
      const jaw = m4.mul(m4.tr(0, 0, P.chew * 0.016), m4.about(jp, m4.mul(m4.rz(D.jawOpen * 1.12 - P.jaw * 0.52), m4.ry(-P.chew * 0.05))));
      const ear = (s, a) => m4.about(hp(0.04, -0.03, 0.09 * s), m4.mul(m4.rx(s * (0.10 + a * 0.7)), m4.ry(-s * a * 0.5)));
      return { uNeck: neck, uJaw: jaw, uEarL: ear(1, P.earL), uEarR: ear(-1, P.earR), uHead: neck.slice(80, 96), uModel: cow.model(), uBreath: P.breath * 0.012, uSway: P.sway, uBlink: P.blink, uGaze: P.gaze, uRead: P.read || 0, uEyeC: hp(D.eye[0], D.eye[1], D.eye[2] - 0.012), uRooms: cow.rooms };
    },
    headWorld(u, v, z, m = cow.matrices()) { return m4.pt(m4.mul(m.uModel, m.uHead), hp(u, v, z)); },
    hairs: 1, hairL: 0.75,
    draw(m) {
      M.use(hide, m); body.draw();
      if (cow.hairs) { M.use(hairP, { ...m, uHairL: cow.hairL }); gl.disable(gl.CULL_FACE); hair.drawN(cow.hairs * 3, hair.n); gl.enable(gl.CULL_FACE); }
      M.use(hornP, m); hornM.draw(); gl.disable(gl.CULL_FACE); lashM.draw();
      M.use(tailP, m); tailM.draw(); gl.enable(gl.CULL_FACE);
      M.use(eyeP, m); eyeM.draw();
    },
    drawDepth(m) {
      M.use(depthP, m); body.draw(); gl.disable(gl.CULL_FACE); M.use(shadowRigid, m); hornM.draw(); M.use(shadowTail, m); tailM.draw(); gl.enable(gl.CULL_FACE);
    },
  });
})();
