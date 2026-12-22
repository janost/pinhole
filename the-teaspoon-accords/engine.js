// Loom: draws embroidery. Every stitch is one instanced quad that a fragment shader turns into
// twisted wool, gold thread, glass or steel. Stitches go to a G-buffer (colour, normal + height,
// fibre direction + material); one lighting pass then lights thread and linen together.
(() => {
'use strict';

const FLOATS = 10, STRIDE = FLOATS * 4;
const PARTS = 256, ROWS = 160;

const KIND = { THREAD: 0, SEA: 1, SHADOW: 2, NEEDLE: 3, BEAD: 4, SEABEAD: 6 };
const MAT = { WOOL: 0, SILK: .4, GOLD: 1 };

// ---------------------------------------------------------------- shaders

const SEA_FN = `
// Same function as Loom.sea() in JS, which floats the ships.
uniform vec4 uSplash;            // x, age, strength
vec2 seaMove(float x, float t){
  float a = .0115*sin(x*8.7 - t*1.05) + .0062*sin(x*17.3 - t*1.62 + 1.3) + .0030*sin(x*33.1 + t*1.9 + .4);
  float b = .0075*cos(x*8.7 - t*1.05) + .0045*cos(x*17.3 - t*1.62 + 1.3);
  float d = abs(x - uSplash.x), fr = uSplash.y*.42;
  a += uSplash.z*exp(-uSplash.y*1.1)*exp(-d*3.2)*sin((d - fr)*34.)*smoothstep(fr+.05, fr-.02, d);
  return vec2(b, a);
}`;

const STITCH_VS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec4 aP;
layout(location=1) in vec4 aW;
layout(location=2) in vec4 aC;
layout(location=3) in vec4 aI;
uniform mat4 uVP;
uniform float uOx, uT, uTime, uPx, uLift;
uniform int uRow;
uniform vec4 uPtr;
uniform highp sampler2D uParts;
out vec2 vUV; out vec3 vCol;
flat out vec4 vDir; flat out vec4 vA; flat out vec4 vB; out vec2 vLocal;
${SEA_FN}
void main(){
  vec2 p0 = aP.xy, p1 = aP.zw;
  float w = aW.x, z = aW.y + uLift;
  float grow = clamp((uT - aW.z)/max(aW.w,1e-4), 0., 1.);
  int part = int(aI.x+.5), kind = int(aI.y+.5);
  bool bead = kind == ${KIND.BEAD} || kind == ${KIND.SEABEAD};
  float seed = aI.z/255.;
  float glow = 0., scale = 1.;
  gl_Position = vec4(2.,2.,2.,1.);
  if(grow <= 0.) return;
  if(!bead) p1 = mix(p0, p1, grow);
  if(part > 0){
    vec4 m = texelFetch(uParts, ivec2(part*2, uRow), 0);
    vec4 q = texelFetch(uParts, ivec2(part*2+1, uRow), 0);
    if(q.w > .5) return;
    p0 = vec2(m.x*p0.x + m.z*p0.y, m.y*p0.x + m.w*p0.y) + q.xy;
    p1 = vec2(m.x*p1.x + m.z*p1.y, m.y*p1.x + m.w*p1.y) + q.xy;
    scale = sqrt(abs(m.x*m.w - m.y*m.z)); w *= scale;
    glow = q.z;
  }
  if(kind == ${KIND.SEA} || kind == ${KIND.SEABEAD}){
    float dep = aI.w/255.;                      // 0 at the surface, 1 at the bottom
    float k = 1. - dep*.82;
    p0 += seaMove(p0.x + uOx - dep*.10, uTime)*k;
    p1 += seaMove(p1.x + uOx - dep*.10, uTime)*k;
  }
  // A thumb behind the cloth.
  vec2 c = (p0+p1)*.5 + vec2(uOx,0.); vec2 dp = c - uPtr.xy;
  z += uPtr.w*exp(-dot(dp,dp)/(uPtr.z*uPtr.z));

  vec2 d = p1 - p0; float len = length(d);
  vec2 dir = len > 1e-6 ? d/len : vec2(1.,0.);
  vec2 nrm = vec2(-dir.y, dir.x);
  vec4 cc = uVP*vec4((p0+p1)*.5 + vec2(uOx,0.), z, 1.);
  float px = w*uPx/max(cc.w,1e-3);              // thread width in pixels
  float wide = kind == ${KIND.THREAD} || kind == ${KIND.SEA} ? mix(1.15, 1.7, smoothstep(5., 14., px)) : 1.05;
  if(px < 5.) wide = 1. + 1.3/px;
  float hw = w*.5;
  float cu = float(gl_VertexID & 1), cv = float(gl_VertexID >> 1)*2.-1.;
  vec2 pos; float ext;
  if(bead){
    float pop = grow*(1.+.5*sin(grow*3.1416));
    ext = hw*1.1*pop; dir = vec2(1.,0.); nrm = vec2(0.,1.);
    pos = p0 + dir*(cu*2.-1.)*ext + nrm*cv*ext;
    vUV = vec2((cu*2.-1.)*1.1, cv*1.1);
  } else {
    ext = hw*.9;
    float u = mix(-ext, len+ext, cu);
    pos = p0 + dir*u + nrm*cv*hw*wide;
    vUV = vec2(u/w, cv*wide);
  }
  vLocal = pos;
  vCol = aC.rgb*aC.rgb;                          // cheap sRGB decode
  vDir = vec4(dir, nrm);
  vA = vec4(len/w, px, aC.a, seed);
  vB = vec4(bead ? float(${KIND.BEAD}) : float(kind), glow, z > .0062 ? .0022 : z, w);   // things held above the cloth bring their own shadow
  gl_Position = uVP*vec4(pos + vec2(uOx,0.), z, 1.);
}`;

const STITCH_FS = `#version 300 es
precision highp float;
in vec2 vUV; in vec3 vCol; in vec2 vLocal;
flat in vec4 vDir; flat in vec4 vA; flat in vec4 vB;
uniform sampler2D uNoise;
layout(location=0) out vec4 oCol;
layout(location=1) out vec4 oNrm;
layout(location=2) out vec4 oMat;
const float PI = 3.14159265;
void emit(vec3 col, vec2 n, float h, vec2 fib, float mat, float glow, float a){
  vec2 f2 = vec2(fib.x*fib.x - fib.y*fib.y, 2.*fib.x*fib.y);
  float m = glow > .004 ? .56 + .44*clamp(glow,0.,1.) : mat*.5;     // two ranges share one byte
  oCol = vec4(sqrt(clamp(col,0.,1.)), a);
  oNrm = vec4(n, h, a);
  oMat = vec4(f2*.5+.5, m, a);
}
void main(){
  float len = vA.x, px = vA.y, mat = vA.z, seed = vA.w;
  int kind = int(vB.x+.5);
  vec2 dir = vDir.xy, nrm = vDir.zw;
  float u = vUV.x, v = vUV.y;
  if(kind == ${KIND.BEAD}){
    float r = length(vUV); float a = clamp((1.-r)*px*.5 + .5, 0., 1.);
    if(a < .01) discard;
    float h = sqrt(max(0., 1.-r*r));
    // The hole the thread goes through.
    float hole = smoothstep(.30, .16, r)*smoothstep(8., 16., px);
    vec2 n = vUV*(1.-hole*1.6);
    emit(vCol*(1.-.75*hole), n*.97, vB.z + h*vB.w*.5, vec2(1.,0.), mat, vB.y, a);
    return;
  }
  if(kind == ${KIND.SHADOW}){
    float e = max(0., max(-u, u-len));
    float s = exp(-3.*(v*v + e*e*2.));
    oCol = vec4(0.,0.,0., s*mat*smoothstep(1.05,.7,abs(v)));
    oNrm = vec4(0.); oMat = vec4(0.);
    return;
  }
  if(kind == ${KIND.NEEDLE}){
    float t = clamp(u/len, 0., 1.);
    float hw = t < .72 ? pow(t/.72, .55) : 1.;
    hw *= smoothstep(1.02, .97, t);
    float vv = v/max(hw,.03);
    float eye = smoothstep(.05,.025, abs(t-.91))*smoothstep(.5,.3,abs(v));
    float a = clamp((1.-abs(vv))*px*hw*.5 + .5, 0., 1.)*(1.-eye*.9);
    if(a < .01 || u < 0. || u > len) discard;
    float h = sqrt(max(0.,1.-vv*vv));
    emit(vec3(.72,.74,.78), nrm*vv*.96, vB.z + h*vB.w*.5, dir, 1., 0., a);
    return;
  }
  // Thread: taper where it dives into the cloth, two plies, fibres, fuzz.
  float e = min(u, len-u);
  float taper = smoothstep(-.50, .80, e);
  float hw = mix(.30, 1., sqrt(clamp((e+.46)/1.05, 0., 1.)));
  float vv = v/hw, av = abs(vv);
  float detail = smoothstep(3.5, 9., px);
  float gold = step(.7, mat);
  float ang = asin(clamp(vv,-.999,.999))/PI;
  float pitch = mix(.40, .95, gold);
  float ph = u*pitch + ang*mix(.95,.5,gold) + seed*7.;
  float f = fract(ph)*2.-1.;
  vec4 nz = texture(uNoise, vec2(ph*.55 + seed*3.1, u*.045 + seed*5.7));
  vec4 n2 = texture(uNoise, vec2(u*.013 + seed*9.3, seed*4.1));
  float cov = clamp((1.-av)*max(px*hw,.6)*.5 + .5, 0., 1.);     // one pixel of ramp
  float hair = 0.;
  if(gold < .5 && detail > .01){
    // Loose fibres standing off the edge.
    vec4 h1 = texture(uNoise, vec2(u*.09 + v*.13 + seed*2.3, v*.035 + seed*8.1));
    vec4 h2 = texture(uNoise, vec2(u*.07 - v*.16 + seed*6.3, v*.03 + seed*3.7));
    float s = max(smoothstep(.055,.0, abs(h1.r-.5)), smoothstep(.05,.0, abs(h2.g-.5)));
    float edge = smoothstep(1.7, .95, av)*step(.85,av);
    hair = s*edge*.55*detail*taper;
    cov *= 1. - detail*.35*smoothstep(.8,1.,av)*smoothstep(.35,.65,nz.b);
  }
  float a = max(cov, hair);
  if(a < .02) discard;
  float vc = clamp(vv,-1.,1.);
  float h = sqrt(max(0.,1.-vc*vc));
  float ply = sqrt(max(0.,1.-f*f*.92));
  float amp = detail*mix(.55,.8,gold);
  // Gradient of the twist phase, in the thread's own axes.
  float dv = mix(.95,.5,gold)/PI/max(.25, h);
  vec2 g = normalize(vec2(pitch, dv));
  vec2 nl = vec2(0., vc*.93) + g*f*amp*.62;
  nl.x += (u < len*.5 ? -1. : 1.)*(1.-taper)*.55;
  float fuzz = (nz.r-.5)*detail;
  nl += g*fuzz*mix(.7,.15,gold);
  vec2 n = dir*nl.x + nrm*nl.y;
  float l = length(n); if(l > .97) n *= .97/l;
  // Fibres run across the ply gradient.
  vec2 fl = normalize(vec2(g.y, -g.x)*mix(1.,.0,gold) + vec2(mix(.8,0.,gold), gold));
  fl = mix(vec2(1.,0.), fl, detail*.85 + .15*gold);
  vec2 fib = normalize(dir*fl.x + nrm*fl.y);
  float shade = .80 + .42*(n2.r-.5) + .55*(nz.r-.5)*detail + .22*(nz.g-.5)*detail;
  shade *= mix(1., .55 + .55*ply, detail*mix(.85,.6,gold));
  shade *= mix(1., .50 + .5*h, .8);
  shade *= mix(.45, 1., taper);
  vec3 col = vCol*shade*1.12;
  col = mix(col, col*vec3(1.08,1.,.88), n2.g*.35);
  if(hair > cov) col = vCol*.95;
  emit(col, n, vB.z + (h*(.72+.28*ply*detail))*vB.w*.5*mix(.25,1.,taper), fib, mat, vB.y, a);
}`;

const QUAD_VS = `#version 300 es
out vec2 vQ; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vQ = p; gl_Position = vec4(p*2.-1.,0.,1.); }`;

const NOISE_FS = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform float uN;
float h(vec2 p, float s){ p = mod(p, s); vec3 a = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); a += dot(a,a.yzx+33.33); return fract((a.x+a.y)*a.z); }
float vn(vec2 p, float s){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h(i,s),h(i+vec2(1,0),s),f.x), mix(h(i+vec2(0,1),s),h(i+vec2(1,1),s),f.x), f.y); }
float fbm(vec2 p, float s){ float a=.5,r=0.; for(int i=0;i<4;i++){ r+=a*vn(p+float(i)*7.,s); p*=2.; s*=2.; a*=.5; } return r/.9375; }
void main(){
  vec2 p = vQ;
  o = vec4(fbm(p*32.,32.), fbm(p*32.+11.,32.), vn(p*128.,128.), fbm(p*8.+3.,8.));
}`;

// Plain-weave linen, tiled: height, normal, tone. Pre-rendered so mipmaps keep it free of moire.
const LINEN_FS = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uNoise;
const float N = 72.; const float PI = 3.14159265;
float nz(vec2 p){ return textureLod(uNoise, p, 0.).r; }
vec2 weave(vec2 p){                 // height, tone
  vec2 q = p*N;
  q += (vec2(nz(vec2(p.y, floor(q.x)/N*5.)), nz(vec2(p.x, floor(q.y)/N*5.+.5)))-.5)*.55;
  vec2 i = floor(q), f = fract(q)-.5;
  float ww = .43 + .16*(nz(vec2(i.x*.137, p.y*2.))-.5) + .10*(nz(vec2(i.x*.31,.2))-.5);
  float wf = .43 + .16*(nz(vec2(i.y*.173, p.x*2.))-.5) + .16*(nz(vec2(i.y*.37,.7))-.5);
  float s = mod(i.x+i.y, 2.)*2.-1.;
  float hw = sqrt(max(0.,1.-f.x*f.x/(ww*ww)))*.55 + s*.42*cos(f.y*PI) ;
  float hf = sqrt(max(0.,1.-f.y*f.y/(wf*wf)))*.55 - s*.42*cos(f.x*PI) ;
  if(abs(f.x) > ww) hw = -1.; if(abs(f.y) > wf) hf = -1.;
  float h = max(max(hw,hf), -.7);
  bool warp = hw > hf;
  float fib = warp ? nz(vec2(q.x*.42, p.y*1.5+i.x*.13)) : nz(vec2(q.y*.42, p.x*1.5+i.y*.13));
  float tone = .5 + .55*(fib-.5) + .5*((warp ? nz(vec2(i.x*.71,.1)) : nz(vec2(i.y*.53,.4)))-.5);
  if(h < -.6) tone *= .45;
  return vec2(h + (fib-.5)*.25, tone);
}
void main(){
  float e = 1./2048.;
  vec2 c = weave(vQ); float hx = weave(vQ+vec2(e,0.)).x, hy = weave(vQ+vec2(0.,e)).x;
  vec2 g = vec2(c.x-hx, c.x-hy)/(e*N);
  vec2 n = g*.30; n /= sqrt(1.+dot(n,n));
  o = vec4(c.x*.4+.5, n*.5+.5, c.y);
}`;

const LIGHT_FS = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o;
uniform sampler2D uG0, uG1, uG2, uLinen, uNoise;
uniform mat4 uVP; uniform mat3 uInv; uniform vec3 uEye; uniform vec2 uRes;
uniform vec3 uCandle, uCandleCol, uSun, uSunCol, uSkyCol, uBounce;
uniform float uTime, uPulse, uNight, uLinenEnd, uShadowN;
uniform vec4 uPtr;
const float PI = 3.14159265;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
vec2 proj(vec2 p){ vec4 c = uVP*vec4(p,0.,1.); return c.xy/c.w*.5+.5; }
float shadow(vec3 P, vec3 L, float j, float soft){
  // March across the cloth toward the light, comparing the ray with the thread heights.
  float occ = 0., reach = .030*min(1., .35 + L.z*1.6);
  vec2 a = proj(P.xy), b = proj(P.xy + normalize(L.xy+1e-5)*reach);
  float rise = L.z/max(length(L.xy), .05)*reach;
  for(float i=0.;i<uShadowN;i++){
    float t = (i+.35+j)/uShadowN; t = t*t*.9+t*.1;
    float hs = textureLod(uG1, mix(a,b,t), 0.).b;
    occ = max(occ, (hs - (P.z + rise*t + .0004))/(soft + .004*t));
  }
  return 1. - clamp(occ,0.,1.);
}
vec3 env(vec3 r, vec3 L, vec3 lc){
  // A dim room: one flame, a window, dark wood.
  vec3 c = uBounce*.16 + uSkyCol*.10;
  c += uSkyCol*3.4*smoothstep(.20,.42, r.y)*smoothstep(.86,.62, r.y)*smoothstep(.55,.25, abs(r.x+.25));   // the window
  c += uBounce*1.3*smoothstep(.1,-.7, r.y);
  float d = max(0., dot(r,L));
  return c + lc*(pow(d,6.)*.8 + pow(d,18.)*1.3 + pow(d,220.)*14.);
}
void main(){
  vec4 g0 = texture(uG0, vQ), g1 = texture(uG1, vQ), g2 = texture(uG2, vQ);
  vec3 q = uInv*vec3(vQ*2.-1., 1.); vec2 p = q.xy/q.z;
  float cov = g0.a, cn = g1.a;
  float j = ign(gl_FragCoord.xy);

  // --- linen
  vec4 big = texture(uNoise, p*vec2(.21,.23)), mid = texture(uNoise, p*1.7);
  float hemY = min(p.y, 1.-p.y) + (big.r-.5)*.010 + (texture(uNoise, vec2(p.x*3.,.3)).r-.5)*.004;
  float fpx = max(1e-5, length(fwidth(p)))*1.2;
  float onCloth = smoothstep(-fpx, fpx, hemY)*smoothstep(-fpx,fpx, p.x+.55 + (texture(uNoise, vec2(.7,p.y*3.)).r-.5)*.012)*smoothstep(fpx,-fpx,p.x-uLinenEnd);
  vec4 lt = texture(uLinen, p*4.6 + (mid.rg-.5)*.012);
  vec2 ln = (lt.gb*2.-1.);
  vec3 linen = mix(vec3(.60,.51,.36), vec3(.82,.73,.56), lt.a);
  linen *= .84 + .30*(big.a-.2)*1.1; linen = mix(linen, linen*vec3(.86,.74,.56), smoothstep(.55,.85,big.g)*.55);
  float hem = smoothstep(.0165,.013,hemY);
  float hemLine = smoothstep(.0022,.0,abs(hemY-.0145));
  linen *= 1.-.30*hemLine;
  float lh = lt.r*.0011 + hem*.0010;

  // --- what lies under the cloth
  vec4 wn = texture(uNoise, vec2(p.x*.35 , p.y*4.5)); vec4 wn2 = texture(uNoise, vec2(p.x*1.6, p.y*22.));
  vec3 wood = mix(vec3(.075,.040,.022), vec3(.200,.105,.052), smoothstep(.3,.7,wn.r*.6+wn2.g*.4));
  vec2 dn = vec2(0.,(wn2.g-.5)*.35);

  // --- cloth relief: slow folds, the pulse, a thumb from behind
  vec2 fold = vec2(0.);
  { float a = p.x*5.1+sin(p.y*2.2+p.x*.7)*1.6, b = p.x*2.3 - p.y*3.7 + 1.7;
    fold.x = .035*cos(a) + .022*cos(b);
    fold.y = .035*cos(a)*.35*cos(p.y*2.2+p.x*.7) - .030*cos(b);
    fold += (mid.ba-.5)*.10;
    float beat = uPulse*exp(-pow((p.y-.5)*1.7,2.));
    fold += beat*.05*vec2(sin(p.x*3.3 - uTime*2.), cos(p.y*5.)); }
  vec2 dp = p - uPtr.xy; fold += dp/(uPtr.z*uPtr.z)*uPtr.w*2.2*exp(-dot(dp,dp)/(uPtr.z*uPtr.z));

  vec3 base = mix(wood, linen, onCloth);
  vec2 bn = mix(dn, ln*.85, onCloth);
  float bh = mix(-.012, lh, onCloth);

  // blending happened on encoded colour, which is what keeps thread edges soft
  vec3 alb = mix(base, (cov > .002 ? pow(g0.rgb/max(cov,.002), vec3(2.)) : vec3(0.)), cov);
  vec2 n2 = g1.rg + bn*(1.-cn) + fold*mix(.4,1.,onCloth);
  float nl = dot(n2,n2); if(nl > .985) n2 *= sqrt(.985/nl);
  vec3 N = vec3(n2, sqrt(1.-min(.985,nl)));
  float h = g1.b + bh*(1.-cn);
  float m = cn > .002 ? g2.b/max(g2.a,.002) : 0.;
  float metal = m < .53 ? min(1., m*2.) : 0.; float glow = m < .53 ? 0. : clamp((m-.56)/.44, 0., 1.);
  metal *= cn; glow *= cn;
  vec2 f2 = cn > .002 ? g2.rg/max(g2.a,.002)*2.-1. : vec2(1.,0.);
  float fa = atan(f2.y, f2.x)*.5; vec3 F = vec3(cos(fa), sin(fa), 0.); F = normalize(F - N*dot(F,N));

  // --- cavity
  float hb = textureLod(uG1, vQ, 2.6).b, hb2 = textureLod(uG1, vQ, 4.4).b;
  float ao = 1. - clamp((hb - h)*150., 0., .62); ao *= 1. - clamp((hb2 - h)*70., 0., .40);
  // the cloth's own shadow on the table
  float under = 1.; if(onCloth < .99){ float dd = smoothstep(-.09,.0,hemY); under = mix(1.,.18,dd*(1.-onCloth)); }

  vec3 P = vec3(p, h), V = normalize(uEye - P);
  vec3 C = vec3(0.);

  // --- candle
  vec3 Lc = uCandle - P; float d2 = dot(Lc,Lc); Lc /= sqrt(d2);
  float att = .17/(d2 + .085)*exp(-d2*.55);
  vec3 cc = uCandleCol*att;
  float lum = max(cc.r, max(cc.g,cc.b));
  float sc = lum > .03 ? shadow(P, Lc, j, .0011) : 1.;
  // --- window
  float ss = uSunCol.r > .02 ? shadow(P, uSun, fract(j+.5), .0011) : 1.;

  float wrap = mix(.28, .05, metal);
  float dc = clamp((dot(N,Lc)+wrap)/(1.+wrap),0.,1.); float ds = clamp((dot(N,uSun)+wrap)/(1.+wrap),0.,1.);
  vec3 sss = mix(vec3(1.), normalize(alb+.02)*1.732, .35);      // light that has been through wool
  vec3 diff = cc*dc*mix(sc*vec3(1.), sss*max(sc,.25), .25) + uSunCol*ds*mix(ss*vec3(1.), sss*max(ss,.25), .25);
  vec3 amb = mix(uBounce, uSkyCol, clamp(N.z*.5+.5+N.y*.35,0.,1.))*ao;
  C += alb*(diff*mix(ao,1.,.45) + amb)*(1.-metal*.82);

  // --- wool sheen: light rakes along the fibre
  float woolS = (1.-metal)*cn;
  { vec3 H = normalize(Lc+V); float th = dot(F,H); float s = pow(max(0.,1.-th*th), 14.);
    vec3 H2 = normalize(uSun+V); float th2 = dot(F,H2); float s2 = pow(max(0.,1.-th2*th2), 14.);
    vec3 tint = mix(vec3(.10), alb*1.25, .78);
    C += woolS*tint*.36*(cc*s*dc*sc + uSunCol*s2*ds*ss)*ao;
    float rim = pow(1.-max(0.,dot(N,V)), 3.);
    C += woolS*alb*rim*(cc*.30*sc+uSunCol*.14+uSkyCol*.2)*ao; }
  // --- metal, silk
  if(metal > .02){
    vec3 R = reflect(-V, N);
    // flat gold leaf flickers from stitch to stitch
    R.xy += (texture(uNoise, p*31.).rg-.5)*.35; R = normalize(R);
    vec3 e = env(R, Lc, cc*sc);
    e += uSunCol*ss*(pow(max(0.,dot(R,uSun)),14.)*1.1 + pow(max(0.,dot(R,uSun)),160.)*16.);
    vec3 f0 = mix(alb*vec3(1.05,.88,.62), vec3(1.), pow(1.-max(0.,dot(N,V)),5.)*.5);
    C += metal*f0*e*mix(ao,1.,.2)*mix(1.7,2.7,uNight);
  }
  // --- lit from inside
  C += glow*(alb*vec3(4.6,3.3,1.7) + vec3(.46,.25,.05)*smoothstep(.03,.14,dot(alb,vec3(.333))))*(.35+.65*h/.004)*mix(.62,.95,uNight);
  C *= mix(1., under, 1.-onCloth);
  o = vec4(max(C,0.), 1.);
}`;

const BRIGHT_FS = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uS; uniform float uTh;
void main(){ vec2 e = 1./vec2(textureSize(uS,0)); vec3 c=vec3(0.);
  for(int i=0;i<4;i++){ vec2 d = vec2(i&1,i>>1)*2.-1.; vec3 s = min(texture(uS,vQ+d*e).rgb, vec3(12.)); c += s/(1.+max(s.r,max(s.g,s.b))*.12); }
  c*=.25; float l=max(c.r,max(c.g,c.b)); o=vec4(c*smoothstep(uTh,uTh*2.2,l),1.); }`;
const BLUR_FS = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o; uniform sampler2D uS; uniform vec2 uD;
void main(){ vec3 c = texture(uS,vQ).rgb*.227; 
  c += (texture(uS,vQ+uD*1.385).rgb+texture(uS,vQ-uD*1.385).rgb)*.316;
  c += (texture(uS,vQ+uD*3.231).rgb+texture(uS,vQ-uD*3.231).rgb)*.0703; o=vec4(c,1.); }`;
const FINAL_FS = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o;
uniform sampler2D uS, uB0, uB1; uniform vec2 uRes; uniform mat3 uInv; uniform mat4 uVP;
uniform float uFocus, uDof, uTime, uFade, uNight, uExposure; uniform vec4 uFlame;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
vec3 agx(vec3 v){                 // Troy Sobotka's AgX, Benjamin Wrensch's fit
  const mat3 m = mat3(0.842479062253094,0.0423282422610123,0.0423756549057051,0.0784335999999992,0.878468636469772,0.0784336,0.0792237451477643,0.0791661274605434,0.879142973793104);
  v = m*v; v = clamp(log2(max(v,1e-10)), -12.47393, 4.026069); v = (v+12.47393)/16.5;
  vec3 x2=v*v, x4=x2*x2;
  return 15.5*x4*x2 - 40.14*x4*v + 31.96*x4 - 6.868*x2*v + .4298*x2 + .1191*v - .00232;
}
vec3 agxInv(vec3 v){ const mat3 m = mat3(1.19687900512017,-0.0528968517574562,-0.0529716355144438,-0.0980208811401368,1.15190312990417,-0.0980434501171241,-0.0990297440797205,-0.0989611768448433,1.15107367264116); return m*v; }
void main(){
  vec3 q = uInv*vec3(vQ*2.-1.,1.); vec2 p = q.xy/q.z;
  float w = (uVP*vec4(p,0.,1.)).w;
  float coc = clamp(abs(w-uFocus)/uFocus*uDof, 0., 1.);
  vec3 c;
  if(coc*uRes.y*.012 < .7) c = textureLod(uS,vQ,0.).rgb;
  else {
    float R = coc*.012, j = ign(gl_FragCoord.xy)*6.283; vec3 a = vec3(0.); float tw=0.;
    for(float i=0.;i<13.;i++){ float r = sqrt((i+.5)/13.)*R; float t=i*2.39996+j;
      vec3 s = textureLod(uS, vQ+vec2(cos(t)*uRes.y/uRes.x,sin(t))*r, clamp(log2(R*uRes.y*.34),0.,3.)).rgb;
      float k = 1.+min(4.,dot(s,vec3(.3)))*.5; a += s*k; tw += k; }
    c = a/tw;
  }
  vec3 b0 = texture(uB0,vQ).rgb, b1 = texture(uB1,vQ).rgb;
  c += b0*.16 + b1*.20;
  c *= uExposure;
  vec2 k = vQ-.5; float vig = 1. - dot(k*vec2(1.,1.1),k*vec2(1.,1.1))*mix(.75,1.15,uNight);
  c *= vig;
  c = agx(c);
  // a little punch on top of AgX
  float l = dot(c, vec3(.2126,.7152,.0722)); c = pow(max(c,0.), vec3(1.16)); c = l + (c-l)*1.32;
  c = agxInv(c); 
  c = clamp(c,0.,1.)*uFade;
  c += (fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61., vec2(12.9898,78.233)))*43758.5453)-.5)*.018*(1.-.5*l);
  o = vec4(c,1.);
}`;

// ---------------------------------------------------------------- stitch storage

/** Growable list of stitches. Positions are relative to the batch's own x origin. */
class Batch {
  constructor(cap = 2048) { this.n = 0; this.alloc(cap); }
  alloc(cap) {
    const buf = new ArrayBuffer(cap * STRIDE), f = new Float32Array(buf), u = new Uint8Array(buf);
    if (this.u) u.set(this.u.subarray(0, this.n * STRIDE));
    this.cap = cap; this.buf = buf; this.f = f; this.u = u;
  }
  push(x0, y0, x1, y1, w, z, col, mat = 0, part = 0, kind = 0, seed = -1, extra = 0) {
    if (this.n === this.cap) this.alloc(this.cap * 2);
    const i = this.n++, k = i * FLOATS, b = i * STRIDE, f = this.f, u = this.u;
    f[k] = x0; f[k + 1] = y0; f[k + 2] = x1; f[k + 3] = y1;
    f[k + 4] = w; f[k + 5] = z; f[k + 6] = -1; f[k + 7] = 1e-3;
    u[b + 32] = col[0]; u[b + 33] = col[1]; u[b + 34] = col[2]; u[b + 35] = mat * 255;
    u[b + 36] = part; u[b + 37] = kind; u[b + 38] = seed < 0 ? (Math.random() * 255) | 0 : seed; u[b + 39] = extra;
    return i;
  }
}

// ---------------------------------------------------------------- renderer

class Loom {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('webgl2');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('float');
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.gl = gl; this.canvas = canvas; this.w = 0; this.h = 0;
    this.P = {
      stitch: this.program(STITCH_VS, STITCH_FS), light: this.program(QUAD_VS, LIGHT_FS),
      bright: this.program(QUAD_VS, BRIGHT_FS), blur: this.program(QUAD_VS, BLUR_FS), final: this.program(QUAD_VS, FINAL_FS),
    };
    this.empty = gl.createVertexArray();
    this.noise = this.bake(NOISE_FS, 512);
    this.linen = this.bake(LINEN_FS, 2048);
    if (this.aniso) { gl.bindTexture(gl.TEXTURE_2D, this.linen); gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
    this.partsTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.partsTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, PARTS * 2, ROWS);
    this.nearest();
    this.freeRows = [...Array(ROWS).keys()];
    this.shadowN = 7;
  }
  nearest() {
    const gl = this.gl;
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
      gl.attachShader(p, sh);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  bake(fs, size) {
    const gl = this.gl, pr = this.program(QUAD_VS, fs), t = gl.createTexture(), fb = gl.createFramebuffer();
    if (this.noise) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.noise); }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, Math.log2(size) + 1, gl.RGBA8, size, size);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.viewport(0, 0, size, size); gl.useProgram(pr.p);
    if (pr.u.uNoise) gl.uniform1i(pr.u.uNoise, 0);
    gl.bindVertexArray(this.empty); gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb);
    gl.activeTexture(gl.TEXTURE0);
    return t;
  }
  target(w, h, formats, mips) {
    const gl = this.gl, fb = gl.createFramebuffer(), tex = [];
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    formats.forEach((f, i) => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      const lv = mips && mips[i] ? Math.min(6, Math.floor(Math.log2(Math.max(w, h)))) : 1;
      gl.texStorage2D(gl.TEXTURE_2D, lv, f, w, h);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, lv > 1 ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
      tex.push(t);
    });
    gl.drawBuffers(formats.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    return { fb, tex, w, h };
  }
  freeTarget(t) { if (!t) return; const gl = this.gl; gl.deleteFramebuffer(t.fb); t.tex.forEach(x => gl.deleteTexture(x)); }
  resize(w, h) {
    if (w === this.w && h === this.h) return;
    const gl = this.gl; this.w = w; this.h = h;
    this.canvas.width = w; this.canvas.height = h;
    for (const k of ['G', 'L', 'A0', 'A1', 'B0', 'B1']) this.freeTarget(this[k]);
    this.G = this.target(w, h, [gl.RGBA8, gl.RGBA16F, gl.RGBA8], [0, 1, 0]);
    this.L = this.target(w, h, [gl.R11F_G11F_B10F], [1]);
    const q = d => [Math.max(8, w / d | 0), Math.max(8, h / d | 0)];
    this.A0 = this.target(...q(4), [gl.R11F_G11F_B10F]); this.A1 = this.target(...q(4), [gl.R11F_G11F_B10F]);
    this.B0 = this.target(...q(16), [gl.R11F_G11F_B10F]); this.B1 = this.target(...q(16), [gl.R11F_G11F_B10F]);
  }

  // ---- chunks: static stitches on the GPU, moved by a row of part matrices
  chunk(batch, ox, t0, withParts = true) {
    const gl = this.gl, vbo = gl.createBuffer(), vao = gl.createVertexArray();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, batch.u.subarray(0, batch.n * STRIDE), gl.STATIC_DRAW);
    this.layout(); gl.bindVertexArray(null);
    const parts = withParts ? new Float32Array(PARTS * 8) : null;
    if (parts) for (let i = 0; i < PARTS; i++) { parts[i * 8] = 1; parts[i * 8 + 3] = 1; }
    return { vbo, vao, n: batch.n, ox, t0, parts, row: withParts ? this.freeRows.pop() ?? 0 : -1 };
  }
  dynamic(cap) {
    const gl = this.gl, vbo = gl.createBuffer(), vao = gl.createVertexArray();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, cap * STRIDE, gl.DYNAMIC_DRAW);
    this.layout(); gl.bindVertexArray(null);
    return { vbo, vao, n: 0, ox: 0, t0: 0, row: -1, batch: new Batch(cap), cap };
  }
  layout() {
    const gl = this.gl;
    for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, STRIDE, 0);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, STRIDE, 16);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, STRIDE, 32);
    gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, false, STRIDE, 36);
  }
  free(c) { const gl = this.gl; gl.deleteBuffer(c.vbo); gl.deleteVertexArray(c.vao); if (c.row >= 0) this.freeRows.push(c.row); }

  /** cam: {x, y, h: visible height at the focus, tilt, yaw, roll} */
  camera(cam, aspect) {
    const fov = .42, D = cam.h / (2 * Math.tan(fov / 2));
    const ct = Math.cos(cam.tilt), st = Math.sin(cam.tilt), cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw);
    // Eye below the focus looking up the cloth, so the far edge recedes at the top.
    const f = [sy * ct, st, -cy * ct];            // forward
    const eye = [cam.x - f[0] * D, cam.y - f[1] * D, -f[2] * D];
    let r = [f[1] * 0 - f[2] * 1, 0, f[0] * 1]; r = [-f[2], 0, f[0]];
    const rl = Math.hypot(...r); r = r.map(v => v / rl);
    let u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    if (cam.roll) { const c = Math.cos(cam.roll), s = Math.sin(cam.roll); const r2 = r.map((v, i) => v * c + u[i] * s); u = u.map((v, i) => v * c - r[i] * s); r = r2; }
    const F = 1 / Math.tan(fov / 2), n = D * .01, fa = D * 20;
    const d = v => v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2];
    const sx = F / aspect, A = (fa + n) / (n - fa), B = 2 * fa * n / (n - fa);
    const m = new Float32Array(16);
    for (let i = 0; i < 3; i++) { m[i * 4] = r[i] * sx; m[i * 4 + 1] = u[i] * F; m[i * 4 + 2] = -f[i] * A; m[i * 4 + 3] = f[i]; }
    m[12] = -d(r) * sx; m[13] = -d(u) * F; m[14] = d(f) * A + B; m[15] = -d(f);
    // Homography cloth plane -> clip (x, y, w), and back.
    const h = [m[0], m[1], m[3], m[4], m[5], m[7], m[12], m[13], m[15]];
    const [a, b, c, e, g, i2, j, k, l] = h;
    const c0 = g * l - i2 * k, c1 = i2 * j - e * l, c2 = e * k - g * j, det = a * c0 + b * c1 + c * c2;
    const inv = new Float32Array([c0, c * k - b * l, b * i2 - c * g, c1, a * l - c * j, c * e - a * i2, c2, b * j - a * k, a * g - b * e].map(v => v / det));
    return { vp: m, inv, eye, D, px: F * .5 };
  }
  project(view, x, y, z = 0) {
    const m = view.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w * .5 + .5, .5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * .5, w];
  }
  unproject(view, sx, sy) {
    const i = view.inv, X = sx * 2 - 1, Y = 1 - sy * 2, w = i[2] * X + i[5] * Y + i[8];
    return [(i[0] * X + i[3] * Y + i[6]) / w, (i[1] * X + i[4] * Y + i[7]) / w];
  }

  /** Draws everything. s: {T, time, view, chunks, dyn, lights...} */
  render(s, dest = null) {
    const gl = this.gl, { G, L } = this, v = s.view;
    gl.bindFramebuffer(gl.FRAMEBUFFER, G.fb); gl.viewport(0, 0, G.w, G.h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const p = this.P.stitch; gl.useProgram(p.p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.partsTex);
    for (const c of s.chunks) if (c.row >= 0) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, c.row, PARTS * 2, 1, gl.RGBA, gl.FLOAT, c.parts);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.uniform1i(p.u.uParts, 0); gl.uniform1i(p.u.uNoise, 1);
    gl.uniformMatrix4fv(p.u.uVP, false, v.vp); gl.uniform1f(p.u.uTime, s.time);
    gl.uniform4fv(p.u.uSplash, s.splash || [0, 99, 0, 0]); gl.uniform1f(p.u.uPx, v.px * G.h); gl.uniform4fv(p.u.uPtr, s.ptr);
    const draw = c => {
      if (!c.n) return;
      gl.uniform1f(p.u.uOx, c.ox); gl.uniform1f(p.u.uLift, c.lift || 0); gl.uniform1f(p.u.uT, s.T - c.t0); gl.uniform1i(p.u.uRow, Math.max(0, c.row));
      gl.bindVertexArray(c.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.n);
    };
    s.chunks.forEach(draw);
    for (const d of s.dyn) {
      gl.bindBuffer(gl.ARRAY_BUFFER, d.vbo); d.n = Math.min(d.cap, d.batch.n);
      if (d.n) gl.bufferSubData(gl.ARRAY_BUFFER, 0, d.batch.u, 0, d.n * STRIDE);
      draw(d);
    }
    gl.disable(gl.BLEND); gl.bindVertexArray(this.empty);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.tex[1]); gl.generateMipmap(gl.TEXTURE_2D);

    // lighting
    gl.bindFramebuffer(gl.FRAMEBUFFER, L.fb); const q = this.P.light; gl.useProgram(q.p);
    [G.tex[0], G.tex[1], G.tex[2], this.linen, this.noise].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    ['uG0', 'uG1', 'uG2', 'uLinen', 'uNoise'].forEach((n, i) => gl.uniform1i(q.u[n], i));
    gl.uniformMatrix4fv(q.u.uVP, false, v.vp); gl.uniformMatrix3fv(q.u.uInv, false, v.inv);
    gl.uniform3fv(q.u.uEye, v.eye);
    for (const k of ['uCandle', 'uCandleCol', 'uSun', 'uSunCol', 'uSkyCol', 'uBounce']) gl.uniform3fv(q.u[k], s[k]);
    gl.uniform1f(q.u.uTime, s.time); gl.uniform1f(q.u.uPulse, s.pulse); gl.uniform1f(q.u.uNight, s.night);
    gl.uniform1f(q.u.uLinenEnd, s.linenEnd ?? 1e9); gl.uniform1f(q.u.uShadowN, this.shadowN); gl.uniform4fv(q.u.uPtr, s.ptr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, L.tex[0]); if (s.dof > .02) gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, s.dof > .02 ? gl.LINEAR_MIPMAP_NEAREST : gl.LINEAR);

    // bloom
    const pass = (pr, src, dst, fn) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb); gl.viewport(0, 0, dst.w, dst.h); gl.useProgram(pr.p); gl.bindTexture(gl.TEXTURE_2D, src.tex[0]); fn(pr.u); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    pass(this.P.bright, L, this.A0, u => gl.uniform1f(u.uTh, 1.15));
    for (const [a, b] of [[this.A0, this.A1], [this.B0, this.B1]]) {
      if (a === this.B0) pass(this.P.blur, this.A0, a, u => gl.uniform2f(u.uD, 2 / a.w, 0));
      for (let i = 0; i < 2; i++) {
        pass(this.P.blur, a, b, u => gl.uniform2f(u.uD, (1 + i) / a.w, 0));
        pass(this.P.blur, b, a, u => gl.uniform2f(u.uD, 0, (1 + i) / a.h));
      }
    }
    // to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, dest); gl.viewport(0, 0, this.w, this.h);
    const f = this.P.final; gl.useProgram(f.p);
    [L.tex[0], this.A0.tex[0], this.B0.tex[0]].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.uniform1i(f.u.uS, 0); gl.uniform1i(f.u.uB0, 1); gl.uniform1i(f.u.uB1, 2);
    gl.uniform2f(f.u.uRes, this.w, this.h); gl.uniformMatrix3fv(f.u.uInv, false, v.inv); gl.uniformMatrix4fv(f.u.uVP, false, v.vp);
    gl.uniform1f(f.u.uFocus, v.D); gl.uniform1f(f.u.uDof, s.dof); gl.uniform1f(f.u.uTime, s.time);
    gl.uniform1f(f.u.uFade, s.fade); gl.uniform1f(f.u.uNight, s.night); gl.uniform1f(f.u.uExposure, s.exposure);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

/** The sea's motion at x, for anything that floats. Mirrors seaMove() in the shader. */
Loom.sea = (x, t) => .0115 * Math.sin(x * 8.7 - t * 1.05) + .0062 * Math.sin(x * 17.3 - t * 1.62 + 1.3) + .0030 * Math.sin(x * 33.1 + t * 1.9 + .4);
Loom.seaSlope = (x, t) => .0115 * 8.7 * Math.cos(x * 8.7 - t * 1.05) + .0062 * 17.3 * Math.cos(x * 17.3 - t * 1.62 + 1.3);

window.Loom = Loom; window.Batch = Batch; window.KIND = KIND; window.MAT = MAT; window.STITCH_FLOATS = FLOATS;
})();
