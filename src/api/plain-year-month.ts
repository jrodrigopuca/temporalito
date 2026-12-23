import { canonicalizeCalendar } from '../core/calendars.js';
import { toEpochNs } from '../core/datetime.js';
import { ZERO_DURATION, fromInternal, negate, toInternal } from '../core/duration.js';
import {
  compareISODate, formatISODate, isValidISODate, isWithinLimits, isYearMonthWithinLimits,
  type ISODate,
} from '../core/iso.js';
import { parsePlainYearMonth } from '../core/parse.js';
import { addToDate, dateUntil } from '../core/calendar-math.js';
import { plainOrigin, roundRelative } from '../core/relative.js';
import { negateRoundingMode } from '../core/rounding.js';
import {
  getDifferenceSettings, getOptionsObject, getOverflow, isObject, toIntegerWithTruncation,
} from './abstract-ops.js';
import { bagCalendar, calendarArgument, checkPartial, formatCalendar, getShowCalendar, type ShowCalendar } from './calendar.js';
import { createDuration, toDurationFields, type Duration } from './duration.js';
import {
  DATE_FIELDS, YEAR_MONTH_FIELDS, YEAR_MONTH_GETTERS, dateFromFields, defineGetters, mergeDate, nameClass, readFields,
  readSomeFields, toYearMonthFields, yearMonthFromFields, type YearMonthGetters,
} from './fields.js';
import { createPlainDate, type PlainDate } from './plain-date.js';
import { NOON, formatPlain } from './locale.js';
import type { Temporal as Api } from '../types.js';


interface Slots {
  /** Its day is 1, unless the constructor was given another */
  readonly date: ISODate;
  readonly calendar: string;
}

// Assigned from inside the class, the only place that can see the private slots.
let getSlots: (value: object) => Slots | undefined;
export const plainYearMonthSlots = (value: object): Slots | undefined => getSlots(value);

export function createPlainYearMonth({ year, month, day }: ISODate, calendar: string): PlainYearMonth {
  return new PlainYearMonth(year, month, calendar, day);
}

/** ToTemporalYearMonth, without creating the object */
function toYearMonth(item: unknown, options: unknown = undefined): Slots {
  if (isObject(item)) {
    const own = getSlots(item);
    if (own) {
      getOverflow(options);
      return own;
    }
    const calendar = bagCalendar(item);
    const fields = readFields(item, YEAR_MONTH_FIELDS, calendar);
    return { date: yearMonthFromFields(fields, calendar, getOverflow(options)), calendar };
  }
  if (typeof item !== 'string') throw new TypeError('Expected a string or an object');
  const parsed = parsePlainYearMonth(item);
  const calendar = canonicalizeCalendar(parsed.calendar ?? 'iso8601');
  getOverflow(options);
  return { date: yearMonthFromFields(toYearMonthFields(parsed.date, calendar), calendar, 'constrain'), calendar };
}

/** The first day of the month, which arithmetic starts from. The earliest month has none. */
function firstDay(month: ISODate, calendar: string): ISODate {
  const date = yearMonthFromFields(toYearMonthFields(month, calendar), calendar, 'constrain');
  if (!isWithinLimits(date)) throw new RangeError('Date is out of range');
  return date;
}

/** AddDurationToYearMonth */
function addDuration({ date, calendar }: Slots, duration: unknown, options: unknown, subtract: boolean): PlainYearMonth {
  const fields = toDurationFields(duration);
  const internal = toInternal(subtract ? negate(fields) : fields);
  const overflow = getOverflow(options);
  const { weeks, days } = internal.date;
  if (weeks !== 0 || days !== 0 || internal.time !== 0n) {
    throw new RangeError('Only years and months can be added to a Temporal.PlainYearMonth');
  }
  return createPlainYearMonth(addToDate(firstDay(date, calendar), internal.date, calendar, overflow), calendar);
}

/** DifferenceTemporalPlainYearMonth */
function difference({ date, calendar }: Slots, item: unknown, options: unknown, since: boolean): Duration {
  const other = toYearMonth(item);
  if (other.calendar !== calendar) throw new RangeError('Calendars do not match');
  const settings = getDifferenceSettings(options, 'year-month', 'month', 'year');
  if (compareISODate(date, other.date) === 0) return createDuration(ZERO_DURATION);
  const start = firstDay(date, calendar);
  const end = firstDay(other.date, calendar);
  let duration = { date: dateUntil(start, end, calendar, settings.largestUnit as 'year' | 'month'), time: 0n };
  if (settings.smallestUnit !== 'month' || settings.increment !== 1) {
    const mode = since ? negateRoundingMode(settings.mode) : settings.mode;
    duration = roundRelative(duration, plainOrigin({ date: start, time: 0n }, calendar), toEpochNs({ date: end, time: 0n }), { ...settings, mode });
  }
  const fields = fromInternal(duration, 'day');
  return createDuration(since ? negate(fields) : fields);
}

/** TemporalYearMonthToString: the reference day is only shown along with the calendar. */
function format({ date, calendar }: Slots, show: ShowCalendar): string {
  const text = formatISODate(date);
  const withDay = show === 'always' || show === 'critical' || calendar !== 'iso8601';
  return (withDay ? text : text.slice(0, -3)) + formatCalendar(calendar, show);
}

export interface PlainYearMonth extends YearMonthGetters {}

// Optional parameters are written `x = undefined` so that `length` matches the spec.
export class PlainYearMonth {
  readonly #slots: Slots;

  static {
    getSlots = (value) => (#slots in value ? value.#slots : undefined);
    nameClass(this, 'PlainYearMonth');
    defineGetters(this.prototype, YEAR_MONTH_GETTERS, (self) => (self as PlainYearMonth).#slots);
  }

  declare readonly [Symbol.toStringTag]: 'Temporal.PlainYearMonth';

  constructor(
    year: number,
    month: number,
    calendar: string | undefined = undefined,
    referenceDay: number | undefined = undefined,
  ) {
    const y = toIntegerWithTruncation(year);
    const m = toIntegerWithTruncation(month);
    const id = calendarArgument(calendar);
    const date = { year: y, month: m, day: referenceDay === undefined ? 1 : toIntegerWithTruncation(referenceDay) };
    if (!isValidISODate(date) || !isYearMonthWithinLimits(date)) throw new RangeError('Month is out of range');
    this.#slots = { date, calendar: id };
  }

  static from(item: Api.PlainYearMonthLike, options: Api.OverflowOptions | undefined = undefined): PlainYearMonth {
    const { date, calendar } = toYearMonth(item, options);
    return createPlainYearMonth(date, calendar);
  }

  static compare(one: Api.PlainYearMonthLike, two: Api.PlainYearMonthLike): -1 | 0 | 1 {
    const a = toYearMonth(one);
    const b = toYearMonth(two);
    return compareISODate(a.date, b.date);
  }

  get calendarId(): string {
    return this.#slots.calendar;
  }

  with(yearMonthLike: Api.PartialTemporalLike<Api.YearMonthLikeObject>, options: Api.OverflowOptions | undefined = undefined): PlainYearMonth {
    const { date, calendar } = this.#slots;
    checkPartial(yearMonthLike);
    const fields = mergeDate(toYearMonthFields(date, calendar), readSomeFields(yearMonthLike, YEAR_MONTH_FIELDS, calendar));
    return createPlainYearMonth(yearMonthFromFields(fields, calendar, getOverflow(options)), calendar);
  }

  add(duration: Api.DurationLike, options: Api.OverflowOptions | undefined = undefined): PlainYearMonth {
    return addDuration(this.#slots, duration, options, false);
  }

  subtract(
    duration: Api.DurationLike,
    options: Api.OverflowOptions | undefined = undefined,
  ): PlainYearMonth {
    return addDuration(this.#slots, duration, options, true);
  }

  until(other: Api.PlainYearMonthLike, options: Api.RoundingOptionsWithLargestUnit<'year' | 'month'> | undefined = undefined): Duration {
    return difference(this.#slots, other, options, false);
  }

  since(other: Api.PlainYearMonthLike, options: Api.RoundingOptionsWithLargestUnit<'year' | 'month'> | undefined = undefined): Duration {
    return difference(this.#slots, other, options, true);
  }

  equals(other: Api.PlainYearMonthLike): boolean {
    const { date, calendar } = this.#slots;
    const that = toYearMonth(other);
    return compareISODate(date, that.date) === 0 && calendar === that.calendar;
  }

  /** A day past the end of the month gives its last day */
  toPlainDate(item: Api.PlainYearMonthToPlainDateOptions): PlainDate {
    const { date, calendar } = this.#slots;
    if (!isObject(item)) throw new TypeError('Expected an object with a day');
    const { day } = readFields<{ day?: number }>(item, { day: DATE_FIELDS.day }, calendar);
    return createPlainDate(dateFromFields({ ...toYearMonthFields(date, calendar), day }, calendar, 'constrain'), calendar);
  }

  toString(options: Api.PlainDateToStringOptions | undefined = undefined): string {
    const slots = this.#slots;
    return format(slots, getShowCalendar(getOptionsObject(options)));
  }

  toLocaleString(
    locales: Intl.LocalesArgument = undefined,
    options: Intl.DateTimeFormatOptions | undefined = undefined,
  ): string {
    const { date, calendar } = this.#slots;
    return formatPlain('yearMonth', { date, time: NOON }, calendar, locales, options);
  }

  toJSON(): string {
    return format(this.#slots, 'auto');
  }

  valueOf(): never {
    throw new TypeError('Use Temporal.PlainYearMonth.compare() to compare months');
  }
}
