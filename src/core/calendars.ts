/**
 * What each calendar adds to ISO 8601. For now all have the months, days and years of ISO, so dates are stored and
 * computed as ISO and only the names of the years change.
 */
export interface EraYear {
  readonly era: string;
  readonly eraYear: number;
}

interface Calendar {
  /** Only ISO 8601 numbers its weeks. */
  readonly hasWeekNumbers?: boolean;
  readonly eras?: {
    readonly fromYear: (year: number) => EraYear;
    /** Undefined if there is no such era */
    readonly toYear: (era: string, eraYear: number) => number | undefined;
  };
}

const CALENDARS: ReadonlyMap<string, Calendar> = new Map<string, Calendar>([
  ['iso8601', { hasWeekNumbers: true }],
  ['gregory', {
    eras: {
      // There is no year 0 with eras: the one before 1 CE is 1 BCE.
      fromYear: (year) => (year > 0 ? { era: 'ce', eraYear: year } : { era: 'bce', eraYear: 1 - year }),
      toYear: (era, eraYear) => {
        if (era === 'ce' || era === 'ad') return eraYear;
        return era === 'bce' || era === 'bc' ? 1 - eraYear : undefined;
      },
    },
  }],
]);

/** CanonicalizeCalendar */
export function canonicalizeCalendar(id: string): string {
  const lower = id.replace(/[A-Z]/g, (c) => c.toLowerCase());
  if (!CALENDARS.has(lower)) throw new RangeError(`Unsupported calendar: ${id}`);
  return lower;
}

/** The calendar of an identifier that has already been through canonicalizeCalendar() */
export const getCalendar = (id: string): Calendar => CALENDARS.get(id)!;
