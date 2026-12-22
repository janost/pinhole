'use strict';
/* Eight Boards to the Horse.

   A wall of death is a barrel you ride around the inside of. This one is 20 m across with
   384 boards to the turn, and eight rows of figures glazed onto it: 48 horses, 54 reapers,
   60 carp, 64 keeps, 72 flowers, 80 finches, 90 finks, 96 hares. Those counts are the just
   major scale (24:27:30:32:36:40:45:48), the same trick as the holes in a siren disc.

   The motorcycle's lamp fires with the engine. A row stands still when the lamp fires once
   per figure; its neighbours show as many ghosts as the ratio has in its denominator. So a
   fifth is a double image, a fourth a triple one, and a major seventh is a smear. The engine
   note and the hum of the boards make the same ratio, and you hear it eight times faster. */

const TAU = Math.PI * 2, R = 10, BOARDS = 384;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const mod = (a, n) => ((a % n) + n) % n;
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const lin = h => [1, 3, 5].map(i => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; });

// n figures per turn, cyc of them make one loop, poses are the distinct sculptures fired for it,
// off is where in the loop slot 0 begins.
const ROWS = [
  { fig: 'horse', cam: [-1.7, 1.0, 1.9], off: 0, n: 48, cyc: 24, poses: 24, w: .84, ground: '#20489c', one: 'horses' },
  { fig: 'reaper', cam: [-1.5, 1.05, 1.95], off: 0.02, n: 54, cyc: 54, poses: 54, w: 1.08, ground: '#eab32e', one: 'reapers' },
  { fig: 'carp', cam: [-1.5, 1.15, 2.1], off: 0.2, n: 60, cyc: 30, poses: 30, w: .84, ground: '#2f9d98', one: 'carp' },
  { fig: 'keep', cam: [-1.9, 1.35, 1.7], off: 0.36, n: 64, cyc: 64, poses: 32, w: .92, ground: '#d5778a', one: 'keeps' },
  { fig: 'flower', cam: [-1.7, 1.45, 1.9], off: 0.3, n: 72, cyc: 72, poses: 36, w: .98, ground: '#1d5a3f', one: 'flowers' },
  { fig: 'finch', cam: [-1.7, 1.25, 2.1], off: 0.15, n: 80, cyc: 40, poses: 40, w: .96, ground: '#b9d6dc', one: 'finches' },
  { fig: 'fink', cam: [1.65, 1.25, -2.15], off: 0.22, n: 90, cyc: 90, poses: 45, w: .86, ground: '#512a55', one: 'finks' },
  { fig: 'hare', cam: [-2.0, 1.2, 2.3], off: 0, n: 96, cyc: 24, poses: 24, w: .84, ground: '#d23f27', one: 'hares' }
];
const ROAD = 1.5, GAP = .1;
{
  ROWS.forEach(r => { r.d = TAU * R / r.n; r.width = r.d * r.w; });
  let z = -ROAD / 2 - GAP;
  for (let i = 3; i >= 0; i--) { ROWS[i].z = z - ROWS[i].width / 2; z -= ROWS[i].width + GAP; }
  ROWS.zMin = z + GAP;
  z = ROAD / 2 + GAP;
  for (let i = 4; i < 8; i++) { ROWS[i].z = z + ROWS[i].width / 2; z += ROWS[i].width + GAP; }
  ROWS.zMax = z - GAP;
}

// Glazes, indexed like M in sculpt.js: colour, metal, roughness.
const GLAZE = [
  ['#f4efe4', 0], ['#f2b84c', 1], ['#26479b', 0], ['#cf3a22', 0], ['#191a22', 0], ['#eeb893', 0], ['#e6bd57', 0], ['#4f9a4a', 0],
  ['#f4705a', 0], ['#f7aab4', 0], ['#fbe6c6', 0], ['#5b7ba3', 0], ['#cf7046', 0], ['#80512e', 0], ['#eefaf8', 0], ['#efe2c8', 0],
  ['#c64f36', 0], ['#2a2230', 0], ['#ffd02e', 0], ['#3fb0a8', 0], ['#b9bfc4', 1], ['#6d3b22', 0], ['#efe9da', 0], ['#c39a5f', 0],
  ...ROWS.map(r => [r.ground, 0]), ['#e6d6b8', 0], ['#f2b84c', 1], ['#8b2f22', 0], ['#f4efe4', 0], ['#f2c867', 0]
];

// ------------------------------------------------------------------ GL

const canvas = document.querySelector('canvas');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance' });
const fail = m => { document.body.classList.add('failed'); document.querySelector('#fail').textContent = m; throw new Error(m); };
canvas.addEventListener('webglcontextlost', () => fail('The browser took the GPU away. Reload to ride again.'));
if (!gl) fail('This needs WebGL 2, and the browser would not give me any.');
if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) fail('This needs a GPU that can draw into half-float buffers.');
gl.getExtension('OES_texture_float_linear');
const MD = gl.getExtension('WEBGL_multi_draw'), TQ = gl.getExtension('EXT_disjoint_timer_query_webgl2');

function program(vs, fs, ext = '') {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, ext + vs], [gl.FRAGMENT_SHADER, fs]]) {
    const o = gl.createShader(t);
    gl.shaderSource(o, '#version 300 es\n' + s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
    gl.attachShader(p, o);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = { p };
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const n = gl.getActiveUniform(p, i).name.replace('[0]', '');
    u[n] = gl.getUniformLocation(p, n);
  }
  return u;
}

const SKY = `
uniform vec3 u_skyA, u_skyB, u_skyC, u_skyD;
uniform float u_spin, u_smear, u_stars;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p, float wrapx){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  vec2 a=vec2(mod(i.x,wrapx),i.y), b=vec2(mod(i.x+1.,wrapx),i.y);
  return mix(mix(h21(a),h21(b),f.x), mix(h21(a+vec2(0,1)),h21(b+vec2(0,1)),f.x), f.y); }
// The world outside turns about the axle, so once we are moving it is all circles:
// clouds first, and after dark the stars, drawn out the way a long exposure draws them.
vec3 sky(vec3 d){
  float side = step(0., d.z), e = acos(clamp(abs(d.z),0.,1.));
  float a = atan(d.x,-d.y)/6.2831853 + u_spin;
  vec3 c = mix(u_skyA, u_skyB, smoothstep(.12,.55,e));
  c = mix(c, u_skyC, smoothstep(.5,.9,e));
  c = mix(c, u_skyD, smoothstep(.82,1.28,e));
  float still = vn(vec2(a*14.,e*6.),14.)*.6 + vn(vec2(a*37.,e*15.),37.)*.4;
  still = smoothstep(.45,.8,mix(.4, still, smoothstep(.12,.5,e)));
  float run = vn(vec2(1.5+side*3.,e*31.),7.)*.5 + vn(vec2(3.5,e*83.),7.)*.28 + vn(vec2(5.5,e*8.),7.)*.5 - .17;
  float n = mix(still, smoothstep(.2,.95,run), u_smear);
  c = mix(c*(1.-.10*(1.-u_stars)), c*1.12+vec3(.10,.085,.07)*(1.-u_stars), n);
  if(u_stars>0.){
    float s=0., dim=0.;
    for(int k=0;k<3;k++){
      float f = k==0?46.:k==1?95.:170., q=e*f+side*37., i=floor(q), x=fract(q)-.5, w=h21(vec2(i,float(k)+2.));
      float line = smoothstep(.34,.0,abs(x)/(k==0?.55:.8));
      float arc = fract(a - w*7.3), len=.12+.5*h21(vec2(i,9.));
      float on = mix(smoothstep(.006,.0,abs(arc-.5)*sin(e)), smoothstep(0.,.03,arc)*smoothstep(len,len*.75,arc)*.8+.2, u_smear);
      s += line*on*pow(w,5.)*(k==0?1.5:1.);
    }
    c += u_stars*s*mix(vec3(1.,.86,.66),vec3(.72,.86,1.),h21(vec2(floor(e*46.),4.)))*1.1;
  }
  return c;
}`;

const FIG_VS = `precision highp float; precision highp int;
layout(location=0) in vec3 a_pos;
layout(location=1) in vec3 a_nor;
layout(location=2) in float a_mat;
layout(location=3) in vec3 a_occ;
layout(location=4) in vec2 a_seam;
uniform mat4 u_vp; uniform vec3 u_eye, u_lampAt;
uniform float u_unit, u_scale, u_z, u_phi, u_cells, u_lift;
uniform vec4 u_pal[37];
#ifdef RIDER
uniform mat4 u_model;
#else
uniform vec4 u_ang[32];
uniform vec3 u_bowl; // sin, cos of the flare and the rim it opens from
#endif
#ifdef FLOCK
uniform vec4 u_fly[20]; uniform float u_t;
out float v_fly;
#endif
#ifdef MULTI
#define DRAW gl_DrawID
#else
uniform int u_id;
#define DRAW u_id
#endif
out vec3 v_n, v_v, v_occ; out vec4 v_col, v_over; out vec3 v_cell, v_seam, v_lamp; out float v_dist, v_beam;
const float R = 10.;
void main(){
  float ang, y; vec3 w, n=a_nor, t, up, side=vec3(0,0,1);
#ifdef RIDER
  vec4 q = u_model*vec4(a_pos*u_unit,1.);
  w = q.xyz; n = mat3(u_model)*a_nor;
  ang = 0.; y = w.y; t = vec3(1,0,0); up = vec3(0,1,0);
  v_cell = vec3(a_pos.xz*u_unit, y);
#else
  vec3 p = a_pos*u_unit*u_scale;
  if(u_cells>0.) p.z = clamp(p.z, -.75-u_z, .75-u_z);   // the road, and the shadow that slides about on it
#ifdef FLOCK
  // With all eight lamps lit the finches get out. The perch stays, so any triangle that
  // still joins the two is dropped in the fragment shader.
  int g = int(a_mat+.5); float f = u_fly[DRAW>>2][DRAW&3], a0 = u_ang[DRAW>>2][DRAW&3];
  v_fly = g==11||g==12||g==4||g==0||g==6||g==10 ? 1. : 0.;
  if(v_fly>.5){
    vec3 c = vec3(0.,.3*u_scale,0.);
    p = (p-c)*(1.+.8*f) + c;
    p.y += f*(2.9 + 1.2*sin(a0*4.+u_t*.61) + .9*sin(a0*9.-u_t*.83));
    p.z += f*(-1.5 + 1.7*sin(a0*3.+u_t*.37) + .5*sin(a0*13.+u_t*.7));
  }
#endif
  ang = u_ang[DRAW>>2][DRAW&3] + p.x/R;
  // The wall can flare from a barrel into a bowl. The map is conformal, so figures nearer
  // the axle only get smaller, never squashed.
  float sb = u_bowl.x, cb = u_bowl.y, L = u_bowl.z - (p.z + u_z), k = exp(-sb*L/R), h = (p.y + u_lift)*k;
  float run = sb > .001 ? R*(1.-k)/sb : L;
  float r = R*k - cb*h, z = u_bowl.z - cb*run + sb*h;
  vec3 in_ = vec3(-sin(ang),cos(ang),0.);
  t = vec3(cos(ang),sin(ang),0.); up = cb*in_ + vec3(0,0,sb); side = vec3(0,0,cb) - sb*in_;
  w = vec3(r*sin(ang), R - r*cos(ang), z);
  y = p.y;
  v_cell = vec3(a_pos.xz*u_unit, a_pos.y*u_unit);
  if(u_cells>0.) v_cell = vec3(ang/6.2831853*u_cells + u_phi, p.z + u_z, 0.);
#endif
  vec3 d = u_eye - w;
  vec3 l = u_lampAt - w;
  v_lamp = vec3(dot(l,t), dot(l,up), dot(l,side));
  float ll = length(l);
  v_beam = smoothstep(.40,.95,-l.x/ll) * 9./(3.+ll*ll*.30) * smoothstep(.5,3.,ll);
  v_dist = length(d);
  v_v = vec3(dot(d,t), dot(d,up), dot(d,side));
  v_n = n;
  int m = int(a_mat+.5);
  v_col = u_pal[m];
  v_over = u_pal[int(a_seam.x+.5)];
  v_seam = vec3(a_seam.y/255., float(m), a_seam.x);
  v_occ = a_occ;
  gl_Position = u_vp*vec4(w,1.);
}`;

const FIG_FS = `precision highp float; precision highp int;
in vec3 v_n, v_v, v_occ; in vec4 v_col, v_over; in vec3 v_cell, v_seam, v_lamp; in float v_dist, v_beam;
uniform vec3 u_bounce, u_sun, u_amb, u_haze; uniform vec3 u_L; uniform float u_blur, u_lit, u_glow, u_wear;
uniform vec3 u_top, u_mid, u_lamp; uniform float u_home;
uniform sampler2D u_sign; uniform float u_paint; uniform vec2 u_paintAt;
out vec4 o;
#ifdef FLOCK
in float v_fly;
#endif
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float aa(float d, float w){ return smoothstep(w,-w,d); }
vec3 env(vec3 r){
  vec3 c = mix(u_mid, u_top, smoothstep(-.05,.85,r.y));
  c = mix(u_bounce*.55, c, smoothstep(-.12,.12,r.y));
  // The long lamp on the axle.
  if(r.y>.0){ float s=abs(r.z/max(r.y,.02)+.16); c += vec3(3.2,2.9,2.5)*smoothstep(.12,.05,s)*smoothstep(.2,.5,r.y); }
  return c;
}
void main(){
#ifdef FLOCK
  if(v_fly>.001&&v_fly<.999) discard;
#endif
  vec3 N=normalize(v_n), V=normalize(v_v), L=u_L;
  if(!gl_FrontFacing && dot(N,V)<0.) N=-N;
  int m=int(v_seam.y+.5); float sw=max(fwidth(v_seam.x),.02)*.8;
  vec4 col=mix(v_col,v_over,smoothstep(.5-sw,.5+sw,v_seam.x));
  vec3 A=col.rgb; float metal=col.a; float ao=v_occ.x, su=v_occ.y, cv=v_occ.z*2.-1., gloss=1.;
  bool ground = m>=24 && m<=32;
  if(ground){
    vec2 c=v_cell.xy; float w=max(fwidth(c.y),1e-4)*1.2, wx=max(fwidth(c.x),1e-4); w=min(max(w,wx),.2);
    int g=m-24; metal=0.;
    float tone=1.;
    if(g==8){ // the boards
      float b=c.x*8., id=floor(b), f=fract(b), ww=min(wx*8.,.5);
      tone = .86+.2*h21(vec2(mod(id,384.),3.)) + .10*(vn(vec2(id*7.3,c.y*30.))-.5);
      tone *= 1.-.5*(1.-smoothstep(.0,.05+ww,min(f,1.-f)));
      float z=v_cell.y;
      tone *= 1.-.34*u_wear*exp(-pow((abs(z)-.0)/.17,2.));
      A *= tone; A=mix(A,A*vec3(.75,.66,.6),.35*smoothstep(.62,.75,abs(z)));
      if(u_paint>0.){ vec2 q=vec2(z/1.36+.5,(fract(c.x/48.+.5)-.5)*48.); q.y=(q.y-u_paintAt.x)/u_paintAt.y; if(q.y>0.&&q.y<1.&&q.x>0.&&q.x<1.){ vec4 s=texture(u_sign,vec2(q.x,q.y)); A=mix(A,s.rgb*(.8+.2*tone),s.a*u_paint); } }
      gloss=.35;
    } else {
      vec2 q; float d=1.; vec3 K=A;
      if(g==0){ q=vec2(c.x*5.,c.y*5.); float r=floor(q.y); q.x+=.5*mod(r,2.); vec2 f=fract(q)-.5; d=abs(f.x)*1.1+abs(f.y)*.75-.17; d=min(d,length(f-vec2(0,.0))-.0); K=vec3(.75,.42,.09); w*=5.; }
      else if(g==1){ d=abs(fract(c.y*10.)-.5)-.12; K=vec3(.62,.33,.05); w*=10.; }
      else if(g==2){ float s=sin(c.x*12.566)*.12; d=abs(fract(c.y*6.+s)-.5)-.07; K=vec3(.35,.72,.68); w*=6.; }
      else if(g==3){ q=c*vec2(6.,6.); float r=floor(q.y); q.x+=.5*mod(r,2.); vec2 f=abs(fract(q)-.5); d=.45-max(f.x,f.y); d*=1.; K=vec3(.86,.55,.56); w*=6.; }
      else if(g==4){ q=c*4.; float r=floor(q.y); q.x+=.5*mod(r,2.); vec2 f=fract(q)-.5; float a=atan(f.y,f.x); d=length(f)-.13-.045*cos(a*5.); K=vec3(.80,.72,.32); w*=4.; }
      else if(g==5){ q=c*vec2(2.,4.); q.x+=.37*floor(q.y); vec2 f=fract(q)-.5; d=length(f*vec2(1.,1.7)-vec2(0.,.10*cos(f.x*9.)))-.16; K=vec3(.86,.90,.88); w*=4.; }
      else if(g==6){ q=c*4.; float r=floor(q.y); q.x+=.5*mod(r,2.); vec2 f=fract(q)-.5; float e=length(vec2(f.x,abs(f.y)+.16))-.30; d=max(e,-(length(f)-.085)); K=vec3(.80,.55,.05); w*=4.; }
      else { q=c*4.; float r=floor(q.y); q.x+=.5*mod(r,2.); vec2 f=fract(q)-.5; d=length(f)-.15; K=vec3(.88,.80,.66); w*=4.; }
      A=mix(A,K,aa(d,min(w,.5))*.8*(1.-smoothstep(.25,.8,w)*.6));
      float seam=min(c.x+.5,.5-c.x); A*=1.-.35*(1.-smoothstep(0.,.008+wx,seam));
      A*=.93+.14*vn(c*9.);
      gloss=.8;
    }
  } else {
    // Glaze runs off the edges and pools in the folds.
    float pool=clamp(-cv,0.,1.), edge=clamp(cv,0.,1.);
    A=mix(A, A*A*1.05, pool*(m==18?.12:.35)*(1.-metal));
    A=mix(A, mix(A,vec3(.95,.86,.72),.55), smoothstep(.35,1.,edge)*.5*(1.-metal));
  }
  float nv=clamp(dot(N,V),0.,1.), nl=dot(N,L);
  float dif=max(nl,0.)*su;
  vec3 amb=mix(mix(u_amb*.62,u_bounce,.3), u_amb, N.y*.5+.5);
  float near=exp(-max(v_cell.z,0.)*3.5);
  vec3 bnc=u_bounce*(.5-.5*N.y)*near*.55;
  vec3 lightd=u_sun*dif + (amb+bnc)*ao;
  // A little light passes through thin slips of glaze.
  bool petal=(m>=7&&m<=10)||m==18; lightd += u_sun*(petal?.34:.08)*max(-nl,0.)*ao + (petal?u_sun*.22*(1.-su)*ao:vec3(0));
  lightd += u_lamp*v_beam*max(dot(N,normalize(v_lamp)),0.)*(.35+.65*ao);
  vec3 r=reflect(-V,N);
  float F=(.045+.955*pow(1.-nv,5.))*gloss;
  float so=clamp(ao*1.25-.1,0.,1.)*(ground?.8:1.);
  vec3 e=env(r);
  // The window the figures were photographed beside, mullions and all.
  vec3 T=normalize(cross(vec3(0,1,0),L)), B=cross(L,T); float rl=dot(r,L);
  vec2 q=vec2(dot(r,T),dot(r,B))/max(rl,.05);
  vec2 aq=abs(q); float win=rl>0.?smoothstep(.27,.22,max(aq.x*1.25,aq.y))*smoothstep(.012,.035,aq.x)*smoothstep(.012,.035,aq.y):0.;
  win*=su;
  vec3 c = A*lightd*(1.-metal);
  c = mix(c + e*F*so + vec3(1.,.95,.86)*win*(.55+8.*F)*gloss*(ground?.25:1.), A*(e*1.05*so+u_sun*win*2.5+u_amb*.25*ao), metal);
  c += A*u_glow*step(34.5,float(m))*step(float(m),35.5);
  // Somebody is home in the keeps after dark.
  c += vec3(1.9,.95,.28)*u_home*step(.5,v_seam.x)*step(16.5,v_seam.z)*step(v_seam.z,17.5);
  c *= u_lit;
  c = mix(c, u_haze, 1.-exp(-max(v_dist-6.,0.)*.0075));
  o=vec4(c,u_blur);
}`;

const QUAD_VS = `precision highp float; out vec2 v; void main(){ v=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; gl_Position=vec4(v*2.-1.,1.,1.); }`;
const ext = MD ? '#extension GL_ANGLE_multi_draw : require\n#define MULTI\n' : '';
const P = {
  fig: program(FIG_VS, FIG_FS, ext),
  flock: program(FIG_VS, '#define FLOCK\n' + FIG_FS, ext + '#define FLOCK\n'),
  rider: program(FIG_VS, FIG_FS, '#define RIDER\n'),
  scarf: program(`precision highp float;
uniform mat4 u_vp,u_model; uniform vec3 u_eye; uniform float u_t,u_speed;
out vec3 v_n,v_v,v_occ; out vec4 v_col,v_over; out vec3 v_cell,v_seam,v_lamp; out float v_dist,v_beam;
const float N=40.;
vec3 path(float s, float w){
  float k=s*s*.3+s*.7, L=mix(.42,1.25,u_speed), t=u_t;
  float a=mix(.10,.85,u_speed);
  vec3 p=vec3(-k*L*a - .04, (-.75*k*L*sqrt(max(0.,1.-a*a))) + .10*s*u_speed, 0.);
  p.y += (.085*sin(t*13.-s*8.)+.045*sin(t*21.3-s*13.))*s*u_speed;
  p.z += (.10*sin(t*9.1-s*6.+1.)+.04*sin(t*17.-s*11.))*s*u_speed;
  float tw=.5*sin(t*7.-s*5.)*s+1.25;
  return p + vec3(.08*sin(t*11.-s*9.)*s*u_speed, sin(tw), cos(tw))*w;
}
void main(){
  float s=float(gl_VertexID>>1)/N, w=(float(gl_VertexID&1)-.5)*.115;
  vec3 a=path(s,w), b=path(s+.01,w)-a, c=path(s,w+.01)-a;
  vec4 q=u_model*vec4(a,1.);
  vec3 d=u_eye-q.xyz;
  v_dist=length(d); v_v=d; v_n=normalize(mat3(u_model)*cross(c,b)); if(v_n.y<0.) v_n=-v_n;
  float st=step(.5,fract(s*7.));
  v_col=vec4(mix(vec3(.62,.045,.02),vec3(.90,.85,.74),st),0.); if(s>.95) v_col.rgb=vec3(.75,.36,.05);
  v_over=v_col; v_seam=vec3(0); v_lamp=vec3(0,1,0); v_beam=0.; v_occ=vec3(mix(.6,1.,s),mix(.5,1.,s),.5); v_cell=vec3(9.);
  gl_Position=u_vp*q;
}`, FIG_FS),
  sky: program(`precision highp float; uniform mat4 u_inv; out vec3 d; void main(){ vec2 v=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.; vec4 a=u_inv*vec4(v,1.,1.), b=u_inv*vec4(v,-1.,1.); d=a.xyz/a.w-b.xyz/b.w; gl_Position=vec4(v,1.,1.); }`,
    `precision highp float; in vec3 d; out vec4 o; ${SKY} void main(){ o=vec4(sky(normalize(d)),0.); }`),
  // The eye: every exposure sinks into what was seen before, slower where a row is out of tune.
  eye: program(QUAD_VS, `precision highp float; in vec2 v; uniform sampler2D t; uniform vec2 u_k; out vec4 o;
    void main(){ vec4 c=texture(t,v); o=vec4(min(c.rgb,vec3(24.)),mix(u_k.x,u_k.y,c.a)); }`),
  down: program(QUAD_VS, `precision highp float; in vec2 v; uniform sampler2D t; uniform vec2 u_px; uniform float u_first; out vec4 o;
    void main(){ vec3 s=vec3(0); for(int i=0;i<4;i++){ vec2 q=vec2(i&1,i>>1)*2.-1.; vec3 c=texture(t,v+q*u_px).rgb; if(u_first>0.){ c=max(c-1.05,0.); c/=1.+max(c.r,max(c.g,c.b))*.35; } s+=c; } o=vec4(s*.25,1.); }`),
  up: program(QUAD_VS, `precision highp float; in vec2 v; uniform sampler2D t; uniform vec2 u_px; out vec4 o;
    void main(){ vec3 s=vec3(0); for(int i=0;i<9;i++){ vec2 q=vec2(i%3-1,i/3-1); s+=texture(t,v+q*u_px).rgb*(2.-abs(q.x))*(2.-abs(q.y)); } o=vec4(s/16.,1.); }`),
  post: program(QUAD_VS, `precision highp float; in vec2 v; uniform sampler2D t,b; uniform float u_t,u_exp; out vec4 o;
    vec3 neutral(vec3 c){ const float s=.8-.04, d=.15; float x=min(c.r,min(c.g,c.b)); float f=x<.08?x-6.25*x*x:.04; c-=f;
      float p=max(c.r,max(c.g,c.b)); if(p<s) return c; float k=1.-s; float n=1.-k*k/(p+k-s); c*=n/p; float g=1.-1./(d*(p-n)+1.); return mix(c,vec3(n),g); }
    float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    void main(){
      vec2 c=v-.5; vec3 a=texture(t,v).rgb;
      a+=texture(b,v).rgb*.10;
      a*=u_exp*(1.-.42*dot(c,c)*vec3(.8,1.,1.15));
      a=neutral(a);
      a=mix(12.92*a,1.055*pow(max(a,vec3(0)),vec3(1./2.4))-.055,step(.0031308,a));
      a+=(h(gl_FragCoord.xy+fract(u_t)*61.)-.5)*.018;
      o=vec4(a,1.);
    }`)
};

// ------------------------------------------------------------------ the kiln

const LODS = [[1 / 56, 26, 22], [1 / 30, 12, 10], [1 / 16, 6, 5]];
const meshes = { rows: [], parts: {} };   // rows[i] = { vao, first:[lod][pose], count:[lod][pose] }

function vao(chunks) {
  const nV = chunks.reduce((s, c) => s + c.n, 0), nI = chunks.reduce((s, c) => s + c.m, 0);
  const v = new Uint8Array(nV * 16), ix = new Uint32Array(nI), first = [], count = [];
  let a = 0, b = 0;
  for (const c of chunks) {
    v.set(new Uint8Array(c.v), a * 16);
    const src = new Uint32Array(c.i);
    for (let k = 0; k < src.length; k++) ix[b + k] = src[k] + a;
    first.push(b * 4); count.push(c.m);
    a += c.n; b += c.m;
  }
  const o = gl.createVertexArray();
  gl.bindVertexArray(o);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
  [[0, 3, gl.SHORT, true, 0], [1, 3, gl.BYTE, true, 8], [2, 1, gl.UNSIGNED_BYTE, false, 11], [3, 3, gl.UNSIGNED_BYTE, true, 12], [4, 2, gl.UNSIGNED_BYTE, false, 6]].forEach(([i, n, t, q, off]) => {
    gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, q, 16, off);
  });
  gl.bindVertexArray(null);
  return { vao: o, first, count };
}

// Road, beads and rims: one 128th of the turn, drawn 128 times.
const RING = 128;
function lathe() {
  const pos = [], rest = [], idx = [], X = TAU * R / RING / 2 + .002, H = .3;
  const strip = (pts, mat) => {
    // pts: [z, y, ao] along the section; normals from neighbours.
    const base = pos.length / 3;
    pts.forEach((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let nz = -(b[1] - a[1]), ny = b[0] - a[0]; const l = Math.hypot(nz, ny) || 1; nz /= l; ny /= l;
      for (const x of [-X, X]) { pos.push(x, p[1], p[0]); rest.push(0, ny, nz, mat, p[2] ?? 1, p[3] ?? 1, .5); }
    });
    for (let i = 0; i < pts.length - 1; i++) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  };
  const bead = (z, r, y = 0, mat = 33) => strip(Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1 - i / 8); return [z + Math.cos(a) * r, y + Math.sin(a) * r, .45 + .55 * Math.sin(a), .4 + .6 * Math.sin(a)]; }), mat);
  const flat = (a, b, y, mat, n = 1) => strip(Array.from({ length: n + 1 }, (_, i) => [mix(a, b, i / n), y, 1, 1]), mat);
  const zs = ROWS.map(r => [r.z - r.width / 2 - GAP / 2, r.z + r.width / 2 + GAP / 2]);
  for (const z of [zs[0][1], zs[1][1], zs[2][1], zs[3][1], zs[4][0], zs[5][0], zs[6][0], zs[7][0]]) { flat(z - GAP / 2, z + GAP / 2, .0, 35); bead(z, .034, .0); }
  for (const [z, s] of [[ROWS.zMin, -1], [ROWS.zMax, 1]]) {
    const pr = [[0, 0, .5, .6], [.02, .1, .7, .8], [.06, .16, 1, 1], [.12, .17, 1, 1], [.2, .13, 1, 1], [.24, .02, .8, .7], [.24, -.32, .6, .3], [.1, -.36, .4, 0], [-1.3, -.4, .3, 0]];
    const pts = pr.map(([a, y, o, u]) => [z + s * a, y, o, u]);
    strip(s > 0 ? pts : pts.slice().reverse(), 34);
    bead(z + s * .1, .05, .155);
    bead(z + s * .25, .035, -.12); bead(z + s * .25, .035, -.24);
  }
  // Outer staves.
  strip([[ROWS.zMax + .15, -.36, .5, .2], [ROWS.zMin - .15, -.36, .5, .2]], 13);
  const n = pos.length / 3, buf = new ArrayBuffer(n * 16), i16 = new Int16Array(buf), i8 = new Int8Array(buf), u8 = new Uint8Array(buf);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { i16[i * 8 + k] = pos[i * 3 + k] / 8 * 32767; i8[i * 16 + 8 + k] = rest[i * 7 + k] * 127; }
    u8[i * 16 + 11] = rest[i * 7 + 3];
    for (let k = 0; k < 3; k++) u8[i * 16 + 12 + k] = clamp(rest[i * 7 + 4 + k]) * 255;
  }
  return vao([{ v: buf, i: new Uint32Array(idx).buffer, n, m: idx.length }]);
}
function roadMesh() {
  const nx = 2, nz = 12, idx = [], X = TAU * R / RING / 2;
  const n = (nx + 1) * (nz + 1), buf = new ArrayBuffer(n * 16), i16 = new Int16Array(buf), i8 = new Int8Array(buf), u8 = new Uint8Array(buf);
  for (let j = 0, i = 0; j <= nz; j++) for (let k = 0; k <= nx; k++, i++) {
    const z = mix(-ROAD / 2, ROAD / 2, j / nz);
    i16[i * 8] = mix(-X, X, k / nx) / 8 * 32767; i16[i * 8 + 2] = z / 8 * 32767;
    i8[i * 16 + 9] = 127; u8[i * 16 + 11] = 32; const e = smooth(.75, .6, Math.abs(z)); u8[i * 16 + 12] = mix(.5, 1, e) * 255; u8[i * 16 + 13] = mix(z > 0 ? .6 : 1, 1, e) * 255; u8[i * 16 + 14] = 128;
  }
  for (let j = 0; j < nz; j++) for (let k = 0; k < nx; k++) { const a = j * (nx + 1) + k, c = a + nx + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  return vao([{ v: buf, i: new Uint32Array(idx).buffer, n, m: idx.length }]);
}
meshes.ring = lathe();
meshes.road = roadMesh();

const kiln = { total: 0, done: 0, ready: false };
{
  const jobs = [], sink = new Map();
  const add = (j, fn) => { j.id = jobs.length; jobs.push(j); sink.set(j.id, fn); };
  for (const part of ['body', 'head', 'wheel']) add({ kind: 'bike', part, h: part === 'head' ? .0085 : .0115 }, r => { meshes.parts[part] = vao(r); });
  add({ kind: 'shadow', nx: 72, nz: 44, x0: -1.25, x1: 1.0, z0: -.74, z1: .74, w: .58 }, r => { meshes.parts.shadow = vao(r); });
  ROWS.forEach((r, row) => {
    const got = []; let left = r.poses;
    for (let q = 0; q < r.poses; q++) add({ kind: 'figure', fig: r.fig, row, pose: q, poses: r.poses, width: r.w, lods: LODS }, res => {
      got[q] = res;
      if (--left) return;
      const m = vao(LODS.flatMap((_, l) => got.map(g => g[l])));
      meshes.rows[row] = { vao: m.vao, first: LODS.map((_, l) => m.first.slice(l * r.poses, (l + 1) * r.poses)), count: LODS.map((_, l) => m.count.slice(l * r.poses, (l + 1) * r.poses)), born: S.now };
    });
  });
  kiln.total = jobs.length;
  const url = URL.createObjectURL(new Blob([`(${SCULPTOR})()`], { type: 'text/javascript' }));
  let next = 0;
  const n = clamp((navigator.hardwareConcurrency || 4) - 2, 2, 14);
  for (let i = 0; i < n; i++) {
    const w = new Worker(url);
    const feed = () => { if (next < jobs.length) w.postMessage(jobs[next++]); else w.terminate(); };
    w.onmessage = e => { sink.get(e.data.id)(e.data.r); kiln.done++; if (kiln.done === kiln.total) { kiln.ready = true; URL.revokeObjectURL(url); } feed(); };
    w.onerror = e => console.error('kiln', e.message);
    feed();
  }
}

// ------------------------------------------------------------------ the ride

const R0 = 220 / BOARDS;             // turns per second that put the boards on A = 220 Hz
var S = {                            // var: the kiln callbacks above close over it
  now: 0, th: 0, r: 0, n: 40, ph: 0, sel: 0, lamp: 0, gas: 0, open: 0,
  flashes: Array(16).fill(0), ride: false, rideT: 0, pins: ROWS.map(() => 0), pinned: new Set(),
  lean: 0, side: 0, headYaw: 0, view: .25, viewT: .25, frame: 0, spin: 0,
  lit: ROWS.map(() => 1), q: ROWS.map(() => 1), day: 0, free: 0
};

function step(dt) {
  S.now += dt;
  if (S.ride) S.rideT += dt;
  if (S.ride && S.rideT < RUNUP) S.r = R0 * Math.pow(S.rideT / RUNUP, 2.3);   // slow enough at first to count the boards
  else {
    const want = S.ride ? R0 * (1 + .5 * S.gas) : 0;
    S.r += (want - S.r) * (1 - Math.exp(-dt * 2.2));
    if (Math.abs(S.r / want - 1) < .0015) S.r = want;
  }
  // The lamp catches once there is enough speed for it to mean anything.
  const lampWant = S.ride && S.rideT > LAMP_AT ? 1 : 0;
  S.lamp += (lampWant - S.lamp) * (1 - Math.exp(-dt * (lampWant ? 2.6 : 3)));
  if (Math.abs(S.lamp - lampWant) < .01) S.lamp = lampWant;

  const N = ROWS[S.sel].n;
  S.n *= Math.exp(Math.log(N / S.n) * (1 - Math.exp(-dt * 11)));
  if (Math.abs(S.n - N) < .03) S.n = N;
  const steps = 4, h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const dth = S.r * h, a = S.ph;
    S.th += dth;
    S.ph += S.n * dth;
    if (S.n === N) {
      // Once the pitch is right, ease the phase over so the figure sits square to us.
      const e = N * S.th - S.ph, w = e - Math.round(e);
      S.ph += w * (1 - Math.exp(-h * 4.5));
    }
    for (let f = Math.floor(a) + 1; f <= S.ph; f++) {
      S.flashes.push(S.th - (S.ph - f) / S.n); S.flashes.shift();
    }
  }
  ROWS.forEach((r, i) => {
    const on = S.pinned.has(i) ? 1 : 0;
    S.pins[i] += (on - S.pins[i]) * (1 - Math.exp(-dt * 5));
    if (Math.abs(S.pins[i] - on) < .01) S.pins[i] = on;
    const q = S.n === N ? N / gcd(N, r.n) : 12;
    S.q[i] += (q - S.q[i]) * (1 - Math.exp(-dt * 9));
    const sharp = Math.max(S.pins[i], 1 / Math.max(1, S.q[i])) * S.lamp + (1 - S.lamp);
    S.lit[i] += (mix(mix(.86, .62, LIGHT.night), mix(1.08, 1.45, LIGHT.night), sharp) - S.lit[i]) * (1 - Math.exp(-dt * 6));
  });
  const all = S.pins.every(p => p > .97);
  S.free = clamp(S.free + (all ? dt / 5 : -dt / 3.2));
  const z = ROWS[S.sel].z, go = S.ride ? smooth(1, 6, S.rideT) : 0;
  const wantSide = clamp(z / 4) * .26 * go;
  const v = wantSide - S.side;
  S.side += v * (1 - Math.exp(-dt * 2.4));
  S.lean += ((v * 1.15 + S.side * .16) - S.lean) * (1 - Math.exp(-dt * 6));
  S.headYaw += (-Math.atan2(z - S.side, 3.4) * go - S.headYaw) * (1 - Math.exp(-dt * 5));
  S.spin = mod(S.th, 1);
}
const RUNUP = 6.6, LAMP_AT = 6.2;

// ------------------------------------------------------------------ the wall as a surface

// The same map as the vertex shader: lateral u, height h, angle a.
const bowl = { b: 0, s: 0, c: 1 };
function surf(u, h, a) {
  const L = ROWS.zMax - u, k = Math.exp(-bowl.s * L / R), run = bowl.s > .001 ? R * (1 - k) / bowl.s : L;
  const r = R * k - bowl.c * h * k, z = ROWS.zMax - bowl.c * run + bowl.s * h * k;
  return [r * Math.sin(a), R - r * Math.cos(a), z, k];
}
// Rider space (x ahead, y up, z across the road) to world, and the eye brought back the other way.
function stage() {
  const o = surf(0, 0, 0), k = o[3], { s, c } = bowl;
  return { m: new Float32Array([k, 0, 0, 0, 0, c * k, s * k, 0, 0, -s * k, c * k, 0, o[0], o[1], o[2], 1]),
    back: e => { const x = (e[0] - o[0]) / k, y = (e[1] - o[1]) / k, z = (e[2] - o[2]) / k; return [x, c * y + s * z, -s * y + c * z]; } };
}

// ------------------------------------------------------------------ camera

// Trackside of whichever row is in time (filled in below), saddle, crane, over the rim, and square on to the axle.
const VIEWS = [
  { p: [0, 0, 0], t: [0, 0, 0], f: 50 },
  { p: [-3.15, 1.72, .28], t: [4.2, 1.95, -.1], f: 58 },
  { p: [-6.1, 5.6, .7], t: [3.4, 2.5, -.55], f: 60 },
  { p: [-5.2, 9.2, 8.2], t: [2.4, 5.2, -1.6], f: 74 },
  { p: [0, 10, 10.6], t: [0, 10, 0], f: 104 }
];
const cam = { p: [0, 0, 0], t: [0, 0, 0], f: 55, dx: 0, dy: 0, lookX: 0, lookY: 0, row: 0, pull: 1, w: 1, z: ROWS[0].z, d: ROWS[0].d, c: ROWS[0].cam.slice() };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); };
function mul(a, b) { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; }

function aim(dt) {
  S.view += (S.viewT - S.view) * (1 - Math.exp(-dt * 1.7));
  const near = ROWS[cam.row], e = 1 - Math.exp(-dt * 1.9);
  cam.z += (near.z - cam.z) * e; cam.d += (near.d - cam.d) * e; cam.c = cam.c.map((x, i) => x + (near.cam[i] - x) * e);
  cam.w += (cam.pull - cam.w) * e;
  VIEWS[0].p = [cam.c[0] * cam.d, cam.c[1] * cam.d, cam.z + cam.c[2] * cam.d];
  VIEWS[0].t = [-.17 * cam.c[0] * cam.d, .42 * cam.d, cam.z];
  const v = clamp(S.view, 0, 1) * (VIEWS.length - 1), i = Math.min(VIEWS.length - 2, Math.floor(v)), u = v - i;
  const pick = (f, k) => {
    const g = j => { const q = VIEWS[clamp(j, 0, VIEWS.length - 1)][f]; return k === undefined ? q : q[k]; };
    const a = g(i), b = g(i + 1), m0 = i ? (b - g(i - 1)) / 2 : 0, m1 = i + 2 < VIEWS.length ? (g(i + 2) - a) / 2 : 0, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b + (u3 - u2) * m1;
  };
  const p = [0, 1, 2].map(k => pick('p', k)), t = [0, 1, 2].map(k => pick('t', k));
  cam.lookX += (cam.dx - cam.lookX) * (1 - Math.exp(-dt * 3)); cam.lookY += (cam.dy - cam.lookY) * (1 - Math.exp(-dt * 3));
  const near1 = 1 - smooth(0, .25, S.view), close = 1 - smooth(.25, .7, S.view), go = S.r / R0;
  p[2] += (S.side * .7 + cam.z * .10) * close * (1 - near1) * cam.w; t[2] += (S.side + cam.z * .26) * close * (1 - near1) * cam.w;
  // Orbit the eye about a point just ahead of it, so looking around stays inside the barrel.
  const d = sub(t, p), l = Math.hypot(...d), yaw = cam.lookX * mix(.36, .14, S.view), pit = cam.lookY * .3;
  const f = unit(d), rt = unit(cross(f, [0, 1, 0])), up = cross(rt, f);
  for (let k = 0; k < 3; k++) t[k] += (rt[k] * Math.sin(yaw) + up[k] * Math.sin(pit)) * l * .8;
  for (let k = 0; k < 3; k++) p[k] += rt[k] * -yaw * .66 * mix(1, 5, smooth(.25, 1, S.view)) * mix(1, .45, near1);
  // Road buzz.
  p[1] += (Math.sin(S.now * 31) + Math.sin(S.now * 47.3)) * .0022 * go * close;
  p[2] += Math.sin(S.now * 23.7) * .0018 * go * close;
  const aspect = W / H0, tall = aspect < 1 ? mix(1, 1.7, clamp((1 - aspect) / .55)) : 1;
  cam.f = 2 * Math.atan(Math.tan(pick('f') * Math.PI / 360) * tall * (1 + .07 * S.gas));
  const flare = smooth(.74, 1, S.view) * (.02 + .2 * S.free) + .12 * S.gas * smooth(.2, .3, S.view);
  bowl.b += (flare - bowl.b) * (1 - Math.exp(-dt * (flare > bowl.b ? 1.3 : 4))); bowl.s = Math.sin(bowl.b); bowl.c = Math.cos(bowl.b);
  cam.p = p; cam.t = t; cam.roll = -S.lean * .35 * close + Math.sin(S.now * .07) * .55 * smooth(.8, 1, S.view);
}

function matrices(jx, jy, lx, ly) {
  const f = unit(sub(cam.t, cam.p)); let r = unit(cross(f, [0, 1, 0])), u = cross(r, f);
  const c = Math.cos(cam.roll), s = Math.sin(cam.roll), r2 = r.map((x, i) => x * c + u[i] * s); u = u.map((x, i) => u[i] * c - r[i] * s); r = r2;
  const e = cam.p, near = .12, far = 80, h = Math.tan(cam.f / 2), a = W / H0, F = cam.focus;
  const V = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, e) - lx, -dot(u, e) - ly, dot(f, e), 1]);
  // Lens offset with the plane at distance F held still.
  const shear = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, -lx / F, -ly / F, 1, 0, 0, 0, 0, 1]);
  const Pm = new Float32Array([1 / (h * a), 0, 0, 0, 0, 1 / h, 0, 0, jx, jy, -(far + near) / (far - near), -1, 0, 0, -2 * far * near / (far - near), 0]);
  const vp = mul(Pm, mul(shear, V));
  return { vp, eye: [e[0] + r[0] * lx + u[0] * ly, e[1] + r[1] * lx + u[1] * ly, e[2] + r[2] * lx + u[2] * ly], r, u, f };
}
function invert(m) {
  const a = Array.from({ length: 4 }, (_, i) => [m[i], m[4 + i], m[8 + i], m[12 + i], ...[0, 1, 2, 3].map(j => +(i === j))]);
  for (let i = 0; i < 4; i++) {
    let p = i; for (let j = i; j < 4; j++) if (Math.abs(a[j][i]) > Math.abs(a[p][i])) p = j;
    [a[i], a[p]] = [a[p], a[i]];
    const d = a[i][i]; a[i] = a[i].map(x => x / d);
    for (let j = 0; j < 4; j++) if (j !== i) { const q = a[j][i]; a[j] = a[j].map((x, k) => x - q * a[i][k]); }
  }
  const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) o[j * 4 + i] = a[i][4 + j];
  return o;
}

// ------------------------------------------------------------------ targets

let W = 0, H0 = 0, T = null;
const Q = { scale: 1, subs: 2, lod: 1, ms: 0 };
function tex(w, h, f = gl.RGBA16F) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  return { t, fb, w, h };
}
function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2), cw = innerWidth, ch = innerHeight;
  let s = dpr * Q.scale; s = Math.min(s, Math.sqrt(3.4e6 / (cw * ch)));
  const w = Math.max(2, Math.round(cw * s)), h = Math.max(2, Math.round(ch * s));
  if (T && w === W && h === H0) return;
  if (T) { for (const x of [T.a, T.h, ...T.b]) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.fb); } gl.deleteRenderbuffer(T.z); }
  W = w; H0 = h; canvas.width = w; canvas.height = h;
  T = { a: tex(w, h), b: [] };
  T.z = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T.z); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T.z);
  T.h = tex(w, h);
  for (let i = 1; i <= 5; i++) T.b.push(tex(Math.max(2, w >> i), Math.max(2, h >> i)));
  T.fresh = true;
}

// ------------------------------------------------------------------ signwriting

// The title is painted on the boards ahead, once per turn, and wears off as we get going.
const SIGN = { at: 3.3, len: 8.2 };
{
  // Strokes in a 4 x 6 box, y down. Arcs are sampled so the letters need no font.
  const arc = (x, y, rx, ry, a, b, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(a, b, i / n) * Math.PI; return [x + Math.cos(t) * rx, y + Math.sin(t) * ry]; });
  const F = {
    E: [[[4, 0], [0, 0], [0, 6], [4, 6]], [[0, 3], [3.1, 3]]], I: [[[0, 0], [0, 6]]], H: [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
    T: [[[0, 0], [4.4, 0]], [[2.2, 0], [2.2, 6]]], O: [arc(2.3, 3, 2.3, 3, 0, 2, 30)], D: [[[0, 0], [1.4, 0], ...arc(1.4, 3, 2.6, 3, -.5, .5), [0, 6], [0, 0]]],
    G: [[...arc(2.3, 3, 2.3, 3, -.22, -1.78, 24).slice(0), [4.5, 3.4], [2.7, 3.4]]], A: [[[0, 6], [2.2, 0], [4.4, 6]], [[.85, 3.9], [3.55, 3.9]]],
    B: [[[0, 0], [2, 0], ...arc(2, 1.45, 1.6, 1.45, -.5, .5, 10), [0, 2.9]], [[2, 2.9], ...arc(2.2, 4.45, 1.9, 1.55, -.5, .5, 10), [0, 6], [0, 0]]],
    R: [[[0, 6], [0, 0], [2.2, 0], ...arc(2.2, 1.6, 1.8, 1.6, -.5, .5, 10), [0, 3.2]], [[2, 3.2], [4.1, 6]]],
    S: [[...arc(2.1, 1.55, 1.95, 1.55, -.12, -1.5, 14), ...arc(2.1, 4.45, 2.05, 1.55, -.5, .88, 14)]]
  };
  const wide = c => ({ I: 0, O: 4.6, G: 4.6, T: 4.4, A: 4.4 }[c] ?? 4);
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = 1024; c.height = 2048;
  g.lineJoin = g.lineCap = 'round';
  const lines = [['EIGHT', 0, 470], ['BOARDS', 520, 470], ['TO THE', 1050, 300], ['HORSE', 1420, 520]];
  for (const [s, y, h] of lines) {
    const gap = 2.1, W0 = [...s].reduce((w, ch) => w + (ch === ' ' ? 2.4 : wide(ch) + gap), -gap), small = s === 'TO THE';
    const sx = (small ? 620 : 850) / W0, sy = (h - 120) / 6;
    const passes = [['#1b2f6b', 84, 16, 22], ['#f2b84c', 84, 0, 0], ['#c9341d', 52, 0, 0], ['#ef6a4a', 12, -9, -10]];
    for (const [col, w, ox, oy] of passes) {
      let x = (1024 - W0 * sx) / 2;
      for (const ch of s) {
        if (ch === ' ') { x += 2.4 * sx; continue; }
        g.strokeStyle = col; g.lineWidth = w * (small ? .72 : 1);
        for (const st of F[ch]) { g.beginPath(); st.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](x + p[0] * sx + ox, y + 62 + p[1] * sy + oy)); g.stroke(); }
        x += (wide(ch) + gap) * sx;
      }
    }
  }
  const t = SIGN.tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const an = gl.getExtension('EXT_texture_filter_anisotropic');
  if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
}

// ------------------------------------------------------------------ drawing

// A day, in colours. The sun never moves (its shadows are fired into the glaze), it only changes its mind.
const DAY = [
  { t: 0, sun: [1.85, 1.50, 1.18], amb: [.52, .56, .64], top: [.98, .94, .90], mid: [.56, .54, .56], A: '#f58e62', B: '#fbcf9f', C: '#a6d3d3', D: '#58a8bf', stars: 0, night: 0 },
  { t: .26, sun: [1.80, 1.66, 1.42], amb: [.54, .60, .68], top: [.98, 1, 1], mid: [.50, .58, .64], A: '#fbe3a4', B: '#cfe6df', C: '#74b9c9', D: '#3d8cab', stars: 0, night: 0 },
  { t: .48, sun: [1.95, 1.34, .92], amb: [.46, .44, .56], top: [1, .88, .82], mid: [.60, .46, .50], A: '#ffb45a', B: '#f0776a', C: '#9a5f8e', D: '#4c4a83', stars: 0, night: .25 },
  { t: .64, sun: [.50, .56, .78], amb: [.19, .22, .36], top: [.34, .40, .58], mid: [.14, .16, .28], A: '#5a4a80', B: '#2b3570', C: '#161f4c', D: '#0b1130', stars: 1, night: 1 },
  { t: .86, sun: [.52, .58, .78], amb: [.20, .24, .38], top: [.36, .42, .60], mid: [.15, .18, .30], A: '#7a5a82', B: '#34457c', C: '#182a58', D: '#0c1638', stars: 1, night: 1 },
  { t: 1, same: 0 }
];
DAY[5] = { ...DAY[0], t: 1 };
DAY.forEach(d => { for (const k of 'ABCD') d[k] = lin(d[k]); });
const LIGHT = { L: unit([-.34, .76, .55]) };
function daylight(t) {
  t = mod(t, 1);
  let i = 0; while (i < DAY.length - 2 && t > DAY[i + 1].t) i++;
  const a = DAY[i], b = DAY[i + 1], u = smooth(0, 1, (t - a.t) / (b.t - a.t));
  for (const k in a) LIGHT[k] = Array.isArray(a[k]) ? a[k].map((x, j) => mix(x, b[k][j], u)) : mix(a[k], b[k], u);
  LIGHT.haze = LIGHT.B.map((x, j) => mix(x, LIGHT.C[j], .45));
  LIGHT.lamp = [3.2, 2.5, 1.55].map(x => x * mix(.10, 1, LIGHT.night) * S.lamp);
}
daylight(0);
const pal = new Float32Array(37 * 4);
GLAZE.forEach(([c, m], i) => pal.set([...lin(c), m], i * 4));

const cnt = new Int32Array(128), off = new Int32Array(128), ang = new Float32Array(128), fly = new Float32Array(80);
function multi(u, n) {
  gl.uniform4fv(u.u_ang, ang.subarray(0, Math.ceil(n / 4) * 4));
  if (u.u_fly) gl.uniform4fv(u.u_fly, fly);
  if (MD) MD.multiDrawElementsWEBGL(gl.TRIANGLES, cnt, 0, gl.UNSIGNED_INT, off, 0, n);
  else for (let i = 0; i < n; i++) { gl.uniform1i(u.u_id, i); gl.drawElements(gl.TRIANGLES, cnt[i], gl.UNSIGNED_INT, off[i]); }
}

const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

function common(u, M4) {
  gl.useProgram(u.p);
  gl.uniformMatrix4fv(u.u_vp, false, M4.vp); gl.uniform3fv(u.u_eye, M4.eye);
  if (u.u_pal) gl.uniform4fv(u.u_pal, pal);
  gl.uniform3fv(u.u_sun, LIGHT.sun); gl.uniform3fv(u.u_amb, LIGHT.amb); gl.uniform3fv(u.u_haze, LIGHT.haze); gl.uniform3fv(u.u_L, LIGHT.L);
  gl.uniform3fv(u.u_top, LIGHT.top); gl.uniform3fv(u.u_mid, LIGHT.mid);
  gl.uniform1f(u.u_lit, 1); gl.uniform1f(u.u_glow, 0); gl.uniform1f(u.u_wear, 1);
  gl.uniform3fv(u.u_lamp, LIGHT.lamp); gl.uniform1f(u.u_home, 0); gl.uniform3fv(u.u_lampAt, u.u_model ? [.62, .8, S.side] : surf(S.side, .8, .062).slice(0, 3));
  gl.uniform1f(u.u_paint, 0); gl.uniform1i(u.u_sign, 2);
  if (u.u_bowl) gl.uniform3f(u.u_bowl, bowl.s, bowl.c, ROWS.zMax);
}
const T4 = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const RX = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
const RY = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
const RZ = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };

// One firing of the lamp: the whole scene, frozen, with every row where that flash caught it.
function expose(m, M) {
  const g = S.frame * M + m, i8 = g % 16;
  const jx = (halton(i8 + 1, 2) - .5) * 2.1 / W, jy = (halton(i8 + 1, 3) - .5) * 2.1 / H0;
  const la = i8 * 2.39996, lr = Math.sqrt((i8 + .5) / 16) * cam.lens;
  const M4 = matrices(-jx, -jy, Math.cos(la) * lr, Math.sin(la) * lr);
  // Which flash, or, before the lamp has caught, which moment of an ordinary shutter.
  const strobed = ((g * .618034) % 1) < S.lamp, k = (g * 5) % 12;
  const flash = S.flashes[15 - k], shutter = S.th - S.r * ((g * .7548777) % 1) * .034;
  const latest = S.flashes[15];
  const fine = ((g * .5698403) % 1) - .5;

  gl.bindFramebuffer(gl.FRAMEBUFFER, T.a.fb);
  gl.viewport(0, 0, W, H0);
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
  gl.clear(gl.DEPTH_BUFFER_BIT);

  let u = P.fig;
  const day = LIGHT.sun[1] / 1.6;
  common(u, M4);
  gl.uniform1f(u.u_lift, 0);
  // Frustum planes for the sphere test.
  const v = M4.vp, planes = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => {
    const p = [0, 1, 2, 3].map(c => v[c * 4 + 3] + a * v[c * 4] + b * v[c * 4 + 1]), l = Math.hypot(p[0], p[1], p[2]);
    return p.map(x => x / l);
  });
  const eye = M4.eye, focal = H0 / (2 * Math.tan(cam.f / 2));

  ROWS.forEach((row, ri) => {
    const G = meshes.rows[ri];
    if (!G) return;
    const free = row.fig === 'finch' && S.free > 0;
    const N = row.n, pin = ((g * .381966 + ri * .29) % 1) < S.pins[ri];
    const q = S.q[ri], blur = strobed ? (pin ? 0 : smooth(1.2, 9, q)) : clamp(S.r / R0 * 1.4);
    // phi: figures that have gone by. Slot s now stands s - phi slots ahead of the rider.
    let phi = (strobed ? (pin ? Math.round(N * S.th) : flash * N) : shutter * N);
    if (strobed && !pin) phi += fine * (.012 + smooth(3.5, 9, q) / 12);
    const whole = Math.floor(phi), frac = phi - whole;
    const nowPhi = strobed ? (pin ? phi : latest * N) : 0;
    const [, low, zw, kk] = surf(row.z, row.d * .45, 0), mid = R - low, rad = row.d * .8 * kk, step = TAU / N;
    let n = 0;
    for (let j = 0; j < N; j++) {
      const pos = (j < N / 2 ? j : j - N) - frac, a = pos * step;
      const cx = Math.sin(a) * mid, cy = R - Math.cos(a) * mid;
      let ok = true;
      if (!free) for (const p of planes) if (p[0] * cx + p[1] * cy + p[2] * zw + p[3] < -rad) { ok = false; break; }
      if (!ok) continue;
      const dist = Math.hypot(cx - eye[0], cy - eye[1], zw - eye[2]), px = row.d * kk * focal / dist * Q.lod;
      const lod = px > 215 ? 0 : px > 62 ? 1 : 2;
      // Between flashes the eye fills in: older exposures show the pose that stands there now.
      const slot = strobed ? Math.round(pos + nowPhi + .01) : (j < N / 2 ? j : j - N) + whole;
      let loop = mod(slot / row.cyc + row.off, 1);
      if (free) {
        // They go one after another, and once they are up they only fly.
        const f = fly[n] = smooth(0, .42, S.free - .58 * mod(mod(slot, N) * .618034, 1));
        if (f > .02) loop = .07 + .46 * mod(slot / 20 + row.off, 1);
      }
      const pose = Math.floor(loop * row.poses + 1e-6);
      ang[n] = a; cnt[n] = G.count[lod][pose]; off[n] = G.first[lod][pose];
      n++;
    }
    if (!n) return;
    if (free) { u = P.flock; common(u, M4); gl.uniform1f(u.u_lift, 0); gl.uniform1f(u.u_t, S.now); }
    gl.bindVertexArray(G.vao);
    const b = lin(row.ground);
    const lv = LIGHT.sun[1] / 1.6;
    gl.uniform3f(u.u_bounce, (b[0] * .85 + .06) * lv, (b[1] * .85 + .05) * lv, (b[2] * .85 + .05) * lv);
    gl.uniform1f(u.u_unit, 2); gl.uniform1f(u.u_scale, row.d); gl.uniform1f(u.u_z, row.z); gl.uniform1f(u.u_cells, 0);
    gl.uniform1f(u.u_blur, blur); gl.uniform1f(u.u_lit, S.lit[ri]);
    gl.uniform1f(u.u_home, row.fig === 'keep' ? LIGHT.night : 0);
    multi(u, n);
    if (free) { u = P.fig; gl.useProgram(u.p); }
  });

  // Boards, beads, rims.
  const phiR = (strobed ? flash : shutter) * 48;
  gl.uniform3f(u.u_bounce, .62 * day, .5 * day, .36 * day); gl.uniform1f(u.u_lit, 1);
  gl.uniform1f(u.u_unit, 8); gl.uniform1f(u.u_scale, 1); gl.uniform1f(u.u_z, 0);
  for (let j = 0; j < RING; j++) ang[j] = j / RING * TAU;
  gl.uniform1f(u.u_cells, 48); gl.uniform1f(u.u_phi, mod(phiR + (strobed ? fine * smooth(3.5, 9, S.q[0]) / 12 : 0), 48)); gl.uniform1f(u.u_blur, strobed ? smooth(1.2, 9, S.q[0]) : clamp(S.r / R0 * 1.4));
  gl.uniform1f(u.u_paint, 1 - smooth(.10, .5, S.r / R0)); gl.uniform2f(u.u_paintAt, SIGN.at, SIGN.len);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, SIGN.tex); gl.activeTexture(gl.TEXTURE0);
  gl.bindVertexArray(meshes.road.vao); cnt.fill(meshes.road.count[0]); off.fill(0); multi(u, RING);
  gl.uniform1f(u.u_cells, 0); gl.uniform1f(u.u_blur, 0); gl.uniform1f(u.u_paint, 0);
  gl.bindVertexArray(meshes.ring.vao); cnt.fill(meshes.ring.count[0]); multi(u, RING);

  // Rider.
  const pt = meshes.parts;
  if (pt.body && pt.head && pt.wheel && pt.shadow) {
    const uf = u;
    gl.uniform1f(uf.u_unit, 2); gl.uniform1f(uf.u_z, S.side); gl.uniform1f(uf.u_cells, 48); gl.uniform1f(uf.u_lift, .004);
    gl.uniform1f(uf.u_blur, strobed ? smooth(1.2, 9, S.q[0]) * .7 : clamp(S.r / R0));
    ang[0] = 0; cnt[0] = pt.shadow.count[0]; off[0] = 0;
    gl.bindVertexArray(pt.shadow.vao); multi(uf, 1);
    const st = stage(), Mr = { vp: mul(M4.vp, st.m), eye: st.back(M4.eye) };
    u = P.rider; common(u, Mr);
    gl.uniform3f(u.u_bounce, .62 * day, .5 * day, .36 * day); gl.uniform1f(u.u_unit, 2); gl.uniform1f(u.u_blur, 0);
    gl.uniform1f(u.u_glow, S.lamp * 5);
    const buzz = Math.sin(S.now * 150) * .0015 * (S.r / R0);
    const base = mul(T4(0, -.012 + buzz, S.side), mul(RX(S.lean), RZ(.02 * S.gas)));
    const part = (name, mm) => { gl.uniformMatrix4fv(u.u_model, false, mm); gl.bindVertexArray(pt[name].vao); gl.drawElements(gl.TRIANGLES, pt[name].count[0], gl.UNSIGNED_INT, 0); };
    part('body', base);
    const roll = -(strobed ? flash : shutter) * TAU * R / .318;
    part('wheel', mul(base, mul(T4(.58, .315, 0), RZ(roll)))); part('wheel', mul(base, mul(T4(-.58, .315, 0), RZ(roll))));
    const neck = mul(base, T4(.045, 1.31, 0));
    part('head', mul(neck, mul(RY(S.headYaw), RZ(-.06))));
    u = P.scarf; common(u, Mr);
    gl.uniform3f(u.u_bounce, .62 * day, .5 * day, .36 * day); gl.uniform1f(u.u_blur, .15);
    gl.uniformMatrix4fv(u.u_model, false, mul(base, T4(-.03, 1.27, 0)));
    gl.uniform1f(u.u_t, S.now - m / M / 60); gl.uniform1f(u.u_speed, Math.min(1, S.r / R0));
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 82);
  }

  u = P.sky; gl.useProgram(u.p); gl.depthFunc(gl.LEQUAL); gl.depthMask(false);
  gl.uniformMatrix4fv(u.u_inv, false, invert(M4.vp));
  for (const k of 'ABCD') gl.uniform3fv(u['u_sky' + k], LIGHT[k]);
  gl.uniform1f(u.u_stars, LIGHT.stars);
  gl.uniform1f(u.u_spin, S.spin); gl.uniform1f(u.u_smear, smooth(0, .22, S.r));
  gl.bindVertexArray(null);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.depthFunc(gl.LESS); gl.depthMask(true);

  // Let the eye keep it.
  u = P.eye; gl.useProgram(u.p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.h.fb);
  gl.disable(gl.DEPTH_TEST);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.a.t); gl.uniform1i(u.t, 0);
  const keep = (tau) => 1 - Math.exp(-S.dt / tau / M);
  if (T.fresh) { gl.uniform2f(u.u_k, 1, 1); T.fresh = false; } else { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.uniform2f(u.u_k, keep(Q.sharp), keep(.13)); }
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.disable(gl.BLEND);
}
Q.sharp = .02;

function present() {
  const pass = (u, src, dst, f) => {
    gl.useProgram(u.p); gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null); gl.viewport(0, 0, dst ? dst.w : W, dst ? dst.h : H0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(u.t, 0); f && f(); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  gl.bindVertexArray(null);
  T.b.forEach((b, i) => { const s = i ? T.b[i - 1] : T.h; pass(P.down, s, b, () => { gl.uniform2f(P.down.u_px, .5 / s.w * 1.5, .5 / s.h * 1.5); gl.uniform1f(P.down.u_first, i ? 0 : 1); }); });
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  for (let i = T.b.length - 1; i > 0; i--) pass(P.up, T.b[i], T.b[i - 1], () => gl.uniform2f(P.up.u_px, 1 / T.b[i].w, 1 / T.b[i].h));
  gl.disable(gl.BLEND);
  pass(P.post, T.h, null, () => {
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.b[0].t); gl.uniform1i(P.post.b, 1);
    gl.uniform1f(P.post.u_t, S.now); gl.uniform1f(P.post.u_exp, .92);
  });
}

function render(dt) {
  S.dt = Math.max(dt, 1 / 240);
  resize(); aim(dt); daylight(S.day);
  // Focus on the row trackside, on the rider from the saddle, on the whole barrel from outside.
  const far = Math.hypot(...sub(cam.p, [0, 1, 0])), by = Math.hypot(...sub(cam.p, [0, .4 * cam.d, cam.z]));
  cam.focus = Math.max(.8, mix(mix(by, 3.9, smooth(0, .25, S.view)), far, smooth(.25, .5, S.view)));
  // Before the start, focus on the lettering.
  cam.focus = mix(8, cam.focus, smooth(.3, .9, S.ride ? S.rideT / RUNUP : 0));
  cam.lens = mix(.022, .05, smooth(.2, 1, S.view));
  const M = Q.subs;
  for (let m = 0; m < M; m++) expose(m, M);
  S.frame++;
  present();
}
