import test from 'node:test';
import assert from 'node:assert/strict';

import {
  assertEngineeringCapabilityTransition,
  canTransitionEngineeringCapability,
  createEngineeringCapabilityLifecycle,
} from '../converters/engineering-calculations/lifecycle.js';
import { validateEngineeringCalculationDefinition } from '../converters/engineering-calculations/registry.js';
import { VIBRATION_SBC_ENGINEERING_CALCULATION_DEFINITION } from '../converters/engineering-calculations/adapters/vibration-sbc.js';
import { ACTIVE_ENGINEERING_CALCULATION_DEFINITIONS } from '../converters/engineering-calculations/default-registry.js';
import { PENDING_ENGINEERING_CALCULATION_DEFINITIONS } from '../converters/engineering-calculations/pending-definitions.js';
import { calculateReservedSbc } from '../converters/vibration/sbc/reserved-kernel.js';
import {
  SBC_MAIN_LINE_INPUT_REQUIREMENT,
  SBC_TYPE_IDS,
  SBC_TYPE_IMPLEMENTATION_SLOTS,
  SBC_VERTICAL_LIFECYCLE,
} from '../converters/vibration/sbc/vertical-manifest.js';
import {
  definitionState,
  renderBasis,
} from '../tabs/engineering-calculation-console-sections.js';
import { renderVibrationFamilyLanding } from '../tabs/engineering-calculation-vibration-family.js';
import { renderEngineeringCalculationConsoleHtml } from '../tabs/engineering-calculation-console-view.js';
import { createEngineeringConsoleDraft } from '../tabs/engineering-calculation-console-model.js';
import { renderSbcConsoleWorkspace } from '../tabs/vibration-sbc-console-host.js';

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

test('SBC promotes four executable Type 1-4 slots with FIT-only rejected', () => {
  assert.equal(SBC_VERTICAL_LIFECYCLE.state, 'ACTIVE');
  assert.deepEqual(SBC_TYPE_IDS, ['TYPE_1', 'TYPE_2', 'TYPE_3', 'TYPE_4']);
  for (const typeId of SBC_TYPE_IDS) {
    const slot = SBC_TYPE_IMPLEMENTATION_SLOTS[typeId];
    assert.equal(slot.typeId, typeId);
    assert.equal(slot.lifecycle.state, 'ACTIVE');
    assert.equal(slot.executionAllowed, true);
    assert.equal(slot.benchmarkRequirements.publishedB1.exampleId, B1[typeId]);
    assert.equal(slot.benchmarkRequirements.independentB2.required, true);
    assert.deepEqual(slot.blockedBy, []);
    assert.match(slot.nextImplementationSeam, /calculate-type[1-4]\.js$/u);
  }
  assert.equal(SBC_MAIN_LINE_INPUT_REQUIREMENT.fitOnlyAccepted, false);
  assert.equal(SBC_MAIN_LINE_INPUT_REQUIREMENT.assessmentCompletenessRequired, true);
});

test('legacy reserved SBC kernel still fails closed if invoked directly', () => {
  for (const typeId of SBC_TYPE_IDS) {
    const result = calculateReservedSbc({ sbcType: typeId, connectionId: 'SBC-C-001' });
    assert.equal(result.ok, false);
    assert.equal(result.status, 'RESERVED');
    assert.equal(Object.hasOwn(result, 'lof'), false);
  }
});

test('promoted public SBC definition is valid, active under SCREENING, and evaluates Type 1-4', () => {
  const def = VIBRATION_SBC_ENGINEERING_CALCULATION_DEFINITION;
  assert.equal(validateEngineeringCalculationDefinition(def), true);
  assert.equal(def.id, 'VIB.SBC.SMALL_BORE');
  assert.equal(def.lifecycle.state, 'ACTIVE');
  assert.equal(def.authority.qualificationState, 'SCREENING');
  assert.equal(def.authority.screeningAuthority, 'AUTHORIZED_BOUNDED');
  assert.equal(def.authority.designAuthority, false);
  assert.equal(ACTIVE_ENGINEERING_CALCULATION_DEFINITIONS.includes(def), true);
  assert.equal(PENDING_ENGINEERING_CALCULATION_DEFINITIONS.some((d) => d.id === 'VIB.SBC.SMALL_BORE'), false);

  const d5 = def.calculate({
    sbcType: 'TYPE_1', fittingKey: 'WELDOLET', branchLengthMm: 500, valvePressureClass: 600,
    valveConfiguration: 'ONE_VALVE_OR_INTEGRAL_DBB', parentSchedule: '120', sbcMinDiameterIn: 1,
    locationKey: 'MID_SPAN', mainLineStatus: 'QUALIFIED_ASSESSED',
    mainLineSourceContract: 'QUALIFIED_EI_MAIN_LINE_ASSESSMENT', mainLineSourceRef: 'EI D2', mainLineLof: 1.0,
  }, { options: { qualificationMode: 'screening' } });
  assert.equal(d5.ok, true);
  assert.ok(Math.abs(d5.outputs.sbcLof - 0.66) < 1e-12);
});

test('generic engineering console & VIB landing render promoted SBC as ACTIVE / SCREENING', () => {
  const def = VIBRATION_SBC_ENGINEERING_CALCULATION_DEFINITION;
  assert.equal(definitionState(def), 'ACTIVE');
  const basisHtml = renderBasis(def, null);
  assert.match(basisHtml, /SCREENING/u);
  const landing = renderVibrationFamilyLanding([def]);
  assert.match(landing, /Open SBC workspace/u);
  assert.match(landing, /Screening authority: BOUNDED/u);

  const html = renderEngineeringCalculationConsoleHtml({
    definitions: [def],
    families: [{ id: 'VIB', label: 'Vibration & Dynamic Screening' }],
    definition: def,
    state: {
      selectedId: def.id, familyLanding: null, mode: 'single', qualificationMode: 'screening',
      draft: createEngineeringConsoleDraft(def), validation: null, result: null, editorErrors: [],
      batch: {}, activeView: 'results',
    },
  });
  assert.match(html, /data-sbc-workspace-host/u);
  assert.match(html, /data-action="calculate"/u);
  assert.doesNotMatch(html, /data-action="calculate"\s+disabled/u);
});

test('standalone SBC console host switches Type 1..4, replays D5/D6/D7/D8 & .eit Line 4, and toggles User Data', () => {
  const listeners = new Map();
  const container = {
    innerHTML: '', ownerDocument: null, contains: () => false,
    addEventListener(type, fn) { listeners.set(type, fn); },
    removeEventListener(type) { listeners.delete(type); },
  };
  const clickTarget = (dataset) => ({
    dataset,
    closest(selector) {
      const attr = selector.slice(1, -1).split('=')[0];
      const key = attr.replace(/^data-/u, '').replace(/-([a-z])/gu, (_, c) => c.toUpperCase());
      return Object.hasOwn(dataset, key) ? this : null;
    },
  });
  const destroy = renderSbcConsoleWorkspace(container);
  for (const [preset, expectedText] of [['D5', '0.6600'], ['EIT4', '0.6600'], ['D6', '0.6958'], ['D7', '0.7000'], ['D8', '0.2000']]) {
    listeners.get('click')({ target: clickTarget({ viSbcLoadPreset: preset }) });
    listeners.get('click')({ target: clickTarget({ viSbcScreenEvaluate: '' }) });
    assert.match(container.innerHTML, new RegExp(expectedText, 'u'));
    assert.match(container.innerHTML, /SCREENING · AUTHORIZED BOUNDED/u);
  }
  listeners.get('click')({ target: clickTarget({ viWorkspaceTab: 'user-data' }) });
  assert.match(container.innerHTML, /vi-user-engineering-data/u);
  listeners.get('click')({ target: clickTarget({ viWorkspaceTab: 'sbc' }) });
  assert.match(container.innerHTML, /data-vi-sbc-workspace-type="TYPE_1"/u);
  destroy();
  assert.equal(listeners.size, 0);
});
