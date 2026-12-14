import { test } from 'node:test';
import assert from 'node:assert/strict';
import { medianPct, parseSnotel, snotelTime } from '../scripts/collectors/snotel.ts';

const hourly = [
  { stationTriplet: '651:OR:SNTL', data: [
    { stationElement: { elementCode: 'SNWD' }, values: [{ date: '2026-07-01 08:00', value: 20 }, { date: '2026-07-02 08:00', value: 23 }] },
    { stationElement: { elementCode: 'WTEQ' }, values: [{ date: '2026-07-02 08:00', value: 4 }] },
    { stationElement: { elementCode: 'TOBS' }, values: [{ date: '2026-07-02 08:00', value: 32 }] },
  ] },
  { stationTriplet: '712:OR:SNTL', data: [
    { stationElement: { elementCode: 'SNWD' }, values: [{ date: '2026-07-01 08:00', value: 10 }, { date: '2026-07-02 08:00', value: 10 }] },
    { stationElement: { elementCode: 'WTEQ' }, values: [{ date: '2026-07-02 08:00', value: 2 }] },
    { stationElement: { elementCode: 'TOBS' }, values: [{ date: '2026-07-02 08:00', value: 35 }] },
  ] },
];
const daily = [
  { stationTriplet: '651:OR:SNTL', data: [{ stationElement: { elementCode: 'WTEQ' }, values: [{ date: '2026-07-01', value: 4, median: 8 }] }] },
  { stationTriplet: '712:OR:SNTL', data: [{ stationElement: { elementCode: 'WTEQ' }, values: [{ date: '2026-07-01', value: 2, median: 0 }] }] },
];

test('SNOTEL station clock remains UTC-8 in summer', () => {
  assert.equal(snotelTime('2026-07-02 08:00'), '2026-07-02T16:00:00.000Z');
});

test('SNOTEL parser retains zeros, calculates depth change, and handles absent median', () => {
  const result = parseSnotel(hourly, daily);
  assert.equal(result[0]?.depthChange24hIn, 3);
  assert.equal(result[0]?.medianSwePct, 50);
  assert.equal(result[0]?.snowDepthObservedAt, '2026-07-02T16:00:00.000Z');
  assert.equal(result[0]?.medianSweDailyDate, '2026-07-01');
  assert.equal(result[1]?.depthChange24hIn, 0);
  assert.equal(result[1]?.medianSwePct, null);
});

test('median percentage requires a positive median', () => {
  assert.equal(medianPct(0, 10), 0);
  assert.equal(medianPct(4, null), null);
  assert.equal(medianPct(4, 0), null);
});

test('SNOTEL rejects duplicate stations and stations with no observations', () => {
  assert.throws(() => parseSnotel([...hourly, hourly[0]!], daily));
  const empty = hourly.map((station) => ({ ...station, data: station.data.map((element) => ({ ...element, values: element.values.map((value) => ({ ...value, value: null })) })) }));
  assert.throws(() => parseSnotel(empty, daily));
});
