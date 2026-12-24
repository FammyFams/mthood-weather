import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Block } from '../model/envelope.ts';
import { fold, isBetter } from './pick.ts';

const NOW = Date.parse('2026-12-23T18:00:00.000Z');
const at = (minutesAgo: number) => new Date(NOW - minutesAgo * 60_000).toISOString();
const block = (minutesAgo: number | null, data: unknown = [], over: Partial<Block<unknown>> = {}) => ({
  source: { id: 'nws', name: 'NWS', publisher: 'government', kind: 'forecast', url: 'https://www.weather.gov/' },
  status: data === null ? 'unavailable' : 'ok', sourceUpdatedAt: null, collectedAt: minutesAgo === null ? null : at(minutesAgo),
  attemptedAt: at(0), error: null, data, ...over,
}) as Block<never[]>;

test('newer data wins, older data loses', () => {
  assert.equal(isBetter(block(1), block(10), NOW), true);
  assert.equal(isBetter(block(10), block(1), NOW), false);
});
test('a tie keeps what is on screen', () => assert.equal(isBetter(block(5), block(5), NOW), false));
test('data beats no data, whatever the times say', () => {
  assert.equal(isBetter(block(600), block(null, null), NOW), true);
  assert.equal(isBetter(block(600), undefined, NOW), true);
  assert.equal(isBetter(block(1, null), block(600), NOW), false);
  assert.equal(isBetter(undefined, block(600), NOW), false);
});
test('with nothing on screen, even "unavailable" is worth showing', () => {
  assert.equal(isBetter(block(null, null), undefined, NOW), true);
  assert.equal(isBetter(undefined, undefined, NOW), false);
});
test('a time in the future or a broken time loses to a real one', () => {
  assert.equal(isBetter(block(-60), block(10), NOW), false);
  assert.equal(isBetter(block(10), block(-60), NOW), true);
  assert.equal(isBetter(block(1, [], { collectedAt: 'garbage' }), block(10), NOW), false);
  assert.equal(isBetter(block(10), block(1, [], { collectedAt: null }), NOW), true);
  assert.equal(isBetter(block(-4), block(10), NOW), true);
});
test('fold starts from nothing', () => {
  const r = fold(null, { alerts: block(3) }, 'live', NOW);
  assert.equal(r.schemaVersion, 1);
  assert.equal(r.generatedAt, at(3));
  assert.deepEqual(r.from, { alerts: 'live' });
});
test('fold decides block by block and remembers where each came from', () => {
  const first = fold(null, { alerts: block(1), snotel: block(300) }, 'live', NOW);
  const next = fold(first, { alerts: block(200), snotel: block(200) }, 'site', NOW);
  assert.equal(next.blocks.alerts?.collectedAt, at(1));
  assert.equal(next.blocks.snotel?.collectedAt, at(200));
  assert.deepEqual(next.from, { alerts: 'live', snotel: 'site' });
  assert.equal(next.generatedAt, at(1));
});
test('fold keeps the last good data when a source stops answering', () => {
  const first = fold(null, { alerts: block(30) }, 'live', NOW);
  const next = fold(first, { alerts: block(null, null) }, 'site', NOW);
  assert.equal(next.blocks.alerts?.collectedAt, at(30));
  assert.deepEqual(next.from, { alerts: 'live' });
});
test('fold does not change its inputs', () => {
  const first = fold(null, { alerts: block(30) }, 'live', NOW);
  const copy = structuredClone(first);
  const next = fold(first, { alerts: block(1), snotel: block(1) }, 'site', NOW);
  assert.deepEqual(first, copy);
  assert.notEqual(next, first);
});
test('no usable time anywhere keeps the old generatedAt, or uses now when there was none', () => {
  assert.equal(fold(null, { alerts: block(null, null) }, 'site', NOW).generatedAt, at(0));
});
