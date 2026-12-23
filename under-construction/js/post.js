// Glow, exposure, grain.
import { gl, target, screen } from './gl.js';

export function makePost() {
  const down = screen(`uniform sampler2D uTex; uniform vec2 uPx; uniform float uFirst;
    vec3 t(float x,float y){ vec3 c=texture(uTex,v+vec2(x,y)*uPx).rgb; return uFirst>.5?c/(1.+max(c.r,max(c.g,c.b))*.04):c; }
    void main(){ vec3 a=t(-1.,-1.)+t(1.,-1.)+t(-1.,1.)+t(1.,1.), b=t(-2.,-2.)+t(2.,-2.)+t(-2.,2.)+t(2.,2.), c=t(0.,-2.)+t(0.,2.)+t(-2.,0.)+t(2.,0.); o=vec4(a*.125+b*.03125+c*.0625+t(0.,0.)*.125,1); }`);
  const up = screen(`uniform sampler2D uTex; uniform vec2 uPx; uniform float uGain;
    vec3 t(float x,float y){ return texture(uTex,v+vec2(x,y)*uPx).rgb; }
    void main(){ o=vec4((t(0.,0.)*4.+(t(1.,0.)+t(-1.,0.)+t(0.,1.)+t(0.,-1.))*2.+t(1.,1.)+t(-1.,1.)+t(1.,-1.)+t(-1.,-1.))/16.*uGain,1); }`);
  const last = screen(`uniform sampler2D uTex,uGlow; uniform vec2 uRes; uniform float uNorm,uExpo,uBloom,uFade,uTime;
    void main(){
      vec3 c=mix(texture(uTex,v).rgb,texture(uGlow,v).rgb*uNorm,uBloom)*uExpo; vec2 q=v-.5; c*=1.-.42*dot(q,q)*1.6;
      c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(1./2.2));
      c=mix(c,c*c*(3.-2.*c),.28); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.06); c+=(hash(gl_FragCoord.xy+fract(uTime)*61.)-.5)*(.012+.02*(1.-l)); o=vec4(c*uFade,1); }`);
  let S, L = [], W, H;
  return {
    get scene() { return S; },
    resize(w, h) { S?.free(); L.forEach(t => t.free()); L = []; W = w; H = h; S = target(w, h); for (let i = 1; i < 8 && Math.min(w, h) >> i > 3; i++) L.push(target(Math.ceil(w / (1 << i)), Math.ceil(h / (1 << i)))); },
    draw({ expo, bloom, fade, time }) {
      gl.disable(gl.BLEND); let src = S;
      L.forEach((t, i) => { t.bind(); down({ uTex: src, uPx: [1 / src.w, 1 / src.h], uFirst: i ? 0 : 1 }); src = t; });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = L.length - 1; i > 0; i--) { L[i - 1].bind(); up({ uTex: L[i], uPx: [1 / L[i].w, 1 / L[i].h], uGain: 1 }); }
      gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
      last({ uTex: S, uGlow: L[0], uRes: [W, H], uExpo: expo, uBloom: bloom, uFade: fade, uTime: time, uNorm: 1 / L.length });
    },
  };
}
