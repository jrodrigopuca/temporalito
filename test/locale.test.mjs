/** toLocaleString. The texts come from the engine's Intl, so most checks are against Intl itself. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Temporal } from 'temporalito/implementation';
import { Native, randomizer, skip } from './parity.mjs';

const { Instant, PlainDate, PlainDateTime, PlainMonthDay, PlainTime, PlainYearMonth, ZonedDateTime } = Temporal;
const DATE = new Date('2024-07-05T21:07:08Z');
const intl = (locale, options) => DATE.toLocaleString(locale, { timeZone: 'UTC', ...options });
const date = { year: 'numeric', month: 'numeric', day: 'numeric' };
const time = { hour: 'numeric', minute: 'numeric', second: 'numeric' };
const iso = { calendar: 'iso8601' };

test('each class shows what it has by default', () => {
  for (const locale of ['en-US', 'es', 'de', 'ja', 'ar-EG']) {
    assert.equal(PlainDate.from('2024-07-05').toLocaleString(locale), intl(locale, date));
    assert.equal(PlainTime.from('21:07:08').toLocaleString(locale), intl(locale, time));
    assert.equal(PlainDateTime.from('2024-07-05T21:07:08').toLocaleString(locale), intl(locale, { ...date, ...time }));
    assert.equal(PlainYearMonth.from('2024-07').toLocaleString(locale, iso), intl(locale, { ...iso, year: 'numeric', month: 'numeric' }));
    assert.equal(PlainMonthDay.from('07-05').toLocaleString(locale, iso), intl(locale, { ...iso, month: 'numeric', day: 'numeric' }));
    assert.equal(Instant.from('2024-07-05T21:07:08Z').toLocaleString(locale, { timeZone: 'Asia/Tokyo' }),
      intl(locale, { ...date, ...time, timeZone: 'Asia/Tokyo' }));
    assert.equal(ZonedDateTime.from('2024-07-05T23:07:08[Europe/Madrid]').toLocaleString(locale),
      intl(locale, { ...date, ...time, timeZone: 'Europe/Madrid', timeZoneName: 'short' }));
  }
});

test('styles leave out what a class does not have', () => {
  assert.equal(PlainDate.from('2024-07-05').toLocaleString('es', { dateStyle: 'full' }), 'viernes, 5 de julio de 2024');
  // Not the longer styles: ICU has no month names for the ISO calendar and leaves a blank, as native Temporal does
  assert.match(PlainYearMonth.from('2024-07').toLocaleString('es', { dateStyle: 'short', ...iso }), /^(20)?24-0?7$/);
  assert.match(PlainMonthDay.from('07-05').toLocaleString('es', { dateStyle: 'short', ...iso }), /^0?7-0?5$/);
  assert.equal(PlainTime.from('21:07:08').toLocaleString('es', { timeStyle: 'full' }), '21:07:08');
});

test('plain classes ignore the time zone', () => {
  const options = { timeZone: 'Pacific/Kiritimati' };
  assert.equal(PlainDate.from('2024-07-05').toLocaleString('en-US', options), '7/5/2024');
  assert.equal(PlainTime.from('21:07:08').toLocaleString('de', options), '21:07:08');
});

test('options that do not apply', () => {
  assert.throws(() => PlainDate.from('2024-07-05').toLocaleString('en', { timeStyle: 'short' }), TypeError);
  assert.throws(() => PlainDate.from('2024-07-05').toLocaleString('en', { hour: 'numeric' }), TypeError);
  assert.throws(() => PlainTime.from('10:00').toLocaleString('en', { dateStyle: 'short' }), TypeError);
  assert.throws(() => ZonedDateTime.from('2024-07-05[UTC]').toLocaleString('en', { timeZone: 'UTC' }), TypeError);
  assert.throws(() => PlainDate.from('2024-07-05').toLocaleString('en', { timeZone: 'Nope' }), RangeError);
  // The gregorian calendar of most languages does not count: a date without a day cannot be converted
  assert.throws(() => PlainYearMonth.from('2024-07').toLocaleString('en'), RangeError);
});

test('the same as native in the usual cases', { skip }, () => {
  const { random, pick, date: anyDate, time: anyTime } = randomizer(402);
  // V8 loses the padding of the hour when it formats Temporal objects, but not dates
  const outcome = (run) => {
    try {
      return run().replace(/\b0(?=\d)/g, '');
    } catch (error) {
      return error.name;
    }
  };
  let succeeded = 0;
  for (let i = 0; i < 3000; i++) {
    const styles = ['full', 'long', 'medium', 'short', undefined, undefined];
    const options = random(0, 1)
      ? { dateStyle: pick(styles), timeStyle: pick(styles) }
      : { year: pick(['numeric', undefined]), month: pick(['long', 'short', 'numeric', undefined]), day: pick(['numeric', undefined]),
        ...pick([{}, { hour: 'numeric' }, { hour: 'numeric', minute: '2-digit' }]) };
    options.calendar = pick([undefined, 'iso8601']);
    options.timeZone = pick([undefined, undefined, 'Asia/Tokyo', 'Nope']);
    const locale = pick(['en-US', 'en-GB', 'es', 'de']);
    const text = `${anyDate()}T${anyTime()}`;
    for (const [type, suffix] of [['PlainDate', ''], ['PlainDateTime', ''], ['PlainTime', ''], ['PlainYearMonth', ''],
      ['PlainMonthDay', ''], ['Instant', 'Z'], ['ZonedDateTime', '[Europe/Madrid]']]) {
      const [ours, native] = [Temporal, Native].map((T) =>
        outcome(() => T[type].from(text + suffix).toLocaleString(locale, options)));
      assert.equal(ours, native, `${type} ${text} ${locale} ${JSON.stringify(options)}`);
      if (!/Error$/.test(ours)) succeeded++;
    }
  }
  assert.ok(succeeded > 8000, `too few successful comparisons: ${succeeded}`);
});
