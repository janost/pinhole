// The soprano's film: its colours, its shape between the hoops, and the fluid it is made of.
import { gl, smoothFloats, program, target, pair, dataTexture, mesh, full, FULL, TAU, clamp, rng } from './gl.js';

export const HOOPS = 9, WIRES = 20;
const H_MAX = 1400;

/** Interference colour of a water film in air, indexed by optical depth h·cosθ in nanometres (CIE 1931 fits by Wyman et al.). */
function interference() {
  const n = 1024, out = new Float32Array(n * 4), g = (x, m, a, b) => Math.exp(-.5 * ((x - m) / (x < m ? a : b)) ** 2), waves = [];
  let W = [0, 0, 0];
  for (let l = 380; l <= 720; l += 5) {
    const c = [1.056 * g(l, 599.8, 37.9, 31) + .362 * g(l, 442, 16, 26.7) - .065 * g(l, 501.1, 20.4, 26.2), .821 * g(l, 568.8, 46.9, 40.5) + .286 * g(l, 530.9, 16.3, 31.1), 1.217 * g(l, 437, 11.8, 36) + .681 * g(l, 459, 26, 13.8)];
    waves.push([l, c]); W = W.map((w, i) => w + c[i]);
  }
  for (let i = 0; i < n; i++) {
    const h = i / (n - 1) * H_MAX, X = [0, 0, 0];
    for (const [l, c] of waves) { const s = Math.sin(TAU * 1.333 * h / l) ** 2; for (let k = 0; k < 3; k++) X[k] += c[k] * s / W[k]; }
    const [x, y, z] = [X[0] * .9505, X[1], X[2] * 1.089];
    const rgb = [3.2406 * x - 1.5372 * y - .4986 * z, -.9689 * x + 1.8758 * y + .0415 * z, .0557 * x - .204 * y + 1.057 * z];
    for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.max(0, y + (rgb[k] - y) * 1.45);
    out[i * 4 + 3] = y;
  }
  return dataTexture(n, 1, 'rgba16', out);
}

/** Four channels of tileable noise at rising frequency. */
function noiseTexture() {
  const n = 256, out = new Float32Array(n * n * 4), r = rng(7);
  for (let c = 0; c < 4; c++) for (let o = 0, amp = 1, sum = 0; o < 4; o++) {
    const f = 4 << (c + o); if (f > 128) continue;
    const g = Float32Array.from({ length: f * f }, r); sum += amp;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n * f, v = y / n * f, i = u | 0, j = v | 0; let a = u - i, b = v - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
      const p = (k, l) => g[(l % f) * f + k % f], s = (p(i, j) * (1 - a) + p(i + 1, j) * a) * (1 - b) + (p(i, j + 1) * (1 - a) + p(i + 1, j + 1) * a) * b;
      out[(y * n + x) * 4 + c] += (s - .5) * amp;
    }
    amp *= .55;
  }
  for (let i = 0; i < out.length; i++) out[i] = clamp(out[i] * .9 + .5);
  return dataTexture(n, n, 'rgba16', out, { wrap: gl.REPEAT });
}

/** GLSL shared by everything made of film. `film` is the reflectance; `soapy` also picks what is reflected. */
export const FILM = `
uniform sampler2D uLut; uniform samplerCube uEnv; uniform sampler2D uNoise; uniform float uFlat; // uFlat holds one colour across all angles
vec3 film(float h, float c){
  c=clamp(c,.02,1.); float ct=sqrt(1.-(1.-c*c)*.5627);
  float rs=(c-1.333*ct)/(c+1.333*ct), rp=(1.333*c-ct)/(1.333*c+ct), F=min(.5*(rs*rs+rp*rp),.6); ct=mix(ct,.87,uFlat);
  vec3 I=texture(uLut,vec2(clamp(h*ct/${H_MAX}.,.0005,.9995),.5)).rgb;
  return 4.*F*I/((1.-F)*(1.-F)+4.*F*I);
}`;

const GOWN = `
uniform sampler2D uQ; uniform float uH[5]; uniform float uBurst, uFill, uGain, uTime;
${FILM}
// Thickness in nanometres for a parcel of film that belongs at height q (0 at the neckline, 1 at the hem).
float thick(float q){ q=clamp(q,0.,.9999)*4.; int i=int(q); float f=q-float(i); return mix(uH[i],uH[i+1],f*f*(3.-2.*f)); }
vec4 bic(sampler2D t, vec2 uv){
  vec2 s=vec2(textureSize(t,0)), p=uv*s-.5, f=fract(p); p=floor(p);
  vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w12=w1+w2;
  vec2 a=(p-.5)/s, b=(p+.5+w2/w12)/s, c=(p+2.5)/s;
  return texture(t,vec2(b.x,a.y))*w12.x*w0.y+texture(t,vec2(a.x,b.y))*w0.x*w12.y+texture(t,b)*w12.x*w12.y+texture(t,vec2(c.x,b.y))*w3.x*w12.y+texture(t,vec2(b.x,c.y))*w12.x*w3.y;
}
// What one point of the gown sends back to the eye.
vec3 gown(vec2 st, float q, vec3 N, vec3 V, float edge){
  float n=texture(uNoise,vec2(st.x*2.,q*1.3)).g, front=st.y-uBurst+(n-.5)*.16, fill=uFill-st.y+(n-.5)*.1;
  if(front<0.||fill<0.) discard;
  vec2 d=bic(uQ,st).xy;
  float h=thick(q+d.x)*(1.+.16*(1.-.72*uFlat)*d.y);
  h=mix(9.,h,smoothstep(26.,44.,h)); // common black film: below a point it lets go all at once
  if(dot(N,V)<0.) N=-N;
  float c=dot(N,V); vec3 R=reflect(-V,N);
  vec3 e=textureLod(uEnv,R,.6).rgb*.75+textureLod(uEnv,R,4.).rgb*.75;
  vec3 col=film(h,c)*e*uGain;
  float rim=uBurst>-.1?exp(-front*26.):0.; rim+=uFill<1.4?exp(-fill*20.):0.;
  return col*(1.+edge*1.2)*(1.+rim*3.)+rim*vec3(.5,.55,.6)*.5;
}`;

const REST = `uniform sampler2D uRest; // r, y, closeness to a hoop, slope
`;

const SHAPE = `
uniform vec4 uC[${HOOPS}], uX[${HOOPS}], uZ[${HOOPS}], uK[${HOOPS}]; uniform sampler2D uS; uniform float uPuff, uTime;
in vec2 uv; out vec4 o;
void main(){
  int i=0; for(int k=1;k<${HOOPS - 1};k++) if(uv.y>=uC[k].w) i=k;
  float s=clamp((uv.y-uC[i].w)/(uC[i+1].w-uC[i].w),0.,1.);
  vec4 A=uK[i]; // catenary between two hoops: a, z0, span, lift
  float r0=length(uX[i].xyz), r1=length(uX[i+1].xyz), k=A.x*cosh((s*A.z-A.y)/A.x)/mix(r0,r1,s);
  float t=uv.x*${TAU}, bust=mix(uZ[i].w,uZ[i+1].w,s), fold=mix(uX[i].w,uX[i+1].w,s);
  vec2 l=vec2(abs(sin(t*.5-.27)),abs(sin(t*.5+.27)))*2./.36;
  float rr=1.+bust*(exp(-l.x*l.x)+exp(-l.y*l.y))+fold*(cos(t*13.+uv.y*4.)+.5*cos(t*7.-uv.y*3.+uTime*.35));
  rr=(k*rr)+uPuff*sin(3.14159*s)*A.w;
  vec3 X=mix(uX[i].xyz,uX[i+1].xyz,s), Z=mix(uZ[i].xyz,uZ[i+1].xyz,s), dir=X*sin(t)+Z*cos(t);
  o=vec4(mix(uC[i].xyz,uC[i+1].xyz,s)+dir*rr+normalize(dir)*texture(uS,uv).y,1.);
}`;

const FLOW = `
${REST}uniform sampler2D uS, uPsi, uQ, uPos, uNoise; uniform mat4 uVP;
uniform float uDt, uTime, uVoice, uPhase, uModes, uAspect; uniform vec4 uPtr; uniform float uPoke, uG;
in vec2 uv; out vec4 o;
float puff(vec2 p){ vec4 c=uVP*vec4(texture(uPos,p).xyz,1.); vec2 d=(c.xy/c.w-uPtr.xy)*vec2(uAspect,1.); return exp(-dot(d,d)*55.); }
void main(){
  vec2 px=1./vec2(textureSize(uS,0)); float cell=${TAU}*px.x, dt=uDt;
  vec4 rest=texture(uRest,vec2(uv.y,.5)); float r=rest.x;
  float a=texture(uPsi,uv+vec2(px.x,0.)).x, b=texture(uPsi,uv-vec2(px.x,0.)).x, c=texture(uPsi,uv+vec2(0.,px.y)).x, d=texture(uPsi,uv-vec2(0.,px.y)).x;
  vec2 U=vec2(c-d,b-a)/(2.*cell*r*r); // radians per second
  vec4 S=texture(uS,uv-U*dt/cell*px), here=texture(uS,uv);
  float w=S.x*exp(-dt*(.22+.5*rest.z));
  float gx=(texture(uQ,uv+vec2(px.x,0.)).x-texture(uQ,uv-vec2(px.x,0.)).x)/(2.*cell);
  w+=dt*uG*rest.w*gx/r;
  w+=dt*(texture(uNoise,vec2(uv.x*2.,uv.y*2.+uTime*.05)).b-.5)*1.6;
  // A draught from the pointer, turned from screen space into the film's own directions.
  float g=puff(uv);
  if(uPtr.z*uPtr.z+uPtr.w*uPtr.w>1e-6&&g>.002){
    vec4 c0=uVP*vec4(texture(uPos,uv).xyz,1.), cu=uVP*vec4(texture(uPos,uv+vec2(px.x*2.,0.)).xyz,1.), cv=uVP*vec4(texture(uPos,uv+vec2(0.,px.y*2.)).xyz,1.);
    vec2 A=vec2(uAspect,1.), tu=(cu.xy/cu.w-c0.xy/c0.w)*A, tv=(cv.xy/cv.w-c0.xy/c0.w)*A;
    float fu=dot(uPtr.zw,tu)/(length(tu)+1e-5), fv=dot(uPtr.zw,tv)/(length(tv)+1e-5);
    float du=puff(uv+vec2(px.x,0.))-puff(uv-vec2(px.x,0.)), dv=puff(uv+vec2(0.,px.y))-puff(uv-vec2(0.,px.y));
    w+=clamp((fv*du-fu*dv)*11.,-3.,3.)/r;
  }
  w=clamp(w,-9.,9.);
  // The film as a drum: waves pinned at every hoop, driven by the voice.
  // Speed and step are fixed, whatever the frame rate: letting them follow dt pumps energy into the ripples.
  vec2 lap=(texture(uS,uv+vec2(px.x,0.)).yz+texture(uS,uv-vec2(px.x,0.)).yz+texture(uS,uv+vec2(0.,px.y)).yz+texture(uS,uv-vec2(0.,px.y)).yz-4.*here.yz);
  float h=min(dt,.02), cc=min(.62,.5*cell*r/.02)/(cell*r);
  float vel=here.z+lap.y*.045+h*(cc*cc*lap.x-here.y*30.-here.z*1.8);
  vel+=h*uVoice*r*(sin(uPhase-uv.y*16.)*cos(${TAU}*floor(uModes)*uv.x+uTime*.4)+.6*sin(uPhase*1.31+uv.y*23.)*cos(${TAU}*floor(uModes*1.7+1.)*uv.x-uTime*.3));
  vel-=h*uPoke*g*r*7.;
  float most=.11*r, disp=(here.y+vel*h)*(1.-.75*rest.z); if(abs(disp)>most){ disp=clamp(disp,-most,most); vel*=.5; }
  o=vec4(w,disp,vel*(1.-.75*rest.z),0.);
}`;

const JACOBI = `
${REST}uniform sampler2D uS, uPsi; in vec2 uv; out vec4 o;
void main(){
  ivec2 s=textureSize(uPsi,0), p=ivec2(gl_FragCoord.xy); if(p.y==0||p.y==s.y-1){ o=vec4(0.); return; }
  float r=texture(uRest,vec2(uv.y,.5)).x, c=${TAU}/float(s.x);
  #define P(i,j) texelFetch(uPsi,ivec2((p.x+i+s.x)%s.x,p.y+j),0).x
  o=vec4((P(1,0)+P(-1,0)+P(0,1)+P(0,-1)+c*c*r*r*texelFetch(uS,p,0).x)*.25,0.,0.,1.);
}`;

const ADVECT = `
${REST}uniform sampler2D uPsi, uQ, uNoise; uniform float uDt, uTime, uStir; in vec2 uv; out vec4 o;
vec4 bic(sampler2D t, vec2 uv){
  vec2 s=vec2(textureSize(t,0)), p=uv*s-.5, f=fract(p); p=floor(p);
  vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w12=w1+w2;
  vec2 a=(p-.5)/s, b=(p+.5+w2/w12)/s, c=(p+2.5)/s;
  return texture(t,vec2(b.x,a.y))*w12.x*w0.y+texture(t,vec2(a.x,b.y))*w0.x*w12.y+texture(t,b)*w12.x*w12.y+texture(t,vec2(c.x,b.y))*w3.x*w12.y+texture(t,vec2(b.x,c.y))*w12.x*w3.y;
}
void main(){
  vec2 px=1./vec2(textureSize(uPsi,0)); float cell=${TAU}*px.x;
  vec4 rest=texture(uRest,vec2(uv.y,.5)); float r=rest.x;
  float a=texture(uPsi,uv+vec2(px.x,0.)).x, b=texture(uPsi,uv-vec2(px.x,0.)).x, c=texture(uPsi,uv+vec2(0.,px.y)).x, d=texture(uPsi,uv-vec2(0.,px.y)).x;
  vec2 U=vec2(c-d,b-a)/(2.*cell*r*r), back=uv-U*uDt/cell*px; back.y=clamp(back.y,.001,.999);
  vec2 q=bic(uQ,back).xy;
  q.x+=back.y-uv.y;                 // it remembers the height it came from
  q.x*=exp(-uDt/9.);
  // Marginal regeneration: thin patches break off at each hoop and rise, thick ones fall.
  float n=texture(uNoise,vec2(uv.x*3.,uTime*.021+uv.y*.7)).b*.6+texture(uNoise,vec2(uv.x*7.,uTime*.034-uv.y)).b*.4;
  q.x+=uDt*uStir*(n-.53)*(rest.z*1.7+.16);
  float fresh=texture(uNoise,uv*vec2(5.,4.)+uTime*vec2(.013,.007)).b+texture(uNoise,uv*vec2(11.,9.)-uTime*.011).a-1.;
  q.y=mix(q.y,fresh,1.-exp(-uDt*.35));
  o=vec4(clamp(q,-.45,.45),0.,1.);
}`;

const GOWN_VS = `
uniform sampler2D uPos; uniform mat4 uVP; uniform vec3 uEye; out vec2 st; out vec3 N, P;
void main(){
  ivec2 s=textureSize(uPos,0), g=s; int q=gl_VertexID/6, c=gl_VertexID%6;
  ivec2 k=ivec2(q%s.x,q/s.x)+ivec2(c==1||c==2||c==4?1:0, c==2||c==4||c==5?1:0);
  int x=k.x%s.x;
  #define G(a,b) texelFetch(uPos,ivec2((x+a+s.x)%s.x,clamp(k.y+b,0,s.y-1)),0).xyz
  P=G(0,0); N=normalize(cross(G(0,1)-G(0,-1),G(1,0)-G(-1,0)));
  st=vec2(float(k.x)+.5,float(k.y)+.5)/vec2(s); gl_Position=uVP*vec4(P,1.);
}`;

export class Film {
  /** @param v hoop positions along the film, 0..1. @param rest [r, y] by v. @param length film length in isothermal units. */
  constructor(v, rest, length) {
    this.v = v; this.lut = interference(); this.noise = noiseTexture();
    const n = 256, data = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = (i + .5) / n, [r, y] = rest(x), [r2, y2] = rest(Math.min(1, x + .01));
      const near = Math.max(...v.map(h => Math.exp(-(((x - h) / .02) ** 2))));
      data.set([r, y, near, .25 + .75 * Math.abs(y - y2) / Math.hypot(y - y2, r - r2, 1e-6)], i * 4);
    }
    this.rest = dataTexture(n, 1, 'rgba16', data);
    const rows = w => Math.round(w * length / TAU), rep = { wrapS: gl.REPEAT };
    this.flow = pair(176, rows(176), 'rgba16', rep); this.psi = pair(176, rows(176), 'r16', rep); this.q = pair(768, rows(768), 'rg16', rep);
    this.pos = target(144, 200, 'rgba32', { filter: smoothFloats ? gl.LINEAR : gl.NEAREST, wrapS: gl.REPEAT });
    this.shape = program('shape', FULL, SHAPE); this.flowP = program('flow', FULL, FLOW); this.jacobi = program('jacobi', FULL, JACOBI); this.advect = program('advect', FULL, ADVECT);
    this.gown = program('gown', GOWN_VS, `${GOWN}
      uniform vec3 uEye; in vec2 st; in vec3 N, P; out vec4 o; void main(){ o=vec4(gown(st,st.y,normalize(N),normalize(uEye-P),0.),1.); }`);
    this.extra = program('extra', `layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec3 t; uniform mat4 uVP; out vec3 N,P,st; void main(){ P=p; N=n; st=t; gl_Position=uVP*vec4(p,1.); }`, `${GOWN}
      uniform vec3 uEye; in vec3 N,P,st; out vec4 o; void main(){ o=vec4(gown(st.xy,st.z,normalize(N),normalize(uEye-P),1.),1.); }`);
    this.quads = 144 * 199 * 6; this.vao = gl.createVertexArray();
    this.uniforms = { uLut: this.lut, uNoise: this.noise };
    this.phase = 0;
  }
  get programs() { return [this.shape, this.flowP, this.jacobi, this.advect, this.gown, this.extra]; }

  /** One step of the fluid and the drum. `s` carries the hoops, the voice and the pointer. */
  update(dt, s) {
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    dt = Math.min(dt, .033); this.phase += dt * s.omega;
    const u = { uRest: this.rest, uNoise: this.noise, uDt: dt, uTime: s.time };
    if (!s.gone) this.stream(dt, u, s);
    this.pos.bind(); this.shape.use(s.hoops, { uS: this.flow.read, uPuff: s.puff, uTime: s.time }); full();
  }
  stream(dt, u, s) {
    this.flow.write.bind();
    this.flowP.use(u, { uS: this.flow.read, uPsi: this.psi.read, uQ: this.q.read, uPos: this.pos, uVP: s.vp, uVoice: s.voice, uPhase: this.phase, uModes: s.modes, uAspect: s.aspect, uPtr: s.pointer, uPoke: s.poke, uG: s.gravity });
    full(); this.flow.swap();
    for (let i = 0; i < 14; i++) { this.psi.write.bind(); this.jacobi.use({ uRest: this.rest, uS: this.flow.read, uPsi: this.psi.read }); full(); this.psi.swap(); }
    this.q.write.bind(); this.advect.use(u, { uPsi: this.psi.read, uQ: this.q.read, uStir: s.stir }); full(); this.q.swap();
  }

  /** Adds the film to whatever is bound. `parts` is the mesh of sleeves, wings and head. */
  draw(common, look, parts) {
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.enable(gl.DEPTH_TEST); gl.depthMask(false);
    const u = { ...this.uniforms, uQ: this.q.read, ...look };
    this.gown.use(common, u, { uPos: this.pos }); gl.bindVertexArray(this.vao); gl.drawArrays(gl.TRIANGLES, 0, this.quads);
    this.extra.use(common, u); parts.draw(gl.TRIANGLES);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
}

/** The least-area surface between two rings: r(z) = a·cosh((z − z0)/a). Past the point where no such film can exist it returns the last one that could. */
export function catenary(r0, r1, d) {
  const m = Math.min(r0, r1), M = Math.max(r0, r1), ac = x => Math.acosh(Math.max(1, x)), limit = m * ac(M / m);
  let a, z;
  if (d <= limit) {
    let lo = 1e-4, hi = m;
    for (let i = 0; i < 26; i++) { a = (lo + hi) / 2; if (a * (ac(M / a) - ac(m / a)) < d) lo = a; else hi = a; }
    z = -a * ac(m / a);
  } else {
    let lo = m * .3, hi = m; const f = x => x * (ac(M / x) + ac(m / x));
    for (let i = 0; i < 24; i++) { const p = lo + (hi - lo) / 3, q = hi - (hi - lo) / 3; if (f(p) > f(q)) hi = q; else lo = p; }
    const peak = (lo + hi) / 2; lo = peak; hi = m;
    for (let i = 0; i < 26; i++) { a = (lo + hi) / 2; if (f(a) > d) lo = a; else hi = a; }
    z = a * ac(m / a);
  }
  return r0 <= r1 ? [a, z] : [a, d - z];
}
