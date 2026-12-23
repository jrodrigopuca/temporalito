/** Time zone identifiers taken from arguments. */
import { parseTimeZoneString } from '../core/parse.js';
import { checkZone } from '../core/timezone.js';
import { foreignTimeZoneId, isObject } from './abstract-ops.js';

/**
 * ToTemporalTimeZoneIdentifier. The name is returned as given: fixing its case is still to be
 * done, and will be needed once ZonedDateTime exposes it.
 */
export function toTimeZoneId(value: unknown): string {
  const id = isObject(value) ? foreignTimeZoneId(value) : value;
  if (typeof id !== 'string') throw new TypeError('Time zone must be a string');
  const zone = parseTimeZoneString(id);
  checkZone(zone);
  return zone;
}
