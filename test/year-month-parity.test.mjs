/** Random comparison of PlainYearMonth and PlainMonthDay with the engine's own. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MODES, Native, comparer, randomizer, skip } from './parity.mjs';

test('PlainYearMonth and PlainMonthDay', { skip }, () => {
  const same = comparer();
  const { random, pick, date } = randomizer(1972);
  for (let i = 0; i < 20_000; i++) {
    const one = date();
    const two = date().slice(0, 7);
    const bag = pick([{ year: random(1999, 2001), month: random(0, 14) }, { year: 2000, monthCode: pick(['M02', 'M13', 'M02L']) },
      { month: random(1, 13), day: random(0, 32) }, { year: pick([2023, 2024, 999999]), month: 2, day: random(27, 32) },
      { monthCode: 'M02', day: 30 }, { monthCode: 'M02', month: random(2, 3), day: 30 }, { day: 3 }, { year: 2000 }]);
    const overflow = { overflow: pick(['constrain', 'reject']) };
    const sign = pick([1, -1]);
    const duration = { years: sign * random(0, 30), months: sign * random(0, 40), ...pick([{}, {}, {}, { days: sign }, { hours: sign }]) };
    const smallestUnit = pick(['year', 'month', 'month', 'day']);
    const options = { smallestUnit, largestUnit: pick(['auto', 'year', smallestUnit]), roundingMode: pick(MODES),
      roundingIncrement: pick([1, 2, 5]) };
    const label = JSON.stringify({ one, two, bag, overflow, duration, options });
    const month = (T) => T.PlainDate.from(one).toPlainYearMonth();
    const monthDay = (T) => T.PlainDate.from(one).toPlainMonthDay();
    same((T) => T.PlainYearMonth.from(bag, overflow), label);
    same((T) => T.PlainMonthDay.from(bag, overflow), label);
    same((T) => month(T).with(bag, overflow), label);
    same((T) => monthDay(T).with(bag, overflow), label);
    same((T) => month(T).add(duration), label);
    same((T) => month(T).subtract(duration), label);
    // The divergence described in parity.mjs, for months counted in years
    if (!(smallestUnit === 'month' && options.largestUnit !== 'month')) {
      same((T) => month(T).until(two, options), label);
      same((T) => month(T).since(two, options), label);
    }
    same((T) => month(T).until(two), label);
    same((T) => month(T).toPlainDate(bag), label);
    same((T) => monthDay(T).toPlainDate(bag), label);
    same((T) => T.PlainYearMonth.compare(one, two), label);
  }
  assert.ok(same.succeeded > 100_000, `too few successful comparisons: ${same.succeeded}`);
});

test('strings and limits', { skip }, () => {
  const same = comparer();
  const texts = ['2024-02', '202402', '-000000-01', '+002024-02', '2024-13', '2024-02-30', '2024-02-29T10:00Z', '2024-02[UTC]',
    '2024-02-29[Asia/Tokyo]', '2024-02[u-ca=iso8601]', '2024-02[u-ca=hebrew]', '2024-02[!x=y]', '02-29', '--02-29', '0229', '--0229', '02-30',
    '02-29[u-ca=iso8601]', '02-29[u-ca=hebrew]', '-271821-04', '-271821-04-01', '-271821-03', '+275760-09', '+275760-10',
    '+275760-09-30', '-999999-02-28', '', '2024', '12:30', '2024-02+01:00'];
  for (const text of texts) {
    for (const type of ['PlainYearMonth', 'PlainMonthDay']) {
      same((T) => T[type].from(text), `${type} ${text}`);
      for (const calendarName of ['auto', 'always', 'never', 'critical']) {
        same((T) => T[type].from(text).toString({ calendarName }), `${type} ${text}`);
      }
    }
  }
  for (const [year, month, day] of [[-271821, 4, 18], [-271821, 4, 19], [275760, 9, 14], [275760, 10, 1], [2023, 2, 29]]) {
    same((T) => new T.PlainYearMonth(year, month, 'iso8601', day).toString({ calendarName: 'always' }), `${year}-${month}-${day}`);
    same((T) => new T.PlainMonthDay(month, day, 'iso8601', year).toString({ calendarName: 'always' }), `${year}-${month}-${day}`);
    same((T) => new T.PlainYearMonth(year, month).until('2024-01'), `${year}-${month}`);
  }
});

test('objects of the native classes are accepted', { skip }, async () => {
  const { Temporal } = await import('temporalito/implementation');
  assert.equal(Temporal.PlainYearMonth.from(Native.PlainYearMonth.from('2024-02')).toString(), '2024-02');
  assert.equal(Temporal.PlainMonthDay.from(Native.PlainMonthDay.from('02-29')).toString(), '02-29');
});
