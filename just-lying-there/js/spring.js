'use strict';
// The meadow close up: grass and flowers around the place where Ott stood.
JLT.Spring = (() => {
  const { gl, program } = JLT.G, { noise, tile, env } = JLT.GLSL;
  const S = {}, BLADES = 95000, HEADS = 2600;
  const PLACE = `
uniform vec2 uAt; uniform sampler2D uH; uniform float uGrow; uniform vec4 uKeep;
vec3 spot(uint id, float R, out float near){ vec3 r = h33(id); float a = r.x*6.2832, d = R*pow(r.y, .72); vec2 p = uAt + vec2(cos(a), sin(a))*d; near = d; return vec3(p.x, textureLod(uH, landUV(p), 0.).r, p.y); }
vec2 gust(vec2 p){ float g = vnoise(p*.11 + uTime*vec2(.55,.32)); float f = sin(uTime*2.6 + p.x*1.9 + p.y*1.3); return vec2(.8,.45)*(g*.75 - .18 + f*.06); }
`;
  const GRASS = program('grass', noise + env + PLACE + `
uniform mat4 uVP; out vec3 vP, vN; out vec2 vK;
void main(){ uint id = uint(gl_InstanceID); float near; vec3 b = spot(id+1000u, 34., near); vec3 r = h33(id*3u+7u);
  int v = gl_VertexID; float t = float(v/2)/3.; float sd = (v&1)==0 ? -1. : 1.; if(v == 6) sd = 0.;
  float hgt = (.11 + .26*r.x*r.x + .13*vnoise(b.xz*.4))*clamp(uGrow*1.7 - r.y*.7, 0., 1.); float wd = mix(.0075,.015,r.z)*(1.+near*.055);
  hgt *= mix(.38, 1., smoothstep(.55, 1.5, length((b.xz-uKeep.xy)*vec2(.75,1.))));
  float a = r.y*6.2832; vec2 dir = vec2(cos(a), sin(a)); vec2 bend = dir*(.25+.5*r.z) + gust(b.xz)*1.5; vec3 p = b + vec3(bend.x*hgt*t*t*.7, hgt*(t - .18*t*t*length(bend)), bend.y*hgt*t*t*.7);
  vec2 side = vec2(-dir.y, dir.x); p.xz += side*sd*wd*(1.-t*t*.85); p.y -= .02; vP = p; vN = normalize(vec3(dir.x*.6 + side.x*sd*.4, .8, dir.y*.6 + side.y*sd*.4)); vK = vec2(t, r.z); gl_Position = uVP*vec4(p-uCam,1.); if(uGrow <= 0.) gl_Position = vec4(9.); }`, env + `
in vec3 vP, vN; in vec2 vK; out vec4 o; void main(){ vec3 n = normalize(vN), v = normalize(vP-uCam); vec3 a = mix(vec3(.045,.095,.018), mix(vec3(.105,.205,.030), vec3(.20,.25,.055), vK.y), vK.x); float vis = sunVis(vP);
  float tr = pow(max(dot(v, uSunDir),0.), 3.); vec3 c = a*(uSunCol*vis*(.35+.65*max(dot(n,uSunDir),0.)) + uSunCol*vis*vec3(.9,1.1,.25)*tr*1.4*vK.x + skyAmbient(n)*mix(.35,1.,vK.x)); o = vec4(aerial(c, vP),1.); }`);
  const HEAD = program('head', noise + env + PLACE + `
uniform mat4 uVP; out vec3 vP, vN; out vec2 vQ; flat out vec4 vK; flat out float vStem;
void main(){ uint id = uint(gl_InstanceID); float near; vec3 b = spot(id+900000u, 34., near); vec3 r = h33(id*5u+3u); float cl = vnoise(b.xz*.42+11.); float sp = floor(fract(cl*1.7 + r.x*.35)*5.);
  float g = clamp(uGrow*2.2 - 1. - r.y*.35, 0., 1.); g = g*g*(3.-2.*g); if(length((b.xz-uKeep.xy)*vec2(.7,1.)) < 1.0) g = 0.; float hg = (.16+.22*r.x)*g; vec2 w = gust(b.xz)*hg*.9; vec3 top = b + vec3(w.x, hg, w.y);
  vK = vec4(sp, r); vec3 e = normalize(uCam - top);
  if(gl_VertexID < 6){ vStem = 0.; vec2 q = vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1))[gl_VertexID]; vec3 n = normalize(vec3(w.x*1.5+(r.y-.5)*.9, 1., w.y*1.5+(r.z-.5)*.9) + e*.95); vec3 x = normalize(cross(n, vec3(.3,.1,1.))), y = cross(n,x); float s = mix(.026,.050,r.z)*g*(sp==2.?1.25:1.); vec3 p = top + (x*q.x + y*q.y)*s + n*dot(q,q)*s*.18; vP = p; vN = n; vQ = q; }
  else { vStem = 1.; int k = gl_VertexID-6; vec2 q = vec2[6](vec2(-1,0),vec2(1,0),vec2(1,1),vec2(-1,0),vec2(1,1),vec2(-1,1))[k]; vec3 x = normalize(cross(e, vec3(0.,1.,0.))); vec3 p = mix(b, top, q.y) + x*q.x*.0035 - vec3(w.x,0.,w.y)*q.y*(1.-q.y)*.5; vP = p; vN = e; vQ = q; }
  gl_Position = g <= 0. ? vec4(9.) : uVP*vec4(vP-uCam,1.); }`, env + `
in vec3 vP, vN; in vec2 vQ; flat in vec4 vK; flat in float vStem; out vec4 o;
void main(){ vec3 a; float tr = .5; if(vStem > .5) a = vec3(.06,.13,.025); else {
  float r = length(vQ), t = atan(vQ.y, vQ.x) + vK.y*6.28; float sp = vK.x; float n = sp < 1. ? 5. : sp < 2. ? 12. : sp < 3. ? 5. : sp < 4. ? 8. : 6.; float pet = abs(cos(t*n*.5)); float edge = sp==1. ? .72+.28*pow(pet,.6) : .55 + .45*pow(pet, sp==2.?.8:.45); if(r > edge) discard;
  vec3 c0 = sp < 1. ? vec3(1.,.70,.03) : sp < 2. ? vec3(.93,.92,.90) : sp < 3. ? vec3(.055,.085,.78) : sp < 4. ? vec3(.52,.20,.72) : vec3(.92,.20,.30); a = c0*(.62+.45*r)*(.85+.15*pet);
  float ce = sp==2. ? .10 : .26; if(r < ce) a = sp==2. ? vec3(.75,.8,.95) : vec3(.95,.62,.05)*(.7+.5*r/ce); }
  vec3 n = normalize(vN); float vis = sunVis(vP); vec3 v = normalize(vP-uCam); vec3 c = a*(uSunCol*vis*(.30+.75*max(dot(n,uSunDir),0.) + tr*pow(max(dot(v,uSunDir),0.),3.)) + skyAmbient(n)); o = vec4(aerial(c,vP),1.); }`);
  S.draw = (E, cam) => {
    if (!(E.grow > 0)) return; gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(JLT.G.empty);
    const at = JLT.Props.ott, u = { uVP: cam.vp.m, uH: JLT.Land.near.H, uAt: [at[0] + 1.2, at[2] + 1], uGrow: E.grow, uKeep: [at[0] + .3, at[2] + .3, 0, 0] };
    GRASS.use().set(E.env).set(u); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 7, BLADES);
    HEAD.use().set(E.env).set(u); gl.drawArraysInstanced(gl.TRIANGLES, 0, 12, HEADS);
  };
  return S;
})();
