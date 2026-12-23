// The two countries, painted onto cube maps once at the start. Side 0 is the outside, side 1 the inside.
import { gl, program, texture, framebuffer, screen, FACES } from './gl.js';

export const HASH = /* glsl */`
uvec3 pcg(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 hash3(vec3 p) { return vec3(pcg(uvec3(ivec3(floor(p)) + 4096))) * (1. / 4294967296.); }
float noise(vec3 p) {
  vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f);
  vec2 e = vec2(0, 1);
  return mix(mix(mix(hash3(i).x, hash3(i + e.yxx).x, f.x), mix(hash3(i + e.xyx).x, hash3(i + e.yyx).x, f.x), f.y),
             mix(mix(hash3(i + e.xxy).x, hash3(i + e.yxy).x, f.x), mix(hash3(i + e.xyy).x, hash3(i + e.yyy).x, f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p.yzx * 2.03 + 11.7; a *= .5; } return s; }`;

// The square is laid in rings of stone. al is the distance from the middle of the well.
export const PAVING = /* glsl */`
vec3 hsl(float h, float s, float l) { vec3 c = clamp(abs(mod(h * 6. + vec3(0, 4, 2), 6.) - 3.) - 1., 0., 1.); return l + s * (c - .5) * (1. - abs(2. * l - 1.)); }
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
vec3 paving(vec3 p, float al, float side) {
  float ph = atan(p.y, p.x) / 6.2832 + .5, ring = floor(al / .011), n = floor(6.2832 * (ring + .5)), a = ph * n + ring * .37;
  vec3 h = hash3(vec3(ring, mod(floor(a), n), side * 3. + (p.z > 0. ? 1. : 2.)));
  vec3 t = side < .5 ? lin(hsl(h.x, .78, .50 + .12 * h.y)) : lin(vec3(.95, .91, .82)) * (.86 + .2 * h.x);
  vec2 g = vec2(fract(al / .011), fract(a)), e = min(g, 1. - g) * .011;
  return t * (.45 + .55 * smoothstep(.0002, .0009, min(e.x, e.y)));
}`;

const FACE_VS = /* glsl */`
uniform vec3 uDir, uUp;
out vec3 q;
void main() {
  vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.;
  q = uDir + p.x * cross(uDir, uUp) + p.y * uUp;
  gl_Position = vec4(p, 0, 1);
}`;

const PLAN = HASH + /* glsl */`
in vec3 q;
uniform float uSide;
const float PI = 3.14159265;
float st(float a, float b, float x) { return smoothstep(a, b, x); }
// Distance to the nearest road. Eight run from pole to pole; the inside's run between the outside's.
float road(vec3 p) {
  float th = acos(clamp(p.z, -1., 1.)), s = sin(th), ph = atan(p.y, p.x), k = floor((ph / (PI / 4.)) - uSide * .5 + .5);
  float c = (k + uSide * .5) * PI / 4. + .09 * sin(th * 5. + mod(k, 8.) * 2.1) * st(.42, .9, s);
  float d = abs(sin(ph - c)) * s;
  float al = min(th, PI - th);
  d = min(d, abs(al - .63 - .02 * sin(ph * 5.)));
  d = min(d, abs(p.z + .07 * sin(ph * 3. + uSide)));
  return d;
}
float lakes(vec3 p) {
  float al = acos(abs(p.z)), n = fbm(p * 1.7 + 3.3 + uSide * 9.);
  return st(.60, .615, n + .035 * noise(p * 14.)) * st(.55, .7, al);
}
float height(vec3 p, float water, float rd) {
  float al = acos(abs(p.z)), m = st(.42, .85, al);
  float hills = fbm(p * 4.2 + uSide * 5.) - .42, r = 1. - abs(2. * fbm(p * 2.6 + 20. + uSide * 7.) - 1.);
  float peaks = pow(st(.80, 1., r), 1.4) * .10 * st(.62, 1.0, al) * st(.54, .66, fbm(p * 1.9 + 60.));
  float near = st(.5, .6, fbm(p * 1.7 + 3.3 + uSide * 9.) + .035 * noise(p * 14.));
  float h = (hills * .05 + peaks) * m * (1. - near);
  h *= mix(.35, 1., st(.0, .05, rd));
  return max(h, -.004) * (1. - water) - .003 * water;
}`;

const RELIEF_FS = PLAN + /* glsl */`
out vec4 o;
void main() {
  vec3 p = normalize(q);
  float w = lakes(p), r = road(p), al = acos(abs(p.z));
  float f = st(.5, .62, fbm(p * 3.1 + 40. + uSide * 13.)) * st(.5, .62, al) * (1. - w);
  o = vec4(height(p, w, r), w, f, r);
}`;

const ALBEDO_FS = PLAN + PAVING + /* glsl */`
uniform samplerCube uRelief;
out vec4 o;
// The nearest field: xyz is its random triple, w the distance to its hedge.
vec4 field(vec3 p, float n, out vec3 dir) {
  vec3 g = floor(p * n), best = vec3(0); float a = 9., b = 9.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 c = g + vec3(x, y, z), h = hash3(c + 700.); float d = length((c + .15 + .7 * h) - p * n);
    if (d < a) { b = a; a = d; best = c; } else if (d < b) b = d;
  }
  dir = normalize(hash3(best + 31.) - .5);
  return vec4(hash3(best + 90.), (b - a) / n);
}
void main() {
  vec3 p = normalize(q), dir;
  vec4 R = texture(uRelief, p);
  float al = acos(abs(p.z)), ph = atan(p.y, p.x), rd = road(p), wat = lakes(p);
  vec4 f = field(p + .012 * (vec3(noise(p * 30.), noise(p * 30. + 7.), noise(p * 30. + 15.)) - .5), 7.5, dir);
  float fine = fbm(p * 60.), broad = fbm(p * 6. + 3.);
  float furrow = .5 + .5 * sin(dot(p, dir) * mix(420., 760., f.y));
  vec3 c;
  float hedge = 1. - st(.0, .006, f.w);
  if (uSide < .5) {
    // Outside: nobody has ever seen a colour here, so the colours have never been asked to match.
    vec3 crop[8] = vec3[](lin(vec3(.10, .52, .30)), lin(vec3(.85, .16, .50)), lin(vec3(.98, .66, .10)), lin(vec3(.20, .30, .80)),
      lin(vec3(.93, .28, .14)), lin(vec3(.42, .76, .25)), lin(vec3(.55, .27, .75)), lin(vec3(.05, .60, .62)));
    vec3 base = mix(lin(vec3(.09, .42, .24)), lin(vec3(.30, .60, .20)), broad);
    c = f.z < .62 ? crop[int(f.x * 7.99)] * mix(.55, 1.15, furrow) : base;
    c = mix(c, base * .6, hedge);
    c = mix(c, lin(vec3(.05, .33, .22)), R.z * .85);
    c = mix(c, lin(vec3(.95, .80, .72)), st(.050, .066, R.x + .012 * fine));
  } else {
    // Inside: it has been noon for ever, and everything has faded.
    vec3 crop[6] = vec3[](lin(vec3(.93, .82, .55)), lin(vec3(.88, .74, .45)), lin(vec3(.80, .80, .56)), lin(vec3(.95, .89, .72)), lin(vec3(.74, .76, .52)), lin(vec3(.86, .70, .52)));
    vec3 base = mix(lin(vec3(.80, .76, .54)), lin(vec3(.92, .84, .62)), broad);
    c = f.z < .75 ? crop[int(f.x * 5.99)] * mix(.80, 1.06, furrow) : base;
    c = mix(c, lin(vec3(.62, .66, .42)), hedge * .8);
    c = mix(c, lin(vec3(.58, .64, .42)), R.z * .8);
    c = mix(c, lin(vec3(.97, .95, .90)), st(.050, .066, R.x + .012 * fine));
  }
  c *= .82 + .36 * fine;
  // villages stand on trodden ground
  float town = 1. - st(.38, .47, al + .05 * (broad - .5));
  vec3 trod = uSide < .5 ? lin(vec3(.62, .46, .36)) : lin(vec3(.93, .86, .72));
  float lawn = st(.46, .56, noise(p * 34. + 5.) * .7 + noise(p * 90.) * .3) * st(.14, .17, al);
  vec3 grass = uSide < .5 ? mix(lin(vec3(.12, .50, .26)), lin(vec3(.42, .70, .20)), noise(p * 20.)) : lin(vec3(.80, .80, .56));
  trod = mix(trod, grass, lawn);
  c = mix(c, trod * (.8 + .4 * fine), town * .9);
  // roads
  vec3 paved = uSide < .5 ? lin(vec3(.80, .66, .50)) : lin(vec3(.97, .93, .84));
  float edge = .0065 + .002 * (noise(p * 80.) - .5);
  c = mix(c, paved * (.85 + .3 * fine), (1. - st(edge, edge + .002, rd)) * (1. - wat));
  if (al < .15) c = mix(paving(p, al, uSide), c, st(.133, .137, al));
  // water
  float shore = st(.02, .5, lakes(p + .01 * dir) + wat);
  vec3 sand = uSide < .5 ? lin(vec3(.90, .55, .55)) : lin(vec3(.98, .92, .76));
  c = mix(c, sand, shore * (1. - wat) * .8);
  vec3 deep = uSide < .5 ? lin(vec3(.04, .30, .52)) : lin(vec3(.36, .76, .78));
  c = mix(c, deep, wat);
  o = vec4(clamp(c, 0., 1.), wat);
}`;

// Soft spots under and around everything that stands on the ground: r is lamplight, g is shade.
const SPLAT_VS = /* glsl */`
layout(location = 0) in vec4 aSpot; // direction, radius
layout(location = 1) in vec2 aGlow;
uniform mat4 uView; uniform float uPx;
out vec2 vGlow;
void main() {
  vec4 p = uView * vec4(aSpot.xyz, 1);
  gl_Position = vec4(p.xy, 0., -p.z);
  if (-p.z < .3) gl_Position = vec4(9, 9, 9, 1);
  gl_PointSize = max(2., aSpot.w * uPx / max(.3, -p.z * -p.z));
  vGlow = aGlow;
}`;
const SPLAT_FS = /* glsl */`
in vec2 vGlow; out vec4 o;
void main() { float r = length(gl_PointCoord * 2. - 1.), k = max(0., 1. - r); o = vec4(vGlow.x * k * k, vGlow.y * smoothstep(0., .7, k), 0, 1); }`;

export function paint(size) {
  const relief = program(FACE_VS, RELIEF_FS, { name: 'relief' }), albedo = program(FACE_VS, ALBEDO_FS, { name: 'albedo' });
  const R = 256, sides = [];
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
  const f = gl.createFramebuffer();
  for (const side of [0, 1]) {
    const rel = texture(R, R, gl.RGBA16F, { cube: true }), alb = texture(size, size, gl.RGBA8, { cube: true, mips: true }), data = [];
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.viewport(0, 0, R, R);
    relief.use({ uSide: side });
    FACES.forEach(([d, u], i) => {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, rel.t, 0);
      relief.set({ uDir: d, uUp: u });
      screen();
      const px = new Float32Array(R * R * 4);
      gl.readPixels(0, 0, R, R, gl.RGBA, gl.FLOAT, px);
      data.push(px);
    });
    gl.viewport(0, 0, size, size);
    albedo.use({ uSide: side, uRelief: rel });
    FACES.forEach(([d, u], i) => {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, alb.t, 0);
      albedo.set({ uDir: d, uUp: u });
      screen();
    });
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, alb.t);
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    sides.push({ relief: rel, albedo: alb, at: q => sample(data, R, q) });
  }
  gl.deleteFramebuffer(f);
  return sides;
}

export function splat(size, spots, view, buffer, vao) {
  const p = program(SPLAT_VS, SPLAT_FS, { name: 'splat' }), t = texture(size, size, gl.RGBA8, { cube: true, mips: true });
  const b = buffer(spots), v = vao([[0, 4, b, 6, 0], [1, 2, b, 6, 4]]), f = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.viewport(0, 0, size, size);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  p.use({ uPx: size });
  gl.bindVertexArray(v);
  FACES.forEach(([d, u], i) => {
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, t.t, 0);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    p.set({ uView: view([0, 0, 0], d, u).m });
    gl.drawArrays(gl.POINTS, 0, spots.length / 6);
  });
  gl.disable(gl.BLEND);
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, t.t);
  gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
  gl.deleteFramebuffer(f);
  return t;
}

// Reads the relief map on this side: [height, water, forest, distance to a road].
function sample(faces, R, [x, y, z]) {
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let i, s, t, m;
  if (ax >= ay && ax >= az) { m = ax; i = x > 0 ? 0 : 1; s = x > 0 ? -z : z; t = -y; }
  else if (ay >= az) { m = ay; i = y > 0 ? 2 : 3; s = x; t = y > 0 ? z : -z; }
  else { m = az; i = z > 0 ? 4 : 5; s = z > 0 ? x : -x; t = -y; }
  const u = Math.min(R - 1.001, Math.max(0, (s / m * .5 + .5) * R - .5)), v = Math.min(R - 1.001, Math.max(0, (t / m * .5 + .5) * R - .5));
  const a = u | 0, b = v | 0, fu = u - a, fv = v - b, d = faces[i], k = (b * R + a) * 4, o = [0, 0, 0, 0];
  for (let c = 0; c < 4; c++) o[c] = (d[k + c] * (1 - fu) + d[k + 4 + c] * fu) * (1 - fv) + (d[k + R * 4 + c] * (1 - fu) + d[k + R * 4 + 4 + c] * fu) * fv;
  return o;
}
