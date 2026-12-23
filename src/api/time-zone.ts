/** Time zone identifiers taken from arguments. */
import { isZoneId, parseTimeZoneString } from '../core/parse.js';
import { resolveZone } from '../core/timezone.js';
import { foreignTimeZoneId, isObject } from './abstract-ops.js';
import { zonedSlots } from './zoned-date-time.js';


/** ToTemporalTimeZoneIdentifier */
export function toTimeZoneId(value: unknown): string {
  const id = isObject(value) ? zonedSlots(value)?.zone ?? foreignTimeZoneId(value) : value;
  if (typeof id !== 'string') throw new TypeError('Time zone must be a string');
  return resolveZone(parseTimeZoneString(id));
}

/** For the constructor, which takes an identifier and nothing else */
export function timeZoneArgument(value: unknown): string {
  if (typeof value !== 'string') throw new TypeError('Time zone must be a string');
  if (!isZoneId(value)) throw new RangeError(`Invalid time zone: ${value}`);
  return resolveZone(parseTimeZoneString(value));
}
