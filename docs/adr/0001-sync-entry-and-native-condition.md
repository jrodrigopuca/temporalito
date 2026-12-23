# ADR-1: Synchronous entry; apps drop the implementation with an export condition

- Status: accepted
- Drivers: the primary users are libraries, which cannot make their consumers await a load or
  modify globals. `temporal-polyfill` 1.0.9 also prefers native Temporal, but statically imports
  its implementation (about 33 kB gzip for the basic global build), so native users ship it too.
- Decision: `temporalito` (`src/index.ts`) synchronously exports native Temporal or our
  implementation and never touches the global. An app whose targets all have Temporal enables the
  `temporal-native` condition, which resolves every library's import to `src/native.ts`.
- Rejected: an async `loadTemporal()` as the main entry. It avoids the download at run time, but
  libraries cannot use it.
- Tradeoff accepted: without the condition everyone ships the implementation, and libraries must
  keep `temporalito` external instead of bundling it.
- Revisit if: `npm run test:bundlers` cannot be kept green on a major bundler, or apps rather than
  libraries become the main users.
