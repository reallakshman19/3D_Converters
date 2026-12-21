import { getValidationReportCasePreset } from '../converters/engineering-calculations/validation/index.js';
import { renderEngineeringSchematicPanel } from './engineering-schematics/index.js';
import {
  applyCatalogSelectionToState,
  applyStarterSeedToState,
  applyValidationPresetToState,
  getModeGroupsForDefinition,
  inferActiveModesFromValues,
  mutateNozzleDraft,
  reconcileConditionalMethodFields,
  switchExclusiveInputMode,
} from './engineering-console-prefill-state.js';
import {
  downloadValidationCsv,
  downloadValidationReport,
  printValidationReport,
} from './engineering-calculation-validation-controller.js';

function readCatalogSelection(role, groupEl) {
  if (!groupEl) return {};
  const val = (p) => groupEl.querySelector(`[data-catalog-param="${p}"]`)?.value ?? '';
  if (role === 'headerPipe') return { role: 'header', nps: val('nps'), schedule: val('schedule') };
  if (role === 'branchPipe') return { role: 'branch', nps: val('nps'), schedule: val('schedule') };
  if (role === 'shellPipe' || role === 'tailpipe') return { nps: val('nps'), schedule: val('schedule') };
  if (role === 'b313Material') return { materialId: val('materialId'), manufacturingRoute: val('manufacturingRoute') || 'SEAMLESS', temperatureC: val('temperatureC'), role: val('role') || 'both' };
  const rawOpt = val('option');
  if (role === 'ug28Material' || role === 'greFlange' || role === 'nc3658Joint' || role === 'equipLayout') return { presetId: rawOpt };
  if (role === 'orifice') return { orificeLetter: rawOpt };
  if (role === 'fluid') return { fluidId: rawOpt };
  if (role === 'ug44Flange') {
    const [pressureClass, nps] = rawOpt.split('|');
    return { pressureClass: Number(pressureClass), nps: Number(nps) };
  }
  return {};
}

export function refreshLiveSchematic(container, definition, state) {
  const host = container?.querySelector('.engineering-datasheet-visual');
  if (!host || !definition) return;
  host.innerHTML = renderEngineeringSchematicPanel(definition, state.draft.values, state.draft.units, state.result);
}

export function hydrateInteractiveDefaults(state, definition, context, validationLoader) {
  if (!definition) return;
  if (validationLoader?.has?.(definition.id)) validationLoader.ensure(definition.id);
  const supplied = context?.calculationId === definition.id && context?.inputs && Object.keys(context.inputs).length > 0;
  if (supplied) {
    state.inputModes = inferActiveModesFromValues(definition, context.inputs);
    return;
  }
  const hasValues = Object.values(state.draft?.values ?? {}).some((v) => v !== '' && v !== null && v !== undefined && v !== false);
  if (!hasValues) applyStarterSeedToState(state, definition);
  else state.inputModes = inferActiveModesFromValues(definition, state.draft.values);
}

function handleValidationOrBenchmarkClick(actionEl, ctx) {
  const { action, state, definition, container, validationLoader, render } = ctx;
  if (action === 'load-validation-list') {
    validationLoader.ensure(definition.id);
    render();
    return true;
  }
  if (action === 'apply-benchmark-select' || action === 'load-validation-case') {
    const id = action === 'load-validation-case'
      ? actionEl.dataset.loadValidationCase
      : container.querySelector(`[data-benchmark-select="${CSS.escape(definition.id)}"]`)?.value;
    const preset = getValidationReportCasePreset(validationLoader.get(definition.id)?.report, id);
    if (preset && applyValidationPresetToState(state, definition, preset)) {
      if (state.activeView === 'validation') state.activeView = 'results';
      render();
    }
    return true;
  }
  if (action === 'filter-validation') { state.validationFilter = actionEl.dataset.validationFilter || 'ALL'; render(); return true; }
  if (action === 'export-validation-csv') { downloadValidationCsv(validationLoader.get(definition.id)?.report); return true; }
  if (action === 'print-validation-ledger') { printValidationReport(validationLoader.get(definition.id)?.report); return true; }
  if (action === 'export-validation') { downloadValidationReport(validationLoader.get(definition.id)?.report); return true; }
  return false;
}

export function handleEnhancedConsoleClick(actionEl, { state, definition, container, validationLoader, render }) {
  const action = actionEl.dataset.action;
  if (action === 'filter-category') {
    const cat = actionEl.dataset.categoryId || 'ALL';
    state.selectedCategory = cat;
    if (cat !== 'ALL') state.selectedFamily = cat;
    render();
    return true;
  }
  if (action === 'toggle-sidebar') { state.sidebarCollapsed = !state.sidebarCollapsed; render(); return true; }
  if (action === 'apply-starter-seed') { applyStarterSeedToState(state, definition); render(); return true; }
  if (action === 'apply-catalog') {
    const groupEl = actionEl.closest('[data-catalog-group]');
    applyCatalogSelectionToState(state, definition, readCatalogSelection(actionEl.dataset.catalogRole, groupEl));
    render();
    return true;
  }
  if (action === 'switch-input-mode') {
    switchExclusiveInputMode(state, definition, actionEl.dataset.modeGroup, actionEl.dataset.modeValue);
    render();
    return true;
  }
  if (action === 'add-nozzle' || action === 'remove-nozzle') {
    mutateNozzleDraft(state, definition, action, { rowIndex: Number(actionEl.dataset.nozzleRow) });
    render();
    return true;
  }
  return handleValidationOrBenchmarkClick(actionEl, { action, state, definition, container, validationLoader, render });
}

export function handleEnhancedConsoleInput(target, { state, definition, container }) {
  if (target?.conditionalField) {
    return reconcileConditionalMethodFields(state, definition, target.conditionalField) ? 'rerender' : false;
  }
  if (target?.dataset?.nozzleRow === undefined) return false;
  mutateNozzleDraft(state, definition, 'edit-nozzle', {
    rowIndex: Number(target.dataset.nozzleRow),
    cellKey: target.dataset.nozzleCell,
    value: target.value,
  });
  const textarea = container?.querySelector('textarea[data-field="nozzles"]');
  if (textarea) textarea.value = state.draft.values.nozzles;
  refreshLiveSchematic(container, definition, state);
  return true;
}

export { applyStarterSeedToState, getModeGroupsForDefinition };
