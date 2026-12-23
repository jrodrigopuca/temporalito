/** GetTemporalRelativeToOption */
import { isWithinLimits, type ISODate } from '../core/iso.js';
import { parseDateTime } from '../core/parse.js';
import { canonicalizeCalendar, foreignTimeZoneId, isObject, toOffsetString } from './abstract-ops.js';
import { bagCalendar } from './calendar.js';
import { DATE_FIELDS, DATE_TIME_FIELDS, dateFromFields, readFields, requireDate } from './fields.js';
import { plainDateSlots } from './plain-date.js';
import { plainDateTimeSlots } from './plain-date-time.js';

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

// In alphabetical order, which is the order in which the spec reads.
const { day, hour, microsecond, millisecond, minute, month, monthCode, nanosecond, second } = DATE_TIME_FIELDS;
const FIELDS = {
  day, hour, microsecond, millisecond, minute, month, monthCode, nanosecond,
  offset: toOffsetString,
  second,
  timeZone: readTimeZone,
  year: DATE_FIELDS.year,
};

export function getRelativeTo(options: Record<PropertyKey, unknown>): ISODate | undefined {
  const value = options['relativeTo'];
  if (value === undefined) return undefined;
  if (isObject(value)) {
    const own = plainDateSlots(value) ?? plainDateTimeSlots(value);
    if (own) return own.date;
    if (foreignTimeZoneId(value) !== undefined) unsupportedZone();
    bagCalendar(value);
    const fields = readFields(value, FIELDS);
    requireDate(fields);
    return dateFromFields(fields, 'constrain');
  }
  if (typeof value !== 'string') throw new TypeError('relativeTo must be a string or an object');
  const parsed = parseDateTime(value);
  if (!parsed || (parsed.utc && parsed.zone === undefined)) throw new RangeError(`Invalid relativeTo: ${value}`);
  if (parsed.zone !== undefined) unsupportedZone();
  canonicalizeCalendar(parsed.calendar ?? 'iso8601');
  if (!isWithinLimits(parsed.date)) throw new RangeError('relativeTo is out of range');
  return parsed.date;
}
