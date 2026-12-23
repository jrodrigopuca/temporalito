/** Durations as pure data: validation, balancing, parsing and formatting. */
import { abs, roundToIncrement, type RoundingMode } from './rounding.js';
import type { DateDuration } from './iso.js';
import { NS_PER, UNITS, isDateUnit, type FixedUnit, type Unit } from './units.js';

/** Same order as UNITS. */
export const DURATION_FIELDS = [
  'years', 'months', 'weeks', 'days', 'hours', 'minutes', 'seconds', 'milliseconds', 'microseconds', 'nanoseconds',
] as const;

export type DurationField = (typeof DURATION_FIELDS)[number];
export type DurationFields = Readonly<Record<DurationField, number>>;

/** Internal Duration Record: date part plus exact nanoseconds. */
export interface InternalDuration {
  readonly date: DateDuration;
  readonly time: bigint;
}

export const ZERO_DATE: DateDuration = { years: 0, months: 0, weeks: 0, days: 0 };
export const ZERO_DURATION: DurationFields = {
  ...ZERO_DATE, hours: 0, minutes: 0, seconds: 0, milliseconds: 0, microseconds: 0, nanoseconds: 0,
};

const MAX_TIME = 2n ** 53n * NS_PER.second - 1n;

export function checkTime(time: bigint): bigint {
  if (abs(time) > MAX_TIME) throw new RangeError('Duration is out of range');
  return time;
}

export function addDaysToTime(time: bigint, days: number): bigint {
  return checkTime(time + BigInt(days) * NS_PER.day);
}

export function timeOf(d: DurationFields): bigint {
  return (
    BigInt(d.hours) * NS_PER.hour +
    BigInt(d.minutes) * NS_PER.minute +
    BigInt(d.seconds) * NS_PER.second +
    BigInt(d.milliseconds) * NS_PER.millisecond +
    BigInt(d.microseconds) * NS_PER.microsecond +
    BigInt(d.nanoseconds)
  );
}

/** Throws unless IsValidDuration. Expects integers or infinities. */
export function checkDuration(d: DurationFields): void {
  let sign = 0;
  for (let i = 0; i < DURATION_FIELDS.length; i++) {
    const field = DURATION_FIELDS[i]!;
    const value = d[field];
    if (value === Infinity || value === -Infinity) throw new RangeError('Duration is out of range');
    if (value === 0) continue;
    const valueSign = value < 0 ? -1 : 1;
    if (sign !== 0 && valueSign !== sign) throw new RangeError('Duration fields must have the same sign');
    sign = valueSign;
  }
  const limit = 2 ** 32;
  if (Math.abs(d.years) >= limit || Math.abs(d.months) >= limit || Math.abs(d.weeks) >= limit) {
    throw new RangeError('Duration is out of range');
  }
  addDaysToTime(timeOf(d), d.days);
}

/** CreateDateDurationRecord */
export function dateDuration(years: number, months: number, weeks: number, days: number): DateDuration {
  checkDuration({ ...ZERO_DURATION, years, months, weeks, days });
  return { years, months, weeks, days };
}

export function signOf(d: Partial<DurationFields>): -1 | 0 | 1 {
  for (let i = 0; i < DURATION_FIELDS.length; i++) {
    const field = DURATION_FIELDS[i]!;
    const value = d[field] ?? 0;
    if (value !== 0) return value < 0 ? -1 : 1;
  }
  return 0;
}

export function largestUnitOf(d: DurationFields): Unit {
  const index = DURATION_FIELDS.findIndex((field) => d[field] !== 0);
  return index === -1 ? 'nanosecond' : UNITS[index]!;
}

export function negate(d: DurationFields): DurationFields {
  const result = { ...ZERO_DURATION } as Record<DurationField, number>;
  for (let i = 0; i < DURATION_FIELDS.length; i++) {
    const field = DURATION_FIELDS[i]!;
    result[field] = 0 - d[field]; // 0 - x never yields -0
  }
  return result;
}

export function toInternal(d: DurationFields): InternalDuration {
  return { date: { years: d.years, months: d.months, weeks: d.weeks, days: d.days }, time: timeOf(d) };
}

/** ToInternalDurationRecordWith24HourDays */
export function toInternalWith24HourDays(d: DurationFields): InternalDuration {
  return { date: { years: d.years, months: d.months, weeks: d.weeks, days: 0 }, time: addDaysToTime(timeOf(d), d.days) };
}

/** TemporalDurationFromInternal: spreads the time over the units from `largestUnit` down. */
export function fromInternal({ date, time }: InternalDuration, largestUnit: Unit): DurationFields {
  const result = { ...ZERO_DURATION, ...date } as Record<DurationField, number>;
  let rest = time;
  const first = isDateUnit(largestUnit) ? UNITS.indexOf('day') : UNITS.indexOf(largestUnit);
  for (let i = first; i < UNITS.length; i++) {
    const length = NS_PER[UNITS[i] as FixedUnit];
    result[DURATION_FIELDS[i]!] += Number(rest / length);
    rest %= length;
  }
  checkDuration(result);
  return result;
}

export function roundTime(time: bigint, increment: number, unit: FixedUnit, mode: RoundingMode): bigint {
  return checkTime(roundToIncrement(time, NS_PER[unit] * BigInt(increment), mode));
}

const FRACTION = '(?:[.,](\\d{1,9}))?';
const DURATION = new RegExp(
  '^([+-]?)P(?=\\d|T)(?:(\\d+)Y)?(?:(\\d+)M)?(?:(\\d+)W)?(?:(\\d+)D)?' +
    `(?:T(?=\\d)(?:(\\d+)${FRACTION}H)?(?:(\\d+)${FRACTION}M)?(?:(\\d+)${FRACTION}S)?)?$`,
  'i',
);

export function parseDuration(text: string): DurationFields {
  const match = DURATION.exec(text);
  const {
    1: sign, 2: years, 3: months, 4: weeks, 5: days, 6: hours, 7: hourFraction, 8: minutes, 9: minuteFraction,
    10: seconds, 11: secondFraction,
  } = match ?? ([] as string[]);
  // Only the smallest unit present may have a fraction.
  if (!match || (hourFraction && (minutes ?? seconds)) || (minuteFraction && seconds)) {
    throw new RangeError(`Invalid duration string: ${text}`);
  }
  // Billionths of the unit times its length in seconds is exactly nanoseconds.
  const fraction = hourFraction ?? minuteFraction ?? secondFraction ?? '';
  const fractionNs =
    BigInt(fraction.padEnd(9, '0')) * (hourFraction ? 3600n : minuteFraction ? 60n : 1n);
  const small = fromInternal({ date: ZERO_DATE, time: fractionNs }, 'minute');
  const result: DurationFields = {
    years: Number(years ?? 0),
    months: Number(months ?? 0),
    weeks: Number(weeks ?? 0),
    days: Number(days ?? 0),
    hours: Number(hours ?? 0),
    minutes: Number(minutes ?? small.minutes),
    seconds: Number(seconds ?? small.seconds),
    milliseconds: small.milliseconds,
    microseconds: small.microseconds,
    nanoseconds: small.nanoseconds,
  };
  checkDuration(result);
  return sign === '-' ? negate(result) : result;
}

/** Decimal digits in full: String() would switch to exponents from 1e21. */
const digits = (value: number): string => BigInt(Math.abs(value)).toString();

export function formatFraction(ns: bigint, precision: number | 'auto'): string {
  const text = ns.toString().padStart(9, '0');
  const kept = precision === 'auto' ? text.replace(/0+$/, '') : text.slice(0, precision);
  return kept && `.${kept}`;
}

export function formatDuration(d: DurationFields, precision: number | 'auto'): string {
  let date = '';
  if (d.years) date += `${digits(d.years)}Y`;
  if (d.months) date += `${digits(d.months)}M`;
  if (d.weeks) date += `${digits(d.weeks)}W`;
  if (d.days) date += `${digits(d.days)}D`;
  let time = '';
  if (d.hours) time += `${digits(d.hours)}H`;
  if (d.minutes) time += `${digits(d.minutes)}M`;
  const seconds = abs(timeOf({ ...d, hours: 0, minutes: 0 }));
  if (seconds !== 0n || precision !== 'auto' || (!date && !time)) {
    time += `${seconds / NS_PER.second}${formatFraction(seconds % NS_PER.second, precision)}S`;
  }
  return `${signOf(d) < 0 ? '-' : ''}P${date}${time && `T${time}`}`;
}
