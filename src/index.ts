/** Default entry: native Temporal when present, our implementation otherwise. No global side effects. */
import { Temporal as Implementation } from './implementation.js';

export const Temporal: typeof Implementation =
  (globalThis as { Temporal?: typeof Implementation }).Temporal ?? Implementation;
