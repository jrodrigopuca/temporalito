/** Always our implementation, even where Temporal is native. */
import { Duration } from './api/duration.js';
import { Instant } from './api/instant.js';
import { Now } from './api/now.js';
import { PlainDate } from './api/plain-date.js';
import { PlainDateTime } from './api/plain-date-time.js';
import { PlainMonthDay } from './api/plain-month-day.js';
import { PlainTime } from './api/plain-time.js';
import { PlainYearMonth } from './api/plain-year-month.js';
import { ZonedDateTime } from './api/zoned-date-time.js';
import type { Temporal as Api } from './types.js';

export const Temporal: typeof Api = {
  Duration, Instant, Now, PlainDate, PlainDateTime, PlainMonthDay, PlainTime, PlainYearMonth, ZonedDateTime,
};
Object.defineProperty(Temporal, Symbol.toStringTag, { value: 'Temporal', configurable: true });
for (const name of Object.keys(Temporal)) Object.defineProperty(Temporal, name, { enumerable: false });
