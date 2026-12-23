/** Temporal units, largest first. A smaller index is a larger unit. */
export const UNITS = [
  'year', 'month', 'week', 'day', 'hour', 'minute', 'second', 'millisecond', 'microsecond', 'nanosecond',
] as const;

export type Unit = (typeof UNITS)[number];
export type DateUnit = 'year' | 'month' | 'week' | 'day';
export type FixedUnit = Exclude<Unit, 'year' | 'month' | 'week'>;

/** Length in nanoseconds of the units that have a fixed one (days being 24 hours long). */
export const NS_PER: Readonly<Record<FixedUnit, bigint>> = {
  day: 86_400_000_000_000n,
  hour: 3_600_000_000_000n,
  minute: 60_000_000_000n,
  second: 1_000_000_000n,
  millisecond: 1_000_000n,
  microsecond: 1_000n,
  nanosecond: 1n,
};

export function largerUnit(a: Unit, b: Unit): Unit {
  return UNITS.indexOf(a) <= UNITS.indexOf(b) ? a : b;
}

/** Units whose length depends on the date they are counted from. */
export function isCalendarUnit(unit: Unit): unit is 'year' | 'month' | 'week' {
  return unit === 'year' || unit === 'month' || unit === 'week';
}

export function isDateUnit(unit: Unit): unit is DateUnit {
  return isCalendarUnit(unit) || unit === 'day';
}
