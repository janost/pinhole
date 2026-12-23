import { days } from './days.mjs'; import { proof } from './png.mjs';
const [n, k = 4, ...box] = process.argv.slice(2).map(Number);
const t = Date.now(), s = days[n - 1].draw(), st = s.set(); console.log('day', n, st.length, 'stones', s.regions.length, 'regions', Date.now() - t, 'ms');
proof(`day${n}.png`, st, k, box.length ? box : undefined);
