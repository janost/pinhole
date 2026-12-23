// All GLSL except the fur. Lighting is worked out in the coordinates of whichever world is being drawn. The worlds are identical,
// so one set of shadow maps, one ground light and one environment serve every level.
export const COMMON = `
const float PI=3.14159265;
uniform mat4 uVP; uniform vec3 uCam; uniform float uTime, uLamp, uFire;
uniform vec3 uMoon;            // the lamp one world up
uniform vec3 uLampP;           // the lamp in this world
uniform vec3 uTint; uniform vec4 uHaze; uniform float uHazeK;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
const vec3 LAMPC=vec3(1.,.74,.46);
const vec3 MOONC=vec3(.62,.80,1.12);
float pcf(sampler2DShadow m,vec4 q,float r,vec2 fc){
 vec3 s=q.xyz/q.w; if(q.w<=0.||any(lessThan(s.xy,vec2(0)))||any(greaterThan(s.xy,vec2(1)))||s.z>1.)return 1.;
 float a=h2(fc)*6.283,o=0.; for(int i=0;i<8;i++){float f=(float(i)+.5)/8.,t=a+float(i)*2.39996;o+=texture(m,vec3(s.xy+vec2(cos(t),sin(t))*sqrt(f)*r,s.z));} return o/8.;}
float ggx(vec3 n,vec3 v,vec3 l,float r){vec3 h=normalize(v+l);float a=r*r,a2=a*a,d=max(dot(n,h),0.);d=d*d*(a2-1.)+1.;float k=(r+1.)*(r+1.)*.125,nl=max(dot(n,l),0.),nv=max(dot(n,v),1e-3);return a2/(PI*d*d)*nl/((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.+1e-4)*nv;}
vec3 haze(vec3 c,float d){c*=uTint;return mix(uHaze.rgb,c,(1.-uHaze.a)*exp(-d*uHazeK));}
`;

// ── solid geometry ──
export const SOLID_VS = COMMON + `
layout(location=0) in vec3 aPos;layout(location=1) in vec4 aNor;layout(location=2) in vec4 aCol;layout(location=3) in uvec4 aMat;
uniform mat4 uModel; uniform mat4 uG[12]; uniform float uCover;
out vec3 vP,vN;out vec4 vC;flat out int vM;out vec2 vQ;out vec3 vL;invariant gl_Position;
void main(){vec3 p=aPos;vM=int(aMat.x);vQ=vec2(aMat.yz)/255.;
 #ifdef VILLAGE
 if(vM==4)p.y-=(1.-uCover)*vQ.y*.62;
 #endif
 vL=p;mat4 M=uG[int(aMat.w)];vec4 w=M*vec4(p,1);vec3 n=mat3(M)*aNor.xyz;
 #ifdef MODEL
 w=uModel*vec4(p,1);n=mat3(uModel)*aNor.xyz;
 #endif
 vP=w.xyz;vN=n;vC=aCol;gl_Position=uVP*vec4(vP-uCam,1);
 #ifdef PRE
 if(vM==28)gl_Position=vec4(2,2,2,1);
 #endif
}`;

export const DEPTH_VS = `
layout(location=0) in vec3 aPos;layout(location=3) in uvec4 aMat;uniform mat4 uG[12];uniform mat4 uModel,uSM;uniform float uCover;
void main(){vec3 p=aPos;
 #ifdef VILLAGE
 if(int(aMat.x)==4)p.y-=(1.-uCover)*float(aMat.z)/255.*.62;
 #endif
 #ifdef MODEL
 vec4 w=uModel*vec4(p,1);
 #else
 vec4 w=uG[int(aMat.w)]*vec4(p,1);
 #endif
 gl_Position=uSM*w;
 #ifndef VILLAGE
 int m=int(aMat.x);if(m==27||m==28||m==31)gl_Position=vec4(2,2,2,1);
 #endif
}`;
export const DEPTH_FS = `void main(){}`;

// ── the village ──
export const VILLAGE_FS = COMMON + `
in vec3 vP,vN;in vec4 vC;flat in int vM;in vec2 vQ;in vec3 vL;out vec4 o;
uniform sampler2DShadow uSM2;uniform mat4 uSM2M;uniform sampler2D uGlow;uniform vec4 uDome;uniform float uCover;uniform vec3 uOut;
// height field for wind-packed snow
float drift(vec2 p){return n2(p*1.1)*.5+n2(p*vec2(2.6,1.7)+7.)*.22+n2(p*7.)*.05;}
void main(){
 vec3 n=normalize(vN),V=vP-uCam;float dist=length(V);V/=dist;
 vec3 alb=vC.rgb*vC.rgb;float ao=vC.a,rough=.85,emi=0.;vec3 E=vec3(0);bool snow=vM==4||vM==5;
 float px=dist*.0011; // roughly a pixel, to fade detail before it aliases
 float det=smoothstep(.10,.0,px);
 if(vM==0){alb*=.70+.34*fbm(vL.xy*1.3+vL.z*2.)+.20*fbm(vL.xy*vec2(9.,5.)+vL.z*7.);n=normalize(n+(fbm(vL.xy*14.+vL.z*14.)-.5)*.22*det);}
 if(vM==1){vec3 q=vL*vec3(2.2,vQ.x>.5?7.:3.4,2.2);float r=floor(q.y);vec2 b=vec2(q.x+q.z+.5*mod(r,2.),q.y);vec2 f=fract(b);float m=smoothstep(.0,.10,min(min(f.x,1.-f.x)*2.,min(f.y,1.-f.y)));alb*=mix(1.,mix(.62,1.,m)*(.72+.5*h2(floor(b))),det);}
 if(vM==2){alb*=.75+.4*n2(vec2((vL.x+vL.z)*9.,vL.y*1.3));rough=.6;}
 if(vM==3){float r=vL.y*4.2;alb*=.65+.5*h2(vec2(floor((vL.x+vL.z)*3.+floor(r)*.5),floor(r)));alb*=mix(1.,.6+.4*smoothstep(0.,.25,fract(r)),det);}
 if(vM==6){float u=vQ.y,v=vC.a;vec2 q=vec2(u,v);float cur=smoothstep(.20,.16,min(u,1.-u)+.05*sin(v*9.+u*30.)*.4);float lit=vC.r;
  vec3 w=mix(vec3(1.,.50,.16),vec3(1.,.72,.36),vC.g/max(vC.r,.01)*.8);float g=.55+.75*exp(-length((q-vec2(.5+.2*(vC.b-.5),.62))*vec2(1.,1.2))*2.6);
  if(vC.b<.25)w=mix(w,vec3(.95,.62,.4),.4);E=w*g*lit*lit*mix(1.,.42,cur)*3.4;alb=vec3(.02);rough=.08;ao=1.;}
 if(vM==7){float s=smoothstep(.55,.95,n.y*.95+.42*n2(vL.xz*2.3)+.22*n2(vL.xz*9.)*det)*uCover*vQ.x;alb=mix(alb*(.7+.6*n2(vL.xz*13.+vL.y*5.)),vec3(.80,.85,.93),s*.92);if(s>.5)snow=true;}
 if(vM==8){float c=smoothstep(.02,.0,abs(fbm(vL.xz*.9)-.48))*.35+smoothstep(.012,.0,abs(n2(vL.xz*2.3+4.)-.5))*.2;alb=mix(vec3(.05,.10,.14),vec3(.6,.7,.78),clamp(c+.18*fbm(vL.xz*3.)+smoothstep(.55,.8,fbm(vL.xz*.6+9.))*.7,0.,1.));rough=.16;}
 if(vM==10){E=vC.rgb*vC.rgb*vQ.x*vQ.x*9.;}
 vec3 geoN=n;
 if(vM==5){float e=.05+px*2.;vec2 p=vP.xz;float a=drift(p);vec3 b=vec3(a-drift(p+vec2(e,0)),0,a-drift(p+vec2(0,e)))/e;n=normalize(n+b*.30*smoothstep(.5,.0,px));}
 if(vM==4){float e=.04+px*2.;vec3 p=vP*3.;float a=n3(p);n=normalize(n+(vec3(a)-vec3(n3(p+vec3(e*3.,0,0)),n3(p+vec3(0,e*3.,0)),n3(p+vec3(0,0,e*3.))))/e*.035);}
 if(snow&&vM!=7)alb=vec3(.86,.89,.94);
 vec3 up=vec3(0,1,0);
 vec2 guv=(vP.xz-uDome.xz)/uDome.w*.5+.5;vec4 gl=texture(uGlow,guv);
 // moon
 vec3 L=normalize(uMoon-vP);float nl=dot(n,L),wrap=snow?.18:0.;float dif=max(0.,(nl+wrap)/(1.+wrap));
 vec4 sq=uSM2M*vec4(vP+geoN*.10,1);float sh=pcf(uSM2,sq,.0016,gl_FragCoord.xy);
 vec3 moon=MOONC*uLamp*1.12;
 vec3 c=alb*moon*dif*sh;
 if(snow){c+=alb*moon*vec3(.10,.22,.42)*.20*(sh*.7+.3)*(1.-max(nl,0.)); // light that has been under the surface
  float g=h3(floor(vP*22.*exp2(max(0.,ceil(log2(.018/px))))));vec3 gd=normalize(vec3(h1(g*91.),h1(g*17.3),h1(g*53.7))-.5);float sp=pow(max(dot(gd,normalize(L-V)),0.),180.)*step(.55,g);c+=moon*sp*sh*3.2*smoothstep(.05,.0,px);}
 c+=alb*moon*sh*ggx(n,-V,L,rough)*(snow?.3:1.)/max(alb.g,.1)*.05;
 // the sky is a room with the lights low
 float hem=.5+.5*n.y;vec3 amb=mix(vec3(.020,.022,.045),vec3(.055,.085,.170),hem)*(.35+.65*uLamp);
 amb+=vec3(.045,.020,.010)*max(0.,.5-.5*n.z)*uFire;
 if(vM==5||vM==8)ao*=gl.a;
 c+=alb*amb*ao*1.5;
 // windows on snow
 float hg=max(0.,vP.y+5.6);vec3 glow=gl.rgb*(vM==5||vM==8?1.:exp(-hg*.42)*(.55-.35*n.y));c+=alb*glow*(vM==9?2.:1.)*(vM==5?.75+.6*(n.z-geoN.z+n.x-geoN.x):1.);
 if(vM==8||vM==6){vec3 r=reflect(V,n);float f=.03+.97*pow(1.-max(dot(-V,n),0.),5.);c+=f*(vec3(.05,.08,.15)*(.3+.7*uLamp)+moon*smoothstep(.9965,.999,dot(r,L))*14.*sh+moon*pow(max(dot(r,L),0.),60.)*.5);}
 c+=E;
 // air: the length of the ray that is inside the glass
 vec3 oc=uCam-uDome.xyz;float b=dot(oc,V),k=dot(oc,oc)-uDome.w*uDome.w;float t0=k>0.?-b-sqrt(max(0.,b*b-k)):0.;float in_=max(0.,dist-max(0.,t0));
 float f=1.-exp(-in_*.0085);vec3 air=mix(vec3(.020,.034,.070),vec3(.075,.115,.19),pow(max(dot(V,L),0.),3.))*(.25+.75*uLamp)+vec3(.05,.022,.008)*exp(-hg*.3)*.55;
 c=mix(c,air,f);
 o=vec4(min(haze(c,dist),24.)*uOut.x,uOut.y);}`;

// Light on the ground from every window and lamp, and the shade of the buildings. One texel is about a hand.
export const GLOW_FS = COMMON + `in vec2 vUv;out vec4 o;uniform sampler2D uH,uL;uniform int uNL;uniform vec4 uBox[24];uniform float uBa[24];uniform int uNB;uniform vec3 uFir[90];uniform int uNF;uniform vec4 uDome;
void main(){vec2 xz=uDome.xz+(vUv-.5)*2.*uDome.w;vec3 p=vec3(xz.x,texture(uH,vUv).r,xz.y);p.y=min(p.y,-3.2);vec3 c=vec3(0);
 for(int i=0;i<uNL;i++){vec4 a=texelFetch(uL,ivec2(i,0),0),b=texelFetch(uL,ivec2(i,1),0);vec3 k=texelFetch(uL,ivec2(i,2),0).rgb;vec3 d=a.xyz-p;float r2=dot(d,d)+.25;float r=sqrt(r2);if(r>16.)continue;vec3 l=d/r;
  float w=max(0.,dot(-l,b.xyz)*1.1-.02),g=max(l.y,0.)*.8+.2;w=b.y<-.5?w*w:w;float s=1.-r*r/256.;c+=k*a.w*w*g/r2*s*s;}
 float ao=1.;
 for(int i=0;i<uNB;i++){vec2 d=xz-uBox[i].xy;float s=sin(uBa[i]),q=cos(uBa[i]);d=vec2(d.x*q-d.y*s,d.x*s+d.y*q);vec2 e=abs(d)-uBox[i].zw;float D=length(max(e,0.))+min(max(e.x,e.y),0.);ao*=1.-.72*exp(-max(D,0.)/1.1);}
 for(int i=0;i<uNF;i++){float D=length(xz-uFir[i].xy)/uFir[i].z;ao*=1.-.55*smoothstep(1.35,.1,D);}
 o=vec4(c*.95,ao);}`;

// ── the room ──
export const ROOM_FS = COMMON + `
in vec3 vP,vN;in vec4 vC;flat in int vM;in vec2 vQ;in vec3 vL;out vec4 o;
uniform sampler2DShadow uSM1,uSM2;uniform mat4 uSM1M,uSM2M;uniform samplerCube uEnv;uniform sampler2D uPlaque;uniform float uFar;uniform vec3 uOut;uniform vec4 uBall;
// Moonlight that got between the glazing bars. t is how far the light has travelled since the window.
float panes(vec3 p,vec3 L,out vec3 q){float t=(-.055-p.z)/L.z;q=p+L*t;if(t<0.)return 0.;float s=.004+t*.045;
 float m=smoothstep(-s,s,.345-abs(q.x))*smoothstep(-s,s,q.y-.036)*smoothstep(-s,s,1.0-q.y);
 float bx=min(abs(q.x-.12),abs(q.x+.12)),by=min(abs(q.y-.355),abs(q.y-.69));return m*mix(1.,smoothstep(-s,s,bx-.009),.92)*mix(1.,smoothstep(-s,s,by-.009),.92);}
float wood(vec3 p,out float gr){p*=vec3(1.,1.,1.);float w=n3(p*vec3(3.,30.,14.))*.5+n3(p*vec3(6.,60.,55.))*.25;float ring=sin((p.z*34.+n3(p*vec3(4.,9.,9.))*5.+p.y*20.)*2.);gr=w;return .72+.20*ring*.5+.5*w-.12*smoothstep(.55,.8,n3(p*vec3(9.,160.,190.)));}
void main(){
 vec3 n=normalize(vN),V=normalize(vP-uCam);float dist=length(vP-uCam);if(dot(n,V)>0.&&(vM==22||vM==28))n=-n;
 vec3 alb=vC.rgb*vC.rgb;float ao=vC.a,rough=.7,metal=0.,spec=.04;vec3 E=vec3(0);float sss=0.;
 if(vM==20){float g;vec3 p=vL;if(abs(n.y)<.6&&vL.y<-.12)p=p.yxz*vec3(.3,1.,1.);float w=wood(p,g);alb*=w*1.15;rough=.34+.22*g;spec=.045;n=normalize(n+vec3(0,0,(g-.4)*.05));}
 if(vM==21){rough=.42;alb*=.93+.1*n3(vL*60.);}
 if(vM==22){alb*=.85+.3*n3(vL*vec3(900.,900.,900.))+.12*n3(vL*50.);rough=.95;sss=.35;}
 if(vM==23){vec2 q=abs(vN.x)>.5?vL.zy:vL.xy;vec2 c=q*vec2(21.,21.);c.x+=.5*mod(floor(c.y),2.);vec2 f=fract(c)-.5;float a=atan(f.y,f.x),r=length(f);float m=smoothstep(.06,.0,abs(r-.24-.07*cos(a*5.)))*.7+smoothstep(.09,.06,r);alb=mix(alb,alb*vec3(1.5,1.3,.9)+.02,m*.30);rough=.9;}
 if(vM==24){rough=vQ.x;spec=.05;float b=smoothstep(.0022,.0,abs(vL.y-.0125))+smoothstep(.0035,.0,abs(vL.y+.001));if(vQ.x<.25&&length(vL.xz)>.03)alb=mix(alb,vec3(.03,.09,.22),clamp(b,0.,1.));}
 if(vM==25){rough=.95;alb*=.65+.7*n3(vL*vec3(1500.,1500.,1500.));sss=.3;}
 if(vM==26){metal=1.;rough=vQ.x;if(vQ.x>.8){rough=.42;metal=.55;vec2 uv=vec2(vQ.y,vC.a);float t=texture(uPlaque,uv).r;ao=1.;alb=mix(alb,vec3(.03,.02,.012),t);rough=mix(rough,.8,t);}}
 if(vM==27){float f=max(dot(n,-V),0.);E=mix(LAMPC*vec3(1.,.86,.72),vec3(1.,.90,.74),f)*(uFar>.5?.72+.30*f:4.5+3.*f)*uLamp*uLamp+vec3(.004);alb*=.10;
  if(uFar>.5){vec3 s=vL*vec3(38.);float m=fbm(s.xy*.7+s.z*.4)*.6+fbm(s.xz*1.9+4.)*.4;E*=.38+.80*smoothstep(.30,.58,m);}}
 if(vM==28){float u=vQ.y*2.-1.,v=vC.a;float t=uTime*1.6+vL.z*9.;float w=n2(vec2(u*2.+vL.z*31.,v*2.2-t*1.5))*.6+n2(vec2(u*5.,v*5.-t*2.7))*.4;float sh=1.-smoothstep(.0,.32,abs(u)*(.55+v)+v*.75-w*.85);if(sh<.02)discard;E=mix(vec3(1.,.16,.02),vec3(1.,.62,.18),sh*(1.-v*.6))*sh*4.5*uFire;alb=vec3(0);}
 if(vM==29){alb*=.6+.8*n3(vL*vec3(60.));rough=.8;}
 if(vM==30){metal=1.;rough=.09;alb=pow(vC.rgb,vec3(1.5));}
 if(vM==31){E=vC.rgb*vC.rgb*(uFar>.5?16.:7.)*(.72+.28*sin(uTime*(.5+h3(floor(vL*30.)))*1.7+h3(floor(vL*41.))*40.));}
 if(vM==32){float b=floor(vL.x*7.);alb*=(.7+.5*h1(b))*(.8+.35*n2(vec2(vL.x*60.,vL.z*5.+b*7.)))*(1.-.7*smoothstep(.47,.5,abs(fract(vL.x*7.)-.5)));rough=.4;}
 if(vM==33){alb*=.7+.5*n3(vL*90.);rough=.95;}
 if(vM==35){vec2 q=vec2(vL.z*9.+.5*mod(floor(vL.y*26.),2.),vL.y*26.);vec2 f=abs(fract(q)-.5);alb*=(.7+.6*h2(floor(q)))*(1.-.6*smoothstep(.42,.5,max(f.x*1.02,f.y)));rough=.9;}
 vec3 f0=mix(vec3(spec),alb,metal),dc=alb*(1.-metal);
 vec3 c=vec3(0);
 // lamp
 vec3 Ld=uLampP-vP;float d2=dot(Ld,Ld);vec3 L=Ld/sqrt(d2);float at=min(.40/(d2+.01),2.1)*uLamp;
 float sh=pcf(uSM1,uSM1M*vec4(vP+n*.0025,1),.0045,gl_FragCoord.xy);
 {vec3 b=uBall.xyz-vP;float tb=dot(b,L);if(tb>.01){float q=length(b-L*tb)/uBall.w;float foc=smoothstep(.40,.13,tb);sh*=mix(1.,.34+foc*(2.6*exp(-q*q*16.)+.8*exp(-q*q*60.))+.25*smoothstep(.75,.97,q),smoothstep(1.06,.94,q));}}
 float nl=dot(n,L),df=max(0.,(nl+sss*.4)/(1.+sss*.4));vec3 lc=LAMPC*at*.80*sh;
 if(vM!=27)c+=dc*lc*df+lc*f0*ggx(n,-V,L,max(rough,.14))*(metal>.5?1.4:1.);
 if(vM==22)c+=lc*pow(1.-max(dot(n,-V),0.),3.)*vec3(.35,.05,.05)*.5;
 // the moon, cut up by the window
 vec3 M=normalize(uMoon-vP),q;float pn=panes(vP+n*.002,M,q)*step(.0,vP.z);
 if(pn>.003){pn*=pcf(uSM2,uSM2M*vec4(q+M*.3,1),.004,gl_FragCoord.xy);vec3 mc=MOONC*uLamp*1.25*pn;c+=dc*mc*max(dot(n,M),0.)+mc*f0*ggx(n,-V,M,max(rough,.12));}
 // fire, fairy lights, and what bounces about
 vec3 Fd=vec3(-1.95,-.35,1.9)-vP;float fd=dot(Fd,Fd);vec3 fl=normalize(Fd);c+=dc*vec3(1.,.36,.10)*uFire*.62/(fd+.25)*max(0.,dot(n,fl)*.8+.2);
 vec3 Td=vec3(1.2,.3,2.6)-vP;c+=dc*vec3(1.,.72,.5)*.10/(dot(Td,Td)*.6+.4)*max(0.,dot(n,normalize(Td))*.7+.3);
 vec3 am=vec3(.070,.040,.022)*(.25+.75*uLamp)*(.6+.4*n.y)+vec3(.016,.026,.052)*max(0.,.4-n.z)*smoothstep(1.6,.0,vP.z)*(.3+.7*uLamp)+vec3(.012,.009,.010);
 if(vP.z<.42&&vP.y<.25&&vP.y>-.001&&n.y>.8)ao*=.72+.28*smoothstep(.0,.07,vP.z);
 c+=dc*am*ao*1.3;
 // reflections
 {vec3 r=reflect(V,n);float fr=pow(1.-max(dot(n,-V),0.),5.);vec3 F=f0+(max(vec3(1.-rough),f0)-f0)*fr;vec3 e=textureLod(uEnv,r,rough*7.).rgb;c+=e*F*ao*(metal>.5?1.:.8);}
 c+=E;
 o=vec4(min(haze(c,dist),24.)*uOut.x,uOut.y);}`;

// ── glass of the globe, seen from outside ──
export const GLOBE_VS = COMMON + `layout(location=0) in vec3 aPos;uniform vec4 uBall;out vec3 vP;void main(){vP=uBall.xyz+aPos*uBall.w;gl_Position=uVP*vec4(vP-uCam,1);}`;
export const GLOBE_FS = COMMON + `in vec3 vP;out vec4 o;uniform vec4 uBall;uniform sampler2D uInner;uniform samplerCube uEnv;uniform sampler2DShadow uSM1;uniform mat4 uSM1M;uniform float uNear;uniform vec4 uSmudge[6];
vec3 env(vec3 p,vec3 d,float l){ // the environment was taken from the centre of the glass; put the table and window back where they are
 float t=1.5;if(d.y<-.02)t=min(t,p.y/-d.y);if(d.z<-.02)t=min(t,(p.z+.03)/-d.z);t=max(t,.01);return textureLod(uEnv,normalize(p+d*t-uBall.xyz),l).rgb;}
void main(){vec3 n=normalize(vP-uBall.xyz),V=normalize(vP-uCam);float nv=max(dot(n,-V),0.);
 float ior=mix(1.33,1.0,uNear);vec3 d=uNear>.999?V:refract(V,n,1./ior);
 vec3 ax=normalize(uBall.xyz-uCam);float s=dot(uBall.xyz-vP,ax)/max(dot(d,ax),.08);vec3 X=vP+d*s;vec4 q=uVP*vec4(X-uCam,1);vec2 uv=q.xy/q.w*.5+.5;
 float ca=.0016*(1.-nv)*(1.-uNear);vec2 dir=normalize(uv-.5+1e-4);
 vec4 I=texture(uInner,uv);I.r=texture(uInner,uv+dir*ca).r;I.b=texture(uInner,uv-dir*ca).b;
 vec3 X2=vP+d*(-2.*dot(d,vP-uBall.xyz));vec3 n2_=normalize(X2-uBall.xyz);vec3 d2=refract(d,-n2_,ior);if(dot(d2,d2)<.1)d2=reflect(d,-n2_);
 vec3 bg=env(X2,d2,1.2)*vec3(.80,.92,1.);
 // the liquid is lit from the side: a soft crescent opposite the lamp
 vec3 Ll=normalize(uLampP-uBall.xyz);float cr=pow(max(dot(n2_,-Ll),0.),5.);bg+=LAMPC*uLamp*cr*.10;
 vec3 c=I.rgb+bg*(1.-I.a)*(1.-uNear);
 float edge=smoothstep(.34,.0,nv);c*=mix(1.,1.-.62*edge,1.-uNear);
 float F=.028+.972*pow(1.-nv,5.);vec3 R=reflect(V,n);
 vec3 r=env(vP,R,.0)*1.0;vec3 L=normalize(uLampP-vP);float ld=length(uLampP-vP);float sd=dot(R,L),ar=cos(atan(.046/ld));r+=vec3(1.,.90,.74)*uLamp*30.*smoothstep(ar-.004,ar+.002,sd);
 // paw marks
 float sm=0.;for(int i=0;i<6;i++){vec3 e=n-uSmudge[i].xyz;sm=max(sm,uSmudge[i].w*smoothstep(.17,.10,length(e)));}
 float fg=sm*(.5+.5*n3(n*42.));c=mix(c,c*.8+vec3(.13,.12,.115)*(uLamp*.8+.2),fg*.30*(1.-uNear));
 c+=r*F*(1.-uNear)*(1.-fg*.6);
 c+=LAMPC*uLamp*pow(max(dot(R,L),0.),260.)*.6*(1.-uNear);
 o=vec4(min(c,24.),1);}`;

// ── the same glass, seen from inside: a skin between the village and the room that is its sky ──
export const DOME_FS = COMMON + `in vec2 vUv;out vec4 o;uniform mat4 uInvVP;uniform vec4 uDome;uniform vec4 uSmudge[6];uniform vec3 uBubble;uniform vec3 uOut;
void main(){vec4 f=uInvVP*vec4(vUv*2.-1.,1,1);vec3 V=normalize(f.xyz/f.w);vec3 oc=uCam-uDome.xyz;float b=dot(oc,V),k=dot(oc,oc)-uDome.w*uDome.w;float t=-b+sqrt(max(0.,b*b-k));vec3 P=uCam+V*t,n=(P-uDome.xyz)/uDome.w;
 float g=1.-abs(dot(V,n));vec3 M=normalize(uMoon-uCam);float md=max(dot(V,M),0.);
 vec3 c=vec3(.018,.032,.066)*(.25+.75*uLamp)*(.6+1.5*g);                         // the glass itself
 c+=MOONC*uLamp*(pow(md,60.)*.10+pow(md,9.)*.05);                // lamp in the liquid
 vec3 R=reflect(V,-n);c+=MOONC*uLamp*pow(max(dot(R,normalize(uMoon-uDome.xyz)),0.),38.)*.12; // its ghost on the far side
 c+=vec3(.05,.022,.008)*exp(-max(P.y+6.,0.)*.10)*(.4+g);                           // the village, reflected in its own sky
 vec3 e=n-uBubble;float br=length(e);float bub=smoothstep(.085,.080,br);float rim=smoothstep(.055,.083,br)*bub;c+=MOONC*uLamp*(rim*.35+smoothstep(.02,.0,length(e-vec3(-.03,.0,.03)))*1.2);
 float a=.10+.45*g*g;
 float sm=0.;for(int i=0;i<6;i++){vec3 q=n-uSmudge[i].xyz;float r=length(q);sm=max(sm,uSmudge[i].w*smoothstep(.17,.09,r));}
 float fg=sm*(.45+.55*n3(n*34.));c+=vec3(.050,.058,.075)*fg*(.2+.8*uLamp);a+=fg*.35;
 o=vec4(c*uOut.x,a*uOut.x);}`;

// ── window panes: frost creeping in from the corners, and a little of the room ──
export const PANE_VS = COMMON + `out vec3 vP;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);vP=vec3(mix(-.352,.352,q.x),mix(.030,1.010,q.y),-.056);gl_Position=uVP*vec4(vP-uCam,1);}`;
export const PANE_FS = COMMON + `in vec3 vP;out vec4 o;uniform samplerCube uEnv;uniform vec3 uOut;uniform float uFrost;
float ridge(vec2 p){return pow(1.-abs(2.*n2(p)-1.),7.);}
// feathers: long needles that bend, with finer ones growing off them
float fern(vec2 p){p+=.35*vec2(n2(p*1.3),n2(p*1.3+5.));float s=0.;for(int i=0;i<3;i++){float a=float(i)*1.05+.3;vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*p;s=max(s,ridge(q*vec2(1.2,6.)+float(i)*9.));s=max(s,.7*ridge(q*vec2(3.5,17.)+float(i)*5.));}return s;}
void main(){vec2 p=vP.xy;vec2 c=vec2(p.x-.24*round(p.x/.24),p.y<.355?p.y-.195:p.y<.69?p.y-.5225:p.y-.845);vec2 e=vec2(.108,.155)-abs(c);float k=min(e.x,e.y)+.35*max(e.x,e.y);float id=h2(floor(p*3.)+7.);
 float fe=fern(p*24.);float r=k+.040*n2(p*21.)-.020-.034*n2(p*5.+3.)-.030*fe+(abs(p.x)<.12?.016:0.);float f=smoothstep(.036,-.014,r);float a=clamp(f*(.18+1.1*fe),0.,1.)*uFrost;
 vec3 V=normalize(vP-uCam);vec3 lit=LAMPC*uLamp*.40/(dot(uLampP-vP,uLampP-vP)+.01)*.30+MOONC*uLamp*.16+vec3(.01,.012,.02);vec3 R=reflect(V,vec3(0,0,sign(uCam.z+.056)));float F=.02+.98*pow(1.-abs(V.z),5.);
 vec3 g=uCam.z>-.056?min(textureLod(uEnv,R,2.).rgb,vec3(.5))*F:vec3(.03,.05,.09)*F;a*=.72;o=vec4((lit*a+g)*uOut.x,a);}`;

// ── snow ──
export const SNOWSIM_FS = COMMON + `in vec2 vUv;layout(location=0) out vec4 oP;layout(location=1) out vec4 oV;uniform sampler2D uP,uV,uH;uniform vec4 uDome;uniform float uDt,uGrav,uTurb,uLift;uniform vec3 uSwirl,uKick;
vec3 nz(vec3 p){return vec3(n3(p),n3(p+31.7),n3(p+71.3))-.5;}
// Divergence-free, so the flakes swirl without bunching up.
vec3 curl(vec3 p){const float e=.12;vec3 x=nz(p+vec3(e,0,0))-nz(p-vec3(e,0,0)),y=nz(p+vec3(0,e,0))-nz(p-vec3(0,e,0)),z=nz(p+vec3(0,0,e))-nz(p-vec3(0,0,e));return vec3(y.z-z.y,z.x-x.z,x.y-y.x)/(2.*e)*.42;}
void main(){ivec2 k=ivec2(gl_FragCoord.xy);vec4 P=texelFetch(uP,k,0),W=texelFetch(uV,k,0);float id=h2(vec2(k)+.5);vec3 p=P.xyz,v=W.xyz,r=p-uDome.xyz;
 float go=uTurb+uLift*2.;
 if(P.w>.5){ if(go>.12+.5*h1(id*77.+floor(uTime*8.))){P.w=0.;v=vec3(nz(p*.7+uTime)*7.)+vec3(0,2.+7.*id,0)*min(go,1.4);} else {oP=P;oV=vec4(0);return;} }
 vec3 w=cross(uSwirl,r)+curl(p*.085+vec3(0,uTime*.12,0))*(1.6+17.*uTurb)+curl(p*.27-uTime*.2)*(.5+5.*uTurb)+uKick;
 float fall=.9+1.1*h1(id*13.7);w.y-=fall*1.15*uGrav;if(uLift>0.)w.y+=uLift*(1.2-.05*(p.y+4.))*1.2;
 v+=(w-v)*(1.-exp(-uDt*(1.1+2.*id)));p+=v*uDt;r=p-uDome.xyz;float d=length(r),lim=uDome.w*.965;if(d>lim){vec3 n=r/d;p=uDome.xyz+n*lim;v-=n*max(0.,dot(v,n))*1.2;}
 float h=texture(uH,(p.xz-uDome.xz)/uDome.w*.5+.5).r;
 if(p.y<h+.03&&abs(p.x)<200.){ if(uGrav>.3&&uTurb<.35){ if(id<.16){float a=h1(id*991.+uTime)*6.283,q=sqrt(h1(id*37.+uTime*1.3))*36.;p=vec3(uDome.x+cos(a)*q,20.+16.*h1(id*5.1+uTime),uDome.z+sin(a)*q);v=vec3(0);} else {p.y=h+.03;P.w=1.;v=vec3(0);} } else {p.y=h+.05;v.y=abs(v.y)*.4+.5;} }
 oP=vec4(p,P.w);oV=vec4(v,0);}`;
export const SNOW_VS = COMMON + `uniform sampler2D uP;uniform float uPx,uSize,uAmt;uniform vec4 uDome;uniform sampler2DShadow uSM2;uniform mat4 uSM2M;uniform vec3 uRight,uUp;out vec2 vQ;out vec4 vC;
void main(){int w=textureSize(uP,0).x;ivec2 k=ivec2(gl_InstanceID%w,gl_InstanceID/w);vec4 P=texelFetch(uP,k,0);float id=h2(vec2(k)+.5);vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vQ=q;
 vec3 d=P.xyz-uCam;float z=length(d);float R=uSize*(.45+.9*id*id);float s=max(R,z*uPx*.85);float a=min(1.,R*R/(s*s)*1.6);
 float t=uTime*(1.+2.*id)+id*50.;vec3 n=normalize(vec3(sin(t),cos(t*.7+id*9.),sin(t*.53+2.)));vec3 V=d/z;float fc=.25+.75*abs(dot(n,V));if(P.w>.5)fc=1.;
 vec2 e=q*s;e.x*=fc;float an=t*.6;e=mat2(cos(an),sin(an),-sin(an),cos(an))*e;vec3 p=P.xyz+uRight*e.x+uUp*e.y;
 vec3 L=normalize(uMoon-P.xyz);vec4 sq=uSM2M*vec4(P.xyz,1);float sh=texture(uSM2,vec3(sq.xy/sq.w,sq.z/sq.w-.002));
 float gl=P.w>.5?-.35:pow(max(dot(reflect(V,n),L),0.),24.)*5.;vec3 c=MOONC*uLamp*(sh*(.55+gl)+.10)+vec3(.012,.016,.026)+vec3(.5,.30,.14)*exp(-max(P.y+5.5,0.)*.45)*.20;
 if(P.w>.5)a*=.16;a*=smoothstep(.8,5.,z)*uAmt;vC=vec4(c,a);gl_Position=a<.01?vec4(2,2,2,1):uVP*vec4(p-uCam,1);}`;
export const SNOW_FS = `in vec2 vQ;in vec4 vC;out vec4 o;uniform vec3 uOut;void main(){float r=length(vQ);float a=smoothstep(1.,.55,r)*vC.a;o=vec4(vC.rgb*a*uOut.x,a);}`;

// Smoke from the chimneys and halos round the lamps: soft discs, additive or over.
export const PUFF_VS = COMMON + `uniform vec4 uPuff[64];uniform float uPa[64];uniform vec3 uRight,uUp;out vec2 vQ;out float vA;flat out int vI;void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vQ=q;vI=gl_InstanceID;vec4 P=uPuff[gl_InstanceID];vA=uPa[gl_InstanceID]*smoothstep(1.5,9.,length(P.xyz-uCam));gl_Position=uVP*vec4(P.xyz+(uRight*q.x+uUp*q.y)*P.w-uCam,1);}`;
export const PUFF_FS = COMMON + `in vec2 vQ;in float vA;flat in int vI;out vec4 o;uniform float uSmoke;uniform vec3 uOut;void main(){float r=length(vQ);if(r>1.)discard;float a=1.-r*r;a*=a;
 if(uSmoke>.5){a*=vA*(.35+.9*fbm(vQ*1.4+float(vI)*7.+uTime*.05));o=vec4(vec3(.10,.13,.20)*(.3+.7*uLamp)*a,a);}else o=vec4(vec3(1.,.56,.24)*pow(a,4.)*vA,0.);o*=uOut.x;}`;

// ── eyeball ──
export const EYE_VS = COMMON + `layout(location=0) in vec3 aPos;uniform mat4 uModel;out vec3 vP,vL;void main(){vL=aPos;vec3 p=aPos;p.z+=.16*smoothstep(.80,1.,aPos.z);vec4 w=uModel*vec4(p,1);vP=w.xyz;gl_Position=uVP*vec4(vP-uCam,1);}`;
export const EYE_FS = COMMON + `in vec3 vP,vL;out vec4 o;uniform mat4 uModel;uniform vec3 uGaze;uniform float uPupil,uLid,uShine,uGlowE,uSide;uniform samplerCube uEnv;uniform vec3 uOut;
void main(){vec3 l=normalize(vL),V=normalize(vP-uCam);mat3 M=mat3(uModel);float sc=length(M[0]);M/=sc;vec3 v=transpose(M)*V;
 // refract into the cornea and meet the iris, which is a shallow plane behind it
 vec3 g=normalize(uGaze),r=normalize(cross(vec3(0,1,0),g)),u=cross(g,r);
 vec3 d=refract(v,l,1./1.36);float t=(.70-dot(l,g))/min(dot(d,g),-.12);vec3 h=l+d*max(t,0.);vec2 q=vec2(dot(h,r),dot(h,u))/.80;float R=length(q),A=atan(q.y,q.x);
 // slit: a vesica that opens to a disc
 float w=mix(.045,.80,uPupil),hh=mix(.78,.86,smoothstep(.0,.8,uPupil));float vd=abs(q.x)/(w*sqrt(max(1e-4,1.-min(1.,q.y*q.y/(hh*hh)))));float pup=smoothstep(1.06,.97,vd)*step(abs(q.y),hh);
 float fib=fbm(vec2(A*9.,R*2.2))*.6+fbm(vec2(A*26.,R*3.+4.))*.4;float cry=smoothstep(.35,.7,fbm(vec2(A*5.+3.,R*5.)));
 vec3 ic=mix(vec3(.62,.66,.10),vec3(.86,.50,.06),smoothstep(.75,.25,R));ic=mix(ic,vec3(.16,.34,.12),smoothstep(.55,.95,R)*.7);ic*=.45+.95*fib;ic*=mix(1.,.62,cry*.6);ic*=smoothstep(1.02,.86,R)*.94+.06;
 ic*=mix(1.,.35,smoothstep(1.25,1.0,vd)*step(abs(q.y),hh)*(1.-pup));
 vec3 L=normalize(transpose(M)*normalize(uLampP-vP));float dl=max(0.,dot(g,L)*.7+.45);float ld2=dot(uLampP-vP,uLampP-vP);
 // light crosses the eye and pools on the far side of the iris
 vec2 Lq=vec2(dot(L,r),dot(L,u));float ca=.6+1.5*pow(max(0.,dot(normalize(q+1e-4),-normalize(Lq+1e-4))*R),2.);
 vec3 lc=LAMPC*uLamp*min(.40/(ld2+.03),3.);vec3 c=ic*ic*1.5*(lc*dl*ca*1.5+vec3(.10,.075,.055)*(.35+.65*uLamp)+uGlowE*vec3(1.05,1.05,.62)*.5);
 vec3 tap=vec3(.42,1.,.52)*uShine;c=mix(c,vec3(.002)+tap*(.25+.75*smoothstep(.95,.05,R))*(.8+.35*fib),pup);
 c=mix(c,vec3(.012,.008,.008),smoothstep(.97,1.06,R));
 // the wet front
 vec3 n=normalize(M*l),Rr=reflect(V,n);float F=.03+.97*pow(1.-max(dot(n,-V),0.),5.);vec3 e=textureLod(uEnv,Rr,1.).rgb;c+=e*F*.9;vec3 Lw=normalize(uLampP-vP);c+=vec3(1.,.92,.8)*uLamp*smoothstep(.991,.996,dot(Rr,Lw))*3.2;
 vec3 Ww=normalize(vec3(0,.55,-.05)-vP);vec2 wq=vec2(dot(Rr,normalize(cross(vec3(0,1,0),Ww))),Rr.y-Ww.y);if(dot(Rr,Ww)>0.){float wm=smoothstep(.36,.34,abs(wq.x))*smoothstep(.40,.38,abs(wq.y))*smoothstep(.010,.022,abs(abs(wq.x)-.12))*smoothstep(.010,.022,abs(abs(wq.y)-.13));c+=vec3(.10,.17,.30)*uLamp*wm*.55*smoothstep(1.2,.5,R);}
 // lids: upper comes down, lower comes up a little. The shape is the almond when open.
 float x=l.x*uSide,y=l.y-.10*x;float up=mix(.74*sqrt(max(0.,1.-pow(abs(x+.04)/1.02,2.2))),-.34*sqrt(max(0.,1.-x*x)),uLid),lo=-mix(.70*sqrt(max(0.,1.-pow(abs(x)/.98,1.9))),.36*sqrt(max(0.,1.-x*x)),uLid);
 float lid=max(y-up,lo-y);c*=mix(.35,1.,smoothstep(.0,-.22,y-up));if(lid>0.){float k=smoothstep(.05,.0,lid);c=vec3(.010,.008,.008)+vec3(.05,.035,.03)*k*(lc*max(0.,dot(l,L))+.1);}
 o=vec4(min(haze(c,length(vP-uCam)),24.)*uOut.x,uOut.y);}`;

// ── skin of the hand ──
export const HAND_VS = COMMON + `layout(location=0) in vec3 aPos;layout(location=1) in vec4 aNor;layout(location=2) in vec4 aCol;uniform mat4 uModel;uniform vec4 uPush;out vec3 vP,vN,vL;out vec4 vC;out float vK;void main(){vL=aPos;vC=aCol;vec4 w=uModel*vec4(aPos,1);vec3 d=w.xyz-uPush.xyz;float r=length(d);vK=0.;if(uPush.w>0.){vK=smoothstep(uPush.w*1.03,uPush.w*.985,r);if(r<uPush.w)w.xyz=uPush.xyz+d/r*uPush.w;}vP=w.xyz;vN=mat3(uModel)*aNor.xyz;gl_Position=uVP*vec4(vP-uCam,1);}`;
export const HAND_FS = COMMON + `in vec3 vP,vN,vL;in vec4 vC;in float vK;out vec4 o;uniform vec3 uOut;uniform samplerCube uEnv;
void main(){vec3 n=normalize(vN),V=normalize(vP-uCam);float wool=step(vC.a,.25),nail=step(.45,vC.a)*step(vC.a,.6);vec3 alb=vC.rgb*vC.rgb;float ao=1.;
 if(wool>.5){ // stocking stitch: columns of Vs running up the arm, ribbed at the cuff
  vec3 ax=normalize(vec3(9.8,-5.4,17.4)),q=vL-vec3(10.2,-1.6,6.6);float s=dot(q,ax);vec3 rd=normalize(q-ax*s),e1=normalize(cross(ax,vec3(0,1,0))),e2=cross(ax,e1);float ph=atan(dot(rd,e2),dot(rd,e1));
  float cuff=smoothstep(5.4,5.2,s);float c=ph/6.2832*mix(46.,30.,cuff),f=fract(c)-.5,af=abs(f);float r=s*mix(2.3,2.6,cuff)+af*1.5*(1.-cuff);float row=fract(r)-.5;
  float h=mix((1.-smoothstep(.10,.50,abs(row)))*(.35+.65*smoothstep(.0,.12,af)*smoothstep(.5,.38,af)),(.35+.65*(1.-smoothstep(.12,.42,af)))*(.85+.15*cos(r*6.283)),cuff);
  vec3 tg=normalize(cross(ax,rd));n=normalize(n+tg*sign(f)*(af-.25)*-1.1-ax*row*.9*(1.-cuff)+(n3(vL*30.)-.5)*.25);ao=.28+.85*h;alb*=.75+.5*n3(vL*vec3(17.));}
 else {alb*=.80+.26*(n3(vL*4.)*.6+n3(vL*19.)*.4);if(nail<.5){float e=.03,k=n3(vL*17.);n=normalize(n+(vec3(k)-vec3(n3((vL+vec3(e,0,0))*17.),n3((vL+vec3(0,e,0))*17.),n3((vL+vec3(0,0,e))*17.)))*.45);}}
 alb=mix(alb,vec3(.80,.56,.44),vK*.5);
 vec3 Ld=uLampP-vP;float d2=dot(Ld,Ld);vec3 L=Ld/sqrt(d2);float at=min(.40/(d2+.02),2.2)*uLamp*.78;float nl=dot(n,L);
 vec3 w=vec3(.34,.13,.07)*(1.-wool);vec3 df=max(vec3(0),(nl+w)/(1.+w));vec3 c=alb*LAMPC*at*df;c+=LAMPC*at*ggx(n,-V,L,nail>.5?.25:.55)*.04*(1.-wool);
 vec3 Fd=vec3(-1.95,-.35,1.9)-vP;c+=alb*vec3(1.,.36,.10)*uFire*.62/(dot(Fd,Fd)+.25)*max(0.,dot(n,normalize(Fd))*.7+.3);
 c+=alb*(vec3(.055,.034,.022)+vec3(.02,.035,.07)*max(0.,-n.z))*(.3+.7*uLamp);
 c+=alb*vec3(1.,.55,.25)*.14*vK*(1.-wool);c*=ao;
 float f=pow(1.-max(dot(n,-V),0.),4.);c+=textureLod(uEnv,reflect(V,n),4.).rgb*f*.10*(1.-wool);
 o=vec4(min(haze(c,length(vP-uCam)),24.)*uOut.x,uOut.y);}`;

// ── tea with nothing holding it down ──
export const BLOB_VS = COMMON + `layout(location=0) in vec3 aPos;uniform mat4 uModel;uniform float uWob;out vec3 vP,vN;void main(){vec3 a=aPos;float t=uTime*2.3;float k=1.+uWob*(.16*sin(a.y*3.+t)*sin(a.x*2.6+t*.7)+.10*sin(a.z*4.-t*1.3));vec3 p=a*k;vP=(uModel*vec4(p,1)).xyz;vN=normalize(mat3(uModel)*(a+uWob*.3*vec3(cos(a.x*4.+t),cos(a.y*3.+t),sin(a.z*4.-t))*.35));gl_Position=uVP*vec4(vP-uCam,1);}`;
export const BLOB_FS = COMMON + `in vec3 vP,vN;out vec4 o;uniform samplerCube uEnv;uniform vec3 uOut;void main(){vec3 n=normalize(vN),V=normalize(vP-uCam);float nv=max(dot(n,-V),0.);vec3 L=normalize(uLampP-vP);vec3 rf=refract(V,n,.75);vec3 c=textureLod(uEnv,rf,2.).rgb*exp(-vec3(.6,1.9,4.4)*(.3+1.5*nv))*1.6+vec3(.16,.05,.012)*(.2+uLamp)*pow(max(dot(rf,L)*.5+.5,0.),2.);c+=textureLod(uEnv,reflect(V,n),.5).rgb*(.03+.97*pow(1.-nv,5.));c+=vec3(1.,.9,.74)*uLamp*4.*smoothstep(.992,.996,dot(reflect(V,n),L));o=vec4(min(haze(c,length(vP-uCam)),24.)*uOut.x,uOut.y);}`;

// ── post ──
export const DOWN_FS = `in vec2 vUv;out vec4 o;uniform sampler2D uT;uniform float uFirst;void main(){vec2 p=1./vec2(textureSize(uT,0));vec3 c=vec3(0);float w=0.;for(int i=0;i<4;i++){vec2 k=vec2(i&1,i>>1)*2.-1.;vec3 s=texture(uT,vUv+k*p).rgb;float q=1.;if(uFirst>.5){float l=max(s.r,max(s.g,s.b));s*=smoothstep(.55,2.2,l);q=1./(1.+l*.35);}c+=s*q;w+=q;}o=vec4(c/w,1);}`;
export const UP_FS = `in vec2 vUv;out vec4 o;uniform sampler2D uT;uniform float uK;void main(){vec2 p=1./vec2(textureSize(uT,0));vec3 c=texture(uT,vUv).rgb*4.;for(int i=0;i<4;i++){vec2 k=vec2(i&1,i>>1)*2.-1.;c+=texture(uT,vUv+k*p).rgb*2.;}c+=texture(uT,vUv+vec2(p.x*2.,0)).rgb+texture(uT,vUv-vec2(p.x*2.,0)).rgb+texture(uT,vUv+vec2(0,p.y*2.)).rgb+texture(uT,vUv-vec2(0,p.y*2.)).rgb;o=vec4(c/16.*uK,1);}`;
export const POST_FS = `in vec2 vUv;out vec4 o;uniform sampler2D uT,uB;uniform float uTime,uSlit,uAsp,uExp;uniform vec2 uShakeV;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 tm(vec3 x){x*=.92;vec3 a=x*(2.51*x+.03),b=x*(2.43*x+.59)+.14;return clamp(a/b,0.,1.);}
void main(){vec2 u=vUv+uShakeV,d=vUv-.5;vec3 c=texture(uT,u).rgb;vec3 b=texture(uB,u).rgb;c=c+b*.16;
 c*=uExp;c*=1.-dot(d,d)*.75;
 c=tm(c);c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,1.10);c=pow(c,vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.22);
 // you are looking out through a pupil
 vec2 q=vec2(d.x*uAsp,d.y)*2.;float R=length(vec2(uAsp,1.))*1.15,w=uSlit*R,hh=mix(1.05,R*1.4,smoothstep(.0,.8,uSlit));float e=1.-min(1.,q.y*q.y/(hh*hh));float s=w*sqrt(max(e,0.));float m=smoothstep(s,s*.86-.004,abs(q.x));m*=step(.0005,uSlit);if(uSlit>.995)m=1.;
 vec3 rim=vec3(.55,.52,.05)*smoothstep(.20*w+.02,.0,abs(abs(q.x)-s*.96))*(1.-smoothstep(.2,.75,uSlit))*step(.0005,uSlit)*.35;
 c=c*m+rim*(.25+.75*h(floor(vec2(atan(q.y,q.x)*90.,1.))));
 c+=(h(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.016;o=vec4(c,1);}`;
