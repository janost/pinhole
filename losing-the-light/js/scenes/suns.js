// A field of sunflowers. They all look at the light.
export default {
  dusk: .22, // the light goes out of the sky here
  sound: night => ({ wind: .10, crickets: .05 + .75 * night }),
  hand: [1.05, 5.5, .85, .4], body: [1.9, .1, .08, .05], first: [-.9, .6],
  path: t => [Math.sin(t * .33 + 4.4) * 1.3, .22 + .66 * Math.sin(t * .24 + 1.5)],
  text: `
const float HOR=.22;
float petals(float a,float n,float k){ return pow(abs(cos(a*n*.5+k)),.6); }
void picture(vec2 p,inout Paint o){
  vec2 L=uLight; float e=sat((L.y-HOR)/.75), day=ss(-.12,.08,L.y-HOR), night=1.-day, b=length(p-L);
  vec3 gold=mix(vec3(1.,.42,.12),vec3(1.,.93,.72),ss(0.,.5,e))*day*1.5, dome=mix(vec3(.30,.26,.50),vec3(.26,.42,.74),ss(0.,.5,e))*mix(.10,.6,day), lamp=vec3(1.,.47,.13)*night*2.6;
  // sky
  float h=max(p.y-HOR,0.), f=fbm(vec2(p.x*1.3-uT*.02,p.y*2.6)+uSeed+2.*fbm3(p*.9)); vec3 s=mix(mix(vec3(1.1,.50,.20),vec3(.42,.40,.72),ss(0.,.7,h)),mix(vec3(.26,.58,.60),vec3(.015,.15,.52),ss(0.,.8,h)),ss(.05,.5,e));
  s=mix(mix(vec3(.05,.16,.28),vec3(.01,.03,.16),ss(0.,.8,h)),s,day); s+=gold*vec3(1.,.85,.5)*(.8*exp(-b*3.6)+.25*exp(-b*1.2))*(1.-.45*e); s=mix(s,dome*.9+gold*(.30+.5*exp(-b*2.))*ss(.45,.8,f+.12*sin(p.x*5.)),ss(.52,.70,f)*.75*day);
  s=mix(s,mix(vec3(3.2,1.2,.25),vec3(4.,3.,.9),e),ss(.15,.12,b)*day); if(night>.02)s+=night*vec3(.9,.95,.8)*1.2*stars(p,4.2,.55,77.);
  o.c=s; vec2 u=p-L; o.way=mix(vec2(-u.y,u.x)/(b+.04),vec2(1,.35*sin(p.x*2.5+f*7.)),ss(.4,1.7,b)*.7*day+.75*night); o.vary=.6;
  float hz=.02+.05*fbm3(vec2(p.x*1.7,3.)); if(h<hz&&p.y>HOR-.03){ o.c=mix(vec3(.12,.18,.26)*(dome+gold*.2),s,.4); o.way=vec2(1,.1); }
  // what is under the flowers
  if(p.y<HOR){ float D=.5/(HOR-p.y+.02), k=N(p*vec2(26.,17.)), k2=N(vec2(p.x*D*5.,D*6.)); float gl=exp(-b*2.1); vec3 far=mix(vec3(.62,.44,.05),vec3(.16,.26,.05),ss(.35,.75,k2+(HOR-p.y)*.9)); far=mix(far,vec3(.035,.09,.03),ss(.1,.55,HOR-p.y)*(.55+.45*k)); o.c=far*(gold*.65+dome*.9+lamp*gl*1.5); o.way=vec2(.5*sin(k*9.),1.); o.vary=.8; o.fine=.1; }
  // rows of flowers, the nearest first
  for(int r=0;r<11;r++){
    float z=1.55+float(r)*.62+float(r*r)*.085, k=1.9/z, sx=1.08; float gx=(p.x/k)/sx+float(r)*.37+.5; float top=HOR+(-.02+.16*float(r)*.12)*0.;
    bool hit=false; vec3 c=vec3(0); vec2 way=vec2(0,1); float fine=0.;
    for(int m=-1;m<2&&!hit;m++){
      float i=floor(gx)+float(m); vec4 q=cell(vec2(i,float(r)*3.+11.)); vec2 at=vec2((i+.5+.45*(q.x-.5)-float(r)*.37-.5)*sx,-.27+.46*(q.y-.5)-.26*step(float(r),.5)); at.x+=.035*sin(uT*(.7+q.z)+i*1.7+at.x)+.02*sin(uT*2.1+i); vec2 C=vec2(at.x*k,HOR+at.y*k); float R=(.34+.14*q.z)*k, amb=exp(-length(C-L)*1.7);
      vec3 n=normalize(vec3((L-C)*1.05+vec2(q.w-.5,q.z-.4)*.18,1.)); vec2 g=(p-C)/R; // looking at the light
      vec3 X=normalize(cross(vec3(0,1,0),n)),Y=cross(n,X); float w=-(n.x*g.x+n.y*g.y)/n.z; vec3 P=vec3(g,w); vec2 a=vec2(dot(P,X),dot(P,Y)); float rr=length(a),an=atan(a.y,a.x);
      float edge=max(.70+.30*petals(an,15.,q.w*6.),.62+.36*petals(an+.2+.1*sin(an*3.+q.z*9.),13.,q.y*9.)); edge*=.93+.12*N(vec2(an*2.5,i*3.+float(r)));
      vec3 sunny=gold*(.42+.58*sat(n.z*.7+.4))+dome*.55+lamp*(amb*1.15+.03)*vec3(1.,.86,.8);
      if(rr<edge){ hit=true; float core=ss(.44,.38,rr+.03*N(a*14.)); float pt=petals(an,15.,q.w*6.);
        c=mix(vec3(.93,.40,.02),vec3(1.05,.74,.05),ss(.40,.85,rr))*(.72+.36*pt); c=mix(c,vec3(1.1,.92,.30),ss(.75,1.,pt)*ss(.55,.9,rr)*.55); 
        vec3 seed=mix(vec3(.20,.085,.025),vec3(.42,.20,.04),ss(.18,.30,rr)*(.5+.5*N(a*21.))); seed=mix(seed,vec3(.23,.24,.05),ss(.13,.05,rr)); c=mix(c,seed*(.8+.5*sat(dot(normalize(L-C+1e-3),a/(rr+.01)))),core);
        c*=sunny*(1.-.3*ss(.52,.40,rr)*(1.-core)); vec2 rad=a.x*X.xy+a.y*Y.xy; way=mix(rad/(rr+.01),vec2(-rad.y,rad.x)/(rr+.01),core*.85); fine=clamp(.30*k+.12,.0,.62);
      } else { // stalk and two leaves
        vec2 l=p-C; float bend=.10*k*sin(l.y/k*2.+q.x*6.); if(l.y<0.&&abs(l.x+bend*sat(-l.y/k))<.028*k){ hit=true; c=vec3(.20,.34,.06)*(sunny*.8); way=vec2(bend*.3,1.); fine=.2; }
        for(int v=0;v<2&&!hit;v++){ float sd=float(v)*2.-1.; vec2 j=l-vec2(sd*.20,-.50-.16*float(v)-.12*q.w)*k; j=rot(sd*(.5+.5*q.z))*j/k; j.x*=sd; float lw=.155*sqrt(sat(1.-abs(j.x/.27)))*(1.+.25*j.x/.27*-1.); if(abs(j.x)<.27&&abs(j.y)<lw){ hit=true; float rib=ss(.0,.02,abs(j.y)); c=mix(vec3(.10,.24,.045),vec3(.26,.42,.09),sat(.5+j.y*5.+.5*(q.y-.5)))*mix(1.35,1.,rib)*sunny*.85; way=rot(-sd*(.5+.5*q.z))*vec2(1,sd*j.y*2.); fine=.15*k; } }
      }
    }
    if(hit){ float a=1.-exp(-max(z-1.5,0.)*.045); o.c=mix(c,mix(s,dome,.5),a*.8); o.way=way; o.fine=fine; o.vary=.75; break; }
  }
  if(night>.01){ float d=b/.075; o.c+=lamp*(.55*exp(-b*5.)+.12*exp(-b*1.6)); if(d<1.){ o.c=mix(o.c,vec3(5.,3.2,1.2),night*ss(1.,.7,d)); o.fine=.8; } }
}`,
};
