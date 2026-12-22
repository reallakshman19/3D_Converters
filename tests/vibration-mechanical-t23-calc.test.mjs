import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ACTIVE_ENGINEERING_CALCULATION_DEFINITIONS } from '../converters/engineering-calculations/default-registry.js';
import { calculateEngineering, getEngineeringCalculationDefinition } from '../converters/engineering-calculations/index.js';
import { VIBRATION_BENCHMARK_REGISTRY, evaluateVibrationBenchmarkRegistry } from '../converters/vibration/benchmark-registry.js';
import { EI_MAIN_LINE_MECHANISM_IDS, evaluateEiMainLineAggregation } from '../converters/vibration/ei-mainline-aggregation.js';
import { T23_LOCATIONS, T23_MACHINES, calculateT23MechanicalExcitation as t23 } from '../converters/vibration/mechanical/calculate-t23.js';
import { createVibrationMechanismAssessmentItem, createVibrationMechanismAssessmentSet } from '../converters/vibration/mechanisms/contracts.js';
import { renderMechanicalSvg } from '../tabs/engineering-schematics/mechanical-schematic.js';

const ID = 'VIB.MECHANICAL.EXCITATION';
const SCREENING = { qualificationMode: 'screening' };
const FIXTURE = JSON.parse(fs.readFileSync(new URL('./fixtures/mechanical-t23-benchmark-cases.json', import.meta.url), 'utf8'));
const run = (inputs, options = SCREENING, inputUnits = {}) => calculateEngineering({ calculationId: ID, inputs, inputUnits, options });
const attached = (machine1, more = {}) => t23({ pipeLocation: 'ATTACHED_TO_MACHINE', machine1, ...more });
const codeOf = (input) => t23(input).errors?.[0].code;

// Read from EI Table T2-3, printed p. 54, row by row.
const PRINTED = Object.freeze({
  RECIPROCATING_OR_PD_COMPRESSOR_OR_PUMP: 0.9, DIESEL_ENGINE: 0.8, GAS_ENGINE: 0.8, SCREW_COMPRESSOR_OR_PUMP: 0.6, CENTRIFUGAL_PUMP: 0.4,
  ELECTRIC_MOTOR_ALTERNATOR_15KW_OR_MORE: 0.4, ELECTRIC_MOTOR_ALTERNATOR_BELOW_15KW: 0.2, CENTRIFUGAL_COMPRESSOR: 0.2, GAS_TURBINE: 0.2, FAN: 0.2,
});

test('mechanical excitation is a registered screening calc without defaults, and runs only in an explicit mode', () => {
  const definition = getEngineeringCalculationDefinition(ID);
  assert.equal(definition.authority.designAuthority, false);
  for (const field of definition.inputs) assert.equal('default' in field || 'engineeringDefault' in field, false, field.key);
  assert.equal(run(FIXTURE.published.inputs, {}).errors[0].code, 'ENGINEERING_METHOD_NOT_QUALIFIED');
  assert.equal(run({}).errors[0].code, 'INPUT_REQUIRED');
});

test('every machine row gives the LOF printed in Table T2-3', () => {
  assert.deepEqual([...T23_MACHINES].sort(), Object.keys(PRINTED).sort());
  for (const [machine, lof] of Object.entries(PRINTED)) assert.equal(attached(machine, { dynamicAnalysis: 'NOT_DONE' }).lof, lof, machine);
});

test('EI D.2.4 gives compressor 0.2, motor 0.4 and governing 0.4, whichever order they are entered in', () => {
  const result = run(FIXTURE.published.inputs);
  assert.deepEqual(result.intermediates.items.map((item) => item.lof), [0.2, 0.4]);
  assert.equal(result.outputs.lof, 0.4);
  assert.equal(result.outputs.governingSource, 'ELECTRIC_MOTOR_ALTERNATOR_15KW_OR_MORE');
  assert.equal(run(FIXTURE.veridian.inputs).outputs.lof, 0.4);
});

test('the reduction to 0.4 needs an explicit statement and reaches only the machines T2.3.2 names', () => {
  for (const machine of T23_MACHINES) {
    const named = ['RECIPROCATING_OR_PD_COMPRESSOR_OR_PUMP', 'DIESEL_ENGINE'].includes(machine);
    const reduced = attached(machine, { dynamicAnalysis: 'DONE_NO_COINCIDENCE' });
    assert.equal(named ? reduced.lof : reduced.errors[0].code, named ? 0.4 : 'T23_REDUCTION_NOT_COVERED', machine);
    assert.equal(attached(machine).ok, !named, `${machine} with the analysis left blank`);
    assert.equal(attached(machine, { dynamicAnalysis: 'DONE_COINCIDENCE_FOUND' }).lof, PRINTED[machine], machine);
  }
  const warned = run({ pipeLocation: 'ATTACHED_TO_MACHINE', machine1: 'DIESEL_ENGINE', dynamicAnalysis: 'DONE_NO_COINCIDENCE' });
  assert.ok(warned.warnings.some((item) => item.code === 'DYNAMIC_ANALYSIS_REDUCTION_USED'));
});

test('a line on shared supports counts from 0.5 and passes its own LOF over', () => {
  const shared = (adjacentPipeworkLof) => ({ pipeLocation: 'SHARED_SUPPORTS_ONLY', adjacentPipeworkLof });
  assert.equal(t23(shared(0.5)).lof, 0.5);
  assert.equal(t23(shared(1.3)).lof, 1.3);
  assert.equal(codeOf(shared(0.4999)), 'T23_ADJACENT_LOF_OUTSIDE_APPLICABILITY');
  assert.equal(codeOf(shared('high')), 'T23_ADJACENT_LOF_INVALID');
  assert.equal(codeOf({ ...shared(0.7), machine1: 'FAN' }), 'T23_MACHINE_NOT_USED');
  assert.equal(attached('FAN', { adjacentPipeworkLof: 0.6 }).governingSource, 'ADJACENT_PIPEWORK_ON_SHARED_SUPPORTS');
});

test('onshore, the skid length sets the radius: both lengths are needed and a pipe outside it gets no LOF', () => {
  const pump = (distanceToMachineM, skidMaxLengthM) => ({ pipeLocation: 'ONSHORE_NEAR_MACHINE', machine1: 'CENTRIFUGAL_PUMP', distanceToMachineM, skidMaxLengthM });
  assert.equal(t23(pump(10, 10)).lof, 0.4);
  assert.equal(codeOf(pump(10.001, 10)), 'T23_NOT_CLOSE_OUTSIDE_APPLICABILITY');
  assert.equal(codeOf(pump(undefined, 10)), 'T23_DISTANCE_REQUIRED');
  assert.equal(codeOf(pump(5, '')), 'T23_DISTANCE_REQUIRED');
  assert.equal(codeOf(pump(-1, 10)), 'T23_DISTANCE_INVALID');
  assert.equal(codeOf(pump(0, 0)), 'T23_DISTANCE_INVALID');
});

function assessmentSet(scope, mechanismId, governingLof) {
  return createVibrationMechanismAssessmentSet({ mechanismId, scope, items: [createVibrationMechanismAssessmentItem({
    mechanismId, scope, childKey: 'a', childOrdinal: 0, implementationState: 'IMPLEMENTED_SCREENING', assessmentState: 'CALCULATED',
    resultState: 'CURRENT_RESULT', readiness: {}, result: { calculated: true, governingLof }, qualification: { effective: 'SCREENING' }, evidence: { fixture: true },
  })] });
}

test('the benchmark families name real cases, and a screened mechanical LOF now counts in the EI line total', () => {
  const mechanism = VIBRATION_BENCHMARK_REGISTRY.mechanisms.find((item) => item.mechanismId === 'mechanicalExcitation');
  const known = [FIXTURE.published, FIXTURE.veridian, ...FIXTURE.hand].map((item) => item.id);
  assert.deepEqual(mechanism.families.flatMap((item) => item.caseIds).sort(), known.sort());
  assert.equal(evaluateVibrationBenchmarkRegistry({ activeCapabilityIds: ACTIVE_ENGINEERING_CALCULATION_DEFINITIONS.map((item) => item.id) }).state, 'READY');
  const scope = { line: 'L-1', caseId: 'NORMAL', canonicalId: 'L-1' };
  const units = { deadlegPulsation: 'DEADLEG_BRANCH', aiv: 'AIV_SOURCE_ASSESSMENT_PAIR', valveTransients: 'TRANSIENT_EVENT_PATH' };
  const identifications = EI_MAIN_LINE_MECHANISM_IDS.map((mechanismId) => ({
    mechanismId, scope, assessmentUnitType: units[mechanismId] ?? 'MAIN_LINE_SECTION', evidence: { sourceId: 'TEST' }, reason: 'Test input.',
    disposition: ['fit', 'mechanicalExcitation'].includes(mechanismId) ? 'REQUIRED' : 'NOT_APPLICABLE',
  }));
  const total = evaluateEiMainLineAggregation({ scope, identifications, assessmentSets: [assessmentSet(scope, 'fit', 0.34), assessmentSet(scope, 'mechanicalExcitation', 0.9)] });
  assert.equal(total.state, 'COMPLETE');
  assert.equal(total.eiMainLineLof, 0.9);
});

test('the drawing covers every location, and shows no LOF until the inputs are complete', () => {
  for (const pipeLocation of T23_LOCATIONS) {
    const machine = pipeLocation === 'SHARED_SUPPORTS_ONLY' ? { adjacentPipeworkLof: 0.7 } : { machine1: 'CENTRIFUGAL_PUMP', distanceToMachineM: 5, skidMaxLengthM: 8 };
    const svg = renderMechanicalSvg({ pipeLocation, ...machine });
    assert.match(svg, /LOF by source/u, pipeLocation);
    assert.doesNotMatch(svg, /NaN|undefined/u, pipeLocation);
    assert.match(renderMechanicalSvg({ pipeLocation }), /awaiting inputs/u, pipeLocation);
  }
  const feet = renderMechanicalSvg({ pipeLocation: 'ONSHORE_NEAR_MACHINE', machine1: 'FAN', distanceToMachineM: 20, skidMaxLengthM: 6 }, { distanceToMachineM: 'ft', skidMaxLengthM: 'm' });
  assert.match(feet, /awaiting inputs/u);
});

test('docs mirrors match and the new files stay small', () => {
  for (const rel of [
    'converters/vibration/mechanical/calculate-t23.js', 'converters/engineering-calculations/adapters/vibration-mechanical.js',
    'converters/engineering-calculations/validation/suites/vibration-mechanical.js', 'tabs/engineering-schematics/mechanical-schematic.js',
    'converters/vibration/benchmark-families-t2-coverage.js', 'converters/vibration/benchmark-registry.js',
  ]) {
    const src = fs.readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8');
    assert.equal(fs.readFileSync(new URL(`../docs/${rel}`, import.meta.url), 'utf8'), src, rel);
    assert.ok(src.split('\n').length < 300, rel);
  }
});
