// A formal garden at dusk: sky, house, hedge, lawn, grass. It is meant to be respectable. It does not last.
import { program, mesh, rng, target } from './gl.js';
import { QUAD } from './post.js';
import { STEP } from './plumage.js';

const BACK = `in vec2 v; out vec4 o;
uniform vec3 uCam, uRight, uUp, uBack, uGlow; uniform vec2 uTan; uniform vec4 uCock, uHen; uniform float uT, uDark, uLift, uLamp; uniform vec2 uFan;
float h(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*n(p); p=p*2.03+17.; a*=.5; } return s; }
float cap(vec2 p,vec2 a,vec2 b,float r,float q){ vec2 d=b-a; float t=clamp(dot(p-a,d)/dot(d,d),0.,1.); return length(p-a-d*t)-mix(r,q,t); }
float smin(float a,float b,float k){ float x=max(k-abs(a-b),0.)/k; return min(a,b)-x*x*k*.25; }
// a yew clipped into the shape of a peacock, by somebody who had seen a drawing of one
float yewbird(vec2 p){
  float d=cap(p,vec2(.0,.22),vec2(.12,.26),.15,.13);
  d=smin(d,cap(p,vec2(.16,.30),vec2(.22,.60),.075,.045),.1);
  d=min(d,cap(p,vec2(.22,.62),vec2(.27,.62),.062,.05)); d=min(d,cap(p,vec2(.28,.61),vec2(.37,.58),.03,.004));
  d=smin(d,cap(p,vec2(-.08,.24),vec2(-.62,.02),.12,.10),.12);
  return smin(d,cap(p,vec2(0),vec2(0,.16),.05,.05),.06);
}
void main(){
  vec2 q=(v*2.-1.)*uTan; vec3 d=normalize(uRight*q.x+uUp*q.y-uBack);
  float az=d.x/max(-d.z,.05), y=d.y/max(-d.z,.05);
  // sky: the last half hour of a clear day
  vec3 c=mix(vec3(.62,.27,.085),vec3(.20,.17,.16),smoothstep(-.02,.13,y)); c=mix(c,vec3(.045,.10,.15),smoothstep(.08,.27,y)); c=mix(c,vec3(.010,.028,.060),smoothstep(.22,.75,y));
  c*=.42+.75*exp(-pow((az+.20)*1.7,2.));
  float cl=smoothstep(.50,.78,fbm(vec2(az*3.2+uT*.004,y*19.-az*2.))); c+=cl*vec3(.30,.115,.07)*smoothstep(.36,.05,y)*exp(-pow((az+.1)*1.3,2.));
  vec2 sg=floor(d.xy*330.); float st=h(sg); c+=smoothstep(.9975,1.,st)*smoothstep(.5,.1,length(fract(d.xy*330.)-.5))*1.5*smoothstep(.16,.5,y)*.55*(.7+.3*sin(uT*2.+st*4e3));
  c+=uGlow*.05;
  if(d.z<0.){
    float t=(-30.-uCam.z)/d.z; vec2 p=(uCam+d*t).xy; float e=.05;        // the house
    float ax=abs(p.x), roof=3.7-.55*smoothstep(3.2,3.25,ax)*step(ax,6.8)+smoothstep(1.5,0.,ax)*.85*step(ax,1.5); roof=mix(roof,-1.,step(8.6,ax));
    float ch=step(abs(ax-2.3),.26)*1.0+step(abs(ax-5.2),.28)*1.25+step(abs(ax-7.7),.24)*.75; roof+=ch;
    vec3 stone=vec3(.018,.022,.032)+vec3(.030,.016,.010)*smoothstep(4.5,0.,p.y);
    vec2 w=vec2(p.x-round(p.x/1.15)*1.15,p.y-round((p.y-1.65)/1.35)*1.35-1.65); vec2 id=vec2(round(p.x/1.15),round((p.y-1.65)/1.35));
    float win=smoothstep(.21,.17,abs(w.x))*smoothstep(.40,.36,abs(w.y))*step(p.y,3.05)*step(ax,8.3)*(1.-.5*smoothstep(.03,.0,abs(w.x))*1.)*(1.-.5*smoothstep(.03,0.,abs(w.y)));
    float lit=step(h(id+3.7),uLamp); stone+=win*mix(vec3(.02,.03,.04),vec3(1.15,.55,.16),lit);
    c=mix(c,stone,smoothstep(e,-e,p.y-roof)*step(0.,p.y+4.));
    t=(-14.-uCam.z)/d.z; p=(uCam+d*t).xy;                                // trees
    float tr=1.9+1.5*fbm(vec2(p.x*.33+4.,2.))+.9*fbm(vec2(p.x*1.4,7.)); tr=mix(-1.,tr,smoothstep(3.4,6.2,abs(p.x)));
    c=mix(c,vec3(.010,.017,.022),smoothstep(.10,-.10,p.y-tr));
    for(int i=0;i<2;i++){                                                // hedge, then the cones in front of it
      float z=i==0?-6.:-4.2; t=(z-uCam.z)/d.z; p=(uCam+d*t).xy; ax=abs(p.x); float f;
      if(i==0){
        f=max(p.y-1.22,1.12-ax); f=min(f,max(p.y-1.42,abs(ax-1.42)-.30)); f=min(f,yewbird(vec2(1.42-ax,p.y-1.42)*1.12)/1.12);
      }else{
        float x=ax-2.55; x-=clamp(round(x/1.9),0.,4.)*1.9; f=max((abs(x)-.40*(1.-p.y/1.5))*.96,p.y-1.36); f=min(f,length(vec2(x,p.y-1.42))-.115);
      }
      f+=(n(p*17.)-.5)*.045+(n(p*41.)-.5)*.02;
      float leaf=fbm(p*vec2(15.,17.)+float(i)*9.), top=smoothstep(-.20,.0,f);
      vec3 yew=mix(vec3(.0025,.0085,.007),vec3(.012,.034,.020),leaf*leaf*1.5)+vec3(.05,.034,.02)*top*leaf*.55+uGlow*(.05+.18*leaf*leaf)*exp(-length(p-vec2(0,.7))*.35);
      yew=mix(yew,vec3(.030,.048,.058),(i==0?.55:.35)*smoothstep(.75,-.1,p.y));  // mist lies along the bottom
      c=mix(c,yew,smoothstep(.022,-.022,f));
    }
  }
  if(d.y<0.){                                                            // the lawn, with stripes
    float t=-uCam.y/d.y; vec3 p=uCam+d*t; if(p.z>-6.){
      float far=smoothstep(-1.,-6.,p.z), s=smoothstep(-.25,.25,sin(p.x*2.1+.55)), g=fbm(p.xz*vec2(16.,9.))*.6+n(p.xz*70.)*.4*(1.-far);
      vec3 l=mix(vec3(.007,.020,.009),vec3(.015,.038,.013),s)*(.45+1.1*g);
      for(int i=0;i<2;i++){ vec4 b=i==0?uCock:uHen; vec2 r=(p.xz-b.xz)/vec2(.26,.16)/b.w; l*=1.-.75*exp(-dot(r,r)); }
      float gd=length(p.xz-vec2(0,.1)); l+=uGlow*l*14./(1.+gd*gd*.9);
      l=mix(l,vec3(.030,.048,.058),far*.6);
      c=mix(c,l,smoothstep(-6.02,-5.9,p.z));
    }
  }
  float ft=(-.17-uCam.z)/d.z; vec2 fp=(uCam+d*ft).xy-vec2(0,.375);         // whatever is behind him is in his shade
  float shade=smoothstep(1.08,.55,length(fp)/uFan.x)*smoothstep(-.42,-.2,fp.y/uFan.x)*uFan.y; if(d.z<0.) c*=1.-.72*shade;
  o=vec4(c*uLift*(1.-uDark),1);
}`;

const COPY = `in vec2 v; uniform sampler2D uTex; out vec4 o; void main(){ o=texture(uTex,v); }`;

const GVS = `
layout(location=0) in vec4 iP;  // x, z, height, seed
uniform mat4 uVP; uniform vec3 uCam; uniform vec2 uRes; uniform float uT, uFocal; uniform vec4 uCock, uHen;
out vec3 vC; out float vA; out float vX; flat out float fK;
void main(){
  int id=gl_VertexID; float u=float(id>>1)/3., e=float(id&1)*2.-1., k=step(.985,iP.w), a=iP.w*917.;
  vec3 P=vec3(iP.x,0,iP.y); float hgt=iP.z;
  for(int i=0;i<2;i++){ vec4 b=i==0?uCock:uHen; float r=length((P.xz-b.xz)/b.w); hgt*=mix(.55,1.,smoothstep(.02,.16,r)); }
  vec2 lean=vec2(sin(a),cos(a*1.3))*.45+vec2(.18*sin(uT*1.1+P.x*2.+P.z)+.08*sin(uT*2.7+a),0);
  vec3 q=P+vec3(lean.x*u*u*hgt,u*hgt*(1.-.2*u),lean.y*u*u*hgt*.5);
  vec4 c=uVP*vec4(q,1.); float ppu=uRes.y*.5*uFocal/c.w, w=.0036*(1.-u*.9)*ppu, f=max(w,.6);
  if(k>.5){ q=P+vec3(lean.x*.3*hgt,hgt*1.05,0); c=uVP*vec4(q,1.); vec2 o=vec2(e,u*2.-1.)*.0125*vec2(1.,.62)*ppu; c.xy+=o*2./uRes*c.w; vX=0.; vC=vec3(e,u*2.-1.,1.); vA=1.; fK=1.; gl_Position=c; return; }
  c.x+=e*(f+.5)*2./uRes.x*c.w; vX=e*(f+.5); fK=-f; vA=min(1.,w/f)*smoothstep(6.,3.6,length(q-uCam)-1.);
  float s=smoothstep(-.25,.25,sin(P.x*2.1+.55));
  vC=mix(vec3(.004,.012,.006),mix(vec3(.022,.060,.018),vec3(.050,.095,.026),s),u*u)*(.6+.8*fract(a));
  gl_Position=c;
}`;
const GFS = `in vec3 vC; in float vA; in float vX; flat in float fK; uniform vec3 uGlow, uAmb; uniform float uFade; out vec4 o;
void main(){
  if(fK>.5){ float r=length(vC.xy), a=atan(vC.y,vC.x), w=.80+.2*cos(a*11.); float m=smoothstep(w,w-.25,r); if(m<.01) discard; vec3 c=mix(vec3(.34,.35,.36),vec3(.55,.33,.02),smoothstep(.36,.26,r)); c*=.32+uGlow*1.6; o=vec4(c*m,m)*uFade; return; }
  float m=clamp(-fK+.5-abs(vX),0.,1.)*vA*uFade; o=vec4(vC*(.8+uGlow*5.)*m,m);
}`;

export class Garden {
  constructor(gl) {
    this.gl = gl;
    this.back = program(gl, QUAD, BACK); this.blade = program(gl, GVS, GFS); this.copy = program(gl, QUAD, COPY);
    const rand = rng(5), N = 15000, b = [];
    for (let i = 0; i < N; i++) { const z = 3.9 - 5.4 * Math.pow(rand(), .8); b.push([(rand() * 2 - 1) * (2.9 - z * .30), z, .026 + rand() * .034, rand()]); }
    b.sort((p, q) => p[1] - q[1]);
    this.z = b.map(p => p[1]);
    this.m = mesh(gl, { 0: [new Float32Array(b.flat()), 4, 1] });
    this.vao = gl.createVertexArray();
  }
  common(view, s) { return { uVP: view.vp, uCam: view.eye, uT: s.t, uGlow: s.glowCol, uRes: view.res, uFocal: view.focal, uCock: [...s.cock.pose.pos, s.cock.pose.scale], uHen: [...s.hen.pose.pos, s.hen.pose.scale] }; }
  size(w, h) { this.half?.free(); this.half = target(this.gl, Math.ceil(w / 2), Math.ceil(h / 2)); }
  /** The view is out of focus anyway, so it is painted at half size. */
  drawBack(view, s, scene) {
    const { gl, half } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, half.fbo); gl.viewport(0, 0, half.w, half.h);
    gl.bindVertexArray(this.vao);
    this.back.use({ ...this.common(view, s), uRight: view.right, uUp: view.up, uBack: view.back, uTan: view.tan, uDark: s.dark, uLift: s.lift, uLamp: s.lamp, uFan: [STEP ** (s.rows - 7), s.spread * s.raise * s.shade] });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fbo); gl.viewport(0, 0, scene.w, scene.h);
    this.copy.use({ uTex: half }); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** Grass between two depths, so the birds can stand in it. */
  drawGrass(view, s, from, to, fade = 1) {
    if (fade <= .01) return;
    const { gl } = this, find = z => { let a = 0, b = this.z.length; while (a < b) { const m = a + b >> 1; this.z[m] < z ? a = m + 1 : b = m; } return a; };
    const i = find(from), j = find(to);
    if (j <= i) return;
    gl.bindVertexArray(this.m.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.m.buffers[0]); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, i * 16);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    this.blade.use({ ...this.common(view, s), uFade: fade });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 8, j - i);
    gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }
}
