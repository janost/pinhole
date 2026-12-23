// Fixed-point complex arithmetic on BigInt, for the places a double cannot reach.
// A number is an integer count of 2^-BITS. 224 bits is about 67 decimal places.
export const BITS = 224;
const F = BigInt(BITS);

/** Double to fixed point, keeping all 53 bits however small the double is. */
export function fix(x) {
  if (!x) return 0n;
  const e = Math.floor(Math.log2(Math.abs(x))), k = 52 - e;
  const m = BigInt(Math.round(x * 2 ** Math.min(k, 1000)));
  return k <= BITS ? m << BigInt(BITS - k) : m >> BigInt(k - BITS);
}

/** Fixed point to double. Good for anything under 2^800. */
export const num = a => Number(a) * 2 ** -BITS;

export const mul = (a, b) => (a * b) >> F;

/** One turn of the crank: z squared, plus c. */
export const step = (x, y, cx, cy) => [mul(x + y, x - y) + cx, ((x * y) >> (F - 1n)) + cy];
