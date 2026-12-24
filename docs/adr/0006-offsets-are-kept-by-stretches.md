# ADR-6: Offsets come from Intl once per stretch of 6 days

- Status: accepted
- Supersedes: ADR-2
- Drivers: ADR-2 kept no offsets because that would save less than a microsecond. But an operation needs several, and the
  name of the zone: reading a `ZonedDateTime` took 11 us, against 1.3 us in `temporal-polyfill` (`npm run compare`).
- Decision: `src/core/timezone.ts` still gets every rule from Intl. For each zone it keeps the offset at the start of
  each stretch of 6 days. If a stretch starts and ends with the same one, it applies to all of it. If not, the
  transition is found by bisection, and kept too. The same operation now takes 1.3 us.
- Rejected: shipping the time zone database (size, and it goes stale).
- Tradeoff accepted: offsets, and not only transitions as before, now rely on the closest pair of transitions in the
  database being over 6 days apart (6.96 in tz 2026a). `test/timezone-parity.test.mjs` checks every zone. Each zone keeps up
  to 7000 stretches, or 115 years, in about 0.2 MB; random dates over longer periods take about 2 us per offset, twice as
  long as without keeping any. Looking for a transition that does not exist still takes about 4 ms the first time.
- Revisit if: that test fails after a time zone database update, or a real use has so many zones that memory matters.
