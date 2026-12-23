import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Temporal } from 'temporalito/implementation';

const { PlainDate, PlainMonthDay, PlainYearMonth } = Temporal;

test('PlainYearMonth', () => {
  const month = PlainYearMonth.from('2024-02-15');
  assert.equal(month.toString(), '2024-02');
  assert.equal(month.daysInMonth, 29);
  assert.equal(month.add({ months: 11 }).toString(), '2025-01');
  assert.equal(month.until('2025-05').toString(), 'P1Y3M');
  assert.equal(month.toPlainDate({ day: 31 }).toString(), '2024-02-29');
  assert.equal(month.toString({ calendarName: 'always' }), '2024-02-01[u-ca=iso8601]');
  assert.throws(() => month.add({ days: 31 }), RangeError);
  assert.throws(() => month.until('2025-05', { smallestUnit: 'day' }), RangeError);
  assert.throws(() => month < month, /Use Temporal\.PlainYearMonth\.compare\(\)/);
});

test('PlainYearMonth at the limits, which cut months short', () => {
  const first = PlainYearMonth.from('-271821-04');
  assert.equal(first.toString(), '-271821-04');
  assert.equal(PlainYearMonth.from('+275760-09').toString(), '+275760-09');
  assert.throws(() => first.add({ months: 1 }), RangeError); // it has no first day
  assert.throws(() => PlainYearMonth.from('-271821-03'), RangeError);
  assert.throws(() => PlainYearMonth.from('+275760-10'), RangeError);
});

test('PlainMonthDay', () => {
  const birthday = PlainMonthDay.from('02-29');
  assert.equal(birthday.toString(), '02-29');
  assert.equal(birthday.toPlainDate({ year: 2023 }).toString(), '2023-02-28');
  assert.equal(birthday.month, undefined);
  assert.equal(PlainMonthDay.from({ month: 2, day: 29, year: 2023 }).toString(), '02-28');
  assert.equal(birthday.with({ day: 1 }).toString(), '02-01');
  assert.ok(birthday.equals(PlainDate.from('2020-02-29').toPlainMonthDay()));
  assert.throws(() => `${birthday}` && birthday > birthday, TypeError);
});

test('options are read before missing fields are reported', () => {
  for (const type of ['PlainDate', 'PlainDateTime', 'PlainMonthDay', 'PlainYearMonth']) {
    let read = false;
    const options = { get overflow() { read = true; return undefined; } };
    assert.throws(() => Temporal[type].from({ month: 1 }, options), TypeError);
    assert.ok(read, type);
  }
});
