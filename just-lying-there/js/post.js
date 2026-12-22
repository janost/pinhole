'use strict';
// Framebuffers, the cloud noise volume, bloom, and the last pass to the screen.
JLT.Post = (() => {
  const { gl, program, texture, target, tri, FSQ } = JLT.G;
  const { noise } = JLT.GLSL;
  const P = {};

  const VOL = program('volume', FSQ, noise + `
in vec2 uv; out vec4 o; uniform float uZ; uniform float uS;
vec3 g3(ivec3 p, int n){ p = ((p % n) + n) % n; return h33(uint(p.x) + uint(p.y)*131u + uint(p.z)*17161u + uint(n)*7u); }
float perlin(vec3 p, int n){ p *= float(n); ivec3 i = ivec3(floor(p)); vec3 f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.); float r = 0.;
  for(int k=0;k<8;k++){ ivec3 c = ivec3(k&1,(k>>1)&1,(k>>2)&1); vec3 w = mix(1.-u, u, vec3(c)); r += w.x*w.y*w.z*dot(normalize(g3(i+c,n)*2.-1.), f-vec3(c)); } return r; }
float worley(vec3 p, int n){ p *= float(n); ivec3 i = ivec3(floor(p)); vec3 f = fract(p); float d = 9.;
  for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){ vec3 q = vec3(a,b,c) + g3(i+ivec3(a,b,c), n) - f; d = min(d, dot(q,q)); } return 1.-min(sqrt(d),1.); }
void main(){
  vec3 p = vec3(uv, uZ);
  float pf = 0., a = 1.; int n = 4; for(int k=0;k<4;k++){ pf += a*perlin(p, n); a *= .5; n *= 2; }
  pf = clamp(pf*.75 + .5, 0., 1.);
  float w1 = worley(p,4)*.625 + worley(p,8)*.25 + worley(p,16)*.125;
  float w2 = worley(p,8)*.6 + worley(p,16)*.28 + worley(p,32)*.12;
  float puff = worley(p,3)*.55 + worley(p,6)*.30 + worley(p,12)*.15;
  o = vec4(pf, w1, w2, puff);
}`);
  P.volume = () => {
    const n = 64, tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_3D, tex);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, n, n, n);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, n, n);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    VOL.use();
    for (let z = 0; z < n; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, z); VOL.set({ uZ: (z + .5) / n }); tri(); }
    gl.deleteFramebuffer(fb);
    return { tex, target: gl.TEXTURE_3D };
  };

  const TILE = program('tile', FSQ, noise.replace('float h21(ivec2 p){', 'float h21(ivec2 p){ p &= 63;') + `in vec2 uv; out vec4 o; void main(){ o = vec4(vnoised(uv*64.), 1.); }`);
  P.tile = () => {
    const t = target(512, 512, [{ fmt: 'rgba16f', mips: true, wrap: 'repeat' }]);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); t.bind(); TILE.use(); tri();
    gl.bindTexture(gl.TEXTURE_2D, t.c[0].tex); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameterf(gl.TEXTURE_2D, 0x84FE, 4);
    return t.c[0];
  };

  const DOWN = program('down', FSQ, `in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uFirst;
vec3 s(vec2 d){ vec3 c = min(texture(uT, uv + d*uPx).rgb, 60.); return c; }
void main(){ vec3 a = s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)); vec3 b = s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2)); vec3 c = s(vec2(0,-2))+s(vec2(0,2))+s(vec2(-2,0))+s(vec2(2,0)); 
  vec3 r = a*.125 + b*.03125 + c*.0625 + s(vec2(0.))*.125; if(uFirst>.5){ float l = max(r.r,max(r.g,r.b)); r *= smoothstep(.75, 2.2, l); } o = vec4(r,1.); }`);
  const UP = program('up', FSQ, `in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uK;
void main(){ vec3 c = vec3(0.); for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ c += texture(uT, uv+vec2(i,j)*uPx).rgb*float((2-abs(i))*(2-abs(j))); } o = vec4(c/16.*uK, 1.); }`);

  const TONE = program('tone', FSQ, noise + `
in vec2 uv; out vec4 o; uniform sampler2D uScene, uBloom; uniform float uExpo, uBloomK, uVig, uWhite, uBlack, uTime, uSat; uniform vec3 uTint; uniform vec2 uRes;
// ACES fit by Stephen Hill.
vec3 aces(vec3 c){ const mat3 A = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777), B = mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
  c = A*c; vec3 a = c*(c+.0245786)-.000090537, b = c*(.983729*c+.4329510)+.238081; return clamp(B*(a/b),0.,1.); }
void main(){
  vec2 q = uv-.5; q.x *= uRes.x/uRes.y;
  vec3 c = texture(uScene, uv).rgb + texture(uBloom, uv).rgb*uBloomK;
  c *= uExpo * uTint * mix(1., smoothstep(1.35, .25, length(q)), uVig);
  c = mix(c, vec3(7.5,7.8,8.2), uWhite*uWhite*uWhite);
  c = aces(c*1.35);
  float l = dot(c, vec3(.2126,.7152,.0722)); c = max(mix(vec3(l), c, uSat), 0.);
  c = pow(c, vec3(1./2.2)) * (1.-uBlack);
  o = vec4(c, dot(sqrt(max(c,0.)), vec3(.299,.587,.114)));
}`);

  // FXAA on the way up to native resolution, with a little sharpening and film grain.
  const LAST = program('last', FSQ, noise + `
in vec2 uv; out vec4 o; uniform sampler2D uT; uniform vec2 uPx; uniform float uTime, uGrain;
void main(){
  vec3 rm = texture(uT, uv).rgb; const vec3 W = vec3(.299,.587,.114);
  float nw = dot(texture(uT, uv+vec2(-1,-1)*uPx).rgb,W), ne = dot(texture(uT, uv+vec2(1,-1)*uPx).rgb,W), sw = dot(texture(uT, uv+vec2(-1,1)*uPx).rgb,W), se = dot(texture(uT, uv+vec2(1,1)*uPx).rgb,W), m = dot(rm,W);
  float lo = min(m,min(min(nw,ne),min(sw,se))), hi = max(m,max(max(nw,ne),max(sw,se)));
  vec3 c = rm;
  if(hi-lo > max(.045, hi*.11)){
    vec2 d = vec2(-((nw+ne)-(sw+se)), (nw+sw)-(ne+se)); float rd = max((nw+ne+sw+se)*.03125, .0078);
    d = clamp(d/(min(abs(d.x),abs(d.y))+rd), -8., 8.)*uPx;
    vec3 a = .5*(texture(uT, uv+d*(1./3.-.5)).rgb + texture(uT, uv+d*(2./3.-.5)).rgb);
    vec3 b = a*.5 + .25*(texture(uT, uv-d*.5).rgb + texture(uT, uv+d*.5).rgb); float lb = dot(b,W);
    c = (lb<lo||lb>hi) ? a : b;
  } else {
    vec3 bl = .25*(texture(uT,uv+vec2(uPx.x,0.)).rgb+texture(uT,uv-vec2(uPx.x,0.)).rgb+texture(uT,uv+vec2(0.,uPx.y)).rgb+texture(uT,uv-vec2(0.,uPx.y)).rgb);
    c = clamp(rm + (rm-bl)*.40, 0., 1.);
  }
  float g = h21(ivec2(gl_FragCoord.xy) + ivec2(fract(uTime*7.31)*4096.)) + h21(ivec2(gl_FragCoord.yx) + ivec2(fract(uTime*3.17)*4096.)) - 1.;
  c += g*uGrain*(1.1-dot(c,W));
  o = vec4(c, 1.);
}`);

  P.resize = (w, h) => {
    if (P.scene && P.scene.w === w && P.scene.h === h) return;
    if (P.scene) { [P.scene, P.over, P.cloud, P.ldr, ...P.bloom].forEach((t) => t.free()); }
    P.scene = target(w, h, ['rgba16f'], true);
    P.over = P.scene;
    const cw = Math.ceil(w / 1.9), ch = Math.ceil(h / 1.9);
    P.cloud = target(cw, ch, ['rgba16f', { fmt: 'rg16f' }]);
    P.ldr = target(w, h, ['rgba8']);
    P.bloom = [];
    let bw = w, bh = h;
    for (let i = 0; i < 6; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); P.bloom.push(target(bw, bh, ['r11g11b10'])); }
    P.over = { free() {} };
  };

  P.finish = (cw, ch, k) => {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    let src = P.scene;
    DOWN.use();
    P.bloom.forEach((b, i) => { b.bind(); DOWN.unit = 0; DOWN.set({ uT: src.c[0], uPx: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); tri(); src = b; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    UP.use();
    for (let i = P.bloom.length - 1; i > 0; i--) { const s = P.bloom[i], d = P.bloom[i - 1]; d.bind(); UP.unit = 0; UP.set({ uT: s.c[0], uPx: [1 / s.w, 1 / s.h], uK: .85 }); tri(); }
    gl.disable(gl.BLEND);
    P.ldr.bind();
    TONE.use().set({ uScene: P.scene.c[0], uBloom: P.bloom[0].c[0], uRes: [P.scene.w, P.scene.h] }).set(k); tri();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch);
    LAST.use().set({ uT: P.ldr.c[0], uPx: [1 / P.ldr.w, 1 / P.ldr.h], uTime: k.uTime, uGrain: k.uGrain }); tri();
  };
  return P;
})();
