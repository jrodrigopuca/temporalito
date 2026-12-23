/**
 * Time zone rules, obtained from Intl.DateTimeFormat: JavaScript exposes them nowhere else.
 * Every answer comes from a fresh Intl call (about 1 microsecond). Only formatters are cached,
 * which are slow to create, never rules or offsets. See docs/adr/0002.
 *
 * A zone is either an IANA name or a fixed offset such as "+01:00".
 */
import { balanceDateTime, toEpochNs, type ISODateTime } from './datetime.js';
import { checkEpochNs } from './instant.js';
import { formatOffset, parseOffset } from './parse.js';
import type { ISODate } from './iso.js';
import { floorDivide, roundToIncrement } from './rounding.js';
import { NS_PER } from './units.js';
import { fixZoneCase, isIanaName, primaryName } from './zone-names.js';

export type Disambiguation = 'compatible' | 'earlier' | 'later' | 'reject';

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(zone: string): Intl.DateTimeFormat {
  // Names are case-insensitive; one key per zone keeps the cache bounded
  const key = zone.replace(/[A-Z]/g, (c) => c.toLowerCase());
  let formatter = formatters.get(key);
  if (!formatter) {
    // Throws a RangeError if the zone does not exist
    formatter = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' });
    formatters.set(key, formatter);
  }
  return formatter;
}

const isOffset = (zone: string): boolean => zone[0] === '+' || zone[0] === '-';

/** With its proper case. Some engines replace aliases, and others keep them as the standard now asks. */
const intlName = (zone: string): string => formatterFor(zone).resolvedOptions().timeZone;

/** The name with its proper case, keeping aliases. Throws a RangeError unless the engine knows it. */
export function resolveZone(zone: string): string {
  if (isOffset(zone)) return zone;
  if (!isIanaName(zone)) throw new RangeError(`Not an IANA time zone: ${zone}`);
  const name = intlName(zone);
  return name.toLowerCase() === zone.toLowerCase() ? name : fixZoneCase(zone);
}

/** TimeZoneEquals. Aliases such as Asia/Calcutta and Asia/Kolkata are the same zone. */
export function sameZone(one: string, two: string): boolean {
  return one === two || (!isOffset(one) && !isOffset(two) && primaryName(intlName(one)) === primaryName(intlName(two)));
}

const DAY = 86_400;
const MAX_SECONDS = 8_640_000_000_000;

/** Offset from UTC in seconds. Zones had offsets with seconds until well into the 20th century. */
function offsetSeconds(zone: string, epochSeconds: number): number {
  const clamped = Math.min(Math.max(epochSeconds, -MAX_SECONDS), MAX_SECONDS);
  // Such as "11/13/1779, GMT-04:56:02", or just "GMT" for zero
  const text = formatterFor(zone).format(clamped * 1000);
  const match = /GMT(?:([+\-\u2212])(\d\d):(\d\d)(?::(\d\d))?)?$/.exec(text);
  if (!match) throw new Error(`temporalito: unexpected offset format from Intl: ${text}`);
  if (match[1] === undefined) return 0;
  const total = Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4] ?? 0);
  return match[1] === '+' ? total : -total;
}

const toSeconds = (ns: bigint): number => Number(floorDivide(ns, NS_PER.second));
const toNs = (seconds: number): bigint => BigInt(seconds) * NS_PER.second;

/** GetOffsetNanosecondsFor */
export function offsetAt(zone: string, epochNs: bigint): bigint {
  return isOffset(zone) ? parseOffset(zone) : toNs(offsetSeconds(zone, toSeconds(epochNs)));
}

/** Shown in minutes, as strings do even when the zone has seconds */
export function formatOffsetAt(zone: string, epochNs: bigint): string {
  return formatOffset(roundToIncrement(offsetAt(zone, epochNs), NS_PER.minute, 'halfExpand'));
}

/** GetISODateTimeFor */
export function dateTimeAt(zone: string, epochNs: bigint): ISODateTime {
  return balanceDateTime({ year: 1970, month: 1, day: 1 }, epochNs + offsetAt(zone, epochNs));
}

/**
 * Offsets in force a day before and a day after a local time. No offset reaches 24 hours, so the
 * two surround any transition that affects that time; and transitions are never closer than days.
 */
function surroundingOffsets(zone: string, localNs: bigint) {
  const seconds = toSeconds(localNs);
  return { before: toNs(offsetSeconds(zone, seconds - DAY)), after: toNs(offsetSeconds(zone, seconds + DAY)) };
}

/** GetPossibleEpochNanoseconds: none in a gap, two when the clock repeats that time, else one. */
export function possibleInstants(zone: string, local: ISODateTime): bigint[] {
  const localNs = toEpochNs(local);
  if (isOffset(zone)) return [checkEpochNs(localNs - parseOffset(zone))];
  const { before, after } = surroundingOffsets(zone, localNs);
  // The larger offset gives the earlier instant, and in a repeated time it is the one before
  const candidates = before === after ? [before] : [before, after];
  return candidates.map((offset) => localNs - offset)
    .filter((epochNs) => offsetAt(zone, epochNs) === localNs - epochNs)
    .map(checkEpochNs);
}

/** GetEpochNanosecondsFor */
export function instantFor(zone: string, local: ISODateTime, disambiguation: Disambiguation): bigint {
  return disambiguate(possibleInstants(zone, local), zone, local, disambiguation);
}

/** DisambiguatePossibleEpochNanoseconds */
export function disambiguate(possible: readonly bigint[], zone: string, local: ISODateTime,
  disambiguation: Disambiguation): bigint {
  if (possible.length === 1) return possible[0]!;
  if (disambiguation === 'reject') throw new RangeError('That local time is skipped or repeated in the time zone');
  if (possible.length === 2) return disambiguation === 'later' ? possible[1]! : possible[0]!;
  // In a gap: read the time with the offset of the other side of the transition
  const localNs = toEpochNs(local);
  const { before, after } = surroundingOffsets(zone, localNs);
  return checkEpochNs(localNs - (disambiguation === 'earlier' ? after : before));
}

// Shorter than the time between any two transitions in the time zone database, the closest being
// 6.96 days apart, so that no pair can cancel out between two samples.
const STEP = 6 * DAY;
// No zone has transitions before the first year. After the last, only yearly rules remain.
const FIRST = Date.UTC(1800, 0, 1) / 1000;
const LAST = Date.UTC(2100, 0, 1) / 1000;
const YEAR = 366 * DAY;

/** The first second with the new offset, given a range that contains one transition */
function bisect(zone: string, start: number, end: number): number {
  const offset = offsetSeconds(zone, start);
  let low = start;
  let high = end;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (offsetSeconds(zone, middle) === offset) low = middle;
    else high = middle;
  }
  return high;
}

/** GetNamedTimeZoneNextTransition: strictly after the instant */
export function nextTransition(zone: string, epochNs: bigint): bigint | null {
  if (isOffset(zone)) return null;
  let start = Math.max(toSeconds(epochNs), FIRST);
  const limit = Math.min(Math.max(start + YEAR, LAST), MAX_SECONDS);
  let offset = offsetSeconds(zone, start);
  while (start < limit) {
    const end = Math.min(start + STEP, limit);
    const next = offsetSeconds(zone, end);
    if (next !== offset) return toNs(bisect(zone, start, end));
    start = end;
    offset = next;
  }
  return null;
}

/** GetNamedTimeZonePreviousTransition: strictly before the instant */
export function previousTransition(zone: string, epochNs: bigint): bigint | null {
  if (isOffset(zone)) return null;
  // The last whole second strictly before the instant
  let end = Number(floorDivide(epochNs - 1n, NS_PER.second));
  let offset = offsetSeconds(zone, end);
  const search = (limit: number): bigint | null => {
    while (end > limit) {
      const start = Math.max(end - STEP, limit);
      const previous = offsetSeconds(zone, start);
      if (previous !== offset) return toNs(bisect(zone, start, end));
      end = start;
      offset = previous;
    }
    return null;
  };
  if (end > LAST + YEAR) {
    const found = search(end - YEAR);
    if (found !== null) return found;
    end = LAST;
    offset = offsetSeconds(zone, end);
  }
  return search(FIRST);
}

/** GetStartOfDay: midnight, or the end of the gap if midnight is skipped */
export function startOfDay(zone: string, date: ISODate): bigint {
  const midnight = { date, time: 0n };
  const first = possibleInstants(zone, midnight)[0];
  if (first !== undefined) return first;
  // A day earlier, even read as UTC, is before the transition and has no other in between
  return nextTransition(zone, toEpochNs(midnight) - NS_PER.day)!;
}
