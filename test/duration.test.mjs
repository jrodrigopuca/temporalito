import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Temporal } from 'temporalito/implementation';

const { Duration, PlainDate } = Temporal;

test('parses, balances and formats', () => {
  assert.equal(Duration.from('PT1.5H').toString(), 'PT1H30M');
  assert.equal(Duration.from({ minutes: 130 }).round({ largestUnit: 'hour' }).toString(), 'PT2H10M');
  assert.equal(new Duration(0, 0, 0, 0, 0, 0, 1, 500).toString({ fractionalSecondDigits: 3 }), 'PT1.500S');
  assert.equal(Duration.from('-P1Y2M').negated().toString(), 'P1Y2M');
});

test('mixed signs and invalid strings are rejected', () => {
  assert.throws(() => Duration.from({ hours: 1, minutes: -1 }), RangeError);
  for (const text of ['P', 'PT', 'P1', 'P1.5D', 'PT1.5H1M', 'P1H']) assert.throws(() => Duration.from(text), RangeError, text);
});

test('calendar units need a starting point', () => {
  const month = Duration.from('P1M');
  assert.throws(() => month.total('days'), RangeError);
  assert.equal(month.total({ unit: 'days', relativeTo: '2024-02-01' }), 29);
  assert.equal(month.total({ unit: 'days', relativeTo: '2023-02-01' }), 28);
  assert.equal(Duration.compare('P1M', 'P30D', { relativeTo: '2024-01-01' }), 1);
});

test('date arithmetic', () => {
  const date = PlainDate.from('2024-01-31');
  assert.equal(date.add('P1M').toString(), '2024-02-29');
  assert.throws(() => date.add('P1M', { overflow: 'reject' }), RangeError);
  assert.equal(date.subtract({ days: 31 }).toString(), '2023-12-31');
  assert.equal(date.until('2025-03-01', { largestUnit: 'year' }).toString(), 'P1Y1M1D');
  assert.equal(date.since('2024-01-01').toString(), 'P30D');
});

test('an exact month rounded up to weeks stays one month', () => {
  const options = { largestUnit: 'months', smallestUnit: 'weeks', roundingMode: 'ceil' };
  assert.equal(PlainDate.from('2024-01-01').until('2024-02-01', options).toString(), 'P1M');
  const rounded = Duration.from('P1Y1D').round({ smallestUnit: 'months', relativeTo: '2013-02-12' });
  assert.equal(rounded.toString(), 'P1Y');
});

test('relativeTo with a time zone is refused, not approximated', () => {
  const zoned = '2024-03-31T00:00+01:00[Europe/Madrid]';
  assert.throws(() => Duration.from('P1D').total({ unit: 'hours', relativeTo: zoned }), /not supported yet/);
});
