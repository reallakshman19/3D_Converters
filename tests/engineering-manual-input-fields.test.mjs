// Owner, 28 Dec 2026: reference data that is not on file is manual input. These tests hold the two fields added
// for that (Z in the gas relief force, and S, E, W, Y in the B31.3 material design) and check that every value
// the known issues document lists as typed has its own field with no default.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { calculateEngineering, getEngineeringCalculationDefinition } from '../converters/engineering-calculations/index.js';
import { buildCaseLedgerDetails } from '../converters/engineering-calculations/validation/analysis-formatter.js';

const GAS = 'RELIEF.GAS.REACTION_FORCE';
const MATERIAL = 'PIPE.B313.MATERIAL_DESIGN';
const DOCUMENT = readFileSync(new URL('../docs/engineering-calculations/KNOWN_ISSUES_AND_PENDING_ITEMS.md', import.meta.url), 'utf8');

const AIR = Object.freeze({
  massFlowRate: 2, reliefTemperature: 300, specificHeatRatio: 1.4, molecularWeight: 28.97, setPressure: 1e6 - 101325,
  atmosphericPressure: 101325, dischargeExitArea: 0.01, closedSystemFlowArea: 0.001, dynamicLoadFactor: 1.5,
});
const PIPE = Object.freeze({
  materialId: 'DSS-A790-S31803', designTemperature: 50, designPressure: 5, outsideDiameter: 168.3, corrosionAllowance: 0,
  mechanicalAllowance: 0, erosionAllowance: 0, otherAllowance: 0, negativeMillTolerance: { basis: 'percent', value: 0 },
});
const codes = (result) => (result.warnings ?? []).map((item) => item.code);
const gas = (extra = {}) => calculateEngineering({ calculationId: GAS, inputs: { ...AIR, ...extra } });
const material = (extra = {}) => calculateEngineering({ calculationId: MATERIAL, inputs: { ...PIPE, ...extra }, options: { qualificationMode: 'screening' } });
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) <= 1e-9 * Math.abs(expected), `${actual} != ${expected}`);

test('blank Z keeps the ideal-gas force and the result says so', () => {
  const result = gas();
  near(result.outputs.closedSystemForce, 4 * (8314.462618 / 28.97) * 300 / (1e6 * 0.001));
  assert.ok(codes(result).includes('IDEAL_GAS_Z_1_USED'));
  assert.equal(result.intermediates.compressibilityBasis, 'IDEAL_GAS');
});

test('typed Z changes only the closed-system force, in direct proportion', () => {
  const ideal = gas().outputs;
  for (const Z of [0.7, 1.1]) {
    const result = gas({ compressibilityFactor: Z, compressibilitySource: 'Process datasheet' });
    near(result.outputs.closedSystemForce, Z * ideal.closedSystemForce);
    for (const key of ['momentumForce', 'exitPressure', 'pressureForce', 'openSystemForce', 'dynamicForce']) assert.equal(result.outputs[key], ideal[key], key);
    assert.equal(codes(result).includes('IDEAL_GAS_Z_1_USED'), false);
    assert.equal(result.provenance.compressibilitySource, 'Process datasheet');
  }
});

test('Z of zero or less is refused, and a Z without a source is flagged', () => {
  for (const Z of [0, -0.5]) assert.equal(gas({ compressibilityFactor: Z }).ok, false);
  assert.ok(codes(gas({ compressibilityFactor: 0.9 })).includes('COMPRESSIBILITY_SOURCE_NOT_STATED'));
});

test('material design refuses a temperature with no table row until the factors are typed', () => {
  const refused = material();
  assert.equal(refused.ok, false);
  assert.equal(refused.errors[0].code, 'B313_FACTOR_DATA_INCOMPLETE');
  assert.match(refused.errors[0].message, /no S, E, W, Y at this temperature\. Type them in the typed S, E, W and Y fields/);
  const typed = material({ allowableStress: 170, qualityFactorE: 1, weldStrengthReductionW: 1, coefficientY: 0.4, typedFactorSource: 'Project datasheet' });
  assert.equal(typed.ok, true, JSON.stringify(typed.errors));
  near(typed.outputs.pressureDesignThicknessMm, 5 * 168.3 / (2 * (170 + 5 * 0.4)));
  assert.ok(codes(typed).includes('B313_TYPED_FACTORS_USED'));
  assert.deepEqual(typed.provenance.typedFactors, { symbols: ['S', 'E', 'W', 'Y'], source: 'Project datasheet' });
  assert.equal(typed.qualification.designAuthority, false);
});

test('one typed factor replaces the table value, is named, and the rest stay from the table', () => {
  const table = material({ materialId: 'CS-A106-B', designTemperature: 120 });
  const typed = material({ materialId: 'CS-A106-B', designTemperature: 120, allowableStress: 100 });
  assert.equal(table.ok, true, JSON.stringify(table.errors));
  assert.equal(typed.outputs.allowableStressMPa, 100);
  for (const key of ['qualityFactorE', 'weldStrengthReductionW', 'coefficientY']) assert.equal(typed.outputs[key], table.outputs[key], key);
  const note = typed.warnings.find((item) => item.code === 'B313_TYPED_FACTOR_SOURCE_NOT_STATED');
  assert.match(note.message, /material table: S\./);
  assert.ok(codes(typed).includes('B313_OWNER_2016_2018_BASIS'));
  assert.deepEqual(codes(table), ['B313_OWNER_2016_2018_BASIS']);
});

test('the step table says which factors were typed', () => {
  const how = (extra) => buildCaseLedgerDetails(MATERIAL, {}, material({ materialId: 'CS-A106-B', designTemperature: 120, ...extra }))
    .analysisSteps.slice(0, 2).map((row) => row.formula);
  assert.deepEqual(how({}), ['Material master at the design temperature', 'Material master for the route and temperature']);
  assert.deepEqual(how({ allowableStress: 100 }), ['Typed by the user', 'Material master for the route and temperature']);
  assert.deepEqual(how({ qualityFactorE: 0.85 }), ['Material master at the design temperature', 'Material master for the route and temperature; E typed by the user']);
});

test('typed stress follows its unit, and the JSON form still works alone but not twice', () => {
  const psi = calculateEngineering({ calculationId: MATERIAL, inputs: { ...PIPE, allowableStress: 20000, qualityFactorE: 1, weldStrengthReductionW: 1, coefficientY: 0.4 }, inputUnits: { allowableStress: 'psi' }, options: { qualificationMode: 'screening' } });
  near(psi.outputs.allowableStressMPa, 137.89514586336722);
  assert.equal(material({ factorOverrides: { S: 170, E: 1, W: 1, Y: 0.4 } }).ok, true);
  for (const json of [{ S: 170 }, { allowableStressMPa: 170 }]) {
    const twice = material({ allowableStress: 150, factorOverrides: json });
    assert.equal(twice.ok, false);
    assert.equal(twice.errors[0].code, 'TYPED_FACTOR_GIVEN_TWICE');
  }
});

test('every field the known issues document lists as typed exists in the registry with no default', () => {
  const rows = [...DOCUMENT.matchAll(/^\| (M-\d+) \|.*?\| `([A-Z0-9_.]+)` \| ([^|]+) \|/gmu)];
  assert.ok(rows.length >= 15, `only ${rows.length} manual input rows found`);
  assert.equal(new Set(rows.map((row) => row[1])).size, rows.length, 'IDs must be unique');
  for (const [, id, calculationId, cell] of rows) {
    const definition = getEngineeringCalculationDefinition(calculationId);
    assert.ok(definition, `${id}: ${calculationId}`);
    for (const [, key] of cell.matchAll(/`([A-Za-z0-9]+)`/gu)) {
      const field = definition.inputs.find((item) => item.key === key);
      assert.ok(field, `${id}: ${calculationId} has no field ${key}`);
      assert.equal(field.engineeringDefault, undefined, `${id}: ${key} has a default`);
      assert.ok(field.label, `${id}: ${key} has no label`);
    }
  }
});
