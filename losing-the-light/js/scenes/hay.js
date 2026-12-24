// A hayfield. Above the horizon the light is the sun. Below it, night falls and the light is a fire in the field.
export default {
  dusk: .05, // the light goes out of the sky here
  sound: night => ({ wind: .09 * (1 - .6 * night), crickets: .06 + .7 * night, crackle: .9 * night }),
  hand: [1, 7.5, .7, .4], body: [1.5, .12, .12, .05], first: [-.55, .42],
  path: t => [Math.sin(t * .21 + 3.9) * 1.05, .1 + .62 * Math.cos(t * .27 + .7)],
  text: `
const float HOR=.05, EYE=1.75;
vec3 ray(vec2 p){ return normalize(vec3(p.x,p.y-HOR,1.75)); }
const vec4 S[5]=vec4[5](vec4(-2.7,0,8.2,1.),vec4(3.3,0,11.5,1.02),vec4(8.6,0,21.,1.),vec4(-9.5,0,27.,1.05),vec4(.4,0,33.,1.));
float stack(vec3 q,float s){
  q/=s; float r=length(q.xz), a=max(r-1.12-.1*q.y,q.y-1.3); vec2 n=vec2(.767,.641);
  float b=max(dot(vec2(r-1.45,q.y-1.12),n),1.1-q.y+.1*r); return (smin(a,b,.1)-.06)*s;
}
float map(vec3 q){ float d=1e3; for(int n=0;n<5;n++){ vec3 l=q-S[n].xyz; if(dot(l.xz,l.xz)<16.) d=min(d,stack(l,S[n].w)); else d=min(d,length(l.xz)-2.2); } return d+(N(q*3.)-.5)*.12; }
void picture(vec2 p,inout Paint o){
  vec2 L=uLight; float e=sat((L.y-HOR)/.9), day=ss(-.1,.07,L.y-HOR), night=1.-day; vec3 rd=ray(p), ro=vec3(0,EYE,0);
  vec3 sun=normalize(vec3(L.x*1.3,(L.y-HOR)*1.7+.05,1.75-3.4*e)), gold=mix(vec3(1.,.36,.10),vec3(1.,.90,.70),ss(0.,.55,e))*mix(1.7,1.5,e)*day;
  vec3 dome=mix(vec3(.34,.27,.52),vec3(.30,.44,.86),ss(0.,.5,e))*mix(.10,.62,day);
  // the fire
  vec3 fd=ray(vec2(L.x,min(L.y,HOR-.09))); float ft=min(EYE/-fd.y,26.); vec3 fire=ro+fd*ft; fire.y=.55; vec3 glow=vec3(1.,.42,.11)*8.5*night;
  // sky
  float h=max(p.y-HOR,0.); vec2 c=vec2(p.x*1.15+uT*.012,h*2.1)/(h*.55+.42); float f=fbm(c*2.1+uSeed), cl=ss(.42,.74,f+.10*sin(h*7.+p.x*1.7));
  vec3 low=mix(vec3(1.05,.46,.16),vec3(.80,.56,.62),ss(0.,.28,h)); low=mix(low,vec3(.26,.32,.62),ss(.18,.95,h));
  vec3 high=mix(vec3(.46,.62,.70),vec3(.05,.20,.62),ss(0.,.9,h)), s=mix(low,high,ss(.05,.62,e));
  s=mix(mix(vec3(.10,.15,.30),vec3(.012,.03,.14),ss(-.1,.9,h)),s,day);
  float a=length(p-L); s+=gold*vec3(1.,.82,.55)*(.85*exp(-a*3.8)+.32*exp(-a*1.3))*(1.-.55*e);
  vec3 cloud=mix(dome*1.15+.06*day,gold*.75+dome*.4,sat(.25+ss(.0,.35,f-fbm3((c+(L-p)*.12)*2.1+uSeed))*2.+.6*exp(-a*2.2))); s=mix(s,cloud,cl*mix(.35,.85,day));
  if(night>.02)s+=night*ss(.02,.35,h)*vec3(1.,.93,.66)*1.3*stars(p,4.6,.42,31.);
  s=mix(s,mix(vec3(3.,1.1,.22),vec3(4.,3.,1.),e),ss(.115,.085,a)*day); o.c=s; vec2 u=p-L; o.way=mix(vec2(-u.y,u.x)/(a+.05)*1.1,vec2(1,.18*sin(p.x*3.+f*6.)),ss(.25,1.5,a)*.8*day+ .6*night); o.vary=.55; o.fine=.55*ss(.18,.05,a);
  // hills, poplars and a village, far away
  float hz=.055+.075*fbm3(vec2(p.x*1.3+4.,1.))+.05*fbm3(vec2(p.x*4.,9.)); vec3 haze=mix(s,dome*.9,.45);
  if(h<hz&&p.y>HOR-.02){ o.c=mix(vec3(.13,.20,.30)*(dome*1.3+gold*.25),haze,.42); o.way=vec2(1,.3*cos(p.x*4.)); o.vary=.5; }
  float tr=9.,ti=floor(p.x*tr); for(float n=-1.;n<2.;n++){ vec4 r=cell(vec2(ti+n,7.)); if(r.x<.36||abs(ti+n+3.)<2.) continue; vec2 q=vec2((p.x-(ti+n+.5+.5*(r.y-.5))/tr),h); float H=.17+.17*r.z, w=.020+.012*r.w, y=q.y/H;
    float d=abs(q.x+.008*sin(uT*.8+ti)*y)-w*sqrt(sat(y*3.))*sqrt(sat(1.06-y))-.006*(N(p*70.)-.5); if(d<0.&&y<1.05&&p.y>HOR-.01){ float lit=sat(.5+q.x*sign(L.x-p.x)/w*.6); o.c=mix(vec3(.05,.10,.055)*(dome*1.8+.02)+vec3(.20,.24,.05)*gold*lit*.45,haze,.16); o.way=vec2(.14*sign(q.x),1); o.fine=.4; o.vary=.6; } }
  { vec2 q=vec2(p.x-.62,h); float roofs=1.; vec4 r=cell(vec2(floor(p.x*21.),3.)); vec2 k=vec2(fract(p.x*21.)-.5,q.y*21.); float H=.55+.5*r.x; bool in_=abs(q.x)<.24; if(in_&&k.y<H+.62*(.5-abs(k.x))&&p.y>HOR-.01){ bool top=k.y>H; o.c=mix((top?vec3(.52,.20,.13):vec3(.80,.72,.60))*(dome*.8+gold*(.25+.3*step(0.,k.x*(L.x-p.x)))),haze,.22); if(night>.1&&!top&&abs(k.x-.05)<.2&&abs(k.y-.35)<.17) o.c=mix(o.c,vec3(2.2,1.2,.35),night); o.fine=.7; o.way=vec2(1,top?.8:.0); }
    float sp=abs(q.x-.045); if(sp<.012&&h<.115||sp<.013*(1.-(h-.115)/.09)&&h>=.115&&h<.205){ o.c=mix(vec3(.30,.30,.42)*(dome+gold*.35),haze,.2); o.fine=.8; o.way=vec2(0,1); } }
  // the field
  Hit H; LOOK(H,ro,rd,.05,46.,(rd.y<0.?EYE/-rd.y:1e3),64,.006,.85,.8,(day>.5?sun*32.:fire-q),9.,.08,2.5,vec2(map(X),1.)) if(H.m<0.&&rd.y<0.){ H.m=9.; H.t=EYE/-rd.y; H.q=ro+rd*H.t; H.n=vec3(0,1,0); }
  if(H.m>0.){
    vec3 q=H.q,n=H.n,al; float far_=H.t; bool stack_=H.m<5.;
    if(stack_){
      float str=N(vec2(atan(n.x,n.z)*9.,q.y*1.3)); al=mix(vec3(.62,.38,.13),vec3(.95,.70,.30),str); al=mix(al,vec3(.52,.36,.24),ss(1.2,1.5,q.y)*.55); 
      o.way=vec2(n.x*.55,-1.-.8*ss(1.2,1.6,q.y)); if(q.y>1.2) o.way=vec2(n.x*1.3,-1.); o.fine=.32*ss(24.,6.,far_); o.vary=.8;
    } else { float rows=sin(q.x*2.6+q.z*.35+2.*N(q.xz*.3)), patch_=N(q.xz*vec2(.07,.11)+3.), tuft=N(q.xz*vec2(2.2,1.1)); al=mix(vec3(.74,.52,.17),vec3(.42,.46,.13),ss(.35,.7,patch_)); al=mix(al,vec3(.86,.66,.30),tuft*.5); al*=.82+.18*rows*ss(30.,8.,far_);
      if(q.z>38.) al=mix(vec3(.34,.42,.14),vec3(.80,.62,.22),step(.5,cell(vec2(floor(q.x*.07+q.z*.01),floor(q.z*.045))).r)); { float where=ss(.45,.70,N(q.xz*.42+7.)); if(q.z>4.2&&q.z<20.&&max(litter(q.xz*vec2(2.6,1.9),where*.75,40.),litter(q.xz*vec2(3.7,2.7)+.4,where*.6,80.))>0.) al=mix(vec3(1.05,.13,.04),vec3(.95,.28,.05),tuft); }
      o.way=normalize(vec2((q.x*.0+p.x*.55)+.35*(tuft-.5),(p.y-HOR)*.9+.0)); o.way=mix(o.way,vec2(1,.05),ss(8.,22.,far_)); o.fine=.12*ss(14.,3.,far_); o.vary=.85; n=normalize(vec3((N(q.xz*1.7)-.5)*.5,1,(N(q.xz*1.7+9.)-.5)*.5)); }
    float sh=H.lit, ao=stack_?mix(.55,1.,sat(q.y)):.35+.65*H.open;
    vec3 li=gold*sat(dot(n,sun))*sh*1.35+dome*(.55+.45*n.y)*ao*.85+vec3(.5,.3,.12)*gold*.12*(1.-n.y);
    li+=gold*pow(sat(1.+dot(n,rd)),3.)*sat(sun.z)*.55*(stack_?1.:0.);                         // light through the loose hay at the edge
    if(night>.01){ vec3 v=fire-q; float d=length(v); v/=d; li+=glow*sat(dot(n,v)*.8+.2)*(.12+.88*sh)/(1.+d*d*.32)*(.9+.1*sin(uT*9.)*sin(uT*5.3)); }
    vec3 g=al*li; o.c=mix(g,mix(s,dome,.5),(1.-exp(-far_*.0065))*.85);
  }
  if(night>.01){ vec2 f_=p-vec2(L.x,min(L.y,HOR-.05)); float sz=clamp(3.4/ft,.05,.5)*.36, y=f_.y/sz; f_.x+=.25*sz*sin(uT*6.+y*2.5)*y*.4; float d=length(f_*vec2(1.5,y>0.?.55:1.5))/sz; o.c+=night*(warm(sat(1.2-d))*4.*ss(1.,.55,d)+vec3(1.,.4,.1)*.35*exp(-d*.8)); if(d<1.2){ o.way=vec2(f_.x,1.); o.fine=.6; } }
}`,
};
