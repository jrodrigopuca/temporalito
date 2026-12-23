/**
 * What each calendar adds to ISO 8601. For now all have the months, days and leap years of ISO, so dates are stored
 * and computed as ISO and only the numbers and names of the years change.
 */
import { compareISODate, type ISODate } from './iso.js';

interface Era {
  readonly name: string;
  readonly alias?: string;
  /** Its first day. The last era of a list has none: it takes all the dates before the others. */
  readonly start?: ISODate;
  /** The year before its year 1, or 'backwards' for an era that counts back from year 0 */
  readonly origin: number | 'backwards';
}

interface Calendar {
  /** Only ISO 8601 numbers its weeks. */
  readonly hasWeekNumbers?: boolean;
  /** What to add to an ISO year */
  readonly yearOffset: number;
  /** From the latest to the earliest */
  readonly eras?: readonly Era[];
}

const startOf = (year: number, month = 1, day = 1): ISODate => ({ year, month, day });

const GREGORIAN_ERAS: readonly Era[] = [
  { name: 'ce', alias: 'ad', start: startOf(1), origin: 0 },
  { name: 'bce', alias: 'bc', origin: 'backwards' },
];

const CALENDARS: ReadonlyMap<string, Calendar> = new Map<string, Calendar>([
  ['iso8601', { yearOffset: 0, hasWeekNumbers: true }],
  ['buddhist', { yearOffset: 543, eras: [{ name: 'be', origin: 0 }] }],
  ['gregory', { yearOffset: 0, eras: GREGORIAN_ERAS }],
  ['japanese', {
    yearOffset: 0,
    eras: [
      { name: 'reiwa', start: startOf(2019, 5), origin: 2018 },
      { name: 'heisei', start: startOf(1989, 1, 8), origin: 1988 },
      { name: 'showa', start: startOf(1926, 12, 25), origin: 1925 },
      { name: 'taisho', start: startOf(1912, 7, 30), origin: 1911 },
      // It began in 1868, but until 1873 Japan had a lunisolar calendar.
      { name: 'meiji', start: startOf(1873), origin: 1867 },
      ...GREGORIAN_ERAS,
    ],
  }],
  ['roc', {
    yearOffset: -1911,
    eras: [{ name: 'roc', start: startOf(1912), origin: 0 }, { name: 'broc', origin: 'backwards' }],
  }],
]);

/** CanonicalizeCalendar */
export function canonicalizeCalendar(id: string): string {
  const lower = id.replace(/[A-Z]/g, (c) => c.toLowerCase());
  if (!CALENDARS.has(lower)) throw new RangeError(`Unsupported calendar: ${id}`);
  return lower;
}

/** The calendar of an identifier that has already been through canonicalizeCalendar() */
export const getCalendar = (id: string): Calendar => CALENDARS.get(id)!;

export const calendarYear = (date: ISODate, calendar: string): number => date.year + getCalendar(calendar).yearOffset;

/** The era of a date and its year in it, if the calendar has eras */
export function eraOf(date: ISODate, calendar: string): { era: string; eraYear: number } | undefined {
  const era = getCalendar(calendar).eras?.find(({ start }) => !start || compareISODate(start, date) <= 0);
  if (!era) return undefined;
  const year = calendarYear(date, calendar);
  return { era: era.name, eraYear: era.origin === 'backwards' ? 1 - year : year - era.origin };
}

/** The year of the calendar. Years outside of the era are fine: Heisei 40 is 2028. */
export function yearFromEra(name: string, eraYear: number, calendar: string): number {
  const era = getCalendar(calendar).eras?.find((candidate) => candidate.name === name || candidate.alias === name);
  if (!era) throw new RangeError(`Invalid era for ${calendar}: ${name}`);
  return era.origin === 'backwards' ? 1 - eraYear : era.origin + eraYear;
}
