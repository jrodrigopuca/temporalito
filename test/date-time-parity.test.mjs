/** Differential test of PlainTime and PlainDateTime against the engine's Temporal. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Temporal as Ours } from 'temporalito/implementation';
import { MODES, Native, UNITS, comparer, diverges, randomizer, skip } from './parity.mjs';

const { random, pick, date, time, duration } = randomizer(1972);
const TIME_UNITS = UNITS.slice(4);
const PROPS = ['year', 'monthCode', 'day', 'dayOfWeek', 'weekOfYear', 'daysInMonth', 'hour', 'minute', 'second',
  'millisecond', 'microsecond', 'nanosecond'];

test('PlainTime', { skip }, () => {
  const same = comparer();
  for (let i = 0; i < 20_000; i++) {
    const one = time();
    const two = time();
    const fields = duration(true);
    const options = { smallestUnit: pick(TIME_UNITS), largestUnit: pick(['auto', ...TIME_UNITS]),
      roundingIncrement: pick([1, 1, 2, 5, 8, 12, 20]), roundingMode: pick(MODES) };
    const print = pick([{ smallestUnit: options.smallestUnit, roundingMode: options.roundingMode },
      { fractionalSecondDigits: random(0, 9), roundingMode: options.roundingMode }]);
    const label = JSON.stringify({ one, two, fields, options, print });
    same((T) => T.PlainTime.from(one).add(fields), label);
    same((T) => T.PlainTime.from(one).subtract(fields), label);
    same((T) => T.PlainTime.from(one).until(two, options), label);
    same((T) => T.PlainTime.from(one).since(two, options), label);
    same((T) => T.PlainTime.from(one).round(options), label);
    same((T) => T.PlainTime.from(one).toString(print), label);
    same((T) => T.PlainTime.compare(one, two), label);
    const wild = { hour: random(-1, 25), minute: random(-1, 61), nanosecond: random(-1, 1000) };
    same((T) => T.PlainTime.from(wild, { overflow: 'constrain' }), JSON.stringify(wild));
    same((T) => T.PlainTime.from(one).with(wild, { overflow: 'reject' }), JSON.stringify(wild));
  }
  assert.ok(same.succeeded > 80_000, `too few successful comparisons: ${same.succeeded}`);
});

test('PlainDateTime', { skip }, () => {
  const same = comparer();
  for (let i = 0; i < 20_000; i++) {
    const one = `${date()}T${time()}`;
    const two = `${pick([date(), one.slice(0, 10)])}T${time()}`;
    const fields = duration(true);
    const smallestUnit = pick(UNITS);
    const largestUnit = pick(['auto', ...UNITS]);
    const roundingMode = pick(MODES);
    const options = { smallestUnit, largestUnit, roundingIncrement: pick([1, 1, 1, 2, 5, 20]), roundingMode };
    const label = JSON.stringify({ one, two, fields, options });
    same((T) => PROPS.map((p) => T.PlainDateTime.from(one)[p]), label);
    same((T) => T.PlainDateTime.from(one).add(fields), label);
    same((T) => T.PlainDateTime.from(one).subtract(fields, { overflow: 'reject' }), label);
    same((T) => T.PlainDateTime.from(one).round(options), label);
    same((T) => T.PlainDateTime.from(one).toString({ fractionalSecondDigits: 3, roundingMode }), label);
    same((T) => T.PlainDateTime.compare(one, two), label);
    same((T) => T.Duration.from(fields).total({ unit: smallestUnit, relativeTo: T.PlainDateTime.from(one) }), label);
    if (diverges(largestUnit, smallestUnit)) continue;
    same((T) => T.PlainDateTime.from(one).until(two, options), label);
    same((T) => T.PlainDateTime.from(one).since(two, options), label);
  }
  assert.ok(same.succeeded > 100_000, `too few successful comparisons: ${same.succeeded}`);
});

test('time strings and limits', { skip }, () => {
  const same = comparer();
  const strings = ['10', '1030', 'T10', 't10:30', '10:30:59,5', '10:3059', '24:00', '10:60', '23:59:60', '10:30+01:00',
    '10:30Z', '10:30[UTC]', '10:30[u-ca=nope]', '10:30[!foo=bar]', '10:30+01:00[UTC][u-ca=iso8601]', '1214', '0229',
    '0230', '1130', '1131', '12-14', '13-14', '2021-12', '2021-13', '202112', '202113', '2021-12[-12:00]', '0000-00',
    'T0229', '2024-02-29', '2024-02-29T10', '2024-02-29 10:30:15.123456789', '2023-02-29T10', '2024-02-29T10Z',
    '--10-10', '10:30:15.1234567891', ' 10:30', ''];
  for (const text of strings) {
    same((T) => T.PlainTime.from(text), `PlainTime ${text}`);
    same((T) => T.PlainDateTime.from(text), `PlainDateTime ${text}`);
  }
  for (const text of ['-271821-04-19T00:00', '-271821-04-19T00:00:00.000000001', '+275760-09-13T23:59:59.999999999', '+275760-09-14T00:00']) {
    same((T) => T.PlainDateTime.from(text), text);
    same((T) => T.PlainDateTime.from(text).round('day'), `round ${text}`);
    same((T) => T.PlainDateTime.from(text).toString({ smallestUnit: 'minute', roundingMode: 'expand' }), `toString ${text}`);
    same((T) => T.PlainDateTime.from(text).add({ nanoseconds: 1 }), `add ${text}`);
    same((T) => T.PlainDateTime.from(text).subtract({ nanoseconds: 1 }), `subtract ${text}`);
  }
  same((T) => T.PlainDate.from('-271821-04-19').toPlainDateTime(), 'the first PlainDate has no midnight');
});

test('native objects are accepted', { skip }, () => {
  const native = Native.PlainDateTime.from('2024-02-29T10:30:15.123456789');
  assert.equal(Ours.PlainDateTime.from(native).toString(), native.toString());
  assert.equal(Ours.PlainTime.from(native.toPlainTime()).toString(), '10:30:15.123456789');
  assert.equal(Ours.PlainDate.from(native).toString(), '2024-02-29');
  const hebrew = native.withCalendar('hebrew');
  assert.equal(Ours.PlainDateTime.from(hebrew).toString(), hebrew.toString());
  assert.throws(() => Ours.PlainDateTime.from(native.withCalendar('chinese')), RangeError);
});
