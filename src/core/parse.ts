/** Parsing of the RFC 9557 / ISO 8601 strings accepted by Temporal. */
import { isValidISODate, type ISODate } from './iso.js';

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
  `^(${YEAR})(?:-(${MONTH})-(${DAY})|(${MONTH})(${DAY}))(?:[Tt ]${TIME}([Zz]|${OFFSET})?)?(${ZONE})${ANNOTATIONS}$`,
);
const YEAR_MONTH = new RegExp(`^(${YEAR})-?${MONTH}${ZONE}${ANNOTATIONS}$`);
const MONTH_DAY = new RegExp(`^(?:--)?(${MONTH})-?(${DAY})${ZONE}${ANNOTATIONS}$`);
const TIME_ONLY = new RegExp(`^[Tt]?${TIME}(?:${OFFSET})?${ZONE}${ANNOTATIONS}$`);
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

interface ParsedDateTime {
  date: ISODate;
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
    calendar: readCalendar(match[8]!),
    utc: match[6] === 'Z' || match[6] === 'z',
    hasZone: match[7] !== '',
  };
}

export function isOffsetString(text: string): boolean {
  return WHOLE_OFFSET.test(text);
}

export function parsePlainDate(text: string): { date: ISODate; calendar: string | undefined } {
  const parsed = parseDateTime(text);
  // "Z" names an exact instant, not a calendar date, so plain types reject it.
  if (!parsed || parsed.utc) throw new RangeError(`Invalid Temporal.PlainDate string: ${text}`);
  return parsed;
}

/** ParseTemporalCalendarString: a bare identifier or any Temporal string. */
export function parseCalendarString(text: string): string {
  const parsed = parseDateTime(text);
  if (parsed) return parsed.calendar ?? 'iso8601';

  const yearMonth = YEAR_MONTH.exec(text);
  if (yearMonth && yearMonth[1] !== '-000000') return readCalendar(yearMonth[2]!) ?? 'iso8601';

  const monthDay = MONTH_DAY.exec(text);
  // 1972 is the spec's reference leap year
  if (monthDay && isValidISODate({ year: 1972, month: Number(monthDay[1]), day: Number(monthDay[2]) })) {
    return readCalendar(monthDay[3]!) ?? 'iso8601';
  }

  const time = TIME_ONLY.exec(text);
  if (time) return readCalendar(time[1]!) ?? 'iso8601';

  if (CALENDAR_ID.test(text)) return text;
  throw new RangeError(`Invalid calendar: ${text}`);
}
