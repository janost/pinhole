'use strict';
// The mountain. Heights are built on the GPU once, then read back so the avalanche can be simulated on them.
JLT.Land = (() => {
  const { gl, program, texture, target, tri, FSQ } = JLT.G;
  const { noise, track } = JLT.GLSL;
  const RECT = [-2048, -2560, 4096, 4096];       // x0, z0, width, depth in metres
  const FAR = [-16384, -16384 - 500, 32768, 32768];

  const BASE = program('land-base', FSQ, noise + track + `
in vec2 uv; out vec4 o; uniform vec4 uRect; uniform float uTexel;
float sp(float x, float k){ return k * log(1. + exp(clamp(x / k, -40., 40.))); }
float smn(float a, float b, float k){ float h = clamp(.5 + .5*(b-a)/k, 0., 1.); return mix(b, a, h) - k*h*(1.-h); }
float smx(float a, float b, float k){ return -smn(-a, -b, k); }
float ridged(vec2 p, int n){ float a = .5, s = 0., w = 1.; for(int i=0;i<n;i++){ float v = 1. - abs(vnoise(p)*2.-1.); v *= v; s += a*v*w; w = clamp(v*1.6, 0., 1.); p = mat2(.8,.6,-.6,.8)*p*2.07 + 9.1; a *= .5; } return s; }
void main(){
  vec2 p = uRect.xy + uv * uRect.zw;
  vec2 wp = p + 130.*(vec2(vnoise(p/620.+3.), vnoise(p/620.+31.))-.5) + 46.*(vec2(vnoise(p/210.+7.), vnoise(p/210.+71.))-.5);
  float z = p.y, x = p.x;
  float cor = smoothstep(1.55, .75, abs(x - trackX(z)) / trackW(z)) * smoothstep(-1330., -1200., z);
  vec2 q = mix(wp, p, cor * .85);
  // The face: bottom to top, five breaks of slope.
  float zz = q.y;
  float f = .030*sp(1150.-zz, 90.) + .085*sp(560.-zz, 60.) + .135*sp(330.-zz, 90.) + .22*sp(20.-zz, 90.) + .31*sp(-290.-zz, 90.) + 1.06*sp(-1232.-zz, 30.);
  float crest = 1540.;
  float cx = q.x - 80.;
  float along = .47 + .53*exp(-pow(abs(cx)/430., 1.6));
  along += .20*exp(-pow((q.x+1050.)/330., 2.)) + .27*exp(-pow((q.x-1180.)/380., 2.)) + .12*(vnoise(vec2(q.x/260., 4.))-.5) + .05*(vnoise(vec2(q.x/71., 9.))-.5);
  along *= mix(1., .45, smoothstep(1500., 2900., abs(q.x)));
  f *= along;
  // Behind the crest it falls away again.
  float back = crest*along + (q.y + 1530.) * 1.05;
  float hero = smn(f, back, 26.);
  hero = max(hero, 30.*vnoise(p/900.));
  // Spurs either side of the gully, and the gully itself.
  float dx = abs(x - trackX(z)), w = trackW(z);
  float up = smoothstep(330., -420., z);
  hero += up * (150.*smoothstep(w*.80, w*1.75, dx) * smoothstep(w*4.6, w*1.6, dx) - (34. + 82.*smoothstep(-1330., -1130., z)*smoothstep(-420., -880., z))*smoothstep(w*1.2, 0., dx)) * smoothstep(-1500., -1150., z);
  // The other mountains.
  float zv = 900. + 260.*sin(x/2400.);
  float side = abs(z - zv);
  float rise = smoothstep(300., 3000., side);
  float away = smoothstep(1350., 3300., length((p - vec2(0., -700.)) * vec2(.82, 1.)));
  float r = ridged(wp/2700. + 5.7, 5);
  float far = rise * (60. + 2750.*r*r*mix(.55, 1., smoothstep(2500., 9000., side)));
  far *= z > zv ? smoothstep(500., 2600., side) : 1.;
  float h = mix(hero, far, away);
  h += (1.-cor) * smoothstep(100., 700., h) * 105.*(ridged(wp/560., 4)-.30);
  // Valley floor, very nearly flat where Ott stands.
  h += 5.*(fbm(p/170., 4)-.5) * (1.-smoothstep(60., 400., h));
  h -= 1.6*exp(-dot(p-vec2(0., 620.), p-vec2(0., 620.))/900.);
  o = vec4(h, cor, 0., 1.);
}`);

  // Gullies: waves that always run across the slope, added octave by octave so each follows the last.
  const ERODE = program('land-erode', FSQ, noise + track + `
in vec2 uv; out vec4 o; uniform sampler2D uH; uniform vec4 uRect; uniform float uCell, uL0; uniform int uOct;
vec4 waves(vec2 p, vec2 dir){
  vec2 side = vec2(-dir.y, dir.x) * 6.2832 * .72;
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p); vec2 acc = vec2(0.); float ws = 0.;
  for(int a=-1;a<=2;a++) for(int b=-1;b<=2;b++){
    ivec2 g = ivec2(a,b); vec2 v = f - vec2(g) - (h22(i+g)-.5)*.62;
    float w = max(0., exp(-dot(v,v)*2.) - .0111);
    float t = dot(v, side); acc += vec2(cos(t), sin(t))*w; ws += w;
  }
  acc /= ws; float m = max(.55, length(acc));
  return vec4(acc/m, side);
}
void main(){
  vec2 p = uRect.xy + uv*uRect.zw; vec2 e = vec2(uCell/uRect.z, 0.);
  vec4 c = texture(uH, uv);
  vec2 g = vec2(texture(uH, uv+e.xy).r - texture(uH, uv-e.xy).r, texture(uH, uv+e.yx).r - texture(uH, uv-e.yx).r) / (2.*uCell);
  float h = c.r, L = uL0, amp = uL0*.165, keep = mix(1., .10, c.g);
  vec2 s = g;
  float cut = 0.;
  for(int k=0;k<uOct;k++){
    float sl = length(s); vec2 d = s / max(sl, 1e-4);
    vec4 w = waves(p/L + float(k)*13.7, d);
    float m = (1. - exp(-sl*sl*3.6)) * keep;
    float v = w.x; 
    h += (v*.62 - .38) * amp * m; cut += v * m * amp;
    s += -w.y * w.zw / L * amp * m * .62;
    L *= .5; amp *= k==0 ? .52 : .485;
  }
  o = vec4(h, c.g, cut, 1.);
}`);

  // Lay the winter's snow over the rock: it fills hollows, rounds edges, and will not hold on cliffs.
  const SNOW = program('land-snow', FSQ, noise + `
in vec2 uv; layout(location=0) out vec4 o; uniform sampler2D uH, uFarH; uniform vec4 uRect, uFarRect; uniform float uCell, uR, uSeam;
void main(){
  vec2 p = uRect.xy + uv*uRect.zw; vec4 c = texture(uH, uv);
  float b = 0., ws = 0.; vec2 g = vec2(0.);
  for(int i=-3;i<=3;i++) for(int j=-3;j<=3;j++){
    vec2 k = vec2(i,j); float w = exp(-dot(k,k)/5.); float h = texture(uH, uv + k*uR/uRect.zw).r;
    b += h*w; ws += w; g += k*h*w;
  }
  b /= ws; g /= ws * uR * 2.4;
  float sl = length(g);
  float n = fbm(p/38., 4) - .47;
  float hold = smoothstep(1.62, .80, sl*mix(.36, 1., uSeam) + n*.9);
  hold = max(hold, c.g*.96);
  float h = mix(c.r, max(mix(c.r, b, .82), c.r - .5) + 1.4, hold);
  // Near the edge, ease into the coarse map so the two meet.
  vec2 e = abs(uv-.5); vec4 fr = texture(uFarH, (p-uFarRect.xy)/uFarRect.zw); float k = smoothstep(.385, .492, max(e.x, e.y)) * uSeam;
  o = vec4(mix(h, fr.r, k), mix(hold, fr.g, k), c.g, 1.);
}`);

  // Normal (xz), snow cover, ambient occlusion.
  const NORM = program('land-normal', FSQ, noise + `
in vec2 uv; out vec4 o; uniform sampler2D uH; uniform vec4 uRect; uniform float uCell, uReach;
void main(){
  vec2 e = vec2(uCell/uRect.z, 0.); vec4 c = texture(uH, uv);
  vec2 g = vec2(texture(uH, uv+e.xy).r - texture(uH, uv-e.xy).r, texture(uH, uv+e.yx).r - texture(uH, uv-e.yx).r) / (2.*uCell);
  float occ = 0.; float r0 = h21(ivec2(gl_FragCoord.xy));
  for(int a=0;a<12;a++){
    float an = (float(a)+r0)*6.2832/12.; vec2 d = vec2(cos(an), sin(an)); float hz = 0.; float s = uCell*1.5;
    for(int i=0;i<11;i++){ s *= uReach; vec2 q = uv + d*s/uRect.zw; hz = max(hz, (texture(uH, q).r - c.r)/s); }
    occ += 1. - hz/sqrt(1.+hz*hz);
  }
  vec3 n = normalize(vec3(-g.x, 1., -g.y));
  o = vec4(n.x, n.z, c.g, occ/12.);
}`);

  // For every spot, the height above which the sun is visible.
  const SHADOW = program('land-shadow', FSQ, noise + `
in vec2 uv; out vec4 o; uniform sampler2D uH, uFarH; uniform vec4 uRect, uFarRect; uniform vec3 uSunDir;
void main(){
  vec2 p = uRect.xy + uv*uRect.zw; vec2 d = normalize(uSunDir.xz); float t = uSunDir.y / length(uSunDir.xz);
  float s = 10., m = -1e4;
  for(int i=0;i<120;i++){
    vec2 q = p + d*s, u = (q - uRect.xy)/uRect.zw; float h;
    if(u.x>0. && u.x<1. && u.y>0. && u.y<1.) h = texture(uH, u).r; else h = texture(uFarH, (q-uFarRect.xy)/uFarRect.zw).r;
    m = max(m, h - s*t); s += 8. + s*.032;
    if(s > 9000.) break;
  }
  o = vec4(m, 0., 0., 1.);
}`);

  function build(size, rect, opt) {
    const cell = rect[2] / size;
    const a = target(size, size, ['rgba32f']), b = target(size, size, ['rgba32f']), H = target(size, size, ['rgba32f']);
    const N = target(size, size, [{ fmt: 'rgba16f', mips: true }]);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    a.bind(); BASE.use().set({ uRect: rect }); tri();
    b.bind(); ERODE.use().set({ uH: a.c[0], uRect: rect, uCell: Math.max(cell, 8), uL0: opt.wave, uOct: opt.oct }); tri();
    H.bind(); SNOW.use().set({ uH: b.c[0], uRect: rect, uCell: cell, uR: opt.snowR, uSeam: opt.far ? 1 : 0, uFarH: opt.far || a.c[0], uFarRect: FAR }); tri();
    N.bind(); NORM.use().set({ uH: H.c[0], uRect: rect, uCell: cell, uReach: opt.reach }); tri();
    gl.bindTexture(gl.TEXTURE_2D, N.c[0].tex); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameterf(gl.TEXTURE_2D, 0x84FE, 4);
    a.free(); b.free();
    return { H: H.c[0], N: N.c[0], rect, size, fb: H };
  }

  // Broad shape only: what the powder cloud drapes itself over.
  const BROAD = program('land-broad', FSQ, `in vec2 uv; out vec4 o; uniform sampler2D uH; uniform vec2 uD;
void main(){ float s = 0., w = 0.; for(int i=-8;i<=8;i++){ float k = exp(-float(i*i)/30.); s += k*texture(uH, uv + uD*float(i)).r; w += k; } o = vec4(s/w); }`);

  const L = { RECT, FAR };

  L.make = () => {
    L.far = build(1024, FAR, { wave: 900, oct: 5, snowR: 34, reach: 1.45 });
    L.near = build(2048, RECT, { wave: 420, oct: 6, snowR: 3.4, reach: 1.62, far: L.far.H });
    // Read a quarter-resolution copy back for the simulation, the camera and the picking.
    const n = 1024, t = target(n, n, ['rgba32f']);
    const COPY = program('copy', FSQ, `in vec2 uv; out vec4 o; uniform sampler2D uT; void main(){ o = textureLod(uT, uv, 0.); }`);
    t.bind(); COPY.use().set({ uT: L.near.H }); tri();
    const px = new Float32Array(n * n * 4);
    gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, px);
    t.free();
    // From here on only the height matters: one channel fetches four times faster than four.
    for (const m of [L.near, L.far]) { const s = target(m.size, m.size, ['r32f']); s.bind(); COPY.use().set({ uT: m.H }); tri(); m.fb.free(); m.H = s.c[0]; }
    const h = new Float32Array(n * n);
    for (let i = 0; i < n * n; i++) h[i] = px[i * 4];
    L.h = h; L.n = n;
    const t1 = target(512, 512, ['r32f']), t2 = target(512, 512, ['r32f']);
    BROAD.use(); t1.bind(); BROAD.set({ uH: L.near.H, uD: [3 / 512, 0] }); tri(); t2.bind(); BROAD.set({ uH: t1.c[0], uD: [0, 3 / 512] }); tri();
    L.broad = t2.c[0]; t1.free();
    L.shadow = target(512, 512, ['rgba16f']);
  };

  // Bilinear height in metres; texel centres match the GPU lookup.
  L.height = (x, z) => {
    const n = L.n, h = L.h;
    let u = (x - RECT[0]) / RECT[2] * n - .5, v = (z - RECT[1]) / RECT[3] * n - .5;
    u = u < 0 ? 0 : u > n - 1.001 ? n - 1.001 : u; v = v < 0 ? 0 : v > n - 1.001 ? n - 1.001 : v;
    const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * n + i;
    return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + n] * (1 - a) + h[k + n + 1] * a) * b;
  };
  L.trackS = (z) => JLT.clamp((z + 1050) / 1750, -.2, 1.25);
  L.trackX = (z) => { const s = JLT.clamp(L.trackS(z), 0, 1); return 60 * (1 - s) + 95 * Math.sin(s * 6.2832) * (1 - s); };
  L.trackW = (z) => { const s = L.trackS(z), a = JLT.lerp(225, 95, JLT.smooth(-.02, .3, s)); return JLT.lerp(a, 270, JLT.smooth(.45, .95, s)); };

  let baked = null;
  L.bakeShadow = (sun) => {
    if (baked && Math.abs(baked[0] - sun[0]) + Math.abs(baked[1] - sun[1]) + Math.abs(baked[2] - sun[2]) < .003) return;
    baked = sun.slice();
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    L.shadow.bind();
    SHADOW.use().set({ uH: L.near.H, uFarH: L.far.H, uRect: RECT, uFarRect: FAR, uSunDir: sun }); tri();
  };
  return L;
})();
