// Small loose things: lather that comes up where the hair has been combed, rain, and hairspray.
import { program, texture } from './gl.js';
import { NOISE, SEA, LIGHT } from './glsl.js';

const LATHER_V = `${NOISE}${SEA}
uniform mat4 uView;uniform vec3 uEye;uniform float uLather,uPixel,uTime;uniform vec4 uRoll;out float shade;out float size;flat out float id;
void main(){
  int pile=gl_VertexID/20;
  vec4 h=rand(ivec4(pile,1,2,3)),g=rand(ivec4(gl_VertexID,4,5,6));
  float r=7.+46.*h.x*h.x;float a=(h.y-.5)*2.;vec2 q=vec2(sin(a)*r,13.-cos(a)*r);
  vec2 u=box(q);vec4 comb=texture(uComb,u);float dip;vec2 w=swirl(q+comb.xy,1.,dip);
  float fresh=texture(uGroove,u).g,crest;vec3 p=swell(w,.5,crest);
  float got=smoothstep(.15+.75*h.z,.3+.75*h.z,fresh+smoothstep(.35,.9,crest)*.5)*uLather;
  float pileR=(.3+.65*h.w*h.w)*got*(1.+r*.012);
  vec3 o=vec3(g.x-.5,g.y*.75,g.z-.5)*2.*pileR;o*=1.-.25*dot(o,o)/max(pileR*pileR,1e-4)*.5;
  p+=o;p.y+=texture(uPool,box(w)).x-dip+.12;
  float R=pileR*mix(.12,.42,g.w*g.w)*(.93+.07*sin(uTime*3.+g.x*20.));
  shade=.55+.45*g.y;id=float(gl_VertexID);
  gl_Position=uView*vec4(p,1);float d=distance(p,uEye);
  size=R*2./(uPixel*d);gl_PointSize=max(size,1.);
  if(got<.02||size<.8)gl_Position=vec4(2,2,2,1);
}`;
const LATHER_F = `${LIGHT}${NOISE}
in float shade,size;flat in float id;out vec4 o;
void main(){
  vec2 p=gl_PointCoord*2.-1.;p.y=-p.y;float r=dot(p,p);if(r>1.)discard;
  vec3 n=vec3(p,sqrt(1.-r));
  vec3 L=normalize(vec3(-.25,.8,-.35));float rim=pow(1.-n.z,2.2);
  vec3 film=.5+.5*cos(6.28*(n.z*1.4+n.y*.5+hash(vec2(id,3.))+vec3(0.,.33,.67)));
  vec3 c=(uKey*.3+uSkyUp*1.6)*mix(.35,1.,shade*shade)*(.62+.5*n.y+rim*.35)*mix(vec3(1),film,.16);
  c+=uKey*(pow(max(dot(n,normalize(vec3(-.35,.62,.7))),0.),60.)*2.2+pow(max(dot(n,normalize(vec3(.4,-.5,.76))),0.),40.)*.35);
  o=vec4(c,1);
}`;

const RAIN_V = `${NOISE}
uniform mat4 uView;uniform vec3 uEye,uKey;uniform float uTime,uRain,uGust;out float a;
void main(){
  int i=gl_VertexID/2;vec4 h=rand(ivec4(i,7,7,7));
  float speed=26.+10.*h.w,y=fract(h.y-uTime*speed/34.);
  vec3 p=vec3((h.x-.5)*64.,y*34.-4.,-h.z*46.)+vec3(uEye.x,0,uEye.z-2.);
  vec3 v=vec3(uGust*9.+1.5,-speed,1.);p.x+=uGust*(1.-y)*10.;
  a=float(gl_VertexID&1);if(a>.5)p-=v*.028;
  a=(1.-a)*step(h.w*.999,uRain)*exp(-h.z*1.2);
  gl_Position=uView*vec4(p,1);
}`;
const RAIN_F = 'in float a;uniform vec3 uKey,uSkyUp;out vec4 o;void main(){o=vec4((uKey*.1+uSkyUp*1.6)*a,1);}';

// Hairspray: a cloud of droplets that stays where it is while time is stopped, and glints as the camera goes round it.
const MIST_V = `${NOISE}
uniform mat4 uView;uniform vec3 uEye,uKeyDir,uKey;uniform vec4 uRoll;uniform float uPixel,uMist,uMistAge;out vec3 col;
void main(){
  vec4 h=rand(ivec4(gl_VertexID,3,1,4)),g=rand(ivec4(gl_VertexID,1,5,9));
  float out1=1.-exp(-uMistAge*(1.2+h.w*2.));
  vec3 p=vec3(uRoll.x+(h.x*2.-1.)*uRoll.w*1.5,uRoll.z*(.1+1.35*h.y*h.y+.1*g.x),uRoll.y+uRoll.z*(-.9+2.9*h.z));
  p=mix(vec3(uRoll.x+(h.x-.5)*20.,uRoll.z*1.5,uRoll.y+uRoll.z*2.2),p,out1);
  p+=.35*vec3(sin(uMistAge*.31+h.x*40.),sin(uMistAge*.23+h.y*40.),cos(uMistAge*.27+h.z*40.));
  vec3 V=normalize(uEye-p),n=normalize(g.xyz-.5);
  float glint=pow(abs(dot(n,normalize(V+uKeyDir))),90.)*26.+pow(max(-dot(V,uKeyDir),0.),24.)*1.1+.05;
  col=uKey*glint*uMist*(.25+g.w*g.w)*1.1;
  gl_Position=uView*vec4(p,1);
  float d=distance(p,uEye),s=.05*(.5+g.w)/(uPixel*d);gl_PointSize=clamp(s,1.6,7.);col*=min(1.,s/1.6);
}`;
const MIST_F = 'in vec3 col;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);o=vec4(col*max(1.-r,0.),1);}';

// The lighthouse's beam, a strip that always shows its flat side to the camera.
const BEAM_V = `uniform mat4 uView;uniform vec3 uEye,uLampAt,uLampDir;out vec2 at;out float on;
void main(){
  at=vec2(float(gl_VertexID>>1),float(gl_VertexID&1)*2.-1.);
  vec3 c=uLampAt+uLampDir*at.x*130.,V=normalize(uEye-mix(uLampAt,c,.3)),S=normalize(cross(uLampDir,V));
  on=.35+1.6*pow(max(dot(uLampDir,normalize(uEye-uLampAt)),0.),8.);
  gl_Position=uView*vec4(c+S*at.y*mix(1.1,13.,at.x),1);
}`;
const BEAM_F = 'in vec2 at;in float on;uniform vec3 uLamp;out vec4 o;void main(){float a=at.y;o=vec4(uLamp*on*.085*pow(1.-at.x,2.2)*max(1.-a*a,0.)*max(1.-a*a,0.),1);}';

export class Flecks {
  constructor(gl) { this.gl = gl; this.lather = program(gl, LATHER_V, LATHER_F); this.rain = program(gl, RAIN_V, RAIN_F); this.mist = program(gl, MIST_V, MIST_F); this.beam = program(gl, BEAM_V, BEAM_F); }

  drawLather(world, maps, quality) {
    if (world.uLather < .01) return;
    const { gl } = this;
    this.lather.use(world, maps); gl.bindVertexArray(gl.empty); gl.drawArrays(gl.POINTS, 0, Math.floor(3600 * quality) * 20);
  }

  /** Drawn last, added to the picture. */
  drawAir(world) {
    const { gl } = this;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.bindVertexArray(gl.empty);
    this.beam.use(world); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (world.uRain > .01) { this.rain.use(world); gl.drawArrays(gl.LINES, 0, 7000); }
    if (world.uMist > .01) { this.mist.use(world); gl.drawArrays(gl.POINTS, 0, 9000); }
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
}
