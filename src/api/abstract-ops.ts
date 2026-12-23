/** Conversions shared by the API classes. Order of observable reads follows the spec. */
import type { Overflow } from '../core/iso.js';
import { isOffsetString } from '../core/parse.js';
import { ROUNDING_MODES, type RoundingMode } from '../core/rounding.js';
import type { Precision } from '../core/time.js';
import { UNITS, isDateUnit, largerUnit, type Unit } from '../core/units.js';

export function isObject(value: unknown): value is Record<PropertyKey, unknown> {
  return (typeof value === 'object' && value !== null) || typeof value === 'function';
}

export function toIntegerWithTruncation(value: unknown): number {
  const number = +(value as number);
  if (!Number.isFinite(number)) throw new RangeError('Expected a finite number');
  return Math.trunc(number) + 0; // + 0 turns -0 into 0
}

export function toPositiveInteger(value: unknown): number {
  const integer = toIntegerWithTruncation(value);
  if (integer <= 0) throw new RangeError('Expected a positive integer');
  return integer;
}

/** ToIntegerIfIntegral */
export function toIntegral(value: unknown): number {
  const number = +(value as number);
  if (!Number.isInteger(number)) throw new RangeError('Expected an integer');
  return number + 0;
}

/** ToPrimitive with hint "string", requiring a string result. */
export function toPrimitiveString(value: unknown): string {
  let primitive = value;
  if (isObject(value)) {
    const exotic = value[Symbol.toPrimitive];
    if (exotic !== undefined && exotic !== null) {
      if (typeof exotic !== 'function') throw new TypeError('Symbol.toPrimitive is not a function');
      primitive = Reflect.apply(exotic, value, ['string']);
    } else {
      const names = ['toString', 'valueOf'];
      for (let i = 0; i < names.length; i++) {
        const method = value[names[i]!];
        if (typeof method !== 'function') continue;
        primitive = Reflect.apply(method, value, []);
        if (!isObject(primitive)) break;
      }
    }
  }
  if (typeof primitive !== 'string') throw new TypeError('Expected a string');
  return primitive;
}

export function toMonthCode(value: unknown): string {
  const code = toPrimitiveString(value);
  if (!/^M(?:\d\dL|0[1-9]|[1-9]\d)$/.test(code)) throw new RangeError(`Invalid monthCode: ${code}`);
  return code;
}

export function toOffsetString(value: unknown): string {
  const text = toPrimitiveString(value);
  if (!isOffsetString(text)) throw new RangeError(`Invalid offset: ${text}`);
  return text;
}

export function getOptionsObject(options: unknown): Record<PropertyKey, unknown> {
  if (options === undefined) return Object.create(null);
  if (!isObject(options)) throw new TypeError('Options must be an object');
  return options;
}

export function getStringOption<T extends string>(
  options: Record<PropertyKey, unknown>,
  name: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const value = options[name];
  if (value === undefined) return fallback;
  const text = `${value as string}` as T;
  if (!allowed.includes(text)) throw new RangeError(`Invalid ${name}: ${text}`);
  return text;
}

export function getOverflow(options: unknown): Overflow {
  return getStringOption(getOptionsObject(options), 'overflow', ['constrain', 'reject'], 'constrain');
}

const UNIT_NAMES: readonly string[] = ['auto', ...UNITS, ...UNITS.map((unit) => `${unit}s`)];

/** GetTemporalUnitValuedOption: checks the name only; which units are allowed is checked later. */
export function getUnitOption(options: Record<PropertyKey, unknown>, name: string): Unit | 'auto' | undefined {
  const value = options[name];
  if (value === undefined) return undefined;
  const text = `${value as string}`;
  if (!UNIT_NAMES.includes(text)) throw new RangeError(`Invalid ${name}: ${text}`);
  return text.replace(/s$/, '') as Unit | 'auto';
}

type UnitGroup = 'year-month' | 'date' | 'time' | 'datetime';

/** ValidateTemporalUnitValue */
export function checkUnit(unit: Unit | 'auto' | undefined, group: UnitGroup): Unit | undefined {
  if (unit === undefined) return undefined;
  const allowed =
    group === 'year-month' ? unit === 'year' || unit === 'month'
    : group === 'datetime' || (unit !== 'auto' && isDateUnit(unit) === (group === 'date'));
  if (unit === 'auto' || !allowed) {
    throw new RangeError(`Unit not allowed here: ${unit}`);
  }
  return unit;
}

export function getRoundingMode(options: Record<PropertyKey, unknown>, fallback: RoundingMode): RoundingMode {
  return getStringOption(options, 'roundingMode', ROUNDING_MODES, fallback);
}

export function getRoundingIncrement(options: Record<PropertyKey, unknown>): number {
  const value = options['roundingIncrement'];
  if (value === undefined) return 1;
  const increment = toIntegerWithTruncation(value);
  if (increment < 1 || increment > 1e9) throw new RangeError('roundingIncrement is out of range');
  return increment;
}

/** Time increments must divide the next larger unit evenly. */
export function checkIncrement(increment: number, unit: Unit): void {
  if (isDateUnit(unit)) return;
  const dividend = unit === 'hour' ? 24 : unit === 'minute' || unit === 'second' ? 60 : 1000;
  if (increment >= dividend || dividend % increment !== 0) {
    throw new RangeError(`roundingIncrement does not divide evenly: ${increment}`);
  }
}

/** GetDifferenceSettings. Leaves the rounding mode as given, also for since(). */
export function getDifferenceSettings(options: unknown, group: UnitGroup, defaultSmallest: Unit,
  defaultLargest: Unit) {
  const bag = getOptionsObject(options);
  const largest = getUnitOption(bag, 'largestUnit');
  const increment = getRoundingIncrement(bag);
  const mode = getRoundingMode(bag, 'trunc');
  const smallest = getUnitOption(bag, 'smallestUnit');
  const checkedLargest = largest === 'auto' ? undefined : checkUnit(largest, group);
  const smallestUnit = checkUnit(smallest, group) ?? defaultSmallest;
  const largestUnit = checkedLargest ?? largerUnit(defaultLargest, smallestUnit);
  if (largerUnit(largestUnit, smallestUnit) !== largestUnit) {
    throw new RangeError('largestUnit is smaller than smallestUnit');
  }
  checkIncrement(increment, smallestUnit);
  return { largestUnit, smallestUnit, increment, mode };
}

/** round() and total() accept a bare string as shorthand for their main option. */
export function optionsOrShorthand(value: unknown, name: string): Record<PropertyKey, unknown> {
  if (value === undefined) throw new TypeError('Options are required');
  if (typeof value !== 'string') return getOptionsObject(value);
  const options = Object.create(null) as Record<PropertyKey, unknown>;
  options[name] = value;
  return options;
}

/** GetTemporalFractionalSecondDigitsOption */
export function getFractionalDigits(options: Record<PropertyKey, unknown>): number | 'auto' {
  const value = options['fractionalSecondDigits'];
  if (value === undefined) return 'auto';
  if (typeof value !== 'number') {
    if (`${value as string}` !== 'auto') throw new RangeError('Invalid fractionalSecondDigits');
    return 'auto';
  }
  const count = Math.floor(value);
  if (!(count >= 0 && count <= 9)) throw new RangeError('fractionalSecondDigits must be from 0 to 9');
  return count;
}

const UNIT_PRECISION: Readonly<Partial<Record<Unit, Precision>>> = {
  minute: 'minute', second: 0, millisecond: 3, microsecond: 6, nanosecond: 9,
};

export interface SecondsOptions {
  readonly digits: number | 'auto';
  readonly mode: RoundingMode;
  readonly unit: Unit | 'auto' | undefined;
}

/** The options of toString() about seconds, in the order in which the spec reads them */
export function readSecondsOptions(options: Record<PropertyKey, unknown>): SecondsOptions {
  const digits = getFractionalDigits(options);
  const mode = getRoundingMode(options, 'trunc');
  return { digits, mode, unit: getUnitOption(options, 'smallestUnit') };
}

export function toPrecision({ digits, unit }: SecondsOptions): Precision {
  const checked = checkUnit(unit, 'time');
  const precision = checked === undefined ? digits : UNIT_PRECISION[checked];
  if (precision === undefined) throw new RangeError(`smallestUnit not allowed here: ${checked}`);
  return precision;
}

export function getSecondsPrecision(options: Record<PropertyKey, unknown>): { precision: Precision; mode: RoundingMode } {
  const seconds = readSecondsOptions(options);
  return { precision: toPrecision(seconds), mode: seconds.mode };
}

export function canonicalizeCalendar(id: string): string {
  const lower = id.replace(/[A-Z]/g, (c) => c.toLowerCase());
  if (lower !== 'iso8601') throw new RangeError(`Unsupported calendar: ${id}`);
  return lower;
}

/**
 * Reads a getter that Temporal classes define on their prototype, from an object made by
 * ANOTHER implementation (native, another polyfill, another copy of this one). Treating those
 * as plain property bags would silently lose their calendar or time zone.
 * Looks at the prototype only, so that ordinary bags see no extra property reads.
 */
function foreignGetter(value: object, name: string): string | undefined {
  const proto: object | null = Object.getPrototypeOf(value);
  if (proto === null || proto === Object.prototype) return undefined;
  const getter = Object.getOwnPropertyDescriptor(proto, name)?.get;
  if (!getter) return undefined;
  const id: unknown = Reflect.apply(getter, value, []);
  return typeof id === 'string' ? id : undefined;
}

export const foreignCalendarId = (value: object): string | undefined => foreignGetter(value, 'calendarId');
export const foreignTimeZoneId = (value: object): string | undefined => foreignGetter(value, 'timeZoneId');
