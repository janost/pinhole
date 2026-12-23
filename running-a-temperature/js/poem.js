// "The Land of Counterpane", Robert Louis Stevenson, 1885. Each word in {} is a set of words the machine might have meant, likeliest first.
// They are drawn the way a language model draws them: weights divided by the temperature, then a softmax. At 0 it can only be the first one.
const TEXT = `
When I was {sick|thick|quick|wax|a brick} and lay {a-bed|in bread|in lead|unfed|on Fred},
I had two {pillows|billows|willows|pillars|armadillos} {at|in|through|for|and} my {head|bread|shed|bed|thread},
And all my {toys|noise|boys|voice|oysters} {beside|inside|behind|despite|beside} me {lay|bay|neigh|gave way|sway}
To keep me {happy|snappy|floppy|unhappy|a puppy} all the {day|hay|way|whey|bouquet}.

And {sometimes|something|some mimes|some limes|sometimes} for an {hour|owl|flour|eel|eyeful} or {so|toe|crow|snow|dough}
I {watched|hatched|wound|scratched|ate} my {leaden|leavened|eleven|heavenly|melon} {soldiers|shoulders|spiders|sausages|solstice} {go|grow|glow|snow|goat},
With different {uniforms|unicorns|chloroforms|cuneiforms|chrysanthemums} and {drills|gills|bills|quills|grilles},
Among the {bed-clothes|bed-crows|dead toes|hedgerows|red nose}, through the {hills|eels|pills|heels|hills};

And sometimes {sent|lent|bent|meant|scent} my {ships|lips|hips|chips|sheep} in {fleets|sheets|teeth|pleats|fleece}
All {up|cup|pup|hiccup|up} and {down|brown|drown|gown|clown} among the {sheets|sheep|streets|beets|feet};
Or {brought|thought|caught|bought|broth} my {trees|knees|bees|cheese|threes} and {houses|blouses|mouses|trousers|hoses} {out|trout|shout|sprout|doubt},
And {planted|panted|haunted|plaited|planned} {cities|kitties|ditties|sixties|settees} all {about|a trout|a pout|no doubt|about}.

I was the {giant|client|pliant|quiet|lion} {great|grate|gate|grape|great} and {still|shrill|ill|krill|spill}
That {sits|knits|spits|fits|sifts} upon the {pillow-hill|pillow-pill|willow-bill|yellow-gill|electric bill},
And {sees|bees|sneezes|cheese|seize} before him, {dale|whale|snail|nail|kale} and {plain|brain|drain|rain|grain},
The {pleasant|peasant|pheasant|present|absent} {land|hand|lamb|band|gland} of {counterpane|counter-pain|countless rain|a weathervane|encounter brain}.`;

export const STANZAS = TEXT.trim().split('\n\n').map(s => s.split('\n').map(l => l.split(/(\{[^}]*\})/).filter(Boolean).flatMap(p => p[0] === '{' ? [p.slice(1, -1).split('|')] : p.trim() ? [p.trim()] : [])));

// Draws one of the options at temperature T.
export function draw(options, T) {
  if (T < .02) return options[0]; const w = options.map((_, i) => Math.exp(-2.1 * i ** .8 / T)); let r = Math.random() * w.reduce((a, b) => a + b);
  return options[w.findIndex(x => (r -= x) <= 0)] ?? options[0];
}

// The caption line. Words arrive one at a time; an uncertain one tries a few answers before it settles, and in a high fever never quite does.
export function createCaption(el) {
  let words = [], born = 0, on = false;
  return {
    say(line) {
      el.replaceChildren(); born = 0; on = true; words = [];
      for (const part of line) { const loose = Array.isArray(part); for (const text of loose ? [part[0]] : [part]) { const s = document.createElement('span'); s.textContent = text; if (words.length && !/^[,.;]/.test(text)) el.append(' '); el.append(s); words.push({ s, options: loose ? part : null, at: 0, next: 0 }); } }
      words.reduce((t, w) => (w.at = t, t + .16 + .045 * w.s.textContent.length), .1); el.classList.add('on');
    },
    hush() { on = false; el.classList.remove('on'); },
    get time() { return born; }, get on() { return on; },
    tick(dt, T) {
      if (!on) return; born += dt;
      for (const w of words) {
        const age = born - w.at; w.s.classList.toggle('said', age > 0); if (!w.options || age < 0) continue;
        if (born > w.next && (age < .9 || T > 1.15)) { const now = draw(w.options, T); if (now !== w.s.textContent) { w.s.textContent = now; w.s.classList.toggle('odd', now !== w.options[0]); } w.next = born + (age < .9 ? .3 : 1.1 + Math.random() * 6 / T); }
      }
    },
  };
}
