// What is left of a question after four stomachs: a short remark spelled only
// with letters that were in it. window.digest(text) -> { answer, used, left }
(() => {
  const list = (s) => s.trim().split(/\s+/);
  const COUNT = list(`cow calf barn moon gnat cousin coat sock hat boat bell nail stone egg hen goose ant bee moth owl cat dog goat pig horse eel swan crow gate door roof stair lamp candle spoon ladle kettle button thread shoe boot glove hour night morning autumn winter sunday uncle aunt mother sister brother nun saint king queen ghost guest tenant stranger sailor tailor widow baker tongue tooth ear nose thumb toe chin heart bone lake pond river hill field onion leek turnip potato bean oat nut apple pear plum fig pie song tune hymn waltz letter note word rumour secret reason answer question doubt hint habit mistake hunch yawn nap dream snore sigh echo cough itch wish bus train wagon cart wheel tent inn hotel bed pillow quilt sheet towel sink bath clock watch mirror window chimney attic cellar ladder rope knot hook pin needle comb wig collar sleeve pocket purse coin debt bill rent tax gift parcel stamp map road bridge island harbour ship anchor gull whale crab oyster snail worm toad newt hare mouse rat mole badger otter heron wren thrush magpie turkey donkey mule ox lamb ram ewe bull nephew niece aunt dentist poet monk judge thief clown giant dwarf witch angel devil neighbour visitor orphan twin host hermit tooth wart rash sneeze hiccup song trumpet tuba violin drum gong organ piano choir opera joke riddle story novel page book shelf library poem verse rhyme saga myth omen sign star comet planet cloud storm puddle tide wave shore cave tunnel mountain valley meadow orchard garden hedge fence nest root seed stem thorn leaf branch oak elm ash willow engine lantern hat suit gown wedding funeral picnic lunch supper soup stew noodle sausage waffle biscuit bun cake tart lemon lime olive carrot radish mushroom sprout pickle walnut acorn eye hand foot knee hip elbow wrist ankle rib lung stomach hoof horn tail udder thing hole edge end start middle corner`);
  const MASS = list(`hay milk rain salt soup tea luck sleep butter honey snow wind toast bread grass cream cheese doubt silence corn gravy mustard rice rust dust mud moss straw clover wool lace ink glue soap steam smoke fog mist thunder gossip patience gout noise hush music june noon dusk dawn night weather water sugar tin gold iron time tuesday everyone nothing something nobody somebody habit cud lucerne`);
  const ADJ = list(`old odd shy sad mad bad tiny huge warm cold wet dry thin fat tall long short round flat quiet loud slow late early lost lone good kind cruel mild wild tame blind deaf numb tired sore sober dim bright brown white red green yellow grey blue sour sweet salty bitter ripe raw stale hollow solid loose tight honest guilty famous secret humble proud modest nervous calm gentle rude polite holy foreign ordinary other second third last only whole single married borrowed buttered sunken moonlit nineteen seven ten nine six two`);
  const PRED = list(`old odd shy sad mad tiny huge warm cold wet dry thin tall long short round flat quiet loud slow late early lost good kind mild wild tame tired sore sober dim bright brown white red green yellow grey blue sour sweet salty bitter ripe raw stale hollow honest guilty famous secret humble proud nervous calm gentle rude polite holy ordinary married borrowed buttered enough outside inside nowhere home awake asleep contagious worse better genuine wrong right rong due over fine hungry thirsty noon`).filter((w) => w !== 'rong');
  const V3 = list(`yawns sings hums snores sighs waits knows wonders sulks naps sleeps dreams hides lies nods winks coughs itches wobbles leans sits stands sinks swims floats wanders gossips lingers rusts melts ripens hiccups chews swallows ruminates shines aches forgets remembers agrees insists hesitates whistles hoots grunts moos rests returns wins loses eats`);
  const VP = list(`yawn sing hum snore sigh wait know wonder sulk nap sleep dream hide lie nod wink cough itch wobble lean sit stand sink swim float wander gossip linger rust melt ripen hiccup chew swallow ruminate shine ache forget remember agree insist hesitate whistle hoot grunt moo rest return win lose eat`);
  const VT = list(`eats owes wants hums haunts hides loves hates sells steals buttons counts minds owns knows tows wets warms waters heats tastes salts suits shuns mends`);
  const IMP = list(`ask eat hum salt warm count hide mind lose wait_on sit_on follow feed thank wash water toast tow trust oil comb butter iron outwait sing_to sing_at nod_to nod_at shush tickle tuck_in hoist undo visit bite chew`).map((w) => w.replace('_', ' '));
  const PREP = list(`in on at by of to near under without within into onto over with for`);
  const ADV = list(`again often once twice now soon never always tonight thus also mostly only almost then`);
  const plural = (w) => (w in IRR ? IRR[w] : /(s|sh|ch|x)$/.test(w) ? w + 'es' : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(f)$/.test(w) && /^(calf|leaf|shelf|thief)$/.test(w) ? w.slice(0, -1) + 'ves' : w + 's');
  const IRR = { goose: 'geese', tooth: 'teeth', foot: 'feet', mouse: 'mice', ox: 'oxen', sheep: 'sheep', potato: 'potatoes', echo: 'echoes', knife: 'knives', elf: 'elves', hoof: 'hooves', dwarf: 'dwarves' };
  const an = (w) => (/^[aeiou]/.test(w) && !/^(ewe|one|uni)/.test(w)) || w === 'hour' || w === 'honest' ? 'an' : 'a';

  const vec = (s) => { const v = new Uint8Array(26); for (const c of s) { const k = c.charCodeAt(0) - 97; if (k >= 0 && k < 26) v[k]++; } return v; };
  const plain = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/œ/g, 'oe').replace(/ł/g, 'l');
  window.digest = (text, rnd = Math.random) => {
    const src = plain(text), have = vec(src), total = have.reduce((a, b) => a + b, 0);
    if (/^\W*moo+\W*$/.test(src)) return { answer: 'MOO', known: true };
    const fits = (s) => { const v = vec(s); for (let i = 0; i < 26; i++) if (v[i] > have[i]) return false; return true; };
    const asked = new Set(src.split(/[^a-z]+/));
    const F = (a) => { const o = a.filter((w) => fits(w) && !asked.has(w)); return o; };
    const N = F(COUNT), P = F(COUNT.map(plural)), U = F(MASS), A = F(ADJ), Q = F(PRED), v3 = F(V3), vp = F(VP), vt = F(VT), im = F(IMP), pr = F(PREP), ad = F(ADV);
    const pick = (a) => (a.length ? a[(rnd() * a.length) | 0] : null);
    const np = () => { const r = rnd(); if (r < 0.34) { const n = pick(N); return n && `${an(n)} ${n}`; } if (r < 0.5) { const n = pick(N); return n && `the ${n}`; } if (r < 0.68) return pick(U); if (r < 0.86) return pick(P); const a = pick(A), n = pick(N); return a && n && `${an(a)} ${a} ${n}`; };
    const T = [
      [3, () => [pick(P), pick(vp)]], [3, () => ['no', pick(N), pick(v3)]], [5, () => { const n = pick(N); return ['no', pick(N), 'is', n && an(n), n]; }],
      [5, () => { const n = pick(N); return [n && an(n), n, pick(v3)]; }], [4, () => { const a = pick(A), n = pick(N); return [a && an(a), a, n, pick(v3)]; }],
      [5, () => { const n = pick(N); return [n && an(n), n, pick(vt), np()]; }], [4, () => ['the', pick(N), pick(vt), np()]], [4, () => [pick(im), np()]], [3, () => [pick(im), 'the', pick(A), pick(N)]],
      [4, () => [np(), pick(pr), np()]], [4, () => ['it', 'is', np()]], [2, () => ['it', 'was', np()]], [3, () => ['the', pick(N), 'is', pick(Q)]], [3, () => ['your', pick(N), 'is', pick(Q)]], [3, () => ['no', 'one', pick(vt), np()]],
      [3, () => [pick(P), 'are', pick(Q)]], [3, () => [pick(U), 'is', pick(Q)]], [3, () => [np(), 'and', np()]], [2, () => ['so', pick(vp), pick(ad)]], [3, () => ['go', pick(im) ? 'and' : null, pick(im), np()]], [2, () => ['yes', 'but', np()]], [3, () => ['ask', np(), pick(ad)]],
      [2, () => [pick(ad), pick(P), pick(vp)]], [2, () => ['not', np()]], [2, () => ['only', np()]], [3, () => [pick(A), pick(P), pick(vp), pick(pr), np()]], [3, () => [pick(P), pick(pr), np()]], [2, () => [pick(N)]], [1, () => [pick(U)]], [1, () => [pick(P)]],
    ];
    const bag = T.flatMap(([w, f]) => Array(w).fill(f));
    let best = null, score = -1;
    for (let i = 0; i < 60000; i++) {
      const w = bag[(rnd() * bag.length) | 0](); if (w.some((q) => !q)) continue;
      const s = w.join(' '); if (!fits(s)) continue;
      const t = s.split(' '); if (new Set(t).size < t.length - (t.filter((q) => q === 'a' || q === 'an' || q === 'the').length > 1 ? 1 : 0)) continue;
      const n = s.replace(/ /g, '').length, use = n / total;
      const sc = Math.min(use, 0.92) + (t.length >= 3 && t.length <= 6 ? 0.12 : t.length > 7 ? -0.3 : t.length < 2 ? -0.22 : 0) + rnd() * 0.10 - (n > 30 ? 0.4 : 0);
      if (sc > score) { score = sc; best = s; }
    }
    return best ? { answer: best.toUpperCase(), known: true } : { answer: 'MOO', known: false };
  };
})();
