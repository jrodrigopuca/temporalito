import { canonicalizeCalendar } from '../core/calendars.js';
import { balanceDateTime, type ISODateTime } from '../core/datetime.js';
import { ZERO_DURATION, fromInternal, negate, toInternal } from '../core/duration.js';
import { checkEpochNs } from '../core/instant.js';
import { addDays, formatISODate, type Overflow } from '../core/iso.js';
import { formatOffset, parseDateTime, parseOffset, type ParsedDateTime } from '../core/parse.js';
import {
  divideToNumber, floorDivide, negateRoundingMode, roundAsIfPositive, roundToIncrement,
} from '../core/rounding.js';
import {
  formatTime, nsToTime, precisionStep, regulateTime, roundTimeOfDay, timeToNs, type TimeFields, type TimeUnit,
} from '../core/time.js';
import {
  dateTimeAt, formatOffsetAt, instantFor, nextTransition, offsetAt, previousTransition, sameZone, startOfDay,
  type Disambiguation,
} from '../core/timezone.js';
import { NS_PER, isDateUnit, type Unit } from '../core/units.js';
import {
  addZoned, differenceZonedWithRounding, interpretOffset, type OffsetOption, type Zoned,
} from '../core/zoned.js';
import {
  foreignCalendarId, foreignTimeZoneId, getDifferenceSettings, getFractionalDigits,
  getOptionsObject, getOverflow, getRoundingMode, getStringOption, getUnitOption, isObject, optionsOrShorthand,
  toOffsetString, toPrecision,
} from './abstract-ops.js';
import {
  bagCalendar, calendarArgument, checkPartial, formatCalendar, getShowCalendar, toCalendarId,
} from './calendar.js';
import { createDuration, toDurationFields, type Duration } from './duration.js';
import {
  DATE_GETTERS, DATE_TIME_FIELDS, TIME_GETTERS, completeTime, dateFromFields, defineGetters, mergeDate, nameClass,
  readFields, readSomeFields, toFields, type DateFields, type DateGetters, type PartialTime,
} from './fields.js';
import { Instant, toBigInt } from './instant.js';
import { createPlainDate, type PlainDate } from './plain-date.js';
import { createPlainDateTime, getRoundOptions, type DateTimeSlots, type PlainDateTime } from './plain-date-time.js';
import { createPlainTime, toTime, type PlainTime } from './plain-time.js';
import { timeZoneArgument, toTimeZoneId } from './time-zone.js';
import { formatExact } from './locale.js';
import type { Temporal as Api } from '../types.js';


interface Slots extends Zoned {
  readonly calendar: string;
}

// Assigned from inside the class, the only place that can see the private slots.
let getSlots: (value: object) => Slots | undefined;
let getLocal: (value: object) => ISODateTime;
export const zonedSlots = (value: object): Slots | undefined => getSlots(value);

/** What a ZonedDateTime of ours has in common with a PlainDateTime */
export function zonedLocalSlots(value: object): DateTimeSlots | undefined {
  const slots = getSlots(value);
  if (!slots) return undefined;
  const dateTime = getLocal(value);
  return { dateTime, date: dateTime.date, calendar: slots.calendar };
}

/** A ZonedDateTime made by another implementation, which has no `timeZone` property to be read as a bag */
export function foreignZoned(value: Record<PropertyKey, unknown>): Slots | undefined {
  const zone = foreignTimeZoneId(value);
  if (zone === undefined) return undefined;
  const epochNs = value['epochNanoseconds'];
  if (typeof epochNs !== 'bigint') throw new TypeError('Expected a Temporal.ZonedDateTime');
  return {
    epochNs: checkEpochNs(epochNs),
    zone: toTimeZoneId(zone),
    calendar: canonicalizeCalendar(foreignCalendarId(value) ?? 'iso8601'),
  };
}

export function createZonedDateTime(epochNs: bigint, zone: string, calendar: string): ZonedDateTime {
  return new ZonedDateTime(epochNs, zone, calendar);
}

export function getDisambiguation(options: Record<PropertyKey, unknown>): Disambiguation {
  return getStringOption(options, 'disambiguation', ['compatible', 'earlier', 'later', 'reject'], 'compatible');
}

function getOffsetOption(options: Record<PropertyKey, unknown>, fallback: OffsetOption): OffsetOption {
  return getStringOption(options, 'offset', ['prefer', 'use', 'ignore', 'reject'], fallback);
}

/** In the order in which the spec reads them */
function getZonedOptions(options: unknown, defaultOffset: OffsetOption) {
  const bag = getOptionsObject(options);
  const disambiguation = getDisambiguation(bag);
  const offset = getOffsetOption(bag, defaultOffset);
  return { disambiguation, offset, overflow: getOverflow(bag) };
}

// In alphabetical order, which is the order in which the spec reads.
const { second, year, ...BEFORE_OFFSET } = DATE_TIME_FIELDS;
const LOCAL_FIELDS = { ...BEFORE_OFFSET, offset: toOffsetString, second, year };
export const ZONED_FIELDS = { ...BEFORE_OFFSET, offset: toOffsetString, second, timeZone: (value: unknown) => toTimeZoneId(value), year };

/** The instant that a bag stands for. */
export function zonedFromFields(fields: DateFields & PartialTime & { offset?: string }, zone: string,
  calendar: string, overflow: Overflow, disambiguation: Disambiguation, offsetOption: OffsetOption): bigint {
  const date = dateFromFields(fields, calendar, overflow);
  const time = timeToNs(regulateTime(completeTime(fields), overflow));
  const offset = fields.offset === undefined ? undefined : { ns: parseOffset(fields.offset), inMinutes: false };
  return interpretOffset(date, time, offset, zone, disambiguation, offsetOption);
}

/** The instant that a string stands for */
export function zonedFromParsed({ date, time, utc, offset }: ParsedDateTime, zone: string,
  disambiguation: Disambiguation, offsetOption: OffsetOption): bigint {
  const ns = time && timeToNs(time);
  // "Z" gives the exact time, whatever the option says
  if (utc) return interpretOffset(date, ns, { ns: 0n, inMinutes: false }, zone, disambiguation, 'use');
  const given = offset === undefined
    ? undefined
    : { ns: parseOffset(offset), inMinutes: offset.replace(/[.,].*|\D/g, '').length < 6 };
  return interpretOffset(date, ns, given, zone, disambiguation, offsetOption);
}

/** ToTemporalZonedDateTime, without creating the object */
function toZoned(item: unknown, options: unknown = undefined): Slots {
  if (isObject(item)) {
    const existing = getSlots(item) ?? foreignZoned(item);
    if (existing) {
      getZonedOptions(options, 'reject');
      return existing;
    }
    const calendar = bagCalendar(item);
    const fields = readFields(item, ZONED_FIELDS, calendar);
    const zone = fields.timeZone;
    if (zone === undefined) throw new TypeError('Missing field: timeZone');
    const { overflow, disambiguation, offset } = getZonedOptions(options, 'reject');
    return { epochNs: zonedFromFields(fields, zone, calendar, overflow, disambiguation, offset), zone, calendar };
  }
  if (typeof item !== 'string') throw new TypeError('Expected a string or an object');
  const parsed = parseDateTime(item);
  if (parsed?.zone === undefined) {
    throw new RangeError(`Invalid Temporal.ZonedDateTime string, which needs a time zone in brackets: ${item}`);
  }
  const zone = toTimeZoneId(parsed.zone);
  const calendar = canonicalizeCalendar(parsed.calendar ?? 'iso8601');
  const { disambiguation, offset } = getZonedOptions(options, 'reject');
  return { epochNs: zonedFromParsed(parsed, zone, disambiguation, offset), zone, calendar };
}

/** AddDurationToZonedDateTime */
function addDuration(slots: Slots, duration: unknown, options: unknown, subtract: boolean): ZonedDateTime {
  const fields = toDurationFields(duration);
  const overflow = getOverflow(options);
  const epochNs = addZoned(slots, toInternal(subtract ? negate(fields) : fields), overflow);
  return createZonedDateTime(epochNs, slots.zone, slots.calendar);
}

/** DifferenceTemporalZonedDateTime */
function difference(slots: Slots, item: unknown, options: unknown, since: boolean): Duration {
  const other = toZoned(item);
  if (other.calendar !== slots.calendar) throw new RangeError('Calendars do not match');
  const settings = getDifferenceSettings(options, 'datetime', 'nanosecond', 'hour');
  const { largestUnit } = settings;
  const inDates = isDateUnit(largestUnit);
  if (inDates && !sameZone(slots.zone, other.zone)) {
    throw new RangeError('Days and larger units can only be counted within one time zone');
  }
  if (slots.epochNs === other.epochNs) return createDuration(ZERO_DURATION);
  const mode = since ? negateRoundingMode(settings.mode) : settings.mode;
  const duration = differenceZonedWithRounding(slots, other.epochNs, { ...settings, mode });
  const fields = fromInternal(duration, inDates ? 'hour' : largestUnit);
  return createDuration(since ? negate(fields) : fields);
}

export interface ZonedDateTime extends DateGetters, TimeFields {}

// Optional parameters are written `x = undefined` so that `length` matches the spec.
export class ZonedDateTime {
  readonly #slots: Slots;
  #local: ISODateTime | undefined;

  static {
    getSlots = (value) => (#slots in value ? value.#slots : undefined);
    getLocal = (value) => {
      const self = value as ZonedDateTime;
      // Worked out once: nearly every getter needs it
      return (self.#local ??= dateTimeAt(self.#slots.zone, self.#slots.epochNs));
    };
    nameClass(this, 'ZonedDateTime');
    defineGetters(this.prototype, DATE_GETTERS, (self) => ({ ...getLocal(self), calendar: getSlots(self)!.calendar }));
    defineGetters(this.prototype, TIME_GETTERS, (self) => nsToTime(getLocal(self).time));
  }

  declare readonly [Symbol.toStringTag]: 'Temporal.ZonedDateTime';

  constructor(epochNanoseconds: bigint, timeZone: string, calendar: string | undefined = undefined) {
    const epochNs = checkEpochNs(toBigInt(epochNanoseconds));
    const zone = timeZoneArgument(timeZone);
    this.#slots = { epochNs, zone, calendar: calendarArgument(calendar) };
  }

  static from(item: Api.ZonedDateTimeLike, options: Api.ZonedDateTimeFromOptions | undefined = undefined): ZonedDateTime {
    const { epochNs, zone, calendar } = toZoned(item, options);
    return createZonedDateTime(epochNs, zone, calendar);
  }

  /** By exact time, whatever the time zones */
  static compare(one: Api.ZonedDateTimeLike, two: Api.ZonedDateTimeLike): -1 | 0 | 1 {
    const a = toZoned(one).epochNs;
    const b = toZoned(two).epochNs;
    return a < b ? -1 : a > b ? 1 : 0;
  }

  get calendarId(): string {
    return this.#slots.calendar;
  }
  get timeZoneId(): string {
    return this.#slots.zone;
  }
  get epochMilliseconds(): number {
    return Number(floorDivide(this.#slots.epochNs, NS_PER.millisecond));
  }
  get epochNanoseconds(): bigint {
    return this.#slots.epochNs;
  }
  /** 24, except on the days when the clock changes */
  get hoursInDay(): number {
    const { zone } = this.#slots;
    const { date } = getLocal(this);
    return divideToNumber(startOfDay(zone, addDays(date, 1)) - startOfDay(zone, date), NS_PER.hour);
  }
  get offsetNanoseconds(): number {
    const { zone, epochNs } = this.#slots;
    return Number(offsetAt(zone, epochNs));
  }
  get offset(): string {
    const { zone, epochNs } = this.#slots;
    return formatOffset(offsetAt(zone, epochNs));
  }

  with(
    like: Api.PartialTemporalLike<Api.ZonedDateTimeLikeObject>,
    options: Api.ZonedDateTimeFromOptions | undefined = undefined,
  ): ZonedDateTime {
    const { zone, epochNs, calendar } = this.#slots;
    checkPartial(like);
    const local = getLocal(this);
    const changes = readSomeFields(like, LOCAL_FIELDS, calendar);
    const { overflow, disambiguation, offset } = getZonedOptions(options, 'prefer');
    const fields = {
      ...mergeDate(toFields(local.date, calendar), changes),
      ...completeTime(changes, nsToTime(local.time)),
      offset: changes.offset ?? formatOffset(offsetAt(zone, epochNs)),
    };
    return createZonedDateTime(zonedFromFields(fields, zone, calendar, overflow, disambiguation, offset), zone, calendar);
  }

  /** The start of the day unless a time is given */
  withPlainTime(time: Api.PlainTimeLike | undefined = undefined): ZonedDateTime {
    const { zone, calendar } = this.#slots;
    const { date } = getLocal(this);
    const epochNs =
      time === undefined ? startOfDay(zone, date) : instantFor(zone, { date, time: toTime(time) }, 'compatible');
    return createZonedDateTime(epochNs, zone, calendar);
  }

  /** The same instant, elsewhere */
  withTimeZone(timeZone: Api.TimeZoneLike): ZonedDateTime {
    const { epochNs, calendar } = this.#slots;
    return createZonedDateTime(epochNs, toTimeZoneId(timeZone), calendar);
  }

  withCalendar(calendar: Api.CalendarLike): ZonedDateTime {
    const { epochNs, zone } = this.#slots;
    return createZonedDateTime(epochNs, zone, toCalendarId(calendar));
  }

  add(duration: Api.DurationLike, options: Api.OverflowOptions | undefined = undefined): ZonedDateTime {
    return addDuration(this.#slots, duration, options, false);
  }

  subtract(
    duration: Api.DurationLike,
    options: Api.OverflowOptions | undefined = undefined,
  ): ZonedDateTime {
    return addDuration(this.#slots, duration, options, true);
  }

  until(other: Api.ZonedDateTimeLike, options: Api.RoundingOptionsWithLargestUnit<Unit> | undefined = undefined): Duration {
    return difference(this.#slots, other, options, false);
  }

  since(other: Api.ZonedDateTimeLike, options: Api.RoundingOptionsWithLargestUnit<Unit> | undefined = undefined): Duration {
    return difference(this.#slots, other, options, true);
  }

  round(roundTo: Api.RoundingOptions<'day' | TimeUnit> | 'day' | 'days' | TimeUnit | `${TimeUnit}s`): ZonedDateTime {
    const { epochNs, zone, calendar } = this.#slots;
    const { increment, mode, unit } = getRoundOptions(roundTo);
    if (unit === 'nanosecond' && increment === 1) return createZonedDateTime(epochNs, zone, calendar);
    const { date, time } = getLocal(this);
    let result: bigint;
    if (unit === 'day') {
      const start = startOfDay(zone, date);
      const length = startOfDay(zone, addDays(date, 1)) - start;
      // The clock may go back to a day after the next one has begun: such times still count as the end of theirs
      const progress = epochNs - start < length ? epochNs - start : length - 1n;
      result = checkEpochNs(start + roundToIncrement(progress, length, mode));
    } else {
      const local = balanceDateTime(date, roundTimeOfDay(time, increment, unit, mode));
      // Keeping the offset, if still possible, tells apart the two halves of a repeated hour
      const offset = { ns: offsetAt(zone, epochNs), inMinutes: false };
      result = interpretOffset(local.date, local.time, offset, zone, 'compatible', 'prefer');
    }
    return createZonedDateTime(result, zone, calendar);
  }

  /** Whether instant, time zone and calendar are all the same */
  equals(other: Api.ZonedDateTimeLike): boolean {
    const { epochNs, zone, calendar } = this.#slots;
    const that = toZoned(other);
    return epochNs === that.epochNs && sameZone(zone, that.zone) && calendar === that.calendar;
  }

  startOfDay(): ZonedDateTime {
    const { zone, calendar } = this.#slots;
    return createZonedDateTime(startOfDay(zone, getLocal(this).date), zone, calendar);
  }

  /** The nearest clock change, or null if there is none in that direction */
  getTimeZoneTransition(
    direction: 'next' | 'previous' | { direction: 'next' | 'previous' },
  ): ZonedDateTime | null {
    const { epochNs, zone, calendar } = this.#slots;
    const option = getStringOption(optionsOrShorthand(direction, 'direction'), 'direction', ['next', 'previous', ''], '');
    if (option === '') throw new RangeError('direction must be "next" or "previous"');
    const transition = (option === 'next' ? nextTransition : previousTransition)(zone, epochNs);
    return transition === null ? null : createZonedDateTime(transition, zone, calendar);
  }

  toInstant(): Instant {
    return new Instant(this.#slots.epochNs);
  }

  toPlainDate(): PlainDate {
    const { calendar } = this.#slots;
    return createPlainDate(getLocal(this).date, calendar);
  }

  toPlainTime(): PlainTime {
    void this.#slots; // brand check
    return createPlainTime(getLocal(this).time);
  }

  toPlainDateTime(): PlainDateTime {
    const { calendar } = this.#slots;
    return createPlainDateTime(getLocal(this), calendar);
  }

  toString(options: Api.ZonedDateTimeToStringOptions | undefined = undefined): string {
    const { epochNs, zone, calendar } = this.#slots;
    const bag = getOptionsObject(options);
    const showCalendar = getShowCalendar(bag);
    const digits = getFractionalDigits(bag);
    const showOffset = getStringOption(bag, 'offset', ['auto', 'never'], 'auto');
    const mode = getRoundingMode(bag, 'trunc');
    const unit = getUnitOption(bag, 'smallestUnit');
    const showZone = getStringOption(bag, 'timeZoneName', ['auto', 'never', 'critical'], 'auto');
    const precision = toPrecision({ digits, mode, unit });
    const rounded = roundAsIfPositive(epochNs, precisionStep(precision), mode);
    const { date, time } = dateTimeAt(zone, rounded);
    return [
      `${formatISODate(date)}T${formatTime(time, precision)}`,
      showOffset === 'never' ? '' : formatOffsetAt(zone, rounded),
      showZone === 'never' ? '' : `[${showZone === 'critical' ? '!' : ''}${zone}]`,
      formatCalendar(calendar, showCalendar),
    ].join('');
  }

  toLocaleString(
    locales: Intl.LocalesArgument = undefined,
    options: Api.ZonedDateTimeToLocaleStringOptions | undefined = undefined,
  ): string {
    const { epochNs, zone, calendar } = this.#slots;
    return formatExact(epochNs, zone, calendar, locales, options);
  }

  toJSON(): string {
    void this.#slots; // brand check
    return ZonedDateTime.prototype.toString.call(this);
  }

  valueOf(): never {
    throw new TypeError('Use Temporal.ZonedDateTime.compare() to compare dates and times');
  }
}
