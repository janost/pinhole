import { plan } from './route.js';
onmessage = ({ data: { id, x, y, r, depth, seed } }) => {
  let house = null;
  for (let k = 0; k < 6 && !(house && house.size <= depth); k++) { const h = plan(x, y, r, depth, seed + k * 101); if (h && (!house || h.size < house.size)) house = h; }
  postMessage({ id, house });
};
