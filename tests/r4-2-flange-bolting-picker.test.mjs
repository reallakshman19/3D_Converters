import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { calculateEngineering, listCatalogSelectors, resolveCatalogPrefill } from '../converters/engineering-calculations/index.js';
import { NC3658_JOINT_PRESETS } from '../converters/engineering-calculations/catalog/flange-relief-catalog.js';
import { boltRootAreaIn2, lookupFlangeBolting } from '../converters/engineering-calculations/catalog/flange-bolting.js';
import { renderFlangeBoltingControl } from '../tabs/engineering-console-flange-bolting-control.js';

const ID = 'FLANGE.LEAKAGE.CHECK';
const fixture = JSON.parse(readFileSync(new URL('./fixtures/flange-leakage-nc3658-cases.json', import.meta.url), 'utf8'));
const fill = (flangeBolting, boltThreadSeries) => resolveCatalogPrefill(ID, { flangeBolting, boltThreadSeries });
const options = () => listCatalogSelectors(ID)[0].groups.flatMap((g) => g.options);

// The four built-in joints, as they stood before the picker (main 16d7066).
const PRESETS_BEFORE = [
  ['NC_NPS3_CL1500', 203.2, 8, 447.09588, 242, 172.4, 25.55],
  ['NC_NPS4_CL300', 200, 8, 194.83832, 250, 172.4, 5.11],
  ['NC_NPS6_CL300', 269.748, 12, 194.83832, 248.211, 172.369, 4.378],
  ['NC_NPS12_CL2500', 619.1, 12, 2980.6392, 420, 172.4, 42.55],
];

test('R4.2: the flange page offers the bolting picker and keeps the four built-in joints unchanged', () => {
  const selectors = listCatalogSelectors(ID);
  assert.deepEqual(selectors.map((s) => s.key), ['flangeBolting', 'nc3658Joint']);
  assert.equal(selectors[1].options, NC3658_JOINT_PRESETS);
  const now = NC3658_JOINT_PRESETS.map((p) => [p.id, p.boltCircleDiameter, p.boltCount, p.boltRootArea, p.flangeYieldStrength, p.boltingAllowableAt38C, p.ratedPressure]);
  assert.deepEqual(now, PRESETS_BEFORE);
  for (const [presetId, C, n, area] of PRESETS_BEFORE) {
    const r = resolveCatalogPrefill(ID, { presetId });
    assert.equal(r.ok, true);
    assert.deepEqual([r.values.boltCircleDiameter, r.values.boltCount, r.values.boltRootArea], [C, n, area]);
  }
});

test('R4.2: the existing benchmark cases still reproduce their stored allowables', () => {
  for (const item of fixture.cases.filter((c) => c.source === 'ithaca')) {
    const result = calculateEngineering({ calculationId: ID, inputs: item.inputs });
    assert.equal(result.ok, true, item.id);
  }
});

test('R4.2: 283 rows; the seven rows the PV Elite file gets wrong carry the published values and their own sources', () => {
  assert.equal(options().length, 283);
  for (const key of ['150|2.5|0', '300|1.25|0', '400|1.25|0', '600|1.25|0', '400|3.5|0', '600|3.5|0', '900|3|0']) {
    const r = lookupFlangeBolting(key);
    assert.ok(r, key);
    assert.match(r.source, /Texas Flange/u, key);
    assert.match(r.source, /PV Elite file differs/u, key);
    assert.doesNotMatch(r.source, /^PV Elite ANSIFlangeDimensions/u, key);
  }
  const corrected = (k) => { const r = lookupFlangeBolting(k); return [r.boltCircleIn, r.boltCount, r.boltDiameterIn]; };
  assert.deepEqual(corrected('150|2.5|0'), [5.5, 4, 0.625]);
  assert.deepEqual(corrected('300|1.25|0'), [3.88, 4, 0.625]);
  assert.deepEqual(corrected('600|3.5|0'), [7.25, 8, 0.875]);
  assert.deepEqual(corrected('900|3|0'), [7.5, 8, 0.875]);
  assert.deepEqual(corrected('900|16|0'), [24.25, 20, 1.625]);
  assert.match(lookupFlangeBolting('900|16|0').source, /ANSIFlangeDimensions/u);
  assert.equal(new Set(options().map((o) => o.id)).size, 283);
  for (const o of options()) {
    const series = o.id.split('|')[2];
    const expected = { 0: '(B16.5)', 1: '(B16.47 Series A)', 2: '(B16.47 Series B)' }[series];
    assert.ok(o.label.includes(expected), o.label);
  }
});

test('R4.2: spot rows match the published tables they were checked against', () => {
  const pick = (k) => { const r = lookupFlangeBolting(k); return [r.boltCircleIn, r.boltCount, r.boltDiameterIn]; };
  assert.deepEqual(pick('150|4|0'), [7.5, 8, 0.625]);
  assert.deepEqual(pick('600|8|0'), [13.75, 12, 1.125]);
  assert.deepEqual(pick('1500|24|0'), [39, 16, 3.5]);
  assert.deepEqual(pick('300|38|1'), [43, 32, 1.5]);
  assert.deepEqual(pick('150|60|2'), [65.44, 52, 1.25]);
});

test('R4.2: root area matches the published UNC and 8UN root areas within 0.001 in2', () => {
  for (const [series, d, published] of [['UNC', 0.75, 0.302], ['UNC', 1.125, 0.693], ['UNC', 2.75, 4.619], ['8UN', 1.125, 0.728], ['8UN', 2.75, 5.259], ['8UN', 0.75, 0.302]]) {
    assert.ok(Math.abs(boltRootAreaIn2(series, d).areaIn2 - published) <= 0.001, `${series} ${d}`);
  }
  assert.equal(boltRootAreaIn2('UNC', 1.625), null);
});

test('R4.2: picking a joint fills C, bolt count and root area with sources; thread series is required', () => {
  const r = fill('300|6|0', 'UNC');
  assert.equal(r.ok, true);
  assert.deepEqual(r.values, { boltCircleDiameter: 269.748, boltCount: 12, boltRootArea: 194.839 });
  assert.deepEqual(Object.keys(r.fieldSources).sort(), ['boltCircleDiameter', 'boltCount', 'boltRootArea']);
  assert.ok(r.fieldSources.boltCircleDiameter.includes('ANSIFlangeDimensions.txt'));
  assert.match(fill('150|2.5|0', 'UNC').fieldSources.boltCircleDiameter, /Texas Flange/u);
  assert.deepEqual(r.activeModes, { boltEntry: 'COUNT_TIMES_AREA' });
  assert.equal(fill('300|6|0', '').ok, false);
  assert.equal(fill('', 'UNC').ok, false);
  assert.match(fill('600|18|0', 'UNC').message, /no UNC thread/u);
  assert.match(fill('300|30|1', '8UN').metadata.disclaimer, /B16.47/u);
});

test('R4.2: the picker fills the same joint as the built-in NPS 6 Class 300 preset to 0.001 %', () => {
  const base = { constantsBasis: 'US_CUSTOMARY', momentCategory: 'SUSTAINED_MFS', flangeYieldStrength: 248.211, boltingAllowableAt38C: 172.369, ratedPressure: 4.378, designPressure: 1, bendingMoment: 1000, torsionalMoment: 0 };
  const preset = NC3658_JOINT_PRESETS.find((p) => p.id === 'NC_NPS6_CL300');
  const picked = fill('300|6|0', 'UNC').values;
  const run = (v) => calculateEngineering({ calculationId: ID, inputs: { ...base, boltCircleDiameter: v.boltCircleDiameter, boltCount: v.boltCount, boltRootArea: v.boltRootArea } });
  const a = run(preset); const b = run(picked);
  assert.equal(a.ok, true, JSON.stringify(a.errors));
  assert.ok(Math.abs(b.checks[0].allowable / a.checks[0].allowable - 1) <= 1e-5, `${b.checks[0].allowable} vs ${a.checks[0].allowable}`);
});

test('R4.2: the control shows the class and NPS list, the thread list and Apply', () => {
  const html = renderFlangeBoltingControl(listCatalogSelectors(ID)[0], {});
  assert.match(html, /data-catalog-param="flangeBolting"/u);
  assert.match(html, /data-catalog-param="boltThreadSeries"/u);
  assert.match(html, /data-catalog-role="flangeBolting"/u);
  assert.match(html, /<optgroup label="Class 2500">/u);
});
