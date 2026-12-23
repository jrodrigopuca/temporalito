import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mock, test } from 'node:test';
import { Temporal } from 'temporalito/implementation';

const { Now } = Temporal;

test('every method shows the same moment', (t) => {
  t.after(() => mock.timers.reset());
  mock.timers.enable({ apis: ['Date'], now: Date.parse('2024-06-30T22:30:00.123Z') });
  assert.equal(Now.instant().toString(), '2024-06-30T22:30:00.123Z');
  assert.equal(Now.zonedDateTimeISO('Europe/Madrid').toString(), '2024-07-01T00:30:00.123+02:00[Europe/Madrid]');
  assert.equal(Now.plainDateTimeISO('Europe/Madrid').toString(), '2024-07-01T00:30:00.123');
  assert.equal(Now.plainDateISO('Europe/Madrid').toString(), '2024-07-01');
  assert.equal(Now.plainTimeISO('America/New_York').toString(), '18:30:00.123');
});

test('the time zone of the system', () => {
  const code = `import { Temporal } from 'temporalito/implementation';
    console.log(Temporal.Now.timeZoneId(), Temporal.Now.zonedDateTimeISO().timeZoneId);`;
  const run = (TZ) => execFileSync(process.execPath, ['--input-type=module', '-e', code],
    { env: { ...process.env, TZ }, encoding: 'utf8' }).trim();
  assert.equal(run('America/Sao_Paulo'), 'America/Sao_Paulo America/Sao_Paulo');
  assert.equal(run('UTC'), 'UTC UTC');
});
