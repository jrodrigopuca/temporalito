/** Compiled, never run: what a TypeScript user of the package can write. */
import { Temporal } from 'temporalito';
import { Temporal as Impl } from 'temporalito/implementation';
const d: Temporal.PlainDate = Temporal.PlainDate.from('2024-01-01');
const same: Impl.PlainDate = d; void same;
function f(x: Temporal.PlainDateLike, y: Temporal.DurationLike): Temporal.PlainDate { return Temporal.PlainDate.from(x).add(y); }
f({ year: 2024, month: 1, day: 1 }, { days: 1 }); f(Temporal.Now.zonedDateTimeISO(), 'P1D');
const ym: Temporal.PlainYearMonth = d.toPlainYearMonth(); const md: Temporal.PlainMonthDay = d.toPlainMonthDay(); void ym; void md;
// @ts-expect-error a string is not a PlainDate
const bad: Temporal.PlainDate = '2024'; void bad;

const zoned = Temporal.ZonedDateTime.from({ year: 2024, month: 1, day: 1, timeZone: 'Europe/Madrid' });
export const next: Temporal.ZonedDateTime | null = zoned.getTimeZoneTransition('next');
export const hours: number = Temporal.Duration.from('P1D').total({ unit: 'hours', relativeTo: zoned });
// @ts-expect-error not a valid option
zoned.add({ days: 1 }, { overflow: 'nope' });
// @ts-expect-error needs a bigint
new Temporal.Instant(0);
