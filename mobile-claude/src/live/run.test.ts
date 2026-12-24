import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CollectResult } from '../model/envelope.ts';
import type { BlockKey, SnapshotBlocks } from '../model/schema/snapshot.ts';
import { runReaders, type Reader } from './run.ts';

const NOW = Date.parse('2026-12-23T18:00:00.000Z');
const source = { id: 'x', name: 'X', publisher: 'government', kind: 'forecast', url: 'https://www.weather.gov/' } as const;
const good: CollectResult<unknown> = { ok: true, data: [], sourceUpdatedAt: '2026-12-23T17:00:00.000Z' };
const reader = (name: string, keys: BlockKey[], run: Reader['run']): Reader => ({ name, blocks: Object.fromEntries(keys.map(k => [k, source])), run });
async function go(readers: Reader[], timeoutMs = 1000) {
  const seen: { name: string; blocks: Partial<SnapshotBlocks>; ok: boolean }[] = [];
  await runReaders(readers, { now: () => NOW, timeoutMs, onDone: (name, blocks, ok) => { seen.push({ name, blocks, ok }); } });
  return seen;
}
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

test('a good answer becomes a finished block', async () => {
  const [r] = await go([reader('alerts', ['alerts'], async () => ({ alerts: good }))]);
  assert.equal(r!.ok, true);
  assert.equal(r!.blocks.alerts?.status, 'ok');
  assert.equal(r!.blocks.alerts?.collectedAt, new Date(NOW).toISOString());
  assert.equal(r!.blocks.alerts?.sourceUpdatedAt, '2026-12-23T17:00:00.000Z');
});
test('one that throws, even before its first await, does not stop the others', async () => {
  const seen = await go([
    reader('bad', ['roads'], (() => { throw new Error('boom'); }) as Reader['run']),
    reader('worse', ['snotel'], async () => { throw new Error('boom'); }),
    reader('alerts', ['alerts'], async () => ({ alerts: good })),
  ]);
  assert.deepEqual(seen.map(s => [s.name, s.ok]).sort(), [['alerts', true], ['bad', false], ['worse', false]]);
  assert.deepEqual(seen.find(s => s.name === 'bad')!.blocks, {});
});
test('one that hangs is given up on, and its late answer is ignored', async () => {
  const seen = await go([
    reader('slow', ['roads'], async () => { await wait(80); return { alerts: good }; }),
    reader('alerts', ['alerts'], async () => ({ alerts: good })),
  ], 20);
  assert.deepEqual(seen.map(s => [s.name, s.ok]), [['alerts', true], ['slow', false]]);
  await wait(100);
  assert.equal(seen.length, 2);
});
test('data that does not fit the schema is left out', async () => {
  const [r] = await go([reader('alerts', ['alerts'], async () => ({ alerts: { ok: true, data: [{ nope: 1 }], sourceUpdatedAt: null } }))]);
  assert.deepEqual(r, { name: 'alerts', blocks: {}, ok: false });
});
test('half an answer keeps the good half and is not ok', async () => {
  const [r] = await go([reader('two', ['alerts', 'snotel'], async () => ({ alerts: good, snotel: { ok: false, error: 'down' } }))]);
  assert.deepEqual(Object.keys(r!.blocks), ['alerts']);
  assert.equal(r!.ok, false);
});
test('a block the reader forgot counts as not ok', async () => {
  const [r] = await go([reader('two', ['alerts', 'snotel'], async () => ({ alerts: good }))]);
  assert.equal(r!.ok, false);
});
test('fast readers are handed over without waiting for slow ones', async () => {
  const seen = await go([
    reader('slow', ['snotel'], async () => { await wait(40); return { snotel: good }; }),
    reader('fast', ['alerts'], async () => ({ alerts: good })),
  ]);
  assert.deepEqual(seen.map(s => s.name), ['fast', 'slow']);
});
test('an onDone that throws does not stop the rest', async () => {
  const names: string[] = [];
  await runReaders([reader('a', ['alerts'], async () => ({ alerts: good })), reader('b', ['snotel'], async () => ({ snotel: good }))],
    { now: () => NOW, timeoutMs: 1000, onDone: name => { names.push(name); throw new Error('screen went away'); } });
  assert.deepEqual(names.sort(), ['a', 'b']);
});
