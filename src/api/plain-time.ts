import { ZERO_DATE, fromInternal, negate, roundTime, timeOf } from '../core/duration.js';
import { parsePlainTime } from '../core/parse.js';
import { compare, negateRoundingMode } from '../core/rounding.js';
import {
  formatTime, nsToTime, regulateTime, roundTimeOfDay, roundToPrecision, splitDays, timeToNs, type TimeFields,
  type TimeUnit,
} from '../core/time.js';
import type { FixedUnit } from '../core/units.js';
import {
  checkIncrement, checkUnit, getDifferenceSettings, getOptionsObject, getOverflow, getRoundingIncrement,
  getRoundingMode, getSecondsPrecision, getUnitOption, isObject, optionsOrShorthand, toIntegerWithTruncation,
} from './abstract-ops.js';
import { checkPartial } from './calendar.js';
import { createDuration, toDurationFields, type Duration } from './duration.js';
import {
  TIME_FIELDS, TIME_GETTERS, completeTime, defineGetters, nameClass, readSomeFields,
} from './fields.js';
import { plainDateTimeSlots } from './plain-date-time.js';
import { zonedLocalSlots } from './zoned-date-time.js';
import { formatPlain } from './locale.js';
import type { Temporal as Api } from '../types.js';


// Assigned from inside the class, the only place that can see the private slot.
let getSlot: (value: object) => TimeFields | undefined;
export const plainTimeSlot = (value: object): TimeFields | undefined => getSlot(value);

/** From nanoseconds since midnight; whole days are dropped. */
export function createPlainTime(ns: bigint): PlainTime {
  const t = nsToTime(splitDays(ns).time);
  return new PlainTime(t.hour, t.minute, t.second, t.millisecond, t.microsecond, t.nanosecond);
}

/** ToTemporalTime, as nanoseconds since midnight */
export function toTime(item: unknown, options: unknown = undefined): bigint {
  if (isObject(item)) {
    const own = getSlot(item);
    const ns = own ? timeToNs(own) : (plainDateTimeSlots(item) ?? zonedLocalSlots(item))?.dateTime.time;
    if (ns !== undefined) {
      getOverflow(options);
      return ns;
    }
    const fields = completeTime(readSomeFields(item, TIME_FIELDS, 'iso8601'));
    return timeToNs(regulateTime(fields, getOverflow(options)));
  }
  if (typeof item !== 'string') throw new TypeError('Expected a string or an object');
  const ns = timeToNs(parsePlainTime(item));
  getOverflow(options);
  return ns;
}

/** ToTimeRecordOrMidnight */
export function toTimeOrMidnight(item: unknown): bigint {
  return item === undefined ? 0n : toTime(item);
}

/** DifferenceTemporalPlainTime */
function difference(time: TimeFields, item: unknown, options: unknown, since: boolean): Duration {
  const other = toTime(item);
  const { largestUnit, smallestUnit, increment, mode } = getDifferenceSettings(options, 'time', 'nanosecond', 'hour');
  const rounded = roundTime(other - timeToNs(time), increment, smallestUnit as FixedUnit,
    since ? negateRoundingMode(mode) : mode);
  const fields = fromInternal({ date: ZERO_DATE, time: rounded }, largestUnit);
  return createDuration(since ? negate(fields) : fields);
}

export interface PlainTime extends TimeFields {}

// Optional parameters are written `x = undefined` so that `length` matches the spec.
export class PlainTime {
  readonly #time: TimeFields;

  static {
    getSlot = (value) => (#time in value ? value.#time : undefined);
    nameClass(this, 'PlainTime');
    defineGetters(this.prototype, TIME_GETTERS, (self) => (self as PlainTime).#time);
  }

  declare readonly [Symbol.toStringTag]: 'Temporal.PlainTime';

  constructor(hour = 0, minute = 0, second = 0, millisecond = 0, microsecond = 0, nanosecond = 0) {
    this.#time = regulateTime({
      hour: toIntegerWithTruncation(hour),
      minute: toIntegerWithTruncation(minute),
      second: toIntegerWithTruncation(second),
      millisecond: toIntegerWithTruncation(millisecond),
      microsecond: toIntegerWithTruncation(microsecond),
      nanosecond: toIntegerWithTruncation(nanosecond),
    }, 'reject');
  }

  static from(item: Api.PlainTimeLike, options: Api.OverflowOptions | undefined = undefined): PlainTime {
    return createPlainTime(toTime(item, options));
  }

  static compare(one: Api.PlainTimeLike, two: Api.PlainTimeLike): -1 | 0 | 1 {
    const a = toTime(one);
    const b = toTime(two);
    return compare(a, b);
  }

  /** Wraps around midnight; the duration's years, months, weeks and days are ignored. */
  add(duration: Api.DurationLike): PlainTime {
    return createPlainTime(timeToNs(this.#time) + timeOf(toDurationFields(duration)));
  }

  subtract(duration: Api.DurationLike): PlainTime {
    return createPlainTime(timeToNs(this.#time) - timeOf(toDurationFields(duration)));
  }

  with(timeLike: Api.PartialTemporalLike<Api.TimeLikeObject>, options: Api.OverflowOptions | undefined = undefined): PlainTime {
    const time = this.#time;
    checkPartial(timeLike);
    const fields = completeTime(readSomeFields(timeLike, TIME_FIELDS, 'iso8601'), time);
    return createPlainTime(timeToNs(regulateTime(fields, getOverflow(options))));
  }

  until(other: Api.PlainTimeLike, options: Api.RoundingOptionsWithLargestUnit<TimeUnit> | undefined = undefined): Duration {
    return difference(this.#time, other, options, false);
  }

  since(other: Api.PlainTimeLike, options: Api.RoundingOptionsWithLargestUnit<TimeUnit> | undefined = undefined): Duration {
    return difference(this.#time, other, options, true);
  }

  round(roundTo: Api.RoundingOptions<TimeUnit> | TimeUnit | `${TimeUnit}s`): PlainTime {
    const time = this.#time;
    const options = optionsOrShorthand(roundTo, 'smallestUnit');
    const increment = getRoundingIncrement(options);
    const mode = getRoundingMode(options, 'halfExpand');
    const unit = checkUnit(getUnitOption(options, 'smallestUnit'), 'time');
    if (!unit) throw new RangeError('smallestUnit is required');
    checkIncrement(increment, unit);
    return createPlainTime(roundTimeOfDay(timeToNs(time), increment, unit as TimeUnit, mode));
  }

  equals(other: Api.PlainTimeLike): boolean {
    return timeToNs(this.#time) === toTime(other);
  }

  toString(options: Api.PlainTimeToStringOptions | undefined = undefined): string {
    const time = timeToNs(this.#time);
    const { precision, mode } = getSecondsPrecision(getOptionsObject(options));
    return formatTime(splitDays(roundToPrecision(time, precision, mode)).time, precision);
  }

  toLocaleString(
    locales: Intl.LocalesArgument = undefined,
    options: Intl.DateTimeFormatOptions | undefined = undefined,
  ): string {
    const time = timeToNs(this.#time);
    return formatPlain('time', { date: { year: 1970, month: 1, day: 1 }, time }, 'iso8601', locales, options);
  }

  toJSON(): string {
    return formatTime(timeToNs(this.#time), 'auto');
  }

  valueOf(): never {
    throw new TypeError('Use Temporal.PlainTime.compare() to compare times');
  }
}
