// The regular. A see-through animal in opaque sunglasses, ray-marched. Its body is one more birefringent sheet
// whose thickness is its own, which is why it comes out striped like oil. The next bar is in its lenses.
BU.regular = (g) => {
  const SPECS = `
  uniform float uShape;                 // 0 square, 1 round, 2 cat-eye
  float box2(vec2 p, vec2 b, float r){ vec2 q = abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
  float lens2(vec2 q){                  // q.x grows away from the nose
    if (uShape < .5) { q.x *= 1.-.16*(q.y+.1); return box2(q, vec2(.47,.35), .15); }
    if (uShape < 1.5) return length(q)-.44;
    q.y -= .30*max(q.x,0.)*max(q.x,0.)*2.2 - .02; return box2(q, vec2(.48,.30), .20);
  }
  float seg(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p-a, ba = b-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.))-r; }
  // returns distance, material: 2 frame, 3 lens
  vec2 specs(vec3 p){
    vec3 m = vec3(abs(p.x), p.y, p.z + .10*p.x*p.x);
    float l = lens2(m.xy - vec2(.57,0.));
    vec2 w = vec2(max(l-.075, -l-.012), abs(m.z)-.035);
    float f = length(max(w,0.))+min(max(w.x,w.y),0.)-.022;
    f = min(f, seg(m, vec3(0.,.16,.0), vec3(.055,.13,.0), .055));
    vec3 t = m - vec3(1.12,.20,-.84); vec3 q = abs(t)-vec3(.022,.055,.80); f = min(f, length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-.02);
    float g = max(l, abs(m.z+.005)-.012);
    return f < g ? vec2(f,2.) : vec2(g,3.);
  }`;

  const frag = (animal) => `${BU.light.GLSL}
  uniform vec3 uEye, uRight, uUp, uFwd, uNeon, uNeon2, uTint, uFrame; uniform vec2 uView, uJit; uniform float uTime, uFlip, uPol, uPlate, uGamma, uNear, uHH, uOver, uAspect;
  uniform sampler2D uBg, uBar; uniform vec2 uGaze; uniform vec4 uWho; uniform float uTail, uFade;
  uniform vec3 uPos; uniform vec3 uTurn; uniform float uSize;
  in vec2 vUv; out vec4 o;
  mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c,s,-s,c); }
  ${SPECS}
  ${animal ? `
  float smin(float a, float b, float k){ float h = max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
  float ell(vec3 p, vec3 r){ float k0 = length(p/r), k1 = length(p/(r*r)); return k0*(k0-1.)/k1; }
  // uWho = wheels, legs, moustache, plumpness
  float body(vec3 p){
    float br = 1.+.018*sin(uTime*1.7), pl = uWho.w*br;
    float d = ell(p-vec3(0.,.03,-.80), vec3(1.04*mix(1.,pl,.4),.90,.66));
    vec3 q = p; q.x += .10*sin(uTime*.9+p.y*1.1)*smoothstep(-.6,-3.,p.y);
    d = smin(d, ell(q-vec3(0.,-1.42,-1.20), vec3(.98*pl,1.08,.86*pl)), .42);
    d += .022*sin(q.y*11.)*smoothstep(-.5,-1.1,q.y);
    if (uTail > .5) { d = smin(d, seg(q, vec3(0.,-2.2,-1.3), vec3(.12*sin(uTime*.7),-3.3,-1.7), .30), .5);
      d = smin(d, seg(q, vec3(.12*sin(uTime*.7),-3.3,-1.7), vec3(.5*sin(uTime*.7-.6),-4.4,-1.8), .13), .3); }
    vec3 m = vec3(abs(p.x), p.yz); float sd = p.x<0.?1.7:0.;
    if (uWho.x > .5) { d = smin(d, seg(m, vec3(.42,.62,-.62), vec3(.66,1.10,-.52), .20), .28); d = smin(d, ell(m-vec3(.70,1.18,-.48), vec3(.33,.20,.30)), .16); }
    if (uWho.y > .5) {
      float a = .16*sin(uTime*1.9+sd), b = .16*sin(uTime*1.6+sd+2.);
      d = smin(d, seg(m, vec3(.70*pl,-1.05,-.75), vec3(1.30*pl,-1.25+a,-.32), .19), .22);
      d = smin(d, seg(m, vec3(.70*pl,-1.95,-.95), vec3(1.22*pl,-2.35+b,-.50), .20), .22);
    }
    d = max(d, -ell(p-vec3(.04,-.55+.03*p.x,-.22), vec3(.22,.030,.18)));   // unimpressed
    return d;
  }
  float hair(vec3 p){
    float d = 1e3;
    if (uWho.x > .5) {
      vec3 q = vec3(abs(p.x),p.yz) - vec3(.72,1.22,-.46); q.xy = rot(.35)*q.xy; q.yz = rot(-.5)*q.yz;
      float sd = p.x<0.?-1.:1., n = 22., a = atan(q.z,q.x), id = floor(a*n/6.28318+.5), w = sin(id*6.28318/n*3. - uTime*8.*sd);
      float b = id*6.28318/n; vec2 dir = vec2(cos(b),sin(b)); vec3 l = vec3(dot(q.xz,dir)-.27, q.y-.08, dot(q.xz,vec2(-dir.y,dir.x)));
      float s = clamp(dot(l, vec3(.55,.80,0.))/.46,0.,1.);
      vec3 c = vec3(.55*s*.44 + .10*w*s*s, .80*s*.44, .11*w*s*s);
      d = length(l-c) - mix(.020,.006,s);
    }
    if (uWho.z > .5) {
      vec3 q = p - vec3(0.,-.40,-.11); float n = .052, x = abs(q.x), id = clamp(floor(x/n+.5), 1., 13.), k = id/13.;
      float w = sin(id*.6 - uTime*3.5), s = clamp(-q.y/(.24-.10*k),0.,1.);
      vec3 c = vec3(id*n + .16*k*s, -s*(.24-.13*k) + .12*k*k*s, -.05*k*k*3. + .05*s + .02*w*s);
      d = min(d, length(vec3(x,q.yz)-c) - mix(.024,.007,s));
    }
    return d;
  }` : ''}
  // Head and glasses move together.
  vec3 local(vec3 p){ p = (p-uPos)/uSize; p.xz = rot(uTurn.x)*p.xz; p.yz = rot(uTurn.y)*p.yz; p.xy = rot(uTurn.z)*p.xy; return p; }
  vec3 dirLocal(vec3 d){ d.xz = rot(uTurn.x)*d.xz; d.yz = rot(uTurn.y)*d.yz; d.xy = rot(uTurn.z)*d.xy; return d; }
  vec2 map(vec3 p){
    vec2 r = specs(p);
    ${animal ? 'float b = body(p); if (b < r.x) r = vec2(b,1.); float h = hair(p); if (h < r.x) r = vec2(h,4.);' : ''}
    return r;
  }
  vec3 normal(vec3 p, float e){ vec2 k = vec2(1.,-1.); return normalize(k.xyy*map(p+k.xyy*e).x + k.yyx*map(p+k.yyx*e).x + k.yxy*map(p+k.yxy*e).x + k.xxx*map(p+k.xxx*e).x); }
  // A made-up room to reflect: two strip lights in the colours of the sign and a warm lamp.
  vec3 room(vec3 r){
    vec3 c = vec3(.012,.010,.012) + .05*uNeon2*smoothstep(-.2,1.,r.x) + .05*uNeon*smoothstep(-.2,1.,-r.x);
    c += uNeon*2.6*smoothstep(.10,.02,abs(r.y-.62+.1*r.x))*smoothstep(.9,.5,abs(r.x+.15));
    c += uNeon2*1.7*smoothstep(.06,.01,abs(r.x-.72))*smoothstep(.8,.3,abs(r.y));
    c += vec3(3.,2.1,1.3)*smoothstep(.965,.985,dot(r, normalize(vec3(-.45,.75,.5))));
    return c;
  }
  vec3 bg(vec2 uv){ return texture(uBg, clamp(uv,.002,.998)).rgb; }

  vec4 shade(vec3 ro, vec3 rd, vec2 uv){
    // Tight box first: most of the screen misses the animal and should not pay for it.
    vec3 lo = ${animal ? 'vec3(-1.85, uTail > .5 ? -4.9 : -3.0, -2.4)' : 'vec3(-1.25,-.50,-1.80)'}, hi = ${animal ? 'vec3(1.85, uWho.x > .5 ? 1.85 : .98, .16)' : 'vec3(1.25,.50,.16)'};
    vec3 k0 = (lo-ro)/rd, k1 = (hi-ro)/rd, a0 = min(k0,k1), a1 = max(k0,k1);
    float t = max(max(a0.x,a0.y),max(a0.z,0.)), tmax = min(a1.x,min(a1.y,a1.z)); if (t > tmax) return vec4(0.);
    vec2 h = vec2(1e3,0.); float px = uView.y*2./float(textureSize(uBg,0).y);
    int i = 0;
    for (; i<90; i++){ h = map(ro+rd*t); if (h.x < px*t*.6+.0006 || t > tmax) break; t += h.x*${animal ? '.82' : '.95'}; }
    if (t > tmax) return vec4(0.);
    vec3 p = ro+rd*t, n = normal(p, .0015+px*t*.5), r = reflect(rd,n), col;
    float fr = pow(clamp(1.+dot(n,rd),0.,1.),4.);
    if (h.y > 2.5 && h.y < 3.5) {
      vec2 q = vec2(p.x-sign(p.x)*.57, p.y); 
      ${animal ? `
      // The lens is a mirror with a bar in it. From far away it is convex and shows the whole room;
      // from close up it flattens until it is simply the next picture.
      if (p.x > 0.) { float tz = -ro.z/rd.z; vec3 f = ro+rd*tz; q = mix(q, f.xy-vec2(.57,0.), uNear); }
      vec2 wide = q/vec2(.60,.60/uAspect)*(1.+1.1*dot(q,q)), tight = q/vec2(uAspect*uHH,uHH);
      vec2 u = mix(wide, tight, uNear)/uOver*.5+.5;
      vec3 b = texture(uBar, u).rgb;
      float edge = smoothstep(0.,-.10,lens2(vec2(q.x*sign(p.x),q.y)));
      col = b*mix(1.15*mix(.35,1.,edge), 1., uNear) + (1.-uNear)*(room(r)*(.10+.9*fr) + uTint*.01);
      ` : `
      vec3 through = bg(uv + n.xy*.01)*mix(vec3(.10,.085,.075), vec3(.22,.19,.16), smoothstep(.3,-.35,q.y));
      col = through + room(r)*(.10+fr) + uNeon*.05*smoothstep(-.4,.5,q.y);`}
    } else if (h.y < 2.5 && h.y > 1.5) {
      float lit = max(dot(n,normalize(vec3(-.4,.8,.6))),0.); vec3 base = uFrame*(.06+.42*lit*lit) + uFrame*uNeon*.10*max(-n.x,0.) + uFrame*uNeon2*.14*max(n.x,0.);
      float f = .045+.955*pow(clamp(1.+dot(n,rd),0.,1.),5.);
      col = base + room(r)*f*2.2 + uFrame*.02 + pow(max(dot(r,normalize(vec3(-.45,.75,.5))),0.),50.)*.5;
      col *= mix(.15, 1., smoothstep(-.01, .05, lens2(vec2(abs(p.x)-.57, p.y)))); // the inner wall only sees the lens
    } ${animal ? `else {
      float s = .03, dens = 0.; vec3 w = normalize(mix(rd, refract(rd,n,.80), .85)); vec3 organ = vec3(0.); float occl = 1.;
      bool isHair = h.y > 3.5;
      if (!isHair) for (int k=0;k<9;k++){
        vec3 q = p+w*s; float d = body(q); if (d > 0.) break;
        float a = length(q-vec3(.18*sin(uTime*.5),-1.35+.08*sin(uTime*.8),-1.05))-.36;            // nucleus
        float v = length(q-vec3(-.42,-1.95,-1.0))-.20*(.7+.3*sin(uTime*1.3));                       // it pulses
        float y = length(q-vec3(.40,-.35,-.8))-.16;
        occl *= 1.-.55*smoothstep(.05,-.10,a); organ += uNeon*.10*smoothstep(.04,-.1,v) + vec3(1.,.75,.3)*.08*smoothstep(.04,-.1,y);
        s += max(-d*.8,.09);
      } else s = .10;
      float ret = s*uGamma + (isHair ? 1.2 : 1.8 + .35*sin(p.y*22.)*smoothstep(-.6,-1.2,p.y));
      float ph = atan(n.y,n.x);
      Beam bm = polarise(uPol);
      if (uPlate > 0.) sheet(bm, vec2(cos(2.*uPol+1.5708), sin(2.*uPol+1.5708)), uPlate);
      sheet(bm, vec2(cos(2.*ph),sin(2.*ph)), ret);
      vec3 ic = max(analyse(bm, uPol+1.5708),0.);
      vec3 back = bg(uv - n.xy*.05*min(s,1.));
      vec3 key = normalize(vec3(-.45,.75,.5));
      float dif = .5+.5*dot(n,key);
      col = ic*(.35+.95*dif)*occl*1.15 + back*.30*exp(-s*.5) + organ + mix(uTint,vec3(.7,.8,1.),.5)*(.03+.10*dif*dif)*(1.-exp(-s*2.));
      col += (room(r)*(.05+.9*fr) + pow(max(dot(r,key),0.),90.)*2.2);
      col += fr*mix(uNeon2,vec3(1.),.4)*.35;
      float lip = length((p-vec3(.04,-.55+.03*p.x,-.22))/vec3(.27,.050,.24)); if (!isHair) col *= mix(.12,1.,smoothstep(.85,1.15,lip));
      if (isHair) col = ic*1.3 + vec3(.10,.12,.14) + uNeon2*.12;
    }` : ''}
    return vec4(col, 1.);
  }
  void main(){
    vec2 s = (vUv*2.-1.+uJit)*uView; s.x *= uFlip;
    vec3 rd = normalize(uFwd + s.x*uRight + s.y*uUp), ro = uEye;
    vec3 back = texture(uBg, vUv).rgb${animal ? '*mix(1.,.52,uFade)' : ''};
    vec4 c = shade(local(ro), normalize(dirLocal(rd)), vUv);
    ${animal ? '' : `
    if (c.a < .5 && rd.y < 0.) { // the counter is polished, so the glasses are in it too
      vec3 h = ro - rd*(ro.y/rd.y); vec3 rr = vec3(rd.x,-rd.y,rd.z);
      if (length(h-uPos) < 2.2*uSize) { vec4 m = shade(local(h), normalize(dirLocal(rr)), vUv); back = mix(back, m.rgb*.5+back*.25, m.a*.55*uFade); }
    }`}
    o = vec4(mix(back, c.rgb, c.a), 1.);
  }`;
  return { animal: g.program(frag(true)), glasses: g.program(frag(false)) };
};
