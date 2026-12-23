/** Always our implementation, even where Temporal is native. */
import { Duration } from './api/duration.js';
import { Instant } from './api/instant.js';
import { Now } from './api/now.js';
import { PlainDate } from './api/plain-date.js';
import { PlainDateTime } from './api/plain-date-time.js';
import { PlainMonthDay } from './api/plain-month-day.js';
import { PlainTime } from './api/plain-time.js';
import { PlainYearMonth } from './api/plain-year-month.js';
import type * as Types from './api/types.js';
import { ZonedDateTime } from './api/zoned-date-time.js';

const Temporal = {
  Duration, Instant, Now, PlainDate, PlainDateTime, PlainMonthDay, PlainTime, PlainYearMonth, ZonedDateTime,
};
Object.defineProperty(Temporal, Symbol.toStringTag, { value: 'Temporal', configurable: true });
for (const name of Object.keys(Temporal)) Object.defineProperty(Temporal, name, { enumerable: false });

/** Lets `Temporal.PlainDate` be written as a type. Only aliases fit here: a namespace with values would clash. */
declare namespace Temporal {
  type CalendarLike = Types.CalendarLike;
  type Duration = Types.Duration;
  type DurationLike = Types.DurationLike;
  type Instant = Types.Instant;
  type InstantLike = Types.InstantLike;
  type PlainDate = Types.PlainDate;
  type PlainDateLike = Types.PlainDateLike;
  type PlainDateTime = Types.PlainDateTime;
  type PlainDateTimeLike = Types.PlainDateTimeLike;
  type PlainMonthDay = Types.PlainMonthDay;
  type PlainMonthDayLike = Types.PlainMonthDayLike;
  type PlainTime = Types.PlainTime;
  type PlainTimeLike = Types.PlainTimeLike;
  type PlainYearMonth = Types.PlainYearMonth;
  type PlainYearMonthLike = Types.PlainYearMonthLike;
  type TimeZoneLike = Types.TimeZoneLike;
  type ZonedDateTime = Types.ZonedDateTime;
  type ZonedDateTimeLike = Types.ZonedDateTimeLike;
}

export { Temporal };
