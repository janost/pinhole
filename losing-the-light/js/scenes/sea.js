// Chalk cliffs and three boats. When the sun goes under the horizon it goes on shining, under water.
export default {
  dusk: .10, // the light goes out of the sky here
  sound: night => ({ sea: .55, wind: .05 * (1 - night), muffle: .85 * night, drops: 2 * night }),
  hand: [1, 7.5, .8, .35], body: [1.7, .12, .12, .048], first: [-.35, .3],
  path: t => [-.25 + Math.sin(t * .24 + 5.2) * .95, .08 + .62 * Math.cos(t * .25 + .9)],
  text: `
const float HOR=.10, EYE=2.6;
vec3 ray(vec2 p){ return normalize(vec3(p.x,p.y-HOR,1.6)); }
float map(vec3 q){
  float w=(N(q*.55)-.5)*1.3+(N(q*1.7)-.5)*.5; q.x-=2.; vec3 k=q-vec3(27.,3.,46.); k.xz=rot(.38)*k.xz; float d=box(k,vec3(22.,9.5+.12*k.x+1.2*N(vec2(q.x*.12,3.)),9.))-.8;
  k=q-vec3(2.7,2.5,35.5); float top=7.1-.55*max(0.,-k.x-1.)-.05*k.x*k.x*step(k.x,0.); float a=box(vec3(k.x,k.y,k.z),vec3(6.9,top,1.7))-.4; a=smax(a,-(length(vec2((k.x+1.3)/3.3,(k.y+2.9)/7.4))-1.)*2.9,.8); a=smax(a,-(k.x+6.6)-.30*(k.y-3.),.6); d=smin(d,a,1.6);
  k=q-vec3(-9.6,0.,40.); float n=max(length(k.xz)-(2.0-.17*max(k.y,0.)),k.y-10.5)*.9; return (min(d,n)+w*.55)*.72;
}
vec4 boat(vec2 q,float k){ // colour, coverage
  q.x*=k>1.5?-1.:1.; q=rot(.05*sin(uT*1.1+k*2.)+.03)*(q-vec2(0,.05*sin(uT*1.4+k)));
  float hull=max(max(-q.y-.05,q.y-.40-.16*q.x*q.x*.5),abs(q.x+.05*q.y)-1.45-.35*q.y); if(hull<0.) return vec4(q.y>.3?vec3(.55,.42,.25):k<.5?vec3(.05,.10,.18):k<1.5?vec3(.13,.05,.04):vec3(.04,.12,.10),1);
  if(abs(q.x-.12-.02*q.y)<.05&&q.y>0.&&q.y<4.1) return vec4(.10,.07,.05,1);
  vec2 a=q-vec2(.05,.75); float belly=.22*sin(sat(a.y/3.)*PI); if(a.y>0.&&a.y<3.05-.75*sat(-a.x/1.9)&&a.x<.02&&a.x>-1.95+.42*a.y-belly) return vec4((k<.5?vec3(.62,.16,.05):k<1.5?vec3(.82,.68,.42):vec3(.70,.33,.07))*(.82+.25*sin(a.x*4.+a.y)),1);
  a=q-vec2(.25,.70); if(a.y>0.&&a.x>0.&&a.x/1.45+a.y/2.7<1.) return vec4((k<.5?vec3(.80,.62,.38):k<1.5?vec3(.66,.20,.07):vec3(.80,.66,.45))*.92,1);
  q-=vec2(-.85,.62); if(length(q*vec2(1.5,.8))<.24) return vec4(.05,.05,.08,1); return vec4(0);
}
void picture(vec2 p,inout Paint o){
  vec2 L=uLight; float e=sat((L.y-HOR)/.85), day=ss(-.10,.05,L.y-HOR), night=1.-day, b=length(p-L); vec3 ro=vec3(0,EYE,0), rd=ray(p);
  vec3 sun=normalize(vec3(L.x*1.2-.0,(L.y-HOR)*1.5+.06,1.6-3.2*e)), gold=mix(vec3(1.,.36,.10),vec3(1.,.90,.72),ss(0.,.5,e))*mix(1.8,1.25,e)*day, dome=mix(vec3(.34,.27,.48),vec3(.26,.40,.66),ss(0.,.5,e))*mix(.10,.55,day), jade=vec3(.10,.85,.72)*night;
  bool water=rd.y<-.0005; float tw=water?EYE/-rd.y:1e4; vec3 w=ro+rd*tw, d=rd; vec3 wn=vec3(0,1,0); float ripple=0.;
  if(water){ float a=ss(120.,6.,tw); vec2 q=w.xz; float s1=N(vec2(q.x*.35+uT*.25,q.y*.9-uT*.55)),s2=N(vec2(q.x*1.1-uT*.3,q.y*2.6-uT*.8)),s3=N(vec2(q.x*.35+uT*.25,q.y*.9-uT*.55+.25)),s4=N(vec2(q.x*1.1-uT*.3,q.y*2.6-uT*.8+.25)); ripple=s1*.6+s2*.4; wn=normalize(vec3((s2-.5)*.16*a+(s1-.5)*.1,1.,((s1-s3)*.9+(s2-s4)*.55)*(.35+.65*a)-.03)); d=reflect(rd,wn); d.y=abs(d.y)+.004; }
  // the sky, seen along d
  float h=max(water?d.y*1.7:p.y-HOR,0.); vec2 v=water?vec2(d.x/max(d.z,.2)*1.6,HOR+h):p; float B=length(v-L); float f=fbm(vec2(v.x*1.4+uT*.02,h*3.2)/(h*.5+.5)*1.5+uSeed+4.);
  vec3 s=mix(mix(vec3(1.1,.47,.17),mix(vec3(.72,.50,.62),vec3(.24,.34,.62),ss(.2,.9,h)),ss(0.,.3,h)),mix(vec3(.36,.58,.64),vec3(.03,.19,.55),ss(0.,.8,h)),ss(.05,.55,e)); s=mix(mix(vec3(.05,.13,.22),vec3(.012,.03,.12),ss(0.,.7,h)),s,day);
  s+=gold*vec3(1.,.82,.55)*(.9*exp(-B*4.2)+.32*exp(-B*1.4))*(1.-.4*e); s=mix(s,mix(dome*1.1,gold*.7+dome*.5,sat(.3+.9*exp(-B*1.8)+(f-.55)*1.6)),ss(.46,.74,f+.08*sin(h*17.+v.x*2.))*(.25+.55*day));
  if(night>.02&&!water)s+=night*vec3(.8,.95,1.)*stars(p,4.4,.55,131.)*ss(.03,.3,h);
  vec3 air=s; s=mix(s,mix(vec3(3.,1.05,.20),vec3(4.,3.,1.1),e),ss(.115,.09,B)*day*(water?.75:1.)); o.c=s; o.vary=.55; vec2 u=p-L; o.way=mix(vec2(-u.y,u.x)/(b+.04),vec2(1,.12*sin(p.x*3.+f*6.)),ss(.25,1.4,b)*.8*day+.6*night);
  // the cliffs, and the cliffs in the water
  float bright=sat(exp(-length((p-L)*vec2(1.,1.4))*1.5)); Hit H; H.m=-1.; vec3 from=water?w+vec3(0,.05,0):ro; if(d.x>-.55&&d.y<.45) LOOK(H,from,d,(water?.2:17.),90.,1e9,72,.004,1.,.6,sun*40.,6.,.3,4.,vec2(map(X),1.))
  if(H.m>0.){ vec3 q=H.q,n=H.n; float t=H.t;
    vec3 al=mix(vec3(.90,.85,.74),vec3(.66,.58,.46),ss(.35,.75,N(vec2(q.x*.15+q.z*.1,q.y*1.6)))); al=mix(al,vec3(.45,.36,.27),.55*ss(.80,.97,sin(q.y*3.1+1.4*N(q.xz*.5)))); al=mix(al,vec3(.27,.38,.12),ss(.55,.8,n.y)*step(4.,q.y)); al=mix(al,vec3(.16,.20,.15),ss(1.5,.2,q.y));
    float sh=water?1.:H.lit;
    vec3 li=gold*max(dot(n,sun),0.)*sh*1.35+dome*(.75+.25*n.y)+jade*(1.6*bright+.10)*ss(12.,0.,q.y)*(.6-.4*n.y); o.c=mix(al*li,air*.5+dome*.6,1.-exp(-(water?t+tw:t)*.0085)); if(!water){ o.way=n.y>.6?vec2(1,.1):mix(vec2(.15,1),vec2(1,.05),step(.55,N(q*.8))); o.fine=.22; o.vary=.7; } }
  bool dry=false;
  // boats, far to near
  for(int k=2;k>=0;k--){ vec3 at=k==0?vec3(-4.4,0,13.5):k==1?vec3(6.6,0,19.):vec3(-13.,0,30.); at.x+=.6*sin(uT*.05+float(k)); float m=at.z/rd.z; vec2 q=vec2(rd.x*m-at.x,EYE+rd.y*m); vec4 c=vec4(0);
    if(q.y>.02) c=boat(q,float(k)); else if(water){ float up=(at.z-w.z); if(up>0.){ float y=up*(-rd.y/rd.z)*1.; vec2 r=vec2(rd.x*m-at.x+(ripple-.5)*1.1*sat(.3+y*.5),y*1.04+(ripple-.5)*.9); c=boat(r,float(k)); c.a*=.72*ss(5.,1.,y); } }
    if(c.a>0.){ float rim=.35+.65*sat(.5-(p.x-L.x)*sign(q.x)*.4); vec3 li=gold*(.55*rim+.35*e)+dome*.9+jade*(1.9*bright*ss(2.2,0.,abs(q.y))+.12); vec3 col=mix(c.rgb*li,air*.6+dome*.5,1.-exp(-at.z*.0085)); o.c=mix(o.c,col,c.a); if(q.y>.02){ dry=true; o.way=q.y>.62?vec2(.18,1):vec2(1,.05); o.fine=.75; o.vary=.45; } }
  }
  if(water&&!dry){ // the water itself
    float fr=.10+.90*pow(1.-sat(dot(-rd,wn)),4.), nearby=ss(60.,4.,tw); vec3 deep=mix(vec3(.02,.13,.17),vec3(.05,.30,.30),ss(.35,.8,ripple))*(dome*1.4+gold*.32); o.c=o.c*mix(.96,mix(.55,1.,fr),nearby)+deep*mix(.15,.95,nearby*(1.-fr));
    vec3 hv=normalize(sun-rd); float gl=pow(sat(dot(normalize(vec3(wn.x*1.4,1.,wn.z*2.2)),hv)),60.); o.c+=gold*gl*1.7+gold*1.2*day*ss(.55,.72,ripple)*exp(-abs(p.x-L.x)*mix(9.,3.5,sat((HOR-p.y)*1.2)))*(1.-.6*e);
    float foam=ss(.76,.86,N(vec2(w.x*.9+uT*.2,w.z*2.4-uT*.9))*.6+.5*N(vec2(w.x*3.,w.z*5.-uT)))*ss(30.,7.,w.z); o.c=mix(o.c,vec3(.95,.95,.9)*(dome+gold*.45+jade*bright*.8),foam*.7);
    o.way=vec2(1.,.22*(ripple-.5)); o.fine=.05; o.vary=.75;
    if(night>.01){ vec2 u=(p-vec2(L.x,min(L.y,HOR-.05)))*vec2(1.,1.9); float a=atan(u.y,u.x), r=length(u)*(1.+.16*sin(a*7.+uT*.6)*sin(a*3.-uT*.4)); vec3 g=mix(vec3(.02,.30,.42),vec3(.25,1.25,.85),exp(-r*2.6))*(1.35*exp(-r*1.7)+.05); g*=.65+.75*ripple; g+=vec3(1.,1.,.55)*2.6*exp(-r*r*60.)+vec3(.9,1.,.5)*.9*exp(-r*7.); 
      float fish=0.; for(int k=0;k<9;k++){ vec4 z=cell(vec2(float(k)*5.+2.,140.)); float A=uT*(.22+.2*z.x)*(z.w<.3?-1.:1.)+z.y*6.283, R=.26+.50*z.z; vec2 c=R*vec2(cos(A),sin(A)), T=vec2(-sin(A),cos(A))*(z.w<.3?-1.:1.); vec2 q=u-c; float x=dot(q,T), y=dot(q,vec2(-T.y,T.x))+.012*sin(uT*7.+z.x*9.+x*30.); float len=.10+.07*z.x, X=x/len; fish=max(fish,step(abs(X),1.)*step(abs(y)*1.15,len*(X>-.62?.24*pow(sat((X+.68)/1.68),.6)*sqrt(sat(1.02-X*X))*1.25:.03+.62*(-.62-X)))); }
      if(fish>0.){ g*=.10; o.fine=.85; o.way=vec2(u.y,-u.x*.6); } o.c+=g*night*(1.-.5*fish)-o.c*fish*.7*night; if(fish<=0.&&r<.7) o.way=mix(vec2(-u.y,u.x*.6),o.way,ss(.1,.7,r)); }
  }
}`,
};
