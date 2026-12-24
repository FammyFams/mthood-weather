import assert from 'node:assert/strict';
import { test } from 'node:test';
import { skyInWords, skyOf } from './sky.ts';

const day = (over = {}) => ({ snowIn: 0, gustMaxMph: 10, windMaxMph: 5, ...over });
const hr = (skyCoverPct: number | null, precipIn: number | null = 0, snowIn: number | null = 0) => ({ skyCoverPct, precipIn, snowIn });

test('snow', () => assert.equal(skyOf(day({ snowIn: 0.5 }), [hr(100, 0.05, 0.5)], []), 'snow'));
test('water that fell as snow is not rain', () => assert.equal(skyOf(day({ snowIn: 8 }), [hr(100, 0.9, 8)], []), 'snow'));
test('rain and snow on one day', () => assert.equal(skyOf(day({ snowIn: 2 }), [hr(100, 0.2, 2), hr(100, 0.1, 0)], []), 'mix'));
test('rain', () => assert.equal(skyOf(day({ snowIn: 0.4 }), [hr(100, 0.03), hr(100, 0.03)], []), 'rain'));
test('rain beats wind, and snow beats wind', () => {
  assert.equal(skyOf(day({ gustMaxMph: 60 }), [hr(0, 0.05)], []), 'rain');
  assert.equal(skyOf(day({ gustMaxMph: 60, snowIn: 1 }), [hr(0, 0.1, 1)], []), 'snow');
});
test('wind by gusts or by steady wind', () => {
  assert.equal(skyOf(day({ gustMaxMph: 40 }), [hr(0)], []), 'wind');
  assert.equal(skyOf(day({ windMaxMph: 25 }), [hr(0)], []), 'wind');
  assert.equal(skyOf(day({ gustMaxMph: 39, windMaxMph: 24 }), [hr(0)], []), 'sun');
});
test('cloud cover', () => {
  assert.equal(skyOf(day(), [hr(70)], []), 'cloud');
  assert.equal(skyOf(day(), [hr(69)], []), 'partly');
  assert.equal(skyOf(day(), [hr(30)], []), 'partly');
  assert.equal(skyOf(day(), [hr(29)], []), 'sun');
});
test('daylight hours decide the cloud, not the night', () => assert.equal(skyOf(day(), [hr(100), hr(100), hr(0)], [hr(0)]), 'sun'));
test('missing figures are skipped, not counted as zero', () => {
  assert.equal(skyOf(day(), [hr(null), hr(90)], []), 'cloud');
  assert.equal(skyOf(day(), [hr(90)], [hr(null)]), 'cloud');
  assert.equal(skyOf(day({ snowIn: null }), [hr(80, null, null)], []), 'cloud');
  assert.equal(skyOf(day(), [hr(null)], []), null);
  assert.equal(skyOf(day({ snowIn: null, gustMaxMph: null, windMaxMph: null }), [], []), null);
});
test('rain in an hour whose snow is not known is not called rain', () => assert.equal(skyOf(day({ snowIn: null }), [hr(100, 0.5, null)], []), 'cloud'));

test('days past the hourly forecast are read from the words', () => {
  const calm = { snowIn: 0, gustMaxMph: 10, windMaxMph: 5 };
  assert.equal(skyInWords({ ...calm, snowIn: 2 }, 'Light Snow'), 'snow');
  assert.equal(skyInWords({ ...calm, snowIn: 2 }, 'Rain And Snow'), 'mix');
  assert.equal(skyInWords(calm, 'Chance Light Rain'), 'rain');
  assert.equal(skyInWords(calm, 'Slight Chance Light Rain then Mostly Cloudy'), 'cloud');
  assert.equal(skyInWords(calm, 'Chance Light Snow'), 'cloud');
  assert.equal(skyInWords({ ...calm, gustMaxMph: 45 }, 'Mostly Cloudy'), 'wind');
  assert.equal(skyInWords(calm, 'Partly Sunny'), 'partly');
  assert.equal(skyInWords(calm, 'Mostly Sunny'), 'partly');
  assert.equal(skyInWords(calm, 'Sunny'), 'sun');
  assert.equal(skyInWords(calm, ''), null);
});
