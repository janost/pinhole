// Under the microscope: a stack of crystal sheets the camera falls through, plus whatever swims between them.
// Light starts below the deepest sheet and is carried up through every one of them before it reaches the eye.
BU.micro = (g) => {
  const LAYERS = 5, STAMPS = 8, BUGS = 30;

  const slide = g.program(`${BU.light.GLSL}
  uniform sampler2D uA, uB, uSolo, uLife;
  uniform vec4 uL[${LAYERS}], uM[${LAYERS}]; uniform vec2 uN[${LAYERS}]; uniform int uCount;
  uniform vec4 uS[${STAMPS}]; uniform vec4 uT[${STAMPS}]; uniform int uStamps;
  uniform vec2 uCam, uView, uJit; uniform float uPol, uPlate, uFlip, uHasLife, uSpill; uniform vec3 uTint;
  in vec2 vUv; out vec4 o;
  // Freshly frozen matter is thin and thickens behind the front, so colour bands chase the growing edge.
  float grown(float when, float now, float soft){ float a = now - when; return smoothstep(0., .012+soft, a)*(1.-exp(-max(a,0.)*7.)); }
  void main(){
    vec2 s = (vUv*2.-1.+uJit)*uView; s.x *= uFlip;
    vec2 axis[${LAYERS}]; float ret[${LAYERS}]; vec2 bend = vec2(0.);
    float relief = 0.;
    for (int i=0;i<uCount;i++){
      vec4 L = uL[i], M = uM[i];                         // L: rotation cos/sin, offset. M: height, kind, growth, lod
      vec2 p = (uCam + (s+bend)*M.x)*uN[i].y, q = vec2(L.x*p.x - L.y*p.y, L.y*p.x + L.x*p.y) + L.zw;
      vec4 t = M.y < .5 ? textureLod(uA, q, M.w) : textureLod(uB, q, M.w);
      float m = grown(t.w, M.z, .02*M.w)*uN[i].x;
      vec2 c2 = vec2(L.x*L.x-L.y*L.y, -2.*L.x*L.y);       // undo the layer's rotation on the axis (doubled angle)
      axis[i] = vec2(c2.x*t.x - c2.y*t.y, c2.y*t.x + c2.x*t.y); ret[i] = t.z*m*length(t.xy);
      bend += (t.xy - .3)*m*t.z*.0011;
      relief += (t.z-6.)*m*.004;
    }
    Beam b = polarise(uPol);
    if (uPlate > 0.) sheet(b, vec2(cos(2.*uPol+1.5708), sin(2.*uPol+1.5708)), uPlate);
    for (int i=uCount-1;i>=0;i--) if (ret[i] > .002) sheet(b, normalize(axis[i]+1e-5), ret[i]);
    for (int i=0;i<uStamps;i++){                           // crystals seeded by hand
      vec2 d = (uCam + s*uT[i].x) - uS[i].xy, q = vec2(uS[i].z*d.x - uS[i].w*d.y, uS[i].w*d.x + uS[i].z*d.y)*uT[i].y;
      if (max(abs(q.x),abs(q.y)) > .49) continue;
      vec4 t = textureLod(uSolo, q+.5, uT[i].w);
      float m = grown(t.w, uT[i].z, .02);
      if (m < .002) continue;
      vec2 c2 = vec2(uS[i].z*uS[i].z-uS[i].w*uS[i].w, -2.*uS[i].z*uS[i].w);
      sheet(b, normalize(vec2(c2.x*t.x - c2.y*t.y, c2.y*t.x + c2.x*t.y)+1e-5), t.z*m);
    }
    if (uHasLife > 0.) { vec4 l = texture(uLife, vUv); if (l.w > .004) sheet(b, normalize(l.xy+1e-6), l.z); }
    vec3 c = analyse(b, uPol + 1.5708);
    c = max(c, 0.);
    float r = length(s/uView.y);
    c = c*1.2*(1.-relief) + uTint*(.006 + .022*exp(-r*r*1.4));
    c *= 1.-.32*smoothstep(.5,1.9,r)*uSpill;
    o = vec4(max(c,0.), 1.);
  }`);

  // Bystanders: slipper animalcules, diatoms, spirals. Drawn as optics (axis, retardance), not as colour.
  const life = g.program(`in vec2 vQ; flat in vec4 vK; flat in float vAng; out vec4 o; uniform float uTime;
  float sdSlip(vec2 p){ p.y += .16*p.x*p.x-.03; float w = .30 + .07*p.x; return (length(p/vec2(.80,w))-1.)*w; }
  void main(){
    float kind = vK.x, ph = vK.y, blur = vK.z, fade = vK.w; vec2 p = vQ;
    float cov = 0., ret = 0., a = 0., e = .02 + blur*.25;
    if (kind < .5) {                                        // slipper with a beating fringe
      float d = sdSlip(p), body = smoothstep(e,-e,d), in1 = clamp(-d/.28,0.,1.);
      float th = atan(p.y*2.4,p.x), hair = smoothstep(.55,.95,.5+.5*sin(th*46.+sin(th*5.-uTime*9.+ph)*1.6))*smoothstep(.13+e,.0,d)*step(0.,d);
      ret = 7.5*sqrt(in1)*body + 1.6*hair;
      ret -= 3.5*smoothstep(.10+e,.05,length(p-vec2(-.05,.02)))*body;                         // nucleus
      float beat = .5+.5*sin(uTime*1.1+ph*3.); ret -= 5.*smoothstep(.09*beat+e,.09*beat-.01,length(p-vec2(.46,.02)))*body;
      ret += .9*sin(p.x*60.+p.y*30.)*body*in1; cov = max(body, hair*.8); a = atan(p.y,p.x*.4)+1.5708;
    } else if (kind < 1.5) {                                // a round diatom, ribbed like a rose window
      float r = length(p)/.8, th = atan(p.y,p.x); cov = smoothstep(1.+e,1.-e,r);
      float rib = .5+.5*cos(th*floor(16.+mod(ph*7.,12.))), ring = .5+.5*cos(r*(22.+mod(ph*5.,14.)));
      ret = (2.5+3.*rib*smoothstep(.2,.35,r)+2.5*ring)*mix(1.,.3,smoothstep(.0,.3,.22-r)) + 3.*smoothstep(.10,.0,abs(r-.94)); a = th;
    } else if (kind < 2.5) {                                // a pennate one, a glass canoe
      float w = .20*pow(max(1.-p.x*p.x/.9,0.),.8), d = abs(p.y)-w; cov = smoothstep(e,-e,d)*step(abs(p.x),.95);
      ret = 3.5 + 3.*sqrt(clamp(-d/.2,0.,1.)) + 1.6*sin(p.x*95.)*step(.025,abs(p.y)) + 2.*smoothstep(.03,.0,abs(p.y)); a = 0.;
    } else {                                                // a corkscrew
      float x = p.x, y = .17*sin(x*11.-uTime*3.+ph), d = abs(p.y-y)/sqrt(1.+pow(1.87*cos(x*11.-uTime*3.+ph),2.))-.055;
      cov = smoothstep(e,-e,d)*smoothstep(.95,.85,abs(x)); ret = 5.*sqrt(clamp(-d/.055,0.,1.))+1.; a = atan(1.87*cos(x*11.-uTime*3.+ph));
    }
    cov *= fade; ret *= cov*(1.-.5*blur);
    a += vAng; o = vec4(vec2(cos(2.*a), sin(2.*a))*cov, max(ret,0.), cov);
  }`, `
  uniform vec4 uP[${BUGS}], uK[${BUGS}]; uniform float uAspect; out vec2 vQ; flat out vec4 vK; flat out float vAng;
  void main(){ vec4 P = uP[gl_InstanceID]; vK = uK[gl_InstanceID]; vAng = P.w;
    vec2 q = vec2(gl_VertexID&1, gl_VertexID>>1)*2.-1.; vQ = q*1.12; float c = cos(P.w), s = sin(P.w);
    vec2 w = P.xy + mat2(c,s,-s,c)*q*1.12*P.z; gl_Position = vec4(w.x/uAspect, w.y, 0., 1.); }`);

  return { slide, life, LAYERS, STAMPS, BUGS };
};
