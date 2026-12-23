import type { ISODateTime } from '../core/datetime.js';
import { dateTimeAt } from '../core/timezone.js';
import { NS_PER } from '../core/units.js';
import { Instant } from './instant.js';
import { createPlainDate, type PlainDate } from './plain-date.js';
import { createPlainDateTime, type PlainDateTime } from './plain-date-time.js';
import { createPlainTime, type PlainTime } from './plain-time.js';
import { toTimeZoneId } from './time-zone.js';
import { createZonedDateTime, type ZonedDateTime } from './zoned-date-time.js';
import type { Temporal as Api } from '../types.js';

/** SystemUTCEpochNanoseconds. JavaScript offers no wall clock finer than the millisecond. */
const systemNs = (): bigint => BigInt(Date.now()) * NS_PER.millisecond;

/** SystemTimeZoneIdentifier. Asked every time, since it changes when the user travels. */
const systemZone = (): string => toTimeZoneId(new Intl.DateTimeFormat().resolvedOptions().timeZone);

const toZone = (timeZone: unknown): string => (timeZone === undefined ? systemZone() : toTimeZoneId(timeZone));

function localNow(timeZone: unknown): ISODateTime {
  const zone = toZone(timeZone);
  return dateTimeAt(zone, systemNs());
}

// Optional parameters are written `x = undefined` so that `length` matches the spec.
export const Now = {
  /** The time zone of the system */
  timeZoneId(): string {
    return systemZone();
  },
  instant(): Instant {
    return new Instant(systemNs());
  },
  plainDateTimeISO(timeZone: Api.TimeZoneLike | undefined = undefined): PlainDateTime {
    return createPlainDateTime(localNow(timeZone), 'iso8601');
  },
  zonedDateTimeISO(timeZone: Api.TimeZoneLike | undefined = undefined): ZonedDateTime {
    const zone = toZone(timeZone);
    return createZonedDateTime(systemNs(), zone, 'iso8601');
  },
  plainDateISO(timeZone: Api.TimeZoneLike | undefined = undefined): PlainDate {
    return createPlainDate(localNow(timeZone).date, 'iso8601');
  },
  plainTimeISO(timeZone: Api.TimeZoneLike | undefined = undefined): PlainTime {
    return createPlainTime(localNow(timeZone).time);
  },
};
for (const name of Object.keys(Now)) Object.defineProperty(Now, name, { enumerable: false });
Object.defineProperty(Now, Symbol.toStringTag, { value: 'Temporal.Now', configurable: true });
