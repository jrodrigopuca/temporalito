/** The calendars with months of their own */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Temporal } from 'temporalito/implementation';
import { Native, randomizer, skip } from './parity.mjs';

const { Duration, PlainDate, PlainMonthDay, PlainYearMonth } = Temporal;
const CALENDARS = ['coptic', 'ethioaa', 'ethiopic', 'indian', 'persian', 'hebrew', 'islamic-civil', 'islamic-tbla',
  'islamic-umalqura', 'chinese', 'dangi'];
const read = (iso, calendar) => {
  const { year, monthCode, day, era, eraYear } = PlainDate.from(iso).withCalendar(calendar);
  return `${year} ${monthCode} ${day} ${era} ${eraYear}`;
};

test('known days', () => {
  // New years: Coptic and Ethiopian 2016, Rosh Hashanah, Nowruz, Indian and Islamic
  assert.equal(read('2023-09-12', 'coptic'), '1740 M01 1 am 1740');
  assert.equal(read('2023-09-12', 'ethiopic'), '2016 M01 1 am 2016');
  assert.equal(read('2023-09-12', 'ethioaa'), '7516 M01 1 aa 7516');
  assert.equal(read('2023-09-16', 'hebrew'), '5784 M01 1 am 5784');
  assert.equal(read('2024-03-20', 'persian'), '1403 M01 1 ap 1403');
  assert.equal(read('2024-03-21', 'indian'), '1946 M01 1 shaka 1946');
  assert.equal(read('0622-07-19', 'islamic-civil'), '1 M01 1 ah 1');
  assert.equal(read('0622-07-18', 'islamic-tbla'), '1 M01 1 ah 1');
  // The day before their first year
  assert.equal(read('0622-07-18', 'islamic-civil'), '0 M12 29 bh 1');
  assert.equal(read('0008-08-26', 'ethiopic'), '0 M13 5 aa 5500');
});

test('there and back, and each day follows the one before', () => {
  for (const calendar of CALENDARS) {
    let before = PlainDate.from('1899-12-31').withCalendar(calendar);
    for (let i = 0; i < 9000; i++) {
      const date = before.add({ days: 1 });
      const { year, month, monthCode, day } = date;
      assert.ok(PlainDate.from({ year, month, day, calendar }, { overflow: 'reject' }).equals(date));
      assert.ok(PlainDate.from({ year, monthCode, day, calendar }, { overflow: 'reject' }).equals(date));
      if (day === 1) assert.equal(before.day, before.daysInMonth);
      else assert.equal(day, before.day + 1);
      if (date.dayOfYear === 1) assert.deepEqual([before.dayOfYear, before.month], [before.daysInYear, before.monthsInYear]);
      before = date;
    }
  }
});

test('the hebrew leap month', () => {
  const adar = PlainDate.from({ year: 5784, monthCode: 'M05L', day: 30, calendar: 'hebrew' });
  assert.deepEqual([adar.month, adar.monthsInYear, adar.inLeapYear], [6, 13, true]);
  // Common years do not have it: it becomes Adar, which has 29 days
  const next = adar.add({ years: 1 });
  assert.deepEqual([next.monthCode, next.month, next.day], ['M06', 6, 29]);
  assert.throws(() => adar.add({ years: 1 }, { overflow: 'reject' }), RangeError);
  assert.throws(() => adar.with({ year: 5785 }, { overflow: 'reject' }), RangeError);
  // The same month has another position
  assert.equal(PlainDate.from({ year: 5784, monthCode: 'M06', day: 1, calendar: 'hebrew' }).month, 7);
  assert.throws(() => PlainDate.from({ year: 5784, month: 6, monthCode: 'M06', day: 1, calendar: 'hebrew' }), RangeError);
  assert.equal(PlainDate.from({ year: 5784, month: 1, day: 1, calendar: 'hebrew' }).until(
    PlainDate.from({ year: 5785, month: 1, day: 1, calendar: 'hebrew' }), { largestUnit: 'month' }).months, 13);
});

test('hebrew years only have six lengths, and never start on a Sunday, a Wednesday or a Friday', () => {
  for (let year = 5000; year < 6000; year++) {
    const { daysInYear, dayOfWeek } = PlainDate.from({ year, month: 1, day: 1, calendar: 'hebrew' });
    assert.ok([353, 354, 355, 383, 384, 385].includes(daysInYear), `${year} has ${daysInYear} days`);
    assert.ok([1, 2, 4, 6].includes(dayOfWeek), `${year} starts on day ${dayOfWeek}`);
  }
});

test('chinese new years and leap months, as published by the Hong Kong Observatory', () => {
  const newYear = (year) => PlainDate.from({ year, month: 1, day: 1, calendar: 'chinese' }).withCalendar('iso8601').toString();
  assert.deepEqual([1901, 1950, 2000, 2024, 2025, 2033, 2100].map(newYear),
    ['1901-02-19', '1950-02-17', '2000-02-05', '2024-02-10', '2025-01-29', '2033-01-31', '2100-02-09']);
  assert.equal(read('2023-03-22', 'chinese'), '2023 M02L 1 undefined undefined');
  assert.equal(read('2025-07-25', 'chinese'), '2025 M06L 1 undefined undefined');
  assert.equal(read('2033-12-22', 'chinese'), '2033 M11L 1 undefined undefined');
  // Korea is an hour ahead of China, so some of its months start a day later: here, the leap one of 2017
  assert.equal(PlainDate.from({ year: 2017, monthCode: 'M05L', day: 1, calendar: 'dangi' }).toString(), '2017-06-24[u-ca=dangi]');
});

test('a year without a chinese leap month has the one that it repeats', () => {
  const leap = PlainDate.from({ year: 2023, monthCode: 'M02L', day: 1, calendar: 'chinese' });
  assert.equal(leap.month, 3);
  assert.equal(leap.add({ years: 1 }).monthCode, 'M02');
  assert.throws(() => leap.add({ years: 1 }, { overflow: 'reject' }), RangeError);
  // There is no year with a leap first month
  assert.equal(PlainMonthDay.from({ monthCode: 'M01L', day: 1, calendar: 'chinese' }).monthCode, 'M01');
  assert.throws(() => PlainMonthDay.from({ monthCode: 'M01L', day: 1, calendar: 'chinese' }, { overflow: 'reject' }), RangeError);
  assert.equal(PlainMonthDay.from({ monthCode: 'M03L', day: 31, calendar: 'chinese' }).toString(), '1955-05-21[u-ca=chinese]');
});

test('umm al-qura follows its table, and the civil calendar out of it', () => {
  assert.equal(read('2024-07-07', 'islamic-umalqura'), '1446 M01 1 ah 1446');
  assert.equal(read('2024-07-08', 'islamic-civil'), '1446 M01 1 ah 1446');
  for (const year of [-5, 1299, 1601]) {
    const [a, b] = ['islamic-umalqura', 'islamic-civil'].map((calendar) =>
      PlainDate.from({ year, month: 12, day: 1, calendar }).withCalendar('iso8601').toString());
    assert.equal(a, b);
  }
});

test('years join well at both ends of the tables', () => {
  for (const [calendar, first, last] of [['chinese', 1900, 2102], ['dangi', 1900, 2102], ['islamic-umalqura', 1300, 1600]]) {
    for (const start of [first - 3, last - 2]) {
      let date = PlainDate.from({ year: start, month: 1, day: 1, calendar });
      const end = date.add({ years: 6 });
      while (PlainDate.compare(date, end) < 0) {
        const { month, daysInMonth, monthsInYear, year } = date;
        const next = date.add({ days: daysInMonth });
        assert.deepEqual([next.year, next.month, next.day], month === monthsInYear ? [year + 1, 1, 1] : [year, month + 1, 1]);
        assert.ok(date.add({ months: 1 }).equals(next));
        date = next;
      }
    }
  }
});

test('codes of months that do not exist', () => {
  assert.throws(() => PlainDate.from({ year: 5784, monthCode: 'M04L', day: 1, calendar: 'hebrew' }), RangeError);
  assert.throws(() => PlainDate.from({ year: 5784, monthCode: 'M13', day: 1, calendar: 'hebrew' }), RangeError);
  assert.throws(() => PlainMonthDay.from({ monthCode: 'M13', day: 1, calendar: 'persian' }), RangeError);
  assert.equal(PlainMonthDay.from({ monthCode: 'M13', day: 9, calendar: 'coptic' }).day, 6);
});

test('months and days without the rest of the date', () => {
  const month = PlainYearMonth.from('2024-07-05[u-ca=hebrew]');
  assert.equal(month.toString(), '2024-06-07[u-ca=hebrew]');
  assert.deepEqual([month.year, month.monthCode, month.daysInMonth], [5784, 'M09', 30]);
  assert.equal(month.add({ months: 4 }).toString(), '2024-10-03[u-ca=hebrew]');
  assert.equal(month.toPlainDate({ day: 29 }).toString(), '2024-07-05[u-ca=hebrew]');
  // The leap month was last seen in 1970 before 1973
  assert.equal(PlainMonthDay.from({ monthCode: 'M05L', day: 1, calendar: 'hebrew' }).toString(), '1970-02-07[u-ca=hebrew]');
  assert.equal(PlainDate.from('2024-07-05[u-ca=persian]').toPlainMonthDay().toPlainDate({ year: 1404 }).monthCode, 'M04');
});

test('durations follow the calendar of relativeTo', () => {
  const year = Duration.from({ years: 1 });
  const days = (calendar) => year.total({ unit: 'days', relativeTo: `2023-09-16[u-ca=${calendar}]` });
  assert.deepEqual(['iso8601', 'hebrew', 'islamic-civil'].map(days), [366, 383, 355]);
});

test('years that are too far away fail at once', () => {
  for (const calendar of CALENDARS) {
    for (const year of [1e6, -1e6, 1e300]) {
      assert.throws(() => PlainDate.from({ year, month: 1, day: 1, calendar }), RangeError);
      assert.throws(() => PlainMonthDay.from({ year, month: 1, day: 1, calendar }), RangeError);
    }
    assert.throws(() => PlainDate.from(`2024-07-05[u-ca=${calendar}]`).add({ months: 4294967295 }), RangeError);
    assert.throws(() => PlainDate.from(`2024-07-05[u-ca=${calendar}]`).subtract({ years: 4294967295 }), RangeError);
  }
});

test('texts have the names of their months', () => {
  const text = (calendar) => PlainYearMonth.from(`2024-07-05[u-ca=${calendar}]`).toLocaleString('en', { dateStyle: 'long', calendar });
  assert.match(text('hebrew'), /Sivan 5784/);
  assert.match(text('persian'), /Tir 1403/);
  assert.match(text('islamic-civil'), /Dhu.*1445/);
});

test('the same as native', { skip }, () => {
  const { random, pick } = randomizer(5784);
  const outcome = (run) => {
    try {
      return String(run());
    } catch (error) {
      return error.name;
    }
  };
  const FIELDS = ['era', 'eraYear', 'year', 'month', 'monthCode', 'day', 'dayOfYear', 'daysInMonth', 'daysInYear', 'monthsInYear', 'inLeapYear'];
  const anyDay = (range) => Native.PlainDate.from('1970-01-01').add({ days: random(-range, range) }).toString();
  let succeeded = 0;
  for (let i = 0; i < 8000; i++) {
    const calendar = pick([...CALENDARS, 'hebrew', 'chinese', 'roc']);
    const [far, one, two] = [90_000_000, 40_000, 40_000].map((range) => `${anyDay(range)}[u-ca=${calendar}]`);
    const overflow = pick(['constrain', 'reject']);
    const sign = pick([1, -1]);
    const duration = { years: sign * random(0, 20), months: sign * random(0, 40), days: sign * random(0, 40) };
    const largestUnit = pick(['year', 'month', 'week']);
    const changes = { year: random(1400, 1450), month: random(1, 14), day: random(1, 31) };
    const code = { monthCode: pick(['M01', 'M05L', 'M03L', 'M06', 'M12', 'M13']), day: random(1, 31), calendar };
    const runs = [
      (T) => FIELDS.map((name) => T.PlainDate.from(far)[name]),
      (T) => T.PlainDate.from(one).add(duration, { overflow }),
      (T) => T.PlainDate.from(one).until(two, { largestUnit }),
      (T) => T.PlainDate.from(one).since(two, { largestUnit }),
      (T) => T.PlainYearMonth.from(one).until(two, { largestUnit: 'year' }),
      (T) => T.PlainDate.from(one).with(changes, { overflow }),
      (T) => T.PlainMonthDay.from(code, { overflow }),
      (T) => T.PlainDate.from(one).toPlainMonthDay(),
    ];
    runs.forEach((run, index) => {
      const [ours, native] = [outcome(() => run(Temporal)), outcome(() => run(Native))];
      assert.equal(ours, native, `run ${index}: ${JSON.stringify([far, one, two, duration, overflow, largestUnit, changes, code])}`);
      if (!/Error$/.test(ours)) succeeded++;
    });
  }
  assert.ok(succeeded > 45_000, `too few successful comparisons: ${succeeded}`);
});
