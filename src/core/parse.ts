/** Parsing of the RFC 9557 / ISO 8601 strings accepted by Temporal. */
import { isValidISODate, type ISODate } from './iso.js';
import { abs } from './rounding.js';
import { formatTime, timeToNs, type TimeFields } from './time.js';

const YEAR = '(?:[+-]\\d{6}|\\d{4})';
const MONTH = '(?:0[1-9]|1[0-2])';
const DAY = '(?:0[1-9]|[12]\\d|3[01])';
const HOUR = '(?:[01]\\d|2[0-3])';
const MINUTE = '[0-5]\\d';
const SECOND = '(?:[0-5]\\d|60)';
const FRACTION = '(?:[.,]\\d{1,9})?';
const TIME = `${HOUR}(?::${MINUTE}(?::${SECOND}${FRACTION})?|${MINUTE}(?:${SECOND}${FRACTION})?)?`;
const OFFSET = `[+-]${HOUR}(?::${MINUTE}(?::${MINUTE}${FRACTION})?|${MINUTE}(?:${MINUTE}${FRACTION})?)?`;
const ZONE_NAME = '[A-Za-z._][A-Za-z._0-9+-]*(?:/[A-Za-z._][A-Za-z._0-9+-]*)*';
const ZONE_ID = `(?:${ZONE_NAME}|[+-]${HOUR}(?::?${MINUTE})?)`;
const SUFFIX = `(?:\\[!?(?<zone>${ZONE_ID})\\])?(?<annotations>(?:\\[!?[a-z_][a-z_0-9-]*=[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*\\])*)`;

const DATE_TIME = new RegExp(
  `^(?<year>${YEAR})(?:-(${MONTH})-(${DAY})|(${MONTH})(${DAY}))(?:[Tt ](?<time>${TIME})(?<offset>[Zz]|${OFFSET})?)?${SUFFIX}$`,
);
const YEAR_MONTH = new RegExp(`^(?<year>${YEAR})-?(${MONTH})${SUFFIX}$`);
const MONTH_DAY = new RegExp(`^(?:--)?(${MONTH})-?(${DAY})${SUFFIX}$`);
const TIME_ONLY = new RegExp(`^(?<designator>[Tt]?)(?<whole>(?<time>${TIME})(?<offset>${OFFSET})?)${SUFFIX}$`);
const WHOLE_OFFSET = new RegExp(`^${OFFSET}$`);
const WHOLE_ZONE_ID = new RegExp(`^${ZONE_ID}$`);
const CALENDAR_ID = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;

/** The parts that all the formats share. Those that a format lacks, or that are absent, are undefined. */
interface Groups {
  time?: string;
  offset?: string;
  zone?: string;
  annotations: string;
}
const groupsOf = (match: RegExpExecArray): Groups => match.groups as unknown as Groups;

/** Returns the calendar annotation, enforcing the critical-flag rules. */
function readCalendar(annotations: string): string | undefined {
  let calendar: string | undefined;
  let count = 0;
  let critical = false;
  for (const { 1: flag, 2: key, 3: value } of annotations.matchAll(/\[(!?)([^=]+)=([^\]]+)\]/g)) {
    if (key === 'u-ca') {
      count++;
      calendar ??= value;
      if (flag) critical = true;
    } else if (flag) {
      throw new RangeError(`Unknown critical annotation: ${key}`);
    }
  }
  if (count > 1 && critical) throw new RangeError('Conflicting calendar annotations');
  return calendar;
}

function readTime(text: string): TimeFields {
  const parts = text.replace(/:/g, '').split(/[.,]/);
  const whole = parts[0]!;
  const ns = (parts[1] ?? '').padEnd(9, '0');
  return {
    hour: Number(whole.slice(0, 2)),
    minute: Number(whole.slice(2, 4)),
    second: Math.min(Number(whole.slice(4, 6)), 59), // a leap second counts as the one before
    millisecond: Number(ns.slice(0, 3)),
    microsecond: Number(ns.slice(3, 6)),
    nanosecond: Number(ns.slice(6, 9)),
  };
}

export interface ParsedDateTime {
  date: ISODate;
  time: TimeFields | undefined;
  calendar: string | undefined;
  /** Whether the offset was "Z" */
  utc: boolean;
  /** Numeric offset */
  offset: string | undefined;
  /** Time zone annotation */
  zone: string | undefined;
}

export function parseDateTime(text: string): ParsedDateTime | undefined {
  const match = DATE_TIME.exec(text);
  if (!match || match[1] === '-000000') return undefined;
  const { time, offset, zone, annotations } = groupsOf(match);
  const utc = offset === 'Z' || offset === 'z';
  const date = {
    year: Number(match[1]),
    month: Number(match[2] ?? match[4]),
    day: Number(match[3] ?? match[5]),
  };
  if (!isValidISODate(date)) return undefined;
  return {
    date,
    time: time === undefined ? undefined : readTime(time),
    calendar: readCalendar(annotations),
    utc,
    offset: utc ? undefined : offset,
    zone,
  };
}

export const isZoneId = (text: string): boolean => WHOLE_ZONE_ID.test(text);

export function isOffsetString(text: string): boolean {
  return WHOLE_OFFSET.test(text);
}

function parsePlain(text: string, type: string): ParsedDateTime {
  const parsed = parseDateTime(text);
  // "Z" names an exact instant, not a wall-clock date or time, so plain types reject it.
  if (!parsed || parsed.utc) throw new RangeError(`Invalid Temporal.${type} string: ${text}`);
  return parsed;
}

export const parsePlainDate = (text: string): ParsedDateTime => parsePlain(text, 'PlainDate');
export const parsePlainDateTime = (text: string): ParsedDateTime => parsePlain(text, 'PlainDateTime');

function matchMonthDay(text: string): RegExpExecArray | undefined {
  const match = MONTH_DAY.exec(text);
  // 1972 is the spec's reference leap year
  if (!match || !isValidISODate({ year: 1972, month: Number(match[1]), day: Number(match[2]) })) return undefined;
  return match;
}

export function parsePlainTime(text: string): TimeFields {
  const match = TIME_ONLY.exec(text);
  if (match) {
    const { designator, whole, time, annotations } = match.groups as Record<string, string>;
    readCalendar(annotations!);
    // Without a "T", strings such as 1214 or 2021-12 could also be a month-day or a year-month.
    if (designator || (!matchMonthDay(whole!) && !YEAR_MONTH.test(whole!))) return readTime(time!);
  }
  const { time } = parsePlain(text, 'PlainTime');
  if (!time) throw new RangeError(`Invalid Temporal.PlainTime string: ${text}`);
  return time;
}

/** Without the complete date, only ISO 8601 makes sense. */
function readPartialCalendar(annotations: string): string | undefined {
  const calendar = readCalendar(annotations);
  if (calendar !== undefined && !/^iso8601$/i.test(calendar)) {
    throw new RangeError(`The ${calendar} calendar needs a complete date, such as 2024-07-01[u-ca=${calendar}]`);
  }
  return calendar;
}

/** Also takes a complete date, whose day only matters to convert it to another calendar. */
export function parsePlainYearMonth(text: string): { date: ISODate; calendar: string | undefined } {
  const match = YEAR_MONTH.exec(text);
  if (match && match[1] !== '-000000') {
    const date = { year: Number(match[1]), month: Number(match[2]), day: 1 };
    return { date, calendar: readPartialCalendar(groupsOf(match).annotations) };
  }
  const { date, calendar } = parsePlain(text, 'PlainYearMonth');
  return { date, calendar };
}

/** Also takes a complete date, whose year only has to be within limits. */
export function parsePlainMonthDay(
  text: string,
): { year?: number; month: number; day: number; calendar: string | undefined } {
  const match = matchMonthDay(text);
  if (match) return { month: Number(match[1]), day: Number(match[2]), calendar: readPartialCalendar(groupsOf(match).annotations) };
  const { date, calendar } = parsePlain(text, 'PlainMonthDay');
  return { ...date, calendar };
}

/** The formats without a complete date: year-month, month-day and time */
function matchPartial(text: string): Groups | undefined {
  const yearMonth = YEAR_MONTH.exec(text);
  const match = (yearMonth?.[1] === '-000000' ? null : yearMonth) ?? matchMonthDay(text) ?? TIME_ONLY.exec(text);
  return match ? groupsOf(match) : undefined;
}

/** ParseTemporalCalendarString: a bare identifier or any Temporal string. */
export function parseCalendarString(text: string): string {
  const parsed = parseDateTime(text);
  if (parsed) return parsed.calendar ?? 'iso8601';

  const other = matchPartial(text);
  if (other) return readCalendar(other.annotations) ?? 'iso8601';

  if (CALENDAR_ID.test(text)) return text;
  throw new RangeError(`Invalid calendar: ${text}`);
}

export function parseInstant(text: string): ParsedDateTime & { time: TimeFields } {
  const parsed = parseDateTime(text);
  if (!parsed?.time || (!parsed.utc && parsed.offset === undefined)) {
    throw new RangeError(`Invalid Temporal.Instant string, which needs a date, a time and an offset or Z: ${text}`);
  }
  return parsed as ParsedDateTime & { time: TimeFields };
}

/** ParseDateTimeUTCOffset, in nanoseconds */
export function parseOffset(text: string): bigint {
  const ns = timeToNs(readTime(text.slice(1)));
  return text[0] === '-' ? -ns : ns;
}

/** Shows seconds only when there are any. */
export function formatOffset(ns: bigint): string {
  const size = abs(ns);
  return (ns < 0n ? '-' : '+') + formatTime(size, size % 60_000_000_000n === 0n ? 'minute' : 'auto');
}

/** ParseTemporalTimeZoneString: a bare identifier or any Temporal string. Offsets come out as "+01:00". */
export function parseTimeZoneString(text: string): string {
  let zone: string | undefined;
  if (WHOLE_ZONE_ID.test(text)) {
    zone = text;
  } else {
    const parsed = parseDateTime(text);
    const partial = parsed ? undefined : matchPartial(text);
    if (partial) readCalendar(partial.annotations);
    const found = parsed ?? partial;
    zone = found?.zone ?? (parsed?.utc ? 'UTC' : found?.offset);
  }
  if (zone === undefined) throw new RangeError(`Invalid time zone: ${text}`);
  if (zone[0] !== '+' && zone[0] !== '-') return zone;
  if (!WHOLE_ZONE_ID.test(zone)) throw new RangeError(`Time zone offsets cannot have seconds: ${zone}`);
  return formatOffset(parseOffset(zone));
}
