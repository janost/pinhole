// The air: single scattering with a multiple-scattering table, after Hillaire 2020. Lengths in kilometres.
'use strict';
const AIR = `
const float RG=6360., RT=6460.;
const vec3 bR=vec3(5.802,13.558,33.1)*1e-3, bO=vec3(.650,1.881,.085)*1e-3; const float bMs=3.996e-3, bMa=4.4e-3;
void medium(float h, out vec3 sR, out float sM, out vec3 ex){ float r=exp(-h/8.), m=exp(-h/1.2)*uMie, oz=max(0.,1.-abs(h-25.)/15.); sR=bR*r; sM=bMs*m; ex=sR+vec3(sM+bMa*m*.4)+bO*oz; }
float edge(float r,float mu,float R){ float d=r*r*(mu*mu-1.)+R*R; return d<0.?-1.:-r*mu+sqrt(d); }
float ground(float r,float mu){ float d=r*r*(mu*mu-1.)+RG*RG; if(d<0.||mu>0.) return -1.; return -r*mu-sqrt(d); }
vec2 tUV(float h,float mu){ float x=sign(mu)*sqrt(abs(mu)); return vec2((x+.45)/1.45, sqrt(sat(h/100.))); }
`;
const airTrans = () => pass(`uniform float uMie;${AIR}
void main(){ float x=uv.x*1.45-.45, mu=x*abs(x), h=uv.y*uv.y*100., r=RG+h+.001; if(ground(r,mu)>0.){ o=vec4(0); return; } float L=edge(r,mu,RT), ds=L/64.; vec3 od=vec3(0);
 for(int i=0;i<64;i++){ float t=(float(i)+.5)*ds, H=sqrt(r*r+t*t+2.*r*mu*t)-RG; vec3 a,e; float m; medium(H,a,m,e); od+=e*ds; } o=vec4(exp(-od),1); }`, 'transmittance');
const airMulti = () => pass(`uniform float uMie; uniform sampler2D uT;${AIR}
void main(){ float mus=uv.x*2.-1., h=uv.y*uv.y*99.+.01, r=RG+h; vec3 S=vec3(sqrt(max(0.,1.-mus*mus)),mus,0), L=vec3(0), F=vec3(0);
 for(int k=0;k<48;k++){ float z=1.-(float(k)+.5)/24., a=float(k)*2.399963, q=sqrt(1.-z*z); vec3 D=vec3(q*cos(a),z,q*sin(a)); float g=ground(r,D.y), T=g>0.?g:edge(r,D.y,RT), ds=T/16.; vec3 tr=vec3(1);
  for(int i=0;i<16;i++){ vec3 p=vec3(0,r,0)+D*((float(i)+.4)*ds); float R=length(p), H=R-RG, ms=dot(p,S)/R; vec3 sR,ex; float sM; medium(H,sR,sM,ex); vec3 sc=sR+sM, st=exp(-ex*ds), I=(1.-st)/max(ex,1e-6); L+=tr*I*sc*texture(uT,tUV(H,ms)).rgb/(4.*PI); F+=tr*I*sc/(4.*PI); tr*=st; }
  if(g>0.){ vec3 p=normalize(vec3(0,r,0)+D*g); L+=tr*texture(uT,tUV(0.,dot(p,S))).rgb*max(0.,dot(p,S))*.25/PI; } }
 L*=4.*PI/48.; F*=4.*PI/48.; o=vec4(L/(1.-F),1); }`, 'multiscatter');
// Sky seen from the ground, x is the azimuth and y the height above the horizon. Two lights: the Sun, and one night a year the Moon.
const airSky = () => pass(`uniform float uMie; uniform sampler2D uT,uM; uniform vec3 uSun,uMoon; uniform float uMoonE,uGlow;${AIR}
void main(){ float az=uv.x*2.*PI, el=-.035+(PI/2.+.035)*uv.y*uv.y; vec3 D=vec3(cos(el)*sin(az),sin(el),cos(el)*cos(az)); float r=RG+.06, g=ground(r,D.y), T=min(g>0.?g:edge(r,D.y,RT),900.); vec3 tr=vec3(1),L=vec3(0); float t0=0.;
 for(int i=0;i<34;i++){ float f=(float(i)+1.)/34., t1=T*f*f, ds=t1-t0, t=t0+ds*.4; t0=t1; vec3 p=vec3(0,r,0)+D*t; float R=length(p), H=R-RG; vec3 sR,ex; float sM; medium(H,sR,sM,ex); vec3 st=exp(-ex*ds), I=tr*(1.-st)/max(ex,1e-6);
  for(int k=0;k<2;k++){ vec3 S=k==0?uSun:uMoon; float E=k==0?1.:uMoonE; if(E<=0.) continue; float ms=dot(p,S)/R, c=dot(D,S), pR=3./(16.*PI)*(1.+c*c), G=.78, pM=3./(8.*PI)*(1.-G*G)*(1.+c*c)/((2.+G*G)*pow(1.+G*G-2.*G*c,1.5)); L+=I*E*((sR*pR+sM*pM)*texture(uT,tUV(H,ms)).rgb+(sR+sM)*texture(uM,vec2(ms*.5+.5,sqrt(sat(H/100.)))).rgb); }
  tr*=st; } o=vec4(L*24.+uGlow*mix(vec3(.0030,.0040,.0056),vec3(.0005,.0009,.0023),pow(uv.y,.35)),1); }`, 'sky table');
const SKYFN = `uniform sampler2D uSky;
vec3 skyAt(vec3 D){ float el=asin(clamp(D.y,-1.,1.)); return textureLod(uSky,vec2(atan(D.x,D.z)/(2.*PI),sqrt(sat((el+.035)/(PI/2.+.035)))),0.).rgb; }
`;
// Light arriving from the sky on something facing up, north, south, and the mean of the southern horizon.
const airAmb = () => pass(`${SKYFN} void main(){ int w=int(gl_FragCoord.x); if(w==3){ vec3 s=vec3(0); for(int i=0;i<16;i++){ float a=PI+(float(i)/15.-.5)*2.4; s+=skyAt(normalize(vec3(sin(a),.05,cos(a)))); } o=vec4(s/16.,1); return; }
 vec3 N=w==0?vec3(0,1,0):w==1?vec3(0,0,1):vec3(0,0,-1), s=vec3(0); for(int i=0;i<96;i++){ float z=(float(i)+.5)/96., a=float(i)*2.399963, q=sqrt(1.-z*z); vec3 D=vec3(q*cos(a),z,q*sin(a)); s+=skyAt(D)*max(0.,dot(D,N)); } o=vec4(s*2.*PI/96.,1); }`, 'ambient');

// The same optical depths on the CPU, for the colour of direct light at the ground.
function sunlight(sinEl, mie) {
  const R = 6360.05, mu = sinEl, d = R * R * (mu * mu - 1) + 6360 * 6360; if (mu < 0 && d > 0) return [0, 0, 0]; const L = -R * mu + Math.sqrt(R * R * (mu * mu - 1) + 6460 * 6460), ds = L / 48, od = [0, 0, 0];
  for (let i = 0; i < 48; i++) { const t = (i + .5) * ds, h = Math.sqrt(R * R + t * t + 2 * R * mu * t) - 6360, r = Math.exp(-h / 8), m = Math.exp(-h / 1.2) * mie, z = Math.max(0, 1 - Math.abs(h - 25) / 15); [[5.802, .65], [13.558, 1.881], [33.1, .085]].forEach(([a, b], c) => { od[c] += (a * r + b * z + (3.996 + 1.76) * m) * 1e-3 * ds; }); }
  return od.map(x => Math.exp(-x) * 24);
}

// ── where the Sun is ── at 59 degrees north. h is the hour angle in degrees, 0 at noon and growing westward.
const LAT = 58.99 * Math.PI / 180, RAD = Math.PI / 180;
const heaven = (h, dec) => { h *= RAD; dec *= RAD; const cd = Math.cos(dec), sd = Math.sin(dec), ch = Math.cos(h); return [cd * Math.sin(h), sd * Math.sin(LAT) + cd * ch * Math.cos(LAT), sd * Math.cos(LAT) - cd * ch * Math.sin(LAT)]; };
