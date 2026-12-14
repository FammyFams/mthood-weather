import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { parseRoadsHtml, tripCheckTime } from '../scripts/collectors/roads.ts';

const detail = (highway: string, station: string, chains: string) => `<div class="result-detail"><h4 class="roadCondition-location">${highway}: MP 42 to 60<br /><span>${station}</span></h4><div class="roadCondition-roadWeather"><dl><dt class='pavementCondition'>Pavement Condition</dt><dd>Bare Pavement</dd><dt class='chainRestrictions'>Chain Restrictions</dt><dd>${chains}</dd><dt class='currentTemperature'>Current Temp</dt><dd>32 F</dd><dt class='snowFall'>New Snow</dt><dd>0 in.</dd><dt class='snowDepth'>Roadside Snow</dt><dd>12 in.</dd><dt class="roadCondition-timeStamp">Last Updated</dt><dd>07/02/2026 8:32 PM</dd></dl></div></div>`;

test('TripCheck parser extracts chain wording and observed fields', () => {
  const data = parseRoadsHtml(
    detail('US26', 'GOVERNMENT CAMP REPORTING STATION', ' Carry Chains or Traction Tires') +
    detail('ORE35', 'BENNETT PASS/MT HOOD MEADOWS REPORTING STATION', 'Chains required on all vehicles'),
  );
  assert.equal(data.segments[0]?.chains, 'Carry Chains or Traction Tires');
  assert.equal(data.segments[1]?.airTempF, 32);
  assert.equal(data.segments[1]?.newSnowIn, 0);
});

test('TripCheck Pacific source times account for daylight saving', () => {
  assert.equal(tripCheckTime('07/02/2026 8:32 PM'), '2026-07-03T03:32:00.000Z');
});

test('TripCheck parser rejects a response missing a requested segment', () => {
  assert.throws(() => parseRoadsHtml(detail('US26', 'GOVERNMENT CAMP REPORTING STATION', 'Carry chains')));
});

test('TripCheck reads each dt only from its own adjacent dd and accepts additional class tokens', async () => {
  const data = parseRoadsHtml(await readFile(new URL('./fixtures/roads-missing-chain-dd.html', import.meta.url), 'utf8'));
  assert.equal(data.segments[0]?.chains, null);
  assert.equal(data.segments[0]?.airTempF, 37);
  assert.equal(data.segments[1]?.chains, 'Carry Chains');
});

test('TripCheck retains relevant conditional closures separately from station reports', async () => {
  const data = parseRoadsHtml(await readFile(new URL('./fixtures/roads-closure-event.html', import.meta.url), 'utf8'));
  assert.deepEqual(data.closureEvents, [{
    highway: 'US 26', segment: 'US26: MP 50 to 55', impact: 'Conditional Closure',
    details: 'US26 is closed to through traffic due to weather.', updatedAt: '2026-07-03T03:30:00.000Z',
  }]);
});

test('TripCheck rejects duplicate reports and wholly empty station observations', () => {
  const good = detail('US26', 'GOVERNMENT CAMP REPORTING STATION', 'Carry chains');
  assert.throws(() => parseRoadsHtml(good + good + detail('ORE35', 'BENNETT PASS/MT HOOD MEADOWS REPORTING STATION', 'Carry chains')));
  const empty = detail('US26', 'GOVERNMENT CAMP REPORTING STATION', '').replace(/<dd>(?:Bare Pavement|32 F|0 in\.|12 in\.|07\/02\/2026 8:32 PM)<\/dd>/g, '<dd></dd>');
  assert.throws(() => parseRoadsHtml(empty + detail('ORE35', 'BENNETT PASS/MT HOOD MEADOWS REPORTING STATION', 'Carry chains')));
});

// Real TripCheck incident markup (2026-12-13): the "Last Updated" dt carries no class, and only
// closures overlapping the Mt. Hood approaches count (US 26 MP 40-65, OR 35 MP 55-80).
const incident = (location: string, impact: string) =>
  `<div class="result-detail">
    <h4 class="roadCondition-location">
        ${location}
            <br /><span>US26, Government Camp
</span>
    </h4>
<div class="roadCondition-incident">
    <h5 class="roadCondition-type categoryId_A">Crash/Hazard</h5>
            <h5 class="roadCondition-impact severityId_3">${impact}</h5>
    <dl>
                    <dt class="roadCondition-comments">Comments</dt>
            <dd>Road closed both directions. Follow detour.</dd>
                            <dt>Last Updated</dt>
            <dd>12/12/2026 3:49 PM</dd>
    </dl>
</div>
</div>`;

test('TripCheck closures near Mt. Hood are kept with their time; far ones and non-closures are not', () => {
  const data = parseRoadsHtml(
    detail('US26', 'GOVERNMENT CAMP REPORTING STATION', 'Carry Chains or Traction Tires') +
      detail('ORE35', 'BENNETT PASS/MT HOOD MEADOWS REPORTING STATION', 'Carry Chains or Traction Tires') +
      incident('US26: MP 52.1', 'Closure with Detour') +
      incident('US26: MP 5 to 6', 'Closure') +
      incident('US26: MP 50 to 51', 'No to Minimum Delay'),
  );
  assert.equal(data.closureEvents.length, 1);
  assert.equal(data.closureEvents[0]?.highway, 'US 26');
  assert.equal(data.closureEvents[0]?.impact, 'Closure with Detour');
  assert.equal(data.closureEvents[0]?.updatedAt, '2026-12-12T23:49:00.000Z');
});
