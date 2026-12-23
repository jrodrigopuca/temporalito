# ADR-3: The public types are interfaces that match TypeScript's own Temporal

- Status: accepted
- Drivers: a class with private members is only assignable to itself, so a library typed with our classes
  would reject the native objects of the app that uses it, and the other way round. Changing public
  types after the first release would break their users.
- Decision: `src/types.ts` declares the whole API as interfaces, with the names and shapes of
  `lib.esnext.temporal`. It is the `types` of every entry. The classes must satisfy it to compile.
- Rejected: referencing `lib.esnext.temporal`, which declares a global `Temporal` in projects that may
  not have one, and requires TypeScript 6.
- Tradeoff accepted: the file is maintained by hand. `test/types/interchange.mts` fails if both stop
  accepting each other.
- Revisit if: that test fails after a TypeScript update, or TypeScript offers those types without the global.
