/** Runs examples away from the page, which can stop it if they never end */
import { evaluate } from './evaluate.js';

self.onmessage = async ({ data: { engine, codes } }) => {
  if (engine === 'temporalito') {
    const { Temporal } = await import('./temporalito.js');
    Object.defineProperty(globalThis, 'Temporal', { value: Temporal, writable: true, configurable: true });
  }
  self.postMessage(codes.map(evaluate));
};
