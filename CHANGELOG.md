# Changelog

## Unreleased

- Operations with time zones are about 7 times faster.

## 0.1.0

First version.

- All of `Temporal`: `Instant`, `ZonedDateTime`, `PlainDate`, `PlainTime`, `PlainDateTime`, `PlainYearMonth`,
  `PlainMonthDay`, `Duration` and `Now`, with `toLocaleString()`.
- The 16 calendars of the standard.
- `temporalito` uses native `Temporal` when available. `temporalito/implementation` never does.
- The `temporal-native` export condition drops the implementation from an app.
