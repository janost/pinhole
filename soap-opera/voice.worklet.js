import { Singer } from './singer.js';

registerProcessor('soprano', class extends AudioWorkletProcessor {
  constructor() { super(); this.singer = new Singer(sampleRate); this.port.onmessage = e => this.singer.send(e.data); }
  process(_, [out]) { this.singer.render(out[0], out[0].length, currentTime); for (let c = 1; c < out.length; c++) out[c].set(out[0]); return true; }
});
