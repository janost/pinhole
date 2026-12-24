// A boulevard in the rain, in October. Everything is there twice, because the street is wet.
export default {
  sound: () => ({ rain: .42, drops: 5 }),
  hand: [.95, 6.5, .8, .35], body: [1.5, .13, .14, .048], first: [.5, .5],
  path: t => [Math.sin(t * .27 + .4) * .95, .2 + .6 * Math.cos(t * .23 + .5)],
  text: `
const float HOR=.13, VX=.18, F=1.5;
struct Lit { vec3 gold,dome,lamp,at; float day,e; vec2 L; };
float hashy(float a,float b){ return cell(vec2(a,b)).x; }
vec3 cityLight(Lit l,vec3 q,vec3 n){ vec3 v=l.at-q; float d=length(v); return l.gold*(.25+.55*max(0.,dot(n,normalize(vec3(l.L.x-VX,.6,.35)))))+l.dome*(.65+.35*n.y)+l.lamp*(.35+.65*max(dot(n,v/d),0.))/(1.+d*d*.09); }
// The street without its reflection: seen along d from height ye. o.c starts as the sky.
void city(vec3 d,float ye,Lit l,inout Paint o,vec3 sky){
  float night=1.-l.day, sd=d.x<0.?-1.:1., t=9.2/max(abs(d.x),1e-4), z=t*F, y=ye+d.y*t; vec3 haze=mix(sky*.8,l.dome*1.1+l.gold*.16,.6);
  if(z<150.&&z>1.){ float b=floor(z/12.), r=hashy(b,sd*5.+20.), H=14.+5.*r; float zz=mod(z,12.), roof=H+3.6;
    if(y<roof&&y>0.){ vec3 q=vec3(sd*9.2,y,z), li=cityLight(l,q,vec3(-sd,0.,.0)); vec3 stone=mix(vec3(.62,.54,.44),vec3(.50,.47,.52),r); vec3 c=stone*li; o.way=vec2(d.x*sign(d.x)*.0+.12,1.); o.fine=.15;
      vec2 w=vec2(mod(z,2.4)-1.2,mod(y-4.6,3.3)-1.5), wi=vec2(floor(z/2.4),floor((y-4.6)/3.3)); float g=hashy(wi.x+b*7.,wi.y+sd*9.+40.);
      if(y>H){ c=mix(vec3(.16,.19,.27),vec3(.24,.25,.33),r)*li*1.2; if(abs(w.x)<.5&&y<H+2.2) c=mix(vec3(.05,.06,.09),vec3(1.6,.85,.25),step(.62-.25*night,g)*(.25+.75*night)); }
      else if(y>4.6){ if(abs(w.x)<.55&&abs(w.y)<1.05){ c=mix(vec3(.10,.12,.17)*(li+.2),vec3(1.9,1.05,.34),step(.66-.34*night,g)*(.35+.65*night)); o.fine=.45; } if(abs(w.y+1.35)<.12) c*=.6; }
      else { float s=mod(z,6.), shop=ss(.3,.45,s)*ss(5.7,5.55,s)*ss(.75,.85,y), pane=step(.09,abs(fract(s*.72)-.5)-.0)*step(.08,abs(y-2.35)); vec3 wood=mix(vec3(.10,.17,.14),vec3(.24,.10,.07),step(.5,hashy(floor(z/6.),sd+61.))); shop*=pane; c=mix(wood*li*.9,mix(mix(vec3(.09,.12,.15),vec3(.60,.36,.14),ss(.4,.7,N(vec2(z*1.1,y*1.3)))),vec3(1.5,.72,.19)*(.25+1.1*N(vec2(z*1.5,y*1.2))),.15+.85*night),shop*step(y,2.9)); if(y>2.9&&y<3.8) c=mix(vec3(.45,.07,.06),vec3(.07,.22,.20),step(.5,hashy(floor(z/6.),sd+60.)))*(li+.25); o.fine=.3; }
      o.c=mix(c,haze,1.-exp(-z*.0105)); } }
  // trees, from far to near
  for(int k=9;k>=0;k--){ float zt=7.5+float(k)*7.2, m=zt/F; float x=d.x*m, yy=ye+d.y*m; for(int s=0;s<2;s++){ float g=float(s)*2.-1., r=hashy(float(k),g*3.+8.), X=x-g*(6.3+.5*r); if(abs(X)>4.6||yy>12.) continue;
      vec2 c=vec2(X,yy-6.4-r); float f=N(vec2(X*1.1+float(k)*9.,yy*1.1)+vec2(uT*.12,0.))*.6+N(vec2(X*3.3,yy*3.3+float(k)*5.))*.4; float crown=length(c*vec2(1.,.92))-3.3-1.7*(f-.45)*2.;
      vec3 q=vec3(g*6.3+X,yy,zt), li=cityLight(l,q,normalize(vec3(X*.4,c.y*.35,-1.))); float air=1.-exp(-zt*.0105);
      if(abs(X+.12*sin(yy*1.3+r*7.))<.17+.05*max(0.,3.-yy)&&yy>0.&&yy<6.5){ o.c=mix(vec3(.09,.07,.075)*(li*1.2),haze,air); o.way=vec2(.1,1.); o.fine=.3; }
      if(crown<0.&&N(vec2(X*2.3+30.,yy*2.3+float(k)*3.))>.27+.25*ss(-1.5,0.,crown)){ vec3 leaf=mix(vec3(.58,.14,.02),vec3(1.05,.56,.05),f+.25*c.y/3.3); leaf=mix(leaf,vec3(.40,.38,.08),step(.7,r)*.6); o.c=mix(leaf*li*1.8,haze,air); o.way=vec2(1.,.6*sin(f*13.)); o.fine=.06; o.vary=1.; }
      // a street lamp beside it
      vec2 a=vec2(x-g*4.5,yy)-vec2(0.,0.); if(abs(a.x)<.055&&a.y>0.&&a.y<3.7){ o.c=mix(vec3(.05,.06,.07)*(li+.3),haze,air); o.way=vec2(0,1); o.fine=.5; } float hd=length((a-vec2(0,4.))*vec2(1.,.8)); if(hd<.30){ o.c=mix(vec3(.55,.55,.50)*(li+.2),vec3(4.,2.7,1.1),.25+.75*night); o.fine=.7; } o.c+=vec3(1.,.55,.2)*(night*.75+.06)*exp(-hd*1.15);
  } }
  // people going home
  for(int k=0;k<15;k++){ vec4 r=cell(vec2(float(k)*3.+5.,90.)); float dir=r.w<.5?-1.:1., far=mod(float(k)*7.7+r.z*2.+uT*dir*.32,30.); float zp=30.-far+3.6; if(k<14) zp=max(zp,3.6); float m=zp/F, x=d.x*m-(r.x*2.-1.)*4.3, yy=ye+d.y*m; if(abs(x)>.9||yy>2.4||yy<0.) continue;
    float fade=ss(3.7,5.2,zp)*ss(33.,29.,zp);
    vec3 was=o.c,c; float step_=sin(uT*3.4+float(k)*2.), Y=yy-.03*abs(step_); bool red=k==4||k==11; vec2 um=vec2(x-.05,Y-1.86); float dome=length(um/vec2(.66,.40)); vec3 li=cityLight(l,vec3((r.x*2.-1.)*4.3,1.2,zp),vec3(0,.3,-.95)); float air=1.-exp(-zp*.0105);
    if(dome<1.&&um.y>-.02+.05*abs(sin(um.x*9.5))){ float rib=abs(sin(um.x*7.)); o.c=mix((red?vec3(.85,.05,.035):mix(vec3(.05,.055,.09),vec3(.16,.17,.24),r.y))*(li*(.7+.9*um.y/.4)+.05+l.gold*.35*ss(.5,1.,dome)),haze,air); c=mix(was,o.c,fade); o.c=c; o.way=vec2(1.,-um.x*2.5); o.fine=.8; }
    else { float w=mix(.27,.13,ss(.55,1.45,Y))+.05*ss(.75,.35,Y), leg=step(.42,Y); bool body=Y>.40&&Y<1.5&&abs(x)<w, legs=Y<=.40&&(abs(x-.09-.10*step_*(1.-Y*2.))<.055||abs(x+.09+.10*step_*(1.-Y*2.))<.055), head=length(vec2(x,Y-1.60)*vec2(1.15,1.))<.125;
      if(body||legs||head){ o.c=mix((head?vec3(.45,.30,.24):mix(vec3(.045,.045,.075),vec3(.20,.13,.12),r.y*r.z))*(li*.9+.03),haze,air); o.c=mix(was,o.c,fade); o.way=vec2(.15*x,1); o.fine=.8; } }
  }
}
void picture(vec2 p,inout Paint o){
  Lit l; l.L=uLight; l.e=sat((l.L.y-HOR)/.85); l.day=ss(-.12,.06,l.L.y-HOR); float night=1.-l.day, e=l.e;
  l.gold=mix(vec3(1.,.40,.12),vec3(.95,.88,.74),ss(0.,.45,e))*mix(1.5,1.0,e)*l.day; l.dome=mix(vec3(.30,.25,.40),vec3(.33,.37,.46),ss(0.,.45,e))*mix(.12,.62,l.day); l.lamp=vec3(1.,.56,.22)*2.4*night;
  vec2 lg=vec2(l.L.x-VX,min(l.L.y,HOR-.07)-HOR); float lt=1.7/-lg.y; l.at=vec3(lg.x*lt,1.1,min(F*lt,24.));
  bool up=p.y>HOR; float ye=up?1.7:-1.7; vec3 d=vec3(p.x-VX,abs(p.y-HOR),F); float tg=1.7/max(HOR-p.y,1e-3); vec3 g=vec3(d.x*tg,0,F*tg); float wet=0.;
  if(!up){ wet=ss(.30,.62,N(g.xz*vec2(.55,.35)+3.)+.25*N(g.xz*2.)); vec2 k=vec2(N(vec2(g.x*5.,g.z*1.6+uT*.6)),N(vec2(g.x*4.+50.,g.z*1.3-uT*.5)))-.5; d.x+=k.x*.022*(1.2-wet*.6); d.y*=1.+k.y*(.16-.08*wet); }
  float h=d.y, b=length(vec2(p.x,HOR+h)-l.L), f=fbm(vec2(p.x*1.1+uT*.015,h*2.3)+uSeed+fbm3(vec2(p.x,h)*1.7));
  vec3 s=mix(mix(vec3(.95,.52,.28),vec3(.50,.42,.56),ss(0.,.5,h)),mix(vec3(.52,.50,.45),vec3(.17,.22,.33),ss(0.,.8,h)),ss(.05,.5,e)); s*=.72+.62*f; s=mix(mix(vec3(.20,.15,.19),vec3(.05,.07,.15),ss(0.,.7,h))*(.6+.8*f),s,l.day); s+=l.gold*(1.1*exp(-b*4.5)+.35*exp(-b*1.5)); s+=l.gold*3.*ss(.075,.05,b);
  o.c=s; o.way=mix(vec2(-(p-l.L).y,(p-l.L).x),vec2(1.,-.45+f*.6),up?ss(.2,.9,b):1.); o.vary=.6; o.fine=0.;
  // First the reflection, on the wet ground, and then what stands in front of it. Above the horizon there is only one of the two.
  vec3 under=vec3(-1); for(int part=0;part<2;part++){ city(d,ye,l,o,s); if(up||part==1) break;
    {  float walk=step(5.2,abs(g.x)); vec3 li=cityLight(l,g,vec3(0,1,0)); vec3 al=mix(vec3(.13,.135,.165),vec3(.24,.21,.20),walk)*(.75+.5*N(g.xz*vec2(3.,1.5))); { float fall=.10+.30*walk+.25*ss(.45,.7,N(g.xz*.6+30.)), l1=max(litter(g.xz*2.7,fall,20.),litter(g.xz*3.9+.5,fall,60.)); al=mix(al,mix(vec3(1.05,.50,.05),vec3(.80,.24,.03),N(g.xz*2.)),l1*ss(24.,9.,g.z)); wet*=1.-.8*l1*ss(24.,9.,g.z); }
    float fr=mix(.42,.86,wet)*mix(1.,.62,ss(.25,1.1,HOR-p.y)); o.c=al*li*(1.15-wet*.6)+o.c*fr; o.way=mix(vec2(1,.02),vec2(.05,1),.5+.5*wet); if(o.way.y>.7) o.way.x*=.5; o.fine*=.6; o.vary=.75;
    o.c+=l.gold*.25*exp(-abs(p.x-l.L.x)*7.)*ss(1.4,0.,HOR-p.y)*N(vec2(g.x*6.,g.z*2.)); }
    under=o.c; d=vec3(p.x-VX,p.y-HOR,F); ye=1.7; }
  bool street=!up&&o.c==under;
  if(night>.01){ vec2 u=p-vec2(l.L.x,min(l.L.y,HOR-.02)); float q=length(u); o.c+=l.lamp*(.5*exp(-q*9.)+.05*exp(-q*2.)); if(street||q<.1) o.c+=l.lamp*.55*exp(-abs(u.x)*13.)*step(u.y,0.)*exp(u.y*2.6)*N(vec2(g.x*7.,g.z*3.+uT)); if(q<.055){ o.c=mix(o.c,vec3(5.,3.4,1.5),night); o.fine=.8; } }
}`,
};
