/**
 * How each family of calendars divides time in years and months. Only what differs between them is here: the
 * arithmetic, in calendar-math.ts, is the same for all.
 */
import { daysInMonth, fromEpochDays, isLeapYear, toEpochDays, type ISODate } from './iso.js';
import { CHINESE, DANGI, UMALQURA } from './lunar-data.js';

/** A date in the terms of its calendar. The month is its position in the year. */
export interface CalendarDay {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** A month that some years have twice. The leap one is the second. */
export interface LeapMonth {
  /** The number that a year repeats, or 0 */
  readonly inYear: (year: number) => number;
  /** Whether a number can be repeated in any year */
  readonly isPossible: (number: number) => boolean;
  /** What takes its place in the years without it: the month with its number, or the next one */
  readonly replacement: 'same' | 'next';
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
  readonly leapMonth?: LeapMonth;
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
  leapMonth: { inYear: (year) => (isHebrewLeap(year) ? 5 : 0), isPossible: (number) => number === 5, replacement: 'next' },
};

interface TableYear {
  /** Days from 1970 to its first day */
  readonly start: number;
  /** Months from the start of the table */
  readonly monthsBefore: number;
  /** Days before each month, and the length of the year at the end */
  readonly months: readonly number[];
  /** Position of the leap month, or 0 */
  readonly leapMonth: number;
}

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Reads a table of lunar-data.ts the first time that it is needed. */
function lazyTable(text: string, digits: number, firstYear: number, start: number): (year: number) => TableYear | undefined {
  const count = text.length / digits;
  let table: TableYear[] | undefined;
  const decode = () => {
    const result: TableYear[] = [];
    let next = start;
    let monthsBefore = 0;
    for (let i = 0; i < text.length; i += digits) {
      let bits = 0;
      for (let j = 0; j < digits; j++) bits = bits * 64 + DIGITS.indexOf(text[i + j]!);
      const leapMonth = bits >> 13;
      const months = [0];
      for (let m = 0; m < (leapMonth ? 13 : 12); m++) months.push(months[m]! + 29 + ((bits >> m) & 1));
      result.push({ start: next, monthsBefore, months, leapMonth });
      monthsBefore += months.length - 1;
      next += months[months.length - 1]!;
    }
    return result;
  };
  return (year) => (year < firstYear || year >= firstYear + count ? undefined : (table ??= decode())[year - firstYear]);
}

/** The calendar of Saudi Arabia: a table for 1300 to 1600, and the civil Islamic calendar in the other years */
export function ummAlQuraYears(civil: YearSystem): YearSystem {
  const table = lazyTable(UMALQURA, 2, 1300, daysOf(1882, 11, 12));
  const daysIn = (year: number, month: number) => {
    const months = table(year)?.months;
    return months ? months[month]! - months[month - 1]! : civil.daysInMonth(year, month);
  };
  return fromRules({
    yearStart: (year) => table(year)?.start ?? toEpochDays(civil.toISO({ year, month: 1, day: 1 })),
    averageDays: 354 + 11 / 30,
    daysInMonth: daysIn,
    isLeapYear: (year) => {
      const months = table(year)?.months;
      return months ? months[12] === 355 : civil.isLeapYear(year);
    },
  });
}

/** From one new moon to the next: whole milliseconds, as in V8, to get the same dates */
const MONTH_DAYS = 2551442876 / 86400000;
/** The sun goes through twelve terms in a year. Each month is named after the one that begins in it. */
const TERM_DAYS = 365.2425 / 12;
// In days from 1970, in UTC
const NEW_MOON = daysOf(2000, 1, 6) + (18 * 60 + 14) / 1440;
const WINTER_SOLSTICE = daysOf(1999, 12, 22) + (7 * 60 + 44) / 1440;
/** Local time of Beijing before time zones, in days */
const BEIJING = 27940 / 86400;

/**
 * Chinese and Korean years: lunar months, where one without a solar term is a leap month. They are astronomical, so
 * there is a table for 1900 to 2102. The other years take the average motion of the sun and the moon. As the
 * standard asks for tables until 2100 and 2050 at least, and leaves the rest open, both do what V8 does.
 */
export function lunisolarYears(calendar: 'chinese' | 'dangi'): YearSystem {
  const table = calendar === 'chinese'
    ? lazyTable(CHINESE, 3, 1900, daysOf(1900, 1, 31))
    : lazyTable(DANGI, 3, 1900, daysOf(1900, 1, 31));
  const standardTime = (calendar === 'chinese' ? 8 : 9) / 24;
  const localTime = (year: number) => (year < 1900 ? BEIJING : standardTime);
  /** First day of a month, counted from January 2000 */
  const monthStart = (index: number, year: number) => Math.floor(NEW_MOON + localTime(year) + index * MONTH_DAYS);
  const termStart = (index: number, year: number) => Math.floor(WINTER_SOLSTICE + localTime(year) + index * TERM_DAYS);

  /** A year starts with the month that has the second term after the solstice. */
  const averageMonthsBefore = (year: number): number => {
    const term = termStart(12 * (year - 2000) + 2, year);
    let index = Math.ceil((term - NEW_MOON) / MONTH_DAYS) + 1;
    while (monthStart(index, year) > term) index--;
    return index;
  };
  const monthsBefore = (year: number): number => {
    const known = table(year);
    return known ? averageMonthsBefore(1900) + known.monthsBefore : averageMonthsBefore(year);
  };
  const yearStart = (year: number): number => table(year)?.start ?? monthStart(monthsBefore(year), year);

  /** Position of the leap month in the year, or 0 */
  const leapPosition = (year: number): number => {
    const known = table(year);
    if (known) return known.leapMonth;
    const first = monthsBefore(year);
    if (monthsBefore(year + 1) - first === 12) return 0;
    const solstice = 12 * (year - 2000);
    for (let month = 2; month <= 13; month++) {
      // Without a leap month so far, the month would have the term of its number
      if (termStart(solstice + month + 1, year) >= monthStart(first + month, year)) return month;
    }
    throw new Error('temporalito: unreachable, a year of 13 months has one without a solar term');
  };
  const daysIn = (year: number, month: number): number => {
    const months = table(year)?.months;
    if (months) return months[month]! - months[month - 1]!;
    const first = monthsBefore(year);
    return monthStart(first + month, year) - monthStart(first + month - 1, year);
  };
  return {
    ...fromRules({
      yearStart,
      averageDays: 365.2425,
      daysInMonth: daysIn,
      isLeapYear: (year) => leapPosition(year) !== 0,
    }),
    monthsBefore,
    yearOfMonth: (index) => findYear(index, monthsBefore, 2000 + (index * MONTH_DAYS) / 365.2425),
    leapMonth: {
      inYear: (year) => Math.max(leapPosition(year) - 1, 0),
      isPossible: (number) => number <= 12,
      replacement: 'same',
    },
  };
}
