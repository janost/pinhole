// The painter. He looks at the light, looks down at his canvas, puts something on it, and looks up again.
let yaw = 0, pitch = 0, headYaw = 0, headPitch = 0, lids = 1, up = true, until = 3, clock = 0, blink = 0, px = 0, py = 0, dip = 0;

export default {
  sound: () => ({ wind: .02, crackle: .12 }),
  wide: 1.15,
  hand: [.8, 6, .75, .45], body: [1.7, .12, .13, .036], first: [-.75, .5],
  path: t => [Math.sin(t * .29 + 4.2) * .95, .15 + .5 * Math.sin(t * .21 + .9)],
  live(dt, at) {
    clock += dt; const speed = Math.hypot(at[0] - px, at[1] - py) / dt; px = at[0]; py = at[1];
    if (speed > .9 && !up) { up = true; blink = 1; until = clock + 2.6; }
    if (clock > until) { up = !up; blink = 1; until = clock + (up ? 2.6 + Math.random() * 3 : 1.3 + Math.random() * 1.6); }
    const ex = up ? at[0] * .75 : .75, ey = up ? (at[1] - .1) * .6 : -.85, ease = 1 - Math.exp(-dt * 11), slow = 1 - Math.exp(-dt * 3.2);
    yaw += (Math.max(-.62, Math.min(.62, ex)) - yaw) * ease; pitch += (Math.max(-.5, Math.min(.36, ey)) - pitch) * ease; headYaw += ((up ? at[0] * .20 : .16) - headYaw) * slow; headPitch += ((up ? at[1] * .10 : -.17) - headPitch) * slow;
    blink = Math.max(0, blink - dt * 3.4); if (Math.random() < dt * .16) blink = 1;
    const near = Math.max(0, 1 - Math.hypot(at[0], (at[1] - .05) * 1.1) / .75), open = (up ? 1 - .62 * near : .42) * (1 - Math.sin(Math.min(1, blink) * Math.PI)); lids += (open - lids) * (1 - Math.exp(-dt * 24)); dip += ((up ? .25 : 1) - dip) * slow;
    return { uEyes: [yaw, pitch, lids], uHead: [headYaw, headPitch], uDip: [dip, clock] };
  },
  text: `
uniform vec3 uEyes; uniform vec2 uHead,uDip;
const vec3 RO=vec3(0,.02,5.1);
vec3 ray(vec2 p){ return normalize(vec3(p.x,p.y-.10,-3.0)); }
mat2 sideways,nod; // set once, in picture()
vec3 turn(vec3 q){ q-=vec3(0,-1.,-.2); q.xz=sideways*q.xz; q.yz=nod*q.yz; return q+vec3(0,-1.,-.2); }
vec2 un(vec2 a,vec2 b){ return a.x<b.x?a:b; }
// 0 skin, 1 eye, 2 beard, 3 straw, 4 hat band, 5 coat, 6 lips, 7 shirt
vec2 head(vec3 q){
  float sx=sign(q.x); vec3 a=vec3(abs(q.x),q.yz);
  float f=egg(q-vec3(0,.38,-.16),vec3(.70,.80,.84)); f=smin(f,egg(q-vec3(0,-.25,.10),vec3(.55,.76,.60)),.25); f=smin(f,egg(q-vec3(0,-.80,.30),vec3(.29,.23,.27)),.2);
  f=smin(f,egg(a-vec3(.36,-.17,.42),vec3(.19,.15,.18)),.16); f=smin(f,egg(a-vec3(.25,.185,.585),vec3(.25,.075,.12)),.11);
  f=smax(f,-egg(a-vec3(.265,.02,.72),vec3(.17,.115,.15)),.12);
  f=smin(f,stick(q,vec3(0,.12,.61),vec3(0,-.20,.83),.068),.11); f=smin(f,length(q-vec3(0,-.235,.835))-.098,.07); f=smin(f,length(a-vec3(.092,-.262,.735))-.066,.05); f=smax(f,-egg(a-vec3(.048,-.335,.79),vec3(.034,.03,.045)),.03);
  f=smin(f,egg(a-vec3(.69,-.02,-.05),vec3(.065,.17,.11)),.05);
  vec2 m=vec2(f,0.);
  // eyes, and their lids
  vec3 e=a-vec3(.262,.022,.478); float ball=length(e)-.142, gap=abs(e.y+.008-.10*uEyes.y)-.074*uEyes.z*sqrt(sat(1.-e.x*e.x/.0165))-.001; if(e.z<0.) gap=1.; m=un(m,vec2(smin(f,max(length(e)-.163,-gap),.03),0.)); m=un(m,vec2(ball,1.));
  m=un(m,vec2(egg(q-vec3(0,-.545,.665),vec3(.125,.036,.06)),6.));
  if(q.y<.0){ float n=N(vec3(q.x*9.,q.y*4.5,q.z*9.)); float b=egg(q-vec3(0,-.80,.20),vec3(.53,.46,.52))-.10*(n-.5); b=smax(b,-egg(q-vec3(0,-.49,.70),vec3(.17,.10,.2)),.06); b=smax(b,q.y+.22-.55*max(0.,abs(q.x)-.32)*2.,.08); vec3 u=a-vec3(.145,-.43,.685); u.xy=rot(.42)*u.xy; b=min(b,egg(u,vec3(.185,.062,.085))-.03*(N(vec3(q.x*16.,q.y*6.,3.))-.5)); m=un(m,vec2(b*.8,2.)); }
  // eyebrows
  { vec3 u=a-vec3(.27,.225,.655); u.xy=rot(.16)*u.xy; u.z+=u.x*u.x*1.2; m=un(m,vec2(egg(u,vec3(.17,.032,.05))-.012*N(q*30.),2.)); }
  // straw hat
  { vec3 h=q-vec3(0,.60,-.10); h.yz=rot(-.13)*h.yz; h.xy=rot(.05)*h.xy; float r=length(h.xz*vec2(1.,.94)); if(h.y<-.55) return m; float wave=.10*r*r*.35-.05*sin(atan(h.z,h.x)*3.+.6)*r; float brim=max(r-1.42-.03*N(vec2(atan(h.z,h.x)*14.,1.)),abs(h.y+wave-.02)-.03)*.7; float crown=smax(length(h.xz)-.79+.16*h.y,h.y-.50-.06*r,.18); m=un(m,vec2(min(brim,max(crown,-h.y)),crown<brim&&h.y<.19?4.:3.)); }
  return m;
}
vec2 map(vec3 q){
  vec2 m; float b=length(q-vec3(0,.1,-.1))-1.75; m=b>.3?vec2(b,3.):head(turn(q));
  m=un(m,vec2(smin(stick(q,vec3(0,-.75,-.12),vec3(0,-1.7,-.3),.33),1e3,.1),0.));
  vec3 a=vec3(abs(q.x),q.yz); float c=smin(egg(q-vec3(0,-2.45,-.45),vec3(1.80,1.10,.80)),box(q-vec3(0,-4.6,-.45),vec3(1.35,2.,.4))-.3,.3); c=smin(c,stick(a,vec3(.34,-1.02,.10),vec3(.62,-1.75,.36),.13),.12); float open=.44*(-1.02-q.y)+.0; m=un(m,vec2(max(c,-(max(abs(q.x)-.30+.0*open,-q.z)))*.85+(c<.12?.03*(N(q*5.)-.5):0.),5.)); m=un(m,vec2(egg(q-vec3(0,-3.5,-.25),vec3(.72,2.5,.62)),7.));
  return m;
}
void picture(vec2 p,inout Paint o){
  vec2 L=uLight; sideways=rot(uHead.x); nod=rot(-uHead.y); vec3 lr=ray(L), rd=ray(p); vec3 lp=RO+lr*((RO.z-2.35)/-lr.z); Hit H; floorFaces=vec3(0,0,1); LOOK(H,RO,rd,2.6,1e9,(RO.z+2.6)/-rd.z,60,.0016,.95,.14,lp-q,11.,.04,.6,map(X)) float t=H.t; vec2 m=vec2(0,H.m);
  vec3 q=H.q, n=H.n, al; float gloss=0., b=length(p-L); bool wall=H.m>8.5; vec3 lamp=vec3(1.,.70,.38)*5.6, cool=vec3(.10,.17,.22);
  if(wall){ vec2 w=q.xy; float f=fbm(w*.55+uSeed); vec2 cur=vec2(N(w*.7+vec2(0,.1))-N(w*.7-vec2(0,.1)),N(w*.7-vec2(.1,0))-N(w*.7+vec2(.1,0))); al=mix(vec3(.05,.26,.27),vec3(.16,.42,.33),f); al=mix(al,vec3(.10,.20,.42),ss(.5,.8,N(w*1.3+9.))*.7); o.way=cur+1e-3; o.vary=1.; o.fine=0.;
    // two of his pictures
    for(int k=0;k<2;k++){ vec2 c=k==0?vec2(-3.35,1.25):vec2(3.5,1.0), z=k==0?vec2(.95,.70):vec2(.72,.92), u=w-c; if(abs(u.x)<z.x+.12&&abs(u.y)<z.y+.12){ bool in_=abs(u.x)<z.x&&abs(u.y)<z.y; u/=z; al=in_?(k==0?(u.y>.05?mix(vec3(.80,.50,.25),vec3(.25,.40,.75),u.y):length(u*vec2(1.,1.5)-vec2(-.3,-.2))<.36?vec3(.45,.24,.09):vec3(.78,.58,.18)):(length(u*vec2(.8,1.)-vec2(.1,.25))<.30?vec3(.25,.12,.04):length(u*vec2(.8,1.)-vec2(.1,.25))<.62?vec3(.95,.66,.06):vec3(.20,.42,.46))):vec3(.42,.26,.10); o.fine=.4; o.way=vec2(1,.2); } }
  } else {
    vec3 h=turn(q), a=vec3(abs(h.x),h.yz); o.way=normalize(vec2(-n.y,n.x)+vec2(.0,.25)); o.fine=.45; o.vary=.75;
    if(m.y<.5){ al=mix(vec3(.74,.41,.24),vec3(.78,.50,.26),ss(0.,.5,h.y)); al=mix(al,vec3(.82,.33,.22),.75*exp(-dot(a-vec3(.36,-.17,.55),a-vec3(.36,-.17,.55))*14.)); al=mix(al,vec3(.80,.32,.22),.7*exp(-dot(h-vec3(0,-.25,.88),h-vec3(0,-.25,.88))*40.)); al=mix(al,vec3(.50,.42,.42),.5*exp(-dot(a-vec3(.27,-.13,.6),a-vec3(.27,-.13,.6))*90.)); float eye=exp(-dot((a-vec3(.262,.02,.6)).xy,(a-vec3(.262,.02,.6)).xy)*26.); o.fine=mix(.5,.95,eye); al=mix(al,vec3(.62,.27,.20),ss(.45,.95,eye)*.55); vec3 y=a-vec3(.262,.022,.478); float rim=abs(y.y+.008-.10*uEyes.y)-.074*uEyes.z*sqrt(sat(1.-y.x*y.x/.0165)); if(y.z>0.&&abs(y.x)<.15) al=mix(al,vec3(.12,.05,.04),ss(y.y>0.?.034:.014,.0,rim)*.9); gloss=.18; if(q.y<-.95) o.fine=.2; if(a.x>.50&&h.z<.42&&h.y>.05||a.x>.56&&h.z<.40&&h.y>-.5&&a.x<.64){ al=vec3(.62,.27,.07)*(.7+.6*N(vec3(h.x*14.,h.y*5.,h.z*14.))); o.way=vec2(.1,1.); o.vary=1.; } }
    else if(m.y<1.5){ vec3 e=vec3(h.x-sign(h.x)*.262,h.y-.022,h.z-.478); vec3 g=normalize(vec3(sin(uEyes.x-uHead.x)*cos(uEyes.y),sin(uEyes.y-uHead.y),cos(uEyes.x-uHead.x)*cos(uEyes.y))); float d=length(normalize(e)-g); al=mix(vec3(.88,.84,.76),vec3(.80,.55,.48),ss(.5,1.1,d)*.6); if(d<.50) al=mix(vec3(.10,.34,.40),vec3(.30,.56,.52),ss(.45,.2,d)); if(d<.52&&d>.43) al=vec3(.05,.12,.15); if(d<.21) al=vec3(.012); al*=mix(.45,1.,ss(.085,.0,e.y)); o.way=vec2(-(e.y-g.y*.1),e.x-g.x*.1); o.fine=1.; o.vary=.1; gloss=1.6; }
    else if(m.y<2.5){ float s=N(vec3(h.x*15.,h.y*5.,h.z*15.)); al=mix(vec3(.45,.17,.045),vec3(.92,.50,.14),s); if(h.y>.1) al*=.72; o.way=h.y>.1?vec2(1.,-.3*sign(h.x)):h.y>-.50&&h.z>.6?vec2(1.,-.75*sign(h.x)):vec2(h.x*1.1+.3*(s-.5),-1.); o.fine=h.y>.1?.8:.42; o.vary=1.; }
    else if(m.y<4.5){ vec3 v=h-vec3(0,.60,-.10); float an=atan(v.z,v.x), r=length(v.xz); al=mix(vec3(.90,.66,.22),vec3(.66,.42,.10),.6*N(vec2(an*22.,r*3.))+.3*abs(sin(r*24.))); if(m.y>3.5) al=vec3(.07,.13,.32); vec2 c=RO.z*0.+vec2(p.x,p.y-.36); o.way=n.y<-.3||r>.9?vec2(1.,-p.x*.45):vec2(.2*p.x,1.); if(m.y>3.5) o.way=vec2(1.,-p.x*.3); o.fine=.38; o.vary=.95; }
    else if(m.y<5.5){ al=mix(vec3(.07,.16,.34),vec3(.13,.30,.48),N(q*3.)); o.way=vec2(sign(q.x)*.7,-1.)+vec2(0,.5*N(q.xy*4.)); o.fine=.12; o.vary=1.; }
    else if(m.y<6.5){ al=vec3(.60,.17,.14); o.way=vec2(1,.0); o.fine=.8; } else { al=vec3(.78,.76,.68); o.way=vec2(.2,1); o.fine=.3; }
  }
  vec3 v=lp-q; float d=length(v); v/=d; float sh=H.lit, fall=1./(.8+d*d*.36), wrap=m.y<2.5&&!wall?.18:.05, ao=wall?1.:.25+.75*H.open;
  vec3 c=al*(lamp*max((dot(n,v)+wrap)/(1.+wrap),0.)*sh*fall+cool*(1.35+.5*n.y+.5*n.x)*ao+lamp*fall*.055*ao);
  c+=lamp*fall*sh*gloss*pow(max(dot(n,normalize(v-rd)),0.),gloss>1.?120.:18.)*.6; if(!wall) c+=vec3(.05,.22,.24)*pow(sat(1.+dot(n,rd)),3.)*.55;      // the wall's green in the edges
  // the back of the canvas he is working on, and his brush
  { vec2 u=rot(-.07)*(p-vec2(1.02,-.98)); float s=.5+.5*uDip.x, jab=sin(uDip.y*5.)*.018*uDip.x*(1.+sin(uDip.y*1.3)); vec2 A=vec2(.60+.10*sin(uDip.y*.8)*uDip.x,-.66+jab), B=A+vec2(-.12+.04*sin(uDip.y*.8),.50-.10*uDip.x); vec2 ab=p-A, dir=normalize(B-A); float x=dot(ab,dir), y=dot(ab,vec2(-dir.y,dir.x)), len=length(B-A);
    if(x>-.2&&x<len&&abs(y)<.015+.013*ss(len-.13,len-.09,x)*ss(len+.01,len-.05,x)){ float lit=1./(.35+dot(p-L,p-L)*2.2); c=(x>len-.085?mix(vec3(.90,.62,.08),vec3(.25,.42,.75),step(.5,fract(uDip.y*.05))):x>len-.14?vec3(.60,.60,.62):vec3(.55,.30,.10))*(cool*2.+lamp*.16*lit); o.way=dir; o.fine=.95; o.vary=.3; }
    if(abs(u.x)<.68&&u.y<.44){ float edge=min(.68-abs(u.x),.44-u.y); bool bar=edge<.085||abs(u.x-.02)<.035; float lit=1./(.45+dot(p-L,p-L)*2.2); c=(bar?mix(vec3(.40,.25,.12),vec3(.55,.37,.19),N(u*vec2(edge<.085&&.44-u.y>.085?60.:6.,30.))):vec3(.46,.41,.32)*(.9+.2*N(u*50.)))*(cool*1.6+lamp*.075*lit)*(edge<.012?1.6:1.)*(!bar&&edge<.115?.6:1.); o.way=bar&&(.44-u.y>.085)?vec2(.07,1.):vec2(1.,-.07); o.fine=.22; o.vary=.5; } }
  c+=lamp*(.05*exp(-b*2.6)+.12*exp(-b*8.)); vec2 f=(p-L)/.10; f.y+=.2; f.x+=.10*sin(uT*5.+f.y*2.)*max(f.y,0.); float w=.36*sqrt(sat(f.y+.55))*pow(sat(1.3-f.y),.8); if(abs(f.x)<w&&f.y>-.55&&f.y<1.3){ c=mix(vec3(2.2,.75,.10),vec3(5.,3.6,1.7),ss(.1,.7,sat(1.-abs(f.x)/w)))*(.4+.6*ss(-.55,-.1,f.y)); o.way=vec2(f.x*-.5,1); o.fine=1.; }
  o.c=c;
}`,
};
