/**
 * Runs the official tests of Temporal against our implementation, in a browser.
 * Usage: npm run test262:browser -- chromium|firefox|webkit [filter]
 * The browser must be installed first: npx playwright-core install webkit
 */
import * as playwright from 'playwright-core';
import { installScript, loadTests, readHarness, report } from './test262-suite.mjs';

const [name, filter = ''] = process.argv.slice(2);
if (!['chromium', 'firefox', 'webkit'].includes(name)) throw new Error('Usage: test262-browser.mjs chromium|firefox|webkit [filter]');

const install = await installScript();
const tests = loadTests(filter);
const harness = Object.fromEntries([...new Set(tests.flatMap((test) => test.includes))].map((file) => [file, readHarness(file)]));

/** In the page: gives the failures. Each test has a frame, and so its own globals. */
function runInPage({ install, harness, tests }) {
  function run({ source, includes, modes }) {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const view = frame.contentWindow;
    let failure;
    view.onerror = (message, file, line, column, error) => {
      failure ??= error ? `${error.name}: ${error.message}` : message;
      return true;
    };
    const execute = (code) => {
      const script = view.document.createElement('script');
      script.textContent = code;
      view.document.body.append(script);
    };
    for (const code of [install, ...includes.map((file) => harness[file])]) execute(code);
    // The other mode only matters to the engine, and Node runs both
    execute((modes[0] === 'strict' ? '"use strict";\n' : '') + source);
    // Safari hides the errors of these scripts, but not those of eval
    if (failure === 'Script error.') {
      try {
        view.eval(source);
      } catch (error) {
        failure = `${error.name}: ${error.message}`;
      }
    }
    frame.remove();
    return failure;
  }
  return tests.filter((test) => !test.needsDurationFormat || Intl.DurationFormat)
    .map((test) => [test.file, run(test)]);
}

const browser = await playwright[name].launch();
try {
  const page = await browser.newPage();
  console.log(`${name} ${browser.version()}`);
  const results = [];
  const BATCH = 100;
  for (let i = 0; i < tests.length; i += BATCH) {
    results.push(...await page.evaluate(runInPage, { install, harness, tests: tests.slice(i, i + BATCH) }));
  }
  const failures = results.filter(([, failure]) => failure);
  report(results.length - failures.length, failures, filter);
} finally {
  await browser.close();
}
