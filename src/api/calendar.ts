/** Calendar identifiers taken from arguments. */
import { canonicalizeCalendar } from '../core/calendars.js';
import { parseCalendarString } from '../core/parse.js';
import { foreignCalendarId, getStringOption, isObject } from './abstract-ops.js';
import { plainDateSlots } from './plain-date.js';
import { plainDateTimeSlots } from './plain-date-time.js';
import { plainMonthDaySlots } from './plain-month-day.js';
import { plainTimeSlot } from './plain-time.js';
import { plainYearMonthSlots } from './plain-year-month.js';
import { zonedSlots } from './zoned-date-time.js';

export type ShowCalendar = 'auto' | 'always' | 'never' | 'critical';

/** Calendar of one of our own objects, without going through its observable getters */
const ownCalendar = (value: object): string | undefined =>
  (plainDateSlots(value) ?? plainDateTimeSlots(value) ?? zonedSlots(value) ?? plainYearMonthSlots(value) ??
    plainMonthDaySlots(value))?.calendar;

/** For constructors, which take an identifier and nothing else */
export function calendarArgument(value: unknown): string {
  if (value === undefined) return 'iso8601';
  if (typeof value !== 'string') throw new TypeError('Calendar must be a string');
  return canonicalizeCalendar(value);
}

/** ToTemporalCalendarIdentifier */
export function toCalendarId(value: unknown): string {
  if (isObject(value)) {
    const id = ownCalendar(value) ?? foreignCalendarId(value);
    if (id !== undefined) return canonicalizeCalendar(id);
  }
  if (typeof value !== 'string') throw new TypeError('Calendar must be a string');
  return canonicalizeCalendar(parseCalendarString(value));
}

/** GetTemporalCalendarIdentifierWithISODefault */
export function bagCalendar(bag: Record<PropertyKey, unknown>): string {
  const id = ownCalendar(bag) ?? foreignCalendarId(bag);
  if (id !== undefined) return canonicalizeCalendar(id);
  const calendar = bag['calendar'];
  return calendar === undefined ? 'iso8601' : toCalendarId(calendar);
}

/** IsPartialTemporalObject: what with() accepts */
export function checkPartial(value: unknown): asserts value is Record<PropertyKey, unknown> {
  if (!isObject(value) || ownCalendar(value) || plainTimeSlot(value) || foreignCalendarId(value) !== undefined) {
    throw new TypeError('Expected a plain object with fields');
  }
  if (value['calendar'] !== undefined) throw new TypeError('Unexpected field: calendar');
  if (value['timeZone'] !== undefined) throw new TypeError('Unexpected field: timeZone');
}

export function getShowCalendar(options: Record<PropertyKey, unknown>): ShowCalendar {
  return getStringOption(options, 'calendarName', ['auto', 'always', 'never', 'critical'], 'auto');
}

export function formatCalendar(calendar: string, show: ShowCalendar): string {
  if (show === 'never' || (show === 'auto' && calendar === 'iso8601')) return '';
  return `[${show === 'critical' ? '!' : ''}u-ca=${calendar}]`;
}
