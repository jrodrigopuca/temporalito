import { balanceDateTime, toEpochNs } from '../core/datetime.js';
import { ZERO_DATE, fromInternal, largestUnitOf, negate, roundTime, timeOf } from '../core/duration.js';
import { checkEpochNs } from '../core/instant.js';
import { formatISODate } from '../core/iso.js';
import { formatOffset, parseInstant, parseOffset } from '../core/parse.js';
import { compare, floorDivide, negateRoundingMode, roundAsIfPositive, roundToIncrement } from '../core/rounding.js';
import { formatTime, precisionStep, timeToNs, type Precision, type TimeUnit } from '../core/time.js';
import { dateTimeAt, offsetAt } from '../core/timezone.js';
import { NS_PER, isDateUnit, type FixedUnit } from '../core/units.js';
import {
  checkUnit, getDifferenceSettings, getOptionsObject, getRoundingIncrement, getRoundingMode, getUnitOption, isObject,
  optionsOrShorthand, readSecondsOptions, toPrecision, toPrimitiveString,
} from './abstract-ops.js';
import { createDuration, toDurationFields, type Duration, type DurationLike } from './duration.js';
import { nameClass } from './fields.js';
import type { DifferenceOptions } from './plain-date.js';
import type { RoundOptions, TimeToStringOptions } from './plain-time.js';
import { toTimeZoneId } from './time-zone.js';

export interface InstantToStringOptions extends TimeToStringOptions {
  timeZone?: string;
}

// Assigned from inside the class, the only place that can see the private slot.
let getSlot: (value: object) => bigint | undefined;

/** ToBigInt, which unlike BigInt() rejects numbers. No BigInt is long enough to be truncated here. */
const toBigInt = (value: unknown): bigint => BigInt.asIntN(Number.MAX_SAFE_INTEGER, value as bigint);

/** ToTemporalInstant, without creating the object */
function toInstant(item: unknown): bigint {
  const own = isObject(item) ? getSlot(item) : undefined;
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
  // The offset is shown in minutes even when the zone has seconds
  const offset = zone === undefined ? 'Z' : formatOffset(roundToIncrement(offsetAt(zone, epochNs), NS_PER.minute, 'halfExpand'));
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

  static from(item: Instant | string): Instant {
    return new Instant(toInstant(item));
  }

  static fromEpochMilliseconds(epochMilliseconds: number): Instant {
    return new Instant(BigInt(+epochMilliseconds) * NS_PER.millisecond);
  }

  static fromEpochNanoseconds(epochNanoseconds: bigint): Instant {
    return new Instant(epochNanoseconds);
  }

  static compare(one: Instant | string, two: Instant | string): -1 | 0 | 1 {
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

  add(duration: Duration | DurationLike | string): Instant {
    return addDuration(this.#epochNs, duration, 1n);
  }

  subtract(duration: Duration | DurationLike | string): Instant {
    return addDuration(this.#epochNs, duration, -1n);
  }

  until(other: Instant | string, options: DifferenceOptions<TimeUnit> | undefined = undefined): Duration {
    return difference(this.#epochNs, other, options, false);
  }

  since(other: Instant | string, options: DifferenceOptions<TimeUnit> | undefined = undefined): Duration {
    return difference(this.#epochNs, other, options, true);
  }

  round(roundTo: RoundOptions<TimeUnit> | TimeUnit | `${TimeUnit}s`): Instant {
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

  equals(other: Instant | string): boolean {
    return this.#epochNs === toInstant(other);
  }

  /** In UTC, unless a time zone is given */
  toString(options: InstantToStringOptions | undefined = undefined): string {
    const epochNs = this.#epochNs;
    const bag = getOptionsObject(options);
    const seconds = readSecondsOptions(bag);
    const timeZone = bag['timeZone'];
    const precision = toPrecision(seconds);
    const zone = timeZone === undefined ? undefined : toTimeZoneId(timeZone);
    return format(roundAsIfPositive(epochNs, precisionStep(precision), seconds.mode), zone, precision);
  }

  toJSON(): string {
    return format(this.#epochNs, undefined, 'auto');
  }

  valueOf(): never {
    throw new TypeError('Use Temporal.Instant.compare() to compare instants');
  }
}
