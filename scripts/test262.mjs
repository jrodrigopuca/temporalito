/**
 * Runs the official tests of Temporal against our implementation, in Node.
 * Usage: npm run test262 [-- filter]
 */
import vm from 'node:vm';
import { installScript, loadTests, readHarness, report } from './test262-suite.mjs';

const filter = process.argv[2] ?? '';
const install = new vm.Script(await installScript());

const harness = new Map();
const include = (name) => {
  if (!harness.has(name)) harness.set(name, new vm.Script(readHarness(name), { filename: name }));
  return harness.get(name);
};

let passed = 0;
const failures = [];
for (const { file, source, includes, modes, needsDurationFormat } of loadTests(filter)) {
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
report(passed, failures, filter);
