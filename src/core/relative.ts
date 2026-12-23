/**
 * Rounding and totalling of durations relative to a starting point, where months and years
 * have uneven lengths. Function names follow the spec's abstract operations. Everything
 * here takes an Origin, which says whether days are 24 hours long or follow a time zone.
 */
import {
  ZERO_DATE, addDaysToTime, checkTime, dateDuration, signOf, type InternalDuration,
} from './duration.js';
import { checkDateTime, compareDateTime, toEpochNs, type ISODateTime } from './datetime.js';
import { addToDate, dateUntil } from './calendar-math.js';
import { addDays, compareISODate, type DateDuration, type ISODate } from './iso.js';
import { abs, compare, divideToNumber, roundToIncrement, roundsAwayFromZero, type RoundingMode } from './rounding.js';
import { instantFor } from './timezone.js';
import { NS_PER, UNITS, isCalendarUnit, isDateUnit, largerUnit, type FixedUnit, type Unit } from './units.js';

/** The point that a duration is counted from */
export interface Origin {
  readonly local: ISODateTime;
  readonly epochNs: bigint;
  readonly calendar: string;
  /** Without one, local times are taken as UTC, so that all days are equal */
  readonly zone: string | undefined;
}

export const plainOrigin = (local: ISODateTime, calendar: string): Origin =>
  ({ local, epochNs: toEpochNs(local), calendar, zone: undefined });

/** The instant reached by moving the origin to another date, keeping its time of day */
function epochAt({ local, zone }: Origin, date: ISODate): bigint {
  const moved = { date, time: local.time };
  return zone === undefined ? toEpochNs(moved) : instantFor(zone, moved, 'compatible');
}

type IrregularUnit = 'year' | 'month' | 'week' | 'day';

export interface Rounding {
  readonly largestUnit: Unit;
  readonly smallestUnit: Unit;
  readonly increment: number;
  readonly mode: RoundingMode;
}

/** DifferenceISODateTime */
function differenceDateTime(one: ISODateTime, two: ISODateTime, calendar: string, largestUnit: Unit): InternalDuration {
  let time = two.time - one.time;
  let end = two.date;
  const timeSign = compare(time, 0n);
  if (timeSign !== 0 && timeSign === compareISODate(one.date, two.date)) {
    end = addDays(end, timeSign);
    time -= BigInt(timeSign) * NS_PER.day;
  }
  const date = dateUntil(one.date, end, calendar, isDateUnit(largestUnit) ? largestUnit : 'day');
  if (isDateUnit(largestUnit)) return { date, time };
  return { date: ZERO_DATE, time: addDaysToTime(time, date.days) };
}

const internalSign = (d: InternalDuration): number => signOf(d.date) || compare(d.time, 0n);

/** ComputeNudgeWindow: the two multiples of the increment around the duration. */
function nudgeWindow(sign: number, date: DateDuration, origin: Origin, increment: number,
  unit: IrregularUnit, shift: boolean) {
  const { local: { date: start }, calendar } = origin;
  const toMultiple = (value: number) => Math.trunc(value / increment) * increment + 0;
  const { years, months, weeks } = date;
  let r1: number;
  let at: (count: number) => DateDuration;
  if (unit === 'year') {
    r1 = toMultiple(years);
    at = (count) => dateDuration(count, 0, 0, 0);
  } else if (unit === 'month') {
    r1 = toMultiple(months);
    at = (count) => dateDuration(years, count, 0, 0);
  } else if (unit === 'day') {
    r1 = toMultiple(date.days);
    at = (count) => dateDuration(years, months, weeks, count);
  } else {
    const weeksStart = addToDate(start, { years, months, weeks: 0, days: 0 }, calendar, 'constrain');
    const extra = dateUntil(weeksStart, addDays(weeksStart, date.days), calendar, 'week').weeks;
    r1 = toMultiple(weeks + extra);
    at = (count) => dateDuration(years, months, count, 0);
  }
  // The proposal does not shift weeks or days, but a repeated hour can push the end past their window:
  // it then breaks its own assertion, and V8 throws an internal error
  if (shift) r1 += increment * sign;
  const r2 = r1 + increment * sign;
  const startDuration = at(r1);
  const endDuration = at(r2);
  const epochNs = (d: DateDuration) => epochAt(origin, addToDate(start, d, calendar, 'constrain'));
  return {
    r1, r2, startDuration, endDuration,
    // The proposal text tests `r1 = 0` here, which forgets the larger units: one exact month
    // rounded up to weeks would give P1M1W. test262 (exact-multiple-of-larger-unit) requires P1M.
    startNs: signOf(startDuration) === 0 ? origin.epochNs : epochNs(startDuration),
    endNs: epochNs(endDuration),
  };
}

/** NudgeToCalendarUnit */
function nudgeToCalendarUnit(sign: number, duration: InternalDuration, origin: Origin, destNs: bigint,
  increment: number, unit: IrregularUnit, mode: RoundingMode) {
  let window = nudgeWindow(sign, duration.date, origin, increment, unit, false);
  let expanded = false;
  const outside = sign > 0
    ? destNs < window.startNs || destNs > window.endNs
    : destNs > window.startNs || destNs < window.endNs;
  if (outside) {
    window = nudgeWindow(sign, duration.date, origin, increment, unit, true);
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

/** NudgeToZonedTime: rounds the time left over after the days, in a last day that may not have 24 hours. */
function nudgeToZonedTime(sign: number, duration: InternalDuration, origin: Origin, unit: FixedUnit, r: Rounding) {
  const step = NS_PER[unit] * BigInt(r.increment);
  const start = addToDate(origin.local.date, duration.date, origin.calendar, 'constrain');
  const startNs = epochAt(origin, start);
  const endNs = epochAt(origin, addDays(start, sign));
  const rounded = checkTime(roundToIncrement(duration.time, step, r.mode));
  const beyond = rounded - (endNs - startNs);
  if (compare(beyond, 0n) === -sign) {
    return { duration: { date: duration.date, time: rounded }, nudgedNs: startNs + rounded, expanded: false };
  }
  const time = checkTime(roundToIncrement(beyond, step, r.mode));
  const { years, months, weeks, days } = duration.date;
  return { duration: { date: dateDuration(years, months, weeks, days + sign), time }, nudgedNs: endNs + time, expanded: true };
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
function bubble(sign: number, duration: InternalDuration, nudgedNs: bigint, origin: Origin, largestUnit: Unit,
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
    const endNs = epochAt(origin, addToDate(origin.local.date, date, origin.calendar, 'constrain'));
    if (compare(nudgedNs, endNs) === -sign) break;
    result = { date, time: 0n };
  }
  return result;
}

/** RoundRelativeDuration */
export function roundRelative(duration: InternalDuration, origin: Origin, destNs: bigint,
  r: Rounding): InternalDuration {
  const { smallestUnit } = r;
  const sign = internalSign(duration) < 0 ? -1 : 1;
  let result: InternalDuration;
  let nudge: { nudgedNs: bigint; expanded: boolean };
  if (isCalendarUnit(smallestUnit) || (origin.zone !== undefined && smallestUnit === 'day')) {
    const calendarNudge = nudgeToCalendarUnit(sign, duration, origin, destNs, r.increment, smallestUnit, r.mode);
    result = { date: calendarNudge.date, time: 0n };
    nudge = calendarNudge;
  } else {
    const timeNudge = origin.zone === undefined
      ? nudgeToDayOrTime(duration, destNs, smallestUnit, r)
      : nudgeToZonedTime(sign, duration, origin, smallestUnit, r);
    result = timeNudge.duration;
    nudge = timeNudge;
  }
  if (!nudge.expanded || smallestUnit === 'week') return result;
  return bubble(sign, result, nudge.nudgedNs, origin, r.largestUnit, largerUnit(smallestUnit, 'day'));
}

/** TotalRelativeDuration */
export function totalRelative(duration: InternalDuration, origin: Origin, destNs: bigint, unit: Unit): number {
  if (isCalendarUnit(unit) || (origin.zone !== undefined && unit === 'day')) {
    const sign = internalSign(duration) < 0 ? -1 : 1;
    return nudgeToCalendarUnit(sign, duration, origin, destNs, 1, unit, 'trunc').total();
  }
  return divideToNumber(addDaysToTime(duration.time, duration.date.days), NS_PER[unit]);
}

/** DifferencePlainDateTimeWithRounding */
export function differenceWithRounding(one: ISODateTime, two: ISODateTime, calendar: string,
  r: Rounding): InternalDuration {
  if (compareDateTime(one, two) === 0) return { date: ZERO_DATE, time: 0n };
  checkDateTime(one);
  checkDateTime(two);
  const difference = differenceDateTime(one, two, calendar, r.largestUnit);
  if (r.smallestUnit === 'nanosecond' && r.increment === 1) return difference;
  return roundRelative(difference, plainOrigin(one, calendar), toEpochNs(two), r);
}

/** DifferencePlainDateTimeWithTotal */
export function differenceWithTotal(one: ISODateTime, two: ISODateTime, calendar: string, unit: Unit): number {
  if (compareDateTime(one, two) === 0) return 0;
  checkDateTime(one);
  checkDateTime(two);
  return totalRelative(differenceDateTime(one, two, calendar, unit), plainOrigin(one, calendar), toEpochNs(two), unit);
}
