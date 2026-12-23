# temporalito

A spec-faithful polyfill for the JavaScript [Temporal API](https://tc39.es/proposal-temporal/docs/), designed for libraries.

> **Early development, not on npm yet.** All of `Temporal` exists, with the 16 calendars of the standard.

```js
import { Temporal } from 'temporalito'

Temporal.PlainDate.from('2024-02-29').with({ year: 2025 }).toString() // '2025-02-28'
```

- Uses native `Temporal` when available and its own implementation otherwise.
- Never modifies globals.
- Accepts dates created by other Temporal implementations, also in TypeScript.
- Does not teach `Intl.DateTimeFormat` to format its objects, which would mean modifying a global: use `toLocaleString()`.

## For libraries

Keep `temporalito` in `dependencies` and out of your bundle, so that the final app can drop the implementation.
Avoid `instanceof Temporal.PlainDate` on values you receive: they may come from another implementation. Use `Temporal.PlainDate.from(value)`.

## For apps: drop the implementation

If every environment you target has native Temporal, enable the `temporal-native` condition. It applies to all your dependencies at once.

```js
// Vite
import { defaultClientConditions, defineConfig } from 'vite'
export default defineConfig({ resolve: { conditions: ['temporal-native', ...defaultClientConditions] } })

// webpack
export default { resolve: { conditionNames: ['temporal-native', '...'] } }
```

```sh
esbuild app.js --bundle --conditions=temporal-native
node --conditions=temporal-native app.js
```

An environment without native Temporal then fails at startup with an explicit error.

## Status

| Area | State |
|---|---|
| All the classes, `Temporal.Now` and `toLocaleString` | done; passes test262 (`built-ins/Temporal`) |
| Engines | test262 run in Node 22, 24 and 26, Chromium 161, Firefox 162 and Safari 17.4, 26.0 and 27.2 (WebKit builds) |
| Types | interchangeable with the native ones of TypeScript |
| Calendars | done, the 16 of the standard: `iso8601`, `buddhist`, `chinese`, `coptic`, `dangi`, `ethioaa`, `ethiopic`, `gregory`, `hebrew`, `indian`, `islamic-civil`, `islamic-tbla`, `islamic-umalqura`, `japanese`, `persian`, `roc` |

## Development

Requires Node 22.12 or later. Node 26 is recommended, since the parity tests compare against its native Temporal.

```sh
npm install
npm run build          # required before any of the tests
npm test               # unit tests and parity with native Temporal
npm run test:types     # the types, as a consumer sees them
npm run test:bundlers  # the condition in Vite, webpack and esbuild
npm run test262        # official conformance suite, downloaded on first run
npx playwright-core install webkit && npm run test262:browser -- webkit  # the same suite in a browser
npm run bench          # speed of the time zone calculations
```

`src/core` is pure date arithmetic, `src/api` the spec-facing classes, and `src/index.ts` and `src/native.ts` the entries. Dependencies only point from entries to API to core.
Design decisions are in [docs/adr](docs/adr/README.md): read them before changing the architecture.

## License

MIT
