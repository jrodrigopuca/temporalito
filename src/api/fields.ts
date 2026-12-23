/** Reading of property bags and of the getters that several classes share. */
import {
  dayOfWeek, dayOfYear, daysInMonth, isLeapYear, isWithinLimits, isYearMonthWithinLimits,
  regulateISODate, weekOfYear, type ISODate, type Overflow,
} from '../core/iso.js';
import { MIDNIGHT, type TimeFields } from '../core/time.js';
import { toIntegerWithTruncation, toMonthCode, toPositiveInteger } from './abstract-ops.js';

export interface DateFields {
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
  month: toPositiveInteger,
  monthCode: toMonthCode,
  year: toIntegerWithTruncation,
};
export const YEAR_MONTH_FIELDS: Converters<YearMonthFields> = {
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

/** Reads and converts one field at a time, in the order of the table. */
export function readFields<T>(bag: Record<PropertyKey, unknown>, converters: Converters<T>): T {
  const fields: Record<string, unknown> = {};
  for (const name in converters) {
    const value = bag[name];
    if (value !== undefined) fields[name] = converters[name](value);
  }
  return fields as T;
}

export function readSomeFields<T>(bag: Record<PropertyKey, unknown>, converters: Converters<T>): T {
  const fields = readFields(bag, converters);
  if (Object.keys(fields as object).length === 0) throw new TypeError('None of the expected fields is present');
  return fields;
}

/** CalendarResolveFields and RegulateISODate. Missing parts of the date come from `defaults`, if they are there. */
function resolveDate(fields: DateFields, overflow: Overflow, defaults: { year?: number; day?: number }): ISODate {
  const { day = defaults.day, year = defaults.year, monthCode } = fields;
  let month = fields.month;
  if (day === undefined) throw new TypeError('Missing field: day');
  if (year === undefined) throw new TypeError('Missing field: year');
  if (month === undefined && monthCode === undefined) throw new TypeError('Missing field: month or monthCode');
  if (monthCode !== undefined) {
    const fromCode = Number(monthCode.slice(1, 3));
    if (monthCode.length !== 3 || fromCode > 12) throw new RangeError(`Invalid monthCode for iso8601: ${monthCode}`);
    if (month !== undefined && month !== fromCode) throw new RangeError('month and monthCode do not match');
    month = fromCode;
  }
  return regulateISODate({ year, month: month!, day }, overflow);
}

/** CalendarDateFromFields */
export function dateFromFields(fields: DateFields, overflow: Overflow): ISODate {
  const date = resolveDate(fields, overflow, {});
  if (!isWithinLimits(date)) throw new RangeError('Date is out of range');
  return date;
}

/** CalendarYearMonthFromFields: the first day of the month */
export function yearMonthFromFields({ year, month, monthCode }: DateFields, overflow: Overflow): ISODate {
  const date = resolveDate({ year, month, monthCode }, overflow, { day: 1 });
  if (!isYearMonthWithinLimits(date)) throw new RangeError('Month is out of range');
  return date;
}

/** The first ISO leap year after 1970, so that February 29 exists */
export const REFERENCE_YEAR = 1972;

/** CalendarMonthDayFromFields. A year only serves to check the day. */
export function monthDayFromFields(fields: DateFields, overflow: Overflow): ISODate {
  return { ...resolveDate(fields, overflow, { year: REFERENCE_YEAR }), year: REFERENCE_YEAR };
}

/** Overrides date fields; giving either month or monthCode replaces both. */
export function mergeDate<T extends DateFields>({ year, month, day }: ISODate, changes: T): T & DateFields {
  const hasMonth = changes.month !== undefined || changes.monthCode !== undefined;
  return { year, day, ...(hasMonth ? {} : { month }), ...changes };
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

export const DATE_GETTERS: Getters<ISODate, DateGetters> = {
  era: () => undefined,
  eraYear: () => undefined,
  year: (date) => date.year,
  month: (date) => date.month,
  monthCode: (date) => `M${String(date.month).padStart(2, '0')}`,
  day: (date) => date.day,
  dayOfWeek,
  dayOfYear,
  weekOfYear: (date) => weekOfYear(date).week,
  yearOfWeek: (date) => weekOfYear(date).year,
  daysInWeek: () => 7,
  daysInMonth: (date) => daysInMonth(date.year, date.month),
  daysInYear: (date) => (isLeapYear(date.year) ? 366 : 365),
  monthsInYear: () => 12,
  inLeapYear: (date) => isLeapYear(date.year),
};
const { era, eraYear, year, month, monthCode, day, daysInYear, daysInMonth: inMonth, monthsInYear, inLeapYear } = DATE_GETTERS;
export const YEAR_MONTH_GETTERS: Getters<ISODate, YearMonthGetters> = {
  era, eraYear, year, month, monthCode, daysInYear, daysInMonth: inMonth, monthsInYear, inLeapYear,
};
export const MONTH_DAY_GETTERS: Getters<ISODate, MonthDayGetters> = { monthCode, day };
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
