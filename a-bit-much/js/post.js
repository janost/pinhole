// Bloom and the final grade.
import { program, target } from './gl.js';

export const QUAD = `out vec2 v; void main(){ v=vec2(gl_VertexID&1,gl_VertexID>>1)*2.; gl_Position=vec4(v*2.-1.,0,1); }`;

const DOWN = `in vec2 v; uniform sampler2D uTex; uniform vec2 uPx; uniform float uFirst; out vec4 o;
vec3 s(float x,float y){ vec3 c=texture(uTex,v+vec2(x,y)*uPx).rgb; return uFirst>.5?c/(1.+max(c.r,max(c.g,c.b))*.25):c; }
void main(){ o=vec4(s(0.,0.)*.25+(s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.))*.125+(s(-2.,0.)+s(2.,0.)+s(0.,2.)+s(0.,-2.))*.0625,1); }`;
const UP = `in vec2 v; uniform sampler2D uTex; uniform vec2 uPx; uniform float uAmt; out vec4 o;
void main(){ vec3 c=texture(uTex,v).rgb*.25; 
 for(int i=0;i<4;i++){ vec2 d=vec2(i<2?1:-1,(i&1)*2-1); c+=texture(uTex,v+d*uPx).rgb*.125+texture(uTex,v+vec2(i<2?d.x:0.,i<2?0.:d.y)*(i==0||i==2?1.:-1.)*uPx).rgb*.0625; }
 o=vec4(c*uAmt,1); }`;
const GRADE = `in vec2 v; uniform sampler2D uTex, uBloom; uniform vec2 uRes; uniform float uGlow, uExp, uT, uFade, uVig; out vec4 o;
float h(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  vec3 c=mix(texture(uTex,v).rgb,texture(uBloom,v).rgb,uGlow);
  vec2 q=(v-.5)*vec2(min(uRes.x/uRes.y,1.6),1.);
  c*=uExp*(1.-uVig*smoothstep(.25,1.1,length(q)));
  // a shoulder that lets bright colours stay colours a little longer than film would
  float m=max(c.r,max(c.g,c.b)); c=mix(c,vec3(m),smoothstep(1.5,9.,m)*.6);
  c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);
  c=pow(clamp(c,0.,1.),vec3(1./2.2))*uFade;
  o=vec4(c+(h(gl_FragCoord.xy+uT*61.)-.5)*.014,1);
}`;

export class Post {
  constructor(gl) {
    this.gl = gl;
    this.down = program(gl, QUAD, DOWN); this.up = program(gl, QUAD, UP); this.grade = program(gl, QUAD, GRADE);
    this.vao = gl.createVertexArray();
  }
  size(w, h) {
    const { gl } = this;
    this.chain?.forEach(t => t.free());
    this.chain = [];
    for (let i = 0; i < 6; i++) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); this.chain.push(target(gl, w, h)); }
  }
  tri() { this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }
  run(src, s, w, h) {
    const { gl, chain } = this;
    gl.bindVertexArray(this.vao);
    let from = src;
    chain.forEach((t, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, t.w, t.h);
      this.down.use({ uTex: from, uPx: [1 / from.w, 1 / from.h], uFirst: i ? 0 : 1 }); this.tri();
      from = t;
    });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = chain.length - 1; i > 0; i--) {
      const t = chain[i - 1];
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.viewport(0, 0, t.w, t.h);
      this.up.use({ uTex: chain[i], uPx: [1 / chain[i].w, 1 / chain[i].h], uAmt: s.wide ?? .9 }); this.tri();
    }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
    this.grade.use({ uTex: src, uBloom: chain[0], uRes: [w, h], uGlow: s.glow, uExp: s.exposure, uT: s.t % 7, uFade: s.fade, uVig: s.vignette }); this.tri();
    gl.bindVertexArray(null);
  }
}
