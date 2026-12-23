import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Temporal } from 'temporalito/implementation';

const { Instant } = Temporal;

test('strings need an offset, and are shown in UTC or in a time zone', () => {
  const instant = Instant.from('2024-07-01T12:00+02:00');
  assert.equal(instant.toString(), '2024-07-01T10:00:00Z');
  assert.equal(instant.toString({ timeZone: 'Asia/Kolkata' }), '2024-07-01T15:30:00+05:30');
  assert.equal(instant.toString({ timeZone: '-03:00', smallestUnit: 'minute' }), '2024-07-01T07:00-03:00');
  assert.throws(() => Instant.from('2024-07-01T12:00'), RangeError);
  assert.throws(() => instant.toString({ timeZone: 'Mars/Olympus' }), RangeError);
});

test('the constructor takes a BigInt and checks the range', () => {
  assert.throws(() => new Instant(0), TypeError);
  assert.throws(() => new Instant(2n ** 128n), RangeError);
  assert.equal(new Instant(-1n).epochMilliseconds, -1);
});

test('before 1970, trunc rounds to the past, not towards 1970', () => {
  const instant = Instant.from('1969-12-31T23:59:58.500Z');
  assert.equal(instant.round({ smallestUnit: 'second', roundingMode: 'trunc' }).toString(), '1969-12-31T23:59:58Z');
  assert.equal(instant.round('second').toString(), '1969-12-31T23:59:59Z');
});

test('days are refused, since their length depends on the time zone', () => {
  assert.throws(() => Instant.from('2024-01-01T00:00Z').add({ days: 1 }), RangeError);
});
