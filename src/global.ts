/** Only for apps: defines the global Temporal where there is none. Its types are in /global.d.ts. */
import { Temporal } from './implementation.js';

if (!(globalThis as { Temporal?: unknown }).Temporal) {
  // Like the native one, which is not enumerable
  Object.defineProperty(globalThis, 'Temporal', { value: Temporal, writable: true, enumerable: false, configurable: true });
}
