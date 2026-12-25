# ADR-7: Apps can define the global with an entry of its own

- Status: accepted. Adds an exception to ADR-1, which stays as it is for the main entry
- Drivers: some libraries read `globalThis.Temporal` and leave the polyfill to the app (`@matekit/react` is the first we know of).
  Each app had to write the assignment, and its types, by hand.
- Decision: `temporalito/global` (`src/global.ts`) defines the global where there is none, with the attributes of the native
  one. It is only for apps, never for libraries. With `temporal-native` it resolves to `src/native.ts`. Both files are in
  `sideEffects`, or bundlers would drop an import without names.
- Its types (`global.d.ts`) refer to `lib.esnext.temporal`. ADR-3 rejected that for the main entry because it declares a
  global, which is what this one is for. Declaring it ourselves would clash with projects that already have that lib.
- Tradeoff accepted: these types need TypeScript 6. The entry itself does not.
- Revisit if: libraries start to import it, or users need its types in TypeScript 5.
