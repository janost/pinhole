// The printing press: the iron plate (3D) and the final pass that inks everything.
(() => {
const INK = 'const vec3 INK = vec3(.066,.050,.115);\n';

const IRON_VS = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aT; layout(location=3) in vec4 aI;
uniform mat4 uVP, uM; uniform vec3 uBend; uniform float uTwist;
out vec3 vN, vW; out vec2 vT; out vec4 vI;
void main(){
  vec4 w = uM*vec4(aP,1.);
  float k = max(0.,aP.y); w.xz += uBend.xy*k*k*.02 + uBend.z*vec2(sin(k*3.),cos(k*2.3))*k*.01;
  vW = w.xyz; vN = mat3(uM)*aN; vT = aT; vI = aI;
  gl_Position = uVP*w;
}`;

const IRON_FS = INK + `
in vec3 vN, vW; in vec2 vT; in vec4 vI; out vec4 o;
uniform vec3 uEye, uMoonDir; uniform vec3 uTint[4]; uniform sampler2D uRibbon;
uniform float uTime, uSpan, uDelay, uFlowEnd, uGrow, uHeat, uGlow, uRun; uniform vec3 uHeatCol, uRunCol;
// lines at a constant pitch on paper: doubles up in octaves as the camera closes in
float rule(float c, float tone){
  float fw = max(fwidth(c), 1e-5), l = log2(1./(fw*4.6)), f = exp2(floor(l)), t = fract(l);
  float a = abs(fract(c*f)-.5), b = abs(fract(c*f+.5)-.5), px = fw*f;
  a = .5-a; b = .5-b;
  float w = tone*.5;
  float A = clamp((w-a)/px+.5,0.,1.), B = clamp((w*1.-b)/px+.5,0.,1.)*smoothstep(0.,.7,t);
  return clamp(max(A,B),0.,1.);
}
vec4 smell(float age){ return texture(uRibbon, vec2(fract((uTime-age)/uSpan),.5)); }
vec3 hot(float t){ return mix(mix(vec3(.62,.06,.10), vec3(1.,.36,.10), smoothstep(.0,.5,t)), vec3(1.,.93,.55), smoothstep(.45,1.,t)); }
void main(){
  if(vI.z > uGrow) discard;
  vec3 n = normalize(vN), v = normalize(uEye-vW);
  int mat = int(vI.x+.5);
  if(dot(n,v)<0. && mat!=0) n = -n;
  float nv = max(dot(n,v),0.);
  float key = max(dot(n, normalize(vec3(-.55,.62,.56))),0.), rim = max(dot(n, uMoonDir),0.);
  float sp = pow(max(dot(reflect(-normalize(vec3(-.55,.62,.56)),n),v),0.),22.);
  vec3 paper, col; float tone;
  float hh = clamp(uHeat*1.35,0.,1.); vec3 fire = mix(uHeatCol, vec3(1.,.98,.88), smoothstep(.86,1.,uHeat)*.75);
  if(mat==0){                         // wrought bar: solid ink, one lit edge
    float aa = max(fwidth(vT.y),1e-4), strip = clamp((vT.y-.58)/aa+.5,0.,1.);
    float lit = smoothstep(.55,.66,rim), k = smoothstep(.74,.84,key);
    paper = mix(vec3(.74,.88,.52), vec3(1.,.86,.80), step(k,lit));
    col = mix(INK, paper, max(lit*mix(strip,1.,smoothstep(.75,.95,rim)*.5), k*.75*strip));
    col = mix(col, mix(fire, INK, clamp((.20-vT.y)/aa+.5,0.,1.)), hh);
  } else if(mat==1 || mat==4){        // turned iron: ruled lines
    tone = 1.02-.62*key*key-.75*pow(rim,1.6)-.8*sp;
    paper = mix(vec3(.72,.86,.60), vec3(1.,.86,.80), smoothstep(.1,.5,rim));
    paper = mix(paper, fire, hh); tone = mix(tone, .55-.5*key, hh*.8);
    col = mix(paper, INK, rule(vT.x, clamp(tone,.12,1.02)));
    if(mat==4 && vI.w>.5){            // inside of the horn
      paper = mix(vec3(.98,.60,.42), vec3(1.,.90,.70), smoothstep(uFlowEnd-.12,uFlowEnd,vI.y));
      col = mix(paper, INK, rule(vT.x, mix(1.,.10,smoothstep(uFlowEnd-.34,uFlowEnd-.02,vI.y))));
    }
    if(mat==4){                       // the flue shows what is in it
      vec4 s = smell(uDelay*clamp(vI.y/uFlowEnd,0.,1.));
      float win = s.a*smoothstep(.12,.45,nv);
      col = mix(col, s.rgb*(1.-.35*rule(vT.x,.35*(1.-key))), win);
    }
  } else if(mat==5){                  // gilt
    paper = mix(vec3(1.,.80,.22), fire, hh);
    tone = (.80-.62*key-.45*rim-.8*sp)*(vI.w>.5?.30:mix(1.,.55,hh));
    col = mix(paper, INK, rule(vT.x+vT.y*.02, clamp(tone,.05,.95)));
    if(vI.w>.5) col = mix(vec3(1.,.80,.22), vec3(1.,.95,.62), smoothstep(.4,.8,key+sp))*mix(.42,1.,smoothstep(.12,.45,max(key,rim*.9)));
  } else if(mat==3){                  // the retort
    float a = vT.y*6.28318, h = vT.x;
    float age = .10+.55*abs(sin(h*2.1+.5*sin(a*2.+uTime*1.7)+uTime*.6))+.12*sin(a*3.-uTime*2.3+h*4.);
    vec4 s = smell(max(.02,age));
    paper = mix(vec3(.30,.62,.50), vec3(.86,.96,.66), sp+.45*key);
    tone = .62-.45*key-.5*rim+.35*pow(1.-nv,2.);
    col = mix(paper, INK, rule(h, clamp(tone,.06,.95)));
    col = mix(col, s.rgb, s.a*.94*uGlow*smoothstep(.05,.3,nv));
    col = mix(col, vec3(1.,.98,.9), smoothstep(.55,.7,sp));
  } else {                            // cloth and stone
    int ti = int(vI.w+.5);
    paper = mat==6 ? vec3(.88,.90,.70) : uTint[min(ti,1)];
    if(ti==2) paper = uTint[2];
    if(ti==4) paper = uTint[3];
    if(ti==3) paper = mix(uTint[0], uTint[3], step(.5,fract(vT.x*11.)));
    tone = .66-.70*key*key-.55*rim-.10*sp+.30*pow(1.-nv,3.);
    col = mix(paper, INK, rule(vT.x, clamp(tone,.0,.94)));
    col = mix(col, INK, smoothstep(.30,.16,nv)*.95);
  }
  // fire: the freshly forged end glows, and so does a struck bar
  float g = uGrow<90. ? exp(-max(0.,uGrow-vI.z)*1.5) : 0.;
  if(g>.01) col = mix(col, hot(g), smoothstep(.02,.35,g));
  if(uRun>-90.){ float r = exp(-pow((vW.x-uRun)/.16,2.))*smoothstep(.12,.06,abs(vI.z-.45)); col = mix(col, uRunCol, r); }
  o = vec4(col,1.);
}`;

const FINAL = INK + BY.NOISE + `
in vec2 uv; out vec4 o;
uniform vec2 uRes; uniform float uDpr, uPitch, uTime, uSpan, uSeed;
uniform sampler2D uMoonG, uDye, uRibbon, uWarp, uIron, uPrev;
uniform vec3 uMoon;          // centre and radius, in screen heights from the middle
uniform float uTurns, uDrawn, uSky, uPlates, uFace;
uniform vec2 uPole;          // where on the map the one line begins
uniform vec4 uShock;         // centre, radius, height
uniform vec2 uShake; uniform float uHorizon;
float line(float ph, float fw, float w){ float d=.5-abs(fract(ph)-.5); float c=clamp((w-d)/fw+.5,0.,1.); return mix(c, clamp(w*2.,0.,1.), smoothstep(.55,1.,fw)); }
vec4 soft(sampler2D t, vec2 u){ // smooth cubic read, so bands bend instead of kinking
  vec2 s=vec2(textureSize(t,0)), p=u*s-.5, i=floor(p), f=p-i;
  vec2 w0=(1.-f)*(1.-f)*(1.-f)/6., w1=(4.-6.*f*f+3.*f*f*f)/6., w3=f*f*f/6., w2=1.-w0-w1-w3;
  vec2 g0=w0+w1, g1=w2+w3, h0=(i-.5+w1/g0)/s, h1=(i+1.5+w3/g1)/s;
  return mix(mix(texture(t,vec2(h1.x,h1.y)),texture(t,vec2(h0.x,h1.y)),g0.x),mix(texture(t,vec2(h1.x,h0.y)),texture(t,vec2(h0.x,h0.y)),g0.x),g0.y);
}
vec3 skyInk(float y){ // one drum, four inks, bleeding into each other
  vec3 c = mix(vec3(.98,.93,.36), vec3(.70,.84,.30), smoothstep(-.42,-.16,y));
  c = mix(c, vec3(.20,.66,.50), smoothstep(-.22,.12,y));
  return mix(c, vec3(.06,.38,.42), smoothstep(.05,.50,y));
}
void main(){
  float asp = uRes.x/uRes.y, px = 1./uRes.y;
  vec2 P = (uv-.5)*vec2(asp,1.) + uShake;
  // a sneeze is a ring that shoves the whole print outwards as it passes
  vec2 sd = P-uShock.xy; float sl = length(sd)+1e-4;
  float ring = exp(-pow((sl-uShock.z)/.11,2.)) - .45*exp(-pow((sl-uShock.z+.17)/.10,2.));
  vec2 kick = -sd/sl*ring*uShock.w;
  vec2 S = P+kick, uvS = S/vec2(asp,1.)+.5;
  vec2 W = texture(uWarp, uvS).xy;
  float limb = smoothstep(1., 1.45, length(S-uMoon.xy)/uMoon.z), wm = mix(.5,.24,uFace);
  vec2 Q = S+W*mix(wm,1.,limb);

  // --- sky: ruled lines that part around the Moon like water round a stone
  vec2 m = Q-uMoon.xy; float r = length(m), R = uMoon.z;
  float rr = max(r, R*.97);
  float psi = Q.y - .62*m.y*R*R/(rr*rr);
  float yy = (uv.y-.5)+kick.y*.5+W.y*.35;
  vec3 tint = skyInk(yy);
  float ph = psi*uRes.y/(uPitch*uDpr), fw = fwidth(ph), w = .3, ss = 0., drawn = 1.;
  if(r > R*.93){ // no point ruling the sky behind the Moon
    float cl = fbm(vec2(Q.x*1.5+uTime*.006, psi*5.2)+3.), cl2 = vnoise(vec2(Q.x*4.+uTime*.012, psi*15.))*.62+vnoise(vec2(Q.x*9., psi*31.))*.36;
    float dark = mix(.17,.72,smoothstep(-.44,.42,yy));
    dark += (smoothstep(.40,.70,cl)-.45)*-.42*smoothstep(-.42,-.05,yy) + (cl2-.48)*.24;
    dark = mix(dark, dark*.42, exp(-max(0.,r-R)*7.)*.9);
    // stars are places where the graver was lifted
    vec2 sc = Q*13.; vec2 si = floor(sc); float sh = hash(si+uSeed);
    if(sh>.80){
      vec2 sp = fract(sc)-.5-(hash2(si+3.)-.5)*.6; float tw = .75+.25*sin(uTime*(1.+sh*3.)+sh*90.);
      float st = (.0022+.004*hash(si+9.))*tw*13.;
      ss = max(smoothstep(st,st*.55,length(sp)), smoothstep(1.,.0,abs(sp.x)/(st*3.4))*smoothstep(.030,.0,abs(sp.y))+smoothstep(1.,.0,abs(sp.y)/(st*3.4))*smoothstep(.030,.0,abs(sp.x)));
      ss *= smoothstep(-.12,.10,yy)*smoothstep(R*1.02,R*1.12,r);
    }
    w = clamp(dark,.05,.88)*.5*(1.-ss);
    drawn = smoothstep(0.,.02, uSky*1.6-hash(vec2(floor(ph),7.))*.55-uv.x);
  }
  vec3 col = mix(vec3(.90,.94,.80), tint, uPlates);
  col = mix(col, vec3(1.,.98,.80), clamp(ss,0.,1.)*uPlates);
  col = mix(col, INK, line(ph,fw,w)*drawn*smoothstep(R*.985,R*.992,r));

  // --- far hills
  float hx = S.x*1.0+W.x*.3;
  if(S.y < uHorizon+.16) for(int k=0;k<2;k++){
    float fk = float(k);
    float hy = uHorizon + .050 - fk*.055 + (.17-.07*fk)*(fbm(vec2(hx*(1.5+fk*.9)+11.3*fk+4.,2.+fk))-.5) + .006*vnoise(vec2(hx*90.,fk))*step(.45,vnoise(vec2(hx*7.,5.+fk)));
    float d = hy-(S.y+W.y*.2);
    float in_ = clamp(d*uRes.y+.5,0.,1.);
    float hp = (d + .10*(fbm(vec2(hx*5.,d*9.+fk))-.5)*.6)*uRes.y/(uPitch*.92*uDpr);
    float hl = line(hp,fwidth(hp),mix(.20,.26,fk)-d*.5+.10*vnoise(vec2(hx*16.,d*50.)));
    vec3 hc = mix(vec3(.90,.94,.80), mix(vec3(.62,.80,.36),vec3(.22,.58,.42),fk), uPlates);
    col = mix(col, mix(hc,INK,max(hl,1.-smoothstep(0.,1.8*uDpr,d*uRes.y))), in_*smoothstep(0.,.1,uSky*1.3-uv.x));
  }

  // --- the Moon: one line, wound out from the tip of the nose
  vec2 mq = S-uMoon.xy + W*wm; float mr = length(mq)/R;
  float disc = clamp((1.-mr)*R*uRes.y+.5,0.,1.);
  vec2 off = vec2(-1.6,1.2)*uDpr*px;           // the pink plate never quite registers
  float pdisc = clamp((1.-length(mq+off)/R)*R*uRes.y+.5,0.,1.);
  vec4 g = texture(uMoonG, mq/R/2.1+.5);
  vec2 mp = g.xy-uPole; float mR = length(mp);
  float a1 = atan(mp.y,mp.x)/6.2831853, a2 = atan(-mp.y,-mp.x)/6.2831853+.5;
  float p1 = mR*uTurns-a1, p2 = mR*uTurns-a2;
  float mfw = min(fwidth(p1),fwidth(p2));
  float turn = floor(p1+.5)+a1+.5;               // distance along the line, in turns
  float pen = step(turn, uDrawn);
  vec3 skin = mix(vec3(.99,.92,.88), vec3(.96,.70,.62), smoothstep(.45,1.,g.z)*.75);
  skin = mix(skin, vec3(1.,.42,.38), clamp(g.w,0.,1.)*.8);
  col = mix(col, mix(vec3(.90,.94,.80),skin,uPlates), pdisc*max(uPlates, smoothstep(0.,4.,uDrawn-mR*uTurns)));
  float mw = mix(.055,.455,pow(g.z,1.06));
  float ml = line(p1,mfw,mw)*pen*disc;
  ml = max(ml, disc*(1.-smoothstep(1.,2.2,(1.-mr)*R*uRes.y/uDpr))*step(.98,uDrawn/uTurns/1.35));
  col = mix(col, INK, ml);
  float nib = exp(-pow(abs(turn-uDrawn)*18.,2.))*step(uDrawn,uTurns*1.6)*smoothstep(.40,.2,abs(fract(p1)-.0-step(.5,fract(p1))))*disc;
  col = mix(col, vec3(.86,.12,.20), clamp(nib,0.,1.));

  // --- the smell
  vec4 dy = soft(uDye, uvS);
  dy.x /= max(dy.y,1e-3);
  float ed = fwidth(dy.y)+1e-4, al = clamp((dy.y-.36)/ed+.5,0.,1.);
  if(al>0.){
    float t = (uTime-dy.x)/uSpan, ga1 = fwidth(dy.x), dx = clamp(ga1/uSpan,0.,.01);
    // magnified ink keeps a hard edge: squeeze the blend between two ribbon texels into one pixel
    float rw = float(textureSize(uRibbon,0).x), ru = t*rw-.5, rf = fract(ru);
    t = (floor(ru)+.5+clamp((rf-.5)/max(ga1/uSpan*rw,.02)+.5,0.,1.))/rw;
    vec4 b = textureGrad(uRibbon, vec2(fract(t),.5), vec2(dx,0.), vec2(0.,0.));
    vec3 c = b.rgb/max(b.a,.02);
    // engraved modelling: fine lines follow the bands, heavier on the lee side
    vec2 ga = vec2(dFdx(dy.x),dFdy(dy.x)); float shade = .5+.5*dot(ga/(length(ga)+1e-6), normalize(vec2(.6,-.8)));
    float lp = dy.x*26., lf = fwidth(lp);
    float ln = line(lp,lf,min(.05+.20*shade, 1.5*uDpr*lf))*(1.-smoothstep(.22,.45,lf))*smoothstep(.002,.008,lf);
    c = mix(c, INK, ln*.85);
    float rimk = 1.-smoothstep(.5,1.7*uDpr,(dy.y-.36)/ed);
    c = mix(c, INK, rimk*.9);
    col = mix(col, c, al*smoothstep(.2,.6,b.a));
  }

  // --- iron
  vec4 fe = texture(uIron, (S+W*.05)/vec2(asp,1.)+.5);
  col = col*(1.-fe.a)+fe.rgb;

  // --- paper
  vec2 g2 = gl_FragCoord.xy/uDpr;
  float grain = vnoise(g2*.9)*.5+vnoise(g2*.31+9.)*.35+vnoise(vec2(g2.x*.02,g2.y*.7))*.15;
  col += (grain-.5)*.085;
  col *= 1.-.16*dot(uv-.5,uv-.5)*1.6;
  o = vec4(col,1.);
}`;

BY.Press = class {
  constructor(gl) {
    this.gl = gl;
    this.iron = BY.program(gl, IRON_VS, IRON_FS);
    this.final = BY.program(gl, BY.QUAD, FINAL);
  }
  resize(w, h) {
    const gl = this.gl;
    this.w = w; this.h = h;
    if (this.ms) { gl.deleteFramebuffer(this.ms.fb); gl.deleteRenderbuffer(this.ms.c); gl.deleteRenderbuffer(this.ms.d); this.plate.free(); }
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), fb = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
    gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    this.ms = { fb, c, d };
    this.plate = BY.target(gl, w, h, 'rgba8');
  }
  beginIron(shared) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.fb);
    gl.viewport(0, 0, this.w, this.h);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    BY.use(gl, this.iron, shared);
  }
  draw(mesh, model, vals) {
    const gl = this.gl, l = this.iron.loc;
    gl.uniformMatrix4fv(l.uM.at, false, model);
    for (const k in vals) {
      const u = l[k], v = vals[k];
      if (!u) continue;
      v.length ? (u.type === gl.FLOAT_VEC3 ? gl.uniform3fv(u.at, v) : gl.uniform1fv(u.at, v)) : gl.uniform1f(u.at, v);
    }
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
  }
  endIron(vao) {
    const gl = this.gl;
    gl.bindVertexArray(vao);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.plate.fb);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }
  print(vals) { BY.pass(this.gl, this.final, vals, null, this.w, this.h); }
};
})();
