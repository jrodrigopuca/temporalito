import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Temporal } from 'temporalito/implementation';

const { PlainDate } = Temporal;

test('parses, formats and exposes ISO fields', () => {
  const date = PlainDate.from('2026-12-23');
  assert.equal(`${date}`, '2026-12-23');
  assert.deepEqual([date.year, date.month, date.monthCode, date.day, date.dayOfWeek], [2026, 12, 'M12', 23, 3]);
});

test('overflow constrains by default and can reject', () => {
  const fields = { year: 2023, month: 2, day: 31 };
  assert.equal(PlainDate.from(fields).toString(), '2023-02-28');
  assert.throws(() => PlainDate.from(fields, { overflow: 'reject' }), RangeError);
  assert.equal(PlainDate.from('2024-02-29').with({ year: 2023 }).toString(), '2023-02-28');
});

test('rejects strings that do not name a calendar date', () => {
  for (const text of ['2023-02-29', '2023-01-01T00:00Z', '-000000-01-01', '2023-1-1', '2023-01-01[!foo=bar]']) {
    assert.throws(() => PlainDate.from(text), RangeError, text);
  }
});

test('valueOf throws, so < and > cannot silently misbehave', () => {
  assert.throws(() => PlainDate.from('2024-01-01') < PlainDate.from('2024-01-02'), TypeError);
});

test('accepts dates from another copy of the implementation', async () => {
  // A query string gives a second module graph root with its own class identity.
  const other = await import('../dist/api/plain-date.js?copy');
  const foreign = new other.PlainDate(2024, 2, 29);
  assert.equal(foreign instanceof PlainDate, false);
  assert.equal(PlainDate.from(foreign).toString(), '2024-02-29');
  assert.equal(PlainDate.compare(foreign, '2024-02-29'), 0);
});

test('a foreign date with an unsupported calendar throws instead of being misread as ISO', () => {
  class Foreign {
    get calendarId() { return 'islamic-rgsa'; }
    get year() { return 2024; }
    get month() { return 1; }
    get monthCode() { return 'M01'; }
    get day() { return 1; }
  }
  assert.throws(() => PlainDate.from(new Foreign()), RangeError);
});
