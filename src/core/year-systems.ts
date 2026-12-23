/**
 * How each family of calendars divides time in years and months. Only what differs between them is here: the
 * arithmetic, in calendar-math.ts, is the same for all.
 */
import { daysInMonth, fromEpochDays, isLeapYear, toEpochDays, type ISODate } from './iso.js';

/** A date in the terms of its calendar. The month is its position in the year. */
export interface CalendarDay {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

export interface YearSystem {
  readonly fromISO: (date: ISODate) => CalendarDay;
  /** Expects a day that exists. Throws a RangeError for years too far away. */
  readonly toISO: (date: CalendarDay) => ISODate;
  readonly daysInMonth: (year: number, month: number) => number;
  readonly isLeapYear: (year: number) => boolean;
  /** Counts months from a fixed point to the start of a year, so that months can be added across years. */
  readonly monthsBefore: (year: number) => number;
  /** The year of a month counted from that same point */
  readonly yearOfMonth: (index: number) => number;
  /** The highest number in the month codes */
  readonly lastMonthCode: number;
  /** For calendars with leap months: the month whose number they repeat. In leap years it comes right after it. */
  readonly leapMonthCode?: number;
}

/** The months of ISO 8601, with other numbers for the years */
export const isoYears = (offset: number): YearSystem => ({
  fromISO: ({ year, month, day }) => ({ year: year + offset, month, day }),
  toISO: ({ year, month, day }) => ({ year: year - offset, month, day }),
  daysInMonth: (year, month) => daysInMonth(year - offset, month),
  isLeapYear: (year) => isLeapYear(year - offset),
  monthsBefore: (year) => year * 12,
  yearOfMonth: (index) => Math.floor(index / 12),
  lastMonthCode: 12,
});

/** The last year that starts at or before a value, from an estimate that is off by a few years at most */
function findYear(value: number, startOf: (year: number) => number, estimate: number): number {
  let year = Math.floor(estimate);
  while (startOf(year) > value) year--;
  while (startOf(year + 1) <= value) year++;
  return year;
}

interface Rules {
  /** Days from 1970-01-01 to the first day of the year */
  readonly yearStart: (year: number) => number;
  readonly averageDays: number;
  readonly daysInMonth: (year: number, month: number) => number;
  readonly isLeapYear: (year: number) => boolean;
  /** 12 by default */
  readonly months?: number;
}

/** A calendar that is not based on ISO, from its rules */
function fromRules({ yearStart, averageDays, months = 12, ...rules }: Rules): YearSystem {
  const origin = yearStart(0);
  return {
    ...rules,
    fromISO: (date) => {
      const days = toEpochDays(date);
      const year = findYear(days, yearStart, (days - origin) / averageDays);
      let day = days - yearStart(year) + 1;
      let month = 1;
      for (let length = rules.daysInMonth(year, 1); day > length; length = rules.daysInMonth(year, ++month)) day -= length;
      return { year, month, day };
    },
    toISO: ({ year, month, day }) => {
      if (Math.abs(year) > 300_000) throw new RangeError('Date is out of range');
      let days = yearStart(year) + day - 1;
      for (let m = 1; m < month; m++) days += rules.daysInMonth(year, m);
      return fromEpochDays(days);
    },
    monthsBefore: (year) => year * months,
    yearOfMonth: (index) => Math.floor(index / months),
    lastMonthCode: months,
  };
}

const daysOf = (year: number, month: number, day: number): number => toEpochDays({ year, month, day });
const modulo = (a: number, b: number): number => ((a % b) + b) % b;

/** Twelve months of 30 days, and one with the 5 or 6 left. For Coptic years, plus an offset for the Ethiopian ones. */
export function copticYears(offset: number): YearSystem {
  const epoch = daysOf(284, 8, 29);
  const isLeap = (year: number) => modulo(year - offset, 4) === 3;
  return fromRules({
    yearStart: (year) => epoch + 365 * (year - offset - 1) + Math.floor((year - offset) / 4),
    averageDays: 365.25,
    months: 13,
    daysInMonth: (year, month) => (month < 13 ? 30 : isLeap(year) ? 6 : 5),
    isLeapYear: isLeap,
  });
}

/** Its leap years are those of ISO, and its first month starts on March 22, or 21 in leap years. */
export const indianYears: YearSystem = fromRules({
  yearStart: (year) => daysOf(year + 78, 3, isLeapYear(year + 78) ? 21 : 22),
  averageDays: 365.2425,
  daysInMonth: (year, month) => (month > 6 || (month === 1 && !isLeapYear(year + 78)) ? 30 : 31),
  isLeapYear: (year) => isLeapYear(year + 78),
});

/** Months of 30 and 29 days in turns, with 11 leap years in every 30 */
export function islamicYears(epoch: ISODate): YearSystem {
  const firstDay = toEpochDays(epoch);
  const isLeap = (year: number) => modulo(14 + 11 * year, 30) < 11;
  return fromRules({
    yearStart: (year) => firstDay + 354 * (year - 1) + Math.floor((3 + 11 * year) / 30),
    averageDays: 354 + 11 / 30,
    daysInMonth: (year, month) => (month % 2 === 1 || (month === 12 && isLeap(year)) ? 30 : 29),
    isLeapYear: isLeap,
  });
}

/**
 * Persian years start on the day of the spring equinox in Iran. A cycle of 33 years gives the official calendar, which
 * covers 1206 to 1498. Later it drifts: in these years the leap day comes a year after what the cycle says. They
 * are the ones that ICU uses, so that our fields agree with the texts of Intl.
 */
const PERSIAN_LATE_LEAPS: ReadonlySet<number> = new Set([
  1502, 1601, 1634, 1667, 1700, 1733, 1766, 1799, 1832, 1865, 1898, 1931, 1964, 1997, 2030, 2059, 2063, 2096, 2129,
  2158, 2162, 2191, 2195, 2224, 2228, 2257, 2261, 2290, 2294, 2323, 2327, 2356, 2360, 2389, 2393, 2422, 2426, 2455,
  2459, 2488, 2492, 2521, 2525, 2554, 2558, 2587, 2591, 2620, 2624, 2653, 2657, 2686, 2690, 2719, 2723, 2748, 2752,
  2756, 2781, 2785, 2789, 2818, 2822, 2847, 2851, 2855, 2880, 2884, 2888, 2913, 2917, 2921, 2946, 2950, 2954, 2979,
  2983, 2987,
]);
const PERSIAN_EPOCH = daysOf(622, 3, 21);

const isPersianLeap = (year: number): boolean =>
  PERSIAN_LATE_LEAPS.has(year - 1) || (modulo(25 * year + 11, 33) < 8 && !PERSIAN_LATE_LEAPS.has(year));

/** Six months of 31 days, five of 30 and one with the 29 or 30 left */
export const persianYears: YearSystem = fromRules({
  yearStart: (year) =>
    PERSIAN_EPOCH + 365 * (year - 1) + Math.floor((8 * year + 21) / 33) - (PERSIAN_LATE_LEAPS.has(year - 1) ? 1 : 0),
  averageDays: 365 + 8 / 33,
  daysInMonth: (year, month) => (month < 7 ? 31 : month < 12 || isPersianLeap(year) ? 30 : 29),
  isLeapYear: isPersianLeap,
});

/** Months from the epoch of the Hebrew calendar to a year: 235 in every 19 years */
const hebrewMonthsBefore = (year: number): number => Math.floor((235 * year - 234) / 19);

/** Days to the new moon that starts a year, which cannot be a Sunday, a Wednesday or a Friday */
function hebrewNewMoon(year: number): number {
  const months = hebrewMonthsBefore(year);
  // A month has 29 days and 13753 parts of the 25920 in a day.
  const days = 29 * months + Math.floor((12084 + 13753 * months) / 25920);
  return modulo(3 * (days + 1), 7) < 3 ? days + 1 : days;
}

const HEBREW_EPOCH = daysOf(-3760, 9, 7);

function hebrewYearStart(year: number): number {
  const start = hebrewNewMoon(year);
  // Years may not have 356 or 382 days
  const delay = hebrewNewMoon(year + 1) - start === 356 ? 2 : start - hebrewNewMoon(year - 1) === 382 ? 1 : 0;
  return HEBREW_EPOCH + start + delay;
}

const isHebrewLeap = (year: number): boolean => modulo(7 * year + 1, 19) < 7;

function hebrewDaysInMonth(year: number, month: number): number {
  // The second and third months take or give a day to fit the length of the year: 353 to 355, and 30 more in leap years
  if (month === 2 || month === 3) {
    const extra = (hebrewYearStart(year + 1) - hebrewYearStart(year)) % 10;
    return month === 2 ? (extra === 5 ? 30 : 29) : extra === 3 ? 29 : 30;
  }
  // The leap month is the sixth, and has 30 days
  if (isHebrewLeap(year) && month >= 6) return month === 6 || month % 2 === 0 ? 30 : 29;
  return month % 2 === 1 ? 30 : 29;
}

/** Lunar months, with one more in 7 of every 19 years to keep up with the sun */
export const hebrewYears: YearSystem = {
  ...fromRules({
    yearStart: hebrewYearStart,
    averageDays: 365.2468,
    daysInMonth: hebrewDaysInMonth,
    isLeapYear: isHebrewLeap,
  }),
  monthsBefore: hebrewMonthsBefore,
  yearOfMonth: (index) => findYear(index, hebrewMonthsBefore, (index * 19) / 235),
  leapMonthCode: 5,
};
