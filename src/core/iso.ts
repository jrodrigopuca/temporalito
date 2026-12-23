/** Pure proleptic-Gregorian (ISO 8601) arithmetic. Knows nothing about the API layer. */

export interface ISODate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

export type Overflow = 'constrain' | 'reject';

export function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

export function isValidISODate({ year, month, day }: ISODate): boolean {
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

export function compareISODate(a: ISODate, b: ISODate): -1 | 0 | 1 {
  const diff = a.year - b.year || a.month - b.month || a.day - b.day;
  return diff < 0 ? -1 : diff > 0 ? 1 : 0;
}

const MIN_DATE: ISODate = { year: -271821, month: 4, day: 19 };
const MAX_DATE: ISODate = { year: 275760, month: 9, day: 13 };

/** ISODateWithinLimits */
export function isWithinLimits(date: ISODate): boolean {
  return compareISODate(date, MIN_DATE) >= 0 && compareISODate(date, MAX_DATE) <= 0;
}

/** ISOYearMonthWithinLimits: the months that have any day within limits */
export function isYearMonthWithinLimits({ year, month }: ISODate): boolean {
  return compareISODate({ year, month, day: 1 }, MAX_DATE) <= 0 &&
    compareISODate({ year, month, day: 31 }, MIN_DATE) >= 0;
}

/** RegulateISODate. Expects positive month and day. */
export function regulateISODate(date: ISODate, overflow: Overflow): ISODate {
  if (overflow === 'reject') {
    if (!isValidISODate(date)) throw new RangeError('Date is out of range');
    return date;
  }
  const month = Math.min(date.month, 12);
  return { year: date.year, month, day: Math.min(date.day, daysInMonth(date.year, month)) };
}

export function dayOfYear({ year, month, day }: ISODate): number {
  let total = day;
  for (let m = 1; m < month; m++) total += daysInMonth(year, m);
  return total;
}

/** Days since 1970-01-01. */
export function toEpochDays(date: ISODate): number {
  const y = date.year - 1;
  const leapDays = Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400);
  return y * 365 + leapDays + dayOfYear(date) - 719163;
}

/** Monday = 1 ... Sunday = 7 */
export function dayOfWeek(date: ISODate): number {
  // 1970-01-01 was a Thursday
  return ((((toEpochDays(date) + 3) % 7) + 7) % 7) + 1;
}

function weeksInISOYear(year: number): number {
  const jan1 = dayOfWeek({ year, month: 1, day: 1 });
  return jan1 === 4 || (jan1 === 3 && isLeapYear(year)) ? 53 : 52;
}

export function weekOfYear(date: ISODate): { week: number; year: number } {
  const week = Math.floor((dayOfYear(date) - dayOfWeek(date) + 10) / 7);
  if (week < 1) return { week: weeksInISOYear(date.year - 1), year: date.year - 1 };
  if (week > weeksInISOYear(date.year)) return { week: 1, year: date.year + 1 };
  return { week, year: date.year };
}

export function formatISODate({ year, month, day }: ISODate): string {
  const y =
    year < 0 || year > 9999
      ? (year < 0 ? '-' : '+') + String(Math.abs(year)).padStart(6, '0')
      : String(year).padStart(4, '0');
  return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Inverse of toEpochDays. */
export function fromEpochDays(epochDays: number): ISODate {
  // Count from 0000-03-01, so that leap days fall at the end of each year.
  const z = epochDays + 719468;
  const era = Math.floor(z / 146097);
  const dayOfEra = z - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra - Math.floor(dayOfEra / 1460) + Math.floor(dayOfEra / 36524) - Math.floor(dayOfEra / 146096)) / 365,
  );
  const dayOfMarchYear = dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const shifted = Math.floor((5 * dayOfMarchYear + 2) / 153);
  const month = shifted < 10 ? shifted + 3 : shifted - 9;
  return {
    year: yearOfEra + era * 400 + (month <= 2 ? 1 : 0),
    month,
    day: dayOfMarchYear - Math.floor((153 * shifted + 2) / 5) + 1,
  };
}

export function addDays(date: ISODate, days: number): ISODate {
  return fromEpochDays(toEpochDays(date) + days);
}

export interface DateDuration {
  readonly years: number;
  readonly months: number;
  readonly weeks: number;
  readonly days: number;
}

/** Year and month after carrying; the day is left as is and may not exist in that month. */
function addYearsMonths(date: ISODate, years: number, months: number): ISODate {
  const monthIndex = date.month - 1 + months;
  return {
    year: date.year + years + Math.floor(monthIndex / 12),
    month: (((monthIndex % 12) + 12) % 12) + 1,
    day: date.day,
  };
}

/** CalendarDateAdd for the ISO calendar */
export function addToDate(date: ISODate, duration: DateDuration, overflow: Overflow): ISODate {
  const base = regulateISODate(addYearsMonths(date, duration.years, duration.months), overflow);
  const result = addDays(base, duration.weeks * 7 + duration.days);
  if (!isWithinLimits(result)) throw new RangeError('Date is out of range');
  return result;
}

/** CalendarDateUntil for the ISO calendar */
export function dateUntil(one: ISODate, two: ISODate, largestUnit: 'year' | 'month' | 'week' | 'day'): DateDuration {
  const sign = -compareISODate(one, two);
  let years = 0;
  let months = 0;
  let weeks = 0;
  if (sign !== 0 && (largestUnit === 'year' || largestUnit === 'month')) {
    const surpasses = (y: number, m: number) => compareISODate(addYearsMonths(one, y, m), two) * sign > 0;
    years = two.year - one.year;
    if (years !== 0 && surpasses(years, 0)) years -= sign;
    while (!surpasses(years, months + sign)) months += sign;
    if (largestUnit === 'month') {
      months += years * 12;
      years = 0;
    }
  }
  const start = regulateISODate(addYearsMonths(one, years, months), 'constrain');
  let days = toEpochDays(two) - toEpochDays(start);
  if (largestUnit === 'week') {
    weeks = Math.trunc(days / 7) + 0;
    days = (days % 7) + 0;
  }
  return { years, months, weeks, days };
}
