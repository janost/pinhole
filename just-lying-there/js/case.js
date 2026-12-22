'use strict';
// Who they are, where they have been, and what they have to say for themselves.
JLT.Case = (() => {
  const hash = JLT.Crystal.hash;
  const FIRST = 'Ursina,Reto,Heidi,Beat,Gion,Annelies,Urs,Vreni,Flurin,Regula,Jürg,Sepp,Rosmarie,Köbi,Ladina,Hansruedi,Trudi,Curdin,Margrit,Ueli,Seraina,Alois,Käthi,Ruedi,Barbla,Walti,Silvia,Placi,Dorli,Fritz,Menga,Otmar,Berta,Clà,Hedwig,Balz,Lisbeth,Gaudenz,Elsbeth,Noldi,Verena,Duri,Babette,Moritz,Idda,Xaver,Nesa,Melchior,Theres,Andri,Klara,Hannes,Mina,Kaspar,Orsola,Emil,Zita,Luzi,Agatha,Röbi,Marili,Baltasar,Pia,Godi'.split(',');
  const LAST = 'Zgraggen,Imboden,Abderhalden,Zumstein,Fankhauser,Inderbitzin,Nötzli,Hürlimann,Bärtschi,Gschwend,Zurbriggen,Supersaxo,Ammann,Schnyder,Wäfler,Brünisholz,Oberhänsli,Zbinden,Stucki,Rüegsegger,Flück,Cadisch,Camenisch,Blumenthal,Wyss,Kälin,Betschart,Schelbert,Gwerder,Arnold,Furrer,Lötscher,Burgener,Imhof,Aufdenblatten,Biner,Perren,Taugwalder,Julen,Kronig,Lauber,Anthamatten,Summermatter,Ruppen,Schmidhalter,Zenklusen,Werlen,Wyer,Nüesch,Eggenberger,Göldi,Frischknecht,Tobler,Signer,Inauen,Manser,Dörig,Fässler,Koller,Rusch,Sutter,Streuli,Vögeli,Zuppiger'.split(',');
  const PAST = [
    'a puddle in Ulm', 'part of the Rhône', 'soup, briefly', 'steam off a horse', 'fog at Zürich airport. Eleven flights', 'half a cloud over Genoa', 'a tear, at a wedding', 'holy water', 'ice in a gin and tonic', 'the good end of Lake Garda', 'hail. Not proud of it',
    'a curling rink', 'an ornamental fountain', 'dew', 'a garden hose in Chur', 'the North Sea', 'a snowball. It hit a policeman', 'a glacier, for nine thousand years', 'condensation on a tram window', 'a hot water bottle', 'drool. A dog\'s', 'a cloud shaped like a duck', 'most of the Danube', 'black ice on the A13',
    'somebody\'s bath', 'the wet bit of a wet floor sign', 'a cold sweat', 'fondue. It should not have been in the fondue', 'a leak nobody could find', 'the Aare, in no hurry', 'a drip in a cave. One stalactite, unfinished', 'a flower vase', 'fire brigade', 'a swimming pool in Bregenz. Shallow end', 'spit, competitive', 'the Atlantic', 'a tea nobody drank', 'a rainbow, lower left', 'breath on a mirror', 'a carp pond', 'a snowman. Different one',
  ];
  const SAID = [
    'I was only lying there. Then {P} landed on me.',
    'We were all lying down. {P} got up first.',
    'I weigh three milligrams. Talk to {P}.',
    'Everybody was moving, so I moved. {P} was already moving.',
    'I didn\'t push anyone. I was pushed into someone. By {P}.',
    'I\'ve been in that drift since November. I have a routine. {P} does not.',
    'I had my arms out, all six. {P} will tell you it was five.',
    'I saw nothing. It was very white. But it was {P}.',
    'I was holding on. {P} let go.',
    'I\'m not saying it was {P}. I\'m saying I was fine, and then there was {P}.',
    'I was asleep. We hibernate. {P} doesn\'t.',
    'I thought it was the ski lift. It was {P}.',
    'Twelve weeks it took me to get comfortable. It took {P} two seconds.',
    'I knew Ott. We all knew Ott. He owed {P} money.',
    'You don\'t make your own decisions in a slab. {P} does.',
    'Is this about the parking? No? Then it was {P}.',
    'I\'d like it written down that I melted a little. {P} didn\'t.',
    'I had a cousin in that snowman. Ask {P} if that crossed anyone\'s mind.',
    'I tried to stop. Have you ever tried to stop? {P} didn\'t even try.',
    'I fell once, in December. That\'s legal. What {P} did is something else.',
    'Officer, I\'m ninety percent air. {P} is the other ten.',
    'If {P} jumped off a cliff, would I? Apparently.',
    'I can\'t feel my arms. I never could. {P} did this.',
    'I was minding my own hexagon. Then {P}.',
    'No two of us are alike, so you\'ll have no trouble finding {P}.',
    'I only came for the winter. {P} lives here.',
    'He was a snowman. He was one of us. Ask {P} how that feels.',
    'I was facing six ways and {P} came from the seventh.',
  ];
  const nf = new Intl.NumberFormat('en-GB');
  const C = { nf: (n) => nf.format(n) };
  C.name = (id) => FIRST[Math.floor(hash(id * 3 + 11) * FIRST.length)] + ' ' + LAST[Math.floor(hash(id * 5 + 23) * LAST.length)];
  C.no = (id) => 'No. ' + nf.format(id);
  C.past = (id) => {
    const a = Math.floor(hash(id * 7 + 1) * PAST.length); let b = Math.floor(hash(id * 7 + 2) * (PAST.length - 1)); if (b >= a) b++;
    const y = 2024 - Math.floor(3 + 40 * hash(id * 7 + 3) ** 2), z = y - Math.floor(2 + 160 * hash(id * 7 + 4) ** 2);
    if (hash(id * 7 + 5) < .012) return [['1912', 'an iceberg. April. No further questions'], [String(y), PAST[b]]];
    return [[String(z), PAST[a]], [String(y), PAST[b]]];
  };
  C.body = (id) => {
    const c = JLT.Crystal.params(id), T = JLT.Crystal.TEMP[c.kind] - Math.floor(hash(id * 9 + 4) * 3);
    const mm = c.kind === 4 ? .6 + 1.1 * hash(id * 9 + 5) : 1.6 + 3.1 * hash(id * 9 + 5), k = JLT.Crystal.KINDS[c.kind];
    return `${k[0].toUpperCase() + k.slice(1)}, ${mm.toFixed(1)} mm across. Grown at ${T < 0 ? '\u2212' + -T : T} °C.`;
  };
  // Cycle through the statements so nobody repeats somebody else within one inquiry.
  let deck = [], turn = 0;
  C.shuffle = (seed) => { deck = SAID.map((s, i) => [i === 0 ? -1 : hash(seed * 77 + i), s]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); turn = 0; };
  C.says = (parentId) => deck[turn++ % deck.length].replace('{P}', C.name(parentId));
  C.SHORT = ['not me', 'not me', 'it was {P}', 'ask {P}', 'not me', '{P}', 'him', 'her', 'not me', 'I was lying there', 'not me', 'behind me', '{P} did', 'not me'];
  C.LAST = [
    ['I fell. It\'s the only thing I\'ve ever done.', 'Nobody. I was the last one in. There was nobody left up there.'],
    ['There was a space. It looked free.', 'Nobody. You had just made room.'],
    ['I waited until it was quiet.', 'Nobody. I thought it was my turn.'],
  ];
  C.REMARKS = {
    moon: ['The moon saw everything. It has since set.'],
    hat: ['One top hat. Not paid for.', 'He bought it on credit in 1987. The shop is still waiting.'],
    ott: ['Ott, in happier times.', 'Two eyes, coal, not paid for.', 'The carrot was also a loan.'],
    village: ['Eleven households. He owed all of them.', 'The village was asleep. It has eleven witnesses, all of them asleep.'],
    refuge: ['A man was practising the alphorn here. Noise does not set off avalanches. Released at 6:40.'],
    forest: ['The trees stand where avalanches do not go. They have known for two hundred years and told nobody.', 'The forest saw nothing. It was facing up.'],
    rock: ['The mountain declined to comment.', 'The mountain has been here for thirty million years and has never started anything.'],
    still: ['This snow did not move. It has an alibi, and so do its neighbours.', 'Not involved. Still lying there.'],
  };
  return C;
})();
