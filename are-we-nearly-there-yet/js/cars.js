// The traffic. There is only one road: the line that keeps a small distance from the edge and goes round the whole of it.
// Everybody drives along it the same way, set on the right, hills on the left, so every lane has its opposite just over the way.
import { gl, program, use, texture, target, into, quad, drop } from './gl.js';
import { SHEETS } from './land.js';

const MOVE = SHEETS + `
uniform sampler2D was, scene; uniform vec4 shift; uniform vec3 eye; uniform mat3 look; uniform vec2 res; uniform float dt, seed, lane, reset; out vec4 o;
float h(vec2 p, float s) { vec3 q = fract(vec3(p.xyx + s) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float road(vec2 p, float lod) { float l; int k = sheetAt(p, lod, l); return textureLod(hT, uvAt(p, k), 0.).g / lv[k].z; }
void main() {
  vec4 a = texelFetch(was, ivec2(gl_FragCoord.xy), 0);
  vec2 id = gl_FragCoord.xy; float age = a.w;                 // age < 0: still looking for the road
  vec2 p = (a.xy + shift.xy) * shift.z;
  float life = 2.5 + 5. * h(id, 3.);
  if (age > life || reset > .5 || age < -90.) {
    // Start again under a pixel picked at random, so the traffic is as thick far away as it is near to.
    vec2 u = vec2(h(id, seed), h(id, seed + 41.7)); float t = texture(scene, u).a;
    vec3 rd = normalize(look * vec3((u - .5) * res * pix, -1));
    o = vec4(eye.xz + rd.xz * t, 0, t > 500. ? -99. : -1.); return;
  }
  vec3 e = vec3(p.x, 0, p.y) - eye; float t = length(e), w = t * pix, lod = lodAt(t), want = lane * w * (.8 + .5 * h(id, 9.));
  for (int i = 0; i < 3; i++) {
    float s = w * 1.2, d = road(p, lod);
    vec2 g = vec2(road(p + vec2(s, 0), lod) - road(p - vec2(s, 0), lod), road(p + vec2(0, s), lod) - road(p - vec2(0, s), lod)) / (2. * s);
    float gg = dot(g, g);
    if (gg < .06) { o = vec4(p, 0, -99.); return; }           // nowhere to drive: a car park, or the top of a hill
    float miss = d - want;
    p -= g / gg * clamp(miss, -6. * w, age < 0. ? max(d * .8, w) : 2. * w) * (age < 0. ? .9 : .5);
    if (i == 2) {
      vec2 T = vec2(-g.y, g.x) / sqrt(gg); float v = w * (13. + 16. * h(id, 5.));
      if (age < 0.) { age -= 1.; if (abs(miss) < w * .8) age = 0.; else if (age < -14.) age = -99.; }
      else { p += T * v * dt; age += dt; if (abs(miss) > w * 5.) age = life + 1.; }
      o = vec4(p, atan(T.y, T.x), age);
    }
  }
}`;

const VS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;
${SHEETS}
uniform sampler2D cars, scene; uniform vec3 eye; uniform mat3 look; uniform vec2 res; uniform float big, power; uniform int side;
out vec3 tint; out float soft;
float h(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  vec4 c = texelFetch(cars, ivec2(gl_VertexID % side, gl_VertexID / side), 0);
  gl_Position = vec4(2, 2, 2, 1); gl_PointSize = 1.; tint = vec3(0); soft = 0.;
  if (c.w <= 0.) return;
  vec3 p = vec3(c.x, 0, c.y); float t0 = length(p - eye), l; int k = sheetAt(p.xz, lodAt(t0), l);
  p.y = textureLod(hT, uvAt(p.xz, k), 0.).r / lv[k].z + t0 * pix * 1.5;
  vec3 v = p - eye, q = v * look; if (q.z > -.05) return;
  vec2 s = q.xy / -q.z / pix / res; if (max(abs(s.x), abs(s.y)) > .52) return;
  float t = length(v); if (texture(scene, s + .5).a < t * .985) return;
  float life = 2.5 + 2., to = -dot(normalize(vec2(cos(c.z), sin(c.z))), normalize(v.xz));
  float head = smoothstep(-.12, .35, to), tail = smoothstep(.12, -.35, to), n = h(float(gl_VertexID));
  tint = mix(vec3(1., .86, .66), vec3(.86, .92, 1.), step(.6, n)) * head * 1.5 + vec3(1., .035, .012) * tail * 1.25;
  tint *= power * smoothstep(0., .6, c.w) * exp(-t * .02) * (.6 + .8 * h(n * 91.));
  gl_PointSize = big * (1. + .5 * head); gl_Position = vec4(s * 2., 0, 1);
}`;
const FS = `in vec3 tint; in float soft; out vec4 o; void main() { vec2 p = gl_PointCoord * 2. - 1.; float r = dot(p, p); o = vec4(tint * exp(-r * 2.6) * smoothstep(1., .6, r), 0); }`;

export class Cars {
  constructor(side) {
    this.side = side; this.move = program(MOVE); this.show = program(FS, VS); this.fresh = true;
    this.a = texture(side, side, 'rgba32f', { filter: 'NEAREST' }); this.b = texture(side, side, 'rgba32f', { filter: 'NEAREST' });
    this.fa = target(this.a); this.fb = target(this.b);
  }
  update(view, scene, shift, dt) {
    into(this.fb);
    use(this.move, { ...view, was: this.a, scene, shift, dt, seed: Math.random() * 97, lane: 2.3, reset: this.fresh ? 1 : 0 }); quad();
    [this.a, this.b, this.fa, this.fb] = [this.b, this.a, this.fb, this.fa]; this.fresh = false;
  }
  draw(view, scene, big, power) {
    use(this.show, { ...view, cars: this.a, scene, big, power, side: this.side });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, this.side * this.side); gl.disable(gl.BLEND);
  }
}
