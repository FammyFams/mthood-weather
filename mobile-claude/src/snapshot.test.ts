import test from 'node:test';
import assert from 'node:assert/strict';
import { readSnapshot } from './snapshot.ts';

const NOW = Date.parse('2026-12-23T10:30:00.000Z');
const alerts = (over = {}) => ({ source: { id: 'nws', name: 'NWS', publisher: 'government', kind: 'forecast', url: 'https://www.weather.gov/' }, status: 'ok', sourceUpdatedAt: null, collectedAt: '2026-12-23T10:00:00.000Z', attemptedAt: '2026-12-23T10:00:00.000Z', error: null, data: [], ...over });
const report = (blocks: object, generatedAt = '2026-12-23T10:00:00.000Z') => ({ schemaVersion: 1, generatedAt, blocks });

test('1. a good report is read', () => {
  const r = report({ alerts: alerts() });
  const s = readSnapshot(r, null, NOW);
  assert.equal(s.blocks.alerts?.status, 'ok');
});

test('2. it throws for invalid input', () => {
  assert.throws(() => readSnapshot(null, null, NOW), /Not a report/);
  assert.throws(() => readSnapshot('text', null, NOW), /Not a report/);
  assert.throws(() => readSnapshot({ ...report({ alerts: alerts() }), schemaVersion: 2 }, null, NOW), /Unsupported report version/);
  assert.throws(() => readSnapshot(report({ alerts: alerts() }, 'nope'), null, NOW), /Bad report time/);
  assert.throws(() => readSnapshot(report({ alerts: alerts() }, '2026-12-23T10:36:00.000Z'), null, NOW), /Bad report time/);
  assert.throws(() => readSnapshot(report({}), null, NOW), /No usable data/);
});

test('3. one broken block does not lose the others', () => {
  const r = report({ alerts: alerts(), roads: { bad: true } });
  const s = readSnapshot(r, null, NOW);
  assert.equal(s.blocks.alerts?.status, 'ok');
  assert.equal(s.blocks.roads, undefined);
});

test('4. a block that disappears keeps the last copy marked stale', () => {
  const prev = readSnapshot(report({ alerts: alerts(), 'cams.meadows': alerts() }), null, NOW);
  const next = readSnapshot(report({ 'cams.meadows': alerts() }, '2026-12-23T10:01:00.000Z'), prev, NOW);
  assert.equal(next.blocks.alerts?.status, 'stale');
  assert.equal(prev.blocks.alerts?.status, 'ok');
});

test('5. a block that comes back with data null keeps the last data and is stale', () => {
  const prev = readSnapshot(report({ alerts: alerts(), 'cams.meadows': alerts() }), null, NOW);
  const next = readSnapshot(report({ alerts: alerts({ data: null }), 'cams.meadows': alerts() }, '2026-12-23T10:01:00.000Z'), prev, NOW);
  assert.deepEqual(next.blocks.alerts?.data, []);
  assert.equal(next.blocks.alerts?.status, 'stale');
});

test('6. an older report never replaces a newer one', () => {
  const prev = readSnapshot(report({ alerts: alerts() }, '2026-12-23T10:00:00.000Z'), null, NOW);
  const old = readSnapshot(report({ alerts: alerts() }, '2026-12-22T10:00:00.000Z'), prev, NOW);
  assert.equal(old, prev);
});

test('7. a report where every block is broken throws', () => {
  const r = report({ alerts: { bad: true } });
  assert.throws(() => readSnapshot(r, null, NOW), /No usable data in the report/);
  assert.throws(() => readSnapshot(r, readSnapshot(report({ alerts: alerts() }), null, NOW), NOW), /No usable data in the report/);
});