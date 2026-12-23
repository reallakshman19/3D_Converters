import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getEngineeringCalculationDefinition,
  listCatalogSelectors,
  listEngineeringCalculations,
  resolveCatalogPrefill,
  unsourcedPrefillKeys,
  MILL_TOLERANCE_SOURCE,
} from '../converters/engineering-calculations/index.js';
import { applyCatalogSelectionToState, markFieldUserEntered } from '../tabs/engineering-console-prefill-state.js';
import { createEngineeringConsoleDraft } from '../tabs/engineering-calculation-console-model.js';
import { renderEngineeringCalculationConsoleHtml } from '../tabs/engineering-calculation-console-view.js';

// One representative pick per selector kind; each must fill only sourced values.
function samplePicks(calculationId) {
  const picks = [];
  for (const selector of listCatalogSelectors(calculationId)) {
    if (selector.sizes) {
      const size = selector.sizes.find((item) => String(item.nps) === '6') ?? selector.sizes[0];
      const schedule = size.schedules?.[0] ?? size.schedule ?? '40';
      const role = selector.key === 'branchPipe' ? 'branch' : 'header';
      picks.push({ role, nps: size.nps, schedule });
    }
    if (selector.materials) picks.push({ role: 'both', materialId: selector.materials[0].materialId ?? selector.materials[0].id, temperatureC: 38 });
    for (const [phase, fluids] of Object.entries(selector.fluids ?? {})) {
      for (const fluid of fluids) picks.push({ phase, fluidKey: fluid.key, temperatureC: fluid.tMaxC });
    }
    for (const option of selector.options ?? []) {
      if (selector.key === 'orifice') picks.push({ orificeLetter: option.letter });
      else if (selector.key === 'ug44Flange') picks.push({ pressureClass: option.pressureClass, nps: option.nps });
      else picks.push({ presetId: option.id });
    }
  }
  return picks;
}

const withSelectors = listEngineeringCalculations({ availableOnly: true }).map((item) => item.id).filter((id) => listCatalogSelectors(id).length > 0);

test('every catalog pick names a source for every value it fills (R4.1)', () => {
  assert.ok(withSelectors.length >= 10, `selectors found for ${withSelectors.length} calcs`);
  let resolved = 0;
  for (const id of withSelectors) {
    for (const pick of samplePicks(id)) {
      const result = resolveCatalogPrefill(id, pick);
      if (!result.ok) continue;
      resolved += 1;
      assert.deepEqual(unsourcedPrefillKeys(result), [], `${id} ${JSON.stringify(pick)}`);
    }
  }
  assert.ok(resolved > 40, `resolved ${resolved} picks`);
});

test('a pipe size fills the 12.5 % under-tolerance with its named source, not as a bare default', () => {
  const result = resolveCatalogPrefill('PIPE.EXTERNAL_PRESSURE.CHECK', { nps: '6', schedule: '40' });
  assert.equal(result.ok, true);
  assert.equal(result.values.millTolerancePercent, 12.5);
  assert.equal(result.fieldSources.millTolerancePercent, MILL_TOLERANCE_SOURCE);
  assert.match(result.fieldSources.outsideDiameter, /B36\.1/u);
});

test('a gas pick fills k and MW only; the relieving temperature stays the user\'s (falsifier)', () => {
  const result = resolveCatalogPrefill('RELIEF.GAS.REACTION_FORCE', { phase: 'GAS', fluidKey: 'NITROGEN', temperatureC: 25 });
  assert.equal(result.ok, true);
  assert.deepEqual(Object.keys(result.values).sort(), ['molecularWeight', 'specificHeatRatio']);
  assert.equal('reliefTemperature' in result.values, false);
});

test('the draft keeps each filled field\'s source, and typing over a field makes it the user\'s', () => {
  const definition = getEngineeringCalculationDefinition('PIPE.EXTERNAL_PRESSURE.CHECK');
  const state = { draft: createEngineeringConsoleDraft(definition), editorErrors: [], inputModes: {} };
  assert.equal(applyCatalogSelectionToState(state, definition, { nps: '6', schedule: '40' }), true);
  assert.equal(state.draft.fieldSources.millTolerancePercent.source, MILL_TOLERANCE_SOURCE);
  markFieldUserEntered(state.draft, 'millTolerancePercent');
  assert.equal(state.draft.fieldSources.millTolerancePercent, undefined);
  assert.ok(state.draft.fieldSources.outsideDiameter);
});

test('the form shows where a filled value came from, and stops once the user types over it', () => {
  const definitions = listEngineeringCalculations();
  const families = [...new Set(definitions.map((item) => item.family))].map((id) => ({ id, label: id, count: 1 }));
  const definition = getEngineeringCalculationDefinition('PIPE.EXTERNAL_PRESSURE.CHECK');
  const state = {
    selectedFamily: definition.family, selectedId: definition.id, familyLanding: null, activeView: 'inputs',
    draft: createEngineeringConsoleDraft(definition, {}), mode: 'single', qualificationMode: 'strict',
    editorErrors: [], validation: null, resolution: null, result: null, batchText: '[]', inputModes: {},
  };
  applyCatalogSelectionToState(state, definition, { nps: '6', schedule: '40' });
  let html = renderEngineeringCalculationConsoleHtml({ definitions, families, definition, state });
  assert.ok(html.includes('data-field-source="millTolerancePercent"'));
  assert.ok(html.includes('Filled from: Wall under-tolerance 12.5 %'));
  markFieldUserEntered(state.draft, 'millTolerancePercent');
  html = renderEngineeringCalculationConsoleHtml({ definitions, families, definition, state });
  assert.equal(html.includes('data-field-source="millTolerancePercent"'), false);
  assert.ok(html.includes('data-field-source="outsideDiameter"'));
});

test('FIT (R4.3): a pipe size fills OD and wall with their source, and nothing else', () => {
  const result = resolveCatalogPrefill('VIB.FIV.FLOW_TURBULENCE', { nps: '10', schedule: 'STD' });
  assert.equal(result.ok, true);
  assert.deepEqual(Object.keys(result.values).sort(), ['outsideDiameter', 'wallThickness']);
  assert.deepEqual(result.inputUnits, { outsideDiameter: 'mm', wallThickness: 'mm' });
  assert.match(result.fieldSources.outsideDiameter, /NPS 10 Sch STD/u);
});
