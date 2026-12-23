// Nobody. Every person, dog and rubber ring is a handful of soft bones, drawn from above into a small texture that says
// where the light is wanted. The water then has to work out how to put it there.
const Cast = (() => {
  const MAX = 4096, STRIDE = 10;
  const data = new Float32Array(MAX * STRIDE);
  let n = 0, dim = 1;
  // kind 0: flesh, 1: a line of extra light, 2: a line of shade, 3: a hoop of flesh, 4: a hoop of light
  const bone = (ax, ay, ra, bx, by, rb, kind, alpha, s) => { alpha *= dim; if (n < MAX && alpha > .01) { data.set([ax, ay, ra, bx, by, rb, kind, alpha, s, 0], n * STRIDE); n++; } };

  /** Places local points (metres, +x towards the head, +y to the swimmer's left) in the pool. */
  function frame(o) {
    const c = Math.cos(o.rot) * o.s, s = Math.sin(o.rot) * o.s, f = o.flip ? -1 : 1, al = o.a ?? 1;
    const at = p => [o.x + p[0] * c - p[1] * f * s, o.z + p[0] * s + p[1] * f * c];
    return {
      at,
      line: (a, ra, b, rb, kind = 0, k = 1) => { const p = at(a), q = at(b); bone(p[0], p[1], ra * o.s, q[0], q[1], rb * o.s, kind, al * k, o.s); },
      hoop: (a, R, r, kind = 3, k = 1) => { const p = at(a); bone(p[0], p[1], R * o.s, p[0], p[1], r * o.s, kind, al * k, o.s); },
    };
  }

  const polar = (o, a, l) => [o[0] + Math.cos(a) * l, o[1] + Math.sin(a) * l];
  /** A limb of two segments given by angles. a: from straight ahead for arms, from straight back for legs; outward is positive. */
  const arm = (side, a, bend = 0, f1 = 1, f2 = 1) => { const S = [.25, .165 * side], e = polar(S, a * side, .29 * f1), h = polar(e, (a + bend) * side, .33 * f2); return { S, e, h, k: 1 }; };
  const leg = (side, a, bend = 0, f1 = 1, f2 = 1, toe = 1) => {
    const H = [-.25, .075 * side], k = polar(H, Math.PI - a * side, .43 * f1), an = polar(k, Math.PI - (a + bend) * side, .43 * f2), t = polar(an, Math.PI - (a + bend) * side, .2 * toe);
    return { H, k, an, t };
  };

  // ---- strokes. Each returns { arms: [left, right], legs: [left, right], roll, head } for a phase in turns ----
  const fract = x => x - Math.floor(x);
  const Strokes = {
    crawl(p) {
      const arms = [1, -1].map((side, i) => {
        const t = fract(p + i * .5), S = [.25 + .05 * Math.cos((t) * TAU), .165 * side];
        if (t < .55) { // under water, pulling
          const u = smooth(0, 1, t / .55), hx = mix(.86, -.26, u), hy = side * (.15 + .05 * Math.sin(u * Math.PI));
          return { S, e: [mix(.54, .02, u), side * (.17 + .15 * Math.sin(u * Math.PI))], h: [hx, hy], k: 1, wet: u < .2 };
        }
        const u = smooth(0, 1, (t - .55) / .45), hx = mix(-.26, .86, u); // over the top
        return { S, e: [mix(.02, .54, u), side * (.2 + .22 * Math.sin(u * Math.PI))], h: [hx, side * (.18 + .16 * Math.sin(u * Math.PI))], k: mix(1, .22, Math.sin(u * Math.PI)) };
      });
      const legs = [1, -1].map((side, i) => { const w = Math.sin((p * 3 + i * .5) * TAU); return leg(side, .05 + .03 * w, -.03 + .05 * w, 1 - .04 * w * w, 1 - .1 * Math.max(0, w), .8 + .35 * w); });
      return { arms, legs, roll: Math.sin(p * TAU), head: .5 * Math.max(0, Math.sin((p + .1) * TAU)) };
    },
    back(p) {
      const arms = [1, -1].map((side, i) => {
        const t = fract(p + i * .5), up = t < .5, u = smooth(0, 1, t * 2 % 1), a = up ? mix(Math.PI * .97, .08, u) : mix(.08, Math.PI * .97, u);
        return { ...arm(side, a, up ? 0 : -.35 * Math.sin(u * Math.PI), up ? 1 - .3 * Math.sin(u * Math.PI) : 1, up ? 1 - .3 * Math.sin(u * Math.PI) : 1), k: up ? 1 - .7 * Math.sin(u * Math.PI) : 1 };
      });
      const legs = [1, -1].map((side, i) => { const w = Math.sin((p * 3 + i * .5) * TAU); return leg(side, .05, .02 * w, 1, 1 - .08 * Math.max(0, w), .8 + .3 * w); });
      return { arms, legs, roll: .5 * Math.sin(p * TAU), head: 0 };
    },
    breast(p) {
      const t = fract(p);
      const key = (k) => { for (let i = 1; i < k.length; i++) if (t <= k[i][0]) { const u = smooth(k[i - 1][0], k[i][0], t); return k[i][1].map((v, j) => mix(k[i - 1][1][j], v, u)); } return k[k.length - 1][1]; };
      const [a, b, f] = key([[0, [.04, 0, 1]], [.3, [.04, 0, 1]], [.5, [.95, .1, 1]], [.64, [1.35, -1.9, .85]], [.74, [.75, -1.35, .7]], [.92, [.04, 0, 1]], [1, [.04, 0, 1]]]);
      const [h, k, fl, ft] = key([[0, [.02, 0, 1, 1]], [.58, [.03, .02, 1, 1]], [.76, [.75, -1.5, .75, .8]], [.82, [.85, -.75, .85, 1]], [.9, [.62, -.1, 1, 1]], [1, [.02, 0, 1, 1]]]);
      return { arms: [1, -1].map(s => arm(s, a, b, f, f)), legs: [1, -1].map(s => leg(s, h, k, fl, 1, ft)), roll: 0, head: 0, thrust: smooth(.8, .95, t) * (1 - smooth(.95, 1, t)) };
    },
    fly(p) {
      const t = fract(p), up = t > .5, u = smooth(0, 1, t * 2 % 1), a = up ? mix(2.7, .12, u) : mix(.12, 2.7, u), f = up ? 1 : 1 - .3 * Math.sin(u * Math.PI);
      const w = Math.sin(p * 2 * TAU);
      return { arms: [1, -1].map(s => ({ ...arm(s, a, up ? .1 : -.9 * Math.sin(u * Math.PI), f, f), k: up ? 1 - .7 * Math.sin(u * Math.PI) : 1 })), legs: [1, -1].map(s => leg(s, .03, 0, .97 + .03 * w, .9 + .1 * w, .8 + .4 * w)), roll: 0, head: 0 };
    },
    /** Hanging about in the water. */
    tread(p) {
      const w = Math.sin(p * TAU), v = Math.cos(p * TAU);
      return { arms: [arm(1, 1.3 + .35 * w, -.5 + .4 * v, .9, .9), arm(-1, 1.3 - .35 * w, -.5 - .4 * v, .9, .9)], legs: [leg(1, .35 + .2 * v, -.3 * w, .55, .5, .6), leg(-1, .35 - .2 * v, .3 * w, .55, .5, .6)], roll: 0, head: .2 * w };
    },
    float(p) {
      const w = Math.sin(p * TAU) * .06;
      return { arms: [arm(1, 1.15 + w, .3), arm(-1, 1.25 - w, .45)], legs: [leg(1, .32 + w, -.1), leg(-1, .4 - w, -.3)], roll: 0, head: .15 };
    },
    tuck(p) {
      return { arms: [1, -1].map(s => arm(s, 2.2, -.9, .7, .75)), legs: [1, -1].map(s => leg(s, .55, -2.9 * 1, .45, .42, .4)), roll: 0, head: 0 };
    },
    /** Every synchronised figure is one of these: how far the arms and legs are open, and whether they bend. */
    show(armA, armB, legA, legB, toe = 1) { return { arms: [1, -1].map(s => arm(s, armA, armB)), legs: [1, -1].map(s => leg(s, legA, legB, 1, 1, toe)), roll: 0, head: 0 }; },
  };
  const blend = (A, B, t) => {
    if (t <= 0) return A; if (t >= 1) return B;
    const m = (a, b) => a.map((v, i) => mix(v, b[i], t));
    return { arms: [0, 1].map(i => ({ S: m(A.arms[i].S, B.arms[i].S), e: m(A.arms[i].e, B.arms[i].e), h: m(A.arms[i].h, B.arms[i].h), k: mix(A.arms[i].k, B.arms[i].k, t) })),
      legs: [0, 1].map(i => ({ H: m(A.legs[i].H, B.legs[i].H), k: m(A.legs[i].k, B.legs[i].k), an: m(A.legs[i].an, B.legs[i].an), t: m(A.legs[i].t, B.legs[i].t) })), roll: mix(A.roll, B.roll, t), head: mix(A.head, B.head, t) };
  };

  /** o: x, z, rot, s (scale), a (presence), build: { hip, waist, chest, head, limb }, hat: 'cap' | 'petals' | 'hair' | '' */
  function person(o, pose) {
    const F = frame(o), b = { hip: .118, waist: .088, chest: .125, head: .1, limb: 1, ...o.build }, L = b.limb, w = 1 - .16 * Math.abs(pose.roll);
    const y = p => [p[0], p[1] * w];
    F.line([.2, .02 * pose.roll], b.chest * w, [0, 0], b.waist * w);
    F.line([0, 0], b.waist * w, [-.2, 0], b.hip * w);
    F.line(y(pose.arms[0].S), .058 * L, y(pose.arms[1].S), .058 * L);
    F.line([-.21, .055 * w], b.hip * .78, [-.21, -.055 * w], b.hip * .78);
    F.line([.28, 0], .05, [.4, 0], .046);
    const hy = .03 * pose.head;
    F.line([.445, hy], b.head * .92, [.5, hy], b.head * .96);
    for (const A of pose.arms) {
      F.line(y(A.S), .052 * L, A.e, .04 * L); F.line(A.e, .039 * L, A.h, .027 * L, 0, A.k); F.line(polar(A.h, 0, 0), .034 * L, [A.h[0] + (A.h[0] - A.e[0]) * .22, A.h[1] + (A.h[1] - A.e[1]) * .22], .022 * L, 0, A.k);
    }
    for (const G of pose.legs) { F.line(y(G.H), .086 * L, G.k, .054 * L); F.line(G.k, .054 * L, G.an, .031 * L); F.line(G.an, .034 * L, G.t, .017 * L); }
    const h = [.48, hy];
    if (o.hat === 'petals') {
      for (let i = 0; i < 9; i++) { const c = polar(h, i / 9 * TAU + (o.spin || 0), b.head * 1.05); F.line(c, .042, c, .042); F.line(polar(h, i / 9 * TAU + (o.spin || 0), .045), .008, polar(h, i / 9 * TAU + (o.spin || 0), .125), .012, 1); }
    } else if (o.hat === 'cap') { F.line([h[0] - .1, h[1]], .009, [h[0] + .1, h[1]], .009, 1); }
    else if (o.hat === 'hair') for (let i = 0; i < 5; i++) { const q = (i - 2) * .3, sw = .05 * Math.sin((o.t || 0) * 2.3 + i); F.line(polar(h, Math.PI + q, .07), .04, [h[0] - .24 - .05 * Math.cos(q * 2), h[1] + q * .16 + sw], .014); }
    if (o.suit) { F.line([.17, .1 * w], .013, [-.13, .112 * w], .013, 2); F.line([.17, -.1 * w], .013, [-.13, -.112 * w], .013, 2); F.line([.12, -.1], .013, [.12, .1], .013, 2); F.line([-.24, -.09], .012, [-.24, .09], .012, 2); }
  }

  /** It is not doing a stroke with a name. */
  function dog(o, p) {
    const F = frame(o), w = Math.sin(p * TAU), wag = Math.sin(p * TAU * 2.2) * .5;
    F.line([.2, 0], .105, [-.2, .015 * w], .095); F.line([.2, 0], .08, [.4, .02 * w], .065);
    F.line([.42, .02 * w], .075, [.46, .02 * w], .066); F.line([.5, .02 * w], .045, [.6, .02 * w], .036);
    for (const s of [1, -1]) {
      F.line([.4, .05 * s], .034, [.36 + .02 * w, .135 * s], .022);
      const a = Math.sin((p + (s > 0 ? 0 : .5)) * TAU);
      F.line([.18, .08 * s], .04, [.24 + .1 * a, .15 * s], .03); F.line([.24 + .1 * a, .15 * s], .03, [.33 + .16 * a, .145 * s], .034);
      F.line([-.2, .07 * s], .05, [-.28 - .08 * a, .13 * s], .034); F.line([-.28 - .08 * a, .13 * s], .03, [-.38 - .1 * a, .12 * s], .03);
    }
    F.line([-.28, 0], .035, polar([-.28, 0], Math.PI + wag * .6, .17), .026); F.line(polar([-.28, 0], Math.PI + wag * .6, .17), .026, polar(polar([-.28, 0], Math.PI + wag * .6, .17), Math.PI + wag * 1.4, .15), .012);
  }
  function ring(o, R, r) { const F = frame(o); F.hoop([0, 0], R, r); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; F.line(polar([0, 0], a, R - r * .8), .014, polar([0, 0], a, R + r * .8), .014, 2); } }
  function ball(o, R) { const F = frame(o); F.line([0, 0], R, [0, 0], R); for (let i = 0; i < 6; i++) F.line([0, 0], .012, polar([0, 0], i / 6 * TAU, R), .012, 2); }

  // ---- drawing ----
  const BONES = program(GLSL_FIELD + `
    layout(location=0) in vec3 aA; layout(location=1) in vec3 aB; layout(location=2) in vec4 aK;
    flat out vec3 vA, vB; flat out vec4 vK; out vec2 vP;
    void main(){
      vA = aA; vB = aB; vK = aK;
      float m = (aK.x > 2.5 ? aA.z + aB.z : max(aA.z, aB.z)) + .13*aK.z;
      vec2 d = aB.xy - aA.xy; float l = length(d); d = l > 1e-4 ? d/l : vec2(1, 0);
      vec2 c = vec2(gl_VertexID & 1, gl_VertexID >> 1);
      vP = mix(aA.xy, aB.xy, c.x) + d*(c.x*2.-1.)*m + vec2(-d.y, d.x)*(c.y*2.-1.)*m;
      gl_Position = vec4(vP/POOL*2. - 1., 0., 1.);
    }`, `
    flat in vec3 vA, vB; flat in vec4 vK; in vec2 vP; out vec4 o;
    float cone(vec2 p, vec2 a, vec2 b, float r1, float r2){
      vec2 ba = b - a; float l2 = dot(ba, ba), rr = r1 - r2; p -= a;
      if (l2 <= rr*rr + 1e-9) return length(p) - max(r1, r2);
      float a2 = l2 - rr*rr, il = 1./l2, y = dot(p, ba), z = y - l2; vec2 q = p*l2 - ba*y; float x2 = dot(q, q), y2 = y*y*l2, z2 = z*z*l2, k = sign(rr)*rr*rr*x2;
      if (sign(z)*a2*z2 > k) return sqrt(x2 + z2)*il - r2;
      if (sign(y)*a2*y2 < k) return sqrt(x2 + y2)*il - r1;
      return (sqrt(x2*a2*il) + y*rr)*il - r1;
    }
    void main(){
      bool hoop = vK.x > 2.5;
      float d = hoop ? abs(length(vP - vA.xy) - vA.z) - vB.z : cone(vP, vA.xy, vB.xy, vA.z, vB.z);
      float s = vK.z;
      if (vK.x < .5 || vK.x == 3.) o = vec4(vK.y * max(exp(min(-d/(.020*s), 9.)) - .0025, 0.), 0., 0., 0.);
      else { float v = vK.y * (1. - smoothstep(-.012*s, .028*s, d)); o = vK.x == 2. ? vec4(0., 0., v, 0.) : vec4(0., v, 0., 0.); }
    }`, 'bones');
  // What the floor should look like: bright skin with a brighter edge, dimmer water close by to pay for it.
  const PAINT = program(null, `
    uniform sampler2D uBones, uWords; uniform vec2 uTexel; uniform float uWord, uFill, uEdge, uBase; out vec4 o;
    void main(){
      vec2 uv = gl_FragCoord.xy * uTexel; vec4 b = textureLod(uBones, uv, 0.);
      float L = log(max(b.x, 1e-4)), in_ = smoothstep(-.9, .9, L), edge = exp(-pow((L - .7)/1.15, 2.));
      float body = uFill*in_*(.82 + .18*smoothstep(1., 5., L)) + uEdge*edge + b.y*uFill*1.6;
      body *= 1. - .62*sat(b.z)*in_;
      float w = textureLod(uWords, uv, 0.).r * uWord;
      o = vec4(uBase + body + w*uFill*1.7, sat(in_ + w), 0., 1.);
    }`, 'paint');
  const LEVEL = program(null, `
    uniform sampler2D uRaw; uniform vec2 uTexel; uniform float uLocal; out vec4 o;
    void main(){
      vec2 uv = gl_FragCoord.xy * uTexel, r = textureLod(uRaw, uv, 0.).xy;
      vec2 near = vec2(0.); vec2 h = vec2(.5, 1.) / 24.;
      for (int i = 0; i < 9; i++) { vec2 k = vec2(i%3 - 1, i/3 - 1); near += textureLod(uRaw, uv + h*k, 5.).xy * (2. - abs(k.x))*(2. - abs(k.y))/16.; }
      float all = textureLod(uRaw, vec2(.5), 12.).x;
      o = vec4(r.x / mix(all, near.x, uLocal), r.y, near.y, 1.); // z: how close anybody is
    }`, 'level');

  let bones, raw, mu, vao, buf, words, wordCanvas;
  return {
    Strokes, person, dog, ring, ball, frame, blend, arm, leg, polar,
    init(w) {
      bones = target(w, w / 2, 'rgba16f', { linear: true }); raw = target(w, w / 2, 'rgba16f', { linear: true, mips: true }); mu = target(w, w / 2, 'rgba16f', { linear: true, mips: true });
      buf = gl.createBuffer(); vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      [[0, 3, 0], [1, 3, 12], [2, 4, 24]].forEach(([l, c, off]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, STRIDE * 4, off); gl.vertexAttribDivisor(l, 1); });
      gl.bindVertexArray(null);
      wordCanvas = document.createElement('canvas'); wordCanvas.width = 1024; wordCanvas.height = 512;
      words = texture(1024, 512, 'rgba8', { linear: true, mips: true });
    },
    /** 0 hides everybody, for when the light is busy spelling something. */
    set dim(v) { dim = v; },
    /** Sets the words the light can spell. lines: strings; upright: true turns them for a tall screen; mid: where the centre is, in metres off the middle. */
    write(lines, font, size, upright, mid = [0, 0]) {
      const g = wordCanvas.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512);
      g.translate(512 + mid[0] * 51.2, 256 + mid[1] * 51.2); if (upright) g.rotate(Math.PI / 2);
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const W = upright ? 420 : 900; let px = size; g.font = `${px}px ${font}`;
      const widest = Math.max(...lines.map(l => g.measureText(l).width)); px = Math.min(px, px * W / widest); g.font = `${px}px ${font}`;
      lines.forEach((l, i) => g.fillText(l, 0, (i - (lines.length - 1) / 2) * px * .98 + px * .04));
      gl.bindTexture(gl.TEXTURE_2D, words); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, wordCanvas); gl.generateMipmap(gl.TEXTURE_2D);
    },
    clear() { n = 0; }, get count() { return n; },
    /** Returns the texture of wanted light. */
    paint(o) {
      into(bones); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      if (n) {
        gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, n * STRIDE);
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use(BONES); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND);
      }
      const texel = [1 / raw.w, 1 / raw.h];
      pass(raw, PAINT, { uBones: bones, uWords: words, uTexel: texel, uWord: 0, uFill: 3.2, uEdge: 3.6, uBase: .5, ...o }); mips(raw);
      pass(mu, LEVEL, { uRaw: raw, uTexel: texel, uLocal: .8, ...o }); mips(mu);
      return mu;
    },
  };
})();
