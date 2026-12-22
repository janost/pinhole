// Grows crystals. Each texel of a wrap-around tile is either still liquid or has solidified onto a
// neighbour, taking over that neighbour's fibre direction with a small error. Fast growth along the
// fibre and slow growth across it is all it takes to get needles, fans and feathers.
// The tile remembers *when* each texel froze, so the renderer can play growth forwards or backwards.
BU.crystals = (g) => {
  const { gl } = g;

  const NOISE = `
  uint H(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v>>16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v.x^v.y^v.z; }
  float hash(ivec2 p, int s){ return float(H(uvec3(p, s))>>8u)/16777216.; }
  vec3 hash3(ivec2 p, int s){ uvec3 v = uvec3(p, s)*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v>>16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return vec3(v>>8u)/16777216.; }
  // Value noise that repeats every per cells across the unit tile.
  float vnoise(vec2 uv, int per, int s){
    vec2 q = uv*float(per); ivec2 i = ivec2(floor(q)); vec2 f = q - floor(q); f = f*f*(3.-2.*f);
    ivec2 a = (i%per+per)%per, b = (a+1)%per;
    return mix(mix(hash(a,s), hash(ivec2(b.x,a.y),s), f.x), mix(hash(ivec2(a.x,b.y),s), hash(b,s), f.x), f.y);
  }
  float fbm(vec2 uv, int per, int s){ return .5*vnoise(uv,per,s)+.27*vnoise(uv,per*2,s+1)+.15*vnoise(uv,per*4,s+2)+.08*vnoise(uv,per*8,s+3); }`;

  // State: xy = fibre direction, z = pass number when it froze (0 = liquid), w = seed number.
  const grow = g.program(`${NOISE}
  uniform sampler2D uPrev; uniform vec4 uSeeds[48]; uniform int uCount, uPass, uSalt; uniform bool uSolo;
  uniform float uTip, uSharp, uSide, uFan, uJitter, uBranch, uBranchAngle, uPatch;
  out vec4 o;
  void main(){
    ivec2 p = ivec2(gl_FragCoord.xy), n = textureSize(uPrev, 0);
    vec4 self = texelFetch(uPrev, p, 0);
    o = self;
    if (self.z > 0.) return;
    vec2 uv = (vec2(p)+.5)/vec2(n);
    if (uSolo && length(uv-.5) > .475) return;
    for (int i=0;i<uCount;i++){
      if (int(uSeeds[i].z) != uPass) continue;
      vec2 d = uv - uSeeds[i].xy; d -= round(d); d *= vec2(n);
      if (dot(d,d) < 9.) {
        float a = uSeeds[i].w; // negative: fibres leave in every direction; otherwise along one axis
        vec2 dir = a < 0. ? normalize(d+1e-3) : vec2(cos(a),sin(a))*(dot(d,vec2(cos(a),sin(a)))<0.?-1.:1.);
        o = vec4(dir, float(uPass), float(i)); return;
      }
    }
    float ease = mix(1., smoothstep(.25,.7,fbm(uv, 7, uSalt+90)), uPatch);
    for (int i=0;i<4;i++){
      vec3 h = hash3(p, uPass*8+i+uSalt*131);
      vec2 off = sqrt(h.x)*2.4*vec2(cos(h.y*6.2832), sin(h.y*6.2832));
      ivec2 io = ivec2(round(off)); if (io == ivec2(0)) continue;
      vec4 q = texelFetch(uPrev, ((p+io)%n+n)%n, 0);
      if (q.z <= 0.) continue;
      vec2 dir = -normalize(vec2(io));
      float c = dot(dir, q.xy);
      float chance = (uTip*pow(max(c,0.), uSharp) + uSide*(1.-c*c))*ease;
      if (h.z >= chance) continue;
      vec3 k = hash3(p, uPass*8+i+uSalt*131+4000);
      vec2 perp = vec2(-q.y, q.x);
      vec2 nd = q.xy + uFan*(dir-q.xy) + uJitter*(k.x-.5)*perp;
      if (k.y < uBranch) { float a = uBranchAngle*(k.z<.5?-1.:1.); nd = q.xy*cos(a) + perp*sin(a); }
      o = vec4(normalize(nd), float(uPass), q.w); return;
    }
  }`);

  // Turns growth history into optics: x,y = axis (cos 2a, sin 2a), z = retardance / 100 nm, w = freeze time 0..1.
  const develop = g.program(`${NOISE}
  uniform sampler2D uPrev; uniform int uSalt; uniform float uLast, uThick, uGrain, uBand, uBandFreq, uFibre, uSoft;
  out vec4 o;
  void main(){
    ivec2 p = ivec2(gl_FragCoord.xy), n = textureSize(uPrev, 0);
    vec4 s = texelFetch(uPrev, p, 0);
    if (s.z <= 0.) { o = vec4(0.,0.,0.,1.5); return; }
    vec2 uv = (vec2(p)+.5)/vec2(n);
    // Average the axis over close neighbours of the same crystal: the growth rule is per texel, fibres are not.
    vec3 axis = vec3(0.); vec2 dirSum = vec2(0.); float seam = 0.;
    for (int y=-2;y<=2;y++) for (int x=-2;x<=2;x++){
      vec4 t = texelFetch(uPrev, ((p+ivec2(x,y))%n+n)%n, 0);
      if (t.z<=0. || t.w!=s.w) { seam += 1.; continue; }
      float w = exp(-float(x*x+y*y)*uSoft);
      axis += w*vec3(t.x*t.x-t.y*t.y, 2.*t.x*t.y, 1.); dirSum += w*t.xy;
    }
    axis.xy /= axis.z;
    float thick = .35 + 1.1*fbm(uv, 4, uSalt+3);
    thick *= 1. + uGrain*(hash(ivec2(int(s.w),7), uSalt)-.5);
    thick *= 1. + uBand*sin(s.z*uBandFreq + 5.*fbm(uv, 6, uSalt+40));
    // Fibres that point slightly different ways also stand at slightly different heights.
    float a = atan(dirSum.y, dirSum.x)/6.2832+.5;
    thick *= 1. + uFibre*(vnoise(vec2(a+s.w*.137, s.z/uLast*.05), 96, uSalt+60)-.5);
    thick *= 1. - .55*smoothstep(1., 12., seam);
    o = vec4(axis.xy, max(thick,0.)*uThick, s.z/uLast);
  }`);

  let scratch = null;
  const { mulberry } = BU.paint;

  // Generator: yields between slices of work so growing a slide never stalls a frame.
  function* tile(size, habit, salt, solo) {
    if (!scratch || scratch[0].w !== size) {
      scratch?.forEach((t) => t.free());
      scratch = [g.target(size, size, { nearest: true, wrap: 'repeat' }), g.target(size, size, { nearest: true, wrap: 'repeat' })];
    }
    const rnd = mulberry(salt * 7919 + 13);
    const count = solo ? 1 : habit.seeds;
    const seeds = new Float32Array(48 * 4);
    for (let i = 0; i < count; i++) {
      const axis = habit.axial ? rnd() * Math.PI * 2 : -1;
      seeds.set(solo ? [0.5, 0.5, 1, axis] : [rnd(), rnd(), 1 + Math.floor(rnd() ** 1.5 * habit.spread), axis], i * 4);
    }
    const passes = solo ? size * 0.6 : habit.passes;
    for (const t of scratch) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    const u = { uSeeds: seeds, uCount: count, uSalt: salt, uSolo: solo ? 1 : 0, uTip: habit.tip, uSharp: habit.sharp, uSide: habit.side,
      uFan: habit.fan, uJitter: habit.jitter, uBranch: habit.branch, uBranchAngle: habit.branchAngle, uPatch: solo ? Math.max(habit.patch, 0.6) : habit.patch };
    let [a, b] = scratch;
    for (let k = 1; k <= passes; k++) {
      g.pass(grow, b, { ...u, uPrev: a, uPass: k });
      [a, b] = [b, a];
      if (k % 6 === 0) yield k / passes;
    }
    const out = g.target(size, size, { mips: true, wrap: solo ? 'clamp' : 'repeat', aniso: 4 });
    g.pass(develop, out, { uPrev: a, uSalt: salt, uLast: passes, uThick: habit.thick, uGrain: habit.grain, uBand: habit.band, uBandFreq: habit.bandFreq, uFibre: habit.fibre, uSoft: habit.soft });
    out.mip();
    return out;
  }

  return { tile, NOISE };
};
