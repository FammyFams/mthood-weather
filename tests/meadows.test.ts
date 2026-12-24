import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meadowsStatus, parseMeadowsCams, parseMeadowsOps, parseMeadowsReport } from '../scripts/collectors/meadows.ts';

// Small hand-built JSON in the shape meadows.ts reads. Values are made up.

const reportJson = {
  data: {
    snow: {
      snowZones: [
        {
          name: 'Base Area',
          altitude: { countryValue: 5000 },
          snowQuality: 'GOOD',
          snowTotalDepth: { countryValue: 48 },
          overnight: { countryValue: 2 },
          freshSnowFallDepth12H: { countryValue: 1 },
          freshSnowFallDepth24H: { countryValue: 3 },
          // 48 h is missing from the feed entirely.
          freshSnowFallDepth72H: { countryValue: 6 },
          freshSnowFallDepth7D: { countryValue: 10 },
          snowFallDepthCompleteSeason: { countryValue: 210 },
          lastSnowFallDateTime: '2026-12-22T18:00:00.000Z',
          lastModified: '2026-12-23T05:00:00.000Z',
        },
        {
          name: 'Summit',
          altitude: { countryValue: 7800 },
          snowTotalDepth: { countryValue: 96 },
        },
      ],
    },
    resort: {
      resortInfos: [
        { title: 'Surface Conditions', data: [{ language: 'en_US', data: '<p>Pisted runs.</p>' }] },
        { title: 'Road Conditions', data: [{ language: 'en_US', data: 'US 26 is <b>open</b> today.' }] },
        { title: 'Vista', data: [{ language: 'en_US', data: 'Avalanche control at first light.' }] },
      ],
    },
    weather: {
      weatherZones: [
        {
          name: 'Base',
          altitude: { countryValue: 5000 },
          weatherInfos: [
            {
              current: {
                lastModified: '2026-12-23T04:55:00.000Z',
                temperature: { countryValue: 29 },
                wind: { value: { countryValue: 11.6 }, valueMax: { countryValue: 22.4 }, direction: 'SOUTH_WEST' },
              },
            },
          ],
        },
      ],
      weatherSkyInfos: [
        {
          type: 'WEATHER_BULLETIN_OF_THE_DAY',
          data: [{ language: 'en_US', data: '<p>Skiers reach the summit on Thursday.</p><p>Trams run until 3pm.</p>' }],
        },
      ],
    },
  },
};

test('meadowsStatus maps codes and keeps unknowns unknown', () => {
  assert.equal(meadowsStatus('OPEN'), 'open');
  assert.equal(meadowsStatus('open'), 'open');
  assert.equal(meadowsStatus('FORECAST'), 'scheduled');
  assert.equal(meadowsStatus('SCHEDULED'), 'scheduled');
  assert.equal(meadowsStatus('CLOSED'), 'closed');
  assert.equal(meadowsStatus('OUT_OF_PERIOD'), 'closed');
  assert.equal(meadowsStatus('HOLD'), 'hold');
  // A code we have not seen stays visible as unknown; it is never "open".
  assert.equal(meadowsStatus('SOMETHING_NEW'), 'unknown');
  assert.equal(meadowsStatus(undefined), 'unknown');
});

test('Meadows report: numbers come from countryValue, missing ones stay null', () => {
  const { report, updatedAt } = parseMeadowsReport(reportJson);
  assert.equal(updatedAt, '2026-12-23T05:00:00.000Z');
  const snow = report.snow;
  assert.equal(snow.overnightIn, 2);
  assert.equal(snow.h12In, 1);
  assert.equal(snow.h24In, 3);
  // The 48 h figure is absent from the feed: null means "not reported", never 0.
  assert.equal(snow.h48In, null);
  assert.equal(snow.h72In, 6);
  assert.equal(snow.d7In, 10);
  assert.equal(snow.seasonIn, 210);
  assert.equal(snow.since5amIn, null);
  assert.deepEqual(snow.depths, [
    { label: 'Base Area', elevationFt: 5000, inches: 48 },
    { label: 'Summit', elevationFt: 7800, inches: 96 },
  ]);
  assert.equal(snow.quality, 'GOOD');
  assert.equal(snow.lastSnowfallAt, '2026-12-22T18:00:00.000Z');
  assert.equal(snow.surface, 'Pisted runs.');
  // Tags are stripped to plain text (htmlToText turns each tag into a space).
  assert.equal(report.roads, 'US 26 is open today.');
  assert.deepEqual(report.bulletin, ['Skiers reach the summit on Thursday.', 'Trams run until 3pm.']);
  assert.deepEqual(report.notices, [{ title: 'Vista', text: 'Avalanche control at first light.' }]);
});

test('Meadows station readings keep their own observation times', () => {
  const { report } = parseMeadowsReport(reportJson);
  const st = report.stations[0]!;
  assert.equal(st.name, 'Base');
  assert.equal(st.elevationFt, 5000);
  assert.equal(st.tempF, 29);
  assert.equal(st.windMph, 12); // 11.6 rounded
  assert.equal(st.gustMph, 22); // 22.4 rounded
  assert.equal(st.windDir, 'SW');
  assert.equal(st.observedAt, '2026-12-23T04:55:00.000Z');
});

test('Meadows report without snow zones throws', () => {
  assert.throws(() => parseMeadowsReport({ data: { snow: { snowZones: [] }, resort: {}, weather: {} } }), /no snow zones/);
});

const poiJson = {
  data: [
    {
      name: 'Lifts',
      lifts: [
        {
          name: 'Chair 1 ',
          openingStatus: 'OPEN',
          operating: true,
          lastModified: '2026-12-23T04:30:00.000Z',
          messagePoi: { data: [{ language: 'en_US', data: '<p>Runs on time.</p>' }] },
          openingTimesReal: [{ beginTime: '09:15', endTime: '16:45' }],
          liftType: 'HIGH_SPEED_SIX',
        },
        {
          name: 'Coaster',
          // The feed sets operating:true even on closed lifts; the status code is what counts.
          openingStatus: 'CLOSED',
          operating: true,
          lastModified: '2026-12-22T04:30:00.000Z',
          messagePoi: { data: [{ language: 'en_US', data: 'Closed.' }] },
        },
        {
          name: 'Palace Carpet',
          openingStatus: 'OUT_OF_PERIOD',
          lastModified: '2026-12-20T04:30:00.000Z',
        },
      ],
    },
    {
      name: 'Parking Lots',
      others: [
        {
          name: 'Main Lot',
          openingStatus: 'CLOSED',
          operating: true,
          messagePoi: { data: [{ language: 'en_US', data: 'Plowing at 5am.' }] },
        },
      ],
    },
  ],
};

const trailsJson = {
  data: [
    {
      name: 'Buzzard Branch',
      trails: [
        {
          name: 'Face Direct',
          trailType: 'DOWNHILL_SKIING',
          trailLevel: 'DOUBLE_BLACK_DIAMOND',
          openingStatus: 'FORECAST',
          groomingStatus: 'GROOMED',
          nightSkiing: false,
          messagePoi: { data: [{ language: 'en_US', data: 'Depends on overnight snow.' }] },
        },
        {
          name: 'Meadow Run',
          trailType: 'DOWNHILL_SKIING',
          trailLevel: 'GREEN_CIRCLE',
          openingStatus: 'OPEN',
          groomingStatus: 'NOT_GROOMED',
        },
        {
          name: 'Glade',
          trailType: 'DOWNHILL_SKIING',
          trailLevel: 'TERRAIN_PARKS',
          openingStatus: 'CLOSED',
        },
        {
          // Not a downhill run: gates and Nordic tracks are a different count.
          name: 'Nordic Loop',
          trailType: 'NORDIC_SKIING',
          openingStatus: 'OPEN',
        },
      ],
    },
  ],
};

test('Meadows ops: lifts, statuses, hours and the latest timestamp', () => {
  const { ops, updatedAt } = parseMeadowsOps(poiJson, trailsJson);
  assert.equal(updatedAt, '2026-12-23T04:30:00.000Z');
  const chair = ops.lifts[0]!;
  assert.equal(chair.name, 'Chair 1');
  assert.equal(chair.status, 'open');
  assert.equal(chair.statusText, 'Open');
  assert.equal(chair.type, 'High speed six');
  assert.equal(chair.hours, '9:15am–4:45pm');
  assert.equal(chair.note, 'Runs on time.');
  assert.equal(chair.updatedAt, '2026-12-23T04:30:00.000Z');
  const coaster = ops.lifts[1]!;
  // operating:true on a CLOSED lift is still closed.
  assert.equal(coaster.status, 'closed');
  assert.equal(coaster.statusText, 'Closed');
  assert.equal(coaster.hours, null);
  // "Closed." repeats the status, so it is dropped from the note.
  assert.equal(coaster.note, null);
  assert.equal(ops.lifts[2]?.status, 'closed');
  assert.equal(ops.lifts[2]?.statusText, 'Closed for now');
});

test('Meadows ops: trails, parks and parking', () => {
  const { ops } = parseMeadowsOps(poiJson, trailsJson);
  assert.equal(ops.trails.length, 2); // the Nordic track is not counted
  const face = ops.trails[0]!;
  assert.equal(face.area, 'Buzzard Branch');
  assert.equal(face.difficulty, 'double-black');
  assert.equal(face.status, 'scheduled'); // FORECAST maps to scheduled
  assert.equal(face.groomed, true);
  assert.equal(face.night, false);
  assert.equal(face.note, 'Depends on overnight snow.');
  const meadow = ops.trails[1]!;
  assert.equal(meadow.status, 'open'); // OPEN maps to open
  assert.equal(meadow.difficulty, 'green');
  assert.equal(meadow.groomed, false);
  assert.equal(meadow.night, null);
  assert.deepEqual(ops.parks, [{ name: 'Glade', status: 'closed', statusText: 'Closed', note: null }]);
  assert.deepEqual(ops.parking, [{ name: 'Main Lot', status: 'closed', statusText: 'Closed', note: 'Plowing at 5am.' }]);
  assert.equal(ops.trailsComplete, true);
  assert.equal(ops.hours, null);
});

test('Meadows ops without lifts or without downhill runs throws', () => {
  assert.throws(() => parseMeadowsOps({ data: [{ name: 'Lifts', lifts: [] }] }, trailsJson), /no lifts/);
  assert.throws(() => parseMeadowsOps(poiJson, { data: [] }), /no downhill runs/);
});

test('Meadows cams: link-only vendors and unknown hosts', () => {
  const cams = parseMeadowsCams({
    data: [
      { name: 'Base Cam', image: 'https://cdn.skihood.example/base.jpg', url: 'https://www.skihood.com/mountain-report/mountain-cams' },
      { name: 'Summit HD', image: 'https://images.hdrelay.com/summit.jpg' },
      { name: 'Hood Road Cam', image: 'https://cam.wetmet.net/hood-road.jpg' },
      { image: 'https://cdn.skihood.example/nameless.jpg' }, // no name: dropped
    ],
  });
  assert.equal(cams.length, 3);
  assert.equal(cams[0]?.id, 'meadows-0-base-cam');
  assert.equal(cams[0]?.name, 'Base Cam');
  assert.equal(cams[0]?.imageUrl, 'https://cdn.skihood.example/base.jpg');
  assert.equal(cams[0]?.provider, 'cdn.skihood.example');
  assert.equal(cams[0]?.linkOnlyReason, null);
  assert.equal(cams[0]?.refresh, 'none');
  // HD Relay's terms forbid redistribution: link only.
  assert.equal(cams[1]?.imageUrl, null);
  assert.equal(cams[1]?.provider, 'HD Relay');
  assert.ok(cams[1]?.linkOnlyReason);
  assert.equal(cams[2]?.provider, 'WMVision');
  assert.equal(cams[2]?.imageUrl, 'https://cam.wetmet.net/hood-road.jpg');
});
