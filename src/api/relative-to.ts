/** GetTemporalRelativeToOption */
import type { ISODate } from '../core/iso.js';
import { parseDateTime } from '../core/parse.js';
import {
  canonicalizeCalendar, foreignTimeZoneId, isObject, toIntegerWithTruncation, toMonthCode, toOffsetString,
  toPositiveInteger,
} from './abstract-ops.js';
import { checkBagCalendar, dateFromFields, plainDateISO, requireFields, type PlainDateFields } from './plain-date.js';

/** Ignoring the zone would give wrong results around clock changes, so refuse instead. */
function unsupportedZone(): never {
  throw new RangeError('relativeTo with a time zone is not supported yet by temporalito');
}

function readTimeZone(value: unknown): never {
  if (typeof value !== 'string' && !(isObject(value) && foreignTimeZoneId(value) !== undefined)) {
    throw new TypeError('timeZone must be a string');
  }
  unsupportedZone();
}

// In the order in which the spec reads them
const FIELDS: Readonly<Record<string, (value: unknown) => unknown>> = {
  day: toPositiveInteger,
  hour: toIntegerWithTruncation,
  microsecond: toIntegerWithTruncation,
  millisecond: toIntegerWithTruncation,
  minute: toIntegerWithTruncation,
  month: toPositiveInteger,
  monthCode: toMonthCode,
  nanosecond: toIntegerWithTruncation,
  offset: toOffsetString,
  second: toIntegerWithTruncation,
  timeZone: readTimeZone,
  year: toIntegerWithTruncation,
};

export function getRelativeTo(options: Record<PropertyKey, unknown>): ISODate | undefined {
  const value = options['relativeTo'];
  if (value === undefined) return undefined;
  if (isObject(value)) {
    const own = plainDateISO(value);
    if (own) return own;
    if (foreignTimeZoneId(value) !== undefined) unsupportedZone();
    checkBagCalendar(value);
    const fields: Record<string, unknown> = {};
    for (const [name, convert] of Object.entries(FIELDS)) {
      const field = value[name];
      if (field !== undefined) fields[name] = convert(field);
    }
    requireFields(fields as PlainDateFields);
    return plainDateISO(dateFromFields(fields as PlainDateFields, 'constrain'));
  }
  if (typeof value !== 'string') throw new TypeError('relativeTo must be a string or an object');
  const parsed = parseDateTime(value);
  if (!parsed || (parsed.utc && !parsed.hasZone)) throw new RangeError(`Invalid relativeTo: ${value}`);
  if (parsed.hasZone) unsupportedZone();
  canonicalizeCalendar(parsed.calendar ?? 'iso8601');
  return parsed.date;
}
