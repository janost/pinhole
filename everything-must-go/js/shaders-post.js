'use strict';
/* Everything after the scene: water and light shafts, bloom, grade. */

SHADERS.waterFS = COMMON + `in vec2 uv;out vec4 o;uniform sampler2D uCol,uDepth;
float wave(vec2 p){return (texture(uNoise,p*.013+time*.006).r-.5)*1.2+(texture(uNoise,p*.05-time*.013).g-.5)*.35;}
vec3 wn(vec2 p,float k){float e=.25;float a=wave(p),b=wave(p+vec2(e,0)),c=wave(p+vec2(0,e));return normalize(vec3((a-b)*k,e,(a-c)*k));}
vec3 caus(vec2 q){float a=texture(uNoise,q*.055+time*.012).b,b=texture(uNoise,q*.07-time*.010+.4).b;return vec3(pow(sat(1.-a*2.6),3.)+pow(sat(1.-b*2.6),3.));}
vec3 above(vec3 d){vec3 c=skyLow(vec3(d.x,max(d.y,.01),d.z));float m=sat(dot(d,sunDir));return c+sunCol*(pow(m,900.)*8.+pow(m,40.)*.25);}
void main(){
  vec2 n2=uv*2.-1.;vec3 rd0=camFwd+camRight*n2.x*tanX+camUp*n2.y*tanY;float cz=1./length(rd0);vec3 rd=rd0*cz;
  float z=textureLod(uDepth,uv,0.).r;vec3 col=textureLod(uCol,uv,0.).rgb;
  float nz=z*2.-1.;float vz=2.*camNear*30000./(30000.+camNear-nz*(30000.-camNear));float ts=z>=1.?1e5:vz/cz;
  float lens=seaY+.10*sin(n2.x*2.2+time*1.9)+.05*sin(n2.x*5.1-time*2.7)+.13*wave(camPos.xz+n2.x);
  float py=camPos.y+rd.y*.9;
  bool under=py<lens;
  vec3 ab=vec3(.115,.034,.024),sc=vec3(.0035,.036,.062);
  vec3 dayl=sunCol*max(.12,sunDir.y)+ambUp*2.;
  if(under){
    float t=ts;float dep=max(0.,seaY-camPos.y);
    if(rd.y>.0){float th=(seaY-camPos.y)/rd.y;if(th<ts&&th>0.){t=th;vec2 p=camPos.xz+rd.xz*th;
        vec3 n=-wn(p,mix(1.,.35,sat(th/140.)));vec3 rf=refract(rd,n,1.33);
        vec3 deep=sc*dayl*1.3;
        if(dot(rf,rf)>.01)col=mix(above(rf),deep,.06+.7*pow(1.-sat(dot(-n,rd)),4.));else col=deep*(1.+.7*caus(p*1.3));}}
    vec3 tr=exp(-ab*min(t,400.)*.55);
    // shafts: the caustic net on the surface, projected down through the water
    float j=fract(52.9829189*fract(dot(gl_FragCoord.xy+floor(fract(time)*64.)*5.588,vec2(.06711056,.00583715))));vec3 sh=vec3(0);float tm=min(t,75.);
    for(int i=0;i<12;i++){float s=(float(i)+j)/12.;s*=s;float d=s*tm;vec3 p=camPos+rd*d;float up=seaY-p.y;if(up<0.)break;
      vec2 q=p.xz+sunDir.xz*up/max(sunDir.y,.2);
      float c=pow(sat(texture(uNoise,q*.011+time*.0035).r*1.9-.62),2.5)*3.4+.10;
      sh+=c*exp(-(ab*.62)*(d+up*.35))*(2.*sqrt(s)+.05)*tm/12.;}
    float mu=sat(dot(rd,sunDir));
    vec3 fog=sc*dayl*exp(-ab*dep*.12)*(1.+1.1*smoothstep(-.6,.9,rd.y))*(.70+1.3*pow(mu,5.));
    col=col*tr+fog*(1.-tr)*.62+sh*sunCol*vec3(.16,.62,.80)*.0040*(1.+3.*pow(mu,4.));
    float ml=smoothstep(.05,.0,lens-py);col=mix(col,col*.25+dayl*.02,ml);
  }else{
    if(rd.y<0.){float th=(seaY-camPos.y)/rd.y;if(th>0.&&th<ts){vec2 p=camPos.xz+rd.xz*th;vec3 n=wn(p,mix(1.3,.25,sat(th/300.)));
        float fr=.02+.98*pow(1.-sat(dot(-rd,n)),5.);vec3 rr=reflect(rd,n);rr.y=abs(rr.y);
        float path=min(ts-th,200.);vec3 tr=exp(-ab*path*1.6);
        vec3 b=col*tr+sc*dayl*1.5*(1.-tr);
        vec3 w=mix(b,above(rr),fr);float foam=smoothstep(.55,.70,texture(uNoise,p*.12+time*.01).r+.45*exp(-path*1.4))*.5;w=mix(w,dayl*.22,foam*smoothstep(1.4,.0,path));
        col=aerial(w,camPos+rd*th);}}
    float ml=smoothstep(.05,.0,py-lens);col=mix(col,min(above(vec3(rd.x,.4,rd.z)),vec3(3.)),ml*.6);
  }
  o=vec4(col,1.);}`;

SHADERS.copyFS = `in vec2 uv;out vec4 o;uniform sampler2D uTex;void main(){o=texture(uTex,uv);}`;
SHADERS.brightFS = FRAME_GLSL + `in vec2 uv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;
void main(){vec3 s=vec3(0);float w=0.;for(int i=0;i<4;i++){vec2 d=vec2(i&1,i>>1)*2.-1.;vec3 c=min(texture(uTex,uv+d*uPx).rgb*exposure,vec3(60.));float k=1./(1.+max(c.r,max(c.g,c.b)));s+=c*k;w+=k;}s/=w;
  float l=max(s.r,max(s.g,s.b));o=vec4(s*smoothstep(.55,2.2,l)+s*.06,1.);}`;
SHADERS.downFS = `in vec2 uv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;
void main(){vec3 s=texture(uTex,uv).rgb*4.;for(int i=0;i<4;i++){vec2 d=vec2(i&1,i>>1)*2.-1.;s+=texture(uTex,uv+d*uPx).rgb;}o=vec4(s/8.,1.);}`;
SHADERS.upFS = `in vec2 uv;out vec4 o;uniform sampler2D uTex;uniform vec2 uPx;uniform float uK;
void main(){vec3 s=vec3(0);for(int i=0;i<4;i++){vec2 d=vec2(i&1,i>>1)*2.-1.;s+=texture(uTex,uv+d*uPx*.5).rgb*2.;}
  s+=texture(uTex,uv+vec2(uPx.x,0)).rgb+texture(uTex,uv-vec2(uPx.x,0)).rgb+texture(uTex,uv+vec2(0,uPx.y)).rgb+texture(uTex,uv-vec2(0,uPx.y)).rgb;o=vec4(s/12.*uK,1.);}`;

SHADERS.gradeFS = COMMON + `in vec2 uv;out vec4 o;uniform sampler2D uCol,uBloom;uniform vec4 uGrade; // bloom, flash, black, heat haze
uniform vec4 uBang;  // radius of the new universe (negative: none), heat
vec3 aces(vec3 v){v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v;v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081);
  return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*v,0.,1.);}
void main(){
  vec2 q=uv;
  if(uGrade.w>0.){float k=uGrade.w*smoothstep(.75,.05,uv.y);q+=(vec2(texture(uNoise,vec2(uv.x*1.3,uv.y*2.6-time*.22)).r,texture(uNoise,vec2(uv.x*1.7+.3,uv.y*2.1-time*.27)).g)-.5)*.012*k;}
  vec3 c=texture(uCol,q).rgb*exposure;
  vec3 b=texture(uBloom,q).rgb;
  c=c+b*uGrade.x;
  c+=vec3(1.,.93,.82)*uGrade.y*uGrade.y*30.;
  if(uBang.x>=0.){                                              // it opens outward from the blower
    vec2 d=(uv-vec2(.5,.30))*vec2(res.x/res.y,1.);float r=length(d);vec2 dir=d/max(r,1e-4);float R=uBang.x;
    float n=texture(uNoise,dir*.21+R*.10).r*.6+texture(uNoise,dir*.67-R*.16).g*.4;float RR=R*(.62+.85*n);
    float in_=smoothstep(RR,RR*.72,r);
    float ray=pow(texture(uNoise,dir*1.9+.3).r*1.35,9.)+.5*pow(texture(uNoise,dir*5.3+.1).g*1.3,12.);
    float o=max(0.,r-RR*.8);
    vec3 rim=vec3(9.,7.2,5.)*exp(-o/(.012+R*.10))*smoothstep(RR*.55,RR*.95,r+.01)+vec3(4.,.9,.25)*exp(-o/(.02+R*.24))+vec3(.35,.25,1.5)*exp(-o/(.03+R*.55));
    c=c*in_*(1.+2.6*uBang.y*uBang.y)+rim*uBang.y*(1.-in_*.55)+vec3(3.4,2.3,1.6)*ray*exp(-o/(.05+R*.8))*uBang.y;}
  vec2 v=(uv-.5)*vec2(1.,.85);c*=1.-.62*smoothstep(.12,.62,dot(v,v)*1.55);
  c*=1.02;
  c=aces(c);
  c=pow(c,vec3(1./2.2));
  c=mix(c,c*c*(3.-2.*c),.16);
  c+=(h21(gl_FragCoord.xy+fract(time)*vec2(97.,31.))-.5)*.022;
  o=vec4(c*(1.-uGrade.z),1.);}`;
