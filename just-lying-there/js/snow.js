'use strict';
// Snow in motion: 1,048,576 flakes as points, and the powder cloud as a raymarched volume.
JLT.Snow = (() => {
  const { gl, program, target, tri, empty, FSQ } = JLT.G;
  const { noise, env } = JLT.GLSL, { NP, NF, DT, CORE } = JLT.Slide;
  const SCAR = JLT.GLSL.scar;
  const COUNT = 1048576;
  const S = { COUNT };

  const PATH = `
uniform usampler2D uPath;
const int NP = ${NP}, CORE = ${CORE}; const float NF = ${NF}., DT = ${DT};
struct Par { vec2 xz; float h, k, v; };
Par parcelAt(int p, float t){
  float f = clamp(t/DT, 0., NF-1.001); int i = int(f); float a = f - float(i);
  uvec4 A = texelFetch(uPath, ivec2(p, i), 0), B = texelFetch(uPath, ivec2(p, i+1), 0);
  Par r; r.xz = LAND.xy + mix(vec2(A.xy), vec2(B.xy), a)/16.;
  r.h = mix(float(A.z), float(B.z), a)/256.; r.k = mix(float(A.w>>8u), float(B.w>>8u), a)/255.; r.v = mix(float(A.w&255u), float(B.w&255u), a)*.5; return r;
}`;

  const FIELD = `
uniform sampler2D uField;
const vec4 FR = vec4(-820., -1320., 1640., 2640.);
`;

  // Splat the powder parcels into a map of cloud mass, height and velocity.
  const SPLAT = program('splat', noise + env + PATH + FIELD + `
uniform float uT; out vec4 vD;
void main(){
  int p = CORE + gl_VertexID; Par a = parcelAt(p, uT), b = parcelAt(p, uT + .2);
  vec2 v = (b.xz - a.xz)/.2; float r = 24. + a.h*.42;
  vD = vec4(a.k, a.h, v);
  gl_Position = vec4((a.xz - FR.xy)/FR.zw*2.-1., 0., 1.);
  gl_PointSize = a.k > .004 ? r*2./5. : 0.; if(a.k <= .004) gl_Position = vec4(9.);
}`, `in vec4 vD; out vec4 o; void main(){ vec2 q = gl_PointCoord*2.-1.; float r = dot(q,q); if(r>1.) discard; float w = (1.-r); w *= w*vD.x; o = vec4(w, w*vD.y, w*vD.zw*.02); }`);
  const RESOLVE = program('resolve', FSQ, `
in vec2 uv; out vec4 o; uniform sampler2D uT0; uniform vec2 uPx; uniform float uClear;
void main(){
  vec4 a = vec4(0.); float ws = 0.;
  for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){ float w = exp(-float(i*i+j*j)*.4); a += texture(uT0, uv+vec2(i,j)*uPx*1.5)*w; ws += w; } a /= ws;
  float W = a.x; vec2 v = a.zw*50./max(W,1e-3); float H = a.y/max(W,1e-3);
  float D = (1.-exp(-W*1.5))*uClear; o = vec4(H*(.30+.95*D)*smoothstep(0.,.35,D), D, v);
}`);

  const CLOUD = program('cloud', FSQ, noise + env + FIELD + `
in vec2 uv; layout(location=0) out vec4 o; layout(location=1) out vec4 oZ;
uniform sampler2D uDepth, uBroad; uniform sampler3D uVol; uniform vec3 uF, uR, uU; uniform vec2 uTan; uniform float uNear, uFar, uT, uFrame, uDrift;
float ground(vec2 p){ return textureLod(uBroad, landUV(p), 0.).r; }
// The noise is carried downhill with the flow and rolls as it goes; both are functions of time.
float puff(vec3 p, float fine){
  p -= vec3(0., uT*2.6, uDrift);
  vec4 a = textureLod(uVol, p*vec3(1.,1.2,1.)/190., 0.);
  float s = a.a*.66 + a.g*.34;
  if(fine > .5){ vec4 d = textureLod(uVol, (p + vec3(0.,uT*3.,uDrift*.12))/53. + a.r*.12, 0.); s = s*.76 + d.a*.13 + d.g*.11;
    if(fine > 1.5){ vec4 c = textureLod(uVol, (p + vec3(uT*2.,uT*4.,uDrift*.2))/13.7 + d.r*.2, 0.); s += (c.a*.5 + c.b*.5 - .52)*.16*(fine-1.5)*2.; } }
  return s;
}
// Look the flow map up through a slow warp, which gives the front its lobes and overhangs.
vec4 flow(vec3 p){
  vec3 q = (p - vec3(0., uT*2.6, uDrift))/330.; vec4 n = textureLod(uVol, q, 0.);
  vec2 o = (vec2(n.a, textureLod(uVol, q*1.9 + .37, 0.).a) - .62)*vec2(150., 190.);
  return textureLod(uField, (p.xz + o - FR.xy)/FR.zw, 0.);
}
float gN; // the last noise value, reused for shading
float dens(vec3 p, float g, vec4 f, float fine){
  float y = max((p.y - g)/max(f.x, 1.), 0.); if(y > 1.3 || f.y < .01) return 0.;
  float prof = f.y * smoothstep(1.28, .15, y);
  float n = puff(p, fine); gN = n;
  float d = prof*1.75 - (1.-n)*1.75*mix(.45, 1., smoothstep(0., .6, y));
  return fine < 0. ? clamp(d*1.15, 0., 1.) : clamp(d*4.2, 0., 1.);
}
void main(){
  vec3 d = normalize(uF + uR*(uv.x*2.-1.)*uTan.x + uU*(uv.y*2.-1.)*uTan.y);
  float z = texture(uDepth, uv).r; float lin = 2.*uNear*uFar/(uFar+uNear-(z*2.-1.)*(uFar-uNear)); float tEnd = z >= 1. ? 1e5 : lin/dot(d, uF);
  vec2 lo = (FR.xy - uCam.xz)/d.xz, hi = (FR.xy+FR.zw - uCam.xz)/d.xz; vec2 mn = min(lo,hi), mx = max(lo,hi);
  float t0 = max(max(mn.x, mn.y), 0.), t1 = min(min(mx.x, mx.y), tEnd);
  o = vec4(0.,0.,0.,1.); oZ = vec4(1e5,0.,0.,0.);
  if(t1 <= t0) return;
  float j = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))) + uFrame*.618);
  bool in_ = false; float last = 4., t = t0 + j*8., T = 1., zd = 0., zw = 0.; vec3 C = vec3(0.);
  float ph = pow(max(dot(d, uSunDir), 0.), 6.);
  vec3 skyUp = skyAmbient(vec3(0.,1.,0.)), skySide = skyAmbient(normalize(vec3(-d.x, .25, -d.z))), low = skyAmbient(vec3(0.,-1.,0.));
  for(int i=0;i<96;i++){
    if(t > t1 || T < .02) break;
    vec3 p = uCam + d*t; vec4 f = flow(p); float g = ground(p.xz);
    float over = p.y - (g + f.x*1.28);
    if(f.y < .012 || over > 0.){ last = max(f.y < .012 ? 11. : 3.5, over*.62) * (1. + t*.0006); t += last; in_ = false; continue; }
    float st = clamp(f.x*.055, 1.4, 5.5) * (1. + t*.0008) * mix(1., 1.9, 1.-T);
    if(!in_){ in_ = true; t -= last*j; p = uCam + d*t; f = flow(p); g = ground(p.xz); }
    float a = dens(p, g, f, t < 460. ? 1.5 + .5*smoothstep(460., 160., t) : step(t, 1100.));
    if(a > .004){
      float lump = smoothstep(.40, .80, gN);
      float sg = a * .135 * mix(1., .55, smoothstep(60., 0., t));
      // Light: how much more cloud lies toward the sun, and how deep under the top we are.
      vec3 q = p + uSunDir*13.; float s1 = dens(q, ground(q.xz), flow(q), -1.);
      q = p + uSunDir*36.; float s2 = dens(q, ground(q.xz), flow(q), -1.);
      float sh = exp(-(s1*1.5 + s2*1.8 + a*.45));
      q = p + vec3(-d.x*8., 15., -d.z*8.); float s3 = dens(q, ground(q.xz), flow(q), -1.);
      float y = clamp((p.y-g)/max(f.x,1.), 0., 1.2);
      float ao = mix(.62, 1.1, smoothstep(.0, .95, y)) * mix(.70, 1.10, exp(-s3*1.5)) * mix(.86, .56 + .62*lump, .3 + .7*smoothstep(2300., 700., t));
      vec3 L = uSunCol * sunVis(p) * (sh*(.92+ph*1.3) + .07);
      L += (skyUp*1.62 + skySide*.46 + low*.4) * ao;
      float k = exp(-sg*st); C += T*(1.-k)*L*vec3(.93,.955,.985); zd += T*(1.-k)*t; zw += T*(1.-k); T *= k;
    }
    t += st*(.85+.3*j);
  }
  if(zw > 0.){ zd /= zw; float A = 1.-T; vec3 c = C/max(A,1e-3); c = aerial(c, uCam + d*zd); C = c*A; }
  o = vec4(C, T); oZ = vec4(zw > .25 ? zd : 1e5, 0., 0., 0.);
}`);

  const COMP = program('cloud-comp', FSQ, `
in vec2 uv; out vec4 o; uniform sampler2D uC; uniform vec2 uPx;
void main(){ vec4 c = texture(uC, uv)*4.; c += (texture(uC, uv+vec2(uPx.x,0.))+texture(uC, uv-vec2(uPx.x,0.))+texture(uC, uv+vec2(0.,uPx.y))+texture(uC, uv-vec2(0.,uPx.y)))*2.;
  c += texture(uC, uv+uPx)+texture(uC, uv-uPx)+texture(uC, uv+vec2(uPx.x,-uPx.y))+texture(uC, uv+vec2(-uPx.x,uPx.y)); o = c/16.; }`);

  // The flakes. One draw call, no buffers: everything follows from the flake's number.
  const FLAKES = program('flakes', noise + env + SCAR + PATH + `
uniform mat4 uVP; uniform sampler2D uH, uCloudZ, uBroad; uniform float uPxK, uFrame, uGain;
out vec4 vC; flat out float vS;
void main(){
  int id = gl_VertexID, p = id % NP; bool dust = p >= CORE;
  vec3 r = h33(uint(id)); vec3 r2 = h33(uint(id) ^ 0x9e3779b9u);
  Par a = parcelAt(p, uT);
  gl_Position = vec4(9.,9.,9.,1.); gl_PointSize = 0.; vC = vec4(0.); vS = 0.;
  if(a.k < .01) return;
  float an = r.x*6.2832, rad = sqrt(r.y);
  vec2 off = vec2(cos(an), sin(an))*rad;
  vec3 P; float size, al;
  if(dust){
    float R = 9. + a.h*.75; float tw = uT*(.35+r2.x*.6)*(r2.y<.5?-1.:1.);
    off = mat2(cos(tw), sin(tw), -sin(tw), cos(tw))*off;
    P.xz = a.xz + off*R; float g = textureLod(uH, landUV(P.xz), 0.).r;
    float top = a.h*(.20 + 1.15*pow(r.z, 1.35));
    P.y = max(g + .3, textureLod(uBroad, landUV(P.xz), 0.).r + top + 2.5*sin(uT*(.7+r2.z)+r.x*40.));
    size = mix(.22, .62, r2.y*r2.y); al = a.k*.75*uGain;
  } else {
    float R = 7.5 + a.v*.14; P.xz = a.xz + off*R; float x1, x2; float sc = scarAt(P.xz, x1, x2); float g = textureLod(uH, landUV(P.xz), 0.).r + sc;
    float hop = a.v*.085*pow(r.z, 2.2)*(1.+sin(uT*(3.+4.*r2.x)+r2.y*40.)*.6);
    P.y = g + .15 + hop; size = mix(.30, 1.25, r2.y*r2.y*r2.y); al = a.k*.9;
  }
  vec3 e = P - uCam; float d = length(e);
  gl_Position = uVP*vec4(e, 1.);
  if(gl_Position.w <= .1) return;
  float px = size*uPxK/d; float s = clamp(px, 1.15, 46.); al *= min(1., px*px/(s*s)*1.) ;
  al *= smoothstep(.4, 3., d); vS = s;
  vec2 suv = gl_Position.xy/gl_Position.w*.5+.5; float cz = textureLod(uCloudZ, suv, 0.).r; al *= mix(1., .10, smoothstep(0., 26., d - cz));
  float vis = sunVis(P);
  vec3 c = uSunCol*vis*(.35+.75*r2.x) + mix(vec3(.17,.23,.40), vec3(.45,.62,.92), uDay)*(.85+.3*r2.y);
  // Now and then one of them flashes.
  float fl = pow(max(0., sin(uT*(6.+9.*r2.z) + r.x*90.)), 40.); c += uSunCol*vis*fl*2.2 + vec3(.5,.7,1.)*fl*.35;
  vC = vec4(aerial(c, P), al);
  gl_PointSize = s;
}`, `in vec4 vC; flat in float vS; out vec4 o; void main(){ float a = 1.; if(vS > 1.6){ float r = length(gl_PointCoord-.5)*2.; a = smoothstep(1., mix(.0, .55, clamp(vS/10.,0.,1.)), r); } o = vec4(vC.rgb*vC.a*a, vC.a*a); }`);

  // "All rise." The same million leave the ground, stand together as one crystal, and come down as rain.
  const COURT = program('court', noise + env + PATH + `
uniform mat4 uVP; uniform sampler2D uH, uSites, uLand; uniform float uPxK, uRise, uFall, uBloom, uSpin, uScale; uniform vec3 uC, uX, uY, uZ;
out vec4 vC; flat out float vS;
vec3 flower(vec3 r){ return r.x<.30 ? vec3(.95,.72,.05) : r.x<.52 ? vec3(.93,.92,.88) : r.x<.70 ? vec3(.10,.13,.80) : r.x<.86 ? vec3(.62,.16,.62) : vec3(.90,.16,.22); }
void main(){
  int id = gl_VertexID, p = id % NP; vec3 r = h33(uint(id)), r2 = h33(uint(id)^0x9e3779b9u);
  vec3 P = vec3(0.), E, col = vec3(0.); float rad = 0., size = 1., al = 0.;
  if(uFall < 1.){
  // Where it was lying.
  Par a = parcelAt(p, 1e4); float an = r.x*6.2832; vec2 xz = a.xz + vec2(cos(an), sin(an))*sqrt(r.y)*(p >= CORE ? 26. : 8.);
  vec3 P0 = vec3(xz.x, textureLod(uH, landUV(xz), 0.).r + 2.5*r.z, xz.y);
  // Where it stands in the crystal.
  int k = int((uint(id)*611953u) & 1048575u); vec2 q = texelFetch(uSites, ivec2(k & 1023, k >> 10), 0).xy; rad = length(q);
  float cs = cos(uSpin), sn = sin(uSpin); vec2 qr = mat2(cs, sn, -sn, cs)*q;
  vec3 P1 = uC + (uX*qr.x + uY*qr.y)*uScale + uZ*(r2.x-.5)*uScale*.045*(1.2-rad);
  float dl = r.x*.30 + r2.y*.16 + .10*rad; float u = clamp((uRise - dl)/(1.-.56), 0., 1.); float e = u*u*u*(u*(u*6.-15.)+10.);
  // Up in a slow spiral, then into line.
  P = mix(P0, P1, e); float mid = e*(1.-e)*4.; float th = (1.-e)*1.9*(.6+r2.z); vec3 rel = P - uC; float c2 = cos(th*mid), s2 = sin(th*mid); rel.xz = mat2(c2, s2, -s2, c2)*rel.xz; P = uC + rel;
  P += vec3(sin(P.z/71.+P.y/43.+uTime*.3), sin(P.x/67.+P.z/51.-uTime*.2), sin(P.y/59.+P.x/83.+uTime*.25))*38.*mid; P.y += mid*60.*r2.z;
  P += (h33(uint(id)+77u)-.5)*.8*sin(uTime*(1.+r.x)+r.z*50.)*e;
  float vis = sunVis(P); E = P - uCam;
  float ridge = texelFetch(uSites, ivec2(k & 1023, k >> 10), 0).z;
  vec3 prism = .5+.5*cos(6.2832*(rad*1.3 + dot(normalize(E), uX)*1.8 + r.z*.16 + vec3(0.,.33,.67)));
  vec3 lit = uSunCol*vis*(.18+.30*r2.x) + skyAmbient(-normalize(E))*.75; float shade = smoothstep(-.9, .8, dot(q, vec2(.62, .78)) + (r.z-.5)*.25);
  vec3 ice = mix(vec3(.16,.30,.72), vec3(1.55,1.05,.86), shade)*(.62+.38*vis) * (.30 + 2.1*ridge*ridge) + (prism-.35)*.16;
  col = mix(lit*1.25, max(ice, 0.), e);
  float fl = pow(max(0., sin(uTime*(1.2+3.*r2.z) + r.x*90.)), 60.); col += (uSunCol*.8+.4)*fl*e*1.5;
  size = mix(.6, 1.3, r2.y)*(1.+mid*.5); al = mix(.85, .60, e)*smoothstep(0., .06, uRise + .001);
  }
  // The sentence.
  if(uFall > 0.){
    float d2 = (1.-rad)*.34*r2.x + r.y*.34 + .05*rad; float f = clamp((uFall - d2)/.30, 0., 1.);
    int g = int((uint(id)*40503u) & 65535u); vec2 lz = texelFetch(uLand, ivec2(g & 255, g >> 8), 0).xy*2048.; lz += (h33(uint(id)+5u).xy + h33(uint(id)+9u).xy - 1.)*13.;
    float gy = textureLod(uH, landUV(lz), 0.).r; vec3 P2 = vec3(lz.x, gy + .35, lz.y);
    float drop = f*f; vec3 Q = vec3(mix(P.xz, P2.xz, smoothstep(0.,1.,f)), mix(P.y, P2.y, drop)).xzy; Q.y = max(Q.y, gy+.3); P = Q; E = P - uCam;
    vec3 rain = uSunCol*(.30+.9*pow(max(dot(normalize(E), uSunDir),0.),2.)) + vec3(.25,.4,.6)*.5; col = mix(col, rain, smoothstep(0.,.15,f)); size = mix(size, .75, smoothstep(0.,.1,f)); al = mix(al, .65, smoothstep(0.,.2,f));
    float land = smoothstep(.985, 1., f); if(land > 0.){ float bl = clamp(uBloom*1.5 - r2.z*.5 - gy/1500., 0., 1.); vec3 fc = flower(vec3(vnoise(lz/27.+4.)*.75+r.x*.35-.05, r.yz)); float vis = sunVis(P);
      float line = mix(-300., 1500., uMelt); float ok = smoothstep(line, line-90., gy)*smoothstep(760., 520., gy); vec3 fcol = fc*(uSunCol*vis*.62 + skyAmbient(vec3(0.,1.,0.))*.7);
      col = mix(col, fcol, land); size = mix(size, .40*bl*(.6+.8*r2.x), land); al = mix(al, .95*ok*step(.02,bl)*step(r2.y, mix(.16, .75, smoothstep(520., -200., lz.y)))*smoothstep(16., 46., length(E))*smoothstep(2600.,900.,length(E)), land); }
  }
  float d = length(E); gl_Position = uVP*vec4(E,1.); vC = vec4(0.); vS = 0.; gl_PointSize = 0.; if(gl_Position.w <= .1){ gl_Position = vec4(9.); return; }
  float px = size*uPxK/d, s = clamp(px, 1., 24.); al *= min(1., px*px/(s*s)); al *= mix(smoothstep(12., 70., d), 1., step(1., uFall)); vS = s;
  vC = vec4(aerial(col, P), al); gl_PointSize = s;
}`, `in vec4 vC; flat in float vS; out vec4 o; void main(){ float a = 1.; if(vS > 1.6){ float r = length(gl_PointCoord-.5)*2.; a = smoothstep(1., .45, r); } o = vec4(vC.rgb*vC.a*a, vC.a*a); }`);

  // Quiet snowfall around the viewer; in spring the same specks are pollen.
  const FALL = program('fall', noise + env + `
uniform mat4 uVP; uniform float uPxK, uSnowing; uniform vec3 uWind; out vec4 vC;
void main(){ vec3 r = h33(uint(gl_VertexID)+99u); float B = mix(9., 46., fract(r.x*7.31)); vec3 w = mix(vec3(.5,-1.05,.25), vec3(.25,.05,.1), uMelt); vec3 p = r*B + (w*(.7+.6*r.y) + uWind)*uTime; p += .25*sin(uTime*(.6+r.zxy)+r*40.);
  vec3 e = mod(p - uCam, B) - .5*B; gl_Position = uVP*vec4(e,1.); gl_PointSize = 0.; vC = vec4(0.); if(gl_Position.w < .15 || r.z > uSnowing){ gl_Position = vec4(9.); return; }
  float d = length(e), px = mix(.010,.026,r.y)*uPxK/d, s = clamp(px, 1.2, 34.); float al = min(1., px*px/(s*s))*smoothstep(.5*B, .3*B, d)*smoothstep(.3,1.4,d);
  float pro = pow(max(dot(normalize(e), uSunDir),0.), 4.); vec3 c = mix(skyAmbient(vec3(0.,1.,0.))*1.9 + vec3(.36,.36,.40), uSunCol*(.15+1.2*pro)*vec3(1.,.9,.5), uDay*uMelt); vC = vec4(c, al*mix(.85,.5,uMelt)); gl_PointSize = s*1.3; }`, `in vec4 vC; out vec4 o; void main(){ float r = length(gl_PointCoord-.5)*2.; float a = smoothstep(1., .1, r)*vC.a; o = vec4(vC.rgb*a, a); }`);

  let field, raw;
  S.init = () => { raw = target(328, 528, ['rgba16f']); field = target(328, 528, ['rgba16f']); S.field = field; };

  // Everything here is a pure function of simulated time, so scrubbing is free.
  S.field_ = (E) => {
    gl.disable(gl.DEPTH_TEST); raw.bind(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    SPLAT.use().set(E.env).set({ uPath: E.path, uT: E.scar.uT }); gl.bindVertexArray(empty); gl.drawArrays(gl.POINTS, 0, JLT.Slide.DUST);
    gl.disable(gl.BLEND);
    field.bind(); RESOLVE.use().set({ uT0: raw.c[0], uPx: [1 / 328, 1 / 528], uClear: E.clear ?? 1 }); tri();
  };
  S.cloud = (E, cam, P) => {
    S.field_(E);
    P.cloud.bind(); const t = Math.tan(cam.fov / 2);
    CLOUD.use().set(E.env).set({ uDepth: P.scene.d, uBroad: JLT.Land.broad, uField: field.c[0], uVol: E.vol, uF: cam.vp.f, uR: cam.vp.r, uU: cam.vp.u, uTan: [t * cam.vp.aspect, t], uNear: cam.vp.near, uFar: cam.vp.far, uT: E.scar.uT, uFrame: E.frame % 8, uDrift: E.drift }); tri();
    P.scene.bind(); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.SRC_ALPHA); gl.depthMask(false);
    COMP.use().set({ uC: P.cloud.c[0], uPx: [1 / P.cloud.w, 1 / P.cloud.h] }); tri();
    gl.depthMask(true); gl.enable(gl.DEPTH_TEST);
  };
  // No powder yet: tell the flakes nothing is in the way.
  S.noCloud = (P) => { P.cloud.bind(); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 1]); gl.clearBufferfv(gl.COLOR, 1, [1e5, 0, 0, 0]); };
  S.flakes = (E, cam, P) => {
    P.scene.bind(); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    FLAKES.use().set(E.env).set(E.scar).set({ uPath: E.path, uVP: cam.vp.m, uH: JLT.Land.near.H, uBroad: JLT.Land.broad, uCloudZ: P.cloud.c[1], uPxK: P.scene.h / (2 * Math.tan(cam.fov / 2)), uGain: Math.min(1, (E.clear ?? 1) * 4) });
    gl.bindVertexArray(empty); gl.drawArrays(gl.POINTS, 0, E.count || COUNT);
    gl.depthMask(true); gl.disable(gl.BLEND);
  };
  S.fall = (E, cam, P) => {
    P.scene.bind(); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    FALL.use().set(E.env).set({ uVP: cam.vp.m, uPxK: P.scene.h / (2 * Math.tan(cam.fov / 2)), uSnowing: E.snowing, uWind: E.wind || [0, 0, 0] });
    gl.bindVertexArray(empty); gl.drawArrays(gl.POINTS, 0, 3800); gl.depthMask(true); gl.disable(gl.BLEND);
  };

  // Seats in the crystal, and somewhere to fall afterwards.
  S.summon = (id) => {
    const n = COUNT, s = JLT.Crystal.sites(id, n), a = new Uint16Array(n * 4), H = JLT.half, h = JLT.Crystal.hash;
    for (let i = 0; i < n; i++) { a[i * 4] = H(s[i * 3]); a[i * 4 + 1] = H(s[i * 3 + 1]); a[i * 4 + 2] = H(s[i * 3 + 2]); }
    if (S.sites) gl.deleteTexture(S.sites.tex);
    S.sites = JLT.G.texture(1024, 1024, 'rgba16f', { data: a, filter: 'nearest' });
    if (!S.landing) {
      const b = new Uint16Array(65536 * 4), L = JLT.Land; let k = 0;
      for (let i = 0; k < 65536 && i < 900000; i++) {
        const near = h(i * 5) < .45, x = near ? (h(i * 5 + 1) - .5) * 620 : (h(i * 5 + 1) - .5) * 2300, z = near ? 80 + 560 * h(i * 5 + 2) : -950 + 2000 * h(i * 5 + 2), y = L.height(x, z);
        if (y > 760 || Math.abs(L.height(x + 7, z) - y) + Math.abs(L.height(x, z + 7) - y) > 7.5) continue;
        b[k * 4] = H(x / 2048); b[k * 4 + 1] = H(z / 2048); k++;
      }
      S.landing = JLT.G.texture(256, 256, 'rgba16f', { data: b, filter: 'nearest' });
    }
  };
  // k: { rise, fall, bloom, spin, scale, c, x, y, z }
  S.court = (E, cam, P, k) => {
    P.scene.bind(); gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    COURT.use().set(E.env).set({ uPath: E.path, uVP: cam.vp.m, uH: JLT.Land.near.H, uSites: S.sites, uLand: S.landing, uPxK: P.scene.h / (2 * Math.tan(cam.fov / 2)), uRise: k.rise, uFall: k.fall, uBloom: k.bloom, uSpin: k.spin, uScale: k.scale, uC: k.c, uX: k.x, uY: k.y, uZ: k.z });
    gl.bindVertexArray(empty); gl.drawArrays(gl.POINTS, 0, E.count || COUNT); gl.depthMask(true); gl.disable(gl.BLEND);
  };
  return S;
})();
