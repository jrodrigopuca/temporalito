/** Reading of property bags and of the getters that several classes share. */
import {
  dayOfWeek, dayOfYear, daysInMonth, isLeapYear, isWithinLimits, isYearMonthWithinLimits,
  regulateISODate, weekOfYear, type ISODate, type Overflow,
} from '../core/iso.js';
import { calendarYear, eraOf, getCalendar, yearFromEra } from '../core/calendars.js';
import { MIDNIGHT, type TimeFields } from '../core/time.js';
import { toIntegerWithTruncation, toMonthCode, toPositiveInteger } from './abstract-ops.js';

export interface DateFields {
  era?: string | undefined;
  eraYear?: number | undefined;
  year?: number | undefined;
  month?: number | undefined;
  monthCode?: string | undefined;
  day?: number | undefined;
}
export type YearMonthFields = Omit<DateFields, 'day'>;
export type PartialTime = { -readonly [K in keyof TimeFields]?: number };

type Converters<T> = { readonly [K in keyof T]-?: (value: unknown) => NonNullable<T[K]> };

// These tables are in alphabetical order, which is the order in which the spec reads.
export const DATE_FIELDS: Converters<DateFields> = {
  day: toPositiveInteger,
  era: (value) => `${value as string}`,
  eraYear: toIntegerWithTruncation,
  month: toPositiveInteger,
  monthCode: toMonthCode,
  year: toIntegerWithTruncation,
};
export const YEAR_MONTH_FIELDS: Converters<YearMonthFields> = {
  era: DATE_FIELDS.era,
  eraYear: DATE_FIELDS.eraYear,
  month: DATE_FIELDS.month,
  monthCode: DATE_FIELDS.monthCode,
  year: DATE_FIELDS.year,
};
export const TIME_FIELDS: Converters<PartialTime> = {
  hour: toIntegerWithTruncation,
  microsecond: toIntegerWithTruncation,
  millisecond: toIntegerWithTruncation,
  minute: toIntegerWithTruncation,
  nanosecond: toIntegerWithTruncation,
  second: toIntegerWithTruncation,
};
export const DATE_TIME_FIELDS: Converters<DateFields & PartialTime> = {
  day: DATE_FIELDS.day,
  era: DATE_FIELDS.era,
  eraYear: DATE_FIELDS.eraYear,
  hour: TIME_FIELDS.hour,
  microsecond: TIME_FIELDS.microsecond,
  millisecond: TIME_FIELDS.millisecond,
  minute: TIME_FIELDS.minute,
  month: DATE_FIELDS.month,
  monthCode: DATE_FIELDS.monthCode,
  nanosecond: TIME_FIELDS.nanosecond,
  second: TIME_FIELDS.second,
  year: DATE_FIELDS.year,
};

const toCode = (month: number): string => `M${String(month).padStart(2, '0')}`;

/** Reads and converts one field at a time, in the order of the table. Eras are only for calendars that have them. */
export function readFields<T>(bag: Record<PropertyKey, unknown>, converters: Converters<T>, calendar: string): T {
  const { eras } = getCalendar(calendar);
  const fields: Record<string, unknown> = {};
  for (const name in converters) {
    if (!eras && (name === 'era' || name === 'eraYear')) continue;
    const value = bag[name];
    if (value !== undefined) fields[name] = converters[name](value);
  }
  return fields as T;
}

export function readSomeFields<T>(bag: Record<PropertyKey, unknown>, converters: Converters<T>, calendar: string): T {
  const fields = readFields(bag, converters, calendar);
  if (Object.keys(fields as object).length === 0) throw new TypeError('None of the expected fields is present');
  return fields;
}

/** The year, which may come as an era and its year. All the missing fields are reported before any invalid value. */
function resolveYear({ year, era, eraYear }: DateFields, calendar: string): (() => number) | undefined {
  if ((era === undefined) !== (eraYear === undefined)) throw new TypeError('era and eraYear must be given together');
  if (era === undefined) return year === undefined ? undefined : () => year;
  return () => {
    const fromEra = yearFromEra(era, eraYear!, calendar);
    if (year !== undefined && year !== fromEra) throw new RangeError('year does not match era and eraYear');
    return fromEra;
  };
}

/** CalendarResolveFields and CalendarDateToISO. Missing parts of the date come from `defaults`, which are ISO. */
function resolveDate(fields: DateFields, calendar: string, overflow: Overflow,
  defaults: { year?: number; day?: number }): ISODate {
  const { day = defaults.day, monthCode } = fields;
  let { month } = fields;
  const getYear = resolveYear(fields, calendar);
  if (day === undefined) throw new TypeError('Missing field: day');
  if (getYear === undefined && defaults.year === undefined) throw new TypeError('Missing field: year');
  if (month === undefined && monthCode === undefined) throw new TypeError('Missing field: month or monthCode');
  const year = getYear ? getYear() - getCalendar(calendar).yearOffset : defaults.year!;
  if (monthCode !== undefined) {
    const fromCode = Number(monthCode.slice(1, 3));
    if (monthCode.length !== 3 || fromCode > 12) throw new RangeError(`Invalid monthCode for ${calendar}: ${monthCode}`);
    if (month !== undefined && month !== fromCode) throw new RangeError('month and monthCode do not match');
    month = fromCode;
  }
  return regulateISODate({ year, month: month!, day }, overflow);
}

/** CalendarDateFromFields */
export function dateFromFields(fields: DateFields, calendar: string, overflow: Overflow): ISODate {
  const date = resolveDate(fields, calendar, overflow, {});
  if (!isWithinLimits(date)) throw new RangeError('Date is out of range');
  return date;
}

/** CalendarYearMonthFromFields: the first day of the month */
export function yearMonthFromFields(fields: YearMonthFields, calendar: string, overflow: Overflow): ISODate {
  const date = resolveDate({ ...fields, day: 1 }, calendar, overflow, {});
  if (!isYearMonthWithinLimits(date)) throw new RangeError('Month is out of range');
  return date;
}

/** The first ISO leap year after 1970, so that February 29 exists */
export const REFERENCE_YEAR = 1972;

/** CalendarMonthDayFromFields. A year only serves to check the day. */
export function monthDayFromFields(fields: DateFields, calendar: string, overflow: Overflow): ISODate {
  const isISO = calendar === 'iso8601';
  // In other calendars the number of a month could depend on the year, so it needs one. Its code does not.
  const defaults = isISO || fields.month === undefined ? { year: REFERENCE_YEAR } : {};
  const date = resolveDate(fields, calendar, overflow, defaults);
  if (!isISO && (date.year < -271821 || date.year > 275760)) throw new RangeError('Date is out of range');
  return { ...date, year: REFERENCE_YEAR };
}

const isGiven = (...values: unknown[]): boolean => values.some((value) => value !== undefined);

/** ISODateToFields. Eras are left out, since the year says the same. */
export const toFields = (date: ISODate, calendar: string) =>
  ({ year: calendarYear(date, calendar), monthCode: toCode(date.month), day: date.day });

/** CalendarMergeFields: some fields replace others that say the same, such as month and monthCode. */
export function mergeDate<T extends DateFields>(fields: DateFields, changes: T): T & DateFields {
  const { year, monthCode, day } = fields;
  return {
    day,
    ...(isGiven(changes.year, changes.era, changes.eraYear) ? {} : { year }),
    ...(isGiven(changes.month, changes.monthCode) ? {} : { monthCode }),
    ...changes,
  };
}

export function completeTime(fields: PartialTime, base: TimeFields = MIDNIGHT): TimeFields {
  const { hour, minute, second, millisecond, microsecond, nanosecond } = { ...base, ...fields };
  return { hour, minute, second, millisecond, microsecond, nanosecond };
}

export interface DateGetters {
  readonly era: string | undefined;
  readonly eraYear: number | undefined;
  readonly year: number;
  readonly month: number;
  readonly monthCode: string;
  readonly day: number;
  readonly dayOfWeek: number;
  readonly dayOfYear: number;
  readonly weekOfYear: number | undefined;
  readonly yearOfWeek: number | undefined;
  readonly daysInWeek: number;
  readonly daysInMonth: number;
  readonly daysInYear: number;
  readonly monthsInYear: number;
  readonly inLeapYear: boolean;
}

export type YearMonthGetters = Pick<DateGetters,
  'era' | 'eraYear' | 'year' | 'month' | 'monthCode' | 'daysInYear' | 'daysInMonth' | 'monthsInYear' | 'inLeapYear'>;
export type MonthDayGetters = Pick<DateGetters, 'monthCode' | 'day'>;

type Getters<Slot, T> = { readonly [K in keyof T]: (slot: Slot) => T[K] };

/** What the getters of dates need */
export interface CalendarDate {
  readonly date: ISODate;
  readonly calendar: string;
}

export const DATE_GETTERS: Getters<CalendarDate, DateGetters> = {
  era: ({ date, calendar }) => eraOf(date, calendar)?.era,
  eraYear: ({ date, calendar }) => eraOf(date, calendar)?.eraYear,
  year: ({ date, calendar }) => calendarYear(date, calendar),
  month: ({ date }) => date.month,
  monthCode: ({ date }) => toCode(date.month),
  day: ({ date }) => date.day,
  dayOfWeek: ({ date }) => dayOfWeek(date),
  dayOfYear: ({ date }) => dayOfYear(date),
  weekOfYear: ({ date, calendar }) => (getCalendar(calendar).hasWeekNumbers ? weekOfYear(date).week : undefined),
  yearOfWeek: ({ date, calendar }) => (getCalendar(calendar).hasWeekNumbers ? weekOfYear(date).year : undefined),
  daysInWeek: () => 7,
  daysInMonth: ({ date }) => daysInMonth(date.year, date.month),
  daysInYear: ({ date }) => (isLeapYear(date.year) ? 366 : 365),
  monthsInYear: () => 12,
  inLeapYear: ({ date }) => isLeapYear(date.year),
};
const { era, eraYear, year, month, monthCode, day, daysInYear, daysInMonth: inMonth, monthsInYear, inLeapYear } = DATE_GETTERS;
export const YEAR_MONTH_GETTERS: Getters<CalendarDate, YearMonthGetters> = {
  era, eraYear, year, month, monthCode, daysInYear, daysInMonth: inMonth, monthsInYear, inLeapYear,
};
export const MONTH_DAY_GETTERS: Getters<CalendarDate, MonthDayGetters> = { monthCode, day };
export const TIME_GETTERS: Getters<TimeFields, TimeFields> = {
  hour: (time) => time.hour,
  minute: (time) => time.minute,
  second: (time) => time.second,
  millisecond: (time) => time.millisecond,
  microsecond: (time) => time.microsecond,
  nanosecond: (time) => time.nanosecond,
};

/** `read` must throw a TypeError when its argument is not an instance of the class. */
export function defineGetters<Slot, T>(prototype: object, getters: Getters<Slot, T>, read: (self: object) => Slot): void {
  for (const [name, compute] of Object.entries(getters) as [string, (slot: Slot) => unknown][]) {
    // Taken from a literal so that the function is named "get x" and is not a constructor
    const { get } = Object.getOwnPropertyDescriptor(
      { get [name]() { return compute(read(this)); } }, name)!;
    Object.defineProperty(prototype, name, { get: get!, enumerable: false, configurable: true });
  }
}

/** Fixes what a class gets from its source: bundlers and minifiers rename classes. */
export function nameClass(constructor: { prototype: object }, name: string): void {
  Object.defineProperty(constructor, 'name', { value: name, configurable: true });
  Object.defineProperty(constructor.prototype, Symbol.toStringTag, { value: `Temporal.${name}`, configurable: true });
}
