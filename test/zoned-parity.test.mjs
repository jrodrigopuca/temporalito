/** Random comparison of ZonedDateTime with the engine's own, mostly near clock changes. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MODES, Native, comparer, diverges, randomizer, skip } from './parity.mjs';

const UNITS = ['year', 'month', 'week', 'day', 'hour', 'minute', 'second', 'millisecond', 'microsecond', 'nanosecond'];
const ZONES = ['Europe/Madrid', 'America/New_York', 'America/Sao_Paulo', 'Pacific/Apia', 'Australia/Lord_Howe',
  'Africa/Casablanca', 'Asia/Tehran', 'America/St_Johns', 'Asia/Kolkata', 'UTC', '+05:30'];

function samples(seed) {
  const tools = randomizer(seed);
  const { random, pick, date, time } = tools;
  const transitions = ZONES.map((zone) => {
    const list = [];
    let at = Native.Instant.from('1900-01-01T00:00Z').toZonedDateTimeISO(zone);
    while ((at = at.getTimeZoneTransition('next')) && at.year < 2040) list.push(at);
    return list;
  });
  /** Often within two days of a clock change, and often at exactly a whole number of hours from it */
  const instant = (zone) => {
    const list = transitions[ZONES.indexOf(zone)];
    if (list.length === 0 || random(0, 3) === 0) return Native.Instant.from(`${date()}T${time()}Z`);
    const near = pick(list).add({ hours: random(-48, 48) });
    return (random(0, 1) ? near : near.add({ minutes: random(-59, 59) }).add({ nanoseconds: random(-1e9, 1e9) })).toInstant();
  };
  const local = (zone) => instant(zone).toZonedDateTimeISO(zone).toPlainDateTime().toString();
  return { ...tools, instant, local };
}

test('reading, printing and changing', { skip }, () => {
  const same = comparer();
  const { random, pick, time, instant, local } = samples(23);
  for (let i = 0; i < 12_000; i++) {
    const zone = pick(ZONES);
    const text = instant(zone).toZonedDateTimeISO(zone).toString();
    const plain = local(zone);
    const clock = time();
    const options = { disambiguation: pick(['compatible', 'earlier', 'later', 'reject']),
      offset: pick(['use', 'ignore', 'prefer', 'reject']), overflow: pick(['constrain', 'reject']) };
    const offset = pick(['', '+02:00', '-03:00', '+01:00', '+14:00', '-10:00']);
    const print = { smallestUnit: pick(UNITS.slice(5)), roundingMode: pick(MODES), offset: pick(['auto', 'never']),
      timeZoneName: pick(['auto', 'never', 'critical']), calendarName: pick(['auto', 'always']) };
    const change = pick([{ hour: random(0, 25) }, { day: random(1, 32) }, { minute: 30, offset: '+01:00' }, { month: 2, second: 5 }]);
    const round = { smallestUnit: pick(UNITS.slice(3)), roundingIncrement: pick([1, 1, 2, 5, 15, 30]), roundingMode: pick(MODES) };
    const label = JSON.stringify({ text, plain, offset, options, clock, print, change, round });
    const at = (T) => T.ZonedDateTime.from(text);
    same((T) => T.ZonedDateTime.from(`${plain}${offset}[${zone}]`, options), label);
    same((T) => T.PlainDateTime.from(plain).toZonedDateTime(zone, options), label);
    same((T) => T.PlainDate.from(plain).toZonedDateTime(zone), label);
    same((T) => T.PlainDate.from(plain).toZonedDateTime({ timeZone: zone, plainTime: '02:30' }), label);
    same((T) => at(T).toString(print), label);
    same((T) => at(T).with(change, options), label);
    same((T) => at(T).round(round), label);
    same((T) => at(T).startOfDay(), label);
    same((T) => at(T).withPlainTime(clock), label);
    same((T) => at(T).hoursInDay, label);
    same((T) => at(T).withTimeZone(ZONES[i % ZONES.length]), label);
    same((T) => `${at(T).offset} ${at(T).offsetNanoseconds} ${at(T).epochMilliseconds} ${at(T).dayOfYear} ${at(T).hour}`, label);
  }
  assert.ok(same.succeeded > 60_000, `too few successful comparisons: ${same.succeeded}`);
});

test('arithmetic', { skip }, () => {
  const same = comparer();
  const { pick, duration, instant } = samples(25);
  for (let i = 0; i < 25_000; i++) {
    const zone = pick(ZONES);
    const one = instant(zone).toZonedDateTimeISO(zone).toString();
    const two = instant(zone).toZonedDateTimeISO(zone).toString();
    const fields = duration(true);
    const smallestUnit = pick(UNITS);
    const largestUnit = pick(UNITS.slice(0, UNITS.indexOf(smallestUnit) + 1));
    const options = { largestUnit, smallestUnit, roundingMode: pick(MODES),
      roundingIncrement: pick(UNITS.indexOf(smallestUnit) < 4 ? [1, 1, 3] : [1, 2, 4]) };
    const label = JSON.stringify({ one, two, fields, options });
    const at = (T) => T.ZonedDateTime.from(one);
    same((T) => at(T).add(fields), label);
    same((T) => at(T).subtract(fields), label);
    same((T) => at(T).until(two, { largestUnit }), label);
    same((T) => T.Duration.from(fields).total({ unit: smallestUnit, relativeTo: at(T) }), label);
    same((T) => T.Duration.compare(fields, { days: 1 }, { relativeTo: one }), label);
    // The divergence described in parity.mjs reaches days too when they follow a time zone
    if (diverges(largestUnit, smallestUnit) || (smallestUnit === 'day' && largestUnit !== 'day')) continue;
    same((T) => at(T).until(two, options), label);
    same((T) => at(T).since(two, options), label);
    same((T) => T.Duration.from(fields).round({ ...options, relativeTo: at(T) }), label);
  }
  assert.ok(same.succeeded > 100_000, `too few successful comparisons: ${same.succeeded}`);
});
