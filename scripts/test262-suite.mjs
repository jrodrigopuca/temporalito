/** The official test262 tests of Temporal: which ones there are, what they need, and which are known to fail */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { build } from 'esbuild';

const REVISION = '3bdf15a6e251c469fea90cc613486b84272785a7';
const ROOTS = ['test/built-ins/Temporal', 'test/intl402/Temporal'];
const cache = '.cache/test262';

function download() {
  const git = (...args) => execFileSync('git', ['-C', cache, ...args], { stdio: ['ignore', 'ignore', 'inherit'] });
  if (!existsSync(cache)) {
    execFileSync('git', ['init', '-q', cache]);
    git('remote', 'add', 'origin', 'https://github.com/tc39/test262.git');
  }
  git('sparse-checkout', 'set', 'harness', ...ROOTS);
  try {
    git('rev-parse', '-q', '--verify', 'refs/pinned/' + REVISION);
  } catch {
    git('fetch', '-q', '--depth=1', '--filter=blob:none', 'origin', `${REVISION}:refs/pinned/${REVISION}`);
  }
  git('checkout', '-q', '--force', REVISION);
}

function parse(file) {
  const source = readFileSync(join(cache, 'test', file), 'utf8');
  const meta = /\/\*---([\s\S]*?)---\*\//.exec(source)[1];
  const list = (key) => (new RegExp(`^${key}:\\s*\\[([^\\]]*)\\]`, 'm').exec(meta)?.[1] ?? '')
    .split(',').map((s) => s.trim()).filter(Boolean);
  const flags = list('flags');
  // Fail loudly on metadata that our small runners do not implement.
  if (/^negative:/m.test(meta) || /^includes:\s*$/m.test(meta) || flags.some((f) => !['onlyStrict', 'noStrict'].includes(f))) {
    throw new Error(`Unsupported test metadata: ${file}`);
  }
  return {
    file,
    source,
    includes: ['assert.js', 'sta.js', ...list('includes')],
    modes: flags.includes('onlyStrict') ? ['strict'] : flags.includes('noStrict') ? ['sloppy'] : ['sloppy', 'strict'],
    needsDurationFormat: list('features').includes('Intl.DurationFormat'),
  };
}

/** The tests whose path includes the filter. Downloads the suite the first time. */
export function loadTests(filter) {
  download();
  return ROOTS.flatMap((dir) => readdirSync(join(cache, dir), { recursive: true }).map((f) => `${dir.slice(5)}/${f}`))
    .filter((f) => f.endsWith('.js') && f.includes(filter)).sort().map(parse);
}

export const readHarness = (name) => readFileSync(join(cache, 'harness', name), 'utf8');

/** A script that makes our implementation the global Temporal */
export async function installScript() {
  const { outputFiles } = await build({ entryPoints: ['dist/implementation.js'], bundle: true, write: false,
    format: 'iife', globalName: '__temporalito' });
  return `${outputFiles[0].text}
Object.defineProperty(globalThis, 'Temporal',
  { value: __temporalito.Temporal, writable: true, enumerable: false, configurable: true });`;
}

/** Runs the tests in Node, each in a new global scope where the script has run first */
export function runInNode(script, tests) {
  const install = new vm.Script(script);
  const harness = new Map();
  const include = (name) => {
    if (!harness.has(name)) harness.set(name, new vm.Script(readHarness(name), { filename: name }));
    return harness.get(name);
  };
  let passed = 0;
  const failures = [];
  for (const { file, source, includes, modes, needsDurationFormat } of tests) {
    // Node 22 lacks it
    if (needsDurationFormat && !Intl.DurationFormat) continue;
    try {
      for (const mode of modes) {
        const context = vm.createContext({});
        install.runInContext(context);
        for (const name of includes) include(name).runInContext(context);
        vm.runInContext((mode === 'strict' ? '"use strict";\n' : '') + source, context, { filename: file });
      }
      passed++;
    } catch (error) {
      failures.push([file, `${error?.name}: ${error?.message}`]);
    }
  }
  return { passed, failures };
}

/**
 * Prints the result. Failures are pairs of file and reason. The process fails on any that is not in
 * test262-expected-failures.txt, and on any listed one that now passes.
 */
export function report(passed, failures, filter) {
  const expected = new Set(readFileSync(new URL('test262-expected-failures.txt', import.meta.url), 'utf8')
    .split('\n').filter((line) => line && !line.startsWith('#')));
  const failed = new Set(failures.map(([file]) => file));
  const unexpected = failures.filter(([file]) => !expected.has(file));
  const fixed = [...expected].filter((file) => file.includes(filter) && !failed.has(file));
  for (const [file, reason] of unexpected) console.log(`FAIL ${file}\n     ${reason.slice(0, 200)}`);
  for (const file of fixed) console.log(`NOW PASSES, remove from the expected failures: ${file}`);
  console.log(`test262: ${passed} passed, ${unexpected.length} unexpected failures, ` +
    `${failures.length - unexpected.length} expected failures`);
  if (unexpected.length || fixed.length || passed === 0) process.exitCode = 1;
}
