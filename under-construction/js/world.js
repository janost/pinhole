// The meadow behind the web: sky, mist, trees, grass, and a few thousand webs that belong to somebody else.
import { gl, program, buffer, vao, target, picture, screen, clamp, mix, smooth, norm, random, perspective, look } from './gl.js';
import { weeds, trees, webs, GREETINGS, CELLS } from './plants.js';

// Light by height of the sun in degrees. Colours are linear and go above 1.
const SKY = [
  { e: -14, zen: [.004,.008,.022], mid: [.008,.018,.045], hor: [.020,.036,.070], away: [.010,.020,.045], glow: [0,0,0],       amb: [.010,.017,.036], mist: [.014,.027,.056], sun: [0,0,0] },
  { e: -8,  zen: [.012,.028,.085], mid: [.040,.080,.190], hor: [.240,.200,.250], away: [.050,.080,.170], glow: [.05,.03,.03], amb: [.030,.050,.100], mist: [.070,.090,.165], sun: [0,0,0] },
  { e: -3,  zen: [.045,.095,.260], mid: [.230,.270,.460], hor: [1.15,.560,.360], away: [.300,.280,.420], glow: [.60,.24,.12], amb: [.100,.120,.200], mist: [.340,.290,.370], sun: [0,0,0] },
  { e: .4,  zen: [.070,.160,.420], mid: [.360,.390,.600], hor: [2.10,.980,.440], away: [.480,.400,.530], glow: [2.2,.90,.32], amb: [.150,.180,.260], mist: [.430,.370,.460], sun: [8.8,3.8,1.25] },
  { e: 4,   zen: [.110,.250,.600], mid: [.520,.610,.840], hor: [2.40,1.48,.820], away: [.660,.640,.760], glow: [2.6,1.45,.66], amb: [.250,.290,.370], mist: [.640,.580,.600], sun: [12.,7.4,3.7] },
  { e: 10,  zen: [.200,.400,.800], mid: [.720,.900,1.10], hor: [1.90,1.60,1.25], away: [.900,1.00,1.15], glow: [2.2,1.70,1.1], amb: [.450,.520,.620], mist: [.950,.960,.980], sun: [13.,10.,6.8] },
];
function light(e) {
  let i = 0;
  while (i < SKY.length - 2 && e > SKY[i + 1].e) i++;
  const a = SKY[i], b = SKY[i + 1], t = clamp((e - a.e) / (b.e - a.e)), o = {};
  for (const k in a) if (k !== 'e') o[k] = a[k].map((x, j) => mix(x, b[k][j], t));
  return o;
}

const LAND = `
float land(float x, float z){ float d=-z; return .28*sin(x*.13+.7)*sin(d*.11+.4)+.1*sin(x*.41+d*.23)-5.2*smoothstep(10.,80.,d)+10.*smoothstep(120.,300.,d); }`;
const landJS = (x, z) => { const d = -z; return .28 * Math.sin(x * .13 + .7) * Math.sin(d * .11 + .4) + .1 * Math.sin(x * .41 + d * .23) - 5.2 * smooth(10, 80, d) + 10 * smooth(120, 300, d); };

const AIR = LAND + `
uniform vec3 uSun,uZen,uMid,uHor,uAway,uGlow,uAmb,uMist,uSunCol,uEye; uniform float uTime,uFog;
vec3 sky(vec3 d){
  float h=max(d.y,0.), mu=max(dot(d,uSun),0.), s=pow(.5+.5*dot(normalize(d.xz+1e-5),normalize(uSun.xz)),6.);
  vec3 c=mix(mix(uAway,uHor,s),uMid,1.-exp(-h*mix(7.,10.,s))); c=mix(c,uZen,1.-exp(-h*2.6));
  return c+uGlow*(pow(mu,10.)*.16+pow(mu,70.)*.36+pow(mu,900.)*1.4);
}
// Mist pools in the hollow. Returns how much of the view gets through.
float clear(vec3 p){
  vec3 q=p-uEye; float D=length(q), H=2.1, a=exp(-(uEye.y+4.6)/H), b=exp(-(p.y+4.6)/H), k=q.y/H;
  float m=abs(k)<.01?a:(a-b)/k;
  return exp(-D*(.085*m+.0026)*uFog);
}
vec3 mist(vec3 d){
  float mu=max(dot(d,uSun),0.);
  return mix(uMist, sky(normalize(vec3(d.x,.03,d.z))), .55)+uSunCol*(pow(mu,6.)*.035+pow(mu,60.)*.07);
}
vec3 haze(vec3 c, vec3 p){ return mix(mist(normalize(p-uEye)),c,clear(p)); }
`;
const CAM = `
uniform mat4 uView,uProj; uniform float uFish;
vec4 project(vec3 p){
  vec4 v=uView*vec4(p,1.); if(uFish<.5) return uProj*v;
  float d=length(v.xyz); vec3 n=v.xyz/d; float th=acos(clamp(-n.z,-1.,1.));
  return vec4(n.xy/max(length(n.xy),1e-5)*th/1.5708, clamp(d/400.,0.,1.)*2.-1., 1.);
}`;
// What you play travels out through the meadow in rings. How bright they are now at each distance is worked out once a
// frame and kept in a small texture, because the grass, the webs and the drops all ask.
const RING = `
uniform sampler2D uRing;
vec4 ring(float d){ return texture(uRing,vec2(log(max(d,1.5))/6.,.5)); }`;
const RN = 256;
// rings: when each one started, how strong it is, its colour
function ripple(rings, now, out) {
  out.fill(0);
  for (let i = 0; i < rings.length; i += 4) {
    const a = now - rings[i]; if (a < 0 || a > 6.5 || !rings[i + 1]) continue;
    const front = Math.log(1.8) + a * 1.05, k0 = rings[i + 1] * Math.exp(-a * .16), hue = [0, .33, .67].map((h, j) => mix([1, .93, .82][j], .6 + .4 * Math.cos(6.283 * (rings[i + 2] + h)), .45));
    for (let x = Math.max(0, (front - .4) / 6 * RN | 0), e = Math.min(RN, (front + .4) / 6 * RN); x < e; x++) { const w = ((x + .5) / RN * 6 - front) / .13, k = k0 * Math.exp(-w * w); for (let j = 0; j < 3; j++) out[x * 4 + j] += k * hue[j]; out[x * 4 + 3] += k; }
  }
}

export function makeWorld(quality) {
  const R = random(5), few = quality < 1;

  // --- sky
  const skyFS = `
  uniform mat4 uView; uniform vec2 uTan; uniform float uFish;` + AIR + `
  float ridge(float a, float k, float s){ return noise(vec2(a*s,k))*.6+noise(vec2(a*s*2.7,k+5.))*.28+noise(vec2(a*s*9.,k+9.))*.12; }
  void main(){
    vec2 q=v*2.-1.; vec3 e;
    if(uFish>.5){ float r=length(q), th=r*1.5708; e=vec3(q/max(r,1e-5)*sin(th),-cos(th)); } else e=normalize(vec3(q*uTan,-1.));
    vec3 d=normalize(transpose(mat3(uView))*e), c=sky(d);
    // high thin cloud, lit from underneath
    if(d.y>.0){
      vec2 p=d.xz/(d.y+.14); float f=fbm(vec2(p.x*.55+p.y*.2,p.y*1.5)+uTime*.004), g=fbm(p*2.3+f*2.), k=smoothstep(.46,.86,f*.72+g*.34)*smoothstep(.0,.16,d.y);
      float mu=max(dot(d,uSun),0.); vec3 lit=mix(uMid*.95+uAway*.35,uHor*.62+uGlow*.2,pow(mu,3.))+uSunCol*.03*pow(mu,12.);
      c=mix(c,lit,k*.75);
    }
    float mu=dot(d,uSun), disc=smoothstep(.99988,.99993,mu); c+=uSunCol*7.*disc;
    // far hills, each one paler than the next
    float az=atan(d.x,-d.z), el=d.y/length(d.xz), px=fwidth(el)*1.2;
    vec3 far=mist(d);
    for(int i=0;i<4;i++){ float k=float(i), h=.046-.010*k+(.050-.010*k)*(ridge(az+3.,k*17.,5.+k*4.)-.45)-uEye.y*.0006*k; c=mix(c,mix(uAmb*vec3(.10,.17,.16),far,.86-.13*k),smoothstep(h+px,h-px,el)); }
    if(el<.03) c=mix(c,far,smoothstep(.034,.0,el));
    o=vec4(c,1);
  }`;
  const skyP = screen(skyFS, true);

  // --- ground: rows get longer with distance
  const NX = 60, NZ = 90, gv = [], gi = [];
  for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) gv.push(i / NX * 2 - 1, j / NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i; gi.push(a, a + 1, a + NX + 1, a + 1, a + NX + 2, a + NX + 1); }
  const groundP = program(`in vec2 p; out vec3 w;` + LAND + CAM + `
    void main(){ float d=-6.+320.*pow(p.y,2.6); w=vec3(p.x*(60.+max(d,0.)*2.),0,-d); w.y=land(w.x,w.z); gl_Position=project(w); }`,
    `in vec3 w; out vec4 o; uniform float uCrisp;` + AIR + RING + `
    void main(){
      vec3 d=normalize(w-uEye); float D=length(w-uEye), mu=max(dot(d,uSun),0.), n=fbm(w.xz*1.7), m=fbm(w.xz*.16+3.);
      vec3 al=mix(vec3(.05,.085,.03),vec3(.15,.15,.055),n*.7+m*.4);
      vec3 c=al*(uAmb*.9*vec3(.8,1.,1.1)+uSunCol*(.02+pow(mu,9.)*.16)*(.2+n));
      // gossamer lying on the grass puts a path of light under the sun
      vec2 g=w.xz*vec2(5.,1.6); float t=mix(.28,pow(noise(g*2.+uTime*.02),5.)*3.+pow(hash(floor(w.xz*vec2(46.,22.))),30.)*6.*smoothstep(60.,8.,D),uCrisp);
      float az=dot(normalize(d.xz),normalize(uSun.xz)); c+=uSunCol*t*pow(max(az,0.),130.)*.15;
      vec4 r=ring(D); c+=r.rgb*(.05+t)*.3;
      o=vec4(haze(c,w),1); }`);
  const ground = vao([[buffer(new Float32Array(gv)), 2, [[groundP.at('p'), 2, 0]]]], buffer(new Uint16Array(gi), gl.STATIC_DRAW, gl.ELEMENT_ARRAY_BUFFER));

  // --- grass
  const blades = [], NB = few ? 14000 : 34000;
  for (let i = 0; i < NB; i++) {
    const u = R(), d = u < .52 ? .7 + 8 * Math.pow(R(), .8) : u < .82 ? 8 + 20 * R() : 22 + 60 * R();
    const x = (R() * 2 - 1) * (1.6 + d * .85), far = clamp((d - 8) / 40);
    blades.push([x, landJS(x, -d), -d, (.22 + .42 * R() * R() + .1 * Math.sin(x * 1.7) * Math.cos(d * 1.3)) * (1 + far * .5), R(), R(), .0026 + .003 * R() + far * .02, 0]);
  }
  const bladeP = program(`in vec2 p; in vec4 a; in vec4 b; out vec3 lit; out vec3 fog; out float t; out vec2 r; uniform float uPx,uGust;` + CAM + AIR + RING + `
    void main(){
      t=p.y; r=b.xy; float ang=b.x*6.283, lean=(.18+.7*b.y)*a.w, s=sin(uTime*1.3+a.x*.9+a.z*.6)*.5+sin(uTime*2.9+b.x*20.)*.2;
      vec3 c=a.xyz; c.xz+=vec2(cos(ang),sin(ang))*lean*t*t; c.x+=(s*.09*(1.+uGust*3.)+uGust*.1)*t*t*a.w*2.; c.y+=a.w*t*(1.-.22*(.18+.7*b.y)*t);
      float D=length(c-uEye), wd=max(b.z*(1.-t*t*.96),uPx*D*.55*(1.-t*.5));
      vec3 side=normalize(cross(c-uEye,vec3(0,1,0))); c+=side*p.x*wd; gl_Position=project(c);
      vec3 d=(c-uEye)/D; float mu=max(dot(d,uSun),0.), T=clear(c); lit=T*uSunCol*((.012+pow(mu,9.)*.62)*(.3+b.y)); fog=mist(d)*(1.-T)+T*(uSunCol*.035*pow(mu,24.)*smoothstep(.7,1.,t)+ring(D).rgb*t*t*.05); r=vec2(b.x,T); }`,
    `in vec3 lit; in vec3 fog; in float t; in vec2 r; out vec4 o; uniform vec3 uAmb;
    void main(){
      vec3 al=mix(vec3(.045,.085,.022),mix(vec3(.16,.2,.05),vec3(.34,.25,.1),r.x*r.x),t);
      o=vec4(al*(uAmb*(.08+1.9*t)*vec3(.8,1.,1.1)*r.y+lit*t*t*t)+fog,1); }`);
  // blades far away bend in fewer places. Each quarter of a list is an even sample, nearest first, so that depth testing can skip what is hidden.
  const lawn = [[5, q => q[2] > -9], [2, q => q[2] <= -9]].map(([seg, near]) => {
    const some = blades.filter(near), q = Math.ceil(some.length / 4), list = [0, 1, 2, 3].flatMap(k => some.slice(k * q, k * q + q).sort((a, b) => b[2] - a[2])), strip = []; for (let i = 0; i <= seg; i++) strip.push(-1, i / seg, 1, i / seg);
    return { n: list.length, corners: seg * 2 + 2, v: vao([[buffer(new Float32Array(strip)), 2, [[bladeP.at('p'), 2, 0]]], [buffer(new Float32Array(list.flat())), 8, [[bladeP.at('a'), 4, 0, 1], [bladeP.at('b'), 4, 4, 1]]]]) };
  });

  // --- flat things standing in the meadow. Each one: foot, size, lean, cell
  const cardVS = `in vec2 p; in vec4 a; in vec4 b; out vec2 uv; out vec3 lit; out vec3 fog; out float T; uniform vec3 uCells; uniform float uGust;` + CAM + AIR + RING + `
    void main(){ uv=vec2((b.z+clamp(p.x*sign(b.x)+.5,.004,.996))/uCells.x,p.y);
      vec3 f=normalize(vec3(uEye.x-a.x,0,uEye.z-a.z)), s=vec3(f.z,0,-f.x), w=a.xyz+s*(p.x*abs(b.x)+(b.y+(sin(uTime*1.1+a.x)*.012+uGust*.03)*uCells.z)*p.y*p.y*a.w)+vec3(0,p.y*a.w,0); gl_Position=project(w);
      vec3 q=w-uEye; float D=length(q); q/=D; T=clear(w); fog=mist(q)*(1.-T); lit=uSunCol*pow(max(dot(q,uSun),0.),8.); fog+=ring(D).rgb*.02*T; }`;
  const cardFS = `in vec2 uv; in vec3 lit; in vec3 fog; in float T; out vec4 o; uniform sampler2D uTex; uniform float uThru,uDark; uniform vec3 uAmb,uSunCol;
    void main(){ vec4 k=texture(uTex,uv,-.6); if(k.a<.02) discard; float thru=k.g/max(k.r,.01), edge=1.-smoothstep(.25,.95,texture(uTex,uv,2.2).a);
      vec3 c=mix(vec3(.035,.05,.03),vec3(.22,.19,.085),thru)*(uAmb*uDark+uSunCol*.012+lit*(thru*thru*uThru+edge*.22));
      o=vec4(c*T+fog,1.)*min(k.a*1.25,1.); }`;
  const cardP = program(cardVS, cardFS), quad = buffer(new Float32Array([-.5, 0, .5, 0, -.5, 1, .5, 1]));
  const cards = list => { list.sort((a, b) => a[2] - b[2]); return { n: list.length, v: vao([[quad, 2, [[cardP.at('p'), 2, 0]]], [buffer(new Float32Array(list.flat())), 8, [[cardP.at('a'), 4, 0, 1], [cardP.at('b'), 4, 4, 1]]]]) }; };
  const wood = [];
  for (let i = 0; i < 84; i++) {
    const d = 62 + 190 * Math.pow(R(), .7), side = R() < .5 ? -1 : 1, gap = 5 + d * .1, x = d * .16 + side * (gap + Math.pow(R(), 1.6) * d * .8);
    const h = 8 + 9 * R(); wood.push([x, landJS(x, -d) - .3, -d, h, h * (R() < .5 ? -1 : 1), 0, i % 4, R()]);
  }
  // one good tree
  wood.push([-15.5, landJS(-15.5, -58) - .3, -58, 16, 16, 0, 0, .4], [31, landJS(31, -74) - .3, -74, 14, -14, 0, 2, .2]);
  const woods = cards(wood), woodT = picture(trees());

  // --- the other webs, and the weeds they hang between
  const weed = [], others = [], strands = [];
  const NW = few ? 900 : 2300;
  const addWeb = (x, d, r, cell, yaw) => {
    const y0 = landJS(x, -d), y = y0 + r * 1.02 + .16 + R() * .22, cx = Math.cos(yaw), sz = Math.sin(yaw), at = others.length;
    others.push({ x, y, z: -d, r, yaw, cell, rnd: R(), tilt: (R() - .5) * .3 });
    for (const s of [-1, 1]) { const h = (y - y0) + r * (.75 + R() * .7), px = x + s * cx * r * 1.02, pz = -d + s * sz * r * 1.02; weed.push([px, landJS(px, pz) - .03, pz - .02, h, h * .5 * (R() < .5 ? -1 : 1), (R() - .5) * .1, (d < 12 ? [0, 1, 2, 4][R() * 4 | 0] : R() * 6 | 0), R()]); }
    return at;
  };
  // the talkative ones stand where they can be read, clear of each other
  const spots = [[-1.35, 4.6, 7], [1.05, 5.2, 1], [-.15, 6.6, 2], [2.35, 6.9, 3], [-2.7, 7.2, 4], [-1.35, 9.2, 5], [1.35, 9.6, 6], [3.9, 9.8, 0], [-4.4, 10.6, 8], [.1, 12.4, 9], [-2.4, 13.4, 10], [2.9, 13.8, 11]];
  spots.forEach(([x, d, c]) => addWeb(x, d, .4 + d * .012, c, (R() - .5) * .3));
  for (let i = 0; i < NW; i++) {
    const d = 5 + 120 * Math.pow(R(), 1.35), x = (R() * 2 - 1) * (1.5 + d * .72);
    if (d < 15 && spots.some(([a, b]) => Math.abs(a * d / b - x) < .75)) continue;
    addWeb(x, d, (.2 + R() * .2) * (1 + d * .008), GREETINGS.length + (R() * (CELLS - GREETINGS.length) | 0), (R() - .5) * 1.3);
  }
  for (let i = 0; i < (few ? 500 : 1500); i++) { const d = 1.6 + 34 * Math.pow(R(), 1.2), x = (R() * 2 - 1) * (1.4 + d * .75), h = .5 + R() * .7; if (d < 9 && Math.abs(x) < d * .3 && R() < .7) continue; weed.push([x, landJS(x, -d) - .02, -d, h, h * .5 * (R() < .5 ? -1 : 1), (R() - .5) * .2, R() * 6 | 0, R()]); }
  const weedsC = cards(weed), weedT = picture(weeds());

  others.sort((a, b) => a.z - b.z);
  const webP = program(`in vec2 p; in vec4 a; in vec4 b; in vec2 c; out vec2 uv; out vec3 lit; out float T; uniform float uGust;` + CAM + AIR + RING + `
    void main(){ float cy=cos(b.x), sy=sin(b.x); vec2 q=p*2.-1.; uv=vec2(mod(b.y,4.)+p.x,floor(b.y/4.)+1.-p.y)/4.;
      vec3 n=normalize(vec3(-sy,b.w,cy)); float push=(1.-dot(q,q)*.6)*(sin(uTime*1.7+a.x*3.)*.02+uGust*.05)*a.w;
      vec3 w=a.xyz+vec3(cy,0,sy)*q.x*a.w+vec3(0,1,0)*q.y*a.w+n*(push+q.y*b.w*a.w); gl_Position=project(w);
      vec3 d=w-uEye; float D=length(d), mu=max(dot(d/D,uSun),0.); T=mix(1.,clear(w),.85); lit=(uAmb*.5+uMist*.3+uSunCol*(.02+.42*pow(mu,12.)+.07*pow(mu,3.)))*(.65+.7*b.z)+ring(D).rgb*3.; }`,
    `in vec2 uv; in vec3 lit; in float T; out vec4 o; uniform sampler2D uTex; uniform float uDew;
    void main(){ vec4 k=texture(uTex,vec2(uv.x,1.-uv.y),-.5); float m=k.r*.3+k.g*k.g*uDew*.9; if(m<.004) discard; float a=min(m,1.)*T; o=vec4(lit*mix(.4,1.,uDew)*a,a*.3); }`);
  const webV = vao([[buffer(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])), 2, [[webP.at('p'), 2, 0]]], [buffer(new Float32Array(others.flatMap(w => [w.x, w.y, w.z, w.r, w.yaw, w.cell, w.rnd, w.tilt]))), 8, [[webP.at('a'), 4, 0, 1], [webP.at('b'), 4, 4, 1]]]]);
  const webT = picture(webs());

  // --- lines from web to web
  const LS = 10, lv = [];
  for (let i = 0; i <= LS; i++) lv.push(i / LS, -1, i / LS, 1);
  for (let i = 0; i < (few ? 500 : 1500); i++) {
    const a = others[R() * others.length | 0]; let best = null, bd = 1e9;
    for (let k = 0; k < 60; k++) { const b = others[R() * others.length | 0], q = Math.hypot(a.x - b.x, (a.z - b.z) * .7); if (b !== a && q > 1 && q < bd) { bd = q; best = b; } }
    if (best && bd < 14) strands.push([a.x, a.y + a.r * .7, a.z, R(), best.x, best.y + best.r * .7, best.z, .02 + R() * .05]);
  }
  const lineP = program(`in vec2 p; in vec4 a; in vec4 b; out vec3 w; out vec3 tn; out float e; flat out float rnd; uniform vec3 uEye; uniform float uPx,uTime,uGust;` + CAM + `
    vec3 at(float t){ vec3 q=mix(a.xyz,b.xyz,t); float s=4.*t*(1.-t), L=distance(a.xyz,b.xyz); q.y-=s*L*b.w; q.x+=s*L*(sin(uTime*.9+a.w*30.)*.02+uGust*.05); return q; }
    void main(){ w=at(p.x); tn=normalize(at(p.x+.05)-at(p.x-.05)); e=p.y; rnd=a.w; vec3 s=normalize(cross(w-uEye,tn)); w+=s*p.y*uPx*length(w-uEye)*.9; gl_Position=project(w); }`,
    `in vec3 w; in vec3 tn; in float e; flat in float rnd; out vec4 o; uniform float uDew;` + AIR + RING + `
    void main(){ vec3 d=normalize(w-uEye), h=normalize(uSun-d); float k=pow(1.-abs(dot(normalize(tn),h)),24.), mu=max(dot(d,uSun),0.), D=length(w-uEye);
      vec4 r=ring(D); vec3 c=(uSunCol*k*(.1+pow(mu,3.))*(.8+.5*cos(6.28*(k*2.+rnd+vec3(0,.33,.67))))+uMist*.12+r.rgb*1.3*uDew)*(1.-e*e)*clear(w); o=vec4(c*.55,0); }`);
  const lineV = vao([[buffer(new Float32Array(lv)), 2, [[lineP.at('p'), 2, 0]]], [buffer(new Float32Array(strands.flat())), 8, [[lineP.at('a'), 4, 0, 1], [lineP.at('b'), 4, 4, 1]]]]);

  // --- wet points of light: in focus they glitter, out of focus they are the big soft discs
  const sp = [], ns = few ? 26 : 34;
  const star = (x, y, z, kind) => sp.push([x, y, z, kind, R(), R(), R(), kind ? R() : 0]);
  others.forEach(w => { const cx = Math.cos(w.yaw), sz = Math.sin(w.yaw), n = w.z > -16 ? ns * 3 : ns; for (let i = 0; i < n; i++) { const a = R() * 6.283, r = Math.sqrt(R()) * w.r * .8, u = Math.cos(a) * r, v = Math.sin(a) * r; star(w.x + cx * u, w.y + v, w.z + sz * u, 1); } });
  for (let i = 0; i < 5200; i++) { const b = blades[R() * NB | 0]; if (b[2] < -45) continue; star(b[0] + (R() - .5) * .1, b[1] + b[3] * (.6 + R() * .45), b[2], 2); }
  for (let i = 0; i < 260; i++) { const az = (R() * 2 - 1) * 1.1, el = .12 + R() * .75; star(900 * Math.sin(az), 900 * el, -900 * Math.cos(az), 0); }
  sp.sort((a, b) => a[7] - b[7]); // stars, then an even sample of the rest
  const starP = program(`in vec2 p; in vec4 a; in vec4 b; out vec2 q; out vec4 c; flat out float R; uniform vec3 uEye,uSun,uSunCol,uAmb; uniform vec2 uRes; uniform float uBlur,uTime,uDew,uStars,uShare,uPx1;` + CAM + RING + `
    void main(){
      vec4 h=project(a.xyz); float D=distance(a.xyz,uEye); vec3 d=(a.xyz-uEye)/D; float mu=max(dot(d,uSun),0.);
      R=uBlur+uPx1*(a.w<.5?.8:mix(1.5,.75,smoothstep(3.,30.,D))); q=p;
      float tw=pow(.5+.5*sin(uTime*(.5+b.y*1.7)+b.x*60.+a.x*3.),a.w<.5?1.:4.);
      vec3 col; float e;
      if(a.w<.5){ e=uStars*(.12+2.6*pow(b.x,6.))*(.7+.3*tw); col=mix(vec3(.7,.82,1.),vec3(1.,.86,.7),b.z); }
      else { vec3 hue=.5+.5*cos(6.283*(b.z+uTime*.02+vec3(0,.33,.67))); col=mix(vec3(1.),hue*1.7,step(.55,b.y)*.8)*uSunCol*(.02+.34*pow(mu,5.)+.5*pow(mu,40.))+uAmb*.4; e=uDew*(.15+.85*tw)*(.3+1.4*b.x*b.x)*(a.w>1.5?.55:1.)*exp(-D*.012); }
      vec4 r=ring(D);
      c=vec4(col*e+(a.w>.5?r.rgb*(.4+2.2*b.x)*uDew:vec3(0)),1.);
      // the same light spread over a larger disc, but not quite as dim as it should be
      float k=R/uPx1; c.rgb*=(a.w<.5?1.6:uShare*3.4)/(1.+.55*k*sqrt(k)*min(k*.12,1.)+k*.25);
      if(h.w<=0.||max(max(c.r,c.g),c.b)<.0015){ gl_Position=vec4(2,2,2,1); return; }
      gl_Position=h; gl_Position.xy+=p*(R+1.)*2./uRes*h.w; }`,
    `in vec2 q; in vec4 c; flat in float R; out vec4 o;
    void main(){ float r=length(q)*(R+1.); float a=R>4.?smoothstep(R+1.,R-1.,r)*(.72+.42*smoothstep(R*.55,R*.97,r)):exp(-r*r/(R*R*.5)); o=vec4(min(c.rgb*a,vec3(40.)),0); }`);
  const starV = vao([[buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), 2, [[starP.at('p'), 2, 0]]], [buffer(new Float32Array(sp.flat())), 8, [[starP.at('a'), 4, 0, 1], [starP.at('b'), 4, 4, 1]]]]);

  // --- lens
  const discP = screen(`uniform sampler2D uTex; uniform vec2 uArea,uTexel; uniform float uR; uniform int uN;
    void main(){ vec3 s=vec3(0); float n=0.; vec2 m=uArea-uTexel; for(int i=0;i<uN;i++){ float f=float(i)+.5, r=sqrt(f/float(uN))*uR, a=f*2.399963; vec2 q=clamp(v*uArea+vec2(cos(a),sin(a))*r*uTexel,uTexel,m); s+=min(texture(uTex,q).rgb,vec3(14.)); n+=1.; } o=vec4(s/n,1); }`);
  const copyP = screen('uniform sampler2D uTex; uniform vec2 uArea; void main(){ o=vec4(texture(uTex,v*uArea).rgb,1); }');
  const rayP = screen(`uniform sampler2D uTex; uniform vec2 uAt; uniform float uAsp;
    void main(){ vec2 d=(uAt-v); vec3 s=vec3(0); float w=1., j=hash(gl_FragCoord.xy); for(int i=0;i<40;i++){ vec2 q=v+d*(float(i)+j)/40.*.9; vec3 c=texture(uTex,q).rgb; vec2 e=(q-uAt)*vec2(uAsp,1); s+=max(c-.9,0.)*w*exp(-dot(e,e)*9.); w*=.965; } o=vec4(s/40.,1); }`);

  const ringT = gl.createTexture(), ringD = new Float32Array(RN * 4);
  gl.bindTexture(gl.TEXTURE_2D, ringT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, RN, 1, 0, gl.RGBA, gl.FLOAT, null);
  for (const [k, q] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, q);
  let A, B, C, D, W, H, low;
  const env = target(512, 512, { depth: true, mips: true });
  const api = {
    env, others,
    sun: [0, 0, -1], air: null, view: null, rings: new Float32Array(64),
    // detail: 1 or less, how many of the pixels the meadow gets
    resize(w, h, detail = 1) {
      [A, B, C, D].forEach(t => t?.free()); W = w; H = h; low = Math.min(1, Math.sqrt((few ? .8e6 : 1.9e6) * detail / (w * h)));
      A = target(Math.ceil(W * low), Math.ceil(H * low), { depth: true, samples: 4 });
      B = target(Math.ceil(W * low), Math.ceil(H * low));
      C = target(Math.ceil(W / 4), Math.ceil(H / 4)); D = target(Math.ceil(W / 4), Math.ceil(H / 4));
    },
    // s: { time, elev, az, fov, eye, yaw, pitch, focus, blur, dew, gust, stars, fog, env }. blur is in window heights. Draws into out, which stays bound.
    draw(s, out) {
      const asp = W / H, air = api.air = light(s.elev), el = Math.max(s.elev * .85 + 2.3, -5) * Math.PI / 180, east = s.east ?? 1;
      air.sun = air.sun.map(q => q * east); air.glow = air.glow.map(q => q * (.2 + .8 * east)); // evenings happen behind us
      const sun = api.sun = norm([Math.sin(s.az) * Math.cos(el), Math.sin(el), -Math.cos(s.az) * Math.cos(el)]);
      const view = api.view = look(s.eye, s.yaw, s.pitch), proj = perspective(s.fov, asp, .05, 1200), ty = Math.tan(s.fov / 2);
      const common = { uSun: sun, uZen: air.zen, uMid: air.mid, uHor: air.hor, uAway: air.away, uGlow: air.glow, uAmb: air.amb, uMist: air.mist, uSunCol: air.sun, uEye: s.eye, uTime: s.time, uFog: s.fog,
        uView: view, uProj: proj, uFish: 0, uGust: s.gust, uRing: ringT, uDew: s.dew, uTan: [ty * asp, ty] };
      const R = Math.min(s.blur, .075) * H; // radius of the blur in pixels
      const k = Math.max(.1, Math.min(low, 7 / Math.max(R, 1e-3)));
      const w = Math.ceil(W * k), h = Math.ceil(H * k);
      common.uCrisp = 1 - smooth(1, 4, R); // speckle turns into a pattern when it is blurred
      const scene = (px, share) => {
        gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
        bladeP.use(common).set({ uPx: px }); for (const l of lawn) { gl.bindVertexArray(l.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, l.corners, l.n * share | 0); }
        groundP.use(common); gl.bindVertexArray(ground); gl.drawElements(gl.TRIANGLES, gi.length, gl.UNSIGNED_SHORT, 0);
        gl.depthMask(false); skyP(common);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        cardP.use(common).set({ uTex: woodT, uCells: [4, 1, 0], uThru: .3, uDark: .4 }); gl.bindVertexArray(woods.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, woods.n);
        cardP.use(common).set({ uTex: weedT, uCells: [6, 1, 1], uThru: .34, uDark: .8 }); gl.bindVertexArray(weedsC.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, weedsC.n);
      };
      ripple(api.rings, s.time, ringD); gl.bindTexture(gl.TEXTURE_2D, ringT); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RN, 1, gl.RGBA, gl.FLOAT, ringD);
      // what a drop of water sees
      if (s.env) {
        env.bind(); gl.clear(gl.DEPTH_BUFFER_BIT); common.uFish = 1; scene(.004, .12); common.uFish = 0; gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); env.resolve();
      }
      A.bind(w, h); gl.clear(gl.DEPTH_BUFFER_BIT);
      const px = 2 * ty / h;
      scene(px, mix(.45, 1, smooth(0, .7, s.focus)));
      webP.use(common).set({ uTex: webT }); gl.bindVertexArray(webV); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, others.length);
      gl.blendFunc(gl.ONE, gl.ONE); lineP.use(common).set({ uPx: px }); gl.bindVertexArray(lineV); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, LS * 2 + 2, strands.length);
      gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      A.resolve(w, h);
      const area = [w / A.w, h / A.h], texel = [1 / A.w, 1 / A.h], r = R * k; let src = A;
      if (r > .5) { B.bind(w, h); discP({ uTex: A, uArea: area, uTexel: texel, uR: r, uN: clamp(Math.round(r * r * 1.2), 10, 64) }); src = B; }
      out.bind(); copyP({ uTex: src, uArea: area });
      // light through the mist
      const f = [sun[0], sun[1], sun[2]], q = [0, 1, 2].map(i => view[i] * f[0] + view[4 + i] * f[1] + view[8 + i] * f[2]);
      api.sunAt = [.5 - q[0] / q[2] / (ty * asp) / 2, .5 - q[1] / q[2] / ty / 2];
      if (air.sun[0] > .05) {
        C.bind(); copyP({ uTex: src, uArea: area }); D.bind(); rayP({ uTex: C, uAt: api.sunAt, uAsp: asp });
        out.bind(); gl.enable(gl.BLEND); gl.blendColor(.55, .55, .55, 1); gl.blendFunc(gl.CONSTANT_COLOR, gl.ONE); copyP({ uTex: D, uArea: [1, 1] });
      }
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      // big discs cost the most, so there is a limit to how much of the screen they may cover between them
      const share = Math.min(mix(few ? .016 : .03, 1, smooth(.55, 1, s.focus)), 4e7 / (4 * (R + 1) * (R + 1)) / sp.length);
      starP.use(common).set({ uRes: [W, H], uBlur: R, uStars: s.stars, uShare: Math.min(.05 / share, 1.7) * (1 - s.focus) + s.focus, uPx1: H / 1080 });
      gl.bindVertexArray(starV); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sp.length * share | 0);
      gl.disable(gl.BLEND);
    },
  };
  return api;
}
