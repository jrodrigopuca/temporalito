/** Differential test of Duration and date arithmetic against the engine's Temporal. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MODES, UNITS, comparer, diverges, randomizer, skip } from './parity.mjs';

const { pick, date: randomDate, duration: randomDuration } = randomizer(2024);

test('round, total and compare', { skip }, () => {
  const same = comparer();
  for (let i = 0; i < 30_000; i++) {
    const calendar = i % 2 === 0;
    const fields = randomDuration(calendar);
    const other = randomDuration(calendar);
    const relativeTo = calendar || i % 3 === 0 ? randomDate() : undefined;
    const smallestUnit = pick(UNITS);
    const largestUnit = pick([undefined, 'auto', ...UNITS]);
    const roundingIncrement = pick([1, 1, 1, 2, 3, 5]);
    const roundingMode = pick(MODES);
    const label = JSON.stringify({ fields, other, relativeTo, smallestUnit, largestUnit, roundingIncrement, roundingMode });
    if (!diverges(largestUnit, smallestUnit)) {
      same((T) => T.Duration.from(fields).round({ smallestUnit, largestUnit, roundingIncrement, roundingMode, relativeTo }), label);
    }
    same((T) => T.Duration.from(fields).total({ unit: smallestUnit, relativeTo }), label);
    same((T) => T.Duration.compare(fields, other, { relativeTo }), label);
    same((T) => T.Duration.from(fields).add(other), label);
  }
  assert.ok(same.succeeded > 50_000, `too few successful comparisons: ${same.succeeded}`);
});

test('PlainDate add, subtract, until and since', { skip }, () => {
  const same = comparer();
  for (let i = 0; i < 20_000; i++) {
    const one = randomDate();
    const two = randomDate();
    const fields = randomDuration(true);
    const overflow = pick(['constrain', 'reject']);
    const smallestUnit = pick(UNITS.slice(0, 4));
    const largestUnit = pick(['auto', ...UNITS.slice(0, 4)]);
    const options = { smallestUnit, largestUnit, roundingIncrement: pick([1, 1, 2, 7]), roundingMode: pick(MODES) };
    const label = JSON.stringify({ one, two, fields, overflow, options });
    same((T) => T.PlainDate.from(one).add(fields, { overflow }), label);
    same((T) => T.PlainDate.from(one).subtract(fields, { overflow }), label);
    if (diverges(largestUnit, smallestUnit)) continue;
    same((T) => T.PlainDate.from(one).until(two, options), label);
    same((T) => T.PlainDate.from(one).since(two, options), label);
  }
  assert.ok(same.succeeded > 40_000, `too few successful comparisons: ${same.succeeded}`);
});

test('strings and extreme values', { skip }, () => {
  const same = comparer();
  const strings = ['P1Y2M3W4DT5H6M7.008009010S', '-p1dt1h', '+PT0.000000001S', 'PT0.1H', 'PT1.123456789H', 'PT0,5M',
    'PT1.0000000001S', 'P', 'PT', 'P1DT', 'P1W1M', 'PT1H1D', '\u2212P1D', 'P4294967295Y', 'P4294967296Y',
    'PT9007199254740991.999999999S', 'PT9007199254740992S', `P${'9'.repeat(400)}D`, 'P0D', 'PT1.5H30M', ' P1D'];
  const units = { smallestUnit: 'second', roundingMode: 'halfEven' };
  for (const text of strings) {
    same((T) => T.Duration.from(text), text);
    same((T) => T.Duration.from(text).total('hours'), `total ${text}`);
    same((T) => T.Duration.from(text).toString(units), `toString ${text}`);
    same((T) => T.Duration.from(text).round({ largestUnit: 'nanoseconds' }), `round ${text}`);
  }
  for (const n of [Number.MAX_SAFE_INTEGER, 2 ** 60, 1e24, 9.007199254740991e24]) {
    same((T) => new T.Duration(0, 0, 0, 0, 0, 0, 0, 0, 0, n), `ns ${n}`);
    same((T) => new T.Duration(0, 0, 0, 0, 0, 0, 0, 0, 0, n).total('days'), `total ${n}`);
  }
  for (const date of ['-271821-04-19', '-271821-04-20', '+275760-09-13']) {
    for (const days of [-1, 0, 1]) {
      same((T) => T.PlainDate.from(date).add({ days }), `${date} ${days}`);
      same((T) => T.Duration.from({ days, hours: days }).round({ largestUnit: 'month', relativeTo: date }), `${date} ${days}`);
      same((T) => T.Duration.from({ days, hours: days }).total({ unit: 'month', relativeTo: date }), `${date} ${days}`);
    }
  }
});
