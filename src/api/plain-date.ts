import { ZERO_DURATION, fromInternal, negate, toInternalWith24HourDays } from '../core/duration.js';
import {
  addToDate,
  compareISODate,
  dateUntil,
  dayOfWeek,
  dayOfYear,
  daysInMonth,
  formatISODate,
  isLeapYear,
  isValidISODate,
  isWithinLimits,
  regulateISODate,
  weekOfYear,
  type ISODate,
  type Overflow,
} from '../core/iso.js';
import { parseCalendarString, parsePlainDate } from '../core/parse.js';
import { roundRelative, toEpochNs } from '../core/relative.js';
import { negateRoundingMode, type RoundingMode } from '../core/rounding.js';
import { NS_PER, type DateUnit } from '../core/units.js';
import {
  canonicalizeCalendar,
  foreignCalendarId,
  getDifferenceSettings,
  getOptionsObject,
  getOverflow,
  getStringOption,
  isObject,
  toIntegerWithTruncation,
  toMonthCode,
  toPositiveInteger,
} from './abstract-ops.js';
import { Duration, createDuration, toDurationFields, type DurationLike } from './duration.js';

export interface PlainDateFields {
  year?: number;
  month?: number;
  monthCode?: string;
  day?: number;
}
export interface PlainDateLike extends PlainDateFields {
  calendar?: string | PlainDate;
}
export interface AssignmentOptions {
  overflow?: Overflow;
}
export interface PlainDateDifferenceOptions {
  largestUnit?: 'auto' | DateUnit | `${DateUnit}s`;
  smallestUnit?: DateUnit | `${DateUnit}s`;
  roundingIncrement?: number;
  roundingMode?: RoundingMode;
}
export interface PlainDateToStringOptions {
  calendarName?: 'auto' | 'always' | 'never' | 'critical';
}

// Assigned from inside the class, the only place that can see the private slots.
let getSlots: (value: object) => { iso: ISODate; calendar: string } | undefined;

/** Reads in alphabetical order, converting each field as it goes. */
function readFields(bag: Record<PropertyKey, unknown>): PlainDateFields {
  const fields: PlainDateFields = {};
  const day = bag['day'];
  if (day !== undefined) fields.day = toPositiveInteger(day);
  const month = bag['month'];
  if (month !== undefined) fields.month = toPositiveInteger(month);
  const monthCode = bag['monthCode'];
  if (monthCode !== undefined) fields.monthCode = toMonthCode(monthCode);
  const year = bag['year'];
  if (year !== undefined) fields.year = toIntegerWithTruncation(year);
  return fields;
}

export function requireFields(fields: PlainDateFields): void {
  if (fields.day === undefined) throw new TypeError('Missing field: day');
  if (fields.year === undefined) throw new TypeError('Missing field: year');
  if (fields.month === undefined && fields.monthCode === undefined) {
    throw new TypeError('Missing field: month or monthCode');
  }
}

/** Expects fields already checked by requireFields. */
export function dateFromFields(fields: PlainDateFields, overflow: Overflow): PlainDate {
  let month = fields.month;
  if (fields.monthCode !== undefined) {
    const fromCode = Number(fields.monthCode.slice(1, 3));
    if (fields.monthCode.length !== 3 || fromCode > 12) {
      throw new RangeError(`Invalid monthCode for iso8601: ${fields.monthCode}`);
    }
    if (month !== undefined && month !== fromCode) throw new RangeError('month and monthCode do not match');
    month = fromCode;
  }
  const iso = regulateISODate({ year: fields.year!, month: month!, day: fields.day! }, overflow);
  return new PlainDate(iso.year, iso.month, iso.day);
}

function toCalendarId(value: unknown): string {
  if (isObject(value)) {
    const id = getSlots(value)?.calendar ?? foreignCalendarId(value);
    if (id !== undefined) return canonicalizeCalendar(id);
  }
  if (typeof value !== 'string') throw new TypeError('Calendar must be a string');
  return canonicalizeCalendar(parseCalendarString(value));
}

/** GetTemporalCalendarIdentifierWithISODefault */
export function checkBagCalendar(item: Record<PropertyKey, unknown>): void {
  const foreign = foreignCalendarId(item);
  if (foreign !== undefined) {
    canonicalizeCalendar(foreign);
    return;
  }
  const calendar = item['calendar'];
  if (calendar !== undefined) toCalendarId(calendar);
}

export function plainDateISO(value: object): ISODate | undefined {
  return getSlots(value)?.iso;
}

/** AddDurationToDate */
function addDuration(iso: ISODate, calendar: string, duration: unknown, options: unknown, sign: 1 | -1): PlainDate {
  const fields = toDurationFields(duration);
  const { date, time } = toInternalWith24HourDays(sign < 0 ? negate(fields) : fields);
  const overflow = getOverflow(options);
  // Whole days hidden in the time units count; the remainder is dropped.
  const result = addToDate(iso, { ...date, days: Number(time / NS_PER.day) }, overflow);
  return new PlainDate(result.year, result.month, result.day, calendar);
}

/** DifferenceTemporalPlainDate */
function difference(iso: ISODate, calendar: string, item: unknown, options: unknown, since: boolean): Duration {
  const other = getSlots(toPlainDate(item))!;
  if (other.calendar !== calendar) throw new RangeError('Calendars do not match');
  const settings = getDifferenceSettings(options, 'date', 'day', 'day');
  const { smallestUnit, increment } = settings;
  const largestUnit = settings.largestUnit as DateUnit;
  const mode = since ? negateRoundingMode(settings.mode) : settings.mode;
  if (compareISODate(iso, other.iso) === 0) return createDuration(ZERO_DURATION);
  let duration = { date: dateUntil(iso, other.iso, largestUnit), time: 0n };
  if (smallestUnit !== 'day' || increment !== 1) {
    const destination = toEpochNs({ date: other.iso, time: 0n });
    duration = roundRelative(duration, { date: iso, time: 0n }, destination, { largestUnit, smallestUnit, increment, mode });
  }
  const fields = fromInternal(duration, 'day');
  return createDuration(since ? negate(fields) : fields);
}

/** ToTemporalDate */
export function toPlainDate(item: unknown, options: unknown = undefined): PlainDate {
  if (isObject(item)) {
    const slots = getSlots(item);
    if (slots) {
      getOverflow(options);
      return new PlainDate(slots.iso.year, slots.iso.month, slots.iso.day, slots.calendar);
    }
    checkBagCalendar(item);
    const fields = readFields(item);
    requireFields(fields);
    return dateFromFields(fields, getOverflow(options));
  }
  if (typeof item !== 'string') throw new TypeError('Expected a string or an object');
  const { date, calendar } = parsePlainDate(item);
  const id = canonicalizeCalendar(calendar ?? 'iso8601');
  getOverflow(options);
  return new PlainDate(date.year, date.month, date.day, id);
}

// Optional parameters are written `x = undefined` so that `length` matches the spec.
export class PlainDate {
  readonly #iso: ISODate;
  readonly #calendar: string;

  static {
    getSlots = (value) => (#iso in value ? { iso: value.#iso, calendar: value.#calendar } : undefined);
    // Bundlers and minifiers rename classes; the spec fixes this name.
    Object.defineProperty(this, 'name', { value: 'PlainDate', configurable: true });
    Object.defineProperty(this.prototype, Symbol.toStringTag, {
      value: 'Temporal.PlainDate',
      configurable: true,
    });
  }

  declare readonly [Symbol.toStringTag]: 'Temporal.PlainDate';

  constructor(year: number, month: number, day: number, calendar: string | undefined = undefined) {
    const iso = {
      year: toIntegerWithTruncation(year),
      month: toIntegerWithTruncation(month),
      day: toIntegerWithTruncation(day),
    };
    const id = calendar === undefined ? 'iso8601' : (calendar as unknown);
    if (typeof id !== 'string') throw new TypeError('Calendar must be a string');
    this.#calendar = canonicalizeCalendar(id);
    if (!isValidISODate(iso) || !isWithinLimits(iso)) throw new RangeError('Date is out of range');
    this.#iso = iso;
  }

  static from(item: PlainDate | PlainDateLike | string, options: AssignmentOptions | undefined = undefined): PlainDate {
    return toPlainDate(item, options);
  }

  static compare(one: PlainDate | PlainDateLike | string, two: PlainDate | PlainDateLike | string): -1 | 0 | 1 {
    const a = toPlainDate(one);
    const b = toPlainDate(two);
    return compareISODate(a.#iso, b.#iso);
  }

  get calendarId(): string {
    return this.#calendar;
  }
  get era(): string | undefined {
    void this.#iso; // brand check
    return undefined;
  }
  get eraYear(): number | undefined {
    void this.#iso; // brand check
    return undefined;
  }
  get year(): number {
    return this.#iso.year;
  }
  get month(): number {
    return this.#iso.month;
  }
  get monthCode(): string {
    return `M${String(this.#iso.month).padStart(2, '0')}`;
  }
  get day(): number {
    return this.#iso.day;
  }
  get dayOfWeek(): number {
    return dayOfWeek(this.#iso);
  }
  get dayOfYear(): number {
    return dayOfYear(this.#iso);
  }
  get weekOfYear(): number | undefined {
    return weekOfYear(this.#iso).week;
  }
  get yearOfWeek(): number | undefined {
    return weekOfYear(this.#iso).year;
  }
  get daysInWeek(): number {
    void this.#iso; // brand check
    return 7;
  }
  get daysInMonth(): number {
    return daysInMonth(this.#iso.year, this.#iso.month);
  }
  get daysInYear(): number {
    return isLeapYear(this.#iso.year) ? 366 : 365;
  }
  get monthsInYear(): number {
    void this.#iso; // brand check
    return 12;
  }
  get inLeapYear(): boolean {
    return isLeapYear(this.#iso.year);
  }

  with(dateLike: PlainDateFields, options: AssignmentOptions | undefined = undefined): PlainDate {
    const { year, month, day } = this.#iso;
    const like: unknown = dateLike;
    if (!isObject(like) || getSlots(like) || foreignCalendarId(like) !== undefined) {
      throw new TypeError('Expected an object with date fields');
    }
    if (like['calendar'] !== undefined) throw new TypeError('Unexpected field: calendar');
    if (like['timeZone'] !== undefined) throw new TypeError('Unexpected field: timeZone');
    const fields = readFields(like);
    if (Object.keys(fields).length === 0) throw new TypeError('No date fields given');
    const hasMonth = fields.month !== undefined || fields.monthCode !== undefined;
    const merged = { year, day, ...(hasMonth ? {} : { month }), ...fields };
    return dateFromFields(merged, getOverflow(options));
  }

  withCalendar(calendar: string | PlainDate): PlainDate {
    const { year, month, day } = this.#iso;
    return new PlainDate(year, month, day, toCalendarId(calendar));
  }

  add(duration: Duration | DurationLike | string, options: AssignmentOptions | undefined = undefined): PlainDate {
    return addDuration(this.#iso, this.#calendar, duration, options, 1);
  }

  subtract(duration: Duration | DurationLike | string, options: AssignmentOptions | undefined = undefined): PlainDate {
    return addDuration(this.#iso, this.#calendar, duration, options, -1);
  }

  until(
    other: PlainDate | PlainDateLike | string,
    options: PlainDateDifferenceOptions | undefined = undefined,
  ): Duration {
    return difference(this.#iso, this.#calendar, other, options, false);
  }

  since(
    other: PlainDate | PlainDateLike | string,
    options: PlainDateDifferenceOptions | undefined = undefined,
  ): Duration {
    return difference(this.#iso, this.#calendar, other, options, true);
  }

  equals(other: PlainDate | PlainDateLike | string): boolean {
    const iso = this.#iso;
    const that = toPlainDate(other);
    return compareISODate(iso, that.#iso) === 0 && this.#calendar === that.#calendar;
  }

  toString(options: PlainDateToStringOptions | undefined = undefined): string {
    const text = formatISODate(this.#iso);
    const show = getStringOption(
      getOptionsObject(options),
      'calendarName',
      ['auto', 'always', 'never', 'critical'],
      'auto',
    );
    if (show === 'never' || (show === 'auto' && this.#calendar === 'iso8601')) return text;
    return `${text}[${show === 'critical' ? '!' : ''}u-ca=${this.#calendar}]`;
  }

  toJSON(): string {
    return formatISODate(this.#iso);
  }

  valueOf(): never {
    throw new TypeError('Use Temporal.PlainDate.compare() to compare dates');
  }
}
