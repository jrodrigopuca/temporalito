/** Shared by the differential tests, which run the same code on our Temporal and on the engine's. */
import assert from 'node:assert/strict';
import { Temporal as Ours } from 'temporalito/implementation';

export const Native = globalThis.Temporal;
export const skip = Native ? false : 'this Node has no native Temporal';

export const UNITS = ['year', 'month', 'week', 'day', 'hour', 'minute', 'second', 'millisecond', 'microsecond', 'nanosecond'];
export const MODES = ['ceil', 'floor', 'expand', 'trunc', 'halfCeil', 'halfFloor', 'halfExpand', 'halfTrunc', 'halfEven'];

function outcome(T, run) {
  try {
    const value = run(T);
    return typeof value === 'number' || Array.isArray(value) ? value : String(value);
  } catch (error) {
    return error.name;
  }
}

/** Compares results, or the kind of error. Counts successes, so that tests can prove they are not all errors. */
export function comparer() {
  const same = (run, label) => {
    const ours = outcome(Ours, run);
    const native = outcome(Native, run);
    if (native === 'Error') return; // An internal error of V8: Temporal only throws specific kinds
    assert.deepEqual(ours, native, label);
    if (!/Error$/.test(ours)) same.succeeded++;
  };
  same.succeeded = 0;
  return same;
}

/** Deterministic PRNG (mulberry32), so that failures reproduce. */
export function randomizer(seed) {
  let state = seed;
  const random = (min, max) => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return min + (((t ^ (t >>> 14)) >>> 0) % (max - min + 1));
  };
  const pick = (list) => list[random(0, list.length - 1)];
  const two = (value) => String(value).padStart(2, '0');
  const date = () => `${random(1900, 2100)}-${two(random(1, 12))}-${two(random(1, 28))}`;
  const time = () => {
    const base = `${two(random(0, 23))}:${two(random(0, 59))}`;
    // Exact halves and round values are where rounding bugs hide
    return base + pick(['', ':30', `:${two(random(0, 59))}`, `:${two(random(0, 59))}.${random(1, 999999999)}`, ':59.9995', ':00.0000005']);
  };
  const duration = (calendarUnits) => {
    const sign = pick([1, -1]);
    const scale = pick([3, 40, 2000]);
    const fields = {};
    for (const unit of UNITS.slice(calendarUnits ? 0 : 3)) {
      if (random(0, 2) === 0) fields[`${unit}s`] = sign * random(0, unit === 'year' ? Math.min(scale, 60) : scale) || 0;
    }
    return Object.keys(fields).length ? fields : { days: 0 };
  };
  return { random, pick, date, time, duration };
}

// Engine divergence: V8 in Node 26.11 rounds wrongly to months or weeks when larger units are also
// present and there are none of the smallest: P1Y1D rounded to months gives P1Y1M. The right answers
// are covered by test262 (exact-multiple-of-larger-unit) and by duration.test.mjs.
export const diverges = (largest, smallest) => (smallest === 'week' || smallest === 'month') && largest !== smallest;
