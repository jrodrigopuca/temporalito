import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Temporal } from 'temporalito/implementation';

const { PlainDate, PlainDateTime, PlainTime } = Temporal;

test('time arithmetic wraps around midnight', () => {
  const time = PlainTime.from('23:30');
  assert.equal(time.add({ hours: 1 }).toString(), '00:30:00');
  assert.equal(time.until('01:00').toString(), '-PT22H30M');
  assert.equal(PlainTime.from('23:59:59.9').round('second').toString(), '00:00:00');
});

test('halfEven counts even steps from the start of the larger unit', () => {
  // 1:10 is halfway between 1:00 and 1:20; within the hour, 0 is the even step
  const options = { smallestUnit: 'minute', roundingIncrement: 20, roundingMode: 'halfEven' };
  assert.equal(PlainTime.from('01:10').round(options).toString(), '01:00:00');
});

test('ambiguous strings are not times, unless marked with T', () => {
  for (const text of ['1214', '2021-12', '12-14', '2024-01-01', '10:00Z']) {
    assert.throws(() => PlainTime.from(text), RangeError, text);
  }
  assert.equal(PlainTime.from('T1214').toString(), '12:14:00');
  assert.equal(PlainTime.from('2024-01-01T10:00:60').toString(), '10:00:59');
});

test('date-time arithmetic carries between time and date', () => {
  const dateTime = PlainDateTime.from('2024-02-28T23:30');
  assert.equal(dateTime.add({ hours: 1 }).toString(), '2024-02-29T00:30:00');
  assert.equal(dateTime.round('day').toString(), '2024-02-29T00:00:00');
  assert.equal(dateTime.until('2025-03-01T00:00', { largestUnit: 'year' }).toString(), 'P1YT30M');
});

test('conversions between the plain types', () => {
  const dateTime = PlainDate.from('2024-02-29').toPlainDateTime('10:30');
  assert.equal(dateTime.toString(), '2024-02-29T10:30:00');
  assert.equal(dateTime.toPlainDate().toString(), '2024-02-29');
  assert.equal(dateTime.toPlainTime().toString(), '10:30:00');
  assert.equal(PlainDate.from(dateTime).toString(), '2024-02-29');
  assert.equal(PlainTime.from(dateTime).toString(), '10:30:00');
  assert.equal(PlainDateTime.from(PlainDate.from('2024-02-29')).toString(), '2024-02-29T00:00:00');
});

test('with() refuses other Temporal objects', () => {
  const dateTime = PlainDateTime.from('2024-02-29T10:30');
  for (const value of [PlainTime.from('10:00'), PlainDate.from('2024-01-01'), dateTime]) {
    assert.throws(() => dateTime.with(value), TypeError);
  }
});
