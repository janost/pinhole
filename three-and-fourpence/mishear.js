// Turns a phrase into what it becomes after a few hundred men have passed it down the line.
// Words go through a rough spelling-to-sound pass, then get re-segmented into the closest-sounding
// words of a small lexicon. Mishear.ladder(phrase, steps) returns every stage, original first.
(function (root) {
  'use strict';

  const DIGRAPHS = [
    ['tious', 'Sus'], ['cious', 'Sus'], ['tion', 'Sun'], ['ssion', 'Sun'], ['sion', 'Zun'], ['cial', 'Sul'], ['tial', 'Sul'], ['ture', 'Cu'],
    ['ough', 'O'], ['augh', 'O'], ['eigh', '1'], ['igh', '2'], ['tch', 'C'], ['dge', 'J'], ['sch', 'sk'], ['ous', 'us'],
    ['eer', 'Iu'], ['ear', 'Iu'], ['air', 'eu'], ['oar', 'O'], ['our', '4u'], ['ore', 'O'], ['are', 'eu'], ['ire', '2u'], ['ure', 'yU'], ['ere', 'Iu'],
    ['ch', 'C'], ['sh', 'S'], ['th', 'T'], ['ph', 'f'], ['wh', 'w'], ['ck', 'k'], ['ng', 'N'], ['qu', 'kw'],
    ['ee', 'I'], ['ea', 'I'], ['ai', '1'], ['ay', '1'], ['ei', '1'], ['ey', 'I'], ['oa', '3'], ['oo', 'U'], ['ou', '4'], ['ow', '4'],
    ['oi', '5'], ['oy', '5'], ['au', 'O'], ['aw', 'O'], ['ew', 'yU'], ['ue', 'U'], ['ie', 'I'], ['ui', 'U'],
    ['ar', 'A'], ['or', 'O'], ['er', '6'], ['ir', '6'], ['ur', '6'],
    ['bb', 'b'], ['dd', 'd'], ['ff', 'f'], ['gg', 'g'], ['ll', 'l'], ['mm', 'm'], ['nn', 'n'], ['pp', 'p'], ['rr', 'r'], ['ss', 's'], ['tt', 't'], ['zz', 'z'], ['cc', 'k']
  ];
  const SINGLE = { a: 'a', b: 'b', c: 'k', d: 'd', e: 'e', f: 'f', g: 'g', h: 'h', i: 'i', j: 'J', k: 'k', l: 'l', m: 'm', n: 'n', o: 'o', p: 'p', q: 'k', r: 'r', s: 's', t: 't', u: 'u', v: 'v', w: 'w', x: 'ks', y: 'y', z: 'z' };
  const LONG = { a: '1', e: 'I', i: '2', o: '3', u: 'U', y: '2' };
  // Spellings the rules would get wrong.
  const IRREGULAR = {
    the: 'Tu', a: 'u', to: 'tU', two: 'tU', of: 'uv', is: 'iz', was: 'wuz', are: 'A', we: 'wI', me: 'mI', be: 'bI', he: 'hI', she: 'SI', i: '2', you: 'yU', your: 'yO', my: 'm2', by: 'b2', do: 'dU', does: 'duz', done: 'dun', have: 'hav', has: 'haz',
    said: 'sed', says: 'sez', what: 'wot', who: 'hU', love: 'luv', come: 'kum', some: 'sum', one: 'wun', once: 'wuns', money: 'munI', honey: 'hunI', monkey: 'muNkI', only: '3nlI', before: 'bifO', no: 'n3', go: 'g3', so: 's3', "we're": 'wIu', "i'm": '2m', "you're": 'yO', "it's": 'its', "don't": 'd3nt', "can't": 'kAnt', "won't": 'w3nt', "we'll": 'wIl', "i'll": '2l',
    dance: 'dAns', advance: 'udvAns', france: 'frAns', aunt: 'Ant', aunts: 'Ants', fourpence: 'fOpuns', four: 'fO', fourteen: 'fOtIn', pour: 'pO', soup: 'sUp', group: 'grUp', shoulder: 'S3ldu', soldier: 's3lJu', soldiers: 's3lJuz', biscuit: 'biskit', biscuits: 'biskits', women: 'wimin', woman: 'wUmun', people: 'pIpul', bread: 'bred', head: 'hed', dead: 'ded', instead: 'insted', heavy: 'hevI', weather: 'weTu', leather: 'leTu', feather: 'feTu', feathers: 'feTuz', breakfast: 'brekfust', sweat: 'swet', bear: 'beu', pear: 'peu', pears: 'peuz', wear: 'weu', where: 'weu', there: 'Teu', their: 'Teu', heart: 'hAt', great: 'gr1t', steak: 'st1k', break: 'br1k',
    ocean: '3Sun', machine: 'muSIn', police: 'pulIs', cabbage: 'kabiJ', sausage: 'sosiJ', sausages: 'sosiJiz', village: 'viliJ', message: 'mesiJ', cottage: 'kotiJ', bandage: 'bandiJ', orange: 'orinJ', garage: 'garAZ', sergeant: 'sAJunt', general: 'Jenrul', captain: 'kaptin', colonel: 'k6nul', major: 'm1Ju', giant: 'J2unt', angel: '1nJul', danger: 'd1nJu', stranger: 'str1nJu', ginger: 'JinJu', gin: 'Jin', gentle: 'Jentul', gentlemen: 'Jentulmun', gravy: 'gr1vI', baby: 'b1bI', lady: 'l1dI', ladies: 'l1dIz', pony: 'p3nI', ponies: 'p3nIz', over: '3vu', open: '3pun', even: 'Ivun', evening: 'IvniN', under: 'undu', enemy: 'enumI', onions: 'unyunz', onion: 'unyun', oven: 'uvun', nothing: 'nuTiN', mother: 'muTu', brother: 'bruTu', other: 'uTu', another: 'unuTu', butter: 'butu', water: 'wOtu', laughter: 'lAftu', laugh: 'lAf', enough: 'inuf', trousers: 'tr4zuz', pudding: 'pUdiN', put: 'pUt', push: 'pUS', pull: 'pUl', full: 'fUl', bull: 'bUl', bush: 'bUS', sugar: 'SUgu', shoe: 'SU', shoes: 'SUz', knee: 'nI', knees: 'nIz', move: 'mUv', prove: 'prUv', lose: 'lUz', whole: 'h3l', hour: '4u', honest: 'onist', half: 'hAf', calf: 'kAf', walk: 'wOk', talk: 'tOk', hall: 'hOl', ball: 'bOl', balls: 'bOlz', wall: 'wOl', call: 'kOl', all: 'Ol', fall: 'fOl', tall: 'tOl', small: 'smOl', salt: 'sOlt', kind: 'k2nd', find: 'f2nd', mind: 'm2nd', behind: 'bih2nd', wild: 'w2ld', child: 'C2ld', old: '3ld', cold: 'k3ld', gold: 'g3ld', bold: 'b3ld', told: 't3ld', hold: 'h3ld', most: 'm3st', post: 'p3st', ghost: 'g3st', both: 'b3T', roll: 'r3l', piano: 'pyan3', tango: 'taNg3', potato: 'put1t3', potatoes: 'put1t3z', tomato: 'tumAt3', radio: 'r1dI3', banana: 'bunAnu', bananas: 'bunAnuz', pyjamas: 'puJAmuz', beautiful: 'byUtiful', world: 'w6ld', word: 'w6d', words: 'w6dz', work: 'w6k', war: 'wO', warm: 'wOm', eight: '1t', eye: '2', eyes: '2z', dawn: 'dOn', please: 'plIz', tease: 'tIz', cheese: 'CIz', geese: 'gIs', attack: 'utak', retreat: 'ritrIt', position: 'puziSun', ready: 'redI', any: 'enI', many: 'menI', very: 'verI', every: 'evrI', city: 'sitI', pity: 'pitI', copy: 'kopI', body: 'bodI', movies: 'mUvIz', hands: 'handz', eleven: 'ilevun', seven: 'sevun', tonight: 'tun2t', today: 'tud1', tomorrow: 'tumor3', about: 'ub4t', again: 'ugen', away: 'uw1', around: 'ur4nd', alone: 'ul3n', across: 'ukros', along: 'uloN', asleep: 'uslIp', awake: 'uw1k'
  };

  function sounds(word) {
    let w = word.toLowerCase().replace(/[^a-z']/g, '');
    if (IRREGULAR[w]) return IRREGULAR[w];
    w = w.replace(/'/g, '');
    if (!w) return '';
    if (IRREGULAR[w]) return IRREGULAR[w];
    w = w.replace(/^kn/, 'n').replace(/^wr/, 'r').replace(/^gn/, 'n').replace(/mb$/, 'm').replace(/^ps/, 's');
    let out = '';
    for (let i = 0; i < w.length;) {
      const rest = w.slice(i), ch = w[i], next = w[i + 1] || '', after = w[i + 2] || '';
      if (rest === 'le' && i > 0) { out += 'ul'; break; }
      if (rest === 'es' && /[sxzhc]/.test(w[i - 1] || '')) { out += 'iz'; break; }
      if (rest === 'ed' && i > 1) { out += /[td]/.test(w[i - 1]) ? 'id' : 'd'; break; }
      if (rest === 'y' && i > 0) { out += i > 2 || /[aeiou]/.test(w.slice(0, i)) ? 'I' : '2'; break; }
      if (rest === 'e' && i > 0) break;
      if (rest === 's' && i > 0) { out += /[ptkf]/.test(w[i - 1]) ? 's' : 'z'; break; }
      if (/[aeiouy]/.test(ch) && /[bcdfgklmnpstvz]/.test(next) && after === 'e' && /^(|s|d|r|rs|ly|less|ful)$/.test(w.slice(i + 3)) ) {
        out += LONG[ch] + (next === 'c' ? 's' : next === 'g' ? 'J' : next === 's' ? 'z' : SINGLE[next]);
        const tail = w.slice(i + 3); i += 3;
        if (tail[0] === 'r') { out += 'u'; i++; } else if (tail === 's') { out += 'z'; i++; } else if (tail === 'd') { out += 'd'; i++; }
        continue;
      }
      if (/[aeiou]/.test(ch) && /[bcdfgklmnpstvz]/.test(next) && rest.slice(2) === 'ing') { out += LONG[ch] + SINGLE[next]; i += 2; continue; }
      let hit = null;
      for (const d of DIGRAPHS) if (rest.startsWith(d[0])) { hit = d; break; }
      if (hit) { out += hit[1]; i += hit[0].length; continue; }
      if (ch === 'c' && /[eiy]/.test(next)) { out += 's'; i++; continue; }
      if (ch === 'g' && /[eiy]/.test(next) && i > 0) { out += 'J'; i++; continue; }
      out += SINGLE[ch] || ''; i++;
    }
    return out;
  }

  // --- how easily one sound is mistaken for another ---
  const VOWELS = 'aAeiIoOuU123456';
  const NEAR = ['pb', 'td', 'kg', 'fv', 'fT', 'vT', 'sz', 'sS', 'SC', 'CJ', 'ZJ', 'SZ', 'mn', 'nN', 'rl', 'rw', 'wv', 'tk', 'pt', 'pk', 'bd', 'dg', 'tC', 'dJ', 'dT', 'zT', 'sT', 'lw', 'yI', 'ae', 'ei', 'iI', 'uo', 'oO', 'OA', 'aA', 'uA', 'ue', 'ui', 'u6', 'O3', '14', '1e', '1I', '25', '4A', '3U', 'U4', '6O', 'ua', 'uU', 'o3', 'e6', '21', 'uO', 'aO'];
  const near = new Set(); for (const p of NEAR) { near.add(p); near.add(p[1] + p[0]); }
  const sub = (a, b) => a === b ? 0 : near.has(a + b) ? 0.34 : (VOWELS.includes(a) && VOWELS.includes(b)) ? 0.6 : (VOWELS.includes(a) || VOWELS.includes(b)) ? 1.7 : 1;
  const drop = c => (c === 'h' || c === 'u') ? 0.35 : (c === 'r' || c === 'y' || c === 'w') ? 0.5 : (c === 't' || c === 'd' || c === 's' || c === 'z') ? 0.6 : 0.95;

  const LEXICON = ('dance dances dancing dancer dancers waltz tango polka rumba boogie jive ballet hips lips knees toes elbows bosom bottom bottoms trousers pants bloomers corset garter stocking stockings pyjamas bonnet slippers ' +
    'biscuit biscuits rusk rusks toast crumbs butter jam marmalade custard mustard pudding gravy sausage sausages bacon ham hams cheese cheeses pickle pickles onions cabbage cabbages carrots turnip turnips potato potatoes tomato lemon lemons melon melons cherry cherries prune prunes peach peaches pear pears plum plums soup stew tea coffee sherry gin rum wine beer brandy sugar honey cake cakes tart tarts pie pies bun buns waffles noodles trifle treacle toffee fudge ' +
    'duck ducks goose geese hen hens chicken chickens turkey pigeon pigeons parrot pig pigs cow cows bull sheep goat goats donkey pony ponies horse horses monkey monkeys cat cats dog dogs poodle poodles badger otter otters weasel moose bear bears bees fleas fish trout herring herrings kipper kippers lobster lobsters oyster oysters walrus whale snail snails toad toads newt ' +
    'aunt aunts uncle uncles granny mother brother cousin cousins vicar bishop nun nuns butcher baker barber plumber plumbers tailor sailor sailors lady ladies gentlemen husband wife widow baby lover lovers mermaid angel ghost king queen duke prince princess ' +
    'three four fourpence ten seven eleven fourteen forty twenty shilling shillings penny pennies money ' +
    'bed beds pillow pillows blanket sofa kettle kettles teapot teapots spoon spoons fork ladle bucket buckets basket baskets bath bathtub candle candles curtain curtains carpet carpets piano pianos trumpet trumpets trombone trombones tuba tubas fiddle banjo drum drums whistle umbrella umbrellas parasol hammock wardrobe ladder ladders wig wigs moustache moustaches beard beards hat hats boots shoes socks mittens feather feathers velvet lace silk ribbon ribbons button buttons ' +
    'moon stars rain snow garden gardens roses tulips daisies turnstile hall village cottage seaside beach party parties wedding weddings picnic circus carnival orchestra opera ' +
    'kiss kisses kissing hug hugs cuddle cuddles tickle tickles giggle giggles wiggle wiggles wobble wobbles snore snores sneeze sneezes hiccups whisper gossip rumour singing swinging sleeping weeping leaping nibbling tickling giggling wiggling wobbling polishing marrying carrying buttering ironing knitting baking bathing shaving paddling tiptoe ' +
    'lovely merry jolly naked hairy fairy cheeky tipsy sleepy soggy itchy greasy fluffy lumpy plump rosy silky sticky bald purple yellow pink warm wet ' +
    'under over behind along near inside beside with and or for in on at the a our your my her his its we they he she is are was be go do not no yes very too so some more please again tonight forever ' +
    'send lend bend mend tend wear eat meet greet feed need want bring bake shake take make knit sit hit kiss sing swing fling cling pat pet wash brush tuck pluck duck honk hop hope poke soak snog marry carry bury hurry curry ferry wait weight late plate gate great tail tale sail sale nail whale mail pail pale stale ale dawn lawn prawn prawns yawn yawns corn horn horns born torn worn shorn porn ' +
    'attic lettuce letters betters sweaters tractor doctor nectar hector victor rector mint mints fort port ports sport sports court courts forks chalk hawk hawks pork stork storks walk talk talks sock clock rock rocks flock smock lock shock ' +
    'tune tunes dune noon balloon balloons spoonful cartoon raccoon raccoons baboon baboons bassoon lagoon typhoon macaroon macaroons ' +
    'fence pence hence tense tent tents scent cent bent rent went lens hens pens men when then den ' +
    'hill hills pill pills bill bills till will fill grill thrill chill frill frills ' +
    'left cleft theft right bright light lights night nights kite kites tight tights bite bites fright knight white ' +
    'flank flanks tank tanks bank banks thank thanks plank planks ankle ankles uncle ' +
    'fire choir wire tyre liar higher flyer friar buyer ' +
    'trench french wench bench stench clench wrench drench trenchcoat ' +
    'gun guns bun nun fun sun run ton tons ' +
    'river liver shiver sliver quiver giver ' +
    'ring rings bridge fridge midge fridges ' +
    'food mood rude nude nudes dude prude brood ' +
    'arms charms farms palms psalms calm barn yarn ' +
    'tickets crickets rockets pockets lockets sprockets ' +
    'peace grease fleece niece niece geese lease crease police ' +
    'love glove gloves dove doves shove ' +
    'heart tart cart art smart dart darts ' +
    'home foam comb gnome gnomes dome poem roam rome ' +
    'soon moon spoon prune june swoon ' +
    'war more door store floor snore boar bore').split(/\s+/)
    .filter((w, i, all) => w && w !== 'porn' && w !== 'snog' && all.indexOf(w) === i);
  const FUNCTION_WORDS = new Set("the a an our your my her his its we they he she is are was be go do not no yes to of and or for in on at with i you it this that from by we're i'm you're it's as if but us me him them there here until while about never ever always will can can't don't won't than what who when where how why after before through up down out off so too more behind near".split(' '));
  const DULL_FROM = LEXICON.indexOf('send'); // everything before this is food, animals, relatives and furniture: funnier, so cheaper
  const LEX = LEXICON.map((w, i) => ({ w, s: sounds(w), fn: FUNCTION_WORDS.has(w), dull: i >= DULL_FROM ? 0.45 : 0 }));

  // Cheapest cover of the sound string `s` by lexicon words, with up to `maxWords` words.
  function cover(s, avoid, maxWords, rand) {
    const n = s.length, best = [];
    for (let k = 0; k <= maxWords; k++) best.push(new Array(n + 1).fill(null));
    best[0][0] = { c: 0, words: [] };
    const noise = LEX.map(() => rand() * 0.5);
    for (let k = 0; k < maxWords; k++) for (let j = 0; j < n; j++) {
      const from = best[k][j]; if (!from) continue;
      for (let li = 0; li < LEX.length; li++) {
        const e = LEX[li]; if (avoid.has(e.w)) continue;
        const m = e.s.length, span = Math.min(n - j, m + 3);
        let prev = new Array(span + 1); prev[0] = 0;
        for (let x = 1; x <= span; x++) prev[x] = prev[x - 1] + drop(s[j + x - 1]);
        for (let y = 1; y <= m; y++) {
          const cur = new Array(span + 1); cur[0] = prev[0] + drop(e.s[y - 1]);
          for (let x = 1; x <= span; x++) cur[x] = Math.min(prev[x - 1] + sub(s[j + x - 1], e.s[y - 1]), prev[x] + drop(e.s[y - 1]), cur[x - 1] + drop(s[j + x - 1]));
          prev = cur;
        }
        const extra = noise[li] + e.dull + (e.fn ? 0.35 : 0) + (k ? 0.45 : 0);
        for (let x = 1; x <= span; x++) {
          const c = from.c + prev[x] + extra, t = best[k + 1][j + x];
          if (!t || c < t.c) best[k + 1][j + x] = { c, words: from.words.concat(e.w) };
        }
      }
    }
    let r = null;
    for (let k = 1; k <= maxWords; k++) { const t = best[k][n]; if (t && t.words.some(w => !FUNCTION_WORDS.has(w)) && !FUNCTION_WORDS.has(t.words[t.words.length - 1]) && (!r || t.c < r.c)) r = t; }
    return r;
  }

  const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  function ladder(phrase, steps, seed) {
    const rand = rng(seed || 1);
    let toks = phrase.trim().split(/\s+/).map(t => {
      const m = t.match(/^([^A-Za-z']*)(.*?)([^A-Za-z']*)$/);
      return { pre: m[1], w: m[2], post: m[3], fresh: true };
    });
    const show = () => { const s = toks.map(t => t.pre + t.w + t.post).join(' ').toLowerCase().replace(/\bi\b/g, 'I'); return s.charAt(0).toUpperCase() + s.slice(1); };
    const used = new Set(), out = [show()];
    for (let step = 0; step < steps; step++) {
      const options = [];
      for (let i = 0; i < toks.length; i++) for (let len = 1; len <= 2 && i + len <= toks.length; len++) {
        const span = toks.slice(i, i + len);
        if (span.every(t => FUNCTION_WORDS.has(t.w.toLowerCase())) || (len === 2 && span[0].post)) continue;
        const s = span.map(t => sounds(t.w)).join('');
        if (s.length < 2 || s.length > 16) continue;
        const avoid = new Set([...used, ...span.map(t => t.w.toLowerCase())]);
        const r = cover(s, avoid, s.length > 5 ? 3 : 2, rand); if (!r) continue;
        const stale = span.filter(t => !t.fresh).length;
        options.push({ i, len, words: r.words, cost: r.c / Math.sqrt(s.length) + stale * 1.3 + rand() * 0.25 });
      }
      if (!options.length) break;
      options.sort((a, b) => a.cost - b.cost);
      const o = options[0], a = toks[o.i], b = toks[o.i + o.len - 1];
      const repl = o.words.map((w, k) => ({ pre: k ? '' : a.pre, w, post: k === o.words.length - 1 ? b.post : '', fresh: false }));
      toks.splice(o.i, o.len, ...repl);
      o.words.forEach(w => { if (!FUNCTION_WORDS.has(w)) { used.add(w); used.add(w + 's'); used.add(w.replace(/s$/, '')); } });
      out.push(show());
    }
    return out;
  }

  // The one everybody knows.
  const CLASSIC = {
    order: "Send reinforcements, we're going to advance",
    ladder: [
      "Send reinforcements, we're going to advance",
      "Send rain for some mints, we're going to advance",
      "Send three enforced men, we're going to a vance",
      "Send three in four pants, we're going to a France",
      "Send three and four pants, we're going to a dance",
      "Send three and fourpence, we're going to a dance"
    ]
  };
  const norm = s => s.toLowerCase().replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();

  root.Mishear = {
    CLASSIC, sounds,
    ladder(phrase, steps = 5, seed) {
      if (norm(phrase) === norm(CLASSIC.order)) return CLASSIC.ladder.slice();
      return ladder(phrase, steps, seed);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
