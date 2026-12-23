// What gets said in the car. Every number in it is true.
const KID = 'kid', DAD = 'dad', GRAN = 'gran', NAV = 'nav';
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const word = n => WORDS[n] || String(n);

// [when, who, what, who, what, ...]. When is how far through the drive, or, if negative, how many halvings from the end.
// s: { noughts, period, said }
const FIRST = [
  [.03, KID, 'Are we nearly there yet?', DAD, s => { s.said = s.noughts; return 'Nearly.'; }],
  [.125, KID, 'How long is this road?', DAD, 'Infinitely long.', KID, 'What’s that in miles?'],
  [.23, KID, 'I spy with my little eye something beginning with S.', DAD, 'Spiral.', KID, 'How did you know?'],
  [.34, KID, 'We’ve been here before.', DAD, 'It only looks like it.'],
  [.43, KID, 'I need a wee.', DAD, s => `You should have gone ${word(Math.max(2, s.noughts - 2))} noughts ago.`],
  [.53, KID, 'How do you know it’s the right road?', DAD, 'There is only one road. They proved it in 1982.'],
  [.64, KID, 'I spy with my little eye something beginning with S.', DAD, 'Is it another spiral?', KID, 'No.', KID, 'Yes.'],
  [.77, KID, 'Are we nearly there yet?', DAD, 'Nearly.', KID, s => `You said that ${word(Math.max(2, s.noughts - (s.said ?? 0)))} noughts ago.`],
  [-13.5, KID, 'How will we know which house is hers?', DAD, s => `Count the turnings. After ${s.period} you’re back where you started.`],
  [-4.7, KID, 'Her garden’s a heart.', DAD, 'They all are.'],
];
const AGAIN = [
  [.03, KID, 'Who lives in all the other houses?', DAD, 'Other people’s grandmothers.', KID, 'How many are there?', DAD, 'Infinitely many.'],
  [.21, KID, 'What’s for tea?', DAD, 'The same as last time.', KID, 'What’s for pudding?', DAD, 'The same as tea, but smaller.'],
  [.36, KID, 'What happens if we stop?', DAD, 'Nothing. We just stop getting nearer.'],
  [.50, KID, 'Does it go right up to her door?', DAD, 'Nobody has ever been able to prove that.'],
  [.65, KID, 'If it’s the same every time, why do we go?', DAD, 'She likes us to.'],
  [.79, KID, 'Is she going to say we’ve grown?', DAD, 'Probably.'],
  [-3.9, KID, 'She’s left the light on.', DAD, 'She always does.'],
];
const PACE = .047, BREATH = 1.15, SPARE = [3, 4, 1, 5];        // what goes unsaid on a short drive, in this order
const long = l => l.slice(1).reduce((t, x, i) => t + (i % 2 ? BREATH + (typeof x === 'string' ? x.length : 60) * PACE : 0), .6);
const DOOR = [[GRAN, 'You made good time.', GRAN, 'Come in, you’re letting the heat out.'], [GRAN, 'Look at you two. Haven’t you shrunk.', GRAN, 'Come in, come in.']];
const TURNS = [[NAV, 'Turn around where possible.', DAD, 'I know a short cut.'], [KID, 'That wasn’t the turning.', DAD, 'It’s all the same road.'], [NAV, 'Recalculating.', NAV, 'It is still infinitely far.']];
const HOME = [[KID, 'Are we nearly home yet?', DAD, 'It’s quicker going back.'], [KID, 'Can we go again?', DAD, 'Next year.']];
const LATE = [[DAD, 'Not now. We’re nearly there.']];

/** Puts lines on the screen, one speaker after another, and says when it has finished. */
export class Story {
  constructor(box) { this.box = box; this.queue = []; this.wait = 0; this.trip = 0; this.turnsMade = 0; this.facts = {}; }
  /** depth: how many halvings away she is. seconds: how long that should take. */
  begin(period, depth, seconds) {
    const all = this.trip++ % 2 ? AGAIN : FIRST, out = new Set();
    for (const i of SPARE) if (all.reduce((t, l, j) => t + (out.has(j) ? 0 : long(l)), 0) > seconds * .78) out.add(i);
    this.script = all.filter((_, i) => !out.has(i)).map(l => [l[0] < 0 ? 1 + l[0] / depth : l[0], ...l.slice(1)]); this.facts = { period }; this.clear();
  }
  clear() { this.queue = []; this.wait = 0; this.box.replaceChildren(); this.up = []; }
  play(lines) { this.clear(); this.put(lines); }
  put(lines) { for (let i = 0; i < lines.length; i += 2) this.queue.push([lines[i], lines[i + 1], i === 0]); }
  door() { this.play(DOOR[(this.trip + 1) % 2]); }
  turning() { this.play(TURNS[this.turnsMade++ % TURNS.length]); }
  late() { if (!this.queue.length && !this.up?.length) this.play(LATE[0]); }
  homeward() { this.play(HOME[(this.trip + 1) % 2]); }
  /** k: how far through the drive. */
  update(dt, k, noughts) {
    this.facts.noughts = noughts;
    if (this.script) while (this.script.length && k >= this.script[0][0]) {
      const line = this.script.shift();
      if (this.script.length && k >= this.script[0][0]) continue;       // going too fast to talk
      if (this.queue.length > 1 && this.script.length) continue;
      this.put(line.slice(1));
    }
    this.wait -= dt;
    if (this.wait > 0) return;
    if (this.queue.length) {
      let [who, text, fresh] = this.queue.shift(); if (typeof text === 'function') text = text(this.facts);
      if (fresh || (this.up?.length || 0) > 1) { this.box.replaceChildren(); this.up = []; }
      const p = document.createElement('p'); p.className = who; p.textContent = text; this.box.append(p); (this.up = this.up || []).push(p); p.offsetWidth; p.classList.add('on');
      this.wait = BREATH + text.length * PACE;
      if (text === 'No.') this.wait = 1.7;
    } else if (this.up?.length) { for (const p of this.up) p.classList.remove('on'); this.up = []; this.wait = .4; setTimeout(() => { if (!this.up.length) this.box.replaceChildren(); }, 300); }
  }
}

const SPAN = [['the observable universe', 8.8e26], ['the Milky Way', 1e21], ['the Solar System', 9e12], ['the Earth', 1.27e7]];
/** How small it is: her garden, if the island were as wide as something you have heard of. */
export function fact(house) {
  const part = house.size / 2.6;
  let best = SPAN[0]; for (const s of SPAN) if (s[1] * part > 4e-4 && s[1] * part < 3e4) { best = s; if (s[1] * part > .02) break; }
  const m = best[1] * part, say = m >= 1000 ? `${(m / 1000).toFixed(m < 9500 ? 1 : 0)} kilometres` : m >= 2 ? `${Math.round(m)} metres` : m >= .02 ? `${Math.round(m * 100)} centimetres` : m >= .0015 ? `${Math.round(m * 1000)} millimetres` : `${(m * 1e6).toPrecision(2)} microns`;
  return `House number ${house.period.toLocaleString('en-GB')}. If the island were as wide as ${best[0]}, her garden would be ${say} across.`;
}
