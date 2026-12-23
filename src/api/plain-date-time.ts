import { canonicalizeCalendar } from '../core/calendars.js';
import {
  addToDateTime, balanceDateTime, checkDateTime, compareDateTime, type ISODateTime,
} from '../core/datetime.js';
import { fromInternal, negate, toInternalWith24HourDays } from '../core/duration.js';
import { formatISODate, isValidISODate } from '../core/iso.js';
import { parsePlainDateTime } from '../core/parse.js';
import { differenceWithRounding } from '../core/relative.js';
import { negateRoundingMode, type RoundingMode } from '../core/rounding.js';
import {
  formatTime, nsToTime, regulateTime, roundTimeOfDay, roundToPrecision, timeToNs, type Precision, type TimeFields,
  type TimeUnit,
} from '../core/time.js';
import { instantFor, type Disambiguation } from '../core/timezone.js';
import type { Unit } from '../core/units.js';
import {
  checkIncrement, checkUnit, getDifferenceSettings, getOptionsObject, getOverflow,
  getRoundingIncrement, getRoundingMode, getSecondsPrecision, getUnitOption, isObject, optionsOrShorthand,
  toIntegerWithTruncation,
} from './abstract-ops.js';
import {
  bagCalendar, calendarArgument, checkPartial, formatCalendar, getShowCalendar, toCalendarId, type ShowCalendar,
} from './calendar.js';
import { createDuration, toDurationFields, type Duration } from './duration.js';
import {
  DATE_GETTERS, DATE_TIME_FIELDS, TIME_GETTERS, completeTime, dateFromFields, defineGetters, mergeDate, nameClass,
  readFields, readSomeFields, toFields, type DateGetters,
} from './fields.js';
import { createPlainDate, plainDateSlots, type PlainDate } from './plain-date.js';
import { createPlainTime, toTimeOrMidnight, type PlainTime } from './plain-time.js';
import { toTimeZoneId } from './time-zone.js';
import {
  createZonedDateTime, getDisambiguation, zonedLocalSlots, type ZonedDateTime,
} from './zoned-date-time.js';
import { formatPlain } from './locale.js';
import type { Temporal as Api } from '../types.js';


export interface DateTimeSlots {
  readonly dateTime: ISODateTime;
  readonly date: ISODateTime['date'];
  readonly calendar: string;
}

// Assigned from inside the class, the only place that can see the private slots.
let getSlots: (value: object) => DateTimeSlots | undefined;
export const plainDateTimeSlots = (value: object): DateTimeSlots | undefined => getSlots(value);

export function createPlainDateTime({ date, time }: ISODateTime, calendar: string): PlainDateTime {
  const t = nsToTime(time);
  return new PlainDateTime(date.year, date.month, date.day, t.hour, t.minute, t.second, t.millisecond, t.microsecond,
    t.nanosecond, calendar);
}

function format({ date, time }: ISODateTime, calendar: string, precision: Precision, show: ShowCalendar): string {
  return `${formatISODate(date)}T${formatTime(time, precision)}${formatCalendar(calendar, show)}`;
}

/** ToTemporalDateTime, without creating the object */
function toDateTime(item: unknown, options: unknown = undefined): { dateTime: ISODateTime; calendar: string } {
  let dateTime: ISODateTime;
  let calendar: string;
  if (isObject(item)) {
    const own = getSlots(item) ?? zonedLocalSlots(item);
    if (own) {
      getOverflow(options);
      return own;
    }
    const plainDate = plainDateSlots(item);
    if (plainDate) {
      getOverflow(options);
      calendar = plainDate.calendar;
      dateTime = { date: plainDate.date, time: 0n };
    } else {
      calendar = bagCalendar(item);
      const fields = readFields(item, DATE_TIME_FIELDS, calendar);
      const overflow = getOverflow(options);
      const date = dateFromFields(fields, calendar, overflow);
      dateTime = { date, time: timeToNs(regulateTime(completeTime(fields), overflow)) };
    }
  } else {
    if (typeof item !== 'string') throw new TypeError('Expected a string or an object');
    const parsed = parsePlainDateTime(item);
    calendar = canonicalizeCalendar(parsed.calendar ?? 'iso8601');
    getOverflow(options);
    dateTime = { date: parsed.date, time: parsed.time ? timeToNs(parsed.time) : 0n };
  }
  checkDateTime(dateTime);
  return { dateTime, calendar };
}

/** AddDurationToDateTime */
function addDuration({ dateTime, calendar }: DateTimeSlots, duration: unknown, options: unknown, sign: 1 | -1): PlainDateTime {
  const fields = toDurationFields(duration);
  const overflow = getOverflow(options);
  const internal = toInternalWith24HourDays(sign < 0 ? negate(fields) : fields);
  return createPlainDateTime(addToDateTime(dateTime, internal, calendar, overflow), calendar);
}

/** DifferenceTemporalPlainDateTime */
function difference({ dateTime, calendar }: DateTimeSlots, item: unknown, options: unknown, since: boolean): Duration {
  const other = toDateTime(item);
  if (other.calendar !== calendar) throw new RangeError('Calendars do not match');
  const settings = getDifferenceSettings(options, 'datetime', 'nanosecond', 'day');
  const mode = since ? negateRoundingMode(settings.mode) : settings.mode;
  const duration = differenceWithRounding(dateTime, other.dateTime, calendar, { ...settings, mode });
  const fields = fromInternal(duration, settings.largestUnit);
  return createDuration(since ? negate(fields) : fields);
}

/** The options of round(), for the classes with a date and a time */
export function getRoundOptions(roundTo: unknown): { increment: number; mode: RoundingMode; unit: TimeUnit | 'day' } {
  const options = optionsOrShorthand(roundTo, 'smallestUnit');
  const increment = getRoundingIncrement(options);
  const mode = getRoundingMode(options, 'halfExpand');
  const option = getUnitOption(options, 'smallestUnit');
  const unit = option === 'day' ? option : checkUnit(option, 'time');
  if (!unit) throw new RangeError('smallestUnit is required');
  if (unit === 'day' && increment !== 1) throw new RangeError('roundingIncrement must be 1 for days');
  checkIncrement(increment, unit);
  return { increment, mode, unit: unit as TimeUnit | 'day' };
}

export interface PlainDateTime extends DateGetters, TimeFields {}

// Optional parameters are written `x = undefined` so that `length` matches the spec.
export class PlainDateTime {
  readonly #slots: DateTimeSlots;

  static {
    getSlots = (value) => (#slots in value ? value.#slots : undefined);
    nameClass(this, 'PlainDateTime');
    defineGetters(this.prototype, DATE_GETTERS, (self) => (self as PlainDateTime).#slots);
    defineGetters(this.prototype, TIME_GETTERS, (self) => nsToTime((self as PlainDateTime).#slots.dateTime.time));
  }

  declare readonly [Symbol.toStringTag]: 'Temporal.PlainDateTime';

  constructor(year: number, month: number, day: number, hour = 0, minute = 0, second = 0, millisecond = 0,
    microsecond = 0, nanosecond = 0, calendar: string | undefined = undefined) {
    const date = {
      year: toIntegerWithTruncation(year),
      month: toIntegerWithTruncation(month),
      day: toIntegerWithTruncation(day),
    };
    const time = {
      hour: toIntegerWithTruncation(hour),
      minute: toIntegerWithTruncation(minute),
      second: toIntegerWithTruncation(second),
      millisecond: toIntegerWithTruncation(millisecond),
      microsecond: toIntegerWithTruncation(microsecond),
      nanosecond: toIntegerWithTruncation(nanosecond),
    };
    const id = calendarArgument(calendar);
    if (!isValidISODate(date)) throw new RangeError('Date is out of range');
    const dateTime = { date, time: timeToNs(regulateTime(time, 'reject')) };
    checkDateTime(dateTime);
    this.#slots = { dateTime, date, calendar: id };
  }

  static from(item: Api.PlainDateTimeLike, options: Api.OverflowOptions | undefined = undefined): PlainDateTime {
    const { dateTime, calendar } = toDateTime(item, options);
    return createPlainDateTime(dateTime, calendar);
  }

  static compare(one: Api.PlainDateTimeLike, two: Api.PlainDateTimeLike): -1 | 0 | 1 {
    const a = toDateTime(one);
    const b = toDateTime(two);
    return compareDateTime(a.dateTime, b.dateTime);
  }

  get calendarId(): string {
    return this.#slots.calendar;
  }

  with(dateTimeLike: Api.PartialTemporalLike<Api.DateTimeLikeObject>, options: Api.OverflowOptions | undefined = undefined): PlainDateTime {
    const { dateTime, calendar } = this.#slots;
    checkPartial(dateTimeLike);
    const changes = readSomeFields(dateTimeLike, DATE_TIME_FIELDS, calendar);
    const overflow = getOverflow(options);
    const date = dateFromFields(mergeDate(toFields(dateTime.date, calendar), changes), calendar, overflow);
    const time = regulateTime(completeTime(changes, nsToTime(dateTime.time)), overflow);
    return createPlainDateTime({ date, time: timeToNs(time) }, calendar);
  }

  /** Midnight unless a time is given */
  withPlainTime(time: Api.PlainTimeLike | undefined = undefined): PlainDateTime {
    const { date, calendar } = this.#slots;
    return createPlainDateTime({ date, time: toTimeOrMidnight(time) }, calendar);
  }

  withCalendar(calendar: Api.CalendarLike): PlainDateTime {
    return createPlainDateTime(this.#slots.dateTime, toCalendarId(calendar));
  }

  add(duration: Api.DurationLike, options: Api.OverflowOptions | undefined = undefined): PlainDateTime {
    return addDuration(this.#slots, duration, options, 1);
  }

  subtract(
    duration: Api.DurationLike,
    options: Api.OverflowOptions | undefined = undefined,
  ): PlainDateTime {
    return addDuration(this.#slots, duration, options, -1);
  }

  until(other: Api.PlainDateTimeLike, options: Api.RoundingOptionsWithLargestUnit<Unit> | undefined = undefined): Duration {
    return difference(this.#slots, other, options, false);
  }

  since(other: Api.PlainDateTimeLike, options: Api.RoundingOptionsWithLargestUnit<Unit> | undefined = undefined): Duration {
    return difference(this.#slots, other, options, true);
  }

  round(roundTo: Api.RoundingOptions<'day' | TimeUnit> | 'day' | 'days' | TimeUnit | `${TimeUnit}s`): PlainDateTime {
    const { dateTime, calendar } = this.#slots;
    const { increment, mode, unit } = getRoundOptions(roundTo);
    const time = roundTimeOfDay(dateTime.time, increment, unit, mode);
    return createPlainDateTime(balanceDateTime(dateTime.date, time), calendar);
  }

  equals(other: Api.PlainDateTimeLike): boolean {
    const { dateTime, calendar } = this.#slots;
    const that = toDateTime(other);
    return compareDateTime(dateTime, that.dateTime) === 0 && calendar === that.calendar;
  }

  toZonedDateTime(
    timeZone: Api.TimeZoneLike,
    options: { disambiguation?: Disambiguation } | undefined = undefined,
  ): ZonedDateTime {
    const { dateTime, calendar } = this.#slots;
    const zone = toTimeZoneId(timeZone);
    const disambiguation = getDisambiguation(getOptionsObject(options));
    return createZonedDateTime(instantFor(zone, dateTime, disambiguation), zone, calendar);
  }

  toPlainDate(): PlainDate {
    const { date, calendar } = this.#slots;
    return createPlainDate(date, calendar);
  }

  toPlainTime(): PlainTime {
    return createPlainTime(this.#slots.dateTime.time);
  }

  toString(options: Api.PlainDateTimeToStringOptions | undefined = undefined): string {
    const { dateTime, calendar } = this.#slots;
    const bag = getOptionsObject(options);
    const show = getShowCalendar(bag);
    const { precision, mode } = getSecondsPrecision(bag);
    const rounded = balanceDateTime(dateTime.date, roundToPrecision(dateTime.time, precision, mode));
    checkDateTime(rounded);
    return format(rounded, calendar, precision, show);
  }

  toLocaleString(
    locales: Intl.LocalesArgument = undefined,
    options: Intl.DateTimeFormatOptions | undefined = undefined,
  ): string {
    const { dateTime, calendar } = this.#slots;
    return formatPlain('dateTime', dateTime, calendar, locales, options);
  }

  toJSON(): string {
    const { dateTime, calendar } = this.#slots;
    return format(dateTime, calendar, 'auto', 'auto');
  }

  valueOf(): never {
    throw new TypeError('Use Temporal.PlainDateTime.compare() to compare dates and times');
  }
}
