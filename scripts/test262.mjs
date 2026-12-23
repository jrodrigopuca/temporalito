/**
 * Runs the official test262 tests of the classes in SUITES against our implementation.
 * Usage: npm run test262 [-- filter]
 * Methods still to be written are listed in PENDING, and implemented methods whose tests need
 * other Temporal classes in test262-expected-failures.txt. Both are reported. The run fails on
 * any unlisted failure and on any listed test that now passes.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import vm from 'node:vm';
import { build } from 'esbuild';

const REVISION = '3bdf15a6e251c469fea90cc613486b84272785a7';
const ROOT = 'test/built-ins/Temporal';
const SUITES = ['Duration', 'Instant', 'PlainDate', 'PlainDateTime', 'PlainTime'];
const PENDING = ['Instant', 'PlainDate', 'PlainDateTime', 'PlainTime'].flatMap((name) =>
  ['toLocaleString', 'toPlainMonthDay', 'toPlainYearMonth', 'toZonedDateTime', 'toZonedDateTimeISO'].map((method) => `${name}/prototype/${method}`));

const expected = new Set(readFileSync(new URL('test262-expected-failures.txt', import.meta.url), 'utf8')
  .split('\n').filter((line) => line && !line.startsWith('#')));

const cache = '.cache/test262';
const git = (...args) => execFileSync('git', ['-C', cache, ...args], { stdio: ['ignore', 'ignore', 'inherit'] });
if (!existsSync(cache)) {
  execFileSync('git', ['init', '-q', cache]);
  git('remote', 'add', 'origin', 'https://github.com/tc39/test262.git');
}
git('sparse-checkout', 'set', 'harness', ...SUITES.map((name) => `${ROOT}/${name}`));
git('fetch', '-q', '--depth=1', '--filter=blob:none', 'origin', REVISION);
git('checkout', '-q', '--force', 'FETCH_HEAD');

const { outputFiles } = await build({ entryPoints: ['dist/implementation.js'], bundle: true, write: false,
  format: 'iife', globalName: '__temporalito' });
const install = new vm.Script(`${outputFiles[0].text}
Object.defineProperty(globalThis, 'Temporal',
  { value: __temporalito.Temporal, writable: true, enumerable: false, configurable: true });`);

const harness = new Map();
const include = (name) => {
  if (!harness.has(name)) {
    harness.set(name, new vm.Script(readFileSync(join(cache, 'harness', name), 'utf8'), { filename: name }));
  }
  return harness.get(name);
};

const suite = join(cache, ROOT);
const filter = process.argv[2] ?? '';
const files = SUITES.flatMap((name) => readdirSync(join(suite, name), { recursive: true }).map((f) => `${name}/${f}`))
  .filter((f) => f.endsWith('.js') && f.includes(filter)).sort();
let passed = 0;
let pending = 0;
const failures = [];

for (const file of files) {
  if (PENDING.some((dir) => file.startsWith(`${dir}/`))) {
    pending++;
    continue;
  }
  const source = readFileSync(join(suite, file), 'utf8');
  const meta = /\/\*---([\s\S]*?)---\*\//.exec(source)[1];
  const list = (key) => (new RegExp(`^${key}:\\s*\\[([^\\]]*)\\]`, 'm').exec(meta)?.[1] ?? '')
    .split(',').map((s) => s.trim()).filter(Boolean);
  const flags = list('flags');
  // Fail loudly on metadata this small runner does not implement.
  if (/^negative:/m.test(meta) || /^includes:\s*$/m.test(meta) || flags.some((f) => !['onlyStrict', 'noStrict'].includes(f))) {
    failures.push([file, 'unsupported test metadata']);
    continue;
  }
  const modes = flags.includes('onlyStrict') ? [true] : flags.includes('noStrict') ? [false] : [false, true];
  try {
    for (const strict of modes) {
      const context = vm.createContext({});
      install.runInContext(context);
      for (const name of ['assert.js', 'sta.js', ...list('includes')]) include(name).runInContext(context);
      vm.runInContext((strict ? '"use strict";\n' : '') + source, context, { filename: relative('.', join(suite, file)) });
    }
    passed++;
  } catch (error) {
    failures.push([file, `${error?.name}: ${error?.message}`]);
  }
}

const unexpected = failures.filter(([file]) => !expected.has(file));
const failed = new Set(failures.map(([file]) => file));
const fixed = [...expected].filter((file) => file.includes(filter) && !failed.has(file));

for (const [file, reason] of unexpected) console.log(`FAIL ${file}\n     ${reason.slice(0, 200)}`);
for (const file of fixed) console.log(`NOW PASSES, remove from the expected failures: ${file}`);
console.log(`test262 ${SUITES.join(', ')}: ${passed} passed, ${unexpected.length} unexpected failures, ` +
  `${failures.length - unexpected.length} expected failures, ${pending} pending (methods not implemented)`);
if (unexpected.length || fixed.length || passed === 0) process.exitCode = 1;
