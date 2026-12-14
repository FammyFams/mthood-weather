import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeBlock, type Block, type SourceMeta } from '../src/lib/envelope.ts';

const source: SourceMeta = {
  id: 'test',
  name: 'Test source',
  publisher: 'resort',
  kind: 'reported',
  url: 'https://example.org/',
};

test('success replaces the block and clears the error', () => {
  const b = mergeBlock(source, { ok: true, data: { snow: 4 }, sourceUpdatedAt: '2026-12-13T13:00:00Z' }, undefined, 'T1');
  assert.equal(b.status, 'ok');
  assert.deepEqual(b.data, { snow: 4 });
  assert.equal(b.collectedAt, 'T1');
  assert.equal(b.error, null);
});

test('failure keeps the last good data and marks it stale', () => {
  const prev: Block<{ snow: number }> = {
    source,
    status: 'ok',
    sourceUpdatedAt: '2026-12-13T13:00:00Z',
    collectedAt: 'T1',
    attemptedAt: 'T1',
    error: null,
    data: { snow: 4 },
  };
  const b = mergeBlock(source, { ok: false, error: 'HTTP 503' }, prev, 'T2');
  assert.equal(b.status, 'stale');
  assert.deepEqual(b.data, { snow: 4 });
  assert.equal(b.collectedAt, 'T1', 'collectedAt still points at the last success');
  assert.equal(b.sourceUpdatedAt, '2026-12-13T13:00:00Z');
  assert.equal(b.attemptedAt, 'T2');
  assert.equal(b.error, 'HTTP 503');
});

test('failure with no history is unavailable, with null data (not zeros)', () => {
  const b = mergeBlock(source, { ok: false, error: 'Timed out' }, undefined, 'T1');
  assert.equal(b.status, 'unavailable');
  assert.equal(b.data, null);
});

test('a second failure after stale stays stale with the original data', () => {
  const prev: Block<number> = {
    source,
    status: 'stale',
    sourceUpdatedAt: null,
    collectedAt: 'T1',
    attemptedAt: 'T2',
    error: 'x',
    data: 7,
  };
  const b = mergeBlock(source, { ok: false, error: 'y' }, prev, 'T3');
  assert.equal(b.status, 'stale');
  assert.equal(b.data, 7);
  assert.equal(b.collectedAt, 'T1');
});
