// Lens and film: egg-shaped bokeh, bloom, tone curve, grain.

const PRE_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uTex,uDepth; uniform vec2 uPx; uniform vec4 uLens; // focus, strength, near, far
float coc(vec2 uv){ float z=texture(uDepth,uv).x*2.-1.; float d=2.*uLens.z*uLens.w/(uLens.w+uLens.z-z*(uLens.w-uLens.z)); return clamp((d-uLens.x)/d*uLens.y,-1.,1.); }
void main(){ vec3 c=vec3(0); float w=0.,k=coc(vUv); for(int i=0;i<4;i++){ vec2 q=vUv+(vec2(i&1,i>>1)-.5)*uPx; vec3 s=min(texture(uTex,q).rgb,vec3(40.)); float a=1./(1.+dot(s,vec3(.12))); c+=s*a; w+=a; } o=vec4(c/w,k); }`;
const DOF_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uMax; uniform int uTaps;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
void main(){
  vec4 c=texture(uTex,vUv); float cs=abs(c.a)*uMax; vec3 s=c.rgb; float n=1.,spread=cs; float a0=ign(gl_FragCoord.xy)*6.283;
  for(int i=0;i<uTaps;i++){
    float r=sqrt((float(i)+.6)/float(uTaps))*uMax, a=a0+float(i)*2.39996; float sy=sin(a);
    vec2 d=vec2(cos(a)*(.80-.13*sy),sy*1.05)*r; // an aperture in the shape of an egg
    vec4 t=texture(uTex,vUv+d*uPx); float ts=abs(t.a)*uMax; if(t.a>c.a) ts=min(ts,cs*2.);
    float m=smoothstep(r-1.,r+1.,ts); s+=mix(s/n,t.rgb,m); n+=1.; spread=max(spread,m*(t.a<0.?ts:0.)*.8);
  }
  o=vec4(s/n,spread);
}`;
const DOWN_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uKnee;
void main(){ vec3 c=texture(uTex,vUv).rgb*4.; for(int i=0;i<4;i++) c+=texture(uTex,vUv+(vec2(i&1,i>>1)*2.-1.)*uPx).rgb; c/=8.; if(uKnee>0.){ float m=max(c.r,max(c.g,c.b)); c*=smoothstep(uKnee,uKnee*3.,m); } o=vec4(c,1.); }`;
const UP_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uPx; uniform float uGain;
void main(){ vec3 c=vec3(0); for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) c+=texture(uTex,vUv+vec2(x,y)*uPx).rgb*float((2-abs(x))*(2-abs(y))); o=vec4(c/16.*uGain,1.); }`;
const FINAL_FS = `in vec2 vUv; out vec4 o; uniform sampler2D uTex,uDof,uBloom; uniform vec2 uPx,uOut; uniform float uExp,uGrain,uTime,uMax,uFade,uSat,uBlow; uniform vec3 uTint;
float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 curve(vec3 x){ x*=.82; return (x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); }
void main(){
  vec2 q=vUv-.5; float r2=dot(q,q);
  vec4 d=texture(uDof,vUv)*.28; for(int i=0;i<4;i++) d+=(texture(uDof,vUv+(vec2(i&1,i>>1)*2.-1.)*uPx*2.2)+texture(uDof,vUv+vec2(i==0?1:i==1?-1:0,i==2?1:i==3?-1:0)*uPx*3.6))*.09; float k=smoothstep(.7,1.9,d.a);
  vec2 ca=q*r2*.006; vec3 c; c.r=texture(uTex,vUv+ca).r; c.g=texture(uTex,vUv).g; c.b=texture(uTex,vUv-ca).b;
  vec3 n=texture(uTex,vUv+vec2(uPx.x,0)).rgb+texture(uTex,vUv-vec2(uPx.x,0)).rgb+texture(uTex,vUv+vec2(0,uPx.y)).rgb+texture(uTex,vUv-vec2(0,uPx.y)).rgb; c+=clamp(c-n*.25,-.12*c,.12*c)*.7;
  c=mix(c,d.rgb,k); c+=texture(uBloom,vUv).rgb; c*=uExp*uFade*(1.-r2*.55); c+=uBlow*uTint;
  float p=max(c.r,max(c.g,c.b))+1e-5; vec3 a=curve(c), b=c/p*curve(vec3(p)); b=mix(b,vec3(curve(vec3(p))),smoothstep(1.4,9.,p)*.85); c=mix(a,b,.55);
  float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,uSat); c=clamp(c,0.,1.);
  c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
  float g=h(gl_FragCoord.xy+fract(uTime*7.13)*731.)+h(gl_FragCoord.xy*1.7+fract(uTime*3.7)*317.)-1.; c+=g*uGrain*(.35+.65*(1.-l));
  o=vec4(c,1.);
}`;

class Post {
  constructor() {
    this.pre = program('pre', FULL_VS, PRE_FS); this.dof = program('dof', FULL_VS, DOF_FS);
    this.down = program('down', FULL_VS, DOWN_FS); this.up = program('up', FULL_VS, UP_FS);
    this.final = program('final', FULL_VS, FINAL_FS);
  }
  /** All the buffers one image size needs. */
  targets(w, h, samples) {
    w = Math.max(2, w & ~1); h = Math.max(2, h & ~1);
    const L = gl.LINEAR, half = [w >> 1, h >> 1], T = { w, h };
    T.ms = msaaTarget(w, h, 'rgba16f', samples);
    T.color = target([texture(w, h, 'rgba16f', { filter: L })]);
    T.depth = target([], texture(w, h, 'depth'));
    T.refl = target([texture(...half, 'rgba16f', { filter: L, mips: true })], texture(...half, 'depth'));
    T.pre = target([texture(...half, 'rgba16f', { filter: L })]);
    T.dof = target([texture(...half, 'rgba16f', { filter: L })]);
    T.bloom = [];
    for (let i = 0, a = half[0] >> 1, b = half[1] >> 1; i < 5 && b > 4; i++, a >>= 1, b >>= 1) T.bloom.push(target([texture(a, b, 'rgba16f', { filter: L })]));
    return T;
  }
  free(T) { if (T) [T.ms, T.color, T.depth, T.refl, T.pre, T.dof, ...T.bloom].forEach(freeTarget); }

  run(T, out, o) {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    resolve(T.ms, T.color, gl.COLOR_BUFFER_BIT); resolve(T.ms, T.depth, gl.DEPTH_BUFFER_BIT);
    const px = t => [1 / t.w, 1 / t.h], rad = T.h * 0.5 * 0.026;
    bind(T.pre); use(this.pre); set({ uTex: T.color.colors[0], uDepth: T.depth.depth, uPx: px(T.color), uLens: [o.focus, o.aperture, o.near, o.far] }); fullscreen();
    bind(T.dof); use(this.dof); set({ uTex: T.pre.colors[0], uPx: px(T.pre), uMax: rad }); setI('uTaps', o.taps); fullscreen();
    let src = T.dof.colors[0];
    use(this.down);
    T.bloom.forEach((b, i) => { bind(b); texUnit = 0; set({ uTex: src, uPx: px(src), uKnee: i ? 0 : 0.75 }); fullscreen(); src = b.colors[0]; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); use(this.up);
    for (let i = T.bloom.length - 1; i > 0; i--) { bind(T.bloom[i - 1]); texUnit = 0; set({ uTex: T.bloom[i].colors[0], uPx: px(T.bloom[i]), uGain: 0.85 }); fullscreen(); }
    gl.disable(gl.BLEND);
    bind(out); if (!out) gl.viewport(0, 0, canvas.width, canvas.height);
    use(this.final);
    set({ uTex: T.color.colors[0], uDof: T.dof.colors[0], uBloom: T.bloom[0].colors[0], uPx: px(T.color), uExp: o.exposure, uGrain: o.grain, uTime: o.time, uFade: o.fade, uSat: 1.08, uBlow: o.blow || 0, uTint: [1, 1, 1], uMax: rad });
    fullscreen();
  }
}
