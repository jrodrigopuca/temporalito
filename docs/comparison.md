# Comparison with other polyfills

Measured in December 2026 with `temporalito` after 0.1.0 (see the changelog), `temporal-polyfill` 1.0.9 and `@js-temporal/polyfill` 0.5.1, the latest
versions then. Repeat it with `npm run build && npm run compare`.

## Size

What an app downloads for `import { Temporal }`, bundled with esbuild.

|  | Calendars | Minified and gzip |
| --- | ---: | ---: |
| temporalito | 16 | 24.4 kB |
| temporal-polyfill | 2 | 19.3 kB |
| temporal-polyfill/full | 16 | 23.3 kB |
| @js-temporal/polyfill | 16 | 46.8 kB |

With the `temporal-native` condition, `temporalito` takes 0.2 kB. The others define no such
condition, but `temporal-polyfill` also has an API of functions, `temporal-polyfill/fns`, from which an app only takes what it uses.

## Conformance

Tests that fail in the official suite, at the revision that `scripts/test262-suite.mjs` pins. It is newer than the last version of
`@js-temporal/polyfill`, so part of its failures are changes in the standard.

| Failures in test262 (Node 26.11.1) | built-ins (4628) | intl402 (2071) |
| --- | ---: | ---: |
| temporalito | 0 | 27 |
| temporal-polyfill | 6 | 1539 |
| temporal-polyfill/full | 6 | 18 |
| @js-temporal/polyfill | 59 | 1211 |

- The 27 of `temporalito` pass its objects to `Intl.DateTimeFormat`, which it does not support because it never modifies
  globals. The others were installed as globals, with their own `Intl`.
- `temporal-polyfill` without `/full` only has the calendars `iso8601` and `gregory`, by design.

## Speed

Less is better. On Apple M1, always with the implementation of each package, never the native one. The basic
`temporal-polyfill` is not listed since it shares its code with `/full`.

| Microseconds per operation (Node 26.11.1) | temporalito | temporal-polyfill/full | @js-temporal/polyfill | native |
| --- | ---: | ---: | ---: | ---: |
| Read a date | 0.45 | 0.86 | 1.6 | 0.2 |
| Add months to a date | 0.66 | 0.84 | 5.5 | 0.44 |
| Difference in years to days | 1.2 | 1.1 | 6.4 | 0.84 |
| Compare two dates | 0.038 | 0.11 | 2.7 | 0.26 |
| Read a date and time in a zone | 1.3 | 1.3 | 17 | 0.5 |
| Add a day in a zone | 1.2 | 1.7 | 28 | 0.59 |
| Change of zone, as text | 1.4 | 2.3 | 22 | 1.4 |
| Round a duration from a date | 2.4 | 5.1 | 120 | 0.62 |
| Hebrew month of a date | 1.3 | 1.8 | 11 | 0.64 |
| Chinese month of a date | 1.3 | 27 | fails | 0.63 |

Differences of 20% or less change from one run to another.
