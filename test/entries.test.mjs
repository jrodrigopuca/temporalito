import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { Temporal } from 'temporalito';
import { Temporal as Implementation } from 'temporalito/implementation';

const native = globalThis.Temporal;

test('default entry prefers native and falls back to the implementation', () => {
  assert.equal(Temporal, native ?? Implementation);
});

test('importing does not touch the global', () => {
  assert.equal(globalThis.Temporal, native);
});

test('works through require()', () => {
  assert.equal(createRequire(import.meta.url)('temporalito').Temporal, Temporal);
});

test('the temporal-native condition uses native, or fails with a clear message', () => {
  const args = ['--conditions=temporal-native', '--input-type=module', '-e',
    "import { Temporal } from 'temporalito'; console.log(Temporal === globalThis.Temporal)"];
  if (native) {
    assert.equal(execFileSync(process.execPath, args, { encoding: 'utf8' }).trim(), 'true');
  } else {
    const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /no native Temporal/);
  }
});
