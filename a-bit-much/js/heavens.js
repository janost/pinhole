// What is behind him once the garden is gone: a sky in which every star, from close enough, is him.
import { program, mesh, rng, TAU } from './gl.js';
import { QUAD } from './post.js';

const NIGHT = `in vec2 v; uniform vec2 uTan; uniform vec3 uRight, uUp, uBack; uniform float uFade, uT; out vec4 o;
float h(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main(){ vec2 q=(v*2.-1.)*uTan; vec3 d=normalize(uRight*q.x+uUp*q.y-uBack)*3.; float t=uT*.02;
  float a=n(d*1.3+t)*.6+n(d*3.1-t)*.3+n(d*7.)*.1, b=n(d*1.1+9.-t)*.65+n(d*2.7+5.)*.35;
  vec3 c=vec3(.010,.012,.040)+vec3(.05,.012,.085)*smoothstep(.42,.80,a)+vec3(.0,.055,.070)*smoothstep(.45,.85,b)+vec3(.12,.045,.02)*smoothstep(.62,.95,a*b*2.1);
  o=vec4(c*c*vec3(3.4,3.4,4.2)*uFade,1); }`;

const SVS = `
layout(location=0) in vec2 iv; layout(location=1) in vec4 iP; layout(location=2) in vec4 iQ; // position+size, roll, hue, brightness
uniform mat4 uVP; uniform vec3 uRight, uUp; uniform float uPx;
out vec2 v; flat out vec4 fQ; flat out float fS;
void main(){ float s=sin(iQ.x), c=cos(iQ.x); vec2 p=mat2(c,s,-s,c)*iv; vec4 o=uVP*vec4(iP.xyz,1.);
  float px=iP.w*uPx/max(o.w,.01), k=max(1.,2.2/px); fS=1./(k*k);
  gl_Position=uVP*vec4(iP.xyz+(uRight*p.x+uUp*p.y)*iP.w*k,1.); v=iv*.5+.5; fQ=iQ; }`;
const SFS = `in vec2 v; flat in vec4 fQ; flat in float fS; uniform sampler2D uHim; uniform float uFade; out vec4 o;
vec3 hue(vec3 c,float a){ const vec3 k=vec3(.57735); float s=sin(a), q=cos(a); return max(c*q+cross(k,c)*s+k*dot(k,c)*(1.-q),0.); }
void main(){ vec4 t=texture(uHim,v); float w=fwidth(v.x); vec3 c=hue(t.rgb*t.rgb*1.6+t.rgb*.35,fQ.y)*(1.8+smoothstep(.012,.25,w)*9.); o=vec4(c,t.a)*uFade*fQ.z*mix(1.,fS,.6); }`;

const PVS = `
layout(location=0) in vec4 iP; layout(location=1) in vec4 iC;
uniform mat4 uVP; uniform float uPx; out vec4 vC;
void main(){ gl_Position=uVP*vec4(iP.xyz,1.); float s=iP.w*uPx/gl_Position.w; gl_PointSize=clamp(s,1.5,90.); vC=iC*min(1.,s*s/2.25); }`;
const PFS = `in vec4 vC; out vec4 o; void main(){ float r=length(gl_PointCoord*2.-1.); float m=smoothstep(1.,0.,r); o=vec4(vC.rgb*m*m*vC.a,0.); }`;

/** Thousands of him, seen from further and further away. */
export class Heavens {
  constructor(gl, count) {
    this.gl = gl; this.n = count;
    this.prog = program(gl, SVS, SFS); this.night = program(gl, QUAD, NIGHT);
    const rand = rng(12);
    this.stars = Array.from({ length: count }, () => {
      const a = rand() * TAU, r = 9 + 62 * Math.sqrt(rand());
      return { x: Math.cos(a) * r, y: Math.sin(a) * r * .8, z: rand() * 150, s: .8 + 2.2 * rand() ** 3, roll: (rand() - .5) * .9, hue: (rand() - .5) * 5.2, b: .5 + rand() * .7, v: (rand() - .5) * .2 };
    });
    this.p = new Float32Array(count * 4); this.q = new Float32Array(count * 4);
    this.m = mesh(gl, { 0: [new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 2], 1: [this.p, 4, 1], 2: [this.q, 4, 1] });
  }
  /** travel: how far we have flown through them. */
  draw(view, tex, travel, fade, t) {
    if (fade <= .003) return;
    const { gl, p, q } = this;
    for (const s of this.stars) s.w = -145 + ((s.z + travel) % 150);
    this.stars.sort((a, b) => a.w - b.w);
    gl.bindVertexArray(this.m.vao);
    this.night.use({ uTan: view.tan, uRight: view.right, uUp: view.up, uBack: view.back, uFade: fade, uT: t }); gl.drawArrays(gl.TRIANGLES, 0, 3);
    let n = 0;
    for (const s of this.stars) {
      const i = n++ * 4, near = Math.min(1, Math.max(0, (view.eye[2] - 3 - s.w) / 8)), far = Math.min(1, (s.w + 145) / 25);
      p[i] = s.x; p[i + 1] = s.y; p[i + 2] = s.w; p[i + 3] = s.s; q[i] = s.roll + s.v * t; q[i + 1] = s.hue; q[i + 2] = s.b * near * far; q[i + 3] = 0;
    }
    gl.bindVertexArray(this.m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.m.buffers[1]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.m.buffers[2]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, q);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.prog.use({ uVP: view.vp, uRight: view.right, uUp: view.up, uPx: view.res[1] * .5 * view.focal, uHim: { tex }, uFade: fade });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
}

/** Bits of light: midges in the garden, sparks everywhere else, and once, a grain of corn. */
export class Sparks {
  constructor(gl, max) {
    this.gl = gl; this.max = max; this.prog = program(gl, PVS, PFS);
    this.p = new Float32Array(max * 4); this.c = new Float32Array(max * 4); this.n = 0;
    this.m = mesh(gl, { 0: [this.p, 4, 1], 1: [this.c, 4, 1] });
    gl.bindVertexArray(this.m.vao); gl.vertexAttribDivisor(0, 0); gl.vertexAttribDivisor(1, 0); gl.bindVertexArray(null);
  }
  put(x, y, z, size, r, g, b, a) { if (this.n >= this.max) return; const i = this.n++ * 4; this.p[i] = x; this.p[i + 1] = y; this.p[i + 2] = z; this.p[i + 3] = size; this.c[i] = r; this.c[i + 1] = g; this.c[i + 2] = b; this.c[i + 3] = a; }
  draw(view) {
    const { gl, n } = this; this.n = 0;
    if (!n) return;
    gl.bindVertexArray(this.m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.m.buffers[0]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.p, 0, n * 4);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.m.buffers[1]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.c, 0, n * 4);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    this.prog.use({ uVP: view.vp, uPx: view.res[1] * .5 * view.focal });
    gl.drawArrays(gl.POINTS, 0, n);
    gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
}
