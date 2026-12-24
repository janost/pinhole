// Looking down on a pond. The fish come to the light, and the flowers open for it.
const N = 8, fish = Array.from({ length: N }, (_, n) => ({ x: Math.cos(n * 2.4) * 1.1, y: Math.sin(n * 2.4) * .9, a: n * 2.1, swim: n * 9 }));
const bent = p => { const k = 1.12 / (1 - .24 * p[1]); return [p[0] * k, p[1] * 1.3 * k]; };
const out = new Float32Array(N * 4);

export default {
  dusk: -.15, // the light goes out of the sky here
  sound: night => ({ sea: .05, drops: 1.6, wind: .04, crickets: .4 * night }),
  hand: [1, 6.5, .95, .4], body: [1.6, .13, .14, .05], first: [.1, .55],
  path: t => [Math.sin(t * .31 + .3) * 1.0, .12 + .68 * Math.cos(t * .22)],
  live(dt, at) {
    const [lx, ly] = bent(at);
    fish.forEach((f, n) => {
      let dx = lx - f.x, dy = ly - f.y; const d = Math.hypot(dx, dy) + 1e-4, near = Math.min(1, .3 / d), side = n % 2 ? 1 : -1;
      let vx = dx / d * (1 - near) - dy / d * side * near * 1.2, vy = dy / d * (1 - near) + dx / d * side * near * 1.2; // go there, then swim round it
      for (const o of fish) if (o !== f) { const ex = f.x - o.x, ey = f.y - o.y, e = ex * ex + ey * ey + .001; if (e < .07) { vx += ex * .025 / e; vy += ey * .025 / e; } }
      let turn = Math.atan2(vy, vx) - f.a; turn -= Math.PI * 2 * Math.round(turn / Math.PI / 2); f.a += Math.max(-2.6, Math.min(2.6, turn * 3)) * dt;
      const v = (.10 + .03 * (n % 3) + .34 * Math.min(1, Math.max(0, d - .3))) * (Math.abs(turn) > 1.8 ? .6 : 1); f.x += Math.cos(f.a) * v * dt; f.y += Math.sin(f.a) * v * dt; f.swim += dt * (3 + v * 16); out.set([f.x, f.y, f.a, f.swim], n * 4);
    });
    return { 'uFish[0]': out };
  },
  text: `
uniform vec4 uFish[${N}];
vec2 bent(vec2 p){ return p*vec2(1,1.3)*1.12/(1.-.24*p.y); }
// The leaf at w: x how far from its middle (1 at the edge, 9 when there is none), y its number, zw the place on it. dark: whether there is one a little
// higher up, whose shadow falls here.
vec4 leaf(vec2 w,out vec2 mid,out vec4 r,out bool dark){
  vec4 best=vec4(9,0,0,0); mid=vec2(0); r=vec4(0); dark=false; float top=-1.;
  for(int m=0;m<18;m++){ int l=m/9; float S=l==0?.37:.29; vec2 i=floor(w/S+float(l)*17.3)+vec2(m%3,(m/3)%3)-1.; vec4 q=cell(i+float(l)*53.); if(N(i*.30+float(l)*.35+uSeed)+.20*q.z<.74) continue;
    vec2 c=(i+.5+.55*(q.xy-.5)-float(l)*17.3)*S+.012*sin(uT*.5+q.xy*20.); float R=S*(.40+.26*q.w); if(length(w+vec2(.018,.045)-c)<R) dark=true; vec2 k=(w-c)/R; float d=length(k)*(1.+.035*sin(atan(k.y,k.x)*5.+q.z*30.)); if(d>1.) continue; vec2 e=rot(q.z*6.28+q.x*9.)*k; if(e.x>.06&&abs(e.y)<e.x*.30) continue;
    float o=q.y+float(l)*.4; if(o>top){ top=o; best=vec4(d,i.x+i.y*31.+float(l)*7.,k); mid=c; r=q; } }
  return best;
}
void picture(vec2 p,inout Paint o){
  vec2 L=uLight, w=bent(p), wl=bent(L), u=w-wl; float b=length(u), day=ss(-.42,.12,L.y), night=1.-day, e=sat(L.y);
  vec3 gold=mix(vec3(1.,.45,.22),vec3(1.,.93,.76),ss(.05,.7,e))*day*1.35, dome=mix(vec3(.30,.27,.52),vec3(.32,.46,.66),ss(.05,.7,e))*mix(.13,.75,day), lamp=vec3(1.,.55,.30)*night*2.4*exp(-b*1.5);
  // the water: the sky upside down, and the willows
  float ring=sin(b*34.-uT*3.4)*exp(-b*3.2); vec2 r=vec2(N(vec2(w.x*2.2,w.y*9.+uT*.35))-.5,N(vec2(w.x*3.+9.,w.y*7.-uT*.3))-.5)+ring*.35; float f=fbm(vec2(p.x*1.2+r.x*.10,p.y*1.5+r.y*.25)+uSeed+2.);
  vec3 sky=mix(mix(vec3(.85,.42,.36),vec3(.42,.34,.66),ss(-.7,.6,p.y+f-.5)),mix(vec3(.62,.62,.78),vec3(.20,.42,.66),ss(-.8,.7,p.y+f-.5)),ss(.05,.6,e)); sky=mix(sky,mix(vec3(.95,.70,.72),vec3(.92,.86,.88),e),ss(.5,.72,f)*.75); sky=mix(vec3(.035,.055,.16)*(.6+f),sky*.8,day);
  float wil=ss(.36,.66,N(vec2(p.x*2.6+r.x*.35,.3+p.y*.25))*.7+.35*N(vec2(p.x*13.+r.x,p.y*.8))+.16*p.y); vec3 green=mix(vec3(.025,.11,.09),vec3(.16,.27,.07),N(vec2(p.x*17.+r.x,p.y*1.2)))*(dome*1.6+gold*.55+.01);
  vec3 c=mix(sky,green,wil*.88); o.way=mix(vec2(1.,r.y*.9),vec2(.12+r.x,1.),wil*.75); o.vary=.95; o.fine=.04;
  c+=gold*(1.3*exp(-b*5.)+.30*exp(-b*1.8))*(.6+.8*r.x+.4); c+=lamp*(.45+1.2*ss(.0,.3,r.y+ring))*vec3(1.,.75,.7)*.8;
  // fish
  for(int n=0;n<${N};n++){ vec4 a=uFish[n]; vec2 q=w-a.xy; if(dot(q,q)>.16) continue; q=rot(-a.z)*q/(.25+.06*float(n%3)); q.x-=.0; float wag=sin(a.w-q.x*4.2)*.07*sat(.75-q.x); vec2 s=q+vec2(-.12,.22); s.y-=wag; q.y-=wag;
    float body=.215*pow(sat((q.x+.62)/1.3),.55)*sqrt(sat((.72-q.x)*2.4)); bool on=abs(q.y)<body&&q.x>-.62; if(q.x<=-.52&&q.x>-1.02&&abs(q.y)<.05+.42*(-.52-q.x)&&abs(q.y)>(-.80-q.x)*.7) on=true; vec2 fin=vec2(q.x-.22,abs(q.y)-.24); fin=rot(.7)*fin; if(length(fin*vec2(1.,2.6))<.17) on=true;
    if(on){ float m=N(vec2(q.x*2.7+float(n)*7.,q.y*3.6)); vec3 k=n%4==1?vec3(1.05,.55,.06):mix(vec3(.98,.90,.80),n%4==3?vec3(.95,.12,.03):vec3(1.05,.30,.03),step(.47,m)); if(n%4==2&&N(q*4.+float(n)*3.)>.68) k=vec3(.04,.04,.07); k*=.72+.45*sat(1.-abs(q.y)/.2); if(length(vec2(q.x-.56,abs(q.y)-.085))<.035) k=vec3(.02);
      c=mix(c,k*(gold*.85+dome*.9+lamp*2.+night*.05),.90); o.way=rot(a.z)*vec2(1.,-wag*2.); o.fine=.8; o.vary=.45; }
    else { float sh=.2*pow(sat((s.x+.62)/1.3),.55)*sqrt(sat((.72-s.x)*2.4)); if(abs(s.y)<sh) c*=.62; } }
  // leaves
  vec2 mid; vec4 q; bool dark; vec4 l=leaf(w,mid,q,dark);
  if(l.x>1.){ if(dark) c*=.52; }
  else { float an=atan(l.w,l.z), rib=pow(abs(cos(an*4.5+q.x*9.)),18.)*ss(.1,.4,l.x); vec3 g=mix(vec3(.10,.30,.10),vec3(.38,.50,.12),q.x*.7+.3*N(w*9.)); g=mix(g,vec3(.14,.34,.30),step(.72,q.y)*.8); g=mix(g,vec3(.55,.16,.15),step(.84,q.z)*.6); g*=.80+.35*sat(dot(normalize(wl-mid+1e-3),l.zw)*.7+.4); g=mix(g,g*1.5+.03,ss(.86,.97,l.x)*.8+rib*.3);
    c=g*(gold*(.75+.5*exp(-b*1.6))+dome*1.15+lamp*2.1); o.way=mix(vec2(-l.w,l.z),l.zw,ss(.75,.2,l.x)*.6); o.fine=.18; o.vary=.7; }
  // flowers
  { float S=.37; vec2 i0=floor(w/S)-1.; for(int m=0;m<9;m++){ vec2 i=i0+vec2(m%3,m/3); vec4 z=cell(i),z2=cell(i+90.); if(N(i*.30+uSeed)+.20*z.z<.74||z2.x<.42) continue; vec2 C=(i+.5+.55*(z.xy-.5)+.30*(z2.yz-.5))*S+.012*sin(uT*.5+z.xy*20.); float open=max(ss(1.15,.25,length(C-wl)),.30*day), R=(.050+.075*open)*(.85+.4*z2.w); vec2 k=(w-C)/R; k.y-=.12; float d=length(k), an=atan(k.y,k.x)+z.w*6.; if(d>1.15) continue;
      float a1=pow(abs(cos(an*4.)),.7), a2=pow(abs(cos(an*4.+1.57)),.7), a3=pow(abs(cos(an*3.+.6)),.7); vec3 tip=z2.y<.33?vec3(1.05,.92,.86):z2.y<.72?vec3(1.05,.50,.62):vec3(.92,.22,.42), col=vec3(0); float hit=0.;
      if(d<.62+.42*a1){ hit=1.; col=mix(tip*.55,tip,ss(.35,.95,d))*(.72+.3*a1); } if(d<.44+.36*a2){ hit=1.; col=mix(tip*.70,mix(tip,vec3(1.1),.35),ss(.25,.7,d))*(.74+.3*a2); } if(d<.26+.26*a3){ hit=1.; col=mix(tip,vec3(1.15,1.05,1.),.55)*(.74+.3*a3); } if(d<.20*open+.02){ hit=1.; col=vec3(1.25,.75,.08); }
      if(hit>0.){ c=col*(gold*.95+dome*1.15+lamp*2.6+.02); o.way=d<.2?vec2(-k.y,k.x):k; o.fine=.55; o.vary=.45; } } }
  c+=gold*ss(.10,.05,b*(1.+.3*r.x))*2.2*day; if(night>.01){ c=mix(c,vec3(5.,3.2,1.7),night*ss(.085,.055,b)); c+=vec3(1.,.5,.3)*night*.7*exp(-b*8.); if(b<.09) o.fine=.7; }
  o.c=c;
}`,
};
