// Shared lighting: the per-frame uniform block, the GLSL every lit material includes, and the
// procedurally baked relief textures.
'use strict';

// Dimensions of the house, shared by geometry, crowd placement, shaders and camera paths. Metres.
const HOUSE = {
  R: 9.5, CZ: 18, Z0: 0.6,       // balcony rail: straight sides, then a half circle of radius R centred on z = CZ
  OUT: 4.2,                      // wall sits this far outside the rail
  TIERS: [4.9, 8.1, 11.3],
  TOP: 15.5,                     // ceiling
  STAGE: 1.1, LIP: 1.6,
  DOME: [0, 12.5, 6.2],          // x, z, radius
  rake: z => Math.max(0, z - 3) * 0.085,
  // Signed distance outside the rail curve.
  rail: (x, z) => z < 18 ? Math.abs(x) - 9.5 : Math.hypot(x, z - 18) - 9.5,
};

const FRAME_FIELDS = ['uVP:16', 'uSpotVP:16', 'uSunVP:16', 'uCam', 'uSpotP', 'uSpotD', 'uSpotC', 'uFoot', 'uChP', 'uChC', 'uSunD', 'uSunC', 'uHole', 'uLead', 'uLeadC', 'uBulb', 'uSign', 'uEnvP', 'uFog', 'uMisc', 'uLookA', 'uLookB', 'uSky', 'uWall', 'uCurt'];

// CPU mirror of the uniform block. F.set('uCam', x, y, z, w) then F.push().
const F = {
  off: {}, data: null, ubo: null,
  init() {
    let o = 0; for (const f of FRAME_FIELDS) { const [n, s] = f.split(':'); this.off[n] = o; o += +(s || 4); }
    this.data = new Float32Array(o);
    const gl = GLX.gl; this.ubo = gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferData(gl.UNIFORM_BUFFER, this.data.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo);
  },
  set(n, ...v) { this.data.set(v.length === 1 && v[0].length ? v[0] : v, this.off[n]); },
  push() { const gl = GLX.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferData(gl.UNIFORM_BUFFER, this.data, gl.DYNAMIC_DRAW); },
};

const GL_FRAME = `
layout(std140) uniform Frame {
${FRAME_FIELDS.map(f => { const [n, s] = f.split(':'); return `  ${s ? 'mat4' : 'vec4'} ${n};`; }).join('\n')}
};
const float PI = 3.14159265;
float sat(float x){ return clamp(x, 0., 1.); }
float hash1(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
`;

// uHole = x, z, radius, jaggedness seed. uSunD points toward the sun.
const GL_LIGHT = GL_FRAME + `
uniform samplerCube uEnv;
uniform sampler2DShadow uShadowMap;   // follow spot
uniform sampler2DShadow uA;           // sun through the roof
uniform sampler2DArray uMats;
uniform sampler2D uNoise;

float shadow4(sampler2DShadow m, mat4 vp, vec3 P, float bias, float rad){ // four taps close up, one for distant puppets
  vec4 c = vp * vec4(P, 1.); vec3 q = c.xyz / c.w * .5 + .5;
  if (any(lessThan(q.xy, vec2(0.))) || any(greaterThan(q.xy, vec2(1.))) || q.z > 1.) return 1.;
#ifdef LITE
  return texture(m, vec3(q.xy, q.z - bias));
#endif
  float a = hash2(gl_FragCoord.xy) * 6.283; vec2 d = vec2(cos(a), sin(a)) * rad, e = vec2(-d.y, d.x) * .6; q.z -= bias;
  return (texture(m, vec3(q.xy + d, q.z)) + texture(m, vec3(q.xy - d, q.z)) + texture(m, vec3(q.xy + e, q.z)) + texture(m, vec3(q.xy - e, q.z))) * .25;
}
float holeR(vec2 d){ float a = atan(d.y, d.x), s = uHole.w; return uHole.z * (1. + .16 * sin(a * 3. + s) + .11 * sin(a * 7. + s * 2.) + .07 * sin(a * 13. + s * 5.) + .05 * sin(a * 29.)); }
// Sunlight reaching P through the broken roof.
float sunMask(vec3 P){
  if (uHole.z < .05) return 0.;
  float t = (15.9 - P.y) / uSunD.y; vec2 q = P.xz + uSunD.xz * t - uHole.xy; float w = .05 + t * .012;
  return 1. - smoothstep(-w, w, length(q) - holeR(q));
}
float spotCone(vec3 P, out vec3 L){
  vec3 d = uSpotP.xyz - P; float l = length(d); L = d / l; float c = dot(-L, uSpotD.xyz);
  return smoothstep(uSpotD.w, uSpotC.w, c) * (30. / (l + 4.));
}
vec3 envBox(vec3 P, vec3 R){ if (uMisc.z < .5) return R; // out of doors the cube map is the sky
  vec3 a = (vec3(13.7, 15.5, 31.7) - P) / R, b = (vec3(-13.7, 0., -7.8) - P) / R, m = max(a, b);
  float t = max(min(min(m.x, m.y), m.z), .1); return P + R * t - uEnvP.xyz;
}
float D_ggx(float nh, float a){ float a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; return a2 / (PI * d * d); }

vec3 gN, gV, gAlb, gF0; float gRough, gNV, gSheen;
void lit(vec3 L, vec3 C, inout vec3 diff, inout vec3 spec){
  float nl = dot(gN, L); vec3 H = normalize(L + gV);
  float n1 = max(nl, 0.);
  diff += C * mix(n1, sat(nl * .6 + .4) * .7, gSheen);
#ifndef LITE
  if (nl > 0.) { float a = gRough * gRough + .002, nh = clamp(dot(gN, H), 0., 1.), vh = clamp(dot(gV, H), 0., 1.);
    vec3 Fr = gF0 + (1. - gF0) * pow(1. - vh, 5.);
    float k = a * .5 + .05; float vis = .25 / ((n1 * (1. - k) + k) * (gNV * (1. - k) + k));
    spec += C * n1 * min(D_ggx(nh, a) * vis, 60.) * Fr; }
#endif
}
// Full shading in the theatre. alb is base colour, metal 0..1, ao darkens indirect light, sheen softens cloth.
vec3 shade(vec3 P, vec3 N, vec3 alb, float rough, float metal, float ao, float sheen){
  gV = normalize(uCam.xyz - P); gN = N; gRough = rough; gSheen = sheen; gNV = clamp(dot(N, gV), .02, 1.);
  gF0 = mix(vec3(.04), alb, metal); gAlb = alb * (1. - metal);
  vec3 diff = vec3(0.), spec = vec3(0.), L; float d2;
  // Follow spot from the projection booth.
  float s = spotCone(P, L);
  if (s > .001) { s *= shadow4(uShadowMap, uSpotVP, P + N * .03, .0004, .0012); lit(L, uSpotC.rgb * s, diff, spec); }
  // Sun through the roof.
  if (uHole.z > .05) { float m = sunMask(P); if (m > .001) { m *= shadow4(uA, uSunVP, P + N * (uMisc.z < .5 ? .9 : .03), .0015, .0012); lit(uSunD.xyz, uSunC.rgb * m, diff, spec); }
    vec3 h = vec3(uHole.x, 15.5, uHole.y) - P; d2 = dot(h, h); L = h / sqrt(d2); diff += uSky.rgb * sat(dot(N, L) * .7 + .3) * sat(L.y) * uHole.z * uHole.z / (d2 + 6.) * ao; }
  // Footlights: a line of lamps along the stage lip, hooded from the audience.
  { vec3 q = vec3(clamp(P.x, -6.2, 6.2), 1.32, 1.25 - .02 * P.x * P.x * .5) - P; d2 = dot(q, q) + .06; float f = smoothstep(9., -.5, P.z) * 1.1 / d2 * sqrt(d2);
    if (f > .003) lit(q / sqrt(d2), uFoot.rgb * f, diff, spec); }
  // Chandelier.
  { vec3 q = uChP.xyz - P; d2 = dot(q, q); lit(q / sqrt(d2), uChC.rgb * (60. / (d2 + 12.)), diff, spec); }
  // Bulbs strung along the balcony fronts.
  { float o = P.z < 18. ? abs(P.x) - 9.5 : length(P.xz - vec2(0., 18.)) - 9.5; vec2 on = P.z < 18. ? vec2(sign(P.x), 0.) : normalize(P.xz - vec2(0., 18.));
    float y = 4.55 + 3.2 * clamp(floor((P.y - 4.55) / 3.2 + .5), 0., 2.); vec2 q = vec2(-.62 - o, y - P.y); float r2 = dot(q, q); vec2 qn = q / sqrt(r2 + 1e-4); // nearest tier only
    float g = sat(dot(N, vec3(on.x * qn.x, qn.y, on.y * qn.x)) * .75 + .25) / (r2 * 1.5 + .22) * smoothstep(1.75, .9, abs(q.y)) + .10 * smoothstep(8., 1., abs(q.x));
    diff += uBulb.rgb * g * smoothstep(.2, 1.4, P.z) * mix(ao, 1., .4); }
  // Light bouncing off the Leader, and the lit sign.
  { vec3 q = uLead.xyz - P; d2 = dot(q, q); float r2 = uLead.w * uLead.w; diff += uLeadC.rgb * sat(dot(N, q) / sqrt(d2) * .7 + .3) * r2 / max(d2, r2) * ao; }
  { vec3 q = vec3(0., 12.05, 1.5) - P; d2 = dot(q, q); if (P.z > 1. && d2 < 260.) lit(q / sqrt(d2), uSign.rgb * (6. / (d2 + 3.)) * smoothstep(260., 160., d2), diff, spec); }
  // Everything else comes from the live cube map of the room.
  diff += textureLod(uEnv, N, 5.6).rgb * 1.12 * ao * uEnvP.w;
#ifndef LITE
  vec3 R = reflect(-gV, N);
  vec3 Fr = gF0 + (max(vec3(1. - rough), gF0) - gF0) * pow(1. - gNV, 5.);
  spec += textureLod(uEnv, envBox(P, R), rough * 6.5).rgb * Fr * mix(ao, 1., .3) * uEnvP.w;
#endif
  return gAlb * diff + spec;
}
vec3 haze(vec3 c, vec3 P){ float d = distance(P, uCam.xyz); vec3 f = uFog.rgb; float k = uFog.w;
  if (uMisc.z < .5) { float s = max(dot((P - uCam.xyz) / d, uSunD.xyz), 0.); f += uSunC.rgb * (.040 * pow(s, 5.) + .10 * pow(s, 30.)); k *= mix(1.6, .7, sat(P.y / 45.)); } // outside, haze thickens low down and glows toward the sun
  return mix(f, c, exp(-d * k)); }
`;

// Relief layers baked on the GPU: rg = normal, b = height, a = mask.
const LAYERS = { plaster: 0, frieze: 1, damask: 2, weave: 3, planks: 4, foil: 5, moulding: 6, fresco: 7 };
const GL_BAKE = `
in vec2 vUV; out vec4 o; uniform float uLayer;
float h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p){ return vec2(h2(p), h2(p + 41.7)); }
float sat(float x){ return clamp(x, 0., 1.); }
float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h2(mod(i, per)), h2(mod(i + vec2(1, 0), per)), f.x), mix(h2(mod(i + vec2(0, 1), per)), h2(mod(i + 1., per)), f.x), f.y); }
float fbm(vec2 u, float per){ float a = .5, s = 0.; for (int i = 0; i < 6; i++) { s += a * vn(u * per, per); per *= 2.; a *= .5; } return s; }
// Distance to cell borders and nearest feature, tileable.
vec3 vor(vec2 u, float per){ vec2 p = u * per, i = floor(p), f = fract(p); float d1 = 9., d2 = 9., id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), c = mod(i + g, per); vec2 r = g + h22(c) - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = h2(c + 7.); } else if (d < d2) d2 = d; }
  return vec3(sqrt(d2) - sqrt(d1), sqrt(d1), id); }
float ridge(float d, float w){ return sqrt(max(0., 1. - (d / w) * (d / w))); }
float spiral(vec2 p, float dir){ // scrolling stem with leaves, returns height
  float r = length(p), a = atan(p.y * dir, p.x); float s = 0.;
  float k = log(r + 1e-4) * 1.15 - a / 6.2832; float b = abs(fract(k) - .5);
  float stem = ridge(.5 - b, .17) * smoothstep(.02, .06, r) * smoothstep(.46, .40, r);
  float lobes = .5 + .5 * sin(a * 5. + log(r + .01) * 9.); float leaf = ridge(b, .20 + .13 * lobes) * (.55 + .45 * abs(sin(a * 10. + log(r + .01) * 14.))) * smoothstep(.10, .18, r) * smoothstep(.47, .38, r);
  return max(stem, leaf * .8) + ridge(r, .075) * 1.1 * (.7 + .3 * cos(a * 6.)); }
vec2 field(int L, vec2 u){ // height, mask
  if (L == 0) { float n = fbm(u, 4.), n2 = fbm(u + .37, 8.); vec3 v = vor(u + .06 * vec2(n, n2), 5.); float crack = 1. - smoothstep(.0, .035 * (.3 + n), v.x);
    float peel = smoothstep(.54, .565, n * .6 + n2 * .4 + .06 * fbm(u + .7, 32.)); return vec2(n2 * .35 - crack * .5 - peel * .3, max(peel, crack * .6)); }
  if (L == 1) { vec2 p = u; float hgt = 0.; // frieze: 2.4 m by 1.05 m
    p.x *= 2.3; float c = floor(p.x / 1.15); vec2 q = vec2(mod(p.x, 1.15) - .575, p.y - .5); float dir = mod(c, 2.) < 1. ? 1. : -1.;
    hgt = max(hgt, spiral(q * .92, dir));
    vec2 e = vec2(abs(q.x) - .575, q.y); float pal = ridge(length(e * vec2(1., .55)), .20) * (.55 + .45 * abs(cos(atan(e.y, abs(e.x) + .03) * 6.))); hgt = max(hgt, pal * .9);
    float bx = fract(p.x * 14.) - .5; for (int i = 0; i < 2; i++) { float yy = i == 0 ? .055 : .945; float bd = ridge(length(vec2(bx * .075, p.y - yy)), .030); hgt = max(hgt, bd * .55); }
    for (int i = 0; i < 2; i++) { float yy = i == 0 ? .11 : .89; hgt = max(hgt, ridge(p.y - yy, .014) * .35); }
    return vec2(hgt * .75 + fbm(u, 16.) * .04, smoothstep(.10, .2, hgt)); }
  if (L == 2) { vec2 p = u * 2.; float c = floor(p.y); p.x += mod(c, 2.) * .5; vec2 q = fract(p) - .5; q.x = abs(q.x); // damask
    float r = length(q * vec2(1.25, .9)), a = atan(q.x, q.y); float m = smoothstep(.01, -.01, r - .30 - .07 * cos(a * 6.) - .04 * cos(a * 14.));
    m -= smoothstep(.01, -.01, r - .19 - .05 * cos(a * 8. + 1.)); m += smoothstep(.01, -.01, r - .11 - .03 * cos(a * 10.));
    float og = abs(length(vec2(q.x - .5, q.y)) - .33); m = max(m, smoothstep(.022, .012, og) ); m = max(m, smoothstep(.0, -.008, length(vec2(q.x - .5, abs(q.y) - .5)) - .09 - .02 * cos(a * 4.)));
    return vec2(m * .12 + fbm(u, 64.) * .06, sat(m)); }
  if (L == 3) { vec2 p = u * 96.; float w = sin(p.x * 6.2832) * sin(p.y * 6.2832); float hb = abs(fract(p.y * .125 + abs(fract(p.x / 12.) - .5) * 1.) - .5) * 2.; return vec2(w * .10 + fbm(u, 32.) * .12, smoothstep(.35, .65, hb)); }
  if (L == 4) { float n = 8.; float id = floor(u.x * n), x = fract(u.x * n); float off = h2(vec2(id, 3.)); float y = u.y + off; float jt = abs(fract(y * 2.) - .5); float g = fbm(vec2(u.x * 4. + id * .37, u.y * .25 + id * .2), 16.);
    float grain = fbm(vec2(u.x * 8., u.y * .5), 32.); float gap = max(smoothstep(.04, .0, min(x, 1. - x)), smoothstep(.496, .4995, jt)); return vec2(grain * .15 - gap * .8, sat(.15 + .5 * h2(vec2(id, floor(y * 2.))) + .5 * grain - gap)); }
  if (L == 5) { float a = 0.; vec2 w = vec2(fbm(u, 4.), fbm(u + .5, 4.)) * .16; vec3 v = vor(u + w, 6.), v2 = vor(u * 1. + w * 1.7 + .31, 13.); a = v.y * .75 + v2.y * .33 + abs(vn(u * 20., 20.) - .5) * .16; return vec2(a * 1.15, v.z); }
  if (L == 6) { float x = fract(u.x * 6.) - .5; float egg = ridge(length(vec2(x * 1.15, (u.y - .52) * .9)), .33); float d = abs(length(vec2(x * 1.05, (u.y - .5) * .85)) - .43); float shell = ridge(d, .06) * step(u.y, .85); float dart = ridge(abs(abs(x) - .5), .05) * smoothstep(.95, .4, u.y);
    return vec2(max(max(egg, shell * .8), dart * .7) * .5, 1.); }
  { float n = fbm(u + .2 * fbm(u + .3, 3.), 3.), m = fbm(u + .13, 6.); vec3 v = vor(u + .05 * n, 7.); float crack = 1. - smoothstep(.0, .02, v.x); return vec2(m * .2 - crack * .35, sat(smoothstep(.40, .66, n)) * (1. - crack * .5)); }
}
void main(){ int L = int(uLayer + .5); vec2 u = vUV; float e = 1. / 1024.; vec2 f = field(L, u); float hx = field(L, fract(u + vec2(e, 0.))).x, hy = field(L, fract(u + vec2(0., e))).x;
  vec3 n = normalize(vec3((f.x - hx) * 26., (f.x - hy) * 26., 1.)); o = vec4(n.xy * .5 + .5, f.x * .5 + .5, f.y); }
`;

function bakeLayers() {
  const gl = GLX.gl, S = 1024, n = Object.keys(LAYERS).length;
  const t = gl.createTexture();
  GLX.tex(GLX.units.uMats, gl.TEXTURE_2D_ARRAY, t);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 11, gl.RGBA8, S, S, n);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (GLX.aniso) gl.texParameterf(gl.TEXTURE_2D_ARRAY, GLX.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  const prog = GLX.program('bake', GL_TRI, GL_BAKE), fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, S, S); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(prog.p);
  for (let i = 0; i < n; i++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t, 0, i);
    gl.uniform1f(prog.u.uLayer, i); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.deleteFramebuffer(fb); gl.deleteProgram(prog.p);
  GLX.tex(GLX.units.uMats, gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  // Small tiling value noise for cheap lookups.
  const N = 256, d = new Uint8Array(N * N * 4), r = rng(5); for (let i = 0; i < d.length; i++) d[i] = r() * 256;
  const nt = gl.createTexture(); GLX.tex(GLX.units.uNoise, gl.TEXTURE_2D, nt);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
  gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return t;
}

const GL_TRI = `out vec2 vUV; void main(){ vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); vUV = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;
