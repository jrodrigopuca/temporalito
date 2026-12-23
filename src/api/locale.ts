/**
 * toLocaleString() of every class except Duration, through Intl.DateTimeFormat. Engines without native Temporal
 * cannot format our objects, so we pass them a number and the options that the spec would have chosen.
 */
import { toEpochNs, type ISODateTime } from '../core/datetime.js';
import { floorDivide } from '../core/rounding.js';
import { NS_PER } from '../core/units.js';

const DATE = ['weekday', 'year', 'month', 'day'] as const;
const TIME = ['dayPeriod', 'hour', 'minute', 'second', 'fractionalSecondDigits'] as const;

interface Kind {
  /** The options that this kind can show. If none is given, it shows `defaults`. */
  readonly shows: readonly string[];
  readonly defaults: readonly string[];
}
const KINDS = {
  date: { shows: DATE, defaults: ['year', 'month', 'day'] },
  yearMonth: { shows: ['year', 'month'], defaults: ['year', 'month'] },
  monthDay: { shows: ['month', 'day'], defaults: ['month', 'day'] },
  time: { shows: TIME, defaults: ['hour', 'minute', 'second'] },
  dateTime: { shows: [...DATE, ...TIME], defaults: ['year', 'month', 'day', 'hour', 'minute', 'second'] },
} satisfies Record<string, Kind>;

/** All the options of Intl.DateTimeFormat, in the order in which it reads them */
const OPTIONS = [
  'localeMatcher', 'calendar', 'numberingSystem', 'hour12', 'hourCycle', 'timeZone', 'weekday', 'era', 'year', 'month',
  'day', 'dayPeriod', 'hour', 'minute', 'second', 'fractionalSecondDigits', 'timeZoneName', 'formatMatcher',
  'dateStyle', 'timeStyle',
];
type Options = Record<string, unknown>;

/** Reads each option once, since getters could notice a second time. */
function copyOptions(options: unknown): Options {
  if (options === null) throw new TypeError('Options must be an object');
  const source = Object(options ?? {}) as Options;
  const copy: Options = {};
  for (let i = 0; i < OPTIONS.length; i++) {
    const name = OPTIONS[i]!;
    const value = source[name];
    if (value !== undefined) copy[name] = value;
  }
  return copy;
}

/** AdjustDateTimeStyleFormat, for the styles that have more than these kinds can show */
const STYLES: Readonly<Record<'yearMonth' | 'monthDay', Readonly<Record<string, Options>>>> = {
  yearMonth: {
    full: { year: 'numeric', month: 'long' },
    long: { year: 'numeric', month: 'long' },
    medium: { year: 'numeric', month: 'short' },
    short: { year: '2-digit', month: 'numeric' },
  },
  monthDay: {
    full: { month: 'long', day: 'numeric' },
    long: { month: 'long', day: 'numeric' },
    medium: { month: 'short', day: 'numeric' },
    short: { month: 'numeric', day: 'numeric' },
  },
};

const hasAny = (options: Options, names: readonly string[]): boolean =>
  names.some((name) => options[name] !== undefined);

function setNumeric(options: Options, names: readonly string[]): void {
  names.forEach((name) => { options[name] = 'numeric'; });
}

const format = (epochNs: bigint, locales: unknown, options: Options): string =>
  new Intl.DateTimeFormat(locales as string, options as Intl.DateTimeFormatOptions)
    .format(Number(floorDivide(epochNs, NS_PER.millisecond)));

/** The time to give to dates */
export const NOON = 12n * NS_PER.hour;

function checkCalendar(formatter: Intl.DateTimeFormat, calendar: string, isConvertible: boolean): void {
  const shown = formatter.resolvedOptions().calendar;
  if (calendar === shown || (isConvertible && calendar === 'iso8601')) return;
  throw new RangeError(`Cannot show in the ${shown} calendar what is in the ${calendar} calendar`);
}

/** For the plain classes */
export function formatPlain(kind: keyof typeof KINDS, value: ISODateTime, calendar: string, locales: unknown,
  options: unknown): string {
  const given = copyOptions(options);
  const isTime = kind === 'time';
  const { shows, defaults }: Kind = KINDS[kind];

  // Validates all the options, also those that will not be used
  const base = new Intl.DateTimeFormat(locales as string, given as Intl.DateTimeFormatOptions);
  if (given['timeStyle'] !== undefined && !isTime && kind !== 'dateTime') throw new TypeError('A date has no timeStyle');
  if (given['dateStyle'] !== undefined && isTime) throw new TypeError('A time has no dateStyle');
  // Only a full ISO date can be converted to another calendar
  checkCalendar(base, calendar, kind !== 'yearMonth' && kind !== 'monthDay');

  const final: Options = { ...given, timeZone: 'UTC' };
  delete final['timeZoneName'];
  const { dateStyle, timeStyle } = given;
  if (dateStyle !== undefined || timeStyle !== undefined) {
    if (kind === 'yearMonth' || kind === 'monthDay') {
      delete final['dateStyle'];
      Object.assign(final, STYLES[kind][`${dateStyle as string}`]);
      // Some languages show the whole year even in their short style
      if (final['year'] && base.formatToParts(0).some(({ type, value }) => type === 'year' && value.length > 2)) {
        final['year'] = 'numeric';
      }
    } else if (timeStyle !== undefined && /^(?:full|long)$/.test(`${timeStyle as string}`)) {
      final['timeStyle'] = 'medium'; // the same without the time zone
    }
  } else {
    if (!hasAny(given, shows)) {
      if (hasAny(given, KINDS.dateTime.shows)) throw new TypeError('None of those options applies to this type');
      setNumeric(final, defaults);
    }
    KINDS.dateTime.shows.forEach((name) => { if (!shows.includes(name)) delete final[name]; });
    if (isTime || kind === 'monthDay') delete final['era'];
  }
  return format(toEpochNs(value), locales, final);
}

/** For Instant, and for ZonedDateTime if it comes with a time zone */
export function formatExact(epochNs: bigint, zone: string | undefined, calendar: string, locales: unknown,
  options: unknown): string {
  const final = copyOptions(options);
  if (zone !== undefined) {
    if (final['timeZone'] !== undefined) throw new TypeError('The time zone is the one of the Temporal.ZonedDateTime');
    final['timeZone'] = zone;
  }
  const { shows, defaults } = KINDS.dateTime;
  if (final['dateStyle'] === undefined && final['timeStyle'] === undefined && !hasAny(final, shows)) {
    setNumeric(final, defaults);
    if (zone !== undefined) final['timeZoneName'] ??= 'short';
  }
  if (calendar !== 'iso8601') {
    checkCalendar(new Intl.DateTimeFormat(locales as string, final as Intl.DateTimeFormatOptions), calendar, true);
  }
  return format(epochNs, locales, final);
}
