// Breaks the jar somewhere the main thread cannot see.
import { shatter } from './jar.js';
onmessage = e => { const f = shatter(...e.data); postMessage(f, [f.V.buffer, f.idx.buffer, f.walls.buffer, f.sites.buffer]); };
