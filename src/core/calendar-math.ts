/** Conversions and arithmetic in any calendar, whose years and months come from its YearSystem. */
import { getCalendar } from './calendars.js';
import {
  addDays, compareISODate, isWithinLimits, toEpochDays, type DateDuration, type ISODate, type Overflow,
} from './iso.js';
import type { CalendarDay, YearSystem } from './year-systems.js';

const systemOf = (calendar: string): YearSystem => getCalendar(calendar).years;

export const fromISODate = (date: ISODate, calendar: string): CalendarDay => systemOf(calendar).fromISO(date);

/** What identifies a month in any year: its position may change in years with a leap month. */
interface MonthCode {
  readonly number: number;
  readonly isLeap: boolean;
}

/** The number of the month that the year repeats, or 0 */
const leapNumber = (years: YearSystem, year: number): number => years.leapMonth?.inYear(year) ?? 0;

function codeOf(years: YearSystem, { year, month }: CalendarDay): MonthCode {
  const leap = leapNumber(years, year);
  if (leap === 0 || month <= leap) return { number: month, isLeap: false };
  return { number: month - 1, isLeap: month === leap + 1 };
}

const isInYear = (years: YearSystem, year: number, { number, isLeap }: MonthCode): boolean =>
  !isLeap || leapNumber(years, year) === number;

/** ConstrainMonthCode and MonthCodeToOrdinal */
function positionOf(years: YearSystem, year: number, code: MonthCode, overflow: Overflow): number {
  const leap = leapNumber(years, year);
  let { number } = code;
  if (code.isLeap) {
    if (leap === number) return number + 1;
    if (overflow === 'reject') throw new RangeError('That year has no such leap month');
    if (years.leapMonth!.replacement === 'next') number++;
  }
  return leap !== 0 && number > leap ? number + 1 : number;
}

export function monthCode(date: ISODate, calendar: string): string {
  const years = systemOf(calendar);
  const { number, isLeap } = codeOf(years, years.fromISO(date));
  return `M${String(number).padStart(2, '0')}${isLeap ? 'L' : ''}`;
}

/** Expects a well formed code */
export function parseMonthCode(text: string, calendar: string): MonthCode {
  const { lastMonthCode, leapMonth } = systemOf(calendar);
  const code = { number: Number(text.slice(1, 3)), isLeap: text.length > 3 };
  if (code.isLeap ? !leapMonth?.isPossible(code.number) : code.number > lastMonthCode) {
    throw new RangeError(`Invalid monthCode for ${calendar}: ${text}`);
  }
  return code;
}

const monthsInYearOf = (years: YearSystem, year: number): number => years.monthsBefore(year + 1) - years.monthsBefore(year);

export const monthsInYear = (year: number, calendar: string): number => monthsInYearOf(systemOf(calendar), year);
export const daysInMonth = ({ year, month }: CalendarDay, calendar: string): number => systemOf(calendar).daysInMonth(year, month);
export const isLeapYear = (year: number, calendar: string): boolean => systemOf(calendar).isLeapYear(year);

const newYear = (year: number, calendar: string): number => toEpochDays(systemOf(calendar).toISO({ year, month: 1, day: 1 }));

export const daysInYear = (year: number, calendar: string): number => newYear(year + 1, calendar) - newYear(year, calendar);
export const dayOfYear = (date: ISODate, calendar: string): number =>
  toEpochDays(date) - newYear(fromISODate(date, calendar).year, calendar) + 1;

/** Whether any day of the year is */
export function isYearWithinLimits(year: number, calendar: string): boolean {
  const first = systemOf(calendar).toISO({ year, month: 1, day: 1 });
  return isWithinLimits(first) || isWithinLimits(addDays(first, daysInYear(year, calendar) - 1));
}

/** Expects positive month and day. */
function regulate(years: YearSystem, date: CalendarDay, overflow: Overflow): CalendarDay {
  const month = Math.min(date.month, monthsInYearOf(years, date.year));
  const day = Math.min(date.day, years.daysInMonth(date.year, month));
  if (overflow === 'reject' && (month !== date.month || day !== date.day)) throw new RangeError('Date is out of range');
  return { year: date.year, month, day };
}

export interface GivenDay {
  readonly year: number;
  /** At least one of the two */
  readonly month: number | undefined;
  readonly code: MonthCode | undefined;
  readonly day: number;
}

/** CalendarDateToISO, except that the result may be out of range */
export function toISODate({ year, month, code, day }: GivenDay, calendar: string, overflow: Overflow): ISODate {
  const years = systemOf(calendar);
  if (code) {
    const position = positionOf(years, year, code, 'constrain');
    if (month !== undefined && month !== position) throw new RangeError('month and monthCode do not match');
    month = positionOf(years, year, code, overflow);
  }
  return years.toISO(regulate(years, { year, month: month!, day }, overflow));
}

/** The first ISO leap year after 1970, so that February 29 exists */
export const REFERENCE_YEAR = 1972;
const LAST_REFERENCE: ISODate = { year: REFERENCE_YEAR, month: 12, day: 31 };

/**
 * NonISOMonthDayToISOReferenceDate: the date that stands for a day without a year. It is the last one with that month
 * and day from 1900 to 1972 or, for a few leap months, the first one until 2035.
 */
export function referenceDate(code: MonthCode, day: number, calendar: string, overflow: Overflow): ISODate {
  const years = systemOf(calendar);
  const lastYear = years.fromISO(LAST_REFERENCE).year;
  const isMovable = years.leapMonth?.replacement === 'same';
  let longest = isMovable ? 30 : 0;
  const inYear = (year: number): ISODate | undefined => {
    if (!isInYear(years, year, code)) return undefined;
    const month = positionOf(years, year, code, 'reject');
    const length = years.daysInMonth(year, month);
    longest = Math.max(longest, length);
    return day > length ? undefined : years.toISO({ year, month, day });
  };
  for (let year = lastYear; year > lastYear - 73; year--) {
    const date = inYear(year);
    if (date && compareISODate(date, LAST_REFERENCE) <= 0) return date;
  }
  for (let year = lastYear; isMovable && year <= 2035; year++) {
    const date = inYear(year);
    if (date) return date;
  }
  if (overflow === 'reject') throw new RangeError('That month never has so many days');
  if (day > longest) return referenceDate(code, longest, calendar, overflow);
  // Some leap months never have 30 days, and some never happen: the ones that they repeat stand for them.
  return referenceDate({ number: code.number, isLeap: false }, day, calendar, 'reject');
}

/** Adds years, which keep the month code, and then months. The day is left as is and may not exist in that month. */
function addYearsMonths(years: YearSystem, date: CalendarDay, moreYears: number, moreMonths: number,
  overflow: Overflow): CalendarDay {
  const year = date.year + moreYears;
  const position = moreYears === 0 ? date.month : positionOf(years, year, codeOf(years, date), overflow);
  const index = years.monthsBefore(year) + position - 1 + moreMonths;
  const newYear = years.yearOfMonth(index);
  return { year: newYear, month: index - years.monthsBefore(newYear) + 1, day: date.day };
}

/** CalendarDateAdd */
export function addToDate(date: ISODate, duration: DateDuration, calendar: string, overflow: Overflow): ISODate {
  const years = systemOf(calendar);
  const moved = addYearsMonths(years, years.fromISO(date), duration.years, duration.months, overflow);
  const result = addDays(years.toISO(regulate(years, moved, overflow)), duration.weeks * 7 + duration.days);
  if (!isWithinLimits(result)) throw new RangeError('Date is out of range');
  return result;
}

const compareDays = (a: CalendarDay, b: CalendarDay): number => a.year - b.year || a.month - b.month || a.day - b.day;

/** CalendarDateUntil */
export function dateUntil(one: ISODate, two: ISODate, calendar: string,
  largestUnit: 'year' | 'month' | 'week' | 'day'): DateDuration {
  const sign = -compareISODate(one, two);
  let moreYears = 0;
  let months = 0;
  let weeks = 0;
  let start = one;
  if (sign !== 0 && (largestUnit === 'year' || largestUnit === 'month')) {
    const years = systemOf(calendar);
    const from = years.fromISO(one);
    const to = years.fromISO(two);
    if (largestUnit === 'year' && from.year !== to.year) {
      moreYears = to.year - from.year;
      // A leap month that the year does not have is neither the one before nor, unless the day is also earlier, the next
      const a = codeOf(years, from);
      const b = codeOf(years, to);
      const byCode = a.number - b.number || Number(a.isLeap) - Number(b.isLeap) || from.day - to.day;
      const byPosition = compareDays(addYearsMonths(years, from, moreYears, 0, 'constrain'), to);
      if (byCode * sign > 0 || byPosition * sign > 0) moreYears -= sign;
    }
    const base = addYearsMonths(years, from, moreYears, 0, 'constrain');
    months = years.monthsBefore(to.year) + to.month - years.monthsBefore(base.year) - base.month;
    if (months !== 0 && (from.day - to.day) * sign > 0) months -= sign;
    start = years.toISO(regulate(years, addYearsMonths(years, base, 0, months, 'constrain'), 'constrain'));
  }
  let days = toEpochDays(two) - toEpochDays(start);
  if (largestUnit === 'week') {
    weeks = Math.trunc(days / 7) + 0;
    days = (days % 7) + 0;
  }
  return { years: moreYears, months, weeks, days };
}
