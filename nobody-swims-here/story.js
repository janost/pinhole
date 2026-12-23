// The last day of the season, in bars of music. Each act says who is in the pool, where to look, and what comes over the tannoy.
const Story = (() => {
  const { Swimmer, drill, touch } = Show;
  const ACTS = [['title', 11, 0], ['lengths', 27, 0], ['crowd', 28, 16], ['gala', 50, 30], ['golden', 23, 0], ['night', 42, 28], ['goodnight', 17, 0]].map(([name, bars, tune]) => ({ name, bars, tune }));
  let sum = 0; for (const a of ACTS) { a.start = sum; sum += a.bars; } const bars = sum, at = n => ACTS.find(a => a.name === n).start;
  const act = b => ACTS.findLast(a => b >= a.start) || ACTS[0];
  const TI = at('title'), LE = at('lengths'), CR = at('crowd'), GA = at('gala'), GO = at('golden'), NI = at('night'), GN = at('goodnight');

  // [bar, words]. "nobody" is a person throughout.
  const LINES = [
    [TI + 3.2, 'Good morning. The pool is open.'], [TI + 7.2, 'There is nobody in it.'],
    [LE + 4, 'Nobody is doing her lengths.'], [LE + 11, 'Nobody comes here every morning.'], [LE + 19, 'Nobody swims like that any more.'],
    [CR + 2.6, 'All right. Who did that?'], [CR + 5.4, 'Nobody. I see.'], [CR + 10, 'Nobody has brought a dog.'], [CR + 14.2, 'Nobody is allowed to bring a dog.'], [CR + 20.2, 'That makes nobody, by my count.'],
    [GA + .1, 'Ladies and gentlemen. For one afternoon only, nobody.'], [GA + 49.0, 'Nobody can follow that.'],
    [GO + 4.5, 'The pool is closing. Everybody out, please.'], [GO + 10.5, 'Thank you. That is everybody.'], [GO + 16.5, 'Nobody wants to go home.'],
    [NI + 5.2, 'Would nobody please get out of the pool.'], [NI + 13.2, 'That is not what I meant.'], [NI + 21, 'Nobody can fly.'], [NI + 32, 'Nobody told me it would be like this.'],
    [GN + 1.6, 'Goodnight, nobody.'], [GN + 8.4, 'And thank you for coming.'], [GN + 11.0, 'Somebody had to.'],
  ];

  // ---- the clock ----
  const HOURS = [[0, 11.8], [LE, 12.2], [CR, 13.6], [GA, 15.2], [GA + 48, 17.8], [GO, 19.0], [GO + 6, 19.7], [NI, 20.95], [NI + 5, 21.5], [NI + 12, 22.0], [GN, 22.8], [bars, 23]];
  const track = (keys, b) => { let i = 0; while (i < keys.length - 2 && b >= keys[i + 1][0]) i++; const [a, x] = keys[i], [c, y] = keys[i + 1]; return mix(x, y, smooth(0, 1, (b - a) / (c - a))); };
  const line = (keys, b) => { let i = 0; while (i < keys.length - 2 && b >= keys[i + 1][0]) i++; const [a, x] = keys[i], [c, y] = keys[i + 1]; return mix(x, y, clamp((b - a) / (c - a))); };

  // ---- the gala, and the same people later on, somewhere higher ----
  const GALA = [[GA + 1.2, 'files', 0], [GA + 7, 'star', 1.6], [GA + 13, 'bloom', 1.3], [GA + 18, 'wheels', 1.4], [GA + 23, 'trio', 1.4], [GA + 28, 'spiral', 1.5], [GA + 34, 'zip', 1.5], [GA + 40, 'rose', 1.6], [GA + 47, 'point', .9], [GA + 48, 'burst', .9]];
  const SKY = [[NI + 17, 'star', 1], [NI + 23, 'trio', 1.5], [NI + 29, 'spiral', 1.5], [NI + 35, 'rose', 1.6], [NI + 41.2, 'burst', 1.2]];
  const changes = [...GALA, ...SKY].map(f => Math.round(f[0]));

  // ---- the regulars ----
  let nobody, crowd, theDog, theBall, theRing, pair, bombs;
  const kid = { build: { hip: .105, waist: .092, chest: .112, head: .125, limb: 1.02 } };
  function reset() {
    nobody = new Swimmer({ x: -.6, z: 5.2, s: 2.7, stroke: 'breast', hat: 'petals', suit: true, speed: 1.35, turn: .95, rate: 1 / BAR / 1.25, stay: 1.5 });
    const wander = s => () => { s.goal = [2 + Math.random() * 16, 1.6 + Math.random() * 6.6]; };
    crowd = [[1.9, 'crawl', '', kid, 5.5, 4.2], [1.9, 'crawl', 'hair', kid, 13.2, 6.1], [2.35, 'back', 'cap', {}, 17, 2.6], [1.8, 'fly', '', kid, 8.5, 7.0], [2.4, 'crawl', 'hair', { suit: true }, 3, 7], [1.75, 'breast', 'cap', kid, 15.6, 7.2], [2.4, 'breast', 'petals', { suit: true }, 11, 2.4]].map(([s, stroke, hat, o, x, z], i) => {
      const w = new Swimmer({ ...o, s, stroke, hat, x, z, rot: i * 2.1, speed: stroke === 'back' ? .8 : 1.15, rate: (stroke === 'breast' ? .8 : 1.15) / BAR, turn: 1.5, reach: 1.3, want: 0 }); w.tend = wander(w); w.tend(); w.enter = CR + [1, 2.3, 7, 3.4, 8, 12.4, 9][i]; w.bomb = i !== 2 && i !== 4 && i !== 6; return w;
    });
    theBall = { x: 12.5, z: 4.2, vx: 0, vz: 0, a: 0, r: 0 };
    theDog = new Swimmer({ kind: 'dog', x: 1.2, z: 4.4, s: 2.5, speed: 1.55, turn: 2.4, rate: 1.5, reach: 1.2, want: 0 }); theDog.enter = CR + 8.6;
    theDog.tend = () => { const a = theDog.rot + (Math.random() - .5) * 1.4; theBall.vx = Math.cos(a) * 3.4; theBall.vz = Math.sin(a) * 3.4; touch(theBall.x, theBall.z, .2, -.05); };
    theRing = new Swimmer({ kind: 'ring', x: 14.5, z: 7.4, s: 2.5, stroke: 'float', hat: '', speed: .16, turn: .16, rate: .2, reach: 1.5, want: 0 }); theRing.tend = wander(theRing); theRing.enter = CR + 6;
    pair = { a: 0, turn: 0, spin: .5, x: CX, z: CZ, gap: 0 };
  }
  reset();

  function bomb(x, z, v) { World.splash(x, z, v); touch(x, z, .42 * Math.sqrt(v), -.26 * v); touch(x, z, .16, -.2 * v); Sound.splash(.55 * v); }

  /** Puts everybody for this moment into the light. Returns options for the painter. */
  function people(b, dt, hand) {
    const free = [], A = act(b).name, t = b * BAR;
    // the first one: does her lengths, unless somebody is holding out a hand
    const inNow = b > LE + .2 && b < GA - .5, dance = b > GO - .5 && b < NI + 14;
    nobody.want = inNow ? 1 : 0;
    if (inNow || nobody.a > 0) {
      const asked = hand && hand.age < 2.6; nobody.stay = asked ? .62 * nobody.s : 0; nobody.look = asked ? hand.at : null;
      const lane = b - LE; if (asked) nobody.goal = hand.at; else { const u = (lane * .16) % 2, dir = u < 1 ? 1 : -1; const gx = dir > 0 ? 18.2 : 1.8, gz = dir > 0 ? 3.4 : 6.3; if (Math.abs(nobody.x - gx) < 1.4) nobody.dir = -dir; nobody.dir ??= 1; const d = nobody.dir; nobody.goal = [d > 0 ? 18 : 2, d > 0 ? 3.3 : 6.4]; if (Math.abs(nobody.x - nobody.goal[0]) < 1.6) nobody.dir = -d; }
      nobody.stroke = 'breast'; free.push(nobody);
    }
    if (b > CR && b < GA + 1) {
      for (const w of [...crowd, theDog, theRing]) { if (b > w.enter && b < GA - 1.2 && !w.want) { w.want = 1; if (w.bomb) { bomb(w.x, w.z, .9); w.a = .5; w.tuck = 1.6; } } if (b > GA - 1.2 + (w.enter % 1) * .8) w.want = 0; free.push(w); }
      theBall.a += clamp((b > CR + 8 && b < GA - 1 ? 1 : 0) - theBall.a, -dt, dt); theBall.vx *= Math.exp(-dt * .9); theBall.vz *= Math.exp(-dt * .9); theBall.x += theBall.vx * dt; theBall.z += theBall.vz * dt; theBall.r += dt * Math.hypot(theBall.vx, theBall.vz);
      if (theBall.x < 1 || theBall.x > POOL.L - 1) { theBall.vx *= -1; theBall.x = clamp(theBall.x, 1, POOL.L - 1); } if (theBall.z < 1 || theBall.z > POOL.W - 1.6) { theBall.vz *= -1; theBall.z = clamp(theBall.z, 1, POOL.W - 1.6); }
      theDog.goal = [theBall.x, theBall.z];
    }
    for (const w of free) w.update(dt, free);
    if (theBall.a > .01) Cast.ball({ x: theBall.x, z: theBall.z, rot: theBall.r, s: 2.4 * theBall.a, a: theBall.a }, .22);
    for (const w of free) w.draw(t);

    if (b >= GA && b < GO) drill(GALA, 36, b);
    const inSky = b >= NI + 8;
    if (dance && b < NI + 15) { // two people who have not noticed the time
      pair.a = smooth(GO - .5, GO + 1.5, b) * smooth(NI + 14.6, NI + 13.4, b); const side = smooth(GO + 12, GO + 15, b), far = smooth(GO - .5, GO + 2.5, b), rise = smooth(NI + 8.5, NI + 12, b);
      const s = mix(2.5, 3.3, rise), a = .35 + (b - GO) * .13 + Math.sin(b * .4) * .1, cx = CX + Show.mid[0] + mix(-1.2, 0, rise) + Math.sin(b * .13) * 1.1, cz = CZ + Show.mid[1] + Math.sin(b * .19) * .25 + 1.15 * smooth(GO + 11, GO + 16, b) * smooth(NI + 9, NI + 3, b), sway = .5 + .5 * Math.sin(b / 2 * TAU);
      for (const k of [0, 1]) {
        const g = k ? Math.PI : 0, spun = { x: cx + Math.cos(a + g) * .82 * s, z: cz + Math.sin(a + g) * .82 * s, rot: a + g + Math.PI }, sideBy = { x: cx - Math.sin(a) * (k ? -.33 : .33) * s, z: cz + Math.cos(a) * (k ? -.33 : .33) * s, rot: a + Math.PI };
        const start = { x: cx + (k ? -5 : 5), z: cz + (k ? 1 : -1), rot: k ? 0 : Math.PI }, near = p => ({ x: mix(start.x, p.x, far), z: mix(start.z, p.z, far), rot: p.rot });
        const p = near(spun), q = sideBy, u = side, rot = p.rot + Show.turnTo(p.rot, q.rot) * u;
        const hold = Cast.Strokes.show(mix(.55, .22, sway), mix(-.3, -.1, sway), .06 + .05 * sway, .02 * Math.sin(b * 3 + k)), rest = Cast.Strokes.float(b * .2 + k * .3); const inner = k ? 0 : 1; rest.arms[inner] = Cast.arm(inner ? -1 : 1, 2.0, .35); // the hand between them
        Cast.person({ x: mix(p.x, q.x, u), z: mix(p.z, q.z, u), rot, s, a: pair.a, hat: k ? 'petals' : 'cap', suit: !!k, build: k ? {} : { chest: .14, hip: .108, waist: .104 } }, Cast.blend(hold, rest, u));
      }
      // the others, leaving when they are asked to
      if (b < GO + 12) for (let i = 0; i < 6; i++) { const out = GO + 5.5 + i * .7, k = smooth(out, out + 3, b), y = [1.5, 7.9][i % 2], x0 = [3, 5.5, 14.5, 17, 7.5, 12.6][i], ex = x0 < CX ? .2 : POOL.L - .2, x = mix(x0 + Math.sin(b * .5 + i) * .2, ex, k), al = smooth(GO, GO + 2, b) * smooth(1, .82, k); if (al > .01) Cast.person({ x, z: y, rot: k > .01 ? (ex > x0 ? 0 : Math.PI) : i * 1.3 + b * .05, s: 1.85, a: al, hat: ['cap', 'petals', 'hair'][i % 3], t }, Cast.blend(Cast.Strokes.tread(b * .8 + i), Cast.Strokes.crawl(b + i * .37), smooth(0, .12, k))); }
    }
    if (b > NI + 13.6 && b < GN) {
      drill(SKY, 36, b);
      if (b < NI + 18) { const u = (b - NI - 13.4) / 4; Cast.dog({ x: mix(-2, 22, u), z: 5, rot: 0, s: 4.2, a: 1 }, b * 1.6); Cast.ball({ x: mix(1.5, 26, u), z: 4.6 + Math.sin(b * 3) * .3, rot: b * 2, s: 3.4, a: 1 }, .22); }
    }
    const word = Math.max(smooth(TI + 1.3, TI + 3.6, b) * smooth(TI + 9.6, TI + 8, b), smooth(GN + .1, GN + 2, b) * smooth(GN + 7.4, GN + 6.4, b));
    // small waves on the beat, from every pair of feet
    return { uWord: word, ...(b < GA ? { uFill: 3.8, uEdge: 4.8 } : {}) };
  }
  /** Drilled swimmers kick on the downbeat. */
  let lastBeat = -1;
  function kicks(b) {
    const k = Math.floor(b * (b >= GA && b < GA + 7 ? 2 : 1)); if (k === lastBeat) return; lastBeat = k; if (k === GA + 48 || k === GA + 49) { const x = CX + Show.mid[0], z = CZ + Show.mid[1]; bomb(x, z, k === GA + 48 ? 2.4 : .9); for (const r of k === GA + 48 ? [1.1, 2.1, 3.1] : [2.6]) for (let i = 0; i < r * 14; i++) { const q = i / Math.floor(r * 14) * TAU; touch(x + Math.cos(q) * r, z + Math.sin(q) * r, .22, -.10); } } if (!(b > GA + 1.5 && b < GA + 47 || b > NI + 17 && b < NI + 41)) return;
    const n = b < GA + 7 ? 4 : 10, a = b * .3; for (let i = 0; i < n; i++) { const q = i / n * TAU + a; touch(CX + Show.mid[0] + Math.cos(q) * 4.1, CZ + Show.mid[1] + Math.sin(q) * 4.1, .14, -.016); }
    
  }

  // ---- cameras. Each shot returns { eye, at, up, fov (degrees, vertical, for a wide screen) } ----
  const over = (h = 1, roll = 0) => asp => { // straight down, the pool filling the screen whichever way round it is
    const tall = asp < 1, t = Math.tan(13 * Math.PI / 180), w = tall ? 6.3 : 11.2, v = tall ? 11.2 : 6.3, y = Math.max(w / (t * asp), v / t) * h, a = (tall ? 0 : -Math.PI / 2) + roll; return { eye: [CX, y, CZ], at: [CX, 0, CZ], up: [Math.cos(a), 0, Math.sin(a)], fov: 26 };
  };
  const shot = (eye, at, fov = 52, up = [0, 1, 0]) => ({ eye, at, up, fov });
  const SHOTS = [
    [TI, b => over(mix(1.22, 1.0, smooth(0, 9, b)), mix(-.05, 0, smooth(0, 9, b))), 0],
    [LE + 3, b => shot([mix(-1.6, -.4, (b - LE - 3) / 9), mix(5.2, 3.7, (b - LE - 3) / 9), 12.7], [11.5, .1, 2.6], 52), 4],
    [LE + 12, b => { const x = clamp(nobody.x, 3, 17); return shot([mix(4.5, 15, .3 + .4 * (x / 20)), 2.5, 11.9], [mix(CX, x, .7), -.7, 3.6], 56); }, 4],
    [LE + 20, b => shot([18.75, DECK + 9.35, 5 + .5 * Math.sin(b * .3)], [mix(7.5, 9, (b - LE - 20) / 10), 0, 4.9], 62), 4.5],
    [CR + 3.4, b => shot([mix(-6, -2, (b - CR) / 10), mix(8.2, 6.4, (b - CR) / 10), 15.6], [10.5, .2, 3.4], 50), 3],
    [CR + 11, b => shot([mix(15, 11.5, (b - CR - 11) / 7), 5.4, 12.9], [clamp(mix(9.5, theDog.x, .5), 6, 14), -.4, 4.2], 54), 3],
    [CR + 18, b => shot([mix(17.6, 15.6, (b - CR - 18) / 7), mix(5.4, 4.4, (b - CR - 18) / 7), 12.3], [-5, 1.3, 3.5], 47), 3],
    [CR + 25, b => over(1.04), 3.4],
    [GA + 6, b => over(mix(1.0, .93, (b - GA - 6) / 12), (b - GA - 6) * .012), 3],
    [GA + 17, b => over(.98, .16), 1],
    [GA + 34, b => over(1.0, mix(.0, -.10, (b - GA - 34) / 13)), 1],
    [GA + 47, b => over(1.08, -.10), 2],
    [GO, b => shot([mix(-2.6, 1.2, (b - GO) / 22), mix(3.6, 2.5, (b - GO) / 22), mix(12.2, 11.6, (b - GO) / 22)], [mix(14.5, 12.5, (b - GO) / 22), mix(.9, .2, (b - GO) / 22), -1.2], 54), 3.6],
    [GO + 14, b => over(.86, .10 - (b - GO - 14) * .006), 4],
    [NI + 1, b => shot([10, 2.6, 13.2], [10, -.2, 3.6], 60), 3.4],
    [NI + 8.5, b => shot([10.3, 2.0, 12.6], [11.5, mix(9.6, 10.2, (b - NI - 8) / 8), 0], 72), 4.5],
    [NI + 19, b => shot([mix(7, 3, (b - NI - 19) / 24), mix(8, 12.5, (b - NI - 19) / 24), mix(42, 60, (b - NI - 19) / 24)], [13, 40, -40], 62), 7],
    [GN + 7, b => shot([mix(3, 4, (b - GN - 7) / 10), 12, mix(58, 52, (b - GN - 7) / 10)], [13, 32, -40], 60), 5],
  ];
  const basis = (s, asp) => { const z = V.norm(V.sub(s.eye, s.at)), x = V.norm(V.cross(s.up, z)), y = V.cross(z, x); let tan = Math.tan(s.fov * Math.PI / 360); if (asp < 1.45 && s.fov !== 26) tan = Math.min(1.25, tan * Math.pow(1.45 / asp, .72)); return { eye: s.eye, q: Quat.from(x, y, z), tan }; };
  const resolve = (f, b, asp) => { const s = f(b); return basis(typeof s === 'function' ? s(asp) : s, asp); };
  const blendCam = (p, q, u) => ({ eye: V.mix(p.eye, q.eye, u), q: Quat.slerp(p.q, q.q, u), tan: Math.exp(mix(Math.log(p.tan), Math.log(q.tan), u)) });
  function camera(b, asp) {
    let i = SHOTS.findLastIndex(s => b >= s[0]); if (i < 0) i = 0; let c = resolve(SHOTS[i][1], b, asp);
    // a shot can be reached before the last one was finished with
    for (let k = i; k > 0 && b < SHOTS[k][0] + SHOTS[k][2]; k--) { const u = smooth(0, 1, (b - SHOTS[k][0]) / SHOTS[k][2]); if (k === i) c = blendCam(resolve(SHOTS[k - 1][1], b, asp), c, u); break; }
    return c;
  }

  /** What the sky and the switchboard are doing. */
  function weather(b) {
    const lampOn = b > NI + 4 ? 1 - .75 * Math.exp(-(b - NI - 4) * 5) * (Math.sin(b * 90) > 0 ? 1 : 0) : 0, lampOff = b > GN + 8 ? 0 : 1;
    return {
      hour: line(HOURS, b), lamp: lampOn * lampOff, clouds: line([[GN + 8, 1], [GN + 11.5, .12], [bars, .1]], b), stars: lampOff ? .5 : 1.6, windows: line([[NI + 10, -.15], [NI + 20, .1], [NI + 40, .7], [GN + 7.5, .7], [GN + 13, -.36]], b), beam: smooth(NI + 7, NI + 12, b) * lampOff,
      wind: line([[0, .78], [TI + 1.2, .66], [TI + 3.8, .20], [TI + 8, .22], [TI + 9.5, .4], [LE, .27], [CR, .24], [GA, .24], [GA + 6, .22], [GA + 47, .22], [GA + 48, .5], [GO, .3], [GO + 4, .25], [NI, .25], [NI + 8, .17], [bars, .17]], b), base: line([[0, .5], [NI, .5], [NI + 6, .26], [bars, .26]], b), local: line([[0, .8], [NI, .8], [NI + 8, .55], [bars, .55]], b),
      fade: Math.max(smooth(.9, 0, b), smooth(bars - 3.4, bars - .6, b)), fadeCol: b < 5 ? [.98, .97, .93] : [0, 0, 0],
      dive: b > GA + 16.6 && b < GA + 32.4 ? 1 : 0,
    };
  }
  return { ACTS, bars, act, LINES, SWITCH: [NI + 4, GN + 8], changes, people, kicks, camera, blendCam, over: asp => basis(over(1.02)(asp), asp), weather, reset, bomb, at, get nobody() { return nobody; }, get crowd() { return crowd; }, track };
})();
