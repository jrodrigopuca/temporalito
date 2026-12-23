/**
 * The spec makes iterating an internal array unobservable, but for...of, spread and [a, b] patterns call
 * Array.prototype[Symbol.iterator], which a page may have replaced. Hence the loops by index in src.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Temporal as T } from 'temporalito/implementation';

const zoned = () => T.ZonedDateTime.from('2024-03-31T00:00+01:00[Europe/Madrid][u-ca=iso8601]');
const cases = {
  duration: () => T.Duration.from('PT1.5H').add({ minutes: 1 }).round({ largestUnit: 'day', relativeTo: '2024-01-01' }),
  total: () => T.Duration.from({ days: 40 }).total({ unit: 'month', relativeTo: '2024-01-01' }),
  instant: () => T.Instant.from('2024-01-01T00:00Z').round('hour').toString({ timeZone: 'Europe/Madrid' }),
  date: () => T.PlainDate.from('2024-01-31').with({ day: 2 }).until('2025-01-01', { smallestUnit: 'month' }),
  time: () => T.PlainTime.from('10:30').with({ hour: 2 }).round('hour'),
  dateTime: () => T.PlainDateTime.from('2024-01-31T10:30').add('P1M').toString({ smallestUnit: 'second' }),
  yearMonth: () => T.PlainYearMonth.from('2024-01').since('2023-05', { largestUnit: 'year' }),
  monthDay: () => T.PlainMonthDay.from({ month: 2, day: 29 }).toPlainDate({ year: 2023 }),
  zoned: () => zoned().with({ hour: 5 }).until('2024-12-31[Europe/Madrid]', { largestUnit: 'month', smallestUnit: 'day' }),
  zonedRound: () => zoned().round('day').getTimeZoneTransition('next').toString(),
  now: () => T.Now.zonedDateTimeISO().toPlainDate(),
};

test('a patched Array.prototype[Symbol.iterator] is never called', () => {
  const original = Array.prototype[Symbol.iterator];
  const failed = [];
  const names = Object.keys(cases);
  for (let i = 0; i < names.length; i++) {
    let calls = 0;
    Array.prototype[Symbol.iterator] = function () { calls++; return Reflect.apply(original, this, []); };
    try {
      cases[names[i]]();
    } finally {
      Array.prototype[Symbol.iterator] = original;
    }
    if (calls) failed.push(names[i]);
  }
  assert.deepEqual(failed, []);
});
