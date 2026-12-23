/** Arithmetic with exact times that follow the calendar and the clock changes of a time zone. */
import { checkDateTime, toEpochNs, type ISODateTime } from './datetime.js';
import { ZERO_DATE, roundTime, signOf, type InternalDuration } from './duration.js';
import { checkEpochNs } from './instant.js';
import { addToDate, dateUntil } from './calendar-math.js';
import { addDays, compareISODate, toEpochDays, type ISODate, type Overflow } from './iso.js';
import { roundRelative, totalRelative, type Origin, type Rounding } from './relative.js';
import { compare, divideToNumber, roundToIncrement } from './rounding.js';
import { dateTimeAt, disambiguate, instantFor, possibleInstants, startOfDay, type Disambiguation } from './timezone.js';
import { NS_PER, isDateUnit, type FixedUnit, type Unit } from './units.js';

export interface Zoned {
  readonly epochNs: bigint;
  readonly zone: string;
  readonly calendar: string;
}

export type OffsetOption = 'prefer' | 'use' | 'ignore' | 'reject';

export interface GivenOffset {
  readonly ns: bigint;
  /** Written without seconds, it also matches an offset that rounds to it */
  readonly inMinutes: boolean;
}

/**
 * InterpretISODateTimeOffset, for a local time that may come with the offset it had.
 * Without a time, the result is the start of the day.
 */
export function interpretOffset(date: ISODate, time: bigint | undefined, offset: GivenOffset | undefined, zone: string,
  disambiguation: Disambiguation, option: OffsetOption): bigint {
  if (time === undefined) return startOfDay(zone, date);
  const local = { date, time };
  if (!offset || option === 'ignore') {
    checkDateTime(local);
    return instantFor(zone, local, disambiguation);
  }
  const localNs = toEpochNs(local);
  if (option === 'use') return checkEpochNs(localNs - offset.ns);
  if (Math.abs(toEpochDays(date)) > 1e8) throw new RangeError('Date is out of range');
  const possible = possibleInstants(zone, local);
  for (let i = 0; i < possible.length; i++) {
    const candidate = possible[i]!;
    const actual = localNs - candidate;
    if (actual === offset.ns) return candidate;
    if (offset.inMinutes && roundToIncrement(actual, NS_PER.minute, 'halfExpand') === offset.ns) return candidate;
  }
  if (option === 'reject') throw new RangeError('The offset does not match the time zone at that time');
  return disambiguate(possible, zone, local, disambiguation);
}

/** AddZonedDateTime: the date part moves the calendar, the time part is exact. */
export function addZoned({ epochNs, zone, calendar }: Zoned, duration: InternalDuration, overflow: Overflow): bigint {
  if (signOf(duration.date) === 0) return checkEpochNs(epochNs + duration.time);
  const local = dateTimeAt(zone, epochNs);
  const moved = { date: addToDate(local.date, duration.date, calendar, overflow), time: local.time };
  checkDateTime(moved);
  return checkEpochNs(instantFor(zone, moved, 'compatible') + duration.time);
}

/** DifferenceZonedDateTime */
function differenceZoned(one: Zoned, twoNs: bigint, start: ISODateTime, largestUnit: 'year' | 'month' | 'week' | 'day',
): InternalDuration {
  const { epochNs: oneNs, zone, calendar } = one;
  if (oneNs === twoNs) return { date: ZERO_DATE, time: 0n };
  const end = dateTimeAt(zone, twoNs);
  if (compareISODate(start.date, end.date) === 0) return { date: ZERO_DATE, time: twoNs - oneNs };
  // Back from the end's date, find the last day whose instant does not go past the end
  const sign = twoNs < oneNs ? 1 : -1;
  const maxCorrection = sign === -1 ? 2 : 1;
  for (let days = compare(end.time, start.time) === sign ? 1 : 0; days <= maxCorrection; days++) {
    const date = addDays(end.date, days * sign);
    const time = twoNs - instantFor(zone, { date, time: start.time }, 'compatible');
    if (compare(time, 0n) !== sign) return { date: dateUntil(start.date, date, calendar, largestUnit), time };
  }
  throw new Error('temporalito: unreachable, a day correction always succeeds');
}

/** DifferenceZonedDateTimeWithRounding */
export function differenceZonedWithRounding(one: Zoned, twoNs: bigint, r: Rounding): InternalDuration {
  if (!isDateUnit(r.largestUnit)) {
    return { date: ZERO_DATE, time: roundTime(twoNs - one.epochNs, r.increment, r.smallestUnit as FixedUnit, r.mode) };
  }
  const origin: Origin = { ...one, local: dateTimeAt(one.zone, one.epochNs) };
  const difference = differenceZoned(one, twoNs, origin.local, r.largestUnit);
  if (r.smallestUnit === 'nanosecond' && r.increment === 1) return difference;
  return roundRelative(difference, origin, twoNs, r);
}

/** DifferenceZonedDateTimeWithTotal */
export function differenceZonedWithTotal(one: Zoned, twoNs: bigint, unit: Unit): number {
  if (!isDateUnit(unit)) return divideToNumber(twoNs - one.epochNs, NS_PER[unit]);
  const origin: Origin = { ...one, local: dateTimeAt(one.zone, one.epochNs) };
  return totalRelative(differenceZoned(one, twoNs, origin.local, unit), origin, twoNs, unit);
}
