// The water. Two things live in its surface.
//
// 1. Waves: every mode of the pool turns at its own true speed (gravity and surface tension), so ripples
//    spread and reflect off the walls the way ripples do.
// 2. The picture: a surface refracts sunlight, and where the light lands depends on the slope. Each frame I
//    solve the Monge-Ampere equation det(I + D2psi) = 1 / mu(x + grad psi): the one height field that takes
//    even sunlight and lands it as the wanted brightness mu on the floor. The floor is then lit by
//    pushing a grid of light through that surface. Nothing is ever painted on the floor.
//
// Both use the same tool, a 2D cosine transform on the GPU (cosines, because the walls reflect).
const POOL = { L: 20, W: 10, D: 2.4 };       // metres: x is length, z is width, y = 0 is the surface
const FOCAL = POOL.D * (1 - 1 / 1.333);      // how far light moves on the floor per unit of slope

const GLSL_FIELD = `
#define POOL vec2(${POOL.L.toFixed(1)}, ${POOL.W.toFixed(1)})
#define DEPTH ${POOL.D.toFixed(3)}
#define FOCAL ${FOCAL.toFixed(5)}
`;

function Water(nx, ny, floorW) {
  const F2 = FLOAT_OK ? 'rg32f' : 'rg16f', F4 = FLOAT_OK ? 'rgba32f' : 'rgba16f';
  const cell = POOL.L / nx;

  const FFT = program(null, `
    uniform sampler2D uT; uniform int uN, uNs, uR, uAxis, uMap; uniform float uDir; out vec2 o;
    vec2 cm(vec2 a, vec2 b){ return vec2(a.x*b.x - a.y*b.y, a.x*b.y + a.y*b.x); }
    vec2 at(int k, ivec2 p){
      if (uMap == 1) k = 2*k < uN ? 2*k : 2*uN - 2*k - 1;
      return texelFetch(uT, uAxis == 0 ? ivec2(k, p.y) : ivec2(p.x, k), 0).xy;
    }
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy); int j = uAxis == 0 ? p.x : p.y;
      if (uMap == 2) j = (j & 1) == 0 ? j/2 : uN - 1 - j/2;
      int q = uNs * uR, b = (j / q) * uNs + j % uNs, s = uN / uR;
      float a = uDir * TAU * float(j % q) / float(q);
      vec2 w = vec2(cos(a), sin(a));
      if (uR == 2) o = at(b, p) + cm(w, at(b + s, p));
      else o = at(b, p) + cm(w, at(b + s, p) + cm(w, at(b + 2*s, p) + cm(w, at(b + 3*s, p))));
    }`, 'fft');
  const TWIDDLE = program(null, `
    uniform sampler2D uT; uniform int uN, uAxis; uniform bool uInv; out vec2 o;
    vec2 cm(vec2 a, vec2 b){ return vec2(a.x*b.x - a.y*b.y, a.x*b.y + a.y*b.x); }
    vec2 at(int k, ivec2 p){ return texelFetch(uT, uAxis == 0 ? ivec2(k, p.y) : ivec2(p.x, k), 0).xy; }
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy); int k = uAxis == 0 ? p.x : p.y;
      float a = TAU * .25 * float(k) / float(uN); vec2 t = vec2(cos(a), -sin(a));
      if (uInv) { vec2 m = k == 0 ? vec2(0.) : at(uN - k, p); o = cm(vec2(t.x, -t.y), at(k, p) + vec2(m.y, -m.x)); }
      else o = .5 * (cm(t, at(k, p)) + cm(vec2(t.x, -t.y), at((uN - k) % uN, p)));
    }`, 'twiddle');

  // Real space: how wrong is the light, and who has touched the water.
  const RESIDUAL = program(null, GLSL_FIELD + `
    uniform sampler2D uField, uMu, uPush; uniform float uCell; uniform ivec2 uSize; out vec2 o;
    float f(ivec2 p){ return texelFetch(uField, clamp(p, ivec2(0), uSize - 1), 0).x; }
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy); float i = 1. / (uCell*uCell);
      float c = f(p), l = f(p-ivec2(1,0)), r = f(p+ivec2(1,0)), d = f(p-ivec2(0,1)), u = f(p+ivec2(0,1));
      float xx = (l + r - 2.*c)*i, yy = (d + u - 2.*c)*i;
      float xy = (f(p+ivec2(1,1)) + f(p-ivec2(1,1)) - f(p+ivec2(1,-1)) - f(p+ivec2(-1,1)))*.25*i;
      vec2 g = vec2(r - l, u - d) / (2.*uCell);
      float det = (1.+xx)*(1.+yy) - xy*xy;
      vec2 uv = gl_FragCoord.xy / vec2(uSize);
      float mu = textureLod(uMu, uv + g / POOL, 0.).x;
      o = vec2(-log(max(det, .03) * max(mu, .02)), textureLod(uPush, uv, 0.).x);
    }`, 'residual');
  // Mode space: solve Poisson for the correction, and turn every wave by its own frequency.
  const EVOLVE = program(null, GLSL_FIELD + `
    uniform sampler2D uState, uHat; uniform float uStep, uCell, uDt, uKeep; uniform ivec2 uSize; out vec4 o;
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy); vec4 s = texelFetch(uState, p, 0); vec2 h = texelFetch(uHat, p, 0).xy;
      vec2 q = vec2(p) / vec2(uSize), k = TAU*.5*vec2(p) / POOL;
      vec2 e = (2. - 2.*cos(TAU*.5*q)) / (uCell*uCell);
      float E = e.x + e.y, K = length(k), n = 4. / float(uSize.x*uSize.y);
      if (p == ivec2(0)) { o = vec4(0.); return; }
      n *= (p.x == 0 ? .5 : 1.) * (p.y == 0 ? .5 : 1.);
      float psi = s.x*uKeep - uStep * h.x / E * n;
      float w = sqrt(9.81*K*tanh(K*DEPTH) + 7.4e-5*K*K*K), a = w*uDt;
      vec2 r = mat2(cos(a), -sin(a), sin(a), cos(a)) * s.yz * exp(-uDt*(.22 + .0045*K*K));
      r.x += h.y * n;
      o = vec4(psi, r, 0.);
    }`, 'evolve');
  const COMPOSE = program(null, GLSL_FIELD + `
    uniform sampler2D uState, uSeed; uniform float uTime, uWind; uniform ivec2 uSize; out vec2 o;
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy); vec4 s = texelFetch(uState, p, 0), r = texelFetch(uSeed, p, 0);
      vec2 k = TAU*.5*vec2(p) / POOL; float K = length(k);
      float w = sqrt(9.81*K*tanh(K*DEPTH) + 7.4e-5*K*K*K);
      // a breeze: waves of about a metre, which is what draws the net of light in a real pool
      float amp = uWind * exp(-16./max(K*K, .01)) * pow(max(K,.1), -3.) * exp(-K*K/110.);
      float amb = amp * (r.x*cos(w*uTime + r.y*TAU) + r.z*cos(.93*w*uTime + r.w*TAU));
      // cosine series -> the scaling the inverse transform expects
      float n = (p.x == 0 ? 1. : .5) * (p.y == 0 ? 1. : .5);
      o = vec2(s.x, s.y + amb) * n;
    }`, 'compose');
  // Slopes. xy: displacement of the light by the picture, zw: by the waves. Waves calm down around a figure.
  const SLOPE = program(null, GLSL_FIELD + `
    uniform sampler2D uField, uMu; uniform float uCell, uCalm; uniform ivec2 uSize; out vec4 o;
    vec2 f(ivec2 p){ p = clamp(p, ivec2(0), uSize - 1); vec2 v = texelFetch(uField, p, 0).xy; return vec2(v.x, v.y * mix(1., uCalm, sat(textureLod(uMu, (vec2(p)+.5)/vec2(uSize), 1.).z*2.6))); }
    void main(){
      ivec2 p = ivec2(gl_FragCoord.xy);
      vec2 x = f(p+ivec2(1,0)) - f(p-ivec2(1,0)), y = f(p+ivec2(0,1)) - f(p-ivec2(0,1));
      o = vec4(x.x, y.x, vec2(x.y, y.y)*FOCAL) / (2.*uCell);
    }`, 'slope');
  // One vertex per cell of light. Brightness is source area over landed area, which conserves energy exactly.
  const LIGHT = program(GLSL_FIELD + `
    uniform sampler2D uSlope; uniform ivec2 uSize; uniform float uDepth; uniform vec4 uRect;
    out vec2 vSrc, vTo;
    void main(){
      vec2 uv = vec2(gl_VertexID % (uSize.x + 1), gl_VertexID / (uSize.x + 1)) / vec2(uSize);
      vec4 s = textureLod(uSlope, uv, 0.);
      // the walls are vertical, so light at the wall stays at the wall
      s.xz *= smoothstep(0., .004, uv.x) * smoothstep(1., .996, uv.x); s.yw *= smoothstep(0., .008, uv.y) * smoothstep(1., .992, uv.y);
      vTo = (s.xy + s.zw) * uDepth; vSrc = uv;
      gl_Position = vec4((uv + vTo/POOL)*2.-1., 0., 1.); gl_Position.xy = gl_Position.xy*uRect.xy + uRect.zw;
    }`, `
    uniform vec2 uTexel; uniform float uMax; in vec2 vSrc, vTo; out vec4 o;
    void main(){
      vec2 a = dFdx(vSrc), b = dFdy(vSrc); float i = min(abs(a.x*b.y - a.y*b.x) * uTexel.x*uTexel.y, uMax);
      o = vec4(i, i*vTo, 0.);
    }`, 'light');
  // Water bends blue further than red. The mean journey of the light at each spot says which way to pull the colours apart.
  const PRISM = program(null, GLSL_FIELD + `
    uniform sampler2D uT; uniform float uSpread; out vec4 o;
    void main(){
      vec2 sz = vec2(textureSize(uT, 0)), uv = gl_FragCoord.xy / sz; vec3 c = textureLod(uT, uv, 0.).xyz;
      vec2 d = c.yz / max(c.x, .05) / POOL * uSpread;
      vec3 r = vec3(0.); float soft = mix(3., 1., smoothstep(.6, 1.6, c.x)); // dim light is spread thin: hide the grid it came on
      for (int i = 0; i < 4; i++) { vec2 q = i == 0 ? vec2(-.5, -.25) : i == 1 ? vec2(.25, -.5) : i == 2 ? vec2(.5, .25) : vec2(-.25, .5); q *= soft / sz;
        r += vec3(textureLod(uT, uv + q + d, 0.).x, textureLod(uT, uv + q, 0.).x, textureLod(uT, uv + q - d*1.15, 0.).x); }
      o = vec4(r*.25, 1.);
    }`, 'prism');
  const PUSH = program(`
    layout(location=0) in vec4 aP; uniform vec2 uPool; uniform float uH; out float vA;
    void main(){ gl_Position = vec4(aP.xy / uPool * 2. - 1., 0., 1.); gl_PointSize = max(3., aP.z * uH); vA = aP.w; }`, `
    in float vA; out vec4 o; void main(){ vec2 p = gl_PointCoord*2.-1.; float r = dot(p,p)*4.; o = vec4(vA * (1. - r) * exp(-r), 0., 0., 0.); }`, 'push');

  const T = [target(nx, ny, F2), target(nx, ny, F2)], field = target(nx, ny, F2);
  let S = [target(nx, ny, F4), target(nx, ny, F4)];
  const slope = target(nx, ny, 'rgba16f', { linear: true }), push = target(nx / 2, ny / 2, 'r16f', { linear: true });
  const seedData = new Float32Array(nx * ny * 4);
  { let a = 7; const rnd = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    for (let i = 0; i < seedData.length; i += 2) { seedData[i] = Math.sqrt(-2 * Math.log(1 - rnd())); seedData[i + 1] = rnd(); } }
  const seed = texture(nx, ny, 'rgba32f', { data: seedData });

  const floorH = floorW / 2, SAMPLES = 0;
  const floor = target(floorW, floorH, 'rgba16f', { linear: true, mips: true }), landed = target(floorW, floorH, 'rgba16f', { linear: true });
  const landedMS = SAMPLES ? msaa(landed, 'rgba16f', SAMPLES) : landed;
  /** A sheet of light: an indexed grid, wound in narrow bands so that the vertex cache can keep up. */
  const makeSheet = (nx, ny) => {
    const band = 24, idx = new Uint32Array(nx * ny * 6); let k = 0;
    for (let x0 = 0; x0 < nx; x0 += band) for (let y = 0; y < ny; y++) for (let x = x0; x < Math.min(nx, x0 + band); x++) {
      const a = y * (nx + 1) + x, c = a + nx + 1; idx[k++] = a; idx[k++] = a + 1; idx[k++] = c; idx[k++] = c; idx[k++] = a + 1; idx[k++] = c + 1;
    }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
    return { vao, count: k, size: [nx, ny] };
  };
  const sheet = makeSheet(nx, ny), coarse = makeSheet(nx / 2, ny / 2);
  const volume = target(1024, 384, 'r16f', { linear: true }); // twelve depths, four by three

  const stages = n => { const r = []; let l = Math.log2(n); while (l > 1) { r.push(4); l -= 2; } if (l) r.push(2); return r; };
  /** In-place-ish 2D cosine transform of T[0]. */
  function dct(inv) {
    const flip = () => T.reverse();
    for (const axis of inv ? [1, 0] : [0, 1]) {
      const n = axis ? ny : nx, R = stages(n);
      if (inv) { pass(T[1], TWIDDLE, { uT: T[0], uN: n, uAxis: axis, uInv: true }); flip(); }
      let Ns = 1;
      R.forEach((r, i) => {
        pass(T[1], FFT, { uT: T[0], uN: n, uNs: Ns, uR: r, uAxis: axis, uDir: inv ? 1 : -1, uMap: !inv && i === 0 ? 1 : inv && i === R.length - 1 ? 2 : 0 });
        flip(); Ns *= r;
      });
      if (!inv) { pass(T[1], TWIDDLE, { uT: T[0], uN: n, uAxis: axis, uInv: false }); flip(); }
    }
  }
  const size = [nx, ny];
  const pushes = [], pushData = new Float32Array(4 * 256), pushBuf = gl.createBuffer(), pushVAO = gl.createVertexArray();
  gl.bindVertexArray(pushVAO); gl.bindBuffer(gl.ARRAY_BUFFER, pushBuf); gl.bufferData(gl.ARRAY_BUFFER, pushData.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  for (const t of [S[0], S[1], field, push, slope]) { into(t); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }

  return {
    nx, ny, floor, slope, field,
    /** Dents the surface at (x, z) metres from the corner: radius r, height h. */
    touch(x, z, r, h) { if (pushes.length < 256) pushes.push([x, z, r * 2.2, h]); },
    /** mu: texture, x = wanted brightness (mean 1), y = how much of a figure is there, z = the same, blurred. */
    step(mu, { dt, time, wind, calm, rounds = 1, rate = .35, keep = 1 }) {
      into(push); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (pushes.length) {
        pushes.forEach((p, i) => pushData.set(p, i * 4));
        gl.bindBuffer(gl.ARRAY_BUFFER, pushBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, pushData, 0, pushes.length * 4);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(pushVAO);
        use(PUSH, { uPool: [POOL.L, POOL.W], uH: push.h / POOL.W }); gl.drawArrays(gl.POINTS, 0, pushes.length);
        gl.disable(gl.BLEND); pushes.length = 0;
      }
      for (let i = 0; i < rounds; i++) {
        pass(T[0], RESIDUAL, { uField: field, uMu: mu, uPush: push, uCell: cell, uSize: size });
        dct(false);
        pass(S[1], EVOLVE, { uState: S[0], uHat: T[0], uStep: rate, uCell: cell, uDt: i ? 0 : dt, uKeep: keep, uSize: size });
        S.reverse();
        if (!i) { into(push); gl.clear(gl.COLOR_BUFFER_BIT); }
        pass(T[0], COMPOSE, { uState: S[0], uSeed: seed, uTime: time, uWind: wind, uSize: size });
        dct(true);
        pass(field, COPY, { uT: T[0] });
      }
      pass(slope, SLOPE, { uField: field, uMu: mu, uCell: cell, uCalm: calm, uSize: size });
    },
    /** Lands the light on the floor. spread: how far the colours come apart. */
    light(spread = .045, max = 40) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, landedMS.fb); gl.viewport(0, 0, floor.w, floor.h);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(sheet.vao);
      use(LIGHT, { uSlope: slope, uSize: size, uDepth: 1, uTexel: [floor.w, floor.h], uMax: max, uRect: [1, 1, 0, 0] });
      gl.drawElements(gl.TRIANGLES, sheet.count, gl.UNSIGNED_INT, 0);
      gl.disable(gl.BLEND); if (SAMPLES) landedMS.resolve();
      pass(floor, PRISM, { uT: landed, uSpread: spread }); mips(floor);
    },
    volume,
    /** The same light caught on its way down, at twelve depths. */
    slices() {
      into(volume); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.enable(gl.SCISSOR_TEST); gl.bindVertexArray(coarse.vao);
      for (let i = 0; i < 12; i++) {
        const x = i % 4, y = i >> 2; gl.scissor(x * 256, y * 128, 256, 128);
        use(LIGHT, { uSlope: slope, uSize: coarse.size, uDepth: (i + 1) / 12, uTexel: [256, 128], uMax: 14, uRect: [1 / 4, 1 / 3, (x + .5) / 2 - 1, (y + .5) / 1.5 - 1] });
        gl.drawElements(gl.TRIANGLES, coarse.count, gl.UNSIGNED_INT, 0);
      }
      gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
    },
  };
}
const COPY = gl && program(null, `uniform sampler2D uT; out vec4 o; void main(){ o = texelFetch(uT, ivec2(gl_FragCoord.xy), 0); }`, 'copy');
