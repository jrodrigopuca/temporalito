/** Default entry: native Temporal when present, our implementation otherwise. No global side effects. */
import { Temporal as Implementation } from './implementation.js';
import type { Temporal as Api } from './types.js';

export const Temporal: typeof Api =
  (globalThis as { Temporal?: typeof Api }).Temporal ?? Implementation;
