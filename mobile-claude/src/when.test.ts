import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayDate, stamp, stampAgo } from './when.ts';

// Time formats can hold a narrow no-break space before AM and PM.
const plain = (s: string) => s.replace(/[  ]/g, ' ');
const NOW = Date.parse('2026-12-23T16:11:00.000Z');

test('stamp', () => {
  assert.equal(plain(stamp('2026-12-23T09:11:04.503Z')), 'Wed, Dec 23, 1:11 AM');
  assert.equal(plain(stamp('2026-07-04T19:00:00.000Z')), 'Sat, Jul 4, 12:00 PM');
  for (const bad of [null, undefined, '', 'nope']) assert.equal(stamp(bad), 'Time unknown');
});
test('stampAgo', () => {
  assert.equal(plain(stampAgo('2026-12-23T09:11:00.000Z', NOW)), 'Wed, Dec 23, 1:11 AM (7 h ago)');
  assert.equal(plain(stampAgo('2026-12-23T16:10:50.000Z', NOW)), 'Wed, Dec 23, 8:10 AM (just now)');
  for (const bad of [null, undefined, 'nope']) assert.equal(stampAgo(bad, NOW), 'Time unknown');
});
test('dayDate', () => {
  assert.equal(dayDate('2026-12-24', '2026-12-23'), 'Thu, Dec 24');
  assert.equal(dayDate('2026-12-23', '2026-12-23'), 'Today, Wed, Dec 23');
  assert.equal(dayDate('2027-01-01', '2026-12-31'), 'Fri, Jan 1');
});
