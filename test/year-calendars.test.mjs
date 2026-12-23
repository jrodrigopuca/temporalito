/** The calendars that only change the years of ISO 8601: gregory, japanese, buddhist and roc */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Temporal } from 'temporalito/implementation';
import { Native, randomizer, skip } from './parity.mjs';

const { Instant, PlainDate, PlainDateTime, PlainMonthDay, PlainYearMonth, ZonedDateTime } = Temporal;
const calendar = 'gregory';
const G = '[u-ca=gregory]';

test('eras have no year 0', () => {
  const eraOf = (date) => [date.era, date.eraYear, date.year];
  assert.deepEqual(eraOf(PlainDate.from(`2024-07-05${G}`)), ['ce', 2024, 2024]);
  assert.deepEqual(eraOf(PlainDateTime.from(`0001-01-01T00:00${G}`)), ['ce', 1, 1]);
  assert.deepEqual(eraOf(PlainYearMonth.from(`0000-12-31${G}`)), ['bce', 1, 0]);
  assert.deepEqual(eraOf(ZonedDateTime.from(`-000043-03-15T12:00[UTC]${G}`)), ['bce', 44, -43]);
  assert.deepEqual(eraOf(PlainDate.from('2024-07-05')), [undefined, undefined, 2024]);
});

test('years given as an era', () => {
  const from = (fields) => PlainDate.from({ month: 3, day: 15, calendar, ...fields }).toString();
  assert.equal(from({ era: 'bce', eraYear: 44 }), `-000043-03-15${G}`);
  assert.equal(from({ era: 'ad', eraYear: 2024, year: 2024 }), `2024-03-15${G}`);
  assert.throws(() => from({ era: 'ce' }), TypeError);
  assert.throws(() => from({ eraYear: 5, year: 5 }), TypeError);
  assert.throws(() => from({ era: 'heisei', eraYear: 5 }), RangeError);
  assert.throws(() => from({ era: 'ce', eraYear: 5, year: 6 }), RangeError);
  assert.throws(() => from({ calendar: 'iso8601', era: 'ce', eraYear: 5 }), TypeError);
});

test('with() replaces the whole year', () => {
  const date = PlainDate.from(`2024-07-05${G}`);
  assert.equal(date.with({ era: 'bce', eraYear: 1 }).toString(), `0000-07-05${G}`);
  assert.equal(date.with({ year: -5 }).era, 'bce');
  assert.throws(() => date.with({ era: 'bce' }), TypeError);
});

test('it does not number weeks', () => {
  const date = PlainDate.from(`2024-07-05${G}`);
  assert.deepEqual([date.weekOfYear, date.yearOfWeek], [undefined, undefined]);
  assert.equal(date.withCalendar('iso8601').weekOfYear, 27);
});

test('months and days need a complete date in strings', () => {
  assert.equal(PlainYearMonth.from(`2024-07-05${G}`).toString(), `2024-07-01${G}`);
  assert.equal(PlainMonthDay.from(`2024-07-05${G}`).toString(), `1972-07-05${G}`);
  assert.throws(() => PlainYearMonth.from(`2024-07${G}`), RangeError);
  assert.throws(() => PlainMonthDay.from(`07-05${G}`), RangeError);
});

test('the number of a month needs a year, but its code does not', () => {
  assert.equal(PlainMonthDay.from({ monthCode: 'M02', day: 29, calendar }).toString(), `1972-02-29${G}`);
  assert.equal(PlainMonthDay.from({ year: 2023, month: 2, day: 29, calendar }).toString(), `1972-02-28${G}`);
  assert.throws(() => PlainMonthDay.from({ month: 2, day: 29, calendar }), TypeError);
  assert.equal(PlainMonthDay.from({ month: 2, day: 29 }).toString(), '02-29');
  assert.equal(PlainMonthDay.from(`2024-07-05${G}`).toPlainDate({ era: 'bce', eraYear: 44 }).year, -43);
});

test('calendars do not mix', () => {
  const [iso, gregorian] = [PlainDate.from('2024-07-05'), PlainDate.from(`2024-07-05${G}`)];
  assert.equal(iso.equals(gregorian), false);
  assert.equal(PlainDate.compare(iso, gregorian), 0);
  assert.throws(() => iso.until(gregorian), RangeError);
  assert.throws(() => iso.withCalendar('gregorian'), RangeError);
});

test('toLocaleString of months and days', () => {
  const month = PlainYearMonth.from(`2024-07-01${G}`);
  const day = PlainMonthDay.from(`2024-07-05${G}`);
  assert.equal(month.toLocaleString('es', { dateStyle: 'long' }), 'julio de 2024');
  assert.equal(month.toLocaleString('en-US'), '7/2024');
  assert.equal(day.toLocaleString('es', { dateStyle: 'long' }), '5 de julio');
  assert.equal(day.toLocaleString('en-US', { month: 'short', day: 'numeric' }), 'Jul 5');
  assert.throws(() => month.toLocaleString('th'), RangeError); // Thai uses the Buddhist calendar
  assert.throws(() => PlainDate.from(`2024-07-05${G}`).toLocaleString('th'), RangeError);
  assert.throws(() => ZonedDateTime.from(`2024-07-05[UTC]${G}`).toLocaleString('th'), RangeError);
  assert.equal(Instant.fromEpochMilliseconds(0).toLocaleString('th', { timeZone: 'UTC', year: 'numeric', calendar }), '1970');
});

test('japanese eras change in the middle of a year', () => {
  const eraOf = (text) => {
    const { era, eraYear, year } = PlainDate.from(`${text}[u-ca=japanese]`);
    return `${era} ${eraYear} ${year}`;
  };
  assert.equal(eraOf('2019-05-01'), 'reiwa 1 2019');
  assert.equal(eraOf('2019-04-30'), 'heisei 31 2019');
  assert.equal(eraOf('1989-01-08'), 'heisei 1 1989');
  assert.equal(eraOf('1989-01-07'), 'showa 64 1989');
  assert.equal(eraOf('1926-12-25'), 'showa 1 1926');
  assert.equal(eraOf('1926-12-24'), 'taisho 15 1926');
  assert.equal(eraOf('1912-07-30'), 'taisho 1 1912');
  assert.equal(eraOf('1912-07-29'), 'meiji 45 1912');
  assert.equal(eraOf('1873-01-01'), 'meiji 6 1873');
  assert.equal(eraOf('1872-12-31'), 'ce 1872 1872');
  assert.equal(eraOf('0000-12-31'), 'bce 1 0');
  // A year past the end of an era belongs to the next one
  const date = PlainDate.from({ era: 'heisei', eraYear: 36, month: 7, day: 5, calendar: 'japanese' });
  assert.deepEqual([date.era, date.eraYear], ['reiwa', 6]);
});

test('buddhist and roc number the years in their own way', () => {
  const buddhist = PlainDate.from('2024-02-29[u-ca=buddhist]');
  assert.deepEqual([buddhist.year, buddhist.era, buddhist.eraYear, buddhist.inLeapYear], [2567, 'be', 2567, true]);
  assert.equal(buddhist.with({ year: 2568 }).toString(), '2025-02-28[u-ca=buddhist]');
  assert.equal(buddhist.add({ years: 1 }).year, 2568);
  const roc = PlainDate.from({ year: 113, month: 7, day: 5, calendar: 'roc' });
  assert.equal(roc.toString(), '2024-07-05[u-ca=roc]');
  const before = PlainYearMonth.from('1911-12-31[u-ca=roc]');
  assert.deepEqual([before.year, before.era, before.eraYear], [0, 'broc', 1]);
  assert.equal(before.toPlainDate({ day: 31 }).toString(), '1911-12-31[u-ca=roc]');
  assert.equal(PlainMonthDay.from('2024-02-29[u-ca=roc]').toPlainDate({ year: 114 }).toString(), '2025-02-28[u-ca=roc]');
});

test('their texts are those of Date', () => {
  const [text, date] = ['2024-07-05', new Date('2024-07-05T12:00Z')];
  for (const id of ['gregory', 'japanese', 'buddhist', 'roc']) {
    for (const locale of ['en-US', 'es', 'ja', 'th', 'zh-TW']) {
      for (const dateStyle of ['full', 'long', 'medium', 'short']) {
        const options = { calendar: id, dateStyle };
        assert.equal(PlainDate.from(`${text}[u-ca=${id}]`).toLocaleString(locale, options),
          date.toLocaleDateString(locale, { ...options, timeZone: 'UTC' }));
      }
    }
  }
  assert.equal(PlainYearMonth.from(`${text}[u-ca=japanese]`).toLocaleString('ja-u-ca-japanese', { dateStyle: 'long' }), '令和6年7月');
});

test('the same as native', { skip }, () => {
  const { random, pick, date } = randomizer(1582);
  const ERAS = {
    gregory: ['ce', 'bce', 'ad', 'bc'],
    japanese: ['reiwa', 'heisei', 'showa', 'taisho', 'meiji', 'ce', 'bc'],
    buddhist: ['be'],
    roc: ['roc', 'broc'],
  };
  const outcome = (run) => {
    try {
      return String(run());
    } catch (error) {
      return error.name;
    }
  };
  const maybe = (name, values) => (random(0, 1) ? { [name]: pick(values) } : {});
  let succeeded = 0;
  for (let i = 0; i < 6000; i++) {
    const calendar = pick(Object.keys(ERAS));
    const G = `[u-ca=${calendar}]`;
    // Without combinations of era and year where V8 is more lenient than the spec
    const year = pick([{}, { year: random(-50, 2100) }, { era: pick(ERAS[calendar]), eraYear: random(-5, 2100) }]);
    const changes = { ...year, ...pick([{ month: random(1, 13) }, maybe('monthCode', ['M02', 'M12', 'M13'])]), ...maybe('day', [1, 28, 29, 31]) };
    const fields = { month: 2, day: random(1, 31), calendar, ...changes };
    if (changes.monthCode) delete fields.month;
    const options = { overflow: pick(['constrain', 'reject']) };
    const text = date();
    for (const type of ['PlainDate', 'PlainDateTime', 'PlainYearMonth', 'PlainMonthDay', 'ZonedDateTime']) {
      const start = `${text}T00:00${type === 'ZonedDateTime' ? '[Europe/Madrid]' : ''}${G}`;
      const zone = type === 'ZonedDateTime' ? { timeZone: 'Europe/Madrid' } : {};
      const runs = [
        (T) => ['era', 'eraYear', 'year', 'monthCode'].map((name) => T[type].from(start)[name]),
        (T) => T[type].from({ ...fields, ...zone }, options),
        (T) => T[type].from(start).with(changes, options),
        (T) => T.Duration.from({ days: 400 }).round({ largestUnit: 'year', relativeTo: { ...fields, ...zone } }),
      ];
      for (const run of runs) {
        const [ours, native] = [outcome(() => run(Temporal)), outcome(() => run(Native))];
        assert.equal(ours, native, `${type} ${start} ${JSON.stringify([fields, changes, options])}`);
        if (!/Error$/.test(ours)) succeeded++;
      }
    }
  }
  assert.ok(succeeded > 50000, `too few successful comparisons: ${succeeded}`);
});
