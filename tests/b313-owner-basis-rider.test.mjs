// R10.18 (owner, 27 Dec 2026: "its ok use it, add rider"): the built-in S, E, W, Y table stays in use and
// shows a rider wherever it supplies values. No value or calculation changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { B313_MATERIAL_FACTOR_MASTER, resolveB313DesignFactors } from '../converters/b313-material-factors/index.js';
import {
  B313_OWNER_SEWY_BASIS_ID,
  B313_OWNER_SEWY_REFERENCE_TOKEN,
  B313_OWNER_SEWY_RIDER,
  B313_OWNER_SEWY_RIDER_SHORT,
  usesOwnerSewyBasis,
} from '../converters/b313-material-factors/owner-basis-rider.js';
import { resolveB313Prefill } from '../converters/engineering-calculations/catalog/b313-prefill.js';
import { calculateEngineering } from '../converters/engineering-calculations/index.js';
import { plainLimitNote } from '../tabs/engineering-console-plain-labels.js';
import { suggestPreviewB313FallbackBasis } from '../converters/xml-cii2019-core/b313-preview-fallback-seed.js';

const basisFor = (materialId, temperatureC) => resolveB313DesignFactors({ materialId, designTemperature: temperatureC, temperatureUnit: 'C', manufacturingRoute: 'SEAMLESS', qualificationMode: 'screening' });

test('the rider names the owner basis the master itself records', () => {
  const basis = B313_MATERIAL_FACTOR_MASTER.screeningBases[B313_OWNER_SEWY_BASIS_ID];
  assert.ok(basis, 'screening basis is in the master');
  assert.match(basis.editionBasis, /2016\/2018/u);
  assert.match(basis.editionBasis, /not independently verified against project edition 2024/u);
  assert.match(B313_OWNER_SEWY_RIDER, /2016\/2018 basis/u);
  assert.match(B313_OWNER_SEWY_RIDER, /not been checked against B31\.3-2024/u);
  assert.match(B313_OWNER_SEWY_RIDER_SHORT, /not checked against B31\.3-2024/u);
});

test('only factors from the owner table use the basis; the A106 B 0 °C benchmark does not', () => {
  for (const t of [20, 80, 120, 300, 420]) {
    assert.equal(usesOwnerSewyBasis(basisFor('CS-A106-B', t).factorSources), true, `${t} °C`);
  }
  const benchmark = basisFor('CS-A106-B', 0);
  assert.equal(benchmark.ok, true);
  assert.equal(usesOwnerSewyBasis(benchmark.factorSources), false);
});

test('thickness pick: values unchanged, rider in the field source and the prefill notice', () => {
  const hit = resolveB313Prefill('PIPE.B313.THICKNESS', { materialId: 'SS-A312-TP316', temperatureC: 300 });
  assert.equal(hit.ok, true);
  assert.equal(hit.values.allowableStress, Number((17.3 * 6.894757293168361).toFixed(4)));
  assert.equal(hit.values.qualityFactorE, 1);
  assert.equal(hit.values.weldStrengthReductionW, 1);
  assert.equal(hit.values.coefficientY, 0.4);
  for (const key of ['allowableStress', 'qualityFactorE', 'weldStrengthReductionW', 'coefficientY']) {
    assert.match(hit.fieldSources[key], /2016\/2018 basis, not checked against B31\.3-2024/u, key);
    assert.doesNotMatch(hit.fieldSources[key], /Table A-1 and 302\.3/u, key);
  }
  assert.ok(hit.metadata.disclaimer.endsWith(B313_OWNER_SEWY_RIDER));
});

test('thickness pick at the A106 B 0 °C benchmark and the 2022 S pick get no rider', () => {
  const bench = resolveB313Prefill('PIPE.B313.THICKNESS', { materialId: 'CS-A106-B', temperatureC: 0 });
  assert.equal(bench.ok, true);
  assert.doesNotMatch(bench.metadata.disclaimer, /Rider/u);
  assert.match(bench.fieldSources.allowableStress, /Table A-1 and 302\.3/u);
  const s2022 = resolveB313Prefill('PIPE.B313.THICKNESS', { stressMaterialId: 'CS-A106-B', stressTemperatureC: 40 });
  assert.equal(s2022.ok, true, s2022.message);
  assert.doesNotMatch(`${s2022.metadata.disclaimer} ${JSON.stringify(s2022.fieldSources)}`, /Rider|2016\/2018/u);
});

test('material design result carries the rider as a warning, outputs unchanged', () => {
  const inputs = { materialId: 'CS-A106-B', manufacturingRoute: 'SEAMLESS', designTemperature: 120, designPressure: 5, outsideDiameter: 273.05, corrosionAllowance: 3, mechanicalAllowance: 0, erosionAllowance: 0, otherAllowance: 0, negativeMillTolerance: { basis: 'percent', value: 12.5 }, selectPipeWall: false };
  const result = calculateEngineering({ calculationId: 'PIPE.B313.MATERIAL_DESIGN', inputs, options: { qualificationMode: 'screening' } });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.equal(result.outputs.allowableStressMPa, 20 * 6.894757293168361);
  const warning = result.warnings.find((w) => w.code === 'B313_OWNER_2016_2018_BASIS');
  assert.ok(warning, 'rider warning present');
  assert.equal(warning.message, B313_OWNER_SEWY_RIDER);
});

test('page note above both B31.3 calcs states the rider', () => {
  for (const id of ['PIPE.B313.THICKNESS', 'PIPE.B313.MATERIAL_DESIGN']) {
    const note = plainLimitNote({ id });
    assert.ok(note.includes(B313_OWNER_SEWY_RIDER), id);
    assert.doesNotMatch(note, /confirm them before use/u, id);
  }
});

test('XML to CII preview fallback seed from the owner table carries the rider and its reference token', () => {
  const seed = suggestPreviewB313FallbackBasis({ materialIdentity: { materialId: 'SS-A312-TP304' }, designTemperatureC: 100, manufacturingRoute: 'SEAMLESS' });
  assert.equal(seed.ok, true, seed.message);
  assert.equal(seed.seedTemperatureC, 120);
  assert.equal(seed.rider, B313_OWNER_SEWY_RIDER);
  assert.ok(seed.sourceReference.includes(B313_OWNER_SEWY_REFERENCE_TOKEN));
  assert.equal(seed.factorSources.S.basisId, B313_OWNER_SEWY_BASIS_ID);
  assert.equal(seed.allowableStress, 20 * 6.894757293168361);
});

test('B31.3 Material Factors tab shows the rider banner and marks the owner rows', async () => {
  const clicks = [];
  const stub = { addEventListener: (type, fn) => clicks.push(fn), dataset: { view: 'factor-S' } };
  globalThis.document = { querySelector: () => ({}), createElement: () => ({}), head: { appendChild() {} } };
  globalThis.localStorage = { getItem: () => null, setItem() {} };
  const container = { innerHTML: '', querySelectorAll: (sel) => (sel === '[data-view]' ? [stub] : []), querySelector: () => null };
  const { renderB313MaterialFactorsTab } = await import('../tabs/b313-material-factors-tab.js');
  renderB313MaterialFactorsTab(container, {});
  assert.ok(container.innerHTML.includes('data-b313-owner-rider'), 'banner on the coverage view');
  assert.ok(container.innerHTML.includes('not been checked against B31.3-2024'));
  clicks[0]();
  const rows = container.innerHTML.split('data-b313-owner-row-rider').length - 1;
  const ownerS = B313_MATERIAL_FACTOR_MASTER.factors.S.records.filter((r) => r.basisId === B313_OWNER_SEWY_BASIS_ID).length;
  assert.equal(rows, ownerS, 'every owner S row is marked, and no other row');
  assert.ok(container.innerHTML.includes('edition 2024 label on the factor lists is the project edition'));
});
