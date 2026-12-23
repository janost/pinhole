// Everything on the page that is not a moth: the lit screen, what the dark screen reflects, and the lens that looks at them.
import { program, FULL, NOISE, screen, target, bindTextures } from './gl.js';

const BACK = `
in vec2 uv; out vec4 o;
uniform float uAspect, uTime, uLamp, uSet, uNight, uMoonLight, uYou, uYouUp;
uniform vec2 uGlow, uMoon; uniform float uMoonR;
uniform sampler2D uMoonMap, uPrev;
${NOISE}
const float HORIZON = -.36;

// The screen while it is on. uSet lets it go down like the moon would: lower, smaller, redder.
vec3 lamp(vec2 p) {
  vec2 c = mix(uGlow, vec2(0, -1.35), uSet * uSet * (3. - 2. * uSet));
  float d = length((p - c) * vec2(mix(.62, .9, uSet), 1.));
  float fall = 1. / (1. + d * d * mix(.42, 5., uSet));
  vec3 hot = mix(vec3(1., .875, .64), vec3(1., .42, .10), smoothstep(.05, .6, uSet));
  vec3 rim = mix(vec3(1., .56, .20), vec3(.75, .13, .05), smoothstep(0., .8, uSet));
  float glass = 1. + .03 * (noise(p * vec2(3., 2.2) + 4.) - .5) + .012 * (noise(p * 260.) - .5);
  return mix(rim, hot, clamp(fall * 1.18 - .08, 0., 1.)) * fall * glass * 1.75 * mix(1., .55, smoothstep(0., .5, uSet)) * uLamp * (1. - smoothstep(.55, 1., uSet));
}

float clouds(vec2 q) {
  vec2 w = vec2(fbm(q * 1.1 + uTime * .006), fbm(q * 1.3 + 7.3 - uTime * .004));
  return fbm(q * vec2(1., 1.7) + w * 1.35 + vec2(uTime * .011, 0));
}

vec3 sky(vec2 p, bool full) {
  float h = clamp((p.y - HORIZON) / 1.4, 0., 1.);
  vec3 c = mix(vec3(.020, .034, .060), vec3(.0035, .0065, .019), pow(h, .5));
  vec2 m = p - uMoon; float d = length(m), out_ = max(d - uMoonR, 0.);
  // glow in the damp air, with the faint rust-coloured ring that thin cloud gives a full moon
  vec3 aura = vec3(.62, .74, .95) * (.24 * exp(-out_ * 8.) + .060 * exp(-out_ * 2.3)) + vec3(.55, .30, .14) * .075 * exp(-pow((out_ - .15) * 13., 2.));
  c += aura * uMoonLight;
  if (full) {
    // stars
    for (int k = 0; k < 2; k++) {
      vec2 g = p * (k == 0 ? 34. : 71.) + float(k) * 13.; vec2 i = floor(g), s = hash2(i + 3.) * .8 + .1; float b = hash(i + 9.);
      float r = length(fract(g) - s);
      c += vec3(.8, .88, 1.) * step(k == 0 ? .8 : .72, b) * smoothstep(k == 0 ? .055 : .085, .0, r) * (k == 0 ? .55 : .22) * (.7 + .3 * sin(uTime * (2. + b * 5.) + b * 90.)) * smoothstep(.1, .8, out_) * smoothstep(.0, .25, h);
    }
  }
  float disc = smoothstep(uMoonR, uMoonR - .004, d);
  vec3 moon = vec3(0);
  if (d < uMoonR * 1.02) {
    // You are looking at a reflection, so the near side is the wrong way round.
    vec2 q = m / uMoonR; vec3 t = texture(uMoonMap, vec2(-q.x, -q.y) * .497 + .5).rgb;
    t = pow(t, vec3(2.05)) * 8.5; moon = t * vec3(1.05, 1., .9) * (1. - .18 * dot(q, q));
  }
  if (full) c = mix(c, moon * uMoonLight, disc);
  if (full) {
    float n = clouds(vec2(p.x * .75, p.y * 1.5 + 3.)), dens = smoothstep(.47, .78, n) * smoothstep(-.02, .3, h) ;
    float n2 = clouds(vec2(p.x * .75, p.y * 1.5 + 3.) - m * .045);
    float lit = exp(-out_ * 1.7) * 1.05 + .10, edge = clamp((n - n2) * 5. + .5, 0., 1.);
    vec3 cc = vec3(.24, .31, .45) * lit * uMoonLight * (.16 + .9 * edge) + vec3(.012, .019, .036);
    float veil = dens * mix(.35, .88, smoothstep(.0, .35, out_));
    c = mix(c, cc, veil);
  }
  return c;
}

float ridge(float x, float s, float k) { return fbm(vec2(x * s + k, k * 1.7)) - .5; }

vec3 night(vec2 p) {
  vec3 c;
  float ml = uMoonLight;
  if (p.y > HORIZON) {
    c = sky(p, true);
  } else {
    // the lake: the sky again, upside down and shaken, plus whatever flew over it a frame ago
    float dep = HORIZON - p.y, far = .035 / (dep + .02);
    vec2 w = vec2(p.x * far * 26., far * 34. + uTime * .16);
    float n1 = noise(w * vec2(1., 2.2) + vec2(uTime * .25, 0)) - .5, n2 = noise(w * vec2(2.7, 5.) - vec2(uTime * .4, 3.)) - .5;
    float rip = n1 * .6 + n2 * .4;
    vec2 r = vec2(p.x + rip * .09 * (.3 + dep * 2.), HORIZON + dep * 1.02 + rip * .42 * (.12 + dep));
    c = sky(r, false) * .5;
    vec2 pu = vec2(r.x / uAspect, r.y) * .5 + .5;
    c += min(texture(uPrev, pu).rgb, vec3(.5)) * .5 * smoothstep(0., .02, dep) * smoothstep(1., .9, pu.y);
    // the moon's road
    float road = exp(-pow((p.x - uMoon.x) / (.07 + dep * .42), 2.));
    float glint = smoothstep(.60, .92, noise(w * vec2(3.4, 7.) + vec2(uTime * .7, uTime * .3)) * .62 + noise(w * vec2(7., 15.) - uTime * .55) * .46);
    c += vec3(1., .95, .82) * glint * road * 2.4 * ml * smoothstep(.0, .03, dep);
    c += vec3(.30, .38, .52) * road * .1 * ml;
  }
  // hills, each with the mist that lies in front of it
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float y = HORIZON + .115 - k * .038 + ridge(p.x, 1.1 + k * .9, 3. + k * 8.) * (.30 - k * .08) + (i == 2 ? .022 * (noise(vec2(p.x * 70., 1.)) - .3) * noise(vec2(p.x * 9., 4.)) : 0.) + abs(p.x) * .035;
    if (p.y < y && p.y > HORIZON - .004) {
      float up = (p.y - HORIZON) / max(y - HORIZON, .01), nearMoon = exp(-abs(p.x - uMoon.x) * 1.1);
      vec3 body = mix(vec3(.038, .056, .086), vec3(.005, .009, .016), (k + .6) / 2.6);
      vec3 mist = vec3(.12, .155, .21) * (.35 + .9 * nearMoon) * ml;
      c = mix(body * (.4 + .6 * ml), mist, .62 * exp(-up * 3.2) * (1. - k * .22));
      c += vec3(.4, .5, .66) * .10 * smoothstep(.014, .0, y - p.y) * nearMoon * ml;
    }
  }
  c += vec3(.12, .155, .21) * .55 * exp(-abs(p.y - HORIZON) * 34.) * (.4 + exp(-abs(p.x - uMoon.x))) * ml;

  // grass on the bank behind you
  for (int i = 0; i < 4; i++) {
    float k = float(i), sc = 58. - k * 11., gx = p.x * sc + k * 5.3; float id = floor(gx);
    for (int j = -2; j <= 2; j++) {
      float b = id + float(j); vec2 h = hash2(vec2(b, k)), g = hash2(vec2(b, k + 9.));
      float top = -1.04 + (.07 + .27 * h.x * h.x) * (.7 + .22 * k) + .10 * smoothstep(.5, 1.6, abs(p.x)) + .05 * noise(vec2(b * .21, k));
      float t = clamp((p.y + 1.1) / (top + 1.1), 0., 1.), bend = (h.y - .5) * 3.2 + .5 * sin(uTime * (.6 + g.x * .5) + b * .35);
      float x = abs(gx - b - .5 - bend * t * t), w = .21 * (1. - t * t) + (g.y > .86 ? .17 * smoothstep(.09, .0, abs(t - .9)) : 0.);
      if (p.y < top) c = mix(c, vec3(.003, .0045, .008) + vec3(.10, .13, .18) * .32 * smoothstep(.4, 1., t) * ml * exp(-abs(p.x - uMoon.x) * .9), smoothstep(w + .03, w - .05, x));
    }
  }
  return c;
}

// You. A head, some hair, two shoulders, and the light behind them.
float ell(vec2 p, vec2 r) { float k = length(p / r); return (k - 1.) * min(r.x, r.y); }
float smin(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
float you(vec2 p) {
  vec2 q = p - vec2(uYou, uYouUp); q.x += .012 * sin(uTime * .5); q.y += .005 * sin(uTime * 1.1);
  vec2 h = q; h.x += h.y * .06;                                       // the head leans a little
  float head = smin(ell(h - vec2(0, .085), vec2(.158, .19)), ell(h - vec2(0, -.02), vec2(.128, .165)), .04);
  head = min(head, ell(vec2(abs(h.x) - .152, h.y - .045), vec2(.02, .042)));                          // ears
  vec2 dir = normalize(h - vec2(0, .02)); float up = smoothstep(.0, .2, h.y);
  float hair = ell(h - vec2(0, .085), vec2(.158, .19)) - up * (.026 + .040 * noise(dir * 2.6 + 4.) + .016 * noise(dir * 9.) + .007 * noise(dir * 60. + h * 9.));
  float t = max(0., -.17 - q.y), x = abs(q.x + .01 * sign(q.x));
  float w = .088 + .02 * smoothstep(.05, .0, abs(t - .05)) + .30 * pow(clamp(t / .21, 0., 1.), 1.7) + .15 * sqrt(1. - pow(1. - clamp((t - .19) / .25, 0., 1.), 2.)) + .05 * smoothstep(.4, 1.1, t);
  float body = max((x - w - .006 * (noise(q * 14.) - .5)) * .75, q.y + .1);
  return min(smin(head, body, .035), hair);
}

void main() {
  vec2 p = (uv * 2. - 1.) * vec2(uAspect, 1.);
  vec3 c = uLamp > 0. ? lamp(p) : vec3(0);
  if (uNight > 0.) {
    vec3 n = night(p);
    float d = min(you(p), .5);
    float back = exp(-length(p - uMoon) * 1.5) * uMoonLight;
        vec3 body = vec3(.0035, .005, .009) + vec3(.7, .8, 1.) * (exp(d * 75.) * .32 * .9 + exp(d * 14.) * .012) * back;
    n = mix(n, body, smoothstep(.004, -.004, d));
    c += n * uNight;
  }
  o = vec4(c, 1);
}`;

// Many more moths than the page could draw properly, for when they all leave: soft points on the same spiral as the rest.
const FAR_VS = `
uniform float uAspect, uGo, uTime, uPx; uniform vec2 uMoon; out float vA; out vec3 vC;
${NOISE}
void main() {
  float id = float(gl_VertexID); vec2 h = hash2(vec2(id, 1.7)), g = hash2(vec2(id * .37, 9.1)), e = hash2(vec2(id * .73, 4.4));
  float s = (uGo - .04 - h.x * .56) / .38;
  float r0 = 1.4 + 1.5 * g.x, a0 = g.y * 6.2832;
  float k = clamp(s, 0., 1.);
  float arm = round(a0 / 6.2832 * 4.) / 4. * 6.2832;
  float a = mix(a0, arm + (e.x - .5) * .8, smoothstep(.0, .4, k)) + 3.4 * k + 2.6 * k * k;
  float r = r0 * pow(1. - k, 1.35) + .02 * e.y;
  vec2 q = uMoon + vec2(cos(a), sin(a) * .82) * r;
  q += .02 * vec2(sin(uTime * 3. + id), cos(uTime * 2.3 + id * 1.7)) * (1. - k);
  float flap = .55 + .45 * sin(uTime * (30. + 20. * e.y) + id);
  gl_Position = s <= 0. || s >= 1. ? vec4(2, 2, 2, 1) : vec4(q.x / uAspect, q.y, 0, 1);
  gl_PointSize = max(1.4, uPx * mix(7.5, 1.5, pow(k, .6)) * (.6 + .8 * h.y));
  vA = smoothstep(.02, .3, k) * smoothstep(1., .93, k) * flap;
  vC = mix(vec3(1., .62, .26), vec3(.8, .9, 1.), smoothstep(.3, .95, k)) * mix(.3, 1.1, k);
}`;
const FAR_FS = `in float vA; in vec3 vC; out vec4 o; void main() { vec2 q = gl_PointCoord * 2. - 1.; q.y *= 1.6; float a = smoothstep(1., .1, length(q)) * vA; o = vec4(vC * a, a * .35); }`;

const DOWN = `in vec2 uv; out vec4 o; uniform sampler2D uTex, uAdd; uniform vec2 uStep; uniform float uFirst;
vec3 s(vec2 p) { vec3 c = texture(uTex, p).rgb; if (uFirst > 0.) { vec4 f = texture(uAdd, p); c = c * (1. - f.a * .0) + f.rgb; } return min(c, vec3(24.)); }
void main() { vec3 c = s(uv) * .25; for (int i = 0; i < 4; i++) { vec2 d = vec2(i & 1, i >> 1) * 2. - 1.; c += s(uv + d * uStep) * .125 + s(uv + d.xy * vec2(1.9, 0.) * float(i < 2 ? 1 : 0) * uStep + d.yx * vec2(0., 1.9) * float(i >= 2 ? 1 : 0) * uStep) * .0625; } o = vec4(c, 1); }`;
const UP = `in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep; uniform float uMix;
void main() { vec3 c = texture(uTex, uv).rgb * 4.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { if (x == 0 && y == 0) continue; float w = x == 0 || y == 0 ? 2. : 1.; c += texture(uTex, uv + vec2(x, y) * uStep).rgb * w; } o = vec4(c / 16., uMix); }`;

const LENS = `
in vec2 uv; out vec4 o; uniform sampler2D uBack, uFront, uBloom; uniform float uAspect, uTime, uExposure, uHalo;
${NOISE}
vec3 film(vec3 c) { return clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.); }
void main() {
  vec3 c = texture(uBack, uv).rgb + texture(uFront, uv).rgb;
  c = mix(c, texture(uBloom, uv).rgb, uHalo);
  vec2 p = (uv * 2. - 1.); float v = dot(p, p);
  c *= uExposure * (1. - .09 * v);
  c = film(c);
  c = pow(c, vec3(1. / 2.2));
  float g = hash(gl_FragCoord.xy + fract(uTime * 7.) * 311.) - .5;
  c += g * (.013 + .028 * (1. - dot(c, vec3(.33))));
  o = vec4(c, 1);
}`;

export function createStage(gl, moonImage) {
  const draw = screen(gl), back = program(gl, FULL, BACK), far = program(gl, FAR_VS, FAR_FS), down = program(gl, FULL, DOWN), up = program(gl, FULL, UP), lens = program(gl, FULL, LENS);
  const none = gl.createVertexArray();
  const moon = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, moon);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, moonImage);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  let light, fronts = [], chain = [], W = 0, H = 0;
  const bloomMix = [0, .62, .66, .7, .74, .78];
  return {
    draw,
    resize(w, h) {
      if (w === W && h === H) return;
      W = w; H = h;
      [light, ...fronts, ...chain].forEach(t => t && t.free());
      light = target(gl, w, h); fronts = [target(gl, w, h), target(gl, w >> 1, h >> 1)];
      chain = [];
      for (let i = 1; i <= 6; i++) chain.push(target(gl, Math.max(2, w >> i), Math.max(2, h >> i)));
    },
    // Renders one frame. `s` holds the state of the light, `moths` draws the flock into whichever target is bound.
    render(s, moths) {
      const view = { uAspect: s.aspect, uCam: s.cam }, front = fronts[s.coarse ? 1 : 0];   // the light from the front is faint while the lamp is on
      light.bind();
      bindTextures(gl, [[gl.TEXTURE_2D, moon], [gl.TEXTURE_2D, chain[0].tex]]);
      back.use().set({ uMoonMap: 0, uPrev: 1, uAspect: s.aspect, uTime: s.time, uLamp: s.lamp, uSet: s.set, uNight: s.night, uMoonLight: s.moonLight, uYou: s.you, uYouUp: s.youUp, uGlow: s.glow, uMoon: s.moon, uMoonR: s.moonR });
      draw();
      moths.through(view);
      front.bind();
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (s.far > 0) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        far.use().set({ uAspect: s.aspect, uGo: s.go, uTime: s.time, uMoon: s.moon, uPx: H / 1080 });
        gl.bindVertexArray(none); gl.drawArrays(gl.POINTS, 0, s.far);
        gl.disable(gl.BLEND);
      }
      moths.front(view, s);

      chain.forEach((t, i) => {
        const src = i ? chain[i - 1] : light;
        t.bind(); bindTextures(gl, [[gl.TEXTURE_2D, src.tex], [gl.TEXTURE_2D, front.tex]]);
        down.use().set({ uTex: 0, uAdd: 1, uFirst: i ? 0 : 1, uStep: [1 / src.w, 1 / src.h] }); draw();
      });
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      for (let i = chain.length - 1; i > 1; i--) {
        chain[i - 1].bind(); bindTextures(gl, [[gl.TEXTURE_2D, chain[i].tex]]);
        up.use().set({ uTex: 0, uStep: [1 / chain[i].w, 1 / chain[i].h], uMix: bloomMix[i] }); draw();
      }
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
      bindTextures(gl, [[gl.TEXTURE_2D, light.tex], [gl.TEXTURE_2D, front.tex], [gl.TEXTURE_2D, chain[1].tex]]);
      lens.use().set({ uBack: 0, uFront: 1, uBloom: 2, uAspect: s.aspect, uTime: s.time, uExposure: s.exposure, uHalo: s.halo });
      draw();
    },
  };
}
