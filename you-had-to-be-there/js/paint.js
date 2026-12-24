// The colours. Every place has its own paint box: a blue star gives a blue one, a red star a red one. Home is ultramarine and gold leaf.
const hex = s => [0, 2, 4].map(i => (parseInt(s.slice(i, i + 2), 16) / 255));
const box = o => ({ ...o, deep: hex(o.deep), light: hex(o.light), milk: hex(o.milk), star: hex(o.star), line: hex(o.line), ink: hex(o.ink), gold: hex(o.gold), white: hex(o.white), dark: hex(o.dark), skin: o.skin.split(' ').map(hex), hair: o.hair.split(' ').map(hex), sets: o.sets.split(', ').map(s => s.split(' ').map(hex)) });

export const HOME = box({
  name: 'lapis', deep: '0b1440', light: '1c3384', milk: '5f86cf', star: 'ffe9b0', line: 'f0bf55', ink: '170d14', gold: 'ecb743', white: 'f4e9d2', dark: '6d4533',
  skin: 'f1caa0 e9bb8d f3d3ae', hair: 'a4522a c98b33 6b4330 d9a548',
  sets: 'cf4730 f0bd62 2f8d80, e5a040 b8432f f5e3bd, 45997f f0cc74 d4543a, c4552f f3cd84 4a7fa6, 8ca650 dc9132 b03a48, d9808a 8a3f63 f3cd6d, dfb350 8f4b2e 4f9d98, 62a69c f2ddab cc4a55, bd6a3a ecce94 3d7a58, c95770 f2b954 53906c',
});
const AWAY = {
  blue: [
    box({ name: 'delft', deep: '1f57a4', light: '4d8fd6', milk: 'cfe4f7', star: 'ffffff', line: 'ffe08a', ink: '0d1c4a', gold: 'f6c64f', white: 'ffffff', dark: '23448c', skin: 'fbfdff e9f2fb', hair: '2d5fb0 f6c64f 1c3f86', sets: 'ffffff dbe9f8 f6c64f, eaf3fc a9cbee f6c64f, ffffff f6c64f 8fb8e6, d3e5f7 ffffff f09a5a' }),
    box({ name: 'celadon', deep: '4f9a8c', light: '9ed3bf', milk: 'e9f7e6', star: 'fffbe6', line: 'fff0c0', ink: '10262f', gold: 'f2c45a', white: 'fffdf2', dark: '27485a', skin: 'ffe3cf f7cdb8', hair: 'd8573c 20425c f0ab4a', sets: 'e8604a fff3dc 24557a, 24557a f7c566 ee7d62, fff3dc e8604a 2f7f86, f4a24c 21486a fff3dc, f08d86 fff3dc 1f4c66' }),
    box({ name: 'paper', deep: 'd9caa7', light: 'f0e6cd', milk: 'fbf5e6', star: '1d1410', line: 'b8402c', ink: '1a120f', gold: 'f0e2bd', white: 'fbf6e8', dark: 'cbbb98', skin: 'f8f0dc', hair: 'e4d6b4 efe4c8', sets: 'f8f0dc efe3c6 d3543c, f4ead2 f8f0dc c9b890, f8f0dc e6d9b8 d3543c, f1e6cb f8f0dc e3d5b2' }),
  ],
  white: [
    box({ name: 'malachite', deep: '06322c', light: '15695a', milk: '6fc7a4', star: 'fff2c8', line: 'f4cd6a', ink: '0a120f', gold: 'f0bd48', white: 'fbf1dc', dark: '4a2f2a', skin: 'ffd9b3 c98f6b f3c39a', hair: '3a2320 e0533a f0bd48', sets: 'e4502f ffe1a6 f6a5a0, f3b33e d1402f fff0d0, fff0d0 e4502f 7fd0b8, f28c6a 8c2338 ffe1a6, d43f57 ffd078 fff0d0, 9fd8c0 e4502f fff0d0' }),
    box({ name: 'orpiment', deep: 'c47512', light: 'f0b340', milk: 'fff0b8', star: 'fffdf0', line: '7a1f1c', ink: '26100f', gold: 'fff0a8', white: 'fffaeb', dark: '4b1d1f', skin: 'fff1dc ffe2c2', hair: '7a1f1c 26315e c4361f', sets: '27408b fffaeb c4361f, c4361f ffe9b8 27408b, 1f7a74 fffaeb 8f1f35, fffaeb 27408b c4361f, 8f1f35 ffd9c0 1f7a74, 5b2a68 ffe9b8 c4361f' }),
    box({ name: 'aubergine', deep: '260c33', light: '5d2672', milk: 'c983cf', star: 'fff0d8', line: 'ffc46b', ink: '14061a', gold: 'ffc24d', white: 'fff3e4', dark: '45255e', skin: 'ffd6bf c4b2ea f3b9a4', hair: 'ff8a4c 3f9c8a ffd75e', sets: 'ff7f5c ffe08f 53b59c, a9d15e ff9d5c fff3e4, 5cc0b4 ffe08f ff6f7d, ffb347 d94f7a fff3e4, f78fb0 ffd75e 53b59c, fff3e4 ff7f5c a9d15e' }),
  ],
  red: [
    box({ name: 'madder', deep: '3d0613', light: '8c1a2b', milk: 'ef7d5e', star: 'fff0cc', line: 'ffcf70', ink: '18040a', gold: 'f7c049', white: 'fff2dd', dark: '47212c', skin: 'ffdfbf f7c9a8', hair: '2f6f7a f7c049 1f3d52', sets: 'fff2dd f3b04a 3f8f94, 58aaa6 fff2dd f7c049, f3b04a 2d6a78 fff2dd, 93c9c0 e9643c fff2dd, ffcfa0 3f8f94 f7c049, 3b7f8c ffd9a0 f08a5d' }),
    box({ name: 'lampblack', deep: '060507', light: '1f1a24', milk: '6a5a6e', star: 'ffffff', line: 'ff5a3c', ink: '000000', gold: 'ffc62e', white: 'ffffff', dark: '54343c', skin: 'ffd0a8 ff9f86 ffe3c9', hair: 'ff3d2e ffc62e 2fa8a0', sets: 'ff4a32 ffd23f ffffff, 12b5a6 ffe9c2 ff4a32, ffb01f ff4a32 ffffff, ff7fa5 ffd23f 12b5a6, 4d8dff ffffff ffb01f, ffffff ff4a32 12b5a6' }),
    box({ name: 'coral', deep: 'b83f3b', light: 'f08a72', milk: 'ffd9b8', star: 'fffbe8', line: 'fff0b0', ink: '2a0c18', gold: 'ffe07a', white: 'fffaf0', dark: '4b2140', skin: 'fff0dc ffe0c8', hair: '1f3f66 ffe07a 4b2140', sets: '1f4f78 fff0dc ffd166, fffaf0 1f4f78 ffd166, 17756f ffe8c4 fffaf0, ffd166 17756f fffaf0, 2f2a5e ffc9a8 ffd166, fff0dc 2c8a83 1f4f78' }),
  ],
};
// The paint box for a star of this colour (B−V), never the same one twice running.
export function boxFor(colour, seed, last) { const kind = AWAY[colour < .12 ? 'blue' : colour < .95 ? 'white' : 'red'].filter(b => b !== last); return kind[seed % kind.length]; }

// Eight paints for each of the figures, as pixels: skin, three colours of its own, gold, hair, white, dark.
export function paints(b, count, seed) {
  const out = new Uint8Array(count * 9 * 4).fill(255);
  for (let n = 0; n < count; n++) { const s = b.sets[(n * 7 + 3 + seed) % b.sets.length], row = [b.white, b.skin[(n + seed) % b.skin.length], s[0], s[1], s[2], b.gold, b.hair[(n + seed) % b.hair.length], b.white, b.dark]; row.forEach((c, k) => c.forEach((v, i) => { out[(n * 9 + k) * 4 + i] = Math.round(v * 255); })); }
  return out;
}
