import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  FLANGE_UG44_ENGINEERING_CALCULATION_ID,
  calculateEngineering,
} from '../converters/engineering-calculations/index.js';
import { ug44AcceptanceEquation } from '../converters/engineering-calculations/flange/ug44.js';
import { resolveUg44FaceLoads } from '../converters/engineering-calculations/flange/ug44-face-loads.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/flange-ug44-workbook-rows.json', import.meta.url), 'utf8'));
const WORKBOOK_PI = fixture.source.workbookPi;
const UNITS = Object.freeze({
  ratedPressure: 'kPa',
  designPressure: 'kPa',
  gasketReactionDiameter: 'm',
  bendingMoment: 'kN*m',
  openingAxialForce: 'kN',
  forceX: 'kN',
  forceY: 'kN',
  forceZ: 'kN',
  momentX: 'kN*m',
  momentY: 'kN*m',
  momentZ: 'kN*m',
});

function rel(actual, expected) {
  return Math.abs(actual - expected) / Math.max(Math.abs(expected), 1e-300);
}

function label(row) {
  return `${row.sheet} row ${row.row} NPS ${row.nps}`;
}

function runResolved(row) {
  return calculateEngineering({
    calculationId: FLANGE_UG44_ENGINEERING_CALCULATION_ID,
    inputs: {
      ratedPressure: row.prKPa,
      designPressure: row.pdKPa,
      gasketReactionDiameter: row.gM,
      momentFactor: row.fm,
      bendingMoment: row.meResolvedKNm,
      openingAxialForce: row.feKN,
    },
    inputUnits: UNITS,
  });
}

test('fixture holds all 84 Rev.3 workbook rows across Class 150, 300, 600 and 900', () => {
  assert.equal(fixture.rows.length, 84);
  assert.deepEqual([...new Set(fixture.rows.map((row) => row.pressureClass))], [150, 300, 600, 900]);
  assert.equal(fixture.rows.filter((row) => row.manualRow).length, 2);
});

test('Rev.3 workbook LHS (16 ME + 4 FE G) is reproduced exactly for all 84 rows', () => {
  for (const row of fixture.rows) {
    const equation = ug44AcceptanceEquation({
      ratedPressurePa: row.prKPa * 1e3,
      designPressurePa: row.pdKPa * 1e3,
      gasketReactionDiameterM: row.gM,
      momentFactor: row.fm,
      bendingMomentNm: row.meResolvedKNm * 1e3,
      openingAxialForceN: row.feKN * 1e3,
    });
    assert.ok(rel(equation.leftNm / 1e3, row.workbookLhsKNm) < 1e-12, label(row));
  }
});

test('Rev.3 workbook RHS is reproduced exactly once the workbook pi = 3.14 is applied (exact pi is 0.05% higher)', () => {
  for (const row of fixture.rows) {
    const equation = ug44AcceptanceEquation({
      ratedPressurePa: row.prKPa * 1e3,
      designPressurePa: row.pdKPa * 1e3,
      gasketReactionDiameterM: row.gM,
      momentFactor: row.fm,
      bendingMomentNm: row.meResolvedKNm * 1e3,
      openingAxialForceN: row.feKN * 1e3,
    });
    const rhsWithWorkbookPi = equation.rightNm / 1e3 * (WORKBOOK_PI / Math.PI);
    assert.ok(rel(rhsWithWorkbookPi, row.workbookRhsKNm) < 1e-12, label(row));
    assert.ok(Math.abs(equation.rightNm / 1e3 / row.workbookRhsKNm - Math.PI / WORKBOOK_PI) < 1e-12, label(row));
  }
});

test('registry entry gives the workbook OK / ERROR verdict for all 84 rows', () => {
  let ok = 0;
  let error = 0;
  for (const row of fixture.rows) {
    const result = runResolved(row);
    assert.equal(result.ok, true, label(row));
    const expectedPass = row.workbookWarning === 'OK';
    assert.equal(result.outputs.equationSatisfied, expectedPass, label(row));
    assert.equal(result.checks[0].authority, 'BENCHMARK_ONLY');
    assert.equal(result.assessment.codeCompliance, false);
    if (expectedPass) ok += 1; else error += 1;
  }
  assert.equal(ok, 66);
  assert.equal(error, 18);
});

test('component entry reproduces the workbook resolved moment sqrt(ME^2 + ME^2) and gives the same result', () => {
  for (const row of fixture.rows.filter((item) => !item.manualRow)) {
    const components = calculateEngineering({
      calculationId: FLANGE_UG44_ENGINEERING_CALCULATION_ID,
      inputs: {
        ratedPressure: row.prKPa,
        designPressure: row.pdKPa,
        gasketReactionDiameter: row.gM,
        momentFactor: row.fm,
        flangeAxis: '+Z',
        forceX: 0,
        forceY: 0,
        forceZ: row.feKN,
        momentX: row.meComponentKNm,
        momentY: row.meComponentKNm,
        momentZ: 0,
      },
      inputUnits: UNITS,
    });
    const resolved = runResolved(row);
    assert.equal(components.ok, true, label(row));
    assert.equal(components.outputs.loadEntry, 'COMPONENTS');
    assert.ok(rel(components.outputs.bendingMomentUsed / 1e3, row.meResolvedKNm) < 1e-12, label(row));
    assert.ok(rel(components.outputs.openingAxialForceUsed / 1e3, row.feKN) < 1e-12, label(row));
    assert.ok(rel(components.outputs.maximumPressure, resolved.outputs.maximumPressure) < 1e-9, label(row));
    assert.equal(components.outputs.equationSatisfied, resolved.outputs.equationSatisfied, label(row));
  }
});

test('workbook gasket reaction diameter is the mean of gasket ID and OD for every row that lists them', () => {
  for (const row of fixture.rows.filter((item) => item.gasketIdMm !== null)) {
    assert.ok(Math.abs((row.gasketIdMm + row.gasketOdMm) / 2 / 1000 - row.gM) < 1e-12, label(row));
  }
});

test('moment-factor hint text matches the workbook FM table', () => {
  const band = (cls, nps) => {
    if (cls === 150) return nps <= 24 ? 1.2 : 0.6;
    if (cls === 300 || cls === 600) return nps <= 24 ? 0.5 : 0.1;
    if (nps <= 12) return 0.5;
    return nps <= 24 ? 0.3 : 0.1;
  };
  for (const row of fixture.rows.filter((item) => !item.manualRow)) {
    assert.equal(row.fm, band(row.pressureClass, row.nps), label(row));
  }
});

const PV_ELITE_C101 = Object.freeze({
  prKPa: 3712.053,
  pdKPa: 420.361,
  nozzles: [
    { id: 'B', gMm: 77.9, fm: 0.5, meNm: 460, feN: 900, lhsNm: 7634.4, rhsNm: 7647.9, pmaxKPa: 429.409 },
    { id: 'A', gMm: 988.6, fm: 0.1, meNm: 90188, feN: 25927, lhsNm: 1545574.4, rhsNm: 11122000, pmaxKPa: 3574.263 },
    { id: 'D', gMm: 138.176, fm: 0.5, meNm: 2546, feN: 3300, lhsNm: 42554.0, rhsNm: 42680, pmaxKPa: 435.584 },
    { id: 'F', gMm: 196.088, fm: 0.5, meNm: 7354, feN: 5500, lhsNm: 121978.2, rhsNm: 121980, pmaxKPa: 420.361 },
    { id: 'H', gMm: 248.539, fm: 0.5, meNm: 11314, feN: 6000, lhsNm: 186986.6, rhsNm: 248380, pmaxKPa: 1692.713 },
    { id: 'K', gMm: 357.251, fm: 0.5, meNm: 33517, feN: 15000, lhsNm: 557713.1, rhsNm: 737650, pmaxKPa: 1676.048 },
  ],
});

test('PV Elite C101 displayed rows: LHS within 0.1%, RHS within 0.05%, Pmax within 1.5% of the rounded display', () => {
  for (const nozzle of PV_ELITE_C101.nozzles) {
    const result = calculateEngineering({
      calculationId: FLANGE_UG44_ENGINEERING_CALCULATION_ID,
      inputs: {
        ratedPressure: PV_ELITE_C101.prKPa,
        designPressure: PV_ELITE_C101.pdKPa,
        gasketReactionDiameter: nozzle.gMm,
        momentFactor: nozzle.fm,
        bendingMoment: nozzle.meNm,
        openingAxialForce: nozzle.feN,
      },
      inputUnits: { ratedPressure: 'kPa', designPressure: 'kPa', gasketReactionDiameter: 'mm', bendingMoment: 'N*m', openingAxialForce: 'N' },
    });
    const equation = ug44AcceptanceEquation({
      ratedPressurePa: PV_ELITE_C101.prKPa * 1e3,
      designPressurePa: PV_ELITE_C101.pdKPa * 1e3,
      gasketReactionDiameterM: nozzle.gMm / 1e3,
      momentFactor: nozzle.fm,
      bendingMomentNm: nozzle.meNm,
      openingAxialForceN: nozzle.feN,
    });
    assert.equal(result.ok, true, nozzle.id);
    assert.ok(rel(equation.leftNm, nozzle.lhsNm) < 1e-3, `${nozzle.id} LHS`);
    assert.ok(rel(equation.rightNm, nozzle.rhsNm) < 5e-4, `${nozzle.id} RHS`);
    assert.ok(rel(result.outputs.maximumPressure / 1e3, nozzle.pmaxKPa) < 0.015, `${nozzle.id} Pmax`);
  }
});

test('workbook G and FM agree with PV Elite C101 for the Class 300 nozzle sizes it shares', () => {
  const shared = [[2, 'B'], [4, 'D'], [6, 'F'], [8, 'H'], [12, 'K']];
  for (const [nps, id] of shared) {
    const row = fixture.rows.find((item) => item.pressureClass === 300 && item.nps === nps);
    const nozzle = PV_ELITE_C101.nozzles.find((item) => item.id === id);
    assert.ok(Math.abs(row.gM * 1000 - nozzle.gMm) <= 0.05, `NPS ${nps} G`);
    assert.equal(row.fm, nozzle.fm, `NPS ${nps} FM`);
  }
});

test('face-load resolution keeps only opening axial force and drops torsion from ME', () => {
  const opening = resolveUg44FaceLoads({ forceN: [3, -500, 4], momentNm: [6, 99, 8], flangeAxis: '-Y' });
  assert.equal(opening.openingAxialForceN, 500);
  assert.equal(opening.bendingMomentNm, 10);
  assert.equal(opening.torsionalMomentNm, 99);
  assert.equal(opening.transverseShearN, 5);
  const closing = resolveUg44FaceLoads({ forceN: [0, 0, -100], momentNm: [0, 0, 0], flangeAxis: '+Z' });
  assert.equal(closing.openingAxialForceN, 0);
  assert.equal(closing.signedAxialForceN, -100);
  assert.throws(() => resolveUg44FaceLoads({ forceN: [0, 0, 0], momentNm: [0, 0, 0], flangeAxis: 'Z' }), /flangeAxis/);
});

function baseInputs(extra) {
  return { ratedPressure: 4_660_000, designPressure: 685_000, gasketReactionDiameter: 0.1961, momentFactor: 0.5, ...extra };
}

test('load entry fails closed when both sets, a partial set or no loads are given', () => {
  const both = calculateEngineering({
    calculationId: FLANGE_UG44_ENGINEERING_CALCULATION_ID,
    inputs: baseInputs({ bendingMoment: 1, openingAxialForce: 1, flangeAxis: '+Z' }),
  });
  assert.equal(both.ok, false);
  assert.ok(both.errors.some((error) => error.code === 'INPUT_INVALID'));

  const partial = calculateEngineering({
    calculationId: FLANGE_UG44_ENGINEERING_CALCULATION_ID,
    inputs: baseInputs({ flangeAxis: '+Z', forceZ: 1000 }),
  });
  assert.equal(partial.ok, false);
  assert.equal(partial.errors.filter((error) => error.code === 'INPUT_REQUIRED').length, 5);

  const resolvedHalf = calculateEngineering({
    calculationId: FLANGE_UG44_ENGINEERING_CALCULATION_ID,
    inputs: baseInputs({ bendingMoment: 1000 }),
  });
  assert.equal(resolvedHalf.ok, false);
  assert.ok(resolvedHalf.errors.some((error) => error.field === 'openingAxialForce'));

  const none = calculateEngineering({ calculationId: FLANGE_UG44_ENGINEERING_CALCULATION_ID, inputs: baseInputs({}) });
  assert.equal(none.ok, false);
  assert.ok(none.errors.some((error) => error.code === 'INPUT_REQUIRED'));
});

test('moment factor, rating and G have no defaults', () => {
  const result = calculateEngineering({
    calculationId: FLANGE_UG44_ENGINEERING_CALCULATION_ID,
    inputs: { designPressure: 685_000, bendingMoment: 1, openingAxialForce: 1 },
  });
  assert.equal(result.ok, false);
  const missing = result.errors.filter((error) => error.code === 'INPUT_REQUIRED').map((error) => error.field).sort();
  assert.deepEqual(missing, ['gasketReactionDiameter', 'momentFactor', 'ratedPressure']);
});

test('docs mirror of the changed UG-44(b) files is byte-identical', () => {
  for (const path of [
    'converters/engineering-calculations/adapters/flange-ug44.js',
    'converters/engineering-calculations/flange/ug44-face-loads.js',
  ]) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
    const mirror = readFileSync(new URL(`../docs/${path}`, import.meta.url), 'utf8');
    assert.equal(mirror, source, path);
  }
});
