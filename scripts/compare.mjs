/**
 * Compares the size, conformance and speed of the polyfills of Temporal, and prints tables in Markdown.
 * Usage: npm run build && npm run compare [-- size|test262|speed]
 * The others are installed in .cache, with fixed versions. To update them, change OTHERS.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { loadTests, runInNode } from './test262-suite.mjs';

const OTHERS = ['temporal-polyfill@1.0.9', '@js-temporal/polyfill@0.5.1'];
const dir = resolve('.cache/compare', OTHERS.join('+').replace(/[@/]+/g, '_'));
if (!existsSync(`${dir}/node_modules`)) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/package.json`, '{"private":true,"type":"module"}');
  execFileSync('npm', ['install', '--silent', '--ignore-scripts', ...OTHERS], { cwd: dir, stdio: 'inherit' });
}

const ours = resolve('dist');
// As their documentation says to install them, which includes Intl and Date
const PATCH_GLOBALS = `
Object.defineProperty(globalThis, 'Temporal', { value: Temporal, writable: true, configurable: true });
Object.defineProperty(Intl, 'DateTimeFormat', { value: PolyfillIntl.DateTimeFormat, writable: true, configurable: true });
Object.defineProperty(Date.prototype, 'toTemporalInstant', { value: toTemporalInstant, writable: true, configurable: true });`;
/** entry: what an app imports. implementation: the same, but never native. install: makes it global, for test262. */
const POLYFILLS = [
  { name: 'temporalito', calendars: 16, entry: `${ours}/index.js`, implementation: `${ours}/implementation.js`,
    install: `import { Temporal } from '${ours}/implementation.js';
Object.defineProperty(globalThis, 'Temporal', { value: Temporal, writable: true, configurable: true });` },
  { name: 'temporal-polyfill', calendars: 2, entry: 'temporal-polyfill', implementation: 'temporal-polyfill/implementation',
    install: "import { installImplementation } from 'temporal-polyfill/shim'; installImplementation();" },
  { name: 'temporal-polyfill/full', calendars: 16, entry: 'temporal-polyfill/full',
    implementation: 'temporal-polyfill/full/implementation',
    install: "import { installImplementation } from 'temporal-polyfill/full/shim'; installImplementation();" },
  { name: '@js-temporal/polyfill', calendars: 16, entry: '@js-temporal/polyfill', implementation: '@js-temporal/polyfill',
    install: `import { Temporal, Intl as PolyfillIntl, toTemporalInstant } from '@js-temporal/polyfill';${PATCH_GLOBALS}` },
];

async function bundle(contents, options) {
  const { outputFiles } = await build({ stdin: { contents, resolveDir: dir }, bundle: true, write: false,
    target: 'es2022', ...options });
  return outputFiles[0].text;
}

function table(headers, rows) {
  const line = (cells) => `| ${cells.join(' | ')} |`;
  console.log([line(headers), line(headers.map((_, i) => (i ? '---:' : '---'))), ...rows.map(line)].join('\n') + '\n');
}

async function size() {
  const rows = [];
  for (const { name, calendars, entry } of POLYFILLS) {
    const code = await bundle(`import { Temporal } from '${entry}'; globalThis.result = Temporal;`,
      { minify: true, format: 'esm' });
    rows.push([name, calendars, `${(gzipSync(code, { level: 9 }).length / 1000).toFixed(1)} kB`]);
  }
  table(['', 'Calendars', 'Minified and gzip'], rows);
}

async function test262() {
  const tests = loadTests('');
  const [core, intl] = ['built-ins', 'intl402'].map((part) => tests.filter(({ file }) => file.startsWith(part)));
  const rows = [];
  for (const { name, install } of POLYFILLS) {
    // Native Temporal would hide the polyfill
    const script = `delete globalThis.Temporal;\n${await bundle(install, { format: 'iife' })}`;
    const failed = [core, intl].map((part) => runInNode(script, part).failures);
    if (process.argv[3]) for (const [file, reason] of failed.flat()) console.log(name, file, reason.slice(0, 150));
    rows.push([name, ...failed.map((list) => list.length)]);
  }
  table([`Failures in test262 (Node ${process.versions.node})`, `built-ins (${core.length})`, `intl402 (${intl.length})`], rows);
}

const OPERATIONS = [
  ['Read a date', (T) => (i) => T.PlainDate.from(`2024-02-${10 + (i % 19)}`)],
  ['Add months to a date', (T, date = T.PlainDate.from('2024-01-31')) => (i) => date.add({ months: i % 50 })],
  ['Difference in years to days', (T, date = T.PlainDate.from('1990-05-17')) =>
    (i) => date.until({ year: 2024, month: 1 + (i % 12), day: 5 }, { largestUnit: 'year' })],
  ['Compare two dates', (T, a = T.PlainDate.from('2024-01-31'), b = T.PlainDate.from('2024-02-01')) =>
    () => T.PlainDate.compare(a, b)],
  ['Read a date and time in a zone', (T) => (i) => T.ZonedDateTime.from(`2024-0${1 + (i % 9)}-15T10:00[Europe/Madrid]`)],
  ['Add a day in a zone', (T, date = T.ZonedDateTime.from('2024-01-31T10:00[Europe/Madrid]')) => (i) => date.add({ days: i % 300 })],
  ['Change of zone, as text', (T, instant = T.Instant.from('2024-01-31T10:00Z')) =>
    (i) => instant.add({ hours: i % 5000 }).toZonedDateTimeISO('America/New_York').toString()],
  ['Round a duration from a date', (T, duration = T.Duration.from('P1Y3M40D')) =>
    (i) => duration.round({ largestUnit: 'year', smallestUnit: 'month', relativeTo: `2024-01-${10 + (i % 19)}` })],
  ['Hebrew month of a date', (T, date = T.PlainDate.from('2024-01-31[u-ca=hebrew]')) => (i) => date.add({ days: i % 1000 }).monthCode],
  ['Chinese month of a date', (T, date = T.PlainDate.from('2024-01-31[u-ca=chinese]')) => (i) => date.add({ days: i % 1000 }).monthCode],
];

let sink;
/** Microseconds per call: the median of several rounds, after warming up */
function measure(run) {
  const round = (ms) => {
    const start = performance.now();
    let calls = 0;
    let elapsed;
    do {
      for (let i = 0; i < 20; i++) sink = run(calls++);
      elapsed = performance.now() - start;
    } while (elapsed < ms);
    return (elapsed * 1000) / calls;
  };
  round(150);
  return [1, 2, 3, 4, 5].map(() => round(60)).sort((a, b) => a - b)[2];
}

function attempt(action) {
  try {
    return action();
  } catch {
    return 'fails';
  }
}

async function speed() {
  const load = async (path) => {
    const file = `${dir}/speed-${path.replace(/\W+/g, '_')}.mjs`;
    writeFileSync(file, await bundle(`export { Temporal } from '${path}';`, { format: 'esm' }));
    return (await import(pathToFileURL(file))).Temporal;
  };
  // The basic build of temporal-polyfill shares its code with the full one
  const columns = [];
  for (const { name, implementation } of POLYFILLS) {
    if (name !== 'temporal-polyfill') columns.push([name, await load(implementation)]);
  }
  if (globalThis.Temporal) columns.push(['native', globalThis.Temporal]);
  table([`Microseconds per operation (Node ${process.versions.node})`, ...columns.map(([name]) => name)],
    OPERATIONS.map(([name, prepare]) => [name, ...columns.map(([, T]) => attempt(() => String(Number(measure(prepare(T)).toPrecision(2)))))]));
}

const parts = { size, test262, speed };
const chosen = process.argv[2];
if (chosen && !parts[chosen]) throw new Error(`Usage: compare.mjs [${Object.keys(parts).join('|')}]`);
for (const part of chosen ? [chosen] : Object.keys(parts)) await parts[part]();
