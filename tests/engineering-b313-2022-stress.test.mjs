import test from 'node:test';
import assert from 'node:assert/strict';
import {
  B313_2022_ALLOWABLE_STRESS,
  lookupB3132022AllowableStress,
  listB3132022StressMaterials,
} from '../converters/b313-material-factors/b313-2022-allowable-stress.js';
import {
  calculateEngineering,
  listCatalogSelectors,
  resolveCatalogPrefill,
  unsourcedPrefillKeys,
} from '../converters/engineering-calculations/index.js';
import { renderPrefillBar } from '../tabs/engineering-console-datasheet-bar.js';

const THK = 'PIPE.B313.THICKNESS';

// Spot values read from ASME B31.3-2022 Table A-1M and checked against the page image.
const CHECKED = [
  ['CS-A106-B', 40, 138], ['CS-A106-B', 250, 132], ['CS-A106-B', 400, 95.1], ['CS-A106-B', 575, 9.4],
  ['LTCS-A333-6', 40, 138], ['LTCS-A333-6', 300, 126], ['LTCS-A333-6', 425, 79.5],
  ['SS-A312-TP304', 40, 138], ['SS-A312-TP304', 175, 134], ['SS-A312-TP304', 500, 99.1], ['SS-A312-TP304', 800, 11.2],
  ['SS-A312-TP316', 40, 138], ['SS-A312-TP316', 200, 134], ['SS-A312-TP316', 575, 97.8], ['SS-A312-TP316', 800, 10.4],
  ['DSS-A790-S31803', 40, 207], ['DSS-A790-S31803', 125, 204], ['DSS-A790-S31803', 300, 186],
  ['SDSS-A790-S32760', 40, 250], ['SDSS-A790-S32760', 100, 248], ['SDSS-A790-S32760', 300, 233],
];

test('B31.3-2022 S: the six picker materials and their checked values', () => {
  assert.deepEqual(B313_2022_ALLOWABLE_STRESS.map((m) => m.materialId),
    ['CS-A106-B', 'LTCS-A333-6', 'SS-A312-TP304', 'SS-A312-TP316', 'DSS-A790-S31803', 'SDSS-A790-S32760']);
  for (const [id, t, s] of CHECKED) {
    const hit = lookupB3132022AllowableStress(id, t);
    assert.equal(hit.ok, true, `${id} ${t}`);
    assert.equal(hit.allowableStressMPa, s, `${id} ${t}`);
    assert.match(hit.source, /B31\.3-2022 Table A-1M/u);
  }
});

test('B31.3-2022 S: columns rise in temperature, S never rises, nothing above the maximum use temperature', () => {
  for (const m of B313_2022_ALLOWABLE_STRESS) {
    const temps = m.columns.map((c) => c.temperatureC);
    assert.equal(temps[0], 40, m.materialId);
    for (let i = 1; i < m.columns.length; i += 1) {
      assert.ok(temps[i] > temps[i - 1], `${m.materialId} order`);
      assert.ok(m.columns[i].sMPa <= m.columns[i - 1].sMPa, `${m.materialId} at ${temps[i]}`);
    }
    assert.ok(temps.at(-1) <= m.maxTemperatureC, m.materialId);
    assert.equal(lookupB3132022AllowableStress(m.materialId, temps.at(-1) + 25).ok, false);
  }
  assert.equal(lookupB3132022AllowableStress('DSS-A790-S31803', 325).code, 'B313_2022_ABOVE_MAX_TEMPERATURE');
  assert.equal(lookupB3132022AllowableStress('CS-A106-B', 600).code, 'B313_2022_ABOVE_MAX_TEMPERATURE');
});

test('B31.3-2022 S: column basis follows the print (italic tensile, normal yield, bold creep)', () => {
  const basis = (id, t) => lookupB3132022AllowableStress(id, t).basis;
  assert.equal(basis('SS-A312-TP304', 40), 'set by yield strength');
  assert.equal(basis('SS-A312-TP316', 40), 'set by yield strength');
  assert.equal(basis('SS-A312-TP316', 175), 'set by yield strength');
  assert.equal(basis('SS-A312-TP304', 575), 'time-dependent (creep range)');
  assert.equal(basis('CS-A106-B', 40), 'set by tensile strength');
  assert.equal(basis('CS-A106-B', 250), 'set by yield strength');
  assert.equal(basis('LTCS-A333-6', 375), 'time-dependent (creep range)');
  assert.equal(basis('DSS-A790-S31803', 300), 'set by tensile strength');
  assert.equal(basis('SDSS-A790-S32760', 40), 'set by tensile strength');
  for (const id of ['SS-A312-TP304', 'SS-A312-TP316']) assert.match(lookupB3132022AllowableStress(id, 40).notes[0], /final heat treatment/u);
});

test('B31.3-2022 S: a temperature between printed columns is refused, not interpolated', () => {
  const r = lookupB3132022AllowableStress('CS-A106-B', 80);
  assert.equal(r.ok, false);
  assert.equal(r.code, 'B313_2022_NOT_A_PRINTED_COLUMN');
  assert.equal(lookupB3132022AllowableStress('UNKNOWN', 40).code, 'B313_2022_MATERIAL_NOT_IN_TABLE');
});

test('B31.3-2022 S: the thickness calc picker fills S only, with its source; E, W and Y stay untouched', () => {
  const sel = listCatalogSelectors(THK).find((s) => s.key === 'b313Stress2022');
  assert.deepEqual(sel.stressMaterials, listB3132022StressMaterials());
  const r = resolveCatalogPrefill(THK, { stressMaterialId: 'SS-A312-TP316', stressTemperatureC: '200' });
  assert.equal(r.ok, true, r.message);
  assert.deepEqual(r.values, { allowableStress: 134 });
  assert.deepEqual(r.inputUnits, { allowableStress: 'MPa' });
  assert.deepEqual(unsourcedPrefillKeys(r), []);
  assert.match(r.metadata.source, /E, W and Y not filled/u);
  assert.match(r.metadata.disclaimer, /Table A-1M/u);
  assert.equal(resolveCatalogPrefill(THK, { stressMaterialId: 'SS-A312-TP316', stressTemperatureC: '210' }).ok, false);
  assert.equal(resolveCatalogPrefill('PIPE.B313.MATERIAL_DESIGN', { stressMaterialId: 'SS-A312-TP316', stressTemperatureC: '200' }).ok, false);
});

test('B31.3-2022 S: a prefilled S runs the thickness calc with E, W and Y typed by the user', () => {
  const size = resolveCatalogPrefill(THK, { nps: '6', schedule: '40' });
  const stress = resolveCatalogPrefill(THK, { stressMaterialId: 'CS-A106-B', stressTemperatureC: '250' });
  const inputs = { ...size.values, ...stress.values, qualityFactorE: 1, weldStrengthReductionW: 1, coefficientY: 0.4,
    corrosionAllowance: 0, mechanicalAllowance: 0, erosionAllowance: 0, otherAllowance: 0, designPressure: 5 };
  delete inputs.providedNominalThickness;
  const out = calculateEngineering({ calculationId: THK, inputs, inputUnits: { ...size.inputUnits, ...stress.inputUnits, designPressure: 'MPa' } });
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  const hand = (5 * 168.275) / (2 * (132 + 5 * 0.4));
  assert.ok(Math.abs(out.outputs.pressureDesignThicknessMm - hand) < 1e-6);
});

test('B31.3-2022 S: the page shows the material list and only the printed columns', () => {
  const html = renderPrefillBar({ id: THK }, { catalogSelections: { b313Stress2022: { stressMaterialId: 'DSS-A790-S31803' } } });
  assert.match(html, /data-catalog-group="b313Stress2022"/u);
  assert.match(html, /ASTM A790 S31803 \(up to 316 °C\)/u);
  assert.match(html, /Min\. to 40 °C/u);
  assert.match(html, /<option value="300"/u);
  assert.doesNotMatch(html, /data-catalog-group="b313Stress2022"[\s\S]*<option value="325"/u);
});
