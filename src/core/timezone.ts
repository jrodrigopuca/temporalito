/**
 * Time zone rules, obtained from Intl.DateTimeFormat: JavaScript exposes them nowhere else.
 * Intl is slow, so each zone keeps the offsets that it has given, a limited number of them. See docs/adr/0006.
 *
 * A zone is either an IANA name with its proper case, as resolveZone gives it, or a fixed offset such as "+01:00".
 */
import { balanceDateTime, toEpochNs, type ISODateTime } from './datetime.js';
import { checkEpochNs } from './instant.js';
import { formatOffset, parseOffset } from './parse.js';
import type { ISODate } from './iso.js';
import { floorDivide, roundToIncrement } from './rounding.js';
import { NS_PER } from './units.js';
import { fixZoneCase, isIanaName, primaryName } from './zone-names.js';

export type Disambiguation = 'compatible' | 'earlier' | 'later' | 'reject';

const DAY = 86_400;
const MAX_SECONDS = 8_640_000_000_000;
/**
 * Offsets are kept for the start of each stretch of this length, counted from 1970. It is shorter than the time between
 * any two transitions in the time zone database, the closest being 6.96 days apart. So a stretch has at most one, and
 * none if it starts and ends with the same offset.
 */
const STRETCH = 6 * DAY;
/** About 115 years. A zone that needs more starts again. */
const MAX_STRETCHES = 7000;

class NamedZone {
  readonly #formatter: Intl.DateTimeFormat;
  /** With its proper case. Some engines replace aliases, and others keep them as the standard now asks. */
  readonly intlName: string;
  /** Offset at the start of each stretch, by its number */
  readonly #offsets = new Map<number, number>();
  /** First second with the new offset, in the stretches with a transition */
  readonly #transitions = new Map<number, number>();

  constructor(name: string) {
    // Throws a RangeError if the zone does not exist
    this.#formatter = new Intl.DateTimeFormat('en-US', { timeZone: name, timeZoneName: 'longOffset' });
    this.intlName = this.#formatter.resolvedOptions().timeZone;
  }

  /** In seconds. Zones had offsets with seconds until well into the 20th century. */
  #ask(epochSeconds: number): number {
    const clamped = Math.min(Math.max(epochSeconds, -MAX_SECONDS), MAX_SECONDS);
    // Such as "11/13/1779, GMT-04:56:02", or just "GMT" for zero
    const text = this.#formatter.format(clamped * 1000);
    const match = /GMT(?:([+\-\u2212])(\d\d):(\d\d)(?::(\d\d))?)?$/.exec(text);
    if (!match) throw new Error(`temporalito: unexpected offset format from Intl: ${text}`);
    if (match[1] === undefined) return 0;
    const total = Number(match[2]) * 3600 + Number(match[3]) * 60 + Number(match[4] ?? 0);
    return match[1] === '+' ? total : -total;
  }

  #offsetAtStart(stretch: number): number {
    let offset = this.#offsets.get(stretch);
    if (offset === undefined) {
      offset = this.#ask(stretch * STRETCH);
      if (this.#offsets.size >= MAX_STRETCHES) {
        this.#offsets.clear();
        this.#transitions.clear();
      }
      this.#offsets.set(stretch, offset);
    }
    return offset;
  }

  /** The first second with the new offset, if there is a transition in the stretch */
  transitionIn(stretch: number): number | undefined {
    const offset = this.#offsetAtStart(stretch);
    if (offset === this.#offsetAtStart(stretch + 1)) return undefined;
    let transition = this.#transitions.get(stretch);
    if (transition === undefined) {
      let low = stretch * STRETCH;
      transition = low + STRETCH;
      while (transition - low > 1) {
        const middle = Math.floor((low + transition) / 2);
        if (this.#ask(middle) === offset) low = middle;
        else transition = middle;
      }
      this.#transitions.set(stretch, transition);
    }
    return transition;
  }

  offsetAt(epochSeconds: number): number {
    const stretch = Math.floor(epochSeconds / STRETCH);
    const transition = this.transitionIn(stretch);
    return this.#offsetAtStart(transition === undefined || epochSeconds < transition ? stretch : stretch + 1);
  }
}

const zones = new Map<string, NamedZone>();

function namedZone(name: string): NamedZone {
  let zone = zones.get(name);
  if (!zone) zones.set(name, zone = new NamedZone(name));
  return zone;
}

const isOffset = (zone: string): boolean => zone[0] === '+' || zone[0] === '-';

/** Proper names by their lowercase, so that the caches have a limited number of zones */
const properNames = new Map<string, string>();

/** The name with its proper case, keeping aliases. Throws a RangeError unless the engine knows it. */
export function resolveZone(zone: string): string {
  if (isOffset(zone) || zones.has(zone)) return zone;
  if (!isIanaName(zone)) throw new RangeError(`Not an IANA time zone: ${zone}`);
  // Only ASCII letters: toLowerCase would also turn the Kelvin sign into a k
  const key = zone.replace(/[A-Z]/g, (c) => c.toLowerCase());
  let name = properNames.get(key);
  if (name === undefined) {
    const named = new NamedZone(zone);
    name = named.intlName.toLowerCase() === key ? named.intlName : fixZoneCase(zone);
    properNames.set(key, name);
    zones.set(name, named);
  }
  return name;
}

/** TimeZoneEquals. Aliases such as Asia/Calcutta and Asia/Kolkata are the same zone. */
export function sameZone(one: string, two: string): boolean {
  if (one === two) return true;
  if (isOffset(one) || isOffset(two)) return false;
  return primaryName(namedZone(one).intlName) === primaryName(namedZone(two).intlName);
}

const toSeconds = (ns: bigint): number => Number(floorDivide(ns, NS_PER.second));
const toNs = (seconds: number): bigint => BigInt(seconds) * NS_PER.second;

/** GetOffsetNanosecondsFor */
export function offsetAt(zone: string, epochNs: bigint): bigint {
  return isOffset(zone) ? parseOffset(zone) : toNs(namedZone(zone).offsetAt(toSeconds(epochNs)));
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
  const named = namedZone(zone);
  return { before: toNs(named.offsetAt(seconds - DAY)), after: toNs(named.offsetAt(seconds + DAY)) };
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

// No zone has transitions before the first year. After the last, only yearly rules remain.
const FIRST = Date.UTC(1800, 0, 1) / 1000;
const LAST = Date.UTC(2100, 0, 1) / 1000;
const YEAR = 366 * DAY;

/** GetNamedTimeZoneNextTransition: strictly after the instant */
export function nextTransition(zone: string, epochNs: bigint): bigint | null {
  if (isOffset(zone)) return null;
  const named = namedZone(zone);
  const start = Math.max(toSeconds(epochNs), FIRST);
  const limit = Math.min(Math.max(start + YEAR, LAST), MAX_SECONDS);
  for (let stretch = Math.floor(start / STRETCH); stretch * STRETCH < limit; stretch++) {
    const transition = named.transitionIn(stretch);
    if (transition !== undefined && transition > start) return toNs(transition);
  }
  return null;
}

/** GetNamedTimeZonePreviousTransition: strictly before the instant */
export function previousTransition(zone: string, epochNs: bigint): bigint | null {
  if (isOffset(zone)) return null;
  const named = namedZone(zone);
  // The last whole second strictly before the instant
  const end = Number(floorDivide(epochNs - 1n, NS_PER.second));
  const search = (from: number, limit: number): bigint | null => {
    for (let stretch = Math.floor(from / STRETCH); (stretch + 1) * STRETCH > limit; stretch--) {
      const transition = named.transitionIn(stretch);
      if (transition !== undefined && transition <= from) return toNs(transition);
    }
    return null;
  };
  if (end <= LAST + YEAR) return search(end, FIRST);
  return search(end, end - YEAR) ?? search(LAST, FIRST);
}

/** GetStartOfDay: midnight, or the end of the gap if midnight is skipped */
export function startOfDay(zone: string, date: ISODate): bigint {
  const midnight = { date, time: 0n };
  const first = possibleInstants(zone, midnight)[0];
  if (first !== undefined) return first;
  // A day earlier, even read as UTC, is before the transition and has no other in between
  return nextTransition(zone, toEpochNs(midnight) - NS_PER.day)!;
}
