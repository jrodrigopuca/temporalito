export const ROUNDING_MODES = [
  'ceil', 'floor', 'expand', 'trunc', 'halfCeil', 'halfFloor', 'halfExpand', 'halfTrunc', 'halfEven',
] as const;

export type RoundingMode = (typeof ROUNDING_MODES)[number];

export function negateRoundingMode(mode: RoundingMode): RoundingMode {
  switch (mode) {
    case 'ceil': return 'floor';
    case 'floor': return 'ceil';
    case 'halfCeil': return 'halfFloor';
    case 'halfFloor': return 'halfCeil';
    default: return mode;
  }
}

/**
 * Whether a value strictly between two increments rounds to the one further from zero.
 * `half` compares it with the midpoint (-1, 0, 1); `lowerIsEven` is about the increment nearer to zero.
 */
export function roundsAwayFromZero(mode: RoundingMode, negative: boolean, half: number, lowerIsEven: boolean): boolean {
  switch (mode) {
    case 'expand': return true;
    case 'trunc': return false;
    case 'ceil': return !negative;
    case 'floor': return negative;
  }
  if (half !== 0) return half > 0;
  switch (mode) {
    case 'halfExpand': return true;
    case 'halfTrunc': return false;
    case 'halfCeil': return !negative;
    case 'halfFloor': return negative;
    case 'halfEven': return !lowerIsEven;
  }
}

export function abs(value: bigint): bigint {
  return value < 0n ? -value : value;
}

export function compare(a: bigint, b: bigint): -1 | 0 | 1 {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function roundToIncrement(value: bigint, increment: bigint, mode: RoundingMode): bigint {
  const remainder = value % increment;
  if (remainder === 0n) return value;
  const lower = value - remainder;
  const negative = value < 0n;
  const half = compare(abs(remainder) * 2n, increment);
  if (!roundsAwayFromZero(mode, negative, half, (lower / increment) % 2n === 0n)) return lower;
  return negative ? lower - increment : lower + increment;
}

/** Division rounding down, where BigInt's own rounds towards zero */
export function floorDivide(value: bigint, divisor: bigint): bigint {
  const quotient = value / divisor;
  return value < 0n && value % divisor !== 0n ? quotient - 1n : quotient;
}

/** For exact times: "towards zero" means towards the past, also before 1970. */
export function roundAsIfPositive(value: bigint, increment: bigint, mode: RoundingMode): bigint {
  const steps = floorDivide(value, increment);
  const remainder = value - steps * increment;
  if (remainder === 0n) return value;
  const up = roundsAwayFromZero(mode, false, compare(remainder * 2n, increment), steps % 2n === 0n);
  return (up ? steps + 1n : steps) * increment;
}

/** The Number nearest to numerator / denominator, rounding once. */
export function divideToNumber(numerator: bigint, denominator: bigint): number {
  if (numerator === 0n) return 0;
  const n = abs(numerator);
  const d = abs(denominator);
  // Keep more than 64 significant bits, and fold what is lost into the last one, so
  // that the only rounding is the correct one made by Number().
  const shift = Math.max(0, 68 + (d.toString(16).length - n.toString(16).length) * 4);
  const scaled = n << BigInt(shift);
  const quotient = scaled / d;
  const result = Number(scaled % d === 0n ? quotient : quotient | 1n) / 2 ** shift;
  return numerator < 0n === denominator < 0n ? result : -result;
}
