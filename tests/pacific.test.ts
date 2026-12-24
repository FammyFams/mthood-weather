import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseTimberlineStamp } from '../scripts/collectors/timberline.ts';
import { tripCheckTime } from '../scripts/collectors/roads.ts';
import { pacificOffsetMinutes } from '../src/lib/units.ts';

const off = (iso: string) => pacificOffsetMinutes(new Date(iso));

test('the offset flips at the right minute', () => {
  assert.equal(off('2026-03-08T09:59:59Z'), -480);
  assert.equal(off('2026-03-08T10:00:00Z'), -420);
  assert.equal(off('2026-11-01T08:59:59Z'), -420);
  assert.equal(off('2026-11-01T09:00:00Z'), -480);
  assert.equal(off('2026-12-31T23:59:59Z'), -480);
});
test('agrees with the system time zone data for every sixth hour from 2024 to 2030', () => {
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', timeZoneName: 'shortOffset' });
  for (let t = Date.UTC(2024, 0, 1); t < Date.UTC(2031, 0, 1); t += 6 * 3_600_000) {
    const name = fmt.formatToParts(new Date(t)).find(p => p.type === 'timeZoneName')!.value;
    assert.equal(pacificOffsetMinutes(new Date(t)), Number(name.replace('GMT', '')) * 60, new Date(t).toISOString());
  }
});
test('Timberline stamps in winter and summer, and across New Year', () => {
  assert.equal(parseTimberlineStamp('December 22, 2:11pm', new Date('2026-12-23T00:00:00Z')), '2026-12-22T22:11:00.000Z');
  assert.equal(parseTimberlineStamp('July 4, 7:05am', new Date('2026-07-04T18:00:00Z')), '2026-07-04T14:05:00.000Z');
  assert.equal(parseTimberlineStamp('Dec 31, 11:30pm', new Date('2027-01-01T09:00:00Z')), '2027-01-01T07:30:00.000Z');
});
test('TripCheck times', () => {
  assert.equal(tripCheckTime('12/23/2026 5:09 AM'), '2026-12-23T13:09:00.000Z');
  assert.equal(tripCheckTime('7/4/2026 12:00 PM'), '2026-07-04T19:00:00.000Z');
  assert.equal(tripCheckTime('12/31/2026 11:59 PM'), '2027-01-01T07:59:00.000Z');
  assert.equal(tripCheckTime('2/30/2026 5:00 AM'), null);
  assert.equal(tripCheckTime('3/8/2026 2:30 AM'), null);
});
