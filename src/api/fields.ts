/** Reading of property bags and of the getters that several classes share. */
import {
  dayOfWeek, dayOfYear, daysInMonth, isLeapYear, isWithinLimits, regulateISODate, weekOfYear, type ISODate, type Overflow,
} from '../core/iso.js';
import { MIDNIGHT, type TimeFields } from '../core/time.js';
import { toIntegerWithTruncation, toMonthCode, toPositiveInteger } from './abstract-ops.js';

export interface DateFields {
  year?: number;
  month?: number;
  monthCode?: string;
  day?: number;
}
export type PartialTime = { -readonly [K in keyof TimeFields]?: number };

type Converters<T> = { readonly [K in keyof T]-?: (value: unknown) => NonNullable<T[K]> };

// These tables are in alphabetical order, which is the order in which the spec reads.
export const DATE_FIELDS: Converters<DateFields> = {
  day: toPositiveInteger,
  month: toPositiveInteger,
  monthCode: toMonthCode,
  year: toIntegerWithTruncation,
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
  for (const [name, convert] of Object.entries(converters) as [string, (value: unknown) => unknown][]) {
    const value = bag[name];
    if (value !== undefined) fields[name] = convert(value);
  }
  return fields as T;
}

export function readSomeFields<T>(bag: Record<PropertyKey, unknown>, converters: Converters<T>): T {
  const fields = readFields(bag, converters);
  if (Object.keys(fields as object).length === 0) throw new TypeError('None of the expected fields is present');
  return fields;
}

export function requireDate(fields: DateFields): void {
  if (fields.day === undefined) throw new TypeError('Missing field: day');
  if (fields.year === undefined) throw new TypeError('Missing field: year');
  if (fields.month === undefined && fields.monthCode === undefined) {
    throw new TypeError('Missing field: month or monthCode');
  }
}

/** CalendarDateFromFields. Expects fields already checked by requireDate. */
export function dateFromFields(fields: DateFields, overflow: Overflow): ISODate {
  let month = fields.month;
  if (fields.monthCode !== undefined) {
    const fromCode = Number(fields.monthCode.slice(1, 3));
    if (fields.monthCode.length !== 3 || fromCode > 12) {
      throw new RangeError(`Invalid monthCode for iso8601: ${fields.monthCode}`);
    }
    if (month !== undefined && month !== fromCode) throw new RangeError('month and monthCode do not match');
    month = fromCode;
  }
  const date = regulateISODate({ year: fields.year!, month: month!, day: fields.day! }, overflow);
  if (!isWithinLimits(date)) throw new RangeError('Date is out of range');
  return date;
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
