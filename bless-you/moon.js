// The Moon: a height map with seas, craters and (when it wakes) a face, relief-marched
// onto a sphere. Output is tone + surface position; press.js turns that into one spiral line.
(() => {
const NOISE = `
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
vec2 hash2(vec2 p){ float n = hash(p); return vec2(n, hash(p+n+7.1)); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
`;
BY.NOISE = NOISE;

// Lambert azimuthal map: Q is almost the plain disc position near the middle, and still
// covers well past the limb so the head can turn.
const MAP = `
const float SPAN = 1.75;
vec3 dirOf(vec2 Q){ float r2 = min(dot(Q,Q), 3.99); return vec3(Q*sqrt(1.-r2*.25), 1.-r2*.5); }
vec2 mapOf(vec3 d){ return d.xy*sqrt(2./(1.+max(d.z,-.98))); }
vec2 texOf(vec2 Q){ return Q/(2.*SPAN)+.5; }
`;

const CRATERS = NOISE + MAP + `
in vec2 uv; out vec4 o;
uniform vec4 uBig[14];
float prof(float d){ float bowl = d<1. ? -(1.-d*d)*.9 : 0.; return bowl + .55*exp(-pow((d-1.)/.22,2.)) + .1*exp(-max(d-1.,0.)*2.5); }
void main(){
  vec2 Q = (uv-.5)*2.*SPAN;
  float h = 0., alb = 0.;
  float sc = 5.5, amp = .017;
  for(int o1=0;o1<4;o1++){
    vec2 g = Q*sc + float(o1)*17.3, c = floor(g);
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 id = c+vec2(x,y), r = hash2(id);
      float keep = step(.42, hash(id+3.7));
      float rad = mix(.13,.4,pow(hash(id+9.1),2.5));
      float d = length(g-id-.2-.6*r)/rad;
      if(d<3.) h += keep*amp*rad*2.4*prof(d);
    }
    sc *= 1.95; amp *= .56;
  }
  for(int i=0;i<14;i++){
    vec4 b = uBig[i];
    vec2 v = Q-b.xy; float d = length(v)/b.z;
    if(d<3.5) h += b.z*.24*prof(d)*mix(1.,.4,step(.05,b.z)) + (d<.22? b.z*.12*(1.-d/.22):0.);
    if(b.w>0.){
      float a = atan(v.y,v.x);
      float ray = pow(vnoise(vec2(a*5.+b.x*40., 1.)),3.)*1.9 + pow(vnoise(vec2(a*13.+b.y*30., 4.)),4.)*1.6;
      alb += b.w*ray*exp(-d*.13)*smoothstep(.8,1.8,d) + b.w*.5*exp(-d*.8);
    }
  }
  h += (fbm(Q*7.)-.5)*.012;
  // the ragged coastline of every sea, baked once
  vec2 w = vec2(fbm(Q*3.1+3.), fbm(Q*3.1+19.))-.48, w2 = vec2(fbm(Q*11.+5.), fbm(Q*11.+31.))-.48;
  o = vec4(h, alb, w*.16+w2*.05);
}`;

const FACE = `
uniform float uFace, uLidL, uLidR, uBrow, uFrown, uSniff, uOpen, uSmile, uPuff;
uniform vec2 uGaze;
float g2(vec2 p, vec2 c, vec2 r){ vec2 d=(p-c)/r; return exp(-dot(d,d)); }
float dome(vec2 p, vec2 c, vec2 r){ vec2 d=(p-c)/r; return sqrt(max(0.,1.-dot(d,d))); }
float smax(float a, float b, float k){ float h=max(k-abs(a-b),0.)/k; return max(a,b)+h*h*k*.25; }
float seg(vec2 p, vec2 a, vec2 b){ vec2 ba=b-a, pa=p-a; return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.,1.)); }
// x = relief height, y = ink darkness painted on the skin
vec2 face(vec2 p){
  float sx = p.x<0. ? -1. : 1.;
  p /= 1.13; vec2 q = vec2(abs(p.x), p.y);
  float lid = p.x<0. ? uLidL : uLidR;
  float h = 0., ink = 0.;

  // skull: brow plane, temples, muzzle, jaw
  h += .070*g2(q, vec2(0.,.50), vec2(.46,.26));
  h -= .030*g2(q, vec2(.56,.30), vec2(.14,.26));
  h += .060*g2(q, vec2(0.,-.34), vec2(.30,.24));
  h += .052*g2(q, vec2(.0,-.62), vec2(.19,.11));
  h -= .020*g2(q, vec2(0.,-.485), vec2(.15,.035));
  // cheeks; smiling lifts and rounds them, puffing fills them
  vec2 ck = vec2(.385, -.075+.045*max(uSmile,0.));
  h += (.075+.035*max(uSmile,0.))*g2(q, ck, vec2(.19,.15));
  h += .085*uPuff*g2(q, vec2(.36,-.27), vec2(.17,.17));
  h -= .022*(1.-uPuff)*g2(q, vec2(.42,-.33), vec2(.12,.16));

  // brow ridge
  float bl = uBrow*.055 - uFrown*.035*smoothstep(.36,.08,q.x) + .012*sx*uBrow;
  float by = .335+bl - .55*pow(q.x-.24,2.) - .10*max(q.x-.30,0.);
  float bm = smoothstep(.02,.12,q.x)*smoothstep(.50,.34,q.x);
  h += .050*exp(-pow((q.y-by)/.058,2.))*bm;
  float hair = exp(-pow((q.y-by-.008)/(.030-.030*max(q.x-.2,0.)),2.))*smoothstep(.065,.12,q.x)*smoothstep(.45,.33,q.x);
  hair *= .65+.5*sin((q.x*1.0+(q.y-by)*1.4)*190.+sin(q.x*60.)*1.4);
  ink += .75*clamp(hair,0.,1.); h += .010*hair;
  // frown pleats and forehead furrows
  h -= .020*uFrown*exp(-pow((q.x-.045)/.013,2.))*smoothstep(.20,.27,q.y)*smoothstep(.46,.36,q.y);
  float fur = max(uBrow,0.);
  h += .009*fur*sin((q.y+.25*q.x*q.x)*95.)*g2(q, vec2(0.,.53), vec2(.30,.09));

  // eye: socket, ball, lids
  vec2 ec = vec2(.258,.175);
  h -= .085*g2(q, ec+vec2(-.01,.012), vec2(.165,.095));
  h -= .040*g2(q, vec2(.105,.19), vec2(.05,.07));
  vec2 e = (q-ec)/vec2(.128,.100);
  float ball = dome(q, ec, vec2(.135,.118));
  float base = h;
  float eyeh = -.052+.092*ball;
  float open = 1.-lid;
  float almond = 1.-e.x*e.x*.92;                       // 1 mid-eye, 0 at the corners
  float up = mix(-.40,.62,open)*almond + .06*e.x - .06; // upper lid line
  float lo = -(.40+.05*uPuff-.30*max(uSmile,0.)*.6)*almond - .06;
  lo = min(lo, up-.0);
  float inEye = smoothstep(.0,.05,up-e.y)*smoothstep(.0,.05,e.y-lo)*step(abs(e.x),1.04)*step(.01,open);
  float lidh = -.030+.098*dome(q, ec, vec2(.158,.142));
  float skin = smax(base, lidh, .035);
  // crease above the upper lid
  skin -= .016*exp(-pow((e.y-(.80*almond+.10-.25*lid+.12))/.10,2.))*smoothstep(1.2,.8,abs(e.x));
  h = mix(skin, max(eyeh,base-.01), inEye);
  // lash line
  float lash = exp(-pow((e.y-up)/.075,2.))*smoothstep(1.10,.95,abs(e.x));
  ink += .85*lash;
  ink += .35*exp(-pow((e.y-lo)/.06,2.))*smoothstep(1.05,.8,abs(e.x))*open;
  // iris follows gaze in both eyes, so undo the mirror
  vec2 ic = ec*vec2(sx,1.) + uGaze*vec2(.050,.034);
  float ir = length((p-ic)*vec2(1.,1.04))/.060;
  float iris = smoothstep(1.06,.98,ir)*(.62+.34*smoothstep(.72,.96,ir)+.12*sin(atan(p.y-ic.y,p.x-ic.x)*22.));
  iris = max(iris, smoothstep(.47,.40,ir));
  iris *= 1.-smoothstep(.24,.17,length(p-ic-vec2(-.021,.023))/.06*.9);
  ink = mix(ink, iris, inEye*(1.-lash));
  h += .010*inEye*smoothstep(1.1,.6,ir);
  // bag under the eye and crow's feet
  h -= .012*exp(-pow((e.y+.95-.35*e.x*e.x)/.16,2.))*smoothstep(1.2,.6,abs(e.x));
  float sq = max(uSmile,0.)*.6+uFrown*.6+lid*.15;
  vec2 cf = q-vec2(.40,.17); float ca = atan(cf.y,cf.x);
  h += .010*sq*sin(ca*13.)*g2(cf, vec2(.055,0.), vec2(.06,.07));

  // nose
  float up2 = uSniff*.020;
  float t = clamp((.30-q.y)/.36,0.,1.);
  float nw = mix(.040,.066,t*t)+.012*g2(q,vec2(0.,.10),vec2(1.,.06));
  float nh = mix(.030,.168,pow(t,1.15))+.010*exp(-pow((q.y-.10)/.05,2.));
  float bridge = nh*exp(-pow(q.x/nw,2.)*.85)*smoothstep(-.125,-.055,q.y-up2)*smoothstep(.40,.22,q.y);
  h = smax(h, h*.35+bridge, .05);
  float tip = .118+.108*dome(q, vec2(0.,-.050+up2), vec2(.088,.080));
  h = smax(h, tip*step(length((q-vec2(0.,-.05+up2))/vec2(.088,.08)),1.), .055);
  vec2 ac = vec2(.092+.020*uSniff, -.082+up2*1.3);
  float ala = .045+.088*dome(q, ac, vec2(.052+.007*uSniff,.056));
  h = smax(h, ala*step(length((q-ac)/vec2(.052+.007*uSniff,.056)),1.), .035);
  h -= .020*exp(-pow((length((q-ac)/vec2(1.,1.1))-.066)/.013,2.))*smoothstep(.07,.11,q.x)*smoothstep(-.16,-.09,q.y);
  vec2 nc = vec2(.052+.012*uSniff, -.120+up2);
  float nos = g2(q, nc, vec2(.026+.012*uSniff,.018+.009*uSniff));
  h -= .110*nos; ink += 1.15*smoothstep(.25,.75,nos);
  // wrinkled nose
  h += .009*uFrown*sin((q.y+q.x*.9)*120.)*g2(q, vec2(.05,.12), vec2(.06,.08));

  // smile fold from wing of nose to corner of mouth
  float mw = .185+.045*uSmile-.055*uOpen;
  float cy = -.335+.045*uSmile;
  vec2 mc = vec2(mw, cy);
  float fold = seg(q, vec2(.128,-.085), vec2(mw+.055, cy+.045));
  h -= (.016+.018*abs(uSmile)+.012*uFrown)*exp(-pow(fold/.022,2.));
  h += .014*exp(-pow((seg(q, vec2(.165,-.07), vec2(mw+.10, cy+.06)))/.045,2.));
  // philtrum
  h -= .012*g2(q, vec2(0.,-.205), vec2(.016,.040));
  h += .010*g2(q, vec2(.028,-.205), vec2(.014,.045));

  // mouth: a gap that opens around a curved line
  float x = clamp(q.x/mw,0.,1.);
  float line = mix(-.340-.02*uOpen, cy, x*x) - .008*cos(x*9.)*(1.-x);
  float arch = pow(max(0.,1.-x*x*x), .5);
  float gap = uOpen*.118*arch;
  float topY = line+gap*.45, botY = line-gap*1.45;
  float ul = (.050-.012*uSmile)*(1.-x*x)*(1.-.22*exp(-pow(q.x/.022,2.)))+.004;
  float ll = (.068-.010*uSmile)*pow(1.-x*x,.6)+.002;
  float inM = smoothstep(mw+.004, mw-.012, q.x);
  float u = (q.y-topY)/ul, l = (botY-q.y)/ll;
  float lipU = inM*step(0.,u)*.030*smoothstep(1.15,.25,u)*(.55+.45*smoothstep(0.,.45,u))*(1.-x*x*.8);
  float lipL = inM*step(0.,l)*.044*smoothstep(1.35,.35,l)*(.18+.82*smoothstep(0.,.42,l))*(1.-x*x*.85);
  h += lipU + lipL;
  ink += .17*inM*(step(0.,u)*smoothstep(1.05,.9,u)+.35*step(0.,l)*smoothstep(1.05,.8,l));
  float cut = exp(-pow((q.y-line)/.009,2.))*smoothstep(mw+.025,mw-.02,q.x)*(1.-smoothstep(0.,.02,gap));
  h -= .030*cut; ink += .85*cut;
  float hole = inM*smoothstep(0.,.008,topY-q.y)*smoothstep(0.,.008,q.y-botY)*step(.003,gap);
  h = mix(h, .015, hole); ink = mix(ink, 1.25, hole);
  // teeth: a pale row under the upper lip, and a tongue, when the mouth is well open
  float th = hole*smoothstep(.40,.70,uOpen)*smoothstep(.040,.034,topY-q.y)*smoothstep(mw*.80,mw*.74,q.x);
  ink = mix(ink, .05+.8*smoothstep(.42,.5,abs(fract(q.x/.042)-.5)), th);
  float tg = hole*smoothstep(.5,.8,uOpen)*smoothstep(1.,.8,length((q-vec2(0.,-.335-.19*uOpen))/vec2(.085,.055)));
  ink = mix(ink, .62, tg);
  // corner dimple
  h -= .016*g2(q, mc+vec2(.016,.0), vec2(.030,.030));
  return vec2(h, ink);
}`;

const HEIGHT = NOISE + MAP + FACE + `
in vec2 uv; out vec4 o;
uniform sampler2D uCraters;
uniform vec4 uSea[12];   // xy centre, zw radii in map units
uniform float uSeaRot[12];
uniform float uBlush;
void main(){
  vec2 Q = (uv-.5)*2.*SPAN;
  vec4 c = texture(uCraters, uv);
  // seas: ragged ellipses
  float sea = 0.;
  for(int i=0;i<12;i++){
    vec2 d = Q-uSea[i].xy + c.zw;
    float cs = cos(uSeaRot[i]), sn = sin(uSeaRot[i]);
    d = mat2(cs,-sn,sn,cs)*d/uSea[i].zw;
    sea = max(sea, smoothstep(1.12,.80,length(d)));
  }
  float mask = uFace*smoothstep(.96,.62,length((Q-vec2(0.,-.02))*vec2(1.12,1.)));
  float h = c.x*(1.-.80*sea)*(1.-.86*mask) - .010*sea;
  float ink = sea*(.60-.36*mask)*(1.+(c.z+c.w)*2.2) - c.y*.34*(1.-.7*mask);
  if(uFace>.001){
    vec2 f = face(Q);
    h += f.x*mask; ink += f.y*mask*smoothstep(.55,.95,uFace);
  }
  float blush = uBlush*mask*(g2(vec2(abs(Q.x),Q.y), vec2(.40,-.08), vec2(.16,.11)));
  o = vec4(h, ink, blush, 1.);
}`;

const RELIEF = MAP + `
in vec2 uv; out vec4 o;
uniform sampler2D uHeight;
uniform mat3 uRot;      // head turn, local -> view
uniform vec3 uLight;
uniform float uFace;
vec4 H(vec3 d){ return textureLod(uHeight, texOf(mapOf(d)), 0.); }
void main(){
  vec2 s = (uv-.5)*2.1;
  float r2 = dot(s,s);
  float edge = min(1., .9985/sqrt(max(r2,1e-6)));
  s *= edge; r2 = dot(s,s);
  mat3 inv = transpose(uRot);
  vec3 P = vec3(s, sqrt(max(0.,1.-r2)));
  if(uFace>.001 && r2<.86){
    // march the relief front to back, then refine
    float zA = sqrt(max(0.,1.24*1.24-r2)), zB = sqrt(max(0.,.90*.90-r2));
    zB = max(zB, P.z-.22);
    float dz = (zA-zB)/22., z = zA, pf = 1., pz = zA;
    for(int i=0;i<23;i++){
      vec3 p = vec3(s,z); float l = length(p);
      float f = l-1.-H(inv*p/l).x;
      if(f<0.){ z = mix(z, pz, clamp(f/(f-pf),0.,1.)); break; }
      pf = f; pz = z; z -= dz;
    }
    P = vec3(s,z);
  }
  vec3 L0 = inv*uLight, d = inv*normalize(P);
  vec2 Q = mapOf(d);
  vec4 c = textureLod(uHeight, texOf(Q), 0.);
  float e = .0055;
  #define PT(q) (dirOf(q)*(1.+textureLod(uHeight, texOf(q), .5).x))
  vec3 n = normalize(cross(PT(Q+vec2(e,0.))-PT(Q-vec2(e,0.)), PT(Q+vec2(0.,e))-PT(Q-vec2(0.,e))));
  float lam = dot(n, L0);
  // cast shadow
  vec3 p = d*(1.+c.x), st = L0*.021;
  float sh = 1.;
  p += n*.006;
  for(int i=1;i<17;i++){
    p += st;
    float l = length(p);
    float g = l-1.-H(p/l).x;
    sh = min(sh, 1.+g*46./float(i)*1.6);
  }
  sh = clamp(sh, 0., 1.);
  float hb = textureLod(uHeight, texOf(Q), 5.).x, hc = textureLod(uHeight, texOf(Q), 3.6).x;
  float ao = clamp(1.-7.*max(0.,hb-c.x)-9.*max(0.,hc-c.x), 0., 1.);
  float limb = clamp(dot(uRot*n, vec3(0.,0.,1.)), 0., 1.);
  float lit = .13 + .87*smoothstep(-.12,1.02,lam)*mix(.30,1.,sh);
  lit *= mix(.55,1.,ao)*mix(.72,1.,smoothstep(0.,.45,limb));
  vec3 hv = normalize(uLight+vec3(0.,0.,1.));
  float spec = pow(max(dot(uRot*n,hv),0.),38.)*.30*sh*uFace;
  float tone = 1.-lit*(1.-clamp(c.y,-.4,1.)) - spec;
  o = vec4(mapOf(d), clamp(tone,0.,1.), c.z);
}`;

BY.SEAS = [
  // name, English, map x, y, radii, tilt
  ['Mare Imbrium', 'Sea of Showers', -.23, .56, .33, .29, .2],
  ['Mare Serenitatis', 'Sea of Serenity', .27, .48, .19, .18, 0],
  ['Mare Tranquillitatis', 'Sea of Tranquility', .53, .16, .27, .20, -.3],
  ['Mare Crisium', 'Sea of Crises', .93, .33, .14, .13, 0],
  ['Mare Fecunditatis', 'Sea of Plenty', .86, -.15, .15, .22, .1],
  ['Mare Nectaris', 'Sea of Nectar', .59, -.28, .11, .11, 0],
  ['Mare Nubium', 'Sea of Clouds', -.27, -.38, .22, .18, .3],
  ['Mare Humorum', 'Sea of Moisture', -.62, -.44, .13, .12, 0],
  ['Oceanus Procellarum', 'Ocean of Storms', -.82, .22, .22, .44, -.15],
  ['Mare Frigoris', 'Sea of Cold', .0, .92, .52, .065, 0],
  ['Mare Vaporum', 'Sea of Vapours', .07, .24, .10, .08, 0],
  ['Palus Putredinis', 'Marsh of Rot', -.40, -.10, .13, .10, .4],
];

const BIG = [ // named craters: x, y, radius, ray strength
  -.14, -.70, .055, 1.0,  -.34, .17, .050, .75,  -.61, .14, .026, .7,  -.73, .42, .022, .9,
  -.10, .80, .052, 0,     1.02, -.17, .070, 0,   .92, -.46, .085, .1,  -.12, -.88, .125, 0,
  -.03, -.16, .075, 0,    -.03, -.26, .055, 0,   .43, -.42, .050, 0,   .42, -.20, .050, 0,
  -.30, -.72, .050, 0,    .70, .75, .045, .35,
];

BY.Moon = class {
  constructor(gl) {
    this.gl = gl;
    const S = 1024;
    this.height = BY.target(gl, S, S, 'rgba16f', { mips: true });
    this.craters = BY.target(gl, S, S, 'rgba16f');
    this.G = BY.target(gl, 640, 640, 'rgba16f');
    this.pH = BY.program(gl, BY.QUAD, HEIGHT);
    this.pR = BY.program(gl, BY.QUAD, RELIEF);
    const pC = BY.program(gl, BY.QUAD, CRATERS);
    BY.pass(gl, pC, { uBig: BIG }, this.craters);
    gl.deleteProgram(pC.p);
    this.sea = new Float32Array(48);
    this.seaRot = new Float32Array(12);
    // expression, driven by main.js
    this.f = { face: 0, lidL: 1, lidR: 1, brow: 0, frown: 0, sniff: 0, open: 0, smile: 0, puff: 0, blush: 0, gx: 0, gy: 0, yaw: 0, pitch: 0, roll: 0 };
  }
  resize(px) {
    px = Math.max(256, Math.min(900, Math.round(px)));
    if (Math.abs(px - this.G.w) < 24) return;
    this.G.free();
    this.G = BY.target(this.gl, px, px, 'rgba16f');
  }
  rotation() {
    const { yaw, pitch, roll } = this.f;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    // R = Ry * Rx * Rz, column major
    return [
      cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr,
      -cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr,
      sy * cp, -sp, cy * cp,
    ];
  }
  render(light) {
    const { gl, f } = this;
    const u = {
      uCraters: this.craters, uSea: this.sea, uSeaRot: this.seaRot, uFace: f.face, uLidL: f.lidL, uLidR: f.lidR,
      uBrow: f.brow, uFrown: f.frown, uSniff: f.sniff, uOpen: f.open, uSmile: f.smile, uPuff: f.puff,
      uBlush: f.blush, uGaze: [f.gx, f.gy],
    };
    // Only redraw what moved: everything while seas drift, just the face while it pulls one, else nothing.
    const seaKey = this.sea.join(), poseKey = [f.face, f.lidL, f.lidR, f.brow, f.frown, f.sniff, f.open, f.smile, f.puff, f.blush, f.gx, f.gy, f.yaw, f.pitch, f.roll, this.G.w, ...light].map(x => x.toFixed(4)).join();
    const drift = seaKey !== this.seaKey;
    if (!drift && poseKey === this.poseKey) return;
    this.seaKey = seaKey; this.poseKey = poseKey;
    if (drift || f.face > .0005 || this.hadFace) {
      const S = this.height.w, a = Math.floor(S * .22), b = Math.ceil(S * .56);
      if (!drift) { gl.enable(gl.SCISSOR_TEST); gl.scissor(a, a, b, b); }
      BY.pass(gl, this.pH, u, this.height);
      gl.disable(gl.SCISSOR_TEST);
      gl.bindTexture(gl.TEXTURE_2D, this.height.tex);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.hadFace = f.face > .0005;
    }
    BY.pass(gl, this.pR, { uHeight: this.height, uRot: this.rotation(), uLight: light, uFace: f.face }, this.G);
  }
};
})();
