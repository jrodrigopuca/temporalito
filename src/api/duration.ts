import {
  DURATION_FIELDS, ZERO_DATE, ZERO_DURATION, addDaysToTime, checkDuration, checkTime, dateDuration, formatDuration,
  fromInternal, largestUnitOf, negate, parseDuration, roundTime, signOf, toInternal, toInternalWith24HourDays,
  type DurationField, type DurationFields,
} from '../core/duration.js';
import { addToDateTime, type ISODateTime } from '../core/datetime.js';
import { addToDate, toEpochDays, type ISODate } from '../core/iso.js';
import { differenceWithRounding, differenceWithTotal } from '../core/relative.js';
import { compare, divideToNumber, type RoundingMode } from '../core/rounding.js';
import { addZoned, differenceZonedWithRounding, differenceZonedWithTotal } from '../core/zoned.js';
import { NS_PER, isCalendarUnit, isDateUnit, largerUnit, type FixedUnit, type Unit } from '../core/units.js';
import {
  checkIncrement, checkUnit, getOptionsObject, getRoundingIncrement, getRoundingMode, getSecondsPrecision,
  getUnitOption, isObject, optionsOrShorthand, toIntegral,
} from './abstract-ops.js';
import { nameClass } from './fields.js';
import type { PlainDate, PlainDateLike } from './plain-date.js';
import type { PlainDateTime } from './plain-date-time.js';
import { getRelativeTo } from './relative-to.js';
import type { ZonedDateTime, ZonedDateTimeLike } from './zoned-date-time.js';

export type DurationLike = Partial<Record<DurationField, number>>;
type UnitName = Unit | `${Unit}s`;
type SecondsUnit = 'second' | 'millisecond' | 'microsecond' | 'nanosecond';
type RelativeTo = PlainDate | PlainDateTime | ZonedDateTime | PlainDateLike | ZonedDateTimeLike | string;

export interface DurationArithmeticOptions {
  relativeTo?: RelativeTo;
}
export interface DurationRoundOptions {
  largestUnit?: 'auto' | UnitName;
  smallestUnit?: UnitName;
  roundingIncrement?: number;
  roundingMode?: RoundingMode;
  relativeTo?: RelativeTo;
}
export interface DurationTotalOptions {
  unit: UnitName;
  relativeTo?: RelativeTo;
}
export interface DurationToStringOptions {
  fractionalSecondDigits?: 'auto' | number;
  smallestUnit?: SecondsUnit | `${SecondsUnit}s`;
  roundingMode?: RoundingMode;
}

// Assigned from inside the class, the only place that can see the private slot.
let getFields: (value: object) => DurationFields | undefined;

const ALPHABETICAL_FIELDS = [...DURATION_FIELDS].sort();

/** ToTemporalPartialDurationRecord */
function readFields(value: unknown): DurationLike {
  if (!isObject(value)) throw new TypeError('Expected an object with duration fields');
  const fields: DurationLike = {};
  for (let i = 0; i < ALPHABETICAL_FIELDS.length; i++) {
    const name = ALPHABETICAL_FIELDS[i]!;
    const field = value[name];
    if (field !== undefined) fields[name] = toIntegral(field);
  }
  if (Object.keys(fields).length === 0) throw new TypeError('No duration fields given');
  return fields;
}

/** ToTemporalDuration, without creating the object */
export function toDurationFields(item: unknown): DurationFields {
  if (!isObject(item)) {
    if (typeof item !== 'string') throw new TypeError('Expected a string or an object');
    return parseDuration(item);
  }
  const own = getFields(item);
  if (own) return own;
  const fields = { ...ZERO_DURATION, ...readFields(item) };
  checkDuration(fields);
  return fields;
}

export function createDuration(f: DurationFields): Duration {
  return new Duration(f.years, f.months, f.weeks, f.days, f.hours, f.minutes, f.seconds, f.milliseconds,
    f.microseconds, f.nanoseconds);
}

/** Start and end of the duration when counted from a date's midnight */
function span(fields: DurationFields, relativeTo: ISODate): { start: ISODateTime; end: ISODateTime } {
  const start = { date: relativeTo, time: 0n };
  return { start, end: addToDateTime(start, toInternalWith24HourDays(fields), 'constrain') };
}

/** DateDurationDays */
function daysIn(fields: DurationFields, relativeTo: ISODate | undefined): number {
  const { years, months, weeks, days } = fields;
  if (!years && !months && !weeks) return days;
  if (!relativeTo) throw new RangeError('relativeTo is required for years, months or weeks');
  const later = addToDate(relativeTo, { years, months, weeks, days: 0 }, 'constrain');
  return days + toEpochDays(later) - toEpochDays(relativeTo);
}

function addDurations(one: DurationFields, two: DurationFields): Duration {
  const largestUnit = largerUnit(largestUnitOf(one), largestUnitOf(two));
  if (isCalendarUnit(largestUnit)) {
    throw new RangeError('Years, months and weeks have no fixed length: add the duration to a date instead');
  }
  const time = checkTime(toInternalWith24HourDays(one).time + toInternalWith24HourDays(two).time);
  return createDuration(fromInternal({ date: ZERO_DATE, time }, largestUnit));
}

// Optional parameters are written `x = undefined` so that `length` matches the spec.
export class Duration {
  readonly #fields: DurationFields;

  static {
    getFields = (value) => (#fields in value ? value.#fields : undefined);
    nameClass(this, 'Duration');
  }

  declare readonly [Symbol.toStringTag]: 'Temporal.Duration';

  constructor(years = 0, months = 0, weeks = 0, days = 0, hours = 0, minutes = 0, seconds = 0, milliseconds = 0,
    microseconds = 0, nanoseconds = 0) {
    const fields: DurationFields = {
      years: toIntegral(years),
      months: toIntegral(months),
      weeks: toIntegral(weeks),
      days: toIntegral(days),
      hours: toIntegral(hours),
      minutes: toIntegral(minutes),
      seconds: toIntegral(seconds),
      milliseconds: toIntegral(milliseconds),
      microseconds: toIntegral(microseconds),
      nanoseconds: toIntegral(nanoseconds),
    };
    checkDuration(fields);
    this.#fields = fields;
  }

  static from(item: Duration | DurationLike | string): Duration {
    return createDuration(toDurationFields(item));
  }

  static compare(one: Duration | DurationLike | string, two: Duration | DurationLike | string,
    options: DurationArithmeticOptions | undefined = undefined): -1 | 0 | 1 {
    const a = toDurationFields(one);
    const b = toDurationFields(two);
    const { date, zoned } = getRelativeTo(getOptionsObject(options));
    if (DURATION_FIELDS.every((field) => a[field] === b[field])) return 0;
    if (zoned && (isDateUnit(largestUnitOf(a)) || isDateUnit(largestUnitOf(b)))) {
      const after = (fields: DurationFields) => addZoned(zoned, toInternal(fields), 'constrain');
      return compare(after(a), after(b));
    }
    const daysA = daysIn(a, date);
    const daysB = daysIn(b, date);
    return compare(addDaysToTime(toInternal(a).time, daysA), addDaysToTime(toInternal(b).time, daysB));
  }

  get years(): number { return this.#fields.years; }
  get months(): number { return this.#fields.months; }
  get weeks(): number { return this.#fields.weeks; }
  get days(): number { return this.#fields.days; }
  get hours(): number { return this.#fields.hours; }
  get minutes(): number { return this.#fields.minutes; }
  get seconds(): number { return this.#fields.seconds; }
  get milliseconds(): number { return this.#fields.milliseconds; }
  get microseconds(): number { return this.#fields.microseconds; }
  get nanoseconds(): number { return this.#fields.nanoseconds; }
  get sign(): -1 | 0 | 1 { return signOf(this.#fields); }
  get blank(): boolean { return signOf(this.#fields) === 0; }

  with(durationLike: DurationLike): Duration {
    return createDuration({ ...this.#fields, ...readFields(durationLike) });
  }

  negated(): Duration {
    return createDuration(negate(this.#fields));
  }

  abs(): Duration {
    const fields = this.#fields;
    return createDuration(signOf(fields) < 0 ? negate(fields) : fields);
  }

  add(other: Duration | DurationLike | string): Duration {
    return addDurations(this.#fields, toDurationFields(other));
  }

  subtract(other: Duration | DurationLike | string): Duration {
    return addDurations(this.#fields, negate(toDurationFields(other)));
  }

  round(roundTo: DurationRoundOptions | UnitName): Duration {
    const fields = this.#fields;
    const options = optionsOrShorthand(roundTo, 'smallestUnit');
    const largestOption = getUnitOption(options, 'largestUnit');
    const { date, zoned } = getRelativeTo(options);
    const increment = getRoundingIncrement(options);
    const mode = getRoundingMode(options, 'halfExpand');
    const smallestOption = checkUnit(getUnitOption(options, 'smallestUnit'), 'datetime');
    if (!smallestOption && !largestOption) throw new RangeError('smallestUnit or largestUnit is required');

    const smallestUnit = smallestOption ?? 'nanosecond';
    const existing = largestUnitOf(fields);
    const largestUnit =
      largestOption === undefined || largestOption === 'auto' ? largerUnit(existing, smallestUnit) : largestOption;
    if (largerUnit(largestUnit, smallestUnit) !== largestUnit) {
      throw new RangeError('largestUnit is smaller than smallestUnit');
    }
    checkIncrement(increment, smallestUnit);
    if (increment > 1 && largestUnit !== smallestUnit && (isCalendarUnit(smallestUnit) || smallestUnit === 'day')) {
      throw new RangeError('roundingIncrement for a date unit requires largestUnit to equal smallestUnit');
    }

    if (zoned) {
      const end = addZoned(zoned, toInternal(fields), 'constrain');
      const result = differenceZonedWithRounding(zoned, end, { largestUnit, smallestUnit, increment, mode });
      return createDuration(fromInternal(result, isDateUnit(largestUnit) ? 'hour' : largestUnit));
    }
    if (date) {
      const { start, end } = span(fields, date);
      const result = differenceWithRounding(start, end, { largestUnit, smallestUnit, increment, mode });
      return createDuration(fromInternal(result, largestUnit));
    }
    if (isCalendarUnit(existing) || isCalendarUnit(largestUnit)) {
      throw new RangeError('relativeTo is required for years, months or weeks');
    }
    const { time } = toInternalWith24HourDays(fields);
    const rounded = roundTime(time, increment, smallestUnit as FixedUnit, mode);
    if (smallestUnit === 'day') {
      return createDuration({ ...ZERO_DURATION, ...dateDuration(0, 0, 0, Number(rounded / NS_PER.day)) });
    }
    return createDuration(fromInternal({ date: ZERO_DATE, time: rounded }, largestUnit));
  }

  total(totalOf: DurationTotalOptions | UnitName): number {
    const fields = this.#fields;
    const options = optionsOrShorthand(totalOf, 'unit');
    const { date, zoned } = getRelativeTo(options);
    const unit = checkUnit(getUnitOption(options, 'unit'), 'datetime');
    if (!unit) throw new RangeError('unit is required');
    if (zoned) return differenceZonedWithTotal(zoned, addZoned(zoned, toInternal(fields), 'constrain'), unit);
    if (date) {
      const { start, end } = span(fields, date);
      return differenceWithTotal(start, end, unit);
    }
    if (isCalendarUnit(unit) || isCalendarUnit(largestUnitOf(fields))) {
      throw new RangeError('relativeTo is required for years, months or weeks');
    }
    return divideToNumber(toInternalWith24HourDays(fields).time, NS_PER[unit]);
  }

  toString(options: DurationToStringOptions | undefined = undefined): string {
    const fields = this.#fields;
    const bag = getOptionsObject(options);
    const { precision, mode } = getSecondsPrecision(bag);
    if (precision === 'minute') throw new RangeError('smallestUnit not allowed here: minute');
    if (precision === 'auto' || precision === 9) return formatDuration(fields, precision);
    const { date, time } = toInternal(fields);
    const rounded = roundTime(time, 10 ** (9 - precision), 'nanosecond', mode);
    return formatDuration(fromInternal({ date, time: rounded }, largerUnit(largestUnitOf(fields), 'second')), precision);
  }

  toJSON(): string {
    return formatDuration(this.#fields, 'auto');
  }

  /** Localized where the engine has Intl.DurationFormat, ISO 8601 otherwise, as the spec allows. */
  toLocaleString(locales: string | string[] | undefined = undefined, options: object | undefined = undefined): string {
    const fields = this.#fields;
    const { DurationFormat } = Intl as unknown as {
      DurationFormat?: new (locales?: string | string[], options?: object) => { format(duration: object): string };
    };
    return DurationFormat ? new DurationFormat(locales, options).format(fields) : formatDuration(fields, 'auto');
  }

  valueOf(): never {
    throw new TypeError('Use Temporal.Duration.compare() to compare durations');
  }
}
