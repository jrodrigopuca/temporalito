import { canonicalizeCalendar } from '../core/calendars.js';
import { compareISODate, formatISODate, isValidISODate, isWithinLimits, type ISODate } from '../core/iso.js';
import { parsePlainMonthDay } from '../core/parse.js';
import { REFERENCE_YEAR } from '../core/calendar-math.js';
import { getOptionsObject, getOverflow, isObject, toIntegerWithTruncation } from './abstract-ops.js';
import { bagCalendar, calendarArgument, checkPartial, formatCalendar, getShowCalendar, type ShowCalendar } from './calendar.js';
import {
  DATE_FIELDS, MONTH_DAY_GETTERS, dateFromFields, defineGetters, mergeDate, monthDayFromFields, nameClass,
  readFields, readSomeFields, toMonthDayFields, type DateFields, type MonthDayGetters,
} from './fields.js';
import { createPlainDate, type PlainDate } from './plain-date.js';
import { NOON, formatPlain } from './locale.js';
import type { Temporal as Api } from '../types.js';


interface Slots {
  /** Its year is 1972, unless the constructor was given another */
  readonly date: ISODate;
  readonly calendar: string;
}

// Assigned from inside the class, the only place that can see the private slots.
let getSlots: (value: object) => Slots | undefined;
export const plainMonthDaySlots = (value: object): Slots | undefined => getSlots(value);

export function createPlainMonthDay({ year, month, day }: ISODate, calendar: string): PlainMonthDay {
  return new PlainMonthDay(month, day, calendar, year);
}

/** ToTemporalMonthDay, without creating the object */
function toMonthDay(item: unknown, options: unknown = undefined): Slots {
  if (isObject(item)) {
    const own = getSlots(item);
    if (own) {
      getOverflow(options);
      return own;
    }
    const calendar = bagCalendar(item);
    const fields = readFields(item, DATE_FIELDS, calendar);
    return { date: monthDayFromFields(fields, calendar, getOverflow(options)), calendar };
  }
  if (typeof item !== 'string') throw new TypeError('Expected a string or an object');
  const { year = REFERENCE_YEAR, month, day, calendar: annotation } = parsePlainMonthDay(item);
  const calendar = canonicalizeCalendar(annotation ?? 'iso8601');
  getOverflow(options);
  if (calendar === 'iso8601') return { date: { year: REFERENCE_YEAR, month, day }, calendar };
  const date = { year, month, day };
  if (!isWithinLimits(date)) throw new RangeError('Date is out of range');
  return { date: monthDayFromFields(toMonthDayFields(date, calendar), calendar, 'constrain'), calendar };
}

/** TemporalMonthDayToString: the reference year is only shown along with the calendar. */
function format({ date, calendar }: Slots, show: ShowCalendar): string {
  const text = formatISODate(date);
  const withYear = show === 'always' || show === 'critical' || calendar !== 'iso8601';
  return (withYear ? text : text.slice(-5)) + formatCalendar(calendar, show);
}

export interface PlainMonthDay extends MonthDayGetters {}

// Optional parameters are written `x = undefined` so that `length` matches the spec.
export class PlainMonthDay {
  readonly #slots: Slots;

  static {
    getSlots = (value) => (#slots in value ? value.#slots : undefined);
    nameClass(this, 'PlainMonthDay');
    defineGetters(this.prototype, MONTH_DAY_GETTERS, (self) => (self as PlainMonthDay).#slots);
  }

  declare readonly [Symbol.toStringTag]: 'Temporal.PlainMonthDay';

  constructor(
    month: number,
    day: number,
    calendar: string | undefined = undefined,
    referenceYear: number | undefined = undefined,
  ) {
    const m = toIntegerWithTruncation(month);
    const d = toIntegerWithTruncation(day);
    const id = calendarArgument(calendar);
    const year = referenceYear === undefined ? REFERENCE_YEAR : toIntegerWithTruncation(referenceYear);
    const date = { year, month: m, day: d };
    if (!isValidISODate(date) || !isWithinLimits(date)) throw new RangeError('Date is out of range');
    this.#slots = { date, calendar: id };
  }

  static from(item: Api.PlainMonthDayLike, options: Api.OverflowOptions | undefined = undefined): PlainMonthDay {
    const { date, calendar } = toMonthDay(item, options);
    return createPlainMonthDay(date, calendar);
  }

  get calendarId(): string {
    return this.#slots.calendar;
  }

  with(monthDayLike: Api.PartialTemporalLike<Api.DateLikeObject>, options: Api.OverflowOptions | undefined = undefined): PlainMonthDay {
    const { date, calendar } = this.#slots;
    checkPartial(monthDayLike);
    const changes = readSomeFields(monthDayLike, DATE_FIELDS, calendar);
    const fields = mergeDate(toMonthDayFields(date, calendar), changes);
    return createPlainMonthDay(monthDayFromFields(fields, calendar, getOverflow(options)), calendar);
  }

  equals(other: Api.PlainMonthDayLike): boolean {
    const { date, calendar } = this.#slots;
    const that = toMonthDay(other);
    return compareISODate(date, that.date) === 0 && calendar === that.calendar;
  }

  /** February 29 gives the 28th in years that are not leap */
  toPlainDate(item: Api.PlainMonthDayToPlainDateOptions): PlainDate {
    const { date, calendar } = this.#slots;
    if (!isObject(item)) throw new TypeError('Expected an object with a year');
    const { era, eraYear, year } = DATE_FIELDS;
    const given = readFields<DateFields>(item, { era, eraYear, year } as typeof DATE_FIELDS, calendar);
    return createPlainDate(dateFromFields({ ...given, ...toMonthDayFields(date, calendar) }, calendar, 'constrain'), calendar);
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
    return formatPlain('monthDay', { date, time: NOON }, calendar, locales, options);
  }

  toJSON(): string {
    return format(this.#slots, 'auto');
  }

  /** There is no compare() for this class: without a year, the order depends on the calendar */
  valueOf(): never {
    throw new TypeError('Temporal.PlainMonthDay cannot be converted to a primitive value: use equals()');
  }
}
