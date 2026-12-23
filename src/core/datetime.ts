/** A date and a time of day, with no time zone. */
import type { InternalDuration } from './duration.js';
import { MAX_EPOCH_NS } from './instant.js';
import { addToDate } from './calendar-math.js';
import { addDays, compareISODate, toEpochDays, type ISODate, type Overflow } from './iso.js';
import { abs, compare } from './rounding.js';
import { splitDays } from './time.js';
import { NS_PER } from './units.js';

export interface ISODateTime {
  readonly date: ISODate;
  /** Nanoseconds since midnight */
  readonly time: bigint;
}

/** Nanoseconds since the epoch, as if the date and time were in UTC */
export function toEpochNs({ date, time }: ISODateTime): bigint {
  return BigInt(toEpochDays(date)) * NS_PER.day + time;
}

/** ISODateTimeWithinLimits: a day of slack on each side of the Instant range, exclusive. */
export function checkDateTime(dateTime: ISODateTime): void {
  if (abs(toEpochNs(dateTime)) >= MAX_EPOCH_NS + NS_PER.day) throw new RangeError('Date and time are out of range');
}

export function compareDateTime(one: ISODateTime, two: ISODateTime): -1 | 0 | 1 {
  return compareISODate(one.date, two.date) || compare(one.time, two.time);
}

/** Turns a time of a day or more, or a negative one, into a carry to the date. */
export function balanceDateTime(date: ISODate, ns: bigint): ISODateTime {
  const { days, time } = splitDays(ns);
  return { date: days === 0 ? date : addDays(date, days), time };
}

/** Expects a duration whose days are already part of its time. */
export function addToDateTime(start: ISODateTime, duration: InternalDuration, calendar: string,
  overflow: Overflow): ISODateTime {
  const { days, time } = splitDays(start.time + duration.time);
  return { date: addToDate(start.date, { ...duration.date, days }, calendar, overflow), time };
}
