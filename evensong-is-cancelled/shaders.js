// All GLSL. Shared chunks first, then one entry per program.
(() => {
  const D = EV.dims, f = x => Number(x).toFixed(4);
  const S = EV.SHADERS = {};
  const cellFn = `
vec2 cellUV(float i, vec2 q){ i=mod(i,8.); return (vec2(mod(i,4.),floor(i/4.))*vec2(.25,.5))+vec2(.004)+q*vec2(.242,.492); }`;

  const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
#define PI 3.14159265
#define sat(x) clamp(x,0.,1.)
uniform float uTime;
uniform vec3 uCam, uSun, uSunCol, uZen, uMid, uHorS, uHorA, uGnd, uWaterC;
uniform sampler2D uNoise;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ns(vec2 p){ return texture(uNoise,p).r; }
float fbm(vec2 p){ return texture(uNoise,p).r*.55+texture(uNoise,p*2.13+.37).r*.28+texture(uNoise,p*4.31+.71).r*.17; }
// Shore profile. Mirrored in sim.js as EV.groundH.
float groundH(vec2 p){
  float t=sat((p.y-150.)/270.), s=t*t*(3.-2.*t);
  return -62.*s-.002*(clamp(p.y,-250.,420.)-150.)+(sin(p.x*.031+p.y*.02)*1.2+sin(p.x*.07-p.y*.05)*.5)*s;
}
vec3 waterT(float d){ return exp(-vec3(.062,.021,.0165)*d); }
vec3 waterCol(vec3 d, float y){ return uWaterC*(.50+.62*sat(d.y*.9+.32))*exp(min(y,0.)*.010); }
// With the camera under water, fog goes on before the multisample resolve so that edges stay clean.
uniform float uClear, uWetCam;
vec3 murk(vec3 c, vec3 w){ if(uWetCam<.5) return c; vec3 d=w-uCam; float t=length(d); vec3 T=waterT(t*uClear); return c*T+waterCol(d/t,uCam.y)*(1.-T); }
`;

  const SKY = `
uniform sampler2D uPanoA, uPanoB; uniform float uPanoK;
vec3 pano(vec3 d, float lod){
  vec2 uv=vec2(atan(d.x,d.z)/(2.*PI)+.5, sqrt(max(d.y,0.))*.995+.0025);
  return mix(textureLod(uPanoA,uv,lod).rgb,textureLod(uPanoB,uv,lod).rgb,uPanoK);
}
vec3 fogColor(vec3 d){ return pano(normalize(vec3(d.x,.035,d.z)),4.)*.96; }
// Hand-tuned ambient: zenith, horizon by azimuth, bounce from the sand.
vec3 ambient(vec3 n, vec2 ao){
  float s=dot(n.xz,normalize(uSun.xz))*.5+.5;
  vec3 hor=mix(uHorA,uHorS,s*s);
  return mix(hor,mix(uMid,uZen,.6),sat(n.y*.6+.35))*ao.x+uGnd*ao.y;
}`;

  // Light thrown out through the windows. p is in the building's own frame, so the patterns move with it.
  const BEAMS = `
uniform sampler2D uGlassT, uRoseT; uniform vec4 uLit; // nave, rose, door, crypt
uniform vec3 uRoseL; uniform float uRoseA; uniform mat4 uInvBody;
${cellFn}
float bayAt(float z, out float u){
  float k; if(z<${f(D.nave0)}&&z>${f(D.cross0)}){ float q=(${f(D.nave0)}-z)/${f(D.bay)}; k=floor(q); u=fract(q)-.5; return k; }
  if(z<${f(D.cross1)}&&z>${f(D.apse)}){ float q=(${f(D.cross1)}-z)/${f(D.bay)}; k=5.+floor(q); u=fract(q)-.5; return k; }
  u=9.; return -1.;
}
vec3 sq(vec3 c){ return c*c*1.25; }
vec3 beams(vec3 p){
  vec3 c=vec3(0.); float ax=abs(p.x), sg=sign(p.x);
  if(uLit.x>.003){
    if(ax>${f(D.W1 + 0.4)}){
      float zc=clamp(p.z,-26.,26.), j0=floor((28.-zc)/6.6);
      for(int i=-1;i<=1;i++){
        float zl=28.-(j0+float(i)+.5)*6.6; vec3 L=vec3(0.,13.5,zl), d=p-L; float u,k; vec2 q;
        float t=${f(D.W2)}/ax;
        if(t<1.){ q=L.zy+d.zy*t; k=bayAt(q.x,u); float v=(q.y-3.)/6.54, uu=u*6.6/3.4;
          if(k>=0.&&v>0.&&v<1.&&abs(uu)<.5) c+=sq(textureLod(uGlassT,cellUV(mod(k+(sg<0.?2.:0.),4.),vec2(.5+uu*sg,v)),2.2).rgb)*smoothstep(1.,.62,v+abs(uu))*(620./(90.+dot(d,d)*.62)); }
        t=${f(D.W1)}/ax;
        if(t<1.){ q=L.zy+d.zy*t; k=bayAt(q.x,u); float v=(q.y-16.)/9.2, uu=u*6.6/4.8;
          if(k>=0.&&v>0.&&v<1.&&abs(uu)<.5) c+=sq(textureLod(uGlassT,cellUV(4.+mod(k+(sg<0.?2.:0.),4.),vec2(.5+uu*sg,v)),2.2).rgb)*(520./(90.+dot(d,d)*.62)); }
      }
      if(ax>20.){ vec3 L=vec3(0.,17.,-11.5), d=p-L; float t=20./ax; vec2 q=L.zy+d.zy*t; vec2 w=vec2((q.x+11.5)/8.*-sg,(q.y-7.)/16.);
        if(abs(w.x)<.5&&w.y>0.&&w.y<1.&&w.y+abs(w.x)*.8<1.12) c+=sq(textureLod(uGlassT,cellUV(sg>0.?5.:6.,vec2(.5+w.x,w.y)),1.8).rgb)*(900./(120.+dot(d,d)*.62)); }
    }
    vec2 e=vec2(p.x,p.z-(${f(D.apse)})); float r=length(e);
    if(e.y<0.&&r>7.){ vec3 L=vec3(0.,17.,${f(D.apse)}); vec3 d=p-L; float y=17.+d.y*6.5/r; float a=atan(-e.y,e.x)/(PI/5.), i=floor(a); vec2 w=vec2(-(fract(a)-.5)*1.5,(y-14.5)/10.4);
      if(abs(w.x)<.5&&w.y>0.&&w.y<1.) c+=sq(textureLod(uGlassT,cellUV(4.+mod(i,4.),vec2(.5+w.x,w.y)),2.2).rgb)*(700./(90.+dot(d,d)*.62)); }
    c*=uLit.x;
  }
  if(p.z>${f(D.rose.z + 0.3)}){
    if(uLit.y>.003){ vec3 d=p-uRoseL; float t=(${f(D.rose.z)}-uRoseL.z)/d.z; vec2 q=(uRoseL.xy+d.xy*t-vec2(0.,${f(D.rose.y)}))/${f(D.rose.r)}; float r=length(q);
      if(r<1.){ float ca=cos(uRoseA),sa=sin(uRoseA); q=vec2(ca*q.x+sa*q.y,-sa*q.x+ca*q.y); c+=sq(textureLod(uRoseT,q*.5+.5,1.6).rgb)*uLit.y*smoothstep(1.,.96,r)*(2600./(260.+dot(d,d)*.55)); } }
    if(uLit.z>.003){ vec3 L=vec3(0.,9.,14.), d=p-L; float t=(39.-L.z)/d.z; vec2 q=L.xy+d.xy*t; float w=2.5*sat((9.4-q.y)*.35);
      if(q.y>0.&&abs(q.x)<w) c+=vec3(1.,.62,.27)*uLit.z*smoothstep(w,w-.5,abs(q.x))*(420./(60.+dot(d,d)*.6)); }
  }
  if(p.y<-.6&&uLit.w>.003){ vec2 q=vec2(max(abs(p.x)-8.,0.),max(abs(p.z-2.)-26.,0.)); c+=vec3(1.,.55,.2)*uLit.w*.5/(1.+dot(q,q)*.05+(p.y+4.)*(p.y+4.)*.02); }
  return c;
}
// Low light falling the other way, in through the south windows and down across the nave.
uniform float uShaft;
vec3 shafts(vec3 p){
  if(uShaft<.003||abs(p.x)>11.5||p.y<-.2||p.y>25.||p.z>37.||p.z<-38.) return vec3(0.);
  float t=(5.9-p.x)/1.0; if(t<0.) return vec3(0.); vec2 q=vec2(p.z+t*.16,p.y+t*1.68); float u,k=bayAt(q.x,u), v=(q.y-16.)/9.2, uu=u*6.6/4.8;
  if(k<0.||v<0.||v>1.||abs(uu)>.5||v+abs(uu)>1.28) return vec3(0.);
  float m=.55+.9*texture(uNoise,vec2(q.x*.05,uTime*.012+q.y*.01)).r;
  return sq(textureLod(uGlassT,cellUV(4.+mod(k,4.),vec2(.5+uu,v)),1.5).rgb)*uShaft*m;
}
vec3 bodyLocal(vec3 w){ return (uInvBody*vec4(w,1.)).xyz; }`;

  const SHADOW = `
uniform sampler2DShadow uShadow; uniform mat4 uShadowM; uniform float uShadowOn;
float shadow(vec3 w, vec3 n, float j){
  if(uShadowOn<.5) return 1.;
  vec3 q=(uShadowM*vec4(w+n*.35,1.)).xyz*.5+.5; if(any(greaterThan(abs(q.xy-.5),vec2(.495)))) return 1.; q.z=min(q.z,.9995);
  float s=0.; for(int i=0;i<5;i++){ float a=(float(i)+j)*2.4, r=sqrt((float(i)+.5)/5.)*.0016; s+=texture(uShadow,vec3(q.xy+vec2(cos(a),sin(a))*r,q.z-.0009)); }
  return s*.2;
}
float shadow1(vec3 w){ if(uShadowOn<.5) return 1.; vec3 q=(uShadowM*vec4(w,1.)).xyz*.5+.5; if(any(greaterThan(abs(q.xy-.5),vec2(.495)))) return 1.; q.z=min(q.z,.9995); return texture(uShadow,vec3(q.xy,q.z-.001)); }`;

  const CAUSTIC = `
float caustic(vec2 p){ float a=texture(uNoise,p*.035+uTime*vec2(.006,.004)).g, b=texture(uNoise,p*.041-uTime*vec2(.005,.007)).g; float c=1.-abs(a-b)*5.; return pow(sat(c),5.)*2.6; }
// Daylight that makes it down to depth y (negative).
vec3 sunAt(vec3 w){ return w.y>0.?vec3(1.):waterT(-w.y*1.25)*(.35+caustic(w.xz+uSun.xz*w.y*.6)); }
vec3 ambAt(float y){ return y>0.?vec3(1.):waterT(-y*.55)*.9; }`;

  const FULL = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;
  S.full = FULL;

  // ---- one-off textures ------------------------------------------------------
  S.noise = `#version 300 es
precision highp float; out vec4 o; uniform vec2 uRes;
vec2 h2(vec2 p){ p=mod(p,vec2(256.)); vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return -1.+2.*fract((q.xx+q.yz)*q.zy); }
float gn(vec2 p, float per){ vec2 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.); 
  #define G(a) dot(h2(mod(i+a,per)+per*3.),f-a)
  return mix(mix(G(vec2(0,0)),G(vec2(1,0)),u.x),mix(G(vec2(0,1)),G(vec2(1,1)),u.x),u.y); }
float fb(vec2 p,float per){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*gn(p*per,per); per*=2.; a*=.5; } return s; }
float wo(vec2 p,float per){ p*=per; vec2 i=floor(p),f=fract(p); float d=1.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y), q=h2(mod(i+g,per)+91.)*.5+.5; d=min(d,length(g+q-f)); } return d; }
void main(){ vec2 p=gl_FragCoord.xy/uRes; o=vec4(fb(p,6.)*.95+.5, fb(p+.37,8.)*.95+.5, wo(p,20.), fb(p+.7,24.)*.95+.5); }`;

  // Sky panorama: azimuth by sqrt(elevation). Mackerel sky, naturally.
  S.pano = COMMON + `
out vec4 o; uniform vec2 uRes; uniform vec3 uCloudL, uCloudD; uniform vec4 uCloud; // cover, sun glow, stars, wind
float layer(vec2 p, out float big){
  vec2 w=vec2(fbm(p*.045+3.1),fbm(p*.045+7.7))-.5; p+=w*2.4;
  big=fbm(p*.03+uCloud.w*.5);
  float row=sin(p.x*3.1+p.y*1.1+w.x*9.)*.5+.5;
  float cell=texture(uNoise,p*.075*vec2(1.,.62)).b, fine=fbm(p*.32);
  float d=(big-.5)*2.1+uCloud.x-.52+(1.-cell)*.55+row*.24-.42+(fine-.5)*.75;
  return smoothstep(.02,.62,d);
}
void main(){
  vec2 uv=gl_FragCoord.xy/uRes; float az=(uv.x-.5)*2.*PI, y=uv.y*uv.y; vec3 d=vec3(sin(az)*sqrt(1.-y*y),y,cos(az)*sqrt(1.-y*y));
  float sa=dot(d,uSun), side=dot(normalize(d.xz),normalize(uSun.xz))*.5+.5;
  vec3 hor=mix(uHorA,uHorS,pow(side,2.2));
  vec3 c=mix(hor,uMid,smoothstep(0.,.26,y)); c=mix(c,uZen,smoothstep(.16,.8,y));
  // Glow around the sun, squashed along the horizon.
  float el=asin(clamp(uSun.y,-1.,1.)), ga=acos(clamp(side*2.-1.,-1.,1.)); vec2 g=vec2(ga*.55,(asin(y)-max(el,-.02))*1.5);
  c+=uSunCol*uCloud.y*(.16*exp(-dot(g,g)*9.)+.10*exp(-length(g)*3.2));
  // Stars.
  if(uCloud.z>.01){ vec2 q=vec2(az*150.*sqrt(1.-y*y),asin(y)*150.); vec2 i=floor(q); float h=hash(i); vec2 o2=vec2(hash(i+3.),hash(i+7.))-.5; float s=smoothstep(.12+.1*h,.0,length(fract(q)-.5-o2*.6))*step(.955,h)*(.25+3.*pow(hash(i+1.),6.)); vec2 mw=vec2(az*.8+y*1.4,y*2.); float band=exp(-pow((az*.42-.55+(y-.4)*1.1),2.)*9.); c+=uCloud.z*(vec3(.8,.9,1.)*s*(1.+band*1.5)+vec3(.05,.055,.085)*band*fbm(mw*.22)*1.7); }
  // High cloud.
  vec2 p=d.xz/(y+.075)*2.7+vec2(uCloud.w*3.,uCloud.w); float big; float a=layer(p,big);
  if(a>.001){
    vec2 sd=normalize(uSun.xz+1e-4)*mix(.16,.42,sat(1.-uSun.y*2.)); float b2; float s1=layer(p+sd,b2), s2=layer(p+sd*2.6,b2);
    float lit=exp(-(s1*.9+s2*.9)*1.15), thin=1.-a;
    vec3 cl=mix(uCloudD,uCloudL,lit*.9+thin*.22); cl+=uCloudL*pow(sat(sa),7.)*(.5*lit+thin*.6);
    float fade=smoothstep(.0,.11,y); cl=mix(hor*.94,cl,fade*.94+.0);
    c=mix(c,cl,a*(.93*fade+.07));
  }
  // Cirrus above, long low bars near the horizon.
  float ci=smoothstep(.5,.86,fbm(p*vec2(.035,.012)+11.)+(.5-big)*.3)*smoothstep(.03,.3,y)*(1.-a); c=mix(c,uCloudL*.9+c*.2,ci*.38);
  float bar=smoothstep(.52,.72,fbm(vec2(az*.32+uCloud.w*.12,y*7.)))*smoothstep(.004,.03,y)*smoothstep(.19,.06,y); c=mix(c,mix(uCloudD,hor,.25),bar*.62);
  c=mix(c,hor,exp(-y*70.)*.6);
  o=vec4(max(c,0.),1.);
}`;

  // ---- occlusion bake --------------------------------------------------------
  S.depthV = `#version 300 es
layout(location=0) in vec3 aP; uniform mat4 uMVP; void main(){ gl_Position=uMVP*vec4(aP,1.); }`;
  S.depthF = `#version 300 es
precision mediump float; void main(){}`;
  S.bakeV = `#version 300 es
precision highp float; precision highp sampler2DShadow;
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; uniform mat4 uMVP; uniform vec3 uDir; uniform vec2 uRes; uniform sampler2DShadow uD; out vec4 vC;
void main(){ int w=int(uRes.x); vec2 px=vec2(gl_VertexID%w,gl_VertexID/w); gl_Position=vec4((px+.5)/uRes*2.-1.,0.,1.); gl_PointSize=1.;
  vec3 n=normalize(aN.xyz); float c=max(dot(n,uDir),0.); vec4 q=uMVP*vec4(aP+n*.12+uDir*.05,1.); float v=c>0.?textureLod(uD,vec3(q.xy*.5+.5,q.z*.5+.5-.0006),0.):0.;
  vC=uDir.y>=0.?vec4(c*v,0.,c,0.):vec4(0.,c*v,c,0.); }`;
  S.bakeF = `#version 300 es
precision highp float; in vec4 vC; out vec4 o; void main(){ o=vC; }`;

  // ---- solid objects ---------------------------------------------------------
  S.objV = COMMON + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec2 aT; layout(location=3) in vec2 aAO;
uniform mat4 uVP, uModel; uniform float uSway;
out vec3 vW,vL,vN,vLN; out vec2 vT,vAO; flat out int vM;
void main(){ vec3 p=aP; vLN=aN.xyz; vM=int(aN.w*127.+.5);
  if(uSway>0.){ float k=sat((1.6-p.y)/1.6); p.x+=sin(uTime*4.4+p.y*3.)*.05*k; p.z-=(.10+.06*sin(uTime*5.1+p.x*6.+p.y*4.))*k*k*uSway; }
  vL=p; vec4 w=uModel*vec4(p,1.); vW=w.xyz; vN=mat3(uModel)*aN.xyz; vT=aT; vAO=aAO; gl_Position=uVP*w; }`;
  S.objF = COMMON + SKY + BEAMS + SHADOW + CAUSTIC + `
in vec3 vW,vL,vN,vLN; in vec2 vT,vAO; flat in int vM; out vec4 o;
uniform vec4 uLantern; uniform vec4 uClip; uniform float uPart, uFogIn, uBell; uniform vec3 uLampCol; uniform float uWet;
float line(float x, float w){ float a=fwidth(x); float d=abs(fract(x-.5)-.5); return (1.-smoothstep(w,w+a*1.5+.001,d))*sat(1.4-a*2.2); }
void main(){
  if(dot(vec4(vW,1.),uClip)<0.) discard;
  vec3 V=normalize(uCam-vW), N=normalize(vN); if(dot(N,V)<0.&&vM!=0) N=-N; vec3 l=vL; vec3 an=abs(normalize(vLN));
  float dist=length(uCam-vW), j=ign(gl_FragCoord.xy); vec3 alb, emi=vec3(0.); float spec=0., gloss=30.; bool inside=false; vec2 ao=vAO;
  bool under=vW.y<0.;
  vec2 wp=an.y>.7?l.xz:(an.x>an.z?l.zy:l.xy);
  float n1=ns(wp*.021), n2=ns(wp*.17+.3), n3=ns(vec2(wp.x*.31,wp.y*.021));
  if(vM==0||vM==8){
    vec2 b=wp/vec2(.92,.40); float row=floor(b.y); b.x+=.5*mod(row,2.)+hash(vec2(row,3.))*.3; float id=hash(vec2(floor(b.x),row));
    float jt=an.y>.7?0.:max(line(b.x,.013),line(b.y,.03));
    alb=mix(vec3(.66,.625,.55),vec3(.80,.775,.715),n1+.15); alb*=.89+.17*id*sat(1.3-fwidth(b.x)*1.4); alb*=1.-.20*jt; alb*=.88+.24*n2;
    if(vM==0){ ao*=mix(.72,1.,sat((ao.x+ao.y)*1.25)); float st=smoothstep(.44,.74,n3)*(1.-an.y); alb=mix(alb,alb*vec3(.66,.64,.62),st*.75); float occ=1.-sat(vAO.x+vAO.y); alb=mix(alb,alb*vec3(.63,.56,.47),smoothstep(.35,.95,occ)*.8);
      alb=mix(alb,vec3(.60,.53,.30),smoothstep(.62,.8,n2)*smoothstep(.45,.7,n1)*.32);
      if(uPart>.5&&uPart<1.5){ float g=smoothstep(-14.,-22.,l.y+n1*5.); alb=mix(alb,vec3(.46,.42,.33),g*.7); } }
    else { alb=mix(alb,vec3(.93,.87,.74),.5); inside=true; }
  } else if(vM==1){ float sm=line((an.z>an.x?l.x:l.z)/.72,.045); alb=mix(vec3(.20,.37,.35),vec3(.42,.62,.56),smoothstep(.3,.75,n3*.6+n2*.4)); alb=mix(alb,vec3(.16,.17,.17),smoothstep(.55,.75,n1)*.45); alb*=1.-.4*sm; spec=.12; gloss=18.; }
  else if(vM==2||vM==3){ vec2 uv=vT; vec3 g=(vM==2?texture(uGlassT,uv):texture(uRoseT,uv)).rgb; alb=g*.10+.012; float w=.8+.35*n2; float lit=vM==2?uLit.x:uLit.y;
    float fr=pow(1.-sat(dot(N,V)),4.); emi=g*g*lit*w*(vM==2?5.2:7.5)+g*lit*.35; if(!under) emi+=pano(reflect(-V,normalize(N+.05*(vec3(n2,n1,n3)-.5))),3.)*(.05+.5*fr)*.55; }
  else if(vM==4){ vec2 q=wp*vec2(.082,.115)+(vec2(ns(wp*.2),ns(wp*.2+.5))-.5)*.02; float d1=texture(uNoise,q).b, d2=texture(uNoise,q+vec2(.004,.006)).b; float st=smoothstep(.62,.36,d1), tone=ns(floor(q*20.)*.137+.11);
    alb=mix(vec3(.60,.56,.47),mix(vec3(.30,.28,.25),vec3(.66,.63,.57),smoothstep(.3,.7,tone+n2*.5-.25)),st); alb*=.70+.55*ns(wp*.5); alb*=1.+clamp((d2-d1)*2.6,-.45,.45); alb=mix(alb,vec3(.10,.10,.105),st*smoothstep(.60,.72,ns(floor(q*20.)*.31))*.8); alb*=.75+.35*n1; spec=.04+.12*uWet; alb*=mix(1.,.6,uWet); }
  else if(vM==5){ alb=mix(vec3(.17,.09,.05),vec3(.33,.19,.10),ns(wp*vec2(.5,.04)))*(.7+.5*line(wp.x/.32,.0)+.1); spec=.05; inside=l.y<30.; }
  else if(vM==6){ alb=vec3(.62,.38,.12)*(.6+.6*n2); spec=.9; gloss=60.; inside=l.y<30.&&uPart<.5; }
  else if(vM==7){ vec2 q=l.xz/1.1; vec2 i=floor(q); float ck=mod(i.x+i.y,2.); alb=mix(vec3(.10,.13,.14),vec3(.80,.74,.62),ck)*(.8+.3*hash(i)); vec2 c=l.xz-vec2(0.,-11.5); float r=length(c); if(r<5.2){ float rg=floor(r/.52), a=atan(c.y,c.x); float wall=step(.72,fract(r/.52)); float gap=step(.13,abs(mod(a+rg*2.4,2.*PI)-PI)/(1.+0.)); alb=mix(vec3(.78,.70,.56),vec3(.16,.12,.12),wall*gap); } spec=.35; gloss=70.; inside=true; }
  else if(vM==9){ alb=vec3(.1); emi=vec3(1.,.58,.2)*uLampCol.r*14.; }
  else if(vM==10){ alb=vec3(.030,.075,.24)*(.7+.7*n2); vec2 q=l.xz*1.05; vec2 i=floor(q), ff=fract(q)-.5-(vec2(hash(i),hash(i+9.))-.5)*.45; float a=atan(ff.y,ff.x), st=smoothstep(.17,.11,length(ff)*(1.+.42*cos(a*5.+hash(i)*6.))); alb=mix(alb,vec3(1.,.70,.24),st); emi=vec3(.9,.55,.16)*st*.10*uLampCol.r; inside=true; }
  else if(vM==11){ alb=vec3(.035,.03,.045)*(1.+n2); } else if(vM==12) alb=l.y>1.64&&l.z<.03?vec3(.55,.54,.52):vec3(.66,.44,.33); else if(vM==14) alb=vec3(.80,.78,.73)*(.85+.2*n2);
  else alb=vec3(.02);
  if(uPart>.5) inside=false;
  vec3 sunV=uSunCol*sunAt(vW)*max(dot(N,uSun),0.)*step(.02,ao.x+ao.y+(uPart>.5?1.:0.));
  float sh=sunV.x+sunV.y>.0005?shadow(vW,N,j):0.; if(inside) sh*=.25;
  vec3 am=ambient(N,ao)*ambAt(vW.y);
  if(under) am=mix(am,uWaterC*(ao.x*(N.y*.5+.75)+ao.y*.35),sat(-vW.y*.12));
  vec3 c=alb*(sunV*sh+am);
  if(inside&&uLampCol.r>.001){
    vec3 s=vec3(0.), nn=normalize(vLN)*sign(dot(normalize(vN),V)*1e3+1e-3); float zs[8]=float[8](24.7,18.1,11.5,4.9,-1.7,-11.5,-21.3,-27.9);
    for(int i=0;i<8;i++){ vec3 d=vec3(0.,12.2,zs[i])-l; d.x-=sign(l.x)*min(abs(l.x),9.)*step(6.4,abs(l.x)); float r2=dot(d,d); float nl=dot(normalize(d),nn); s+=vec3(1.,.55,.21)*sat(nl*.8+.2)/(4.+r2*1.05)*(abs(l.x)>6.4?.55:1.); }
    { vec3 d=vec3(0.,4.,-30.5)-l; s+=vec3(1.,.62,.28)*sat(dot(normalize(d),nn)*.8+.2)*1.3/(5.+dot(d,d)); }
    c+=alb*s*uLampCol*12.5;
    c+=alb*shafts(l+nn*.05)*sat(dot(nn,normalize(vec3(1.,1.68,.16))))*4.2;
  }
  if(!inside||l.y<0.){ vec3 q=bodyLocal(vW); if(uPart>.5||q.z>38.||q.y<0.) { vec3 b=beams(q); c+=alb*b*(uPart>.5?.34:.22); } }
  if(uPart<.5&&vM==0){ float y=l.y; vec2 e=vec2(max(abs(l.x)-6.,0.),max(l.z-38.,-3.)); c+=alb*vec3(1.,.55,.24)*uLit.z*sat(dot(N,normalize(vec3(-l.x,3.-y,0.)))*.5+.6)*2.6/(1.+dot(vec3(l.x*.6,(y-3.)*.4,l.z-37.),vec3(l.x*.6,(y-3.)*.4,l.z-37.))*.22)*step(33.,l.z); }
  vec3 dl=uLantern.xyz-vW; float r2=dot(dl,dl); c+=alb*vec3(1.,.55,.2)*uLantern.w*sat(dot(N,normalize(dl))*.6+.4)/(1.+r2*.9);
  if(spec>0.){ vec3 R=reflect(-V,N); vec3 e=under?uWaterC:pano(vec3(R.x,abs(R.y),R.z),4.); vec3 sc=vM==6?alb*1.6:vec3(1.); c+=sc*spec*(e*.55*(ao.x+ao.y+(uPart>.5?.6:0.))+(inside?uLampCol*vec3(1.,.6,.27)*.10:vec3(0.))+uSunCol*sh*pow(sat(dot(R,uSun)),gloss)*2.); }
  if(uPart>1.5&&uPart<2.5&&(vM==5||vM==6)) c+=alb*vec3(1.,.56,.24)*uLit.z*.55; // doors and bells by lamplight
  c+=emi;
  if(uFogIn>.5){ vec3 d=normalize(vW-uCam); float fg=1.-exp(-dist*uGnd.b*0.-dist*.0011); c=mix(c,fogColor(d),fg); }
  o=vec4(murk(min(c,vec3(60.)),vW),1.);
}`;

  // ---- ground, cliffs --------------------------------------------------------
  S.groundV = COMMON + `
layout(location=0) in vec2 aP; uniform mat4 uVP; out vec3 vW;
void main(){ vW=vec3(aP.x,groundH(aP),aP.y); gl_Position=uVP*vec4(vW,1.); }`;
  S.groundF = COMMON + SKY + BEAMS + SHADOW + CAUSTIC + `
in vec3 vW; out vec4 o; uniform sampler2D uRefl, uTrail; uniform vec2 uRes; uniform vec4 uLantern; uniform float uReflOn; uniform mat4 uBody;
float H(vec2 p, float d){
  float a=fbm(p*.011)*1.0, r=0.; vec2 w=(vec2(ns(p*.013),ns(p*.013+.5))-.5)*7.;
  float amp=smoothstep(.35,.62,ns(p*.006+.2)); float k=sat(1.-d/70.); k*=k;
  r=(sin((p.y+w.x)*4.4+sin((p.x+w.y)*.9)*.9)*.5+.5)*amp*.030*k;
  return r+(ns(p*.07)-.5)*.05*k;
}
void main(){
  vec3 V=normalize(uCam-vW); float dist=length(uCam-vW); vec2 p=vW.xz; float j=ign(gl_FragCoord.xy);
  bool under=vW.y<-.02; float e=.06+dist*.0015;
  float h0=H(p,dist); vec2 g=vec2(H(p+vec2(e,0.),dist)-h0,H(p+vec2(0.,e),dist)-h0)/e;
  vec4 tr=vec4(0.); vec2 tuv=(p+vec2(210.,215.))/420.; if(all(greaterThan(tuv,vec2(0.)))&&all(lessThan(tuv,vec2(1.)))){ vec2 px=vec2(1./2048.); float t0=texture(uTrail,tuv).r; tr.x=t0; tr.yz=vec2(texture(uTrail,tuv+vec2(px.x,0.)).r-t0,texture(uTrail,tuv+vec2(0.,px.y)).r-t0)/(420./2048.); }
  float pool=ns(p*.0043+.13)*.62+ns(p*.019)*.38; // where water stands
  float shore=smoothstep(105.,150.,p.y);
  float level=smoothstep(.43,.60,pool+shore*.25)*.058;
  float wetF=smoothstep(-.012,.012,level-h0+tr.x*.4);     // under a film of water
  vec2 gg=mix(g,g*.03,wetF)-tr.yz*mix(.55,.06,wetF)*1.4;
  if(wetF>.01&&!under){ vec2 q=p*.11; gg+=wetF*(vec2(ns(q+uTime*.013),ns(q+.5-uTime*.011))-.5)*.035; }
  vec3 N=normalize(vec3(-gg.x,1.,-gg.y));
  vec3 alb=mix(vec3(.52,.455,.365),vec3(.72,.665,.57),fbm(p*.021)); alb*=.86+.26*ns(p*.9); alb*=mix(.80,.52,wetF); alb=mix(alb,alb*vec3(.72,.70,.66),sat(tr.x)*.7);
  float fl=smoothstep(.09,.05,texture(uNoise,p*.021).b)*step(.52,ns(p*.031+.4)); alb=mix(alb,vec3(.86,.84,.79),fl*.8*(1.-wetF)); // chalk pebbles
  if(under){ float r=sin(p.y*1.1+sin(p.x*.23)*2.+ns(p*.02)*12.); alb=mix(vec3(.60,.57,.46),vec3(.80,.78,.68),r*.5+.5)*(.75+.5*ns(p*.06)); N=normalize(vec3(-g.x*.5+cos(p.x*.23)*.05,1.,-cos(p.y*1.1+sin(p.x*.23)*2.+ns(p*.02)*12.)*.22)); }
  float sh=shadow(vW,vec3(0.,1.,0.),j); vec3 q=bodyLocal(vW);
  // Soft occlusion under the body.
  vec2 bx=vec2(max(abs(q.x)-10.,0.),max(abs(q.z-2.)-34.,0.)); float hgt=max(-q.y,0.); float occ=1.-.78*exp(-dot(bx,bx)/(30.+hgt*hgt*1.3))*exp(-hgt*.028);
  vec3 sun=uSunCol*sunAt(vW)*max(dot(N,uSun),0.)*sh; vec3 am=ambient(N,vec2(occ,0.))*ambAt(vW.y);
  if(under) am=mix(am,uWaterC*1.1*occ,sat(-vW.y*.12));
  vec3 bm=beams(q); vec3 dl=uLantern.xyz-vW; vec3 lan=vec3(1.,.52,.18)*uLantern.w*sat(normalize(dl).y+.15)/(1.+dot(dl,dl)*.55);
  vec3 c=alb*(sun+am+bm*.62+lan);
  if(!under){
    vec3 R=reflect(-V,N); R.y=abs(R.y)+.002; R=normalize(R); float fr=.02+.98*pow(1.-sat(dot(N,V)),5.);
    float rough=mix(2.6,.0,wetF); vec2 uv=gl_FragCoord.xy/uRes; uv+=vec2(gg.x,gg.y)*vec2(.10,.16)*sat(12./dist+.12);
    vec3 rf=pano(R,mix(5.,.6,wetF)); if(uReflOn>.5){ vec4 t=textureLod(uRefl,uv,rough); rf=mix(rf,t.rgb/max(t.a,.02),sat(t.a*1.02)); }
    float k=mix(fr*.34+.012,min(1.,fr*1.05+.035),wetF); k*=1.-.35*sat(tr.x)*(1.-wetF);
    c=mix(c,rf,k);
    vec3 Hh=normalize(V+uSun); c+=uSunCol*sh*pow(sat(dot(N,Hh)),mix(40.,900.,wetF))*mix(.12,7.,wetF)*smoothstep(-.02,.05,uSun.y);
    // Wash running up the sand.
    float ed=p.y+ns(p*vec2(.02,.0)+uTime*.01)*9.+sin(uTime*.42+p.x*.03)*1.6-151.5; float fo=smoothstep(.55,.75,ns(p*.23+uTime*.02)+.2*exp(-abs(ed)*.9)); c=mix(c,vec3(.92)*(uHorA*.5+uMid*.5+uSunCol*.18*sh),fo*exp(-ed*ed*.35)*.8);
  }
  o=vec4(murk(min(c,vec3(40.)),vW),1.);
}`;
  S.cliffV = COMMON + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=2) in vec2 aT; uniform mat4 uVP; out vec3 vW,vN; out vec2 vT; void main(){ vW=aP; vN=aN.xyz; vT=aT; gl_Position=uVP*vec4(aP,1.); }`;
  S.cliffF = COMMON + SKY + `
in vec3 vW,vN; in vec2 vT; out vec4 o; uniform vec4 uClip; uniform float uFogIn;
void main(){ if(dot(vec4(vW,1.),uClip)<0.) discard; vec3 N=normalize(vN); float x=vW.x+vW.z*.4, y=vW.y;
  float rib=fbm(vec2(x*.012,y*.0016)), sm=fbm(vec2(x*.05,y*.012)); N=normalize(N+vec3((rib-.5)*1.6,(sm-.5)*.5,0.));
  vec3 ch=mix(vec3(.52,.51,.47),vec3(.84,.83,.78),smoothstep(.25,.75,sm*.6+rib*.5)); float st=smoothstep(.75,1.,sin(y*.75+sm*5.)*.5+.5); ch*=1.-.13*st; ch=mix(ch,vec3(.62,.55,.40),smoothstep(.58,.75,fbm(vec2(x*.03,y*.006)+3.))*.4);
  vec3 gr=mix(vec3(.085,.105,.045),vec3(.21,.20,.10),fbm(vW.xz*.011)); vec3 alb=mix(ch,gr,smoothstep(.35,.6,vT.y+(sm-.5)*.25)); alb=mix(alb,vec3(.75,.72,.66),smoothstep(9.,1.,y+sm*8.)*.6);
  vec3 c=alb*(uSunCol*max(dot(N,uSun),0.)+ambient(N,vec2(.72+.25*N.y,.3))*(.75+.5*rib));
  if(uFogIn>.5){ vec3 d=normalize(vW-uCam); c=mix(c,fogColor(d),1.-exp(-length(vW-uCam)*.0011)); }
  o=vec4(c,1.); }`;
  S.skyV = `#version 300 es
uniform mat4 uInvVP; uniform vec3 uCam; out vec3 vD; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; vec4 q=uInvVP*vec4(p,1.,1.); vD=q.xyz/q.w-uCam; gl_Position=vec4(p,.999999,1.); }`;
  S.skyF = COMMON + SKY + `
in vec3 vD; out vec4 o; uniform float uDisc;
void main(){ vec3 d=normalize(vD); if(uWetCam>.5){ o=vec4(waterCol(d,uCam.y),1.); return; } vec3 c=pano(d,0.); if(d.y<0.) c=pano(vec3(d.x,.0,d.z),2.)*exp(d.y*3.);
  float a=acos(clamp(dot(d,uSun),-1.,1.)); c+=uSunCol*uDisc*smoothstep(.0135,.0118,a)*9.*smoothstep(-.004,.004,d.y); o=vec4(min(c,vec3(60.)),1.); }`;

  // ---- creatures -------------------------------------------------------------
  S.fishV = COMMON + BEAMS + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aN; layout(location=4) in vec4 iPos; layout(location=5) in vec4 iDir; // pos+size, dir+phase
layout(location=6) in vec2 iMouth; uniform mat4 uVP; out vec3 vW,vN,vP,vB,vSh; flat out float vS; out float vO;
void main(){ vO=iMouth.x; vec3 p=aP; float t=sat(.5-p.x); float ph=iDir.w; 
  float w=sin(ph-t*4.2)*(.02+.13*t*t)*iMouth.y; p.z+=w; float sl=-cos(ph-t*4.2)*4.2*(.02+.13*t*t)*iMouth.y; vec3 n=aN.xyz; n.x+=n.z*sl*-1.;
  if(p.x>.30){ float k=(p.x-.30)/.2; p.y+=(aP.y<-.004?-1.:.4)*k*iMouth.x*.10; }
  vec3 X=normalize(iDir.xyz), Z=normalize(cross(X,vec3(0.,1.,0.))+vec3(0.,0.,1e-4)), Y=cross(Z,X); mat3 B=mat3(X,Y,Z);
  vP=aP; vW=iPos.xyz+B*(p*iPos.w*smoothstep(.9,2.3,length(iPos.xyz-uCam))); vN=B*n; vS=fract(ph*.1591+iPos.w*7.); vec3 bl=bodyLocal(iPos.xyz); vB=beams(bl); vSh=shafts(bodyLocal(vW)); gl_Position=uVP*vec4(vW,1.); }`;
  S.fishF = COMMON + SKY + CAUSTIC + `
in vec3 vW,vN,vP,vB,vSh; flat in float vS; in float vO; out vec4 o; uniform mat4 uInvBody; uniform vec3 uLampCol;
void main(){ vec3 V=normalize(uCam-vW), N=normalize(vN); if(dot(N,V)<0.) N=-N; vec3 q=vP; float up=q.y*7.;
  vec2 sc=vec2(q.x*62.,q.y*70.); sc.x+=.5*mod(floor(sc.y),2.); vec2 f=fract(sc)-.5; float scale=1.-smoothstep(.2,.55,length(f))*.35*sat(1.3-fwidth(sc.x)*1.2);
  vec3 back=vec3(.16,.19,.13), side=vec3(.74,.76,.74), belly=vec3(.93,.92,.88); vec3 alb=mix(belly,side,smoothstep(-.6,-.1,up)); alb=mix(alb,back,smoothstep(.12,.62,up+.1*sin(q.x*40.))); alb*=scale;
  float latl=smoothstep(.012,.0,abs(q.y-.018+.03*sin(q.x*3.))); alb=mix(alb,vec3(.42,.36,.18),latl*.5);
  float eye=length(vec2(q.x-.365,q.y-.018)); float isFin=smoothstep(.0,.02,abs(q.y)-.098); alb=mix(alb,vec3(.40,.42,.34),isFin*.6);
  alb=mix(alb,vec3(.03),smoothstep(.022,.016,length(vec2(q.x-.235,q.y-.004)))*.8);
  alb=mix(alb,vec3(.85,.72,.30),smoothstep(.034,.029,eye)); alb=mix(alb,vec3(.01),smoothstep(.021,.017,eye));
  { vec2 m=vec2((q.x-.505)/.105,(q.y+.006)/(.006+.05*vO)); alb=mix(alb,vec3(.05,.012,.016),smoothstep(1.,.8,length(m))*smoothstep(.0,.12,vO)); }
  vec3 lq=(uInvBody*vec4(vW,1.)).xyz; float inn=smoothstep(12.5,11.,abs(lq.x))*smoothstep(39.,36.,lq.z)*smoothstep(-45.,-40.,lq.z)*smoothstep(27.,24.,lq.y); vec3 am=uWaterC*(1.1+.9*N.y)*1.25*(1.-.6*inn); vec3 c=alb*(am+uSunCol*sunAt(vW)*sat(dot(N,uSun)*.5+.5)*.5+vB*(.45+.35*sat(1.-abs(N.y))));
  vec3 l=(uInvBody*vec4(vW,1.)).xyz; float ins=smoothstep(12.5,11.,abs(l.x))*smoothstep(39.,36.,l.z)*smoothstep(-45.,-40.,l.z)*smoothstep(27.,24.,l.y)*step(-.5,l.y);
  c+=alb*ins*(uLampCol*vec3(1.,.58,.25)*(.16+.62*sat(N.y*.7+.3))+vSh*2.2*sat(dot(N,normalize(mat3(vec3(uInvBody[0].x,uInvBody[1].x,uInvBody[2].x),vec3(uInvBody[0].y,uInvBody[1].y,uInvBody[2].y),vec3(uInvBody[0].z,uInvBody[1].z,uInvBody[2].z))*vec3(1.,1.68,.16)))*.8+.2));
  vec3 R=reflect(-V,N); float g=pow(sat(1.-abs(dot(N,V))),3.); c+=(uWaterC*2.2*(.5+.5*R.y)+vB*.6+ins*uLampCol*vec3(1.,.6,.27)*.35)*(.16+g*.35)*smoothstep(.5,.0,up)*(1.-isFin);
  { float fl=pow(sat(sin(uTime*(1.1+vS)+vS*43.+vW.x*.12)),14.)*(1.-inn); c+=(uWaterC*7.+uSunCol*sunAt(vW)*1.1)*fl*(1.-abs(N.y))*(1.-isFin)*smoothstep(.55,.1,up); }
  c+=vec3(1.)*pow(sat(1.-length(vec2(q.x-.372,q.y-.028))*70.),2.)*(.4*ins*uLampCol.r+.2);
  o=vec4(murk(c,vW),1.); }`;
  S.gullV = COMMON + `
layout(location=0) in vec3 aP; layout(location=4) in vec4 iPos; layout(location=5) in vec4 iDir; uniform mat4 uVP; out vec3 vN; out float vK; out vec3 vW;
void main(){ vec3 p=aP; float a=abs(p.z), fl=sin(iDir.w)*.55*sat(iPos.w-1.)+.12; float y=fl*a-sin(iDir.w-1.)*.45*max(a-.55,0.)*sat(iPos.w-1.); p.y+=y; p.x-=a*a*.22; vK=a;
  vec3 X=normalize(iDir.xyz), Z=normalize(cross(X,vec3(0.,1.,0.))), Y=cross(Z,X); vN=Y; vW=iPos.xyz+(X*p.x+Y*p.y+Z*p.z)*.95; gl_Position=uVP*vec4(vW,1.); }`;
  S.gullF = COMMON + SKY + `
in vec3 vN,vW; in float vK; out vec4 o; void main(){ vec3 a=mix(vec3(.9,.9,.88),vec3(.45,.47,.50),smoothstep(.1,.4,vK)); a=mix(a,vec3(.04),smoothstep(.95,1.02,vK)); o=vec4(a*(ambient(vN,vec2(.8,.35))+uSunCol*.35),1.); }`;

  // ---- particles (premultiplied, soft against depth) -------------------------
  S.partV = `#version 300 es
layout(location=4) in vec4 iPos; layout(location=5) in vec4 iCol; layout(location=6) in vec2 iKind; uniform mat4 uVP; uniform vec3 uRight,uUp; out vec2 vQ; out vec4 vC; flat out float vK; out float vD;
void main(){ vec2 q=vec2((gl_VertexID&1)*2-1,(gl_VertexID>>1)*2-1); vQ=q; vC=iCol; vK=iKind.x; float c=cos(iKind.y),s=sin(iKind.y); vec2 r=vec2(c*q.x-s*q.y,s*q.x+c*q.y); vec3 w=iPos.xyz+(uRight*r.x+uUp*r.y)*iPos.w; gl_Position=uVP*vec4(w,1.); vD=gl_Position.w; }`;
  S.partF = COMMON + SKY + `
in vec2 vQ; in vec4 vC; flat in float vK; in float vD; out vec4 o; uniform sampler2D uDepth; uniform vec2 uRes; uniform vec4 uProj; uniform float uUnder;
void main(){ float r=length(vQ); if(r>1.) discard; float z=texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r*2.-1.; float dv=uProj.w/(z+uProj.z); 
  float soft=sat((dv-vD)/(vK<.5?1.6:.25)); if(soft<=0.) discard;
  vec3 am=mix(uMid*.45+uHorA*.35+uHorS*.2,uWaterC*1.3,uUnder);
  if(vK<.5){ float n=ns(vQ*.09+vC.a*.37+vC.r*3.); float a=smoothstep(1.,.15,r+(n-.5)*1.1)*vC.a*soft; o=vec4(vC.rgb*(am+uSunCol*.16)*a,a); }        // dust, sand, spray
  else if(vK<1.5){ float a=smoothstep(1.,.3,r)*vC.a*soft; o=vec4((am*1.1+uSunCol*.6)*vC.rgb*a,a*.8); }                                            // drops
  else if(vK<2.5){ float a=exp(-r*r*5.)-.0067; float cr=exp(-r*22.)*2.; o=vec4(vC.rgb*(a*.9+cr)*vC.a*soft,0.); }                                   // light
  else { float a=smoothstep(1.,.85,r)*(.15+.85*pow(r,5.))+pow(sat(1.-length(vQ-vec2(-.35,.4))*2.6),2.); o=vec4(vC.rgb*am*2.*a*vC.a*soft,a*vC.a*.25); }  // bubbles
}`;

  // ---- light in the air ------------------------------------------------------
  S.vol = COMMON + BEAMS + SHADOW + `
layout(location=0) out vec4 o1; layout(location=1) out vec4 o2;
uniform sampler2D uDepth; uniform vec2 uRes; uniform mat4 uInvVP; uniform vec4 uLantern, uHaze; uniform float uGlow; uniform vec3 uLampCol; uniform float uFrame;
void main(){
  vec2 uv=gl_FragCoord.xy/uRes; float z=textureLod(uDepth,uv,0.).r; vec4 q=uInvVP*vec4(uv*2.-1.,z*2.-1.,1.); vec3 rd=q.xyz/q.w-uCam; float tm=length(rd); rd/=tm; tm=min(tm,uHaze.w);
  float tw=abs(rd.y)>1e-5?-uCam.y/rd.y:-1.; bool wet=uCam.y<0.; vec3 a1=vec3(0.),a2=vec3(0.); vec3 T=vec3(1.);
  const int N=22; float jt=ign(gl_FragCoord.xy+5.588238*mod(uFrame,64.)); float t0=0.; float mu=dot(rd,uSun); float g=.68; float ph=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.08+.03;
  for(int i=0;i<N;i++){ float e=(float(i)+1.)/float(N); float t1=tm*e*sqrt(e); float dt=t1-t0, t=t0+dt*jt; t0=t1; vec3 p=uCam+rd*t; bool w=p.y<0.;
    if(p.y<groundH(p.xz)) break;
    vec3 l=bodyLocal(p); vec3 L=beams(l)*(w?uGlow:uHaze.y)*smoothstep(0.,16.,t); float s;
    if(!w){ s=uHaze.x*(exp(-max(p.y,0.)/26.)+.10); if(uSun.y>-.05) L+=uSunCol*ph*shadow1(p)*uHaze.z; }
    else { s=.0085; L*=1.25; if(uSun.y>.0) { float sh=texture(uNoise,(p.xz-uSun.xz*p.y*.4)*.011+uTime*.0016).r; L+=uSunCol*waterT(-p.y*.8)*smoothstep(.45,.8,sh)*.9; } }
    if(abs(l.x)<12.&&l.y>0.&&l.y<26.&&l.z<37.&&l.z>-43.){ float k=0.; float zz=mod(l.z-24.7+3.3,6.6)-3.3; k=1./(2.5+dot(vec3(l.x,l.y-12.2,zz),vec3(l.x,l.y-12.2,zz))); L=uLampCol*vec3(1.,.55,.22)*(k*3.2+.012)+shafts(l)*2.6; s=w?.012:.0045; }
    vec3 d=uLantern.xyz-p; L+=vec3(1.,.55,.2)*uLantern.w*1.3/(1.+dot(d,d)*1.6);
    vec3 c=T*L*s*dt; if(w==wet) a1+=c; else a2+=c;
    T*=w?waterT(dt*uClear):vec3(exp(-s*dt*.35));
  }
  o1=vec4(min(a1,vec3(20.)),tm); o2=vec4(min(a2,vec3(20.)),1.);
}`;
  // Depth-aware blur across the jitter pattern.
  S.volBlur = `#version 300 es
precision highp float; precision highp sampler2D; layout(location=0) out vec4 o1; layout(location=1) out vec4 o2; uniform sampler2D uA,uB; uniform vec2 uDirPx;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy), sz=textureSize(uA,0)-1; vec4 c=texelFetch(uA,p,0); vec3 a=vec3(0.),b=vec3(0.); float s=0.; for(int i=-3;i<=3;i++){ ivec2 q=clamp(p+ivec2(uDirPx)*i,ivec2(0),sz); vec4 v=texelFetch(uA,q,0); float w=exp(-float(i*i)*.11)*exp(-abs(v.a-c.a)/(1.5+c.a*.06)); a+=v.rgb*w; b+=texelFetch(uB,q,0).rgb*w; s+=w; } o1=vec4(a/s,c.a); o2=vec4(b/s,1.); }`;

  // ---- screen-space occlusion -------------------------------------------------
  S.ssao = `#version 300 es
precision highp float; precision highp sampler2D; // half-float samples are not enough for depth
 out vec4 o; uniform sampler2D uDepth; uniform vec2 uRes; uniform vec4 uProj; uniform vec2 uTan;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
float lin(vec2 uv){ return uProj.w/(textureLod(uDepth,uv,0.).r*2.-1.+uProj.z); }
vec3 vp(vec2 uv){ vec2 full=vec2(textureSize(uDepth,0)); uv=(floor(uv*full)+.5)/full; float z=lin(uv); return vec3((uv*2.-1.)*uTan*z,-z); }
void main(){ vec2 px=1./vec2(textureSize(uDepth,0)), uv=(floor(gl_FragCoord.xy)*2.+.5)*px; px*=2.; vec3 P=vp(uv); float z=-P.z; if(z>420.){ o=vec4(1.,z,0.,1.); return; }
  vec3 r=vp(uv+vec2(px.x,0.))-P, l=P-vp(uv-vec2(px.x,0.)), u=vp(uv+vec2(0.,px.y))-P, d=P-vp(uv-vec2(0.,px.y)); vec3 N=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(u.z)<abs(d.z)?u:d));
  float R=clamp(z*.035,.35,2.6), rs=R/(z*uTan.y)*.5; rs=min(rs,.12); float a=ign(gl_FragCoord.xy)*6.283, s=0.; const int n=9;
  for(int i=0;i<n;i++){ float q=(float(i)+.5)/float(n), t=a+float(i)*2.4; vec2 k=vec2(cos(t)*uTan.y/uTan.x,sin(t))*q*rs; vec3 v=vp(uv+k)-P; float dd=dot(v,v); s+=max(dot(v,N)-.012*z*.12,0.)/(dd+.02*R)*smoothstep(R*R*2.2,R*R*.4,dd); }
  o=vec4(clamp(1.-s*2.1*R/float(n),0.,1.),z,0.,1.); }`;
  S.ssaoBlur = `#version 300 es
precision highp float; precision highp sampler2D; out vec4 o; uniform sampler2D uA; void main(){ ivec2 p=ivec2(gl_FragCoord.xy), sz=textureSize(uA,0)-1; vec2 c=texelFetch(uA,p,0).rg; float a=0.,w=0.; for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){ vec2 v=texelFetch(uA,clamp(p+ivec2(x,y),ivec2(0),sz),0).rg; float k=exp(-abs(v.g-c.g)/(.2+c.g*.015)); a+=v.r*k; w+=k; } o=vec4(a/max(w,1e-3),c.g,0.,1.); }`;

  // ---- fog, water, and everything seen through them ----------------------------
  S.comp = COMMON + SKY + `
out vec4 o; uniform sampler2D uScene, uDepth, uV2, uRefl, uAO; uniform vec2 uRes; uniform mat4 uInvVP, uVP; uniform vec4 uFog; uniform float uReflOn, uChop; uniform vec4 uFeet[18]; uniform float uSwell;
vec3 posAt(vec2 uv, float z){ vec4 q=uInvVP*vec4(uv*2.-1.,z*2.-1.,1.); return q.xyz/q.w; }
float airD(vec3 d, float t){ float k=1./uFog.y, y0=max(uCam.y,0.); float a=abs(d.y)<1e-4?t:(1.-exp(-d.y*t*k))/(d.y*k); return uFog.x*exp(-y0*k)*max(a,0.)+uFog.z*t; }
vec2 waveG(vec2 p, float t){ vec2 g=vec2(0.); float a=1.; mat2 m=mat2(.8,.6,-.6,.8); vec2 q=p*.018;
  for(int i=0;i<4;i++){ vec2 s=vec2(.011,.008)*uTime*(1.+float(i)*.35); float e=.004; float h=texture(uNoise,q+s).r; g+=a*(vec2(texture(uNoise,q+s+vec2(e,0.)).r,texture(uNoise,q+s+vec2(0.,e)).r)-h)/e; q=m*q*2.17; a*=.62*sat(1.35-t*.0011*float(i)); } return g*.024; }
void main(){
  vec2 uv=gl_FragCoord.xy/uRes; float z=texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).r; vec3 P=posAt(uv,z), d=P-uCam; float t=length(d); d/=t;
  vec3 c=texelFetch(uScene,ivec2(gl_FragCoord.xy),0).rgb; bool sky=z>=.99999; bool wet=uCam.y<0.;
  float ao=textureLod(uAO,uv,0.).r; if(!sky) c*=mix(1.,ao,.85);
  float tw=abs(d.y)>1e-6?-uCam.y/d.y:-1.; bool hit=tw>0.&&(tw<t||sky);
  if(!wet){
    if(hit&&groundH(uCam.xz+d.xz*tw)<0.){
      vec3 S=uCam+d*tw; float dep=-groundH(S.xz); vec2 g=waveG(S.xz,tw)*uChop;
      // Long swell, and rings around every leg standing in the water.
      g+=vec2(.35,1.)*(cos(S.z*.11+S.x*.035-uTime*.9)*.020+cos(S.z*.23-S.x*.06-uTime*1.3)*.012)*uSwell; float foam=0.;
      for(int i=0;i<18;i++){ vec2 e=S.xz-uFeet[i].xy; float r=length(e); if(r<34.&&uFeet[i].w>0.){ float age=uFeet[i].z; float fr=r-2.6-age*5.; float w=exp(-fr*fr*.10)*exp(-age*.75); g+=e/max(r,.1)*(cos(fr*2.2)*.30*w+sin(r*2.6-uTime*4.)*.035*exp(-max(r-2.5,0.)*.35))*uFeet[i].w; foam+=(exp(-max(r-2.4,0.)*1.1)*.75+w*.42)*uFeet[i].w; } }
      vec3 N=normalize(vec3(-g.x,1.,-g.y)); if(dot(N,-d)<.02) N=normalize(N-d*.05);
      float fr=.02+.98*pow(1.-sat(dot(N,-d)),5.); 
      vec2 ru=uv+g*vec2(.35,.5)*sat(dep*.35)*sat(18./tw); ru=clamp(ru,.001,.999); float rz=textureLod(uDepth,ru,0.).r; vec3 Q=posAt(ru,rz); if(Q.y>.05){ ru=uv; rz=z; Q=P; }
      vec3 bc=texelFetch(uScene,ivec2(ru*uRes),0).rgb; if(rz>=.99999) bc=vec3(0.); float L=min(length(Q-S),160.); if(Q.y>0.) L=0.;
      vec3 Tw=waterT(L); vec3 body=bc*Tw+waterCol(vec3(d.x,-.25,d.z),0.)*(1.-Tw)*.75+textureLod(uV2,ru,0.).rgb;
      vec3 R=reflect(d,N); R.y=abs(R.y)+.001; vec3 rf=pano(normalize(R),1.2); if(uReflOn>.5){ vec4 q=textureLod(uRefl,clamp(uv+g*vec2(.30,.55)*sat(40./tw+.15),.001,.999),.6); rf=mix(rf,q.rgb/max(q.a,.02),sat(q.a*1.02)); }
      vec3 w=mix(body,rf,fr); vec3 Hh=normalize(uSun-d); w+=uSunCol*pow(sat(dot(N,Hh)),420.)*22.*smoothstep(-.03,.03,uSun.y);
      float n=ns(S.xz*.21+uTime*.013), n2=ns(S.xz*.045-uTime*.01); float edge=exp(-dep*2.2); foam+=edge*.6+smoothstep(.62,.8,n2)*exp(-dep*.35)*.6; foam=smoothstep(.55,1.05,foam*.75+n*.7)*sat(foam*3.);
      w=mix(w,(uMid*.5+uHorA*.5+uSunCol*.2)*.92,foam*.85);
      c=mix(bc*0.+c,w,1.); t=tw;
    }
    float a=airD(d,min(t,2600.)); if(!(sky&&!hit)) c=mix(fogColor(d),c,exp(-a)); else c=mix(c,fogColor(d),.0);
  } else {
    if(hit){ vec3 S=uCam+d*tw; vec2 g=waveG(S.xz*1.6,tw)*uChop*1.6+.35*(vec2(ns(S.xz*.09+uTime*.02),ns(S.xz*.09+.4-uTime*.02))-.5)*uChop; vec3 N=normalize(vec3(g.x,-1.,g.y)); vec3 rr=refract(d,N,1.33); vec3 dn=waterCol(reflect(d,N),uCam.y)*.8;
      float c0=dot(d,-N), kk=1.-1.7689*(1.-c0*c0); if(kk<=0.) c=dn; else { float F=1.-smoothstep(0.,.42,kk)*.94; vec3 up=sky?pano(normalize(vec3(rr.x,max(rr.y,.0),rr.z)),1.5)*1.15:c; up+=uSunCol*pow(sat(dot(rr,uSun)),60.)*1.5; c=mix(up,dn,F); } vec3 T=waterT(min(tw,400.)); c=c*T+waterCol(d,uCam.y)*(1.-T); }
  }
  o=vec4(max(c,0.),1.);
}`;

  // ---- post ------------------------------------------------------------------
  S.down = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uA; uniform vec2 uPx; uniform vec2 uKnee; uniform vec2 uRes;
void main(){ vec2 u=gl_FragCoord.xy/uRes; vec3 c=texture(uA,u).rgb*4.; c+=texture(uA,u+uPx*vec2(-1.,-1.)).rgb+texture(uA,u+uPx*vec2(1.,-1.)).rgb+texture(uA,u+uPx*vec2(-1.,1.)).rgb+texture(uA,u+uPx*vec2(1.,1.)).rgb; c/=8.;
  if(uKnee.x>0.){ float l=max(c.r,max(c.g,c.b)); c*=max(l-uKnee.x,0.)/max(l,1e-3); c=min(c,vec3(uKnee.y)); } o=vec4(c,1.); }`;
  S.up = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uA; uniform vec2 uPx,uRes; uniform float uGain;
void main(){ vec2 u=gl_FragCoord.xy/uRes; vec3 c=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float w=float((2-abs(x))*(2-abs(y)))/16.; c+=texture(uA,u+vec2(x,y)*uPx).rgb*w; } o=vec4(c*uGain,1.); }`;
  S.tone = `#version 300 es
precision highp float; precision highp sampler2D; out vec4 o; uniform sampler2D uA,uBloom,uV1; uniform vec2 uRes,uOut; uniform float uExp,uTime,uSat,uVig,uBar,uFade; uniform vec3 uTint; uniform sampler2D uDepth; uniform vec4 uProj; uniform vec2 uTan;
vec3 lightVol(vec2 u){ float z=uProj.w/(textureLod(uDepth,u,0.).r*2.-1.+uProj.z), t=z*length(vec3((u*2.-1.)*uTan,1.)); vec2 s=vec2(textureSize(uV1,0)), p=u*s-.5; ivec2 i=ivec2(floor(p)); vec2 f=fract(p); vec3 c=vec3(0.); float w=0.; for(int k=0;k<4;k++){ ivec2 e=ivec2(k&1,k>>1); vec4 v=texelFetch(uV1,clamp(i+e,ivec2(0),ivec2(s)-1),0); float a=(e.x==1?f.x:1.-f.x)*(e.y==1?f.y:1.-f.y)+.02; a*=exp(-abs(v.a-min(t,uProj.x))/(.6+v.a*.03))+1e-4; c+=v.rgb*a; w+=a; } return c/w; }
vec3 agx(vec3 v){ const mat3 M=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
  v=M*max(v,1e-6); v=clamp((log2(v)+12.47393)/(4.026069+12.47393),0.,1.); vec3 x2=v*v,x4=x2*x2; v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; return v; }
vec3 agxInv(vec3 v){ const mat3 M=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return M*v; }
float h(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
void main(){ vec2 u=gl_FragCoord.xy/uOut; vec3 c=texture(uA,u).rgb+lightVol(u)+texture(uBloom,u).rgb; 
  c*=uExp*uTint; vec2 q=u-.5; c*=1.-uVig*dot(q,q)*1.5; c=agx(c); float l=dot(c,vec3(.2126,.7152,.0722)); c=pow(max(c,0.),vec3(1.10)); c=l+(c-l)*uSat; c=agxInv(c); c=clamp(c,0.,1.);
  c*=uFade; if(abs(q.y)>.5-uBar) c*=0.; c+=(h(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.013*uFade; float lm=dot(c,vec3(.299,.587,.114)); o=vec4(c,lm); }`;
  S.fxaa = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uA; uniform vec2 uOut;
void main(){ vec2 p=1./uOut, u=gl_FragCoord.xy*p; vec4 m=texture(uA,u); float n=texture(uA,u+vec2(0.,p.y)).a,s=texture(uA,u-vec2(0.,p.y)).a,e=texture(uA,u+vec2(p.x,0.)).a,w=texture(uA,u-vec2(p.x,0.)).a; float mx=max(m.a,max(max(n,s),max(e,w))),mn=min(m.a,min(min(n,s),min(e,w)));
  if(mx-mn<max(.04,mx*.11)){ o=vec4(m.rgb,1.); return; } float nw=texture(uA,u+vec2(-p.x,p.y)).a,ne=texture(uA,u+p).a,sw=texture(uA,u-p).a,se=texture(uA,u+vec2(p.x,-p.y)).a;
  vec2 d=vec2(-((nw+ne)-(sw+se)),((nw+sw)-(ne+se))); d=vec2(-(nw+ne-sw-se),(nw+sw-ne-se)); float r=max((nw+ne+sw+se)*.03125,.0078); d=clamp(d/(min(abs(d.x),abs(d.y))+r),-6.,6.)*p;
  vec3 a=.5*(texture(uA,u+d*(-1./6.)).rgb+texture(uA,u+d*(1./6.)).rgb), b=a*.5+.25*(texture(uA,u-d*.5).rgb+texture(uA,u+d*.5).rgb); float l=dot(b,vec3(.299,.587,.114)); o=vec4(l<mn||l>mx?a:b,1.); }`;
})();
