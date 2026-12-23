/** What other engines do and Node does not, imitated here before our code loads */
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { asIntN } = BigInt;
// Safari 17
BigInt.asIntN = (bits, value) => {
  if (bits > 2 ** 31) throw new RangeError('number of bits too large');
  return asIntN(bits, value);
};
// Safari 26, and what the standard asks: Intl keeps the alias that it was given
const NativeFormat = Intl.DateTimeFormat;
Intl.DateTimeFormat = class extends NativeFormat {
  #zone;
  constructor(locales, options) {
    super(locales, options);
    this.#zone = options?.timeZone;
  }

  resolvedOptions() {
    const options = super.resolvedOptions();
    return { ...options, timeZone: this.#zone ?? options.timeZone };
  }
};
const { Temporal } = await import('../dist/implementation.js');

test('works where BigInt.asIntN has a limit', () => {
  for (const value of ['-5', { valueOf: () => -5n }]) assert.equal(new Temporal.Instant(value).epochNanoseconds, -5n);
  for (const value of [5, { valueOf: () => 5 }, null, undefined]) assert.throws(() => new Temporal.Instant(value), TypeError);
  for (const value of [2n ** 5000n, String(2n ** 5000n)]) assert.throws(() => new Temporal.Instant(value), RangeError);
  assert.equal(new Temporal.Instant(-(10n ** 18n)).epochNanoseconds, -(10n ** 18n));
  assert.equal(Temporal.ZonedDateTime.from('2024-01-01T00:00[Europe/Madrid]').epochMilliseconds, Date.UTC(2023, 11, 31, 23));
});

test('knows the aliases of a zone where Intl keeps them', () => {
  const at = (zone) => Temporal.Instant.fromEpochMilliseconds(0).toZonedDateTimeISO(zone);
  for (const [one, two] of [['Asia/Calcutta', 'Asia/Kolkata'], ['Etc/UTC', 'UTC'], ['GMT', 'UTC'], ['Europe/Kiev', 'Europe/Kyiv']]) {
    assert.equal(at(one).timeZoneId, one);
    assert.ok(at(one).equals(at(two)), `${one} ${two}`);
    assert.equal(at(one).until(at(two), { largestUnit: 'year' }).toString(), 'PT0S');
  }
  // The same rules, but not the same zone
  assert.ok(!at('Pacific/Auckland').equals(at('Antarctica/McMurdo')));
});
