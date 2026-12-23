/** Parsing of the RFC 9557 / ISO 8601 strings accepted by Temporal. */
import { isValidISODate, type ISODate } from './iso.js';
import type { TimeFields } from './time.js';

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
const ZONE = `(?:\\[!?(?:${ZONE_NAME}|[+-]${HOUR}(?::?${MINUTE})?)\\])?`;
const ANNOTATIONS = '((?:\\[!?[a-z_][a-z_0-9-]*=[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*\\])*)';

const DATE_TIME = new RegExp(
  `^(${YEAR})(?:-(${MONTH})-(${DAY})|(${MONTH})(${DAY}))(?:[Tt ](${TIME})([Zz]|${OFFSET})?)?(${ZONE})${ANNOTATIONS}$`,
);
const YEAR_MONTH = new RegExp(`^(${YEAR})-?${MONTH}${ZONE}${ANNOTATIONS}$`);
const MONTH_DAY = new RegExp(`^(?:--)?(${MONTH})-?(${DAY})${ZONE}${ANNOTATIONS}$`);
const TIME_ONLY = new RegExp(`^([Tt]?)((${TIME})(?:${OFFSET})?)${ZONE}${ANNOTATIONS}$`);
const WHOLE_OFFSET = new RegExp(`^${OFFSET}$`);
const CALENDAR_ID = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;

/** Returns the calendar annotation, enforcing the critical-flag rules. */
function readCalendar(annotations: string): string | undefined {
  let calendar: string | undefined;
  let count = 0;
  let critical = false;
  for (const [, flag, key, value] of annotations.matchAll(/\[(!?)([^=]+)=([^\]]+)\]/g)) {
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
  const [whole, fraction = ''] = text.replace(/:/g, '').split(/[.,]/) as [string, string?];
  const ns = fraction.padEnd(9, '0');
  return {
    hour: Number(whole.slice(0, 2)),
    minute: Number(whole.slice(2, 4)),
    second: Math.min(Number(whole.slice(4, 6)), 59), // a leap second counts as the one before
    millisecond: Number(ns.slice(0, 3)),
    microsecond: Number(ns.slice(3, 6)),
    nanosecond: Number(ns.slice(6, 9)),
  };
}

interface ParsedDateTime {
  date: ISODate;
  time: TimeFields | undefined;
  calendar: string | undefined;
  /** Whether the offset was "Z" */
  utc: boolean;
  hasZone: boolean;
}

export function parseDateTime(text: string): ParsedDateTime | undefined {
  const match = DATE_TIME.exec(text);
  if (!match || match[1] === '-000000') return undefined;
  const date = {
    year: Number(match[1]),
    month: Number(match[2] ?? match[4]),
    day: Number(match[3] ?? match[5]),
  };
  if (!isValidISODate(date)) return undefined;
  return {
    date,
    time: match[6] === undefined ? undefined : readTime(match[6]),
    calendar: readCalendar(match[9]!),
    utc: match[7] === 'Z' || match[7] === 'z',
    hasZone: match[8] !== '',
  };
}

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
    const [, designator, timeAndOffset, time, annotations] = match as unknown as [string, string, string, string, string];
    readCalendar(annotations);
    // Without a "T", strings such as 1214 or 2021-12 could also be a month-day or a year-month.
    if (designator || (!matchMonthDay(timeAndOffset) && !YEAR_MONTH.test(timeAndOffset))) return readTime(time);
  }
  const { time } = parsePlain(text, 'PlainTime');
  if (!time) throw new RangeError(`Invalid Temporal.PlainTime string: ${text}`);
  return time;
}

/** ParseTemporalCalendarString: a bare identifier or any Temporal string. */
export function parseCalendarString(text: string): string {
  const parsed = parseDateTime(text);
  if (parsed) return parsed.calendar ?? 'iso8601';

  const yearMonth = YEAR_MONTH.exec(text);
  if (yearMonth && yearMonth[1] !== '-000000') return readCalendar(yearMonth[2]!) ?? 'iso8601';

  const monthDay = matchMonthDay(text);
  if (monthDay) return readCalendar(monthDay[3]!) ?? 'iso8601';

  const time = TIME_ONLY.exec(text);
  if (time) return readCalendar(time[4]!) ?? 'iso8601';

  if (CALENDAR_ID.test(text)) return text;
  throw new RangeError(`Invalid calendar: ${text}`);
}
