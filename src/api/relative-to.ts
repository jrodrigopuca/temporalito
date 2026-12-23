/** GetTemporalRelativeToOption */
import { canonicalizeCalendar } from '../core/calendars.js';
import type { ISODate } from '../core/iso.js';
import { isWithinLimits } from '../core/iso.js';
import { parseDateTime } from '../core/parse.js';
import type { Zoned } from '../core/zoned.js';
import { isObject } from './abstract-ops.js';
import { bagCalendar } from './calendar.js';
import { dateFromFields, readFields } from './fields.js';
import { plainDateSlots } from './plain-date.js';
import { plainDateTimeSlots } from './plain-date-time.js';
import { toTimeZoneId } from './time-zone.js';
import { ZONED_FIELDS, foreignZoned, zonedFromFields, zonedFromParsed, zonedSlots } from './zoned-date-time.js';

/** At most one of the two */
export interface RelativeTo {
  readonly date?: ISODate;
  readonly zoned?: Zoned;
}

export function getRelativeTo(options: Record<PropertyKey, unknown>): RelativeTo {
  const value = options['relativeTo'];
  if (value === undefined) return {};
  if (isObject(value)) {
    const zoned = zonedSlots(value) ?? foreignZoned(value);
    if (zoned) return { zoned };
    const own = plainDateSlots(value) ?? plainDateTimeSlots(value);
    if (own) return { date: own.date };
    const calendar = bagCalendar(value);
    const fields = readFields(value, ZONED_FIELDS, calendar);
    const zone = fields.timeZone;
    if (zone === undefined) return { date: dateFromFields(fields, calendar, 'constrain') };
    return { zoned: { zone, epochNs: zonedFromFields(fields, zone, calendar, 'constrain', 'compatible', 'reject') } };
  }
  if (typeof value !== 'string') throw new TypeError('relativeTo must be a string or an object');
  const parsed = parseDateTime(value);
  if (!parsed || (parsed.utc && parsed.zone === undefined)) throw new RangeError(`Invalid relativeTo: ${value}`);
  const zone = parsed.zone === undefined ? undefined : toTimeZoneId(parsed.zone);
  canonicalizeCalendar(parsed.calendar ?? 'iso8601');
  if (zone !== undefined) return { zoned: { zone, epochNs: zonedFromParsed(parsed, zone, 'compatible', 'reject') } };
  if (!isWithinLimits(parsed.date)) throw new RangeError('relativeTo is out of range');
  return { date: parsed.date };
}
