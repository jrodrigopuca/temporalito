# temporalito

A spec-faithful polyfill for the JavaScript [Temporal API](https://tc39.es/proposal-temporal/docs/), designed for libraries.

```sh
npm install temporalito
```

```js
import { Temporal } from 'temporalito'

const date = Temporal.PlainDate.from('2024-02-29')
date.add({ years: 1 }).toString()                              // '2025-02-28'
date.until('2024-12-25', { largestUnit: 'month' }).toString()  // 'P9M26D'

const meeting = Temporal.ZonedDateTime.from('2024-03-31T09:00[Europe/Madrid]')
meeting.withTimeZone('America/New_York').toString()            // '2024-03-31T03:00:00-04:00[America/New_York]'

Temporal.PlainDate.from('2024-02-10').withCalendar('chinese').monthCode // 'M01'
```

- Uses native `Temporal` when available and its own implementation otherwise.
- All of `Temporal`, with the 16 calendars of the standard and every time zone that the environment knows.
- Never modifies globals, unless an app [asks for it](#for-apps-define-the-global), and has no dependencies.
- About 24 kB gzip, or 0.2 kB when the app only targets environments with native `Temporal`.
- Accepts dates created by other Temporal implementations, also in TypeScript.

See the [comparison with other polyfills](docs/comparison.md) in size, conformance and speed.

The [website](https://jrodrigopuca.github.io/temporalito/) has a reference with examples to edit and run, and a playground that compares
this package with the native `Temporal` of your browser. The [documentation of Temporal](https://developer.mozilla.org/docs/Web/JavaScript/Reference/Global_Objects/Temporal) is the documentation of this package.

## Good to know

- It is ESM. `require('temporalito')` also works, from Node 22.12.
- `Intl.DateTimeFormat` cannot format its objects, since that would mean modifying a global: use `toLocaleString()`.
- Native `Temporal` is used as it is, with its bugs. Node 26 before 26.14, for example, may round a duration one unit too far.
  To get the same results everywhere, import from `temporalito/implementation`, which never uses the native one.
- Until 1.0.0, a minor version may contain breaking changes.

## For libraries

Keep `temporalito` in `dependencies` and out of your bundle, so that the final app can drop the implementation.
Avoid `instanceof Temporal.PlainDate` on values you receive: they may come from another implementation. Use `Temporal.PlainDate.from(value)`.

## For apps: define the global

Some libraries read `globalThis.Temporal` and leave the polyfill to the app, like the date picker of `@matekit/react`.
Import this once, before the code that needs it:

```js
import 'temporalito/global'
```

It defines `globalThis.Temporal` only where there is none. To download the implementation only there too, load it on demand:

```js
if (!('Temporal' in globalThis)) {
  void import('temporalito/global')
}
```

This is asynchronous, so `Temporal` may not be there in the first render. If you need it by then, use the static import, which adds
about 24 kB gzip for everyone.

It also gives TypeScript 6 or later the types of the global. **Libraries must not import it**: whether there is a global is up to the app.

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
npm run test:bundlers  # the package as published, in Node, Vite, webpack and esbuild
npm run test262        # official conformance suite, downloaded on first run
npx playwright-core install webkit && npm run test262:browser -- webkit  # the same suite in a browser
npm run site           # the website, in site/dist
npm run compare        # size, conformance and speed next to other polyfills
npm run bench          # speed of the time zone calculations
```

`src/core` is pure date arithmetic, `src/api` the spec-facing classes, and `src/index.ts`, `src/native.ts` and `src/global.ts` the entries. Dependencies only point from entries to API to core.
Design decisions are in [docs/adr](docs/adr/README.md): read them before changing the architecture.

## License

MIT
