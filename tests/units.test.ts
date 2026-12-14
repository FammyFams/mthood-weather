import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cToF,
  mmToIn,
  mToFt,
  kmhToMph,
  fromUnitCode,
  parseLooseNumber,
  degreesToCompass,
  pacificYmd,
  pacificStamp,
  pacificTime,
  ago,
} from '../src/lib/units.ts';

test('conversions keep null as null, never zero', () => {
  assert.equal(cToF(null), null);
  assert.equal(mmToIn(undefined), null);
  assert.equal(fromUnitCode(null, 'wmoUnit:degC'), null);
  assert.equal(fromUnitCode(Number.NaN, 'wmoUnit:mm'), null);
});

test('real zeros survive conversion', () => {
  assert.equal(mmToIn(0), 0);
  assert.equal(cToF(0), 32);
  assert.equal(fromUnitCode(0, 'wmoUnit:mm'), 0);
});

test('unit codes convert to storage units', () => {
  assert.equal(fromUnitCode(-5, 'wmoUnit:degC'), 23);
  assert.equal(fromUnitCode(254, 'wmoUnit:mm'), 10);
  assert.equal(fromUnitCode(1000, 'wmoUnit:m'), 3281);
  assert.equal(fromUnitCode(16.09344, 'wmoUnit:km_h-1'), 10);
  assert.equal(mToFt(1609), 5279);
  assert.equal(kmhToMph(100), 62.1);
});

test('loose resort numbers', () => {
  assert.equal(parseLooseNumber('12"'), 12);
  assert.equal(parseLooseNumber('1,234 in'), 1234);
  assert.equal(parseLooseNumber('-'), null);
  assert.equal(parseLooseNumber('N/A'), null);
  assert.equal(parseLooseNumber(''), null);
  assert.equal(parseLooseNumber(0), 0);
  assert.equal(parseLooseNumber('0'), 0);
});

test('compass points', () => {
  assert.equal(degreesToCompass(0), 'N');
  assert.equal(degreesToCompass(225), 'SW');
  assert.equal(degreesToCompass(359), 'N');
  assert.equal(degreesToCompass(null), null);
});

test('Pacific day boundaries, including DST', () => {
  // 07:30 UTC on Dec 14 is 23:30 PST on Dec 13.
  assert.equal(pacificYmd('2026-12-14T07:30:00Z'), '2026-12-13');
  assert.equal(pacificYmd('2026-12-14T08:30:00Z'), '2026-12-14');
  // July is PDT (UTC-7).
  assert.equal(pacificTime('2026-07-01T12:00:00Z'), '5:00 AM');
  assert.equal(pacificTime('2026-12-14T13:40:00Z'), '5:40 AM');
});

test('relative stamps', () => {
  const now = new Date('2026-12-14T15:00:00Z'); // 7:00 AM PST Dec 14
  assert.equal(pacificStamp('2026-12-14T13:40:00Z', now), 'Today, 5:40 AM');
  assert.equal(pacificStamp('2026-12-14T03:00:00Z', now), 'Yesterday, 7:00 PM');
  assert.equal(ago('2026-12-14T14:48:00Z', now), '12 min ago');
  assert.equal(ago('2026-12-14T12:00:00Z', now), '3 h ago');
});
