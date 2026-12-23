/** Wall-clock time of day. */
import type { Overflow } from './iso.js';
import { formatFraction } from './duration.js';
import { roundToIncrement, type RoundingMode } from './rounding.js';
import { NS_PER } from './units.js';

export interface TimeFields {
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  readonly millisecond: number;
  readonly microsecond: number;
  readonly nanosecond: number;
}

export type TimeUnit = keyof TimeFields;

const TIME_MAX: TimeFields = { hour: 23, minute: 59, second: 59, millisecond: 999, microsecond: 999, nanosecond: 999 };
export const TIME_UNITS = ['hour', 'minute', 'second', 'millisecond', 'microsecond', 'nanosecond'] as const;
export const MIDNIGHT: TimeFields = { hour: 0, minute: 0, second: 0, millisecond: 0, microsecond: 0, nanosecond: 0 };

/** RegulateTime */
export function regulateTime(time: TimeFields, overflow: Overflow): TimeFields {
  const result = { ...MIDNIGHT } as Record<TimeUnit, number>;
  // By index: iterating would be observable if someone patches Array.prototype
  for (let i = 0; i < TIME_UNITS.length; i++) {
    const unit = TIME_UNITS[i]!;
    result[unit] = Math.min(Math.max(time[unit], 0), TIME_MAX[unit]);
    if (overflow === 'reject' && result[unit] !== time[unit]) throw new RangeError(`Time is out of range: ${unit}`);
  }
  return result;
}

/** Nanoseconds since midnight */
export function timeToNs(time: TimeFields): bigint {
  return (
    BigInt(((time.hour * 60 + time.minute) * 60 + time.second) * 1000 + time.millisecond) * NS_PER.millisecond +
    BigInt(time.microsecond * 1000 + time.nanosecond)
  );
}

/** Expects from 0 to one day, exclusive. */
export function nsToTime(ns: bigint): TimeFields {
  const ms = Number(ns / NS_PER.millisecond);
  const rest = Number(ns % NS_PER.millisecond);
  return {
    hour: Math.floor(ms / 3_600_000),
    minute: Math.floor(ms / 60_000) % 60,
    second: Math.floor(ms / 1000) % 60,
    millisecond: ms % 1000,
    microsecond: Math.floor(rest / 1000),
    nanosecond: rest % 1000,
  };
}

/** Splits any amount of nanoseconds into whole days and a time of day, which is never negative. */
export function splitDays(ns: bigint): { days: number; time: bigint } {
  const time = ((ns % NS_PER.day) + NS_PER.day) % NS_PER.day;
  return { days: Number((ns - time) / NS_PER.day), time };
}

/**
 * RoundTime. May return a whole day. Rounds the part below the next larger unit, not the whole
 * time of day: with halfEven and, say, 20-minute steps, which steps are even restarts every hour.
 */
export function roundTimeOfDay(ns: bigint, increment: number, unit: TimeUnit | 'day', mode: RoundingMode): bigint {
  const larger = unit === 'day' || unit === 'hour' ? 'day' : TIME_UNITS[TIME_UNITS.indexOf(unit) - 1]!;
  const part = ns % NS_PER[larger];
  return ns - part + roundToIncrement(part, NS_PER[unit] * BigInt(increment), mode);
}

/** Number of decimals for the seconds, all the significant ones, or no seconds at all */
export type Precision = number | 'auto' | 'minute';

/** Length of the last digit shown, in nanoseconds */
export function precisionStep(precision: Precision): bigint {
  if (precision === 'auto') return 1n;
  return precision === 'minute' ? NS_PER.minute : 10n ** BigInt(9 - precision);
}

export function roundToPrecision(ns: bigint, precision: Precision, mode: RoundingMode): bigint {
  return roundToIncrement(ns, precisionStep(precision), mode);
}

export function formatTime(ns: bigint, precision: Precision): string {
  const two = (value: number) => String(value).padStart(2, '0');
  const { hour, minute, second } = nsToTime(ns);
  const text = `${two(hour)}:${two(minute)}`;
  return precision === 'minute' ? text : `${text}:${two(second)}${formatFraction(ns % NS_PER.second, precision)}`;
}
