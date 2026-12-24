# Website

https://jrodrigopuca.github.io/temporalito/

```sh
npm run build && npm run site   # writes site/dist, which any static server can show
```

- `content.mjs` has the words and the examples. Signatures come from `src/types.ts`, and results from running each example
  with our implementation. The build fails if a member has no explanation, or if an example fails.
- `public/` is copied as it is. Examples run in a worker, first with temporalito and then with native `Temporal`.
- It is published by hand: Actions, "Publish website", "Run workflow".

## Design

- **Concept**: the text of a date, taken to pieces. Each class of Temporal is the pieces that it keeps.
- **Colour** belongs to the pieces: date blue, time rust, zone green, calendar purple. Yellow is for actions and warnings, and the
  rest is ink on cool paper.
- **Type**: Martian Mono for headings and anything that is code or data, Atkinson Hyperlegible Next for reading.
- **Shape**: a timetable, with thin rules and square corners. No cards, no shadows.
