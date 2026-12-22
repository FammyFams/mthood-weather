import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReport, chooseReport, fetchReport } from './report.ts';

const ISO = '2025-01-01T00:00:00.000Z';
const NOW = new Date(ISO).getTime();
const valid = {
  schemaVersion: 1,
  generatedAt: ISO,
  blocks: {
    alerts: {
      source: { id: 'nws', name: 'NWS', kind: 'forecast', publisher: 'government', url: 'https://weather.gov' },
      status: 'ok',
      sourceUpdatedAt: null,
      collectedAt: ISO,
      attemptedAt: ISO,
      error: null,
      data: [],
    },
  },
};

test('parseReport accepts valid snapshot', () => {
  const r = parseReport(valid, NOW);
  assert.equal(r.schemaVersion, 1);
});

test('parseReport rejects invalid generatedAt', () => {
  assert.throws(() => parseReport({ ...valid, generatedAt: 'not-a-date' }, NOW));
});

test('parseReport rejects future generatedAt beyond 5 min', () => {
  assert.throws(() => parseReport({ ...valid, generatedAt: new Date(NOW + 6 * 60 * 1000).toISOString() }, NOW));
});

test('parseReport rejects empty blocks', () => {
  assert.throws(() => parseReport({ ...valid, blocks: {} }, NOW));
});

test('parseReport rejects ftp source url', () => {
  const raw = structuredClone(valid);
  (raw.blocks.alerts as Record<string, unknown>)['source'] = { id: 'nws', name: 'NWS', kind: 'forecast', publisher: 'government', url: 'ftp://bad' };
  assert.throws(() => parseReport(raw, NOW));
});

test('parseReport rejects schema mismatch', () => {
  assert.throws(() => parseReport({ bad: true }, NOW));
});

test('chooseReport ignores older candidate', () => {
  const prev = parseReport(valid, NOW);
  const older = parseReport({ ...valid, generatedAt: '2024-12-31T00:00:00.000Z' }, NOW);
  assert.equal(chooseReport(prev, older).generatedAt, ISO);
});

test('chooseReport retains stale alerts on missing blocks', () => {
  const prev = parseReport(valid, NOW);
  const newer = parseReport({ ...valid, generatedAt: '2025-01-02T00:00:00.000Z', blocks: { 'cams.meadows': valid.blocks.alerts } }, NOW + 86400000);
  const chosen = chooseReport(prev, newer);
  const alertBlock = chosen.blocks['alerts'] as Record<string, unknown>;
  assert.equal(alertBlock['status'], 'stale');
  assert.equal(prev.blocks?.alerts?.status, 'ok');
  assert.equal(chosen.blocks?.alerts?.collectedAt, new Date(NOW).toISOString());
  assert.equal(chooseReport(chosen, newer).blocks?.alerts?.status, 'stale');
});

test('fetchReport throws on 503', async () => {
  const orig = globalThis.fetch;
  globalThis.fetch = async () => new Response(null, { status: 503 });
  try {
    await assert.rejects(() => fetchReport(new AbortController().signal));
  } finally {
    globalThis.fetch = orig;
  }
});