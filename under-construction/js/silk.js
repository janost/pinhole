// Draws the web itself: threads that only show where they catch the light, and drops that each hold the whole view upside down.
import { gl, program, buffer, vao, clamp } from './gl.js';
import { LETTER } from './web.js';

const SEG = 6, MAX = 9000, BEADS = 14000;
const WIDTH = [.0022, .00145, .0012, .0011, .0118, .0021];

const LENS = `
uniform mat4 uView,uProj; uniform vec2 uRes; uniform float uFocal,uIris,uNear; // focal: pixels per unit at distance 1; iris: blur in pixels per 1/distance; near: 1/focus distance
float coc(float d){ return min(uIris*abs(1./d-uNear), uRes.y*.03); }`;

export function makeSilk() {
  const strip = []; for (let i = 0; i <= SEG; i++) strip.push(i / SEG, -1, i / SEG, 1);
  const thread = program(`in vec2 p; in vec4 a; in vec4 b; in vec4 c; out vec3 w; out vec3 tn; out float e; out float s; flat out vec4 k; out float hw; out float exc; uniform vec3 uEye; uniform float uWidth[6];` + LENS + `
    void main(){
      float t=p.x, u=1.-t; w=u*u*a.xyz+2.*u*t*b.xyz+t*t*c.xyz; tn=2.*u*(b.xyz-a.xyz)+2.*t*(c.xyz-b.xyz); if(dot(tn,tn)<1e-12) tn=c.xyz-a.xyz+vec3(1e-6,0,0); tn=normalize(tn);
      vec4 v=uView*vec4(w,1.); float d=max(-v.z,.02), px=uWidth[int(a.w)]*uFocal/d*.5*(a.w>4.1&&a.w<4.3?.2+.8*sqrt(t):a.w>4.3&&a.w<4.5?.2+.8*sqrt(1.-t):1.), cc=coc(d); hw=max(px,.62)+cc; e=p.y*(hw+.8); s=mix(b.w,c.w,t); exc=c.w;
      k=vec4(a.w,b.w,px,min(1.,(px+.22)/hw));
      vec4 h=uProj*v, h2=uProj*uView*vec4(w+tn*.002,1.); vec2 q=h2.xy/h2.w-h.xy/h.w; q=normalize(q*uRes+vec2(1e-6,0)); h.xy+=vec2(-q.y,q.x)*p.y*(hw+.8)*2./uRes*h.w; gl_Position=h; }`,
    `in vec3 w; in vec3 tn; in float e; in float s; flat in vec4 k; in float hw; in float exc; out vec4 o;
    uniform vec3 uEye,uKey,uKeyCol,uAmb,uMist; uniform float uDew,uGain,uTime,uWords;
    void main(){
      vec3 V=normalize(uEye-w), T=normalize(tn), H=uKey+V; float hl=length(H); vec3 h=H/max(hl,1e-3); float c=dot(T,h), near=max(dot(-V,uKey),0.);
      float cone=pow(max(1.-c*c,0.),26.), sheen=pow(max(1.-c*c,0.),4.);
      vec3 hue=.5+.5*cos(6.2832*(hl*2.6+k.y*.07+c*2.2+vec3(0,.33,.67)));
      vec3 lit=uKeyCol*(cone*(.10+.5*pow(near,10.))*mix(vec3(1.),hue*1.9,.55)+sheen*.02+.05*pow(near,24.));
      vec3 col=lit+uAmb*.55+uMist*.22+uKeyCol*.016; float cov, al=.22;
      if(k.x>3.5&&k.x<4.5){ // lettering: a ribbon of zigzag
        float x=e/hw, w1=noise(vec2(s*34.,k.y*.01))-.5, z=sin(s*300.+w1*5.)*.72, px=1.4/max(k.z,1.), body=smoothstep(1.,.35,abs(x)), st=0.;
        for(int i=0;i<4;i++){ float f=float(i), y=(f-1.5)*.42+(noise(vec2(s*26.,f*7.))-.5)*.62; st=max(st,smoothstep(.09+px,.02,abs(x-y))); }
        st=max(st,smoothstep(.10+px,.02,abs(x-z))*.8); float soft=clamp((hw-k.z-.62)/9.,0.,1.);
        cov=mix(body*.78,max(st*.95,body*.26),smoothstep(2.6,5.,k.z)*(1.-soft)); col=(uAmb*1.25+uMist*.75+uKeyCol*(.06+.30*pow(near,6.)))*(1.+uDew*.5); al=.55; o=vec4(col*cov*uGain,al*cov)*min(1.,k.w*1.4)*(1.-soft*.94)*uWords; return;
      }
      float x=abs(e)/hw; cov=k.z>1.5?smoothstep(1.,1.-1.5/hw,x)*(.45+.55*sqrt(max(1.-x*x,0.))):exp(-x*x*2.2);
      if(k.x<.5) col*=1.35; if(k.x>4.5) col=col*1.6+uKeyCol*(.09+.9*exp(-pow((fract(uTime*.21)*2.6-1.3+w.y)*7.,2.)))*(.55+.45*k.w); // a glint slides down the first line if(k.x>1.5&&k.x<2.5) col*=.85+uDew*.5;
      o=vec4(col*uGain,al)*cov*k.w; }`);
  const tb = buffer(MAX * 48, gl.DYNAMIC_DRAW), data = new Float32Array(MAX * 12);
  const tv = vao([[buffer(new Float32Array(strip)), 2, [[thread.at('p'), 2, 0]]], [tb, 12, [[thread.at('a'), 4, 0, 1], [thread.at('b'), 4, 4, 1], [thread.at('c'), 4, 8, 1]]]]);

  const bead = program(`in vec2 p; in vec4 a; in vec4 b; out vec2 q; flat out vec4 k; flat out vec2 v0; flat out vec2 g0; flat out vec2 g1; flat out vec2 g2; flat out vec2 m; flat out vec3 flatc; uniform vec3 uSunV; uniform sampler2D uEnv;` + LENS + `
    float bend(float r,float n){ return 2.*(asin(r)-asin(r/n)); }
    float aim(float d,float n){ float lo=0.,hi=.999; for(int i=0;i<9;i++){ float x=(lo+hi)*.5; if(bend(x,n)<d) lo=x; else hi=x; } return lo; }
    void main(){
      vec4 v=uView*vec4(a.xyz,1.); float d=-v.z, rp=a.w*uFocal/max(d,.02), cc=coc(max(d,.02));
      if(d<.05||rp<.05||rp*rp/(rp+cc)<.05){ gl_Position=vec4(2,2,2,1); return; }
      float R=rp+cc+1.; q=p*R; k=vec4(rp,cc,b.x,b.y); m=b.zw; vec3 r=normalize(v.xyz); v0=r.xy/max(length(r.xy),1e-5)*acos(clamp(-r.z,-1.,1.));
      vec2 s=uSunV.xy/max(length(uSunV.xy),1e-5)*acos(clamp(-uSunV.z,-1.,1.))-v0; float sl=length(s); vec2 sd=-s/max(sl,1e-4);
      g0=sd*aim(sl,1.318); g1=sd*aim(sl,1.333); g2=sd*aim(sl,1.350);
      flatc=textureLod(uEnv,v0/3.14159+.5,6.5).rgb;
      vec4 h=uProj*v; h.xy+=p*R*2./uRes*h.w; gl_Position=h; }`,
    `in vec2 q; flat in vec4 k; flat in vec3 flatc; flat in vec2 v0; flat in vec2 g0; flat in vec2 g1; flat in vec2 g2; flat in vec2 m; out vec4 o;
    uniform sampler2D uEnv; uniform vec3 uSunCol,uAway,uZen,uAmb,uMoonCol; uniform float uGain;
    vec3 see(vec2 a,float l){ return textureLod(uEnv,a/3.14159+.5,l).rgb; }
    void main(){
      float rp=k.x, cc=k.y, len=length(q), edge=max(cc,.7), cov=smoothstep(rp+edge,max(rp-edge,0.),len); if(cov<=0.) discard;
      float spread=rp/(rp+cc*.9); spread*=spread;
      if(cc>rp*1.2&&cc>2.5){ // far out of focus: a plain disc
        vec3 f=.5+.5*cos(6.2832*(k.w+m.y+vec3(0,.33,.67))); float e=min(rp*rp*.08,2.6)/(1.+cc*cc*.10);
        o=vec4((flatc*spread+(uSunCol*2.6+uMoonCol)*e*mix(vec3(1.),f*1.6,m.y>0.?.35:0.)*(1.+m.x*5.))*cov*k.z,cov*k.z*spread)*uGain; return; }
      vec2 p=q/(rp+cc*.6); float r=min(length(p),.995); vec2 dir=-p/max(length(p),1e-4);
      float ti=asin(r), l=log2(170./rp+cc*4.)-.4; vec3 c;
      c.r=see(v0+dir*2.*(ti-asin(r/1.318)),l).r; c.g=see(v0+dir*2.*(ti-asin(r/1.333)),l).g; c.b=see(v0+dir*2.*(ti-asin(r/1.350)),l).b;
      float ct=cos(ti), F=.02+.98*pow(1.-ct,5.); c=c*(1.-F)*(1.-F)*(.82+.18*ct)+F*mix(uAway,uZen,.5)*.8;
      // the sky behind us, reflected as a soft window near the top
      vec2 w=p-vec2(-.34,.46); c+=(uAway*.5+uZen*.5)*.16*smoothstep(.34,.0,length(w*vec2(1.,1.5)));
      // the sun, once per colour
      float s=max(rp*.055,.75), sr=s+cc*1.15, e=min(rp*rp*.08,2.6)/(1.+cc*cc*.10); vec3 z=vec3(length(p-g0),length(p-g1),length(p-g2))*(rp+cc*.6);
      vec3 spark=mix(exp(-z*z/(s*s)),smoothstep(vec3(sr+1.),vec3(sr-1.),z),smoothstep(.6,2.,cc)); // in focus a point, out of focus a disc
      vec3 fire=.5+.5*cos(6.2832*(k.w+m.y+vec3(0,.33,.67)));
      c=c*spread+(uSunCol*2.6+uMoonCol)*spark*e*mix(vec3(1.),fire*1.6,m.y>0.?.35:.0)*(1.+m.x*5.);
      o=vec4(c*uGain*cov*k.z,cov*k.z*spread); }`);
  const bb = buffer(BEADS * 32, gl.DYNAMIC_DRAW), bdata = new Float32Array(BEADS * 8);
  const bv = vao([[buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), 2, [[bead.at('p'), 2, 0]]], [bb, 8, [[bead.at('a'), 4, 0, 1], [bead.at('b'), 4, 4, 1]]]]);

  let nt = 0, nb = 0;
  return {
    get threads() { return nt; }, get beads() { return nb; },
    // Copies the state of the web into the buffers. extra: loose threads [[ax,ay,az],[..],[..],kind,phase]; falling: drops in the air
    load(web, extra, falling, small = 0) {
      const { P, V, curve, live } = web; nt = nb = 0;
      const push = (ax, ay, az, k, bx, by, bz, s, cx, cy, cz, e) => { if (nt < MAX) { data.set([ax, ay, az, k, bx, by, bz, s, cx, cy, cz, e], nt++ * 12); } };
      for (let c = 0; c < curve.length; c++) {
        const [a, m, b, k, s0, s1] = curve[c]; if (!live[s0] || !live[s1]) continue;
        const i = a * 3, j = b * 3; let bx = (P[i] + P[j]) / 2, by = (P[i + 1] + P[j + 1]) / 2, bz = (P[i + 2] + P[j + 2]) / 2;
        if (m >= 0) { bx = 2 * P[m * 3] - bx; by = 2 * P[m * 3 + 1] - by; bz = 2 * P[m * 3 + 2] - bz; }
        push(P[i], P[i + 1], P[i + 2], k, bx, by, bz, c % 97, P[j], P[j + 1], P[j + 2], 0);
      }
      for (const l of web.letters) {
        const n = Math.min(l.pts.length - 1, l.done); if (n <= 0) continue;
        for (let i = 0; i <= Math.ceil(n) && i < l.pts.length; i++) { const q = web.unpin(l.pts[i].pin); q[2] += .004; l.pts[i].p = q; }
        // from the middle of one step to the middle of the next, bending at the point between, so the ribbon has no joints
        const last = Math.min(Math.ceil(n), l.pts.length - 1), K = i => LETTER + (i ? i === last ? .4 : 0 : .2), mid = (a, b) => [(a.p[0] + b.p[0]) / 2, (a.p[1] + b.p[1]) / 2, (a.p[2] + b.p[2]) / 2];
        for (let i = 0; i <= last; i++) { const a = l.pts[i], o = l.pts[i - 1], b = l.pts[i + 1], p = i ? mid(o, a) : a.p, q = i < last ? mid(a, b) : a.p, s0 = i ? (o.s + a.s) / 2 : a.s, s1 = i < last ? (a.s + b.s) / 2 : a.s;
          if (a.sharp) { push(...p, K(i), (p[0] + a.p[0]) / 2, (p[1] + a.p[1]) / 2, (p[2] + a.p[2]) / 2, s0, ...a.p, a.s); push(...a.p, K(i), (q[0] + a.p[0]) / 2, (q[1] + a.p[1]) / 2, (q[2] + a.p[2]) / 2, a.s, ...q, s1); } else push(...p, K(i), ...a.p, s0, ...q, s1); }
        // and the small drops that stick to it
        if (web.dew > .02) for (const d of l.beads) { if (d.i >= n || d.r < small) continue; const g = clamp((web.dew * 1.3 - d.born) / .3); if (g <= 0) continue; const a = l.pts[d.i].p, b = l.pts[d.i + 1].p; bdata.set([a[0] + (b[0] - a[0]) * d.t + d.x, a[1] + (b[1] - a[1]) * d.t + d.y, a[2] + (b[2] - a[2]) * d.t + .006, d.r * Math.cbrt(g), Math.min(1, g * 3), d.ph, 0, d.ph > .6 ? d.ph : 0], nb++ * 8); if (nb > BEADS - 2000) break; }
      }
      for (const [a, b, c, k, s = 0] of extra) push(...a, k, ...b, s, ...c, 0);
      if (web.dew > 0) for (const d of web.bead) {
        if (d.r < small) continue;
        const g = clamp((web.dew * 1.3 - d.born) / .3); if (g <= 0 || d.drop) continue;
        const [a, m, b, , s0, s1] = curve[d.c]; if (!live[s0] || !live[s1]) continue;
        const t = d.t, u = 1 - t, i = a * 3, j = b * 3; let x, y, z, vz;
        if (m >= 0) { const h = m * 3, p = u * (1 - 2 * t), q = 4 * u * t, r = t * (2 * t - 1); x = p * P[i] + q * P[h] + r * P[j]; y = p * P[i + 1] + q * P[h + 1] + r * P[j + 1]; z = p * P[i + 2] + q * P[h + 2] + r * P[j + 2]; vz = V[h + 2]; }
        else { x = u * P[i] + t * P[j]; y = u * P[i + 1] + t * P[j + 1]; z = u * P[i + 2] + t * P[j + 2]; vz = V[i + 2]; }
        const r = d.r * Math.cbrt(g); bdata.set([x, y - r * .35, z + r * .4, r, Math.min(1, g * 3), d.ph, Math.min(1, Math.abs(vz) * .25), d.ph > .6 ? d.ph : 0], nb++ * 8); if (nb >= BEADS - 400) break;
      }
      for (const d of falling) if (nb < BEADS) bdata.set([d.x, d.y, d.z, d.r, 1, .3, .3, 0], nb++ * 8);
      gl.bindBuffer(gl.ARRAY_BUFFER, tb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, nt * 12);
      if (nb) { gl.bindBuffer(gl.ARRAY_BUFFER, bb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, bdata, 0, nb * 8); }
    },
    // u: camera, lens and light, see main.js
    draw(u) {
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      thread.use(u).set({ uWidth: WIDTH }); gl.bindVertexArray(tv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, SEG * 2 + 2, nt);
      if (nb) { bead.use(u); gl.bindVertexArray(bv); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, nb); }
      gl.disable(gl.BLEND);
    },
  };
}
