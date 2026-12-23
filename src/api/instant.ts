import { balanceDateTime, toEpochNs } from '../core/datetime.js';
import { ZERO_DATE, fromInternal, largestUnitOf, negate, roundTime, timeOf } from '../core/duration.js';
import { checkEpochNs } from '../core/instant.js';
import { formatISODate } from '../core/iso.js';
import { parseInstant, parseOffset } from '../core/parse.js';
import { compare, floorDivide, negateRoundingMode, roundAsIfPositive } from '../core/rounding.js';
import { formatTime, precisionStep, timeToNs, type Precision, type TimeUnit } from '../core/time.js';
import { dateTimeAt, formatOffsetAt } from '../core/timezone.js';
import { NS_PER, isDateUnit, type FixedUnit } from '../core/units.js';
import {
  checkUnit, getDifferenceSettings, getOptionsObject, getRoundingIncrement, getRoundingMode, getUnitOption, isObject,
  optionsOrShorthand, readSecondsOptions, toPrecision, toPrimitiveString,
} from './abstract-ops.js';
import { createDuration, toDurationFields, type Duration } from './duration.js';
import { nameClass } from './fields.js';
import { toTimeZoneId } from './time-zone.js';
import { createZonedDateTime, zonedSlots, type ZonedDateTime } from './zoned-date-time.js';
import { formatExact } from './locale.js';
import type { Temporal as Api } from '../types.js';



// Assigned from inside the class, the only place that can see the private slot.
let getSlot: (value: object) => bigint | undefined;

/**
 * ToBigInt, which unlike BigInt() rejects numbers. No engine has longer BigInts, so nothing is truncated. Safari 17
 * rejects larger sizes, although the standard allows them.
 */
export const toBigInt = (value: unknown): bigint => BigInt.asIntN(2 ** 30, value as bigint);

/** ToTemporalInstant, without creating the object */
export function toInstant(item: unknown): bigint {
  const own = isObject(item) ? getSlot(item) ?? zonedSlots(item)?.epochNs : undefined;
  if (own !== undefined) return own;
  // Objects are read through toString(), which covers instants made by other implementations
  const { date, time, offset } = parseInstant(toPrimitiveString(item));
  return checkEpochNs(toEpochNs({ date, time: timeToNs(time) }) - (offset === undefined ? 0n : parseOffset(offset)));
}

function addDuration(epochNs: bigint, duration: unknown, sign: 1n | -1n): Instant {
  const fields = toDurationFields(duration);
  if (isDateUnit(largestUnitOf(fields))) {
    throw new RangeError('Days and larger units depend on the time zone, which an Instant does not have');
  }
  return new Instant(epochNs + sign * timeOf(fields));
}

/** DifferenceTemporalInstant */
function difference(epochNs: bigint, item: unknown, options: unknown, since: boolean): Duration {
  const other = toInstant(item);
  const { largestUnit, smallestUnit, increment, mode } = getDifferenceSettings(options, 'time', 'nanosecond', 'second');
  const time = roundTime(other - epochNs, increment, smallestUnit as FixedUnit, since ? negateRoundingMode(mode) : mode);
  const fields = fromInternal({ date: ZERO_DATE, time }, largestUnit);
  return createDuration(since ? negate(fields) : fields);
}

/** TemporalInstantToString */
function format(epochNs: bigint, zone: string | undefined, precision: Precision): string {
  const { date, time } =
    zone === undefined ? balanceDateTime({ year: 1970, month: 1, day: 1 }, epochNs) : dateTimeAt(zone, epochNs);
  const offset = zone === undefined ? 'Z' : formatOffsetAt(zone, epochNs);
  return `${formatISODate(date)}T${formatTime(time, precision)}${offset}`;
}

// Optional parameters are written `x = undefined` so that `length` matches the spec.
export class Instant {
  readonly #epochNs: bigint;

  static {
    getSlot = (value) => (#epochNs in value ? value.#epochNs : undefined);
    nameClass(this, 'Instant');
  }

  declare readonly [Symbol.toStringTag]: 'Temporal.Instant';

  constructor(epochNanoseconds: bigint) {
    this.#epochNs = checkEpochNs(toBigInt(epochNanoseconds));
  }

  static from(item: Api.InstantLike): Instant {
    return new Instant(toInstant(item));
  }

  static fromEpochMilliseconds(epochMilliseconds: number): Instant {
    return new Instant(BigInt(+epochMilliseconds) * NS_PER.millisecond);
  }

  static fromEpochNanoseconds(epochNanoseconds: bigint): Instant {
    return new Instant(epochNanoseconds);
  }

  static compare(one: Api.InstantLike, two: Api.InstantLike): -1 | 0 | 1 {
    const a = toInstant(one);
    const b = toInstant(two);
    return compare(a, b);
  }

  get epochMilliseconds(): number {
    return Number(floorDivide(this.#epochNs, NS_PER.millisecond));
  }
  get epochNanoseconds(): bigint {
    return this.#epochNs;
  }

  add(duration: Api.DurationLike): Instant {
    return addDuration(this.#epochNs, duration, 1n);
  }

  subtract(duration: Api.DurationLike): Instant {
    return addDuration(this.#epochNs, duration, -1n);
  }

  until(other: Api.InstantLike, options: Api.RoundingOptionsWithLargestUnit<TimeUnit> | undefined = undefined): Duration {
    return difference(this.#epochNs, other, options, false);
  }

  since(other: Api.InstantLike, options: Api.RoundingOptionsWithLargestUnit<TimeUnit> | undefined = undefined): Duration {
    return difference(this.#epochNs, other, options, true);
  }

  round(roundTo: Api.RoundingOptions<TimeUnit> | TimeUnit | `${TimeUnit}s`): Instant {
    const epochNs = this.#epochNs;
    const options = optionsOrShorthand(roundTo, 'smallestUnit');
    const increment = getRoundingIncrement(options);
    const mode = getRoundingMode(options, 'halfExpand');
    const unit = checkUnit(getUnitOption(options, 'smallestUnit'), 'time');
    if (!unit) throw new RangeError('smallestUnit is required');
    const step = NS_PER[unit as FixedUnit] * BigInt(increment);
    // Unlike in the other types, any step that divides a day is allowed
    if (NS_PER.day % step !== 0n) throw new RangeError(`roundingIncrement does not divide a day: ${increment}`);
    return new Instant(roundAsIfPositive(epochNs, step, mode));
  }

  equals(other: Api.InstantLike): boolean {
    return this.#epochNs === toInstant(other);
  }

  toZonedDateTimeISO(timeZone: Api.TimeZoneLike): ZonedDateTime {
    const epochNs = this.#epochNs;
    return createZonedDateTime(epochNs, toTimeZoneId(timeZone), 'iso8601');
  }

  /** In UTC, unless a time zone is given */
  toString(options: Api.InstantToStringOptions | undefined = undefined): string {
    const epochNs = this.#epochNs;
    const bag = getOptionsObject(options);
    const seconds = readSecondsOptions(bag);
    const timeZone = bag['timeZone'];
    const precision = toPrecision(seconds);
    const zone = timeZone === undefined ? undefined : toTimeZoneId(timeZone);
    return format(roundAsIfPositive(epochNs, precisionStep(precision), seconds.mode), zone, precision);
  }

  toLocaleString(
    locales: Intl.LocalesArgument = undefined,
    options: Intl.DateTimeFormatOptions | undefined = undefined,
  ): string {
    return formatExact(this.#epochNs, undefined, 'iso8601', locales, options);
  }

  toJSON(): string {
    return format(this.#epochNs, undefined, 'auto');
  }

  valueOf(): never {
    throw new TypeError('Use Temporal.Instant.compare() to compare instants');
  }
}
