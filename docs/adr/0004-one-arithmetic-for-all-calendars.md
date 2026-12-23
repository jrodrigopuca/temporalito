# ADR-4: Dates are stored as ISO, and one arithmetic serves every calendar

- Status: accepted
- Drivers: the standard has 16 calendars, and only the lengths of their months and years differ. Its rules to add and
  subtract are the same for all. Comparisons and time zones only need the ISO date.
- Decision: objects keep an ISO date and a calendar identifier. Each family of calendars is a `YearSystem`
  (`src/core/year-systems.ts`) that says when years start and how long months are. `src/core/calendar-math.ts`
  has the only implementation of the arithmetic, for ISO as well. Eras are data in `src/core/calendars.ts`.
- Rejected: asking `Intl` for the fields of each date, as other polyfills do. It is slow, it cannot go from fields to
  a date without searching, and its data changes between engines. Also rejected: a separate, faster arithmetic for
  ISO, which would be a second one to keep correct.
- Tradeoff accepted: all calendars travel in the bundle, also for those who only use ISO.
- Tables: `chinese`, `dangi` and `islamic-umalqura` are astronomical, so they need one (`src/core/lunar-data.ts`). It takes
  1.1 kB gzip, comes from native Temporal, and agrees with the Hong Kong Observatory for every day from
  1901 to 2100.
- Revisit if: users who only need ISO ask for a smaller bundle, or an official table changes.
