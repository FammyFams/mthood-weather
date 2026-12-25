import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isWide, peakHeight, camColumns } from './layout.ts';

test('isWide', () => {
  for (const w of [393, 440, 466, 599]) assert.equal(isWide(w), false);
  for (const w of [600, 669, 744, 820, 1180, 1376]) assert.equal(isWide(w), true);
});

test('peakHeight', () => {
  assert.equal(peakHeight(375, 667), 236);
  assert.equal(peakHeight(393, 852), 236);
  assert.equal(peakHeight(440, 956), 236);
  assert.equal(peakHeight(466, 678), 236);
  assert.equal(peakHeight(669, 951), 268);
  assert.equal(peakHeight(951, 669), 281);
  assert.equal(peakHeight(820, 1180), 328);
  assert.equal(peakHeight(1180, 820), 344);
  assert.equal(peakHeight(1376, 1032), 433);
});

test('peakHeight bounds', () => {
  for (let w = 320; w <= 1400; w++) {
    for (const h of [400, 700, 1000, 1400]) {
      const ph = peakHeight(w, h);
      if (ph < 236 || ph > 440) {
        assert.fail(`peakHeight(${w}, ${h}) = ${ph} is out of bounds [236, 440]`);
      }
    }
  }
});

test('camColumns', () => {
  assert.equal(camColumns(393), 1);
  assert.equal(camColumns(599), 1);
  assert.equal(camColumns(600), 2);
  assert.equal(camColumns(820), 2);
  assert.equal(camColumns(1099), 2);
  assert.equal(camColumns(1100), 3);
  assert.equal(camColumns(1376), 3);
});
