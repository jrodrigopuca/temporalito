/** The public types, under the names of TypeScript's own lib.esnext.temporal, so that code can move between the two. */
import type { Duration, DurationLike as DurationFields } from './duration.js';
import type { Instant } from './instant.js';
import type { ZonedDateTime } from './zoned-date-time.js';

export type { Duration, Instant, ZonedDateTime };
export type { ZonedArgument as ZonedDateTimeLike } from './zoned-date-time.js';
export type { CalendarLike, DateArgument as PlainDateLike, PlainDate } from './plain-date.js';
export type { DateTimeArgument as PlainDateTimeLike, PlainDateTime } from './plain-date-time.js';
export type { MonthDayArgument as PlainMonthDayLike, PlainMonthDay } from './plain-month-day.js';
export type { PlainTime, TimeArgument as PlainTimeLike } from './plain-time.js';
export type { PlainYearMonth, YearMonthArgument as PlainYearMonthLike } from './plain-year-month.js';
export type { TimeZoneLike } from './time-zone.js';
export type DurationLike = Duration | DurationFields | string;
export type InstantLike = Instant | ZonedDateTime | string;
