// The sky, with mares' tails combed across it, and the Moon.
import { program, texture, target, quad, QUAD } from './gl.js';
import { NOISE, SKY } from './glsl.js';

// The Moon's face, drawn once: seas, rays and a few thousand craters.
const FACE = `${NOISE}in vec2 uv;out vec4 o;
void main(){
  vec2 p=uv*2.-1.;float r=length(p);vec3 n=vec3(p,sqrt(max(1.-r*r,0.)));
  vec2 q=vec2(atan(n.x,n.z),asin(clamp(n.y,-1.,1.)));
  float sea=0.;
  vec4 seas[9]=vec4[9](vec4(-.36,.56,.36,1),vec4(.32,.46,.23,1),vec4(.5,.14,.25,1),vec4(.92,.28,.14,1.1),vec4(-.82,.2,.42,.9),vec4(-.62,-.38,.2,.9),vec4(-.25,-.34,.24,.95),vec4(.86,-.07,.2,.85),vec4(.58,-.26,.13,.8));
  vec2 b=q+(vec2(fbm(q*3.+7.),fbm(q*3.+31.))-.5)*.5+(vec2(fbm(q*11.),fbm(q*11.+5.))-.5)*.16;
  for(int i=0;i<9;i++){float s=length(b-seas[i].xy)/seas[i].z;sea+=seas[i].w*exp(-pow(s*.92,5.));}
  sea=min(sea,1.15)*smoothstep(.18,.5,fbm(q*2.6+4.)+.12);
  float alb=mix(.94,.42,sea*(.62+.55*fbm(q*5.)))+(fbm(q*9.)-.5)*.2+(fbm(q*30.)-.5)*.1;
  for(int l=0;l<5;l++){
    float s=4.*exp2(float(l));vec2 g=floor(q*s);
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      vec4 h=rand(ivec4(ivec2(g)+ivec2(x,y)+500,l,9));
      if(h.z>.55)continue;
      vec2 d=q*s-g-vec2(x,y)-h.xy;float R=.12+.3*h.w*h.w,e=length(d)/R;
      float lit=dot(d/R,vec2(-.7,.5));
      alb+=(smoothstep(1.25,.95,e)*smoothstep(.6,.95,e)*.09-smoothstep(1.,.5,e)*.05+smoothstep(1.,.7,e)*lit*.07)*(1.-sea*.55)*(l>2?.7:1.);
    }
  }
  vec3 rays[3]=vec3[3](vec3(-.12,-.75,1.),vec3(-.34,.17,.42),vec3(-.64,.14,.25));
  for(int i=0;i<3;i++){
    vec2 d=q-rays[i].xy;float a=atan(d.y,d.x),R=length(d)/rays[i].z;
    alb+=.3*pow(noise(vec2(a*7.+float(i)*9.,2.)),3.)*exp(-R*2.2)*smoothstep(0.,.06,R)+.16*exp(-R*R*160.);
  }
  o=vec4(vec3(alb)*vec3(1.,.975,.93),1);
}`;

const SKY_V = 'uniform mat4 uUnview;out vec3 ray;void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;vec4 a=uUnview*vec4(p,1,1),b=uUnview*vec4(p,-1,1);ray=a.xyz/a.w-b.xyz/b.w;gl_Position=vec4(p,.99999,1);}';
const SKY_F = `${NOISE}${SKY}in vec3 ray;uniform float uTime;uniform vec3 uCloudCol;out vec4 o;
void main(){
  vec3 d=normalize(ray),c=heavens(d);
  float m=dot(d,uMoonDir);
  // stars
  if(uStars>0.){
    vec3 a=abs(d);vec2 q=a.x>a.y&&a.x>a.z?d.yz/a.x:a.y>a.z?d.xz/a.y:d.xy/a.z;
    for(int l=0;l<2;l++){
      vec2 g=q*(l<1?70.:150.)+float(l)*31.,i=floor(g);vec4 h=rand(ivec4(ivec2(i)+900,l,a.x>a.y&&a.x>a.z?1:a.y>a.z?2:3));
      if(h.z<.32){float r=length(g-i-.2-.6*h.xy);c+=uStars*mix(vec3(1.,.82,.65),vec3(.7,.84,1.),h.w)*exp(-r*r*260.)*pow(h.w,5.)*(3.+2.*sin(uTime*(2.+h.x*3.)+h.y*50.))*smoothstep(-.02,.25,d.y);}
    }
  }
  // the Moon
  float ang=acos(clamp(m,-1.,1.))/uMoonSize;
  vec3 mx=normalize(cross(vec3(0,1,0),uMoonDir)),my=cross(uMoonDir,mx);
  vec2 f=vec2(dot(d,mx),dot(d,my))/sin(uMoonSize);
  float disc=smoothstep(1.004,.985,ang);
  vec3 face=texture(uMoonMap,f*.5+.5).rgb;
  c=mix(c,face*uMoonCol*(1.-.18*ang*ang)+uZenith*.2,disc);
  c+=uGlow*exp(-max(ang-1.,0.)*1.5)*.8*(1.-disc);
  // mares' tails
  if(uCloud>0.&&d.y>-.02){
    vec2 q=d.xz/(d.y+.12);
    q.x+=uWind;
    vec2 w=vec2(fbm(q*.35),fbm(q*.35+9.))*2.4;
    float body=smoothstep(.42,.8,fbm(q*.42+w*.5+3.));
    float comb=fbm(vec2(q.x*.7+q.y*.25+w.x*1.2,q.y*7.+w.y*5.+q.x*1.1));
    float a=body*smoothstep(.25,.75,comb)*smoothstep(0.,.16,d.y)*uCloud;
    vec3 lit=uCloudCol*(.35+1.3*pow(max(m,0.),8.)+2.4*pow(max(m,0.),70.));
    c=mix(c,lit,clamp(a,0.,.92)*(1.-disc*.45));
  }
  o=vec4(c,1);
}`;

export class Sky {
  constructor(gl) {
    this.gl = gl;
    this.map = target(gl, texture(gl, 768, 768, 'rgba16f'));
    const face = program(gl, QUAD, FACE);
    this.map.bind(); gl.disable(gl.DEPTH_TEST); face.use(); quad(gl);
    this.sky = program(gl, SKY_V, SKY_F);
  }
  draw(world) { const { gl } = this; gl.depthMask(false); this.sky.use(world, { uMoonMap: this.map }); quad(gl); gl.depthMask(true); }
}
