/** app -> third-party library -> temporalito: the app's condition alone must drop the implementation. */
import assert from 'node:assert/strict';
import { execFileSync, execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import * as esbuild from 'esbuild';
import { build as viteBuild } from 'vite';
import webpack from 'webpack';

const root = realpathSync(mkdtempSync(join(tmpdir(), 'temporalito-')));
after(() => rmSync(root, { recursive: true, force: true }));

const self = join(root, 'node_modules/temporalito');
const lib = join(root, 'node_modules/some-lib');
mkdirSync(self, { recursive: true });
mkdirSync(lib);
// What npm would publish, already built
execSync(`npm pack --ignore-scripts --silent --pack-destination "${root}"`);
const tarball = readdirSync(root).find((file) => file.endsWith('.tgz'));
execFileSync('tar', ['xzf', join(root, tarball), '-C', self, '--strip-components=1']);
writeFileSync(join(lib, 'package.json'), '{"name":"some-lib","type":"module","exports":"./index.js"}');
writeFileSync(join(lib, 'index.js'),
  "import { Temporal } from 'temporalito'; export const day = (s) => Temporal.PlainDate.from(s).day;");
const entry = join(root, 'app.js');
writeFileSync(entry, "import { day } from 'some-lib'; globalThis.result = day('2024-02-29');");

const bundlers = {
  async esbuild(conditions) {
    const { outputFiles } = await esbuild.build({ entryPoints: [entry], bundle: true, minify: true, write: false,
      format: 'esm', conditions });
    return outputFiles[0].text;
  },
  async vite(conditions) {
    const { defaultClientConditions } = await import('vite');
    const result = await viteBuild({ root, configFile: false, logLevel: 'silent',
      resolve: { conditions: [...conditions, ...defaultClientConditions] },
      build: { write: false, rollupOptions: { input: entry } } });
    return [result].flat()[0].output[0].code;
  },
  async webpack(conditions) {
    const path = join(root, 'out');
    await new Promise((resolve, reject) => webpack({ mode: 'production', context: root, entry,
      output: { path, filename: 'app.js' }, resolve: { conditionNames: [...conditions, '...'] } },
      (error, stats) => (error || stats.hasErrors() ? reject(error ?? new Error(stats.toString())) : resolve())));
    return readFileSync(join(path, 'app.js'), 'utf8');
  },
};

// Text that only the implementation contains
const MARKER = 'Use Temporal.PlainDate.compare()';
for (const [name, bundle] of Object.entries(bundlers)) {
  test(name, async (t) => {
    const full = await bundle([]);
    const native = await bundle(['temporal-native']);
    assert.ok(full.includes(MARKER), 'default bundle carries the implementation');
    assert.ok(!native.includes(MARKER), 'native bundle does not');
    const size = (code) => gzipSync(code).length;
    assert.ok(size(native) < 1024);
    t.diagnostic(`${name}: ${size(full)} B -> ${size(native)} B gzip`);
  });
}

test('the package works in Node, also with require', () => {
  writeFileSync(join(root, 'app.mjs'), `import { Temporal } from 'temporalito';
import { Temporal as Ours } from 'temporalito/implementation';
console.log(Temporal.PlainDate.from('2024-02-29').day, Ours.PlainDate.from('2024-02-29').day);`);
  writeFileSync(join(root, 'app.cjs'), "console.log(require('temporalito').Temporal.PlainDate.from('2024-02-29').day);");
  const run = (file) => execFileSync(process.execPath, [join(root, file)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  assert.equal(run('app.mjs'), '29 29');
  assert.equal(run('app.cjs'), '29');
});
