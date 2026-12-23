// Shader text shared between programs.

export const NOISE = `
uvec4 pcg(uvec4 v){v=v*1664525u+1013904223u;v.x+=v.y*v.w;v.y+=v.z*v.x;v.z+=v.x*v.y;v.w+=v.y*v.z;v^=v>>16u;v.x+=v.y*v.w;v.y+=v.z*v.x;v.z+=v.x*v.y;v.w+=v.y*v.z;return v;}
vec4 rand(ivec4 c){return vec4(pcg(uvec4(c)))/4294967295.;}
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
`;

// The surface of the sea. Hair is combed towards the camera (+z). A hair knows only where it would lie if nothing had
// ever happened to it, and sea() returns where it is now: dragged by the comb, wound into knots, then lifted by the swell.
export const BOX = [-80, -140, 160];
export const SEA = `
uniform vec4 uWave[7];
uniform float uPhase[7];
uniform vec4 uKnot[5];
uniform float uMarcel,uTeeth;
uniform sampler2D uComb,uGroove,uPool,uDye;
const float TOOTH=.42;
vec2 box(vec2 p){return (p-vec2(${BOX[0]}.,${BOX[1]}.))/${BOX[2]}.;}
float inbox(vec2 u){vec2 e=smoothstep(vec2(0),vec2(.06),u)*smoothstep(vec2(0),vec2(.06),1.-u);return e.x*e.y;}
// How much of p is inside a knot.
float knotted(vec2 p){float s=0.;for(int i=0;i<5;i++){vec2 d=(p-uKnot[i].xy)/max(uKnot[i].z,1.);s+=min(abs(uKnot[i].w)*.4,1.)*exp(-dot(d,d)*.9);}return min(s,1.);}
vec2 swirl(vec2 q,float grip,out float dip){
  dip=0.;
  for(int i=0;i<5;i++){
    vec4 k=uKnot[i];if(k.w==0.)continue;
    vec2 d=q-k.xy;float r=length(d)/k.z,g=exp(-r*r*1.4);
    float a=k.w*g*grip,c=cos(a),s=sin(a);
    q=k.xy+mat2(c,s,-s,c)*d;dip+=abs(k.w)*exp(-r*r*3.)*.045*k.z;
  }
  return q;
}
vec3 swell(vec2 q,float gap,out float crest){
  vec3 p=vec3(q.x,0,q.y);crest=0.;
  for(int i=0;i<7;i++){
    vec4 w=uWave[i];float ph=dot(w.xy,q)*w.z-uPhase[i];
    float f=w.w*smoothstep(1.6,4.,6.2832/(w.z*gap)),s=sin(ph),c=cos(ph);
    p.xz-=w.xy*s*f;p.y+=f*c;p.x+=uMarcel*f*cos(ph+w.x*9.);crest+=w.z*f*c;
  }
  return p;
}
`;

// The key light is the Moon; the lamp is the lighthouse, which turns.
export const LIGHT = `
uniform vec3 uEye,uKeyDir,uKey,uSkyUp,uSkyLow,uLampAt,uLampDir,uLamp;
float lobe(float s,float shift,float n){float c=s+shift;return pow(max(1.-c*c,0.),n);}
vec3 lamp(vec3 p,out vec3 L){
  vec3 d=uLampAt-p;float r=length(d);L=d/r;
  float a=dot(-L.xz/max(length(L.xz),1e-4),uLampDir.xz);
  return uLamp*(smoothstep(.965,.999,a)*3.+.05)*600./(r*r+500.);
}
vec3 ambient(vec3 n){return mix(uSkyLow,uSkyUp,n.y*.5+.5);}
`;

export const SKY = `
uniform vec3 uZenith,uHorizon,uGlow,uMoonDir,uMoonCol;
uniform float uMoonSize,uCloud,uStars,uWind;
uniform sampler2D uMoonMap;
vec3 heavens(vec3 d){
  float h=max(d.y,0.),m=max(dot(d,uMoonDir),0.);
  vec3 c=mix(uHorizon,uZenith,1.-exp(-h*4.2));
  return c+uGlow*(pow(m,6.)*.35*exp(-h*3.)+pow(m,60.)*.5);
}
`;
