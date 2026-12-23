// What is behind the last wall: morning, engraved in the same inks. One full-screen pass at the far plane.
import { program } from './gl.js';
import { COMMON } from './shaders.js';

const VS = `
layout(location = 0) in vec2 aP;
out vec2 vUV;
void main() { vUV = aP; gl_Position = vec4(aP * 2. - 1., .99999, 1); }`;

const FS = COMMON + `
in vec2 vUV;
uniform vec4 uCam;      // x, y, yaw, pitch
uniform vec4 uLens;     // tan(fov/2), aspect, travel, roll
uniform float uTime;
out vec4 o;
float line(float h, float k) {
  float f = fwidth(h) * 1.2, tri = abs(fract(h) - .5) * 2.;
  k = clamp(k, 0., 1.);
  return mix(clamp((k * (1. + 2. * f) - f - tri) / (2. * f + 1e-5) + .5, 0., 1.), k, smoothstep(.3, .7, f));
}
float aa(float d) { float f = fwidth(d) + 1e-6; return clamp(d / f + .5, 0., 1.); }
vec3 tone(vec3 a, vec3 b, vec3 c, float h, float k) { return mix(mix(b, c, line(h + .5, (.52 - k) * 2.)), a, line(h, (k - .48) * 2.)); }
float fbm(float x) { return noise(vec2(x, 3.7)) + .5 * noise(vec2(x * 2.1, 9.1)) + .25 * noise(vec2(x * 4.3, 1.3)); }

// A heap of overlapping round billows. x: inside, y: distance rings from the front-most one's edge, z: which.
vec3 billow(vec2 p, float sd) {
  vec3 r = vec3(0);
  for (int i = 0; i < 9; i++) {
    float f = float(i), u = (f + .5) / 9. * 2. - 1.;
    vec2 c = vec2(u * 1.0 + .12 * (hash(vec2(f, sd)) - .5), .32 * (1. - u * u) * (.35 + .9 * hash(vec2(f + 3., sd))));
    float R = (.2 + .16 * hash(vec2(f + 9., sd))) * (1.15 - .6 * u * u), d = R - length((p - c) * vec2(1., 1.12));
    if (d > 0. && p.y > -.03) r = vec3(1, d / R, f + 1.);
  }
  return r;
}

void main() {
  vec2 q = (vUV * 2. - 1.) * uLens.x * vec2(uLens.y, 1.);
  float cr = cos(uLens.w), sr = sin(uLens.w);
  q = mat2(cr, sr, -sr, cr) * q;
  float yaw = uCam.z, tr = uLens.z;
  vec2 p = q + vec2(-yaw, uCam.w) * 1.05;              // sky plane, horizon near y = -.1
  p.y += .12;
  vec2 sun = vec2(.16, .1);
  vec2 s = p - sun; float r = length(s), a = atan(s.y, s.x);

  vec3 c = vec3(0);
  float hit = 0., px = fwidth(p.y);
  // Hills, near to far, stopping at the first one in the way. Trees stand along the tops; fields follow the slope.
  for (int i = 5; i >= 0; i--) {
    float f = float(i), near = f / 5., k = 1. + near * near * 5.;
    float x = p.x * (1. + tr * .006 * k) + uCam.x * .006 * k + f * 5.3;
    float base = mix(.075, -.62, pow(near, 1.35)) - uCam.y * .004 * k;
    float fr = mix(1.5, .8, near), am = mix(.10, .24, near);
    float hill = base + am * (fbm(x * fr) - .75);
    if (p.y > hill + .26) continue;
    float slope = (fbm((x + .01) * fr) - fbm((x - .01) * fr)) * am / .02;
    // Trees: round heads on a jittered row, more in the hollows.
    float ts = mix(38., 7., near), ti = floor(x * ts), top = -1., tr0 = 0., tid = 0.; vec2 tl = vec2(0);
    for (int j = -1; j <= 1; j++) {
      if (hill - p.y > 1.3 / ts) break;
      float id = ti + float(j), hs = hash(vec2(id, f));
      if (hs < .42) continue;
      float tx = (id + .5 + .5 * (hash(vec2(id, f + 4.)) - .5)) / ts, tr1 = (.45 + .5 * hash(vec2(id, f + 8.))) / ts;
      float gy = base + am * (fbm(tx * fr) - .75);
      vec2 v = (vec2(x, p.y) - vec2(tx, gy + tr1 * .75)) / tr1;
      float lob = 1. + .07 * sin(atan(v.y, v.x) * 7. + hs * 20.);
      if (length(v) < lob) { top = 1.; tl = v; tr0 = tr1; tid = hs; }
    }
    vec3 dk = mix(vec3(.36, .52, .60), vec3(.05, .20, .17), pow(near, .7)), md = mix(vec3(.56, .70, .70), vec3(.16, .42, .28), near), lt = mix(vec3(.80, .86, .74), vec3(.52, .70, .33), near);
    if (top > 0.) {
      float kk = .5 + .35 * tl.x * clamp((p.x - sun.x) * 5., -1., 1.) - .3 * tl.y;
      vec3 t = tone(dk * .8, md * .95, lt, length(tl - vec2(.1, .3)) * 3.5, kk);
      c = mix(t, dk * .55, smoothstep(.88, .98, length(tl)));
      hit = 1.;
    }
    float d = hill - p.y;
    if (d > 0.) {
      // Fields, each ruled its own way.
      float cellx = x * mix(5., 1.7, near) + d * 1.5, id = floor(cellx + .35 * sin(d * 9.)), g = hash(vec2(id, f + 20.)), row = floor(d * mix(16., 3.6, near) + g);
      g = hash(vec2(id + row * 7., f + 21.));
      vec3 fd = g < .3 ? md : g < .55 ? mix(md, lt, .7) : g < .8 ? mix(vec3(.93, .80, .48), vec3(.88, .68, .26), near) : mix(vec3(.80, .74, .60), vec3(.72, .42, .25), near);
      float kk = .5 - slope * .9 * clamp((sun.x - p.x) * 5., -1., 1.) + .2 * smoothstep(0., .4, d);
      float hz = g < .5 ? d * mix(120., 30., near) : (x * 1.6 + d * (g - .75) * 9.) * mix(60., 16., near);
      vec3 t = tone(mix(fd * .55, dk, .5), fd, mix(fd, vec3(1., .95, .76), .55), hz, kk);
      float fx = fract(cellx + .35 * sin(d * 9.)), fy = fract(d * mix(16., 3.6, near) + hash(vec2(id, f + 20.)));
      float hedge = min(min(fx, 1. - fx) * 1.2, min(fy, 1. - fy));
      t = mix(dk * .8, t, smoothstep(.03, .045, hedge + .012 * sin(x * 300. / k)));
      t = mix(dk * .5, t, smoothstep(0., px * 1.8, d));
      t = mix(t, vec3(.93, .80, .62), (1. - near) * (1. - near) * .55);
      c = t;
      hit = 1.;
    }
    if (hit > .5) break;
  }
  if (hit < .5) {
  // Sky: bands of ruled line, blue to straw to rose, with rays let through.
  float h = clamp(p.y / .95, 0., 1.);
  c = mix(vec3(.99, .80, .53), vec3(.98, .90, .70), smoothstep(.0, .2, h));
  c = mix(c, vec3(.72, .85, .80), smoothstep(.16, .48, h));
  c = mix(c, vec3(.30, .58, .68), smoothstep(.42, 1., h));
  float ray = line(a * 48. / 6.2831853 + uTime * .02, .5 - .18 * smoothstep(.2, 1.2, r));
  c = mix(c, vec3(1., .96, .82), ray * .55 * smoothstep(1.35, .1, r));
  float rule = line(p.y * 62. + .5 * sin(p.x * 2.5 + 1.) + .22 * sin(p.x * 7.), smoothstep(.12, 1.05, h) * .55 + .1 * smoothstep(.1, .02, h));
  c = mix(c, mix(vec3(.93, .55, .34), vec3(.13, .37, .52), smoothstep(.05, .4, h)), rule * .8);
  c = mix(vec3(1., .985, .90), c, aa(r - .115));
  c = mix(c, vec3(.95, .55, .25), (aa(r - .115) - aa(r - .122)) * .9);

  // Clouds.
  for (int i = 0; i < 7; i++) {
    float f = float(i), w = .22 + .2 * hash(vec2(f, 5.));
    float cx = mod(f * .77 + hash(vec2(f, 2.)) * .8 - uTime * .004 * (1. + f * .2) + uCam.x * .01 + 2.2, 4.4) - 2.2, cy = .30 + .085 * f + .07 * hash(vec2(f, 7.));
    vec2 u = (p - vec2(cx, cy)) / w; u.y *= 1.35;
    if (abs(u.x) > 1.5 || u.y < -.1 || u.y > 1.) continue;
    vec3 b = billow(u, f);
    if (b.x > .5) {
      float k = .32 + .5 * (1. - b.y) * smoothstep(.5, -.3, u.y) + .22 * smoothstep(.3, -.05, u.y) - .2 * (sun.x - p.x) * -.3;
      vec3 cl = tone(vec3(.48, .62, .72), vec3(.96, .88, .76), vec3(1., .98, .91), b.y * 5. + b.z * .3, k);
      cl = mix(vec3(.25, .42, .52), cl, smoothstep(.0, .05, b.y));
      c = mix(c, cl, smoothstep(-.03, .0, u.y));
    }
  }
  }
  float salt = smoothstep(.80, .97, noise(gl_FragCoord.xy * .7) * .6 + noise(gl_FragCoord.xy * .16) * .5) * .3;
  o = vec4(mix(c, vec3(.95, .91, .80), salt), 1);
}`;

export function createOutdoors(gl, quad) {
  const { p, u } = program(gl, VS, FS);
  return {
    draw({ cam, aspect, time, travel, x = 0, y = 0 }) {
      gl.useProgram(p);
      gl.uniform4f(u.uCam, cam.x + x, cam.y + y, cam.yaw, cam.pitch);
      gl.uniform4f(u.uLens, Math.tan(cam.fov / 2), aspect, travel, cam.roll);
      gl.uniform1f(u.uTime, time);
      gl.depthMask(false);
      gl.bindVertexArray(quad);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
      gl.depthMask(true);
    },
  };
}
