import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isoDurationMs, expandSeries, buildHours, buildDays } from '../scripts/collectors/nws.ts';

const H = 3_600_000;

test('ISO durations', () => {
  assert.equal(isoDurationMs('PT1H'), H);
  assert.equal(isoDurationMs('PT6H'), 6 * H);
  assert.equal(isoDurationMs('P1D'), 24 * H);
  assert.equal(isoDurationMs('P1DT6H'), 30 * H);
});

test('accumulations are spread, not repeated', () => {
  const m = expandSeries(
    { uom: 'wmoUnit:mm', values: [{ validTime: '2026-12-14T00:00:00+00:00/PT3H', value: 76.2 }] },
    'accumulate',
  );
  assert.equal(m.size, 3);
  const total = [...m.values()].reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - 3) < 1e-9, `3 inches total, got ${total}`);
});

test('intensive values repeat across their interval and null values are skipped', () => {
  const m = expandSeries(
    {
      uom: 'wmoUnit:degC',
      values: [
        { validTime: '2026-12-14T00:00:00+00:00/PT2H', value: 0 },
        { validTime: '2026-12-14T02:00:00+00:00/PT1H', value: null },
      ],
    },
    'repeat',
  );
  assert.deepEqual([...m.values()], [32, 32]);
});

test('days group by Pacific date and sum snow; missing snow stays null', () => {
  const start = Date.parse('2026-12-14T08:00:00Z'); // midnight PST Dec 14
  const props = {
    temperature: {
      uom: 'wmoUnit:degC',
      values: [{ validTime: '2026-12-14T08:00:00+00:00/PT30H', value: -5 }],
    },
    snowfallAmount: {
      uom: 'wmoUnit:mm',
      values: [{ validTime: '2026-12-14T08:00:00+00:00/PT24H', value: 254 }],
    },
  };
  const hours = buildHours(props, start);
  assert.equal(hours.length, 30);
  const days = buildDays(hours);
  assert.equal(days.length, 2);
  assert.equal(days[0]?.date, '2026-12-14');
  assert.equal(days[0]?.snowIn, 10);
  assert.equal(days[0]?.complete, true);
  assert.equal(days[1]?.snowIn, null, 'no snow series for day 2 means unknown, not 0');
  assert.equal(days[1]?.complete, false);
  assert.equal(days[0]?.highF, 23);
});
