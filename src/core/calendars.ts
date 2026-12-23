/** The calendars and their eras. Dates are always stored as ISO 8601: a calendar only says how to read them. */
import { compareISODate, type ISODate } from './iso.js';
import {
  copticYears, hebrewYears, indianYears, islamicYears, isoYears, lunisolarYears, persianYears, ummAlQuraYears,
  type YearSystem,
} from './year-systems.js';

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
  readonly years: YearSystem;
  /** From the latest to the earliest */
  readonly eras?: readonly Era[];
}

const startOf = (year: number, month = 1, day = 1): ISODate => ({ year, month, day });

const GREGORIAN_ERAS: readonly Era[] = [
  { name: 'ce', alias: 'ad', start: startOf(1), origin: 0 },
  { name: 'bce', alias: 'bc', origin: 'backwards' },
];

const ISLAMIC_CIVIL_EPOCH = startOf(622, 7, 19);
const ISLAMIC_TABULAR_EPOCH = startOf(622, 7, 18);
const islamic = (epoch: ISODate, years = islamicYears(epoch)): Calendar => ({
  years,
  eras: [{ name: 'ah', start: epoch, origin: 0 }, { name: 'bh', origin: 'backwards' }],
});

const CALENDARS: ReadonlyMap<string, Calendar> = new Map<string, Calendar>([
  ['iso8601', { years: isoYears(0), hasWeekNumbers: true }],
  ['buddhist', { years: isoYears(543), eras: [{ name: 'be', origin: 0 }] }],
  ['chinese', { years: lunisolarYears('chinese') }],
  ['coptic', { years: copticYears(0), eras: [{ name: 'am', origin: 0 }] }],
  ['dangi', { years: lunisolarYears('dangi') }],
  ['ethioaa', { years: copticYears(5776), eras: [{ name: 'aa', origin: 0 }] }],
  ['ethiopic', {
    years: copticYears(276),
    eras: [{ name: 'am', start: startOf(8, 8, 27), origin: 0 }, { name: 'aa', origin: -5500 }],
  }],
  ['gregory', { years: isoYears(0), eras: GREGORIAN_ERAS }],
  ['hebrew', { years: hebrewYears, eras: [{ name: 'am', origin: 0 }] }],
  ['indian', { years: indianYears, eras: [{ name: 'shaka', origin: 0 }] }],
  ['islamic-civil', islamic(ISLAMIC_CIVIL_EPOCH)],
  ['islamic-tbla', islamic(ISLAMIC_TABULAR_EPOCH)],
  ['islamic-umalqura', islamic(ISLAMIC_CIVIL_EPOCH, ummAlQuraYears(islamicYears(ISLAMIC_CIVIL_EPOCH)))],
  ['japanese', {
    years: isoYears(0),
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
  ['persian', { years: persianYears, eras: [{ name: 'ap', origin: 0 }] }],
  ['roc', {
    years: isoYears(-1911),
    eras: [{ name: 'roc', start: startOf(1912), origin: 0 }, { name: 'broc', origin: 'backwards' }],
  }],
]);

const ALIASES: ReadonlyMap<string, string> = new Map([
  ['ethiopic-amete-alem', 'ethioaa'],
  ['islamicc', 'islamic-civil'],
]);

/** CanonicalizeCalendar */
export function canonicalizeCalendar(id: string): string {
  const lower = id.replace(/[A-Z]/g, (c) => c.toLowerCase());
  const canonical = ALIASES.get(lower) ?? lower;
  if (!CALENDARS.has(canonical)) throw new RangeError(`Unsupported calendar: ${id}`);
  return canonical;
}

/** The calendar of an identifier that has already been through canonicalizeCalendar() */
export const getCalendar = (id: string): Calendar => CALENDARS.get(id)!;

/** The era of a date and its year in it, if the calendar has eras */
export function eraOf(date: ISODate, calendar: string): { era: string; eraYear: number } | undefined {
  const era = getCalendar(calendar).eras?.find(({ start }) => !start || compareISODate(start, date) <= 0);
  if (!era) return undefined;
  const { year } = getCalendar(calendar).years.fromISO(date);
  return { era: era.name, eraYear: era.origin === 'backwards' ? 1 - year : year - era.origin };
}

/** The year of the calendar. Years outside of the era are fine: Heisei 40 is 2028. */
export function yearFromEra(name: string, eraYear: number, calendar: string): number {
  const era = getCalendar(calendar).eras?.find((candidate) => candidate.name === name || candidate.alias === name);
  if (!era) throw new RangeError(`Invalid era for ${calendar}: ${name}`);
  return era.origin === 'backwards' ? 1 - eraYear : era.origin + eraYear;
}
