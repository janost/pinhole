// The village green. One signed distance field, lit twice: once under the storm (day 0) and once on the
// sunny afternoon that goes on inside the raindrops (day 1). Metres, y up, the far wicket is towards -z.

export const CHURCH = [-21, 0, -84];          // the foot of the tower
export const CHURCH_TURN = -.72;              // radians; the nave runs away to the left
export const BELL = [-21, 13.6, -84];
export const SUN_A = norm([-.055, .27, .965]); // low and behind you, which is where the sun has to be for a rainbow
export const SUN_B = norm([.62, .86, .42]);
export const EYE = [0, 1.55, 0];
export const EYE_B = [.62, 1.95, .55];        // behind the batsman's stumps
export const WICKET_Z = -5;                   // batsman's stumps
export const WICKET_FAR = -23;
export function norm(v) { const l = Math.hypot(...v); return v.map(x => x / l); }

const v3 = a => `vec3(${a.map(x => x.toFixed(5)).join(',')})`;

export const COMMON = `
#define PI 3.14159265
uniform sampler3D tNoise;
const vec3 SUN_A=${v3(SUN_A)}, SUN_B=${v3(SUN_B)}, CHURCH=${v3(CHURCH)};
const float PANO_K=7.;
float sat(float x){ return clamp(x,0.,1.); }
vec2 vn2(vec3 p){ vec3 i=floor(p), f=p-i; f=f*f*(3.-2.*f); return texture(tNoise,(i+f+.5)/32.).rg; }
float vn(vec3 p){ return vn2(p).r; }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec3(7.1,3.3,5.7); a*=.5; } return s; }
float hash(float n){ return fract(sin(n*127.1)*43758.5453); }
vec2 hash2(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
// Panoramas are stretched so that the horizon, where everything happens, gets most of the pixels.
vec2 panoUV(vec3 d){ return vec2(atan(d.x,-d.z)/(2.*PI)+.5, .5+.5*asinh(PANO_K*asin(clamp(d.y,-1.,1.)))/asinh(PANO_K*PI*.5)); }
vec3 panoDir(vec2 uv){ float a=(uv.x-.5)*2.*PI, e=sinh((uv.y*2.-1.)*asinh(PANO_K*PI*.5))/PANO_K; return vec3(sin(a)*cos(e),sin(e),-cos(a)*cos(e)); }
`;

const SDF = `
#ifndef SWING
#define SWING 0.
#endif
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float box(vec3 p,vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }
float gable(vec3 p,float w,float h,float l){ // ridge along z, eaves at y=0
  vec2 n=normalize(vec2(h,w)); return max(max(dot(vec2(abs(p.x),p.y),n)-w*n.x,-p.y),abs(p.z)-l); }
vec2 mn(vec2 a,vec2 b){ return a.x<b.x?a:b; }

// 2 stone, 3 slate, 9 gilt, 10 bronze, 11 dark inside
vec2 mapChurch(vec3 p){
  vec3 c=p-CHURCH; c.xz=rot(${CHURCH_TURN.toFixed(3)})*c.xz;
  float bound=box(c-vec3(0,16,-10),vec3(8,17,20));
  if(bound>6.) return vec2(bound,2.);
  vec3 t=c; vec2 r;
  float tw=box(t-vec3(0,8.6,0),vec3(3.,8.6,3.));
  float cor=box(vec3(abs(t.x)-3.05,t.y-6.,abs(t.z)-3.05),vec3(.55,6.5,.55));
  cor=max(cor,(t.y-12.2)+max(abs(abs(t.x)-3.05),abs(abs(t.z)-3.05))*1.2);
  tw=min(tw,cor);
  tw=min(tw,box(t-vec3(0,10.5,0),vec3(3.16,.14,3.16)));
  tw=min(tw,box(t-vec3(0,5.3,0),vec3(3.14,.12,3.14)));
  tw=min(tw,box(t-vec3(0,16.5,0),vec3(3.25,.16,3.25)));
  tw=min(tw,box(t-vec3(0,.4,0),vec3(3.3,.5,3.3)));
  // battlements
  vec3 b=t-vec3(0,17.5,0); float ring=max(box(b,vec3(3.25,.75,3.25)),-box(b-vec3(0,.2,0),vec3(2.85,1.2,2.85)));
  float cut=max(b.x*b.x>b.z*b.z?abs(mod(b.z+.65,1.3)-.65)-.32:abs(mod(b.x+.65,1.3)-.65)-.32,-b.y);
  tw=min(tw,max(ring,-max(cut,-b.y-.02)));
  // the bell chamber is open on all four sides
  vec3 o=t-vec3(0,13.,0); if(abs(o.z)<abs(o.x)) o.xz=o.zx;
  float ow=abs(o.x)-1.05; float arch=max(ow,abs(o.y)-1.6); arch=min(arch,max(length(vec2(abs(o.x)+.75,o.y-1.6))-1.8,-(o.y-1.3)));
  tw=max(tw,-arch);
  tw=max(tw,-box(t-vec3(0,13.4,0),vec3(2.5,2.7,2.5)));
  // lancet and door
  vec3 w=t-vec3(0,7.8,3.); float lan=max(abs(w.x)-.38,abs(w.y)-1.1); lan=min(lan,max(length(vec2(abs(w.x)+.3,w.y-1.1))-.68,-(w.y-.9)));
  tw=max(tw,-max(lan,abs(w.z)-.35));
  vec3 dr=t-vec3(0,1.2,3.1); float door=max(abs(dr.x)-.85,abs(dr.y)-1.3); door=min(door,max(length(vec2(abs(dr.x)+.55,dr.y-1.3))-1.4,-(dr.y-1.1)));
  tw=max(tw,-max(door,abs(dr.z)-.6));
  // nave and chancel
  vec3 n=t-vec3(0,0,-13.); float nv=box(n-vec3(0,2.6,0),vec3(4.2,2.6,10.5));
  vec3 q=n; q.z=mod(q.z+2.1,4.2)-2.1; float nb=max(box(vec3(abs(q.x)-4.5,q.y-2.,abs(q.z)-2.1),vec3(.45,2.,.3)),abs(n.z)-10.8);
  vec3 lw=vec3(q.x,q.y-2.9,q.z); float win=max(abs(lw.z)-.5,abs(lw.y)-1.); win=min(win,max(length(vec2(abs(lw.z)+.4,lw.y-1.))-.9,-(lw.y-1.)));
  nv=max(nv,-max(win,3.95-abs(lw.x))); nv=min(nv,nb);
  r=vec2(min(tw,nv),2.);
  r=mn(r,vec2(gable(n-vec3(0,5.2,0),4.6,4.6,10.7),3.));
  // spire: an octagon
  vec3 s=t-vec3(0,17.2,0); s.xz=abs(s.xz); float oc=max(max(s.x,s.z),(s.x+s.z)*.7071); float spd=(oc-2.45*(1.-s.y/13.5))*.983;
  r=mn(r,vec2(max(spd,-s.y),3.));
  // cock, on a stick
  vec3 v=t-vec3(0,31.1,0); r=mn(r,vec2(min(length(vec2(length(v.xz),max(abs(v.y)-.7,0.)))-.035,box(v-vec3(.1,.75,0),vec3(.42,.2-.25*abs(v.x),.03))),9.));
  // clock
  vec3 k=t-vec3(0,9.9-.35,3.02); r=mn(r,vec2(max(length(k.xy)-.95,abs(k.z)-.06),9.5));
  // bell
  vec3 be=t-vec3(0,14.6,0); be.yz=rot(SWING)*be.yz; be.y+=1.; float by=be.y, rr=length(be.xz);
  float prof=mix(.36,.52,smoothstep(.7,-.35,by))+.26*smoothstep(-.15,-.75,by);
  float bl=max(abs(by)-.72,rr-prof); bl=max(bl*.7,-(max(rr-prof+.09,by-.6)));
  bl=min(bl,length(be+vec3(0,.72,0))-.15);
  r=mn(r,vec2(bl,10.));
  r=mn(r,vec2(box(be-vec3(0,1.,0),vec3(2.6,.14,.16)),5.));
  return r;
}
vec3 stone(vec3 p,vec3 n){
  vec3 c=p-CHURCH; c.xz=rot(${CHURCH_TURN.toFixed(3)})*c.xz;
  float u=abs(n.y)>.7?c.x:(abs(dot(n.xz,vec2(-sin(${CHURCH_TURN.toFixed(3)}),cos(${CHURCH_TURN.toFixed(3)}))))>.7?c.x:c.z);
  float row=floor(c.y/.36), x=u/.72+hash(row)*7.; vec2 f=vec2(fract(x),fract(c.y/.36));
  float joint=smoothstep(0.,.07,min(f.x,1.-f.x)*2.)*smoothstep(0.,.1,min(f.y,1.-f.y));
  float h=hash(floor(x)+row*31.);
  vec3 a=mix(vec3(.30,.25,.18),vec3(.43,.38,.29),h)*mix(.50,1.,joint);
  a*=.50+.40*vn(p*6.)+.38*vn(p*19.)+.34*vn(p*53.); a*=mix(1.,.72,smoothstep(.55,.95,vn(p*11.)*.6+vn(p*29.)*.4));  // tooling and pits
  a*=mix(.55,1.12,smoothstep(.25,.7,fbm(p*vec3(.7,.22,.7))));       // streaks where the gutters drip
  a=mix(a,vec3(.46,.34,.10),.45*smoothstep(.62,.80,vn(p*2.1)*.7+vn(p*11.)*.3));      // lichen
  return a;
}
`;

const FIELD = `
// 1 leaves, 4 white paint, 5 black, 6 bark, 7 red tile, 8 whitewash, 12 hedge
vec2 tree(vec3 p,float h,float s){
  float d=length(vec3(p.x,p.y-h*.62,p.z))-h*.56; if(d>4.) return vec2(d,1.);
  float tr=length(p.xz+.25*sin(p.y*.6+s*9.))-mix(.62,.28,sat(p.y/(h*.6)))-.5*exp(-p.y*2.); tr=max(tr,p.y-h*.7);
  float c=1e9; for(int i=0;i<7;i++){ float f=float(i), a=f*2.4+s*20., r=h*(.20+.10*hash(f+s*7.))*step(.5,f); float y=h*(.40+.085*f+.06*hash(f*3.+s)); if(i==0){ y=h*.62; }
    float R=h*(.25-.018*f+.05*hash(f+s*3.)); if(i==0) R=h*.30;
    vec3 q=p-vec3(cos(a)*r,y,sin(a)*r); q.y*=1.25; c=smin(c,length(q)-R,.9); }
  vec3 w=p+s*50.;
  c+=(.5-vn(w*.55))*2.4+(.5-vn(w*1.5))*1.3+(.5-vn(w*3.7))*.55;
  return mn(vec2(c*.62,1.),vec2(tr,6.));
}
vec2 ringOfTrees(vec3 p,float n,float R,float spread,float H,float seed){
  float a=atan(p.x,-p.z), id=floor(a/(2.*PI)*n+.5); vec2 r=vec2(1e9,1.);
  float h1=hash(id+seed), h2=hash(id*1.7+seed+3.), h3=hash(id*2.3+seed+9.);
  float ca=(id+(h3-.5)*.16)/n*2.*PI, cr=R+spread*(h1-.5);
  float gap=min(min(abs(ca+.245)-.115,abs(ca-.40)-.17),2.); float back=abs(abs(ca)-PI);
  float H2=H*(.75+.45*h2)*mix(.42,1.,smoothstep(.25,.75,back));
  vec3 c=vec3(sin(ca)*cr,0,-cos(ca)*cr);
  float safe=max(R*PI/n-abs((a-id/n*2.*PI))*R,0.)+1.2; // distance to the next slice, so no step jumps a tree
  if(gap<0.&&seed<5.) return vec2(safe,1.);
  r=tree(p-c,H2,h1); r.x=min(r.x,safe+3.); return r;
}
vec2 pavilion(vec3 p){
  p-=vec3(25,0,-60); p.xz=rot(-.40)*p.xz; float bd=box(p-vec3(0,4,0),vec3(11,5,6)); if(bd>4.) return vec2(bd,4.);
  vec2 r=vec2(box(p-vec3(0,2.1,-1.5),vec3(9.,1.9,3.)),4.);
  vec3 q=p; q.x=mod(q.x+1.5,3.)-1.5;
  vec2 dk=vec2(box(p-vec3(0,.22,2.6),vec3(9.3,.22,1.6)),5.5);
  float win=box(vec3(q.x,p.y-2.3,p.z-1.5),vec3(.85,.85,.12)); r.x=max(r.x,-win);
  float bar=max(min(abs(q.x),abs(p.y-2.3))-.05,box(vec3(q.x,p.y-2.3,p.z-1.42),vec3(.9,.9,.03))); r.x=min(r.x,bar);
  float po=max(box(vec3(abs(q.x-0.)-1.5,p.y-2.,p.z-4.),vec3(.08,2.,.08)),abs(p.x)-9.2); r.x=min(r.x,po);
  float rail=max(box(vec3(mod(p.x,.4)-.2,p.y-.95,p.z-4.),vec3(.035,.5,.03)),abs(p.x)-9.); rail=min(rail,box(p-vec3(0,1.45,4.),vec3(9.,.05,.06))); rail=max(rail,1.4-abs(p.x)); r.x=min(r.x,rail);
  float va=box(vec3(p.x,p.y-3.95-(-p.z+2.7)*.22,p.z-2.7),vec3(9.6,.09,1.75)); r=mn(r,vec2(va*.95,7.));
  vec2 nn=normalize(vec2(.62,1.)); vec3 s=p-vec3(0,4.,-1.5); float hip=max(dot(vec2(abs(s.z),s.y),nn)-3.5*nn.x,dot(vec2(abs(s.x),s.y),nn)-9.5*nn.x); r=mn(r,vec2(max(hip,-s.y),7.));
  vec3 g=p-vec3(0,4.3,1.6); float ga=gable(g,2.5,2.,1.2); r=mn(r,vec2(ga,7.)); r=mn(r,vec2(gable(g+vec3(0,.12,-.06),2.4,1.9,1.2),4.));
  r=mn(r,vec2(max(length(g.xy-vec2(0,.75))-.5,abs(g.z-1.3)-.05),9.5));
  float tur=box(p-vec3(0,6.6,-1.5),vec3(.7,.7,.7)); r=mn(r,vec2(tur,4.)); vec3 tt=p-vec3(0,7.3,-1.5); r=mn(r,vec2(max((max(abs(tt.x),abs(tt.z))-.95*(1.-tt.y/1.2))*.75,-tt.y),7.));
  r=mn(r,vec2(length(vec2(length(tt.xz),max(tt.y-3.,0.)))-.03,4.));
  return mn(r,dk);
}
vec2 bits(vec3 p){ // scoreboard, cottages, hedge, bench
  vec3 s=p-vec3(8.5,0,-63); vec2 r=vec2(1e9,5.); float bs=box(s-vec3(0,2.5,0),vec3(3.6,2.7,1.));
  if(bs>3.) r=vec2(bs,5.); else { r=vec2(box(s-vec3(0,2.6,.1),vec3(2.9,1.65,.7)),5.); r=mn(r,vec2(box(s-vec3(0,2.6,0),vec3(3.12,1.87,.7)),4.)); r=mn(r,vec2(gable(s-vec3(0,4.4,0),3.4,.9,1.),7.)); r=mn(r,vec2(box(vec3(abs(s.x)-2.6,s.y-.5,s.z),vec3(.12,.6,.12)),5.)); }
  for(int i=0;i<3;i++){ float f=float(i); vec3 c=p-(i==0?vec3(-58,0,-74):i==1?vec3(-71,0,-60):vec3(63,0,-82)); c.xz=rot(.6+f*.9)*c.xz; float b=box(c-vec3(0,3.6,0),vec3(6,4.5,4)); if(b>4.) r=mn(r,vec2(b,8.)); else {
    vec2 h=vec2(box(c-vec3(0,2.,0),vec3(5,2.2,3.)),8.); vec3 q=c; q.x=abs(abs(c.x)-2.6); h.x=max(h.x,-box(vec3(q.x,c.y-2.4,abs(c.z)-3.),vec3(.5,.6,.15)));
    vec3 g=c; g.xz=g.zx; h=mn(h,vec2(gable(g-vec3(0,4.1,0),3.7,3.4,5.3),i==1?7.:3.)); h=mn(h,vec2(box(c-vec3(3.9,6.7,0),vec3(.5,1.5,.45)),2.5)); r=mn(r,h); } }
  float a=atan(p.x,-p.z), R=length(p.xz); float hd=max(abs(R-76.)-.9,p.y-1.5); hd+=(.5-vn(p*1.6))*.8+(.5-vn(p*4.))*.3; float gap=min(abs(a+.27)-.14,1.); hd=max(hd,-gap*76.); hd=max(hd,-(abs(a-.40)-.18)*76.);
  return mn(r,vec2(hd*.7,12.));
}
vec2 crowd(vec3 p);
vec2 mapWorld(vec3 p,bool church){
  vec2 r=bits(p); if(CROWD==1) r=mn(r,crowd(p)); r=mn(r,pavilion(p));
  if(p.y<30.){ r=mn(r,ringOfTrees(p,19.,93.,15.,17.,1.)); r=mn(r,ringOfTrees(p,27.,122.,14.,24.,11.)); }
  if(church) r=mn(r,mapChurch(p));
  r.x=min(r.x,p.y>30.&&!church?p.y-29.:1e9);
  return r;
}
vec3 nWorld(vec3 p,float e,bool ch){ vec2 k=vec2(1,-1); return normalize(k.xyy*mapWorld(p+k.xyy*e,ch).x+k.yyx*mapWorld(p+k.yyx*e,ch).x+k.yxy*mapWorld(p+k.yxy*e,ch).x+k.xxx*mapWorld(p+k.xxx*e,ch).x); }
vec2 crowd(vec3 p){ // two rows on the grass, some of them in deckchairs
  vec2 c=p.xz-vec2(0,-14.); float R=length(c); if(abs(R-48.6)>3.2||p.y>3.) return vec2(max(max(abs(R-48.6)-2.6,p.y-2.4),.4),13.); vec2 r=vec2(1e9,13.);
  for(int k=0;k<2;k++){ float RR=47.6+1.9*float(k), n=300./(1.6+.3*float(k)), a=atan(c.x,-c.y), id=floor(a/(2.*PI)*n+.5); vec2 h=hash2(vec2(id,float(k)+3.)); if(h.x<.30){ r.x=min(r.x,.8); continue; }
    float ca=(id+(h.y-.5)*.3)/n*2.*PI; vec2 o=vec2(sin(ca),-cos(ca)); vec3 q=p-vec3(o.x*RR,0.,o.y*RR-14.); vec2 t=vec2(-o.y,o.x); vec3 l=vec3(dot(q.xz,t),q.y,dot(q.xz,-o));
    float sit=step(h.y,.6)*float(1-k), H=mix(1.32,.88,sit)+.12*hash(id+7.); float ts=length(vec3(l.x,max(max(l.y-H+.12,0.),max(H-.50-l.y,0.)),l.z*1.5))-.185; float lg=length(vec3(abs(l.x)-.07,max(l.y-H+.5,0.),l.z-.0))-mix(.105,.13+.10*step(h.x,.62)*step(.45,h.x)*sat(1.-l.y),1.-sit); lg=sit>.5?box(l-vec3(0,.40,.24),vec3(.13,.06,.26))-.05:lg;
    float hd=length((l-vec3(0,H+.25,.03))*vec3(1.1,.9,1.))-.115; float hat=max(length(l.xz)-.20,abs(l.y-H-.30)-.018); r=mn(r,vec2(ts,13.+h.x)); r=mn(r,vec2(lg,13.+fract(h.x*7.3))); r=mn(r,vec2(hd,14.5)); if(h.x>.62) r=mn(r,vec2(min(hat,max(length(l-vec3(0,H+.30,0))-.13,H+.29-l.y)),15.+h.y)); r.x=min(r.x,.6); }
  return r; }
float shWorld(vec3 p,vec3 l,bool ch){ float t=.3,s=1.; for(int i=0;i<46;i++){ float d=mapWorld(p+l*t,ch).x; s=min(s,.5+12.*d/t); if(s<=0.) break; t+=clamp(d,.25,9.); if(t>170.||p.y+l.y*t>34.) break; } s=sat(s); return s*s*(3.-2.*s); }
`;

const SKY = `
vec3 skyStorm(vec3 d,vec3 ro){
  float up=max(d.y,0.); vec2 h=normalize(d.xz+1e-5); float toSun=dot(h,normalize(SUN_A.xz));
  vec2 pl=d.xz/(up+.16)*1.15; vec3 q=vec3(pl,0.)+vec3(3.7,1.3,.5);
  vec2 wp=vec2(fbm(q*.8),fbm(q*.8+9.1)); q.xy+=(wp-.5)*1.7;
  float f=fbm(q), f2=fbm(q+vec3(SUN_A.xz*.16,0.));
  float rdg=1.-abs(2.*vn(q*1.7+4.)-1.); f=mix(f,rdg*.6+.15,.25);
  float relief=sat((f-f2)*5.+.42);
  vec3 slate=mix(vec3(.022,.032,.047),vec3(.092,.120,.155),smoothstep(.28,.72,f));
  vec3 c=slate*mix(.8,1.25,relief);
  c+=vec3(.30,.155,.075)*pow(relief,2.4)*smoothstep(.95,.1,up)*(.30+.45*sat(toSun)); // the low sun catches the undersides
  // far off, under the cloud, it is raining on somebody else
  float a=atan(d.x,-d.z); float shaft=fbm(vec3(a*7.+up*1.5,up*.7,2.)); float band=exp(-up*9.);
  c=mix(c,mix(vec3(.085,.115,.145),vec3(.19,.225,.25),shaft),band*.85);
  // the gap the sun is coming through
  float edge=.33+.13*(fbm(vec3(a*3.,1.,7.))-.5)+.10*(f-.5); float gap=smoothstep(edge+.03,edge-.05,d.y)*smoothstep(-.25,.75,toSun);
  vec3 gold=mix(vec3(1.55,.66,.17),vec3(.66,.50,.36),smoothstep(0.,.34,up)); gold*=.40+.75*pow(sat(toSun),5.); float wisps=fbm(vec3(a*4.,up*26.,3.)); gold*=mix(1.15,.62,smoothstep(.45,.7,wisps));
  c=mix(c,gold,gap); c+=vec3(1.3,.68,.28)*exp(-abs(d.y-edge)*30.)*smoothstep(.1,.95,toSun)*(.4+.9*relief);
  float s=dot(d,SUN_A); c+=vec3(1.,.56,.24)*(.7*pow(sat(s),30.)+2.*pow(sat(s),400.))+vec3(90.,62.,34.)*smoothstep(.99990,.99996,s);
  return c;
}
vec3 skyFair(vec3 d){
  float up=max(d.y,0.); vec3 c=mix(vec3(.36,.60,.90),vec3(.045,.155,.50),pow(up,.5)); c=mix(c,vec3(.62,.76,.90),exp(-up*13.)*.8);
  vec2 pl=d.xz/(up+.20)*2.9; vec3 q=vec3(pl,4.); vec2 l=normalize(SUN_B.xz)*.20;
  float big=vn(vec3(pl*.42,9.)); float f=0.,g=0.,a=.5; vec3 u=q; for(int i=0;i<5;i++){ f+=a*(1.-abs(2.*vn(u)-1.)); g+=a*(1.-abs(2.*vn(u+vec3(l,0.)*exp2(float(i))*.6)-1.)); u=u*2.07+3.1; a*=.5; }
  float th=mix(.80,.50,smoothstep(.30,.72,big)); float dn=smoothstep(th,th+.13,f); float lit=sat(.55+(f-g)*2.6-(f-th)*.5);
  vec3 cl=mix(vec3(.42,.50,.63),vec3(1.12,1.09,1.02),lit); c=mix(c,cl,dn*smoothstep(.01,.10,up)*.97);
  float s=dot(d,SUN_B); c+=vec3(1.,.9,.7)*(.25*pow(sat(s),20.)+1.5*pow(sat(s),400.))+vec3(60.)*smoothstep(.9998,.99995,s);
  return c;
}
// Hills, flat, one behind the other.
vec3 hills(vec3 d,vec3 sky,int day){
  float a=atan(d.x,-d.z); vec2 cs=normalize(d.xz); vec3 c=sky;
  for(int i=0;i<3;i++){ float f=float(i); float h=(.085-.022*f)*(.55+.9*vn(vec3(cs*(2.6+f*1.3)+f*9.,f)))*(.8+.4*vn(vec3(cs*9.,f+3.))); h+=.0025*vn(vec3(a*160.,f,1.))*f;
    float m=smoothstep(h+.0012,h-.0012,d.y); float fld=vn(vec3(floor(a*(26.+f*14.)+3.*vn(vec3(a*8.,d.y*60.,f))),floor(d.y*(120.+f*50.)),f));
    vec3 g=mix(vec3(.06,.10,.03),vec3(.16,.15,.05),fld); g*=.75+.5*vn(vec3(a*220.,d.y*500.,2.));
    vec3 lit=day==0?g*vec3(3.2,2.2,1.2)*(.45+.55*sat(.5-cos(a)*-.5))+.02:g*vec3(3.6,3.5,3.1)+vec3(.02,.03,.05);
    vec3 hz=day==0?vec3(.12,.15,.18):vec3(.62,.77,.93); c=mix(c,mix(lit,hz,.84-.20*f),m); }
  return c;
}
`;

const GROUND = `
uniform sampler2D tGround;
vec2 gUV(vec2 xz){ return xz/240.+.5; }
// Mown both ways, so it stripes. day 0 is soaked.
vec3 turf(vec2 x,float dist,out float worn){
  float fade=exp(-dist*.035), far=exp(-dist*.010);
  float st=sin(x.x*PI/2.35+.6)*.5+.5; st=smoothstep(.5-.12-dist*.004,.5+.12+dist*.004,st);
  float R=length(x-vec2(0,-14.)); float inside=smoothstep(46.5,46.,R);
  float n1=vn(vec3(x*.35,1.)), n2=vn(vec3(x*2.3,2.)), n3=vn(vec3(x*vec2(26.,9.),3.)), n4=vn(vec3(x*vec2(70.,24.),4.));
  vec3 g=mix(vec3(.060,.125,.022),vec3(.105,.185,.036),mix(.5,st,inside*.9*mix(.75,1.,far)));
  g=mix(g,vec3(.10,.145,.045),(1.-inside)*.8); g*=.82+.36*n1; g*=1.+(n2-.5)*.35*far+(n3-.5)*.85*fade+(n4-.5)*.8*fade*fade;
  g=mix(g,vec3(.17,.155,.055),.25*smoothstep(.55,.8,n1));
  // the square, and the strip it was all happening on
  vec2 p=x-vec2(0,-14.); float sq=smoothstep(.3,-.2,max(abs(p.x)-9.,abs(p.y)-12.5)); g=mix(g,g*vec3(1.15,1.08,.9)+.012,sq*.7);
  float e=(n2-.5)*.25; worn=smoothstep(.14,-.10,max(abs(p.x)-1.52,abs(p.y)-10.6)+e);
  vec3 clay=mix(vec3(.24,.185,.095),vec3(.33,.27,.15),n2*.6+n3*.4*fade+.2); float ends=smoothstep(3.6,1.,abs(abs(p.y)-8.6))*smoothstep(1.2,.2,abs(p.x)); clay=mix(clay,vec3(.20,.145,.085),ends*.8*smoothstep(.25,.6,n1*.5+n2*.6));
  clay*=1.+(n4-.5)*.35*fade; g=mix(g,clay,worn*.92);
  // creases
  vec2 q=vec2(abs(p.x),abs(p.y)); float w=.030+dist*.0009; float ln=0.;
  ln=max(ln,smoothstep(w,w*.5,abs(q.y-7.78))*step(q.x,1.83)); ln=max(ln,smoothstep(w,w*.5,abs(q.y-9.))*step(q.x,1.32)); ln=max(ln,smoothstep(w,w*.5,abs(q.x-1.32))*step(7.78,q.y)*step(q.y,10.2));
  g=mix(g,vec3(.78,.77,.72)*(.75+.35*n2),ln*.85);
  g=mix(g,vec3(.85),smoothstep(.10+dist*.001,.02,abs(R-45.5))*.8);
  return g;
}
`;

export const WORLD = SDF + FIELD + SKY + GROUND;
export { SDF as CHURCH_SDF, GROUND as TURF };

const LIT = `
vec3 leafy(vec3 p,float seed){ float a=vn(p*.8+seed), b=vn(p*3.1), e=vn(p*8.3); vec3 c=mix(vec3(.030,.062,.014),vec3(.095,.140,.026),a*.6+b*.4); c*=.45+1.1*e; return mix(c,vec3(.15,.115,.022),.35*smoothstep(.6,.85,vn(p*.23+seed*3.))); }
vec3 albedoOf(float m,vec3 p,vec3 n,inout float gloss){
  if(m<1.5) return leafy(p,floor(atan(p.x,-p.z)*3.02)); if(m<2.2) return stone(p,n); if(m<2.8) return vec3(.36,.16,.09)*(.8+.4*vn(p*4.));
  if(m<3.5){ gloss=.5; float r=fract(p.y/.24+.3*hash(floor(p.y/.24))); return mix(vec3(.12,.13,.15),vec3(.20,.20,.215),vn(p*vec3(3.,4.2,3.)))*mix(.7,1.,smoothstep(0.,.2,r)); }
  if(m<4.5){ float b=fract(p.y/.2); return vec3(.74,.73,.68)*mix(.72,1.,smoothstep(0.,.16,b))*(.88+.2*vn(p*vec3(1.,3.,1.))); }
  if(m<5.2) return vec3(.018,.02,.02); if(m<5.8) return vec3(.22,.16,.10); if(m<6.5) return vec3(.10,.075,.05)*(.6+.8*vn(p*vec3(5.,1.,5.)));
  if(m<7.5){ gloss=.35; float r=fract(p.y/.17); return mix(vec3(.36,.115,.055),vec3(.44,.19,.09),vn(p*vec3(5.,6.,5.)))*mix(.6,1.,smoothstep(0.,.3,r))*(.75+.5*vn(p*.6)); }
  if(m<8.5) return vec3(.70,.66,.55)*(.82+.25*vn(p*.9)); if(m<9.2) return vec3(.8,.55,.15); if(m<9.8) return vec3(.80,.77,.66);
  if(m<10.5){ gloss=.8; return vec3(.30,.19,.075); } if(m<12.5) return leafy(p*1.7,3.)*.85; if(m<14.2){ float h=fract(m); return mix(mix(vec3(.72,.70,.63),vec3(.10,.13,.24),step(.62,h)),mix(vec3(.62,.16,.12),vec3(.28,.45,.62),step(.86,h)),step(.74,h)); } if(m<14.8) return vec3(.55,.34,.24); return fract(m)<.4?vec3(.70,.60,.36):vec3(.80,.78,.72);
}
`;

/** Bakes one panorama tile. uDay picks the weather, uChurch is off when the church will be drawn live in front. */
export const PANO_FS = `
#define CROWD uDay
in vec2 uv; out vec4 o;
uniform vec3 uEye; uniform int uDay; uniform int uChurch; uniform int uLens; uniform mat3 uCam;
${COMMON}${WORLD}${LIT}
//LENS//
vec3 render(vec3 ro,vec3 rd){
  bool ch=uChurch==1; bool storm=uDay==0; vec3 L=storm?SUN_A:SUN_B;
  vec3 sunC=storm?vec3(4.3,2.45,1.0):vec3(3.1,2.85,2.3), hz=storm?vec3(.10,.125,.145):vec3(.50,.64,.80);
  vec3 sky=storm?skyStorm(rd,ro):skyFair(rd); sky=hills(rd,sky,uDay);
  float tg=rd.y<-1e-4?-ro.y/rd.y:1e9; float t=0.5; vec2 h=vec2(1.,0.); bool hit=false; float tm=min(tg,175.);
  if(length(ro.xz)<30.) t=max(t,(CROWD==1?26.:38.)/max(length(rd.xz),.2)); // nothing stands nearer than the pavilion
  for(int i=0;i<150;i++){ vec3 p=ro+rd*t; h=mapWorld(p,ch); if(h.x<.0012*t){ hit=true; break; } t+=h.x*.92; if(t>tm||(p.y>34.&&rd.y>0.)) break; }
  if(!hit&&tg>400.) return sky;
  vec3 p,n,a; float gl=0.,ao=1.,sh; float dist;
  if(hit&&t<tg){ p=ro+rd*t; dist=t; n=nWorld(p,.02+.0012*t,ch); a=albedoOf(h.y,p,n,gl);
    float k=0.; for(int i=1;i<5;i++){ float s=float(i)*.55; k+=max(s-mapWorld(p+n*s,ch).x*(h.y<1.5?1.5:1.),0.)/pow(1.7,float(i)); } ao=exp(-k*.75);
    bool leaf=h.y<1.5||(h.y>11.5&&h.y<12.5); if(leaf){ vec3 bp=p*5.1; n=normalize(n+1.5*(vec3(vn(bp),vn(bp+17.),vn(bp+31.))-.5)+.9*(vec3(vn(bp*2.3),vn(bp*2.3+17.),vn(bp*2.3+31.))-.5)); }
    sh=shWorld(p+n*.15,L,ch); float nl=dot(n,L); float df=leaf?sat(nl*.75+.25):sat(nl);
    vec3 amb=storm?mix(vec3(.045,.055,.045),vec3(.15,.195,.26),n.y*.5+.5):mix(vec3(.14,.20,.08),vec3(.30,.42,.66),n.y*.5+.5);
    vec3 c=a*(sunC*df*sh+amb*ao*1.25); if(leaf) c+=a*sunC*vec3(.75,1.,.3)*.35*sh*pow(sat(dot(rd,L)*.5+.5),3.)*ao;
    vec3 r=reflect(rd,n); float fr=pow(1.-sat(-dot(rd,n)),5.); if(storm&&!leaf) c+=(.04+.5*fr)*(gl+.35)*vec3(.5,.55,.6)*ao+sunC*gl*pow(sat(dot(r,L)),60.)*sh*.8;
    if(h.y>9.3&&h.y<9.8){ vec3 q=p; if(ch&&p.x<0.){ q=p-CHURCH; q.xz=rot(${CHURCH_TURN.toFixed(3)})*q.xz; q.y-=9.55; q.xy/=.95; } else { q=p-vec3(25,0,-60); q.xz=rot(-.40)*q.xz; q.y-=5.05; q.xy/=.5; } float R=length(q.xy), an=atan(q.x,q.y); float tick=step(.72,R)*step(R,.88)*step(abs(fract(an/(2.*PI)*12.+.5)-.5),.09); float hd=step(abs(dot(q.xy,vec2(cos(4.1),-sin(4.1)))),.05)*step(0.,dot(q.xy,vec2(sin(4.1),cos(4.1))))*step(R,.75)+step(abs(dot(q.xy,vec2(cos(5.3),-sin(5.3)))),.065)*step(0.,dot(q.xy,vec2(sin(5.3),cos(5.3))))*step(R,.5); c*=1.-.92*sat(tick+hd+step(.93,R)); }
    c=mix(hz,c,exp(-dist/(storm?330.:1400.))); return c; }
  if(tg>1e8) return sky;
  p=ro+rd*tg; dist=tg; float w; a=turf(p.xz,dist,w); n=vec3(0,1,0); vec2 gs=textureLod(tGround,gUV(p.xz),0.).rg; sh=storm?gs.r:gs.g; ao=1.;
  if(dist>40.){ float k=0.; for(int i=1;i<4;i++){ float s=float(i)*1.; k+=max(s-mapWorld(p+n*s,ch).x,0.)/pow(1.8,float(i)); } ao=exp(-k*.8); }
  vec3 c=a*(sunC*L.y*(storm?1.9:1.)*sh+(storm?vec3(.15,.195,.26):vec3(.30,.42,.66))*ao*1.3);
  c=mix(hz,c,exp(-dist/(storm?330.:1400.)));
  return dist>220.?mix(c,sky,smoothstep(220.,380.,dist)):c;
}
void main(){
  vec3 rd=panoDir(uv);
  if(uLens==1){ vec2 q=uv*2.-1.; if(length(q)>1.02){ o=vec4(0.); return; } rd=uCam*lensDir(q); }
  vec3 c=render(uEye,rd); o=vec4(max(c,0.),1.);
}`;

/** Sun shadows on the ground for both weathers, seen from above. R storm, G fair. */
export const SHADOW_FS = `
#define CROWD 0
in vec2 uv; out vec4 o; uniform vec3 uEye; uniform int uDay;
${COMMON}${WORLD}
void main(){ vec3 p=vec3((uv.x-.5)*240.,.05,(uv.y-.5)*240.); o=vec4(shWorld(p,SUN_A,true),shWorld(p,SUN_B,true),0.,1.); }`;
