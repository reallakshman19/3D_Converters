import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  PIPE_EXTERNAL_PRESSURE_ENGINEERING_CALCULATION_ID,
  calculateEngineering,
  getEngineeringCalculationDefinition,
  listEngineeringCalculations,
} from '../converters/engineering-calculations/index.js';
import { ug28FactorAEquation } from '../converters/engineering-calculations/pipe/external-pressure-ug28.js';
import { bridgedVonMisesFactorA, vonMisesFactorA, windenburgTrillingFactorA } from '../converters/engineering-calculations/pipe/external-pressure-factor-a.js';
import { annex3dFactorB, annex3dStressStrain } from '../converters/engineering-calculations/pipe/external-pressure-material-curve.js';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/external-pressure-ug28-cases.json', import.meta.url), 'utf8'));
const ID = PIPE_EXTERNAL_PRESSURE_ENGINEERING_CALCULATION_ID;
const PSI = 0.0068947572931683625;
const byId = Object.fromEntries(fixture.workbookCases.map((item) => [item.id, item]));

function run(inputs) {
  return calculateEngineering({ calculationId: ID, inputs });
}

function close(actual, expected, tolerance, label) {
  assert(Math.abs(actual / expected - 1) <= tolerance, `${label}: ${actual} vs ${expected} (tolerance ${tolerance})`);
}

function workbookInputs(item) {
  // The workbook B is in psi; its Do/t >= 10 branch converts with 14.5 psi/bar, so feed B on that basis to compare like with like.
  const ratio = item.expected.Do_t >= 10 && item.inputs.factorB ? 14.5038 / 14.5 : 1;
  return { ...item.inputs, ...(item.inputs.factorB ? { factorB: item.inputs.factorB * ratio } : {}) };
}

test('external pressure is a registered benchmark-only PIPE calculation with no defaults and no longer blocked', () => {
  const definition = getEngineeringCalculationDefinition(ID);
  assert.equal(definition?.family, 'PIPE');
  assert.equal(definition.authority.calculationState, 'BENCHMARK_ONLY');
  assert.equal(definition.authority.codeCompliance, false);
  assert.ok(listEngineeringCalculations({ availableOnly: true }).some((item) => item.id === ID));
  for (const field of definition.inputs) assert.equal(field.engineeringDefault, undefined, `${field.key} must not be defaulted`);
});

test(`all ${fixture.workbookCases.length} workbook columns and recalculated variants reproduce Pa, Do/t, L/Do and t`, () => {
  assert.equal(fixture.workbookCases.length, 18);
  for (const item of fixture.workbookCases) {
    const result = run(workbookInputs(item));
    assert.equal(result.ok, true, `${item.id}: ${JSON.stringify(result.errors)}`);
    const out = result.outputs;
    close(out.allowableExternalPressure * 10, item.expected.Pa_bar, 1e-5, `${item.id} Pa`);
    close(out.diameterRatio, item.expected.Do_t, 1e-12, `${item.id} Do/t`);
    close(out.lengthRatio, item.expected.L_Do, 1e-12, `${item.id} L/Do`);
    close(out.wallThickness, item.expected.t_mm, 1e-12, `${item.id} t`);
    assert.equal(out.adequate, item.expected.Pa_bar >= 1, `${item.id} verdict at 1 bar`);
  }
});

test('workbook branches are exercised: Do/t < 10 with Pa1 and with Pa2 governing, elastic B = A·E/2', () => {
  const pa1 = run(workbookInputs(byId.WB_XXS_2in_thick_wall)).evidence.domainResult;
  assert.equal(pa1.pressureBranch, 'DO_T_BELOW_10');
  assert.equal(pa1.allowableExternalPressureMPa, pa1.pa1MPa);
  const pa2 = run(workbookInputs(byId.WB_XXS_4in_thick_wall_Pa2_governs)).evidence.domainResult;
  assert.equal(pa2.allowableExternalPressureMPa, pa2.pa2MPa);
  close(pa2.thickWallStressMPa, 36, 1e-12, 'S = 0.9 Sy');
  const elastic = run(workbookInputs(byId.WB_elastic_B0_8in));
  assert.equal(elastic.evidence.domainResult.factorBSource, 'ELASTIC_B_EQUALS_AE_OVER_2');
  assert.ok(elastic.warnings.some((item) => item.code === 'ELASTIC_B_ASSUMED'));
});

test('exact unit conversion differs from the workbook 14.5 psi/bar rounding by 0.026 % only', () => {
  const item = byId.WB_NPS8_W;
  const pa = run(item.inputs).outputs.allowableExternalPressure * 10;
  close(pa, item.expected.Pa_bar, 3e-4, 'Pa exact units');
});

test('public COMPRESS and worked examples: Pa = 4B/(3 Do/t) with their A and B', () => {
  for (const item of fixture.publicWorkedCases) {
    const result = run(item.inputs);
    assert.equal(result.ok, true, `${item.id}: ${JSON.stringify(result.errors)}`);
    const tolerance = item.source === 'LIGO_PSI_COMPRESS_1996' ? 2e-4 : 0.02;
    close(result.outputs.allowableExternalPressure / PSI, item.expected.Pa_psi, tolerance, item.id);
  }
});

test(`Factor A by formula is within the ${fixture.factorAAcceptanceBand * 100} % band of all ${fixture.factorAReferences.length} public Table G / chart references`, () => {
  for (const ref of fixture.factorAReferences) {
    const { factorA } = ug28FactorAEquation(ref.Do_t, ref.L_Do);
    close(factorA, ref.A, fixture.factorAAcceptanceBand, ref.id);
  }
  close(ug28FactorAEquation(60, 50).factorA, 0.000306, 0.002, 'long cylinder Table G at Do/t 60');
});

test('Annex 3-D tangent-modulus B lies within the stated band of every asserted public chart point', () => {
  const { low, high } = fixture.factorBBand;
  const asserted = fixture.factorBReferences.filter((set) => set.asserted);
  assert.equal(asserted.reduce((n, set) => n + set.points.length, 0), 17);
  for (const set of asserted) {
    const material = { elasticModulus: set.elasticModulusMPa, yieldStress: set.yieldStressMPa, tensileStrength: set.tensileStrengthMPa, materialClass: set.materialClass };
    for (const point of set.points) {
      const deviation = annex3dFactorB(point.A, material).factorB / point.B_chart_MPa - 1;
      assert(deviation <= high && deviation >= low, `${set.id} A=${point.A}: ${(deviation * 100).toFixed(1)} %`);
    }
  }
});

test('Annex 3-D curve: plastic strain at yield is about the 0.2 % offset; B is half the buckling stress and capped at Sy/2', () => {
  const material = { elasticModulus: 192805, yieldStress: 209.49, tensileStrength: 415, materialClass: 'FERRITIC_STEEL' };
  const curve = annex3dStressStrain(material);
  const plastic = curve.strain(209.49) - 209.49 / 192805;
  assert(plastic > 0.002 && plastic < 0.0022, `plastic strain at Sy ${plastic}`);
  const capped = annex3dFactorB(0.05, material);
  assert.equal(capped.yieldLimited, true);
  close(capped.factorB, 209.49 / 2, 1e-12, 'B = Sy/2');
  const elastic = annex3dFactorB(0.0001, material);
  close(elastic.factorB, 0.0001 * 192805 / 2, 0.01, 'elastic B = AE/2 at small A');
});

test('chart-free route: equation A with Annex 3-D B runs end to end and says what it estimated', () => {
  const inputs = {
    ...byId.WB_NPS8_W.inputs, factorAMethod: 'WINDENBURG_TRILLING_EQUATION', factorA: undefined,
    factorBMethod: 'DIV2_ANNEX_3D_TANGENT_MODULUS', factorB: undefined, tensileStrength: 415, materialClass: 'FERRITIC_STEEL',
  };
  const result = run(inputs);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.ok(result.warnings.some((item) => item.code === 'FACTOR_B_FROM_STRESS_STRAIN_CURVE'));
  assert.ok(result.outputs.allowableExternalPressure > 0);
  for (const missing of ['tensileStrength', 'materialClass', 'yieldStress', 'elasticModulus']) {
    assert.equal(run({ ...inputs, [missing]: undefined }).ok, false, `${missing} is required`);
  }
  assert.equal(run({ ...byId.WB_NPS8_W.inputs, materialClass: 'FERRITIC_STEEL' }).ok, false, 'materialClass only with the Annex 3-D route');
});

test('equation route runs without entered A; Do/t < 4, A cap and L/Do limits follow UG-28', () => {
  const base = { ...byId.WB_NPS8_W.inputs, factorAMethod: 'WINDENBURG_TRILLING_EQUATION', factorA: undefined, factorBMethod: 'ELASTIC_LEFT_OF_MATERIAL_LINE', factorB: undefined };
  const result = run(base);
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  close(result.outputs.factorA, 1.1 / byId.WB_NPS8_W.expected.Do_t ** 2, 1e-12, 'long-cylinder A');
  assert.equal(ug28FactorAEquation(3, 50).basis, 'UG28_C2_DO_T_BELOW_4');
  close(ug28FactorAEquation(3, 50).factorA, 0.1, 1e-12, 'A capped at 0.1');
  assert.equal(ug28FactorAEquation(100, 0.01).factorA, ug28FactorAEquation(100, 0.05).factorA);
  assert.equal(ug28FactorAEquation(100, 500).factorA, ug28FactorAEquation(100, 50).factorA);
});

test('hand-read workbook A values are flagged against the formula; B above the elastic line is flagged', () => {
  const flagged = run(workbookInputs(byId.WB_NPS2_K));
  assert.ok(flagged.warnings.some((item) => item.code === 'FACTOR_A_DIFFERS_FROM_EQUATION'));
  const nps42 = run(byId.WB_NPS42_AU.inputs);
  assert.ok(nps42.warnings.some((item) => item.code === 'FACTOR_B_ABOVE_ELASTIC_LINE'), 'workbook 42 in B is 11 % above A·E/2');
  const nps8 = run(byId.WB_NPS8_W.inputs);
  assert.equal(nps8.warnings.some((item) => item.code === 'FACTOR_B_ABOVE_ELASTIC_LINE'), false, 'within the 5 % chart margin');
  const equation = run({ ...byId.WB_NPS42_AU.inputs, factorAMethod: 'WINDENBURG_TRILLING_EQUATION', factorA: undefined, factorBMethod: 'ELASTIC_LEFT_OF_MATERIAL_LINE', factorB: undefined });
  close(equation.outputs.allowableExternalPressure * 10, 1.587, 1e-3, '42 in with Table G A and elastic B (workbook 2.007 bar)');
});

test('inputs fail closed: missing factors, both tolerances, Do/t < 10 without stresses, A above 0.1', () => {
  const base = byId.WB_NPS8_W.inputs;
  const errorOf = (inputs) => {
    const result = run(inputs);
    assert.equal(result.ok, false);
    return result.errors[0];
  };
  errorOf({ ...base, factorA: undefined });
  errorOf({ ...base, factorB: undefined });
  errorOf({ ...base, millToleranceThickness: 0.5 });
  errorOf({ ...base, factorA: 0.2 });
  errorOf({ ...byId.WB_XXS_2in_thick_wall.inputs, allowableStress: undefined });
  errorOf({ ...base, factorBMethod: 'ELASTIC_LEFT_OF_MATERIAL_LINE', factorB: undefined, elasticModulus: undefined });
});

const FORMULA = Object.freeze({
  designExternalPressure: 0.06, outsideDiameter: 1000, nominalThickness: 20 / 3, millTolerancePercent: 0, corrosionAllowance: 0,
  unsupportedLength: 10000, factorAMethod: 'WINDENBURG_TRILLING_EQUATION', factorBMethod: 'ELASTIC_LEFT_OF_MATERIAL_LINE', elasticModulus: 200000,
});

// Independent check value: minimum over whole lobe numbers, written out term by term (Report 385, simplified form).
function vonMisesByHand(doT, lDo) {
  const x = Math.PI ** 2 / (4 * lDo ** 2);
  const pressures = Array.from({ length: 60 }, (_, i) => (i + 2) ** 2).map((m) => {
    const membrane = (x / (m + x)) ** 2;
    const bending = (m - 1 + x) ** 2 / (3 * 0.91 * doT ** 2);
    return ((membrane + bending) * 2) / (doT * (m - 1 + x / 2));
  });
  return (Math.min(...pressures) * doT) / 2;
}

test('Factor A by formula: the pipe that read 15 % high now fails, and the governing line is named', () => {
  const result = run(FORMULA); // Do/t 150, L/Do 10: 7.095e-5 and Pa 0.0631 MPa (a pass) by Windenburg–Trilling alone
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  close(result.outputs.factorA, vonMisesByHand(150, 10), 1e-4, 'von Mises governs');
  close(result.outputs.allowableExternalPressure, 0.0550, 5e-3, 'Pa');
  assert.equal(result.outputs.adequate, false);
  assert.equal(result.intermediates.factorAEquationBasis, 'VON_MISES_LOWEST_LOBE');
  assert.equal(result.warnings.some((item) => item.code === 'FACTOR_A_EQUATION_MAY_READ_HIGH'), false, 'the PR 581 warning no longer applies');
  const long = run({ ...FORMULA, unsupportedLength: 50000 });
  assert.equal(long.intermediates.factorAEquationBasis, 'LONG_CYLINDER');
  close(long.outputs.factorA, 1.1 / 150 ** 2, 1e-12, 'long cylinder unchanged');
});

test('Factor A by formula is never above Windenburg–Trilling alone, never below the long-cylinder value, and falls with length', () => {
  for (const doT of [4, 6, 10, 20, 40, 80, 125, 150, 300, 600, 1000]) {
    let previous = Infinity;
    for (let i = 0; i <= 120; i += 1) {
      const lDo = 0.05 * 1000 ** (i / 120);
      const { factorA } = ug28FactorAEquation(doT, lDo);
      const alone = Math.min(0.1, Math.max(1.1 / doT ** 2, windenburgTrillingFactorA(doT, lDo)));
      assert.ok(factorA <= alone * (1 + 1e-12), `Do/t ${doT}, L/Do ${lDo}: ${factorA} above ${alone}`);
      assert.ok(factorA >= Math.min(0.1, 1.1 / doT ** 2) * (1 - 1e-12), `Do/t ${doT}, L/Do ${lDo}: below the long cylinder`);
      assert.ok(factorA <= previous * (1 + 1e-12), `Do/t ${doT}, L/Do ${lDo}: rises with length`);
      previous = factorA;
    }
  }
});

test('von Mises value follows the hand sum, and the bridge runs at or below it', () => {
  for (const [doT, lDo] of [[20, 1], [60, 3], [150, 0.05], [150, 4], [300, 0.5], [1000, 0.05], [1000, 24]]) {
    close(vonMisesFactorA(doT, lDo), vonMisesByHand(doT, lDo), 1e-12, `Do/t ${doT}, L/Do ${lDo}`);
    assert.ok(bridgedVonMisesFactorA(doT, lDo) <= vonMisesFactorA(doT, lDo) * (1 + 1e-4), `bridge at Do/t ${doT}, L/Do ${lDo}`);
  }
});

const THICK = Object.freeze({
  designExternalPressure: 105, outsideDiameter: 60, nominalThickness: 20, millTolerancePercent: 0, corrosionAllowance: 0, unsupportedLength: 3000,
  factorAMethod: 'WINDENBURG_TRILLING_EQUATION', factorBMethod: 'ENTERED_MATERIAL_CHART', factorB: 179.5, yieldStress: 359, allowableStress: 152,
});
const codes = (result) => result.warnings.map((item) => item.code);

test('Do/t < 10: the B31.3 304.1.3 limit applies only when chosen, on the full Table A-1 stress', () => {
  const pa2 = (S) => (2 * S * (1 / 3)) * (1 - 1 / 3);
  const b313 = run({ ...THICK, thickWallStressRule: 'ASME_B31_3_304_1_3' });
  assert.equal(b313.ok, true, JSON.stringify(b313.errors));
  close(b313.intermediates.thickWallStress, 1.5 * 152, 1e-12, 'S = 1.5 × table stress');
  close(b313.outputs.allowableExternalPressure, pa2(1.5 * 152), 1e-12, 'Pa');
  assert.equal(b313.outputs.adequate, false);
  assert.match(b313.checks[0].basis, /B31\.3 304\.1\.3/);
  const note = b313.warnings.find((item) => item.code === 'B313_THICK_WALL_STRESS_LIMIT').message;
  assert.match(note, /full Table A-1 stress/);
  assert.match(note, /public page, so confirm it in the Code/);
  const yieldGoverns = run({ ...THICK, thickWallStressRule: 'ASME_B31_3_304_1_3', yieldStress: 200 });
  close(yieldGoverns.intermediates.thickWallStress, 0.9 * 200, 1e-12, '0.9 × yield still limits S');
});

test('Do/t < 10: VIII-1 results do not change, chosen or left blank, and a blank says which rule was used', () => {
  const viii = run({ ...THICK, thickWallStressRule: 'ASME_VIII_1_UG_28' });
  const blank = run(THICK);
  close(viii.outputs.allowableExternalPressure, (2.167 / 3 - 0.0833) * 179.5, 1e-12, 'Pa1 governs as before');
  close(viii.intermediates.thickWallStress, 304, 1e-12, 'S = 2 × allowable');
  assert.deepEqual(blank.outputs, viii.outputs);
  assert.ok(codes(blank).includes('THICK_WALL_STRESS_RULE_NOT_CHOSEN'));
  assert.equal(codes(viii).some((code) => /THICK_WALL/.test(code)), false);
  // A case saved on PR 581's advice (0.75 × the stress, no rule) still gives the B31.3 limit.
  const saved = run({ ...THICK, allowableStress: 0.75 * 152 });
  const chosen = run({ ...THICK, thickWallStressRule: 'ASME_B31_3_304_1_3' });
  close(saved.outputs.allowableExternalPressure, chosen.outputs.allowableExternalPressure, 1e-12, 'saved case');
  assert.equal(run({ ...THICK, thickWallStressRule: 'B31.3' }).ok, false, 'unknown rule refused');
});

test('the stress rule has no effect and no warning at Do/t of 10 or more', () => {
  const plain = run(FORMULA);
  const chosen = run({ ...FORMULA, thickWallStressRule: 'ASME_B31_3_304_1_3' });
  assert.deepEqual(chosen.outputs, plain.outputs);
  assert.deepEqual(codes(chosen), codes(plain));
  assert.equal(chosen.intermediates.thickWallStressRule, null);
});

test('external pressure page text: new ranges, the full stress for either rule, no leftover 0.75 × advice', () => {
  const definition = getEngineeringCalculationDefinition(ID);
  const lines = definition.applicability.limitations.join('\n');
  assert.match(lines, /−5\.1 % to \+0\.3 % of 140 Table G points/);
  assert.match(lines, /have your engineer confirm it in the Code/);
  const page = lines + definition.inputs.map((field) => field.help ?? '').join('\n');
  assert.doesNotMatch(page, /0\.75 ×|up to 15 %/);
  assert.match(definition.inputs.find((field) => field.key === 'allowableStress').help, /Enter the full value/);
});
