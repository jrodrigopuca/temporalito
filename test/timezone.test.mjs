/** Time zone rules, on every Node version. All zones are checked in timezone-parity.test.mjs. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { instantFor, nextTransition, offsetAt, possibleInstants, previousTransition } from '../dist/core/timezone.js';

const ns = (text) => BigInt(Date.parse(text)) * 1_000_000n;
const local = (text) => {
  const [year, month, day] = text.slice(0, 10).split('-').map(Number);
  const [hour, minute] = text.slice(11).split(':').map(Number);
  return { date: { year, month, day }, time: BigInt(hour * 60 + minute) * 60_000_000_000n };
};
const MADRID = 'Europe/Madrid';

test('a skipped hour does not exist, and can be read from either side', () => {
  const skipped = local('2024-03-31T02:30');
  assert.deepEqual(possibleInstants(MADRID, skipped), []);
  assert.equal(instantFor(MADRID, skipped, 'compatible'), ns('2024-03-31T01:30Z'));
  assert.equal(instantFor(MADRID, skipped, 'earlier'), ns('2024-03-31T00:30Z'));
  assert.throws(() => instantFor(MADRID, skipped, 'reject'), RangeError);
});

test('a repeated hour happens twice', () => {
  const repeated = local('2024-10-27T02:30');
  assert.deepEqual(possibleInstants(MADRID, repeated), [ns('2024-10-27T00:30Z'), ns('2024-10-27T01:30Z')]);
  assert.equal(instantFor(MADRID, repeated, 'later'), ns('2024-10-27T01:30Z'));
});

test('Samoa skipped a whole day', () => {
  assert.deepEqual(possibleInstants('Pacific/Apia', local('2011-12-30T12:00')), []);
});

test('old offsets have seconds', () => {
  assert.equal(offsetAt('America/New_York', ns('1880-01-01T00:00Z')), -(4n * 3600n + 56n * 60n + 2n) * 1_000_000_000n);
});

test('transitions', () => {
  const january = ns('2024-01-01T00:00Z');
  assert.equal(nextTransition(MADRID, january), ns('2024-03-31T01:00Z'));
  assert.equal(nextTransition(MADRID, ns('2024-03-31T01:00Z')), ns('2024-10-27T01:00Z'));
  assert.equal(previousTransition(MADRID, january), ns('2023-10-29T01:00Z'));
  assert.equal(previousTransition(MADRID, ns('2023-10-29T01:00Z') + 1n), ns('2023-10-29T01:00Z'));
  assert.equal(nextTransition('Asia/Tokyo', january), null);
  assert.equal(nextTransition('UTC', january), null);
  assert.equal(nextTransition('+01:00', january), null);
});
