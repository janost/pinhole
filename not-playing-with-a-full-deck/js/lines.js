// What is said about each of the twenty-seven.
export const NAMES = { K: 'king', Q: 'queen', J: 'jack', A: 'ace', 2: 'two', 3: 'three', 5: 'five', 6: 'six', 7: 'seven', 8: 'eight', 9: 'nine', 10: 'ten' }, OF = { h: 'hearts', s: 'spades', d: 'diamonds', c: 'clubs' };
export const name = id => `The ${NAMES[id.slice(0, -1)]} of ${OF[id.at(-1)]}`;
export const LINES = {
  As: 'You and everybody else.', Ah: 'Are you all right?', Ad: 'You went for the one that was looking at you.', Ac: 'Nobody ever picks it. It hasn’t blinked since.',
  Kh: 'He has a sword by his ear and he hasn’t said a word about it.', Ks: 'He knew before I did.', Kd: 'He’d like it known that he picked you.', Kc: 'Somebody’s uncle.',
  Qh: 'The safe choice. She’ll remember that.', Qs: 'I’d have been too frightened to think of her.', Qd: 'She is asking who you are.', Qc: 'She says nobody ever thinks of her. Well.',
  Jh: 'Count your tarts.', Js: 'Count your spoons.', Jd: 'My mother warned me about him.', Jc: 'He still can’t believe it.',
  '2s': 'The lowest one there, and you went and found it.', '3d': 'You’re trying to be difficult.', '5h': 'You started on the queen and lost your nerve.', '6c': 'Nobody thinks of the six of clubs. I had to check twice.', '7d': 'Everybody thinks they’re being original.', '7h': 'You do this with lottery tickets too.',
  '8s': 'A sensible card. It has a pension.', '9c': 'You counted them, didn’t you?', '9d': 'They call that one the curse of Scotland.', '10h': 'Greedy.', '10s': 'That’s a lot of shovels.'
};
