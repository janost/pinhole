'use strict';
// The herd: each animal is a rig of round cones baked into a tile of a 3D texture,
// then ray marched as cloud. Local space: x forward, y up, z right, 1 = one cow high.
GL.NC = 9; GL.NP = 38;
GL.TILE = [72, 48, 48];
GL.BMIN = [-1.10, -0.07, -0.80]; GL.BMAX = [1.38, 1.58, 0.80];
const v3 = a => 'vec3(' + a.map(x => x.toFixed(4)).join(',') + ')';
GL.box = `
#define NC ${GL.NC}
const vec3 B0=${v3(GL.BMIN)},B1=${v3(GL.BMAX)}; const vec3 TD=vec3(${GL.TILE.map(x => x + '.').join(',')});
`;

// Pass A: signed distance (R) and local thickness (G), several slices per draw.
GL.bakeSdf = k => GL.box + `
uniform sampler2D uPrim; uniform float uSlice;
${Array.from({ length: k }, (_, i) => `layout(location=${i}) out vec2 o${i};`).join('\n')}
void main(){
  ivec2 t=ivec2(gl_FragCoord.xy)/ivec2(TD.xy); int cow=t.x+t.y*3; vec2 f=(gl_FragCoord.xy-vec2(t)*TD.xy)/TD.xy;
  vec3 p=mix(B0,B1,vec3(f,0.)); float z[${k}],d[${k}],r[${k}];
  for(int i=0;i<${k};i++){ z[i]=mix(B0.z,B1.z,(uSlice+float(i)+.5)/TD.z); d[i]=.30; r[i]=.1; }
  for(int j=0;j<${GL.NP};j++){
    vec4 a=texelFetch(uPrim,ivec2(j*2,cow),0); if(a.w<=0.) continue; vec4 b=texelFetch(uPrim,ivec2(j*2+1,cow),0);
    vec3 ab=b.xyz-a.xyz; { vec2 e=p.xy-a.xyz.xy; e-=ab.xy*clamp(dot(e,ab.xy)/max(dot(ab.xy,ab.xy),1e-6),0.,1.); if(length(e)-max(a.w,b.w)>.30) continue; } float il=1./max(dot(ab,ab),1e-6); vec2 pa=p.xy-a.xy; float pd=dot(pa,ab.xy); float k=clamp(min(a.w,b.w)*.75,.012,.11);
    for(int i=0;i<${k};i++){ float pz=z[i]-a.z; float h=clamp((pd+pz*ab.z)*il,0.,1.); vec3 q=vec3(pa,pz)-ab*h; float rr=mix(a.w,b.w,h); float e=length(q)-rr;
      float m=max(k-abs(d[i]-e),0.)/k; float w=clamp(.5+.5*(d[i]-e)/k,0.,1.); r[i]=mix(r[i],rr,w); d[i]=min(d[i],e)-m*m*k*.25; }
  }
${Array.from({ length: k }, (_, i) => `  o${i}=vec2(d[${i}],r[${i}]);`).join('\n')}
}`;

// Pass B: optical depth toward the light (R) and toward the sky (G).
GL.bakeLight = k => GL.box + `
uniform sampler3D uSdf; uniform float uSlice; uniform vec4 uLL[NC];
${Array.from({ length: k }, (_, i) => `layout(location=${i}) out vec2 o${i};`).join('\n')}
float D(vec3 p,vec2 t){ vec3 u=(p-B0)/(B1-B0); if(any(lessThan(u,vec3(0.)))||any(greaterThan(u,vec3(1.)))) return 0.; vec2 h=.5/TD.xy; u.xy=clamp(u.xy,h,1.-h); float s=texture(uSdf,vec3((t+u.xy)/3.,u.z)).r; return smoothstep(.03,-.07,s); }
void main(){
  ivec2 t=ivec2(gl_FragCoord.xy)/ivec2(TD.xy); int cow=t.x+t.y*3; vec2 f=(gl_FragCoord.xy-vec2(t)*TD.xy)/TD.xy; vec3 L=uLL[cow].xyz; vec2 tt=vec2(t);
  vec2 r[${k}];
  for(int i=0;i<${k};i++){ vec3 p=mix(B0,B1,vec3(f,(uSlice+float(i)+.5)/TD.z)); float s=texture(uSdf,vec3((tt+clamp(f,.5/TD.xy,1.-.5/TD.xy))/3.,(uSlice+float(i)+.5)/TD.z)).r; r[i]=vec2(0.); if(s>.16) continue;
    float od=0.,h=.035,x=.02; for(int k=0;k<8;k++){ x+=h*.5; od+=D(p+L*x,tt)*h; x+=h*.5; h*=1.32; }
    float ou=0.; h=.06; x=.02; for(int k=0;k<4;k++){ x+=h*.5; ou+=(D(p+vec3(.25*x,x,.1*x),tt)+D(p+vec3(-.25*x,x,-.1*x),tt))*.5*h; x+=h*.5; h*=1.6; }
    r[i]=vec2(od,ou); }
${Array.from({ length: k }, (_, i) => `  o${i}=r[${i}];`).join('\n')}
}`;

GL.herdLib = GL.box + `
uniform sampler3D uSdf,uLit,uN3; 
uniform vec4 uCowP[NC]; // position, scale
uniform vec4 uCowR[NC]; // cos yaw, sin yaw, fullness, rain
uniform vec4 uCowL[NC]; // lightning, darkness, presence, seed
uniform vec4 uDev[10];  // dust devil spine: position, radius
uniform vec4 uDevB;     // centre x, z, bounding radius, presence
uniform vec4 uCowE[NC]; // head base, local
uniform vec4 uCowF[NC]; // head direction, local
vec3 toLocal(vec3 v,int c){ vec2 r=uCowR[c].xy; return vec3(dot(v.xz,r),v.y,dot(v.xz,vec2(-r.y,r.x))); }
vec3 atlas(int c,vec3 q){ vec3 u=(q-B0)/(B1-B0); vec2 h=.5/TD.xy; u.xy=clamp(u.xy,h,1.-h); return vec3((vec2(float(c%3),float(c/3))+u.xy)/3.,u.z); }
bool slab(vec3 o,vec3 d,out float n,out float f){ vec3 i=1./d; vec3 a=(B0-o)*i,b=(B1-o)*i; vec3 m=min(a,b),M=max(a,b); n=max(max(m.x,m.y),m.z); f=min(min(M.x,M.y),M.z); return f>max(n,0.); }
bool cyl(vec3 o,vec3 d,out float n,out float f){ vec2 p=o.xz-uDevB.xy; float a=dot(d.xz,d.xz),b=dot(p,d.xz),c=dot(p,p)-uDevB.z*uDevB.z; float q=b*b-a*c; if(q<0.) return false; q=sqrt(q); n=(-b-q)/a; f=(-b+q)/a; float y0=uDev[0].y-.02,y1=uDev[9].y+.01; float t0=(y0-o.y)/d.y,t1=(y1-o.y)/d.y; n=max(n,min(t0,t1)); f=min(f,max(t0,t1)); return f>max(n,0.); }
vec4 devAt(float h){ float x=clamp(h,0.,.9999)*9.; int i=int(x); return mix(uDev[i],uDev[i+1],fract(x)); }
`;

// Herd seen from the light: optical depth and where it sits.
GL.cloudShadow = GL.herdLib + `
in vec2 vUV; out vec4 o; uniform vec3 uL,uShC,uShU,uShV; uniform float uShR; uniform vec4 uHatS;
void main(){
  vec2 k=(vUV*2.-1.)*uShR; vec3 ro=uShC+uShU*k.x+uShV*k.y+uL*14.,rd=-uL; float od=0.,m=0.;
  for(int c=0;c<NC;c++){ if(uCowL[c].z<.02) continue; float s=uCowP[c].w; vec3 lo=toLocal(ro-uCowP[c].xyz,c)/s,ld=toLocal(rd,c)/s; float n,f; if(!slab(lo,ld,n,f)) continue;
    float dt=(f-n)/14.; for(int i=0;i<14;i++){ float t=n+(float(i)+.5)*dt; vec3 q=lo+ld*t; float e=smoothstep(.02,-.05,textureLod(uSdf,atlas(c,q),0.).r)*uCowL[c].z*(.5+.5*uCowR[c].z);
      if(uCowR[c].w>0.) e+=.05*uCowR[c].w*step(q.y,.7)*step(abs(q.x+.1),.5)*step(abs(q.z),.3);
      e*=dt*14.; od+=e; m+=e*(14.-t); } }
  { float n,f; if(uDevB.w>0.&&cyl(ro,rd,n,f)){ float dt=(f-n)/10.; for(int i=0;i<10;i++){ float t=n+(float(i)+.5)*dt; vec3 p=ro+rd*t; float h=(p.y-uDev[0].y)/(uDev[9].y-uDev[0].y); vec4 a=devAt(h); float e=1.-smoothstep(.5,1.1,length(p.xz-a.xz)/a.w); e*=dt*9.; od+=e; m+=e*(14.-t); } } }
  { vec3 p=ro-uHatS.xyz; float b=dot(p,rd),q=length(p-rd*b)/uHatS.w; float e=3.*(1.-smoothstep(.8,1.05,q)); od+=e; m+=e*(14.+b); }
  o=vec4(min(od,20.),od>0.?m/od:-99.,0.,1.);
}`;

// The marcher. STEPS is defined by the caller.
GL.march = GL.herdLib + `
uniform vec3 uSunC0,uSunC1,uGroundC,uFlashC; uniform float uTime,uIsMoon,uLandSh; uniform vec4 uCowV[NC];
vec3 sunAt(float y){ return mix(uSunC0,uSunC1,sat(y/1.1)); }
float hg(float c,float g){ return .0795775*(1.-g*g)/pow(1.+g*g-2.*g*c,1.5); }
float billow(vec3 q,float seed,float lod,out float b1){
  vec3 o=vec3(seed*3.1,-uTime*.006,seed*1.7); b1=textureLod(uN3,q*.82+o,lod).r; float b2=textureLod(uN3,q*2.35+o*1.7,lod+.6).r; return b1*.72+b2*.36; }
void march(vec3 ro,vec3 rd,float tMin,float tMax,float jit,out vec4 col,out float dep,out vec3 vel){
  int hc=0; int id[6]; float hn[6],hf[6]; vec3 lo[6],ld[6]; float t0=1e9,t1=0.;
  for(int c=0;c<NC;c++){ if(uCowL[c].z<.02||hc>5) continue; float s=uCowP[c].w; vec3 a=toLocal(ro-uCowP[c].xyz,c)/s,b=toLocal(rd,c)/s; float n,f; if(!slab(a,b,n,f)) continue; if(f<tMin||n>tMax) continue;
    id[hc]=c; hn[hc]=max(n,tMin); hf[hc]=min(f,tMax); lo[hc]=a; ld[hc]=b; t0=min(t0,hn[hc]); t1=max(t1,hf[hc]); hc++; }
  bool dv=false; float dn=0.,df=0.; if(uDevB.w>0.) dv=cyl(ro,rd,dn,df)&&df>tMin&&dn<tMax; if(dv){ dn=max(dn,tMin); df=min(df,tMax); t0=min(t0,dn); t1=max(t1,df); }
  col=vec4(0.,0.,0.,1.); dep=tMax; vel=vec3(0.); if(hc==0&&!dv) return;
  float cs=dot(rd,uL); float ph0=mix(hg(cs,.80),hg(cs,-.25),.32)+.45*hg(cs,.93),ph1=mix(hg(cs,.45),hg(cs,-.15),.4),ph2=.0796*(1.+.25*cs);
  vec3 up=amb(0),hz=amb(1); float T=1.,wd=0.,wt=0.; vec3 S=vec3(0.); float t=t0+jit*.012;
  // primary and secondary bow, by scattering angle
  float bow=degrees(acos(clamp(-cs,-1.,1.)));
  vec3 rb=exp(-pow((vec3(bow)-vec3(42.3,41.3,40.2))/vec3(.75),vec3(2.)))*vec3(1.,.8,1.05)+.35*exp(-pow((vec3(bow)-vec3(50.6,51.9,53.6))/vec3(1.),vec3(2.)));
  float ringIn=1.+.35*smoothstep(42.,38.,bow);
  for(int i=0;i<STEPS;i++){
    if(t>t1||T<.03) break;
    float D=9.,Db=9.,bs=9.,bsc=1.,br=.1; int best=-1,bk=0; vec3 bq=vec3(0.); float rn=0.; int rc=0; vec3 rq=vec3(0.);
    for(int k=0;k<hc;k++){ if(t>hf[k]) continue; if(t<hn[k]){ D=min(D,hn[k]-t+.002); continue; }
      int c=id[k]; vec3 q=lo[k]+ld[k]*t; float sc=uCowP[c].w; vec2 b=textureLod(uSdf,atlas(c,q),0.).rg; 
      float dk=max(b.x-(b.y*.42+.022),.004)*sc; if(b.x*sc<bs*bsc){ D=min(D,Db); Db=dk; bs=b.x;bsc=sc;br=b.y;best=c;bk=k;bq=q; } else D=min(D,dk);
      if(uCowR[c].w>.01&&q.y<.78){ vec2 e=vec2(q.x+.1-q.y*.10+.06,q.z)/vec2(.66,.40); float w=1.-smoothstep(.25,1.,dot(e,e)); if(w>0.){ rn=w*uCowR[c].w; rc=c; rq=q; } } }
    float ddn=0.; vec4 da; float dh=0.,drr=9.; vec2 drl=vec2(0.);
    if(dv&&t<df){ if(t<dn) D=min(D,dn-t+.002); else { vec3 p=ro+rd*t; dh=(p.y-uDev[0].y)/(uDev[9].y-uDev[0].y); da=devAt(dh); drl=p.xz-da.xz; float l=length(drl); float skirt=1.+2.3*exp(-dh*22.); drr=l/(da.w*skirt); D=min(D,max(.016,(l-da.w*skirt*1.15)*.8)); } }
    float minS=((best>=0?.019*bsc:.014)+t*.0009)*(1.+float(i)*.022); vec3 P=ro+rd*t; float ext=0.; vec3 src=vec3(0.);
    if(best>=0&&bs<.10){
      vec4 R=uCowR[best],L4=uCowL[best]; float full=R.z; float lod=clamp(log2(t*.55),0.,3.); float b1; float r=clamp(br,.03,.30); float b=billow(bq,L4.w,lod,b1);
      float topy=smoothstep(.35,1.,bq.y); float A=max(r*mix(.52,.76,topy),.024)*(1.12-.12*full)*mix(.35,1.,smoothstep(.015,.07,br));
      vec2 fz=textureLod(uN3,bq*1.9+vec3(L4.w,-uTime*.012,0.),lod).gb-.5; float sd=bs-A*(b-.50)+.003+(fz.x*.7+fz.y*.3)*mix(.062,.030,topy)*mix(.30,1.,smoothstep(.015,.07,br));
      float thin=1.-full; float wisp=0.;
      if(sd>.045) Db=max(Db,(sd-.03)*.8*bsc); else {
        wisp=textureLod(uN3,vec3(bq.x*1.3,bq.y*1.9-uTime*.004,bq.z*1.3)+L4.w,lod).g;
        // a hungry cloud shows its ribs, then its weave
        float barrel=smoothstep(.14,.2,br)*smoothstep(.35,.6,bq.y); float ribs=.5+.5*sin(bq.x*52.+bq.y*9.*sign(bq.x+.1)); 
        sd+=barrel*thin*thin*(.075*ribs*smoothstep(-.09,.0,bs)-.0);
        sd+=thin*thin*.16*smoothstep(.62,.30,wisp)*smoothstep(.03,.12,br)+(1.-L4.z)*(.03+.5*smoothstep(.75,.25,wisp));
        float edge=mix(.075,.022,topy)+.03*thin; float dn_=smoothstep(0.,edge,-sd)*mix(1.,.55+.45*smoothstep(.3,.6,wisp),(1.-topy)*.6+.4*thin);
        if(dn_>.002){
          float sg=95.*mix(.45,1.,full)*L4.z; ext=dn_*sg/bsc;
          vec2 od=textureLod(uLit,atlas(best,bq),0.).rg; vec3 lL=toLocal(uL,best); float tb; 
          float l1=0.; { vec3 q=bq+lL*.035; float s=textureLod(uSdf,atlas(best,q),0.).r; float bb=billow(q,L4.w,lod,tb); l1+=smoothstep(0.,edge,-(s-A*(bb-.5)))*.045; q=bq+lL*.09; s=textureLod(uSdf,atlas(best,q),0.).r; float b3=textureLod(uN3,q*.82+vec3(L4.w*3.1,-uTime*.006,L4.w*1.7),lod).r; l1+=smoothstep(0.,edge,-(s-A*(b3*1.05-.5)))*.07; }
          float O=(l1*.8+od.r*.55)*sg*.62; vec3 E=sunAt(P.y)*mix(1.,terrShadow(P),uLandSh); 
          float cav=smoothstep(.22,.72,b); vec3 sun=E*(.30+.86*cav)*(exp(-O)*ph0+.75*exp(-O*.40)*ph1+.27*exp(-O*.13)*ph2)*mix(1.,.8,L4.y)*3.8;
          float ao=exp(-od.g*sg*.16)*(.45+.55*smoothstep(.15,.75,b));
          float grd=1.-smoothstep(.0,1.0,bq.y); vec3 am=(up*(.35+.65*ao)*.85+hz*.28)*(.32+.68*ao)+uGroundC*(.25+.75*grd)*.55*(.4+.6*smoothstep(.15,.75,b));
          am*=mix(1.,.55,L4.y*(1.-.6*ao));
          vec3 fl=uFlashC*L4.x*exp(-length(bq-vec3(.0,.82,0.))*3.2)*(.4+1.3*b1);
          src=(sun+am+fl)*ext;
          // eyes and nostrils are only places where the cloud is thinner
          vec3 hd=uCowF[best].xyz,e=bq-uCowE[best].xyz; if(dot(e,e)<.16){ vec3 hr=normalize(vec3(-hd.z,0.,hd.x)),hu=cross(hr,hd); float u=dot(e,hd),v=dot(e,hu)*sign(hu.y),w_=abs(dot(e,hr)); float eye=smoothstep(.036,.012,length(vec3(u-.085,v-.050,max(0.,abs(w_-.105)-.03)*.8))); float nos=smoothstep(.026,.010,length(vec3(max(0.,abs(u-.335)-.05),v-.022,w_-.036))); src*=1.-.88*max(eye,nos*.8); }
        }
      }
    }
    float ds=max(min(D,Db),minS); if(rn>0.) ds=min(ds,.07*bsc+.02);
    if(rn>0.){ float st=textureLod(uN3,vec3(rq.x*2.6+rq.y*.22,rq.y*.22+uTime*.42,rq.z*2.6),0.).g; float s2=textureLod(uN3,vec3(rq.x*7.+rq.y*.3,rq.y*.5+uTime*.9,rq.z*7.),0.).g; float d=smoothstep(.34,.80,st+(rn-.55)*.45)*rn*(.25+1.3*s2)*(.35+.65*smoothstep(0.,.45,rq.y+.05)); float e=d*13./uCowP[rc].w; 
      vec3 E=sunAt(P.y)*mix(1.,terrShadow(P),uLandSh)*cloudShadow(P); vec3 c=E*(hg(cs,.72)*1.2+.045*ringIn+rb*(uIsMoon>.5?.08:.42))+(up+hz)*.34+uFlashC*uCowL[rc].x*.12; src+=c*e; ext+=e; }
    if(dv&&t>=dn&&t<=df&&drr<1.25){ float h=sat(dh); float tw=h*9.-uTime*(3.4-1.2*h); float ca=cos(tw),sa=sin(tw); vec2 q=mat2(ca,-sa,sa,ca)*drl/da.w; float n=textureLod(uN3,vec3(q*.34,h*1.1-uTime*.20),0.).g,n2=textureLod(uN3,vec3(q*.95,h*3.2-uTime*.5),0.).r; float ang=atan(drl.y,drl.x); float hel=.5+.5*sin(ang*2.-h*34.+uTime*5.2+n*5.);
      float sh=exp(-pow((drr-.72)/.22,2.))+.30*exp(-drr*drr*5.)+.9*exp(-h*20.)*(1.-smoothstep(.5,1.2,drr)); float d=sh*smoothstep(.40,.86,n*.62+n2*.42+hel*.22)*(1.-smoothstep(.95,1.25,drr))*smoothstep(1.02,.94,dh); float e=d*uDevB.w*34.*(1.+1.6*exp(-h*6.));
      vec3 E=sunAt(P.y)*mix(1.,terrShadow(P),uLandSh); float so=smoothstep(-.8,1.1,dot(normalize(drl),normalize(uL.xz)))*.75+.25; vec3 al=mix(vec3(.80,.47,.25),vec3(.93,.70,.48),h); vec3 c=al*(E*(hg(cs,.62)*1.5+.11)*so+(up+hz)*.42+uGroundC*.25*(1.-h)); src+=c*e; ext+=e; }
    if(ext>0.){ float a=1.-exp(-ext*ds); S+=T*a*src/ext; wd+=T*a*t; if(best>=0&&bs<.1) vel+=T*a*uCowV[best].xyz; wt+=T*a; T*=1.-a; }
    t+=ds*(.92+.16*fract(jit*7.31+float(i)*.618));
  }
  if(wt>0.){ dep=wd/wt; vel/=wt; } T=max(0.,(T-.03)/.97); col=vec4(S,T);
}`;
