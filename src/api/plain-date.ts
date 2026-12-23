import { canonicalizeCalendar } from '../core/calendars.js';
import { ZERO_DURATION, fromInternal, negate, toInternalWith24HourDays } from '../core/duration.js';
import { checkDateTime, toEpochNs } from '../core/datetime.js';
import {
  compareISODate, formatISODate, isValidISODate, isWithinLimits, type ISODate,
} from '../core/iso.js';
import { parsePlainDate } from '../core/parse.js';
import { addToDate, dateUntil } from '../core/calendar-math.js';
import { plainOrigin, roundRelative } from '../core/relative.js';
import { negateRoundingMode } from '../core/rounding.js';
import { instantFor, startOfDay } from '../core/timezone.js';
import { NS_PER, type DateUnit } from '../core/units.js';
import {
  getDifferenceSettings, getOptionsObject, getOverflow, isObject, toIntegerWithTruncation,
} from './abstract-ops.js';
import {
  bagCalendar, calendarArgument, checkPartial, formatCalendar, getShowCalendar, toCalendarId,
} from './calendar.js';
import { createDuration, toDurationFields, type Duration } from './duration.js';
import {
  DATE_FIELDS, DATE_GETTERS, dateFromFields, defineGetters, mergeDate, monthDayFromFields, nameClass, readFields,
  readSomeFields, toFields, toMonthDayFields, toYearMonthFields, yearMonthFromFields, type DateGetters,
} from './fields.js';
import { createPlainDateTime, plainDateTimeSlots, type PlainDateTime } from './plain-date-time.js';
import { createPlainMonthDay, type PlainMonthDay } from './plain-month-day.js';
import { toTime, toTimeOrMidnight } from './plain-time.js';
import { createPlainYearMonth, type PlainYearMonth } from './plain-year-month.js';
import { toTimeZoneId } from './time-zone.js';
import { createZonedDateTime, zonedLocalSlots, type ZonedDateTime } from './zoned-date-time.js';
import { NOON, formatPlain } from './locale.js';
import type { Temporal as Api } from '../types.js';


interface Slots {
  readonly date: ISODate;
  readonly calendar: string;
}

// Assigned from inside the class, the only place that can see the private slots.
let getSlots: (value: object) => Slots | undefined;
export const plainDateSlots = (value: object): Slots | undefined => getSlots(value);

export function createPlainDate({ year, month, day }: ISODate, calendar: string): PlainDate {
  return new PlainDate(year, month, day, calendar);
}

/** AddDurationToDate */
function addDuration({ date: start, calendar }: Slots, duration: unknown, options: unknown, sign: 1 | -1): PlainDate {
  const fields = toDurationFields(duration);
  const { date, time } = toInternalWith24HourDays(sign < 0 ? negate(fields) : fields);
  const overflow = getOverflow(options);
  // Whole days hidden in the time units count; the remainder is dropped.
  return createPlainDate(addToDate(start, { ...date, days: Number(time / NS_PER.day) }, calendar, overflow), calendar);
}

/** DifferenceTemporalPlainDate */
function difference({ date, calendar }: Slots, item: unknown, options: unknown, since: boolean): Duration {
  const other = toDateSlots(item);
  if (other.calendar !== calendar) throw new RangeError('Calendars do not match');
  const settings = getDifferenceSettings(options, 'date', 'day', 'day');
  const { smallestUnit, increment } = settings;
  const largestUnit = settings.largestUnit as DateUnit;
  const mode = since ? negateRoundingMode(settings.mode) : settings.mode;
  if (compareISODate(date, other.date) === 0) return createDuration(ZERO_DURATION);
  let duration = { date: dateUntil(date, other.date, calendar, largestUnit), time: 0n };
  if (smallestUnit !== 'day' || increment !== 1) {
    const destination = toEpochNs({ date: other.date, time: 0n });
    duration = roundRelative(duration, plainOrigin({ date, time: 0n }, calendar), destination, { largestUnit, smallestUnit, increment, mode });
  }
  const fields = fromInternal(duration, 'day');
  return createDuration(since ? negate(fields) : fields);
}

/** ToTemporalDate, without creating the object */
function toDateSlots(item: unknown, options: unknown = undefined): Slots {
  if (isObject(item)) {
    const own = getSlots(item) ?? plainDateTimeSlots(item) ?? zonedLocalSlots(item);
    if (own) {
      getOverflow(options);
      return own;
    }
    const calendar = bagCalendar(item);
    const fields = readFields(item, DATE_FIELDS, calendar);
    return { date: dateFromFields(fields, calendar, getOverflow(options)), calendar };
  }
  if (typeof item !== 'string') throw new TypeError('Expected a string or an object');
  const parsed = parsePlainDate(item);
  const calendar = canonicalizeCalendar(parsed.calendar ?? 'iso8601');
  getOverflow(options);
  if (!isWithinLimits(parsed.date)) throw new RangeError('Date is out of range');
  return { date: parsed.date, calendar };
}

export interface PlainDate extends DateGetters {}

// Optional parameters are written `x = undefined` so that `length` matches the spec.
export class PlainDate {
  readonly #slots: Slots;

  static {
    getSlots = (value) => (#slots in value ? value.#slots : undefined);
    nameClass(this, 'PlainDate');
    defineGetters(this.prototype, DATE_GETTERS, (self) => (self as PlainDate).#slots);
  }

  declare readonly [Symbol.toStringTag]: 'Temporal.PlainDate';

  constructor(year: number, month: number, day: number, calendar: string | undefined = undefined) {
    const date = {
      year: toIntegerWithTruncation(year),
      month: toIntegerWithTruncation(month),
      day: toIntegerWithTruncation(day),
    };
    const id = calendarArgument(calendar);
    if (!isValidISODate(date) || !isWithinLimits(date)) throw new RangeError('Date is out of range');
    this.#slots = { date, calendar: id };
  }

  static from(item: Api.PlainDateLike, options: Api.OverflowOptions | undefined = undefined): PlainDate {
    const { date, calendar } = toDateSlots(item, options);
    return createPlainDate(date, calendar);
  }

  static compare(one: Api.PlainDateLike, two: Api.PlainDateLike): -1 | 0 | 1 {
    const a = toDateSlots(one);
    const b = toDateSlots(two);
    return compareISODate(a.date, b.date);
  }

  get calendarId(): string {
    return this.#slots.calendar;
  }

  with(dateLike: Api.PartialTemporalLike<Api.DateLikeObject>, options: Api.OverflowOptions | undefined = undefined): PlainDate {
    const { date, calendar } = this.#slots;
    checkPartial(dateLike);
    const fields = mergeDate(toFields(date, calendar), readSomeFields(dateLike, DATE_FIELDS, calendar));
    return createPlainDate(dateFromFields(fields, calendar, getOverflow(options)), calendar);
  }

  withCalendar(calendar: Api.CalendarLike): PlainDate {
    return createPlainDate(this.#slots.date, toCalendarId(calendar));
  }

  add(duration: Api.DurationLike, options: Api.OverflowOptions | undefined = undefined): PlainDate {
    return addDuration(this.#slots, duration, options, 1);
  }

  subtract(duration: Api.DurationLike, options: Api.OverflowOptions | undefined = undefined): PlainDate {
    return addDuration(this.#slots, duration, options, -1);
  }

  until(other: Api.PlainDateLike, options: Api.RoundingOptionsWithLargestUnit<DateUnit> | undefined = undefined): Duration {
    return difference(this.#slots, other, options, false);
  }

  since(other: Api.PlainDateLike, options: Api.RoundingOptionsWithLargestUnit<DateUnit> | undefined = undefined): Duration {
    return difference(this.#slots, other, options, true);
  }

  equals(other: Api.PlainDateLike): boolean {
    const { date, calendar } = this.#slots;
    const that = toDateSlots(other);
    return compareISODate(date, that.date) === 0 && calendar === that.calendar;
  }

  toPlainYearMonth(): PlainYearMonth {
    const { date, calendar } = this.#slots;
    return createPlainYearMonth(yearMonthFromFields(toYearMonthFields(date, calendar), calendar, 'constrain'), calendar);
  }

  toPlainMonthDay(): PlainMonthDay {
    const { date, calendar } = this.#slots;
    return createPlainMonthDay(monthDayFromFields(toMonthDayFields(date, calendar), calendar, 'constrain'), calendar);
  }

  /** At midnight unless a time is given */
  toPlainDateTime(time: Api.PlainTimeLike | undefined = undefined): PlainDateTime {
    const { date, calendar } = this.#slots;
    return createPlainDateTime({ date, time: toTimeOrMidnight(time) }, calendar);
  }

  /** At the start of the day unless a time is given */
  toZonedDateTime(item: Api.TimeZoneLike | Api.PlainDateToZonedDateTimeOptions): ZonedDateTime {
    const { date, calendar } = this.#slots;
    const property = isObject(item) ? item['timeZone'] : undefined;
    const zone = toTimeZoneId(property === undefined ? item : property);
    const plainTime = property === undefined ? undefined : (item as { plainTime?: unknown }).plainTime;
    if (plainTime === undefined) return createZonedDateTime(startOfDay(zone, date), zone, calendar);
    const dateTime = { date, time: toTime(plainTime) };
    checkDateTime(dateTime);
    return createZonedDateTime(instantFor(zone, dateTime, 'compatible'), zone, calendar);
  }

  toString(options: Api.PlainDateToStringOptions | undefined = undefined): string {
    const { date, calendar } = this.#slots;
    return formatISODate(date) + formatCalendar(calendar, getShowCalendar(getOptionsObject(options)));
  }

  toLocaleString(
    locales: Intl.LocalesArgument = undefined,
    options: Intl.DateTimeFormatOptions | undefined = undefined,
  ): string {
    const { date, calendar } = this.#slots;
    return formatPlain('date', { date, time: NOON }, calendar, locales, options);
  }

  toJSON(): string {
    const { date, calendar } = this.#slots;
    return formatISODate(date) + formatCalendar(calendar, 'auto');
  }

  valueOf(): never {
    throw new TypeError('Use Temporal.PlainDate.compare() to compare dates');
  }
}
