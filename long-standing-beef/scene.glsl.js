/* The picture. scene(p, t) draws the frame at film time t; give every pixel its own t and
   you have cut the glass at an angle. */
const SCENE = `
uniform sampler2D uTr;
const float T0=${FILM.T0.toFixed(1)}, T1=${FILM.T1.toFixed(1)}, NF=${FILM.NF.toFixed(1)}, ROWS=${FILM.ROWS.toFixed(1)}, FPS=${FILM.FPS.toFixed(1)};
const float GY=${FILM.GROUND.toFixed(2)}, SEAT=${FILM.SEAT.toFixed(2)}, PI=3.14159265;

float gU; vec4 R2(float r, float du){ return texture(uTr, vec2(gU+du/NF,(r+.5)/ROWS)); }
vec4 R(float r){ return texture(uTr, vec2(gU,(r+.5)/ROWS)); }
vec3 S(float r,float g,float b){ return pow(vec3(r,g,b)/255., vec3(2.2)); }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float hash1(float n){ return fract(sin(n*127.1)*43758.5453); }
vec2 hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }

float gD, gPx; vec3 gC; bool gFlood=false; /* flood: no edges, and empty space takes the colour of whatever is nearest */
/* painter's order for colour, nearest for distance; each piece of glass gets a darker skin */
void put(float d, vec3 c, float e){
  if(gFlood){ if(d<=0.||d<gD) gC=c; }
  else gC = mix(gC, c*mix(vec3(.50,.46,.52), vec3(1), smoothstep(0., e, -d)), clamp(.5-d/gPx, 0., 1.));
  gD = min(gD, d);
}
/* paint on top of something already there: never changes the shape */
void ink(float d, vec3 c, float within){ if(gFlood){ if(d<=0.&&within<=0.) gC=c; } else gC = mix(gC, c, clamp(.5-d/gPx,0.,1.)*clamp(.5-within/gPx,0.,1.)); }
float cap(vec2 p, vec2 a, vec2 b, float ra, float rb){
  vec2 q=p-a, e=b-a; float h=clamp(dot(q,e)/(dot(e,e)+1e-6),0.,1.); return length(q-e*h)-mix(ra,rb,h);
}
float box(vec2 p, vec2 b, float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float ell(vec2 p, vec2 r){ float k=length(p/r); return (k-1.)*min(r.x,r.y); }

struct Look { vec3 coat, coat2, trouser, scarf, skin, hair, hat, band; };

void figure(vec2 p, float o, bool murray, Look L){
  vec4 A=R(o), B=R(o+1.); vec4 G=R(o+7.); float s=G.y, f=G.x, umb=G.z;
  float reachR = .62*s + .02 + umb*.3;
  float far = length(p-mix(B.xy,B.zw,.5))-reachR;
  if(far>.12){ gD=min(gD, far); return; }
  vec4 H=R(o+8.), K=R(o+9.);
  float kid=H.x, old=H.y, gone=H.z*.19*s, cross_=H.w, shut=K.x, hat=K.y, grey=K.z;
  vec4 af=R(o+2.), ab=R(o+3.), ff=R(o+4.), fb=R(o+5.), st=R(o+6.);
  vec2 ch=B.xy, hp=B.zw; float af_=abs(f), sg=f<0.?-1.:1.;
  float e=.011*min(1.,s*1.4);
  float lr=(murray?.046:.040)*s;
  /* far arm and leg */
  put(max(cap(p,hp,fb.xy,lr*1.15,lr),-9.)+gone, L.trouser*.72, e); put(cap(p,fb.xy,fb.zw,lr,lr*.85)+gone, L.trouser*.72, e);
  put(cap(p,fb.zw,fb.zw+vec2(f*.055*s,-.004*s),.030*s,.026*s)+gone, S(38.,30.,40.), e);
  put(cap(p,ch-vec2(0,.02*s),ab.xy,.042*s,.036*s)+gone, L.coat2, e); put(cap(p,ab.xy,ab.zw,.036*s,.033*s)+gone, L.coat2, e);
  put(length(p-ab.zw)-.034*s+gone, L.skin*.8, e);
  /* near leg */
  put(cap(p,hp,ff.xy,lr*1.15,lr)+gone, L.trouser, e); put(cap(p,ff.xy,ff.zw,lr,lr*.85)+gone, L.trouser, e);
  put(cap(p,ff.zw,ff.zw+vec2(f*.060*s,-.004*s),.032*s,.028*s)+gone, S(48.,36.,48.), e);
  /* coat */
  vec2 up=normalize(ch-hp+vec2(0,1e-5)), fw=vec2(up.y,-up.x)*f;
  float rh=(murray?mix(.135,.105,kid):mix(.092,.088,kid))*s, rc=(murray?.098:.082)*s;
  vec2 belly=hp+up*.05*s+fw*(murray?.026:.006)*s;
  float torso=min(cap(p,belly,ch,rh,rc), cap(p,hp-up*.02*s,ch,rh*.92,rc))+gone;
  float hc=dot(p-hp,up)/s;
  vec3 coat=mix(L.coat, S(250.,244.,230.), kid*smoothstep(-.12,.12,sin(hc*62.)*.5-.1));
  coat=mix(coat, L.coat*1.35, (1.-kid)*smoothstep(.0,.25,hc)*.35);
  put(torso, coat, e*1.3);
  for(int i=0;i<3;i++){ vec2 b=hp+up*(.03+.065*float(i))*s+fw*(murray?.085:.055)*s; ink(length(p-b)-.0105*s+kid*.02, S(255.,206.,84.), torso); }
  /* scarf */
  float sc=(1.-smoothstep(.9,1.,kid));
  if(sc>0.){ vec2 n=ch+up*.070*s;
    float fl=sin(gU*NF*.35+length(p-n)*18./s)*.018*s;
    put(cap(p,n-fw*.05*s,n-fw*.17*s-up*(.06*s)+up*fl,.024*s,.030*s)+gone+(1.-sc)*.05, L.scarf*.85, e);
    put(cap(p,n-fw*.055*s,n+fw*.055*s,.033*s,.033*s)+gone+(1.-sc)*.05, L.scarf, e); }
  /* head */
  float r=A.w; vec2 q=rot(A.z)*(p-A.xy)/r; q.x*=sg; float a=af_;
  float g=gone/r;
  float skull=min(length(q*vec2(1.03,.97))-1., length(q-vec2(.18*a,-.34))-.74);
  float k=r;
  vec3 hair=mix(L.hair, S(248.,246.,240.), grey);
  float eH=e/1.;
  /* back hair */
  if(murray) put((length(q-vec2(-.16,.10))-1.02)*k+gone+hat*.10*r*(1.-grey), hair, eH);
  else       put((length((q-vec2(-.22,.02))*vec2(1.,.92))-1.02)*k+gone, hair, eH);
  put(skull*k+gone, L.skin, eH*1.2);
  float hs=skull*k+gone;
  /* hairline */
  ink((dot(q-vec2(.12*a,.52),normalize(vec2(.62,-1.))))*k, hair, hs);
  ink((length((q-vec2(.55*a,-.30)))-.26)*k, mix(L.skin,S(235.,90.,70.),.45), hs);
  if(murray){ float bd=1.-grey; put((min(length(q-vec2(.30*a,-.72))-.62, length(q-vec2(-.25,-.45))-.55)+bd*.9)*k+gone, hair, eH); }
  /* ear, nose */
  put((length(q-vec2(-.18,-.06))-.21)*k+gone, L.skin*vec3(.92,.82,.8), eH*.8);
  if(murray) put((length(q-vec2(1.02*a,-.10))-.31)*k+gone, mix(L.skin,S(238.,96.,72.),.42), eH);
  else       put((cap(q,vec2(.86*a,.10),vec2(1.42*a,-.16),.14,.20))*k+gone, mix(L.skin,S(210.,90.,70.),.25), eH);
  if(!murray){ float bd=(1.-smoothstep(0.,1.,1.-kid)); put((cap(q,vec2(.42*a,-.42),vec2(1.12*a,-.36),.13,.17)+bd*.4)*k+gone, hair, eH*.8); }
  /* eye, brow, mouth */
  vec2 eye=vec2(.50*a,.17);
  ink((length((q-eye)*vec2(1.,mix(.82,5.,shut)))-.15)*k, S(24.,18.,30.), gone-.02);
  ink((length(q-eye-vec2(.05,.06))-.05+shut)*k, vec3(1), gone-.02);
  ink((cap(q,vec2(.26*a,.48+.16*cross_),vec2(.76*a,.50-.12*cross_),.075,.075))*k, hair*.45+S(40.,24.,24.)*.6*(1.-grey*.6), gone-.02);
  float mo=murray?-.44:-.62; ink((cap(q,vec2(.42*a,mo-.05*cross_+.03),vec2(.80*a,mo+.08-.16*cross_),.05,.05))*k, S(120.,28.,36.), gone-.02);
  /* hats: a flat cap and a bowler, both grown into */
  if(hat>0.){ float h1=(1.-hat)*.5;
    if(murray){
      put((ell(q-vec2(-.06,.62),vec2(1.10,.50))+h1)*k+gone, L.hat, eH);
      put((cap(q,vec2(.55*a,.52),vec2(1.35*a,.44),.12,.07)+h1)*k+gone, L.hat*.75, eH*.7);
    } else {
      float dome=max(length((q-vec2(-.04,.62))*vec2(1.,.86))-.86, -(q.y-.55));
      put((dome+h1)*k+gone, L.hat, eH);
      ink((abs(q.y-.68)-.10)*k, L.band, (dome+h1)*k+gone);
      put((cap(q,vec2(-1.02,.58),vec2(1.08,.52),.085,.085)+h1)*k+gone, L.hat*.8, eH*.7);
    } }
  /* the stick: a stick, then a sword, then an umbrella, then something to lean on */
  vec2 sa=st.xy, sb=st.zw; float sl=length(sb-sa);
  if(sl>.02){
    vec2 ax=(sb-sa)/sl, sd=vec2(-ax.y,ax.x)*sg;
    float w=clamp((sl-.02)*30.,0.,1.);
    if(umb>0.){ float rr=.215*umb*s; vec2 u=p-(sb-ax*rr*.72); vec2 l=vec2(dot(u,sd),dot(u,ax));
      float sector=atan(l.x,l.y+rr*.25);
      float scal=.035*rr*abs(sin(sector*5.))*2.;
      float d=max(length(l)-rr, -(l.y-scal));
      vec3 c=mix(L.coat*1.2, S(252.,246.,232.), smoothstep(-.1,.1,sin(sector*5.+1.57)));
      put(d, c, e); }
    vec3 wood=mix(S(196.,132.,62.),S(96.,48.,30.),old);
    if(G.w>0.){ vec2 u=p-(sa-ax*.0*s); vec2 l=vec2(dot(u,sd)+.040*s,-dot(u,ax)); float rr=.040*s;
      float d=l.y>0.?abs(length(l)-rr)-.0145*s:min(length(l-vec2(rr,0)),length(l+vec2(rr,0)))-.0145*s;
      put(d+(1.-G.w)*.03, wood, e*.7); }
    put(cap(p,sa,sb,.0165*s+.002,.0135*s+.002), wood, e*.7);
    ink(cap(p,mix(sa,sb,.93),sb,.03*s,.03*s), S(245.,235.,210.), cap(p,sa,sb,.0165*s,.0135*s));
  }
  /* near arm */
  put(cap(p,ch-vec2(0,.02*s),af.xy,.046*s,.040*s)+gone, L.coat*1.12, e); put(cap(p,af.xy,af.zw,.040*s,.036*s)+gone, L.coat*1.12, e);
  put(length(p-af.zw)-.040*s+gone, L.skin, e);
}

/* one half of a cheeseburger; m=-1 left, 1 right, w how much of the cut shows */
void half_(vec2 p, vec4 T, vec4 Q, float m){
  if(T.w<.02) return;
  vec2 q=rot(T.z)*(p-T.xy); 
  if(length(q)>.40){ gD=min(gD,length(q)-.26); return; }
  q/=vec2(Q.x,Q.y)*T.w*1.12; float k=min(Q.x,Q.y)*T.w*1.12*.9; float e=.007;
  float cut=-m*q.x-.012*step(Q.z,.01); /* negative on our side; no seam until he breaks it */
  #define HB(d) max(d,cut)*k
  float top=max(ell(q-vec2(0,.018),vec2(.128,.076)), -(q.y-.018));
  float bot=box(q-vec2(0,-.040),vec2(.118,.019),.014);
  float pat=box(q-vec2(0,-.014),vec2(.126,.0145),.012);
  float che=min(box(q-vec2(0,.004),vec2(.128,.0070),.004), max(abs(q.x-.055)*1.3+abs(q.y+.006)-.026, q.y-.004));
  che=min(che, max(abs(q.x+.070)*1.3+abs(q.y+.004)-.024, q.y-.004));
  float tom=box(q-vec2(0,.0125),vec2(.112,.0062),.005);
  float let=box(q-vec2(0,.0200+.0045*sin(q.x*95.)),vec2(.138,.0062),.005);
  put(HB(bot), S(226.,150.,62.), e); put(HB(pat), S(98.,44.,26.), e*.8); put(HB(che), S(255.,190.,20.), e*.4);
  put(HB(tom), S(222.,44.,30.), e*.4); put(HB(top), S(232.,152.,56.), e*1.3); put(HB(let), S(104.,184.,52.), e*.45);
  for(int i=0;i<6;i++){ float x=(float(i)-2.5)*.036; vec2 c=vec2(x,.018+.076*sqrt(max(0.,1.-x*x/.0164))*(.62+.16*mod(float(i),2.)));
    ink(HB(ell(rot(float(i)*1.3)*(q-c),vec2(.0095,.0055))), S(255.,240.,205.), HB(top)); }
}

/* Falling things live on a grid that falls with them, so each one is a straight thread in the glass. */
void fall(vec2 p, float t, float amt, int kind){
  if(amt<=0.) return;
  vec2 cs = kind==0?vec2(.215,.42): kind==1?vec2(.30,.42):vec2(.21,.235);
  float sp = kind==0?.95: kind==1?.20:.155, dr = kind==0?.10: kind==1?-.055:.030;
  vec2 g=p+vec2(dr*t, sp*t); if(kind>0) g.x+=.035*sin(t*(kind==1?1.5:.8)+p.y*2.);
  vec2 id=floor(g/cs), q=g-(id+.5)*cs, h=hash2(id+float(kind)*17.);
  float on=smoothstep(h.x*.75,h.x*.75+.25,amt)*smoothstep(.97,.90,length(p));
  vec2 c=(h.yx-.5)*cs*.45; q-=c; float d;
  if(kind==0){ d=cap(q,vec2(0,-.040),vec2(0,.040),.0125,.0125); d+=(1.-on)*.025; put(d, S(58.,126.,190.), .004); }
  else if(kind==1){ float a=t*(h.x*2.-1.)*2.+h.y*6.; vec2 l=rot(a)*q; float w=.6+.4*abs(sin(t*1.7+h.x*9.));
    d=max(length(l-vec2(0,.022*w))-.036, length(l+vec2(0,.022*w))-.036); d+=(1.-on)*.04;
    vec3 c1=h.x<.4?S(222.,92.,24.):h.x<.7?S(236.,164.,30.):S(176.,40.,30.); put(d, c1, .007); }
  else { d=length(q)-(.011+.008*h.y); d+=(1.-on)*.03; put(d, S(250.,252.,255.), .006); }
  vec2 b=cs*.5-abs(q+c); gD=min(gD, max(.006, min(b.x,b.y)+cs.x*.20));
}

float scene(vec2 p, float t){
  gU=(clamp(t,T0,T1)-T0)*FPS/NF+.5/NF; gD=.6; gC=vec3(.8);
  vec4 sky=R(23.), sea=R(24.), Q=R(22.);
  vec2 c0=vec2(0,-.10);
  /* stars: filigree */
  { vec2 q=p-c0; float a=atan(q.y,q.x)-atan(sky.y,sky.x); float n=8.; float i=floor(a/(2.*PI)*n); float am=(i+.5)*2.*PI/n; i=mod(i,n);
    float rr=.60+.25*hash1(i+3.); a=a-am+(0.); a-=(hash1(i+9.)-.5)*.22; vec2 l=length(q)*vec2(cos(a),sin(a))-vec2(rr,0);
    float v=min(rr*2.*PI*length((R2(23.,1.)-sky).xy)*FPS/(2.*PI)/.32,4.); l.y=max(abs(l.y)-.0135*(sqrt(1.+v*v)-1.),0.); float d=length(l)-.0135; put(d, mod(i,2.)<1.?S(52.,178.,182.):S(250.,250.,246.), .005); gD=min(gD,max(.01,min(d,.12))); }
  /* sun and moon, on opposite ends of the same stick */
  { vec2 u=p-c0-sky.xy*.735; float a=atan(u.y,u.x)+t*.5; put(length(u)-.082-.016*cos(a*9.)+sea.w*.11, S(255.,186.,32.), .012); ink(length(u)-.050+sea.w*.11, S(255.,214.,90.),-1.);
    vec2 m=p-c0+sky.xy*.735; float d=max(length(m)-.078, -(length(m-vec2(.038,.022))-.066)); put(d, S(236.,240.,250.), .010); }
  fall(p,t,sky.z,0); fall(p,t,sky.w,1); fall(p,t,sea.x,2);
  /* ground, laid down in strata */
  { float snowy=sea.y, y=p.y-GY; float hill=y+.004*sin(p.x*23.);
    put(hill, mix(S(74.,150.,72.), S(196.,132.,48.), sea.z*.75), .010);
    ink(y+.060, S(244.,226.,176.),-1.); ink(y+.085, S(206.,92.,60.),-1.); ink(y+.150, S(244.,226.,176.),-1.); ink(y+.166, S(48.,104.,120.),-1.); ink(y+.245, S(26.,52.,84.),-1.);
    put(max(y-.032*snowy-.006*snowy*sin(p.x*9.+1.), -(y+.045*snowy)), mix(gC,S(248.,250.,255.),step(.004,snowy)), .008*snowy); }
  /* bench */
  { vec2 q=vec2(abs(p.x),p.y); put(cap(q,vec2(.50,SEAT-.03),vec2(.545,GY),.018,.018), S(60.,42.,74.), .008);
    put(box(p-vec2(0,SEAT-.022),vec2(.66,.022),.014), S(112.,72.,118.), .009); ink(abs(p.y-SEAT+.021)-.003, S(60.,40.,74.), box(p-vec2(0,SEAT-.022),vec2(.66,.022),.014)); }
  /* what Murray left */
  if(Q.w>0.){ vec2 a=vec2(-.700,GY+.02), b=vec2(-.630,-.215); vec3 w=S(110.,52.,30.); vec2 ax=normalize(b-a); vec2 u=p-b; vec2 l=vec2(dot(u,vec2(ax.y,-ax.x))-.036,dot(u,ax));
    float d=l.y>0.?abs(length(l)-.036)-.0135:min(length(l-vec2(.036,0)),length(l+vec2(.036,0)))-.0135;
    float z=(1.-Q.w)*.03; put(min(d,cap(p,a,b,.0135,.015))+z, w, .007); }
  Look M=Look(S(206.,28.,44.),S(150.,18.,38.),S(84.,56.,60.),S(250.,190.,50.),S(248.,190.,156.),S(226.,104.,34.),S(120.,74.,52.),S(250.,190.,50.));
  Look D=Look(S(30.,84.,196.),S(20.,56.,146.),S(62.,70.,96.),S(120.,214.,206.),S(190.,122.,84.),S(34.,24.,34.),S(40.,44.,70.),S(120.,214.,206.));
  vec4 a=R(20.), b=R(21.);
  bool late=t>63.;
  if(!late){ figure(p,0.,true,M); figure(p,10.,false,D); }
  half_(p,a,Q,-1.); half_(p,b,Q,1.);
  if(late){ figure(p,0.,true,M); figure(p,10.,false,D); }
  return gD;
}
`;
