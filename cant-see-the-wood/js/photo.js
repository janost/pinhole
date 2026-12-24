// The camera. It works perfectly: a print is exactly what was on the screen at that moment. So there is never anything on it.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PAPER = '#f1ecdc', INK = '#26241d';

export class Camera {
  constructor(canvas, tray) { this.canvas = canvas; this.tray = tray; }
  /** Takes the picture and puts a print in the tray. what: who was really there. size: how wide a grain is. */
  take(what, size) {
    const full = document.createElement('canvas'), d = new Date(), when = `${d.getDate()} ${MONTHS[d.getMonth()]}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; full.width = this.canvas.width; full.height = this.canvas.height; full.getContext('2d').drawImage(this.canvas, 0, 0);
    const print = document.createElement('button'), small = document.createElement('canvas'), w = 132, h = 96, cap = document.createElement('span'), at = document.createElement('small'); print.type = 'button'; print.className = 'print'; print.title = 'Keep this one'; print.style.setProperty('--tilt', (Math.random() * 7 - 3.5).toFixed(1) + 'deg');
    small.width = w; small.height = h; small.getContext('2d').drawImage(full, full.width - w >> 1, full.height - h >> 1, w, h, 0, 0, w, h); cap.textContent = what; at.textContent = when; print.append(small, cap, at); print.setAttribute('aria-label', `Photograph of ${what}, ${when}. It shows nothing. Save it.`);
    print.addEventListener('click', () => this.keep(full, what, when)); const old = [...this.tray.children].filter(p => !p.classList.contains('gone')); if (old.length > 2) this.drop(old[0]); this.tray.append(print); requestAnimationFrame(() => requestAnimationFrame(() => print.classList.add('out')));
    clearTimeout(print.timer); print.timer = setTimeout(() => this.drop(print), 40000);
  }
  drop(p) { p.classList.add('gone'); p.classList.remove('out'); setTimeout(() => p.remove(), 700); }
  /** The whole picture, on card, as a file. */
  keep(full, what, when) {
    const k = Math.max(1, Math.round(1500 / full.width)), W = full.width * k, H = full.height * k, e = Math.round(Math.min(W, H) * .05), foot = e * 2.6, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W + e * 2; c.height = H + e + foot; g.fillStyle = PAPER; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingEnabled = false; g.drawImage(full, e, e, W, H);
    g.fillStyle = INK; g.textBaseline = 'middle'; g.font = `500 ${e * .82}px Rubik, sans-serif`; g.fillText(what, e, H + e + foot * .5); g.textAlign = 'right'; g.font = `400 ${e * .6}px Rubik, sans-serif`; g.fillText(when, W + e, H + e + foot * .5);
    c.toBlob(b => { const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = 'you-had-to-be-there.png'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 9000); });
  }
}
