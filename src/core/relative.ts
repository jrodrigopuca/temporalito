/**
 * Rounding and totalling of durations relative to a starting point, where months and years
 * have uneven lengths. Function names follow the spec's abstract operations. Everything
 * here works on plain (UTC-like) time; time zones will add an epoch conversion.
 */
import {
  ZERO_DATE, addDaysToTime, checkTime, dateDuration, signOf, type InternalDuration,
} from './duration.js';
import { addDays, addToDate, compareISODate, dateUntil, toEpochDays, type DateDuration, type ISODate } from './iso.js';
import { abs, compare, divideToNumber, roundToIncrement, roundsAwayFromZero, type RoundingMode } from './rounding.js';
import { NS_PER, UNITS, isCalendarUnit, isDateUnit, largerUnit, type FixedUnit, type Unit } from './units.js';

export interface ISODateTime {
  readonly date: ISODate;
  /** Nanoseconds since midnight */
  readonly time: bigint;
}

interface Rounding {
  readonly largestUnit: Unit;
  readonly smallestUnit: Unit;
  readonly increment: number;
  readonly mode: RoundingMode;
}

export function toEpochNs({ date, time }: ISODateTime): bigint {
  return BigInt(toEpochDays(date)) * NS_PER.day + time;
}

const MAX_EPOCH_NS = 8_640_000_000_000_000_000_000n;

/** ISODateTimeWithinLimits: a day of slack on each side of the Instant range, exclusive. */
function checkDateTime(dateTime: ISODateTime): void {
  if (abs(toEpochNs(dateTime)) >= MAX_EPOCH_NS + NS_PER.day) throw new RangeError('Date and time are out of range');
}

/** DifferenceISODateTime */
function differenceDateTime(one: ISODateTime, two: ISODateTime, largestUnit: Unit): InternalDuration {
  let time = two.time - one.time;
  let end = two.date;
  const timeSign = compare(time, 0n);
  if (timeSign !== 0 && timeSign === compareISODate(one.date, two.date)) {
    end = addDays(end, timeSign);
    time -= BigInt(timeSign) * NS_PER.day;
  }
  const date = dateUntil(one.date, end, isDateUnit(largestUnit) ? largestUnit : 'day');
  if (isDateUnit(largestUnit)) return { date, time };
  return { date: ZERO_DATE, time: addDaysToTime(time, date.days) };
}

const internalSign = (d: InternalDuration): number => signOf(d.date) || compare(d.time, 0n);

/** ComputeNudgeWindow: the two multiples of the increment around the duration. */
function nudgeWindow(sign: number, date: DateDuration, start: ISODateTime, increment: number,
  unit: 'year' | 'month' | 'week', shift: boolean) {
  const toMultiple = (value: number) => Math.trunc(value / increment) * increment + 0;
  const { years, months } = date;
  let r1: number;
  let at: (count: number) => DateDuration;
  if (unit === 'year') {
    r1 = toMultiple(years);
    at = (count) => dateDuration(count, 0, 0, 0);
  } else if (unit === 'month') {
    r1 = toMultiple(months);
    at = (count) => dateDuration(years, count, 0, 0);
  } else {
    const weeksStart = addToDate(start.date, { years, months, weeks: 0, days: 0 }, 'constrain');
    const extra = dateUntil(weeksStart, addDays(weeksStart, date.days), 'week').weeks;
    r1 = toMultiple(date.weeks + extra);
    at = (count) => dateDuration(years, months, count, 0);
  }
  if (shift && unit !== 'week') r1 += increment * sign;
  const r2 = r1 + increment * sign;
  const startDuration = at(r1);
  const endDuration = at(r2);
  const epochNs = (d: DateDuration) => toEpochNs({ date: addToDate(start.date, d, 'constrain'), time: start.time });
  return {
    r1, r2, startDuration, endDuration,
    // The proposal text tests `r1 = 0` here, which forgets the larger units: one exact month
    // rounded up to weeks would give P1M1W. test262 (exact-multiple-of-larger-unit) requires P1M.
    startNs: signOf(startDuration) === 0 ? toEpochNs(start) : epochNs(startDuration),
    endNs: epochNs(endDuration),
  };
}

/** NudgeToCalendarUnit */
function nudgeToCalendarUnit(sign: number, duration: InternalDuration, start: ISODateTime, destNs: bigint,
  increment: number, unit: 'year' | 'month' | 'week', mode: RoundingMode) {
  let window = nudgeWindow(sign, duration.date, start, increment, unit, false);
  let expanded = false;
  const outside = sign > 0
    ? destNs < window.startNs || destNs > window.endNs
    : destNs > window.startNs || destNs < window.endNs;
  if (outside) {
    window = nudgeWindow(sign, duration.date, start, increment, unit, true);
    expanded = true;
  }
  const { r1, startNs, endNs } = window;
  const done = abs(destNs - startNs);
  const span = abs(endNs - startNs);
  const lowerIsEven = (r1 / increment) % 2 === 0;
  const roundUp =
    done === span || (done !== 0n && roundsAwayFromZero(mode, sign < 0, compare(done * 2n, span), lowerIsEven));
  return {
    date: roundUp ? window.endDuration : window.startDuration,
    nudgedNs: roundUp ? endNs : startNs,
    expanded: expanded || roundUp,
    // One single division, so that the result is correctly rounded
    total: () => divideToNumber(BigInt(r1) * span + done * BigInt(increment * sign), span),
  };
}

/** NudgeToDayOrTime */
function nudgeToDayOrTime(duration: InternalDuration, destNs: bigint, unit: FixedUnit, r: Rounding) {
  const time = addDaysToTime(duration.time, duration.date.days);
  const rounded = checkTime(roundToIncrement(time, NS_PER[unit] * BigInt(r.increment), r.mode));
  const wholeDays = rounded / NS_PER.day;
  const dayDelta = compare(wholeDays, time / NS_PER.day);
  const inDays = isDateUnit(r.largestUnit);
  return {
    duration: {
      date: { ...duration.date, days: inDays ? Number(wholeDays) : 0 },
      time: inDays ? rounded % NS_PER.day : rounded,
    },
    nudgedNs: destNs + rounded - time,
    expanded: dayDelta === compare(time, 0n),
  };
}

/** BubbleRelativeDuration: carries into larger units that rounding has just completed. */
function bubble(sign: number, duration: InternalDuration, nudgedNs: bigint, start: ISODateTime, largestUnit: Unit,
  smallestUnit: Unit): InternalDuration {
  let result = duration;
  for (let i = UNITS.indexOf(smallestUnit) - 1; i >= UNITS.indexOf(largestUnit); i--) {
    const unit = UNITS[i]!;
    if (unit === 'week' && largestUnit !== 'week') continue;
    const { years, months, weeks } = result.date;
    const date =
      unit === 'year' ? dateDuration(years + sign, 0, 0, 0)
      : unit === 'month' ? dateDuration(years, months + sign, 0, 0)
      : dateDuration(years, months, weeks + sign, 0);
    const endNs = toEpochNs({ date: addToDate(start.date, date, 'constrain'), time: start.time });
    if (compare(nudgedNs, endNs) === -sign) break;
    result = { date, time: 0n };
  }
  return result;
}

/** RoundRelativeDuration */
export function roundRelative(duration: InternalDuration, start: ISODateTime, destNs: bigint,
  r: Rounding): InternalDuration {
  const { smallestUnit } = r;
  const sign = internalSign(duration) < 0 ? -1 : 1;
  let result: InternalDuration;
  let nudge: { nudgedNs: bigint; expanded: boolean };
  if (isCalendarUnit(smallestUnit)) {
    const calendarNudge = nudgeToCalendarUnit(sign, duration, start, destNs, r.increment, smallestUnit, r.mode);
    result = { date: calendarNudge.date, time: 0n };
    nudge = calendarNudge;
  } else {
    const timeNudge = nudgeToDayOrTime(duration, destNs, smallestUnit, r);
    result = timeNudge.duration;
    nudge = timeNudge;
  }
  if (!nudge.expanded || smallestUnit === 'week') return result;
  return bubble(sign, result, nudge.nudgedNs, start, r.largestUnit, largerUnit(smallestUnit, 'day'));
}

/** DifferencePlainDateTimeWithRounding */
export function differenceWithRounding(one: ISODateTime, two: ISODateTime, r: Rounding): InternalDuration {
  if (compare(toEpochNs(one), toEpochNs(two)) === 0) return { date: ZERO_DATE, time: 0n };
  checkDateTime(one);
  checkDateTime(two);
  const difference = differenceDateTime(one, two, r.largestUnit);
  if (r.smallestUnit === 'nanosecond' && r.increment === 1) return difference;
  return roundRelative(difference, one, toEpochNs(two), r);
}

/** DifferencePlainDateTimeWithTotal */
export function differenceWithTotal(one: ISODateTime, two: ISODateTime, unit: Unit): number {
  if (compare(toEpochNs(one), toEpochNs(two)) === 0) return 0;
  checkDateTime(one);
  checkDateTime(two);
  const difference = differenceDateTime(one, two, unit);
  if (!isCalendarUnit(unit)) {
    return divideToNumber(addDaysToTime(difference.time, difference.date.days), NS_PER[unit]);
  }
  const sign = internalSign(difference) < 0 ? -1 : 1;
  return nudgeToCalendarUnit(sign, difference, one, toEpochNs(two), 1, unit, 'trunc').total();
}
