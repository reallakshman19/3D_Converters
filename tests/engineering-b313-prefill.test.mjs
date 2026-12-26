import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEngineering,
  getEngineeringCalculationDefinition,
  listCatalogSelectors,
  resolveCatalogPrefill,
  unsourcedPrefillKeys,
} from '../converters/engineering-calculations/index.js';
import { renderPrefillBar } from '../tabs/engineering-console-datasheet-bar.js';

const THK = 'PIPE.B313.THICKNESS';
const MAT = 'PIPE.B313.MATERIAL_DESIGN';
const ALLOWANCES = { corrosionAllowance: 0, mechanicalAllowance: 0, erosionAllowance: 0, otherAllowance: 0 };

test('R4.2: both B31.3 calcs offer a pipe size and a material picker; the thickness calc also offers the 2022 S table', () => {
  assert.deepEqual(listCatalogSelectors(THK).map((s) => s.key), ['pipingClass', 'shellPipe', 'b313Material', 'b313Stress2022']);
  assert.deepEqual(listCatalogSelectors(MAT).map((s) => s.key), ['pipingClass', 'shellPipe', 'b313Material']);
});

test('R4.2: every listed material, route and temperature fills S, E, W and Y with a source (thickness)', () => {
  const sel = listCatalogSelectors(THK).find((s) => s.key === 'b313Material');
  let count = 0;
  for (const mat of sel.materials) {
    for (const route of mat.manufacturingRoutes) {
      for (const temperatureC of mat.temperaturesC) {
        const r = resolveCatalogPrefill(THK, { materialId: mat.materialId, manufacturingRoute: route, temperatureC });
        assert.equal(r.ok, true, `${mat.materialId} ${route} ${temperatureC}`);
        assert.deepEqual(Object.keys(r.values).sort(), ['allowableStress', 'coefficientY', 'qualityFactorE', 'weldStrengthReductionW']);
        assert.deepEqual(unsourcedPrefillKeys(r), []);
        count += 1;
      }
    }
  }
  assert.ok(count > 10, `${count} picks`);
});

test('R4.2: a pipe size fills OD, the provided wall and the named under-tolerance; pressure and allowances stay blank', () => {
  const r = resolveCatalogPrefill(THK, { nps: '6', schedule: '40' });
  assert.equal(r.ok, true);
  assert.equal(r.values.outsideDiameter, 168.275, 'exact OD: 6.625 in x 25.4');
  assert.equal(r.values.providedNominalThickness, 7.112);
  assert.deepEqual(r.values.negativeMillTolerance, { basis: 'percent', value: 12.5 });
  assert.match(r.fieldSources.negativeMillTolerance, /12\.5 %/u);
  for (const k of ['designPressure', ...Object.keys(ALLOWANCES)]) assert.equal(k in r.values, false, k);
  assert.deepEqual(unsourcedPrefillKeys(r), []);
});

test('R4.2: the prefilled thickness inputs give the hand value t = PD / 2(SEW + PY)', () => {
  const size = resolveCatalogPrefill(THK, { nps: '6', schedule: '40' });
  const mat = resolveCatalogPrefill(THK, { materialId: 'CS-A106-B', manufacturingRoute: 'SEAMLESS', temperatureC: 20 });
  const inputs = { ...size.values, ...mat.values, ...ALLOWANCES, designPressure: 5 };
  delete inputs.providedNominalThickness;
  const out = calculateEngineering({ calculationId: THK, inputs, inputUnits: { ...size.inputUnits, ...mat.inputUnits, designPressure: 'MPa' } });
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  const hand = (5 * 168.275) / (2 * (137.8951 * 1 * 1 + 5 * 0.4));
  assert.ok(Math.abs(out.outputs.pressureDesignThicknessMm - hand) < 1e-6, `${out.outputs.pressureDesignThicknessMm} vs ${hand}`);
});

test('R4.2: material design gets material id, route and temperature, not factors, and runs end to end', () => {
  const mat = resolveCatalogPrefill(MAT, { materialId: 'CS-A106-B', manufacturingRoute: 'SEAMLESS', temperatureC: 120 });
  assert.deepEqual(mat.values, { materialId: 'CS-A106-B', manufacturingRoute: 'SEAMLESS', designTemperature: 120 });
  const size = resolveCatalogPrefill(MAT, { nps: '6', schedule: '40' });
  assert.equal(size.values.nps, 6);
  const inputs = { ...size.values, ...mat.values, ...ALLOWANCES, designPressure: 5 };
  const inputUnits = { ...size.inputUnits, ...mat.inputUnits, designPressure: 'MPa' };
  // The material master holds screening-level factors only, so strict mode refuses and screening runs.
  const strict = calculateEngineering({ calculationId: MAT, inputs, inputUnits });
  assert.equal(strict.errors?.[0]?.code, 'B313_FACTOR_DATA_INCOMPLETE');
  const out = calculateEngineering({ calculationId: MAT, inputs, inputUnits, options: { qualificationMode: 'screening' } });
  assert.equal(out.ok, true, JSON.stringify(out.errors));
  const hand = (5 * 168.275) / (2 * (137.8951 + 5 * 0.4));
  assert.ok(Math.abs(out.outputs.requiredNominalThicknessMm - hand / (1 - 0.125)) < 1e-5, `${out.outputs.requiredNominalThicknessMm}`);
});

test('R4.2: an unknown size or a temperature outside the master is refused, not guessed', () => {
  assert.equal(resolveCatalogPrefill(THK, { nps: '7', schedule: '40' }).ok, false);
  assert.equal(resolveCatalogPrefill(THK, { materialId: 'CS-A106-B', temperatureC: 100 }).ok, false);
  assert.equal(resolveCatalogPrefill(THK, {}).ok, false);
});

test('R4.2: the single-pipe picker hides the header/branch choice; branch reinforcement keeps it', () => {
  const thkBar = renderPrefillBar(getEngineeringCalculationDefinition(THK), {});
  assert.doesNotMatch(thkBar, /data-catalog-param="role"/u);
  assert.match(thkBar, /data-catalog-param="materialId"/u);
  const brBar = renderPrefillBar(getEngineeringCalculationDefinition('PIPE.BRANCH.REINFORCEMENT'), {});
  assert.match(brBar, /data-catalog-param="role"/u);
});
