/** Speed of the time zone core next to the engine's Temporal. Usage: npm run build && npm run bench */
import { instantFor, nextTransition, offsetAt, previousTransition } from '../dist/core/timezone.js';

const Native = globalThis.Temporal;
const NS = 1_000_000_000n;
const ZONE = 'Europe/Madrid';
const NOW = BigInt(Date.UTC(2026, 0, 15)) * 1_000_000n;

function measure(run, times) {
  for (let i = 0; i < Math.min(times, 2000); i++) run(i); // warm up
  const start = performance.now();
  for (let i = 0; i < times; i++) run(i);
  return `${(((performance.now() - start) / times) * 1000).toFixed(1)} us`;
}

const instantAt = (i) => NOW + BigInt(i) * 86_400n * NS;
const localAt = (i) => ({ date: { year: 2020 + (i % 10), month: 1 + (i % 12), day: 1 + (i % 28) }, time: 9000n * NS });
const zoned = (zone, ns) => new Native.Instant(ns).toZonedDateTimeISO(zone);
const plain = ({ date }) => new Native.PlainDateTime(date.year, date.month, date.day, 2, 30);

const cases = [
  ['offset at an instant', 50_000, (i) => offsetAt(ZONE, instantAt(i)),
    (i) => zoned(ZONE, instantAt(i)).offsetNanoseconds],
  ['local time to instant', 20_000, (i) => instantFor(ZONE, localAt(i), 'compatible'),
    (i) => plain(localAt(i)).toZonedDateTime(ZONE).epochNanoseconds],
  ['next transition', 500, () => nextTransition(ZONE, NOW), () => zoned(ZONE, NOW).getTimeZoneTransition('next')],
  ['next, zone without any', 50, () => nextTransition('Asia/Tokyo', NOW),
    () => zoned('Asia/Tokyo', NOW).getTimeZoneTransition('next')],
  ['previous, last one in 1951', 50, () => previousTransition('Asia/Tokyo', NOW),
    () => zoned('Asia/Tokyo', NOW).getTimeZoneTransition('previous')],
];
console.table(Object.fromEntries(cases.map(([name, times, ours, native]) =>
  [name, { temporalito: measure(ours, times), native: Native ? measure(native, times) : '-' }])));
