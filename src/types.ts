/**
 * The public types of every entry. They are interfaces, not our classes, so that they are interchangeable
 * with the native ones of TypeScript's lib.esnext.temporal: a class with private members only accepts itself.
 * Names and shapes must match that library, which test/types checks in both directions.
 * It cannot be referenced instead: that would declare a global Temporal in projects that may not have one.
 */
export declare namespace Temporal {
  type DateUnit = 'year' | 'month' | 'week' | 'day';
  type TimeUnit = 'hour' | 'minute' | 'second' | 'millisecond' | 'microsecond' | 'nanosecond';
  type PluralizeUnit<U extends DateUnit | TimeUnit> = U | `${U}s`;

  // What the methods take

  type CalendarLike = PlainDate | PlainDateTime | PlainMonthDay | PlainYearMonth | ZonedDateTime | string;
  type DurationLike = Duration | DurationLikeObject | string;
  type InstantLike = Instant | ZonedDateTime | string;
  type PlainDateLike = PlainDate | PlainDateTime | ZonedDateTime | DateLikeObject | string;
  type PlainDateTimeLike = PlainDate | PlainDateTime | ZonedDateTime | DateTimeLikeObject | string;
  type PlainMonthDayLike = PlainMonthDay | DateLikeObject | string;
  type PlainTimeLike = PlainTime | PlainDateTime | ZonedDateTime | TimeLikeObject | string;
  type PlainYearMonthLike = PlainYearMonth | YearMonthLikeObject | string;
  type TimeZoneLike = ZonedDateTime | string;
  type ZonedDateTimeLike = ZonedDateTime | ZonedDateTimeLikeObject | string;

  interface YearMonthLikeObject {
    era?: string | undefined;
    eraYear?: number | undefined;
    year?: number | undefined;
    month?: number | undefined;
    monthCode?: string | undefined;
    calendar?: string | undefined;
  }
  interface DateLikeObject extends YearMonthLikeObject {
    day: number;
  }
  interface TimeLikeObject {
    hour?: number | undefined;
    minute?: number | undefined;
    second?: number | undefined;
    millisecond?: number | undefined;
    microsecond?: number | undefined;
    nanosecond?: number | undefined;
  }
  interface DateTimeLikeObject extends DateLikeObject, TimeLikeObject {}
  interface ZonedDateTimeLikeObject extends DateTimeLikeObject {
    timeZone: TimeZoneLike;
    offset?: string | undefined;
  }
  interface DurationLikeObject {
    years?: number | undefined;
    months?: number | undefined;
    weeks?: number | undefined;
    days?: number | undefined;
    hours?: number | undefined;
    minutes?: number | undefined;
    seconds?: number | undefined;
    milliseconds?: number | undefined;
    microseconds?: number | undefined;
    nanoseconds?: number | undefined;
  }
  /** What with() takes */
  type PartialTemporalLike<T extends object> = { [K in Exclude<keyof T, 'calendar' | 'timeZone'>]?: T[K] | undefined };

  // Options

  interface OverflowOptions {
    overflow?: 'constrain' | 'reject' | undefined;
  }
  interface DisambiguationOptions {
    disambiguation?: 'compatible' | 'earlier' | 'later' | 'reject' | undefined;
  }
  interface TransitionOptions {
    direction: 'next' | 'previous';
  }
  interface RoundingOptions<U extends DateUnit | TimeUnit> {
    smallestUnit?: PluralizeUnit<U> | undefined;
    roundingIncrement?: number | undefined;
    roundingMode?:
      | 'ceil' | 'floor' | 'expand' | 'trunc'
      | 'halfCeil' | 'halfFloor' | 'halfExpand' | 'halfTrunc' | 'halfEven'
      | undefined;
  }
  interface RoundingOptionsWithLargestUnit<U extends DateUnit | TimeUnit> extends RoundingOptions<U> {
    largestUnit?: 'auto' | PluralizeUnit<U> | undefined;
  }
  interface ToStringRoundingOptions<U extends DateUnit | TimeUnit>
    extends Pick<RoundingOptions<U>, 'smallestUnit' | 'roundingMode'> {}
  interface ToStringRoundingOptionsWithFractionalSeconds<U extends DateUnit | TimeUnit>
    extends ToStringRoundingOptions<U> {
    fractionalSecondDigits?: 'auto' | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | undefined;
  }
  interface PlainDateToStringOptions {
    calendarName?: 'auto' | 'always' | 'never' | 'critical' | undefined;
  }
  interface PlainTimeToStringOptions extends ToStringRoundingOptionsWithFractionalSeconds<Exclude<TimeUnit, 'hour'>> {}
  interface PlainDateTimeToStringOptions extends PlainDateToStringOptions, PlainTimeToStringOptions {}
  interface ZonedDateTimeToStringOptions extends PlainDateTimeToStringOptions {
    offset?: 'auto' | 'never' | undefined;
    timeZoneName?: 'auto' | 'never' | 'critical' | undefined;
  }
  interface InstantToStringOptions extends PlainTimeToStringOptions {
    timeZone?: TimeZoneLike | undefined;
  }
  interface ZonedDateTimeFromOptions extends OverflowOptions, DisambiguationOptions {
    offset?: 'use' | 'ignore' | 'prefer' | 'reject' | undefined;
  }
  /** The time zone is the one of the object */
  interface ZonedDateTimeToLocaleStringOptions extends Omit<Intl.DateTimeFormatOptions, 'timeZone'> {}
  interface PlainDateToZonedDateTimeOptions {
    timeZone: TimeZoneLike;
    plainTime?: PlainTimeLike | undefined;
  }
  interface PlainYearMonthToPlainDateOptions {
    day: number;
  }
  interface PlainMonthDayToPlainDateOptions {
    era?: string | undefined;
    eraYear?: number | undefined;
    year?: number | undefined;
  }
  interface DurationRelativeToOptions {
    relativeTo?: PlainDateLike | ZonedDateTimeLike | undefined;
  }
  interface DurationRoundingOptions
    extends DurationRelativeToOptions, RoundingOptionsWithLargestUnit<DateUnit | TimeUnit> {}
  interface DurationTotalOptions extends DurationRelativeToOptions {
    unit: PluralizeUnit<DateUnit | TimeUnit>;
  }
  interface DurationToStringOptions
    extends ToStringRoundingOptionsWithFractionalSeconds<Exclude<TimeUnit, 'hour' | 'minute'>> {}

  // The classes

  interface PlainDate {
    readonly calendarId: string;
    readonly era: string | undefined;
    readonly eraYear: number | undefined;
    readonly year: number;
    readonly month: number;
    readonly monthCode: string;
    readonly day: number;
    readonly dayOfWeek: number;
    readonly dayOfYear: number;
    readonly weekOfYear: number | undefined;
    readonly yearOfWeek: number | undefined;
    readonly daysInWeek: number;
    readonly daysInMonth: number;
    readonly daysInYear: number;
    readonly monthsInYear: number;
    readonly inLeapYear: boolean;
    with(dateLike: PartialTemporalLike<DateLikeObject>, options?: OverflowOptions): PlainDate;
    withCalendar(calendar: CalendarLike): PlainDate;
    add(duration: DurationLike, options?: OverflowOptions): PlainDate;
    subtract(duration: DurationLike, options?: OverflowOptions): PlainDate;
    until(other: PlainDateLike, options?: RoundingOptionsWithLargestUnit<DateUnit>): Duration;
    since(other: PlainDateLike, options?: RoundingOptionsWithLargestUnit<DateUnit>): Duration;
    equals(other: PlainDateLike): boolean;
    toPlainYearMonth(): PlainYearMonth;
    toPlainMonthDay(): PlainMonthDay;
    /** At midnight unless a time is given */
    toPlainDateTime(time?: PlainTimeLike): PlainDateTime;
    /** At the start of the day unless a time is given */
    toZonedDateTime(timeZone: TimeZoneLike): ZonedDateTime;
    toZonedDateTime(item: PlainDateToZonedDateTimeOptions): ZonedDateTime;
    toString(options?: PlainDateToStringOptions): string;
    toLocaleString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string;
    toJSON(): string;
    /** Always throws: use compare() or equals() */
    valueOf(): never;
    readonly [Symbol.toStringTag]: 'Temporal.PlainDate';
  }
  interface PlainDateConstructor {
    new (year: number, month: number, day: number, calendar?: string): PlainDate;
    readonly prototype: PlainDate;
    from(item: PlainDateLike, options?: OverflowOptions): PlainDate;
    compare(one: PlainDateLike, two: PlainDateLike): number;
  }
  const PlainDate: PlainDateConstructor;

  interface PlainTime {
    readonly hour: number;
    readonly minute: number;
    readonly second: number;
    readonly millisecond: number;
    readonly microsecond: number;
    readonly nanosecond: number;
    with(timeLike: PartialTemporalLike<TimeLikeObject>, options?: OverflowOptions): PlainTime;
    add(duration: DurationLike): PlainTime;
    subtract(duration: DurationLike): PlainTime;
    until(other: PlainTimeLike, options?: RoundingOptionsWithLargestUnit<TimeUnit>): Duration;
    since(other: PlainTimeLike, options?: RoundingOptionsWithLargestUnit<TimeUnit>): Duration;
    round(smallestUnit: PluralizeUnit<TimeUnit>): PlainTime;
    round(options: RoundingOptions<TimeUnit>): PlainTime;
    equals(other: PlainTimeLike): boolean;
    toString(options?: PlainTimeToStringOptions): string;
    toLocaleString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string;
    toJSON(): string;
    /** Always throws: use compare() or equals() */
    valueOf(): never;
    readonly [Symbol.toStringTag]: 'Temporal.PlainTime';
  }
  interface PlainTimeConstructor {
    new (
      hour?: number, minute?: number, second?: number, millisecond?: number, microsecond?: number, nanosecond?: number,
    ): PlainTime;
    readonly prototype: PlainTime;
    from(item: PlainTimeLike, options?: OverflowOptions): PlainTime;
    compare(one: PlainTimeLike, two: PlainTimeLike): number;
  }
  const PlainTime: PlainTimeConstructor;

  interface PlainDateTime {
    readonly calendarId: string;
    readonly era: string | undefined;
    readonly eraYear: number | undefined;
    readonly year: number;
    readonly month: number;
    readonly monthCode: string;
    readonly day: number;
    readonly hour: number;
    readonly minute: number;
    readonly second: number;
    readonly millisecond: number;
    readonly microsecond: number;
    readonly nanosecond: number;
    readonly dayOfWeek: number;
    readonly dayOfYear: number;
    readonly weekOfYear: number | undefined;
    readonly yearOfWeek: number | undefined;
    readonly daysInWeek: number;
    readonly daysInMonth: number;
    readonly daysInYear: number;
    readonly monthsInYear: number;
    readonly inLeapYear: boolean;
    with(dateTimeLike: PartialTemporalLike<DateTimeLikeObject>, options?: OverflowOptions): PlainDateTime;
    /** At midnight unless a time is given */
    withPlainTime(time?: PlainTimeLike): PlainDateTime;
    withCalendar(calendar: CalendarLike): PlainDateTime;
    add(duration: DurationLike, options?: OverflowOptions): PlainDateTime;
    subtract(duration: DurationLike, options?: OverflowOptions): PlainDateTime;
    until(other: PlainDateTimeLike, options?: RoundingOptionsWithLargestUnit<DateUnit | TimeUnit>): Duration;
    since(other: PlainDateTimeLike, options?: RoundingOptionsWithLargestUnit<DateUnit | TimeUnit>): Duration;
    round(smallestUnit: PluralizeUnit<'day' | TimeUnit>): PlainDateTime;
    round(options: RoundingOptions<'day' | TimeUnit>): PlainDateTime;
    equals(other: PlainDateTimeLike): boolean;
    toZonedDateTime(timeZone: TimeZoneLike, options?: DisambiguationOptions): ZonedDateTime;
    toPlainDate(): PlainDate;
    toPlainTime(): PlainTime;
    toString(options?: PlainDateTimeToStringOptions): string;
    toLocaleString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string;
    toJSON(): string;
    /** Always throws: use compare() or equals() */
    valueOf(): never;
    readonly [Symbol.toStringTag]: 'Temporal.PlainDateTime';
  }
  interface PlainDateTimeConstructor {
    new (
      year: number, month: number, day: number, hour?: number, minute?: number, second?: number, millisecond?: number,
      microsecond?: number, nanosecond?: number, calendar?: string,
    ): PlainDateTime;
    readonly prototype: PlainDateTime;
    from(item: PlainDateTimeLike, options?: OverflowOptions): PlainDateTime;
    compare(one: PlainDateTimeLike, two: PlainDateTimeLike): number;
  }
  const PlainDateTime: PlainDateTimeConstructor;

  interface ZonedDateTime {
    readonly calendarId: string;
    readonly timeZoneId: string;
    readonly era: string | undefined;
    readonly eraYear: number | undefined;
    readonly year: number;
    readonly month: number;
    readonly monthCode: string;
    readonly day: number;
    readonly hour: number;
    readonly minute: number;
    readonly second: number;
    readonly millisecond: number;
    readonly microsecond: number;
    readonly nanosecond: number;
    readonly epochMilliseconds: number;
    readonly epochNanoseconds: bigint;
    readonly dayOfWeek: number;
    readonly dayOfYear: number;
    readonly weekOfYear: number | undefined;
    readonly yearOfWeek: number | undefined;
    /** 24, except on the days when the clock changes */
    readonly hoursInDay: number;
    readonly daysInWeek: number;
    readonly daysInMonth: number;
    readonly daysInYear: number;
    readonly monthsInYear: number;
    readonly inLeapYear: boolean;
    readonly offsetNanoseconds: number;
    readonly offset: string;
    with(
      zonedDateTimeLike: PartialTemporalLike<ZonedDateTimeLikeObject>,
      options?: ZonedDateTimeFromOptions,
    ): ZonedDateTime;
    /** At the start of the day unless a time is given */
    withPlainTime(time?: PlainTimeLike): ZonedDateTime;
    /** The same instant, elsewhere */
    withTimeZone(timeZone: TimeZoneLike): ZonedDateTime;
    withCalendar(calendar: CalendarLike): ZonedDateTime;
    add(duration: DurationLike, options?: OverflowOptions): ZonedDateTime;
    subtract(duration: DurationLike, options?: OverflowOptions): ZonedDateTime;
    until(other: ZonedDateTimeLike, options?: RoundingOptionsWithLargestUnit<DateUnit | TimeUnit>): Duration;
    since(other: ZonedDateTimeLike, options?: RoundingOptionsWithLargestUnit<DateUnit | TimeUnit>): Duration;
    round(smallestUnit: PluralizeUnit<'day' | TimeUnit>): ZonedDateTime;
    round(options: RoundingOptions<'day' | TimeUnit>): ZonedDateTime;
    /** Whether instant, time zone and calendar are all the same */
    equals(other: ZonedDateTimeLike): boolean;
    startOfDay(): ZonedDateTime;
    /** The nearest clock change, or null if there is none in that direction */
    getTimeZoneTransition(direction: 'next' | 'previous'): ZonedDateTime | null;
    getTimeZoneTransition(options: TransitionOptions): ZonedDateTime | null;
    toInstant(): Instant;
    toPlainDate(): PlainDate;
    toPlainTime(): PlainTime;
    toPlainDateTime(): PlainDateTime;
    toString(options?: ZonedDateTimeToStringOptions): string;
    toLocaleString(locales?: Intl.LocalesArgument, options?: ZonedDateTimeToLocaleStringOptions): string;
    toJSON(): string;
    /** Always throws: use compare() or equals() */
    valueOf(): never;
    readonly [Symbol.toStringTag]: 'Temporal.ZonedDateTime';
  }
  interface ZonedDateTimeConstructor {
    new (epochNanoseconds: bigint, timeZone: string, calendar?: string): ZonedDateTime;
    readonly prototype: ZonedDateTime;
    from(item: ZonedDateTimeLike, options?: ZonedDateTimeFromOptions): ZonedDateTime;
    /** By exact time, whatever the time zones */
    compare(one: ZonedDateTimeLike, two: ZonedDateTimeLike): number;
  }
  const ZonedDateTime: ZonedDateTimeConstructor;

  interface Instant {
    readonly epochMilliseconds: number;
    readonly epochNanoseconds: bigint;
    add(duration: DurationLike): Instant;
    subtract(duration: DurationLike): Instant;
    until(other: InstantLike, options?: RoundingOptionsWithLargestUnit<TimeUnit>): Duration;
    since(other: InstantLike, options?: RoundingOptionsWithLargestUnit<TimeUnit>): Duration;
    round(smallestUnit: PluralizeUnit<TimeUnit>): Instant;
    round(options: RoundingOptions<TimeUnit>): Instant;
    equals(other: InstantLike): boolean;
    toZonedDateTimeISO(timeZone: TimeZoneLike): ZonedDateTime;
    /** In UTC unless a time zone is given */
    toString(options?: InstantToStringOptions): string;
    toLocaleString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string;
    toJSON(): string;
    /** Always throws: use compare() or equals() */
    valueOf(): never;
    readonly [Symbol.toStringTag]: 'Temporal.Instant';
  }
  interface InstantConstructor {
    new (epochNanoseconds: bigint): Instant;
    readonly prototype: Instant;
    from(item: InstantLike): Instant;
    fromEpochMilliseconds(epochMilliseconds: number): Instant;
    fromEpochNanoseconds(epochNanoseconds: bigint): Instant;
    compare(one: InstantLike, two: InstantLike): number;
  }
  const Instant: InstantConstructor;

  interface PlainYearMonth {
    readonly calendarId: string;
    readonly era: string | undefined;
    readonly eraYear: number | undefined;
    readonly year: number;
    readonly month: number;
    readonly monthCode: string;
    readonly daysInYear: number;
    readonly daysInMonth: number;
    readonly monthsInYear: number;
    readonly inLeapYear: boolean;
    with(yearMonthLike: PartialTemporalLike<YearMonthLikeObject>, options?: OverflowOptions): PlainYearMonth;
    /** Of years and months only */
    add(duration: DurationLike, options?: OverflowOptions): PlainYearMonth;
    /** Of years and months only */
    subtract(duration: DurationLike, options?: OverflowOptions): PlainYearMonth;
    until(other: PlainYearMonthLike, options?: RoundingOptionsWithLargestUnit<'year' | 'month'>): Duration;
    since(other: PlainYearMonthLike, options?: RoundingOptionsWithLargestUnit<'year' | 'month'>): Duration;
    equals(other: PlainYearMonthLike): boolean;
    /** A day past the end of the month gives its last day */
    toPlainDate(item: PlainYearMonthToPlainDateOptions): PlainDate;
    toString(options?: PlainDateToStringOptions): string;
    toLocaleString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string;
    toJSON(): string;
    /** Always throws: use compare() or equals() */
    valueOf(): never;
    readonly [Symbol.toStringTag]: 'Temporal.PlainYearMonth';
  }
  interface PlainYearMonthConstructor {
    new (year: number, month: number, calendar?: string, referenceDay?: number): PlainYearMonth;
    readonly prototype: PlainYearMonth;
    from(item: PlainYearMonthLike, options?: OverflowOptions): PlainYearMonth;
    compare(one: PlainYearMonthLike, two: PlainYearMonthLike): number;
  }
  const PlainYearMonth: PlainYearMonthConstructor;

  interface PlainMonthDay {
    readonly calendarId: string;
    readonly monthCode: string;
    readonly day: number;
    with(monthDayLike: PartialTemporalLike<DateLikeObject>, options?: OverflowOptions): PlainMonthDay;
    equals(other: PlainMonthDayLike): boolean;
    /** February 29 gives the 28th in years that are not leap */
    toPlainDate(item: PlainMonthDayToPlainDateOptions): PlainDate;
    toString(options?: PlainDateToStringOptions): string;
    toLocaleString(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions): string;
    toJSON(): string;
    /** Always throws: use equals() */
    valueOf(): never;
    readonly [Symbol.toStringTag]: 'Temporal.PlainMonthDay';
  }
  interface PlainMonthDayConstructor {
    new (month: number, day: number, calendar?: string, referenceYear?: number): PlainMonthDay;
    readonly prototype: PlainMonthDay;
    from(item: PlainMonthDayLike, options?: OverflowOptions): PlainMonthDay;
  }
  const PlainMonthDay: PlainMonthDayConstructor;

  interface Duration {
    readonly years: number;
    readonly months: number;
    readonly weeks: number;
    readonly days: number;
    readonly hours: number;
    readonly minutes: number;
    readonly seconds: number;
    readonly milliseconds: number;
    readonly microseconds: number;
    readonly nanoseconds: number;
    readonly sign: number;
    readonly blank: boolean;
    with(durationLike: PartialTemporalLike<DurationLikeObject>): Duration;
    negated(): Duration;
    abs(): Duration;
    add(other: DurationLike): Duration;
    subtract(other: DurationLike): Duration;
    round(smallestUnit: PluralizeUnit<'day' | TimeUnit>): Duration;
    round(options: DurationRoundingOptions): Duration;
    total(unit: PluralizeUnit<'day' | TimeUnit>): number;
    total(options: DurationTotalOptions): number;
    toString(options?: DurationToStringOptions): string;
    /** The options are Intl.DurationFormatOptions, which TypeScript only knows since ES2025 */
    toLocaleString(locales?: Intl.LocalesArgument, options?: object): string;
    toJSON(): string;
    /** Always throws: use compare() */
    valueOf(): never;
    readonly [Symbol.toStringTag]: 'Temporal.Duration';
  }
  interface DurationConstructor {
    new (
      years?: number, months?: number, weeks?: number, days?: number, hours?: number, minutes?: number,
      seconds?: number, milliseconds?: number, microseconds?: number, nanoseconds?: number,
    ): Duration;
    readonly prototype: Duration;
    from(item: DurationLike): Duration;
    compare(one: DurationLike, two: DurationLike, options?: DurationRelativeToOptions): number;
  }
  const Duration: DurationConstructor;

  namespace Now {
    /** The time zone of the system */
    function timeZoneId(): string;
    function instant(): Instant;
    // In the time zone of the system unless one is given
    function plainDateTimeISO(timeZone?: TimeZoneLike): PlainDateTime;
    function zonedDateTimeISO(timeZone?: TimeZoneLike): ZonedDateTime;
    function plainDateISO(timeZone?: TimeZoneLike): PlainDate;
    function plainTimeISO(timeZone?: TimeZoneLike): PlainTime;
  }
}
