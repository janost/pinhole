'use strict';
// All GLSL lives here. The one idea that matters: spot() returns the same radiance everywhere in the piece.
// Whether it looks like a hole or a lamp is decided only by the exposure in FINAL.
const VERT = `#version 300 es
in vec2 a; out vec2 v; void main(){ v=a*.5+.5; gl_Position=vec4(a,0,1); }`;

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define TAU 6.28318530718
in vec2 v; out vec4 o;
`;

// Tileable granulation: power-diagram cells that are born, swell, and are squeezed out by their neighbours.
const GRAN = HEAD + `
uniform sampler2D uN; uniform float uT;
const int C=22;
vec3 h3(ivec2 c,int e){ uvec3 q=uvec3(uint(c.x+131),uint(c.y+977),uint(e+4096)); q=q*1664525u+1013904223u; q.x+=q.y*q.z; q.y+=q.z*q.x; q.z+=q.x*q.y; q^=q>>16u; q.x+=q.y*q.z; q.y+=q.z*q.x; q.z+=q.x*q.y; return vec3(q)*(1./4294967295.); }
void main(){
  vec2 x=v*float(C);
  x+=(vec2(textureLod(uN,v,0.).a,textureLod(uN,v+vec2(.37,.61),0.).a)-.5)*1.1+(textureLod(uN,v,0.).rg-.5)*.30;
  ivec2 ci=ivec2(floor(x-.5)); float f1=9.,f2=9.,f3=9.; float rid=0.,age=0.; vec2 pp=vec2(0);
  for(int j=-1;j<=2;j++)for(int i=-1;i<=2;i++){
    ivec2 c=ci+ivec2(i,j); ivec2 m=(c+4*C)%C; vec3 h=h3(m,7);
    float L=uT*.05*(.7+.6*h.z)+h.x*9.; float ph=fract(L); int ep=int(floor(L)); vec3 k=h3(m,ep+50);
    vec2 pt=vec2(c)+.5+(k.xy-.5)*.86;
    float g=smoothstep(0.,.22,ph)*smoothstep(1.,.72,ph);
    float d=length(x-pt)*(1.12-.28*k.z)+(1.-g)*.8;
    if(d<f1){f3=f2;f2=f1;f1=d;rid=k.z;age=ph;pp=x-pt;} else if(d<f2){f3=f2;f2=d;} else if(d<f3) f3=d;
  }
  float e=f2-f1; float lane=smoothstep(.0,.30,e); float body=smoothstep(.0,.70,e);
  float tex=textureLod(uN,v*2.,0.).b*.6+textureLod(uN,v*5.,0.).b*.4;
  float I=.08+lane*(.42+.42*body+.26*(rid-.5)+.34*(tex-.5));
  I-=.20*smoothstep(.45,.85,age)*exp(-dot(pp,pp)*18.);     // exploding granules darken in the middle
  I+=.07*smoothstep(.08,.18,e)*smoothstep(.36,.18,e);       // bright rims
  float pts=smoothstep(.20,.04,f3-f1)*smoothstep(.45,.75,textureLod(uN,v*5.+.37,0.).r); // bright points where lanes meet
  o=vec4(clamp(I,0.,1.),lane,pts,body);
}`;

const SUNLIB = `
uniform sampler2D uN,uG; uniform vec4 uP[6]; uniform float uT;
const float D2=.30, D3=.050;
vec3 ramp(float I){ I=max(I,0.); return vec3(1.60*pow(I,.96),.93*pow(I,1.68),.36*pow(I,2.8)); }
float Bz(vec2 p){ float b=0.; for(int i=0;i<6;i++){ vec2 d=p-uP[i].xy; float k=i<3?D2:D3; float q=k/(dot(d,d)+k); b+=uP[i].z*q*sqrt(q);} return b; }
struct Fd{ float B,psi,phi,g; };
Fd field(vec2 p){ Fd f=Fd(0.,0.,0.,0.); vec2 E=vec2(0.); for(int i=0;i<6;i++){ vec2 d=p-uP[i].xy; float r2=dot(d,d); float k=i<3?D2:D3; float q=k/(r2+k); f.B+=uP[i].z*q*sqrt(q); E+=uP[i].w*d/(r2+.01); f.psi+=uP[i].w*atan(d.y,d.x); f.phi+=uP[i].w*.5*log(r2+.01);} f.g=length(E); return f; }
// photosphere intensity in spot units
float photo(vec2 p,vec2 vd,out float pts){
  vec4 a=texture(uG,p*.42); float a2=texture(uG,p*.42,2.).r, b=texture(uG,(p+vec2(.018,-.018)+vd*.02)*.42,2.).r;
  float big=texture(uN,p*.085).a; pts=a.b;
  float I=.10+1.08*a.r+.55*(a2-b)+.22*(big-.5);
  return I;
}
// returns intensity, alpha of the spot proper (penumbra outwards edge), umbra
vec3 spot(vec2 p,float px,out Fd F){
  F=field(p); vec4 dn=texture(uN,p*.22+.1);
  float u=F.psi/TAU+(dn.r-.5)*.035; float ph=F.phi+(dn.g-.5)*.9;
  float lod=clamp(log2(F.g/TAU*512.*px*1.1),0.,7.);
  float n1=textureLod(uN,vec2(u,ph*.0105+uT*.0045),lod).r;
  float n2=textureLod(uN,vec2(u*3.+.31,ph*.016+uT*.0085),lod+.8).g;
  float n3=textureLod(uN,vec2(u*2.,ph*.004+.6),lod).a;
  float f=n1*.62+n2*.38; f=smoothstep(.24,.76,f);
  float um=smoothstep(.695,.745,F.B+.17*(f-.5)+.10*(dn.b-.5)+.10*(dn.a-.5));
  float al=smoothstep(.285,.325,F.B+.13*(f-.5)+.07*(n3-.5)+.05*(dn.g-.5)+.10*(dn.a-.5));
  float I=.17+.74*f; I*=.80+.34*smoothstep(.46,.68,F.B); I+=.30*pow(f,4.)*smoothstep(.56,.71,F.B);
  I-=.22*smoothstep(.62,.80,n2)*smoothstep(.5,.9,n1); // dark cores
  float deep=smoothstep(.72,1.10,F.B);
  vec4 g=texture(uG,p*1.35+dn.rg*.12); vec4 g2=texture(uG,p*.62+3.3-dn.gb*.2); float sw=texture(uN,p*.55+(dn.ga-.5)*.55+vec2(uT*.002,0.)).r;
  float U=.050+.075*smoothstep(.35,.8,sw)*(1.-.5*deep)+.055*g2.r*(1.-.6*deep)+.20*pow(g.r,5.)*smoothstep(.40,.72,dn.b+.25*(1.-deep));
  I=mix(I,U,um); return vec3(I,al,um);
}
`;

// The ball itself, seen from anywhere: across the room, from arm's length, or through the glass.
const SUN = HEAD + SUNLIB + `
uniform vec3 uEye; uniform mat3 uCam; uniform vec2 uTan; uniform float uR; uniform vec2 uCtr;  // camera in body space, sphere at origin, spot at +z
uniform vec2 uRes; uniform float uNear; uniform float uBreath; uniform float uFlare; uniform vec2 uFlarePos;
uniform vec4 uLens; uniform float uMag; uniform int uFilter,uPrev; uniform float uWipe; uniform float uFold,uFoldOn;
uniform sampler2D uCut; uniform float uCutOn; uniform vec4 uPlug; /* height, offx, offy, iso */ uniform float uHole,uDig;
uniform sampler2D uSeen; uniform float uTrace; uniform float uLimbOnly;
vec2 toQ(vec3 n){ float a=acos(clamp(n.z,-1.,1.)); float s=length(n.xy)+1e-6; return n.xy/s*a*uR; }
float hit(vec3 ro,vec3 rd,float R){ float b=dot(ro,rd); float c=dot(ro,ro)-R*R; float h=b*b-c; return h<0.?-1.:-b-sqrt(h); }
vec2 cutAt(vec2 q){ return texture(uCut,vec2(atan(q.y,q.x)/TAU+.5,.5)).rg; }
vec3 tri(vec3 n,float s,float t){ vec3 w=pow(abs(n),vec3(5.)); w/=w.x+w.y+w.z; vec3 a=vec3(0);
  a+=w.x*texture(uG,n.yz*s+.13).rga; a+=w.y*texture(uG,n.zx*s+.57).rga; a+=w.z*texture(uG,n.xy*s+.31).rga; return a; }
vec3 triN(vec3 n,float s){ vec3 w=pow(abs(n),vec3(4.)); w/=w.x+w.y+w.z; return w.x*texture(uN,n.yz*s).rga+w.y*texture(uN,n.zx*s+.4).rga+w.z*texture(uN,n.xy*s+.7).rga; }
vec3 shade(vec2 q,vec3 n,vec3 rd,float px,int flt,bool plug){
  float mu=clamp(-dot(n,rd),0.,1.);
  vec3 tx=normalize(cross(vec3(0,1,0),n)); vec3 ty=cross(n,tx); vec2 vd=vec2(dot(rd,tx),dot(rd,ty))/max(mu,.25); vd*=min(1.,.75/(length(vd)+1e-4));
  float r=length(q); bool near=r<2.6; float b0=near?Bz(q):0.;
  q+=vd*.17*smoothstep(.40,.95,b0);                    // the dark part really is a dent
  Fd F=Fd(0.,0.,0.,0.); vec3 s=vec3(0); if(near) s=spot(q,px,F);
  float pts; float I=photo(q,vd,pts); 
  if(uNear<1.){ // from across the room the cells you can see are the big slow ones
    vec3 b0=triN(n,.21)-.5; vec3 m=n+.34*b0.zxy; vec3 b1=triN(m,.62)-.5; vec3 m2=m+.13*b1.yzx+vec3(0.,uT*.0011,0.);
    vec3 c=tri(m2,2.1,0.); vec3 f1=triN(m2*vec3(1.,1.7,1.)+.10*b0,.95); vec3 f2=triN(m2.zxy+.05*b1.zxy,2.3);
    float lat=n.y; float act=exp(-pow((abs(lat)-.36)*3.2,2.)); float plage=smoothstep(.60,.92,triN(n+.10*b0.yzx,.30).z*.75+.25*f1.y+.20*act-.06);
    float J=.10+.50*smoothstep(.10,.95,f1.x)+.62*c.x*(.45+.75*f2.x)+.50*(b0.x+.6*b1.x)+1.30*plage*(.30+.70*c.x)*(.5+f2.z);
    float fil=triN(n+.09*b0,.15).x; J*=1.-.62*smoothstep(.085,.02,abs(fil-.5)+.045*(f2.x-.5))*smoothstep(.52,.70,triN(n,.16).z); // dark filaments
    J=max(J,.06); I=mix(J,I,uNear); }
  float ring=near?smoothstep(.10,.27,F.B)*(1.-s.y):0.; I+=ring*pts*.55; I=mix(I,s.x,s.y);
  if(plug) I=mix(I*(1.-uPlug.w),I,s.y);
  if(flt==0){ vec3 c=ramp(I*(.36+.64*pow(mu,.7))); c*=mix(mix(vec3(1.05,.40,.12),vec3(1.12,.72,.42),uNear),vec3(1.),smoothstep(0.,.95,mu)); return c*mix(vec3(1.5,1.22,1.0),vec3(1.),uNear); }
  float net=texture(uN,q*.16).a, nn=texture(uN,q*.5+.2).r;
  float u=F.psi/TAU, lod=clamp(log2(F.g/TAU*512.*px),0.,7.);
  float sw=.055*F.phi*smoothstep(.62,.10,F.B); // whorl
  float fib=textureLod(uN,vec2(u+sw,F.phi*.007-uT*.006),lod).r*.6+textureLod(uN,vec2((u+sw)*2.+.4,F.phi*.012-uT*.004),lod+.6).g*.4; fib=smoothstep(.26,.74,fib);
  if(flt==1){ float J=.10+.70*fib*(.55+.45*net)+.75*smoothstep(.12,.30,F.B)*smoothstep(.50,.30,F.B)*pow(nn,1.5)*1.6; J*=1.-.80*s.z; J+=.12*pow(I,2.); return vec3(1.9,.20,.045)*pow(J,1.35)*1.2; }
  if(flt==2){ float J=.16+.34*(1.-texture(uG,q*.42).g)+.18*net+1.35*smoothstep(.09,.28,F.B)*(1.-s.y)*smoothstep(.25,.7,nn+.2*pts)+.30*s.y*fib*(1.-s.z); J*=1.-.75*s.z; return mix(vec3(.30,.16,1.1),vec3(1.1,.85,1.5),smoothstep(.4,1.3,J))*J*1.5; }
  if(flt==3){ float J=.03+.16*smoothstep(.10,.35,F.B)*nn*(1.-s.z)*(.4+fib)+.07*net*nn; return vec3(.08,.72,.80)*J*1.3; }
  float s2=texture(uN,q*.9+.6).g; float neg=0.; vec2 dq=q-vec2(-2.7,-.5); neg+=1.1*exp(-dot(dq,dq)*1.3); dq=q-vec2(2.2,1.7); neg+=.7*exp(-dot(dq,dq)*2.); dq=q-vec2(.6,-2.5); neg+=.6*exp(-dot(dq,dq)*2.);
  float M=smoothstep(.12,.85,F.B)*(.45+.75*fib)*(1.-.25*s.z*nn)-neg*smoothstep(.42,.62,s2+.12*nn)+.55*smoothstep(.70,.78,s2)*smoothstep(.55,.7,net)-.55*smoothstep(.30,.24,s2)*smoothstep(.55,.7,net);
  return vec3(.30,.31,.32)*(1.+1.0*clamp(M,-1.,1.4)+1.3*pow(clamp(M,0.,1.4),2.))*(.92+.16*texture(uN,q*3.).b);
}
vec3 rim;
vec4 look(vec2 s,float px0,int flt){ // s in ndc
  vec3 rd=normalize(uCam*vec3((s-uCtr)*uTan,1.)); float R=uR*uBreath; rim=vec3(0);
  vec3 n; vec2 q; float t=-1.,k=0.; int hitk=0; // 1 top of the lifted plug, 2 its hanging roots
  if(uPlug.x>0.){ float th=1.5*min(1.,uPlug.x*1.5);
    for(int i=0;i<14;i++){ k=float(i)/13.; t=hit(uEye,rd,R+uPlug.x-k*th); if(t<0.) continue; n=normalize(uEye+rd*t); q=toQ(n)-uPlug.yz; if(dot(q,q)>3.4) continue; float r=length(q)/(1.-.30*k);
      if(r<cutAt(q).x){ if(i==0){ hitk=1; break; } float a=atan(q.y,q.x)/TAU; float len=.30+.9*textureLod(uN,vec2(a*2.,.27+uT*.004),0.).r*textureLod(uN,vec2(a*8.,.61+uT*.007),0.).g*1.6; 
        if(k-1./13.<len){ float lo=k-1./13.,hi=k; for(int j=0;j<4;j++){ float m=.5*(lo+hi); float tm=hit(uEye,rd,R+uPlug.x-m*th); vec2 qm=toQ(normalize(uEye+rd*tm))-uPlug.yz; if(length(qm)/(1.-.30*m)<cutAt(qm).x){ hi=m; q=qm; t=tm; } else lo=m; } k=hi; if(k<len){ hitk=2; break; } } } } }
  if(hitk==0){ t=hit(uEye,rd,R); 
    if(t<0.){ // spicules: grass on the horizon
      float h=length(cross(uEye,rd))-R; vec3 cp=normalize(uEye-rd*dot(uEye,rd)); float a=atan(cp.y,cp.x)*uR/TAU; float g1=texture(uN,vec2(a*1.6,h*.5-uT*.012)).r, g2=texture(uN,vec2(a*4.3+h*.6,h*.9-uT*.03)).g; float tall=.05+.30*g1*g2; rim=uNear*(vec3(1.5,.24,.05)*smoothstep(tall,tall*.05,h)*(.35+.9*g2)+vec3(1.,.36,.12)*.16*exp(-h*3.2)+vec3(.9,.45,.25)*.03*exp(-h*.7)); return vec4(0); }
    n=normalize(uEye+rd*t); q=toQ(n); }
  if(hitk==2){ float a=atan(q.y,q.x); float st=textureLod(uN,vec2(a/TAU*3.,k*.10-uT*.03),0.).r, st2=textureLod(uN,vec2(a/TAU*9.,k*.22-uT*.06),0.).g; return vec4(ramp((.16+1.25*k)*(.30+2.6*st*st2)),1.); }
  float mu=max(.02,-dot(n,rd)); float px=px0*t/max(.2,mu); float r=length(q); vec2 c=vec2(9.,0.); if(uCutOn>0.||uDig>0.) c=cutAt(q);
  bool pit=hitk==0&&uDig>0.&&r<c.x*uHole; vec2 qq=q; if(hitk==0&&uDig>0.&&!pit) qq+=normalize(q+1e-5)*smoothstep(2.6,1.,r)*(1.-uHole)*.9*c.x;
  vec3 col;
  if(pit){ // below the skin it is hotter: white, then filling from the sides
    float C=c.x*uHole; vec2 vd=(rd-n*dot(rd,n)).xy/mu; vec2 qb=q+vd*.85; float rb=length(qb), Cb=C*.94; float pts; float I=photo(qb/uHole*1.5,vec2(0),pts); vec3 fl=ramp(1.05+1.15*I)+vec3(1.1,1.,.9)*uDig*smoothstep(1.1,.2,rb/Cb);
    float f=clamp((C-r)/max(rb-r,1e-3),0.,1.); float a=atan(q.y,q.x)/TAU; float st=textureLod(uN,vec2(a*3.,f*.10+uT*.02),0.).r*textureLod(uN,vec2(a*7.,f*.2+uT*.03),0.).g; vec3 wl=ramp((.30+1.5*f)*(.5+1.5*st)); col=mix(fl,wl,smoothstep(-.03,.03,rb-Cb)); }
  else if(hitk==0&&uDig>0.){ float pts; float I=photo(qq,vec2(0),pts); col=ramp(I*(.36+.64*pow(mu,.7))); }
  else col=shade(q,n,rd,px,flt,hitk==1);
  if(hitk==1) return vec4(col,1.);
  if(uCutOn>0.){ float e=abs(r-c.x*(uDig>0.?uHole:1.)); float wd=.022+.02*texture(uN,q*1.4).r; float ln=smoothstep(wd,wd*.25,e)*c.y; col=mix(col,ramp(.12),smoothstep(wd*2.6,wd,e)*c.y*.75*(1.-uDig)); col+=vec3(5.,3.6,2.2)*ln*uCutOn+vec3(1.1,.45,.12)*exp(-e*14.)*c.y*uCutOn; }
  if(uTrace>0.&&r<2.){ float a=texture(uSeen,vec2(atan(q.y,q.x)/TAU+.5,.5)).r; Fd F; vec3 sp=spot(q,px,F); float fw=max(fwidth(sp.y),.02); float ln=smoothstep(fw*2.2+.05,.0,abs(sp.y-.5)); col+=vec3(.5,1.6,1.9)*ln*a*uTrace*1.3; }
  if(uFlare>0.){ vec2 dq=q-uFlarePos; col+=col*uFlare*1.6+vec3(3.,2.4,1.9)*uFlare*(.10+2.5*exp(-dot(dq,dq)*.18)); }
  return vec4(col,clamp((R-length(cross(uEye,rd)))/(px0*t*1.6),0.,1.));
}
void main(){
  vec2 s=v*2.-1.; vec2 asp=vec2(uRes.x/uRes.y,1.); float px=2.*uTan.y/uRes.y; vec2 l=(s-uLens.xy)*asp; float d=length(l);
  bool in_=uLens.z>0.&&d<uLens.z; int ff=0; vec2 ax=vec2(cos(uFold),sin(uFold)), nn=vec2(-ax.y,ax.x);
  if(in_){ vec2 m=l/uMag; m*=1.-pow(d/uLens.z,6.)*.10;
    if(uFoldOn>0.){ float sd=dot(m,nn); if(sd<0.) m-=2.*sd*nn*uFoldOn; }
    s=uLens.xy+m/asp; px/=uMag; ff=uFilter; float an=atan(l.y,l.x)/TAU+.5; if(uWipe<1.&&an>uWipe) ff=uPrev; }
  vec4 c=look(s,px,ff);
  if(in_){ c=vec4(c.rgb*c.a,1.); c.rgb+=vec3(.5,1.6,1.9)*smoothstep(.004,.0015,abs(dot(l,nn)))*uFoldOn; c.rgb*=1.-.55*smoothstep(.82,1.,d/uLens.z); }
  o=vec4(c.rgb*c.a+rim*(1.-c.a),c.a);
}`;

// Field lines, drawn as ribbons.
const LOOPV = `#version 300 es
precision highp float;
in vec3 p; in vec3 q; in vec4 d; // position, neighbour, (u, side, id, bright)
uniform vec3 uEye; uniform mat3 uCam; uniform vec2 uTan,uCtr; uniform float uAsp,uR,uW,uMag; uniform vec4 uLens; 
out vec4 vd; out vec2 sp; out float vis;
vec3 bend(vec3 a){ float r=length(a.xy)+1e-6; float t=r/uR; return vec3(a.xy/r*sin(t),cos(t))*(uR+a.z); }
vec3 proj(vec3 w){ vec3 e=transpose(uCam)*(w-uEye); vec2 s=e.xy/e.z/uTan+uCtr; if(uLens.z>0.) s=uLens.xy+(s-uLens.xy)*uMag; return vec3(s,e.z); }
void main(){ vec3 a=bend(p),b=bend(q); vec3 A=proj(a),B=proj(b); vec2 t=(B.xy-A.xy)*vec2(uAsp,1.); t/=length(t)+1e-6; vec2 n=vec2(-t.y,t.x);
  vec3 rd=normalize(a-uEye); float bb=dot(uEye,rd),cc=dot(uEye,uEye)-uR*uR*.998,h=bb*bb-cc; float tt=-bb-sqrt(max(h,0.)); vis=(h>0.&&tt>0.&&tt<length(a-uEye)-.02)?0.:1.;
  sp=A.xy+n*d.y*uW/vec2(uAsp,1.); vd=d; gl_Position=vec4(sp,0,A.z<0.?-1.:1.); }`;
const LOOPF = `#version 300 es
precision highp float; in vec4 vd; in vec2 sp; in float vis; out vec4 o; uniform sampler2D uN; uniform float uT,uAsp,uGain; uniform vec3 uCol; uniform vec4 uLens;
void main(){ if(uLens.z>0.&&length((sp-uLens.xy)*vec2(uAsp,1.))>uLens.z) discard; if(vis<.9) discard;
  float x=vd.y; float core=exp(-x*x*3.5)-.03; float n=texture(uN,vec2(vd.x*.10*(vd.z>.5?1.:-1.)+uT*.02*(vd.z-.5)*2.+vd.z*7.,vd.z*3.7)).r; float m=texture(uN,vec2(vd.x*.5-uT*.05,vd.z*9.1)).g;
  float foot=(1.+1.6*exp(-vd.x*(1.-vd.x)*22.))*smoothstep(0.,.05,vd.x)*smoothstep(1.,.95,vd.x); float I=core*vd.w*foot*smoothstep(.30,.78,n*.75+m*.25)*2.2; o=vec4(uCol*I*uGain,0.); }`;

const DECODE = `
vec3 dec(sampler2D t,vec2 u,vec2 k){ vec3 c=texture(t,u).rgb; return (exp2(c*k.x)-1.)*k.y; }
`;
// Corridor and consulting room: path-traced light layers, one per light source, mixed live.
const ROOM = HEAD + DECODE + `
uniform sampler2D uA,uB,uC,uM,uN; uniform vec2 kA,kB,kC; uniform vec3 cA,cB,cC; uniform vec4 uView; /* centre, scale */ uniform float uT,uDoor,uOpen,uAur,uStars; uniform vec2 uKick;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 aurora(vec2 u){ vec3 c=vec3(0); for(int i=0;i<3;i++){ float fi=float(i); float x=u.x*2.2+fi*.37; float b=.45+.20*sin(x*3.+uT*.13+fi*2.)+.25*(texture(uN,vec2(x*.12+uT*.004,fi*.3)).r-.5); float y=u.y-b; float ray=texture(uN,vec2(x*.9+uT*.01,fi*.17)).r; float I=smoothstep(-.02,.03,y)*exp(-y*(4.+3.*ray))*(.35+1.3*ray*ray); c+=mix(vec3(.10,1.,.45),vec3(.65,.15,.8),smoothstep(.05,.45,y))*I; } return c; }
void main(){
  vec2 u=(vec2(v.x,1.-v.y)-.5)*uView.zw+uView.xy; vec3 c;
  if(uDoor>.5){
    c=dec(uA,u,kA)*cA+dec(uB,u,kB)*cB;
    if(uOpen>0.){ // the leaf swings away on its right-hand hinge; everything it uncovers is her
      const float w=5.6657/4.4, H=.76004,T=.09489,vc=.33648; float X=(u.x-.5)*w, hx=(.58118-.5)*w, W=(.58118-.41882)*w; float a=uOpen; 
      float s=(hx-X)/(cos(a)+X*sin(a)); float z=1.+s*sin(a); float yy=vc+(u.y-vc)*z;
      if(u.x>.41882&&u.x<.58118&&u.y>T&&u.y<H){ 
        vec3 hot=vec3(34.,25.,16.); if(s>0.&&s<W&&yy>T&&yy<H){ vec2 q=vec2(.5+(hx-s)/w,yy); c=dec(uA,q,kA)*cA*(1.+.6*sin(a)); c+=vec3(1.6,1.,.5)*.06*sin(a); } else c=hot; }
      float fx=(u.x-(.5+(hx-W*.5)/w))*1.78; float fl=smoothstep(H-.01,H+.02,u.y); float spread=.055+(u.y-H)*.9; float fan=smoothstep(spread,spread*.6,abs(fx+.02))*fl; 
      c+=(dec(uB,u,kB)*60.*fan+dec(uA,u,kA)*.8)*vec3(1.5,1.1,.7)*sin(a)*1.2;
    }
  } else {
    c=dec(uA,u,kA)*cA+dec(uB,u,kB)*cB+dec(uC,u,kC)*cC;
    float m=texture(uM,u).r; if(m>.01){ vec2 q=(u-vec2(.123,.187))/vec2(.184,.352); vec3 s=vec3(.00018,.00026,.0005)*(1.+q.y); vec2 g=u*vec2(1920.,1080.)/7.; vec2 id=floor(g); float h=hash(id); vec2 f=fract(g)-.5-(vec2(hash(id+3.),hash(id+7.))-.5)*.6; s+=vec3(.9,.95,1.)*step(.93,h)*exp(-dot(f,f)*60.)*.05*uStars*(.6+.4*sin(uT*2.+h*90.)); s+=aurora(vec2(q.x*.6,1.-q.y))*uAur; c+=s*m; }
  }
  o=vec4(c,1.);
}`;

// The spot on its own: in the jar, in the room, in the sky.
const FLOWER = HEAD + SUNLIB + `
uniform vec4 uBox; uniform vec2 uRes; uniform float uRot,uTilt,uGain,uGlow,uIn,uIso;
void main(){ vec2 s=(v*2.-1.)*vec2(uRes.x/uRes.y,1.); vec2 p=(s-uBox.xy)/uBox.z; float r0=length(p); p.x/=max(.12,cos(uTilt)); float c=cos(uRot),n=sin(uRot); p=mat2(c,-n,n,c)*p; vec3 col=vec3(0); float a=0.;
  float px=2./uRes.y/uBox.z; if(dot(p,p)<4.){ Fd F; vec3 f=spot(p,px,F); a=f.y; col=ramp(mix(f.x,.050+.23*f.x*f.x+.10*f.x,uIso))*a; } // cut off from her it cools until the petals and the heart are nearly level
  vec3 gl=vec3(1.,.30,.07)*(.055*exp(-r0*1.15)+.020*exp(-r0*.42)); col=col+gl*uGlow*(1.-.8*a)*smoothstep(uIn*1.02,uIn*.4,r0);
  o=vec4(col*uGain,a*step(.001,uGain)); }`;

const LAND = HEAD + DECODE + `
uniform sampler2D uA,uB,uC,uD,uM,uL,uN,uG; uniform vec2 kA,kB,kC,kD; uniform vec3 cA,cB,cC,cD; uniform vec4 uView; uniform float uT,uDawn,uAur; uniform vec4 uSun; /* xy plate, radius, on */ uniform vec4 uMoon; /* xy, radius, gain */ uniform vec3 uFlame; uniform vec2 uAspect;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 ramp(float I){ I=max(I,0.); return vec3(1.60*pow(I,.96),.93*pow(I,1.68),.36*pow(I,2.8)); }
vec3 sky(vec2 u,bool full){
  float h=clamp((.70-u.y)/.70,0.,1.); vec2 a=vec2(16./9.,1.);
  vec3 night=mix(vec3(.0040,.0038,.0062),vec3(.0006,.0010,.0030),pow(h,.55));
  float dS=length((u-uSun.xy)*a); 
  vec3 c=night; 
  float dw=uDawn; vec3 lo=mix(vec3(.10,.018,.010),vec3(1.05,.42,.11),dw), hi=mix(vec3(.006,.006,.016),vec3(.16,.13,.20),dw);
  c+=mix(lo,hi,smoothstep(0.,.75,h+.10*(texture(uN,u*vec2(.25,.6)).a-.5)))*dw*(.35+.65*exp(-dS*.9));
  if(full){ vec2 g=u*vec2(1920.,1080.)/9.; vec2 id=floor(g); float k=hash(id); vec2 f=fract(g)-.5-(vec2(hash(id+3.),hash(id+7.))-.5)*.7; float st=step(.90,k)*pow(hash(id+11.),5.)*exp(-dot(f,f)*70.); float mw=texture(uN,vec2(u.x*.5+u.y*.35,u.y*.4-u.x*.3)*.8).a*exp(-pow((u.x*.8-u.y*1.1+.15)*3.2,2.)); 
    c+=(vec3(.85,.92,1.)*st*.16*(.55+.45*sin(uT*(1.+3.*hash(id+5.))+k*80.))+vec3(.0045,.0042,.0055)*mw)*(1.-min(1.,dw*2.5));
    for(int i=0;i<3;i++){ float fi=float(i); float x=u.x*1.7+fi*.41; float b=.30+.10*sin(x*3.1+uT*.10+fi*2.)+.22*(texture(uN,vec2(x*.10+uT*.003,fi*.3)).r-.5); float y=(.78-u.y)-b; float ray=texture(uN,vec2(x*.75+uT*.008,fi*.17)).r; float I=smoothstep(-.03,.03,y)*exp(-y*(5.+4.*ray))*(.25+1.4*ray*ray); c+=mix(vec3(.05,1.,.42),vec3(.55,.12,.7),smoothstep(.05,.40,y))*I*uAur*smoothstep(.95,.1,u.x)*(1.-dw); }
  }
  if(uSun.w>0.){ vec2 d=(u-uSun.xy)*a; d.y*=1.+.05*smoothstep(.45,.75,u.y); float sh=(texture(uN,vec2(u.x*.6,u.y*5.-uT*.05)).r-.5)*.006*smoothstep(.35,.72,u.y); d.x+=sh; float r=length(d)/uSun.z; vec3 ext=pow(vec3(1.,.66,.36),vec3(2.6*smoothstep(.10,.80,u.y)));
    if(r<1.&&full){ float mu=sqrt(1.-r*r); vec3 n=vec3(d/uSun.z,mu); vec2 q=n.xy/(1.+.6*n.z); float g=texture(uG,q*3.6).r, gb=texture(uG,q*1.45+.3).r; g=.47+.47*g+.22*(gb-.5)+.6*(texture(uN,q*.55).a-.5); vec3 s=ramp(1.22*g*(.42+.58*pow(mu,.55)))*mix(vec3(1.,.55,.25),vec3(1.12,1.15,1.2),smoothstep(0.,.8,mu)); c=mix(c,s*ext*uSun.w,smoothstep(0.,.012,1.-r)); }
    else { r=max(r,1.); c+=vec3(1.,.42,.12)*ext*uSun.w*(.55*exp(-(r-1.)*7.)+.22*exp(-(r-1.)*1.6)); 
      if(full&&r<1.2){ float an=atan(d.y,d.x); float fl=texture(uN,vec2(an*1.3,r*.7-uT*.004)).a*.55+texture(uN,vec2(an*3.1,r*1.2-uT*.007)).r*.45; c+=vec3(1.7,.32,.05)*ext*uSun.w*smoothstep(1.+.20*pow(fl,4.)+.004,1.,r)*(.3+fl); } } }
  float dm=length((u-uMoon.xy)*a)/uMoon.z; c+=vec3(1.,.27,.055)*uMoon.w*(.030*exp(-(dm)*.75)+.010*exp(-dm*.22));
  if(full){ // thin cloud, lit by whoever is up
    float q=texture(uN,vec2(u.x*.30+uT*.0012,u.y*1.5)).a*.55+texture(uN,vec2(u.x*.9+uT*.002,u.y*4.2)).r*.30+texture(uN,vec2(u.x*2.1,u.y*9.)).g*.15; float cl=smoothstep(.50,.78,q)*smoothstep(.02,.35,u.y)*.8; 
    vec3 lit=vec3(1.,.30,.07)*uMoon.w*.055*exp(-dm*.32)+vec3(1.,.50,.22)*dw*(.25+.6*exp(-dS*1.6)); c=mix(c,c*.30+lit*(.4+.9*q),cl*(.85-.3*dw)); }
  return c;
}
void main(){
  vec2 u=(vec2(v.x,1.-v.y)-.5)*uView.zw+uView.xy; vec3 m=texture(uM,u).rgb;
  float wind=(texture(uN,vec2(u.x*1.1-uT*.045,u.y*2.6)).r-.5); vec2 w=u; w.x+=wind*.0034*m.b*smoothstep(.68,1.,u.y); w.y+=abs(wind)*.0012*m.b*smoothstep(.68,1.,u.y);
  float al=texture(uL,w).r; vec3 mm=texture(uM,w).rgb;
  vec3 c=dec(uA,w,kA)*cA+dec(uB,w,kB)*cB+dec(uC,w,kC)*cC+dec(uD,w,kD)*cD;
  if(mm.r>.01){ // the lake gives back whatever is above it
    float k=max(0.,u.y-.728); float rp=(texture(uN,vec2(u.x*9.,u.y*130.-uT*.10)).r-.5)+(texture(uN,vec2(u.x*21.,u.y*260.+uT*.16)).g-.5); vec2 r=vec2(u.x+rp*.010,.728-k*5.-abs(rp)*.10-.04); vec3 s=sky(r,false); 
    float mx=exp(-pow((u.x-uMoon.x+rp*.030)/.020,2.))*smoothstep(.10,.42,rp*.5+.35); s+=vec3(1.6,.62,.18)*uMoon.w*.16*mx; float sx=exp(-pow((u.x-uSun.x+rp*.05)/(uSun.z*.42),2.)); s=mix(s,vec3(.10,.045,.02)*(.2+uDawn),smoothstep(.60,.68,r.y)*.7); s+=vec3(1.5,.60,.16)*uSun.w*sx*(.30+.9*rp); c+=s*.75*mm.r; }
  float hz=mm.g*(1.-mm.r); vec3 fog=vec3(1.,.30,.08)*uMoon.w*.007+vec3(.0016,.0018,.0035)+vec3(1.,.42,.13)*uDawn*.50*exp(-abs(u.x-uSun.x)*1.5); c=mix(c,fog,al*hz*(.62+.25*smoothstep(.62,.73,u.y)));
  c+=sky(u,true)*(1.-al);
  vec2 f=(u-uFlame.xy)*vec2(16./9.,1.); float fd=length(f*vec2(1.,.62)); c+=vec3(1.,.55,.18)*uFlame.z*(9.*exp(-fd*fd*160000.)+.05*exp(-fd*55.)+.006*exp(-fd*9.));
  o=vec4(c,1.);
}`;

const DOWN = HEAD + `uniform sampler2D s; uniform vec2 px; void main(){ vec3 c=texture(s,v).rgb*4.; c+=texture(s,v+px*vec2(-1,-1)).rgb; c+=texture(s,v+px*vec2(1,-1)).rgb; c+=texture(s,v+px*vec2(-1,1)).rgb; c+=texture(s,v+px*vec2(1,1)).rgb; o=vec4(min(c/8.,vec3(60.)),1.); }`;
const UP = HEAD + `uniform sampler2D s; uniform vec2 px; uniform float k; void main(){ vec3 c=vec3(0); c+=texture(s,v+px*vec2(-2,0)).rgb+texture(s,v+px*vec2(2,0)).rgb+texture(s,v+px*vec2(0,-2)).rgb+texture(s,v+px*vec2(0,2)).rgb; c+=2.*(texture(s,v+px*vec2(-1,-1)).rgb+texture(s,v+px*vec2(1,-1)).rgb+texture(s,v+px*vec2(-1,1)).rgb+texture(s,v+px*vec2(1,1)).rgb); o=vec4(c/12.*k,1.); }`;

const FINAL = HEAD + `
uniform sampler2D s,b,uN; uniform float uE,uBloom,uT,uWhite,uBlack,uVig,uSat; uniform vec2 uRes; uniform vec4 uAfter; uniform vec4 uAC; uniform float uHeat; uniform vec4 uCme; uniform float uShock;
float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec2 u=v; float asp=uRes.x/uRes.y; 
  if(uShock>0.&&uShock<1.){ vec2 d=(v-uCme.xy)*vec2(asp,1.); float r=length(d); float w=exp(-pow((r-uShock*1.9)*9.,2.))*(1.-uShock); u-=normalize(d+1e-5)*w*.028/vec2(asp,1.); }
  vec3 c=texture(s,u).rgb; vec3 g=texture(b,u).rgb;
  g*=.24; c=mix(c,g,uBloom);
  c*=uE; float r=length((v-.5)*vec2(asp,1.)); c*=1.-uVig*smoothstep(.35,1.15,r);
  c+=uWhite*vec3(9.,8.,6.5);
  c=1.-exp(-c); c=pow(c,vec3(1./2.2)); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,uSat); c=mix(c,c*c*(3.-2.*c),.42);
  // what the retina keeps after she has gone
  if(uAfter.w>0.){ vec2 d=(v-uAfter.xy)*vec2(asp,1.); float n=texture(uN,d*.8+uT*.01).r-.5; float q=length(d)/uAfter.z+n*.035; float disc=smoothstep(1.12,.74,q); float rim=exp(-pow((q-1.)*7.,2.)); vec3 a=uAC.rgb*disc+vec3(.10,.42,.30)*rim*.55*uAC.a; float k=uAfter.w*(.82+.18*texture(uN,vec2(uT*.05,.3)).r*2.); c=mix(c,c*(1.-.75*disc),k*l)+a*k*(1.-l); }
  c*=1.-uBlack; c+=(hash(gl_FragCoord.xy+fract(uT*7.13)*311.)-.5)*(.024-.010*l);
  o=vec4(c,1.); }`;

// Glare, streamers and the ragged pink edge you only ever see in an eclipse.
const HALO = HEAD + `uniform sampler2D uN; uniform vec4 uC; uniform vec2 uRes; uniform float uT,uSpin,uFl;
void main(){ vec2 s=(v*2.-1.)*vec2(uRes.x/uRes.y,1.)-uC.xy; float r=length(s)/uC.z; if(r<.94) discard; float a=atan(s.y,s.x)/TAU; float e=max(0.,r-1.);
  float n=texture(uN,vec2(a*2.+uSpin*.1,.13+uT*.004)).a, f=texture(uN,vec2(a*3.,e*.35-uT*.012)).r*.65+texture(uN,vec2(a*9.,e*1.1-uT*.03)).g*.35, st=texture(uN,vec2(a*5.+.3,uT*.006)).r;
  float tall=pow(texture(uN,vec2(a*2.+uSpin*.2,uT*.0025+.7)).a,3.); float h=.016+.07*f*f+.34*tall*f; float fl=smoothstep(h,h*.1,e)*(.35+1.1*f);
  vec3 c=vec3(2.2,.30,.03)*fl*1.2; 
  c+=vec3(1.,.62,.30)*(.42*exp(-e*7.)+.115*exp(-e*2.0)*(.55+.9*n)+.05*exp(-e*.75)*(.5+st)); c*=1.+uFl*2.;
  o=vec4(c*uC.w*smoothstep(.94,.985,r),0.); }`;
const CME = HEAD + `uniform sampler2D uN; uniform vec4 uC; uniform vec2 uRes; uniform float uT;
void main(){ vec2 s=((v*2.-1.)*vec2(uRes.x/uRes.y,1.)-uC.xy)/uC.z; float t=uC.w; vec2 dir=normalize(vec2(-.80,.52)); vec2 q=vec2(dot(s,dir),dot(s,vec2(-dir.y,dir.x)));
  float g=1.-pow(1.-t,2.2); vec2 c=vec2(.95+g*2.9,0.); float rad=.20+g*2.1; vec2 d=(q-c)/vec2(1.,1.15); float w=texture(uN,q*.045-vec2(t*.10,0.)).a-.5; float a=atan(d.y,d.x)/TAU; float r=length(d)/rad+w*.35;
  // threads of the same field that made the loops, wrapped round a bubble
  float th=texture(uN,vec2(r*.34-t*.12+w*.08,abs(a)*.35+.2)).r*.6+texture(uN,vec2(r*.95-t*.3,abs(a)*.6+.7)).g*.4; float bright=texture(uN,vec2(abs(a)*.5,t*.08+.4)).a;
  float shell=exp(-pow((r-.88)*3.4,2.))*smoothstep(.42,.86,th)*(.4+1.4*bright); float haze=smoothstep(1.08,.55,r)*.13; float edge=exp(-pow((r-.99)*17.,2.))*.5*(.4+bright);
  vec2 k=q-vec2(.95+g*1.75,w*1.1); float tw_=texture(uN,vec2(k.x*.16-t*.15,k.y*.30+w*.5)).r; float core=exp(-dot(k*vec2(1.05,2.3),k*vec2(1.05,2.3))*(4.6-3.2*t))*smoothstep(.30,.85,tw_);
  float leg=exp(-pow((abs(q.y)-(.12+.50*max(0.,q.x-.95)*(.6+.4*g)))*(7.-3.*t),2.))*smoothstep(.85,1.1,q.x)*smoothstep(c.x+.3,c.x-1.1,q.x)*smoothstep(.35,.8,texture(uN,vec2(q.x*.05-t*.12,q.y*.6)).r);
  float fade=pow(1.-t,1.25)*smoothstep(0.,.05,t); vec3 col=vec3(1.5,.62,.24)*(shell*.95+haze+edge*.6)+vec3(2.1,.46,.11)*(core*2.6+leg*.9); o=vec4(col*fade*2.4*smoothstep(.86,1.02,length(s)),0.); }`;

// Instruments: pre-rendered, laid over the graded picture so they stay steel whatever the exposure does.
const TOOLV = `#version 300 es
in vec2 a; out vec2 v; uniform vec4 uQ; void main(){ v=a*.5+.5; vec2 p=vec2(uQ.x+v.x*uQ.z,uQ.y+(1.-v.y)*uQ.w); gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0,1); }`;
const TOOLF = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D s; uniform float uA; void main(){ vec2 u=vec2(v.x,1.-v.y); if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) discard; vec4 c=texture(s,u); c.rgb*=c.a; o=c*uA; }`;
