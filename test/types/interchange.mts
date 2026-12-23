/** Our types and TypeScript's own accept each other. Compiled, never run. */
import { Temporal as Ours } from 'temporalito';

type Same<A, B> = [A, B] extends [B, A] ? true : false;
type Names = 'Duration' | 'Instant' | 'PlainDate' | 'PlainDateTime' | 'PlainMonthDay' | 'PlainTime' | 'PlainYearMonth' | 'ZonedDateTime';
export const classes: { [N in Names]: Same<InstanceType<(typeof Ours)[N]>, InstanceType<(typeof Temporal)[N]>> } = {
  Duration: true, Instant: true, PlainDate: true, PlainDateTime: true, PlainMonthDay: true, PlainTime: true,
  PlainYearMonth: true, ZonedDateTime: true,
};
export const whole: Same<typeof Ours, typeof Temporal> = true;

declare const native: Temporal.ZonedDateTime;
export const ours: Ours.ZonedDateTime = native;
export const back: Temporal.PlainDate = Ours.PlainDate.from(native).add(native.until(ours));
