import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTimberline, parseTimberlineStamp, timberlineStatus } from '../scripts/collectors/timberline.ts';

// Hand-built page in the shape timberline.ts looks for: unquoted class attributes on the
// conditions blocks, double-quoted img src, one <table> per list with the list name as
// first <th>. Values are made up; no real resort text is copied.
const conditionsPage = `
<html><body>
<h2 class=conditions__heading>Weather</h2>
<p>December 13, 7:36am</p>
<div class=conditions__item><div class=conditions__item-data>5"</div><div class=conditions__item-label>Since 5am</div></div>
<div class=conditions__item><div class=conditions__item-data>9"</div><div class=conditions__item-label>24 Hours</div></div>
<div class=conditions__item><div class=conditions__item-data>21"</div><div class=conditions__item-label>72 Hours</div></div>
<div class=conditions__item><div class=conditions__item-data>180"</div><div class=conditions__item-label>Season Total</div></div>
<div class=conditions__item><div class=conditions__item-data>68"</div><div class=conditions__item-label>Base Depth at 6,000 ft</div></div>
<div class=conditions__item><div class=conditions__item-data>28 &deg;F</div><div class=conditions__item-label>Lodge Temp</div></div>
<div class=conditions__item><div class=conditions__item-data>7 <span>SW</span></div><div class=conditions__item-label>Wind (mph)</div></div>
<table><thead><tr><th>Lifts</th><th>Status</th><th>Type</th><th>Hours</th></tr></thead><tbody>
<tr><td>Summit Express <small>high-speed six</small></td><td>Open</td><td>High-speed six</td><td>9:00am - 4:00pm</td></tr>
<tr><td>Coaster</td><td>Under maintenance</td><td>Fixed grip</td><td>Closed</td></tr>
<tr><td>Palace Carpet</td><td>Scheduled 9am - 3pm</td><td>Carpet</td><td>9:00am - 3:00pm</td></tr>
</tbody></table>
<table><thead><tr><th>Trail</th><th>Difficulty</th><th>Grooming</th><th>Comments</th></tr></thead><tbody>
<tr><td>Coaster Green</td><td>Green</td><td>Groomed</td><td>Good base</td></tr>
<tr><td>Coaster Black</td><td>Single black</td><td>Not groomed</td><td></td></tr>
</tbody></table>
<p class=grooming-table__updated>December 13, 6:00am</p>
<table><thead><tr><th>Terrain Parks</th><th>Status</th><th>Notes</th></tr></thead><tbody>
<tr><td>Glade Park</td><td>Scheduled to open</td><td>Building base</td></tr>
</tbody></table>
<table><thead><tr><th>Parking</th><th>Status</th><th>Notes</th></tr></thead><tbody>
<tr><td>Main Lot</td><td>Open</td><td></td></tr>
</tbody></table>
<h2 class=latest-updates-text-block__heading>Latest Updates</h2>
<div class=latest-updates-text-block__text>
<p>Open daily 9am - 4pm.</p>
<p>Base depth is strong at the lodge.</p>
</div>
<h2 class=latest-updates-text-block__heading>Road Conditions</h2>
<div class=latest-updates-text-block__text>
<p>US 26 is open to Government Camp.</p>
</div>
<h3 class=webcam-card__title>Lodge Pole Camera</h3>
<img src="/snowcameras/lodgepole.jpg?nocache=20261213">
<h3 class=webcam-card__title>Summit View</h3>
<img src="/images/promo.jpg">
</body></html>`;

// A fixed "now" so Pacific stamps resolve deterministically (December = UTC-8).
const now = new Date('2026-12-13T15:40:00Z');

test('timberlineStatus maps known words and never invents open', () => {
  assert.equal(timberlineStatus('Open'), 'open');
  assert.equal(timberlineStatus('Open 9am - 4pm'), 'open');
  assert.equal(timberlineStatus('Hold for wind'), 'hold');
  assert.equal(timberlineStatus('Delayed opening'), 'hold');
  assert.equal(timberlineStatus('Scheduled 9am'), 'scheduled');
  assert.equal(timberlineStatus('Opening at 9am'), 'scheduled');
  assert.equal(timberlineStatus('Closed for the season'), 'closed');
  assert.equal(timberlineStatus('Waiting for snow'), 'closed');
  // A status word we have not seen stays unknown; it is never "open".
  assert.equal(timberlineStatus('Under maintenance'), 'unknown');
  assert.equal(timberlineStatus(''), 'unknown');
});

test('parseTimberlineStamp reads Pacific stamps into UTC', () => {
  assert.equal(parseTimberlineStamp('Dec 13, 7:36am', now), '2026-12-13T15:36:00.000Z');
  assert.equal(parseTimberlineStamp('December 13, 3:39pm', now), '2026-12-13T23:39:00.000Z');
});

test('a December stamp read in January resolves to last year', () => {
  assert.equal(parseTimberlineStamp('Dec 20, 9:00am', new Date('2027-01-05T18:00:00Z')), '2026-12-20T17:00:00.000Z');
});

test('unrecognisable stamps are null, never zeros', () => {
  assert.equal(parseTimberlineStamp('N/A', now), null);
  assert.equal(parseTimberlineStamp('Smarch 3, 7:00am', now), null);
});

test('Timberline report: published figures come through, unpublished ones stay null', () => {
  const { report, reportAt } = parseTimberline(conditionsPage, now);
  const snow = report.snow;
  assert.equal(snow.since5amIn, 5);
  assert.equal(snow.h24In, 9);
  assert.equal(snow.h72In, 21);
  assert.equal(snow.seasonIn, 180);
  // Timberline does not publish these; null means "not reported", never 0.
  assert.equal(snow.overnightIn, null);
  assert.equal(snow.h12In, null);
  assert.equal(snow.h48In, null);
  assert.equal(snow.d7In, null);
  assert.deepEqual(snow.depths, [{ label: 'Base depth', elevationFt: 6000, inches: 68 }]);
  const lodge = report.stations[0]!;
  assert.equal(lodge.name, 'Lodge');
  assert.equal(lodge.tempF, 28);
  assert.equal(lodge.windMph, 7);
  assert.equal(lodge.windDir, 'SW');
  // The lodge time on the page is Pacific; it becomes the right UTC instant.
  assert.equal(lodge.observedAt, '2026-12-13T15:36:00.000Z');
  assert.equal(reportAt, '2026-12-13T15:36:00.000Z');
  assert.deepEqual(report.bulletin, ['Open daily 9am - 4pm.', 'Base depth is strong at the lodge.']);
  assert.equal(report.roads, 'US 26 is open to Government Camp.');
});

test('Timberline operations: lifts, trails, parks, hours and grooming time', () => {
  const { ops, opsAt } = parseTimberline(conditionsPage, now);
  const summit = ops.lifts.find((l) => l.name === 'Summit Express');
  assert.equal(summit?.status, 'open');
  assert.equal(summit?.hours, '9:00am - 4:00pm');
  assert.equal(summit?.note, 'high-speed six');
  const coaster = ops.lifts.find((l) => l.name === 'Coaster');
  // Unknown status word is "unknown", not "open"; "Closed" hours become null.
  assert.equal(coaster?.status, 'unknown');
  assert.equal(coaster?.statusText, 'Under maintenance');
  assert.equal(coaster?.hours, null);
  assert.equal(ops.lifts.find((l) => l.name === 'Palace Carpet')?.status, 'scheduled');
  assert.equal(ops.trails.length, 2);
  assert.equal(ops.trails[0]?.difficulty, 'green');
  assert.equal(ops.trails[0]?.groomed, true);
  assert.equal(ops.trails[1]?.difficulty, 'black');
  assert.equal(ops.trails[1]?.groomed, false);
  assert.deepEqual(ops.parks, [{ name: 'Glade Park', status: 'scheduled', statusText: 'Scheduled to open', note: 'Building base' }]);
  assert.deepEqual(ops.parking, [{ name: 'Main Lot', status: 'open', statusText: 'Open', note: null }]);
  assert.equal(ops.hours, 'Open daily 9am - 4pm.');
  assert.equal(opsAt, '2026-12-13T14:00:00.000Z');
});

test('Timberline cameras keep only snowcam paths', () => {
  const { cams } = parseTimberline(conditionsPage, now);
  assert.equal(cams.length, 1);
  assert.equal(cams[0]?.id, 'timberline-lodgepole');
  assert.equal(cams[0]?.name, 'Lodge Pole');
  assert.equal(cams[0]?.imageUrl, 'https://timberlinelodge.com/snowcameras/lodgepole.jpg');
  assert.equal(cams[0]?.refresh, 'query');
});

test('a minimal page gives nulls for anything it does not publish', () => {
  const minimal = `
<html><body>
<div class=conditions__item><div class=conditions__item-data>-</div><div class=conditions__item-label>Since 5am</div></div>
<div class=conditions__item><div class=conditions__item-data>4</div><div class=conditions__item-label>24 Hours</div></div>
<div class=conditions__item><div class=conditions__item-data>21</div><div class=conditions__item-label>Lodge Temp</div></div>
<div class=conditions__item><div class=conditions__item-data>3</div><div class=conditions__item-label>Wind (mph)</div></div>
<table><thead><tr><th>Lifts</th><th>Status</th><th>Type</th><th>Hours</th></tr></thead><tbody>
<tr><td>Chair 1</td><td>Open</td><td>Fixed grip</td><td>9am - 4pm</td></tr>
</tbody></table>
</body></html>`;
  const { report, reportAt, ops } = parseTimberline(minimal, now);
  assert.equal(report.snow.since5amIn, null); // "-" carries no number
  assert.equal(report.snow.h24In, 4);
  assert.equal(report.snow.h72In, null);
  assert.equal(report.snow.seasonIn, null);
  assert.deepEqual(report.snow.depths, []);
  assert.equal(report.stations[0]?.windDir, null);
  assert.equal(reportAt, null);
  assert.equal(ops.trails.length, 0);
});

test('a page with nothing recognisable throws instead of inventing zeros', () => {
  assert.throws(() => parseTimberline('<html><body><p>Sorry, nothing to report today.</p></body></html>', now), /conditions block not found/);
});
