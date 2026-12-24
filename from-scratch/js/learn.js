// The worker: learns one body at a time and tells about every generation.
import { load } from './body.js';
import { learn } from './evolve.js';

const ready = load(new URL('./body.wasm', import.meta.url));
onmessage = async e => {
  const { id, plan, beat, seed, budget, pose } = e.data; await ready;
  const g = learn(plan, beat, seed, budget, pose, () => performance.now()); for (;;) { const { value, done } = g.next(); postMessage({ id, done, ...value }); if (done) return; }
};
