import { ZERO_DATE, fromInternal, negate, roundTime, timeOf } from '../core/duration.js';
import { parsePlainTime } from '../core/parse.js';
import { compare, negateRoundingMode, type RoundingMode } from '../core/rounding.js';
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
import { createDuration, toDurationFields, type Duration, type DurationLike } from './duration.js';
import {
  TIME_FIELDS, TIME_GETTERS, completeTime, defineGetters, nameClass, readSomeFields, type PartialTime,
} from './fields.js';
import type { AssignmentOptions, DifferenceOptions } from './plain-date.js';
import { plainDateTimeSlots, type PlainDateTime } from './plain-date-time.js';
import { zonedLocalSlots, type ZonedDateTime } from './zoned-date-time.js';

export type PlainTimeLike = PartialTime;
export interface RoundOptions<U extends string> {
  smallestUnit: U | `${U}s`;
  roundingIncrement?: number;
  roundingMode?: RoundingMode;
}
export interface TimeToStringOptions {
  fractionalSecondDigits?: 'auto' | number;
  smallestUnit?: Exclude<TimeUnit, 'hour'> | `${Exclude<TimeUnit, 'hour'>}s`;
  roundingMode?: RoundingMode;
}
export type TimeArgument = PlainTime | PlainDateTime | ZonedDateTime | PlainTimeLike | string;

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
    const fields = completeTime(readSomeFields(item, TIME_FIELDS));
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

  static from(item: TimeArgument, options: AssignmentOptions | undefined = undefined): PlainTime {
    return createPlainTime(toTime(item, options));
  }

  static compare(one: TimeArgument, two: TimeArgument): -1 | 0 | 1 {
    const a = toTime(one);
    const b = toTime(two);
    return compare(a, b);
  }

  /** Wraps around midnight; the duration's years, months, weeks and days are ignored. */
  add(duration: Duration | DurationLike | string): PlainTime {
    return createPlainTime(timeToNs(this.#time) + timeOf(toDurationFields(duration)));
  }

  subtract(duration: Duration | DurationLike | string): PlainTime {
    return createPlainTime(timeToNs(this.#time) - timeOf(toDurationFields(duration)));
  }

  with(timeLike: PlainTimeLike, options: AssignmentOptions | undefined = undefined): PlainTime {
    const time = this.#time;
    checkPartial(timeLike);
    const fields = completeTime(readSomeFields(timeLike, TIME_FIELDS), time);
    return createPlainTime(timeToNs(regulateTime(fields, getOverflow(options))));
  }

  until(other: TimeArgument, options: DifferenceOptions<TimeUnit> | undefined = undefined): Duration {
    return difference(this.#time, other, options, false);
  }

  since(other: TimeArgument, options: DifferenceOptions<TimeUnit> | undefined = undefined): Duration {
    return difference(this.#time, other, options, true);
  }

  round(roundTo: RoundOptions<TimeUnit> | TimeUnit | `${TimeUnit}s`): PlainTime {
    const time = this.#time;
    const options = optionsOrShorthand(roundTo, 'smallestUnit');
    const increment = getRoundingIncrement(options);
    const mode = getRoundingMode(options, 'halfExpand');
    const unit = checkUnit(getUnitOption(options, 'smallestUnit'), 'time');
    if (!unit) throw new RangeError('smallestUnit is required');
    checkIncrement(increment, unit);
    return createPlainTime(roundTimeOfDay(timeToNs(time), increment, unit as TimeUnit, mode));
  }

  equals(other: TimeArgument): boolean {
    return timeToNs(this.#time) === toTime(other);
  }

  toString(options: TimeToStringOptions | undefined = undefined): string {
    const time = timeToNs(this.#time);
    const { precision, mode } = getSecondsPrecision(getOptionsObject(options));
    return formatTime(splitDays(roundToPrecision(time, precision, mode)).time, precision);
  }

  toJSON(): string {
    return formatTime(timeToNs(this.#time), 'auto');
  }

  valueOf(): never {
    throw new TypeError('Use Temporal.PlainTime.compare() to compare times');
  }
}
