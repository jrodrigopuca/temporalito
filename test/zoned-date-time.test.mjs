import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Temporal } from 'temporalito/implementation';

const { Duration, Instant, PlainDate, PlainDateTime, ZonedDateTime } = Temporal;
const zoned = (text, options) => ZonedDateTime.from(text, options);

test('a day is not always 24 hours', () => {
  const before = zoned('2024-03-30T12:00[Europe/Madrid]');
  assert.equal(before.add({ days: 1 }).toString(), '2024-03-31T12:00:00+02:00[Europe/Madrid]');
  assert.equal(before.add({ hours: 24 }).toString(), '2024-03-31T13:00:00+02:00[Europe/Madrid]');
  assert.equal(before.until('2024-03-31T12:00[Europe/Madrid]').toString(), 'PT23H');
  assert.equal(before.until('2024-03-31T12:00[Europe/Madrid]', { largestUnit: 'day' }).toString(), 'P1D');
  assert.equal(before.hoursInDay, 24);
  assert.equal(before.add({ days: 1 }).hoursInDay, 23);
  assert.equal(zoned('2024-10-27[Europe/Madrid]').hoursInDay, 25);
});

test('days that do not start at midnight, or do not exist', () => {
  // Brazil used to skip midnight
  assert.equal(zoned('2018-11-04[America/Sao_Paulo]').toString(), '2018-11-04T01:00:00-02:00[America/Sao_Paulo]');
  assert.equal(PlainDate.from('2018-11-04').toZonedDateTime('America/Sao_Paulo').hour, 1);
  // Samoa skipped December 30
  assert.equal(zoned('2011-12-29T12:00[Pacific/Apia]').add({ days: 1 }).toString(), '2011-12-31T12:00:00+14:00[Pacific/Apia]');
});

test('counting days across a day that does not exist', () => {
  // Going back one day from the end lands on December 30, which is read as the 31st, after the end
  const duration = zoned('2011-12-28T12:00[Pacific/Apia]').until('2011-12-31T11:00[Pacific/Apia]', { largestUnit: 'day' });
  assert.equal(duration.toString(), 'P1DT23H');
});

test('an offset that contradicts the time zone', () => {
  const text = '2024-07-01T12:00+01:00[Europe/Madrid]';
  assert.throws(() => zoned(text), RangeError);
  assert.equal(zoned(text, { offset: 'use' }).hour, 13);
  assert.equal(zoned(text, { offset: 'ignore' }).hour, 12);
  // It tells apart the two halves of a repeated hour
  assert.equal(zoned('2024-10-27T02:30+01:00[Europe/Madrid]').offset, '+01:00');
  assert.equal(zoned('2024-10-27T02:30[Europe/Madrid]').offset, '+02:00');
  assert.equal(zoned('2024-10-27T02:30+01:00[Europe/Madrid]').with({ minute: 45 }).offset, '+01:00');
});

test('time zone names keep their alias and get their case fixed', () => {
  const calcutta = zoned('2024-01-01T00:00[asia/calcutta]');
  assert.equal(calcutta.timeZoneId, 'Asia/Calcutta');
  assert.equal(calcutta.withTimeZone('ASIA/KOLKATA').timeZoneId, 'Asia/Kolkata');
  assert.ok(calcutta.equals(calcutta.withTimeZone('Asia/Kolkata')));
  assert.ok(!calcutta.equals(calcutta.withTimeZone('+05:30')));
  const ids = ['America/Port-au-Prince', 'America/Argentina/ComodRivadavia', 'Antarctica/DumontDUrville', 'Etc/GMT+5',
    'EST5EDT', 'GB-Eire', 'America/Knox_IN', 'Australia/ACT', 'Africa/Dar_es_Salaam', 'US/East-Indiana'];
  for (const id of ids) assert.equal(new ZonedDateTime(0n, id.toLowerCase()).timeZoneId, id);
});

test('days counted up to the second half of a repeated hour', () => {
  // Three days later it is 02:30 for the first time, 45 minutes before the end
  const start = zoned('2024-10-24T02:30[Europe/Madrid]');
  const end = zoned('2024-10-27T02:15+01:00[Europe/Madrid]');
  const days = (roundingMode) => start.until(end, { largestUnit: 'day', smallestUnit: 'day', roundingMode }).days;
  assert.equal(days('trunc'), 3);
  assert.equal(days('ceil'), 4);
});

test('names that only ICU knows are refused, since they are ambiguous', () => {
  for (const name of ['PST', 'ist', 'SystemV/PST8']) assert.throws(() => new ZonedDateTime(0n, name), RangeError);
  for (const name of ['EST', 'GB', 'PRC']) assert.equal(new ZonedDateTime(0n, name).timeZoneId, name);
});

test('rounding a time that comes after the start of the next day', () => {
  // At 02:00 on March 5 the clock went back to 23:00 on March 4
  const late = zoned('2010-03-04T23:10+08:00[Antarctica/Casey]');
  const day = (roundingMode) => late.round({ smallestUnit: 'day', roundingMode }).toString();
  assert.equal(day('floor'), '2010-03-04T00:00:00+11:00[Antarctica/Casey]');
  assert.equal(day('ceil'), '2010-03-05T00:00:00+11:00[Antarctica/Casey]');
});

test('conversions', () => {
  const instant = Instant.from('2024-07-01T10:00Z');
  const madrid = instant.toZonedDateTimeISO('Europe/Madrid');
  assert.equal(madrid.toString(), '2024-07-01T12:00:00+02:00[Europe/Madrid]');
  assert.ok(madrid.toInstant().equals(instant));
  assert.ok(madrid.toPlainDateTime().toZonedDateTime('Europe/Madrid').equals(madrid));
  assert.equal(PlainDate.from(madrid).toString(), '2024-07-01');
  assert.equal(Instant.from(madrid).toString(), '2024-07-01T10:00:00Z');
  assert.throws(() => PlainDateTime.from('2024-03-31T02:30').toZonedDateTime('Europe/Madrid', { disambiguation: 'reject' }), RangeError);
});

test('durations relative to a ZonedDateTime', () => {
  const relativeTo = '2024-03-31T00:00[Europe/Madrid]'; // 23 hours long
  assert.equal(Duration.from({ days: 1 }).total({ unit: 'hours', relativeTo }), 23);
  assert.equal(Duration.from({ hours: 23 }).round({ largestUnit: 'day', relativeTo }).toString(), 'P1D');
  assert.equal(Duration.compare({ days: 1 }, { hours: 24 }, { relativeTo }), -1);
  assert.equal(Duration.compare({ days: 1 }, { hours: 24 }, { relativeTo: '2024-03-31' }), 0);
});

test('comparing with operators throws', () => {
  const one = zoned('2024-01-01[UTC]');
  assert.throws(() => one < one, /Use Temporal\.ZonedDateTime\.compare\(\)/);
});
