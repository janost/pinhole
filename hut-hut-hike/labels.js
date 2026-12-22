'use strict';
// Wall labels, one per hanging, in order. After the last, the reel goes back to the seventh.
// {click} is click or tap, {km} the distance the town has really covered, {day} and {time} are now.
const LABELS = [
  { life: 'active 1561–65, thereafter elsewhere', title: 'The Village at Rest', medium: '1565. Oil on oak panel', inv: 'Department of Flemish Pictures, 1 of 6',
    text: 'Wegloop in deep snow. Van Loopen is admired for houses that keep still. Visitors are asked not to {click} on the picture, and on no account to {click} three times.' },
  { life: 'active 1561–65, and again since {day}', title: 'Foul Weather, with Village', medium: '1565. Oil on oak panel, damp', inv: 'Department of Flemish Pictures, 2 of 6',
    text: 'On this wall until recently: a village in snow. The village has since moved {km} km. The Department is treating this as a loan.' },
  { life: 'active 1561–65, and again since {day}', title: 'The Harvest, Trodden', medium: '1565. Oil on oak panel, chaff', inv: 'Department of Flemish Pictures, 3 of 6',
    text: 'Eighty-three buildings have crossed this field. The farmer has written to us twice. We have referred him to the Town Hall, which was among the first across.' },
  { life: 'active 1561–65, and again since {day}', title: 'Homeward, Autumn', medium: '1565. Oil on oak panel', inv: 'Department of Flemish Pictures, 4 of 6',
    text: 'One of the small huts is a privy. It was occupied when the town left. The family would like it known that they are catching up.' },
  { life: 'active 1561–65, and again since {day}', title: 'Night Piece with Comet', medium: '1565. Oil on oak panel, lamp-black', inv: 'Department of Flemish Pictures, 5 of 6',
    text: 'The comet is an omen. The Department will say of what, in writing, once the town has come to a stop. The lamps were lit by the householders, at a run.' },
  { life: 'active 1561–65, and again since {day}', title: 'The Spring Panel', medium: '1565. Oil on oak panel', inv: 'Department of Flemish Pictures, 6 of 6. Set complete since {time}',
    text: 'Van Loopen painted the year in six pictures, and this one was lost. Four books discuss its absence, two of them ours. It turns out to have been {km} km away. Nobody had asked the town.' },
  { life: 'active', title: 'The Village at Rest', medium: 'Oil on oak panel, still wet', inv: 'Department of Flemish Pictures, 1 of 6, second hanging',
    text: 'As before, give or take a street. The chimneys have been counted, and so has the privy. Visitors who can keep a secret may {click} as often as they like.' },
  { life: 'active', title: 'Foul Weather, Village Facing the Other Way', medium: 'Oil on oak panel', inv: 'Department of Flemish Pictures, 2 of 6, second hanging',
    text: 'The Department has stopped printing these labels in advance.' },
  { life: 'active', title: 'The Harvest, Trodden Again', medium: 'Oil on oak panel', inv: 'Department of Flemish Pictures, 3 of 6, second hanging',
    text: 'The farmer has withdrawn his complaint. He asks only to be told what time.' },
  { life: 'active', title: 'Homeward, by Another Way', medium: 'Oil on oak panel', inv: 'Department of Flemish Pictures, 4 of 6, second hanging',
    text: 'Distance to date, {km} km. The church maintains that it was never running, only leaning forward for some time.' },
  { life: 'active', title: 'Night Piece with the Same Comet', medium: 'Oil on oak panel', inv: 'Department of Flemish Pictures, 5 of 6, second hanging',
    text: 'The Department no longer locks this room at night. There seemed little point.' },
  { life: 'active', title: 'Spring, Signed', medium: 'Oil on oak panel', inv: 'Department of Flemish Pictures, 6 of 6, second hanging',
    text: 'The painter’s signature has been found at last. It is on the underside of the Town Hall, where nobody thinks to look until the Town Hall is overhead.' },
];
