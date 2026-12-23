/** Entry chosen by the "temporal-native" condition. Must never import the implementation at runtime. */
import type { Temporal as Implementation } from './implementation.js';

const native = (globalThis as { Temporal?: typeof Implementation }).Temporal;
if (!native) {
  throw new Error(
    'temporalito: this app was built with the "temporal-native" condition, but this environment has no native Temporal.',
  );
}

export const Temporal: typeof Implementation = native;
