# ADR-2: Time zone rules come from Intl on every call; only formatters are cached

- Status: superseded by [ADR-6](0006-offsets-are-kept-by-stretches.md)
- Drivers: JavaScript exposes time zone rules only through `Intl.DateTimeFormat`. Creating a
  formatter costs about 35 us, but using one costs about 1 us. Measured with `npm run bench` on Node
  22, 24 and 26: 1.3 us for an offset and 4 us for local time to instant (native: 0.7 us for both).
- Decision: `src/core/timezone.ts` asks Intl each time and caches one formatter per zone. It reads the
  `longOffset` time zone name, which is a single field. Local times are resolved with the offsets 24
  hours before and after. Transitions are searched in 6-day steps, then by bisection.
- Rejected: shipping the time zone database (size, and it goes stale), and caching offsets by
  period (faster, but it adds state and assumptions for a gain under a microsecond).
- Tradeoff accepted: searching for a transition that does not exist walks up to 2100, or back to
  1800, and takes about 5 ms. The 6-day step relies on the closest pair of transitions in the
  database being 6.96 days apart (tz 2026a); `test/timezone-parity.test.mjs` checks every zone.
- Revisit if: that test fails after a time zone database update, or a real use needs many offsets
  or transitions per frame.
