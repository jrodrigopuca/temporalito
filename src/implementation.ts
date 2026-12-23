/** Always our implementation, even where Temporal is native. */
import { Duration } from './api/duration.js';
import { Instant } from './api/instant.js';
import { PlainDate } from './api/plain-date.js';
import { PlainDateTime } from './api/plain-date-time.js';
import { PlainTime } from './api/plain-time.js';

const Temporal = { Duration, Instant, PlainDate, PlainDateTime, PlainTime };
Object.defineProperty(Temporal, Symbol.toStringTag, { value: 'Temporal', configurable: true });
for (const name of Object.keys(Temporal)) Object.defineProperty(Temporal, name, { enumerable: false });

export { Temporal };
