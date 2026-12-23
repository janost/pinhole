// node prove.mjs [rounds] : plays the whole show against a stage made of cardboard. A visitor thinks of a card, says truthfully which lot it is in
// three times, and the card at the end has to be theirs. Also checks that every card has something said about it.
globalThis.Path2D = class { addPath() {} ellipse() {} roundRect() {} moveTo() {} lineTo() {} closePath() {} rect() {} }; globalThis.DOMMatrix = class {};
const { Show } = await import('../js/show.js'), { TRICK } = await import('../js/render.js'), { LINES, name } = await import('../js/lines.js');
const rounds = +process.argv[2] || 200, seen = new Set(); let wrong = 0, said = new Set();
for (const id of TRICK) if (!LINES[id] || /undefined/.test(name(id))) throw new Error('nothing to say about ' + id); if (new Set(TRICK).size !== 27) throw new Error('not twenty-seven');
for (let n = 0; n < rounds; n++) {
  const stage = { A: 'pack', B: 'pack', args: { pack: {} }, hand: new Float32Array(512), half: 101, cells: [202, 202], now: 0, drops: new Float32Array(16), place() {}, enlarge(id) { this.big = id; }, go(b, a) { this.A = this.B; this.B = b; this.args[b] = a; } };
  let asked = null, think = Math.floor(Math.random() * 27); const show = new Show(stage, { say: t => said.add(t), ask: w => asked = w, sound: new Proxy({}, { get: () => () => {} }), still: false }), aspect = n % 2 ? 2 : .46;
  for (let f = 0; f < 60 * 400 && asked !== 'again'; f++) { show.frame(1 / 30, aspect, { x: 0, y: 0, vx: 0, vy: 0 }); if (![...stage.hand].every(Number.isFinite)) throw new Error('a card is nowhere, in ' + show.scene); if (asked === 'lot') { const a = show.areas(); if (!a.flat().every(Number.isFinite)) throw new Error('no areas'); show.answer = show.groups.findIndex(g => g.includes(think)); } else if (asked) show.answer = 0; }
  if (asked !== 'again') throw new Error('it never ended'); if (TRICK[think] !== show.mine || stage.big !== show.mine) wrong++; seen.add(show.mine);
}
console.log(`${rounds} rounds, ${wrong} wrong, ${seen.size} of 27 cards came up, ${said.size} different lines`);
