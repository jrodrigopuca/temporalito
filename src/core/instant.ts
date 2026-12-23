/** Exact time, as nanoseconds since the epoch. */
import { abs } from './rounding.js';

export const MAX_EPOCH_NS = 8_640_000_000_000_000_000_000n;

export function checkEpochNs(epochNs: bigint): bigint {
  if (abs(epochNs) > MAX_EPOCH_NS) throw new RangeError('Instant is out of range');
  return epochNs;
}
