import assert from 'node:assert/strict';
import { test } from 'node:test';
import { due, EVERY, type SourceName, type Tries } from './schedule.ts';

const NOW = 1_800_000_000_000;
const MIN = 60_000;
const all = Object.keys(EVERY) as SourceName[];
const tried = (minutesAgo: number, ok = true): Tries => Object.fromEntries(all.map(n => [n, { at: NOW - minutesAgo * MIN, ok }]));

test('first open checks everything', () => assert.deepEqual(due({}, NOW, false), all));
test('nothing is due a minute later', () => assert.deepEqual(due(tried(1), NOW, false), []));
test('each source has its own interval', () => {
  assert.deepEqual(due(tried(5), NOW, false), ['nws-alerts']);
  assert.deepEqual(due(tried(10), NOW, false), ['nws-alerts', 'roads']);
  assert.deepEqual(due(tried(15), NOW, false), all.filter(n => n !== 'snotel' && n !== 'freezing'));
  assert.deepEqual(due(tried(60), NOW, false), all);
});
test('asking checks everything tried 15 seconds or more ago', () => {
  assert.deepEqual(due(tried(0.25), NOW, true), all);
  assert.deepEqual(due(tried(0.2), NOW, true), []);
});
test('a failed source is tried again after five minutes, not sooner', () => {
  assert.deepEqual(due({ ...tried(1), freezing: { at: NOW - 4.9 * MIN, ok: false } }, NOW, false), []);
  assert.deepEqual(due({ ...tried(1), freezing: { at: NOW - 5 * MIN, ok: false } }, NOW, false), ['freezing']);
});
test('a clock that moved backwards does not lock a source out', () => assert.deepEqual(due(tried(-30), NOW, false), all));
