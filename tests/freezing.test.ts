import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFreezing } from '../scripts/collectors/freezing.ts';

test('Open-Meteo freezing levels convert metres to feet and keep zero', () => {
  const data = parseFreezing([
    { hourly: { time: ['2026-12-14T00:00', '2026-12-14T01:00'], freezing_level_height: [1000, 0] } },
    { hourly: { time: ['2026-12-14T00:00'], freezing_level_height: [null] } },
  ]);
  assert.equal(data[0]?.hours[0]?.freezingLevelFt, 3281);
  assert.equal(data[0]?.hours[1]?.freezingLevelFt, 0);
  assert.equal(data[1]?.hours[0]?.freezingLevelFt, null);
});

test('Open-Meteo rejects mismatched or entirely expired hourly forecasts', () => {
  assert.throws(() => parseFreezing([
    { hourly: { time: ['2026-12-14T00:00'], freezing_level_height: [1000, 900] } },
    { hourly: { time: ['2026-12-14T00:00'], freezing_level_height: [1000] } },
  ]));
  assert.throws(() => parseFreezing([
    { hourly: { time: ['2026-12-14T00:00'], freezing_level_height: [1000] } },
    { hourly: { time: ['2026-12-14T00:00'], freezing_level_height: [1000] } },
  ], Date.parse('2026-12-15T00:00:00Z')));
});
