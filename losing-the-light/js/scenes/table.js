// A still life in the dark. The light is a flame.
export default {
  sound: () => ({ ticks: 1, crackle: .10, wind: .015 }),
  wide: 1.35,
  hand: [.82, 6.5, .5, .45], body: [1.25, .16, .2, .034], first: [.75, .45],
  path: t => [Math.sin(t * .23 + 1.1) * 1.25, .28 + .5 * Math.sin(t * .31 + .6)],
  text: `
const vec3 RO=vec3(.32,1.28,4.3);
vec3 ray(vec2 p){ return normalize(vec3(p.x,p.y-.38,-2.95)); }
vec2 un(vec2 a,vec2 b){ return a.x<b.x?a:b; }
float skull(vec3 q){ 
  q.yz=rot(.10)*q.yz; q.x=abs(q.x);
  float c=egg(q-vec3(0,.50,-.07),vec3(.285,.27,.345)); c=smin(c,egg(q-vec3(0,.31,.15),vec3(.20,.21,.19)),.10);
  c=smin(c,stick(q,vec3(.19,.315,.20),vec3(.27,.33,.02),.032),.05); c=smin(c,egg(q-vec3(.105,.475,.255),vec3(.12,.035,.05)),.06);
  c=smin(c,egg(q-vec3(0,.165,.235),vec3(.115,.075,.115)),.05);
  c=smax(c,-egg(q-vec3(.114,.385,.325),vec3(.092,.082,.15)),.025); c=smax(c,-egg(q-vec3(.33,.36,.13),vec3(.095,.13,.13)),.07);
  c=smax(c,-(length(vec2(q.x-.018,(q.y-.27)*.62))-.034-.02*(.29-q.y)*6.+max(0.,.22-q.z)),.012);
  float jaw=smin(egg(q-vec3(0,.045,.235),vec3(.105,.062,.085)),stick(q,vec3(.105,.045,.19),vec3(.185,.17,.07),.045),.07); jaw=smin(jaw,stick(q,vec3(.185,.17,.07),vec3(.20,.30,.03),.036),.06);
  float teeth=max(abs(q.y-.108)-.036,abs(length(q.xz-vec2(0,.20))-.118)-.012)+.006*abs(sin(q.x*62.))-.004;
  return min(smin(c,jaw,.02),max(teeth,.12-q.z))*.8;
}
vec3 inSkull(vec3 q){ q-=vec3(-.78,.20,-.02); q.xz=rot(-.42)*q.xz; return q/1.12; }
const vec3 G[13]=vec3[13](vec3(0,.09,0),vec3(.17,.09,.03),vec3(.33,.085,-.02),vec3(.08,.09,.16),vec3(.25,.09,.18),vec3(.41,.085,.13),vec3(-.13,.085,.10),vec3(.08,.22,.06),vec3(.24,.22,.09),vec3(.17,.10,.31),vec3(-.05,.08,.24),vec3(.50,.08,.0),vec3(.17,.33,.10));
float grapes(vec3 q){ q-=vec3(.92,0,.62); if(length(q-vec3(.2,.1,.1))>.75) return length(q-vec3(.2,.1,.1))-.6; float d=1e3; for(int n=0;n<13;n++) d=min(d,length(q-G[n])-.093); return d; }
float lemon(vec3 q){ float far=length(q)-.32; if(far>.2) return far; float d=egg(q,vec3(.215,.165,.165)); return smin(d,egg(q-vec3(.21,0,0),vec3(.06,.05,.05)),.05); }
float jug(vec3 q){ q-=vec3(1.62,0,-.32); float far=length(q-vec3(.1,.62,0))-1.; if(far>.2) return far; float r=length(q.xz),y=q.y, R=.30+.17*sin(sat(y/.72)*2.9)-.14*ss(.62,.98,y)+.12*ss(1.02,1.24,y); float d=max(abs(r-R)-.02,abs(y-.61)-.61); d=min(d,max(r-R,y-.9)); vec2 h=vec2(length(q.xy-vec2(.40,.72))-.27,q.z); return min(d,max(length(h)-.035,-(q.x-.30)))*.75; }
vec2 map(vec3 q){ // distance, material
  float fold=.05*sin(q.x*5.+1.5*sin(q.z*2.+q.x))*ss(.4,1.1,q.z)+.03*N(q.xz*3.); vec2 d=vec2(q.y-.012-fold*.45,1.);
  d.x=max(d.x,q.z-1.02-.05*sin(q.x*7.+2.*sin(q.x*2.3))*(1.+sat(-q.y)*1.5)-.03*N(q.xy*2.)); d.x=max(d.x,-2.3-q.y); d.x*=.75;
  d=un(d,vec2(-(-1.55-q.z)*1.,0.));
  vec3 s=inSkull(q); float b=length(s-vec3(0,.3,0))-.62; d=un(d,vec2(b<.05?skull(s)*1.12:b,2.));
  vec3 k=q-vec3(-.80,.10,-.02);  k.xz=rot(.22)*k.xz; d=un(d,vec2(box(k,vec3(.52,.088,.37))-.01,3.));
  k=q-vec3(-.02,.155,.68); k.xz=rot(.5)*k.xz; d=un(d,vec2(lemon(k),4.)); k=q-vec3(.36,.155,.30); k.xz=rot(-.7)*k.xz; d=un(d,vec2(lemon(k),4.));
  k=q-vec3(-.36,.165,.86); k.xy=rot(-.25)*k.xy; k.xz=rot(-.9)*k.xz; d=un(d,vec2(smax(lemon(k),k.x,.01),5.));
  d=un(d,vec2(grapes(q),6.)); d=un(d,vec2(jug(q),7.));
  return d;
}
float glassR(float y){ return y<.05?.21-y*1.2:y<.42?.028+.02*ss(.3,.42,y):mix(.05,.225,sqrt(sat((y-.42)/.22)))-.055*ss(.6,1.02,y); }
float glass(vec3 q){ q-=vec3(.68,.02,-.28); return max(length(q.xz)-glassR(q.y),abs(q.y-.5)-.5)*.6; }
void picture(vec2 p,inout Paint o){
  vec2 L=uLight; vec3 lr=ray(L), rd=ray(p); float lz=.98-.35*sat(L.y); vec3 lp=RO+lr*((RO.z-lz)/-lr.z); lp.y=max(lp.y,.20);
  Hit H; LOOK(H,RO,rd,2.2,9.,1e9,90,.0013,1.,.12,lp-q,14.,.02,.4,map(X)) float t=H.t,m=H.m,d=H.d,sh=H.lit; vec3 q=H.q,n=H.n,v=H.v,al=vec3(.20,.17,.105); float gloss=0.,sheen=20.; o.fine=.25; o.vary=.5; o.way=vec2(1,.4);
  if(m<.5){ float f=fbm(q.xy*1.4); al=mix(vec3(.085,.075,.055),vec3(.23,.17,.09),f); o.way=vec2(cos(f*9.),sin(f*9.)+.6); o.fine=0.; o.vary=.75; }
  else if(m<1.5){ al=mix(vec3(.80,.76,.66),vec3(.62,.60,.58),N(q.xz*4.)*.6); o.way=q.y>-.03?vec2(1,-.16-.3*n.x):vec2(.12*sin(q.x*7.),1); o.fine=.25; o.vary=.45; }
  else if(m<2.5){ vec3 s=inSkull(q); al=mix(vec3(.80,.66,.42),vec3(.56,.40,.22),fbm3(s.xy*7.)*.8); { vec3 u=vec3(abs(s.x),s.yz); u.yz=rot(.10)*u.yz; al*=mix(.07,1.,ss(-.012,.028,egg(u-vec3(.114,.385,.36),vec3(.090,.080,.13)))); al*=mix(.12,1.,ss(.0,.03,length(vec2(u.x-.018,(u.y-.27)*.62))-.034-.12*(.29-u.y)+max(0.,.22-u.z))); al*=mix(.45,1.,ss(.0,.012,abs(u.y-.108)-.002)); } o.way=vec2(n.y,-n.x)+.25*vec2(n.z); o.fine=.75; gloss=.25; }
  else if(m<3.5){ bool pages=n.y<.6&&abs(q.y-.10)<.07; al=pages?vec3(.70,.58,.36)*(.7+.3*sin(q.y*170.)):vec3(.36,.07,.045); o.way=vec2(1,.12); o.fine=.45; gloss=.2; }
  else if(m<4.5){ al=mix(vec3(.93,.66,.05),vec3(.80,.70,.10),N(q*9.)); n=normalize(n+.12*(vec3(N(q*38.),N(q*38.+9.),N(q*38.+19.))-.5)); o.way=vec2(n.y,-n.x); o.fine=.4; gloss=.55; }
  else if(m<5.5){ vec3 k=q-vec3(-.36,.165,.86); k.xy=rot(-.25)*k.xy; k.xz=rot(-.9)*k.xz; al=vec3(.93,.66,.05); o.fine=.7; gloss=.6; if(k.x>-.012){ float r=length(k.yz),a=atan(k.y,k.z); al=r>.148?vec3(.95,.90,.66):mix(vec3(.98,.80,.24),vec3(.95,.92,.68),ss(.75,1.,abs(cos(a*4.5)))*ss(.02,.05,r)); o.way=vec2(k.z,k.y); } else o.way=vec2(n.y,-n.x); }
  else if(m<6.5){ al=mix(vec3(.10,.045,.13),vec3(.16,.13,.25),ss(.3,1.,n.y)*.8+.3*N(q*15.)); o.way=vec2(n.y,-n.x); o.fine=.65; gloss=1.; sheen=30.; }
  else { al=vec3(.62,.27,.11); o.way=vec2(1,.1-n.y*.2); o.fine=.45; gloss=2.2; sheen=14.; }
  vec3 fl=vec3(1.,.66,.30)*2.7*(1.+.05*sin(uT*11.)*sin(uT*7.3)); float fall=1./(.28+d*d*.62), ao=.35+.65*H.open; vec3 c=al*(fl*max(dot(n,v),0.)*sh*fall+vec3(.050,.046,.060)*ao*(.6+.4*n.y)+vec3(.09,.05,.02)*fall*ao*.7);
  vec3 hv=normalize(v-rd); c+=fl*gloss*pow(max(dot(n,hv),0.),sheen)*sh*fall*(m>6.5?vec3(1.,.62,.35):vec3(.8));
  if(m>6.5){ vec3 r=reflect(rd,n); c+=vec3(.75,.33,.13)*(.10*ss(-.2,.7,r.y)+.5*fall*pow(sat(dot(r,v)*.5+.5),6.)*fl); }
  // the glass, with the wall seen through it
  { float g=2.8; bool in_=false; for(int k=0;k<40;k++){ float s=glass(RO+rd*g); if(s<.002){ in_=true; break; } g+=max(s,.01); if(g>5.6) break; }
    if(in_&&g<t){ vec3 w=RO+rd*g; vec3 a; FACING(a,w,.005,glass(X)) vec3 u=normalize(lp-w); float y=w.y-.02, fr=pow(1.-sat(-dot(a,rd)),2.5), D=length(lp-w), f=1./(.25+D*D*.5);
      bool wine=y>.43&&y<.74; if(wine) c=c*vec3(.45,.05,.05)+vec3(.30,.02,.02)*f*(.35+pow(sat(dot(-u,rd)*.5+.5),3.)*1.6+ss(.70,.74,y)*.6); else c=c*.82+vec3(.02,.03,.03);
      c+=vec3(.34,.36,.32)*fr*(f*.7+.05)+fl*f*1.7*pow(max(dot(a,normalize(u-rd)),0.),90.); o.way=y>.42?vec2(a.x*.6,1.):vec2(0,1); o.fine=.8; } }
  // the flame, and the air round it
  vec2 f=(p-L)*vec2(1.,1.)/.125; f.y+=.25; f.x+=.10*sin(uT*5.+f.y*2.)*max(f.y,0.); float w=.36*sqrt(sat(f.y+.55))*pow(sat(1.3-f.y),.8), b=length(p-L);
  c+=fl*(.10*exp(-b*2.4)+.35*exp(-b*8.)); if(abs(f.x)<w&&f.y>-.55&&f.y<1.3){ float y=sat(1.-abs(f.x)/w); c=mix(vec3(2.2,.75,.10),vec3(5.,3.6,1.7),ss(.1,.7,y))*(.4+.6*ss(-.55,-.1,f.y)); o.way=vec2(f.x*-.5,1); o.fine=1.; } else if(b<.5) o.way=mix(o.way,vec2(-(p-L).y,(p-L).x)/b,m<.5?.8:.0);
  o.c=c*1.15;
}`,
};
