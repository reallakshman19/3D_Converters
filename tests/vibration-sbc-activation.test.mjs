import test from 'node:test';
import assert from 'node:assert/strict';

import {
  assertEngineeringCapabilityTransition,
  canTransitionEngineeringCapability,
  createEngineeringCapabilityLifecycle,
} from '../converters/engineering-calculations/lifecycle.js';
import { validateEngineeringCalculationDefinition } from '../converters/engineering-calculations/registry.js';
import { VIBRATION_SBC_ENGINEERING_CALCULATION_DEFINITION } from '../converters/engineering-calculations/adapters/vibration-sbc.js';
import { DEFAULT_ENGINEERING_CALCULATION_DEFINITIONS } from '../converters/engineering-calculations/default-registry.js';
import { PENDING_ENGINEERING_CALCULATION_DEFINITIONS } from '../converters/engineering-calculations/pending-definitions.js';
import {
  SBC_MAIN_LINE_INPUT_REQUIREMENT,
  SBC_TYPE_IDS,
  SBC_TYPE_IMPLEMENTATION_SLOTS,
  SBC_VERTICAL_LIFECYCLE,
} from '../converters/vibration/sbc/vertical-manifest.js';
import {
  definitionState,
  renderBasis,
  renderInputForm,
} from '../tabs/engineering-calculation-console-sections.js';
import { renderVibrationFamilyLanding } from '../tabs/engineering-calculation-vibration-family.js';

const B1 = Object.freeze({
  TYPE_1: 'EI_APPENDIX_D5',
  TYPE_2: 'EI_APPENDIX_D6',
  TYPE_3: 'EI_APPENDIX_D7',
  TYPE_4: 'EI_APPENDIX_D8',
});

test('engineering capability lifecycle permits only the reserved progression', () => {
  assert.equal(canTransitionEngineeringCapability('RESERVED', 'QUALIFIED'), true);
  assert.equal(canTransitionEngineeringCapability('QUALIFIED', 'ACTIVE'), true);
  assert.equal(canTransitionEngineeringCapability('ACTIVE', 'DEPRECATED'), true);

  assert.equal(canTransitionEngineeringCapability('RESERVED', 'ACTIVE'), false);
  assert.equal(canTransitionEngineeringCapability('QUALIFIED', 'DEPRECATED'), false);
  assert.equal(canTransitionEngineeringCapability('ACTIVE', 'QUALIFIED'), false);
  assert.equal(canTransitionEngineeringCapability('DEPRECATED', 'ACTIVE'), false);
  assert.throws(
    () => assertEngineeringCapabilityTransition('RESERVED', 'ACTIVE'),
    /ENGINEERING_LIFECYCLE_TRANSITION_FORBIDDEN/u,
  );
});

test('lifecycle separates benchmark readiness from production execution', () => {
  const reserved = createEngineeringCapabilityLifecycle({ state: 'RESERVED' });
  const qualified = createEngineeringCapabilityLifecycle({ state: 'QUALIFIED' });
  const active = createEngineeringCapabilityLifecycle({ state: 'ACTIVE' });
  assert.equal(reserved.benchmarkExecutionAllowed, false);
  assert.equal(reserved.productionExecutionAllowed, false);
  assert.equal(qualified.benchmarkExecutionAllowed, true);
  assert.equal(qualified.productionExecutionAllowed, false);
  assert.equal(active.benchmarkExecutionAllowed, true);
  assert.equal(active.productionExecutionAllowed, true);
});

test('SBC exposes four executable Type 1 to 4 slots, each with published and independent benchmarks', () => {
  assert.equal(SBC_VERTICAL_LIFECYCLE.state, 'ACTIVE');
  assert.deepEqual(SBC_TYPE_IDS, ['TYPE_1', 'TYPE_2', 'TYPE_3', 'TYPE_4']);
  for (const typeId of SBC_TYPE_IDS) {
    const slot = SBC_TYPE_IMPLEMENTATION_SLOTS[typeId];
    assert.equal(slot.typeId, typeId);
    assert.equal(slot.lifecycle.state, 'ACTIVE');
    assert.equal(slot.executionAllowed, true);
    assert.deepEqual(slot.blockedBy, []);
    assert.equal(slot.benchmarkRequirements.publishedB1.exampleId, B1[typeId]);
    assert.equal(slot.benchmarkRequirements.independentB2.required, true);
    assert.match(slot.nextImplementationSeam, /calculate-type[1-4]\.js$/u);
  }
  assert.equal(SBC_MAIN_LINE_INPUT_REQUIREMENT.fitOnlyAccepted, false);
  assert.equal(SBC_MAIN_LINE_INPUT_REQUIREMENT.assessmentCompletenessRequired, true);
});

test('Type 3 slot keeps its owning issue and carries no curve blocker', () => {
  const type3 = SBC_TYPE_IMPLEMENTATION_SLOTS.TYPE_3;
  assert.equal(type3.owningIssues.includes(514), true);
  assert.deepEqual(type3.blockedBy, []);
});

test('the active SBC definition is valid, visible and refuses a blank type', () => {
  const definition = VIBRATION_SBC_ENGINEERING_CALCULATION_DEFINITION;
  assert.equal(validateEngineeringCalculationDefinition(definition), true);
  assert.equal(definition.id, 'VIB.SBC.SMALL_BORE');
  assert.equal(definition.lifecycle.state, 'ACTIVE');
  assert.equal(definition.authority.calculationState, 'IMPLEMENTED');
  assert.equal(definition.authority.designAuthority, false);
  assert.deepEqual([...definition.ui.executionModes], ['single', 'sandbox', 'batch']);
  const check = definition.validateInput({});
  assert.equal(check.ok, false);
  assert.equal(check.errors[0].code, 'INPUT_REQUIRED');
  assert.equal(check.errors[0].field, 'sbcType');
});

test('the catalogue holds one SBC definition, the active one, and no pending SBC row', () => {
  assert.equal(PENDING_ENGINEERING_CALCULATION_DEFINITIONS.some((row) => row.id === 'VIB.SBC.SMALL_BORE'), false);
  const rows = DEFAULT_ENGINEERING_CALCULATION_DEFINITIONS.filter((row) => row.id === 'VIB.SBC.SMALL_BORE');
  assert.equal(rows.length, 1);
  assert.equal(rows[0], VIBRATION_SBC_ENGINEERING_CALCULATION_DEFINITION);
});

test('generic engineering console shows SBC as runnable with its inputs', () => {
  const definition = VIBRATION_SBC_ENGINEERING_CALCULATION_DEFINITION;
  assert.notEqual(definitionState(definition), 'RESERVED');
  const inputHtml = renderInputForm(definition, { draft: { values: { sbcType: 'TYPE_1' }, units: {} }, editorErrors: [] });
  assert.doesNotMatch(inputHtml, /Execution blocked\./u);
  assert.match(inputHtml, /SBC type/u);
  assert.match(inputHtml, /Fitting at the main line/u);
  assert.match(inputHtml, /Small-Bore Connection \(EI AVIFF T3\)/u);
  const basisHtml = renderBasis(definition, null);
  // R10.15: the Basis tab says what the result was checked against instead of showing the lifecycle state.
  assert.match(basisHtml, /What the result was checked against/u);
  assert.equal(definition.ui?.lifecycleState ?? definition.lifecycle?.state, 'ACTIVE');
});

test('vibration family landing lists SBC without the reserved banner', () => {
  const html = renderVibrationFamilyLanding([VIBRATION_SBC_ENGINEERING_CALCULATION_DEFINITION]);
  assert.match(html, /Small-Bore Connection Vibration/u);
  assert.doesNotMatch(html, /RESERVED/u);
});
