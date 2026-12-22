// The paper label in the middle of the record.
export function drawLabel(n) {
  const cv = document.createElement('canvas'); cv.width = cv.height = n;
  const x = cv.getContext('2d'), c = n / 2, u = n / 1024; x.translate(c, c); x.scale(u, u);
  const F = "Federo, 'Gill Sans', 'Trebuchet MS', sans-serif", gold = '#e0b264';
  const g = x.createRadialGradient(0, 0, 30, 0, 0, 512); g.addColorStop(0, '#6e1712'); g.addColorStop(.8, '#5c100e'); g.addColorStop(1, '#470b0b');
  x.fillStyle = g; x.fillRect(-512, -512, 1024, 1024);
  x.strokeStyle = gold; x.fillStyle = gold; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (const [r, w] of [[492, 5], [480, 2], [150, 2], [142, 5]]) { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }
  const arc = (text, r, a0, size, track, flip) => {
    x.font = `${size}px ${F}`; const w = [...text].map(ch => (x.measureText(ch).width + track) / r); let a = a0 - w.reduce((p, q) => p + q, 0) / 2 * (flip ? -1 : 1);
    [...text].forEach((ch, i) => { a += w[i] / 2 * (flip ? -1 : 1); x.save(); x.rotate(a); x.translate(0, flip ? r : -r); x.fillText(ch, 0, 0); x.restore(); a += w[i] / 2 * (flip ? -1 : 1); });
  };
  arc('DEAD WAX', 392, 0, 118, 16); arc('SEVENTY-EIGHT TURNS · ONE TURN TO THE YEAR', 432, 0, 34, 7, true);
  arc('THE YEARS GET SHORTER TOWARD THE MIDDLE', 372, 0, 25, 5, true);
  // two forks, crossed
  for (const k of [-1, 1]) {
    x.save(); x.translate(0, -222); x.rotate(k * .62); x.lineWidth = 9; x.lineCap = 'round'; x.beginPath();
    x.moveTo(-13, -62); x.lineTo(-13, -4); x.arc(0, -4, 13, Math.PI, 0, true); x.lineTo(13, -62); x.moveTo(0, 10); x.lineTo(0, 62); x.stroke(); x.restore();
  }
  x.font = `44px ${F}`; x.fillText('78', -238, -6); x.fillText('A', 238, -6);
  x.font = `19px ${F}`; x.fillText('R.P.M.', -238, 28); x.fillText('SIDE', 238, -42);
  x.font = `31px ${F}`; x.fillText('Waltz for 777,529 forks', 0, 196);
  x.font = `22px ${F}`; x.fillText('played by whoever is passing', 0, 232);
  return cv;
}
