import test from 'node:test';
import assert from 'node:assert/strict';
import { newerReport } from '../src/lib/refresh.ts';

const now = Date.parse('2026-12-15T12:00:00Z');
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

test('tab only reloads for a newer, valid published report', () => {
  assert.equal(newerReport(ago(15), ago(1), now), true);
  for (const value of [ago(15), ago(30), ago(-10), undefined, 'bad date']) {
    assert.equal(newerReport(ago(15), value, now), false);
  }
});
