// A sky combed out of roving: every strand takes its own colour from the evening, and the clouds are fleece.
import { program } from './gl.js';
import { LIGHT } from './light.js';

const VS = `uniform mat4 uUnproject; out vec3 vD; void main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; vec4 a = uUnproject * vec4(p, -1., 1.), b = uUnproject * vec4(p, 1., 1.); vD = b.xyz / b.w - a.xyz / a.w; gl_Position = vec4(p, .99999, 1.); }`;
const FS = `
in vec3 vD; out vec4 o; ${LIGHT} uniform sampler2D uRoving, uFelt; uniform vec3 uTop, uMid, uLow, uCloud; uniform vec4 uSkyish; uniform vec3 uFlash, uTail; uniform vec4 uRock; uniform float uTime;
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + 1.), f.x), f.y); }
float fbm(vec2 p){ return n2(p) * .5 + n2(p * 2.1 + 3.7) * .27 + n2(p * 4.3 + 9.1) * .15 + n2(p * 9.1) * .08; }
void main(){
  vec3 d = normalize(vD); float up = d.y; vec2 s = vec2(atan(d.x, -d.z), up); vec2 warp = vec2(0, .05 * sin(s.x * 3. + 1.) + .03 * sin(s.x * 7. + up * 5.) + .09 * (n2(s * vec2(2.2, 4.)) - .5));
  vec2 q = s + warp; vec4 a = texture(uRoving, q * vec2(.42, 1.05)), b = texture(uRoving, q * vec2(.95, 2.6) + .41);
  // The sun is a disc of its own wool, wound round and round; combed rays come out of it.
  float sun = acos(clamp(dot(d, uSun), -1., 1.)); vec3 sx = normalize(cross(vec3(0, 1, 0), uSun)), sy = cross(uSun, sx); vec2 sp = vec2(dot(d, sx), dot(d, sy)); float around = atan(sp.y, sp.x); vec4 ray = texture(uRoving, vec2(sun * .9 - .2, around * .477465 + sin(sun * 9.) * .012));
  float h = up + (a.a - .5) * .1 + (b.a - .5) * .06; vec3 c = mix(uLow, uMid, smoothstep(-.02, .2, h)); c = mix(c, uTop, smoothstep(.12, .62, h)); float halo = exp(-sun * 5.) + .35 * exp(-sun * 1.7); c = mix(c, uFogGlow * 1.6 + uLow, clamp(halo * (.35 + .9 * ray.a), 0., .85));
  float shade = .34 + 1.05 * mix(a.b, b.b, .5); shade = mix(shade, .6 + .7 * ray.b, smoothstep(.6, .1, sun) * .7);
  // Fleece: a field of cloud, torn along the strands.
  vec2 k = vec2(s.x * 1.5 + uTime * .0025, up * 4.6 - s.x * .25); float puff = fbm(k * 1.6) + .22 * (fbm(k * 5.) - .5) + (a.a - .5) * .16, line = smoothstep(.02, .14, up) * smoothstep(1., .45, up), cover = 1. - uSkyish.x * .62;
  float m = smoothstep(cover - .02, cover + .16, puff + .12 * (b.a - .5)) * line; vec4 curl = texture(uFelt, k * vec2(1.1, .8) + .2 * vec2(n2(k * 3.), n2(k * 3. + 5.))); float lit = fbm(k * 1.6 - vec2(uSun.x, uSun.y) * .3) - fbm(k * 1.6);
  vec3 cl = uCloud * (.72 + .55 * curl.b) * (1. - .55 * clamp(-lit * 3.4 + .1, 0., 1.)) + uFogGlow * exp(-sun * 2.2) * 1.3; c = mix(c * shade, mix(cl, uMid * shade, .12), m * .94);
  if (uSkyish.y > 0.) { vec2 g = s * vec2(26., 30.), i = floor(g), f = fract(g) - .5 - (vec2(hash2(i), hash2(i + 9.)) - .5) * .7; float r = hash2(i + 31.); vec2 x = abs(f); float knot = smoothstep(.05, .02, min(max(x.x * 3., x.y), max(x.x, x.y * 3.))) * step(.72, r); c += uSkyish.y * knot * vec3(.9, .9, .75) * smoothstep(.05, .3, up) * (1. - m) * (.5 + .5 * sin(uTime * (1. + r) + r * 50.)); }
  float edge = uSkyish.z + (texture(uFelt, sp * 5.).b - .5) * .014 + (ray.a - .5) * .008, disc = smoothstep(edge + .004, edge - .004, sun); vec4 wound = texture(uRoving, vec2(around * .1592, sun * 3.4 + around * .02)); c = mix(c, uSunCol * (.42 + .32 * wound.b) + .15, disc * (1. - m * .55) * step(.001, uSkyish.z));
  // The rock, with its hair on fire.
  if (uRock.w > 0.) { float near = dot(d, uRock.xyz); if (near > .3) { vec3 rel = d - uRock.xyz * near; float l = dot(rel, uTail), across = length(rel - uTail * l), wide = uRock.w * (1. + max(l, 0.) * 2.6), body = smoothstep(uRock.w * 1.02, uRock.w * .9, length(rel) + (texture(uFelt, rel.xy * 4.).b - .5) * uRock.w * .3); vec4 hair = texture(uRoving, vec2(l * .5 - uTime * .22, across / wide * .16 + l * .05));
    float tail = smoothstep(wide * 1.05, wide * .15, across + (hair.a - .5) * wide * .5) * exp(-max(l, 0.) * 2.4) * smoothstep(-uRock.w, uRock.w * .4, l); c = mix(c, vec3(1.5, .42, .08) * (.05 + 1.3 * hair.b) + vec3(.7, .4, .12) * exp(-l * 9.), tail * .92); c = mix(c, vec3(1.9, 1., .5) * (.35 + texture(uFelt, rel.xy * 6.).b), body); c += vec3(1., .4, .12) * exp(-length(rel) * 7.) * .22; } }
  c += uFlash * (exp(-abs(up) * 2.) + .4);
  // From under the water the sky is only what gets through.
  if (uSea.y > 0. && uEye.y < uSea.x) { float w = max(up, 0.); vec2 r = d.xz / max(up, .05) * 1.3; float shaft = ripple(vec2(around * 2.2, 1.), uSea.w * .4) * exp(-sun * 1.6); vec3 deep = uSeaCol * (1. + .7 * w + .35 * a.b * w); c = mix(deep + uSunCol * .1 * shaft * exp(-(uSea.x - uEye.y) * uSea.z * 1.4), c * vec3(.5, .85, .85) + uSunCol * .08 * ripple(r, uSea.w), smoothstep(.35, .85, up) * exp(-(uSea.x - uEye.y) * uSea.z * 2.)); }
  else { float f = (1. - smoothstep(-.02, .1, up)) * uFog.z; c = mix(c, uFogCol * shade + uFogGlow * exp(-sun * 4.), f * .8); }
  o = vec4(fold10(c), 1.);
}`;

export function sky(gl) {
  const p = program(gl, VS, FS, 'sky'), empty = gl.createVertexArray();
  return { draw(env, tex, extra) { p.use().set(env).set(extra).set({ uRoving: tex.roving, uFelt: tex.felt }); gl.bindVertexArray(empty); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true); } };
}
