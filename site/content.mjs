/**
 * The words of the reference: signatures come from the types, and results from running the examples.
 * The build fails if a member of the types is missing here, or the other way around.
 */

/** Pieces of the text of a date and time. Each class keeps some of them. */
export const PIECES = [
  ['year', '2024'], ['month', '-03'], ['day', '-31'], ['time', 'T09:00:00'], ['offset', '+02:00'],
  ['zone', '[Europe/Madrid]'], ['calendar', '[u-ca=gregory]'],
];

/** What every property means, for all the classes that have it */
export const PROPERTIES = {
  calendarId: 'The calendar that the other properties are in.',
  timeZoneId: 'The time zone: an IANA name or a fixed offset.',
  era: 'The era, in calendars that have them. The ISO calendar has none.',
  eraYear: 'The year within the era.',
  year: 'The year. Calendars with eras count it from a fixed one, so that it always grows.',
  month: 'The position of the month in the year, from 1. After a leap month it is shifted by one.',
  monthCode: 'The month, whatever its position: M01, or M05L for a leap month.',
  day: 'The day of the month, from 1.',
  hour: 'From 0 to 23.',
  minute: 'From 0 to 59.',
  second: 'From 0 to 59. There are no leap seconds.',
  millisecond: 'From 0 to 999.',
  microsecond: 'From 0 to 999.',
  nanosecond: 'From 0 to 999.',
  epochMilliseconds: 'Milliseconds since 1970 in UTC, as in Date.',
  epochNanoseconds: 'Nanoseconds since 1970 in UTC, as a bigint.',
  dayOfWeek: 'From 1, Monday, to 7, Sunday.',
  dayOfYear: 'From 1.',
  weekOfYear: 'The ISO week. Undefined in most other calendars.',
  yearOfWeek: 'The year that the ISO week belongs to, which may differ around January 1.',
  hoursInDay: '24, except on the days when the clock changes.',
  daysInWeek: 'Always 7 in the supported calendars.',
  daysInMonth: 'How long the month is.',
  daysInYear: 'How long the year is.',
  monthsInYear: '12, or 13 in some years and calendars.',
  inLeapYear: 'Whether the year has an extra day or month.',
  offsetNanoseconds: 'The offset from UTC, as a number.',
  offset: 'The offset from UTC, as text.',
  years: 'Negative in negative durations, like all the units.',
  months: 'Not converted from or to days, since their length varies.',
  weeks: 'Zero unless weeks were given or asked for.',
  days: 'May be over 31: units are not balanced on their own.',
  hours: 'May be over 24.',
  minutes: 'May be over 59.',
  seconds: 'May be over 59.',
  milliseconds: 'May be over 999.',
  microseconds: 'May be over 999.',
  nanoseconds: 'May be over 999.',
  sign: '1, 0 or -1.',
  blank: 'Whether all the units are zero.',
};

const JSON_TEXT = 'The same as toString() without options, so that JSON.stringify() works.';
const NO_VALUE = 'Always throws, so that dates are not compared by mistake with < or >.';
const LOCALE = 'Text for people, in their language. Takes the options of Intl.DateTimeFormat.';
const UNTIL = 'The time from this one to another. By default it uses no unit larger than';

/**
 * setup: the object that examples start from. keeps: its pieces.
 * members: name, then what it does and an example. A static member with the same name as another ends in "()".
 */
export const CLASSES = {
  PlainDate: {
    is: 'A calendar date, with no time and no time zone.',
    use: 'Birthdays, holidays, due dates, a day in a date picker.',
    keeps: ['year', 'month', 'day', 'calendar'],
    variable: 'date',
    setup: "const date = Temporal.PlainDate.from('2024-02-29')",
    members: {
      new: ['Creates a date from ISO numbers. Months start at 1.', 'new Temporal.PlainDate(2024, 2, 29)'],
      from: ['Creates a date from text, from an object with fields or from another date. Values out of range are moved to the nearest valid one, unless overflow is reject.',
        "Temporal.PlainDate.from({ year: 2025, month: 2, day: 31 })"],
      compare: ['Gives -1, 0 or 1, as sort() expects.',
        "['2024-12-25', '2024-02-29', '2024-05-01'].sort(Temporal.PlainDate.compare)"],
      with: ['A copy with some fields changed.', 'date.with({ year: 2025 })'],
      withCalendar: ['The same day in another calendar.', "const other = date.withCalendar('hebrew');\n`${other.day} ${other.monthCode} ${other.year}`"],
      add: ['A later date. If the day does not exist in the new month, it gives the last one.', 'date.add({ years: 1, days: 1 })'],
      subtract: ['An earlier date.', "date.subtract('P1M')"],
      until: [`${UNTIL} days.`, "date.until('2024-12-25', { largestUnit: 'month' })"],
      since: ['The opposite of until(): the time from another date to this one.', "date.since('2024-01-01')"],
      equals: ['Whether both are the same day in the same calendar.', "date.equals('2024-02-29')"],
      toPlainYearMonth: ['The month that the date is in.', 'date.toPlainYearMonth()'],
      toPlainMonthDay: ['The date without its year.', 'date.toPlainMonthDay()'],
      toPlainDateTime: ['Adds a time: midnight unless one is given.', "date.toPlainDateTime('09:30')"],
      toZonedDateTime: ['Adds a time zone, and a time: the start of the day unless one is given.',
        "date.toZonedDateTime({ timeZone: 'Asia/Tokyo', plainTime: '09:30' })"],
      toString: ['ISO 8601 text. The calendar is added if it is not the ISO one.', "date.toString({ calendarName: 'always' })"],
      toLocaleString: [LOCALE, "date.toLocaleString('en-US', { dateStyle: 'full' })"],
      toJSON: [JSON_TEXT, 'JSON.stringify({ date })'],
      valueOf: [NO_VALUE, "date > Temporal.PlainDate.from('2024-01-01')"],
    },
  },
  PlainTime: {
    is: 'A time of the day, with no date and no time zone.',
    use: 'Opening hours, alarms, daily schedules.',
    keeps: ['time'],
    variable: 'time',
    setup: "const time = Temporal.PlainTime.from('14:30:15.123')",
    members: {
      new: ['Creates a time from numbers. All of them are optional.', 'new Temporal.PlainTime(14, 30)'],
      from: ['Creates a time from text, from an object with fields or from another object with a time.', 'Temporal.PlainTime.from({ hour: 9, minute: 5 })'],
      compare: ['Gives -1, 0 or 1, as sort() expects.', "['18:00', '09:30', '12:15'].sort(Temporal.PlainTime.compare)"],
      with: ['A copy with some fields changed.', 'time.with({ minute: 0, second: 0 })'],
      add: ['A later time. It starts again after midnight.', 'time.add({ hours: 12 })'],
      subtract: ['An earlier time.', "time.subtract('PT15M')"],
      until: [`${UNTIL} hours. Negative if the other is earlier.`, "time.until('18:00', { smallestUnit: 'minute' })"],
      since: ['The opposite of until(): the time from another one to this one.', "time.since('09:00')"],
      round: ['The nearest hour, quarter of an hour, second...', "time.round({ smallestUnit: 'minute', roundingIncrement: 15 })"],
      equals: ['Whether both are the same, to the nanosecond.', "time.equals('14:30')"],
      toString: ['ISO 8601 text, with as many decimals as asked.', "time.toString({ smallestUnit: 'minute' })"],
      toLocaleString: [LOCALE, "time.toLocaleString('en-US', { timeStyle: 'short' })"],
      toJSON: [JSON_TEXT, 'JSON.stringify({ time })'],
      valueOf: [NO_VALUE, "time > Temporal.PlainTime.from('12:00')"],
    },
  },
  PlainDateTime: {
    is: 'A date and a time as clocks show them, with no time zone.',
    use: 'Something that a person types before choosing a place. If the place is known, use ZonedDateTime.',
    keeps: ['year', 'month', 'day', 'time', 'calendar'],
    variable: 'dateTime',
    setup: "const dateTime = Temporal.PlainDateTime.from('2024-02-29T14:30')",
    members: {
      new: ['Creates a date and time from ISO numbers. Only the date is required.', 'new Temporal.PlainDateTime(2024, 2, 29, 14, 30)'],
      from: ['Creates one from text, from an object with fields or from another object with a date.', "Temporal.PlainDateTime.from('2024-02-29')"],
      compare: ['Gives -1, 0 or 1, as sort() expects.', "Temporal.PlainDateTime.compare('2024-02-29T14:30', '2024-02-29T09:00')"],
      with: ['A copy with some fields changed.', 'dateTime.with({ day: 1, hour: 8 })'],
      withPlainTime: ['The same day at another time: midnight unless one is given.', "dateTime.withPlainTime('18:45')"],
      withCalendar: ['The same day and time in another calendar.', "dateTime.withCalendar('japanese').eraYear"],
      add: ['A later date and time. Every day has 24 hours here.', 'dateTime.add({ months: 1, hours: 12 })'],
      subtract: ['An earlier date and time.', "dateTime.subtract('PT36H')"],
      until: [`${UNTIL} days.`, "dateTime.until('2024-12-25T00:00', { largestUnit: 'month' })"],
      since: ['The opposite of until(): the time from another one to this one.', "dateTime.since('2024-02-28T10:00', { largestUnit: 'hour' })"],
      round: ['The nearest day, hour, quarter of an hour...', "dateTime.round('day')"],
      equals: ['Whether date, time and calendar are all the same.', "dateTime.equals('2024-02-29T14:30:00')"],
      toZonedDateTime: ['Adds a time zone. If the clock skips or repeats that time, disambiguation says which one to take.',
        "Temporal.PlainDateTime.from('2024-03-31T02:30').toZonedDateTime('Europe/Madrid', { disambiguation: 'earlier' })"],
      toPlainDate: ['Only the date.', 'dateTime.toPlainDate()'],
      toPlainTime: ['Only the time.', 'dateTime.toPlainTime()'],
      toString: ['ISO 8601 text.', "dateTime.toString({ smallestUnit: 'minute' })"],
      toLocaleString: [LOCALE, "dateTime.toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })"],
      toJSON: [JSON_TEXT, 'JSON.stringify({ dateTime })'],
      valueOf: [NO_VALUE, 'dateTime > dateTime'],
    },
  },
  ZonedDateTime: {
    is: 'A moment in a place: exact time, time zone and calendar.',
    use: 'Meetings, flights, reminders: anything that has to follow the clock of a place when it changes.',
    keeps: ['year', 'month', 'day', 'time', 'offset', 'zone', 'calendar'],
    variable: 'meeting',
    setup: "// The day before the clocks change in Madrid\nconst meeting = Temporal.ZonedDateTime.from('2024-03-30T09:00[Europe/Madrid]')",
    members: {
      new: ['Creates one from the nanoseconds since 1970 and a time zone.', "new Temporal.ZonedDateTime(0n, 'America/New_York')"],
      from: ['Creates one from text with a time zone in brackets, or from an object with fields and timeZone.',
        "Temporal.ZonedDateTime.from({ year: 2024, month: 3, day: 30, hour: 9, timeZone: 'Asia/Kolkata' })"],
      compare: ['Gives -1, 0 or 1 by exact time, whatever the time zones.',
        "Temporal.ZonedDateTime.compare('2024-03-30T09:00[Europe/Madrid]', '2024-03-30T09:00[America/New_York]')"],
      with: ['A copy with some fields changed.', 'meeting.with({ hour: 17 })'],
      withPlainTime: ['The same day at another time: the start of the day unless one is given.', "meeting.withPlainTime('12:30')"],
      withTimeZone: ['The same moment, as clocks show it elsewhere.', "meeting.withTimeZone('America/New_York')"],
      withCalendar: ['The same moment in another calendar.', "meeting.withCalendar('persian').monthCode"],
      add: ['A later moment. Days keep the time of the clock, and hours are exact: see what 24 hours do when the clock changes.',
        'const tomorrow = meeting.add({ days: 1 })\nconst in24Hours = meeting.add({ hours: 24 });\n[tomorrow, in24Hours]'],
      subtract: ['An earlier moment.', "meeting.subtract('P1M')"],
      until: [`${UNTIL} hours.`, "meeting.until('2024-04-01T09:00[Europe/Madrid]')"],
      since: ['The opposite of until(): the time from another moment to this one.', "meeting.since('2024-01-01T00:00[Europe/Madrid]', { largestUnit: 'month' })"],
      round: ['The nearest day, hour, quarter of an hour...', "meeting.round('day')"],
      equals: ['Whether moment, time zone and calendar are all the same. To compare only the moment, use compare().',
        "meeting.equals(meeting.withTimeZone('Europe/Paris'))"],
      startOfDay: ['The first moment of the day, which is not midnight if the clock skips it.',
        "Temporal.ZonedDateTime.from('2018-11-04T12:00[America/Sao_Paulo]').startOfDay()"],
      getTimeZoneTransition: ['The nearest change of the clock, or null if there is none.', "meeting.getTimeZoneTransition('next')"],
      toInstant: ['Only the exact time.', 'meeting.toInstant()'],
      toPlainDate: ['Only the date.', 'meeting.toPlainDate()'],
      toPlainTime: ['Only the time.', 'meeting.toPlainTime()'],
      toPlainDateTime: ['The date and time of the clock, without the time zone.', 'meeting.toPlainDateTime()'],
      toString: ['ISO 8601 text, with the time zone in brackets.', "meeting.toString({ smallestUnit: 'minute', offset: 'never' })"],
      toLocaleString: [LOCALE, "meeting.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'long' })"],
      toJSON: [JSON_TEXT, 'JSON.stringify({ meeting })'],
      valueOf: [NO_VALUE, 'meeting > meeting'],
    },
  },
  Instant: {
    is: 'An exact moment, the same everywhere, with no calendar and no time zone.',
    use: 'Timestamps in logs and databases. It replaces most uses of Date.',
    keeps: ['year', 'month', 'day', 'time', 'offset'],
    pieces: [['year', '2024'], ['month', '-03'], ['day', '-31'], ['time', 'T07:00:00'], ['offset', 'Z']],
    variable: 'instant',
    setup: "const instant = Temporal.Instant.from('2024-03-31T07:00:00Z')",
    members: {
      new: ['Creates an instant from the nanoseconds since 1970.', 'new Temporal.Instant(1_711_868_400_000_000_000n)'],
      from: ['Creates an instant from text that has an offset or a Z.', "Temporal.Instant.from('2024-03-31T09:00+02:00')"],
      fromEpochMilliseconds: ['Creates an instant from what Date.now() and getTime() give.', 'Temporal.Instant.fromEpochMilliseconds(1_711_868_400_000)'],
      fromEpochNanoseconds: ['Creates an instant from a bigint.', 'Temporal.Instant.fromEpochNanoseconds(0n)'],
      compare: ['Gives -1, 0 or 1, as sort() expects.', "Temporal.Instant.compare('2024-03-31T09:00+02:00', '2024-03-31T07:00Z')"],
      add: ['A later instant. It takes hours and smaller units, since days depend on the place.', 'instant.add({ hours: 36 })'],
      subtract: ['An earlier instant.', "instant.subtract('PT90S')"],
      until: [`${UNTIL} seconds.`, "instant.until('2024-04-01T00:00Z', { largestUnit: 'hour' })"],
      since: ['The opposite of until(): the time from another instant to this one.', "instant.since('2024-03-31T06:59:30Z')"],
      round: ['The nearest hour, minute, second...', "Temporal.Instant.from('2024-03-31T07:29:59Z').round({ smallestUnit: 'minute', roundingIncrement: 30 })"],
      equals: ['Whether both are the same moment.', "instant.equals('2024-03-31T09:00+02:00')"],
      toZonedDateTimeISO: ['The moment in a place.', "instant.toZonedDateTimeISO('Asia/Tokyo')"],
      toString: ['ISO 8601 text, in UTC unless a time zone is given.', "instant.toString({ timeZone: 'Asia/Tokyo' })"],
      toLocaleString: [LOCALE, "instant.toLocaleString('en-US', { timeZone: 'America/New_York', timeStyle: 'short' })"],
      toJSON: [JSON_TEXT, 'JSON.stringify({ instant })'],
      valueOf: [NO_VALUE, 'instant > instant'],
    },
  },
  PlainYearMonth: {
    is: 'A month of a year, with no day.',
    use: 'Card expiry dates, monthly reports, the page of a calendar.',
    keeps: ['year', 'month', 'calendar'],
    variable: 'month',
    setup: "const month = Temporal.PlainYearMonth.from('2024-02')",
    members: {
      new: ['Creates a month from ISO numbers.', 'new Temporal.PlainYearMonth(2024, 2)'],
      from: ['Creates a month from text, from an object with fields or from a date.', "Temporal.PlainYearMonth.from('2024-02-29')"],
      compare: ['Gives -1, 0 or 1, as sort() expects.', "Temporal.PlainYearMonth.compare('2024-02', '2024-03')"],
      with: ['A copy with some fields changed.', 'month.with({ month: 12 })'],
      add: ['A later month. It takes years and months.', 'month.add({ months: 11 })'],
      subtract: ['An earlier month.', "month.subtract('P1Y')"],
      until: [`${UNTIL} years.`, "month.until('2026-01')"],
      since: ['The opposite of until(): the time from another month to this one.', "month.since('2023-06', { largestUnit: 'month' })"],
      equals: ['Whether both are the same month in the same calendar.', "month.equals('2024-02')"],
      toPlainDate: ['Adds a day. One past the end of the month gives the last day.', 'month.toPlainDate({ day: 31 })'],
      toString: ['ISO 8601 text.', 'month.toString()'],
      toLocaleString: ['Text for people, in their language. The calendar must be the one of the language, so ask for it.',
        "month.toLocaleString('en-US-u-ca-iso8601', { year: 'numeric', month: 'long' })"],
      toJSON: [JSON_TEXT, 'JSON.stringify({ month })'],
      valueOf: [NO_VALUE, 'month > month'],
    },
  },
  PlainMonthDay: {
    is: 'A day of the year, with no year.',
    use: 'Birthdays and holidays that come back every year.',
    keeps: ['month', 'day', 'calendar'],
    pieces: [['month', '03'], ['day', '-31']],
    variable: 'birthday',
    setup: "const birthday = Temporal.PlainMonthDay.from('02-29')",
    members: {
      new: ['Creates one from ISO numbers.', 'new Temporal.PlainMonthDay(12, 25)'],
      from: ['Creates one from text, from an object with fields or from a date.', "Temporal.PlainMonthDay.from({ monthCode: 'M12', day: 25 })"],
      with: ['A copy with some fields changed.', 'birthday.with({ day: 1 })'],
      equals: ['Whether both are the same day in the same calendar.', "birthday.equals('02-28')"],
      toPlainDate: ['Adds a year. February 29 gives the 28th in years that are not leap.', 'birthday.toPlainDate({ year: 2025 })'],
      toString: ['ISO 8601 text.', 'birthday.toString()'],
      toLocaleString: ['Text for people, in their language. The calendar must be the one of the language, so ask for it.',
        "birthday.toLocaleString('en-US-u-ca-iso8601', { month: 'long', day: 'numeric' })"],
      toJSON: [JSON_TEXT, 'JSON.stringify({ birthday })'],
      valueOf: [NO_VALUE, 'birthday > birthday'],
    },
  },
  Duration: {
    is: 'A length of time: years, months, weeks, days and the units of the clock.',
    use: 'What add() takes and until() gives. Also timers and lengths of recordings.',
    keeps: ['date', 'time'],
    pieces: [['date', 'P1Y2M10D'], ['time', 'T2H30M']],
    variable: 'duration',
    setup: "const duration = Temporal.Duration.from('P1Y2M10DT2H30M')",
    members: {
      new: ['Creates a duration from numbers, from years to nanoseconds.', 'new Temporal.Duration(0, 0, 0, 1, 12)'],
      from: ['Creates a duration from text or from an object with units.', 'Temporal.Duration.from({ hours: 1, minutes: 90 })'],
      compare: ['Gives -1, 0 or 1. Years, months and weeks need relativeTo, since their length varies.',
        "Temporal.Duration.compare('P1M', 'P30D', { relativeTo: '2024-02-01' })"],
      with: ['A copy with some units changed.', 'duration.with({ years: 0, months: 0 })'],
      negated: ['The same length in the other direction.', 'duration.negated()'],
      abs: ['Without its sign.', "Temporal.Duration.from('-PT5M').abs()"],
      add: ['The sum of both. Not for years, months or weeks: add those to a date.', "Temporal.Duration.from('PT45M').add({ minutes: 30 })"],
      subtract: ['The difference of both.', "Temporal.Duration.from('PT2H').subtract('PT15M')"],
      round: ['Rounds, and also balances the units: seconds into minutes and hours, or days into months from a date.',
        "Temporal.Duration.from('PT5000S').round({ largestUnit: 'hour', smallestUnit: 'minute' })"],
      total: ['The whole length in one unit, with decimals.', "duration.total({ unit: 'day', relativeTo: '2024-01-01' })"],
      toString: ['ISO 8601 text.', "Temporal.Duration.from({ milliseconds: 1500 }).toString({ fractionalSecondDigits: 3 })"],
      toLocaleString: ['Text for people, in their language. Takes the options of Intl.DurationFormat.', "duration.toLocaleString('en-US', { style: 'long' })"],
      toJSON: [JSON_TEXT, 'JSON.stringify({ duration })'],
      valueOf: [NO_VALUE, 'duration > duration'],
    },
  },
  Now: {
    is: 'The current time, from the clock of the system.',
    use: 'The only part of Temporal that gives something different each time.',
    keeps: [],
    pieces: [],
    changes: true,
    members: {
      timeZoneId: ['The time zone of the system.', 'Temporal.Now.timeZoneId()'],
      instant: ['The current exact time.', 'Temporal.Now.instant()'],
      plainDateTimeISO: ['The date and time of the clock on the wall.', 'Temporal.Now.plainDateTimeISO()'],
      zonedDateTimeISO: ['The current moment in a place: that of the system unless another is given.', "Temporal.Now.zonedDateTimeISO('Asia/Tokyo')"],
      plainDateISO: ['Today.', 'Temporal.Now.plainDateISO()'],
      plainTimeISO: ['The time of the clock on the wall.', 'Temporal.Now.plainTimeISO()'],
    },
  },
};

/** What the playground offers to start from */
export const SCENARIOS = [
  ['Days until a date', `const today = Temporal.PlainDate.from('2024-10-14')
const party = Temporal.PlainDate.from('2024-12-31')
today.until(party).days`],
  ['A weekly meeting across a clock change', `// It stays at 09:00 in Madrid. In New York, which changes on another date, it moves.
let meeting = Temporal.ZonedDateTime.from('2024-03-05T09:00[Europe/Madrid]')
for (let week = 0; week < 5; week++) {
  const there = meeting.withTimeZone('America/New_York')
  console.log(meeting.toPlainDate(), meeting.toPlainTime(), there.toPlainTime())
  meeting = meeting.add({ weeks: 1 })
}`],
  ['The last day of each month', `for (let month = 1; month <= 12; month++) {
  const { daysInMonth } = Temporal.PlainYearMonth.from({ year: 2024, month })
  console.log(month, daysInMonth)
}`],
  ['How old is someone', `const birth = Temporal.PlainDate.from('1990-05-17')
const age = birth.until('2024-10-14', { largestUnit: 'year' });
\`\${age.years} years, \${age.months} months and \${age.days} days\``],
  ['Chinese New Year of the next years', `for (let year = 2025; year < 2030; year++) {
  const date = Temporal.PlainDate.from({ year, month: 1, day: 1, calendar: 'chinese' })
  console.log(date.withCalendar('iso8601'))
}`],
  ['A time that the clock skips', `const skipped = Temporal.PlainDateTime.from('2024-03-31T02:30')
for (const disambiguation of ['compatible', 'earlier', 'later', 'reject']) {
  try {
    console.log(disambiguation, skipped.toZonedDateTime('Europe/Madrid', { disambiguation }))
  } catch (error) {
    console.log(disambiguation, error.name)
  }
}`],
  ['Round a duration, where old engines fail', `// Exactly a year, so there is nothing to round up.
// Node before 26.14 gives P1Y1M with its native Temporal.
Temporal.PlainDate.from('2000-01-01').until('2001-01-01', {
  largestUnit: 'year', smallestUnit: 'month', roundingMode: 'ceil',
})`],
];
