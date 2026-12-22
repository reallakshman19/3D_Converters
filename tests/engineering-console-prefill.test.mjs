import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateEngineering,
  getEngineeringCalculationDefinition,
  getStarterSeedForDefinition,
  listCatalogSelectors,
  listQuantityUnits,
  resolveCatalogPrefill,
} from '../converters/engineering-calculations/index.js';
import { convertEngineeringUnit } from '../converters/engineering-calculations/units.js';
import {
  buildEngineeringConsoleRequest,
  createEngineeringConsoleDraft,
} from '../tabs/engineering-calculation-console-model.js';
import { renderInputForm } from '../tabs/engineering-calculation-console-sections.js';
import { renderPrefillBar } from '../tabs/engineering-console-datasheet-bar.js';
import {
  applyCatalogSelectionToState,
  applyStarterSeedToState,
  mutateNozzleDraft,
  reconcileConditionalMethodFields,
  switchExclusiveInputMode,
} from '../tabs/engineering-console-prefill-state.js';

const TEN_BENCHMARK_IDS = [
  'PIPE.BRANCH.REINFORCEMENT',
  'PIPE.EXTERNAL_PRESSURE.CHECK',
  'RELIEF.GAS.REACTION_FORCE',
  'RELIEF.LIQUID.REACTION_FORCE',
  'EQUIP.API610.NOZZLE_LOADS',
  'EQUIP.API617.LOAD_CHECK',
  'EQUIP.NEMA_SM23.LOAD_CHECK',
  'FLANGE.GRE.CHECK',
  'FLANGE.LEAKAGE.CHECK',
  'FLANGE.RATED_LOAD.UG44B',
];

test('F1: every listed dropdown unit converts cleanly through central units engine', () => {
  for (const quantity of ['length', 'area', 'pressure', 'stress', 'modulus', 'force', 'moment', 'mass_flow', 'density', 'temperature']) {
    const units = listQuantityUnits(quantity);
    assert.ok(units.length > 0, `expected units for ${quantity}`);
    const base = units[0];
    for (const u of units) {
      const converted = convertEngineeringUnit(10, quantity, u, base, { pressureReference: null });
      assert.ok(Number.isFinite(converted), `conversion failed for ${quantity}: ${u}->${base}`);
    }
  }
});

test('F1 & F2: UI starter seeds execute via central engine while backend remains strictly fail-closed', () => {
  for (const id of TEN_BENCHMARK_IDS) {
    const def = getEngineeringCalculationDefinition(id);
    const bareDraft = createEngineeringConsoleDraft(def);
    const nonBoolEmpty = def.inputs.filter((f) => f.type !== 'boolean').every((f) => bareDraft.values[f.key] === '');
    assert.equal(nonBoolEmpty, true, `${id} bare createEngineeringConsoleDraft must stay unseeded`);

    const failRes = calculateEngineering({ calculationId: id, inputs: {} });
    assert.equal(failRes.ok, false, `${id} empty backend request must fail closed`);
    assert.ok(failRes.errors.some((e) => e.code === 'INPUT_REQUIRED'));

    const state = { draft: createEngineeringConsoleDraft(def), inputModes: {}, editorErrors: [] };
    assert.equal(applyStarterSeedToState(state, def), true);
    const built = buildEngineeringConsoleRequest(def, state.draft, { executionMode: 'single', qualificationMode: 'strict' });
    assert.equal(built.ok, true, `${id} seeded request build failed: ${JSON.stringify(built.errors)}`);
    const res = calculateEngineering(built.request);
    assert.equal(res.ok, true, `${id} seeded calculation failed: ${JSON.stringify(res.errors)}`);
  }
});

test('F1: catalog selectors resolve valid values for Pipe, Relief, Flange, and Equipment', () => {
  assert.deepEqual(listCatalogSelectors('PIPE.BRANCH.REINFORCEMENT').map((s) => s.key), ['pipingClass', 'headerPipe', 'branchPipe', 'b313Material']);
  const brRes = resolveCatalogPrefill('PIPE.BRANCH.REINFORCEMENT', { role: 'header', nps: '6', schedule: '40', materialId: 'CS-A106-B', temperatureC: 120 });
  assert.equal(brRes.ok, true);
  assert.equal(brRes.values.headerOutsideDiameter, 168.275, 'exact OD: 6.625 in x 25.4');
  assert.ok(brRes.values.headerAllowableStress > 100);

  const orf = resolveCatalogPrefill('RELIEF.GAS.REACTION_FORCE', { orificeLetter: 'F', fluidId: 'AIR_N2' });
  assert.equal(orf.ok, true);
  assert.equal(orf.values.closedSystemFlowArea, 0.307);
  assert.equal(orf.inputUnits.closedSystemFlowArea, 'in2');

  const ug44 = resolveCatalogPrefill('FLANGE.RATED_LOAD.UG44B', { pressureClass: 300, nps: 6 });
  assert.equal(ug44.ok, true);
  assert.equal(ug44.values.ratedPressure, 4660);
  assert.equal(ug44.values.gasketReactionDiameter, 0.1961);

  const ug44cl300n30 = resolveCatalogPrefill('FLANGE.RATED_LOAD.UG44B', { pressureClass: 300, nps: 30 });
  assert.equal(ug44cl300n30.ok, true);
  assert.equal(ug44cl300n30.values.gasketReactionDiameter, 0.8192);

  const b313Sel = listCatalogSelectors('PIPE.BRANCH.REINFORCEMENT').find((s) => s.key === 'b313Material');
  for (const mat of b313Sel.materials) {
    for (const route of mat.manufacturingRoutes) {
      for (const tempC of mat.temperaturesC) {
        const b313 = resolveCatalogPrefill('PIPE.BRANCH.REINFORCEMENT', { role: 'both', materialId: mat.materialId, manufacturingRoute: route, temperatureC: tempC });
        assert.equal(b313.ok, true, `${mat.materialId} ${route} @ ${tempC}C must resolve`);
        assert.ok(b313.values.headerAllowableStress > 0);
      }
    }
  }
  const brDef = getEngineeringCalculationDefinition('PIPE.BRANCH.REINFORCEMENT');
  const dssBar = renderPrefillBar(brDef, { catalogSelections: { b313Material: { materialId: 'DSS-A790-S31803' } } });
  assert.doesNotMatch(dssBar, /<option value="420"/);
  const ltcsBar = renderPrefillBar(brDef, { catalogSelections: { b313Material: { materialId: 'LTCS-A333-6' } } });
  assert.doesNotMatch(ltcsBar, /EFW_DOUBLE_BUTT/);
});

test('F2: same-unit pressureReference mismatches fail closed and UI dropdowns filter gauge/abs units', () => {
  assert.throws(() => convertEngineeringUnit(10, 'pressure', 'bara', 'bara', { pressureReference: 'gauge' }), /Unsupported pressure conversion/);
  assert.throws(() => convertEngineeringUnit(10, 'pressure', 'barg', 'barg', { pressureReference: 'absolute' }), /Unsupported pressure conversion/);
  assert.equal(convertEngineeringUnit(10, 'pressure', 'Pa', 'Pa', { pressureReference: 'gauge' }), 10);
  assert.equal(listQuantityUnits('pressure', 'gauge').includes('bara'), false);
  assert.equal(listQuantityUnits('pressure', 'gauge').includes('psia'), false);
  assert.equal(listQuantityUnits('pressure', 'absolute').includes('barg'), false);
  assert.equal(listQuantityUnits('pressure', 'absolute').includes('psig'), false);
});

test('F5: UG-28 conditional methods clear inactive fields and pipe prefill clears opposing tolerance', () => {
  const extDef = getEngineeringCalculationDefinition('PIPE.EXTERNAL_PRESSURE.CHECK');
  const extState = { draft: createEngineeringConsoleDraft(extDef), inputModes: {}, editorErrors: [] };
  applyStarterSeedToState(extState, extDef);
  extState.draft.values.factorBMethod = 'ELASTIC_LEFT_OF_MATERIAL_LINE';
  reconcileConditionalMethodFields(extState, extDef, 'factorBMethod');
  assert.equal(extState.draft.values.materialClass, '');
  assert.equal(extState.draft.values.tensileStrength, '');
  const extBuilt = buildEngineeringConsoleRequest(extDef, extState.draft, { executionMode: 'single', qualificationMode: 'strict' });
  assert.equal(extBuilt.ok, true);
  assert.equal(calculateEngineering(extBuilt.request).ok, true);

  const brDef = getEngineeringCalculationDefinition('PIPE.BRANCH.REINFORCEMENT');
  const brState = { draft: createEngineeringConsoleDraft(brDef), inputModes: {}, editorErrors: [] };
  applyStarterSeedToState(brState, brDef);
  switchExclusiveInputMode(brState, brDef, 'tolBasis', 'ABSOLUTE');
  brState.draft.values.headerMillToleranceThickness = '0.5';
  assert.equal(applyCatalogSelectionToState(brState, brDef, { role: 'header', nps: '6', schedule: '40' }), true);
  assert.equal(brState.draft.values.headerMillToleranceThickness, '');
  assert.equal(brState.inputModes.tolBasis, 'PERCENT');
});

test('F5: exclusive mode switches clear conflicting XOR keys on UG44, NC-3658.3, and Pipe calcs', () => {
  const def = getEngineeringCalculationDefinition('FLANGE.RATED_LOAD.UG44B');
  const state = { draft: createEngineeringConsoleDraft(def), inputModes: {}, editorErrors: [] };
  applyStarterSeedToState(state, def);
  assert.ok(Number(state.draft.values.bendingMoment) > 0);
  switchExclusiveInputMode(state, def, 'loadEntry', 'COMPONENTS');
  assert.equal(state.draft.values.bendingMoment, '');
  assert.equal(state.draft.values.openingAxialForce, '');
  state.draft.values.flangeAxis = '+X';
  Object.assign(state.draft.values, { forceX: '1.5', forceY: '0.2', forceZ: '0.1', momentX: '0', momentY: '2.1', momentZ: '0.5' });
  Object.assign(state.draft.units, { forceX: 'kN', forceY: 'kN', forceZ: 'kN', momentX: 'kN*m', momentY: 'kN*m', momentZ: 'kN*m' });
  const built = buildEngineeringConsoleRequest(def, state.draft, { executionMode: 'single', qualificationMode: 'strict' });
  assert.equal(built.ok, true);
  const res = calculateEngineering(built.request);
  assert.equal(res.ok, true, JSON.stringify(res.errors));
  assert.equal(res.outputs.loadEntry, 'COMPONENTS');
});

test('F7: structured nozzle table editor validates, mutates rows, and keeps JSON synced', () => {
  const def = getEngineeringCalculationDefinition('EQUIP.API610.NOZZLE_LOADS');
  const state = { draft: createEngineeringConsoleDraft(def), inputModes: {}, editorErrors: [] };
  applyStarterSeedToState(state, def);
  mutateNozzleDraft(state, def, 'add-nozzle');
  assert.equal(JSON.parse(state.draft.values.nozzles).length, 3);
  mutateNozzleDraft(state, def, 'edit-nozzle', { rowIndex: 2, cellKey: 'forceN.0', value: '500' });
  assert.equal(JSON.parse(state.draft.values.nozzles)[2].forceN[0], 500);
  mutateNozzleDraft(state, def, 'edit-nozzle', { rowIndex: 2, cellKey: 'forceN.0', value: '' });
  const htmlErr = renderInputForm(def, state);
  assert.match(htmlErr, /data-nozzle-editor="EQUIP\.API610\.NOZZLE_LOADS"/);
  assert.match(htmlErr, /forceN \[3\] invalid/);
  mutateNozzleDraft(state, def, 'remove-nozzle', { rowIndex: 2 });
  assert.equal(JSON.parse(state.draft.values.nozzles).length, 2);

  state.draft.values.nozzles = '{bad json';
  assert.equal(mutateNozzleDraft(state, def, 'add-nozzle'), false);
  assert.equal(state.draft.values.nozzles, '{bad json');
  const badHtml = renderInputForm(def, state);
  assert.match(badHtml, /Invalid JSON/);
  assert.match(badHtml, /data-action="add-nozzle" disabled/);
  assert.match(badHtml, /data-nozzle-json-err/);
});

test('no automatic starter values: an empty form stays empty until the user loads example values', async () => {
  const { hydrateInteractiveDefaults } = await import('../tabs/engineering-console-actions.js');
  for (const id of TEN_BENCHMARK_IDS) {
    const def = getEngineeringCalculationDefinition(id);
    const state = { draft: createEngineeringConsoleDraft(def, {}), inputModes: {} };
    hydrateInteractiveDefaults(state, def, null, null);
    const filled = Object.entries(state.draft.values).filter(([, v]) => v !== '' && v !== null && v !== undefined && v !== false);
    assert.deepEqual(filled, [], `${id} must not be prefilled without a user action`);
    assert.equal(state.prefillNotice ?? null, null, `${id} must not show a prefill notice`);
    if (getStarterSeedForDefinition(id)) {
      assert.equal(applyStarterSeedToState(state, def), true);
      assert.match(state.prefillNotice.disclaimer, /not defaults/u, `${id} example values must say they are not defaults`);
    }
  }
});

test('the example-values button names its source and is labelled as examples, not defaults', () => {
  const def = getEngineeringCalculationDefinition('PIPE.BRANCH.REINFORCEMENT');
  const html = renderPrefillBar(def, { draft: createEngineeringConsoleDraft(def, {}) });
  assert.match(html, />Load example values</u);
  assert.match(html, /PEC-EN-VSS-L-3478/u);
  assert.doesNotMatch(html, /Starter Defaults/u);
});
