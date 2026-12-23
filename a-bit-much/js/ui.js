// The words. There are not many.
const $ = id => document.getElementById(id);

export class UI {
  constructor({ say, again, wake, mute }) {
    this.line = $('line'); this.noteEl = $('note'); this.how = $('how'); this.title = $('title'); this.ready = false; this.ended = false;
    const go = () => { wake(); if (this.ended) { this.reset(); again(); } else if (this.ready) say(); };
    this.line.addEventListener('click', e => { e.stopPropagation(); go(); });
    // Anywhere will do. Dragging is stroking him, which is a different thing from speaking.
    let from = null;
    addEventListener('pointerdown', e => { wake(); from = e.target.closest('button') ? null : { x: e.clientX, y: e.clientY, t: e.timeStamp }; });
    addEventListener('pointerup', e => { if (from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 12 && e.timeStamp - from.t < 600 && !this.ended) go(); from = null; });
    addEventListener('keydown', e => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'm') $('mute').click();
      else if ((e.key === ' ' || e.key === 'Enter') && !(document.activeElement instanceof HTMLButtonElement)) { e.preventDefault(); go(); }
    });
    $('mute').addEventListener('click', e => { const on = mute(); e.currentTarget.textContent = on ? 'sound on' : 'sound off'; e.currentTarget.setAttribute('aria-pressed', on); });
  }
  show(text) { const l = this.line; clearTimeout(this.gone); l.hidden = false; l.textContent = text; void l.offsetWidth; l.classList.add('on'); document.body.classList.add('cued'); this.ready = true; }
  cue(text, n) {
    this.quiet(); this.show(`“${text}”`);
    if (n === 0) { this.how.textContent = matchMedia('(pointer: coarse)').matches ? 'tap to say it' : 'click to say it'; this.how.classList.add('on'); }
  }
  clear() { this.ready = false; const l = this.line; l.classList.remove('on'); this.how.classList.remove('on'); document.body.classList.remove('cued'); this.gone = setTimeout(() => { l.hidden = true; this.how.textContent = ''; }, 500); }
  quiet() { this.noteEl.classList.remove('on'); this.noteEl.style.display = 'none'; clearTimeout(this.hush); }
  note(text) { this.line.hidden = true; const n = this.noteEl; n.style.display = ''; n.textContent = text; void n.offsetWidth; n.classList.add('on'); }
  end() { this.title.hidden = false; void this.title.offsetWidth; this.title.classList.add('on'); this.ended = true; }
  offerAgain() { this.quiet(); this.show('Again'); }
  reset() { this.ended = false; this.title.classList.remove('on'); setTimeout(() => { if (!this.ended) this.title.hidden = true; }, 2600); this.clear(); }
}
