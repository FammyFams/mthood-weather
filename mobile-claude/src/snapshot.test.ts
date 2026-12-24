import test from 'node:test';
import assert from 'node:assert/strict';
import { readSaved, readSnapshot } from './snapshot.ts';

const NOW = Date.parse('2026-12-23T10:30:00.000Z');
const alerts = (over = {}) => ({ source: { id: 'nws', name: 'NWS', publisher: 'government', kind: 'forecast', url: 'https://www.weather.gov/' }, status: 'ok', sourceUpdatedAt: null, collectedAt: '2026-12-23T10:00:00.000Z', attemptedAt: '2026-12-23T10:00:00.000Z', error: null, data: [], ...over });
const report = (blocks: object, generatedAt = '2026-12-23T10:00:00.000Z') => ({ schemaVersion: 1, generatedAt, blocks });

test('1. a good report is read', () => {
  const r = report({ alerts: alerts() });
  const s = readSnapshot(r, NOW);
  assert.equal(s.blocks.alerts?.status, 'ok');
});

test('2. it throws for invalid input', () => {
  assert.throws(() => readSnapshot(null, NOW), /Not a report/);
  assert.throws(() => readSnapshot('text', NOW), /Not a report/);
  assert.throws(() => readSnapshot({ ...report({ alerts: alerts() }), schemaVersion: 2 }, NOW), /Unsupported report version/);
  assert.throws(() => readSnapshot(report({ alerts: alerts() }, 'nope'), NOW), /Bad report time/);
  assert.throws(() => readSnapshot(report({ alerts: alerts() }, '2026-12-23T10:36:00.000Z'), NOW), /Bad report time/);
  assert.throws(() => readSnapshot(report({}), NOW), /No usable data/);
});

test('3. one broken block does not lose the others', () => {
  const r = report({ alerts: alerts(), roads: { bad: true } });
  const s = readSnapshot(r, NOW);
  assert.equal(s.blocks.alerts?.status, 'ok');
  assert.equal(s.blocks.roads, undefined);
});

test('4. the saved report remembers where each block came from', () => {
  const saved = readSaved({ ...report({ alerts: alerts(), 'cams.meadows': alerts() }), from: { alerts: 'live', roads: 'live', 'cams.meadows': 'nonsense' } }, NOW);
  assert.deepEqual(saved.from, { alerts: 'live', 'cams.meadows': 'site' });
});

test('5. a report saved by version 1.0 still opens', () => {
  assert.deepEqual(readSaved(report({ alerts: alerts() }), NOW).from, { alerts: 'site' });
});

test('6. a report where every block is broken or empty throws', () => {
  assert.throws(() => readSnapshot(report({ alerts: { bad: true } }), NOW), /No usable data in the report/);
  assert.throws(() => readSnapshot(report({ alerts: alerts({ data: null, status: 'unavailable' }) }), NOW), /No usable data in the report/);
});
