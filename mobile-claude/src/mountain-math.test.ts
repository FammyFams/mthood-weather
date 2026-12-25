import test from 'node:test';
import assert from 'node:assert/strict';
import { alignHours, levelMeaning, measuredRange, sharedLevel, skyAt, snowLine, sunAltitude, yOf } from './mountain-math.ts';

test('sunAltitude matches the published winter sun at Mt. Hood', () => {
  // 2026-12-23: sunrise about 7:47 AM, sunset about 4:29 PM, noon height about 21 degrees.
  assert.ok(Math.abs(sunAltitude(Date.parse('2026-12-23T15:47:00Z')) + 0.8) < 1);
  assert.ok(Math.abs(sunAltitude(Date.parse('2026-12-24T00:29:00Z')) + 0.8) < 1);
  assert.ok(Math.abs(sunAltitude(Date.parse('2026-12-23T20:07:00Z')) - 21.3) < 1);
  assert.ok(sunAltitude(Date.parse('2026-12-23T13:00:00Z')) < -20);
});

test('sky ink always reads on the sky', () => {
  const lum = (s: string) => {
    const [r, g, b] = (s.startsWith('#') ? [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)) : s.match(/\d+/g)!.map(Number))
      .map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  for (let m = 0; m < 1440; m += 10) {
    const sky = skyAt(Date.parse('2026-12-23T00:00:00Z') + m * 60_000);
    const [a, b] = [lum(sky.top), lum(sky.ink)].sort((x, y) => y - x) as [number, number];
    assert.ok((a + 0.05) / (b + 0.05) >= 4.2, `${m}: ${sky.top} ${sky.ink}`);
  }
});

test('levels are averaged, rounded and never invented', () => {
  assert.equal(sharedLevel([1500, 1400]), 1500);
  assert.equal(sharedLevel([null, 3700]), 3700);
  assert.equal(sharedLevel([null, undefined]), null);
});

test('levelMeaning names the resort that gets rain', () => {
  const both = (t: number | null, m: number | null) => levelMeaning([{ name: 'Timberline', level: t, base: 5960 }, { name: 'Meadows', level: m, base: 5366 }]);
  assert.match(both(1500, 1400), /Below both/);
  assert.match(both(5600, 5600), /Above Meadows/);
  assert.match(both(7000, 7000), /Above both/);
  assert.match(both(null, null), /not in the forecast/);
  assert.match(both(7000, null), /Above Timberline’s base/);
  assert.match(both(5600, 5600), /Meadows’ base/);
  assert.match(levelMeaning([{ name: 'Meadows', level: 2000, base: null }]), /No resort elevation/);
});

test('measuredRange uses only published elevations', () => {
  assert.equal(measuredRange(null), null);
  const report = { stations: [{ elevationFt: 5960 }, { elevationFt: null }], snow: { depths: [{ elevationFt: 6000 }] } };
  assert.deepEqual(measuredRange(report as never), [5960, 6000]);
});

test('alignHours pairs by time, not by position', () => {
  const h = (time: string) => ({ time }) as never;
  const rows = alignHours([h('2026-12-23T02:00:00Z'), h('2026-12-23T03:00:00Z')], [h('2026-12-23T03:00:00.000Z'), h('2026-12-23T04:00:00Z')]);
  assert.deepEqual(rows.map(r => [!!r.timberline, !!r.meadows]), [[true, false], [true, true], [false, true]]);
});

test('the snow line stays in the picture and says which way it left', () => {
  const at = (ft: number) => snowLine(ft, 264);
  assert.deepEqual(at(1200), { y: 264, off: 'below' });
  assert.deepEqual(at(13000), { y: 0, off: 'above' });
  assert.equal(at(3700).off, null);
  // This week's levels: under Government Camp, so lower on the picture, but still on it.
  assert.ok(at(3700).y > yOf(3891, 264) && at(3700).y < 264);
  assert.ok(at(2300).y < 264);
  // Between the two bases it is drawn between them.
  assert.ok(at(5600).y > yOf(5960, 264) && at(5600).y < yOf(5366, 264));
});
