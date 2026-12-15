import test from 'node:test';
import assert from 'node:assert/strict';
import { backupDue, newerReport } from '../src/lib/refresh.ts';

const now = Date.parse('2026-12-15T12:00:00Z');
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

test('backup waits a full 30 minutes after publication time', () => {
  assert.equal(backupDue(ago(29.99), now), false);
  assert.equal(backupDue(ago(30), now), true);
  assert.equal(backupDue(ago(720), now), true);
});

test('missing or invalid report cannot suppress a backup', () => {
  for (const value of [undefined, null, 'bad date', ago(-10)]) {
    assert.equal(backupDue(value, now), true);
  }
});

test('tab only reloads for a newer, valid published report', () => {
  assert.equal(newerReport(ago(15), ago(1), now), true);
  for (const value of [ago(15), ago(30), ago(-10), undefined, 'bad date']) {
    assert.equal(newerReport(ago(15), value, now), false);
  }
});
