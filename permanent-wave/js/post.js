// The picture: a multisampled HDR buffer, bloom, and a grade.
import { program, texture, target, quad, QUAD } from './gl.js';
import { NOISE } from './glsl.js';

const DOWN = `in vec2 uv;uniform sampler2D uFrom;uniform vec2 uTexel;uniform float uKnee;out vec4 o;
vec3 s(float x,float y){return min(texture(uFrom,uv+uTexel*vec2(x,y)).rgb,vec3(40));}
void main(){
  vec3 c=s(0.,0.)*.125+(s(-2.,2.)+s(2.,2.)+s(-2.,-2.)+s(2.,-2.))*.03125+(s(0.,2.)+s(0.,-2.)+s(-2.,0.)+s(2.,0.))*.0625+(s(-1.,1.)+s(1.,1.)+s(-1.,-1.)+s(1.,-1.))*.125;
  if(uKnee>0.){float l=max(c.r,max(c.g,c.b));c*=max(l-uKnee,0.)/max(l,1e-4);}
  o=vec4(c,1);
}`;
const UP = `in vec2 uv;uniform sampler2D uFrom;uniform vec2 uTexel;out vec4 o;
void main(){vec3 c=vec3(0);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=texture(uFrom,uv+uTexel*vec2(x,y)).rgb*(x==0?2.:1.)*(y==0?2.:1.);o=vec4(c/16.,1);}`;
const GRADE = `${NOISE}in vec2 uv;uniform sampler2D uFrom,uBloom;uniform float uTime,uExpose,uFade,uGlowAmount;uniform vec3 uFadeTo;out vec4 o;
vec3 film(vec3 x){x*=.8;return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec2 q=uv-.5;
  vec3 c=texture(uFrom,uv).rgb;
  c=c+texture(uBloom,uv).rgb*uGlowAmount;
  c*=uExpose*(1.-dot(q,q)*.55);
  c=pow(film(c),vec3(1./2.2));
  c=mix(c,uFadeTo,uFade);
  c+=(hash(gl_FragCoord.xy+fract(uTime)*317.)-.5)*.022;
  o=vec4(c,1);
}`;

export class Post {
  constructor(gl) {
    this.gl = gl;
    this.down = program(gl, QUAD, DOWN); this.up = program(gl, QUAD, UP); this.grade = program(gl, QUAD, GRADE);
  }

  resize(w, h, samples) {
    const { gl } = this;
    if (this.fbo) { gl.deleteFramebuffer(this.fbo); this.buffers.forEach(b => gl.deleteRenderbuffer(b)); this.flat.free(); this.chain.forEach(t => t.free()); }
    this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    this.buffers = [[gl.full ? gl.R11F_G11F_B10F : gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([format, at]) => {
      const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b);
      return b;
    });
    this.flat = target(gl, texture(gl, w, h, 'r11'));
    this.chain = [];
    for (let i = 0, x = w, y = h; i < 6 && y > 12; i++) { x = Math.ceil(x / 2); y = Math.ceil(y / 2); this.chain.push(target(gl, texture(gl, x, y, 'r11'))); }
    this.w = w; this.h = h;
  }

  begin() {
    const { gl } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.w, this.h);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  finish(values, width, height) {
    const { gl, chain } = this;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.flat.fbo);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.disable(gl.DEPTH_TEST);
    let from = this.flat;
    chain.forEach((t, i) => { t.bind(); this.down.use({ uFrom: from.textures[0], uTexel: [1 / from.w, 1 / from.h], uKnee: i ? 0 : .7 }); quad(gl); from = t; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = chain.length - 1; i > 0; i--) { chain[i - 1].bind(); this.up.use({ uFrom: chain[i].textures[0], uTexel: [1 / chain[i].w, 1 / chain[i].h] }); quad(gl); }
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, width, height);
    this.grade.use({ uFrom: this.flat.textures[0], uBloom: chain[0].textures[0] }, values);
    quad(gl);
  }
}
