/** Differential test: same inputs through the engine's Temporal and ours. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Temporal as Ours } from 'temporalito/implementation';

const Native = globalThis.Temporal;
const skip = Native ? false : 'this Node has no native Temporal';

const PROPS = ['calendarId', 'era', 'eraYear', 'year', 'month', 'monthCode', 'day', 'dayOfWeek', 'dayOfYear',
  'weekOfYear', 'yearOfWeek', 'daysInWeek', 'daysInMonth', 'daysInYear', 'monthsInYear', 'inLeapYear'];

function snapshot(T, run) {
  try {
    const value = run(T.PlainDate);
    if (!(value instanceof T.PlainDate)) return value;
    return { text: value.toString({ calendarName: 'always' }), ...Object.fromEntries(PROPS.map((p) => [p, value[p]])) };
  } catch (error) {
    return error.name;
  }
}
const same = (run, label) => assert.deepEqual(snapshot(Ours, run), snapshot(Native, run), label);

// Deterministic PRNG (mulberry32), so that failures reproduce.
let seed = 262;
function random(min, max) {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return min + (((t ^ (t >>> 14)) >>> 0) % (max - min + 1));
}

test('20,000 random dates: every property, with() and both overflow modes', { skip }, () => {
  for (let i = 0; i < 20_000; i++) {
    const wide = i % 2 === 0;
    const year = wide ? random(-272000, 276000) : random(1890, 2110);
    const fields = { year, month: random(0, 14), day: random(0, 33) };
    const overflow = i % 3 === 0 ? 'reject' : 'constrain';
    const label = JSON.stringify({ fields, overflow });
    same((D) => D.from(fields, { overflow }), label);
    same((D) => new D(year, fields.month, fields.day), label);
    const change = { month: random(1, 13), year: random(1890, 2110) };
    same((D) => D.from(fields).with(change, { overflow }), label);
  }
});

// Per the spec's AnnotatedTime grammar this is 20:24 at offset -02:29, hence a valid calendar
// string. The V8 in Node 26.11 throws a RangeError. We follow the spec.
const ENGINE_BUG = '2024-0229';

test('string grammar', { skip }, () => {
  const strings = ['2024-02-29', '20240229', '2024-0229', '+002024-02-29', '-000001-01-01', '-000000-01-01',
    '2024-02-29T10', '2024-02-29 10:30', '2024-02-29t103059.123456789', '2024-02-29T10:3059', '2024-02-29T23:59:60',
    '2024-02-29T24:00', '2024-02-29T10:00Z', '2024-02-29T10:00z[UTC]', '2024-02-29Z', '2024-02-29+01:00',
    '2024-02-29T10:00+01:00', '2024-02-29T10:00+01:00:30.5', '2024-02-29T10:00[Europe/Madrid]', '2024-02-29[+01:00]',
    '2024-02-29[+01:00:30]', '2024-02-29[!UTC][u-ca=iso8601]', '2024-02-29[u-ca=ISO8601]', '2024-02-29[u-ca=nope]',
    '2024-02-29[u-ca=iso8601][u-ca=nope]', '2024-02-29[!u-ca=iso8601][u-ca=iso8601]', '2024-02-29[foo=bar]',
    '2024-02-29[!foo=bar]', '2024-02-29[U-CA=iso8601]', '2024-02-29[u-ca=iso8601][UTC]', '2024-02', '02-29', '10:30',
    '', ' 2024-02-29', '2024-02-29T10:00:00,5', '2024-02-29T10:00\u221201:00', '-271821-04-18', '-271821-04-19',
    '+275760-09-13', '+275760-09-14'];
  for (const text of strings) {
    same((D) => D.from(text), `from ${text}`);
    if (text !== ENGINE_BUG) same((D) => new D(2024, 1, 1).withCalendar(text), `withCalendar ${text}`);
  }
  assert.equal(new Ours.PlainDate(2024, 1, 1).withCalendar(ENGINE_BUG).calendarId, 'iso8601');
});

test('native dates are accepted, and non-ISO ones are never misread', { skip }, () => {
  const native = Native.PlainDate.from('2024-02-29');
  assert.equal(Ours.PlainDate.from(native).toString(), '2024-02-29');
  assert.equal(Ours.PlainDate.from(native.withCalendar('hebrew')).toString(), '2024-02-29[u-ca=hebrew]');
  assert.throws(() => Ours.PlainDate.from(native.withCalendar('chinese')), RangeError);
});
