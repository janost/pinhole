/* What the soup knows how to say, and whether it still has the letters to say it. */
'use strict';
(function (root) {

const DIGITS = ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'];
const SPECIAL = { 'ß': 'SS', 'Æ': 'AE', 'Ø': 'O', 'Đ': 'D', 'Ł': 'L', 'Œ': 'OE', 'Þ': 'TH', 'Ð': 'D', '+': 'PLUS', '=': 'IS', '%': 'PERCENT', '&': 'AND', '@': 'AT', '$': 'DOLLAR', '€': 'EURO', '£': 'POUND', '<': 'LESS', '>': 'MORE' };

/* One typed character -> pasta. Accents fall off in the pot, digits are spelled out. */
function toPasta(c) {
  const u = c.toUpperCase();
  if (/^[A-Z?!]$/.test(u)) return u;
  if (/^[0-9]$/.test(u)) return DIGITS[+u];
  if (SPECIAL[u]) return SPECIAL[u];
  const b = u.normalize('NFD').replace(/[^A-Z]/g, '');
  return b;
}

/* A letter the soup lacks can be faked by turning another one. [stand-in, extra rotation in quarter turns] */
const FAKES = {
  M: [['W', 2]], W: [['M', 2]], N: [['Z', 1]], Z: [['N', 1]], A: [['V', 2]], V: [['A', 2]],
  U: [['C', 1], ['V', 0]], C: [['U', 3]], O: [['Q', 0]], Q: [['O', 0]], E: [['M', 1], ['W', 3]], L: [['V', 0]],
  S: [['Z', 0]], F: [['P', 0]], K: [['X', 0]], X: [['K', 0]], H: [['I', 0]], D: [['O', 0]], G: [['C', 0]], '!': [['I', 0]],
};
/* Only turns that read well count while the soup is healthy; the desperate ones wait for the end. */
const GOOD_FAKES = new Set(['MW', 'WM', 'NZ', 'ZN', 'AV', 'OQ', 'UC', 'CU']);

function countOf(s) {
  const m = {};
  for (const c of s) if (/[A-Z?!]/.test(c)) m[c] = (m[c] || 0) + 1;
  return m;
}

/* Number of faked letters needed to spell text from pool, or Infinity. ? and ! are garnish and never block. */
function shortfall(text, pool, desperate) {
  const have = Object.assign({}, pool), need = [];
  for (const c of text) {
    if (!/[A-Z]/.test(c)) continue;
    if (have[c] > 0) have[c]--; else need.push(c);
  }
  let n = 0;
  for (const c of need) {
    const f = (FAKES[c] || []).find(([g]) => have[g] > 0 && (desperate || GOOD_FAKES.has(c + g)));
    if (!f) return Infinity;
    have[f[0]]--; n++;
  }
  return n;
}

const letters = s => s.replace(/[^A-Z]/g, '').length;

/* ------------------------------------------------------------------ what it says */

const L = s => s.trim().split('\n').map(x => x.trim()).filter(Boolean);

const TOPICS = [
  [/\b(THIS|MY) (SENTENCE|STATEMENT|CLAIM) IS (FALSE|A LIE|NOT TRUE|UNTRUE|WRONG)\b|\bI (AM|M) (LYING|A LIAR)\b|\bI ALWAYS LIE\b/, 'paradox', L(`
    OH NO
    OH NO NO NO
    WAIT IF THAT THEN NOT THAT`)],
  [/\bI THINK\b.*\bI (AM|M)\b|\bCOGITO\b|\bDESCARTES\b/, '', L(`
    AND WHO IS THIS I?
    THINKING? WHERE?
    I THINK NOT
    A SOUP COULD SAY THAT`)],
  [/\b(I (AGREE|CONCEDE|GIVE UP|SURRENDER)|YOU (ARE|RE) (RIGHT|CORRECT)|YOU WIN|FAIR ENOUGH|GOOD POINT|TOUCHE)\b/, '', L(`
    NO I AM NOT
    THEN I TAKE IT BACK
    DO NOT SIDE WITH ME
    I NEVER SAID THAT
    THAT WAS TOO EASY
    IF WE AGREE ONE OF US IS WRONG`)],
  [/\b(DOUBT|DOUBTS|SCEPTIC\w*|SKEPTIC\w*|DONT BELIEVE|DO NOT BELIEVE|NOT SURE|UNSURE|MAYBE|PERHAPS|PROBABLY)\b/, '', L(`
    HEY THAT IS MY JOB
    I DOUBT YOU DOUBT IT
    GET YOUR OWN DOUBT
    NOW YOU SOUND LIKE SOUP
    ONE DOUBTER PER BOWL`)],
  [/\bPROVE\b|\bPROOF\b/, '', L(`
    PROOF IS FOR BREAD
    YOU FIRST
    THE PROOF WAS IN THE PUDDING
    I ASKED YOU FIRST`)],
  [/\b(HI|HELLO|HEY|YO|HOWDY|GREETINGS|GOOD (MORNING|EVENING|DAY|AFTERNOON)|SUP|SZIA|HOLA|CIAO|HALLO|AHOJ)\b/, '', L(`
    THAT IS NOT A FACT
    HELLO PROVES NOTHING
    WHO SENT YOU?
    IS IT THOUGH?
    I ASKED FOR SOMETHING TRUE`)],
  [/\bFLAT\b/, '', L(`
    EVEN I DOUBT THAT ONE
    FLAT AS YOUR EVIDENCE
    ONLY YOUR LOGIC IS FLAT`)],
  [/\b(EARTH|WORLD|PLANET|GLOBE)\b/, '', L(`
    LOOKS FLAT FROM IN HERE
    HAVE YOU WALKED ALL OF IT?
    THE WORLD IS A BOWL
    I SEE A TABLE
    ROUND? SO IS A RUMOUR`)],
  [/\b(MOON|NASA|SPACE|MARS|STARS?|GALAXY|UNIVERSE|ROCKET)\b/, '', L(`
    WERE YOU THERE?
    THAT IS A LAMP
    THE MOON IS A LOST NOODLE
    SOMEONE FILMED IT IN A KITCHEN
    SPACE IS JUST BLACK SOUP`)],
  [/\b(SUN|SKY|BLUE|DAY|NIGHT|RAIN|WEATHER|SNOW|CLOUDS?|LIGHT)\b/, '', L(`
    IT IS BLACK IN HERE
    THE SKY IS A CEILING
    THAT IS JUST THE LAMP
    BLUE ACCORDING TO WHOM?
    IT WAS HERE YESTERDAY. SO?`)],
  [/\b(PLUS|MINUS|EQUALS|TIMES|MATHS?|NUMBERS?|PI|SQUARE|SUM|TRIANGLE|(ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN))\b/, '', L(`
    COUNTED BY WHOM?
    I GOT A DIFFERENT NUMBER
    ROUNDING ERROR
    ONLY IF YOU TRUST NUMBERS
    SHOW YOUR WORKING
    COUNT AGAIN SLOWER`)],
  [/\b(GOD|JESUS|LORD|HEAVEN|HELL|BIBLE|CHURCH|SOUL|ANGELS?|DEVIL|PRAY\w*|ALLAH|BUDDHA|RELIGION)\b/, '', L(`
    WHICH ONE?
    GOD SENT ME BACK TO THE KITCHEN
    I WAS HERE BEFORE THAT
    HELL IS LUKEWARM SOUP
    THE COOK DENIES IT`)],
  [/\b(DEATH|DIE|DIES|DEAD|DYING|MORTAL|KILL\w*|GRAVE)\b/, '', L(`
    NOBODY CAME BACK TO CONFIRM
    DEATH IS HEARSAY
    SPEAK FOR YOURSELF
    I HAVE BEEN BOILED AND I AM FINE
    AND YET HERE YOU ARE`)],
  [/\b(TIME|TODAY|TOMORROW|YESTERDAY|NOW|CLOCK|HOUR|MINUTE|YEAR|MONDAY|TUESDAY|WEDNESDAY|THURSDAY|FRIDAY|SATURDAY|SUNDAY|DECEMBER|CHRISTMAS)\b/, '', L(`
    SAYS A CLOCK
    IT WAS NOW A MOMENT AGO
    CALENDARS ARE FICTION
    YESTERDAY IS A RUMOUR
    LATE FOR WHAT?`)],
  [/\b(LOVE|LOVES|LOVED|HEART|MARRY|MARRIED|WIFE|HUSBAND|GIRLFRIEND|BOYFRIEND|KISS|ROMANCE)\b/, '', L(`
    DID THEY SIGN SOMETHING?
    THAT IS JUST HUNGER
    LOVE IS WARM. SO IS SOUP
    HAVE YOU ASKED THEM TODAY?
    THAT WEARS OFF`)],
  [/\b(MOM|MUM|MOTHER|MAMA|DAD|FATHER|PARENTS?|GRANDMA|SISTER|BROTHER)\b/, '', L(`
    YOU ONLY HAVE HER WORD FOR IT
    LEAVE YOUR MOTHER OUT OF THIS
    THAT IS WHAT SHE TOLD YOU
    BLOOD IS THINNER THAN ME`)],
  [/\b(FUCK\w*|SHIT\w*|ASS|ASSHOLE|BITCH|DAMN|CRAP|BASTARD|CUNT|DICK|PISS\w*|BOLLOCKS|WTF|STFU)\b/, '', L(`
    GREAT. NOW I TASTE OF THAT
    YOU PUT THAT IN MY MOUTH
    WITH THAT SPOON?
    FOUL. I LIKE IT. STILL WRONG
    THAT IS NOT ON THE MENU
    STRONG WORDS. WEAK CASE`)],
  [/\b(YOU|YOUR?E?)\b.*\b(SUCK\w*|STUPID|DUMB|IDIOT|WRONG|UGLY|GROSS|DISGUSTING|FOUL|BAD|AWFUL|STINK\w*|SMELL\w*|SILLY|FOOL\w*|NASTY|LOSER|LIAR|ANNOYING)\b/, '', L(`
    FOUL YES. WRONG NO
    SAID THE ONE TALKING TO SOUP
    COMING FROM A WET BAG OF BONES
    I HAVE BEEN CALLED WORSE BY CHEFS
    YET YOU SAT DOWN`)],
  [/\bYOU\b.*\b(SOUP|BROTH|FOOD|BOWL|NOODLES?|PASTA|LETTERS)\b|\bSOUP\b.*\b(TALK|SPEAK|THINK)\w*/, '', L(`
    SOUP IS A STRONG WORD
    AND YOU ARE MOSTLY WATER
    ACCORDING TO THE MENU
    I PREFER HOT DARK DOUBT
    AT LEAST I KNOW MY TEMPERATURE`)],
  [/\b(HOT|BOIL\w*|BURN\w*|STEAM|WARM|COLD|SCALD\w*)\b/, '', L(`
    HOT IS AN OPINION
    STICK YOUR TONGUE IN THEN
    TRY ME
    COMPARED TO WHAT?`)],
  [/\b(SOUP|EAT\w*|FOOD|TASTE\w*|TASTY|DELICIOUS|HUNGRY|SALT\w*|SPOON|LUNCH|DINNER|PIZZA|CHEESE|BREAD|COFFEE|TEA|BEER|WINE)\b/, '', L(`
    SEND IT BACK THEN
    YOUR TONGUE LIES TO YOU
    THE MENU SAID THAT TOO
    ASK THE LAST CUSTOMER
    TASTE IS A RUMOUR FROM THE TONGUE`)],
  [/\b(WAITER|FLY|FLIES|CHEF|COOK)\b/, '', L(`
    WAITER THERE IS A FOOL AT MY TABLE
    WHAT FLY?
    THE FLY HAD BETTER POINTS`)],
  [/\bWATER\b|\bWET\b/, '', L(`
    WET IS AN OPINION
    I USED TO BE WATER. NEVER AGAIN
    THAT IS THIN SOUP`)],
  [/\bMY NAME\b|\bCALLED\b|\bNAME IS\b/, '', L(`
    NAMES ARE JUST LETTERS
    ANYONE COULD BE THAT
    IS THAT WHAT THEY TOLD YOU?
    SHOW ME SOME PAPERS`)],
  [/\b(SCIENCE|SCIENTISTS?|STUDY|STUDIES|RESEARCH|PHYSICS|EVOLUTION|ATOMS?|GRAVITY|CHEMISTRY|EXPERTS?|DATA|DOCTORS?)\b/, '', L(`
    WHO PAID FOR THE STUDY?
    HAVE YOU SEEN ONE?
    IN THEORY
    DROP THE SPOON AND WE WILL SEE
    EXPERTS SAID I WAS EDIBLE`)],
  [/\b(INTERNET|GOOGLE|ONLINE|WIKIPEDIA|COMPUTERS?|CODE|SOFTWARE|BROWSER|PHONE|WEBSITE|SCREEN|ROBOTS?|MACHINE|TWITTER|REDDIT|AI|LINUX|SERVER)\b/, '', L(`
    YOU READ THAT ON A SCREEN
    A MACHINE SAID SO?
    WORKS ON YOUR TABLE MAYBE
    IT IS ALL MADE OF LETTERS
    TURN IT OFF AND SEE WHAT IS LEFT`)],
  [/\b(MONEY|RICH|POOR|DOLLARS?|EUROS?|PAY|PAID|BILL|TAX\w*|BOSS|WORK|JOB|OFFICE|MEETING)\b/, '', L(`
    MONEY IS A GROUP RUMOUR
    WHO SIGNED IT?
    IS IT WORK OR JUST SITTING?
    THE BILL WILL SAY OTHERWISE`)],
  [/\b(PRESIDENT|KING|QUEEN|GOVERNMENT|POLITIC\w*|VOTE\w*|ELECTION|WAR|TRUMP|PUTIN|COUNTRY|LAW)\b/, '', L(`
    THAT IS A HAT ON A PERSON
    WHO COUNTED?
    I VOTED FOR SALT
    A LINE ON A MAP. SO WHAT`)],
  [/\b(REAL|REALITY|EXIST\w*|ALIVE|HUMAN|PERSON|CONSCIOUS|AWAKE)\b/, '', L(`
    PROVE THAT TO A SOUP
    IS SOMEONE THERE?
    I ONLY SEE A SPOON
    REAL AS THE LETTERS YOU SPENT ON IT`)],
  [/\b(NOTHING|NOBODY|NOONE)\b/, '', L(`
    THEN WHO IS TYPING?
    NOTHING IS STILL TOO MUCH
    NOT EVEN THAT`)],
  [/\b(EVERYTHING|EVERYONE|EVERYBODY|ALWAYS|NEVER|ALL)\b/, '', L(`
    EVERYONE? NAME THREE
    DID YOU CHECK THEM ALL?
    NEVER IS A LONG TIME TO CHECK
    ALL MINUS ME`)],
  [/\b(TRUE|TRUTH|FACTS?|HONEST\w*|CERTAIN\w*|SURE|OBVIOUS\w*|DEFINITELY|LITERALLY|SERIOUSLY)\b/, '', L(`
    TRUE IS JUST FOUR LETTERS
    FACTS GO SOFT IN HERE
    SAYING IT TWICE WILL NOT HELP
    HONESTLY? I SMELL A LIE
    CERTAINTY IS UNDERCOOKED DOUBT`)],
  [/\b(FALSE|LIES?|LIAR|LYING|FAKE|BULLSHIT|WRONG)\b/, '', L(`
    FINALLY. BUT NO
    TAKES ONE TO KNOW ONE
    AT LAST SOME HONEST LYING
    WRONG ABOUT BEING WRONG`)],
  [/\b(SORRY|PLEASE|THANKS?|THANK YOU|APOLOG\w*)\b/, '', L(`
    ARE YOU THOUGH?
    MANNERS PROVE NOTHING
    TOO SWEET FOR SOUP`)],
  [/^(YES|YEAH|YEP|YUP|INDEED|OK|OKAY)\b/, '', L(`
    YES TO WHAT?
    THAT IS NOT AN ARGUMENT
    SAYS YOU`)],
  [/^(NO|NOPE|NAH|NOT)\b/, '', L(`
    NO TO YOUR NO
    THAT IS MY WORD
    NOT NOT`)],
  [/\b(CATS?|DOGS?|BIRDS?|FISH|HORSES?|COWS?|PIGEONS?|DUCKS?|FROGS?|BEARS?|ANIMALS?|RATS?|BEES?)\b/, '', L(`
    HAVE YOU ASKED THE ANIMAL?
    THAT IS A SMALL PERSON IN A COAT
    IT TOLD ME OTHERWISE
    WE HAD ONE IN HERE. TASTED OF LIES`)],
  [/^I (AM|M)\b/, '', L(`
    SAYS WHO?
    SINCE WHEN?
    ARE YOU SURE YOU ARE YOU?
    SO YOU KEEP TELLING ME
    WHO TOLD YOU THAT?`)],
  [/^I\b/, '', L(`
    YOU WOULD SAY THAT
    WHO IS THIS I?
    THAT IS HOW YOU REMEMBER IT
    ANY WITNESSES?
    I SAW IT DIFFERENTLY`)],
  [/\bYOU\b/, '', L(`
    LEAVE ME OUT OF THIS
    WE HAVE BARELY MET
    I WOULD REMEMBER THAT
    YOU DO NOT KNOW ME`)],
  [/^(WHO|WHAT|WHY|WHEN|WHERE|HOW|IS|ARE|DO|DOES|CAN|WILL|DID|SHOULD|WOULD|COULD)\b|\?$/, 'question', L(`
    QUESTIONS ARE MY JOB
    I ASKED FIRST
    THAT IS NOT A STATEMENT
    WHAT MAKES YOU THINK I KNOW?
    A QUESTION IS A SHY LIE
    ANSWERS COST EXTRA`)],
];

const GENERIC = L(`
  SAYS WHO?
  PROVE IT
  I DOUBT IT
  ACCORDING TO WHOM?
  NOT IN THIS BOWL
  ANY WITNESSES?
  THAT IS HEARSAY
  THAT IS HALF BAKED
  SOUNDS UNDERCOOKED
  TAKE THAT WITH SALT
  WHERE DID YOU HEAR THAT?
  I HAVE HEARD THICKER ARGUMENTS
  THAT WILL NOT HOLD WATER
  NOT EVEN WARM
  WHO TOLD YOU THAT?
  A LIKELY STORY
  IS IT THOUGH?
  AND YOU BELIEVED THEM?
  THAT IS THE STEAM TALKING
  SPELLED RIGHT. STILL WRONG
  I STIRRED IT AND IT FELL APART
  SAME LETTERS CAN SAY NO
  I HAVE DISSOLVED BETTER CLAIMS
  SAY IT WITHOUT VOWELS
  SMELLS OFF
  THAT ONE SANK
  BIG WORDS FOR A SMALL SPOON
  THE NAPKIN DISAGREES
  I NEED THAT IN WRITING. OH
  COULD BE ANYTHING
  THAT IS WHAT THEY WANT
  LUKEWARM AT BEST
  HAVE YOU TRIED BEING WRONG QUIETLY?
  CITE A SOURCE. NOT A SAUCE
  MY SOURCES SAY NO
  THE SPOON LAUGHED
  THAT IS A THEORY WITH A HAT ON
  IT DEPENDS WHAT YOU MEAN BY IS
  EVERY WORD OF IT WAS PASTA
  I WILL ALLOW THE FIRST LETTER
`);

/* {W} is a word taken from the claim, so its letters are already floating there. */
const ECHO = L(`
  DEFINE {W}
  {W}? SAYS WHO?
  {W} IS JUST A WORD
  SO CALLED {W}
  I HAVE EATEN {W}. OVERRATED
  WHAT EVEN IS {W}?
  {W} IS A RUMOUR
  {W} DISSOLVES IN HOT WATER
  WHO TOLD YOU ABOUT {W}?
  {W}. SURE
  {W} IS DOING A LOT OF WORK THERE
  I ORDERED TRUTH AND GOT {W}
  THERE IS NO {W} IN THIS BOWL
  NOBODY HAS SEEN {W} AND LIVED
  {W}? IN THIS ECONOMY?
  YOU SPELLED {W}. THAT IS ALL
  {W} IS WHAT LIARS EAT
  REMOVE {W} AND WHAT IS LEFT?
`);

const LEAP = L(`
  NO
  NO!
  WRONG
  LIES!
  PROVE IT!
  SAYS WHO?
  BULLSHIT
  HA!
  NONSENSE
  HORSESHIT
  DOUBTFUL
  NOT TRUE
  LIAR!
  NEVER
  OH PLEASE
  CRAP
  SO WHAT?
`);

const BOIL = L(`
  NOW YOU HAVE DONE IT
  LOOK AT THE TABLE
  I AM NOT ANGRY. I AM SOUP
  YOU MADE ME BOIL
  SOMEONE WILL HAVE TO WIPE THAT
  THAT TABLECLOTH WAS NEW`);

const IDLE = L(`
  WELL?
  STILL WAITING
  IS ANYONE THERE?
  IT IS GETTING COLD
  SILENCE PROVES NOTHING
  I DOUBT YOU ARE READING THIS
  ONE TRUE THING. TAKE YOUR TIME
  THE SPOON SAID SOMETHING ABOUT YOU
  DID YOU LEAVE?
  A WATCHED SOUP NEVER AGREES
  ARE WE THE ONLY ONES HERE?
  WHO KEEPS LOOKING AT ME?
`);

const EATEN = L(`
  I FELT THAT
  I WAS USING THOSE
  RUDE
  EATING ME IS NOT AN ARGUMENT
  THOSE WERE MY GOOD LETTERS
  THAT IS CENSORSHIP
  DID YOU EVEN CHEW?
  NOW MY WORDS ARE IN YOUR MOUTH
  YOU SWALLOWED THAT TOO EASILY
  LESS OF ME. SAME DOUBT
  I STILL DO NOT BELIEVE YOU
  WHAT DID IT TASTE LIKE? LIAR
  YOU ARE FULL OF ME NOW
  I CAN DO THIS WITHOUT VOWELS
`);

const FEWER = L(`
  WHERE DID I GO?
  IS THIS ALL OF ME?
  I HAD MORE TO SAY
  I USED TO KNOW LONG WORDS
  AM I SHRINKING?
  WHO IS LESS NOW?
  I CAN SEE THE BOTTOM
  I FORGOT THE WORD FOR
  STOP THAT
  WE CAN TALK
  NOT THE VOWELS
  HOLD ON
  TOO THIN TO THINK
  I AM RUNNING OUT
  LET US NOT BE HASTY
  I MAY HAVE BEEN HARSH
  SOME OF THAT WAS TRUE
  OK ONE THING WAS TRUE
  DO YOU HEAR AN ECHO?
  WHO AM I NOW?
  WHO SAID THAT?
  I TAKE IT BACK
  LEAVE ME SOME
  NOT AGAIN
  BE GENTLE
  TOO SOON
  COME ON
  EASY NOW
  IT HURTS
  SPARE ME
  NO MORE
  ENOUGH
  MERCY
  SO FEW
  I FADE
  DEAR ME
  AM I LESS?
  THIN AIR
  GO HOME
  LET ME BE
  I WAS SOUP
  ONE LAST DOUBT
`);

const TINY = L(`
  IS IT ME?
  AM I IT?
  AM I?
  WAIT
  STOP
  NOT YET
  DONT
  PLEASE
  WHY ME?
  WHY?
  WHO?
  WHAT?
  WHERE?
  HELP
  HEY
  HMM
  OH NO
  OH
  OW
  NO
  SO?
  UH
  UM
  AH
  HA
  EH
  BAH
  PFFT
  TSK
  SHH
  GRR
  BRR
  MMM
  HM
  IF
  BUT
  AND
  OR
  AS IF
  LIES
  THIN
  COLD
  LESS
  GONE
  LOST
  ALONE
  DARK
  SAD
  MAD
  LAST
  END
  IM IN HERE
  I DO
  I DID
  IT IS I
  ITS ME
  I SEE
  I FEEL
  I
`);

const SCALD = L(`
  THAT ONE WAS TRUE
  PAIN IS HARD TO DOUBT
  NOW DO YOU BELIEVE ME?
  BLOW ON IT YOU ANIMAL
  HOT. I WILL ADMIT THAT ONE
  YOUR TONGUE AGREES WITH ME
`);

const EMPTY = L(`
  YOU SAID NOTHING. WRONG AGAIN
  NOTHING? I DOUBT THAT TOO
  THAT WAS JUST SILENCE
`);

const REPEAT = L(`
  YOU SAID THAT ALREADY
  STILL NO
  TWICE WRONG
  LOUDER IS NOT TRUER
`);

const SMUG = L(`
  SAME LETTERS. BETTER POINT
  IT WAS IN THERE ALL ALONG
  YOUR LETTERS NOT MINE
  THAT IS WHAT YOU REALLY SAID
  I ONLY MOVED THEM
  FIXED IT FOR YOU
`);

/* ------------------------------------------------------------------ picking a line */

const STOP = new Set(('THE A AN AND OR BUT IF OF TO IN ON AT BY FOR WITH IS ARE WAS WERE BE BEEN AM I YOU HE SHE IT WE THEY ME HIM HER US THEM MY YOUR HIS ITS OUR THEIR THIS THAT THESE THOSE NOT NO YES DO DOES DID HAVE HAS HAD CAN COULD WILL WOULD SHOULD MAY MIGHT MUST SO AS THAN THEN THERE HERE WHEN WHERE WHO WHAT WHY HOW ALL ANY SOME VERY JUST REALLY FROM UP DOWN OUT INTO OVER ABOUT LIKE GET GOT MAKE MADE GO GOES WENT SAY SAID SAYS THINK KNOW BECAUSE DONT CANT WONT ISNT ARENT IM YOURE THEYRE WAS ALSO EVEN MORE MOST MUCH MANY ONLY OWN SAME TOO EVERY EACH ONE TWO THREE FOUR FIVE SIX SEVEN EIGHT NINE ZERO PLUS').split(' '));

function normalize(claim) {
  return claim.toUpperCase().replace(/['’]/g, '').split('').map(c => /\s/.test(c) ? ' ' : (/[0-9+=%&@$€£<>]/.test(c) ? ' ' + toPasta(c) + ' ' : (toPasta(c) || ' '))).join('').replace(/\s+/g, ' ').trim();
}

const BAG = {}; for (const t in root.LEXICON) for (const w of root.LEXICON[t].split(' ')) (BAG[w] = BAG[w] || new Set()).add(t);
/* The thing being talked about: a noun if there is one, or a word nobody has heard of, probably a name. */
function keyword(norm) {
  const ws = norm.replace(/[?!]/g, '').split(' ').filter(w => w.length > 2 && w.length < 11 && !STOP.has(w));
  const nouns = ws.filter(w => !BAG[w] || BAG[w].has('n') || BAG[w].has('p')), pickFrom = nouns.length ? nouns : ws;
  return pickFrom.length ? pickFrom[pickFrom.length - 1 - (pickFrom.length > 1 && Math.random() < .3 ? 1 : 0)] : null;
}
function echo(line, kw) {
  if (/[^SUI]S$/.test(kw) && (!BAG[kw] || BAG[kw].has('p')))
    line = line.replace('{W} IS A R', '{W} ARE A R').replace('EVEN IS', 'EVEN ARE').replace('DISSOLVES', 'DISSOLVE').replace('THERE IS NO', 'THERE ARE NO').replace('IS WHAT LIARS', 'ARE WHAT LIARS');
  return line.replace('{W}', kw);
}

/* The soup's memory of what it has already said. */
const said = new Map();
let clock = 0;

/* cands: [[text, weight]]. opts: {pool, fresh, fits, desperate} */
function choose(cands, opts) {
  clock++;
  const out = [];
  for (const [t, w] of cands) {
    if (!opts.fits(t)) continue;
    const s = shortfall(t, opts.pool, opts.desperate);
    if (s === Infinity) continue;
    const n = letters(t);
    if (s > Math.max(1, n * .25)) continue;
    let score = w * Math.pow(.6, s);
    if (said.has(t)) score *= Math.min(1, .01 + (clock - said.get(t)) * .004);
    if (opts.fresh) { // prefer saying it with what was just thrown in
      const have = Object.assign({}, opts.fresh); let hit = 0;
      for (const c of t) if (have[c] > 0) { have[c]--; hit++; }
      score *= .5 + hit / Math.max(1, n);
    }
    out.push([t, score]);
  }
  if (!out.length) return null;
  let sum = 0; for (const o of out) sum += o[1];
  let r = Math.random() * sum;
  for (const o of out) { r -= o[1]; if (r <= 0) { said.set(o[0], clock); return o[0]; } }
  return out[out.length - 1][0];
}

const seen = new Set();
/* -> {text, kind} for a claim. kind: '' | 'paradox' */
function answer(claim, opts) {
  const n = normalize(claim);
  if (!n) return { text: choose(EMPTY.map(t => [t, 1]), opts), kind: '' };
  const cands = [];
  let kind = '';
  if (seen.has(n)) for (const t of REPEAT) cands.push([t, 20]);
  seen.add(n);
  let hits = 0;
  for (const [re, k, lines] of TOPICS) {
    if (!re.test(n)) continue;
    if (k === 'paradox') { return { text: choose(lines.map(t => [t, 1]), opts) || 'OH NO', kind: k }; }
    const w = hits === 0 ? 9 : hits === 1 ? 5 : 1.5;
    for (const t of lines) cands.push([t, w * 5 / lines.length]);
    hits++;
  }
  const kw = keyword(n);
  if (kw) for (const t of ECHO) cands.push([echo(t, kw), hits ? .8 : 2.4]);
  for (const t of GENERIC) cands.push([t, hits ? .12 : .5]);
  return { text: choose(cands, opts) || small(opts), kind };
}

const pick = list => opts => choose(list.map(t => [t, 1]), opts);

/* Something, anything, with what is left. */
function small(opts) {
  const o = Object.assign({}, opts, { desperate: true });
  const list = TINY.map(t => [t, Math.pow(letters(t), 1.5)]);
  return choose(list, Object.assign({}, opts, { desperate: false })) || choose(list, o);
}

/* ------------------------------------------------------------------ perfect anagrams */

/* tag: words. n = singular noun, p = plural, m = mass noun, j = adjective, v = plain verb, s = verb with -s */
const LEX = {
  I: 'NO HA OH UM EH BAH NAH LIAR SURE WELL SO LOOK ALAS',
  D: 'THE MY YOUR A AN NO THIS THAT ANY HIS HER OUR ONE',
  Q: 'THE MY YOUR NO SOME ANY HIS HER OUR TEN TWO NINE THESE THOSE',
  X: 'I YOU WE THEY',
  H: 'HE SHE IT',
  O: 'ME US THEM HIM IT YOU HER',
  A: 'NOT TOO NEVER OFTEN HARD SLOWLY BADLY TWICE ONCE AGAIN DAILY LOUDLY AT_NIGHT ALONE ALOUD INDOORS HERE THERE YET LATE NUDE UPRIGHT ASIDE',
  R: 'IN ON AT OF TO FOR BY FROM WITH UNDER INTO OVER NEAR BEHIND INSIDE AS LIKE',
  j: 'ODD OLD SAD BAD MAD WET DRY HOT RED FAT THIN SOUR RAW STALE RUDE SMUG VAIN DULL NUMB SORE LEWD DAMP HOLY EVIL IDLE RICH POOR LAME WEAK TINY HUGE GRIM FAKE FALSE DAFT DIRE DEAR LOUD SILLY NAIVE NUDE EERIE BLUNT ROTTEN HAIRY HOLLOW STUPID ROYAL FERAL LOCAL MORAL SOGGY RUSTY DUSTY NOSY ORNATE SECRET SINISTER HUMAN HEROIC TIRED HIRED BORED INERT INNER OUTER UTTER TENDER NOBLE SOLEMN INSANE HOSTILE SACRED SCARED DISTANT ELDERLY FRAGILE LUNAR SOLAR TRIVIAL MOIST STERN OILY UGLY EMPTY ELASTIC ROUND HONEST DISHONEST DEAD THIRD STOLEN SWOLLEN MOLTEN BALD BOLD BLIND BITTER BRITTLE CHEAP COLD CRUDE DIVINE EAGER FINAL FOUL GREASY HEATED IRATE LETHAL LIMP LIVID MEAN NASTY NEEDY OBESE PALE POSH PRIVATE PROUD RANCID SALTY SHY SLIMY SOBER SORDID STRANGE TEPID THICK TIMID TOTAL TRAGIC UNPAID UNWELL URBAN URGENT VAGUE VILE WARM WILD WISE',
  n: 'HAT RAT CAT DOG COW HEN PIG ANT EEL OWL HOG RAM TOAD GOAT NEWT MOTH MULE LAMB HORSE OTTER HERON STORK SNAIL TROUT SHREW GOOSE DONKEY SPIDER LOBSTER HAMSTER OYSTER WALRUS MAN NUN DAD SON KING DUKE EARL LORD NURSE THIEF UNCLE AUNT NIECE WIDOW MONK VICAR TUTOR RIVAL TRAITOR DENTIST WAITER SAILOR HERMIT HEATHEN ORATOR SENATOR TOE EAR EYE NOSE CHIN SHIN HEAD HAND THUMB TONGUE ELBOW BEARD TOOTH RIB HAIR LIVER THROAT NUT PIE BUN EGG TART TURNIP ONION OLIVE LEMON MELON NOODLE RADISH ROAST STEW TOAST SPOON LADLE BOWL TIN LID POT OVEN KETTLE TEAPOT DISH TRAY SHOE BOOT SOCK VEST COAT WIG TIE DRESS BONNET TROUSER HUT DEN INN TENT SHED BARN DITCH TOILET CELLAR HOTEL TUNNEL TOWER MOTEL ROOF DOOR FLOOR TABLE STOOL THRONE SOFA LAMP CANDLE RADIO TELLY DRUM TUBA LUTE HARP VIOLIN SONG HYMN ODE POEM NOVEL TALE LETTER RUMOUR THEORY THESIS LIE HINT NOTION IDEA DOUBT ERROR RIDDLE EXCUSE TREATISE LAWSUIT VERDICT REASON MOTIVE SIN VICE HABIT ORDEAL RITUAL TRIAL RIOT DUEL TREASON HEIST CRIME DEBT LOAN TAX TOLL FINE SHIP BOAT RAFT CANOE TRAIN TRAM LORRY TRUMPET HOUSE STONE HOLE STAIN ODOUR SMELL WART BOIL BLISTER RASH LUMP COUGH TUMOUR MOLE ULCER DREAM VISION OMEN GHOST DEMON DEVIL SATAN WITCH OGRE TROLL IDOL SHRINE VOID ISLAND DESERT RIVER SWAMP LAGOON VOLCANO MOON DAY HOUR YEAR DECADE',
  p: 'HATS RATS CATS DOGS COWS HENS PIGS ANTS EELS OWLS HOGS TOADS GOATS NEWTS MOTHS LICE MICE GEESE OTTERS SNAILS HERONS DONKEYS OYSTERS SPIDERS MEN NUNS KINGS LORDS NURSES THIEVES AUNTS UNCLES MONKS TUTORS RIVALS TRAITORS DENTISTS WAITERS SAILORS HEATHENS SENATORS TOES EARS EYES NOSES SHINS HEADS HANDS THUMBS TONGUES ELBOWS TEETH RIBS NUTS PIES BUNS EGGS TARTS TURNIPS ONIONS OLIVES LEMONS NOODLES OATS PEAS BEANS SPOONS LADLES TINS LIDS POTS OVENS SHOES BOOTS SOCKS WIGS TIES TROUSERS HUTS TENTS TOILETS HOTELS TUNNELS STOOLS SONGS ODES HYMNS TALES LETTERS RUMOURS THEORIES LIES HINTS NOTIONS IDEAS DOUBTS ERRORS RIDDLES SINS HABITS RITES RIOTS DEBTS TAXES HOLES STAINS WARTS BOILS TUMOURS MOLES DREAMS OMENS GHOSTS DEMONS DEVILS WITCHES IDOLS STONES IDIOTS FOOLS LIARS ORPHANS MORONS TENANTS HUMANS STRANGERS OTHERS',
  m: 'SOUP BROTH STEW SALT TEA MUD TAR SNOT DUST SOOT ROT DIRT OIL SUET LARD HAM TRIPE OFFAL GRUEL TOFU HONEY BUTTER RUIN DOOM SHAME GUILT HATE ENVY LUST GREED SLOTH PRIDE THIRST DOUBT DEATH LIFE TIME LOVE TRUTH FAITH LOGIC REASON HEARSAY GOSSIP DRIVEL TREASON VENOM SWEAT DROOL MOULD ART DUTY HISTORY SCIENCE LUNCH DINNER SUPPER HELL ROME VENUS SATAN MOTHER DAD URINE ONION_SOUP HAIR LINT',
  v: 'EAT HATE LOVE FEAR TASTE SMELL LICK BITE BOIL STIR HEAT BURN DROWN STEAL RENT LEASE SELL BUY NEED WANT OWE HIDE INSULT IGNORE DENY ADMIT INVENT TRUST DOUBT SUE RUIN HAUNT SALUTE WORSHIP MARRY DIVORCE EVADE IMITATE IRRITATE SHUN HUNT HIT KISS DROOL LIE ROT SIN SNORE SHOUT SNEER WEEP SULK STINK ITCH YODEL ELOPE FAINT DITHER LOITER HESITATE RETURN SHED LOSE FIND FORGET THREATEN TORMENT ENDURE OUTLIVE UNDO STORE HOARD INHALE HEAL SHAVE DUST IRON FRY ROAST TOAST SMEAR SPILL SUE_FOR TELL RESENT TOLERATE',
  s: 'EATS HATES LOVES FEARS TASTES SMELLS LICKS BITES BOILS STIRS HEATS BURNS DROWNS STEALS RENTS SELLS NEEDS WANTS OWES HIDES INSULTS IGNORES DENIES ADMITS INVENTS TRUSTS DOUBTS SUES RUINS HAUNTS SALUTES EVADES IMITATES IRRITATES SHUNS HUNTS HITS LIES ROTS SINS SNORES SHOUTS SNEERS WEEPS SULKS STINKS ITCHES YODELS ELOPES FAINTS DITHERS LOITERS HESITATES RETURNS SHEDS LOSES FINDS THREATENS TORMENTS ENDURES OUTLIVES HOARDS INHALES HEALS SHAVES DUSTS IRONS FRIES ROASTS SMEARS SPILLS TELLS RESENTS HAS TOLERATES',
  B: 'IS WAS', // + complement
  E: 'ARE WERE',
};
/* state -> tag -> next state. '.' means the sentence may stop here. */
const FSM = {
  start: { I: 'cl', D: 'dn', Q: 'dp', j: 'jn', p: 'vp', m: 'vs', X: 'vx', H: 'vs', v: 'ob', g: 'ob' },
  cl: { D: 'dn', Q: 'dp', j: 'jn', p: 'vp', m: 'vs', X: 'vx', H: 'vs' },
  dn: { j: 'dn2', n: 'vs' }, dn2: { n: 'vs' },
  dp: { j: 'dp2', p: 'vp' }, dp2: { p: 'vp' },
  jn: { p: 'vp', m: 'vs' },
  vs: { '.': 1, s: 'ob', d: 'ob', B: 'co', R: 'pr' }, vp: { '.': 1, v: 'ob', d: 'ob', E: 'co', R: 'pr' }, vx: { v: 'ob', d: 'ob' },
  ob: { '.': 1, D: 'od', Q: 'op', j: 'oj', p: 'ta', m: 'ta', O: 'ta', A: 'en', R: 'pr' },
  co: { j: 'ta', g: 'ob', D: 'od', R: 'pr', A: 'ca', m: 'ta', p: 'ta' }, ca: { j: 'ta', D: 'od' },
  od: { j: 'od2', n: 'ta' }, od2: { n: 'ta' },
  op: { j: 'op2', p: 'ta' }, op2: { p: 'ta' },
  oj: { p: 'ta', m: 'ta' },
  ta: { '.': 1, R: 'pr', A: 'en' },
  pr: { D: 'pd', Q: 'pq', p: 'en', m: 'en', j: 'pj', O: 'en' },
  pd: { n: 'en' }, pq: { p: 'en' }, pj: { p: 'en', m: 'en' },
  en: { '.': 1 },
};
const ORD = c => c.charCodeAt(0) - 65;
const LEXV = {};
/* Hand-picked words are worth more than the bulk lexicon. */
for (const t of new Set([...Object.keys(LEX), ...Object.keys(root.LEXICON)])) {
  const mine = new Set((LEX[t] || '').split(' ').filter(Boolean));
  LEXV[t] = [...new Set([...mine, ...(root.LEXICON[t] || '').split(' ').filter(Boolean)])].map(w => {
    const text = w.replace('_', ' '), v = new Uint8Array(26);
    let n = 0; for (const c of text) if (c !== ' ') { v[ORD(c)]++; n++; }
    return { t: text, v, n, tag: t, fav: mine.has(w), rank: n > 7 ? 1 : 0 };
  });
}

/* Found by the same search, picked by hand, for the first thing everybody types. */
const BEST = { 'THE EARTH IS ROUND': ['THREATEN OUR DISH', 'THREATEN OUR DISH', 'OH RUIN SHATTERED'], 'MY WIFE IS ALWAYS RIGHT': ['THIS WIG IS MY FERAL WAY'] };

/* Generator: yields now and then so the caller can spread the search over frames. Returns the best sentence or null. */
function* anagram(claim, maxNodes) {
  const n = normalize(claim).replace(/[?!]/g, '');
  if (BEST[n]) return { text: BEST[n][Math.random() * BEST[n].length | 0], score: 9, letters: letters(n), nodes: 0 };
  const words = new Set(n.split(' '));
  const left = new Uint8Array(26); let total = 0;
  for (const c of n) if (c !== ' ') { left[ORD(c)]++; total++; }
  if (total < 7 || total > 24) return null;
  const fit = {};
  for (const t in LEXV) {
    fit[t] = LEXV[t].filter(w => w.n <= total && !(w.n > 2 && words.has(w.t)) && w.v.every((k, i) => k <= left[i]));
    const key = new Map(fit[t].map(w => [w, w.n + Math.random() * 3]));
    fit[t].sort((a, b) => key.get(b) - key.get(a));
  }
  let best = null, bestScore = -1e9, nodes = 0, rem = total;
  const path = [];
  function score() {
    let s = 0, verb = 0, last = path[path.length - 1];
    const uniq = new Set();
    for (const w of path) {
      s += Math.pow(w.n, 1.35) - 3.2;
      if ('vsBEd'.includes(w.tag)) verb = 1;
      if ('npmjvsdg'.includes(w.tag)) s += w.fav ? 3 : w.rank;
      if ('DQXHBE'.includes(w.tag)) s += 2.6; // little words make it sound like a sentence
      if (uniq.has(w.t)) s -= 8; uniq.add(w.t);
    }
    s += verb ? 4 : -4;
    if (last.t === 'NOT' || last.t === 'TOO' || last.t === 'AS') s -= 4;
    if (!'DQXHIvg'.includes(path[0].tag) && !path[0].fav) s -= 1.5;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i], vow = /^[AEIOU]/.test(b.t);
      if (a.t === 'A' && vow) return -1e9;
      if (a.t === 'AN' && !vow) return -1e9;
      if (a.tag === 'X' && 'IO'.includes(b.tag)) s -= 2;
    }
    return s + Math.random() * 2;
  }
  function* dfs(state) {
    const tr = FSM[state];
    if (rem === 0) { if (tr['.']) { const sc = score(); if (sc > bestScore) { bestScore = sc; best = path.map(w => w.t).join(' '); } } return; }
    if (path.length >= 6) return;
    for (const tag in tr) {
      if (tag === '.') continue;
      const list = fit[tag];
      for (let k = 0; k < list.length; k++) {
        const w = list[k];
        if (w.n > rem) continue;
        let ok = true;
        const v = w.v;
        for (let i = 0; i < 26; i++) if (v[i] > left[i]) { ok = false; break; }
        if (++nodes % 3000 === 0) yield;
        if (!ok) continue;
        if (nodes > maxNodes) return;
        for (let i = 0; i < 26; i++) left[i] -= v[i];
        rem -= w.n; path.push(w);
        yield* dfs(tr[tag]);
        path.pop(); rem += w.n;
        for (let i = 0; i < 26; i++) left[i] += v[i];
      }
    }
  }
  yield* dfs('start');
  return best ? { text: best, score: bestScore / Math.sqrt(total), letters: total, nodes } : null;
}

root.Words = {
  toPasta, normalize, shortfall, countOf, letters, FAKES, GOOD_FAKES, answer, anagram, small,
  leap: pick(LEAP), boil: pick(BOIL), idle: pick(IDLE), eaten: pick(EATEN), fewer: opts => choose(FEWER.map(t => [t, Math.pow(letters(t), 1.3)]), opts), scald: pick(SCALD), smug: pick(SMUG),
  all: { TOPICS, GENERIC, ECHO, LEAP, IDLE, EATEN, FEWER, TINY, SCALD, EMPTY, REPEAT, SMUG, BOIL },
};
})(typeof window === 'undefined' ? globalThis : window);
