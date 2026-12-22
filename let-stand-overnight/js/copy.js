'use strict';
/* What the drivers are thinking. Day lines, then lines for after nine. */
const DRIVERS = [
  ['Walt Pruitt', 'fourth time around', 'Four right turns and I am pointed the same way I was at breakfast.'],
  ['Mrs. Adele Voss', 'returning a casserole dish', 'The sky has a fork mark in it. I am not going to be the one to mention it.'],
  ['Ray Dombrowski', 'aluminum siding', 'I sold siding to every house in that loop. Nobody has ever driven out to complain.'],
  ['June Kessler', 'typing pool', 'My mother said marry a man near an off-ramp.'],
  ['Dr. Lyle Fenn', 'dentist', 'Everything out here smells like fruit. It has for years.'],
  ['Hank Orrin', 'in his brother\'s car', 'The merge works if you do not look at each other.'],
  ['Pauline Sato', 'county surveyor', 'I drew this road. I remember drawing an exit.'],
  ['Bud Albright', 'hauling one pumpkin', 'Whoever just leaned on the world, please stop.'],
  ['Carol Anne Teague', 'learner\'s permit', 'Dad says we can go home when I stop drifting. The road is what is drifting.'],
  ['Mr. Idris Cole', 'piano tuner', 'All the horns are flat today. Slightly less flat now. Flat again.'],
  ['Norma Pell', 'motel bookkeeping', 'Every guest we have checked in for one night.'],
  ['Stan and Lois', 'not speaking', 'He took the wrong loop in 1957 and I have been very good about it.'],
  ['Gus Haverly', 'orchard owner', 'Best quinces in the state. I can see them from every lane.'],
  ['Earl Tibbs', 'late for his own party', 'I can hear them singing. I have passed the house eleven times.'],
  ['Miss Opal Reyes', 'third grade', 'Class, what is thick, clear and holds a great many people up?'],
  ['Father Doyle', 'between services', 'I give the sermon on patience out here now. It carries.'],
];
const DRIVERS_NIGHT = [
  ['Walt Pruitt', 'ninetieth time around', 'If I close one eye the lights go soft and it is nearly a lake.'],
  ['Frances Bell', 'night nurse', 'Nobody has honked since midnight. We are all being careful with each other.'],
  ['Tom Achterberg', 'milk', 'There is a kitchen out there the size of the weather.'],
  ['Pauline Sato', 'county surveyor', 'I checked the drawing again. The exit was a coffee ring.'],
  ['Leonard Wick', 'drive-in projectionist', 'Same picture every night. A dessert, trembling. They cry at the end.'],
  ['Dot Hanley', 'waitress, off shift', 'My feet have been asleep since Tuesday. The rest of me is jealous.'],
  ['Mr. Idris Cole', 'piano tuner', 'The refrigerator out there is a B flat. I have made my peace with it.'],
  ['Someone\'s uncle', 'headlights off', 'I pulled the key out an hour ago. We are still moving.'],
  ['Hazel Morrow', 'taking the long way', 'In the morning they say it sets. I would like that.'],
  ['Ray Dombrowski', 'aluminum siding', 'All the windows I ever sold are lit up at once. That is something.'],
];
