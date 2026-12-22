'use strict';
// Drawing the ground: snow, rock, meadow, and the wound the avalanche leaves.
JLT.Ground = (() => {
  const { gl, program, grid, tri, target, FSQ } = JLT.G;
  const { tile, env } = JLT.GLSL;

  // Snow taken away (r: when, g: depth) and snow put down (b: when, a: depth) by the current avalanche.
  const SCAR = `
uniform sampler2D uScar, uCrack; uniform float uT, uScarOn;
float scarAt(vec2 p, out float off, out float dep){
  vec4 s = texture(uScar, landUV(p));
  float on = uScarOn * (1. - smoothstep(.12, .6, uMelt));
  off = s.g * smoothstep(0., 1.4, uT - s.r) * on;
  dep = s.a * smoothstep(0., 9., uT - s.b) * on;
  return dep - off;
}
`;
  JLT.GLSL.scar = SCAR;

  const TERRAIN = program('terrain', tile + env + SCAR + `
uniform mat4 uVP; uniform vec4 uRect, uDraw, uHole; uniform float uN, uIsFar; uniform sampler2D uH;
out vec3 vP;
void main(){
  float m = uN + 1.; float fi = float(gl_VertexID);
  vec2 g = vec2(mod(fi, m), floor(fi / m)) / uN;
  vec2 p = uDraw.xy + g*uDraw.zw;
  float h = textureLod(uH, (p - uRect.xy)/uRect.zw, 0.).r;
  if(uIsFar < .5){ float a, b; h += scarAt(p, a, b);
    // Debris is lumpy, except right where the hat has to lie.
    if(b > .3 && uDraw.z < 1000.){ float l = vnoise(p/3.4)*.62 + vnoise(p/1.55 + 7.)*.38; h += (l*l*2.4 - .75)*min(b, 2.2)*.62*smoothstep(1.2, 5., length(p - vec2(.6, 620.6))); } }
  else { vec2 o = abs((p - LAND.xy)/LAND.zw - .5); h -= 3.*(1.-smoothstep(.485, .5, max(o.x, o.y))); }
  // Under a finer mesh this one ducks out of sight. Cheaper than discarding pixels.
  if(uHole.z > 0.){ vec2 q = (p - uHole.xy)/uHole.zw; if(q.x>0. && q.x<1. && q.y>0. && q.y<1.) h -= uIsFar < .5 ? 12. : 700.; }
  vP = vec3(p.x, h, p.y);
  gl_Position = uVP * vec4(vP - uCam, 1.);
}`, tile + env + SCAR + `
in vec3 vP; layout(location=0) out vec4 o;
uniform vec4 uRect; uniform sampler2D uH, uNrm; uniform float uIsFar;
uniform vec4 uLamp[4];

vec3 rockAlbedo(vec3 p, vec3 n){
  float strata = vnoise(vec2(p.y/9. + 3.*vnoise(p.xz/70.), p.x/160.)) ;
  float big = vnoise(p.xz/150.), sm = fbm(p.xz/6. + p.y/5., 3);
  vec3 a = mix(vec3(.115,.105,.105), vec3(.235,.205,.180), strata*.7 + sm*.5);
  a = mix(a, vec3(.16,.15,.165), big*.5); a = mix(a, vec3(.25,.215,.13), uMelt*smoothstep(.5,.8,sm+big*.3)*.55);
  return a * (.72 + .5*sm);
}
void main(){
  vec2 uv = (vP.xz - uRect.xy)/uRect.zw;
  vec4 N = texture(uNrm, uv);
  vec3 n = vec3(N.x, 0., N.y); n.y = sqrt(max(.02, 1. - dot(n.xz, n.xz)));
  vec3 v = uCam - vP; float d = length(v); v /= d;
  float px = d * .0011; // metres per pixel, near enough
  float hold = N.z, ao = N.w;
  float rough = 0., cut = 0., wall = 0.;
  vec2 dg = vec2(0.);
  float off = 0., dep = 0.;
  if(uIsFar < .5 && uScarOn > .5) scarAt(vP.xz, off, dep);
  if(off + dep > .004){
    vec2 e = vec2(4., 0.); float a1,b1; 
    float hx = scarAt(vP.xz+e.xy, a1, b1) - scarAt(vP.xz-e.xy, a1, b1), hz = scarAt(vP.xz+e.yx, a1, b1) - scarAt(vP.xz-e.yx, a1, b1);
    dg += vec2(hx, hz)/8.;
    rough = clamp(off*.7 + dep*.5, 0., 1.);
    wall = smoothstep(.12, .5, length(dg)) * smoothstep(.2, 1., off);
  }
  if(uIsFar < .5 && uScarOn > .5 && uT < 12.){
    // The crack: a dark line running through the slab before anything moves.
    vec4 ck = texture(uCrack, landUV(vP.xz));
    float since = (uT - ck.r) * uScarOn;
    float run = ck.g * smoothstep(0., .12, since) * (1.-smoothstep(.2, .9, off));
    float w = .45 + px*2.1; 
    float line = smoothstep(w, 0., ck.b*1.) ;
    cut = run * line * smoothstep(0., .25, since);
  }
  // Wind crust and small relief, fading in as the ground gets close.
  float f1 = smoothstep(9., 1.5, px), f2 = smoothstep(1.6, .2, px), f3 = smoothstep(.12, .01, px), f4 = smoothstep(.012, .0015, px);
  vec2 wq = mat2(.9,.44,-.44,.9)*vP.xz; 
  if(px < 9.){
    vec3 a = vnoised(wq*vec2(1./34., 1./13.)); dg += f1*a.yz*vec2(1./34., 1./13.)*2.2*(1.-rough*.5);
    if(px < 1.6){ vec3 b = vnoised(wq*vec2(1./6.3, 1./2.1) + a.x*2.); dg += f2*b.yz*vec2(1./6.3,1./2.1)*.16;
      if(px < .12){ vec3 c = vnoised(wq*vec2(1.1, 2.6) + b.x), e = vnoised(vP.xz*21.); dg += f3*c.yz*vec2(1.1,2.6)*.012 + f4*e.yz*21.*.0012; } }
  }
  if(rough > .01){
    vec3 r1 = vnoised(vP.xz/7.), r2 = vnoised(vP.xz/2.3 + 5.), r3 = vnoised(vP.xz*1.7);
    dg += rough*(f1*r1.yz/7.*3.2 + smoothstep(3., .5, px)*r2.yz/2.3*1.1 + f2*r3.yz*1.7*.14);
  }
  n = normalize(vec3(n.x - dg.x*n.y, n.y, n.z - dg.y*n.y));
  // Rock takes harder relief than snow.
  float sn = hold; float det = fbm(vP.xz/11., 3) - .45;
  sn = smoothstep(.30, .62, hold + det*.55*smoothstep(12., 2., px));
  sn = max(sn, smoothstep(.72,.9,n.y)*.6*(1.-uMelt));
  vec3 rg = sn < .995 || uMelt > 0. ? vnoised(vP.xz/5. + vP.y/9.) : vec3(.5,0.,0.);
  vec3 rn = normalize(n + (1.-sn)*vec3(rg.y, 0., rg.z)*.55*smoothstep(8.,1.,px));

  // Spring: the snow line climbs, meadow follows.
  float line = mix(-300., 1500., uMelt) + 260.*(fbm(vP.xz/240., 3)-.5) + 170.*(vnoise(vP.xz/43.)-.5) - ao*90.;
  float bare = uMelt > 0. ? smoothstep(line + 24., line - 24., vP.y + (n.y-.8)*-260.) : 0.;
  float grass = bare * smoothstep(1050., 620., vP.y + 180.*(vnoise(vP.xz/90.)-.5)) * smoothstep(.60, .80, n.y);
  sn *= 1. - bare;

  float vis = sunVis(vP);
  float nl = dot(rn, uSunDir);
  vec3 amb = skyAmbient(rn) * mix(ao, 1., .25);
  // Snow: bright, bluish where only the sky reaches it, light bleeding round the edges.
  vec3 sunS = uSunCol * vis * (max(nl, 0.)*.86 + .14*smoothstep(-.35, .6, nl));
  vec3 snowC = mix(vec3(.90,.93,.97), vec3(.80,.86,.95), rough*.35);
  vec3 col = snowC * (sunS + amb * 1.05);
  col += vec3(.02,.06,.13) * (1.-vis) * (1.-uDay) * .55;
  col *= 1. - wall*.35;
  // Sparkle. Grains keep their place; the glint moves with you.
  vec3 spark = vec3(0.);
  float gs = max(px*1.6, .004); float lv = floor(log2(gs/.004)); 
  if(px < 3. && sn > .01) for(int k=0;k<2;k++){
    float s = .004*exp2(lv + float(k)); ivec2 ci = ivec2(floor(vP.xz/s)); uint hh = cell(ci) ^ uint(k*7919);
    vec3 r = h33(hh)*2.-1.; vec3 gn = normalize(n + r*.8);
    vec3 hv = normalize(uSunDir + v); float gl = pow(max(dot(gn, hv), 0.), 420.);
    vec2 fr = fract(vP.xz/s)-.5; gl *= smoothstep(.5, .1, length(fr));
    float wk = k==0 ? 1.-fract(log2(gs/.004)) : fract(log2(gs/.004));
    spark += gl * wk * mix(vec3(1.), .5+.5*cos(6.2832*(r.x + vec3(0.,.33,.67))), .45);
    vec3 hv2 = normalize(normalize(vec3(-.3,.9,-.4)) + v);
    spark += pow(max(dot(gn, hv2), 0.), 500.) * wk * .05 * vec3(.6,.8,1.) * (1.-uDay*.8) * smoothstep(.5, .1, length(fr));
  }
  col += spark * uSunCol * (vis*9.+.2) * smoothstep(3., .3, px) * (1.-rough*.6) * .8;

  // Rock, with snow dust in the cracks.
  if(sn < .995){
  vec3 ra = rockAlbedo(vP, rn);
  ra = mix(ra, vec3(.62,.68,.78), (1.-bare)*smoothstep(.5,.85, rn.y + rg.x*.35-.12)*.75);
  vec3 rc = ra * (uSunCol*vis*max(nl,0.) + amb);
  // Meadow.
  if(bare > .001){
    float g1 = fbm(vP.xz/60., 3), g2 = vnoise(vP.xz/3.1), g3 = vnoise(vP.xz*1.9);
    vec3 ga = mix(vec3(.048,.105,.022), vec3(.125,.185,.038), g1*.9 + g2*.25);
    ga = mix(ga, vec3(.21,.185,.07), smoothstep(.0, .5, vP.y/1300. + g1*.3 - .30)*.7);
    ga *= .75 + .5*g3*smoothstep(1., .1, px) + .1;
    float wet = smoothstep(80., 0., abs(vP.y + (n.y-.8)*-260. - line)); 
    ga = mix(ga, vec3(.13,.105,.06), wet*.75);
    vec3 gc = ga * (uSunCol*vis*(max(nl,0.)*.85+.15) + amb*1.1);
    gc += ga * vec3(1.,1.2,.4) * uSunCol * vis * pow(max(dot(-v, uSunDir),0.),3.)*.5;
    rc = mix(rc, gc, grass);
  }
  col = mix(rc, col, sn);
  }
  col = mix(col, vec3(.05,.085,.17)*(uSunCol*vis*.3 + amb), cut*.85);
  // Windows and lamps in the valley.
  for(int i=0;i<4;i++){ vec3 L = uLamp[i].xyz - vP; float r2 = dot(L,L); col += snowC * vec3(1.,.52,.18) * uLamp[i].w * max(dot(n, L)/sqrt(r2), 0.) / (r2 + 6.) * (1.-uDay); }
  o = vec4(aerial(col, vP), 1.);
}`);

  const SKY = program('sky', `out vec2 uv; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); uv = p*2.-1.; gl_Position = vec4(uv, 1., 1.); }`, tile + env + `
in vec2 uv; out vec4 o; uniform vec3 uF, uR, uU; uniform vec2 uTan; uniform vec3 uMoon; uniform sampler3D uVol;
void main(){
  vec3 d = normalize(uF + uR*uv.x*uTan.x + uU*uv.y*uTan.y);
  vec3 c = skyColor(d);
  // High cirrus, lit from under by a sun that has not reached the valley.
  if(d.y > .02){
    vec2 q = d.xz/(d.y+.12); q += vec2(uTime*.0009, uTime*.0004);
    float w = texture(uVol, vec3(q*.11, .3)).r, s = texture(uVol, vec3(q*vec2(.30,.09)+w*.12, .7)).g;
    float ci = smoothstep(.46, .86, w*.62 + s*.50) * smoothstep(.02,.22,d.y) * smoothstep(1.2,.3,d.y);
    float pro = dot(normalize(d.xz), normalize(uSunDir.xz));
    vec3 cc = mix(mix(vec3(.95,.50,.46), vec3(1.7,.75,.35), smoothstep(-.4,1.,pro)), vec3(1.25), uDay);
    c = mix(c, cc, ci*mix(.42, .50, uDay));
  }
  // Stars that have not noticed yet.
  if(uDay < .9){
    vec3 a = abs(d); vec2 q; float f; if(a.x>a.y&&a.x>a.z){q=d.yz/d.x;f=1.;}else if(a.y>a.z){q=d.xz/d.y;f=2.;}else{q=d.xy/d.z;f=3.;}
    q = q*110.; ivec2 ci = ivec2(floor(q)) + ivec2(int(f)*977 + (d.x+d.y+d.z>0.?0:5000)); vec2 h = h22(ci); float b = h21(ci+91);
    float r = length(fract(q)-.5-(h-.5)*.7); float tw = .75+.25*sin(uTime*(2.+5.*h.x)+h.y*40.);
    c += vec3(.8,.9,1.)*smoothstep(.985, 1., b)*smoothstep(.09, .0, r)*tw*1.5*smoothstep(.25,.7,d.y)*(1.-uDay);
  }
  // The full moon goes down as the sun comes up.
  float md = acos(clamp(dot(d, uMoon), -1., 1.)); float R = .0165;
  vec3 mr = normalize(cross(uMoon, vec3(0.,1.,0.))), mu = cross(mr, uMoon);
  vec2 mq = vec2(dot(d, mr), dot(d, mu))/R;
  float disc = smoothstep(1.02, .97, length(mq));
  float mare = fbm(mq*1.1+21.4, 5); 
  vec3 mc = mix(vec3(1.05,.98,.88), vec3(.60,.60,.64), smoothstep(.36,.66,mare)) * (.82+.18*sqrt(max(0.,1.-dot(mq,mq))));
  c = mix(c, mc*mix(1.35,.8,uDay), disc*mix(.93,.0,uDay));
  c += vec3(.75,.62,.60)*(.020/(1.+pow(md/.03,2.)) + .05*exp(-md*9.))*(1.-uDay)*(1.-disc*.8);
  // Sun.
  float sd = dot(d, uSunDir);
  c += uSunCol * (smoothstep(.99989,.99995,sd)*30. + .25*pow(max(sd,0.),900.) + .05*pow(max(sd,0.),60.));
  o = vec4(c, 1.);
}`);

  const FOG = program('fog', FSQ, env + JLT.GLSL.fogBake);
  let gBig, gFar, gPatch, fog;
  const G = {};
  G.init = () => { gBig = grid(512); gFar = grid(320); gPatch = grid(255); fog = target(64, 64, ['rgba16f']); G.fog = fog.c[0]; };
  G.haze = (E) => { gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); fog.bind(); FOG.use().set(E.env); tri(); };

  G.draw = (E, cam) => {
    const L = JLT.Land;
    const P = TERRAIN.use().set(E.env).set(E.scar).set({ uVP: cam.vp.m, uCrack: E.scar.uCrack, uLamp: E.lamps, uTile: E.tile });
    // A finer patch rides under the camera; the coarse mesh leaves a hole for it.
    const s = 8, size = 384, cx = Math.round(cam.focus[0] / 32) * 32, cz = Math.round(cam.focus[2] / 32) * 32;
    const x0 = JLT.clamp(cx - size / 2, L.RECT[0] + s, L.RECT[0] + L.RECT[2] - size - s), z0 = JLT.clamp(cz - size / 2, L.RECT[1] + s, L.RECT[1] + L.RECT[3] - size - s);
    P.set({ uH: L.near.H, uNrm: L.near.N, uRect: L.RECT, uIsFar: 0 });
    P.set({ uDraw: [x0, z0, size, size], uHole: [0, 0, 0, 0], uN: 255 }); gPatch.draw();
    P.set({ uDraw: L.RECT, uHole: [x0 + 6, z0 + 6, size - 12, size - 12], uN: 512 }); gBig.draw();
    P.set({ uH: L.far.H, uNrm: L.far.N, uRect: L.FAR, uDraw: L.FAR, uIsFar: 1, uN: 320, uHole: [L.RECT[0] + 90, L.RECT[1] + 90, L.RECT[2] - 180, L.RECT[3] - 180] }); gFar.draw();
  };
  G.sky = (E, cam) => {
    const t = Math.tan(cam.fov / 2);
    SKY.use().set(E.env).set({ uF: cam.vp.f, uR: cam.vp.r, uU: cam.vp.u, uTan: [t * cam.vp.aspect, t], uMoon: E.moon, uVol: E.vol, uTile: E.tile });
    gl.depthFunc(gl.LEQUAL); gl.depthMask(false); tri(); gl.depthMask(true); gl.depthFunc(gl.LESS);
  };
  return G;
})();
