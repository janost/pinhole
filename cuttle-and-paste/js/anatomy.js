// The animal. Every surface is a function in GLSL, so the same body can be drawn, flattened into its pelt,
// or cast as a shadow. Local space: +x is where it is looking, y up, z sideways. The mantle is about nine units long.
//
// "Pelt" is the skin laid out flat. All pigment lives there, in one texture 21.8 x 9.2 units.
'use strict';
const PELT = { x: 7.2, z: 4.6, w: 21.8, h: 9.2 };

const G_COMMON = `
const vec2 PELT0=vec2(7.2,4.6), PELTS=vec2(21.8,9.2);
const vec3 LUM=vec3(.2126,.7152,.0722);
#define sat(x) clamp(x,0.,1.)
vec2 peltUV(vec2 p){return (p+PELT0)/PELTS;}
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
vec3 h23(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}return s;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
`;

const G_BODY = G_COMMON + `
uniform vec3 uPos; uniform vec2 uRot; uniform float uT,uFin,uFinPh,uBreath,uFlat,uPapA,uRaise,uCurl,uSpread,uBend,uPitch;
uniform sampler2D uPapT;
const float RB=.76;
float pap(vec2 pelt){return textureLod(uPapT,peltUV(pelt),0.).r*uPapA;}

vec3 mantle(vec2 p,out vec2 pelt){
  float r=length(p),th=r>1e-5?atan(p.y,p.x):0.,c=cos(th),s=sin(th);
  float Lx=c>0.?3.9+.42*pow(c,30.):5.7;
  vec2 e=vec2(c*Lx,s*2.8*(1.+.12*c)),n=normalize(vec2(c*.55,s));
  float fr=smoothstep(.60,.95,c),q=min(r/RB,1.),f=max(r-RB,0.)/(1.-RB);
  float fw=1.35*(1.-fr)*(1.-.42*smoothstep(.96,1.,-c));
  vec2 xz=e*q+n*fw*f-n*fr*.3*f*f;
  pelt=e*q+n*(fw+.35*fr)*f;
  float q3=pow(q,2.5),y=1.6*(1.-q3)*(1.+.05*uBreath)+fr*(1.0*q3-.8*f);
  y+=.10*exp(-e.y*e.y*q*q*2.)*(1.-q3);
  float ph=abs(th)*9.4-uFinPh+.35*s,A=uFin*pow(f,1.25)*(1.-fr);
  y+=A*(.46*sin(ph)+.10*sin(ph*2.1+1.))-.30*f*f*(1.-uFlat)*(1.-fr);
  xz+=n*A*.20*cos(ph);
  xz*=1.+.012*uBreath;
  y+=pap(pelt)*(1.-.7*f);
  return vec3(xz.x,y,xz.y);
}
vec3 belly(vec2 p,out vec2 pelt){
  vec3 a=mantle(p*RB,pelt);float r=length(p);
  a.y=min(a.y,-.75*(1.-pow(r,3.)));return a;
}
vec3 head(vec2 p,out vec2 pelt){
  float r=length(p),th=r>1e-5?atan(p.y,p.x):0.,c=cos(th),s=sin(th);
  vec2 e=vec2(c*(c>0.?2.0:1.8),s*(1.86+.10*c))*r;
  float y=.02+.98*(1.-pow(r,2.7))-.45*smoothstep(.75,1.,r)*(1.-.6*smoothstep(.2,.8,c));
  vec2 k=vec2(e.x-.35,abs(e.y)-1.22);
  y+=.44*exp(-(k.x*k.x*1.5+k.y*k.y*3.4))-.10*exp(-e.y*e.y*3.-e.x*e.x*.6);
  pelt=vec2(6.55+e.x,e.y);
  y+=pap(pelt)*.8;
  return vec3(4.8+e.x,y,e.y);
}
vec3 headUnder(vec2 p,out vec2 pelt){vec3 a=head(p,pelt);a.y=min(a.y,-.45*(1.-dot(p,p)));return a;}
vec3 armC(float t,float o,float i){
  float ao=abs(o),L=5.3+.25*sin(i*2.7),I=step(ao,.6),rs=uRaise*I;
  float x=5.25-.03*o*o+(L+.45)*t*(1.-.10*t)*(1.-.50*rs*t);
  float y=.52-.075*o*o+.42*sin(t*2.3)*(1.-ao*.22)-1.5*t*t*(1.-rs)+rs*(3.3*t-1.1*t*t);
  float z=o*.34+o*uSpread*L*(.035*t+.055*t*t)+rs*o*.5*t;
  z+=(.13+.25*uCurl)*t*sin(4.2*t-uT*.9+i*1.7);
  y+=(.08+.25*uCurl)*t*sin(3.6*t-uT*.7+i*2.3)*(1.-uFlat);
  return vec3(x,y,z);
}
float armR(float t,float o){return (.34+.05*smoothstep(2.,3.5,abs(o)))*pow(1.-t*.985,.62)+.015;}
vec3 arm(vec2 q,float i,out vec2 pelt,out vec3 C){
  float o=i-3.5,t=q.x,ph=q.y;
  C=armC(t,o,i);vec3 T=normalize(armC(t+.01,o,i)-armC(t-.01,o,i));
  vec3 S=normalize(cross(T,vec3(0,1,0))),U=cross(S,T);
  float r=armR(t,o);
  pelt=vec2(8.3+5.9*t,o*.72+cos(ph)*r*.92);
  return C+r*(cos(ph)*S+sin(ph)*(sin(ph)>0.?.92:.6)*U)+U*pap(pelt)*.35*max(sin(ph),0.);
}
void eyeFrame(float sd,out vec3 E,out vec3 ax,out vec3 ay,out vec3 az){
  E=vec3(5.18,.46,sd*1.34);az=normalize(vec3(.06,.52,sd));ax=normalize(vec3(1,0,0)-az*az.x);ay=cross(az,ax)*sd;
}
const float ER=.80;
vec3 eye(vec2 p,float sd,out vec2 pelt,out vec3 dl){
  float r=length(p),a=r*1.75;vec2 u=r>1e-5?p/r:vec2(1,0);
  dl=vec3(sin(a)*u,cos(a));vec3 E,ax,ay,az;eyeFrame(sd,E,ax,ay,az);
  pelt=vec2(11.2,sd*3.68)+p*.86;
  float hood=.10*exp(-pow((dl.y-.55)*3.2,2.))*sat(dl.z*2.);
  return E+(ER+hood)*(ax*dl.x*1.16+ay*dl.y*.98+az*dl.z);
}
vec3 toWorld(vec3 l){
  l.z+=uBend*.02*l.x*l.x*sign(l.x);l.y+=l.x*uPitch;
  vec3 w=vec3(uRot.x*l.x+uRot.y*l.z,l.y,-uRot.y*l.x+uRot.x*l.z)+uPos;
  return w;
}
// a: surface parameters, part, index. Returns a point in the world; also the pelt coordinate and what the part needs.
vec3 surf(vec2 a,float part,float idx,out vec2 pelt,out vec3 aux){
  vec3 l;aux=vec3(0);
  if(part<.5)l=mantle(a,pelt);
  else if(part<1.5)l=head(a,pelt);
  else if(part<2.5){l=arm(a,idx,pelt,aux);aux=vec3(sin(a.y),0,0);}
  else if(part<3.5)l=eye(a,idx,pelt,aux);
  else if(part<4.5)l=belly(a,pelt);
  else l=headUnder(a,pelt);
  vec3 w=toWorld(l);
  float fl=.035+.01*part;w.y=mix(w.y,fl+.5*(w.y-fl+sqrt((w.y-fl)*(w.y-fl)+.004)),step(part,3.5)); // never through the floor
  return w;
}
vec3 surfN(vec2 a,float part,float idx,vec3 P){
  vec2 pl;vec3 x;float e=part>1.5&&part<2.5?.012:.010;
  vec3 A=surf(a+vec2(e,0),part,idx,pl,x)-P,B=surf(a+vec2(0,part>1.5&&part<2.5?.12:e),part,idx,pl,x)-P;
  vec3 n=part>1.5&&part<2.5?cross(A,B):cross(B,A);
  if(part>2.5&&part<3.5)n*=idx;       // the two eyes are mirror images
  if(part>3.5)n=-n;
  return n/max(length(n),1e-9);
}
`;

const Anatomy = {
  // Grids for each part. The discs are squares squeezed into circles, so there is no pinched centre.
  build(gl) {
    const v = [], top = [], under = [];
    const disc = (n, part, idx, list) => {
      const b = v.length / 4;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const x = i / n * 2 - 1, y = j / n * 2 - 1, big = Math.abs(x) > Math.abs(y), r = big ? x : y, a = big ? Math.PI / 4 * (y / x) : r ? Math.PI / 2 - Math.PI / 4 * (x / y) : 0;
        v.push(r * Math.cos(a), r * Math.sin(a), part, idx);
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = b + j * (n + 1) + i, c = a + n + 1; list.push(a, a + 1, c, a + 1, c + 1, c); }
    };
    disc(100, 0, 0, top); disc(44, 1, 0, top);
    for (let k = 0; k < 8; k++) {
      const b = v.length / 4, n = 52, m = 16;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) v.push(j / n, i / m * TAU, 2, k);
      for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = b + j * (m + 1) + i, c = a + m + 1; top.push(a, c, a + 1, a + 1, c, c + 1); }
    }
    disc(28, 3, 1, top); disc(28, 3, -1, top);
    disc(36, 4, 0, under); disc(20, 5, 0, under);
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array([...top, ...under]), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, top: top.length, all: top.length + under.length };
  },
  // Rough height of the back above the fin plane, for working out what a finger is touching.
  lift(px, pz) {
    if (px > 4.9) { const e = (px - 6.55) / 1.9, r = Math.hypot(e, pz / 1.75); return r < 1 ? .95 * (1 - r ** 2.7) : .4; }
    const r = Math.hypot(px / (px > 0 ? 3.9 : 5.7), pz / 2.8); return r < 1 ? 1.6 * (1 - r ** 2.5) : 0;
  },
  // pelt coordinate to body coordinate (arms are fanned out in the pelt)
  unpelt(px, pz) { return px > 8.3 ? [px - 1.75 - .2, Anatomy.lift(px, pz), pz * .62] : px > 4.75 ? [px - 1.75, Anatomy.lift(px, pz), pz] : [px, Anatomy.lift(px, pz), pz]; },
};
