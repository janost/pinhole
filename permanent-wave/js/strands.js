// Hair cards. Every card is a ribbon of POINTS points; a first pass writes where the points are into a texture, and the
// second draws the ribbons, each with a few separate hairs across it.
import { program, texture, target, quad, QUAD } from './gl.js';
import { LIGHT } from './glsl.js';

export const POINTS = 16, PER_ROW = 128;
const BATCH = 4096; // cards per draw call, so that no single call keeps the graphics chip busy for long

// Hair shading, after Kajiya, Kay and Marschner: a white highlight, a coloured one behind it, and light coming through
// from the back. Everything that changes slowly is worked out at the points; the pixels only add what differs from one
// hair to the next, which is how far the hair leans across the card (k).
const DRAW_V = `${LIGHT}
uniform sampler2D uAt,uInk;uniform mat4 uView;uniform float uPixel,uCurl,uFog,uFirst;
out vec4 onKey,lay;out vec3 spill,lie;out vec4 ink;out vec2 sky;flat out float id;
void main(){
  int i=gl_InstanceID+int(uFirst),k=gl_VertexID>>1;float side=float(gl_VertexID&1)*2.-1.,t=float(k)/${POINTS - 1}.;
  ivec2 px=ivec2((i%${PER_ROW})*${POINTS}+k,i/${PER_ROW});
  vec4 p=texelFetch(uAt,px,0);
  vec3 a=texelFetch(uAt,px-ivec2(k>0?1:0,0),0).xyz,b=texelFetch(uAt,px+ivec2(k<${POINTS - 1}?1:0,0),0).xyz;
  vec3 T=a==b?vec3(0,0,1):normalize(b-a),V=uEye-p.xyz;float r=length(V);V/=r;
  vec3 S=normalize(cross(T,V)),N;
  // which way is out: up from the sea, out of the big wave, or towards the camera for lettering
  if(uCurl==1.)N=normalize(cross(T,vec3(1,.02,0)))*sign(p.w);
  else{vec3 up=uCurl==0.?vec3(0,1.0001,0):uCurl==2.?V+vec3(0,.6,0):p.xyz*vec3(1,.7,1);N=normalize(up-T*dot(T,up));}
  float w=abs(p.w)*mix(1.,.45,smoothstep(.55,1.,t))*mix(.6,1.,smoothstep(0.,.2,t));
  vec3 at=p.xyz+S*side*(w>0.?max(w,uPixel*r*1.3):0.)*.5;
  ink=texelFetch(uInk,px,0);ink.rgb*=ink.rgb;
  lie=vec3(t,side,w/(uPixel*r));id=float(i);
  vec3 H=normalize(uKeyDir+V);
  onKey=vec4(dot(N,uKeyDir),dot(S,uKeyDir),dot(N,H),dot(S,H));
  float tl=dot(T,uKeyDir),back=max(-dot(V,uKeyDir),0.);back*=back;back*=back;
  lay=vec4(dot(T,H),sqrt(max(1.-tl*tl,0.)),back*back,exp(-r*uFog));
  sky=vec2(N.y,S.y);
  vec3 L,lc=lamp(p.xyz,L);
  tl=dot(T,L);float th=dot(T,normalize(L+V)),nl=clamp(dot(N,L)*.5+.5,0.,1.);
  spill=lc*ink.a*nl*(ink.rgb*sqrt(max(1.-tl*tl,0.))*.5+(.35+sqrt(ink.rgb)*.3)*lobe(th,0.,26.));
  gl_Position=uView*vec4(at,1);
}`;

const DRAW_F = `
in vec4 onKey,lay;in vec3 spill,lie;in vec4 ink;in vec2 sky;flat in float id;
uniform vec3 uHaze,uKey,uSkyUp,uSkyLow;uniform float uWet;
out vec4 o;
void main(){
  float n=clamp(floor(lie.z*.6),1.,6.),x=(lie.y*.5+.5)*n,j=floor(x),f=(x-j)*2.-1.;
  vec2 r=fract(sin(vec2(id*.731+j*7.33,id*.317+j*3.17))*vec2(4375.5,2331.7));
  float end=mix(.68,1.02,r.x),a=min(1.-smoothstep(end-.05,end,lie.x),smoothstep(-.02,.1,lie.x-r.y*.12));
  if(a<.1)discard;
  float k=lie.y*.5+(r.x-.5)*.55+f*.3,inv=inversesqrt(1.+k*k),vary=r.y-.5;
  float nl=(onKey.x+k*onKey.y)*inv,nh=max((onKey.z+k*onKey.w)*inv,0.),ny=(sky.x+k*sky.y)*inv;
  vec3 alb=ink.rgb*(.78+.44*r.x),deep=sqrt(alb);
  float vis=ink.a*(1.-.25*f*f),wrap=clamp(nl*.55+.45,0.,1.),face=nh*nh;face*=face;
  float c1=lay.x-.06+vary*.07,c2=lay.x+.12+vary*.1;
  float white=exp2(-c1*c1*mix(150.,380.,uWet))*mix(.55,1.3,uWet),tint=exp2(-c2*c2*20.);
  vec3 c=uKey*vis*(alb*lay.y*wrap*wrap*.55+(white*.62+deep*tint*.66)*face*smoothstep(-.35,.25,nl)+deep*lay.z*lay.y*1.4*min(vis*1.5,1.));
  c+=spill*(.6+.8*r.y)+mix(uSkyLow,uSkyUp,ny*.5+.5)*vis*(alb*.9+.035+.07*uWet);
  o=vec4(mix(uHaze,c,lay.w),a);
}`;

export class Strands {
  constructor(gl, count, source) {
    this.gl = gl;
    const w = POINTS * PER_ROW, h = Math.ceil(count / PER_ROW), near = { filter: gl.NEAREST };
    this.out = target(gl, texture(gl, w, h, gl.full ? 'rgba32f' : 'rgba16f', near), texture(gl, w, h, 'rgba8', near));
    this.layer = program(gl, QUAD, source);
    this.painter = Strands.painter ||= program(gl, DRAW_V, DRAW_F);
  }

  /** Works out where every hair is. */
  lay(count, ...uniforms) {
    const { gl, out } = this;
    out.bind(); gl.viewport(0, 0, out.w, Math.ceil(count / PER_ROW));
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    this.layer.use(...uniforms); quad(gl);
  }

  draw(count, world, curl = 0) {
    const { gl } = this;
    this.painter.use({ uAt: this.out.textures[0], uInk: this.out.textures[1], uCurl: curl }, world);
    gl.bindVertexArray(gl.empty);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    for (let i = 0; i < count; i += BATCH) { this.painter.set('uFirst', i); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, POINTS * 2, Math.min(BATCH, count - i)); gl.flush(); }
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }
}
