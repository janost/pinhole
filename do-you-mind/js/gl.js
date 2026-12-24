// Drawing parts: a little WebGL2 plumbing and the shaders.
// Three pictures are built up and laid over each other: the threads (every cell, resting), the skin (the fly's glassy outside) and
// the glow (only what is firing now, plus the light). Threads and skin are averaged over many frames, each one a hair's breadth off
// the last, which is what makes them fine; the glow is drawn new every frame.
// Everything is in the fly's own frame, in micrometres: x to his left, y up, z the way he faces, zero in his neck.
const GL = {};
GL.program = (gl, vs, fs, name) => {
  const p = gl.createProgram(), s = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => { const x = gl.createShader(type); gl.shaderSource(x, src.trim()); gl.compileShader(x); gl.attachShader(p, x); return x; });
  gl.linkProgram(p);
  p.check = () => { if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(name + ': ' + s.map(x => gl.getShaderInfoLog(x)).join(' ') + gl.getProgramInfoLog(p)); };
  p.u = new Proxy({}, { get: (c, n) => (n in c ? c[n] : (c[n] = gl.getUniformLocation(p, n))) });
  return p;
};
GL.tex = (gl, w, h, format, type, internal, filter) => {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter || gl.NEAREST], [gl.TEXTURE_MAG_FILTER, filter || gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
};
GL.fbo = (gl, colour, depth) => {
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, colour, 0);
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  return f;
};

const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;
// Where a point of the nervous system is. The brain goes with the head when he turns it; the neck gives.
const THREAD = HEAD + `
layout(location = 0) in uvec4 aPos; layout(location = 1) in uint aCell;
uniform mat4 uVP, uFrame; uniform vec3 uOrigin, uNeck, uNod, uEye; uniform float uScale; uniform sampler2D uCells;
vec3 turn(vec3 q, vec3 r) { float a = length(r); if (a < 1e-4) return q; vec3 k = r / a; return q * cos(a) + cross(k, q) * sin(a) + k * dot(k, q) * (1.0 - cos(a)); }
int cell() { return int(aCell & 262143u); }
vec4 look() { return texelFetch(uCells, ivec2(cell() & 511, cell() >> 9), 0); }
float along() { return float(aPos.w) * 0.5; }
vec3 place(out vec3 r) { vec3 p = (uFrame * vec4(uOrigin + vec3(aPos.xyz) / uScale, 1.0)).xyz; r = uNod * smoothstep(-90.0, 30.0, p.z - uNeck.z); return uNeck + turn(p - uNeck, r); }
`;

// --- the threads, resting --------------------------------------------------------------------------
GL.threadVS = THREAD + `
uniform vec3 uLamp, uToward; uniform float uGlow, uLampOn;
out vec3 vCol; out float vAlong;
void main() {
  vec3 r, p = place(r); gl_Position = uVP * vec4(p, 1.0); vAlong = along();
  vec2 o = vec2(float(aCell >> 18u & 127u), float(aCell >> 25u)) / 63.5 - 1.0;
  vec3 t = turn(mat3(uFrame) * normalize(vec3(o, max(0.0, 1.0 - abs(o.x) - abs(o.y))) + 1e-5), r);
  vec4 c = look(); vec3 base = c.rgb * c.rgb * (1.0 + 1.5 * smoothstep(20.0, -140.0, p.z - uNeck.z));   // the cord is thin and lies deep, so it is given more light
  vec3 V = normalize(uEye - p), toLamp = uLamp - p; float d2 = dot(toLamp, toLamp); vec3 L = toLamp * inversesqrt(d2), K = normalize(vec3(0.35, 0.9, 0.25));
  // a thread is lit across its width, not along it, and shines like hair does
  float tk = dot(t, K), tl = dot(t, L), tv = dot(t, V);
  float key = sqrt(max(0.0, 1.0 - tk * tk)), lamp = sqrt(max(0.0, 1.0 - tl * tl)) * uLampOn * 26000.0 / (d2 + 16000.0);
  float shine = pow(max(0.0, key * sqrt(max(0.0, 1.0 - tv * tv)) - tk * tv), 24.0);
  float near = clamp(exp(dot(p, uToward) / 330.0), 0.22, 2.0);          // nearer is brighter
  vec3 solid = base * (0.10 + 0.46 * key * key) + vec3(0.8, 0.85, 1.0) * shine * 0.12 + (base * 0.75 + 0.2) * vec3(1.0, 0.86, 0.66) * lamp * 0.9;
  vec3 glow = base * uGlow * (0.6 + 1.6 * lamp);
  vCol = (uGlow > 0.0 ? glow : solid) * mix(vec3(0.62, 0.7, 1.0), vec3(1.0), clamp(near, 0.0, 1.0)) * near;
}`;
GL.threadFS = HEAD + `
in vec3 vCol; in float vAlong; uniform float uGrown; out vec4 o;
void main() { if (vAlong > uGrown) discard; o = vec4(vCol + vec3(0.9, 0.75, 0.5) * exp((vAlong - uGrown) / 26.0) * step(uGrown, 9000.0), 1.0); }`;

// --- what is firing: a bright front that runs out along the wire from the cell body, and what it leaves behind ----------------------
GL.fireVS = THREAD + `
uniform sampler2D uState; uniform float uNow, uGain; uniform vec3 uToward; out vec4 vCol; out vec2 vWave;
void main() {
  vec3 r, p = place(r); gl_Position = uVP * vec4(p, 1.0);
  vec4 s = texelFetch(uState, ivec2(cell() & 511, cell() >> 9), 0), c = look();
  vWave = vec2(along(), uNow - s.r); vCol = vec4(c.rgb * c.rgb * 1.25 + 0.03, uGain * s.g * clamp(exp(dot(p, uToward) / 600.0), 0.4, 1.6));
}`;
GL.fireFS = HEAD + `
in vec4 vCol; in vec2 vWave; uniform float uSpeed; out vec4 o;
void main() {
  float x = vWave.y * uSpeed - vWave.x;                                 // how far the front has gone past this point
  float front = x > 0.0 ? exp(-x / 55.0) : exp(x / 5.0), after = x > 0.0 ? exp(-vWave.y / 16.0) : 0.0;
  o = vec4((vCol.rgb * (0.075 * after + 0.95 * front) + vec3(1.0, 0.93, 0.8) * front * front * 0.5) * vCol.a, 1.0);
}`;

// --- one cell picked out, and the cells it reaches ---------------------------------------------------------------------------------
GL.pickVS = THREAD + `
uniform vec2 uShift; uniform vec3 uTint; uniform float uMix; out vec3 vCol; out float vAlong;
void main() { vec3 r, p = place(r); gl_Position = uVP * vec4(p, 1.0); gl_Position.xy += uShift * gl_Position.w; vec4 c = look(); vCol = mix(c.rgb * c.rgb * 1.3 + 0.06, uTint, uMix); vAlong = along(); }`;
GL.pickFS = HEAD + `
in vec3 vCol; in float vAlong; uniform float uLevel, uReach; out vec4 o;
void main() { float x = uReach - vAlong; if (x < 0.0) discard; o = vec4((vCol + vec3(1.0, 0.95, 0.85) * exp(-x / 45.0)) * uLevel, 1.0); }`;

// --- his outside -------------------------------------------------------------------------------------------------------------------
GL.skinVS = HEAD + `
layout(location = 0) in vec3 aPos; layout(location = 1) in vec2 aOct; layout(location = 2) in uvec2 aId;
uniform mat4 uVP; uniform float uSize; uniform vec4 uPart[201];
out vec3 vP, vN, vQ; flat out uint vMat, vPart;
void main() {
  int b = int(aId.x) * 3; vec4 q = vec4((aPos * 2.0 - 1.0) * uSize, 1.0);
  vec3 n = vec3(aOct, 1.0 - abs(aOct.x) - abs(aOct.y)); if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x < 0.0 ? -1.0 : 1.0, n.y < 0.0 ? -1.0 : 1.0);
  vP = vec3(dot(uPart[b], q), dot(uPart[b + 1], q), dot(uPart[b + 2], q));
  vN = vec3(dot(uPart[b].xyz, n), dot(uPart[b + 1].xyz, n), dot(uPart[b + 2].xyz, n)); vQ = q.xyz; vMat = aId.y; vPart = aId.x;
  gl_Position = uVP * vec4(vP, 1.0);
}`;
GL.skinFS = HEAD + `
in vec3 vP, vN, vQ; flat in uint vMat, vPart; uniform vec3 uEye, uLamp; uniform vec4 uBrain, uCord; uniform vec2 uTail; uniform float uBack, uLampOn, uSeen, uRise; out vec4 o;
void main() {
  vec3 V = normalize(uEye - vP), N = normalize(vN), D = uLamp - vP; float d2 = dot(D, D); vec3 L = D * inversesqrt(d2);
  float nv = dot(N, V); if (nv < 0.0) { N = -N; nv = -nv; }
  float edge = 1.0 - nv, rim = edge * edge * sqrt(edge), lamp = uLampOn * 90000.0 / (d2 + 60000.0), wrap = 0.5 + 0.5 * dot(N, L);
  vec3 H = normalize(L + V);
  float cool = 0.12 + 0.88 * smoothstep(-0.1, 1.0, dot(N, normalize(vec3(-0.85, 0.42, -0.25)))), warm = smoothstep(0.0, 1.0, dot(N, normalize(vec3(0.75, 0.45, -0.45)))), top = 0.5 + 0.5 * N.y;
  vec3 sky = vec3(0.24, 0.46, 1.0) * cool + vec3(1.0, 0.50, 0.20) * warm, torch = vec3(1.0, 0.82, 0.58) * lamp;
  float gloss = pow(max(0.0, dot(N, H)), 60.0), window = pow(max(0.0, dot(N, normalize(normalize(vec3(-0.35, 0.9, 0.35)) + V))), 70.0);
  // his own firing lights the shell from inside, like a lamp behind paper
  vec3 inner = vec3(1.0, 0.50, 0.20) * uBrain.w * exp(-distance(vP, uBrain.xyz) / 210.0) + vec3(0.16, 0.85, 0.85) * uCord.w * exp(-distance(vP, uCord.xyz) / 230.0);
  vec3 c; float a;
  if (vMat < 2u) {                                                      // amber glass, banded on the tail
    vec3 amber = vMat == 0u ? vec3(0.62, 0.27, 0.07) : vec3(0.60, 0.42, 0.20); float band = 0.0;
    if (float(vPart) >= uTail.x && float(vPart) <= uTail.y && vMat == 0u) band = smoothstep(0.010, 0.022, vQ.y);
    float clear = float(vPart) < 2.0 ? 0.35 : 1.0;                      // the chest and the head are the clearest, because of what is in them
    c = amber * ((0.030 + 0.055 * top) * clear + 0.26 * rim) * (1.0 - 0.75 * band) + sky * (0.022 + 1.15 * rim) + amber * torch * wrap * wrap * 0.50 * (1.0 - 0.6 * band) + torch * gloss * 0.9 + vec3(0.62, 0.78, 1.0) * window * 0.42 * clear + inner * (0.10 + 0.75 * rim + 0.26 * edge);
    a = 0.05 * clear + 0.60 * rim + 0.42 * band * (1.0 - rim);
  } else if (vMat == 2u) {                                              // bristles
    c = vec3(0.030, 0.016, 0.010) + sky * (0.05 + 0.50 * rim) + torch * (0.10 * wrap + 0.9 * gloss) + inner * 0.30; a = 0.86;
  } else if (vMat == 3u) {                                              // the eyes: every facet looks its own way, and the ones that face the light catch it
    float faces = dot(N, L), hit = smoothstep(0.78, 0.985, faces) * uLampOn, spot = smoothstep(0.93, 0.995, faces) * uLampOn;
    c = vec3(0.50, 0.022, 0.012) * (0.14 + 0.30 * top + 0.7 * rim) + sky * vec3(1.0, 0.40, 0.42) * (0.03 + 0.60 * rim) + vec3(1.0, 0.42, 0.24) * window * 0.8 + inner * vec3(1.0, 0.25, 0.12) * 0.22
      + vec3(1.0, 0.20, 0.05) * hit * (0.45 + 0.65 * uSeen) + vec3(1.0, 0.80, 0.5) * spot * (0.6 + 0.8 * uSeen);
    a = 0.40 + 0.42 * rim;
  } else if (vMat == 4u) {                                              // the veins of the wings
    c = vec3(0.30, 0.16, 0.07) * (0.45 + 0.55 * top) + sky * (0.16 + 0.3 * rim) + torch * (0.30 + 0.6 * gloss); a = 0.72;
  } else {                                                              // the wing itself: a film that thins towards the tip and the back edge, so it colours the light in bands
    float out_ = abs(vQ.y) / 0.262, across = abs(vQ.z) / 0.07, pleat = sin(vQ.z * 420.0 + 2.0 * sin(vQ.y * 60.0));
    float film = 13.0 * (1.0 - 0.72 * out_) * (1.0 - 0.45 * across * across) * (0.72 + 0.28 * nv) + 0.35 * pleat;
    vec3 hue = 0.5 + 0.5 * cos(film + vec3(0.0, 1.9, 4.0)); hue = mix(vec3(dot(hue, vec3(0.33))), hue, 0.62) * vec3(1.05, 0.80, 1.12);
    c = hue * (0.045 + 0.20 * rim + 0.13 * cool + 0.16 * warm) + (0.25 + hue) * torch * (0.12 + 1.2 * gloss) + vec3(0.7, 0.85, 1.0) * window * 0.25; a = 0.05 + 0.16 * rim;
  }
  c *= uRise; a *= uRise;
  o = uBack > 0.0 ? vec4(c * (0.06 + 0.7 * rim) * uBack, 0.0) : vec4(c, a);
}`;

// --- the light he sees ---------------------------------------------------------------------------------------------------------------
GL.lampVS = HEAD + `
uniform mat4 uVP; uniform vec3 uAt; uniform float uSize; uniform vec2 uAspect; out vec2 vQ;
void main() { vec2 q = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); vQ = q; vec4 c = uVP * vec4(uAt, 1.0); gl_Position = vec4(c.xy / c.w + q * uSize * uAspect, 0.0, 1.0); }`;
GL.lampFS = HEAD + `
in vec2 vQ; uniform float uOn; out vec4 o;
void main() { float r = length(vQ); if (r > 1.0) discard; float e = 1.0 - r; o = vec4((vec3(1.0, 0.95, 0.84) * exp(-r * r * 420.0) * 3.4 + vec3(1.0, 0.70, 0.40) * (exp(-r * 13.0) * 0.55 + exp(-r * 4.5) * 0.085 * e)) * uOn, 1.0); }`;

// --- dust in the air, there to be lit ---------------------------------------------------------------------------------------------------
GL.dustVS = HEAD + `
uniform mat4 uVP; uniform vec3 uLamp, uEye; uniform float uTime, uOn, uPx; out float vA;
float h(float n) { return fract(sin(n * 91.3458) * 47453.5453); }
void main() {
  float n = float(gl_VertexID); vec3 p = (vec3(h(n), h(n + 400.0), h(n + 800.0)) - 0.5) * vec3(5200.0, 3200.0, 4200.0);
  p += vec3(sin(uTime * 0.11 + n), sin(uTime * 0.07 + n * 2.0), cos(uTime * 0.09 + n * 3.0)) * 160.0; p.y = mod(p.y - uTime * 9.0 + 1600.0, 3200.0) - 1600.0;
  gl_Position = uVP * vec4(p, 1.0); vec3 d = p - uLamp; float s = clamp(uPx * (5.0 + 9.0 * h(n + 50.0)) / gl_Position.w, 1.0, 9.0); gl_PointSize = s;
  vA = uOn * (0.05 + 0.95 * 130000.0 / (dot(d, d) + 130000.0)) * (0.3 + 0.7 * h(n + 90.0)) / (0.5 + 0.5 * s) * smoothstep(300.0, 900.0, gl_Position.w);
}`;
GL.dustFS = HEAD + `
in float vA; out vec4 o; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; o = vec4(vec3(1.0, 0.84, 0.62) * vA * 0.55 * smoothstep(1.0, 0.2, r), 1.0); }`;

// --- full-screen passes ----------------------------------------------------------------------------------------------------------------
GL.quadVS = HEAD + `
out vec2 vUV; void main() { vUV = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0); gl_Position = vec4(vUV * 2.0 - 1.0, 0.0, 1.0); }`;
GL.keepFS = HEAD + `
in vec2 vUV; uniform sampler2D uSrc; out vec4 o; void main() { o = min(texture(uSrc, vUV), vec4(60.0)); }`;
GL.brightFS = HEAD + `
in vec2 vUV; uniform sampler2D uSrc; uniform vec2 uStep; out vec4 o;
void main() { vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) c += texture(uSrc, vUV + uStep * (vec2(float(i & 1), float(i >> 1)) * 2.0 - 1.0)).rgb; o = vec4(c * 0.25, 1.0); }`;
GL.blurFS = HEAD + `
in vec2 vUV; uniform sampler2D uSrc; uniform vec2 uStep; out vec4 o;
void main() { vec3 c = texture(uSrc, vUV).rgb * 0.227; c += (texture(uSrc, vUV + uStep * 1.385).rgb + texture(uSrc, vUV - uStep * 1.385).rgb) * 0.316; c += (texture(uSrc, vUV + uStep * 3.231).rgb + texture(uSrc, vUV - uStep * 3.231).rgb) * 0.0703; o = vec4(c, 1.0); }`;
GL.showFS = HEAD + `
in vec2 vUV; uniform sampler2D uThreads, uSkin, uFire, uNear, uWide; uniform vec2 uSize, uMid, uShift; uniform vec3 uEye, uX, uY, uToward, uLamp; uniform vec4 uBall[4], uBrain, uCord; uniform float uQuiet, uTime, uDark, uLampOn, uFloor, uLens; out vec4 o;
vec3 film(vec3 c, float k) { float m = max(c.r, max(c.g, c.b)) + 1e-5; return c * (1.0 - exp(-m * k)) / m; }     // rolls off without losing the hue
float shade(vec3 p, vec3 to, vec4 b) {                                  // how much of the light a ball in the way lets past, with a soft edge
  float l = length(to); vec3 d = to / l, q = p - b.xyz; float t = -dot(q, d); if (t < 0.0 || t > l) return 1.0;
  float miss = sqrt(max(0.0, dot(q, q) - t * t)); return smoothstep(0.55, 1.35, miss / b.w);
}
void main() {
  vec2 q = (vUV - uMid) * vec2(uSize.x / uSize.y, 1.0), n = (vUV * 2.0 - 1.0 - uShift) * vec2(uSize.x / uSize.y, 1.0) / uLens; float r = length(q * vec2(0.80, 1.0));
  vec3 c = mix(vec3(0.030, 0.036, 0.074), vec3(0.006, 0.007, 0.014), smoothstep(0.0, 0.85, r));
  vec3 ray = normalize(uX * n.x + uY * n.y - uToward); float t = (uFloor - uEye.y) / ray.y;
  if (ray.y < 0.0 && t > 0.0) {                                         // what he stands on, seen only where something lights it
    vec3 p = uEye + ray * t, d = uLamp - p; float d2 = dot(d, d), fade = exp(-dot(p.xz, p.xz) / 5.2e6), open = 1.0; for (int i = 0; i < 4; i++) open *= shade(p, d, uBall[i]);
    float graze = max(0.0, d.y) / sqrt(d2), under = 1.0; for (int i = 0; i < 4; i++) { vec3 e = uBall[i].xyz - p; under *= max(0.0, 1.0 - 0.75 * uBall[i].w * uBall[i].w / dot(e, e)); }
    float grain = 0.86 + 0.28 * fract(sin(dot(floor(p.xz * 0.12), vec2(41.3, 289.1))) * 4758.5453);
    c += fade * grain * (vec3(1.0, 0.76, 0.50) * uLampOn * 0.34 * graze * open * 700000.0 / (d2 + 500000.0) + vec3(0.040, 0.050, 0.090) * under
       + vec3(1.0, 0.48, 0.18) * uBrain.w * 0.10 * 90000.0 / (dot(p - uBrain.xyz, p - uBrain.xyz) + 90000.0) + vec3(0.15, 0.8, 0.8) * uCord.w * 0.05 * 90000.0 / (dot(p - uCord.xyz, p - uCord.xyz) + 90000.0));
  }
  c *= uDark * mix(0.45, 1.0, uQuiet);
  vec4 s = texture(uSkin, vUV);
  c += film(texture(uThreads, vUV).rgb, 1.25) * uQuiet;
  c = c * (1.0 - s.a) + film(s.rgb, 1.35) * mix(0.45, 1.0, uQuiet);
  vec3 f = film(texture(uFire, vUV).rgb, 1.15) + film(texture(uNear, vUV).rgb, 1.1) * 0.42 + film(texture(uWide, vUV).rgb, 1.0) * 0.36;
  c = 1.0 - (1.0 - clamp(c, 0.0, 1.0)) * (1.0 - clamp(f, 0.0, 1.0));
  c += (fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0 * 1.6;
  o = vec4(c, 1.0);
}`;
