// The down: a pasture with a dry-stone wall round it, and how far every spot in it is from the wall.
export const WORLD = [1120, 700]; // the painted land, centred on 0, 0
export const WALL = [-335, -120, -300, -188, -160, -205, -20, -193, 120, -208, 262, -196, 338, -150, 346, -20, 322, 90, 338, 160, 270, 205, 130, 193, 0, 206, -140, 196, -262, 208, -330, 150, -346, 20];
export const HALF = [352, 216];

const { min, max, hypot, floor, sqrt } = Math;
// The wall bends a little between its corners, so that it looks walked round and not ruled.
export const LINE = (() => {
  const out = [], n = WALL.length / 2;
  for (let i = 0; i < n; i++) for (let k = 0; k < 6; k++) {
    const g = j => [WALL[(i + j + n) % n * 2], WALL[(i + j + n) % n * 2 + 1]], [a, b, c, d] = [g(-1), g(0), g(1), g(2)], f = k / 6;
    for (const q of [0, 1]) out.push(b[q] + .5 * f * (c[q] - a[q] + f * (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q] + f * (3 * (b[q] - c[q]) + d[q] - a[q]))));
  }
  return out;
})();

// Distance to the wall, positive inside.
export function inside(x, y, line = LINE) {
  let d = 1e9, odd = false; const n = line.length;
  for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
    const ax = line[j], ay = line[j + 1], bx = line[i], by = line[i + 1], ex = bx - ax, ey = by - ay, wx = x - ax, wy = y - ay, t = max(0, min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey)));
    d = min(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2); if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) odd = !odd;
  }
  return sqrt(d) * (odd ? 1 : -1);
}

// The same on a grid with its slope, for the sheep to look up. Four numbers a cell: distance, and which way is in.
const CELL = 4, GW = floor(HALF[0] * 2 / CELL) + 1, GH = floor(HALF[1] * 2 / CELL) + 1, near = new Float32Array(GW * GH * 3);
for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) near[(j * GW + i) * 3] = inside(i * CELL - HALF[0], j * CELL - HALF[1]);
for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
  const at = (a, b) => near[(max(0, min(GH - 1, b)) * GW + max(0, min(GW - 1, a))) * 3], x = at(i + 1, j) - at(i - 1, j), y = at(i, j + 1) - at(i, j - 1), l = hypot(x, y) || 1;
  near[(j * GW + i) * 3 + 1] = x / l; near[(j * GW + i) * 3 + 2] = y / l;
}
export const wall = { data: near, at: (x, y) => (max(0, min(GH - 1, floor((y + HALF[1]) / CELL + .5))) * GW + max(0, min(GW - 1, floor((x + HALF[0]) / CELL + .5)))) * 3 };
