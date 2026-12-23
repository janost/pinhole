// Tunes the band in the background, so the first mouthful doesn't stutter.
import { voices } from './voices.js';
onmessage = e => { const v = voices(e.data); postMessage(v, Object.values(v).map(a => a.buffer)); };
