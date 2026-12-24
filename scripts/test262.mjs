/**
 * Runs the official tests of Temporal against our implementation, in Node.
 * Usage: npm run test262 [-- filter]
 */
import { installScript, loadTests, report, runInNode } from './test262-suite.mjs';

const filter = process.argv[2] ?? '';
const { passed, failures } = runInNode(await installScript(), loadTests(filter));
report(passed, failures, filter);
