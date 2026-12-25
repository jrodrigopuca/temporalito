# Architecture decisions

| # | Decision | Status |
|---|---|---|
| [0001](0001-sync-entry-and-native-condition.md) | Synchronous entry; apps drop the implementation with an export condition | accepted |
| [0002](0002-time-zones-from-intl-without-rule-cache.md) | Time zone rules come from Intl on every call; only formatters are cached | superseded by 0006 |
| [0003](0003-public-types-are-interfaces.md) | The public types are interfaces that match TypeScript's own Temporal | accepted |
| [0004](0004-one-arithmetic-for-all-calendars.md) | Dates are stored as ISO, and one arithmetic serves every calendar | accepted |
| [0005](0005-zone-aliases-are-data.md) | The aliases of time zones are data that we ship | accepted |
| [0006](0006-offsets-are-kept-by-stretches.md) | Offsets come from Intl once per stretch of 6 days | accepted |
| [0007](0007-a-global-entry-for-apps.md) | Apps can define the global with an entry of its own | accepted |
