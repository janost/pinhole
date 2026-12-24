// A village in the snow. One of the people in it can't stand the light.
let melt = 0;
const HOUSES = [[3.4, 13.5, .35, 1], [-6.2, 17, -.5, 1.1], [7.6, 19.5, -.25, 1.05], [.2, 22, .9, 1], [-10.5, 25, .3, 1.1], [4.8, 28, .1, 1], [13.5, 27, -.6, 1.15]], f = x => x.toFixed(5); // place, turn, size
const HOR = .2, EYE = 4.2, MAN = [-1.5, 7.2]; // where the snowman stands

export default {
  sound: () => ({ wind: .22 }),
  hand: [1, 6.5, .7, .4], body: [1.8, .1, .1, .042], first: [.8, .55],
  path: t => [Math.sin(t * .25 + 2.) * 1.1, .2 + .62 * Math.cos(t * .24 + .8)],
  live(dt, at) { // it melts when the light comes close, and nobody sees who builds it again
    const m = MAN[1] / 1.6, x = MAN[0] / m, y = HOR + (1 - EYE) / m, near = Math.hypot(at[0] - x, at[1] - y) < .42; melt = Math.max(0, Math.min(1, melt + (near ? dt * .3 : -dt * .1))); return { uMelt: melt };
  },
  text: `
const float HOR=.2,EYE=4.2; uniform float uMelt;
vec3 ray(vec2 p){ return normalize(vec3(p.x,p.y-HOR,1.6)); }
const vec4 H[7]=vec4[7](${HOUSES.map(h => `vec4(${h.map(f)})`)});
const mat2 R[7]=mat2[7](${HOUSES.map(h => `mat2(${[Math.cos(h[2]), Math.sin(h[2]), -Math.sin(h[2]), Math.cos(h[2])].map(f)})`)});
const vec3 T[9]=vec3[9](vec3(-5.6,12.2,3.8),vec3(6.9,11.5,4.2),vec3(-8.4,14.,5.2),vec3(-2.4,20.,4.),vec3(11.2,17.,5.6),vec3(-13.5,20.,6.),vec3(9.6,24.,5.),vec3(-7.6,30.,6.),vec3(1.9,33.,5.5));
vec2 un(vec2 a,vec2 b){ return a.x<b.x?a:b; }
// materials: 0 snow, 1 wall, 2 tree, 3 dark things, 4 carrot, 5 church
vec2 house(vec3 q,vec4 h,mat2 r){ q.xz=r*(q.xz-h.xy); q/=h.w; float d=box(q-vec3(0,.95,0),vec3(1.5,.95,1.05)); vec3 a=vec3(q.x,q.y-1.85,abs(q.z)); float g=max(dot(a.yz,vec2(.66,.75))-.80,max(-a.y,abs(q.x)-1.5)); d=min(d,g); float roof=max(abs(dot(a.yz,vec2(.66,.75))-.95)-.13,max(-a.y-.35,abs(q.x)-1.78)); vec2 m=vec2(d,1.); m=un(m,vec2(roof-.04,0.)); m=un(m,vec2(box(q-vec3(.7,2.9,.25),vec3(.18,.55,.18)),3.)); return vec2(m.x*h.w*.9,m.y); }
float pine(vec3 q,float h){ float y=q.y/h, s=fract(y*5.5+.15*N(q.xz*2.)), r=length(q.xz); return max(r-h*.27*(1.03-y)*(.62+.50*(1.-s)),max(q.y-h,.35-q.y))*.55; }
vec2 map(vec3 q){
  vec2 d=vec2(q.y-.30*N(q.xz*.45)-.10*N(q.xz*1.3),0.);
  for(int n=0;n<7;n++){ float b=length(q-vec3(H[n].x,1.6,H[n].y))-3.3; d=un(d,b>.4?vec2(b,1.):house(q,H[n],R[n])); }
  for(int n=0;n<9;n++){ vec3 k=q-vec3(T[n].x,0,T[n].y); float b=length(k.xz)-T[n].z*.34; d=un(d,b>.4?vec2(b,2.):vec2(pine(k,T[n].z),2.)); }
  { vec3 k=q-vec3(-1.6,0,31.); float b=length(k.xz)-3.; if(b>.5) d=un(d,vec2(b,5.)); else { d=un(d,vec2(box(k-vec3(0,3.2,0),vec3(1.1,3.2,1.1)),5.)); float s=max(abs(k.x),abs(k.z)); d=un(d,vec2(max((s-1.35*(1.-(k.y-6.4)/5.2)),6.4-k.y)*.8,3.)); } }
  { vec3 k=q-vec3(-1.5,.12,7.2); float b=length(k-vec3(0,.9,0))-1.6; if(b>.3) d=un(d,vec2(b,0.)); else { float m=uMelt, s=1.-m; k.x+=.25*m*k.y; vec3 v=vec3(1.+m*.9,max(.12,s),1.+m*.9);
    float a=egg(k-vec3(0,.42*s,0),vec3(.62,.56,.62)*v); a=smin(a,egg(k-vec3(0,1.18*s,0),vec3(.44,.42,.44)*mix(v,vec3(1),.4)),.08+.2*m); a=smin(a,egg(k-vec3(0,1.78*s+.03,0),vec3(.30,.29,.30)*mix(v,vec3(1),.7)),.05+.2*m); d=un(d,vec2(a*.8,0.));
    vec3 f=k-vec3(0,1.78*s+.03,-.27); d=un(d,vec2(stick(f,vec3(0,-.02,0),vec3(.06,-.05-.1*m,-.33),.042),4.)); f.x=abs(f.x); d=un(d,vec2(length(f-vec3(.10,.09,.0))-.040,3.)); f=k-vec3(0,2.04*s+.05,.02); f.xy=rot(.12+m*.5)*f.xy; d=un(d,vec2(min(max(length(f.xz)-.40,abs(f.y)-.025),max(length(f.xz)-.25,abs(f.y-.21)-.21)),3.)); 
    f=k; f.x=abs(f.x); d=un(d,vec2(stick(f,vec3(.36,1.25*s,0),vec3(1.02,(1.62-m*1.4)*max(s,.3)+.05,-.12),.028),3.)); d=un(d,vec2(length(vec2(length(k.xz)-.33-.2*m,(k.y-1.50*s-.04)*.7))-.065,4.5)); } }
  return d;
}
void picture(vec2 p,inout Paint o){
  vec2 L=uLight; float e=sat((L.y-HOR)/.75), day=ss(-.10,.06,L.y-HOR), night=1.-day, b=length(p-L); vec3 ro=vec3(0,EYE,0), rd=ray(p);
  vec3 sun=normalize(vec3(L.x*1.3,(L.y-HOR)*1.1+.13,1.6-3.*e)), gold=mix(vec3(1.,.40,.20),vec3(1.,.88,.70),ss(0.,.6,e))*mix(1.8,1.5,e)*day, dome=mix(vec3(.30,.30,.62),vec3(.30,.44,.80),ss(0.,.6,e))*mix(.17,.62,day);
  vec3 fd=ray(vec2(L.x,min(L.y,HOR-.10))); float ft=min(EYE/-fd.y,30.); vec3 at=ro+fd*ft; at.y=.9; at.z-=.3; vec3 lamp=vec3(1.,.46,.14)*8.*night;
  // sky, and at night the northern lights
  float h=max(p.y-HOR,0.), f=fbm(vec2(p.x*1.1-uT*.012,h*2.6)+uSeed+1.5*fbm3(p)); vec3 s=mix(mix(vec3(1.05,.55,.40),mix(vec3(.80,.62,.72),vec3(.26,.42,.66),ss(.2,.8,h)),ss(0.,.3,h)),mix(vec3(.62,.72,.74),vec3(.10,.30,.62),ss(0.,.8,h)),ss(.05,.55,e));
  s=mix(mix(vec3(.05,.09,.20),vec3(.012,.02,.09),ss(0.,.7,h)),s,day); s+=gold*(.9*exp(-b*4.)+.28*exp(-b*1.4)); s=mix(s,dome*1.1+gold*(.3+.6*exp(-b*2.)),ss(.48,.72,f)*.6*day); s=mix(s,mix(vec3(3.,1.3,.4),vec3(4.,3.2,1.6),e),ss(.095,.07,b)*day);
  o.way=mix(vec2(-(p-L).y,(p-L).x)/(b+.04),vec2(1,.2*sin(p.x*2.+f*5.)),ss(.3,1.3,b)*.8*day+.55*night); o.vary=.6;
  if(night>.01){ s+=night*vec3(.9,.95,1.)*stars(p,4.4,.55,211.)*ss(.05,.3,h); for(int n=0;n<3;n++){ float k=float(n), x=p.x*(.9+.25*k)+k*3.1+uT*.03, y0=.16+.13*k+.16*sin(x*1.7+uT*.11+k)+.09*sin(x*4.1-uT*.17), ray_=.45+.75*N(vec2(x*15.+uT*.2,k*9.)), y=h-y0; float a=ss(-.025,.02,y)*exp(-max(y,0.)*(3.6-k*.5))*ray_*(.4+.8*N(vec2(x*1.3+uT*.07,k*5.+2.))); s+=night*a*mix(vec3(.10,.95,.42),vec3(.55,.18,.85),ss(.05,.5,y))*.85; if(a>.15) o.way=mix(o.way,vec2(.10,1.),.8); } }
  float hz=.06+.13*fbm3(vec2(p.x*1.1+7.,2.))+.10*max(0.,1.-abs(p.x+.55)*1.6)+.07*max(0.,1.-abs(p.x-.9)*2.3); if(h<hz&&p.y>HOR-.05){ float sl=N(vec2(p.x*7.+h*9.,h*12.)); o.c=0.*s; s=mix(mix(vec3(.80,.85,.95),vec3(.30,.36,.46),ss(.45,.65,sl)*ss(0.,.1,hz-h))*(dome*1.05+gold*.45*sat(.6+(sl-.5)*sign(L.x-p.x)*2.)),s,.35); o.way=vec2(.8,sin(p.x*9.)*.8); o.vary=.5; }
  o.c=s;
  Hit H_; LOOK(H_,ro,rd,2.,58.,1e9,80,.0022,.92,.35,(day>.5?sun*34.:at-q),9.,.1,2.8,map(X)) float t=H_.m<0.?1e3:H_.t; vec2 m=vec2(0,H_.m);
  if(t>=58.&&p.y<HOR){ o.c=mix(vec3(.93,.94,.98)*(dome*1.2+gold*.45),mix(dome,s,day),.35); o.way=vec2(1,.04); }
  if(t<58.){ vec3 q=H_.q,n=H_.n; vec3 al=vec3(.93,.94,.98), em=vec3(0); o.fine=.1; o.vary=.55; o.way=vec2(1.,.12*sin(q.x*1.3+q.z)); float ground=step(q.y,.5);
    if(m.y<.5){ if(q.y>.5){ o.way=vec2(.7,n.y>.9?.1:.75*sign(n.x+.01)); o.fine=.35; } if(length(q-vec3(-1.5,1.,7.2))<1.6){ o.fine=.6; o.way=vec2(n.y,-n.x); } }
    else if(m.y<1.5){ int j=0; float g=1e3; for(int i=0;i<7;i++){ float z=length(q.xz-H[i].xy); if(z<g){ g=z; j=i; } } vec3 v=q; v.xz=R[j]*(v.xz-H[j].xy); v/=H[j].w; al=j%3==0?vec3(.52,.10,.06):j%3==1?vec3(.72,.48,.16):vec3(.48,.13,.09); al*=.82+.25*sin(abs(v.x)>1.45?v.z*26.:v.x*26.); vec2 u=abs(v.x)>1.45?vec2(v.z,v.y):vec2(v.x,v.y); vec2 w=vec2(abs(abs(u.x)-(abs(v.x)>1.45?.45:.85))-.0,u.y-1.12); if(abs(w.x)<.24&&abs(w.y)<.33){ al=vec3(.85,.85,.82); if(abs(w.x)<.18&&abs(w.y)<.27){ al=vec3(.10,.11,.15); em=vec3(1.7,.92,.26)*(.10+.95*night+.35*(1.-e)*day); } } else if(abs(u.x)<.20&&u.y<1.35&&abs(v.x)<=1.45) al=vec3(.18,.20,.20); o.way=vec2(.05,1); o.fine=.42; }
    else if(m.y<2.5){ float c=ss(.50,.62,N(q*2.3)+.25*n.y); al=mix(vec3(.05,.13,.08),vec3(.90,.93,.98),c); o.way=vec2(sign(q.x-floor(q.x))*.4+n.x*.9,-.75); o.fine=.22; o.vary=.7; }
    else if(m.y<3.5){ al=vec3(.12,.11,.13); if(q.z>25.) al=vec3(.20,.24,.27); o.way=vec2(.2,1); o.fine=.6; }
    else if(m.y<4.3){ al=vec3(1.,.38,.03); o.fine=.9; } else if(m.y<4.8){ al=vec3(.80,.06,.05); o.fine=.8; }
    else { al=vec3(.86,.80,.68); if(abs(q.x+1.6)<.26&&abs(q.y-5.)<.55){ al=vec3(.1); em=vec3(1.6,.9,.3)*(.1+night); } o.way=vec2(.05,1); o.fine=.45; }
    float sh=H_.lit, ao=.45+.55*H_.open;
    vec3 li=gold*max(dot(n,sun),0.)*sh*1.25+dome*(.6+.4*n.y)*ao*1.15+vec3(.10,.95,.42)*night*.035*n.y; li+=gold*pow(sat(1.+dot(n,rd)),4.)*.25*sat(sun.z);
    if(night>.01){ vec3 v=at-q; float d=length(v); v/=d; li+=lamp*sat(dot(n,v)*.85+.15)*sh/(1.+d*d*.24); float win=0.; for(int i=0;i<4;i++) win+=exp(-length(q.xz-H[i].xy)*.75); li+=vec3(1.,.5,.14)*night*win*1.6*ground; }
    o.c=mix(al*li+em,mix(s,dome,.6),1.-exp(-max(t-8.,0.)*.0085)); }
  // smoke
  for(int n=0;n<4;n++){ float z=H[n].y; vec2 c=vec2(H[n].x/z*1.6,HOR+(3.6-EYE)/z*1.6), q=(p-c)*z/1.6; if(q.y<0.||q.y>7.||t<z-2.) continue; float x=q.x-.10*q.y*q.y*.6-.35*sin(q.y*1.1-uT*.7+z)*ss(0.,2.,q.y), w=.14+.17*q.y; float a=ss(w,w*.3,abs(x)+.5*w*N(vec2(q.x*2.,q.y*2.-uT*1.3)))*ss(7.,1.5,q.y)*.62; o.c=mix(o.c,vec3(.75,.74,.80)*(dome*1.2+gold*.5+night*vec3(.12,.07,.04)),a); if(a>.2) o.way=vec2(.3+.2*sin(q.y*2.),1.); }
  if(night>.01){ vec2 u=p-vec2(L.x,min(L.y,HOR-.05)); float q=length(u), sz=clamp(1.1/ft,.03,.16); o.c+=night*(vec3(1.,.55,.2)*(.55*exp(-q*7.)+.08*exp(-q*2.))); if(q<sz){ o.c=mix(o.c,vec3(5.,3.2,1.2),night*ss(1.,.6,q/sz)); o.fine=.7; } }
}`,
};
