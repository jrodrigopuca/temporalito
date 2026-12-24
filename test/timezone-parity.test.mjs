/** Every transition of every time zone, against the engine's Temporal. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { instantFor, nextTransition, offsetAt, possibleInstants, previousTransition } from '../dist/core/timezone.js';
import { MODES, Native, comparer, randomizer, skip } from './parity.mjs';

const attempt = (run) => {
  try {
    return run();
  } catch (error) {
    return error.name;
  }
};

test('offsets, skipped and repeated times, and transitions of every zone', { skip }, () => {
  const { random } = randomizer(1884);
  const SECOND = 1_000_000_000n;
  let transitions = 0;
  for (const zone of Intl.supportedValuesOf('timeZone')) {
    let zoned = Native.Instant.from('1800-01-01T00:00Z').toZonedDateTimeISO(zone);
    let previous = null;
    let ours = zoned.epochNanoseconds;
    while ((zoned = zoned.getTimeZoneTransition('next')) && zoned.year < 2040) {
      transitions++;
      const at = zoned.epochNanoseconds;
      const label = `${zone} ${zoned}`;
      const after = BigInt(zoned.offsetNanoseconds);
      const before = BigInt(zoned.subtract({ nanoseconds: 1 }).offsetNanoseconds);
      assert.equal(offsetAt(zone, at), after, label);
      assert.equal(offsetAt(zone, at - 1n), before, label);

      // Listing them all through our own search takes seconds, so sample
      if (random(0, 9) === 0) {
        assert.equal(nextTransition(zone, ours), at, label);
        assert.equal(previousTransition(zone, at), previous, label);
      }
      previous = at;
      ours = at;

      // Around and in the middle of the skipped or repeated stretch of local time
      const edges = [at + before, at + after].sort((a, b) => (a < b ? -1 : 1));
      for (const localNs of [edges[0] - 1n, edges[0], (edges[0] + edges[1]) / 2n, edges[1] - 1n, edges[1]]) {
        const plain = new Native.Instant(localNs).toZonedDateTimeISO('UTC').toPlainDateTime();
        const { year, month, day } = plain;
        const time = localNs - Native.Instant.from(`${plain.toPlainDate()}T00:00Z`).epochNanoseconds;
        const dateTime = { date: { year, month, day }, time };
        for (const disambiguation of ['compatible', 'earlier', 'later', 'reject']) {
          assert.equal(
            attempt(() => instantFor(zone, dateTime, disambiguation)),
            attempt(() => plain.toZonedDateTime(zone, { disambiguation }).epochNanoseconds),
            `${label} ${plain} ${disambiguation}`,
          );
        }
        assert.ok(possibleInstants(zone, dateTime).length <= 2);
      }
      assert.equal(offsetAt(zone, at + SECOND), after, label);
    }
  }
  assert.ok(transitions > 20_000, `too few transitions: ${transitions}`);
});

test('Instant', { skip }, () => {
  const same = comparer();
  const { random, pick, date, time, duration } = randomizer(1969);
  const units = ['hour', 'minute', 'second', 'millisecond', 'microsecond', 'nanosecond'];
  const zones = Intl.supportedValuesOf('timeZone');
  for (let i = 0; i < 20_000; i++) {
    const one = `${date()}T${time()}${pick(['Z', '+05:30', '-11:00', '+00:19:32.13'])}`;
    const two = `${date()}T${time()}Z`;
    const { years, months, weeks, days, ...fields } = { hours: 1, ...duration(false) };
    const options = { smallestUnit: pick(units), largestUnit: pick(['auto', ...units]),
      roundingIncrement: pick([1, 1, 2, 5, 15, 90, 1440]), roundingMode: pick(MODES) };
    const print = { timeZone: pick([undefined, '+01:30', ...zones]), roundingMode: options.roundingMode,
      fractionalSecondDigits: random(0, 9) };
    const label = JSON.stringify({ one, two, fields, days, options, print });
    same((T) => T.Instant.from(one).epochMilliseconds, label);
    same((T) => T.Instant.from(one).add(fields), label);
    same((T) => T.Instant.from(one).until(two, options), label);
    same((T) => T.Instant.from(one).since(two, options), label);
    same((T) => T.Instant.from(one).round(options), label);
    same((T) => T.Instant.from(one).toString(print), label);
  }
  assert.ok(same.succeeded > 60_000, `too few successful comparisons: ${same.succeeded}`);
});

test('time zone strings', { skip }, () => {
  const same = comparer();
  const zones = ['UTC', 'utc', 'europe/madrid', 'Asia/Calcutta', 'Etc/GMT-14', '+01', '+0130', '-00:00', '+01:00:30',
    '+24:00', 'Z', 'Nope/Nope', '', '2024-01-01T00:00Z', '2024-01-01T00:00+02:00', '2024-01-01T00:00+02:00:30',
    '2024-01-01T00:00', '2024-01-01T00:00Z[Asia/Tokyo]', '2024-01-01[Asia/Tokyo]', '10:30+01:00', '10:30[Asia/Tokyo]',
    '2024-01[Asia/Tokyo]', '[Asia/Tokyo]', '2024-01-01T00:00+02:00[!Asia/Tokyo][u-ca=iso8601]', 5, null];
  for (const timeZone of zones) {
    same((T) => T.Instant.from('2024-07-01T00:00Z').toString({ timeZone }), `zone ${timeZone}`);
  }
});

test('offsets do not depend on what was asked before', () => {
  const NS = 1_000_000_000n;
  const zone = 'America/New_York';
  const instants = Array.from({ length: 200 }, (_, i) => BigInt(Date.UTC(1900, 0, 1) / 1000 + i * 31_556_952 + i * 86_400) * NS);
  const first = instants.map((at) => offsetAt(zone, at));
  // More than a zone keeps
  for (let i = 0; i < 9000; i++) offsetAt(zone, BigInt(i) * 518_400n * NS);
  assert.deepEqual(instants.map((at) => offsetAt(zone, at)), first);
  // Right at a transition, on both sides
  const at = BigInt(Date.UTC(2024, 2, 10, 7) / 1000) * NS;
  assert.deepEqual([at - 1n, at].map((ns) => offsetAt(zone, ns) / NS), [-18_000n, -14_400n]);
});
