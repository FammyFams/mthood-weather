import test from 'node:test';
import assert from 'node:assert/strict';
import { upcoming, snowTotal, liftCounts, liftLine, chainRule, freshness, agoText, snowScale, dayLabel } from './derive.ts';

const NOW = Date.parse('2026-12-23T10:30:00.000Z');
const hour = (time: string, snowIn: number | null = 0) => ({ time, snowIn });

test('upcoming keeps the hour in progress and drops finished hours', () => {
  const hours = ['08', '09', '10', '11'].map(h => hour(`2026-12-23T${h}:00:00.000Z`));
  assert.deepEqual(upcoming(hours, NOW).map(h => h.time.slice(11, 13)), ['10', '11']);
  assert.deepEqual(upcoming([], NOW), []);
});

test('upcoming accepts times without seconds', () => {
  assert.equal(upcoming([{ time: '2026-12-23T10:00Z' }], NOW).length, 1);
});

test('snowTotal sums exactly n hours and rounds to a tenth', () => {
  const hours = Array.from({ length: 5 }, () => hour('x', 0.13));
  assert.equal(snowTotal(hours, 4), 0.5);
});

test('snowTotal is null when an hour is missing, never a partial sum or 0', () => {
  assert.equal(snowTotal([hour('x', 1), hour('x', null)], 2), null);
  assert.equal(snowTotal([hour('x', 1)], 2), null);
  assert.equal(snowTotal([], 24), null);
});

const lifts = (...s: string[]) => s.map(status => ({ status })) as { status: 'open' | 'scheduled' | 'hold' | 'closed' | 'unknown' }[];

test('liftCounts counts each status and the total', () => {
  assert.deepEqual(liftCounts(lifts('open', 'open', 'hold', 'closed', 'unknown', 'scheduled')),
    { open: 2, scheduled: 1, hold: 1, closed: 1, unknown: 1, total: 6 });
});

test('liftLine says what matters most and never claims scheduled lifts are open', () => {
  assert.equal(liftLine(null), 'Not reported');
  assert.equal(liftLine([]), 'Not reported');
  assert.equal(liftLine(lifts('open', 'open', 'closed')), '2 of 3 open');
  assert.equal(liftLine(lifts('open', 'hold', 'closed')), '1 of 3 open, 1 on hold');
  assert.equal(liftLine(lifts('scheduled', 'scheduled', 'closed')), '2 of 3 scheduled');
  assert.equal(liftLine(lifts('scheduled', 'hold')), '1 of 2 scheduled, 1 on hold');
  assert.equal(liftLine(lifts('hold', 'hold', 'closed')), '2 of 3 on hold');
  assert.equal(liftLine(lifts('closed', 'closed')), 'All 2 closed');
  assert.equal(liftLine(lifts('closed', 'unknown')), 'Not reported');
  assert.equal(liftLine(lifts('unknown', 'unknown')), 'Not reported');
});

test('chainRule reads the ODOT wording', () => {
  assert.equal(chainRule('Chains Required. Traction tires allowed in place of chains on vehicles under 10,000 GVW and not towing. Vehicles towing must use chains.'), 'required');
  assert.equal(chainRule('CHAINS REQUIRED ON ALL VEHICLES'), 'required');
  assert.equal(chainRule('Carry Chains or Traction Tires'), 'carry');
  assert.equal(chainRule('Must carry chains or traction tires.'), 'carry');
  assert.equal(chainRule('No Chain Restrictions'), 'none');
  assert.equal(chainRule('No restrictions'), 'none');
  assert.equal(chainRule('None'), 'none');
});

test('chainRule never guesses: missing or unfamiliar wording is unknown', () => {
  assert.equal(chainRule(null), 'unknown');
  assert.equal(chainRule(''), 'unknown');
  assert.equal(chainRule('See details'), 'unknown');
  assert.equal(chainRule('Chains not required for cars. Chains required for towing.'), 'unknown');
  assert.equal(chainRule('No restrictions for cars. Chains required for towing.'), 'required');
});

test('freshness', () => {
  const at = (min: number) => new Date(NOW - min * 60_000).toISOString();
  assert.equal(freshness(undefined, NOW), 'missing');
  assert.equal(freshness({ status: 'unavailable', data: null, collectedAt: null }, NOW), 'missing');
  assert.equal(freshness({ status: 'ok', data: null, collectedAt: at(1) }, NOW), 'missing');
  assert.equal(freshness({ status: 'stale', data: [], collectedAt: at(5) }, NOW), 'stale');
  assert.equal(freshness({ status: 'ok', data: [], collectedAt: at(91) }, NOW), 'stale');
  assert.equal(freshness({ status: 'ok', data: [], collectedAt: null }, NOW), 'stale');
  assert.equal(freshness({ status: 'ok', data: [], collectedAt: 'garbage' }, NOW), 'stale');
  assert.equal(freshness({ status: 'ok', data: [], collectedAt: at(90) }, NOW), 'fresh');
});

test('agoText', () => {
  const at = (min: number) => new Date(NOW - min * 60_000).toISOString();
  assert.equal(agoText(at(0), NOW), 'just now');
  assert.equal(agoText(at(-3), NOW), 'just now');
  assert.equal(agoText(at(12), NOW), '12 min ago');
  assert.equal(agoText(at(59), NOW), '59 min ago');
  assert.equal(agoText(at(60), NOW), '1 h ago');
  assert.equal(agoText(at(150), NOW), '2 h ago');
  assert.equal(agoText(at(47 * 60), NOW), '47 h ago');
  assert.equal(agoText(at(48 * 60), NOW), '2 days ago');
  assert.equal(agoText(null, NOW), 'time unknown');
  assert.equal(agoText('garbage', NOW), 'time unknown');
});

test('snowScale is shared by both resorts and never smaller than 6 inches', () => {
  assert.equal(snowScale([1, 2.4, null]), 6);
  assert.equal(snowScale([]), 6);
  assert.equal(snowScale([null, null]), 6);
  assert.equal(snowScale([6.1, 3]), 8);
  assert.equal(snowScale([11]), 12);
  assert.equal(snowScale([12]), 12);
});

test('dayLabel works on calendar dates without shifting the weekday', () => {
  assert.equal(dayLabel('2026-12-23', '2026-12-23'), 'Today');
  assert.equal(dayLabel('2026-12-24', '2026-12-23'), 'Thu 24');
  assert.equal(dayLabel('2026-12-27', '2026-12-23'), 'Sun 27');
  assert.equal(dayLabel('2027-01-01', '2026-12-31'), 'Fri 1');
});
