// Spray off the top, water running down the face, mist at the foot, gulls, and under water, bubbles.
// No particle remembers anything: each works out where it is from its number and the clock.
import { FRAME } from './sea.js';

const dropVS = FRAME + `
uniform vec4 uFall;    // how far through the collapse, how much spray, seconds under water, 1 when under water
out vec4 vC; out float vSoft;
float h1(float n){return fract(sin(n*12.9898)*43758.5453);}
void main(){
  float id=float(gl_VertexID),a=h1(id),b=h1(id+.37),c=h1(id+.71),d=h1(id*1.7+.13),kind=mod(id,16.);vec3 p;float size,al,life,k;vec3 col=vec3(1.);vSoft=0.;
  float H=uSea.x,big=min(1.,H*.03);
  vec3 sunC=mix(vec3(1.7,1.12,.62),vec3(1.5,.62,.36),uLight.y),air=mix(vec3(.42,.46,.50),vec3(.34,.30,.42),uLight.y);
  if(uFall.w>.5){                                           // bubbles, thick at first, then a few
    life=3.+3.*a;k=fract(uT/life+b);float cyc=floor(uT/life+b),r=h1(id+cyc*.61),s=h1(id*2.3+cyc*.17);
    float rush=exp(-uFall.z*.9),on=step(c,.012+.55*rush);
    p=uCam+(uFwd*(1.+7.*s*s)+uRight*(r-.5)*(2.+9.*s*s)*1.6+uUp*((d-.5)*(2.+8.*s*s)+(k-.5)*(1.5+2.*rush)))+.10*sin(vec3(3.,2.,4.)*(uT+a*9.));
    size=mix(.006,.045,a*a*a)*(1.+rush);al=.55*on*smoothstep(0.,.1,k)*smoothstep(1.,.8,k);col=bodyLight(H-p.y)*2.2+vec3(.12,.2,.2);
    if(p.y>H-.2||p.y<0.)al=0.;
    if(kind<1.){size=.006+.006*b;al=.35;col=bodyLight(H-p.y)*1.6;p=uCam+uFwd*(1.5+6.*s)+uRight*(r-.5)*7.+uUp*(d-.5)*5.+.2*sin(vec3(.3,.2,.25)*(uT+a*40.));}   // specks that were always there
  } else if(kind<1.){                                       // mist, in big soft pieces
    life=5.+5.*a;k=fract(uT/life+b);float cyc=floor(uT/life+b),x=(h1(id+cyc*.61)-.5)*2.;x*=(30.+H*1.3);
    float up=step(.6,c)*step(3.,H);
    p=vec3(x,mix(sandY(-uSea.y)+H*.015,H*.99,up),0.);p.z=faceZ(p.x,max(p.y,0.))+.6+k*(1.5+H*.05)*(1.+up*1.4);p.y+=k*(.5+H*.045)*(1.-up)+up*(k*2.-k*k*4.)*(1.+H*.035);
    size=(.5+H*.10)*(.5+k)*(.6+.8*d)*mix(1.,.8,up);al=.050*uFall.y*smoothstep(0.,.25,k)*(1.-k)*smoothstep(.4,3.,H)*mix(1.,.22,up);vSoft=1.;
    col=mix(air*.30+bodyLight(H*.55)*.9,air*.8+sunC*.45,up);
  } else if(kind<9.){                                       // blown off the crest
    life=1.6+2.6*a+big*1.6;k=fract(uT/life+b);float cyc=floor(uT/life+b),r=h1(id+cyc*.61),t=k*life;
    float x=(r-.5)*2.*(14.+H*1.2),puff=smoothstep(.35,.75,texture(uNoise,vec2(x*.013,uT*.02+.2)).r+.3*uSea2.z);
    p=vec3(x,H+.1,0.);p.z=faceZ(x,H);float v=1.6+H*.035+uFall.x*6.;
    p+=vec3((a-.5)*v*.8*t,(1.6+2.4*c)*(.4+big*1.4)*t-(2.4+2.4*(1.-big))*t*t*mix(1.,.55,d),v*(.35+.9*d)*t);
    size=(.007+.040*big)*(.35+1.6*d*d*d);al=.85*puff*uFall.y*smoothstep(0.,.08,k)*smoothstep(1.,.5,k)*smoothstep(.3,1.2,H);
    float lit=smoothstep(-H*.05-1.,H*.02+.5,p.y-H);col=mix(air*.9+bodyLight(H-p.y)*.5,air+sunC*(1.+2.5*pow(max(dot(normalize(p-uCam),uSun),0.),24.)),lit);
  } else {                                                  // running down in front of the face
    float cyc0=2.2+2.4*a+sqrt(H)*.42;k=fract(uT/cyc0+b);float cyc=floor(uT/cyc0+b),r=h1(floor(id/40.)*3.1+floor(uT/9.+h1(floor(id/40.)))*.77),t=k*cyc0;
    float x=(r-.5)*2.*(10.+H*1.15)+(d-.5)*(.4+H*.04)*(1.+k*2.),drop=min(4.9*t*t,1.6*t*t+H*.02*t*t);
    p=vec3(x,H-.2-drop,0.);p.z=faceZ(x,max(p.y,0.))+.25+H*.012+(a*.5+k)*(.2+H*.022);
    size=(.010+.022*big)*(.4+1.4*c*c);al=.62*uFall.y*smoothstep(0.,.06,k)*smoothstep(.9,1.6,H)*step(sandY(p.z),p.y);
    col=air*(.75+.3*c)+bodyLight(H-p.y)*.9;
  }
  vec4 q=uVP*vec4(p,1.);gl_Position=q;float px=size*uRes.y/(uLens.y*max(q.w,.05));
  al*=min(1.,px*px*1.2)*(vSoft>.5||uFall.w>.5?1.:smoothstep(2.5,8.,q.w));gl_PointSize=clamp(px*1.6,1.3,vSoft>.5?220.:uRes.y*.05);if(al<.003||q.w<.3)gl_Position=vec4(2.,2.,2.,1.);
  vC=vec4(col,al);
}`;
const dropFS = `
in vec4 vC; in float vSoft; out vec4 o; uniform float uRing;
void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q),a=vSoft>.5?exp(-r*2.6)-.075:mix(smoothstep(1.,.3,r),smoothstep(1.,.75,r)*(.18+.82*smoothstep(.35,.85,r))+.9*smoothstep(.14,.02,dot(q+vec2(.35,.38),q+vec2(.35,.38))),uRing);a=max(a,0.)*vC.a;o=vec4(vC.rgb*a,a);}`;

const gullVS = FRAME + `
out float vK; out vec3 vN;
float h1(float n){return fract(sin(n*12.9898)*43758.5453);}
const vec2 WING[9]=vec2[9](vec2(0.,.13),vec2(0.,-.11),vec2(.40,.09),vec2(0.,-.11),vec2(.40,-.09),vec2(.40,.09),vec2(.40,.09),vec2(.40,-.09),vec2(.98,-.17));
const vec2 BODY[6]=vec2[6](vec2(0.,.33),vec2(-.065,.06),vec2(.065,.06),vec2(-.065,.06),vec2(0.,-.36),vec2(.065,.06));
void main(){
  int v=gl_VertexID%24;float id=float(gl_VertexID/24),a=h1(id),b=h1(id+.4),c=h1(id+.8),H=uSea.x,way=b>.5?1.:-1.;
  float t=uT*(.16+.12*a)*way+a*40.,R=6.+16.*c+H*.18,y=mix(5.+7.*b,H*(.22+.75*b)+5.,smoothstep(4.,30.,H));
  vec3 m=vec3((a-.5)*(34.+H*.9),y,-max(uSea.y,3.)*.45-R*.4);if(H<.5)m.z-=16.+20.*c;
  vec3 p=m+vec3(cos(t)*R,sin(t*1.7+a*9.)*1.6,sin(t)*R*.42),f=normalize(vec3(-sin(t),.12*cos(t*1.7+a*9.),cos(t)*.42)*way);
  p.z=min(max(p.z,faceZ(p.x,p.y)+1.5),uCam.z-15.);
  vec3 r=normalize(cross(f,vec3(0.,1.,0.))),u=normalize(cross(r,f)-r*way*.45);r=normalize(cross(f,u));
  float beat=smoothstep(.2,.7,sin(uT*.5+a*30.)),w=sin(uT*(7.+3.*c)+a*20.)*.55*beat+.16;
  if(v>=18){vec2 e=BODY[v-18];p+=(r*e.x+f*e.y-u*.03)*.95;vK=0.;vN=u;}
  else{vec2 e=WING[v%9];float s=v<9?1.:-1.,x=e.x,lift=x<.42?x*sin(w):.40*sin(w)+(x-.40)*sin(w*.35-.12);vK=x;p+=(r*s*x+u*lift+f*e.y)*.95;vN=normalize(u-r*s*w*.7);}
  gl_Position=uVP*vec4(p,1.);
}`;
// Against the light they are dark; against the water they are white.
const gullFS = FRAME + `in float vK; in vec3 vN; out vec4 o;
void main(){vec3 n=normalize(vN);if(n.y<0.)n=-n;float tall=min(1.,uSea.x*.05);vec3 c=mix(vec3(.60,.60,.60),vec3(.04),smoothstep(.74,.86,vK));
  c*=mix(mix(vec3(.30,.27,.27),vec3(.30,.22,.30),uLight.y),mix(vec3(.72,.74,.76),vec3(.60,.50,.66),uLight.y),tall)*(.8+.3*n.z);o=vec4(c,0.);}`;

export function spray(K) {
  const { gl } = K, drop = K.program('drop', dropVS, dropFS), gull = K.program('gull', gullVS, gullFS), GULLS = 18;
  function draw(U, S, count) {
    gl.bindVertexArray(K.empty);
    if (!S.under && S.H < 200) { gl.enable(gl.DEPTH_TEST); K.set(gull, U); gl.drawArrays(gl.TRIANGLES, 0, GULLS * 24); }
    if (S.H < .3) return;
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
    const fall = S.mode === 'fall' ? S.foam : 0;
    K.set(drop, U, { uFall: [fall, S.D < -400 && !S.under ? 0 : 1 + fall, S.since, S.under], uRing: S.under });
    gl.drawArrays(gl.POINTS, 0, count);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }
  return { draw, progs: [drop, gull] };
}
