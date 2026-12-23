/** Always our implementation, even where Temporal is native. */
import { Duration } from './api/duration.js';
import { PlainDate } from './api/plain-date.js';

const Temporal = { Duration, PlainDate };
Object.defineProperty(Temporal, Symbol.toStringTag, { value: 'Temporal', configurable: true });
for (const name of Object.keys(Temporal)) Object.defineProperty(Temporal, name, { enumerable: false });

export { Temporal };
